const P={search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',pin:'<path d="M12 17v5M9 3h6l-1 7 3 3v2H7v-2l3-3z"/>',clip:'<path d="m21 12-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8L13.5 4a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6L15 7.6"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2.2.6 3.5 2.4 3.5 5.5"/>',bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14a4.5 4.5 0 0 0 8 0M9 9.5h.01M15 9.5h.01"/>',plus:'<path d="M12 5v14M5 12h14"/>',send:'<path d="m22 2-7 20-4-9-9-4zM22 2 11 13"/>',poll:'<path d="M5 21V10M12 21V3M19 21v-7"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',logout:'<path d="M9 21H5V3h4M16 17l5-5-5-5M21 12H9"/>',home:'<path d="m3 11 9-8 9 8M5 10v10h14V10"/>',moon:'<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',download:'<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',reply:'<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v3"/>',edit:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',trash:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',chat:'<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z"/>',key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',ban:'<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',down:'<path d="M12 5v14M5 12l7 7 7-7"/>',file:'<path d="M14 3H6v18h12V7zM14 3v4h4"/>',notes:'<path d="M5 3h11l3 3v15H5zM9 9h6M9 13h6M9 17h4"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',shield:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'};
Object.assign(P,{left:'<path d="M15 5l-7 7 7 7"/>',right:'<path d="M9 5l7 7-7 7"/>',forward:'<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',check:'<path d="M5 12l5 5 9-10"/>',refresh:'<path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5"/>',full:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',logo:'<path d="M12 2.5 21.5 12 12 21.5 2.5 12z"/><path d="M12 8l4 4-4 4-4-4z"/>'});
function I(n,s=20){return `<svg class="ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n]||''}</svg>`}
const $=s=>document.querySelector(s);
let authMode='login', me=null, rooms=[], users=[], messages=[], polls=[], files=[], activeRoom=null, ws=null, retry=1000, currentThread=null, online=0, notifyReady=false, pushEnabled=false;
const auth=$('#auth'), app=$('#app'), msgList=$('#message-list');
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2400)}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function fmt(t){return new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}
async function api(url,opts={}){const r=await fetch(url,{...opts,headers:{'Content-Type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Anfrage fehlgeschlagen');return d}
function showAuth(){auth.classList.remove('hidden');app.classList.add('hidden')}
function showApp(){auth.classList.add('hidden');app.classList.remove('hidden');window.OCOnboarding?.check?.()}
function setAuthMode(mode){authMode=mode;document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.auth===mode));$('#display-wrap').classList.toggle('hidden',mode!=='register');$('#auth-submit').textContent=mode==='login'?'Anmelden':'Konto erstellen';$('#auth-error').textContent=''}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>setAuthMode(b.dataset.auth));
$('#auth-form').onsubmit=async e=>{e.preventDefault();$('#auth-error').textContent='';try{const d=await api('/api/'+(authMode==='login'?'login':'register'),{method:'POST',body:JSON.stringify({username:$('#username').value,password:$('#password').value,displayName:$('#display-name').value})});me=d.user;await startApp()}catch(err){$('#auth-error').textContent=err.message}};
async function boot(){try{const d=await api('/api/me');me=d.user;await startApp()}catch{showAuth()}}
async function startApp(){showApp();connect();if('serviceWorker'in navigator){navigator.serviceWorker.getRegistration().then(r=>r?.pushManager?.getSubscription()).then(sub=>{pushEnabled=!!sub}).catch(()=>{})}try{const d=await api('/api/me');users=d.users;rooms=d.rooms;renderMembers();renderRooms();updateProfile()}catch{}}
function connect(){if(ws)try{ws.close()}catch{};const proto=location.protocol==='https:'?'wss':'ws';ws=new WebSocket(`${proto}://${location.host}`);$('#connection-state').textContent='Verbinde …';
ws.onopen=()=>{retry=1000;$('#connection-state').textContent='Verbunden';$('#connection-state').style.color='var(--green)'};
ws.onmessage=function(e){if(this!==ws)return;let d;try{d=JSON.parse(e.data)}catch{return}if(window.extrasEvent&&window.extrasEvent(d))return;handleEvent(d)};
ws.onclose=function(ev){if(ev&&ev.code===4000){location.reload();return}if(!me||this!==ws)return;$('#connection-state').textContent='Getrennt · erneuter Versuch';$('#connection-state').style.color='var(--danger)';setTimeout(()=>{if(me)connect()},retry);retry=Math.min(retry*1.8,15000)};
ws.onerror=function(){try{this.close()}catch{}}}
function emit(o){if(ws?.readyState===1){ws.send(JSON.stringify(o));return true}toast('Keine Serververbindung – bitte erneut versuchen.');return false}
function handleEvent(d){
 if(d.type==='init'){me=d.user;rooms=d.rooms;users=d.users;messages=d.messages;files=d.files;polls=d.polls;const requestedRoom=new URLSearchParams(location.search).get('room');activeRoom=(requestedRoom&&rooms.some(r=>r.id===requestedRoom)?requestedRoom:activeRoom)||rooms[0]?.id;renderAll()}
 if(d.type==='message'){if(!messages.some(x=>x.id===d.message.id))messages.push(d.message);if(d.message.roomId===activeRoom)renderMessages(true);if(d.message.userId!==me.id&&document.hidden&&!pushEnabled)notifyLocally(d.message);if(d.message.userId!==me.id)OCCAPS.alertMessage(d.message)}
 if(d.type==='updateMessage'){const i=messages.findIndex(x=>x.id===d.message.id);if(i>=0)messages[i]=d.message;renderMessages()}
 if(d.type==='deleteMessages'){messages=messages.filter(m=>!d.ids.includes(m.id));renderMessages()}
 if(d.type==='poll'){polls.push(d.poll);if(d.poll.roomId===activeRoom)renderMessages(true)}
 if(d.type==='updatePoll'){const i=polls.findIndex(x=>x.id===d.poll.id);if(i>=0)polls[i]=d.poll;renderMessages()}
 if(d.type==='file'){if(!files.some(f=>f.id===d.file.id))files.push(d.file);if(d.file.roomId===activeRoom){toast('Datei geteilt: '+d.file.name);}}
 if(d.type==='rooms'){rooms=d.rooms;renderRooms()}
 if(d.type==='users'){users=d.users;renderMembers();updateProfile()}
 if(d.type==='presence'){online=d.online;$('#online-count').textContent=online;renderMembers()}
}
function renderAll(){renderRooms();renderMembers();updateProfile();renderMessages()}
function updateProfile(){if(!me)return;$('#my-name').textContent=me.displayName;$('#my-role').textContent=me.role==='admin'?'Administrator':me.role==='moderator'?'Moderator':'Mitglied';$('#my-avatar').textContent=(me.displayName||'?').slice(0,1).toUpperCase();$('#my-avatar').style.background=me.color||'var(--accent)'}
function renderRooms(){const list=$('#room-list'),rail=$('#rail-rooms');list.innerHTML='';rail.innerHTML='';rooms.forEach(r=>{const el=document.createElement('div');el.className='room-item'+(r.id===activeRoom?' active':'');el.innerHTML=`<span class="hash">#</span><span class="room-name">${esc(r.name)}</span>`;el.onclick=()=>selectRoom(r.id);list.append(el);const b=document.createElement('button');b.className='rail-btn';b.textContent='#';b.title=r.name;b.onclick=()=>selectRoom(r.id);rail.append(b)});const r=rooms.find(x=>x.id===activeRoom)||rooms[0];if(r){$('#channel-name').textContent=r.name;$('#channel-desc').textContent=r.description||'Lokaler Textkanal';$('#message-input').placeholder='Nachricht an #'+r.name}}
function selectRoom(id){activeRoom=id;currentThread=null;$('#thread-banner').classList.add('hidden');renderRooms();renderMessages();$('#channel-sidebar').classList.remove('open')}
function renderMembers(){$('#online-count').textContent=online||0;$('#member-list').innerHTML=users.map(u=>`<div class="member ${u.id===me?.id?'online':''}"><div class="avatar" style="background:${esc(u.color||'#6478d0')}">${esc((u.displayName||'?')[0].toUpperCase())}</div><span>${esc(u.displayName)}${u.id===me?.id?' (du)':''}</span></div>`).join('');if($('#detail-title')?.textContent==='Mitglieder')renderMemberDetails()}
function renderMessages(scroll=false){if(!activeRoom)return;const nearBottom=msgList.scrollHeight-msgList.scrollTop-msgList.clientHeight<100;const roomMsgs=messages.filter(m=>m.roomId===activeRoom&&(!currentThread? !m.parentId : (m.id===currentThread||m.parentId===currentThread)));const roomPolls=polls.filter(p=>p.roomId===activeRoom);msgList.innerHTML='';if(!roomMsgs.length&&!roomPolls.length){msgList.innerHTML='<div class="welcome"><div class="welcome-icon">#</div><h2>Dieser Raum ist noch ruhig.</h2><p>Starte die Unterhaltung mit einer Nachricht.</p></div>'}
 const combined=[...roomMsgs.map(m=>({kind:'message',time:m.createdAt,data:m})),...roomPolls.map(p=>({kind:'poll',time:p.createdAt,data:p}))].sort((a,b)=>a.time-b.time);
 for(const item of combined){if(item.kind==='message')msgList.append(renderMessage(item.data));else msgList.append(renderPoll(item.data))}
 if(scroll||nearBottom)msgList.scrollTop=msgList.scrollHeight}
function renderMessage(m){const u=users.find(x=>x.id===m.userId)||{displayName:m.author||'Unbekannt',color:'#6478d0'};const el=document.createElement('article');el.className='message';const reactions=m.reactions||{};el.innerHTML=`<div class="avatar" style="background:${esc(u.color)}">${esc((u.displayName||'?')[0].toUpperCase())}</div><div class="message-body"><div class="message-meta"><strong>${esc(u.displayName)}</strong><time>${fmt(m.createdAt)}</time>${m.pinned?`<span class="pinned-mark">${I('pin',12)} angeheftet</span>`:''}</div><div class="message-text">${esc(m.text)}</div><div class="reactions">${Object.entries(reactions).filter(([e,a])=>a.length).map(([e,a])=>`<button class="reaction ${a.includes(me.id)?'mine':''}" data-react="${esc(e)}">${esc(e)} ${a.length}</button>`).join('')}</div><div class="message-actions"><button class="mini-btn" data-reply>${I('reply',14)} Antworten</button><button class="mini-btn" data-emoji>${I('smile',14)} Reaktion</button>${me.role!=='member'?`<button class="mini-btn" data-pin>${I('pin',14)} ${m.pinned?'Loslösen':'Anheften'}</button>`:''}${(m.userId===me.id||me.role==='admin')?`<button class="mini-btn" data-delete>${I('trash',14)} Löschen</button>`:''}</div></div>`;
 el.querySelector('[data-reply]').onclick=()=>{currentThread=m.id;$('#thread-banner').innerHTML='Thread geöffnet · <button type="button" id="thread-close" class="mini-btn">Zurück zum Kanal</button>';$('#thread-banner').classList.remove('hidden');$('#thread-close').onclick=()=>{currentThread=null;$('#thread-banner').classList.add('hidden');renderMessages()};renderMessages();$('#message-input').focus()};
 el.querySelector('[data-emoji]').onclick=()=>{const emoji=prompt('Emoji eingeben (z. B. 👍 ❤️ 😂):');if(emoji)emit({type:'reaction',messageId:m.id,emoji})};
 el.querySelectorAll('[data-react]').forEach(b=>b.onclick=()=>emit({type:'reaction',messageId:m.id,emoji:b.dataset.react}));
 el.querySelector('[data-quote]').onclick=()=>setReply(m);el.querySelector('[data-fwd]')?.addEventListener('click',()=>forwardMsg(m));el.querySelector('[data-hist]')?.addEventListener('click',()=>showHist(m));el.querySelector('.reply-quote')?.addEventListener('click',()=>jumpTo(m.replyTo));
 el.querySelector('[data-pin]')?.addEventListener('click',()=>emit({type:'pin',messageId:m.id}));
 el.querySelector('[data-delete]')?.addEventListener('click',()=>{if(confirm('Nachricht und zugehörige Antworten wirklich löschen?'))emit({type:'deleteMessage',messageId:m.id})});
 return el}
function renderPoll(p){const el=document.createElement('article');el.className='message';const total=p.options.reduce((n,o)=>n+o.votes.length,0);el.innerHTML=`<div class="avatar">${I('poll',18)}</div><div class="message-body"><div class="message-meta"><strong>${esc(users.find(u=>u.id===p.userId)?.displayName||'Umfrage')}</strong><time>${fmt(p.createdAt)}</time></div><div class="poll-card"><strong>${esc(p.question)}</strong>${p.options.map(o=>{const n=o.votes.length,pct=total?Math.round(n/total*100):0;return `<button class="poll-option" data-option="${o.id}">${esc(o.label)} <small> · ${n} Stimme(n), ${pct}%</small><div class="poll-bar" style="width:${pct}%"></div></button>`}).join('')}</div></div>`;el.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>emit({type:'vote',pollId:p.id,optionId:b.dataset.option}));return el}
$('#composer').onsubmit=e=>{e.preventDefault();const input=$('#message-input'),text=input.value.trim();if(!text)return;if(!emit({type:'message',roomId:activeRoom,text,parentId:currentThread}))return;input.value='';input.style.height='auto';};
$('#message-input').addEventListener('input',e=>{e.target.style.height='auto';e.target.style.height=Math.min(e.target.scrollHeight,140)+'px'});
$('#attach').onclick=()=>$('#file-input').click();
$('#file-input').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>25*1024*1024){toast('Maximal 25 MB pro Datei.');return}try{const r=await fetch(`/api/upload?room=${encodeURIComponent(activeRoom)}&name=${encodeURIComponent(f.name)}`,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f});const d=await r.json();if(!r.ok)throw Error(d.error);toast('Datei erfolgreich geteilt.');files.push(d.file)}catch(err){toast(err.message)}e.target.value=''};
function openModal(title,html,onSubmit){$('#modal-title').textContent=title;$('#modal-body').innerHTML=html;$('#modal').classList.remove('hidden');$('#modal-close').onclick=closeModal;$('#modal-body').querySelector('form')?.addEventListener('submit',async e=>{e.preventDefault();try{await onSubmit(e);closeModal()}catch(err){toast(err.message)}})}
function closeModal(){$('#modal').classList.add('hidden')}
$('#modal').onclick=e=>{if(e.target.id==='modal')closeModal()};document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeModal();$('#detail-sidebar').classList.remove('open');$('#channel-sidebar').classList.remove('open')}});
$('#add-room').onclick=()=>openModal('Neuen Kanal erstellen',`<form><label>Kanalname<input name="name" required minlength="2" maxlength="32" placeholder="z. B. projektplanung"></label><label>Beschreibung<input name="description" maxlength="120" placeholder="Worum geht es hier?"></label><div class="modal-actions"><button type="button" class="secondary" onclick="document.querySelector('#modal').classList.add('hidden')">Abbrechen</button><button class="primary">Erstellen</button></div></form>`,async e=>{const f=e.target;await api('/api/rooms',{method:'POST',body:JSON.stringify({name:f.name.value,description:f.description.value})})});
$('#poll-open').onclick=()=>openModal('Umfrage erstellen',`<form><label>Frage<input name="question" required maxlength="180" placeholder="Was sollen wir entscheiden?"></label><label>Antwortmöglichkeiten<textarea name="options" rows="4" placeholder="Eine Option pro Zeile" required></textarea></label><div class="modal-actions"><button type="button" class="secondary" onclick="document.querySelector('#modal').classList.add('hidden')">Abbrechen</button><button class="primary">Umfrage starten</button></div></form>`,async e=>{const f=e.target;emit({type:'poll',roomId:activeRoom,question:f.question.value,options:f.options.value.split('\n').map(x=>x.trim()).filter(Boolean)})});
$('#edit-profile').onclick=()=>openModal('Profil bearbeiten',`<form><label>Anzeigename<input name="displayName" maxlength="32" value="${esc(me.displayName)}" required></label><label>Über mich<textarea name="bio" maxlength="160" rows="3">${esc(me.bio||'')}</textarea></label><label>Profilfarbe<input name="color" type="color" value="${esc(me.color||'#6478d0')}"></label><div class="modal-actions"><button class="primary">Speichern</button></div></form>`,async e=>{const f=e.target;const d=await api('/api/profile',{method:'POST',body:JSON.stringify({displayName:f.displayName.value,bio:f.bio.value,color:f.color.value})});me=d.user;updateProfile()});
$('#logout').onclick=async()=>{try{const reg=await navigator.serviceWorker?.getRegistration();const sub=await reg?.pushManager?.getSubscription();if(sub)await api('/api/push/unsubscribe',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint})})}catch{};try{await api('/api/logout',{method:'POST',body:'{}'})}catch{};if(ws)ws.close();me=null;rooms=[];users=[];messages=[];polls=[];files=[];activeRoom=null;showAuth()};
$('#theme-toggle').onclick=()=>{document.body.classList.toggle('light');localStorage.setItem('offline-theme',document.body.classList.contains('light')?'light':'dark')};
if(localStorage.getItem('offline-theme')==='light')document.body.classList.add('light');
$('#home-room').onclick=()=>{if(rooms[0])selectRoom(rooms[0].id)};
$('#mobile-menu').onclick=()=>$('#channel-sidebar').classList.toggle('open');
$('#members-toggle').onclick=()=>{if($('#detail-sidebar').classList.contains('open')&&$('#detail-title').textContent==='Mitglieder'){$('#detail-sidebar').classList.remove('open');return}showDetail('Mitglieder','');renderMemberDetails()};
function renderMemberDetails(){const html=users.map(u=>`<div class="detail-card member-card"><strong>${esc(u.displayName)}</strong><small>@${esc(u.username)} · ${u.role==='admin'?'Administrator':u.role==='moderator'?'Moderator':'Mitglied'}</small>${u.bio?`<p>${esc(u.bio)}</p>`:''}${me?.role==='admin'&&u.role!=='admin'?`<button class="mini-btn" data-role-user="${esc(u.id)}" data-role="${u.role==='moderator'?'member':'moderator'}">${u.role==='moderator'?'Zum Mitglied machen':'Zum Moderator machen'}</button>`:''}</div>`).join('')||'<p class="muted">Noch keine Mitglieder.</p>';$('#detail-content').innerHTML=html;$('#detail-content').querySelectorAll('[data-role-user]').forEach(b=>b.onclick=async()=>{try{await api('/api/users/role',{method:'POST',body:JSON.stringify({userId:b.dataset.roleUser,role:b.dataset.role})});toast('Rolle aktualisiert.')}catch(e){toast(e.message)}})}
$('#detail-close').onclick=()=>$('#detail-sidebar').classList.remove('open');
function base64ToBytes(base64){const pad='='.repeat((4-base64.length%4)%4);const raw=atob((base64+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)))}
$('#notify-toggle').onclick=async()=>{
 try {
  if(!window.isSecureContext){OCCAPS.toggleAlerts();$('#notify-toggle').style.opacity=OCCAPS.alertsOn?'1':'.5';return}
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){toast('Dieser Browser unterstützt Web-Push hier nicht. Auf dem iPad: App zum Home-Bildschirm hinzufügen.');return}
  if(Notification.permission==='denied'){toast('Mitteilungen sind in den iPad-Einstellungen blockiert.');return}
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(permission!=='granted'){toast('Mitteilungsberechtigung nicht erteilt.');return}
  const reg=await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const cfg=await api('/api/push/config');
  if(cfg.configured){
   let sub=await reg.pushManager.getSubscription();
   if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64ToBytes(cfg.publicKey)});
   await api('/api/push/subscribe',{method:'POST',body:JSON.stringify(sub)});pushEnabled=true;
   toast('Push-Mitteilungen aktiviert.');
  } else {toast('Lokale Mitteilungen aktiviert. Für Push im Hintergrund fehlen noch VAPID-Schlüssel und Internetzugang.');}
  $('#notify-toggle').innerHTML=I('bell');
 }catch(e){toast('Push konnte nicht aktiviert werden: '+e.message)}
};

async function notifyLocally(m){
 if(!('Notification'in window)||Notification.permission!=='granted'||!('serviceWorker'in navigator))return;
 try{const reg=await navigator.serviceWorker.getRegistration();if(reg)await reg.showNotification('Neue Nachricht · Offline Chat',{body:(users.find(u=>u.id===m.userId)?.displayName||'Mitglied')+': '+m.text.slice(0,120),tag:'local-'+m.id,data:{url:'/?room='+encodeURIComponent(m.roomId)}})}catch{}
}
function showDetail(title,html){$('#detail-title').textContent=title;$('#detail-content').innerHTML=html;$('#detail-sidebar').classList.add('open')}
$('#pins-open').onclick=async()=>{if(!activeRoom)return;try{const d=await api('/api/pins?room='+encodeURIComponent(activeRoom)),pins=d.pins||[];showDetail('Angeheftete Nachrichten',pins.length?pins.map(m=>`<button type="button" class="detail-card pin-result" data-pin-id="${esc(m.id)}"><b>${esc(m.author?.displayName||m.authorName||'Unbekannt')}</b><div>${esc((m.text||'[Datei]').slice(0,350))}</div><small>Angeheftet ${fmt(m.pinnedAt||m.createdAt)} · ${fmt(m.createdAt)}</small></button>`).join(''):'<p class="muted">Noch keine Pins in diesem Kanal.</p>');$('#detail-content').querySelectorAll('[data-pin-id]').forEach(b=>b.onclick=()=>openPinnedMessage(pins.find(m=>m.id===b.dataset.pinId)));}catch(e){toast(e.message)}};
$('#files-open').onclick=()=>{const fs=files.filter(f=>f.roomId===activeRoom);showDetail('Dateien in diesem Kanal',fs.length?fs.map(f=>`<div class="detail-card"><a class="file-link" href="/api/files/${encodeURIComponent(f.id)}">${esc(f.name)}</a><small>${(f.size/1024/1024).toFixed(2)} MB · ${fmt(f.createdAt)}</small></div>`).join(''):'<p class="muted">Noch keine Dateien geteilt.</p>')};
$('#search-open').onclick=()=>{$('#search-bar').classList.remove('hidden');$('#search-input').focus()};
$('#search-close').onclick=()=>$('#search-bar').classList.add('hidden');
let searchTimer;$('#search-input').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(async()=>{const q=$('#search-input').value.trim();if(q.length<2)return;try{const d=await api('/api/search?q='+encodeURIComponent(q));showDetail('Suchergebnisse',d.results.map(m=>`<button type="button" class="detail-card search-result" data-room="${esc(m.roomId)}">${esc(m.text)}<small>#${esc(rooms.find(r=>r.id===m.roomId)?.name||'Raum')} · ${esc(m.author)} · ${fmt(m.createdAt)}</small></button>`).join('')||'<p class="muted">Keine Treffer.</p>');$('#detail-content').querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>{selectRoom(b.dataset.room);$('#detail-sidebar').classList.remove('open');$('#search-bar').classList.add('hidden')})}catch(e){toast(e.message)}},250)};
$('#search-input').title='Filter: von:name  in:kanal  hat:datei|bild|link  nach:YYYY-MM-DD  vor:YYYY-MM-DD';
$('#my-avatar').onclick=()=>$('#edit-profile').click();
boot();

