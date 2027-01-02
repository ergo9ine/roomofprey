// @ts-check
/** Lifecycle and app-hide method group for the minigame controller. */
import { minigameKeyAction } from '../../../domain/minigames/input.js';
import {
  adjustDryerClockOnHide,
  releaseDryerHoldOnAppHide,
  shouldPreservePopupKeyOnHide,
  computePreserveOneShotKey,
  nativeAppInputInactiveFor,
  clearUnpreservedNativePoints,
  chargeHiddenSpanOnShow,
  resumeDryerClockAnchor,
} from './hide-helpers.js';

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createLifecycleMethods(ctx) {
  const { nativeKeyRender, nativeDryerInput, nativeAppTimer } = ctx;
  return {
    setReady() {
      if (this.destroyed || this.finished || this.ready) return;
      this.ready = true;
      this._syncTimer();
      this._schedule();
    },

    setActive(/** @type {any} */ next, /** @type {any} */ { appNotification = false } = {}) {
      if (this.destroyed) return this;
      const want = next === true;
      const nativeAppTimerHide = nativeAppTimer && appNotification === true && !want;
      const nativeAppInputHide = (nativeKeyRender || nativeDryerInput) && appNotification === true && !want;
      if (want === this.active) {
        // An ordinary pause/retirement can supersede app inactivity. It must
        // revoke gas and retained input, even without another RAF transition.
        if (!want && ((this._nativeAppInactive && !nativeAppTimerHide)
          || (this._nativeAppInputInactive && !nativeAppInputHide))) {
          this._revokeInactiveAppState();
        }
        return this;
      }
      if (want) {
        this.active = true;
        this._resumeNativeAppShow(appNotification);
        this._syncTimer();
        return this;
      }
      this._beginNativeAppHide(appNotification, nativeAppTimerHide);
      const keys = this._preserveNativeKeys(nativeAppInputHide);
      const points = this._preserveNativePoints(nativeAppInputHide);
      this.active = false;
      this._applyNativeAppHide(keys, points, nativeAppTimerHide);
      this._syncTimer();
      return this;
    },
    pause() {
      return this.setActive(false);
    },

    resume() {
      return this.setActive(true);
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createHidePreserveMethods(ctx) {
  const { session, nativeKeyRender, nativeDryerInput, nativeAppTimer, signedDryerWallClock, patch, nativeNow } = ctx;
  return {
    _revokeInactiveAppState() {
      this._nativeAppInactive = false;
      this._nativeAppInputInactive = false;
      this._pendingNativeKey = null;
      this._pendingNativeKeyPhysicalCode = null;
      this._pendingNativeKeyReleased = false;
      this._nativeSlateKeyHeld = false;
      this._clearQueuedNativeKeys();
      this._pendingNativeWallPoint = null;
      this._pendingNativeDryerPoint = null;
      this._pendingNativeSlatePoint = null;
      this._pendingNativePuzzlePoint = null;
      this._clearNativeLockInput();
      this._nativeSlatePressedAt = null;
      this._gesture.cancel();
      this._cancelTransientHold();
      this._syncTimer();
    },

    _beginNativeAppHide(/** @type {any} */ appNotification, /** @type {any} */ nativeAppTimerHide) {
      if (nativeAppTimer && appNotification === true) {
        this._nativeAppHideAt = nativeNow();
        // Approved ROP1-B84 (S21-27): the port pauses the gas clock on hide;
        // the native MiniGame_HideNotify 0x53b50 leaves it running.
        patch.fired('ROP1-B84', 'minigame.setActive.hideGasPause', { id: session.id });
      }
      adjustDryerClockOnHide(this, {
        nativeDryerInput, signedDryerWallClock, nativeNow,
      });
      if (appNotification === true && (nativeDryerInput || nativeKeyRender)) {
        // v6 pauseGuestForActivity (198@0x00) runs cancelActiveTouches before
        // the pause lambda: one UP(20) per tracked id, ascending, each with
        // its pause stamp (grace on resume), exactly like a lift. Lock-hide
        // clears tracking while the preserve branch below owns the guest
        // direction effects. Never breaks hiding.
        try {
          const flushed = this._gesture.cancel();
          for (const entry of flushed) this._releaseFlushedPointer(entry.id, true);
        } catch { /* expected: hide boundary never fails */ }
      }
      if (!(nativeDryerInput && nativeAppTimerHide && this.ready && !this.finished)) return;
      // Approved ROP1-B113 (S05-01, round 10): the APK retains an active ID1 keyboard hold and _lMouseCTime across HideNotify while Android drops hidden key-up; the port releases a live dryer hold at the hide clock before deactivating.
      releaseDryerHoldOnAppHide(this, { session, patch });
    },

    _preserveNativeKeys(/** @type {any} */ nativeAppInputHide) {
      if (!nativeAppInputHide || this.finished) {
        return { oneShotKey: false, slateKey: false, pendingAction: null };
      }
      const snap = session.snapshot();
      const pendingAction = this._pendingNativeKey !== null
        ? minigameKeyAction(session.id, this._pendingNativeKey, snap)
        : null;
      return {
        oneShotKey: this._preserveOneShotKey(snap, pendingAction),
        slateKey: this._preserveSlateKey(snap),
        pendingAction,
      };
    },

    _preserveOneShotKey(/** @type {any} */ snap, /** @type {any} */ pendingAction) {
      // Intro and result ACKs use the common key slot before the ID-specific map.
      // Approved ROP1-B103 (S14-03, round 9): the APK retains ignored popup keys across HideNotify while Android drops hidden key-up; the port clears ignored S14 popup keys on Hide while keeping admitted confirm/cancel keys and B45 short-press taps.
      // Approved ROP1-B113 (S05-01, round 10): the APK retains ignored ID0/ID1 popup keys across HideNotify while Android drops hidden key-up; the port clears ignored wall/dryer popup keys on Hide while keeping admitted confirm/cancel keys and B45 short-press taps.
      const popupAck = pendingAction?.kind === 'confirm' || pendingAction?.kind === 'cancel';
      const preservePopupKey = shouldPreservePopupKeyOnHide({
        sessionId: session.id, popup: snap.popup, popupAck, patch,
      });
      const strictDryerLatch = nativeDryerInput && !patch.enabled('ROP1-B113')
        && this._pendingNativeKey !== null;
      const preserveOneShotKey = computePreserveOneShotKey(this, {
        sessionId: session.id,
        popup: snap.popup,
        pendingAction,
        preservePopupKey,
        strictDryerLatch,
      });
      if (this._pendingNativeKey !== null && [0, 2, 3].includes(snap.popup) && !popupAck) {
        if ([0, 1].includes(session.id)) {
          patch.fired('ROP1-B113', 'wallDryer.setActive.hideIgnoredPopupKey', { id: session.id, popup: snap.popup });
        } else {
          patch.fired('ROP1-B103', 'slate.setActive.hideIgnoredPopupKey', { id: session.id, popup: snap.popup });
        }
      }
      return preserveOneShotKey;
    },

    _preserveSlateKey(/** @type {any} */ snap) {
      // MiniGame_HideNotify 0x53b50..0x53b8c touches only the sound and the
      // ID4..6 lock direction: it leaves the ID3 key latch (_iKeyCode,
      // 0x53ff0/0x53f20) and its callback stamp intact.
      // Approved ROP1-B103 (S14-03, round 9): the APK keeps a held ID3 slate direction and press stamp across HideNotify while Android drops hidden key-up; the port clears a held slate direction on Hide while keeping selector/CLR/unused keys and the B45 short-press latch.
      const preserveSlateKey = session.id === 3 && snap.popup === -1
        && this._pendingNativeKey !== null && this._nativeSlatePressedAt !== null
        && (!this._nativeSlateKeyHeld || !patch.enabled('ROP1-B103'));
      if (patch.enabled('ROP1-B103') && session.id === 3 && this._nativeSlateKeyHeld) {
        patch.fired('ROP1-B103', 'slate.setActive.hideHeldDirection', null);
      }
      return preserveSlateKey;
    },

    _preserveNativePoints(/** @type {any} */ nativeAppInputHide) {
      if (!nativeAppInputHide || this.finished) {
        return { wall: false, dryer: false, lock: false, puzzle: false, slate: false };
      }
      return {
        wall: session.id === 0 && this._pendingNativeWallPoint !== null,
        dryer: session.id === 1 && this._pendingNativeDryerPoint !== null,
        lock: [4, 5, 6].includes(session.id) && this._pendingNativeLockPoint !== null,
        puzzle: session.id === 2 && this._pendingNativePuzzlePoint !== null,
        slate: session.id === 3 && this._pendingNativeSlatePoint !== null,
      };
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createHideApplyMethods(ctx) {
  const { session, nativeDryerInput, nativeAppTimer, signedDryerWallClock, patch, nativeNow } = ctx;
  return {
    _applyNativeAppHide(/** @type {any} */ keys, /** @type {any} */ points, /** @type {any} */ nativeAppTimerHide) {
      this._nativeAppInactive = nativeAppTimerHide;
      this._nativeAppInputInactive = nativeAppInputInactiveFor(keys, points);
      this._stopFrames();
      // Retained one-shot keys are consumed only in the first Render
      // after Show; a delivered UP cancels the key first.
      if (!keys.oneShotKey && !keys.slateKey) {
        this._pendingNativeKey = null;
        this._pendingNativeKeyPhysicalCode = null;
        this._pendingNativeKeyReleased = false;
        this._nativeSlateKeyHeld = false;
        this._clearQueuedNativeKeys();
      } else {
        this._retireHiddenNativeQueue();
      }
      // HideNotify keeps XY in every popup; resumed Render checks it
      // before KeyProc, including intro/result ANY-touch ACKs.
      clearUnpreservedNativePoints(this, points);
      // Hide writes only lock direction (+6) to FF. Keep the pending XY
      // and the press/release/counter. Approved ROP1-B48 (S14-08): the
      // APK clocks only IDs 4 and 5; the port keeps ID6 on that clock too.
      if (points.lock) this._nativeLockDirection = null;
      else this._clearNativeLockInput();
      if (!keys.slateKey) this._nativeSlatePressedAt = null;
      else if (this._pendingNativeKeyReleased && keys.pendingAction?.kind === 'move') this._nativeSlatePressedAt = 0;
      if (!(nativeDryerInput && nativeAppTimerHide)) {
        // Abandoned gestures leave no tracked finger: an ordinary pause has
        // no v6 counterpart and stays silent, like legacy app-hide cleanup.
        this._gesture.cancel();
        this._cancelTransientHold();
      }
    },

    _retireHiddenNativeQueue() {
      if (this._queuedNativeKeys.length === 0) return;
      if (session.id === 3 && patch.enabled('ROP1-B103')) {
        this._queuedNativeKeys = this._queuedNativeKeys.filter((/** @type {any} */ entry) => !entry.slateKeyHeld);
        for (const entry of this._queuedNativeKeys) {
          if (entry.released && minigameKeyAction(3, entry.event)?.kind === 'move') {
            entry.slatePressedAt = 0;
          }
        }
      } else if (session.id === 1) {
        this._queuedNativeKeys = this._queuedNativeKeys.filter(
          (/** @type {any} */ entry) => minigameKeyAction(1, entry.event)?.kind !== 'hold',
        );
      }
      // Android drops the hidden key-up (v6 lambda$queueKey 0x3cea8), and
      // the guest keeps only one _iKeyCode slot (MiniGame_KeyPressed
      // 0x54010..0x54018) which the first resumed active KeyProc clears
      // (0x54440). Retire the hidden physical holds of the B45/B130 queue
      // too, so a held tail cannot come back as a held key after Show and
      // swallow the result-popup acknowledgement. Released one-shot taps
      // keep their admitted action.
      for (const entry of this._queuedNativeKeys) {
        if (!entry.released) {
          entry.released = true;
          entry.slateKeyHeld = false;
        }
      }
    },

    _resumeNativeAppShow(/** @type {any} */ appNotification) {
      const pairedAppShow = appNotification === true && this._nativeAppInactive;
      chargeHiddenSpanOnShow(this, {
        pairedAppShow, nativeDryerInput, nativeAppTimer, patch,
      });
      resumeDryerClockAnchor(this, {
        pairedAppShow, nativeDryerInput, signedDryerWallClock, patch, session, nativeNow,
      });
      this._nativeAppInactive = false;
      this._nativeAppInputInactive = false;
      this._nativeAppHideAt = null;
      this._schedule();
    },

    /** Charge a hidden app span to the native gas/heat clock (strict only). */
    _chargeHiddenSpan() {
      const hideAt = this._nativeAppHideAt;
      if (hideAt === null) return;
      const hiddenMs = nativeNow() - hideAt;
      if (Number.isFinite(hiddenMs) && (hiddenMs > 0 || signedDryerWallClock)) this.nowMs += hiddenMs;
      this._nativeAppHideAt = null;
    },
  };
}
