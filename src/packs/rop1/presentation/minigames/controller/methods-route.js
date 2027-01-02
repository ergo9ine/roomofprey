// @ts-check
/** Key routing/admission method group for the minigame controller. */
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
} from './native-key.js';

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createRouteMethods(ctx) {
  const { session, nativeKeyRender, nativeDryerInput, patch, nativeNow } = ctx;
  return {
    // [audit-J1] Native key routing for minigames 0..6
    routeKeyEvent(/** @type {any} */ event) {
      if (this.destroyed || !this.ready || !this.active || this.finished) return { handled: false, action: null };
      if ((nativeDryerInput || nativeKeyRender) && globalThis.document?.hidden === true) return { handled: false, action: null };
      const snap = session.snapshot();
      if (nativeKeyRender) return this._routeNativeRenderKeyDown(event, snap);
      if (nativeDryerInput) return this._routeNativeDryerKeyDown(event, snap);
      return this._routeLegacyKeyDown(event, snap);
    },

    _routeNativeRenderKeyDown(/** @type {any} */ event, /** @type {any} */ snap) {
      const normalized = normalizedNativeKey(event);
      if (normalized === null) return { handled: false, action: null };
      if (this._dropRepeatingPopupAck(event, snap, normalized)) {
        return { handled: true, action: null, pending: false };
      }
      // Approved ROP1-B130 (S14-01, round 14): the APK drops every key-down while _iKeyCode != -9999 (MiniGame_KeyPressed 0x54010..0x54018); the port allows a press when the latched key is no longer physically held, queuing it after any released unconsumed action retained by ROP1-B45 (popup ack stays single-action), and popup touch acknowledgement is never swallowed.
      if (snap.popup !== -1 && event?.touchAck === true) {
        return this._admitPopupTouchAck(normalized, false);
      }
      const physicalCode = event?.pointer === true ? null : physicalNativeKeyCode(event);
      return this._admitNativeKeyDown(event, snap, normalized, physicalCode);
    },

    _dropRepeatingPopupAck(/** @type {any} */ event, /** @type {any} */ snap, /** @type {any} */ normalized) {
      // Approved ROP1-B127 (S13-V01, round 14): MiniGame_KeyPressed 0x53ff0 latches any ACTION_DOWN when _iKeyCode is -9999 (no repeat filter); KeyProc 0x542f8..0x54390 / 0x54360..0x5438c then acknowledges popup 0/2/3 on OK (-5), '5' (0x35) or CLR (-16). The port drops only auto-repeating acknowledge keys (confirm/cancel) while a popup is open; other repeats still occupy the first-key slot (0x54010..0x5402c / 0x5430c).
      if (snap.popup === -1 || event?.repeat !== true) return false;
      const kind = minigameKeyAction(session.id, normalized, snap)?.kind;
      if (!['confirm', 'cancel'].includes(/** @type {any} */ (kind)) || !patch.enabled('ROP1-B127')) return false;
      patch.fired('ROP1-B127', 'minigame.routeKeyEvent.repeatAck', { popup: snap.popup, id: session.id });
      return true;
    },

    _admitPopupTouchAck(/** @type {any} */ normalized, /** @type {any} */ dryer) {
      const occupied = this._pendingNativeKey !== null;
      if (!patch.enabled('ROP1-B130')) {
        if (occupied) return { handled: true, action: null, pending: true };
      } else if (occupied) {
        patch.fired('ROP1-B130', 'minigame.routeKeyEvent.popupTouchAck', { id: session.id });
      }
      this._clearQueuedNativeKeys();
      this._pendingNativeKey = normalized;
      this._pendingNativeKeyPhysicalCode = null;
      this._nativeKeyConsumed = false;
      this._pendingNativeKeyReleased = false;
      if (dryer) {
        this._nativeDryerPressRevision++;
      } else {
        if (session.id === 3) this._nativeSlatePressedAt = nativeNow();
        this._nativeSlateKeyHeld = false;
      }
      return { handled: true, action: null, pending: true };
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createAdmitMethods(ctx) {
  const { session, patch, nativeNow } = ctx;
  return {
    _admitNativeKeyDown(/** @type {any} */ event, /** @type {any} */ snap, /** @type {any} */ normalized, /** @type {any} */ physicalCode) {
      if (event?.pointer === true) return this._admitPointerNativeKey(normalized);
      if (!patch.enabled('ROP1-B130')) return this._admitSingleLatchKey(normalized, physicalCode);
      if (this._queuedNativeKeys.length > 0) return this._queueNativeKeyDown(normalized, physicalCode, snap);
      if (this._pendingNativeKey !== null && this._pendingNativeKeyReleased
        && hasEffectiveNativeKeyAction(session.id, this._pendingNativeKey, snap)
        && !(isPopupAckAction(session.id, this._pendingNativeKey, snap)
          && isPopupAckAction(session.id, normalized, snap))) {
        patch.fired('ROP1-B130', 'minigame.routeKeyEvent.queueReleasedPress', { id: session.id });
        this._queuedNativeKeys.push(makeQueuedNativeKeyEntry(normalized, physicalCode, session.id, nativeNow));
        return { handled: true, action: null, pending: true };
      }
      const canTakeLatch = this._pendingNativeKey === null || this._pendingNativeKeyReleased;
      if (canTakeLatch) {
        if (this._pendingNativeKey !== null) {
          patch.fired('ROP1-B130', 'minigame.routeKeyEvent.reclaimReleasedLatch', { id: session.id });
        }
        this._takeNativeKeyLatch(normalized, physicalCode);
      }
      return { handled: true, action: null, pending: true };
    },

    _admitSingleLatchKey(/** @type {any} */ normalized, /** @type {any} */ physicalCode) {
      // Native MiniGame_KeyPressed 0x54010..0x54018 drops every key-down while
      // _iKeyCode is occupied; only a fully cleared latch takes a new key.
      if (this._pendingNativeKey !== null) return { handled: true, action: null, pending: true };
      this._takeNativeKeyLatch(normalized, physicalCode);
      return { handled: true, action: null, pending: true };
    },

    _takeNativeKeyLatch(/** @type {any} */ normalized, /** @type {any} */ physicalCode) {
      this._pendingNativeKey = normalized;
      this._pendingNativeKeyPhysicalCode = physicalCode;
      this._nativeKeyConsumed = false;
      this._pendingNativeKeyReleased = false;
      if (session.id === 3) this._nativeSlatePressedAt = nativeNow();
      // GameFrame_IsDirectionKey 0x3c43c is true for -1..-4 and ASCII
      // 0x32/0x34/0x36/0x38 ('2','4','6','8'). ID3 KeyProc 0x54474
      // routes those to Sla_Move, and 0x54b9c retains them while held.
      this._nativeSlateKeyHeld = session.id === 3
        && minigameKeyAction(3, normalized)?.kind === 'move';
    },

    _admitPointerNativeKey(/** @type {any} */ normalized) {
      if (!patch.enabled('ROP1-B130')) return this._admitSingleLatchKey(normalized, null);
      // KeyPressed(-5/-16) returns at 0x54018 while _iKeyCode is owned. The
      // newest chained key that is still down owns it; the older released
      // taps were cleared by their key-ups (0x53f54..0x53f60). The
      // promoted held key keeps its ID3 press stamp/direction latch
      // (KeyProc 0x54b9c) exactly like a queue promotion.
      const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
      if (tail && !tail.released) {
        if (this._pendingNativeKey !== null) {
          patch.fired('ROP1-B130', 'minigame.routeKeyEvent.promoteHeldPointer', { id: session.id });
        }
        this._pendingNativeKey = tail.event;
        this._pendingNativeKeyPhysicalCode = tail.physicalCode ?? null;
        this._nativeKeyConsumed = false;
        this._pendingNativeKeyReleased = false;
        if (session.id === 3) {
          this._nativeSlatePressedAt = tail.slatePressedAt;
          this._nativeSlateKeyHeld = tail.slateKeyHeld;
        }
        this._clearQueuedNativeKeys();
        return { handled: true, action: null, pending: true };
      }
      this._clearQueuedNativeKeys();
      if (this._pendingNativeKey === null || this._pendingNativeKeyReleased) {
        if (this._pendingNativeKey !== null) {
          patch.fired('ROP1-B130', 'minigame.routeKeyEvent.pointerReclaim', { id: session.id });
        }
        this._takeNativeKeyLatch(normalized, null);
      }
      return { handled: true, action: null, pending: true };
    },

    _queueNativeKeyDown(/** @type {any} */ normalized, /** @type {any} */ physicalCode, /** @type {any} */ snap) {
      const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
      if (tail.released
        && !(isPopupAckAction(session.id, this._pendingNativeKey, snap)
          && isPopupAckAction(session.id, normalized, snap))) {
        const postSnap = snap.popup === 0 && isPopupAckAction(session.id, this._pendingNativeKey, snap)
          ? { ...snap, popup: -1 }
          : snap;
        if (!hasEffectiveNativeKeyAction(session.id, tail.event, postSnap) || this._queuedNativeKeys.length >= 8) {
          this._queuedNativeKeys[this._queuedNativeKeys.length - 1] = makeQueuedNativeKeyEntry(normalized, physicalCode, session.id, nativeNow);
        } else {
          this._queuedNativeKeys.push(makeQueuedNativeKeyEntry(normalized, physicalCode, session.id, nativeNow));
        }
      }
      return { handled: true, action: null, pending: true };
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
export function createLegacyRouteMethods(ctx) {
  const { session, nativeDryerInput, patch } = ctx;
  return {
    _routeLegacyKeyDown(/** @type {any} */ event, /** @type {any} */ snap) {
      const action = minigameKeyAction(session.id, event, snap);
      if (!action) return { handled: false, action: null };
      if (snap.popup !== -1) {
        // Approved ROP1-B127 (S13-V01, round 14): the APK acknowledged popups on repeating OK/CLR/5; the port requires a fresh acknowledge press or touch, while other repeating keys still occupy the slot.
        if (event?.repeat === true && (action.kind === 'confirm' || action.kind === 'cancel')) {
          if (patch.enabled('ROP1-B127')) {
            patch.fired('ROP1-B127', 'minigame.routeKeyEvent.legacyRepeatAck', { popup: snap.popup, id: session.id });
            return { handled: true, action: null };
          }
        }
        if (action.kind === 'confirm' || action.kind === 'cancel') {
          this.confirm();
          return { handled: true, action };
        }
        return { handled: false, action };
      }
      return this._routeLegacyGameplay(action, snap);
    },

    _routeLegacyGameplay(/** @type {any} */ action, /** @type {any} */ snap) {
      if (session.id === 0) return this._routeLegacyWall(action, snap);
      if (session.id === 1) return this._routeLegacyDryer(action, snap);
      if (session.id === 2) return this._routeLegacyPuzzle(action, snap);
      if (session.id === 3) return this._routeLegacySlate(action, snap);
      return this._routeLegacyLock(action, snap);
    },

    _routeLegacyWall(/** @type {any} */ action, /** @type {any} */ snap) {
      if (action.kind === 'move') {
        const next = wallMove(snap.selected, action.direction);
        if (next !== snap.selected) {
          session.dispatch({ type: 'select', index: next });
          this.sync();
        }
        return { handled: true, action };
      }
      if (action.kind === 'confirm') {
        session.dispatch({ type: 'confirm' });
        this._afterAction();
        return { handled: true, action };
      }
      return { handled: false, action };
    },

    _routeLegacyDryer(/** @type {any} */ action, /** @type {any} */ snap) {
      if (action.kind === 'move') {
        const next = wallMove(snap.selected, action.direction);
        if (next !== snap.selected) {
          session.dispatch({ type: 'select', index: next });
          if (nativeDryerInput) this._afterAction();
          else this.sync();
        }
        return { handled: true, action };
      }
      if (action.kind === 'hold' || action.kind === 'confirm') {
        if (snap.holding === null) this.press(snap.selected);
        return { handled: true, action };
      }
      return { handled: false, action };
    },

    _routeLegacyPuzzle(/** @type {any} */ action, /** @type {any} */ _snap) {
      if (action.kind === 'cell') {
        session.dispatch({ type: 'move', cell: action.cell });
        this.sync();
        return { handled: true, action };
      }
      if (action.kind === 'confirm') {
        this.confirm();
        return { handled: true, action };
      }
      return { handled: false, action };
    },

    _routeLegacySlate(/** @type {any} */ action, /** @type {any} */ _snap) {
      if (action.kind === 'move') {
        session.dispatch({ type: 'slateMove', direction: action.direction });
        this.sync();
        return { handled: true, action };
      }
      if (action.kind === 'layer') {
        session.dispatch({ type: 'selectLayer', layer: action.layer });
        this.sync();
        return { handled: true, action };
      }
      if (action.kind === 'exit') {
        this.exit();
        return { handled: true, action };
      }
      return { handled: false, action };
    },

    _routeLegacyLock(/** @type {any} */ action, /** @type {any} */ snap) {
      if (action.kind === 'digit') {
        session.dispatch({ type: 'digit', index: snap.selectedDigit, dir: action.dir });
        this.sync();
        return { handled: true, action };
      }
      if (action.kind === 'selectDigit') {
        session.dispatch({ type: 'selectDigit', index: action.index });
        this.sync();
        return { handled: true, action };
      }
      if (action.kind === 'confirm') {
        this.confirm();
        return { handled: true, action };
      }
      return { handled: false, action };
    },
  };
}