/* ===== v7.9: Freundschaften, Anfragen, Blockieren und Gruppen-DMs ===== */
let social={friends:[],incoming:[],outgoing:[],blocked:[]};
const socialPost=(path,body)=>api(path,{method:'POST',body:JSON.stringify(body)});
function socialUser(id){return users.find(u=>u.id===id)||{id,displayName:'Unbekannt',username:'unbekannt',color:'#6478d0'}}
function socialLine(u, actions='') { return `<div class="detail-card social-person">${av(u)}<span class="grow"><b>${esc(u.displayName)}</b><small>@${esc(u.username)}${u.statusText?' · '+esc(u.statusText):''}</small></span>${actions}</div>` }
function refreshSocial(){return api('/api/social').then(d=>{social=d.social||social;return social})}
function openSocial(tab='friends'){
 const tabs=[['friends','Freunde'],['requests','Anfragen'],['blocked','Blockiert'],['group','Gruppe']];
 const nav=`<div class="social-tabs">${tabs.map(([id,label])=>`<button type="button" data-st="${id}" class="${id===tab?'on':''}">${label}${id==='requests'&&social.incoming.length?` (${social.incoming.length})`:''}</button>`).join('')}</div>`;
 let body='';
 if(tab==='friends'){const ids=social.friends||[];body=ids.length?ids.map(id=>{const u=socialUser(id);return socialLine(u,`<button class="mini-btn" data-sdm="${esc(id)}">${I('chat',14)} Chat</button><button class="mini-btn" data-sremove="${esc(id)}">Entfernen</button>`)}).join(''):'<p class="muted">Noch keine Freunde. Öffne ein Profil, um eine Anfrage zu senden.</p>'}
 if(tab==='requests'){const incoming=(social.incoming||[]).filter(x=>x.kind==='friend'),outgoing=(social.outgoing||[]).filter(x=>x.kind==='friend'),dms=(social.incoming||[]).filter(x=>x.kind==='dm');body=`${incoming.length?'<h3 class="mini-h">Eingehende Freundschaftsanfragen</h3>'+incoming.map(x=>{const u=socialUser(x.from);return socialLine(u,`<button class="mini-btn" data-saccept="${esc(x.from)}">Annehmen</button><button class="mini-btn" data-sdecline="${esc(x.from)}">Ablehnen</button>`)}).join(''):''}${outgoing.length?'<h3 class="mini-h">Gesendet</h3>'+outgoing.map(x=>socialLine(socialUser(x.to),`<button class="mini-btn" data-scancel="${esc(x.to)}">Zurückziehen</button>`)).join(''):''}${dms.length?'<h3 class="mini-h">Nachrichtenanfragen</h3>'+dms.map(x=>socialLine(socialUser(x.from),`<button class="mini-btn" data-sdm="${esc(x.from)}">Annehmen</button>`)).join(''):''}${!incoming.length&&!outgoing.length&&!dms.length?'<p class="muted">Keine offenen Anfragen.</p>':''}`}
 if(tab==='blocked'){const ids=social.blocked||[];body=ids.length?ids.map(id=>socialLine(socialUser(id),`<button class="mini-btn" data-sunblock="${esc(id)}">Blockierung aufheben</button>`)).join(''):'<p class="muted">Keine blockierten Personen.</p>'}
 if(tab==='group'){const candidates=users.filter(u=>u.id!==me.id&&!social.blocked.includes(u.id));body=`<form id="group-form"><label>Name der Gruppe<input name="name" required maxlength="60" placeholder="z. B. Projektteam"></label><label>Mitglieder (mindestens zwei weitere)</label><div class="member-pick">${candidates.map(u=>`<label class="check"><input type="checkbox" name="member" value="${esc(u.id)}"> ${esc(u.displayName)}</label>`).join('')}</div><div class="modal-actions"><button class="primary">Gruppen-DM erstellen</button></div></form>`}
 openModal('Direktnachrichten',nav+body,async e=>{if(tab!=='group')return;const ids=[...e.target.querySelectorAll('[name=member]:checked')].map(x=>x.value);const d=await socialPost('/api/dm/group',{name:e.target.name.value,members:ids});if(d.room){if(!rooms.some(r=>r.id===d.room.id))rooms.push(d.room);selectRoom(d.room.id)}});
 const root=$('#modal-body');root.querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>openSocial(b.dataset.st));
 root.querySelectorAll('[data-sdm]').forEach(b=>b.onclick=async()=>{try{const d=await socialPost('/api/dm',{userId:b.dataset.sdm});if(d.accepted&&d.room){if(!rooms.some(r=>r.id===d.room.id))rooms.push(d.room);closeModal();selectRoom(d.room.id)}else{toast('Nachrichtenanfrage gesendet.')}await refreshSocial()}catch(e){toast(e.message)}});
 root.querySelectorAll('[data-saccept]').forEach(b=>b.onclick=async()=>{await socialPost('/api/friends',{action:'accept',userId:b.dataset.saccept});await refreshSocial();openSocial('requests')});
 root.querySelectorAll('[data-sdecline]').forEach(b=>b.onclick=async()=>{await socialPost('/api/friends',{action:'decline',userId:b.dataset.sdecline});await refreshSocial();openSocial('requests')});
 root.querySelectorAll('[data-scancel]').forEach(b=>b.onclick=async()=>{await socialPost('/api/friends',{action:'cancel',userId:b.dataset.scancel});await refreshSocial();openSocial('requests')});
 root.querySelectorAll('[data-sremove]').forEach(b=>b.onclick=async()=>{await socialPost('/api/friends',{action:'remove',userId:b.dataset.sremove});await refreshSocial();openSocial('friends')});
 root.querySelectorAll('[data-sunblock]').forEach(b=>b.onclick=async()=>{await socialPost('/api/block',{userId:b.dataset.sunblock,blocked:false});await refreshSocial();openSocial('blocked')});
}
$('#social-open').onclick=async()=>{await refreshSocial();openSocial()};
function profilePop(id){const u=users.find(x=>x.id===id);if(!u)return;const friend=social.friends.includes(id),blocked=social.blocked.includes(id),incoming=social.incoming.some(x=>x.kind==='friend'&&x.from===id),outgoing=social.outgoing.some(x=>x.kind==='friend'&&x.to===id),mutual=servers.filter(s=>s.members?.[id]).map(s=>s.name);openModal(u.displayName,`<div class="pp">${av(u,'big')}<div><b>@${esc(u.username)}</b><small class="muted">${onlineIds.includes(id)?statusLabel(u.status):'Offline'}${u.pronouns?' · '+esc(u.pronouns):''}</small>${u.statusText?`<p>${esc(u.statusText)}</p>`:''}${u.bio?`<p>${esc(u.bio)}</p>`:''}</div></div>${mutual.length?`<p class="tiny muted">Gemeinsame Server: ${esc(mutual.join(', '))}</p>`:''}<div class="modal-actions">${!blocked?`<button type="button" class="primary" id="pp-dm">${I('chat',16)} Nachricht</button>`:''}${!blocked&&!friend?`<button type="button" class="secondary" id="pp-friend">${incoming?'Annehmen':outgoing?'Anfrage zurückziehen':'Freund hinzufügen'}</button>`:''}${friend?'<button type="button" class="secondary" id="pp-friend">Freund entfernen</button>':''}${id!==me.id?`<button type="button" class="secondary danger-text" id="pp-block">${blocked?'Blockierung aufheben':'Blockieren'}</button>`:''}</div>`);
 const ppDm=$('#pp-dm'),ppFriend=$('#pp-friend'),ppBlock=$('#pp-block');
 if(ppDm)ppDm.onclick=async()=>{try{const d=await socialPost('/api/dm',{userId:id});if(d.accepted&&d.room){if(!rooms.some(r=>r.id===d.room.id))rooms.push(d.room);closeModal();selectRoom(d.room.id)}else toast('Nachrichtenanfrage gesendet.');await refreshSocial()}catch(e){toast(e.message)}};
 if(ppFriend)ppFriend.onclick=async()=>{try{await socialPost('/api/friends',{action:incoming?'accept':outgoing?'cancel':friend?'remove':'send',userId:id});await refreshSocial();closeModal();toast('Gespeichert.')}catch(e){toast(e.message)}};
 if(ppBlock)ppBlock.onclick=async()=>{try{await socialPost('/api/block',{userId:id,blocked:!blocked});await refreshSocial();closeModal();toast(blocked?'Blockierung aufgehoben.':'Person blockiert.')}catch(e){toast(e.message)}};
}
const _socialEvents=handleEvent;handleEvent=function(d){_socialEvents(d);if(d.type==='init'||d.type==='social'){social=d.social||social;}}

/* ===== v3: Discord-Stil, Bearbeiten, Tippanzeige, Ungelesen, Emoji-Picker, Datei-Nachrichten ===== */
const EMOJI=['👍','❤️','😂','🎉','😮','😢','🔥','👀','✅','🙏','💯','🤔','😊','😍','😎','🥳','😅','🤝','👏','💪','😴','🙄','😡','🤯','☕','🍕','🚀','⭐'];
let unread={},typers={},typingSent=0,onlineIds=[];
function md(s){return esc(s).replace(/```([\s\S]*?)```/g,'<pre>$1</pre>').replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/(^|\s)\*([^*\n]+)\*/g,'$1<i>$2</i>').replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/@([\p{L}\p{N}_-]+)/gu,(a,n)=>(n==='everyone'||users.some(u=>u.username===n.toLowerCase()))?`<span class="mention">${a}</span>`:a)}
function ask(title,label){return new Promise(res=>{openModal(title,`<form><div class="modal-actions"><button type="button" class="secondary" id="no">Abbrechen</button><button class="primary danger">${label}</button></div></form>`,async()=>res(true));$('#no').onclick=()=>{closeModal();res(false)}})}
function picker(anchor,cb){if(window.Animoji&&Animoji.usable())return Animoji.picker(anchor,cb);document.querySelector('.emoji-pop')?.remove();const p=document.createElement('div');p.className='emoji-pop';p.innerHTML=EMOJI.map(e=>`<button type="button">${e}</button>`).join('');p.onclick=ev=>{if(ev.target.tagName==='BUTTON'){cb(ev.target.textContent);p.remove()}};document.body.append(p);const r=anchor.getBoundingClientRect();p.style.top=Math.max(8,Math.min(r.bottom+4,innerHeight-130))+'px';p.style.left=Math.max(8,Math.min(r.left,innerWidth-230))+'px';setTimeout(()=>document.addEventListener('click',()=>p.remove(),{once:true}),0)}
function openThread(id){currentThread=id;$('#thread-banner').innerHTML='Thread · <button type="button" id="thread-close" class="mini-btn">Zurück zum Kanal</button>';$('#thread-banner').classList.remove('hidden');$('#thread-close').onclick=()=>{currentThread=null;$('#thread-banner').classList.add('hidden');renderMessages(true)};renderMessages(true);$('#message-input').focus()}
function renderRooms(){const list=$('#room-list'),rail=$('#rail-rooms');list.innerHTML='';rail.innerHTML='';rooms.forEach(r=>{const n=unread[r.id]||0,el=document.createElement('div');el.className='room-item'+(r.id===activeRoom?' active':'')+(n?' unread':'');el.innerHTML=`<span class="hash">#</span><span class="room-name">${esc(r.name)}</span>${n?`<span class="badge">${n}</span>`:''}`;el.onclick=()=>selectRoom(r.id);list.append(el);const b=document.createElement('button');b.className='rail-btn';b.textContent='#';b.title=r.name;b.onclick=()=>selectRoom(r.id);rail.append(b)});const r=rooms.find(x=>x.id===activeRoom)||rooms[0];if(r){$('#channel-name').textContent=r.name;$('#channel-desc').textContent=r.description||'Lokaler Textkanal';$('#message-input').placeholder='Nachricht an #'+r.name}}
function renderMembers(){$('#online-count').textContent=onlineIds.length;const s=[...users].sort((a,b)=>onlineIds.includes(b.id)-onlineIds.includes(a.id)||a.displayName.localeCompare(b.displayName));$('#member-list').innerHTML=s.map(u=>`<div class="member ${onlineIds.includes(u.id)?'online':''}"><span class="av-wrap">${av(u)}<i class="status st-${u.status||'online'}"></i></span><span>${esc(u.displayName)}${u.id===me?.id?' (du)':''}${u.statusText?` <small class="muted">${esc(u.statusText)}</small>`:''}</span></div>`).join('');if($('#detail-title').textContent==='Mitglieder')renderMemberDetails()}
function renderTyping(){const n=Object.entries(typers).filter(([,t])=>t>Date.now()).map(([id])=>users.find(u=>u.id===id)?.displayName||'Jemand');$('#typing').textContent=n.length?(n.length>2?'Mehrere Personen schreiben …':n.join(' und ')+(n.length>1?' schreiben …':' schreibt …')):''}
function renderMessages(scroll=false){if(!activeRoom)return;const near=msgList.scrollHeight-msgList.scrollTop-msgList.clientHeight<100;
 const ms=messages.filter(m=>m.roomId===activeRoom&&(!currentThread?!m.parentId:(m.id===currentThread||m.parentId===currentThread))),ps=currentThread?[]:polls.filter(p=>p.roomId===activeRoom);msgList.innerHTML='';
 if(!ms.length&&!ps.length)msgList.innerHTML='<div class="welcome"><div class="welcome-icon">#</div><h2>Willkommen in #'+esc(rooms.find(r=>r.id===activeRoom)?.name||'')+'!</h2><p>Das ist der Anfang dieses Kanals. Schreib die erste Nachricht.</p></div>';
 const all=[...ms.map(m=>({k:'m',t:m.createdAt,d:m})),...ps.map(p=>({k:'p',t:p.createdAt,d:p}))].sort((a,b)=>a.t-b.t);let prev=null,day='';
 for(const it of all){const dd=new Date(it.t).toDateString();if(dd!==day){day=dd;prev=null;const dv=document.createElement('div');dv.className='day-divider';dv.innerHTML='<span>'+new Date(it.t).toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})+'</span>';msgList.append(dv)}
  if(it.k==='p'){msgList.append(renderPoll(it.d));prev=null}else{msgList.append(renderMessage(it.d,!!prev&&prev.userId===it.d.userId&&it.t-prev.createdAt<300000&&!currentThread));prev=it.d}}
 if(scroll||near)msgList.scrollTop=msgList.scrollHeight;if(unread[activeRoom]){delete unread[activeRoom];renderRooms()}renderTyping()}
function renderMessage(m,compact){const u=users.find(x=>x.id===m.userId)||{displayName:m.authorName||m.author?.displayName||m.author||'Unbekannt',color:m.authorName?'#f0b232':'#5865f2'},el=document.createElement('article'),R=m.reactions||{},f=m.fileId&&files.find(x=>x.id===m.fileId),n=messages.filter(x=>x.parentId===m.id).length,t=new Date(m.createdAt).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
 el.dataset.id=m.id;el.className='message'+(compact?' compact':'')+(me&&(m.text.includes('@'+me.username)||m.text.includes('@everyone'))?' mentioned':'');
 let body=md(m.text);if(m.fileId)body=!f?'<em class="muted">Datei nicht mehr verfügbar</em>':f.mime.startsWith('audio/')?`<div class="voice-msg"><audio controls preload="metadata" src="/api/files/${f.id}"></audio><a class="voice-dl" href="/api/files/${f.id}" title="Herunterladen">${esc(f.name.replace(/^Sprachnachricht-/,'Sprachnachricht '))}</a></div>`:f.mime.startsWith('image/')?`<a href="/api/files/${f.id}" title="Herunterladen"><img class="attach-img" decoding="async" src="/api/files/${f.id}?inline=1" alt="${esc(f.name)}"></a>`:`<a class="file-card" href="/api/files/${f.id}">${I('file',24)} <span>${esc(f.name)}<small>${(f.size/1048576).toFixed(2)} MB · ${/\.goodnotes$/i.test(f.name)?'GoodNotes-Notizbuch · herunterladen, dann in GoodNotes öffnen':'Herunterladen'}</small></span></a>${/pdf|text\/plain/.test(f.mime)?`<button type="button" class="mini-btn" data-prev="${esc(f.id)}">Vorschau</button>`:''}`;
 el.innerHTML=(compact?`<time class="ctime">${t}</time>`:av(u))+`<div class="message-body">${compact?'':`<div class="message-meta"><strong style="color:${esc(u.color)}">${esc(u.displayName)}</strong><time>${fmt(m.createdAt)}</time>${m.pinned?`<span class="pinned-mark">${I('pin',12)}</span>`:''}</div>`}${quoteHtml(m)}<div class="message-text">${body}${m.edited?' <small class="edited" data-hist>(bearbeitet)</small>':''}</div><div class="reactions">${Object.entries(R).filter(([e,a])=>a.length).map(([e,a])=>`<button class="reaction ${a.includes(me.id)?'mine':''}" data-react="${esc(e)}">${esc(e)} ${a.length}</button>`).join('')}</div>${n&&!currentThread?`<button class="thread-link" data-reply>${I('reply',14)} ${n} ${n===1?'Antwort':'Antworten'}</button>`:''}</div><div class="msg-tools"><button data-emoji title="Reaktion">${I('smile',17)}</button><button data-quote title="Antworten">${I('reply',17)}</button><button data-reply title="Thread">${I('chat',17)}</button><button data-convert title="In Termin umwandeln">${I('clock',17)}</button>${m.fileId?'':`<button data-fwd title="Weiterleiten">${I('fwd',17)}</button>`}${m.userId===me.id&&!m.fileId?`<button data-edit title="Bearbeiten">${I('edit',17)}</button>`:''}${canMod(m.roomId)?`<button data-pin title="${m.pinned?'Loslösen':'Anheften'}">${I('pin',17)}</button>`:''}${(m.userId===me.id||canMod(m.roomId))?`<button data-delete title="Löschen">${I('trash',17)}</button>`:''}</div>`;
 el.onclick=e=>{if(!e.target.closest('button,a'))document.querySelectorAll('.message.sel').forEach(x=>x!==el&&x.classList.remove('sel')),el.classList.toggle('sel')};
 el.querySelectorAll('[data-reply]').forEach(b=>b.onclick=()=>openThread(currentThread||m.id));
 el.querySelector('[data-emoji]').onclick=e=>{e.stopPropagation();picker(e.currentTarget,x=>emit({type:'reaction',messageId:m.id,emoji:x}))};
 el.querySelectorAll('[data-react]').forEach(b=>b.onclick=()=>emit({type:'reaction',messageId:m.id,emoji:b.dataset.react}));
 el.querySelector('[data-pin]')?.addEventListener('click',()=>emit({type:'pin',messageId:m.id}));
 el.querySelector('[data-convert]')?.addEventListener('click',()=>convertMessage(m));
 el.querySelector('[data-delete]')?.addEventListener('click',async()=>{if(await ask('Nachricht löschen?','Löschen'))emit({type:'deleteMessage',messageId:m.id})});
 el.querySelector('[data-edit]')?.addEventListener('click',()=>{const box=el.querySelector('.message-text');box.innerHTML='<textarea class="edit-box" rows="2"></textarea><small class="muted">Enter = speichern · Esc = abbrechen</small>';const ta=box.querySelector('textarea');ta.value=m.text;ta.focus();ta.onkeydown=e=>{if(e.key==='Escape')renderMessages();if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const v=ta.value.trim();if(v&&v!==m.text)emit({type:'edit',messageId:m.id,text:v});else renderMessages()}}});
 return el}
const _h=handleEvent;handleEvent=function(d){_h(d);
 if(d.type==='presence'){onlineIds=d.onlineIds||[];renderMembers()}
 if(d.type==='message'&&d.message.userId!==me.id){delete typers[d.message.userId];if(d.message.roomId!==activeRoom){unread[d.message.roomId]=(unread[d.message.roomId]||0)+1;renderRooms()}else renderTyping()}
 if(d.type==='typing'&&d.userId!==me.id&&d.roomId===activeRoom){if(d.on===false)delete typers[d.userId];else typers[d.userId]=Date.now()+4000;renderTyping();setTimeout(renderTyping,4100)}
 if(d.type==='file'&&d.file.roomId===activeRoom)document.querySelector('#toast').classList.remove('show')};
async function uploadFile(f){if(!f)return;if(f.size>25*1024*1024){toast('Maximal 25 MB pro Datei.');return}toast('Lade hoch: '+f.name);try{const r=await fetch(`/api/upload?room=${encodeURIComponent(activeRoom)}&name=${encodeURIComponent(f.name||'Bild.png')}&parent=${encodeURIComponent(currentThread||'')}`,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f}),d=await r.json();if(!r.ok)throw Error(d.error);if(!files.some(x=>x.id===d.file.id))files.push(d.file);toast('Datei geteilt.')}catch(err){toast(err.message)}}
$('#file-input').onchange=e=>{uploadFile(e.target.files[0]);e.target.value=''};
msgList.addEventListener('dragover',e=>e.preventDefault());msgList.addEventListener('drop',e=>{e.preventDefault();uploadFile(e.dataTransfer.files[0])});
$('#message-input').addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])][0];if(f){e.preventDefault();uploadFile(f)}});
$('#message-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#composer').requestSubmit()}});
$('#message-input').addEventListener('input',()=>{if(ws?.readyState===1&&Date.now()-typingSent>2500){typingSent=Date.now();ws.send(JSON.stringify({type:'typing',roomId:activeRoom}))}});
$('#emoji-btn').onclick=e=>{e.stopPropagation();picker(e.currentTarget,x=>{const i=$('#message-input');window.insertAtCaret?insertAtCaret(i,x):(i.value+=x);i.focus()})};

