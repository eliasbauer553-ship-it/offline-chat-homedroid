/*
 * menu.js - Main menu, level select, settings, pause menu and save game.
 *
 * Loaded BEFORE game.js (see index.html). game.js uses window.GD_UI.
 * Globals used from game.js at runtime: r (game width), l(width), Gn(id), LEVEL_META.
 */
(function () {
  'use strict';

  var H = 640; // fixed game height; the width (r) is dynamic in fullscreen

  function W() {
    return r;
  }

  /* ------------------------------------------------------------------ */
  /* Level table                                                         */
  /* ------------------------------------------------------------------ */
  // [id, name, artist, song file, difficulty, song length in seconds]
  // Difficulty and star values are approximations - edit freely.
  var RAW = [
    [1, 'Stereo Madness', 'ForeverBound', 'StereoMadness.mp3', 'easy', 87],
    [2, 'Back on Track', 'DJVI', 'BackOnTrack.mp3', 'normal', 83],
    [3, 'Polargeist', 'Step', 'Polargeist.mp3', 'normal', 95],
    [4, 'Dry Out', 'DJVI', 'DryOut.mp3', 'hard', 84],
    [5, 'Base After Base', 'DJVI', 'BaseAfterBase.mp3', 'hard', 85],
    [6, "Can't Let Go", 'DJVI', 'CantLetGo.mp3', 'harder', 84],
    [7, 'Jumper', 'Waterflame', 'Jumper.mp3', 'harder', 88],
    [8, 'Time Machine', 'Waterflame', 'TimeMachine.mp3', 'harder', 98],
    [9, 'Cycles', 'DJVI', 'Cycles.mp3', 'harder', 83],
    [10, 'xStep', 'DJVI', 'xStep.mp3', 'insane', 85],
    [11, 'Clutterfunk', 'Waterflame', 'Clutterfunk.mp3', 'insane', 97],
    [12, 'Theory of Everything', 'DJ-Nate', 'TheoryOfEverything.mp3', 'insane', 96],
    [13, 'Electroman Adventures', 'Waterflame', 'Electroman.mp3', 'insane', 95],
    [14, 'Clubstep', 'DJ-Nate', 'Clubstep.mp3', 'demon', 87],
    [15, 'Electrodynamix', 'DJ-Nate', 'Electrodynamix.mp3', 'insane', 83],
    [16, 'Hexagon Force', 'Waterflame', 'HexagonForce.mp3', 'insane', 91],
    [17, 'Blast Processing', 'Waterflame', 'BlastProcessing.mp3', 'insane', 100],
    [18, 'Theory of Everything 2', 'DJ-Nate', 'TheoryOfEverything2.mp3', 'demon', 93],
    [19, 'Geometrical Dominator', 'Waterflame', 'GeometricalDominator.mp3', 'insane', 103],
    [20, 'Deadlocked', 'F-777', 'Deadlocked.mp3', 'insane', 106],
    [21, 'Fingerdash', 'MDK', 'Fingerdash.mp3', 'insane', 89],
    [22, 'Dash', 'MDK', 'Dash.mp3', 'insane', 95]
  ];

  var DIFF = {
    easy: { frame: 'difficulty_01_btn_001.png', label: 'Easy' },
    normal: { frame: 'difficulty_02_btn_001.png', label: 'Normal' },
    hard: { frame: 'difficulty_03_btn_001.png', label: 'Hard' },
    harder: { frame: 'difficulty_04_btn_001.png', label: 'Harder' },
    insane: { frame: 'difficulty_05_btn_001.png', label: 'Insane' },
    demon: { frame: 'difficulty_08_btn_001.png', label: 'Demon' }
  };

  var LEVELS = RAW.map(function (e) {
    return {
      id: e[0],
      name: e[1],
      artist: e[2],
      song: e[3],
      songKey: e[0] === 1 ? 'stereo_madness' : 'song_' + e[0],
      file: e[0] === 1 ? 'assets/1.txt' : 'assets/levels/' + e[0] + '.txt',
      diff: e[4],
      stars: Math.min(e[0], 10),
      duration: e[5]
    };
  });

  function levelById(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* ------------------------------------------------------------------ */
  /* Save game (localStorage, fails silently)                            */
  /* ------------------------------------------------------------------ */
  var SAVE_KEY = 'gdweb.save.v1';
  var Save = {
    data: null,
    load: function () {
      var d = null;
      try {
        d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      } catch (e) {}
      if (!d || typeof d !== 'object') d = {};
      d.levels = d.levels || {};
      d.settings = Object.assign({ music: 1, sfx: 1, fps: false }, d.settings || {});
      this.data = d;
      return d;
    },
    persist: function () {
      var self = this;
      if (this._timer) return;
      this._timer = setTimeout(function () {
        self.flush();
      }, 250);
    },
    flush: function () {
      if (this._timer) {
        clearTimeout(this._timer);
        this._timer = null;
      }
      if (!this.data) return;
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      } catch (e) {}
    },
    settings: function () {
      if (!this.data) this.load();
      return this.data.settings;
    },
    setSetting: function (key, value) {
      this.settings()[key] = value;
      this.persist();
    },
    level: function (id) {
      if (!this.data) this.load();
      return this.data.levels[id] || { best: 0, attempts: 0, completed: false };
    },
    _entry: function (id) {
      if (!this.data) this.load();
      return (this.data.levels[id] = this.data.levels[id] || { best: 0, attempts: 0, completed: false });
    },
    setBest: function (id, pct) {
      var e = this._entry(id);
      if (pct > e.best) {
        e.best = Math.min(100, pct);
        this.persist();
      }
    },
    addAttempt: function (id) {
      this._entry(id).attempts++;
      this.persist();
    },
    recordWin: function (id) {
      var e = this._entry(id);
      e.best = 100;
      e.completed = true;
      this.persist();
    },
    completedCount: function () {
      if (!this.data) this.load();
      var n = 0;
      for (var k in this.data.levels) if (this.data.levels[k].completed) n++;
      return n;
    },
    resetProgress: function () {
      if (!this.data) this.load();
      this.data.levels = {};
      this.persist();
    }
  };

  /* ------------------------------------------------------------------ */
  /* Small UI toolkit                                                    */
  /* ------------------------------------------------------------------ */
  var UI = {};

  UI.label = function (scene, x, y, str, size, font, maxW) {
    var t = scene.add.bitmapText(x, y, font || 'bigFont', String(str), size).setOrigin(0.5, 0.5);
    if (maxW && t.width > maxW) t.setScale(maxW / t.width);
    return t;
  };

  UI.isTouch = (function () {
    try {
      return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    } catch (e) {
      return false;
    }
  })();

  UI.hit = function (img, pad) {
    pad = Math.max(pad || 0, UI.isTouch ? 18 : 0);
    img.setInteractive();
    img.input.hitArea.setTo(-pad, -pad, img.width + pad * 2, img.height + pad * 2);
    return img;
  };

  // GD-style button: grows while pressed, fires on release inside.
  UI.bounce = function (scene, img, base, onClick, enabled) {
    var big = base * 1.18;
    img.setScale(base);
    if (!img.input) UI.hit(img, 6);
    img.on('pointerdown', function () {
      if (enabled && !enabled()) return;
      img._pressed = true;
      scene.tweens.killTweensOf(img);
      scene.tweens.add({ targets: img, scale: big, duration: 260, ease: 'Bounce.Out' });
    });
    img.on('pointerout', function () {
      if (!img._pressed) return;
      img._pressed = false;
      scene.tweens.killTweensOf(img);
      scene.tweens.add({ targets: img, scale: base, duration: 300, ease: 'Bounce.Out' });
    });
    img.on('pointerup', function () {
      var was = img._pressed;
      img._pressed = false;
      scene.tweens.killTweensOf(img);
      img.setScale(base);
      if (was && (!enabled || enabled())) onClick();
    });
    return img;
  };

  UI.panel = function (scene, x, y, w, h, key, tint, alpha) {
    var c = Math.round(0.325 * scene.textures.get(key).source[0].width);
    var p = scene.add.nineslice(x, y, key, undefined, w, h, c, c, c, c);
    if (tint !== undefined) p.setTint(tint);
    if (alpha !== undefined) p.setAlpha(alpha);
    return p;
  };

  UI.sfx = function (scene, key, vol) {
    try {
      scene.sound.play(key, { volume: (vol === undefined ? 1 : vol) * Save.settings().sfx });
    } catch (e) {}
  };

  UI.canFullscreen = function (scene) {
    return !!(scene.scale.fullscreen && scene.scale.fullscreen.available);
  };

  // On touch devices without fullscreen API (iPad Safari) the canvas should still fill the screen:
  // the game width follows the screen aspect ratio (height stays 640), like the fullscreen mode does.
  UI.fitWidth = function (game) {
    if (!UI.isTouch || game.scale.isFullscreen) return false;
    var aspect = window.innerWidth / Math.max(1, window.innerHeight);
    var w = Math.max(900, Math.min(1400, Math.round(H * aspect)));
    if (w === r) return false;
    l(w);
    game.scale.setGameSize(r, H);
    game.scale.refresh();
    return true;
  };

  // when the device is rotated / the window changes aspect, rebuild the current menu scene
  UI.watchAspect = function (scene) {
    var timer = null;
    var onResize = function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (!scene.sys.isActive() || scene._loadingLevel) return;
        if (UI.fitWidth(scene.game)) scene.scene.restart();
      }, 250);
    };
    window.addEventListener('resize', onResize);
    scene.events.once('shutdown', function () {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    });
  };

  UI.toggleFullscreen = function (scene) {
    if (scene.scale.isFullscreen) {
      scene.scale.stopFullscreen();
    } else {
      scene.scale.startFullscreen();
      try {
        screen.orientation.lock('landscape').catch(function () {});
      } catch (e) {}
    }
  };

  // Keeps the (dynamic) game width correct when fullscreen toggles inside a menu scene.
  UI.watchFullscreen = function (scene) {
    var handler = function (isFull) {
      return function () {
        if (!isFull) l(0x472);
        scene.time.delayedCall(200, function () {
          if (!scene.sys.isActive()) return;
          if (scene.scale.isFullscreen) l(Math.round(H * (window.innerWidth / window.innerHeight)));
          scene.scale.setGameSize(r, H);
          scene.scale.refresh();
          scene.scene.restart();
        });
      };
    };
    var on = handler(true);
    var off = handler(false);
    scene.scale.on('enterfullscreen', on);
    scene.scale.on('leavefullscreen', off);
    scene.events.once('shutdown', function () {
      scene.scale.off('enterfullscreen', on);
      scene.scale.off('leavefullscreen', off);
    });
  };

  UI.go = function (scene, key) {
    if (scene._leaving) return;
    scene._leaving = true;
    var cam = scene.cameras.main;
    cam.fadeOut(200, 0, 0, 0);
    cam.once('camerafadeoutcomplete', function () {
      scene.scene.start(key);
    });
  };

  // value slider (0..1) with optional icon + percent label
  UI.slider = function (scene, x, y, value, onChange, opts) {
    opts = opts || {};
    var c = scene.add.container(0, 0);
    var gw = scene.textures.getFrame('GJ_WebSheet', 'slidergroove.png').width;
    var scl = 0.7;
    var track = (gw - 8) * scl;
    var x0 = x - (gw * scl) / 2 + 2.8;

    var fill = scene.add.tileSprite(x0, y, Math.max(1, value * track), 11.2, 'sliderBar').setOrigin(0, 0.5).setVisible(value > 0);
    var groove = scene.add.image(x, y, 'GJ_WebSheet', 'slidergroove.png').setScale(scl);
    var thumb = scene.add.image(x0 + value * track, y, 'GJ_WebSheet', 'sliderthumb.png').setScale(scl);
    c.add([fill, groove, thumb]);

    if (opts.icon) {
      c.add(scene.add.image(x0 - 38, y, 'GJ_WebSheet', opts.icon).setScale(1.25));
    }
    var pct = scene.add.bitmapText(x0 + track + 50, y, 'bigFont', Math.round(value * 100) + '%', 24).setOrigin(0.5, 0.5).setScale(0.8);
    c.add(pct);

    var dragging = false;
    function setFromX(px) {
      thumb.x = Math.max(x0, Math.min(x0 + track, px));
      var v = (thumb.x - x0) / track;
      if (v < 0.03) v = 0;
      if (v > 0.97) v = 1;
      fill.width = Math.max(1, v * track);
      fill.setVisible(v > 0);
      pct.setText(Math.round(v * 100) + '%');
      onChange(v);
    }
    var zone = scene.add.zone(x, y, gw * scl + 50, 60).setInteractive();
    zone.on('pointerdown', function (p) {
      dragging = true;
      thumb.setFrame('sliderthumbsel.png');
      setFromX(p.x);
    });
    c.add(zone);
    var move = function (p) {
      if (dragging) setFromX(p.x);
    };
    var up = function () {
      if (!dragging) return;
      dragging = false;
      thumb.setFrame('sliderthumb.png');
      if (opts.onRelease) opts.onRelease();
    };
    scene.input.on('pointermove', move);
    scene.input.on('pointerup', up);
    scene.input.on('pointerupoutside', up);
    c.once('destroy', function () {
      scene.input.off('pointermove', move);
      scene.input.off('pointerup', up);
      scene.input.off('pointerupoutside', up);
    });
    return c;
  };

  // checkbox + label; label to the right of the box
  UI.toggle = function (scene, x, y, text, value, onChange) {
    var c = scene.add.container(0, 0);
    var box = scene.add.image(x, y, 'GJ_GameSheet03', value ? 'GJ_checkOn_001.png' : 'GJ_checkOff_001.png');
    var lbl = scene.add.bitmapText(x + 34, y, 'bigFont', text, 26).setOrigin(0, 0.5).setScale(0.8);
    c.add([box, lbl]);
    var state = value;
    UI.hit(box, 14);
    UI.bounce(scene, box, 1.25, function () {
      state = !state;
      box.setFrame(state ? 'GJ_checkOn_001.png' : 'GJ_checkOff_001.png');
      onChange(state);
    });
    box.setScale(1.25);
    c.setState = function (v) {
      state = v;
      box.setFrame(v ? 'GJ_checkOn_001.png' : 'GJ_checkOff_001.png');
    };
    return c;
  };

  UI.textButton = function (scene, x, y, w, h, text, tint, onClick) {
    var c = scene.add.container(x, y);
    var bg = UI.panel(scene, 0, 0, w, h, 'square04_001', tint, 1);
    var edge = UI.panel(scene, 0, 0, w + 6, h + 6, 'square04_001', 0x000000, 0.45);
    var lbl = UI.label(scene, 0, 0, text, 26, 'bigFont', w - 24);
    c.add([edge, bg, lbl]);
    c.setSize(w, h).setInteractive();
    UI.bounce(scene, c, 1, onClick);
    return c;
  };

  // generic modal popup: returns { root, cx, cy, close }
  UI.popup = function (scene, opts) {
    UI.closePopup(scene);
    var cx = W() / 2;
    var cy = H / 2;
    var root = scene.add.container(0, 0).setDepth(500).setScrollFactor(0);
    var dim = scene.add.rectangle(cx, cy, W(), H, 0x000000, 0.55).setInteractive();
    root.add(dim);
    var panel = UI.panel(scene, cx, cy, opts.w, opts.h, 'GJ_square02', 0xffffff, 1);
    root.add(panel);
    root.add(UI.label(scene, cx, cy - opts.h / 2 + 40, opts.title, 38, 'bigFont', opts.w - 170));
    var pop = {
      root: root,
      cx: cx,
      cy: cy,
      close: function () {
        if (scene._popup !== pop) return;
        scene._popup = null;
        scene.tweens.add({
          targets: root,
          alpha: 0,
          duration: 110,
          onComplete: function () {
            root.destroy();
          }
        });
        if (opts.onClose) opts.onClose();
      }
    };
    var cb = scene.add.image(cx - opts.w / 2 + 12, cy - opts.h / 2 + 12, 'GJ_WebSheet', 'GJ_closeBtn_001.png');
    UI.hit(cb, 8);
    UI.bounce(scene, cb, 0.6, function () {
      pop.close();
    });
    root.add(cb);
    root.alpha = 0;
    scene.tweens.add({ targets: root, alpha: 1, duration: 120 });
    scene._popup = pop;
    return pop;
  };

  UI.closePopup = function (scene) {
    if (scene._popup) scene._popup.close();
  };

  /* ------------------------------------------------------------------ */
  /* Settings popup (main menu + level select)                           */
  /* ------------------------------------------------------------------ */
  UI.openSettings = function (scene) {
    var pop = UI.popup(scene, { w: 580, h: 500, title: 'Settings' });
    var cx = pop.cx;
    var cy = pop.cy;
    var st = Save.settings();

    function setMusic(v) {
      Save.setSetting('music', v);
      scene.game.registry.set('userMusicVol', v);
    }
    function setSfx(v) {
      Save.setSetting('sfx', v);
      scene.game.registry.set('userSfxVol', v);
    }

    pop.root.add(UI.label(scene, cx - 240, cy - 96, 'Music', 22, 'bigFont').setOrigin(0, 0.5).setScale(0.8));
    pop.root.add(UI.slider(scene, cx + 10, cy - 60, st.music, setMusic, { icon: 'gj_songIcon_001.png' }));
    pop.root.add(UI.label(scene, cx - 240, cy - 10, 'Sound effects', 22, 'bigFont').setOrigin(0, 0.5).setScale(0.8));
    pop.root.add(
      UI.slider(scene, cx + 10, cy + 26, st.sfx, setSfx, {
        icon: 'GJ_sfxIcon_001.png',
        onRelease: function () {
          UI.sfx(scene, 'playSound_01', 0.7);
        }
      })
    );

    var canFs = UI.canFullscreen(scene);
    if (canFs) {
      pop.root.add(
        UI.toggle(scene, cx - 240, cy + 92, 'Fullscreen', scene.scale.isFullscreen, function () {
          UI.toggleFullscreen(scene);
        })
      );
    }
    pop.root.add(
      UI.toggle(scene, canFs ? cx + 20 : cx - 100, cy + 92, 'Show FPS', st.fps, function (v) {
        Save.setSetting('fps', v);
      })
    );

    pop.root.add(
      UI.textButton(scene, cx, cy + 180, 330, 54, 'Reset progress', 0xb02020, function () {
        UI.confirmReset(scene);
      })
    );
    return pop;
  };

  UI.confirmReset = function (scene) {
    var pop = UI.popup(scene, { w: 560, h: 330, title: 'Are you sure?' });
    pop.root.add(UI.label(scene, pop.cx, pop.cy - 20, 'All level progress will be deleted.', 24, 'bigFont', 480).setScale(0.8));
    pop.root.add(
      UI.textButton(scene, pop.cx - 125, pop.cy + 80, 200, 56, 'Cancel', 0x2a7a2a, function () {
        pop.close();
        scene.time.delayedCall(140, function () {
          UI.openSettings(scene);
        });
      })
    );
    pop.root.add(
      UI.textButton(scene, pop.cx + 125, pop.cy + 80, 200, 56, 'Delete', 0xb02020, function () {
        Save.resetProgress();
        pop.close();
        scene.time.delayedCall(140, function () {
          if (scene.scene.isActive()) scene.scene.restart();
        });
      })
    );
  };

  UI.openInfo = function (scene) {
    var pop = UI.popup(scene, { w: 640, h: 470, title: 'Info' });
    var cx = pop.cx;
    var y = pop.cy - 100;
    var lines = [
      ['Geometry Dash Web', 'goldFont', 30],
      ['Fan-made educational project.', 'bigFont', 20],
      ['Original game by RobTop Games.', 'bigFont', 20],
      ['', 'bigFont', 10],
      ['Controls', 'goldFont', 28],
      ['TAP / CLICK / SPACE  -  Jump (hold to fly)', 'bigFont', 19],
      ['Pause button (top right) or ESC / P  -  Pause', 'bigFont', 19],
      ['Swipe or arrows  -  Browse levels', 'bigFont', 19],
      ['Tip (iPad): Share > Add to Home Screen', 'bigFont', 19]
    ];
    lines.forEach(function (ln) {
      var t = UI.label(scene, cx, y, ln[0], ln[2], ln[1], 560);
      pop.root.add(t);
      y += ln[2] + 17;
    });
  };

  // Frees decoded audio + level text of every level except keepId (decoded audio is big).
  UI.evict = function (scene, keepId) {
    LEVELS.forEach(function (o) {
      if (o.id === keepId) return;
      if (scene.cache.audio.exists(o.songKey)) {
        scene.sound.removeByKey(o.songKey);
        scene.cache.audio.remove(o.songKey);
      }
      if (scene.cache.text.exists('level_' + o.id)) scene.cache.text.remove('level_' + o.id);
    });
  };

  /* ------------------------------------------------------------------ */
  /* Level asset loading (lazy, one level in memory)                     */
  /* ------------------------------------------------------------------ */
  UI.loadLevel = function (scene, lvl, onProgress, onDone, onFail) {
    var textKey = 'level_' + lvl.id;
    var bgKey = Gn(lvl.id);
    var bgFile = 'assets/game_bg_' + String(lvl.id).padStart(2, '0') + '_001.png';

    var L = scene.load;
    var queued = 0;
    if (!scene.cache.text.exists(textKey)) {
      L.text(textKey, lvl.file);
      queued++;
    }
    if (!scene.cache.audio.exists(lvl.songKey)) {
      L.audio(lvl.songKey, 'assets/' + lvl.song);
      queued++;
    }
    if (!scene.textures.exists(bgKey)) {
      L.image(bgKey, bgFile);
      queued++;
    }
    if (!queued) {
      onProgress(1);
      onDone();
      return;
    }

    var failed = [];
    var prog = function (v) {
      onProgress(v);
    };
    var err = function (file) {
      failed.push(file.key);
    };
    var done = function () {
      L.off('progress', prog);
      L.off('loaderror', err);
      if (failed.length) onFail(failed);
      else onDone();
    };
    L.on('progress', prog);
    L.on('loaderror', err);
    L.once('complete', done);
    L.start();
  };

  // Shows a loading overlay in whichever scene, loads the level and starts GameScene.
  UI.startLevel = function (scene, id) {
    if (scene._loadingLevel) return;
    scene._loadingLevel = true;
    var lvl = levelById(id);
    var cx = W() / 2;
    var root = scene.add.container(0, 0).setDepth(1000).setScrollFactor(0);
    var dim = scene.add.rectangle(cx, H / 2, W(), H, 0x000000, 0.7).setInteractive();
    var title = UI.label(scene, cx, H / 2 - 40, 'Loading...', 44, 'bigFont');
    var name = UI.label(scene, cx, H / 2 + 8, lvl.name, 28, 'goldFont', 700);
    var barBg = scene.add.rectangle(cx, H / 2 + 60, 420, 12, 0x000000, 0.6).setOrigin(0.5, 0.5);
    var bar = scene.add.rectangle(cx - 210, H / 2 + 60, 420, 12, 0x00ff00).setOrigin(0, 0.5);
    bar.scaleX = 0.02;
    root.add([dim, title, name, barBg, bar]);

    UI.loadLevel(
      scene,
      lvl,
      function (v) {
        bar.scaleX = Math.max(0.02, v);
      },
      function () {
        bar.scaleX = 1;
        title.setText('Building level...');
        var reg = scene.game.registry;
        reg.set('selectedLevelId', lvl.id);
        reg.set('selectedLevelMeta', typeof LEVEL_META !== 'undefined' ? LEVEL_META[lvl.id] || null : null);
        reg.set('selectedSongKey', lvl.songKey);
        reg.set('selectedBgKey', Gn(lvl.id));
        reg.set('levelTextKey', 'level_' + lvl.id);
        reg.set('requestedLevelPath', lvl.file);
        reg.set('fadeInFromBlack', true);
        document.title = 'Geometry Dash - ' + lvl.name;
        // give the browser one frame to paint the message before the heavy level build
        scene.time.delayedCall(80, function () {
          scene._loadingLevel = false;
          scene.scene.start('GameScene');
        });
      },
      function (failed) {
        title.setText('Could not load level');
        name.setText('Check your connection / files and try again');
        bar.fillColor = 0xff3333;
        scene.time.delayedCall(1800, function () {
          root.destroy();
          scene._loadingLevel = false;
        });
      }
    );
  };

  /* ------------------------------------------------------------------ */
  /* Backgrounds                                                         */
  /* ------------------------------------------------------------------ */
  function stairs(scene, side, depth) {
    var g = scene.add.graphics().setDepth(depth);
    var w = W();
    var size = 44;
    var cols = [0x20c8d8, 0x40e0f0, 0x60d838, 0x3ab820];
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j <= i; j++) {
        var x = side === 'left' ? i * size : w - (i + 1) * size;
        var y = H - (j + 1) * size;
        g.fillStyle(cols[(i + j) % cols.length], 1);
        g.fillRect(x, y, size, size);
        g.lineStyle(3, 0x0a3a60, 0.55);
        g.strokeRect(x, y, size, size);
      }
    }
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* Main menu                                                           */
  /* ------------------------------------------------------------------ */
  class MainMenuScene extends Phaser.Scene {
    constructor() {
      super({ key: 'MainMenuScene' });
    }

    create() {
      var self = this;
      var w = W();
      this._leaving = false;
      this._popup = null;
      document.title = 'Geometry Dash';
      this.cameras.main.fadeIn(260, 0, 0, 0);
      UI.watchFullscreen(this);
      UI.watchAspect(this);

      this.bg = this.add.tileSprite(0, 0, w, H, 'game_bg_01').setOrigin(0, 0).setTint(0x2f73ff);
      var shade = this.add.graphics();
      shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.4, 0.4, 0, 0);
      shade.fillRect(0, 0, w, 260);

      var groundY = 548;
      this.ground = this.add.tileSprite(0, groundY, w, H - groundY, 'GJ_WebSheet', 'groundSquare_01_001.png').setOrigin(0, 0).setTint(0x1f55dd).setTileScale(0.5, 0.5);
      this.add
        .image(w / 2, groundY, 'GJ_WebSheet', 'floorLine_01_001.png')
        .setScale(w / 884, 1.4)
        .setBlendMode(Phaser.BlendModes.ADD);

      // floating glitter
      this.add.particles(0, 0, 'GJ_WebSheet', {
        frame: 'square.png',
        x: { min: 0, max: w },
        y: { min: 60, max: groundY - 20 },
        speed: 0,
        scale: { start: 0.55, end: 0 },
        alpha: { start: 0.55, end: 0 },
        lifespan: { min: 900, max: 1900 },
        frequency: 70,
        blendMode: Phaser.BlendModes.ADD,
        tint: 0x9bd0ff
      });

      // little cube that hops along the ground
      this.cube = this.add.container(w / 2 - 330, groundY - 30);
      var c1 = this.add.image(0, 0, 'GJ_WebSheet', 'player_01_001.png').setTint(0x7dff00);
      var c2 = this.add.image(0, 0, 'GJ_WebSheet', 'player_01_2_001.png').setTint(0x00ffff);
      this.cube.add([c1, c2]);
      this.cube.setScale(0.9);
      this._hop();

      // logo
      var logo = this.add.image(w / 2, -80, 'GJ_WebSheet', 'GJ_logo_001.png');
      this.tweens.add({ targets: logo, y: 112, duration: 700, ease: 'Bounce.Out' });

      // play button
      var play = this.add.image(w / 2, 335, 'GJ_WebSheet', 'GJ_playBtn_001.png');
      UI.hit(play, 0);
      UI.bounce(
        this,
        play,
        1.15,
        function () {
          UI.sfx(self, 'playSound_01');
          UI.go(self, 'LevelSelectScene');
        },
        function () {
          return !self._popup && !self._leaving;
        }
      );
      play.setScale(0.01);
      this.tweens.add({
        targets: play,
        scale: 1.15,
        duration: 520,
        ease: 'Back.Out',
        delay: 250,
        onComplete: function () {
          self.tweens.add({ targets: play, scale: 1.2, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        }
      });
      // pulse must not fight the press tween
      play.on('pointerdown', function () {
        self.tweens.killTweensOf(play);
      });

      var done = Save.completedCount();
      UI.label(this, w / 2, 472, 'Levels completed: ' + done + ' / ' + LEVELS.length, 24, 'goldFont').setScale(0.85).setAlpha(0.95);

      // bottom-row buttons
      var by = 515;
      var gear = this.add.image(w / 2 - 190, by, 'GJ_GameSheet03', 'GJ_optionsBtn_001.png');
      UI.hit(gear, 8);
      UI.bounce(this, gear, 1.35, function () {
        UI.openSettings(self);
      }, function () {
        return !self._popup;
      });
      var info = this.add.image(w / 2 + 190, by, 'GJ_GameSheet03', 'GJ_infoBtn_001.png');
      UI.hit(info, 8);
      UI.bounce(this, info, 1.35, function () {
        UI.openInfo(self);
      }, function () {
        return !self._popup;
      });

      // fullscreen (top-left)
      if (UI.canFullscreen(this)) {
        var fs = this.add.image(36, 36, 'GJ_WebSheet', this.scale.isFullscreen ? 'toggleFullscreenOff_001.png' : 'toggleFullscreenOn_001.png').setAlpha(0.9);
        UI.hit(fs, 10);
        UI.bounce(this, fs, 0.75, function () {
          UI.toggleFullscreen(self);
        }, function () {
          return !self._popup;
        });
      }

      UI.label(this, w - 14, H - 12, 'Fan-made educational project - not affiliated with RobTop Games', 14, 'bigFont').setOrigin(1, 1).setAlpha(0.45).setScale(0.8);

      // keyboard
      var kb = this.input.keyboard;
      var start = function () {
        if (self._popup || self._leaving) return;
        UI.sfx(self, 'playSound_01');
        UI.go(self, 'LevelSelectScene');
      };
      kb.on('keydown-SPACE', start);
      kb.on('keydown-ENTER', start);
      kb.on('keydown-UP', start);
      kb.on('keydown-ESC', function () {
        UI.closePopup(self);
      });
    }

    _hop() {
      var self = this;
      if (!this.cube || !this.sys.isActive()) return;
      var cube = this.cube;
      var startRot = cube.rotation;
      this.tweens.add({ targets: cube, y: cube.y - 78, duration: 330, ease: 'Quad.Out', yoyo: true });
      this.tweens.add({ targets: cube, rotation: startRot + Math.PI, duration: 660, ease: 'Linear' });
      this.time.delayedCall(1800, function () {
        self._hop();
      });
    }

    update(t, dt) {
      this.bg.tilePositionX += dt * 0.025;
      this.ground.tilePositionX += dt * 0.25;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Level select (modelled on the real level page)                      */
  /* ------------------------------------------------------------------ */
  class LevelSelectScene extends Phaser.Scene {
    constructor() {
      super({ key: 'LevelSelectScene' });
    }

    create() {
      var self = this;
      var w = W();
      var cx = w / 2;
      this._leaving = false;
      this._popup = null;
      this._loadingLevel = false;
      this._busy = false;
      document.title = 'Geometry Dash';
      this.cameras.main.fadeIn(220, 0, 0, 0);
      UI.watchFullscreen(this);
      UI.watchAspect(this);

      var savedId = this.game.registry.get('selectedLevelId') || 1;
      this.index = Math.max(0, Math.min(LEVELS.length - 1, savedId - 1));

      // background gradient
      var g = this.add.graphics();
      g.fillGradientStyle(0x0b55d6, 0x0b55d6, 0x1b94f4, 0x1b94f4, 1);
      g.fillRect(0, 0, w, H);
      // faint tile pattern
      var pat = this.add.tileSprite(0, 0, w, H, 'game_bg_01').setOrigin(0, 0).setTint(0x4aa0ff).setAlpha(0.16);
      this.pat = pat;
      stairs(this, 'left', 5);
      stairs(this, 'right', 5);

      this.pageLayer = this.add.container(0, 0).setDepth(10);
      this.page = this.buildPage();
      this.pageLayer.add(this.page);

      // static controls
      var back = this.add.image(46, 46, 'GJ_GameSheet03', 'GJ_backBtn_001.png').setDepth(20).setAngle(-90);
      UI.hit(back, 8);
      UI.bounce(this, back, 1.25, function () {
        UI.go(self, 'MainMenuScene');
      }, function () {
        return !self._popup && !self._leaving;
      });

      if (UI.canFullscreen(this)) {
        var fs = this.add.image(w - 38, 38, 'GJ_WebSheet', this.scale.isFullscreen ? 'toggleFullscreenOff_001.png' : 'toggleFullscreenOn_001.png').setDepth(20).setAlpha(0.9);
        UI.hit(fs, 10);
        UI.bounce(this, fs, 0.75, function () {
          UI.toggleFullscreen(self);
        }, function () {
          return !self._popup;
        });
      }

      var gear = this.add.image(62, 470, 'GJ_GameSheet03', 'GJ_optionsBtn_001.png').setDepth(20);
      UI.hit(gear, 8);
      UI.bounce(this, gear, 1.25, function () {
        UI.openSettings(self);
      }, function () {
        return !self._popup;
      });
      var info = this.add.image(62, 540, 'GJ_GameSheet03', 'GJ_infoBtn_001.png').setDepth(20);
      UI.hit(info, 8);
      UI.bounce(this, info, 1.25, function () {
        UI.openInfo(self);
      }, function () {
        return !self._popup;
      });

      var enabled = function () {
        return !self._popup && !self._leaving && !self._loadingLevel;
      };
      var left = this.add.image(44, 300, 'GJ_GameSheet03', 'GJ_arrow_03_001.png').setDepth(20).setAngle(-90);
      UI.hit(left, 16);
      UI.bounce(this, left, 1.7, function () {
        self.change(-1);
      }, enabled);
      var right = this.add.image(w - 44, 300, 'GJ_GameSheet03', 'GJ_arrow_03_001.png').setDepth(20).setAngle(90);
      UI.hit(right, 16);
      UI.bounce(this, right, 1.7, function () {
        self.change(1);
      }, enabled);

      // keyboard
      var kb = this.input.keyboard;
      var go = function () {
        if (enabled()) self.play();
      };
      kb.on('keydown-LEFT', function () {
        if (enabled()) self.change(-1);
      });
      kb.on('keydown-A', function () {
        if (enabled()) self.change(-1);
      });
      kb.on('keydown-RIGHT', function () {
        if (enabled()) self.change(1);
      });
      kb.on('keydown-D', function () {
        if (enabled()) self.change(1);
      });
      kb.on('keydown-ENTER', go);
      kb.on('keydown-SPACE', go);
      kb.on('keydown-UP', go);
      var esc = function () {
        if (self._popup) UI.closePopup(self);
        else if (!self._loadingLevel) UI.go(self, 'MainMenuScene');
      };
      kb.on('keydown-ESC', esc);
      kb.on('keydown-BACKSPACE', esc);

      // swipe
      var sx = 0;
      var sy = 0;
      this.input.on('pointerdown', function (p) {
        sx = p.x;
        sy = p.y;
      });
      this.input.on('pointerup', function (p) {
        if (!enabled()) return;
        var dx = p.x - sx;
        if (Math.abs(dx) > 90 && Math.abs(p.y - sy) < 70 && sx > 100 && sx < W() - 100) self.change(dx < 0 ? 1 : -1);
      });
    }

    change(delta) {
      if (this._busy) return;
      this._busy = true;
      var self = this;
      var old = this.page;
      this.index = (this.index + delta + LEVELS.length) % LEVELS.length;
      UI.sfx(this, 'quitSound_01', 0.25);
      this.tweens.add({
        targets: old,
        x: -delta * 140,
        alpha: 0,
        duration: 110,
        ease: 'Quad.In',
        onComplete: function () {
          old.destroy();
          self.page = self.buildPage();
          self.pageLayer.add(self.page);
          self.page.x = delta * 140;
          self.page.alpha = 0;
          self.tweens.add({
            targets: self.page,
            x: 0,
            alpha: 1,
            duration: 170,
            ease: 'Quad.Out',
            onComplete: function () {
              self._busy = false;
            }
          });
        }
      });
    }

    play() {
      var lvl = LEVELS[this.index];
      UI.sfx(this, 'playSound_01');
      UI.startLevel(this, lvl.id);
    }

    buildPage() {
      var self = this;
      var w = W();
      var cx = w / 2;
      var lvl = LEVELS[this.index];
      var sv = Save.level(lvl.id);
      var d = DIFF[lvl.diff];
      var page = this.add.container(0, 0);
      var enabled = function () {
        return !self._popup && !self._leaving && !self._loadingLevel;
      };

      // title
      page.add(UI.label(this, cx, 44, lvl.name, 52, 'bigFont', Math.min(640, w - 330)));
      page.add(UI.label(this, cx, 96, 'By RobTop', 34, 'goldFont').setScale(0.9));
      page.add(UI.label(this, cx, 130, (this.index + 1) + ' / ' + LEVELS.length, 22, 'bigFont').setScale(0.75).setAlpha(0.75));

      // play button
      var play = this.add.image(cx, 252, 'GJ_WebSheet', 'GJ_playBtn2_001.png');
      UI.hit(play, 6);
      UI.bounce(this, play, 1.2, function () {
        self.play();
      }, enabled);
      page.add(play);

      // difficulty + stars (left of play button)
      var dx = cx - (w < 1000 ? 190 : 215);
      var face = this.add.image(dx, 222, 'GJ_GameSheet03', d.frame).setScale(2.1);
      page.add(face);
      page.add(this.add.image(dx + 20, 292, 'GJ_GameSheet03', 'GJ_bigStar_001.png').setScale(0.7));
      page.add(UI.label(this, dx - 12, 292, lvl.stars, 26, 'bigFont').setScale(0.9));

      // stats (right of play button)
      var rows = [
        { icon: 'GJ_timeIcon_001.png', text: 'Long  ' + fmtTime(lvl.duration) },
        { icon: 'GJ_starsIcon_001.png', text: lvl.stars + (lvl.stars === 1 ? ' star' : ' stars') },
        { icon: 'GJ_restartCheckBtn_001.png', text: sv.attempts + (sv.attempts === 1 ? ' attempt' : ' attempts') },
        { icon: sv.completed ? 'GJ_bigStar_001.png' : 'GJ_bigStar_noShadow_001.png', text: sv.completed ? 'Completed' : 'Incomplete' }
      ];
      var narrow = w < 1000;
      var rx = cx + (narrow ? 125 : 170);
      var ry = 178;
      rows.forEach(function (row, i) {
        var y = ry + i * 46;
        var ic = self.add.image(rx, y, 'GJ_GameSheet03', row.icon);
        var s = 34 / Math.max(ic.width, ic.height);
        ic.setScale(Math.min(1.5, s * 1.1));
        if (row.icon === 'GJ_bigStar_noShadow_001.png') ic.setTint(0x6c7a90);
        page.add(ic);
        page.add(UI.label(self, rx + 34, y, row.text, 26, 'bigFont').setOrigin(0, 0.5).setScale(0.92));
      });

      // progress bar
      page.add(UI.label(this, cx, 358, 'Normal Mode', 26, 'bigFont').setScale(0.9));
      var barY = 396;
      var bs = 0.78;
      var frame = this.textures.getFrame('GJ_WebSheet', 'GJ_progressBar_001.png');
      var bw = frame.width;
      var bh = frame.height;
      page.add(this.add.image(cx, barY, 'GJ_WebSheet', 'GJ_progressBar_001.png').setTint(0x000000).setAlpha(0.5).setScale(bs, bs * 0.9));
      var fillW = Math.floor(bw * (sv.best / 100));
      if (fillW > 0) {
        var fill = this.add.image(cx - (bw * bs) / 2, barY, 'GJ_WebSheet', 'GJ_progressBar_001.png').setOrigin(0, 0.5).setTint(0x00ff00).setScale(bs * 0.992, bs * 0.78);
        fill.setCrop(0, 0, fillW, bh);
        page.add(fill);
      }
      page.add(UI.label(this, cx, barY, sv.best + '%', 24, 'bigFont').setScale(0.8));

      // song panel
      var pw = Math.min(640, w - 320);
      var py = 575;
      page.add(UI.panel(this, cx, py + 3, pw + 10, 190, 'square04_001', 0x000000, 0.4));
      page.add(UI.panel(this, cx, py, pw, 186, 'square04_001', 0x9a5b34, 1));
      page.add(UI.label(this, cx - pw / 2 + 28, py - 62, lvl.name, 42, 'bigFont', pw - 120).setOrigin(0, 0.5));
      var by = UI.label(this, cx - pw / 2 + 28, py - 18, 'By: ' + lvl.artist, 34, 'goldFont', pw - 120).setOrigin(0, 0.5);
      page.add(by);
      page.add(this.add.image(cx + pw / 2 - 44, py - 40, 'GJ_WebSheet', 'gj_songIcon_001.png').setScale(1.6).setAlpha(0.85));
      page.add(UI.label(this, cx - pw / 2 + 28, py + 24, 'Song length ' + fmtTime(lvl.duration), 20, 'bigFont').setOrigin(0, 0.5).setScale(0.8).setAlpha(0.85));
      return page;
    }

    update(t, dt) {
      if (this.pat) {
        this.pat.tilePositionX += dt * 0.012;
        this.pat.tilePositionY += dt * 0.006;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* In-game pause menu (called from GameScene._buildPauseOverlay)       */
  /* ------------------------------------------------------------------ */
  UI.buildPause = function (game) {
    var w = W();
    var cx = w / 2;
    var id = game.game.registry.get('selectedLevelId') || 1;
    var lvl = levelById(id);
    var st = Save.settings();
    var root = game.add.container(0, 0).setScrollFactor(0).setDepth(100);
    game._pauseContainer = root;

    root.add(game.add.rectangle(cx, H / 2, w, H, 0x000000, 0.5).setInteractive());
    root.add(UI.panel(game, cx, H / 2, 760, 596, 'square04_001', 0x000000, 0.72));
    root.add(UI.label(game, cx, 76, lvl.name, 46, 'bigFont', 640));

    // progress
    var best = Math.max(game._bestPercent || 0, 0);
    root.add(UI.label(game, cx, 128, 'Normal Mode', 26, 'bigFont').setScale(0.9));
    var frame = game.textures.getFrame('GJ_WebSheet', 'GJ_progressBar_001.png');
    var bw = frame.width;
    var bh = frame.height;
    var barY = 168;
    var bs = 0.85;
    root.add(game.add.image(cx, barY, 'GJ_WebSheet', 'GJ_progressBar_001.png').setTint(0x2c3550).setAlpha(0.95).setScale(bs, bs * 0.9));
    var fillW = Math.floor(bw * (best / 100));
    if (fillW > 0) {
      var fill = game.add.image(cx - (bw * bs) / 2, barY, 'GJ_WebSheet', 'GJ_progressBar_001.png').setOrigin(0, 0.5).setTint(0x00ff00).setScale(bs * 0.992, bs * 0.78);
      fill.setCrop(0, 0, fillW, bh);
      root.add(fill);
    }
    root.add(UI.label(game, cx, barY, best + '%', 24, 'bigFont').setScale(0.8));

    // buttons
    var act = function (fn) {
      return function () {
        fn();
      };
    };
    var by = 270;
    var restart = game.add.image(cx - 190, by, 'GJ_WebSheet', 'GJ_replayBtn_001.png');
    var resume = game.add.image(cx, by, 'GJ_WebSheet', 'GJ_playBtn2_001.png');
    var menu = game.add.image(cx + 190, by, 'GJ_WebSheet', 'GJ_menuBtn_001.png');
    [restart, resume, menu].forEach(function (b) {
      UI.hit(b, 6);
      root.add(b);
    });
    UI.bounce(game, restart, 1, act(function () {
      game._resumeGame();
      game._restartLevel();
    }));
    UI.bounce(game, resume, 1.1, act(function () {
      game._resumeGame();
    }));
    UI.bounce(game, menu, 1, act(function () {
      game._audio.playEffect('quitSound_01');
      game._audio.stopMusic();
      game._resumeGame();
      UI.leaveToMenu(game);
    }));
    root.add(UI.label(game, cx - 190, by + 82, 'Restart', 20, 'bigFont').setScale(0.8).setAlpha(0.85));
    root.add(UI.label(game, cx, by + 94, 'Resume', 20, 'bigFont').setScale(0.8).setAlpha(0.85));
    root.add(UI.label(game, cx + 190, by + 82, 'Menu', 20, 'bigFont').setScale(0.8).setAlpha(0.85));

    // volume
    root.add(
      UI.slider(game, cx - 20, 436, game._audio.getUserMusicVolume(), function (v) {
        game._audio.setUserMusicVolume(v);
      }, { icon: 'gj_songIcon_001.png' })
    );
    root.add(
      UI.slider(game, cx - 20, 488, game._sfxVolume, function (v) {
        game._sfxVolume = v;
        game.game.registry.set('userSfxVol', v);
        Save.setSetting('sfx', v);
      }, {
        icon: 'GJ_sfxIcon_001.png',
        onRelease: function () {
          game._audio.playEffect('playSound_01', { volume: 0.7 });
        }
      })
    );

    // toggles
    var canFsP = UI.canFullscreen(game);
    root.add(
      UI.toggle(game, canFsP ? cx - 270 : cx - 110, 548, 'Show FPS', st.fps, function (v) {
        Save.setSetting('fps', v);
        if (game._fpsText) game._fpsText.setVisible(v);
      })
    );
    if (canFsP) {
      root.add(
        UI.toggle(game, cx + 40, 548, 'Fullscreen', game.scale.isFullscreen, function () {
          game._toggleFullscreen();
        })
      );
    }
  };

  // from GameScene back to the level list (fade + scene switch)
  UI.leaveToMenu = function (game) {
    if (game._leaving) return;
    game._leaving = true;
    game.cameras.main.fadeOut(220, 0, 0, 0);
    game.cameras.main.once('camerafadeoutcomplete', function () {
      game.scene.start('LevelSelectScene');
    });
  };

  /* ------------------------------------------------------------------ */
  window.addEventListener('pagehide', function () {
    Save.flush();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) Save.flush();
  });

  window.GD_UI = {
    UI: UI,
    Save: Save,
    LEVELS: LEVELS,
    levelById: levelById,
    scenes: [MainMenuScene, LevelSelectScene]
  };
})();
