// @ts-check
/**
 * View-owned minigame controller: one monotonic active clock, one paint
 * loop, stable hold lifetime. Method factories live in ./controller/*.js;
 * the core/frame factories and controller construction stay here.
 */
import { MiniGameSession } from '../../domain/minigames/session.js';
import { DRY_CHECK_IDX } from '../../domain/minigames/constants.js';
import {
  promoteDryerQueuedKey,
  consumeFrameTailInput,
} from './controller/input-helpers.js';
import {
  FRAME_GAP_CLAMP_MS,
  createPatchGate,
  resolveDryerClockModes,
  wallNow,
  defaultNow,
  defaultScheduler,
  requireControllerFunctions,
  assertControllerScheduler,
  createControllerState,
} from './controller/shared.js';
import {
  createDryerInputMethods,
  createDryerActionMethods,
  createDryerRouteMethods,
  createDryerKeyUpMethods,
} from './controller/methods-dryer.js';
import {
  createPointMethods,
  createLockInputMethods,
  createLockLoopMethods,
} from './controller/methods-points.js';
import {
  createNativeKeyMethods,
  createKeyUpMethods,
  createTailMethods,
} from './controller/methods-keys.js';
import {
  createPointerMethods,
  createPointerMiscMethods,
  createMiscMethods,
} from './controller/methods-pointer.js';
import {
  createLifecycleMethods,
  createHidePreserveMethods,
  createHideApplyMethods,
} from './controller/methods-lifecycle.js';
import {
  createRouteMethods,
  createAdmitMethods,
  createLegacyRouteMethods,
} from './controller/methods-route.js';

export { FRAME_GAP_CLAMP_MS };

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
