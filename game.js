
'use strict';
const $=s=>document.querySelector(s),stage=$('#field');let c=null,game=null;
const KEY='decko-village-riverside-v2',grow=14000,focusLength=60000,coinEvery=5000,price=15,grid=12,W=1672,H=941,XMIN=-1254;
const banks=[[0,931,1106],[100,906,1080],[165,820,1022],[216,862,986],[276,894,1040],[336,850,1025],[404,798,950],[462,816,981],[502,812,1048],[542,810,1048],[575,842,1008],[627,816,985],[686,771,992],[740,762,991],[789,794,971],[840,834,1009],[891,824,1005],[941,785,977]];
const rects=[[313,312,173,104],[-1070,304,168,94],[-689,699,90,33],[1256,76,94,61],[1281,263,192,100],[1452,834,148,76],[339,635,18,157],[621,636,19,159],[343,774,288,30],[349,618,97,25],[502,618,129,25],[1400,534,81,28]];
const roots=[[-1132,88,47],[-1005,148,25],[-534,145,29],[-309,174,27],[-298,407,26],[-722,693,25],[-1098,727,27],[-1162,519,29],[30,119,29],[196,60,30],[253,229,31],[132,328,27],[391,87,24],[498,93,24],[625,93,26],[1067,211,24],[1549,298,26],[1640,172,23],[1330,615,61],[59,875,33],[1650,465,25]];
const fronts=[
 {base:420,path:[[298,283],[347,218],[403,197],[456,217],[503,270],[511,302],[485,326],[486,396],[471,415],[344,420],[312,393],[310,310]]},
 {base:243,path:[[160,168],[167,128],[211,87],[276,77],[321,104],[338,145],[325,177],[285,188],[266,231],[240,244],[232,211]]},
 {base:363,path:[[1268,268],[1270,225],[1316,185],[1400,174],[1434,179],[1471,218],[1481,266],[1459,275],[1461,355],[1290,362],[1293,280]]},
 {base:665,path:[[1251,628],[1265,591],[1293,578],[1293,557],[1316,535],[1340,537],[1364,561],[1385,578],[1404,599],[1410,628],[1390,654],[1340,670],[1290,662]]},
 {base:224,path:[[1011,178],[1028,139],[1074,117],[1114,142],[1126,179],[1111,200],[1087,201],[1088,219],[1058,225],[1051,203]]}
];
const places={home:{x:448,y:435,label:'내 집'},farm:{x:481,y:603,label:'내 텃밭'},plaza:{x:1166,y:623,label:'마을 광장'},shop:{x:1364,y:383,label:'마을 상점'},pot:{x:529,y:434,label:'화분 자리'}};
const soil=Array.from({length:6},(_,i)=>({x:[405,488,570][i%3],y:674+Math.floor(i/3)*66,w:70,h:53}));
const spr={
 red:{image:'red',x:98,y:188,w:1115,h:815,width:70,foot:0.49},
 yellow:{image:'cast',x:630,y:227,w:415,h:332,width:57,foot:0.46},
 blue:{image:'cast',x:1153,y:186,w:397,h:373,width:55,foot:0.48},
 green:{image:'cast',x:1634,y:274,w:479,h:284,width:63,foot:0.53}
};
const imgs={};
const IMG={terrain:'assets/river-village.webp',cast:'assets/friends.webp',red:'assets/decko.webp',cutaway:'assets/home-cutaway.webp',west:'assets/orchard-west.webp'};
const loaded=k=>!!imgs[k];
const homes=[
 {door:{x:448,y:435},roof:[[304,284],[353,220],[398,201],[451,223],[505,278],[503,300],[478,305],[428,259],[376,285],[344,315],[318,306]],decor:{x:520,y:409},tag:{x:428,y:184}},
 {door:{x:-950,y:411},roof:[[-1080,293],[-1034,240],[-986,228],[-943,244],[-902,293],[-901,305],[-922,315],[-965,281],[-1006,313],[-1046,321],[-1078,307]],decor:{x:-876,y:389},tag:{x:-982,y:191}},
 {door:{x:1330,y:151},roof:[[1243,68],[1289,31],[1326,38],[1361,71],[1366,83],[1348,88],[1318,61],[1281,87],[1252,84]],decor:{x:1370,y:144},tag:{x:1303,y:113}},
 {door:{x:1490,y:913},roof:[[1438,824],[1491,783],[1544,766],[1612,805],[1623,826],[1595,840],[1555,802],[1498,831],[1467,851],[1440,844]],decor:{x:1564,y:923},tag:{x:1495,y:804}}
];
const DESK_FRAME=[333,811,560,231];
const ROOMS=[
 {x:298,y:195,w:214,h:228,cx:420,cy:304,wall:[[298,285],[327,238],[374,198],[425,195],[482,217],[514,272],[504,313],[488,325],[488,411],[471,425],[331,421],[309,399],[307,316]]},
 {x:-1085,y:202,w:196,h:198,cx:-982,cy:321,wall:[[-1086,292],[-1055,256],[-1035,211],[-990,210],[-948,229],[-906,269],[-899,304],[-916,326],[-917,378],[-944,396],[-1048,398],[-1074,379],[-1072,318]]},
 {x:1226,y:15,w:149,h:127,cx:1307,cy:90,wall:[[1231,71],[1250,39],[1280,18],[1319,21],[1352,47],[1371,73],[1366,87],[1358,89],[1356,129],[1343,142],[1261,139],[1249,118],[1247,88]]},
 {x:1430,y:753,w:195,h:171,cx:1532,cy:844,wall:[[1430,821],[1460,789],[1502,757],[1545,749],[1590,775],[1620,809],[1626,836],[1610,849],[1608,898],[1587,921],[1477,918],[1451,892],[1449,848]]}
];
const colors={coral:'#df744d',mint:'#69a28a',blue:'#5e73ab',plum:'#9a6d9b'};
const defaultState=()=>({coins:8,start:0,paid:0,potted:false,bought:false,harvest:0,plots:[0,0,0,0,0,0],messages:[],kind:'red',accessory:'none',roof:'original',decor:'none',weather:'auto',time:'auto',lowMotion:false});
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}};
let state={...defaultState(),...read()},slot=0,owner=null,socket=null,peers=new Map(),roomMessages=[],queued=0,sentAt=0,lastPacket='',draft=null,modal=null,composing=false,activeRoom='',p={x:468,y:472},route=[],target=null,friendChat=false,spot=0,foot=0,face=1,t=0,toastUntil=0,walked=false,wasWalking=false,land=0,vx=0,vy=0,fx=[],sound=false,audio=null,lastStep=0,lastStop=0;
let plotCooldown=0,netStatus='solo', retryCount=0,retryTimer=0,roomName='',profileName='',soloState=state,worldState=null,onlineSelf=null,clockSkew=0,netTimer=0,actionNo=0,chosenPlot=null,spaceEvents=[],worldReady=false,actionPending=new Map(),movePad=null,waveEnds=0,lastWave=0,camSeed=false,prevCoarse=false,roomTokens={};
try{roomTokens=JSON.parse(localStorage.getItem(KEY+'-room-tokens'))||{}}catch{}
function save(){try{if(owner){for(const k of ['time','weather','lowMotion'])soloState[k]=state[k];localStorage.setItem(KEY,JSON.stringify(soloState))}else localStorage.setItem(KEY,JSON.stringify(state))}catch{}}
function tokenKey(room,name){return room.toLowerCase()+'|'+name.normalize('NFC')}
function worldNow(){return Date.now()+(owner?clockSkew:0)}
function palette(x){if(!x)return;onlineSelf=x;for(const k of ['coins','bought','potted','kind','accessory','roof','decor','harvest'])if(x[k]!==undefined)state[k]=x[k];state.start=x.focusStarted??(x.busyUntil?x.busyUntil-focusLength:0);if(state.start){friendChat=false;$('#chat').hidden=true;route=[];target=null}}
function world(w){
 if(!w||!Array.isArray(w.plots)||w.plots.length!==6)return;
 if(Number.isFinite(w.serverNow))clockSkew=w.serverNow-Date.now();
 if(worldState&&w.rev<worldState.rev)return;
 if(worldState&&w.rev>worldState.rev)for(let i=0;i<6;i++){if(w.plots[i]!==worldState.plots[i]){const f=soil[i];burst(f.x,f.y,w.plots[i]?'water':'bloom')}}
 worldState=w;state.plots=w.plots.slice();worldReady=true;
}
function locationAction(action,fields={}){
 if(!owner||socket?.readyState!==1||!worldReady){notice('스페이스와 연결된 뒤 다시 해 봐.');return false}
 const key=action+':'+(fields.index??'');if(actionPending.has(key))return false;
 const id=(crypto.randomUUID?.()??(Math.random().toString(36).slice(2)+'-'+(++actionNo)));
 actionPending.set(key,id);publish(true);send({type:'action',id,action,...fields});
 setTimeout(()=>{if(actionPending.get(key)===id){actionPending.delete(key);send({type:'sync'});notice('연결이 느려. 스페이스 상태를 다시 확인하는 중이야.')}},5500);return true
}
function noteEvent(msg){if(!msg)return;const now=Date.now();spaceEvents.push({msg,expires:now+3200});spaceEvents=spaceEvents.slice(-2);$('#spaceEvent').textContent=msg;$('#spaceEvent').hidden=false;}
function notice(text){$('#note').textContent=text;toastUntil=Date.now()+3800}
function sync(now=Date.now()){
 if(owner){if(now-netTimer>4700){netTimer=now;send({type:'sync'})}return;}if(!state.start)return;
 const elapsed=Math.max(0,Math.min(now-state.start,focusLength)),earned=Math.floor(elapsed/coinEvery)*2;
 let changed=false;if(earned>state.paid){state.coins+=earned-state.paid;state.paid=earned;changed=true}
 if(elapsed>=focusLength){state.start=0;state.paid=0;changed=true;notice('집중 끝! 코인을 받았어. 이제 마을로 나가 봐.')}
 if(changed){save();publish(true)}
}
if(state.start){p={...places.home};queueMicrotask(()=>sync())}
places.trail={x:-558,y:518,label:'과수원길'}; places.picnic={x:-633,y:754,label:'피크닉 벤치'};places.fruit={x:-982,y:184,label:'귤나무'};places.mail={x:286,y:422,label:'우체통'};places.bench={x:1441,y:572,label:'광장 벤치'};places.fount={x:1327,y:691,label:'분수'};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function riverBounds(y){
 for(let i=1;i<banks.length;i++)if(y<=banks[i][0]){const [a,l,r]=banks[i-1], [b,L,R]=banks[i],k=(y-a)/(b-a);return[l+(L-l)*k,r+(R-r)*k]}
 return [785,977]
}
function isWater(x,y){const [l,r]=riverBounds(y);return x>l-5&&x<r+6&&!(y>=493&&y<=534&&x>=804&&x<=1051)}
function clear(x,y){
 if(x<XMIN+23||y<23||x>W-23||y>H-24||isWater(x,y))return false;
 return !rects.some(([a,b,w,h])=>x>a-8&&x<a+w+8&&y>b-5&&y<b+h+6)&&!roots.some(([a,b,r])=>Math.hypot(x-a,y-b)<r)
}
function visibleLine(a,b){const len=dist(a,b),n=Math.max(1,Math.ceil(len/4));for(let i=1;i<=n;i++)if(!clear(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n))return false;return true}
function plan(goal){
 const nx=Math.floor((W-XMIN)/grid),ny=Math.floor(H/grid),n=nx*ny;
 const xyz=i=>({x:XMIN+(i%nx+.5)*grid,y:(Math.floor(i/nx)+.5)*grid});
 const valid=(x,y)=>x>=0&&y>=0&&x<nx&&y<ny;
 const closest=g=>{let v=-1,d=Infinity;for(let i=0;i<n;i++){const q=xyz(i),l=dist(g,q);if(l<d&&clear(q.x,q.y)){v=i;d=l}}return v};
 const a=closest(p),b=closest(goal);if(a<0||b<0)return [];
 let prev=new Int32Array(n).fill(-1),queue=[a];prev[a]=a;
 const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
 for(let k=0;k<queue.length&&prev[b]<0;k++){const u=queue[k],x=u%nx,y=Math.floor(u/nx);for(const [dx,dy] of dirs){if(!valid(x+dx,y+dy))continue;const v=u+dx+dy*nx, q=xyz(v);if(prev[v]>=0||!clear(q.x,q.y))continue;if(dx&&dy&&(!clear(xyz(u+dx).x,xyz(u+dx).y)||!clear(xyz(u+dy*nx).x,xyz(u+dy*nx).y)))continue;prev[v]=u;queue.push(v)}}
 if(prev[b]<0)return [];
 const line=[];for(let i=b;i!==a;i=prev[i])line.push(xyz(i));line.reverse();line.unshift(xyz(a));if(clear(goal.x,goal.y)&&visibleLine(line.at(-1),goal))line.push(goal);
 const smooth=[];let from=p;for(let i=0;i<line.length;){let j=line.length-1;while(j>i&&!visibleLine(from,line[j]))j--;smooth.push(line[j]);from=line[j];i=j+1} return smooth
}
function go(goal,action=null){
 if(state.start){notice('집중을 마치면 나갈 수 있어.');return false;}
 route=plan(goal);target=route.length?{goal,action}:null;
 if(!route.length)notice('그쪽으로는 걸어갈 수 없어.');
 return !!route.length;
}
function near(){let key=null,best=65;for(const [k,q] of Object.entries(places)){if(k==='pot'&&(!state.bought||state.potted))continue;const d=dist(p,q);if(d<best){best=d;key=k}}return key}
function currentPlot(){if(chosenPlot!=null&&near()==='farm')return chosenPlot;let i=0;for(let j=0;j<6;j++)if(dist(p,soil[j])<dist(p,soil[i]))i=j;return i}
function garden(i){
 if(Date.now()<plotCooldown)return;
 const stamp=state.plots[i],now=worldNow();const f=soil[i];
 if(owner){if(stamp&&now-stamp<grow){notice('새싹이 크는 중이야.');return}locationAction(stamp?'harvest':'plant',{index:i});return}if(!stamp){state.plots[i]=now;burst(f.x,f.y,"water");beep(440,.07);notice('씨앗을 심고 물을 줬어. 잠시 뒤에 자라.')}
 else if(now-stamp>=grow){state.plots[i]=0;state.harvest++;burst(f.x,f.y,"bloom");beep(660,.1);notice('수확했어! 수확 기록 '+state.harvest+'개')}
 else {notice('새싹이 크는 중이야.');return}
 save()
}
function act(key=near()){
 sync();
 if(owner){
  if(state.start){locationAction('focus-stop');return}
  if(key==='home'){locationAction('focus-start');return}
  if(key==='shop'){locationAction('buy-pot');return}
  if(key==='pot'){locationAction('place-pot');return}
  if(key==='fount'){locationAction('fountain');return}
 }
 if(state.start){state.start=0;state.paid=0;save();publish(true);notice('집중을 마쳤어.');return}
 if(key==='home'){p={...places.home};state.start=Date.now();state.paid=0;route=[];target=null;friendChat=false;$('#chat').hidden=true;save();publish(true);notice('집 안에서 일하는 중. 동료에게는 집 외관만 보여.')}
 else if(key==='farm')garden(currentPlot());
 else if(key==='shop'){if(state.bought||state.potted){notice('이 시연의 화분은 한 개야.');return}if(state.coins<price){notice('화분은 15코인. 집에서 조금 일해 볼까?');return}state.coins-=price;state.bought=true;save();notice('화분을 샀어. 내 집 앞에서 내려놓자!')}
 else if(key==='pot'){state.potted=true;state.bought=false;burst(places.pot.x,places.pot.y,'bloom');beep(588,.09);save();notice('집 앞에 화분을 놓았어!')}
 else if(key==='plaza')toggleChat();
 else if(key==='trail')notice('광장보다 한적한 과수원길이야. 더 걸으면 피크닉 벤치가 나와.')
 else if(key==='picnic'){land=1;lastStop=t;notice('과수원에서 잠깐 앉아 쉬었어.');beep(290,.12)}
 else if(key==='fruit'){burst(-1003,141,'bloom');notice('나뭇가지가 살짝 흔들렸어.');beep(520,.12)}
 else if(key==='mail')notice('우체통은 비어 있어. 광장에 나가서 인사해 볼까?');
 else if(key==='bench'){land=1;lastStop=t;notice('벤치에 잠깐 쉬어 가.');beep(320,.12)}
 else if(key==='fount'){burst(1327,629,'water');beep(410,.1);notice('분수 물소리가 시원하다.');}
 else notice('집, 텃밭, 광장, 상점 가까이에서 행동할 수 있어.')
}
function toggleChat(){
 if(state.start){notice('집중을 끝내면 광장 대화를 열 수 있어.');return}
 friendChat=!friendChat;$('#chat').hidden=!friendChat;if(friendChat){queued=0;$('#chatToggle').textContent='채팅';drawLog()}
}
function drawLog(){const log=$('#log');log.replaceChildren();for(const msg of (owner?roomMessages:[{name:'노랑',text:'잠깐 쉴래?'},...state.messages.map(m=>({...m,name:m.who}))])){const el=document.createElement('p'),name=document.createElement('strong'),text=document.createElement('span');name.textContent=msg.name||'덱코';text.textContent=msg.text;el.append(name,text);log.append(el)}log.scrollTop=log.scrollHeight}
const chatInput=$('#chatInput');
$('#wave').onclick=()=>{if(!owner||state.start||Date.now()-lastWave<1200)return;if(locationAction('wave')){lastWave=Date.now();waveEnds=t+2;beep(490,.06)}};
window.addEventListener('focus',()=>{if(owner)send({type:'sync'})});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&owner)send({type:'sync'});if(document.hidden){keys.clear();movePad=null;}});
stage.addEventListener('pointerdown',e=>{if(e.button>0&&!e.target.closest('input, textarea, [contenteditable=true]')){e.preventDefault();e.stopPropagation();}},{capture:true});
stage.addEventListener('auxclick',e=>{if(!e.target.closest('input, textarea, [contenteditable=true]'))e.preventDefault()});
stage.addEventListener('contextmenu',e=>{if(!e.target.closest('input, textarea, [contenteditable=true]'))e.preventDefault()});
stage.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey||e.target.closest('#log,.panel,select,input,textarea'))return;e.preventDefault()},{passive:false});
stage.addEventListener('dragstart',e=>{if(!e.target.closest('input, textarea'))e.preventDefault()});
const pad=$('#joystick'),nub=$('#joystickNub'); let padPointer=null,gamePadInput=null,gamePadPrev=[];
function padMove(e){if(padPointer!==e.pointerId)return;const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,len=Math.max(1,Math.hypot(x,y)),d=Math.min(24,len);movePad=len<4?{x:0,y:0}:{x:x/len*Math.min(1,len/27),y:y/len*Math.min(1,len/27)};nub.style.transform='translate('+x/len*d+'px,'+y/len*d+'px)';}
pad.onpointerdown=e=>{if(state.start||modal||e.button!==0)return;padPointer=e.pointerId;pad.setPointerCapture(e.pointerId);route=[];target=null;padMove(e);e.preventDefault()};
pad.onpointermove=padMove;
function padPoll(){
 let gp;try{gp=[...(navigator.getGamepads?.()??[])].find((p)=>p?.connected&&p.mapping==='standard')}catch{}
 if(!gp){gamePadInput=null;gamePadPrev=[];return}
 const buttons=gp.buttons.map(b=>b.pressed);const pressed=i=>buttons[i]&&!gamePadPrev[i];
 if(pressed(1)){if(modal)closeModal();else if(friendChat)toggleChat();else if(route.length){route=[];target=null;}else if(state.start)act()}
 if(modal){
  if(pressed(0)&&document.activeElement instanceof HTMLButtonElement)document.activeElement.click();
  if(pressed(12)||pressed(13)){const controls=[...$('#drawer').querySelectorAll('button,select,input')].filter(el=>el.getClientRects().length&&!el.disabled);if(controls.length){let i=controls.indexOf(document.activeElement);i=(i+(pressed(13)?1:-1)+controls.length)%controls.length;controls[i].focus()}}
  gamePadInput=null;
 }else if(!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)){
  if(pressed(0))act();
  if(pressed(2)&&!$('#wave').hidden)$('#wave').click();
  if(pressed(3)&&!state.start)openModal('style');
  const x=(buttons[15]?1:0)-(buttons[14]?1:0)+(gp.axes[0]||0),y=(buttons[13]?1:0)-(buttons[12]?1:0)+(gp.axes[1]||0),len=Math.hypot(x,y),dead=.23;
  if(!state.start&&len>dead){const v=Math.min(1,(len-dead)/(1-dead));gamePadInput={x:x/len*v,y:y/len*v};if(route.length){route=[];target=null}}
  else gamePadInput=null;
 }else gamePadInput=null;
 gamePadPrev=buttons;
}
function padUp(e){if(e.pointerId!==padPointer)return;padPointer=null;movePad=null;nub.style.transform='';}
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=padUp;

