// @ts-check
/**
 * Pack-2 host frame loop.
 *
 * The one rAF pump (`rop2Pump`), the admitted native timerCB
 * (`rop2FrameOwnerOnce` -> `rop2GameSlice`), the scheduled paint owners
 * (`rop2PaintFrame` / `paintRop2Overlays` / the chapter timer HUD) and the
 * hide/show lifecycle pair. Extracted from `src/packs/rop2/index.js` lines
 * 3431-5664; every ARM `@ 0x...` provenance comment, `canvas.dataset.rop2*`
 * key and `roomofprey2.*` storage touchpoint is preserved. All shared mutable
 * state lives on `c.state.<group>.<field>` (see `./state.js`) and every
 * cross-lane method is called dynamically through `c.<fn>(...)`.
 */

import { shouldSkipVisibleBlurForFocusLoss } from '../../../runtime/shell.js';
import {
  getRoP2DefaultFrameSliceMs,
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate,
  installRoP2NetFrameRate,
  setRoP2FrameSliceMs,
  setRoP2NetworkCadence,
} from '../domain/cadence.js';
import { applyPointer, miniKeyProcClearsLatch, POPUP as ROP2_MG_POPUP } from '../application/minigames/index.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../presentation/render/menu.js';
import {
  isRoP2IdleRoomOwner,
  paintRoP2TimerHud,
  planTimerHud,
  roP2TimerReadout,
} from '../presentation/render/room.js';
import { paintRoP2WorldSavePopup } from '../presentation/render/world-save.js';
import {
  rop2GameFrameKeyReleased,
  rop2MiniGameProcessFrame,
  rop2TakeTouchPoint,
} from '../presentation/ui/key-latch.js';
import { ROP2_NOKEY } from '../presentation/ui/keys.js';
import { netManageFrame } from '../presentation/ui/net-manage.js';
import {
  ROP2_SCENE_RETRY_NOTICE,
  clearRop2ScenePaintRetry,
  hostKeyDeliveryAllowed,
  isRop2RendererImageError,
  readRop2ScenePaintRetryGate,
  readRop2WallMs,
  recordRop2ScenePaintFailure,
  syncRop2ScenePaintRetry,
} from './state.js';

const ROP2_MG_POPUP_PLAY = ROP2_MG_POPUP.PLAY;
const ROP2_FRAME_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });

/**
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
function framePatchFlag(c, id, site, detail = null) {
  const pol = c.patchPolicy ?? null;
  if (!pol) return false;
  return applyRoP2Patch(pol, id, site, detail);
}

/**
 * Signed wall delta through the ROP2-B24 clamp.
 * @param {any} c
 * @param {number} rawMs
 * @param {string} site
 * @returns {number}
 */
function clampFrameWallDelta(c, rawMs, site) {
  const num = Number.isFinite(rawMs) ? Math.trunc(rawMs) : 0;
  return num < 0 && framePatchFlag(c, 'ROP2-B24', site, { rawDeltaMs: num }) ? 0 : num;
}

/**
 * v6 lambda188 @ 0x3cea8: readiness/pause is checked at guest delivery.
 * @param {any} c
 * @returns {boolean}
 */
function rop2InputLive(c) {
  return hostKeyDeliveryAllowed(c.state.frame.appHidden, c.gate.isCurrent(c.token))
    && !c.state.frame.resumeInputHeld;
}

/**
 * S23-R4-02: delivering the bridge tail completes the resumed frame task, so
 * queued keys awaiting the post-frame owner drain here.
 * @param {any} c
 * @returns {void}
 */
function rop2ResumeInputFrameDone(c) {
  c.state.frame.resumeInputHeld = false;
  c.state.frame.resumeFrameActive = false;
  c.rop2FlushDeferredInputs?.();
}

/** @param {any} c @returns {boolean} */
function rop2MenuOwnsRepaint(c) {
  return Boolean(c?.rop2?.menuLoading)
    || (c?.state?.menu?.active?.isOpen?.() === true && c?.rop2?.paintingEnteredEventBeforeMenu !== true);
}

/** @param {any} c @returns {any} */
function rop2SnapshotOrNull(c) {
  try { return c?.rop2?.session?.snapshot?.() ?? null; } catch { return null; }
}

/**
 * The one catch/suppression boundary for every serialized repaint: image
 * failures record backoff + notice; other errors propagate unchanged.
 * @param {any} c @param {any} opts @returns {Promise<any>}
 */
async function runRop2QueuedRepaint(c, opts) {
  const gate = readRop2ScenePaintRetryGate(c);
  if (!rop2MenuOwnsRepaint(c) && gate.wait) {
    paintRop2SceneRetryPopup(c);
    return rop2SnapshotOrNull(c);
  }
  try {
    const result = await c.rop2RepaintNow(opts);
    if (gate.retry && !rop2MenuOwnsRepaint(c) && syncRop2ScenePaintRetry(c) !== null
      && c.rop2?.isScenePaintPending?.() !== true) clearRop2ScenePaintRetry(c);
    return result;
  } catch (error) {
    if (!isRop2RendererImageError(error)) throw error;
    const snap = rop2SnapshotOrNull(c);
    recordRop2ScenePaintFailure(c, snap, error);
    paintRop2SceneRetryPopup(c, { snap });
    return snap;
  }
}

/** @param {any} c @param {any} opts @returns {Promise<any>} */
function queueRop2Repaint(c, opts) {
  const run = () => runRop2QueuedRepaint(c, opts);
  const next = c.state.frame.repaintChain.then(run, run);
  c.state.frame.repaintChain = next.catch(() => null);
  return next;
}

/**
 * [p2-F5] ALL repaints (tap paths included) ride ONE chain, so a repaint that
 * snapshotted an older wait can never finish after a newer one and stamp the
 * dialogue mirror back to a transient value.
 * @param {any} c
 * @returns {Promise<any>}
 */
