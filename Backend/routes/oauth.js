/**
 * OAuth 2.0 routes for Google, Slack, and HubSpot.
 *
 * Flow:
 *   1. Frontend calls GET /api/oauth/:provider/url (authenticated)
 *   2. Backend returns the provider's OAuth consent URL with a short-lived state token
 *   3. Browser redirects to provider consent screen
 *   4. Provider redirects to GET /oauth/:provider/callback
 *   5. Backend exchanges code → tokens, stores credentials, redirects to /connections?success=:provider
 *
 * Required env vars:
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 *   SLACK_CLIENT_ID, SLACK_CLIENT_SECRET
 *   HUBSPOT_CLIENT_ID, HUBSPOT_CLIENT_SECRET
 *   BACKEND_URL   (default: http://localhost:4000)
 *   FRONTEND_URL  (default: http://localhost:5173)
 */

import { Router } from 'express';
import crypto from 'crypto';
import axios from 'axios';
import { verifyToken } from '../middleware/auth.js';
import { storeCredential } from '../data/credentials.js';
import { getUserAgents, updateAgentInstance } from '../data/store.js';

const BACKEND_URL  = process.env.BACKEND_URL  || 'http://localhost:4000';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// ── State store ────────────────────────────────────────────────────────────────
// Maps state → { uid, provider, expiry }. Cleaned up lazily.
const pendingStates = new Map();

function createState(uid, provider, extra = {}) {
  const state = crypto.randomBytes(24).toString('hex');
  pendingStates.set(state, { uid, provider, expiry: Date.now() + 5 * 60 * 1000, ...extra });
  return state;
}

function consumeState(state) {
  const entry = pendingStates.get(state);
  if (!entry) return null;
  pendingStates.delete(state);
  if (Date.now() > entry.expiry) return null;
  return entry;
}

// Only allow same-origin relative paths (e.g. "/agents/abc123") as a return
// target — never a full URL, so this can't be turned into an open redirect.
function sanitizeReturnTo(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw.slice(0, 200);
}

// Sends the browser back to wherever the OAuth flow started (an agent's setup
// screen, typically) instead of always landing on the generic /connections
// page — so "Connect" from an agent doesn't strand the user somewhere else.
function redirectWithReturn(res, entry, kind, code) {
  const base = entry?.returnTo || '/connections';
  const sep  = base.includes('?') ? '&' : '?';
  res.redirect(`${FRONTEND_URL}${base}${sep}${kind}=${code}`);
}

// Lazy cleanup — purge expired states on every 50th call
let _cleanupCounter = 0;
function maybeCleanup() {
  if (++_cleanupCounter % 50 !== 0) return;
  const now = Date.now();
  for (const [k, v] of pendingStates) {
    if (now > v.expiry) pendingStates.delete(k);
  }
}

// ── URL builders ───────────────────────────────────────────────────────────────

function googleAuthUrl(state) {
  const redirect = encodeURIComponent(`${BACKEND_URL}/oauth/google/callback`);
  // Asked for in one consent screen, because a second one later means a second
  // interruption and people decline those. Every scope here has something
  // behind it — an ability that is written, or one that is next.
  const scopes = [
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
    // Full Gmail: read, search and send. Grove reads mail aloud and dictates
    // replies, so gmail.send alone was never enough.
    'https://mail.google.com/',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/spreadsheets',
    // Contacts is the one that makes "email Priya" work. Without it Grove has
    // a name and no address, and has to ask for something you obviously know.
    'https://www.googleapis.com/auth/contacts.readonly',
    'https://www.googleapis.com/auth/directory.readonly',
    // Tasks and Drive: reminders that outlive the phone, and finding a file by
    // describing it.
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/drive.readonly',
    // Drive lists a document; Docs is what reads the words inside one. Grove
    // is asked "what does the spec say about X", which needs both.
    'https://www.googleapis.com/auth/documents.readonly',
  ].join(' ');
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return null;
  return `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirect}&response_type=code&scope=${encodeURIComponent(scopes)}&access_type=offline&prompt=consent&state=${state}`;
}

