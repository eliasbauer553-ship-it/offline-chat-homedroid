'use strict';
// Erweiterungen 6.2: Sprach-/Videoanrufe (WebRTC, Signalisierung über den Chat-WebSocket) und Datensicherung.
// Nutzt die globalen Variablen von app.js (me, ws, users, rooms, activeRoom, $, toast, openModal, closeModal, esc).
(function () {
  const SVG = {
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
    micOff: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M2 2l20 20"/>',
    video: '<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m22 8-7 4 7 4z"/>',
    videoOff: '<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m22 8-7 4 7 4zM2 2l20 20"/>',
    screen: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>'
  };
  const ico = (n, s = 20) => `<svg class="ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SVG[n]}</svg>`;
  const userById = id => (typeof users !== 'undefined' ? users : []).find(u => u.id === id) || { id, displayName: 'Unbekannt', color: '#6478d0' };
  const roomName = id => { const r = (typeof rooms !== 'undefined' ? rooms : []).find(x => x.id === id); return r ? (r.dm ? 'Direktnachricht' : '#' + r.name) : 'Anruf'; };
  const wsSend = o => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); } catch {} };

  // ===================== Anrufe =====================
  const C = { roomId: null, mic: null, camTrack: null, screenTrack: null, micOn: true, peers: new Map(), active: new Map(), ctx: null, big: false, timer: null, stageLocked: false, ptt: false, micDevice: '', camDevice: '' };
  const canShare = !!OCCAPS.caps.screen;

  function secureHelp() {
    const https = 'https://' + location.hostname + (location.port ? ':' + location.port : '');
    openModal('Anrufe brauchen HTTPS', `<p>Safari erlaubt Kamera und Mikrofon nur über eine gesicherte Verbindung.</p><p>Öffne den Chat über <b>${esc(https)}</b>. Falls das Zertifikat noch nicht vertraut ist, folge einmalig der Anleitung unter <a href="/zertifikat" target="_blank" rel="noopener">/zertifikat</a>.</p><div class="modal-actions"><a class="primary" href="${esc(https)}">HTTPS-Adresse öffnen</a></div>`);
  }

  function ensureUi() {
    if ($('#call-btn')) return;
    const anchor = $('#tools-open'); if (!anchor) return;
    const b = document.createElement('button');
    b.id = 'call-btn'; b.className = 'icon-btn'; b.title = 'Sprach-/Videoanruf'; b.innerHTML = ico('phone');
    b.onclick = () => { if (C.roomId === activeRoom) { C.big = true; paintPanel(); } else if (C.roomId) toast('Du bist bereits in einem anderen Anruf.'); else joinCall(activeRoom); };
    anchor.parentNode.insertBefore(b, anchor);
    const pill = document.createElement('button');
    pill.id = 'call-pill'; pill.className = 'call-pill hidden'; pill.type = 'button';
    pill.onclick = () => { if (C.roomId === activeRoom) { C.big = true; paintPanel(); } else if (!C.roomId) joinCall(activeRoom); };
    const title = document.querySelector('.header-title'); if (title) title.parentNode.insertBefore(pill, title.nextSibling);
  }
  function updatePill() {
    ensureUi();
    const pill = $('#call-pill'), btn = $('#call-btn'); if (!pill || !btn) return;
    const list = C.active.get(activeRoom) || [];
    btn.classList.toggle('live', list.length > 0);
    if (!list.length) { pill.classList.add('hidden'); return; }
    pill.classList.remove('hidden');
    pill.innerHTML = `<span class="call-dot"></span>${list.length} im Anruf` + (C.roomId === activeRoom ? ' · geöffnet' : ' · Beitreten');
  }
  let lastRoom = null;
  setInterval(() => { if (activeRoom !== lastRoom) { lastRoom = activeRoom; updatePill(); } }, 400);

  async function getMic(userAsked) {
    if (C.mic) return C.mic;
    if (!OCCAPS.caps.mic) { if (userAsked) OCCAPS.explain('mic'); return null; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: C.micDevice ? { exact: C.micDevice } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      C.mic = s.getAudioTracks()[0]; C.mic.enabled = C.micOn; return C.mic;
    } catch (e) { toast('Mikrofon nicht verfügbar – du hörst nur zu.'); return null; }
  }
  const curVideo = () => C.screenTrack || C.camTrack || null;

  async function joinCall(roomId) {
    if (!roomId) return;
    if (!window.RTCPeerConnection) { toast('Dein Browser unterstützt keine Anrufe.'); return; }
    if (!OCCAPS.caps.mic) { toast('Einfache Verbindung (HTTP): Du hörst und siehst zu. Sprechen geht nur über die gesicherte Adresse – tippe oben auf „HTTP“.', 6000); }
    try { C.ctx = C.ctx || new (window.AudioContext || window.webkitAudioContext)(); C.ctx.resume && C.ctx.resume(); } catch {}
    C.micOn = !(window.stageJoinMuted && window.stageJoinMuted(roomId)) && !C.ptt; // Stage: Zuhörer starten stumm
    await getMic();
    C.roomId = roomId; C.big = window.innerWidth < 760 || true;
    wsSend({ type: 'call', op: 'join', roomId });
    OCCAPS.keepAwake(true);
    paintPanel(); updatePill();
  }

  function leaveCall(notify = true) {
    if (!C.roomId) return;
    if (notify) wsSend({ type: 'call', op: 'leave', roomId: C.roomId });
    for (const id of [...C.peers.keys()]) closePeer(id);
    [C.mic, C.camTrack, C.screenTrack].forEach(t => { try { t && t.stop(); } catch {} });
    C.mic = C.camTrack = C.screenTrack = null; C.micOn = true; C.roomId = null; C.stageLocked = false; OCCAPS.keepAwake(false);
    clearInterval(C.timer); C.timer = null;
    const p = $('#call-panel'); if (p) p.remove();
    updatePill();
  }

  function sig(to, data) { wsSend({ type: 'call', op: 'signal', roomId: C.roomId, to, data }); }
  function sendState(to) {
    const d = { state: { mic: C.micOn && !!C.mic, cam: !!curVideo() } };
    if (to) sig(to, d); else for (const id of C.peers.keys()) sig(id, d);
  }

  function makePeer(id) {
    let p = C.peers.get(id); if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: [] }); // reines LAN: keine STUN/TURN-Server nötig
    p = { id, pc, stream: new MediaStream(), queue: [], cam: false, mic: true, vSender: null, aSender: null, initiator: false, analyser: null };
    pc.ontrack = e => {
      if (!p.stream.getTracks().includes(e.track)) p.stream.addTrack(e.track);
      e.track.onmute = e.track.onunmute = () => paintTile(p);
      if (e.track.kind === 'audio') watchSpeaking(p);
      paintTile(p);
    };
    pc.onicecandidate = e => { if (e.candidate) sig(id, { candidate: e.candidate }); };
    pc.onconnectionstatechange = () => {
      paintTile(p);
      if (pc.connectionState === 'failed' && p.initiator) restartIce(p);
    };
    C.peers.set(id, p); paintPanel(); return p;
  }
  async function restartIce(p) {
    try { const o = await p.pc.createOffer({ iceRestart: true }); await p.pc.setLocalDescription(o); sig(p.id, { sdp: p.pc.localDescription }); } catch {}
  }
  function closePeer(id) {
    const p = C.peers.get(id); if (!p) return;
    try { p.pc.close(); } catch {} C.peers.delete(id);
    const t = document.querySelector(`.call-tile[data-id="${CSS.escape(id)}"]`); if (t) t.remove();
    layoutGrid();
  }
  async function offerTo(id) {
    const p = makePeer(id); p.initiator = true;
    const a = p.pc.addTransceiver('audio', { direction: 'sendrecv' });
    const v = p.pc.addTransceiver('video', { direction: 'sendrecv' });
    p.aSender = a.sender; p.vSender = v.sender;
    if (C.mic) await a.sender.replaceTrack(C.mic);
    if (curVideo()) await v.sender.replaceTrack(curVideo());
    const o = await p.pc.createOffer(); await p.pc.setLocalDescription(o);
    sig(id, { sdp: p.pc.localDescription }); sendState(id);
  }
  async function flushQueue(p) { for (const c of p.queue.splice(0)) { try { await p.pc.addIceCandidate(c); } catch {} } }
  async function onSignal(from, data) {
    if (!C.roomId) return;
    const p = makePeer(from);
    try {
      if (data.sdp) {
        if (data.sdp.type === 'offer') {
          await p.pc.setRemoteDescription(data.sdp);
          for (const t of p.pc.getTransceivers()) {
            t.direction = 'sendrecv';
            if (t.receiver.track && t.receiver.track.kind === 'audio') { p.aSender = t.sender; if (C.mic) await t.sender.replaceTrack(C.mic); }
            else { p.vSender = t.sender; if (curVideo()) await t.sender.replaceTrack(curVideo()); }
          }
          const a = await p.pc.createAnswer(); await p.pc.setLocalDescription(a);
          sig(from, { sdp: p.pc.localDescription }); sendState(from); await flushQueue(p);
        } else { await p.pc.setRemoteDescription(data.sdp); await flushQueue(p); }
      } else if (data.candidate) {
        if (p.pc.remoteDescription) { try { await p.pc.addIceCandidate(data.candidate); } catch {} } else p.queue.push(data.candidate);
      } else if (data.state) { p.mic = !!data.state.mic; p.cam = !!data.state.cam; paintTile(p); }
    } catch (e) { console.warn('Anruf-Signal:', e.message); }
  }

  // ----- Sprechererkennung -----
  function watchSpeaking(p) {
    if (!C.ctx || p.analyser) return;
    try {
      const src = C.ctx.createMediaStreamSource(new MediaStream(p.stream.getAudioTracks()));
      const an = C.ctx.createAnalyser(); an.fftSize = 512; src.connect(an); p.analyser = an;
    } catch {}
  }
  function level(an) { const b = new Uint8Array(an.fftSize); an.getByteTimeDomainData(b); let s = 0; for (const v of b) { const x = (v - 128) / 128; s += x * x; } return Math.sqrt(s / b.length); }
  function startMeter() {
    if (C.timer) return;
    let localAn = null;
    C.timer = setInterval(() => {
      if (!C.roomId) return;
      if (!localAn && C.mic && C.ctx) { try { const src = C.ctx.createMediaStreamSource(new MediaStream([C.mic])); localAn = C.ctx.createAnalyser(); localAn.fftSize = 512; src.connect(localAn); } catch {} }
      const me0 = document.querySelector('.call-tile[data-id="me"]');
      if (me0) me0.classList.toggle('speaking', !!(localAn && C.micOn && level(localAn) > 0.04));
      for (const p of C.peers.values()) {
        const t = document.querySelector(`.call-tile[data-id="${CSS.escape(p.id)}"]`);
        if (t) t.classList.toggle('speaking', !!(p.analyser && p.mic && level(p.analyser) > 0.04));
      }
    }, 140);
  }

  // ----- Steuerung -----
  function setSenders(track) { for (const p of C.peers.values()) if (p.vSender) p.vSender.replaceTrack(track).catch(() => {}); }
  async function toggleMic() {
    if (C.stageLocked && !C.micOn) { toast('Auf der Stage sprechen nur Sprecher. Hebe die Hand, um eingeladen zu werden.'); return; }
    if (!C.mic) { const t = await getMic(true); if (!t) return; for (const p of C.peers.values()) if (p.aSender) p.aSender.replaceTrack(t).catch(() => {}); }
    C.micOn = !C.micOn; C.mic.enabled = C.micOn; sendState(); paintPanel();
  }
  async function toggleCam() {
    if (C.camTrack) { C.camTrack.stop(); C.camTrack = null; setSenders(curVideo()); sendState(); paintPanel(); return; }
    if (!OCCAPS.caps.camera) { OCCAPS.explain('camera'); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: C.camDevice ? { exact: C.camDevice } : undefined, width: { ideal: 960 }, height: { ideal: 540 }, facingMode: C.camDevice ? undefined : 'user' } });
      C.camTrack = s.getVideoTracks()[0]; C.camTrack.onended = () => { C.camTrack = null; setSenders(curVideo()); sendState(); paintPanel(); };
      setSenders(curVideo()); sendState(); paintPanel();
    } catch { toast('Kamera nicht verfügbar oder nicht erlaubt.'); }
  }
  async function toggleScreen() {
    if (C.screenTrack) { C.screenTrack.stop(); C.screenTrack = null; setSenders(curVideo()); sendState(); paintPanel(); return; }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
      C.screenTrack = s.getVideoTracks()[0]; C.screenTrack.onended = () => { C.screenTrack = null; setSenders(curVideo()); sendState(); paintPanel(); };
      setSenders(curVideo()); sendState(); paintPanel();
    } catch { /* abgebrochen */ }
  }
  async function deviceSettings() {
    if (!navigator.mediaDevices?.enumerateDevices) return toast('Dieser Browser unterstützt keine Geräteauswahl.');
    try { await getMic(true); } catch {}
    const all = await navigator.mediaDevices.enumerateDevices(), opt = (kind, current, label) => all.filter(d => d.kind === kind).map(d => `<option value="${esc(d.deviceId)}" ${d.deviceId === current ? 'selected' : ''}>${esc(d.label || label)}</option>`).join('');
    openModal('Anrufgeräte', `<form><label>Mikrofon<select name="mic"><option value="">Systemstandard</option>${opt('audioinput', C.micDevice, 'Mikrofon')}</select></label><label>Kamera<select name="cam"><option value="">Systemstandard</option>${opt('videoinput', C.camDevice, 'Kamera')}</select></label><label class="check"><input name="ptt" type="checkbox" ${C.ptt ? 'checked' : ''}> Push-to-Talk (Leertaste gedrückt halten)</label><p class="tiny muted">Die Auswahl gilt für diesen Browser. Auf Touch-Geräten bleibt der Mikrofonknopf die Alternative.</p><div class="modal-actions"><button class="primary">Speichern</button></div></form>`, async e => { C.micDevice=e.target.mic.value; C.camDevice=e.target.cam.value; C.ptt=e.target.ptt.checked; localStorage.setItem('oc-call-devices', JSON.stringify({mic:C.micDevice,cam:C.camDevice,ptt:C.ptt})); if(C.mic){C.mic.stop();C.mic=null;await getMic(true);for(const p of C.peers.values())if(p.aSender)p.aSender.replaceTrack(C.mic)} if(C.ptt&&C.mic){C.micOn=false;C.mic.enabled=false;sendState();paintPanel();} });
  }
  try { Object.assign(C, JSON.parse(localStorage.getItem('oc-call-devices') || '{}')); } catch {}
  addEventListener('keydown', e => { if (!C.ptt || !C.roomId || e.code !== 'Space' || e.repeat || ['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)) return; e.preventDefault(); if(C.mic&&!C.stageLocked){C.micOn=true;C.mic.enabled=true;sendState();paintPanel();} });
  addEventListener('keyup', e => { if (!C.ptt || !C.roomId || e.code !== 'Space') return; if(C.mic){C.micOn=false;C.mic.enabled=false;sendState();paintPanel();} });

  // ----- Oberfläche -----
  function initials(n) { return String(n || '?').trim().slice(0, 2).toUpperCase(); }
  function tileHtml(id, name, color, isMe) {
    return `<div class="call-tile${isMe ? ' me' : ''}" data-id="${esc(id)}"><video autoplay playsinline ${isMe ? 'muted' : ''}></video><div class="call-av" style="background:${esc(color || '#6478d0')}">${esc(initials(name))}</div><div class="call-name"><span class="n">${esc(name)}</span><span class="mi"></span></div><div class="call-st"></div></div>`;
  }
  function paintPanel() {
    if (!C.roomId) return;
    let panel = $('#call-panel');
    if (!panel) {
      panel = document.createElement('div'); panel.id = 'call-panel'; document.body.appendChild(panel);
      panel.innerHTML = `<div class="call-head"><strong id="call-title"></strong><span class="call-sub" id="call-sub"></span><button type="button" class="icon-btn" id="call-size"></button></div><div class="call-grid" id="call-grid"></div><div class="call-bar" id="call-bar"></div>`;
      panel.querySelector('#call-size').onclick = () => { C.big = !C.big; paintPanel(); };
      startMeter();
    }
    panel.classList.toggle('big', C.big);
    panel.querySelector('#call-title').textContent = roomName(C.roomId);
    panel.querySelector('#call-sub').textContent = (C.peers.size + 1) + ' Teilnehmer';
    panel.querySelector('#call-size').innerHTML = ico(C.big ? 'shrink' : 'expand', 18);
    panel.querySelector('#call-size').title = C.big ? 'Verkleinern' : 'Vergrößern';
    const grid = panel.querySelector('#call-grid');
    if (!grid.querySelector('[data-id="me"]')) grid.insertAdjacentHTML('beforeend', tileHtml('me', 'Du', me && me.color, true));
    for (const p of C.peers.values()) if (!grid.querySelector(`[data-id="${CSS.escape(p.id)}"]`)) { const u = userById(p.id); grid.insertAdjacentHTML('beforeend', tileHtml(p.id, u.displayName, u.color, false)); }
    paintLocalTile(); for (const p of C.peers.values()) paintTile(p);
    const bar = panel.querySelector('#call-bar');
    const on = C.micOn && !!C.mic;
    bar.innerHTML = `<button type="button" class="cb ${on ? '' : 'off'}" data-a="mic" title="${on ? 'Stummschalten' : 'Mikrofon an'}">${ico(on ? 'mic' : 'micOff', 22)}</button>` +
      `<button type="button" class="cb ${C.camTrack ? 'on' : ''}" data-a="cam" title="Kamera">${ico(C.camTrack ? 'video' : 'videoOff', 22)}</button>` +
      (canShare ? `<button type="button" class="cb ${C.screenTrack ? 'on' : ''}" data-a="screen" title="Bildschirm teilen">${ico('screen', 22)}</button>` : '') +
      `<button type="button" class="cb" data-a="devices" title="Geräte und Push-to-Talk">⚙</button><button type="button" class="cb hang" data-a="leave" title="Auflegen">${ico('phone', 22)}</button>`;
    bar.querySelectorAll('.cb').forEach(b => b.onclick = () => ({ mic: toggleMic, cam: toggleCam, screen: toggleScreen, devices: deviceSettings, leave: () => leaveCall(true) })[b.dataset.a]());
    layoutGrid(); updatePill();
  }
  function paintLocalTile() {
    const t = document.querySelector('.call-tile[data-id="me"]'); if (!t) return;
    const v = t.querySelector('video'), vt = curVideo();
    if (vt) { if (!v.srcObject || v.srcObject.getVideoTracks()[0] !== vt) v.srcObject = new MediaStream([vt]); } else v.srcObject = null;
    t.classList.toggle('novideo', !vt); t.classList.toggle('mirror', !!C.camTrack && !C.screenTrack);
    t.querySelector('.mi').innerHTML = (C.micOn && C.mic) ? '' : ico('micOff', 14);
  }
  function paintTile(p) {
    const t = document.querySelector(`.call-tile[data-id="${CSS.escape(p.id)}"]`); if (!t) return;
    const v = t.querySelector('video'); if (v.srcObject !== p.stream) { v.srcObject = p.stream; v.play && v.play().catch(() => {}); }
    const vt = p.stream.getVideoTracks()[0];
    t.classList.toggle('novideo', !(p.cam && vt && !vt.muted));
    t.querySelector('.mi').innerHTML = p.mic ? '' : ico('micOff', 14);
    const st = p.pc.connectionState;
    t.querySelector('.call-st').textContent = st === 'connected' ? '' : st === 'failed' ? 'Verbindung fehlgeschlagen' : st === 'disconnected' ? 'Verbindung instabil …' : 'Verbinde …';
  }
  function layoutGrid() {
    const g = $('#call-grid'); if (!g) return;
    const n = g.children.length; g.dataset.n = String(Math.min(n, 9));
  }

  // ----- Ereignisse vom Server -----
  window.extrasEvent = function (d) {
    if (d.type === 'callState') {
      if (d.users && d.users.length) C.active.set(d.roomId, d.users); else C.active.delete(d.roomId);
      updatePill(); if (C.roomId === d.roomId) { const s = $('#call-sub'); if (s) s.textContent = d.users.length + ' Teilnehmer'; } return true;
    }
    if (d.type === 'init' && C.roomId) { // Verbindung war weg: Anruf automatisch wieder aufnehmen
      for (const id of [...C.peers.keys()]) closePeer(id);
      const g = $('#call-grid'); if (g) g.querySelectorAll('.call-tile:not([data-id="me"])').forEach(x => x.remove());
      wsSend({ type: 'call', op: 'join', roomId: C.roomId }); return false;
    }
    if (d.type !== 'call') return false;
    if (d.roomId !== C.roomId && d.op !== 'kicked') return true;
    if (d.op === 'joined') { Promise.all((d.peers || []).map(offerTo)).catch(e => console.warn(e)); paintPanel(); }
    else if (d.op === 'peer') { makePeer(d.from); sendState(d.from); }
    else if (d.op === 'signal') onSignal(d.from, d.data || {});
    else if (d.op === 'left') { closePeer(d.from); paintPanel(); }
    else if (d.op === 'kicked') { toast('Anruf auf einem anderen Gerät gestartet.'); leaveCall(false); }
    return true;
  };
  // Schnittstelle für community.js (Stage): Mikrofon sperren, solange man nur Zuhörer ist.
  window.callControl = {
    roomId: () => C.roomId,
    setLocked(on) { C.stageLocked = !!on; if (on && C.micOn && C.roomId) { C.micOn = false; if (C.mic) C.mic.enabled = false; sendState(); paintPanel(); } }
  };
  window.addEventListener('pagehide', () => { if (C.roomId) wsSend({ type: 'call', op: 'leave', roomId: C.roomId }); });

  // ===================== Datensicherung =====================
  function fmtSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  async function doRestore(file, onState) {
    onState('Wird eingespielt … bitte warten und die Seite nicht schließen.');
    const r = await fetch('/api/backup/restore', { method: 'POST', headers: { 'Content-Type': 'application/gzip' }, body: file });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Wiederherstellung fehlgeschlagen.');
    return d;
  }
  function restoreDialog(fresh) {
    openModal('Backup einspielen', `<p>Wähle eine Backup-Datei (<b>OfflineChat-Backup-….tar.gz</b>).</p>${fresh ? '' : '<p class="error">Achtung: Alle aktuellen Daten werden ersetzt. Vorher legt der Server automatisch eine Sicherheitskopie des jetzigen Stands an.</p>'}<input type="file" id="rs-file" accept=".gz,.tgz,application/gzip,application/x-gzip"><p id="rs-state" class="muted"></p><div class="modal-actions"><button type="button" class="primary" id="rs-go">Einspielen</button></div>`);
    $('#rs-go').onclick = async () => {
      const f = $('#rs-file').files[0]; if (!f) { $('#rs-state').textContent = 'Bitte zuerst eine Datei wählen.'; return; }
      if (!fresh && !confirm('Wirklich alle aktuellen Daten durch dieses Backup ersetzen?')) return;
      $('#rs-go').disabled = true;
      try {
        const d = await doRestore(f, t => { $('#rs-state').textContent = t; });
        $('#rs-state').textContent = `Fertig: ${d.users ?? '?'} Konten wiederhergestellt. Seite lädt neu …`;
        setTimeout(() => location.reload(), 1600);
      } catch (e) { $('#rs-state').textContent = e.message; $('#rs-state').className = 'error'; $('#rs-go').disabled = false; }
    };
  }

  // ----- Backup prüfen (7.6) -----
  function verifyReport(r) {
    const when = r.createdAt ? new Date(r.createdAt).toLocaleString('de-DE') : 'unbekannt';
    const rows = [['Erstellt', when], ['Programmversion', r.version || 'unbekannt'], ['Dateien', (r.files || 0) + ' (' + fmtSize(r.bytes || 0) + ')']];
    if (r.db) rows.push(['Datenbank', (r.db.users ?? '?') + ' Konten · ' + (r.db.rooms ?? '?') + ' Räume · ' + (r.db.servers ?? '?') + ' Server']); else if (r.dbSkipped) rows.push(['Datenbank', 'sehr groß, Inhalt nicht geöffnet']);
    const c = r.counts || {}; const parts = [['uploads', 'Uploads'], ['komuboard', 'Komuboard'], ['office', 'Office'], ['docs', 'Dokumente'], ['gamedata', 'Spielstände']].filter(x => c[x[0]]).map(x => x[1] + ' ' + c[x[0]]);
    if (parts.length) rows.push(['Enthält', parts.join(' · ')]);
    return '<p style="font-weight:700;color:' + (r.ok ? '#23a559' : '#f23f43') + '">' + (r.ok ? 'In Ordnung – dieses Backup ist vollständig und lässt sich einspielen.' : 'Problem gefunden – dieses Backup ist nicht sicher einspielbar.') + '</p>' +
      (r.problems && r.problems.length ? '<ul>' + r.problems.map(p => '<li>' + esc(p) + '</li>').join('') + '</ul>' : '') +
      '<div class="tiny">' + rows.map(x => '<div class="row"><span class="muted" style="min-width:120px">' + esc(x[0]) + '</span><span>' + esc(x[1]) + '</span></div>').join('') + '</div>';
  }
  async function runVerify(url, body, label) {
    openModal('Backup prüfen: ' + label, '<p class="muted">Wird geprüft … das kann bei großen Backups eine Weile dauern.</p>');
    try {
      const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/gzip' }, body } : undefined); const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Fehler ' + r.status);
      $('#modal-body').innerHTML = verifyReport(d);
    } catch (e) { $('#modal-body').innerHTML = '<p class="error">' + esc(e.message) + '</p>'; }
  }
  function verifyDialog() {
    openModal('Backup-Datei prüfen', '<p>Wähle eine Backup-Datei. Sie wird nur gelesen und geprüft, nichts wird eingespielt.</p><input type="file" id="vf-file" accept=".gz,.tgz,application/gzip,application/x-gzip"><div class="modal-actions"><button class="primary" type="button" id="vf-go">Prüfen</button></div>');
    $('#vf-go').onclick = () => { const f = $('#vf-file').files[0]; if (!f) return toast('Bitte zuerst eine Datei wählen.'); runVerify('/api/backup/verify', f, f.name); };
  }
  async function backupSection() {
    const B = $('#modal-body'); if (!B || !me || me.role !== 'admin' || B.querySelector('#bk-box')) return;
    B.insertAdjacentHTML('beforeend', `<h3 class="mini-h">Datensicherung</h3><div id="bk-box"><p class="muted tiny">Sichert Konten, Nachrichten, Dateien, Notizen, Kalender, Push-Schlüssel und Zertifikate in einer Datei. Speichere sie auf dem iPad oder einem anderen Gerät, bevor du eine neue Version installierst.</p><a class="primary full btn-link" id="bk-dl" href="/api/backup/download" download>Backup jetzt herunterladen</a><button type="button" class="secondary full" id="bk-restore">Backup einspielen …</button><button type="button" class="secondary full" id="bk-verify">Backup-Datei prüfen …</button><button type="button" class="secondary full" id="bk-live">Aktuellen Stand testen</button><div id="bk-list" class="tiny muted"></div></div>`);
    $('#bk-restore').onclick = () => restoreDialog(false);
    $('#bk-verify').onclick = verifyDialog; $('#bk-live').onclick = () => runVerify('/api/backup/verify-live', null, 'Aktueller Stand');
    try {
      const r = await fetch('/api/backup/list'); const d = await r.json();
      if (d.items && d.items.length) $('#bk-list').innerHTML = '<p>Automatische Sicherungen auf dem Server:</p>' + d.items.slice(0, 5).map(i => `<div><a href="/api/backup/file/${encodeURIComponent(i.name)}" download>${esc(i.name)}</a> · ${fmtSize(i.size)} · <a href="#" data-vf="${esc(i.name)}">prüfen</a></div>`).join('');
      $('#bk-list').querySelectorAll('[data-vf]').forEach(a => a.onclick = e => { e.preventDefault(); runVerify('/api/backup/verify-file/' + encodeURIComponent(a.dataset.vf), null, a.dataset.vf); });
    } catch {}
  }
  const prefsBtn = $('#prefs-btn');
  if (prefsBtn) { const prev = prefsBtn.onclick; prefsBtn.onclick = function () { prev && prev.apply(this, arguments); backupSection(); }; }

  // Login-Seite bei frischer Installation: Backup einspielen
  fetch('/api/config').then(r => r.json()).then(c => {
    if (!c.fresh) return; const anchor = $('#qr-toggle'); if (!anchor || $('#fresh-restore')) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'fresh-restore'; b.className = 'secondary full'; b.textContent = 'Backup einspielen (Neuinstallation)';
    b.onclick = () => restoreDialog(true); anchor.parentNode.insertBefore(b, anchor.nextSibling);
    // Das Modal-Element liegt in der App-Ansicht; auf der Login-Seite muss es sichtbar sein können.
  }).catch(() => {});

  document.addEventListener('DOMContentLoaded', ensureUi);
  ensureUi();
})();
