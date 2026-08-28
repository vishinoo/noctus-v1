/**
 * One place to ask a model for a chat completion.
 *
 * Providers are tried in cost order and the first one that answers wins, so a
 * missing or rate-limited key degrades to the next rather than failing the
 * request. Extracted from routes/indy.js when workers needed the same cascade —
 * two copies of this drifting apart is exactly how one surface quietly ends up
 * on a different model than the other.
 *
 * Returns '' when no provider is configured or every one of them failed; the
 * caller decides whether that is a 503 or a fallback reply.
 */
import OpenAI from 'openai';

const OPENAI_COMPATIBLE = [
  { env: 'GROQ_API_KEY',     name: 'groq',     baseURL: 'https://api.groq.com/openai/v1',
    model: () => process.env.GROQ_MODEL || 'openai/gpt-oss-120b' },
  { env: 'CEREBRAS_API_KEY', name: 'cerebras', baseURL: 'https://api.cerebras.ai/v1',
    model: () => 'llama-3.3-70b' },
  { env: 'TOGETHER_API_KEY', name: 'together', baseURL: 'https://api.together.xyz/v1',
    model: () => 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo' },
];

export async function completeChat({ system, messages, maxTokens = 800 }) {
  for (const p of OPENAI_COMPATIBLE) {
    if (!process.env[p.env]) continue;
    try {
      const client = new OpenAI({ apiKey: process.env[p.env], baseURL: p.baseURL });
      const resp = await client.chat.completions.create({
        model: p.model(),
        max_tokens: maxTokens,
        messages: [{ role: 'system', content: system }, ...messages],
      });
      const text = resp.choices[0]?.message?.content || '';
      if (text) return text;
    } catch (e) {
      console.warn(`[llm] ${p.name} error:`, e.message);
    }
  }

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const msg = await client.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: maxTokens,
        system,
        messages,
      });
      return msg.content[0]?.text || '';
    } catch (e) {
      console.warn('[llm] anthropic error:', e.message);
    }
  }

  return '';
}

/**
 * Pull the action block off a reply.
 *
 * Prefers a ```json / ```actions fence; falls back to a bare trailing JSON
 * array or object. Plain ``` fences are left alone — they are usually real
 * code the model is showing the user — and a bare blob only counts if every
 * entry has a string `type`, so JSON quoted mid-reply is never eaten.
 */
export function parseActions(reply) {
  const fence = reply.match(/```(?:actions|json)\n?([\s\S]*?)```/);
  if (fence) {
    const text = reply.replace(/```(?:actions|json)\n?[\s\S]*?```/, '').trim();
    const parsed = toActions(fence[1]);
    return parsed ? { text, actions: parsed } : { text, actions: [] };
  }

  // Unfenced fallback. Models drop the fence often enough that relying on it
  // means the action is silently lost AND the raw JSON is shown to the user as
  // if it were prose. Only a trailing block is considered, and only if it
  // parses to genuine action objects — so JSON the model is deliberately
  // showing mid-reply is left alone.
  const bare = reply.match(/(\[\s*\{[\s\S]*\}\s*\]|\{[\s\S]*\})\s*$/);
  if (bare) {
    const parsed = toActions(bare[1]);
    if (parsed) return { text: reply.slice(0, bare.index).trim(), actions: parsed };
  }

  return { text: reply.trim(), actions: [] };
}

/** Parse a JSON blob into action objects, or null if it isn't one. */
function toActions(raw) {
  try {
    const parsed = JSON.parse(String(raw).trim());
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const ok = list.length > 0 && list.every(a => a && typeof a.type === 'string');
    return ok ? list : null;
  } catch {
    return null;
  }
}
