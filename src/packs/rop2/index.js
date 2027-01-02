// @ts-check
/**
 * Pack 2 (`검은방 2`) canonical entrypoint on the shared runtime kernel.
 *
 * The host implementation lives in `./host/` (session, boot, stack, frame loop,
 * menus, input, save flows, inspect console); this module only declares the
 * descriptor/plugin and the browser-facing `bootPack2` launcher.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createPackRuntime } from '../../runtime/runtime.js';
import { ROP2_DESCRIPTOR } from './descriptor.js';
import { createRop2SessionHost } from './adapters/session.js';

export { ROP2_DESCRIPTOR };

export const ROP2_PLUGIN = createPackPlugin({
  descriptor: ROP2_DESCRIPTOR,
  create: createRop2SessionHost,
});

export default ROP2_PLUGIN;

/**
 * @param {any} win
 * @param {string} key
 * @returns {any}
 */
function readHostValue(win, key) {
  const fromWin = win ? win[key] : undefined;
  if (fromWin !== undefined) return fromWin;
  return /** @type {any} */ (globalThis)[key];
}

/**
 * @param {any} win
 * @param {string} key
 * @returns {any}
 */
function bindHostHandler(win, key) {
  const fn = readHostValue(win, key);
  return typeof fn === 'function' ? fn.bind(win ?? globalThis) : () => {};
}

/**
 * @param {string} key
 * @returns {any}
 */
function bindHostGlobalFunction(key) {
  const fn = /** @type {any} */ (globalThis)[key];
  return typeof fn === 'function' ? fn.bind(globalThis) : undefined;
}

/**
 * @param {any} win
 * @returns {any}
 */
function readHostStorage(win) {
  try {
    return readHostValue(win, 'localStorage');
  } catch {
    /* expected: storage can be denied */
    return null;
  }
}

/**
 * @param {any} win
 * @returns {any}
 */
function createHostWindowFacade(win) {
  return {
    document: readHostValue(win, 'document'),
    localStorage: readHostStorage(win) ?? null,
    location: readHostValue(win, 'location'),
    get fetch() {
      if (typeof win?.fetch === 'function') return /** @type {(...args: any[]) => any} */ ((...args) => win.fetch(...args));
      if (typeof globalThis.fetch === 'function') return /** @type {(...args: any[]) => any} */ ((...args) => /** @type {any} */ (globalThis.fetch)(...args));
      return undefined;
    },
    Audio: readHostValue(win, 'Audio'),
    Image: readHostValue(win, 'Image'),
    createImageBitmap: readHostValue(win, 'createImageBitmap'),
    open: readHostValue(win, 'open'),
    addEventListener: bindHostHandler(win, 'addEventListener'),
    removeEventListener: bindHostHandler(win, 'removeEventListener'),
    requestAnimationFrame: readHostValue(win, 'requestAnimationFrame'),
    cancelAnimationFrame: readHostValue(win, 'cancelAnimationFrame'),
    screen: readHostValue(win, 'screen'),
    matchMedia: typeof readHostValue(win, 'matchMedia') === 'function'
      ? readHostValue(win, 'matchMedia').bind(win)
      : bindHostGlobalFunction('matchMedia'),
    navigator: readHostValue(win, 'navigator'),
  };
}

/**
 * Partial headless hosts install only `globalThis.window` (or only
 * `globalThis.document`). Merge the process globals so the browser-port
 * builders always receive a coherent window facade.
 * @returns {any}
 */
function hostWindowFallback() {
  const win = /** @type {any} */ (globalThis.window);
  if (win && win.document) return win;
  if (!win && !globalThis.document) return null;
  return createHostWindowFacade(win);
}

/**
 * Boot Pack 2 through the shared pack runtime and return its published handle.
 * Synchronous local storage keeps the pack's Web-Storage transport intact when
 * no ports are supplied.
 * @param {Record<string, any>} [options]
 * @returns {Promise<any>}
 */
export async function bootPack2(options = {}) {
  const shellCanvas = options.shell?.canvas ?? null;
  /** @type {Record<string, any>} */
  const portOptions = { ...(options.portOptions ?? {}) };
  portOptions.storage = {
    storageMode: 'local',
    ...(options.portOptions?.storage ?? {}),
  };
  if (shellCanvas && !options.portOptions?.surface?.canvas) {
    portOptions.surface = { canvas: shellCanvas, ...(options.portOptions?.surface ?? {}) };
  }
  const doc = options.doc ?? shellCanvas?.ownerDocument ?? null;
  const runtime = createPackRuntime({
    plugin: ROP2_PLUGIN,
    ports: options.ports ?? null,
    portOptions,
    options: { ...options },
    win: options.win ?? hostWindowFallback(),
    doc,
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
