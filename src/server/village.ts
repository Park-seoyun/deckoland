// One Durable Object per room code. It owns the village state, settles every
// rule, and relays positions and chat between the sockets joined to it.
import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';
import { avatarColor } from '../shared/avatar';
import {
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
  INVITE_PATTERN,
  MAX_HISTORY,
  MAX_MESSAGE_BYTES,
  MAX_PLAYERS,
  NAME_MAX_LENGTH,
  PENDING_JOIN_MS,
  PLAYABLE_DECKOS,
  ROOM_PATTERN,
  TOKEN_BUCKET,
  TOKEN_PATTERN,
  TOKEN_REFILL_PER_MS,
} from '../shared/content';
import { type ActionMessage, actionSchema, type ChatEntry, moveFields } from '../shared/protocol';
import { villageMap } from '../shared/village';
import {
  applyAction,
  cleanText,
  closeFocus,
  createProfile,
  isBusy,
  isIndoors,
  presence,
  type Space,
  selfState,
  setDoor,
  type User,
  validPosition,
  worldState,
} from './rules';
import { VillageStore } from './storage';

/** Per-socket state, stored on the hibernating WebSocket. Only token hashes live here. */
interface Attachment {
  room: string;
  joinBy?: number;
  tokens: number;
  updated: number;
  lastChat: number;
  hash?: string;
  player?: User['player'];
}

type Connected = User & { ws: WebSocket; attachment: Attachment };

const now = () => Date.now();
const isUpgrade = (request: Request) =>
  request.method === 'GET' && request.headers.get('upgrade')?.toLowerCase() === 'websocket';

export function roomCode(value: unknown): string | null {
  return typeof value === 'string' && ROOM_PATTERN.test(value) ? value.toLowerCase() : null;
}

async function tokenHash(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (x) => x.toString(16).padStart(2, '0')).join('');
}

const joinEnvelope = z.object({ type: z.literal('join') }).passthrough();
const syncEnvelope = z.object({ type: z.literal('sync') }).passthrough();
const moveEnvelope = z.object({ type: z.literal('move') }).passthrough();
const chatEnvelope = z.object({ type: z.literal('chat') }).passthrough();
const chatFields = z.object({ text: z.string() });

