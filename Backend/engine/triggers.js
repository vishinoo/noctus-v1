/**
 * Trigger system — two types:
 *
 * 1. WEBHOOK TRIGGERS: Express routes that external services POST to.
 *    - Twilio: missed calls, incoming SMS
 *    - Shopify: order events
 *    - Generic webhook for any service
 *
 * 2. CRON TRIGGERS: node-cron jobs that fire scheduled agents.
 *    - Daily schedule (e.g. Competitor Monitor, Inventory Check)
 *    - Weekly schedule (e.g. Data Reporter)
 *    - Hourly check (e.g. Appointment Reminders)
 */

import { Router } from 'express';
import cron from 'node-cron';
import crypto from 'crypto';
import twilio from 'twilio';
import Stripe from 'stripe';
import axios from 'axios';
import { google } from 'googleapis';
import { getUserByTwilioNumber, getActiveAgentsByTriggerType, getUserAgents, getUserByEmail } from '../data/store.js';
import { getAllCredentials } from '../data/credentials.js';
import { readMemory, writeMemory } from '../data/memory.js';
import { runAgentWorkflow } from './executor.js';
import { buildSheetsAuth, extractSpreadsheetId } from './integrations.js';
import { safeErrorMessage } from '../lib/errors.js';

// ── Shopify HMAC verification ─────────────────────────────────────────────────
function verifyShopifyHmac(rawBody, hmacHeader) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET;
  if (!secret || !hmacHeader) return false;
  const digest = crypto.createHmac('sha256', secret).update(rawBody).digest('base64');
  try {
    return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmacHeader));
  } catch {
    return false;
  }
}

// ── Telnyx webhook signature verification ─────────────────────────────────────
// TELNYX ED25519 WEBHOOK SPEC:
//   - Headers: telnyx-signature-ed25519 (Base64-encoded Ed25519 signature),
//              telnyx-timestamp (Unix seconds).
//   - Signed payload = string(timestamp) + '|' + rawBody (exact raw JSON body bytes as a UTF-8 string).
//   - Public key is a RAW base64 Ed25519 public key from Telnyx Mission Control (env TELNYX_PUBLIC_KEY).
//   - Verify: crypto.verify(null, Buffer.from(payload, 'utf8'),
//                          Buffer.from(publicKeyBase64, 'base64'),
//                          Buffer.from(signatureBase64, 'base64')).
//   - NOTE: the Ed25519 key MUST be wrapped as a JWK KeyObject (crypto.createPublicKey)
//           because Node's crypto.verify rejects raw Ed25519 key buffers with
//           "DECODER routines::unsupported"; only a JWK-built KeyObject verifies true.
function buildTelnyxKey(pubKeyB64) {
  try {
    const x = pubKeyB64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    return crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' });
  } catch (_) {}
  try { return crypto.createPublicKey(Buffer.from(pubKeyB64, 'base64')); } catch (_) {}
  try { return crypto.createPublicKey(pubKeyB64); } catch (_) {}
  return null;
}

function verifyTelnyxSignature(req) {
  const pubKeyB64 = process.env.TELNYX_PUBLIC_KEY || process.env.TELNYX_WEBHOOK_PUBLIC_KEY;
  if (!pubKeyB64) return (process.env.NODE_ENV === 'production') ? false : true;
  const signature = req.headers['telnyx-signature-ed25519']; const timestamp = req.headers['telnyx-timestamp']; if (!signature || !timestamp) return false;
  const ts = parseInt(timestamp, 10); if (Number.isNaN(ts) || Math.abs(Date.now()/1000 - ts) > 300) return false;   // 5-min replay window
  const rawBody = req.rawBody != null ? (Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : String(req.rawBody)) : JSON.stringify(req.body);
  try {
    const payload = Buffer.from(timestamp + '|' + rawBody, 'utf8');
    const key = buildTelnyxKey(pubKeyB64);
    if (!key) return false;
    return crypto.verify(null, payload, key, Buffer.from(signature, 'base64'));
  } catch { return false; }
}