/* ===== v3.1: Icons, X-Fix, DMs, Verlauf, Notizen, Planen, Dateien, Admin ===== */
let reads={},noMore={},notes={},scheduled=[],fileFilter='all',readT,serverDrafts={},threads={};
const ICONS={'search-open':'search','pins-open':'pin','files-open':'clip','members-toggle':'users','notify-toggle':'bell','mobile-menu':'menu','detail-close':'x','modal-close':'x','search-close':'x','attach':'plus','emoji-btn':'smile','poll-open':'poll','edit-profile':'gear','logout':'logout','home-room':'home','theme-toggle':'moon','add-room':'plus','manage-room':'gear','export-room':'download','notes-open':'notes','schedule-btn':'clock'};
for(const [id,n] of Object.entries(ICONS)){const b=document.getElementById(id);if(b)b.innerHTML=I(n,id==='add-room'?24:20)}
document.querySelector('.send-btn').innerHTML=I('send',18);
$('#theme-toggle').addEventListener('click',()=>$('#theme-toggle').innerHTML=I(document.body.classList.contains('light')?'sun':'moon'));
const av=(u,c='')=>u.avatar?`<div class="avatar ${c}"><img src="${esc(u.avatar)}" alt=""></div>`:`<div class="avatar ${c}" style="background:${esc(u.color||'#5865f2')}">${esc((u.displayName||'?')[0].toUpperCase())}</div>`;
const ls={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch{}}};
const isDm=r=>!!r?.dm,dmName=r=>r?.dmKind==='group'?(r.name||'Gruppen-DM'):(users.find(u=>u.id===r.dm.find(x=>x!==me.id))?.displayName||'Unbekannt');
const unreadCount=id=>{const pf=pref(id);if(pf==='mute')return 0;return messages.filter(m=>m.roomId===id&&m.userId!==me.id&&m.createdAt>(reads[id]||0)&&(pf==='all'||mentionsMe(m))).length};
/* X-Fix: rechte Leiste lässt sich auch auf großen Bildschirmen schließen */
function showDetail(t,h){$('#detail-title').textContent=t;$('#detail-content').innerHTML=h;$('#detail-sidebar').classList.add('open');$('#app').classList.remove('detail-hidden')}
function hideDetail(){$('#detail-sidebar').classList.remove('open');if(innerWidth>1100)$('#app').classList.add('detail-hidden')}
$('#detail-close').onclick=hideDetail;
$('#members-toggle').onclick=()=>{if(!$('#app').classList.contains('detail-hidden')&&$('#detail-sidebar').classList.contains('open')&&$('#detail-title').textContent==='Mitglieder'){hideDetail();return}showDetail('Mitglieder','');renderMemberDetails()};
function roomItem(r,label,prefix){const n=r.id===activeRoom?0:unreadCount(r.id),el=document.createElement('div');el.className='room-item'+(r.id===activeRoom?' active':'')+(n?' unread':'');el.innerHTML=`<span class="hash">${prefix}</span><span class="room-name">${esc(label)}</span>${n?`<span class="badge">${n>99?'99+':n}</span>`:''}`;el.onclick=()=>selectRoom(r.id);return el}
function renderRooms(){const list=$('#room-list'),dml=$('#dm-list'),rail=$('#rail-rooms'),g={};list.innerHTML='';dml.innerHTML='';rail.innerHTML='';
 rooms.forEach(r=>{if(isDm(r)){dml.append(roomItem(r,dmName(r),'@'));return}(g[r.category||'TEXTKANÄLE']=g[r.category||'TEXTKANÄLE']||[]).push(r);const b=document.createElement('button');b.className='rail-btn';b.textContent='#';b.title=r.name;b.onclick=()=>selectRoom(r.id);rail.append(b)});
 for(const [c,rs] of Object.entries(g)){const l=document.createElement('div');l.className='side-label';l.textContent=c.toUpperCase();list.append(l);rs.forEach(r=>list.append(roomItem(r,r.name,r.private?I('lock',15):'#')))}
 const r=rooms.find(x=>x.id===activeRoom)||rooms[0];if(r){const d=isDm(r);$('#channel-name').textContent=d?dmName(r):r.name;$('#channel-desc').textContent=d?'Direktnachricht':((r.description||'Lokaler Textkanal')+(r.slow?` · Langsamer Modus ${r.slow}s`:''));document.querySelector('.channel-symbol').textContent=d?'@':'#';$('#message-input').placeholder='Nachricht an '+(d?'@'+dmName(r):'#'+r.name);$('#manage-room').classList.toggle('hidden',d||!['admin','moderator'].includes(me?.role))}
 const tot=rooms.reduce((n,r)=>n+(r.id===activeRoom?0:unreadCount(r.id)),0);document.title=(tot?`(${tot}) `:'')+'Offline Chat'}
function selectRoom(id){activeRoom=id;currentThread=null;$('#thread-banner').classList.add('hidden');$('#message-input').value=serverDrafts[id]?.text||ls.get('draft-'+id)||'';renderRooms();renderMessages(true);$('#channel-sidebar').classList.remove('open')}
let draftTimer;$('#message-input').addEventListener('input',e=>{ls.set('draft-'+activeRoom,e.target.value);clearTimeout(draftTimer);draftTimer=setTimeout(()=>emit({type:'draft',roomId:activeRoom,text:e.target.value}),500)});
$('#composer').addEventListener('submit',()=>{if(!$('#message-input').value){ls.set('draft-'+activeRoom,'');emit({type:'draft',roomId:activeRoom,text:''})}});
function markRead(){if(!activeRoom||document.hidden)return;const last=Math.max(0,...messages.filter(m=>m.roomId===activeRoom).map(m=>m.createdAt));if(last>(reads[activeRoom]||0)){reads[activeRoom]=last;clearTimeout(readT);readT=setTimeout(()=>ws?.readyState===1&&ws.send(JSON.stringify({type:'read',roomId:activeRoom})),400);renderRooms()}}
const _rm=renderMessages;renderMessages=function(s){_rm(s);if(!activeRoom)return;
 if(currentThread){const root=messages.find(x=>x.id===currentThread),ru=users.find(u=>u.id===root?.userId);$('#thread-banner').innerHTML=`${I('reply',14)} Antwort auf <b>${esc(ru?.displayName||'Unbekannt')}</b>: ${esc((root?.text||'Datei').slice(0,70))} <button type="button" id="thread-close" class="mini-btn">Zurück zum Kanal</button>`;$('#thread-banner').classList.remove('hidden');$('#thread-close').onclick=()=>{currentThread=null;$('#thread-banner').classList.add('hidden');renderMessages(true)}}
 else if(!noMore[activeRoom]&&messages.some(m=>m.roomId===activeRoom)){const b=document.createElement('button');b.className='load-more';b.textContent='Ältere Nachrichten laden';b.onclick=()=>{const old=Math.min(...messages.filter(m=>m.roomId===activeRoom).map(m=>m.createdAt));ws?.readyState===1&&ws.send(JSON.stringify({type:'history',roomId:activeRoom,before:old}))};msgList.prepend(b)}
 markRead()};
function ping(){if(prefsLocal.sound===false||myStatus()==='dnd')return;try{navigator.vibrate?.(60);const c=new(window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=880;g.gain.value=.05;o.start();o.stop(c.currentTime+.12)}catch{}}
const _h2=handleEvent;handleEvent=function(d){
 if(d.type==='init'){reads=d.reads||{};notes=d.notes||{};scheduled=d.scheduled||[];serverDrafts=Object.fromEntries((d.drafts||[]).map(x=>[x.roomId,x]));threads=Object.fromEntries((d.threads||[]).map(x=>[x.rootId,x]))}
 _h2(d);
 if(d.type==='init'){rooms.forEach(r=>{if(reads[r.id]===undefined)reads[r.id]=Math.max(0,...d.messages.filter(m=>m.roomId===r.id).map(m=>m.createdAt))});renderRooms();if(innerWidth>1100){showDetail('Mitglieder','');renderMemberDetails()}}
 if(d.type==='history'){const have=new Set(messages.map(m=>m.id));d.messages.forEach(m=>{if(!have.has(m.id))messages.push(m)});if(!d.more)noMore[d.roomId]=true;renderMessages()}
 if(d.type==='draft'){if(d.draft)serverDrafts[d.roomId]=d.draft;else delete serverDrafts[d.roomId];renderRooms()}
 if(d.type==='thread'){threads[d.thread.rootId]=d.thread;renderMessages()}
 if(d.type==='rooms'){const ids=new Set(d.rooms.map(r=>r.id));messages=messages.filter(m=>ids.has(m.roomId));polls=polls.filter(p=>ids.has(p.roomId));files=files.filter(f=>ids.has(f.roomId));if(!ids.has(activeRoom)){activeRoom=rooms.find(r=>!r.dm)?.id||rooms[0]?.id;currentThread=null}renderAll()}
 if(d.type==='notice')toast(d.text);
 if(d.type==='scheduled')scheduled=d.list;
 if(d.type==='notes'){notes[d.roomId]={text:d.text,by:d.by};const b=document.getElementById('notes-box');if(b&&d.roomId===activeRoom&&document.activeElement!==b)b.value=d.text}
 if(d.type==='message'){if(shouldPing(d.message))ping();renderRooms()}
 if(d.type==='init'||d.type==='users'){const mu=users.find(u=>u.id===me?.id);if(mu?.avatar)$('#my-avatar').innerHTML=`<img src="${esc(mu.avatar)}" alt="">`}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me){if(!ws||ws.readyState>1)connect();markRead()}});
addEventListener('online',()=>{if(me&&(!ws||ws.readyState>1))connect()});
/* Profilbild */
$('#my-avatar').title='Profilbild ändern';$('#my-avatar').style.cursor='pointer';
$('#my-avatar').onclick=()=>{const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=()=>{const f=i.files[0];if(!f)return;const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=c.height=96;const s=Math.min(img.width,img.height);c.getContext('2d').drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,96,96);api('/api/avatar',{method:'POST',body:JSON.stringify({data:c.toDataURL('image/jpeg',.8)})}).then(()=>toast('Profilbild aktualisiert.')).catch(e=>toast(e.message))};img.src=URL.createObjectURL(f)};i.click()};
/* Mitglieder + Admin */
function renderMemberDetails(){const R=u=>u.role==='admin'?'Administrator':u.role==='moderator'?'Moderator':'Mitglied';
 $('#detail-content').innerHTML=(me.role==='admin'?`<div class="card-actions"><button class="mini-btn" data-dash>${I('grid',14)} Dashboard</button><button class="mini-btn" data-audit>${I('shield',14)} Protokoll</button></div>`:'')+users.map(u=>{const adm=me.role==='admin'&&u.id!==me.id&&u.role!=='admin';return `<div class="detail-card member-card"><div class="mc-top"><span class="av-wrap">${av(u)}<i class="status ${onlineIds.includes(u.id)?'on':''}"></i></span><div><strong>${esc(u.displayName)}</strong><small>@${esc(u.username)} · ${R(u)}${u.muted?' · stumm':''}</small>${u.statusText?`<small>${esc(u.statusText)}</small>`:''}</div></div>${u.bio?`<p>${esc(u.bio)}</p>`:''}<div class="card-actions">${u.id!==me.id?`<button class="mini-btn" data-dm="${esc(u.id)}">${I('chat',14)} Nachricht</button>`:''}${adm?`<button class="mini-btn" data-role-user="${esc(u.id)}" data-role="${u.role==='moderator'?'member':'moderator'}">${u.role==='moderator'?'Zum Mitglied':'Zum Moderator'}</button><button class="mini-btn" data-reset="${esc(u.id)}">${I('key',14)} Passwort</button><button class="mini-btn" data-mute="${esc(u.id)}" data-m="${u.muted?0:1}">${u.muted?'Stumm aufheben':'Stumm schalten'}</button><button class="mini-btn" data-remove="${esc(u.id)}">${I('ban',14)} Entfernen</button>`:''}</div></div>`}).join('');
 const c=$('#detail-content'),run=async(f,m)=>{try{await f();if(m)toast(m)}catch(e){toast(e.message)}},post=(p,b)=>api(p,{method:'POST',body:JSON.stringify(b)});
 c.querySelector('[data-dash]')?.addEventListener('click',openDashboard);
 c.querySelector('[data-audit]')?.addEventListener('click',()=>run(async()=>{const d=await api('/api/audit');showDetail('Admin-Protokoll',d.audit.length?d.audit.map(a=>`<div class="detail-card">${esc(a.text)}<small>${esc(a.by)} · ${fmt(a.at)}</small></div>`).join(''):'<p class="muted">Noch keine Einträge.</p>')}));
 c.querySelectorAll('[data-dm]').forEach(b=>b.onclick=()=>run(async()=>{const d=await post('/api/dm',{userId:b.dataset.dm});if(!rooms.some(r=>r.id===d.room.id))rooms.push(d.room);selectRoom(d.room.id);$('#detail-sidebar').classList.remove('open')}));
 c.querySelectorAll('[data-role-user]').forEach(b=>b.onclick=()=>run(()=>post('/api/users/role',{userId:b.dataset.roleUser,role:b.dataset.role}),'Rolle aktualisiert.'));
 c.querySelectorAll('[data-mute]').forEach(b=>b.onclick=()=>run(()=>post('/api/users/mute',{userId:b.dataset.mute,muted:b.dataset.m==='1'}),'Gespeichert.'));
 c.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>openModal('Neues Passwort setzen',`<form><label>Neues Passwort (mind. 10 Zeichen)<input name="pw" type="text" minlength="10" required></label><div class="modal-actions"><button class="primary">Setzen</button></div></form>`,async e=>{await post('/api/users/reset',{userId:b.dataset.reset,password:e.target.pw.value});toast('Passwort gesetzt, die Person wurde abgemeldet.')}));
 c.querySelectorAll('[data-remove]').forEach(b=>b.onclick=async()=>{if(await ask('Mitglied entfernen?','Entfernen'))run(()=>post('/api/users/remove',{userId:b.dataset.remove}),'Mitglied entfernt.')})}
function renderMembers(){$('#online-count').textContent=onlineIds.length;const s=[...users].sort((a,b)=>onlineIds.includes(b.id)-onlineIds.includes(a.id)||a.displayName.localeCompare(b.displayName));$('#member-list').innerHTML=s.map(u=>`<div class="member ${onlineIds.includes(u.id)?'online':''}"><span class="av-wrap">${av(u)}<i class="status"></i></span><span>${esc(u.displayName)}${u.id===me?.id?' (du)':''}</span></div>`).join('');if($('#detail-title').textContent==='Mitglieder')renderMemberDetails()}
/* Kanal verwalten (Name, Thema, Kategorie, Langsamer Modus, Privat, Löschen) */
$('#manage-room').onclick=()=>{const r=rooms.find(x=>x.id===activeRoom);if(!r||r.dm)return;
 openModal('Kanal verwalten',`<form><label>Name<input name="name" required minlength="2" maxlength="32" value="${esc(r.name)}"></label><label>Thema<input name="description" maxlength="120" value="${esc(r.description||'')}"></label><label>Kategorie<input name="category" maxlength="24" placeholder="z. B. Schule, Freizeit" value="${esc(r.category||'')}"></label><label>Langsamer Modus (Sekunden, 0 = aus)<input name="slow" type="number" min="0" max="3600" value="${r.slow||0}"></label><label class="check"><input type="checkbox" name="ro" ${r.readOnly?'checked':''}> Schreibgeschützt (nur Moderation darf schreiben)</label><label class="check"><input type="checkbox" name="priv" ${r.private?'checked':''}> Privater Kanal (nur ausgewählte Mitglieder)</label><div class="member-pick">${users.filter(u=>curServer()?.members[u.id]).map(u=>`<label class="check"><input type="checkbox" name="mem" value="${esc(u.id)}" ${(r.members||[]).includes(u.id)||u.id===me.id?'checked':''}> ${esc(u.displayName)}</label>`).join('')}</div><div class="modal-actions"><button type="button" class="secondary danger-text" id="del-room">Kanal löschen</button>${hasP(curServer(),'MANAGE_ROLES')?'<button type="button" class="secondary" id="room-perms">Kanalrechte …</button>':''}<button class="primary">Speichern</button></div></form>`,
 async e=>{await api('/api/rooms/update',{method:'POST',body:JSON.stringify({roomId:r.id,name:e.target.name.value,description:e.target.description.value,category:e.target.category.value,slow:e.target.slow.value,private:e.target.priv.checked,readOnly:e.target.ro.checked,members:[...e.target.querySelectorAll('[name=mem]:checked')].map(x=>x.value)})})});
 $('#room-perms')?.addEventListener('click',()=>openOverrides(r));
 $('#del-room').onclick=async()=>{closeModal();if(await ask('Kanal und alle Nachrichten löschen?','Löschen')){try{await api('/api/rooms/delete',{method:'POST',body:JSON.stringify({roomId:r.id})})}catch(e){toast(e.message)}}}};
/* Kanalrechte: pro Rolle (und @everyone) erlauben / verweigern / erben, für den Kanal oder die ganze Kategorie */
async function openOverrides(r){try{if(!window.PERM_META)window.PERM_META=await api('/api/permissions/meta')}catch(e){return toast(e.message)}
 const sv=servers.find(x=>x.id===r.serverId),PM=window.PERM_META,cs=PM.channelScoped,pl=k=>PM.perms.find(x=>x.key===k)||{label:k,desc:''};if(!sv)return;
 const roleList=[{id:'everyone',name:'@everyone – alle Mitglieder'},...[...sv.roles].sort((a,b)=>b.position-a.position)];
 const draw=cat=>{const cur=(cat?(sv.categoryOverrides||{})[r.category]:r.overrides)||[];
  return roleList.map(t=>{const o=cur.find(x=>x.type==='role'&&x.id===t.id)||{allow:[],deny:[]};return`<details class="detail-card" data-t="${esc(t.id)}"><summary>${esc(t.name)}${(o.allow.length+o.deny.length)?` <small>(${o.allow.length} erlaubt, ${o.deny.length} verweigert)</small>`:''}</summary>${cs.map(k=>`<div class="row perm-sel"><span class="grow" title="${esc(pl(k).desc)}">${esc(pl(k).label)}</span><select data-k="${k}"><option value="">Erben</option><option value="a" ${o.allow.includes(k)?'selected':''}>Erlauben</option><option value="d" ${o.deny.includes(k)?'selected':''}>Verweigern</option></select></div>`).join('')}</details>`}).join('')};
 openModal('Kanalrechte: #'+r.name,`<form>${r.category?`<label>Gilt für<select name="scope"><option value="room">Nur diesen Kanal</option><option value="cat">Ganze Kategorie „${esc(r.category)}“</option></select></label>`:''}<p class="tiny muted">Reihenfolge: Grundrechte der Rollen → Kategorie → Kanal. „Verweigern“ entzieht ein Recht, „Erlauben“ gewährt es, „Erben“ ändert nichts. Besitzer und Administratoren sind ausgenommen.</p><div id="ov-list">${draw(false)}</div><div class="modal-actions"><button class="primary">Speichern</button></div></form>`,
  async e=>{const cat=e.target.scope?.value==='cat',ov=[];e.target.querySelectorAll('#ov-list [data-t]').forEach(d=>{const allow=[],deny=[];d.querySelectorAll('select').forEach(x=>{if(x.value==='a')allow.push(x.dataset.k);if(x.value==='d')deny.push(x.dataset.k)});if(allow.length||deny.length)ov.push({type:'role',id:d.dataset.t,allow,deny})});
   const keep=((cat?(sv.categoryOverrides||{})[r.category]:r.overrides)||[]).filter(o=>o.type==='member');
   await (cat?postJ('/api/servers/category-overrides',{serverId:sv.id,category:r.category,overrides:[...ov,...keep]}):postJ('/api/rooms/overrides',{roomId:r.id,overrides:[...ov,...keep]}));toast('Kanalrechte gespeichert.')});
 $('#modal-body').querySelector('[name=scope]')?.addEventListener('change',e=>{$('#ov-list').innerHTML=draw(e.target.value==='cat')})}
/* Export, Notizen, Planen, Dateien */
$('#export-room').onclick=()=>{const a=document.createElement('a');a.href='/api/export?room='+encodeURIComponent(activeRoom);a.click()};
$('#notes-open').onclick=()=>{const r=activeRoom;showDetail('Notizen (gemeinsam)',`<textarea id="notes-box" class="notes-box" maxlength="4000" placeholder="Gemeinsame Notizen und To-dos für diesen Kanal …">${esc(notes[r]?.text||'')}</textarea><small class="muted">Wird für alle in diesem Kanal live synchronisiert.</small>`);let t;$('#notes-box').oninput=e=>{clearTimeout(t);t=setTimeout(()=>ws?.readyState===1&&ws.send(JSON.stringify({type:'notes',roomId:r,text:e.target.value})),600)}};
$('#schedule-btn').onclick=()=>{openModal('Nachricht planen',`<form><label>Nachricht<textarea name="text" rows="3" required maxlength="2000">${esc($('#message-input').value)}</textarea></label><label>Zeitpunkt<input name="at" type="datetime-local" required></label><div class="modal-actions"><button class="primary">Planen</button></div></form>${scheduled.length?'<h3 class="mini-h">Geplant</h3>'+scheduled.map(x=>`<div class="detail-card">${esc(x.text.slice(0,80))}<small>${fmt(x.at)} · #${esc(rooms.find(r=>r.id===x.roomId)?.name||'')}</small><button type="button" class="mini-btn" data-unsch="${esc(x.id)}">Abbrechen</button></div>`).join(''):''}`,async e=>{const at=new Date(e.target.at.value).getTime();if(!(at>Date.now()))throw Error('Der Zeitpunkt muss in der Zukunft liegen.');ws.send(JSON.stringify({type:'schedule',roomId:activeRoom,text:e.target.text.value,at}));$('#message-input').value='';ls.set('draft-'+activeRoom,'');toast('Nachricht geplant.')});
 $('#modal-body').querySelectorAll('[data-unsch]').forEach(b=>b.onclick=()=>{ws.send(JSON.stringify({type:'unschedule',id:b.dataset.unsch}));closeModal()})};
function openFiles(){const k=f=>f.mime.startsWith('image/')?'img':'doc',l=files.filter(f=>f.roomId===activeRoom&&(fileFilter==='all'||k(f)===fileFilter)).sort((a,b)=>b.createdAt-a.createdAt);
 showDetail('Dateien',`<div class="chips">${[['all','Alle'],['img','Bilder'],['doc','Dokumente']].map(([a,t])=>`<button type="button" class="chip ${fileFilter===a?'on':''}" data-f="${a}">${t}</button>`).join('')}</div>`+(l.length?l.map(f=>`<div class="detail-card">${k(f)==='img'?`<img class="thumb" loading="lazy" src="/api/files/${esc(f.id)}?inline=1" alt="">`:''}<a class="file-link" href="/api/files/${encodeURIComponent(f.id)}">${esc(f.name)}</a><small>${(f.size/1048576).toFixed(2)} MB · ${fmt(f.createdAt)}</small></div>`).join(''):'<p class="muted">Keine Dateien.</p>'));
 $('#detail-content').querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{fileFilter=b.dataset.f;openFiles()})}
$('#files-open').onclick=openFiles;
/* Zu neuesten springen + Bild-Vollansicht */
const jump=document.createElement('button');jump.id='jump';jump.className='hidden';jump.innerHTML=I('down',16)+' Zu neuesten Nachrichten';document.querySelector('.chat-panel').append(jump);
jump.onclick=()=>msgList.scrollTo({top:msgList.scrollHeight,behavior:'smooth'});msgList.addEventListener('scroll',()=>jump.classList.toggle('hidden',msgList.scrollHeight-msgList.scrollTop-msgList.clientHeight<300));
msgList.addEventListener('click',e=>{if(e.target.classList.contains('attach-img')){e.preventDefault();const l=document.createElement('div');l.className='lightbox';l.innerHTML=`<img src="${esc(e.target.src)}" alt="">`;l.onclick=()=>l.remove();document.body.append(l)}});

