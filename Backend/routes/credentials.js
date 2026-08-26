/**
 * Credential management endpoints.
 *
 * POST   /api/credentials/:bindingKey       — store credentials for a binding
 * GET    /api/credentials                   — list which bindings are connected
 * DELETE /api/credentials/:bindingKey       — disconnect a binding
 *
 * After saving credentials, we re-evaluate all of the user's agents
 * to flip them from pending_setup -> active if all required bindings are now met.
 */

import { Router } from 'express';
import nodemailer from 'nodemailer';
import Stripe from 'stripe';
import { WebClient as SlackClient } from '@slack/web-api';
import { verifyToken } from '../middleware/auth.js';
import { storeCredential, getConnectedBindings, deleteCredential } from '../data/credentials.js';
import { getUserAgents, updateAgentInstance, batchUpdateAgentStatus, BUILTIN_AGENTS, BUILTIN_AGENTS_BY_ID } from '../data/store.js';
import { isSafeUrlSync, isPrivateHostLiteral } from '../lib/ssrfGuard.js';
import { safeErrorMessage } from '../lib/errors.js';

// Same pattern oauth.js's Shopify flow already enforces on connect — a
// shop domain is always a subdomain of Shopify's own myshopify.com, so this
// alone rules out pointing the server-side fetch below at an internal
// host/IP (unlike the free-text `urls`/`rssUrl`/`url` fields, which need
// the private-range check instead).
const SHOPIFY_SHOP_RE = /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/;

// Block SSRF: reject URLs pointing at private/localhost ranges
function isSafeUrl(raw) {
  return isSafeUrlSync(raw);
}

export const credentialRoutes = Router();

// ---- CONNECT AN INTEGRATION ----
// Body schema depends on bindingKey:
//   phone:    { accountSid, authToken, fromNumber }
//   email:    { host, port, user, pass }
//   slack:    { botToken, defaultChannel }
//   crm:      { accessToken, apiKey }  (HubSpot)
//   calendar: { accessToken, refreshToken, calendarId }
//   sheets:   { serviceAccountKey, spreadsheetId } or { accessToken, refreshToken, spreadsheetId }
//   ecommerce_platform: { shopDomain, accessToken }
//   inventory_system:   { shopDomain, accessToken }
//   competitor_urls:    { urls: ["https://..."] }
//   data_sources:       { spreadsheetId, accessToken }
//   knowledge_base:     { text: "..." } or { url: "..." }
//   content_source:     { rssUrl: "..." } or { text: "..." }
//   social_accounts:    { twitterApiKey, instagramToken, linkedinToken }
//   review_platforms:   { googlePlaceId, yelpBusinessId, apiKey }
//   hr_system:          { apiKey, platform }
//   accounting:         { accessToken, platform }
//   stripe:             { secretKey }  (the user's own Stripe account, for the stripe_payment trigger — separate from platform billing)

