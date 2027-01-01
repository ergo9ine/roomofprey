// @ts-check
/**
 * Safe Web Storage adapter & in-memory fallback (`E5` §2.3, `E10` §2.2).
 *
 * Uses the `safeBrowserStorage` external-boundary probe pattern (`BUG-02`):
 * privacy-hardened browsers, sandboxed iframes, and zero-quota WebViews
 * degrade cleanly to a seeded in-memory store without throwing during boot.
 */

import { createStoragePort } from '../../runtime/ports.js';

export const DEFAULT_STORAGE_PROBE_KEY = 'roomofprey.storage.probe';

/** @param {any} err @returns {string} */
const errName = (err) => String((err && (err.name || err.code)) || 'Error').slice(0, 40);

/** True iff `err` represents a browser storage quota exhaustion error. @param {any} err @returns {boolean} */
export function isQuotaError(err) {
  if (!err) return false;
  const name = String(err.name || '');
  return name === 'QuotaExceededError'
    || name === 'NS_ERROR_DOM_QUOTA_REACHED'
    || err.code === 22
    || err.code === 1014;
}

/**
 * Web-Storage-shaped in-memory store (`getItem`, `setItem`, `removeItem`,
 * `clear`, `keys`, `key`, `length`), optionally seeded once from a readable store.
 * @param {any} [seed]
 * @param {string} [probeKey]
 * @returns {any}
 */
export function createMemoryStorage(seed = null, probeKey = DEFAULT_STORAGE_PROBE_KEY) {
  /** @type {Map<string, string>} */
  const map = new Map();
  if (seed) {
    try {
      const count = Number(seed.length) || 0;
      for (let i = 0; i < count; i += 1) {
        const key = seed.key(i);
        if (key === null || key === undefined || key === probeKey) continue;
        const value = seed.getItem(key);
        if (value !== null && value !== undefined) map.set(String(key), String(value));
      }
    } catch {
      /* expected: unreadable seed store yields an empty memory store */
    }
  }
  return {
    /** @param {string} key @returns {string | null} */
    getItem(key) {
      const name = String(key);
      return map.has(name) ? (map.get(name) ?? null) : null;
    },
    /** @param {string} key @param {string} value @returns {void} */
    setItem(key, value) { map.set(String(key), String(value)); },
    /** @param {string} key @returns {void} */
    removeItem(key) { map.delete(String(key)); },
    clear() { map.clear(); },
    /** @returns {string[]} */
    keys() { return [...map.keys()]; },
    /** @param {number} index @returns {string | null} */
    key(index) {
      const position = Number(index);
      if (!Number.isInteger(position) || position < 0 || position >= map.size) return null;
      let cursor = 0;
      for (const name of map.keys()) {
        if (cursor === position) return name;
        cursor += 1;
      }
      return null;
    },
    get length() { return map.size; },
  };
}

/**
 * Resolve an explicit store or safely probe `win.localStorage` without letting
 * `SecurityError` escape.
 * @param {any} [explicitStorage]
 * @param {any} [win]
 * @returns {any}
 */
export function safeBrowserStorage(explicitStorage = null, win = globalThis) {
  if (explicitStorage !== null && explicitStorage !== undefined) {
    return explicitStorage;
  }
  try {
    const store = win ? win.localStorage : null;
    return store && typeof store.getItem === 'function' && typeof store.setItem === 'function'
      ? store
      : null;
  } catch {
    /* expected: browser denies localStorage access with SecurityError */
    return null;
  }
}

/**
 * Probe a window's `localStorage` for read/write availability (never throws).
 * @param {any} [win]
 * @param {string} [probeKey]
 * @returns {{ ok: boolean, kind: string, reason: string | null, store: any, readable: any }}
 */
