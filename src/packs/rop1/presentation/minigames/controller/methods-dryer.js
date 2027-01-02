// @ts-check
/** ID1 dryer input/action/routing method group for the minigame controller. */
import {
  minigameKeyAction,
  wallMove,
} from '../../../domain/minigames/input.js';
import {
  normalizedNativeKey,
  physicalNativeKeyCode,
  hasEffectiveNativeKeyAction,
  isPopupAckAction,
  makeQueuedNativeKeyEntry,
  sameLatchedDryerKey,
} from './native-key.js';
import { retainReleasedDryerMoveKey } from './hide-helpers.js';

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createDryerInputMethods(ctx) {
  const { session, nativeDryerInput, patch, onNativeDryerPoint } = ctx;
  return {
    _consumeNativeDryerKey() {
      const event = this._pendingNativeKey;
      if (event === null) return false;
      const snap = session.snapshot(), action = /** @type {any} */ (minigameKeyAction(1, event, snap));
      // MiniGame_KeyProc 0x542f0 sees the latch. A later key-up of a key this
      // Render already observed clears it; a key-up that arrived first does not.
      this._nativeKeyConsumed = true;
      if (snap.popup !== -1) {
        // KeyProc 0x542f8..0x54310 acknowledges OK/CLR and keeps any other
        // popup key while it is still down. Approved ROP1-B45 (S14-05):
        // a tap whose key-up already happened is dropped here, so it cannot
        // swallow the next OK. Process may still clear a solved Dry key.
        if (!['confirm', 'cancel'].includes(action?.kind)) {
          if (this._pendingNativeKeyReleased) {
            patch.fired('ROP1-B45', 'dryer.consume.popupIgnoredRelease', { popup: snap.popup });
            this._pendingNativeKey = null;
            this._pendingNativeKeyPhysicalCode = null;
            this._pendingNativeKeyReleased = false;
            this._promoteQueuedNativeKey();
          }
          return false;
        }
        this._pendingNativeKey = null;
        this._pendingNativeKeyPhysicalCode = null;
        this._pendingNativeKeyReleased = false;
        session.dispatch({ type: 'confirm' });
      } else {
        // KeyProc @0x54a10/0x54a34 moves the selection during Render,
        // after touch selection. A clamped direction is still consumed.
        // OK retains its callback-clock hold until any KeyReleased.
        if (action?.kind === 'hold' && snap.holding !== null) return false;
        this._pendingNativeKey = null;
        this._pendingNativeKeyPhysicalCode = null;
        this._pendingNativeKeyReleased = false;
        if (action?.kind === 'move') {
          const next = wallMove(snap.selected, action.direction);
          if (next !== snap.selected) session.dispatch({ type: 'select', index: next });
        }
      }
      this._forwardEffects();
      if (this.destroyed || this.finished || !this.active) return true;
      this._syncTimer();
      if (this._checkNativeAck('scheduled-render')) return true;
      this._promoteQueuedNativeKey();
      return false;
    },

    queueNativeDryerPoint(/** @type {any} */ point, /** @type {any} */ pointerId = 1) {
      if (!nativeDryerInput || !this.ready || this.destroyed || this.finished || !this.active) return false;
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
      // MainFrame_setTouchPointTime 0x4e158..0x4e180 reserves raw XY
      // before testing the picture. The APK excludes only positive X.
      // Approved ROP1-B20 (S06-07): the APK lets a later point replace pending X=0 before Render; the port rejects replacement for pending X >= 0.
      if (this._pendingNativeDryerPoint?.x >= 0) return false;
      // Approved ROP1-B326 (S24-01): the admitting pointer is carried so the
      // hold it starts ends only on its own UP. One normalisation: a missing
      // pointerId is 1, matching the gesture gate, so an event without
      // pointerId still ends its own hold. A keyboard-started hold has no
      // pointer (null) and therefore ignores finger lifts.
      this._pendingNativeDryerPoint = { x: point.x, y: point.y, pointerId: pointerId ?? 1 };
      // ID1 inside DOWN consumes immediately; an outside DOWN waits for
      // MiniGame_Render 0x54d90/0x5503c or the delivered UP's touch check
      // (MainFrame_setTouchReleaseTime 0x4e120).
      if (onNativeDryerPoint(point) !== null) this._consumeNativeDryerPoint();
      return true;
    },

    _consumeNativeDryerPoint() {
      const point = this._pendingNativeDryerPoint;
      if (point === null || point.x < 0) return;
      this._pendingNativeDryerPoint = null;
      if (session.snapshot().popup !== -1) {
        this.routeKeyEvent({ key: 'Enter', code: 'Enter', touchAck: true });
      } else {
        const index = onNativeDryerPoint(point);
        if (Number.isInteger(index) && index >= 0 && index <= 5) this.press(index, point.pointerId ?? null);
      }
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createDryerActionMethods(ctx) {
  const { session, nativeDryerInput } = ctx;
  return {
    press(/** @type {any} */ index, /** @type {any} */ pointerId = null) {
      this._requireLive();
      if (session.id !== 1) throw new Error('minigame controller: press is ID1-only');
      if (session.snapshot().holding !== null && !nativeDryerInput) return session.snapshot();
      if (nativeDryerInput && this._pendingNativeKey !== null && session.snapshot().holding === null) {
        // checkTouchPoint selects immediately, but its synthesized OK
        // cannot start heating while a non-OK key owns the first slot.
        session.dispatch({ type: 'select', index });
        return this._afterAction();
      }
      // Approved ROP1-B326 (S24-01): MiniGame_KeyPressed 0x54010..0x5401c returns while _iKeyCode is latched, so a press while a hold is active starts no new hold and never takes ownership -- even a same-cell re-press where session.onPress keeps the holding. The owner changes only when a press really starts a new hold (no hold active); a second finger's lift never ends the hold. A keyboard press names nothing (null).
      const beforeHolding = session.snapshot().holding;
      session.dispatch({ type: 'press', index, atMs: this._inputNow(), preserveHold: nativeDryerInput });
      if (nativeDryerInput) {
        const afterHolding = session.snapshot().holding;
        if (afterHolding !== null && beforeHolding === null) {
          this._dryerHoldPointerId = pointerId ?? null;
        }
      }
      if (nativeDryerInput && this._pendingNativeKey === null) {
        this._pendingNativeKey = Object.freeze({ key: 'Enter', code: 'Enter' });
        this._pendingNativeKeyPhysicalCode = null;
        this._nativeKeyConsumed = false;
        this._pendingNativeKeyReleased = false;
        this._nativeDryerPressRevision++;
      }
      return this._afterAction();
    },

    release(/** @type {any} */ { keyRelease = false, atMs = undefined } = {}) {
      this._requireLive();
      if (session.id !== 1) throw new Error('minigame controller: release is ID1-only');
      if (nativeDryerInput) {
        this._pendingNativeKey = null;
        this._pendingNativeKeyPhysicalCode = null;
        this._pendingNativeKeyReleased = false;
        this._clearQueuedNativeKeys();
      }
      if (session.snapshot().holding === null && !keyRelease) return session.snapshot();
      this._dryerHoldPointerId = null;
      session.dispatch({
        type: 'release',
        atMs: atMs === undefined ? this._inputNow(undefined, keyRelease) : atMs,
        keyRelease,
      });
      return this._afterAction();
    },
    cancelPress() {
      this._requireLive();
      if (session.id !== 1) throw new Error('minigame controller: cancelPress is ID1-only');
      if (nativeDryerInput) {
        this._pendingNativeKey = null;
        this._pendingNativeKeyPhysicalCode = null;
        this._pendingNativeKeyReleased = false;
        this._clearQueuedNativeKeys();
      }
      if (session.snapshot().holding === null) return session.snapshot();
      // Approved ROP1-B326 (S24-01): cancelling the hold clears its pointer.
      this._dryerHoldPointerId = null;
      session.dispatch({ type: 'cancelPress' });
      return this._afterAction();
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createDryerRouteMethods(ctx) {
  const { session, patch, nativeNow } = ctx;
  return {
    _routeNativeDryerKeyDown(/** @type {any} */ event, /** @type {any} */ snap) {
      const normalized = normalizedNativeKey(event);
      if (normalized === null) return { handled: false, action: null };
      if (this._dropRepeatingPopupAck(event, snap, normalized)) {
        return { handled: true, action: null, pending: false };
      }
      if (snap.popup !== -1 && event?.touchAck === true) {
        return this._admitPopupTouchAck(normalized, true);
      }
      const physicalCode = physicalNativeKeyCode(event);
      return this._admitDryerKeyDown(normalized, physicalCode, snap);
    },

    _admitDryerKeyDown(/** @type {any} */ normalized, /** @type {any} */ physicalCode, /** @type {any} */ snap) {
      if (!patch.enabled('ROP1-B130')) {
        if (this._pendingNativeKey !== null) return { handled: true, action: null, pending: true };
        this._takeNativeDryerLatch(normalized, physicalCode, snap);
        return { handled: true, action: null, pending: true };
      }
      if (this._queuedNativeKeys.length > 0) return this._queueNativeKeyDown(normalized, physicalCode, snap);
      if (this._pendingNativeKey !== null && this._pendingNativeKeyReleased
        && hasEffectiveNativeKeyAction(1, this._pendingNativeKey, snap)
        && !(isPopupAckAction(1, this._pendingNativeKey, snap)
          && isPopupAckAction(1, normalized, snap))) {
        patch.fired('ROP1-B130', 'minigame.routeKeyEvent.dryerQueueReleasedPress', { id: 1 });
        this._queuedNativeKeys.push(makeQueuedNativeKeyEntry(normalized, physicalCode, session.id, nativeNow));
        return { handled: true, action: null, pending: true };
      }
      const canTakeLatch = this._pendingNativeKey === null || this._pendingNativeKeyReleased;
      if (canTakeLatch) {
        if (this._pendingNativeKey !== null) {
          patch.fired('ROP1-B130', 'minigame.routeKeyEvent.dryerReclaimReleasedLatch', { id: 1 });
        }
        this._takeNativeDryerLatch(normalized, physicalCode, snap);
      }
      return { handled: true, action: null, pending: true };
    },

    _takeNativeDryerLatch(/** @type {any} */ normalized, /** @type {any} */ physicalCode, /** @type {any} */ snap) {
      this._pendingNativeKey = normalized;
      this._pendingNativeKeyPhysicalCode = physicalCode;
      this._nativeKeyConsumed = false;
      this._pendingNativeKeyReleased = false;
      // First-key ownership is shared by directions and OK. Only
      // admitted active OK has a callback timestamp/hold side effect.
      const action = minigameKeyAction(1, normalized, snap);
      // KeyPressed resets _iPlayMotCnt only for a newly admitted OK,
      // even if release/new-press share a clock or backdated heat stamp.
      if (action?.kind === 'hold' || action?.kind === 'confirm') {
        this._nativeDryerPressRevision++;
      }
      if (snap.popup === -1 && action?.kind === 'hold') {
        session.dispatch({ type: 'press', index: snap.selected, atMs: this._inputNow() });
        // Approved ROP1-B326 (S24-01): a keyboard hold has no pointer.
        this._dryerHoldPointerId = null;
        this._afterAction();
      }
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createDryerKeyUpMethods(ctx) {
  const { session, nativeDryerInput, patch } = ctx;
  return {
    _clearDryerLatch() {
      this._pendingNativeKey = null;
      this._pendingNativeKeyPhysicalCode = null;
      this._pendingNativeKeyReleased = false;
    },

    _nativeDryerLatchCleared(/** @type {any} */ stampOk) {
      const hadPending = this._pendingNativeKey !== null;
      const hadHold = session.snapshot().holding !== null;
      this._clearDryerLatch();
      this._clearQueuedNativeKeys();
      if (stampOk) {
        this.release({ keyRelease: true });
        return true;
      }
      if (hadHold) {
        try { this.cancelPress(); } catch { /* expected: popup/finished never crashes key-up */ }
      }
      return hadPending || hadHold;
    },

    _routeDryerKeyUp(/** @type {any} */ released, /** @type {any} */ releasedPhysicalCode, /** @type {any} */ dryerOkRelease) {
      const hadPending = this._pendingNativeKey !== null;
      const latchedDryerOk = nativeDryerInput
        && (this._pendingNativeKey?.key === 'Enter' || this._pendingNativeKey?.key === '5');
      if (nativeDryerInput && this._queuedNativeKeys.length > 0) {
        const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
        if (!tail.released
          && !sameLatchedDryerKey(tail.event, released, tail.physicalCode, releasedPhysicalCode)) {
          if (patch.enabled('ROP1-B130')) return true;
          tail.released = true;
          this._clearQueuedNativeKeys();
          this._clearDryerLatch();
          return hadPending;
        }
        tail.released = true;
        return true;
      }
      if (nativeDryerInput && hadPending) {
        if (!sameLatchedDryerKey(
          this._pendingNativeKey,
          released,
          this._pendingNativeKeyPhysicalCode,
          releasedPhysicalCode,
        )) {
          // Approved ROP1-B97 (S13-02): APK MiniGame_KeyReleased 0x53f5c..0x53fd8 clears the dryer latch on any key-up and stamps OK grace for any OK key-up; while a key is latched, the port ignores a release of a different native key (preserving the latch/hold and skipping the release stamp).
          if (patch.enabled('ROP1-B97')) {
            patch.fired('ROP1-B97', 'dryer.routeKeyUp.otherKeyIgnored', { latched: this._pendingNativeKey?.key ?? null });
            return true;
          }
          // Strict ROP1-B97: any key-up clears the dryer latch; only an OK
          // key-up stamps release grace (MiniGame_KeyReleased 0x53f5c..0x53fd8).
          return this._nativeDryerLatchCleared(dryerOkRelease);
        }
      }
      return this._finishDryerKeyUp(hadPending, dryerOkRelease, latchedDryerOk);
    },

    _finishDryerKeyUp(/** @type {any} */ hadPending, /** @type {any} */ dryerOkRelease, /** @type {any} */ latchedDryerOk) {
      // Approved ROP1-B224 (S13-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears the latch on every release, so the APK loses an active Dry direction tap released between renders; the port keeps that unconsumed move for one Render. OK heat and popups stay on ROP1-B45's clock.
      if (retainReleasedDryerMoveKey(this, { session, nativeDryerInput, hadPending })) return true;
      // Approved ROP1-B45 (S14-05): the APK clears the latch at KeyReleased
      // 0x53f5c, and KeyProc 0x542d0 returns before the popup, so an ID1
      // instruction or result tap between renders is lost. The port keeps
      // that unconsumed popup key for one Render. Active heat stays on the
      // callback clock: popup -1 still releases on key-up, and a popup
      // acknowledgement does not start a hold or a cooldown.
      if (nativeDryerInput && session.snapshot().popup !== -1
        && hadPending && !this._nativeKeyConsumed) {
        if (patch.enabled('ROP1-B45')) {
          this._pendingNativeKeyReleased = true;
          patch.fired('ROP1-B45', 'dryer.routeKeyUp.retainPopupKey', null);
          return true;
        }
        // Strict ROP1-B45: the popup tap is lost at KeyReleased 0x53f5c.
        this._clearDryerLatch();
        return true;
      }
      if (nativeDryerInput) this._clearDryerLatch();
      if (dryerOkRelease || latchedDryerOk) {
        this.release({ keyRelease: true });
        return true;
      }
      if (nativeDryerInput) {
        const hadHold = session.snapshot().holding !== null;
        if (hadHold) this.cancelPress();
        return hadPending || hadHold;
      }
      return false;
    },
  };
}
