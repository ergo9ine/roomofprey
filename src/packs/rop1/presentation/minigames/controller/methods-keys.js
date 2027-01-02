// @ts-check
/** Native key and key-up method group for the minigame controller. */
import {
  minigameKeyAction,
  wallMove,
} from '../../../domain/minigames/input.js';
import {
  isDryerOkReleaseKey,
  isHiddenNativeKeyUpDrop,
  physicalNativeKeyCode,
  normalizedNativeKey,
  isUnmappedNativeKeyUpDrop,
  sameLatchedNativeKey,
} from './native-key.js';

/**
 * Consume the latched native key inside MiniGame_Render's KeyProc.
 * @param {any} ctx
 * @returns {any}
 */
export function createNativeKeyMethods(ctx) {
  const { session, patch, nativeNow, onNativeWallHit } = ctx;
  return {
    _consumeNativeKey() {
      const event = this._pendingNativeKey;
      if (event === null) return false;
      this._nativeKeyConsumed = true;
      const snap = session.snapshot();
      const action = minigameKeyAction(session.id, event, snap);
      if (snap.popup !== -1) {
        if (!this._consumeNativeKeyPopup(snap, action)) return false;
      } else {
        this._consumeActiveNativeKey(snap, action);
      }
      // MiniGame_SetPop 0x53894 banks before SM_PlayEff 0x538c8.
      this._syncTimer();
      this._forwardEffects();
      if (this.destroyed || this.finished || !this.active) return true;
      // Native ACK exits inside KeyProc, before Process or any new paint.
      if (this._checkNativeAck('scheduled-render')) return true;
      this._promoteQueuedNativeKey();
      return false;
    },

    _consumeNativeKeyPopup(/** @type {any} */ snap, /** @type {any} */ action) {
      // Ignored popup keys stay latched while the physical key is down.
      // A tap whose key-up already happened is dropped here, so the next
      // OK is not swallowed by a key the player has already released.
      if (action?.kind !== 'confirm' && action?.kind !== 'cancel') {
        if (this._pendingNativeKeyReleased) {
          patch.fired('ROP1-B45', 'minigame.consume.popupIgnoredRelease', { popup: snap.popup, id: session.id });
          this._pendingNativeKey = null;
          this._pendingNativeKeyPhysicalCode = null;
          this._nativeSlatePressedAt = null;
          this._pendingNativeKeyReleased = false;
          this._promoteQueuedNativeKey();
        }
        return false;
      }
      this._pendingNativeKey = null;
      this._pendingNativeKeyPhysicalCode = null;
      this._nativeSlatePressedAt = null;
      this._pendingNativeKeyReleased = false;
      session.dispatch({ type: 'confirm' });
      return true;
    },

    _consumeActiveNativeKey(/** @type {any} */ snap, /** @type {any} */ action) {
      // Original ID3 direction codes survive KeyProc and move again at
      // each Render; ACK/layer/CLR and unused active keys are one-shot.
      if (!(session.id === 3 && action?.kind === 'move' && this._nativeSlateKeyHeld)) {
        this._pendingNativeKey = null;
        this._pendingNativeKeyPhysicalCode = null;
        this._nativeSlatePressedAt = null;
        this._pendingNativeKeyReleased = false;
      }
      if (session.id === 0) this._consumeNativeWallKey(snap, action);
      else if (session.id === 2) this._consumeNativePuzzleKey(action);
      else if (session.id === 3) this._consumeNativeSlateKey(action);
      else this._consumeNativeLockKey(snap, action);
    },

    _consumeNativeWallKey(/** @type {any} */ snap, /** @type {any} */ action) {
      if (action?.kind === 'move') {
        const next = wallMove(snap.selected, action.direction);
        if (next !== snap.selected) session.dispatch({ type: 'select', index: next });
      } else if (action?.kind === 'confirm') {
        session.dispatch({ type: 'hit', index: snap.selected, deferSuccessToProcess: true });
        // Queue one visual hit, including capped15->15, before Process.
        // The callback must not sync-paint or dispatch another action.
        onNativeWallHit({ index: snap.selected, before: snap, after: session.snapshot() });
      }
    },

    _consumeNativePuzzleKey(/** @type {any} */ action) {
      if (action?.kind === 'cell') session.dispatch({ type: 'move', cell: action.cell });
      else if (action?.kind === 'confirm') session.dispatch({ type: 'confirm' });
    },

    _consumeNativeSlateKey(/** @type {any} */ action) {
      if (action?.kind === 'move') {
        // Sla_Move 0x52e40 samples at movement, after frame bookkeeping;
        // a zero press anchor bypasses its strict >500ms speed test.
        const elapsed = this._nativeSlatePressedAt ? nativeNow() - this._nativeSlatePressedAt : 0;
        const heldMs = this._nativeSlatePressedAt !== null && Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0;
        session.dispatch({ type: 'slateMove', direction: action.direction, heldMs });
      }
      else if (action?.kind === 'layer') session.dispatch({ type: 'selectLayer', layer: action.layer });
      else if (action?.kind === 'exit') session.dispatch({ type: 'exit' });
      // Active OK is a no-op: slate is a viewer, never an answer test.
    },

    _consumeNativeLockKey(/** @type {any} */ snap, /** @type {any} */ action) {
      if (action?.kind === 'digit') {
        session.dispatch({ type: 'digit', index: snap.selectedDigit, dir: action.dir });
      } else if (action?.kind === 'selectDigit') {
        session.dispatch({ type: 'selectDigit', index: action.index });
      } else if (action?.kind === 'confirm') {
        session.dispatch({ type: 'confirm' });
      }
    },
  };
}

