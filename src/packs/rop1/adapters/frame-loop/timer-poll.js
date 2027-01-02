// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — native timer polling, pacing and frame admission.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  MENU_CADENCE_MS,
  TIMER_LOOKAHEAD_MS,
  firePatch,
  anyPatchOn,
  fireEachPatch,
  screenBucket,
  timersBucket,
  sessionOf,
  requestOf,
  screenOf,
  appHiddenOf,
  gameTickMsOf,
  audioOwnerOf,
  nativeMenuIsOpen,
  frameDeliveryOf,
  frameLoopOf,
  frameClock,
  playtimeWallClock,
} from './shared.js';

/* ------------------------------------------------------------------ *
 * Native timer, playtime sampling and the poll lattice
 * ------------------------------------------------------------------ */

/**
 * @param {any} timer
 * @returns {void}
 */
export function clearPollHistory(timer) {
  timer.polls = [];
  timer.dts = [];
  timer.pollMs = 0;
  timer.s18LowRun = 0;
}

/**
 * @param {any} timer
 * @returns {void}
 */
export function clearLowPending(timer) {
  timer.s18LowPendingGap = null;
  timer.s18LowPendingHalf = false;
  timer.s18LowConfirmed = false;
}

/**
 * @param {any} timer
 * @returns {void}
 */
export function resetTimerPacing(timer) {
  clearPollHistory(timer);
  clearLowPending(timer);
  timer.gridDeadline = null;
  timer.floorDeadline = null;
  timer.floorPeriod = null;
  timer.paceDeadline = null;
  timer.b266Pace = false;
  timer.pacePeriod = null;
  timer.lastAdmittedStart = null;
}

/**
 * First pack-1 frame installs the native timer from the current owner state.
 * @param {any} c
 * @returns {any}
 */
export function ensureNativeTimer(c) {
  const loop = frameLoopOf(c);
  if (typeof loop !== 'function') return null;
  const session = sessionOf(c);
  return loop.nativeTimer ??= {
    period: screenOf(c) === 'game' && !nativeMenuIsOpen(c)
      && !(session?.pendingLoader?.kind === 6
        && session.pendingLoader.reason === 'new-game') ? gameTickMsOf(c) : MENU_CADENCE_MS,
    deadline: null, busy: false, epoch: 0,
  };
}

/**
 * Approved ROP1-B70 (S18-08, S21-23) / ROP1-B83 (S21-23): APK playtime uses
 * signed wall deltas; the port samples one monotonic clock and excludes
 * negative elapsed time. Strict-original adds the signed wall-clock delta.
 * @param {any} c
 * @returns {void}
 */
export function samplePlaytime(c) {
  const loop = frameLoopOf(c);
  const session = sessionOf(c);
  if (typeof loop !== 'function' || !session) return;
  const timer = loop.nativeTimer;
  const playing = typeof timer?.period === 'number';
  if (!playing) return;
  const wall = playtimeWallClock(c);
  const timers = timersBucket(c);
  if (loop.playtimeSession !== session) {
    loop.playtimeSession = session;
    loop.wallPlaytimeSampled = timers.lastPlaytimeTick !== 0;
  }
  const waitingForStart = session.pendingLoader?.kind === 6 && session.pendingLoader.reason === 'new-game';
  if (!waitingForStart && timers.retainedNativePlaytimePaused === false && loop.wallPlaytimeSampled) {
    // Approved ROP1-B70 (S18-08, S21-23): APK playtime uses signed wall deltas; use monotonic samples and exclude negative elapsed time.
    // Approved ROP1-B83 (S21-23): APK adds signed wall-clock elapsed; use monotonic playtime and exclude negative spans.
    timers.playtimeMs += anyPatchOn(c, ['ROP1-B70', 'ROP1-B83'])
      ? Math.max(0, wall - timers.lastPlaytimeTick)
      : wall - timers.lastPlaytimeTick;
    fireEachPatch(c, ['ROP1-B70', 'ROP1-B83'], 'frame-loop:playtime-sample', { wall });
  }
  loop.wallPlaytimeSampled = true;
  timers.lastPlaytimeTick = wall;
}

/**
 * S18-R27-01 bootstrap: learn low rAF cadences (30 Hz, throttled 20-25 Hz)
 * into the poll lattice so one-poll lateness is not classed as a stall.
 * @param {any} c
 * @param {any} timer
 * @param {number} pollDt
 * @param {boolean} gameSpeed
 * @returns {{ holdLow: boolean, confirmLow: boolean, confirmGap: number, confirmSecondGap: number | null }}
 */
