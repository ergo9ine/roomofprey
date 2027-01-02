// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — MIDAS timer re-arm pacing (patched/native deadlines).
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { TIMER_WORK_FLOOR_MS, firePatch, timersBucket, frameClock } from './shared.js';

/**
 * Re-arm state for one completed callback (patched pacing).
 * @param {any} f
 * @param {number} completed
 * @returns {any}
 */
export function createRearmState(f, completed) {
  // S18-01 (round 25, review round 7): bound accumulated pace debt to one period.
  if (f.prevPaceSamePeriod && typeof f.prevPaceDeadline === 'number'
    && f.now - f.prevPaceDeadline > f.timer.period) {
    f.prevPaceDeadline = f.now - f.timer.period;
  }
  return {
    f,
    completed,
    timer: f.timer,
    onSteady50Grid: !f.wasShowAdmission && f.admittedPeriod === 50 && f.timer.period === 50
      && f.prevDeadline !== null && f.timer.gridDeadline === f.prevDeadline && f.timer.gridEpoch === f.epoch,
    ownRawDelayEarly: 0,
    scheduledStart: 0,
    rawDelay: 0,
    ownRawDelay: 0,
    p50Stalled: false,
    p50BoundaryClamped: false,
    delay: 0,
    non50BoundaryClamped: false,
    armNow: 0,
    paceBase: 0,
    stalled: false,
    workFloor: false,
    eff: 0,
    paceCarry50: false,
    paceBoundaryClamped: false,
    gridCandidate: 0,
    steadyGridDeadline: null,
  };
}

/**
 * @param {any} rear
 * @param {number} stallLimit
 * @returns {number}
 */
export function paceChainStart(rear, stallLimit) {
  const f = rear.f;
  const same = f.prevPaceSamePeriod && !f.wasShowAdmission
    && f.admittedPeriod === rear.timer.period && f.now - f.prevDeadline <= stallLimit;
  if (!same || !(rear.ownRawDelayEarly < 30 || !rear.onSteady50Grid)) return NaN;
  return f.now < f.prevPaceDeadline ? f.prevPaceDeadline : f.prevPaceDeadline + (f.callbackStart - f.now);
}

/**
 * Approved ROP1-B111/B133 boundary pacing: the next intended boundary stays
 * one period after the previous intended boundary even when the completion
 * floor raised the armed deadline, so a clamped frame does not drag the 18/22
 * fps grid forward by its poll lateness.
 * @param {any} rear
 * @returns {void}
 */
export function computeRearmStart(rear) {
  const { f, timer, completed } = rear;
  rear.ownRawDelayEarly = timer.period - (completed - f.callbackStart);
  if (f.wasShowAdmission || f.admittedPeriod !== timer.period || f.prevDeadline === null) {
    rear.scheduledStart = f.callbackStart;
    return;
  }
  if (timer.period !== 50) {
    const paceFrom = f.prevPaceDeadline === null ? f.prevDeadline : f.prevPaceDeadline;
    // Approved ROP1-B266 (S18-01, round 25): a TRUE native floor
    // (period - work < 30) now carries its intended boundary
    // (prevPace+max(period,work+30)), so it clamps like a
    // boundary correction instead of restarting at the early start.
    // The boundary belongs to this owner only when the armed
    // deadline came from the same period; MyTimer_setFrameRate
    // 0x566e8 can change the owner between the arm and the callback
    // (0x56710 stores only the period), and that old alarm is not a
    // pace boundary for the new period. Approved ROP1-B266
    // (S18-01, round 25): a true-floor re-arm stores the intended
    // boundary instead of the deadline.
    rear.scheduledStart = f.now < paceFrom && f.prevPaceSamePeriod && f.prevPaceDeadline !== f.prevDeadline
      ? paceFrom : f.callbackStart - Math.max(0, f.now - paceFrom);
    return;
  }
  const stallLimit = Math.max(f.admittedPollMs * 1.5, 25);
  const paceStart = paceChainStart(rear, stallLimit);
  if (Number.isFinite(paceStart)) {
    rear.scheduledStart = paceStart;
    return;
  }
  if (f.now - f.prevDeadline > stallLimit) {
    rear.scheduledStart = f.prevDeadline + (f.callbackStart - f.now);
    return;
  }
  if (!rear.onSteady50Grid && f.admittedHasLattice) {
    rear.scheduledStart = f.admittedVsyncCenter + (f.callbackStart - f.now);
    return;
  }
  if (!rear.onSteady50Grid && f.now < f.prevDeadline) {
    rear.scheduledStart = f.callbackStart;
    return;
  }
  rear.scheduledStart = f.prevDeadline + (f.callbackStart - f.now);
}

