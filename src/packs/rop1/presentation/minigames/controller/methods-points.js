// @ts-check
/** Native point queueing and lock-repeat method group for the minigame controller. */
import {
  lockArrowHoldOwnedByOther,
  consumePreservedLockPoint,
  consumeNormalLockPoint,
  isNativeLockRepeatInactive,
  advanceNativeLockCounter,
  dispatchNativeLockRepeat,
} from './input-helpers.js';

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createPointMethods(ctx) {
  const { session, nativeKeyRender, onNativeWallPoint, onNativeSlatePoint, onNativePuzzlePoint } = ctx;
  return {
    queueNativeWallPoint(/** @type {any} */ point) {
      if (!nativeKeyRender || session.id !== 0 || !this.ready || this.destroyed || this.finished || !this.active) return false;
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
      // MainFrame stores raw coordinates before hit testing. Only positive
      // X reserves the slot; release does not clear it, negative X is idle.
      // Approved ROP1-B20 (S06-07): the APK lets a second touch replace pending X=0 before Render; the port rejects replacement for pending X >= 0.
      if (this._pendingNativeWallPoint?.x >= 0) return false;
      this._pendingNativeWallPoint = { x: point.x, y: point.y };
      return true;
    },

    _consumeNativeWallPoint() {
      const point = this._pendingNativeWallPoint;
      if (point === null || point.x < 0) return;
      this._pendingNativeWallPoint = null;
      const isPopup = session.snapshot().popup !== -1;
      if (!isPopup) {
        const index = onNativeWallPoint(point);
        if (!Number.isInteger(index) || index < 0 || index > 5) return;
        session.dispatch({ type: 'select', index });
      }
      // checkTouchPoint (0x53338) selects first, then requests OK through
      // KeyPressed. KeyPressed 0x54010..0x5402c latches only when _iKeyCode
      // is -9999, so a held key wins while an already released key was
      // cleared by its key-up; the pointer marker keeps that native slot
      // rule out of the keyboard-only B45/B130 queue. KeyProc owns the hit
      // and this same Render's Process owns the final-wall success test.
      this.routeKeyEvent({ key: 'Enter', code: 'Enter', touchAck: isPopup, pointer: !isPopup });
    },

    queueNativeSlatePoint(/** @type {any} */ point) {
      if (!nativeKeyRender || session.id !== 3 || !this.ready || this.destroyed || this.finished || !this.active) return false;
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
      // Only a positive X occupies the original first-press slot. X == 0
      // is consumable at Render but can be replaced before that Render.
      // Approved ROP1-B20 (S06-07): the APK lets a second touch replace pending X=0 before Render; the port rejects replacement for pending X >= 0.
      if (this._pendingNativeSlatePoint?.x >= 0) return false;
      this._pendingNativeSlatePoint = { x: point.x, y: point.y };
      return true;
    },

    _consumeNativeSlatePoint() {
      const point = this._pendingNativeSlatePoint;
      if (point === null || point.x < 0) return false;
      this._pendingNativeSlatePoint = null;
      // Popup touches synthesize OK through KeyPressed, preserving a key
      // already in the first slot until its release (0x53078..0x53088).
      if (session.snapshot().popup !== -1) this.routeKeyEvent({ key: 'Enter', code: 'Enter', touchAck: true });
      else onNativeSlatePoint(point);
      this._forwardEffects();
      if (this.destroyed || this.finished || !this.active) return true;
      this._syncTimer();
      return this._checkNativeAck('scheduled-render');
    },

    queueNativePuzzlePoint(/** @type {any} */ point) {
      if (!nativeKeyRender || session.id !== 2 || !this.ready || this.destroyed || this.finished || !this.active) return false;
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
      // PointRelease preserves the slot; only a positive X blocks replacement.
      // Approved ROP1-B20 (S06-07): the APK lets a second touch replace pending X=0 before Render; the port rejects replacement for pending X >= 0.
      if (this._pendingNativePuzzlePoint?.x >= 0) return false;
      this._pendingNativePuzzlePoint = { x: point.x, y: point.y };
      return true;
    },

    _consumeNativePuzzlePoint() {
      const point = this._pendingNativePuzzlePoint;
      if (point === null || point.x < 0) return false;
      this._pendingNativePuzzlePoint = null;
      // checkTouchPoint requests native OK through KeyPressed. It must
      // not bypass a key that already owns the first pending-key slot.
      if (session.snapshot().popup !== -1) this.routeKeyEvent({ key: 'Enter', code: 'Enter', touchAck: true });
      else onNativePuzzlePoint(point);
      this._forwardEffects();
      if (this.destroyed || this.finished || !this.active) return true;
      this._syncTimer();
      return this._checkNativeAck('scheduled-render');
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createLockInputMethods(ctx) {
  const { session, nativeKeyRender, patch, nativeNow } = ctx;
  return {
    _clearNativeLockInput() {
      this._pendingNativeLockPoint = null;
      this._lockHoldPointerId = null;
      this._nativeLockPressedAt = null;
      this._nativeLockReleased = true;
      this._nativeLockDirection = null;
      this._nativeLockIndex = null;
      this._nativeLockCounter = -1;
    },

    queueNativeLockPoint(/** @type {any} */ point, /** @type {any} */ pointerId = 1) {
      if (!nativeKeyRender || session.id < 4 || !this.ready || this.destroyed || this.finished || !this.active) return false;
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
      // MainFrame_setTouchPointTime keeps a positive first X until Render.
      // Hit testing comes later; an outside press still occupies the slot.
      // Approved ROP1-B20 (S06-07): the APK lets a second touch replace pending X=0 before Render; the port rejects replacement for pending X >= 0.
      if (this._pendingNativeLockPoint?.x >= 0) return false;
      // Approved ROP1-B326 (S24-01): the hold owner is decided at press admission.
      // One normalisation for press, lift and the gesture gate: a missing
      // pointerId is 1, so an event without pointerId still ends its own hold.
      // While an arrow hold is owned by a pointer still down, another pointer's press fires as in the APK (arrow immediate digit, LOCK_CONFIRM and digit-select taps) and its DOWN restarts the repeat gate (IDs 4/5 per MainFrame_setTouchPointTime 0x4e1ac..0x4e1d8 press time + set_LockFrm(-1); ID 6 restarted the same way by Approved ROP1-B48 which arms ID6 on that clock); the repeat direction is then switched or stopped at Render (lock[6]). Only the owner's UP / cancel ends it. The pending slot stays single (MainFrame_setTouchPointTime 0x4e158..0x4e164 keeps a positive first X until Render); a second DOWN while the first point is still pending is dropped by the slot check above.
      const id = pointerId ?? 1;
      // A popup ACK is not a repeat hold: let another pointer's tap through
      // to the confirm path even while an arrow hold is owned (the port
      // freezes repeat behind popups). Only an actual arrow hold (direction
      // installed) or an unconsumed point owns the repeat gate; a resting
      // non-arrow finger (popup ACK / bezel / digit select) owns nothing.
      const activeArrowHoldOwnedByOther = lockArrowHoldOwnedByOther(this, { patch, session, id });
      if (activeArrowHoldOwnedByOther) {
        // Approved ROP1-B326 (S24-01): B's DOWN acts on the repeat gate as in
        // the APK; only B's lift is ignored. MainFrame_setTouchPointTime
        // 0x4e1ac..0x4e1d8 stores XY, sets _tPointPressTime=now,
        // _tPointReleaseTime=-1 and calls MiniGame_Lock_set_LockFrm(-1)
        // (0x52bf8, lock[4..5]=-1) for IDs 4/5 -- that restarts the
        // 1000 ms delay (Render 0x54fa4..0x54fbc / 0x557f8 cmp #0x3e8) and the
        // 4-frame counter. ID 6 is restarted the same way by Approved
        // ROP1-B48 which arms ID6 on that clock. The owner stays A
        // (releaseNativeLockPoint ignores B's lift) and _nativeLockReleased
        // stays false.
        patch.fired('ROP1-B326', 'lock.press.ownerPreserved', { pointerId: id, keeper: this._lockHoldPointerId });
        this._recordNativeLockPress();
        this._nativeLockCounter = -1;
        // The pending slot stays single; _consumeNativeLockPoint fires this
        // press and installs lock[6] (direction) at Render.
        this._pendingNativeLockPoint = { x: point.x, y: point.y, pointerId: id, preservedHold: true };
        return true;
      }
      this._pendingNativeLockPoint = { x: point.x, y: point.y, pointerId: id };
      // Approved ROP1-B48 (S14-08): the APK omits timestamp gate for ID6; the port records touch timestamp and allows ID6 to repeat.
      this._recordNativeLockPress();
      this._nativeLockReleased = false;
      this._lockHoldPointerId = id;
      this._nativeLockCounter = -1;
      return true;
    },

    _recordNativeLockPress() {
      // Approved ROP1-B48 (S14-08): only IDs 4/5 stamp MainFrame_setTouchPointTime's press clock in the APK; ID6 never repeats.
      if (session.id === 6) {
        if (!patch.enabled('ROP1-B48')) return;
        patch.fired('ROP1-B48', 'lock.press.id6Clock', null);
      }
      this._nativeLockPressedAt = nativeNow();
    },

    releaseNativeLockPoint(/** @type {any} */ pointerId = undefined) {
      if (!nativeKeyRender || ![4, 5, 6].includes(session.id) || this.destroyed || this.finished) return false;
      // Approved ROP1-B326 (S24-01): only the pointer whose press started
      // the arrow hold ends it; an explicit other id leaves the gate alone.
      // A bare call (whole-gesture cancel) always ends it. The owner's UP
      // always closes the gate even before its point is consumed, so a
      // quick tap lifted before Render never leaves a stale owner.
      if (pointerId !== undefined) {
        const id = pointerId ?? 1;
        if (patch.enabled('ROP1-B326') && this._lockHoldPointerId !== null && id !== this._lockHoldPointerId) {
          patch.fired('ROP1-B326', 'lock.release.ownerOnly', { pointerId: id, keeper: this._lockHoldPointerId });
          return false;
        }
        // A keyboard-started hold carries no pointer (null), so finger
        // lifts never end it (approved rule). Native (strict) lets any
        // finger lift end the hold.
      }
      // Release only closes the repeat gate, never the pending point slot.
      this._nativeLockReleased = true;
      this._lockHoldPointerId = null;
      return true;
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createLockLoopMethods(ctx) {
  const { session, nativeKeyRender, patch, onNativeLockPoint, nativeNow } = ctx;
  return {
    _consumeNativeLockPoint() {
      const point = this._pendingNativeLockPoint;
      if (point === null || point.x < 0) return false;
      this._pendingNativeLockPoint = null;
      if (session.snapshot().popup !== -1) {
        // Approved ROP1-B326 (S24-01): a popup ACK is not an arrow hold, so
        // it must not own the repeat gate; a resting finger stays lock-free.
        this._lockHoldPointerId = null;
        this._nativeLockReleased = true;
        this.routeKeyEvent({ key: 'Enter', code: 'Enter', touchAck: true });
      } else if (point.preservedHold === true) {
        // Approved ROP1-B326 (S24-01): B's press acts on the repeat as in the
        // APK (lock[6]); only B's lift is ignored. MiniGame_checkTouchPoint
        // writes lock[6] for every lock touch: up -> lock[6]=0 + one step up
        // (0x53628), down -> lock[6]=1 + one step down (0x537a8), digit
        // column -> lock[6]=-1 (0x5316c/0x5348c/0x5353c) + lock[0]=i,
        // confirm -> lock[6]=-1 then nBASE_KeyPressed(-5)
        // (0x53814..0x53824), any other point in the region -> lock[6]=-1
        // (0x53800), outside -> lock[6]=-1 (0x53434). MiniGame_Lock_ReleaseTouch
        // 0x52b58 returns while lock[6]==-1, so a non-arrow B tap STOPS the
        // arrow repeat, and an arrow B tap switches the repeat after a fresh
        // 1000 ms delay. checkTouchPoint writes lock[6] for IDs 4/5/6
        // (jump table 0x530d4 entries 4,5,6 -> 0x530f8; outside path
        // 0x53418..0x53434 IDs 4..6), and Approved ROP1-B48 arms ID6 on the
        // same clock, so the gate applies to ID 6 as well.
        consumePreservedLockPoint(this, { session, point, onNativeLockPoint });
      } else {
        consumeNormalLockPoint(this, { session, point, onNativeLockPoint });
      }
      this._forwardEffects();
      if (this.destroyed || this.finished || !this.active) return true;
      this._syncTimer();
      return this._checkNativeAck('scheduled-render');
    },

    repeatNativeLockAfterPaint() {
      if (isNativeLockRepeatInactive(this, { nativeKeyRender, session })) return;
      const snap = session.snapshot();
      // Approved ROP1-B04: the APK repeats ID4/5 lock digits behind popups; the port freezes digits and the repeat counter.
      if (snap.popup !== -1 && patch.enabled('ROP1-B04')) {
        patch.fired('ROP1-B04', 'lock.repeat.popupFreeze', { popup: snap.popup });
        return;
      }
      if (this._nativeLockReleased || !(this._nativeLockPressedAt > 0)) return;
      const elapsed = nativeNow() - this._nativeLockPressedAt;
      if (!Number.isFinite(elapsed) || elapsed <= 1000) return;
      advanceNativeLockCounter(this, { patch });
      if ((this._nativeLockCounter & 3) === 0 && this._nativeLockDirection !== null) {
        dispatchNativeLockRepeat(this, { session, snap, patch });
      }
    },
  };
}
