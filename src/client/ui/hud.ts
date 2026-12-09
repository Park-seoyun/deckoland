// DOM HUD: buttons, drawer panels, chat, toasts and the throttled status readout.
import { FOCUS_MS } from '../../shared/content';
import type { Tool } from '../../shared/gardening';
import type { Game, ModalName, Profile } from '../app';
import { connect, leaveSpace, type NetHooks } from '../net';
import type { PropsPainter } from '../render/props';
import type { Sky } from '../render/weather';
import { arrival, inviteCode, inviteLink, newRoom } from './arrival';
import { buttonEl, canvasEl, el, inputEl, selectEl } from './dom';
import { Input } from './input';

/** Action-button copy per spot. */
const ACTION_LABELS: Record<string, string> = {
  home: '집중 시작',
  shop: '화분 사기 · 15코인',
  plaza: '대화 열기',
  pot: '화분 놓기',
  mail: '우체통 열기',
  fount: '분수 보기',
};

const TOOL_LABEL: Record<Tool, string> = {
  hand: '맨손',
  hoe: '괭이',
  path: '흙길',
  tree: '묘목',
  bench: '벤치',
  mat: '돗자리',
};
const WEATHER_LABEL: Record<string, string> = { clear: '맑음', rain: '비', snow: '눈' };
const clockFormat = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });

export interface Hud {
  input: Input;
  /** Server events that need a DOM repaint. */
  hooks: NetHooks;
  /** Called a few times a second by the scene. */
  refresh(sky: Sky): void;
}