function rop2RepaintAfterTap(c) {
  const rop2 = c.rop2;
  if (((rop2?.session?.pendingMinigame ?? null) != null && rop2?.session?.skipping === true)
    || rop2?.runLandingInFlight === true) {
    const hold = () => rop2.session.snapshot();
    return c.state.frame.repaintChain.then(hold, hold);
  }
  return queueRop2Repaint(c, undefined);
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
function rop2RepaintScheduled(c) {
  const rop2 = c.rop2;
  if (((rop2?.session?.pendingMinigame ?? null) != null && rop2?.session?.skipping === true)
    || rop2?.runLandingInFlight === true) {
    const hold = () => rop2.session.snapshot();
    return c.state.frame.repaintChain.then(hold, hold);
  }
  return queueRop2Repaint(c, { scheduled: true });
}

/**
 * Network_Connect @ 0x6a000 / Network_SMS_Con_Agree @ 0x6a1b8 ->
 * MyTimer_setFrameRateNet @ 0x68b58 (200 ms); Network_Close/Error @ 0x693dc /
 * Network_SMS_procRecvPacketSmsServer @ 0x69d38 -> MyTimer_setFrameRateMenu
 * at 0x68b4c (50 ms).
 * @param {boolean} on
 * @returns {void}
 */
function rop2ApplyNetworkCadence(on) {
  setRoP2NetworkCadence(on);
  if (on === true) installRoP2NetFrameRate();
  else installRoP2MenuFrameRate();
}

/**
 * Read the pre-slice clock-run flags the idle branch compares after tick().
 * @param {any} session
 * @returns {any}
 */
function readRop2SliceClockFlags(session) {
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
function bankRop2ShowResumeGaps(c, flags, frameHeadAt, sliceMs) {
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
function syncRop2ChapterRollbackPrecharge(c, flags, clocks) {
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
function publishRop2PostTickClockAnchors(c, flags, clocks) {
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
function publishRop2PlaytimeAnchor(c, flags, clocks, anchors) {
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
function publishRop2SelectAnchor(c, flags, clocks, anchors) {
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
function isRop2SelectClockRunning(session) {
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
function publishRop2ChapterAnchor(c, flags, clocks, anchors) {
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
function runRop2IdleClockTick(c, clocks) {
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

/**
 * Native EventMgr_Render tail classification (gameover/credits mounts and
 * the return-to-idle flags) for the idle slice snapshot.
 * @param {any} c
 * @param {any} animSnap
 * @param {{ minigameExitLoaderAtHead: boolean, eventMgrBusyAtHead: boolean, eventMgrOwnedAtHead: boolean }} head
 * @returns {boolean} eventMgrRenderPending
 */
function applyRop2IdleRenderVerdicts(c, animSnap, head) {
  const rop2 = c.rop2;
  if (!animSnap) return false;
  if (head.minigameExitLoaderAtHead && !animSnap.error) {
    // S21-06: LoadFrame_Process arm 4 @ 0x5b7dc -> GameFrame_changeLoadRes
    // @ 0x44c2c loaded _mapToLoad and re-initialized camera/cursor.
    rop2.syncSceneFromVm?.();
    rop2.resetWorldNav?.();
  }
  if (!animSnap.op21HandoffFrame) {
    if (animSnap.wait === 'gameover') {
      c.ensureRop2GameOverMount?.();
    } else if (animSnap.wait === 'credits') {
      c.ensureRop2CreditsMount?.();
    }
  }
  const eventMgrRenderPending = animSnap.wait !== null
    || animSnap.selectRetiredThisFrame === true
    || (animSnap.queue?.length ?? 0) > 0;
  const returnedToIdle = animSnap.wait === null && !eventMgrRenderPending;
  if ((head.minigameExitLoaderAtHead && returnedToIdle) || (head.eventMgrBusyAtHead && returnedToIdle)) {
    c.state.world.firstDrawPending = true;
    installRoP2DefaultFrameRate();
    try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
    rop2.noteGameFrameSetElement?.();
    if (head.eventMgrBusyAtHead) {
      // EventMgr_Render @ 0x3fb64 returns at 0x3fc98 on this frame.
      c.state.world.eventReturnFrame = true;
    }
  }
  const eventRetiredToIdle = head.eventMgrOwnedAtHead && returnedToIdle;
  rop2.eventRetiredToIdleThisSlice = eventRetiredToIdle;
  if (eventRetiredToIdle) rop2.idleFirstRenderPending = true;
  return eventMgrRenderPending;
}

/**
 * One GameFrame_Process pass over the idle snapshot: touch head, KeyProc,
 * latched OK replay, first-draw rescan and the room-cell advance.
 * @param {any} c
 * @param {any} animSnap
 * @param {boolean} eventFrameDrained
 * @returns {{ advanced: boolean, situMoved: boolean }}
 */
function runRop2IdleProcessFrame(c, animSnap, eventFrameDrained) {
  const rop2 = c.rop2;
  if (!eventFrameDrained && typeof c.rop2WorldTouchFrameHead === 'function') c.rop2WorldTouchFrameHead();
  if (!eventFrameDrained) c.rop2GameFrameKeyProcFrame(animSnap);
  if (!eventFrameDrained) c.rop2ReplayLatchedWorldOk(animSnap);
  rescanRop2IdleFirstDraw(c, animSnap, eventFrameDrained);
  const advanced = rop2.menuLoading ? false : rop2.advanceRoomTick();
  if (!eventFrameDrained && (rop2.takeRoomCursorOkDone?.() === true || c.state.world.okDue)) {
    c.rop2RunWorldOkDone();
  }
  c.canvas.dataset.rop2WorldOkBusy = rop2.roomCursorOkBusy?.() === true ? '1' : '0';
  const situMoved = rop2.tickGameFrameSitu?.() === true;
  return { advanced, situMoved };
}

/**
 * GameFrame_Process first-draw rescan: every element-reinstall handoff re-runs
 * Cursor_checkObject at the STATIONARY cursor after touch and KeyProc
 * (@ 0x45908-@ 0x4592c).
 * @param {any} c
 * @param {any} animSnap
 * @param {boolean} eventFrameDrained
 * @returns {void}
 */
function rescanRop2IdleFirstDraw(c, animSnap, eventFrameDrained) {
  const nav = c.state.world.nav;
  const idleRoom = animSnap.wait === null && animSnap.selectRetiredThisFrame !== true
    && (animSnap.queue?.length ?? 0) === 0;
  if (!c.state.world.firstDrawPending || !idleRoom || !nav) return;
  if ((c.rop2.session.funcQueue?.length ?? 0) !== 0 || eventFrameDrained) return;
  // ORIGINAL-BUG P2-S05-R3-03: GameFrame_Process @ 0x458b4 runs KeyProc
  // @ 0x458e4 before first-draw Cursor_checkObject @ 0x45910.
  c.state.world.firstDrawPending = false;
  const rescanned = c.rop2.cursorHandoffRescan?.(nav.cursor, c.rop2WorldData());
  if (!rescanned) return;
  nav.cursor = rescanned.cursor;
  nav.hover = rescanned.hover;
  c.rop2PublishRoomCursor(nav, 'refresh', {
    refreshed: { edgeDir: rescanned.edgeDir, hover: rescanned.hover, objectOnly: true },
  });
}

/**
 * @param {any} c
 * @param {any} s
 * @returns {boolean}
 */
function isRop2IdleRoomForPickup(c, s) {
  if (!s || s.error || s.wait !== null) return false;
  if ((s.funcQueue?.length ?? 0) > 0 || (s.queue?.length ?? 0) > 0) return false;
  if (c.state.menu.active.isOpen() || c.rop2.menuLoading || c.state.qm.active?.open || c.state.mini.active) return false;
  return c.state.save.worldSaveStep === 0 && c.state.save.collSaveStep === 0;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function deliverRop2IdlePickups(c) {
  const s = c.rop2.session;
  if (!isRop2IdleRoomForPickup(c, s)) return false;
  const gState = s.game;
  if (!gState || (gState.pendingBagPickups?.length ?? 0) === 0 || (gState.itemSlots?.length ?? 0) >= 12) return false;
  if (s.deliverPendingPickup?.() !== true) return false;
  if (s.wait !== null) c.rop2PublishWaitState(s.snapshot());
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function finishRop2IdleSliceRepaint(c, ctx) {
  const { isAdvanced, isSituMoved, isTimerPolled, isDelivered, snapObj, idleQueued, menuClosed, firstIdle, enteredBefore } = ctx;
  const rop2 = c.rop2;
  if (enteredBefore && snapObj.wait !== 'screenFx' && snapObj.wait !== 'title') {
    rop2.paintingEnteredEventBeforeMenu = true;
  }
  if (snapObj.wait === 'screenFx' || snapObj.wait === 'title' || idleQueued) return;
  const prevYield = c.state.frame.prevWait === '__op21_handoff__';
  const needActionRepaint = (isAdvanced || isSituMoved || isTimerPolled || isDelivered) && !prevYield;
  const needIdleRepaint = !needActionRepaint && (menuClosed || firstIdle || enteredBefore);
  if (!needActionRepaint && !needIdleRepaint) return;
  if (needActionRepaint && (snapObj.selectRetiredThisFrame === true
    || (snapObj.dialogue?.fromSelect === true && snapObj.dialogue?.closed !== true))) {
    rop2.selectSliceRepainted = true;
  }
  if (!c.state.world.renderOwnedEventPending) rop2.sliceRepainted = true;
  void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
}

/**
 * The idle GameFrame render verdict + optional repaint.
 * @param {any} c
 * @param {any} animSnap
 * @param {{ minigameExitLoaderAtHead: boolean, eventMgrBusyAtHead: boolean, eventMgrOwnedAtHead: boolean }} head
 * @param {boolean} enteredBefore
 * @returns {void}
 */
function runRop2IdleRenderVerdict(c, animSnap, head, enteredBefore) {
  const rop2 = c.rop2;
  const eventRetiredToIdleNow = rop2.eventRetiredToIdleThisSlice === true;
  if (c.state.world.eventReturnFrame) rop2.noteEventReturnFrame?.();
  if (resolveRop2IdleRenderGate(rop2, animSnap, head, eventRetiredToIdleNow)) return;
  let idleSliceRepaintQueued = false;
  const idleRoom = animSnap.wait === null && animSnap.selectRetiredThisFrame !== true && (animSnap.queue?.length ?? 0) === 0;
  if (idleRoom && c.rop2WorldNavStale()) {
    // Cursor_initValue runs on every map load (GameFrame_changeLoadRes @ 0x44c2c).
    c.rop2ResetWorldNav();
    if (c.state.world.nav) {
      idleSliceRepaintQueued = true;
      void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
    }
  }
  if (idleRoom && c.state.world.nav) {
    const at = c.state.world.nav.cursor;
    const cam = c.state.world.nav.camera;
    if (c.state.world.navPublished !== `${c.state.world.nav.mapId}:${at.x}:${at.y}:${cam.x}:${cam.y}`) {
      c.rop2PublishNavCursor(c.state.world.nav);
    }
  }
  const eventFrameDrained = eventRetiredToIdleNow;
  c.rop2RunPreKeyFirstDrawRescan(animSnap, eventFrameDrained);
  const frameProcess = runRop2IdleProcessFrame(c, animSnap, eventFrameDrained);
  if (rop2.okDispatchRepainted === true) idleSliceRepaintQueued = true;
  const deliveredPickup = deliverRop2IdlePickups(c);
  const postIdleSnap = c.rop2.session.snapshot();
  const timerPolled = c.rop2PollRoomTimerAfterInput(postIdleSnap);
  const menuClosedRepaint = c.state.menu.closedRepaintPending && !c.state.menu.active.isOpen();
  if (menuClosedRepaint) c.state.menu.closedRepaintPending = false;
  const firstIdleRenderDue = readRop2FirstIdleRenderDue(c, postIdleSnap);
  finishRop2IdleSliceRepaint(c, {
    isAdvanced: frameProcess.advanced,
    isSituMoved: frameProcess.situMoved,
    isTimerPolled: timerPolled,
    isDelivered: deliveredPickup,
    snapObj: animSnap,
    idleQueued: idleSliceRepaintQueued,
    menuClosed: menuClosedRepaint,
    firstIdle: firstIdleRenderDue,
    enteredBefore,
  });
}

/**
 * The render verdicts that skip the idle process pass entirely.
 * @param {any} rop2
 * @param {any} animSnap
 * @param {any} head
 * @param {boolean} eventRetiredToIdleNow
 * @returns {boolean} true when the caller must return
 */
function resolveRop2IdleRenderGate(rop2, animSnap, head, eventRetiredToIdleNow) {
  if (animSnap.op21HandoffFrame === true) {
    // S01-V01: EventMgr_tickEvent @ 0x3fa64 returns 0 on the op21 handoff frame.
    rop2.advanceRoomTick();
    return true;
  }
  const skipPending = (animSnap.pendingMinigame ?? rop2.session?.pendingMinigame) != null
    && (animSnap.skipping === true || rop2.session?.skipping === true);
  if (skipPending) return true;
  return Boolean(animSnap.error || head.minigameExitLoaderAtHead || eventRetiredToIdleNow || animSnap.wait === 'minigame');
}

/**
 * @param {any} c
 * @param {any} postIdleSnap
 * @returns {boolean}
 */
function readRop2FirstIdleRenderDue(c, postIdleSnap) {
  if (c.rop2.idleFirstRenderPending !== true) return false;
  c.rop2.idleFirstRenderPending = false;
  const menuHolding = c.state.menu.active.isOpen() || Boolean(c.rop2.menuLoading);
  if (menuHolding || !postIdleSnap) return false;
  const idle = !postIdleSnap.error && postIdleSnap.wait === null && (postIdleSnap.queue?.length ?? 0) === 0;
  return idle;
}

/**
 * S07-04 / S07-V02: the lw3 loader frame runs MainFrame_Process once and then
 * starts the run in the same callback.
 * @param {any} c
 * @returns {boolean}
 */
function runRop2PendingLoadWhat3(c) {
  const rop2Host = c.state.session.host;
  const lw3 = rop2Host.pendingLoadWhat3;
  rop2Host.pendingLoadWhat3 = null;
  try {
    if (typeof c.rop2.session?.preStepMainFrameForEventSlice === 'function') {
      c.rop2.session.preStepMainFrameForEventSlice();
    } else {
      c.rop2VmFn('stepMainFrame').call(c.rop2.session);
    }
  } catch { /* expected: observation-only counter */ }
  void c.startRop2Run(lw3.mode);
  c.drainRop2Audio();
  try {
    const postSnap = c.rop2.session.snapshot();
    if (postSnap.wait !== null || (postSnap.queue?.length ?? 0) > 0) {
      c.state.session.host.audio.handle({ type: 'bgmCheck' });
    }
  } catch { /* expected: reducer */ }
  if (!c.rop2GameSlice._deferTimerBgmCheck) {
    try { c.state.session.host.audio.handle({ type: 'bgmCheck' }); } catch { /* expected: reducer */ }
  }
  c.rop2ConsumeMenuHandoff();
  try { c.rop2.session?.clearPreSteppedMainFrame?.(); } catch { /* expected: observation-only counter */ }
  return true;
}

/**
 * Approved ROP2-B05: in patched mode, run the SetFirstDraw Cursor_checkObject
 * rescan BEFORE touch & KeyProc.
 * @param {any} c
 * @param {any} animSnap
 * @param {boolean} eventFrameDrained
 * @returns {void}
 */
function runRop2PreKeyFirstDrawRescan(c, animSnap, eventFrameDrained) {
  const nav = c.state.world.nav;
  if (!c.state.world.firstDrawPending || animSnap.wait !== null || animSnap.selectRetiredThisFrame === true) return;
  if ((animSnap.queue?.length ?? 0) !== 0 || !nav
    || (c.rop2.session.funcQueue?.length ?? 0) !== 0 || eventFrameDrained) return;
  if (!c.patchPolicy?.isEnabled('ROP2-B05')) return;
  c.state.world.firstDrawPending = false;
  const rescanned = c.rop2.cursorHandoffRescan?.(nav.cursor, c.rop2WorldData());
  if (!rescanned) return;
  nav.cursor = rescanned.cursor;
  nav.hover = rescanned.hover;
  c.rop2PublishRoomCursor(nav, 'refresh', {
    refreshed: { edgeDir: rescanned.edgeDir, hover: rescanned.hover, objectOnly: true },
  });
  c.patchPolicy.patchFired({ id: 'ROP2-B05', site: 'GameFrame_Process:first-draw-before-keyproc', detail: { mapId: nav.mapId } });
}

/**
 * NetMenu state 24 (SMS upload) & state 8 timeout frames advance on the
 * scheduled Render only.
 * @param {any} c
 * @param {number} renderDt
 * @returns {void}
 */
function tickRop2OptOverlayNetManage(c, renderDt) {
  const overlay = c.state.menu.optOverlay;
  const netState = overlay?.netmanage?.netState;
  if (netState !== 24 && netState !== 8) return;
  try {
    const r = netManageFrame(overlay.netmanage, Math.trunc(renderDt), readRop2WallMs(c), /** @type {any} */ ({
      policy: c.patchPolicy ?? ROP2_FRAME_FALLBACK_POLICY,
    }));
    overlay.netmanage = r.state;
    if (netState === 24 && r.state.netState !== 24) c.rop2ApplyNetworkCadence(false);
  } catch { /* expected: malformed state leaves it standing */ }
}

/**
 * The menu-owned GameMenu_drawBack sweep + one coalesced per-frame repaint.
 * @param {any} c
 * @param {boolean} enteredBefore
 * @param {number} globalFrame
 * @returns {void}
 */
function runRop2MenuSweepSlice(c, enteredBefore, globalFrame) {
  const menu = c.state.menu.active;
  if (!menu.isOpen() || c.rop2.menuLoading || enteredBefore) return;
  rop2DrawBackStep(ROP2_DRAW_BACK, undefined, /** @type {any} */ (globalFrame));
  c.rop2MenuScheduledStep();
  if (c.state.frame.menuAnimPending) return;
  c.state.frame.menuAnimPending = true;
  const menuTail = c.rop2RepaintScheduled()
    .then(() => c.rop2MenuRenderTailTouch())
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); })
    .finally(() => { c.state.frame.menuAnimPending = false; });
  c.state.frame.menuTailPending = menuTail;
}

/**
 * S18-02 / S07-02: the surface tickers every admitted timerCB runs after the
 * owner Process (title, NetMenu, select, acquisition, terminals, hub, audio).
 * @param {any} c
 * @param {any} snap
 * @param {{ eventMgrRenderPending: boolean, miniGameRenderPending: boolean, sliceMs: number, globalFrame: number }} frame
 * @returns {void}
 */
function tickRop2FrameSurfaces(c, snap, frame) {
  const renderDt = getRoP2FrameSliceMs();
  const audio = c.state.session.host.audio;
  if (!c.state.session.host.pendingLoadWhat3 && !c.state.session.host.pendingLoadWhat5) {
    c.state.session.host.title.tick(renderDt, frame.globalFrame, { deferBridgeTail: true });
  }
  tickRop2OptOverlayNetManage(c, renderDt);
  c.state.session.host.select.tick(renderDt);
  c.state.session.host.acquisition.tick(renderDt);
  c.state.session.host.gameover.stepFrame(frame.sliceMs, (c.rop2.session?.gameFrameCount | 0) & 1);
  c.state.session.host.credits.stepFrame(frame.sliceMs);
  c.state.session.collectionHub.tick(renderDt, frame.globalFrame);
  c.drainRop2Audio();
  if (frame.eventMgrRenderPending || frame.miniGameRenderPending) {
    try { audio.handle({ type: 'bgmCheck' }); } catch { /* expected: reducer */ }
  }
  if (c.state.menu.active.isOpen()) {
    try {
      const owner = c.state.menu.active.snapshot();
      // ItemMenu_Render @ 0x586d8 owns the watchdog while the item leaf is up.
      if (!owner.overview && (owner.installed ?? owner.tab) === 0) audio.handle({ type: 'bgmCheck' });
    } catch { /* expected: menu state unreadable */ }
  }
  if (!c.rop2GameSlice._deferTimerBgmCheck) {
    try { audio.handle({ type: 'bgmCheck' }); } catch { /* expected: reducer */ }
  }
}

/**
 * The GameFrame post-owner tail: save machines, meter journal, menu handoff.
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function finishRop2GameSliceTail(c, snap) {
  syncRop2SurfaceTransitions(c);
  c.rop2.selectSliceRepainted = false;
  c.rop2.sliceRepainted = false;
  c.rop2.okDispatchRepainted = false;
  flushRop2ClosedMenuRepaint(c, snap);
  c.rop2FinishWorldDispatchJournal();
  const worldSaveTimerPolled = c.rop2WorldSaveAdvance();
  c.rop2CollectionSaveAdvance();
  if (c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0) {
    c.rop2SaveTouchFrameHead();
  }
  if (!worldSaveTimerPolled) return;
  finishRop2WorldSavePollTail(c);
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function flushRop2ClosedMenuRepaint(c, snap) {
  if (!c.state.menu.closedRepaintPending || c.state.menu.active.isOpen()) return;
  c.state.menu.closedRepaintPending = false;
  if (!c.state.session.gameStarted || c.state.mini.active) return;
  if (snap?.wait === 'gameover' || snap?.wait === 'credits') return;
  if ((c.rop2.session?.pendingMinigame ?? null) != null && c.rop2.session?.skipping === true) return;
  void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
}

/**
 * @param {any} c
 * @returns {void}
 */
function finishRop2WorldSavePollTail(c) {
  const postSavePollSnap = c.rop2.session?.snapshot?.() ?? null;
  if (postSavePollSnap && !postSavePollSnap.op21HandoffFrame && postSavePollSnap.wait === 'credits') {
    c.ensureRop2CreditsMount();
  }
  c.drainRop2Audio();
  try { c.state.session.host.audio.handle({ type: 'bgmCheck' }); } catch { /* expected: reducer */ }
  if (c.state.save.worldSavePopupFrame) {
    // S15-01-RF1: the trigger frame still paints the QuikSave popup; the
    // installed EventMgr wait is presented by the next scheduled slice.
    if (postSavePollSnap) c.rop2PublishWaitState(postSavePollSnap);
  } else {
    syncRop2SurfaceTransitions(c);
  }
  c.rop2FinishWorldDispatchJournal();
}

/**
 * S21-13 / S11-05 / S05-09: one admitted native timerCB frame.
 * @param {any} c
 * @param {number} [frameElapsedMs]
 * @returns {boolean}
 */
function runRop2GameSlice(c, frameElapsedMs = getRoP2FrameSliceMs()) {
  const rop2 = c.rop2;
  const rop2Host = c.state.session.host;
  if (rop2?.runLandingInFlight || rop2.dialogueInputBlocked?.()) return false;
  c.state.world.renderOwnedEventPending = false;
  c.rop2FlushDeferredInputs?.();
  rop2.enteredEventRenderBeforeMenu = false;
  if (rop2.menuLoading) { c.rop2AccrueInheritedMenuPlaytime?.(frameElapsedMs); return false; }
  rop2.touchHeadElapsedMs = frameElapsedMs || getRoP2FrameSliceMs();
  c.rop2EventTouchFrameHead();
  rop2.touchHeadElapsedMs = 0;
  const head = beginRop2GameSliceFrame(c, frameElapsedMs);
  if (head.done) return head.result;
  const { snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead } = head;
  const enteredBefore = rop2.enteredEventRenderBeforeMenu === true;
  if (rop2Host.pendingLoadWhat5) { return returnRop2MenuAtLoadWhat5(c); }
  if (rop2Host.pendingLoadWhat3) return runRop2PendingLoadWhat3(c);
  if (c.state.session.collectionHub?.status?.()?.artPending === true) return false;
  resetRop2SliceFlags(c);
  stepRop2SliceMainFrame(c, snap);
  if (preGameHeadDue(c)) c.rop2PreGameTouchFrameHead({ loaderHead: true });
  const branch = dispatchRop2SliceOwner(c, {
    snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead, enteredBefore,
    eventMgrBusyAtHead: head.eventMgrBusyAtHead, eventMgrOwnedAtHead: head.eventMgrOwnedAtHead,
  });
  if (branch.done) return branch.result;
  const globalFrame = stepRop2SliceSurfaces(c, { snap, sliceMs, enteredBefore });
  runRop2MenuSweepSlice(c, enteredBefore, globalFrame);
  finishRop2GameSliceTail(c, snap);
  c.rop2ConsumeMenuHandoff();
  try { rop2.session?.clearPreSteppedMainFrame?.(); } catch { /* expected: observation-only counter */ }
  return true;
}

/**
 * S08-V02: LoadFrame_Finalize @ 0x5b628 calls MenuFrame_OnMsgOpen(1) @ 0x63bb0
 * to mount the main menu as the new input/render owner.
 * @param {any} c
 * @returns {boolean}
 */
function returnRop2MenuAtLoadWhat5(c) {
  const rop2Host = c.state.session.host;
  rop2Host.pendingLoadWhat5 = false;
  try { c.rop2VmFn('stepMainFrame').call(c.rop2.session); } catch { /* expected: observation-only counter */ }
  c.canvas.dataset.rop2State = 'title';
  rop2Host.title.mount();
  for (let guard = 0; guard < 2; guard += 1) {
    const phase = rop2Host.title.status().phase;
    if (phase !== 'confirm' && phase !== 'start') break;
    rop2Host.title.dismiss();
  }
  c.rop2Status?.('검은방 2 — 게임을 중단하고 메인메뉴로 돌아갑니다.');
  return true;
}

/**
 * Read the slice head snapshot and the frame's owner flags.
 * @param {any} c
 * @param {number} frameElapsedMs
 * @returns {any}
 */
function beginRop2GameSliceFrame(c, frameElapsedMs) {
  const rop2 = c.rop2;
  const pumpWallAnchored = rop2.frameSampleAt > 0;
  const frameHeadAt = pumpWallAnchored ? rop2.frameSampleAt : readRop2WallMs(c);
  if (rop2?.session) rop2.session._frameHeadAt = frameHeadAt;
  let snap = null;
  try { snap = rop2.session.snapshot(); } catch { return { done: true, result: false }; }
  const sliceMs = Number.isFinite(frameElapsedMs) && frameElapsedMs > 0
    ? frameElapsedMs : getRoP2FrameSliceMs();
  rop2.lastSliceMs = sliceMs;
  const minigameExitLoaderAtHead = snap.wait === 'loader'
    && (snap.pendingLoader?.reason ?? rop2.session?.pendingLoader?.reason) === 'minigame-exit';
  const eventMgrBusyAtHead = !minigameExitLoaderAtHead
    && (snap.wait !== null || snap.selectRetiredThisFrame === true || (snap.queue?.length ?? 0) > 0);
  const eventMgrOwnedAtHead = snap.wait !== 'loader'
    && (snap.wait !== null || snap.selectRetiredThisFrame === true || (snap.queue?.length ?? 0) > 0);
  return {
    done: false, snap, sliceMs, frameHeadAt, pumpWallAnchored,
    minigameExitLoaderAtHead, eventMgrBusyAtHead, eventMgrOwnedAtHead,
  };
}

/**
 * Per-slice observer resets (rop2 runtime scratch fields, not shared host state).
 * @param {any} c
 * @returns {void}
 */
function resetRop2SliceFlags(c) {
  const rop2 = c.rop2;
  c.state.frame.sessionTickedThisSlice = false;
  c.state.world.eventReturnFrame = false;
  rop2.eventRetiredToIdleThisSlice = false;
  rop2.selectSliceRepainted = false;
  rop2.sliceRepainted = false;
  rop2.okDispatchRepainted = false;
  rop2.heldTimerRemainMs = null;
  rop2.clearPreRenderDispatch?.();
  rop2.paintingEnteredEventBeforeMenu = false;
  const mini = c.state.mini.active;
  if (mini?.pendingAbort) c.abortRop2Minigame(mini.pendingAbort, { immediate: true });
}

/**
 * MainFrame_Process count for the owners that replace the GameFrame, and the
 * pre-game loader touch head.
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function stepRop2SliceMainFrame(c, snap) {
  const menuOpen = c.state.menu.active.isOpen();
  const qmOpen = Boolean(c.state.qm.active?.open);
  const mini = c.state.mini.active;
  if (!c.state.session.gameStarted || menuOpen || qmOpen || c.state.save.worldSaveStep !== 0
    || (mini && !mini.loaderCounted)
    || snap.wait === 'gameover' || snap.wait === 'credits') {
    if (!c.rop2.session?._mainFramePreStepped) {
      try { c.rop2VmFn('stepMainFrame').call(c.rop2.session); } catch { /* expected: observation-only counter */ }
    }
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function preGameHeadDue(c) {
  return !c.state.session.gameStarted && !c.state.menu.optOverlay
    && !c.state.session.collectionHub?.status?.()?.mounted
    && !c.state.session.host?.title?.status?.()?.mounted
    && typeof c.rop2PreGameTouchFrameHead === 'function';
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {any}
 */
function dispatchRop2SliceOwner(c, ctx) {
  const rop2 = c.rop2;
  const { snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead, enteredBefore } = ctx;
  const gameStarted = c.state.session.gameStarted;
  const menu = c.state.menu.active;
  if (!gameStarted || (menu.isOpen() && !enteredBefore)) {
    if (gameStarted) rop2.tickGameFrameSitu?.({ gameFrame: false });
    if (menu.isOpen()) runRop2MenuOwnerSlice(c, snap, sliceMs);
    return { done: false };
  }
  if (c.state.qm.active?.open) { runRop2QuickMenuSlice(c, frameHeadAt); return { done: false }; }
  if (c.state.save.worldSaveStep !== 0) { runRop2WorldSaveSlice(c); return { done: false }; }
  const mini = c.state.mini.active;
  if (mini) {
    if (mini.artPending) return { done: true, result: false };
    runRop2MiniSlice(c, mini, sliceMs, frameHeadAt, pumpWallAnchored);
    return { done: false };
  }
  if (snap.wait === 'minigame') {
    runRop2MinigameHandoffSlice(c, sliceMs);
    return { done: false };
  }
  if (dispatchRop2TerminalOwner(c, snap, frameHeadAt)) return { done: false };
  if (snap.error) {
    c.canvas.dataset.rop2State = 'blocked';
    return { done: false };
  }
  if (c.state.frame.routeBusy) return { done: false };
  const retryGate = readRop2ScenePaintRetryGate(c, snap);
  // minigameExitLoaderAtHead bypasses room paint gate: S21-06 LoadFrame_Render skips painting while minigame-exit awaits LoadFrame_Process arm 4 in runRop2IdleOwnerSlice.
  if ((rop2.isScenePaintPending?.() === true || retryGate.retry) && !minigameExitLoaderAtHead && !isRop2SkipHolding(snap, rop2)) {
    // P2HL-1: no VM frame until the freshly loaded room has a completed paint.
    if (!retryGate.wait && !c.state.frame.scenePaintInFlight) {
      c.state.frame.scenePaintInFlight = true;
      void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => {
        c.canvas.dataset.rop2HostError = String(error?.message ?? error);
      }).finally(() => { c.state.frame.scenePaintInFlight = false; });
    }
    return { done: false };
  }
  runRop2IdleOwnerSlice(c, {
    snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead, enteredBefore,
    eventMgrBusyAtHead: ctx.eventMgrBusyAtHead, eventMgrOwnedAtHead: ctx.eventMgrOwnedAtHead,
  });
  return { done: false };
}

/**
 * @param {any} snap
 * @param {any} rop2
 * @returns {boolean}
 */
function isRop2SkipHolding(snap, rop2) {
  if ((snap.pendingMinigame ?? rop2.session?.pendingMinigame) == null) return false;
  return snap.skipping === true || rop2.session?.skipping === true;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} frameHeadAt
 * @returns {boolean} true when a terminal owner handled the slice
 */
function dispatchRop2TerminalOwner(c, snap, frameHeadAt) {
  if (snap.wait === 'gameover') {
    c.ensureRop2GameOverMount();
    stampRop2TerminalClock(c, frameHeadAt);
    return true;
  }
  if (snap.wait === 'credits') {
    c.ensureRop2CreditsMount();
    stampRop2TerminalClock(c, frameHeadAt);
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} sliceMs
 * @returns {void}
 */
function runRop2MenuOwnerSlice(c, snap, sliceMs) {
  const rop2 = c.rop2;
  // S18-10: a GameMenu opened over a live choice inherits the running
  // playtime clock (GameMenu_OnMsgOpen @ 0x49ff4 never pauses playtime).
  c.rop2AccrueInheritedMenuPlaytime(sliceMs);
  if (c.state.session.gameStarted) rop2.advanceRoomTick();
  // MenuFrame_Render consumes _tPoint every frame (isTouchState @ 0x63e44 ->
  // checkTouchPoint -> initTouchPoint @ 0x63324, even on a miss).
  if (typeof c.rop2RepaintScheduled !== 'function') rop2TakeTouchPoint(c.state.input.keyLatch);
  // S18-17: the menu Render's NetMenu state-24 poll runs before the paint.
  try { c.state.menu.active.advanceNetManage?.(readRop2WallMs(c)); } catch { /* expected: menu element best-effort */ }
}

/**
 * S22-V02: QuickMenu_Render @ 0x70bfc runs every frame with resident art.
 * @param {any} c
 * @param {number} frameHeadAt
 * @returns {void}
 */
function runRop2QuickMenuSlice(c, frameHeadAt) {
  const rop2 = c.rop2;
  if (c.rop2QuickMenuArtBlocked()) {
    void c.ensureRoP2MenuArt().then(() => {
      if (c.state.qm.active?.open) void c.rop2RepaintAfterTap().catch(() => null);
    }).catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2MenuArtError = String(error?.message ?? error); });
  }
  rop2.tickGameFrameSitu?.({ gameFrame: false });
  c.rop2QmTick();
  // SP3: QuickMenu owns no PlaytimePause caller — _lPlayTime accrues while the
  // element owns the frame; the chapter stays TimerPause(1)'d.
  try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, c.rop2.lastSliceMs); } catch { /* expected: session not ready */ }
  rop2TakeTouchPoint(c.state.input.keyLatch);
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  const qmPlayRem = c.rop2.session?._playtimeMidFrameOffsetMs > 0 ? c.rop2.session._playtimeMidFrameOffsetMs : 0;
  rop2.lastClockSampleAt = frameHeadAt + qmPlayRem;
  rop2.selectClockSampleAt = 0;
  rop2.chapterClockSampleAt = 0;
  // QuickMenu_Render @ 0x70c50 tail-calls Map_drawMap: advance the room cells.
  const advanced = rop2.advanceRoomTick();
  if (advanced) {
    void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  }
}

/**
 * World QuikSave(0): QuikSave_Render @ 0x46674 draws GameFrame_Render only.
 * @param {any} c
 * @returns {void}
 */
function runRop2WorldSaveSlice(c) {
  const rop2 = c.rop2;
  rop2.tickGameFrameSitu?.({ gameFrame: false });
  if (rop2.advanceRoomTick()) {
    void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  }
}

/**
 * S18-R3-02: MiniGame_Render samples MC_knlCurrentTime inside the renderer,
 * after Process/KeyProc; the slot clocks add this frame's real span.
 * @param {any} c
 * @param {any} mini
 * @param {number} sliceMs
 * @param {number} frameHeadAt
 * @param {boolean} pumpWallAnchored
 * @returns {void}
 */
function runRop2MiniSlice(c, mini, sliceMs, frameHeadAt, pumpWallAnchored) {
  const rop2 = c.rop2;
  beginRop2MiniSliceClocks(c, mini, sliceMs, frameHeadAt);
  stepRop2MiniFrameOwner(c, mini, sliceMs, frameHeadAt);
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  const miniPlayRem = c.rop2.session?._playtimeMidFrameOffsetMs > 0 ? c.rop2.session._playtimeMidFrameOffsetMs : 0;
  rop2.lastClockSampleAt = frameHeadAt + miniPlayRem;
  rop2.selectClockSampleAt = 0;
  stampRop2MiniChapterAnchor(c, mini, frameHeadAt, pumpWallAnchored);
  if (c.rop2.session) c.rop2.session._minigameResumedTimerThisCall = false;
}

/**
 * The per-slice ctx clock, counters and resume-gap banking.
 * @param {any} c
 * @param {any} mini
 * @param {number} sliceMs
 * @param {number} frameHeadAt
 * @returns {void}
 */
function beginRop2MiniSliceClocks(c, mini, sliceMs, frameHeadAt) {
  const rop2 = c.rop2;
  mini.clockMs += sliceMs;
  if (rop2.miniCtxWallAt != null && mini.state?.timer) {
    const rawCtxDelta = Math.floor(frameHeadAt - rop2.miniCtxWallAt);
    const ctxWallDelta = clampFrameWallDelta(c, rawCtxDelta, 'MiniGame_Render:clamp-negative-ctx-wall');
    mini.clockMs += ctxWallDelta - sliceMs;
    rop2.miniCtxWallAt = null;
  }
  mini.chapterAccruedSlice = false;
  mini.loaderCounted = false;
  mini.lastSliceMs = sliceMs;
  mini.slices = (mini.slices ?? 0) + 1;
  mini.firstRenderDone = true;
  if (!(rop2.gameplayResumeAt > 0)) return;
  const resumeFrameStart = frameHeadAt - sliceMs;
  const resumePlaytimeExtraMs = Math.max(0, Math.floor(resumeFrameStart - rop2.gameplayResumeAt));
  if (resumePlaytimeExtraMs > 0 && !rop2.playtimePaused && !c.rop2.session?.playTimePaused) {
    try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, resumePlaytimeExtraMs); } catch { /* expected: session not ready */ }
  }
  const resumeChapterExtraMs = rop2.chapterClockSampleAt > 0
    ? Math.max(0, Math.floor(resumeFrameStart - rop2.chapterClockSampleAt)) : 0;
  if (resumeChapterExtraMs > 0) {
    try { c.rop2VmFn('accrueChapterTime').call(c.rop2.session, resumeChapterExtraMs); } catch { /* expected: session not ready */ }
  }
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
}

/**
 * One native frame: Process (touch walk -> at most one key) + KeyProc + the
 * per-slot renderer clock.
 * @param {any} c
 * @param {any} mini
 * @param {number} sliceMs
 * @param {number} frameHeadAt
 * @returns {void}
 */
function stepRop2MiniFrameOwner(c, mini, sliceMs, frameHeadAt) {
  const sliceMiniPolicy = c.patchPolicy ?? ROP2_FRAME_FALLBACK_POLICY;
  const nowMs = mini.clockMs + Math.floor(readRop2WallMs(c) - frameHeadAt);
  const frame = rop2MiniGameProcessFrame(c.state.input.keyLatch, mini.state, {
    walk: /** @param {any} st @param {any} x @param {any} y */ (st, x, y) => (c.applyPointer ?? applyPointer)(st, x, y, null, { policy: sliceMiniPolicy }),
    clearsLatch: /** @param {any} st @param {any} key */ (st, key) => miniKeyProcClearsLatch(st, key, /** @type {any} */ ({ policy: sliceMiniPolicy })),
    policy: sliceMiniPolicy,
    step: /** @param {any} st @param {any} key */ (st, key) => {
      mini.state = st;
      c.rop2MiniStep({ type: 'key', key, nowMs });
      return c.state.mini.active ? c.state.mini.active.state : st;
    },
  });
  if (frame.key === null) mini.state = frame.state;
  if (frame.touched) c.canvas.dataset.rop2MiniTouch = `${frame.touched.x},${frame.touched.y}:${frame.touched.key === null ? 'walk' : `key:${frame.touched.key}`}`;
  if (frame.key !== null) c.canvas.dataset.rop2MiniKeyProc = `${frame.key}:${frame.kept ? 'kept' : 'cleared'}`;
  accrueRop2MiniFrameClocks(c, sliceMs, frameHeadAt);
}

/**
 * Process accrues clocks; only the post-family drawTimer owns resume/expiry.
 * @param {any} c
 * @param {number} sliceMs
 * @param {number} frameHeadAt
 * @returns {void}
 */
function accrueRop2MiniFrameClocks(c, sliceMs, frameHeadAt) {
  const active = c.state.mini.active;
  if (!active) return;
  if (active.state.done) { accrueRop2MiniDwellClocks(c, sliceMs); return; }
  c.rop2MiniStep({ type: 'tick', nowMs: active.clockMs + Math.floor(readRop2WallMs(c) - frameHeadAt), frames: 1 });
  const post = c.state.mini.active;
  const playing = post && post.state.popup === ROP2_MG_POPUP_PLAY && !post.state.done;
  if (playing) {
    c.state.session.sessionObj.minigameAdvanceClock(sliceMs, null, { prePollMs: 0, deferPoll: true });
    post.chapterAccruedSlice = true;
    return;
  }
  accrueRop2MiniDwellClocks(c, sliceMs);
}

/**
 * SP3: intro/result/done dwell — playtime + chapter accrue, the ctx timer
 * keeps its own clock.
 * @param {any} c
 * @param {number} sliceMs
 * @returns {void}
 */
function accrueRop2MiniDwellClocks(c, sliceMs) {
  try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, sliceMs); } catch { /* expected: session not ready */ }
  try { c.rop2VmFn('accrueChapterTime').call(c.rop2.session, sliceMs); } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {any} mini
 * @param {number} frameHeadAt
 * @param {boolean} pumpWallAnchored
 * @returns {void}
 */
function stampRop2MiniChapterAnchor(c, mini, frameHeadAt, pumpWallAnchored) {
  const postT2 = c.rop2.session?.game?.timer2;
  const anchors = c.rop2.session?.lastClockAnchors?.() ?? null;
  const resumeAt = anchors?.chapterAt > 0 ? anchors.chapterAt : 0;
  if (!(postT2 && postT2.loaded && postT2.limitMs > 0 && !postT2.paused)) {
    c.rop2.chapterClockSampleAt = 0;
  } else if (c.rop2.session?._minigameResumedTimerThisCall && resumeAt > 0) {
    if (pumpWallAnchored) {
      c.rop2.session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(resumeAt - frameHeadAt)));
    }
    c.rop2.chapterClockSampleAt = resumeAt;
  } else {
    const chapRem = c.rop2.session?._chapterMidFrameOffsetMs > 0 ? c.rop2.session._chapterMidFrameOffsetMs : 0;
    c.rop2.chapterClockSampleAt = frameHeadAt + chapRem;
  }
  void mini;
}