chatInput.addEventListener('compositionstart',()=>composing=true);chatInput.addEventListener('compositionend',()=>composing=false);
chatInput.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||composing||e.keyCode===229))e.preventDefault()});
$('#chatForm').addEventListener('submit',ev=>{ev.preventDefault();const text=chatInput.value.trim();if(!text||!friendChat||composing||state.start)return;if(netStatus!=='solo'){if(!owner||socket?.readyState!==1){notice('연결이 돌아오면 채팅할 수 있어.');return}send({type:'chat',text})}else {state.messages.push({who:'나',text},{who:'노랑',text:'좋아, 광장에서 쉬었다 가자!'});state.messages=state.messages.slice(-14);save();drawLog()}chatInput.value=''});
$('#chatToggle').onclick=toggleChat;$('#chatClose').onclick=toggleChat;
const send=o=>{if(socket?.readyState===1)socket.send(JSON.stringify(o))};
function publish(force=false){if(!owner)return;const o={type:'move',kind:state.kind,accessory:state.accessory,busy:!!state.start,house:{roof:state.roof,decor:state.decor}};if(!state.start){o.x=Math.round(p.x);o.y=Math.round(p.y)}const packet=JSON.stringify(o);if(!force&&(packet===lastPacket||Date.now()-sentAt<95))return;sentAt=Date.now();lastPacket=packet;send(o)}
function setSlot(n){slot=Number.isInteger(n)&&homes[n]?n:0;places.home={...homes[slot].door,label:'내 집'};places.pot={x:homes[slot].decor.x+18,y:homes[slot].door.y,label:'화분 자리'};p={...places.home};route=[];target=null;}
function connect(room,name,resuming=false){
 if(!/^https?:$/.test(location.protocol)){notice('이 파일은 혼자 플레이할 수 있어. 함께 하려면 동봉된 서버를 실행해.');return}
 clearTimeout(retryTimer);
 if(socket)socket.close();
 roomName=room;profileName=name;netStatus=resuming?'reconnecting':'connecting';$('#net').textContent=resuming?'다시 연결 중':'연결 중';
 if(!resuming){places.farm.label='내 텃밭';retryCount=0;if(owner)state=soloState;owner=null;worldReady=false;worldState=null;clockSkew=0;onlineSelf=null;actionPending.clear();peers.clear();roomMessages=[];activeRoom='';setSlot(0);}

 const ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/village?room='+encodeURIComponent(room.toLowerCase()));socket=ws;
 ws.onopen=()=>send({type:'join',room,name,token:roomTokens[tokenKey(room,name)]});
 ws.onmessage=e=>{if(socket!==ws)return;let m;try{m=JSON.parse(e.data)}catch{return}
 if(m.type==='welcome'){
  const oldPos={...p},oldSlot=slot;if(!owner){soloState=state;state={...defaultState(),time:soloState.time,weather:soloState.weather,lowMotion:soloState.lowMotion};}
  owner=m.id;activeRoom=room;setSlot(m.slot);if(resuming&&oldSlot===slot&&clear(oldPos.x,oldPos.y))p=oldPos;
  netStatus='online';places.farm.label='공용 텃밭';retryCount=0;actionPending.clear();

  if(m.token){roomTokens[tokenKey(room,name)]=m.token;try{localStorage.setItem(KEY+'-room-tokens',JSON.stringify(roomTokens))}catch{}}
  peers=new Map((m.peers||[]).filter(a=>a.id!==owner).map(a=>[a.id,a]));roomMessages=m.messages||[];
  if(Number.isFinite(m.serverNow))clockSkew=m.serverNow-Date.now();
  world(m.world);palette(m.self);$('#net').textContent=room+' · 연결됨';drawLog();publish(true);closeModal();notice('마을 '+room+'에 들어왔어.')
 }
 if(m.type==='world')world(m.world??m);
 if(m.type==='state'){if(Number.isFinite(m.serverNow))clockSkew=m.serverNow-Date.now();world(m.world);palette(m.self)}
 if(m.type==='result'){
  let action='';for(const [k,v] of actionPending)if(v===m.id){action=k.split(':')[0];actionPending.delete(k);break}
  if(Number.isFinite(m.serverNow))clockSkew=m.serverNow-Date.now();palette(m.self);if(m.message)notice(m.message);
  if(m.ok&&action==='style'&&modal==='style')closeModal();
  if(m.ok&&(action==='plant'||action==='harvest'))plotCooldown=Date.now()+440;
 if(m.ok&&(action==='plant'||action==='harvest'||action==='place-pot'))beep(action==='plant'?430:610,.065);
 }
 if(m.type==='effect'){
  const a=m.action??m.kind,who=m.name??'동료',sender=m.actorId??m.actor??m.id;
  if(a==='wave'&&Number.isFinite(m.x)&&Number.isFinite(m.y)){burst(m.x,m.y-40,'bloom');const peer=peers.get(sender);if(peer)peer.spoke={text:'안녕!',until:t+2};if(dist(p,{x:m.x,y:m.y})<250)noteEvent(who+'님이 인사했어.');}
  if(a==='fountain'){burst(1327,629,'water');if(dist(p,places.fount)<210)beep(380,.06)}
  if(a==='plant'||a==='harvest'||a==='place-pot'||a==='style'){
   if(Number.isInteger(m.index)&&soil[m.index]){const z=soil[m.index];if(dist(p,z)<340&&a==='plant')noteEvent(who+'님이 씨앗을 심었어.');if(dist(p,z)<340&&a==='harvest')noteEvent(who+'님이 작물을 거뒀어.')}
   if(a==='place-pot')noteEvent(who+'님이 집 앞에 화분을 놓았어.');
  }
 }
 if(m.type==='presence'&&m.id!==owner){const old=peers.get(m.id);if(!m.busy&&old&&!old.busy){m.drawX=old.drawX??old.x;m.drawY=old.drawY??old.y}m.spoke=old?.spoke;peers.set(m.id,m)}
 if(m.type==='leave')peers.delete(m.id);
 if(m.type==='chat'){roomMessages.push(m);roomMessages=roomMessages.slice(-30);if(peers.has(m.id))peers.get(m.id).spoke={text:m.text,until:t+4};if(friendChat&&!state.start)drawLog();else {queued++;if(!state.start)$('#chatToggle').textContent='채팅 '+queued}}
 if(m.type==='error')notice(m.message||'마을에 들어오지 못했어.');};
 ws.onerror=()=>{if(socket!==ws)return;if(!owner&&!resuming)notice('게임 서버에 연결되지 않았어. URL과 스페이스 코드를 확인해.');};
 ws.onclose=()=>{if(socket!==ws)return;
  worldReady=false;actionPending.clear();
  if(owner||resuming){
   netStatus='reconnecting';$('#net').textContent='다시 연결 중';peers.clear();route=[];target=null;
   if(retryCount<4){const wait=700*2**retryCount++;retryTimer=setTimeout(()=>connect(roomName,profileName,true),wait)}
   else {$('#net').textContent='재연결 필요';notice('연결이 돌아오면 스페이스 버튼에서 다시 들어가 줘.')}
  }else{netStatus='solo';$('#net').textContent='혼자';drawLog()}
 };
}
$('#leaveSpace').onclick=()=>{
 clearTimeout(retryTimer);const ws=socket;socket=null;ws?.close();if(owner)state=soloState;owner=null;worldState=null;onlineSelf=null;worldReady=false;clockSkew=0;peers.clear();roomMessages=[];actionPending.clear();activeRoom='';netStatus='solo';places.farm.label='내 텃밭';$('#net').textContent='혼자';setSlot(0);drawLog();closeModal();notice('혼자 보는 마을로 돌아왔어.');
};
$('#joinForm').addEventListener('submit',e=>{e.preventDefault();const room=$('#room').value.trim(),name=$('#nickname').value.trim();if(room&&name)connect(room,name)});
const names={home:'집에서 일하기',farm:'심기 · 수확',shop:'화분 사기 · 15코인',plaza:'광장 대화',pot:'화분 놓기',mail:'우체통 열기',bench:'벤치에서 쉬기',fount:'분수 보기',trail:'산책길 표지판',picnic:'벤치에서 쉬기',fruit:'귤나무 흔들기'};
const buttons=[...document.querySelectorAll('[data-go]')];for(const b of buttons)b.addEventListener('click',()=>go(places[b.dataset.go]));
$('#focus').onclick=()=>state.start?act():near()==='home'?act('home'):go(places.home,()=>act('home'));
$('#go').onclick=()=>state.start||near()?act():go(places.home);$('#leaveHome').onclick=()=>act();
const keys=new Set(),moveKeys=['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s'];
window.addEventListener('keydown',e=>{if(e.key==='Escape'){if(modal)closeModal();else if(friendChat)toggleChat();return}if(modal||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)||e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key.toLowerCase();if(moveKeys.includes(k)){e.preventDefault();keys.add(k);route=[];target=null}else if(k==='e'&&!e.repeat){e.preventDefault();act()}});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
function point(g){
 if(modal||state.start)return;
 const found=soil.findIndex(f=>Math.abs(g.x-f.x)<f.w/2&&Math.abs(g.y-f.y)<f.h/2);
 if(found>=0){chosenPlot=found;if(near()!=='farm')go(places.farm);else notice('텃밭 칸을 골랐어. 행동 버튼을 눌러.');return}
 for(const [i,h] of homes.entries()){if(i!==slot&&dist(h.door,g)<27){notice('다른 덱코의 집에는 들어갈 수 없어.');return}}
 const k=Object.keys(places).filter(k=>k!=='pot'||state.bought&&!state.potted).find(k=>dist(places[k],g)<26);
 if(!k&&isWater(g.x,g.y)){notice("다리를 건너가면 돼.");return}go(k?places[k]:g)
}
function openModal(name){keys.clear();route=[];target=null;modal=name;$('#drawer').hidden=false;for(const e of document.querySelectorAll('[data-panel]'))e.hidden=e.dataset.panel!==name;
 if(name==='style'){draft={kind:state.kind,accessory:state.accessory,roof:state.roof,decor:state.decor};for(const [k,v] of Object.entries(draft))$('#'+k).value=v;portrait($('#portrait'),draft.kind,draft.accessory);}
 if(name==='join'){$('#leaveSpace').hidden=netStatus==='solo';if(roomName)$('#room').value=roomName;if(profileName)$('#nickname').value=profileName}
 if(name==='settings'){for(const k of ['weather','time'])$('#set-'+k).value=state[k];$('#lowMotion').checked=state.lowMotion}
 $('#closeModal').focus()
}
function closeModal(){keys.clear();modal=null;draft=null;$('#drawer').hidden=true;game?.canvas.focus({preventScroll:true})}
$('#closeModal').onclick=closeModal;
$('#wardrobe').onclick=()=>openModal('style');$('#settings').onclick=()=>openModal('settings');$('#net').onclick=()=>openModal('join');
for(const k of ['kind','accessory','roof','decor'])$('#'+k).onchange=()=>{if(!draft)return;draft[k]=$('#'+k).value;portrait($('#portrait'),draft.kind,draft.accessory)};
$('#saveStyle').onclick=()=>{if(!draft)return;if(owner){locationAction('style',{...draft});return}Object.assign(state,draft);save();closeModal();notice('덱코와 집 외관을 꾸몄어.')};
for(const k of ['weather','time'])$('#set-'+k).onchange=()=>{state[k]=$('#set-'+k).value;save()};
$('#lowMotion').onchange=()=>{state.lowMotion=$('#lowMotion').checked;save()};
function portrait(canvas,kind,hat){if(!loaded(spr[kind]?.image))return;const prev=c;c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);const s=spr[kind],w=canvas.width*.58,h=w*s.h/s.w;const x=(canvas.width-w)/2,y=(canvas.height-h)*.60;c.drawImage(imgs[s.image],s.x,s.y,s.w,s.h,x,y,w,h);accessory(x+w*.48,y+10,hat,canvas.width/80);c=prev}
function rr(x,y,w,h,r,color){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function ell(x,y,a,b,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()}
function poly(points,color){c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()}
function text(s,x,y,size=14,color='#392b20'){c.textAlign='center';c.font='700 '+size+'px system-ui,sans-serif';c.fillStyle=color;c.fillText(s,x,y)}
function tag(s,x,y){c.font='700 13px system-ui';const w=c.measureText(s).width+20;rr(x-w/2,y-18,w,24,9,'#fff6da');text(s,x,y,13)}
function plant(x,y,ready){
 ell(x,y+6,13,5,'#77633976');rr(x-2,y-20,4,22,2,'#568a42');ell(x-6,y-13,8,4,'#74a348');ell(x+6,y-20,8,4,'#9ac855');
 if(ready){ell(x,y-4,11,13,'#f2a03d');ell(x-4,y-6,4,3,'#ffd17a');ell(x-5,y-15,6,4,'#71a13f');ell(x+4,y-17,6,4,'#72a85a')}
}
function flower(x,y,color='#fff5d1'){for(let j=0;j<5;j++){const a=j*Math.PI*.4;ell(x+Math.cos(a)*5,y+Math.sin(a)*5,4.1,4.1,color)}ell(x,y,3,3,'#f1a43c')}
function pot(x,y){ell(x,y+4,13,5,'#556c3b75');rr(x-12,y-12,24,16,5,'#c7704e');rr(x-14,y-16,28,6,4,'#e29365');rr(x-1,y-34,3,20,1,'#699849');flower(x,y-35,'#fff0bb')}
function accessory(x,y,kind,k=1){if(kind==='leaf'){ell(x+4*k,y-2*k,5*k,2.6*k,'#73974d');ell(x-2*k,y,4*k,2*k,'#a4bb5a')}else if(kind==='flower')flower(x+2*k,y,'#ffe8aa');else if(kind==='glasses'){c.strokeStyle='#5b4531';c.lineWidth=k*1.4;for(const a of [-1,1]){c.beginPath();c.arc(x+a*8*k,y+9*k,5*k,0,Math.PI*2);c.stroke()}rr(x-3*k,y+8*k,6*k,k,k,'#5b4531')}}
function burst(x,y,kind){for(let i=0;i<7;i++){let a=(i+0.5)*Math.PI*2/7;fx.push({x,y,dx:Math.cos(a)*(13+i*2),dy:Math.sin(a)*19-15,life:0,duration:.43+i*.035,kind})}}
function beep(hz=.0,dur=.045){if(!sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime;o.type='sine';o.frequency.setValueAtTime(hz||140,now);o.frequency.exponentialRampToValueAtTime((hz||140)*.64,now+dur);g.gain.setValueAtTime(.041,now);g.gain.exponentialRampToValueAtTime(.0001,now+dur);o.connect(g).connect(audio.destination);o.start(now);o.stop(now+dur+.02)}
$('#sound').onclick=()=>{try{audio??=new (window.AudioContext||window.webkitAudioContext)();sound=!sound;if(sound)audio.resume().catch(()=>{});$('#sound').textContent=sound?'소리 켬':'소리 끔';$('#sound').setAttribute('aria-pressed',String(sound))}catch{notice('이 브라우저에서는 효과음을 켤 수 없어.')}};
let vw=1,vh=1,scale=1,focusMix=0,roomLayers=[],cam={x:0,y:0},scene=null,effects=null,fxCard=null,actors=new Map(),bridgeFront=null,frameN=0,mainAvatar=null;
const atmosphere=window.DeckoWeather.create($('#weather'));
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');const quiet=()=>state.lowMotion||reducedMotion.matches;
function wrap(x,a,b){return Math.max(a,Math.min(b,x))}
function frameFor(k){return spr[k]?k:'red'}
function actor(id){
 if(actors.has(id))return actors.get(id);
 const sh=scene.add.ellipse(0,0,48,12,0x3c522d,.24);
 const img=scene.add.image(0,0,'red','red').setOrigin(.49,1);
 const a={sh,img};actors.set(id,a);return a
}
function showActor(id,x,y,k,walk,dir,impact=0){
 const a=actor(id),key=frameFor(k),s=spr[key],hop=walk&&!quiet()?Math.abs(Math.sin(foot))*4.7:0,st=walk&&!quiet()?Math.abs(Math.sin(foot))*.06-impact*.08:-impact*.06;
 a.sh.setPosition(x,y-1).setDepth(y-.3).setScale(1-hop*.026).setVisible(true);
 a.img.setTexture(s.image,key).setOrigin(s.foot,1).setPosition(x,y-hop).setDepth(y).setDisplaySize(s.width*(1-st),s.width*s.h/s.w*(1+st)).setFlipX(dir<0).setRotation(walk&&!quiet()?Math.sin(foot)*.04:0).setVisible(true);
}
function hideActor(id){const a=actors.get(id);if(a){a.sh.setVisible(false);a.img.setVisible(false)}}
function artFace(o,depth,name){
 const minx=Math.floor(Math.min(...o.map(p=>p[0]))),miny=Math.floor(Math.min(...o.map(p=>p[1]))),maxx=Math.ceil(Math.max(...o.map(p=>p[0]))),maxy=Math.ceil(Math.max(...o.map(p=>p[1])));
 const tex=scene.textures.createCanvas(name,maxx-minx,maxy-miny),g=tex.getContext();g.beginPath();
 o.forEach(([x,y],i)=>i?g.lineTo(x-minx,y-miny):g.moveTo(x-minx,y-miny));g.closePath();g.clip();g.drawImage(imgs.terrain,-minx,-miny);tex.refresh();
 return scene.add.image(minx,miny,name).setOrigin(0).setDepth(depth);
}
function paintProps(){
 const now=worldNow();c.clearRect(0,0,vw,vh);c.save();c.scale(scale,scale);c.translate(-cam.x,-cam.y);
 for(let i=0;i<6;i++)if(state.plots[i]){const f=soil[i],ready=now-state.plots[i]>=grow;if(!ready)ell(f.x,f.y+3,20,11,'#7453403b');plant(f.x,f.y+5,ready)}
 if(near()==='farm'&&!state.start){const f=soil[currentPlot()];c.strokeStyle='#fff5c6b0';c.lineWidth=2.5;c.beginPath();c.roundRect(f.x-34,f.y-25,68,50,8);c.stroke()}
 for(let i=0;i<homes.length;i++){const h=homes[i],peer=[...peers.values()].find(m=>m.slot===i),mine=i===slot;const publicHome=worldState?.homes?.find(m=>m&&m.slot===i);const view=mine?(draft??state):publicHome??peer?.house??peer;
 if(!(mine&&focusMix>.13)&&view&&colors[view.roof]){c.save();c.globalCompositeOperation='source-over';c.globalAlpha=.84;poly(h.roof,colors[view.roof]);c.globalAlpha=.14;poly(h.roof.slice(0,Math.ceil(h.roof.length/2)+1),'#fff5db');c.restore()}
 if(view?.decor==='planter'||view?.potted)pot(h.decor.x,h.decor.y);if(view?.decor==='lamp'){rr(h.decor.x-2,h.decor.y-31,4,34,2,'#5f6545');ell(h.decor.x,h.decor.y-31,7,9,'#fff3ad');ell(h.decor.x,h.decor.y+1,9,4,'#6f7a4488')}
 if(!mine&&(peer?.busy||publicHome?.busy))tag('◉  '+(peer?.name??publicHome?.name??'덱코')+' · 일하는 중',h.tag.x,h.tag.y);
 else if(!mine&&(peer||publicHome)&&dist(p,h.door)<280)tag((peer?.name??publicHome?.name??'덱코')+'의 집',h.tag.x,h.tag.y);
 }
 if(owner&&waveEnds>t)tag('안녕!',p.x,p.y-65);
 if(target){const g=route.at(-1)??target.goal,zz=.77+.23*Math.sin(t*7)**2;c.strokeStyle='#fff7d7';c.lineWidth=2.5;c.beginPath();c.ellipse(g.x,g.y,10*zz,6*zz,0,0,Math.PI*2);c.stroke()}
 if(!quiet())for(const f of fx){const q=f.life/f.duration;c.globalAlpha=1-q;ell(f.x+f.dx*q,f.y+f.dy*q-17*Math.sin(Math.PI*q),f.kind==='water'?2.3:3.4,3.4,f.kind==='water'?'#aaf4ee':'#fff1a6');c.globalAlpha=1}
 if(p.x<230&&p.x> -290&&!state.start)tag('← 과수원길',-35,462);
 if(!state.start&&state.accessory!=='none')accessory(p.x,p.y-48,state.accessory,.86);
 if(friendChat&&!owner&&dist(p,{x:1458,y:642})<260)tag('잠깐 쉴래?',1459,581);
 for(const m of peers.values())if(!m.busy&&Number.isFinite(m.drawX)&&dist(p,{x:m.drawX,y:m.drawY})<310){if(m.accessory&&m.accessory!=='none')accessory(m.drawX,m.drawY-47,m.accessory,.86);tag(m.name,m.drawX,m.drawY-62);if(m.spoke?.until>t)tag(m.spoke.text.slice(0,24),m.drawX,m.drawY-88)}
 c.restore()
}
function create(){
 scene=this;for(const [k,tex] of Object.entries(IMG))imgs[k]=this.textures.get(k).getSourceImage();
 for(const [k,s] of Object.entries(spr))this.textures.get(s.image).add(k,0,s.x,s.y,s.w,s.h);
 this.add.image(0,0,'terrain').setOrigin(0).setDepth(-9999);
 const overlap=64,tw=-XMIN+overlap,wt=this.textures.createCanvas('west-tile',tw,H),wg=wt.getContext();
 const im=imgs.west,edge=im.width*0.89;wg.drawImage(im,0,0,edge,im.height,0,0,-XMIN*.89,H);
 wg.drawImage(im,edge,0,im.width-edge,im.height,-XMIN*.89,0,tw+XMIN*.89,H);
 const blend=wg.createLinearGradient(-XMIN,0,tw,0);blend.addColorStop(0,'#ffffffff');blend.addColorStop(1,'#ffffff00');wg.globalCompositeOperation='destination-in';wg.fillStyle=blend;wg.fillRect(0,0,tw,H);wt.refresh();
 this.add.image(XMIN,0,'west-tile').setOrigin(0).setDepth(-9997);
 
 for(const [i,f] of fronts.entries())artFace(f.path,f.base,'front-'+i);
 bridgeFront=artFace([[809,529],[834,526],[1033,532],[1047,528],[1049,558],[1041,572],[817,573],[808,566]],550,'bridge-front');
 this.game.canvas.tabIndex=0;this.game.canvas.setAttribute('aria-label','덱코 마을. 방향키로 걷고 E 키로 행동합니다.');
 this.input.on('pointerdown',pointer=>{if(pointer.event?.button>0||pointer.rightButtonDown())return;this.game.canvas.focus({preventScroll:true});point({x:cam.x+pointer.x/scale,y:cam.y+pointer.y/scale})});
 this.textures.get('cutaway').add('desk',0,...DESK_FRAME);buildRooms();resize();this.scale.on('resize',resize);$('#loading').hidden=true;notice('땅을 눌러 걷거나 방향키를 써 봐.');
 window.addEventListener('resize',resize);
}
function baseZoom(){return Math.max(vh/H,vw/W,Math.min(1.22,Math.max(.77,vw/1410)))}
function resize(){
 vw=stage.clientWidth;vh=stage.clientHeight;scale=baseZoom();
 const d=Math.min(devicePixelRatio||1,2),overlay=$('#props');
 overlay.width=Math.round(vw*d);overlay.height=Math.round(vh*d);c=overlay.getContext('2d');c.setTransform(d,0,0,d,0,0);
}
function buildRooms(){
 const src=imgs.cutaway;if(!src||!src.width)return;
 for(let i=0;i<ROOMS.length;i++){
  const h=ROOMS[i],margin=11,w=h.w+margin*2,hh=h.h+margin*2;
  const texture=scene.textures.createCanvas('house-ground-'+i,w,hh),g=texture.getContext();
  g.save();g.beginPath();for(const [j,[x,y]] of h.wall.entries())j?g.lineTo(x-h.x+margin,y-h.y+margin):g.moveTo(x-h.x+margin,y-h.y+margin);g.closePath();
  g.shadowColor='#b2ce66';g.shadowBlur=10;g.fillStyle='#b4cf65';g.fill();g.clip();g.shadowBlur=0;
  const grass=g.createLinearGradient(0,0,w,hh);grass.addColorStop(0,'#a9ca60');grass.addColorStop(1,'#b9d46d');g.fillStyle=grass;g.fillRect(0,0,w,hh);g.restore();texture.refresh();
  const ground=scene.add.image(h.x-margin,h.y-margin,'house-ground-'+i).setOrigin(0).setDepth(6000).setVisible(false);
  const home=scene.add.image(h.x-8,h.y-8,'cutaway','__BASE').setOrigin(0).setDisplaySize(h.w+16,h.h+18).setDepth(6001).setVisible(false);
  const desk=scene.add.image(h.x,h.y,'cutaway','desk').setOrigin(0).setDisplaySize((h.w+16)*DESK_FRAME[2]/src.width,(h.h+18)*DESK_FRAME[3]/src.height).setPosition(h.x-8+(h.w+16)*DESK_FRAME[0]/src.width,h.y-8+(h.h+18)*DESK_FRAME[1]/src.height).setDepth(6003).setVisible(false);
  roomLayers.push([ground,home,desk]);
 }
}
function preload(){for(const [k,url] of Object.entries(IMG))this.load.image(k,url)}
function paint(){
 scene.cameras.main.setZoom(scale).centerOn(cam.x+vw/(2*scale),cam.y+vh/(2*scale));
 const k=(draft?.kind??state.kind);
 for(const [i,set] of roomLayers.entries()){const vis=focusMix>.12&&i===slot;for(const layer of set)layer.setVisible(vis).setAlpha(layer===set[0]?1:Math.min(1,(focusMix-.12)*5));}
 if(state.start){
  hideActor('player');const h=ROOMS[slot],st=spr[k]??spr.red;
  const a=actor('working');const wt=h.w*.216;
  a.sh.setVisible(false);
  a.img.setTexture(st.image,frameFor(k)).setOrigin(st.foot,1).setDepth(6002)
   .setPosition(h.x+h.w*.595,h.y+h.h*.71).setDisplaySize(wt,wt*st.h/st.w).setFlipX(false).setRotation(0)
   .setVisible(focusMix>.19).setAlpha(Math.min(1,Math.max(0,(focusMix-.19)*5)));
 }else {hideActor('working');showActor('player',p.x,p.y,k,walked,face,land);}

 showActor('npc-yellow',1458+Math.sin(t*.65)*14,642,'yellow',false,1);
 showActor('npc-blue',1277+Math.sin(t*.53)*10,464,'blue',false,1);
 showActor('npc-green',600+Math.sin(t*.77)*17,572,'green',false,1);
 for(const id of actors.keys())if(id.startsWith('peer:')&&!peers.has(id.slice(5)))hideActor(id);
 for(const m of peers.values()){
 if(m.busy||!Number.isFinite(m.x)||!Number.isFinite(m.y)){hideActor('peer:'+m.id);continue}
 const a=m.drawX??m.x,b=m.drawY??m.y,dir=m.x<a?-1:1;m.drawX=a+(m.x-a)*.25;m.drawY=b+(m.y-b)*.25;
 showActor('peer:'+m.id,m.drawX,m.drawY,m.kind,Math.hypot(m.x-a,m.y-b)>2,dir)
 }
 paintProps();
}
function move(dx,dy){if(clear(p.x+dx,p.y))p.x+=dx;if(clear(p.x,p.y+dy))p.y+=dy}
let last=performance.now(),hud=0,starting=true;
function update(ms){if(!scene)return;if(modal){keys.clear();route=[];target=null;}if(starting){last=ms;starting=false;}const dt=Math.min(.04,Math.max(0,(ms-last)/1000));last=ms;t+=dt;walked=false;padPoll();
 for(const f of fx)f.life+=dt;fx=fx.filter(f=>f.life<f.duration);
 if(!state.start){
 const ix=+(keys.has('d')||keys.has('arrowright'))-+(keys.has('a')||keys.has('arrowleft')),iy=+(keys.has('s')||keys.has('arrowdown'))-+(keys.has('w')||keys.has('arrowup'));
 const axis=movePad??gamePadInput;const x=axis?.x??ix,y=axis?.y??iy;
 let dx=x,dy=y,spd=184;const q=route[0];
 if(!x&&!y&&q){dx=q.x-p.x;dy=q.y-p.y;if(Math.hypot(dx,dy)<spd*dt+1.6){if(clear(q.x,q.y))p={...q};route.shift();if(!route.length){const fn=target?.action;target=null;fn?.()}dx=dy=0;vx=vy=0}}
 const num=Math.hypot(dx,dy),before={...p};
 if(num&&q){vx=dx/num*spd;vy=dy/num*spd}
 else {const ease=Math.min(1,dt*(num?26:35));const throttle=axis?Math.min(1,num):1;vx+=((num?dx/num*spd*throttle:0)-vx)*ease;vy+=((num?dy/num*spd*throttle:0)-vy)*ease}
 if(!num&&Math.hypot(vx,vy)<9){vx=vy=0}
 move(vx*dt,vy*dt);
 walked=dist(before,p)>.4;if(walked&&(Math.abs(dx)>1||x))face=dx<0?-1:1;
 }else{vx=vy=0}
 if(walked){foot+=dt*17;land*=.8;if(t-lastStep>.23){lastStep=t;if(!wasWalking||state.start===0)beep(125+(Math.cos(foot)>.5?8:0),.04)}}else if(wasWalking){land=1;lastStop=t;burst(p.x,p.y,'water')}
 if(!walked)land=Math.max(0,1-(t-lastStop)*5)*Math.exp(-(t-lastStop)*5);
 wasWalking=walked;
 const ease=quiet()?1:Math.min(1,dt*5.6),h=ROOMS[slot];
 focusMix+=(Number(!!state.start)-focusMix)*ease;if(Math.abs(Number(!!state.start)-focusMix)<.002)focusMix=Number(!!state.start);
 const rest=baseZoom(),close=Math.min(3.1,Math.max(rest*1.65,Math.min(vw/(h.w*1.45),vh/(h.h*1.53))));
 scale=rest+(close-rest)*focusMix;
 const centerX=p.x+(h.cx-p.x)*focusMix,centerY=p.y+(h.cy-p.y)*focusMix;
 const aimX=clamp(centerX-vw/scale*.50,XMIN,Math.max(XMIN,W-vw/scale)),aimY=clamp(centerY-vh/scale*(.57-.08*focusMix),0,Math.max(0,H-vh/scale));
 cam.x+=(aimX-cam.x)*(quiet()?1:Math.min(1,dt*8));cam.y+=(aimY-cam.y)*(quiet()?1:Math.min(1,dt*8));cam.x=clamp(cam.x,XMIN,Math.max(XMIN,W-vw/scale));cam.y=clamp(cam.y,0,Math.max(0,H-vh/scale));if(vw/scale>W-XMIN)cam.x=(W+XMIN-vw/scale)/2;
 publish();
 const sky=atmosphere.tick(ms,{time:state.time,weather:state.weather,reducedMotion:quiet()}); if(focusMix>.24){const w=$('#weather'),g=w.getContext('2d'),d=w.width/Math.max(1,vw);g.save();g.setTransform(d,0,0,d,0,0);g.globalCompositeOperation='destination-out';const xx=(h.x-cam.x+h.w*.51)*scale,yy=(h.y-cam.y+h.h*.59)*scale,rx=h.w*.38*scale,ry=h.h*.36*scale;g.translate(xx,yy);g.scale(rx,ry);const shield=g.createRadialGradient(0,0,.28,0,0,1);shield.addColorStop(0,'#ffffffea');shield.addColorStop(1,'#ffffff00');g.fillStyle=shield;g.fillRect(-1,-1,2,2);g.restore()}
 if(ms-hud>95){hud=ms;sync();const k=near();const msLeft=state.start?Math.max(0,(onlineSelf?.busyUntil??state.start+focusLength)-worldNow()):0;
 $('#wallet').textContent=state.coins;
 $('#where').textContent=state.start?'일하는 중':(places[k]?.label??(p.x<-25?'과수원길':'강변 마을'));
 $('#weatherLabel').textContent=({clear:'☀ 맑음',rain:'☂ 비',snow:'❄ 눈'})[sky.weather]??'맑음';
 $('#daypart').textContent=({day:'낮',evening:'저녁',night:'밤'})[sky.time]??'낮';
 $('#clock').textContent=new Intl.DateTimeFormat('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());
 $('#focus').textContent=state.start?'집중 끝내기':'일하기';
 const plot=k==='farm'?state.plots[currentPlot()]:null;
 $('#go').textContent=state.start?'마을 나가기':k==='farm'?(!plot?'씨앗 심기':worldNow()-plot>=grow?'수확하기':'자라는 중'):names[k]??'';
 $('#go').disabled=k==='farm'&&((!!plot&&worldNow()-plot<grow)||Date.now()<plotCooldown);$('#go').hidden=!state.start&&!k;
 $('#wave').hidden=!owner||!!state.start||![...peers.values()].some(m=>!m.busy&&Number.isFinite(m.x)&&dist(p,m)<132);
 $('#spaceCount').hidden=!owner;$('#help').textContent=gamePadPrev.length?'스틱 이동 · A 행동 · X 인사':'이동 WASD · 땅 탭　행동 E';$('#spaceCount').textContent=owner?String(peers.size+1)+'명':'';
 if(!spaceEvents.some(e=>e.expires>Date.now()))$('#spaceEvent').hidden=true;
 $('#focusRoom').hidden=!state.start;$('#stage').classList.toggle('in-focus',!!state.start);if(state.start){$('#timer').textContent=Math.floor(Math.ceil(msLeft/1000)/60)+':'+String(Math.ceil(msLeft/1000)%60).padStart(2,'0');$('#focusProgress').value=(focusLength-msLeft)/focusLength;}
 buttons.forEach(b=>b.disabled=!!state.start);if(toastUntil&&Date.now()>toastUntil){$('#note').textContent='';toastUntil=0}}
 paint()
}
game=new Phaser.Game({type:Phaser.CANVAS,parent:'field',backgroundColor:'#9dbe55',width:stage.clientWidth,height:stage.clientHeight,
 scale:{mode:Phaser.Scale.RESIZE},input:{keyboard:false},scene:{preload,create,update}});
if(new URLSearchParams(location.search).has('test'))globalThis.deckoTest={places,soil,clear,go,get:()=>({p:{...p},...state,route:route.length,cam:{...cam},scale}),act,sync};

