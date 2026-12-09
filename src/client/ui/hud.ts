// DOM HUD: buttons, drawer panels, chat, toasts and the throttled status readout.
import { FOCUS_MS, GROW_MS } from '../../shared/content';
import type { Game, ModalName, Profile } from '../app';
import { connect, leaveSpace, type NetHooks } from '../net';
import type { PropsPainter } from '../render/props';
import type { Sky } from '../render/weather';
import { buttonEl, canvasEl, el, inputEl, selectEl } from './dom';
import { Input } from './input';

/** Action-button copy per spot. */
const ACTION_LABELS: Record<string, string> = {
  home: '집에서 일하기',
  farm: '심기 · 수확',
  shop: '화분 사기 · 15코인',
  plaza: '광장 대화',
  pot: '화분 놓기',
  mail: '우체통 열기',
  bench: '벤치에서 쉬기',
  fount: '분수 보기',
  trail: '산책길 표지판',
  picnic: '벤치에서 쉬기',
  fruit: '귤나무 흔들기',
};

const WEATHER_LABEL: Record<string, string> = { clear: '☀ 맑음', rain: '☂ 비', snow: '❄ 눈' };
const DAYPART_LABEL: Record<string, string> = { day: '낮', evening: '저녁', night: '밤' };
const clockFormat = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });

export interface Hud {
  input: Input;
  /** Server events that need a DOM repaint. */
  hooks: NetHooks;
  /** Called a few times a second by the scene. */
  refresh(sky: Sky): void;
}

export function createHud(game: Game, painter: PropsPainter, focusCanvas: () => void): Hud {
  const dockButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-go]')];
  let input: Input;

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
    el('drawer').hidden = true;
    focusCanvas();
  }

  function openPanel(name: ModalName): void {
    input.clear();
    game.route = [];
    game.target = null;
    game.modal = name;
    el('drawer').hidden = false;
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
      if (game.roomName) inputEl('room').value = game.roomName;
      if (game.profileName) inputEl('nickname').value = game.profileName;
    }
    if (name === 'settings') {
      for (const k of ['weather', 'time'] as const) selectEl(`set-${k}`).value = game.state[k];
      inputEl('lowMotion').checked = game.state.lowMotion;
    }
    buttonEl('closeModal').focus();
  }

  const act = (): void => void game.act();
  const toggleChat = (): void => {
    game.toggleChat();
    if (game.friendChat) drawLog();
  };

  input = new Input(game, { act, openPanel, closePanel, toggleChat });
  const hooks: NetHooks = { drawLog, closePanel };

  // ---- actions ----
  buttonEl('wave').onclick = () => {
    if (!game.owner || game.state.start || Date.now() - game.lastWave < 1200) return;
    if (game.locationAction('wave')) {
      game.lastWave = Date.now();
      game.waveEnds = game.t + 2;
      game.sound.beep(490, 0.06);
    }
  };
  for (const b of dockButtons) b.addEventListener('click', () => game.go(game.places[b.dataset.go!]!));
  buttonEl('focus').onclick = () =>
    game.state.start
      ? game.act()
      : game.near() === 'home'
        ? game.act('home')
        : game.go(game.places.home!, () => game.act('home'));
  buttonEl('go').onclick = () => void (game.state.start || game.near() ? game.act() : game.go(game.places.home!));
  buttonEl('leaveHome').onclick = act;
  buttonEl('wardrobe').onclick = () => openPanel('style');
  buttonEl('settings').onclick = () => openPanel('settings');
  buttonEl('net').onclick = () => openPanel('join');
  buttonEl('closeModal').onclick = closePanel;
  buttonEl('chatToggle').onclick = toggleChat;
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
    const room = inputEl('room').value.trim();
    const name = inputEl('nickname').value.trim();
    if (room && name) connect(game, room, name, hooks);
  });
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
    const near = game.near();
    const msLeft = game.state.start
      ? Math.max(0, (game.onlineSelf?.busyUntil ?? game.state.start + FOCUS_MS) - game.worldNow())
      : 0;
    el('wallet').textContent = String(game.state.coins);
    el('where').textContent = game.state.start
      ? '일하는 중'
      : (game.places[near ?? '']?.label ?? (game.p.x < -25 ? '과수원길' : '강변 마을'));
    el('weatherLabel').textContent = WEATHER_LABEL[sky.weather] ?? '맑음';
    el('daypart').textContent = DAYPART_LABEL[sky.time] ?? '낮';
    el('clock').textContent = clockFormat.format(new Date());
    buttonEl('focus').textContent = game.state.start ? '집중 끝내기' : '일하기';

    const plotIndex = near === 'farm' ? game.currentPlot() : null;
    const plot = plotIndex == null ? null : (game.state.plots[plotIndex] ?? 0);
    const growing = !!plot && game.worldNow() - plot < GROW_MS;
    const go = buttonEl('go');
    go.textContent = game.state.start
      ? '마을 나가기'
      : plotIndex != null
        ? !plot
          ? '씨앗 심기'
          : growing
            ? '자라는 중'
            : '수확하기'
        : (ACTION_LABELS[near ?? ''] ?? '');
    go.disabled = plotIndex != null && (growing || Date.now() < game.plotCooldown);
    go.hidden = !game.state.start && !near;

    buttonEl('wave').hidden =
      !game.owner ||
      !!game.state.start ||
      ![...game.peers.values()].some(
        (m) => !m.busy && Number.isFinite(m.x) && Math.hypot(game.p.x - (m.x ?? 0), game.p.y - (m.y ?? 0)) < 132,
      );
    const count = el('spaceCount');
    count.hidden = !game.owner;
    count.textContent = game.owner ? `${game.peers.size + 1}명` : '';
    el('help').textContent = input.padConnected ? '스틱 이동 · A 행동 · X 인사' : '이동 WASD · 땅 탭　행동 E';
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
