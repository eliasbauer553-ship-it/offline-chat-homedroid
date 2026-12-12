'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { complete, config } = require('../src/ai/llama-client');
const { parseModelJson, isWrite } = require('../src/ai/tool-registry');
const { trigger, createAi, BOT_ID } = require('../src/ai/chat');

test('KI ist standardmäßig deaktiviert und Trigger sind eng begrenzt', () => {
  assert.equal(config({}).enabled, false);
  assert.equal(trigger('@ki fasse zusammen'), true);
  assert.equal(trigger('@local-ai hallo'), true);
  assert.equal(trigger('/ai hallo'), true);
  assert.equal(trigger('ki hallo'), false);
  assert.equal(trigger('/ai'), false);
  assert.deepEqual([...config({AI_CHANNELS:'raum-a, raum-b, ungültig!' }).channels],['raum-a','raum-b']);
  assert.equal(config({AI_ENABLED:'1',AI_BASE_URL:'https://example.com/v1'}).enabled,false);
});

test('llama.cpp-Client verarbeitet lokale Antwort', async t => {
  const server = http.createServer((req, res) => { let body=''; req.on('data', x => body += x); req.on('end', () => { assert.match(body, /chat/); res.setHeader('content-type','application/json'); res.end(JSON.stringify({choices:[{message:{content:'{"reply":"Hallo","tool":null}'}}]})); }); });
  try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); }); } catch (e) { server.close(); if (e.code === 'EPERM') return t.skip('Sandbox erlaubt keine lokalen Test-Ports.'); throw e; }
  try { const port = server.address().port; const out = await complete([{role:'user',content:'x'}], {enabled:true,baseUrl:'http://127.0.0.1:'+port+'/v1',model:'test',timeout:1000,maxTokens:20}); assert.match(out, /Hallo/); } finally { await new Promise(resolve => server.close(resolve)); }
});

test('unzulässiges Tool-JSON und Löschoperationen werden abgewiesen', () => {
  assert.throws(() => parseModelJson('{"reply":"x","tool":{"name":"shell","args":{}}}'));
  assert.throws(() => parseModelJson('kein json'));
  assert.equal(isWrite('office_update_doc'), true);
  assert.equal(isWrite('office_read'), false);
  assert.equal(isWrite('office_delete'), false);
});