/**
 * @param {any} rear
 * @param {boolean} p50Stalled
 * @returns {boolean}
 */
export function p50BoundaryOnly(rear, p50Stalled) {
  const { f, timer } = rear;
  if (!(timer.period === 50 && rear.ownRawDelay >= 30 && rear.rawDelay < 30)) return false;
  if (rear.onSteady50Grid) return !p50Stalled;
  const late = f.prevDeadline !== null
    && f.now - f.prevDeadline > Math.max(f.admittedPollMs * 1.5, timer.period);
  return !f.admittedHasLattice && !f.prevPaceSamePeriod && !late
    && !f.wasShowAdmission && f.admittedPeriod === timer.period;
}

/**
 * S18-R32-04: MyTimer_setTimerAfterPaint 0x567dc..0x567e8 clamps delay to 30
 * only when the owner's own period - work is < 30, on every grid; a
 * boundary-only clamp keeps the grid boundary.
 * @param {any} rear
 * @returns {{ delay: number, non50BoundaryClamped: boolean, p50Stalled: boolean, p50BoundaryClamped: boolean }}
 */
export function computeRearmDelay(rear) {
  const { f, timer, completed } = rear;
  rear.rawDelay = timer.period - (completed - rear.scheduledStart);
  rear.ownRawDelay = timer.period - (completed - f.callbackStart);
  const p50Stalled = timer.period === 50 && !f.wasShowAdmission && f.admittedPeriod === timer.period
    && f.prevDeadline !== null
    && (f.now - f.prevDeadline > Math.max(f.admittedPollMs * 1.5, 25) || rear.rawDelay <= 0);
  const p50BoundaryClamped = p50BoundaryOnly(rear, p50Stalled);
  // S18-01: MyTimer_setTimerAfterPaint 0x56794..0x567e8 computes the
  // native delay from the actual callback start, so when own
  // period - work is still >= 30 the 30 ms floor is not limiting.
  // If the approved ROP1-B133 grid correction alone pushes rawDelay
  // under 30, keep the next grid boundary as the deadline (no early
  // floor admission, no grid restart) so 20 fps stays 20 fps.
  if (timer.period === 50) {
    rear.delay = Math.max(TIMER_WORK_FLOOR_MS, rear.rawDelay);
    return { delay: rear.delay, non50BoundaryClamped: false, p50Stalled, p50BoundaryClamped };
  }
  const stallLimit = Math.max(f.admittedPollMs * 1.5, 25);
  const s18LowOverrun = (f.admittedPeriod === 45 || f.admittedPeriod === 55 || f.admittedPeriod === 71)
    && f.admittedPollMs > 26;
  const s18RawStalled = s18LowOverrun ? rear.rawDelay <= -f.admittedPollMs : rear.rawDelay <= 0;
  const non50Stalled = !f.wasShowAdmission && f.admittedPeriod === timer.period && f.prevDeadline !== null
    && (f.now - f.prevDeadline > stallLimit || s18RawStalled);
  rear.delay = rear.ownRawDelay < 30 ? TIMER_WORK_FLOOR_MS : Math.max(TIMER_WORK_FLOOR_MS, rear.rawDelay);
  const non50BoundaryClamped = !non50Stalled && rear.ownRawDelay >= 30 && rear.rawDelay < 30;
  return { delay: rear.delay, non50BoundaryClamped, p50Stalled, p50BoundaryClamped };
}

/**
 * @param {any} f
 * @param {number} scheduledStart
 * @returns {number}
 */
export function rearmPaceBase(f, scheduledStart) {
  if (f.wasShowAdmission || f.admittedPeriod !== f.timer.period) return scheduledStart;
  if (typeof f.prevPaceDeadline === 'number') return f.prevPaceDeadline;
  if (typeof f.prevDeadline === 'number') return f.prevDeadline;
  return scheduledStart;
}

