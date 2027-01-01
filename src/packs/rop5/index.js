// @ts-check
/**
 * Pack 5 (`회색도시` / Gray City 1) canonical entrypoint on the shared
 * runtime kernel (`E5` §2.4, Rewrite Wave 1 Step 1B).
 *
 * The host implementation lives in `./host/` (boot, audio, title router,
 * input, session); this module only declares the descriptor/plugin and the
 * browser-facing `bootPack5` launcher.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createPackRuntime } from '../../runtime/runtime.js';
import { ROP5_DESCRIPTOR } from './descriptor.js';
import { createRoP5SessionHost } from './host/session.js';
import '../../platform/myst/index.js';

export { ROP5_DESCRIPTOR };

export const ROP5_PLUGIN = createPackPlugin({
  descriptor: ROP5_DESCRIPTOR,
  create: createRoP5SessionHost,
});

export default ROP5_PLUGIN;

/**
 * Buffer storage callbacks that fire before the session attaches its
 * reporter (IDB init starts inside `createBrowserPorts`).
 * @param {{ onNotice: any, onError: any, pendingNotices: any[], pendingErrors: any[] }} hooks
 * @returns {{ onNotice: (info: any) => void, onError: (info: any) => void }}
 */
function createStorageCallbacks(hooks) {
  return {
    onNotice: (info) => {
      if (hooks.onNotice) hooks.onNotice(info);
      else hooks.pendingNotices.push(info);
    },
    onError: (info) => {
      if (hooks.onError) hooks.onError(info);
      else hooks.pendingErrors.push(info);
    },
  };
}

/**
 * Boot Pack 5 through the shared pack runtime and return its published handle.
 * @param {Record<string, any>} [options]
 * @returns {Promise<any>}
 */
export async function bootPack5(options = {}) {
  const storageHooks = { onNotice: null, onError: null, pendingNotices: [], pendingErrors: [] };
  const storageCallbacks = createStorageCallbacks(storageHooks);
  const portOptions = { ...(options.portOptions ?? {}) };
  portOptions.storage = {
    storageMode: 'idb',
    dbName: 'roomofprey5-saves',
    storeName: 'kv',
    ...(options.portOptions?.storage ?? {}),
    onNotice: storageCallbacks.onNotice,
    onError: storageCallbacks.onError,
  };
  const runtime = createPackRuntime({
    plugin: ROP5_PLUGIN,
    ports: options.ports ?? null,
    portOptions,
    options: { ...options, storageHooks },
    win: options.win ?? null,
    doc: options.doc ?? null,
  });
  await runtime.boot();
  const handle = runtime.getSnapshot();
  let disposed = false;
  return Object.freeze({
    ...handle,
    runtime,
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        handle?.dispose?.();
      } finally {
        runtime.dispose();
      }
    },
  });
}