// ── Twilio webhook signature verification ────────────────────────────────────
// Fail-closed: if TWILIO_AUTH_TOKEN is missing in production, reject; only
// allow unvalidated requests when NODE_ENV is not production.
function verifyTwilioRequest(req) {
  if (!process.env.TWILIO_AUTH_TOKEN) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[webhooks] TWILIO_AUTH_TOKEN missing in production - rejecting Twilio webhook');
      return false;
    }
    console.warn('[webhooks] TWILIO_AUTH_TOKEN missing - allowing only because NODE_ENV is not production');
    return true;
  }
  const signature = req.headers['x-twilio-signature'];
  const baseUrl = (process.env.BACKEND_URL || '').replace(/\/+$/, '') || (req.protocol + '://' + req.get('host'));
  const twilioUrl = baseUrl + req.originalUrl;
  try { return twilio.validateRequest(process.env.TWILIO_AUTH_TOKEN, signature, twilioUrl, req.body); }
  catch { return false; }
}

// A single cron tick or webhook delivery can match several agents owned by
// the same user (e.g. two different cart-abandonment agents) — this scopes
// a fresh per-uid cache to one fan-out pass so it's never reused across
// separate trigger firings (which could otherwise serve stale credentials
// after a disconnect/reconnect).
function credentialsCache() {
  const cache = new Map();
  return async uid => {
    if (!cache.has(uid)) cache.set(uid, await getAllCredentials(uid));
    return cache.get(uid);
  };
}

export const triggerRoutes = Router();

// ---- TWILIO WEBHOOK: MISSED CALL ----
// Configure in Twilio console: Voice -> Phone Number -> "A call comes in" -> Webhook
// URL: https://your-domain.com/triggers/twilio/call

triggerRoutes.post('/twilio/call', async (req, res) => {
  // Validate the request came from Twilio
  if (!verifyTwilioRequest(req)) return res.status(403).type('text/xml').send('<Response><Reject/></Response>');

  const {
    CallStatus,
    From: callerNumber,
    To: receiverNumber,
    CallSid,
    Direction,
  } = req.body;

  // Always respond to Twilio quickly with empty TwiML
  res.type('text/xml').send('<Response></Response>');

  // Only fire the agent on missed/no-answer calls
  if (!['no-answer', 'busy', 'failed', 'canceled'].includes(CallStatus)) return;

  try {
    const uid = await getUserByTwilioNumber(receiverNumber);
    if (!uid) {
      console.log(`[triggers] Received call to ${receiverNumber} but no user found — check phoneIndex`);
      return;
    }

    const agents = await getUserAgents(uid);
    const credentials = await getAllCredentials(uid);

    // Find agents whose trigger node is typed for missed calls.
    const matchingAgents = agents.filter(a => {
      if (a.status !== 'active') return false;
      const triggerNode = a.workflow?.nodes?.find(n => n.type === 'trigger');
      if (!triggerNode) return false;
      return triggerNode.triggerType === 'missed_call'
        || (!triggerNode.triggerType && (
          triggerNode.label.toLowerCase().includes('missed call') ||
          triggerNode.label.toLowerCase().includes('call')
        ));
    });

    const payload = { callerNumber, receiverNumber, CallSid, CallStatus, Direction };

    for (const agent of matchingAgents) {
      console.log(`[triggers] Firing agent "${agent.title}" for missed call from ${callerNumber}`);
      runAgentWorkflow(agent, payload, credentials).catch(err =>
        console.error(`[triggers] Agent ${agent.instanceId} failed:`, err.message)
      );
    }
  } catch (err) {
    console.error('[triggers] Twilio call handler error:', err.message);
  }
});

// ---- TWILIO WEBHOOK: INCOMING SMS ----
// URL: https://your-domain.com/triggers/twilio/sms

