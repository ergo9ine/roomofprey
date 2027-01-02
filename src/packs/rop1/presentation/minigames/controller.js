// @ts-check
/**
 * View-owned minigame controller: one monotonic active clock, one paint
 * loop, stable hold lifetime. The host must NOT tick the session while
 * this controller runs. Browser-safe; DOM-free (the view wires DOM).
 */
import { MiniGameSession } from '../../domain/minigames/session.js';
import { DRY_CHECK_IDX } from '../../domain/minigames/constants.js';
import { digitOf, isAltChordHashStar, isEditableTarget, isGuardedKeyEvent, minigameKeyAction, wallMove } from '../../domain/minigames/input.js';
import { createGestureGate } from '../../../../ui/gesture-gate.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

/** Scheduler gaps above this are not charged (hidden tab / suspend). */
export const FRAME_GAP_CLAMP_MS = 250;

/**
 * One controller's Pack 1 PatchPolicy gate. Every behavioural site resolves
 * `enabled()` first; `fired()` repeats that check so a `'strict-original'`
 * policy (or a `{ overrides: { 'ROP1-Bxx': false } }` table) emits no events.
 * @param {any} policy
 * @returns {any}
 */
function createPatchGate(policy) {
  const active = /** @type {any} */ (policy ?? getActivePatchPolicy());
  return Object.freeze({
    enabled: (/** @type {any} */ id) => active.isEnabled(id),
    fired: (/** @type {any} */ id, /** @type {any} */ site, /** @type {any} */ detail = null) => {
      if (active.isEnabled(id)) active.patchFired({ id, site, detail });
    },
  });
}

/** Validate the controller's required callbacks in one shallow pass. @param {any} entries */
function requireControllerFunctions(entries) {
  for (const [name, fn] of entries) {
    if (typeof fn !== 'function') throw new TypeError(`minigame controller: ${name}() required`);
  }
}

const defaultScheduler = () => {
  const raf = globalThis.requestAnimationFrame?.bind(globalThis);
  const caf = globalThis.cancelAnimationFrame?.bind(globalThis);
  if (typeof raf !== 'function' || typeof caf !== 'function') {
    throw new Error('minigame controller: scheduler required (no rAF in this environment)');
  }
  return { requestFrame: raf, cancelFrame: caf };
};

const defaultNow = () => {
  const perf = globalThis.performance;
  if (perf && typeof perf.now === 'function') return perf.now();
  return Date.now();
};

/** Native ftime wall clock, used only as the ID1 default when ROP1-B83 is off. */
const wallNow = () => Date.now();

/**
 * Build the mutable controller state bag (behaviour-neutral extraction).
 * @param {any} session
 * @param {any} deps
 * @param {any} native
 */
function createControllerState(session, deps, native) {
  return {
    session,
    active: true,
    ready: deps.ready !== false,
    destroyed: false,
    finished: false,
    nativeKeyRender: native.nativeKeyRender,
    nativeDryerInput: native.nativeDryerInput,
    nativeAppTimer: native.nativeAppTimer,
    // Native steam pointer tracking (v6 GameSurface.activeTouches): the view
    // marks every admitted pointerdown id; only a tracked UP/cancel/hide
    // delivers. Keyboard keys never mark: bare key releases keep their own
    // native contract, and only the native steam view populates this set.
    _gesture: deps.gesture ?? createGestureGate(),
    _busyFrame: deps.frame ?? deps.busyFrame ?? null,
    _viewSize: null,
    // Approved ROP1-B256 (S13-Y01): native room/event/minigame share
    // _iKeyCode 0x8bdf0 and the entry chain never clears it (MiniGame_KeyProc
    // 0x542f0..0x54310 then eats a MENU -16 or held direction before popup 0
    // is painted). Pack 1 starts every minigame with this empty latch.
    _pendingNativeKey: null,
    _pendingNativeKeyPhysicalCode: null,
    _nativeKeyConsumed: false,
    // Set when a mapped key-up arrives before Render consumes the latch.
    _pendingNativeKeyReleased: false,
    _nativeSlateKeyHeld: false,
    _queuedNativeKeys: [],
    _pendingNativeWallPoint: null,
    _pendingNativeDryerPoint: null,
    _pendingNativeSlatePoint: null,
    _pendingNativePuzzlePoint: null,
    _pendingNativeLockPoint: null,
    // Approved ROP1-B326 (S24-01): the APK PointRelease carries no finger
    // (MainFrame_setTouchReleaseTime 0x4e0c8), so any lift ended the hold.
    // The port instead ties a steam/lock hold to the pointer that started
    // it; only that pointer's UP ends it (cancel/flush still ends it).
    _dryerHoldPointerId: null,
    _lockHoldPointerId: null,
    _nativeLockPressedAt: null,
    _nativeLockReleased: true,
    _nativeLockDirection: null,
    _nativeLockIndex: null,
    _nativeLockCounter: -1,
    _nativeSlatePressedAt: null,
    _lastDryerPaint: native.nativeDryerInput ? session.snapshot() : null,
    _nativeDryerPressRevision: 0,
    nowMs: 0,
    _lastT: native.nativeDryerInput && deps.ready !== false ? native.nativeNow() : null,
    _frameId: null,
    _lastTimerPaused: null,
    _nativeAppInactive: false,
    _nativeAppInputInactive: false,
    _nativeAppHideAt: null,
    _lastPopup: session.snapshot().popup,
  };
}