export function bridgeLowCadence(c, timer, pollDt, gameSpeed) {
  const none = { holdLow: false, confirmLow: false, confirmGap: 0, confirmSecondGap: null };
  const bootstrap = gameSpeed && timer.pollMs === 0 && timer.dts.length < 2;
  if (!bootstrap) {
    clearLowPending(timer);
    return none;
  }
  const curLarge = pollDt >= 27 && pollDt <= 55;
  const curSyncLarge = pollDt >= 56 && pollDt <= 110;
  const pendingGap = timer.s18LowPendingGap;
  if (curLarge && timer.s18LowConfirmed === true) return none;
  if (curLarge && typeof pendingGap === 'number' && timer.s18LowPendingHalf !== true) {
    timer.s18LowPendingGap = null;
    timer.s18LowPendingHalf = false;
    timer.s18LowConfirmed = true;
    return { ...none, confirmLow: true, confirmGap: pendingGap };
  }
  if (curLarge && typeof pendingGap === 'number' && timer.s18LowPendingHalf === true) {
    if (Math.abs(pendingGap - pollDt) <= 4) {
      timer.s18LowPendingGap = null;
      timer.s18LowPendingHalf = false;
      timer.s18LowConfirmed = true;
      return { ...none, confirmLow: true, confirmGap: pendingGap };
    }
    timer.s18LowPendingGap = pollDt;
    timer.s18LowPendingHalf = false;
    timer.s18LowConfirmed = false;
    return { ...none, holdLow: true };
  }
  if (curLarge) {
    timer.s18LowPendingGap = pollDt;
    timer.s18LowPendingHalf = false;
    timer.s18LowConfirmed = false;
    return { ...none, holdLow: true };
  }
  if (curSyncLarge && typeof pendingGap === 'number' && timer.s18LowPendingHalf !== true) {
    if (Math.abs(pollDt - 2 * pendingGap) <= 4) {
      timer.s18LowPendingGap = null;
      timer.s18LowPendingHalf = false;
      timer.s18LowConfirmed = true;
      return { ...none, confirmLow: true, confirmGap: pendingGap, confirmSecondGap: pollDt - pendingGap };
    }
    clearLowPending(timer);
    return none;
  }
  if (curSyncLarge) {
    timer.s18LowPendingGap = pollDt / 2;
    timer.s18LowPendingHalf = true;
    timer.s18LowConfirmed = false;
    return { ...none, holdLow: true };
  }
  clearLowPending(timer);
  firePatch(c, 'ROP1-B111', 'frame-loop:poll-lattice-reset', { pollDt });
  return none;
}

/**
 * @param {any} c
 * @param {any} timer
 * @param {number} now
 * @param {number} pollDt
 * @param {boolean} forceMedian
 * @returns {void}
 */
export function samplePoll(c, timer, now, pollDt, forceMedian) {
  timer.polls.push(now);
  if (timer.polls.length > 3) timer.polls.shift();
  timer.dts.push(pollDt);
  if (timer.dts.length > 3) timer.dts.shift();
  if (timer.dts.length === 2) {
    timer.pollMs = (timer.dts[0] + timer.dts[1]) * 0.5;
    return;
  }
  const [a, b, d] = timer.dts;
  const med = a + b + d - Math.min(a, b, d) - Math.max(a, b, d);
  timer.pollMs = timer.pollMs > 0 && !forceMedian ? timer.pollMs * 0.85 + med * 0.15 : med;
  firePatch(c, 'ROP1-B133', 'frame-loop:poll-lattice', { pollMs: timer.pollMs });
}

/**
 * @param {any} c
 * @param {any} timer
 * @param {number} now
 * @param {number} pollDt
 * @param {{ confirmGap: number, confirmSecondGap: number | null }} bridge
 * @returns {void}
 */
export function confirmPoll(c, timer, now, pollDt, bridge) {
  timer.polls.push(now);
  if (timer.polls.length > 3) timer.polls.shift();
  timer.dts.push(bridge.confirmGap, bridge.confirmSecondGap !== null ? bridge.confirmSecondGap : pollDt);
  if (timer.dts.length > 3) timer.dts = timer.dts.slice(-3);
  if (timer.dts.length === 2) {
    timer.pollMs = (timer.dts[0] + timer.dts[1]) * 0.5;
  } else {
    const [a, b, d] = timer.dts;
    const med = a + b + d - Math.min(a, b, d) - Math.max(a, b, d);
    timer.pollMs = timer.pollMs > 0 ? timer.pollMs * 0.85 + med * 0.15 : med;
  }
  firePatch(c, 'ROP1-B133', 'frame-loop:poll-lattice-confirm', { pollMs: timer.pollMs });
}

