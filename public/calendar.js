// Kalender (7.8): Monat, Woche und Agenda mit Terminen aus den Kanälen und fälligen Aufgaben.
// Nutzt die vorhandenen Termin-Funktionen des Servers (Beschreibung, Ort, Wiederholung, Zusagen).
(function (g) {
  'use strict';
  const d = document;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IC = { x: '<path d="M18 6 6 18M6 6l12 12"/>', left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M20 6 9 17l-5-5"/>', pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>', rep: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>' };
  const ico = (n, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
  const DAY = 864e5, MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'], WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const S = { open: false, view: 'month', anchor: startOfDay(Date.now()), scope: 'room', showTasks: true, due: [], day: null, ev: null };
  let el = null;
  function startOfDay(t) { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); }
  const ymd = t => { const x = new Date(t); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const parseYmd = s => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd).getTime(); };
  const hm = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const longDay = t => new Date(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const myId = () => (typeof me !== 'undefined' && me && me.id) || '';
  const userOf = id => (typeof users !== 'undefined' ? users : []).find(u => u.id === id);
  const roomName = id => { try { return typeof roomLabel === 'function' ? roomLabel(id) : ''; } catch { return ''; } };
  const evs = () => (typeof events !== 'undefined' ? events : []);
  const send = o => { try { return g.emit(o); } catch { return false; } };
  function monday(t) { const x = new Date(t); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); x.setHours(0, 0, 0, 0); return x.getTime(); }
  const addDays = (t, n) => { const x = new Date(t); x.setDate(x.getDate() + n); x.setHours(0, 0, 0, 0); return x.getTime(); };

  // alle Einträge im Zeitraum [from, to): Termine (mit Wiederholungen) und fällige Aufgaben
  function items(from, to) {
    const out = [], room = typeof activeRoom !== 'undefined' ? activeRoom : null;
    for (const e of evs()) {
      if (S.scope === 'room' && e.roomId !== room) continue;
      const dur = e.endAt ? e.endAt - e.at : 0, step = e.repeat === 'daily' ? DAY : e.repeat === 'weekly' ? 7 * DAY : 0;
      if (!step) { if (e.at < to && (e.endAt || e.at) >= from) out.push({ t: 'ev', e, start: e.at, end: e.endAt || e.at, key: e.id + ':0' }); continue; }
      let k = Math.max(0, Math.ceil((from - dur - e.at) / step)), n = 0;
      for (; e.at + k * step < to && n < 400; k++, n++) { const s = e.at + k * step; out.push({ t: 'ev', e, start: s, end: s + dur, key: e.id + ':' + k, rep: k > 0 }); }
    }
    if (S.showTasks) for (const c of S.due) { if (S.scope === 'room' && c.roomId !== room) continue; const s = parseYmd(c.due); if (s >= from && s < to) out.push({ t: 'task', c, start: s, end: s, key: 'task:' + c.card }); }
    return out.sort((a, b) => a.start - b.start || (a.t === 'task') - (b.t === 'task'));
  }
  const chip = it => it.t === 'ev'
    ? `<button type="button" class="cl-it ev" data-ev="${esc(it.e.id)}" data-start="${it.start}" title="${esc(it.e.title)}"><i></i><span>${it.e.allDay ? 'Ganztägig · ' : (new Date(it.start).getHours() || new Date(it.start).getMinutes() ? hm(it.start) + ' ' : '')}${esc(it.e.title)}</span></button>`
    : `<button type="button" class="cl-it task ${it.c.done ? 'done' : ''}" data-task="${esc(it.c.card)}" data-troom="${esc(it.c.roomId)}" title="Aufgabe: ${esc(it.c.title)}">${ico('check', 12)}<span>${esc(it.c.title)}</span></button>`;

  // ---------------- Ansichten ----------------
  function monthHtml() {
    const a = new Date(S.anchor), first = new Date(a.getFullYear(), a.getMonth(), 1).getTime(), start = monday(first), end = addDays(start, 42), today = startOfDay(Date.now());
    const all = items(start, end), by = {}; for (const it of all) { for (let t = startOfDay(it.start); t <= startOfDay(Math.max(it.start, it.end - 1)) && t < end; t = addDays(t, 1)) if (t >= start) (by[t] = by[t] || []).push(it); }
    let h = `<div class="cl-wd">${WD.map(x => `<span>${x}</span>`).join('')}</div><div class="cl-grid">`;
    for (let i = 0; i < 42; i++) {
      const t = addDays(start, i), x = new Date(t), list = by[t] || [], inMonth = x.getMonth() === a.getMonth();
      h += `<div class="cl-day ${inMonth ? '' : 'out'} ${t === today ? 'today' : ''} ${t < today ? 'past' : ''}" data-day="${t}" tabindex="0" role="button" aria-label="${esc(longDay(t))}, ${list.length} Einträge"><span class="cl-dn">${x.getDate() === 1 ? x.getDate() + '. ' + MONTHS[x.getMonth()].slice(0, 3) : x.getDate()}</span>${list.slice(0, 3).map(chip).join('')}${list.length > 3 ? `<span class="cl-more">+${list.length - 3} weitere</span>` : ''}</div>`;
    }
    return h + '</div>';
  }
  function weekHtml() {
    const start = monday(S.anchor), end = addDays(start, 7), today = startOfDay(Date.now()), all = items(start, end);
    let h = '<div class="cl-week">';
    for (let i = 0; i < 7; i++) {
      const t = addDays(start, i), list = all.filter(it => startOfDay(it.start) === t || (it.end > it.start && it.start < addDays(t, 1) && it.end >= t && startOfDay(it.start) <= t));
      h += `<section class="cl-wcol ${t === today ? 'today' : ''}"><header data-day="${t}"><b>${WD[i]}</b><span>${new Date(t).getDate()}.</span></header>${list.map(chip).join('') || '<p class="cl-none">–</p>'}<button type="button" class="cl-add" data-newat="${t}" aria-label="Termin am ${esc(longDay(t))} anlegen">${ico('plus', 14)}</button></section>`;
    }
    return h + '</div>';
  }
  function agendaHtml() {
    const start = startOfDay(Date.now()), end = addDays(start, 60), all = items(start, end); if (!all.length) return '<p class="tk-empty">Keine Termine in den nächsten 60 Tagen.</p>';
    let day = 0, h = '<div class="cl-agenda">';
    for (const it of all) { const dd = startOfDay(it.start); if (dd !== day) { day = dd; h += `<h4 class="tk-gh">${esc(longDay(dd))}${dd === start ? ' · Heute' : ''}</h4>`; } h += agendaRow(it); }
    return h + '</div>';
  }
  function agendaRow(it) {
    if (it.t === 'task') return `<button type="button" class="cl-ar task" data-task="${esc(it.c.card)}" data-troom="${esc(it.c.roomId)}"><span class="cl-time">fällig</span><span class="cl-tt">${ico('check', 14)} ${esc(it.c.title)}</span><small>${esc(it.c.room)}</small></button>`;
    const e = it.e; return `<button type="button" class="cl-ar ev" data-ev="${esc(e.id)}" data-start="${it.start}"><span class="cl-time">${e.allDay ? 'ganztägig' : hm(it.start) + (e.endAt ? ' – ' + hm(it.end) : '')}</span><span class="cl-tt">${esc(e.title)}${e.repeat !== 'none' ? ' ' + ico('rep', 13) : ''}</span><small>${esc(roomName(e.roomId))}${e.going && e.going.length ? ' · ' + e.going.length + ' Zusagen' : ''}</small></button>`;
  }
  function title() {
    const a = new Date(S.anchor);
    if (S.view === 'month') return MONTHS[a.getMonth()] + ' ' + a.getFullYear();
    if (S.view === 'week') { const s = monday(S.anchor), e = addDays(s, 6); return new Date(s).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) + ' – ' + new Date(e).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }); }
    return 'Nächste 60 Tage';
  }
  function render() {
    if (!S.open) return;
    el.innerHTML = `<div class="tk-top"><button type="button" class="tk-ib" data-a="close" aria-label="Schließen" title="Schließen (Esc)">${ico('x', 22)}</button><div class="tk-h"><b>Kalender</b><small>${esc(S.scope === 'room' ? roomName(typeof activeRoom !== 'undefined' ? activeRoom : '') : 'Alle Kanäle')}</small></div><div class="tk-views" role="tablist">${[['month', 'Monat'], ['week', 'Woche'], ['agenda', 'Agenda']].map(([v, l]) => `<button type="button" role="tab" data-view="${v}" class="${S.view === v ? 'on' : ''}"><span style="display:inline">${l}</span></button>`).join('')}</div><div class="tk-sp"></div><button type="button" class="tk-btn" data-a="icsin">.ics importieren</button><button type="button" class="tk-btn" data-a="icsout">.ics exportieren</button><button type="button" class="tk-btn primary" data-a="new">${ico('plus', 16)} Termin</button></div>
      <div class="cl-bar">${S.view !== 'agenda' ? `<button type="button" class="tk-ib" data-a="prev" aria-label="Zurück">${ico('left', 20)}</button><button type="button" class="tk-btn" data-a="today">Heute</button><button type="button" class="tk-ib" data-a="next" aria-label="Weiter">${ico('right', 20)}</button>` : ''}<b class="cl-title">${esc(title())}</b><div class="tk-sp"></div><label class="tk-chk"><input type="checkbox" data-a="tasks" ${S.showTasks ? 'checked' : ''}> Aufgaben</label><select data-a="scope" aria-label="Kanäle"><option value="room" ${S.scope === 'room' ? 'selected' : ''}>Dieser Kanal</option><option value="all" ${S.scope === 'all' ? 'selected' : ''}>Alle Kanäle</option></select></div>
      <div class="cl-body">${S.view === 'month' ? monthHtml() : S.view === 'week' ? weekHtml() : agendaHtml()}</div><div class="tk-sheet-wrap" hidden></div>`;
    if (S.day != null) daySheet(S.day); if (S.ev) eventSheet(S.ev.id, S.ev.start);
  }

  // ---------------- Blätter: Tag, Termin, Bearbeiten ----------------
  const wrap = () => el.querySelector('.tk-sheet-wrap');
  function sheet(html) { const w = wrap(); w.hidden = false; w.innerHTML = `<div class="tk-sheet">${html}</div>`; return w.firstChild; }
  function closeSheet() { S.day = null; S.ev = null; const w = wrap(); if (w) { w.hidden = true; w.innerHTML = ''; } }
  function daySheet(t) {
    S.day = t; S.ev = null; const list = items(t, addDays(t, 1));
    const s = sheet(`<div class="tk-sh-top"><b>${esc(longDay(t))}</b><div class="tk-sp"></div><button type="button" class="tk-btn primary" data-newat="${t}">${ico('plus', 16)} Termin</button><button type="button" class="tk-ib" data-a="closesheet" aria-label="Schließen">${ico('x', 22)}</button></div><div class="tk-sh-body">${list.length ? list.map(agendaRow).join('') : '<p class="tk-empty">Nichts geplant.</p>'}</div>`); void s;
  }
  function locText(e) { if (!e.location) return ''; if (e.location.type === 'text') return e.location.text; return 'Sprachkanal ' + roomName(e.location.roomId); }
  function eventSheet(id, start) {
    const e = evs().find(x => x.id === id); if (!e) { closeSheet(); return; } S.ev = { id, start }; S.day = null;
    const mineGoing = (e.going || []).includes(myId()), mineInt = (e.interested || []).includes(myId()), canEdit = e.by === myId() || (typeof me !== 'undefined' && me && me.role === 'admin');
    const who = ids => ids.map(i => (userOf(i) || {}).displayName || '?').join(', ');
    sheet(`<div class="tk-sh-top"><b>Termin</b><div class="tk-sp"></div>${canEdit ? `<button type="button" class="tk-ib" data-a="editev" aria-label="Bearbeiten" title="Bearbeiten">${ico('edit')}</button><button type="button" class="tk-ib danger" data-a="delev" aria-label="Löschen" title="Löschen">${ico('trash')}</button>` : ''}<button type="button" class="tk-ib" data-a="closesheet" aria-label="Schließen">${ico('x', 22)}</button></div>
      <div class="tk-sh-body"><h2 class="cl-et">${esc(e.title)}</h2><p class="cl-when">${esc(longDay(start))}<br>${e.allDay ? 'Ganztägig' : hm(start) + (e.endAt ? ' – ' + hm(start + (e.endAt - e.at)) + ' Uhr' : ' Uhr')}${e.repeat !== 'none' ? '<br>' + ico('rep', 14) + ' ' + (e.repeat === 'daily' ? 'Täglich' : 'Wöchentlich') : ''}</p>
      ${locText(e) ? `<p>${ico('pin', 15)} ${esc(locText(e))}</p>` : ''}<p class="tk-muted">Kanal: ${esc(roomName(e.roomId))} · von ${esc((userOf(e.by) || {}).displayName || '?')}</p>${e.description ? `<p class="cl-desc">${esc(e.description)}</p>` : ''}
      <div class="tk-chips"><button type="button" class="tk-chip ${mineGoing ? 'on' : ''}" data-rsvp="going" aria-pressed="${mineGoing}">Ich komme</button><button type="button" class="tk-chip ${mineInt ? 'on' : ''}" data-rsvp="interested" aria-pressed="${mineInt}">Interessiert</button>${mineGoing || mineInt ? '<button type="button" class="tk-chip ghost" data-rsvp="none">Zurückziehen</button>' : ''}</div>
      ${(e.going || []).length ? `<p><b>Zusagen (${e.going.length}):</b> ${esc(who(e.going))}</p>` : ''}${(e.interested || []).length ? `<p><b>Interessiert (${e.interested.length}):</b> ${esc(who(e.interested))}</p>` : ''}</div>`);
  }
  function editSheet(id, preset) {
    const e = id ? evs().find(x => x.id === id) : null, base = e ? e.at : (preset || Date.now() + 3600e3), dt = new Date(base);
    const pad = n => String(n).padStart(2, '0'), voices = (typeof rooms !== 'undefined' ? rooms : []).filter(r => r.voice || r.type === 'voice');
    const room = e ? e.roomId : (typeof activeRoom !== 'undefined' ? activeRoom : '');
    const hh = e && e.endAt ? new Date(e.endAt) : null;
    sheet(`<div class="tk-sh-top"><b>${e ? 'Termin bearbeiten' : 'Neuer Termin'}</b><div class="tk-sp"></div><button type="button" class="tk-ib" data-a="closesheet" aria-label="Schließen">${ico('x', 22)}</button></div>
      <form class="tk-sh-body" data-evform><input class="tk-ti" name="title" value="${esc(e ? e.title : '')}" maxlength="80" placeholder="Titel" required aria-label="Titel" ${e ? '' : 'autofocus'}>
      <div class="tk-row"><label class="tk-l">Datum<input type="date" name="date" value="${ymd(base)}" required></label><label class="tk-l">Beginn<input type="time" name="from" value="${pad(dt.getHours())}:${pad(dt.getMinutes())}" required></label></div><label class="tk-chk"><input type="checkbox" name="allDay" ${e && e.allDay ? 'checked' : ''}> Ganztägiger Termin</label>
      <div class="tk-row"><label class="tk-l">Ende (optional)<input type="time" name="to" value="${hh ? pad(hh.getHours()) + ':' + pad(hh.getMinutes()) : ''}"></label><label class="tk-l">Wiederholung<select name="repeat"><option value="none" ${!e || e.repeat === 'none' ? 'selected' : ''}>Keine</option><option value="daily" ${e && e.repeat === 'daily' ? 'selected' : ''}>Täglich</option><option value="weekly" ${e && e.repeat === 'weekly' ? 'selected' : ''}>Wöchentlich</option></select></label></div>
      <label class="tk-l">Ort<input name="place" maxlength="60" value="${esc(e && e.location && e.location.type === 'text' ? e.location.text : '')}" placeholder="z. B. Aula, Raum 12 oder leer lassen"></label>
      ${voices.length ? `<label class="tk-l">oder Sprachkanal<select name="voice"><option value="">–</option>${voices.map(v => `<option value="${esc(v.id)}" ${e && e.location && e.location.type === 'voice' && e.location.roomId === v.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>` : ''}
      <label class="tk-l">Beschreibung<textarea name="desc" rows="3" maxlength="300" placeholder="Worum geht es?">${esc(e ? e.description : '')}</textarea></label>
      ${e ? '' : `<label class="tk-l">Kanal<select name="room">${(typeof rooms !== 'undefined' ? rooms : []).filter(r => !r.dm).map(r => `<option value="${esc(r.id)}" ${r.id === room ? 'selected' : ''}>${esc(roomName(r.id))}</option>`).join('')}</select></label>`}
      <p class="cl-err" role="alert"></p><button class="tk-btn primary" type="submit">${e ? 'Speichern' : 'Termin anlegen'}</button></form>`);
    const f = wrap().querySelector('[data-evform]');
    f.onsubmit = ev => {
      ev.preventDefault(); const v = Object.fromEntries(new FormData(f)), at = new Date(v.date + 'T' + v.from).getTime(), err = f.querySelector('.cl-err');
      if (!(at > Date.now())) { err.textContent = 'Der Termin muss in der Zukunft liegen.'; return; }
      let endAt = 0; if (v.to) { endAt = new Date(v.date + 'T' + v.to).getTime(); if (endAt <= at) endAt += DAY; if (endAt - at > 7 * DAY) { err.textContent = 'Ein Termin darf höchstens 7 Tage dauern.'; return; } }
      const location = v.voice ? { type: 'voice', roomId: v.voice } : v.place ? { type: 'text', text: v.place } : null;
      const body = { title: v.title.trim(), at, endAt, allDay: !!v.allDay, repeat: v.repeat, description: v.desc || '', location };
      if (e) send({ type: 'eventUpdate', id: e.id, ...body }); else send({ type: 'event', roomId: v.room || room, ...body });
      closeSheet(); setTimeout(render, 400);
    };
  }

  const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const icsDate = t => { const x = new Date(t); return x.getUTCFullYear() + String(x.getUTCMonth() + 1).padStart(2, '0') + String(x.getUTCDate()).padStart(2, '0') + 'T' + String(x.getUTCHours()).padStart(2, '0') + String(x.getUTCMinutes()).padStart(2, '0') + String(x.getUTCSeconds()).padStart(2, '0') + 'Z'; };
  function exportIcs() {
    const list = evs().filter(e => S.scope === 'all' || e.roomId === activeRoom), lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Offline Chat//Kalender//DE', 'CALSCALE:GREGORIAN'];
    for (const e of list) { lines.push('BEGIN:VEVENT', 'UID:' + e.id + '@offline-chat', 'DTSTAMP:' + icsDate(Date.now())); if (e.allDay) lines.push('DTSTART;VALUE=DATE:' + ymd(e.at).replace(/-/g, ''), 'DTEND;VALUE=DATE:' + ymd(e.endAt || e.at + DAY).replace(/-/g, '')); else { lines.push('DTSTART:' + icsDate(e.at)); if (e.endAt) lines.push('DTEND:' + icsDate(e.endAt)); } lines.push('SUMMARY:' + icsEsc(e.title)); if (e.description) lines.push('DESCRIPTION:' + icsEsc(e.description)); if (e.location?.type === 'text') lines.push('LOCATION:' + icsEsc(e.location.text)); if (e.repeat === 'daily') lines.push('RRULE:FREQ=DAILY'); if (e.repeat === 'weekly') lines.push('RRULE:FREQ=WEEKLY'); lines.push('END:VEVENT'); }
    lines.push('END:VCALENDAR'); const a = d.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' })); a.download = 'offline-chat-kalender.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const unfold = s => s.replace(/\r?\n[ \t]/g, '');
  function parseIcs(text) {
    const events = [], blocks = unfold(text).split(/BEGIN:VEVENT\r?\n/i).slice(1); for (const b of blocks.slice(0, 100)) { const get = n => { const m = b.match(new RegExp('^' + n + '(?:;[^:]*)?:(.*)$', 'mi')); return m ? m[1].replace(/\\n/g, '\n').replace(/\\([,;\\])/g, '$1').trim() : ''; }; const raw = get('DTSTART'), title = get('SUMMARY'); if (!raw || !title) continue; const allDay = /^\d{8}$/.test(raw), date = allDay ? new Date(+raw.slice(0,4), +raw.slice(4,6)-1, +raw.slice(6,8)).getTime() : Date.parse(raw.replace(/(\d{8})T(\d{6})Z?/, '$1T$2Z')); if (!Number.isFinite(date)) continue; const rr = get('RRULE'), endRaw = get('DTEND'), end = endRaw ? (allDay ? new Date(+endRaw.slice(0,4), +endRaw.slice(4,6)-1, +endRaw.slice(6,8)).getTime() : Date.parse(endRaw.replace(/(\d{8})T(\d{6})Z?/, '$1T$2Z'))) : 0; events.push({ title: title.slice(0,80), at: date, endAt: Number.isFinite(end) ? end : 0, allDay, description: get('DESCRIPTION').slice(0,300), location: get('LOCATION') ? { type:'text', text:get('LOCATION').slice(0,60) } : null, repeat: /FREQ=DAILY/i.test(rr) ? 'daily' : /FREQ=WEEKLY/i.test(rr) ? 'weekly' : 'none' }); } return events;
  }
  function importIcs() { const room = typeof activeRoom !== 'undefined' ? activeRoom : ''; if (!room) return; const input = d.createElement('input'); input.type = 'file'; input.accept = '.ics,text/calendar'; input.onchange = async () => { const file = input.files && input.files[0]; if (!file || file.size > 1024 * 1024) return; const entries = parseIcs(await file.text()).filter(e => e.at > Date.now()); if (!entries.length) { alert('Keine zukünftigen Termine in dieser Datei gefunden.'); return; } if (!confirm(entries.length + ' Termin(e) in diesen Kanal importieren?')) return; for (const e of entries) send({ type:'event', roomId:room, ...e }); setTimeout(render, 500); }; input.click(); }

  // ---------------- Bedienung ----------------
  function open() {
    if (!S.open) { el = d.createElement('div'); el.className = 'tk cl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Kalender'); d.body.append(el); d.documentElement.classList.add('vw-lock'); S.open = true; bind(); }
    S.anchor = startOfDay(Date.now()); S.day = null; S.ev = null; loadDue(); render();
  }
  function close() { if (!S.open) return; el.remove(); el = null; S.open = false; d.documentElement.classList.remove('vw-lock'); d.removeEventListener('keydown', onKey, true); }
  async function loadDue() { try { const r = await fetch('/api/tasks/due'); if (r.ok) { S.due = (await r.json()).cards || []; render(); } } catch {} }
  const onKey = e => { if (!S.open) return; if (d.querySelector('.modal:not(.hidden)') || d.getElementById('sh-quick') || d.querySelector('.tk:not(.cl)')) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!wrap().hidden) closeSheet(); else close(); } else if (!/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName)) { if (e.key === 'ArrowLeft') nav(-1); else if (e.key === 'ArrowRight') nav(1); else if (e.key === 't' || e.key === 'T') { S.anchor = startOfDay(Date.now()); render(); } } };
  function nav(n) { const a = new Date(S.anchor); if (S.view === 'month') S.anchor = new Date(a.getFullYear(), a.getMonth() + n, 1).getTime(); else if (S.view === 'week') S.anchor = addDays(S.anchor, 7 * n); render(); }
  function bind() {
    d.addEventListener('keydown', onKey, true);
    el.addEventListener('click', e => {
      const t = e.target, a = t.closest('[data-a]'), v = t.closest('[data-view]');
      if (v) { S.view = v.dataset.view; render(); return; }
      if (a) { const x = a.dataset.a; if (x === 'close') close(); else if (x === 'prev') nav(-1); else if (x === 'next') nav(1); else if (x === 'today') { S.anchor = startOfDay(Date.now()); render(); } else if (x === 'new') editSheet(null); else if (x === 'icsout') exportIcs(); else if (x === 'icsin') importIcs(); else if (x === 'closesheet') closeSheet();
        else if (x === 'editev' && S.ev) editSheet(S.ev.id); else if (x === 'delev' && S.ev) { const ev = evs().find(z => z.id === S.ev.id); if (ev && confirm('Termin „' + ev.title + '“ löschen?' + (ev.repeat !== 'none' ? ' Die ganze Serie wird gelöscht.' : ''))) { send({ type: 'eventDelete', id: ev.id }); closeSheet(); setTimeout(render, 400); } }
        return; }
      const ne = t.closest('[data-newat]'); if (ne) { const base = new Date(+ne.dataset.newat); const now = new Date(); base.setHours(Math.max(8, now.getHours() + 1), 0, 0, 0); editSheet(null, base.getTime() > Date.now() ? base.getTime() : Date.now() + 3600e3); return; }
      const ev = t.closest('[data-ev]'); if (ev) { e.stopPropagation(); eventSheet(ev.dataset.ev, +ev.dataset.start); return; }
      const tk = t.closest('[data-task]'); if (tk) { close(); if (g.OCTasks) g.OCTasks.open(tk.dataset.troom, tk.dataset.task); return; }
      const rs = t.closest('[data-rsvp]'); if (rs && S.ev) { send({ type: 'eventRsvp', id: S.ev.id, status: rs.dataset.rsvp }); setTimeout(() => eventSheet(S.ev.id, S.ev.start), 350); return; }
      const dy = t.closest('[data-day]'); if (dy) { daySheet(+dy.dataset.day); return; }
      if (t.classList.contains('tk-sheet-wrap')) closeSheet();
    });
    el.addEventListener('change', e => { const t = e.target; if (t.dataset.a === 'scope') { S.scope = t.value; render(); } else if (t.dataset.a === 'tasks') { S.showTasks = t.checked; render(); } });
    el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.day && e.target.classList.contains('cl-day')) { e.preventDefault(); daySheet(+e.target.dataset.day); } });
  }
  function wire() {
    g.OCCal = { open, close, state: S };
    g.openCal = open;
    g.addEventListener('oc-tasks', () => { if (S.open) loadDue(); });
    const prev = g.extrasEvent; g.extrasEvent = function (m) { if (m && (m.type === 'events' || m.type === 'eventReminders') && S.open) setTimeout(render, 60); return prev ? prev.apply(this, arguments) : false; };
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', wire); else wire();
})(window);
