// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — pack-1 gesture/frame-delivery gates, visible-blur key release and host-input binding.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isRoomIdle } from '../../application/player-actions.js';
import { isEditableKeyTarget } from '../../../../runtime/shell.js';
import { createBusyFrame, installBusyFrameInput } from '../../presentation/ui/busy-frame.js';
import {
  createGestureGate,
  installHostGestureBoundary,
  observeHostLayout,
} from '../../../../ui/gesture-gate.js';
import { keyForEvent } from '../../presentation/ui/native-title-menu.js';
import {
  MAIN_FRAME_WRAP,
  FRAME_LANES,
  lanePolicyContext,
  patchOn,
  firePatch,
  hostState,
  laneApi,
  callLane,
  screenBucket,
  inputBucket,
  gamePackOf,
  packIdOf,
  sessionOf,
  screenOf,
  appHiddenOf,
  pausedOf,
  haltOf,
  nativeMenuOf,
  nativeMenuIsOpen,
  minimapIsOpen,
  frameDeliveryOf,
  gestureOf,
  docOf,
} from './shared.js';

/**
 * v6 lambda188 0x3cea8: readiness/pause is checked at guest delivery.
 * @param {boolean} [hidden]
 * @param {boolean} [ready]
 * @returns {boolean}
 */
export function hostKeyDeliveryAllowed(hidden = false, ready = true) {
  return ready && !hidden && (typeof document === 'undefined' || document.hidden !== true);
}

/**
 * Audio-track key for a GameSession snapshot ({id,enabled,selected}).
 * @param {any} snap
 * @returns {string | null}
 */
export function trackKeyForSnap(snap) {
  const bgm = snap?.bgm;
  if (!bgm) return null;
  if (bgm.enabled === 0 || bgm.stopped) return 'stop';
  if (bgm.id === null || bgm.id === undefined) return null;
  return `bgm:${bgm.id}`;
}

/**
 * MainFrame_Process counter advance shared by every room/title owner.
 * @param {any} c
 * @returns {void}
 */
export function advanceMainFrameCounter(c) {
  const screen = screenBucket(c);
  screen.gameFrame = screen.gameFrame > MAIN_FRAME_WRAP ? 0 : screen.gameFrame + 1;
}

/**
 * Approved ROP1-B234 (S18-V03): advance with the counter. Native derives the
 * flashlight radius from the global 0..1001 counter, so the strict branch
 * keeps that derived phase and loses it at the 1001 -> 0 wrap.
 * @param {any} c
 * @param {string} site
 * @returns {void}
 */
