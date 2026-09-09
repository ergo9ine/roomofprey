/**
 * View-owned minigame controller: one monotonic active clock, one paint
 * loop, stable hold lifetime. The host must NOT tick the session while
 * this controller runs. Browser-safe; DOM-free (the view wires DOM).
 */
import { MiniGameSession } from './session.js';
import { DRY_CHECK_IDX } from './constants.js';
import { digitOf, isAltChordHashStar, isEditableTarget, isGuardedKeyEvent, minigameKeyAction, wallMove } from './input.js';
import { createGestureGate } from '../ui/gesture-gate.js';

/** Scheduler gaps above this are not charged (hidden tab / suspend). */
export const FRAME_GAP_CLAMP_MS = 250;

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

export function createMiniGameController(session, deps = {}) {
  if (!(session instanceof MiniGameSession)) {
    throw new TypeError('minigame controller: MiniGameSession required');
  }
  const nativeWallClock = deps.nativeKeyRender === true || deps.nativeDryerInput === true;
  // Approved ROP1-B70 (S18-08): APK hold/heat clocks use wall time; use the monotonic default clock and exclude negative elapsed time.
  // Approved ROP1-B83 (S21-23): APK holds use ftime wall time; use the monotonic performance clock instead.
  const nowFn = deps.now ?? defaultNow;
  if (nativeWallClock) session.nativeWallClock = true;
  // MC_knlCurrentTime/currentTime (0x620bc, 0x690c8..0x690e0) samples
  // integer milliseconds. Quantize each native sample before subtraction.
  const nativeNow = () => Math.trunc(nowFn());
  const scheduler = deps.scheduler ?? defaultScheduler();
  const onPaint = deps.onPaint ?? (() => {});
  const onFrame = deps.onFrame ?? (() => {});
  const onTimerPause = deps.onTimerPause ?? (() => {});
  const onEffects = deps.onEffects ?? (() => {});
  const onExit = deps.onExit ?? (() => {});
  const onNativeWallHit = deps.onNativeWallHit ?? (() => {});
  const onNativeWallPoint = deps.onNativeWallPoint ?? (() => null);
  const onNativeDryerPoint = deps.onNativeDryerPoint ?? (() => null);
  const onNativeSlatePoint = deps.onNativeSlatePoint ?? (() => {});
  const onNativePuzzlePoint = deps.onNativePuzzlePoint ?? (() => {});
  const onNativeLockPoint = deps.onNativeLockPoint ?? (() => null);
  // Pack1's KeyPressed stores a first-key latch. Render owns KeyProc,
  // then Process and paint. ID3 retains direction keys until release.
  // ID1 active heat stays on its callback clock. Its instruction and
  // result popups share the unconsumed-tap rule below (ROP1-B45).
  const nativeKeyRender = deps.nativeKeyRender === true && [0, 2, 3, 4, 5, 6].includes(session.id);
  const nativeDryerInput = deps.nativeDryerInput === true && session.id === 1;
  // Approved ROP1-B84 (S21-27): APK leaves hidden mini gas running; retain input lifetime here and pause gas in _syncTimer.
  const nativeAppTimer = nativeDryerInput || nativeKeyRender;
  const normalizedNativeKey = (event) => {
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
    if (key === '*') return Object.freeze({ key: '*', code: 'NumpadMultiply' });
    if (key === '#') return Object.freeze({ key: '#', code: 'NumpadSubtract' });
    if (key === 'Escape' || code === 'Escape') return Object.freeze({ key: 'Escape', code: 'Escape' });
    if (key === 'Enter' || key === ' ' || key === 'Spacebar' || code === 'Enter' || code === 'Space') {
      return Object.freeze({ key: 'Enter', code: 'Enter' });
    }
    if (code === 'NumpadMultiply') return Object.freeze({ key: '*', code: 'NumpadMultiply' });
    if (code === 'NumpadSubtract') return Object.freeze({ key: '#', code: 'NumpadSubtract' });
    // A physical Digit/Numpad code is its phone digit whatever NumLock says
    // (MainActivity.toWipiKey DEX 0x3d634: KEYCODE_2/4/6/8 -> 50/52/54/56;
    // MiniGame_KeyProc 0x548bc takes 0x31..0x39 as cells 0..8 before any
    // DPAD test, so NumLock-off Numpad2 = key ArrowDown, code Numpad2 is the
    // digit 2, not DPAD_DOWN).
    const digit = digitOf(event);
    // An unused phone digit still occupies the first slot until release.
    if (digit !== null) return Object.freeze({ key: digit, code: `Digit${digit}` });
    for (const arrow of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      if (key === arrow || code === arrow) return Object.freeze({ key: arrow, code: arrow });
    }
    return null;
  };
  const physicalNativeKeyCode = (event) => {
    const code = event?.code;
    return typeof code === 'string' && code !== '' && code !== 'Unidentified' ? code : null;
  };
  // MainActivity.toWipiKey (DEX 0x3d634) maps Enter/DPAD_CENTER (and touch
  // 0x4e124/0x4e200) to -5 and KEYCODE_5 to 53; MiniGame_KeyPressed 0x5402c
  // stores that raw code without folding 53 onto -5. Match key-up by the
  // recorded physical KeyboardEvent.code when present (Shift+8/Shift+3,
  // NumLock or layout/IME changes alter .key between down and up) or by the
  // normalized native key code.
  const sameLatchedNativeKey = (latched, released, latchedPhysicalCode = null, releasedPhysicalCode = null) => {
    if (latchedPhysicalCode !== null && releasedPhysicalCode !== null
      && latchedPhysicalCode === releasedPhysicalCode) {
      return true;
    }
    if (!latched || !released) return false;
    return latched.key === released.key && latched.code === released.code;
  };
  const sameLatchedDryerKey = sameLatchedNativeKey;
  const isPopupAckAction = (id, keyEvent, snap) => {
    if (!keyEvent || snap?.popup === -1) return false;
    const kind = minigameKeyAction(id, keyEvent, snap)?.kind;
    return kind === 'confirm' || kind === 'cancel';
  };
  const hasEffectiveNativeKeyAction = (id, keyEvent, snap) => {
    if (!keyEvent) return false;
    if (snap?.popup !== -1) return isPopupAckAction(id, keyEvent, snap);
    const kind = minigameKeyAction(id, keyEvent, snap)?.kind;
    if (id === 0) return kind === 'move' || kind === 'confirm';
    if (id === 1) return kind === 'move' || kind === 'hold';
    if (id === 2) return kind === 'cell' || kind === 'confirm';
    if (id === 3) return kind === 'move' || kind === 'layer' || kind === 'exit';
    return kind === 'digit' || kind === 'selectDigit' || kind === 'confirm';
  };
  const makeQueuedNativeKeyEntry = (normalized, physicalCode = null) => ({
    event: normalized,
    physicalCode,
    released: false,
    slatePressedAt: session.id === 3 ? nativeNow() : null,
    slateKeyHeld: session.id === 3 && minigameKeyAction(3, normalized)?.kind === 'move',
    // S13-02: MiniGame_KeyPressed 0x54020..0x5408c stamps _lMouseCTime at the key-down.
    dryerPressedAt: session.id === 1 ? nativeNow() : null,
  });
  if (typeof onNativeWallHit !== 'function') throw new TypeError('minigame controller: onNativeWallHit() required');
  if (typeof onNativeWallPoint !== 'function') throw new TypeError('minigame controller: onNativeWallPoint() required');
  if (typeof onNativeDryerPoint !== 'function') throw new TypeError('minigame controller: onNativeDryerPoint() required');
  if (typeof onNativeSlatePoint !== 'function') throw new TypeError('minigame controller: onNativeSlatePoint() required');
  if (typeof onNativePuzzlePoint !== 'function') throw new TypeError('minigame controller: onNativePuzzlePoint() required');
  if (typeof onNativeLockPoint !== 'function') throw new TypeError('minigame controller: onNativeLockPoint() required');
  if (typeof nowFn !== 'function') throw new TypeError('minigame controller: now() required');
  if (typeof scheduler?.requestFrame !== 'function' || typeof scheduler?.cancelFrame !== 'function') {
    throw new TypeError('minigame controller: scheduler {requestFrame,cancelFrame} required');
  }

  const ctl = {
    session,
    active: true,
    ready: deps.ready !== false,
    destroyed: false,
    finished: false,
    nativeKeyRender,
    nativeDryerInput,
    nativeAppTimer,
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
    _lastDryerPaint: nativeDryerInput ? session.snapshot() : null,
    _nativeDryerPressRevision: 0,
    nowMs: 0,
    _lastT: nativeDryerInput && deps.ready !== false ? nativeNow() : null,
    _frameId: null,
    _lastTimerPaused: null,
    _nativeAppInactive: false,
    _nativeAppInputInactive: false,
    _lastPopup: session.snapshot().popup,

    now() {
      return this.nowMs;
    },

    _inputNow(sample = undefined, appKeyRelease = false) {
      const hiddenRelease = appKeyRelease && this._nativeAppInactive;
      if (!nativeDryerInput || (!this.active && !hiddenRelease) || this._lastT === null) return this.nowMs;
      const dt = (sample === undefined ? nativeNow() : Math.trunc(sample)) - this._lastT;
      // Foreground ID1 reads the real callback clock, even between renders
      // or across a long foreground gap. Ordinary pause excludes inactivity;
      // an explicit app-hidden OK release includes that span too. Sampling
      // never changes nowMs or the hide anchor charged by the next Process.
      return this.nowMs + (Number.isFinite(dt) && dt >= 0 ? dt : 0);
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

    _paint(advance = false) {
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
        const curSnap = session.snapshot();
        const promotedAction = minigameKeyAction(1, next.event, curSnap);
        if (promotedAction?.kind === 'hold' || promotedAction?.kind === 'confirm') {
          this._nativeDryerPressRevision++;
        }
        if (!next.released && curSnap.popup === -1 && promotedAction?.kind === 'hold' && curSnap.holding === null) {
          // S13-02: start the promoted hold at the queued key-down, not the Render.
          const wallNow = nativeNow();
          const keyDownAtMs = Number.isFinite(next.dryerPressedAt)
            ? this._inputNow(wallNow) - (wallNow - next.dryerPressedAt)
            : this._inputNow(wallNow);
          session.dispatch({ type: 'press', index: curSnap.selected, atMs: keyDownAtMs });
          // Approved ROP1-B326 (S24-01): a keyboard hold has no pointer, so
          // no pointer lift ends it.
          this._dryerHoldPointerId = null;
        }
      }
    },

    _checkFinish(receipt = undefined) {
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

    _checkNativeAck(boundary = 'semantic-action') {
      const outcome = session.peekResult()?.outcome;
      const slateRenderReturn = nativeKeyRender && session.id === 3
        && outcome === 'return' && boundary === 'scheduled-render';
      if (!(nativeKeyRender || nativeDryerInput)
        || (!['success', 'failure'].includes(outcome) && !slateRenderReturn)) return false;
      return this._checkFinish({ kind: 'native-key-render-exit', boundary, session, controller: this });
    },

    _consumeNativeDryerKey() {
      const event = this._pendingNativeKey;
      if (event === null) return false;
      const snap = session.snapshot(), action = minigameKeyAction(1, event, snap);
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

    queueNativeDryerPoint(point, pointerId = 1) {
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

    queueNativeWallPoint(point) {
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

    queueNativeSlatePoint(point) {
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

    queueNativePuzzlePoint(point) {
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

    _clearNativeLockInput() {
      this._pendingNativeLockPoint = null;
      this._lockHoldPointerId = null;
      this._nativeLockPressedAt = null;
      this._nativeLockReleased = true;
      this._nativeLockDirection = null;
      this._nativeLockIndex = null;
      this._nativeLockCounter = -1;
    },

    queueNativeLockPoint(point, pointerId = 1) {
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
      const activeArrowHoldOwnedByOther = session.snapshot().popup === -1
        && this._nativeLockReleased === false && this._lockHoldPointerId !== null
        && (this._nativeLockDirection !== null || this._pendingNativeLockPoint !== null)
        && id !== this._lockHoldPointerId;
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
        this._nativeLockPressedAt = nativeNow();
        this._nativeLockCounter = -1;
        // The pending slot stays single; _consumeNativeLockPoint fires this
        // press and installs lock[6] (direction) at Render.
        this._pendingNativeLockPoint = { x: point.x, y: point.y, pointerId: id, preservedHold: true };
        return true;
      }
      this._pendingNativeLockPoint = { x: point.x, y: point.y, pointerId: id };
      // Approved ROP1-B48 (S14-08): the APK omits timestamp gate for ID6; the port records touch timestamp and allows ID6 to repeat.
      this._nativeLockPressedAt = nativeNow();
      this._nativeLockReleased = false;
      this._lockHoldPointerId = id;
      this._nativeLockCounter = -1;
      return true;
    },

    releaseNativeLockPoint(pointerId = undefined) {
      if (!nativeKeyRender || ![4, 5, 6].includes(session.id) || this.destroyed || this.finished) return false;
      // Approved ROP1-B326 (S24-01): only the pointer whose press started
      // the arrow hold ends it; an explicit other id leaves the gate alone.
      // A bare call (whole-gesture cancel) always ends it. The owner's UP
      // always closes the gate even before its point is consumed, so a
      // quick tap lifted before Render never leaves a stale owner.
      if (pointerId !== undefined) {
        const id = pointerId ?? 1;
        if (this._lockHoldPointerId !== null && id !== this._lockHoldPointerId) return false;
        // A keyboard-started hold carries no pointer (null), so finger
        // lifts never end it (approved rule).
      }
      // Release only closes the repeat gate, never the pending point slot.
      this._nativeLockReleased = true;
      this._lockHoldPointerId = null;
      return true;
    },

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
        const hit = onNativeLockPoint(point);
        if (hit?.kind === 'up' || hit?.kind === 'down') {
          const idx = Number.isInteger(hit.index) ? hit.index : session.snapshot().selectedDigit;
          this._nativeLockDirection = hit.kind;
          this._nativeLockIndex = idx;
          session.dispatch({ type: 'digit', index: idx, dir: hit.kind });
        } else {
          this._nativeLockDirection = null;
          this._nativeLockIndex = null;
          if (hit?.kind === 'digit') {
            session.dispatch({ type: 'selectDigit', index: hit.index });
          } else if (hit?.kind === 'confirm') {
            // MiniGame_checkTouchPoint 0x537c4..0x53824 checks the confirm zone and tail-calls nBASE_KeyPressed(-5).
            this.routeKeyEvent({ key: 'Enter', code: 'Enter', pointer: true });
          }
        }
      } else {
        const hit = onNativeLockPoint(point);
        if (hit?.kind === 'up' || hit?.kind === 'down') {
          // Approved ROP1-B326 (S24-01): the owner was decided at press
          // admission in queueNativeLockPoint and is not rewritten here, so
          // an UP delivered before this Render is never resurrected as a
          // stale owner. Only the direction and held wheel are installed.
          this._nativeLockDirection = hit.kind;
          // The wheel whose arrow started the hold. Native ReleaseTouch
          // repeats lock[lock[0]+1] at call time; Approved ROP1-B158 pins
          // the held wheel here instead.
          this._nativeLockIndex = Number.isInteger(hit.index)
            ? hit.index
            : session.snapshot().selectedDigit;
          session.dispatch({ type: 'digit', index: this._nativeLockIndex, dir: hit.kind });
        } else {
          this._nativeLockDirection = null;
          this._nativeLockIndex = null;
          // Approved ROP1-B326 (S24-01): a non-arrow touch (bezel / digit
          // select / confirm / outside) is not an arrow hold and must not
          // own the repeat gate; a resting finger stays lock-free.
          this._lockHoldPointerId = null;
          this._nativeLockReleased = true;
          if (hit?.kind === 'digit') session.dispatch({ type: 'selectDigit', index: hit.index });
          // MiniGame_checkTouchPoint 0x537c4..0x53824 checks the confirm
          // zone and tail-calls nBASE_KeyPressed(-5): the touch owns that key
          // press like a pointer, so it replaces a released latch instead of
          // queueing a fabricated held key behind the B45/B130 retentions.
          else if (hit?.kind === 'confirm') this.routeKeyEvent({ key: 'Enter', code: 'Enter', pointer: true });
        }
      }
      this._forwardEffects();
      if (this.destroyed || this.finished || !this.active) return true;
      this._syncTimer();
      return this._checkNativeAck('scheduled-render');
    },

    repeatNativeLockAfterPaint() {
      if (!nativeKeyRender || ![4, 5, 6].includes(session.id) || this.destroyed || this.finished || !this.active) return;
      // Approved ROP1-B04: the APK repeats ID4/5 lock digits behind popups; the port freezes digits and the repeat counter.
      if (session.snapshot().popup !== -1 || this._nativeLockReleased || !(this._nativeLockPressedAt > 0)) return;
      const elapsed = nativeNow() - this._nativeLockPressedAt;
      if (!Number.isFinite(elapsed) || elapsed <= 1000) return;
      // Approved ROP1-B46 (S14-06): the APK cycles -1..99 causing a five-render repeat gap; the port cycles 0..99 for an even four-render repeat.
      this._nativeLockCounter = this._nativeLockCounter < 99 ? this._nativeLockCounter + 1 : 0;
      if ((this._nativeLockCounter & 3) === 0 && this._nativeLockDirection !== null) {
        // Approved ROP1-B158 (S14-01): the APK repeats lock[lock[0]+1] using the wheel selected at repeat time even after a LEFT/RIGHT selection change; the port keeps repeating the wheel whose arrow started the hold.
        // ReleaseTouch writes only the digit byte (0x52b38), so the repeat
        // must not re-select the held wheel over a keyboard selection change.
        // Do not repaint: native draws before repeating.
        session.dispatch({ type: 'digit', index: this._nativeLockIndex, dir: this._nativeLockDirection, keepSelection: true });
      }
    },

    _consumeNativeKey() {
      const event = this._pendingNativeKey;
      if (event === null) return false;
      this._nativeKeyConsumed = true;
      const snap = session.snapshot();
      const action = minigameKeyAction(session.id, event, snap);
      if (snap.popup !== -1) {
        // Ignored popup keys stay latched while the physical key is down.
        // A tap whose key-up already happened is dropped here, so the next
        // OK is not swallowed by a key the player has already released.
        if (action?.kind !== 'confirm' && action?.kind !== 'cancel') {
          if (this._pendingNativeKeyReleased) {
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
      } else {
        // Original ID3 direction codes survive KeyProc and move again at
        // each Render; ACK/layer/CLR and unused active keys are one-shot.
        if (!(session.id === 3 && action?.kind === 'move' && this._nativeSlateKeyHeld)) {
          this._pendingNativeKey = null;
          this._pendingNativeKeyPhysicalCode = null;
          this._nativeSlatePressedAt = null;
          this._pendingNativeKeyReleased = false;
        }
        if (session.id === 0) {
          if (action?.kind === 'move') {
            const next = wallMove(snap.selected, action.direction);
            if (next !== snap.selected) session.dispatch({ type: 'select', index: next });
          } else if (action?.kind === 'confirm') {
            session.dispatch({ type: 'hit', index: snap.selected, deferSuccessToProcess: true });
            // Queue one visual hit, including capped15->15, before Process.
            // The callback must not sync-paint or dispatch another action.
            onNativeWallHit({ index: snap.selected, before: snap, after: session.snapshot() });
          }
        } else if (session.id === 2) {
          if (action?.kind === 'cell') session.dispatch({ type: 'move', cell: action.cell });
          else if (action?.kind === 'confirm') session.dispatch({ type: 'confirm' });
        } else if (session.id === 3) {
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
        } else if (action?.kind === 'digit') {
          session.dispatch({ type: 'digit', index: snap.selectedDigit, dir: action.dir });
        } else if (action?.kind === 'selectDigit') {
          session.dispatch({ type: 'selectDigit', index: action.index });
        } else if (action?.kind === 'confirm') {
          session.dispatch({ type: 'confirm' });
        }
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
      this._frameId = scheduler.requestFrame((t) => this._frame(t));
    },

    _frame() {
      this._frameId = null;
      if (this.destroyed || !this.ready || !this.active || this.finished) return;
      onFrame();
      if ((nativeKeyRender || nativeDryerInput) && (this.destroyed || !this.active || this.finished)) return;
      const t = nativeWallClock ? nativeNow() : nowFn();
      if (this._lastT === null) {
        this._lastT = t;
      } else {
        let dt = t - this._lastT;
        this._lastT = nativeWallClock ? Math.max(this._lastT, t) : t;
        if (!Number.isFinite(dt) || !(dt >= 0)
          || (!nativeDryerInput && dt > FRAME_GAP_CLAMP_MS)) dt = 0;
        this.nowMs += dt;
      }
      // Original MiniGame_Render checks the pending touch before KeyProc.
      if (nativeDryerInput) this._consumeNativeDryerPoint();
      if (nativeKeyRender && session.id === 0) this._consumeNativeWallPoint();
      if (nativeKeyRender && session.id === 3 && this._consumeNativeSlatePoint()) return;
      if (nativeKeyRender && session.id === 2 && this._consumeNativePuzzlePoint()) return;
      if (nativeKeyRender && session.id >= 4 && this._consumeNativeLockPoint()) return;
      if (nativeKeyRender && this._consumeNativeKey()) return;
      if (nativeDryerInput && this._consumeNativeDryerKey()) return;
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
        if (this.destroyed || this.finished || !this.active) return;
      }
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

    /** Advance one frame synchronously (tests / host-driven schedulers). */
    step() {
      if (this.destroyed || !this.ready || !this.active || this.finished) return session.snapshot();
      this._frameId = null;
      this._frame();
      return session.snapshot();
    },

    press(index, pointerId = null) {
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

    release({ keyRelease = false, atMs = undefined } = {}) {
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

    // Native DOWN admission (v6 onTouchEvent 197@0x26-0x71, shared gate):
    // a primary DOWN flushes the stale gesture first (one release per
    // tracked id, ascending), then opens a gesture; non-primary DOWNs need
    // an open gesture and the two-finger cap. Returns admission; a dropped
    // DOWN must not dispatch. Callers pass validated logical coords.
    notePointerDown(id, { x = null, y = null, isPrimary = true, event = null } = {}) {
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
    _releaseFlushedPointer(id, forHide) {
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
    pointerUp(id, { isPrimary = true, event = null } = {}) {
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
    deliverTouchUp(id, { event = null } = {}) {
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
        if (session.snapshot().holding !== null && resolvedId !== this._dryerHoldPointerId) {
          return session.snapshot();
        }
        return this.routeKeyUp({ key: 'Enter', code: 'Enter' }, { touchRelease: true });
      }
      // Approved ROP1-B326 (S24-01): the lifting finger ends the lock hold.
      if ([4, 5, 6].includes(session.id) && nativeKeyRender) this.releaseNativeLockPoint(resolvedId);
      return session.snapshot();
    },

    // Native cancel (v6 cancelActiveTouches 181): UP(20) per tracked id in
    // ascending order, identical to a lift; an untracked cancel delivers
    // nothing and a bare cancel never touches the guest. Flushes route
    // through the busy-frame FIFO when frame delivery is busy.
    pointerCancel() {
      this._requireLive();
      const flushed = this._gesture.cancel();
      const deliver = entry => {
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
    noteViewSize(width, height) {
      this._requireLive();
      if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return session.snapshot();
      if (this._viewSize === null) {
        this._viewSize = { width, height };
        return session.snapshot();
      }
      if (this._viewSize.width === width && this._viewSize.height === height) return session.snapshot();
      this._viewSize = { width, height };
      const flushed = this._gesture.cancel();
      const deliver = entry => {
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

    setReady() {
      if (this.destroyed || this.finished || this.ready) return;
      this.ready = true;
      this._syncTimer();
      this._schedule();
    },

    setActive(next, { appNotification = false } = {}) {
      if (this.destroyed) return this;
      const want = next === true;
      const nativeAppTimerHide = nativeAppTimer && appNotification === true && !want;
      const nativeAppInputHide = (nativeKeyRender || nativeDryerInput) && appNotification === true && !want;
      if (want === this.active) {
        // An ordinary pause/retirement can supersede app inactivity. It must
        // revoke gas and retained input, even without another RAF transition.
        if (!want && ((this._nativeAppInactive && !nativeAppTimerHide)
          || (this._nativeAppInputInactive && !nativeAppInputHide))) {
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
        }
        return this;
      }
      if (nativeDryerInput && this.ready && !want) {
        const hideClock = nativeNow();
        this.nowMs = this._inputNow(hideClock);
        this._lastT = this._lastT === null ? hideClock : Math.max(this._lastT, hideClock);
      }
      if (!want && appNotification === true && (nativeDryerInput || nativeKeyRender)) {
        // v6 pauseGuestForActivity (198@0x00) runs cancelActiveTouches before
        // the pause lambda: one UP(20) per tracked id, ascending, each with
        // its pause stamp (grace on resume), exactly like a lift. Lock-hide
        // clears tracking while the preserve branch below owns the guest
        // direction effects. Never breaks hiding.
        try {
          const flushed = this._gesture.cancel();
          for (const entry of flushed) this._releaseFlushedPointer(entry.id, true);
        } catch { /* hide boundary never fails */ }
      }
      if (nativeDryerInput && nativeAppTimerHide && this.ready && !this.finished) {
        // Approved ROP1-B113 (S05-01, round 10): the APK retains an active ID1 keyboard hold and _lMouseCTime across HideNotify while Android drops hidden key-up; the port releases a live dryer hold at the hide clock before deactivating.
        const dryerSnap = session.snapshot();
        if (dryerSnap.popup === -1 && (dryerSnap.holding !== null || session.abandonedHold !== null)) {
          this.release({ keyRelease: true, atMs: this.nowMs });
        }
      }
      const preserveWallPoint = nativeAppInputHide && session.id === 0 && !this.finished
        && this._pendingNativeWallPoint !== null;
      const preserveDryerPoint = nativeAppInputHide && session.id === 1 && !this.finished
        && this._pendingNativeDryerPoint !== null;
      const snap = session.snapshot();
      const pendingAction = this._pendingNativeKey !== null
        ? minigameKeyAction(session.id, this._pendingNativeKey, snap)
        : null;
      // Intro and result ACKs use the common key slot before the ID-specific map.
      // Approved ROP1-B103 (S14-03, round 9): the APK retains ignored popup keys across HideNotify while Android drops hidden key-up; the port clears ignored S14 popup keys on Hide while keeping admitted confirm/cancel keys and B45 short-press taps.
      // Approved ROP1-B113 (S05-01, round 10): the APK retains ignored ID0/ID1 popup keys across HideNotify while Android drops hidden key-up; the port clears ignored wall/dryer popup keys on Hide while keeping admitted confirm/cancel keys and B45 short-press taps.
      const preservePopupKey = [0, 2, 3].includes(snap.popup) && (
        pendingAction?.kind === 'confirm'
        || pendingAction?.kind === 'cancel'
      );
      const preserveOneShotKey = nativeAppInputHide && !this.finished && this._pendingNativeKey !== null
        && (preservePopupKey
          || (snap.popup === -1 && (
            [0, 2, 4, 5, 6].includes(session.id)
            // Approved ROP1-B224 (S13-01): a direction tap released before Render was already cleared by the APK key-up, so Hide drops the retained ID1 move; a still-held direction keeps the B113 latch.
            || (session.id === 1 && pendingAction?.kind !== 'hold'
              && !this._pendingNativeKeyReleased)
          )));
      const preserveLockPoint = nativeAppInputHide && [4, 5, 6].includes(session.id) && !this.finished
        && this._pendingNativeLockPoint !== null;
      const preservePuzzlePoint = nativeAppInputHide && session.id === 2 && !this.finished
        && this._pendingNativePuzzlePoint !== null;
      const preserveSlatePoint = nativeAppInputHide && session.id === 3 && !this.finished
        && this._pendingNativeSlatePoint !== null;
      // MiniGame_HideNotify 0x53b50..0x53b8c touches only the sound and the
      // ID4..6 lock direction: it leaves the ID3 key latch (_iKeyCode,
      // 0x53ff0/0x53f20) and its callback stamp intact.
      // Approved ROP1-B103 (S14-03, round 9): the APK keeps a held ID3 slate direction and press stamp across HideNotify while Android drops hidden key-up; the port clears a held slate direction on Hide while keeping selector/CLR/unused keys and the B45 short-press latch.
      const preserveSlateKey = nativeAppInputHide && session.id === 3 && snap.popup === -1
        && this._pendingNativeKey !== null && this._nativeSlatePressedAt !== null
        && !this._nativeSlateKeyHeld;
      this.active = want;
      if (want) {
        // Approved ROP1-B379 (S18-01): the APK burns Dry steam grace/cooling across Hide/Show (wall clock, Dry struct untouched); the port pauses them by re-anchoring the frame clock here so the hidden span never enters nowMs and grace/cooling resume from their hide values. A tracked hold was already released with its pause stamp above. A backward Show sample never lowers the Hide high-water anchor (same Math.max floor as Hide and _frame), so a backward sample charges no time on the first resumed Process. The floor applies only to a paired Dryer app Hide/Show (appNotification true with a preceding app Hide in _nativeAppInactive, read before it is cleared); ordinary pause()/resume() and app Show after an ordinary pause keep the base anchor (re-anchor to nativeNow()).
        const pairedDryerAppShow = nativeDryerInput && appNotification === true && this._nativeAppInactive;
        this._lastT = pairedDryerAppShow ? (this._lastT === null ? nativeNow() : Math.max(this._lastT, nativeNow())) : (nativeDryerInput ? nativeNow() : null);
        this._nativeAppInactive = false;
        this._nativeAppInputInactive = false;
        this._schedule();
      } else {
        this._nativeAppInactive = nativeAppTimerHide;
        this._nativeAppInputInactive = preserveWallPoint || preserveDryerPoint || preserveOneShotKey
          || preservePuzzlePoint || preserveSlatePoint || preserveSlateKey || preserveLockPoint;
        this._stopFrames();
        // Retained one-shot keys are consumed only in the first Render
        // after Show; a delivered UP cancels the key first.
        if (!preserveOneShotKey && !preserveSlateKey) {
          this._pendingNativeKey = null;
          this._pendingNativeKeyPhysicalCode = null;
          this._pendingNativeKeyReleased = false;
          this._nativeSlateKeyHeld = false;
          this._clearQueuedNativeKeys();
        } else if (this._queuedNativeKeys.length > 0) {
          if (session.id === 3) {
            this._queuedNativeKeys = this._queuedNativeKeys.filter(entry => !entry.slateKeyHeld);
            for (const entry of this._queuedNativeKeys) {
              if (entry.released && minigameKeyAction(3, entry.event)?.kind === 'move') {
                entry.slatePressedAt = 0;
              }
            }
          } else if (session.id === 1) {
            this._queuedNativeKeys = this._queuedNativeKeys.filter(
              entry => minigameKeyAction(1, entry.event)?.kind !== 'hold',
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
        }
        // HideNotify keeps XY in every popup; resumed Render checks it
        // before KeyProc, including intro/result ANY-touch ACKs.
        if (!preserveSlatePoint) this._pendingNativeSlatePoint = null;
        if (!preservePuzzlePoint) this._pendingNativePuzzlePoint = null;
        if (!preserveWallPoint) this._pendingNativeWallPoint = null;
        if (!preserveDryerPoint) this._pendingNativeDryerPoint = null;
        // Hide writes only lock direction (+6) to FF. Keep the pending XY
        // and the press/release/counter. Approved ROP1-B48 (S14-08): the
        // APK clocks only IDs 4 and 5; the port keeps ID6 on that clock too.
        if (preserveLockPoint) this._nativeLockDirection = null;
        else this._clearNativeLockInput();
        if (!preserveSlateKey) this._nativeSlatePressedAt = null;
        else if (this._pendingNativeKeyReleased && pendingAction?.kind === 'move') this._nativeSlatePressedAt = 0;
        if (!(nativeDryerInput && nativeAppTimerHide)) {
          // Abandoned gestures leave no tracked finger: an ordinary pause has
          // no v6 counterpart and stays silent, like legacy app-hide cleanup.
          this._gesture.cancel();
          this._cancelTransientHold();
        }
      }
      this._syncTimer();
      return this;
    },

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
        // Pause boundary never fails: guards, popups, and finished
        // sessions all fall through with the hold untouched-or-absent.
      }
    },

    pause() {
      return this.setActive(false);
    },

    resume() {
      return this.setActive(true);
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

    // [audit-J1] Native key routing for minigames 0..6
    routeKeyEvent(event) {
      if (this.destroyed || !this.ready || !this.active || this.finished) return { handled: false, action: null };
      if ((nativeDryerInput || nativeKeyRender) && globalThis.document?.hidden === true) return { handled: false, action: null };
      const snap = session.snapshot();
      if (nativeKeyRender) {
        const normalized = normalizedNativeKey(event);
        if (normalized === null) return { handled: false, action: null };
        // Approved ROP1-B127 (S13-V01, round 14): MiniGame_KeyPressed 0x53ff0 latches any ACTION_DOWN when _iKeyCode is -9999 (no repeat filter); KeyProc 0x542f8..0x54390 / 0x54360..0x5438c then acknowledges popup 0/2/3 on OK (-5), '5' (0x35) or CLR (-16). The port drops only auto-repeating acknowledge keys (confirm/cancel) while a popup is open; other repeats still occupy the first-key slot (0x54010..0x5402c / 0x5430c).
        if (snap.popup !== -1 && event?.repeat === true
          && ['confirm', 'cancel'].includes(minigameKeyAction(session.id, normalized, snap)?.kind)) {
          return { handled: true, action: null, pending: false };
        }
        // Approved ROP1-B130 (S14-01, round 14): the APK drops every key-down while _iKeyCode != -9999 (MiniGame_KeyPressed 0x54010..0x54018); the port allows a press when the latched key is no longer physically held, queuing it after any released unconsumed action retained by ROP1-B45 (popup ack stays single-action), and popup touch acknowledgement is never swallowed.
        if (snap.popup !== -1 && event?.touchAck === true) {
          this._clearQueuedNativeKeys();
          this._pendingNativeKey = normalized;
          this._pendingNativeKeyPhysicalCode = null;
          this._nativeKeyConsumed = false;
          this._pendingNativeKeyReleased = false;
          if (session.id === 3) this._nativeSlatePressedAt = nativeNow();
          this._nativeSlateKeyHeld = false;
          return { handled: true, action: null, pending: true };
        }
        // MiniGame_checkTouchPoint ID0 branch 0x532a4..0x5334c stores the
        // touched region, then calls MiniGame_KeyPressed(-5). That down is
        // dropped while the newest queued key is still held (it owns
        // _iKeyCode; 0x54010..0x54018) and replaces a released key
        // (0x54010..0x5402c) instead of joining the keyboard B45/B130 queue.
        const pointerOk = event?.pointer === true;
        const physicalCode = pointerOk ? null : physicalNativeKeyCode(event);
        if (pointerOk) {
          // KeyPressed(-5/-16) returns at 0x54018 while _iKeyCode is owned. The
          // newest chained key that is still down owns it; the older released
          // taps were cleared by their key-ups (0x53f54..0x53f60). The
          // promoted held key keeps its ID3 press stamp/direction latch
          // (KeyProc 0x54b9c) exactly like a queue promotion.
          const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
          if (tail && !tail.released) {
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
        }
        if (!pointerOk && this._queuedNativeKeys.length > 0) {
          const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
          if (tail.released
            && !(isPopupAckAction(session.id, this._pendingNativeKey, snap)
              && isPopupAckAction(session.id, normalized, snap))) {
            const postSnap = snap.popup === 0 && isPopupAckAction(session.id, this._pendingNativeKey, snap)
              ? { ...snap, popup: -1 }
              : snap;
            if (!hasEffectiveNativeKeyAction(session.id, tail.event, postSnap) || this._queuedNativeKeys.length >= 8) {
              this._queuedNativeKeys[this._queuedNativeKeys.length - 1] = makeQueuedNativeKeyEntry(normalized, physicalCode);
            } else {
              this._queuedNativeKeys.push(makeQueuedNativeKeyEntry(normalized, physicalCode));
            }
          }
          return { handled: true, action: null, pending: true };
        }
        if (!pointerOk && this._pendingNativeKey !== null && this._pendingNativeKeyReleased
          && hasEffectiveNativeKeyAction(session.id, this._pendingNativeKey, snap)
          && !(isPopupAckAction(session.id, this._pendingNativeKey, snap)
            && isPopupAckAction(session.id, normalized, snap))) {
          this._queuedNativeKeys.push(makeQueuedNativeKeyEntry(normalized, physicalCode));
          return { handled: true, action: null, pending: true };
        }
        const canTakeLatch = this._pendingNativeKey === null || this._pendingNativeKeyReleased;
        if (canTakeLatch) {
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
        }
        return { handled: true, action: null, pending: true };
      }
      if (nativeDryerInput) {
        const normalized = normalizedNativeKey(event);
        if (normalized === null) return { handled: false, action: null };
        // Approved ROP1-B127 (S13-V01, round 14): MiniGame_KeyPressed 0x53ff0 latches any ACTION_DOWN when _iKeyCode is -9999 (no repeat filter); KeyProc 0x542f8..0x54390 / 0x54360..0x5438c then acknowledges popup 0/2/3 on OK (-5), '5' (0x35) or CLR (-16). The port drops only auto-repeating acknowledge keys (confirm/cancel) while a popup is open; other repeats still occupy the first-key slot (0x54010..0x5402c / 0x5430c).
        if (snap.popup !== -1 && event?.repeat === true
          && ['confirm', 'cancel'].includes(minigameKeyAction(session.id, normalized, snap)?.kind)) {
          return { handled: true, action: null, pending: false };
        }
        // Approved ROP1-B130 (S14-01, round 14): the APK drops every key-down while _iKeyCode != -9999 (MiniGame_KeyPressed 0x54010..0x54018); the port allows a press when the latched key is no longer physically held, queuing it after any released unconsumed popup acknowledgement retained by ROP1-B45 (popup ack stays single-action), and popup touch acknowledgement is never swallowed.
        if (snap.popup !== -1 && event?.touchAck === true) {
          this._clearQueuedNativeKeys();
          this._pendingNativeKey = normalized;
          this._pendingNativeKeyPhysicalCode = null;
          this._nativeKeyConsumed = false;
          this._pendingNativeKeyReleased = false;
          this._nativeDryerPressRevision++;
          return { handled: true, action: null, pending: true };
        }
        const physicalCode = physicalNativeKeyCode(event);
        if (this._queuedNativeKeys.length > 0) {
          const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
          if (tail.released
            && !(isPopupAckAction(1, this._pendingNativeKey, snap)
              && isPopupAckAction(1, normalized, snap))) {
            const postSnap = snap.popup === 0 && isPopupAckAction(1, this._pendingNativeKey, snap)
              ? { ...snap, popup: -1 }
              : snap;
            if (!hasEffectiveNativeKeyAction(1, tail.event, postSnap) || this._queuedNativeKeys.length >= 8) {
              this._queuedNativeKeys[this._queuedNativeKeys.length - 1] = makeQueuedNativeKeyEntry(normalized, physicalCode);
            } else {
              this._queuedNativeKeys.push(makeQueuedNativeKeyEntry(normalized, physicalCode));
            }
          }
          return { handled: true, action: null, pending: true };
        }
        if (this._pendingNativeKey !== null && this._pendingNativeKeyReleased
          && hasEffectiveNativeKeyAction(1, this._pendingNativeKey, snap)
          && !(isPopupAckAction(1, this._pendingNativeKey, snap)
            && isPopupAckAction(1, normalized, snap))) {
          this._queuedNativeKeys.push(makeQueuedNativeKeyEntry(normalized, physicalCode));
          return { handled: true, action: null, pending: true };
        }
        const canTakeLatch = this._pendingNativeKey === null || this._pendingNativeKeyReleased;
        if (canTakeLatch) {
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
        }
        return { handled: true, action: null, pending: true };
      }
      const action = minigameKeyAction(session.id, event, snap);
      if (!action) return { handled: false, action: null };
      if (snap.popup !== -1) {
        // Approved ROP1-B127 (S13-V01, round 14): the APK acknowledged popups on repeating OK/CLR/5; the port requires a fresh acknowledge press or touch, while other repeating keys still occupy the slot.
        if (event?.repeat === true && (action.kind === 'confirm' || action.kind === 'cancel')) {
          return { handled: true, action: null };
        }
        if (action.kind === 'confirm' || action.kind === 'cancel') {
          this.confirm();
          return { handled: true, action };
        }
        return { handled: false, action };
      }
      switch (session.id) {
        case 0:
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
          break;
        case 1:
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
          break;
        case 2:
          if (action.kind === 'cell') {
            session.dispatch({ type: 'move', cell: action.cell });
            this.sync();
            return { handled: true, action };
          }
          if (action.kind === 'confirm') {
            this.confirm();
            return { handled: true, action };
          }
          break;
        case 3:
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
          break;
        case 4:
        case 5:
        case 6:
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
          break;
        default:
          break;
      }
      return { handled: false, action };
    },

    // [audit-J1] Key-up release for held actions (ID1 steam heat).
    // Pointer-domain UPs (lift, cancel, stale, pause or size flush) share
    // the keyboard OK-key release. Approved ROP1-B42: stamp a live hold or
    // a hold abandoned by cancelPress; a release with no hold does not.
    // The host only decides deliver-vs-drop.
    routeKeyUp(event, { touchRelease = false } = {}) {
      // LoadFrame_SetElementFunc 0x4d51c gives both key callbacks NullKey;
      // mini input begins only after LoadRes -> Finalize 0x4d69c.
      if (this.destroyed || !this.ready || this.finished) return false;
      const k = event?.key;
      const dryerOkRelease = k === '5' || k === 'Enter' || k === ' ' || k === 'Spacebar'
        || event?.code === 'Digit5' || event?.code === 'Numpad5';
      // v6 lambda$queueKey (mid 188 @0x3cea8 pc 0x00-0x10) drops key UP
      // while the pause stands: hidden key releases never reach the guest
      // (retained one-shot keys survive; Approved ROP1-B103/ROP1-B113 clear
      // held directions/dryer holds and ignored popup keys on Hide).
      // Synthetic touch-UP flushes run while still active pre-pause.
      if (!this.active) return false;
      if (!touchRelease && (nativeDryerInput || nativeKeyRender) && globalThis.document?.hidden === true) return false;
      const releasedPhysicalCode = touchRelease ? null : physicalNativeKeyCode(event);
      const released = (nativeKeyRender || nativeDryerInput)
        ? normalizedNativeKey({ key: event?.key, code: event?.code })
        : null;
      if (nativeKeyRender || nativeDryerInput) {
        const activePhysicalCode = this._queuedNativeKeys.length > 0
          ? (!this._queuedNativeKeys[this._queuedNativeKeys.length - 1].released
            ? this._queuedNativeKeys[this._queuedNativeKeys.length - 1].physicalCode
            : null)
          : (this._pendingNativeKey !== null && !this._pendingNativeKeyReleased
            ? this._pendingNativeKeyPhysicalCode
            : null);
        const matchesActivePhysical = activePhysicalCode !== null
          && activePhysicalCode === releasedPhysicalCode;
        // MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x15..0x19) drops
        // unmapped UPs. Release follows physical key identity even after
        // focus/modifier/layout changes, so do not apply key-down guards here.
        if (released === null && !matchesActivePhysical) return false;
      }
      if (nativeKeyRender) {
        // Approved ROP1-B45 (S14-05): the APK clears the latch on key-up
        // before Render. The port keeps an unconsumed key for one Render.
        // A popup key Render ignores is dropped only if that key-up already
        // happened; a key that is still down stays latched.
        const hadKey = this._pendingNativeKey !== null || this._nativeSlateKeyHeld;
        if (this._queuedNativeKeys.length > 0) {
          const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
          if (!tail.released
            && !sameLatchedNativeKey(tail.event, released, tail.physicalCode, releasedPhysicalCode)) {
            return true;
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
          return hadKey;
        }
        if (session.id === 3) this._nativeSlateKeyHeld = false;
        if (this._nativeKeyConsumed) {
          this._pendingNativeKey = null;
          this._pendingNativeKeyPhysicalCode = null;
          this._nativeSlatePressedAt = null;
          this._pendingNativeKeyReleased = false;
        } else if (this._pendingNativeKey !== null) {
          this._pendingNativeKeyReleased = true;
        }
        return hadKey;
      }
      if (session.id === 1) {
        const hadPending = this._pendingNativeKey !== null;
        const latchedDryerOk = nativeDryerInput
          && (this._pendingNativeKey?.key === 'Enter' || this._pendingNativeKey?.key === '5');
        if (nativeDryerInput && this._queuedNativeKeys.length > 0) {
          const tail = this._queuedNativeKeys[this._queuedNativeKeys.length - 1];
          if (!tail.released
            && !sameLatchedDryerKey(tail.event, released, tail.physicalCode, releasedPhysicalCode)) {
            return true;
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
            return true;
          }
        }
        // Approved ROP1-B224 (S13-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears the latch on every release, so the APK loses an active Dry direction tap released between renders; the port keeps that unconsumed move for one Render. OK heat and popups stay on ROP1-B45's clock.
        if (nativeDryerInput && session.snapshot().popup === -1
          && hadPending && !this._nativeKeyConsumed
          && minigameKeyAction(1, this._pendingNativeKey)?.kind === 'move') {
          this._pendingNativeKeyReleased = true;
          return true;
        }
        // Approved ROP1-B45 (S14-05): the APK clears the latch at KeyReleased
        // 0x53f5c, and KeyProc 0x542d0 returns before the popup, so an ID1
        // instruction or result tap between renders is lost. The port keeps
        // that unconsumed popup key for one Render. Active heat stays on the
        // callback clock: popup -1 still releases on key-up, and a popup
        // acknowledgement does not start a hold or a cooldown.
        if (nativeDryerInput && session.snapshot().popup !== -1
          && hadPending && !this._nativeKeyConsumed) {
          this._pendingNativeKeyReleased = true;
          return true;
        }
        if (nativeDryerInput) {
          this._pendingNativeKey = null;
          this._pendingNativeKeyPhysicalCode = null;
          this._pendingNativeKeyReleased = false;
        }
        if (dryerOkRelease || latchedDryerOk) {
          this.release({ keyRelease: true });
          return true;
        }
        if (nativeDryerInput) {
          const hadHold = session.snapshot().holding !== null;
          if (hadHold) this.cancelPress();
          return hadPending || hadHold;
        }
      }
      return false;
    },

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

  ctl._syncTimer();
  if (deps.autoStart !== false) ctl._schedule();
  return ctl;
}
