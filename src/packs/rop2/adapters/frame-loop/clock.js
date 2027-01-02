// @ts-check
import { readRop2WallMs } from '../state.js';
import { clampFrameWallDelta } from './shared.js';

/**
 * Read the pre-slice clock-run flags the idle branch compares after tick().
 * @param {any} session
 * @returns {any}
 */
export function readRop2SliceClockFlags(session) {
  const prevSel = session?.wait === 'select' ? session.select : null;
  const prevTimer2 = session?.game?.timer2;
  return {
    prevPlaytimeRunning: Boolean(
      session && !session.entrySettle
      && !(session.wait === 'loader' && session.pendingLoader?.kind === 5)
      && !session.playTimePaused
      && session._playtimePausedByModal !== true,
    ),
    prevSel,
    prevSelectGen: session?.selectGen ?? 0,
    prevSelectTimedRunning: Boolean(
      prevSel && Number.isInteger(prevSel.timerTotalSec) && prevSel.timerTotalSec > 0
      && prevSel.timerPaused !== true && !session?.skipping,
    ),
    prevTimerArmGen: session?._timerArmGen ?? 0,
    prevChapterRunning: Boolean(
      prevTimer2 && prevTimer2.loaded && prevTimer2.limitMs > 0 && !prevTimer2.paused,
    ),
  };
}

/**
 * S02-V03: GameFrame_ShowNotify @ 0x43138 independently stamps
 * PlaytimePause(0) @ 0x42fc8 and TimerPause(0) @ 0x430f4 before
 * MainFrame_ShowNotify @ 0x5c078 -> MC_knlSetTimer @ 0x79bb4 samples armNow.
 * @param {any} c
 * @param {any} flags
 * @param {number} frameHeadAt
 * @param {number} sliceMs
 * @returns {void}
 */
export function bankRop2ShowResumeGaps(c, flags, frameHeadAt, sliceMs) {
  if (!(c.rop2.gameplayResumeAt > 0)) return;
  const session = c.rop2.session;
  const sliceStart = frameHeadAt - sliceMs;
  const showResume = c.rop2.resumeShowArmed === true;
  const hasSyncedPlayAnchor = !(c.rop2.gameplayResumeAt > 1e11 && Math.abs(sliceStart) < 1e9);
  if ((showResume || c.rop2.gameplayResumeAt < sliceStart) && hasSyncedPlayAnchor) {
    const rawPlayExtra = Math.floor(sliceStart - c.rop2.gameplayResumeAt);
    const resumePlaytimeExtraMs = clampFrameWallDelta(
      c, rawPlayExtra, 'MainFrame_ShowNotify:clamp-negative-playtime-gap',
    );
    if (resumePlaytimeExtraMs !== 0 && flags.prevPlaytimeRunning) {
      c.rop2VmFn('accruePlayTime').call(session, resumePlaytimeExtraMs);
    }
  } else if (!showResume) {
    const clampedSliceStart = Math.max(0, sliceStart);
    const playResumeOffset = Math.max(0, Math.min(sliceMs, Math.floor(c.rop2.gameplayResumeAt - clampedSliceStart)));
    if (playResumeOffset > 0) {
      session?.notePlaytimeMidFrameOffset?.(playResumeOffset);
    }
  }
  if (!(c.rop2.chapterClockSampleAt > 0)) return;
  const hasSyncedChapResume = !(c.rop2.chapterClockSampleAt > 1e11 && Math.abs(sliceStart) < 1e9);
  if ((showResume || c.rop2.chapterClockSampleAt < sliceStart) && hasSyncedChapResume) {
    const resumeChapterExtraMs = Math.floor(sliceStart - c.rop2.chapterClockSampleAt);
    if (resumeChapterExtraMs !== 0 && flags.prevChapterRunning) {
      c.rop2VmFn('accrueChapterTime').call(session, resumeChapterExtraMs);
    }
  } else if (!showResume) {
    const clampedSliceStart = Math.max(0, sliceStart);
    const chapResumeOffset = Math.max(0, Math.min(sliceMs, Math.floor(c.rop2.chapterClockSampleAt - clampedSliceStart)));
    if (chapResumeOffset > 0) {
      session?.noteChapterMidFrameOffset?.(chapResumeOffset);
    }
  }
  c.rop2.resumeShowArmed = false;
}