triggerRoutes.post('/twilio/sms', async (req, res) => {
  if (!verifyTwilioRequest(req)) return res.status(403).type('text/xml').send('<Response></Response>');

  const { From: senderNumber, To: receiverNumber, Body: messageBody, MessageSid } = req.body;
  res.type('text/xml').send('<Response></Response>');

  try {
    const uid = await getUserByTwilioNumber(receiverNumber);
    if (!uid) return;

    const agents = await getUserAgents(uid);
    const credentials = await getAllCredentials(uid);
    const payload = { senderNumber, receiverNumber, messageBody, MessageSid, text: messageBody };

    const matchingAgents = agents.filter(a => {
      if (a.status !== 'active') return false;
      const triggerNode = a.workflow?.nodes?.find(n => n.type === 'trigger');
      if (!triggerNode) return false;
      return triggerNode.triggerType === 'inbound_message'
        || (!triggerNode.triggerType && triggerNode.label.toLowerCase().includes('sms'));
    });

    for (const agent of matchingAgents) {
      runAgentWorkflow(agent, payload, credentials).catch(err =>
        console.error(`[triggers] SMS agent ${agent.instanceId} failed:`, err.message)
      );
    }
  } catch (err) {
    console.error('[triggers] Twilio SMS handler error:', err.message);
  }
});

// ---- TELNYX WEBHOOK: INCOMING CALL ----
// Configure in Telnyx Mission Control: Numbers → Your Number → Voice Settings → Webhook URL
// URL: https://your-domain.com/triggers/telnyx/call

triggerRoutes.post('/telnyx/call', async (req, res) => {
  if (!verifyTelnyxSignature(req)) return res.sendStatus(403);
  res.sendStatus(200);

  const event = req.body?.data;
  if (!event || event.event_type !== 'call.initiated') return;

  const { from: callerNumber, to: receiverNumber, call_control_id, direction } = event.payload || {};
  if (direction !== 'inbound' || !callerNumber || !receiverNumber) return;

  try {
    const uid = await getUserByTwilioNumber(receiverNumber);
    if (!uid) {
      console.log(`[triggers/telnyx] No user mapped to number ${receiverNumber}`);
      return;
    }

    const agents      = await getUserAgents(uid);
    const credentials = await getAllCredentials(uid);
    const payload     = { callerNumber, receiverNumber, callId: call_control_id, CallStatus: 'no-answer', Direction: direction };

    const matchingAgents = agents.filter(a => {
      if (a.status !== 'active') return false;
      const triggerNode = a.workflow?.nodes?.find(n => n.type === 'trigger');
      if (!triggerNode) return false;
      return triggerNode.triggerType === 'missed_call'
        || (!triggerNode.triggerType && (
          triggerNode.label.toLowerCase().includes('missed call') ||
          triggerNode.label.toLowerCase().includes('call')
        ));
    });

    for (const agent of matchingAgents) {
      console.log(`[triggers/telnyx] Firing agent "${agent.title}" for call from ${callerNumber}`);
      runAgentWorkflow(agent, payload, credentials).catch(err =>
        console.error(`[triggers/telnyx] Agent ${agent.instanceId} failed:`, err.message)
      );
    }
  } catch (err) {
    console.error('[triggers/telnyx] Call handler error:', err.message);
  }
});

// ---- TELNYX WEBHOOK: INCOMING SMS ----
// URL: https://your-domain.com/triggers/telnyx/sms

triggerRoutes.post('/telnyx/sms', async (req, res) => {
  if (!verifyTelnyxSignature(req)) return res.sendStatus(403);
  res.sendStatus(200);

  const event = req.body?.data;
  if (!event || event.event_type !== 'message.received') return;

  const p              = event.payload || {};
  const senderNumber   = p.from?.phone_number;
  const receiverNumber = p.to?.[0]?.phone_number;
  const messageBody    = p.text;
  const MessageSid     = p.id;

  if (!senderNumber || !receiverNumber) return;

  try {
    const uid = await getUserByTwilioNumber(receiverNumber);
    if (!uid) return;

    const agents      = await getUserAgents(uid);
    const credentials = await getAllCredentials(uid);
    const payload     = { senderNumber, receiverNumber, messageBody, MessageSid, text: messageBody };

    const matchingAgents = agents.filter(a => {
      if (a.status !== 'active') return false;
      const triggerNode = a.workflow?.nodes?.find(n => n.type === 'trigger');
      if (!triggerNode) return false;
      return triggerNode.triggerType === 'inbound_message'
        || (!triggerNode.triggerType && triggerNode.label.toLowerCase().includes('sms'));
    });

    for (const agent of matchingAgents) {
      runAgentWorkflow(agent, payload, credentials).catch(err =>
        console.error(`[triggers/telnyx] SMS agent ${agent.instanceId} failed:`, err.message)
      );
    }
  } catch (err) {
    console.error('[triggers/telnyx] SMS handler error:', err.message);
  }
});

