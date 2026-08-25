import { WebSocketServer } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import { createClient } from '@supabase/supabase-js';

// ── Auth helper ───────────────────────────────────────────────────────────────
// Verifies a Supabase JWT. Returns uid on success, null on failure.
// Anonymous customer connections skip this (role=customer, no token needed).
let _sb = null;
function getSb() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) return null;
  if (!_sb) _sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
  return _sb;
}

async function verifyWsToken(token) {
  if (!token) return null;
  // Dev bypass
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
const rooms      = new Map(); // roomId → Set<WebSocket>
const history    = new Map(); // roomId → Message[]
const configs    = new Map(); // roomId → { script, model }
const roomMeta   = new Map(); // roomId → { uid, instanceId }
const lastActive = new Map(); // roomId → timestamp
const owners     = new Map(); // roomId → uid
const roomTickets = new Map(); // roomId → ticket (per-room door code for anonymous customers)
const aiReplyWindows = new Map(); // roomId → { count, start }

const MAX_HISTORY   = 500;
const MAX_MSG_BYTES = 64 * 1024; // 64 KB per message
const ROOM_TTL_MS   = 24 * 60 * 60 * 1000; // evict rooms idle for 24 h
const AI_REPLIES_PER_HOUR = parseInt(process.env.CHAT_AI_REPLIES_PER_HOUR) || 20;

// Periodic cleanup — evict stale rooms with no live connections
setInterval(() => {
  const cutoff = Date.now() - ROOM_TTL_MS;
  for (const [roomId, ts] of lastActive) {
    const hasLive = [...(rooms.get(roomId) || [])].some(ws => ws.readyState === 1);
    if (!hasLive && ts < cutoff) {
      rooms.delete(roomId);
      history.delete(roomId);
      configs.delete(roomId);
      roomMeta.delete(roomId);
      lastActive.delete(roomId);
      owners.delete(roomId);
      roomTickets.delete(roomId);
    }
  }
}, 60 * 60 * 1000);

// ── Server ────────────────────────────────────────────────────────────────────

export function attachChatServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/chat' });

  wss.on('connection', async (ws, req) => {
    const params     = new URL(req.url, 'http://x').searchParams;
    const roomId     = params.get('room') || uuidv4();
    const role       = params.get('role') === 'agent' ? 'agent' : 'customer';
    // Prefer Sec-WebSocket-Protocol header (stays out of URLs/proxy logs); keep query fallback
    const token      = (req.headers['sec-websocket-protocol'] || '').split(',')[0].trim() || params.get('token') || null;
    const instanceId = params.get('instanceId') || null;

    // Anonymous customers must present the room's ticket before they can read
    // history or send messages. Enforce this BEFORE joining the room.
    if (role === 'customer') {
      const ticket = req.headers['x-room-ticket'] || params.get('ticket');
      if (!ticket || roomTickets.get(roomId) !== ticket) {
        ws.close(4003, 'Forbidden');
        return;
      }
    }

    // Agent connections MUST authenticate
    if (role === 'agent') {
      const uid = await verifyWsToken(token);
      if (!uid) {
        ws.close(4001, 'Unauthorized');
        return;
      }
      ws.uid = uid;

      // Scope room ownership: the first authenticated agent to claim a room owns it
      if (owners.has(roomId) && owners.get(roomId) !== uid) {
        ws.close(4003, 'Forbidden');
        return;
      }
      if (!owners.has(roomId)) owners.set(roomId, uid);

      // If linking a room to an agent, verify the user owns that agent
      if (instanceId && !roomMeta.has(roomId)) {
        try {
          const { getAgentInstance } = await import('../data/store.js');
          const agent = await getAgentInstance(instanceId);
          if (agent?.uid === uid) {
            linkRoomToAgent(roomId, uid, instanceId);
          }
        } catch { /* non-fatal */ }
      }
    }

    ws.roomId = roomId;
    ws.role   = role;

    if (!rooms.has(roomId)) rooms.set(roomId, new Set());
    rooms.get(roomId).add(ws);
    lastActive.set(roomId, Date.now());

    ws.send(JSON.stringify({ type: 'history', messages: history.get(roomId) || [] }));

    ws.on('message', raw => {
      // Reject oversized messages
      if (raw.length > MAX_MSG_BYTES) {
        ws.send(JSON.stringify({ type: 'error', error: 'Message too large' }));
        return;
      }
      try { handleMessage(ws, JSON.parse(raw.toString())); }
      catch { ws.send(JSON.stringify({ type: 'error', error: 'Malformed message' })); }
    });

    ws.on('close', () => rooms.get(roomId)?.delete(ws));
  });

  return wss;
}