function slackAuthUrl(state) {
  const redirect = encodeURIComponent(`${BACKEND_URL}/oauth/slack/callback`);
  const scopes = 'chat:write,channels:read,users:read,channels:join';
  const clientId = process.env.SLACK_CLIENT_ID;
  if (!clientId) return null;
  return `https://slack.com/oauth/v2/authorize?client_id=${clientId}&scope=${encodeURIComponent(scopes)}&redirect_uri=${redirect}&state=${state}`;
}

function hubspotAuthUrl(state) {
  const redirect = encodeURIComponent(`${BACKEND_URL}/oauth/hubspot/callback`);
  const scopes = 'crm.objects.contacts.write crm.objects.contacts.read crm.objects.deals.write';
  const clientId = process.env.HUBSPOT_CLIENT_ID;
  if (!clientId) return null;
  return `https://app.hubspot.com/oauth/authorize?client_id=${clientId}&scope=${encodeURIComponent(scopes)}&redirect_uri=${redirect}&state=${state}`;
}

// ── Twitter OAuth 2.0 PKCE ────────────────────────────────────────────────────
function twitterAuthUrl(state, codeVerifier) {
  const challenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const redirect  = encodeURIComponent(`${BACKEND_URL}/oauth/twitter/callback`);
  const scopes    = 'tweet.read tweet.write users.read offline.access';
  const clientId  = process.env.TWITTER_CLIENT_ID;
  if (!clientId) return null;
  return `https://twitter.com/i/oauth2/authorize?response_type=code&client_id=${clientId}&redirect_uri=${redirect}&scope=${encodeURIComponent(scopes)}&state=${state}&code_challenge=${challenge}&code_challenge_method=S256`;
}

// ── LinkedIn OAuth 2.0 ────────────────────────────────────────────────────────
function linkedinAuthUrl(state) {
  const redirect = encodeURIComponent(`${BACKEND_URL}/oauth/linkedin/callback`);
  const scopes   = 'openid profile email w_member_social';
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  if (!clientId) return null;
  return `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=${clientId}&redirect_uri=${redirect}&scope=${encodeURIComponent(scopes)}&state=${state}`;
}

// ── QuickBooks / Intuit OAuth 2.0 ─────────────────────────────────────────────
function quickbooksAuthUrl(state) {
  const redirect = encodeURIComponent(`${BACKEND_URL}/oauth/quickbooks/callback`);
  const scopes   = 'com.intuit.quickbooks.accounting';
  const clientId = process.env.QUICKBOOKS_CLIENT_ID;
  if (!clientId) return null;
  return `https://appcenter.intuit.com/connect/oauth2?client_id=${clientId}&redirect_uri=${redirect}&response_type=code&scope=${encodeURIComponent(scopes)}&state=${state}`;
}

// ── Shopify OAuth 2.0 ─────────────────────────────────────────────────────────
const SHOPIFY_SHOP_RE = /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/;

