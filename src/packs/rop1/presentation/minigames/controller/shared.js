// @ts-check
/** Leaf state, scheduler defaults and patch gate for the minigame controller. */
import { createGestureGate } from '../../../../../ui/gesture-gate.js';
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';

/** Scheduler gaps above this are not charged (hidden tab / suspend). */
export const FRAME_GAP_CLAMP_MS = 250;

/**
 * One controller's Pack 1 PatchPolicy gate. Every behavioural site resolves
 * `enabled()` first; `fired()` repeats that check so a `'strict-original'`
 * policy (or a `{ overrides: { 'ROP1-Bxx': false } }` table) emits no events.
 * @param {any} policy
 * @returns {any}
 */
export function createPatchGate(policy) {
  const active = /** @type {any} */ (policy ?? getActivePatchPolicy());
  return Object.freeze({
    enabled: (/** @type {any} */ id) => active.isEnabled(id),
    fired: (/** @type {any} */ id, /** @type {any} */ site, /** @type {any} */ detail = null) => {
      if (active.isEnabled(id)) active.patchFired({ id, site, detail });
    },
  });
}

/** Validate the controller's required callbacks in one shallow pass. @param {any} entries */
export function requireControllerFunctions(entries) {
  for (const [name, fn] of entries) {
    if (typeof fn !== 'function') throw new TypeError(`minigame controller: ${name}() required`);
  }
}

export const defaultScheduler = () => {
  const raf = globalThis.requestAnimationFrame?.bind(globalThis);
  const caf = globalThis.cancelAnimationFrame?.bind(globalThis);
  if (typeof raf !== 'function' || typeof caf !== 'function') {
    throw new Error('minigame controller: scheduler required (no rAF in this environment)');
  }
  return { requestFrame: raf, cancelFrame: caf };
};

export const defaultNow = () => {
  const perf = globalThis.performance;
  if (perf && typeof perf.now === 'function') return perf.now();
  return Date.now();
};

/** Native ftime wall clock, used only as the ID1 default when ROP1-B83 is off. */
export const wallNow = () => Date.now();

/**
 * Build the mutable controller state bag (behaviour-neutral extraction).
 * @param {any} session
 * @param {any} deps
 * @param {any} native
 */
export function createControllerState(session, deps, native) {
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

/** @param {any} session @param {any} nativeDryerInput @returns {any} */
export function resolveDryerClockModes(session, nativeDryerInput) {
  const dryerPatchEnabled = (/** @type {any} */ id) => {
    try { return session.patchEnabled(id); } catch { return true; }
  };
  const dryerB83Enabled = nativeDryerInput && dryerPatchEnabled('ROP1-B83');
  const signedDryerWallClock = nativeDryerInput && !dryerB83Enabled
    && !dryerPatchEnabled('ROP1-B70');
  return { dryerB83Enabled, signedDryerWallClock };
}

/** @param {any} scheduler */
export function assertControllerScheduler(scheduler) {
  if (typeof scheduler?.requestFrame !== 'function' || typeof scheduler?.cancelFrame !== 'function') {
    throw new TypeError('minigame controller: scheduler {requestFrame,cancelFrame} required');
  }
}
