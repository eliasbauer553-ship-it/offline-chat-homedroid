// Touch-Hilfe für Spiele, die nur Maus und Tastatur kennen (iPad/Handy).
// Aufruf: <script src="touch-shim.js" data-mode="mouse|pad" data-pad="left,right,up,down,jump,restart"></script>
(function () {
  var s = document.currentScript, mode = s.dataset.mode || 'mouse', pad = (s.dataset.pad || '').split(',').filter(Boolean);
  if (!('ontouchstart' in window) && !(navigator.maxTouchPoints > 0)) return;
  function key(type, code) { window.dispatchEvent(new KeyboardEvent(type, { code: code, key: code, bubbles: true })); }
  function mouse(type, t) { window.dispatchEvent(new MouseEvent(type, { clientX: t.clientX, clientY: t.clientY, bubbles: true, view: window })); }
  if (mode === 'mouse') {
    var cv = document.querySelector('canvas') || document.body;
    window.addEventListener('touchstart', function (e) { var t = e.touches[0]; if (!t) return; if (e.target.tagName === 'BUTTON') return; mouse('mousemove', t); mouse('mousedown', t); mouse('mouseup', t); cv.dispatchEvent(new MouseEvent('click', { clientX: t.clientX, clientY: t.clientY, bubbles: true })); e.preventDefault(); }, { passive: false });
    window.addEventListener('touchmove', function (e) { var t = e.touches[0]; if (t) { mouse('mousemove', t); e.preventDefault(); } }, { passive: false });
  }
  if (!pad.length) return;
  var CODES = { left: ['ArrowLeft', '◀'], right: ['ArrowRight', '▶'], up: ['ArrowUp', '▲'], down: ['ArrowDown', '▼'], jump: ['Space', 'Sprung'], restart: ['KeyR', 'Neu'] };
  var st = document.createElement('style');
  st.textContent = '.tp{position:fixed;z-index:9;display:flex;gap:10px;user-select:none;-webkit-user-select:none;touch-action:none}.tp button{width:64px;height:64px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(20,24,40,.55);color:#fff;font:600 18px system-ui;touch-action:none;-webkit-tap-highlight-color:transparent}.tp button.on{background:rgba(120,140,255,.6)}.tp.l{left:14px;bottom:18px}.tp.r{right:14px;bottom:18px}.tp.t{right:14px;top:14px}.tp.t button{width:48px;height:48px;font-size:14px}.tp.l.v{flex-direction:column;align-items:center}.tp .row{display:flex;gap:10px}';
  document.head.appendChild(st);
  function mk(names, cls) {
    var box = document.createElement('div'); box.className = 'tp ' + cls;
    names.forEach(function (n) {
      var b = document.createElement('button'), c = CODES[n][0]; b.textContent = CODES[n][1]; b.setAttribute('aria-label', n);
      var down = function (e) { e.preventDefault(); b.classList.add('on'); key('keydown', c); }, up = function (e) { e.preventDefault(); b.classList.remove('on'); key('keyup', c); };
      b.addEventListener('touchstart', down, { passive: false }); b.addEventListener('touchend', up, { passive: false }); b.addEventListener('touchcancel', up, { passive: false });
      box.appendChild(b);
    });
    document.body.appendChild(box); return box;
  }
  var dirs = pad.filter(function (n) { return n === 'left' || n === 'right' || n === 'up' || n === 'down'; });
  if (dirs.indexOf('up') >= 0 && dirs.indexOf('down') >= 0) {
    var l = document.createElement('div'); l.className = 'tp l v';
    var r1 = document.createElement('div'); r1.className = 'row'; var r2 = document.createElement('div'); r2.className = 'row';
    document.body.appendChild(l); l.appendChild(r1); l.appendChild(r2);
    var up = mk(['up'], ''), lr = mk(['left', 'down', 'right'], ''); up.className = ''; lr.className = ''; r1.appendChild(up.firstChild); up.remove(); while (lr.firstChild) r2.appendChild(lr.firstChild); lr.remove();
  } else if (dirs.length) mk(dirs, 'l');
  if (pad.indexOf('jump') >= 0) mk(['jump'], 'r');
  if (pad.indexOf('restart') >= 0) mk(['restart'], 't');
})();
