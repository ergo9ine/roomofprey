// @ts-check
/** Host-layout observation and ghost confirm/exit clicks for the minigame view. */
import { observeHostLayout } from '../../../../../ui/gesture-gate.js';
import { isPack1PointerClick } from './frame-adapter.js';
import {
  safe,
  inputLive,
} from './shared.js';
import {
  consumeNativeWallClick,
  wallConfirm,
} from './wall-view.js';

// Browser-adaptive: seed CURRENT geometry before the first pointer can
// arrive, then flush only on a real layout change (194 @0x3d070 cancels
// size changes on Android). No retained first-buffer geometry is used.
// The asset-backed loader keeps ready=false until every required image
// has decoded, so the observation must exist from mount and simply wait
// for a live controller instead of being skipped by _requireLive.
// GameSurface.onSizeChanged (194 @0x3d070) unconditionally runs
// cancelActiveTouches (181 @0x3cad0): UP(20) per tracked finger, clear
// tracking, close the gesture. observeHostLayout's owner is the visible
// surface: ID0's wall stage, otherwise the shared 240x400 frame.
/**
 * @param {any} rt
 * @returns {any}
 */
export function layoutOwner(rt) {
  return rt.session.id === 0 ? rt.wall?.canvas ?? null : rt.frame;
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function cancelOnViewSize(rt) {
  if (rt.ctl.destroyed || rt.ctl.finished || !rt.ctl.ready) return;
  const rect = layoutOwner(rt)?.getBoundingClientRect?.();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
  try {
    // The first live sample only records the size; later width/height
    // changes run cancelActiveTouches through the same path as a
    // pointercancel (a pure left/top move keeps the native surface size).
    rt.ctl.noteViewSize(rect.width, rect.height);
  } catch { /* expected: view may finish/destroy between guards */ }
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function sampleHostLayout(rt) {
  if (!rt.layout) return; // non-native families have no view-size contract
  rt.layout.sample();
  cancelOnViewSize(rt);
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function attachLayoutObserver(rt) {
  // Sample the visible surface and run the native size flush (194 @0x3d070
  // -> 181 @0x3cad0). Install it at WINDOW capture so it runs before every
  // host input owner: src/app.js admits pointers in a document-capture
  // boundary (and the busy-frame queue admits at the same level). Android
  // delivers onSizeChanged outside onTouchEvent, so a resize observed on a
  // pointer event cancels the OLD gesture and the same DOWN then opens a
  // fresh tracked one. Sampling only on the view's shadow capture runs AFTER
  // that admission: the flush cancels the just-admitted id while the gate's
  // per-event cache still queues its point, so the real UP is untracked and
  // a Dry hold never releases.
  try {
    if (rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender) {
      rt.layout = observeHostLayout(() => layoutOwner(rt), () => cancelOnViewSize(rt), { signal: rt.signal });
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
        globalThis.window?.addEventListener?.(type, () => sampleHostLayout(rt), { capture: true, signal: rt.signal });
      }
      // Fallback for owners that deliver straight into the view without a
      // window phase (unit doubles): same sample, already a no-op when the
      // window capture observed this event.
      rt.shadow.addEventListener('pointerdown', () => sampleHostLayout(rt), { capture: true, signal: rt.signal });
      rt.shadow.addEventListener('pointermove', () => sampleHostLayout(rt), { capture: true, signal: rt.signal });
    }
  } catch { /* expected: layout observer is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleConfirmClick(rt, event) {
  if (isPack1PointerClick(rt, event)) return;
  safe(rt, () => {
    if (!inputLive(rt)) return; // host-paused: silent no-op
    if (rt.session.id === 0 && rt.ctl.nativeKeyRender && consumeNativeWallClick(rt, rt.confirmBtn, event)) return;
    // ID0 confirm doubles as the OK/hit key: route through the visual
    // push so capped hits still restart the hammer. Other families keep
    // the plain controller confirm. (No pointerdown double: presses on
    // buttons skip the frame ANY-confirm above, so this click is the
    // single confirm of the gesture.)
    if (rt.session.id === 0 && rt.wall) wallConfirm(rt);
    else rt.ctl.confirm();
  });
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleExitClick(rt, event) {
  if (isPack1PointerClick(rt, event)) return;
  safe(rt, () => {
    if (!inputLive(rt)) return; // host-paused: silent no-op
    rt.ctl.exit();
  });
}
