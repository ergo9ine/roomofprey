import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleSaveApi, SAVE_API_LIMITS } from '../server/save-api.js';

const ORIGIN = 'https://roomofprey.example';
const QUICK_KEY = 'roomofprey.save.quick:0';
const PROFILE_KEY = 'roomofprey.profile';

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(readFileSync(new URL('../server/migrations/0000_cloud_saves.sql', import.meta.url), 'utf8'));
  let failBatchAt = -1;
  return {
    sqlite,
    setFailure(index) { failBatchAt = index; },
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async all() { return { success: true, results: sqlite.prepare(sql).all(...this.values) }; },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((statement, index) => {
          if (index === failBatchAt) throw new Error('Injected database failure');
          const result = sqlite.prepare(statement.sql).run(...statement.values);
          return { success: true, meta: { changes: Number(result.changes) } };
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function request(path = '/api/saves', { user = 'alice', method = 'GET', body, headers = {} } = {}) {
  const identity = user ? { 'oai-authenticated-user-id': user, 'oai-authenticated-user-email': `${user}@example.com` } : {};
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { ...identity, ...(method === 'PUT' ? { Origin: ORIGIN, 'Content-Type': 'application/json', 'X-Save-User-Id': user ?? '' } : {}), ...headers },
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  });
}

async function put(db, changes, baseRevision = 0, options = {}) {
  return handleSaveApi(request('/api/saves', { method: 'PUT', body: { baseRevision, changes }, ...options }), { DB: db });
}

test('session exposes dispatch identity, encoded name, safe platform auth URLs, and no cache', async () => {
  const response = await handleSaveApi(request('/api/session?returnTo=%2Fplay%3Fgame%3D5', {
    headers: { 'oai-authenticated-user-full-name': '%ED%99%8D%EA%B8%B8%EB%8F%99', 'oai-authenticated-user-full-name-encoding': 'percent-encoded-utf-8' },
  }));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    user: { id: 'alice', email: 'alice@example.com', name: '홍길동' },
    loginUrl: '/signin-with-chatgpt?return_to=%2Fplay%3Fgame%3D5',
    logoutUrl: '/signout-with-chatgpt?return_to=%2Fplay%3Fgame%3D5',
  });
  for (const value of ['https://evil.example/', '//evil.example/', '/\\evil.example/', '/\nunsafe', 'relative', '/signin-with-chatgpt', '/signout-with-chatgpt', '/callback']) {
    const session = await handleSaveApi(request(`/api/session?returnTo=${encodeURIComponent(value)}`, { user: null }));
    assert.equal((await session.json()).loginUrl, '/signin-with-chatgpt?return_to=%2F');
  }
});

test('anonymous requests and partial or malformed identity cannot access saves', async () => {
  const db = database();
  assert.equal((await handleSaveApi(request('/api/saves?userId=alice', { user: null }), { DB: db })).status, 401);
  assert.equal((await put(db, { [PROFILE_KEY]: 'private' }, 0, { user: null })).status, 401);
  const missingEmail = request('/api/saves', { user: null, headers: { 'oai-authenticated-user-id': 'alice' } });
  assert.equal((await handleSaveApi(missingEmail, { DB: db })).status, 401);
  const rawIdentity = request('/api/session', { headers: { 'oai-authenticated-user-id': '%ZZ', 'oai-authenticated-user-full-name': '%ZZ', 'oai-authenticated-user-full-name-encoding': 'percent-encoded-utf-8' } });
  assert.deepEqual((await (await handleSaveApi(rawIdentity)).json()).user, { id: '%ZZ', email: 'alice@example.com', name: 'alice@example.com' });
  db.sqlite.close();
});

test('save reads and writes are isolated by trusted account ID', async () => {
  const db = database();
  const fresh = await handleSaveApi(request(), { DB: db });
  assert.deepEqual(await fresh.json(), { revision: 0, entries: {} });
  assert.equal((await put(db, { [QUICK_KEY]: '{"slot":1}', [PROFILE_KEY]: 'profile' })).status, 200);
  const own = await handleSaveApi(request('/api/saves?userId=bob'), { DB: db });
  assert.deepEqual(await own.json(), { revision: 1, entries: { [PROFILE_KEY]: 'profile', [QUICK_KEY]: '{"slot":1}' } });
  const other = await handleSaveApi(request('/api/saves', { user: 'bob' }), { DB: db });
  assert.deepEqual(await other.json(), { revision: 0, entries: {} });
  assert.equal((await put(db, { [PROFILE_KEY]: 'spoofed' }, 0, { body: { baseRevision: 0, changes: { [PROFILE_KEY]: 'spoofed' }, userId: 'bob' } })).status, 400);
  db.sqlite.close();
});

test('a tab initialized under another account cannot read or upload private state', async () => {
  const db = database();
  assert.equal((await put(db, { [PROFILE_KEY]: 'alice save' })).status, 200);
  const staleTab = await put(db, { [PROFILE_KEY]: 'alice local cache' }, 0, {
    user: 'bob', headers: { 'X-Save-User-Id': 'alice' },
  });
  assert.equal(staleTab.status, 401);
  assert.equal((await staleTab.json()).error, 'account_changed');
  const staleRead = await handleSaveApi(request('/api/saves', { user: 'bob', headers: { 'X-Save-User-Id': 'alice' } }), { DB: db });
  assert.equal(staleRead.status, 401);
  assert.equal((await put(db, { [PROFILE_KEY]: 'no initialized account' }, 0, { headers: { 'X-Save-User-Id': '' } })).status, 401);
  assert.deepEqual(await (await handleSaveApi(request('/api/saves', { user: 'bob' }), { DB: db })).json(), { revision: 0, entries: {} });
  db.sqlite.close();
});

