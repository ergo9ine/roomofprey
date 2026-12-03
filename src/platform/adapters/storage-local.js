// @ts-check
/**
 * Safe Web Storage adapter & in-memory fallback (`E5` §2.3, `E10` §2.2).
 *
 * Uses the `safeBrowserStorage` external-boundary probe pattern (`BUG-02`):
 * privacy-hardened browsers, sandboxed iframes, and zero-quota WebViews
 * degrade cleanly to a seeded in-memory store without throwing during boot.
 */

import { createStoragePort } from '../contracts/ports.js';

export const DEFAULT_STORAGE_PROBE_KEY = 'roomofprey.storage.probe';

const errName = (err) => String((err && (err.name || err.code)) || 'Error').slice(0, 40);

/** True iff `err` represents a browser storage quota exhaustion error. */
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
 * `clear`, `key`, `length`), optionally seeded once from a readable store.
 */
export function createMemoryStorage(seed = null, probeKey = DEFAULT_STORAGE_PROBE_KEY) {
  const map = new Map();
  if (seed) {
    try {
      const n = Number(seed.length) || 0;
      for (let i = 0; i < n; i += 1) {
        const k = seed.key(i);
        if (k === null || k === undefined || k === probeKey) continue;
        const v = seed.getItem(k);
        if (v !== null && v !== undefined) map.set(String(k), String(v));
      }
    } catch {
      /* expected: unreadable seed store yields an empty memory store */
    }
  }
  return {
    getItem(key) {
      const k = String(key);
      return map.has(k) ? map.get(k) : null;
    },
    setItem(key, value) { map.set(String(key), String(value)); },
    removeItem(key) { map.delete(String(key)); },
    clear() { map.clear(); },
    key(index) {
      const n = Number(index);
      if (!Number.isInteger(n) || n < 0 || n >= map.size) return null;
      let i = 0;
      for (const k of map.keys()) {
        if (i === n) return k;
        i += 1;
      }
      return null;
    },
    get length() { return map.size; },
  };
}

/**
 * Resolve an explicit store or safely probe `win.localStorage` without letting
 * `SecurityError` escape.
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
 * @returns {{ ok: boolean, kind: 'ok'|'denied'|'null'|'read'|'quota'|'write', reason: string|null, store: object|null, readable: object|null }}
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
 * Create a frozen `StoragePort` backed by safe `localStorage` with automatic
 * in-memory fallback when browser storage is denied or unwritable.
 * @param {{
 *   storage?: any,
 *   win?: any,
 *   probeKey?: string,
 *   onFallback?: ((probe: { ok: boolean, kind: string, reason: string | null, store: object | null, readable: object | null }) => void) | null,
 * }} [options]
 * @returns {import('../contracts/ports.js').StoragePort}
 */
export function createLocalStoragePort({
  storage = null,
  win = globalThis,
  probeKey = DEFAULT_STORAGE_PROBE_KEY,
  onFallback = null,
} = {}) {
  let backing = safeBrowserStorage(storage, win);
  let fallback = null;
  if (!storage) {
    const probe = probeBrowserStorage(win, probeKey);
    if (probe.ok) {
      backing = probe.store;
    } else {
      fallback = createMemoryStorage(probe.readable, probeKey);
      backing = fallback;
      if (typeof onFallback === 'function') onFallback(probe);
    }
  } else if (!backing) {
    fallback = createMemoryStorage(null, probeKey);
    backing = fallback;
  }

  return createStoragePort({
    getItem(key) {
      try {
        return backing.getItem(String(key));
      } catch {
        /* expected: storage read failure degrades to null */
        return null;
      }
    },
    setItem(key, value) {
      backing.setItem(String(key), String(value));
    },
    removeItem(key) {
      try {
        backing.removeItem(String(key));
      } catch {
        /* expected: storage remove failure ignored on cleanup */
      }
    },
    async flush() {},
    isQuotaError,
  });
}
