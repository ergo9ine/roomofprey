// @ts-check
/**
 * Pack-1 (`검은방`) host input-router lane (Wave 4 Option A, Stage 4B-2a).
 *
 * Extracted from `src/app.js` L19998-20941:
 * - phone BACK -> native CLR decision/route (`backGestureDecision`,
 *   `dispatchBackGestureClr`, `installBackGestureClr`),
 * - the wrapper margin clamp and its canonical `setMarginTapHandler` seam
 *   (`installMarginTouchClamp`) plus the shared canvas/margin routing
 *   (`routeCanvasPointer`),
 * - native single-dispatch parity for browser compatibility clicks
 *   (`shouldSwallowGhostClick`, `gameTouchClock`,
 *   `noteGameTouchForGhostClick`, `installGhostClickFilter`),
 * - the key mapping/context helpers (`isEditableKeyTarget`, `keyActionFor`,
 *   `keyContextAllows`, `minimapModalPreventDefault`,
 *   `itemNoticeKeyDecision`, `combineInstructionHashKeyRoute`).
 *
 * Behavioural patches gated here (each resolves through the shared
 * PatchPolicy and emits `patchFired` only while enabled):
 * - `ROP1-B20`  ? keep a pending event point at X=0.
 * - `ROP1-B92`  ? let the bottom-left softkey tap fall through to OK.
 * - `ROP1-B128` ? combine-instruction key acknowledgment classification.
 * - `ROP1-B136` ? strict minimap-cancel upper bounds.
 * - `ROP1-B145` ? strict bottom-band/softkey upper bounds.
 * - `ROP1-B259` ? grown phase-9 choice MENU softkey zone.
 *
 * State lives in `c.state.input` (`backGestureInstalled`,
 * `backGestureScreen`, `marginTouchClampInstalled`, `marginTapHandler`,
 * `ghostTouchRecord`, `ghostClickFilterInstalled`). DOM listeners installed
 * here are registered on `c.addCleanup`. Cross-lane seams are reached only
 * through `c.api` / `c.runtime` / `c.ports`; missing seams degrade to no-ops
 * so headless host harnesses can install the lane without booting the DOM.
 */

import {
  GHOST_CLICK_SLOP_PX,
  GHOST_CLICK_WINDOW_MS,
  MINIMAP_CANCEL_RECT,
  clampTouchToFrame,
  createRop1HostState,
  isInspectMode,
  isLeftSoftkeyPoint,
  isMinimapCancelPoint,
  isPrimaryPointerButton,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1PolicyOf,
  rop1RequestFrame,
  rop1WallNow,
} from './state.js';
import { getActivePatchPolicy } from '../domain/patches/policy.js';
import { getActiveGamePack } from '../../../game/active-pack.js';
import { isRoomIdle } from '../application/player-actions.js';
import { isChoiceSoftkeyPoint, isUnconfirmedChoiceSnapshot } from '../domain/native-choice-state.js';
import { isWorldPointInDisplayedMap } from '../application/vm.js';
import { hitTestHudBottom } from '../../../platform/classic/native-hud.js';
import { screenToWorld } from '../../../platform/classic/viewport.js';
import { isEditingTarget, isNativeActivatableTarget } from '../presentation/ui/native-title-menu.js';
import {
  isQuickSaveAckReady,
  quickSaveKeyDecision,
  quickSaveTouchDecision,
} from '../presentation/ui/native-quick-save.js';

export { GHOST_CLICK_SLOP_PX, GHOST_CLICK_WINDOW_MS };

/** Native phone CLR key identity (`dispatchKeyEvent` -16). */
const BACK_CLR_KEY = 'Escape';
/** Native left softkey zone (MainFrame_isPointInZone 0x4db3c is inclusive). */
const NATIVE_LEFT_SOFTKEY_ZONE = Object.freeze({ x0: 0, x1: 40, y0: 383, y1: 398 });
/** Native phase-9 right softkey zone (MainFrame_checkPointSoftKey2 0x4db78). */
const NATIVE_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
/** Native minimap cancel rectangle edges (inclusive per ROP1-B136 native note). */
const NATIVE_MINIMAP_X = MINIMAP_CANCEL_RECT[0];
const NATIVE_MINIMAP_Y = MINIMAP_CANCEL_RECT[1];
const NATIVE_MINIMAP_W = MINIMAP_CANCEL_RECT[2];
const NATIVE_MINIMAP_H = MINIMAP_CANCEL_RECT[3];

/** Elements that keep their own gestures inside the page margin. */
const MARGIN_SKIP_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT', 'CANVAS']);
/** Container tags that may route a margin tap to the game surface. */
const MARGIN_CONTAINER_TAGS = new Set(['BODY', 'MAIN', 'DIV', 'HTML']);
/** DOM-control exclusion list shared by the canvas/margin clamp (FACT 3). */
const MARGIN_CONTROL_SELECTOR = 'button, a, input, textarea, select, canvas, #frame-error,'
  + ' #panels, #panel-minigame, [data-choice], [data-acquire-pending],'
  + ' [role="alert"], [role="dialog"]';
/** Waits whose event-zone point never becomes the native queued point. */
const EVENT_ZONE_BLOCKED_WAITS = Object.freeze([
  'loader', 'minigame', 'gameover', 'credits', 'blocked',
]);
/** Keys the minimap modal consumes (never scrolls the page). */
const MINIMAP_CONSUMED_ACTIONS = Object.freeze([
  'minimap', 'cancel', 'confirm', 'left', 'right', 'up', 'down',
]);
/** Physical letter aliases (host additions, NOT native evidence). */
const LETTER_ACTIONS = new Map([
  ['M', 'sound'],
  ['F', 'fullscreen'],
  ['I', 'inventory'],
  ['T', 'transfer'],
  ['C', 'chars'],
]);
/** Korean IME fallbacks for the same physical letter aliases. */
const IME_ACTIONS = new Map([
  ['ㅡ', 'sound'],
  ['ㄹ', 'fullscreen'],
  ['ㅑ', 'inventory'],
  ['ㅅ', 'transfer'],
  ['ㅊ', 'chars'],
]);
/** Telemetry banks mirrored from the shared PatchPolicy contract. */
const PATCH_STATE_CHANNELS = Object.freeze(['state']);
const PATCH_STATE_PATHS = Object.freeze(['state']);
const PATCH_VISUAL_CHANNELS = Object.freeze(['visual']);
const PATCH_VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);

/* ------------------------------------------------------------------ *
 * Host context resolvers
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
function stateOf(c) {
  return c?.state ?? null;
}

/** @param {any} c @returns {string} */
function screenOf(c) {
  return stateOf(c)?.screen?.screen ?? 'loading';
}

/** @param {any} c @returns {any} */
function sessionOf(c) {
  return stateOf(c)?.session?.session ?? null;
}

/** @param {any} c @returns {any} */
function lastSnapOf(c) {
  return stateOf(c)?.session?.lastSnap ?? null;
}

/** @param {any} c @returns {number} */
function requestOf(c) {
  return stateOf(c)?.session?.request ?? 0;
}

/** @param {any} c @returns {boolean} */
function pausedOf(c) {
  return Boolean(stateOf(c)?.session?.paused);
}

/** @param {any} c @returns {boolean} */
function haltedOf(c) {
  return Boolean(stateOf(c)?.session?.halt);
}

/** @param {any} c @returns {any} */
function mgOf(c) {
  return stateOf(c)?.minigame?.mg ?? null;
}

/** @param {any} c @returns {any} */
function secondaryOf(c) {
  return stateOf(c)?.secondary?.secondary ?? null;
}

/** @param {any} c @returns {any} */
function choiceOwnerOf(c) {
  return stateOf(c)?.choice?.choiceOwner ?? null;
}

/** @param {any} c @returns {any} */
function transferDraftOf(c) {
  return stateOf(c)?.menu?.transferDraft ?? null;
}

/** @param {any} c @returns {any} */
function inputStateOf(c) {
  return stateOf(c)?.input ?? null;
}

/**
 * Active pack id in host order: explicit session mirror, boot pack, live
 * session pack, then the registry default (Pack 1 in detached harnesses).
 * @param {any} c
 * @returns {number}
 */
function packIdOf(c) {
  const direct = stateOf(c)?.session?.gamePackId;
  if (Number.isInteger(direct)) return direct;
  const boot = c?.ports?.gamePack ?? c?.runtime?.gamePack;
  if (boot && Number.isInteger(boot.id)) return boot.id;
  const live = sessionOf(c)?.gamePack;
  if (live && Number.isInteger(live.id)) return live.id;
  return activePackId();
}

/** Process-wide pack id for standalone helper exports. @returns {number} */
function activePackId() {
  try {
    const pack = getActiveGamePack();
    return Number.isInteger(pack?.id) ? pack.id : 1;
  } catch {
    /* expected: registry unavailable in a detached harness */
    return 1;
  }
}

/**
 * Resolve a shared owner handle from the lane API, ports, runtime or the
 * context object itself. Function handles are invoked once.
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
 * Resolve a cross-lane function seam without invoking it.
 * @param {any} c
 * @param {string} name
 * @returns {((...args: any[]) => any) | null}
 */
function laneFn(c, name) {
  const fromApi = c?.api?.[name];
  if (typeof fromApi === 'function') return fromApi;
  const direct = c?.[name] ?? c?.runtime?.[name] ?? c?.ports?.[name];
  return typeof direct === 'function' ? direct : null;
}

/**
 * Call a cross-lane seam when present; null when the lane is not installed.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
function callApi(c, name, ...args) {
  const fn = laneFn(c, name);
  return fn ? fn(...args) : null;
}

/** @param {any} c @param {() => void} fn @returns {any} */
function addCleanupFn(c, fn) {
  return typeof c?.addCleanup === 'function' ? c.addCleanup(fn) : null;
}

/**
 * Resolve the host document from boot handles, then the global.
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  const dom = c?.dom ?? stateOf(c)?.dom ?? null;
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  try {
    return typeof document !== 'undefined' ? document : null;
  } catch {
    /* expected: no dispatching DOM in a headless harness */
    return null;
  }
}

/**
 * Resolve the host window from the document view, then the global.
 * @param {any} c
 * @returns {any}
 */
