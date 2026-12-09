'use strict';
// Phase 3 – Oberfläche (Teil 2): Community-Einstellungen, Willkommen/Onboarding, Entdecken, Boost, Termine mit Zusagen.
(function () {
  const { TYPES, rtype, isVoiceT, srvOf, catKey, after, el, ago, uOf, ic } = window.CMX, CM = window.CM;
  const qs = (s, r = document) => r.querySelector(s), qsa = (s, r = document) => [...r.querySelectorAll(s)];
  const imgUrl = (id, kind, v) => `/api/community/image?server=${encodeURIComponent(id)}&kind=${kind}&v=${v || 0}`;
  const initials = n => n.trim().slice(0, 2).toUpperCase();
  const err = e => toast(e.message || String(e));

  // ------------------------------------------------------------ Bilder verkleinern (Symbol/Banner)
  function toData(file, w, h, q0) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s, sx = (im.width - sw) / 2, sy = (im.height - sh) / 2;
        const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
        URL.revokeObjectURL(url); res(c);
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(Error('Das Bild konnte nicht gelesen werden.')); };
      im.src = url; void q0;
    });
  }
  async function pickImage(file, w, h, max) {
    let c = await toData(file, w, h), q = 0.85, d = c.toDataURL('image/jpeg', q);
    while (d.length > max && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
    if (d.length > max) throw Error('Das Bild ist zu groß, bitte ein einfacheres wählen.');
    return d;
  }

  // ------------------------------------------------------------ Ereignisse (Termine, Erinnerungen, Willkommen)
  const shown = new Set();
  function checkPending() {
    const sv = curServer(); if (!sv || !sv.community) return;
    const p = sv.community.pending;
    if (p && (p.rules || p.onboarding) && !shown.has(sv.id) && $('#modal').classList.contains('hidden')) { shown.add(sv.id); runOnboarding(sv); }
    if (window.CMX.renderBar) window.CMX.renderBar();
  }
  const _ss = selectServer;
  selectServer = function (id) { _ss(id); after(checkPending); };
  window.CMX.event = function (d) {
    if (d.type === 'init' || d.type === 'servers') { after(checkPending); return false; }
    if (d.type === 'eventReminders') { CM.rem = d.list || []; after(refreshCal); return true; }
    if (d.type === 'eventReminder') {
      const mins = Math.max(0, Math.round((d.at - Date.now()) / 60000)), text = mins > 0 ? `beginnt in ${mins} Min.` : 'beginnt jetzt';
      toast(`Termin „${d.title}“ ${text}`);
      try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('Erinnerung: ' + d.title, { body: text }); } catch {}
      return true;
    }
    if (d.type === 'events') { after(refreshCal); return false; }
    return false;
  };

  // ------------------------------------------------------------ Server-Einstellungen: Zugang zur Community
  const _oss = openServerSettings;
  openServerSettings = async function () {
    await _oss();
    const sv = curServer(), B = $('#modal-body'); if (!sv || !B || qs('#cm-entry', B)) return;
    const c = sv.community || {}, canS = hasP(sv, 'MANAGE_SERVER'), canC = hasP(sv, 'MANAGE_CHANNELS');
    const row = el('div', 'cm-tabs'); row.id = 'cm-entry';
    row.innerHTML = `${canS ? `<button type="button" data-t="profile">${ic('gear', 14)} Community &amp; Profil</button><button type="button" data-t="welcome">Willkommen &amp; Regeln</button>` : `<button type="button" data-w="1">${ic('book', 14)} Willkommen &amp; Regeln</button>`}${canS && hasP(sv, 'MANAGE_ROLES') ? '<button type="button" data-t="onboarding">Onboarding</button>' : ''}<button type="button" data-t="boost">${ic('zap', 14)} Boost${c.level ? ' · Stufe ' + c.level : ''}</button>${canC ? '<button type="button" data-t="order">Kanäle ordnen</button>' : ''}`;
    B.insertAdjacentElement('afterbegin', row);
    qsa('[data-t]', row).forEach(b => b.onclick = () => { closeModal(); openCommunity(b.dataset.t); });
    qs('[data-w]', row)?.addEventListener('click', () => { closeModal(); openWelcome(); });
  };

  // ------------------------------------------------------------ Willkommen (für alle) und Onboarding-Ablauf
  function chanName(id) { const r = rooms.find(x => x.id === id); return r ? '#' + r.name : null; }
  function welcomeHtml(sv) {
    const c = sv.community, w = c.welcome || {};
    return `<div class="cm-welcome">${w.title || w.text ? `<h3>${esc(w.title || 'Willkommen')}</h3><p>${esc(w.text || '')}</p>` : `<h3>Willkommen auf ${esc(sv.name)}</h3>`}
      ${(w.channels || []).length ? `<div class="tiny muted">Gute Orte zum Starten</div>${w.channels.map(x => chanName(x.roomId) ? `<button type="button" class="detail-card row" data-go="${esc(x.roomId)}"><span class="grow"><b>${esc(chanName(x.roomId))}</b><small>${esc(x.text || '')}</small></span></button>` : '').join('')}` : ''}</div>`;
  }
  const rulesHtml = c => (c.rules || []).length ? `<h3 class="mini-h">Serverregeln</h3><ol class="cm-rules">${c.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ol>` : '';
  function openWelcome() {
    const sv = curServer(); if (!sv) return;
    const c = sv.community;
    openModal('Willkommen: ' + sv.name, `${welcomeHtml(sv)}${rulesHtml(c)}<div class="modal-actions">${c.pending.rules || c.pending.onboarding || (c.enabled && c.onboarding.enabled) ? `<button type="button" class="primary" id="cm-onb">${c.pending.rules ? 'Regeln akzeptieren …' : 'Interessen und Rollen wählen'}</button>` : ''}</div>`);
    qsa('[data-go]').forEach(b => b.onclick = () => { closeModal(); selectRoom(b.dataset.go); });
    qs('#cm-onb')?.addEventListener('click', () => runOnboarding(sv));
  }
  function runOnboarding(sv) {
    const c = sv.community; if (!c.enabled) return;
    const steps = [];
    if ((c.welcome && (c.welcome.title || c.welcome.text || (c.welcome.channels || []).length))) steps.push('welcome');
    if (c.rules.length) steps.push('rules');
    if (c.onboarding.enabled && c.onboarding.questions.length) steps.push('questions');
    if (!steps.length) return;
    const mine = (sv.members[me.id] && sv.members[me.id].roles) || [], answers = {};
    for (const q of c.onboarding.questions) answers[q.id] = q.options.filter(o => o.roleIds.length && o.roleIds.every(id => mine.includes(id))).map(o => o.id);
    let i = 0, accept = !c.pending.rules && !!c.rules.length && false;
    const body = () => {
      const s = steps[i], last = i === steps.length - 1;
      let h = '';
      if (s === 'welcome') h = welcomeHtml(sv);
      else if (s === 'rules') h = `${rulesHtml(c)}${c.pending.rules ? `<label class="check"><input type="checkbox" id="cm-acc" ${accept ? 'checked' : ''}> Ich habe die Regeln gelesen und akzeptiere sie.</label>` : ''}`;
      else h = c.onboarding.questions.map(q => `<div class="cm-q"><b>${esc(q.title)}</b><span class="tiny muted">${q.multi ? 'Mehrfachauswahl' : 'Eine Antwort'}</span>${q.options.map(o => `<label class="check"><input type="${q.multi ? 'checkbox' : 'radio'}" name="q-${esc(q.id)}" value="${esc(o.id)}" ${answers[q.id].includes(o.id) ? 'checked' : ''}> ${esc(o.label)}</label>`).join('')}</div>`).join('');
      $('#modal-body').innerHTML = `<div class="cm-sec"><div class="tiny muted">Schritt ${i + 1} von ${steps.length}</div>${h}<div class="modal-actions">${i ? '<button type="button" class="secondary" id="cm-prev">Zurück</button>' : '<button type="button" class="secondary" id="cm-skip">Später</button>'}<button type="button" class="primary" id="cm-next">${last ? 'Fertig' : 'Weiter'}</button></div></div>`;
      qsa('[data-go]').forEach(b => b.onclick = () => { closeModal(); selectRoom(b.dataset.go); });
      qs('#cm-acc')?.addEventListener('change', e => { accept = e.target.checked; });
      qs('#cm-prev')?.addEventListener('click', () => { save(); i--; body(); });
      qs('#cm-skip')?.addEventListener('click', closeModal);
      qs('#cm-next').onclick = async () => {
        save();
        if (s === 'rules' && c.pending.rules && !accept) return toast('Bitte akzeptiere die Regeln, um fortzufahren.');
        if (!last) { i++; body(); return; }
        try { await postJ('/api/community/onboard', { serverId: sv.id, accept: accept || !c.pending.rules && c.rules.length > 0, answers }); closeModal(); toast('Willkommen an Bord!'); } catch (e) { err(e); }
      };
    };
    const save = () => { for (const q of c.onboarding.questions) { const v = qsa(`[name="q-${q.id}"]:checked`).map(x => x.value); if (qs(`[name="q-${q.id}"]`)) answers[q.id] = v; } };
    openModal('Willkommen: ' + sv.name, '<div></div>'); qs('.modal-card').classList.add('wide'); body();
  }
  window.CMX.runOnboarding = runOnboarding;

  // ------------------------------------------------------------ Community-Einstellungen (Tabs)
  function openCommunity(tab) {
    const sv = curServer(); if (!sv) return;
    const C = sv.community, canS = hasP(sv, 'MANAGE_SERVER'), canR = hasP(sv, 'MANAGE_ROLES'), canC = hasP(sv, 'MANAGE_CHANNELS');
    const tabs = [canS && ['profile', 'Profil'], canS && ['welcome', 'Willkommen & Regeln'], canS && canR && ['onboarding', 'Onboarding'], ['boost', 'Boost'], canC && ['order', 'Kanäle']].filter(Boolean);
    if (!tabs.some(t => t[0] === tab)) tab = tabs[0][0];
    openModal('Community: ' + sv.name, `<div class="cm-tabs">${tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div><div id="cm-body" class="cm-sec"></div>`);
    qs('.modal-card').classList.add('wide');
    qsa('[data-tab]').forEach(b => b.onclick = () => openCommunity(b.dataset.tab));
    const B = $('#cm-body'), post = (body, msg) => postJ('/api/community/update', { serverId: sv.id, ...body }).then(() => { toast(msg || 'Gespeichert.'); }).catch(err);
    const reopen = () => setTimeout(() => { if (!$('#modal').classList.contains('hidden') && $('#modal-title').textContent.startsWith('Community')) openCommunity(tab); }, 400);
    const roomsOf = pred => rooms.filter(r => !r.dm && r.serverId === sv.id && (!pred || pred(r)));

    if (tab === 'profile') {
      let icon;
      B.innerHTML = `<div class="row"><div class="cm-icon" id="cm-ic" style="${C.hasIcon ? `background-image:url(${imgUrl(sv.id, 'icon', C.iconV)})` : `background-color:${esc(sv.color)}`}">${C.hasIcon ? '' : esc(initials(sv.name))}</div><div class="grow"><input type="file" id="cm-icf" accept="image/*"><button type="button" class="mini-btn" id="cm-icx">Symbol entfernen</button></div></div>
        <label>Beschreibung (erscheint beim Entdecken)<textarea id="cm-desc" maxlength="200">${esc(C.description)}</textarea></label>
        <label>Tags (kommagetrennt, bis zu 5)<input id="cm-tags" value="${esc((C.tags || []).join(', '))}" placeholder="schule, spiele"></label>
        <label class="check"><input type="checkbox" id="cm-en" ${C.enabled ? 'checked' : ''}> Community-Funktionen aktivieren (Willkommen, Regeln, Onboarding, Beitrittsnachrichten)</label>
        <label class="check"><input type="checkbox" id="cm-jm" ${C.settings.joinMessages ? 'checked' : ''}> Beitritte im Systemkanal ankündigen</label>
        <label class="check"><input type="checkbox" id="cm-bm" ${C.settings.boostMessages ? 'checked' : ''}> Boosts im Systemkanal ankündigen</label>
        <label>Systemkanal<select id="cm-sys"><option value="">Automatisch (erster Textkanal)</option>${roomsOf(r => !isVoiceT(rtype(r)) && !r.private).map(r => `<option value="${esc(r.id)}" ${C.settings.systemChannelId === r.id ? 'selected' : ''}>#${esc(r.name)}</option>`).join('')}</select></label>
        <div class="modal-actions"><button type="button" class="primary" id="cm-save">Speichern</button></div>`;
      qs('#cm-icf').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { icon = await pickImage(f, 128, 128, 38000); $('#cm-ic').style.backgroundImage = `url(${icon})`; $('#cm-ic').textContent = ''; } catch (x) { err(x); } };
      qs('#cm-icx').onclick = () => { icon = ''; $('#cm-ic').style.backgroundImage = ''; $('#cm-ic').style.backgroundColor = sv.color; $('#cm-ic').textContent = initials(sv.name); };
      qs('#cm-save').onclick = () => { const b = { description: $('#cm-desc').value, tags: $('#cm-tags').value, enabled: $('#cm-en').checked, settings: { joinMessages: $('#cm-jm').checked, boostMessages: $('#cm-bm').checked, systemChannelId: $('#cm-sys').value } }; if (icon !== undefined) b.icon = icon; post(b).then(reopen); };
    } else if (tab === 'welcome') {
      const w = C.welcome || { title: '', text: '', channels: [] }, chans = (w.channels || []).map(x => ({ ...x }));
      const chOpts = roomsOf(r => !r.private && !isVoiceT(rtype(r))).map(r => `<option value="${esc(r.id)}">#${esc(r.name)}</option>`).join('');
      B.innerHTML = `<label>Titel<input id="cm-wt" maxlength="60" value="${esc(w.title)}" placeholder="Willkommen!"></label><label>Text<textarea id="cm-wx" maxlength="500">${esc(w.text)}</textarea></label>
        <div class="tiny muted">Empfohlene Kanäle (bis zu 5)</div><div id="cm-wc"></div><button type="button" class="mini-btn" id="cm-wadd">${ic('plus', 14)} Kanal hinzufügen</button>
        <label>Regeln (eine pro Zeile, bis zu 10)<textarea id="cm-rl" maxlength="2200" rows="6">${esc((C.rules || []).join('\n'))}</textarea></label>
        <label class="check"><input type="checkbox" id="cm-rq" ${C.settings.requireRules ? 'checked' : ''}> Neue Mitglieder müssen die Regeln akzeptieren, bevor sie schreiben</label>
        <div class="modal-actions"><button type="button" class="primary" id="cm-save">Speichern</button></div>`;
      const draw = () => { $('#cm-wc').innerHTML = chans.map((x, i) => `<div class="cm-opt"><select data-r="${i}">${chOpts.replace(`value="${x.roomId}"`, `value="${x.roomId}" selected`)}</select><input type="text" data-t="${i}" maxlength="80" value="${esc(x.text)}" placeholder="Kurzbeschreibung"><button type="button" class="mini-btn" data-d="${i}">${ic('trash', 14)}</button></div>`).join(''); qsa('[data-r]', B).forEach(s => s.onchange = () => { chans[s.dataset.r].roomId = s.value; }); qsa('[data-t]', B).forEach(s => s.oninput = () => { chans[s.dataset.t].text = s.value; }); qsa('[data-d]', B).forEach(b => b.onclick = () => { chans.splice(+b.dataset.d, 1); draw(); }); };
      draw();
      qs('#cm-wadd').onclick = () => { const f = roomsOf(r => !r.private && !isVoiceT(rtype(r)))[0]; if (!f) return; if (chans.length >= 5) return toast('Höchstens 5 Kanäle.'); chans.push({ roomId: f.id, text: '' }); draw(); };
      qs('#cm-save').onclick = () => post({ welcome: { title: $('#cm-wt').value, text: $('#cm-wx').value, channels: chans }, rules: $('#cm-rl').value.split('\n'), settings: { requireRules: $('#cm-rq').checked } }).then(reopen);
    } else if (tab === 'onboarding') {
      const safe = sv.roles.filter(r => r.perms.every(p => ['READ_MESSAGES', 'SEND_MESSAGES', 'ATTACH_FILES', 'EMBED_LINKS', 'ADD_REACTIONS', 'USE_EXTERNAL_EMOJIS', 'CONNECT_VOICE', 'SPEAK', 'STREAM', 'USE_VIDEO'].includes(p)));
      const qsd = JSON.parse(JSON.stringify(C.onboarding.questions)); let en = C.onboarding.enabled;
      const draw = () => {
        B.innerHTML = `<p class="tiny muted">Beim Beitritt beantworten neue Mitglieder Fragen; ihre Antworten vergeben Rollen. Nur Rollen ohne Verwaltungsrechte stehen zur Wahl${safe.length ? '' : ' – lege zuerst in den Server-Einstellungen eine Rolle ohne Rechte an'}.</p>
          <label class="check"><input type="checkbox" id="cm-oen" ${en ? 'checked' : ''}> Onboarding aktiv</label>
          ${qsd.map((q, qi) => `<div class="cm-q"><div class="cm-opt"><input type="text" class="grow" data-qt="${qi}" maxlength="80" value="${esc(q.title)}" placeholder="Frage"><label class="check"><input type="checkbox" data-qm="${qi}" ${q.multi ? 'checked' : ''}> Mehrfach</label><button type="button" class="mini-btn" data-qd="${qi}">${ic('trash', 14)}</button></div>
            ${q.options.map((o, oi) => `<div class="cm-opt"><input type="text" data-ol="${qi}.${oi}" maxlength="40" value="${esc(o.label)}" placeholder="Antwort"><select data-or="${qi}.${oi}"><option value="">keine Rolle</option>${safe.map(r => `<option value="${esc(r.id)}" ${o.roleIds[0] === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select><button type="button" class="mini-btn" data-od="${qi}.${oi}">${ic('x', 14)}</button></div>`).join('')}
            <button type="button" class="mini-btn" data-oa="${qi}">${ic('plus', 14)} Antwort</button></div>`).join('')}
          <button type="button" class="mini-btn" id="cm-qa">${ic('plus', 14)} Frage hinzufügen</button><div class="modal-actions"><button type="button" class="primary" id="cm-save">Speichern</button></div>`;
        qs('#cm-oen').onchange = e => { en = e.target.checked; };
        qsa('[data-qt]', B).forEach(i => i.oninput = () => { qsd[i.dataset.qt].title = i.value; });
        qsa('[data-qm]', B).forEach(i => i.onchange = () => { qsd[i.dataset.qm].multi = i.checked; });
        qsa('[data-qd]', B).forEach(b => b.onclick = () => { qsd.splice(+b.dataset.qd, 1); draw(); });
        qsa('[data-ol]', B).forEach(i => i.oninput = () => { const [a, b] = i.dataset.ol.split('.'); qsd[a].options[b].label = i.value; });
        qsa('[data-or]', B).forEach(i => i.onchange = () => { const [a, b] = i.dataset.or.split('.'); qsd[a].options[b].roleIds = i.value ? [i.value] : []; });
        qsa('[data-od]', B).forEach(b => b.onclick = () => { const [a, o] = b.dataset.od.split('.'); qsd[a].options.splice(+o, 1); draw(); });
        qsa('[data-oa]', B).forEach(b => b.onclick = () => { const q = qsd[b.dataset.oa]; if (q.options.length >= 8) return toast('Höchstens 8 Antworten.'); q.options.push({ id: '', label: '', roleIds: [] }); draw(); });
        qs('#cm-qa').onclick = () => { if (qsd.length >= 5) return toast('Höchstens 5 Fragen.'); qsd.push({ id: '', title: '', multi: false, options: [{ id: '', label: '', roleIds: [] }, { id: '', label: '', roleIds: [] }] }); draw(); };
        qs('#cm-save').onclick = () => post({ onboarding: { enabled: en, questions: qsd } }).then(reopen);
      };
      draw();
    } else if (tab === 'boost') {
      const lv = C.levels, n = C.boosts, next = C.nextAt, pct = next ? Math.min(100, Math.round(n / next * 100)) : 100;
      const perks = [[1, 'Server-Banner'], [2, 'Bis zu 25 Rollen statt 15'], [3, 'Eigener Einladungscode']];
      B.innerHTML = `<div class="row"><b class="grow">${ic('zap', 18)} Stufe ${C.level} · ${n} ${n === 1 ? 'Boost' : 'Boosts'}</b><span class="tiny muted">${next ? `Noch ${next - n} bis Stufe ${C.level + 1}` : 'Höchste Stufe erreicht'}</span></div><div class="cm-prog"><i style="width:${pct}%"></i></div>
        <div class="tiny muted">Stufen ab ${lv.join(' / ')} Boosts. Jede Person hat 2 Boosts und kann sie auf Server verteilen.</div>
        ${perks.map(([l, t]) => `<div class="cm-perk ${C.level >= l ? 'on' : ''}">${ic(C.level >= l ? 'check' : 'lockc', 16)} Stufe ${l}: ${t}</div>`).join('')}
        <div class="modal-actions"><button type="button" class="primary" id="cm-bo">${C.boostedByMe ? 'Boost zurücknehmen' : `Server boosten (${C.freeBoosts} frei)`}</button></div>
        ${C.perks.banner && hasP(sv, 'MANAGE_SERVER') ? `<h3 class="mini-h">Server-Banner</h3><div class="cm-banner" id="cm-bn" style="${C.hasBanner ? `background-image:url(${imgUrl(sv.id, 'banner', C.bannerV)})` : ''}"></div><div class="row"><input type="file" id="cm-bnf" accept="image/*" class="grow"><button type="button" class="mini-btn" id="cm-bnx">Entfernen</button></div>` : ''}
        ${C.perks.vanityInvite && hasP(sv, 'CREATE_INVITE') ? `<h3 class="mini-h">Eigener Einladungscode</h3><div class="row"><input id="cm-van" maxlength="16" class="grow" placeholder="z. B. KLASSE8B" autocapitalize="characters"><button type="button" class="mini-btn" id="cm-vanb">Erstellen</button></div>` : ''}`;
      qs('#cm-bo').onclick = () => postJ('/api/community/boost', { serverId: sv.id, on: !C.boostedByMe }).then(d => { toast(d.level > d.from ? `Stufe ${d.level} erreicht!` : 'Gespeichert.'); reopen(); }).catch(err);
      qs('#cm-bnf')?.addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { const d = await pickImage(f, 960, 320, 140000); await post({ banner: d }, 'Banner gespeichert.'); reopen(); } catch (x) { err(x); } });
      qs('#cm-bnx')?.addEventListener('click', () => post({ banner: '' }, 'Banner entfernt.').then(reopen));
      qs('#cm-vanb')?.addEventListener('click', () => postJ('/api/servers/invite', { serverId: sv.id, code: $('#cm-van').value, days: 0, max: 0 }).then(() => toast('Einladungscode erstellt (siehe Server-Einstellungen).')).catch(err));
    } else if (tab === 'order') {
      const cats = []; for (const r of roomsOf().sort((a, b) => (a.position || 0) - (b.position || 0))) { const k = catKey(r); if (!cats.includes(k)) cats.push(k); }
      const ord = sv.categoryOrder || [], idx = k => { const i = ord.indexOf(k); return i < 0 ? 1e9 : i; }; cats.sort((a, b) => idx(a) - idx(b));
      B.innerHTML = `<p class="tiny muted">Reihenfolge der Kategorien und Kanäle in der Seitenleiste.</p>${cats.map(k => `<div class="cm-q"><div class="row"><b class="grow">${esc(k)}</b><button type="button" class="mini-btn" data-cm="up" data-k="${esc(k)}">${ic('up', 14)}</button><button type="button" class="mini-btn" data-cm="down" data-k="${esc(k)}">${ic('downc', 14)}</button><button type="button" class="mini-btn" data-cr="${esc(k)}">${ic('edit', 14)}</button></div>
        ${roomsOf(r => catKey(r) === k).sort((a, b) => (a.position || 0) - (b.position || 0)).map(r => `<div class="row"><span class="grow">${ic(TYPES[rtype(r)].icon, 14)} ${esc(r.name)}</span><button type="button" class="mini-btn" data-rm="up" data-id="${esc(r.id)}">${ic('up', 14)}</button><button type="button" class="mini-btn" data-rm="down" data-id="${esc(r.id)}">${ic('downc', 14)}</button></div>`).join('')}</div>`).join('')}`;
      qsa('[data-cm]', B).forEach(b => b.onclick = () => postJ('/api/channels/category', { serverId: sv.id, action: 'move', category: b.dataset.k, dir: b.dataset.cm }).then(reopen).catch(err));
      qsa('[data-rm]', B).forEach(b => b.onclick = () => postJ('/api/channels/move', { roomId: b.dataset.id, dir: b.dataset.rm }).then(reopen).catch(err));
      qsa('[data-cr]', B).forEach(b => b.onclick = () => { const to = prompt('Neuer Name der Kategorie:', b.dataset.cr); if (to && to.trim()) postJ('/api/channels/category', { serverId: sv.id, action: 'rename', category: b.dataset.cr, to }).then(reopen).catch(err); });
    }
  }
  window.CMX.openCommunity = openCommunity;

  // ------------------------------------------------------------ Server erstellen, beitreten, entdecken
  $('#add-room').title = 'Server erstellen, beitreten oder entdecken';
  $('#add-room').onclick = () => {
    const state = { q: '', tag: '' };
    openModal('Server', `<div class="cm-sec"><h3 class="mini-h">${ic('compass', 14)} Entdecken</h3><div class="row"><input type="search" id="cm-dq" class="grow" placeholder="Server suchen …"></div><div class="cm-tags" id="cm-dt"></div><div id="cm-dl" class="cm-sec"></div>
      <h3 class="mini-h">Mit Einladungscode beitreten</h3><div class="row"><input id="srv-code" placeholder="Code" maxlength="16" autocapitalize="characters" class="grow"><button type="button" class="primary" id="srv-join">Beitreten</button></div>
      <h3 class="mini-h">Eigenen Server erstellen</h3><form class="cm-sec"><label>Name<input name="name" required minlength="2" maxlength="32" placeholder="z. B. Klasse 8b"></label><label class="check"><input type="checkbox" name="pub"> Öffentlich: jeder kann beitreten</label><p class="tiny muted">Du bist Besitzer, kannst Kanäle anlegen, Rollen vergeben und Leute einladen.</p><div class="modal-actions"><button class="primary">Server erstellen</button></div></form></div>`,
    async e => { const d = await postJ('/api/servers/create', { name: e.target.name.value, public: e.target.pub.checked }); setTimeout(() => selectServer(d.server.id), 450); });
    qs('.modal-card').classList.add('wide');
    const join = b => postJ('/api/servers/join', b).then(d => { closeModal(); toast('Beigetreten.'); setTimeout(() => selectServer(d.server.id), 450); }).catch(err);
    qs('#srv-join').onclick = () => join({ code: $('#srv-code').value });
    let timer;
    const load = async () => {
      try {
        const d = await api(`/api/community/discover?q=${encodeURIComponent(state.q)}&tag=${encodeURIComponent(state.tag)}`);
        $('#cm-dt').innerHTML = d.tags.map(t => `<button type="button" class="cm-tag${state.tag === t.tag ? ' on' : ''}" data-tg="${esc(t.tag)}">${esc(t.tag)} · ${t.n}</button>`).join('');
        $('#cm-dl').innerHTML = d.servers.filter(x => !x.joined).map(x => `<div class="cm-srv">${x.hasBanner ? `<div class="cm-banner" style="background-image:url(${imgUrl(x.id, 'banner', x.bannerV)})"></div>` : ''}<div class="cm-srv-b"><div class="cm-srv-t"><div class="cm-icon" style="${x.hasIcon ? `background-image:url(${imgUrl(x.id, 'icon', x.iconV)})` : `background-color:${esc(x.color)}`}">${x.hasIcon ? '' : esc(initials(x.name))}</div><span class="grow"><b>${esc(x.name)}</b><br><small class="muted">${x.members} Mitglieder${x.level ? ` · ${ic('zap', 12)} Stufe ${x.level}` : ''} · von ${esc(x.owner || '?')}</small></span><button type="button" class="mini-btn" data-sj="${esc(x.id)}">Beitreten</button></div>${x.description ? `<div>${esc(x.description)}</div>` : ''}${x.tags.length ? `<div class="cm-tags">${x.tags.map(t => `<span class="cm-tag">${esc(t)}</span>`).join('')}</div>` : ''}</div></div>`).join('') || '<p class="muted">Keine passenden öffentlichen Server.</p>';
        qsa('[data-sj]').forEach(b => b.onclick = () => join({ serverId: b.dataset.sj }));
        qsa('[data-tg]', $('#cm-dt')).forEach(b => b.onclick = () => { state.tag = state.tag === b.dataset.tg ? '' : b.dataset.tg; load(); });
      } catch (x) { $('#cm-dl').innerHTML = `<p class="error">${esc(x.message)}</p>`; }
    };
    $('#cm-dq').oninput = e => { state.q = e.target.value; clearTimeout(timer); timer = setTimeout(load, 250); };
    load();
  };

  // ------------------------------------------------------------ Termine mit Zusagen und Erinnerungen
  const evState = { edit: null, vals: null };
  const REM = [[5, '5 Min.'], [15, '15 Min.'], [60, '1 Std.'], [1440, '1 Tag']];
  const repLabel = { none: '', daily: 'täglich', weekly: 'wöchentlich' };
  const fmtDate = t => new Date(t).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const localInput = t => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  const visibleEvents = () => {
    const r = rooms.find(x => x.id === activeRoom), ids = new Set(!r || r.dm ? [activeRoom] : rooms.filter(x => !x.dm && x.serverId === r.serverId).map(x => x.id));
    return events.filter(e => ids.has(e.roomId)).sort((a, b) => a.at - b.at);
  };
  function evCard(e) {
    const rm = rooms.find(r => r.id === e.roomId), mine = e.going.includes(me.id) ? 'going' : e.interested.includes(me.id) ? 'interested' : '';
    const offs = (CM.rem.find(x => x.eventId === e.id) || {}).offsets || [];
    const mod = e.by === me.id || hasP(srvOf(rm), 'MANAGE_EVENTS'), loc = e.location ? (e.location.type === 'voice' ? `${ic('speaker', 13)} ${esc((rooms.find(r => r.id === e.location.roomId) || {}).name || 'Sprachkanal')}` : esc(e.location.text)) : '';
    const names = ids => ids.map(id => uOf(id).displayName).join(', ');
    return `<div class="cm-ev" data-ev="${esc(e.id)}"><h4>${esc(e.title)}</h4><div class="cm-meta"><span>${ic('calendar', 13)} ${fmtDate(e.at)}${e.endAt ? ' – ' + new Date(e.endAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : ''}</span>${e.repeat !== 'none' ? `<span>${repLabel[e.repeat]}</span>` : ''}${loc ? `<span>${loc}</span>` : ''}<span>#${esc(rm ? rm.name : '?')}</span><span>von ${esc(uOf(e.by).displayName)}</span></div>
      ${e.description ? `<div>${esc(e.description)}</div>` : ''}<div class="cm-meta"><span title="${esc(names(e.going))}">${e.going.length} zugesagt</span><span title="${esc(names(e.interested))}">${e.interested.length} interessiert</span></div>
      <div class="row" style="flex-wrap:wrap"><div class="cm-seg"><button type="button" data-rs="going" class="${mine === 'going' ? 'on' : ''}">Zusagen</button><button type="button" data-rs="interested" class="${mine === 'interested' ? 'on' : ''}">Interessiert</button><button type="button" data-rs="none">Absagen</button></div>${mod ? `<button type="button" class="mini-btn" data-ee="${esc(e.id)}">${ic('edit', 14)}</button><button type="button" class="mini-btn" data-ed="${esc(e.id)}">${ic('trash', 14)}</button>` : ''}</div>
      ${mine ? `<div class="cm-rem"><span class="muted">Erinnern:</span>${REM.map(([m, l]) => `<label><input type="checkbox" data-rm="${m}" ${offs.includes(m) ? 'checked' : ''}> ${l}</label>`).join('')}</div>` : ''}</div>`;
  }
  function paintEvents() {
    const box = $('#cm-evlist'); if (!box) return;
    const list = visibleEvents();
    box.innerHTML = list.map(evCard).join('') || '<p class="muted">Keine anstehenden Termine.</p>';
    qsa('[data-ev]', box).forEach(card => {
      const id = card.dataset.ev, rs = (status, offs) => emit({ type: 'eventRsvp', id, status, reminders: offs });
      qsa('[data-rs]', card).forEach(b => b.onclick = () => rs(b.dataset.rs, b.dataset.rs === 'none' ? [] : ((CM.rem.find(x => x.eventId === id) || {}).offsets || [15])));
      qsa('[data-rm]', card).forEach(c => c.onchange = () => { const mine = card.querySelector('[data-rs].on').dataset.rs; rs(mine, qsa('[data-rm]:checked', card).map(x => +x.dataset.rm)); });
      qs('[data-ed]', card)?.addEventListener('click', async () => { if (await ask('Termin löschen?', 'Löschen')) { emit({ type: 'eventDelete', id }); openCal(); } });
      qs('[data-ee]', card)?.addEventListener('click', () => { evState.edit = events.find(x => x.id === id); openCal(); });
    });
  }
  function refreshCal() { if (!$('#modal').classList.contains('hidden') && $('#modal-title').textContent === 'Termine') paintEvents(); }
  openCal = function () {
    const r = rooms.find(x => x.id === activeRoom), ed = evState.edit; evState.edit = null;
    const voices = r && !r.dm ? rooms.filter(x => !x.dm && x.serverId === r.serverId && isVoiceT(rtype(x))) : [];
    const loc = ed && ed.location, soon = Date.now() + 3600000;
    openModal('Termine', `<div class="cm-sec"><h3 class="mini-h">${ed ? 'Termin bearbeiten' : 'Neuer Termin in #' + esc(r ? (r.dm ? 'Direktnachricht' : r.name) : '')}</h3>
      <label>Titel<input id="ev-t" maxlength="80" value="${esc(ed ? ed.title : '')}"></label><div class="cm-opt"><label class="grow">Beginn<input id="ev-a" type="datetime-local" value="${localInput(ed ? ed.at : soon)}"></label><label class="grow">Ende (optional)<input id="ev-e" type="datetime-local" value="${ed && ed.endAt ? localInput(ed.endAt) : ''}"></label></div>
      <label>Beschreibung<textarea id="ev-d" maxlength="300">${esc(ed ? ed.description : '')}</textarea></label>
      <div class="cm-opt"><label class="grow">Ort<select id="ev-l"><option value="">Kein Ort</option>${voices.map(v => `<option value="v:${esc(v.id)}" ${loc && loc.type === 'voice' && loc.roomId === v.id ? 'selected' : ''}>${esc(v.name)} (${TYPES[rtype(v)].label})</option>`).join('')}<option value="t" ${loc && loc.type === 'text' ? 'selected' : ''}>Anderer Ort …</option></select></label><label class="grow" id="ev-lt-w" style="display:${loc && loc.type === 'text' ? '' : 'none'}">Ortsangabe<input id="ev-lt" maxlength="60" value="${esc(loc && loc.type === 'text' ? loc.text : '')}"></label>
      <label class="grow">Wiederholung<select id="ev-r"><option value="none">Einmalig</option><option value="daily" ${ed && ed.repeat === 'daily' ? 'selected' : ''}>Täglich</option><option value="weekly" ${ed && ed.repeat === 'weekly' ? 'selected' : ''}>Wöchentlich</option></select></label></div>
      <div class="modal-actions">${ed ? '<button type="button" class="secondary" id="ev-x">Abbrechen</button>' : ''}<button type="button" class="primary" id="ev-go">${ed ? 'Speichern' : 'Termin anlegen'}</button></div>
      <h3 class="mini-h">Anstehend · der Chat erinnert im Kanal 15 Minuten vorher und zum Start</h3><div id="cm-evlist"></div></div>`);
    qs('.modal-card').classList.add('wide');
    $('#ev-l').onchange = e => { $('#ev-lt-w').style.display = e.target.value === 't' ? '' : 'none'; };
    qs('#ev-x')?.addEventListener('click', () => openCal());
    $('#ev-go').onclick = () => {
      const at = new Date($('#ev-a').value).getTime(), endV = $('#ev-e').value, endAt = endV ? new Date(endV).getTime() : 0, lv = $('#ev-l').value;
      if (!$('#ev-t').value.trim()) return toast('Bitte einen Titel eingeben.');
      if (!(at > Date.now())) return toast('Der Beginn muss in der Zukunft liegen.');
      if (endAt && endAt <= at) return toast('Das Ende muss nach dem Beginn liegen.');
      const location = lv.startsWith('v:') ? { type: 'voice', roomId: lv.slice(2) } : lv === 't' ? { type: 'text', text: $('#ev-lt').value } : null;
      const base = { title: $('#ev-t').value, at, endAt, description: $('#ev-d').value, location, repeat: $('#ev-r').value };
      if (ed) emit({ type: 'eventUpdate', id: ed.id, ...base }); else emit({ type: 'event', roomId: activeRoom, ...base });
      toast(ed ? 'Termin gespeichert.' : 'Termin angelegt.'); setTimeout(() => { evState.edit = null; openCal(); }, 350);
    };
    paintEvents();
  };
  // Der Kalender-Knopf der Werkzeugleiste ruft openCal() über den globalen Namen auf – die neue Fassung greift damit überall.
  after(() => { if (typeof curServer === 'function' && curServer()) checkPending(); });
})();