/* ===== v4: Antworten, Formatierung, Rechte, Status, Board, Kalender, Whiteboard, Umfragen, Admin ===== */
Object.assign(P,{at:'<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',bellOff:'<path d="M6 8a6 6 0 0 1 9-5M18 8c0 5 1.5 7.5 3 9H8M10 21a2 2 0 0 0 4 0M3 3l18 18"/>',sliders:'<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',board:'<rect x="3" y="3" width="5" height="18" rx="1"/><rect x="10" y="3" width="5" height="12" rx="1"/><rect x="17" y="3" width="4" height="8" rx="1"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',brush:'<path d="M18.4 2.6a2 2 0 0 1 3 3L11 16l-4 1 1-4zM7 17c0 2-1 3-4 4 3 0 6-1 6-4"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',fwd:'<path d="m15 4 6 6-6 6M21 10H9a6 6 0 0 0-6 6v4"/>'});
Object.entries({'mentions-open':'at','room-pref':'bell','tools-open':'grid','prefs-btn':'sliders'}).forEach(([id,n])=>{const b=document.getElementById(id);if(b)b.innerHTML=I(n,20)});
['notes-open','export-room'].forEach(id=>$('#'+id).classList.add('hidden'));
let prefs={},boards={},events=[],replyTo=null,newMap={},boardOpen=false,wbOpen=false,wbStrokes=[],wbCtx=null,regMode='open',prefsLocal={};
try{prefsLocal=JSON.parse(ls.get('oc-prefs')||'{}')}catch{}
const uid=()=>Math.random().toString(36).slice(2,10),pref=id=>prefs[id]||'all',myStatus=()=>users.find(u=>u.id===me?.id)?.status||'online';
const mentionsMe=m=>m.text.includes('@'+me.username)||m.text.includes('@everyone');
const userName=id=>users.find(u=>u.id===id)?.displayName||'Unbekannt';
const roomLabel=id=>{const r=rooms.find(x=>x.id===id);return r?(r.dm?'@'+dmName(r):'#'+r.name):''};
function shouldPing(m){if(m.userId===me.id)return false;const pf=pref(m.roomId);if(pf==='mute')return false;const dm=rooms.find(r=>r.id===m.roomId)?.dm,mm=mentionsMe(m)||m.userId==='system';return pf==='mentions'?mm:(mm||!!dm)}
/* Einstellungen: Akzentfarbe, kompakter Modus, Ton */
function applyPrefs(){const a=prefsLocal.accent||'#5865f2',r=document.documentElement.style;r.setProperty('--accent',a);r.setProperty('--accent2',`color-mix(in srgb,${a} 75%,#fff)`);document.body.classList.toggle('compact',!!prefsLocal.compact)}
function savePrefs(){ls.set('oc-prefs',JSON.stringify(prefsLocal));applyPrefs()}
applyPrefs();
$('#prefs-btn').onclick=()=>{const C=['#5865f2','#23a559','#f0b232','#eb459e','#f23f43','#00a8fc','#9b59b6'];openModal('Einstellungen',`<h3 class="mini-h">Akzentfarbe</h3><div class="swatches">${C.map(c=>`<button type="button" class="swatch ${(prefsLocal.accent||'#5865f2')===c?'on':''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div><label class="check"><input type="checkbox" id="pf-compact" ${prefsLocal.compact?'checked':''}> Kompakter Modus</label><label class="check"><input type="checkbox" id="pf-sound" ${prefsLocal.sound===false?'':'checked'}> Ton und Vibration bei Erwähnungen</label><p class="tiny muted">Gilt nur für dieses Gerät. Tipp für das iPad: In Safari „Zum Home-Bildschirm“ wählen, dann startet der Chat wie eine App.</p>`);
 $('#modal-body').querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{prefsLocal.accent=b.dataset.c;savePrefs();$('#modal-body').querySelectorAll('.swatch').forEach(x=>x.classList.toggle('on',x===b))});$('#pf-compact').onchange=e=>{prefsLocal.compact=e.target.checked;savePrefs()};$('#pf-sound').onchange=e=>{prefsLocal.sound=e.target.checked;savePrefs()}};
