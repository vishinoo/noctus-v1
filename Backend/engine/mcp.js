/**
 * MCP (Model Context Protocol) client — Node 18 compatible.
 *
 * Implements the MCP Streamable HTTP transport using plain axios (JSON-RPC 2.0).
 * No SDK dependency — works on Node 18+.
 *
 * Built-in tools (web_search, web_fetch, rss_fetch, extract_content) require
 * zero configuration and no API keys.
 *
 * External MCP server tools:
 *   POST <serverUrl>  body: { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments } }
 *
 * Free search API keys (set in .env):
 *   BRAVE_SEARCH_API_KEY  — https://api.search.brave.com  (2000/month free)
 *   SERPER_API_KEY        — https://serper.dev            (2500/month free)
 *   TAVILY_API_KEY        — https://tavily.com            (1000/month free, best for AI)
 *   (no key needed)       — DuckDuckGo Lite fallback       (unlimited, slower)
 */

import axios from 'axios';
import * as cheerio from 'cheerio';

// DuckDuckGo Lite wraps every result in a same-site redirect link
// (//duckduckgo.com/l/?uddg=<encoded-real-url>&rut=...) instead of linking
// directly. Left as-is, that protocol-relative URL fails downstream (web_fetch
// can't resolve it without a base, and it's not even the real destination) —
// unwrap it to the actual URL DuckDuckGo would redirect to.
function resolveDuckDuckGoUrl(href) {
  try {
    const full = href.startsWith('//') ? `https:${href}` : href;
    const real = new URL(full, 'https://duckduckgo.com').searchParams.get('uddg');
    return real ? decodeURIComponent(real) : full;
  } catch {
    return href;
  }
}

// ── SSRF guard — blocks requests to private/internal IPs ──────────────────────
const PRIVATE_HOST_RE = /^(localhost|0\.0\.0\.0|127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.|::1$|fc00:|fd)/i;

export function assertSafeUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error(`Invalid URL: ${raw}`); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error(`Blocked protocol "${u.protocol}" in URL: ${raw}`);
  if (PRIVATE_HOST_RE.test(u.hostname)) throw new Error(`Blocked private/internal URL: ${raw}`);
}

// GET with SSRF-safe redirect handling: axios's default maxRedirects follows
// 3xx responses without re-checking the new target, so a public URL that
// redirects to a private/internal address would slip past assertSafeUrl's
// one-time check on the original URL. Follow redirects manually instead,
// re-validating every hop.
export async function safeGet(url, options = {}, maxHops = 5) {
  assertSafeUrl(url);
  let currentUrl = url;
  for (let i = 0; i <= maxHops; i++) {
    const r = await axios.get(currentUrl, {
      ...options,
      maxRedirects: 0,
      validateStatus: s => (s >= 200 && s < 300) || (s >= 300 && s < 400),
    });
    if (r.status >= 300 && r.status < 400 && r.headers.location) {
      currentUrl = new URL(r.headers.location, currentUrl).toString();
      assertSafeUrl(currentUrl);
      continue;
    }
    return r;
  }
  throw new Error(`Too many redirects fetching ${url}`);
}

// ── Built-in tools (always available, zero config) ──────────────────────────

