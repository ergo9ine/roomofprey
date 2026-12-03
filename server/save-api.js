import { isCloudSaveKey } from '../src/storage/cloud-saves.js';
import { safeReturnTo } from './lib/http-redirect.js';

export const SAVE_API_LIMITS = Object.freeze({
  bodyBytes: 8 * 1024 * 1024,
  valueBytes: 1536 * 1024,
  totalBytes: 16 * 1024 * 1024,
  // One snapshot query plus account creation, changes, and revision update fits
  // the D1 Free limit of 50 queries per Worker invocation.
  changes: 32,
});

const encoder = new TextEncoder();
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  Vary: 'Cookie',
};

class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...headers } });
}

function headerValue(request, name, limit, encoded = false) {
  const raw = request.headers.get(name);
  if (!raw) return null;
  let value = raw;
  if (encoded) {
    try { value = decodeURIComponent(raw); } catch { return null; }
  }
  value = value.trim();
  return value && encoder.encode(value).byteLength <= limit ? value : null;
}

/** Identity headers must come from the Sites dispatch boundary, never a public proxy. */
export function authenticatedUser(request) {
  const id = headerValue(request, 'oai-authenticated-user-id', 512);
  const email = headerValue(request, 'oai-authenticated-user-email', 512);
  if (!id || !email) return null;
  const nameEncoded = request.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8';
  return { id, email, name: headerValue(request, 'oai-authenticated-user-full-name', 1024, nameEncoded) || email };
}

async function readJson(request) {
  const length = request.headers.get('Content-Length');
  if (length && Number(length) > SAVE_API_LIMITS.bodyBytes) throw new ApiError(413, 'save_request_too_large');
  if (!request.body) throw new ApiError(400, 'invalid_save_request');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const parts = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > SAVE_API_LIMITS.bodyBytes) {
        await reader.cancel();
        throw new ApiError(413, 'save_request_too_large');
      }
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
    return JSON.parse(parts.join(''));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof RangeError && error.message === 'body_too_large') {
      throw new ApiError(413, 'save_request_too_large');
    }
    throw new ApiError(400, 'invalid_save_request');
  } finally {
    reader.releaseLock();
  }
}

function validateChanges(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
    || Object.keys(payload).some((key) => key !== 'baseRevision' && key !== 'changes')
    || !Number.isSafeInteger(payload.baseRevision) || payload.baseRevision < 0
    || payload.baseRevision >= Number.MAX_SAFE_INTEGER
    || !payload.changes || typeof payload.changes !== 'object' || Array.isArray(payload.changes)) {
    throw new ApiError(400, 'invalid_save_request');
  }
  const entries = Object.entries(payload.changes);
  if (entries.length > SAVE_API_LIMITS.changes) throw new ApiError(413, 'too_many_save_changes');
  const changes = [];
  for (const [key, value] of entries) {
    if (!isCloudSaveKey(key)) throw new ApiError(400, 'invalid_save_key');
    if (value !== null && typeof value !== 'string') throw new ApiError(400, 'invalid_save_value');
    let entryBytes = 0;
    if (typeof value === 'string') {
      const valueBytes = encoder.encode(value).byteLength;
      if (valueBytes > SAVE_API_LIMITS.valueBytes) {
        throw new ApiError(413, 'save_value_too_large');
      }
      entryBytes = encoder.encode(key).byteLength + valueBytes;
    }
    changes.push({ key, value, entryBytes });
  }
  return changes;
}

async function readSnapshot(db, userId) {
  // One statement gives a consistent revision and save snapshot during concurrent writes.
  const result = await db.prepare(`
    SELECT a.revision, e.storage_key, e.value
    FROM save_accounts AS a LEFT JOIN save_entries AS e ON e.user_id = a.user_id
    WHERE a.user_id = ?
  `).bind(userId).all();
  if (result.success === false || !Array.isArray(result.results)) throw new Error('Save read failed');
  const revision = result.results[0]?.revision ?? 0;
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('Invalid saved revision');
  const entries = Object.create(null);
  for (const row of result.results) {
    if (row.storage_key === null) continue;
    if (typeof row.storage_key !== 'string' || typeof row.value !== 'string') throw new Error('Invalid saved entry');
    if (isCloudSaveKey(row.storage_key)) entries[row.storage_key] = row.value;
  }
  return { revision, entries };
}

