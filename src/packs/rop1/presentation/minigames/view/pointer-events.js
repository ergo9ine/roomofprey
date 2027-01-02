// @ts-check
/** Stable-root and frame pointer wiring for minigame input. */
import { puzzleHitFromPoint } from '../../../domain/minigames/puzzle.js';
import { lockHitFromPoint } from '../../../domain/minigames/lock.js';
import {
  safe,
  holdPointerId,
  isPrimaryPointerEvent,
  inputLive,
} from './shared.js';
import { viewSteamHitFromPoint } from './hit-points.js';
import { wallPointFromEvent } from './wall-view.js';
import {
  slateMoveToFinger,
  slatePointAction,
} from './slate-view.js';

// Shared DOWN admission: validated frame points note (and flush stale
// gestures inside the controller); a null point is untrackable.
/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
export function noteFrameDown(rt, event, p) {
  if (!p) return false;
  try {
    return rt.ctl.notePointerDown(event?.pointerId,
      { x: p.x, y: p.y, event }).admitted;
  } catch { return false; }
}

// S14-01: find the button ancestor that owns a pointer target.
/**
 * @param {any} target
 * @returns {any}
 */
export function buttonAncestorOf(target) {
  let node = target ?? null;
  for (let depth = 0; node && depth < 8; depth += 1) {
    if (node.tagName === 'BUTTON') return node;
    node = node.parentNode ?? null;
  }
  return null;
}

// S14-01/S13-V01: true only for the top-band .mg-ghost buttons of native ID2..6 (S13-V01 adds ID1 Dry).
/**
 * @param {any} target
 * @returns {any}
 */
export function isGhostButtonTarget(target) {
  const button = buttonAncestorOf(target);
  if (!button) return false;
  return String(button.className ?? '').split(/\s+/).includes('mg-ghost');
}

// S14-01: pack-1 ghost-strip buttons are frame points, not native cells.
// Pack1 native puzzle/slate/lock: the top-band .mg-ghost strips are
// port-only a11y/route controls with no APK counterpart. The original
// delivers their touches like any other frame point:
// MainFrame_setTouchPointTime 0x4e158..0x4e164 stores the first DOWN of a
// frame (the rest are dropped while _tPointX > 0) and
// MiniGame_checkTouchPoint 0x53040 consumes it at Render, clearing the
// ID4..6 direction byte lock[6] on a point outside the picture
// (0x53424..0x53448). A press on the strip must therefore queue a raw
// point instead of being swallowed by the button.
/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} target
 * @returns {any}
 */
export function isGhostStripTouch(rt, snap, target) {
  const active = (rt.ctl.nativeKeyRender && snap.id >= 2) || (rt.ctl.nativeDryerInput && snap.id === 1);
  return active && isGhostButtonTarget(target);
}

/**
 * @param {any} target
 * @param {any} frame
 * @returns {any}
 */
