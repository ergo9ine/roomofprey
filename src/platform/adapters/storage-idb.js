// @ts-check
/**
 * IndexedDB-backed synchronous-mirror storage adapter (`PORT_COMPLETION_PLAN`
 * §Phase 4 item 4 — structural ~11 MB+ persistence without the ~5 MB
 * `localStorage` quota ceiling).
 *
 * Design:
 * - Synchronous reads/writes (`getItem`, `setItem`, `removeItem`, `keys`,
 *   `key`, `length`, `clear`) hit an in-memory `Map` cache so synchronous save
 *   codecs (`src/packs/rop5/core/save.js`) stay fast and zero-async.
 * - `ready` opens IndexedDB asynchronously, preloads all existing records into
 *   the cache, and migrates pre-existing `prefix`-scoped `localStorage` keys
 *   into IndexedDB on first boot (external backward-compatibility for existing
 *   user saves).
 * - Writes flush durably to IndexedDB via a serialized write queue (`flush()`
 *   waits for every queued transaction to commit) and best-effort mirror to
 *   `fallbackStorage` when available so small saves remain observable without
 *   ever failing on `QuotaExceededError` once total saves exceed ~5 MB.
 * - When both IndexedDB and `localStorage` are denied/unavailable, degrades
 *   cleanly to an in-memory store (`mode: 'memory'`) and notifies the caller.
 */

import { isQuotaError, probeBrowserStorage, safeBrowserStorage } from './storage-local.js';

export const DEFAULT_IDB_DB_NAME = 'roomofprey-saves';
export const DEFAULT_IDB_STORE_NAME = 'kv';
export const DEFAULT_IDB_STORAGE_NOTICE =
  '이 브라우저는 저장소를 쓸 수 없어 이번 접속 동안만 저장됩니다. 창을 닫으면 진행 상황이 사라집니다.';

const shortErr = (err) => String((err && (err.name || err.code || err.message)) || 'Error').slice(0, 80);

/**
 * Resolve the optional `localStorage`-shaped fallback store safely (never throws).
 * Passing `explicit === null` disables browser `localStorage` probing.
 * @param {any} explicit
 * @param {any} win
 */
function resolveFallbackStore(explicit, win) {
  if (explicit === null) {
    return { readable: null, writable: null, reason: 'fallback-disabled' };
  }
  if (explicit !== undefined) {
    const store = safeBrowserStorage(explicit, win);
    if (!store) return { readable: null, writable: null, reason: 'fallback-invalid' };
    try {
      const probeKey = '__roomofprey_idb_fallback_probe__';
      store.setItem(probeKey, '1');
      if (typeof store.removeItem === 'function') store.removeItem(probeKey);
      return { readable: store, writable: store, reason: null };
    } catch (err) {
      return { readable: store, writable: null, reason: `fallback-denied:${shortErr(err)}` };
    }
  }
  const probe = probeBrowserStorage(win);
  return {
    readable: probe.readable,
    writable: probe.ok ? probe.store : null,
    reason: probe.reason,
  };
}

/**
 * Collect `prefix`-matching entries using an iterable `store.keys()` helper.
 * @param {any} store
 * @param {string} prefix
 * @returns {Array<[string, string]>}
 */
function readPrefixedFromKeys(store, prefix) {
  /** @type {Array<[string, string]>} */
  const entries = [];
  for (const rawKey of store.keys()) {
    const k = String(rawKey);
    if (prefix && !k.startsWith(prefix)) continue;
    const v = store.getItem(k);
    if (v !== null && v !== undefined) entries.push([k, String(v)]);
  }
  return entries;
}

/**
 * Collect `prefix`-matching entries using `store.length` / `store.key(i)`.
 * @param {any} store
 * @param {string} prefix
 * @returns {Array<[string, string]>}
 */
function readPrefixedByIndex(store, prefix) {
  /** @type {Array<[string, string]>} */
  const entries = [];
  const len = Number(store.length) || 0;
  for (let i = 0; i < len; i += 1) {
    const k = typeof store.key === 'function' ? store.key(i) : null;
    if (k === null || k === undefined) continue;
    const keyStr = String(k);
    if (prefix && !keyStr.startsWith(prefix)) continue;
    const v = store.getItem(keyStr);
    if (v !== null && v !== undefined) entries.push([keyStr, String(v)]);
  }
  return entries;
}

