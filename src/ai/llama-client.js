'use strict';

// Small, dependency-free client for llama.cpp's OpenAI compatible server.
function localUrl(base) {
  const u = new URL(base || 'http://127.0.0.1:8080/v1');
  if (!['127.0.0.1', '::1', 'localhost'].includes(u.hostname)) throw new Error('Die lokale KI-Adresse muss auf dieses Gerät zeigen.');
  return u.toString().replace(/\/$/, '');
}
function config(env = process.env) {
  const requested = env.AI_BASE_URL || 'http://127.0.0.1:8080/v1'; let baseUrl='http://127.0.0.1:8080/v1', validBase=true;
  try { baseUrl=localUrl(requested); } catch { validBase=false; }
  return { enabled: (env.AI_ENABLED === '1' || env.AI_ENABLED === 'true') && validBase, validBase, baseUrl, model: String(env.AI_MODEL || 'local-model').slice(0, 120), timeout: Math.max(1000, Math.min(Number(env.AI_TIMEOUT_MS) || 120000, 300000)), maxTokens: Math.max(32, Math.min(Number(env.AI_MAX_TOKENS) || 500, 1500)), contextMessages: Math.max(1, Math.min(Number(env.AI_CONTEXT_MESSAGES) || 16, 50)), channels: new Set(String(env.AI_CHANNELS || '').split(',').map(x=>x.trim()).filter(x=>/^[A-Za-z0-9_-]{1,80}$/.test(x)).slice(0,100)) };
}
async function complete(messages, options = {}) {
  const c = { ...config(options.env), ...options };
  if (!c.enabled) throw Object.assign(new Error('Die lokale KI ist deaktiviert.'), { code: 'AI_DISABLED' });
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), c.timeout);
  try {
    const r = await fetch(localUrl(c.baseUrl) + '/chat/completions', { method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: c.model, messages, temperature: 0.2, max_tokens: c.maxTokens, stream: false }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json(); const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new Error('Leere Modellantwort');
    return text.slice(0, 24000);
  } catch (e) {
    if (e.name === 'AbortError') throw Object.assign(new Error('Die lokale KI antwortet gerade nicht rechtzeitig.'), { code: 'AI_TIMEOUT' });
    throw Object.assign(new Error('Die lokale KI ist momentan nicht erreichbar.'), { code: 'AI_UNAVAILABLE' });
  } finally { clearTimeout(timer); }
}
module.exports = { config, complete, localUrl };
