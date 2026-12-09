const test=require('node:test');
const assert=require('node:assert/strict');
const {createModeration}=require('../src/moderation/moderation');

function setup(now=1_000_000){
  const db={users:[{id:'mod',createdAt:0},{id:'new',createdAt:now-10_000},{id:'old',createdAt:0}],servers:[{id:'s',members:{mod:{joinedAt:now-1_000},new:{joinedAt:now-500},old:{joinedAt:now-2_000}}}],tables:{warnings:[],timeouts:[],bans:[],reports:[],community_settings:[]}};
  return{db,api:createModeration({getDb:()=>db,now:()=>now})};
}

test('Moderation: Verwarnung, Timeout und Sperre werden serverbezogen und zeitlich korrekt verwaltet',()=>{
  const {api}=setup();
  const warning=api.warn('mod','s','old','Bitte beachte die Regeln');
  const timeout=api.timeout('mod','s','old',15,'Abkühlen');
  api.ban('mod','s','new','Spam');
  assert.equal(warning.serverId,'s');
  assert.equal(timeout.until-timeout.at,15*60_000);
  assert.equal(api.isTimedOut('s','old'),true);
  assert.equal(api.isBanned('s','new'),true);
  api.unban('s','new');
  assert.equal(api.isBanned('s','new'),false);
});

test('Moderation: Meldungen sind begrenzt und Raid-Schutz blockiert neue Konten sowie Join-Spitzen',()=>{
  const {api}=setup();
  const report=api.report('old','s','user','new','x'.repeat(2000));
  assert.equal(report.reason.length,1000);
  api.setSettings('s',{enabled:true,minAccountMinutes:1,joinLimit:2,windowMinutes:5});
  assert.equal(api.raidAllows('s','new').ok,false);
  assert.match(api.raidAllows('s','new').reason,/neu|vorübergehend/);
});