/**
 * Key-up routing for held native actions (ROP1-B42/45/97/130/224).
 * @param {any} ctx
 * @returns {any}
 */
export function createKeyUpMethods(ctx) {
  const { session, nativeKeyRender, nativeDryerInput, patch } = ctx;
  return {
    // [audit-J1] Key-up release for held actions (ID1 steam heat).
    // Pointer-domain UPs (lift, cancel, stale, pause or size flush) share
    // the keyboard OK-key release. Approved ROP1-B42: stamp a live hold or
    // a hold abandoned by cancelPress; a release with no hold does not.
    // The host only decides deliver-vs-drop.
    routeKeyUp(/** @type {any} */ event, /** @type {any} */ { touchRelease = false } = {}) {
      // LoadFrame_SetElementFunc 0x4d51c gives both key callbacks NullKey;
      // mini input begins only after LoadRes -> Finalize 0x4d69c.
      if (this.destroyed || !this.ready || this.finished) return false;
      const dryerOkRelease = isDryerOkReleaseKey(event);
      // v6 lambda$queueKey (mid 188 @0x3cea8 pc 0x00-0x10) drops key UP
      // while the pause stands: hidden key releases never reach the guest
      // (retained one-shot keys survive; Approved ROP1-B103/ROP1-B113 clear
      // held directions/dryer holds and ignored popup keys on Hide).
      // Synthetic touch-UP flushes run while still active pre-pause.
      if (!this.active) return false;
      if (isHiddenNativeKeyUpDrop(touchRelease, nativeDryerInput, nativeKeyRender)) return false;
      const releasedPhysicalCode = touchRelease ? null : physicalNativeKeyCode(event);
      const released = (nativeKeyRender || nativeDryerInput)
        ? normalizedNativeKey({ key: event?.key, code: event?.code })
        : null;
      if ((nativeKeyRender || nativeDryerInput)
        && isUnmappedNativeKeyUpDrop(released, releasedPhysicalCode, this._activeNativePhysicalCode())) {
        // MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x15..0x19) drops
        // unmapped UPs. Release follows physical key identity even after
        // focus/modifier/layout changes, so do not apply key-down guards here.
        return false;
      }
      if (nativeKeyRender) return this._routeNativeRenderKeyUp(released, releasedPhysicalCode);
      if (session.id === 1) return this._routeDryerKeyUp(released, releasedPhysicalCode, dryerOkRelease);
      return false;
    },

    _activeNativePhysicalCode() {
      if (this._queuedNativeKeys.length > 0) {
        const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
        return !tail.released ? tail.physicalCode : null;
      }
      return this._pendingNativeKey !== null && !this._pendingNativeKeyReleased
        ? this._pendingNativeKeyPhysicalCode
        : null;
    },

    _clearNativeRenderLatch() {
      this._pendingNativeKey = null;
      this._pendingNativeKeyPhysicalCode = null;
      this._nativeSlatePressedAt = null;
      this._pendingNativeKeyReleased = false;
    },

    _routeNativeRenderKeyUp(/** @type {any} */ released, /** @type {any} */ releasedPhysicalCode) {
      // Approved ROP1-B45 (S14-05): the APK clears the latch on key-up
      // before Render. The port keeps an unconsumed key for one Render.
      // A popup key Render ignores is dropped only if that key-up already
      // happened; a key that is still down stays latched.
      const hadKey = this._pendingNativeKey !== null || this._nativeSlateKeyHeld;
      if (this._queuedNativeKeys.length > 0) {
        const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
        if (!tail.released
          && !sameLatchedNativeKey(tail.event, released, tail.physicalCode, releasedPhysicalCode)) {
          if (patch.enabled('ROP1-B130')) return true;
          // Strict ROP1-B130: MiniGame_KeyReleased 0x53f54..0x53f60 clears
          // the single latch on any key-up.
          tail.released = true;
          tail.slateKeyHeld = false;
          this._clearQueuedNativeKeys();
          this._nativeSlateKeyHeld = false;
          this._clearNativeRenderLatch();
          return hadKey;
        }
        tail.released = true;
        tail.slateKeyHeld = false;
        return true;
      }
      if (this._pendingNativeKey !== null
        && !sameLatchedNativeKey(
          this._pendingNativeKey,
          released,
          this._pendingNativeKeyPhysicalCode,
          releasedPhysicalCode,
        )) {
        // Approved ROP1-B130 (S14-01, round 14): the APK clears the latch on any key-up (MiniGame_KeyReleased 0x53f54..0x53f60); the port clears the latch only when the released key is the latched key.
        if (patch.enabled('ROP1-B130')) return hadKey;
        this._nativeSlateKeyHeld = false;
        this._clearNativeRenderLatch();
        return hadKey;
      }
      if (session.id === 3) this._nativeSlateKeyHeld = false;
      if (this._nativeKeyConsumed) {
        this._clearNativeRenderLatch();
      } else if (this._pendingNativeKey !== null) {
        if (patch.enabled('ROP1-B45')) {
          this._pendingNativeKeyReleased = true;
          patch.fired('ROP1-B45', 'minigame.routeKeyUp.retainUnconsumed', { id: session.id });
        } else {
          // Strict ROP1-B45: KeyReleased 0x53f5c clears the latch before Render.
          this._clearNativeRenderLatch();
        }
      }
      return hadKey;
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createTailMethods(ctx) {
  const { session, nativeDryerInput } = ctx;
  return {
    // Approved ROP1-B224 (S13-01): a visible-blur or Hide cancel between an
    // active Dry direction tap and its Render drops that retained move; the
    // APK's delivered key-up had already cleared the latch at 0x53f60, so no
    // direction may apply after focus or visibility returns. Popup keys and
    // OK holds keep their ROP1-B45/B113 lifetime.
    dropRetainedNativeMove() {
      if (!nativeDryerInput || this.destroyed || this.finished) return false;
      if (this._pendingNativeKey === null || !this._pendingNativeKeyReleased) return false;
      if (session.snapshot().popup !== -1) return false;
      if (minigameKeyAction(1, this._pendingNativeKey)?.kind !== 'move') return false;
      this._pendingNativeKey = null;
      this._pendingNativeKeyPhysicalCode = null;
      this._pendingNativeKeyReleased = false;
      // The ROP1-B130 queue only exists behind the retained first slot.
      // MiniGame_KeyProc 0x542d0 returns while the latch is -9999, so a queue
      // left without a pending key would never be promoted (KeyPressed
      // 0x54010..0x5402c would also refuse every later press). The focus-loss
      // cancel retires the whole pre-blur Dry sequence, exactly like Hide
      // (B113), instead of stranding it.
      this._clearQueuedNativeKeys();
      return true;
    },

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      this.active = false;
      this._nativeAppInputInactive = false;
      this._pendingNativeKey = null;
      this._pendingNativeKeyPhysicalCode = null;
      this._pendingNativeKeyReleased = false;
      this._nativeSlateKeyHeld = false;
      this._clearQueuedNativeKeys();
      this._pendingNativeSlatePoint = null;
      this._pendingNativePuzzlePoint = null;
      this._pendingNativeWallPoint = null;
      this._pendingNativeDryerPoint = null;
      this._clearNativeLockInput();
      this._nativeSlatePressedAt = null;
      this._stopFrames();
      this._syncTimer();
    },
  };
}
