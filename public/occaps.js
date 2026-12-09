// Fähigkeiten-Modul (7.6): sagt allen Funktionen, was dieser Browser in dieser Verbindung kann (HTTP oder HTTPS)
// und bietet Ersatzwege, damit in HTTP so viel wie möglich funktioniert. Regel: gesicherte Schnittstellen
// (navigator.mediaDevices, serviceWorker, clipboard, wakeLock, ...) nie direkt benutzen, sondern hier nachfragen.
(function (g) {
  'use strict';
  const secure = !!g.isSecureContext, nav = g.navigator;
  const caps = {
    secure,
    webrtc: !!g.RTCPeerConnection,
    mic: secure && !!(nav.mediaDevices && nav.mediaDevices.getUserMedia),
    camera: secure && !!(nav.mediaDevices && nav.mediaDevices.getUserMedia),
    screen: secure && !!(nav.mediaDevices && nav.mediaDevices.getDisplayMedia),
    recorder: !!g.MediaRecorder,
    push: secure && 'serviceWorker' in nav && 'PushManager' in g && 'Notification' in g,
    sw: secure && 'serviceWorker' in nav,
    clipboard: secure && !!(nav.clipboard && nav.clipboard.writeText),
    wakeLock: secure && 'wakeLock' in nav,
    share: secure && !!nav.share,
    gamepad: secure && !!nav.getGamepads,
    sensors: secure && 'DeviceOrientationEvent' in g,
    subtle: secure && !!(g.crypto && g.crypto.subtle),
  };
  const ROWS = [
    ['mic', 'Mikrofon (Sprechen im Anruf)', 'Ersatz: Zuhören im Anruf ohne zu senden.'],
    ['camera', 'Kamera (Video, Live-Foto)', 'Ersatz: Foto oder Video über die Kamera-App des Geräts aufnehmen und senden.'],
    ['push', 'Mitteilungen im Hintergrund', 'Ersatz bei geöffnetem Chat: Zähler im Tab-Titel, Ton, Vibration.'],
    ['clipboard', 'Zwischenablage (Kopieren-Knopf)', 'Ersatz: Kopieren per Markierung, funktioniert überall.'],
    ['wakeLock', 'Bildschirm wach halten', 'Ersatz: unsichtbares Video (nicht auf jedem Gerät sicher).'],
    ['screen', 'Bildschirm teilen', 'Auf dem iPad ohnehin nicht verfügbar. Ersatz: Folien und Komuboard über „Ansicht folgen“.'],
    ['gamepad', 'Gamepad und Neigungssteuerung', 'Ersatz: Touch-Tasten und Tastatur.'],
  ];
  const TXT = {
    mic: ['Mikrofon', 'Das Mikrofon darf der Browser nur über eine gesicherte Verbindung (HTTPS) freigeben.', 'Du kannst im Anruf trotzdem zuhören und zuschauen.'],
    camera: ['Kamera', 'Die Live-Kamera darf der Browser nur über eine gesicherte Verbindung (HTTPS) freigeben.', 'Fotos und Videos kannst du über die Kamera-App des Geräts aufnehmen und senden.'],
    push: ['Mitteilungen im Hintergrund', 'Push-Mitteilungen gibt es nur über HTTPS (auf dem iPad zusätzlich nur bei installierter App).', 'Solange der Chat geöffnet ist, bekommst du Zähler im Tab-Titel, Ton und Vibration.'],
    screen: ['Bildschirm teilen', 'Bildschirmfreigabe ist nur über HTTPS möglich und auf dem iPad nicht verfügbar.', 'Teile stattdessen Folien oder ein Komuboard und nutze „Ansicht folgen“.'],
    gamepad: ['Gamepad', 'Controller und Neigungssteuerung brauchen eine gesicherte Verbindung.', 'Touch-Tasten und Tastatur funktionieren weiter.'],
    wakeLock: ['Bildschirm wach halten', 'Die Schnittstelle dafür gibt es nur über HTTPS.', 'Es wird ein Ersatz mit einem unsichtbaren Video versucht.'],
    clipboard: ['Zwischenablage', 'Die Schnittstelle dafür gibt es nur über HTTPS.', 'Es wird ein Ersatz verwendet, das Kopieren klappt trotzdem.'],
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const host = g.location.hostname, port = g.location.port;
  const urls = { plain: 'http://' + host + (port ? ':' + port : ''), https: 'https://' + host + (port ? ':' + port : '') };

  // --- Zwischenablage mit Ersatz ---
  async function copy(text) {
    text = String(text);
    if (caps.clipboard) { try { await nav.clipboard.writeText(text); return true; } catch {} }
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.append(t); t.focus(); t.select(); t.setSelectionRange(0, text.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch {} t.remove(); return ok;
  }

  // --- Bildschirm wach halten (echte Schnittstelle oder unsichtbares Video) ---
  const awake = { lock: null, video: null, on: false };
  async function keepAwake(on) {
    awake.on = !!on;
    if (!on) { try { awake.lock && awake.lock.release(); } catch {} awake.lock = null; if (awake.video) { awake.video.pause(); awake.video.remove(); awake.video = null; } return; }
    if (caps.wakeLock) { try { awake.lock = await nav.wakeLock.request('screen'); return 'api'; } catch {} }
    if (!awake.video) {
      const v = document.createElement('video'); v.setAttribute('playsinline', ''); v.muted = true; v.loop = true; v.setAttribute('aria-hidden', 'true');
      v.style.cssText = 'position:fixed;width:1px;height:1px;opacity:.01;pointer-events:none;left:0;bottom:0'; v.src = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMzbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAl10cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAAAAABAAAAAAHVbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAQABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABgG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAUBzdGJsAAAAwHN0c2QAAAAAAAAAAQAAALBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANmF2Y0MBZAAK/+EAGWdkAAqscgRewEQAAAMABAAAAwAQPEiWEYABAAZo6EOyyLD9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAFvAAABbwAAAAGHN0dHMAAAAAAAAAAQAAAAIAACAAAAAAFHN0c3MAAAAAAAAAAQAAAAEAAAAcc3RzYwAAAAAAAAABAAAAAQAAAAIAAAABAAAAHHN0c3oAAAAAAAAAAAAAAAIAAALSAAAADAAAABRzdGNvAAAAAAAAAAEAAANjAAAAYnVkdGEAAABabWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAtaWxzdAAAACWpdG9vAAAAHWRhdGEAAAABAAAAAExhdmY2MC4xNi4xMDAAAAAIZnJlZQAAAuZtZGF0AAACvAYF//+43EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE2NCByMzEwOCAzMWUxOWY5IC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlsZWZ0IDIwMDMtMjAyMyAtIGh0dHA6Ly93d3cudmlkZW9sYW4ub3JnL3gyNjQuaHRtbCAtIG9wdGlvbnM6IGNhYmFjPTEgcmVmPTE2IGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMzMgbWU9dW1oIHN1Ym1lPTEwIHBzeT0xIHBzeV9yZD0xLjAwOjAuMDAgbWl4ZWRfcmVmPTEgbWVfcmFuZ2U9MjQgY2hyb21hX21lPTEgdHJlbGxpcz0yIDh4OGRjdD0xIGNxbT0wIGRlYWR6b25lPTIxLDExIGZhc3RfcHNraXA9MSBjaHJvbWFfcXBfb2Zmc2V0PS0yIHRocmVhZHM9MSBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgc3RpdGNoYWJsZT0xIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz04IGJfcHlyYW1pZD0yIGJfYWRhcHQ9MiBiX2JpYXM9MCBkaXJlY3Q9MyB3ZWlnaHRiPTEgb3Blbl9nb3A9MCB3ZWlnaHRwPTIga2V5aW50PTI1MCBrZXlpbnRfbWluPTIgc2NlbmVjdXQ9NDAgaW50cmFfcmVmcmVzaD0wIHJjX2xvb2thaGVhZD02MCByYz1jcmYgbWJ0cmVlPTEgY3JmPTQwLjAgcWNvbXA9MC42MCBxcG1pbj0wIHFwbWF4PTY5IHFwc3RlcD00IGlwX3JhdGlvPTEuNDAgYXE9MToxLjAwAIAAAAAOZYiBAA3//u3P4FMtpDEAAAAIQZoILYifhoA=';
      document.body.append(v); awake.video = v;
    }
    try { await awake.video.play(); return 'video'; } catch { return null; }
  }
  document.addEventListener('visibilitychange', () => { if (awake.on && document.visibilityState === 'visible' && !awake.lock && caps.wakeLock) keepAwake(true); });

  // --- Aufnahme über die Kamera-/Recorder-App des Geräts (ohne Live-Zugriff, geht auch in HTTP) ---
  function capture(kind) {            // kind: 'image' | 'video' | 'audio'
    return new Promise(resolve => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = kind + '/*'; if (kind !== 'audio' || true) i.setAttribute('capture', kind === 'image' ? 'environment' : kind === 'video' ? 'environment' : 'user');
      i.style.display = 'none'; document.body.append(i);
      let done = false; const fin = f => { if (done) return; done = true; i.remove(); resolve(f || null); };
      i.onchange = () => fin(i.files && i.files[0]); i.addEventListener('cancel', () => fin(null));
      i.click();
    });
  }

  // --- Hinweis-Fenster ---
  function explain(key) {
    const t = TXT[key] || [key, 'Dafür braucht der Browser eine gesicherte Verbindung (HTTPS).', ''];
    if (caps.secure) { toast('Dein Browser unterstützt „' + t[0] + '“ hier nicht.'); return; }
    const flag = urls.plain;
    openModal(t[0] + ' braucht HTTPS', `<p>${esc(t[1])}</p><p>${esc(t[2])}</p>
      <h3 class="mini-h">Gesicherte Adresse nutzen</h3>
      <p>Öffne den Chat über <b>${esc(urls.https)}</b>. Beim ersten Mal muss das Zertifikat einmalig eingerichtet werden.</p>
      <p><a class="primary full btn-link" href="${esc(urls.https)}">Gesicherte Adresse öffnen</a></p>
      <p><a class="secondary full btn-link" href="/zertifikat">Anleitung: Zertifikat einrichten (iPad, Android)</a></p>
      <details><summary>Android-Chrome: ohne Zertifikat freigeben</summary>
        <ol class="tiny"><li>In Chrome <b>chrome://flags/#unsafely-treat-insecure-origin-as-secure</b> öffnen.</li><li>Das Feld ausfüllen mit: <code>${esc(flag)}</code> <button type="button" class="secondary" id="oc-copy-flag">Kopieren</button></li><li>Oben „Enabled“ wählen, unten „Relaunch“ tippen.</li></ol>
        <p class="tiny muted">Gilt nur für dieses Gerät und diese Adresse. Auf dem iPad gibt es diese Einstellung nicht.</p></details>`);
    const b = document.getElementById('oc-copy-flag'); if (b) b.onclick = async () => toast((await copy(flag)) ? 'Adresse kopiert.' : 'Kopieren nicht möglich – bitte markieren und kopieren.');
  }
  function statusDialog() {
    const rows = ROWS.map(r => { const ok = !!caps[r[0]]; return `<div class="row" style="padding:7px 0;border-bottom:1px solid #0002"><span style="min-width:22px;font-weight:800;color:${ok ? '#23a559' : '#f0b232'}">${ok ? '✓' : '!'}</span><div class="grow"><b>${esc(r[1])}</b>${ok ? '' : '<br><span class="tiny muted">' + esc(r[2]) + '</span>'}</div></div>`; }).join('');
    let qr = ''; try { if (g.QR && !secure) qr = '<div style="width:150px;margin:6px auto">' + g.QR.svg(urls.https, { size: 150 }) + '</div>'; } catch {}
    openModal('Verbindung und Funktionen', `<p><b>${secure ? 'Gesicherte Verbindung (HTTPS)' : 'Einfache Verbindung (HTTP)'}</b><br><span class="tiny muted">${secure ? 'Alle Funktionen stehen zur Verfügung.' : 'Einige Funktionen sind eingeschränkt. Unten stehen die Ersatzwege.'}</span></p>${rows}
      <h3 class="mini-h">Als App installieren</h3><p class="tiny">${(nav.standalone || (g.matchMedia && g.matchMedia('(display-mode: standalone)').matches)) ? 'Der Chat läuft schon als installierte App.' : 'iPad und iPhone: In Safari auf das Teilen-Symbol tippen und „Zum Home-Bildschirm“ wählen. Android: Im Chrome-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen. Danach startet der Chat im Vollbild.'}</p>
      ${secure ? '' : `<h3 class="mini-h">Zur gesicherten Adresse wechseln</h3><p class="tiny">${esc(urls.https)}</p>${qr}<p><a class="primary full btn-link" href="${esc(urls.https)}">Gesicherte Adresse öffnen</a></p><p><a class="secondary full btn-link" href="/zertifikat">Zertifikat einrichten</a></p>`}`);
  }

  // --- Ton und Vibration statt Hintergrund-Mitteilungen (nur wenn kein Push möglich) ---
  const pref = { get alerts() { try { return localStorage.getItem('oc.alerts') !== '0'; } catch { return true; } }, set alerts(v) { try { localStorage.setItem('oc.alerts', v ? '1' : '0'); } catch {} } };
  let actx = null; const unlock = () => { try { actx = actx || new (g.AudioContext || g.webkitAudioContext)(); actx.state === 'suspended' && actx.resume(); } catch {} };
  ['pointerdown', 'keydown', 'touchstart'].forEach(e => document.addEventListener(e, unlock, { once: false, passive: true }));
  function ding() { try { unlock(); if (!actx) return; const t = actx.currentTime, o = actx.createOscillator(), gn = actx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1175, t + 0.09); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.18, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + 0.3); } catch {} }
  function alertMessage(m) {
    if (caps.push || !pref.alerts) return;
    const inactive = document.hidden || (typeof activeRoom !== 'undefined' && m && m.roomId !== activeRoom);
    if (!inactive) return; ding(); try { nav.vibrate && nav.vibrate([60, 40, 60]); } catch {}
  }
  function toggleAlerts() { pref.alerts = !pref.alerts; toast(pref.alerts ? 'Ton und Vibration bei neuen Nachrichten: an (solange der Chat geöffnet ist).' : 'Ton und Vibration bei neuen Nachrichten: aus.'); if (pref.alerts) ding(); }

  g.OCCAPS = { caps, urls, copy, keepAwake, capture, explain, statusDialog, alertMessage, toggleAlerts, ding, get alertsOn() { return pref.alerts; } };

  // --- Anzeige: Hinweis-Knopf bei einfacher Verbindung, Eintrag in den Einstellungen ---
  function ui() {
    if (!secure && !document.getElementById('conn-btn')) {
      const a = document.getElementById('tools-open'); if (a) {
        const b = document.createElement('button'); b.id = 'conn-btn'; b.type = 'button'; b.className = 'icon-btn'; b.title = 'Einfache Verbindung (HTTP): Einschränkungen anzeigen'; b.setAttribute('aria-label', b.title);
        b.innerHTML = '<span style="font:800 11px/1 system-ui;color:#f0b232;border:1.5px solid #f0b232;border-radius:5px;padding:3px 4px">HTTP</span>'; b.onclick = statusDialog; a.parentNode.insertBefore(b, a);
      }
    }
    const p = document.getElementById('prefs-btn'); if (p && !p.__occaps) {
      p.__occaps = 1; const prev = p.onclick;
      p.onclick = function () { prev && prev.apply(this, arguments); const body = document.getElementById('modal-body'); if (body && !body.querySelector('#oc-conn')) body.insertAdjacentHTML('beforeend', '<h3 class="mini-h">Verbindung</h3><button type="button" class="secondary full" id="oc-conn">' + (secure ? 'Gesichert (HTTPS) – Funktionen ansehen' : 'Einfach (HTTP) – Einschränkungen und Lösungen') + '</button>'); const c = document.getElementById('oc-conn'); if (c) c.onclick = statusDialog; };
    }
  }
  const tick = setInterval(() => { ui(); if (document.getElementById('prefs-btn') && (secure || document.getElementById('conn-btn'))) clearInterval(tick); }, 400); setTimeout(() => clearInterval(tick), 15000);
})(window);
