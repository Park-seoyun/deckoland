import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {WebSocket} from 'ws';

const root=path.dirname(fileURLToPath(import.meta.url));
const tmp=await mkdtemp(path.join(tmpdir(),'decko-wrangler-'));
const supplied=process.env.DECKO_TEST_ORIGIN;
const port=Number(process.env.DECKO_TEST_PORT||8896);
const origin=supplied||'http://127.0.0.1:'+port;
let worker=null;
const opened=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const code='test-'+randomUUID().slice(0,12);
async function start(){
 if(supplied)return;
 const log=[];
 worker=spawn(process.execPath,[path.join(root,'node_modules/wrangler/bin/wrangler.js'),'dev','--local','--ip','127.0.0.1','--port',''+port,'--inspector-port',''+(port+1000),'--persist-to',path.join(tmp,'state')],{
  cwd:root,env:{...process.env,WRANGLER_SEND_METRICS:'false',XDG_CONFIG_HOME:path.join(tmp,'config')}
 });
 worker.stdout.on('data',b=>log.push(String(b)));worker.stderr.on('data',b=>log.push(String(b)));
 const deadline=Date.now()+36000;
 for(;;){
  if(worker.exitCode!==null||Date.now()>deadline)throw Error('Wrangler failed: '+log.join(''));
  try{const r=await fetch(origin+'/village?room='+code,{signal:AbortSignal.timeout(600)});if(r.status===426)return;}catch{}
  await wait(180);
 }
}
async function stop(){
 for(const ws of opened.splice(0))ws.terminate();
 if(worker&&worker.exitCode===null){const done=once(worker,'exit');worker.kill('SIGTERM');await done;}
 worker=null;
}
function connect(room,name,token,options={}){
 const ws=new WebSocket(origin.replace(/^http/,'ws')+'/village?room='+encodeURIComponent(room),{origin,...options});
 opened.push(ws);
 const inbox=[];ws.on('error',()=>{});ws.on('message',v=>inbox.push(JSON.parse(v)));
 const send=o=>ws.send(JSON.stringify(o));
 const get=async(type,where=()=>true)=>{const deadline=Date.now()+6500;for(;;){const i=inbox.findIndex(m=>m.type===type&&where(m));if(i>=0)return inbox.splice(i,1)[0];if(Date.now()>deadline)throw Error('Timeout '+type+' '+JSON.stringify(inbox));await wait(12);}};
 ws.on('open',()=>send({type:'join',room,name,token}));
 return {ws,inbox,send,get,move:(x,y)=>send({type:'move',x,y}),action(id,action,extra={}){send({type:'action',id,action,...extra});return get('result',m=>m.id===id);}};
}
try{
 await start();
 const bad=connect(code,'origin test',null,{origin:'http://invalid.example'});assert.match((await once(bad.ws,'error'))[0].message,/403/);
 const a=connect(code,'덱코');const A=await a.get('welcome');assert.equal(A.slot,0);
 const b=connect(code.toUpperCase(),'민트');const B=await b.get('welcome');assert.equal(B.slot,1);assert.equal(B.peers[0].id,A.id);
 const outside=connect(code+'b','다른 마을');const O=await outside.get('welcome');assert.equal(O.slot,0);assert.deepEqual(O.peers,[]);
 a.move(481,603);b.move(500,601);
 const race=await Promise.all([a.action('p1','plant',{index:3}),b.action('p2','plant',{index:3})]);
 assert.equal(race.filter(x=>x.ok).length,1);
 const garden=await a.get('world',m=>m.world.plots[3]>0);
 assert.equal((await b.get('world',m=>m.world.rev===garden.world.rev)).world.plots[3],garden.world.plots[3]);
 assert.equal((await b.get('effect',m=>m.action==='plant')).index,3);
 assert.equal((await a.action('custom','style',{kind:'blue',accessory:'leaf',roof:'mint',decor:'lamp'})).ok,true);
 const painted=await b.get('world',m=>m.world.homes[0].roof==='mint');
 assert.equal(painted.world.homes[0].decor,'lamp');
 a.send({type:'chat',text:'같은 마을에서 안녕 🌱'});
 const chat=await b.get('chat');assert.equal(chat.text,'같은 마을에서 안녕 🌱');assert.equal(chat.id,A.id);
 assert.ok(!outside.inbox.some(x=>['chat','world','presence','effect'].includes(x.type)));
 a.move(448,435);assert.equal((await a.action('focus','focus-start')).ok,true);
 const busy=await b.get('presence',m=>m.id===A.id&&m.busy);assert.ok(!Object.hasOwn(busy,'x')&&!Object.hasOwn(busy,'y'));
 const c=connect(code,'관찰');const C=await c.get('welcome');const snap=C.peers.find(x=>x.id===A.id);
 assert.ok(snap.busy&&!Object.hasOwn(snap,'x')&&!Object.hasOwn(snap,'y'));
 assert.ok(!C.peers.some(x=>Object.hasOwn(x,'hash')||Object.hasOwn(x,'token')));
 a.send({type:'move',x:123,y:456,busy:false});
 assert.equal((await a.action('blocked','wave')).ok,false);
 await wait(5100);
 if(!supplied){await stop();await start();}
 else {const closed=once(a.ws,'close');a.ws.close();await closed;await b.get('leave',x=>x.id===A.id);}
 const again=connect(code,'덱코',A.token);
 const R=await again.get('welcome');assert.equal(R.slot,A.slot);assert.equal(R.token,A.token);assert.equal(R.self.kind,'blue');assert.equal(R.self.coins>=10,true);
 assert.equal(R.world.plots[3],garden.world.plots[3]);
 assert.equal(R.world.homes[0].roof,'mint');
 assert.equal(R.messages[0].text,chat.text);
 const activeMs=Math.max(0,Date.now()-R.self.focusStarted);
 if(!supplied&&activeMs<20200)await wait(20200-activeMs);
 assert.equal((await again.action('stop','focus-stop')).ok,true);
 assert.equal((await again.action('custom','style',{roof:'red'})).ok,true); // original successful response replay
 again.send({type:'sync'});assert.equal((await again.get('state')).self.roof,'mint');
 if(!supplied){
  const mate=connect(code,'민트',B.token);await mate.get('welcome');
  again.move(481,603);mate.move(500,601);
  const harvesting=await Promise.all([again.action('harvest-a','harvest',{index:3}),mate.action('harvest-b','harvest',{index:3})]);
  assert.equal(harvesting.filter(x=>x.ok).length,1);
  const winner=harvesting[0].ok?again:mate, winID=harvesting[0].ok?'harvest-a':'harvest-b';
  assert.equal((await winner.action(winID,'harvest',{index:3})).ok,true);
  winner.send({type:'sync'});assert.equal((await winner.get('state',x=>x.world.plots[3]===0)).world.plots[3],0);
  again.move(1364,383);assert.equal((await again.action('buy','buy-pot')).ok,true);
  again.move(538,435);assert.equal((await again.action('place','place-pot')).ok,true);
  for(const ws of opened.splice(0))ws.terminate();
  await stop();await start();
  const observer=connect(code,'산책객');const F=await observer.get('welcome');
  assert.equal(F.world.homes[0].potted,true);assert.equal(F.world.plots[3],0);assert.equal(F.world.homes[0].roof,'mint');
 }
 const left=connect(code+'b','다른 마을',O.token);
 if(supplied){left.ws.close();} // O remains open in this mode.
 else {const other=await left.get('welcome');assert.ok(other.world.plots.every(x=>x===0));}
 console.log('PASS: Wrangler local Durable Object WebSocket, SQLite shared planting/harvest and revision race, exterior pot persistence, versioned effects, chat, same-origin and room isolation, hidden focus coordinates, '+(!supplied?'process restart and ':'')+'token recovery, authoritative focus coins, style and action idempotence.');
}finally{
 await stop();await rm(tmp,{recursive:true,force:true});
}