function shopifyAuthUrl(state, shopDomain) {
  if (!shopDomain) return null;
  const shop = shopDomain.replace(/https?:\/\//, '').replace(/\/$/, '').trim();
  if (!SHOPIFY_SHOP_RE.test(shop)) return null;
  const redirect = encodeURIComponent(`${BACKEND_URL}/oauth/shopify/callback`);
  const scopes   = 'read_products,write_products,read_orders,write_orders,read_customers,write_customers';
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  if (!clientId) return null;
  return `https://${shop}/admin/oauth/authorize?client_id=${clientId}&scope=${scopes}&redirect_uri=${redirect}&state=${state}`;
}

// ── Instagram / Meta OAuth ────────────────────────────────────────────────────
function instagramAuthUrl(state) {
  const clientId  = process.env.INSTAGRAM_CLIENT_ID || process.env.META_CLIENT_ID;
  const redirect  = encodeURIComponent(`${BACKEND_URL}/oauth/instagram/callback`);
  const scopes    = 'instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement';
  if (!clientId) return null;
  return `https://www.facebook.com/v19.0/dialog/oauth?client_id=${clientId}&redirect_uri=${redirect}&scope=${encodeURIComponent(scopes)}&state=${state}&response_type=code`;
}

// ── Gusto OAuth ───────────────────────────────────────────────────────────────
function gustoAuthUrl(state) {
  const clientId = process.env.GUSTO_CLIENT_ID;
  const redirect = encodeURIComponent(`${BACKEND_URL}/oauth/gusto/callback`);
  if (!clientId) return null;
  return `https://api.gusto.com/oauth/authorize?client_id=${clientId}&redirect_uri=${redirect}&response_type=code&state=${state}`;
}

// ── Check if provider is configured ───────────────────────────────────────────
export function oauthProviders() {
  return {
    google:     !!(process.env.GOOGLE_CLIENT_ID     && process.env.GOOGLE_CLIENT_SECRET),
    slack:      !!(process.env.SLACK_CLIENT_ID      && process.env.SLACK_CLIENT_SECRET),
    hubspot:    !!(process.env.HUBSPOT_CLIENT_ID    && process.env.HUBSPOT_CLIENT_SECRET),
    twitter:    !!(process.env.TWITTER_CLIENT_ID    && process.env.TWITTER_CLIENT_SECRET),
    linkedin:   !!(process.env.LINKEDIN_CLIENT_ID   && process.env.LINKEDIN_CLIENT_SECRET),
    quickbooks: !!(process.env.QUICKBOOKS_CLIENT_ID && process.env.QUICKBOOKS_CLIENT_SECRET),
    shopify:    !!(process.env.SHOPIFY_CLIENT_ID    && process.env.SHOPIFY_CLIENT_SECRET),
    instagram:  !!((process.env.INSTAGRAM_CLIENT_ID || process.env.META_CLIENT_ID) && (process.env.INSTAGRAM_CLIENT_SECRET || process.env.META_CLIENT_SECRET)),
    gusto:      !!(process.env.GUSTO_CLIENT_ID      && process.env.GUSTO_CLIENT_SECRET),
  };
}

// ── Authenticated URL generation endpoints (under /api/oauth) ─────────────────
export const oauthApiRoutes = Router();

// GET /api/oauth/providers — which providers have OAuth configured
oauthApiRoutes.get('/providers', (req, res) => {
  res.json(oauthProviders());
});

// GET /api/oauth/:provider/url — generate consent URL for the given provider
oauthApiRoutes.get('/:provider/url', verifyToken, (req, res) => {
  maybeCleanup();
  const { provider } = req.params;
  let extra = {};

  if (provider === 'twitter') {
    extra.codeVerifier = crypto.randomBytes(32).toString('base64url');
  }
  if (provider === 'shopify') {
    const shopDomain = req.query.shopDomain;
    if (!shopDomain) return res.status(400).json({ error: 'shopDomain query param required for Shopify OAuth' });
    extra.shopDomain = shopDomain;
  }
  const returnTo = sanitizeReturnTo(req.query.returnTo);
  if (returnTo) extra.returnTo = returnTo;

  const state = createState(req.user.uid, provider, extra);

  let url;
  if (provider === 'google')     url = googleAuthUrl(state);
  if (provider === 'slack')      url = slackAuthUrl(state);
  if (provider === 'hubspot')    url = hubspotAuthUrl(state);
  if (provider === 'twitter')    url = twitterAuthUrl(state, extra.codeVerifier);
  if (provider === 'linkedin')   url = linkedinAuthUrl(state);
  if (provider === 'quickbooks') url = quickbooksAuthUrl(state);
  if (provider === 'shopify')    url = shopifyAuthUrl(state, extra.shopDomain);
  if (provider === 'instagram')  url = instagramAuthUrl(state);
  if (provider === 'gusto')      url = gustoAuthUrl(state);

  if (!url) {
    return res.status(400).json({ error: `OAuth not configured for provider: ${provider}` });
  }
  res.json({ url });
});

// ── Browser-facing callback endpoints (under /oauth, no /api prefix) ──────────
export const oauthCallbackRoutes = Router();

// GET /oauth/google/callback
oauthCallbackRoutes.get('/google/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.redirect(`${FRONTEND_URL}/connections?error=google_denied`);

  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);

  try {
    const redirect = `${BACKEND_URL}/oauth/google/callback`;
    const tokenRes = await axios.post('https://oauth2.googleapis.com/token', {
      code,
      client_id:     process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri:  redirect,
      grant_type:    'authorization_code',
    });
    const { access_token, refresh_token } = tokenRes.data;

    // Store sub-keys: email, calendar, sheets
    await Promise.all([
      storeCredential(entry.uid, 'email', {
        host: 'smtp.gmail.com', port: '587',
        accessToken: access_token, refreshToken: refresh_token, oauth: true,
      }),
      storeCredential(entry.uid, 'calendar', {
        accessToken: access_token, refreshToken: refresh_token, calendarId: 'primary',
      }),
      storeCredential(entry.uid, 'sheets', {
        accessToken: access_token, refreshToken: refresh_token,
      }),
    ]);

    await activateAgents(entry.uid, ['email', 'calendar', 'sheets']);
    redirectWithReturn(res, entry, 'success', 'google');
  } catch (err) {
    console.error('[OAuth] Google callback error:', err.response?.data || err.message);
    redirectWithReturn(res, entry, 'error', 'google_failed');
  }
});