function winOf(c) {
  const view = docOf(c)?.defaultView ?? null;
  if (view && typeof view.addEventListener === 'function') return view;
  try {
    return typeof window !== 'undefined' ? window : null;
  } catch {
    /* expected: no dispatching window in a headless harness */
    return null;
  }
}

/**
 * Prefer a boot-captured DOM handle, then a document lookup by id.
 * @param {any} c
 * @param {string} key
 * @param {string} id
 * @returns {any}
 */
function domElementOf(c, key, id) {
  const known = c?.dom?.[key] ?? stateOf(c)?.dom?.[key];
  if (known) return known;
  const doc = docOf(c);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  return doc.getElementById(id);
}

/**
 * Best-effort session snapshot (halted sessions may throw).
 * @param {any} session
 * @returns {any}
 */
function snapshotOf(session) {
  if (!session || typeof session.snapshot !== 'function') return null;
  try {
    return session.snapshot();
  } catch {
    /* expected: a halted session may reject snapshots */
    return null;
  }
}

/** @param {any} event @returns {void} */
function preventDefaultEvent(event) {
  try {
    if (typeof event?.preventDefault === 'function') event.preventDefault();
  } catch {
    /* expected: a non-cancelable synthetic event */
  }
}

/** True when the `inspect` query flag is set (rebuild the inspector). */
function inspectModeOn() {
  try {
    return isInspectMode(typeof location !== 'undefined' ? location.search : '');
  } catch {
    /* expected: no location in a headless harness */
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * PatchPolicy seams (host context, bare policy, or active policy)
 * ------------------------------------------------------------------ */

/**
 * Policy for a lane context, a bare PatchPolicy, or the process-wide active
 * policy. Null only when every source is detached.
 * @param {any} host
 * @returns {any}
 */
function policyOf(host) {
  if (host && typeof host.isEnabled === 'function') return host;
  try {
    const viaHost = rop1PolicyOf(host);
    if (viaHost) return viaHost;
  } catch {
    /* expected: a detached host may not expose an active policy */
  }
  try {
    return getActivePatchPolicy();
  } catch {
    /* expected: no active PatchPolicy store */
    return null;
  }
}

/**
 * True when canonical `id` is enabled for the context/policy. The default
 * runtime policy is `'patched'`, so a missing policy keeps app.js behavior.
 * @param {any} host
 * @param {string} id
 * @returns {boolean}
 */
function patchEnabledFor(host, id) {
  if (host && host.state) return rop1PatchEnabled(host, id);
  const policy = policyOf(host);
  if (!policy) return true;
  try {
    return policy.isEnabled?.(id) === true;
  } catch {
    /* expected: a detached policy may reject an unapproved id */
    return false;
  }
}

/**
 * Emit structured telemetry for an enabled canonical patch; never under
 * `strict-original` and never for an unknown id.
 * @param {any} host
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
function firePatchFor(host, id, site, detail = null, visual = false) {
  if (!patchEnabledFor(host, id)) return false;
  if (host && host.state) return rop1FirePatch(host, id, site, detail, visual);
  const policy = policyOf(host);
  if (!policy || typeof policy.patchFired !== 'function') return false;
  try {
    policy.patchFired({
      id,
      site,
      detail,
      channels: visual ? PATCH_VISUAL_CHANNELS : PATCH_STATE_CHANNELS,
      paths: visual ? PATCH_VISUAL_PATHS : PATCH_STATE_PATHS,
    });
    return true;
  } catch {
    /* expected: a telemetry sink may reject a detached event */
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * Pure input decisions (exported app.js parity)
 * ------------------------------------------------------------------ */

/**
 * Phone BACK gesture/button decision as native CLR (-16) semantics.
 * @param {any} [options]
 * @returns {string}
 */
export function backGestureDecision(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  if (opts.screen !== 'game' || opts.halted || opts.pausedHost || opts.minigameOpen) return 'ignore';
  if (opts.quickSaveOpen) return 'quicksave';
  if (opts.minimapOpen) return 'minimap-close';
  if (opts.secondaryOpen) return 'secondary-cancel';
  if (opts.menuOpen) return 'menu-cancel';
  if (opts.skipping === true) return 'ignore';
  if (opts.wait === 'dialogue' || opts.wait === 'delay' || opts.wait === 'popup') return 'ignore';
  if (opts.choicePending) return 'choice-menu';
  if (opts.idle) return 'room-menu';
  return 'ignore';
}

/**
 * Pure predicate: is this click the recorded touch gesture's compatibility
 * click? `record` is { x, y, t } (recorded client point + monotonic time),
 * `point` the click's client point, `now` the monotonic clock.
 * @param {any} record
 * @param {any} point
 * @param {number} now
 * @returns {boolean}
 */
export function shouldSwallowGhostClick(record, point, now) {
  if (!record || !point) return false;
  if (!Number.isFinite(record.x) || !Number.isFinite(record.y) || !Number.isFinite(record.t)) return false;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(now)) return false;
  const dt = now - record.t;
  if (!(dt >= 0) || dt > GHOST_CLICK_WINDOW_MS) return false;
  return Math.abs(point.x - record.x) <= GHOST_CLICK_SLOP_PX
    && Math.abs(point.y - record.y) <= GHOST_CLICK_SLOP_PX;
}

/**
 * @param {any} [source]
 * @returns {number} Monotonic gesture clock (injected perf clock, Date.now fallback).
 */
export function gameTouchClock(source = null) {
  try {
    return rop1PerfNow(source);
  } catch {
    /* expected: a detached clock seam may reject a probe */
    return rop1WallNow(source);
  }
}

/**
 * Editable targets never take gameplay keys (typing stays typing).
 * @param {any} target
 * @returns {boolean}
 */
export function isEditableKeyTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable === true) return true;
  return false;
}

/** @param {string} action @param {boolean} [allowRepeat] @returns {any} */
function actionResult(action, allowRepeat = false) {
  return { action, allowRepeat };
}

/** @param {any} event @returns {boolean} */
function isEnterOrSpace(event) {
  const key = event.key ?? '';
  const code = event.code ?? '';
  return key === 'Enter' || key === ' ' || code === 'Enter' || code === 'Space';
}

/** @param {string} action @returns {boolean} */
function isDirectionAction(action) {
  return action === 'left' || action === 'right' || action === 'up' || action === 'down';
}

/**
 * Native numeric keypad (GMenuFrame 0x3b26c + EventMgr_KeyPressed 0x37a04):
 * host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
 * 2/4/6/8 move (2 down, 8 up, 4 left, 6 right, held repeat), 5 confirm, 7 character file, 9 keyword file,
 * 0 quick save, 1 cursor/actor reset, 3 item-cursor cycle. Both Digit and
 * Numpad codes map; event.key digits are the fallback. Reference keys 7/9
 * stay available while a choice pends (see keyContextAllows).
 *
 * Browser aliases (explicit host additions, NOT native evidence): arrows
 * move, Enter/Space confirm, I inventory, T transfer, C characters,
 * M sound, F fullscreen. Physical event.code is checked first so Korean
 * IME (event.key=ㅡ/ㄹ/ㅑ/ㅅ/ㅊ) still triggers letter aliases.
 * `*` minimap keeps its host capability; `#` is the native EventMgr
 * skip key (EventMgr_KeyPressed 0x379ac..0x379c4 sets _bSkipEvent unless
 * a popup shows): it maps here by event.key only and must never fall
 * through to Digit3 item-cycle. Pack 1 also accepts the NumpadSubtract
 * physical code as the same '#' phone key (one KEYCODE_POUND -> 35).
 * Returns { action, allowRepeat } or null when the key must be ignored.
 * `release: true` is the physical UP route (see keyup below): the native
 * bridge maps UP with toWipiKey only and never applies the DOWN guards.
 * @param {any} event
 * @param {any} [options]
 * @returns {any}
 */
export function keyActionFor(event, options = {}) {
  return keyActionForHost(null, event, options);
}

/**
 * Lane-bound key mapping (reads the active pack for the #/* and Numpad
 * aliases); the exported form passes a null host.
 * @param {any} c
 * @param {any} event
 * @param {any} [options]
 * @returns {any}
 */
function keyActionForHost(c, event, options = {}) {
  if (!event) return null;
  const opts = options ?? {};
  const release = opts.release === true;
  if (!release && !keyDownAdmitted(c, event, opts.nativeMenuConfirm === true)) return null;
  return keyActionForKey(c, event);
}

/**
 * DOWN-phase native guards: modifier/IME/editing/focused-button activation.
 * @param {any} c
 * @param {any} event
 * @param {boolean} nativeMenuConfirm
 * @returns {boolean}
 */
function keyDownAdmitted(c, event, nativeMenuConfirm) {
  // S05-02: MainActivity.dispatchKeyEvent (DEX 0x3d574) never reads the
  // meta state and toWipiKey (0x3d634) maps KEYCODE_POUND 18 -> 35, so an
  // AltGr/Option '#'/'*' produced through AltGr (Ctrl+Alt) or Option (Alt) is
  // the phone #/* key. Pack 1 accepts that chord (Alt set, Meta clear).
  if (altChordHashStar(c, event)) return true;
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return false;
  if (isEditableKeyTarget(event.target)) return false;
  return !enterSpaceActivatesFocusedControl(event, nativeMenuConfirm);
}

/** @param {any} c @param {any} event @returns {boolean} */
function altChordHashStar(c, event) {
  return packIdOf(c) === 1 && (event.key === '#' || event.key === '*')
    && event.altKey === true && event.metaKey !== true && event.isComposing !== true;
}

/**
 * Enter/Space on a focused button/link keeps native activation.
 * @param {any} event
 * @param {boolean} nativeMenuConfirm
 * @returns {boolean}
 */
