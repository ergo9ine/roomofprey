// @ts-check
/**
 * Pack-1 app-hidden lifecycle: early silence, playtime/audio hold, boundary flush, and hide tail.
 */

import { rop1PatchEnabled } from '../state.js';
import {
  packIdOf,
  audioOwnerOf,
  audioSnapshot,
  frameLoopOf,
  frameDeliveryOf,
  docOf,
} from './shared.js';

/* ------------------------------------------------------------------ *
 * App visibility lifecycle (MainFrame_HideNotify / ShowNotify)
 * ------------------------------------------------------------------ */

/** @param {any} snap @returns {boolean} */
function audioLiveIntent(snap) {
  return Boolean(snap && (snap.ok === true || snap.pending === true || snap.nativeRenderIntent));
}

/**
 * Hide audio (Approved ROP1-B95). Native Stop releases the player; browsers
 * cannot restart a released element without a user gesture, so the
 * hardware guard keeps the position-preserving pause in a DOM realm.
 * @param {any} c
 */
function pauseBgmForHide(c) {
  const owner = audioOwnerOf(c);
  if (!owner) return;
  // hardwareConstraintNote: Stop/release on hide and 0:00 restart on return
  // can be blocked without a gesture; the port pause/resume is the
  // browser-safe choice.
  const holdPosition = rop1PatchEnabled(c, 'ROP1-B95') || Boolean(docOf(c));
  try {
    if (!holdPosition && typeof owner.stopBgm === 'function') owner.stopBgm();
    else owner.pauseBgm?.({ holdPosition: true });
  } catch {
    /* expected: hiding is silent, like native */
  }
}

/** @param {any} c */
function pausePlaytimeForHide(c) {
  try {
    c?.api?.pauseTimerForAppHide?.();
  } catch {
    /* expected: clock freeze is best-effort */
  }
}

/** Busy-frame early silencing (S21-02): audio is held at the Hide request.
 * @param {any} c
 * @param {any} delivery
 * @param {any} lifecycle
 */
function earlySilenceForHide(c, delivery, lifecycle) {
  if (packIdOf(c) !== 1 || !delivery.busy) return;
  try {
    const snap = audioSnapshot(c);
    lifecycle.bgmHiddenLive = lifecycle.bgmHiddenLive || audioLiveIntent(snap);
    if (snap?.pending === true) {
      lifecycle.bgmEarlyPending = true;
    } else if (!lifecycle.bgmEarlySilent) {
      pauseBgmForHide(c);
      lifecycle.bgmEarlySilent = true;
    }
  } catch {
    /* expected: snapshot is best-effort at the busy boundary */
  }
  if (c?.state?.screen?.screen === 'game') pausePlaytimeForHide(c);
}

/** @param {any} c */
function holdNativeInputForHide(c) {
  const loop = frameLoopOf(c);
  if (loop && loop.nativeInputHold) loop.nativeInputHold.suspended = true;
}

/** @param {any} c */
function suspendNativeBgmPrepare(c) {
  try {
    const owner = audioOwnerOf(c);
    owner?.suspendNativeBgmPrepare?.();
  } catch {
    /* expected: suspension mark is best-effort */
  }
}

/** @param {any} c */
function clearNativeShowTimer(c) {
  const loop = frameLoopOf(c);
  if (!loop || !loop.nativeTimer) return;
  delete loop.nativeTimer.scheduledShowTick;
  delete loop.nativeTimer.showAdmission;
}

/** @param {any} c */
function flushHideBoundary(c) {
  try {
    const pack = packIdOf(c);
    if (pack >= 1 && pack <= 4) {
      c?.state?.input?.pack1HostBoundary?.flush?.();
      c?.state?.minigame?.mg?.controller?.setActive?.(false, { appNotification: true });
    }
  } catch {
    /* expected: hide boundary never fails */
  }
}

/** NetMenu HideNotify: the ranking overlay retries before the frame pauses.
 * @param {any} c
 */
function notifyRankingHidden(c) {
  const overlay = c?.state?.terminal?.rankingOverlay ?? null;
  if (packIdOf(c) !== 1 || !overlay) return;
  try {
    if (overlay.controller?.hideNotify?.().changed) {
      overlay.painted = false;
      overlay.mount?.refresh?.();
      if (c.state.chrome) c.state.chrome.lastPanelSig = null;
    }
  } catch {
    /* expected: ranking hide notify is best-effort */
  }
}

/**
 * Delivered GameFrame_HideNotify audio + playtime: audio pause at 0x3d76c
 * precedes PlaytimePause(1) 0x3d774 and TimerPause(1) 0x3d780.
 * @param {any} c
 * @param {any} lifecycle
 */
