'use strict';
const V='oc-v30',SHELL=['/style.css','/community.css','/community.js','/community-admin.js','/app.js','/moderation-ui.js','/extras.js','/security.js','/onboarding.js','/occaps.js','/viewer.js','/outbox.js','/shell.js','/taskboard.js','/calendar.js','/taskboard-ops.js','/taskboard.css','/shell.css','/viewer.css','/gameshub.js','/voice.js','/office-ui.js','/office-ui.css','/animoji.js','/compose-assist.js','/animoji.css','/emoji/v1/map.json','/qr.js','/icon.svg','/icon-192.png','/manifest.webmanifest'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',event=>{
  const r=event.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/games/')||u.pathname.startsWith('/office/')||u.pathname.startsWith('/api/')||u.pathname==='/ca.crt'||u.pathname==='/zertifikat'||r.headers.has('range'))return;
  event.respondWith(fetch(r).then(res=>{if(res.ok&&res.type==='basic'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(x=>x||caches.match('/')||new Response('Offline',{status:503}))));
});
// Jede Push-Nachricht MUSS eine sichtbare Mitteilung zeigen (iOS entzieht sonst die Erlaubnis).
self.addEventListener('push',event=>{
  let data={title:'Offline Chat',body:'Neue Nachricht',url:'/',roomId:'general'};
  try{data={...data,...event.data.json()}}catch{try{data.body=event.data.text()}catch{}}
  event.waitUntil(self.registration.showNotification(data.title,{body:data.body,tag:'oc-'+data.roomId,renotify:true,data:{url:data.url||'/',roomId:data.roomId},icon:'/icon-192.png',badge:'/icon-192.png'}));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const d=event.notification.data||{},url=d.url||'/';
  event.waitUntil((async()=>{
    const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const c of list){try{c.postMessage({type:'open-room',roomId:d.roomId});if('focus' in c)return await c.focus()}catch{}}
    if(self.clients.openWindow)return self.clients.openWindow(url);
  })());
});
