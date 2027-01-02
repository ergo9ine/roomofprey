// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — lane registry, host-state buckets/accessors, clocks and tick-anchor helpers.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { getActiveGamePack } from '../../../../game/active-pack.js';
import {
  ActiveLaneRegistry,
  isInspectMode,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1WallNow,
} from '../state.js';

/** Standalone `frameLoop` singleton, registered by `frame-tail.js` at module
 * load. `frameLoopOf` reads this holder instead of importing `frameLoop`
 * directly, keeping the submodule import graph acyclic; the value is the
 * exact same function object the facade re-exports.
 * @type {{ loop: any }}
 */
export const FRAME_LOOP_SINGLETON = { loop: null };

/** Native 20 fps menu cadence (`MyTimer_setFrameRateMenu` 0x56760). */
export const MENU_CADENCE_MS = 50;

/** MIDASKernelManager::timerLoop 0x6913c..0x69224 look-ahead window. */
export const TIMER_LOOKAHEAD_MS = 10;

/** MyTimer_setTimerAfterPaint 0x567dc..0x567e8 minimum re-arm delay. */
export const TIMER_WORK_FLOOR_MS = 30;

/** MainFrame_Process wraps only after the previous counter is > 1000. */
export const MAIN_FRAME_WRAP = 1000;

/** Native title-load barrier owner for session-less callbacks. */
export const NATIVE_TITLE_FRAME_LOAD_OWNER = Object.freeze({ title: true });

/** `?inspect=1` boot mirror (same expression as `src/app.js` `INSPECT`). */
export const INSPECT = isInspectMode(typeof location === 'undefined' ? '' : location.search);

/** Last installed lane registry (standalone exports keep working without a context). */
/** @type {ActiveLaneRegistry<any>} */
export const FRAME_LANES = new ActiveLaneRegistry();

/** Module mirrors for the exports tests call without a host context. */
export const STANDALONE_CHROME = { appHidden: false };

export const STANDALONE_INPUT = { pack1HostBoundary: null };

export const STANDALONE_FRAME = { pack1FrameDelivery: null, pack1Gesture: null };