/**
 * Safely collect `prefix`-matching key/value pairs from a Web-Storage-like store.
 * @param {any} store
 * @param {string} prefix
 * @returns {Array<[string, string]>}
 */
function readPrefixedEntries(store, prefix) {
  if (!store || typeof store.getItem !== 'function') return [];
  try {
    return typeof store.keys === 'function'
      ? readPrefixedFromKeys(store, prefix)
      : readPrefixedByIndex(store, prefix);
  } catch {
    /* expected: unreadable fallback storage yields empty list */
    return [];
  }
}

/**
 * Open an IndexedDB database and ensure `storeName` exists.
 * @param {any} factory
 * @param {string} dbName
 * @param {string} storeName
 * @returns {Promise<any>}
 */
function openIdbDatabase(factory, dbName, storeName) {
  return new Promise((resolve, reject) => {
    let req;
    try {
      req = factory.open(dbName, 1);
    } catch (err) {
      reject(err);
      return;
    }
    if (!req) {
      reject(new Error('indexedDB.open returned null'));
      return;
    }
    req.onupgradeneeded = () => {
      try {
        const db = req.result;
        if (db && db.objectStoreNames && !db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      } catch (err) {
        reject(err);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexedDB open error'));
    req.onblocked = () => reject(new Error('indexedDB open blocked'));
  });
}

/**
 * Wrap a single IDBRequest in a Promise.
 * @param {any} req
 * @returns {Promise<any>}
 */
function idbRequestPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexedDB request error'));
  });
}

/**
 * Read all records from `storeName` into a key->value map.
 * Supports both `getAllKeys`+`getAll` and cursor iteration for mock/real IDB.
 * @param {any} db
 * @param {string} storeName
 * @returns {Promise<Map<string, string>>}
 */
async function loadAllIdbRecords(db, storeName) {
  /** @type {Map<string, string>} */
  const out = new Map();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  if (typeof store.getAllKeys === 'function' && typeof store.getAll === 'function') {
    const [keys, vals] = await Promise.all([
      idbRequestPromise(store.getAllKeys()),
      idbRequestPromise(store.getAll()),
    ]);
    const count = Array.isArray(keys) ? keys.length : 0;
    for (let i = 0; i < count; i += 1) {
      const k = String(keys[i]);
      const v = vals?.[i];
      if (v !== null && v !== undefined) out.set(k, String(v));
    }
    return out;
  }
  await new Promise((resolve, reject) => {
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) { resolve(undefined); return; }
      if (cursor.value !== null && cursor.value !== undefined) {
        out.set(String(cursor.key), String(cursor.value));
      }
      cursor.continue();
    };
    req.onerror = () => reject(req.error || new Error('indexedDB cursor error'));
  });
  return out;
}

/**
 * Execute one batch of `{ kind: 'put'|'delete'|'clear', key?, value? }` ops
 * inside a single `readwrite` transaction and wait for transaction completion.
 * @param {any} db
 * @param {string} storeName
 * @param {Array<{ kind: 'put'|'delete'|'clear', key?: string, value?: string }>} ops
 * @returns {Promise<void>}
 */
function commitIdbOps(db, storeName, ops) {
  if (!db || ops.length === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(storeName, 'readwrite');
    } catch (err) {
      reject(err);
      return;
    }
    const store = tx.objectStore(storeName);
    let settled = false;
    const done = () => { if (!settled) { settled = true; resolve(); } };
    const fail = (err) => { if (!settled) { settled = true; reject(err); } };
    tx.oncomplete = done;
    tx.onerror = () => fail(tx.error || new Error('indexedDB tx error'));
    tx.onabort = () => fail(tx.error || new Error('indexedDB tx aborted'));
    try {
      for (const op of ops) {
        if (op.kind === 'put') store.put(op.value, op.key);
        else if (op.kind === 'delete') store.delete(op.key);
        else if (op.kind === 'clear') store.clear();
      }
    } catch (err) {
      fail(err);
    }
  });
}

/**
 * Safely resolve `indexedDB` from explicit option or `win`.
 * @param {any} explicit
 * @param {any} win
 */
function resolveIdbFactory(explicit, win) {
  if (explicit !== undefined) return explicit;
  try {
    return win ? win.indexedDB ?? null : null;
  } catch {
    /* expected: privacy-hardened browser denies indexedDB getter */
    return null;
  }
}

