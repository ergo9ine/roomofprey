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

const shortErr = (/** @type {any} */ err) => String((err && (err.name || err.code || err.message)) || 'Error').slice(0, 80);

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
    const fail = (/** @type {any} */ err) => { if (!settled) { settled = true; reject(err); } };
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
/** @param {Record<string, any>} options @returns {Record<string, any>} */
function createIdbState(options) {
  const dbName = options.dbName ?? DEFAULT_IDB_DB_NAME;
  const storeName = options.storeName ?? DEFAULT_IDB_STORE_NAME;
  const prefix = options.prefix ?? '';
  const win = options.win ?? globalThis;
  const fallback = resolveFallbackStore(options.fallbackStorage, win);
  const idbFactory = resolveIdbFactory(options.indexedDB, win);
  /** @type {Map<string, string>} */
  const cache = new Map();
  const seededFromFallback = readPrefixedEntries(fallback.readable, prefix);
  for (const [key, value] of seededFromFallback) cache.set(key, value);
  return {
    dbName,
    storeName,
    prefix,
    win,
    onNotice: typeof options.onNotice === 'function' ? options.onNotice : null,
    onError: typeof options.onError === 'function' ? options.onError : null,
    fallback,
    idbFactory,
    cache,
    seededFromFallback,
    mode: idbFactory ? 'opening' : (fallback.writable ? 'local' : 'memory'),
    isReady: false,
    migrated: 0,
    loaded: 0,
    reason: idbFactory ? null : (fallback.writable ? 'idb-unavailable' : (fallback.reason || 'idb-and-local-unavailable')),
    lastError: null,
    db: null,
    closed: false,
    pendingWrites: 0,
    preReadyOps: [],
    preReadyTouched: new Set(),
    writeChain: Promise.resolve(),
    ready: null,
  };
}

/**
 * @param {Record<string, any>} state
 * @param {string} op
 * @param {string | undefined} key
 * @param {any} err
 * @returns {void}
 */
function idbReportError(state, op, key, err) {
  state.lastError = `${op}:${shortErr(err)}`;
  if (state.onError) {
    try { state.onError({ op, key, reason: state.lastError }); } catch { /* expected: listener errors never break storage */ }
  }
}

/**
 * @param {Record<string, any>} state
 * @param {string} key
 * @param {string} value
 * @returns {boolean}
 */
function idbMirrorSetFallback(state, key, value) {
  if (!state.fallback.writable) return false;
  try {
    state.fallback.writable.setItem(key, value);
    return true;
  } catch (err) {
    if (state.mode === 'local') {
      idbReportError(state, 'local-setItem', key, err);
      if (isQuotaError(err)) {
        state.mode = 'memory';
        state.reason = `local-quota:${shortErr(err)}`;
        if (state.onNotice) {
          state.onNotice({ mode: state.mode, reason: state.reason, text: DEFAULT_IDB_STORAGE_NOTICE });
        }
      }
    }
    return false;
  }
}

/**
 * @param {Record<string, any>} state
 * @param {string} key
 * @returns {void}
 */
function idbMirrorRemoveFallback(state, key) {
  if (!state.fallback.writable || typeof state.fallback.writable.removeItem !== 'function') return;
  try {
    state.fallback.writable.removeItem(key);
  } catch {
    /* expected: best-effort cleanup on fallback store */
  }
}

/**
 * @param {Record<string, any>} state
 * @param {Array<{ kind: 'put'|'delete'|'clear', key?: string, value?: string }>} ops
 * @returns {void}
 */
function idbEnqueueOps(state, ops) {
  if (state.closed || ops.length === 0) return;
  if (!state.isReady) {
    for (const op of ops) state.preReadyOps.push(op);
    return;
  }
  if (!state.db || state.mode !== 'idb') return;
  state.pendingWrites += ops.length;
  const count = ops.length;
  const firstKey = ops[0]?.key;
  state.writeChain = state.writeChain.then(async () => {
    if (state.closed || !state.db) return;
    try {
      await commitIdbOps(state.db, state.storeName, ops);
    } catch (err) {
      idbReportError(state, 'idb-commit', firstKey, err);
    } finally {
      state.pendingWrites = Math.max(0, state.pendingWrites - count);
    }
  });
}

/**
 * @param {Record<string, any>} state
 * @param {string} nextReason
 * @returns {Readonly<Record<string, any>>}
 */
function idbFinishFallbackMode(state, nextReason) {
  state.db = null;
  state.isReady = true;
  state.mode = state.fallback.writable ? 'local' : 'memory';
  state.reason = nextReason;
  state.loaded = state.seededFromFallback.length;
  state.preReadyOps.length = 0;
  if (state.mode === 'memory' && state.onNotice) {
    state.onNotice({ mode: state.mode, reason: state.reason, text: DEFAULT_IDB_STORAGE_NOTICE });
  }
  return Object.freeze({ mode: state.mode, migrated: 0, loaded: state.loaded, reason: state.reason });
}

/**
 * @param {Record<string, any>} state
 * @param {Map<string, string>} existing
 * @returns {Array<{ kind: 'put'|'delete'|'clear', key?: string, value?: string }>}
 */
