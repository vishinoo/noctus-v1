/**
 * Endpoints for Grove.
 *
 * Grove is the glasses-and-ring client. It stopped using the agent catalogue —
 * that is a business catalogue, and Grove is a personal assistant — so it needs
 * a small surface of its own rather than /api/agents/*.
 *
 * The rule here is that Noctus does the things Grove cannot: hold a secret, and
 * talk to something that needs one. Everything a phone can do for itself
 * (calendar, reminders, music, weather) stays on the phone and never reaches
 * this file.
 *
 * Mounted at /api/grove.
 */

import { Router } from 'express';
import axios from 'axios';

import { verifyToken } from '../middleware/auth.js';
import { getCredential, storeCredential } from '../data/credentials.js';

export const groveRoutes = Router();
groveRoutes.use(verifyToken);

/* ------------------------------------------------------------------ auth */

/**
 * A usable Google access token, refreshing it if the stored one has expired.
 *
 * Google's access tokens last an hour, and Grove's whole point is being asked
 * something at 7am having last been opened the previous evening — so an
 * un-refreshed token is the normal case here, not the edge case.
 */
async function googleToken(uid) {
  const cred = await getCredential(uid, 'email');
  if (!cred?.refreshToken) return null;

  try {
    const res = await axios.post('https://oauth2.googleapis.com/token', {
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: cred.refreshToken,
      grant_type: 'refresh_token',
    });
    const accessToken = res.data.access_token;
    if (!accessToken) return null;

    // Written back so the next call does not have to refresh again.
    await storeCredential(uid, 'email', { ...cred, accessToken });
    return accessToken;
  } catch {
    // The stored one may still be inside its hour.
    return cred.accessToken ?? null;
  }
}

/* ------------------------------------------------------------------ chat */

/**
 * POST /api/grove/chat  { system, messages, json, deep }
 *
 * The model, proxied.
 *
 * Grove used to call Gemini directly with a key from EXPO_PUBLIC_*, which is
 * compiled into the JavaScript bundle and extractable from any build — fine
 * while it was one throwaway key on one phone, not fine now that a build is on
 * TestFlight. The key lives here instead, and nothing about the model reaches
 * the client any more.
 *
 * Deliberately a thin pipe rather than an opinion: Grove owns the prompt, the
 * house rules and the ability list. This just holds the secret and forwards.
 */
groveRoutes.post('/chat', async (req, res) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'No model configured on the server.' });

  const { system, messages, json, deep, search } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Needs messages.' });
  }

  const model =
    (deep && process.env.GEMINI_MODEL_DEEP) ||
    process.env.GEMINI_MODEL ||
    'gemini-3.1-flash-lite';

  try {
    const { data } = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        ...(system ? { systemInstruction: { parts: [{ text: String(system).slice(0, 20000) }] } } : {}),
        // Grounding, and the reason Grove stopped making things up. Without it
        // the model answers "what happened in the markets today" from training
        // data that is months old, confidently and wrongly — which is worse
        // than refusing, because there is no way to tell from the answer.
        // Not enabled when a JSON envelope is requested: grounding and
        // responseMimeType are mutually exclusive on this API.
        // Grounding, always. It used to be skipped whenever a JSON envelope was
        // asked for — which is every real turn, so search was only ever on in
        // testing. responseMimeType and tools are mutually exclusive on this
        // API, so the envelope is requested in the prompt instead and dug out
        // of the prose by the client, which it already knew how to do.
        // Only when the client says the turn needs it. Grounding costs a round
        // trip to Google before a word is written, and running it on "play
        // something mellow" makes every turn as slow as the slowest one.
        ...(search === false ? {} : { tools: [{ google_search: {} }] }),
        contents: messages.slice(-16).map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(m.content ?? '').slice(0, 8000) }],
        })),
        generationConfig: {
          maxOutputTokens: 600,
          temperature: 0.7,
        },
      },
      { headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, timeout: 20000 }
    );

    const candidate = data.candidates?.[0];
    const text = candidate?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    // Whether the answer was actually backed by a search, so the client can
    // tell a grounded fact from a recalled one.
    const grounded = Boolean(candidate?.groundingMetadata?.groundingChunks?.length);
    res.json({ text: text.trim(), model, grounded });
  } catch (err) {
    const status = err.response?.status;
    // A retired model id is the one failure that looks like a missing key from
    // inside the app, so it is named rather than folded into a 502.
    if (status === 404) {
      return res.status(502).json({ error: `Model ${model} is not available to this key.` });
    }
    console.error('[Grove] chat failed:', err.response?.data?.error?.message || err.message);
    res.status(502).json({ error: 'The model did not answer.' });
  }
});

/* ------------------------------------------------------------------ mail */

function header(payload, name) {
  const found = (payload?.headers || []).find(
    (h) => h.name.toLowerCase() === name.toLowerCase()
  );
  return found?.value ?? '';
}

/**
 * The readable body of a message.
 *
 * Gmail nests parts arbitrarily and base64url-encodes each one, so this walks
 * the tree preferring text/plain — HTML mail read aloud through a pair of
 * glasses is a wall of markup.
 */
