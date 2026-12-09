// Game state and rules that run in the browser: solo play, plus the client side of a shared space.
// Rendering reads this object; only `net.ts` talks to the server.
import { COIN_EVERY_MS, COINS_PER_TICK, FOCUS_MS, GROW_MS, POT_PRICE, STARTING_COINS } from '../shared/content';
import type { ChatEntry, Presence, SelfState, WorldState } from '../shared/protocol';
import { PLOT_COUNT, type Point, villageMap } from '../shared/village';
import { Sound } from './audio';
import { SCENE_SPOTS } from './render/atlas';
import { el } from './ui/dom';
import { clear, plan } from './world';

export type NetStatus = 'solo' | 'connecting' | 'online' | 'reconnecting';
export type ModalName = 'style' | 'settings' | 'join';
export type ActionKey =
  | 'focus-start'
  | 'focus-stop'
  | 'buy-pot'
  | 'place-pot'
  | 'fountain'
  | 'plant'
  | 'harvest'
  | 'style'
  | 'wave';

export interface SoloMessage {
  who: string;
  text: string;
}

/** The player's own profile, as saved in this browser for solo play. */
export interface Profile {
  coins: number;
  /** Epoch start of the current solo focus session, or 0. */
  start: number;
  paid: number;
  potted: boolean;
  bought: boolean;
  harvest: number;
  plots: number[];
  messages: SoloMessage[];
  kind: string;
  accessory: string;
  roof: string;
  decor: string;
  weather: 'auto' | 'clear' | 'rain' | 'snow';
  time: 'auto' | 'day' | 'evening' | 'night';
  lowMotion: boolean;
}

export interface StyleDraft {
  kind: string;
  accessory: string;
  roof: string;
  decor: string;
}

export interface Peer extends Presence {
  drawX?: number;
  drawY?: number;
  spoke?: { text: string; until: number };
}

export interface Fx {
  x: number;
  y: number;
  dx: number;
  dy: number;
  life: number;
  duration: number;
  kind: 'water' | 'bloom';
}

export interface Place extends Point {
  label?: string;
}

/** Same localStorage key as the prototype, so existing saves carry over. */
const SAVE_KEY = 'decko-village-riverside-v2';
export const TOKEN_KEY = `${SAVE_KEY}-room-tokens`;

export const defaultProfile = (): Profile => ({
  coins: STARTING_COINS,
  start: 0,
  paid: 0,
  potted: false,
  bought: false,
  harvest: 0,
  plots: Array<number>(PLOT_COUNT).fill(0),
  messages: [],
  kind: 'red',
  accessory: 'none',
  roof: 'original',
  decor: 'none',
  weather: 'auto',
  time: 'auto',
  lowMotion: false,
});

