import { qrcode } from '../vendor/qrcode-generator.mjs';

const BROKER = 'wss://broker.emqx.io:8084/mqtt';
const PREFIX = 'whoswho/one-scan/v2/';
const ID = /^[0-9a-f]{12}$/;
const COLORS = ['#ffc188','#94dcff','#edb0f5','#ffe48e','#9ce9cc','#ffb1bd'];
const MAX_MIMICS = 24;
const HEARTBEAT = 1000;
const ROOM = /^[0-9a-f]{24}$/;
const STALE = 5200;
const $ = id => document.getElementById(id);
const { setup, start, status, invite, leave, play, field, mine, online, qr, copy } =
  Object.fromEntries(['setup','start','status','invite','leave','play','field','mine','online','qr','copy'].map(id => [id,$(id)]));
const showInvite = $('show-invite');
const hideInvite = $('hide-invite');
let active;
let pointer;

const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2,'0')).join('');
const clamp = n => Math.max(0, Math.min(1000, Math.round(n)));
function validPoint(value) {
  return Array.isArray(value) && value.length === 2 && value.every(n => Number.isInteger(n) && n >= 0 && n <= 1000);
}
function showStatus(text) {
  status.hidden = !text;
  if (status.textContent !== text) status.textContent = text;
}
function render() {
  const s = active;
  if (!s) return;
  const now = Date.now();
  for (const [id, peer] of s.peers) {
    if (now - peer.seen >= STALE) forget(s, id);
  }
  const hostHere = s.role === 'catcher' || s.peers.has('catcher');
  for (const peer of s.peers.values()) peer.element.hidden = !s.ready || !hostHere;
  const playing = s.ready && hostHere;
  const count = s.peers.size + 1;
  const badge = !s.ready ? 'Connecting' : !hostHere ? 'Waiting for catcher' : `${count} ${count === 1 ? 'player' : 'players'}`;
  if (online.textContent !== badge) online.textContent = badge;
  online.classList.toggle('paired', playing && count > 1);
  showStatus(!s.ready ? s.everReady || s.tried
    ? 'Broker unavailable. Retrying automatically.' : 'Connecting to the public broker…'
    : !hostHere ? s.hadHost
      ? 'Catcher went offline. Waiting for them to reconnect.' : 'Waiting for the catcher. Ask them to keep their room tab open.'
    : count === 1 ? 'You can move now. Show the invite QR when a friend is ready.' : '');
}
function identify(element, id, isMine = false) {
  const catcher = id === 'catcher';
  element.className = `square ${catcher ? 'catcher' : 'mimic'}${isMine ? ' mine' : ''}`;
  element.dataset.player = id;
  element.dataset.role = catcher ? 'catcher' : 'mimic';
  element.textContent = isMine ? 'YOU' : catcher ? 'CAT' : `M${id.slice(-2).toUpperCase()}`;
  if (!catcher) element.style.setProperty('--mimic', COLORS[parseInt(id.slice(-4),16) % COLORS.length]);
  else element.style.removeProperty('--mimic');
}
function forget(s, id) {
  const peer = s.peers.get(id);
  if (!peer) return;
  peer.element.remove();
  s.peers.delete(id);
}
function setInvite(open, focus = false) {
  const s = active;
  open = !!(open && s?.role === 'catcher');
  invite.hidden = !open;
  showInvite.setAttribute('aria-expanded', String(open));
  showInvite.hidden = open || s?.role !== 'catcher';
  $('copy-feedback').hidden = true;
  if (open) {
    try { drawInvite(s.inviteUrl); } catch { qr.hidden = true; }
    if (focus) {
      hideInvite.focus({preventScroll:true});
      invite.scrollIntoView({block:'nearest'});
    }
  } else if (focus) {
    showInvite.focus({preventScroll:true});
    play.scrollIntoView({block:'nearest'});
  }
}
function place(element, point) {
  const [x,y] = point.map(n => n/10);
  // Each center moves over the area left after reserving the square's radius.
  element.style.left = `calc(${x}% + ${18 - x * .36}px)`;
  element.style.top = `calc(${y}% + ${18 - y * .36}px)`;
}
function drawInvite(url) {
  const code = qrcode(0, 'M');
  code.addData(url);
  code.make();
  const modules = code.getModuleCount();
  const cells = modules + 8;
  const density = window.devicePixelRatio || 1;
  const cssTarget = Math.min(232, document.documentElement.clientWidth - 58);
  const pixel = Math.floor(cssTarget * density / cells);
  qr.width = qr.height = cells * pixel;
  qr.style.width = qr.style.height = `${qr.width / density}px`;
  const ctx = qr.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, qr.width, qr.height);
  ctx.fillStyle = '#111';
  for (let row = 0; row < modules; row++) for (let col = 0; col < modules; col++) {
    if (code.isDark(row,col)) ctx.fillRect((col+4)*pixel,(row+4)*pixel,pixel,pixel);
  }
  qr.hidden = false;
}
function publish(s) {
  if (!s.ready || !s.client.connected) return;
  s.sentAt = Date.now();
  s.client.publish(s.sendTo, JSON.stringify(s.position), { qos:0, retain:false });
}
function openRoom(room, role) {
  if (!window.mqtt || active || !ROOM.test(room)) return;
  const base = `${PREFIX}${room}/`;
  const id = role === 'catcher' ? 'catcher' : makeCode().slice(0,12);
  const cell = role === 'catcher' ? 0 : parseInt(id.slice(0,4),16) % 25;
  const s = active = {
    role, id, base, sendTo:`${base}${id}`, peers:new Map(),
    position:role === 'catcher' ? [245,500] : [460+125*(cell%5),100+200*Math.floor(cell/5)],
    ready:false, everReady:false, tried:false, hadHost:false, sentAt:0,
  };
  setup.hidden = true;
  play.hidden = leave.hidden = false;
  showInvite.hidden = role !== 'catcher';
  $('role').textContent = role === 'catcher' ? 'You: catcher' : 'You: mimic';
  identify(mine,id,true);
  place(mine,s.position);
  if (role === 'catcher') {
    s.inviteUrl = `${location.origin}${location.pathname}#group=${room}`;
    $('invite-link').value = s.inviteUrl;
    $('invite-tools').hidden = false;
    setInvite(true,true);
  }
  const client = s.client = window.mqtt.connect(BROKER, {
    clientId:`ww-${makeCode().slice(0,18)}`, protocolVersion:4, clean:true,
    connectTimeout:8000, reconnectPeriod:2000, keepalive:8, resubscribe:false, queueQoSZero:false,
  });
  client.on('connect', () => {
    if (active !== s) return;
    client.subscribe(`${base}+`, { qos:0 }, (err, grants) => {
      if (active !== s || !client.connected) return;
      if (err || !grants || grants[0]?.qos !== 0) { client.reconnect(); return; }
      s.ready = s.everReady = true;
      publish(s);
      render();
    });
  });
  client.on('message', (topic, payload, packet) => {
    if (active !== s || !topic.startsWith(base) || packet.retain || payload.length > 12) return;
    const from = topic.slice(base.length);
    if (from === s.id || (from !== 'catcher' && !ID.test(from))) return;
    try {
      const point = JSON.parse(payload.toString());
      if (point === null) { forget(s,from); render(); return; }
      if (!validPoint(point)) return;
      let peer = s.peers.get(from);
      if (!peer) {
        if (from !== 'catcher' && s.peers.size - Number(s.peers.has('catcher')) >= MAX_MIMICS) return;
        const element = document.createElement('div');
        identify(element,from);
        element.setAttribute('aria-hidden','true');
        field.append(element);
        peer = {element};
        s.peers.set(from,peer);
      }
      if (from === 'catcher') s.hadHost = true;
      peer.seen = Date.now();
      if (peer.x !== point[0] || peer.y !== point[1]) {
        [peer.x,peer.y] = point;
        place(peer.element,point);
      }
      render();
    } catch { /* Only accept coordinates or a departure marker. */ }
  });
  client.on('close', () => {
    if (active !== s) return;
    s.ready = false;
    s.tried = true;
    for (const id of s.peers.keys()) forget(s,id);
    render();
  });
  client.on('error', () => { /* The close event and reconnect loop handle transport errors. */ });
  s.tick = setInterval(() => {
    if (Date.now() - s.sentAt >= HEARTBEAT) publish(s);
    render();
  },250);
  render();
}
function endRoom() {
  if (active) {
    const s = active;
    active = undefined;
    clearInterval(s.tick);
    clearTimeout(s.delayedPublish);
    if (s.ready && s.client.connected) {
      s.client.publish(s.sendTo,'null',{qos:0,retain:false});
      s.client.end();
    } else s.client.end(true);
    for (const id of s.peers.keys()) forget(s,id);
  }
  pointer = undefined;
  setup.hidden = false;
  play.hidden = leave.hidden = qr.hidden = showInvite.hidden = true;
  setInvite(false);
  $('invite-link').value = '';
  showStatus('');
}
function readLink() {
  endRoom();
  if (!window.mqtt) {
    start.disabled = true;
    showStatus('The room software did not load. Reload the page to try again.');
    return;
  }
  if (!location.hash) return;
  const room = location.hash.slice(7);
  if (location.hash.startsWith('#group=') && ROOM.test(room)) openRoom(room,'mimic');
  else if (location.hash.startsWith('#room=')) showStatus('This is an invite from the previous test. Ask the catcher to make a new room.');
  else showStatus('This room link is incomplete. Ask your friend to copy a fresh link.');
}
function move(x,y) {
  const s = active;
  if (!s || play.hidden) return;
  s.position = [clamp(x),clamp(y)];
  place(mine,s.position);
  if (Date.now() - s.sentAt >= 80) publish(s);
  else if (!s.delayedPublish) s.delayedPublish = setTimeout(() => {
    s.delayedPublish = 0;
    if (active === s) publish(s);
  },80);
}
function movePointer(event) {
  const r = field.getBoundingClientRect();
  move(1000*(event.clientX-r.left-18)/Math.max(1,r.width-36),1000*(event.clientY-r.top-18)/Math.max(1,r.height-36));
}
field.addEventListener('pointerdown', event => {
  if (pointer !== undefined || event.button !== 0) return;
  pointer = event.pointerId;
  field.setPointerCapture(pointer);
  movePointer(event);
});
field.addEventListener('pointermove', event => { if (pointer === event.pointerId) movePointer(event); });
for (const signal of ['pointerup','pointercancel','lostpointercapture']) {
  field.addEventListener(signal,event => { if (pointer === event.pointerId) pointer = undefined; });
}
const keys = { ArrowLeft:[-55,0], ArrowRight:[55,0], ArrowUp:[0,-65], ArrowDown:[0,65] };
document.addEventListener('keydown', event => {
  if (!active || play.hidden || !keys[event.key] || (event.target !== field && event.target !== document.body)) return;
  event.preventDefault();
  const [dx,dy] = keys[event.key];
  move(active.position[0]+dx,active.position[1]+dy);
});
start.addEventListener('click',() => {
  if (location.hash) history.replaceState(null,'',`${location.pathname}${location.search}`);
  openRoom(makeCode(),'catcher');
});
leave.addEventListener('click',() => {
  if (location.hash) history.replaceState(null,'',`${location.pathname}${location.search}`);
  endRoom();
  start.focus();
});
showInvite.addEventListener('click',() => setInvite(invite.hidden,true));
hideInvite.addEventListener('click',() => setInvite(false,true));
copy.addEventListener('click', async () => {
  const input = $('invite-link');
  const note = $('copy-feedback');
  const s = active;
  let text = 'Room link copied.';
  try { await navigator.clipboard.writeText(input.value); }
  catch {
    if (s !== active || invite.hidden) return;
    input.focus(); input.select(); input.setSelectionRange(0,input.value.length);
    text = 'Room link selected. Use your browser’s Copy command.';
  }
  if (s !== active || invite.hidden) return;
  note.textContent = text;
  note.hidden = false;
});
window.addEventListener('hashchange',readLink);
window.addEventListener('pageshow',event => { if (event.persisted && active) render(); });
window.addEventListener('resize',() => { if (active?.inviteUrl && !invite.hidden) try { drawInvite(active.inviteUrl); } catch { qr.hidden = true; } });
// Consume the menu action once. Guest fragments take priority; refreshing the
// catcher page does not silently create a different room or invalidate a new QR.
const entry = new URL(location.href);
const fromMenu = !entry.hash && entry.searchParams.get('start') === '1';
if (entry.searchParams.has('start')) {
  entry.searchParams.delete('start');
  history.replaceState(null, '', entry);
}
readLink();
if (fromMenu && window.mqtt) openRoom(makeCode(), 'catcher');
