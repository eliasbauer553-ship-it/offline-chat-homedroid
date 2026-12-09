// Verbindung zum Komuboard-Server: sendet Operationen, wendet fremde an, verbindet bei Abbruch neu.
const Ops = window.KomuOps;

export function createNet(handlers) {
  // handlers: onInit(msg), onRemoteOp(op, from), onAware(cid, s), onJoin(peer), onLeave(cid), onStatus(status), onMeta(name), onDeleted()
  let ws = null, boardId = null, closed = false, retry = 0, pingT = null, seq = 0, cid = null;
  const pending = Object.create(null);       // id -> Anzahl noch unbestätigter eigener Operationen
  const inflight = new Map();                // seq -> ids
  let queue = [];                            // Operationen, die offline entstanden sind
  let lastAw = null;

  const idsOf = (op, out = []) => {
    if (op.id) out.push(op.id); if (op.o && op.o.id) out.push(op.o.id); if (op.ids) out.push(...op.ids);
    if (op.ops) for (const s of op.ops) idsOf(s, out); return out;
  };
  const url = id => (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/komu-ws?board=' + encodeURIComponent(id);
  function connect() {
    if (closed) return;
    handlers.onStatus(retry ? 'reconnecting' : 'connecting');
    const sock = new WebSocket(url(boardId)); ws = sock;
    sock.onopen = () => { clearInterval(pingT); pingT = setInterval(() => raw({ t: 'ping' }), 20000); };
    sock.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'init') {
        retry = 0; cid = m.cid; for (const k in pending) delete pending[k]; inflight.clear();
        handlers.onInit(m);
        const q = queue; queue = [];
        for (const op of q) send(op, true);                // offline entstandene Änderungen nachreichen
        if (lastAw) raw({ t: 'aw', s: lastAw });
        handlers.onStatus('online');
      } else if (m.t === 'op') {
        if (m.from === cid && m.seq != null && inflight.has(m.seq)) {
          const ids = inflight.get(m.seq); inflight.delete(m.seq);
          for (const id of ids) if (pending[id]) pending[id]--;
          // eigene Bestätigung nur anwenden, wenn keine neuere eigene Änderung an denselben Objekten unterwegs ist
          if (ids.some(id => pending[id] > 0)) return;
          handlers.onRemoteOp(m.op, cid, true);
        } else handlers.onRemoteOp(m.op, m.from, false);
      } else if (m.t === 'fix') { for (const id in m.objects) delete pending[id]; handlers.onFix(m); }
      else if (m.t === 'aw') handlers.onAware(m.cid, m.s);
      else if (m.t === 'join') handlers.onJoin(m.peer);
      else if (m.t === 'leave') handlers.onLeave(m.cid);
      else if (m.t === 'meta') handlers.onMeta(m.name);
    };
    sock.onclose = ev => {
      clearInterval(pingT); if (ws !== sock) return;
      if (ev.code === 4004) { handlers.onDeleted(); return; }
      if (closed) return;
      handlers.onStatus('offline'); retry++;
      setTimeout(connect, Math.min(8000, 400 * Math.pow(1.7, retry)));
    };
    sock.onerror = () => { try { sock.close(); } catch {} };
  }
  function raw(o) { if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(o)); return true; } catch {} } return false; }
  function send(op, fromQueue) {
    const s = ++seq, ids = idsOf(op);
    if (raw({ t: 'op', op, seq: s })) { inflight.set(s, ids); for (const id of ids) pending[id] = (pending[id] || 0) + 1; }
    else if (!fromQueue || true) { if (queue.length < 800) queue.push(op); }
  }
  return {
    open(id) { closed = false; boardId = id; retry = 0; queue = []; lastAw = null; if (ws) { const o = ws; ws = null; try { o.close(); } catch {} } connect(); },
    close() { closed = true; if (ws) { const o = ws; ws = null; try { o.close(); } catch {} } clearInterval(pingT); },
    send,
    drop() { if (ws) try { ws.close(); } catch {} },
    aware(s) { lastAw = s; raw({ t: 'aw', s }); },
    get cid() { return cid; },
    get online() { return !!ws && ws.readyState === 1; },
  };
}
