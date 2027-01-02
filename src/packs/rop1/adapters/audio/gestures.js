// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — first-gesture hooks (audio unlock + immersive attempt) with AbortController teardown.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { AUDIO_LANES } from './shared.js';

/* ------------------------------------------------------------------------- *
 * First-gesture shell hooks (R20 fullscreen + R60 audio unlock).
 * ------------------------------------------------------------------------- */

/** @type {WeakMap<object, { done: boolean, activate: any }>} */
export const firstGestureStatesByContext = new WeakMap();

/** @type {WeakMap<object, { done: boolean, activate: any }>} */
export const firstGestureStatesByOwner = new WeakMap();

export const FIRST_GESTURE_FALLBACK_STATE = { done: false, activate: null };

/**
 * Resolve the per-context (or per-owner) first-gesture latch. Keeping this
 * state off the module-level installer function stops independent host
 * instances in one process from sharing a disposed owner's activation.
 * @param {any} owner
 * @param {any} [context]
 * @returns {{ done: boolean, activate: any }}
 */
export function firstGestureStateFor(owner, context = null) {
  if (context && typeof context === 'object') {
    let state = firstGestureStatesByContext.get(context);
    if (!state) {
      state = { done: false, activate: null };
      firstGestureStatesByContext.set(context, state);
    }
    return state;
  }
  if (owner && typeof owner === 'object') {
    let state = firstGestureStatesByOwner.get(owner);
    if (!state) {
      state = { done: false, activate: null };
      firstGestureStatesByOwner.set(owner, state);
    }
    return state;
  }
  return FIRST_GESTURE_FALLBACK_STATE;
}

/**
 * Resolve the document a first-gesture hook binds, preferring the injected
 * host context over process globals that a restricted sandbox may omit.
 * @param {any} context
 * @returns {any}
 */
export function resolveGestureDoc(context) {
  try {
    return context?.doc ?? context?.document ?? context?.runtime?.document
      ?? (typeof document !== 'undefined' ? document : null);
  } catch {
    /* expected: a restricted sandbox may reject global DOM reads */
    return null;
  }
}

/**
 * Resolve the window a first-gesture hook reads matchMedia from.
 * @param {any} context
 * @returns {any}
 */
export function resolveGestureWin(context) {
  try {
    return context?.win ?? context?.window ?? context?.runtime?.window
      ?? (typeof window !== 'undefined' ? window : null);
  } catch {
    /* expected: a restricted sandbox may reject global DOM reads */
    return null;
  }
}

/**
 * @param {any} win
 * @returns {boolean} whether `win` advertises a coarse pointer
 */
export function isCoarsePointerWin(win) {
  try {
    const media = win && typeof win.matchMedia === 'function'
      ? win.matchMedia('(pointer: coarse)')
      : null;
    return !!media && media.matches === true;
  } catch {
    /* expected: matchMedia is best-effort */
    return false;
  }
}

/**
 * Detach the first-gesture listeners installed for one host registration.
 * @param {any} doc
 * @param {{ onActivation: (event: any) => void, onKeydown: () => void, onFullscreenChange: () => void }} handlers
 * @returns {void}
 */
export function removeGestureListeners(doc, handlers) {
  for (const [type, listener] of [
    ['pointerup', handlers.onActivation],
    ['click', handlers.onActivation],
    ['keydown', handlers.onKeydown],
    ['fullscreenchange', handlers.onFullscreenChange],
  ]) {
    try { doc.removeEventListener(type, listener); } catch { /* expected: listener teardown is best-effort */ }
  }
}

/**
 * Bind the first-gesture listeners on `doc` and publish the activation seam
 * on the host's own state. The host cleanup detaches this registration.
 * @param {any} doc
 * @param {{ done: boolean, activate: any }} state
 * @param {any} context
 * @param {{ onActivation: (event: any) => void, onKeydown: () => void, onFullscreenChange: () => void }} handlers
 * @returns {void}
 */
export function registerGestureListeners(doc, state, context, handlers) {
  const { onActivation, onKeydown, onFullscreenChange } = handlers;
  state.activate = onActivation;
  // The AbortController signal tears these listeners down on host cleanup;
  // removeGestureListeners stays as the fallback for signal-ignoring hosts.
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const signal = controller ? controller.signal : undefined;
  /** @param {any} type @param {any} listener */
  const listen = (type, listener) => {
    try { doc.addEventListener(type, listener, signal ? { signal } : undefined); } catch { /* expected: best-effort */ }
  };
  listen('pointerup', onActivation);
  listen('click', onActivation);
  listen('keydown', onKeydown);
  listen('fullscreenchange', onFullscreenChange);
  try {
    context?.addCleanup?.(() => {
      try { controller?.abort(); } catch { /* expected: gesture teardown is best-effort */ }
      removeGestureListeners(doc, handlers);
      state.done = false;
      state.activate = null;
    });
  } catch {
    /* expected: cleanup registration is best-effort */
  }
}

