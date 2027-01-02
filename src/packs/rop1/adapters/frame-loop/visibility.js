// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — app HideNotify/ShowNotify ordering and show-timer scheduling.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { TITLE_CADENCE_MS } from '../../presentation/render/title.js';
import { rop1WallNow } from '../state.js';
import {
  MENU_CADENCE_MS,
  TIMER_WORK_FLOOR_MS,
  FRAME_LANES,
  lanePolicyContext,
  firePatch,
  anyPatchOn,
  fireEachPatch,
  laneApi,
  callLane,
  timersBucket,
  chromeBucket,
  packIdOf,
  sessionOf,
  requestOf,
  screenOf,
  appHiddenOf,
  gameTickMsOf,
  audioOwnerOf,
  nativeMenuIsOpen,
  frameDeliveryOf,
  frameLoopOf,
  monotonicNow,
} from './shared.js';

/* ------------------------------------------------------------------ *
 * App visibility: HideNotify / ShowNotify ordering
 * ------------------------------------------------------------------ */

/**
 * @param {any} c
 * @returns {any}
 */
export function nativeTimerOf(c) {
  const loop = frameLoopOf(c);
  if (typeof loop !== 'function') return null;
  return loop.nativeTimer ?? null;
}

/**
 * S21-01: a play() suspended across Hide never settles. Mark the attempt so
 * only it may be replaced by a later retry.
 * @param {any} c
 * @returns {void}
 */
export function suspendHiddenAudio(c) {
  try {
    const owner = audioOwnerOf(c);
    if (owner && typeof owner.suspendNativeBgmPrepare === 'function') owner.suspendNativeBgmPrepare();
  } catch {
    /* expected: suspension mark is best-effort */
  }
}

/**
 * Bank in-game clocks at the Hide request while the frame is busy.
 * S21-02: native GameFrame_HideNotify 0x3d768 samples playtime/timer at Hide
 * request (0x3d774/0x3d780, banked inside PlaytimePause 0x3d714..0x3d738 /
 * TimerPause 0x3d10c..0x3d128) without waiting behind an async load.
 * @param {any} c
 * @param {any} delivery
 * @returns {void}
 */
export function bankHideClocks(c, delivery) {
  if (packIdOf(c) !== 1 || !delivery?.busy || screenOf(c) !== 'game') return;
  try {
    callLane(c, 'pauseTimerForAppHide');
  } catch {
    /* expected: hide boundary never fails */
  }
}

/**
 * S21-01: native input holds midas_mutex, so a queued HideNotify cannot run
 * behind the held frame; mark the hold suspended for the Show wake.
 * @param {any} c
 * @returns {void}
 */
export function suspendNativeInputHold(c) {
  const loop = frameLoopOf(c);
  if (typeof loop === 'function' && loop.nativeInputHold) loop.nativeInputHold.suspended = true;
}

/**
 * Hide the app. `onHideDelivered` runs inside the delivered HideNotify,
 * i.e. after the pause's cancelActiveTouches UP(20)s (queued before the
 * pause lambda, DEX 0x3d1b4..0x3d1ca), exactly where MiniGame_HideNotify
 * 0x53b50 runs in the guest's own frame HideNotify.
 * pauseGuestForActivity 0x3d1a4: activityPauseRequested is set before any
 * blocked guest callback / queued key can finish; lambda$queueKey$2 0x3cea8
 * drops waiting keys. Queue HideNotify while preserving nativeInputHold so
 * Hide/Show completion and the first Show timer reservation are deferred
 * until the in-progress input/music callback completes.
 * pauseGuestForActivity 0x3d1a4 sets activityPauseRequested before Hide and
 * lambda$queueKey$2 0x3cea8 drops every queued key while guestPaused, so a
 * physical key released in another window can never be matched afterwards.
 * @param {(() => void) | null} [onHideDelivered]
 * @param {any} [source] host context
 * @returns {void}
 */
export function onAppHidden(onHideDelivered = null, source = null) {
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  const delivery = frameDeliveryOf(c);
  if (delivery?.retirePhysicalKeys) delivery.retirePhysicalKeys();
  if (delivery && delivery.delivering !== 'hide') {
    delivery.notify(true, () => onAppHidden(onHideDelivered, c));
    bankHideClocks(c, delivery);
    suspendNativeInputHold(c);
    suspendHiddenAudio(c);
    return;
  }
  const chrome = chromeBucket(c);
  if (appHiddenOf(c)) {
    // A second hide has no delivered HideNotify of its own; run the guest
    // hide now so a mini owner can never stay active behind the flag.
    if (typeof onHideDelivered === 'function') {
      try { onHideDelivered(); } catch { /* expected: hide boundary never fails */ }
    }
    return;
  }
  chrome.appHidden = true;
  if (typeof onHideDelivered === 'function') {
    try { onHideDelivered(); } catch { /* expected: hide boundary never fails */ }
  }
  const timer = nativeTimerOf(c);
  if (timer) {
    delete timer.scheduledShowTick;
    delete timer.showAdmission;
  }
  callLane(c, 'pauseTimerForAppHide');
}

