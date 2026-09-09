import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../server/save-worker.js';
import { createCloudSaveStorage } from '../src/storage/cloud-saves.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.get(String(key)) ?? null; },
    setItem(key, value) { values.set(String(key), String(value)); },
    removeItem(key) { values.delete(String(key)); },
    key(index) { return [...values.keys()][index] ?? null; },
    get length() { return values.size; },
  };
}

function service() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(readFileSync(new URL('../server/migrations/0000_cloud_saves.sql', import.meta.url), 'utf8'));
  let account = 'alice';
  const db = {
    prepare(sql) {
      return {
        sql, values: [],
        bind(...values) { this.values = values; return this; },
        async all() { return { success: true, results: sqlite.prepare(sql).all(...this.values) }; },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(({ sql, values }) => ({
          success: true, meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) },
        }));
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  return {
    sqlite,
    setAccount(value) { account = value; },
    async fetch(path, options = {}) {
      const headers = new Headers(options.headers);
      // Simulate the hosted dispatch boundary, never a browser-supplied identity.
      if (account) {
        headers.set('oai-authenticated-user-id', account);
        headers.set('oai-authenticated-user-email', `${account}@example.com`);
      }
      if (options.method === 'PUT') headers.set('Origin', 'https://save.example');
      return worker.fetch(new Request(new URL(path, 'https://save.example'), { ...options, headers }), { DB: db });
    },
  };
}

test('independent client and Worker persist, restore, delete, and isolate account saves using the real schema', async () => {
  const server = service();
  const clients = [];
  const client = () => {
    const value = createCloudSaveStorage({ storage: memoryStorage(), fetch: server.fetch, debounceMs: 60000 });
    clients.push(value);
    return value;
  };
  try {
    const alice = client();
    await alice.initialize();
    alice.setItem('roomofprey.profile', '{"endings":[1,3]}');
    assert.equal((await alice.flush()).state, 'ready');
    assert.equal(server.sqlite.prepare('SELECT count(*) AS n FROM save_entries').get().n, 1);
    const secondDevice = client();
    await secondDevice.initialize();
    assert.equal(secondDevice.getItem('roomofprey.profile'), '{"endings":[1,3]}');
    server.setAccount('bob');
    const bob = client();
    await bob.initialize();
    assert.equal(bob.getItem('roomofprey.profile'), null);
    bob.setItem('roomofprey.profile', '{"endings":[2]}');
    assert.equal((await bob.flush()).state, 'ready');
    alice.setItem('roomofprey.profile', 'stale alice tab');
    assert.equal((await alice.flush()).state, 'signed-out');
    assert.equal(alice.getState().pendingCount, 1);
    assert.equal(server.sqlite.prepare('SELECT value FROM save_entries WHERE user_id = ?').get('bob').value, '{"endings":[2]}');
    server.setAccount('alice');
    secondDevice.removeItem('roomofprey.profile');
    assert.equal((await secondDevice.flush()).state, 'ready');
    const restored = client();
    await restored.initialize();
    assert.equal(restored.getItem('roomofprey.profile'), null);
    assert.equal(restored.getState().revision, 2);
  } finally { for (const instance of clients) instance.dispose(); server.sqlite.close(); }
});

test('standalone Worker leaves game paths unmounted and login callbacks owned by Sites', async () => {
  for (const path of ['/', '/?game=1', '/signin-with-chatgpt', '/signout-with-chatgpt', '/callback']) {
    assert.equal((await worker.fetch(new Request(`https://save.example${path}`), {})).status, 404);
  }
});

test('importing optional client and UI does not access browser storage, fetch, or mount a document', async () => {
  const originals = new Map(['localStorage', 'document', 'fetch'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    for (const key of originals.keys()) {
      Object.defineProperty(globalThis, key, { configurable: true, get() { throw new Error(`Unexpected ${key} access on import`); } });
    }
    await import('../src/storage/cloud-saves.js?independent-import-test');
    await import('../src/ui/account.js?independent-import-test');
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