function enterSpaceActivatesFocusedControl(event, nativeMenuConfirm) {
  if (nativeMenuConfirm) return false;
  if (!isEnterOrSpace(event)) return false;
  const active = event.activeElement ?? (typeof document !== 'undefined' ? document.activeElement : null);
  const activeTag = String(active?.tagName ?? '').toUpperCase();
  return activeTag === 'BUTTON' || activeTag === 'A' || active?.role === 'button';
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function keyActionForKey(c, event) {
  const key = event.key ?? '';
  const code = event.code ?? '';
  if (isEnterOrSpace(event)) return actionResult('confirm');
  // Literal '*' (native minimap toggle) wins over Digit8 mapping: Shift+8
  // reports key '*' on code Digit8. Literal '#' (Shift+3) is the native
  // EventMgr skip key (0x379ac..0x379c4): it maps by event.key only and
  // must never fall through to Digit3 item-cycle.
  if (key === '*' || code === 'NumpadMultiply') return actionResult('minimap');
  if (key === '#' || (packIdOf(c) === 1 && code === 'NumpadSubtract')) return actionResult('skip');
  const digit = digitKeyOf(key, code);
  if (digit !== null) return digitAction(digit);
  const letter = actionForLetterKey(code, key);
  return letter !== null ? letter : actionForNavigationKey(key, code);
}

/** @param {string} key @param {string} code @returns {string | null} */
function digitKeyOf(key, code) {
  const match = /^Digit([0-9])$/.exec(code) ?? /^Numpad([0-9])$/.exec(code);
  if (match) return match[1];
  return /^[0-9]$/.test(key) ? key : null;
}

/** @param {string} digit @returns {any} */
function digitAction(digit) {
  switch (digit) {
    // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
    case '2': return actionResult('down', true);
    case '4': return actionResult('left', true);
    case '6': return actionResult('right', true);
    case '8': return actionResult('up', true);
    case '5': return actionResult('confirm');
    case '7': return actionResult('chars');
    case '9': return actionResult('keywords');
    case '0': return actionResult('quicksave');
    case '1': return actionResult('cursor-reset');
    case '3': return actionResult('cycle-item');
    default: return null;
  }
}

/** @param {string} code @param {string} key @returns {any} */
function actionForLetterKey(code, key) {
  const codeLetter = /^Key([A-Z])$/.exec(code ?? '');
  if (codeLetter) {
    const byCode = LETTER_ACTIONS.get(codeLetter[1]);
    if (byCode) return actionResult(byCode);
  }
  const byKey = LETTER_ACTIONS.get(typeof key === 'string' ? key.toUpperCase() : '');
  if (byKey) return actionResult(byKey);
  const byIme = IME_ACTIONS.get(key);
  return byIme ? actionResult(byIme) : null;
}

/** @param {string} key @param {string} code @returns {any} */
function actionForNavigationKey(key, code) {
  if (key === 'Escape' || code === 'Escape') return actionResult('cancel');
  if (key === 'ArrowLeft' || code === 'ArrowLeft') return actionResult('left', true);
  if (key === 'ArrowRight' || code === 'ArrowRight') return actionResult('right', true);
  if (key === 'ArrowUp' || code === 'ArrowUp') return actionResult('up', true);
  if (key === 'ArrowDown' || code === 'ArrowDown') return actionResult('down', true);
  return null;
}

/**
 * Context gate for a mapped key action. The 전달 chooser is modal: only
 * cancel escapes it, so arrows/confirm/menu keys never operate gameplay
 * beneath it. Reference keys 7/9 (chars/keywords) stay usable while a
 * blocking choice pends (native RDI6 row49) without answering it; cancel
 * is always allowed through (it no-ops unless a draft/arming exists, or
 * the Pack-1 room opens the notebook).
 * @param {string} action
 * @param {any} [options]
 * @returns {boolean}
 */
export function keyContextAllows(action, { transferOpen = false, selecting = false, minimapOpen = false } = {}) {
  if (minimapOpen) {
    // Modal owns input: toggle/close plus chrome keys only; every
    // underlying pointer/keyboard target stays blocked.
    return action === 'minimap' || action === 'cancel' || action === 'sound' || action === 'fullscreen';
  }
  if (transferOpen) return action === 'cancel';
  if (selecting) return action === 'chars' || action === 'keywords' || action === 'cancel';
  return true;
}

/**
 * While the minimap modal owns input, consume the browser defaults of the
 * modal-owned keys so blocked arrows/Space never scroll the page. Close keys
 * (Escape, `*`) and blocked keys (arrows, confirm) are consumed; chrome keys
 * (sound/fullscreen) keep their defaults. Editable/modifier guards already
 * live in `keyActionFor` (null mapping never reaches here). Pure.
 * @param {string} action
 * @returns {boolean}
 */
export function minimapModalPreventDefault(action) {
  return MINIMAP_CONSUMED_ACTIONS.includes(action);
}

/**
 * Native item-menu notice key decision (pure).
 *
 * Original basis `.analysis/opencode/native-common-notice-contract.md`:
 * - Item general notice: common primitive `keyPressPopupMsg`
 *   0x51734..51778 consumes every delivered key but only native OK
 *   (-5/ASCII 5) closes; `ItemMenu_KeyPressed` 0x4b228..4b2a8 calls it
 *   first. Keyboard cancel is therefore consumed, never acknowledgment.
 * - Armed combine instruction (item state2 wrapper 0x4b228..4b2a8):
 *   after common handling the wrapper forces OK a second time, then
 *   continues to `keyPressed_SelectMerger` with the SAME original key.
 *   Every other delivered native key (numeric 7/9/0/1/3, I/T/C tab keys,
 *   minimap, arrows) therefore closes the instruction; the merge selector
 *   then ignores non-navigation keys (no-op) without leaking to
 *   character/keyword/save/gameplay owners.
 *
 * Guard discipline: `keyActionFor` null (editable/modifier/IME/chrome,
 * focused-button native Enter/Space activation) never reaches here, so
 * this helper only classifies delivered mapped actions. Returns:
 * - null: no pending notice-kind decision (normal menu handling).
 * - 'consume': consume without acknowledgment (save-saving every key;
 *   general cancel/other keys).
 * - 'ack-once': acknowledge exactly once via `nativeMenu.confirm()`
 *   (general confirm; completed save any key; combine other native keys).
 * - 'ack-confirm' / 'ack-cancel' / 'ack-move': combine same-input
 *   confirm/cancel/arrow continuations after the single acknowledgment.
 * @param {string | null} noticeKind
 * @param {string} mappedAction
 * @param {any} [host] lane context or PatchPolicy for B128 gating
 * @returns {string | null}
 */
export function itemNoticeKeyDecision(noticeKind, mappedAction, host = null) {
  if (noticeKind === 'save-saving') return 'consume';
  if (noticeKind === 'save-done') return 'ack-once';
  if (noticeKind === 'general') return mappedAction === 'confirm' ? 'ack-once' : 'consume';
  if (noticeKind !== 'combine-instruction') return null;
  return combineInstructionDecision(host, mappedAction);
}

/**
 * Combine-instruction key continuation classification.
 * @param {any} host
 * @param {string} action
 * @returns {string}
 */
function combineInstructionDecision(host, action) {
  // S11-V01: CLR (cancel) falls through to keyPressed_SelectMerger 0x4b5d8 0x4b5f8 (setPopupMsg 0,15 + closeItemPopupList); other keys keep B128 ack-once.
  if (action === 'cancel') {
    const pack1 = host ? packIdOf(host) === 1 : activePackId() === 1;
    firePatchFor(host, 'ROP1-B128', 'itemNoticeKeyDecision.cancel', { action, pack1 });
    return pack1 ? 'ack-cancel' : 'ack-once';
  }
  // Approved ROP1-B128 (S11-01, round 14): dismissing the combine instruction only closes it (ack-once); direction keys keep native cursor move.
  if (isDirectionAction(action)) {
    firePatchFor(host, 'ROP1-B128', 'itemNoticeKeyDecision.ackMove', { action });
    return 'ack-move';
  }
  firePatchFor(host, 'ROP1-B128', 'itemNoticeKeyDecision.ackOnce', { action });
  return 'ack-once';
}

/**
 * Guarded raw `#` (ASCII35) route for the armed combine instruction.
 *
 * `keyActionFor` deliberately leaves `#` unmapped (no verified collision
 * overlay may claim it, and it must never fall through to Digit3
 * item-cycle), so the document adapter calls this BEFORE the mapping
 * null-return while the genuine open item combine-instruction owns input.
 * Original basis: the state2 wrapper 0x4b228..4b2a8 closes the instruction
 * for every delivered native keypad key before continuing to
 * `keyPressed_SelectMerger` with the same key; ASCII35 is such a native
 * key, and the merge selector then ignores it (no-op). Pure decision;
 * the adapter performs the single `nativeMenu.confirm()`.
 *
 * Narrow: `'ack'` only for `event.key === '#'` (pack 1 also accepts the
 * NumpadSubtract physical code as that phone key), only while
 * `noticeKind === 'combine-instruction'`, never while the acquisition
 * queue (OK-only) or the minimap modal owns input. Guards mirror the
 * title deletion-notice body route: defaultPrevented/modifier/composing/
 * editable events stay untouched, repeats follow the owner policy, and
 * focused Enter/Space keeps single native activation. Any other view
 * (general/save/none) returns null so normal mappings stay untouched.
 * S22-K01 rule (1): the literal '#' character is the phone # key on
 * key-down (Shift+3); the plain Digit3 keeps its digit identity.
 * @param {any} event
 * @param {any} [options]
 * @returns {string | null}
 */
export function combineInstructionHashKeyRoute(event, options = {}) {
  return combineInstructionHashKeyRouteHost(null, event, options);
}

/**
 * Lane-bound raw-# route (pack identity comes from the host).
 * @param {any} c
 * @param {any} event
 * @param {any} [options]
 * @returns {string | null}
 */
function combineInstructionHashKeyRouteHost(c, event, options = {}) {
  const opts = options ?? {};
  if (opts.noticeKind !== 'combine-instruction') return null;
  if (opts.acquireQueued === true) return null;
  if (opts.minimapOpen === true) return null;
  if (!event || typeof event !== 'object') return null;
  if (!isHashPhoneKey(c, event)) return null;
  if (event.defaultPrevented) return null;
  // S05-02: dispatchKeyEvent (0x3d574) never reads meta state, so an
  // AltGr/Option '#' is the phone # key; Ctrl-only or Meta chords stay
  // host-owned.
  if (!hashModifierAllowed(c, event)) return null;
  if (event.isComposing) return null;
  if (isEnterOrSpace(event) && isNativeActivatableTarget(event.target)) return null;
  if (isEditingTarget(event.target)) return null;
  if (event.repeat && opts.allowRepeat !== true) return null;
  return 'ack';
}

/** @param {any} c @param {any} event @returns {boolean} */
function isHashPhoneKey(c, event) {
  if (event.key === '#') return true;
  return packIdOf(c) === 1 && event.code === 'NumpadSubtract';
}

/** @param {any} c @param {any} event @returns {boolean} */
function hashModifierAllowed(c, event) {
  const altChordHash = packIdOf(c) === 1 && event.key === '#'
    && event.altKey === true && event.metaKey !== true;
  if (altChordHash) return true;
  return !(event.ctrlKey === true || event.altKey === true || event.metaKey === true);
}

/* ------------------------------------------------------------------ *
 * BACK gesture -> native CLR sentinel
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
function pack1InputLiveFor(c) {
  const provided = laneFn(c, 'pack1InputLive');
  if (provided) return Boolean(provided());
  const frame = ownerOf(c, 'pack1FrameDelivery');
  const live = !pausedOf(c) && !haltedOf(c) && screenOf(c) !== 'loading';
  if (frame?.delivering === 'touch') return live && frame.guestPaused !== true;
  return live;
}

/** @param {any} c @returns {void} */
function setBackGestureScreen(c) {
  const input = inputStateOf(c);
  if (input) input.backGestureScreen = screenOf(c);
}

/**
 * Phone BACK gesture/button as native CLR (-16): push a history sentinel
 * on entering game/title-menu screens; on popstate re-push it (BACK never
 * navigates away) and dispatch CLR semantics. Never used for exit.
 * @param {any} c
 * @returns {void}
 */
function installBackGestureClr(c) {
  const input = inputStateOf(c);
  if (input?.backGestureInstalled === true) return;
  if (input) input.backGestureInstalled = true;
  const win = winOf(c);
  if (!win || !win.history || typeof win.history.pushState !== 'function') return;
  const pushSentinel = () => {
    try {
      win.history.pushState({ roomBackClr: true }, '');
    } catch {
      /* expected: history unavailable: BACK stays a browser nav */
    }
  };
  pushSentinel();
  setBackGestureScreen(c);
  const onPop = () => {
    pushSentinel();
    setBackGestureScreen(c);
    dispatchBackGestureClr(c);
  };
  try {
    win.addEventListener('popstate', onPop);
  } catch {
    /* expected: listeners unavailable: BACK stays a browser nav */
    return;
  }
  addCleanupFn(c, () => {
    try {
      win.removeEventListener('popstate', onPop);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/** @param {any} c @param {string} type @returns {any} */
function createEscapeKey(c, type) {
  const win = winOf(c);
  if (!win || typeof win.KeyboardEvent !== 'function') return null;
  try {
    return new win.KeyboardEvent(type, {
      key: BACK_CLR_KEY, code: BACK_CLR_KEY, bubbles: true, cancelable: true,
    });
  } catch {
    /* expected: KeyboardEvent constructor unavailable */
    return null;
  }
}

/** @param {any} c @param {() => void} fn @returns {void} */
function requestHostFrame(c, fn) {
  // The injected seams win so a headless harness with no rAF global schedules
  // frames deterministically; production (no injection) keeps the original
  // global-first order and window fallback.
  const injected = c?.runtime?.requestAnimationFrame ?? c?.ports?.requestAnimationFrame
    ?? c?.requestAnimationFrame;
  try {
    if (typeof injected === 'function') {
      rop1RequestFrame(c, fn);
      return;
    }
    if (typeof requestAnimationFrame === 'function') {
      rop1RequestFrame(null, fn);
      return;
    }
  } catch {
    /* expected: no animation frame scheduler */
  }
  const win = winOf(c);
  if (win && typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(fn);
}

/**
 * Pack-1 CLR delivery: keydown, hold while input live, then keyup.
 * @param {any} c
 * @returns {any}
 */
function dispatchPack1BackClr(c) {
  const doc = docOf(c);
  if (!doc || typeof doc.dispatchEvent !== 'function') return;
  const pressedFrame = stateOf(c)?.screen?.gameFrame;
  const press = createEscapeKey(c, 'keydown');
  if (!press) return;
  // MainActivity.dispatchKeyEvent (dex:0x3d5cc..0x3d5e2) delivers
  // both -16 DOWN and UP to the current owner through the key queue.
  doc.dispatchEvent(press);
  const release = () => {
    // MiniGame_KeyReleased 0x53f54..0x53f60 clears ANY held key.
    // Let the owner consume a fresh CLR in KeyProc before its UP.
    if (stateOf(c)?.screen?.gameFrame === pressedFrame && pack1InputLiveFor(c)) {
      requestHostFrame(c, release);
      return;
    }
    const up = createEscapeKey(c, 'keyup');
    if (up) doc.dispatchEvent(up);
  };
  requestHostFrame(c, release);
}

/** @param {any} c @returns {any} */
function backGestureContext(c) {
  const session = sessionOf(c);
  let live = null;
  try {
    live = session && !haltedOf(c) ? session.snapshot() : null;
  } catch {
    /* expected: a halted session may reject snapshots */
    live = null;
  }
  return {
    screen: screenOf(c),
    halted: haltedOf(c),
    pausedHost: pausedOf(c),
    minigameOpen: mgOf(c) !== null,
    quickSaveOpen: callApi(c, 'quickSaveOwnsInput') === true,
    minimapOpen: ownerOf(c, 'minimapController')?.isOpen?.() === true,
    menuOpen: ownerOf(c, 'nativeMenu')?.isOpen?.() === true,
    secondaryOpen: secondaryOf(c) !== null,
    wait: live?.wait ?? null,
    skipping: live?.skipping === true,
    choicePending: Boolean(live && isUnconfirmedChoiceSnapshot(live)),
    idle: Boolean(live && isRoomIdle(live)),
  };
}

/** @param {any} c @param {string} verdict @returns {void} */
function dispatchBackGestureVerdict(c, verdict) {
  switch (verdict) {
    case 'quicksave': {
      // QuikSave_KeyPressed: consume while saving, acknowledge once when done.
      if (quickSaveKeyDecision(callApi(c, 'quickSavePhase'), 'cancel') === 'ack-once') {
        callApi(c, 'ackQuickSave');
      }
      return;
    }
    case 'minimap-close':
      ownerOf(c, 'minimapController')?.toggle?.();
      return;
    case 'secondary-cancel':
      callApi(c, 'secondaryKey', 'cancel');
      return;
    case 'menu-cancel':
      callApi(c, 'handleMenuEffect', ownerOf(c, 'nativeMenu')?.cancel?.());
      return;
    case 'choice-menu':
      callApi(c, 'openNativeMenu', 1, { choiceRef: true });
      return;
    case 'room-menu':
      callApi(c, 'openNativeMenu', 0);
      return;
    default:
      return;
  }
}

/**
 * Dispatch phone BACK as native CLR through the existing owners.
 * @param {any} c
 * @returns {any}
 */
function dispatchBackGestureClr(c) {
  if (callApi(c, 'nativeTitleReturnOwnsInput')) return;
  if (packIdOf(c) === 1) {
    dispatchPack1BackClr(c);
    return;
  }
  const verdict = backGestureDecision(backGestureContext(c));
  if (verdict === 'ignore') return;
  callApi(c, 'unlockAudio');
  // Quicksave/minimap owners keep their own -16 rule: quicksave routes
  // like Escape (consume while saving, ack once when done), minimap
  // closes (MiniMap cancel semantics).
  dispatchBackGestureVerdict(c, verdict);
}

/* ------------------------------------------------------------------ *
 * Wrapper margin clamp
 * ------------------------------------------------------------------ */

/** Install (or clear with null) the bezel-clamp tap router seam used by
 *  multi-pack hosts (canonical, pack-agnostic setter).
 * @param {any} c
 * @param {any} fn
 * @returns {void}
 */
function setMarginTapHandler(c, fn) {
  const input = inputStateOf(c);
  if (input) input.marginTapHandler = typeof fn === 'function' ? fn : null;
}

/** @param {any} c @returns {any} */
function marginTapHandlerOf(c) {
  return inputStateOf(c)?.marginTapHandler ?? null;
}

/**
 * The canvas currently under the native surface (minigame view or room).
 * @param {any} c
 * @returns {any}
 */
function marginActiveCanvas(c) {
  const view = packIdOf(c) === 1 ? mgOf(c)?.view ?? null : null;
  if (view && typeof view.currentCanvas === 'function') {
    const current = view.currentCanvas();
    if (current) return current;
  }
  return c?.dom?.canvas ?? stateOf(c)?.dom?.canvas ?? null;
}

/**
 * DOM-control exclusion for the document-level margin clamp.
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function marginTargetEligible(c, event) {
  const target = event.target;
  if (!target || target === (c?.dom?.canvas ?? stateOf(c)?.dom?.canvas)) return false;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (MARGIN_SKIP_TAGS.has(tag)) return false;
  if (target.isContentEditable === true) return false;
  if (typeof target.closest === 'function') return !closestMarginControl(target);
  return MARGIN_CONTAINER_TAGS.has(tag);
}

/**
 * True when the target sits inside a DOM control/overlay (best-effort).
 * @param {any} target
 * @returns {any}
 */
function closestMarginControl(target) {
  try {
    return target.closest(MARGIN_CONTROL_SELECTOR) !== null;
  } catch {
    /* expected: detached nodes may reject closest() */
    return false;
  }
}

/**
 * Clamp a margin contact into the active native frame.
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function marginClampedPoint(c, event) {
  const activeCanvas = marginActiveCanvas(c);
  if (!activeCanvas || typeof activeCanvas.getBoundingClientRect !== 'function') return null;
  const rect = activeCanvas.getBoundingClientRect();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  if (packIdOf(c) === 1) {
    const adapter = activeCanvas.rop1DisplayPoint
      ?? (c?.dom?.canvas ?? stateOf(c)?.dom?.canvas)?.rop1DisplayPoint;
    if (adapter) {
      // GameSurface.onTouchEvent DEX0x3c992/0x3c9aa projects margin
      // contacts through the same float32 touchX/Y as in-frame contacts.
      const adapted = event.rop1GuestPoint ?? adapter(event);
      if (adapted) return adapted;
    }
  }
  const rawX = ((event.clientX - rect.left) / rect.width) * 240;
  const rawY = ((event.clientY - rect.top) / rect.height) * 400;
  return clampTouchToFrame(rawX, rawY);
}

/**
 * Document-level margin routing (MainActivity$GameSurface.onTouchEvent
 * clamps every surface touch into 0..239/0..399 and queues it).
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
function handleMarginPointerDown(c, event) {
  try {
    // S05-01: MainActivity$GameSurface.onTouchEvent (DEX 0x3c878) never
    // reads any mouse-button state, so one press is one touch press
    // clamped into the frame wherever it lands. A non-primary button in
    // the margin is dropped exactly like on the picture (FACT 4 canvas
    // listener below) instead of becoming a clamped edge tap. Pack 1
    // only; packs 2-6 keep their margin routing.
    if (packIdOf(c) === 1 && !isPrimaryPointerButton(event)) return;
    if (!marginTargetEligible(c, event)) return;
    const clamped = marginClampedPoint(c, event);
    if (!clamped) return;
    const miniView = packIdOf(c) === 1 ? mgOf(c)?.view ?? null : null;
    if (miniView) {
      // GameSurface clamps against the active frame even when the room
      // canvas is hidden; the view owns gesture admission and Render's queue.
      if (pack1InputLiveFor(c)) miniView.pointerDown(clamped, event);
      return;
    }
    // PACK-AWARE ROUTING: multi-pack hosts route through the installed
    // margin tap seam; Pack 1 keeps the screen-gated routeCanvasPointer path.
    const marginHandler = marginTapHandlerOf(c);
    if (marginHandler) {
      marginHandler(clamped, event);
      return;
    }
    const screenName = screenOf(c);
    if (screenName === 'title' || screenName === 'game') routeCanvasPointerFor(c, clamped, event);
  } catch {
    /* expected: margin routing is best-effort */
  }
}

/**
 * Install the document-level margin clamp exactly once per host.
 * @param {any} c
 * @returns {any}
 */
function installMarginTouchClamp(c) {
  const input = inputStateOf(c);
  if (input?.marginTouchClampInstalled === true) return;
  if (input) input.marginTouchClampInstalled = true;
  const doc = docOf(c);
  if (!doc || typeof doc.addEventListener !== 'function') return;
  const onPointerDown = /** @param {any} event @returns {any} */ (event) => handleMarginPointerDown(c, event);
  doc.addEventListener('pointerdown', onPointerDown);
  addCleanupFn(c, () => {
    try {
      doc.removeEventListener('pointerdown', onPointerDown);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/* ------------------------------------------------------------------ *
 * Ghost compatibility-click filter
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
function ghostRecordOf(c) {
  return inputStateOf(c)?.ghostTouchRecord ?? null;
}

/** @param {any} c @param {any} record @returns {void} */
function setGhostRecord(c, record) {
  const input = inputStateOf(c);
  if (input) input.ghostTouchRecord = record;
}

/**
 * Arm the filter from routeCanvasPointer (a touch the routing consumed).
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function noteGameTouchForGhostClick(c, event) {
  try {
    if (!event || event.pointerType !== 'touch' || event.isPrimary === false) return;
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    setGhostRecord(c, { x: event.clientX, y: event.clientY, t: gameTouchClock(c) });
  } catch {
    /* expected: ghost record clearing is best-effort */
    setGhostRecord(c, null);
  }
}

/**
 * Capture-phase compatibility-click swallow for the recorded gesture.
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function swallowGhostClick(c, event) {
  try {
    const record = ghostRecordOf(c);
    if (!record) return;
    // A real mouse click (hybrid devices) is never the synthesized tap.
    if (event.pointerType != null && event.pointerType !== '' && event.pointerType !== 'touch') return;
    if (!shouldSwallowGhostClick(record, { x: event.clientX, y: event.clientY }, gameTouchClock(c))) return;
    setGhostRecord(c, null); // one swallowed click per handled gesture
    event.stopPropagation();
    event.stopImmediatePropagation();
  } catch {
    /* expected: ghost filtering is best-effort */
  }
}

/** @param {any} c @returns {any} */
function ghostListenerOwner(c) {
  const win = winOf(c);
  if (win && typeof win.addEventListener === 'function') return win;
  const doc = docOf(c);
  return doc && typeof doc.addEventListener === 'function' ? doc : null;
}

/**
 * Ghost compatibility-click filter (native single-dispatch parity).
 *
 * Native basis: the original is canvas-only (MainActivity$GameSurface
 * .onTouchEvent -> Java VM MainFrame/EventMgr onHandleEvent 0x56964,
 * press/release only), so ONE touch produces EXACTLY ONE input event.
 * Chromium nevertheless synthesizes a compatibility `click` (pointerType
 * 'touch') after touchend. Recording the handled touch point and swallowing
 * only that same gesture's click keeps overlay controls from closing a menu
 * the pointerdown just opened.
 * @param {any} c
 * @returns {any}
 */
function installGhostClickFilter(c) {
  const input = inputStateOf(c);
  if (input?.ghostClickFilterInstalled === true) return;
  const owner = ghostListenerOwner(c);
  if (!owner) return; // unit sandboxes without a dispatching DOM
  if (input) input.ghostClickFilterInstalled = true;
  // Every new primary touch pointerdown starts a fresh gesture: clear the
  // previous record first (the routing re-arms via routeCanvasPointer when
  // the press was a game/title touch), so at most the ONE compatibility
  // click of the handled gesture can ever match.
  const onPointerDown = /** @param {any} event @returns {void} */ (event) => {
    try {
      if (event && event.pointerType === 'touch' && event.isPrimary !== false) setGhostRecord(c, null);
    } catch {
      /* expected: ghost record clearing is best-effort */
    }
  };
  const onClick = /** @param {any} event @returns {void} */ (event) => swallowGhostClick(c, event);
  owner.addEventListener('pointerdown', onPointerDown, true);
  owner.addEventListener('click', onClick, true);
  addCleanupFn(c, () => {
    try {
      owner.removeEventListener('pointerdown', onPointerDown, true);
      owner.removeEventListener('click', onClick, true);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/* ------------------------------------------------------------------ *
 * Shared canvas/margin pointer routing
 * ------------------------------------------------------------------ */

/** @param {any} point @returns {any} */
function normalizeLogicalPoint(point) {
  if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) return point;
  return null;
}

/**
 * Admit the Pack-1 gesture boundary for a routed pointer.
 * @param {any} c
 * @param {any} logicalPoint
 * @param {any} event
 * @returns {any}
 */
function pack1GestureAdmit(c, logicalPoint, event) {
  const outcome = event?.rop1GestureOutcome;
  if (outcome) return Boolean(outcome.admitted);
  const gesture = ownerOf(c, 'pack1Gesture');
  if (!gesture || typeof gesture.pointerDown !== 'function') return true;
  const result = gesture.pointerDown(event, logicalPoint.x, logicalPoint.y) ?? {};
  const flushed = Array.isArray(result.flushed) ? result.flushed : [];
  for (const entry of flushed) mgOf(c)?.controller?.deliverTouchUp?.(entry.id);
  return Boolean(result.admitted);
}

/**
 * Re-push the BACK sentinel when the screen entered game/title.
 * @param {any} c
 * @returns {any}
 */
function syncBackGestureSentinel(c) {
  try {
    const input = inputStateOf(c);
    if (!input || input.backGestureInstalled !== true) return;
    const screenName = screenOf(c);
    if (input.backGestureScreen === screenName) return;
    if (screenName !== 'game' && screenName !== 'title') return;
    const win = winOf(c);
    if (!win || !win.history || typeof win.history.pushState !== 'function') return;
    input.backGestureScreen = screenName;
    win.history.pushState({ roomBackClr: true }, '');
  } catch {
    /* expected: history unavailable: BACK stays a browser nav */
  }
}

/**
 * Shared canvas/margin pointer routing (GameFrame_checkTouchPoint 0x3c700
 * owner order): the canvas listener feeds the integer frame point, the
 * margin clamp feeds its clamped frame point; both share this body.
 * @param {any} c
 * @param {any} logicalPoint
 * @param {any} event
 * @returns {void}
 */
function routeCanvasPointerFor(c, logicalPoint, event) {
  if (packIdOf(c) === 1) {
    if (!pack1InputLiveFor(c) || !logicalPoint) return;
    if (!pack1GestureAdmit(c, logicalPoint, event)) return;
  }
  if (callApi(c, 'nativeTitleReturnOwnsInput')) {
    preventDefaultEvent(event);
    return;
  }
  // Native single dispatch: arm the ghost compatibility-click filter for
  // this handled touch (see installGhostClickFilter, 0x56964 parity).
  noteGameTouchForGhostClick(c, event);
  const logical = normalizeLogicalPoint(logicalPoint);
  // BACK-gesture sentinel follows screen entries (game/title-menu): the
  // trap persists across title->game handoffs without a browser nav entry.
  syncBackGestureSentinel(c);
  // Exclusive splash owner: canvas touch/click is inert (no game start,
  // no menu, no skip) and never replays into the title after handoff.
  const screenName = screenOf(c);
  if (screenName === 'splash') {
    preventDefaultEvent(event);
    return;
  }
  if (screenName === 'title') {
    routeTitlePointer(c, logical, event);
    return;
  }
  if (screenName === 'game') routeGamePointer(c, logical, event);
}

/**
 * Title canvas/margin taps: overlays, secondary leaves, then NEW GAME.
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
function routeTitlePointer(c, logical, event) {
  // S15-V01/S15-V02: a visible dismiss report owns the title frame; title canvas/margin taps beneath it stay inert.
  if (packIdOf(c) === 1 && callApi(c, 'isFrameErrorVisible') === true) {
    preventDefaultEvent(event);
    return;
  }
  callApi(c, 'unlockAudio');
  // Ranking/exit overlays own canvas touches: route to the current
  // owner only; underlying title rows stay inert. Stale touches drop.
  if (stateOf(c)?.terminal?.rankingOverlay) {
    handleRankingOverlayPointer(c, logical);
    return;
  }
  if (stateOf(c)?.terminal?.exitOverlay) return; // exit adapter is button-only; canvas stays inert
  // The original title menu owns title taps (splash dismiss,
  // select-then-confirm rows, ending cells); no-game secondary
  // leaves take taps first while open.
  const titleMenu = stateOf(c)?.title?.titleMenu ?? null;
  const secondary = secondaryOf(c);
  if (titleMenu || secondary) {
    if (logical) {
      if (secondary) callApi(c, 'secondaryTouchAt', logical.x, logical.y);
      else callApi(c, 'dispatchTitleTouch', logical.x, logical.y);
    }
    return;
  }
  callApi(c, 'enterGame', 0);
}

/**
 * Ranking overlay touch owner (return-main intent + repaint receipts).
 * @param {any} c
 * @param {any} point
 * @returns {any}
 */
function handleRankingOverlayPointer(c, point) {
  if (!point) return;
  const overlay = stateOf(c)?.terminal?.rankingOverlay;
  if (!overlay) return;
  if (!rankingOverlayCurrent(c, overlay)) return;
  const result = rankingOverlayTouch(overlay, point);
  if (!result || stateOf(c)?.terminal?.rankingOverlay !== overlay) return;
  applyRankingOverlayIntent(c, overlay, result);
  if (result.changed) repaintRankingOverlay(c, overlay);
  clearPanelSigAndSync(c);
}

/**
 * Gate receipt for the live ranking overlay.
 * @param {any} c
 * @param {any} overlay
 * @returns {any}
 */
function rankingOverlayCurrent(c, overlay) {
  const gate = c?.gate;
  if (!gate || typeof gate.isCurrent !== 'function') return true;
  return gate.isCurrent(overlay.token) === true;
}

/**
 * Best-effort overlay touch.
 * @param {any} overlay
 * @param {any} point
 * @returns {any}
 */
function rankingOverlayTouch(overlay, point) {
  try {
    return overlay.controller.touch(point.x, point.y);
  } catch {
    /* expected: ranking overlay touch is best-effort */
    return null;
  }
}

/**
 * The offline-result intent needs no extra work (no canvas text, no toast).
 * @param {any} c
 * @param {any} overlay
 * @param {any} result
 * @returns {any}
 */
function applyRankingOverlayIntent(c, overlay, result) {
  if (result.intent?.type !== 'return-main') return;
  if (result.intent.selection !== 3 || result.intent.restoreBgm !== 8) return;
  if (stateOf(c)?.terminal) stateOf(c).terminal.rankingOverlay = null;
  try {
    overlay.mount.unmount();
  } catch {
    /* expected: teardown */
  }
  try {
    overlay.layer.hidden = true;
  } catch {
    /* expected: teardown */
  }
  callApi(c, 'ensureTrack', 'bgm:8', overlay.token, { nativeGuestInput: true });
}

/**
 * Repaint the changed ranking overlay.
 * @param {any} c
 * @param {any} overlay
 * @returns {any}
 */
function repaintRankingOverlay(c, overlay) {
  try {
    overlay.mount.refresh();
  } catch {
    /* expected: best-effort */
  }
  callApi(c, 'paintRankingOverlay', overlay.token);
}

/**
 * Clear the chrome panel signature and sync the DOM surface.
 * @param {any} c
 * @returns {any}
 */
function clearPanelSigAndSync(c) {
  if (stateOf(c)?.chrome) stateOf(c).chrome.lastPanelSig = null;
  callApi(c, 'syncChrome');
}

/**
 * Game canvas/margin taps: modal/terminal owners before gameplay.
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
function routeGamePointer(c, logical, event) {
  callApi(c, 'unlockAudio');
  // Native terminal owner: GO keys/touches are null (MainFrame_NullKey/
  // Null). Any-key/any-touch impulses reach ONLY the current credits
  // owner; GO touches are inert.
  if (callApi(c, 'terminalOwnsCanvas') === true) {
    routeTerminalCanvasTouch(c, logical, event);
    return;
  }
  if (callApi(c, 'quickSaveOwnsInput') === true) {
    routeQuickSaveTouch(c, logical);
    return;
  }
  // Visible recovery owns in-frame input: canvas taps beneath the error
  // panel must not investigate the room or drive the notebook layers.
  if (callApi(c, 'isFrameErrorVisible') === true) {
    preventDefaultEvent(event);
    return;
  }
  if (mgOf(c)) return; // minigame view owns pointer input
  const minimap = ownerOf(c, 'minimapController');
  if (minimap?.isOpen?.() === true) {
    routeMinimapTouch(c, logical);
    preventDefaultEvent(event);
    return; // modal owns input: no dispatch beneath it
  }
  const nativeMenu = ownerOf(c, 'nativeMenu');
  if (nativeMenu?.isOpen?.() === true) {
    // Exclusive modal owner: canvas taps route to notebook hit zones
    // and must not investigate the room, advance dialogue, or quicksave.
    routeNativeMenuTouch(c, logical);
    return;
  }
  if (transferDraftOf(c) !== null) {
    // 전달 chooser is modal: never investigate underneath it.
    callApi(c, 'notify', '전달할 인물을 먼저 고르세요.');
    callApi(c, 'focusPanelButton', domElementOf(c, 'panelTransfer', 'panel-transfer'));
    return;
  }
  routeGameTapOwner(c, logical, event);
}

/**
 * Credits/GO terminal canvas impulse (retained-failure hold).
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
function routeTerminalCanvasTouch(c, logical, event) {
  try {
    // Retained-failure hold: while a failed credits plan is retained, consume
    // canvas impulses without dispatch so native touch cannot bump the retained
    // revision; the same plan retries after the fault clears.
    const terminalCredits = stateOf(c)?.terminal?.terminalCredits;
    const held = terminalCredits && (terminalCredits.failed || terminalCredits.retainedPlan);
    const session = sessionOf(c);
    if (logical && terminalCredits && terminalCredits.ready
      && terminalCredits.sessionRef === session && !held) {
      // Credits any-point impulse (center-only ack inside controller).
      terminalCredits.controller.touch(logical.x, logical.y);
    }
    // GO touch is inert by contract: no state change, no completion.
  } catch {
    /* expected: terminal touch is best-effort */
  }
  preventDefaultEvent(event);
}

/**
 * Quick-save modal touch rule (PointPressed stores input once).
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
function routeQuickSaveTouch(c, logical) {
  if (!logical) return;
  const decision = quickSaveTouchDecision(callApi(c, 'quickSavePhase'));
  if (decision !== 'ack-once') return;
  const quickSaveState = stateOf(c)?.quicksave?.quickSaveState ?? null;
  if (quickSaveState?.nativePack1) {
    // PointPressed stores input; QuikSave_Render consumes it once.
    // Never replay an input that arrived before DONE was presented.
    if (isQuickSaveAckReady(stateOf(c)?.quicksave?.quickSavePaint, quickSaveState)) {
      quickSaveState.pendingTouch = true;
    }
  } else {
    callApi(c, 'ackQuickSave');
  }
}

/**
 * Minimap modal close (native 50x30 cancel zone, policy-aware bounds).
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
function routeMinimapTouch(c, logical) {
  // Original minimap close (MiniMap_OnMsgMiniMap -> CURRENT
  // KeyPressed(-16) only inside the native 50x30 cancel zone, strict
  // upper bounds per Approved ROP1-B136 (S08-01)):
  // the in-frame cancel zone closes through the current owner (timer
  // restoration included); every other map tap is consumed without
  // moving the hidden world cursor. Never an any-touch close, a left
  // *MAP close hitbox, or a generic web close button.
  try {
    if (logical && minimapCancelHit(c, logical.x, logical.y)) {
      callApi(c, 'unlockAudio');
      ownerOf(c, 'minimapController')?.close?.();
    }
  } catch {
    /* expected: close is best-effort */
  }
}

/**
 * B136-gated minimap cancel hit (strict bounds; native stays inclusive).
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
function minimapCancelHit(c, x, y) {
  if (!patchEnabledFor(c, 'ROP1-B136')) return nativeMinimapCancelHit(x, y);
  const hit = isMinimapCancelPoint(x, y);
  if (!hit && nativeMinimapCancelHit(x, y)) {
    firePatchFor(c, 'ROP1-B136', 'routeCanvasPointer.minimapCancel.strictBounds', { x, y });
  }
  return hit;
}

/**
 * Native inclusive minimap cancel rectangle.
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
function nativeMinimapCancelHit(x, y) {
  return x >= NATIVE_MINIMAP_X && x <= NATIVE_MINIMAP_X + NATIVE_MINIMAP_W
    && y >= NATIVE_MINIMAP_Y && y <= NATIVE_MINIMAP_Y + NATIVE_MINIMAP_H;
}

/**
 * Native notebook modal taps (first-positive-X queued points).
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
function routeNativeMenuTouch(c, logical) {
  if (!logical) return;
  if (callApi(c, 'queueOverviewMenuPoint', logical)) return;
  if (callApi(c, 'queueItemMenuPoint', logical)) return;
  if (callApi(c, 'queueCharSelPoint', logical)) return;
  callApi(c, 'handleNativeMenuPointer', logical);
}

/**
 * Ordinary game tap-owner order below the modal owners.
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
function routeGameTapOwner(c, logical, event) {
  if (eventZoneTapHandled(c, logical, event)) return;
  if (popupAckPointer(c, logical)) return;
  if (choicePointerTried(c, logical)) return;
  // Native bottom softkeys (GameFrame_checkTouchPoint 0x3c700): the
  // bottom band (y380..399 in Pack 1 per Approved ROP1-B145) dispatches
  // BEFORE the world cursor, ordinary room-idle owner only.
  if (handleHudBottomPointer(c, logical)) return;
  handleIdleTapPointer(c, logical);
}

/**
 * EventMgr owner tap with fall-through on failure.
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
function eventZoneTapHandled(c, logical, event) {
  try {
    return handleEventZonePointer(c, logical, event) === true;
  } catch {
    /* expected: fall through to ordinary dispatch */
    return false;
  }
}

/**
 * Original session acquisition frames acknowledge any delivered touch.
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
function popupAckPointer(c, logical) {
  try {
    const lastSnap = lastSnapOf(c);
    const popupType = lastSnap?.wait === 'popup' ? lastSnap.popup?.type : null;
    if (haltedOf(c) || !sessionOf(c) || !logical) return false;
    if (!(popupType === 0 || popupType === 1 || popupType === 2)) return false;
    callApi(c, 'unlockAudio');
    callApi(c, 'dismissPopupOfType', popupType);
    return true;
  } catch {
    /* expected: fall through to ordinary dispatch */
    return false;
  }
}