/**
 * @param {any} c
 * @param {any} timer
 * @param {number} now
 * @param {number} pollDt
 * @param {number} resetAt
 * @param {number} sampleHi
 * @returns {void}
 */
export function windowPoll(c, timer, now, pollDt, resetAt, sampleHi) {
  if (pollDt < 0 || pollDt >= resetAt || (pollDt > sampleHi && timer.dts.length < 2)) {
    timer.polls = [now];
    timer.dts = [];
    timer.pollMs = 0;
    timer.s18LowRun = 0;
    clearLowPending(timer);
    return;
  }
  if (pollDt >= 4 && pollDt <= sampleHi) {
    samplePoll(c, timer, now, pollDt, false);
    return;
  }
  if (pollDt >= 1 && pollDt < 4 && timer.dts.length >= 2) {
    samplePoll(c, timer, now, pollDt, true);
    return;
  }
  if (pollDt > sampleHi && pollDt < resetAt && timer.dts.length >= 2) {
    // S18-R27-01: keep the established lattice across a missed-vsync gap.
    timer.polls = [now];
    firePatch(c, 'ROP1-B133', 'frame-loop:poll-lattice-keep', { pollDt });
    return;
  }
  if (timer.polls.length === 0) timer.polls = [now];
}

/**
 * @param {any} timer
 * @param {number} epoch
 * @returns {boolean}
 */
export function pollStateFresh(timer, epoch) {
  return Array.isArray(timer.polls) && Array.isArray(timer.dts) && timer.pollEpoch === epoch;
}

/**
 * TimerLoop's poll lattice (S18-R27-01). A learned low cadence keeps one-poll
 * lateness from being treated as a stall; base 50 Hz+ cadences keep exactly
 * the original windows.
 * @param {any} c
 * @param {any} timer
 * @param {number} now
 * @param {number} epoch
 * @returns {void}
 */
export function pollTimerLattice(c, timer, now, epoch) {
  if (appHiddenOf(c)) {
    resetTimerPacing(timer);
    return;
  }
  if (!pollStateFresh(timer, epoch)) {
    resetTimerPacing(timer);
    timer.pollEpoch = epoch;
  }
  const gameSpeed = timer.period === 45 || timer.period === 55 || timer.period === 71;
  // S18-R27-01 round 3: a low-cadence lattice learned by a game-speed owner
  // must not leak into a non-game-speed owner (notebook/title period 50
  // installed by commitNativeMenuOpen / backToTitle with no epoch change).
  if (!gameSpeed && timer.pollMs > 26) {
    clearPollHistory(timer);
    clearLowPending(timer);
  }
  const prevPoll = timer.polls.length > 0 ? timer.polls[timer.polls.length - 1] : null;
  const pollDt = prevPoll !== null ? now - prevPoll : -1;
  const useNewLattice = gameSpeed && (timer.pollMs > 26 || (timer.pollMs === 0 && timer.dts.length < 2));
  const resetAt = useNewLattice ? 100 : 45;
  const sampleHi = useNewLattice ? 55 : 26;
  // S18-R27-01 round 3 (a): a mid-session drop to a low cadence leaves an
  // established high-cadence lattice; after three 27-55 ms gaps re-learn.
  if (gameSpeed && timer.pollMs <= 26 && timer.dts.length >= 2 && pollDt >= 27 && pollDt <= 55) {
    timer.s18LowRun = (timer.s18LowRun || 0) + 1;
  } else {
    timer.s18LowRun = 0;
  }
  const staleReset = timer.s18LowRun >= 3;
  if (staleReset) timer.s18LowRun = 0;
  const bridge = bridgeLowCadence(c, timer, pollDt, gameSpeed);
  if (staleReset || bridge.holdLow) {
    timer.polls = [now];
    timer.dts = [];
    timer.pollMs = 0;
    timer.s18LowRun = 0;
    return;
  }
  if (bridge.confirmLow) {
    confirmPoll(c, timer, now, pollDt, bridge);
    return;
  }
  windowPoll(c, timer, now, pollDt, resetAt, sampleHi);
}

