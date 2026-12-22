const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries(['setup','step','step-count','hint','pair-qr','pair-code','pair-caption','action','copy','paste','reply','use-reply','reset','play','field','mine','theirs','connected','leave','feedback'].map((id) => [id,$(id)]));
const page = new URL('./', import.meta.url);
const legacy = new URL('../', page);
const legacyIndex = new URL('index.html', legacy);
const pairingPaths = new Set([page.pathname, new URL('index.html', page).pathname, legacy.pathname, legacyIndex.pathname]);
// Keep the old channels so a reply still reaches a host tab opened before the move.
const inboxes = typeof BroadcastChannel === 'function'
  ? [legacy, legacyIndex].map(url => new BroadcastChannel(`whoswho-v1:${url.pathname}`)) : [];
const iceServers = [];
const margin = .115;
let session = null;
let shareURL = '';
let action = startHost;
let lastMove = 0;
let qrGeneration = 0;
let qrResizeObserver;
let compressionModule;
const maxPairBytes = 12000;

function compression() {
  return compressionModule ??= import('../vendor/pako-pairing.mjs');
}

function clearPairQR() {
  qrGeneration++;
  qrResizeObserver?.disconnect();
  qrResizeObserver = null;
  ui['pair-qr'].hidden = true;
  ui['pair-code'].replaceChildren();
  ui['pair-caption'].textContent = '';
}
async function showPairQR(link, kind) {
  const generation = qrGeneration;
  try {
    const {qrcode} = await import('../vendor/qrcode-generator.mjs');
    if (generation !== qrGeneration) return;
    const qr = qrcode(0, 'M');
    qr.addData(link, 'Byte');
    qr.make();
    const size = qr.getModuleCount();
    const quiet = 4;
    const extent = size + 2 * quiet;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${extent} ${extent}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `${kind === 'invite' ? 'Invite' : 'Reply'} QR code`);
    svg.setAttribute('shape-rendering', 'crispEdges');
    const background = document.createElementNS(ns, 'rect');
    background.setAttribute('width', extent);
    background.setAttribute('height', extent);
    background.setAttribute('fill', '#fff');
    const modules = document.createElementNS(ns, 'path');
    const runs = [];
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size;) {
        if (!qr.isDark(row,col)) { col++; continue; }
        const start = col++;
        while (col < size && qr.isDark(row,col)) col++;
        const len = col - start;
        runs.push(`M${start + quiet} ${row + quiet}h${len}v1h-${len}z`);
      }
    }
    modules.setAttribute('d', runs.join(''));
    modules.setAttribute('fill', '#000');
    svg.append(background, modules);
    ui['pair-code'].replaceChildren(svg);
    ui['pair-caption'].textContent = kind === 'invite'
      ? 'Scan with the second phone.'
      : 'Scan with the first phone and open in the same browser as the invite.';
    ui['pair-qr'].hidden = false;
    // Use a whole number of physical pixels per module so every bar is even.
    const fit = () => {
      const width = ui['pair-code'].getBoundingClientRect().width;
      const density = window.devicePixelRatio || 1;
      const scale = Math.floor(width * density / extent);
      svg.style.width = scale > 0 ? `${extent * scale / density}px` : '100%';
    };
    fit();
    if (typeof ResizeObserver === 'function') {
      qrResizeObserver = new ResizeObserver(fit);
      qrResizeObserver.observe(ui['pair-code']);
    }
  } catch {
    if (generation === qrGeneration) {
      ui['pair-caption'].textContent = 'QR code unavailable. Use Share or Copy link below.';
      ui['pair-qr'].hidden = false;
    }
  }
}