/**
 * Native blocking choice owns canvas taps (phase-9 softkey before rows).
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
function choicePointerTried(c, logical) {
  try {
    return handleChoicePointer(c, logical) === true;
  } catch {
    /* expected: fall through to ordinary dispatch */
    return false;
  }
}

/**
 * Idle-room world tap: Pack-1 native point, else HUD/world interpretation.
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
function handleIdleTapPointer(c, logical) {
  const session = sessionOf(c);
  if (logical && session?.gamePack?.id === 1 && isRoomIdle(snapshotOf(session))) {
    // MainFrame_setTouchPoint 0x4df20: HUD and world contacts compete
    // for the same first-positive-X slot, interpreted only on Render.
    callApi(c, 'queueNativeWorldPoint', logical);
    return;
  }
  const lastGeometry = stateOf(c)?.screen?.lastGeometry ?? null;
  const lastSnap = lastSnapOf(c);
  const world = logical && lastGeometry ? screenToWorld(logical.x, logical.y, lastGeometry) : null;
  const idleSnap = world && lastSnap ? snapshotOf(session) : null;
  if (!world || !lastSnap || !isRoomIdle(idleSnap)) {
    // Zero-rect / unprojectable points (logical === null) never reach a
    // coordinate-free advanceInput: same guard as the margin clamp and
    // the pack-2 mapper (unreachable today, guard per the APK audit FACT 5).
    if (logical) callApi(c, 'advanceInput');
    return;
  }
  // Native tap window (Cursor_forTouchMoveX 0x31b6c..0x31b8c: accept
  // iff showX <= tap <= showX+showW, where Map_getShowW 0x4ece4 is the
  // FULL map width): in world coords the window is camera..camera+displayed
  // per axis (isWorldPointInDisplayedMap). A scrolled wide map keeps
  // the whole 240px viewport tappable; only HUD-band / small-map
  // letterbox taps are out — no cursor move, no confirm, no advance.
  if (!isWorldPointInDisplayedMap(idleSnap, world.x, world.y)) return;
  callApi(c, 'confirmAt', world);
}

/* ------------------------------------------------------------------ *
 * EventMgr owner (non-select waits)
 * ------------------------------------------------------------------ */