function bodyOf(part) {
  if (!part) return '';
  if (part.mimeType === 'text/plain' && part.body?.data) {
    return Buffer.from(part.body.data, 'base64url').toString('utf8');
  }
  for (const child of part.parts || []) {
    const found = bodyOf(child);
    if (found) return found;
  }
  if (part.mimeType === 'text/html' && part.body?.data) {
    return Buffer.from(part.body.data, 'base64url')
      .toString('utf8')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s{2,}/g, ' ');
  }
  return '';
}

/**
 * GET /api/grove/mail?from=priya&q=invoice&limit=3
 *
 * Returns the few most recent matching messages, trimmed. Grove reads these
 * aloud, so the cap is low and the bodies are short on purpose: nobody wants
 * the twentieth-most-recent email recited into their ear.
 */
groveRoutes.get('/mail', async (req, res) => {
  const token = await googleToken(req.user.uid);
  if (!token) {
    return res.status(412).json({ error: 'Google is not connected.', needs: ['email'] });
  }

  const { from, q, limit } = req.query;
  const terms = [];
  if (from) terms.push(`from:${String(from).replace(/[^\w@.\- ]/g, '')}`);
  if (q) terms.push(String(q).replace(/[^\w@.\-' ]/g, ''));
  // Unread-first is the wrong default: "anything from Priya" means anything.
  const query = terms.join(' ') || 'newer_than:2d';
  const count = Math.min(Math.max(Number(limit) || 3, 1), 10);

  try {
    const list = await axios.get(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages',
      { headers: { Authorization: `Bearer ${token}` }, params: { q: query, maxResults: count } }
    );

    const ids = (list.data.messages || []).map((m) => m.id);
    if (ids.length === 0) return res.json({ query, messages: [] });

    const messages = await Promise.all(
      ids.map(async (id) => {
        const full = await axios.get(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}`,
          { headers: { Authorization: `Bearer ${token}` }, params: { format: 'full' } }
        );
        const payload = full.data.payload;
        return {
          id,
          from: header(payload, 'From'),
          subject: header(payload, 'Subject'),
          date: header(payload, 'Date'),
          snippet: full.data.snippet || '',
          body: bodyOf(payload).slice(0, 1500),
        };
      })
    );

    res.json({ query, messages });
  } catch (err) {
    const status = err.response?.status;
    if (status === 401 || status === 403) {
      return res.status(412).json({ error: 'Google access was refused. Reconnect it.' });
    }
    console.error('[Grove] mail read failed:', err.response?.data || err.message);
    res.status(502).json({ error: 'Could not read your mail.' });
  }
});

/**
 * GET /api/grove/calendar?days=1
 *
 * The Google calendar, which is very often not the phone's calendar.
 *
 * Grove reads the day out of EventKit, and EventKit only sees accounts added
 * to iOS itself. Connecting Google here grants *this server* access and puts
 * nothing on the phone — so someone can connect Google, watch it succeed, ask
 * what is on today and be told "nothing on" while looking at a full calendar.
 * That is the single most damaging failure the app has had, because it is
 * specific, confident and wrong.
 *
 * This is the other half: the calendar Google knows about, read directly.
 */
groveRoutes.get('/calendar', async (req, res) => {
  const token = await googleToken(req.user.uid);
  if (!token) {
    return res.status(412).json({ error: 'Google is not connected.', needs: ['email'] });
  }

  // Clamped: a fortnight is the longest horizon any Grove question has, and an
  // unbounded window is a slow call that gets spoken into someone's ear.
  const days = Math.min(Math.max(Number(req.query.days) || 1, 1), 14);
  const from = new Date();
  const to = new Date(from.getTime() + days * 86_400_000);

  try {
    const { data } = await axios.get(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          timeMin: from.toISOString(),
          timeMax: to.toISOString(),
          singleEvents: true,
          orderBy: 'startTime',
          maxResults: 20,
        },
      }
    );

    const events = (data.items || [])
      // A declined invitation is not on your calendar in any sense a person
      // means, and reading them out is how a free day sounds busy.
      .filter((e) => e.status !== 'cancelled')
      .filter((e) => !(e.attendees || []).some((a) => a.self && a.responseStatus === 'declined'))
      .map((e) => ({
        id: e.id,
        title: e.summary || 'Untitled',
        start: e.start?.dateTime || e.start?.date || null,
        allDay: Boolean(e.start?.date && !e.start?.dateTime),
        location: e.location || '',
      }))
      .filter((e) => e.start);

    res.json({ days, events });
  } catch (err) {
    const status = err.response?.status;
    if (status === 401 || status === 403) {
      return res.status(412).json({ error: 'Google access was refused. Reconnect it.' });
    }
    console.error('[Grove] calendar read failed:', err.response?.data || err.message);
    res.status(502).json({ error: 'Could not read your calendar.' });
  }
});

/**
 * GET /api/grove/doc?q=quarterly+plan
 *
 * Finds a document by describing it, and reads enough of it to answer.
 *
 * Two calls because they are two different questions: Drive knows which file
 * you mean, Docs knows what it says. Returning the first match's text rather
 * than a list of links, because the answer is spoken — a list of five titles
 * read into your ear is worse than one useful paragraph.
 */
groveRoutes.get('/doc', async (req, res) => {
  const token = await googleToken(req.user.uid);
  if (!token) {
    return res.status(412).json({ error: 'Google is not connected.', needs: ['email'] });
  }

  const wanted = String(req.query.q || '').replace(/[^\w.\-' ]/g, '').trim();
  if (!wanted) return res.status(400).json({ error: 'Say which document.' });

  try {
    const { data: found } = await axios.get('https://www.googleapis.com/drive/v3/files', {
      headers: { Authorization: `Bearer ${token}` },
      params: {
        q: `name contains '${wanted.replace(/'/g, "")}' and trashed = false`,
        fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
        orderBy: 'modifiedTime desc',
        pageSize: 5,
      },
    });

    const files = found.files || [];
    if (files.length === 0) return res.json({ query: wanted, files: [], text: '' });

    const doc = files.find((f) => f.mimeType === 'application/vnd.google-apps.document') ?? files[0];

    let text = '';
    if (doc.mimeType === 'application/vnd.google-apps.document') {
      const { data: body } = await axios.get(
        `https://docs.googleapis.com/v1/documents/${doc.id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      text = (body.body?.content || [])
        .flatMap((el) => el.paragraph?.elements || [])
        .map((el) => el.textRun?.content || '')
        .join('')
        .replace(/\n{2,}/g, '\n')
        .trim()
        .slice(0, 4000);
    }

    res.json({
      query: wanted,
      files: files.map((f) => ({ id: f.id, name: f.name, link: f.webViewLink, type: f.mimeType })),
      match: { id: doc.id, name: doc.name, link: doc.webViewLink },
      text,
    });
  } catch (err) {
    const status = err.response?.status;
    if (status === 401 || status === 403) {
      return res.status(412).json({ error: 'Google access was refused. Reconnect it.' });
    }
    console.error('[Grove] doc read failed:', err.response?.data || err.message);
    res.status(502).json({ error: 'Could not read that document.' });
  }
});

/**
 * GET /api/grove/contact?name=priya
 *
 * A name to an email address, via the People API.
 *
 * This is what turns "email Priya to say I'm running late" into something that
 * can actually be sent. Without it Grove has a name, no address, and has to ask
 * for a thing the person obviously knows — which is exactly the friction the
 * whole product exists to remove.
 *
 * Returns every match rather than picking one. Two people called Priya is a
 * question for the user, not something to resolve by guessing.
 */
groveRoutes.get('/contact', async (req, res) => {
  const token = await googleToken(req.user.uid);
  if (!token) {
    return res.status(412).json({ error: 'Google is not connected.', needs: ['email'] });
  }

  const name = String(req.query.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Needs a name.' });

  try {
    const { data } = await axios.get(
      'https://people.googleapis.com/v1/people:searchContacts',
      {
        headers: { Authorization: `Bearer ${token}` },
        params: { query: name, readMask: 'names,emailAddresses', pageSize: 5 },
      }
    );

    const matches = (data.results || [])
      .map((r) => ({
        name: r.person?.names?.[0]?.displayName ?? '',
        email: r.person?.emailAddresses?.[0]?.value ?? '',
      }))
      .filter((m) => m.email);

    res.json({ query: name, matches });
  } catch (err) {
    const status = err.response?.status;
    if (status === 403) {
      // The People API is enabled per-project, separately from the scope.
      return res.status(412).json({
        error: 'Contacts access was refused. Enable the People API in Google Cloud, then reconnect.',
      });
    }
    console.error('[Grove] contact lookup failed:', err.response?.data || err.message);
    res.status(502).json({ error: 'Could not look that up.' });
  }
});

/**
 * POST /api/grove/mail  { to, subject, body }
 *
 * Sends as the signed-in user. Deliberately not a draft: Grove has already
 * gated whether the user asked for something to happen, and a draft nobody can
 * see from a pair of glasses helps no one.
 */
groveRoutes.post('/mail', async (req, res) => {
  const token = await googleToken(req.user.uid);
  if (!token) {
    return res.status(412).json({ error: 'Google is not connected.', needs: ['email'] });
  }

  const { to, subject, body } = req.body || {};
  if (!to || !body) return res.status(400).json({ error: 'Needs a recipient and a body.' });

  const raw = Buffer.from(
    [
      `To: ${to}`,
      `Subject: ${subject || '(no subject)'}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      body,
    ].join('\r\n')
  ).toString('base64url');

  try {
    await axios.post(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
      { raw },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    res.json({ sent: true, to });
  } catch (err) {
    console.error('[Grove] mail send failed:', err.response?.data || err.message);
    res.status(502).json({ error: 'Could not send that.' });
  }
});

export default groveRoutes;
