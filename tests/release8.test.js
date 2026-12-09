'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib');
const {Readable}=require('node:stream');
const {runMigrations,CURRENT_VERSION}=require('../src/core/migrations');
const {createEventBus}=require('../src/core/event-bus');
const {createAudit}=require('../src/audit/audit');
const backup=require('../backup');
const P=require('../src/permissions/permissions'); const schema=require('../src/core/schema'); const {createIndex}=require('../src/core/db-index');
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'oc8-'));
function base(version){return{schemaVersion:version,users:[{id:'admin',username:'admin',role:'admin',createdAt:1},{id:'member',username:'member',role:'member',createdAt:1}],rooms:[{id:'r',serverId:'s',name:'allgemein'}],messages:[],files:[],polls:[],subscriptions:[],events:[],servers:[{id:'s',ownerId:'admin',roles:[],members:{admin:{roles:[]},member:{roles:[]}},invites:[]}]}}
test('Release 8: Jede bekannte Vorgängerversion migriert bis zum aktuellen Schema', () => {
  for (let v = 1; v < CURRENT_VERSION; v++) {
    const db = base(v), dir = tmp(), audit = createAudit({ getDb: () => db, dataDir: dir, bus: createEventBus() });
    const r = runMigrations(db, { audit, bus: createEventBus() });
    assert.equal(db.schemaVersion, CURRENT_VERSION, 'von Schema ' + v);
    assert.ok(db.tables && Array.isArray(db.tables.warnings), 'Moderations-Tabellen von Schema ' + v);
    assert.equal(r.to, CURRENT_VERSION);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('Release 8: Moderationsrechte bleiben ausschließlich bei berechtigten Rollen',()=>{const db=base(CURRENT_VERSION);db.servers[0].roles=[{id:'mod',name:'Mod',position:1,perms:['MODERATE_MEMBERS','BAN_MEMBERS','MANAGE_MESSAGES']}];db.servers[0].members.member.roles=[];const E=P.createEngine({getDb:()=>db,index:createIndex(()=>db,schema)});assert.equal(E.has('member','s','BAN_MEMBERS'),false);assert.equal(E.has('admin','s','BAN_MEMBERS'),true);db.servers[0].members.member.roles=['mod'];assert.equal(E.has('member','s','MODERATE_MEMBERS'),true)});
test('Release 8: Backup-Rundreise bewahrt Datenbank und Uploads', async () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, 'database.json'), JSON.stringify(base(CURRENT_VERSION)));
  fs.mkdirSync(path.join(d, 'uploads')); fs.writeFileSync(path.join(d, 'uploads', 'a.txt'), 'offline');
  const parts = [];
  for await (const c of Readable.from(backup.tarStream(d, { format: backup.FORMAT, createdAt: 1, version: '8.0.0' })).pipe(zlib.createGzip())) parts.push(c);
  const v = await backup.verifyStream(Readable.from([Buffer.concat(parts)]));
  assert.equal(v.ok, true, JSON.stringify(v.problems)); assert.equal(v.db.users, 2); assert.equal(v.counts.uploads, 1);
  fs.rmSync(d, { recursive: true, force: true });
});