/**
 * True while another owner (menu/minimap/minigame/pause) holds input.
 * @param {any} c
 * @returns {any}
 */
function eventZoneBlocked(c) {
  if (haltedOf(c) || !sessionOf(c) || pausedOf(c) || mgOf(c)) return true;
  if (ownerOf(c, 'nativeMenu')?.isOpen?.() === true) return true;
  if (ownerOf(c, 'minimapController')?.isOpen?.() === true) return true;
  return transferDraftOf(c) !== null;
}

/**
 * B92-gated native tap swallow for the bottom-left softkey zone.
 * @param {any} c
 * @param {any} point
 * @param {any} event
 * @returns {any}
 */
function eventZoneLeftSwallow(c, point, event) {
  if (patchEnabledFor(c, 'ROP1-B92') || !point) return false;
  if (!leftSoftkeyNativeHit(c, point.x, point.y)) return false;
  preventDefaultEvent(event);
  return true;
}

/**
 * B145-gated left softkey bounds (strict upper bounds when patched).
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
function leftSoftkeyNativeHit(c, x, y) {
  const nativeHit = x >= NATIVE_LEFT_SOFTKEY_ZONE.x0 && x <= NATIVE_LEFT_SOFTKEY_ZONE.x1
    && y >= NATIVE_LEFT_SOFTKEY_ZONE.y0 && y <= NATIVE_LEFT_SOFTKEY_ZONE.y1;
  if (!patchEnabledFor(c, 'ROP1-B145')) return nativeHit;
  const hit = isLeftSoftkeyPoint(x, y);
  if (!hit && nativeHit) {
    firePatchFor(c, 'ROP1-B145', 'routeCanvasPointer.leftSoftkey.strictBounds', { x, y });
  }
  return hit;
}

/**
 * Emit B92 telemetry when a patched left-softkey tap reaches the OK path.
 * @param {any} c
 * @param {any} point
 * @returns {any}
 */