export function advanceMainFrame(c, site) {
  advanceMainFrameCounter(c);
  const screen = screenBucket(c);
  if (!patchOn(c, 'ROP1-B234')) {
    if (typeof screen.gameFrame === 'number') screen.flashlightPhase = Math.abs(screen.gameFrame | 0) % 4;
    return;
  }
  screen.flashlightPhase = ((typeof screen.flashlightPhase === 'number' ? screen.flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.
  firePatch(c, 'ROP1-B234', site, { frame: screen.gameFrame, phase: screen.flashlightPhase });
}

/**
 * MainFrame reset (event retire / loader boundary): the counter restarts at
 * zero, so the native derived phase restarts at zero too.
 * @param {any} c
 * @param {string} site
 * @returns {void}
 */
export function resetMainFrame(c, site) {
  const screen = screenBucket(c);
  screen.gameFrame = 0;
  if (!patchOn(c, 'ROP1-B234')) {
    screen.flashlightPhase = 0;
    return;
  }
  if (typeof screen.flashlightPhase === 'number') screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
  firePatch(c, 'ROP1-B234', site, { frame: 0, phase: 0 });
}

/* ------------------------------------------------------------------ *
 * Visibility predicates, pack-1 input gates and visible-blur release
 * ------------------------------------------------------------------ */

/**
 * v6 window-focus rule (MainActivity.onWindowFocusChanged mid 244
 * 0x3dacc: `if-eqz v1 -> return` on focus loss, enterImmersiveMode only
 * on gain - no guest event either way), packs 1-4 (pack 1/4 dex bodies
 * byte-identical; packs 2/3 share the host). A window blur that leaves
 * the page visible is NOT an app-hide: touch/pause listeners skip it, while
 * pack 1 queues cancelled key releases (dispatchKeyEvent 0x3d574 -> queueKey).
 * Hidden/unknown states keep the legacy hide (real suspends pause once).
 * @param {any} [source] host context or patch policy
 * @returns {boolean}
 */
export function shouldSkipVisibleBlurForFocusLoss(source = null) {
  try {
    const c = lanePolicyContext(source);
    const packId = c ? packIdOf(c) : (gamePackOf(null)?.id ?? null);
    if (packId !== 1 && packId !== 2 && packId !== 3 && packId !== 4 && packId !== 5) return false;
    const doc = docOf(c);
    return Boolean(doc) && doc.hidden === false;
  } catch {
    /* expected: a detached harness may omit the DOM or pack registry */
    return false;
  }
}

/**
 * v6 key rule on focus loss (packs 2-4): no dex word synthesizes a key event
 * when the window loses focus (244 is silent), and lambda188 drops key UPs
 * while a pause is requested; pack 1 routes visible blur through
 * releasePack1KeysOnVisibleBlur (S21-V02). Unknown (non-DOM harness) states
 * keep legacy.
 * @param {any} [source] host context or patch policy
 * @returns {boolean}
 */
export function shouldSkipKeyReleaseOnBlur(source = null) {
  try {
    const c = lanePolicyContext(source);
    const packId = c ? packIdOf(c) : (gamePackOf(null)?.id ?? null);
    if (packId !== 1 && packId !== 2 && packId !== 3 && packId !== 4) return false;
    return Boolean(docOf(c));
  } catch {
    /* expected: a detached harness may omit the DOM or pack registry */
    return false;
  }
}

/**
 * v6 lambda188 0x3cea8 / S16-V01: native delivery readiness for the pack-1
 * guest key pipeline.
 * @param {any} [c]
 * @returns {boolean}
 */
export function pack1InputLive(c = null) {
  const context = c ?? FRAME_LANES.current()?.c ?? null;
  const delivery = frameDeliveryOf(context);
  if (delivery?.delivering === 'touch') {
    return !delivery.guestPaused && !pausedOf(context) && !haltOf(context)
      && screenOf(context) !== 'loading';
  }
  return hostKeyDeliveryAllowed(
    appHiddenOf(context) || pausedOf(context) || Boolean(haltOf(context)),
    screenOf(context) !== 'loading',
  );
}

/**
 * @param {any} c
 * @param {any} event
 * @param {boolean} release
 * @returns {string | null}
 */
export function guestKeyAction(c, event, release) {
  // The input lane registers `keyActionFor`; until it is installed the
  // native title-menu key map below is the only mapping available.
  const mapper = laneApi(c, 'keyActionFor');
  if (!mapper) return null;
  const action = release
    ? mapper({ key: event.key, code: event.code, target: event.target, ctrlKey: event.ctrlKey,
      altKey: event.altKey, metaKey: event.metaKey, isComposing: event.isComposing,
      activeElement: { tagName: '' } }, { release: true })?.action
    : mapper(event)?.action;
  return action ?? null;
}

/**
 * Android queues raw OK even while a newly mounted mini button owns browser
 * focus. Its default click cannot stand in for that queued key.
 * MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x11..0x19 and
 * 0x3d5c4..0x3d5e2) maps UP with toWipiKey alone and queues event3 next to
 * the DOWN; GameFrame_KeyReleased 0x3d038..0x3d048 then clears the slot
 * GameFrame_KeyPressed 0x3dc8c stored, even before its Process. A physical UP
 * therefore keeps the release mapping and the physical-UP exemptions from the
 * DOWN-only modifier/editable/focus guards instead of overtaking the queued
 * DOWN.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function isPack1GuestKey(c, event) {
  const release = event.type === 'keyup';
  const action = guestKeyAction(c, event, release);
  if (action) return action !== 'sound' && action !== 'fullscreen';
  if (release) return event.key !== 'Tab' && keyForEvent(event, true) !== null;
  // S17 GameOver_StepKeyPress 0x3de80 accepts unmapped keys too;
  // their JNI delivery takes the same mutex at 0x653f8.
  return !event.ctrlKey && !event.altKey && !event.metaKey && !event.isComposing
    && !isEditableKeyTarget(event.target) && event.key !== 'Tab' && keyForEvent(event, true) !== null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function pack1PointerTarget(c) {
  const mini = hostState(c)?.minigame?.mg ?? null;
  const canvas = c?.dom?.canvas ?? hostState(c)?.dom?.canvas ?? null;
  return (mini?.presentation ? mini.view?.currentCanvas?.() : null) ?? canvas;
}

/**
 * Install the pack-1 busy-frame input boundary on the document.
 * @param {any} c
 * @returns {void}
 */
export function installPack1FrameInput(c) {
  const doc = docOf(c);
  const delivery = frameDeliveryOf(c);
  if (!delivery || !doc || typeof doc.addEventListener !== 'function') return;
  if (c?.runtime?.pack1FrameInputInstalled === true) return;
  const signal = typeof AbortController === 'function' ? new AbortController() : null;
  try {
    installBusyFrameInput(/** @type {any} */ ({
      owner: doc,
      frame: delivery,
      isGuestKey: /** @param {any} event @returns {boolean} */ (event) => isPack1GuestKey(c, event),
      pointerTarget: () => pack1PointerTarget(c),
      gesture: gestureOf(c),
      signal: signal ? signal.signal : null,
    }));
    if (c?.runtime) c.runtime.pack1FrameInputInstalled = true;
    if (signal) c?.addCleanup?.(() => { try { signal.abort(); } catch { /* expected: input teardown is best-effort */ } });
  } catch {
    /* expected: a harness document may reject capture listeners */
  }
}

/**
 * Create (or reuse) the pack-1 frame-delivery and gesture gates for `c`.
 * @param {any} c
 * @returns {void}
 */
export function ensurePack1Gates(c) {
  if (packIdOf(c) !== 1) {
    if (c.ports) {
      if (c.ports.pack1FrameDelivery === undefined) c.ports.pack1FrameDelivery = null;
      if (c.ports.pack1Gesture === undefined) c.ports.pack1Gesture = null;
    }
    return;
  }
  const runtime = c.runtime && typeof c.runtime === 'object' ? c.runtime : null;
  let delivery = frameDeliveryOf(c);
  if (!delivery) {
    delivery = createBusyFrame(/** @type {any} */ ({
      ready: () => screenOf(c) !== 'loading' && !haltOf(c),
    }));
  }
  let gesture = gestureOf(c);
  if (!gesture) gesture = createGestureGate();
  if (runtime) {
    runtime.pack1FrameDelivery = delivery;
    runtime.pack1Gesture = gesture;
  }
  if (c.ports) {
    c.ports.pack1FrameDelivery = delivery;
    c.ports.pack1Gesture = gesture;
  }
  installPack1FrameInput(c);
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function choiceRefOverWait(c, snap) {
  return nativeMenuIsOpen(c)
    && nativeMenuOf(c)?.snapshot?.()?.choiceRef === true
    && !isRoomIdle(snap);
}

/**
 * @param {any} rawKey
 * @returns {boolean}
 */
export function isDirectionRawKey(rawKey) {
  return rawKey === -1 || rawKey === -2 || rawKey === -3 || rawKey === -4
    || rawKey === 50 || rawKey === 52 || rawKey === 54 || rawKey === 56;
}

/**
 * @param {any} input
 * @param {boolean} isDirectionRaw
 * @param {any} heldRawKey
 * @returns {number}
 */
export function blurDirectionRaw(input, isDirectionRaw, heldRawKey) {
  if (isDirectionRaw) return heldRawKey;
  if (Number.isInteger(input.key.nativeKey)) return input.key.nativeKey;
  if (input.key.dy < 0) return -1;
  if (input.key.dy > 0) return -2;
  return input.key.dx < 0 ? -3 : -4;
}

/**
 * Focus-loss cancel of a held room direction during an event wait.
 * Approved ROP1-B06 (S05-V01, round 18): releasing a direction while ANY
 * event wait owns input (camera/delay/shake/fade/popup/effect as well as
 * dialogue) must stop that held movement when the room resumes. The APK's
 * EventMgr_OnMsgEvent installs MainFrame_NullKey 0x4d978 for key-up, so the
 * hold in _iKeyCode survives until a later key-up reaches
 * GameFrame_KeyReleased 0x3cfe4 (0x3d048 clears any key); the port ends the
 * matching direction now. Keep the active OK motion.
 * @param {any} c
 * @param {any} input
 * @param {boolean} isDirectionRaw
 * @param {any} heldRawKey
 * @returns {boolean} true when the frame was consumed
 */
export function releaseBlurDirectionDuringWait(c, input, isDirectionRaw, heldRawKey) {
  if (!patchOn(c, 'ROP1-B06')) {
    // Native (MainFrame_NullKey 0x4d978): the key-up is dropped by the event
    // owner, so the held direction survives until the room resumes.
    return true;
  }
  const dirRaw = blurDirectionRaw(input, isDirectionRaw, heldRawKey);
  input.releaseKey(dirRaw, { force: true });
  firePatch(c, 'ROP1-B06', 'frame-loop:visible-blur-direction', { rawKey: dirRaw });
  return true;
}

/**
 * Idle direction lift: latch an unprocessed press for the next Process.
 * Approved ROP1-B90 (S05-12, round 8): GameFrame_KeyReleased 0x3cfe4 clears
 * _iKeyCode even when KeyProcess 0x3d784 has not run yet, so a press+release
 * inside one frame is lost. The port latches that unprocessed press (and its
 * menu/quicksave reservation) for the next Process only outside a cursor pan:
 * a camera-gated GameFrame_KeyProcess 0x3d7ac..0x3d7b4 drops the press at the
 * gate, so the reservation never survives the pan (S05-01).
 * Approved ROP1-B123 (S18-03): GameFrame_KeyReleased 0x3cfe4 samples ftime in
 * the APK; the port stamps the monotonic clock so a correction cannot reshape
 * the latched hold.
 * @param {any} c
 * @param {any} input
 * @param {boolean} isDirectionRaw
 * @returns {void}
 */
export function latchIdleBlurRelease(c, input, isDirectionRaw) {
  // Approved ROP1-B90 (S05-12, round 8) / ROP1-B123 (S18-03): an idle
  // direction lift must latch a press no Process has seen for the next
  // tick instead of dropping it; delegate to the room key-release owner.
  // S05-01: MainActivity.onWindowFocusChanged (classes.dex 0x3dacc) sends
  // nothing on focus loss and GameFrame_KeyProcess (0x3d784) returns at the
  // camera gate without clearing _iKeyCode, so touch-stored keys survive;
  // only physically held keyboard keys are cancelled by InputDispatcher.
  if (!patchOn(c, 'ROP1-B90')) {
    // Native GameFrame_KeyReleased 0x3cfe4 clears _iKeyCode immediately, so
    // an unprocessed press is lost. Bypass the port's latch entirely.
    if (isDirectionRaw || input.key !== null) input.releaseKey(undefined, { force: true });
    return;
  }
  const rawCode = input.key && typeof input.key.code === 'string' ? input.key.code : '';
  const rawChar = input.key && typeof input.key.keyChar === 'string' ? input.key.keyChar : '';
  const keyIsPhysical = rawCode !== '' || rawChar !== '';
  if (!isDirectionRaw && !keyIsPhysical) return;
  const releaseNativeRoomKey = laneApi(c, 'releaseNativeRoomKey');
  if (releaseNativeRoomKey) releaseNativeRoomKey(undefined);
  else input.releaseKey(undefined);
  firePatch(c, 'ROP1-B90', 'frame-loop:visible-blur-latch', { direction: isDirectionRaw });
  firePatch(c, 'ROP1-B123', 'frame-loop:visible-blur-latch-clock', { direction: isDirectionRaw });
}

/**
 * @param {any} snap
 * @returns {boolean}
 */
export function roomIdleForSnap(snap) {
  if (!snap) return true;
  if (typeof isRoomIdle === 'function') return isRoomIdle(snap);
  return snap.error == null && snap.wait == null
    && (!Array.isArray(snap.queue) || snap.queue.length === 0);
}

/**
 * @param {any} c
 * @param {boolean} choiceRefWait
 * @returns {boolean}
 */
export function roomBlurBlocked(c, choiceRefWait) {
  if (screenOf(c) !== 'game') return true;
  if (hostState(c)?.minigame?.mg) return true;
  if (nativeMenuIsOpen(c) && !choiceRefWait) return true;
  if (minimapIsOpen(c)) return true;
  return callLane(c, 'quickSaveOwnsInput') === true;
}

/**
 * Room half of a visible-blur cancel: drop/normalize the held room key.
 * @param {any} c
 * @returns {void}
 */
export function deliverRoomBlurRelease(c) {
  const liveSession = sessionOf(c);
  const input = liveSession?.gamePack?.id === 1 ? liveSession.nativeCursorInput : null;
  if (!input || input.pendingRelease) return;
  const snap = typeof liveSession.snapshot === 'function' ? liveSession.snapshot() : null;
  const roomIdle = roomIdleForSnap(snap);
  // S05-03: the menu guard stays for the room notebook, except while the
  // choice-reference notebook (choiceRef) is open over a non-idle event
  // wait, where Approved ROP1-B06 must still drop a released direction.
  if (roomBlurBlocked(c, choiceRefOverWait(c, snap))) return;
  const heldRawKey = input.directionKeys?.currentRawKey;
  const isDirectionRaw = isDirectionRawKey(heldRawKey);
  if (!roomIdle && (isDirectionRaw || input.key?.kind === 'direction')) {
    releaseBlurDirectionDuringWait(c, input, isDirectionRaw, heldRawKey);
    return;
  }
  if (roomIdle && (isDirectionRaw || input.key !== null)) {
    latchIdleBlurRelease(c, input, isDirectionRaw);
  }
}

/**
 * @param {any} entry
 * @returns {boolean}
 */
export function isEnterKeyEntry(entry) {
  return entry?.key === 'Enter' && entry?.code === 'Enter';
}

/**
 * @param {any} entry
 * @returns {any}
 */
export function queuedMiniRelease(entry) {
  return entry.physicalCode ? { ...entry.event, code: entry.physicalCode } : entry.event;
}

/**
 * @param {any} ctl
 * @returns {any}
 */
export function miniQueuedTail(ctl) {
  if (!Array.isArray(ctl._queuedNativeKeys) || ctl._queuedNativeKeys.length === 0) return null;
  return ctl._queuedNativeKeys[ctl._queuedNativeKeys.length - 1];
}

/**
 * @param {any} c
 * @param {any} ctl
 * @returns {boolean}
 */
export function miniTouchHeld(c, ctl) {
  const gesture = gestureOf(c);
  if ((ctl._gesture?.trackedIds?.length ?? 0) > 0) return true;
  return (gesture?.trackedIds?.length ?? 0) > 0;
}

/**
 * @param {any} ctl
 * @param {boolean} touchHeld
 * @returns {boolean}
 */
export function miniDryerFallback(ctl, touchHeld) {
  if (ctl.nativeDryerInput || ctl.session?.id !== 1 || touchHeld) return false;
  return ctl.session.snapshot?.()?.holding !== null;
}

/**
 * @param {any} c
 * @param {any} ctl
 * @param {boolean} hadEnterKeyDown
 * @returns {any}
 */
export function miniBlurFlags(c, ctl, hadEnterKeyDown) {
  const pendingKey = ctl._pendingNativeKey;
  const queuedTail = miniQueuedTail(ctl);
  const touchHeld = miniTouchHeld(c, ctl);
  const dryerSession = ctl.session?.id === 1;
  const touchOwnsPending = dryerSession && touchHeld && isEnterKeyEntry(pendingKey) && !hadEnterKeyDown;
  const touchOwnsQueued = dryerSession && touchHeld && isEnterKeyEntry(queuedTail?.event) && !hadEnterKeyDown;
  return {
    pendingKey,
    queuedTail,
    releasePending: pendingKey !== null && pendingKey !== undefined
      && !ctl._pendingNativeKeyReleased && !touchOwnsPending,
    releaseQueued: Boolean(queuedTail) && !queuedTail.released && !touchOwnsQueued,
    dryerFallback: miniDryerFallback(ctl, touchHeld),
  };
}

/**
 * Approved ROP1-B224 (S13-01): the focus-loss cancel ends any active
 * Dry direction tap (held or already released) before its Render; the
 * APK cleared the latch at MiniGame_KeyReleased 0x53f60, so drop it.
 * @param {any} c
 * @param {any} ctl
 * @returns {void}
 */
export function dropMiniRetainedMove(c, ctl) {
  if (patchOn(c, 'ROP1-B224')) {
    ctl.dropRetainedNativeMove?.();
    firePatch(c, 'ROP1-B224', 'frame-loop:visible-blur-dryer-tap');
    return;
  }
  // Native MiniGame_KeyReleased 0x53f60 already cleared the latch, so the
  // port's retained mirror must not survive the focus-loss cancel either.
  ctl.dropRetainedNativeMove?.();
}

/**
 * Minigame half of a visible-blur cancel (S22-01): InputDispatcher cancels
 * every physically held key on focus loss (ACTION_UP | FLAG_CANCELED), and
 * MainActivity.dispatchKeyEvent (classes.dex 0x3d574 pc 0x0020..0x0033) turns
 * each into guest event 3; MiniGame_KeyReleased 0x53f20 clears the queued hold
 * too (0x53f5c..0x53f60).
 * @param {any} c
 * @param {any} ctl
 * @param {boolean} hadEnterKeyDown
 * @returns {void}
 */
export function deliverMiniBlurRelease(c, ctl, hadEnterKeyDown) {
  const flags = miniBlurFlags(c, ctl, hadEnterKeyDown);
  if (flags.releasePending) ctl.routeKeyUp?.(flags.pendingKey);
  if (flags.releaseQueued) ctl.routeKeyUp?.(queuedMiniRelease(flags.queuedTail));
  else if (flags.dryerFallback) ctl.routeKeyUp?.({ key: 'Enter', code: 'Enter' });
  dropMiniRetainedMove(c, ctl);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function blurReleaseBlocked(c) {
  return appHiddenOf(c)
    || pausedOf(c)
    || Boolean(haltOf(c))
    || screenOf(c) === 'loading'
    || docOf(c)?.hidden === true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function deliveredEnterKeyDown(c) {
  const frame = frameDeliveryOf(c);
  return Boolean(
    frame?.physicalKeys?.has?.('Enter')
    || frame?.physicalKeys?.has?.('NumpadEnter')
    || frame?.physicalKeys?.has?.('Space')
    || frame?.physicalKeys?.has?.(' '),
  );
}

/**
 * Deliver the queued visible-blur key release to the current guest owner.
 * @param {any} c
 * @returns {void}
 */
export function deliverPack1VisibleBlur(c) {
  if (!pack1InputLive(c)) return;
  if (blurReleaseBlocked(c)) return;
  const ctl = hostState(c)?.minigame?.mg?.controller ?? null;
  if (ctl && !ctl.destroyed && !ctl.finished && ctl.ready !== false && ctl.active !== false) {
    deliverMiniBlurRelease(c, ctl, deliveredEnterKeyDown(c));
    return;
  }
  deliverRoomBlurRelease(c);
}

/**
 * S21-V02: MainActivity.onWindowFocusChanged (classes.dex 0x3dacc) pauses
 * nothing on window-focus loss, while Android's InputDispatcher cancels any
 * held key with ACTION_UP | FLAG_CANCELED and MainActivity.dispatchKeyEvent
 * (classes.dex 0x3d574, pc 0x0020..0x002f) maps every non-DOWN action to
 * guest event 3 (KeyReleased) via GameSurface.queueKey -> lambda$queueKey$2
 * (0x3cea8). Pack 1 delivers that release through pack1FrameDelivery without
 * pausing or hiding, preserving S21-01 input hold and B113/B81 Hide rules.
 * @param {any} [event]
 * @param {any} [source] host context
 * @returns {void}
 */
export function releasePack1KeysOnVisibleBlur(event = null, source = null) {
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  if (!c || packIdOf(c) !== 1) return;
  if (event && typeof event === 'object') {
    const seen = ((/** @type {any} */ (releasePack1KeysOnVisibleBlur)).seen ??= new WeakSet());
    if (seen.has(event)) return;
    seen.add(event);
  } else if ((/** @type {any} */ (releasePack1KeysOnVisibleBlur)).turnQueued) {
    return;
  }
  // Window focus loss only cancels a physical keyboard key (InputDispatcher
  // sends its ACTION_UP|FLAG_CANCELED). Holds synthesized by a touch hit
  // have no Android key event to deliver, so they must survive. The frame
  // records a DOWN at ingress even while the GL queue is busy; Hide retires
  // the set because a key-up in another window is dropped by
  // lambda$queueKey$2 0x3cea8 (guestPaused) and is never delivered.
  const frame = frameDeliveryOf(c);
  frame?.retirePhysicalKeys?.();
  if (frame && (frame.guestPaused || frame.pauseRequested)) return;
  const deliver = () => deliverPack1VisibleBlur(c);
  if (frame) {
    if (!event) {
      (/** @type {any} */ (releasePack1KeysOnVisibleBlur)).turnQueued = true;
      Promise.resolve().then(() => { (/** @type {any} */ (releasePack1KeysOnVisibleBlur)).turnQueued = false; });
    }
    frame.input('key', deliver);
    return;
  }
  deliver();
}

/**
 * @param {any} gesture
 * @param {() => boolean} isLive
 * @param {(event: any) => any} point
 * @param {(entry: any, event: any) => void} release
 * @param {any} [source] host context
 * @returns {any}
 */
export function bindPackHostInput(gesture, isLive, point, release, source = null) {
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  const doc = docOf(c);
  if (!doc) return null;
  /** @type {any} */
  let layout = null;
  const boundary = installHostGestureBoundary(/** @type {any} */ ({
    owner: doc, gesture,
    frame: frameDeliveryOf(c) ?? undefined,
    isLive, release,
    point: /** @param {any} event */ (event) => { layout?.sample(); return point(event); },
  }));
  const canvas = c?.dom?.canvas ?? hostState(c)?.dom?.canvas ?? null;
  layout = observeHostLayout(canvas, () => {
    // A changed visibility flag must not erase touches before HideNotify.
    boundary.flush();
  });
  // Capture protects focused DOM guest owners as well as canvas key routes.
  // The AbortController signal tears these listeners down on host cleanup.
  const keyController = typeof AbortController === 'function' ? new AbortController() : null;
  const keySignal = keyController ? { capture: true, signal: keyController.signal } : true;
  for (const type of ['keydown', 'keyup']) doc.addEventListener(type, /** @param {any} event */ (event) => {
    if (type === 'keydown') {
      const action = guestKeyAction(c, event, false);
      if (action === 'sound' || action === 'fullscreen') return;
    }
    if (isLive()) return;
    event.stopImmediatePropagation?.();
  }, keySignal);
  if (keyController) c?.addCleanup?.(() => { try { keyController.abort(); } catch { /* expected: input teardown is best-effort */ } });
  if (c) inputBucket(c).pack1HostBoundary = boundary;
  return boundary;
}