/**
 * P2HL-2 / S14-03: the single loadWhat-6 handoff callback mints the first
 * minigame frame (loaderCounted) and kicks the art mount.
 * @param {any} c
 * @param {number} sliceMs
 * @returns {void}
 */
function runRop2MinigameHandoffSlice(c, sliceMs) {
  const rop2 = c.rop2;
  if (rop2.miniMounting === true && c.state.frame.busy === true) return;
  const miniDeltaMs = Number.isFinite(rop2.lastSliceMs) && rop2.lastSliceMs > 0
    ? rop2.lastSliceMs
    : (Number.isFinite(sliceMs) && sliceMs > 0 ? sliceMs : getRoP2FrameSliceMs());
  if (!rop2.miniMounting) {
    try { c.rop2VmFn('stepMainFrame').call(c.rop2.session); } catch { /* expected: observation-only counter */ }
  }
  try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, miniDeltaMs); } catch { /* expected: session not ready */ }
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  rop2.lastClockSampleAt = rop2.frameSampleAt > 0 ? rop2.frameSampleAt : readRop2WallMs(c);
  rop2.selectClockSampleAt = 0;
  const miniMountPromise = c.mountRop2Minigame();
  if (!rop2.miniMountInFlight) rop2.miniMountInFlight = miniMountPromise;
}