/* ------------------------------------------------------------------ *
 * Policy seams
 * ------------------------------------------------------------------ */

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` bag,
 * a host context `c`, or null all resolve through the canonical Pack-1
 * helpers (which fall back to `getActivePatchPolicy()`).
 * @param {any} source
 * @returns {any}
 */
export function lanePolicyContext(source) {
  if (source && typeof source.isEnabled === 'function' && typeof source.patchFired === 'function') {
    return { state: { policy: { value: source } } };
  }
  const policy = source && typeof source === 'object' ? source.policy : null;
  if (policy && typeof policy.isEnabled === 'function') {
    return { state: { policy: { value: policy } } };
  }
  return source && typeof source === 'object' ? source : null;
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
 * True when any of `ids` is enabled; the site then runs the ported branch.
 * @param {any} c
 * @param {string[]} ids
 * @returns {boolean}
 */
export function anyPatchOn(c, ids) {
  for (const id of ids) {
    if (patchOn(c, id)) return true;
  }
  return false;
}

/**
 * Fire telemetry for each enabled id in `ids`.
 * @param {any} c
 * @param {string[]} ids
 * @param {string} site
 * @param {any} [detail]
 * @returns {void}
 */
export function fireEachPatch(c, ids, site, detail = null) {
  for (const id of ids) {
    firePatch(c, id, site, detail);
  }
}

/* ------------------------------------------------------------------ *
 * Context and state resolvers
 * ------------------------------------------------------------------ */

/**
 * @param {any} c
 * @returns {any}
 */
export function hostState(c) {
  return c?.state ?? null;
}

/**
 * Read a boot-owned singleton the way the sibling lanes do:
 * runtime -> ports -> api -> host context.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function hostHandle(c, name) {
  if (!c || typeof c !== 'object') return null;
  if (c.runtime && c.runtime[name] !== undefined) return c.runtime[name];
  if (c.ports && c.ports[name] !== undefined) return c.ports[name];
  if (c.api && c.api[name] !== undefined) return c.api[name];
  return c[name] ?? null;
}

/**
 * Resolve one lane API function without optional-chaining noise per call.
 * @param {any} c
 * @param {string} name
 * @returns {Function | null}
 */
export function laneApi(c, name) {
  const fn = c?.api ? c.api[name] : null;
  return typeof fn === 'function' ? fn : null;
}

/**
 * Bounded-arg lane API call (`fn(a, b, d, e)`), inert when unregistered.
 * @param {any} c
 * @param {string} name
 * @param {any} [a]
 * @param {any} [b]
 * @param {any} [d]
 * @param {any} [e]
 * @returns {any}
 */
export function callLane(c, name, a, b, d, e) {
  const fn = laneApi(c, name);
  return fn ? fn(a, b, d, e) : undefined;
}

/** @param {any} c @returns {any} */
export function screenBucket(c) {
  return hostState(c)?.screen ?? {};
}

/** @param {any} c @returns {any} */
export function sessionBucket(c) {
  return hostState(c)?.session ?? {};
}

/** @param {any} c @returns {any} */
export function timersBucket(c) {
  return hostState(c)?.timers ?? {};
}

/** @param {any} c @returns {any} */
export function titleBucket(c) {
  return hostState(c)?.title ?? {};
}

/** @param {any} c @returns {any} */
export function menuBucket(c) {
  return hostState(c)?.menu ?? {};
}

/** @param {any} c @returns {any} */
export function chromeBucket(c) {
  return hostState(c)?.chrome ?? STANDALONE_CHROME;
}

/** @param {any} c @returns {any} */
export function terminalBucket(c) {
  return hostState(c)?.terminal ?? {};
}

/** @param {any} c @returns {any} */
export function inputBucket(c) {
  return hostState(c)?.input ?? STANDALONE_INPUT;
}

/** @param {any} c @returns {any} */
export function quicksaveBucket(c) {
  return hostState(c)?.quicksave ?? {};
}

/** @param {any} c @returns {any} */
export function minigameBucket(c) {
  return hostState(c)?.minigame ?? {};
}

/** @param {any} c @returns {any} */
export function optionsBucket(c) {
  return hostState(c)?.options ?? {};
}

/** @param {any} c @returns {any} */
export function gamePackOf(c) {
  const injected = hostHandle(c, 'gamePack');
  if (injected && Number.isInteger(injected.id)) return injected;
  try {
    return getActiveGamePack();
  } catch {
    /* expected: a detached harness may omit the pack registry */
    return null;
  }
}

/**
 * Boot pack id. The lane treats an unknown registry as Pack 1, like app.js.
 * @param {any} c
 * @returns {number}
 */
export function packIdOf(c) {
  return gamePackOf(c)?.id ?? 1;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function sessionOf(c) {
  return sessionBucket(c).session ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
export function requestOf(c) {
  return sessionBucket(c).request ?? 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
export function screenOf(c) {
  return screenBucket(c).screen ?? 'loading';
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function appHiddenOf(c) {
  const chrome = chromeBucket(c);
  return chrome?.appHidden === true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function pausedOf(c) {
  return sessionBucket(c).paused === true;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function haltOf(c) {
  return sessionBucket(c).halt ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
export function gameTickMsOf(c) {
  const value = optionsBucket(c).gameTickMs;
  return typeof value === 'number' ? value : 55;
}

/** @param {any} c @returns {any} */
export function audioOwnerOf(c) {
  const getter = c?.api?.getAudioOwner;
  if (typeof getter === 'function') {
    try {
      const owner = getter();
      if (owner) return owner;
    } catch {
      /* expected: an audio owner getter may reject a detached harness */
    }
  }
  return hostHandle(c, 'audioOwner') ?? null;
}

/** @param {any} c @returns {any} */
export function paintOwnerOf(c) {
  return hostHandle(c, 'paintOwner');
}

/** @param {any} c @returns {any} */
export function nativeMenuOf(c) {
  const raw = hostHandle(c, 'nativeMenu');
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c @returns {boolean} */
export function nativeMenuIsOpen(c) {
  const menu = nativeMenuOf(c);
  return Boolean(menu && typeof menu.isOpen === 'function' && menu.isOpen());
}

/** @param {any} c @returns {any} */
export function minimapOf(c) {
  return hostHandle(c, 'minimapController');
}

/** @param {any} c @returns {boolean} */
export function minimapIsOpen(c) {
  const controller = minimapOf(c);
  return Boolean(controller && typeof controller.isOpen === 'function' && controller.isOpen());
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function paintBusy(c) {
  const owner = paintOwnerOf(c);
  if (!owner || typeof owner.busy !== 'function') return false;
  try {
    return owner.busy() === true;
  } catch {
    /* expected: a detached paint owner may reject a probe */
    return false;
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
export function frameDeliveryOf(c) {
  const raw = hostHandle(c, 'pack1FrameDelivery');
  if (raw !== null && raw !== undefined) return raw;
  return c ? null : STANDALONE_FRAME.pack1FrameDelivery;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function gestureOf(c) {
  const raw = hostHandle(c, 'pack1Gesture');
  if (raw !== null && raw !== undefined) return raw;
  return c ? null : STANDALONE_FRAME.pack1Gesture;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function frameLoopOf(c) {
  const raw = hostHandle(c, 'frameLoop');
  if (typeof raw === 'function') return raw;
  if (c) return null;
  return FRAME_LANES.current()?.loop ?? FRAME_LOOP_SINGLETON.loop;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function docOf(c) {
  const dom = c?.dom ?? hostState(c)?.dom ?? {};
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  return typeof document === 'undefined' ? null : document;
}

/**
 * Monotonic host clock (`gameTouchClock`), never advancing backwards.
 * @param {any} c
 * @returns {number}
 */
export function monotonicNow(c) {
  const clock = laneApi(c, 'gameTouchClock');
  if (clock) {
    try {
      const value = Number(clock());
      if (Number.isFinite(value)) return value;
    } catch {
      /* expected: a detached clock seam may reject a probe */
    }
  }
  try {
    return rop1PerfNow(c);
  } catch {
    /* expected: the monotonic clock may be unavailable */
  }
  return rop1WallNow(c);
}

/**
 * Frame reservation clock. Approved ROP1-B66: the APK reads wall-clock ftime,
 * so a backward correction stalls callbacks; the port uses one monotonic
 * clock for every reservation. Strict-original keeps the wall clock.
 * @param {any} c
 * @returns {number}
 */
export function frameClock(c) {
  if (patchOn(c, 'ROP1-B66')) return Math.trunc(monotonicNow(c));
  return rop1WallNow(c);
}

/**
 * Entry clock for one frame (also reports the B66 site once per frame).
 * @param {any} c
 * @returns {number}
 */
export function frameEntryClock(c) {
  if (!patchOn(c, 'ROP1-B66')) return rop1WallNow(c);
  const now = Math.trunc(monotonicNow(c));
  firePatch(c, 'ROP1-B66', 'frame-loop:monotonic-clock', { now });
  return now;
}

/**
 * Playtime wall sample. Approved ROP1-B70/B83: monotonic wall-clock samples
 * whose negative elapsed spans are excluded; strict-original reads signed
 * wall-clock deltas.
 * @param {any} c
 * @returns {number}
 */
export function playtimeWallClock(c) {
  if (anyPatchOn(c, ['ROP1-B70', 'ROP1-B83'])) return Math.trunc(monotonicNow(c));
  return rop1WallNow(c);
}

/* ------------------------------------------------------------------ *
 * Pure tick helpers
 * ------------------------------------------------------------------ */

/**
 * Phase-preserving next tick anchor (native MyTimer_setTimerAfterPaint).
 * @param {number} lastTick
 * @param {number} now
 * @param {number} period
 * @returns {number}
 */
export function nextTickAnchor(lastTick, now, period) {
  if (!Number.isFinite(period) || period <= 0) throw new RangeError('app: tick period must be positive');
  if (!Number.isFinite(lastTick) || !Number.isFinite(now)) return now;
  return Math.max(lastTick + period, now + TIMER_WORK_FLOOR_MS - period);
}