/* Formatierung */
function codeBlock(raw){let lang='',code=raw;const m=/^\s*([A-Za-z0-9_+#.-]{1,18})\s*\n([\s\S]*)$/.exec(raw);if(m&&/^(?:js|javascript|ts|typescript|json|html|css|xml|bash|sh|shell|sql|py|python|java|c|cpp|cs|go|rust)$/i.test(m[1])){lang=m[1].toLowerCase();code=m[2]}const hold=[];let h=code.replace(/(&(?:amp|lt|gt|quot|#39);)/g,x=>'\u0001'+(hold.push(x)-1)+'\u0001');const token=x=>'\u0002'+(hold.push(x)-1)+'\u0002';h=h.replace(/(?:\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*)/g,token).replace(/(?:&quot;(?:[^&]|&(?!quot;))*&quot;|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/g,token);h=h.replace(/\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|new|extends|import|export|from|async|await|try|catch|throw|finally|true|false|null|undefined|def|lambda|print|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|TABLE|JOIN|public|private|static|void|int|string|boolean)\b/gi,'<span class="syn-k">$&</span>').replace(/\b\d+(?:\.\d+)?\b/g,'<span class="syn-n">$&</span>');h=h.replace(/\u0002(\d+)\u0002/g,(a,i)=>'<span class="syn-s">'+hold[i]+'</span>').replace(/\u0001(\d+)\u0001/g,(a,i)=>hold[i]);return `<pre class="code-block${lang?' lang-'+lang:''}" data-lang="${lang||'code'}"><code>${h}</code></pre>`}
function md(s){let t=esc(s);const code=[];t=t.replace(/```([\s\S]*?)```/g,(a,c)=>'\u0000'+(code.push(codeBlock(c))-1)+'\u0000').replace(/`([^`\n]+)`/g,(a,c)=>'\u0000'+(code.push('<code>'+c+'</code>')-1)+'\u0000');
 t=t.split('\n').map(l=>/^&gt; ?/.test(l)?'<blockquote>'+l.replace(/^&gt; ?/,'')+'</blockquote>':/^[-*] /.test(l)?'<span class="li">• '+l.slice(2)+'</span>':l).join('\n').replace(/<\/blockquote>\n(?=<blockquote>)/g,'<br>').replace(/<\/blockquote>\n/g,'</blockquote>').replace(/(<span class="li">[^\n]*<\/span>)\n/g,'$1');
 t=t.replace(/\|\|([^|\n]+)\|\|/g,'<span class="spoiler" onclick="this.classList.toggle(\'show\')">$1</span>').replace(/~~([^~\n]+)~~/g,'<s>$1</s>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/(^|\s)\*([^*\n]+)\*/g,'$1<i>$2</i>').replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/@([\p{L}\p{N}_-]+)/gu,(a,n)=>(n==='everyone'||users.some(u=>u.username===n.toLowerCase()))?`<span class="mention">${a}</span>`:a);
 return t.replace(/\u0000(\d+)\u0000/g,(a,i)=>code[i])}
/* Echte Antworten, Weiterleiten, Verlauf */
function quoteHtml(m){if(!m.replyTo)return'';const r=messages.find(x=>x.id===m.replyTo);return `<div class="reply-quote">${I('reply',12)} ${r?`<b>${esc(userName(r.userId)==='Unbekannt'&&r.authorName?r.authorName:userName(r.userId))}</b> ${esc((r.fileId?'[Datei]':r.text).replace(/\s+/g,' ').slice(0,90))}`:'<i>Ursprüngliche Nachricht nicht geladen</i>'}</div>`}
function setReply(m){replyTo=m;$('#reply-bar').innerHTML=`${I('reply',14)} Antwort an <b>${esc(userName(m.userId))}</b>: ${esc((m.fileId?'[Datei]':m.text).replace(/\s+/g,' ').slice(0,60))} <button type="button" class="mini-btn" id="reply-x">Abbrechen</button>`;$('#reply-bar').classList.remove('hidden');$('#reply-x').onclick=clearReply;$('#message-input').focus()}
function clearReply(){replyTo=null;$('#reply-bar').classList.add('hidden')}
const _emit=emit;emit=function(o){if(o&&o.type==='message'&&replyTo&&o.roomId===replyTo.roomId){o.replyTo=replyTo.id;clearReply()}return _emit(o)};
function jumpTo(id){const el=msgList.querySelector(`.message[data-id="${CSS.escape(String(id))}"]`);if(!el){toast('Nachricht ist nicht geladen.');return false}el.scrollIntoView({block:'center',behavior:'smooth'});el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),1600);return true}
function openPinnedMessage(pin){if(!pin)return;const roomId=pin.roomId;selectRoom(roomId);$('#detail-sidebar').classList.remove('open');let attempts=0;const find=()=>{if(jumpTo(pin.id))return;if(attempts++>=40||noMore[roomId]){toast('Die ursprüngliche Nachricht ist nicht mehr im verfügbaren Verlauf.');return}const inRoom=messages.filter(m=>m.roomId===roomId),oldest=Math.min(...inRoom.map(m=>m.createdAt));if(!Number.isFinite(oldest)){toast('Verlauf wird geladen …');return setTimeout(find,250)}ws?.readyState===1&&ws.send(JSON.stringify({type:'history',roomId,before:oldest}));setTimeout(find,180)};setTimeout(find,100)}
function forwardMsg(m){openModal('Weiterleiten an …',`<div class="fwd-list">${rooms.map(r=>`<button type="button" class="detail-card search-result" data-r="${esc(r.id)}">${esc(roomLabel(r.id))}</button>`).join('')}</div>`);$('#modal-body').querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{emit({type:'message',roomId:b.dataset.r,text:`Weitergeleitet von ${userName(m.userId)}:\n> `+m.text.split('\n').join('\n> ')});closeModal();toast('Weitergeleitet.')})}
function convertMessage(m){openModal('Nachricht umwandeln',`<p class="muted">Wähle, was aus dieser Nachricht werden soll.</p><div class="modal-actions"><button type="button" class="secondary" id="conv-note">Zu Notizen</button><button type="button" class="primary" id="conv-event">Als Termin</button></div>`);$('#conv-event').onclick=()=>convertToEvent(m);$('#conv-note').onclick=()=>convertToNote(m);}
function convertToNote(m){const old=notes[m.roomId]?.text||'',entry=`${old?'\n\n':''}• ${m.text||'[Datei]'}\n  — ${userName(m.userId)}, ${fmt(m.createdAt)} · ${roomLabel(m.roomId)} · Nachricht ${m.id}`;if(old.length+entry.length>4000){toast('Die gemeinsame Notiz ist zu lang. Bitte zuerst Platz schaffen.');return}emit({type:'notes',roomId:m.roomId,text:old+entry,cid:uid()});closeModal();toast('Nachricht an die gemeinsamen Notizen angehängt.');}
function convertToEvent(m){const base=new Date(Date.now()+3600e3),p=n=>String(n).padStart(2,'0'),date=base.getFullYear()+'-'+p(base.getMonth()+1)+'-'+p(base.getDate()),time=p(base.getHours())+':00',source=`Ursprung: ${roomLabel(m.roomId)} · Nachricht ${m.id}`;openModal('Als Termin anlegen',`<form id="message-event"><label>Titel<input name="title" maxlength="80" required value="${esc((m.text||'[Datei]').replace(/\s+/g,' ').slice(0,80))}"></label><div class="form-row"><label>Datum<input name="date" type="date" value="${date}" required></label><label>Uhrzeit<input name="time" type="time" value="${time}" required></label></div><label>Beschreibung<textarea name="description" maxlength="300" rows="4">${esc((m.text||'[Datei]').slice(0,220)+'\n\n'+source)}</textarea></label><p class="tiny muted">Der Termin wird im selben Kanal erstellt und enthält einen Quellverweis.</p><div class="modal-actions"><button class="primary">Termin anlegen</button></div></form>`,e=>{const f=e.target;if(f.id!=='message-event')return;const at=new Date(f.date.value+'T'+f.time.value).getTime();if(!Number.isFinite(at)||at<=Date.now()){toast('Bitte eine Uhrzeit in der Zukunft wählen.');return}const body={type:'event',roomId:m.roomId,title:f.title.value.trim(),at,endAt:0,allDay:false,repeat:'none',description:f.description.value.trim(),location:null};if(!body.title){toast('Ein Titel ist erforderlich.');return}emit(body);closeModal();toast('Termin aus Nachricht angelegt.');});}
function showHist(m){const h=[...(m.history||[])].reverse();openModal('Bearbeitungsverlauf',`<div class="detail-card"><b>Aktuell</b><div class="hist-t">${esc(m.text)}</div><small>${fmt(m.editedAt||m.createdAt)}</small></div>`+(h.length?h.map(x=>`<div class="detail-card"><div class="hist-t">${esc(x.text)}</div><small>${fmt(x.at)}</small></div>`).join(''):'<p class="muted">Kein früherer Stand gespeichert.</p>'))}
/* Profil-Popup, Status */
const statusLabel=s=>s==='away'?'Abwesend':s==='dnd'?'Nicht stören':'Online';
function profilePop(id){const u=users.find(x=>x.id===id);if(!u)return;const reportable=activeServer&&activeServer!=='dm'&&servers.find(s=>s.id===activeServer)?.members?.[id];openModal(u.displayName,`<div class="pp">${av(u,'big')}<div><b>@${esc(u.username)}</b><small class="muted">${u.role==='admin'?'Administrator':u.role==='moderator'?'Moderator':'Mitglied'} · ${onlineIds.includes(u.id)?statusLabel(u.status):'Offline'}${u.pronouns?' · '+esc(u.pronouns):''}</small>${u.statusText?`<p>${esc(u.statusText)}</p>`:''}${u.bio?`<p>${esc(u.bio)}</p>`:''}</div></div><label class="tiny muted">Private Notiz über dieses Profil<textarea id="pp-note" maxlength="1000" rows="2" placeholder="Nur für dich sichtbar …"></textarea></label>${u.id!==me.id?`<div class="modal-actions"><button type="button" class="primary" id="pp-dm">${I('chat',16)} Nachricht schreiben</button>${reportable?'<button type="button" class="secondary danger-text" id="pp-report">Melden</button>':''}</div>`:''}`);
 const note=$('#pp-note');api('/api/profile-note?user='+encodeURIComponent(id)).then(d=>{if(note&&document.body.contains(note))note.value=d.note||''}).catch(()=>{});let nt;note?.addEventListener('input',()=>{clearTimeout(nt);nt=setTimeout(()=>api('/api/profile-note',{method:'POST',body:JSON.stringify({userId:id,note:note.value})}).catch(e=>toast(e.message)),450)});
 $('#pp-dm')?.addEventListener('click',async()=>{try{const d=await api('/api/dm',{method:'POST',body:JSON.stringify({userId:id})});if(!rooms.some(r=>r.id===d.room.id))rooms.push(d.room);closeModal();selectRoom(d.room.id)}catch(e){toast(e.message)}});$('#pp-report')?.addEventListener('click',()=>window.OCModeration?.report(activeServer,id,u.displayName))}
document.querySelector('.profile-meta').style.cursor='pointer';document.querySelector('.profile-meta').title='Status ändern';
document.querySelector('.profile-meta').onclick=()=>{const mu=users.find(u=>u.id===me.id)||{};openModal('Status',`<form>${['online','away','dnd'].map(k=>`<label class="check"><input type="radio" name="st" value="${k}" ${(mu.status||'online')===k?'checked':''}> ${statusLabel(k)}</label>`).join('')}<label>Eigener Statustext<input name="txt" maxlength="40" value="${esc(mu.statusText||'')}" placeholder="z. B. In der Schule"></label><div class="modal-actions"><button class="primary">Speichern</button></div></form>`,async e=>{await api('/api/status',{method:'POST',body:JSON.stringify({status:e.target.st.value,statusText:e.target.txt.value})})})};
/* Räume: Neu-Linie, Benachrichtigungen, Erwähnungen */
function selectRoom(id){newMap[id]=reads[id];activeRoom=id;currentThread=null;clearReply();$('#thread-banner').classList.add('hidden');$('#message-input').value=serverDrafts[id]?.text||ls.get('draft-'+id)||'';renderRooms();renderMessages(true);$('#channel-sidebar').classList.remove('open')}
const _rm2=renderMessages;renderMessages=function(s){_rm2(s);if(currentThread||!activeRoom)return;const ts=newMap[activeRoom];if(!ts)return;const first=[...msgList.querySelectorAll('.message[data-id]')].find(el=>{const m=messages.find(x=>x.id===el.dataset.id);return m&&m.createdAt>ts&&m.userId!==me.id});if(first){const d=document.createElement('div');d.className='new-line';d.innerHTML='<span>Neu</span>';first.before(d)}};
$('#room-pref').onclick=()=>{const r=activeRoom,cur=pref(r);openModal('Benachrichtigungen für diesen Kanal',`<form>${[['all','Alle Nachrichten'],['mentions','Nur Erwähnungen'],['mute','Stummgeschaltet']].map(([k,t])=>`<label class="check"><input type="radio" name="pf" value="${k}" ${cur===k?'checked':''}> ${t}</label>`).join('')}<p class="tiny muted">Betrifft Zähler, Ton und Vibration. Push-Mitteilungen des Servers sind davon noch nicht betroffen.</p><div class="modal-actions"><button class="primary">Speichern</button></div></form>`,async e=>{const mode=e.target.pf.value;prefs[r]=mode;ws?.readyState===1&&ws.send(JSON.stringify({type:'pref',roomId:r,mode}));renderRooms();updPrefIcon()}) };
function updPrefIcon(){$('#room-pref').innerHTML=I(pref(activeRoom)==='mute'?'bellOff':'bell',20)}
$('#mentions-open').onclick=()=>{const l=messages.filter(m=>m.userId!==me.id&&mentionsMe(m)).sort((a,b)=>b.createdAt-a.createdAt).slice(0,50);showDetail('Erwähnungen',l.length?l.map(m=>`<button type="button" class="detail-card search-result" data-room="${esc(m.roomId)}" data-id="${esc(m.id)}">${esc(m.text.slice(0,140))}<small>${esc(roomLabel(m.roomId))} · ${esc(userName(m.userId))} · ${fmt(m.createdAt)}</small></button>`).join(''):'<p class="muted">Keine Erwähnungen in den geladenen Nachrichten.</p>');$('#detail-content').querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>{selectRoom(b.dataset.room);setTimeout(()=>jumpTo(b.dataset.id),150)})};
/* Werkzeug-Menü */
$('#tools-open').onclick=e=>{e.stopPropagation();document.querySelector('.pop-menu')?.remove();const items=[['board','Aufgaben-Board',openBoard],['cal','Kalender & Termine',openCal],['brush','Whiteboard',openWb],['notes','Notizen',()=>$('#notes-open').click()],['image','Galerie',()=>{fileFilter='gal';openFiles()}],['download','Kanal exportieren',()=>$('#export-room').click()]];const p=document.createElement('div');p.className='pop-menu';items.forEach(([i,t,f])=>{const b=document.createElement('button');b.type='button';b.innerHTML=I(i,18)+'<span>'+t+'</span>';b.onclick=()=>{p.remove();f()};p.append(b)});document.body.append(p);const r=e.currentTarget.getBoundingClientRect();p.style.top=r.bottom+6+'px';p.style.right=Math.max(8,innerWidth-r.right)+'px';setTimeout(()=>document.addEventListener('click',()=>p.remove(),{once:true}),0)};
function closeModal(){$('#modal').classList.add('hidden');$('.modal-card').classList.remove('wide');boardOpen=false;wbOpen=false;const b=$('#modal-body');b.onclick=b.onsubmit=b.onchange=null}
/* Dateien: Vorschau + Galerie */
function lightbox(src){const l=document.createElement('div');l.className='lightbox';l.innerHTML=`<img src="${esc(src)}" alt="">`;l.onclick=()=>l.remove();document.body.append(l)}
function previewFile(id){const f=files.find(x=>x.id===id);if(!f)return;openModal(f.name,`<iframe class="preview" src="/api/files/${esc(id)}?inline=1"></iframe><div class="modal-actions"><a class="secondary" href="/api/files/${esc(id)}">Herunterladen</a></div>`);$('.modal-card').classList.add('wide')}
function openFiles(){const img=f=>/^image\//.test(f.mime),all=files.filter(f=>f.roomId===activeRoom).sort((a,b)=>b.createdAt-a.createdAt),l=all.filter(f=>fileFilter==='all'||(fileFilter==='img'||fileFilter==='gal'?img(f):!img(f)));
 const chips=[['all','Alle'],['gal','Galerie'],['img','Bilder'],['doc','Dokumente']].map(([a,t])=>`<button type="button" class="chip ${fileFilter===a?'on':''}" data-f="${a}">${t}</button>`).join('');
 const body=!l.length?'<p class="muted">Keine Dateien.</p>':fileFilter==='gal'?`<div class="gallery">${l.map(f=>`<img class="gal-img" loading="lazy" src="/api/files/${esc(f.id)}?inline=1" alt="${esc(f.name)}">`).join('')}</div>`:l.map(f=>`<div class="detail-card">${img(f)?`<img class="thumb gal-img" loading="lazy" src="/api/files/${esc(f.id)}?inline=1" alt="">`:''}<a class="file-link" href="/api/files/${encodeURIComponent(f.id)}">${esc(f.name)}</a><small>${(f.size/1048576).toFixed(2)} MB · ${fmt(f.createdAt)}</small>${/pdf|text\/plain/.test(f.mime)?`<button type="button" class="mini-btn" data-prev="${esc(f.id)}">Vorschau</button>`:''}</div>`).join('');
 showDetail('Dateien',`<div class="chips">${chips}</div>`+body);$('#detail-content').querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{fileFilter=b.dataset.f;openFiles()})}
$('#files-open').onclick=()=>{if(fileFilter==='gal')fileFilter='all';openFiles()};
$('#detail-content').addEventListener('click',e=>{if(e.target.classList.contains('gal-img'))lightbox(e.target.src);const pv=e.target.closest('[data-prev]');if(pv)previewFile(pv.dataset.prev)});
msgList.addEventListener('click',e=>{const pv=e.target.closest('[data-prev]');if(pv)return previewFile(pv.dataset.prev);const who=e.target.closest('.message .avatar, .message-meta strong');if(who){const m=messages.find(x=>x.id===who.closest('.message').dataset.id);if(m&&m.userId!=='system')profilePop(m.userId)}});
/* Umfragen: Mehrfachauswahl, Ablauf, anonym */
function renderPoll(p){const el=document.createElement('article');el.className='message';const people=new Set(p.options.flatMap(o=>o.votes)).size,over=!!p.closedAt||(p.endsAt&&Date.now()>p.endsAt),sum=p.options.reduce((n,o)=>n+o.votes.length,0),tags=[p.multi?'Mehrfachauswahl':'',p.anon?'Anonym':'',p.resultsHidden?'Ergebnis nach deiner Abstimmung':'',p.endsAt?(over?'Beendet':'Endet '+fmt(p.endsAt)):''].filter(Boolean).join(' · ');
 el.innerHTML=`<div class="avatar">${I('poll',18)}</div><div class="message-body"><div class="message-meta"><strong>${esc(userName(p.userId))}</strong><time>${fmt(p.createdAt)}</time></div><div class="poll-card"><strong>${esc(p.question)}</strong>${tags?`<small class="muted poll-tags">${esc(tags)}</small>`:''}${p.options.map(o=>{const n=o.votes.length,pct=sum?Math.round(n/sum*100):0,mine=o.votes.includes(me.id);return `<button class="poll-option ${mine?'mine':''}" ${over?'disabled':''} data-option="${esc(o.id)}">${mine?I('check',13)+' ':''}${esc(o.label)} ${p.resultsHidden?'':`<small> · ${n} Stimme(n), ${pct}%</small>`}${!p.anon&&!p.resultsHidden&&n?`<small class="voters">${esc(o.votes.map(userName).join(', '))}</small>`:''}${p.resultsHidden?'':`<div class="poll-bar" style="width:${pct}%"></div>`}</button>`}).join('')}${p.resultsHidden?'':`<small class="muted">${people} Person(en) haben abgestimmt</small>`}${p.userId===me.id&&!over?'<button class="mini-btn" data-closepoll>Umfrage beenden</button>':''}</div></div>`;
 el.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>emit({type:'vote',pollId:p.id,optionId:b.dataset.option}));el.querySelector('[data-closepoll]')?.addEventListener('click',()=>emit({type:'closePoll',pollId:p.id}));return el}
$('#poll-open').onclick=()=>openModal('Umfrage erstellen',`<form><label>Frage<input name="question" required maxlength="180" placeholder="Was sollen wir entscheiden?"></label><label>Antwortmöglichkeiten<textarea name="options" rows="4" placeholder="Eine Option pro Zeile" required></textarea></label><label class="check"><input type="checkbox" name="multi"> Mehrfachauswahl erlauben</label><label class="check"><input type="checkbox" name="anon"> Anonym abstimmen</label><label class="check"><input type="checkbox" name="reveal"> Ergebnisse erst nach der Abstimmung anzeigen</label><label>Läuft ab nach<select name="hours"><option value="0">Nie</option><option value="1">1 Stunde</option><option value="24">1 Tag</option><option value="168">1 Woche</option></select></label><div class="modal-actions"><button class="primary">Umfrage starten</button></div></form>`,async e=>{const f=e.target;emit({type:'poll',roomId:activeRoom,question:f.question.value,options:f.options.value.split('\n').map(x=>x.trim()).filter(Boolean),multi:f.multi.checked,anon:f.anon.checked,revealAfterVote:f.reveal.checked,hours:Number(f.hours.value)})});
/* Aufgaben-Board */
const defCols=()=>[{id:uid(),title:'Offen',cards:[]},{id:uid(),title:'In Arbeit',cards:[]},{id:uid(),title:'Erledigt',cards:[]}];
function saveBoard(cols){boards[activeRoom]=cols;ws?.readyState===1&&ws.send(JSON.stringify({type:'board',roomId:activeRoom,cols}));renderBoard()}
function renderBoard(){if(!boardOpen)return;const cols=boards[activeRoom]||(boards[activeRoom]=defCols());$('#modal-body').innerHTML=`<div class="kanban">${cols.map((c,ci)=>`<div class="kcol"><div class="khead"><input class="ktitle" data-ct="${ci}" value="${esc(c.title)}" maxlength="30"><button type="button" class="mini-btn" data-cdel="${ci}" title="Spalte löschen">${I('x',12)}</button></div>${c.cards.map((k,ki)=>`<div class="kcard"><div>${esc(k.text)}</div><small class="muted">${esc(k.by||'')}</small><div class="kact">${ci>0?`<button type="button" class="mini-btn" data-mv="${ci},${ki},-1">${I('left',14)}</button>`:''}${ci<cols.length-1?`<button type="button" class="mini-btn" data-mv="${ci},${ki},1">${I('right',14)}</button>`:''}<button type="button" class="mini-btn" data-kdel="${ci},${ki}">${I('trash',12)}</button></div></div>`).join('')}<form class="kadd" data-add="${ci}"><input placeholder="Karte hinzufügen …" maxlength="200" required><button class="mini-btn">+</button></form></div>`).join('')}${cols.length<6?`<button type="button" class="kcol kaddcol" id="kcol-add">${I('plus',16)} Spalte</button>`:''}</div>`}
function openBoard(){boardOpen=true;openModal('Aufgaben-Board',' ');$('.modal-card').classList.add('wide');const b=$('#modal-body'),cp=()=>JSON.parse(JSON.stringify(boards[activeRoom]||defCols()));
 b.onclick=e=>{const t=e.target.closest('button');if(!t)return;const c=cp();if(t.dataset.mv){const[ci,ki,d]=t.dataset.mv.split(',').map(Number),[k]=c[ci].cards.splice(ki,1);c[ci+d].cards.push(k)}else if(t.dataset.kdel){const[ci,ki]=t.dataset.kdel.split(',').map(Number);c[ci].cards.splice(ki,1)}else if(t.dataset.cdel){if(c.length<2)return;c.splice(+t.dataset.cdel,1)}else if(t.id==='kcol-add'){c.push({id:uid(),title:'Neu',cards:[]})}else return;saveBoard(c)};
 b.onsubmit=e=>{e.preventDefault();const f=e.target.closest('[data-add]');if(!f)return;const v=f.querySelector('input').value.trim();if(!v)return;const c=cp();c[+f.dataset.add].cards.push({id:uid(),text:v,by:me.displayName});saveBoard(c)};
 b.onchange=e=>{if(e.target.dataset.ct===undefined)return;const c=cp();c[+e.target.dataset.ct].title=e.target.value.slice(0,30);saveBoard(c)};renderBoard()}
/* Kalender */
function openCal(){const l=events.filter(e=>e.roomId===activeRoom).sort((a,b)=>a.at-b.at);openModal('Kalender',`<form><label>Titel<input name="title" required maxlength="80"></label><label>Zeitpunkt<input name="at" type="datetime-local" required></label><div class="modal-actions"><button class="primary">Termin anlegen</button></div></form><h3 class="mini-h">Anstehend · Der Chat erinnert 15 Minuten vorher</h3>${l.length?l.map(e=>`<div class="detail-card"><b>${esc(e.title)}</b><small>${new Date(e.at).toLocaleString('de-DE',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})} · ${esc(userName(e.by))}</small><button type="button" class="mini-btn" data-ed="${esc(e.id)}">Löschen</button></div>`).join(''):'<p class="muted">Keine Termine.</p>'}`,async f=>{const at=new Date(f.target.at.value).getTime();if(!(at>Date.now()))throw Error('Der Zeitpunkt muss in der Zukunft liegen.');ws.send(JSON.stringify({type:'event',roomId:activeRoom,title:f.target.title.value,at}))});$('#modal-body').querySelectorAll('[data-ed]').forEach(b=>b.onclick=()=>{ws.send(JSON.stringify({type:'eventDelete',id:b.dataset.ed}));closeModal()})}
/* Whiteboard */
function drawStroke(s){const x=wbCtx;if(!x||!s.p.length)return;x.save();x.globalCompositeOperation=s.e?'destination-out':'source-over';x.strokeStyle=s.c;x.lineWidth=s.w;x.lineCap=x.lineJoin='round';x.beginPath();x.moveTo(s.p[0],s.p[1]);if(s.p.length<4)x.lineTo(s.p[0]+.1,s.p[1]);for(let i=2;i<s.p.length;i+=2)x.lineTo(s.p[i],s.p[i+1]);x.stroke();x.restore()}
function redrawWb(){if(!wbCtx||!wbOpen)return;wbCtx.clearRect(0,0,1000,640);wbStrokes.forEach(drawStroke)}
function openWb(){wbOpen=true;openModal('Whiteboard',`<div class="wb-bar"><input type="color" id="wb-c" value="#ffffff"><input type="range" id="wb-w" min="1" max="24" value="4"><button type="button" class="mini-btn" id="wb-e">Radierer</button><button type="button" class="mini-btn" id="wb-clear">Alles löschen</button></div><canvas id="wb" width="1000" height="640"></canvas>`);$('.modal-card').classList.add('wide');const cv=$('#wb');wbCtx=cv.getContext('2d');wbStrokes=[];ws?.readyState===1&&ws.send(JSON.stringify({type:'wbget',roomId:activeRoom}));
 let cur=null,er=false;const room=activeRoom;$('#wb-e').onclick=()=>{er=!er;$('#wb-e').classList.toggle('on',er)};$('#wb-clear').onclick=async()=>{if(await ask('Whiteboard für alle löschen?','Löschen')){ws.send(JSON.stringify({type:'wbclear',roomId:room}));setTimeout(openWb,50)}};
 const pt=e=>{const r=cv.getBoundingClientRect();return[Math.round((e.clientX-r.left)*1000/r.width),Math.round((e.clientY-r.top)*640/r.height)]};
 const end=()=>{if(!cur)return;ws.send(JSON.stringify({type:'stroke',roomId:room,s:cur}));cur=cur.p.length>=396?{...cur,p:cur.p.slice(-2)}:null};
 cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);cur={c:$('#wb-c').value,w:+$('#wb-w').value*(er?3:1),e:er,p:pt(e)};drawStroke(cur)};
 cv.onpointermove=e=>{if(!cur)return;const[x,y]=pt(e),n=cur.p.length;if(Math.abs(x-cur.p[n-2])+Math.abs(y-cur.p[n-1])<3)return;cur.p.push(x,y);drawStroke({...cur,p:cur.p.slice(-4)});if(cur.p.length>=396)end()};
 cv.onpointerup=cv.onpointercancel=end}
/* Admin-Dashboard */
async function openDashboard(){try{const d=await api('/api/admin/stats'),mb=n=>(n/1048576).toFixed(1)+' MB',post=(p,b)=>api(p,{method:'POST',body:JSON.stringify(b)});
 openModal('Admin-Dashboard',`<div class="stats"><div><b>${mb(d.storage.uploads)}</b><small>Dateien</small></div><div><b>${mb(d.storage.db)}</b><small>Datenbank</small></div><div><b>${d.storage.free?mb(d.storage.free):'?'}</b><small>Frei am Gerät</small></div><div><b>${d.counts.messages}</b><small>Nachrichten</small></div><div><b>${d.counts.users}</b><small>Konten</small></div><div><b>${d.counts.rooms}</b><small>Kanäle</small></div></div><h3 class="mini-h">Registrierung</h3><select id="reg-mode"><option value="open">Offen für alle</option><option value="invite">Nur mit Einladungscode</option><option value="closed">Geschlossen</option></select><h3 class="mini-h">Einladungscodes</h3>${d.invites.map(i=>`<div class="detail-card"><b>${esc(i.code)}</b><small>${i.uses}/${i.max||'∞'} benutzt${i.expires?' · gültig bis '+fmt(i.expires):''}</small><button type="button" class="mini-btn" data-idel="${esc(i.code)}">Löschen</button></div>`).join('')||'<p class="muted">Keine Codes.</p>'}<div class="modal-actions"><button type="button" class="secondary" id="inv-new">Neuer Code (1×, 7 Tage)</button></div><h3 class="mini-h">Konten</h3><div class="table-wrap"><table class="utable"><tr><th>Name</th><th>Rolle</th><th>Nachr.</th><th>Online</th><th>Zuletzt</th></tr>${d.users.map(u=>`<tr><td>${esc(u.displayName)}</td><td>${esc(u.role)}${u.muted?' (stumm)':''}</td><td>${u.messages}</td><td>${Math.round(u.onlineMin/6)/10} h</td><td>${u.lastSeen?fmt(u.lastSeen):'–'}</td></tr>`).join('')}</table></div>`);$('.modal-card').classList.add('wide');$('#reg-mode').value=d.settings.registration;
 $('#reg-mode').onchange=e=>post('/api/admin/settings',{registration:e.target.value}).then(()=>toast('Gespeichert.')).catch(x=>toast(x.message));$('#inv-new').onclick=()=>post('/api/admin/invite',{max:1,days:7}).then(()=>{closeModal();openDashboard()});$('#modal-body').querySelectorAll('[data-idel]').forEach(b=>b.onclick=()=>post('/api/admin/invite/delete',{code:b.dataset.idel}).then(()=>{closeModal();openDashboard()}))}catch(e){toast(e.message)}}
/* Einladungscode bei der Registrierung */
const _f=window.fetch;window.fetch=(u,o)=>{if(String(u).endsWith('/api/register')&&o&&typeof o.body==='string'){try{const b=JSON.parse(o.body);b.invite=document.getElementById('invite')?.value||'';o={...o,body:JSON.stringify(b)}}catch{}}return _f(u,o)};
function updInvite(){$('#invite-wrap').classList.toggle('hidden',!(regMode==='invite'&&document.querySelector('.tab.active')?.dataset.auth==='register'))}
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>setTimeout(updInvite,0)));_f('/api/config').then(r=>r.json()).then(c=>{regMode=c.registration;updInvite()}).catch(()=>{});
/* Ereignisse */
const _h3=handleEvent;handleEvent=function(d){
 if(d.type==='init'){prefs=d.prefs||{};boards=d.boards||{};events=d.events||[];newMap={...(d.reads||{})}}
 _h3(d);
 if(d.type==='init')updPrefIcon();
 if(d.type==='board'){boards[d.roomId]=d.cols;if(boardOpen&&d.roomId===activeRoom)renderBoard()}
 if(d.type==='events')events=events.filter(e=>e.roomId!==d.roomId).concat(d.list);
 wbEvent(d)};
const _sr=selectRoom;selectRoom=function(id){_sr(id);updPrefIcon()};

/* ===== v5: Eigene Server mit Rollen, neues Whiteboard ===== */
Object.assign(P,{undo:'<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',redo:'<path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/>',fit:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',select:'<path d="m5 3 14 8-6 2-2 6z"/>',hand:'<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-4-1.5-6-5l-1-2a1.5 1.5 0 0 1 2.5-1.5L8 15"/>',pen:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',marker:'<path d="m9 11-6 6v3h9l3-3M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',eraser:'<path d="m7 21-4-4 11-11a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3L13 21zM9 11l7 7"/>',line:'<path d="M5 19 19 5"/>',arrow:'<path d="M5 19 19 5M9 5h10v10"/>',rect:'<rect x="4" y="5" width="16" height="14" rx="1"/>',ellipse:'<ellipse cx="12" cy="12" rx="9" ry="6"/>',text:'<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',note:'<path d="M4 4h16v11l-5 5H4zM15 20v-5h5"/>',copy:'<rect x="9" y="9" width="11" height="11" rx="1"/><path d="M5 15V5h10"/>'});
let servers=[],activeServer=null,lastRoomOf={};
const curServer=()=>servers.find(x=>x.id===activeServer);
const hasP=(sv,p)=>!!sv&&!!sv.mine&&(sv.mine.perms||[]).includes(p);
const canMod=rid=>{const r=rooms.find(x=>x.id===rid);return !!r&&!r.dm&&hasP(servers.find(x=>x.id===r.serverId),'MANAGE_MESSAGES')};
const canManageRoom=r=>!!r&&!r.dm&&hasP(servers.find(x=>x.id===r.serverId),'MANAGE_CHANNELS');
const postJ=(p,b)=>api(p,{method:'POST',body:JSON.stringify(b)});
function renderRail(){const rail=$('#rail-rooms');rail.innerHTML='';servers.forEach(sv=>{const b=document.createElement('button');b.className='rail-btn srv'+(sv.id===activeServer?' selected':'');b.style.setProperty('--sc',sv.color);b.title=sv.name;b.textContent=sv.name.trim().slice(0,2).toUpperCase();const n=rooms.filter(r=>r.serverId===sv.id&&r.id!==activeRoom).reduce((a,r)=>a+unreadCount(r.id),0);if(n)b.dataset.n=n>99?'99+':n;b.onclick=()=>selectServer(sv.id);rail.append(b)});$('#home-room').classList.toggle('selected',isDm(rooms.find(x=>x.id===activeRoom)))}
function selectServer(id){if(!servers.some(x=>x.id===id))return;activeServer=id;const rs=rooms.filter(r=>r.serverId===id),t=rs.find(r=>r.id===lastRoomOf[id])||rs[0];if(t)selectRoom(t.id);else{renderRooms();renderMembers()}}
const _sr3=selectRoom;selectRoom=function(id){const r=rooms.find(x=>x.id===id);if(r?.serverId){activeServer=r.serverId;lastRoomOf[r.serverId]=id}_sr3(id)};
$('#home-room').title='Direktnachrichten';$('#home-room').onclick=()=>{const d=rooms.find(isDm);if(d)selectRoom(d.id);else toast('Tippe auf einen Namen und wähle „Nachricht schreiben“, um eine Direktnachricht zu starten.')};
function renderRooms(){const list=$('#room-list'),dml=$('#dm-list'),g={},sv=curServer();list.innerHTML='';dml.innerHTML='';
 rooms.forEach(r=>{if(isDm(r)){dml.append(roomItem(r,dmName(r),'@'));return}if(r.serverId!==activeServer)return;(g[r.category||'TEXTKANÄLE']=g[r.category||'TEXTKANÄLE']||[]).push(r)});
 for(const [c,rs] of Object.entries(g)){const l=document.createElement('div');l.className='side-label';l.textContent=c.toUpperCase();list.append(l);rs.forEach(r=>list.append(roomItem(r,r.name,r.private?I('lock',15):'#')))}
 if(hasP(sv,'MANAGE_CHANNELS')){const b=document.createElement('button');b.className='add-channel';b.innerHTML=I('plus',14)+' Kanal hinzufügen';b.onclick=addChannel;list.append(b)}
 renderRail();const hs=document.querySelector('.workspace-head strong'),hm=document.querySelector('.workspace-head small');if(hs){hs.textContent=sv?sv.name:'Direktnachrichten';hm.textContent=sv?`${Object.keys(sv.members).length} Mitglieder · Einstellungen`:'Privat'}
 const r=rooms.find(x=>x.id===activeRoom)||rooms[0];if(r){const d=isDm(r);$('#channel-name').textContent=d?dmName(r):r.name;$('#channel-desc').textContent=d?'Direktnachricht':((r.description||'Textkanal')+(r.slow?` · Langsamer Modus ${r.slow}s`:'')+(r.readOnly?' · schreibgeschützt':''));document.querySelector('.channel-symbol').textContent=d?'@':'#';$('#message-input').placeholder='Nachricht an '+(d?'@'+dmName(r):'#'+r.name);$('#manage-room').classList.toggle('hidden',!canManageRoom(r))}
 const tot=rooms.reduce((n,r)=>n+(r.id===activeRoom?0:unreadCount(r.id)),0);document.title=(tot?`(${tot}) `:'')+'Offline Chat'}
document.querySelector('.workspace-head').style.cursor='pointer';document.querySelector('.workspace-head').onclick=()=>openServerSettings();
function addChannel(){const sv=curServer();if(!sv)return;openModal('Neuen Kanal erstellen',`<form><label>Kanalname<input name="name" required minlength="2" maxlength="32" placeholder="z. B. ideen"></label><label>Beschreibung<input name="description" maxlength="120"></label><div class="modal-actions"><button class="primary">Erstellen</button></div></form>`,async e=>{const d=await postJ('/api/rooms',{serverId:sv.id,name:e.target.name.value,description:e.target.description.value});setTimeout(()=>selectRoom(d.room.id),350)})}
/* Mitglieder des aktiven Servers */
const srvMembers=()=>{const sv=curServer();return sv?users.filter(u=>sv.members[u.id]):users};
function roleChips(u){const sv=curServer(),m=sv?.members[u.id];if(!m)return'';return (sv.ownerId===u.id?'<span class="role-chip owner">Besitzer</span>':'')+(m.roles||[]).map(id=>sv.roles.find(r=>r.id===id)).filter(Boolean).map(r=>`<span class="role-chip" style="--rc:${esc(r.color)}">${esc(r.name)}</span>`).join('')}
function renderMembers(){const l=srvMembers().sort((a,b)=>onlineIds.includes(b.id)-onlineIds.includes(a.id)||a.displayName.localeCompare(b.displayName));$('#online-count').textContent=l.filter(u=>onlineIds.includes(u.id)).length;$('#member-list').innerHTML=l.map(u=>`<div class="member ${onlineIds.includes(u.id)?'online':''}"><span class="av-wrap">${av(u)}<i class="status st-${u.status||'online'}"></i></span><span>${esc(u.displayName)}${u.id===me?.id?' (du)':''}${u.statusText?` <small class="muted">${esc(u.statusText)}</small>`:''}</span></div>`).join('');if($('#detail-title').textContent==='Mitglieder')renderMemberDetails()}
function renderMemberDetails(){const sv=curServer(),R=u=>u.role==='admin'?'Administrator':'Mitglied';
 $('#detail-content').innerHTML=(sv?`<div class="card-actions"><button class="mini-btn" data-srvset>${I('gear',14)} Server-Einstellungen</button>${sv.mine?.perms?.some(p=>['MODERATE_MEMBERS','BAN_MEMBERS','MANAGE_CHANNELS'].includes(p))?'<button class="mini-btn" data-mod>Moderation</button>':''}${me.role==='admin'?`<button class="mini-btn" data-dash>${I('grid',14)} Dashboard</button><button class="mini-btn" data-audit>${I('shield',14)} Protokoll</button>`:''}</div>`:'')+srvMembers().map(u=>{const mg=sv?.mine.manage&&u.id!==me.id&&u.id!==sv.ownerId,sa=me.role==='admin'&&u.id!==me.id&&u.role!=='admin';return `<div class="detail-card member-card"><div class="mc-top"><span class="av-wrap">${av(u)}<i class="status ${onlineIds.includes(u.id)?'on':''}"></i></span><div><strong>${esc(u.displayName)}</strong><small>@${esc(u.username)}${u.role==='admin'?' · Seiten-Admin':''}${u.muted?' · stumm':''}</small>${u.statusText?`<small>${esc(u.statusText)}</small>`:''}</div></div><div class="chips-row">${roleChips(u)}</div>${u.bio?`<p>${esc(u.bio)}</p>`:''}<div class="card-actions">${u.id!==me.id?`<button class="mini-btn" data-dm="${esc(u.id)}">${I('chat',14)} Nachricht</button>`:''}${mg?`<button class="mini-btn" data-roles="${esc(u.id)}">Rollen</button><button class="mini-btn" data-kick="${esc(u.id)}">${I('ban',14)} Aus Server</button>`:''}${sa?`<button class="mini-btn" data-reset="${esc(u.id)}">${I('key',14)} Passwort</button><button class="mini-btn" data-mute="${esc(u.id)}" data-m="${u.muted?0:1}">${u.muted?'Stumm aufheben':'Stumm schalten'}</button><button class="mini-btn" data-remove="${esc(u.id)}">Konto löschen</button>`:''}</div></div>`}).join('');
 const c=$('#detail-content'),run=async(f,m)=>{try{await f();if(m)toast(m)}catch(e){toast(e.message)}};
 c.querySelector('[data-srvset]')?.addEventListener('click',openServerSettings);c.querySelector('[data-mod]')?.addEventListener('click',()=>window.OCModeration?.open(sv.id));c.querySelector('[data-dash]')?.addEventListener('click',openDashboard);
 c.querySelector('[data-audit]')?.addEventListener('click',()=>run(async()=>{const d=await api('/api/audit');showDetail('Admin-Protokoll',d.audit.length?d.audit.map(a=>`<div class="detail-card">${esc(a.text)}<small>${esc(a.by)} · ${fmt(a.at)}</small></div>`).join(''):'<p class="muted">Noch keine Einträge.</p>')}));
 c.querySelectorAll('[data-dm]').forEach(b=>b.onclick=()=>run(async()=>{const d=await postJ('/api/dm',{userId:b.dataset.dm});if(!rooms.some(r=>r.id===d.room.id))rooms.push(d.room);selectRoom(d.room.id);$('#detail-sidebar').classList.remove('open')}));
 c.querySelectorAll('[data-roles]').forEach(b=>b.onclick=()=>{const u=users.find(x=>x.id===b.dataset.roles),have=sv.members[u.id].roles||[];openModal('Rollen für '+u.displayName,`<form>${sv.roles.length?sv.roles.map(r=>`<label class="check"><input type="checkbox" name="r" value="${esc(r.id)}" ${have.includes(r.id)?'checked':''}> <span class="role-chip" style="--rc:${esc(r.color)}">${esc(r.name)}</span></label>`).join(''):'<p class="muted">Noch keine Rollen. Lege sie in den Server-Einstellungen an.</p>'}<div class="modal-actions"><button class="primary">Speichern</button></div></form>`,async e=>{await postJ('/api/servers/member',{serverId:sv.id,userId:u.id,action:'setRoles',roles:[...e.target.querySelectorAll('[name=r]:checked')].map(x=>x.value)})})});
 c.querySelectorAll('[data-kick]').forEach(b=>b.onclick=async()=>{if(await ask('Aus dem Server entfernen?','Entfernen'))run(()=>postJ('/api/servers/member',{serverId:sv.id,userId:b.dataset.kick,action:'kick'}),'Entfernt.')});
 c.querySelectorAll('[data-mute]').forEach(b=>b.onclick=()=>run(()=>postJ('/api/users/mute',{userId:b.dataset.mute,muted:b.dataset.m==='1'}),'Gespeichert.'));
 c.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>openModal('Neues Passwort setzen',`<form><label>Neues Passwort (mind. 10 Zeichen)<input name="pw" type="text" minlength="10" required></label><div class="modal-actions"><button class="primary">Setzen</button></div></form>`,async e=>{await postJ('/api/users/reset',{userId:b.dataset.reset,password:e.target.pw.value});toast('Passwort gesetzt, die Person wurde abgemeldet.')}));
 c.querySelectorAll('[data-remove]').forEach(b=>b.onclick=async()=>{if(await ask('Konto auf der ganzen Seite löschen?','Löschen'))run(()=>postJ('/api/users/remove',{userId:b.dataset.remove}),'Konto gelöscht.')})}
/* Server erstellen / beitreten */
$('#add-room').title='Server erstellen oder beitreten';
$('#add-room').onclick=async()=>{let list=[];try{list=(await api('/api/servers/browse')).servers.filter(x=>!x.joined)}catch{}
 openModal('Server',`<h3 class="mini-h">Eigenen Server erstellen</h3><form><label>Name<input name="name" required minlength="2" maxlength="32" placeholder="z. B. Klasse 8b"></label><label class="check"><input type="checkbox" name="pub"> Öffentlich: jeder kann beitreten</label><p class="tiny muted">Du bist Besitzer, kannst Kanäle anlegen, Rollen vergeben und Leute einladen.</p><div class="modal-actions"><button class="primary">Server erstellen</button></div></form><h3 class="mini-h">Mit Einladungscode beitreten</h3><div class="row"><input id="srv-code" placeholder="Code" maxlength="16" autocapitalize="characters"><button type="button" class="primary" id="srv-join">Beitreten</button></div><h3 class="mini-h">Öffentliche Server</h3>${list.length?list.map(x=>`<div class="detail-card row"><span class="srv-dot" style="background:${esc(x.color)}"></span><span class="grow"><b>${esc(x.name)}</b><small>${x.members} Mitglieder · von ${esc(x.owner||'?')}</small></span><button type="button" class="mini-btn" data-sj="${esc(x.id)}">Beitreten</button></div>`).join(''):'<p class="muted">Keine öffentlichen Server zum Beitreten.</p>'}`,async e=>{const d=await postJ('/api/servers/create',{name:e.target.name.value,public:e.target.pub.checked});setTimeout(()=>selectServer(d.server.id),450)});
 const join=async b=>{try{const d=await postJ('/api/servers/join',b);closeModal();toast('Beigetreten.');setTimeout(()=>selectServer(d.server.id),450)}catch(e){toast(e.message)}};
 $('#srv-join').onclick=()=>join({code:$('#srv-code').value});$('#modal-body').querySelectorAll('[data-sj]').forEach(b=>b.onclick=()=>join({serverId:b.dataset.sj}))};
/* Server-Einstellungen: Name, Sichtbarkeit, Einladungen, Nutzer hinzufügen, Rollen */
async function openServerSettings(){try{if(!window.PERM_META)window.PERM_META=await api('/api/permissions/meta')}catch{}const sv=curServer();if(!sv)return;const M=sv.mine,own=sv.ownerId===me.id,reopen=()=>setTimeout(()=>{closeModal();openServerSettings()},280),run=async(f,m)=>{try{await f();if(m)toast(m);reopen()}catch(e){toast(e.message)}},non=users.filter(u=>!sv.members[u.id]);
 const canR=hasP(sv,'MANAGE_ROLES'),canS=hasP(sv,'MANAGE_SERVER'),PM=window.PERM_META||{perms:[],groups:[]},pl=k=>PM.perms.find(x=>x.key===k)||{label:k,desc:''};
 const permBoxes=(cur,lock,skip)=>PM.groups.map(g=>`<div class="perm-group"><b class="tiny muted">${esc(g.label)}</b><div class="perm-row">${g.perms.filter(k=>k!==skip).map(k=>`<label class="check" title="${esc(pl(k).desc)}"><input type="checkbox" data-p="${k}" ${cur.includes(k)?'checked':''} ${lock||(!M.super&&!M.perms.includes(k)&&!cur.includes(k))?'disabled':''}> ${esc(pl(k).label)}</label>`).join('')}</div></div>`).join('');
 const roles=[...sv.roles].sort((a,b)=>b.position-a.position).map(r=>{const ed=M.super||r.position<M.rank;return`<div class="detail-card role-row" data-rid="${esc(r.id)}"><div class="row"><input class="r-name grow" value="${esc(r.name)}" maxlength="24" ${ed?'':'disabled'}><input type="color" class="r-col" value="${esc(r.color)}" ${ed?'':'disabled'}><button type="button" class="mini-btn" data-rmove="up" title="Rang erhöhen" ${ed?'':'disabled'}>▲</button><button type="button" class="mini-btn" data-rmove="down" title="Rang senken" ${ed?'':'disabled'}>▼</button></div><details><summary class="tiny">Rechte (${r.perms.length}) · Rang ${r.position}${ed?'':' · nicht bearbeitbar (steht nicht unter deiner Rolle)'}</summary>${permBoxes(r.perms,!ed)}</details>${ed?'<div class="card-actions"><button type="button" class="mini-btn" data-rsave>Speichern</button><button type="button" class="mini-btn" data-rdel>Löschen</button></div>':''}</div>`}).join('');
 const everyoneCard=sv.everyone?`<div class="detail-card role-row" id="ev-row"><div class="row"><b class="grow">@everyone – alle Mitglieder</b></div><details><summary class="tiny">Grundrechte (${sv.everyone.perms.length})</summary>${permBoxes(sv.everyone.perms,false,'ADMINISTRATOR')}</details><div class="card-actions"><button type="button" class="mini-btn" id="ev-save">Speichern</button></div></div>`:'';
 openModal('Server: '+sv.name,`${canS?`<form><label>Servername<input name="name" value="${esc(sv.name)}" required minlength="2" maxlength="32"></label><label>Farbe<input type="color" name="color" value="${esc(sv.color)}"></label><label class="check"><input type="checkbox" name="pub" ${sv.public?'checked':''}> Öffentlich: jeder kann beitreten, der Server erscheint in der Liste</label><div class="modal-actions"><button class="primary">Speichern</button></div></form>`:'<p class="muted">Du hast hier keine Verwaltungsrechte.</p>'}${M.invite?`<h3 class="mini-h">Einladungscodes</h3>${sv.invites.map(i=>`<div class="detail-card row"><span class="grow"><b>${esc(i.code)}</b><small>${i.uses} benutzt${i.max?' von '+i.max:''}${i.expires?' · gültig bis '+fmt(i.expires):''}</small></span><button type="button" class="mini-btn" data-idel="${esc(i.code)}">Löschen</button></div>`).join('')||'<p class="muted">Keine Codes.</p>'}<div class="modal-actions"><button type="button" class="secondary" id="sv-inv">Neuer Code (7 Tage)</button></div><h3 class="mini-h">Nutzer direkt hinzufügen</h3>${non.length?non.map(u=>`<div class="detail-card row"><span class="grow">${esc(u.displayName)}<small>@${esc(u.username)}</small></span><button type="button" class="mini-btn" data-addu="${esc(u.id)}">Hinzufügen</button></div>`).join(''):'<p class="muted">Alle Nutzer sind schon Mitglied.</p>'}`:''}${canR?`<h3 class="mini-h">Rollen</h3><p class="tiny muted">Je höher der Rang, desto mehr Macht: Du kannst nur Rollen und Mitglieder unterhalb deiner höchsten Rolle verwalten und nur Rechte vergeben, die du selbst hast. Kanalbezogene Rechte stellst du in den Kanal-Einstellungen ein.</p>${roles}<div class="modal-actions"><button type="button" class="secondary" id="sv-newrole">Neue Rolle</button></div><h3 class="mini-h">Grundrechte für alle</h3>${everyoneCard}`:''}<div class="modal-actions">${(own||me.role==='admin')&&sv.id!=='main'?'<button type="button" class="secondary danger-text" id="sv-del">Server löschen</button>':''}${own?'':'<button type="button" class="secondary danger-text" id="sv-leave">Server verlassen</button>'}</div>`,async e=>{await postJ('/api/servers/update',{serverId:sv.id,name:e.target.name.value,color:e.target.color.value,public:e.target.pub.checked})});
 $('.modal-card').classList.add('wide');const B=$('#modal-body');
 B.querySelector('#sv-inv')?.addEventListener('click',()=>run(()=>postJ('/api/servers/invite',{serverId:sv.id,days:7,max:0})));
 B.querySelectorAll('[data-idel]').forEach(b=>b.onclick=()=>run(()=>postJ('/api/servers/invite',{serverId:sv.id,del:b.dataset.idel})));
 B.querySelectorAll('[data-addu]').forEach(b=>b.onclick=()=>run(()=>postJ('/api/servers/member',{serverId:sv.id,userId:b.dataset.addu,action:'add'}),'Hinzugefügt.'));
 B.querySelector('#ev-save')?.addEventListener('click',()=>run(()=>postJ('/api/servers/role',{serverId:sv.id,action:'everyone',perms:[...B.querySelectorAll('#ev-row [data-p]:checked')].map(x=>x.dataset.p)}),'Gespeichert.'));
 B.querySelectorAll('.role-row[data-rid]').forEach(row=>{row.querySelectorAll('[data-rmove]').forEach(b=>b.onclick=()=>run(()=>postJ('/api/servers/role',{serverId:sv.id,action:'move',dir:b.dataset.rmove,role:{id:row.dataset.rid}})));if(!row.querySelector('[data-rsave]'))return;row.querySelector('[data-rsave]').onclick=()=>run(()=>postJ('/api/servers/role',{serverId:sv.id,role:{id:row.dataset.rid,name:row.querySelector('.r-name').value,color:row.querySelector('.r-col').value,perms:[...row.querySelectorAll('[data-p]:checked')].map(x=>x.dataset.p)}}),'Rolle gespeichert.');row.querySelector('[data-rdel]').onclick=()=>run(()=>postJ('/api/servers/role',{serverId:sv.id,action:'delete',role:{id:row.dataset.rid}}))});
 B.querySelector('#sv-newrole')?.addEventListener('click',()=>run(()=>postJ('/api/servers/role',{serverId:sv.id,role:{name:'Neue Rolle',color:'#99aab5',perms:[]}})));
 B.querySelector('#sv-del')?.addEventListener('click',async()=>{closeModal();if(await ask('Server samt allen Kanälen unwiderruflich löschen?','Löschen'))postJ('/api/servers/delete',{serverId:sv.id}).catch(e=>toast(e.message))});
 B.querySelector('#sv-leave')?.addEventListener('click',async()=>{closeModal();if(await ask('Diesen Server verlassen?','Verlassen'))postJ('/api/servers/leave',{serverId:sv.id}).catch(e=>toast(e.message))})}
/* ===== Whiteboard 2.0 ===== */
let wb=null;const wsend=o=>{if(ws?.readyState===1)ws.send(JSON.stringify(o))};
const WB_COL=['#ffffff','#1e1f22','#f23f43','#ff8a3d','#fee75c','#23a559','#00a8fc','#5865f2','#9b59b6','#eb459e','#8d6e63','#9aa0a6'],WB_W=[2,4,8,16];
const WB_TOOLS=[['select','Auswahl: verschieben, doppeltippen = Text ändern'],['hand','Hand: Ansicht verschieben'],['pen','Stift (Apple Pencil druckempfindlich)'],['marker','Textmarker'],['eraser','Radierer'],['line','Linie'],['arrow','Pfeil'],['rect','Rechteck'],['ellipse','Ellipse'],['text','Text'],['note','Haftnotiz']];
function wbBox(o){if(o.p){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(let i=0;i<o.p.length;i+=3){a=Math.min(a,o.p[i]);c=Math.max(c,o.p[i]);b=Math.min(b,o.p[i+1]);d=Math.max(d,o.p[i+1])}const m=o.w*(o.t==='marker'?1.6:1)+4;return[a-m,b-m,c+m,d+m]}if(o.t==='note')return[o.x,o.y,o.x+220,o.y+170];if(o.t==='text'){const l=(o.text||' ').split('\n');return[o.x,o.y,o.x+Math.max(...l.map(t=>t.length))*o.fs*.6,o.y+l.length*o.fs*1.25]}return[Math.min(o.x,o.x2)-6,Math.min(o.y,o.y2)-6,Math.max(o.x,o.x2)+6,Math.max(o.y,o.y2)+6]}
function wbHit(o,px,py,tol){const[a,b,c,d]=wbBox(o);if(px<a-tol||px>c+tol||py<b-tol||py>d+tol)return false;const seg=(x1,y1,x2,y2)=>{const dx=x2-x1,dy=y2-y1,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((px-x1)*dx+(py-y1)*dy)/l)):0;return Math.hypot(px-x1-t*dx,py-y1-t*dy)};
 if(o.p){const r=o.w*(o.t==='marker'?1.6:.7)+tol;if(o.p.length<6)return Math.hypot(px-o.p[0],py-o.p[1])<=r;for(let i=0;i+5<o.p.length;i+=3)if(seg(o.p[i],o.p[i+1],o.p[i+3],o.p[i+4])<=r)return true;return false}
 if(o.t==='line'||o.t==='arrow')return seg(o.x,o.y,o.x2,o.y2)<=o.w+tol;
 if(o.t==='rect'){if(o.fill)return true;const e=o.w+tol,X=Math.min(o.x,o.x2),Y=Math.min(o.y,o.y2),X2=Math.max(o.x,o.x2),Y2=Math.max(o.y,o.y2);return px<X+e||px>X2-e||py<Y+e||py>Y2-e}
 if(o.t==='ellipse'){const cx=(o.x+o.x2)/2,cy=(o.y+o.y2)/2,rx=Math.abs(o.x2-o.x)/2||1,ry=Math.abs(o.y2-o.y)/2||1,q=Math.hypot((px-cx)/rx,(py-cy)/ry);return o.fill?q<=1.15:Math.abs(q-1)<=.2}return true}
function wbMoved(o,dx,dy){const n={...o};if(o.p)n.p=o.p.map((v,i)=>i%3===2?v:v+(i%3===0?dx:dy));else{n.x=o.x+dx;n.y=o.y+dy;if(o.x2!==undefined){n.x2=o.x2+dx;n.y2=o.y2+dy}}return n}
function wbWrap(x,t,px,py,mw,lh,mh){let y=py;for(const para of t.split('\n')){let line='';for(const wd of para.split(' ')){const test=line?line+' '+wd:wd;if(x.measureText(test).width>mw&&line){x.fillText(line,px,y);y+=lh;line=wd}else line=test}x.fillText(line,px,y);y+=lh;if(y-py>mh)break}}
function wbDrawObj(x,o){x.save();x.lineCap=x.lineJoin='round';x.strokeStyle=o.c;x.fillStyle=o.c;
 if(o.p){const p=o.p,mk=o.t==='marker';if(mk){x.globalAlpha=.35;x.lineCap='butt';x.lineWidth=o.w*3;x.beginPath();x.moveTo(p[0],p[1]);for(let i=3;i<p.length;i+=3)x.lineTo(p[i],p[i+1]);if(p.length<6)x.lineTo(p[0]+.1,p[1]);x.stroke()}
  else if(p.length<6){x.beginPath();x.arc(p[0],p[1],o.w/2,0,7);x.fill()}
  else{const P=[];for(let i=0;i<p.length;i+=3)P.push([p[i],p[i+1],p[i+2]||50]);for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],c=P[i+1],m0=i===1?a:[(a[0]+b[0])/2,(a[1]+b[1])/2],m1=!c?b:[(b[0]+c[0])/2,(b[1]+c[1])/2];x.lineWidth=o.w*(.4+1.2*b[2]/100);x.beginPath();x.moveTo(m0[0],m0[1]);x.quadraticCurveTo(b[0],b[1],m1[0],m1[1]);x.stroke()}}}
 else if(o.t==='line'||o.t==='arrow'){x.lineWidth=o.w;x.beginPath();x.moveTo(o.x,o.y);x.lineTo(o.x2,o.y2);x.stroke();if(o.t==='arrow'){const a=Math.atan2(o.y2-o.y,o.x2-o.x),L=12+o.w*2;x.beginPath();x.moveTo(o.x2-L*Math.cos(a-.45),o.y2-L*Math.sin(a-.45));x.lineTo(o.x2,o.y2);x.lineTo(o.x2-L*Math.cos(a+.45),o.y2-L*Math.sin(a+.45));x.stroke()}}
 else if(o.t==='rect'||o.t==='ellipse'){x.lineWidth=o.w;x.beginPath();if(o.t==='rect')x.rect(Math.min(o.x,o.x2),Math.min(o.y,o.y2),Math.abs(o.x2-o.x),Math.abs(o.y2-o.y));else x.ellipse((o.x+o.x2)/2,(o.y+o.y2)/2,Math.abs(o.x2-o.x)/2,Math.abs(o.y2-o.y)/2,0,0,7);if(o.fill){x.globalAlpha=.28;x.fillStyle=o.fill;x.fill();x.globalAlpha=1}x.stroke()}
 else if(o.t==='text'){x.font=`600 ${o.fs}px system-ui,sans-serif`;x.textBaseline='top';(o.text||'').split('\n').forEach((l,i)=>x.fillText(l,o.x,o.y+i*o.fs*1.25))}
 else if(o.t==='note'){x.shadowColor='#0007';x.shadowBlur=12;x.shadowOffsetY=4;x.fillRect(o.x,o.y,220,170);x.shadowColor='transparent';x.fillStyle='#202225';x.font=`500 ${o.fs}px system-ui,sans-serif`;x.textBaseline='top';wbWrap(x,o.text||'',o.x+12,o.y+12,196,o.fs*1.25,146)}
 x.restore()}
function wbDraw(){const w=wb,x=w.ctx,d=w.dpr,v=w.view;x.setTransform(1,0,0,1,0,0);x.fillStyle=w.light?'#ffffff':'#1e1f22';x.fillRect(0,0,w.cv.width,w.cv.height);x.setTransform(d*v.s,0,0,d*v.s,d*v.x,d*v.y);
 if(w.grid&&v.s>.3){const st=40,x0=Math.floor(-v.x/v.s/st)*st,x1=(w.cv.width/d-v.x)/v.s,y0=Math.floor(-v.y/v.s/st)*st,y1=(w.cv.height/d-v.y)/v.s;x.fillStyle=w.light?'#d0d3d8':'#35373c';for(let gx=x0;gx<x1;gx+=st)for(let gy=y0;gy<y1;gy+=st)x.fillRect(gx-1/v.s,gy-1/v.s,2/v.s,2/v.s)}
 for(const o of w.objs.values())wbDrawObj(x,o);for(const o of w.live.values())wbDrawObj(x,o);if(w.cur)wbDrawObj(x,w.cur);
 if(w.sel){const o=w.objs.get(w.sel);if(o){const[a,b,c,e]=wbBox(o);x.save();x.strokeStyle='#5865f2';x.lineWidth=1.5/v.s;x.setLineDash([6/v.s,4/v.s]);x.strokeRect(a,b,c-a,e-b);x.restore()}}}
function wbUi(){const w=wb,o=w.ov,q=s=>o.querySelector(s);o.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===w.tool));o.querySelectorAll('[data-col]').forEach(b=>b.classList.toggle('on',b.dataset.col===w.color));o.querySelectorAll('[data-w]').forEach(b=>b.classList.toggle('on',+b.dataset.w===w.width));q('#wb-fill').classList.toggle('on',w.fill);q('#wb-po').classList.toggle('on',w.po);q('#wb-grid').classList.toggle('on',w.grid);q('#wb-undo').disabled=!w.undo.length;q('#wb-redo').disabled=!w.redo.length;q('#wb-del').disabled=q('#wb-dup').disabled=!w.sel;q('#wb-cc').value=w.color}
function wbHint(t){const h=wb.ov.querySelector('#wb-hint');h.textContent=t;h.classList.add('show');clearTimeout(wb.ht);wb.ht=setTimeout(()=>h.classList.remove('show'),6000)}
function wbAdd(o){const w=wb;w.objs.set(o.id,o);w.undo.push({add:[o]});w.redo=[];wsend({type:'wbadd',roomId:w.room,o});w.dirty=1;wbUi()}
function wbPatch(o,patch){const w=wb,a={...o,...patch};w.objs.set(o.id,a);w.undo.push({upd:{before:o,after:a}});w.redo=[];wsend({type:'wbupd',roomId:w.room,id:o.id,patch});w.dirty=1;wbUi()}
function wbColor(c,quiet){const w=wb;w.color=c;const o=w.sel&&w.objs.get(w.sel);if(o&&!quiet)wbPatch(o,{c});wbUi()}
function wbDelSel(){const w=wb,o=w.sel&&w.objs.get(w.sel);if(!o)return;w.objs.delete(o.id);w.undo.push({del:[o]});w.redo=[];w.sel=null;wsend({type:'wbdel',roomId:w.room,ids:[o.id]});w.dirty=1;wbUi()}
function wbDup(){const w=wb,o=w.sel&&w.objs.get(w.sel);if(!o)return;const n={...wbMoved(o,24,24),id:uid()+uid()};wbAdd(n);w.sel=n.id;wbUi()}
function wbApply(op,inv){const w=wb,add=(inv?op.del:op.add)||[],del=(inv?op.add:op.del)||[];add.forEach(o=>{w.objs.set(o.id,o);wsend({type:'wbadd',roomId:w.room,o})});if(del.length){del.forEach(o=>w.objs.delete(o.id));wsend({type:'wbdel',roomId:w.room,ids:del.map(o=>o.id)})}if(op.upd){const o=inv?op.upd.before:op.upd.after;w.objs.set(o.id,o);wsend({type:'wbupd',roomId:w.room,id:o.id,patch:o})}w.sel=null;w.dirty=1;wbUi()}
function wbUndo(){const op=wb.undo.pop();if(!op)return;wb.redo.push(op);wbApply(op,true)}
function wbRedo(){const op=wb.redo.pop();if(!op)return;wb.undo.push(op);wbApply(op,false)}
function wbEndCur(){const w=wb,o=w.cur;w.cur=null;if(!o)return;if(!o.p&&Math.hypot(o.x2-o.x,o.y2-o.y)<4)return;wbAdd(o)}
function wbLive(){const w=wb;if(!w.cur||Date.now()-w.lastLive<90)return;w.lastLive=Date.now();wsend({type:'wblive',roomId:w.room,o:w.cur})}
function wbErase(x,y){const w=wb;for(const o of [...w.objs.values()])if(wbHit(o,x,y,10/w.view.s)){w.objs.delete(o.id);w.erased.push(o);if(w.sel===o.id)w.sel=null}w.dirty=1}
function wbHitAt(x,y,types){const w=wb,a=[...w.objs.values()];for(let i=a.length-1;i>=0;i--){const o=a[i];if(types&&!types.includes(o.t))continue;if(wbHit(o,x,y,8/w.view.s))return o}return null}
function wbText(o,isNew){const w=wb,s=w.view.s,note=o.t==='note',ta=document.createElement('textarea');ta.className='wb-ta';ta.style.cssText=`left:${o.x*s+w.view.x}px;top:${o.y*s+w.view.y}px;font-size:${o.fs*s}px;color:${note?'#202225':o.c};width:${(note?220:260)*s}px;height:${(note?170:o.fs*2.6)*s}px;${note?`background:${o.c};`:''}`;ta.value=o.text||'';w.ov.append(ta);ta.focus();let done=false;
 const fin=()=>{if(done)return;done=true;const t=ta.value.trim();ta.remove();if(isNew){if(t)wbAdd({...o,text:t})}else if(t&&t!==o.text)wbPatch(o,{text:t})};
 ta.onblur=fin;ta.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ta.blur()}if(e.key==='Escape'){done=true;ta.remove()}e.stopPropagation()}}
function wbNew(t,x,y){const w=wb,R=Math.round;wbText({id:uid()+uid(),t,c:w.color,w:w.width,x:R(x-(t==='note'?110:0)),y:R(y-(t==='note'?85:10)),x2:0,y2:0,fill:'',text:'',fs:t==='note'?18:14+w.width*2},true)}
function wbFit(){const w=wb,a=[...w.objs.values()];if(!a.length){w.view={x:innerWidth/2,y:innerHeight/2,s:1};w.dirty=1;return}let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;a.forEach(o=>{const[p,q,r,t]=wbBox(o);x0=Math.min(x0,p);y0=Math.min(y0,q);x1=Math.max(x1,r);y1=Math.max(y1,t)});const s=Math.max(.1,Math.min(2,(innerWidth-180)/(x1-x0||1),(innerHeight-220)/(y1-y0||1)));w.view={s,x:innerWidth/2-(x0+x1)/2*s,y:innerHeight/2-(y0+y1)/2*s};w.dirty=1}
function wbPng(){const w=wb,a=[...w.objs.values()];if(!a.length){wbHint('Das Whiteboard ist leer.');return}let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;a.forEach(o=>{const[p,q,r,t]=wbBox(o);x0=Math.min(x0,p);y0=Math.min(y0,q);x1=Math.max(x1,r);y1=Math.max(y1,t)});x0-=40;y0-=40;x1+=40;y1+=40;const sc=Math.min(2,3000/(x1-x0),3000/(y1-y0)),c=document.createElement('canvas');c.width=Math.round((x1-x0)*sc);c.height=Math.round((y1-y0)*sc);const x=c.getContext('2d');x.fillStyle=w.light?'#fff':'#1e1f22';x.fillRect(0,0,c.width,c.height);x.setTransform(sc,0,0,sc,-x0*sc,-y0*sc);a.forEach(o=>wbDrawObj(x,o));c.toBlob(b=>{const l=document.createElement('a');l.href=URL.createObjectURL(b);l.download='whiteboard.png';l.click()})}
function wbConfirm(msg,cb){const d=wb.ov.querySelector('#wb-dlg');d.classList.remove('hidden');d.innerHTML=`<div>${esc(msg)}</div><div class="row"><button class="wb-t" id="wbn">Abbrechen</button><button class="wb-t danger" id="wby">Löschen</button></div>`;d.querySelector('#wbn').onclick=()=>d.classList.add('hidden');d.querySelector('#wby').onclick=()=>{d.classList.add('hidden');cb()}}
function wbClose(){const w=wb;if(!w)return;clearInterval(w.timer);removeEventListener('keydown',w.key);removeEventListener('keyup',w.keyup);removeEventListener('resize',w.rs);w.ov.remove();wb=null}
function wbEvent(d){const w=wb;if(!w||d.roomId!==w.room)return;
 if(d.type==='wb'){w.objs=new Map(d.objs.map(o=>[o.id,o]));w.dirty=1}
 else if(d.type==='wbadd'&&d.from!==me.id){w.objs.set(d.o.id,d.o);w.live.delete(d.o.id);w.dirty=1}
 else if(d.type==='wbupd'&&d.from!==me.id){w.objs.set(d.o.id,d.o);w.dirty=1}
 else if(d.type==='wbdel'&&d.from!==me.id){d.ids.forEach(i=>w.objs.delete(i));if(w.sel&&d.ids.includes(w.sel))w.sel=null;w.dirty=1;wbUi()}
 else if(d.type==='wbclear'&&d.from!==me.id){w.objs.clear();w.undo=[];w.redo=[];w.sel=null;w.dirty=1;wbUi()}
 else if(d.type==='wblive'&&d.from!==me.id){w.live.set(d.o.id,{...d.o,ts:Date.now()});w.dirty=1}}
function openWb(){if(wb||!activeRoom)return;closeModal();const room=activeRoom,ov=document.createElement('div');ov.id='wb-ov';
 ov.innerHTML=`<canvas id="wb-cv"></canvas><div class="wb-top"><button class="wb-b" id="wb-close" title="Schließen">${I('x',20)}</button><b class="wb-title">Whiteboard · ${esc(roomLabel(room))}</b><span class="wb-sp"></span><button class="wb-b" id="wb-undo" title="Rückgängig">${I('undo',19)}</button><button class="wb-b" id="wb-redo" title="Wiederholen">${I('redo',19)}</button><button class="wb-b" id="wb-dup" title="Auswahl duplizieren">${I('copy',19)}</button><button class="wb-b" id="wb-del" title="Auswahl löschen">${I('trash',19)}</button><button class="wb-b" id="wb-grid" title="Raster">${I('grid',19)}</button><button class="wb-b" id="wb-bg" title="Hell oder dunkel">${I('moon',19)}</button><button class="wb-b" id="wb-fit" title="Alles anzeigen">${I('fit',19)}</button><button class="wb-b" id="wb-png" title="Als Bild speichern">${I('download',19)}</button><button class="wb-b" id="wb-clr" title="Alles löschen">${I('ban',19)}</button></div><div class="wb-tools">${WB_TOOLS.map(([k,t])=>`<button class="wb-b" data-tool="${k}" title="${t}">${I(k,21)}</button>`).join('')}</div><div class="wb-side"><div class="wb-cols">${WB_COL.map(c=>`<button class="wb-c" data-col="${c}" style="background:${c}"></button>`).join('')}<input type="color" id="wb-cc" value="#ffffff" title="Eigene Farbe"></div><div class="wb-ws">${WB_W.map(n=>`<button class="wb-w" data-w="${n}"><i style="width:${n+4}px;height:${n+4}px"></i></button>`).join('')}</div><button class="wb-t" id="wb-fill">Füllung</button><button class="wb-t" id="wb-po">Nur Pencil</button></div><div id="wb-dlg" class="hidden"></div><div id="wb-hint" class="wb-hint"></div>`;
 document.body.append(ov);const cv=ov.querySelector('#wb-cv'),w=wb={room,cv,ctx:cv.getContext('2d'),ov,tool:'pen',color:'#ffffff',width:4,fill:false,po:false,pen:false,grid:true,light:false,objs:new Map(),live:new Map(),view:{x:innerWidth/2,y:innerHeight/2,s:1},undo:[],redo:[],ptrs:new Map(),mode:null,sel:null,cur:null,dirty:1,lastLive:0,erased:[]},R=Math.round,q=s=>ov.querySelector(s);
 w.rs=()=>{w.dpr=Math.min(2,devicePixelRatio||1);cv.width=innerWidth*w.dpr;cv.height=innerHeight*w.dpr;w.dirty=1};w.rs();addEventListener('resize',w.rs);
 (function loop(){if(!wb||wb!==w)return;if(w.dirty){w.dirty=0;wbDraw()}requestAnimationFrame(loop)})();
 w.timer=setInterval(()=>{const t=Date.now();for(const[k,o]of w.live)if(t-o.ts>5000){w.live.delete(k);w.dirty=1}},1500);
 w.key=e=>{if(e.target.tagName==='TEXTAREA')return;if((e.key==='Delete'||e.key==='Backspace')&&w.sel){e.preventDefault();wbDelSel()}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?wbRedo():wbUndo()}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();wbRedo()}else if(e.key==='Escape')wbClose();else if(e.key===' '){w.space=true;e.preventDefault()}};w.keyup=e=>{if(e.key===' ')w.space=false};addEventListener('keydown',w.key);addEventListener('keyup',w.keyup);
 ov.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{w.tool=b.dataset.tool;if(w.tool==='note'&&['#ffffff','#1e1f22'].includes(w.color))w.color='#fee75c';if(w.tool!=='select')w.sel=null;wbUi();w.dirty=1});
 ov.querySelectorAll('[data-col]').forEach(b=>b.onclick=()=>wbColor(b.dataset.col));q('#wb-cc').oninput=e=>wbColor(e.target.value);
 ov.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{w.width=+b.dataset.w;const o=w.sel&&w.objs.get(w.sel);if(o&&o.w!==undefined&&!['text','note'].includes(o.t))wbPatch(o,{w:w.width});wbUi()});
 q('#wb-fill').onclick=()=>{w.fill=!w.fill;wbUi()};q('#wb-po').onclick=()=>{w.po=!w.po;wbUi()};q('#wb-close').onclick=wbClose;q('#wb-undo').onclick=wbUndo;q('#wb-redo').onclick=wbRedo;q('#wb-del').onclick=wbDelSel;q('#wb-dup').onclick=wbDup;q('#wb-fit').onclick=wbFit;q('#wb-png').onclick=wbPng;
 q('#wb-grid').onclick=()=>{w.grid=!w.grid;w.dirty=1;wbUi()};q('#wb-bg').onclick=()=>{w.light=!w.light;if(w.light&&w.color==='#ffffff')wbColor('#1e1f22',true);else if(!w.light&&w.color==='#1e1f22')wbColor('#ffffff',true);q('#wb-bg').innerHTML=I(w.light?'sun':'moon',19);w.dirty=1};
 q('#wb-clr').onclick=()=>wbConfirm('Whiteboard für alle löschen?',()=>{w.objs.clear();w.undo=[];w.redo=[];w.sel=null;wsend({type:'wbclear',roomId:w.room});w.dirty=1;wbUi()});
 const pt=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left-w.view.x)/w.view.s,(e.clientY-r.top-w.view.y)/w.view.s]},cancel=()=>{if(w.mode==='move'&&w.orig)w.objs.set(w.orig.id,w.orig);w.cur=null;w.erased=[];w.orig=null};
 cv.oncontextmenu=e=>e.preventDefault();
 cv.onpointerdown=e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);w.ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(e.pointerType==='pen'&&!w.pen){w.pen=true;w.po=true;wbUi();wbHint('Apple Pencil erkannt: Der Pencil zeichnet, der Finger verschiebt die Ansicht. „Nur Pencil“ schaltet das um.')}
  if(w.ptrs.size===2){cancel();const[a,b]=[...w.ptrs.values()];w.pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,v:{...w.view}};w.mode='pinch';w.dirty=1;return}
  if(w.ptrs.size>2)return;
  if(w.tool==='hand'||e.button===1||w.space||(e.pointerType==='touch'&&w.po)){w.mode='pan';w.last=[e.clientX,e.clientY];return}
  const[x,y]=pt(e),pr=e.pointerType==='pen'?R(e.pressure*100)||50:50,t=w.tool;
  if(t==='pen'||t==='marker'){w.cur={id:uid()+uid(),t,c:w.color,w:w.width,p:[R(x),R(y),pr]};w.mode='draw'}
  else if(t==='eraser'){w.mode='erase';w.erased=[];wbErase(x,y)}
  else if(['line','arrow','rect','ellipse'].includes(t)){w.cur={id:uid()+uid(),t,c:w.color,w:w.width,x:R(x),y:R(y),x2:R(x),y2:R(y),fill:w.fill?w.color:''};w.mode='shape'}
  else if(t==='text'||t==='note'){const h=wbHitAt(x,y,['text','note']);if(h)wbText(h,false);else wbNew(t,x,y)}
  else if(t==='select'){const h=wbHitAt(x,y),now=Date.now();if(h){if(w.lastTap&&now-w.lastTap.t<350&&w.lastTap.id===h.id&&(h.t==='text'||h.t==='note')){wbText(h,false);return}w.lastTap={t:now,id:h.id};w.sel=h.id;w.mode='move';w.orig=h;w.start=[x,y]}else{w.sel=null;w.mode='pan';w.last=[e.clientX,e.clientY]}wbUi()}
  w.dirty=1};
 cv.onpointermove=e=>{const p=w.ptrs.get(e.pointerId);if(!p)return;p.x=e.clientX;p.y=e.clientY;
  if(w.mode==='pinch'&&w.ptrs.size>=2){const[a,b]=[...w.ptrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1,cx=(a.x+b.x)/2,cy=(a.y+b.y)/2,s=Math.max(.1,Math.min(6,w.pinch.v.s*d/w.pinch.d)),wx=(w.pinch.cx-w.pinch.v.x)/w.pinch.v.s,wy=(w.pinch.cy-w.pinch.v.y)/w.pinch.v.s;w.view={s,x:cx-wx*s,y:cy-wy*s};w.dirty=1;return}
  if(w.mode==='pan'){w.view.x+=e.clientX-w.last[0];w.view.y+=e.clientY-w.last[1];w.last=[e.clientX,e.clientY];w.dirty=1;return}
  if(w.mode==='draw'&&w.cur){for(const ev of (e.getCoalescedEvents?.()||[e])){const[x,y]=pt(ev),n=w.cur.p.length;if(Math.hypot(x-w.cur.p[n-3],y-w.cur.p[n-2])<2/w.view.s)continue;w.cur.p.push(R(x),R(y),e.pointerType==='pen'?R(ev.pressure*100)||50:50)}if(w.cur.p.length>=1190){const last=w.cur.p.slice(-3),tt=w.cur.t;wbEndCur();w.cur={id:uid()+uid(),t:tt,c:w.color,w:w.width,p:last}}wbLive();w.dirty=1}
  else if(w.mode==='shape'&&w.cur){const[x,y]=pt(e);w.cur.x2=R(x);w.cur.y2=R(y);wbLive();w.dirty=1}
  else if(w.mode==='erase'){const[x,y]=pt(e);wbErase(x,y)}
  else if(w.mode==='move'&&w.orig){const[x,y]=pt(e);w.objs.set(w.orig.id,wbMoved(w.orig,R(x-w.start[0]),R(y-w.start[1])));w.dirty=1}};
 cv.onpointerup=cv.onpointercancel=e=>{w.ptrs.delete(e.pointerId);if(w.mode==='pinch'){if(w.ptrs.size<2)w.mode=null;return}
  if(w.mode==='draw'||w.mode==='shape')wbEndCur();
  else if(w.mode==='erase'){if(w.erased.length){w.undo.push({del:w.erased});w.redo=[];wsend({type:'wbdel',roomId:w.room,ids:w.erased.map(o=>o.id)})}w.erased=[]}
  else if(w.mode==='move'&&w.orig){const o=w.objs.get(w.orig.id);if(o&&JSON.stringify(o)!==JSON.stringify(w.orig)){w.undo.push({upd:{before:w.orig,after:o}});w.redo=[];wsend({type:'wbupd',roomId:w.room,id:o.id,patch:o})}}
  w.mode=null;w.orig=null;w.dirty=1;wbUi()};
 cv.onwheel=e=>{e.preventDefault();if(e.ctrlKey||e.metaKey){const r=cv.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,s=Math.max(.1,Math.min(6,w.view.s*Math.exp(-e.deltaY*.01))),wx=(mx-w.view.x)/w.view.s,wy=(my-w.view.y)/w.view.s;w.view={s,x:mx-wx*s,y:my-wy*s}}else{w.view.x-=e.deltaX;w.view.y-=e.deltaY}w.dirty=1};
 wbUi();wsend({type:'wbget',roomId:room})}
/* Ereignisse für Server */
const _h6=handleEvent;handleEvent=function(d){
 if(d.type==='init')servers=d.servers||[];
 _h6(d);
 if(d.type==='init'){const r=rooms.find(x=>x.id===activeRoom);activeServer=r?.serverId||servers[0]?.id||null;renderAll()}
 if(d.type==='servers'){servers=d.servers;if(!servers.some(x=>x.id===activeServer))activeServer=servers[0]?.id||null;renderRooms();renderMembers()}
 if(d.type==='rooms'){const r=rooms.find(x=>x.id===activeRoom);if(r?.serverId&&r.serverId!==activeServer)activeServer=r.serverId;renderRooms();renderMembers()}};

/* ===================================================================
   v6.1 – Scroll-/Layout-Fix, flackerfreie Bilder, Sync (Board, Notizen,
   Kalender, Geräte), Verbindungs-Wächter, Push-Einrichtung, QR-Code
   =================================================================== */
(function(){
'use strict';
const root=document.documentElement,CID=Math.random().toString(36).slice(2,10);

/* ---------- Sichtbare Fläche (iPad-Tastatur) ---------- */
function fitVV(){const vv=window.visualViewport,h=vv?vv.height:innerHeight;root.style.setProperty('--vvh',Math.round(h)+'px');if(document.scrollingElement&&document.scrollingElement.scrollTop)scrollTo(0,0);if(stick)requestAnimationFrame(()=>{msgList.scrollTop=msgList.scrollHeight})}
let stick=true;
fitVV();
if(window.visualViewport){visualViewport.addEventListener('resize',fitVV);visualViewport.addEventListener('scroll',fitVV)}
addEventListener('resize',fitVV);addEventListener('orientationchange',()=>setTimeout(fitVV,250));

/* ---------- Scroll-Position bleibt erhalten, Bilder springen nicht ---------- */
msgList.addEventListener('scroll',()=>{stick=msgList.scrollHeight-msgList.scrollTop-msgList.clientHeight<120},{passive:true});
msgList.addEventListener('load',e=>{if(e.target.tagName==='IMG'&&stick)msgList.scrollTop=msgList.scrollHeight},true);
msgList.addEventListener('error',e=>{const im=e.target;if(!im||im.tagName!=='IMG'||!im.classList.contains('attach-img'))return;const n=+(im.dataset.retry||0);if(n>=3)return;im.dataset.retry=n+1;im.classList.add('img-retry');setTimeout(()=>{try{const u=new URL(im.src,location.href);u.searchParams.set('r',Date.now());im.src=u.href}catch{}},700*(n+1))},true);
msgList.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-edit]');if(b){const m=b.closest('.message');if(m)m.dataset.dirty='1'}},true);

const cache=new Map(),_RM=renderMessage;
renderMessage=function(m,compact){
  let sig=null;
  try{
    const u=users.find(x=>x.id===m.userId),f=m.fileId&&files.find(x=>x.id===m.fileId),q=m.replyTo&&messages.find(x=>x.id===m.replyTo);
    let n=0;for(const x of messages)if(x.parentId===m.id)n++;
    sig=JSON.stringify([m,!!compact,u&&[u.displayName,u.color,u.avatar],f&&[f.id,f.mime,f.name,f.size],n,!!currentThread,canMod(m.roomId),me&&[me.id,me.username],q&&q.text,users.length]);
  }catch{}
  const c=cache.get(m.id);
  if(sig&&c&&c.sig===sig&&!c.el.dataset.dirty)return c.el;
  const el=_RM(m,compact);if(sig)cache.set(m.id,{sig,el});return el;
};
const _R=renderMessages;
renderMessages=function(s){
  const near=stick,top=msgList.scrollTop;let anchor=null;
  if(!s&&!near){const lr=msgList.getBoundingClientRect().top;for(const el of msgList.querySelectorAll('.message[data-id]')){const r=el.getBoundingClientRect();if(r.bottom>lr){anchor={id:el.dataset.id,off:r.top-lr};break}}}
  _R(s);
  if(s||near){stick=true;msgList.scrollTop=msgList.scrollHeight}
  else if(anchor){const el=[...msgList.querySelectorAll('.message[data-id]')].find(x=>x.dataset.id===anchor.id);if(el){const lr=msgList.getBoundingClientRect().top;msgList.scrollTop+=el.getBoundingClientRect().top-lr-anchor.off}else msgList.scrollTop=top}
  else msgList.scrollTop=top;
  if(cache.size>1500){const ids=new Set(messages.map(x=>x.id));for(const k of cache.keys())if(!ids.has(k))cache.delete(k)}
};

/* ---------- Sidebar-Hintergrund zum Schließen ---------- */
const scrim=document.createElement('div');scrim.id='scrim';document.body.append(scrim);
const syncScrim=()=>scrim.classList.toggle('show',(innerWidth<=1100&&$('#detail-sidebar').classList.contains('open'))||(innerWidth<=760&&$('#channel-sidebar').classList.contains('open')));
const mo=new MutationObserver(syncScrim);['#detail-sidebar','#channel-sidebar'].forEach(s=>mo.observe($(s),{attributes:true,attributeFilter:['class']}));addEventListener('resize',syncScrim);
scrim.onclick=()=>{$('#detail-sidebar').classList.remove('open');$('#channel-sidebar').classList.remove('open');syncScrim()};
/* Dialog nur schließen, wenn Druck UND Loslassen auf dem Hintergrund waren (kein versehentliches Schließen beim Markieren) */
let downOnBg=false;const modal=$('#modal');
modal.addEventListener('pointerdown',e=>{downOnBg=e.target===modal},true);
modal.onclick=e=>{if(e.target===modal&&downOnBg)closeModal()};

/* ---------- Verbindungs-Wächter (iPad schläft, WLAN wackelt) ---------- */
let lastRx=Date.now();
function reconnectNow(){const old=ws;try{old&&old.close()}catch{}connect()}
function revive(){if(!me)return;if(!ws||ws.readyState>1){connect();return}if(ws.readyState===1){const t=Date.now();try{ws.send('{"type":"ping"}')}catch{}setTimeout(()=>{if(lastRx<t&&ws&&ws.readyState===1)reconnectNow()},3500)}}
setInterval(()=>{if(!me)return;if(!ws||ws.readyState>1){connect();return}if(ws.readyState===1){if(Date.now()-lastRx>45000){reconnectNow();return}try{ws.send('{"type":"ping"}')}catch{}}},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)revive()});
addEventListener('pageshow',revive);addEventListener('online',revive);

/* ---------- Aufgaben-Board: Aktionen statt Komplett-Überschreiben ---------- */
const bop=o=>emit({type:'boardOp',roomId:activeRoom,...o});
renderBoard=function(){
  if(!boardOpen)return;const B=$('#modal-body'),cols=boards[activeRoom];
  if(!cols){B.innerHTML='<p class="muted">Board wird geladen …</p>';return}
  const drafts={};B.querySelectorAll('[data-add]').forEach(f=>{const v=f.querySelector('input').value;if(v)drafts[f.dataset.add]=v});
  const tdraft={};const ae=document.activeElement;if(ae&&ae.classList&&ae.classList.contains('ktitle')&&B.contains(ae))tdraft[ae.dataset.ct]=ae.value;
  const fa=ae&&ae.closest&&ae.closest('[data-add]');const focusAdd=fa&&B.contains(fa)?fa.dataset.add:null,focusT=tdraft[ae&&ae.dataset&&ae.dataset.ct]!==undefined?ae.dataset.ct:null;
  const sx=(B.querySelector('.kanban')||{}).scrollLeft||0;
  B.innerHTML=`<div class="kanban">${cols.map((c,ci)=>`<div class="kcol"><div class="khead"><input class="ktitle" data-ct="${esc(c.id)}" value="${esc(tdraft[c.id]!==undefined?tdraft[c.id]:c.title)}" maxlength="30"><button type="button" class="mini-btn" data-cdel="${esc(c.id)}" title="Spalte löschen">${I('x',12)}</button></div>${c.cards.map(k=>`<div class="kcard"><div>${esc(k.text)}</div><small class="muted">${esc(k.by||'')}</small><div class="kact">${ci>0?`<button type="button" class="mini-btn" data-mv="${esc(k.id)}" data-to="${esc(cols[ci-1].id)}">${I('left',14)}</button>`:''}${ci<cols.length-1?`<button type="button" class="mini-btn" data-mv="${esc(k.id)}" data-to="${esc(cols[ci+1].id)}">${I('right',14)}</button>`:''}<button type="button" class="mini-btn" data-kdel="${esc(k.id)}">${I('trash',12)}</button></div></div>`).join('')}<form class="kadd" data-add="${esc(c.id)}"><input placeholder="Karte hinzufügen …" maxlength="200" required><button class="mini-btn">+</button></form></div>`).join('')}${cols.length<6?`<button type="button" class="kcol kaddcol" id="kcol-add">${I('plus',16)} Spalte</button>`:''}</div>`;
  B.querySelectorAll('[data-add]').forEach(f=>{if(drafts[f.dataset.add])f.querySelector('input').value=drafts[f.dataset.add]});
  const kb=B.querySelector('.kanban');if(kb)kb.scrollLeft=sx;
  if(focusAdd){const i=B.querySelector(`[data-add="${CSS.escape(focusAdd)}"] input`);i&&i.focus()}else if(focusT){const i=B.querySelector(`[data-ct="${CSS.escape(focusT)}"]`);i&&i.focus()}
};
openBoard=function(){
  boardOpen=true;openModal('Aufgaben-Board',' ');$('.modal-card').classList.add('wide');const b=$('#modal-body');
  if(!boards[activeRoom])bop({op:'init'});
  b.onclick=e=>{const t=e.target.closest('button');if(!t)return;
    if(t.dataset.mv)bop({op:'moveCard',card:t.dataset.mv,to:t.dataset.to});
    else if(t.dataset.kdel)bop({op:'delCard',card:t.dataset.kdel});
    else if(t.dataset.cdel){if((boards[activeRoom]||[]).length<2)return;bop({op:'delCol',col:t.dataset.cdel})}
    else if(t.id==='kcol-add')bop({op:'addCol',title:'Neu'})};
  b.onsubmit=e=>{e.preventDefault();const f=e.target.closest('[data-add]');if(!f)return;const i=f.querySelector('input'),v=i.value.trim();if(!v)return;if(bop({op:'addCard',col:f.dataset.add,text:v}))i.value=''};
  b.onchange=e=>{if(e.target.dataset.ct===undefined)return;bop({op:'renameCol',col:e.target.dataset.ct,title:e.target.value.slice(0,30)})};
  renderBoard();
};

/* ---------- Gemeinsame Notizen: Versionen + Zusammenführen ---------- */
const notesRev={},notesBase={};let notesPending=false,notesTimer=null,notesRoom=null;
function mergeLines(base,mine,theirs){const B=new Set(base.split('\n')),M=new Set(mine.split('\n')),T=new Set(theirs.split('\n'));const out=theirs.split('\n').filter(l=>!(B.has(l)&&!M.has(l)&&l.trim()!==''));mine.split('\n').forEach(l=>{if(l.trim()!==''&&!B.has(l)&&!T.has(l))out.push(l)});return out.join('\n')}
function sendNotes(r,text){if(!ws||ws.readyState!==1)return false;ws.send(JSON.stringify({type:'notes',roomId:r,text,base:notesRev[r]||0,cid:CID}));return true}
function setBox(box,v){if(box.value===v)return;const p=Math.min(box.selectionStart||0,v.length);box.value=v;try{box.setSelectionRange(p,p)}catch{}}
function openNotes(){
  const r=activeRoom;notesRoom=r;
  showDetail('Notizen (gemeinsam)','<textarea id="notes-box" class="notes-box" maxlength="4000" placeholder="Gemeinsame Notizen und To-dos für diesen Kanal …"></textarea><small class="muted" id="notes-state">Wird für alle in diesem Kanal live synchronisiert.</small>');
  const box=$('#notes-box'),st=$('#notes-state');box.value=(notes[r]&&notes[r].text)||'';
  box.oninput=()=>{clearTimeout(notesTimer);notesPending=true;st.textContent='Speichert …';notesTimer=setTimeout(()=>{if(sendNotes(r,box.value)){notesPending=false}else{st.textContent='Keine Verbindung – wird gesendet, sobald du wieder online bist.';notesTimer=setTimeout(()=>box.oninput(),4000)}},500)};
}
$('#notes-open').onclick=openNotes;

/* ---------- Ereignisse ---------- */
const _H=handleEvent;
handleEvent=function(d){
  lastRx=Date.now();
  let pre=null;
  if(d.type==='notes'){const box=notesRoom===d.roomId&&document.getElementById('notes-box');pre={box,mine:box?box.value:'',prevBase:notesBase[d.roomId]||''}}
  _H(d);
  if(d.type==='init'){for(const [k,v] of Object.entries(d.notes||{})){notesRev[k]=v.rev||0;notesBase[k]=v.text||''}syncPush()}
  if(d.type==='notes'){
    const r=d.roomId;notesRev[r]=d.rev||0;notesBase[r]=d.text;const {box,mine,prevBase}=pre;
    if(box&&document.body.contains(box)){
      const st=$('#notes-state');
      if(d.conflict){const m=mergeLines(prevBase,mine,d.text);setBox(box,m);if(m!==d.text)sendNotes(r,m)}
      else if(d.cid===CID){setBox(box,mine);if(!notesPending&&st)st.textContent='Gespeichert'}
      else if(notesPending)setBox(box,mergeLines(prevBase,mine,d.text));
      else setBox(box,d.text);
    }
  }
  if(d.type==='prefs'){prefs=d.prefs||{};renderRooms();updPrefIcon()}
  if(d.type==='reads'){reads=d.reads||{};renderRooms()}
  if(d.type==='events'&&!modal.classList.contains('hidden')&&$('#modal-title').textContent==='Kalender'){
    const f=$('#modal-body form'),t=f.elements.title.value,a=f.elements.at.value,fo=document.activeElement&&document.activeElement.name;
    openCal();const g=$('#modal-body form');g.elements.title.value=t;g.elements.at.value=a;if(fo&&g.elements[fo])g.elements[fo].focus();
  }
  if(d.type==='message'&&d.message.userId!==me.id&&d.message.roomId!==activeRoom&&!document.hidden&&shouldPing(d.message))toast(userName(d.message.userId)+' · '+roomLabel(d.message.roomId)+': '+(d.message.text||'Datei').slice(0,60));
};
const _SR=selectRoom;
selectRoom=function(id){_SR(id);if($('#detail-title').textContent==='Notizen (gemeinsam)'&&$('#detail-sidebar').classList.contains('open'))openNotes()};
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.type==='open-room'&&rooms.some(r=>r.id===e.data.roomId))selectRoom(e.data.roomId)});

/* Lokale KI: Aktionen bleiben bis zur ausdrücklichen Freigabe nur ein Entwurf. */
const _aiEvents=handleEvent;handleEvent=function(d){_aiEvents(d);
 if((d.type==='init'&&d.ai)||d.type==='aiStatus'){const st=d.ai,el=$('#ai-state');if(el&&st)el.textContent='KI: '+({disabled:'deaktiviert',ready:'bereit',busy:'beschäftigt',unavailable:'nicht erreichbar'}[st.state]||'nicht erreichbar')}
 if(d.type==='aiProposal'&&d.proposal?.userId===me?.id){const p=d.proposal;openModal('KI-Aktion bestätigen',`<form><p>${esc(p.description)}</p><p class="tiny muted">Die Änderung wird erst nach „Ausführen“ vorgenommen und läuft um ${new Date(p.expires).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})} ab.</p><div class="modal-actions"><button type="button" class="secondary" id="ai-cancel">Abbrechen</button><button class="primary">Ausführen</button></div></form>`,async()=>{emit({type:'aiConfirm',id:p.id});toast('KI-Aktion wird ausgeführt.');});$('#ai-cancel').onclick=()=>{emit({type:'aiCancel',id:p.id});closeModal();toast('KI-Aktion abgebrochen.')};}
 if(d.type==='aiActionDone'){toast('KI-Aktion ausgeführt.');if(d.result?.node?.id)location.hash='office='+encodeURIComponent(d.result.node.id)}
};

/* ---------- Badge (Zähler am App-Symbol) ---------- */
const _RR=renderRooms;
renderRooms=function(){_RR();try{const tot=rooms.reduce((n,r)=>n+(r.id===activeRoom?0:unreadCount(r.id)),0);if(navigator.setAppBadge)tot?navigator.setAppBadge(tot):navigator.clearAppBadge()}catch{}};

/* ---------- Mitteilungen einrichten ---------- */
const IOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const bell=on=>$('#notify-toggle').classList.toggle('on',!!on);
async function pushState(){
  const s={ios:IOS,standalone:standalone(),secure:window.isSecureContext,sw:'serviceWorker' in navigator,push:'PushManager' in window&&'Notification' in window,perm:'Notification' in window?Notification.permission:'unsupported',sub:null,cfg:null};
  if(s.sw&&s.push&&s.secure){try{const reg=await navigator.serviceWorker.getRegistration();s.sub=reg?await reg.pushManager.getSubscription():null}catch{}}
  try{s.cfg=await api('/api/push/config')}catch{}
  return s;
}
async function syncPush(){
  try{if(window.isSecureContext&&'serviceWorker' in navigator){await navigator.serviceWorker.register('/sw.js')}
    const s=await pushState();pushEnabled=!!s.sub;bell(s.sub);
    if(s.sub&&s.perm==='granted')await api('/api/push/subscribe',{method:'POST',body:JSON.stringify(s.sub)});
  }catch{}
}
async function enablePush(){
  try{
    const perm=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(perm!=='granted'){toast('Mitteilungen wurden nicht erlaubt.');return}
    const reg=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
    const cfg=await api('/api/push/config');if(!cfg.configured)throw Error('Der Server hat keine Push-Schlüssel.');
    const opts={userVisibleOnly:true,applicationServerKey:base64ToBytes(cfg.publicKey)};
    let sub=await reg.pushManager.getSubscription();
    if(!sub){try{sub=await reg.pushManager.subscribe(opts)}catch(e){const old=await reg.pushManager.getSubscription();if(old)await old.unsubscribe();sub=await reg.pushManager.subscribe(opts)}}
    await api('/api/push/subscribe',{method:'POST',body:JSON.stringify(sub)});
    pushEnabled=true;bell(true);toast('Mitteilungen aktiviert.');
  }catch(e){toast('Aktivieren fehlgeschlagen: '+e.message)}
}
async function disablePush(){
  try{const reg=await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager.getSubscription();if(sub){await api('/api/push/unsubscribe',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint})});await sub.unsubscribe()}pushEnabled=false;bell(false);toast('Mitteilungen ausgeschaltet.')}catch(e){toast(e.message)}
}
async function testPush(){
  try{const r=await api('/api/push/test',{method:'POST',body:'{}'});toast(r.ok?'Test gesendet – gleich sollte eine Mitteilung erscheinen.':'Senden fehlgeschlagen'+(r.error?' (Code '+r.error+')':'')+'. Hat das Handy Internet (mobile Daten)?')}catch(e){toast(e.message)}
}
async function paintNotify(){
  const st=await pushState(),B=$('#modal-body');if(!B||modal.classList.contains('hidden')||$('#modal-title').textContent!=='Benachrichtigungen')return;
  const row=(ok,t,sm)=>`<div class="chk ${ok===true?'ok':ok===false?'bad':''}"><span class="dot">${ok===true?I('check',12):ok===false?'!':'•'}</span><div>${t}${sm?`<small>${sm}</small>`:''}</div></div>`;
  const canHttps=st.cfg&&st.cfg.httpsAvailable;
  let h=row(st.secure,'Sichere Verbindung (HTTPS)',st.secure?'Aktiv.':(canHttps?`Mitteilungen brauchen HTTPS. <a href="https://${esc(location.host)}/">Sichere Adresse öffnen</a> · <a href="/zertifikat">Einrichtung auf dem iPad</a>`:'Dieser Server bietet kein HTTPS an.'));
  if(st.ios)h+=row(st.standalone,'Als App auf dem Home-Bildschirm',st.standalone?'Du nutzt die installierte App.':'Safari: Teilen-Symbol → „Zum Home-Bildschirm“, danach die App von dort öffnen. Nur dann erlaubt iPadOS Mitteilungen.');
  h+=row(st.perm==='granted'?true:st.perm==='denied'?false:null,'Mitteilungen erlaubt',st.perm==='denied'?'Blockiert: iPad-Einstellungen → Mitteilungen → Offline Chat → erlauben.':st.perm==='unsupported'?'In diesem Browser nicht verfügbar (iPad: nur in der installierten App).':'');
  h+=row(st.sub?true:null,'Dieses Gerät ist angemeldet',st.sub?'Du bekommst Mitteilungen auch bei geschlossener App.':'');
  const can=st.secure&&st.push&&(!st.ios||st.standalone)&&st.cfg&&st.cfg.configured&&st.perm!=='denied';
  h+='<div class="modal-actions">'+(st.sub?'<button type="button" class="secondary" id="nf-off">Ausschalten</button><button type="button" class="primary" id="nf-test">Test senden</button>':`<button type="button" class="primary" id="nf-on" ${can?'':'disabled style="opacity:.45"'}>Mitteilungen aktivieren</button>`)+'</div>';
  h+='<p class="tiny muted">Das Handy mit dem Server braucht Internet (mobile Daten), damit Apple die Mitteilung zustellen kann. Ohne Push zeigt der Chat Hinweise (Ton, Zähler) nur, solange er geöffnet ist.</p>';
  B.innerHTML=h;
  const on=B.querySelector('#nf-on'),off=B.querySelector('#nf-off'),te=B.querySelector('#nf-test');
  if(on&&can)on.onclick=async()=>{await enablePush();paintNotify()};
  if(off)off.onclick=async()=>{await disablePush();paintNotify()};
  if(te)te.onclick=testPush;
}
function openNotify(){openModal('Benachrichtigungen','<p class="muted">Prüfe Gerät …</p>');paintNotify()}
$('#notify-toggle').onclick=openNotify;

/* ---------- QR-Code (Login-Seite + Einstellungen) ---------- */
async function qrCandidates(){
  let info={port:location.port,https:false,ips:[]};try{info=await (await fetch('/api/addresses',{cache:'no-store'})).json()}catch{}
  const loop=/^(localhost|127\.|\[?::1\]?$)/.test(location.hostname),hosts=loop&&info.ips.length?info.ips:[location.hostname],port=String(location.port||info.port||''),cur=location.protocol.slice(0,-1),protos=[cur];
  const other=cur==='https'?'http':'https';if(other==='http'||info.https)protos.push(other);
  const urls=[];for(const h of hosts)for(const p of protos)urls.push(`${p}://${h}${port&&!((p==='http'&&port==='80')||(p==='https'&&port==='443'))?':'+port:''}/`);
  return {urls,https:info.https};
}
async function paintQr(box){
  const {urls,https}=await qrCandidates();let i=0;
  const draw=()=>{box.innerHTML=QR.svg(urls[i],236)+`<code class="qr-url">${esc(urls[i])}</code><p class="tiny muted">Mit der Kamera-App scannen, um den Chat auf einem anderen Gerät zu öffnen.${https?' „https“ ist für Mitteilungen auf dem iPad nötig und klappt erst nach der <a href="/zertifikat">Zertifikat-Einrichtung</a>.':''}</p>`+(urls.length>1?`<div class="chips">${urls.map((u,k)=>`<button type="button" class="chip ${k===i?'on':''}" data-k="${k}">${esc(u.replace(/^https?:\/\//,'').replace(/\/$/,''))} · ${u.startsWith('https')?'https':'http'}</button>`).join('')}</div>`:'');box.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{i=+b.dataset.k;draw()})};
  draw();
}
$('#qr-toggle').onclick=async()=>{const b=$('#qr-box'),t=$('#qr-toggle');if(!b.classList.contains('hidden')){b.classList.add('hidden');t.textContent='QR-Code für andere Geräte anzeigen';return}b.classList.remove('hidden');b.innerHTML='<p class="muted">Erzeuge QR-Code …</p>';t.textContent='QR-Code ausblenden';try{await paintQr(b)}catch(e){b.textContent='QR-Code nicht möglich: '+e.message}};
const _PB=$('#prefs-btn').onclick;
$('#prefs-btn').onclick=function(){_PB.call(this);const B=$('#modal-body');B.insertAdjacentHTML('beforeend','<h3 class="mini-h">Benachrichtigungen</h3><button type="button" class="secondary full" id="open-notify">Mitteilungen einrichten …</button><h3 class="mini-h">Weitere Geräte verbinden</h3><div id="qr-box2" class="qr-box"></div>');$('#open-notify').onclick=openNotify;paintQr($('#qr-box2')).catch(()=>{})};
})();

/* ---------- Spiele in der Serverleiste (v6.2) ----------
   Spiele liegen unter /games/<name>/ und stehen in /games/games.json. Ein Klick auf ihr Symbol in der
   Serverleiste öffnet das Spiel im Hauptbereich; ein Klick auf einen Server oder auf ✕ bringt den Chat zurück. */
(()=>{
  const app=$('#app'),frame=$('#game-frame'),loading=$('#game-loading'),rail=$('#rail-games'),stage=document.querySelector('.game-stage');
  let list=[],cur=null;
  const fsReq=stage.requestFullscreen||stage.webkitRequestFullscreen;
  if(!fsReq)$('#game-full').style.display='none';
  const sc=g=>g.color||'#5865f2';
  const isImg=v=>/\.(svg|png|webp)$/i.test(v||'');
  function setIcon(el,g){el.textContent='';if(isImg(g.icon)){const i=document.createElement('img');i.src=g.icon;i.alt='';i.className='game-ico-img';i.draggable=false;el.append(i)}else el.textContent=g.icon||(g.short||g.name.slice(0,2)).toUpperCase()}
  function paintRail(){
    rail.innerHTML='';
    list.forEach(g=>{
      const b=document.createElement('button');b.type='button';
      b.className='rail-btn game-btn'+(cur&&cur.id===g.id?' selected':'');
      b.style.setProperty('--sc',sc(g));b.title=g.name+(g.desc?' – '+g.desc:'');b.setAttribute('aria-label','Spiel: '+g.name);
      setIcon(b,g);
      b.onclick=()=>{if(!cur||cur.id!==g.id)openGame(g)};
      rail.append(b);
    });
    $('#games-divider').classList.toggle('hidden',!list.length);
  }
  // Grafikspeicher des alten Spiels ausdrücklich freigeben (iPad-Safari behält WebGL-Kontexte sonst lange und das nächste Spiel bleibt schwarz)
  function releaseGl(){try{const d=frame.contentDocument;if(!d)return;d.querySelectorAll('canvas').forEach(c=>{for(const t of ['webgl2','webgl']){try{const gl=c.getContext(t);if(gl){const e=gl.getExtension('WEBGL_lose_context');if(e)e.loseContext();break}}catch{}}})}catch{}}
  function load(url){loading.classList.remove('done');releaseGl();frame.src='about:blank';setTimeout(()=>{if(cur)frame.src=url},400)}
  function lanServiceUrl(g){
    const cfg=g&&g.lanService;if(!cfg)return null;
    const protocol=cfg.protocol==='https'?'https':'http';
    const raw=String(location.hostname||'localhost');
    const host=raw.includes(':')&&!raw.startsWith('[')?`[${raw}]`:raw;
    const port=Number(cfg.port);
    if(!Number.isInteger(port)||port<1||port>65535)return null;
    return `${protocol}://${host}:${port}/`;
  }
  function openLanService(g){
    const url=lanServiceUrl(g);if(!url)return false;
    // OpenFrontIO has its own WebSocket topology. A top-level tab avoids
    // iframe/WebGL and mixed-content restrictions, especially on iPad Safari.
    const tab=window.open(url,'_blank','noopener');
    if(!tab)location.assign(url);
    return true;
  }
  function openGame(g){
    if(g&&g.lanService)return openLanService(g);
    try{if(app.classList.contains('office-open')&&window.closeOffice)window.closeOffice()}catch{}
    cur=g;app.classList.add('game-open');
    $('#channel-sidebar').classList.remove('open');
    $('#game-title').textContent=g.name;$('#game-sub').textContent=g.desc||'Läuft lokal auf diesem Server';
    const ic=$('#game-icon');setIcon(ic,g);ic.style.setProperty('--sc',sc(g));
    paintRail();load(g.url);
  }
  function closeGame(){
    if(!cur)return;
    cur=null;app.classList.remove('game-open');
    try{if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen()}catch{}
    releaseGl();frame.src='about:blank';paintRail();
  }
  frame.addEventListener('load',()=>{
    if(!cur||frame.src==='about:blank'||frame.getAttribute('src')==='about:blank')return;
    if(cur.id==='hofkoenig'){clearTimeout(window.__ocLoadT);window.__ocLoadT=setTimeout(()=>loading.classList.add('done'),25000)}else loading.classList.add('done');
    try{frame.focus();frame.contentWindow.focus()}catch{}
  });
  window.addEventListener('message',e=>{if(e.data&&e.data.ocGameReady&&cur&&cur.id===e.data.ocGameReady)loading.classList.add('done')});
  $('#game-close').onclick=closeGame;
  $('#game-reload').onclick=()=>{if(cur)load(cur.url)};
  $('#game-full').onclick=()=>{try{fsReq.call(stage)}catch{toast('Vollbild wird hier nicht unterstützt.')}};
  // Chat-Navigation (Server, Kanal, Direktnachricht, Suche …) schließt das Spiel – aber nicht bei automatischen Aufrufen (z. B. Neuverbindung)
  const _selRoom=selectRoom;
  selectRoom=function(){
    if(cur&&(navigator.userActivation?navigator.userActivation.isActive:true))closeGame();
    return _selRoom.apply(this,arguments);
  };
  $('#logout').addEventListener('click',closeGame);
  $('#home-room').addEventListener('click',closeGame);
  new MutationObserver(()=>{if(app.classList.contains('hidden'))closeGame()}).observe(app,{attributes:true,attributeFilter:['class']});
  const getJson=u=>fetch(u,{cache:'no-cache'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
  window.OCAPPS=Promise.all([getJson('/games/games.json'),getJson('/apps/apps.json')]).then(ls=>{
    list=ls.flatMap((l,i)=>(Array.isArray(l)?l:[]).map(g=>({kind:i?'office':'game',...g}))).filter(g=>g&&g.id&&g.url&&g.name);paintRail();return list});
  // App von außen öffnen (Deep-Link #app=<id>&…, Einladungen, Office-Verknüpfungen)
  window.OCOpenApp=function(id,query){const g=list.find(x=>x.id===id);if(!g)return false;if(g.lanService)return openGame(g);const sep=g.url.includes('?')?'&':'?';openGame(query?{...g,url:g.url+sep+query}:g);return true};
  window.OCCloseApp=closeGame;
  function hashOpen(){const h=location.hash.replace(/^#/,'');if(!/(^|&)app=/.test(h))return;const p=new URLSearchParams(h);const id=p.get('app');p.delete('app');
    let n=0;const t=setInterval(()=>{if(++n>80){clearInterval(t);return}if(app.classList.contains('hidden')||!list.length)return;clearInterval(t);if(window.OCOpenApp(id,p.toString()))history.replaceState(null,'',location.pathname+location.search)},250)}
  window.addEventListener('hashchange',hashOpen);hashOpen();
})();
