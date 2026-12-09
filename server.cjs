'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { WebSocket, WebSocketServer } = require('ws');

const {MAX_PLAYERS,MAX_CONNECTIONS,MAX_HISTORY,MAX_SPACES,PLOT_COUNT,W,H,ROOM,ID,TOKEN,cleanText,validPosition,isBusy,selfState,worldState,presence,closeFocus,setDoor,applyAction}=require('./world-rules.cjs');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};
const ENTRY_FILES = new Set(['/index.html', '/game.js', '/weather.js', '/style.css', '/chat.js', '/ui.js', '/app.js']);
const STATIC_PREFIXES = new Set(['assets', 'vendor']);
function socketId(id) { return randomUUID().slice(0, 12) + id.toString(36); }

function createVillageServer({host='127.0.0.1', root=__dirname, dataFile=null, clock=Date.now}={}) {
  const base = fs.realpathSync(root);
  const spaces = new Map();
  if (dataFile) {
    dataFile = path.resolve(dataFile);
    fs.mkdirSync(path.dirname(dataFile), {recursive:true});
    try {
      const raw = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
      if (raw.version !== 1 || !Array.isArray(raw.spaces)) throw Error('Invalid village data format');
      for (const [key, v] of raw.spaces) {
        if (!ROOM.test(key) || !Array.isArray(v.plots) || v.plots.length !== PLOT_COUNT ||
            !Array.isArray(v.profiles) || v.profiles.length > MAX_PLAYERS) throw Error('Invalid village snapshot');
        spaces.set(key, v);
      }
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  function persist() {
    if (!dataFile) return;
    const temp = dataFile + '.' + process.pid + '.tmp';
    try {
      fs.writeFileSync(temp, JSON.stringify({version:1, spaces:[...spaces]}), {mode:0o600});
      fs.renameSync(temp, dataFile);
    } catch (e) { try { fs.unlinkSync(temp); } catch {} throw e; }
  }
  const rooms = new Map();
  const users = new WeakMap();
  let counter = 0;
  const knownHosts = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
  if (host === '0.0.0.0' || host === '::') {
    for (const group of Object.values(os.networkInterfaces())) for (const net of group || []) {
      if (net.family === 'IPv4') knownHosts.add(net.address);
      if (net.family === 'IPv6' && !net.address.startsWith('fe80:')) knownHosts.add('[' + net.address + ']');
    }
  } else if (host) {
    knownHosts.add(host.toLowerCase());
    if (host.includes(':') && !host.startsWith('[')) knownHosts.add('[' + host.toLowerCase() + ']');
  }
  function requestOrigin(req) {
    const hostHeader = req.headers.host;
    if (typeof hostHeader !== 'string' || !/^(?:[\w.-]+|\[[\da-fA-F:]+\])(?::\d{1,5})?$/.test(hostHeader)) return null;
    try {
      const url = new URL('http://' + hostHeader);
      if (knownHosts.has(url.hostname)) return url.origin;
    } catch {}
    return null;
  }
  const httpServer = http.createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (!requestOrigin(req)) { res.writeHead(421).end('Misdirected Request'); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, {Allow:'GET, HEAD'}).end(); return; }
    let p;
    try {
      // Reject traversal before URL parsing, which can otherwise collapse path segments.
      const raw = decodeURIComponent(req.url.split(/[?#]/, 1)[0]);
      if (!raw.startsWith('/') || raw.startsWith('//') || /[\\\u0000]/.test(raw) || raw.split('/').some(x=>x==='.' || x==='..')) throw Error();
      p = raw === '/' ? '/index.html' : raw;
    } catch { res.writeHead(400).end('Bad Request'); return; }
    const parts = p.split('/').slice(1);
    if ((!ENTRY_FILES.has(p) && !(STATIC_PREFIXES.has(parts[0]) && parts.length > 1 && parts.every(x=>x && !x.startsWith('.')))) || !MIME[path.extname(p).toLowerCase()]) {
      res.writeHead(404).end('Not Found'); return;
    }
    fs.realpath(path.join(base, ...parts), (err, target) => {
      if (err || !target.startsWith(base + path.sep)) { res.writeHead(404).end('Not Found'); return; }
      fs.stat(target, (error, stat) => {
        if (error || !stat.isFile()) { res.writeHead(404).end('Not Found'); return; }
        res.writeHead(200, {'Content-Type':MIME[path.extname(p).toLowerCase()], 'Content-Length':stat.size});
        if (req.method === 'HEAD') { res.end(); return; }
        const stream = fs.createReadStream(target);
        stream.on('error', () => res.destroy());
        stream.pipe(res);
      });
    });
  });
  httpServer.requestTimeout = 15000;
  httpServer.headersTimeout = 7000;
  const websocket = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 2048 });
  function reject(socket, status) { socket.end('HTTP/1.1 ' + status + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); }
  httpServer.on('upgrade', (req, socket, head) => {
    const origin = requestOrigin(req);
    if (req.url !== '/village') return reject(socket, '404 Not Found');
    if (!origin || req.headers.origin !== origin) return reject(socket, '403 Forbidden');
    if (websocket.clients.size >= MAX_CONNECTIONS) return reject(socket, '503 Service Unavailable');
    websocket.handleUpgrade(req, socket, head, ws => websocket.emit('connection', ws));
  });
  function send(ws, value) {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 64 * 1024) { ws.terminate(); return; }
    ws.send(JSON.stringify(value), error => { if (error) ws.terminate(); });
  }
  function share(room, value, skip) { for (const ws of room.members) if (ws !== skip) send(ws, value); }
  function broadcastWorld(room, space, now) {
    share(room,{type:'world',world:worldState(space,now)});
  }
  function syncUser(ws,user,room,space,now) {
    const {profile} = user;
    const completed = profile.busyUntil > 0 && now >= profile.busyUntil;
    const old = {...profile};
    if (closeFocus(profile,now)) {
      if (completed) space.rev++;
      try { persist(); } catch {
        Object.assign(profile,old);
        if (completed) space.rev--;
        send(ws,{type:'error',message:'공간 저장에 실패했어. 잠시 뒤 다시 시도해 줘.'});
        return;
      }
      if (completed) {
        setDoor(user);
        share(room,{type:'presence',...presence(user,now)},ws);
        broadcastWorld(room,space,now);
      }
    }
    send(ws,{type:'state',self:selfState(profile,now),world:worldState(space,now)});
  }
  function mutate(ws,user,room,space,m,now) {
    const {profile} = user;
    if (typeof m.id !== 'string' || !ID.test(m.id) || typeof m.action !== 'string') return;
    const replay = profile.receipts.find(r=>r.id===m.id);
    if (replay) {
      send(ws,{type:'result',...replay,self:selfState(profile,now)});
      return;
    }
    const before = {...profile};
    const oldPosition = {...user.player};
    const oldPlots = [...space.plots];
    const oldRev = space.rev;
    const {result,refreshPresence,publicChanged,effect}=applyAction(user,space,m,now);
    try { persist(); } catch {
      Object.assign(profile,before);
      for (const k of Object.keys(user.player)) delete user.player[k];
      Object.assign(user.player,oldPosition); space.plots=oldPlots; space.rev=oldRev;
      send(ws,{type:'result',id:m.id,ok:false,message:'공간 저장에 실패했어. 다시 시도해 줘.',self:selfState(profile,now)});
      return;
    }
    send(ws,{type:'result',...result,self:selfState(profile,now)});
    if (refreshPresence) share(room,{type:'presence',...presence(user,now)},ws);
    if (publicChanged) broadcastWorld(room,space,now);
    if (effect && !isBusy(profile,now) && Number.isFinite(user.player.x)) {
      share(room,{type:'effect',action:m.action,id:m.id,actorId:user.player.id,name:profile.name,x:user.player.x,y:user.player.y,
        ...(['plant','harvest'].includes(m.action) ? {index:m.index} : {})});
    }
  }
  websocket.on('connection', ws => {
    let tokens = 30;
    let updated = clock();
    let lastChat = -Infinity;
    let room = null, space = null, roomKey = '';
    let active = true;
    const deadline = setTimeout(() => { if (!room) ws.close(1008, 'join timeout'); }, 6500);
    deadline.unref();
    ws.on('pong', () => { active = true; });
    ws.on('error', () => { ws.terminate(); });
    users.set(ws, {heartbeat() { if (!active) ws.terminate(); else { active = false; ws.ping(); } }});
    ws.on('message', (buffer, isBinary) => {
      const now = clock();
      tokens = Math.min(30, tokens + Math.max(0, now-updated)*.015);
      updated = now;
      if (tokens < 1 || isBinary) { ws.close(1008, 'message rate or type'); return; }
      tokens -= 1;
      let m;
      try { m = JSON.parse(buffer.toString('utf8')); } catch { ws.close(1007, 'invalid message'); return; }
      if (!m || typeof m !== 'object' || Array.isArray(m)) return;
      const user = users.get(ws);
      if (!room) {
        const name = cleanText(m.name, 24);
        if (m.type !== 'join' || typeof m.room !== 'string' || !ROOM.test(m.room) || !name) { ws.close(1008, 'invalid join'); return; }
        roomKey = m.room.toLowerCase();
        let current = spaces.get(roomKey);
        if (!current && spaces.size >= MAX_SPACES) { ws.close(1008,'spaces full'); return; }
        if (!current) current = {rev:0,plots:Array(PLOT_COUNT).fill(0),profiles:[]};
        const activeRoom = rooms.get(roomKey) || {members:new Set(),messages:[]};
        let profile = typeof m.token === 'string' && TOKEN.test(m.token) && current.profiles.find(p=>p.token===m.token);
        if (profile && [...activeRoom.members].some(w=>users.get(w).profile===profile)) {
          send(ws,{type:'error',message:'이 집은 다른 탭에서 이미 사용 중이야.'});
          ws.close(1008,'profile active');
          return;
        }
        if ((!profile && current.profiles.length >= MAX_PLAYERS) || activeRoom.members.size>=MAX_PLAYERS) {
          send(ws,{type:'error',message:'이 공간의 집 네 채가 모두 사용 중이야.'});
          ws.close(1008,'room full'); return;
        }
        const old = profile && {...profile};
        const priorRev = current.rev;
        const wasCreated = !spaces.has(roomKey);
        const fresh = !profile;
        if (!profile) {
          profile={token:randomUUID(),slot:current.profiles.length, name, kind:'red', accessory:'none', roof:'original', decor:'none',
            coins:8, bought:false, potted:false, harvest:0, focusStarted:0, busyUntil:0, paid:0, receipts:[]};
          current.profiles.push(profile);
        }
        const expired=profile.busyUntil>0 && now>=profile.busyUntil;
        const changed=fresh || name!==profile.name || expired;
        profile.name=name;
        closeFocus(profile,now);
        if (changed) current.rev++;
        spaces.set(roomKey,current);
        try { persist(); } catch {
          if (fresh) current.profiles.pop();
          else Object.assign(profile,old);
          current.rev=priorRev;
          if (wasCreated) spaces.delete(roomKey);
          send(ws,{type:'error',message:'공간을 저장하지 못했어.'});
          ws.close(1011,'storage unavailable'); return;
        }
        room=activeRoom; space=current; rooms.set(roomKey, room);
        clearTimeout(deadline);
        const peers=[...room.members].map(other=>presence(users.get(other),now));
        user.profile=profile; user.player={id:socketId(++counter)};
        if (!isBusy(profile,now)) setDoor(user);
        room.members.add(ws);
        send(ws,{type:'welcome',id:user.player.id,slot:profile.slot,token:profile.token,peers,messages:room.messages,
          self:selfState(profile,now),world:worldState(space,now)});
        share(room,{type:'presence',...presence(user,now)},ws);
        if (changed) share(room,{type:'world',world:worldState(space,now)},ws);
        return;
      }
      if (m.type === 'sync') { syncUser(ws,user,room,space,now); return; }
      if (m.type === 'action') { mutate(ws,user,room,space,m,now); return; }
      if (m.type === 'move') {
        if (isBusy(user.profile,now) || !validPosition(m.x,-1254,W) || !validPosition(m.y,0,H)) return;
        const player=user.player;
        const x=Math.round(m.x*10)/10, y=Math.round(m.y*10)/10;
        if (player.x===x&&player.y===y) return;
        Object.assign(player,{x,y});
        share(room,{type:'presence',...presence(user,now)},ws);
      } else if (m.type === 'chat') {
        const message = cleanText(m.text, 140);
        if (!message || now - lastChat < 450) return;
        lastChat = now;
        const chat = {type:'chat', id:user.player.id, name:user.profile.name, text:message};
        room.messages.push(chat);
        if (room.messages.length > MAX_HISTORY) room.messages.shift();
        share(room, chat);
      }
    });
    ws.on('close', () => {
      clearTimeout(deadline);
      if (!room) return;
      room.members.delete(ws);
      share(room, {type:'leave', id:users.get(ws).player.id});
      if (!room.members.size) rooms.delete(roomKey);
    });
  });
  const timer = setInterval(() => {
    for (const ws of websocket.clients) if (ws.readyState === WebSocket.OPEN) users.get(ws).heartbeat();
  }, 30000);
  timer.unref();
  const focusTimer=setInterval(()=>{
    const now=clock();
    for(const [key,room] of rooms) for(const ws of room.members) {
      const user=users.get(ws);
      if (user.profile.busyUntil && now>=user.profile.busyUntil) syncUser(ws,user,room,spaces.get(key),now);
    }
  },1000);
  focusTimer.unref();
  httpServer.on('close', () => {clearInterval(timer); clearInterval(focusTimer); websocket.close();});
  return {httpServer, websocket};
}
if (require.main === module) {
  const arg = f => {const i=process.argv.indexOf(f); return i<0 ? undefined : process.argv[i+1];};
  const host = arg('--host') || process.env.HOST || '127.0.0.1';
  const port = Number(arg('--port') || process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid PORT');
  const dataFile = process.env.DECKO_DATA_FILE || path.join(__dirname,'.decko-data','spaces.json');
  const {httpServer} = createVillageServer({host,dataFile});
  httpServer.listen(port, host, () => {
    const display = host.includes(':') && !host.startsWith('[') ? '[' + host + ']' : host;
    console.log('Decko Village: http://' + display + ':' + httpServer.address().port + '/');
  });
}
module.exports = {createVillageServer};