/**
 * @param {any} c
 * @param {number} frameHeadAt
 * @returns {void}
 */
function stampRop2TerminalClock(c, frameHeadAt) {
  const rop2 = c.rop2;
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  rop2.lastClockSampleAt = frameHeadAt;
  rop2.selectClockSampleAt = 0;
  rop2.chapterClockSampleAt = frameHeadAt;
}

/**
 * The idle GameFrame owner slice (its run tick, render verdicts and repaint).
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function runRop2IdleOwnerSlice(c, ctx) {
  const { snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead, enteredBefore } = ctx;
  const rop2 = c.rop2;
  if (!minigameExitLoaderAtHead) rop2.playtimePaused = false;
  const audio = c.state.session.host.audio;
  headGuardedFrameAudio(c, audio, snap, minigameExitLoaderAtHead);
  try {
    runRop2IdleClockTick(c, { frameHeadAt, sliceMs, pumpWallAnchored });
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
  // S21-24: start the images the entered phase needs; P2HL-1 holds the next
  // frame until they resolve.
  try { rop2.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  let animSnap = null;
  try { animSnap = c.rop2.session.snapshot(); } catch { animSnap = null; }
  rop2.noteDialogueArt?.(animSnap);
  if (!animSnap) return;
  const head = {
    minigameExitLoaderAtHead,
    eventMgrBusyAtHead: ctx.eventMgrBusyAtHead,
    eventMgrOwnedAtHead: ctx.eventMgrOwnedAtHead,
  };
  const renderPending = applyRop2IdleRenderVerdicts(c, animSnap, head);
  c.state.frame.eventMgrRenderPending = renderPending;
  runRop2IdleRenderVerdict(c, animSnap, head, enteredBefore);
}

/**
 * GameFrame_Process @ 0x458f0 checks before any first-draw replay.
 * @param {any} c
 * @param {any} audio
 * @param {any} snap
 * @param {boolean} minigameExitLoaderAtHead
 * @returns {void}
 */
function headGuardedFrameAudio(c, audio, snap, minigameExitLoaderAtHead) {
  const eventMgrBusyAtHead = !minigameExitLoaderAtHead
    && (snap.wait !== null || snap.selectRetiredThisFrame === true || (snap.queue?.length ?? 0) > 0);
  if (eventMgrBusyAtHead || minigameExitLoaderAtHead) return;
  void c;
  try { audio.handle({ type: 'gameFrameProcess' }); } catch { /* expected: reducer */ }
}

/**
 * The admitted frame's surface tickers (title, select, terminals, hub, audio).
 * @param {any} c
 * @param {{ snap: any, sliceMs: number, enteredBefore: boolean }} ctx
 * @returns {number} the MainFrame frame word
 */
function stepRop2SliceSurfaces(c, ctx) {
  const snap = ctx.snap;
  const globalFrame = c.rop2.session?.gameFrameCount;
  if (c.state.menu.optOverlay && !c.state.menu.optOverlay.activationFramePending) {
    rop2DrawBackStep(
      ROP2_DRAW_BACK,
      undefined,
      typeof c.rop2.session?.stepMainFrame === 'function' ? globalFrame : undefined,
    );
  }
  const eventMgrRenderPending = c.state.frame.eventMgrRenderPending
    || snap.wait !== null
    || snap.selectRetiredThisFrame === true
    || (snap.queue?.length ?? 0) > 0;
  const miniGameRenderPending = Boolean(c.state.mini.active) || snap.wait === 'minigame';
  tickRop2FrameSurfaces(c, snap, {
    eventMgrRenderPending, miniGameRenderPending, sliceMs: ctx.sliceMs, globalFrame,
  });
  void ctx.enteredBefore;
  return globalFrame;
}

/**
 * S11-05: classify wait transitions once per admitted frame.
 * @param {any} c
 * @returns {void}
 */
