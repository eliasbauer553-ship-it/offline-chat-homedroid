'use strict';
const { isWrite } = require('./tool-registry');
function clean(v, n = 4000) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').slice(0, n); }
function validate(name, args, roomId) {
  if (!args || typeof args !== 'object') throw Error('Ungültige Werkzeugdaten.');
  const a = { ...args, roomId };
  if (a.id != null && !/^[a-f0-9-]{36}$/i.test(String(a.id))) throw Error('Ungültige Office-Datei.');
  if (a.title != null) a.title = clean(a.title, 80).trim();
  if (a.text != null) a.text = clean(a.text, 12000);
  if (a.range != null && !/^[A-Z]{1,3}[1-9]\d*(?::[A-Z]{1,3}[1-9]\d*)?$/i.test(String(a.range))) throw Error('Ungültiger Zellbereich.');
  if (name === 'office_create' && !['doc','sheet','slide'].includes(a.kind)) throw Error('Ungültiger Office-Typ.');
  if (name === 'office_update_doc' && a.mode != null && !['append','replace'].includes(a.mode)) throw Error('Ungültige Dokumentänderung.');
  if (a.startRow != null && (!Number.isInteger(Number(a.startRow)) || Number(a.startRow) < 0 || Number(a.startRow) > 10000)) throw Error('Ungültige Tabellenzeile.');
  if (name === 'office_update_sheet' && !Array.isArray(a.rows)) throw Error('Für die Tabelle fehlen Zeilen.');
  if (Array.isArray(a.rows)) { a.rows = a.rows.slice(0, 100).map(r => Array.isArray(r) ? r.slice(0, 30).map(v => clean(v, 500)) : []); }
  if (name === 'office_update_slides' && !Array.isArray(a.slides)) throw Error('Für die Präsentation fehlen Folien.');
  if (Array.isArray(a.slides)) a.slides = a.slides.slice(0, 30).map(s => ({ title: clean(s.title, 160), bullets: Array.isArray(s.bullets) ? s.bullets.slice(0, 12).map(x => clean(x, 300)) : [], notes: clean(s.notes, 2000) }));
  return a;
}
function createOfficeTools(office) {
  return {
    async run(name, args, user, roomId) {
      const a = validate(name, args, roomId);
      if (isWrite(name)) return { proposal: { name, args: a, description: office.aiDescribe(name, a) } };
      return { result: office.aiRun(user, name, a) };
    },
    execute(name, args, user) { return office.aiRun(user, name, args); }
  };
}
module.exports = { createOfficeTools, validate };
