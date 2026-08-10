import { WebSocketServer } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import { createClient } from '@supabase/supabase-js';

// ── Auth helper ───────────────────────────────────────────────────────────────
let _sb = null;
function getSb() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) return null;
  if (!_sb) _sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
  return _sb;
}

async function verifyWsToken(token) {
  if (!token) return null;
  if (process.env.NODE_ENV !== 'production' && token === 'dev-token') return 'dev-user-123';
  const sb = getSb();
  if (!sb) return null;
  try {
    const { data: { user }, error } = await sb.auth.getUser(token);
    return (error || !user) ? null : user.id;
  } catch {
    return null;
  }
}

// ── In-memory state ───────────────────────────────────────────────────────────
// rooms: roomId → { caller, callee, startedAt, endedAt, lastActive }
const rooms = new Map();

const MAX_MSG_BYTES  = 8 * 1024;  // 8 KB — SDP/ICE candidates are small
const ROOM_TTL_MS    = 4 * 60 * 60 * 1000; // clean up rooms idle 4 h

// Periodic cleanup
setInterval(() => {
  const cutoff = Date.now() - ROOM_TTL_MS;
  for (const [roomId, r] of rooms) {
    const hasLive = r.caller?.readyState === 1 || r.callee?.readyState === 1;
    if (!hasLive && (r.lastActive || 0) < cutoff) rooms.delete(roomId);
  }
}, 60 * 60 * 1000);

// ── Server ────────────────────────────────────────────────────────────────────

export function attachCallsServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/calls' });

  wss.on('connection', async (ws, req) => {
    const params = new URL(req.url, 'http://x').searchParams;
    const roomId = params.get('room') || uuidv4();
    const role   = params.get('role') === 'callee' ? 'callee' : 'caller';
    const token  = params.get('token') || null;

    // Caller (agent initiating the call) must authenticate.
    // Callee (customer browser) is anonymous — room ID is the shared secret.
    if (role === 'caller') {
      const uid = await verifyWsToken(token);
      if (!uid) {
        ws.close(4001, 'Unauthorized');
        return;
      }
      ws.uid = uid;
    }

    ws.roomId = roomId;
    ws.role   = role;

    const room = rooms.get(roomId) || { caller: null, callee: null, startedAt: null, endedAt: null, lastActive: Date.now() };
    room[role] = ws;
    room.lastActive = Date.now();
    rooms.set(roomId, room);

    ws.send(JSON.stringify({ type: 'status', status: room.caller && room.callee ? 'connected' : 'waiting' }));

    if (room.caller && room.callee) {
      room.caller.send(JSON.stringify({ type: 'status', status: 'connected' }));
      room.callee.send(JSON.stringify({ type: 'status', status: 'connected' }));
      room.startedAt = new Date().toISOString();
    }

    ws.on('message', raw => {
      if (raw.length > MAX_MSG_BYTES) {
        ws.send(JSON.stringify({ type: 'error', error: 'Message too large' }));
        return;
      }
      const r = rooms.get(ws.roomId);
      if (r) r.lastActive = Date.now();
      try { relay(ws, JSON.parse(raw.toString())); }
      catch { ws.send(JSON.stringify({ type: 'error', error: 'Malformed message' })); }
    });

    ws.on('close', () => {
      const r = rooms.get(roomId);
      if (!r) return;
      r[role] = null;
      const peer = role === 'caller' ? r.callee : r.caller;
      if (peer?.readyState === 1) peer.send(JSON.stringify({ type: 'hangup' }));
      r.endedAt = new Date().toISOString();
    });
  });

  return wss;
}

function relay(ws, msg) {
  const room = rooms.get(ws.roomId);
  if (!room) return;
  const peer = ws.role === 'caller' ? room.callee : room.caller;

  const allowed = ['offer', 'answer', 'ice', 'hangup'];
  if (!allowed.includes(msg.type)) return;

  if (peer?.readyState === 1) {
    peer.send(JSON.stringify(msg));
  } else {
    ws.send(JSON.stringify({ type: 'status', status: 'waiting' }));
  }

  if (msg.type === 'hangup') {
    const r = rooms.get(ws.roomId);
    if (r) r.endedAt = new Date().toISOString();
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

export function getRoomStatus(roomId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  return {
    roomId,
    callerOnline: room.caller?.readyState === 1,
    calleeOnline: room.callee?.readyState === 1,
    startedAt:    room.startedAt,
    endedAt:      room.endedAt,
  };
}

export function listActiveCalls() {
  return [...rooms.entries()]
    .filter(([, r]) => r.caller?.readyState === 1 || r.callee?.readyState === 1)
    .map(([roomId, r]) => ({
      roomId,
      callerOnline: r.caller?.readyState === 1,
      calleeOnline: r.callee?.readyState === 1,
      startedAt:    r.startedAt,
    }));
}

export function createCallRoom() {
  const roomId = uuidv4();
  rooms.set(roomId, { caller: null, callee: null, startedAt: null, endedAt: null, lastActive: Date.now() });
  return roomId;
}