// ---- SHOPIFY WEBHOOK ----
// Register in Shopify admin for: orders/fulfilled, orders/paid, carts/update

triggerRoutes.post('/shopify', async (req, res) => {
  // Verify HMAC signature using raw body captured before JSON parsing
  const hmacHeader = req.headers['x-shopify-hmac-sha256'];
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body));
  if (!verifyShopifyHmac(rawBody, hmacHeader)) return res.sendStatus(403);

  const topic = req.headers['x-shopify-topic'];
  const shopDomain = req.headers['x-shopify-shop-domain'];
  res.sendStatus(200);

  if (!topic || !shopDomain) return;

  try {
    // Find user by shopDomain
    // In a full implementation, you'd index users by shopDomain.
    // For now, find users who have ecommerce_platform creds with this shop domain.
    const triggerTypeMap = {
      'orders/fulfilled': 'shopify_order_delivered',
      'orders/paid': 'shopify_order_paid',
      'carts/update': 'shopify_cart_abandoned',
    };

    const triggerType = triggerTypeMap[topic];
    if (!triggerType) return;

    const agents = await getActiveAgentsByTriggerType(triggerType);
    const payload = { ...req.body, shopDomain, topic };
    const getCreds = credentialsCache();

    for (const agent of agents) {
      const credentials = await getCreds(agent.uid);
      // Verify this agent belongs to the shop that fired the webhook
      if (credentials.ecommerce_platform?.shopDomain !== shopDomain) continue;
      runAgentWorkflow(agent, payload, credentials).catch(err =>
        console.error(`[triggers] Shopify agent failed:`, err.message)
      );
    }
  } catch (err) {
    console.error('[triggers] Shopify webhook error:', err.message);
  }
});

// ---- GENERIC WEBHOOK (for n8n-imported or custom agents) ----
// POST /triggers/webhook/:instanceId
// Requires Bearer token matching the agent's webhookSecret (set at install time).

