// @ts-check
/**
 * Pack-1 (`검은방`) input-router lane — phone BACK (CLR) sentinel, dispatch and verdict routing.
 *
 * Extracted from `../input-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { rop1RequestFrame } from '../state.js';
import { isRoomIdle } from '../../application/player-actions.js';
import { isUnconfirmedChoiceSnapshot } from '../../domain/native-choice-state.js';
import { quickSaveKeyDecision } from '../../presentation/ui/native-quick-save.js';
import {
  stateOf,
  screenOf,
  sessionOf,
  pausedOf,
  haltedOf,
  mgOf,
  secondaryOf,
  inputStateOf,
  packIdOf,
  ownerOf,
  callApi,
  addCleanupFn,
  docOf,
  winOf,
  backGestureDecision,
  BACK_CLR_KEY,
} from './shared.js';
import { pack1InputLiveFor } from './key-mapping.js';

/** @param {any} c @returns {void} */
export function setBackGestureScreen(c) {
  const input = inputStateOf(c);
  if (input) input.backGestureScreen = screenOf(c);
}

/**
 * Phone BACK gesture/button as native CLR (-16): push a history sentinel
 * on entering game/title-menu screens; on popstate re-push it (BACK never
 * navigates away) and dispatch CLR semantics. Never used for exit.
 * @param {any} c
 * @returns {void}
 */
