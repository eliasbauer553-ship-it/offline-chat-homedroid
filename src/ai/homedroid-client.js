'use strict';

// HomeDroid Local AI speaks the OpenAI chat-completions protocol.  This module is
// deliberately the only place that knows its URL, authentication and SSE format.
function baseUrl(value) {
  const url = new URL(String(value || 'http://127.0.0.1:8090/v1'));
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw Error('Ungültige HomeDroid-Adresse.');
  // A server must never be configured to leak chat data to a public host.
  const h = url.hostname.toLowerCase();
  const privateHost = h === 'localhost' || h === '::1' || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  if (!privateHost) throw Error('Die HomeDroid-Adresse muss eine lokale oder LAN-Adresse sein.');
  return url.toString().replace(/\/$/, '');
}

function readableError(error) {
  if (error?.name === 'AbortError') return Object.assign(Error('Die lokale KI antwortet gerade nicht rechtzeitig.'), { code: 'AI_TIMEOUT' });
  return Object.assign(Error('Die lokale KI ist momentan nicht erreichbar.'), { code: 'AI_UNAVAILABLE' });
}

async function request(settings, messages, { stream = false, onDelta, signal } = {}) {
  const timeout = Math.max(1000, Math.min(Number(settings.timeout) || 120000, 300000));
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (signal) signal.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, timeout);
  try {
    const response = await fetch(baseUrl(settings.baseUrl) + '/chat/completions', {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(settings.token ? { Authorization: 'Bearer ' + settings.token } : {}) },
      body: JSON.stringify({ model: String(settings.model || 'local-model'), messages, stream, temperature: 0.2, max_tokens: Math.max(32, Math.min(Number(settings.maxTokens) || 500, 1500)) })
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    if (!stream) {
      const data = await response.json();
      const text = data?.choices?.[0]?.message?.content;
      if (typeof text !== 'string' || !text.trim()) throw Error('Leere Modellantwort');
      return text.slice(0, 24000);
    }
    if (!response.body) throw Error('HomeDroid hat keinen Streaming-Text geliefert.');
    const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '', all = '';
    const accept = line => {
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      try { const text = JSON.parse(payload)?.choices?.[0]?.delta?.content; if (typeof text === 'string') { all += text; onDelta?.(text); } } catch { /* invalid SSE event: ignore it */ }
    };
    for (;;) { const part = await reader.read(); if (part.done) break; buffer += decoder.decode(part.value, { stream: true }); let pos; while ((pos = buffer.indexOf('\n')) >= 0) { accept(buffer.slice(0, pos).replace(/\r$/, '')); buffer = buffer.slice(pos + 1); } }
    accept(buffer); if (!all.trim()) throw Error('Leere Modellantwort'); return all.slice(0, 24000);
  } catch (error) { throw readableError(error); }
  finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', stop); }
}

function test(settings) { return request(settings, [{ role: 'user', content: 'Antworte nur mit OK.' }]); }
module.exports = { baseUrl, request, test };
