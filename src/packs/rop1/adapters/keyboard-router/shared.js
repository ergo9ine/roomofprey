// @ts-check
/**
 * Pack-1 (`검은방`) keyboard-router lane — lane registry, host-context accessors, key predicates and native key constants.
 *
 * Extracted from `../keyboard-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isInspectMode } from '../../../../ui/frame-shell.js';

/** Native EventMgr skip phone key (`#`, ASCII 35). */
export const SKIP_NATIVE_KEY = 35;
/** Native OK / numeric OK keys (MainActivity.dispatchKeyEvent 0x3d574). */
export const OK_NATIVE_KEY = -5;
export const OK_NUMERIC_NATIVE_KEY = 53;
/**
 * Native numeric direction keys under the approved PC numpad map.
 * @type {Record<string, number>}
 */
export const DIRECTION_NATIVE_KEYS = Object.freeze({ up: 50, down: 56, left: 52, right: 54 });
/** Cursor hold acceleration threshold (Cursor_MoveAndCheck 0x3162c). */
export const CURSOR_HOLD_MS = 500;
/** Cursor hold reset gap between separate holds. */
export const CURSOR_HOLD_GAP_MS = 400;
/** Idle room actions whose repeated DOWN is consumed by the ordinary owner. */
export const REPEAT_IDLE_ACTIONS = Object.freeze(['minimap', 'chars', 'keywords', 'quicksave', 'cancel']);

/**
 * @param {any} c
 * @returns {any}
 */
