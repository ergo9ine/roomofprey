// @ts-check
/**
 * Shared leaf: lane registry, policy and read-only host accessors.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  ActiveLaneRegistry,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1PolicyOf,
  rop1WallNow,
} from '../state.js';

/** Last installed lane context registry, so legacy standalone exports keep working. */
/** @type {ActiveLaneRegistry<any>} */
export const MENU_LANES = new ActiveLaneRegistry();

/** Native leaf tab strip entries (`GMenuFrame` icon list, 5 icons). */
export const LEAF_TAB_COUNT = 5;

/** Ordinary overview icon rows (`GMenuFrame` tab list, 5 icons). */
export const OVERVIEW_TAB_ROWS = Object.freeze([0, 1, 2, 3, 4]);

/** Choice-reference rows: bag0/options3/quit4 stay locked either way. */
export const CHOICE_REF_TAB_ROWS = Object.freeze([1, 2]);

/** Notebook cadence (`GMenuFrame_Initialize` 0x3b260 sets 50 ms). */
export const MENU_CADENCE_MS = 50;

/** Labels whose actions stay legal while the notebook owns input. */
export const MENU_ACTION_ALLOW = new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']);

// ---------------------------------------------------------------------------
// Policy + read-only context access
// ---------------------------------------------------------------------------

/**
 * Resolve the effective PatchPolicy for this lane.
 * @param {any} c
 * @returns {any}
 */
export function lanePolicyOf(c) {
  try {
    return rop1PolicyOf(c);
  } catch {
    /* expected: detached harnesses may not expose an active policy */
    return null;
  }
}

/**
 * True when canonical patch `id` is enabled for this lane.
 * @param {any} c
 * @param {string} id
 * @returns {boolean}
 */
export function patchOn(c, id) {
  return rop1PatchEnabled(c, id);
}

/**
 * Emit lane telemetry only for an enabled canonical patch.
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
export function firePatch(c, id, site, detail = null, visual = false) {
  if (!patchOn(c, id)) return false;
  return rop1FirePatch(c, id, site, detail, visual);
}

/**
 * @param {any} c
 * @returns {any}
 */
