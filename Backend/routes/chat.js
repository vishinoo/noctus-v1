/**
 * REST routes for the in-house chat system.
 *
 * Real-time messaging runs over WebSocket (engine/chat.js).
 * These routes let the agent dashboard list conversations,
 * fetch history, and send messages without holding a WebSocket open.
 *
 * Routes:
 *   GET  /api/chat/rooms              — list all rooms with last message preview
 *   GET  /api/chat/rooms/:roomId      — full message history for one room
 *   POST /api/chat/rooms/:roomId/send — send a message as the agent (server-side push)
 *   POST /api/chat/rooms              — create a fresh room ID to share with a customer
 */

import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { getAgentInstance } from '../data/store.js';
import { createRoom, getRoomHistory, sendToRoom, listRooms, linkRoomToAgent, getRoomOwner, getRoomTicket } from '../engine/chat.js';

export const chatRoutes = Router();

chatRoutes.use(verifyToken);

chatRoutes.get('/rooms', (req, res) => {
res.json(listRooms(req.user.uid).map(r => ({ ...r, ticket: getRoomTicket(r.roomId) })));
});

chatRoutes.get('/rooms/:roomId', (req, res) => {
  const msgs = getRoomHistory(req.params.roomId, req.user.uid);
  if (msgs === null) return res.status(404).json({ error: 'Not found' });
res.json({ roomId: req.params.roomId, ticket: getRoomTicket(req.params.roomId), messages: msgs });
});

chatRoutes.post('/rooms/:roomId/send', (req, res) => {
  const { text } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'text is required' });
  const msg = sendToRoom(req.params.roomId, req.user.uid, text.trim());
  if (!msg) return res.status(404).json({ error: 'Not found' });
  res.json(msg);
});

// Create a room pre-linked to an agent instance so the widget fires the full workflow
chatRoutes.post('/rooms/:roomId/link', async (req, res) => {
  const { instanceId } = req.body;
  if (!instanceId) return res.status(400).json({ error: 'instanceId is required' });
  const agent = await getAgentInstance(instanceId);
if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Agent not found' });
  const owner = getRoomOwner(req.params.roomId);
  if (owner && owner !== req.user.uid) return res.status(404).json({ error: 'Not found' });
  const linked = linkRoomToAgent(req.params.roomId, req.user.uid, instanceId);
  if (!linked) return res.status(409).json({ error: 'Room is already linked to a different agent' });
  res.json({ ok: true, roomId: req.params.roomId, ticket: getRoomTicket(req.params.roomId), instanceId });
});

// Returns a fresh room ID for sharing with a customer (no WebSocket connection needed yet)
chatRoutes.post('/rooms', (req, res) => {
  res.json(createRoom(req.user.uid));
});
