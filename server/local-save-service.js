/** Local development only. Hosted identity and D1 remain owned by Sites. */
import { randomBytes, createHash } from 'node:crypto';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleSaveApi, SAVE_API_LIMITS } from './save-api.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const COOKIE = 'rop_local_save_session';
const SESSION_MS = 24 * 60 * 60 * 1000;
const AUTH_PATHS = new Set(['/signin-with-chatgpt', '/signout-with-chatgpt', '/callback']);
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

function returnPath(url) {
  const candidate = url.searchParams.get('return_to') ?? '/';
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.length > 2048
    || /[\\\u0000-\u001f\u007f]/.test(candidate)) return '/';
  try {
    const target = new URL(candidate, url.origin);
    if (target.origin !== url.origin || AUTH_PATHS.has(target.pathname)) return '/';
    return `${target.pathname}${target.search}${target.hash}`;
  } catch { return '/'; }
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

async function limitedBody(req) {
  const length = req.headers['content-length'];
  if (length && Number(length) > SAVE_API_LIMITS.bodyBytes) throw new RangeError('body_too_large');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.byteLength;
    if (bytes > SAVE_API_LIMITS.bodyBytes) throw new RangeError('body_too_large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, bytes);
}

async function openDatabase(path) {
  const { DatabaseSync } = await import('node:sqlite');
  if (path !== ':memory:') await mkdir(dirname(path), { recursive: true });
  const sqlite = new DatabaseSync(path);
  try {
    sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    sqlite.exec('CREATE TABLE IF NOT EXISTS local_save_migrations (name TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TEXT NOT NULL)');
    const migrationDir = fileURLToPath(new URL('./migrations/', import.meta.url));
    for (const name of (await readdir(migrationDir)).filter((file) => /^\d[^/\\]*\.sql$/.test(file)).sort()) {
      const sql = await readFile(join(migrationDir, name), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const applied = sqlite.prepare('SELECT sha256 FROM local_save_migrations WHERE name = ?').get(name);
      if (applied) {
        if (applied.sha256 !== checksum) throw new Error(`Previously applied local migration changed: ${name}`);
        continue;
      }
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        sqlite.exec(sql);
        sqlite.prepare('INSERT INTO local_save_migrations (name, sha256, applied_at) VALUES (?, ?, ?)').run(name, checksum, new Date().toISOString());
        sqlite.exec('COMMIT');
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    }
  } catch (error) { sqlite.close(); throw error; }
  return {
    prepare(sql) {
      return {
        sql, values: [],
        bind(...values) { this.values = values; return this; },
        async all() { return { success: true, results: sqlite.prepare(sql).all(...this.values) }; },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(({ sql, values }) => ({
          success: true, meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) },
        }));
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
    close() { sqlite.close(); },
  };
}

/** Persistent local DB, with opt-in mock identity independent of request headers. */
export async function createLocalSaveService(options = {}) {
  const databasePath = options.databasePath ?? process.env.ROP_LOCAL_SAVE_DB ?? join(ROOT, '.analysis', 'local-saves', 'saves.sqlite');
  const enableMockAuth = options.enableMockAuth ?? process.env.ROP_LOCAL_AUTH === '1';
  const db = await openDatabase(databasePath === ':memory:' ? databasePath : resolve(databasePath));
  const sessions = new Map();
  let closed = false;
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
        await send(res, new Response(null, { status: 302, headers: { Location: returnPath(url), 'Set-Cookie': cookie, 'Cache-Control': 'no-store' } }));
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
        const body = req.method === 'PUT' ? await limitedBody(req) : undefined;
        const request = new Request(url, { method: req.method, headers, ...(body === undefined ? {} : { body }) });
        let response = await handleSaveApi(request, { DB: db });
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
    close() {
      if (closed) return;
      closed = true;
      sessions.clear();
      db.close();
    },
  };
}