function noteLeftSoftkeyPatch(c, point) {
  if (!point || !patchEnabledFor(c, 'ROP1-B92')) return;
  if (!isLeftSoftkeyPoint(point.x, point.y)) return;
  firePatchFor(c, 'ROP1-B92', 'routeCanvasPointer.eventZone.leftSoftkeyOk', {
    x: point.x, y: point.y,
  });
}

/**
 * EventMgr owner tap (EventMgr_checkTouchPoint 0x35788). Returns true when
 * this owner consumed the tap.
 * @param {any} c
 * @param {any} point
 * @param {any} event
 * @returns {boolean}
 */
function handleEventZonePointer(c, point, event) {
  // Native EventMgr owner (EventMgr_checkTouchPoint 0x35788): while a
  // non-select event owns input the softkey zones route first — the
  // right SKIP zone (MainFrame_checkPointSoftKey2 0x4db78) dismisses a
  // popup or starts skip — and every other tap becomes OK (-5 at 0x357e4).
  // While _bSkipEvent holds every tap is consumed (EventMgr_KeyPressed
  // 0x37914..0x37920). Approved ROP1-B92 (S05-16): the left '*'
  // zone (MainFrame_checkPointSoftKey1 0x4dbcc, [0,40) x [383,398) under
  // Approved ROP1-B145) used to swallow the tap
  // because EventMgr_KeyPressed rejects 0x2a; it now falls through to the
  // ordinary OK path like every other tap. Runs BEFORE the
  // acquisition dismiss below. The
  // session skip call is optional-chained so the tree stays runnable
  // until the VM seam lands (PKG-A); PKG-B skips renderGame while
  // snapshot.skipping holds the frame.
  if (eventZoneBlocked(c)) return false;
  const session = sessionOf(c);
  let zoneLive = null;
  try {
    zoneLive = session.snapshot();
  } catch {
    /* expected: a halted session may reject snapshots */
    zoneLive = null;
  }
  if (point && session.gamePack?.id === 1 && zoneLive
    && !isRoomIdle(zoneLive) && zoneLive.wait !== 'select') {
    if (eventZoneLeftSwallow(c, point, event)) return true;
    noteLeftSoftkeyPatch(c, point);
    queuePack1EventPoint(c, point, zoneLive);
    return true;
  }
  // S06-01 follow-up: mirror the painter for the opcode-20 yield
  // frame (drawn only for the pending, non-retired kept textbox).
  const verdict = callApi(c, 'eventZoneTapDecision', point, zoneLive, session.gamePack?.id ?? 1, {
    yieldSkipDrawn: isYieldSkipDrawn(c, zoneLive),
  });
  return applyEventZoneVerdict(c, verdict, zoneLive, event);
}