function syncRop2SurfaceTransitions(c) {
  const rop2 = c.rop2;
  const menu = c.state.menu.active;
  if (!c.state.session.gameStarted) { c.state.frame.prevWait = null; return; }
  if (c.state.world.renderOwnedEventPending) return;
  let snap = null;
  try { snap = rop2.session.snapshot(); } catch { return; }
  if (syncRop2ScenePaintRetry(c, snap)) return;
  const result = classifyRop2Transition(c, snap, menu);
  if (result !== null) return;
  const sameWait = snap.wait === c.state.frame.prevWait;
  c.state.frame.prevWait = snap.wait;
  if (sameWait) {
    // Effect waits animate across pump frames (51-frame fades): repaint every
    // frame while one owns the screen; the op48 title wait joins them
    // (GameFrame_drawTitle steps the banner once per RENDERED frame @ 0x44060).
    if (snap.wait === 'screenFx' || snap.wait === 'title') {
      if (typeof c.rop2RepaintAfterTap === 'function') {
        void Promise.resolve(c.rop2RepaintAfterTap()).catch((error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
      } else {
        void rop2RepaintAfterTap(c).catch((error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
      }
    }
    return;
  }
  if (snap.wait === 'gameover') {
    if (!c.state.session.host.gameover.status().mounted) c.ensureRop2GameOverMount();
    c.canvas.dataset.rop2State = 'gameover';
  } else if (snap.wait === 'credits') {
    c.canvas.dataset.rop2State = 'credits';
  } else {
    c.rop2PublishWaitState(snap);
  }
  if (rop2.selectSliceRepainted === true || rop2.sliceRepainted === true) {
    rop2.selectSliceRepainted = false;
    rop2.sliceRepainted = false;
  } else if (typeof c.rop2RepaintAfterTap === 'function') void c.rop2RepaintAfterTap();
  else void rop2RepaintAfterTap(c);
}

/**
 * The early transition verdicts that return without repainting.
 * @param {any} c
 * @param {any} snap
 * @param {any} menu
 * @returns {null | any}
 */
function classifyRop2Transition(c, snap, menu) {
  const blocked = applyRop2BlockedTransition(c, snap);
  if (blocked !== null) return blocked;
  return applyRop2RenderGateTransition(c, snap, menu) ? true : null;
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean | null}
 */
function applyRop2BlockedTransition(c, snap) {
  const rop2 = c.rop2;
  if (snap.error) { c.state.frame.prevWait = 'blocked'; return true; }
  const mini = c.state.mini.active;
  if (mini?.pendingAbort) { c.state.frame.prevWait = 'minigame'; return true; }
  if (mini || snap.wait === 'minigame') { c.state.frame.prevWait = snap.wait; return true; }
  if (snap.wait !== 'loader') return null;
  if ((snap.pendingLoader?.reason ?? rop2.session?.pendingLoader?.reason) !== 'minigame-exit') return null;
  // S21-06: LoadFrame_Render @ 0x5b5dc returns without drawing.
  c.state.frame.prevWait = 'loader';
  c.rop2PublishWaitState(snap);
  return true;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} menu
 * @returns {boolean}
 */
function applyRop2RenderGateTransition(c, snap, menu) {
  const rop2 = c.rop2;
  if ((menu.isOpen() || rop2.menuLoading) && !rop2.enteredEventRenderBeforeMenu) return true;
  if (rop2.eventRetiredToIdleThisSlice === true && snap.wait === null && (snap.queue?.length ?? 0) === 0) {
    // S21-11 / P2-G02: EventMgr_Render returned immediately on result 0
    // and paintRop2StartedFrame skips painting this tick, so publishing
    // 'idle' now would stamp one tick before the HUD/cursor frame.
    // Defer the publish until the next painted frame commits.
    c.state.frame.prevWait = null;
    c.state.frame.deferredRetireIdleSnap = snap;
    return true;
  }
  if (snap.skipping === true
    || ((snap.pendingMinigame ?? rop2.session?.pendingMinigame) != null && rop2.session?.skipping === true)) {
    c.state.frame.prevWait = snap.wait;
    return true;
  }
  if (snap.op21HandoffFrame === true) { c.state.frame.prevWait = '__op21_handoff__'; return true; }
  if (c.canvas?.dataset?.rop2DialogueState === 'skipping') {
    c.canvas.dataset.rop2DialogueState = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
    c.state.frame.prevWait = 'skipping';
    return false;
  }
  return false;
}

/**
 * One scheduled owner paint (timerCB @ 0x68c84 -> MainFrame_Render @ 0x5b80c).
 * @param {any} c
 * @param {{ scheduled?: boolean }} [opts]
 * @returns {void}
 */
function rop2PaintFrame(c, opts) {
  const scheduled = Boolean(opts && opts.scheduled);
  if (!c.gate.isCurrent(c.token)) return;
  if (paintRop2TerminalFrame(c)) return;
  if (paintRop2MiniOwnerFrame(c, scheduled)) return;
  if (!c.state.session.gameStarted) { paintRop2PreGameFrame(c, scheduled); return; }
  paintRop2StartedFrame(c);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function paintRop2TerminalFrame(c) {
  const rop2Host = c.state.session.host;
  const goStatus = rop2Host.gameover.status();
  if (goStatus.mounted && goStatus.running) { rop2Host.gameover.paint(); return true; }
  const crStatus = rop2Host.credits.status();
  if (crStatus.mounted && crStatus.running) { rop2Host.credits.paint(); return true; }
  return false;
}

/**
 * @param {any} c
 * @param {boolean} scheduled
 * @returns {boolean}
 */
function paintRop2MiniOwnerFrame(c, scheduled) {
  if (!c.state.mini.active) return false;
  c.rop2.miniMountInFlight = null;
  c.paintRop2MiniFrame();
  if (scheduled && c.state.mini.active && c.state.mini.active.art && !c.state.mini.active.artPending) {
    c.state.mini.active.firstRenderDone = true;
  }
  return true;
}

/**
 * P2-G02: publish a deferred S21-11 retire-tick 'idle' snapshot only
 * after the painted frame commits (HUD/cursor overlays drawn). A newer
 * non-idle wait supersedes the deferred snapshot and drops it.
 * @param {any} c
 * @returns {void}
 */
function flushDeferredRetireIdlePublish(c) {
  const snap = c.state.frame.deferredRetireIdleSnap ?? null;
  if (!snap) return;
  c.state.frame.deferredRetireIdleSnap = null;
  // A newer owner supersedes the deferred idle (live wait/queue check
  // only — no snapshot() call, which paint paths must not perturb).
  const session = c.rop2?.session ?? null;
  if (session?.error) return;
  if (session && (session.wait !== null && session.wait !== undefined)) return;
  if (session && (session.funcQueue?.length ?? 0) > 0) return;
  if (typeof c.rop2PublishWaitState === 'function') c.rop2PublishWaitState(snap);
}

/**
 * @param {any} c
 * @returns {any}
 */
function resolveRop2SceneRetryCtx(c) {
  const ctx = c.renderer?.ctx ?? null;
  if (!ctx || typeof ctx.fillRect !== 'function' || typeof ctx.save !== 'function' || typeof ctx.restore !== 'function') {
    return null;
  }
  return ctx;
}

/**
 * @param {any} ctx
 * @param {any} c
 * @returns {{lcdW: any, lcdH: any}}
 */
function resolveRop2SceneRetryCanvasSize(ctx, c) {
  return {
    lcdW: ctx.canvas?.width ?? c.canvas?.width ?? 240,
    lcdH: ctx.canvas?.height ?? c.canvas?.height ?? 400,
  };
}

/**
 * @param {any} ctx
 * @param {any} c
 * @param {any} snap
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {void}
 */
function paintRop2SceneRetryBackdrop(ctx, c, snap, lcdW, lcdH) {
  if (c.rop2?.hasPaintedScene?.(snap?.mapId ?? c.rop2?.session?.mapId) !== true) {
    ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, lcdW, lcdH); ctx.restore();
  }
}

/** Retry notice via the existing popup painter. @param {any} c @param {{snap?: any}} [opts] @returns {boolean} */
function paintRop2SceneRetryPopup(c, { snap = null } = {}) {
  if (!syncRop2ScenePaintRetry(c, snap)) return false;
  const ctx = resolveRop2SceneRetryCtx(c);
  if (!ctx) return false;
  const { lcdW, lcdH } = resolveRop2SceneRetryCanvasSize(ctx, c);
  try {
    paintRop2SceneRetryBackdrop(ctx, c, snap, lcdW, lcdH);
    paintRoP2WorldSavePopup(ctx, /** @type {any} */ ({ text: ROP2_SCENE_RETRY_NOTICE }),
      { font: c.state?.art?.hostArt?.font ?? c.rop2?.textFont ?? null }, lcdW, lcdH);
    return true;
  } catch { return false; }
}

/**
 * The started-game owner paint dispatch.
 * @param {any} c
 * @returns {void}
 */
function paintRop2StartedFrame(c) {
  const rop2 = c.rop2;
  if ((c.state.menu.active.isOpen() || rop2.menuLoading) && !rop2.paintingEnteredEventBeforeMenu) return;
  if (rop2.eventRetiredToIdleThisSlice === true) return;
  if (syncRop2ScenePaintRetry(c)) {
    paintRop2SceneRetryPopup(c);
    return;
  }
  if (c.state.world.renderOwnedEventPending) {
    if (!c.state.qm.active?.open) { if (typeof c.paintRop2RoomTimerHud === 'function') c.paintRop2RoomTimerHud(true); else paintRop2RoomTimerHud(c, true); }
    return;
  }
  if (rop2.session?.wait === 'loader' && rop2.session.pendingLoader?.reason === 'minigame-exit') return;
  if (rop2.session?.wait === 'minigame') { drainRop2MiniMountPaint(c); return; }
  if ((rop2.session?.pendingMinigame ?? null) != null && rop2.session?.skipping === true) return;
  if (rop2.session?.op21HandoffFrame === true) return;
  if (typeof c.paintRop2Overlays === 'function') c.paintRop2Overlays(); else paintRop2Overlays(c);
  flushDeferredRetireIdlePublish(c);
}

/**
 * Pre-game title / collection / OptMenu scheduled frame.
 * @param {any} c
 * @param {boolean} scheduled
 * @returns {void}
 */
function paintRop2PreGameFrame(c, scheduled) {
  const rop2Host = c.state.session.host;
  if (rop2Host?.pendingLoadWhat3 || rop2Host?.pendingLoadWhat5) return;
  const overlay = c.state.menu.optOverlay;
  if (paintRop2PreGameOverlay(c, scheduled, overlay)) return;
  const hub = c.state.session.collectionHub;
  if (hub.status?.().mounted) { paintRop2PreGameHub(c, scheduled, hub); return; }
  const titlePhaseBeforePaint = rop2Host.title.status?.()?.phase;
  rop2Host.title.paint({ scheduled });
  if (scheduled && titlePhaseBeforePaint
    && !['menu', 'gameinfo', 'logo', 'title'].includes(titlePhaseBeforePaint)) {
    c.rop2PreGameTouchFrameHead({ renderTail: true });
  }
}

/**
 * @param {any} c
 * @param {boolean} scheduled
 * @param {any} overlay
 * @returns {boolean}
 */
function paintRop2PreGameOverlay(c, scheduled, overlay) {
  const rop2Host = c.state.session.host;
  if (overlay?.activationFramePending || rop2Host.title.hasStagedInput?.()) {
    if (scheduled && overlay) overlay.activationFramePending = false;
    rop2Host.title.paint({ scheduled });
    return true;
  }
  if (!overlay) return false;
  if (overlay.ready) {
    try { c.paintRoP2TitleOptions({ scheduled }); } catch (/** @type {any} */ error) { c.canvas.dataset.rop2TitleError = String(error?.message ?? error); }
    if (scheduled) c.rop2PreGameTouchFrameHead({ renderTail: true });
  }
  return true;
}

/**
 * The Collection hub paints OVER the title canvas while mounted.
 * @param {any} c
 * @param {boolean} scheduled
 * @param {any} hub
 * @returns {void}
 */
function paintRop2PreGameHub(c, scheduled, hub) {
  if (hub.status().artPending === true) return;
  c.state.session.host.title.paintMenuFrameBack();
  hub.paint({ scheduled });
  if (!scheduled) return;
  if (typeof c.rop2CollectionTouchRenderTail === 'function') c.rop2CollectionTouchRenderTail();
  else c.rop2PreGameTouchFrameHead({ renderTail: true });
}

/**
 * @param {any} c
 * @returns {void}
 */
function drainRop2MiniMountPaint(c) {
  const rop2 = c.rop2;
  const inflight = rop2.miniMountInFlight;
  if (!inflight) return;
  rop2.miniMountInFlight = null;
  const done = Promise.resolve(inflight).then(() => {
    const mini = c.state.mini.active;
    if (mini && typeof c.paintRop2MiniFrame === 'function') {
      mini.loaderCounted = false;
      c.paintRop2MiniFrame();
      if (c.state.mini.active && c.state.mini.active.art && !c.state.mini.active.artPending) {
        c.state.mini.active.firstRenderDone = true;
      }
    }
  });
  try {
    c.state.frame.repaintChain = c.state.frame.repaintChain.then(() => done, () => done).catch(() => null);
  } catch { /* expected: isolated harness */ }
}

/**
 * [tick-fix] The started-game overlay pass (select popup, acquisition popup,
 * the room timer HUD, the world-save popup, the quick-menu panel).
 * @param {any} c
 * @returns {void}
 */
function paintRop2Overlays(c) {
  const rop2Host = c.state.session.host;
  rop2Host.select.paint();
  rop2Host.acquisition.paint();
  if (!c.state.qm.active?.open) paintRop2RoomTimerHud(c);
  paintRop2WorldSavePopupHud(c);
  c.paintRop2QuickMenuPanel();
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
function ensureRop2TimerArt(c) {
  const art = c.state.art;
  if (art.timerArt) return Promise.resolve(art.timerArt);
  if (!art.timerArtPromise) {
    art.timerArtPromise = (async () => {
      const record = c.rop2.pack2.manifest.recordByName.get('i/IMG_TIMER');
      if (!record) throw new Error('rop2 timer HUD: missing manifest record i/IMG_TIMER');
      const image = c.rop2.pack2.manifest.imageById.get((record.imageIds || [])[0]);
      if (!image) throw new Error('rop2 timer HUD: i/IMG_TIMER has no image');
      art.timerArt = await c.renderer.loadImage(image.src, image.format);
      return art.timerArt;
    })().catch((error) => { art.timerArtPromise = null; throw error; });
  }
  return art.timerArtPromise;
}

/**
 * Read-only per-frame chapter-clock mirror for the native-canvas ending tests.
 * @param {any} c
 * @param {any} session
 * @returns {void}
 */
function publishRop2TimerMirror(c, session) {
  try {
    const mirror = session?.game?.timer2;
    if (mirror && mirror.loaded === true && Number(mirror.limitMs) > 0) {
      const remain = Number(mirror.limitMs) - Number(mirror.elapsedMs ?? 0);
      c.canvas.dataset.rop2TimerRemainMs = Number.isFinite(remain)
        ? String(Math.max(0, Math.trunc(remain))) : '';
      c.canvas.dataset.rop2TimerLimitMs = String(mirror.limitMs);
      c.canvas.dataset.rop2TimerPaused = mirror.paused === true ? '1' : '0';
    } else {
      c.canvas.dataset.rop2TimerRemainMs = '';
      c.canvas.dataset.rop2TimerLimitMs = '';
      c.canvas.dataset.rop2TimerPaused = '';
    }
  } catch { /* expected: observation only */ }
}

/**
 * Room-canvas chapter countdown — the production caller of planTimerHud
 * (native: GameFrame_Render @ 0x4587c `mov r0,#0` + @ 0x45880 drawTimer).
 * @param {any} c
 * @param {boolean} [gameFrameOwnerOverride]
 * @returns {void}
 */
function paintRop2RoomTimerHud(c, gameFrameOwnerOverride = false) {
  let session = null;
  try { session = c.rop2.session ?? null; } catch { session = null; }
  publishRop2TimerMirror(c, session);
  const quikSaveFrameHold = c.state.save.worldSavePopupFrame === true;
  const gate = readRop2TimerHudGate(c, session, gameFrameOwnerOverride, quikSaveFrameHold);
  if (!gate) return;
  if (!c.state.art.timerArt) {
    void ensureRop2TimerArt(c).catch((error) => {
      c.canvas.dataset.rop2TimerArtError = String(error?.message ?? error);
    });
    return;
  }
  const showY = c.state.world.nav?.view?.showY;
  if (!Number.isFinite(showY)) return;
  paintRop2TimerHudOps(c, { session, showY, ...gate });
}

/**
 * Native guards for the room timer HUD (G+0x44 image-loaded @ 0x45140 maps to
 * timer2.loaded; limit!=0 @ 0x4514c maps to limitMs>0).
 * @param {any} c
 * @param {any} session
 * @param {boolean} gameFrameOwnerOverride
 * @param {boolean} quikSaveFrameHold
 * @returns {{ timer: any, expiryRemain: number | null, heldRemain: number | null } | null}
 */
function readRop2TimerHudGate(c, session, gameFrameOwnerOverride, quikSaveFrameHold) {
  const heldFrame = gameFrameOwnerOverride || quikSaveFrameHold;
  const expiryRemain = readRop2TimerExpiryPaint(c, session, heldFrame);
  const heldRemain = heldFrame && Number.isFinite(c.rop2?.heldTimerRemainMs) ? c.rop2.heldTimerRemainMs : null;
  let timer = null;
  try { timer = session?.game?.timer2 ?? null; } catch { timer = null; }
  if (expiryRemain === null && !(heldRemain !== null && !isRop2Timer2Running(timer))) {
    if (!isRop2Timer2Running(timer)) return null;
    // ME-1: EventMgr_Render @ 0x3fb08 paints no chapter digits on event waits.
    if (!gameFrameOwnerOverride && !quikSaveFrameHold && !isRoP2IdleRoomOwner(session)) return null;
  }
  return { timer, expiryRemain, heldRemain };
}

/**
 * @param {any} timer
 * @returns {boolean}
 */
function isRop2Timer2Running(timer) {
  return Boolean(timer && timer.loaded === true && timer.limitMs > 0);
}

/**
 * ME-3: the expiring poll's entry-sampled remain paints 00:00:00 once —
 * native draws the digits BEFORE the @ 0x457c0 expiry tail.
 * @param {any} c
 * @param {any} session
 * @param {boolean} heldFrame
 * @returns {number | null}
 */
function readRop2TimerExpiryPaint(c, session, heldFrame) {
  let expiryRemain = null;
  try {
    const one = session?.takeTimerExpiryPaint?.() ?? null;
    if (one && Number.isFinite(one.remainMs)) expiryRemain = one.remainMs;
  } catch { expiryRemain = null; }
  if (expiryRemain !== null && heldFrame && c.rop2) c.rop2.heldTimerRemainMs = expiryRemain;
  return expiryRemain;
}

/**
 * @param {any} c
 * @param {{ session: any, showY: number, timer: any, expiryRemain: number | null, heldRemain: number | null }} plan
 * @returns {void}
 */
function paintRop2TimerHudOps(c, plan) {
  const { session, showY, timer, expiryRemain, heldRemain } = plan;
  try {
    const sampledRemain = expiryRemain === null && heldRemain === null
      ? (session?.roomTimerPaintRemainMs?.() ?? null)
      : null;
    const remainMs = pickRop2TimerRemainMs(expiryRemain, heldRemain, sampledRemain, timer);
    const ops = planTimerHud({ readout: roP2TimerReadout(remainMs), showY, lcdW: c.canvas.width });
    const audit = paintRoP2TimerHud(c.renderer.ctx, ops, c.state.art.timerArt);
    c.canvas.dataset.rop2TimerHud = String(audit.painted);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2TimerHudError = String(error?.message ?? error);
  }
}

/**
 * @param {number | null} expiryRemain
 * @param {number | null} heldRemain
 * @param {number | null} sampledRemain
 * @param {any} timer
 * @returns {number}
 */
function pickRop2TimerRemainMs(expiryRemain, heldRemain, sampledRemain, timer) {
  if (expiryRemain !== null) return expiryRemain;
  if (heldRemain !== null) return heldRemain;
  if (Number.isFinite(sampledRemain)) return /** @type {any} */ (sampledRemain);
  return timer.limitMs - timer.elapsedMs;
}

/**
 * [p2-F5] F1 deferred-2 — the WORLD QuikSave RASTER popup over the room.
 * @param {any} c
 * @returns {void}
 */
function paintRop2WorldSavePopupHud(c) {
  let raw = c.canvas.dataset.rop2WorldSave;
  if (!raw || raw === 'idle') raw = c.canvas.dataset.rop2WorldSaveRetained;
  if (!raw || raw === 'idle') return;
  let info = null;
  try { info = JSON.parse(raw); } catch { return; }
  if (!info || !Number.isInteger(info.id)) return;
  const nativeBlank = info.nativeBlank === true;
  const text = typeof info.text === 'string' ? info.text : null;
  if (!nativeBlank && !text) return;
  try {
    const painted = paintRoP2WorldSavePopup(c.renderer.ctx, /** @type {any} */ ({ text: text ?? '', id: info.id, blankText: nativeBlank }), { font: c.state.art.hostArt?.font ?? null });
    c.canvas.dataset.rop2WorldSavePaint = JSON.stringify({ geom: painted.geom, id: info.id });
    if (c.state.session.hfPen) {
      // ORIGINAL-BUG P2-S21-R4-06: QuikSave_Render @ 0x4664c supplies
      // 0x00ffffff to MenuFrame_drawPopupOnlyMsg @ 0x62f58.
      c.state.session.hfPen.color = '#ffffff';
    }
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
}

/**
 * S10-04: EventMgr_STimerPause @ 0x3a25c pause edge reads MC_knlCurrentTime at
 * the key/touch and stores accum - anchor + now.
 * @param {any} c
 * @param {{ touch?: boolean }} [via]
 * @returns {void}
 */
function rop2FoldSelectTimerWall(c, via) {
  const touchHead = via?.touch === true && Number.isFinite(c.rop2?.touchHeadElapsedMs) && c.rop2.touchHeadElapsedMs > 0;
  try {
    const anchor = readRop2SelectWallAnchor(c);
    const now = readRop2WallMs(c);
    // ORIGINAL-BUG P2-S02-R5-01: banked signed accum + now - anchor without
    // zero-clamping; only a caller with no pump anchor keeps the slice delta.
    const sinceMs = anchor > 0
      ? Math.floor(now - anchor)
      : (touchHead ? Math.floor(c.rop2.touchHeadElapsedMs) : 0);
    if (sinceMs !== 0) c.rop2VmFn('foldSelectTimerWall').call(c.rop2.session, sinceMs);
    if (anchor > 0 || touchHead) {
      c.rop2?.session?.noteSelectMidFrameOffset?.(0);
      if (c.rop2.selectClockSampleAt > 0) c.rop2.selectClockSampleAt = 0;
    }
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
}

/**
 * S18-R3-02: the countdown is accounted through its last Render sample
 * (selectClockSampleAt); fall back to the frame-head stamp plus the mid-frame
 * resume offset.
 * @param {any} c
 * @returns {number}
 */
function readRop2SelectWallAnchor(c) {
  const midOff = c.rop2?.session?._selectMidFrameOffsetMs > 0 ? c.rop2.session._selectMidFrameOffsetMs : 0;
  const now = readRop2WallMs(c);
  const lastSample = c.state.frame.lastSample;
  const synced = c.rop2?.selectClockSampleAt > 0
    && !(lastSample > 0 && lastSample < 1e9 && now < 1e9 && c.rop2.selectClockSampleAt > 1e11);
  if (synced) return c.rop2.selectClockSampleAt;
  return lastSample > 0 ? lastSample + midOff : 0;
}

/**
 * The show-resume clock anchors (feature-flagged freeze paths included).
 * @param {any} c
 * @param {number} showAt
 * @param {boolean} playInheritedRunning
 * @param {boolean} goModalPaused
 * @param {boolean} loaderReturn
 * @returns {void}
 */
function updateRop2ShowClockAnchors(c, showAt, playInheritedRunning, goModalPaused, loaderReturn) {
  const rop2 = c.rop2;
  if (playInheritedRunning && !goModalPaused && !loaderReturn) rop2.lastClockSampleAt = showAt;
  const showSel = rop2.session?.wait === 'select' ? rop2.session.select : null;
  rop2.selectClockSampleAt = (showSel && Number.isInteger(showSel.timerTotalSec)
    && showSel.timerTotalSec > 0 && showSel.timerPaused !== true) ? showAt : 0;
  const showTimer2 = rop2.session?.game?.timer2;
  rop2.chapterClockSampleAt = (!rop2.session?.entrySettle && showTimer2?.loaded && showTimer2.limitMs > 0 && !showTimer2.paused)
    ? showAt : 0;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} whole
 * @param {boolean} accruePlay
 * @returns {void}
 */
function accrueRop2HiddenEventWholeMs(c, snap, whole, accruePlay) {
  if (whole === 0) return;
  try {
    if (snap.wait === 'select') c.rop2.session.advanceSelectClock(whole, { commit: false });
    if (accruePlay) c.rop2VmFn('accruePlayTime').call(c.rop2.session, whole);
    if (!c.rop2.session?.entrySettle) c.rop2VmFn('accrueChapterTime').call(c.rop2.session, whole);
  } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} whole
 * @param {number} showAt
 * @param {boolean} playInheritedRunning
 * @returns {void}
 */
function accrueRop2HiddenEventWaitAtShow(c, snap, whole, showAt, playInheritedRunning) {
  if (!snap || snap.error || snap.wait === 'minigame') return;
  const eventActive = c.rop2.collSaveBusy === true || snap.wait !== null
    || (snap.queue?.length ?? 0) > 0 || (c.rop2.session.funcQueue?.length ?? 0) > 0;
  if (!eventActive) return;
  const loaderReturn = snap.wait === 'loader'
    && (snap.pendingLoader?.kind ?? c.rop2.session?.pendingLoader?.kind) === 5;
  const goModalPaused = snap.wait === 'gameover'
    && c.state.session.host?.gameover?.status()?.playtimePaused === true;
  accrueRop2HiddenEventWholeMs(c, snap, whole, playInheritedRunning && !goModalPaused && !loaderReturn);
  updateRop2ShowClockAnchors(c, showAt, playInheritedRunning, goModalPaused, loaderReturn);
}

/**
 * EventMgr_ShowNotify @ 0x43138 clock accrual core: the hidden interval and
 * whether the active owner inherited a running playtime clock. Exported for
 * the native-canvas audit harnesses; `rop2FrameOwnerOnce`'s show-resume path
 * keeps the exact behavior through `accrueRop2HiddenEventClockAtShow`.
 * @param {{ rop2: any, session: any, eventHiddenAt: number | null, miniHiddenAt: number | null, policy: any, nowMs?: number, gameStarted?: boolean }} deps
 * @returns {{ whole: number, playInheritedRunning: boolean } | null}
 */
export function accrueHiddenEventClockAtShow({
  rop2, session, eventHiddenAt, miniHiddenAt, policy, nowMs = Date.now(), gameStarted = rop2?.gameStarted,
}) {
  if (eventHiddenAt === null || !gameStarted || rop2?.worldSaveStep !== 0 || rop2?.mini) return null;
  void miniHiddenAt;
  const floored = Math.floor(nowMs - eventHiddenAt);
  const whole = floored < 0
    && applyRoP2Patch(policy ?? null, 'ROP2-B24', 'EventMgr_ShowNotify:clamp-negative-delta', { rawDeltaMs: floored })
    ? 0 : floored;
  const liveSession = session ?? rop2.session;
  const playInheritedRunning = !rop2.playtimePaused
    && !liveSession?.playTimePaused
    && !liveSession?.entrySettle
    && liveSession?._playtimePausedByModal !== true;
  return { whole, playInheritedRunning };
}

/**
 * @param {any} c
 * @param {number} showAt
 * @param {any} snapForShow
 * @returns {void}
 */
function accrueRop2HiddenEventClockAtShow(c, showAt, snapForShow) {
  const rop2 = c.rop2;
  if (c.state.frame.eventHiddenAt === null || !c.state.session.gameStarted
    || c.state.save.worldSaveStep !== 0 || c.state.mini.active) return;
  const accrued = accrueHiddenEventClockAtShow({
    // The pre-extraction closure read rop2GameStarted / rop2WorldSaveStep /
    // rop2Mini; mirror them from the explicit host containers so the pure
    // clock core sees the same words.
    rop2: {
      gameStarted: c.state.session.gameStarted,
      worldSaveStep: c.state.save.worldSaveStep,
      mini: c.state.mini.active,
      playtimePaused: rop2.playtimePaused,
    },
    session: rop2.session,
    eventHiddenAt: c.state.frame.eventHiddenAt,
    miniHiddenAt: c.state.mini.hiddenAt,
    policy: c.patchPolicy,
    nowMs: showAt,
    gameStarted: c.state.session.gameStarted,
  });
  if (!accrued) return;
  const { whole, playInheritedRunning } = accrued;
  // Approved ROP2-B07: freeze active EventMgr/banner/QuickMenu/choice-notebook
  // clocks while the app is hidden.
  if (c.patchPolicy?.isEnabled('ROP2-B07')) {
    c.patchPolicy.patchFired({
      id: 'ROP2-B07',
      site: 'EventMgr_ShowNotify:freeze-hidden-clocks',
      detail: { hiddenMs: whole, wait: snapForShow?.wait ?? null },
    });
    updateRop2ShowClockAnchors(c, showAt, playInheritedRunning, false, false);
    return;
  }
  if (c.state.qm.active?.open) {
    if (!playInheritedRunning) return;
    if (whole !== 0) {
      try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, whole); } catch { /* expected: session not ready */ }
    }
    rop2.lastClockSampleAt = showAt;
    return;
  }
  if (c.state.menu.active.isOpen()) {
    if (!playInheritedRunning) return;
    if (whole !== 0) c.rop2AccrueInheritedMenuPlaytime(whole);
    if (c.rop2MenuInheritsPlaytime()) rop2.lastClockSampleAt = showAt;
    return;
  }
  if (rop2.menuLoading) {
    if (rop2.menuLoading.origin !== 'select' || !playInheritedRunning) return;
    if (whole !== 0) c.rop2AccrueInheritedMenuPlaytime(whole);
    rop2.lastClockSampleAt = showAt;
    return;
  }
  accrueRop2HiddenEventWaitAtShow(c, snapForShow, whole, showAt, playInheritedRunning);
}

/**
 * @param {any} c
 * @param {boolean} isIdleForShow
 * @returns {void}
 */
function unpauseRop2GameFrameAtShow(c, isIdleForShow) {
  if (!c.state.session.gameStarted) return;
  const rop2 = c.rop2;
  const menuBusy = c.state.menu.active.isOpen() || Boolean(rop2.menuLoading);
  const saveBusy = c.state.save.worldSaveStep !== 0 || rop2.collSaveBusy === true;
  const mini = c.state.mini.active;
  if (mini && !mini.artPending) {
    rop2.playtimePaused = false;
    rop2.gameplayResumeAt = readRop2WallMs(c);
    try { c.rop2.session?.pausePlayTime?.(false); } catch { /* expected: session not ready */ }
    return;
  }
  if (mini || menuBusy || c.state.qm.active?.open || saveBusy || !isIdleForShow) return;
  // S05-02: GameFrame_ShowNotify @ 0x43138 calls GameFrame_PlaytimePause(0)
  // @ 0x43148, then GameFrame_TimerPause(0) @ 0x43154 in native order.
  const playtimeResumeNow = readRop2WallMs(c);
  rop2.playtimePaused = false;
  try { c.rop2.session?.pausePlayTime?.(false); } catch { /* expected: session not ready */ }
  rop2.gameplayResumeAt = playtimeResumeNow;
  rop2.resumeShowArmed = true;
  const timerResumeNow = readRop2WallMs(c);
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, false); } catch { /* expected: session not ready */ }
  const idleTimer2 = c.rop2.session?.game?.timer2;
  rop2.chapterClockSampleAt = (idleTimer2 && idleTimer2.loaded && idleTimer2.limitMs > 0 && !idleTimer2.paused)
    ? timerResumeNow : 0;
}

/**
 * [P2-TC-02] the active timed minigame ctx clock accrues across the hide.
 * @param {any} c
 * @param {number} showAt
 * @returns {void}
 */
function accrueRop2HiddenMiniClockAtShow(c, showAt) {
  const mini = c.state.mini.active;
  if (c.state.mini.hiddenAt !== null && mini && mini.state && mini.state.timer) {
    const hiddenGapMs = clampFrameWallDelta(c, showAt - c.state.mini.hiddenAt, 'MiniGame_ShowNotify:clamp-negative-ctx-gap');
    // Approved ROP2-B08: freeze the timed minigame ctx countdown while hidden.
    if (c.patchPolicy?.isEnabled('ROP2-B08')) {
      c.patchPolicy.patchFired({
        id: 'ROP2-B08',
        site: 'MiniGame_ShowNotify:freeze-ctx-timer',
        detail: { hiddenGapMs },
      });
      c.rop2.miniCtxWallAt = showAt;
      c.state.mini.hiddenAt = null;
      return;
    }
    // ORIGINAL-BUG P2-S18-09 / P2-S18-R4-V01: the ctx deadline keeps running
    // while hidden and retains signed realtime corrections.
    if (Number.isFinite(showAt - c.state.mini.hiddenAt)) {
      mini.clockMs += hiddenGapMs;
      c.rop2.miniCtxWallAt = showAt;
    }
  }
  c.state.mini.hiddenAt = null;
}

/**
 * ORIGINAL-BUG P2-S13-R2-V01: a hide during the op20 loader leaves
 * PlaytimePause unset and the whole hidden interval is banked into _lPlayTime.
 * @param {any} c
 * @param {number} showAt
 * @returns {void}
 */
function accrueRop2HiddenLoaderGapAtShow(c, showAt) {
  const rop2 = c.rop2;
  const mini = c.state.mini.active;
  if (c.state.frame.eventHiddenAt === null || !c.state.session.gameStarted
    || rop2.playtimePaused || rop2.session?.playTimePaused
    || rop2.session?.entrySettle || rop2.session.wait !== 'minigame'
    || (mini && mini.slices !== 0) || rop2.miniMounting) return;
  const loaderGapMs = clampFrameWallDelta(c, showAt - c.state.frame.eventHiddenAt, 'LoadFrame_ShowNotify:clamp-negative-delta');
  if (c.patchPolicy?.isEnabled('ROP2-B07')) {
    c.patchPolicy.patchFired({ id: 'ROP2-B07', site: 'LoadFrame_ShowNotify:freeze-op20-loader-playtime', detail: { loaderGapMs } });
  } else if (Number.isFinite(loaderGapMs) && loaderGapMs !== 0) {
    try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, loaderGapMs); } catch { /* expected: session not ready */ }
  }
  rop2.lastClockSampleAt = showAt;
}

/**
 * ORIGINAL-BUG P2-S06-18 / P2-S13-V01: resume forces 50 ms unless the user
 * FPS patch (ROP2-B15) keeps the configured default.
 * @param {any} c
 * @returns {void}
 */
function applyRop2ResumeFrameRateAtShow(c) {
  const preserveUserFps = c.state.session.gameStarted && c.patchPolicy?.isEnabled('ROP2-B15');
  const defaultSliceMs = typeof getRoP2DefaultFrameSliceMs === 'function' ? getRoP2DefaultFrameSliceMs() : 50;
  let resumeSliceMs = 50;
  if (preserveUserFps && defaultSliceMs !== 50) {
    resumeSliceMs = defaultSliceMs;
    c.patchPolicy.patchFired({ id: 'ROP2-B15', site: 'MainFrame_ShowNotify:preserve-user-fps', detail: { resumeSliceMs } });
    try { setRoP2FrameSliceMs(resumeSliceMs); } catch { /* expected: cadence */ }
  } else {
    try { setRoP2FrameSliceMs(50); } catch { /* expected: cadence */ }
  }
  if (c.state.session.hostCtx) c.state.session.hostCtx.gameTickMs = resumeSliceMs;
  c.canvas.dataset.rop2FrameSliceMs = String(resumeSliceMs);
}

/**
 * ORIGINAL-BUG P2-S13-06: GameFrame_ShowNotify @ 0x4314c unconditionally
 * unpauses the chapter timer on resume.
 * @param {any} c
 * @returns {void}
 */
function resumeRop2MiniChapterTimerAtShow(c) {
  const mini = c.state.mini.active;
  if (!mini) return;
  const keepMiniPopupPaused = mini.state?.popup !== ROP2_MG_POPUP_PLAY
    && c.patchPolicy?.isEnabled('ROP2-B08');
  if (keepMiniPopupPaused) {
    c.patchPolicy.patchFired({ id: 'ROP2-B08', site: 'MiniGame_ShowNotify:keep-chapter-paused-behind-popup', detail: { popup: mini.state?.popup } });
    return;
  }
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, false); } catch { /* expected: session not ready */ }
  c.rop2.chapterClockSampleAt = readRop2WallMs(c);
}

