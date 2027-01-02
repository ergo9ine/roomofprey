// @ts-check
/** Transparent hit-cell DOM handling shared by the minigame families. */
import {
  WALL_LOGICAL_H,
  WALL_LOGICAL_W,
} from '../../../domain/minigames/wall.js';
import {
  safe,
  holdPointerId,
  isPrimaryPointerEvent,
  inputLive,
  nowClock,
  el,
  pct,
} from './shared.js';
import { isPack1PointerClick } from './frame-adapter.js';

/**
 * @param {any} rt
 * @returns {any}
 */
export function cellNativeFlags(rt) {
  const lock = rt.ctl.nativeKeyRender && rt.session.id >= 4;
  const slate = rt.ctl.nativeKeyRender && rt.session.id === 3;
  const puzzle = rt.ctl.nativeKeyRender && rt.session.id === 2;
  const dryer = rt.ctl.nativeDryerInput;
  return { lock, slate, puzzle, dryer, point: lock || slate || puzzle || dryer };
}

// Precedence order for native point queues (first matching flag wins).
export const CELL_POINT_KINDS = ['dryer', 'lock', 'slate', 'puzzle'];

/** v6 DOWN admission: a dropped DOWN is consumed without dispatch. */
/**
 * @param {any} rt
 * @param {any} spec
 * @param {any} state
 * @param {any} event
 * @returns {any}
 */
export function admitCellDown(rt, spec, state, event) {
  if (!(rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender)) return true;
  const admitted = rt.ctl.notePointerDown(event?.pointerId ?? 1,
    { x: spec.x + spec.w / 2, y: spec.y + spec.h / 2, event }).admitted;
  state.lastPointerDownAdmitted = admitted;
  if (admitted) return true;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  return false;
}

/**
 * @param {any} button
 * @param {any} event
 * @returns {any}
 */
