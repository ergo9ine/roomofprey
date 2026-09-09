/** ROP1 host connection. Imports are inert; the entry point chooses when to connect. */
import { createCloudSaveStorage } from './cloud-saves.js';
import { mountAccountPanel } from '../ui/account.js';
import { ensureRoP1WorkerReady } from './rop1-worker-ready.js';

let activeConnection = null;
let pendingConnection = null;

export function isRoP1SaveKey(key) {
  return typeof key === 'string'
    && /^roomofprey\.(?:profile|rank|endings|save\.(?:quick:0|manual:[0-2]))$/.test(key);
}

/** Direct app imports used by diagnostic tools keep their existing storage seam. */
export function getRoP1Storage() {
  if (activeConnection) return activeConnection.storage;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/**
 * Initialize account saves before ROP1 reads its profile or checkpoint.
 * The entry point invokes this only for ROP1. Guest saves stay in place;
 * account saves never import them automatically. Other packs stay local.
 */
export function connectRoP1Storage(options = {}) {
  if (activeConnection) return Promise.resolve(activeConnection);
  if (pendingConnection) return pendingConnection;
  pendingConnection = createConnection(options).finally(() => { pendingConnection = null; });
  return pendingConnection;
}

async function createConnection({
  window: win = globalThis.window,
  document: doc = globalThis.document,
  storage,
  fetch: fetcher,
  mountPanel = false,
  debounceMs,
  requestTimeoutMs,
} = {}) {
  if (activeConnection) return activeConnection;
  let backing = storage;
  if (backing === undefined) {
    try { backing = win?.localStorage ?? globalThis.localStorage ?? null; } catch { backing = null; }
  }
  let fetchRequest = fetcher ?? (typeof win?.fetch === 'function' ? win.fetch.bind(win) : globalThis.fetch);
  try { await ensureRoP1WorkerReady(win); }
  catch (failure) {
    // An unverified old cache-first worker must never receive private APIs.
    fetchRequest = async () => { throw failure; };
  }
  let returnTo = '/?game=1';
  try {
    const location = win?.location;
    const url = new URL(location?.href ?? doc?.URL);
    returnTo = `${url.pathname}${url.search}${url.hash}`;
  } catch { /* A non-browser harness can use the canonical ROP1 entry. */ }
  const sessionUrl = `/api/session?${new URLSearchParams({ return_to: returnTo })}`;
  const cloud = createCloudSaveStorage({
    storage: backing, fetch: fetchRequest, keyFilter: isRoP1SaveKey,
    cacheNamespace: 'rop1', sessionUrl,
    ...(debounceMs === undefined ? {} : { debounceMs }),
    ...(requestTimeoutMs === undefined ? {} : { requestTimeoutMs }),
  });
  await cloud.initialize();
  let panel = null;
  try {
    if (mountPanel && doc?.body) {
      const mount = typeof mountPanel === 'function' ? mountPanel : mountAccountPanel;
      panel = mount({ cloud, document: doc });
    }
  } catch { /* Account UI failure must not discard or block initialized saves. */ }
  const pending = () => cloud.getState().pendingCount > 0;
  const flush = () => pending() ? cloud.flush() : Promise.resolve(cloud.getState());
  const online = () => {
    const state = cloud.getState();
    if (pending() || state.state === 'offline') void cloud.retry();
  };
  const hidden = () => { if (doc?.visibilityState === 'hidden') void flush(); };
  const pagehide = () => { void flush(); };
  win?.addEventListener?.('online', online);
  win?.addEventListener?.('pagehide', pagehide);
  doc?.addEventListener?.('visibilitychange', hidden);
  const connection = {
    storage: cloud, cloud, panel, flush,
    dispose() {
      win?.removeEventListener?.('online', online);
      win?.removeEventListener?.('pagehide', pagehide);
      doc?.removeEventListener?.('visibilitychange', hidden);
      panel?.dispose?.();
      cloud.dispose();
      if (activeConnection === connection) activeConnection = null;
    },
  };
  activeConnection = connection;
  return connection;
}