triggerRoutes.post('/webhook/:instanceId', async (req, res) => {
  const { instanceId } = req.params;

  try {
    const { getAgentInstance } = await import('../data/store.js');
    const agent = await getAgentInstance(instanceId);

    if (!agent || agent.status !== 'active') {
      return res.status(404).json({ error: 'Agent not found or not active' });
    }

    // Deny-by-default, header-only auth: no secret configured → reject;
    // token accepted ONLY via Authorization: Bearer header, never ?token= query.
    if (!agent.webhookSecret) {
      return res.status(403).json({ error: 'Webhook not configured for this agent' });
    }
    const authHeader = req.headers.authorization || '';
    const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!provided) return res.status(401).json({ error: 'Missing webhook token' });
    const tokenValid = (() => {
      try {
        if (Buffer.byteLength(provided) !== Buffer.byteLength(agent.webhookSecret)) return false;
        return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(agent.webhookSecret));
      } catch { return false; }
    })();
    if (!tokenValid) return res.status(403).json({ error: 'Invalid webhook token' });

    const credentials = await getAllCredentials(agent.uid);
    res.json({ received: true, executionId: `pending_${Date.now()}` });

    runAgentWorkflow(agent, req.body, credentials).catch(err =>
      console.error(`[triggers] Webhook agent ${instanceId} failed:`, err.message)
    );
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ---- INBOUND EMAIL WEBHOOK ----
// Accepts parsed email from Mailgun, SendGrid, Postmark, or any provider that POSTs to a URL.
// Configure your provider's inbound routing to POST to: /triggers/email/inbound
// Agents opt-in by setting triggerType: 'email_received' on their trigger node
// (the value the Node Editor's "Email received (Gmail)" option and every
// built-in email-triggered agent template actually use).

triggerRoutes.post('/email/inbound', async (req, res) => {
  // ── 1. Signature verification (BEFORE responding) ──────────────────────────
  const genericSecret = process.env.INBOUND_EMAIL_WEBHOOK_SECRET;
  const mailgunKey    = process.env.MAILGUN_WEBHOOK_SIGNING_KEY;

  if (!genericSecret && !mailgunKey) {
    return res.status(403).json({ error: 'inbound email verification not configured' });
  }

  const raw = req.rawBody ? Buffer.from(req.rawBody).toString('utf8') : JSON.stringify(req.body);

  let verified = false;

  // (a) Generic HMAC-SHA256 hex of the raw body via x-noctus-signature header
  if (genericSecret) {
    const signature = req.headers['x-noctus-signature'];
    if (signature) {
      const hmac = crypto.createHmac('sha256', genericSecret).update(raw).digest('hex');
      try {
        if (crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(signature))) verified = true;
      } catch { /* length mismatch → not verified */ }
    }
  }

  // (b) Mailgun: x-mailgun-signature is "signature,timestamp,token";
  //     signature = HMAC-SHA256 hex of (timestamp + token) keyed by signing key.
  if (mailgunKey && !verified) {
    const header = req.headers['x-mailgun-signature'];
    if (header) {
      const parts = String(header).split(',');
      if (parts.length === 3) {
        const [signature, timestamp, token] = parts;
        const hmac = crypto.createHmac('sha256', mailgunKey).update(`${timestamp}${token}`).digest('hex');
        const ts = parseInt(timestamp, 10);
        const freshEnough = !Number.isNaN(ts) && Math.abs(Date.now() / 1000 - ts) <= 300;
        if (freshEnough) {
          try {
            if (crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(signature))) verified = true;
          } catch { /* length mismatch → not verified */ }
        }
      }
    }
  }

  if (!verified) {
    return res.status(403).json({ error: 'invalid signature' });
  }

  // ── 2. Acknowledge only after verification passes ───────────────────────────
  res.sendStatus(200);

  // ── 3. Recipient scoping (route to the recipient's own agents only) ─────────
  const recipient  = req.body.recipient || req.body.to || req.body.To || '';
  const addrMatch  = recipient.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+.[a-zA-Z]{2,}/);
  if (!addrMatch) return; // drop — no parseable recipient address
  const address = addrMatch[0];

  // Normalize fields across email providers (Mailgun/SendGrid/Postmark use different key names)
  const from    = req.body.from    || req.body.sender    || req.body.From    || '';
  const to      = req.body.to      || req.body.To        || req.body.recipient || '';
  const subject = req.body.subject || req.body.Subject   || '';
  const body    = req.body.text    || req.body['body-plain'] || req.body.plain || req.body.body || '';
  const html    = req.body.html    || req.body['body-html']  || '';

  if (!from) return;

  try {
    const user = await getUserByEmail(address);
    if (!user) return; // drop — no user mapped to this recipient

    const agents      = await getUserAgents(user.uid);
    const credentials = await getAllCredentials(user.uid);

    const payload = {
      from, to, subject, body, html,
      text: body,              // alias so {{text}} works in script nodes
      senderEmail: from,
      receivedAt: new Date().toISOString(),
    };

    // Fire only THIS user's active email_received agents (not every tenant's).
    const matchingAgents = agents.filter(a => {
      if (a.status !== 'active') return false;
      const triggerNode = a.workflow?.nodes?.find(n => n.type === 'trigger');
      if (!triggerNode) return false;
      return triggerNode.triggerType === 'email_received'
        || (!triggerNode.triggerType && triggerNode.label?.toLowerCase().includes('email'));
    });

    for (const agent of matchingAgents) {
      runAgentWorkflow(agent, payload, credentials).catch(err =>
        console.error(`[triggers] Email inbound agent ${agent.instanceId} failed:`, err.message)
      );
    }
  } catch (err) {
    console.error('[triggers] Email inbound handler error:', err.message);
  }
});

// ---- CRON TRIGGER SCHEDULER ----