/**
 * The resume-show body of the first admitted frame after `rop2OnAppShow`.
 * @param {any} c
 * @param {number} nowMs
 * @returns {number}
 */
function resumeRop2ShowOnFrame(c, nowMs) {
  const rop2 = c.rop2;
  const resumePending = c.state.frame.resumeShowPending || Boolean(rop2?.resumeShowPending);
  if (!resumePending) return nowMs;
  c.state.frame.resumeShowPending = false;
  if (rop2) rop2.resumeShowPending = false;
  c.state.frame.resumeAudioPending = false;
  if (rop2) rop2.resumeAudioPending = false;
  // S16 / P2L9-NAT-01: SM_PlayBg(1) on the GL thread at
  // NativeBridge.surfaceCreated -> nativeResumeApp -> MainFrame_ShowNotify.
  try { c.state.session.host.audio.resume(); } catch { /* expected: adapter best-effort */ }
  try { c.state.session.host.title.showNotify?.(); } catch { /* expected: adapter best-effort */ }
  rop2.resumeShowArmed = false;
  rop2.lastClockSampleAt = 0;
  rop2.selectClockSampleAt = 0;
  if (!c.state.session.gameStarted || (c.state.mini.active && c.state.mini.active.artPending)) {
    rop2.chapterClockSampleAt = 0;
  }
  let snapForShow = null;
  try { snapForShow = rop2.session.snapshot(); } catch { snapForShow = null; }
  const isIdleForShow = readRop2ShowIdle(c, snapForShow);
  const showAt = isIdleForShow ? 0 : readRop2WallMs(c);
  accrueRop2HiddenMiniClockAtShow(c, showAt);
  accrueRop2HiddenEventClockAtShow(c, showAt, snapForShow);
  accrueRop2HiddenLoaderGapAtShow(c, showAt);
  c.state.frame.eventHiddenAt = null;
  unpauseRop2GameFrameAtShow(c, isIdleForShow);
  applyRop2ResumeFrameRateAtShow(c);
  resumeRop2MiniChapterTimerAtShow(c);
  // MainFrame_ShowNotify @ 0x5c078 -> MyTimer_setTimer @ 0x68c34 (delay 10) ->
  // MC_knlSetTimer @ 0x79bb4. timerLoop @ 0x80a6c then reads currentTime again.
  const armNow = readRop2WallMs(c);
  c.state.frame.due = armNow + 10;
  c.state.frame.lastSample = armNow;
  return readRop2WallMs(c);
}

/**
 * @param {any} c
 * @param {any} snapForShow
 * @returns {boolean}
 */
function readRop2ShowIdle(c, snapForShow) {
  if (c.state.mini.active || c.state.save.worldSaveStep !== 0) return false;
  if (c.state.qm.active?.open || c.state.menu.active.isOpen()) return false;
  if (c.rop2.menuLoading || !snapForShow || snapForShow.error) return false;
  if (snapForShow.wait !== null) return false;
  if ((snapForShow.queue?.length ?? 0) !== 0) return false;
  return (c.rop2.session?.funcQueue?.length ?? 0) === 0;
}

/**
 * S18-02: one admitted native frame = Process + Render + flush, then
 * MyTimer_setTimerAfterPaint @ 0x68b64 re-arms the one-shot timer.
 * @param {any} c
 * @param {number} nowMs
 * @returns {Promise<boolean>}
 */
async function rop2FrameOwnerOnce(c, nowMs) {
  const rop2 = c.rop2;
  if (c.state.frame.busy || !c.gate.isCurrent(c.token)) return false;
  if (rop2?.runLandingInFlight === true) return false;
  const frameVisGen = typeof rop2?.visibilityGen === 'number' ? rop2.visibilityGen : c.state.frame.visibilityGen;
  let now = nowMs;
  try {
    now = resumeRop2ShowOnFrame(c, now);
    // MIDASKernelManager::timerLoop @ 0x80a98-@ 0x80aa4: unsigned now+10 >
    // deadline (strict) admits the timer up to 9 ms early.
    if (!(now + 10 > c.state.frame.due)) return false;
    c.state.frame.busy = true;
    if (c.state.frame.resumeInputHeld) {
      // S23-R4-02: keys arriving during the resumed frame task queue on
      // GLSurfaceView and reach the post-frame owner.
      c.state.frame.resumeInputHeld = false;
      c.state.frame.resumeFrameActive = true;
    }
    await runRop2AdmittedFrame(c, frameVisGen);
    return true;
  } finally {
    finishRop2FrameOwner(c, frameVisGen);
  }
}

/**
 * timerCB @ 0x68c60 Process/Render/flush/after-paint body for one admitted
 * frame.
 * @param {any} c
 * @param {number} frameVisGen
 * @returns {Promise<void>}
 */
async function runRop2AdmittedFrame(c, frameVisGen) {
  const rop2 = c.rop2;
  // timerCB @ 0x68c60 calls MC_knlCurrentTime at 0x68c68 and stores that sample
  // in _mTimer[0] (@ 0x68c7c) instead of reusing the kernel admission sample.
  const frameStart = readRop2WallMs(c);
  c.state.frame.due = 0;
  let period = getRoP2FrameSliceMs();
  const elapsed = c.state.frame.lastSample > 0 ? Math.max(0, frameStart - c.state.frame.lastSample) : period;
  c.state.frame.lastSample = frameStart;
  if (rop2) rop2.frameSampleAt = frameStart;
  c.rop2GameSlice._deferTimerBgmCheck = true;
  let sliceRan = false;
  try {
    sliceRan = c.rop2GameSlice(elapsed) !== false;
  } finally {
    c.rop2GameSlice._deferTimerBgmCheck = false;
  }
  if (rop2) rop2.frameSampleAt = 0;
  await ensureRop2OptOverlayArt(c);
  c.rop2PaintFrame({ scheduled: true });
  // "flush": the room render chain must finish before the next timer is armed.
  await c.state.frame.repaintChain.catch(() => null);
  // P2-G02: the painted frame (schedule paint + room repaint) has now
  // committed, so a deferred S21-11 retire-tick 'idle' may publish.
  if (!syncRop2ScenePaintRetry(c)) flushDeferredRetireIdlePublish(c);
  await c.state.frame.menuTailPending;
  if (frameVisGen !== (typeof rop2?.visibilityGen === 'number' ? rop2.visibilityGen : c.state.frame.visibilityGen)) {
    if (c.state.frame.appHidden || !framePatchFlag(c, 'ROP2-B22', 'nativeResumeApp:present-on-vis-change', { frameVisGen })) {
      // ORIGINAL-BUG P2-S21-R4-09: the native mutex preserves the blank resume texture.
      return;
    }
  }
  // S22-01: the native flushes the completed screen texture every timerCB.
  c.renderer.present?.();
  if (c.state.frame.appHidden) {
    c.state.frame.due = 0;
    c.state.frame.lastSample = 0;
    return;
  }
  if (sliceRan) {
    try { c.state.session.host.audio.handle({ type: 'bgmCheck' }); } catch { /* expected: reducer */ }
  }
  period = getRoP2FrameSliceMs();
  // ORIGINAL-BUG P2-S18-R3-07: a system-clock rollback during a frame is kept.
  const after = readRop2WallMs(c);
  const delayMs = Math.max(10, period - clampFrameWallDelta(c, after - frameStart, 'MyTimer_setTimerAfterPaint:clamp-negative-wall-delta'));
  // CUSTOM_extSetTimer @ 0x23774 tail-calls MC_knlSetTimer, which reads
  // currentTime a SECOND time at 0x79bb4 and stores `second_sample + delay`.
  const armAt = readRop2WallMs(c);
  c.state.frame.due = armAt + delayMs;
  const afterClamped = Number.isFinite(after - frameStart) && Math.trunc(after - frameStart) < 0;
  if (Number.isFinite(armAt) && (afterClamped ? c.patchPolicy?.isEnabled?.('ROP2-B24')
    : (armAt < frameStart && framePatchFlag(c, 'ROP2-B24', 'MC_knlSetTimer:align-rollback-sample', { armAt, frameStart })))) {
    c.state.frame.lastSample = armAt;
  }
  drainRop2MiniPending(c, false);
}