function deliveredHideAudio(c, lifecycle) {
  const pack1 = packIdOf(c) === 1;
  let deliveredSnap = null;
  try {
    const snap = audioSnapshot(c);
    deliveredSnap = snap;
    // A single app switch can emit blur, visibilitychange and pagehide.
    // Later hide callbacks see the paused owner; retain Pack1's first
    // live intent until the visible callback consumes it.
    const live = audioLiveIntent(snap);
    lifecycle.bgmHiddenLive = pack1 ? lifecycle.bgmHiddenLive || live : live;
  } catch {
    if (!pack1) lifecycle.bgmHiddenLive = false;
  }
  if (!pack1) {
    pausePlaytimeForHide(c);
    try {
      audioOwnerOf(c)?.pauseBgm?.();
    } catch {
      /* expected: hiding is silent, like native */
    }
    return;
  }
  // Approved ROP1-B95 (S16-02): the APK stops and releases music on hide; pack 1 pauses and resumes at the same position.
  // S21-02: decide from the live delivered snapshot, not the sticky
  // early-silence latch. Native MainFrame_HideNotify 0x4e2e0 Stop at
  // delivery silences whatever the busy-frame tail restarted after
  // the early pause (deliveredSnap.ok === true). A pending attempt
  // on the suspended channel stays untouched (its settlement
  // hold-pauses); any other audible/starting attempt (including a
  // Show replacement, whose receipt S21-01 depends on) still receives
  // the delivered pause. Skip only when nothing is audible or
  // starting (held, blocked or stopped), which keeps the
  // no-double-pause rule for the idle-tail case.
  let preserveSuspended = false;
  try {
    preserveSuspended = audioOwnerOf(c)?.nativeBgmPrepareSuspended?.() === true;
  } catch {
    /* expected: suspension check is best-effort */
  }
  if (deliveredSnap?.pending === true && preserveSuspended) {
    // Keep the suspended channel for its hold-pausing settlement.
  } else if (deliveredSnap == null || deliveredSnap.ok === true
    || deliveredSnap.pending === true || !!deliveredSnap.nativeRenderIntent) {
    pauseBgmForHide(c);
  }
  pausePlaytimeForHide(c);
}

/**
 * Playtime tail of a delivered Hide: native keeps hidden time for every
 * non-room owner; the shared clock owner pauses it above.
 * @param {any} c
 */
function hidePlaytimeTail(c) {
  const pack = packIdOf(c);
  // Approved ROP1-B65 (S17-V02): APK terminal Null Hide/Show retains hidden playtime; the shared clock owner now pauses and re-anchors it.
  // Approved ROP1-B77 (S19-10): the APK only paused playtime for roomOwner, counting hidden time in events/mini; the port pauses playtime for all game owners.
  // Approved ROP1-B80 (S21-03): APK non-room Hide/Show counts hidden time; the shared playtime policy pauses it above.
  // Approved ROP1-B112 (S01-V01, round 10): APK pending LoadFrame MainFrame_Null Hide/Show counts hidden time; pauseTimerForAppHide/resumeTimerAfterAppShow pause and re-anchor running playtime above.
  if (pack !== 1) {
    try {
      if (c.state.timers) c.state.timers.lastPlaytimeTick = 0;
    } catch {
      /* expected: playtime anchor reset is best-effort */
    }
  }
  // Packs 5/6 retain their original ordering and minigame behaviour.
  if (pack === 5 || pack === 6) {
    try {
      c?.state?.minigame?.mg?.controller?.setActive?.(false, { appNotification: true });
    } catch {
      /* expected: minigame pause is best-effort */
    }
  }
}

/**
 * Document/window Hide path: pauseGuestForActivity queues the native Hide
 * behind the running frame, then MainFrame_HideNotify runs the audio/clock
 * pauses. `onAppHidden.delivered` (per-context here) dedupes blur +
 * visibilitychange + pagehide from one app switch.
 * @param {any} c
 * @param {any} lifecycle
 */
export function onAppHidden(c, lifecycle) {
  const delivery = frameDeliveryOf(c);
  if (delivery && typeof delivery.retirePhysicalKeys === 'function') delivery.retirePhysicalKeys();
  if (delivery && typeof delivery.notify === 'function' && delivery.delivering !== 'hide') {
    delivery.notify(true, () => onAppHidden(c, lifecycle));
    // S21-02: native GameFrame_HideNotify 0x3d768 runs SM_StopSound 0x3d76c
    // before PlaytimePause(1) 0x3d774 and TimerPause(1) 0x3d780 at the Hide
    // request; the async BGM/paint busy frame must silence audio and bank
    // in-game clocks here.
    earlySilenceForHide(c, delivery, lifecycle);
    holdNativeInputForHide(c);
    // S21-01: a play() suspended across Hide never settles. Mark the attempt
    // so only it may be replaced by a later retry.
    suspendNativeBgmPrepare(c);
    return;
  }
  const pack1 = packIdOf(c) === 1;
  if (pack1 && lifecycle.delivered) return;
  lifecycle.delivered = true;
  clearNativeShowTimer(c);
  // v6 app FIFO: tracked touch UPs queue before any timer/BGM/pause effect.
  flushHideBoundary(c);
  notifyRankingHidden(c);
  deliveredHideAudio(c, lifecycle);
  hidePlaytimeTail(c);
  if (c?.state?.chrome && typeof c?.api?.onAppHidden !== 'function') c.state.chrome.appHidden = true;
}
