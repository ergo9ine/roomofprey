// @ts-check
/** Keyboard routing and root listener wiring for the minigame view. */
import {
  wallKeyAction,
  wallMove,
  isButtonActivationKey,
} from '../../../domain/minigames/input.js';
import {
  inputLive,
  safe,
} from './shared.js';
import { wallConfirm } from './wall-view.js';
import {
  handleRootPointerDown,
  handleRootPointerUp,
  handleRootPointerCancel,
  handleFramePointerMove,
  handleFramePointerDown,
  handleFramePointerUp,
  endSlateDrag,
  handleWindowBlur,
} from './pointer-events.js';
import {
  handleConfirmClick,
  handleExitClick,
  attachLayoutObserver,
} from './layout-events.js';

// Phase-aware keyboard. Owned ID0 keys are consumed here; other
// families keep a local Enter->confirm path plus ID3-only Escape->exit
// (shadow only, never global). Returns true when this view consumed
// the event (caller stops propagation before the host bubble handler).
/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handlePanelKey(rt, event) {
  if (!event || rt.signal.aborted || rt.exited) return false;
  // Host-paused keys are not view input: propagate untouched (no moves,
  // hits, or confirms while the controller is inactive).
  if (!inputLive(rt)) return false;
  if ((/** @type {any} */ (event)).__mgOwned === true) return false; // capture already consumed
  if (rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput) return handleNativePanelKey(rt, event);
  if (rt.session.id !== 0) return handleFamilyPanelKey(rt, event);
  return handleWallPanelKey(rt, event);
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleNativePanelKey(rt, event) {
  const routed = rt.ctl.routeKeyEvent(event);
  if (routed.handled) event.preventDefault();
  return routed.handled;
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleFamilyPanelKey(rt, event) {
  const ctl = rt.ctl;
  const session = rt.session;
  // [audit-J1] Native key routing for minigames 1..6 (steam hold, slate
  // layer selects, lock 2/8/4/6, puzzle 1..9). Focused-button Enter/Space
  // keeps browser-native activation: never synthesize a second action.
  // ID0 must reach its wallConfirm path below: the generic controller
  // changes counters but cannot queue the view's hammer/debris/shake hit.
  if (!isButtonActivationKey(event)) {
    const routed = ctl.routeKeyEvent(event);
    if (routed?.handled) {
      event.preventDefault();
      return true;
    }
  }
  if (event.key === 'Enter' && !rt.confirmBtn.disabled) {
    event.preventDefault();
    rt.confirmBtn.click();
    return true;
  }
  if (event.key === 'Escape') {
    if (session.id === 3 && !rt.exitBtn.disabled) {
      event.preventDefault();
      rt.exitBtn.click();
      return true;
    }
    // Native no-op for IDs 1,2,4,5,6: consume, never room escape.
    event.preventDefault();
    return true;
  }
  return handleFamilyArrowKey(rt, event);
}

/** Arrow key -> direction name used by slate moves and lock digits. */
/**
 * @param {any} key
 * @returns {any}
 */
export function arrowDirection(key) {
  switch (key) {
    case 'ArrowUp': return 'up';
    case 'ArrowDown': return 'down';
    case 'ArrowLeft': return 'left';
    case 'ArrowRight': return 'right';
    default: return null;
  }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleFamilyArrowKey(rt, event) {
  const ctl = rt.ctl;
  const session = rt.session;
  // Slate arrows move the selected layer (1 unit per press).
  if (session.id === 3 && session.snapshot().popup === -1) {
    const dir = arrowDirection(event.key);
    if (dir) {
      event.preventDefault();
      safe(rt, () => {
        session.dispatch({ type: 'slateMove', direction: dir });
        ctl.sync();
      });
      return true;
    }
  }
  // Lock digits: up/down on the selected column, left/right select.
  if (session.id >= 4 && session.snapshot().popup === -1) {
    const dir = arrowDirection(event.key);
    if (dir === 'up' || dir === 'down') {
      event.preventDefault();
      safe(rt, () => {
        const cur = session.snapshot();
        session.dispatch({ type: 'digit', index: cur.selectedDigit, dir });
        ctl.sync();
      });
      return true;
    }
    if (dir === 'left' || dir === 'right') {
      event.preventDefault();
      safe(rt, () => {
        const cur = session.snapshot();
        let next = Math.min(2, cur.selectedDigit + 1);
        if (dir === 'left') next = Math.max(0, cur.selectedDigit - 1);
        session.dispatch({ type: 'selectDigit', index: next });
        ctl.sync();
      });
      return true;
    }
  }
  return false;
}

/**
 * @param {any} rt
 * @param {any} next
 * @returns {any}
 */
export function focusWallCell(rt, next) {
  try {
    const target = rt.refs?.kind === 'wall' ? rt.refs.btns[next] : null;
    if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
  } catch { /* expected: focus is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function handleWallPanelKey(rt, event) {
  const ctl = rt.ctl;
  const session = rt.session;
  const action = wallKeyAction(event);
  if (!action) return false;
  if (event.repeat && action.allowRepeat !== true) return false;
  // Focused wall/confirm buttons keep ordinary Enter/Space activation:
  // the pending click already selects+hits exactly once, so the panel
  // must not synthesize a second hit here.
  if (isButtonActivationKey(event)) return false;
  const snap = session.snapshot();
  if (snap.popup !== -1) {
    // popup 0/2/3: OK/5 and CLR/Escape all consume/acknowledge once.
    if (action.kind !== 'confirm' && action.kind !== 'cancel') return false;
    if (rt.confirmBtn.disabled) return false;
    event.preventDefault();
    safe(rt, () => { ctl.confirm(); });
    return true;
  }
  // Active ID0 (-1): arrows/digits move, OK/5 hits, CLR/Escape no-ops.
  if (action.kind === 'move') {
    event.preventDefault();
    safe(rt, () => {
      const cur = session.snapshot();
      if (cur.popup !== -1) return;
      const next = wallMove(cur.selected, /** @type {any} */ (action.direction));
      if (next !== cur.selected) {
        session.dispatch({ type: 'select', index: next });
        ctl.sync();
        focusWallCell(rt, next);
      }
    });
    return true;
  }
  if (action.kind === 'confirm') {
    event.preventDefault();
    safe(rt, () => {
      if (session.id === 0 && rt.wall) wallConfirm(rt);
      else ctl.confirm();
    });
    return true;
  }
  // Active CLR/cancel: native no-op, never room escape, never return.
  event.preventDefault();
  return true;
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function attachRootEvents(rt) {
  rt.shadow.addEventListener('pointerdown', (/** @type {any} */ event) => handleRootPointerDown(rt, event), { signal: rt.signal });
  rt.shadow.addEventListener('pointerup', (/** @type {any} */ event) => handleRootPointerUp(rt, event), { signal: rt.signal });
  rt.shadow.addEventListener('pointercancel', () => handleRootPointerCancel(rt), { signal: rt.signal });
  rt.frame.addEventListener('pointermove', (/** @type {any} */ event) => handleFramePointerMove(rt, event), { signal: rt.signal });
  rt.frame.addEventListener('pointerdown', (/** @type {any} */ event) => handleFramePointerDown(rt, event), { signal: rt.signal });
  rt.frame.addEventListener('pointerup', (/** @type {any} */ event) => handleFramePointerUp(rt, event), { signal: rt.signal });
  rt.frame.addEventListener('pointercancel', () => endSlateDrag(rt), { signal: rt.signal });
  rt.confirmBtn.addEventListener('click', (/** @type {any} */ event) => handleConfirmClick(rt, event), { signal: rt.signal });
  rt.exitBtn.addEventListener('click', (/** @type {any} */ event) => handleExitClick(rt, event), { signal: rt.signal });
  if (globalThis.window?.addEventListener) {
    globalThis.window.addEventListener('blur', () => handleWindowBlur(rt), { signal: rt.signal });
  }
  attachLayoutObserver(rt);
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function attachKeyboardEvents(rt) {
  rt.shadow.addEventListener('keydown', (/** @type {any} */ event) => {
    if (handlePanelKey(rt, event) && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  }, { signal: rt.signal });
  // [audit-J1] Key-up releases held actions (ID1 dryer heat: native
  // MiniGame_KeyReleased 0x53f20 records releasedAt + the 3000ms grace).
  rt.shadow.addEventListener('keyup', (/** @type {any} */ event) => {
    if (rt.ctl.routeKeyUp(event) && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  }, { signal: rt.signal });
  // ID0 legacy and opt-in native global ownership: the app shortcut is
  // registered before any mounted view and unconditionally preventDefaults
  // confirm keys (Enter/Space/5) even while mg is mounted, so a bubble
  // fallback can never win. Capture runs before that host bubble handler;
  // consuming + stopping owned ID0 keys here keeps entry/body confirms,
  // moves, and active-Escape no-op working with focus anywhere. Guards
  // (editable/modifier/composition) and focused-button Enter/Space native
  // activation are preserved inside handlePanelKey; unrelated keys and
  // legacy non-ID0 families propagate untouched. The opt-in native route
  // owns focused Enter/Space too, suppressing a default click bypass.
  if ((rt.session.id === 0 || rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput) && globalThis.document?.addEventListener) {
    globalThis.document.addEventListener('keydown', (/** @type {any} */ event) => {
      if (!event || rt.signal.aborted || rt.exited) return;
      if (handlePanelKey(rt, event)) {
        try {
          (/** @type {any} */ (event)).__mgOwned = true;
        } catch { /* expected: event marker is best-effort */ }
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
      }
    }, { signal: rt.signal, capture: true });
    globalThis.document.addEventListener('keyup', (/** @type {any} */ event) => {
      // Native KeyReleased clears a live pending key after focus moves;
      // v6 188 drops hidden/paused key UPs without changing the latch.
      if (!(rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput) || rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
      if (rt.ctl.routeKeyUp(event) && typeof event.stopPropagation === 'function') {
        event.stopPropagation();
      }
    }, { signal: rt.signal, capture: true });
  }
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function wireViewEvents(rt) {
  attachRootEvents(rt);
  attachKeyboardEvents(rt);
}
