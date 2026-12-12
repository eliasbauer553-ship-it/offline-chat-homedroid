'use strict';
const WRITE = new Set(['office_create', 'office_update_doc', 'office_update_sheet', 'office_update_slides', 'office_to_board', 'office_to_calendar', 'office_share']);
const NAMES = new Set(['office_list','office_read','office_create','office_update_doc','office_update_sheet','office_update_slides','office_from_note','office_from_board','office_to_board','office_to_calendar','office_share']);
function parseModelJson(text) {
  let x; try { x = JSON.parse(String(text).trim()); } catch { throw Error('Die lokale KI hat keine gültige Antwort geliefert.'); }
  if (!x || typeof x !== 'object' || Array.isArray(x) || typeof x.reply !== 'string' || x.reply.length > 8000) throw Error('Die lokale KI hat eine ungültige Antwort geliefert.');
  if (x.tool != null && (!x.tool || typeof x.tool !== 'object' || !NAMES.has(x.tool.name) || !x.tool.args || typeof x.tool.args !== 'object' || Array.isArray(x.tool.args))) throw Error('Die lokale KI hat einen nicht erlaubten Werkzeugwunsch geliefert.');
  return { reply: x.reply.trim(), tool: x.tool ? { name: x.tool.name, args: x.tool.args } : null };
}
function isWrite(name) { return WRITE.has(name); }
module.exports = { parseModelJson, isWrite, NAMES };