/**
 * HEAD's non-resume idle branch: a negative room-timer render precharge (a
 * chapter-clock rollback) is synced into the bank before this slice's tick.
 * @param {any} c
 * @param {any} flags
 * @param {{ frameHeadAt: number, sliceMs: number, pumpWallAnchored: boolean }} clocks
 * @returns {void}
 */
export function syncRop2ChapterRollbackPrecharge(c, flags, clocks) {
  const { frameHeadAt, sliceMs, pumpWallAnchored } = clocks;
  if (!pumpWallAnchored || !flags.prevChapterRunning || !(c.rop2.chapterClockSampleAt > 0)) return;
  if (c.rop2.chapterClockSampleAt > 1e11 && frameHeadAt < 1e9) return;
  if ((c.rop2.session?._roomTimerRenderPrechargedMs ?? 0) >= 0) return;
  c.rop2.session?.clearRoomTimerRenderPrecharge?.();
  const chapRollbackSync = Math.floor(frameHeadAt - c.rop2.chapterClockSampleAt) - sliceMs;
  if (chapRollbackSync !== 0) {
    c.rop2VmFn('accrueChapterTime').call(c.rop2.session, chapRollbackSync);
  }
}

/**
 * Publish the post-tick wall anchors the next slice charges from.
 * @param {any} c
 * @param {any} flags
 * @param {{ frameHeadAt: number, wallAt: number, pumpWallAnchored: boolean, selectRenderMs: number }} clocks
 * @returns {void}
 */
export function publishRop2PostTickClockAnchors(c, flags, clocks) {
  const session = c.rop2.session;
  const anchors = session?.lastClockAnchors?.() ?? null;
  publishRop2PlaytimeAnchor(c, flags, clocks, anchors);
  publishRop2SelectAnchor(c, flags, clocks, anchors);
  publishRop2ChapterAnchor(c, flags, clocks, anchors);
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} clocks
 * @param {any} anchors
 * @returns {void}
 */
export function publishRop2PlaytimeAnchor(c, flags, clocks, anchors) {
  const session = c.rop2.session;
  const { frameHeadAt, wallAt, pumpWallAnchored } = clocks;
  const postRunning = Boolean(
    session && !session.entrySettle
    && !(session.wait === 'loader' && session.pendingLoader?.kind === 5)
    && !session.playTimePaused
    && session._playtimePausedByModal !== true,
  );
  if (postRunning && anchors?.playtimeAt > 0) {
    if (pumpWallAnchored) {
      session?.notePlaytimeMidFrameOffset?.(Math.max(0, Math.floor(anchors.playtimeAt - frameHeadAt)));
    }
    c.rop2.lastClockSampleAt = anchors.playtimeAt;
    return;
  }
  if (!flags.prevPlaytimeRunning && postRunning) {
    if (pumpWallAnchored) {
      session?.notePlaytimeMidFrameOffset?.(Math.max(0, Math.floor(wallAt - frameHeadAt)));
    }
    c.rop2.lastClockSampleAt = wallAt;
    return;
  }
  const playRem = session?._playtimeMidFrameOffsetMs > 0 ? session._playtimeMidFrameOffsetMs : 0;
  c.rop2.lastClockSampleAt = frameHeadAt + playRem;
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} clocks
 * @param {any} anchors
 * @returns {void}
 */
