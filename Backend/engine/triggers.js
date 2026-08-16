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
import { getUserByTwilioNumber, getActiveAgentsByTriggerType, getUserAgents } from '../data/store.js';
import { getAllCredentials } from '../data/credentials.js';
import { runAgentWorkflow } from './executor.js';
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
function verifyTelnyxSignature(req) {
  const secret = process.env.TELNYX_WEBHOOK_SECRET;
  if (!secret) return true; // skip if not configured (dev)
  const signature = req.headers['telnyx-signature-ed25519'];
  const timestamp  = req.headers['telnyx-timestamp'];
  if (!signature || !timestamp) return false;
  // Telnyx signs: timestamp + '|' + raw body (JSON string)
  const payload = `${timestamp}|${JSON.stringify(req.body)}`;
  try {
    const hmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(signature));
  } catch {
    return false;
  }
}

// ── Inbound-email shared-secret verification ──────────────────────────────────
// This endpoint fans out to every active email_inbound agent across every
// tenant (see below) — unlike the Telnyx check above, there's no safe
// "skip if unconfigured" fallback here, since an un-configured secret would
// mean anyone on the internet can fire every tenant's automation with
// arbitrary from/subject/body content. Deny by default until set up.
// Point your provider's inbound-routing at a URL that includes this as a
// query param (e.g. Mailgun) or configure it as a custom header if supported.
function verifyEmailInboundSecret(req) {
  const secret = process.env.EMAIL_INBOUND_SECRET;
  if (!secret) return false;
  const provided = req.headers['x-noctus-email-secret'] || req.query.secret;
  if (!provided) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(String(provided)), Buffer.from(secret));
  } catch {
    return false;
  }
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
  if (process.env.TWILIO_AUTH_TOKEN && process.env.NODE_ENV === 'production') {
    const signature = req.headers['x-twilio-signature'];
    const url = `${process.env.BACKEND_URL}/triggers/twilio/call`;
    const valid = twilio.validateRequest(process.env.TWILIO_AUTH_TOKEN, signature, url, req.body);
    if (!valid) {
      return res.status(403).type('text/xml').send('<Response><Reject/></Response>');
    }
  }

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
  if (process.env.TWILIO_AUTH_TOKEN && process.env.NODE_ENV === 'production') {
    const signature = req.headers['x-twilio-signature'];
    const url = `${process.env.BACKEND_URL}/triggers/twilio/sms`;
    const valid = twilio.validateRequest(process.env.TWILIO_AUTH_TOKEN, signature, url, req.body);
    if (!valid) return res.status(403).type('text/xml').send('<Response></Response>');
  }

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
      return triggerNode.triggerType === 'sms'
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
      return triggerNode.triggerType === 'sms'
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

  const authHeader = req.headers.authorization || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : req.query.token;

  try {
    const { getAgentInstance } = await import('../data/store.js');
    const agent = await getAgentInstance(instanceId);

    if (!agent || agent.status !== 'active') {
      return res.status(404).json({ error: 'Agent not found or not active' });
    }

    // Reject if the agent has a webhookSecret and the caller didn't match it
    if (agent.webhookSecret) {
      if (!provided) return res.status(401).json({ error: 'Missing webhook token' });
      const valid = (() => {
        try {
          return crypto.timingSafeEqual(
            Buffer.from(agent.webhookSecret),
            Buffer.from(provided)
          );
        } catch { return false; }
      })();
      if (!valid) return res.status(403).json({ error: 'Invalid webhook token' });
    }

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
// Agents opt-in by setting triggerType: 'email_inbound' on their trigger node.

triggerRoutes.post('/email/inbound', async (req, res) => {
  if (!verifyEmailInboundSecret(req)) return res.sendStatus(403);
  res.sendStatus(200); // Always respond fast so the provider doesn't retry

  // Normalize fields across email providers (Mailgun/SendGrid/Postmark use different key names)
  const from    = req.body.from    || req.body.sender    || req.body.From    || '';
  const to      = req.body.to      || req.body.To        || req.body.recipient || '';
  const subject = req.body.subject || req.body.Subject   || '';
  const body    = req.body.text    || req.body['body-plain'] || req.body.plain || req.body.body || '';
  const html    = req.body.html    || req.body['body-html']  || '';

  if (!from) return;

  try {
    const agents = await getActiveAgentsByTriggerType('email_inbound');
    const payload = {
      from, to, subject, body, html,
      text: body,              // alias so {{text}} works in script nodes
      senderEmail: from,
      receivedAt: new Date().toISOString(),
    };

    const getCreds = credentialsCache();
    for (const agent of agents) {
      try {
        const credentials = await getCreds(agent.uid);
        runAgentWorkflow(agent, payload, credentials).catch(err =>
          console.error(`[triggers] Email inbound agent ${agent.instanceId} failed:`, err.message)
        );
      } catch (err) {
        console.error('[triggers] Email inbound routing error:', err.message);
      }
    }
  } catch (err) {
    console.error('[triggers] Email inbound handler error:', err.message);
  }
});

// ---- CRON TRIGGER SCHEDULER ----

export function startCronTriggers() {
  console.log('[triggers] Starting cron scheduler...');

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

  console.log('[triggers] Cron jobs registered: hourly, daily (8am/9am/10am), weekly (Mon 8am), midweek (Wed 8am), monthly (1st 9am)');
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