export function createHud(game: Game, painter: PropsPainter, focusCanvas: () => void, enterWorld: () => void): Hud {
  const dockButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-go]')];
  const toolButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-tool]')];
  let input: Input;
  let backToMenu = false;
  const drawer = document.querySelector<HTMLDialogElement>('#drawer')!;
  const tools = el('tools');
  const toolToggle = buttonEl('toolToggle');

  function closeTools(): boolean {
    if (tools.hidden) return false;
    tools.hidden = true;
    toolToggle.setAttribute('aria-expanded', 'false');
    if (tools.contains(document.activeElement)) focusCanvas();
    return true;
  }

  function toggleTools(): void {
    if (closeTools() || game.modal || game.arriving || game.state.start) return;
    if (game.friendChat) toggleChat();
    tools.hidden = false;
    toolToggle.setAttribute('aria-expanded', 'true');
    toolButtons.find((b) => b.dataset.tool === game.tool)?.focus();
  }

  function equip(tool: Tool): void {
    game.equip(tool);
    closeTools();
    focusCanvas();
  }

  function drawLog(): void {
    const log = el('log');
    log.replaceChildren();
    const lines = game.owner
      ? game.roomMessages
      : [{ name: '노랑', text: '잠깐 쉴래?' }, ...game.state.messages.map((m) => ({ name: m.who, text: m.text }))];
    for (const m of lines) {
      const p = document.createElement('p');
      const name = document.createElement('strong');
      const text = document.createElement('span');
      name.textContent = m.name || '덱코';
      text.textContent = m.text;
      p.append(name, text);
      log.append(p);
    }
    log.scrollTop = log.scrollHeight;
  }

  function closePanel(): void {
    input.clear();
    game.modal = null;
    game.draft = null;
    backToMenu = false;
    drawer.close();
    focusCanvas();
  }

  function openPanel(name: ModalName): void {
    input.clear();
    game.route = [];
    game.target = null;
    closeTools();
    if (game.friendChat) toggleChat();
    backToMenu = name !== 'menu' && (backToMenu || game.modal === 'menu');
    game.modal = name;
    buttonEl('menuBack').hidden = !backToMenu;
    for (const p of document.querySelectorAll<HTMLElement>('[data-panel]')) p.hidden = p.dataset.panel !== name;
    if (name === 'style') {
      game.draft = {
        kind: game.state.kind,
        accessory: game.state.accessory,
        roof: game.state.roof,
        decor: game.state.decor,
      };
      for (const [k, v] of Object.entries(game.draft)) selectEl(k).value = v;
      painter.portrait(canvasEl('portrait'), game.draft.kind, game.draft.accessory);
    }
    if (name === 'join') {
      buttonEl('leaveSpace').hidden = game.netStatus === 'solo';
      el('joinFields').hidden = !!game.owner;
      el('joinTitle').textContent = game.owner ? '이 마을' : '함께 플레이';
      if (game.roomName) inputEl('room').value = game.roomName;
      buttonEl('createSpace').hidden = !!game.owner;
      inputEl('nickname').value = game.profileName || game.state.name || inputEl('nickname').value;
      buttonEl('copyInvite').hidden = !game.owner;
      inputEl('visibleInvite').hidden = true;
      el('joinStatus').textContent = '';
      const options = [...document.querySelectorAll<HTMLInputElement>('[name="join-kind"]')];
      const selected = options.find((option) => option.value === game.state.kind) ?? options[0];
      if (selected) selected.checked = true;
      for (const option of options) {
        const portrait = option.parentElement?.querySelector('canvas');
        if (portrait) painter.portrait(portrait, option.value, 'none');
      }
    }
    if (name === 'settings') {
      for (const k of ['weather', 'time'] as const) selectEl(`set-${k}`).value = game.state[k];
      inputEl('lowMotion').checked = game.state.lowMotion;
    }
    if (!drawer.open) drawer.showModal();
    buttonEl('closeModal').focus();
  }

  const act = (): void => void game.act();
  const toggleChat = (): void => {
    game.toggleChat();
    if (game.friendChat) {
      closeTools();
      drawLog();
    } else focusCanvas();
  };

  input = new Input(game, { act, equip, openPanel, closePanel, toggleChat, toggleTools, closeTools });
  drawer.addEventListener('cancel', (e) => {
    e.preventDefault();
    closePanel();
  });
  el('stage').addEventListener('pointerdown', (e) => {
    if (e.target instanceof Element && !e.target.closest('.tool-control')) closeTools();
  });
  const hooks: NetHooks = {
    drawLog,
    closePanel,
    entered: enterWorld,
    connectFailed: (message) => {
      el('joinStatus').textContent = message;
    },
  };
  const start = arrival(game, painter, enterWorld, hooks);
  function joinKind() {
    return document.querySelector<HTMLInputElement>('[name="join-kind"]:checked')?.value;
  }

  // ---- actions ----
  buttonEl('wave').onclick = () => {
    if (!game.owner || game.state.start || Date.now() - game.lastWave < 1200) return;
    if (game.locationAction('wave')) {
      game.lastWave = Date.now();
      game.waveEnds = game.t + 2;
      game.sound.beep(490, 0.06);
    }
  };
  for (const b of dockButtons)
    b.addEventListener('click', () => {
      closePanel();
      game.go(game.places[b.dataset.go!]!);
    });
  for (const b of toolButtons) b.addEventListener('click', () => equip(b.dataset.tool as Tool));
  toolToggle.onclick = toggleTools;
  buttonEl('menuToggle').onclick = () => openPanel('menu');
  buttonEl('menuBack').onclick = () => openPanel('menu');
  buttonEl('focus').onclick = act;
  buttonEl('go').onclick = act;
  buttonEl('wardrobe').onclick = () => openPanel('style');
  buttonEl('settings').onclick = () => openPanel('settings');
  buttonEl('net').onclick = () => openPanel('join');
  buttonEl('closeModal').onclick = closePanel;
  buttonEl('chatToggle').onclick = () => {
    closePanel();
    toggleChat();
  };
  buttonEl('chatClose').onclick = toggleChat;

  for (const k of ['kind', 'accessory', 'roof', 'decor'] as const) {
    selectEl(k).onchange = () => {
      if (!game.draft) return;
      game.draft[k] = selectEl(k).value;
      painter.portrait(canvasEl('portrait'), game.draft.kind, game.draft.accessory);
    };
  }
  buttonEl('saveStyle').onclick = () => {
    if (!game.draft) return;
    if (game.owner) {
      game.locationAction('style', { ...game.draft });
      return;
    }
    Object.assign(game.state, game.draft);
    game.save();
    closePanel();
    game.notice('덱코와 집 외관을 꾸몄어.');
  };
  for (const k of ['weather', 'time'] as const) {
    selectEl(`set-${k}`).onchange = () => {
      const value = selectEl(`set-${k}`).value;
      if (k === 'weather') game.state.weather = value as Profile['weather'];
      else game.state.time = value as Profile['time'];
      game.save();
    };
  }
  inputEl('lowMotion').onchange = () => {
    game.state.lowMotion = inputEl('lowMotion').checked;
    game.save();
  };
  buttonEl('sound').onclick = () => {
    try {
      const on = game.sound.toggle();
      buttonEl('sound').textContent = on ? '소리 켬' : '소리 끔';
      buttonEl('sound').setAttribute('aria-pressed', String(on));
    } catch {
      game.notice('이 브라우저에서는 효과음을 켤 수 없어.');
    }
  };

  // ---- chat ----
  const chatInput = inputEl('chatInput');
  chatInput.addEventListener('compositionstart', () => (game.composing = true));
  chatInput.addEventListener('compositionend', () => (game.composing = false));
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.isComposing || game.composing || e.keyCode === 229)) e.preventDefault();
  });
  el('chatForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const text = chatInput.value.trim();
    if (!text || !game.friendChat || game.composing || game.state.start) return;
    if (game.netStatus !== 'solo') {
      if (!game.owner || game.socket?.readyState !== 1) {
        game.notice('연결이 돌아오면 채팅할 수 있어.');
        return;
      }
      game.send({ type: 'chat', text });
    } else {
      game.state.messages.push({ who: '나', text }, { who: '노랑', text: '좋아, 광장에서 쉬었다 가자!' });
      game.state.messages = game.state.messages.slice(-14);
      game.save();
      drawLog();
    }
    chatInput.value = '';
  });

  // ---- shared space ----
  el('joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const room = inviteCode(inputEl('room').value);
    const name = inputEl('nickname').value.trim();
    if (room && name) connect(game, room, name, hooks, { kind: joinKind() });
    else el('joinStatus').textContent = '이름과 마을 코드를 확인해 줘.';
  });
  buttonEl('createSpace').onclick = () => {
    const name = inputEl('nickname').value.trim();
    if (!name) return inputEl('nickname').focus();
    const room = newRoom();
    inputEl('room').value = room;
    connect(game, room, name, hooks, { kind: joinKind(), create: true });
  };
  buttonEl('copyInvite').onclick = async () => {
    if (!game.owner) return;
    const link = inviteLink(game.activeRoom);
    try {
      await navigator.clipboard.writeText(link);
      el('joinStatus').textContent = '초대 링크를 복사했어.';
    } catch {
      const field = inputEl('visibleInvite');
      field.hidden = false;
      field.value = link;
      field.focus();
      field.select();
    }
  };
  buttonEl('leaveSpace').onclick = () => leaveSpace(game, hooks);
  window.addEventListener('focus', () => {
    if (game.owner) game.send({ type: 'sync' });
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && game.owner) game.send({ type: 'sync' });
    if (document.hidden) input.clear();
  });

  // ---- throttled readout ----
  function refresh(sky: Sky): void {
    start.ready();
    const near = game.near();
    const msLeft = game.state.start
      ? Math.max(0, (game.onlineSelf?.busyUntil ?? game.state.start + FOCUS_MS) - game.worldNow())
      : 0;
    el('wallet').textContent = String(game.state.coins);
    el('where').textContent = game.places[near ?? '']?.label ?? (game.p.x < 0 ? '과수원' : '강변');
    el('weatherLabel').textContent = WEATHER_LABEL[sky.weather] ?? '맑음';
    el('clock').textContent = clockFormat.format(new Date());

    const land = !game.state.start ? game.landHint() : null;
    const label = land?.label ?? (game.tool === 'hand' ? ACTION_LABELS[near ?? ''] : '');
    el('actionLabel').textContent = label ?? '';
    el('actionKey').textContent = input.padConnected ? 'A' : 'E';
    buttonEl('go').hidden = !label || !!game.state.start || game.friendChat;
    if (game.state.start) closeTools();
    el('equipped').textContent = TOOL_LABEL[game.tool];
    toolToggle.setAttribute('aria-label', `도구: ${TOOL_LABEL[game.tool]}`);
    for (const b of toolButtons) b.setAttribute('aria-pressed', String(b.dataset.tool === game.tool));
    const fruit = el('fruitCount');
    fruit.hidden = !game.state.fruit;
    fruit.textContent = `과일 ${game.state.fruit}`;

    buttonEl('wave').hidden =
      !game.owner ||
      !!game.state.start ||
      ![...game.peers.values()].some(
        (m) => !m.busy && Number.isFinite(m.x) && Math.hypot(game.p.x - (m.x ?? 0), game.p.y - (m.y ?? 0)) < 132,
      );
    const count = el('spaceCount');
    count.hidden = !game.owner;
    count.textContent = game.owner ? `${game.peers.size + 1}명` : '';
    el('unread').hidden = game.queued === 0;
    el('unread').textContent = String(game.queued);
    buttonEl('chatToggle').textContent = game.queued ? `대화 ${game.queued}` : '대화';
    if (!game.spaceEvents.some((e) => e.expires > Date.now())) el('spaceEvent').hidden = true;

    const focusing = !!game.state.start;
    el('focusRoom').hidden = !focusing;
    el('stage').classList.toggle('in-focus', focusing);
    if (focusing) {
      const seconds = Math.ceil(msLeft / 1000);
      el('timer').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      (el('focusProgress') as HTMLProgressElement).value = (FOCUS_MS - msLeft) / FOCUS_MS;
    }
    for (const b of dockButtons) b.disabled = focusing;
    if (game.toastUntil && Date.now() > game.toastUntil) {
      el('note').textContent = '';
      game.toastUntil = 0;
    }
  }

  return { input, hooks, refresh };
}
