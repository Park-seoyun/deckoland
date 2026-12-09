'use strict';
const MAX_PLAYERS = 4;
const MAX_CONNECTIONS = 100;
const MAX_HISTORY = 40;
const MAX_SPACES = 64;
const FOCUS_MS = 60000;
const GROW_MS = 14000;
const PLOT_COUNT = 6;
const HOME = [[448,435],[ -950,411],[1330,151],[1490,913]];
const POT = [[538,435],[-858,411],[1388,151],[1582,913]];
const LOCATION = {farm:[481,603],shop:[1364,383],fountain:[1327,691],plaza:[1166,623]};
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const TOKEN = /^[a-f0-9-]{36}$/;
const ACCESSORY = new Set(['none','leaf','flower','glasses']);
const W = 1672;
const H = 941;
const ROOM = /^[a-zA-Z0-9_-]{1,32}$/;
const KINDS = new Set(['red', 'yellow', 'blue', 'green', 'pink', 'purple', 'mint', 'coral']);
function cleanText(raw, max) {
  if (typeof raw !== 'string') return null;
  const s = raw.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ').trim();
  if (!s || [...s].length > max) return null;
  return s;
}
function validPosition(v, min, max) { return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max; }
function homeOption(v, fallback, allowColor=false) {
  if (typeof v !== 'string') return fallback;
  const type = v.trim().toLowerCase();
  return (/^[a-z0-9_-]{1,20}$/.test(type) || allowColor && /^#[a-f0-9]{6}$/.test(type)) ? type : fallback;
}
  function isBusy(profile, now) { return profile.busyUntil > now; }
  function selfState(profile, now) {
    return {
      coins:profile.coins, bought:profile.bought, potted:profile.potted, harvest:profile.harvest,
      busyUntil:isBusy(profile,now) ? profile.busyUntil : 0,
      focusStarted:isBusy(profile,now) ? profile.focusStarted : 0,
      kind:profile.kind, accessory:profile.accessory, roof:profile.roof, decor:profile.decor
    };
  }
  function worldState(space, now) {
    return {rev:space.rev, plots:[...space.plots], homes:space.profiles.map(p=>({
      slot:p.slot, name:p.name, roof:p.roof, decor:p.decor, potted:p.potted,
      busy:isBusy(p,now), busyUntil:isBusy(p,now) ? p.busyUntil : 0
    })), serverNow:now};
  }
  function presence(user, now) {
    const {player,profile} = user;
    const busy = isBusy(profile,now);
    return {id:player.id, name:profile.name, slot:profile.slot, kind:profile.kind,
      busy, accessory:profile.accessory, roof:profile.roof, decor:profile.decor,
      ...(!busy && player.x != null ? {x:player.x,y:player.y} : {})};
  }
  function closeFocus(profile, now, force=false) {
    if (!profile.busyUntil) return false;
    const old = profile.coins;
    const earned = Math.floor(Math.max(0,Math.min(now,profile.busyUntil)-profile.focusStarted)/5000)*2;
    if (earned > profile.paid) {profile.coins += earned-profile.paid; profile.paid=earned;}
    if (force || now >= profile.busyUntil) {
      profile.busyUntil=0; profile.focusStarted=0; profile.paid=0;
      return true;
    }
    return old !== profile.coins;
  }
  function setDoor(user) {
    const [x,y] = HOME[user.profile.slot];
    Object.assign(user.player, {x,y});
  }
  function inRange(user, [x,y], r) {
    return Number.isFinite(user.player.x) && Number.isFinite(user.player.y) &&
      Math.hypot(user.player.x-x,user.player.y-y) <= r;
  }
function applyAction(user,space,m,now) {
    const {profile}=user;
    const expired = profile.busyUntil > 0 && now >= profile.busyUntil;
    closeFocus(profile,now);
    if (expired) setDoor(user);
    const busy = isBusy(profile,now);
    let ok = false, message = '할 수 없는 행동이야.', publicChanged = expired, refreshPresence = expired, effect = false;
    const mark = (text, show=false, update=false, fx=false) => {
      ok=true; message=text; publicChanged ||= show; refreshPresence ||= update; effect=fx;
    };
    if (busy && m.action !== 'focus-stop') message='집중을 끝낸 뒤 할 수 있어.';
    else switch (m.action) {
      case 'plant': case 'harvest': {
        const i=m.index;
        if (!Number.isInteger(i) || i<0 || i>=PLOT_COUNT) { message='이 텃밭 칸은 사용할 수 없어.'; break; }
        if (!inRange(user,LOCATION.farm,185)) { message='텃밭에 가까이 가야 해.'; break; }
        const stamp=space.plots[i];
        if (m.action==='plant') {
          if (stamp) { message='이미 씨앗이 심겨 있어.'; break; }
          space.plots[i]=now;
          mark('공동 텃밭에 씨앗을 심었어.', true, false, true);
        } else {
          if (!stamp || now-stamp<GROW_MS) { message='아직 수확할 수 없어.'; break; }
          space.plots[i]=0; profile.harvest++;
          mark('공동 텃밭에서 수확했어!', true, false, true);
        }
        break;
      }
      case 'focus-start':
        if (!inRange(user,HOME[profile.slot],95)) { message='내 집 앞에서 시작할 수 있어.'; break; }
        profile.focusStarted=now; profile.busyUntil=now+FOCUS_MS; profile.paid=0;
        delete user.player.x; delete user.player.y;
        mark('집에서 집중을 시작했어.',true,true); break;
      case 'focus-stop':
        if (!busy && !expired) { message='지금은 집중 중이 아니야.'; break; }
        closeFocus(profile,now,true); setDoor(user);
        mark('집중을 마쳤어.',true,true); break;
      case 'buy-pot':
        if (!inRange(user,LOCATION.shop,95)) { message='상점에서 살 수 있어.'; break; }
        if (profile.bought || profile.potted) { message='이미 화분을 갖고 있어.'; break; }
        if (profile.coins < 15) { message='화분을 사려면 15코인이 필요해.'; break; }
        profile.coins-=15; profile.bought=true;
        mark('화분을 샀어. 집 앞에 놓을 수 있어.'); break;
      case 'place-pot':
        if (!inRange(user,POT[profile.slot],95)) { message='내 집 화분 자리로 가야 해.'; break; }
        if (!profile.bought || profile.potted) { message='놓을 화분이 없어.'; break; }
        profile.bought=false; profile.potted=true;
        mark('내 집 앞에 화분을 놓았어.',true); break;
      case 'style': {
        const values=[profile.kind,profile.accessory,profile.roof,profile.decor];
        if (KINDS.has(m.kind)) profile.kind=m.kind;
        if (ACCESSORY.has(m.accessory)) profile.accessory=m.accessory;
        profile.roof=homeOption(m.roof,profile.roof,true);
        profile.decor=homeOption(m.decor,profile.decor);
        const changed=values.some((v,i)=>v!==[profile.kind,profile.accessory,profile.roof,profile.decor][i]);
        mark('꾸미기를 저장했어.',changed,changed);
        break;
      }
      case 'wave':
        if (!Number.isFinite(user.player.x)) break;
        mark('손을 흔들었어.',false,false,true); break;
      case 'fountain':
        if (!inRange(user,LOCATION.fountain,125)) { message='분수 가까이 가야 해.'; break; }
        mark('분수에서 물이 튀었어.',false,false,true); break;
    }
    const result={id:m.id,ok,message};
    profile.receipts=[...profile.receipts.slice(-63),result];
    if (publicChanged) space.rev++;
    return {result,refreshPresence,publicChanged,effect};
}
module.exports={MAX_PLAYERS,MAX_CONNECTIONS,MAX_HISTORY,MAX_SPACES,FOCUS_MS,GROW_MS,PLOT_COUNT,W,H,HOME,POT,LOCATION,ROOM,ID,TOKEN,KINDS,ACCESSORY,cleanText,validPosition,homeOption,isBusy,selfState,worldState,presence,closeFocus,setDoor,applyAction};
