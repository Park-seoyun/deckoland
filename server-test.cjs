'use strict';

const assert = require('node:assert/strict');
const {WebSocket} = require('ws');
const {once} = require('node:events');
const {mkdtempSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {createVillageServer} = require('./server.cjs');

async function main() {
  const dir = mkdtempSync(join(tmpdir(),'decko-test-'));
  const dataFile=join(dir,'spaces.json');
  const clients = [];
  let now=1700000000000, httpServer, websocket, base;
  async function start() {
    ({httpServer,websocket}=createVillageServer({dataFile,clock:()=>now}));
    httpServer.listen(0,'127.0.0.1');
    await once(httpServer,'listening');
    base='http://127.0.0.1:'+httpServer.address().port;
  }
  async function stop() {
    for(const c of clients.splice(0)) c.terminate();
    if (!httpServer) return;
    for (const c of websocket.clients) c.terminate();
    await new Promise(r=>httpServer.close(r));
    httpServer=null;
  }
  function connect(room,name,token,options={}) {
    const ws = new WebSocket(base.replace('http:', 'ws:')+'/village', {origin:base,...options});
    const inbox = [];
    clients.push(ws);
    ws.on('error', () => {});
    ws.on('message', raw => inbox.push(JSON.parse(raw)));
    const send = value => ws.send(JSON.stringify(value));
    const get = async (type, where=()=>true) => {
      const deadline=Date.now()+2500;
      for (;;) {
        const i=inbox.findIndex(m=>m.type===type&&where(m));
        if(i>=0) return inbox.splice(i,1)[0];
        if(Date.now()>=deadline) throw Error('Timed out waiting for '+type);
        await new Promise(r=>setTimeout(r,8));
      }
    };
    ws.on('open',()=>send({type:'join',room,name,token}));
    return {ws,inbox,send,get,move(x,y,fields={}){send({type:'move',x,y,...fields})},action(id,action,fields={}){
      send({type:'action',id,action,...fields}); return get('result',m=>m.id===id);
    }};
  }
  try {
    await start();
    const html=await fetch(base+'/');
    assert.equal(html.status,200);
    assert.match(await html.text(),/덱코 마을/u);
    assert.equal((await fetch(base+'/server.cjs')).status,404);
    assert.equal((await fetch(base+'/.decko-data/spaces.json')).status,404);
    assert.equal((await fetch(base+'/vendor/phaser.min.js',{method:'HEAD'})).status,200);
    const bad=connect('sandbox','bad',undefined,{origin:'http://example.test'});
    assert.match((await once(bad.ws,'error'))[0].message,/403/);

    const alice=connect('teAm_1','덱코'); const A=await alice.get('welcome');
    assert.equal(A.slot,0); assert.equal(A.self.coins,8); assert.match(A.token,/^[a-f0-9-]{36}$/);
    const bob=connect('TEAM_1','노랑'); const B=await bob.get('welcome');
    assert.equal(B.slot,1); assert.equal(B.peers[0].id,A.id); assert.equal(B.world.homes.length,2);
    assert.equal((await alice.get('presence',x=>x.id===B.id)).slot,1);
    const outside=connect('team_2','다른 팀'); const C=await outside.get('welcome');
    assert.equal(C.slot,0); assert.deepEqual(C.peers,[]);
    const duplicate=connect('team_1','중복',A.token);
    assert.equal((await once(duplicate.ws,'close'))[0],1008);

    // Move intents cannot forge IDs, styles, coordinates while busy or focus status.
    alice.move(481,603,{id:B.id,slot:3,kind:'blue',busy:true,roof:'#5588BB',decor:'plant'});
    let presence=await bob.get('presence',x=>x.x===481);
    assert.equal(presence.id,A.id);assert.equal(presence.slot,0);
    assert.equal(presence.kind,'red');assert.equal(presence.busy,false);assert.equal(presence.roof,'original');
    assert.equal((await alice.action('style1','style',{kind:'blue',accessory:'glasses',roof:'#A1B2C3',decor:'plant',slot:1})).ok,true);
    const styled=await bob.get('world',x=>x.world.homes[0].roof==='#a1b2c3');
    assert.equal(styled.world.homes[1].roof,'original');

    // Both local clients act on the same plot; server dispatch serializes the race.
    bob.move(490,605);
    const race=await Promise.all([alice.action('plant-alice','plant',{index:1}),bob.action('plant-bob','plant',{index:1})]);
    assert.equal(race.filter(x=>x.ok).length,1);
    const planted=await bob.get('world',x=>x.world.plots[1]===now);
    assert.ok(planted.world.rev>styled.world.rev);
    assert.equal((await bob.get('effect',x=>x.action==='plant')).index,1);
    assert.equal((await bob.action('early','harvest',{index:1})).ok,false);
    now+=15000;
    const reaped=await bob.action('crop','harvest',{index:1});
    assert.equal(reaped.ok,true);assert.equal(reaped.self.harvest,1);
    assert.deepEqual(await bob.action('crop','harvest',{index:1}),reaped);
    assert.ok((await alice.get('world',x=>x.world.rev>planted.world.rev)).world.plots[1]===0);
    assert.ok(!outside.inbox.some(x=>['world','presence','effect'].includes(x.type)));

    alice.send({type:'chat',id:B.id,name:'forged',room:'team_2',text:'안녕 🌱'});
    const chat=await bob.get('chat');
    assert.deepEqual(chat,{type:'chat',id:A.id,name:'덱코',text:'안녕 🌱'});
    assert.deepEqual(await alice.get('chat'),chat);
    assert.ok(!outside.inbox.some(x=>x.type==='chat'));

    assert.equal((await alice.action('wrong-home','focus-start')).ok,false);
    alice.move(448,435);
    const focus=await alice.action('focus1','focus-start');
    assert.equal(focus.self.busyUntil,now+60000);
    const busy=await bob.get('presence',x=>x.id===A.id&&x.busy);
    assert.ok(!Object.hasOwn(busy,'x')&&!Object.hasOwn(busy,'y'));
    alice.move(123,456,{busy:false});
    assert.equal((await alice.action('no-wave','wave')).ok,false);
    const guest=connect('team_1','셋째');const D=await guest.get('welcome');
    const busySnapshot=D.peers.find(p=>p.id===A.id);
    assert.equal(D.slot,2);assert.equal(busySnapshot.busy,true);
    assert.ok(!Object.hasOwn(busySnapshot,'x')&&!Object.hasOwn(busySnapshot,'y'));
    assert.deepEqual(D.messages,[chat]);assert.ok(!D.peers.some(p=>Object.hasOwn(p,'token')));
    const fourth=connect('team_1','넷째');assert.equal((await fourth.get('welcome')).slot,3);
    const full=connect('team_1','다섯째');assert.equal((await once(full.ws,'close'))[0],1008);
    alice.ws.close();
    assert.equal((await bob.get('leave')).id,A.id);

    // Work completes without any connected clients, and survives a process restart.
    await stop();now+=75000;await start();
    const resumed=connect('team_1','덱코',A.token);const X=await resumed.get('welcome');
    assert.equal(X.slot,A.slot);assert.equal(X.token,A.token);
    assert.equal(X.self.busyUntil,0);assert.equal(X.self.coins,32);
    assert.equal(X.self.kind,'blue');assert.equal(X.self.accessory,'glasses');
    assert.equal(X.world.homes.length,4);
    assert.equal((await resumed.action('buy-far','buy-pot')).ok,false);
    resumed.move(1364,383);
    const purchased=await resumed.action('buy1','buy-pot');
    assert.equal(purchased.ok,true);assert.equal(purchased.self.coins,17);
    resumed.move(538,435);
    assert.equal((await resumed.action('pot1','place-pot')).ok,true);
    const home=await resumed.get('world',x=>x.world.homes.some(h=>h.slot===0&&h.potted));
    assert.equal(home.world.homes.find(h=>h.slot===0).potted,true);
    const other=connect('team_1','노랑',B.token);const Y=await other.get('welcome');
    assert.equal(Y.slot,1);assert.equal(Y.self.coins,8);
    assert.equal(Y.self.harvest,1);
    assert.equal(Y.world.homes[0].potted,true);
    assert.equal(Y.world.plots[1],0);
    assert.equal((await resumed.action('buy1','buy-pot')).self.coins,17);
    resumed.send({type:'sync'});
    const sync=await resumed.get('state');
    assert.equal(sync.self.coins,17);assert.equal(sync.world.serverNow,now);
    resumed.move(1327,691);
    assert.equal((await resumed.action('f1','fountain')).ok,true);
    const splash=await other.get('effect', x=>x.action==='fountain');
    assert.equal(splash.actorId,X.id);assert.equal(splash.x,1327);
    await stop();

    await start();
    const recreated=connect('team_1','덱코',A.token);const Z=await recreated.get('welcome');
    assert.equal(Z.self.coins,17);assert.equal(Z.self.potted,true);
    assert.equal(Z.world.homes[0].potted,true);
    assert.equal((await recreated.action('buy1','buy-pot')).self.coins,17);
    console.log('PASS: static scope, same-origin, slot/token privacy, chat/room isolation, concurrent garden mutation, revision/effects, disconnect and restart, server-only focus coordinates, one-time economy and house placement, durable action idempotence.');
  } finally { await stop(); rmSync(dir,{recursive:true,force:true}); }
}
main().catch(e=>{console.error(e);process.exitCode=1});