async function handleMessage(ws, msg) {
  const { roomId, role } = ws;
  lastActive.set(roomId, Date.now());

  // Only agent role can set the AI config (controls what prompt/model the AI uses)
  if (msg.type === 'config' && role === 'agent') {
    const script = typeof msg.script === 'string' ? msg.script.slice(0, 4000) : '';
    configs.set(roomId, { script, model: msg.model || 'claude-haiku-4-5' });
    return;
  }

  if (msg.type === 'message' && typeof msg.text === 'string' && msg.text.trim()) {
    const entry = { id: uuidv4(), role, text: msg.text.trim().slice(0, 4000), ts: new Date().toISOString() };
    append(roomId, entry);
    broadcast(roomId, { type: 'message', message: entry });

    if (role === 'customer') {
      const hasLiveAgent = [...(rooms.get(roomId) || [])].some(c => c.role === 'agent' && c.readyState === 1);
      if (!hasLiveAgent) await aiReply(roomId);
    }
  }
}

function aiThrottled(roomId) {
  const now = Date.now();
  const w = aiReplyWindows.get(roomId);
  if (!w || (now - w.start) >= 3600000) {
    aiReplyWindows.set(roomId, { count: 1, start: now });
    return false;
  }
  if (w.count >= AI_REPLIES_PER_HOUR) return true;
  w.count += 1;
  return false;
}

