'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','public','phase8.js'),'utf8');
test('8.3: OCAPP v2 stellt die dokumentierten sicheren Aktionen bereit',()=>{
  for(const part of ["version:2","postMessage:","commands:{run","bookmarks:{list","messageConvert:true","sketch:true","callBoard:true"]) assert.ok(source.includes(part),part);
});
test('8.3: Slash-Befehle und lokale Lesezeichen sind im Client vorhanden',()=>{
  for(const command of ['help','me','shrug','poll','call','office','board','sketch','bookmark']) assert.ok(source.includes("case '"+command+"'"),command);
  assert.match(source,/localStorage\.setItem\(key\(\)/);
});
