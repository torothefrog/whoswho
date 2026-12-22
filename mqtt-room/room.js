import { qrcode } from '../vendor/qrcode-generator.mjs';

const BROKER = 'wss://broker.emqx.io:8084/mqtt';
const PREFIX = 'whoswho/one-scan/v1/';
const ROOM = /^[0-9a-f]{24}$/;
const STALE = 5200;
const $ = id => document.getElementById(id);
const { setup, start, status, invite, leave, play, field, mine, peer, online, qr, copy } =
  Object.fromEntries(['setup','start','status','invite','leave','play','field','mine','peer','online','qr','copy'].map(id => [id,$(id)]));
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
  const fresh = s && s.ready && s.peerPoint && Date.now() - s.peerAt < STALE;
  if (!s) return;
  peer.hidden = !fresh;
  if (fresh) {
    s.hadPeer = true;
    place(peer, s.peerPoint);
  }
  play.hidden = !s.hadPeer && s.role === 'host';
  invite.hidden = s.role !== 'host' || !!fresh;
  const badge = fresh ? '2 players' : s.ready ? 'Waiting for friend' : 'Reconnecting';
  if (online.textContent !== badge) online.textContent = badge;
  online.classList.toggle('paired', !!fresh);
  showStatus(fresh ? '' : s.ready
    ? s.hadPeer ? 'Friend went offline. Waiting for them to reconnect.' : 'Broker connected. Waiting for the other player.'
    : s.everReady || s.tried
      ? 'Broker unavailable. Retrying automatically.' : 'Connecting to the public broker…');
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
  const s = active = {
    room, role, sendTo:base + role, receiveFrom:base + (role === 'host' ? 'guest' : 'host'),
    position:role === 'host' ? [245, 500] : [755, 500],
    peerPoint:null, ready:false, everReady:false, tried:false, peerAt:0, sentAt:0,
  };
  setup.hidden = true;
  leave.hidden = false;
  place(mine,s.position);
  if (role === 'host') {
    s.inviteUrl = `${location.origin}${location.pathname}#room=${room}`;
    $('invite-link').value = s.inviteUrl;
    $('invite-tools').hidden = false;
    try { drawInvite(s.inviteUrl); } catch { qr.hidden = true; }
  }
  const client = s.client = window.mqtt.connect(BROKER, {
    clientId:`ww-${makeCode().slice(0,18)}`, protocolVersion:4, clean:true,
    connectTimeout:8000, reconnectPeriod:2000, keepalive:8, resubscribe:false, queueQoSZero:false,
  });
  client.on('connect', () => {
    if (active !== s) return;
    client.subscribe(s.receiveFrom, { qos:0 }, (err, grants) => {
      if (active !== s || !client.connected) return;
      if (err || !grants || grants[0]?.qos !== 0) { client.reconnect(); return; }
      s.ready = s.everReady = true;
      publish(s);
      render();
    });
  });
  client.on('message', (topic, payload, packet) => {
    if (active !== s || topic !== s.receiveFrom || packet.retain || payload.length > 12) return;
    try {
      const point = JSON.parse(payload.toString());
      if (!validPoint(point)) return;
      s.peerPoint = point;
      s.peerAt = Date.now();
      render();
    } catch { /* Ignore anything other than coordinates. */ }
  });
  client.on('close', () => {
    if (active !== s) return;
    s.ready = false;
    s.tried = true;
    s.peerAt = 0;
    render();
  });
  client.on('error', () => { /* The close event and reconnect loop handle transport errors. */ });
  s.tick = setInterval(() => {
    if (Date.now() - s.sentAt >= 1000) publish(s);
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
    s.client.end(true);
  }
  pointer = undefined;
  setup.hidden = false;
  play.hidden = invite.hidden = leave.hidden = qr.hidden = true;
  $('invite-link').value = '';
  $('copy-feedback').hidden = true;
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
  const room = location.hash.slice(6);
  if (location.hash.startsWith('#room=') && ROOM.test(room)) openRoom(room,'guest');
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
  if (!active || play.hidden || !keys[event.key] || event.target === $('invite-link')) return;
  event.preventDefault();
  const [dx,dy] = keys[event.key];
  move(active.position[0]+dx,active.position[1]+dy);
});
start.addEventListener('click',() => {
  if (location.hash) history.replaceState(null,'',`${location.pathname}${location.search}`);
  openRoom(makeCode(),'host');
});
leave.addEventListener('click',() => {
  if (location.hash) history.replaceState(null,'',`${location.pathname}${location.search}`);
  endRoom();
  start.focus();
});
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
  if (s !== active) return;
  note.textContent = text;
  note.hidden = false;
});
window.addEventListener('hashchange',readLink);
window.addEventListener('pageshow',event => { if (event.persisted && active) render(); });
window.addEventListener('resize',() => { if (active?.inviteUrl && !invite.hidden) try { drawInvite(active.inviteUrl); } catch { qr.hidden = true; } });
readLink();