/**
 * Create a synchronous-mirror storage backed durably by IndexedDB with
 * automatic first-boot `localStorage` migration and graceful in-memory fallback.
 *
 * @param {{
 *   dbName?: string,
 *   storeName?: string,
 *   prefix?: string,
 *   fallbackStorage?: any,
 *   indexedDB?: any,
 *   win?: any,
 *   onNotice?: ((info: { mode: string, reason: string | null, text: string }) => void) | null,
 *   onError?: ((info: { op: string, key?: string, reason: string }) => void) | null,
 * }} [options]
 */
export function createIndexedDbBackedStorage(options = {}) {
  const dbName = options.dbName ?? DEFAULT_IDB_DB_NAME;
  const storeName = options.storeName ?? DEFAULT_IDB_STORE_NAME;
  const prefix = options.prefix ?? '';
  const win = options.win ?? globalThis;
  const onNotice = typeof options.onNotice === 'function' ? options.onNotice : null;
  const onError = typeof options.onError === 'function' ? options.onError : null;

  const fallback = resolveFallbackStore(options.fallbackStorage, win);
  const idbFactory = resolveIdbFactory(options.indexedDB, win);

  /** @type {Map<string, string>} */
  const cache = new Map();
  /** @type {Array<[string, string]>} */
  const seededFromFallback = readPrefixedEntries(fallback.readable, prefix);
  for (const [k, v] of seededFromFallback) cache.set(k, v);

  /** @type {'opening'|'idb'|'local'|'memory'} */
  let mode = idbFactory ? 'opening' : (fallback.writable ? 'local' : 'memory');
  let isReady = false;
  let migrated = 0;
  let loaded = 0;
  /** @type {string | null} */
  let reason = idbFactory ? null : (fallback.writable ? 'idb-unavailable' : (fallback.reason || 'idb-and-local-unavailable'));
  /** @type {string | null} */
  let lastError = null;
  /** @type {any} */
  let db = null;
  let closed = false;
  let pendingWrites = 0;
  /** @type {Array<{ kind: 'put'|'delete'|'clear', key?: string, value?: string }>} */
  const preReadyOps = [];
  /** @type {Set<string>} */
  const preReadyTouched = new Set();
  /** @type {Promise<void>} */
  let writeChain = Promise.resolve();

  const reportError = (op, key, err) => {
    lastError = `${op}:${shortErr(err)}`;
    if (onError) {
      try { onError({ op, key, reason: lastError }); } catch { /* listener errors never break storage */ }
    }
  };

  const mirrorSetFallback = (key, value) => {
    if (!fallback.writable) return false;
    try {
      fallback.writable.setItem(key, value);
      return true;
    } catch (err) {
      if (mode === 'local') {
        reportError('local-setItem', key, err);
        if (isQuotaError(err)) {
          mode = 'memory';
          reason = `local-quota:${shortErr(err)}`;
          if (onNotice) onNotice({ mode, reason, text: DEFAULT_IDB_STORAGE_NOTICE });
        }
      }
      return false;
    }
  };

  const mirrorRemoveFallback = (key) => {
    if (!fallback.writable || typeof fallback.writable.removeItem !== 'function') return;
    try {
      fallback.writable.removeItem(key);
    } catch {
      /* expected: best-effort cleanup on fallback store */
    }
  };

  /**
   * @param {Array<{ kind: 'put'|'delete'|'clear', key?: string, value?: string }>} ops
   */
  const enqueueIdbOps = (ops) => {
    if (closed || ops.length === 0) return;
    if (!isReady) {
      for (const op of ops) preReadyOps.push(op);
      return;
    }
    if (!db || mode !== 'idb') return;
    pendingWrites += ops.length;
    const count = ops.length;
    const firstKey = ops[0]?.key;
    writeChain = writeChain.then(async () => {
      if (closed || !db) return;
      try {
        await commitIdbOps(db, storeName, ops);
      } catch (err) {
        reportError('idb-commit', firstKey, err);
      } finally {
        pendingWrites = Math.max(0, pendingWrites - count);
      }
    });
  };

  const finishFallbackMode = (nextReason) => {
    db = null;
    isReady = true;
    mode = fallback.writable ? 'local' : 'memory';
    reason = nextReason;
    loaded = seededFromFallback.length;
    preReadyOps.length = 0;
    if (mode === 'memory' && onNotice) {
      onNotice({ mode, reason, text: DEFAULT_IDB_STORAGE_NOTICE });
    }
    return Object.freeze({ mode, migrated: 0, loaded, reason });
  };

  /**
   * Merge loaded IndexedDB entries with the sync cache and queue legacy fallback migrations.
   * @param {Map<string, string>} existing
   */
  const mergeAndMigrateIdb = (existing) => {
    loaded = existing.size;
    for (const [k, v] of existing.entries()) {
      if (prefix && !k.startsWith(prefix)) continue;
      if (!preReadyTouched.has(k)) cache.set(k, v);
    }
    /** @type {Array<{ kind: 'put'|'delete'|'clear', key?: string, value?: string }>} */
    const migrationOps = [];
    for (const [k, v] of seededFromFallback) {
      if (!existing.has(k) && !preReadyTouched.has(k)) {
        migrationOps.push({ kind: 'put', key: k, value: v });
        migrated += 1;
      }
    }
    return migrationOps;
  };

  const init = async () => {
    if (!idbFactory || typeof idbFactory.open !== 'function') {
      const fallbackReason = fallback.writable
        ? 'idb-unavailable'
        : (fallback.reason || 'idb-and-local-unavailable');
      return finishFallbackMode(fallbackReason);
    }
    try {
      const opened = await openIdbDatabase(idbFactory, dbName, storeName);
      if (closed) {
        try { opened?.close?.(); } catch { /* best-effort */ }
        isReady = true;
        return Object.freeze({ mode: 'memory', migrated: 0, loaded: 0, reason: 'closed' });
      }
      db = opened;
      const migrationOps = mergeAndMigrateIdb(await loadAllIdbRecords(db, storeName));
      mode = 'idb';
      reason = null;
      isReady = true;
      const batch = [...migrationOps, ...preReadyOps];
      preReadyOps.length = 0;
      if (batch.length > 0) {
        enqueueIdbOps(batch);
        await writeChain;
      }
      return Object.freeze({ mode, migrated, loaded, reason });
    } catch (err) {
      reportError('idb-open', dbName, err);
      return finishFallbackMode(`idb-denied:${shortErr(err)}`);
    }
  };

  const ready = init();

  const listKeys = () => {
    /** @type {string[]} */
    const out = [];
    for (const k of cache.keys()) {
      if (!prefix || k.startsWith(prefix)) out.push(k);
    }
    return out;
  };

  return {
    ready,
    getItem(key) {
      const k = String(key);
      return cache.has(k) ? (cache.get(k) ?? null) : null;
    },
    setItem(key, value) {
      const k = String(key);
      const v = String(value);
      cache.set(k, v);
      if (!isReady) preReadyTouched.add(k);
      mirrorSetFallback(k, v);
      enqueueIdbOps([{ kind: 'put', key: k, value: v }]);
      return true;
    },
    removeItem(key) {
      const k = String(key);
      cache.delete(k);
      if (!isReady) preReadyTouched.add(k);
      mirrorRemoveFallback(k);
      enqueueIdbOps([{ kind: 'delete', key: k }]);
    },
    clear() {
      const targetKeys = listKeys();
      for (const k of targetKeys) {
        cache.delete(k);
        if (!isReady) preReadyTouched.add(k);
        mirrorRemoveFallback(k);
      }
      if (!prefix) {
        enqueueIdbOps([{ kind: 'clear' }]);
      } else if (targetKeys.length > 0) {
        enqueueIdbOps(targetKeys.map((k) => ({ kind: 'delete', key: k })));
      }
    },
    keys: listKeys,
    key(index) {
      const n = Number(index);
      const all = listKeys();
      if (!Number.isInteger(n) || n < 0 || n >= all.length) return null;
      return all[n] ?? null;
    },
    get length() {
      return listKeys().length;
    },
    async flush() {
      await ready;
      await writeChain;
    },
    close() {
      closed = true;
      try { db?.close?.(); } catch { /* best-effort */ }
      db = null;
    },
    status() {
      return Object.freeze({
        mode,
        ready: isReady,
        migrated,
        loaded,
        pendingWrites,
        reason,
        lastError,
        dbName,
        storeName,
        prefix,
      });
    },
    isQuotaError,
  };
}