/**
 * Approved ROP1-B266 (S18-01, round 25): the pace chain carries floor-to-floor
 * (a period-50 true floor arms pace=prevPace+eff) and through an off-grid
 * normal frame (pace=prevPace+50), advancing scheduledStart/paceDeadline on
 * the 50 ms pace grid; once the frame is back on the steady 50 ms grid the
 * chain clears (pace=null) and the absolute grid resumes. A stall, a Show
 * admission, or a mid-callback period switch breaks the chain: the overdue
 * pace boundary is dropped instead of being advanced in the past (later
 * normal frames would otherwise burst at ~33 ms until it catches up) or
 * leaked across the switch.
 * @param {any} c
 * @param {any} rear
 * @returns {void}
 */
export function computeRearmPace(c, rear) {
  const { f, timer, completed } = rear;
  // MC_knlSetTimer 0x62104 samples again after MyTimer computes delay.
  rear.armNow = frameClock(c);
  rear.paceBase = rearmPaceBase(f, rear.scheduledStart);
  rear.stalled = !f.wasShowAdmission && f.admittedPeriod === timer.period && f.prevDeadline !== null
    && f.now - f.prevDeadline > Math.max(f.admittedPollMs * 1.5, timer.period);
  rear.workFloor = rear.ownRawDelay < 30 && !rear.stalled;
  rear.eff = Math.max(timer.period, (completed - f.callbackStart) + 30);
  // Approved ROP1-B266 (S18-01, round 25): a period-50 frame that
  // is itself a true floor (own period-work < 30) keeps the pace
  // that armed it as its intended start, so a sustained floor run
  // advances prevPace+max(period,work+30) instead of re-centring on
  // the late vsync start. An off-grid normal frame following a
  // pace chain also keeps that pace grid (prevPace), so the next
  // boundary advances by 50 ms from the floor instead of
  // re-centring on the vsync and dropping the floor debt.
  rear.paceCarry50 = !rear.workFloor && timer.period === 50 && !rear.onSteady50Grid && f.prevPaceSamePeriod
    && !(f.prevDeadline !== null && f.now - f.prevDeadline > Math.max(f.admittedPollMs * 1.5, timer.period))
    && !f.wasShowAdmission && f.admittedPeriod === timer.period;
  // Approved ROP1-B266 (S18-01, round 25): the pace chain carries
  // floor-to-floor (a period-50 true floor arms pace=prevPace+eff)
  // and through an off-grid normal frame (pace=prevPace+50),
  // advancing scheduledStart/paceDeadline on the 50 ms pace grid;
  // once the frame is back on the steady 50 ms grid the chain
  // clears (pace=null) and the absolute grid resumes. A stall,
  // a Show admission, or a mid-callback period switch breaks the
  // chain: the overdue pace boundary is dropped instead of being
  // advanced in the past (later normal frames would otherwise
  // burst at ~33 ms until it catches up) or leaked across the
  // switch.
  rear.paceBoundaryClamped = rear.paceCarry50 && !f.admittedHasLattice
    && rear.ownRawDelay >= 30 && rear.rawDelay < 30;
  rear.gridCandidate = f.prevDeadline + timer.period;
}

/**
 * Approved ROP1-B133 (S21-V01): a steady period-50 grid is an absolute
 * deadline sequence. Only a real completion floor (or a one-shot
 * Show/lattice centering) may reschedule from armNow.
 * @param {any} rear
 * @returns {void}
 */
export function computeRearmGrid(rear) {
  // Approved ROP1-B133 (S21-V01): a steady period-50 grid is an
  // absolute deadline sequence. Re-arming from the arm clock added
  // every poll/start/completion/arm sample offset (and the 2 ms
  // paint) to each boundary, so the grid drifted and re-crossed the
  // rAF lattice. Keep the grid; only a real completion floor (or a
  // one-shot Show/lattice centering) may reschedule from armNow.
  const timer = rear.timer;
  const gridCandidate = rear.gridCandidate;
  rear.steadyGridDeadline = timer.period === 50 && rear.onSteady50Grid && rear.rawDelay >= 30
    && gridCandidate >= rear.armNow + TIMER_WORK_FLOOR_MS
    && gridCandidate >= rear.completed + TIMER_WORK_FLOOR_MS
    && !rear.workFloor
    && !(rear.paceCarry50 && (rear.paceBase + timer.period) > gridCandidate)
    ? gridCandidate : null;
}