export function laneState(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function laneSession(c) {
  return laneState(c)?.session?.session ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
export function laneRequest(c) {
  const token = laneState(c)?.session?.request;
  return Number.isInteger(token) ? token : 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
export function laneScreen(c) {
  return String(laneState(c)?.screen?.screen ?? 'loading');
}

/**
 * Active Pack id in host order: the boot pack, the live session, then Pack 1.
 * @param {any} c
 * @returns {number}
 */
export function lanePackId(c) {
  const pack = c?.ports?.gamePack ?? c?.runtime?.gamePack ?? null;
  if (Number.isInteger(pack?.id)) return pack.id;
  const statePack = laneState(c)?.session?.gamePack;
  if (Number.isInteger(statePack?.id)) return statePack.id;
  const live = laneSession(c);
  if (Number.isInteger(live?.gamePack?.id)) return live.gamePack.id;
  return 1;
}

/**
 * Resolve a lane function by API name.
 * @param {any} c
 * @param {string} name
 * @returns {((...args: any[]) => any) | null}
 */
export function laneApi(c, name) {
  const budget = [c?.api?.[name], c?.ports?.[name], c?.runtime?.[name], c?.[name]];
  for (const entry of budget) {
    if (typeof entry === 'function') return entry;
  }
  return null;
}

/**
 * Call an optional sibling-lane function; missing lanes stay inert.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
export function callLane(c, name, ...args) {
  const fn = laneApi(c, name);
  if (!fn) return undefined;
  try {
    return fn(...args);
  } catch {
    /* expected: a detached lane seam may reject before its owner mounts */
    return undefined;
  }
}

/**
 * Resolve a shared owner handle without invoking callable frame-loop owners.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function ownerHandle(c, name) {
  const entry = c?.api?.[name] ?? c?.ports?.[name] ?? c?.runtime?.[name] ?? c?.[name] ?? null;
  return entry ?? null;
}

/**
 * Resolve an owner that may be exposed as a getter function on the API.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function ownerCallable(c, name) {
  const entry = ownerHandle(c, name);
  if (typeof entry !== 'function') return entry;
  try {
    return entry();
  } catch {
    /* expected: a detached owner accessor may reject before mount */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
export function nativeMenuOf(c) {
  return ownerCallable(c, 'nativeMenu');
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function nativeMenuOpen(c) {
  const menu = nativeMenuOf(c);
  if (menu && typeof menu.isOpen === 'function') return menu.isOpen() === true;
  return callLane(c, 'nativeMenuIsOpen') === true;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function minimapControllerOf(c) {
  const direct = c?.api?.minimapController ?? c?.ports?.minimapController ?? null;
  if (direct && typeof direct === 'object') return direct;
  if (typeof direct === 'function') {
    try {
      return direct();
    } catch {
      /* expected: a detached controller accessor may reject before mount */
      return null;
    }
  }
  return null;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function minimapIsOpen(c) {
  return minimapControllerOf(c)?.isOpen?.() === true;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function secondaryOf(c) {
  return laneState(c)?.secondary?.secondary ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function secondaryLayerOf(c) {
  const direct = laneState(c)?.secondary?.secondaryLayer ?? null;
  if (direct) return direct;
  const frameWrap = c?.dom?.frameWrap ?? null;
  if (frameWrap && typeof frameWrap.querySelector === 'function') {
    try {
      return frameWrap.querySelector('#secondary-menu-layer');
    } catch {
      /* expected: a detached frame wrapper may reject a query */
      return null;
    }
  }
  return null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function nativeMenuLayerOf(c) {
  return laneState(c)?.menu?.nativeMenuLayer ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function acquireLayerOf(c) {
  return laneState(c)?.acquire?.acquireLayer ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function titleMenuOf(c) {
  return laneState(c)?.title?.titleMenu ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function rankingOverlayOf(c) {
  return laneState(c)?.terminal?.rankingOverlay ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function exitOverlayOf(c) {
  return laneState(c)?.terminal?.exitOverlay ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function terminalCreditsOf(c) {
  return laneState(c)?.terminal?.terminalCredits ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function minigameOf(c) {
  return laneState(c)?.minigame?.mg ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function lastSnapOf(c) {
  return laneState(c)?.session?.lastSnap ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function choiceOwnerOf(c) {
  return laneState(c)?.choice?.choiceOwner ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function transferDraftOf(c) {
  return laneState(c)?.menu?.transferDraft ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function cursorHoldOf(c) {
  const input = laneState(c)?.input;
  if (!input) return { dir: null, startTime: 0, lastTime: 0 };
  if (!input.cursorHoldState) input.cursorHoldState = { dir: null, startTime: 0, lastTime: 0 };
  return input.cursorHoldState;
}

/**
 * Physical left/right Shift key code for a PC modifier event.
 * @param {any} event
 * @returns {string | null}
 */
export function pcShiftCodeOf(event) {
  const code = typeof event?.code === 'string' ? event.code : '';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return code;
  if (event?.key !== 'Shift') return null;
  return code !== '' ? code : 'Shift';
}

/**
 * Track a ShiftLeft/ShiftRight key-down/up while the live Pack 1 world owns
 * input, and refresh a still-held arrow key's short-step intent. The
 * browser's boolean KeyboardEvent.shiftKey on a modifier release is
 * authoritative (true while the other Shift key stays down, false once both
 * are up), so a missed or ignored prior release cannot leave stale state.
 * Non-Shift events return before querying any host owner or writing state.
 * @param {any} c
 * @param {any} event
 * @param {boolean} down
 * @returns {void}
 */
export function trackPcShiftModifier(c, event, down) {
  if (pcShiftCodeOf(event) === null) return;
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game') return;
  if (minigameOf(c) || nativeMenuOpen(c) || minimapIsOpen(c)
    || callLane(c, 'quickSaveOwnsInput') === true) return;
  const held = down || event.shiftKey === true;
  const live = laneSession(c);
  if (live?.gamePack?.id !== 1) return;
  live.nativeCursorInput?.setPcShiftFast?.(held);
}

/**
 * @param {any} c
 * @returns {any}
 */
export function domOf(c) {
  return c?.dom ?? laneState(c)?.dom ?? {};
}

/**
 * The document that owns the keyboard lane: `c.doc`, the runtime document,
 * the captured canvas' ownerDocument, then the browser global.
 * @param {any} c
 * @returns {any}
 */
export function documentOf(c) {
  const direct = c?.doc ?? c?.runtime?.document ?? null;
  if (direct && typeof direct.addEventListener === 'function') return direct;
  const dom = domOf(c);
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  try {
    return typeof globalThis.document !== 'undefined' ? globalThis.document : null;
  } catch {
    /* expected: headless harnesses have no global document */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
export function unlockAudioLane(c) {
  callLane(c, 'unlockAudio');
}

/**
 * @param {any} c
 * @returns {void}
 */
export function syncChromeLane(c) {
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resetPanelSig(c) {
  const chrome = laneState(c)?.chrome;
  if (chrome) chrome.lastPanelSig = null;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function requestMenuPaintLane(c) {
  callLane(c, 'requestMenuPaint', laneRequest(c));
}

/**
 * @param {any} c
 * @returns {void}
 */
export function requestTitlePaintLane(c) {
  callLane(c, 'requestTitlePaint', laneRequest(c));
}

/**
 * @param {any} c
 * @returns {string}
 */
export function searchOf(c) {
  const runtime = c?.runtime ?? null;
  if (typeof runtime?.search === 'string') return runtime.search;
  const loc = runtime?.location ?? null;
  if (loc && typeof loc.search === 'string') return loc.search;
  try {
    return typeof location !== 'undefined' ? String(location.search ?? '') : '';
  } catch {
    /* expected: a restricted harness denies the location global */
    return '';
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function inspectModeOf(c) {
  if (c?.inspect === true || c?.runtime?.inspect === true) return true;
  return isInspectMode(searchOf(c));
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function pack1InputLive(c) {
  return callLane(c, 'pack1InputLive') === true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} [options]
 * @returns {any}
 */
export function keyActionOf(c, event, options = undefined) {
  return callLane(c, 'keyActionFor', event, options);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function isEditableKeyTarget(c, event) {
  return callLane(c, 'isEditableKeyTarget', event?.target) === true;
}

/**
 * @param {string} action
 * @returns {boolean}
 */
export function isDirectionAction(action) {
  return action === 'left' || action === 'right' || action === 'up' || action === 'down';
}

/**
 * @param {any} event
 * @returns {boolean}
 */
export function isEnterOrSpaceEvent(event) {
  return event?.key === 'Enter' || event?.key === ' ';
}

/**
 * @param {any} event
 * @returns {boolean}
 */
export function isArrowDownEvent(event) {
  return event?.key === 'ArrowDown' || event?.code === 'ArrowDown';
}

/**
 * @param {any} event
 * @returns {string | null}
 */
export function waitDigitOf(event) {
  const match = /^(?:Digit|Numpad)([0-9])$/.exec(event?.code ?? '');
  if (match) return match[1];
  return /^[0-9]$/.test(event?.key ?? '') ? event.key : null;
}

/**
 * @param {any} event
 * @returns {boolean}
 */
export function isLiteralSevenOrNine(event) {
  return event?.key === '7' || event?.code === 'Digit7' || event?.code === 'Numpad7'
    || event?.key === '9' || event?.code === 'Digit9' || event?.code === 'Numpad9';
}
