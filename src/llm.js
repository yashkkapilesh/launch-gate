// Optional, opt-in "flight director's note" (BYOK). Never runs unless --llm is passed and a
// provider is configured. It writes a short commentary from the station results; it never
// changes a call, the readiness number or the exit code.
// Sent, and nothing else: launch name and version, the countdown, and per station its name,
// call and one-line result (and fix). No file contents are sent.

const DEFAULT_MODELS = { anthropic: 'claude-sonnet-5-5', openai: 'gpt-4o-mini', ollama: 'llama3.1' };

/**
 * @typedef {{ name: 'anthropic' | 'openai' | 'ollama', model: string, url: string, headers: Record<string, string> }} Provider
 */

/** Remote providers must use HTTPS; plain HTTP only for localhost. @param {string} url */
export function assertSafeUrl(url) {
  const u = new URL(url);
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw new Error(`Refusing non-HTTPS LLM endpoint: ${u.origin}`);
}

/**
 * Pick a provider from environment variables. Keys are never logged or written.
 * @param {Record<string, string | undefined>} env
 * @returns {Provider | null}
 */
export function detectProvider(env = process.env) {
  const pick = (env.LAUNCH_GATE_LLM || '').toLowerCase();
  const model = env.LAUNCH_GATE_MODEL;
  if ((pick === 'anthropic' || !pick) && env.ANTHROPIC_API_KEY) {
    return { name: 'anthropic', model: model || DEFAULT_MODELS.anthropic, url: 'https://api.anthropic.com/v1/messages', headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' } };
  }
  if ((pick === 'openai' || !pick) && env.OPENAI_API_KEY) {
    const base = (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    assertSafeUrl(base);
    return { name: 'openai', model: model || DEFAULT_MODELS.openai, url: `${base}/chat/completions`, headers: { 'content-type': 'application/json', authorization: `Bearer ${env.OPENAI_API_KEY}` } };
  }
  if ((pick === 'ollama' || !pick) && env.OLLAMA_HOST) {
    const host = (/^https?:\/\//.test(env.OLLAMA_HOST) ? env.OLLAMA_HOST : `http://${env.OLLAMA_HOST}`).replace(/\/+$/, '');
    assertSafeUrl(host);
    return { name: 'ollama', model: model || DEFAULT_MODELS.ollama, url: `${host}/api/chat`, headers: { 'content-type': 'application/json' } };
  }
  return null;
}

export const SYSTEM =
  'You are a launch flight director writing a note for a product manager after a deterministic go/no-go poll. ' +
  'In at most 3 plain sentences: say whether to hold, what to fix first and who probably owns it. ' +
  'Use only the facts given. Do not change any call. No markdown, no emoji.';

/**
 * Exactly what is sent (also printed by --llm --dry-run).
 * @param {import('./gate.js').Report} r
 */
export function payload(r) {
  const lines = [
    `Launch: ${r.launch.name}${r.launch.version ? ` ${r.launch.version}` : ''}`,
    `Verdict: ${r.verdict.toUpperCase()}, readiness ${r.counts.go}/${r.counts.total}${r.countdown ? `, ${r.countdown.short} to launch` : ''}`,
    ...r.stations.map((s) => `- ${s.name}: ${s.call.toUpperCase()}. ${s.summary}${s.fix && s.call !== 'go' ? ` Fix: ${s.fix}` : ''}`),
  ];
  return lines.join('\n').slice(0, 6000);
}

/**
 * @param {Provider} p @param {string} user @param {typeof fetch} fetchImpl
 */
async function call(p, user, fetchImpl) {
  /** @type {any} */
  let body;
  if (p.name === 'anthropic') body = { model: p.model, max_tokens: 300, temperature: 0, system: SYSTEM, messages: [{ role: 'user', content: user }] };
  else if (p.name === 'openai') body = { model: p.model, temperature: 0, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
  else body = { model: p.model, stream: false, options: { temperature: 0 }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
  const res = await fetchImpl(p.url, { method: 'POST', headers: p.headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${p.name} HTTP ${res.status}`);
  const data = /** @type {any} */ (await res.json());
  const text = p.name === 'anthropic' ? data?.content?.[0]?.text : p.name === 'openai' ? data?.choices?.[0]?.message?.content : data?.message?.content;
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 600);
}

/**
 * Add an unverified note to the report. Deterministic fields are never touched.
 * @param {import('./gate.js').Report} r
 * @param {{ env?: Record<string, string | undefined>, fetchImpl?: typeof fetch, log?: (s: string) => void }} [o]
 */
export async function addNote(r, o = {}) {
  const log = o.log ?? ((s) => process.stderr.write(`${s}\n`));
  const provider = detectProvider(o.env ?? process.env);
  if (!provider) {
    log('launch-gate: --llm given but no provider configured (set ANTHROPIC_API_KEY, OPENAI_API_KEY or OLLAMA_HOST). Continuing without a note.');
    return null;
  }
  log(`launch-gate: --llm sending station names, calls and one-line results to ${provider.name} (${provider.model}). No file contents.`);
  try {
    const note = await call(provider, payload(r), o.fetchImpl ?? fetch);
    if (note) r.llm = { provider: provider.name, note };
  } catch (e) {
    log(`launch-gate: LLM call failed: ${/** @type {Error} */ (e).message}`);
  }
  return r.llm ?? null;
}