/**
 * First-gesture shell hooks (R20 fullscreen + R60 audio unlock).
 *
 * The original runs immersive sticky fullscreen with a HARD per-title
 * orientation lock (MainActivity.enterImmersiveMode / screenOrientation=1
 * for games 1..3, =0 landscape for game 4); browsers need a trusted
 * gesture for that. On a coarse-pointer device (matchMedia
 * ('(pointer: coarse)')) every trusted pointerup/click/keydown attempts
 * fullscreen + the PACK's orientation lock, and FACT 2 keeps the attempt
 * armed until it lands: the latch (isOrientationLockHeld) closes only on
 * a proven lock acceptance, and user gestures re-attempt it (S24-V02:
 * background events never request fullscreen; iOS has no
 * orientation.lock at all, so an unsupported/rejected lock must never
 * burn the retry). A fullscreen
 * REQUEST stays one-per-fullscreen-cycle (toggleFullscreen is a toggle;
 * a blind repeat would EXIT an active fullscreen), re-armed when
 * fullscreen is lost. Desktop keeps the F alias only. Never an in-frame
 * icon (native-frame-only-shell-boundary-review.md).
 *
 * Audio (R60): pointerup/click are activation-triggering events (a touch
 * pointerdown is not, per the HTML user-activation model), so every
 * trusted pointerup/click also runs unlockAudio() — overlay DOM button
 * activations (title rows, notebook, choice, acquisition) reach it through
 * the document-level click delegate. The existing pointerdown/keydown
 * paths are untouched. Registered once per host context from inside
 * createAudioOwner; no-ops without a DOM (unit sandboxes).
 *
 * @param {any} owner
 * @param {any} [context]
 * @returns {boolean}
 */
export function installFirstGestureHooks(owner, context = null) {
  const gestureState = firstGestureStateFor(owner, context);
  if (gestureState.done === true) return false;
  const doc = resolveGestureDoc(context);
  if (!doc || typeof doc.addEventListener !== 'function') return false;
  const win = resolveGestureWin(context);
  const coarse = isCoarsePointerWin(win);
  // FACT 2 (retry design): the success latch is the MODULE-level
  // orientationLockHeld (set only on a proven lock acceptance), so a
  // rejection never burns the attempt. The fullscreen REQUEST stays
  // one-per-cycle (toggleFullscreen toggles: a repeat while active would
  // EXIT); it re-arms whenever fullscreen is lost. unlockAudio() above is
  // untouched and independent: every gesture unlocks audio even when the
  // immersive path is unsupported (iOS).
  let fullscreenRequested = false;
  // The success latch lives at module scope (orientationLockHeld, set only
  // inside lockScreenOrientation/toggleFullscreen on a proven acceptance).
  // Read it defensively so the extracted gesture-hook sandbox (which omits
  // the module symbols) never throws — there the immersive attempt just
  // runs once per fullscreen cycle, exactly as before.
  const lockLatched = () => {
    try {
      return context?.api?.isOrientationLockHeld?.() === true;
    } catch {
      /* expected: orientation latch is best-effort */
      return false;
    }
  };
  const fullscreenActive = () => {
    try {
      return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
    } catch {
      /* expected: fullscreen state is best-effort */
      return false;
    }
  };
  const attemptImmersive = () => {
    if (!coarse || lockLatched()) return;
    try {
      if (fullscreenActive()) {
        const held = context?.api?.lockActiveOrientation?.();
        if (held && typeof held.catch === 'function') held.catch(() => {});
        return;
      }
      if (fullscreenRequested) return;
      fullscreenRequested = true;
      // S24-V02 / BUG-15: all packs obey browser user-gesture rules — automatic
      // fullscreen attempts run only inside trusted user gestures, pass
      // { silent: true } so denials never clobber #status, and stay latched
      // once-per-cycle until fullscreen actually exits.
      const done = context?.api?.toggleFullscreen?.({ silent: true }); // locks the pack orientation on entry
      if (done && typeof done.then === 'function') {
        done.then(() => {}, () => {});
      }
    } catch { /* expected: best-effort: retries stay armed */ }
  };
  /**
   * @param {any} event
   * @returns {any}
   */
  const onActivation = (event) => {
    try {
      if (event && event.isTrusted === false) return;
    } catch { /* expected: trust check is best-effort */ }
    try {
      if (owner && typeof owner.resumeAudio === 'function') owner.resumeAudio();
    } catch { /* expected: graph resume is best-effort */ }
    try {
      const laneContext = context ?? AUDIO_LANES.current()?.c ?? null;
      const unlock = laneContext?.api?.unlockAudio;
      if (typeof unlock === 'function') unlock();
    } catch { /* expected: unlock is best-effort */ }
    attemptImmersive();
  };
  // Keyboard keeps its existing unlock paths; the hook only adds the
  // immersive attempt on coarse-pointer devices (armed until the
  // orientation lock actually lands — FACT 2).
  const onKeydown = () => {
    attemptImmersive();
  };
  // FACT 2 + S24-V02 + BUG-15: fullscreen is requested only inside a user
  // gesture (pointerup/click/keydown above) across all six packs.
  // visibilitychange / orientationchange never request fullscreen, and
  // fullscreenchange only re-arms the once-per-cycle request latch on exit
  // or re-asserts the orientation lock while fullscreen remains active.
  const onFullscreenChange = () => {
    try {
      if (!fullscreenActive()) fullscreenRequested = false;
      else {
        const held = context?.api?.lockActiveOrientation?.();
        if (held && typeof held.catch === 'function') held.catch(() => {});
      }
    } catch { /* expected: best-effort */ }
  };
  // A handled native Enter suppresses the browser click; reuse its
  // activation callback with the original event and trust check.
  registerGestureListeners(doc, gestureState, context, { onActivation, onKeydown, onFullscreenChange });
  gestureState.done = true;
  return true;
}
