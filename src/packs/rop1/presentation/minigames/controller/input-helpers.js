// @ts-check
/** Lock/dryer point-consumption helpers for the minigame controller. */
import { minigameKeyAction } from '../../../domain/minigames/input.js';

/** @param {any} ctl @param {any} bag */
export function promoteDryerQueuedKey(ctl, bag) {
  const { session, nativeNow, next } = bag;
  const curSnap = session.snapshot();
  const promotedAction = /** @type {any} */ (minigameKeyAction(1, next.event, curSnap));
  if (promotedAction?.kind === 'hold' || promotedAction?.kind === 'confirm') {
    ctl._nativeDryerPressRevision++;
  }
  if (!next.released && curSnap.popup === -1 && promotedAction?.kind === 'hold' && curSnap.holding === null) {
    // S13-02: start the promoted hold at the queued key-down, not the Render.
    const nowSample = nativeNow();
    const keyDownAtMs = Number.isFinite(next.dryerPressedAt)
      ? ctl._inputNow(nowSample) - (nowSample - next.dryerPressedAt)
      : ctl._inputNow(nowSample);
    session.dispatch({ type: 'press', index: curSnap.selected, atMs: keyDownAtMs });
    // Approved ROP1-B326 (S24-01): a keyboard hold has no pointer, so
    // no pointer lift ends it.
    ctl._dryerHoldPointerId = null;
  }
}

/** @param {any} ctl @param {any} bag */
export function lockArrowHoldOwnedByOther(ctl, bag) {
  const { patch, session, id } = bag;
  return patch.enabled('ROP1-B326') && session.snapshot().popup === -1
    && ctl._nativeLockReleased === false && ctl._lockHoldPointerId !== null
    && (ctl._nativeLockDirection !== null || ctl._pendingNativeLockPoint !== null)
    && id !== ctl._lockHoldPointerId;
}

/** @param {any} ctl @param {any} bag */
export function consumePreservedLockPoint(ctl, bag) {
  const { session, point, onNativeLockPoint } = bag;
  const hit = onNativeLockPoint(point);
  if (hit?.kind === 'up' || hit?.kind === 'down') {
    const idx = Number.isInteger(hit.index) ? hit.index : session.snapshot().selectedDigit;
    ctl._nativeLockDirection = hit.kind;
    ctl._nativeLockIndex = idx;
    session.dispatch({ type: 'digit', index: idx, dir: hit.kind });
    return;
  }
  ctl._nativeLockDirection = null;
  ctl._nativeLockIndex = null;
  if (hit?.kind === 'digit') {
    session.dispatch({ type: 'selectDigit', index: hit.index });
  } else if (hit?.kind === 'confirm') {
    // MiniGame_checkTouchPoint 0x537c4..0x53824 checks the confirm zone and tail-calls nBASE_KeyPressed(-5).
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', pointer: true });
  }
}

/** @param {any} ctl @param {any} bag */
export function consumeNormalLockPoint(ctl, bag) {
  const { session, point, onNativeLockPoint } = bag;
  const hit = onNativeLockPoint(point);
  if (hit?.kind === 'up' || hit?.kind === 'down') {
    // Approved ROP1-B326 (S24-01): the owner was decided at press
    // admission in queueNativeLockPoint and is not rewritten here, so
    // an UP delivered before this Render is never resurrected as a
    // stale owner. Only the direction and held wheel are installed.
    ctl._nativeLockDirection = hit.kind;
    // The wheel whose arrow started the hold. Native ReleaseTouch
    // repeats lock[lock[0]+1] at call time; Approved ROP1-B158 pins
    // the held wheel here instead.
    ctl._nativeLockIndex = Number.isInteger(hit.index)
      ? hit.index
      : session.snapshot().selectedDigit;
    session.dispatch({ type: 'digit', index: ctl._nativeLockIndex, dir: hit.kind });
    return;
  }
  ctl._nativeLockDirection = null;
  ctl._nativeLockIndex = null;
  // Approved ROP1-B326 (S24-01): a non-arrow touch (bezel / digit
  // select / confirm / outside) is not an arrow hold and must not
  // own the repeat gate; a resting finger stays lock-free.
  ctl._lockHoldPointerId = null;
  ctl._nativeLockReleased = true;
  if (hit?.kind === 'digit') session.dispatch({ type: 'selectDigit', index: hit.index });
  // MiniGame_checkTouchPoint 0x537c4..0x53824 checks the confirm
  // zone and tail-calls nBASE_KeyPressed(-5): the touch owns that key
  // press like a pointer, so it replaces a released latch instead of
  // queueing a fabricated held key behind the B45/B130 retentions.
  else if (hit?.kind === 'confirm') ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', pointer: true });
}