async function readQuotaState(db, userId) {
  // One metadata query fetches revision + per-row UTF-8 byte lengths without
  // pulling up to 16 MB of untouched save values out of SQLite/D1 on every PUT.
  const result = await db.prepare(`
    SELECT a.revision, e.storage_key,
           LENGTH(CAST(e.storage_key AS BLOB)) AS key_bytes,
           LENGTH(CAST(e.value AS BLOB)) AS value_bytes
    FROM save_accounts AS a LEFT JOIN save_entries AS e ON e.user_id = a.user_id
    WHERE a.user_id = ?
  `).bind(userId).all();
  if (result.success === false || !Array.isArray(result.results)) throw new Error('Save read failed');
  const revision = result.results[0]?.revision ?? 0;
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('Invalid saved revision');
  const entryBytesByKey = new Map();
  let totalBytes = 0;
  for (const row of result.results) {
    if (row.storage_key === null) continue;
    const keyBytes = Number(row.key_bytes);
    const valueBytes = Number(row.value_bytes);
    if (typeof row.storage_key !== 'string'
      || !Number.isSafeInteger(keyBytes) || keyBytes < 0
      || !Number.isSafeInteger(valueBytes) || valueBytes < 0) {
      throw new Error('Invalid saved entry');
    }
    if (isCloudSaveKey(row.storage_key)) {
      const rowBytes = keyBytes + valueBytes;
      const prev = entryBytesByKey.get(row.storage_key);
      if (prev !== undefined) totalBytes -= prev;
      entryBytesByKey.set(row.storage_key, rowBytes);
      totalBytes += rowBytes;
    }
  }
  return { revision, totalBytes, entryBytesByKey };
}

async function writeChanges(db, userId, payload, changes) {
  const quota = await readQuotaState(db, userId);
  if (quota.revision !== payload.baseRevision) throw new ApiError(409, 'revision_conflict');
  if (changes.length === 0) return quota.revision;
  let totalBytes = quota.totalBytes;
  for (const { key, value, entryBytes } of changes) {
    const prevBytes = quota.entryBytesByKey.get(key) ?? 0;
    if (value === null) {
      if (prevBytes > 0) {
        totalBytes -= prevBytes;
        quota.entryBytesByKey.delete(key);
      }
    } else {
      totalBytes += entryBytes - prevBytes;
      quota.entryBytesByKey.set(key, entryBytes);
    }
  }
  if (totalBytes > SAVE_API_LIMITS.totalBytes) throw new ApiError(413, 'save_account_too_large');
  const timestamp = new Date().toISOString();
  const statements = [db.prepare(`
    INSERT OR IGNORE INTO save_accounts (user_id, revision, updated_at)
    SELECT ?, 0, ? WHERE ? = 0
  `).bind(userId, timestamp, payload.baseRevision)];
  for (const { key, value } of changes) {
    if (value === null) {
      statements.push(db.prepare(`
        DELETE FROM save_entries WHERE user_id = ? AND storage_key = ?
        AND EXISTS (SELECT 1 FROM save_accounts WHERE user_id = ? AND revision = ?)
      `).bind(userId, key, userId, payload.baseRevision));
    } else {
      statements.push(db.prepare(`
        INSERT INTO save_entries (user_id, storage_key, value)
        SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM save_accounts WHERE user_id = ? AND revision = ?)
        ON CONFLICT (user_id, storage_key) DO UPDATE SET value = excluded.value
      `).bind(userId, key, value, userId, payload.baseRevision));
    }
  }
  // D1 batch is a transaction. Check the old revision on every mutation and advance
  // it last, so a concurrent stale batch changes neither entries nor the revision.
  statements.push(db.prepare(`
    UPDATE save_accounts SET revision = revision + 1, updated_at = ?
    WHERE user_id = ? AND revision = ?
  `).bind(timestamp, userId, payload.baseRevision));
  const results = await db.batch(statements);
  if (results.some((result) => result.success === false)) throw new Error('Save write failed');
  if (results.at(-1)?.meta?.changes !== 1) throw new ApiError(409, 'revision_conflict');
  return payload.baseRevision + 1;
}

/** Handle additive Sites APIs; return null for unrelated routes. */
export async function handleSaveApi(request, env = {}) {
  const url = new URL(request.url);
  if (url.pathname !== '/api/session' && url.pathname !== '/api/saves') return null;
  const allowed = url.pathname === '/api/session' ? ['GET'] : ['GET', 'PUT'];
  if (!allowed.includes(request.method)) return json({ error: 'method_not_allowed' }, 405, { Allow: allowed.join(', ') });
  const user = authenticatedUser(request);
  if (url.pathname === '/api/session') {
    const returnTo = encodeURIComponent(safeReturnTo(url));
    return json({ user, loginUrl: `/signin-with-chatgpt?return_to=${returnTo}`, logoutUrl: `/signout-with-chatgpt?return_to=${returnTo}` });
  }
  if (!user) return json({ error: 'authentication_required' }, 401);
  const expectedUserId = request.headers.get('X-Save-User-Id');
  if ((request.method === 'PUT' || expectedUserId !== null) && expectedUserId !== user.id) {
    return json({ error: 'account_changed' }, 401);
  }
  try {
    let changes;
    let payload;
    if (request.method === 'PUT') {
      if (request.headers.get('Origin') !== url.origin) throw new ApiError(403, 'same_origin_required');
      if ((request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
        throw new ApiError(415, 'json_required');
      }
      payload = await readJson(request);
      changes = validateChanges(payload);
    }
    const db = env?.DB;
    if (!db || typeof db.prepare !== 'function' || typeof db.batch !== 'function') {
      throw new ApiError(503, 'database_unavailable');
    }
    if (request.method === 'GET') return json(await readSnapshot(db, user.id));
    return json({ revision: await writeChanges(db, user.id, payload, changes) });
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.code }, error.status);
    return json({ error: 'save_service_unavailable' }, 503);
  }
}
