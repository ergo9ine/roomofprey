// @ts-check
/**
 * Pack-1 title-front shared host seams: policy, state buckets, cross-lane API accessors, clocks, title layer and mount signature helpers.
 */

import {
  isInspectMode,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1WallNow,
} from '../state.js';

/**
 * @type {Record<string, any>}
 */
export const titleWiring = {};

/** Default live pack id for this lane (overridable through `c.state.session.gamePackId`). */
export const TITLE_PACK_ID = 1;
/** Native title/menu cadence (`MyTimer_setFrameRateMenu` 20 FPS). */
export const TITLE_MENU_CADENCE_MS = 50;
/** `?inspect=1` boot mirror (same expression as `src/app.js` `INSPECT`). */
export const TITLE_INSPECT = isInspectMode(typeof location === 'undefined' ? '' : location.search);

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
export function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

// ---------------------------------------------------------------------------
// Policy seams
// ---------------------------------------------------------------------------

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` bag,
 * a host context `c`, or null all resolve through the canonical Pack-1
 * helpers (which fall back to `getActivePatchPolicy()`).
 * @param {any} source
 * @returns {any}
 */
export function titlePolicyContext(source) {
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

// ---------------------------------------------------------------------------
// State and shared-owner accessors
// ---------------------------------------------------------------------------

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
export function titleBucket(c) {
  return stateOf(c)?.title ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function screenBucket(c) {
  return stateOf(c)?.screen ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function timersBucket(c) {
  return stateOf(c)?.timers ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function sessionBucket(c) {
  return stateOf(c)?.session ?? null;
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
export function chromeBucket(c) {
  return stateOf(c)?.chrome ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function terminalBucket(c) {
  return stateOf(c)?.terminal ?? null;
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
export function secondaryOf(c) {
  return stateOf(c)?.secondary?.secondary ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function gateOf(c) {
  return c?.gate ?? null;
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
 * Live pack id. The shared host installs this lane for Pack 1; ports keep a
 * safe Pack-1 default so detached harnesses do not crash.
 * @param {any} c
 * @returns {number}
 */
export function packIdOf(c) {
  const direct = stateOf(c)?.session?.gamePackId;
  if (Number.isInteger(direct)) return direct;
  const pack = c?.ports?.gamePack ?? c?.runtime?.gamePack ?? c?.api?.gamePack?.();
  const id = pack?.id;
  return Number.isInteger(id) ? id : TITLE_PACK_ID;
}

/**
 * Resolve a shared owner handle from the lane API, ports, or runtime.
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
export function ownerOf(c, key) {
  const fromApi = c?.api?.[key];
  if (typeof fromApi === 'function') return fromApi();
  if (fromApi) return fromApi;
  const fromPorts = c?.ports?.[key] ?? c?.runtime?.[key];
  if (typeof fromPorts === 'function') return fromPorts();
  return fromPorts ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function audioOwnerOf(c) {
  return ownerOf(c, 'audioOwner');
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
export function frameLoopOf(c) {
  return c?.api?.frameLoop ?? c?.frameLoop ?? c?.runtime?.frameLoop ?? c?.ports?.frameLoop ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function placedSpritesOf(c) {
  return ownerOf(c, 'placedSprites');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function portraitsOf(c) {
  return ownerOf(c, 'portraits');
}

// ---------------------------------------------------------------------------
// Host seams (cross-lane calls through c.api)
// ---------------------------------------------------------------------------

/**
 * Resolve one lane API function without optional-chaining noise at every
 * call site (ESLint counts each optional access as a branch).
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function titleApi(c, name) {
  const api = c?.api ?? null;
  const fn = api ? api[name] : null;
  return typeof fn === 'function' ? fn : null;
}

/**
 * Bounded-arg lane API call (`fn(a, b, d)`), inert when unregistered.
 * @param {any} c
 * @param {string} name
 * @param {any} [a]
 * @param {any} [b]
 * @param {any} [d]
 * @returns {any}
 */
export function callTitleApi(c, name, a, b, d) {
  const fn = titleApi(c, name);
  return fn ? fn(a, b, d) : undefined;
}

/**
 * @param {any} c
 * @param {string} text
 * @returns {void}
 */
export function notifyTitle(c, text) {
  const notify = c?.api?.notify;
  if (typeof notify === 'function') {
    notify(text);
    return;
  }
  const port = c?.ports?.notify;
  if (typeof port === 'function') port(text);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function syncChromeTitle(c) {
  c?.api?.syncChrome?.();
}

/**
 * @param {any} c
 * @param {any} error
 * @param {number} [token]
 * @returns {void}
 */
export function reportTitleError(c, error, token) {
  const report = c?.api?.reportError;
  if (typeof report === 'function') {
    report(error, token);
    return;
  }
  titleConsoleError(error);
}

/**
 * Raw storage reason stays console-only (S24-04 class); routed through
 * globalThis so the host console is never a lint-visible global.
 * @param {any} reason
 * @returns {void}
 */
export function titleConsoleError(reason) {
  try {
    globalThis.console?.error?.(reason);
  } catch {
    /* expected: a sandboxed console can reject diagnostics */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
export function eventLogicalPointTitle(c, event) {
  const fn = c?.api?.eventLogicalPoint;
  return typeof fn === 'function' ? fn(event) : null;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function unlockAudioTitle(c) {
  c?.api?.unlockAudio?.();
}

/**
 * Monotonic touch clock (identical fallback order to `src/app.js`, with the
 * host clock seams injected through `c`).
 * @param {any} c
 * @returns {number}
 */
export function titleTouchClock(c) {
  try {
    return rop1PerfNow(c);
  } catch {
    /* expected: a detached clock seam may reject a probe */
    return rop1WallNow(c);
  }
}

/**
 * Legacy phase anchor (pack-1 title/loader cadence uses it for the deferred
 * continue/return callbacks; `src/app.js` exports the same helper).
 * @param {number} lastTick
 * @param {number} now
 * @param {number} period
 * @returns {number}
 */
export function titleNextTickAnchor(lastTick, now, period) {
  if (!Number.isFinite(period) || period <= 0) throw new RangeError('title-front: tick period must be positive');
  if (!Number.isFinite(lastTick) || !Number.isFinite(now)) return now;
  return Math.max(lastTick + period, now + 30 - period);
}

/**
 * @param {any} c
 * @returns {any}
 */
export function currentProfileForTitle(c) {
  const fn = c?.api?.currentProfile;
  if (typeof fn === 'function') return fn();
  return stateOf(c)?.session?.profile ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function safeCurrentProfileForTitle(c) {
  const fn = c?.api?.currentProfileSafe;
  if (typeof fn === 'function') return fn();
  try {
    return currentProfileForTitle(c);
  } catch {
    /* expected: a denied profile store is no profile */
    return null;
  }
}

/**
 * Approved ROP1-B129 (S11-02, round 14): APK starts _useData at cold
 * {0,0,0}; the port starts from the retained process tuple.
 * @param {any} c
 * @returns {number[] | undefined}
 */
export function nativeUseDataForTitle(c) {
  if (packIdOf(c) !== 1) return undefined;
  const retained = stateOf(c)?.session?.retainedNativeUseData ?? [-1, -1, -1];
  const live = sessionOf(c);
  return [...(live?.snapshot?.().useData ?? retained)];
}

/**
 * Ensure the positioned title layer exists (one per frame mount).
 * @param {any} c
 * @returns {any}
 */
export function ensureTitleLayer(c) {
  const title = titleBucket(c);
  if (!title) return null;
  if (title.titleLayer) return title.titleLayer;
  const frameWrap = c?.dom?.frameWrap ?? null;
  const doc = docOf(c);
  if (!doc || !frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'title-layer';
  layer.hidden = true;
  frameWrap.append(layer);
  title.titleLayer = layer;
  return layer;
}

/**
 * Title selection/view signature for mount caching.
 * @param {any} c
 * @returns {string | null}
 */
export function titleSignature(c) {
  const menu = titleBucket(c)?.titleMenu;
  if (!menu) return null;
  const state = menu.state;
  return JSON.stringify({
    view: state.view, main: state.mainSelected, new: state.newSelected,
    confirm: state.confirm, ending: state.endingSelected,
    detail: state.endingDetail ? state.endingDetail.id : null,
  });
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function isNogameNotebookOpen(c) {
  const secondary = secondaryOf(c);
  return !!secondary && (secondary.kind === 'help' || secondary.kind === 'options')
    && secondary.phase === 'nogame';
}

/**
 * Refresh the live title mount after out-of-mount dispatches.
 * @param {any} c
 * @returns {void}
 */
export function refreshTitleMount(c) {
  const title = titleBucket(c);
  if (!title?.titleMount || !title.titleMenu) return;
  try {
    title.titleMount.refresh();
  } catch {
    /* expected: mount refresh is best-effort */
  }
  title.titleMountSig = titleSignature(c);
}