/**
 * S21-01: wake a Hide-suspended preparation before queueing Show, as
 * media-only work. The original hold stays active until the replacement
 * settles; no queued guest input is delivered here.
 * @param {any} c
 * @returns {void}
 */
export function wakeSuspendedShowAudio(c) {
  try {
    const owner = audioOwnerOf(c);
    const ownerSuspended = owner && typeof owner.nativeBgmPrepareSuspended === 'function'
      && owner.nativeBgmPrepareSuspended();
    const loop = frameLoopOf(c);
    const holdSuspended = typeof loop === 'function' && loop?.nativeInputHold?.suspended === true;
    if (!ownerSuspended && !holdSuspended) return;
    const ensureTrack = laneApi(c, 'ensureTrack');
    const desiredTrackKey = laneApi(c, 'desiredTrackKey');
    if (!ensureTrack || !desiredTrackKey) return;
    const snap = typeof owner?.snapshot === 'function' ? owner.snapshot() : null;
    const token = requestOf(c);
    if (callLane(c, 'isOptionsAudioHeld') !== true) {
      const key = snap?.bgmKey && snap.bgmKey !== 'stop' ? snap.bgmKey : desiredTrackKey();
      ensureTrack(key, token, { retry: true });
    } else if ((ownerSuspended || snap?.pending === true) && snap?.bgmKey && snap.bgmKey !== 'stop') {
      // S16-01: timerCB 0x568c8 runs CheckPlayBGM unconditionally, including
      // after OptionMenu_KeyPressed 0x5b2b0 -> SM_StopSound retained _pBgmClip.
      // Wake an already-suspended preparation even while Options owns audio.
      ensureTrack(snap.bgmKey, token, { retry: true });
    }
  } catch {
    /* expected: visibility wake is best-effort */
  }
}

/**
 * `gameTouchClock` with the app.js Date.now fallback (fractional allowed).
 * @param {any} c
 * @returns {number}
 */
export function gameClockNow(c) {
  const clock = laneApi(c, 'gameTouchClock');
  if (clock) {
    try {
      const value = Number(clock());
      if (Number.isFinite(value)) return value;
    } catch {
      /* expected: a detached clock seam may reject a probe */
    }
  }
  return rop1WallNow(c);
}

/**
 * Approved ROP1-B19/B68/B76/B79: preserve the returning owner's cadence.
 * The native MyTimer_setTimer 0x56848 tails into MyTimer_setFrameRateMenu
 * 0x56760 (r0=0x14) and overwrites every owner with 20 fps; the port keeps
 * the hidden owner's selected period. When none of the four is enabled the
 * native overwrite runs and zero patch events are emitted.
 * @param {any} c
 * @param {any} timer
 * @returns {void}
 */
export function applyShowCadence(c, timer) {
  const ids = ['ROP1-B19', 'ROP1-B68', 'ROP1-B76', 'ROP1-B79'];
  if (!anyPatchOn(c, ids)) {
    timer.period = MENU_CADENCE_MS;
    return;
  }
  // Approved ROP1-B19 (S06-06): splash/title/loading and open notebook keep 50ms; gameplay keeps the live owner period.
  // Approved ROP1-B68 (S18-03, S21-02, S06-06, S19-09): MyTimer_setTimer 0x56848
  // tails into MyTimer_setFrameRateMenu 0x56760 (r0=0x14) and overwrites every
  // owner with 20fps. Keep the period the owner already runs; only a timer this
  // Show had to create is armed from the selected owner state.
  // Approved ROP1-B76 (S19-09): the APK overwrites the active rate with 50ms on resume; the port preserves the returning owner's selected period.
  // Approved ROP1-B79 (S21-02): APK Show forces 50ms; retain the current owner's selected period.
  const screen = screenOf(c);
  const session = sessionOf(c);
  const menuCadence = screen !== 'game' || nativeMenuIsOpen(c)
    || (session?.pendingLoader?.kind === 6
      && (session.pendingLoader.reason === 'new-game' || session.pendingLoader.reason === 'checkpoint-load'));
  if (typeof timer.period !== 'number') {
    timer.period = menuCadence ? MENU_CADENCE_MS : gameTickMsOf(c);
  }
  fireEachPatch(c, ids, 'MainFrame_ShowNotify:preserve-cadence', { period: timer.period });
}

/**
 * MyTimer_setTimer 0x56818 re-arms one 30 ms callback on Show. A timer this
 * Show had to create is armed from the selected owner state; an existing
 * reservation keeps its own deadline.
 * @param {any} c
 * @returns {boolean}
 */
