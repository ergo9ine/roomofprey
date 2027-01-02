// @ts-check
/**
 * Pack 4 (`검은방 4` / Room of Prey 4) canonical entrypoint on the shared
 * runtime kernel (Rewrite Wave 1 Step 1C).
 *
 * The host implementation lives in `./host/` (session, boot, geometry, audio,
 * storage, surfaces, HUD, front end, input); this module only declares the
 * descriptor/plugin and the browser-facing `bootPack4` launcher.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createPackRuntime } from '../../runtime/runtime.js';
import { ROP4_DESCRIPTOR } from './descriptor.js';
import { createRop4SessionHost } from './adapters/session.js';

export { ROP4_DESCRIPTOR };

export const ROP4_PLUGIN = createPackPlugin({
  descriptor: ROP4_DESCRIPTOR,
  create: createRop4SessionHost,
});

export default ROP4_PLUGIN;

/**
 * Headless hosts often install only `globalThis.document` / `localStorage`.
 * Give the browser-port builders the same globals instead of a null window.
 * @returns {any}
 */
function hostWindowFallback() {
  if (globalThis.window) return globalThis.window;
  if (!globalThis.document) return null;
  let storage = null;
  try { storage = globalThis.localStorage ?? null; } catch { /* expected: storage can be denied */ }
  return {
    document: globalThis.document,
    localStorage: storage,
    location: globalThis.location,
    get fetch() {
      return typeof globalThis.fetch === 'function'
        ? /** @param {any} args @returns {any} */ (...args) => /** @type {any} */ (globalThis.fetch)(...args)
        : undefined;
    },
    Audio: globalThis.Audio,
    open: globalThis.open,
  };
}

/**
 * Boot Pack 4 through the shared pack runtime and return its published handle.
 * Synchronous local storage keeps the pack's Web-Storage transport intact when
 * no ports are supplied.
 * @param {Record<string, any>} [options]
 * @returns {Promise<any>}
 */
export async function bootPack4(options = {}) {
  const portOptions = { ...(options.portOptions ?? {}) };
  portOptions.storage = {
    storageMode: 'local',
    ...(options.portOptions?.storage ?? {}),
  };
  const runtime = createPackRuntime({
    plugin: ROP4_PLUGIN,
    ports: options.ports ?? null,
    portOptions,
    options: { ...options },
    win: options.win ?? hostWindowFallback(),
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
