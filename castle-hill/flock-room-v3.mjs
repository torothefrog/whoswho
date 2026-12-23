import { FLOCK_SIZE, SPECIES } from './flock-rules-v1.mjs';
import { HEART_MS } from './heart-rules-v1.mjs';
import { qrcode } from '../vendor/qrcode-generator.mjs';

const BROKER = 'wss://broker.emqx.io:8084/mqtt';
const PREFIX = 'whoswho/creeper/v3/';
export const ROOM_CODE = /^[0-9a-f]{24}$/;
const PLAYER_ID = /^[0-9a-f]{16}$/;
export const ROOM_LIMIT = 12; // guest slots, in addition to the host
const STALE_MS = 6500;
const OUTBOUND_MS = 110;
const QOS = {qos:0, retain:false};
export const randomCode = (bytes=12) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), b=>b.toString(16).padStart(2,'0')).join('');
const boundedInt = (n,max) => Number.isInteger(n) && n>=0 && n<=max;
const seqOk = n => Number.isSafeInteger(n) && n>=0;
function validPose(p) {
  return Array.isArray(p) && p.length===5 && Number.isFinite(p[0]) && Number.isFinite(p[1]) &&
    Math.abs(p[0])<=64 && Math.abs(p[1])<=64 && Number.isFinite(p[2]) && Math.abs(p[2])<=7 &&
    boundedInt(p[3],3) && typeof p[4]==='boolean';
}
const validAnimal = p => Array.isArray(p) && p.length===6 && validPose(p.slice(0,5)) && boundedInt(p[5],SPECIES.length-1);
const validPoint = n => Number.isFinite(n) && Math.abs(n)<=64;
export const validHeartEvent = h => h===null || Array.isArray(h) && h.length===3 && seqOk(h[0]) && h[0]>0 && h.slice(1).every(validPoint);
const validHeart = h => Array.isArray(h) && h.length===4 && seqOk(h[0]) && boundedInt(h[1],HEART_MS) && seqOk(h[2]) && h[2]<=h[0] && typeof h[3]==='boolean';
export function validFrame(f) {
  return f && seqOk(f.seq) && seqOk(f.round) && ['ready','fuse','result'].includes(f.phase) &&
    Number.isFinite(f.elapsed) && f.elapsed>=0 && f.elapsed<=2 && validPose(f.host) &&
    Array.isArray(f.npcs) && f.npcs.length===FLOCK_SIZE && f.npcs.every(validAnimal) &&
    Array.isArray(f.guests) && f.guests.length<=ROOM_LIMIT && f.guests.every(p=>Array.isArray(p) && p.length===3 && validHeart(p[2]) && typeof p[0]==='string' && PLAYER_ID.test(p[0]) && validAnimal(p[1])) && new Set(f.guests.map(p=>p[0])).size===f.guests.length &&
    boundedInt(f.humansHit,ROOM_LIMIT) && boundedInt(f.npcsHit,FLOCK_SIZE) && seqOk(f.blasts);
}

let mqttLoad;
export function loadMQTT() {
  if (window.mqtt) return Promise.resolve(window.mqtt);
  return mqttLoad ??= new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const timeout=setTimeout(()=>failed(),9000);
    function failed(){clearTimeout(timeout);script.remove();mqttLoad=undefined;reject(new Error('MQTT software not loaded'));}
    script.src=new URL('../mqtt-room/mqtt-5.18.1.min.js',import.meta.url);
    script.onload=()=>{clearTimeout(timeout);if(window.mqtt)resolve(window.mqtt);else failed();};
    script.onerror=failed;
    document.head.append(script);
  });
}