// GET /oauth/slack/callback
oauthCallbackRoutes.get('/slack/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.redirect(`${FRONTEND_URL}/connections?error=slack_denied`);

  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);

  try {
    const redirect = `${BACKEND_URL}/oauth/slack/callback`;
    const tokenRes = await axios.post('https://slack.com/api/oauth.v2.access',
      new URLSearchParams({ code, redirect_uri: redirect }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        auth: { username: process.env.SLACK_CLIENT_ID, password: process.env.SLACK_CLIENT_SECRET },
      }
    );
    if (!tokenRes.data.ok) throw new Error(tokenRes.data.error);

    const { access_token: botToken, incoming_webhook } = tokenRes.data;
    await storeCredential(entry.uid, 'slack', {
      botToken,
      defaultChannel: incoming_webhook?.channel || '#general',
    });

    await activateAgents(entry.uid, ['slack']);
    redirectWithReturn(res, entry, 'success', 'slack');
  } catch (err) {
    console.error('[OAuth] Slack callback error:', err.message);
    redirectWithReturn(res, entry, 'error', 'slack_failed');
  }
});

// GET /oauth/hubspot/callback
oauthCallbackRoutes.get('/hubspot/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.redirect(`${FRONTEND_URL}/connections?error=hubspot_denied`);

  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);

  try {
    const redirect = `${BACKEND_URL}/oauth/hubspot/callback`;
    const tokenRes = await axios.post('https://api.hubapi.com/oauth/v1/token',
      new URLSearchParams({
        grant_type: 'authorization_code',
        client_id:     process.env.HUBSPOT_CLIENT_ID,
        client_secret: process.env.HUBSPOT_CLIENT_SECRET,
        redirect_uri:  redirect,
        code,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const { access_token, refresh_token } = tokenRes.data;

    await storeCredential(entry.uid, 'crm', {
      accessToken: access_token, refreshToken: refresh_token, provider: 'hubspot',
    });

    await activateAgents(entry.uid, ['crm']);
    redirectWithReturn(res, entry, 'success', 'hubspot');
  } catch (err) {
    console.error('[OAuth] HubSpot callback error:', err.response?.data || err.message);
    redirectWithReturn(res, entry, 'error', 'hubspot_failed');
  }
});

// GET /oauth/twitter/callback
oauthCallbackRoutes.get('/twitter/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.redirect(`${FRONTEND_URL}/connections?error=twitter_denied`);
  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);

  try {
    const redirect = `${BACKEND_URL}/oauth/twitter/callback`;
    const tokenRes = await axios.post('https://api.twitter.com/2/oauth2/token',
      new URLSearchParams({
        grant_type:    'authorization_code',
        code,
        redirect_uri:  redirect,
        code_verifier: entry.codeVerifier,
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        auth: { username: process.env.TWITTER_CLIENT_ID, password: process.env.TWITTER_CLIENT_SECRET },
      }
    );
    const { access_token, refresh_token } = tokenRes.data;
    await storeCredential(entry.uid, 'twitter', { accessToken: access_token, refreshToken: refresh_token });
    await activateAgents(entry.uid, ['twitter', 'social_accounts']);
    redirectWithReturn(res, entry, 'success', 'twitter');
  } catch (err) {
    console.error('[OAuth] Twitter callback error:', err.response?.data || err.message);
    redirectWithReturn(res, entry, 'error', 'twitter_failed');
  }
});