/* ------------------------------------------------------------------ *
 * MIDAS timer admission / re-arm (frame pacing engine)
 * ------------------------------------------------------------------ */

/**
 * One frame transaction's captured scheduling seam.
 * @param {any} timer
 * @param {number} now
 * @returns {any}
 */
export function createFrameContext(timer, now) {
  return {
    timer,
    now,
    started: false,
    callbackStart: now,
    epoch: timer?.epoch,
    busyFrame: undefined,
    paintWork: undefined,
    prevDeadline: null,
    prevPaceDeadline: null,
    prevPaceSamePeriod: false,
    admittedPeriod: null,
    wasShowAdmission: false,
    admittedHasLattice: false,
    admittedVsyncCenter: now,
    admittedPollMs: 0,
    deferredRankingConnect: null,
    nativePack1: false,
    bgmOwner: null,
  };
}

/**
 * Half-poll tolerance for a steady period-50 owner (ROP1-B133 grid).
 * @param {any} timer
 * @param {any} f
 * @param {number} period
 * @param {boolean} earlyAdmit
 * @param {boolean} floorClamped
 * @param {number} halfPollTol
 * @returns {number}
 */
export function admissionJitter(timer, f, period, earlyAdmit, floorClamped, halfPollTol) {
  if (earlyAdmit || period !== 50 || timer.period !== 50 || floorClamped || halfPollTol <= 0) return 0;
  const freshStamp = typeof timer.lastAdmittedStart !== 'number' || timer.lastAdmittedEpoch !== f.epoch;
  if (freshStamp || f.now < timer.lastAdmittedStart || f.now - timer.lastAdmittedStart >= 50 - halfPollTol) {
    return halfPollTol;
  }
  return 0;
}

/**
 * Approved ROP1-B111 (S18-02, round 9) / Approved ROP1-B133 (S21-V01, round 14): the APK early-admitted (now + 10 > due) giving 41.7-44.4 ms steps on high-refresh displays; gameplay speeds wait for now >= deadline, while steady period-50 owners admit within half of the observed rAF interval on a vsync-centered 50 ms boundary grid so 20 fps stays steady on every display without 60 Hz phase-edge hitches.
 * S21-01 / S19-V01: MIDASKernelManager::timerLoop 0x6913c..0x69224 admits floor-clamped re-arms at now + 10 > due (strict).
 * S21-01 (round 17): the armed alarm keeps that admission after MyTimer_setFrameRateDefault 0x56740 changes the owner period (0x566e8/0x56710 stores only _mTimer+8; timerLoop never reads a period), so a floor-clamped deadline is admitted early whatever period armed it.
 * @param {any} c
 * @param {any} f
 * @param {number} period
 * @returns {{ wait: boolean, hasLattice: boolean }}
 */
export function pacedAdmission(c, f, period) {
  const timer = f.timer;
  const epoch = f.epoch;
  const floorClamped = timer.floorDeadline === timer.deadline && timer.gridEpoch === epoch;
  const earlyAdmit = timer.showAdmission === true || (floorClamped && period === timer.period);
  const hasPollLattice = Array.isArray(timer.dts) && timer.dts.length >= 2 && timer.pollMs >= 3.5;
  const halfPollTol = hasPollLattice ? Math.min(8.5, timer.pollMs * 0.5) : 0;
  const jitterTol = admissionJitter(timer, f, period, earlyAdmit, floorClamped, halfPollTol);
  // Approved ROP1-B266 (S18-01, round 25): APK MyTimer_setTimerAfterPaint 0x56778 arms completion+max(30,period-work) and timerLoop 0x6913c admits floor frames at now+10>due, so slow frames run faster; true-floor re-arms carry a pace boundary (prevPace+max(period,work+30)) on the ROP1-B133 grid and wait for it (now >= paceDeadline, no look-ahead), keeping the mean at max(period,work+30) without starting before work end+20. A period-50 pace chain is also carried through an off-grid normal frame (pace=prevPace+50), so isolated floors average mean(max(50,work+30)) instead of dropping their debt.
  const paceWait = floorClamped && timer.b266Pace === true && typeof timer.paceDeadline === 'number'
    && timer.pacePeriod === period && period === timer.period && f.now < timer.paceDeadline;
  // MIDASKernelManager::timerLoop0x6913c..0x69224: equality still waits.
  if (timer.busy || frameDeliveryOf(c)?.busy) return { wait: true, hasLattice: hasPollLattice };
  if (earlyAdmit ? f.now + TIMER_LOOKAHEAD_MS <= timer.deadline : f.now + jitterTol < timer.deadline) {
    return { wait: true, hasLattice: hasPollLattice };
  }
  if (paceWait) return { wait: true, hasLattice: hasPollLattice };
  return { wait: false, hasLattice: hasPollLattice };
}

