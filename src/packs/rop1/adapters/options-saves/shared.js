// @ts-check
/**
 * Shared leaf: save constants and read-only host accessors.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  QUICKSAVE_DONE_TEXT_ID,
  QUICKSAVE_NOTICE_WIDTH,
  QUICKSAVE_SAVING_TEXT_ID,
} from '../../presentation/ui/native-quick-save.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1WallNow,
} from '../state.js';

/** Native option FPS periods (166/100/71/55/45 ms = 6/10/14/18/22 fps). */
export const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

/** Bounded save-frame commit wait (mirrors app.js). */
export const SAVE_COMMIT_TIMEOUT_MS = 2000;

/** Save-frame commit poll interval. */
export const SAVE_COMMIT_INTERVAL_MS = 25;

/** Native GameData_SaveGame packs playtime into 359999000 ms. */
export const PLAYTIME_SAVE_CAP_MS = 359999000;

/** Native QuickSave notice frame width (caller-proven, never guessed). */
export const QUICKSAVE_WIDTH = QUICKSAVE_NOTICE_WIDTH;

/** Pack-1 UI text ids used by the save notices. */
export const SAVE_TEXT_SAVING_ID = QUICKSAVE_SAVING_TEXT_ID;

export const SAVE_TEXT_DONE_ID = QUICKSAVE_DONE_TEXT_ID;

/**
 * @param {any} c
 * @returns {any}
 */