export function startCronTriggers() {
  console.log('[triggers] Starting cron scheduler...');

  // ── Startup warnings for missing webhook secrets ──────────────────────────────
  if (!process.env.TWILIO_AUTH_TOKEN) {
    console.warn('[webhooks] Missing TWILIO_AUTH_TOKEN — endpoint will fail-open');
  }
  if (!process.env.TELNYX_PUBLIC_KEY) {
    console.warn('[webhooks] Missing TELNYX_PUBLIC_KEY — endpoint will refuse');
  }
  if (!process.env.INBOUND_EMAIL_WEBHOOK_SECRET) {
    console.warn('[webhooks] Missing INBOUND_EMAIL_WEBHOOK_SECRET — endpoint will refuse unverified requests');
  }
  if (!process.env.MAILGUN_WEBHOOK_SIGNING_KEY) {
    console.warn('[webhooks] Missing MAILGUN_WEBHOOK_SIGNING_KEY — endpoint will refuse unverified requests');
  }

  // Every hour: appointment reminder agents
  cron.schedule('0 * * * *', () => fireCronTrigger('cron_hourly', {
    triggerType: 'cron_hourly',
    windowHours: 24,
    firedAt: new Date().toISOString(),
  }));

  // Every day at 8am: competitor monitor and similar daily agents
  cron.schedule('0 8 * * *', () => fireCronTrigger('cron_daily', {
    triggerType: 'cron_daily',
    firedAt: new Date().toISOString(),
  }));

  // Every day at 9am: inventory check agents
  cron.schedule('0 9 * * *', () => fireCronTrigger('cron_daily_check', {
    triggerType: 'cron_daily_check',
    firedAt: new Date().toISOString(),
  }));

  // Every Monday at 8am: weekly data reporter agents
  cron.schedule('0 8 * * 1', () => fireCronTrigger('cron_weekly', {
    triggerType: 'cron_weekly',
    firedAt: new Date().toISOString(),
    weekOf: new Date().toISOString(),
  }));

  // Every day at 10am: social scheduler agents
  cron.schedule('0 10 * * *', () => fireCronTrigger('cron_daily_schedule', {
    triggerType: 'cron_daily_schedule',
    firedAt: new Date().toISOString(),
  }));

  // 1st of each month at 9am: cash flow reports, monthly finance agents
  cron.schedule('0 9 1 * *', () => fireCronTrigger('cron_monthly', {
    triggerType: 'cron_monthly',
    firedAt: new Date().toISOString(),
    month: new Date().toLocaleString('default', { month: 'long', year: 'numeric' }),
    period: new Date().toLocaleString('default', { month: 'long', year: 'numeric' }),
  }));

  // Every Wednesday at 8am: mid-week review agents (pipeline reports, KPI checks)
  cron.schedule('0 8 * * 3', () => fireCronTrigger('cron_midweek', {
    triggerType: 'cron_midweek',
    firedAt: new Date().toISOString(),
  }));

  // Every 10 minutes: poll for events with no native push webhook —
  // Sheets row additions, Stripe payments, HubSpot deal/contact changes.
  cron.schedule('*/10 * * * *', () => {
    pollSheetsRowAdded().catch(err => console.error('[triggers/poll] Sheets poller crashed:', err.message));
    pollStripePayments().catch(err => console.error('[triggers/poll] Stripe poller crashed:', err.message));
    pollHubspotDeals().catch(err => console.error('[triggers/poll] HubSpot deal poller crashed:', err.message));
    pollHubspotContacts().catch(err => console.error('[triggers/poll] HubSpot contact poller crashed:', err.message));
  });

  console.log('[triggers] Cron jobs registered: hourly, daily (8am/9am/10am), weekly (Mon 8am), midweek (Wed 8am), monthly (1st 9am), event poller (every 10min)');
}

async function fireCronTrigger(triggerType, payload) {
  console.log(`[triggers] Cron firing: "${triggerType}"`);
  try {
    const agents = await getActiveAgentsByTriggerType(triggerType);
    console.log(`[triggers] Found ${agents.length} agents for "${triggerType}"`);

    const getCreds = credentialsCache();
    for (const agent of agents) {
      try {
        const credentials = await getCreds(agent.uid);
        const result = await runAgentWorkflow(agent, payload, credentials);
        console.log(`[triggers] Agent "${agent.title}" (${agent.instanceId}) completed: success=${result.success}`);
      } catch (err) {
        console.error(`[triggers] Agent ${agent.instanceId} failed during cron:`, err.message);
      }
    }
  } catch (err) {
    console.error(`[triggers] Cron trigger "${triggerType}" error:`, err.message);
  }
}