test('Timeout und nicht erreichbarer Server liefern verständliche Fehler', async () => {
  await assert.rejects(() => complete([], {enabled:true,baseUrl:'http://127.0.0.1:9/v1',timeout:50}), /nicht erreichbar|nicht rechtzeitig/);
  const original=global.fetch;
  global.fetch=(url,opt)=>new Promise((resolve,reject)=>opt.signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'}))));
  try { await assert.rejects(() => complete([], {enabled:true,baseUrl:'http://127.0.0.1:9/v1',timeout:5}), /nicht rechtzeitig/); } finally { global.fetch=original; }
});

test('KI-Queue bleibt pro Raum geordnet; Schreibaktionen benötigen Freigabe und werden auditiert', async () => {
  const db = { users:[{id:'u',displayName:'U'}], messages:[], aiAudit:[] }, broadcasts=[], bot=[], order=[], calls=[];
  const ai = createAi({
    getDb:() => db, saveDb:() => {}, canAccess:() => true, rateOk:() => true,
    broadcast:x => broadcasts.push(x), postBot:(room,text) => bot.push({room,text}), typing:() => {},
    env:{AI_ENABLED:'1',AI_CONTEXT_MESSAGES:'2',AI_MAX_CONCURRENT:'1'},
    completeFn:async messages => { order.push(messages.at(-1).content); return '{"reply":"Entwurf","tool":{"name":"office_create","args":{"kind":"doc","title":"Plan"}}}'; },
    office:{ aiDescribe:() => 'Dokument erstellen', aiRun:(user,name,args) => { calls.push({user,name,args}); return {node:{id:'file-1'}}; } }
  });
  assert.equal(ai.ask({id:'u'}, 'r', '/ai erster'), true);
  assert.equal(ai.ask({id:'u'}, 'r', '/ai zweiter'), true);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(order, ['erster','zweiter']);
  assert.equal(calls.length, 0, 'Vorschlag darf noch nicht schreiben');
  const proposal = broadcasts.find(x => x.type === 'aiProposal').proposal;
  const done = ai.confirm({id:'u'}, proposal.id);
  assert.equal(done.error, undefined);
  assert.equal(calls.length, 1);
  assert.equal(db.aiAudit.length, 1);
  assert.equal(ai.ask({id:BOT_ID}, 'r', '/ai niemals'), false);
});

test('abgelaufene oder fremde KI-Freigaben werden nicht ausgeführt', async () => {
  let at = 1000; const broadcasts=[], calls=[];
  const ai = createAi({ getDb:() => ({users:[{id:'u',displayName:'U'}],messages:[]}), saveDb:()=>{}, canAccess:()=>true, rateOk:()=>true, broadcast:x=>broadcasts.push(x), postBot:()=>{}, typing:()=>{}, now:()=>at,
    env:{AI_ENABLED:'1'}, completeFn:async()=>'{"reply":"x","tool":{"name":"office_create","args":{"kind":"doc"}}}', office:{aiDescribe:()=> 'Dokument erstellen',aiRun:()=>{calls.push(1);return {}}} });
  ai.ask({id:'u'},'r','/ai test'); await new Promise(resolve => setTimeout(resolve, 10));
  const id=broadcasts.find(x=>x.type==='aiProposal').proposal.id;
  assert.match(ai.confirm({id:'other'},id).error,/nicht mehr verfügbar/);
  at += 16*60e3;
  assert.match(ai.confirm({id:'u'},id).error,/nicht mehr verfügbar/);
  assert.equal(calls.length,0);
});

test('abgebrochene KI-Freigaben werden nicht ausgeführt', async () => {
  const broadcasts=[], calls=[];
  const ai=createAi({getDb:()=>({users:[{id:'u',displayName:'U'}],messages:[]}),saveDb:()=>{},canAccess:()=>true,rateOk:()=>true,broadcast:x=>broadcasts.push(x),postBot:()=>{},typing:()=>{},env:{AI_ENABLED:'1'},completeFn:async()=>'{"reply":"x","tool":{"name":"office_create","args":{"kind":"doc"}}}',office:{aiDescribe:()=> 'Dokument erstellen',aiRun:()=>{calls.push(1);return {}}}});
  ai.ask({id:'u'},'r','/ai test'); await new Promise(resolve=>setTimeout(resolve,10));
  const id=broadcasts.find(x=>x.type==='aiProposal').proposal.id;
  assert.equal(ai.cancel({id:'u'},id).ok,true);
  assert.match(ai.confirm({id:'u'},id).error,/nicht mehr verfügbar/);
  assert.equal(calls.length,0);
});

test('lesende Office-Antworten werden lokal zusammengefasst und der Kontext bleibt begrenzt', async () => {
  const db={users:[{id:'u',displayName:'U'}],messages:[{roomId:'r',userId:'u',text:'eins'},{roomId:'r',userId:'u',text:'zwei'},{roomId:'r',userId:'u',text:'drei'}]}, seen=[], bot=[];
  const ai=createAi({getDb:()=>db,saveDb:()=>{},canAccess:()=>true,rateOk:()=>true,broadcast:()=>{},postBot:(r,t)=>bot.push(t),typing:()=>{},env:{AI_ENABLED:'1',AI_CONTEXT_MESSAGES:'2'},completeFn:async m=>{seen.push(m);return seen.length===1?'{"reply":"Ich lese nach.","tool":{"name":"office_read","args":{"id":"123e4567-e89b-12d3-a456-426614174000"}}}':'{"reply":"Die Tabelle enthält drei Punkte.","tool":null}';},office:{aiDescribe:()=>'',aiRun:()=>({text:'a,b,c'})}});
  ai.ask({id:'u'},'r','/ai fasse zusammen'); await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(seen[0].length,4, 'System, zwei Kontextnachrichten und Frage');
  assert.equal(bot[0],'Die Tabelle enthält drei Punkte.');
});

test('Office-KI nutzt die bestehende Rechteprüfung für Listen, Lesen und bestätigtes Schreiben', () => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'offline-chat-ai-'));
  const db={users:[{id:'u',displayName:'U'},{id:'other',displayName:'Andere'}],rooms:[{id:'r',name:'Raum'}],office:{nodes:{},links:[]},messages:[],notes:{},boards:{},events:[]};
  const createOffice=require('../office');
  const office=createOffice({PUBLIC:root,DATA:root,currentUser:()=>null,getDb:()=>db,saveDb:()=>{},canAccess:(uid,rid)=>uid==='u'&&rid==='r',can:()=>true,broadcast:()=>{},rateOk:()=>true,pushToUser:()=>Promise.resolve()});
  try {
    const node=office.aiRun(db.users[0],'office_create',{roomId:'r',kind:'doc',title:'Plan',text:'Erster Punkt'}).node;
    const list=office.aiRun(db.users[0],'office_list',{roomId:'r'}).list;
    assert.equal(list[0].id,node.id);
    assert.match(office.aiRun(db.users[0],'office_read',{roomId:'r',id:node.id,limit:200}).text,/Erster Punkt/);
    assert.throws(()=>office.aiRun(db.users[1],'office_read',{roomId:'r',id:node.id}),/Kein Zugriff/);
    office.aiRun(db.users[0],'office_update_doc',{roomId:'r',id:node.id,mode:'append',text:'Zweiter Punkt'});
    assert.match(office.aiRun(db.users[0],'office_read',{roomId:'r',id:node.id,limit:200}).text,/Zweiter Punkt/);
    const sheet=office.aiRun(db.users[0],'office_create',{roomId:'r',kind:'sheet',title:'Zahlen',rows:[['A']]}).node;
    office.aiRun(db.users[0],'office_update_sheet',{roomId:'r',id:sheet.id,range:'B2:C2',rows:[[2,3]]});
    assert.match(office.aiRun(db.users[0],'office_read',{roomId:'r',id:sheet.id,limit:200}).text,/2 3/);
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});
