'use strict';
// Sprachnachrichten: aufnehmen (MediaRecorder), als Datei in den aktuellen Kanal senden; Wiedergabe über den Audio-Player im Verlauf.
(function () {
  const MIC = '<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>';
  const MAX_MS = 5 * 60 * 1000;
  let rec = null, chunks = [], stream = null, t0 = 0, timer = null, cancelled = false, actx = null, an = null, room = null, mime = '';
  const pickMime = () => (window.MediaRecorder ? ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)) : '') || '';
  const extOf = m => /mp4/.test(m) ? 'm4a' : /ogg/.test(m) ? 'ogg' : 'webm';
  const fmt = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  function ensureButton() {
    if (document.getElementById('voice-btn')) return;
    const anchor = document.getElementById('emoji-btn'); if (!anchor) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'voice-btn'; b.className = 'attach-btn'; b.title = 'Sprachnachricht aufnehmen'; b.innerHTML = MIC;
    b.onclick = () => rec ? finish(true) : start();
    anchor.parentNode.insertBefore(b, anchor);
  }
  function bar(on) {
    let el = document.getElementById('voice-bar');
    if (!on) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div'); el.id = 'voice-bar';
    el.innerHTML = '<span class="rec-dot"></span><span class="rec-t">0:00</span><span class="rec-lvl"><i></i></span><button type="button" class="secondary" id="voice-cancel">Abbrechen</button><button type="button" class="primary" id="voice-send">Senden</button>';
    const form = document.getElementById('composer'); form.parentNode.insertBefore(el, form);
    el.querySelector('#voice-cancel').onclick = () => finish(false);
    el.querySelector('#voice-send').onclick = () => finish(true);
  }
  async function start() {
    if (typeof activeRoom === 'undefined' || !activeRoom) { toast('Bitte zuerst einen Kanal öffnen.'); return; }
    if (!OCCAPS.caps.mic || !window.MediaRecorder) {      // Ersatz ohne HTTPS: Aufnahme-App des Geräts, Ergebnis wird als Datei gesendet
      const r = activeRoom; toast('Einfache Verbindung (HTTP): Die Aufnahme-App deines Geräts wird geöffnet.', 3500);
      const f = await OCCAPS.capture('audio'); if (!f) return;
      try { await window.OCAPP.uploadFile(f, f.name || 'Sprachaufnahme', r); toast('Aufnahme gesendet.'); } catch (e) { toast(e.message || 'Senden fehlgeschlagen.'); }
      return;
    }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { toast('Mikrofon nicht erlaubt oder nicht verfügbar.'); return; }
    mime = pickMime(); room = activeRoom; chunks = []; cancelled = false;
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); } catch { rec = new MediaRecorder(stream); }
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = onStop;
    rec.start(1000); t0 = Date.now(); bar(true);
    document.getElementById('voice-btn').classList.add('rec');
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)(); an = actx.createAnalyser(); an.fftSize = 256;
      actx.createMediaStreamSource(stream).connect(an);
    } catch { an = null; }
    timer = setInterval(() => {
      const el = document.getElementById('voice-bar'); if (!el) return;
      const ms = Date.now() - t0; el.querySelector('.rec-t').textContent = fmt(ms);
      if (an) { const b = new Uint8Array(an.fftSize); an.getByteTimeDomainData(b); let s = 0; for (const v of b) { const x = (v - 128) / 128; s += x * x; } el.querySelector('.rec-lvl i').style.width = Math.min(100, Math.sqrt(s / b.length) * 260) + '%'; }
      if (ms >= MAX_MS) finish(true);
    }, 120);
  }
  function cleanup() {
    clearInterval(timer); timer = null; bar(false);
    try { stream && stream.getTracks().forEach(t => t.stop()); } catch {}
    try { actx && actx.close(); } catch {} actx = an = stream = null;
    const b = document.getElementById('voice-btn'); if (b) b.classList.remove('rec');
  }
  function finish(send) { if (!rec) return; cancelled = !send; const r = rec; rec = null; try { r.stop(); } catch { onStop(); } }
  async function onStop() {
    const dur = Date.now() - t0, type = (chunks[0] && chunks[0].type) || mime || 'audio/webm';
    const blob = new Blob(chunks, { type }); cleanup();
    if (cancelled || dur < 700 || !blob.size) { if (!cancelled) toast('Zu kurz – nichts gesendet.'); return; }
    if (blob.size > 25 * 1024 * 1024) { toast('Aufnahme ist zu groß (max. 25 MB).'); return; }
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const name = `Sprachnachricht-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${extOf(type)}`;
    toast('Sende Sprachnachricht …');
    try {
      const r = await fetch(`/api/upload?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
      const j = await r.json(); if (!r.ok) throw Error(j.error || 'Upload fehlgeschlagen.');
      if (typeof files !== 'undefined' && !files.some(x => x.id === j.file.id)) files.push(j.file);
      toast('Sprachnachricht gesendet.');
    } catch (e) { toast(e.message); }
  }
  // MediaRecorder-Dateien melden anfangs „unendliche“ Dauer – so bekommt der Player die echte Länge
  document.addEventListener('loadedmetadata', e => {
    const a = e.target; if (!a.matches || !a.matches('.voice-msg audio') || a.duration !== Infinity) return;
    a.currentTime = 1e7; a.addEventListener('timeupdate', function f() { a.removeEventListener('timeupdate', f); a.currentTime = 0; });
  }, true);
  setInterval(ensureButton, 1500); ensureButton();
  window.addEventListener('pagehide', () => { if (rec) { cancelled = true; try { rec.stop(); } catch {} } });
})();
