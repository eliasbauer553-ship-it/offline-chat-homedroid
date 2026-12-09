// Konto und Sicherheit (7.6): Passwort ändern, aktive Sitzungen anzeigen und beenden.
(function () {
  const prefs = $('#prefs-btn'); if (!prefs) return;
  const prev = prefs.onclick;
  prefs.onclick = function () {
    prev.call(this);
    $('#modal-body').insertAdjacentHTML('beforeend', '<h3 class="mini-h">Konto und Sicherheit</h3><button type="button" class="secondary full" id="sec-pw">Passwort ändern …</button><button type="button" class="secondary full" id="sec-sessions">Angemeldete Geräte …</button><button type="button" class="secondary full" id="sec-export">Meine Daten exportieren</button><button type="button" class="secondary full" id="sec-tour">Rundgang erneut starten</button><button type="button" class="danger full" id="sec-delete">Konto löschen …</button><p class="tiny muted">Der Export enthält dein Profil, eigene Nachrichten, Entwürfe, Aufgaben, Termine und Dateimetadaten – nie Passwort- oder Sitzungstoken.</p>');
    $('#sec-pw').onclick = passwordDialog; $('#sec-sessions').onclick = sessionsDialog; $('#sec-export').onclick = () => { const a=document.createElement('a'); a.href='/api/account/export'; a.download='offline-chat-meine-daten.json'; document.body.append(a); a.click(); a.remove(); }; $('#sec-tour').onclick=()=>window.OCOnboarding?.open();$('#sec-delete').onclick=deleteAccountDialog;
  };
  async function call(path, method, body) {
    const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Fehler ' + r.status); return d;
  }
  function passwordDialog() {
    openModal('Passwort ändern', `<form id="pw-form" autocomplete="on">
      <label>Aktuelles Passwort<input id="pw-cur" type="password" autocomplete="current-password" required></label>
      <label>Neues Passwort (mindestens 10 Zeichen)<input id="pw-new" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></label>
      <label>Neues Passwort wiederholen<input id="pw-new2" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></label>
      <label class="check"><input type="checkbox" id="pw-show"> Passwörter anzeigen</label>
      <p id="pw-hint" class="tiny muted"></p>
      <p class="tiny muted">Alle anderen angemeldeten Geräte werden dabei abgemeldet. Dieses Gerät bleibt angemeldet.</p>
      <div class="modal-actions"><button class="primary" type="submit">Passwort ändern</button></div></form>`);
    const f = $('#pw-form'), hint = $('#pw-hint');
    $('#pw-show').onchange = e => f.querySelectorAll('input[type=password],input[data-pw]').forEach(i => { i.type = e.target.checked ? 'text' : 'password'; i.dataset.pw = 1; });
    const strength = () => { const p = $('#pw-new').value; const s = (p.length >= 14) + /[a-z]/.test(p) + /[A-Z]/.test(p) + /\d/.test(p) + /[^\w\s]/.test(p); hint.textContent = p ? (p.length < 10 ? 'Noch ' + (10 - p.length) + ' Zeichen bis zum Minimum.' : s >= 4 ? 'Starkes Passwort.' : 'Okay. Mit Zahlen, Sonderzeichen oder mehr Länge wird es stärker.') : ''; };
    $('#pw-new').oninput = strength;
    f.onsubmit = async e => {
      e.preventDefault(); e.stopImmediatePropagation();
      if ($('#pw-new').value !== $('#pw-new2').value) return toast('Die neuen Passwörter sind nicht gleich.');
      try { const d = await call('/api/password', 'POST', { current: $('#pw-cur').value, next: $('#pw-new').value }); closeModal(); toast('Passwort geändert' + (d.loggedOut ? ' · ' + d.loggedOut + ' andere' + (d.loggedOut === 1 ? 's Gerät' : ' Geräte') + ' abgemeldet' : '') + '.'); }
      catch (err) { toast(err.message); }
    };
  }
  function deleteAccountDialog() {
    openModal('Konto endgültig löschen', `<form id="delete-account-form" autocomplete="off"><p class="notice">Das entfernt dein Profil, eigene Nachrichten, hochgeladene Dateien, Entwürfe, Aufgaben, Termine, Sitzungen und soziale Verbindungen dauerhaft. Ein Datenexport vorher wird empfohlen.</p><label>Aktuelles Passwort<input id="delete-account-password" type="password" autocomplete="current-password" required></label><label>Tippe <b>KONTO LÖSCHEN</b> zur Bestätigung<input id="delete-account-confirm" maxlength="20" required></label><div class="modal-actions"><button type="submit" class="danger">Konto endgültig löschen</button></div></form>`);
    $('#delete-account-form').onsubmit=async e=>{e.preventDefault();try{await call('/api/account/delete','POST',{password:$('#delete-account-password').value,confirmation:$('#delete-account-confirm').value});location.assign('/');}catch(err){toast(err.message)}};
  }
  const ago = t => { if (!t) return 'unbekannt'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min.' : m < 1440 ? 'vor ' + Math.round(m / 60) + ' Std.' : 'vor ' + Math.round(m / 1440) + ' Tg.'; };
  async function sessionsDialog() {
    openModal('Angemeldete Geräte', '<p class="muted">Lade …</p>');
    const paint = async () => {
      let d; try { d = await call('/api/sessions', 'GET'); } catch (e) { $('#modal-body').innerHTML = '<p class="muted">' + esc(e.message) + '</p>'; return; }
      const others = d.sessions.filter(s => !s.current).length;
      $('#modal-body').innerHTML = `<p class="tiny muted">Hier siehst du, wo du angemeldet bist. Beende Geräte, die du nicht mehr nutzt oder nicht kennst.</p>` +
        d.sessions.map(s => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line,#0002)"><div class="grow"><b>${esc(s.device)}</b>${s.current ? ' <span class="tiny" style="color:#23a559">· dieses Gerät</span>' : ''}<br><span class="tiny muted">${esc(s.ip)} · zuletzt aktiv ${ago(s.seen)} · angemeldet ${ago(s.created)}</span></div>${s.current ? '' : `<button type="button" class="secondary" data-end="${esc(s.id)}">Beenden</button>`}</div>`).join('') +
        (others ? '<button type="button" class="secondary full" id="sec-others">Alle anderen Geräte abmelden</button>' : '<p class="tiny muted">Keine weiteren Geräte angemeldet.</p>');
      $('#modal-body').querySelectorAll('[data-end]').forEach(b => b.onclick = async () => { try { await call('/api/sessions/revoke', 'POST', { id: b.dataset.end }); paint(); } catch (e) { toast(e.message); } });
      const o = $('#sec-others'); if (o) o.onclick = async () => { if (!confirm('Alle anderen Geräte abmelden?')) return; try { const r = await call('/api/sessions/revoke-others', 'POST', {}); toast(r.revoked + ' Gerät(e) abgemeldet.'); paint(); } catch (e) { toast(e.message); } };
    };
    paint();
  }
})();