export function scheduleShowTimer(c) {
  const loop = frameLoopOf(c);
  if (typeof loop !== 'function') return false;
  const timer = loop.nativeTimer ??= { epoch: 0, busy: false };
  const hasReservation = timer.scheduledShowTick !== undefined
    || (timer.showAdmission === true && typeof timer.deadline === 'number');
  if (hasReservation) {
    delete timer.scheduledShowTick;
    return true;
  }
  const schedNow = gameClockNow(c);
  timer.epoch += 1;
  timer.deadline = schedNow + TIMER_WORK_FLOOR_MS;
  timer.showAdmission = true;
  applyShowCadence(c, timer);
  const screen = screenOf(c);
  if (screen === 'splash') {
    // MainFrame_ShowNotify 0x4e264 -> MyTimer_setTimer: first callback in30ms.
    timersBucket(c).lastSplashTick = schedNow - 20;
  } else if (screen === 'title') {
    // MainFrame_ShowNotify 0x4e234 re-arms MyTimer_setTimer 0x56818
    // once: its first due delay is 30 ms, then the menu period is 50 ms.
    // Keep that deadline instead of dropping the first visible title RAF.
    timersBucket(c).lastTick = schedNow + TIMER_WORK_FLOOR_MS - TITLE_CADENCE_MS;
  } else if (screen !== 'game') {
    timersBucket(c).lastTick = 0;
  }
  return true;
}

/**
 * Non-pack1 (and no-loop) Show anchors: splash restarts 20 ms into the native
 * 30 ms callback, title keeps its first visible deadline, anything else
 * re-anchors the legacy pack tick.
 * @param {any} c
 * @returns {void}
 */
export function scheduleLegacyShowAnchors(c) {
  const timers = timersBucket(c);
  const now = monotonicNow(c);
  if (packIdOf(c) === 1 && screenOf(c) === 'splash') {
    // MainFrame_ShowNotify 0x4e264 -> MyTimer_setTimer: first callback in30ms.
    timers.lastSplashTick = now - 20;
  } else if (packIdOf(c) === 1 && screenOf(c) === 'title') {
    // MainFrame_ShowNotify 0x4e234 re-arms MyTimer_setTimer 0x56818
    // once: its first due delay is 30 ms, then the menu period is 50 ms.
    // Keep that deadline instead of dropping the first visible title RAF.
    timers.lastTick = now + TIMER_WORK_FLOOR_MS - TITLE_CADENCE_MS;
  } else if (packIdOf(c) !== 1 || screenOf(c) !== 'game') {
    timers.lastTick = 0;
  }
}

/**
 * Document/window Show path. Approved ROP1-B106 (S22-V01, round 9): the APK
 * deletes and NULL-recreates the LCD GL texture across pause/resume (0x65534 /
 * 0x65580 -> 0x69f64) and draws it before the 30ms Show timer uploads; the
 * port preserves the presented LCD texture and lastFrame across hide/show.
 * @param {(() => void) | null} [onShowDelivered]
 * @param {any} [source] host context
 * @returns {void}
 */
export function onAppVisible(onShowDelivered = null, source = null) {
  // Approved ROP1-B106 (S22-V01, round 9): the APK deletes and NULL-recreates the LCD GL texture across pause/resume (0x65534 / 0x65580 -> 0x69f64) and draws it before the 30ms Show timer uploads; the port preserves the presented LCD texture and lastFrame across hide/show.
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  const delivery = frameDeliveryOf(c);
  if (delivery && delivery.delivering !== 'show') {
    wakeSuspendedShowAudio(c);
    delivery.notify(false, () => onAppVisible(onShowDelivered, c));
    return;
  }
  if (!appHiddenOf(c)) {
    if (typeof onShowDelivered === 'function') {
      try { onShowDelivered(); } catch { /* expected: show boundary never fails */ }
    }
    return;
  }
  chromeBucket(c).appHidden = false;
  if (typeof onShowDelivered === 'function') {
    try { onShowDelivered(); } catch { /* expected: show boundary never fails */ }
  }
  if (packIdOf(c) === 1) firePatch(c, 'ROP1-B106', 'MainFrame_ShowNotify:preserve-lcd');
  const timers = timersBucket(c);
  if (packIdOf(c) !== 1) timers.lastPlaytimeTick = 0;
  if (packIdOf(c) === 1 || screenOf(c) === 'game') callLane(c, 'resumeTimerAfterAppShow');
  if (packIdOf(c) === 1 && typeof frameLoopOf(c) === 'function') {
    scheduleShowTimer(c);
    return;
  }
  scheduleLegacyShowAnchors(c);
}

/**
 * @param {any} [source] host context
 * @returns {boolean}
 */
export function isAppHidden(source = null) {
  const c = lanePolicyContext(source) ?? FRAME_LANES.current()?.c ?? null;
  return appHiddenOf(c);
}