/** Normalize a KeyboardEvent into the native MiniGame key vocabulary. @param {any} event @returns {any} */
function normalizedNativeKey(event) {
  // S22-01: the native normalization boundary — and only this boundary
  // plus the raw Slate mapper — admits the Option/AltGr symbol chord.
  // The shared guard still rejects it in legacy paths. Editable targets
  // stay typing even for the admitted chord; the physical code is still
  // recorded below so key-up releases the latch afterwards.
  if (!isAltChordHashStar(event) && isGuardedKeyEvent(event)) return null;
  if (isEditableTarget(event?.target)) return null;
  const key = event.key ?? '', code = event.code ?? '';
  // Phone symbols occupy the first slot in every family, including
  // families whose KeyProc treats them as unused (0x54010..0x5402c).
  // S22-K01 rule (1): the literal '#'/'*' characters are the phone's #/*
  // keys on key-down (Shift+3/Shift+8); plain 3/8 keep their digit slots.
  // Both literal symbols resolve immediately after the guards, before
  // every physical-code alias (Escape/Enter/Space, arrows, Numpad
  // aliases), so an AltGr '#' that reports code Space or ArrowLeft
  // is still '#' (phone 35 -> MiniGame_KeyProc 0x54540 -> layer 2) and
  // an AltGr '*' that reports Escape is still '*' (phone 42 ->
  // 0x5455c -> layer 0). ToWipiKey DEX 0x3d634 keys on the delivered
  // symbol, not the physical code.
  const alias = nativeKeyAliasKey(key, code);
  if (alias !== null) return alias;
  // A physical Digit/Numpad code is its phone digit whatever NumLock says
  // (MainActivity.toWipiKey DEX 0x3d634: KEYCODE_2/4/6/8 -> 50/52/54/56;
  // MiniGame_KeyProc 0x548bc takes 0x31..0x39 as cells 0..8 before any
  // DPAD test, so NumLock-off Numpad2 = key ArrowDown, code Numpad2 is the
  // digit 2, not DPAD_DOWN).
  const digit = digitOf(event);
  // An unused phone digit still occupies the first slot until release.
  if (digit !== null) return Object.freeze({ key: digit, code: `Digit${digit}` });
  return nativeArrowKey(key, code);
}

/** @param {any} event @returns {string | null} */
function physicalNativeKeyCode(event) {
  const code = event?.code;
  return typeof code === 'string' && code !== '' && code !== 'Unidentified' ? code : null;
}

// MainActivity.toWipiKey (DEX 0x3d634) maps Enter/DPAD_CENTER (and touch
// 0x4e124/0x4e200) to -5 and KEYCODE_5 to 53; MiniGame_KeyPressed 0x5402c
// stores that raw code without folding 53 onto -5. Match key-up by the
// recorded physical KeyboardEvent.code when present (Shift+8/Shift+3,
// NumLock or layout/IME changes alter .key between down and up) or by the
// normalized native key code.
/** @param {any} latched @param {any} released @param {any} [latchedPhysicalCode] @param {any} [releasedPhysicalCode] */
function sameLatchedNativeKey(latched, released, latchedPhysicalCode = null, releasedPhysicalCode = null) {
  if (latchedPhysicalCode !== null && releasedPhysicalCode !== null
    && latchedPhysicalCode === releasedPhysicalCode) {
    return true;
  }
  if (!latched || !released) return false;
  return latched.key === released.key && latched.code === released.code;
}

