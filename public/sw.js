/**
 * [p6-PH3] roomofprey pack-6 service worker (XS-G1 / PH2 S6 P4 / PH1 PH-13).
 *
 * What it does: after one online visit, the shell (page + css + bundle) and the
 * title's data are served from Cache Storage, so a repeat visit costs ~0 bytes
 * and the game boots offline. Same-origin only; no special host headers assumed
 * (the deploy target is static hosting - GPT Sites, README section Deploy).
 *
 * How it stays out of the first boot's way: NOTHING is prefetched during the
 * boot. The install only takes over (skipWaiting); shell precache + the full
 * bodies of Range-served URLs fill when the worker has been fetch-quiet for
 * IDLE_MS (concurrency 2), when a client posts 'rop3-fill-now', or by a quiet
 * check that retries after an activate until the work runs out (a deploy update
 * landing after the boot's last fetch would otherwise never fill; a busy boot
 * skips every check untouched).
 *
 * Versioning: the build stamps BUILD_ID (content hash) and the PRECACHE list
 * into this file's dist copy (scripts/build.mjs). Cache names carry the id; an
 * activate purges every rop-ph3-* cache that is not this build's. Unstamped
 * copies are never registered (only the built index.html registers).
 *
 * Rules, all deliberate:
 * - GET + same-origin only; the worker script itself is never intercepted.
 * - Account/API URLs bypass caching, idle fill and shell fallback entirely.
 * - Cache-Control no-store/private responses are neither stored nor reused.
 * - Navigations are network-first with a cached-shell fallback (offline play).
 * - Everything else is cache-first. Only 200 full bodies are stored (the Cache
 *   API rejects 206); a Range request over a cached body is answered 206 from
 *   the slice, and a Range miss is served live while the full body is queued
 *   for the idle fill (so the first visit keeps PH2's Range savings byte for
 *   byte, and the repeat visit serves from cache).
 * - No console.* anywhere (a worker console error would surface in the page).
 * - Quota/cache failures are caught and stop the fill; serving never throws
 *   for a cache problem (an uncached offline fetch still rejects, as ever).
 */
'use strict';

/* eslint-disable no-undef -- service-worker globals (this file is public/, outside the linted roots) */

const BUILD_ID = '__ROP_BUILD_ID__';
const PRECACHE = __ROP_PRECACHE__;
const SHELL_CACHE = `rop-ph3-shell-${BUILD_ID}`;
const DATA_CACHE = `rop-ph3-data-${BUILD_ID}`;
const CACHE_PREFIX = 'rop-ph3-';
const IDLE_MS = 8000;
const FILL_CONCURRENCY = 2;
/** Idle-fill budget for audio/* full bodies (story order: the opening first). */
const AUDIO_FILL_BYTES = 64 * 1024 * 1024;

const wantedData = new Set();
const wantedAudio = new Set();
let audioFilledBytes = 0;
let idleTimer = null;
let filling = false;
let quotaDead = false;
let lastFetchAt = 0;

const isAudioUrl = (url) => url.includes('/audio/');

/** Identity/save routes at origin root and under a subdirectory deployment. */
function isPrivateUrl(raw) {
  let url;
  try { url = new URL(raw, self.location); } catch { return false; }
  if (url.origin !== self.location.origin) return false;
  const basePath = new URL('.', self.location).pathname;
  const paths = [url.pathname];
  if (basePath !== '/' && url.pathname.startsWith(basePath)) {
    paths.push(`/${url.pathname.slice(basePath.length)}`);
  }
  return paths.some((path) => path === '/api' || path.startsWith('/api/')
    || ['/signin-with-chatgpt', '/signout-with-chatgpt', '/callback'].includes(path));
}

function cacheableResponse(res) {
  if (!res || res.status !== 200) return false;
  const directives = res.headers.get('cache-control') || '';
  return !/(?:^|,)\s*(?:no-store|private)\s*(?:=|,|$)/i.test(directives);
}