// ---- EVENT POLLERS ----
// For services with no inbound webhook wired up (or, for Stripe, no
// per-user public endpoint to register one against), poll on the shared
// 10-minute tick above instead. Each agent's own "have I seen this before"
// bookmark lives in its existing per-instance memory store — no new tables —
// under a `__poll:<triggerType>` key so it can't collide with a user's own
// memory-node keys. On an agent's first poll, the bookmark is seeded to
// "now" rather than firing for that connection's entire history at once.

async function pollSheetsRowAdded() {
  const agents = await getActiveAgentsByTriggerType('sheets_row_added');
  if (!agents.length) return;

  const getCreds = credentialsCache();
  for (const agent of agents) {
    try {
      const credentials = await getCreds(agent.uid);
      const creds = credentials.sheets || credentials.crm || credentials.data_sources;
      if (!creds?.serviceAccountKey && !creds?.accessToken) continue;

      const triggerNode = agent.workflow?.nodes?.find(n => n.type === 'trigger');
      const spreadsheetId = extractSpreadsheetId(creds.spreadsheetId || triggerNode?.config?.spreadsheetId || triggerNode?.config?.sheetId);
      if (!spreadsheetId) continue;
      const sheetName = triggerNode?.config?.sheetTab || triggerNode?.config?.sheetName || 'Sheet1';

      const sheets = google.sheets({ version: 'v4', auth: buildSheetsAuth(creds) });
      const resp = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${sheetName}!A:Z` });
      const rows = resp.data.values || [];
      const rowCount = rows.length;

      const state = await readMemory(agent.instanceId, '__poll:sheets_row_added');
      const lastCount = state?.value?.rowCount ?? rowCount; // first poll — baseline, don't fire for existing rows

      if (rowCount > lastCount) {
        const headers = rows[0] || [];
        const newRows = rows.slice(lastCount).map(r => Object.fromEntries(headers.map((h, i) => [h || `col${i + 1}`, r[i] ?? ''])));
        const payload = { newRows, addedCount: rowCount - lastCount, rowCount, sheetName };
        runAgentWorkflow(agent, payload, credentials).catch(err =>
          console.error(`[triggers/poll] Sheets agent ${agent.instanceId} failed:`, err.message)
        );
      }

      await writeMemory(agent.instanceId, '__poll:sheets_row_added', { rowCount, checkedAt: new Date().toISOString() });
    } catch (err) {
      console.error(`[triggers/poll] Sheets poll failed for agent ${agent.instanceId}:`, err.message);
    }
  }
}

async function pollStripePayments() {
  const agents = await getActiveAgentsByTriggerType('stripe_payment');
  if (!agents.length) return;

  const getCreds = credentialsCache();
  for (const agent of agents) {
    try {
      const credentials = await getCreds(agent.uid);
      const creds = credentials.stripe;
      if (!creds?.secretKey) continue;

      const stripe = new Stripe(creds.secretKey);
      const state = await readMemory(agent.instanceId, '__poll:stripe_payment');
      const sinceTs = state?.value?.lastSeenCreated ?? Math.floor(Date.now() / 1000); // baseline — skip pre-connection history

      const charges = await stripe.charges.list({ limit: 20, created: { gt: sinceTs } });
      const succeeded = charges.data.filter(c => c.status === 'succeeded').sort((a, b) => a.created - b.created);

      let maxSeen = sinceTs;
      for (const charge of succeeded) {
        maxSeen = Math.max(maxSeen, charge.created);
        const payload = {
          chargeId:      charge.id,
          amount:        charge.amount / 100,
          currency:      charge.currency,
          customerEmail: charge.billing_details?.email || charge.receipt_email || '',
          customerName:  charge.billing_details?.name || '',
          paidAt:        new Date(charge.created * 1000).toISOString(),
        };
        runAgentWorkflow(agent, payload, credentials).catch(err =>
          console.error(`[triggers/poll] Stripe agent ${agent.instanceId} failed:`, err.message)
        );
      }

      await writeMemory(agent.instanceId, '__poll:stripe_payment', { lastSeenCreated: maxSeen, checkedAt: new Date().toISOString() });
    } catch (err) {
      console.error(`[triggers/poll] Stripe poll failed for agent ${agent.instanceId}:`, err.message);
    }
  }
}

async function pollHubspotDeals() {
  const agents = await getActiveAgentsByTriggerType('hubspot_deal_changed');
  if (!agents.length) return;

  const getCreds = credentialsCache();
  for (const agent of agents) {
    try {
      const credentials = await getCreds(agent.uid);
      const token = credentials.crm?.accessToken || credentials.crm?.apiKey;
      if (!token) continue;

      const state = await readMemory(agent.instanceId, '__poll:hubspot_deal_changed');
      const lastCheckedAt = state?.value?.lastCheckedAt || new Date().toISOString(); // baseline

      const resp = await axios.post(
        'https://api.hubapi.com/crm/v3/objects/deals/search',
        {
          filterGroups: [{ filters: [{ propertyName: 'hs_lastmodifieddate', operator: 'GT', value: new Date(lastCheckedAt).getTime() }] }],
          sorts: [{ propertyName: 'hs_lastmodifieddate', direction: 'DESCENDING' }],
          properties: ['dealname', 'amount', 'dealstage', 'pipeline', 'hs_lastmodifieddate'],
          limit: 20,
        },
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
      );

      for (const deal of resp.data?.results || []) {
        const payload = {
          dealId:   deal.id,
          dealName: deal.properties?.dealname || '',
          amount:   deal.properties?.amount || 0,
          stage:    deal.properties?.dealstage || '',
          pipeline: deal.properties?.pipeline || '',
        };
        runAgentWorkflow(agent, payload, credentials).catch(err =>
          console.error(`[triggers/poll] HubSpot deal agent ${agent.instanceId} failed:`, err.message)
        );
      }

      await writeMemory(agent.instanceId, '__poll:hubspot_deal_changed', { lastCheckedAt: new Date().toISOString() });
    } catch (err) {
      console.error(`[triggers/poll] HubSpot deal poll failed for agent ${agent.instanceId}:`, err.message);
    }
  }
}

async function pollHubspotContacts() {
  const agents = await getActiveAgentsByTriggerType('new_contact_added');
  if (!agents.length) return;

  const getCreds = credentialsCache();
  for (const agent of agents) {
    try {
      const credentials = await getCreds(agent.uid);
      const token = credentials.crm?.accessToken || credentials.crm?.apiKey;
      if (!token) continue;

      const state = await readMemory(agent.instanceId, '__poll:new_contact_added');
      const lastCheckedAt = state?.value?.lastCheckedAt || new Date().toISOString(); // baseline

      const resp = await axios.post(
        'https://api.hubapi.com/crm/v3/objects/contacts/search',
        {
          filterGroups: [{ filters: [{ propertyName: 'createdate', operator: 'GT', value: new Date(lastCheckedAt).getTime() }] }],
          sorts: [{ propertyName: 'createdate', direction: 'DESCENDING' }],
          properties: ['email', 'firstname', 'lastname', 'phone', 'createdate'],
          limit: 20,
        },
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
      );

      for (const contact of resp.data?.results || []) {
        const payload = {
          contactId: contact.id,
          email:     contact.properties?.email || '',
          name:      [contact.properties?.firstname, contact.properties?.lastname].filter(Boolean).join(' '),
          phone:     contact.properties?.phone || '',
        };
        runAgentWorkflow(agent, payload, credentials).catch(err =>
          console.error(`[triggers/poll] HubSpot contact agent ${agent.instanceId} failed:`, err.message)
        );
      }

      await writeMemory(agent.instanceId, '__poll:new_contact_added', { lastCheckedAt: new Date().toISOString() });
    } catch (err) {
      console.error(`[triggers/poll] HubSpot contact poll failed for agent ${agent.instanceId}:`, err.message);
    }
  }
}
