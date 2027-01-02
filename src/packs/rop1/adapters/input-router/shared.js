// @ts-check
/**
 * Pack-1 (`검은방`) input-router lane — host accessors, policy helpers, pure gesture/key decisions and constants.
 *
 * Extracted from `../input-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  GHOST_CLICK_SLOP_PX,
  GHOST_CLICK_WINDOW_MS,
  MINIMAP_CANCEL_RECT,
  isInspectMode,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1PolicyOf,
  rop1WallNow,
} from '../state.js';
import { getActivePatchPolicy } from '../../domain/patches/policy.js';
import { getActiveGamePack } from '../../../../game/active-pack.js';

export { GHOST_CLICK_SLOP_PX, GHOST_CLICK_WINDOW_MS };

/** Native phone CLR key identity (`dispatchKeyEvent` -16). */
export const BACK_CLR_KEY = 'Escape';
/** Native left softkey zone (MainFrame_isPointInZone 0x4db3c is inclusive). */
export const NATIVE_LEFT_SOFTKEY_ZONE = Object.freeze({ x0: 0, x1: 40, y0: 383, y1: 398 });
/** Native phase-9 right softkey zone (MainFrame_checkPointSoftKey2 0x4db78). */
export const NATIVE_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
/** Native minimap cancel rectangle edges (inclusive per ROP1-B136 native note). */
export const NATIVE_MINIMAP_X = MINIMAP_CANCEL_RECT[0];
export const NATIVE_MINIMAP_Y = MINIMAP_CANCEL_RECT[1];
export const NATIVE_MINIMAP_W = MINIMAP_CANCEL_RECT[2];
export const NATIVE_MINIMAP_H = MINIMAP_CANCEL_RECT[3];

/** Elements that keep their own gestures inside the page margin. */
export const MARGIN_SKIP_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT', 'CANVAS']);
/** Container tags that may route a margin tap to the game surface. */
export const MARGIN_CONTAINER_TAGS = new Set(['BODY', 'MAIN', 'DIV', 'HTML']);
/** DOM-control exclusion list shared by the canvas/margin clamp (FACT 3). */
export const MARGIN_CONTROL_SELECTOR = 'button, a, input, textarea, select, canvas, #frame-error,'
  + ' #panels, #panel-minigame, [data-choice], [data-acquire-pending],'
  + ' [role="alert"], [role="dialog"]';
/** Waits whose event-zone point never becomes the native queued point. */
export const EVENT_ZONE_BLOCKED_WAITS = Object.freeze([
  'loader', 'minigame', 'gameover', 'credits', 'blocked',
]);
/** Keys the minimap modal consumes (never scrolls the page). */
export const MINIMAP_CONSUMED_ACTIONS = Object.freeze([
  'minimap', 'cancel', 'confirm', 'left', 'right', 'up', 'down',
]);
/** Physical letter aliases (host additions, NOT native evidence). */
export const LETTER_ACTIONS = new Map([
  ['M', 'sound'],
  ['F', 'fullscreen'],
  ['I', 'inventory'],
  ['T', 'transfer'],
  ['C', 'chars'],
]);
/** Korean IME fallbacks for the same physical letter aliases. */
export const IME_ACTIONS = new Map([
  ['ㅡ', 'sound'],
  ['ㄹ', 'fullscreen'],
  ['ㅑ', 'inventory'],
  ['ㅅ', 'transfer'],
  ['ㅊ', 'chars'],
]);
/** Telemetry banks mirrored from the shared PatchPolicy contract. */
export const PATCH_STATE_CHANNELS = Object.freeze(['state']);
export const PATCH_STATE_PATHS = Object.freeze(['state']);
export const PATCH_VISUAL_CHANNELS = Object.freeze(['visual']);
export const PATCH_VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);

/* ------------------------------------------------------------------ *
 * Host context resolvers
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
export function stateOf(c) {
  return c?.state ?? null;
}

/** @param {any} c @returns {string} */
export function screenOf(c) {
  return stateOf(c)?.screen?.screen ?? 'loading';
}

/** @param {any} c @returns {any} */
export function sessionOf(c) {
  return stateOf(c)?.session?.session ?? null;
}

/** @param {any} c @returns {any} */
export function lastSnapOf(c) {
  return stateOf(c)?.session?.lastSnap ?? null;
}

/** @param {any} c @returns {number} */
export function requestOf(c) {
  return stateOf(c)?.session?.request ?? 0;
}

/** @param {any} c @returns {boolean} */
export function pausedOf(c) {
  return Boolean(stateOf(c)?.session?.paused);
}

/** @param {any} c @returns {boolean} */
export function haltedOf(c) {
  return Boolean(stateOf(c)?.session?.halt);
}

/** @param {any} c @returns {any} */
export function mgOf(c) {
  return stateOf(c)?.minigame?.mg ?? null;
}

/** @param {any} c @returns {any} */
export function secondaryOf(c) {
  return stateOf(c)?.secondary?.secondary ?? null;
}

/** @param {any} c @returns {any} */
export function choiceOwnerOf(c) {
  return stateOf(c)?.choice?.choiceOwner ?? null;
}

/** @param {any} c @returns {any} */
export function transferDraftOf(c) {
  return stateOf(c)?.menu?.transferDraft ?? null;
}

/** @param {any} c @returns {any} */
export function inputStateOf(c) {
  return stateOf(c)?.input ?? null;
}

/**
 * Active pack id in host order: explicit session mirror, boot pack, live
 * session pack, then the registry default (Pack 1 in detached harnesses).
 * @param {any} c
 * @returns {number}
 */
export function packIdOf(c) {
  const direct = stateOf(c)?.session?.gamePackId;
  if (Number.isInteger(direct)) return direct;
  const boot = c?.ports?.gamePack ?? c?.runtime?.gamePack;
  if (boot && Number.isInteger(boot.id)) return boot.id;
  const live = sessionOf(c)?.gamePack;
  if (live && Number.isInteger(live.id)) return live.id;
  return activePackId();
}

/** Process-wide pack id for standalone helper exports. @returns {number} */
export function activePackId() {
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
export function ownerOf(c, key) {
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
export function laneFn(c, name) {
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
export function callApi(c, name, ...args) {
  const fn = laneFn(c, name);
  return fn ? fn(...args) : null;
}

/** @param {any} c @param {() => void} fn @returns {any} */
export function addCleanupFn(c, fn) {
  return typeof c?.addCleanup === 'function' ? c.addCleanup(fn) : null;
}

/**
 * Resolve the host document from boot handles, then the global.
 * @param {any} c
 * @returns {any}
 */
export function docOf(c) {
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
export function winOf(c) {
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
export function domElementOf(c, key, id) {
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
export function snapshotOf(session) {
  if (!session || typeof session.snapshot !== 'function') return null;
  try {
    return session.snapshot();
  } catch {
    /* expected: a halted session may reject snapshots */
    return null;
  }
}

/** @param {any} event @returns {void} */
export function preventDefaultEvent(event) {
  try {
    if (typeof event?.preventDefault === 'function') event.preventDefault();
  } catch {
    /* expected: a non-cancelable synthetic event */
  }
}

/** True when the `inspect` query flag is set (rebuild the inspector). */
export function inspectModeOn() {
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
export function policyOf(host) {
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
export function patchEnabledFor(host, id) {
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
export function firePatchFor(host, id, site, detail = null, visual = false) {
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