/** @param {any} ctl @param {any} bag */
export function isNativeLockRepeatInactive(ctl, bag) {
  const { nativeKeyRender, session } = bag;
  return !nativeKeyRender || ![4, 5, 6].includes(session.id)
    || ctl.destroyed || ctl.finished || !ctl.active;
}

/** @param {any} ctl @param {any} bag */
export function advanceNativeLockCounter(ctl, bag) {
  const { patch } = bag;
  // Approved ROP1-B46 (S14-06): the APK cycles -1..99 causing a five-render repeat gap; the port cycles 0..99 for an even four-render repeat.
  if (patch.enabled('ROP1-B46')) {
    if (ctl._nativeLockCounter === 99) patch.fired('ROP1-B46', 'lock.repeat.counterCycle', { next: 0 });
    ctl._nativeLockCounter = ctl._nativeLockCounter < 99 ? ctl._nativeLockCounter + 1 : 0;
    return;
  }
  // Strict original MiniGame_Render 0x54d88 / Lock_set_LockFrm 0x52bf8 cycle -1..99.
  ctl._nativeLockCounter = ctl._nativeLockCounter < 99 ? ctl._nativeLockCounter + 1 : -1;
}

/** @param {any} ctl @param {any} bag */
export function dispatchNativeLockRepeat(ctl, bag) {
  const { session, snap, patch } = bag;
  // Approved ROP1-B158 (S14-01): the APK repeats lock[lock[0]+1] using the wheel selected at repeat time even after a LEFT/RIGHT selection change; the port keeps repeating the wheel whose arrow started the hold.
  // ReleaseTouch writes only the digit byte (0x52b38), so the repeat
  // must not re-select the held wheel over a keyboard selection change.
  // Do not repaint: native draws before repeating.
  const pinnedWheel = patch.enabled('ROP1-B158');
  const repeatIndex = pinnedWheel ? ctl._nativeLockIndex : snap.selectedDigit;
  if (snap.popup !== -1) {
    // Strict ROP1-B04: native ReleaseTouch 0x52b38 still writes the
    // digit byte behind a popup; use the throw-free native write.
    session.repeatNativeLockDigit(repeatIndex, ctl._nativeLockDirection);
    return;
  }
  if (pinnedWheel) patch.fired('ROP1-B158', 'lock.repeat.pinnedWheel', { digit: repeatIndex });
  session.dispatch({ type: 'digit', index: repeatIndex, dir: ctl._nativeLockDirection, keepSelection: pinnedWheel });
}

/** @param {any} ctl @param {any} bag */
export function consumeFrameTailInput(ctl, bag) {
  const { session, nativeKeyRender, nativeDryerInput } = bag;
  if (nativeKeyRender && session.id === 3 && ctl._consumeNativeSlatePoint()) return true;
  if (nativeKeyRender && session.id === 2 && ctl._consumeNativePuzzlePoint()) return true;
  if (nativeKeyRender && session.id >= 4 && ctl._consumeNativeLockPoint()) return true;
  if (nativeKeyRender && ctl._consumeNativeKey()) return true;
  if (nativeDryerInput && ctl._consumeNativeDryerKey()) return true;
  return false;
}
