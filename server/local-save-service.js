// @ts-check
/** Local development only. Hosted identity and D1 remain owned by Sites. */
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { handleSaveApi, SAVE_API_LIMITS } from './save-api.js';
import { AUTH_PATHS, safeReturnTo } from './lib/http-redirect.js';

const ROOT = resolve(import.meta.dirname, '..');
const SQLITE_WORKER_URL = new URL('./lib/sqlite-worker.js', import.meta.url);
const MIGRATION_DIR = join(import.meta.dirname, 'migrations');
const COOKIE = 'rop_local_save_session';
const SESSION_MS = 24 * 60 * 60 * 1000;
export const LOCAL_SAVE_USER = Object.freeze({ id: 'local_rop_player', email: 'player@sites.test', name: 'Local player' });

function jsonError(code, status, headers = {}) {
  return new Response(JSON.stringify({ error: code }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

function loopbackUrl(req) {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return null;
  const host = req.headers.host;
  if (typeof host !== 'string' || host.length > 256) return null;
  try {
    const origin = new URL(`http://${host}`);
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)
      || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) return null;
    if (!req.url.startsWith('/') || req.url.startsWith('//')) return null;
    const target = new URL(req.url, origin);
    return target.origin === origin.origin ? target : null;
  } catch { return null; }
}

function cookieToken(req) {
  const values = String(req.headers.cookie ?? '').split(';').map((part) => part.trim());
  const found = values.filter((part) => part.startsWith(`${COOKIE}=`));
  if (found.length !== 1) return null;
  const value = found[0].slice(COOKIE.length + 1);
  return /^[0-9a-f]{64}$/.test(value) ? value : null;
}

async function send(res, response) {
  const body = Buffer.from(await response.arrayBuffer());
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(body);
}

/** Stream Node HTTP request body directly into a bounded Web ReadableStream
 *  (zero intermediate Buffer.concat copy) so save-api.js decodes it in one pass. */
function boundedRequestStream(req, limitBytes) {
  const lengthHeader = req.headers['content-length'];
  if (lengthHeader && Number(lengthHeader) > limitBytes) {
    throw new RangeError('body_too_large');
  }
  let bytes = 0;
  let iterator = null;
  return new ReadableStream({
    start() {
      iterator = req[Symbol.asyncIterator]();
    },
    async pull(controller) {
      try {
        const { done, value } = await iterator.next();
        if (done) {
          controller.close();
          return;
        }
        const chunk = value instanceof Uint8Array ? value : Buffer.from(value);
        bytes += chunk.byteLength;
        if (bytes > limitBytes) {
          // Drain remaining upload without buffering so the client receives 413 cleanly.
          req.resume();
          controller.error(new RangeError('body_too_large'));
          return;
        }
        controller.enqueue(chunk);
      } catch (error) {
        controller.error(error);
      }
    },
    cancel() {
      req.resume();
    },
  });
}

async function openDatabase(databasePath) {
  const worker = new Worker(SQLITE_WORKER_URL, {
    workerData: { databasePath, migrationDir: MIGRATION_DIR },
  });
  let nextId = 1;
  const pending = new Map();
  let closed = false;

  const rejectAllPending = (err) => {
    for (const entry of pending.values()) entry.reject(err);
    pending.clear();
  };

  await new Promise((resolveReady, rejectReady) => {
    const onMessage = (msg) => {
      if (msg.type === 'ready') {
        worker.off('message', onMessage);
        worker.off('error', onError);
        worker.off('exit', onExit);
        resolveReady();
      } else if (msg.type === 'init-error') {
        worker.off('message', onMessage);
        worker.off('error', onError);
        worker.off('exit', onExit);
        rejectReady(new Error(msg.message));
      }
    };
    const onError = (err) => {
      worker.off('message', onMessage);
      worker.off('exit', onExit);
      rejectReady(err);
    };
    const onExit = (code) => {
      worker.off('message', onMessage);
      worker.off('error', onError);
      rejectReady(new Error(`SQLite worker exited early (${code})`));
    };
    worker.on('message', onMessage);
    worker.once('error', onError);
    worker.once('exit', onExit);
  });

  worker.on('message', (msg) => {
    const entry = pending.get(msg.id);
    if (!entry) return;
    pending.delete(msg.id);
    if (msg.ok) entry.resolve(msg.results);
    else entry.reject(new Error(msg.message || 'SQLite worker error'));
  });
  worker.on('error', (err) => {
    rejectAllPending(err);
  });
  worker.on('exit', (code) => {
    if (!closed) rejectAllPending(new Error(`SQLite worker exited unexpectedly (${code})`));
  });

  const invoke = (payload) => new Promise((resolveOp, rejectOp) => {
    if (closed) {
      rejectOp(new Error('Database closed'));
      return;
    }
    const id = nextId;
    nextId += 1;
    pending.set(id, { resolve: resolveOp, reject: rejectOp });
    worker.postMessage({ id, ...payload });
  });

  return {
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async all() {
          const results = await invoke({ type: 'all', sql, values: this.values });
          return { success: true, results };
        },
      };
    },
    async batch(statements) {
      return invoke({
        type: 'batch',
        statements: statements.map(({ sql, values }) => ({ sql, values })),
      });
    },
    close() {
      if (closed) return;
      closed = true;
      rejectAllPending(new Error('Database closed'));
      try {
        const ack = new SharedArrayBuffer(4);
        const view = new Int32Array(ack);
        worker.postMessage({ type: 'close', ack });
        Atomics.wait(view, 0, 0, 2000);
      } catch {
        /* expected: fallback directly to worker termination if worker already exited */
      }
      worker.terminate().catch(() => {
        // Ignore already-exited worker.
      });
    },
  };
}