function noteQuota(err) {
  if (err && (err.name === 'QuotaExceededError' || err.code === 22)) quotaDead = true;
}

function wantFull(url) {
  if (quotaDead) return;
  if (isPrivateUrl(url)) return;
  if (url.endsWith('/sw.js')) return;
  const set = isAudioUrl(url) ? wantedAudio : wantedData;
  if (set.size < 15000) set.add(url);
}

function hasWork() {
  return !quotaDead && (wantedData.size > 0 || wantedAudio.size > 0 || precacheLeft() > 0);
}

function precacheLeft() {
  return Array.isArray(PRECACHE) ? PRECACHE.length : 0;
}

function pokeIdle() {
  if (idleTimer || filling || !hasWork()) return;
  idleTimer = setTimeout(() => { idleTimer = null; fillPending(); }, IDLE_MS);
}

/** Parse one single/suffix byte range. Returns {from,to} over size, or null. */
function parseRange(header, size) {
  if (typeof header !== 'string') return null;
  const spec = header.trim();
  if (!spec.startsWith('bytes=')) return null;
  const list = spec.slice('bytes='.length).split(',');
  if (list.length !== 1) return null;
  const dash = list[0].indexOf('-');
  if (dash < 0) return null;
  const first = list[0].slice(0, dash).trim();
  const last = list[0].slice(dash + 1).trim();
  if (first === '' && last === '') return null;
  if (size === 0) return null;
  if (first === '') {
    const n = Number(last);
    if (!Number.isInteger(n) || n <= 0) return null;
    return { from: Math.max(0, size - n), to: size - 1 };
  }
  if (!/^\d+$/.test(first)) return null;
  const from = Number(first);
  if (from >= size) return null;
  let to = size - 1;
  if (last !== '') {
    if (!/^\d+$/.test(last)) return null;
    const end = Number(last);
    if (end < from) return null;
    to = Math.min(end, size - 1);
  }
  return { from, to };
}

async function sliceCached(cached, rangeHeader) {
  const buf = await cached.arrayBuffer();
  const r = parseRange(rangeHeader, buf.byteLength);
  if (!r) return null;
  const type = cached.headers.get('content-type') || 'application/octet-stream';
  return new Response(buf.slice(r.from, r.to + 1), {
    status: 206,
    headers: {
      'Content-Type': type,
      'Content-Length': String(r.to - r.from + 1),
      'Content-Range': `bytes ${r.from}-${r.to}/${buf.byteLength}`,
      'Accept-Ranges': 'bytes',
    },
  });
}

async function cacheFirst(req) {
  const range = req.headers.get('Range') || req.headers.get('range');
  const hit = await caches.match(req);
  if (hit && cacheableResponse(hit)) {
    if (!range) return hit;
    const sliced = await sliceCached(hit.clone(), range).catch(() => null);
    if (sliced) return sliced;
  }
  if (range) {
    // A Range miss is served live (never cached: the Cache API rejects 206)
    // and its full body is queued for the idle fill.
    try { wantFull(req.url); } catch { /* never break serving */ }
    return fetch(req);
  }
  try {
    const res = await fetch(req);
    if (cacheableResponse(res) && !quotaDead) {
      const copy = res.clone();
      caches.open(DATA_CACHE).then((c) => c.put(req, copy)).catch(noteQuota);
    }
    return res;
  } catch (err) {
    const again = await caches.match(req).catch(() => null);
    if (again && cacheableResponse(again)) return again;
    throw err;
  }
}

async function navigateWithShellFallback(req) {
  try {
    const res = await fetch(req);
    return res;
  } catch (err) {
    const shell = await caches.match(new URL('index.html', self.location).href).catch(() => null);
    if (shell) return shell;
    throw err;
  }
}

