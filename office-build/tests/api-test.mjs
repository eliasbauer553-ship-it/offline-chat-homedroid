// API-Test für office.js. Server vorher starten, z. B.:  DATA_DIR=/tmp/ocdata NO_TLS=1 PORT=3999 node server.js
// Aufruf:  BASE=http://127.0.0.1:3999 node tests/api-test.mjs   (legt ein Testkonto an – nur mit frischem DATA_DIR verwenden!)
const B=process.env.BASE||'http://127.0.0.1:3999'; let cookie='';
async function j(m,u,b){const r=await fetch(B+u,{method:m,headers:{'Content-Type':'application/json',cookie},body:b?JSON.stringify(b):undefined});const sc=r.headers.get('set-cookie');if(sc)cookie=sc.split(';')[0];let t=await r.text();try{t=JSON.parse(t)}catch{}return {s:r.status,...(typeof t==='object'?t:{raw:t.slice(0,80)})}}
const ok=(n,c,x)=>console.log((c?'PASS':'FAIL')+' '+n+(c?'':' '+JSON.stringify(x)));
let r=await j('POST','/api/register',{username:'tester1',password:'passwort1234',displayName:'Tester'});ok('register',r.s===200||r.s===201,r);
r=await j('GET','/api/me');ok('me',r.s===200,r);const room=r.rooms[0].id;
r=await j('POST','/api/office/create',{roomId:room,kind:'sheet',title:'Plan'});ok('create sheet',r.s===200&&r.node,r);const id=r.node.id;
r=await j('GET','/api/office/doc/'+id);ok('get doc',r.s===200&&r.rev===1&&r.kind==='sheet',r);let data=r.data;
// Tabelle mit Aufgaben füllen
const rows=[['Aufgabe','Status','Datum'],['Kamera testen','In Arbeit','2030-05-01'],['Drehplan','Offen','01.06.2030 14:30'],['Schnitt','Erledigt',40000]];
data.sheets['sheet-01'].cellData={};rows.forEach((row,i)=>{data.sheets['sheet-01'].cellData[i]={};row.forEach((v,jx)=>data.sheets['sheet-01'].cellData[i][jx]={v})});
r=await j('POST','/api/office/save',{id,rev:1,data});ok('save',r.s===200&&r.rev===2,r);
r=await j('POST','/api/office/save',{id,rev:1,data});ok('conflict 409',r.s===409&&r.rev===2,r);
r=await j('POST','/api/office/to-board',{id,titleCol:0,statusCol:1});ok('to-board',r.s===200&&r.added===3,r);
r=await j('POST','/api/office/to-board',{id,titleCol:0,statusCol:1});ok('to-board idempotent',r.added===0,r);
r=await j('POST','/api/office/to-calendar',{id,titleCol:0,dateCol:2});ok('to-calendar',r.s===200&&r.added===2&&r.past===1,r);
r=await j('GET','/api/office/search?q=drehplan');ok('search',r.results&&r.results.length>=1,r);
r=await j('POST','/api/office/create',{roomId:room,kind:'doc',title:'Notiz-Doc'});const d2=r.node.id;
r=await j('GET','/api/office/doc/'+d2);let doc=r.data;ok('doc shape',doc.body&&doc.body.dataStream.endsWith('\n'),doc);
doc.body.dataStream='Siehe [['+'office:'+id+']]\r\n';doc.body.paragraphs=[{startIndex:doc.body.dataStream.length-3}];doc.body.sectionBreaks=[{startIndex:doc.body.dataStream.length-1}];
r=await j('POST','/api/office/save',{id:d2,rev:1,data:doc});ok('save doc',r.s===200,r);
r=await j('GET','/api/office/links/'+id);ok('backlinks',r.in&&r.in.length===1&&r.cards.length===3&&r.events.length===2,r);
r=await j('POST','/api/office/from-board',{roomId:room});ok('from-board',r.s===200&&r.node.kind==='sheet',r);
r=await j('POST','/api/office/create',{roomId:room,kind:'slide',title:'Deck'});ok('create slide',r.s===200,r);
r=await j('POST','/api/office/copy',{id,data});ok('copy',r.s===200&&r.node.title==='Plan (Kopie)',r);
r=await j('POST','/api/office/delete',{id:d2});ok('trash',r.ok,r);
r=await j('GET','/api/office/list?roomId='+room);ok('list hides trash',r.list.every(x=>x.id!==d2),r);
r=await j('GET','/api/office/list?trash=1');ok('trash list',r.list.length===1,r);
r=await j('POST','/api/office/restore',{id:d2});ok('restore',r.ok,r);
r=await j('POST','/api/office/save',{id,rev:2,data:{foo:1}});ok('reject invalid',r.s===400,r);
r=await j('GET','/api/office/doc/not-an-id');ok('bad id',r.s===400,r);
r=await j('GET','/api/search?q=drehplan');ok('chat search has office',Array.isArray(r.office)&&r.office.length>=1,r);
r=await j('GET','/office/../server.js');ok('no traversal',r.s!==200||!String(r.raw).includes('require'),r);
const nc=cookie;cookie='';r=await j('GET','/api/office/list');ok('auth required',r.s===401,r);