/**
 * Native TimerLoop branch: admit once the 10 ms look-ahead reaches the due
 * deadline; no lattice jitter and no pace boundary.
 * @param {any} c
 * @param {any} f
 * @returns {{ wait: boolean, hasLattice: boolean }}
 */
export function nativeAdmission(c, f) {
  if (f.timer.busy || frameDeliveryOf(c)?.busy) return { wait: true, hasLattice: false };
  if (f.now + TIMER_LOOKAHEAD_MS <= f.timer.deadline) return { wait: true, hasLattice: false };
  return { wait: false, hasLattice: false };
}

/**
 * @param {any} timer
 * @param {number} anchor
 * @param {number} period
 * @returns {void}
 */
export function prepareTimerDeadline(timer, anchor, period) {
  if (timer.deadline !== null) return;
  timer.deadline = anchor + period;
  timer.showAdmission = false;
  timer.gridDeadline = null;
  timer.floorDeadline = null;
  timer.floorPeriod = null;
  timer.paceDeadline = null;
  timer.b266Pace = false;
  timer.pacePeriod = null;
  if (timer.orderSeq) timer.order = timer.orderSeq.next();
}

/**
 * LoadFrame's Null Show leaves audio to this Process (0x56894), which can
 * free/select a different clip before Render/checker.
 * @param {any} c
 * @returns {void}
 */
export function resumeLoaderBgmAtAdmission(c) {
  const loop = frameLoopOf(c);
  if (typeof loop !== 'function') return;
  const resumeBgm = loop.nativeBgmResume;
  if (resumeBgm?.wait !== 'loader' || resumeBgm.session !== sessionOf(c)
    || resumeBgm.request !== requestOf(c) || c?.gate?.isCurrent?.(requestOf(c)) !== true) return;
  loop.nativeBgmResume = null;
  audioOwnerOf(c)?.finishBgmRender?.(resumeBgm.intent);
}

/**
 * timerCB0x56874 owns one Process/Render/flush/audio transaction. The
 * deadline belongs to that transaction, even when Render changes owners.
 * @param {any} c
 * @param {any} f
 * @param {number} anchor
 * @param {number} period
 * @returns {boolean}
 */
export function admitFrame(c, f, anchor, period) {
  const timer = f.timer;
  if (!timer) return true;
  prepareTimerDeadline(timer, anchor, period);
  const pacing = anyPatchOn(c, ['ROP1-B111', 'ROP1-B133', 'ROP1-B266']);
  const admission = pacing ? pacedAdmission(c, f, period) : nativeAdmission(c, f);
  if (admission.wait) return false;
  f.prevDeadline = timer.deadline;
  f.prevPaceSamePeriod = typeof timer.paceDeadline === 'number' && timer.pacePeriod === timer.period;
  f.prevPaceDeadline = f.prevPaceSamePeriod ? timer.paceDeadline : timer.deadline;
  f.admittedPeriod = period;
  f.wasShowAdmission = timer.showAdmission === true;
  f.admittedHasLattice = admission.hasLattice;
  f.admittedPollMs = timer.pollMs || 0;
  f.admittedVsyncCenter = admission.hasLattice && Array.isArray(timer.polls) && timer.polls.length === 3
    ? Math.round((timer.polls[0] + timer.polls[1] + timer.polls[2]) / 3 + timer.pollMs)
    : f.now;
  timer.showAdmission = false;
  delete timer.scheduledShowTick;
  // timerCB 0x5687c/0x56890 samples its start after timerLoop's poll.
  f.callbackStart = frameClock(c);
  timer.busy = true;
  const owner = audioOwnerOf(c);
  screenBucket(c).nativeFramePrepareAtStart = owner && typeof owner.nativeBgmPrepareProgress === 'function'
    ? owner.nativeBgmPrepareProgress() : null;
  f.busyFrame = frameDeliveryOf(c)?.begin();
  f.started = true;
  resumeLoaderBgmAtAdmission(c);
  if (pacing) fireEachPatch(c, ['ROP1-B111', 'ROP1-B133', 'ROP1-B266'], 'timerLoop:admit', { period });
  return true;
}
