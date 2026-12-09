'use strict';
// Versionierte, wiederholbare Migrationen für die JSON-Datenbank (Plan 6.4, 16).
// - db.schemaVersion gibt den Stand an. Eine Datenbank ohne Eintrag gilt als Version 1 (Stand v7.0).
// - Jede Migration ist idempotent (mehrfaches Ausführen ändert nichts) und löscht keine Nutzerdaten:
//   Verwaistes wird in db.quarantine verschoben statt gelöscht.
// - Vor dem ersten ausstehenden Schritt wird database.json nach backups/pre-migration-… kopiert.
// - Scheitert ein Schritt, wirft runMigrations einen Fehler. database.json bleibt dann unverändert.
const fs = require('node:fs');
const path = require('node:path');
const schema = require('./schema');
const { checkIntegrity } = require('./db-index');
const { migrateLegacyPerms, EVERYONE_DEFAULT } = require('../permissions/permissions');

const MIGRATIONS = [
  {
    version: 2, name: 'rollen-v2',
    up(db, ctx) {
      let roles = 0;
      for (const sv of db.servers || []) {
        sv.roles = Array.isArray(sv.roles) ? sv.roles : [];
        sv.roles.forEach((r, i) => {
          r.perms = migrateLegacyPerms(r.perms);
          if (typeof r.position !== 'number') r.position = r.id === 'adm' ? 1000 : r.id === 'mod' ? 500 : i + 1;
          roles++;
        });
        // dichte Ränge 1..n (höher = mächtiger)
        sv.roles.slice().sort((a, b) => a.position - b.position || String(a.name).localeCompare(String(b.name))).forEach((r, i) => { r.position = i + 1; });
        if (!sv.everyone || !Array.isArray(sv.everyone.perms)) sv.everyone = { perms: EVERYONE_DEFAULT.slice() };
        if (!sv.categoryOverrides || typeof sv.categoryOverrides !== 'object') sv.categoryOverrides = {};
      }
      return { roles };
    }
  },
  {
    version: 3, name: 'audit-hash-kette',
    up(db, ctx) {
      db.auditLog = Array.isArray(db.auditLog) ? db.auditLog : [];
      if (!db.auditLog.length && Array.isArray(db.audit)) {
        // Altes Protokoll (db.audit) bleibt unverändert erhalten und wird zusätzlich in die Kette übernommen.
        for (const e of db.audit) ctx.audit.append({ at: e.at, actorName: e.by, action: 'legacy.import', text: e.text });
      }
      return { imported: db.auditLog.length };
    }
  },
  {
    version: 4, name: 'tabellen-geruest',
    up(db) {
      db.tables = db.tables && typeof db.tables === 'object' ? db.tables : {};
      let made = 0;
      for (const n of schema.names('tables')) if (!Array.isArray(db.tables[n])) { db.tables[n] = []; made++; }
      return { created: made };
    }
  },
  {
    version: 5, name: 'verweise-pruefen',
    up(db) {
      db.quarantine = db.quarantine && typeof db.quarantine === 'object' ? db.quarantine : {};
      const issues = checkIntegrity(db, schema);
      const moved = {}, fixed = { roomsToMain: 0, members: 0, memberRoles: 0 };
      const hardRoom = coll => new Set(issues.filter(i => i.coll === coll && i.kind === 'fk-orphan' && i.ref === 'rooms').map(i => i.id));
      for (const coll of ['messages', 'files', 'polls', 'events']) {
        const ids = hardRoom(coll); if (!ids.size) continue;
        const pk = schema.COLLECTIONS[coll].pk;
        const keep = [], out = [];
        for (const x of db[coll]) (ids.has(x[pk]) ? out : keep).push(x);
        db[coll] = keep; (db.quarantine[coll] = db.quarantine[coll] || []).push(...out); moved[coll] = out.length;
      }
      const main = (db.servers || []).find(s => s.id === 'main');
      for (const r of db.rooms || []) if (!r.dm && (!r.serverId || !(db.servers || []).some(s => s.id === r.serverId)) && main) { r.serverId = main.id; fixed.roomsToMain++; }
      const uids = new Set((db.users || []).map(u => u.id));
      for (const sv of db.servers || []) {
        const rids = new Set((sv.roles || []).map(r => r.id));
        for (const [uid, m] of Object.entries(sv.members || {})) {
          if (!uids.has(uid)) { delete sv.members[uid]; fixed.members++; continue; }
          const before = (m.roles || []).length; m.roles = (m.roles || []).filter(id => rids.has(id)); fixed.memberRoles += before - m.roles.length;
        }
      }
      const rest = checkIntegrity(db, schema);
      db.integrityReport = { at: Date.now(), hard: rest.filter(i => i.kind !== 'fk-orphan-soft').length, soft: rest.filter(i => i.kind === 'fk-orphan-soft').length };
      return { moved, fixed, remaining: db.integrityReport };
    }
  },
  {
    version: 6, name: 'community-grundlagen',
    up(db) {
      db.tables = db.tables && typeof db.tables === 'object' ? db.tables : {};
      for (const n of schema.names('tables')) if (!Array.isArray(db.tables[n])) db.tables[n] = [];
      const crypto = require('node:crypto');
      let typed = 0, positioned = 0, communities = 0;
      // Kanaltypen und feste Reihenfolge je Server und Kategorie (bisherige Reihenfolge bleibt erhalten).
      const next = {};
      for (const r of db.rooms || []) {
        if (r.dm) continue;
        if (!r.type) { r.type = 'text'; typed++; }
        if (typeof r.position !== 'number') {
          const k = r.serverId + '|' + (r.category || 'TEXTKANÄLE');
          next[k] = (next[k] || 0) + 1; r.position = next[k]; positioned++;
        }
      }
      for (const sv of db.servers || []) {
        if (!Array.isArray(sv.categoryOrder)) sv.categoryOrder = [];
        if (!db.tables.communities.some(c => c.serverId === sv.id)) {
          db.tables.communities.push({ id: crypto.randomUUID(), serverId: sv.id, enabled: false, icon: '', banner: '', description: '', tags: [], rules: [], welcome: { title: '', text: '', channels: [] }, onboarding: { enabled: false, questions: [] }, boosts: [], iconV: 0, bannerV: 0, createdAt: Date.now() });
          communities++;
        }
        if (!db.tables.community_settings.some(c => c.serverId === sv.id)) db.tables.community_settings.push({ serverId: sv.id, systemChannelId: null, joinMessages: true, requireRules: false, boostMessages: true });
      }
      for (const e of db.events || []) if (!e.repeat) e.repeat = 'none';
      return { typed, positioned, communities };
    }
  },
  {
    version: 7, name: 'soziale-funktionen-7-9',
    up(db) {
      db.tables = db.tables && typeof db.tables === 'object' ? db.tables : {};
      for (const n of ['friends', 'friend_requests', 'blocked_users']) if (!Array.isArray(db.tables[n])) db.tables[n] = [];
      let groups = 0;
      for (const room of db.rooms || []) if (Array.isArray(room.dm)) {
        if (!room.dmKind) room.dmKind = room.dm.length > 2 ? 'group' : 'direct';
        if (room.dmKind === 'group') { room.dm = [...new Set(room.dm)].filter(id => (db.users || []).some(u => u.id === id)).slice(0, 10); room.dmOwnerId = room.dm.includes(room.createdBy) ? room.createdBy : room.dm[0] || null; room.name = String(room.name || 'Gruppen-DM').slice(0, 60); groups++; }
      }
      for (const u of db.users || []) if (!['everyone', 'servers', 'friends', 'none'].includes(u.dmPolicy)) u.dmPolicy = 'servers';
      return { groups };
    }
  },
  {
    version: 8, name: 'nachrichten-beta-1',
    up(db) {
      db.tables = db.tables && typeof db.tables === 'object' ? db.tables : {};
      for (const n of ['drafts', 'message_threads', 'custom_emojis', 'stickers', 'sticker_packs']) if (!Array.isArray(db.tables[n])) db.tables[n] = [];
      let migratedThreads = 0;
      for (const root of db.messages || []) if (!root.parentId && (db.messages || []).some(m => m.parentId === root.id) && !db.tables.message_threads.some(t => t.rootId === root.id)) {
        const replies = db.messages.filter(m => m.parentId === root.id);
        db.tables.message_threads.push({ rootId: root.id, roomId: root.roomId, name: '', members: [...new Set([root.userId, ...replies.map(m => m.userId)].filter(Boolean))], replyCount: replies.length, lastActivityAt: Math.max(root.createdAt || 0, ...replies.map(m => m.createdAt || 0)), archivedAt: 0, createdAt: root.createdAt || Date.now() }); migratedThreads++;
      }
      for (const p of db.polls || []) { if (p.revealAfterVote === undefined) p.revealAfterVote = false; if (p.closedAt === undefined) p.closedAt = 0; if (p.resultMessageId === undefined) p.resultMessageId = ''; }
      return { migratedThreads };
    }
  },
  { version: 9, name: 'moderation-beta-2', up(db) { db.tables=db.tables&&typeof db.tables==='object'?db.tables:{};for(const n of ['warnings','bans','timeouts','reports','automod_rules'])if(!Array.isArray(db.tables[n]))db.tables[n]=[];for(const x of db.tables.community_settings||[])if(!x.raid)x.raid={enabled:false,minAccountMinutes:0,joinLimit:10,windowMinutes:5};return{}; } },
  {
    version: 10, name: 'appearance-8-1',
    up(db) {
      // Ein Schema-9-Stand aus einem abgebrochenen/älteren Beta-Export kann die
      // Tabellenmarkierung bereits tragen, ohne alle Tabellen angelegt zu haben.
      // 8.1 repariert diesen Zustand verlustfrei, bevor die Profildaten ergänzt werden.
      db.tables = db.tables && typeof db.tables === 'object' ? db.tables : {};
      for (const n of ['warnings', 'bans', 'timeouts', 'reports', 'automod_rules']) if (!Array.isArray(db.tables[n])) db.tables[n] = [];
      let users = 0;
      for (const u of db.users || []) {
        if (!u.appearance || typeof u.appearance !== 'object') u.appearance = {};
        const a = u.appearance;
        if (!['system', 'rounded', 'serif', 'mono'].includes(a.font)) a.font = 'system';
        if (!['comfortable', 'compact', 'spacious'].includes(a.density)) a.density = 'comfortable';
        if (!['midnight', 'light', 'oled', 'forest', 'violet'].includes(a.theme)) a.theme = 'midnight';
        if (typeof a.reduceMotion !== 'boolean') a.reduceMotion = false;
        if (!['minimal', 'gradient', 'solid'].includes(u.profileCard)) u.profileCard = 'gradient';
        if (typeof u.banner !== 'string') u.banner = '';
        users++;
      }
      return { users };
    }
  }
];
const CURRENT_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