export function stateOf(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function secondaryBucket(c) {
  return stateOf(c)?.secondary ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function menuBucket(c) {
  return stateOf(c)?.menu ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function optionsBucket(c) {
  return stateOf(c)?.options ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function acquireBucket(c) {
  return stateOf(c)?.acquire ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function timersBucket(c) {
  return stateOf(c)?.timers ?? null;
}

/**
 * Playtime wall-clock sample: an injected/real perf clock wins; the native
 * touch clock and finally the host wall clock are the no-perf fallbacks.
 * @param {any} c
 * @returns {number}
 */
export function playtimeNow(c) {
  const injected = c?.runtime?.perfNow ?? c?.ports?.perfNow ?? c?.performance?.now;
  const hasGlobalPerf = typeof performance !== 'undefined' && performance
    && typeof performance.now === 'function';
  if (typeof injected === 'function' || hasGlobalPerf) return Math.trunc(rop1PerfNow(c));
  const clock = c?.api?.gameTouchClock;
  return Math.trunc(typeof clock === 'function' ? clock() : rop1WallNow(c));
}

/**
 * @param {any} c
 * @returns {any}
 */
export function catalogsOf(c) {
  return stateOf(c)?.assets?.catalogs ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function sessionOf(c) {
  return stateOf(c)?.session?.session ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function lastSnapOf(c) {
  return stateOf(c)?.session?.lastSnap ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
export function requestOf(c) {
  return stateOf(c)?.session?.request ?? 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
export function screenOf(c) {
  return stateOf(c)?.screen?.screen ?? 'loading';
}

/**
 * Live pack id (the shared host installs this lane for Pack 1; ports keep
 * a safe Pack-1 default so detached harnesses do not crash).
 * @param {any} c
 * @returns {number}
 */
export function packIdOf(c) {
  const direct = stateOf(c)?.session?.gamePackId;
  if (Number.isInteger(direct)) return direct;
  const pack = c?.ports?.gamePack ?? c?.runtime?.gamePack ?? c?.api?.gamePack?.();
  const id = pack?.id;
  return Number.isInteger(id) ? id : 1;
}

/**
 * Resolve the owner document from an injected boot handle or the global.
 * @param {any} c
 * @returns {any}
 */
export function docOf(c) {
  const injected = c?.doc ?? c?.document ?? c?.runtime?.document ?? null;
  if (injected) return injected;
  try {
    return typeof document !== 'undefined' ? document : null;
  } catch {
    /* expected: headless harnesses may not expose a global document */
    return null;
  }
}

/**
 * Resolve a shared owner handle from the lane API, ports, or runtime.
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
function ownerOf(c, key) {
  const fromApi = c?.api?.[key];
  if (typeof fromApi === 'function') {
    try {
      return fromApi();
    } catch {
      /* expected: a detached owner accessor may reject before mount */
      return null;
    }
  }
  if (fromApi) return fromApi;
  const fromPorts = c?.[key] ?? c?.runtime?.[key] ?? c?.ports?.[key];
  if (typeof fromPorts === 'function') return fromPorts();
  return fromPorts ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function nativeMenuOf(c) {
  return ownerOf(c, 'nativeMenu');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function minimapOf(c) {
  return ownerOf(c, 'minimapController');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function paintOwnerOf(c) {
  return ownerOf(c, 'paintOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function audioOwnerOf(c) {
  return ownerOf(c, 'audioOwner');
}

/**
 * Resolve the frame-loop handle without invoking it: production registers
 * `frameLoop` as a callable function object carrying `.nativeKeyCallback`
 * and friends, so an `ownerOf(...)` style call would tick the loop instead
 * of returning the handle.
 * @param {any} c
 * @returns {any}
 */
export function frameLoopOf(c) {
  return c?.api?.frameLoop ?? c?.frameLoop ?? c?.runtime?.frameLoop ?? c?.ports?.frameLoop ?? null;
}

/**
 * @param {any} c
 * @param {string} text
 * @param {string} [channel]
 * @returns {void}
 */
export function notifyLane(c, text, channel) {
  const notify = c?.api?.notify;
  if (typeof notify === 'function') {
    notify(text, channel);
    return;
  }
  const port = c?.ports?.notify;
  if (typeof port === 'function') port(text, channel);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function syncChromeLane(c) {
  c?.api?.syncChrome?.();
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function requestMenuPaintLane(c, token) {
  c?.api?.requestMenuPaint?.(token);
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function requestTitlePaintLane(c, token) {
  c?.api?.requestTitlePaint?.(token);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function unlockAudioLane(c) {
  c?.api?.unlockAudio?.();
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
export function eventLogicalPointLane(c, event) {
  const fn = c?.api?.eventLogicalPoint;
  return typeof fn === 'function' ? fn(event) : null;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function nativeTitleReturnOwnsInputLane(c) {
  const fn = c?.api?.nativeTitleReturnOwnsInput;
  return typeof fn === 'function' ? fn() === true : false;
}

/**
 * Late-bound hub dispatch for the two genuinely cyclic seams
 * (`handleMenuEffect` / `handleNativeMenuPointer`). Lower modules call
 * through this const registry instead of importing their callers, which
 * keeps the module graph acyclic; registrations run at load time in
 * `menu-effects.js` / `menu-pointer.js` before any runtime call.
 * @type {Record<string, any>}
 */
export const menusSecondaryInternal = Object.create(null);

/**
 * Per-mount AbortControllers keyed by the secondary bucket (no extra state
 * fields). The signal is handed to each presentation mount in its actions
 * object and aborted by `unmountSecondary` at the same teardown point that
 * calls the mount's own `unmount()`, which removes its DOM listeners.
 * @type {WeakMap<object, any>}
 */
const secondaryMountAborts = new WeakMap();

/**
 * Arm a fresh mount signal for `bucket`, replacing (and aborting) any prior.
 * @param {any} bucket
 * @returns {any}
 */
export function beginSecondaryMountSignal(bucket) {
  endSecondaryMountSignal(bucket);
  const abort = typeof AbortController === 'function' ? new AbortController() : null;
  if (bucket && typeof bucket === 'object' && abort) secondaryMountAborts.set(bucket, abort);
  return abort?.signal ?? null;
}

/**
 * Abort and drop the mount signal armed for `bucket`, if any.
 * @param {any} bucket
 * @returns {void}
 */
export function endSecondaryMountSignal(bucket) {
  if (!bucket || typeof bucket !== 'object') return;
  const abort = secondaryMountAborts.get(bucket) ?? null;
  if (!abort) return;
  secondaryMountAborts.delete(bucket);
  try {
    abort.abort();
  } catch {
    /* expected: aborting a released mount signal is best-effort */
  }
}
