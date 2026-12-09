/* Persönlicher App-Rundgang: unabhängig von Community-Regeln und auf dem Konto gespeichert. */
(()=>{'use strict';
  const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slides=[
    ['Willkommen bei Offline Chat','Hier läuft alles in deinem lokalen Netzwerk. Nachrichten, Dateien und Apps bleiben auf deinem eigenen Server.'],
    ['Kanäle und Nachrichten','Wähle links einen Kanal. Mit <b>+</b> teilst du Dateien, mit <b>@Name</b> erwähnst du Personen und mit <b>/</b> öffnest du Befehle.'],
    ['Gemeinsam arbeiten','Über das Werkzeugmenü erreichst du Aufgaben, Kalender, Komuboard und Notizen. Die Apps teilen sich deine Serverrechte.'],
    ['Sicher verbunden','In „Konto und Sicherheit“ kannst du Passwort, angemeldete Geräte und deinen Datenexport verwalten. Dieser Rundgang lässt sich dort jederzeit wiederholen.']
  ];
  async function mark(){try{await fetch('/api/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tutorialCompleted:true})})}catch{}}
  function open(){let i=0;const paint=()=>{const [h,t]=slides[i];openModal('Rundgang '+(i+1)+' von '+slides.length,`<div class="tour"><h3>${h}</h3><p>${t}</p><div class="tour-dots">${slides.map((_,n)=>`<i class="${n===i?'on':''}"></i>`).join('')}</div><div class="modal-actions"><button type="button" class="secondary" id="tour-skip">Überspringen</button><button type="button" class="primary" id="tour-next">${i===slides.length-1?'Fertig':'Weiter'}</button></div></div>`);$('#tour-skip').onclick=async()=>{await mark();closeModal()};$('#tour-next').onclick=async()=>{if(++i<slides.length)paint();else{await mark();closeModal();toast('Rundgang abgeschlossen.')}}};paint()}
  let checking=false;async function check(){if(checking||!$('#app')||$('#app').classList.contains('hidden'))return;checking=true;try{const r=await fetch('/api/me');if(!r.ok)return;const d=await r.json();if(!d.user?.tutorialCompletedAt&&!document.querySelector('#modal:not(.hidden)'))open()}catch{}finally{checking=false}}
  window.OCOnboarding={open,check};
  document.addEventListener('DOMContentLoaded',()=>setTimeout(check,1300));
})();