const sameLatchedDryerKey = sameLatchedNativeKey;

/** @param {number} id @param {any} keyEvent @param {any} snap */
function isPopupAckAction(id, keyEvent, snap) {
  if (!keyEvent || snap?.popup === -1) return false;
  const kind = minigameKeyAction(id, keyEvent, snap)?.kind;
  return kind === 'confirm' || kind === 'cancel';
}

/** @param {number} id @param {any} keyEvent @param {any} snap */
function hasEffectiveNativeKeyAction(id, keyEvent, snap) {
  if (!keyEvent) return false;
  if (snap?.popup !== -1) return isPopupAckAction(id, keyEvent, snap);
  const kind = minigameKeyAction(id, keyEvent, snap)?.kind;
  if (id === 0) return kind === 'move' || kind === 'confirm';
  if (id === 1) return kind === 'move' || kind === 'hold';
  if (id === 2) return kind === 'cell' || kind === 'confirm';
  if (id === 3) return kind === 'move' || kind === 'layer' || kind === 'exit';
  return kind === 'digit' || kind === 'selectDigit' || kind === 'confirm';
}

/** @param {any} normalized @param {any} [physicalCode] @param {number} [sessionId] @param {any} [now] */
function makeQueuedNativeKeyEntry(normalized, physicalCode = null, sessionId = 0, now) {
  return {
    event: normalized,
    physicalCode,
    released: false,
    slatePressedAt: sessionId === 3 ? now() : null,
    slateKeyHeld: sessionId === 3 && minigameKeyAction(3, normalized)?.kind === 'move',
    // S13-02: MiniGame_KeyPressed 0x54020..0x5408c stamps _lMouseCTime at the key-down.
    dryerPressedAt: sessionId === 1 ? now() : null,
  };
}

/** @param {any} event */
function isDryerOkReleaseKey(event) {
  const k = event?.key;
  return k === '5' || k === 'Enter' || k === ' ' || k === 'Spacebar'
    || event?.code === 'Digit5' || event?.code === 'Numpad5';
}

/** @param {any} touchRelease @param {any} nativeDryerInput @param {any} nativeKeyRender */
function isHiddenNativeKeyUpDrop(touchRelease, nativeDryerInput, nativeKeyRender) {
  return !touchRelease && (nativeDryerInput || nativeKeyRender)
    && globalThis.document?.hidden === true;
}

/** @param {any} released @param {any} releasedPhysicalCode @param {any} activePhysicalCode */
function isUnmappedNativeKeyUpDrop(released, releasedPhysicalCode, activePhysicalCode) {
  const matchesActivePhysical = activePhysicalCode !== null
    && activePhysicalCode === releasedPhysicalCode;
  return released === null && !matchesActivePhysical;
}

/** @param {string} key @param {string} code @returns {any} */
function nativeKeyAliasKey(key, code) {
  if (key === '*') return Object.freeze({ key: '*', code: 'NumpadMultiply' });
  if (key === '#') return Object.freeze({ key: '#', code: 'NumpadSubtract' });
  if (key === 'Escape' || code === 'Escape') return Object.freeze({ key: 'Escape', code: 'Escape' });
  if (key === 'Enter' || key === ' ' || key === 'Spacebar' || code === 'Enter' || code === 'Space') {
    return Object.freeze({ key: 'Enter', code: 'Enter' });
  }
  if (code === 'NumpadMultiply') return Object.freeze({ key: '*', code: 'NumpadMultiply' });
  if (code === 'NumpadSubtract') return Object.freeze({ key: '#', code: 'NumpadSubtract' });
  return null;
}

/** @param {string} key @param {string} code @returns {any} */
function nativeArrowKey(key, code) {
  for (const arrow of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    if (key === arrow || code === arrow) return Object.freeze({ key: arrow, code: arrow });
  }
  return null;
}

