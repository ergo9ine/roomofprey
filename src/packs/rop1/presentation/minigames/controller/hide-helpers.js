// @ts-check
/** App-hide clock/latch preservation helpers for the minigame controller. */
import { minigameKeyAction } from '../../../domain/minigames/input.js';

/** @param {any} ctl @param {any} bag */
export function adjustDryerClockOnHide(ctl, bag) {
  const { nativeDryerInput, signedDryerWallClock, nativeNow } = bag;
  if (!nativeDryerInput || !ctl.ready) return;
  const hideClock = nativeNow();
  ctl.nowMs = ctl._inputNow(hideClock);
  ctl._lastT = ctl._lastT === null || signedDryerWallClock
    ? hideClock : Math.max(ctl._lastT, hideClock);
  ctl._nativeAppHideAt = hideClock;
}

/** @param {any} ctl @param {any} bag */
export function releaseDryerHoldOnAppHide(ctl, bag) {
  const { session, patch } = bag;
  if (!patch.enabled('ROP1-B113')) return;
  const dryerSnap = session.snapshot();
  if (dryerSnap.popup === -1 && (dryerSnap.holding !== null || session.abandonedHold !== null)) {
    patch.fired('ROP1-B113', 'dryer.setActive.hideRelease', { cell: dryerSnap.holding?.index ?? null });
    ctl.release({ keyRelease: true, atMs: ctl.nowMs });
  }
}

/** @param {any} bag */
export function shouldPreservePopupKeyOnHide(bag) {
  const { sessionId, popup, popupAck, patch } = bag;
  const strictPopupLatch = [0, 1].includes(sessionId)
    ? !patch.enabled('ROP1-B113')
    : !patch.enabled('ROP1-B103');
  return [0, 2, 3].includes(popup) && (popupAck || strictPopupLatch);
}

/** @param {any} ctl @param {any} bag */
export function computePreserveOneShotKey(ctl, bag) {
  const { sessionId, popup, pendingAction, preservePopupKey, strictDryerLatch } = bag;
  // Approved ROP1-B224 (S13-01): a direction tap released before Render was already cleared by the APK key-up, so Hide drops the retained ID1 move; a still-held direction keeps the B113 latch.
  return ctl._pendingNativeKey !== null
    && (preservePopupKey
      || strictDryerLatch
      || (popup === -1 && (
        [0, 2, 4, 5, 6].includes(sessionId)
        || (sessionId === 1 && pendingAction?.kind !== 'hold'
          && !ctl._pendingNativeKeyReleased)
      )));
}

/** @param {any} keys @param {any} points */
export function nativeAppInputInactiveFor(keys, points) {
  return points.wall || points.dryer || keys.oneShotKey
    || points.puzzle || points.slate || keys.slateKey || points.lock;
}

/** @param {any} ctl @param {any} points */
export function clearUnpreservedNativePoints(ctl, points) {
  if (!points.slate) ctl._pendingNativeSlatePoint = null;
  if (!points.puzzle) ctl._pendingNativePuzzlePoint = null;
  if (!points.wall) ctl._pendingNativeWallPoint = null;
  if (!points.dryer) ctl._pendingNativeDryerPoint = null;
}

/** @param {any} ctl @param {any} bag */
export function chargeHiddenSpanOnShow(ctl, bag) {
  const { pairedAppShow, nativeDryerInput, nativeAppTimer, patch } = bag;
  if (pairedAppShow && nativeDryerInput) {
    // Approved ROP1-B379 (S18-01): the APK burns Dry steam grace/cooling across Hide/Show (wall clock, Dry struct untouched); the port pauses them by re-anchoring the frame clock here so the hidden span never enters nowMs and grace/cooling resume from their hide values. A tracked hold was already released with its pause stamp above. A backward Show sample never lowers the Hide high-water anchor (same Math.max floor as Hide and _frame), so a backward sample charges no time on the first resumed Process. The floor applies only to a paired Dryer app Hide/Show (appNotification true with a preceding app Hide in _nativeAppInactive, read before it is cleared); ordinary pause()/resume() and app Show after an ordinary pause keep the base anchor (re-anchor to nativeNow()). Signed dryer spans (ROP1-B70/ROP1-B83 both disabled) re-anchor instead, preserving a backward hidden span.
    if (!patch.enabled('ROP1-B379')) ctl._chargeHiddenSpan();
    else patch.fired('ROP1-B379', 'dryer.setActive.showClockAnchor', null);
    return;
  }
  if (pairedAppShow && nativeAppTimer && !patch.enabled('ROP1-B84')) {
    // Strict ROP1-B84: MiniGame_HideNotify/ShowNotify 0x53b50/0x53b08
    // leave the gas clock running; charge the hidden wall span so the
    // player pays for it, without relying on DOM visibility events.
    ctl._chargeHiddenSpan();
  }
}

/** @param {any} ctl @param {any} bag */
export function resumeDryerClockAnchor(ctl, bag) {
  const {
    pairedAppShow, nativeDryerInput, signedDryerWallClock, patch, session, nativeNow,
  } = bag;
  if (!nativeDryerInput) {
    ctl._lastT = null;
    return;
  }
  const keepHiddenHeat = pairedAppShow && patch.enabled('ROP1-B379')
    && !patch.enabled('ROP1-B113') && session.snapshot().holding !== null;
  if (keepHiddenHeat) {
    // Strict ROP1-B113 keeps the native absolute _lMouseCTime: leave the
    // hide anchor so the first resumed KeyProc charges hidden heating.
    if (ctl._lastT === null) ctl._lastT = nativeNow();
    return;
  }
  if (pairedAppShow) {
    // Signed dryer spans re-anchor to the Show sample; every other
    // paired app Show keeps the Hide high-water floor above.
    ctl._lastT = ctl._lastT === null || signedDryerWallClock
      ? nativeNow() : Math.max(ctl._lastT, nativeNow());
    return;
  }
  // Ordinary pause()/resume() has no app high-water floor.
  ctl._lastT = nativeNow();
}

/** @param {any} ctl @param {any} bag */
export function retainReleasedDryerMoveKey(ctl, bag) {
  const { session, nativeDryerInput, hadPending } = bag;
  if (!nativeDryerInput || session.snapshot().popup !== -1
    || !hadPending || ctl._nativeKeyConsumed
    || ctl._pendingNativeKey === null
    || minigameKeyAction(1, ctl._pendingNativeKey)?.kind !== 'move') {
    return false;
  }
  ctl._pendingNativeKeyReleased = true;
  return true;
}
