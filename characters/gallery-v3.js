/* The card picker always works, even if the optional 3D renderer never loads. */
(function () {
  'use strict';
  var stage = document.getElementById('model-view');
  var controls = document.querySelectorAll('[data-action]');
  var picks = Array.prototype.slice.call(document.querySelectorAll('.pick'));
  var byId = Object.create(null);
  picks.forEach(function (button, index) { byId[button.dataset.model] = {button:button, number:index + 1}; });
  var active = stage.querySelector('.live-model');
  var turntable = stage.querySelector('.turntable');
  var still = stage.querySelector('.still');
  var label = document.getElementById('stage-mode');
  var help = document.getElementById('controls-help');
  var modelId = 'chicken';
  var renderer = null, fallback = false, atlas = null, generation = 0, loadingTimer;
  var angles = 8, angle = 0, radPerAngle = Math.PI * 2 / angles;

  function setMode(mode) {
    stage.dataset.state = mode;
    label.textContent = mode === 'ready' ? 'Live 3D' : mode === 'angles' ? 'Turntable' : 'Image preview';
    help.textContent = mode === 'ready' ? 'Drag to orbit · Pinch or use +/− to zoom' :
      mode === 'angles' ? 'Live 3D unavailable. Drag left/right or use ↶/↷ to rotate.' :
      fallback ? 'Live 3D unavailable. Pick a character to see its image.' : 'Pick a character to preview it.';
    Array.prototype.forEach.call(controls, function (button) {
      var action = button.dataset.action;
      button.disabled = mode !== 'ready' && (mode !== 'angles' || action === 'in' || action === 'out');
    });
  }

  function drawAngle() {
    if (!atlas) return;
    var w = turntable.clientWidth, h = turntable.clientHeight;
    if (!w || !h) return;
    var pixels = Math.min(window.devicePixelRatio || 1, 2);
    var cw = Math.round(w * pixels), ch = Math.round(h * pixels);
    if (turntable.width !== cw) turntable.width = cw;
    if (turntable.height !== ch) turntable.height = ch;
    var ctx = turntable.getContext('2d');
    if (!ctx) return;
    var index = ((Math.round(angle / radPerAngle) % angles) + angles) % angles;
    var sw = atlas.naturalWidth / 4, sh = atlas.naturalHeight / 2;
    var scale = Math.min(cw / sw, ch / sh), dw = sw * scale, dh = sh * scale;
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(atlas, (index % 4)*sw, Math.floor(index/4)*sh, sw, sh,
      (cw-dw)/2, (ch-dh)/2, dw, dh);
  }

  function loadAngles() {
    atlas = null;
    angle = 0;
    setMode('still');
    var ticket = ++generation;
    var sheet = new Image();
    sheet.onload = function () {
      if (!fallback || renderer || ticket !== generation) return;
      if (!turntable.getContext('2d')) return;
      atlas = sheet;
      drawAngle();
      setMode('angles');
    };
    sheet.src = './turntables/' + modelId + '.jpg';
  }

  function useFallback() {
    clearTimeout(loadingTimer);
    if (!renderer && fallback) return;
    renderer = null;
    fallback = true;
    loadAngles();
  }

  function choose(id) {
    if (!byId[id]) return;
    modelId = id;
    var entry = byId[id], button = entry.button;
    var name = button.querySelector('span').textContent;
    document.getElementById('model-name').textContent = name;
    document.getElementById('model-detail').textContent = button.dataset.detail;
    document.getElementById('model-number').textContent = ('0' + entry.number).slice(-2) + ' / ' + ('0' + picks.length).slice(-2);
    still.src = button.querySelector('img').src;
    picks.forEach(function (pick) { pick.setAttribute('aria-pressed', String(pick === button)); });
    if (renderer) {
      try { if (!renderer.select(id)) useFallback(); } catch (_) { useFallback(); }
    } else if (fallback) {
      loadAngles();
    }
  }

  window.lineupGallery = {
    selected: function () { return modelId; },
    useFallback: useFallback,
    useRenderer: function (viewer) {
      clearTimeout(loadingTimer);
      renderer = viewer;
      ++generation;
      atlas = null;
      setMode('ready');
    }
  };

  function orbit(x, y) {
    if (renderer) renderer.orbit(x, y);
    else if (atlas) { angle += x; drawAngle(); }
  }
  function zoom(factor) { if (renderer) renderer.zoom(factor); }
  function reset() {
    if (renderer) renderer.reset();
    else if (atlas) { angle = 0; drawAngle(); }
  }
  var actions = {
    left: function () { orbit(renderer ? -.5 : -radPerAngle, 0); },
    right: function () { orbit(renderer ? .5 : radPerAngle, 0); },
    in: function () { zoom(.85); }, out: function () { zoom(1.18); }, reset: reset
  };
  Array.prototype.forEach.call(controls, function (button) {
    button.addEventListener('click', actions[button.dataset.action]);
  });
  function keyboard(event) {
    var key = event.key;
    if (key === 'ArrowLeft') orbit(renderer ? -.2 : -radPerAngle, 0);
    else if (key === 'ArrowRight') orbit(renderer ? .2 : radPerAngle, 0);
    else if (key === 'ArrowUp' && renderer) orbit(0, .12);
    else if (key === 'ArrowDown' && renderer) orbit(0, -.12);
    else if ((key === '+' || key === '=') && renderer) zoom(.88);
    else if (key === '-' && renderer) zoom(1.14);
    else if (key === '0') reset();
    else return;
    event.preventDefault();
  }
  function gestures(surface, live) {
    var pointers = {}, span = 0;
    function separation() {
      var ids = Object.keys(pointers), a = pointers[ids[0]], b = pointers[ids[1]];
      return ids.length === 2 ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    }
    surface.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || (!live && !e.isPrimary)) return;
      if (surface.setPointerCapture) surface.setPointerCapture(e.pointerId);
      pointers[e.pointerId] = {x:e.clientX, y:e.clientY};
      span = separation();
    });
    surface.addEventListener('pointermove', function (e) {
      var before = pointers[e.pointerId];
      if (!before) return;
      pointers[e.pointerId] = {x:e.clientX, y:e.clientY};
      var now = separation();
      if (live && now && span) zoom(span / now);
      else if (Object.keys(pointers).length === 1) orbit((before.x - e.clientX)*.011, (e.clientY - before.y)*.008);
      span = now;
    });
    function release(e) { delete pointers[e.pointerId]; span = separation(); }
    surface.addEventListener('pointerup', release);
    surface.addEventListener('pointercancel', release);
    surface.addEventListener('lostpointercapture', release);
    surface.addEventListener('keydown', keyboard);
  }
  gestures(active, true);
  gestures(turntable, false);
  active.addEventListener('wheel', function (e) {
    if (!renderer) return;
    e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : .91);
  }, {passive:false});
  window.addEventListener('resize', drawAngle);
  picks.forEach(function (button) {
    button.addEventListener('click', function () {
      choose(button.dataset.model);
      if (matchMedia('(max-width: 839px)').matches && stage.getBoundingClientRect().top < -12) {
        stage.scrollIntoView({block:'start'});
      }
    });
  });
  if (typeof URLSearchParams === 'function') choose(new URLSearchParams(location.search).get('thumb') || modelId);
  var script = document.createElement('script');
  script.src = './renderer-v3.js';
  script.onerror = useFallback;
  script.onload = function () { if (!renderer) useFallback(); };
  loadingTimer = window.setTimeout(useFallback, 3500);
  document.head.appendChild(script);
}());
