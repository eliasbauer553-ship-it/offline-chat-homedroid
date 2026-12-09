'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {runMigrations,CURRENT_VERSION}=require('../src/core/migrations');

test('8.1: Appearance-Migration ergänzt alte Profile ohne bestehende Daten zu verlieren',()=>{
  const db={schemaVersion:9,users:[
    {id:'a',username:'alt',displayName:'Alt',avatar:'data:image/jpeg;base64,abc',bio:'bleibt'},
    {id:'b',username:'neu',appearance:{theme:'forest',font:'mono',density:'compact',reduceMotion:true},profileCard:'solid',banner:'/api/profile-media/a.jpg'}
  ],rooms:[],messages:[],files:[],polls:[],subscriptions:[],events:[],servers:[],tables:{}};
  runMigrations(db,{audit:{append(){}},bus:{emit(){}}});
  assert.equal(db.schemaVersion,CURRENT_VERSION);
  assert.deepEqual(db.users[0].appearance,{theme:'midnight',font:'system',density:'comfortable',reduceMotion:false});
  assert.equal(db.users[0].avatar,'data:image/jpeg;base64,abc');
  assert.equal(db.users[0].profileCard,'gradient');
  assert.deepEqual(db.users[1].appearance,{theme:'forest',font:'mono',density:'compact',reduceMotion:true});
  assert.equal(db.users[1].banner,'/api/profile-media/a.jpg');
});

test('8.1: nur freigegebene Appearance-Werte sind als Schema-Defaults definiert',()=>{
  const migration=require('../src/core/migrations').MIGRATIONS.find(x=>x.version===10);
  const db={users:[{id:'x',appearance:{theme:'untrusted',font:'comic',density:'huge'},profileCard:'script'}]};
  migration.up(db);
  assert.deepEqual(db.users[0].appearance,{theme:'midnight',font:'system',density:'comfortable',reduceMotion:false});
  assert.equal(db.users[0].profileCard,'gradient');
});