// GET /oauth/linkedin/callback
oauthCallbackRoutes.get('/linkedin/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.redirect(`${FRONTEND_URL}/connections?error=linkedin_denied`);
  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);

  try {
    const redirect = `${BACKEND_URL}/oauth/linkedin/callback`;
    const tokenRes = await axios.post('https://www.linkedin.com/oauth/v2/accessToken',
      new URLSearchParams({
        grant_type:    'authorization_code',
        code,
        redirect_uri:  redirect,
        client_id:     process.env.LINKEDIN_CLIENT_ID,
        client_secret: process.env.LINKEDIN_CLIENT_SECRET,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const { access_token, expires_in } = tokenRes.data;
    await storeCredential(entry.uid, 'linkedin', {
      accessToken: access_token,
      expiresAt:   Date.now() + (expires_in || 5184000) * 1000,
    });
    await activateAgents(entry.uid, ['linkedin', 'social_accounts']);
    redirectWithReturn(res, entry, 'success', 'linkedin');
  } catch (err) {
    console.error('[OAuth] LinkedIn callback error:', err.response?.data || err.message);
    redirectWithReturn(res, entry, 'error', 'linkedin_failed');
  }
});

// GET /oauth/quickbooks/callback
oauthCallbackRoutes.get('/quickbooks/callback', async (req, res) => {
  const { code, state, realmId, error } = req.query;
  if (error) return res.redirect(`${FRONTEND_URL}/connections?error=quickbooks_denied`);
  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);

  try {
    const redirect = `${BACKEND_URL}/oauth/quickbooks/callback`;
    const tokenRes = await axios.post(
      'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer',
      new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        auth: { username: process.env.QUICKBOOKS_CLIENT_ID, password: process.env.QUICKBOOKS_CLIENT_SECRET },
      }
    );
    const { access_token, refresh_token } = tokenRes.data;
    await storeCredential(entry.uid, 'accounting', {
      accessToken: access_token, refreshToken: refresh_token,
      realmId, platform: 'quickbooks',
    });
    await activateAgents(entry.uid, ['accounting']);
    redirectWithReturn(res, entry, 'success', 'quickbooks');
  } catch (err) {
    console.error('[OAuth] QuickBooks callback error:', err.response?.data || err.message);
    redirectWithReturn(res, entry, 'error', 'quickbooks_failed');
  }
});

