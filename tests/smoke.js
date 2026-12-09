// Ende-zu-Ende-Test gegen einen laufenden Server mit frischen Daten:
//   DATA_DIR=/tmp/oc-test NO_TLS=1 PORT=3999 node index.js &   danach:  node tests/smoke.js
const WebSocket=require('ws');
const B='http://127.0.0.1:3999';let fails=0;
const ok=(c,m)=>{if(!c){fails++;console.log('FAIL',m)}else console.log('ok  ',m)};
async function call(cookie,path,body,method){const r=await fetch(B+path,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json',Cookie:cookie||''},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));return{s:r.status,d,c:(r.headers.get('set-cookie')||'').split(';')[0]}}
async function reg(n){const r=await call('','/api/register',{username:n,password:'passwort12345',displayName:n});return r.c}
function sock(cookie){return new Promise(res=>{const ws=new WebSocket('ws://127.0.0.1:3999',{headers:{Cookie:cookie}});ws.log=[];ws.on('message',m=>{const d=JSON.parse(m);ws.log.push(d);if(d.type==='init')ws.init=d;});ws.on('open',()=>setTimeout(()=>res(ws),300))})}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const last=(ws,t)=>[...ws.log].reverse().find(x=>x.type===t);
(async()=>{
 const A=await reg('alice'),Bo=await reg('bob'),C=await reg('carol');
 const wa=await sock(A),wb=await sock(Bo),wc=await sock(C);
 const sv=wa.init.servers[0];ok(sv.id==='main'&&sv.community&&sv.community.level===0,'servers enthalten community-Info');
 ok(wa.init.rooms[0].type==='text'&&wa.init.forumPosts.length===0,'init: Typ und Forum-Felder');
 const mk=async(name,type,x={})=>(await call(A,'/api/rooms',{serverId:'main',name,type,...x})).d.room;
 const forum=await mk('ideen','forum',{forum:{requireTag:true,guidelines:'nett'}}),media=await mk('bilder','media'),news=await mk('news','announcement'),voice=await mk('lounge','voice',{userLimit:2}),stage=await mk('buehne','stage');
 ok(forum&&forum.type==='forum'&&media&&news&&voice.userLimit===2&&stage,'alle Kanaltypen erstellt');
 ok((await call(Bo,'/api/rooms',{serverId:'main',name:'xx',type:'forum'})).s===403,'Nicht-Admin darf keine Kanäle erstellen');
 await wait(300);
 // Tags + Beitrag
 let r=await call(A,'/api/forum/tags',{roomId:forum.id,tags:[{name:'Frage',color:'#ff0000'},{name:'Idee'}]});const tags=r.d.tags;ok(r.s===200&&tags.length===2,'Forum-Tags gesetzt');
 r=await call(Bo,'/api/forum/post',{roomId:forum.id,title:'Neue Idee',text:'Wie wäre es...',tagIds:[]});ok(r.s===400,'Pflicht-Tag erzwungen');
 r=await call(Bo,'/api/forum/post',{roomId:forum.id,title:'Neue Idee',text:'Wie wäre es...',tagIds:[tags[1].id]});const post=r.d.post;ok(r.s===200&&post.title==='Neue Idee','Forenbeitrag erstellt');
 await wait(200);ok(last(wa,'forumPost')&&last(wa,'forumPost').post.id===post.id,'Alice bekommt forumPost-Event');
 // Direkte Textnachricht ins Forum verboten
 wb.send(JSON.stringify({type:'message',roomId:forum.id,text:'hi'}));await wait(200);ok(/Neuer Beitrag/.test(last(wb,'notice')?.text||''),'Top-Level-Text im Forum abgelehnt');
 // Antwort
 wa.send(JSON.stringify({type:'message',roomId:forum.id,text:'Gute Idee!',parentId:post.messageId}));await wait(300);
 ok(last(wb,'forumReply')&&last(wb,'forumReply').title==='Neue Idee','Abonnent Bob bekommt forumReply');
 ok(last(wb,'forumPost').post.replyCount===1,'replyCount=1');
 // Sperren
 r=await call(Bo,'/api/forum/update',{postId:post.id,action:'lock'});ok(r.s===403,'Nicht-Mod kann nicht sperren');
 r=await call(A,'/api/forum/update',{postId:post.id,action:'lock'});ok(r.s===200,'Admin sperrt');
 wc.send(JSON.stringify({type:'message',roomId:forum.id,text:'noch eine',parentId:post.messageId}));await wait(200);ok(/gesperrt/.test(last(wc,'notice')?.text||''),'Antwort in gesperrtem Beitrag abgelehnt');
 // Ankündigung & Medien
 wb.send(JSON.stringify({type:'message',roomId:news.id,text:'ich auch'}));await wait(200);ok(/Moderation/.test(last(wb,'notice')?.text||''),'Ankündigungskanal nur für Moderation');
 wb.send(JSON.stringify({type:'message',roomId:media.id,text:'text'}));await wait(200);ok(/Dateien/.test(last(wb,'notice')?.text||''),'Medienkanal: Text abgelehnt');
 let up=await fetch(B+'/api/upload?room='+media.id+'&name=a.png',{method:'POST',headers:{Cookie:Bo,'Content-Type':'application/octet-stream'},body:Buffer.from('PNGDATA')});ok(up.status===200,'Upload in Medienkanal erlaubt');
 up=await fetch(B+'/api/upload?room='+forum.id+'&name=a.png',{method:'POST',headers:{Cookie:Bo,'Content-Type':'application/octet-stream'},body:Buffer.from('x')});ok(up.status===403,'Upload ins Forum ohne Beitrag abgelehnt');
 // Folgen + Veröffentlichen
 const gen=wa.init.rooms.find(x=>x.name.toLowerCase()==='allgemein'||x.serverId==='main'&&x.type==='text');
 r=await call(A,'/api/channels/follow',{roomId:news.id,targetRoomId:gen.id});ok(r.s===200,'Kanal folgt Ankündigungen');
 wa.send(JSON.stringify({type:'message',roomId:news.id,text:'Wichtige Neuigkeit'}));await wait(300);
 const nm=wa.log.filter(x=>x.type==='message'&&x.message.roomId===news.id).pop().message;
 r=await call(A,'/api/channels/publish',{messageId:nm.id});ok(r.s===200&&r.d.sent===1,'Ankündigung veröffentlicht');await wait(200);
 ok(wb.log.some(x=>x.type==='message'&&x.message.crosspost&&x.message.roomId===gen.id),'Crosspost bei Bob angekommen');
 // Reihenfolge + Kategorie
 r=await call(A,'/api/channels/move',{roomId:media.id,dir:'up'});ok(r.s===200,'Kanal verschoben');
 r=await call(A,'/api/channels/category',{serverId:'main',action:'rename',category:'SPRACHKANÄLE',to:'Treffpunkte'});ok(r.s===200,'Kategorie umbenannt');
 // Community
 r=await call(Bo,'/api/community/update',{serverId:'main',enabled:true});ok(r.s===403,'Community ändern braucht MANAGE_SERVER');
 r=await call(A,'/api/community/update',{serverId:'main',enabled:true,description:'Unser Server zum Lernen',tags:'schule,spiele',rules:['Sei nett','Kein Spam'],welcome:{title:'Hallo',text:'Schön dass du da bist',channels:[{roomId:gen.id,text:'Hier quatschen'}]},settings:{requireRules:true,systemChannelId:gen.id}});ok(r.s===200,'Community aktiviert');
 await wait(300);const s2=last(wb,'servers').servers[0];ok(s2.community.pending.rules===true,'Bob muss Regeln akzeptieren');
 wb.send(JSON.stringify({type:'message',roomId:gen.id,text:'darf ich?'}));await wait(200);ok(/regeln/i.test(last(wb,'notice')?.text||''),'Schreiben vor Regelakzeptanz gesperrt');
 r=await call(Bo,'/api/community/onboard',{serverId:'main'});ok(r.s===400,'Onboarding ohne Akzeptieren abgelehnt');
 r=await call(Bo,'/api/community/onboard',{serverId:'main',accept:true});ok(r.s===200,'Regeln akzeptiert');
 wb.send(JSON.stringify({type:'message',roomId:gen.id,text:'jetzt ja'}));await wait(200);ok(wb.log.some(x=>x.type==='message'&&x.message.text==='jetzt ja'),'Schreiben nach Akzeptanz möglich');
 // Rolle + Onboarding-Schutz
 await call(A,'/api/servers/role',{serverId:'main',role:{name:'Mathe',color:'#00ff00',perms:[]}});await wait(200);
 const roles=last(wa,'servers').servers[0].roles;const mathe=roles.find(x=>x.name==='Mathe'),mod=roles.find(x=>x.id==='mod');
 r=await call(A,'/api/community/update',{serverId:'main',onboarding:{enabled:true,questions:[{title:'x',options:[{label:'Mod',roleIds:[mod.id]}]}]}});ok(r.s===400&&/Verwaltungsrechte/.test(r.d.error),'Onboarding: Mod-Rolle abgelehnt');
 r=await call(A,'/api/community/update',{serverId:'main',onboarding:{enabled:true,questions:[{id:'q',title:'Fächer?',multi:true,options:[{id:'m',label:'Mathe',roleIds:[mathe.id]},{id:'n',label:'Kunst',roleIds:[]}]}]}});ok(r.s===200,'Onboarding gespeichert');
 r=await call(C,'/api/community/onboard',{serverId:'main',accept:true,answers:{q:['m']}});ok(r.s===200,'Carol: Onboarding');await wait(200);
 ok(last(wc,'servers').servers[0].members[wc.init.user.id].roles.includes(mathe.id),'Carol hat Rolle Mathe');
 // Boost
 r=await call(Bo,'/api/community/boost',{serverId:'main',on:true});ok(r.s===200&&r.d.level===0,'Boost 1');
 await call(C,'/api/community/boost',{serverId:'main',on:true});r=await call(A,'/api/community/boost',{serverId:'main',on:true});ok(r.d.level===1,'Stufe 1 bei 3 Boosts? ('+r.d.level+')');
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
 r=await call(A,'/api/community/update',{serverId:'main',icon:png,banner:png});ok(r.s===200,'Icon+Banner (Stufe≥1)');
 const img=await fetch(B+'/api/community/image?server=main&kind=banner&v=1',{headers:{Cookie:Bo}});ok(img.status===200&&img.headers.get('content-type')==='image/png','Bild-Endpunkt liefert PNG');
 r=await call(A,'/api/servers/invite',{serverId:'main',code:'MEINCODE'});ok(r.s===403,'Eigener Code braucht Stufe 3');
 // Discover
 await call(A,'/api/servers/update',{serverId:'main',name:'Allgemein',public:true,color:'#5865f2'});
 r=await call(Bo,'/api/community/discover?q=lernen');ok(r.d.servers.length===1&&r.d.servers[0].community&&r.d.tags[0].tag,'Entdecken findet Server per Beschreibung');
 // Events
 const at=Date.now()+30*60000;
 wa.send(JSON.stringify({type:'event',roomId:gen.id,title:'Lernrunde',at,endAt:at+3600000,description:'Mathe',location:{type:'voice',roomId:voice.id},repeat:'weekly'}));await wait(300);
 const ev=last(wa,'events').list.find(e=>e.title==='Lernrunde');ok(ev&&ev.going.length===1&&ev.repeat==='weekly'&&ev.location.roomId===voice.id,'Event mit Ort/Serie');
 wb.send(JSON.stringify({type:'eventRsvp',id:ev.id,status:'going',reminders:[5,60]}));await wait(300);
 ok(last(wa,'events').list.find(e=>e.id===ev.id).going.length===2,'Zusage sichtbar für alle');ok(JSON.stringify(last(wb,'eventReminders').list[0].offsets)==='[5,60]','Erinnerungen gespeichert');
 wc.send(JSON.stringify({type:'eventDelete',id:ev.id}));await wait(200);ok(last(wa,'events').list.some(e=>e.id===ev.id),'Fremdes Event nicht löschbar');
 // Stage + Anruflimit
 for(const w of[wa,wb,wc])w.send(JSON.stringify({type:'call',op:'join',roomId:stage.id}));await wait(300);
 let st=last(wb,'stageState');ok(st&&st.speakers.includes(wa.init.user.id)&&!st.speakers.includes(wb.init.user.id),'Stage: Admin spricht, Bob hört zu');
 wb.send(JSON.stringify({type:'stage',roomId:stage.id,op:'hand'}));await wait(200);ok(last(wa,'stageState').hands.includes(wb.init.user.id),'Handzeichen');
 wa.send(JSON.stringify({type:'stage',roomId:stage.id,op:'invite',target:wb.init.user.id}));await wait(200);ok(last(wc,'stageState').speakers.includes(wb.init.user.id),'Bob eingeladen');
 for(const w of[wa,wb,wc])w.send(JSON.stringify({type:'call',op:'join',roomId:voice.id}));await wait(300);
 ok(wc.log.some(x=>x.type==='notice'&&/voll \(max. 2/.test(x.text)),'Sprachkanal-Limit 2 greift');
 // Austritt: Boost zurück
 r=await call(C,'/api/servers/leave',{serverId:'main'});ok(r.s===200,'Carol verlässt Server');await wait(200);
 ok(last(wa,'servers').servers[0].community.boosts===2,'Carols Boost zurückgenommen');
 // Integrität
 r=await call(A,'/api/admin/integrity');ok(r.s===200&&Object.keys(r.d.issues).filter(k=>!k.includes('soft')).length===0,'Integritätsprüfung sauber '+JSON.stringify(r.d.issues));
 // Forum-Beitrag löschen
 r=await call(Bo,'/api/forum/update',{postId:post.id,action:'delete'});ok(r.s===200,'Autor löscht Beitrag');await wait(200);ok(last(wa,'forumPostDelete')?.postIds.includes(post.id),'forumPostDelete gesendet');
 // Kanal löschen räumt auf
 r=await call(A,'/api/rooms/delete',{roomId:forum.id});ok(r.s===200,'Forum gelöscht');
 console.log(fails?`\n${fails} FEHLER`:'\nALLES OK');process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