async function fillOne(url, cacheName) {
  if (isPrivateUrl(url)) return 0;
  const cached = await caches.match(url).catch(() => null);
  if (cached && cacheableResponse(cached)) return 0;
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!cacheableResponse(res)) return 0;
  const buf = await res.arrayBuffer();
  const type = res.headers.get('content-type') || 'application/octet-stream';
  const cache = await caches.open(cacheName);
  await cache.put(url, new Response(buf, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(buf.byteLength) } }));
  return buf.byteLength;
}

async function fillPending() {
  if (filling || quotaDead) return;
  filling = true;
  try {
    // The shell first (page + css + bundle + the title's manifest part).
    if (Array.isArray(PRECACHE)) {
      for (let i = 0; i < PRECACHE.length && !quotaDead;) {
        const batch = PRECACHE.splice(i, i + FILL_CONCURRENCY);
        if (batch.length === 0) break;
        await Promise.all(batch.map(async (rel) => {
          try {
            await fillOne(new URL(rel, self.location).href, SHELL_CACHE);
          } catch (err) { noteQuota(err); }
        }));
      }
    }
    // Then every queued data body, oldest (most title-critical) first.
    for (const url of [...wantedData]) {
      if (quotaDead) break;
      wantedData.delete(url);
      try {
        await fillOne(url, DATA_CACHE);
      } catch (err) { noteQuota(err); }
    }
    // Audio opportunistically, within budget.
    for (const url of [...wantedAudio]) {
      if (quotaDead || audioFilledBytes >= AUDIO_FILL_BYTES) break;
      wantedAudio.delete(url);
      try {
        audioFilledBytes += await fillOne(url, DATA_CACHE);
      } catch (err) { noteQuota(err); }
    }
  } finally {
    filling = false;
    if (hasWork()) pokeIdle();
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.resolve().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX)).map(async (key) => {
        // Also purge this build: an earlier worker may have cached API data.
        try {
          const cache = await caches.open(key);
          const requests = await cache.keys();
          await Promise.allSettled(requests.filter((request) => isPrivateUrl(request.url))
            .map((request) => cache.delete(request)));
        } catch { /* private requests still bypass all cache reads */ }
        if (key !== SHELL_CACHE && key !== DATA_CACHE) {
          try { await caches.delete(key); } catch { /* do not block takeover */ }
        }
      }));
    } catch { /* an old cache that will not delete never blocks the new worker */ }
    try {
      await self.clients.claim();
    } catch { /* claiming never blocks the new worker */ }
    // A worker that activates into quiet (e.g. a deploy update landing after the boot's
    // last fetch) would otherwise never fill: keep checking for quiet until the work runs
    // out. A busy boot skips every check untouched (lazy behavior preserved); the timer ends
    // itself when the fill completes, and a killed worker is re-poked by later fetches.
    try {
      const retry = setInterval(() => {
        try {
          if (quotaDead || !hasWork()) { clearInterval(retry); return; }
          if (!filling && Date.now() - lastFetchAt >= IDLE_MS) fillPending();
        } catch { /* the next tick retries */ }
      }, IDLE_MS);
      void retry;
    } catch { /* a missed fill is retried on the next fetch event */ }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Exclude these before idle accounting, cache reads and navigation fallback.
  if (isPrivateUrl(url.href)) return;
  if (url.pathname.endsWith('/sw.js')) return;
  lastFetchAt = Date.now();
  try { pokeIdle(); } catch { /* never break serving */ }
  if (req.mode === 'navigate') {
    event.respondWith(navigateWithShellFallback(req));
    return;
  }
  event.respondWith(cacheFirst(req));
});

self.addEventListener('message', (event) => {
  if (event && event.data === 'rop-account-api-safe') {
    try { event.ports?.[0]?.postMessage({ accountApiSafe: true }); } catch { /* client may have gone */ }
    return;
  }
  if (event && event.data === 'rop3-fill-now') {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    fillPending();
  }
});
