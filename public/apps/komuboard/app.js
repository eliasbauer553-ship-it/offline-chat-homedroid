// Komuboard – Start: Identität, Boards, Verbindung.
import { icon } from './icons.js';
import { K, setDoc, applyRemote, emitEv, resetHistory, redraw } from './core.js';
import { initCanvas, fitView } from './canvas.js';
import { initUI, hooks, renderPeers, setBoardName, toast, renderProps } from './ui.js';
import { createNet } from './net.js';

const $ = s => document.querySelector(s);
for (const [id, name] of [['ic-boards', 'boards'], ['ic-chev', 'chevron'], ['ic-undo', 'undo'], ['ic-redo', 'redo'], ['ic-share', 'share'], ['ic-export', 'download'], ['ic-help', 'help'], ['ic-zout', 'minus'], ['ic-zin', 'plus'], ['ic-fit', 'fit'], ['ic-grid', 'grid']]) $('#' + id).innerHTML = icon(name);

const getJson = async u => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
let boards = [], first = true;
const ids = (op, out = []) => { if (op.id) out.push(op.id); if (op.o) out.push(op.o.id); if (op.ids) out.push(...op.ids); if (op.ops) op.ops.forEach(s => ids(s, out)); return out; };

const net = createNet({
  onInit(m) {
    K.cid = m.cid; K.board = m.board; K.peers = new Map(m.peers.map(p => [p.cid, p])); K.aw = new Map(Object.entries(m.aw || {}));
    setDoc(m); resetHistory(); setBoardName(m.board.name); renderPeers(); renderProps();
    if (first) { first = false; fitView(); } 
  },
  onRemoteOp(op, from, own) {
    if (own && ids(op).some(id => K.objects[id] && K.objects[id].live)) return;   // eigener Strich wird noch gezeichnet
    applyRemote(op);
  },
  onFix(m) {
    for (const id in m.objects) { if (m.objects[id]) K.objects[id] = m.objects[id]; else delete K.objects[id]; }
    K.order = m.order.filter(i => K.objects[i]); for (const id of [...K.sel]) if (!K.objects[id]) K.sel.delete(id);
    redraw(); emitEv('doc'); emitEv('sel');
  },
  onAware(cid, s) { K.aw.set(cid, s); redraw(); },
  onJoin(p) { K.peers.set(p.cid, p); renderPeers(); toast(p.name + ' ist beigetreten.', 2200); },
  onLeave(cid) { const p = K.peers.get(cid); K.peers.delete(cid); K.aw.delete(cid); if (K.follow === cid) K.follow = null; renderPeers(); redraw(); if (p) toast(p.name + ' hat das Board verlassen.', 2200); },
  onStatus(s) { K.status = s; emitEv('status'); },
  onMeta(name) { if (K.board) K.board.name = name; setBoardName(name); },
  onDeleted() { toast('Dieses Board wurde gelöscht.'); switchBoard(null); },
});
K.net = net;

async function reloadBoards() { boards = (await getJson('/api/komu/boards')).boards; return boards; }
async function switchBoard(id) {
  await reloadBoards();
  let b = boards.find(x => x.id === id) || boards.find(x => x.id === K.store.get('komu.last', '')) || boards[0];
  if (!b) { toast('Kein Board verfügbar.'); return; }
  K.store.set('komu.last', b.id); K.sel = new Set(); K.follow = null; K.objects = {}; K.order = []; K.peers = new Map(); K.aw = new Map(); first = true; redraw();
  try { history.replaceState(null, '', '?board=' + b.id); } catch {}
  setBoardName(b.name); net.open(b.id);
}
hooks.switchBoard = switchBoard; hooks.reloadBoards = reloadBoards;

(async function start() {
  initCanvas($('#cv'), $('#editor')); initUI();
  try { const me = await getJson('/api/me'); K.me = { id: me.user.id, name: me.user.displayName, color: me.user.color || '#635bff' }; K.users = me.users; }
  catch { document.body.innerHTML = '<p style="padding:24px;font:16px sans-serif">Bitte im Offline Chat anmelden und Komuboard von dort öffnen.</p>'; return; }
  renderPeers();
  await switchBoard(new URLSearchParams(location.search).get('board'));
})();
window.KOMU = { K, net };