const BUILTIN = {

  async web_search({ query, count = 5 } = {}) {
    if (!query) return { error: 'query is required', results: [] };
    const n = Math.min(count, 10);

    if (process.env.BRAVE_SEARCH_API_KEY) {
      const r = await axios.get('https://api.search.brave.com/res/v1/web/search', {
        headers: { 'X-Subscription-Token': process.env.BRAVE_SEARCH_API_KEY, Accept: 'application/json' },
        params: { q: query, count: n },
        timeout: 8000,
      });
      return {
        query, source: 'brave',
        results: (r.data.web?.results || []).slice(0, n).map(i => ({
          title: i.title, url: i.url,
          snippet: i.description || (i.extra_snippets || [])[0] || '',
        })),
      };
    }

    if (process.env.SERPER_API_KEY) {
      const r = await axios.post('https://google.serper.dev/search',
        { q: query, num: n },
        { headers: { 'X-API-KEY': process.env.SERPER_API_KEY, 'Content-Type': 'application/json' }, timeout: 8000 }
      );
      return {
        query, source: 'serper',
        results: (r.data.organic || []).slice(0, n).map(i => ({ title: i.title, url: i.link, snippet: i.snippet || '' })),
      };
    }

    if (process.env.TAVILY_API_KEY) {
      const r = await axios.post('https://api.tavily.com/search',
        { query, max_results: n, api_key: process.env.TAVILY_API_KEY },
        { timeout: 8000 }
      );
      return {
        query, source: 'tavily',
        results: (r.data.results || []).slice(0, n).map(i => ({ title: i.title, url: i.url, snippet: i.content || '' })),
      };
    }

    // DuckDuckGo Lite — no key, no registration (may be rate-limited)
    try {
      const r = await axios.get('https://lite.duckduckgo.com/lite/', {
        params: { q: query, kl: 'us-en' },
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Noctus/1.0)' },
        timeout: 9000,
      });
      const $ = cheerio.load(r.data);
      const results = [];
      $('a.result-link').each((_, el) => {
        if (results.length >= n) return;
        const href = $(el).attr('href') || '';
        const snippet = $(el).closest('tr').next('tr').find('.result-snippet').text().trim();
        results.push({ title: $(el).text().trim(), url: resolveDuckDuckGoUrl(href), snippet });
      });
      return { query, source: 'duckduckgo', results };
    } catch {
      return {
        query, source: 'none', results: [],
        note: 'No search API configured. Add BRAVE_SEARCH_API_KEY, SERPER_API_KEY, or TAVILY_API_KEY to .env for reliable results.',
      };
    }
  },

  async web_fetch({ url, maxLength = 5000 } = {}) {
    if (!url) return { error: 'url is required' };
    const r = await safeGet(url, {
      timeout: 12000,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Noctus/1.0)' },
      maxContentLength: 2 * 1024 * 1024,
    });
    const $ = cheerio.load(r.data);
    $('script, style, nav, footer, header, aside, .ad, [class*="cookie"], [class*="banner"]').remove();
    const title = $('title').text().trim();
    const main  = $('main, article, [role="main"]').first();
    const body  = (main.length ? main : $('body')).text().replace(/\s+/g, ' ').trim();
    return { url, title, content: body.slice(0, maxLength), fetchedAt: new Date().toISOString() };
  },

  async extract_content({ url, selector, maxLength = 6000 } = {}) {
    if (!url) return { error: 'url is required' };
    const r = await safeGet(url, { timeout: 10000, headers: { 'User-Agent': 'Mozilla/5.0' } });
    const $ = cheerio.load(r.data);
    const target = selector ? $(selector) : $('main, article, [role="main"]').first();
    const text   = (target.length ? target : $('body')).text().replace(/\s+/g, ' ').trim();
    return { url, content: text.slice(0, maxLength), selector: selector || 'auto' };
  },

  async rss_fetch({ url, limit = 10 } = {}) {
    if (!url) return { error: 'url is required', items: [] };
    const r = await safeGet(url, { timeout: 8000, headers: { 'User-Agent': 'Mozilla/5.0' } });
    const $ = cheerio.load(r.data, { xmlMode: true });
    const items = [];
    $('item, entry').each((_, el) => {
      if (items.length >= limit) return;
      const $el = $(el);
      items.push({
        title:       $el.find('title').first().text().trim(),
        link:        $el.find('link').first().text().trim() || $el.find('link').first().attr('href') || '',
        description: $el.find('description, summary, content').first().text().replace(/<[^>]*>/g, '').trim().slice(0, 400),
        pubDate:     $el.find('pubDate, published, updated').first().text().trim(),
      });
    });
    return { url, items, count: items.length, fetchedAt: new Date().toISOString() };
  },

};

export const BUILTIN_MCP_TOOLS = Object.keys(BUILTIN);

// ── Remote MCP server (JSON-RPC 2.0) ────────────────────────────────────────

let _rpcId = 1;