function feedback(text = '') {
  ui.feedback.hidden = !text;
  ui.feedback.textContent = text;
}
function step(title, count, hint, label, handler, {share = false, paste = false, reset = true, disabled = false} = {}) {
  clearPairQR();
  ui.setup.hidden = false;
  ui.play.hidden = true;
  ui.step.textContent = title;
  ui['step-count'].textContent = `${count} / 3`;
  ui.hint.textContent = hint;
  ui.action.textContent = label;
  ui.action.disabled = disabled;
  action = handler;
  ui.copy.hidden = !share;
  ui.paste.hidden = !paste;
  ui.reset.hidden = !reset;
  if (!paste) ui.paste.open = false;
}
function stop() {
  const old = session;
  session = null;
  if (old) {
    clearTimeout(old.linkTimeout);
    clearTimeout(old.disconnectTimeout);
    old.pc.close();
  }
  shareURL = '';
}
function home() {
  stop();
  lastMove = 0;
  feedback();
  ui.reply.value = '';
  step('Play together', 1, 'Put both phones on the same Wi-Fi. One player makes an invite for the other.', 'Make invite', startHost, {reset:false});
}
function fail(text) {
  stop();
  feedback(text);
  step('Try again', 1, 'Use the same Wi-Fi on both phones. Open the game in Safari or Chrome, not inside a messaging app.', 'Make a new invite', startHost, {reset:false});
}
function waitForICE(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve,reject) => {
    const done = () => {
      if (pc.iceGatheringState !== 'complete') return;
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange',done);
      resolve();
    };
    const timer = setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange',done);
      reject(new Error('ICE gathering timed out'));
    },8000);
    pc.addEventListener('icegatheringstatechange', done);
  });
}
async function encode(data) {
  let bytes = new TextEncoder().encode(JSON.stringify(data));
  let prefix = 'j';
  try {
    if (typeof CompressionStream !== 'function') throw new Error('No native compression');
    const compressed = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
    prefix = 'g';
  } catch {
    try {
      const {gzip} = await compression();
      bytes = gzip(bytes);
      prefix = 'g';
    } catch { /* A plain link is still usable if compression cannot load. */ }
  }
  return prefix + btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function nativeUnzip(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    if ((size += value.length) > maxPairBytes) {
      await reader.cancel();
      throw new Error('Link too large');
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
async function unzip(bytes) {
  if (typeof DecompressionStream === 'function') return nativeUnzip(bytes);
  const {Inflate} = await compression();
  const inflater = new Inflate({windowBits:31,chunkSize:2048});
  const collect = inflater.onData;
  let size = 0;
  inflater.onData = (chunk) => {
    if ((size += chunk.length) > maxPairBytes) throw new Error('Link too large');
    collect.call(inflater,chunk);
  };
  if (!inflater.push(bytes,true) || !inflater.ended || inflater.err || !inflater.result) {
    throw new Error('Bad compressed link');
  }
  return inflater.result;
}
async function decode(token) {
  if (!/^[gj][A-Za-z0-9_-]{20,6500}$/.test(token)) throw new Error('Bad link');
  let bytes = Uint8Array.from(atob(token.slice(1).replace(/-/g,'+').replace(/_/g,'/')), (c) => c.charCodeAt(0));
  if (token[0] === 'g') bytes = await unzip(bytes);
  const d = JSON.parse(new TextDecoder().decode(bytes));
  if (d?.v !== 1 || !['offer','answer'].includes(d.type) || !/^[a-f0-9]{32}$/.test(d.room) || typeof d.sdp !== 'string' || d.sdp.length > 10000 || !d.sdp.startsWith('v=0\r\n') || !d.sdp.includes('m=application ')) throw new Error('Unknown link');
  return d;
}
async function makeLink(active) {
  const {type,sdp} = active.pc.localDescription;
  const url = new URL(page);
  url.hash = 'pair=' + await encode({v:1, room:active.room, type, sdp});
  return url.href;
}
function fromFragment(url) {
  if (url.origin !== page.origin || !pairingPaths.has(url.pathname)) throw new Error('Not a game link');
  const token = new URLSearchParams(url.hash.slice(1)).get('pair');
  if (!token) throw new Error('Missing pairing info');
  return decode(token);
}
function connectUI(active) {
  clearPairQR();
  ui.setup.hidden = true;
  ui.play.hidden = false;
  ui.connected.textContent = '2 players';
  ui.mine.dataset.color = active.host ? 'blue' : 'amber';
  ui.theirs.dataset.color = active.host ? 'amber' : 'blue';
  paint(ui.mine, active.position);
  paint(ui.theirs, active.remote);
  feedback();
}
function wire(active, channel) {
  active.channel = channel;
  channel.addEventListener('open', () => {
    if (session !== active) return;
    clearTimeout(active.linkTimeout);
    active.wasConnected = true;
    connectUI(active);
    sendPosition(active);
  });
  channel.addEventListener('message', ({data}) => {
    if (session !== active || typeof data !== 'string' || data.length > 40) return;
    const parts = data.split(',');
    if (parts.length !== 2 || parts.some((x) => !/^\d{1,4}$/.test(x))) return;
    active.remote = parts.map((x) => clamp(Number(x) / 1000));
    paint(ui.theirs, active.remote);
  });
  channel.addEventListener('close', () => {
    if (session !== active) return;
    if (active.wasConnected) fail('The phones connected, then the game connection dropped. Keep both game tabs open and try a new invite.');
    else if (active.host || active.pc.remoteDescription) fail('The game connection closed before it was ready. Keep both game tabs open and try a new invite.');
  });
}
function makeSession(host, room) {
  stop();
  const pc = new RTCPeerConnection({iceServers});
  const active = {host,room,pc,setting:false,position:[host ? .3 : .7,.5],remote:[host ? .7 : .3,.5]};
  session = active;
  if (host) wire(active,pc.createDataChannel('movement'));
  else pc.addEventListener('datachannel', ({channel}) => {
    if (session === active && channel.label === 'movement' && !active.channel) wire(active, channel);
    else channel.close();
  });
  pc.addEventListener('connectionstatechange', () => {
    if (session !== active) return;
    clearTimeout(active.disconnectTimeout);
    if (pc.connectionState === 'failed') {
      fail(active.wasConnected
        ? 'The phones connected, then the game connection dropped. Keep both game tabs open and try a new invite.'
        : 'The link opened, but the phones could not reach each other. Check they are on the same Wi-Fi. Guest Wi-Fi can block phone-to-phone play.');
    }
    if (pc.connectionState === 'disconnected') {
      ui.connected.textContent = 'Reconnecting…';
      active.disconnectTimeout = setTimeout(() => {
        if (session !== active) return;
        fail(active.wasConnected
          ? 'The phones connected, then the game connection dropped. Keep both game tabs open and try a new invite.'
          : 'The phones did not finish connecting. Check they are on the same Wi-Fi and try a new invite.');
      },12000);
    }
    if (pc.connectionState === 'connected' && active.channel?.readyState === 'open') ui.connected.textContent = '2 players';
  });
  return active;
}
function canPair() {
  if (typeof RTCPeerConnection === 'function' && isSecureContext) return true;
  fail('Open the game over HTTPS in an up-to-date browser to connect the phones.');
  return false;
}
function checkCandidates(pc) {
  if (!/^a=candidate:/m.test(pc.localDescription?.sdp || '')) throw new Error('No candidates');
}
async function startHost() {
  if (!canPair()) return;
  feedback();
  step('Making an invite',1,'Keep this tab open while your phone makes the link.','Getting the link…',null,{disabled:true});
  let active;
  try {
    const room = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2,'0')).join('');
    active = makeSession(true,room);
    await active.pc.setLocalDescription(await active.pc.createOffer());
    await waitForICE(active.pc);
    checkCandidates(active.pc);
    const link = await makeLink(active);
    if (session !== active) return;
    shareURL = link;
    step('Send the invite',2,'Keep this tab open. Open the reply in this browser or paste the reply link below.', 'Share invite', share, {share:true,paste:true});
    void showPairQR(link, 'invite');
  } catch { if (!active || session === active) fail('Could not make an invite. Check Wi-Fi and try again.'); }
}
async function startGuest(offer) {
  if (!canPair()) return;
  step('Making a reply',2,'Keep this tab open while your phone makes a reply link.','Getting the link…',null,{disabled:true});
  let active;
  try {
    active = makeSession(false,offer.room);
    await active.pc.setRemoteDescription({type:offer.type,sdp:offer.sdp});
    await active.pc.setLocalDescription(await active.pc.createAnswer());
    await waitForICE(active.pc);
    checkCandidates(active.pc);
    const link = await makeLink(active);
    if (session !== active || active.channel?.readyState === 'open') return;
    shareURL = link;
    step('Send the reply',3,'Keep this tab open. The field appears when the first phone opens the reply.', 'Share reply', share, {share:true});
    void showPairQR(link, 'reply');
  } catch { if (!active || session === active) fail('Could not join this invite. Ask the other player to make a new one.'); }
}
async function accept(answer) {
  const active = session;
  if (!active?.host || active.room !== answer.room) return false;
  if (active.setting || active.pc.remoteDescription) return true;
  active.setting = true;
  try {
    await active.pc.setRemoteDescription({type:answer.type,sdp:answer.sdp});
    if (session !== active || active.channel?.readyState === 'open') return true;
    feedback();
    step('Connecting',3,'Keep both tabs open while the phones connect.','Connecting…',null,{disabled:true});
    active.linkTimeout = setTimeout(() => { if (session === active) fail('The phones could not connect. Check Wi-Fi and try a new invite.'); },22000);
    return true;
  } catch {
    feedback('That reply could not be used. Ask your friend to send it again.');
    return false;
  } finally { active.setting = false; }
}
async function readLink() {
  if (!location.hash) return;
  const incoming = new URL(location.href);
  history.replaceState(null,'',page.pathname);
  try {
    const link = await fromFragment(incoming);
    if (link.type === 'offer') {
      if (session) { feedback('Leave the current game before opening another invite.'); return; }
      step('You’re invited',2,'Join on the same Wi-Fi, then show the reply code to the first phone or share its link.','Join friend',() => startGuest(link));
      return;
    }
    if (await accept(link)) return;
    const token = new URLSearchParams(incoming.hash.slice(1)).get('pair');
    for (const inbox of inboxes) inbox.postMessage({kind:'reply',token});
    if (!session) step('Go back to your game tab',3,'The reply was passed to your original tab if it is open in this browser. If that tab is still waiting, copy this reply and paste it there.', 'Copy this reply', copy, {reset:true});
    if (!session) shareURL = incoming.href;
  } catch { feedback('This game link could not be read. Ask the other player to use Copy link and open the full link in Safari or Chrome.'); }
}
for (const inbox of inboxes) inbox.onmessage = async ({data}) => {
  if (!session?.host || data?.kind !== 'reply' || typeof data.token !== 'string') return;
  try { const answer = await decode(data.token); if (answer.type === 'answer') await accept(answer); } catch { /* Ignore other messages. */ }
};
async function copy() {
  if (!shareURL) return;
  try { await navigator.clipboard.writeText(shareURL); feedback('Link copied. Send it to the other player.'); }
  catch {
    feedback('Copy the link below and send it to the other player.');
    const area = document.createElement('textarea');
    area.readOnly = true; area.rows = 3; area.style.width = '100%';
    area.value = shareURL; area.setAttribute('aria-label','Link to copy');
    ui.feedback.append(area); area.select();
  }
}
async function share() {
  if (!shareURL) return;
  if (!navigator.share) return copy();
  try { await navigator.share({url:shareURL}); }
  catch (error) { if (error.name !== 'AbortError') await copy(); }
}
async function paste() {
  try {
    const answer = await fromFragment(new URL(ui.reply.value.trim()));
    if (answer.type !== 'answer' || !await accept(answer)) feedback('That reply does not match this invite. Check the link and try again.');
    else ui.reply.value = '';
  } catch { feedback('Paste the entire reply link from the other phone.'); }
}
const clamp = (x) => Math.min(1-margin,Math.max(margin,x));
function paint(node,[x,y]) { node.style.left = `${100*x}%`; node.style.top = `${100*y}%`; }
function sendPosition(active) {
  if (active.channel?.readyState === 'open' && active.channel.bufferedAmount < 1024) active.channel.send(active.position.map((x) => Math.round(x*1000)).join(','));
}
function move(x,y) {
  if (!session || ui.play.hidden) return;
  session.position = [clamp(x),clamp(y)];
  paint(ui.mine,session.position);
  sendPosition(session);
}
function pointer(event) {
  const box = ui.field.getBoundingClientRect();
  move((event.clientX-box.left)/box.width,(event.clientY-box.top)/box.height);
}
ui.field.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  ui.field.setPointerCapture(e.pointerId); lastMove = performance.now(); pointer(e);
});
ui.field.addEventListener('pointermove', (e) => {
  if (!ui.field.hasPointerCapture(e.pointerId) || performance.now()-lastMove < 42) return;
  lastMove = performance.now(); pointer(e);
});
ui.field.addEventListener('pointerup', (e) => { if (ui.field.hasPointerCapture(e.pointerId)) pointer(e); });
window.addEventListener('keydown',(e) => {
  if (!session || ui.play.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
  const direction = {ArrowLeft:[-.045,0],ArrowRight:[.045,0],ArrowUp:[0,-.045],ArrowDown:[0,.045]}[e.key];
  if (!direction) return;
  e.preventDefault();
  move(session.position[0]+direction[0],session.position[1]+direction[1]);
});
ui.action.addEventListener('click', () => action?.());
ui.copy.addEventListener('click',copy);
ui.reset.addEventListener('click',home);
ui.leave.addEventListener('click',home);
ui['use-reply'].addEventListener('click',paste);
ui.reply.addEventListener('keydown', e => { if (e.key === 'Enter') void paste(); });
window.addEventListener('hashchange',readLink);
window.addEventListener('pagehide',stop);
void readLink();