/**
 * Queue the native EventMgr point (first positive-X, or X=0 when B20 is on).
 * @param {any} c
 * @param {any} point
 * @param {any} zoneLive
 * @returns {void}
 */
function queuePack1EventPoint(c, point, zoneLive) {
  if (EVENT_ZONE_BLOCKED_WAITS.includes(zoneLive.wait)) return;
  const session = sessionOf(c);
  const request = requestOf(c);
  const pending = session.nativeEventPoint;
  // Approved ROP1-B20 (S06-07): the APK lets a later point replace pending X=0 before Render; the port rejects replacement for pending X >= 0.
  const minimum = patchEnabledFor(c, 'ROP1-B20') ? 0 : 1;
  if (!pending || pending.request !== request || pending.mapId !== zoneLive.mapId
    || pending.run !== session.game || !(pending.x >= minimum)) {
    session.nativeEventPoint = {
      request, mapId: zoneLive.mapId, run: session.game, x: point.x, y: point.y,
    };
    if (point.x === 0) {
      firePatchFor(c, 'ROP1-B20', 'routeCanvasPointer.queuePack1EventPoint.keepZero', null);
    }
  }
}

/**
 * Painter mirror for the opcode-20 yield frame's SKIP button.
 * @param {any} c
 * @param {any} zoneLive
 * @returns {any}
 */
function isYieldSkipDrawn(c, zoneLive) {
  const session = sessionOf(c);
  const pendingYieldTextbox = session?.gamePack?.id === 1 && zoneLive != null && zoneLive.wait === 'yieldTo'
    && session.yieldTo?.op === 20 && zoneLive.dialogue != null;
  if (!pendingYieldTextbox) return false;
  const pagesCache = stateOf(c)?.screen?.pagesCache;
  return !(pagesCache != null
    && pagesCache.textbox === session.dialogue && pagesCache.nativeTextboxRetired === true);
}

/** @param {any} c @param {string | null} verdict @param {any} zoneLive @param {any} event */
function applyEventZoneVerdict(c, verdict, zoneLive, event) {
  if (verdict === 'consume') {
    preventDefaultEvent(event);
    return true;
  }
  if (verdict === 'dismiss-popup') {
    callApi(c, 'unlockAudio');
    callApi(c, 'dismissPopupOfType', zoneLive?.popup?.type ?? 2);
    return true;
  }
  if (verdict === 'start-skip') {
    startSkipEvent(c);
    return true;
  }
  return false;
}

/**
 * Set the native `_bSkipEvent` latch through the session seam.
 * @param {any} c
 * @returns {any}
 */
function startSkipEvent(c) {
  callApi(c, 'unlockAudio');
  const session = sessionOf(c);
  try {
    session?.setSkipEvent?.(true);
    const sessionState = stateOf(c)?.session;
    if (sessionState) sessionState.lastSnap = snapshotOf(session);
    if (inspectModeOn()) callApi(c, 'buildInspector');
  } catch {
    /* expected: best-effort skip start */
  }
}

/* ------------------------------------------------------------------ *
 * Blocking choice owner
 * ------------------------------------------------------------------ */