export function probeBrowserStorage(win = globalThis, probeKey = DEFAULT_STORAGE_PROBE_KEY) {
  let store;
  try {
    store = win ? win.localStorage : undefined;
  } catch (err) {
    return { ok: false, kind: 'denied', reason: `denied:${errName(err)}`, store: null, readable: null };
  }
  if (!store || typeof store.getItem !== 'function' || typeof store.setItem !== 'function') {
    return {
      ok: false,
      kind: 'null',
      reason: store === null || store === undefined ? 'null' : 'not-a-store',
      store: null,
      readable: null,
    };
  }
  try {
    store.getItem(probeKey);
  } catch (err) {
    return { ok: false, kind: 'read', reason: `read:${errName(err)}`, store: null, readable: null };
  }
  try {
    store.setItem(probeKey, '1');
    store.removeItem(probeKey);
  } catch (err) {
    const quota = isQuotaError(err);
    return {
      ok: false,
      kind: quota ? 'quota' : 'write',
      reason: `${quota ? 'quota' : 'write'}:${errName(err)}`,
      store: null,
      readable: store,
    };
  }
  return { ok: true, kind: 'ok', reason: null, store, readable: store };
}

/**
 * Create a frozen offline `StoragePort` backed by safe `localStorage` with
 * automatic in-memory fallback when browser storage is denied or unwritable.
 * @param {{
 *   storage?: any,
 *   win?: any,
 *   probeKey?: string,
 *   onFallback?: ((probe: { ok: boolean, kind: string, reason: string | null, store: any, readable: any }) => void) | null,
 * }} [options]
 * @returns {import('../../runtime/ports.js').StoragePort}
 */
export function createLocalStoragePort({
  storage = null,
  win = globalThis,
  probeKey = DEFAULT_STORAGE_PROBE_KEY,
  onFallback = null,
} = {}) {
  /** @type {any} */
  let backing = safeBrowserStorage(storage, win);
  let mode = 'local';
  let closed = false;
  if (!storage) {
    const probe = probeBrowserStorage(win, probeKey);
    if (probe.ok) {
      backing = probe.store;
    } else {
      backing = createMemoryStorage(probe.readable, probeKey);
      mode = 'memory';
      if (typeof onFallback === 'function') onFallback(probe);
    }
  } else if (!backing) {
    backing = createMemoryStorage(null, probeKey);
    mode = 'memory';
  }

  /** @returns {string[]} */
  function listKeys() {
    if (!backing || closed) return [];
    try {
      if (typeof backing.keys === 'function') return [...backing.keys()].map((key) => String(key));
      /** @type {string[]} */
      const out = [];
      const count = Number(backing.length) || 0;
      for (let i = 0; i < count; i += 1) {
        const key = typeof backing.key === 'function' ? backing.key(i) : null;
        if (key !== null && key !== undefined) out.push(String(key));
      }
      return out;
    } catch {
      /* expected: unreadable storage listing yields no keys */
      return [];
    }
  }

  return createStoragePort({
    ready: Promise.resolve(Object.freeze({ mode, ready: true })),
    /** @param {string} key @param {{ throwOnError?: boolean } | null} [opts] @returns {string | null} */
    getItem(key, opts = null) {
      if (!backing || closed) return null;
      try {
        const value = backing.getItem(String(key));
        return value === null || value === undefined ? null : String(value);
      } catch (error) {
        // P2-10 opt-in: Pack 2 read/modify/write paths must tell a refused
        // read apart from absence, so an explicit throwOnError rethrows;
        // every other caller keeps the degrade-to-null contract unchanged.
        if (opts?.throwOnError === true) throw error;
        /* expected: storage read failure degrades to null */
        return null;
      }
    },
    /** @param {string} key @param {string} value @returns {boolean} */
    setItem(key, value) {
      if (!backing || closed) return false;
      backing.setItem(String(key), String(value));
      return true;
    },
    /** @param {string} key @returns {void} */
    removeItem(key) {
      if (!backing || closed) return;
      try {
        backing.removeItem(String(key));
      } catch {
        /* expected: storage remove failure ignored on cleanup */
      }
    },
    keys: listKeys,
    /** @param {number} index @returns {string | null} */
    key(index) {
      const all = listKeys();
      const position = Number(index);
      return Number.isInteger(position) && position >= 0 && position < all.length ? all[position] : null;
    },
    get length() { return listKeys().length; },
    async flush() {},
    close() { closed = true; },
    status() { return Object.freeze({ mode, ready: true, closed }); },
    isQuotaError,
  });
}