/** @param {any} ctl @param {any} bag */
function promoteDryerQueuedKey(ctl, bag) {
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
function lockArrowHoldOwnedByOther(ctl, bag) {
  const { patch, session, id } = bag;
  return patch.enabled('ROP1-B326') && session.snapshot().popup === -1
    && ctl._nativeLockReleased === false && ctl._lockHoldPointerId !== null
    && (ctl._nativeLockDirection !== null || ctl._pendingNativeLockPoint !== null)
    && id !== ctl._lockHoldPointerId;
}

/** @param {any} ctl @param {any} bag */
function consumePreservedLockPoint(ctl, bag) {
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
function consumeNormalLockPoint(ctl, bag) {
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
function isNativeLockRepeatInactive(ctl, bag) {
  const { nativeKeyRender, session } = bag;
  return !nativeKeyRender || ![4, 5, 6].includes(session.id)
    || ctl.destroyed || ctl.finished || !ctl.active;
}

/** @param {any} ctl @param {any} bag */
function advanceNativeLockCounter(ctl, bag) {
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
function dispatchNativeLockRepeat(ctl, bag) {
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
function consumeFrameTailInput(ctl, bag) {
  const { session, nativeKeyRender, nativeDryerInput } = bag;
  if (nativeKeyRender && session.id === 3 && ctl._consumeNativeSlatePoint()) return true;
  if (nativeKeyRender && session.id === 2 && ctl._consumeNativePuzzlePoint()) return true;
  if (nativeKeyRender && session.id >= 4 && ctl._consumeNativeLockPoint()) return true;
  if (nativeKeyRender && ctl._consumeNativeKey()) return true;
  if (nativeDryerInput && ctl._consumeNativeDryerKey()) return true;
  return false;
}

/** @param {any} ctl @param {any} bag */
function adjustDryerClockOnHide(ctl, bag) {
  const { nativeDryerInput, signedDryerWallClock, nativeNow } = bag;
  if (!nativeDryerInput || !ctl.ready) return;
  const hideClock = nativeNow();
  ctl.nowMs = ctl._inputNow(hideClock);
  ctl._lastT = ctl._lastT === null || signedDryerWallClock
    ? hideClock : Math.max(ctl._lastT, hideClock);
  ctl._nativeAppHideAt = hideClock;
}

/** @param {any} ctl @param {any} bag */
function releaseDryerHoldOnAppHide(ctl, bag) {
  const { session, patch } = bag;
  if (!patch.enabled('ROP1-B113')) return;
  const dryerSnap = session.snapshot();
  if (dryerSnap.popup === -1 && (dryerSnap.holding !== null || session.abandonedHold !== null)) {
    patch.fired('ROP1-B113', 'dryer.setActive.hideRelease', { cell: dryerSnap.holding?.index ?? null });
    ctl.release({ keyRelease: true, atMs: ctl.nowMs });
  }
}

/** @param {any} bag */
function shouldPreservePopupKeyOnHide(bag) {
  const { sessionId, popup, popupAck, patch } = bag;
  const strictPopupLatch = [0, 1].includes(sessionId)
    ? !patch.enabled('ROP1-B113')
    : !patch.enabled('ROP1-B103');
  return [0, 2, 3].includes(popup) && (popupAck || strictPopupLatch);
}

/** @param {any} ctl @param {any} bag */
function computePreserveOneShotKey(ctl, bag) {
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
function nativeAppInputInactiveFor(keys, points) {
  return points.wall || points.dryer || keys.oneShotKey
    || points.puzzle || points.slate || keys.slateKey || points.lock;
}

/** @param {any} ctl @param {any} points */
function clearUnpreservedNativePoints(ctl, points) {
  if (!points.slate) ctl._pendingNativeSlatePoint = null;
  if (!points.puzzle) ctl._pendingNativePuzzlePoint = null;
  if (!points.wall) ctl._pendingNativeWallPoint = null;
  if (!points.dryer) ctl._pendingNativeDryerPoint = null;
}

/** @param {any} ctl @param {any} bag */
function chargeHiddenSpanOnShow(ctl, bag) {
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
function resumeDryerClockAnchor(ctl, bag) {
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
function retainReleasedDryerMoveKey(ctl, bag) {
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

/** @param {any} session @param {any} nativeDryerInput @returns {any} */
function resolveDryerClockModes(session, nativeDryerInput) {
  const dryerPatchEnabled = (/** @type {any} */ id) => {
    try { return session.patchEnabled(id); } catch { return true; }
  };
  const dryerB83Enabled = nativeDryerInput && dryerPatchEnabled('ROP1-B83');
  const signedDryerWallClock = nativeDryerInput && !dryerB83Enabled
    && !dryerPatchEnabled('ROP1-B70');
  return { dryerB83Enabled, signedDryerWallClock };
}

/** @param {any} scheduler */
function assertControllerScheduler(scheduler) {
  if (typeof scheduler?.requestFrame !== 'function' || typeof scheduler?.cancelFrame !== 'function') {
    throw new TypeError('minigame controller: scheduler {requestFrame,cancelFrame} required');
  }
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
function createCoreMethods(ctx) {
  const { session, nativeKeyRender, nativeDryerInput, signedDryerWallClock, onPaint, onTimerPause, onEffects, onExit, nativeNow } = ctx;
  return {
    now() {
      return this.nowMs;
    },

    _inputNow(/** @type {any} */ sample = undefined, /** @type {any} */ appKeyRelease = false) {
      const hiddenRelease = appKeyRelease && this._nativeAppInactive;
      if (!nativeDryerInput || (!this.active && !hiddenRelease) || this._lastT === null) return this.nowMs;
      const dt = (sample === undefined ? nativeNow() : Math.trunc(sample)) - this._lastT;
      // Foreground ID1 reads the real callback clock, even between renders
      // or across a long foreground gap. Ordinary pause excludes inactivity;
      // an explicit app-hidden OK release includes that span too. Sampling
      // never changes nowMs or the hide anchor charged by the next Process.
      // Signed dryer spans (ROP1-B70 and ROP1-B83 both disabled) keep a
      // backward wall sample signed so the session's strict subtraction
      // receives it; otherwise negative spans stay excluded here.
      return this.nowMs + (Number.isFinite(dt) && (dt >= 0 || signedDryerWallClock) ? dt : 0);
    },

    _requireLive() {
      if (this.destroyed) throw new Error('minigame controller: destroyed');
      if (this.finished) throw new Error('minigame controller: session complete');
      if (!this.ready) throw new Error('minigame controller: resources loading');
    },

    _forwardEffects() {
      const fx = session.drainEffects();
      if (fx.length > 0) onEffects(fx);
    },

    _paint(/** @type {any} */ advance = false) {
      // Input/asset redraws may refresh the picture, but only the scheduled
      // frame owns sprite advancement and the native MainFrame phase.
      const snap = nativeDryerInput && !advance ? this._lastDryerPaint : session.snapshot();
      if (nativeDryerInput && advance) this._lastDryerPaint = snap;
      return onPaint(snap, { advance });
    },

    /** paused=true means the host must pause the room countdown. */
    _syncTimer() {
      const paused = this.destroyed || !this.ready || !this.active
        || this.finished || !session.timerRunning;
      if (paused !== this._lastTimerPaused) {
        this._lastTimerPaused = paused;
        onTimerPause(paused);
      }
    },

    _clearQueuedNativeKeys() {
      this._queuedNativeKeys.length = 0;
    },

    _promoteQueuedNativeKey() {
      if (this.destroyed || this.finished || !this.active || this._pendingNativeKey !== null) return;
      const next = this._queuedNativeKeys.shift();
      if (!next) return;
      this._pendingNativeKey = next.event;
      this._pendingNativeKeyPhysicalCode = next.physicalCode ?? null;
      this._nativeKeyConsumed = false;
      this._pendingNativeKeyReleased = next.released;
      if (session.id === 3) {
        this._nativeSlatePressedAt = next.slatePressedAt;
        this._nativeSlateKeyHeld = next.slateKeyHeld;
      } else if (nativeDryerInput && session.id === 1) {
        promoteDryerQueuedKey(this, { session, nativeNow, next });
      }
    },

    _checkFinish(/** @type {any} */ receipt = undefined) {
      if (this.finished || session.peekResult() === null) return false;
      this.finished = true;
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
      // Approved ROP1-B326 (S24-01): finishing clears the hold pointer too.
      this._dryerHoldPointerId = null;
      this._clearNativeLockInput();
      this._nativeSlatePressedAt = null;
      const result = session.takeResult();
      this._stopFrames();
      this._syncTimer();
      onExit(result, receipt);
      return true;
    },

    _checkNativeAck(/** @type {any} */ boundary = 'semantic-action') {
      const outcome = session.peekResult()?.outcome;
      const slateRenderReturn = nativeKeyRender && session.id === 3
        && outcome === 'return' && boundary === 'scheduled-render';
      if (!(nativeKeyRender || nativeDryerInput)
        || (!['success', 'failure'].includes(outcome) && !slateRenderReturn)) return false;
      return this._checkFinish({ kind: 'native-key-render-exit', boundary, session, controller: this });
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
function createDryerInputMethods(ctx) {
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
function createPointMethods(ctx) {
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
function createLockInputMethods(ctx) {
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
function createLockLoopMethods(ctx) {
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

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
function createFrameMethods(ctx) {
  const { session, nativeKeyRender, nativeDryerInput, nativeWallClock, signedDryerWallClock, onFrame, scheduler, nowFn, nativeNow } = ctx;
  return {
    _afterAction() {
      this._forwardEffects();
      if (this._checkNativeAck()) return session.snapshot();
      if (nativeDryerInput) {
        // Key callbacks own timestamps/hold lifetime, not Process or draw.
        this._syncTimer();
        this._checkFinish();
        return session.snapshot();
      }
      const consumed = this._paint() === true;
      if (consumed || this.destroyed || this.finished || !this.active) return session.snapshot();
      this._lastPopup = session.snapshot().popup;
      this._syncTimer();
      this._checkFinish();
      return session.snapshot();
    },

    _stopFrames() {
      if (this._frameId !== null) {
        scheduler.cancelFrame(this._frameId);
        this._frameId = null;
      }
    },

    _schedule() {
      if (this.destroyed || !this.ready || !this.active || this.finished || this._frameId !== null) return;
      this._frameId = scheduler.requestFrame((/** @type {any} */ t) => this._frame(t));
    },

    _advanceFrameClock() {
      const t = nativeWallClock ? nativeNow() : nowFn();
      if (this._lastT === null) {
        this._lastT = t;
        return;
      }
      let dt = t - this._lastT;
      this._lastT = signedDryerWallClock ? t : nativeWallClock ? Math.max(this._lastT, t) : t;
      if (!Number.isFinite(dt) || (!(dt >= 0) && !signedDryerWallClock)
        || (!nativeDryerInput && dt > FRAME_GAP_CLAMP_MS)) dt = 0;
      this.nowMs += dt;
    },

    _consumePendingFrameInput() {
      // Original MiniGame_Render checks the pending touch before KeyProc.
      if (nativeDryerInput) this._consumeNativeDryerPoint();
      if (nativeKeyRender && session.id === 0) this._consumeNativeWallPoint();
      return consumeFrameTailInput(this, { session, nativeKeyRender, nativeDryerInput });
    },

    _tickFrameProcess() {
      session.tick(this.nowMs, nativeDryerInput
        ? { nativeDryerNow: () => this._inputNow(nativeNow()) }
        : nativeKeyRender && session.id === 0 ? { nativeWallProcess: true } : undefined);
      const dryer = nativeDryerInput ? session.snapshot() : null;
      if (dryer?.popup === 2 && DRY_CHECK_IDX.every((i) => dryer.stages[i] === 2)) {
        // MiniGame_Process 0x53ce8..0x53d38 tests the previous stages before
        // the popup guard. 0x53ea4..0x53eb8 clears the key on every solved
        // frame, including an ignored direction under the success popup.
        this._pendingNativeKey = null;
        this._pendingNativeKeyPhysicalCode = null;
        this._pendingNativeKeyReleased = false;
        this._clearQueuedNativeKeys();
      }
      if ((nativeKeyRender && session.id === 0) || nativeDryerInput) {
        // Process -> SetPop 0x53894 pauses before its popup sound.
        this._syncTimer();
        this._forwardEffects();
        if (this.destroyed || this.finished || !this.active) return true;
      }
      return false;
    },

    _renderFrameTail() {
      const before = session.snapshot().popup;
      const consumed = this._paint(true) === true;
      if (consumed || this.destroyed || this.finished || !this.active) return;
      session.didRender();
      this._forwardEffects();
      const snap = session.snapshot();
      this._lastPopup = snap.popup;
      if (snap.popup !== before) {
        // Only repaint when the acknowledgment itself changed the popup.
        // A popup opened in tick was already painted above; repainting it
        // would advance the view's sprite animation twice in one frame.
        const consumedRepaint = this._paint() === true;
        if (consumedRepaint || this.destroyed || this.finished || !this.active) return;
      }
      this._syncTimer();
      if (!this._checkFinish()) this._schedule();
    },

    _frame() {
      this._frameId = null;
      if (this.destroyed || !this.ready || !this.active || this.finished) return;
      onFrame();
      if ((nativeKeyRender || nativeDryerInput) && (this.destroyed || !this.active || this.finished)) return;
      this._advanceFrameClock();
      if (this._consumePendingFrameInput()) return;
      if (this._tickFrameProcess()) return;
      this._renderFrameTail();
    },

    /** Advance one frame synchronously (tests / host-driven schedulers). */
    step() {
      if (this.destroyed || !this.ready || !this.active || this.finished) return session.snapshot();
      this._frameId = null;
      this._frame();
      return session.snapshot();
    },
  };
}

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
function createDryerActionMethods(ctx) {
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
function createPointerMethods(ctx) {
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
function createPointerMiscMethods(ctx) {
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
function createLifecycleMethods(ctx) {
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
function createHidePreserveMethods(ctx) {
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
function createHideApplyMethods(ctx) {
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

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
function createMiscMethods(ctx) {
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

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
function createRouteMethods(ctx) {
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
function createAdmitMethods(ctx) {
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
function createDryerRouteMethods(ctx) {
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
function createLegacyRouteMethods(ctx) {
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

/**
 * Consume the latched native key inside MiniGame_Render's KeyProc.
 * @param {any} ctx
 * @returns {any}
 */
function createNativeKeyMethods(ctx) {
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
function createKeyUpMethods(ctx) {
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
function createDryerKeyUpMethods(ctx) {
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

/**
 * Controller method group (behaviour-neutral extraction).
 * @param {any} ctx
 * @returns {any}
 */
function createTailMethods(ctx) {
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

const CONTROLLER_METHOD_FACTORIES = Object.freeze([
  createCoreMethods,
  createDryerInputMethods,
  createPointMethods,
  createLockInputMethods,
  createLockLoopMethods,
  createNativeKeyMethods,
  createFrameMethods,
  createDryerActionMethods,
  createPointerMethods,
  createPointerMiscMethods,
  createLifecycleMethods,
  createHidePreserveMethods,
  createHideApplyMethods,
  createMiscMethods,
  createRouteMethods,
  createAdmitMethods,
  createDryerRouteMethods,
  createLegacyRouteMethods,
  createKeyUpMethods,
  createDryerKeyUpMethods,
  createTailMethods,
]);

/** Resolve the controller's optional callbacks in one place. @param {any} deps @returns {any} */
function resolveControllerCallbacks(deps) {
  return {
    onPaint: deps.onPaint ?? (() => {}),
    onFrame: deps.onFrame ?? (() => {}),
    onTimerPause: deps.onTimerPause ?? (() => {}),
    onEffects: deps.onEffects ?? (() => {}),
    onExit: deps.onExit ?? (() => {}),
    onNativeWallHit: deps.onNativeWallHit ?? (() => {}),
    onNativeWallPoint: deps.onNativeWallPoint ?? (() => null),
    onNativeDryerPoint: deps.onNativeDryerPoint ?? (() => null),
    onNativeSlatePoint: deps.onNativeSlatePoint ?? (() => {}),
    onNativePuzzlePoint: deps.onNativePuzzlePoint ?? (() => {}),
    onNativeLockPoint: deps.onNativeLockPoint ?? (() => null),
  };
}

/** @param {any} session @param {any} [deps] @returns {any} */
export function createMiniGameController(session, deps = {}) {
  if (!(session instanceof MiniGameSession)) {
    throw new TypeError('minigame controller: MiniGameSession required');
  }
  const patch = createPatchGate(deps.patchPolicy);
  // A caller-supplied controller policy also governs its session when the
  // session did not choose one of its own. This propagation is what makes
  // the session's ROP1-B70/B83 wall-clock gate follow the host policy:
  // patched clamps negative native spans (firing the patch), while
  // strict-original preserves the APK's signed subtraction.
  if (deps.patchPolicy && session.patchPolicy == null) session.patchPolicy = deps.patchPolicy;
  const nativeKeyRender = deps.nativeKeyRender === true && [0, 2, 3, 4, 5, 6].includes(session.id);
  const nativeDryerInput = deps.nativeDryerInput === true && session.id === 1;
  const nativeWallClock = deps.nativeKeyRender === true || deps.nativeDryerInput === true;
  // Approved ROP1-B70 (S18-08): APK hold/heat clocks use wall time; use the monotonic default clock and exclude negative elapsed time.
  // Approved ROP1-B83 (S21-23): APK holds use ftime wall time; use the monotonic performance clock instead.
  // WEB-03: the session's effective B83 (after the propagation above, so a
  // host/controller-only policy governs too) selects the ID1 DEFAULT clock:
  // B83 on keeps the monotonic performance default, B83 off follows the
  // native wall clock. An injected `deps.now` always wins, and non-dryer
  // timing is untouched. Negative spans stay excluded while either
  // ROP1-B70 or ROP1-B83 is enabled (the session gate); only when both are
  // disabled does the controller keep backward spans signed for it.
  // A detached harness policy may reject an ID at creation; keep the
  // previous monotonic default then instead of failing the mount.
  const { dryerB83Enabled, signedDryerWallClock } = resolveDryerClockModes(session, nativeDryerInput);
  const nowFn = deps.now ?? (nativeDryerInput && !dryerB83Enabled ? wallNow : defaultNow);
  if (nativeWallClock) /** @type {any} */ (session).nativeWallClock = true;
  // MC_knlCurrentTime/currentTime (0x620bc, 0x690c8..0x690e0) samples
  // integer milliseconds. Quantize each native sample before subtraction.
  const nativeNow = () => Math.trunc(nowFn());
  const scheduler = deps.scheduler ?? defaultScheduler();
  const {
    onPaint, onFrame, onTimerPause, onEffects, onExit, onNativeWallHit,
    onNativeWallPoint, onNativeDryerPoint, onNativeSlatePoint, onNativePuzzlePoint, onNativeLockPoint,
  } = resolveControllerCallbacks(deps);
  // Pack1's KeyPressed stores a first-key latch. Render owns KeyProc,
  // then Process and paint. ID3 retains direction keys until release.
  // ID1 active heat stays on its callback clock. Its instruction and
  // result popups share the unconsumed-tap rule below (ROP1-B45).
  // Approved ROP1-B84 (S21-27): APK leaves hidden mini gas running; retain input lifetime here and pause gas in _syncTimer.
  const nativeAppTimer = nativeDryerInput || nativeKeyRender;
  requireControllerFunctions([
    ['onNativeWallHit', onNativeWallHit], ['onNativeWallPoint', onNativeWallPoint],
    ['onNativeDryerPoint', onNativeDryerPoint], ['onNativeSlatePoint', onNativeSlatePoint],
    ['onNativePuzzlePoint', onNativePuzzlePoint], ['onNativeLockPoint', onNativeLockPoint],
  ]);
  if (typeof nowFn !== 'function') throw new TypeError('minigame controller: now() required');
  assertControllerScheduler(scheduler);
  const ctx = {
    session, patch, nativeKeyRender, nativeDryerInput, nativeAppTimer, nativeWallClock, signedDryerWallClock,
    onPaint, onFrame, onTimerPause, onEffects, onExit,
    onNativeWallHit, onNativeWallPoint, onNativeDryerPoint, onNativeSlatePoint,
    onNativePuzzlePoint, onNativeLockPoint, scheduler, nowFn, nativeNow,
  };
  const ctl = Object.assign(
    createControllerState(session, deps, { nativeKeyRender, nativeDryerInput, nativeAppTimer, nativeNow }),
    ...CONTROLLER_METHOD_FACTORIES.map((create) => create(ctx)),
  );
  ctl._syncTimer();
  if (deps.autoStart !== false) ctl._schedule();
  return ctl;
}