async function aiReply(roomId) {
  if (aiThrottled(roomId)) {
    broadcast(roomId, {
      type: 'message',
      message: { id: uuidv4(), role: 'agent', text: 'We are receiving a high volume of messages - please try again shortly.', ts: new Date().toISOString() },
    });
    return;
  }

  broadcast(roomId, { type: 'typing' });

  const msgs   = history.get(roomId) || [];
  const config = configs.get(roomId) || {};
  const meta   = roomMeta.get(roomId) || null;

  // Unlinked rooms (no agent/instance claimed) must not hit the platform AI keys
  if (!meta) {
    broadcast(roomId, {
      type: 'message',
      message: { id: uuidv4(), role: 'agent', text: 'Thanks for your message - someone will get back to you shortly.', ts: new Date().toISOString() },
    });
    return;
  }

  // The AI-node fallback below (used when the full agent workflow has no
  // reply) calls the model directly, bypassing runAgentWorkflow — so it
  // would otherwise dodge the payment gate entirely and generate unbilled
  // usage on the business owner's behalf. Check once, up front, for both
  // paths.
  if (meta?.uid) {
    const { getSubscription } = await import('../data/store.js');
    const sub = await getSubscription(meta.uid).catch(() => null);
    if (!sub?.hasPaymentMethod) {
      broadcast(roomId, {
        type: 'message',
        message: { id: uuidv4(), role: 'agent', text: 'Thanks for your message — someone will get back to you shortly.', ts: new Date().toISOString() },
      });
      return;
    }
  }

  const triggerPayload = {
    text:       msgs.at(-1)?.text || '',
    history:    msgs.slice(-10).map(m => `${m.role === 'agent' ? 'Agent' : 'Customer'}: ${m.text}`).join('\n'),
    chatRoomId: roomId,
    script:     config.script || '',
  };

  if (meta?.instanceId && meta?.uid) {
    try {
      const { getAgentInstance } = await import('../data/store.js');
      const { getAllCredentials } = await import('../data/credentials.js');
      const { runAgentWorkflow }  = await import('./executor.js');

      const agent = await getAgentInstance(meta.instanceId);
      if (agent?.status === 'active') {
        const credentials = await getAllCredentials(meta.uid);
        const result = await runAgentWorkflow(agent, triggerPayload, credentials);
        const aiStep = [...(result.steps || [])].reverse().find(s => s.type === 'ai' && s.output?.text);
        if (aiStep?.output?.text) {
          const reply = { id: uuidv4(), role: 'agent', text: aiStep.output.text, ts: new Date().toISOString() };
          append(roomId, reply);
          broadcast(roomId, { type: 'message', message: reply });
          return;
        }
      }
    } catch (err) {
      console.error('[chat] Full workflow failed, falling back to direct AI:', err.message);
    }
  }

  const { runAiNode } = await import('./integrations.js');
  const node = {
    id: 'chat-ai', type: 'ai', label: 'Chat Response',
    config: { script: config.script, model: config.model },
    promptType: 'chat_response',
  };

  try {
    const result = await runAiNode(node, { triggerPayload }, {});
    if (meta?.uid) {
      const { logUsage } = await import('../data/usage.js');
      await logUsage({ uid: meta.uid, instanceId: meta.instanceId, agentId: 'chat', agentTitle: 'Chat Response', pricePerRun: 0, success: true }).catch(() => {});
    }
    const reply  = { id: uuidv4(), role: 'agent', text: result.text, ts: new Date().toISOString() };
    append(roomId, reply);
    broadcast(roomId, { type: 'message', message: reply });
  } catch {
    broadcast(roomId, {
      type: 'message',
      message: { id: uuidv4(), role: 'agent', text: 'One moment — let me check that for you.', ts: new Date().toISOString() },
    });
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function append(roomId, message) {
  const msgs = history.get(roomId) || [];
  msgs.push(message);
  // Cap history to prevent unbounded memory growth
  if (msgs.length > MAX_HISTORY) msgs.splice(0, msgs.length - MAX_HISTORY);
  history.set(roomId, msgs);
}

function broadcast(roomId, data) {
  const json = JSON.stringify(data);
  for (const ws of (rooms.get(roomId) || [])) {
    if (ws.readyState === 1) ws.send(json);
  }
}

// ── Public API ────────────────────────────────────────────────────────────────
// Every REST-reachable accessor below is scoped to the caller's own uid via
// roomMeta — without this, any authenticated user could read or write into
// any other tenant's chat rooms (they're plain UUIDs, not per-user secrets).

export function createRoom(uid) {
  const roomId = uuidv4();
  owners.set(roomId, uid);
  const ticket = uuidv4();
  roomTickets.set(roomId, ticket);
  return { roomId, ticket };
}

export function getRoomTicket(roomId) {
  return roomTickets.get(roomId);
}

export function getRoomOwner(roomId) {
  return owners.get(roomId);
}

export function getRoomHistory(roomId, uid) {
  if (owners.get(roomId) !== uid) return null;
  return history.get(roomId) || [];
}

export function sendToRoom(roomId, uid, message) {
  // Establish ownership on first write (matches the create-room flow, and
  // lets a workflow's own SMS-fallback push into a room it hasn't explicitly
  // /link'd yet) — but once a room has an owner, only that uid can write.
  const owner = owners.get(roomId);
  if (owner && owner !== uid) return null; // owned by another tenant
  if (!owner) owners.set(roomId, uid);     // claim if unowned (integration fallback)
  const entry = { id: uuidv4(), role: 'agent', text: message, ts: new Date().toISOString() };
  append(roomId, entry);
  broadcast(roomId, { type: 'message', message: entry });
  return entry;
}

// First link wins — a room can't be reassigned to a different agent/owner
// once linked, whether the link came from this REST call or the WebSocket
// path above. Returns false if the room was already linked to someone else.
export function linkRoomToAgent(roomId, uid, instanceId) {
  // Check BOTH ownership maps: rooms created via createRoom / claimed by an
  // integration push only live in `owners`, while previously-linked rooms live
  // in `roomMeta`. A different tenant must never be able to claim or relink.
  const owner = owners.get(roomId);
  const meta  = roomMeta.get(roomId);
  if ((owner && owner !== uid) || (meta && meta.uid !== uid)) return false;
  if (meta?.instanceId && meta.instanceId !== instanceId) return false;
  owners.set(roomId, uid);
  roomMeta.set(roomId, { uid, instanceId });
  if (!roomTickets.has(roomId)) roomTickets.set(roomId, uuidv4());
  return true;
}

export function listRooms(uid) {
  return [...history.keys()].filter(roomId => owners.get(roomId) === uid).map(roomId => ({
    roomId,
    messages:     history.get(roomId)?.length || 0,
    lastMessage:  history.get(roomId)?.at(-1)?.text?.slice(0, 60) || '',
    lastActivity: history.get(roomId)?.at(-1)?.ts || null,
    online:       [...(rooms.get(roomId) || [])].filter(ws => ws.readyState === 1).length,
  }));
}