function idbMergeAndMigrate(state, existing) {
  state.loaded = existing.size;
  for (const [key, value] of existing.entries()) {
    if (state.prefix && !key.startsWith(state.prefix)) continue;
    if (!state.preReadyTouched.has(key)) state.cache.set(key, value);
  }
  /** @type {Array<{ kind: 'put'|'delete'|'clear', key?: string, value?: string }>} */
  const migrationOps = [];
  for (const [key, value] of state.seededFromFallback) {
    if (!existing.has(key) && !state.preReadyTouched.has(key)) {
      migrationOps.push({ kind: 'put', key, value });
      state.migrated += 1;
    }
  }
  return migrationOps;
}

/**
 * @param {Record<string, any>} state
 * @returns {Promise<Readonly<Record<string, any>>>}
 */
async function idbInit(state) {
  const factory = state.idbFactory;
  if (!factory || typeof factory.open !== 'function') {
    const fallbackReason = state.fallback.writable
      ? 'idb-unavailable'
      : (state.fallback.reason || 'idb-and-local-unavailable');
    return idbFinishFallbackMode(state, fallbackReason);
  }
  try {
    const opened = await openIdbDatabase(factory, state.dbName, state.storeName);
    if (state.closed) {
      try { opened?.close?.(); } catch { /* expected: best-effort close after disposal */ }
      state.isReady = true;
      return Object.freeze({ mode: 'memory', migrated: 0, loaded: 0, reason: 'closed' });
    }
    state.db = opened;
    const migrationOps = idbMergeAndMigrate(state, await loadAllIdbRecords(state.db, state.storeName));
    state.mode = 'idb';
    state.reason = null;
    state.isReady = true;
    const batch = [...migrationOps, ...state.preReadyOps];
    state.preReadyOps.length = 0;
    if (batch.length > 0) {
      idbEnqueueOps(state, batch);
      await state.writeChain;
    }
    return Object.freeze({ mode: state.mode, migrated: state.migrated, loaded: state.loaded, reason: state.reason });
  } catch (err) {
    idbReportError(state, 'idb-open', state.dbName, err);
    return idbFinishFallbackMode(state, `idb-denied:${shortErr(err)}`);
  }
}

/**
 * @param {Record<string, any>} state
 * @returns {string[]}
 */
function idbListKeys(state) {
  /** @type {string[]} */
  const out = [];
  for (const key of state.cache.keys()) {
    if (!state.prefix || key.startsWith(state.prefix)) out.push(key);
  }
  return out;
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
 * @returns {any}
 */
export function createIndexedDbBackedStorage(options = {}) {
  const state = createIdbState(options);
  state.ready = idbInit(state);
  return {
    ready: state.ready,
    /** @param {string} key @returns {string | null} */
    getItem(key) {
      const name = String(key);
      return state.cache.has(name) ? (state.cache.get(name) ?? null) : null;
    },
    /** @param {string} key @param {string} value @returns {boolean} */
    setItem(key, value) {
      const name = String(key);
      const stored = String(value);
      state.cache.set(name, stored);
      if (!state.isReady) state.preReadyTouched.add(name);
      idbMirrorSetFallback(state, name, stored);
      idbEnqueueOps(state, [{ kind: 'put', key: name, value: stored }]);
      return true;
    },
    /** @param {string} key @returns {void} */
    removeItem(key) {
      const name = String(key);
      state.cache.delete(name);
      if (!state.isReady) state.preReadyTouched.add(name);
      idbMirrorRemoveFallback(state, name);
      idbEnqueueOps(state, [{ kind: 'delete', key: name }]);
    },
    clear() {
      const targetKeys = idbListKeys(state);
      for (const key of targetKeys) {
        state.cache.delete(key);
        if (!state.isReady) state.preReadyTouched.add(key);
        idbMirrorRemoveFallback(state, key);
      }
      if (!state.prefix) {
        idbEnqueueOps(state, [{ kind: 'clear' }]);
      } else if (targetKeys.length > 0) {
        idbEnqueueOps(state, targetKeys.map((key) => ({ kind: 'delete', key })));
      }
    },
    keys: () => idbListKeys(state),
    /** @param {number} index @returns {string | null} */
    key(index) {
      const position = Number(index);
      const all = idbListKeys(state);
      if (!Number.isInteger(position) || position < 0 || position >= all.length) return null;
      return all[position] ?? null;
    },
    get length() {
      return idbListKeys(state).length;
    },
    async flush() {
      await state.ready;
      await state.writeChain;
    },
    close() {
      state.closed = true;
      try { state.db?.close?.(); } catch { /* expected: best-effort close after disposal */ }
      state.db = null;
    },
    status() {
      return Object.freeze({
        mode: state.mode,
        ready: state.isReady,
        migrated: state.migrated,
        loaded: state.loaded,
        pendingWrites: state.pendingWrites,
        reason: state.reason,
        lastError: state.lastError,
        dbName: state.dbName,
        storeName: state.storeName,
        prefix: state.prefix,
      });
    },
    isQuotaError,
  };
}