function readSaved(key: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Center of a farm plot. */
export function plotCenter(index: number): Point {
  const r = villageMap.plots[index]!;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export class Game {
  state: Profile = { ...defaultProfile(), ...readSaved(SAVE_KEY) };
  /** The solo profile, parked while online. */
  soloState: Profile = this.state;
  slot = 0;
  /** My player id inside the shared space, or null while solo. */
  owner: string | null = null;
  socket: WebSocket | null = null;
  peers = new Map<string, Peer>();
  roomMessages: ChatEntry[] = [];
  queued = 0;
  sentAt = 0;
  lastPacket = '';
  draft: StyleDraft | null = null;
  modal: ModalName | null = null;
  composing = false;
  activeRoom = '';
  /** Foot position in world pixels. */
  p: Point = { x: 468, y: 472 };
  route: Point[] = [];
  target: { goal: Point; action: (() => void) | null } | null = null;
  friendChat = false;
  chosenPlot: number | null = null;
  /** Seconds since the scene started; drives animation. */
  t = 0;
  toastUntil = 0;
  /** -1 faces left, 1 faces right. */
  face = 1;
  walked = false;
  wasWalking = false;
  land = 0;
  vx = 0;
  vy = 0;
  fx: Fx[] = [];
  lastStep = 0;
  lastStop = 0;
  plotCooldown = 0;
  netStatus: NetStatus = 'solo';
  retryCount = 0;
  retryTimer = 0;
  roomName = '';
  profileName = '';
  worldState: (WorldState & { serverNow?: number }) | null = null;
  onlineSelf: SelfState | null = null;
  clockSkew = 0;
  netTimer = 0;
  actionNo = 0;
  /** Action id per pending key ("plant:3"), so slow replies do not duplicate. */
  actionPending = new Map<string, string>();
  movePad: Point | null = null;
  waveEnds = 0;
  lastWave = 0;
  spaceEvents: { msg: string; expires: number }[] = [];
  worldReady = false;
  roomTokens: Record<string, string> = {};
  places: Record<string, Place> = {};
  readonly sound = new Sound();

  constructor() {
    try {
      const tokens: unknown = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null');
      if (tokens && typeof tokens === 'object') this.roomTokens = tokens as Record<string, string>;
    } catch {
      // No saved tokens.
    }
    for (const [name, place] of Object.entries(villageMap.places)) this.places[name] = { ...place };
    this.places.home = { ...this.homePlace(0), label: '내 집' };
    this.places.pot = this.potPlace(0);
    if (this.state.start) {
      this.p = { ...this.places.home };
      queueMicrotask(() => this.sync());
    }
  }

  homePlace(slot: number): Point {
    const home = villageMap.homes[slot] ?? villageMap.homes[0]!;
    return { x: home.door.x, y: home.door.y };
  }

  potPlace(slot: number): Point {
    const home = villageMap.homes[slot] ?? villageMap.homes[0]!;
    return { x: home.decor.x + 18, y: home.door.y };
  }

  save(): void {
    try {
      if (this.owner) {
        this.soloState.time = this.state.time;
        this.soloState.weather = this.state.weather;
        this.soloState.lowMotion = this.state.lowMotion;
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.soloState));
      } else localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      // Storage is full or blocked; the session still works.
    }
  }

  tokenKey(room: string, name: string): string {
    return `${room.toLowerCase()}|${name.normalize('NFC')}`;
  }

  /** Server time, corrected by the latest observed clock skew. */
  worldNow(): number {
    return Date.now() + (this.owner ? this.clockSkew : 0);
  }

  notice(text: string): void {
    el('note').textContent = text;
    this.toastUntil = Date.now() + 3800;
  }

  noteEvent(msg: string): void {
    if (!msg) return;
    this.spaceEvents.push({ msg, expires: Date.now() + 3200 });
    this.spaceEvents = this.spaceEvents.slice(-2);
    el('spaceEvent').textContent = msg;
    el('spaceEvent').hidden = false;
  }

  burst(x: number, y: number, kind: Fx['kind']): void {
    for (let i = 0; i < 7; i++) {
      const a = (i + 0.5) * ((Math.PI * 2) / 7);
      this.fx.push({
        x,
        y,
        dx: Math.cos(a) * (13 + i * 2),
        dy: Math.sin(a) * 19 - 15,
        life: 0,
        duration: 0.43 + i * 0.035,
        kind,
      });
    }
  }

  /** Applies the server's view of my profile. */
  palette(self: SelfState): void {
    this.onlineSelf = self;
    for (const k of ['coins', 'bought', 'potted', 'kind', 'accessory', 'roof', 'decor', 'harvest'] as const) {
      if (self[k] !== undefined) (this.state as unknown as Record<string, unknown>)[k] = self[k];
    }
    this.state.start = self.focusStarted ?? (self.busyUntil ? self.busyUntil - FOCUS_MS : 0);
    if (this.state.start) {
      this.friendChat = false;
      el('chat').hidden = true;
      this.route = [];
      this.target = null;
    }
  }

  /** Applies a world broadcast, ignoring stale revisions. */
  world(w: WorldState | undefined): void {
    if (!w || !Array.isArray(w.plots) || w.plots.length !== PLOT_COUNT) return;
    if (Number.isFinite(w.serverNow)) this.clockSkew = w.serverNow! - Date.now();
    if (this.worldState && w.rev < this.worldState.rev) return;
    if (this.worldState && w.rev > this.worldState.rev) {
      for (let i = 0; i < PLOT_COUNT; i++) {
        if (w.plots[i] !== this.worldState.plots[i]) {
          const f = plotCenter(i);
          this.burst(f.x, f.y, w.plots[i] ? 'water' : 'bloom');
        }
      }
    }
    this.worldState = w;
    this.state.plots = w.plots.slice();
    this.worldReady = true;
  }

  /** Sends an action to the server, at most once per key until the result arrives. */
  locationAction(action: ActionKey, fields: Record<string, unknown> = {}): boolean {
    if (!this.owner || this.socket?.readyState !== 1 || !this.worldReady) {
      this.notice('스페이스와 연결된 뒤 다시 해 봐.');
      return false;
    }
    const key = `${action}:${fields.index ?? ''}`;
    if (this.actionPending.has(key)) return false;
    const id = crypto.randomUUID?.() ?? `${Math.random().toString(36).slice(2)}-${++this.actionNo}`;
    this.actionPending.set(key, id);
    this.publish(true);
    this.send({ type: 'action', id, action, ...fields });
    setTimeout(() => {
      if (this.actionPending.get(key) !== id) return;
      this.actionPending.delete(key);
      this.send({ type: 'sync' });
      this.notice('연결이 느려. 스페이스 상태를 다시 확인하는 중이야.');
    }, 5500);
    return true;
  }

  /** Reports focus progress; online this is a keep-alive sync at most every 4.7 s. */
  sync(now = Date.now()): void {
    if (this.owner) {
      if (now - this.netTimer > 4700) {
        this.netTimer = now;
        this.send({ type: 'sync' });
      }
      return;
    }
    if (!this.state.start) return;
    const elapsed = Math.max(0, Math.min(now - this.state.start, FOCUS_MS));
    const earned = Math.floor(elapsed / COIN_EVERY_MS) * COINS_PER_TICK;
    let changed = false;
    if (earned > this.state.paid) {
      this.state.coins += earned - this.state.paid;
      this.state.paid = earned;
      changed = true;
    }
    if (elapsed >= FOCUS_MS) {
      this.state.start = 0;
      this.state.paid = 0;
      changed = true;
      this.notice('집중 끝! 코인을 받았어. 이제 마을로 나가 봐.');
    }
    if (changed) {
      this.save();
      this.publish(true);
    }
  }

  /** Nearest labeled spot within reach, or null. */
  near(): string | null {
    let key: string | null = null;
    let best = 65;
    for (const [k, q] of Object.entries(this.places)) {
      if (k === 'pot' && (!this.state.bought || this.state.potted)) continue;
      const d = Math.hypot(this.p.x - q.x, this.p.y - q.y);
      if (d < best) {
        best = d;
        key = k;
      }
    }
    return key;
  }

  currentPlot(): number {
    if (this.chosenPlot != null && this.near() === 'farm') return this.chosenPlot;
    let i = 0;
    for (let j = 0; j < PLOT_COUNT; j++) if (this.distanceTo(plotCenter(j)) < this.distanceTo(plotCenter(i))) i = j;
    return i;
  }

  private distanceTo(q: Point): number {
    return Math.hypot(this.p.x - q.x, this.p.y - q.y);
  }

  /** Walks to a spot, then runs an action. */
  go(goal: Point, action: (() => void) | null = null): boolean {
    if (this.state.start) {
      this.notice('집중을 마치면 나갈 수 있어.');
      return false;
    }
    this.route = plan(this.p, goal);
    this.target = this.route.length ? { goal, action } : null;
    if (!this.route.length) this.notice('그쪽으로는 걸어갈 수 없어.');
    return !!this.route.length;
  }

  garden(i: number): void {
    if (Date.now() < this.plotCooldown) return;
    const stamp = this.state.plots[i];
    const now = this.worldNow();
    const f = plotCenter(i);
    if (this.owner) {
      if (stamp && now - stamp < GROW_MS) {
        this.notice('새싹이 크는 중이야.');
        return;
      }
      this.locationAction(stamp ? 'harvest' : 'plant', { index: i });
      return;
    }
    if (!stamp) {
      this.state.plots[i] = now;
      this.burst(f.x, f.y, 'water');
      this.sound.beep(440, 0.07);
      this.notice('씨앗을 심고 물을 줬어. 잠시 뒤에 자라.');
    } else if (now - stamp >= GROW_MS) {
      this.state.plots[i] = 0;
      this.state.harvest++;
      this.burst(f.x, f.y, 'bloom');
      this.sound.beep(660, 0.1);
      this.notice(`수확했어! 수확 기록 ${this.state.harvest}개`);
    } else {
      this.notice('새싹이 크는 중이야.');
      return;
    }
    this.save();
  }

  /** Does whatever the current spot offers. */
  act(key: string | null = this.near()): void {
    this.sync();
    if (this.owner) {
      if (this.state.start) return void this.locationAction('focus-stop');
      if (key === 'home') return void this.locationAction('focus-start');
      if (key === 'shop') return void this.locationAction('buy-pot');
      if (key === 'pot') return void this.locationAction('place-pot');
      if (key === 'fount') return void this.locationAction('fountain');
    }
    if (this.state.start) {
      this.state.start = 0;
      this.state.paid = 0;
      this.save();
      this.publish(true);
      this.notice('집중을 마쳤어.');
    } else if (key === 'home') {
      this.p = { ...this.places.home! };
      this.state.start = Date.now();
      this.state.paid = 0;
      this.route = [];
      this.target = null;
      this.friendChat = false;
      el('chat').hidden = true;
      this.save();
      this.publish(true);
      this.notice('집 안에서 일하는 중. 동료에게는 집 외관만 보여.');
    } else if (key === 'farm') this.garden(this.currentPlot());
    else if (key === 'shop') {
      if (this.state.bought || this.state.potted) return void this.notice('이 시연의 화분은 한 개야.');
      if (this.state.coins < POT_PRICE) return void this.notice(`화분은 ${POT_PRICE}코인. 집에서 조금 일해 볼까?`);
      this.state.coins -= POT_PRICE;
      this.state.bought = true;
      this.save();
      this.notice('화분을 샀어. 내 집 앞에서 내려놓자!');
    } else if (key === 'pot') {
      this.state.potted = true;
      this.state.bought = false;
      this.burst(this.places.pot!.x, this.places.pot!.y, 'bloom');
      this.sound.beep(588, 0.09);
      this.save();
      this.notice('집 앞에 화분을 놓았어!');
    } else if (key === 'plaza') this.toggleChat();
    else if (key === 'trail') this.notice('광장보다 한적한 과수원길이야. 더 걸으면 피크닉 벤치가 나와.');
    else if (key === 'picnic') {
      this.land = 1;
      this.lastStop = this.t;
      this.notice('과수원에서 잠깐 앉아 쉬었어.');
      this.sound.beep(290, 0.12);
    } else if (key === 'fruit') {
      this.burst(SCENE_SPOTS.fruitTree.x, SCENE_SPOTS.fruitTree.y, 'bloom');
      this.notice('나뭇가지가 살짝 흔들렸어.');
      this.sound.beep(520, 0.12);
    } else if (key === 'mail') this.notice('우체통은 비어 있어. 광장에 나가서 인사해 볼까?');
    else if (key === 'bench') {
      this.land = 1;
      this.lastStop = this.t;
      this.notice('벤치에 잠깐 쉬어 가.');
      this.sound.beep(320, 0.12);
    } else if (key === 'fount') {
      this.burst(SCENE_SPOTS.fountainMist.x, SCENE_SPOTS.fountainMist.y, 'water');
      this.sound.beep(410, 0.1);
      this.notice('분수 물소리가 시원하다.');
    } else this.notice('집, 텃밭, 광장, 상점 가까이에서 행동할 수 있어.');
  }

  toggleChat(): void {
    if (this.state.start) {
      this.notice('집중을 끝내면 광장 대화를 열 수 있어.');
      return;
    }
    this.friendChat = !this.friendChat;
    el('chat').hidden = !this.friendChat;
    if (this.friendChat) {
      this.queued = 0;
      el('chatToggle').textContent = '채팅';
    }
  }

  /** Shares my position and look; packets are throttled and deduplicated. */
  publish(force = false): void {
    if (!this.owner) return;
    const o: { type: 'move'; x?: number; y?: number } = { type: 'move' };
    if (!this.state.start) {
      o.x = Math.round(this.p.x);
      o.y = Math.round(this.p.y);
    }
    const packet = JSON.stringify(o);
    if (!force && (packet === this.lastPacket || Date.now() - this.sentAt < 95)) return;
    this.sentAt = Date.now();
    this.lastPacket = packet;
    this.send(o);
  }

  send(message: unknown): void {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(message));
  }

  /** Points `home` and `pot` at my house and stands me at the door. */
  setSlot(n: number): void {
    this.slot = Number.isInteger(n) && villageMap.homes[n] ? n : 0;
    this.places.home = { ...this.homePlace(this.slot), label: '내 집' };
    this.places.pot = { ...this.potPlace(this.slot), label: '화분 자리' };
    this.p = { ...this.places.home };
    this.route = [];
    this.target = null;
  }

  /** Whether a tap on the ground is on walkable ground (used when resuming). */
  isClear(x: number, y: number): boolean {
    return clear(x, y);
  }
}