/**
 * Native blocking-choice canvas taps (phase-9 softkey, rows, taps).
 * @param {any} c
 * @param {any} point
 * @returns {any}
 */
function handleChoicePointer(c, point) {
  // Native blocking choice owns canvas taps. Original EventMgr phase-9
  // touch order (EventMgr_checkTouchPoint 0x357f8): the right softkey
  // zone (Approved ROP1-B259 (S06-01): the drawn 57x15 MENU button plus the
  // APK's two extra rows, x183..239/y383..399 in Pack 1; the APK
  // x198..238/y383..398 zone in other packs)
  // enters the restricted
  // reference menu directly — before row hit testing. Other touches
  // continue to select-then-confirm; gaps inert; phases 8..1 ignore
  // input, while phase0 accepts '#' through the right SKIP softkey.
  // Never the broader GameFrame 190..239/380..399 hitbox.
  const session = sessionOf(c);
  const owner = choiceOwnerOf(c);
  if (haltedOf(c) || !session || !owner || pausedOf(c)) return false;
  if (!callApi(c, 'choiceOwnerLive')) return false;
  const live = snapshotOf(session);
  if (session.gamePack?.id === 1 && live?.wait === 'select' && live.select?.id === owner.id) {
    if (point) callApi(c, 'queueNativeChoicePoint', point.x, point.y);
    return true;
  }
  if (live?.wait !== 'select') return false;
  if (live.select?.id !== owner.id || live.select.confirmed === true) return true;
  const ctrl = owner.controller.snapshot();
  if (ctrl.phase === 9 && ctrl.detached !== true && ctrl.closed !== true) {
    handleChoicePhase9Tap(c, ctrl, point);
  }
  return true;
}

/**
 * Phase-9 tap: right softkey opens the restricted menu, a same-row tap
 * confirms, every other tap only selects.
 * @param {any} c
 * @param {any} ctrl
 * @param {any} point
 * @returns {any}
 */
function handleChoicePhase9Tap(c, ctrl, point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  const session = sessionOf(c);
  const packId = session?.gamePack?.id ?? 1;
  // Approved ROP1-B259 (S06-01): Pack-1 choices use the grown drawn-button zone x183..239/y383..399; non-Pack-1 shared-host choices keep the APK x198..238/y383..398 zone.
  if (choiceSoftkeyOpen(c, point, packId)) {
    callApi(c, 'unlockAudio');
    callApi(c, 'openNativeMenu', 1, { choiceRef: true });
    return;
  }
  // Inclusive select-then-confirm (EventMgr_checkTouchSelect
  // @0x35670): a tap on the already-selected row confirms through
  // the SINGLE choiceConfirmRow path while the controller is
  // still phase 9 — exactly like the DOM and keyboard confirms.
  // handleTap below therefore only ever selects (or misses); it
  // must never pre-confirm, or the controller would reach phase 8
  // while choiceConfirmRow drops the VM half (beginSelectConfirm)
  // and the VM would softlock in wait:select with the controller
  // already closed.
  const tappedRow = choiceTapRowFor(c, ctrl, point.x, point.y);
  if (tappedRow !== null && tappedRow === ctrl.selection) {
    callApi(c, 'choiceConfirmRow', tappedRow, choiceOwnerOf(c)?.id);
    return;
  }
  const res = choiceOwnerOf(c).controller.handleTap(point.x, point.y);
  if (res.effect === 'select') applyChoiceSelection(c, session);
}

/**
 * True when no modal is open and the point is in the choice softkey zone.
 * @param {any} c
 * @param {any} point
 * @param {number} packId
 * @returns {any}
 */
function choiceSoftkeyOpen(c, point, packId) {
  if (ownerOf(c, 'nativeMenu')?.isOpen?.() === true) return false;
  if (mgOf(c) || ownerOf(c, 'minimapController')?.isOpen?.() === true) return false;
  return choiceSoftkeyHitFor(c, point.x, point.y, packId);
}

/**
 * B259/B145-gated phase-9 MENU softkey hit test.
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {number} packId
 * @returns {any}
 */
function choiceSoftkeyHitFor(c, x, y, packId) {
  if (packId !== 1) return isChoiceSoftkeyPoint(x, y, { skip: true, packId });
  const nativeHit = x >= NATIVE_CHOICE_SOFTKEY_ZONE.x0 && x <= NATIVE_CHOICE_SOFTKEY_ZONE.x1
    && y >= NATIVE_CHOICE_SOFTKEY_ZONE.y0 && y <= NATIVE_CHOICE_SOFTKEY_ZONE.y1;
  if (!patchEnabledFor(c, 'ROP1-B259')) return nativeHit;
  const hit = isChoiceSoftkeyPoint(x, y, { skip: false, packId: 1 });
  if (hit && !nativeHit) {
    firePatchFor(c, 'ROP1-B259', 'routeCanvasPointer.choiceSoftkey.grown', { x, y });
  }
  return hit;
}

/**
 * Row hit for the same-row confirm path (lane policy decides B28 bounds).
 * @param {any} c
 * @param {any} ctrl
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
function choiceTapRowFor(c, ctrl, x, y) {
  return callApi(c, 'choiceTapRow', ctrl, x, y, rop1PolicyOf(c));
}

/**
 * Commit an accepted phase-9 selection back to the VM mirror.
 * @param {any} c
 * @param {any} session
 * @returns {any}
 */
function applyChoiceSelection(c, session) {
  const owner = choiceOwnerOf(c);
  if (!owner) return;
  if (session?.select) session.select.selected = owner.controller.snapshot().selection;
  const sessionState = stateOf(c)?.session;
  if (sessionState) sessionState.lastSnap = snapshotOf(session);
  if (inspectModeOn()) callApi(c, 'buildInspector');
  if (stateOf(c)?.chrome) stateOf(c).chrome.lastPanelSig = null;
  callApi(c, 'syncChrome');
  if (session?.gamePack?.id !== 1 && !ownerOf(c, 'paintOwner')?.busy?.()) {
    callApi(c, 'renderGame', requestOf(c));
  }
}

/* ------------------------------------------------------------------ *
 * Bottom HUD band
 * ------------------------------------------------------------------ */

/**
 * Native bottom softkeys (GameFrame_checkTouchPoint 0x3c700): the bottom
 * band dispatches BEFORE the world cursor, ordinary room-idle owner only.
 * Pack 1 queues the native world point and lets the world owner interpret
 * the band; packs 2-6 dispatch the shared-host HUD action directly.
 * @param {any} c
 * @param {any} point
 * @returns {any}
 */
function handleHudBottomPointer(c, point) {
  // Native bottom softkeys (GameFrame_checkTouchPoint 0x3c700): the
  // bottom band (y380..399 in Pack 1 per Approved ROP1-B145) dispatches
  // BEFORE the world cursor, ordinary
  // room-idle owner only. The logical point is mapped from the actual
  // canvas rect exactly once and reused for the world transform below.
  // In-band gaps are consumed here (no cursor move, no confirm, no
  // dialogue advance). Acquisition/notebook/transfer/minimap/mini and
  // halted/paused/busy owners keep their prior routing above/below.
  if (!point || haltedOf(c) || !sessionOf(c) || pausedOf(c) || !lastSnapOf(c)) return false;
  const session = sessionOf(c);
  const live = snapshotOf(session);
  if (!live || !isRoomIdle(live)) return false;
  const packId = session.gamePack?.id ?? 1;
  if (packId === 1) {
    // MainFrame_setTouchPoint 0x4df20: HUD and world contacts compete
    // for the same first-positive-X slot, interpreted only on Render.
    callApi(c, 'queueNativeWorldPoint', point);
    return true;
  }
  const hit = /** @type {any} */ (hitTestHudBottom(point.x, point.y, undefined, { packId }));
  if (!hit) return false;
  if (!hit.consumed) {
    if (packId === 1 && hit.action === 'minimap') callApi(c, 'queueNativeWorldPoint', point);
    else callApi(c, 'dispatchHudAction', hit.action);
  }
  return true;
}

/* ------------------------------------------------------------------ *
 * Lane installer
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
function inputRouterLaneApi(c) {
  return {
    backGestureDecision,
    dispatchBackGestureClr: () => dispatchBackGestureClr(c),
    installBackGestureClr: () => installBackGestureClr(c),
    setMarginTapHandler: /** @param {any} fn @returns {void} */ (fn) => setMarginTapHandler(c, fn),
    installMarginTouchClamp: () => installMarginTouchClamp(c),
    shouldSwallowGhostClick,
    gameTouchClock: () => gameTouchClock(c),
    noteGameTouchForGhostClick: /** @param {any} event @returns {void} */ (event) => noteGameTouchForGhostClick(c, event),
    installGhostClickFilter: () => installGhostClickFilter(c),
    routeCanvasPointer: /** @param {any} point @param {any} event @returns {any} */ (point, event) => routeCanvasPointerFor(c, point, event),
    isEditableKeyTarget,
    keyActionFor: /** @param {any} event @param {any} options @returns {any} */ (event, options) => keyActionForHost(c, event, options),
    keyContextAllows,
    minimapModalPreventDefault,
    itemNoticeKeyDecision: /** @param {any} noticeKind @param {any} mappedAction @returns {any} */ (noticeKind, mappedAction) => itemNoticeKeyDecision(noticeKind, mappedAction, c),
    combineInstructionHashKeyRoute: /** @param {any} event @param {any} options @returns {any} */ (event, options) => combineInstructionHashKeyRouteHost(c, event, options),
  };
}

/**
 * Install the Pack-1 input-router lane on the shared host context.
 * Registers the original app.js seam names on `c.api` and installs the
 * BACK/margin/ghost listeners once, with `c.addCleanup` teardown.
 * @param {any} c
 * @returns {any} the same host context (null when no context was supplied)
 */
export function installRop1InputRouterLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    const patchPolicy = c.patchPolicy ?? c.runtime?.patchPolicy ?? c.policy ?? null;
    c.state = createRop1HostState(patchPolicy ? { dom: c.dom, patchPolicy } : { dom: c.dom });
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  registerRop1LaneApi(c, inputRouterLaneApi(c));
  installBackGestureClr(c);
  installMarginTouchClamp(c);
  installGhostClickFilter(c);
  return c;
}