export function connectRoom(mqtt,code,role) {
  const host=role==='host', id=randomCode(8), base=`${PREFIX}${code}/`;
  const stateTopic=`${base}view`, guestsTopic=`${base}animal/`, mine=host?stateTopic:`${guestsTopic}${id}`;
  const filter=host?`${guestsTopic}+`:stateTopic;
  const room={role,id,ready:false,closed:false,everReady:false,hadHost:false,receivedAt:-Infinity,latest:null,guests:new Map()};
  const client=mqtt.connect(BROKER,{
    clientId:`ww-${randomCode(9)}`,protocolVersion:4,clean:true,connectTimeout:8000,
    reconnectPeriod:2000,keepalive:8,resubscribe:false,queueQoSZero:false,will:{topic:mine,payload:'null',...QOS},
  });
  let sent=-Infinity, seq=0;
  client.on('connect',()=>{
    if(room.closed)return;
    client.subscribe(filter,{qos:0},(err,grants)=>{
      if(room.closed||!client.connected)return;
      if(err||grants?.[0]?.qos!==0){client.reconnect();return;}
      room.ready=room.everReady=true;sent=-Infinity;
    });
  });
  client.on('message',(topic,payload,packet)=>{
    if(room.closed||packet.retain||payload.length>(host?240:5500))return;
    const from=host&&topic.startsWith(guestsTopic)?topic.slice(guestsTopic.length):'';
    if(host?!PLAYER_ID.test(from):topic!==stateTopic)return;
    try {
      const data=JSON.parse(payload.toString()), now=performance.now();
      if(host){
        if(data===null){room.guests.delete(from);return;}
        if(!data||!seqOk(data.seq)||!seqOk(data.round)||!validHeartEvent(data.heart)||(data.pose!==null&&!validPose(data.pose)))return;
        const prev=room.guests.get(from);
        if(prev&&data.seq<=prev.seq)return;
        if(!prev&&room.guests.size>=ROOM_LIMIT)return;
        room.guests.set(from,{...data,seen:now});
      }else{
        if(data===null){room.receivedAt=-Infinity;room.latest=null;return;}
        if(!validFrame(data)||(room.latest&&data.seq<=room.latest.seq))return;
        room.latest=data;room.hadHost=true;room.receivedAt=now;
      }
    } catch { /* Reject malformed public-broker traffic. */ }
  });
  client.on('close',()=>{room.ready=false;room.receivedAt=-Infinity;});
  client.on('error',()=>{}); // The connection state and MQTT reconnect loop handle this.
  room.hostHere=()=>room.ready&&performance.now()-room.receivedAt<STALE_MS;
  room.prune=()=>{
    const now=performance.now();
    for(const [peer,p] of room.guests)if(now-p.seen>=STALE_MS)room.guests.delete(peer);
  };
  room.send=(data,immediate=false)=>{
    const now=performance.now();
    if(room.closed||!room.ready||!client.connected||(!immediate&&now-sent<OUTBOUND_MS))return;
    sent=now;
    client.publish(mine,JSON.stringify({...data,seq:++seq}),QOS);
  };
  // Background tabs may stop drawing. Keep a parked animal in the room when timers still run.
  const parked=host?null:setInterval(()=>{if(performance.now()-sent>=950)room.send({round:0,pose:null,heart:null});},1200);
  let closing;
  room.close=()=>closing??=new Promise(resolve=>{
    room.closed=true;room.ready=false;if(parked!==null)clearInterval(parked);
    if(client.connected){client.publish(mine,'null',QOS);client.end(false,{},resolve);}else client.end(true,{},resolve);
  });
  return room;
}

export function drawInvite(qr,url) {
  const code=qrcode(0,'M');code.addData(url);code.make();
  const modules=code.getModuleCount(), cells=modules+8, density=window.devicePixelRatio||1;
  const pixel=Math.max(1,Math.floor(Math.min(212,document.documentElement.clientWidth-72)*density/cells));
  qr.width=qr.height=cells*pixel;
  qr.style.width=qr.style.height=`${qr.width/density}px`;
  const ctx=qr.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,qr.width,qr.height);ctx.fillStyle='#141a13';
  for(let row=0;row<modules;row++)for(let col=0;col<modules;col++)if(code.isDark(row,col))ctx.fillRect((col+4)*pixel,(row+4)*pixel,pixel,pixel);
}
