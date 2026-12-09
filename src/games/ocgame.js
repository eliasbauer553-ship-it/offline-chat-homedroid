'use strict';

// OCGAME is deliberately server-authoritative: browser clients request an
// action; this module validates it, mutates durable state, then emits a new
// snapshot. It is small enough to run on the local phone/server and reusable
// by turn-based games without trusting a browser for rules or scores.
const KINDS = Object.freeze({ connect4: { min: 2, max: 2, title: 'Vier gewinnt' } });
const clean = (v, n = 80) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
const id = () => require('node:crypto').randomUUID();

function createGames({ getDb, saveDb, broadcast, toUser, userById, canAccess }) {
  const db = () => getDb();
  const store = () => {
    const d = db();
    d.games = d.games || { lobbies: {}, stats: {} };
    d.games.lobbies = d.games.lobbies || {};
    d.games.stats = d.games.stats || {};
    return d.games;
  };
  const publicUser = uid => {
    const u = userById(uid) || {};
    return { id: uid, name: clean(u.displayName || 'Unbekannt', 32) };
  };
  const publicLobby = l => ({
    id: l.id, kind: l.kind, title: l.title, roomId: l.roomId, hostId: l.hostId,
    status: l.status, createdAt: l.createdAt, updatedAt: l.updatedAt,
    players: l.players.map(publicUser), spectators: l.spectators.map(publicUser),
    state: l.state, winnerId: l.winnerId || null,
  });
  const emit = l => {
    const msg = { type: 'ocgame', op: 'lobby', lobby: publicLobby(l) };
    for (const uid of new Set([...l.players, ...l.spectators])) toUser(uid, msg);
    if (l.roomId) broadcast(msg, l.roomId);
  };
  const list = roomId => Object.values(store().lobbies)
    .filter(l => !roomId || l.roomId === roomId)
    .filter(l => l.status !== 'finished' || Date.now() - l.updatedAt < 24 * 3600e3)
    .sort((a, b) => b.updatedAt - a.updatedAt).map(publicLobby);
  const ownLobby = (uid, lobbyId) => {
    const l = store().lobbies[lobbyId];
    return l && (l.players.includes(uid) || l.spectators.includes(uid)) ? l : null;
  };
  const winAt = (board, row, col, token) => {
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    return dirs.some(([dx, dy]) => {
      let n = 1;
      for (const sign of [-1, 1]) for (let k = 1; k < 4; k++) {
        const y = row + dy * k * sign, x = col + dx * k * sign;
        if (y < 0 || y >= 6 || x < 0 || x >= 7 || board[y][x] !== token) break;
        n++;
      }
      return n >= 4;
    });
  };
  const award = (l, winnerId) => {
    const stats = store().stats;
    for (const uid of l.players) {
      const s = stats[uid] || (stats[uid] = { played: 0, wins: 0, points: 0, byKind: {} });
      s.played++; s.byKind[l.kind] = (s.byKind[l.kind] || 0) + (uid === winnerId ? 3 : 0);
      if (uid === winnerId) { s.wins++; s.points += 3; } else s.points += 1;
    }
  };
  function create(uid, body) {
    const kind = clean(body.kind, 24);
    if (!KINDS[kind]) return { error: 'Unbekanntes Spiel.' };
    const roomId = clean(body.roomId, 80);
    if (!roomId || !canAccess(uid, roomId)) return { error: 'Kein Zugriff auf diesen Kanal.' };
    const l = { id: id(), kind, roomId, hostId: uid, title: clean(body.title, 48) || KINDS[kind].title,
      players: [uid], spectators: [], status: 'waiting', createdAt: Date.now(), updatedAt: Date.now(),
      state: { board: Array.from({ length: 6 }, () => Array(7).fill('')), turn: uid, moves: 0 }, winnerId: null };
    store().lobbies[l.id] = l; saveDb(); emit(l);
    return { lobby: publicLobby(l) };
  }
  function join(uid, body, spectator = false) {
    const l = store().lobbies[clean(body.lobbyId, 80)];
    if (!l || !canAccess(uid, l.roomId)) return { error: 'Lobby nicht gefunden.' };
    if (l.status === 'finished' && !spectator) return { error: 'Diese Runde ist beendet.' };
    l.players = l.players.filter(x => x !== uid); l.spectators = l.spectators.filter(x => x !== uid);
    if (spectator) l.spectators.push(uid);
    else if (l.players.length < KINDS[l.kind].max) l.players.push(uid);
    else return { error: 'Diese Lobby ist voll.' };
    if (l.players.length >= KINDS[l.kind].min && l.status === 'waiting') { l.status = 'playing'; l.state.turn = l.players[0]; }
    l.updatedAt = Date.now(); saveDb(); emit(l); return { lobby: publicLobby(l) };
  }
  function leave(uid, body) {
    const l = ownLobby(uid, clean(body.lobbyId, 80)); if (!l) return { error: 'Nicht in dieser Lobby.' };
    l.players = l.players.filter(x => x !== uid); l.spectators = l.spectators.filter(x => x !== uid);
    if (!l.players.length) delete store().lobbies[l.id];
    else { if (l.hostId === uid) l.hostId = l.players[0]; if (l.status === 'playing') { l.status = 'finished'; l.winnerId = l.players[0] || null; } l.updatedAt = Date.now(); }
    saveDb(); if (store().lobbies[l.id]) emit(l); return {};
  }
  function connect4(uid, body) {
    const l = ownLobby(uid, clean(body.lobbyId, 80));
    if (!l || l.kind !== 'connect4' || !l.players.includes(uid)) return { error: 'Ungültiger Zug.' };
    if (l.status !== 'playing' || l.state.turn !== uid) return { error: 'Du bist nicht am Zug.' };
    const col = Number(body.column); if (!Number.isInteger(col) || col < 0 || col > 6) return { error: 'Ungültige Spalte.' };
    let row = 5; while (row >= 0 && l.state.board[row][col]) row--;
    if (row < 0) return { error: 'Diese Spalte ist voll.' };
    const token = l.players.indexOf(uid) === 0 ? 'r' : 'y';
    l.state.board[row][col] = token; l.state.moves++;
    if (winAt(l.state.board, row, col, token)) { l.status = 'finished'; l.winnerId = uid; award(l, uid); }
    else if (l.state.moves === 42) { l.status = 'finished'; }
    else l.state.turn = l.players.find(x => x !== uid);
    l.updatedAt = Date.now(); saveDb(); emit(l); return { lobby: publicLobby(l) };
  }
  function rematch(uid, body) {
    const l = ownLobby(uid, clean(body.lobbyId, 80));
    if (!l || !l.players.includes(uid) || l.status !== 'finished') return { error: 'Keine Wiederholung möglich.' };
    l.status = l.players.length === 2 ? 'playing' : 'waiting'; l.winnerId = null;
    l.state = { board: Array.from({ length: 6 }, () => Array(7).fill('')), turn: l.players[0], moves: 0 };
    l.updatedAt = Date.now(); saveDb(); emit(l); return { lobby: publicLobby(l) };
  }
  function handle(uid, body) {
    const op = clean(body.op, 32);
    if (op === 'create') return create(uid, body);
    if (op === 'join') return join(uid, body, false);
    if (op === 'watch') return join(uid, body, true);
    if (op === 'leave') return leave(uid, body);
    if (op === 'connect4') return connect4(uid, body);
    if (op === 'rematch') return rematch(uid, body);
    if (op === 'list') return { lobbies: list(clean(body.roomId, 80)) };
    if (op === 'leaderboard') return { leaderboard: Object.entries(store().stats).map(([uid, s]) => ({ ...publicUser(uid), ...s })).sort((a, b) => b.points - a.points).slice(0, 100) };
    return { error: 'Unbekannte Spielaktion.' };
  }
  return { handle, list, publicLobby };
}
module.exports = { createGames, KINDS };