// GET /oauth/shopify/callback
oauthCallbackRoutes.get('/shopify/callback', async (req, res) => {
  const { code, state, shop } = req.query;
  if (!code) return res.redirect(`${FRONTEND_URL}/connections?error=shopify_denied`);
  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);
  // Validate the shop parameter matches the one used to start the OAuth flow
  if (!shop || !SHOPIFY_SHOP_RE.test(shop)) return redirectWithReturn(res, entry, 'error', 'shopify_failed');

  try {
    const tokenRes = await axios.post(`https://${shop}/admin/oauth/access_token`, {
      client_id:     process.env.SHOPIFY_CLIENT_ID,
      client_secret: process.env.SHOPIFY_CLIENT_SECRET,
      code,
    });
    const { access_token } = tokenRes.data;
    await Promise.all([
      storeCredential(entry.uid, 'ecommerce_platform', { shopDomain: shop, accessToken: access_token }),
      storeCredential(entry.uid, 'inventory_system',   { shopDomain: shop, accessToken: access_token }),
    ]);
    await activateAgents(entry.uid, ['ecommerce_platform', 'inventory_system']);
    redirectWithReturn(res, entry, 'success', 'shopify');
  } catch (err) {
    console.error('[OAuth] Shopify callback error:', err.response?.data || err.message);
    redirectWithReturn(res, entry, 'error', 'shopify_failed');
  }
});

// GET /oauth/instagram/callback
oauthCallbackRoutes.get('/instagram/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.redirect(`${FRONTEND_URL}/connections?error=instagram_denied`);
  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);

  try {
    const clientId     = process.env.INSTAGRAM_CLIENT_ID || process.env.META_CLIENT_ID;
    const clientSecret = process.env.INSTAGRAM_CLIENT_SECRET || process.env.META_CLIENT_SECRET;
    const redirect     = `${BACKEND_URL}/oauth/instagram/callback`;
    const tokenRes     = await axios.post(
      'https://graph.facebook.com/v19.0/oauth/access_token',
      new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const { access_token } = tokenRes.data;
    await storeCredential(entry.uid, 'social_accounts', { accessToken: access_token, provider: 'instagram' });
    await activateAgents(entry.uid, ['social_accounts']);
    redirectWithReturn(res, entry, 'success', 'instagram');
  } catch (err) {
    console.error('[OAuth] Instagram callback error:', err.response?.data || err.message);
    redirectWithReturn(res, entry, 'error', 'instagram_failed');
  }
});

// GET /oauth/gusto/callback
oauthCallbackRoutes.get('/gusto/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.redirect(`${FRONTEND_URL}/connections?error=gusto_denied`);
  const entry = consumeState(state);
  if (!entry) return res.redirect(`${FRONTEND_URL}/connections?error=invalid_state`);

  try {
    const redirect  = `${BACKEND_URL}/oauth/gusto/callback`;
    const tokenRes  = await axios.post(
      'https://api.gusto.com/oauth/token',
      new URLSearchParams({
        code,
        client_id:     process.env.GUSTO_CLIENT_ID,
        client_secret: process.env.GUSTO_CLIENT_SECRET,
        redirect_uri:  redirect,
        grant_type:    'authorization_code',
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const { access_token, refresh_token } = tokenRes.data;
    await storeCredential(entry.uid, 'hr_system', { accessToken: access_token, refreshToken: refresh_token, platform: 'gusto' });
    await activateAgents(entry.uid, ['hr_system']);
    redirectWithReturn(res, entry, 'success', 'gusto');
  } catch (err) {
    console.error('[OAuth] Gusto callback error:', err.response?.data || err.message);
    redirectWithReturn(res, entry, 'error', 'gusto_failed');
  }
});

// ── Activate agents when their required bindings are now satisfied ─────────────
async function activateAgents(uid, newlyConnectedKeys) {
  try {
    const agents = await getUserAgents(uid);
    for (const agent of agents) {
      if (agent.status !== 'pending_setup') continue;
      const stillMissing = (agent.requiredBindings || []).some(k =>
        !newlyConnectedKeys.includes(k) && !agent.bindings?.[k]
      );
      if (!stillMissing) {
        await updateAgentInstance(agent.instanceId, { status: 'active' });
      }
    }
  } catch (err) {
    console.warn('[OAuth] activateAgents failed:', err.message);
  }
}