credentialRoutes.post('/:bindingKey', verifyToken, async (req, res) => {
  try {
    const { bindingKey } = req.params;
    const credentialData = req.body;

    if (!credentialData || Object.keys(credentialData).length === 0) {
      return res.status(400).json({ error: 'Credential data is required in the request body.' });
    }

    // Validate format
    const validationError = validateCredential(bindingKey, credentialData);
    if (validationError) return res.status(400).json({ error: validationError });

    // Live test — verify credentials actually work before storing
    const testResult = await testCredential(bindingKey, credentialData);
    if (!testResult.ok) {
      return res.status(400).json({ error: `Connection test failed: ${testResult.error}` });
    }

    await storeCredential(req.user.uid, bindingKey, credentialData);

    // Re-evaluate all agents to see if any can now become active
    const activated = await reEvaluateAgentStatuses(req.user.uid);

    res.json({
      connected: true,
      bindingKey,
      agentsActivated: activated.length,
      activatedAgents: activated.map(a => ({ instanceId: a.instanceId, title: a.title })),
    });
  } catch (err) {
console.error('[credentials] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---- LIST CONNECTED BINDINGS ----

credentialRoutes.get('/', verifyToken, async (req, res) => {
  try {
    const connected = await getConnectedBindings(req.user.uid);
    res.json({ connected });
  } catch (err) {
console.error('[credentials] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---- DISCONNECT AN INTEGRATION ----

credentialRoutes.delete('/:bindingKey', verifyToken, async (req, res) => {
  try {
    const { bindingKey } = req.params;
    await deleteCredential(req.user.uid, bindingKey);

    // Re-evaluate: agents that needed this binding are now pending_setup
    await reEvaluateAgentStatuses(req.user.uid);

    res.json({ disconnected: true, bindingKey });
  } catch (err) {
console.error('[credentials] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---- HELPERS ----

function validateCredential(bindingKey, data) {
  switch (bindingKey) {
    case 'phone':
      if (!data.accountSid) return 'Twilio accountSid is required.';
      if (!data.authToken) return 'Twilio authToken is required.';
      if (!data.fromNumber) return 'Twilio fromNumber is required (e.g. +15551234567).';
      break;
    case 'email':
      if (!data.user) return 'Email user (address) is required.';
      if (!data.pass) return 'Email password or app password is required.';
      break;
    case 'slack':
      if (!data.botToken) return 'Slack botToken is required (starts with xoxb-).';
      break;
    case 'higgsfield':
      if (!data.apiKeyId) return 'Higgsfield API key ID is required.';
      if (!data.apiKeySecret) return 'Higgsfield API key secret is required.';
      break;
    case 'ecommerce_platform':
    case 'inventory_system':
      if (!data.shopDomain) return 'Shopify shopDomain is required (e.g. mystore.myshopify.com).';
      if (!SHOPIFY_SHOP_RE.test(data.shopDomain)) return 'Shopify shopDomain must look like mystore.myshopify.com.';
      if (!data.accessToken) return 'Shopify accessToken is required.';
      break;
    case 'competitor_urls': {
      if (!data.urls || !Array.isArray(data.urls) || !data.urls.length) {
        return 'competitor_urls requires a "urls" array with at least one URL.';
      }
      const badUrl = data.urls.find(u => !isSafeUrl(u));
      if (badUrl) return `Blocked URL (private/localhost not allowed): ${badUrl}`;
      break;
    }
    case 'content_source': {
      if (data.rssUrl && !isSafeUrl(data.rssUrl)) {
        return 'Blocked RSS URL (private/localhost not allowed).';
      }
      break;
    }
    case 'knowledge_base': {
      if (data.url && !isSafeUrl(data.url)) {
        return 'Blocked URL (private/localhost not allowed).';
      }
      break;
    }
    case 'stripe':
      if (!data.secretKey) return 'Stripe secret key is required.';
      if (!/^(sk|rk)_(test|live)_/.test(data.secretKey)) return 'That doesn\'t look like a Stripe secret or restricted key (should start with sk_ or rk_).';
      break;
  }
  return null;
}

async function testCredential(bindingKey, data) {
  try {
    switch (bindingKey) {
      case 'higgsfield': {
        // Cheapest possible proof the key pair is real: ask for the status of
        // a request id that cannot exist. A valid key gets 404 (or 400); a bad
        // one gets 401/403. Deliberately not a generation — that would spend
        // the user's credits just to save a connection.
        const auth = `Key ${data.apiKeyId}:${data.apiKeySecret}`;
        const resp = await fetch('https://platform.higgsfield.ai/requests/00000000-0000-0000-0000-000000000000/status', {
          headers: { Authorization: auth },
          signal: AbortSignal.timeout(10000),
        });
        if (resp.status === 401 || resp.status === 403) {
          return { ok: false, error: 'Higgsfield rejected that key pair. Check the key ID and secret.' };
        }
        return { ok: true };
      }
      case 'email': {
if (data.host && isPrivateHostLiteral(data.host)) {
          throw new Error('Blocked private/internal SMTP host');
        }
        const port = parseInt(data.port, 10);
        if (data.port != null && ![25, 465, 587].includes(port)) {
          throw new Error('Invalid SMTP port (allowed: 25, 465, 587)');
        }
        const transport = nodemailer.createTransport({
          host: data.host || 'smtp.gmail.com',
          port: port || 587,
          secure: false,
          auth: { user: data.user, pass: data.pass },
          connectionTimeout: 8000,
          greetingTimeout: 8000,
        });
        await transport.verify();
        return { ok: true };
      }
      case 'slack': {
        const client = new SlackClient(data.botToken);
        await client.auth.test();
        return { ok: true };
      }
      case 'crm': {
        const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts?limit=1', {
          headers: { Authorization: `Bearer ${data.accessToken}` },
        });
        if (!r.ok) throw new Error(`HubSpot returned ${r.status} — check your token`);
        return { ok: true };
      }
      case 'ecommerce_platform':
      case 'inventory_system': {
// Re-check even though validateCredential already ran — this function
        // makes the actual server-side request, so it's the last line of
        // defense against SSRF regardless of how it got called.
        if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(data.shopDomain)) {
          throw new Error('Invalid Shopify domain');
        }
        const r = await fetch(`https://${data.shopDomain}/admin/api/2024-01/shop.json`, {
          headers: { 'X-Shopify-Access-Token': data.accessToken },
        });
        if (!r.ok) throw new Error(`Shopify returned ${r.status} — check your domain and token`);
        return { ok: true };
      }
      case 'phone': {
        const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${data.accountSid}.json`, {
          headers: { Authorization: `Basic ${Buffer.from(`${data.accountSid}:${data.authToken}`).toString('base64')}` },
        });
        if (!r.ok) throw new Error('Invalid Twilio Account SID or Auth Token');
        return { ok: true };
      }
      case 'sheets': {
        if (!data.accessToken || !data.spreadsheetId) return { ok: true }; // optional fields, skip test
        const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${data.spreadsheetId}?fields=spreadsheetId`, {
          headers: { Authorization: `Bearer ${data.accessToken}` },
        });
        if (!r.ok) throw new Error('Could not access spreadsheet — check token and ID');
        return { ok: true };
      }
      case 'stripe': {
        const stripe = new Stripe(data.secretKey);
        await stripe.balance.retrieve();
        return { ok: true };
      }
      default:
        return { ok: true }; // no live test for this type — trust validation
    }
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function reEvaluateAgentStatuses(uid) {
  const agents = await getUserAgents(uid);
  const connected = await getConnectedBindings(uid);
  const connectedSet = new Set(connected);

  const activated = [];
  // Group by target status so each becomes a single batched update instead
  // of one sequential round trip per agent — this runs on every credential
  // connect/disconnect and can touch a user's entire agent list.
  const toActivate = [];
  const toPause = [];

  for (const agent of agents) {
    const template = BUILTIN_AGENTS_BY_ID.get(agent.agentId);
    const required = template?.requiredBindings || agent.requiredBindings || [];

    const allMet = required.length === 0 || required.every(b => connectedSet.has(b));
    const newStatus = allMet ? 'active' : 'pending_setup';

    if (agent.status !== newStatus && agent.status !== 'paused') {
      (newStatus === 'active' ? toActivate : toPause).push(agent);
      if (newStatus === 'active') activated.push({ ...agent, status: 'active' });
    }
  }

  await Promise.all([
    batchUpdateAgentStatus(toActivate.map(a => a.instanceId), 'active'),
    batchUpdateAgentStatus(toPause.map(a => a.instanceId), 'pending_setup'),
  ]);

  return activated;
}