export function installBackGestureClr(c) {
  const input = inputStateOf(c);
  if (input?.backGestureInstalled === true) return;
  if (input) input.backGestureInstalled = true;
  const win = winOf(c);
  if (!win || !win.history || typeof win.history.pushState !== 'function') return;
  const pushSentinel = () => {
    try {
      win.history.pushState({ roomBackClr: true }, '');
    } catch {
      /* expected: history unavailable: BACK stays a browser nav */
    }
  };
  pushSentinel();
  setBackGestureScreen(c);
  const onPop = () => {
    pushSentinel();
    setBackGestureScreen(c);
    dispatchBackGestureClr(c);
  };
  // The AbortController signal tears this listener down on host cleanup;
  // removeEventListener stays as the fallback for signal-ignoring hosts.
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const signal = controller ? controller.signal : undefined;
  try {
    win.addEventListener('popstate', onPop, signal ? { signal } : undefined);
  } catch {
    /* expected: listeners unavailable: BACK stays a browser nav */
    return;
  }
  addCleanupFn(c, () => {
    try { controller?.abort(); } catch { /* expected: listener teardown is best-effort */ }
    try {
      win.removeEventListener('popstate', onPop);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/** @param {any} c @param {string} type @returns {any} */
export function createEscapeKey(c, type) {
  const win = winOf(c);
  if (!win || typeof win.KeyboardEvent !== 'function') return null;
  try {
    return new win.KeyboardEvent(type, {
      key: BACK_CLR_KEY, code: BACK_CLR_KEY, bubbles: true, cancelable: true,
    });
  } catch {
    /* expected: KeyboardEvent constructor unavailable */
    return null;
  }
}

/** @param {any} c @param {() => void} fn @returns {void} */
export function requestHostFrame(c, fn) {
  // The injected seams win so a headless harness with no rAF global schedules
  // frames deterministically; production (no injection) keeps the original
  // global-first order and window fallback.
  const injected = c?.runtime?.requestAnimationFrame ?? c?.ports?.requestAnimationFrame
    ?? c?.requestAnimationFrame;
  try {
    if (typeof injected === 'function') {
      rop1RequestFrame(c, fn);
      return;
    }
    if (typeof requestAnimationFrame === 'function') {
      rop1RequestFrame(null, fn);
      return;
    }
  } catch {
    /* expected: no animation frame scheduler */
  }
  const win = winOf(c);
  if (win && typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(fn);
}

/**
 * Pack-1 CLR delivery: keydown, hold while input live, then keyup.
 * @param {any} c
 * @returns {any}
 */
export function dispatchPack1BackClr(c) {
  const doc = docOf(c);
  if (!doc || typeof doc.dispatchEvent !== 'function') return;
  const pressedFrame = stateOf(c)?.screen?.gameFrame;
  const press = createEscapeKey(c, 'keydown');
  if (!press) return;
  // MainActivity.dispatchKeyEvent (dex:0x3d5cc..0x3d5e2) delivers
  // both -16 DOWN and UP to the current owner through the key queue.
  doc.dispatchEvent(press);
  const release = () => {
    // MiniGame_KeyReleased 0x53f54..0x53f60 clears ANY held key.
    // Let the owner consume a fresh CLR in KeyProc before its UP.
    if (stateOf(c)?.screen?.gameFrame === pressedFrame && pack1InputLiveFor(c)) {
      requestHostFrame(c, release);
      return;
    }
    const up = createEscapeKey(c, 'keyup');
    if (up) doc.dispatchEvent(up);
  };
  requestHostFrame(c, release);
}

/** @param {any} c @returns {any} */
export function backGestureContext(c) {
  const session = sessionOf(c);
  let live = null;
  try {
    live = session && !haltedOf(c) ? session.snapshot() : null;
  } catch {
    /* expected: a halted session may reject snapshots */
    live = null;
  }
  return {
    screen: screenOf(c),
    halted: haltedOf(c),
    pausedHost: pausedOf(c),
    minigameOpen: mgOf(c) !== null,
    quickSaveOpen: callApi(c, 'quickSaveOwnsInput') === true,
    minimapOpen: ownerOf(c, 'minimapController')?.isOpen?.() === true,
    menuOpen: ownerOf(c, 'nativeMenu')?.isOpen?.() === true,
    secondaryOpen: secondaryOf(c) !== null,
    wait: live?.wait ?? null,
    skipping: live?.skipping === true,
    choicePending: Boolean(live && isUnconfirmedChoiceSnapshot(live)),
    idle: Boolean(live && isRoomIdle(live)),
  };
}

/** @param {any} c @param {string} verdict @returns {void} */
export function dispatchBackGestureVerdict(c, verdict) {
  switch (verdict) {
    case 'quicksave': {
      // QuikSave_KeyPressed: consume while saving, acknowledge once when done.
      if (quickSaveKeyDecision(callApi(c, 'quickSavePhase'), 'cancel') === 'ack-once') {
        callApi(c, 'ackQuickSave');
      }
      return;
    }
    case 'minimap-close':
      ownerOf(c, 'minimapController')?.toggle?.();
      return;
    case 'secondary-cancel':
      callApi(c, 'secondaryKey', 'cancel');
      return;
    case 'menu-cancel':
      callApi(c, 'handleMenuEffect', ownerOf(c, 'nativeMenu')?.cancel?.());
      return;
    case 'choice-menu':
      callApi(c, 'openNativeMenu', 1, { choiceRef: true });
      return;
    case 'room-menu':
      callApi(c, 'openNativeMenu', 0);
      return;
    default:
      return;
  }
}

/**
 * Dispatch phone BACK as native CLR through the existing owners.
 * @param {any} c
 * @returns {any}
 */
export function dispatchBackGestureClr(c) {
  if (callApi(c, 'nativeTitleReturnOwnsInput')) return;
  if (packIdOf(c) === 1) {
    dispatchPack1BackClr(c);
    return;
  }
  const verdict = backGestureDecision(backGestureContext(c));
  if (verdict === 'ignore') return;
  callApi(c, 'unlockAudio');
  // Quicksave/minimap owners keep their own -16 rule: quicksave routes
  // like Escape (consume while saving, ack once when done), minimap
  // closes (MiniMap cancel semantics).
  dispatchBackGestureVerdict(c, verdict);
}

/* ------------------------------------------------------------------ *
 * Wrapper margin clamp
 * ------------------------------------------------------------------ */
