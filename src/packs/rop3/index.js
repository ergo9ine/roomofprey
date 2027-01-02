// @ts-check
/**
 * Pack 3 (`검은방 3` / Room of Prey 3) canonical entrypoint on the shared
 * runtime kernel.
 *
 * The host implementation lives in `./host/` (session, boot, stack, frame loop,
 * menus/shell, input, collection/front, minigames, saves/art); this module only
 * declares the descriptor/plugin and the browser-facing `bootPack3` launcher.
 * The Pack 3 `html[data-pack]` omission contract (`setDataPack: false`) and the
 * `roomofprey3.` Web-Storage transport are preserved.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createHostShell } from '../../platform/shell/host-shell.js';
import { createPackRuntime } from '../../runtime/runtime.js';
import { ROP3_PACK } from '../../game/packs/rop3-pack.js';
import { ROP3_DESCRIPTOR } from './descriptor.js';
import { createRop3SessionHost } from './adapters/session.js';

export { ROP3_DESCRIPTOR };

export const ROP3_PLUGIN = createPackPlugin({
  descriptor: ROP3_DESCRIPTOR,
  create: createRop3SessionHost,
});

export default ROP3_PLUGIN;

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
      if (typeof win?.fetch === 'function') return (/** @param {...any} args */ (...args) => win.fetch(...args));
      if (typeof globalThis.fetch === 'function') return (/** @param {...any} args */ (...args) => /** @type {any} */ (globalThis.fetch)(...args));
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
 * Boot Pack 3 through the shared pack runtime and return its published handle.
 * Omits `html[data-pack]` (`setDataPack: false`) and keeps the pack's
 * Web-Storage transport local when no ports are supplied.
 * @param {Record<string, any>} [options]
 * @returns {Promise<any>}
 */
export async function bootPack3(options = {}) {
  const shell = options.shell ?? createHostShell({
    pack: ROP3_PACK,
    search: options.search ?? (typeof location !== 'undefined' ? location.search : ''),
    setDataPack: false,
  });
  /** @type {Record<string, any>} */
  const portOptions = { ...(options.portOptions ?? {}) };
  portOptions.setDataPack = options.portOptions?.setDataPack ?? false;
  portOptions.storage = {
    storageMode: 'local',
    ...(options.portOptions?.storage ?? {}),
  };
  const shellCanvas = shell?.canvas ?? null;
  if (shellCanvas && !options.portOptions?.surface?.canvas) {
    portOptions.surface = { canvas: shellCanvas, ...(options.portOptions?.surface ?? {}) };
  }
  const doc = options.doc ?? shellCanvas?.ownerDocument ?? null;
  const runtime = createPackRuntime({
    plugin: ROP3_PLUGIN,
    ports: options.ports ?? null,
    portOptions,
    options: { ...options, shell },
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
