// @ts-check
/** Leaf helpers for the minigame view: patch policy, DOM primitives, clocks and focus. */
import { applyMagentaKey } from '../../../domain/minigames/compose.js';
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import {
  instructionFor,
  controlTextFor,
  successTextFor,
  failureTextFor,
} from '../index.js';

/** Resolve one mount's Pack 1 PatchPolicy (explicit deps win over the active store). */
/**
 * @param {any} deps
 * @returns {any}
 */
export function resolveViewPolicy(deps) {
  return deps?.patchPolicy ?? getActivePatchPolicy();
}

/** Structured telemetry only while the approved patch is enabled at this site. */
/**
 * @param {any} policy
 * @param {any} id
 * @param {any} site
 * @param {any} detail
 * @returns {any}
 */
export function notePatchFired(policy, id, site, detail = null) {
  if (!policy?.isEnabled?.(id)) return;
  if (typeof policy.patchFired === 'function') policy.patchFired({ id, site, detail });
}

/**
 * @param {any} tag
 * @param {any} cls
 * @param {any} [text]
 * @returns {any}
 */
export function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * @param {any} session
 * @param {any} policy
 * @returns {any}
 */
export function popupLine(session, policy = null) {
  if (session.popup === 0) return `${instructionFor(session.id, policy)} / ${controlTextFor(session.id, policy)}`;
  if (session.popup === 2) return successTextFor(session.id, policy);
  if (session.popup === 3) return failureTextFor(session.id, policy);
  return controlTextFor(session.id, policy);
}

/**
 * @param {any} img
 * @returns {any}
 */
export function rasterize(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = /** @type {any} */ (canvas.getContext('2d'));
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyMagentaKey(data.data); // native RGB565 rule; no-op when alpha already keyed
  return { w: canvas.width, h: canvas.height, data: data.data };
}

/**
 * @param {any} url
 * @returns {any}
 */
export function loadImage(url) {
  return new Promise((/** @type {any} */ resolve, /** @type {any} */ reject) => {
    const img = new globalThis.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`minigame view: art failed ${url}`));
    img.src = url;
  });
}

/** Pct helper: native logical rect -> CSS % over the 240x400 frame. */
/**
 * @param {any} v
 * @param {any} base
 * @returns {any}
 */
export function pct(v, base) {
  return `${(v / base) * 100}%`;
}

/**
 * @returns {any}
 */
export function createEmptySlateState() {
  return { loaded: false, failed: false, base: null, layers: [], frames: [], boxes: [], cancel: null, bg: null, lastKey: '' };
}

// FACT 4 (mirrors isPrimaryPointerButton in src/app.js): native MotionEvent
// has no right/middle mouse-button analogue, so non-primary presses and
// their matching releases are dropped (unit-test plain events omit button).
/**
 * @param {any} event
 * @returns {any}
 */
export function isPrimaryPointerEvent(event) {
  return event?.button == null || event.button === 0;
}

/**
 * @returns {any}
 */
export function nowClock() {
  try {
    if (typeof globalThis.performance?.now === 'function') return globalThis.performance.now();
  } catch { /* expected: clock sampling is best-effort */ }
  return Date.now();
}

/**
 * @param {any} rt
 * @param {any} fn
 * @returns {any}
 */
export function safe(rt, fn) {
  try {
    fn();
  } catch (err) {
    rt.note.textContent = `오류: ${(/** @type {any} */ (err)).message}`;
  }
}

/**
 * Host-pause gate: while the controller is inactive (host pause button
 * or hidden tab), every view input silently no-ops — no dispatch, no
 * paint, no error banner. Distinct from popup timerRunning=false
 * (instructions/results), which still allows confirms while active.
 */
/**
 * @param {any} rt
 * @returns {any}
 */
export function inputLive(rt) {
  return rt.ctl.ready && rt.nativeArtPublished && rt.ctl.active === true && !rt.ctl.destroyed && !rt.exited && !rt.signal.aborted
    && (!(rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender)
      || (rt.deps.hostInputLive ? rt.deps.hostInputLive() : globalThis.document?.hidden !== true));
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function holdPointerId(rt, event) {
  // Approved ROP1-B326 (S24-01): forward the real finger id only while the
  // patch is enabled; native KeyReleased carries no identity, so
  // 'strict-original' normalizes every lift to id 1 and any finger ends the
  // active hold.
  const id = event?.pointerId ?? 1;
  if (id === 1) return id;
  const policy = resolveViewPolicy(rt.deps);
  if (!policy.isEnabled('ROP1-B326')) return 1;
  notePatchFired(policy, 'ROP1-B326', 'minigame.holdOwner', Object.freeze({ pointerId: id }));
  return id;
}

// Deliberate focus transfer so keyboard works on entry even when focus
// stayed outside the panel (e.g. canvas). Only on phase build, never on
// every paint; best-effort, never breaks mount.
/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function focusForPhase(rt, snap) {
  try {
    const active = globalThis.document?.activeElement ?? null;
    const inside = active && rt.shadow.contains
      && typeof rt.shadow.contains === 'function'
      && rt.shadow.contains(active);
    if (snap.popup !== -1) {
      if (!rt.confirmBtn.disabled && !inside && typeof rt.confirmBtn.focus === 'function') {
        rt.confirmBtn.focus({ preventScroll: true });
      }
      return;
    }
    if (rt.session.id === 0 && rt.refs?.kind === 'wall') {
      const target = rt.refs.btns[snap.selected];
      if (target && !inside && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    }
  } catch { /* expected: host focus is best-effort */ }
}

/**
 * @param {any} snap
 * @param {any} cell
 * @returns {any}
 */
export function tileLegacy(snap, cell) {
  const v = snap.board?.[cell];
  if (v === undefined) return '';
  return v === 99 ? '빈칸' : String(v);
}