/**
 * S21-24: bring the title OptMenu art resident after the first scheduled frame.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function ensureRop2OptOverlayArt(c) {
  const overlay = c.state.menu.optOverlay;
  if (!overlay || overlay.activationFramePending || overlay.ready) return;
  try {
    await c.ensureRoP2MenuArt();
    if (c.state.menu.optOverlay) c.state.menu.optOverlay.ready = true;
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2TitleError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @param {boolean} swallow
 * @returns {void}
 */
function drainRop2MiniPending(c, swallow) {
  const drain = c.rop2.miniPendingDrain;
  if (!drain) return;
  c.rop2.miniPendingDrain = null;
  if (swallow) {
    try { drain(); } catch { /* expected: best effort */ }
    return;
  }
  drain();
}

/**
 * The frame-owner epilogue (busy latch, pending drain, title tail, resume gate).
 * @param {any} c
 * @param {number} frameVisGen
 * @returns {void}
 */
function finishRop2FrameOwner(c, frameVisGen) {
  const rop2 = c.rop2;
  c.state.frame.busy = false;
  drainRop2MiniPending(c, true);
  if (rop2) rop2.frameSampleAt = 0;
  // S07-10: NativeBridge_frame dispatches pending MTX_Result_CB(0) after
  // guest timerLoop, preserving any armed rop2FrameDue.
  c.state.session.host?.title?.flushHostFrameTail?.();
  const finalVisGen = typeof rop2?.visibilityGen === 'number' ? rop2.visibilityGen : c.state.frame.visibilityGen;
  if (frameVisGen === finalVisGen && !c.state.frame.appHidden) {
    rop2ResumeInputFrameDone(c);
  }
}

/**
 * S18-02 one-shot timer pump (the rAF callback).
 * @param {any} c
 * @returns {void}
 */