export class VillageSpace extends DurableObject {
  private readonly store: VillageStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new VillageStore(ctx.storage.sql);
  }

  private send(ws: WebSocket, value: unknown): void {
    if (ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify(value));
    } catch {
      // The socket died between the readiness check and the send.
    }
  }

  private joined(): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => ws.deserializeAttachment()?.hash);
  }

  private allUsers(space: Space, skip?: WebSocket): Connected[] {
    const users: Connected[] = [];
    for (const ws of this.joined()) {
      if (ws === skip || ws.readyState !== 1) continue;
      const attachment = ws.deserializeAttachment();
      const profile = space.profiles.find((p) => p.hash === attachment?.hash);
      if (profile && attachment?.player) users.push({ ws, profile, player: attachment.player, attachment });
    }
    return users;
  }

  private actor(ws: WebSocket, space: Space): Connected | null {
    const attachment = ws.deserializeAttachment();
    const profile = space.profiles.find((p) => p.hash === attachment?.hash);
    return profile && attachment?.player ? { ws, profile, player: attachment.player, attachment } : null;
  }

  private share(message: unknown, skip?: WebSocket): void {
    for (const peer of this.joined()) if (peer !== skip) this.send(peer, message);
  }

  private broadcastWorld(space: Space, time: number, skip?: WebSocket): void {
    this.share({ type: 'world', world: worldState(space, time) }, skip);
  }

  /** Ends a finished focus session for this user. Returns true when it just completed. */
  private syncFinish(user: Connected, time: number): boolean {
    if (user.profile.busyUntil && time >= user.profile.busyUntil) {
      closeFocus(user.profile, time);
      setDoor(user);
      user.ws.serializeAttachment(user.attachment);
      return true;
    }
    return false;
  }

  /** Keeps one alarm for the next pending deadline (join timeouts and focus ends). */
  private async schedule(): Promise<void> {
    const alarm = await this.ctx.storage.getAlarm();
    const time = now();
    const openPending = this.ctx
      .getWebSockets('pending')
      .filter((ws) => ws.readyState === 1 && !ws.deserializeAttachment()?.hash);
    const next = Math.min(
      ...openPending.map((ws) => ws.deserializeAttachment()?.joinBy ?? time),
      ...this.store
        .read()
        .profiles.map((p) => p.busyUntil)
        .filter((t) => t > 0),
    );
    if (Number.isFinite(next) && (alarm === null || next < alarm))
      await this.ctx.storage.setAlarm(Math.max(next, time + 10));
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const room = roomCode(url.searchParams.get('room'));
    if (!room || url.pathname !== '/village' || !isUpgrade(request))
      return new Response('Invalid upgrade', { status: 400 });
    if (request.headers.get('origin') !== url.origin) return new Response('Forbidden', { status: 403 });
    if (this.ctx.getWebSockets().length >= MAX_PLAYERS + 4) return new Response('Room busy', { status: 503 });

    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], ['pending']);
    pair[1].serializeAttachment({
      room,
      joinBy: now() + PENDING_JOIN_MS,
      tokens: TOKEN_BUCKET,
      updated: now(),
      lastChat: 0,
    } satisfies Attachment);
    this.ctx.waitUntil(this.schedule());
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  private async join(ws: WebSocket, input: z.infer<typeof joinEnvelope>): Promise<void> {
    const init = ws.deserializeAttachment();
    const name = cleanText(input.name, NAME_MAX_LENGTH);
    if (!init || init.hash || !name || roomCode(input.room) !== init.room) {
      ws.close(1008, 'invalid join');
      return;
    }
    const candidate = typeof input.token === 'string' && TOKEN_PATTERN.test(input.token) ? input.token : null;
    const fresh = crypto.randomUUID();
    // Hash credentials before touching live state; only hashes are persisted.
    const [supplied, generated] = await Promise.all([candidate ? tokenHash(candidate) : null, tokenHash(fresh)]);

    const attachment = ws.deserializeAttachment();
    if (ws.readyState !== 1 || !attachment || attachment.hash) return;
    const time = now();
    const space = this.store.read();
    if (INVITE_PATTERN.test(attachment.room) && !space.profiles.length && input.create !== true) {
      this.send(ws, { type: 'error', message: '아직 열린 마을이 아니야. 초대 링크를 다시 확인해 줘.' });
      ws.close(1008, 'space not found');
      return;
    }
    if ((attachment.joinBy ?? 0) < time) {
      ws.close(1008, 'join timeout');
      return;
    }
    let profile = supplied ? space.profiles.find((p) => p.hash === supplied) : undefined;
    const active = this.allUsers(space);
    if (profile && active.some((x) => x.profile.hash === profile?.hash)) {
      this.send(ws, { type: 'error', message: '이 집은 다른 탭에서 이미 사용 중이야.' });
      ws.close(1008, 'profile active');
      return;
    }
    if ((!profile && space.profiles.length >= MAX_PLAYERS) || active.length >= MAX_PLAYERS) {
      this.send(ws, { type: 'error', message: '이 공간의 집 네 채가 모두 사용 중이야.' });
      ws.close(1008, 'room full');
      return;
    }
    const first = !profile;
    if (!profile) {
      profile = createProfile(generated, space.profiles.length, name);
      if (typeof input.kind === 'string' && PLAYABLE_DECKOS.some((kind) => kind === input.kind))
        profile.kind = input.kind;
      profile.color = avatarColor(input.color, profile.kind);
      space.profiles.push(profile);
    }
    const expired = profile.busyUntil > 0 && time >= profile.busyUntil;
    const changed = first || profile.name !== name || expired;
    profile.fishing = null;
    profile.name = name;
    closeFocus(profile, time);
    if (changed) space.rev++;
    this.store.write(space);

    attachment.hash = profile.hash;
    attachment.player = { id: crypto.randomUUID() };
    delete attachment.joinBy;
    const user: Connected = { ws, profile, player: attachment.player, attachment };
    if (!isBusy(profile, time)) setDoor(user);
    ws.serializeAttachment(attachment);

    this.send(ws, {
      type: 'welcome',
      id: attachment.player.id,
      slot: profile.slot,
      token: first ? fresh : candidate,
      peers: active.map((x) => presence(x, time)),
      messages: space.messages,
      self: selfState(profile, time),
      world: worldState(space, time),
    });
    this.share({ type: 'presence', ...presence(user, time) }, ws);
    if (changed) this.broadcastWorld(space, time, ws);
    this.ctx.waitUntil(this.schedule());
  }

  private handleMessageSync(ws: WebSocket, user: Connected, space: Space): void {
    const time = now();
    const completed = this.syncFinish(user, time);
    if (completed) space.rev++;
    if (completed || closeFocus(user.profile, time)) this.store.write(space);
    this.send(ws, { type: 'state', self: selfState(user.profile, time, user.player), world: worldState(space, time) });
    if (completed) {
      this.share({ type: 'presence', ...presence(user, time) }, ws);
      this.broadcastWorld(space, time);
    }
  }

  private handleAction(ws: WebSocket, user: Connected, space: Space, input: ActionMessage): void {
    const time = now();
    const { profile, player } = user;
    const replay = profile.receipts.find((r) => r.id === input.id);
    if (replay) {
      this.send(ws, { type: 'result', ...replay, self: selfState(profile, time, player) });
      return;
    }
    const occupants =
      input.action === 'tend'
        ? this.allUsers(space, ws).flatMap((other) => {
            const { x, y } = other.player;
            return isIndoors(other, time) || x == null || y == null ? [] : [{ x, y }];
          })
        : [];
    const { result, refreshPresence, publicChanged, effect } = applyAction(user, space, input, time, occupants);
    this.store.write(space);
    if (refreshPresence) ws.serializeAttachment(user.attachment);
    this.send(ws, { type: 'result', ...result, self: selfState(profile, time, player) });
    if (refreshPresence) this.share({ type: 'presence', ...presence(user, time) }, ws);
    if (publicChanged) this.broadcastWorld(space, time);
    if (effect && !isIndoors(user, time) && player.x != null && Number.isFinite(player.x) && player.y != null) {
      this.share({
        type: 'effect',
        action: input.action,
        id: input.id,
        actorId: player.id,
        name: profile.name,
        x: player.x,
        y: player.y,
        ...(input.action === 'plant' || input.action === 'harvest' ? { index: input.index } : {}),
      });
    }
    if (input.action === 'focus-start' && result.ok) this.ctx.waitUntil(this.schedule());
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    let attachment = ws.deserializeAttachment();
    if (!attachment) return;
    const time = now();
    attachment.tokens = Math.min(
      TOKEN_BUCKET,
      attachment.tokens + Math.max(0, time - attachment.updated) * TOKEN_REFILL_PER_MS,
    );
    attachment.updated = time;
    if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_MESSAGE_BYTES || attachment.tokens < 1) {
      ws.close(1008, 'invalid message rate or size');
      return;
    }
    attachment.tokens--;
    ws.serializeAttachment(attachment);

    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      ws.close(1007, 'invalid message');
      return;
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return;

    if (!attachment.hash) {
      const join = joinEnvelope.safeParse(input);
      if (!join.success) {
        ws.close(1008, 'join first');
        return;
      }
      await this.join(ws, join.data);
      return;
    }

    const space = this.store.read();
    const user = this.actor(ws, space);
    if (!user) {
      ws.close(1008, 'invalid identity');
      return;
    }
    attachment = user.attachment;
    const { player } = user;

    if (syncEnvelope.safeParse(input).success) {
      this.handleMessageSync(ws, user, space);
      return;
    }
    if (moveEnvelope.safeParse(input).success) {
      const move = moveFields.safeParse(input);
      if (isIndoors(user, time) || !move.success) return;
      const { x: rawX, y: rawY, sleeping = false } = move.data;
      if (
        !validPosition(rawX, villageMap.bounds.x, villageMap.width) ||
        !validPosition(rawY, villageMap.bounds.y, villageMap.bounds.y + villageMap.bounds.h)
      )
        return;
      const x = Math.round(rawX * 10) / 10;
      const y = Math.round(rawY * 10) / 10;
      if (player.x === x && player.y === y && !!player.sleeping === sleeping) return;
      player.x = x;
      player.y = y;
      player.sleeping = sleeping;
      ws.serializeAttachment(attachment);
      this.share({ type: 'presence', ...presence(user, time) }, ws);
      return;
    }
    if (chatEnvelope.safeParse(input).success) {
      const chat = chatFields.safeParse(input);
      const text = chat.success ? cleanText(chat.data.text, CHAT_MAX_LENGTH) : null;
      if (!text || player.autoWorking || time - attachment.lastChat < CHAT_COOLDOWN_MS) return;
      attachment.lastChat = time;
      ws.serializeAttachment(attachment);
      const entry: ChatEntry = { type: 'chat', id: player.id, name: user.profile.name, text };
      space.messages = [...space.messages.slice(-(MAX_HISTORY - 1)), entry];
      this.store.write(space);
      this.share(entry);
      return;
    }
    const action = actionSchema.safeParse(input);
    if (action.success) this.handleAction(ws, user, space, action.data);
  }

  override webSocketClose(ws: WebSocket, code: number, reason: string): void {
    const attachment = ws.deserializeAttachment();
    if (attachment?.player?.id) this.share({ type: 'leave', id: attachment.player.id }, ws);
    if (code !== 1006) {
      try {
        ws.close(code === 1000 || code >= 3000 ? code : undefined, code === 1000 ? reason : undefined);
      } catch {
        // Already closed.
      }
    }
  }

  override webSocketError(ws: WebSocket): void {
    try {
      ws.close(1011, 'socket error');
    } catch {
      // Already closed.
    }
  }

  override async alarm(): Promise<void> {
    const time = now();
    for (const ws of this.ctx.getWebSockets('pending')) {
      const attachment = ws.deserializeAttachment();
      if (ws.readyState === 1 && !attachment?.hash && time >= (attachment?.joinBy ?? 0)) ws.close(1008, 'join timeout');
    }
    const space = this.store.read();
    const expired = space.profiles.filter((p) => p.busyUntil > 0 && time >= p.busyUntil);
    if (expired.length) {
      const users = this.allUsers(space);
      for (const p of expired) {
        closeFocus(p, time);
        const user = users.find((x) => x.profile.hash === p.hash);
        if (user) {
          user.attachment = user.ws.deserializeAttachment();
          user.player = user.attachment.player ?? user.player;
          setDoor(user);
          user.ws.serializeAttachment(user.attachment);
        }
      }
      space.rev++;
      this.store.write(space);
      const world = worldState(space, time);
      for (const user of users.filter((x) => expired.includes(x.profile))) {
        this.send(user.ws, { type: 'state', self: selfState(user.profile, time), world });
        this.share({ type: 'presence', ...presence(user, time) }, user.ws);
      }
      this.broadcastWorld(space, time);
    }
    await this.schedule();
  }
}
