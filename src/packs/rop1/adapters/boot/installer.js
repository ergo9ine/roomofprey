// @ts-check
/**
 * Boot lane installer and API exposure.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { ROP1_PACK } from '../../../../game/packs/rop1-pack.js';
import { registerRop1LaneApi } from '../state.js';
import { BOOT_INSTALLED, ensureBootState, packOf } from './shared.js';
import { captureBootDom, stampBootDocument } from './dom.js';
import { ensureGate, ensureRenderer, fetchBootJson, resolveStorage } from './fetch.js';
import { bindBootListeners, teardownBootLane } from './listeners.js';
import { bootRop1Host } from './boot-host.js';

/**
 * Expose the required boot-lane API keys on `c.api` plus the port mirrors
 * other lanes read (`c.ports.gamePack`, `c.ports.renderer`, `c.ports.storage`,
 * `c.ports.catalogs`, `c.ports.boot`, `c.ports.start`).
 * @param {any} c
 * @returns {any}
 */
function exposeBootApi(c) {
  const renderer = () => c.renderer ?? c.ports.renderer ?? null;
  const storage = () => resolveStorage(c);
  const catalogs = () => c.state?.assets?.catalogs ?? null;
  c.ports.boot = () => bootRop1Host(c);
  c.ports.start = () => bootRop1Host(c);
  c.ports.renderer = c.renderer ?? c.ports.renderer ?? null;
  c.ports.storage = resolveStorage(c);
  c.ports.catalogs = catalogs;
  if (!c.ports.gamePack) c.ports.gamePack = c.state.session.gamePack ?? ROP1_PACK;
  registerRop1LaneApi(c, {
    boot: () => bootRop1Host(c),
    start: () => bootRop1Host(c),
    gamePack: () => packOf(c),
    renderer,
    storage,
    catalogs,
    bootRop1Host: () => bootRop1Host(c),
    fetchRop1Json: /** @param {any} path */ (path) => fetchBootJson(c, path),
  });
  return c.api ?? null;
}

/**
 * Install the Pack-1 boot lane on `c`. Captures the boot DOM bank, constructs
 * the renderer/gate/storage seams when the host did not inject them, binds the
 * cleanup-tracked listeners and registers the lane API. A headless context
 * (no document/canvas) installs without touching the DOM.
 * @param {any} c
 * @returns {any}
 */
export function installRop1BootLane(c) {
  if (!c || typeof c !== 'object') return c;
  ensureBootState(c);
  captureBootDom(c);
  stampBootDocument(c);
  ensureGate(c);
  const renderer = ensureRenderer(c);
  const storage = resolveStorage(c);
  c.storage = storage;
  c.ports.storage = storage;
  c.ports.renderer = renderer;
  exposeBootApi(c);
  if (!BOOT_INSTALLED.has(c)) {
    BOOT_INSTALLED.add(c);
    bindBootListeners(c);
    if (typeof c.addCleanup === 'function') c.addCleanup(() => teardownBootLane(c));
  }
  return c;
}