/**
 * @param {any} rear
 * @param {{ delay: number, non50BoundaryClamped: boolean, p50BoundaryClamped: boolean }} delayInfo
 * @returns {number}
 */
export function rearmDeadline(rear, delayInfo) {
  const { timer } = rear;
  if (rear.steadyGridDeadline !== null) return rear.steadyGridDeadline;
  if (rear.paceBoundaryClamped || delayInfo.non50BoundaryClamped) return rear.paceBase + timer.period;
  if (delayInfo.p50BoundaryClamped) return rear.gridCandidate;
  return rear.armNow + delayInfo.delay;
}

/**
 * @param {any} rear
 * @param {{ non50BoundaryClamped: boolean }} delayInfo
 * @returns {number | null}
 */
export function rearmPaceDeadline(rear, delayInfo) {
  const { timer } = rear;
  if (rear.workFloor) return rear.paceBase + rear.eff;
  if (rear.paceCarry50 || delayInfo.non50BoundaryClamped) return rear.paceBase + timer.period;
  if (timer.period === 50) return null;
  return timer.deadline;
}

/**
 * @param {any} rear
 * @param {{ non50BoundaryClamped: boolean, p50BoundaryClamped: boolean }} delayInfo
 * @returns {number | null}
 */
export function rearmFloorDeadline(rear, delayInfo) {
  const { timer } = rear;
  const gridFloorRearm = timer.period === 50 && rear.onSteady50Grid && rear.rawDelay >= 30
    && rear.steadyGridDeadline === null;
  // Approved ROP1-B266 (S18-01, round 25): true 30 ms-floor re-arms carry the intended schedule (prevPace+max(period,work+30)) instead of refreshing the pace grid from the early start, so the mean stays at max(period,work+30) and every true floor waits for its pace boundary without look-ahead.
  // S18-01: a boundary-only clamp is not a native work floor, so it must not reopen timerLoop's early window. Approved ROP1-B266 (S18-01, round 25): a period-50 true floor is own period-work < 30 from the actual callback start (like non-50), so an early vsync-edge admission cannot hide it, and a grid-corrected completion clamp keeps the native early window (rawDelay < 30) unless it is a steady boundary clamp.
  const workFloorRearm = timer.period === 50
    ? (rear.ownRawDelay < 30 || (rear.rawDelay < 30 && !delayInfo.p50BoundaryClamped && !rear.paceBoundaryClamped))
    : rear.ownRawDelay < 30;
  return workFloorRearm || gridFloorRearm ? timer.deadline : null;
}

/**
 * @param {any} rear
 * @param {{ p50BoundaryClamped: boolean }} delayInfo
 * @returns {number | null}
 */
export function rearmGridDeadline(rear, delayInfo) {
  const { f, timer } = rear;
  const paceBeyondGrid = rear.paceCarry50 && typeof timer.paceDeadline === 'number'
    && timer.paceDeadline > rear.gridCandidate;
  if (f.wasShowAdmission || timer.period !== 50 || rear.workFloor || paceBeyondGrid) return null;
  if (rear.onSteady50Grid) {
    return rear.steadyGridDeadline !== null || delayInfo.p50BoundaryClamped ? timer.deadline : null;
  }
  return rear.rawDelay >= 30 && f.admittedHasLattice ? timer.deadline : null;
}

/**
 * @param {any} c
 * @param {any} rear
 * @param {{ non50BoundaryClamped: boolean, p50BoundaryClamped: boolean }} delayInfo
 * @returns {void}
 */