export function captureCellPointer(button, event) {
  try {
    if (button.setPointerCapture && event.pointerId !== undefined) {
      try { button.setPointerCapture(event.pointerId); } catch { /* expected: capture is optional */ }
    }
  } catch { /* expected: pointer capture is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} kind
 * @returns {any}
 */
export function queueCellPoint(rt, event, kind) {
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1, as in the gesture gate).
  safe(rt, () => {
    if (kind === 'dryer') rt.ctl.queueNativeDryerPoint(p, holdPointerId(rt, event));
    else if (kind === 'lock') rt.ctl.queueNativeLockPoint(p, holdPointerId(rt, event));
    else if (kind === 'slate') rt.ctl.queueNativeSlatePoint(p);
    else rt.ctl.queueNativePuzzlePoint(p);
  });
}

/**
 * @param {any} rt
 * @param {any} button
 * @param {any} spec
 * @param {any} state
 * @param {any} event
 * @returns {any}
 */
export function cellPointerDown(rt, button, spec, state, event) {
  if (!isPrimaryPointerEvent(event) || !inputLive(rt)) return;
  const flags = cellNativeFlags(rt);
  // v6 DOWN admission (shared gate): a dropped DOWN (third finger,
  // or a secondary DOWN with no open gesture) is consumed without
  // dispatch; stale-gesture UPs flush inside notePointerDown.
  if (!admitCellDown(rt, spec, state, event)) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  // onTap cells track too: their DOWN occupies a gesture slot (their UP
  // untracks at the shadow listener), so a dropped DOWN's click is dead.
  // Track-only DOWNs never arm the trailing-click guard below.
  const trackOnlyDown = spec.onTap && !(spec.onDown || spec.holdStartOnly || flags.point);
  if (!trackOnlyDown) state.lastPointerDownAt = nowClock();
  captureCellPointer(button, event);
  const nativeKind = CELL_POINT_KINDS.find((/** @type {any} */ kind) => flags[kind]);
  if (nativeKind) {
    queueCellPoint(rt, event, nativeKind);
    return;
  }
  if (spec.onDown) safe(rt, spec.onDown);
  else if (spec.holdStartOnly) safe(rt, () => spec.holdStartOnly());
}

/**
 * @param {any} rt
 * @param {any} spec
 * @param {any} state
 * @param {any} event
 * @returns {any}
 */
export function cellClick(rt, spec, state, event) {
  const ctl = rt.ctl;
  if (!inputLive(rt)) return;
  const nativePointCell = ctl.nativeDryerInput || (ctl.nativeKeyRender && rt.session.id >= 2);
  // A DOWN the gate dropped owns no gesture: its trailing click is
  // consumed too (clicks without any DOWN stay live for keyboard).
  if ((ctl.nativeDryerInput || ctl.nativeKeyRender) && !state.lastPointerDownAdmitted && event.detail !== 0) {
    state.lastPointerDownAdmitted = true;
    return;
  }
  if (nativePointCell) {
    // S14-V01: in native pack-1 mode a pointer-generated click must never
    // activate a native point cell. Trailing clicks from dismissing a popup
    // or re-laying out cells under the finger are ignored; detail 0 remains
    // the independent keyboard/programmatic accessibility activation.
    if (isPack1PointerClick(rt, event)) return;
  } else if (nowClock() - state.lastPointerDownAt < 750) return;
  safe(rt, spec.onTap);
}

/**
 * @param {any} rt
 * @param {any} spec
 * @param {any} hold
 * @param {any} nativeLockCell
 * @param {any} event
 * @returns {any}
 */
export function cellPointerUp(rt, spec, hold, nativeLockCell, event) {
  if (!isPrimaryPointerEvent(event)) return;
  safe(rt, () => {
    if (nativeLockCell) {
      rt.ctl.pointerUp(holdPointerId(rt, event), { event });
      return;
    }
    // The cell and shadow both observe the same bubbling event.
    // Pack1 records one OK-release timestamp even without a hold.
    if (rt.ctl.nativeDryerInput && hold?.onUp) rt.nativeDryerPointerUps.add(event);
    if (hold && hold.onUp) hold.onUp(event);
    if (spec.onUp) spec.onUp(event);
  });
}

/**
 * @param {any} rt
 * @param {any} hold
 * @param {any} nativeLockCell
 * @returns {any}
 */
export function cellPointerCancel(rt, hold, nativeLockCell) {
  safe(rt, () => {
    if (nativeLockCell) {
      rt.ctl.releaseNativeLockPoint(); return;
    }
    if (hold && hold.onCancel) hold.onCancel();
  });
}

/**
 * @param {any} rt
 * @param {any} spec
 * @returns {any}
 */
export function addCell(rt, spec) {
  const { x, y, w, h, label, legacyText, extraClass, onDown, onTap, onUp, hold, holdStartOnly } = spec;
  // mg-btn keeps the frozen mounted-view query hooks; mg-cell makes the
  // cell transparent and absolutely positioned over the picture.
  const b = el('button', `mg-btn mg-cell mg-legacy${extraClass ? ` ${extraClass}` : ''}`, '');
  b.type = 'button';
  b.textContent = legacyText ?? '';
  if (label && typeof b.setAttribute === 'function') {
    b.setAttribute('aria-label', label);
  }
  b.style.left = pct(x, WALL_LOGICAL_W);
  b.style.top = pct(y, WALL_LOGICAL_H);
  b.style.width = pct(w, WALL_LOGICAL_W);
  b.style.height = pct(h, WALL_LOGICAL_H);
  // Suppress the synthetic click that follows a real pointerdown so a
  // tap dispatches exactly once (fake-DOM .click() has no preceding
  // pointerdown and always runs).
  const state = { lastPointerDownAt: Number.NEGATIVE_INFINITY, lastPointerDownAdmitted: true };
  const flags = cellNativeFlags(rt);
  if (onDown || holdStartOnly || flags.point || onTap) {
    b.addEventListener('pointerdown', (/** @type {any} */ event) => cellPointerDown(rt, b, spec, state, event), { signal: rt.signal });
  }
  if (onTap) {
    b.addEventListener('click', (/** @type {any} */ event) => cellClick(rt, spec, state, event), { signal: rt.signal });
  }
  if (onUp || hold || flags.lock) {
    b.addEventListener('pointerup', (/** @type {any} */ event) => cellPointerUp(rt, spec, hold, flags.lock, event), { signal: rt.signal });
    b.addEventListener('pointercancel', () => cellPointerCancel(rt, hold, flags.lock), { signal: rt.signal });
  }
  rt.hit.append(b);
  return b;
}