function stamp() { return new Date().toISOString().replace(/[:.]/g, '-'); }

function backupBefore(ctx, from, to) {
  if (!ctx.dbFile || !fs.existsSync(ctx.dbFile)) return null;
  const dir = ctx.backupDir || path.join(path.dirname(ctx.dbFile), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `pre-migration-v${from}-to-v${to}-${stamp()}.json`);
  fs.copyFileSync(ctx.dbFile, dest);
  const old = fs.readdirSync(dir).filter(f => f.startsWith('pre-migration-')).sort();
  for (const f of old.slice(0, -5)) try { fs.unlinkSync(path.join(dir, f)); } catch {}
  return dest;
}

function runMigrations(db, ctx = {}) {
  const from = Number.isInteger(db.schemaVersion) ? db.schemaVersion : 1;
  if (from > CURRENT_VERSION) throw new Error(`Die Datenbank hat Schema ${from}, diese Programmversion kennt nur ${CURRENT_VERSION}. Bitte eine neuere Version installieren.`);
  const pending = MIGRATIONS.filter(m => m.version > from);
  const report = { from, to: from, applied: [], backup: null };
  if (!pending.length) return report;
  report.backup = backupBefore(ctx, from, CURRENT_VERSION);
  db.migrationLog = Array.isArray(db.migrationLog) ? db.migrationLog : [];
  for (const m of pending) {
    const t0 = Date.now();
    try {
      const info = m.up(db, ctx) || {};
      db.schemaVersion = m.version;
      db.migrationLog.push({ version: m.version, name: m.name, at: Date.now(), ms: Date.now() - t0, info });
      report.applied.push({ version: m.version, name: m.name, info }); report.to = m.version;
      if (ctx.log) ctx.log(`Migration ${m.version} (${m.name}) ok`);
    } catch (e) {
      throw new Error(`Migration ${m.version} (${m.name}) fehlgeschlagen: ${e.message}. database.json wurde nicht verändert${report.backup ? '; Sicherung: ' + report.backup : ''}.`);
    }
  }
  if (db.migrationLog.length > 50) db.migrationLog.splice(0, db.migrationLog.length - 50);
  if (ctx.bus) ctx.bus.emit('schema.migrated', { from, to: report.to });
  return report;
}
module.exports = { MIGRATIONS, CURRENT_VERSION, runMigrations };