export function commitRearmFloorGrid(c, rear, delayInfo) {
  const { f, timer } = rear;
  timer.floorDeadline = rearmFloorDeadline(rear, delayInfo);
  timer.floorPeriod = timer.floorDeadline !== null ? timer.period : null;
  timer.gridDeadline = rearmGridDeadline(rear, delayInfo);
  timer.gridEpoch = f.epoch;
  timersBucket(c).lastTick = timer.deadline - timer.period;
  if (timer.orderSeq) timer.order = timer.orderSeq.next();
  if (rear.onSteady50Grid || delayInfo.p50BoundaryClamped || delayInfo.non50BoundaryClamped) {
    firePatch(c, 'ROP1-B133', 'MyTimer_setTimerAfterPaint:grid', { deadline: timer.deadline });
  }
  if (rear.workFloor || rear.paceCarry50) {
    firePatch(c, 'ROP1-B266', 'MyTimer_setTimerAfterPaint:pace', { paceDeadline: timer.paceDeadline });
  }
}

/**
 * @param {any} c
 * @param {any} rear
 * @param {{ delay: number, non50BoundaryClamped: boolean, p50BoundaryClamped: boolean }} delayInfo
 * @returns {void}
 */
export function commitRearm(c, rear, delayInfo) {
  const { f, timer } = rear;
  timer.deadline = rearmDeadline(rear, delayInfo);
  timer.paceDeadline = rearmPaceDeadline(rear, delayInfo);
  timer.b266Pace = rear.workFloor || rear.paceCarry50;
  timer.pacePeriod = timer.period;
  timer.lastAdmittedStart = f.callbackStart;
  timer.lastAdmittedEpoch = f.epoch;
  commitRearmFloorGrid(c, rear, delayInfo);
}

/**
 * Approved ROP1-B111/B133 re-arm: the next intended boundary stays one period
 * after the previous intended boundary even when the completion floor raised
 * the armed deadline.
 * @param {any} c
 * @param {any} f
 * @param {number} completed
 * @returns {void}
 */
export function patchedRearm(c, f, completed) {
  // Approved ROP1-B111 (S18-02, round 9) / Approved ROP1-B133 (S21-V01, round 14): the APK rearms from actual callback start so 18/22 fps collapse to 20 fps at 60 Hz and 50 ms runs fast on high-Hz monitors; period-50 centers its boundary grid on the observed vsync lattice and advances by 50 ms, while non-20 fps game speeds schedule from the due boundary, both keeping one late callback and the 30 ms work floor.
  const rear = createRearmState(f, completed);
  computeRearmStart(rear);
  const delayInfo = computeRearmDelay(rear);
  computeRearmPace(c, rear);
  computeRearmGrid(rear);
  commitRearm(c, rear, delayInfo);
}

/**
 * Native MyTimer_setTimerAfterPaint 0x567dc..0x567e8: delay is
 * max(30, period - work) from the actual callback start; no grid or pace.
 * @param {any} c
 * @param {any} f
 * @param {number} completed
 * @returns {void}
 */
export function nativeRearm(c, f, completed) {
  const timer = f.timer;
  const armNow = frameClock(c);
  const work = completed - f.callbackStart;
  timer.deadline = armNow + Math.max(TIMER_WORK_FLOOR_MS, timer.period - work);
  timer.gridDeadline = null;
  timer.floorDeadline = null;
  timer.floorPeriod = null;
  timer.paceDeadline = null;
  timer.b266Pace = false;
  timer.pacePeriod = timer.period;
  timer.lastAdmittedStart = f.callbackStart;
  timer.lastAdmittedEpoch = f.epoch;
  timersBucket(c).lastTick = timer.deadline - timer.period;
  if (timer.orderSeq) timer.order = timer.orderSeq.next();
}

/**
 * A browser Show can arrive during async Render; native Show is delivered
 * only after that synchronous callback has finished.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function rearmAfterShow(c, f) {
  const timer = f.timer;
  const completed = frameClock(c);
  timer.deadline = Math.max(timer.deadline, completed + TIMER_WORK_FLOOR_MS);
  timer.showAdmission = true;
  timer.gridDeadline = null;
  timer.floorDeadline = null;
  timer.floorPeriod = null;
  timer.paceDeadline = null;
  timer.b266Pace = false;
  timer.pacePeriod = null;
  timersBucket(c).lastTick = timer.deadline - timer.period;
  if (timer.orderSeq) timer.order = timer.orderSeq.next();
}
