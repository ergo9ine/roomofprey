// @ts-check
/** Pointer press/release method group for the minigame controller. */
/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createPointerMethods(ctx) {
  const { session, nativeKeyRender, nativeDryerInput, patch } = ctx;
  return {
    notePointerDown(/** @type {any} */ id, /** @type {any} */ { x = null, y = null, isPrimary = true, event = null } = {}) {
      this._requireLive();
      if (!this.ready || !this.active) return { admitted: false };
      if (event?.rop1GestureOutcome) {
        return { admitted: event.rop1GestureOutcome.admitted };
      }
      // One pointer-id normalisation: missing/nullish is 1 (the gesture gate
      // does the same), so press, lift and the gate agree on the id.
      const resolvedId = id ?? event?.pointerId ?? 1;
      const outcome = event ? this._gesture.pointerDown(event, x, y) : this._gesture.down(resolvedId, x, y, isPrimary);
      for (const flushed of outcome.flushed) this._releaseFlushedPointer(flushed.id, false);
      return { admitted: outcome.admitted };
    },

    // One flushed UP(20) per tracked id (v6 cancelActiveTouches 181).
    // Steam releases with grace per id; lock ends its direction hold;
    // wall/puzzle/slate hold nothing, so the UP only clears tracking.
    // forHide leaves lock-hide to the preserve branch below (hide clears
    // the held direction there, pinned by the lifecycle replay).
    _releaseFlushedPointer(/** @type {any} */ id, /** @type {any} */ forHide) {
      if (session.id === 1 && nativeDryerInput) {
        this._consumeNativeDryerPoint();
        this.routeKeyUp({ key: 'Enter', code: 'Enter' }, { touchRelease: true });
      } else if (!forHide && [4, 5, 6].includes(session.id) && nativeKeyRender) {
        // Approved ROP1-B326 (S24-01): a whole-gesture cancel/flush still
        // ends the arrow hold (its own entry carries the hold pointer).
        this.releaseNativeLockPoint(id);
      }
    },

    // Native pointer-domain release (v6 onTouchEvent 197@0x72-0xb2): only
    // a tracked finger of an open gesture delivers; a bare UP is consumed
    // without an event. Steam releases with grace; lock ends its hold;
    // other families only untrack.
    pointerUp(/** @type {any} */ id, /** @type {any} */ { isPrimary = true, event = null } = {}) {
      this._requireLive();
      // One pointer-id normalisation: an event without pointerId still ends
      // its own hold, so deliverTouchUp always receives a numeric id.
      const resolvedId = id ?? event?.pointerId ?? 1;
      if (event?.rop1UpOutcome) {
        if (!event.rop1UpOutcome.deliver || event.rop1UpOutcome.delivered || event.rop1UpDelivered) {
          return session.snapshot();
        }
        event.rop1UpOutcome.delivered = true;
        event.rop1UpDelivered = true;
        return this.deliverTouchUp(resolvedId);
      }
      if (event?.rop1UpDelivered) return session.snapshot();
      const outcome = event ? this._gesture.pointerUp(event) : this._gesture.up(resolvedId, isPrimary);
      if (!outcome.deliver) return session.snapshot();
      if (event) event.rop1UpDelivered = true;
      return this.deliverTouchUp(resolvedId);
    },

    // Admitted/synthetic touch UPs reach the guest before setActive(false).
    // This bypasses the KEY gate only; it never invents a keyboard release.
    deliverTouchUp(/** @type {any} */ id, /** @type {any} */ { event = null } = {}) {
      this._requireLive();
      if (!this.active) return session.snapshot();
      // One pointer-id normalisation: missing/nullish is 1, so a lift without
      // pointerId ends its own hold. releaseNativeLockPoint() with no
      // argument stays the whole-gesture cancel; deliverTouchUp always passes
      // a numeric id from here on.
      const resolvedId = id ?? event?.pointerId ?? 1;
      if (session.id === 1) {
        if (!nativeDryerInput) return session.snapshot();
        // MainFrame_setTouchReleaseTime 0x4e120 checks stored XY before
        // KeyReleased 0x4e12c cancels OK. Do not do this for keyboard UP.
        this._consumeNativeDryerPoint();
        // Approved ROP1-B326 (S24-01): a lift ends the steam hold only when
        // it is the pointer that started it; a keyboard hold ignores lifts.
        if (patch.enabled('ROP1-B326')
          && session.snapshot().holding !== null && resolvedId !== this._dryerHoldPointerId) {
          patch.fired('ROP1-B326', 'dryer.deliverTouchUp.otherFinger', { pointerId: resolvedId });
          return session.snapshot();
        }
        return this.routeKeyUp({ key: 'Enter', code: 'Enter' }, { touchRelease: true });
      }
      // Approved ROP1-B326 (S24-01): the lifting finger ends the lock hold.
      if ([4, 5, 6].includes(session.id) && nativeKeyRender) this.releaseNativeLockPoint(resolvedId);
      return session.snapshot();
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createPointerMiscMethods(ctx) {
  const { session } = ctx;
  return {
    pointerCancel() {
      this._requireLive();
      const flushed = this._gesture.cancel();
      const deliver = (/** @type {any} */ entry) => {
        if (this.destroyed || this.finished) return;
        this._releaseFlushedPointer(entry.id, false);
      };
      for (const entry of flushed) {
        if (this._busyFrame?.busy) {
          this._busyFrame.input('touch', () => deliver(entry));
        } else {
          deliver(entry);
        }
      }
      return session.snapshot();
    },

    // Actual host view-size change (v6 GameSurface.onSizeChanged 194):
    // browser-adaptive: record the current size; a later change runs
    // cancelActiveTouches (181 @0x3cad0): queue stored-coordinate UP(20)
    // in pointer-id order via the same busy-frame touch FIFO as pending
    // DOWNs (0x3cb1e -> 0x3d21c), while clearing admission before the next
    // physical input (0x3cb2a / 0x3cb30). Same-size notes are no-ops.
    noteViewSize(/** @type {any} */ width, /** @type {any} */ height) {
      this._requireLive();
      if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return session.snapshot();
      if (this._viewSize === null) {
        this._viewSize = { width, height };
        return session.snapshot();
      }
      if (this._viewSize.width === width && this._viewSize.height === height) return session.snapshot();
      this._viewSize = { width, height };
      const flushed = this._gesture.cancel();
      const deliver = (/** @type {any} */ entry) => {
        if (this.destroyed || this.finished) return;
        this._releaseFlushedPointer(entry.id, false);
      };
      for (const entry of flushed) {
        if (this._busyFrame?.busy) {
          this._busyFrame.input('touch', () => deliver(entry));
        } else {
          deliver(entry);
        }
      }
      return session.snapshot();
    },
    confirm() {
      this._requireLive();
      session.dispatch({ type: 'confirm' });
      return this._afterAction();
    },

    exit() {
      this._requireLive();
      session.dispatch({ type: 'exit' });
      return this._afterAction();
    },

    timeout() {
      this._requireLive();
      session.dispatch({ type: 'timeout' });
      return this._afterAction();
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createMiscMethods(ctx) {
  const { session, nativeKeyRender } = ctx;
  return {
    /**
     * Ordinary pause-boundary cleanup: abandon a transient ID1 hold without
     * scoring a release (no release timestamp, no decay grace), so a
     * gesture interrupted by ordinary host pause can never heat
     * unattended after resume. Pause itself must never throw, in any
     * popup or finished state. Active releases still go through
     * release() with native grace; this only covers the interrupt.
     */
    _cancelTransientHold() {
      try {
        if (this.session && this.session.id === 1
          && this.session.snapshot().holding !== null) {
          // Approved ROP1-B326 (S24-01): abandoning the hold clears its pointer.
          this._dryerHoldPointerId = null;
          this.session.dispatch({ type: 'cancelPress' });
        }
      } catch {
        // expected: pause boundary never fails; guards, popups, and finished
        // sessions all fall through with the hold untouched-or-absent.
      }
    },
    sync() {
      if (this.destroyed) return null;
      if (nativeKeyRender && this.finished) return session.snapshot();
      this._forwardEffects();
      if (this._checkNativeAck()) return session.snapshot();
      const consumed = this._paint() === true;
      if (consumed || this.destroyed || this.finished || !this.active) return session.snapshot();
      this._syncTimer();
      this._checkFinish();
      return session.snapshot();
    },
  };
}