test('revision checks prevent stale deletes and simultaneous writes from overwriting saves', async () => {
  const db = database();
  assert.equal((await put(db, { [PROFILE_KEY]: 'first' })).status, 200);
  assert.equal((await put(db, { [PROFILE_KEY]: null })).status, 409);
  const responses = await Promise.all([
    put(db, { [PROFILE_KEY]: 'second', [QUICK_KEY]: 'A' }, 1),
    put(db, { [PROFILE_KEY]: 'third', [QUICK_KEY]: 'B' }, 1),
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  const saved = await (await handleSaveApi(request(), { DB: db })).json();
  assert.equal(saved.revision, 2);
  assert.ok((saved.entries[PROFILE_KEY] === 'second' && saved.entries[QUICK_KEY] === 'A')
    || (saved.entries[PROFILE_KEY] === 'third' && saved.entries[QUICK_KEY] === 'B'));
  assert.equal((await put(db, { [QUICK_KEY]: null }, 2)).status, 200);
  const deleted = await (await handleSaveApi(request(), { DB: db })).json();
  assert.equal(deleted.revision, 3);
  assert.equal(Object.hasOwn(deleted.entries, QUICK_KEY), false);
  assert.deepEqual(await (await put(db, {}, 3)).json(), { revision: 3 });
  db.sqlite.close();
});

test('a database batch failure rolls back entries and revision', async () => {
  const db = database();
  await put(db, { [PROFILE_KEY]: 'first', [QUICK_KEY]: 'old' });
  db.setFailure(2);
  assert.equal((await put(db, { [PROFILE_KEY]: 'changed', [QUICK_KEY]: null }, 1)).status, 503);
  assert.deepEqual(await (await handleSaveApi(request(), { DB: db })).json(), {
    revision: 1, entries: { [PROFILE_KEY]: 'first', [QUICK_KEY]: 'old' },
  });
  db.sqlite.close();
});

test('mutations require a matching origin and JSON content type', async () => {
  const db = database();
  for (const origin of ['https://evil.example', 'null', '']) {
    assert.equal((await put(db, { [PROFILE_KEY]: 'x' }, 0, { headers: { Origin: origin } })).status, 403);
  }
  assert.equal((await put(db, { [PROFILE_KEY]: 'x' }, 0, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await put(db, { [PROFILE_KEY]: 'x' }, 0, { headers: { 'Content-Type': 'application/json; charset=utf-8' } })).status, 200);
  db.sqlite.close();
});

test('invalid keys, values, revisions, and malformed JSON leave the database empty', async () => {
  const db = database();
  for (const key of ['token', 'roomofprey.series.last', 'roomofprey2.save.qa', 'roomofprey6.probe', '__proto__']) {
    assert.equal((await put(db, Object.fromEntries([[key, 'x']]))).status, 400, key);
  }
  for (const value of [3, false, {}, []]) assert.equal((await put(db, { [PROFILE_KEY]: value })).status, 400);
  for (const baseRevision of [-1, 0.5, '0', null, Number.MAX_SAFE_INTEGER]) {
    assert.equal((await put(db, { [PROFILE_KEY]: 'x' }, baseRevision)).status, 400);
  }
  assert.equal((await put(db, {}, 0, { body: '{invalid' })).status, 400);
  assert.deepEqual(await (await handleSaveApi(request(), { DB: db })).json(), { revision: 0, entries: {} });
  db.sqlite.close();
});

test('UTF-8 value, request body, change count, and account quotas are bounded', async () => {
  const db = database();
  const oversized = '한'.repeat(Math.floor(SAVE_API_LIMITS.valueBytes / 3) + 1);
  assert.equal((await put(db, { [PROFILE_KEY]: oversized })).status, 413);
  assert.equal((await put(db, {}, 0, { headers: { 'Content-Length': String(SAVE_API_LIMITS.bodyBytes + 1) } })).status, 413);
  assert.equal((await put(db, {}, 0, { body: ' '.repeat(SAVE_API_LIMITS.bodyBytes + 1) })).status, 413);
  const tooMany = Object.fromEntries(Array.from({ length: SAVE_API_LIMITS.changes + 1 }, (_, index) => [`roomofprey5.b.${index}`, 'x']));
  assert.equal((await put(db, tooMany)).status, 413);
  const largeValue = 'x'.repeat(SAVE_API_LIMITS.valueBytes);
  for (let index = 0; index < 10; index += 1) {
    assert.equal((await put(db, { [`roomofprey5.b.${index}`]: largeValue }, index)).status, 200);
  }
  assert.equal((await put(db, { 'roomofprey5.b.10': largeValue }, 10)).status, 413);
  const saved = await (await handleSaveApi(request(), { DB: db })).json();
  assert.equal(saved.revision, 10);
  assert.equal(Object.keys(saved.entries).length, 10);
  db.sqlite.close();
});

test('unconfigured or unavailable databases fail explicitly and routes remain additive', async () => {
  assert.equal((await handleSaveApi(request())).status, 503);
  assert.equal((await handleSaveApi(request('/api/session'))).status, 200);
  assert.equal(await handleSaveApi(request('/assets/map.json')), null);
  const methodResponse = await handleSaveApi(request('/api/saves', { method: 'POST' }));
  assert.equal(methodResponse.status, 405);
  assert.equal(methodResponse.headers.get('Allow'), 'GET, PUT');
  const unavailable = { prepare() { throw new Error('missing table'); }, batch() {} };
  assert.equal((await handleSaveApi(request(), { DB: unavailable })).status, 503);
});