/**
 * Persistent local DB, with opt-in mock identity independent of request headers.
 * @param {{
 *   databasePath?: string,
 *   enableMockAuth?: boolean,
 *   handleSignals?: boolean,
 * }} [options]
 */
export async function createLocalSaveService(options = {}) {
  const databasePath = options.databasePath ?? process.env.ROP_LOCAL_SAVE_DB ?? join(ROOT, '.analysis', 'local-saves', 'saves.sqlite');
  const enableMockAuth = options.enableMockAuth ?? process.env.ROP_LOCAL_AUTH === '1';
  const db = await openDatabase(databasePath === ':memory:' ? databasePath : resolve(databasePath));
  const sessions = new Map();
  let closed = false;

  const closeService = () => {
    if (closed) return;
    closed = true;
    for (const [sig, handler] of signalHandlers) process.off(sig, handler);
    signalHandlers.clear();
    sessions.clear();
    db.close();
  };

  const signalHandlers = new Map();
  if (options.handleSignals) {
    for (const sig of ['SIGINT', 'SIGTERM']) {
      const handler = () => closeService();
      signalHandlers.set(sig, handler);
      process.once(sig, handler);
    }
  }

  return {
    databasePath,
    async handleRequest(req, res) {
      let pathname;
      try { pathname = new URL(req.url, 'http://localhost').pathname; } catch { return false; }
      if (pathname !== '/api/session' && pathname !== '/api/saves' && !AUTH_PATHS.has(pathname)) return false;
      const url = loopbackUrl(req);
      if (!url) { await send(res, jsonError('loopback_required', 403)); return true; }
      if (AUTH_PATHS.has(pathname)) {
        if (req.method !== 'GET') { await send(res, jsonError('method_not_allowed', 405, { Allow: 'GET' })); return true; }
        if (!enableMockAuth || pathname === '/callback') { await send(res, jsonError('local_auth_disabled', 501)); return true; }
        if ((req.headers.origin && req.headers.origin !== url.origin) || req.headers['sec-fetch-site'] === 'cross-site') {
          await send(res, jsonError('same_origin_required', 403)); return true;
        }
        const oldToken = cookieToken(req);
        if (oldToken) sessions.delete(oldToken);
        let cookie;
        if (pathname === '/signin-with-chatgpt') {
          for (const [token, expires] of sessions) if (expires <= Date.now()) sessions.delete(token);
          if (sessions.size >= 256) sessions.delete(sessions.keys().next().value);
          const token = randomBytes(32).toString('hex');
          sessions.set(token, Date.now() + SESSION_MS);
          cookie = `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}`;
        } else cookie = `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
        await send(res, new Response(null, { status: 302, headers: { Location: safeReturnTo(url), 'Set-Cookie': cookie, 'Cache-Control': 'no-store' } }));
        return true;
      }
      try {
        const headers = new Headers();
        for (const [name, value] of Object.entries(req.headers)) {
          if (name.toLowerCase().startsWith('oai-') || value === undefined) continue;
          headers.set(name, Array.isArray(value) ? value.join(', ') : value);
        }
        const token = cookieToken(req);
        const authenticated = enableMockAuth && token && (sessions.get(token) ?? 0) > Date.now();
        if (authenticated) {
          headers.set('oai-authenticated-user-id', LOCAL_SAVE_USER.id);
          headers.set('oai-authenticated-user-email', LOCAL_SAVE_USER.email);
          headers.set('oai-authenticated-user-full-name', LOCAL_SAVE_USER.name);
        }
        const bodyStream = req.method === 'PUT' ? boundedRequestStream(req, SAVE_API_LIMITS.bodyBytes) : undefined;
        const request = new Request(url, {
          method: req.method,
          headers,
          ...(bodyStream === undefined ? {} : { body: bodyStream, duplex: 'half' }),
        });
        let response = await handleSaveApi(request, { DB: db });
        if (req.method === 'PUT' && !req.complete) req.resume();
        if (!enableMockAuth && pathname === '/api/session' && response.status === 200) {
          const session = await response.json();
          response = new Response(JSON.stringify({ ...session, loginUrl: null, logoutUrl: null }), {
            status: response.status, headers: response.headers,
          });
        }
        await send(res, response);
      } catch (error) {
        if (error instanceof RangeError && error.message === 'body_too_large') {
          // Drain without retaining the oversized body. Closing the socket while
          // the browser is still uploading can hide the 413 behind ECONNRESET.
          req.resume();
          await send(res, jsonError('save_request_too_large', 413));
        } else if (!res.headersSent) await send(res, jsonError('local_save_service_unavailable', 503));
      }
      return true;
    },
    close: closeService,
  };
}