export function publishRop2SelectAnchor(c, flags, clocks, anchors) {
  const session = c.rop2.session;
  const { frameHeadAt, wallAt, pumpWallAnchored, selectRenderMs } = clocks;
  const postRunning = isRop2SelectClockRunning(session);
  if (!postRunning) {
    c.rop2.selectClockSampleAt = 0;
    return;
  }
  if (anchors?.selectAt > 0) {
    if (pumpWallAnchored) {
      session?.noteSelectMidFrameOffset?.(Math.max(0, Math.floor(anchors.selectAt - frameHeadAt)));
    }
    c.rop2.selectClockSampleAt = anchors.selectRenderAt || anchors.selectAt;
    return;
  }
  if (flags.prevSelectTimedRunning && (session?.selectGen ?? 0) === flags.prevSelectGen) {
    const selRem = session?._selectMidFrameOffsetMs > 0 ? session._selectMidFrameOffsetMs : 0;
    // S18-R3-02: accounted through the drawSTimer Render sample (@ 0x3d798).
    c.rop2.selectClockSampleAt = anchors?.selectRenderAt || (frameHeadAt + selRem + selectRenderMs);
    return;
  }
  if (pumpWallAnchored) {
    session?.noteSelectMidFrameOffset?.(Math.max(0, Math.floor(wallAt - frameHeadAt)));
  }
  c.rop2.selectClockSampleAt = wallAt;
}

/**
 * @param {any} session
 * @returns {boolean}
 */
export function isRop2SelectClockRunning(session) {
  const sel = session?.wait === 'select' ? session.select : null;
  if (!sel) return false;
  if (!Number.isInteger(sel.timerTotalSec) || sel.timerTotalSec <= 0) return false;
  return sel.timerPaused !== true && !session?.skipping;
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} clocks
 * @param {any} anchors
 * @returns {void}
 */
export function publishRop2ChapterAnchor(c, flags, clocks, anchors) {
  const session = c.rop2.session;
  const { frameHeadAt, wallAt, pumpWallAnchored } = clocks;
  const postTimer2 = session?.game?.timer2;
  const postRunning = Boolean(postTimer2 && postTimer2.loaded && postTimer2.limitMs > 0 && !postTimer2.paused);
  if (!postRunning) {
    c.rop2.chapterClockSampleAt = 0;
    return;
  }
  if (anchors?.chapterAt > 0) {
    if (pumpWallAnchored) {
      session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(anchors.chapterAt - frameHeadAt)));
    }
    c.rop2.chapterClockSampleAt = anchors.chapterAt;
    return;
  }
  if (flags.prevChapterRunning && (session?._timerArmGen ?? 0) === flags.prevTimerArmGen) {
    const chapRem = (session?._chapterMidFrameOffsetMs > 0 ? session._chapterMidFrameOffsetMs : 0)
      + (session?._roomTimerRenderPrechargedMs > 0 ? session._roomTimerRenderPrechargedMs : 0);
    c.rop2.chapterClockSampleAt = frameHeadAt + chapRem;
    return;
  }
  if (pumpWallAnchored) {
    session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(wallAt - frameHeadAt)));
  }
  c.rop2.chapterClockSampleAt = wallAt;
}

/**
 * The GameFrame idle branch's MainFrame tick + wall-clock accounting.
 * @param {any} c
 * @param {{ frameHeadAt: number, sliceMs: number, pumpWallAnchored: boolean }} clocks
 * @returns {void}
 */
export function runRop2IdleClockTick(c, clocks) {
  const rop2 = c.rop2;
  const session = rop2.session;
  const wallAt = readRop2WallMs(c);
  const flags = readRop2SliceClockFlags(session);
  const selectRenderMs = clocks.pumpWallAnchored && flags.prevSelectTimedRunning
    ? Math.max(0, Math.floor(wallAt - clocks.frameHeadAt)) : 0;
  if (c.rop2.gameplayResumeAt > 0) bankRop2ShowResumeGaps(c, flags, clocks.frameHeadAt, clocks.sliceMs);
  else syncRop2ChapterRollbackPrecharge(c, flags, clocks);
  session?.setWallClockNow?.(() => readRop2WallMs(c));
  try {
    session._frameHeadAt = clocks.pumpWallAnchored ? clocks.frameHeadAt : 0;
    c.rop2VmFn('tick').call(session, clocks.sliceMs, () => readRop2WallMs(c) - wallAt, { deferPoll: true, selectRenderMs });
  } finally {
    session?.setWallClockNow?.(null);
  }
  // S01-06: the mount must not charge this span again.
  c.state.frame.sessionTickedThisSlice = true;
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  publishRop2PostTickClockAnchors(c, flags, { ...clocks, wallAt, selectRenderMs });
}
