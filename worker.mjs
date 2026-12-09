import { DurableObject } from 'cloudflare:workers';
import rules from './world-rules.cjs';

const {
  MAX_PLAYERS, MAX_HISTORY, PLOT_COUNT, W, H, ROOM, ID, TOKEN, cleanText, validPosition,
  isBusy, selfState, worldState, presence, closeFocus, setDoor, applyAction
}=rules;
const PENDING_MS=6500;
const now=()=>Date.now();
const roomCode=value=>typeof value==='string'&&ROOM.test(value)?value.toLowerCase():null;
const upgrade=request=>request.method==='GET'&&request.headers.get('upgrade')?.toLowerCase()==='websocket';
async function tokenHash(token) {
  const bytes=new TextEncoder().encode(token);
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('');
}
export default {
  fetch(request,env) {
    const url=new URL(request.url);
    if (url.pathname!=='/village') {
      if(request.headers.has('upgrade')) return new Response('Not found',{status:404});
      return env.ASSETS.fetch(request);
    }
    if(!upgrade(request)) return new Response('WebSocket only',{status:426});
    if(request.headers.get('origin')!==url.origin) return new Response('Forbidden',{status:403});
    const room=roomCode(url.searchParams.get('room'));
    if(!room) return new Response('Invalid room',{status:400});
    return env.VILLAGES.get(env.VILLAGES.idFromName(room)).fetch(request);
  }
};
export class VillageSpace extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env);
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS village_world (key INTEGER PRIMARY KEY CHECK (key=1), payload TEXT NOT NULL)');
  }
  read() {
    const row=this.sql.exec('SELECT payload FROM village_world WHERE key=1').toArray()[0];
    return row?JSON.parse(row.payload):{rev:0,plots:Array(PLOT_COUNT).fill(0),profiles:[],messages:[]};
  }
  write(space) {
    this.sql.exec('INSERT INTO village_world(key,payload) VALUES (1,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload',JSON.stringify(space));
  }
  send(ws,value) {
    if(ws.readyState!==1) return;
    try { ws.send(JSON.stringify(value)); } catch {}
  }
  joined() {return this.ctx.getWebSockets().filter(ws=>ws.deserializeAttachment()?.hash);}
  allUsers(space,skip) {
    const all=[];
    for(const ws of this.joined()) {
      if(ws===skip||ws.readyState!==1) continue;
      const a=ws.deserializeAttachment();
      const profile=space.profiles.find(p=>p.hash===a?.hash);
      if(profile) all.push({ws,profile,player:a.player});
    }
    return all;
  }
  actor(ws,space) {
    const a=ws.deserializeAttachment();
    const profile=space.profiles.find(p=>p.hash===a?.hash);
    return profile?{ws,profile,player:a.player,attachment:a}:null;
  }
  share(message,skip) {for(const peer of this.joined()) if(peer!==skip) this.send(peer,message);}
  broadcastWorld(space,time,skip) {this.share({type:'world',world:worldState(space,time)},skip);}
  syncFinish(user,time) {
    if(user.profile.busyUntil && time>=user.profile.busyUntil) {
      closeFocus(user.profile,time);
      setDoor(user);
      user.ws.serializeAttachment(user.attachment);
      return true;
    }
    return false;
  }
  async schedule() {
    const alarm=await this.ctx.storage.getAlarm();
    const time=now();
    const openPending=this.ctx.getWebSockets('pending').filter(ws=>ws.readyState===1&&!ws.deserializeAttachment()?.hash);
    const next=Math.min(...[
      ...openPending.map(ws=>ws.deserializeAttachment()?.joinBy || time),
      ...this.read().profiles.map(p=>p.busyUntil).filter(t=>t>0)
    ]);
    if(Number.isFinite(next) && (alarm===null || next<alarm)) await this.ctx.storage.setAlarm(Math.max(next,time+10));
  }
  async fetch(request) {
    const url=new URL(request.url);
    const room=roomCode(url.searchParams.get('room'));
    if(!room||url.pathname!=='/village'||!upgrade(request)) return new Response('Invalid upgrade',{status:400});
    if(request.headers.get('origin')!==url.origin) return new Response('Forbidden',{status:403});
    if(this.ctx.getWebSockets().length>=MAX_PLAYERS+4) return new Response('Room busy',{status:503});
    const pair=new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1],['pending']);
    pair[1].serializeAttachment({room,joinBy:now()+PENDING_MS,tokens:30,updated:now(),lastChat:0});
    this.ctx.waitUntil(this.schedule());
    return new Response(null,{status:101,webSocket:pair[0]});
  }
  async join(ws,input) {
    const init=ws.deserializeAttachment(), name=cleanText(input.name,24);
    if(!init||init.hash||!name||roomCode(input.room)!==init.room) {ws.close(1008,'invalid join');return;}
    const candidate=typeof input.token==='string'&&TOKEN.test(input.token)?input.token:null;
    const fresh=crypto.randomUUID();
    // Compute credential hashes before touching live state. Only hashes are persisted.
    const [supplied,generated]=await Promise.all([candidate&&tokenHash(candidate),tokenHash(fresh)]);
    const a=ws.deserializeAttachment();
    if(ws.readyState!==1||!a||a.hash) return;
    const time=now(),space=this.read();
    if(a.joinBy<time) {ws.close(1008,'join timeout');return;}
    let profile=supplied&&space.profiles.find(p=>p.hash===supplied);
    const active=this.allUsers(space);
    if(profile&&active.some(x=>x.profile.hash===profile.hash)) {
      this.send(ws,{type:'error',message:'이 집은 다른 탭에서 이미 사용 중이야.'});
      ws.close(1008,'profile active');return;
    }
    if((!profile&&space.profiles.length>=MAX_PLAYERS)||active.length>=MAX_PLAYERS) {
      this.send(ws,{type:'error',message:'이 공간의 집 네 채가 모두 사용 중이야.'});
      ws.close(1008,'room full');return;
    }
    const first=!profile;
    let changed=first||profile?.name!==name||!!(profile?.busyUntil&&time>=profile.busyUntil);
    if(!profile) {
      profile={hash:generated,slot:space.profiles.length,name,kind:'red',accessory:'none',roof:'original',decor:'none',
        coins:8,bought:false,potted:false,harvest:0,focusStarted:0,busyUntil:0,paid:0,receipts:[]};
      space.profiles.push(profile);
    }
    profile.name=name;
    closeFocus(profile,time);
    if(changed) space.rev++;
    this.write(space);
    a.hash=profile.hash;
    a.player={id:crypto.randomUUID()};
    delete a.joinBy;
    const user={ws,profile,player:a.player,attachment:a};
    if(!isBusy(profile,time)) setDoor(user);
    ws.serializeAttachment(a);
    this.send(ws,{type:'welcome',id:a.player.id,slot:profile.slot,token:first?fresh:candidate,
      peers:active.map(x=>presence(x,time)),messages:space.messages,self:selfState(profile,time),world:worldState(space,time)});
    this.share({type:'presence',...presence(user,time)},ws);
    if(changed) this.broadcastWorld(space,time,ws);
    this.ctx.waitUntil(this.schedule());
  }
  async webSocketMessage(ws,raw) {
    let a=ws.deserializeAttachment();
    if(!a) return;
    const time=now();
    a.tokens=Math.min(30,a.tokens+Math.max(0,time-a.updated)*.015);
    a.updated=time;
    if(typeof raw!=='string'||new TextEncoder().encode(raw).length>2048||a.tokens<1) {
      ws.close(1008,'invalid message rate or size');return;
    }
    a.tokens--;
    ws.serializeAttachment(a);
    let input;try {input=JSON.parse(raw);} catch {ws.close(1007,'invalid message');return;}
    if(!input||typeof input!=='object'||Array.isArray(input)) return;
    if(!a.hash) {
      if(input.type!=='join') {ws.close(1008,'join first');return;}
      await this.join(ws,input);
      return;
    }
    const space=this.read();
    const user=this.actor(ws,space);
    if(!user) {ws.close(1008,'invalid identity');return;}
    a=user.attachment;
    const {profile,player}=user;
    if(input.type==='sync') {
      const completed=this.syncFinish(user,time);
      if(completed) space.rev++;
      if(completed||closeFocus(profile,time)) this.write(space);
      this.send(ws,{type:'state',self:selfState(profile,time),world:worldState(space,time)});
      if(completed) {this.share({type:'presence',...presence(user,time)},ws);this.broadcastWorld(space,time);}
      return;
    }
    if(input.type==='move') {
      if(isBusy(profile,time)||!validPosition(input.x,-1254,W)||!validPosition(input.y,0,H)) return;
      const x=Math.round(input.x*10)/10,y=Math.round(input.y*10)/10;
      if(player.x===x&&player.y===y) return;
      Object.assign(player,{x,y});ws.serializeAttachment(a);
      this.share({type:'presence',...presence(user,time)},ws);
      return;
    }
    if(input.type==='chat') {
      const text=cleanText(input.text,140);
      if(!text||time-a.lastChat<450) return;
      a.lastChat=time;ws.serializeAttachment(a);
      const entry={type:'chat',id:player.id,name:profile.name,text};
      space.messages=[...space.messages.slice(-(MAX_HISTORY-1)),entry];
      this.write(space);
      this.share(entry);
      return;
    }
    if(input.type!=='action'||typeof input.id!=='string'||!ID.test(input.id)||typeof input.action!=='string') return;
    const replay=profile.receipts.find(r=>r.id===input.id);
    if(replay) {this.send(ws,{type:'result',...replay,self:selfState(profile,time)});return;}
    const {result,refreshPresence,publicChanged,effect}=applyAction(user,space,input,time);
    this.write(space);
    if(refreshPresence) ws.serializeAttachment(a);
    this.send(ws,{type:'result',...result,self:selfState(profile,time)});
    if(refreshPresence) this.share({type:'presence',...presence(user,time)},ws);
    if(publicChanged) this.broadcastWorld(space,time);
    if(effect&&!isBusy(profile,time)&&Number.isFinite(player.x)) {
      this.share({type:'effect',action:input.action,id:input.id,actorId:player.id,name:profile.name,x:player.x,y:player.y,
        ...(['plant','harvest'].includes(input.action)?{index:input.index}:{})});
    }
    if(input.action==='focus-start'&&result.ok) this.ctx.waitUntil(this.schedule());
  }
  webSocketClose(ws,code,reason) {
    const a=ws.deserializeAttachment();
    if(a?.player?.id) this.share({type:'leave',id:a.player.id},ws);
    if(code!==1006) try { ws.close(code===1000||code>=3000?code:undefined,code===1000?reason:undefined); } catch {}
  }
  webSocketError(ws) { try { ws.close(1011,'socket error'); } catch {} }
  async alarm() {
    const time=now();
    for(const ws of this.ctx.getWebSockets('pending')) {
      const a=ws.deserializeAttachment();
      if(ws.readyState===1&&!a?.hash&&time>=a?.joinBy) ws.close(1008,'join timeout');
    }
    const space=this.read();
    const expired=space.profiles.filter(p=>p.busyUntil>0&&time>=p.busyUntil);
    if(expired.length) {
      const users=this.allUsers(space);
      for(const p of expired) {
        closeFocus(p,time);
        const u=users.find(x=>x.profile.hash===p.hash);
        if(u){u.attachment=u.ws.deserializeAttachment();u.player=u.attachment.player;setDoor(u);u.ws.serializeAttachment(u.attachment);}
      }
      space.rev++;
      this.write(space);
      const world=worldState(space,time);
      for(const u of users.filter(x=>expired.includes(x.profile))) {
        this.send(u.ws,{type:'state',self:selfState(u.profile,time),world});
        this.share({type:'presence',...presence(u,time)},u.ws);
      }
      this.broadcastWorld(space,time);
    }
    await this.schedule();
  }
}