export function hostState(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
export function packIdOf(c) {
  const candidates = [
    hostState(c)?.session?.session?.gamePack?.id,
    hostState(c)?.session?.gamePackId,
    c?.ports?.gamePack?.id,
    c?.runtime?.gamePack?.id,
    c?.pack?.id,
  ];
  for (const id of candidates) {
    if (Number.isInteger(id)) return id;
  }
  return 1;
}

/**
 * Pack descriptor handed to a brand-new GameSession.
 * @param {any} c
 * @returns {any}
 */
export function packDescriptorOf(c) {
  const live = hostState(c)?.session?.session?.gamePack;
  return c?.pack ?? c?.runtime?.gamePack ?? live ?? undefined;
}

/**
 * Read a boot-owned singleton (nativeMenu, minimapController, audioOwner...).
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function hostOwner(c, name) {
  return c?.[name] ?? c?.runtime?.[name] ?? c?.ports?.[name] ?? null;
}

/**
 * Call another lane's public seam. Missing lanes are inert so standalone
 * harnesses can exercise one lane without a full host stack.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
export function callLane(c, name, ...args) {
  const fn = c?.api?.[name];
  return typeof fn === 'function' ? fn(...args) : undefined;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function nativeMenuOf(c) {
  return hostOwner(c, 'nativeMenu');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function minimapOf(c) {
  return hostOwner(c, 'minimapController');
}

/**
 * Close the minimap owner through its public controller (native forceClose).
 * @param {any} c
 * @returns {void}
 */
export function forceCloseMinimap(c) {
  const minimap = minimapOf(c);
  if (typeof minimap?.forceClose === 'function') {
    minimap.forceClose();
    return;
  }
  callLane(c, 'minimapForceClose');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function audioOwnerOf(c) {
  return hostOwner(c, 'audioOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function frameLoopOf(c) {
  return hostOwner(c, 'frameLoop');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function paintOwnerOf(c) {
  return hostOwner(c, 'paintOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function portraitsOf(c) {
  return hostOwner(c, 'portraits');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function placedSpritesOf(c) {
  return hostOwner(c, 'placedSprites');
}

/**
 * Storage seam (browser localStorage in production).
 * @param {any} c
 * @returns {any}
 */
export function storageOf(c) {
  return c?.storage ?? c?.ports?.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
}

/**
 * MonotonicPack-1 clock supplied by the host (native MC_knlCurrentTime).
 * @param {any} c
 * @returns {(() => number) | null}
 */
export function gameTouchClockOf(c) {
  const fn = c?.gameTouchClock ?? c?.runtime?.gameTouchClock ?? c?.api?.gameTouchClock;
  return typeof fn === 'function' ? fn : null;
}

/**
 * Monotonic sample, Date.now when the host has no clock.
 * @param {any} c
 * @returns {number}
 */
function monotonicNow(c) {
  const fn = gameTouchClockOf(c);
  return Math.trunc(fn ? fn() : rop1WallNow(c));
}

/**
 * Gas-clock sample gated by Approved ROP1-B122: patched samples the monotonic
 * clock; strict-original follows the APK's ftime/CLOCK_REALTIME (Date.now).
 * @param {any} c
 * @returns {number}
 */
export function timerClockNow(c) {
  if (packIdOf(c) === 1 && rop1PatchEnabled(c, 'ROP1-B122')) {
    rop1FirePatch(c, 'ROP1-B122', 'timer:monotonic-sample');
    return monotonicNow(c);
  }
  return rop1WallNow(c);
}

/**
 * Playtime wall-clock sample. Injected perf clocks win (deterministic DI);
 * otherwise the real `performance.now` is used exactly like the host, with
 * the monotonic `gameTouchClock` fallback when no perf clock exists.
 * @param {any} c
 * @returns {number}
 */
export function wallNow(c) {
  const injected = c?.runtime?.perfNow ?? c?.ports?.perfNow ?? c?.performance?.now;
  const hasGlobalPerf = typeof performance !== 'undefined' && performance && typeof performance.now === 'function';
  if (typeof injected === 'function' || hasGlobalPerf) return Math.trunc(rop1PerfNow(c));
  return monotonicNow(c);
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function domOf(c, name) {
  return c?.dom?.[name] ?? c?.state?.dom?.[name] ?? c?.runtime?.dom?.[name] ?? null;
}

/**
 * @param {any} el
 * @param {boolean} hidden
 * @returns {void}
 */
export function setHidden(el, hidden) {
  if (el && typeof el === 'object') el.hidden = hidden;
}

/**
 * Diagnostics seam (the app's console.error path is host-owned).
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
export function logHostError(c, error) {
  try {
    c?.ports?.diag?.logError?.(error);
  } catch {
    /* expected: diagnostics are best-effort and never block a save error path */
  }
}

/**
 * Notify through the chrome lane.
 * @param {any} c
 * @param {string} message
 * @param {any} [owner]
 * @returns {void}
 */
export function notifyVia(c, message, owner = null) {
  callLane(c, 'notify', message, owner);
}

/**
 * Show the in-frame failure surface through the chrome lane.
 * @param {any} c
 * @param {string} message
 * @param {any} [options]
 * @returns {void}
 */
export function showFrameErrorVia(c, message, options) {
  callLane(c, 'showFrameError', message, options);
}

/**
 * Hide the in-frame failure surface through the chrome lane.
 * @param {any} c
 * @returns {void}
 */
export function hideFrameErrorVia(c) {
  callLane(c, 'hideFrameError');
}

/**
 * Current RTGM text through the menu-text lane, with the app's fallback.
 * @param {any} c
 * @param {number} id
 * @param {string} fallback
 * @returns {string}
 */
export function menuTextVia(c, id, fallback) {
  const text = callLane(c, 'menuUiText', id, fallback);
  return typeof text === 'string' ? text : fallback;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function inspectOn(c) {
  return c?.inspect === true || c?.runtime?.inspect === true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function quickSaveOwnsInput(c) {
  return hostState(c)?.quicksave?.quickSaveState != null;
}

/**
 * @param {any} c
 * @returns {number | null}
 */
export function quickSavePhase(c) {
  const owner = hostState(c)?.quicksave?.quickSaveState;
  return owner ? owner.phase : null;
}

/**
 * @param {any} c
 * @returns {void}
 */
/**
 * Host session-lifetime AbortSignal (created by the session context), or
 * null on detached harnesses. Save-commit wait loops poll this signal so a
 * disposed session stops waiting promptly instead of at the deadline.
 * @param {any} c
 * @returns {any}
 */
export function sessionSignalOf(c) {
  return c?.sessionSignal ?? c?.runtime?.sessionSignal ?? null;
}

/** @param {any} c */
export function stampQuickSavePaint(c) {
  const paint = c.state.quicksave.quickSavePaint;
  try {
    const canvas = domOf(c, 'canvas');
    if (!canvas) return;
    canvas.setAttribute('data-quicksave-gen', String(paint.gen));
    canvas.setAttribute('data-quicksave-seq', String(paint.seq));
    canvas.setAttribute('data-quicksave-phase', String(paint.phase));
  } catch {
    /* expected: readback stamping is best-effort on detached canvases */
  }
}
