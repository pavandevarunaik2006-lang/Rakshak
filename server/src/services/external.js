// Polite client for free external services: timeouts, response caching and a
// per-host minimum interval between requests (Nominatim and the public OSRM
// demo server both ask for at most 1 request per second).
import { config } from '../config.js';
import { HttpError } from '../middleware/error.js';

const cache = new Map();
const lastCall = new Map();
const queues = new Map();
const MAX_CACHE = 500;

function remember(key, value, ttlMs) {
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, { value, expires: Date.now() + ttlMs });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function throttled(host, minIntervalMs, fn) {
  const prev = queues.get(host) || Promise.resolve();
  const run = prev.catch(() => {}).then(async () => {
    const wait = (lastCall.get(host) || 0) + minIntervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall.set(host, Date.now());
    return fn();
  });
  queues.set(host, run);
  return run;
}

export async function fetchJson(url, { ttlMs = 60_000, minIntervalMs = 0, timeoutMs = 12_000, service = 'external service' } = {}) {
  const hit = cache.get(url);
  if (hit && hit.expires > Date.now()) return hit.value;
  const host = new URL(url).host;
  const doFetch = async () => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: { 'User-Agent': config.services.userAgent, Accept: 'application/json', 'Accept-Language': 'en' },
      });
      if (res.status === 429) throw new HttpError(503, `${service} is rate-limiting requests. Please try again shortly.`);
      if (!res.ok && res.status >= 500) throw new HttpError(503, `${service} is unavailable right now (HTTP ${res.status}).`);
      const body = await res.json();
      return { status: res.status, body };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(503, `${service} could not be reached. Check your internet connection.`);
    } finally {
      clearTimeout(t);
    }
  };
  const result = minIntervalMs ? await throttled(host, minIntervalMs, doFetch) : await doFetch();
  if (result.status < 400) remember(url, result, ttlMs);
  return result;
}