async function rpcCall(serverUrl, method, params = {}) {
  assertSafeUrl(serverUrl);
  const r = await axios.post(serverUrl, {
    jsonrpc: '2.0',
    id: _rpcId++,
    method,
    params,
  }, {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    timeout: 15000,
    // No redirect-following: a JSON-RPC MCP endpoint redirecting is not a
    // normal case, and auto-following would bypass assertSafeUrl's one-time
    // check on the original serverUrl (same SSRF class as the GET helper above).
    maxRedirects: 0,
  });
  if (r.data.error) throw new Error(`MCP error: ${r.data.error.message}`);
  return r.data.result;
}

export async function callMcpTool(serverUrl, toolName, args = {}) {
  // Built-in tools take priority
  if (BUILTIN[toolName]) return BUILTIN[toolName](args);

  // Remote MCP server
  if (!serverUrl) throw new Error(`Unknown built-in tool "${toolName}". Available: ${BUILTIN_MCP_TOOLS.join(', ')}`);
  const result = await rpcCall(serverUrl, 'tools/call', { name: toolName, arguments: args });
  const content = Array.isArray(result?.content) ? result.content : [];
  const text    = content.filter(c => c.type === 'text').map(c => c.text).join('\n');
  return { result: text || result, toolName, serverUrl };
}

export async function listMcpTools(serverUrl) {
  const builtin = BUILTIN_MCP_TOOLS.map(name => ({ name, description: `Built-in: ${name} (no key required)`, builtin: true }));
  if (!serverUrl) return builtin;
  try {
    const result = await rpcCall(serverUrl, 'tools/list', {});
    const remote = (result?.tools || []).map(t => ({ ...t, builtin: false }));
    return [...builtin, ...remote];
  } catch (err) {
    return [...builtin, { error: `Could not reach ${serverUrl}: ${err.message}` }];
  }
}

// Resolve {{variable}} placeholders inside an MCP tool-args object, recursively.
// A string value that's *exactly* one placeholder (e.g. "{{count}}") resolves
// to the variable's real type (number, array, object, ...). A placeholder
// embedded inside a larger string (e.g. "news about {{topic}}") is substituted
// as plain text. This avoids the JSON-corruption bug of stringify-then-regex-
// replace-then-parse, where inserting a JSON-quoted value inside an
// already-quoted JSON string produces invalid JSON.
function resolveMcpArgs(value, vars) {
  if (typeof value === 'string') {
    const exact = value.match(/^\{\{(\w+(?:\.\w+)*)\}\}$/);
    if (exact) {
      const val = exact[1].split('.').reduce((o, k) => (o?.[k] !== undefined ? o[k] : undefined), vars);
      return val !== undefined ? val : `[${exact[1]}]`;
    }
    return value.replace(/\{\{(\w+(?:\.\w+)*)\}\}/g, (_, path) => {
      const val = path.split('.').reduce((o, k) => (o?.[k] !== undefined ? o[k] : undefined), vars);
      if (val === undefined) return `[${path}]`;
      return typeof val === 'object' ? JSON.stringify(val) : String(val);
    });
  }
  if (Array.isArray(value)) return value.map(v => resolveMcpArgs(v, vars));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = resolveMcpArgs(v, vars);
    return out;
  }
  return value;
}

// ── Workflow node runner ─────────────────────────────────────────────────────

export async function runMcpNode(node, context) {
  const { serverUrl, tool, args: rawArgs = {} } = node.config || {};
  if (!tool) throw new Error('MCP node: set config.tool (e.g. "web_search", "web_fetch", or any remote tool name)');

  // {{variable}} substitution from context
  const vars = { ...(context.triggerPayload || {}) };
  for (const [k, v] of Object.entries(context)) {
    if (k !== 'triggerPayload' && k !== '__uid' && k !== '__instanceId' && k !== '__memory' && v && typeof v === 'object') {
      Object.assign(vars, v);
    }
  }
  const resolved = resolveMcpArgs(rawArgs, vars);

  const result = await callMcpTool(serverUrl || null, tool, resolved);
  return { ...result, nodeLabel: node.label };
}
