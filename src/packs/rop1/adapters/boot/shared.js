// @ts-check
/**
 * Boot DOM id bank, per-context runtime, lane seams, and boot-state ensuring.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { ROP1_PACK } from '../../../../game/packs/rop1-pack.js';
import { createRop1HostState } from '../state.js';

/** Boot-captured element handles; keys match the Stage-4A DOM bucket. */
export const BOOT_DOM_IDS = Object.freeze([
  ['canvas', 'game'],
  ['status', 'status'],
  ['live', 'dialogue-live'],
  ['startBtn', 'btn-start'],
  ['newcycleBtn', 'btn-newcycle'],
  ['titleBtn', 'btn-title'],
  ['nextBtn', 'btn-next'],
  ['soundBtn', 'btn-sound'],
  ['fullBtn', 'btn-full'],
  ['pauseBtn', 'btn-pause'],
  ['bagBtn', 'btn-bag'],
  ['charsBtn', 'btn-chars'],
  ['keywordsBtn', 'btn-keywords'],
  ['quicksaveBtn', 'btn-quicksave'],
  ['minimapBtn', 'btn-minimap'],
  ['inspector', 'inspector'],
  ['panelChoice', 'panel-choice'],
  ['panelPopup', 'panel-popup'],
  ['panelNotice', 'panel-notice'],
  ['panelMinigame', 'panel-minigame'],
  ['panels', 'panels'],
  ['panelProfile', 'panel-profile'],
  ['panelInventory', 'panel-inventory'],
  ['panelMinimap', 'panel-minimap'],
  ['panelChars', 'panel-chars'],
  ['panelTransfer', 'panel-transfer'],
  ['panelKeywords', 'panel-keywords'],
  ['panelSaves', 'panel-saves'],
  ['frameError', 'frame-error'],
]);

/**
 * Per-context boot bookkeeping. WeakMap keyed by the host context so nothing
 * is retained after the host is discarded and no module-level singleton is
 * shared between mounts.
 * @typedef {object} Rop1BootRuntime
 * @property {Array<() => void>} listeners
 * @property {any} frameHandle
 * @property {boolean} pumpStarted
 * @property {boolean} pumpStopped
 */

/** @type {WeakMap<object, Rop1BootRuntime>} */
export const BOOT_RUNTIME = new WeakMap();
/** @type {WeakSet<object>} */
export const BOOT_INSTALLED = new WeakSet();

/**
 * Lane function lookup (`c.api.<name>`).
 * @param {any} c
 * @param {string} name
 * @returns {((...args: any[]) => any) | null}
 */
export function laneFn(c, name) {
  const fn = c?.api?.[name];
  return typeof fn === 'function' ? fn : null;
}

/**
 * Call an optional lane seam; a missing seam is inert.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
export function callLane(c, name, ...args) {
  const fn = laneFn(c, name);
  if (!fn) return undefined;
  return fn(...args);
}

/**
 * @param {any} value
 * @returns {value is Promise<any>}
 */
export function isThenable(value) {
  return !!value && typeof value.then === 'function';
}

/**
 * @param {any} c
 * @returns {Rop1BootRuntime}
 */
export function bootRuntimeOf(c) {
  let runtime = BOOT_RUNTIME.get(c);
  if (!runtime) {
    runtime = { listeners: [], frameHandle: null, pumpStarted: false, pumpStopped: false };
    BOOT_RUNTIME.set(c, runtime);
  }
  return runtime;
}

/**
 * Active pack for this host context. Contract order: the integrator's port,
 * then the Stage-4A session bucket, then the Pack-1 default.
 * @param {any} c
 * @returns {any}
 */
export function packOf(c) {
  return c?.ports?.gamePack ?? c?.state?.session?.gamePack ?? ROP1_PACK;
}

/**
 * Fill missing Stage-4A state buckets on a partial context, then make
 * `c.state.dom` and `c.dom` the same object. Never touches the document.
 * @param {any} c
 * @returns {any}
 */
export function ensureBootState(c) {
  if (!c.state || typeof c.state !== 'object') {
    c.state = createRop1HostState({ dom: c.dom ?? null });
  }
  installMissingBuckets(c.state, c.dom ?? null);
  if (!c.state.dom || typeof c.state.dom !== 'object') c.state.dom = {};
  if (!c.dom || typeof c.dom !== 'object') c.dom = c.state.dom;
  if (c.dom !== c.state.dom) mergeDomHandles(c);
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (!c.runtime || typeof c.runtime !== 'object') c.runtime = {};
  return c.state;
}

/**
 * @param {any} state
 * @param {any} dom
 * @returns {void}
 */
export function installMissingBuckets(state, dom) {
  if (!state || typeof state !== 'object') return;
  const template = createRop1HostState({ dom: dom ?? state.dom ?? null });
  for (const key of Object.keys(template)) {
    if (state[key] === undefined || state[key] === null) state[key] = template[key];
  }
}

/**
 * Fold hand-injected `c.dom` handles into the shared state DOM bucket.
 * @param {any} c
 * @returns {void}
 */
export function mergeDomHandles(c) {
  const target = c.state.dom;
  for (const key of Object.keys(c.dom)) {
    if (target[key] === undefined || target[key] === null) target[key] = c.dom[key];
  }
  c.dom = target;
}
