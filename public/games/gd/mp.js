'use strict';
// Mehrspieler für Geometry Dash im Offline Chat: andere Spieler im selben Level erscheinen live als Geister (Rennen).
// Nutzt die Schnittstelle window.parent.OCMP des Chats; ohne Chat (direkter Aufruf) passiert nichts.
(function () {
  var mp = null, tickOn = false, cont = null, ghosts = {}, curLevel = null, lastSent = 0, unsub = null;
  var COLORS = [0xff5ea8, 0x5ec8ff, 0xffd45e, 0xa98bff, 0xff8a4d, 0x5effa0];
  function getMp() { try { return window.parent && window.parent !== window ? window.parent.OCMP : null; } catch (e) { return null; } }
  function colorFor(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return COLORS[Math.abs(h) % COLORS.length]; }

  function ensureContainer(scene) {
    if (cont && cont.scene && cont.active) return cont;
    cont = scene.add.container(0, 0).setDepth(900).setScrollFactor(0);
    ghosts = {};
    return cont;
  }
  function onState(m) {
    var g = ghosts[m.from];
    var now = performance.now();
    if (!g) g = ghosts[m.from] = { id: m.from, name: m.name, x: m.data.x, y: m.data.y, t: now, dead: 0, p: 0, seen: now };
    g.name = m.name; g.x = m.data.x; g.y = m.data.y; g.dead = m.data.d | 0; g.p = m.data.p | 0; g.t = now; g.seen = now;
  }
  function draw(scene, me) {
    var c = ensureContainer(scene), pl = scene._player; if (!pl || !pl.playerSprite) return;
    var sx = pl.playerSprite.x, sy = pl.playerSprite.y, wx = scene._playerWorldX, py = pl.p.y, now = performance.now();
    Object.keys(ghosts).forEach(function (id) {
      var g = ghosts[id];
      if (now - g.seen > 4000) { if (g.obj) { g.obj.destroy(); g.obj = null; } delete ghosts[id]; return; }
      var ex = g.x + (g.dead ? 0 : Math.min(250, now - g.t) * 0.6);
      var gx = sx + (ex - wx), gy = sy + (py - g.y);
      if (!g.obj || !g.obj.scene) {
        var col = colorFor(id);
        var r = scene.add.rectangle(0, 0, 34, 34, col, 0.55).setStrokeStyle(2, 0xffffff, 0.8);
        var t = scene.add.text(0, -30, g.name, { fontFamily: 'Arial', fontSize: '14px', color: '#ffffff', stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5, 1);
        g.obj = scene.add.container(0, 0, [r, t]); g.rect = r; g.label = t; c.add(g.obj);
      }
      g.label.setText(g.name + (g.p ? ' ' + g.p + '%' : ''));
      g.rect.setFillStyle(g.dead ? 0xff3b3b : colorFor(id), g.dead ? 0.35 : 0.55);
      g.obj.setPosition(gx, gy).setVisible(gx > -60 && gx < scene.scale.width + 60);
    });
  }
  function tick() {
    mp = getMp(); var g = window.__gdGame; if (!mp || !g) return;
    var scene = g.scene.getScene('GameScene');
    if (!scene || !g.scene.isActive('GameScene') || !scene._player) {
      if (curLevel !== null) { curLevel = null; mp.setLevel(null); cont = null; ghosts = {}; }
      return;
    }
    var lvl = String(g.registry.get('selectedLevelId') || '');
    if (lvl !== curLevel) { curLevel = lvl; mp.setLevel(lvl); cont = null; ghosts = {}; }
    var now = performance.now();
    if (now - lastSent > 90 && !scene._paused) {
      lastSent = now;
      var end = scene._level && scene._level.endXPos > 0 ? scene._level.endXPos : 0;
      mp.send({ x: Math.round(scene._playerWorldX), y: Math.round(scene._player.p.y), d: scene._state && scene._state.isDead ? 1 : 0, p: end ? Math.max(0, Math.min(100, Math.round(scene._playerWorldX / end * 100))) : 0 });
    }
    draw(scene, mp);
  }
  function boot() {
    var g = window.__gdGame, m = getMp();
    if (!m) return;               // läuft nicht im Chat
    if (!g || !g.events) return setTimeout(boot, 400);
    if (unsub) unsub();
    unsub = m.onState(onState);
    g.events.on('poststep', tick);
    window.addEventListener('pagehide', function () { try { m.setLevel(null); } catch (e) {} });
  }
  window.addEventListener('load', function () { setTimeout(boot, 300); });
})();
