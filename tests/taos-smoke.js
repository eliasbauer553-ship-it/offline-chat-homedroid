// Schnittstellentest der taOS-Desktop-Anbindung gegen einen laufenden Server (frische Daten):
//   DATA_DIR=/tmp/oc-test NO_TLS=1 PORT=3999 node index.js &   danach:  node tests/taos-smoke.js
const B='http://127.0.0.1:3999';let fails=0;const ok=(c,m)=>{if(!c)fails++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{
 const r=await fetch(B+'/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'alice',password:'passwort12345',displayName:'Alice'})});let ck=(r.headers.get('set-cookie')||'').split(';')[0];
 const api=async(m,p,b)=>{const x=await fetch(B+'/taos'+p,{method:m,headers:{'Content-Type':'application/json',Cookie:ck,Origin:B},body:b?JSON.stringify(b):undefined});const t=await x.text();let j;try{j=JSON.parse(t)}catch{j=t}return{s:x.status,j}};
 // Notizen
 let n=await api('POST','/api/notes',{title:'Einkaufsplan'});ok(n.s===200&&n.j.id,'Notiz anlegen');
 let e=await api('POST',`/api/notes/${n.j.id}/entries`,{text:'Milch, Brot, Äpfel'});ok(e.j.text==='Milch, Brot, Äpfel','Eintrag anlegen');
 e=await api('PATCH',`/api/notes/${n.j.id}/entries/${e.j.id}/text`,{text:'Milch, Brot, Äpfel, Käse'});
 let h=await api('GET',`/api/notes/${n.j.id}/entries/${e.j.id}/history`);ok(h.j.length===2,'Verlauf: 2 Versionen');
 let at=await api('GET',`/api/notes/${n.j.id}/entries/${e.j.id}/at/0`);ok(at.j.text==='Milch, Brot, Äpfel','Alte Version lesbar');
 // Todo
 let t=await api('POST','/api/todo',{title:'Hausaufgaben'});let i1=await api('POST',`/api/todo/${t.j.id}/items`,{text:'Mathe S. 42',due_at:new Date(Date.now()+864e5).toISOString()});await api('POST',`/api/todo/${t.j.id}/items`,{text:'Latein Vokabeln'});
 await api('PATCH',`/api/todo/${t.j.id}/items/${i1.j.id}`,{done:true});
 let tl=await api('GET',`/api/todo/${t.j.id}`);ok(tl.j.items.length===2&&tl.j.items[0].done===true,'Todo: 2 Einträge, erster erledigt');
 ok((await api('POST',`/api/todo/${t.j.id}/items`,{text:'  '})).s===400,'Leerer Todo-Text abgelehnt');
 // Dateien
 ok((await api('POST','/api/workspace/mkdir',{path:'Schule/Mathe'})).s===200,'Ordner anlegen');
 ok((await api('POST','/api/workspace/mkdir',{path:'../ausbruch'})).s===400,'Pfad-Ausbruch abgelehnt');
 const fd=new FormData();fd.append('file',new Blob(['Hallo Welt'],{type:'text/plain'}),'hallo.txt');
 let up=await fetch(B+'/taos/api/workspace/files/upload?path=Schule',{method:'POST',headers:{Cookie:ck,Origin:B},body:fd});let upj=await up.json();ok(up.status===200&&upj.size===10,'Upload per multipart');
 let ls=await api('GET','/api/workspace/files?path=Schule');ok(ls.j.length===2&&ls.j[0].is_dir,'Liste: Ordner zuerst');
 let rd=await fetch(B+'/taos/api/workspace/files/Schule/hallo.txt',{headers:{Cookie:ck}});ok((await rd.text())==='Hallo Welt','Datei lesen');
 ok((await api('POST','/api/workspace/rename',{src:'Schule/hallo.txt',dst:'Schule/Mathe/hallo2.txt'})).s===200,'Verschieben');
 ok((await api('POST','/api/workspace/copy',{src:'Schule/Mathe/hallo2.txt',dst:'Schule/Mathe/kopie.txt'})).s===200,'Kopieren');
 ok((await api('POST','/api/workspace/copy',{src:'Schule/Mathe/hallo2.txt',dst:'Schule/Mathe/kopie.txt'})).s===409,'Kopieren auf vorhandenes Ziel: 409');
 ok((await api('DELETE','/api/workspace/files/Schule/Mathe/kopie.txt')).j.status==='deleted','In den Papierkorb');
 let tr=await api('GET','/api/workspace/trash');ok(tr.j.items.length===1,'Papierkorb: 1 Eintrag');
 ok((await api('POST',`/api/workspace/trash/${tr.j.items[0].id}/restore`)).j.status==='restored','Wiederherstellen');
 ok((await api('GET','/api/workspace/stats')).j.total_files===2,'Statistik');
 // Zweites Konto sieht nichts davon
 const r2=await fetch(B+'/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'bob',password:'passwort12345',displayName:'Bob'})});const ck2=(r2.headers.get('set-cookie')||'').split(';')[0];
 const o=await fetch(B+'/taos/api/notes',{headers:{Cookie:ck2}});ok((await o.json()).length===0,'Anderes Konto sieht keine Notizen');
 const o2=await fetch(B+'/taos/api/workspace/files',{headers:{Cookie:ck2}});ok((await o2.json()).length===0,'Anderes Konto: eigener Arbeitsbereich');
 ok((await fetch(B+'/taos/api/notes')).status===401,'Ohne Chat-Anmeldung: 401');
 ok((await fetch(B+'/taos/api/notes',{method:'POST',headers:{Cookie:ck,'Content-Type':'application/json',Origin:'http://evil.example'},body:'{}'})).status===403,'Fremder Origin: 403');
 // Einstellungen speichern
 await api('PUT','/api/desktop/settings',{mode:'light',wallpaper:'graphite'});ok((await api('GET','/api/desktop/settings')).j.mode==='light','Einstellungen bleiben gespeichert');
 await api('PUT','/api/desktop/settings',{mode:'dark'});
 console.log(fails?fails+' FEHLER':'ALLES OK');
})().catch(e=>{console.error(e);process.exit(1)});