export function isCellOwnedTarget(target, frame) {
  return Boolean(target && target !== frame
    && (target.tagName === 'BUTTON'
      || (typeof target.closest === 'function' && target.closest('button'))));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
export function queueNativePuzzleDown(rt, event, p) {
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (!noteFrameDown(rt, event, p)) return;
  safe(rt, () => rt.ctl.queueNativePuzzlePoint(p));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
export function queueNativeLockDown(rt, event, p) {
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (!noteFrameDown(rt, event, p)) return;
  // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
  safe(rt, () => rt.ctl.queueNativeLockPoint(p, holdPointerId(rt, event)));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
export function steamDown(rt, event, p) {
  // Host tracking precedes the guest XY gate: every admitted DOWN
  // reaches it, including points outside the picture.
  if (rt.ctl.nativeDryerInput) {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
    if (noteFrameDown(rt, event, p)) safe(rt, () => rt.ctl.queueNativeDryerPoint(p, holdPointerId(rt, event)));
    return;
  }
  const index = viewSteamHitFromPoint(rt, p.x, p.y);
  if (index === null) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  safe(rt, () => { try { rt.ctl.press(index); } catch { /* expected: guards stop the press */ } });
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
export function puzzleDown(rt, event, p) {
  const hitRes = puzzleHitFromPoint(p.x, p.y);
  if (!hitRes) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  safe(rt, () => {
    if (hitRes.kind === 'cell') {
      rt.session.dispatch({ type: 'move', cell: hitRes.cell });
      rt.ctl.sync();
    } else {
      rt.ctl.confirm();
    }
  });
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
export function lockDown(rt, event, p) {
  const hitRes = lockHitFromPoint(p.x, p.y, rt.session.snapshot().selectedDigit ?? 0);
  if (!hitRes) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  safe(rt, () => {
    if (hitRes.kind === 'confirm') rt.ctl.confirm();
    else if (hitRes.kind === 'digit') {
      rt.session.dispatch({ type: 'selectDigit', index: hitRes.index });
      rt.ctl.sync();
    } else {
      // Frame tap: single step, no hold window (cells own holds).
      rt.session.dispatch({ type: 'digit', index: hitRes.index, dir: hitRes.kind });
      rt.ctl.sync();
    }
  });
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function popupNativeDown(rt, event) {
  if (rt.ctl.nativeDryerInput) {
    const p = rt.pointFromFrameEvent(event);
    // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
    if (p && noteFrameDown(rt, event, p)) rt.ctl.queueNativeDryerPoint(p, holdPointerId(rt, event));
  } else if (rt.session.id === 3 && rt.ctl.nativeKeyRender) {
    const p = rt.pointFromFrameEvent(event);
    if (p && noteFrameDown(rt, event, p)) rt.ctl.queueNativeSlatePoint(p);
  } else if (rt.session.id === 2 && rt.ctl.nativeKeyRender) {
    const p = rt.pointFromFrameEvent(event);
    if (p && noteFrameDown(rt, event, p)) rt.ctl.queueNativePuzzlePoint(p);
  } else if (rt.session.id >= 4 && rt.ctl.nativeKeyRender) {
    const p = rt.pointFromFrameEvent(event);
    // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
    if (p && noteFrameDown(rt, event, p)) rt.ctl.queueNativeLockPoint(p, holdPointerId(rt, event));
  } else {
    // Popup consumes like OK (no hit, no visual push).
    rt.ctl.confirm();
  }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function rootPopupDown(rt, event) {
  // MiniGame_checkTouchPoint 0x53064..0x53088 tests popup before
  // coordinates. Native-mode ghost buttons must use the same raw
  // point queue; their physical click is already suppressed.
  const target = event?.target ?? null;
  if (!rt.pack1NativeTouchCoordinates && target && (target.tagName === 'BUTTON'
    || (typeof target.closest === 'function' && target.closest('button')))) {
    return;
  }
  if (typeof event.preventDefault === 'function') event.preventDefault();
  safe(rt, () => popupNativeDown(rt, event));
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function rootWallDown(rt, event) {
  const p = wallPointFromEvent(rt, rt.wall.canvas, event);
  if (!p) return;
  const target = event?.target;
  const button = target?.tagName === 'BUTTON' ? target : target?.closest?.('button');
  if (button) rt.nativeWallPointerClicks.add(button);
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (!noteFrameDown(rt, event, p)) return;
  safe(rt, () => rt.ctl.queueNativeWallPoint(p));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} snap
 * @returns {any}
 */
export function rootSlateDown(rt, event, snap) {
  const target = event?.target;
  if (target?.tagName === 'BUTTON' || target?.closest?.('button')) {
    // S14-01: the top-band ghost strip is a frame point, not a native cell.
    if (!isGhostStripTouch(rt, snap, target)) return;
  }
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (noteFrameDown(rt, event, p)) safe(rt, () => rt.ctl.queueNativeSlatePoint(p));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} snap
 * @returns {any}
 */
export function rootFamilyDown(rt, event, snap) {
  const target = event?.target ?? null;
  // S14-01: a ghost-strip target is a frame point, not a cell-owned press.
  if (isCellOwnedTarget(target, rt.frame) && !isGhostStripTouch(rt, snap, target)) {
    return; // cell-owned press already dispatched exactly once
  }
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  if (snap.id === 2 && rt.ctl.nativeKeyRender) return queueNativePuzzleDown(rt, event, p);
  if (snap.id >= 4 && rt.ctl.nativeKeyRender) return queueNativeLockDown(rt, event, p);
  if (snap.id === 1) return steamDown(rt, event, p);
  if (snap.id === 2) return puzzleDown(rt, event, p);
  if (snap.id >= 4) return lockDown(rt, event, p);
  return undefined;
}

// ANY pointerdown on the frame during popup 0/2/3 confirms
// (MiniGame_checkTouchPoint 0x53064..0x53088). In interaction the tap
// routes per family (wall stage + slate canvas own theirs; steam/
// puzzle/lock re-derive the native zone for taps between cells).
/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleRootPointerDown(rt, event) {
  if (!isPrimaryPointerEvent(event) || !inputLive(rt)) return;
  const snap = rt.session.snapshot();
  if (snap.id === 0 && rt.ctl.nativeKeyRender && rt.wall) {
    rootWallDown(rt, event);
    return;
  }
  if (snap.popup !== -1) {
    rootPopupDown(rt, event);
    return;
  }
  if (snap.id === 3 && rt.ctl.nativeKeyRender) {
    rootSlateDown(rt, event, snap);
    return;
  }
  if (snap.id === 0 || snap.id === 3) return; // legacy stage/canvas own it
  rootFamilyDown(rt, event, snap);
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleRootPointerUp(rt, event) {
  if (!isPrimaryPointerEvent(event)) return;
  if (rt.ctl.nativeDryerInput && rt.nativeDryerPointerUps.has(event)) return;
  if (rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender) {
    // v6 tracked-only UP (197@0x72-0xb2): steam releases with grace,
    // lock ends its hold, other families only untrack. Bare UPs
    // (never tracked, or lifted after a flush cleared tracking) die
    // here without an event.
    safe(rt, () => rt.ctl.pointerUp(holdPointerId(rt, event), { event }));
    return;
  }
  if (rt.session.id !== 1 || rt.session.snapshot().holding === null) return;
  if (inputLive(rt)) safe(rt, () => rt.ctl.release());
  else safe(rt, () => rt.ctl.cancelPress());
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function handleRootPointerCancel(rt) {
  if (rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender) {
    // v6 ACTION_CANCEL runs cancelActiveTouches (181): UP(20) per
    // tracked id in ascending order; an untracked cancel is silent.
    safe(rt, () => rt.ctl.pointerCancel());
    return;
  }
  if (rt.session.id !== 1) return;
  // Legacy cancel stays cleanup, allowed even while paused.
  if (rt.session.snapshot().holding === null) return;
  safe(rt, () => rt.ctl.cancelPress());
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function endSlateDrag(rt) {
  rt.slateDrag = null;
}

// Native slate accepts one press point per Render and ignores motion.
// Legacy mounts retain their absolute drag behavior.
/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleFramePointerMove(rt, event) {
  if (rt.session.id === 3 && rt.ctl.nativeKeyRender) return;
  if (!rt.slateDrag || !inputLive(rt)) return;
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  safe(rt, () => {
    const snap = rt.session.snapshot();
    if (snap.id !== 3 || snap.popup !== -1) return;
    slateMoveToFinger(rt, p, snap);
  });
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleFramePointerDown(rt, event) {
  if (!isPrimaryPointerEvent(event)) return;
  if (rt.session.snapshot().id !== 3) return;
  if (rt.ctl.nativeKeyRender) {
    // Native points belong to the root: the sibling hit layer covers
    // the canvas and also receives inclusive selector endpoint pixels.
    return;
  }
  try {
    if (rt.frame.setPointerCapture && event.pointerId !== undefined) {
      try { rt.frame.setPointerCapture(event.pointerId); } catch { /* expected: capture is optional */ }
    }
  } catch { /* expected: pointer capture is best-effort */ }
  rt.slateDrag = true;
  // Slate picture taps position absolutely (cells own boxes/cancel).
  if (!inputLive(rt)) return;
  if (isCellOwnedTarget(event?.target ?? null, rt.frame)) return;
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  safe(rt, () => slatePointAction(rt, p));
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleFramePointerUp(rt, event) {
  if (!isPrimaryPointerEvent(event)) return;
  endSlateDrag(rt);
}

// v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03)
// returns on focus loss with no guest event: a blur that leaves the
// document visible releases nothing and pauses nothing (genuine
// cancels arrive as real pointercancel events). Key latches never
// release on blur in a known DOM state (no dex word synthesizes a
// key event on focus loss; lambda188 drops hidden UPs); unknown
// states keep the legacy cleanup (harness compat).
/**
 * @param {any} rt
 * @returns {any}
 */
export function handleWindowBlur(rt) {
  if (rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput) {
    if (typeof globalThis.document !== 'undefined') return;
    if (!rt.signal.aborted && !rt.exited && !rt.ctl.destroyed) rt.ctl.routeKeyUp({ key: '' });
    return;
  }
  if (rt.session.id !== 1 || rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
  try {
    if (rt.session.snapshot().holding !== null) rt.ctl.cancelPress();
  } catch { /* expected: view may be finishing/destroyed */ }
}