function rop2Pump(c) {
  c.state.frame.pumpRaf = 0;
  if (!c.gate.isCurrent(c.token)) return; // a stale boot's pump dies with its token
  if (c.state.frame.appHidden) {
    // [p2-F1] GameFrame_TimerPause/PlaytimePause(1): a backgrounded app
    // advances NOTHING; rop2OnAppShow restarts the pump and re-anchors.
    return;
  }
  try {
    // S18-18 / ORIGINAL-BUG P2-S18-18: a backward system-clock correction
    // freezes the native frame timer until wall time reaches the deadline.
    const now = readRop2WallMs(c);
    if (c.state.frame.lastSample > 0 && now < c.state.frame.lastSample && c.state.frame.due > 0) {
      if (framePatchFlag(c, 'ROP2-B24', 'MIDASKernelManager_timerLoop:reset-negative-deadline', {
        now, due: c.state.frame.due, lastSample: c.state.frame.lastSample,
      })) {
        c.state.frame.due = now + Math.min(getRoP2FrameSliceMs(), Math.max(10, c.state.frame.due - c.state.frame.lastSample));
        c.state.frame.lastSample = now;
      }
    }
    if (!c.state.frame.busy) {
      const resumePending = c.state.frame.resumeShowPending || Boolean(c.rop2?.resumeShowPending);
      if (!resumePending && c.state.frame.due === 0) {
        // S07-01: MyTimer_setTimer @ 0x68c04 arms an unset timer for +10 ms.
        c.state.frame.due = now + 10;
        c.state.frame.lastSample = now;
      }
      void rop2FrameOwnerOnce(c, now).catch((error) => {
        c.canvas.dataset.rop2HostError = String(error?.message ?? error);
      });
    }
  } catch (/** @type {any} */ error) {
    // A seam MISSING throw must never kill the frame loop: publish it.
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
  if (!c.state.frame.appHidden && c.gate.isCurrent(c.token)
    && typeof requestAnimationFrame === 'function') {
    c.state.frame.pumpRaf = requestAnimationFrame(() => rop2Pump(c)) || 0;
  }
}

/**
 * ORIGINAL-BUG P2-S21-V01: the Android bridge drops key UPs while paused and
 * GameFrame_HideNotify @ 0x43158 never clears _iKeyCode.
 * @param {any} c
 * @returns {void}
 */
function releaseRop2HeldKeyAtHide(c) {
  if (!c.patchPolicy?.isEnabled('ROP2-B12')) return;
  try {
    const latch = c.state.input.keyLatch;
    if (!latch || latch.code === ROP2_NOKEY) return;
    c.patchPolicy.patchFired({ id: 'ROP2-B12', site: 'GameFrame_HideNotify:release-held-key', detail: { code: latch.code } });
    rop2GameFrameKeyReleased(latch, /** @type {any} */ ({ forceClear: true, policy: c.patchPolicy }));
  } catch { /* expected: isolated harness evaluates without a live latch */ }
}

/**
 * @param {any} c
 * @param {number} rawMs
 * @param {string} site
 * @param {string} id
 * @returns {number}
 */
function clampRop2HideDelta(c, rawMs, site, id = 'ROP2-B24') {
  const floored = Math.floor(rawMs);
  return floored < 0 && framePatchFlag(c, id, site, { rawDeltaMs: floored }) ? 0 : floored;
}

/**
 * @param {any} c
 * @param {number} startMs
 * @param {number} hideNow
 * @param {string} site
 * @returns {number}
 */
function readRop2HideSpan(c, startMs, hideNow, site) {
  return startMs > 0 ? clampRop2HideDelta(c, hideNow - startMs, site) : 0;
}

/**
 * S14-02: the deferred hide body for a minigame still mounting.
 * @param {any} c
 * @returns {void}
 */
function runRop2DeferredMiniHideExec(c) {
  const rop2 = c.rop2;
  c.state.frame.visibilityGen += 1;
  if (rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
  const execNow = readRop2WallMs(c);
  const deferredStart = rop2.gameplayResumeAt > 0
    ? rop2.gameplayResumeAt
    : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
  const deferredFracMs = readRop2HideSpan(c, deferredStart, execNow, 'MiniGame_HideNotify:clamp-negative-deferred-delta');
  if (deferredFracMs !== 0) {
    if (!rop2.playtimePaused) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, deferredFracMs); } catch { /* expected: session not ready */ }
    }
    try { c.rop2VmFn('accrueChapterTime').call(rop2.session, deferredFracMs); } catch { /* expected: session not ready */ }
  }
  rop2.playtimePaused = true;
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  rop2.lastClockSampleAt = 0;
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
  c.state.mini.hiddenAt = execNow;
  c.state.frame.eventHiddenAt = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
  c.state.frame.resumeAudioPending = false;
  if (rop2) rop2.resumeAudioPending = false;
  try { c.state.session.host.audio.suspend(); } catch { /* expected: adapter best-effort */ }
  if (!framePatchFlag(c, 'ROP2-B22', 'nativePauseApp:preserve-lcd-texture', { deferred: true })) {
    try { c.renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function queueRop2DeferredMiniHide(c) {
  const rop2 = c.rop2;
  const hideNow = readRop2WallMs(c);
  c.state.frame.eventHiddenAt = hideNow;
  rop2.miniMountHideAt = hideNow;
  (rop2.miniLoadInputs ??= []).push({
    kind: 'hide',
    requestedAt: hideNow,
    exec: () => runRop2DeferredMiniHideExec(c),
  });
  c.state.frame.appHidden = true;
  rop2.appHidden = true;
  c.state.mini.hiddenAt = null;
  c.state.frame.eventHiddenAt = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
  c.canvas.dataset.rop2Hidden = '1';
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function enterRop2HideResumePending(c) {
  const rop2 = c.rop2;
  const resumePending = c.state.frame.resumeShowPending || Boolean(rop2?.resumeShowPending);
  if (!resumePending) return false;
  c.state.frame.visibilityGen += 1;
  if (rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
  c.rop2FlushDeferredInputs?.();
  try { rop2TakeTouchPoint(c.state.input.keyLatch); } catch { /* expected: best effort */ }
  c.state.frame.appHidden = true;
  if (rop2) rop2.appHidden = true;
  c.canvas.dataset.rop2Hidden = '1';
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function cancelRop2PumpAtHide(c) {
  if (!c.state.frame.pumpRaf) return;
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(c.state.frame.pumpRaf);
  c.state.frame.pumpRaf = 0;
}

/**
 * MiniGame_HideNotify ctx-clock bank.
 * @param {any} c
 * @param {{ hideNow: number, activeFracMs: number }} clocks
 * @returns {void}
 */
function bankRop2HiddenMiniOnHide(c, clocks) {
  const rop2 = c.rop2;
  const mini = c.state.mini.active;
  const hasTimer = Boolean(mini?.state?.timer);
  if (rop2?.miniCtxWallAt != null) {
    // P2L9-INT-01: consume the pending ctx wall anchor once.
    if (hasTimer) mini.clockMs += clampRop2HideDelta(c, clocks.hideNow - rop2.miniCtxWallAt, 'MiniGame_HideNotify:clamp-negative-ctx-wall');
    rop2.miniCtxWallAt = null;
  } else if (clocks.activeFracMs !== 0 && hasTimer && mini.slices > 0) {
    mini.clockMs += clocks.activeFracMs;
  }
  if (clocks.activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused) {
    try { c.rop2VmFn('accruePlayTime').call(rop2.session, clocks.activeFracMs); } catch { /* expected: session not ready */ }
  }
  rop2.playtimePaused = true;
  // GameFrame_HideNotify @ 0x43158 -> GameFrame_TimerPause(1) @ 0x43170
  // samples its own clock at 0x43104 independently from playtime at 0x42fd4.
  const miniChapFracMs = computeRop2MiniChapFracMs(c, readRop2WallMs(c), clocks.activeFracMs);
  try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* expected: session not ready */ }
  if (miniChapFracMs !== 0) {
    try { c.rop2VmFn('accrueChapterTime').call(rop2.session, miniChapFracMs); } catch { /* expected: session not ready */ }
  }
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {number} timerPauseNow
 * @param {number} activeFracMs
 * @returns {number}
 */
function computeRop2MiniChapFracMs(c, timerPauseNow, activeFracMs) {
  const session = c.rop2.session;
  const precharged = session?._roomTimerRenderPrechargedMs ?? 0;
  if (precharged > 0 && typeof session?._frameHeadAt === 'number' && session._frameHeadAt > 0) {
    return clampRop2HideDelta(c, timerPauseNow - session._frameHeadAt, 'MiniGame_HideNotify:clamp-negative-chapter-head') - precharged;
  }
  const start = c.rop2.chapterClockSampleAt > 0
    ? c.rop2.chapterClockSampleAt
    : (c.rop2.gameplayResumeAt > 0 ? c.rop2.gameplayResumeAt : Math.max(0, timerPauseNow - activeFracMs));
  let frac = start > 0 ? clampRop2HideDelta(c, timerPauseNow - start, 'MiniGame_HideNotify:clamp-negative-chapter') : 0;
  if (precharged > 0) frac -= precharged;
  return frac;
}

/**
 * S02-01: the EventMgr hide callbacks never pause STimer/_lPlayTime/chapter.
 * @param {any} c
 * @param {{ hideSnap: any, canAccruePlay: boolean, selFracMs: number, chapFracMs: number, activeFracMs: number }} ctx
 * @returns {void}
 */
function accrueRop2HiddenEventFractions(c, ctx) {
  const { hideSnap, canAccruePlay, selFracMs, chapFracMs, activeFracMs } = ctx;
  const loaderReturn = hideSnap.wait === 'loader'
    && (hideSnap.pendingLoader?.kind ?? c.rop2.session?.pendingLoader?.kind) === 5;
  const goModalPaused = hideSnap.wait === 'gameover'
    && Boolean(c.state.session.host?.gameover?.status()?.playtimePaused);
  try {
    if (hideSnap.wait === 'select' && selFracMs !== 0) {
      c.rop2.session.advanceSelectClock(selFracMs, { commit: false });
    }
    if (canAccruePlay && !goModalPaused && !loaderReturn) {
      c.rop2VmFn('accruePlayTime').call(c.rop2.session, activeFracMs);
    }
    if (chapFracMs !== 0 && !c.rop2.session?.entrySettle) {
      c.rop2VmFn('accrueChapterTime').call(c.rop2.session, chapFracMs);
    }
  } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {any} hideSnap
 * @param {any} clocks
 * @returns {void}
 */
function bankRop2HiddenMiniOrEventOnHide(c, hideSnap, clocks) {
  const rop2 = c.rop2;
  if (hideSnap.wait === 'minigame') {
    if (clocks.activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, clocks.activeFracMs); } catch { /* expected: session not ready */ }
    }
    return;
  }
  const eventActive = rop2.collSaveBusy === true || hideSnap.wait !== null
    || (hideSnap.queue?.length ?? 0) > 0 || (rop2.session?.funcQueue?.length ?? 0) > 0;
  if (!eventActive) return;
  const canAccruePlay = clocks.activeFracMs !== 0 && !rop2.playtimePaused
    && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
  accrueRop2HiddenEventFractions(c, {
    hideSnap, canAccruePlay, selFracMs: clocks.selFracMs, chapFracMs: clocks.chapFracMs,
    activeFracMs: clocks.activeFracMs,
  });
}

/**
 * @param {any} c
 * @param {{ activeFracMs: number, hideNow: number }} clocks
 * @returns {void}
 */
function bankRop2IdleGameFrameOnHide(c, clocks) {
  const rop2 = c.rop2;
  if (!rop2.session?.entrySettle) {
    if (clocks.activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, clocks.activeFracMs); } catch { /* expected: session not ready */ }
    }
    const timerPauseNow = readRop2WallMs(c);
    const idleChapFracMs = c.rop2.chapterClockSampleAt > 0
      ? clampRop2HideDelta(c, timerPauseNow - c.rop2.chapterClockSampleAt, 'GameFrame_HideNotify:clamp-negative-idle-chapter') : 0;
    if (idleChapFracMs !== 0) {
      try { c.rop2VmFn('accrueChapterTime').call(rop2.session, idleChapFracMs); } catch { /* expected: session not ready */ }
    }
  }
  rop2.playtimePaused = true;
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {any} clocks
 * @returns {void}
 */
function bankRop2HiddenGameFrameOnHide(c, clocks) {
  const rop2 = c.rop2;
  let hideSnap = null;
  try { hideSnap = rop2.session.snapshot(); } catch { hideSnap = null; }
  const gameFrameIdle = rop2.collSaveBusy !== true && !!hideSnap && !hideSnap.error && hideSnap.wait === null
    && (hideSnap.queue?.length ?? 0) === 0
    && (rop2.session?.funcQueue?.length ?? 0) === 0;
  if (gameFrameIdle) {
    bankRop2IdleGameFrameOnHide(c, clocks);
    return;
  }
  if (hideSnap && !hideSnap.error) bankRop2HiddenMiniOrEventOnHide(c, hideSnap, clocks);
}

/**
 * The game-started hide branch (mini / quick menu / menu / game frame).
 * @param {any} c
 * @param {{ activeStart: number, hideNow: number, selFracMs: number, chapFracMs: number }} clocks
 * @returns {void}
 */
function bankRop2StartedHide(c, clocks) {
  const rop2 = c.rop2;
  const { activeStart, hideNow, selFracMs, chapFracMs } = clocks;
  const activeFracMs = readRop2HideSpan(c, activeStart, hideNow, 'GameFrame_HideNotify:clamp-negative-playtime');
  const mini = c.state.mini.active;
  if (mini && !mini.artPending) {
    bankRop2HiddenMiniOnHide(c, { activeFracMs, hideNow });
    return;
  }
  if (mini || c.state.save.worldSaveStep !== 0) return;
  if (c.state.qm.active?.open) {
    accrueRop2HideActivePlaytime(c, activeFracMs);
    return;
  }
  if (c.state.menu.active.isOpen() || rop2.menuLoading) {
    bankRop2HiddenMenuPlaytime(c, activeFracMs);
    return;
  }
  bankRop2HiddenGameFrameOnHide(c, { activeFracMs, hideNow, selFracMs, chapFracMs });
}

/**
 * @param {any} c
 * @param {number} activeFracMs
 * @returns {void}
 */
function accrueRop2HideActivePlaytime(c, activeFracMs) {
  const rop2 = c.rop2;
  if (activeFracMs === 0 || rop2.playtimePaused || rop2.session?.playTimePaused || rop2.session?.entrySettle) return;
  try { c.rop2VmFn('accruePlayTime').call(rop2.session, activeFracMs); } catch { /* expected: session not ready */ }
}

/**
 * A GameMenu opened by EventMgr over a live choice inherits the running
 * playtime clock; an idle-origin menu keeps its explicit PlaytimePause(1).
 * @param {any} c
 * @param {number} activeFracMs
 * @returns {void}
 */
function bankRop2HiddenMenuPlaytime(c, activeFracMs) {
  const rop2 = c.rop2;
  let menuInherits = false;
  try { menuInherits = c.rop2MenuInheritsPlaytime(); } catch { menuInherits = false; }
  if (!menuInherits) return;
  if (activeFracMs === 0 || rop2.playtimePaused || rop2.session?.playTimePaused || rop2.session?.entrySettle) return;
  c.rop2AccrueInheritedMenuPlaytime(activeFracMs);
}

/**
 * S18-17 / S23-08: NetMenu_HideNotify @ 0x6aae8 -> Network_Error @ 0x693ec ->
 * state 23 immediately; the resume Render draws T_MAINM[35] (@ 0x6bd50).
 * @param {any} c
 * @returns {void}
 */
function cancelRop2NetManageAtHide(c) {
  const overlay = c.state.menu.optOverlay;
  if (overlay?.netmanage?.netState !== 24) return;
  overlay.netmanage = {
    ...overlay.netmanage,
    netState: 23,
    cursor: 1,
    connElapsedMs: 0,
    connAccumMs: 0,
    paintConn: null,
  };
  c.rop2ApplyNetworkCadence(false);
}

/**
 * A GameMenu opened by EventMgr over a live choice inherits the running
 * playtime clock; the hide banks its frame-head precharges in that case only.
 * @param {any} c
 * @returns {boolean}
 */
function readRop2MenuInheritsChoice(c) {
  try { return Boolean(c.state.session.gameStarted && c.rop2MenuInheritsPlaytime()); } catch { return false; }
}

/**
 * Clear the session's frame-head clock precharges unless a live minigame owns
 * them (a mounting minigame keeps its own clock until the deferred hide runs).
 * @param {any} c
 * @returns {void}
 */
function clearRop2PrechargesIfMiniInactive(c) {
  const mini = c.state.mini.active;
  if (mini && !mini.artPending) return;
  try { c.rop2.session?.clearHostClockPrecharges?.(); } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {number} hideNow
 * @param {boolean} menuInheritsChoice
 * @returns {void}
 */
function settleRop2ClockAnchorsAtHide(c, hideNow, menuInheritsChoice) {
  c.rop2.gameplayResumeAt = 0;
  c.rop2.resumeShowArmed = false;
  c.rop2.lastClockSampleAt = 0;
  c.rop2.selectClockSampleAt = 0;
  c.rop2.chapterClockSampleAt = 0;
  if (menuInheritsChoice) clearRop2PrechargesIfMiniInactive(c);
  try { c.rop2.session?.clearRoomTimerRenderPrecharge?.(); } catch { /* expected: session not ready */ }
  c.state.frame.appHidden = true;
  c.rop2.appHidden = true;
  c.state.mini.hiddenAt = hideNow; // [P2-TC-02] the ctx clock keeps accruing
  c.rop2.miniCtxWallAt = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
}

/**
 * The pack-2 lifecycle hide owner (MainFrame_HideNotify @ 0x5c0a8).
 * @param {any} c
 * @returns {void}
 */
function rop2OnAppHide(c) {
  if (!c.gate.isCurrent(c.token) || c.state.frame.appHidden) return;
  if (beginRop2Hide(c)) return;
  c.state.frame.visibilityGen += 1;
  if (c.rop2) c.rop2.visibilityGen = (c.rop2.visibilityGen ?? 0) + 1;
  // S18-R4-08: GameFrame_HideNotify @ 0x43158 calls SM_StopSound @ 0x4315c
  // FIRST, before PlaytimePause(1) @ 0x43164 and TimerPause(1) @ 0x43170.
  try { c.state.session.host.audio.suspend(); } catch { /* expected: adapter best-effort */ }
  const hideNow = readRop2WallMs(c);
  c.state.frame.eventHiddenAt = hideNow;
  const fracts = readRop2HideFractions(c, hideNow);
  const menuInheritsChoice = readRop2MenuInheritsChoice(c);
  if (!menuInheritsChoice) clearRop2PrechargesIfMiniInactive(c);
  if (c.state.session.gameStarted) {
    bankRop2StartedHide(c, { activeStart: fracts.activeStart, hideNow, selFracMs: fracts.selFracMs, chapFracMs: fracts.chapFracMs });
  }
  settleRop2ClockAnchorsAtHide(c, hideNow, menuInheritsChoice);
  finalizeRop2Hide(c);
}

/**
 * @param {any} c
 * @returns {boolean} true when the hide was fully handled early
 */
function beginRop2Hide(c) {
  cancelRop2PumpAtHide(c);
  releaseRop2HeldKeyAtHide(c);
  c.state.input.hostBoundary?.flush(); // 198 @ 0x3d1a4: touch UPs precede pause
  if (enterRop2HideResumePending(c)) return true;
  c.state.frame.resumeShowPending = false;
  if (c.rop2) c.rop2.resumeShowPending = false;
  // NetMenu_HideNotify @ 0x6aae8 (S23-11): an outstanding request errors now.
  try { c.state.session.host.title.hideNotify?.(); } catch { /* expected: adapter best-effort */ }
  const rop2 = c.rop2;
  if (!c.state.session.gameStarted || c.state.mini.active || !rop2.miniMounting) return false;
  queueRop2DeferredMiniHide(c);
  return true;
}

/**
 * @param {any} c
 * @param {number} hideNow
 * @returns {{ activeStart: number, selFracMs: number, chapFracMs: number }}
 */
function readRop2HideFractions(c, hideNow) {
  const rop2 = c.rop2;
  const activeStart = rop2.gameplayResumeAt > 0
    ? rop2.gameplayResumeAt
    : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
  const selStart = rop2.selectClockSampleAt > 0 ? rop2.selectClockSampleAt : activeStart;
  const selFracMs = readRop2HideSpan(c, selStart, hideNow, 'GameFrame_HideNotify:clamp-negative-select');
  const chapStart = rop2.chapterClockSampleAt > 0
    ? rop2.chapterClockSampleAt
    : (rop2.gameplayResumeAt > 0 ? rop2.gameplayResumeAt : activeStart);
  const chapFracMs = readRop2HideSpan(c, chapStart, hideNow, 'GameFrame_HideNotify:clamp-negative-chapter');
  return { activeStart, selFracMs, chapFracMs };
}

/**
 * @param {any} c
 * @returns {void}
 */
function finalizeRop2Hide(c) {
  // S18-17 / S23-08 / S08-07 NetMenu_HideNotify.
  try { c.state.session.host.title.networkHide?.(); } catch { /* expected: adapter best-effort */ }
  try { c.state.menu.active.networkHide?.(); } catch { /* expected: menu not initialised yet */ }
  cancelRop2NetManageAtHide(c);
  c.state.frame.resumeAudioPending = false;
  if (c.rop2) c.rop2.resumeAudioPending = false;
  // ORIGINAL-BUG P2-S22-R3-05: mirrors nativePauseApp 0x7cf58 deleting the
  // LCD texture; the presenter drops its retained frame here.
  if (!framePatchFlag(c, 'ROP2-B22', 'nativePauseApp:preserve-lcd-texture')) {
    try { c.renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
  }
  c.canvas.dataset.rop2Hidden = '1';
}

/**
 * ORIGINAL-BUG P2-S22-R3-05: nativeResumeApp 0x7cfa4 recreates the LCD
 * texture with NULL data and draws it before the first post-show timerCB.
 * @param {any} c
 * @returns {void}
 */
function maybeInvalidateShowLcd(c) {
  const preserve = c.patchPolicy
    ? applyRoP2Patch(c.patchPolicy, 'ROP2-B22', 'nativeResumeApp:preserve-lcd-texture')
    : false;
  if (preserve) return;
  try { c.renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
}

/**
 * S23-04: resumeGuestForActivity leaves guestPaused set; the first resumed GL
 * frame is the first point keys can be delivered.
 * @param {any} c
 * @returns {void}
 */
function markRop2ResumeInputHeld(c) {
  c.state.frame.resumeInputHeld = true;
  c.state.frame.resumeFrameActive = false;
  c.rop2.appHidden = false;
  c.canvas.dataset.rop2Hidden = '0';
}

/**
 * A hide during the minigame art mount parks the common show body for the
 * next host frame (resumeGuestForActivity @ 0x3d224 does not run ShowNotify).
 * @param {any} c
 * @returns {boolean}
 */
function queueRop2DeferredMiniShow(c) {
  const rop2 = c.rop2;
  if (!(c.state.session.gameStarted && !c.state.mini.active && rop2.miniMounting
    && Number.isFinite(rop2.miniMountHideAt))) return false;
  rop2.miniMountHideAt = null;
  const requestedAt = readRop2WallMs(c);
  (rop2.miniLoadInputs ??= []).push({
    kind: 'show',
    requestedAt,
    exec: () => {
      c.state.frame.visibilityGen += 1;
      if (rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
      c.state.frame.resumeShowPending = true;
      if (rop2) rop2.resumeShowPending = true;
    },
  });
  c.state.mini.hiddenAt = null;
  c.state.frame.eventHiddenAt = null;
  restartRop2Pump(c);
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function restartRop2Pump(c) {
  if (typeof requestAnimationFrame !== 'function' || c.state.frame.pumpRaf) return;
  c.state.frame.pumpRaf = requestAnimationFrame(() => rop2Pump(c)) || 0;
}

/**
 * The pack-2 lifecycle show owner (MainFrame_ShowNotify @ 0x5c048).
 * @param {any} c
 * @returns {void}
 */
function rop2OnAppShow(c) {
  if (!c.gate.isCurrent(c.token) || !c.state.frame.appHidden) return;
  c.state.frame.appHidden = false;
  maybeInvalidateShowLcd(c);
  markRop2ResumeInputHeld(c);
  if (queueRop2DeferredMiniShow(c)) return;
  c.state.frame.visibilityGen += 1;
  if (c.rop2) c.rop2.visibilityGen = (c.rop2.visibilityGen ?? 0) + 1;
  c.state.frame.resumeShowPending = true;
  if (c.rop2) c.rop2.resumeShowPending = true;
  restartRop2Pump(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop2VisibilityRoute(c) {
  if (typeof document === 'undefined' || document.hidden) rop2OnAppHide(c);
  else rop2OnAppShow(c);
}

/**
 * Bind the pack-2 lifecycle set on `document`/`window`, plus the inspect-only
 * `#rop2-start` new-game button. All listeners ride `c.sessionSignal`.
 * @param {any} c
 * @returns {any[]} the bound [event, handler] pairs
 */
function bindRop2DocumentLifecycle(c) {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return [];
  const lifecycle = [
    ['visibilitychange', () => rop2VisibilityRoute(c)],
    ['pagehide', () => rop2OnAppHide(c)],
    ['pageshow', () => rop2OnAppShow(c)],
  ];
  for (const [evt, fn] of lifecycle) {
    try { document.addEventListener(/** @type {any} */ (evt), /** @type {any} */ (fn), { signal: c.sessionSignal }); } catch { /* expected: non-DOM harness */ }
  }
  return lifecycle;
}

/**
 * @param {any} c
 * @returns {void}
 */
function bindRop2WindowLifecycle(c) {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  try {
    window.addEventListener('blur', () => {
      if (shouldSkipVisibleBlurForFocusLoss(2, typeof document !== 'undefined' ? document : null)) return;
      rop2OnAppHide(c);
    }, { signal: c.sessionSignal });
    window.addEventListener('focus', () => rop2OnAppShow(c), { signal: c.sessionSignal });
    window.addEventListener('pagehide', () => rop2OnAppHide(c), { signal: c.sessionSignal });
    window.addEventListener('pageshow', () => rop2OnAppShow(c), { signal: c.sessionSignal });
  } catch { /* expected: non-DOM harness */ }
}

/**
 * @param {any} c
 * @returns {void}
 */
function bindRop2StartButton(c) {
  if (!c.INSPECT) return;
  const begin = typeof c.mkButton === 'function'
    ? c.mkButton('rop2-start', 'newgame', '새 게임')
    : null;
  if (!begin || typeof begin.addEventListener !== 'function') return;
  begin.addEventListener('click', () => {
    if (begin.dataset.started) return;
    begin.dataset.started = '1';
    void c.startRop2Run('new');
  }, { signal: c.sessionSignal });
}

/**
 * Install the frame-loop lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2FrameLoopHost(c) {
  const api = {
    rop2InputLive: () => rop2InputLive(c),
    rop2ResumeInputFrameDone: () => rop2ResumeInputFrameDone(c),
    rop2RepaintAfterTap: () => rop2RepaintAfterTap(c),
    rop2RepaintScheduled: () => rop2RepaintScheduled(c),
    rop2ApplyNetworkCadence: /** @param {any} on */ (on) => rop2ApplyNetworkCadence(on),
    rop2GameSlice: /** @param {any} frameElapsedMs */ (frameElapsedMs) => runRop2GameSlice(c, frameElapsedMs),
    syncRop2SurfaceTransitions: () => syncRop2SurfaceTransitions(c),
    rop2PaintFrame: /** @param {any} opts */ (opts) => rop2PaintFrame(c, opts),
    paintRop2Overlays: () => paintRop2Overlays(c),
    paintRop2SceneRetryPopup: /** @param {any} opts */ (opts) => paintRop2SceneRetryPopup(c, opts),
    ensureRop2TimerArt: () => ensureRop2TimerArt(c),
    paintRop2RoomTimerHud: /** @param {any} gameFrameOwnerOverride */ (gameFrameOwnerOverride) => paintRop2RoomTimerHud(c, gameFrameOwnerOverride),
    paintRop2WorldSavePopupHud: () => paintRop2WorldSavePopupHud(c),
    rop2FoldSelectTimerWall: /** @param {any} via */ (via) => rop2FoldSelectTimerWall(c, via),
    rop2FrameOwnerOnce: /** @param {any} nowMs */ (nowMs) => rop2FrameOwnerOnce(c, nowMs),
    rop2Pump: () => rop2Pump(c),
    rop2OnAppHide: () => rop2OnAppHide(c),
    rop2OnAppShow: () => rop2OnAppShow(c),
    rop2VisibilityRoute: () => rop2VisibilityRoute(c),
    installRop2LifecycleListeners: () => installRop2LifecycleListeners(c),
    rop2RunPreKeyFirstDrawRescan: /** @param {any} animSnap @param {any} eventFrameDrained */ (animSnap, eventFrameDrained) => runRop2PreKeyFirstDrawRescan(c, animSnap, eventFrameDrained),
  };
  Object.assign(c, api);
  return api;
}

/**
 * Bind every lifecycle listener once per boot.
 * @param {any} c
 * @returns {any[]}
 */
function installRop2LifecycleListeners(c) {
  const lifecycle = bindRop2DocumentLifecycle(c);
  c.rop2Lifecycle = lifecycle;
  bindRop2WindowLifecycle(c);
  bindRop2StartButton(c);
  return lifecycle;
}

export { rop2InputLive, rop2ResumeInputFrameDone, rop2RepaintAfterTap, rop2RepaintScheduled, rop2ApplyNetworkCadence };
export { rop2PaintFrame, paintRop2Overlays, paintRop2SceneRetryPopup, ensureRop2TimerArt, paintRop2RoomTimerHud, paintRop2WorldSavePopupHud };
export { rop2FoldSelectTimerWall, rop2FrameOwnerOnce, rop2Pump, rop2OnAppHide, rop2OnAppShow, rop2VisibilityRoute, installRop2LifecycleListeners };
export { accrueRop2HiddenMiniClockAtShow, accrueRop2HiddenEventClockAtShow };
