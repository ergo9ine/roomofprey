// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) host frame loop lane.
 *
 * Owns the single rAF pump (`timerCB` @0x7ea48 shape): the frame clock
 * sampling, the one-shot kernel deadline, the per-delivery Process/Render
 * slice dispatch (`rop3GameSlice`), the scheduled element repaint
 * (`rop3PaintFrame`), the hide/show lifecycle clocks, the mission-pop toast
 * tail and the app visibility/focus listeners.
 *
 * Extracted additively from `src/packs/rop3/index.js` lines 6574-8700 and
 * 10120-10360. The committed host state lives in `c.state` (see `host/state.js`);
 * `c.state.frame.*` carries every former closure `let` (pump/repaint flags,
 * play clock, mission pop queue, hidden-wall anchors), `c.state.session.host`
 * is the adapter set, `c.state.session.sessionObj` is the host session seam,
 * and `c.rop3` is the boot domain object (`session` = the live
 * `RoP3GameSession`). Every cross-lane owner is called dynamically on `c` so a
 * test harness can install stubs after this factory runs.
 *
 * Every ARM `@0x...` provenance comment, `ORIGINAL-BUG` note and
 * `canvas.dataset.rop3*` key is preserved verbatim. There are no imports from
 * `../index.js` or from sibling lane modules.
 */

import { applyRoP3Patch } from '../domain/patches/policy.js';
import {
  playtimeAdvanceRoP3, playtimePauseRoP3, pushRoP3MissionPop, stepRoP3MissionPop,
} from '../domain/saves.js';
import { miniPauseTimer, POPUP as ROP3_MG_POPUP } from '../domain/minigames/index.js';
import { isMovingPaperMot, rop3HelpPageScroll } from '../presentation/render/menu.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../presentation/render/mission-popup.js';
import { nbTimeLineKey, nbTimeLineRelease } from '../presentation/render/notebook.js';
import { ROP3_OPTION_SPEED } from '../presentation/render/option-menu.js';
import {
  getCharName, getKeywordSubect, getMissionTitle, getRoP3ItemName, getProfileSubect,
} from '../domain/data/catalogs.js';
import { clampRoP3ClockDelta, readRop3MonotonicMs, readRop3WallMs } from './state.js';

/** In-game leaves whose Process phase steps the notebook key hold. */
const ROP3_NB_LEAF_KINDS = Object.freeze(['char', 'keyword', 'timeline']);

/**
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
function recordHostError(c, error) {
  c.canvas.dataset.rop3HostError = String((/** @type {any} */ (error))?.message ?? error);
}

// [S18-07] MC_knlCurrentTime @0x9a78c is ftime's signed SECONDS*1000 +
// integer milliseconds (the shipped bridge resolves it to CLOCK_REALTIME);
// it is not rAF/performance.now. Pack 3 samples this integer wall clock at
// the native points (frame slices, input latches, pause boundaries) so a
// system time correction moves the countdowns exactly as the APK's do.
// ORIGINAL-BUG P3-S18-07: the original's elapsed-time arithmetic follows
// the non-monotonic wall clock, so a clock correction jumps countdowns.
/**
 * Pack-3 integer wall clock (`MC_knlCurrentTime` 0x9a78c): the injected
 * `c.nowMs` test clock wins, `Date.now()` otherwise.
 * @param {any} c
 * @returns {number}
 */
function wallNow(c) {
  return readRop3WallMs(c);
}

// Monotonic companion used ONLY to measure the between-rAF tail at a pause
// boundary (S18-06). The native pause reads the wall clock; the interval
// since the last pump is the same in either domain, and rAF timestamps
// share performance.now's origin.
/**
 * Monotonic companion used to measure the between-rAF tail at a pause
 * boundary (S18-06).
 * @param {any} c
 * @returns {number}
 */
function monoNow(c) {
  return readRop3MonotonicMs(c);
}

/**
 * Clamp a signed clock delta through the ROP3-B24 policy seam.
 * @param {any} c
 * @param {any} delta
 * @returns {any}
 */
function clampClock(c, delta) {
  return clampRoP3ClockDelta(delta, c.patchPolicy ?? null);
}

/**
 * @param {any} c
 * @returns {any} the adapter set (`saves` / `audio` / `gameover` / `credits`).
 */
function hostOf(c) {
  return c.state.session.host;
}

/**
 * @param {any} c
 * @returns {any} the persistent shell record `{ menu, leaf, collection, titleLeaf, front }`.
 */
function shellOf(c) {
  return c.state.shell.shell;
}

// ---------------------------- frame rate seams ----------------------------

/**
 * MyTimer_setFrameRateDefault 0x7e914 through GameFrame_SetElementFunc
 * 0x503b8: period = 1000 / the configured speed cell.
 * @param {any} c
 * @returns {void}
 */
function rop3SetElementFrameRate(c) {
  const fps = ROP3_OPTION_SPEED[c.rop3OptionCells()[6]] ?? 19;
  const frame = c.state.frame;
  frame.periodMs = Math.trunc(1000 / fps);
  c.canvas.dataset.rop3FramePeriod = String(frame.periodMs);
}

/** [P3-S21-07] GameFrame_SetElementFunc 0x503b8 is the ONE caller of
 *  MyTimer_setFrameRateDefault 0x7e914: the live period keeps the 20 fps
 *  menu timer (0x7e934) through every loader/title/opening event and only
 *  the element-entry notifications switch it to the configured default.
 *  The VM publishes those entries (event completion 0x4bf60/0x4bfc8/
 *  0x4bfd0 and the event-free map load 0x4c480).
 * @param {any} c
 * @returns {void} */
function rop3SyncElementFrameRate(c) {
  if (!c.state.session.gameStarted) return;
  const session = c.rop3.session;
  const seq = session?.elementEnterSeq?.() ?? 0;
  if (seq === (session?._hostElementEnterSeen | 0)) return;
  session._hostElementEnterSeen = seq;
  rop3SetElementFrameRate(c);
}

// ------------------------ hide/show lifecycle clocks ----------------------

/**
 * [rop3-parity-lifecycle] The hide/show callbacks are per ELEMENT
 * (MainFrame_ElementAt 0x6dcb8): while EventMgr owns the frame,
 * EventMgr_OnMsgEvent 0x41f80-0x41fac installs MainFrame_GameHideNotifySM
 * 0x6e568 / GameShowNotifySM 0x6e534, which only stop/replay the sound and
 * never pause a clock. The pausing EventMgr_HideNotify 0x42958 exists but
 * is not installed by the event owner. GameFrame_HideNotify 0x50180 does
 * run the pause trio for the room element.
 * @param {any} c
 * @returns {boolean}
 */
function rop3HideEventOwnsFrame(c) {
  const mini = c.state.mini.active;
  if (mini) return true;
  const leaf = shellOf(c).leaf;
  if (leaf && (leaf.kind === 'item' || leaf.kind === 'minimap')) return true;
  const sess = c.rop3?.session ?? null;
  if (sess && (sess.wait !== null || (sess.funcQueue && sess.funcQueue.length > 0))) return true;
  return false;
}

/**
 * GameFrame_HideNotify 0x5018c-0x5019c load arm: pause playtime while the
 * loader owns the frame.
 * @param {any} c
 * @returns {void}
 */
function pauseHideLoadPlayClock(c) {
  const loading = c.state.session.loadingRes;
  const mini = c.state.mini.active;
  if (!(loading || (mini && mini.loading))) return;
  const clock = c.state.frame.playClock;
  if (clock.paused !== 0) return;
  if (!applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B23', 'index:hideLoadFramePlaytime', {})) return;
  playtimePauseRoP3(clock, c.rop3.session.game, 1);
  c.state.frame.hiddenLoadPlayPaused = true;
}

/**
 * GameFrame_HideNotify 0x50180 pause trio for an event/menu owner.
 * @param {any} c
 * @returns {void}
 */
function pauseHideEventClocks(c) {
  if (!c.state.session.gameStarted) return;
  if (!rop3HideEventOwnsFrame(c)) return;
  const frame = c.state.frame;
  if (frame.playClock.paused !== 0) return;
  if (!applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B23', 'index:hidePauseEventAndMenuClocks', {})) return;
  playtimePauseRoP3(frame.playClock, c.rop3.session.game, 1);
  frame.hiddenEventPlayPaused = true;
  if (c.rop3.session.wait === 'select') {
    try { c.rop3.session.pauseSelectTimer?.(true); } catch { /* expected: select timer seam optional */ }
    frame.hiddenSelectPaused = true;
  }
}

/**
 * MiniGame_TimerPause 0x790f8 at hide.
 * @param {any} c
 * @returns {void}
 */
function pauseHideMiniTimer(c) {
  const mini = c.state.mini.active;
  if (!mini || mini.loading) return;
  if (!mini.state || mini.state.popup !== 'play') return;
  if (!applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B23', 'index:hidePauseMinigameTimer', {})) return;
  mini.state = miniPauseTimer(mini.state, true, mini.clockMs);
  mini.hiddenPausedTimer = true;
}

/**
 * onPauseApp 0x84e18 -> MainFrame_HideNotify 0x6e5f4 pause trio.
 * @param {any} c
 * @returns {void}
 */
function handleRoP3AppHideClocks(c) {
  pauseHideLoadPlayClock(c);
  pauseHideEventClocks(c);
  pauseHideMiniTimer(c);
}

/**
 * MiniGame_TimerSet 0x79180 resume, dropping the hidden interval from the
 * minigame pending bank.
 * @param {any} c
 * @param {number} hiddenGap
 * @returns {void}
 */
function resumeShowMiniTimer(c, hiddenGap) {
  const mini = c.state.mini.active;
  if (!mini || !mini.hiddenPausedTimer) return;
  if (Number.isFinite(hiddenGap) && hiddenGap > 0) {
    const pen = Number.isFinite(mini.wallPendingMs) ? mini.wallPendingMs : 0;
    mini.wallPendingMs = Math.max(0, pen - hiddenGap);
  }
  mini.state = miniPauseTimer(mini.state, false, mini.clockMs);
  mini.hiddenPausedTimer = false;
}

/**
 * GameFrame_ShowNotify 0x50154 unpause trio: playtime and select timers.
 * @param {any} c
 * @param {number} hiddenGap
 * @returns {void}
 */
function resumeShowPlayClocks(c, hiddenGap) {
  const frame = c.state.frame;
  if (frame.hiddenLoadPlayPaused || frame.hiddenEventPlayPaused) {
    if (Number.isFinite(hiddenGap) && hiddenGap > 0) {
      const pen = typeof frame.playWallPendingMs === 'number' ? frame.playWallPendingMs : 0;
      frame.playWallPendingMs = Math.max(0, pen - hiddenGap);
    }
  }
  if (frame.hiddenLoadPlayPaused) {
    playtimePauseRoP3(frame.playClock, c.rop3.session.game, 0);
    frame.hiddenLoadPlayPaused = false;
  }
  if (frame.hiddenEventPlayPaused) {
    playtimePauseRoP3(frame.playClock, c.rop3.session.game, 0);
    frame.hiddenEventPlayPaused = false;
  }
  if (frame.hiddenSelectPaused) {
    try { c.rop3.session.resumeSelectTimer?.(); } catch { /* expected: select timer seam optional */ }
    frame.hiddenSelectPaused = false;
  }
}

/**
 * GameFrame_ShowNotify 0x50154 room clock resume, kept paused under a
 * minigame popup (ROP3-B23).
 * @param {any} c
 * @param {any} sess
 * @returns {void}
 */
function resumeShowRoomTimersIfAllowed(c, sess) {
  const mini = c.state.mini.active;
  if (mini && mini.state && mini.state.popup !== 'play'
    && applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B23', 'index:showKeepMiniPopupPaused', { popup: mini.state.popup })) {
    return;
  }
  try { sess?.pauseRoP3Timers(false); } catch { /* expected: session pause seam optional */ }
}

/**
 * GameFrame_ShowNotify 0x50154 unpause pair.
 * @param {any} c
 * @param {number} hiddenGap
 * @returns {void}
 */
function handleRoP3AppShowClocks(c, hiddenGap) {
  resumeShowMiniTimer(c, hiddenGap);
  resumeShowPlayClocks(c, hiddenGap);
}

// ------------------------ notebook / shell key seams ----------------------

/**
 * [ROP3-B28] A hide/show boundary drops the retained notebook hold.
 * @param {any} c
 * @returns {void}
 */
function clearRop3NotebookHold(c) {
  if (!applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B28', 'index:clearNotebookHold', {})) return;
  c.state.nb.hold = null;
}

/**
 * Closing the pre-game front sheet replays the title BGM (ROP3-B25).
 * @param {any} c
 * @returns {void}
 */
function restoreCloseFrontBgm(c) {
  if (!applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B25', 'index:closeFrontOptMainBgm', {})) return;
  try { hostOf(c).audio.handle({ type: 'title', phase: 'enter' }); } catch { /* expected: audio adapter optional */ }
}

/**
 * [ROP3-B28] Keyword/timeline key release drops a queued shell tap.
 * @param {any} c
 * @returns {void}
 */
function clearNbPendingOnRelease(c) {
  const shell = shellOf(c);
  const nb = shell && shell.leaf ? shell.leaf.nb : null;
  if (!nb || (nb.view !== 'keyword' && nb.view !== 'timeline')) return;
  const pending = c.state.shell.shellPendingTap;
  if (pending && applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B28', 'index:preservePendingTapOnKeyRelease', {})) return;
  c.state.shell.shellPendingTap = null;
}

/**
 * [ROP3-B28] Collection KeywordMenu key release drops a queued collection tap.
 * @param {any} c
 * @returns {void}
 */
function clearCollPendingOnRelease(c) {
  const shell = shellOf(c);
  const cs = shell ? shell.collection : null;
  if (!cs || cs.view !== 'KeywordMenu') return;
  const pending = c.state.shell.collTapPending;
  if (pending && applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B28', 'index:preservePendingTapOnKeyRelease', {})) return;
  c.state.shell.collTapPending = null;
}

/**
 * TimeLine_KeyProc 0x59f6c deferred arm: retain the key until the paper
 * settles, then release it through `nbTimeLineRelease`.
 * @param {any} c
 * @param {any} nb
 * @param {any} leaf
 * @param {number} key
 * @param {boolean} paperMoving
 * @returns {string}
 */
function applyTimelineKey(c, nb, leaf, key, paperMoving) {
  const out = nbTimeLineKey(nb.tl, key, { paperMoving, defer: true, policy: c.patchPolicy ?? null });
  if (out === 'move' || out === 'tab' || out === 'close') return out;
  if (paperMoving) return 'swallow';
  c.state.nb.hold = { key, t0: wallNow(c), view: 'timeline', tlDeferred: out };
  return 'queued';
}

/**
 * Release the TimeLine deferred hold once the paper stops moving.
 * @param {any} c
 * @param {any} nb
 * @param {any} leaf
 * @param {any} hold
 * @returns {any}
 */
function releaseTimelineDeferredHold(c, nb, leaf, hold) {
  const def = hold && (hold.tlDeferred || hold.deferred);
  if (!def) return null;
  const r = nbTimeLineRelease(nb.tl, { ...hold, deferred: def }, { policy: c.patchPolicy ?? null });
  if (!r) return null;
  if (r.action === 'close') return c.rop3CloseLeaf('key:' + hold.key);
  if (r.action === 'tab') return c.rop3LeafLeftRight(hold.key === 0x31);
  return 'move';
}

/** [P3-S21-V02] MainFrame_Get(): the one global word MainFrame_Process
 *  0x6e4d8 owns (EventMgr_drawDnArrow 0x42214 reads it).
 * @param {any} c
 * @returns {number} */
function rop3MainFrameWord(c) {
  const n = c.rop3?.session?._mainFrameCount;
  return Number.isInteger(n) ? n : 0;
}

// MainFrame_Render @0x6e654 draws the active element FIRST and then
// unconditionally tail-calls MissionData_drawPop @0x6e674. The async
// element painters (bag/menu/notebook/collection) must therefore finish
// before the toast composite; this tail is the last one started.
/**
 * Track the active element paint tail so the mission-pop toast can be laid
 * after the owner's Render (MainFrame_Render 0x6e654).
 * @param {any} c
 * @param {any} promise
 * @returns {Promise<void>}
 */
function rop3TrackActivePaint(c, promise) {
  const frame = c.state.frame;
  frame.activePaintTail = Promise.resolve(promise).catch(() => { /* expected: paint tail reports itself */ });
  return frame.activePaintTail;
}

// ------------------------------ mission pop --------------------------------

// [rop3-parity-lifecycle] MissionData queue (MainFrame_Initialize @0x6e6f4
// MissionData_Init; MainFrame_Render @0x6e674 MissionData_drawPop every
// frame over every frame owner): GameData_setMissionSwitch pushes land in
// game.missionPushLog and are moved here in call order.
/**
 * Move GameData_setMissionSwitch pushes into the MissionData queue in call
 * order (MainFrame_Initialize 0x6e6f4 MissionData_Init).
 * @param {any} c
 * @returns {void}
 */
function rop3MissionPopDrain(c) {
  const log = c.rop3.session.game?.missionPushLog;
  if (Array.isArray(log) && log.length > 0) {
    for (const id of log.splice(0)) pushRoP3MissionPop(c.state.frame.missionPop, id);
  }
}

/**
 * @param {any} c
 * @returns {any} the frozen `i/MGR_CM`/font art bag for the toast pen.
 */
function missionPopArt(c) {
  const art = c.state.art.hostArt;
  return { cm: art?.banks?.['i/MGR_CM'] ?? null, font: art?.font ?? null };
}

/**
 * @param {any} c
 * @returns {(op: any) => any} the toast text resolver (title rows read the
 *   `d/DI_MISSION` catalog, every other row reads its text bank).
 */
function missionPopText(c) {
  return /** @param {any} op @returns {any} */ (op) => (op.role === 'title'
    ? c.rop3ShellCatalog(getMissionTitle, op.missionId)
    : c.rop3ShellText(op.bank, op.textId));
}

/**
 * Paint one MissionData_drawPop op list and publish the audit.
 * @param {any} c
 * @param {any} ops
 * @returns {void}
 */
function paintMissionPop(c, ops) {
  const audit = paintRoP3MissionPop(c.renderer.ctx, ops, { ...missionPopArt(c), text: missionPopText(c) },
    { policy: c.patchPolicy ?? null });
  c.canvas.dataset.rop3MissionPopPaint = JSON.stringify(audit);
}

/**
 * MainFrame_Render 0x6e654 tail (MissionData_drawPop): paint the wait frame's
 * overlay op list.
 * @param {any} c
 * @returns {void}
 */
function rop3PaintMissionPopupOverlay(c) {
  const ops = c.state.frame.waitOverlayPop;
  if (ops && ops.length) {
    try {
      const audit = paintRoP3MissionPop(c.renderer.ctx, ops, { ...missionPopArt(c), text: missionPopText(c) },
        { policy: c.patchPolicy ?? null });
      if (audit) c.canvas.dataset.rop3MissionPopPaint = JSON.stringify(audit);
    } catch (error) { recordHostError(c, error); }
  }
}

/** MainFrame_Render 0x6e654 tail (MissionData_drawPop) and QuickSave_Render
 *  0x53398 (EventMgr_Render arm, state 1): over a dialogue/select frame the
 *  overlays are painted right after that slice's EventMgr repaint.
 * @param {any} c
 * @returns {void} */
function rop3PaintWaitOverlays(c) {
  const frame = c.state.frame;
  if (!frame.waitFrameRepainted) return;
  frame.waitFrameRepainted = false;
  try {
    const popup = hostOf(c).saves.quickSavePopup;
    if (popup && !shellOf(c).menu) void c.rop3.paintQuickSaveBand(popup.text ?? '').catch(() => { /* expected: quick-save band paint is best-effort */ });
    if (!frame.waitOverlayLaid) rop3PaintMissionPopupOverlay(c);
    else frame.waitOverlayLaid = false;
  } catch (error) { recordHostError(c, error); }
}

/**
 * Paint the current toast op list (owner surfaces use this after their own
 * Render).
 * @param {any} c
 * @param {any} ops
 * @returns {void}
 */
function rop3PaintMissionPopOps(c, ops) {
  if (!ops || !ops.length) return;
  paintMissionPop(c, ops);
}

/**
 * Re-lay the current toast on top of a just-painted owner surface.
 * @param {any} c
 * @returns {void}
 */
function rop3MissionPopOverOwner(c) {
  const frame = c.state.frame;
  if (!frame.missionPopShown || !frame.missionPopOps) return;
  try { rop3PaintMissionPopOps(c, frame.missionPopOps); } catch (error) { recordHostError(c, error); }
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop3OwnerPaintStart(c) {
  c.state.frame.missionPopOwnerPaints += 1;
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop3OwnerPaintDone(c) {
  const frame = c.state.frame;
  if (frame.missionPopOwnerPaints > 0) frame.missionPopOwnerPaints -= 1;
  if (frame.missionPopOwnerPaints === 0) rop3MissionPopOverOwner(c);
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean} true while a player-owned wait (or notice) owns the frame.
 */
function missionPopWaitOwns(c, snap) {
  if (snap && snap.wait !== null && snap.wait !== undefined) return true;
  return c.state.session.gameStarted && Boolean(hostOf(c)?.saves?.quickSavePopup);
}

/**
 * Wait-frame arm: keep the op list for the frame's own overlay tail.
 * @param {any} c
 * @param {any} draw
 * @returns {void}
 */
function paintMissionPopWait(c, draw) {
  const frame = c.state.frame;
  const policy = { policy: c.patchPolicy ?? null };
  const waitOps = draw ? describeRoP3MissionPopDraw(draw, policy) : [];
  frame.waitOverlayPop = draw ? waitOps : null;
  frame.waitOverlayLaid = false;
  frame.missionPopOps = waitOps.length ? waitOps : null;
  frame.missionPopShown = !!draw;
  if (!draw || !waitOps.length || c.state.mini.active || frame.missionPopOwnerPaints > 0) return;
  // [P3-S21-02] MainFrame_Render @0x6e654 runs the owner Render first and
  // only then tail-calls MissionData_drawPop @0x6e674, so the award
  // frame's toast is laid over the wait frame that just painted. Later
  // frames re-lay it from rop3PaintWaitOverlays after their own repaint.
  try {
    if (typeof c.rop3PaintMissionPopupOverlay === 'function') c.rop3PaintMissionPopupOverlay();
    else rop3PaintMissionPopOps(c, waitOps);
    frame.waitOverlayLaid = true;
  } catch (error) { recordHostError(c, error); }
}

/**
 * Idle/owner arm: paint the toast over the active element (or the room).
 * @param {any} c
 * @param {any} draw
 * @param {boolean} loaderOwnerPainted
 * @returns {any}
 */
function paintMissionPopOwnerFrame(c, draw, loaderOwnerPainted) {
  const frame = c.state.frame;
  frame.waitOverlayPop = null;
  frame.waitOverlayLaid = false;
  frame.missionPopShown = !!draw;
  const ops = describeRoP3MissionPopDraw(draw, { policy: c.patchPolicy ?? null });
  frame.missionPopOps = ops.length ? ops : null;
  // Title/MainMenu owners and the completed lw3 loader callback: their own
  // paint is the frame base (MainFrame_Render @0x6e66c), and the slice
  // already awaited it, so the drawPop tail (@0x6e674) composites
  // immediately. A menu owner paint still in flight composites via its
  // owner tail (rop3MissionPopOverOwner on rop3OwnerPaintDone) instead.
  if (!c.state.session.gameStarted || loaderOwnerPainted) {
    if (frame.missionPopOwnerPaints > 0) return undefined;
    if (ops.length) {
      try { rop3PaintMissionPopOps(c, ops); } catch (error) { recordHostError(c, error); }
    }
    return undefined;
  }
  frame.missionPopBusy = true;
  /** @returns {void} */
  const paintOverActive = () => {
    if (!ops.length) return;
    rop3PaintMissionPopOps(c, ops);
  };
  const shell = shellOf(c);
  if (c.state.mini.active || shell.menu || shell.leaf || shell.collection || shell.front || shell.titleLeaf) {
    // MainFrame_Render's order: the active element's Render runs first,
    // then MissionData_drawPop. Chain after the in-flight element paint.
    void frame.activePaintTail.then(() => {
      try { paintOverActive(); } catch (error) { recordHostError(c, error); }
      frame.missionPopBusy = false;
    });
    return frame.activePaintTail;
  }
  return c.rop3RenderRoomWithBand()
    .then(paintOverActive)
    .catch(/** @param {any} error @returns {any} */ (error) => { recordHostError(c, error); })
    .finally(() => { frame.missionPopBusy = false; });
}

// Latest MissionData_drawPop op list, kept so the toast can be re-laid LAST
// over every owner surface frame (MainFrame_Render @0x6e654: element
// Render, then tail-call MissionData_drawPop @0x349e0).
// Owner surface paints are asynchronous in the port (bag/menu/notebook
// painters return promises); the toast waits for the active frame's paint
// to complete instead of landing underneath it.
/**
 * MissionData_drawPop 0x349e0: [P3-S21-05] MainFrame_Render 0x6e654
 * tail-calls it after EVERY owner Render, so the main-menu collection screen
 * shows its toast over the owner's frame like any in-game owner.
 * @param {any} c
 * @param {any} draw
 * @returns {any}
 */
function rop3MissionPopPaint(c, draw) {
  const frame = c.state.frame;
  if (frame.missionPopBusy || (!draw && !frame.missionPopShown)) return undefined;
  const session = c.rop3?.session ?? null;
  const loaderOwnerPainted = session?._hostRunLoaderLeg === true;
  let snap = null;
  if (c.state.session.gameStarted) {
    try { snap = session?.snapshot?.(); } catch { snap = null; }
  }
  if (missionPopWaitOwns(c, snap)) {
    paintMissionPopWait(c, draw);
    return undefined;
  }
  return paintMissionPopOwnerFrame(c, draw, loaderOwnerPainted);
}

// ------------------------------ game menu ---------------------------------

/**
 * @param {any} c
 * @returns {boolean} true when the GameMenu paper has settled.
 */
function rop3ShellMenuSettled(c) {
  const paper = shellOf(c).menu?.paper;
  return !!paper && !isMovingPaperMot(paper.paperMot);
}

/**
 * @param {any} nb
 * @returns {any} view -> candidate touch pages (ORIGINAL-BUG P3-S07-R2-13:
 *   the title-side TimeLine keeps the `td/T_D_MM` bank loaded by MainMenu_loadRes).
 */
function shellTapPages(nb) {
  return {
    char: [3, nb.charTouchPage ?? 4],
    charinfo: [6],
    chardsc: [7],
    keyword: nb.kwTouchPages ?? [8, 9],
    keyworddsc: [nb.kdscTouchPage ?? 0xa],
  };
}

/**
 * System > Quit paper bank act (the title-side pre-game bank keeps `td/T_D_MM`).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {number}
 */
function shellTapSysQuitAct(c, lx, ly) {
  const preGameNoPatch = !c.state.session.gameStarted
    && !(typeof c.patchOn === 'function' && c.patchOn('ROP3-B08', 'rop3DeferShellTap', { sub: 'quit' }));
  if (typeof c.rop3BankAct !== 'function') return -1;
  return c.rop3BankAct(preGameNoPatch ? 'td/T_D_MM' : 'td/T_D_GM', 0x18, lx, ly);
}

/**
 * Notebook page bank act (the first non-empty page wins).
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @returns {number}
 */
function shellTapNotebookAct(c, leaf, lx, ly) {
  const nb = leaf.nb;
  // ORIGINAL-BUG P3-S07-R2-13: Title-side TimeLine retains td/T_D_MM loaded by MainMenu_loadRes
  const bank = (!c.state.session.gameStarted && leaf.kind === 'timeline') ? 'td/T_D_MM' : 'td/T_D_GM';
  let act = -1;
  for (const p of shellTapPages(nb)[nb.view] ?? [0xc, 0xd]) {
    act = c.rop3BankAct(bank, p, lx, ly);
    if (act !== -1) break;
  }
  return act;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @returns {number} the bank act for the current leaf, -1 when it misses.
 */
function shellTapLeafAct(c, leaf, lx, ly) {
  if (leaf.kind === 'sys' && leaf.subLeaf === 'quit') return shellTapSysQuitAct(c, lx, ly);
  if (leaf.kind === 'mission' && leaf.nb) {
    return typeof c.rop3BankAct === 'function' ? c.rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly) : -1;
  }
  if (leaf.nb && typeof c.rop3BankAct === 'function') return shellTapNotebookAct(c, leaf, lx, ly);
  if (!leaf.subLeaf && typeof c.rop3LeafBankAct === 'function') {
    return c.rop3LeafBankAct(leaf.kind, lx, ly)?.act ?? -1;
  }
  return -1;
}

/**
 * GameMenu element stu act slot: queue the press for the next Render's
 * `stuOnEvent` consumption.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function rop3DeferShellTap(c, lx, ly) {
  const shell = shellOf(c);
  const menu = shell.menu;
  const leaf = shell.leaf;
  let act = -1;
  try {
    if (leaf) act = shellTapLeafAct(c, leaf, lx, ly);
  } catch { act = -1; }
  // [S08-V01-STALE-ACT] This press supersedes a retained manual-save
  // point (stuOnEvent @0x8fc5c overwrites the live act on every press, hit
  // or miss): void the older snapshot so the render consumes the touch
  // once, through this shell slot.
  hostOf(c)?.saves?.supersedePendingTouch?.();
  c.state.shell.shellPendingTap = { menu, leaf, gen: leaf?.touchGen ?? 0, act, lx, ly };
  c.canvas.dataset.rop3MenuTap = `shell:queued:${lx},${ly}`;
  return 'queued';
}

/**
 * System > Quit paper plan (SysMenu_OnMsgOpen quit sheet).
 * @param {any} c
 * @param {any} leaf
 * @returns {any}
 */
function gameMenuQuitPlan(c, leaf) {
  leaf.cm ??= { action: 3, cell: 0 };
  return {
    kind: 'quit', yesSel: leaf.yesno.isYesNoLSel ? 1 : 0, cm: leaf.cm,
    body: c.rop3ShellText('t/T_GM', 6) ?? '', yes: c.rop3ShellText('t/T_SYS', 0) ?? '', no: c.rop3ShellText('t/T_SYS', 1) ?? '',
  };
}

/**
 * Help sub-sheet plan: MenuFrame_initPageText 0x7824c scroll step + clamp.
 * @param {any} c
 * @param {any} leaf
 * @returns {any}
 */
function gameMenuHelpPlan(c, leaf) {
  const step = c.rop3OptionCells()[7] === 1 ? 6 : 2; // MenuFrame_initPageText @0x7824c: 스크롤 (_iOptionSel[7])
  const lines = c.rop3HelpLines(leaf.help.page);
  leaf.help.lines = lines;
  leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
  if (leaf.help.scroll < 0 || leaf.help.scroll > leaf.help.maxScroll) {
    leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
  }
  return {
    kind: 'help', page: leaf.help.page, scroll: leaf.help.scroll,
    title: c.rop3ShellText('t/T_HELP_Android', 0) ?? '',
    pageText: c.rop3ShellText('t/T_HELP_Android', leaf.help.page + 1) ?? '',
    step,
  };
}

/**
 * System list plan (SysMenu_OnMsgOpen 0x5561c: changeCMCursorEff(0, 1)).
 * @param {any} c
 * @param {any} leaf
 * @returns {any}
 */
function gameMenuSysPlan(c, leaf) {
  leaf.cm ??= { action: 1, cell: 0 }; // SysMenu_OnMsgOpen @0x5561c: changeCMCursorEff(0, 1)
  const popup = hostOf(c).saves.quickSavePopup;
  return {
    kind: 'sys', curSel: leaf.cursor ?? 0, cm: leaf.cm,
    labels: [0, 1, 2, 3].map(/** @param {any} i @returns {any} */ (i) => c.rop3ShellText('t/T_GM', i) ?? ''),
    saving: popup ? { text: popup.text ?? '' } : null,
  };
}

/**
 * Build the GameMenu leaf plan for one Render frame, stepping the native
 * scroll/selection state it depends on.
 * @param {any} c
 * @param {any} leaf
 * @returns {any}
 */
function gameMenuLeafPlan(c, leaf) {
  if (leaf?.kind === 'sys' && leaf.subLeaf === 'quit' && leaf.yesno) return gameMenuQuitPlan(c, leaf);
  if (leaf?.kind === 'sys' && leaf.subLeaf === 'help' && leaf.help) return gameMenuHelpPlan(c, leaf);
  if (leaf?.kind === 'opt' && leaf.st) {
    return { kind: 'opt', st: leaf.st, text: /** @param {any} id @returns {any} */ (id) => c.rop3ShellText('t/T_SYS', id) ?? '' };
  }
  if (leaf?.nb && ROP3_NB_LEAF_KINDS.includes(leaf.kind)) return c.rop3NbLeafPlan(leaf);
  if (leaf?.kind === 'sys' && !leaf.subLeaf) return gameMenuSysPlan(c, leaf);
  return null;
}

/**
 * Consume the stored shell act after the GameMenu owner's Render.
 * @param {any} c
 * @param {any} paint
 * @returns {void}
 */
function consumeGameMenuStoredAct(c, paint) {
  const shell = shellOf(c);
  const { menu, leaf, paintGen } = paint;
  if (!(shell.menu === menu && c.state.shell.shellPendingTap)) return;
  const curGen = shell.leaf?.touchGen ?? 0;
  const tap = c.state.shell.shellPendingTap;
  if (tap.menu !== menu || tap.leaf !== shell.leaf || (tap.gen ?? 0) !== curGen) {
    c.state.shell.shellPendingTap = null;
    return;
  }
  // in-flight paint of an older page: the act stays stored for the next render
  if (shell.leaf !== leaf || paintGen !== curGen) return;
  c.state.shell.shellPendingTap = null;
  // [S08-V01-STALE-ACT] While a manual notice stands over the
  // System list, SysMenu_Render (the pump save phase) is the sole
  // touch consumer (ProcessSave @0x5703c, touch check @0x571b0): a
  // queued shell act is always older than the notice (the shell
  // route cannot run while it stands), so it is dropped here and
  // never dispatched. A sys subleaf owns its own touch, so
  // Help/Quit taps still dispatch.
  const saves = hostOf(c)?.saves;
  const manualSaveOwnsSysTouch = Boolean(saves
    && shell.leaf?.kind === 'sys' && !shell.leaf.subLeaf
    && saves.quickSavePopup && saves.quickSavePopup.deferred !== true
    && saves.quickSaveState === 0);
  if (manualSaveOwnsSysTouch) return;
  const out = shell.leaf ? c.rop3LeafTap(tap.lx, tap.ly, tap.act) : c.rop3GameMenuTap(tap.lx, tap.ly);
  c.canvas.dataset.rop3SoftkeyTap = `${tap.lx},${tap.ly}:shell:${out}`;
  if (out === 'paper-moving' && shell.menu === menu && shell.leaf === leaf) {
    c.state.shell.shellPendingTap = tap; // the act stays stored
  }
}

/**
 * Out-of-game menu UI step after its collection frame landed.
 * @param {any} c
 * @param {any} menu
 * @param {any} r
 * @returns {void}
 */
function finishOutOfGameMenuPaint(c, menu, r) {
  const events = menu.ui.changeGmUiFrm();
  const d = c.canvas.dataset;
  if (events.includes('closed') && shellOf(c).menu === menu) {
    c.rop3CloseGameMenu(menu.closing ?? 'fade');
    return;
  }
  if (events.includes('opened')) d.rop3MenuUi = `${menu.uiFrom}->${menu.ui.gmUiState}:opened`;
  const to = events.find(/** @param {any} e @returns {any} */ (e) => e.startsWith('to-'));
  if (to) d.rop3MenuUi = `${menu.uiFrom}->${menu.ui.gmUiState}:${to}`;
  d.rop3MenuFrame = JSON.stringify({ state: menu.ui.gmUiState, paper: r.paperMot });
}

/**
 * [P3-S21-01] the out-of-game menu paint is part of this timer frame too: it
 * is tracked like every owner paint so the frame stays open until it landed.
 * @param {any} c
 * @param {any} menu
 * @returns {void}
 */
function paintOutOfGameMenu(c, menu) {
  if (typeof c.rop3OwnerPaintStart === 'function') c.rop3OwnerPaintStart();
  const trackOutPaint = typeof c.rop3TrackActivePaint === 'function' ? c.rop3TrackActivePaint : /** @param {any} p @returns {any} */ (p) => p;
  trackOutPaint(c.rop3.paintCollectionFrame({
    paper: menu.paper,
    describe: () => [['GameMenu_drawDefaultBg']],
    text: c.rop3NotebookTextOf, cat: c.state.art.catalogs, mainSel: 2,
  })
    .then(/** @param {any} r @returns {any} */ (r) => finishOutOfGameMenuPaint(c, menu, r))
    .catch(/** @param {any} error @returns {any} */ (error) => { c.canvas.dataset.rop3MenuError = String((/** @type {any} */ (error))?.message ?? error); })
    .finally(() => {
      c.state.shell.gameMenuBusy = false;
      if (typeof c.rop3OwnerPaintDone === 'function') c.rop3OwnerPaintDone();
    }));
}

/**
 * In-game GameMenu Render tail: leaf cm/help settle, close, stored act and
 * UI dataset publication.
 * @param {any} c
 * @param {any} paint
 * @param {any} r
 * @returns {void}
 */
function finishGameMenuPaint(c, paint, r) {
  const shell = shellOf(c);
  const { menu, leaf, leafPlan } = paint;
  if (leafPlan && r.cm && shell.leaf === leaf) leaf.cm = r.cm;
  if (leafPlan?.kind === 'help' && leaf.help && leaf.help.page === leafPlan.page && Number.isInteger(r.helpLines)) {
    leaf.help.lines = r.helpLines;
  }
  const d = c.canvas.dataset;
  if (r.events.includes('closed')) {
    if (shell.menu === menu) {
      c.state.shell.shellPendingTap = null; // the closing element drops the stored act
      c.rop3CloseGameMenu(menu.closing ?? 'fade');
      return;
    }
  }
  // Render tail: every GameMenu owner's Render draws first and only
  // then consumes the stored act (OptMainMenu_Render @0x58f24,
  // HelpMenu_Render @0x56efc, SysMenu_Render @0x571b0).
  // The stored act belongs to one touch-page generation (stuSetPage @0x90154 ->
  // MainFrame_ElementPointXY @0x6e298 -> MainFrame_initTouchPoint @0x6e1d8 ->
  // stuInitActCode): an owner/page change drops it, and a paint that began on an
  // older owner/page can never consume the act of the new one.
  consumeGameMenuStoredAct(c, paint);
  if (r.events.includes('opened')) d.rop3MenuUi = `${menu.uiFrom}->${menu.ui.gmUiState}:opened`;
  const to = r.events.find(/** @param {any} e @returns {any} */ (e) => e.startsWith('to-'));
  if (to) d.rop3MenuUi = `${menu.uiFrom}->${menu.ui.gmUiState}:${to}`;
  d.rop3MenuFrame = JSON.stringify({ state: r.state, paper: r.paperMot });
}

/**
 * In-game GameMenu Process/Render frame.
 * @param {any} c
 * @param {any} menu
 * @returns {void}
 */
function paintInGameMenu(c, menu) {
  const shell = shellOf(c);
  let leaf = shell.leaf;
  // TimeLine_KeyProc @0x59f6c runs in the Process phase, before this
  // frame's Render: a held tab key (GameMenu_LeftRight @0x56318 ->
  // GameMenu_select @0x55ce0) installs the destination owner, and
  // MainFrame_Render @0x6e66c dispatches the NEW owner the same frame.
  // Run the hold step before choosing any leaf-plan branch, then re-read
  // the live leaf and paint its full plan (opt/sys/notebook) at once.
  if (leaf?.nb && ROP3_NB_LEAF_KINDS.includes(leaf.kind)) {
    c.rop3NbHoldStep(wallNow(c)); // the KeyProc frame over a held key
    leaf = shell.leaf;
  }
  const paintGen = leaf?.touchGen ?? 0;
  // [S19-V02] MainFrame_Process @0x6e4d8 runs for EVERY timer callback of the GameMenu owner: a
  // select parked under the menu keeps its prompt arrow on that same word (EventMgr_drawDnArrow
  // @0x42214), so this frame steps it. The closing repaint (rop3CloseGameMenu) steps nothing more.
  try { c.rop3.stepOwnerFrame?.(); } catch { /* expected: shared MainFrame_Process counter */ }
  const leafPlan = gameMenuLeafPlan(c, leaf);
  if (typeof c.rop3OwnerPaintStart === 'function') c.rop3OwnerPaintStart();
  const trackGmPaint = typeof c.rop3TrackActivePaint === 'function' ? c.rop3TrackActivePaint : /** @param {any} p @returns {any} */ (p) => p;
  const paint = { menu, leaf, leafPlan, paintGen };
  trackGmPaint(c.rop3.paintGameMenuFrame({ ui: menu.ui, paper: menu.paper, tab: menu.tab, isMain: !shell.leaf, snapshot: menu.snapshot, leaf: leafPlan })
    .then(/** @param {any} r @returns {any} */ (r) => finishGameMenuPaint(c, paint, r))
    .catch(/** @param {any} error @returns {any} */ (error) => { c.canvas.dataset.rop3MenuError = String((/** @type {any} */ (error))?.message ?? error); })
    .finally(() => {
      c.state.shell.gameMenuBusy = false;
      if (typeof c.rop3OwnerPaintDone === 'function') c.rop3OwnerPaintDone();
    }));
}

/**
 * One native in-game GameMenu frame per 50 ms slice (GameMenu_drawDefaultBg
 * 0x56a3c + changeGmUiFrm LAST): the machines step HERE, so the open
 * (state 1, 6 frames) and tab cursor (state 4, 3 frames) run at native pace.
 * @param {any} c
 * @returns {void}
 */
function rop3GameMenuSlice(c) {
  const menu = shellOf(c).menu;
  if (!menu || c.state.shell.gameMenuBusy || (!menu.snapshot && !menu.outOfGame)) return;
  if (!menu.outOfGame) {
    if (menu.firstPaint) {
      menu.firstPaint = false;
    } else {
      c.rop3.session?.mainFrameProcess?.();
    }
  }
  c.state.shell.gameMenuBusy = true;
  if (menu.outOfGame) {
    paintOutOfGameMenu(c, menu);
    return;
  }
  paintInGameMenu(c, menu);
}

// ------------------------------ quick save --------------------------------

/**
 * QuickSave_Render 0x532c8: GameFrame_Render then the mode-3 band + the
 * outlined notice, every frame while the in-room save popup is up; one
 * more room repaint clears it.
 * @param {any} c
 * @returns {void}
 */
function rop3QuickSaveBandSlice(c) {
  const frame = c.state.frame;
  const popup = hostOf(c).saves.quickSavePopup;
  if (!c.state.session.gameStarted || c.state.mini.active || shellOf(c).menu || frame.quickSaveBusy || (!popup && !frame.quickSaveShown)) return;
  let snap;
  try { snap = c.rop3.session.snapshot(); } catch { return; }
  // QuickSave_Render @0x532c8: EventMgr_Render @0x53398 draws the current
  // event frame (the background interpreter's yield/delay tail included)
  // and control falls through to the band at 0x53300 unconditionally.
  // The dialogue/select/closeUp frames paint their own EventMgr_Render and
  // rop3PaintWaitOverlays rides the band on top; a yield/delay room frame
  // is repainted here.
  if (snap.wait !== null && snap.wait !== 'yield' && snap.wait !== 'delay') return;
  if (snap.eventCleanupState === 4) return;
  frame.quickSaveBusy = true;
  frame.quickSaveShown = !!popup;
  const text = popup?.text ?? '';
  if (typeof c.rop3OwnerPaintStart === 'function') c.rop3OwnerPaintStart();
  const trackQsPaint = typeof c.rop3TrackActivePaint === 'function' ? c.rop3TrackActivePaint : /** @param {any} p @returns {any} */ (p) => p;
  trackQsPaint(c.rop3RenderRoomWithBand()
    .then(() => (popup ? c.rop3.paintQuickSaveBand(text) : null))
    .catch(/** @param {any} error @returns {any} */ (error) => { c.canvas.dataset.rop3SaveError = String((/** @type {any} */ (error))?.message ?? error); })
    .finally(() => {
      frame.quickSaveBusy = false;
      if (typeof c.rop3OwnerPaintDone === 'function') c.rop3OwnerPaintDone();
    }));
}

/**
 * One MainFrame_Render frame's MissionData_drawPop step.
 * @param {any} c
 * @returns {any}
 */
function rop3MissionPopSlice(c) {
  try {
    rop3MissionPopDrain(c);
    const draw = stepRoP3MissionPop(c.state.frame.missionPop, c.canvas.width || 240);
    c.canvas.dataset.rop3MissionPop = draw ? JSON.stringify(draw) : 'idle';
    return rop3MissionPopPaint(c, draw);
  } catch (error) {
    recordHostError(c, error);
  }
  return undefined;
}

// --------------------------- playtime / terminal --------------------------

// [rop3-parity-lifecycle] _lPlayTime clock (GameFrame +0x60/+0x68):
// PlaytimeStart at LoadFrame lw3 (@0x6d968); GameFrame_Process /
// EventMgr_Render run it (PlaytimePause(0) @0x51f34/@0x4c25c); GameMenu
// (@0x5919c), MissionMenu (@0x87acc), TimeLine (@0x54fb8) and QuickSave
// (@0x53138) fold+pause it (PlaytimePause(1)). MiniMap/QuickMenu never
// touch it (timers only), and minigames keep it running.
/** TimeLine_OnMsgOpen 0x54fb4 calls GameFrame_PlaytimePause(1) 0x4fc94
 *  without any _bInGame test. On a never-stamped clock (+0x60 still 0 on
 *  a cold title) the fold adds epoch-scale time (P3-P3L3-01); a stamped
 *  running clock folds only the real interval its anchor holds, which is
 *  the ending/title leak reproduced by P3-S15-R2-02.
 * @param {any} c
 * @param {any} g
 * @returns {boolean} */
function rop3PauseForTitleTimeline(c, g) {
  const frame = c.state.frame;
  if (!g || c.state.session.gameStarted || typeof frame.playClock !== 'object' || frame.playClock === null
    || frame.playClock.paused !== 0) return false;
  // ORIGINAL-BUG P3-P3L3-01: TimeLine_OnMsgOpen @0x54fb4 calls GameFrame_PlaytimePause(1) @0x4fc94 without _bInGame check, adding epoch ms from unstarted stamp 0 to _lPlayTime and setting mission 9
  if (typeof c.patchOn === 'function' && c.patchOn('ROP3-B01', 'rop3PauseForTitleTimeline')) {
    return false;
  }
  if (frame.playClock.started !== true) {
    frame.playClock.runMs = wallNow(c);
  }
  playtimePauseRoP3(frame.playClock, g, 1);
  return true;
}

/**
 * GameFrame_PlaytimeStart/Pause fold for one timer frame.
 * @param {any} c
 * @param {number} dtMs
 * @returns {void}
 */
function rop3PlaytimeSlice(c, dtMs) {
  const frame = c.state.frame;
  const loading = !!c.state.session.loadingRes;
  // Out of game, MainMenu_initVal @0x6f730 never writes frame+0x68.
  // A latch that is already running keeps accruing (loader5 left it
  // running: P3-S15-R2-02). A paused latch stays paused until an in-game
  // EventMgr_Render calls PlaytimePause(0); the empty title shell must
  // not resume it. A cold title (stamp still 0) accrues nothing.
  if (!c.state.session.gameStarted && !loading) {
    if (!(frame.playClock && frame.playClock.started === true && frame.playClock.paused === 0)) return;
    try { playtimeAdvanceRoP3(frame.playClock, dtMs, c.patchPolicy ?? null); }
    catch (error) { recordHostError(c, error); }
    return;
  }
  const leaf = shellOf(c).leaf;
  const saves = hostOf(c).saves;
  const savePopup = saves.quickSavePopup;
  const saveState = saves.status?.().quickSaveState;
  // ORIGINAL-BUG P3-S15-R2-02: QuickSave_Render @0x532c8 calls ProcessSave
  // @0x5337c, then tests _iQuickSaveState (GOT 0xa6c -> 0xbcdb2) at
  // @0x53380-@0x53398. State 1 calls EventMgr_Render @0x4bfe4 on that same
  // render, including the first 3->2 frame; EventMgr_Render @0x4c00c sees
  // +0x68 and calls GameFrame_PlaytimePause(0) @0x4c258. The notice, the
  // ending tail and the title after it keep the clock RUNNING. State 0
  // takes @0x533ac and does not resume.
  const scriptedRunning = !!savePopup && saveState === 1
    && !(typeof c.patchOn === 'function' && c.patchOn('ROP3-B17', 'rop3PlaytimeSlice:scriptedSave'));
  const paused = shellOf(c).menu !== null
    || (leaf !== null && (leaf.fromMenu === true || leaf.kind === 'mission' || leaf.kind === 'timeline'))
    || (!!savePopup && !scriptedRunning);
  try {
    const wasPaused = frame.playClock.paused;
    playtimePauseRoP3(frame.playClock, c.rop3.session.game, paused);
    // PlaytimePause(0) @0x4fd08 restamps the anchor too: the first
    // resumed slice owns no time from before the modal closed.
    if (!wasPaused) {
      playtimeAdvanceRoP3(frame.playClock, dtMs, c.patchPolicy ?? null);
      if (loading && typeof c.state.session.loadAccruedMs === 'number') c.state.session.loadAccruedMs += dtMs;
    }
  } catch (error) {
    recordHostError(c, error);
  }
}

/**
 * Terminal frame tail: MissionData_drawPop, wait overlays, publish and the
 * post-frame audio poll.
 * @param {any} c
 * @returns {boolean}
 */
function finishTerminalFrame(c) {
  const frame = c.state.frame;
  rop3MissionPopSlice(c);
  if (frame.waitOverlayLaid) frame.waitOverlayLaid = false;
  else rop3PaintWaitOverlays(c);
  if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
  try { hostOf(c).audio.poll(); } catch { /* expected: reducer */ }
  return true;
}

/**
 * drawGameOver 0x4c270 / loadGameOver 0x43914.
 * @param {any} c
 * @param {number} terminalFrameMs
 * @returns {any}
 */
function drawGameOverTerminalFrame(c, terminalFrameMs) {
  const host = hostOf(c);
  if (typeof c.ensureRoP3GameOverMount === 'function') c.ensureRoP3GameOverMount();
  host.gameover.tick(terminalFrameMs);
  if (host.gameover.status().freed) {
    host.gameover.unmount();
    const refresh = typeof c.refreshRoP3RoomAfterTerminal === 'function' ? c.refreshRoP3RoomAfterTerminal() : null;
    if (refresh && typeof refresh.then === 'function') return refresh.then(() => finishTerminalFrame(c));
  } else { try { host.gameover.paint(); } catch { /* expected: best-effort paint */ } }
  return finishTerminalFrame(c);
}

/**
 * drawStaff 0x4c264 / loadStaff 0x4637c.
 * @param {any} c
 * @param {number} terminalFrameMs
 * @returns {any}
 */
function drawCreditsTerminalFrame(c, terminalFrameMs) {
  const host = hostOf(c);
  if (typeof c.ensureRoP3CreditsMount === 'function') c.ensureRoP3CreditsMount();
  host.credits.tick(terminalFrameMs);
  const crStatus = host.credits.status();
  if (crStatus.freed) {
    host.credits.unmount();
    const refresh = typeof c.refreshRoP3RoomAfterTerminal === 'function' ? c.refreshRoP3RoomAfterTerminal() : null;
    if (refresh && typeof refresh.then === 'function') return refresh.then(() => finishTerminalFrame(c));
  } else { try { host.credits.paint(); } catch { /* expected: best-effort paint */ } }
  return finishTerminalFrame(c);
}

/** [P3-S21-07] EventMgr_Render 0x4bfe4 draws the terminal the current
 *  tick just entered: gameover 0x4c040-0x4c048 -> drawGameOver 0x4c270
 *  (loadGameOver 0x43914) and staff 0x4c04c-0x4c054 -> drawStaff
 *  0x4c264 (loadStaff 0x4637c), in the same Render. Returns true when the
 *  frame was a terminal frame and has been painted.
 * @param {any} c
 * @param {any} live
 * @returns {any} */
function rop3DrawTerminalFrame(c, live) {
  if (live.wait !== 'gameover' && live.wait !== 'credits') return false;
  // One terminal frame at the live timer period (the menu cadence, 50 ms;
  // the adapter rejects anything shorter).
  const terminalFrameMs = terminalFramePeriod(c);
  if (live.wait === 'gameover') return drawGameOverTerminalFrame(c, terminalFrameMs);
  return drawCreditsTerminalFrame(c, terminalFrameMs);
}

// ------------------------------- game slice -------------------------------

/**
 * [P3-S21-01] timerCB 0x7ea48 runs one Process/Render/flush transaction per
 * timer delivery and MyTimer_setTimerAfterPaint 0x7e94c re-arms only after it:
 * both out-of-game owner paints (front/collection/title/menu leaves) and in-game
 * slices hold the slice busy flag, so rop3Pump runs no second frame while pending.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function rop3GameSlice(c) {
  const frame = c.state.frame;
  if (frame.sliceBusy) return;
  frame.sliceBusy = true;
  try {
    await runGameSlice(c);
  } catch (error) {
    recordHostError(c, error);
  } finally {
    frame.sliceBusy = false;
  }
}

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function runGameSlice(c) {
  // [S19-V02] The shared MainFrame_Process counter steps once per timer frame.
  try { c.rop3.stepMainFrame?.(); } catch { /* expected: shared MainFrame_Process counter @0x6e4d8 */ }
  if (await runPendingRunSlice(c)) return;
  const slice = beginSliceWindow(c);
  if (!c.state.session.gameStarted) {
    await runPreGameSlice(c);
    return;
  }
  await runGameFrame(c, slice);
}

/**
 * [S19-05] The timer callback after LoadFrame_setLoadWhat(3) (StartMenu_select
 * 0x8ee28, InitComp_KeyPressed 0x8e348, RestartSaved_KeyPressed 0x8e380):
 * LoadFrame_Process 0x6d8cc owns this whole frame (no title tick, no room
 * slice).
 * @param {any} c
 * @returns {Promise<boolean>} true when this delivery was the run-loader leg.
 */
async function runPendingRunSlice(c) {
  const session = c.rop3.session;
  const pendingRun = session?._hostPendingRunStart;
  if (pendingRun == null || c.state.session.gameStarted) return false;
  session._hostPendingRunStart = null;
  session._hostRunLoaderLeg = true;
  try {
    await c.startRoP3Run(pendingRun);
    if (c.state.frame.activePaintTail) await c.state.frame.activePaintTail;
    if (rop3SliceRetired(c)) return true;
    // MainFrame_Render @0x6e654: after LoadFrame_Process @0x6d964 and
    // LoadFrame_Finalize @0x6d894 install and render the new owner
    // (@0x6e66c), @0x6e674 unconditionally tail-calls MissionData_drawPop
    // (@0x349e0) before timerCB @0x7ea98/@0x7ea9c flushes and polls audio.
    rop3MissionPopSlice(c);
  } finally {
    session._hostRunLoaderLeg = false;
  }
  audioPoll(c);
  return true;
}

// frame.roomWallPendingMs: real ms since the last slice (rop3Pump)
// frame.playWallPendingMs: real ms since the last playtime fold (rop3Pump)
// frame.playWallCreditMs: load ms already folded, still inside the pending wall delta
// frame.roomWallFracMs: sub-ms remainder carried to the next slice
// frame.showRoomAnchorMs: GameFrame_ShowNotify TimerPause(0) restamp (@0x50114/@0x4fe1c)
/**
 * Consume the delivered wall interval: no pump -> the 50 ms frame.
 * MC_knlCurrentTime is integer ms: whole ms are charged, the fraction carries.
 * @param {any} c
 * @returns {any} the per-delivery slice context.
 */
function beginSliceWindow(c) {
  const frame = c.state.frame;
  const pendingMs = typeof frame.roomWallPendingMs === 'number' && Number.isFinite(frame.roomWallPendingMs)
    ? frame.roomWallPendingMs : null;
  const sliceWallMs = pendingMs === null ? 50 : Math.floor(pendingMs);
  frame.roomWallFracMs = pendingMs === null ? 0 : pendingMs - sliceWallMs;
  frame.roomWallPendingMs = undefined;
  return { sliceWallMs, isCleanupFrame: false, mapBeforeSlice: null, retiredEventEnded: false };
}

/**
 * @param {any} c
 * @returns {void}
 */
function audioPoll(c) {
  try { hostOf(c).audio.poll(); } catch { /* expected: reducer */ }
}

/**
 * @param {any} c
 * @returns {boolean} true when the boot token or a hide retired this slice.
 */
function rop3SliceRetired(c) {
  return (c.gate && !c.gate.isCurrent(c.token)) || c.state.frame.appHidden;
}

/**
 * Pre-game timer frame: staged opening, title leaves, shell menus and the
 * naked title tick.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function runPreGameSlice(c) {
  if (c.state.session.pendingOpening) {
    await runPendingOpening(c);
    return;
  }
  // timerCB @0x7ea68/@0x7ea6c: MainFrame_Process runs BEFORE
  // MainFrame_Render reads the CURRENT nBASE_Render @0x6e660-@0x6e66c, so
  // a KeyProc-installed owner (TimeLine_Proc @0x5a1b4 -> TimeLine_KeyProc
  // @0x59f6c -> GameMenu_LeftRight @0x5a0dc) paints in the same tick. Run
  // the notebook KeyProc before the owner dispatch — under exactly the
  // conditions the timeline slice would run it — so a queued tab/CLR
  // transition paints the replacement owner this frame.
  let preGameHoldStepped = false;
  const shell = shellOf(c);
  if (!shell.front && !shell.collection && !shell.titleLeaf
      && shell.leaf?.kind === 'timeline'
      && !c.state.shell.preGameTimeLineBusy
      && typeof c.rop3NbHoldStep === 'function') {
    preGameHoldStepped = true;
    c.rop3NbHoldStep(wallNow(c));
  }
  if (!await rop3DispatchPreGameOwner(c, preGameHoldStepped)) return;
  // timerCB @0x7ea6c/0x7ea98/0x7ea9c: universal post-flush poll after
  // every active owner's paint completes (S16-12).
  if (c.state.frame.activePaintTail) await c.state.frame.activePaintTail;
  // MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624 and tails
  // SM_StopSound @0x8a434: a hide that lands while the owner paint is
  // still in flight ends the frame, so its continuation must not run
  // the post-flush CheckPlayBGM @0x7ea9c.
  if (rop3SliceRetired(c)) return;
  // MainFrame_Render @0x6e654 tail-calls MissionData_drawPop @0x6e674
  // after the CURRENT owner's Render — including LoadFrame, MainMenu and
  // title owners (the toast keeps advancing in the menu).
  rop3MissionPopSlice(c);
  audioPoll(c);
}

/**
 * [P3-S21-10] The staged StartMenu/Continue lw3 request runs on THIS timer
 * frame (LoadFrame_Process 0x6d8cc: free the old owner, PlaytimeStart
 * 0x6d968, load the game and render the entry state), never in the title key
 * callback.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function runPendingOpening(c) {
  const session = c.rop3?.session;
  const staged = c.state.session.pendingOpening;
  c.state.session.pendingOpening = null;
  if (session) session._hostRunLoaderLeg = true;
  try {
    staged.resolve(staged.landing
      ? await c.applyRoP3RunLanding(staged.landing.decoded, staged.landing.options)
      : await c.beginRoP3Opening());
    if (c.state.frame.activePaintTail) await c.state.frame.activePaintTail;
    if (!rop3SliceRetired(c)) {
      rop3MissionPopSlice(c);
      audioPoll(c);
    }
  } catch (error) {
    staged.reject(error);
  } finally {
    if (session) session._hostRunLoaderLeg = false;
  }
}

/**
 * @param {any} c
 * @returns {boolean} true while the naked title still owns the frame.
 */
function rop3PreGameTitleStillOwner(c) {
  const shell = shellOf(c);
  return !shell.front && !shell.collection && !shell.titleLeaf
    && shell.leaf?.kind !== 'timeline' && shell.leaf?.kind !== 'sys'
    && !shell.menu && !c.state.session.gameStarted;
}

/**
 * Dispatch one pre-game owner slice.
 * @param {any} c
 * @param {boolean} preGameHoldStepped
 * @returns {Promise<boolean>} true when the dispatched owner still owns the frame.
 */
async function rop3DispatchPreGameOwner(c, preGameHoldStepped) {
  const shell = shellOf(c);
  if (shell.front) {
    const front = shell.front;
    if (typeof c.rop3FrontSlice === 'function') await c.rop3FrontSlice();
    return !rop3SliceRetired(c) && shellOf(c).front === front;
  }
  if (shell.collection) {
    const cs = shell.collection;
    if (typeof c.rop3CollectionSlice === 'function') await c.rop3CollectionSlice();
    return !rop3SliceRetired(c) && shellOf(c).collection === cs;
  }
  if (shell.titleLeaf) {
    const leaf = shell.titleLeaf;
    if (typeof c.rop3TitleLeafSlice === 'function') await c.rop3TitleLeafSlice();
    return !rop3SliceRetired(c) && shellOf(c).titleLeaf === leaf;
  }
  if (shell.leaf?.kind === 'timeline') {
    const leaf = shell.leaf;
    if (typeof c.rop3PreGameTimeLineSlice === 'function') await c.rop3PreGameTimeLineSlice({ holdStepped: preGameHoldStepped });
    return !rop3SliceRetired(c) && shellOf(c).leaf === leaf;
  }
  if (shell.leaf?.kind === 'sys') {
    const leaf = shell.leaf;
    if (typeof c.rop3PreGameSysSlice === 'function') await c.rop3PreGameSysSlice();
    return !rop3SliceRetired(c) && shellOf(c).leaf === leaf;
  }
  if (shell.menu) {
    const menu = shell.menu;
    if (typeof c.rop3GameMenuSlice === 'function') await c.rop3GameMenuSlice();
    return !rop3SliceRetired(c) && shellOf(c).menu === menu;
  }
  try { await hostOf(c).title?.tick?.(50); } catch { /* expected: title tick is best-effort */ }
  return !rop3SliceRetired(c) && rop3PreGameTitleStillOwner(c);
}

/**
 * [S17-05] LoadFrame_Process 0x6d8cc: execute staged lw5 return in next Process phase.
 * Frame-head leg: flush the owner tail and poll audio.
 * @param {any} c
 * @returns {Promise<boolean>} true when this delivery was the hand-off leg.
 */
async function consumeMainMenuHandoffLeg(c) {
  if (typeof c.rop3ConsumeMainMenuHandoff !== 'function' || !c.rop3ConsumeMainMenuHandoff()) return false;
  if (c.state.frame.activePaintTail) await c.state.frame.activePaintTail;
  if (rop3SliceRetired(c)) return true;
  audioPoll(c);
  return true;
}

/**
 * Started-run timer frame: frame head, snapshot, wait dispatch and post tail.
 * @param {any} c
 * @param {any} slice
 * @returns {Promise<void>}
 */
async function runGameFrame(c, slice) {
  if (await consumeMainMenuHandoffLeg(c)) return;
  const snap = await prepareGameSnapshot(c, slice);
  if (snap === null) return;
  if (await dispatchGameFrame(c, snap, slice)) return;
  await finishGameFrame(c, slice);
}

/**
 * Frame head: retire acked notices, take the snapshot, reset the cleanup
 * byte, run the entry audio poll and consume a latched event touch.
 * @param {any} c
 * @param {any} slice
 * @returns {Promise<any>} the live snapshot, or null when the frame ends here.
 */
async function prepareGameSnapshot(c, slice) {
  const session = c.rop3.session;
  // A slice is the next EventMgr_Render logical frame: the previous
  // notice acknowledgement's one-frame input lock ends here.
  session.clearPopupAckFrame?.();
  // EventMgr_tickMovie @0x49ff8-@0x4a000: the frame after a notice OK
  // sees the closed descriptor and resumes the script. Retire at the
  // frame head so this slice dispatches/paints the next wait exactly
  // like the native Render (the OK itself pumped nothing).
  const retiredPopup = session.retireAckedPopup?.();
  // EventMgr_tickMovie @0x4bf08: the frame after a dialogue OK sees
  // textId -1 and EventMgr_tick @0x4bf6c resumes the script.
  const retiredDialogue = session.retireAckedDialogue?.();
  slice.retiredEventEnded = Boolean(retiredPopup || retiredDialogue)
    && session.wait === null && (session.funcQueue?.length ?? 0) === 0;
  let snap;
  try { snap = session.snapshot(); } catch { return null; }
  const isCleanupFrame = snap.eventCleanupState === 4;
  slice.isCleanupFrame = isCleanupFrame;
  if (isCleanupFrame) {
    session.eventCleanupState = 0xff;
  }
  const host = hostOf(c);
  const shell = shellOf(c);
  // GameFrame_Process @0x51eb8/@0x51ee0 and EventMgr_Render @0x4c27c
  // poll CheckAndPlayBGM BEFORE the frame's element work; timerCB
  // @0x7ea9c polls again after the flush. The two polls per frame are
  // what defer a released same-ID re-request by one frame (S16-16).
  // EventMgr_Render @0x4bffc-@0x4c004 checks em+0x503 !== 0xff (gameover active)
  // and skips the entry poll (SM_checkAndPlayBgm @0x4c27c). The port's
  // byte is the mounted adapter: once the cleanup free retired its
  // input, the entry poll runs even though the op18 wait still holds
  // for this frame (a harness without the adapter keeps the old gate).
  const gameoverOwnsEntry = snap.wait === 'gameover'
    && host.gameover?.status?.().inputRetired !== true;
  if (!isCleanupFrame && !gameoverOwnsEntry && shell.menu === null && shell.leaf === null && !host.saves?.quickSavePopup) {
    audioPoll(c);
  }
  slice.mapBeforeSlice = session.mapId;
  c.syncRoP3SelectMount(snap); // [p3-G3] the select surface mounts with the wait
  if (snap.error) {
    c.canvas.dataset.rop3State = 'blocked';
    c.canvas.dataset.rop3VmState = 'blocked';
    return null;
  }
  return applyEventTouch(c, slice, snap);
}

/**
 * EventMgr_Proc 0x49948 consumes the latched point before Render.
 * @param {any} c
 * @param {any} slice
 * @param {any} snap
 * @returns {Promise<any>} the (possibly refreshed) snapshot, or null when the
 *   touch leg already painted this frame.
 */
async function applyEventTouch(c, slice, snap) {
  // (Extracted production slices without the EventMgr latch keep the
  // pre-S22-04 frame path: the function is then absent.)
  const eventTouch = typeof c.consumeRoP3EventTouch === 'function' ? c.consumeRoP3EventTouch() : null;
  if (eventTouch === 'popup') {
    let live;
    try { live = c.rop3.session.snapshot(); } catch { return null; }
    if (live.wait !== 'popup') {
      // closeEvtPopup cleared the descriptor; tickMovie resumes next frame.
      const mfBeforePopupClose = c.rop3.session?._mainFrameCount;
      await c.rop3RenderRoomWithBand({ elapsedMs: slice.sliceWallMs });
      if (c.rop3.session?._mainFrameCount === mfBeforePopupClose) {
        try { c.rop3.session.mainFrameProcess?.(); } catch { /* expected: counter owner */ }
      }
      if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
      return null;
    }
    return live;
  }
  if (eventTouch === 'skip:0x23' || eventTouch === 'closeUp') {
    try { return c.rop3.session.snapshot(); } catch { return null; }
  }
  return snap;
}

// EventMgr_Render @0x4bfe4: checks em+0x503 (gameover @0x4c040) and em+0x5c9
// (credits staff @0x4c04c) both at frame start AND immediately after
// EventMgr_tickEvent @0x4c024, dispatching to drawGameOver or drawStaff
// without painting a room frame. The check is synchronous: an ordinary
// frame must reach its owner's Process/Render without a microtask
// suspension (rop3Pump starts this slice with void and paints after it).
/**
 * @param {any} c
 * @param {any} wait
 * @returns {string|null} the terminal element that owns this frame.
 */
function rop3TerminalOwner(c, wait) {
  const host = hostOf(c);
  if (wait === 'gameover' || host?.gameover?.status?.()?.mounted) return 'gameover';
  if (wait === 'credits' || host?.credits?.status?.()?.mounted) return 'credits';
  return null;
}

/**
 * MainFrame_Render terminal tail.
 * @param {any} c
 * @returns {boolean}
 */
function finishRoP3Terminal(c) {
  const frame = c.state.frame;
  rop3MissionPopSlice(c);
  if (frame.waitOverlayLaid) frame.waitOverlayLaid = false;
  else rop3PaintMissionPopupOverlay(c);
  if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
  return true;
}

/**
 * @param {any} c
 * @returns {number} the terminal frame cadence (50 ms menu floor).
 */
function terminalFramePeriod(c) {
  const period = c.state.frame.periodMs;
  return Math.max(50, typeof period === 'number' && Number.isFinite(period) ? period : 50);
}

/**
 * EventMgr_tickMovie gameover cleanup arm (black fill 0x442e4 / free
 * 0x43548): the wait, the teardown and the resolve belong to the next slice.
 * @param {any} c
 * @returns {boolean}
 */
function dispatchCleanupFrame(c) {
  const ctx2d = c.renderer?.ctx
    ?? (typeof c.canvas?.getContext === 'function' ? c.canvas.getContext('2d') : null);
  if (ctx2d) {
    ctx2d.globalAlpha = 1;
    ctx2d.fillStyle = '#000';
    ctx2d.fillRect(0, 0, c.canvas.width || 240, c.canvas.height || 400);
  }
  if (c.canvas?.dataset) {
    c.canvas.dataset.rop3CleanupFrame = '1';
  }
  // Native freeGameOver @0x43548 runs INSIDE this black draw (the
  // state-4 arm @0x4435c tail @0x4453c): the 0xff write @0x43568
  // releases input ownership now, while the interpreter
  // continuation (tickMovie release @0x49f70 + tick @0x4bf6c) waits
  // for the next frame. Retire the adapter's input here; the wait,
  // the teardown and the resolve still belong to the next slice.
  try { hostOf(c)?.gameover?.retireInputOnCleanup?.(); } catch { /* expected: reducer */ }
  if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
  return true;
}

/**
 * drawGameOver 0x4c270 / freeGameOver 0x43548.
 * @param {any} c
 * @param {number} terminalFrameMs
 * @returns {any}
 */
function dispatchGameOverTerminal(c, terminalFrameMs) {
  const host = hostOf(c);
  if (typeof c.ensureRoP3GameOverMount === 'function') c.ensureRoP3GameOverMount();
  if (typeof host?.gameover?.tick === 'function') {
    host.gameover.tick(terminalFrameMs);
    if (host.gameover.status().freed) {
      host.gameover.unmount();
      const refresh = typeof c.refreshRoP3RoomAfterTerminal === 'function' ? c.refreshRoP3RoomAfterTerminal() : null;
      if (refresh && typeof refresh.then === 'function') return refresh.then(() => finishRoP3Terminal(c));
    } else {
      try { host.gameover.paint(); } catch { /* expected: best-effort paint */ }
    }
  }
  return finishRoP3Terminal(c);
}

/**
 * drawStaff 0x4c264 / loadStaff 0x4637c.
 * @param {any} c
 * @param {number} terminalFrameMs
 * @returns {any}
 */
function dispatchCreditsTerminal(c, terminalFrameMs) {
  const host = hostOf(c);
  if (typeof c.ensureRoP3CreditsMount === 'function') c.ensureRoP3CreditsMount();
  if (typeof host?.credits?.tick === 'function') {
    host.credits.tick(terminalFrameMs);
    const crStatus = host.credits.status();
    if (crStatus.freed) {
      host.credits.unmount();
      const refresh = typeof c.refreshRoP3RoomAfterTerminal === 'function' ? c.refreshRoP3RoomAfterTerminal() : null;
      if (refresh && typeof refresh.then === 'function') return refresh.then(() => finishRoP3Terminal(c));
    } else {
      try { host.credits.paint(); } catch { /* expected: best-effort paint */ }
    }
  }
  return finishRoP3Terminal(c);
}

/**
 * EventMgr_Render 0x4bfe4 terminal dispatch (drawGameOver / drawStaff).
 * @param {any} c
 * @param {string} owner
 * @param {any} opts
 * @param {boolean} isCleanupFrame
 * @returns {any}
 */
function dispatchRoP3Terminal(c, owner, opts = {}, isCleanupFrame) {
  if (owner === 'gameover') {
    // EventMgr_tickMovie gameover arm @0x4a04c-@0x4a05c: while em+0x503
    // != 0xff the opcode stays BUSY (bne @0x4a058 -> return 1 @0x49f94).
    // Render @0x4c024 ticks BEFORE the em+0x503 check @0x4c040, which
    // branches to drawGameOver @0x4c270: black fill @0x442e4 first, and
    // only then the free (0xff write @0x43568). The HINT tail resumes on
    // the NEXT frame, so the cleanup frame holds the wait: no adapter
    // teardown, no resolve, no room refresh here.
    if (isCleanupFrame && opts.allowCleanup === true) return dispatchCleanupFrame(c);
    return dispatchGameOverTerminal(c, terminalFramePeriod(c));
  }
  if (owner === 'credits') return dispatchCreditsTerminal(c, terminalFramePeriod(c));
  return false;
}

/**
 * @param {any} c
 * @param {any} wait
 * @param {any} opts
 * @param {any} slice
 * @returns {any}
 */
function maybeDispatchRoP3Terminal(c, wait, opts, slice) {
  const owner = rop3TerminalOwner(c, wait);
  if (owner === null) return false;
  /** @param {any} handled @returns {boolean} */
  const finishPoll = /** @param {any} handled @returns {any} */ (handled) => {
    if (!handled) return false;
    if (!rop3SliceRetired(c)) {
      audioPoll(c);
    }
    return true;
  };
  const termRes = dispatchRoP3Terminal(c, owner, opts, slice.isCleanupFrame);
  if (termRes && typeof termRes.then === 'function') return termRes.then(finishPoll);
  return finishPoll(termRes);
}

/**
 * Slice-level ElementMgr dispatch: terminal check, wait owner and the
 * post-Render publish/drain tail.
 * @param {any} c
 * @param {any} snap
 * @param {any} slice
 * @returns {Promise<boolean>} true when the slice must stop after this frame.
 */
async function dispatchGameFrame(c, snap, slice) {
  const entryTerm = maybeDispatchRoP3Terminal(c, snap.wait, { allowCleanup: true }, slice);
  if ((entryTerm && typeof entryTerm.then === 'function') ? await entryTerm : entryTerm) return true;
  if (await dispatchWaitOwner(c, snap, slice)) return true;
  rop3ApplyCleanupFrame(c, slice.isCleanupFrame);
  // The world-touch verdict publisher is boot-module state that the
  // extracted production slices do not carry; call it only when the real
  // boot installed it.
  if (typeof c.rop3PublishWorldTouchResult === 'function') c.rop3PublishWorldTouchResult();
  c.rop3PublishWorld3Dispatch();
  drainSliceAudio(c);
  if (typeof c.rop3ConsumeMainMenuHandoff === 'function' && c.rop3ConsumeMainMenuHandoff()) return true;
  c.rop3FinishWorldDispatchJournal();
  return false;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} slice
 * @returns {Promise<boolean>} true when the wait owner ends the slice.
 */
async function dispatchWaitOwner(c, snap, slice) {
  const shell = shellOf(c);
  const host = hostOf(c);
  switch (snap.wait) {
    case 'dialogue':
      return await rop3HandleDialogueSlice(c, snap, slice);
    case 'select':
      await rop3HandleSelectSlice(c, snap, slice);
      return false;
    case 'popup':
      await rop3HandlePopupSlice(c, snap, slice);
      return false;
    case 'closeUp':
      return await rop3HandleCloseUpSlice(c, slice);
    case 'minigame':
      rop3HandleMiniSlice(c, slice.sliceWallMs);
      return false;
    default:
      break;
  }
  if (c.state.mini.active) {
    rop3HandleMiniSlice(c, slice.sliceWallMs);
    return false;
  }
  // Native TimerPause/RTimerPause/PlaytimePause(1) while a menu leaf
  // owns the frame (GAME_MENU_OPEN_SEQUENCE): the VM holds its wait —
  // the shell machines step synchronously on input, never here.
  // [SB-03/P3-C04] The in-room QuickSave notice owns the frame
  // (QuickSave_OnMsgOpen @0x530cc pause trio, banked + frozen by the
  // machine's pauseRoP3Timers(true) seam call): the VM must NOT tick
  // here — its room-idle tail would resume + accrue + poll
  // (pauseRoP3Timers(false) + advanceGameClock) under the notice.
  // The band repaint is rop3QuickSaveBandSlice's; on dismiss the
  // room-idle arm below re-anchors with no charge for the dwell
  // (GameFrame_Process resume edge @0x51f28/34/40).
  if (shell.menu === null && shell.leaf === null
    && !(snap.wait === null && host.saves?.quickSavePopup)) {
    return await rop3HandleRoomOrTimedSlice(c, snap, slice);
  }
  return false;
}

/**
 * S13-02: prevent the unconditional slice-tail drain from consuming the
 * minigame-return header/reassert before its loader frame. A loader that
 * already swapped the map and requested another one is a completed load: its
 * header/entry/reassert drain here.
 * @param {any} c
 * @returns {void}
 */
function drainSliceAudio(c) {
  const session = c.rop3.session;
  if (!(session?.wait === 'loader'
    && (session?._rop3Loader == null || session._rop3Loader.reason === 'minigame-return'))) drainRoP3Audio(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
function drainRoP3Audio(c) {
  c.drainRoP3Audio();
}

/**
 * Post-dispatch tail: map-change refresh, landing anchor, paint tail and the
 * post-frame publish/overlay work.
 * @param {any} c
 * @param {any} slice
 * @returns {Promise<void>}
 */
async function finishGameFrame(c, slice) {
  const session = c.rop3.session;
  const shell = shellOf(c);
  if (!slice.isCleanupFrame && session.mapId !== slice.mapBeforeSlice
    && shell.menu === null && shell.leaf === null) {
    // A pump-time transition (delay/yield pacing walks that land after
    // the tap instant): re-anchor the renderer AND the world cursor to
    // the VM's new map instead of painting/navigating the old one.
    try {
      c.rop3.syncSceneFromVm();
      await c.rop3RenderRoomWithBand();
      c.state.session.fx.lastMap = session.mapId;
      c.rop3ResetWorldNav(); // Cursor_initValue + Map_initVar on the new map
    } catch (error) {
      recordHostError(c, error);
    }
  }
  // [P3-C20] A continued run's entry tail finishes at the first true room
  // idle: re-anchor the world nav so the published camera is the live VM's
  // (the entry's op3 camera moves run AFTER its player waits).
  const fx = c.state.session.fx;
  if (fx?.landingAnchor && session.wait === null && (session.funcQueue?.length ?? 0) === 0
    && shell.menu === null && shell.leaf === null) {
    fx.landingAnchor = false;
    c.rop3ResetWorldNav();
  }
  // timerCB @0x7ea6c: render -> flush -> CheckPlayBGM @0x7ea9c. This is
  // the post-flush poll of the frame just painted (the pre-poll above
  // was the next frame's Process/EventMgr poll in native order).
  if (rop3SliceRetired(c)) return;
  if (c.state.frame.activePaintTail) await c.state.frame.activePaintTail;
  // MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624 and tails
  // SM_StopSound @0x8a434. A hide during the awaited owner paint stops
  // this frame too: no post-flush CheckPlayBGM @0x7ea9c, no post-frame
  // publish/overlay work may resume a suspended slice.
  if (rop3SliceRetired(c)) return;
  audioPoll(c);
  if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
  rop3MissionPopSlice(c); // MissionData_drawPop (one MainFrame_Render frame)
  if (!slice.isCleanupFrame) rop3PaintWaitOverlays(c);
}

// ------------------------- dialogue / select frames -----------------------

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function rop3PaintSelectBattleLayer(c) {
  try {
    await c.rop3.prepareDialogueFaces?.();
    // [battle staging] the select frame reads the same resident bank
    // (EventMgr_battleStart @0x4a0ec / Gbm_CreateGbmData @0x4a118):
    // settle it before committing, and skip the frame when its owner
    // retired mid-load (the select surface below still paints). A
    // hide (MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624
    // with no pending continuation) or a boot/menu owner change
    // retires the battle layer the same way.
    const shell = shellOf(c);
    const selectStageMenu = shell ? (shell.menu ?? null) : null;
    const selectStageLeaf = shell ? (shell.leaf ?? null) : null;
    /** @returns {boolean} */
    const selectStageCurrent = () => (typeof c.gate === 'undefined' || c.gate.isCurrent(c.token))
      && !c.state.frame.appHidden
      && (!shellOf(c) || ((shellOf(c).menu ?? null) === selectStageMenu && (shellOf(c).leaf ?? null) === selectStageLeaf));
    const battleReady = typeof c.rop3.prepareBattleArt === 'function'
      ? await c.rop3.prepareBattleArt({ isCurrent: selectStageCurrent }) : true;
    if (battleReady === true) {
      c.rop3.paintBattleFrame?.({
        nameOf: /** @param {any} src @returns {any} */ (src) => (src?.kind === 'char'
          ? c.rop3ShellCatalog(getCharName, src.id)
          : (c.rop3.pack3?.contentJson?.textBanks?.['t/T_GAME']?.entries?.[src?.index] ?? null)),
      });
    }
  } catch (error) { c.canvas.dataset.rop3BattleError = String((/** @type {any} */ (error))?.message ?? error); }
}

/**
 * @param {any} c
 * @param {boolean} includeMainWord
 * @returns {number|null}
 */
function rop3ResolvePopupFrameNo(c, includeMainWord) {
  if (includeMainWord && typeof c.rop3MainFrameWord === 'function') return c.rop3MainFrameWord();
  if (typeof c.rop3.evtClockNo === 'function') return c.rop3.evtClockNo();
  const session = c.rop3.session;
  if (Number.isInteger(session._mainFrameCount)) return session._mainFrameCount;
  return typeof session.frameCount === 'function' ? session.frameCount() : null;
}

/**
 * EventMgr_Render 0x4c168 isNtPopup -> 0x4c350 drawEvtPopup 0x42368 over
 * the room, in this same frame (the QuickMenu owns its own notice).
 * @param {any} c
 * @param {any} live
 * @returns {Promise<void>}
 */
async function paintProducedPopup(c, live) {
  if (shellOf(c).leaf?.kind === 'item' && shellOf(c).leaf.qm) return;
  await c.rop3RenderRoomWithBand();
  const frameNo = rop3ResolvePopupFrameNo(c, false);
  const p = live.popup ?? c.rop3.session.popup;
  const gm = c.state.art.content?.textBanks?.['t/T_GM']?.entries ?? [];
  c.rop3.paintAcquisition(p, {
    item: /** @param {any} id @returns {any} */ (id) => c.rop3ShellCatalog(getRoP3ItemName, id),
    char: /** @param {any} id @returns {any} */ (id) => c.rop3ShellCatalog(getCharName, id),
    keyword: /** @param {any} id @returns {any} */ (id) => c.rop3ShellCatalog(getKeywordSubect, id),
    profile: /** @param {any} id @returns {any} */ (id) => c.rop3ShellCatalog(getProfileSubect, id),
    message: /** @param {any} id @returns {any} */ (id) => gm[id] ?? null,
  }, { frameNo });
}

/**
 * Paint the wait a deferred tickEvent (0x4bf08/0x4bf6c) has just produced
 * in THIS scheduled EventMgr_Render frame. The caller's one session.tick
 * already owns the frame's clock advance (0x4c024), so this runs only the
 * wait's own draw: drawText/drawBattleSelect 0x4c284/0x4c368,
 * drawEvtPopup 0x4c350, or the room render. Never tick again.
 * @param {any} c
 * @param {any} live
 * @param {number} sliceWallMs
 * @returns {Promise<void>}
 */
async function rop3PaintProducedWait(c, live, sliceWallMs) {
  c.syncRoP3SelectMount(live);
  if (live.wait === 'dialogue' && live.dialogue?.rawText) {
    c.syncRoP3DialoguePaging(live);
    await c.rop3PaintRoomAndDialogue(live.dialogue.rawText, {
      page: c.state.dialogue.pageIndex,
      mode: live.dialogue?.mode ?? 0,
      opcode: live.dialogue?.opcode ?? null,
      battleFace: live.dialogue?.battleFace === true,
      charId: live.dialogue?.charId ?? null,
      elapsedMs: sliceWallMs,
    });
    return;
  }
  if (live.wait === 'select') {
    await c.rop3PaintRoomAndDialogue(live.dialogue?.rawText ?? '');
    await rop3PaintSelectBattleLayer(c);
    const sliceNow = wallNow(c);
    try { hostOf(c).select.paint(sliceWallMs, sliceNow); } catch (error) { c.canvas.dataset.rop3SelectError = String((/** @type {any} */ (error))?.message ?? error); }
    return;
  }
  if (live.wait === 'popup') {
    await paintProducedPopup(c, live);
    return;
  }
  if (live.wait === 'closeUp') {
    // EventMgr_Render @0x4c408 drawCloseUp @0x4684c in this frame.
    await c.rop3RenderRoomWithBand();
    return;
  }
  if (live.wait !== 'minigame' && live.wait !== 'gameover'
    && live.wait !== 'credits' && c.rop3.session.lastFrameNoDraw !== true) {
    await c.rop3RenderRoomWithBand();
  }
}

/**
 * [P3-S21-06] The resumed script installed a select (op90 via
 * EventMgr_onFunctions 0x4aef0 -> EventMgr_setSelect 0x430c8): the SAME
 * EventMgr_Render 0x4bfe4 draws the prompt and the select
 * (0x4c284/0x4c32c -> drawSelect 0x491e0). Mount and paint that owner now,
 * exactly like a live select frame — but without a second interpreter tick
 * (the retire above is this frame's tickEvent 0x4c024).
 * @param {any} c
 * @param {any} live
 * @param {number} sliceWallMs
 * @returns {Promise<void>}
 */
async function rop3PaintResumedSelectAfterTapClose(c, live, sliceWallMs) {
  c.syncRoP3SelectMount(live);
  c.state.frame.selectFrameNo = (c.state.frame.selectFrameNo + 1) % 10;
  await c.rop3PaintRoomAndDialogue(live.dialogue?.rawText ?? '');
  // [rop3-parity-faces] ops 87/88 inside an argument battle: Render
  // @0x4c150 draws drawBattleFace (+0x74) and drawBattleSelect (+0x75)
  await rop3PaintSelectBattleLayer(c);
  // EventMgr_drawSTimer @0x48ec0-@0x48ee8 reads the CURRENT wall
  // clock before @0x48ff8 draws the strip, so this frame's
  // pending interval belongs to THIS draw (S21-18).
  const sliceNow = wallNow(c);
  try { hostOf(c).select.paint(sliceWallMs, sliceNow); } catch (error) { c.canvas.dataset.rop3SelectError = String((/** @type {any} */ (error))?.message ?? error); }
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} slice
 * @returns {Promise<void>}
 */
async function rop3PaintResumedAfterTapClose(c, live, slice) {
  if (live.wait === 'dialogue' && live.dialogue?.rawText) {
    c.syncRoP3DialoguePaging(live);
    await c.rop3PaintRoomAndDialogue(live.dialogue.rawText, {
      page: c.state.dialogue.pageIndex,
      mode: live.dialogue?.mode ?? 0,
      opcode: live.dialogue?.opcode ?? null,
      battleFace: live.dialogue?.battleFace === true,
      charId: live.dialogue?.charId ?? null,
    });
    return;
  }
  if (await rop3DrawTerminalFrame(c, live)) {
    // the resumed script entered a terminal; it drew this frame
    return;
  }
  if (live.wait === 'select') {
    await rop3PaintResumedSelectAfterTapClose(c, live, slice.sliceWallMs);
    return;
  }
  if (c.rop3.session.lastFrameNoDraw !== true
    && !(Number.isInteger(c.rop3.session.game?.titleBannerStep) && c.rop3.session.game.titleBannerStep >= 0)) {
    const eventCompleted = live.wait === null && c.rop3.session?._frameWasEvent === true;
    if (!eventCompleted) {
      await c.rop3RenderRoomWithBand();
      c.state.frame.waitFrameRepainted = true;
    }
  }
}

/**
 * [P3-S21-06] EventMgr_checkTouchPoint 0x49878 injects the latched -5 during
 * EventMgr_Proc 0x49948..0x49958. In the SAME delivery EventMgr_Render
 * 0x4bfe4 runs tickEvent 0x4c024: tickMovie 0x4bf08 finds textId -1
 * (initTextBox 0x48b8c cleared it in the key arm 0x48c84) and 0x4bf6c
 * resumes the script, installing the next owner. Paint that owner now — never
 * a blank box with the script parked until the following frame.
 * @param {any} c
 * @param {any} slice
 * @returns {Promise<void>}
 */
async function rop3HandleDialogueTapClose(c, slice) {
  const session = c.rop3.session;
  if (typeof session.dialogueClosePending === 'function' && session.dialogueClosePending()) {
    session.tick(slice.sliceWallMs, c.state.frame.pumpLastTs);
  } else {
    session.retireAckedDialogue?.();
  }
  drainRoP3Audio(c);
  const live = session.snapshot();
  const tapTerm = maybeDispatchRoP3Terminal(c, live.wait, undefined, slice);
  if ((tapTerm && typeof tapTerm.then === 'function') ? await tapTerm : tapTerm) return;
  await rop3PaintResumedAfterTapClose(c, live, slice);
  if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} extraOpts
 * @returns {Promise<void>}
 */
async function rop3PaintDialogueTouchStep(c, live, extraOpts) {
  c.syncRoP3DialoguePaging(live);
  await c.rop3PaintRoomAndDialogue(live.dialogue?.rawText ?? '', {
    page: c.state.dialogue.pageIndex,
    mode: live.dialogue?.mode ?? 0,
    opcode: live.dialogue?.opcode ?? null,
    battleFace: live.dialogue?.battleFace === true,
    charId: live.dialogue?.charId ?? null,
    ...extraOpts,
  });
  if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
}

/**
 * [S05-02] Process pending touch point for dialogue during EventMgr_Proc
 * phase (EventMgr_Proc 0x49924 -> checkTouchPoint 0x49878: calls
 * EventMgr_KeyPressed(-5)).
 * @param {any} c
 * @param {any} curSnap
 * @param {any} slice
 * @returns {any}
 */
function rop3HandleDialogueTouch(c, curSnap, slice) {
  const dialogueTouch = c.state.frame.dialogueTouchPending ?? c.rop3?.dialogueTouchPending ?? null;
  if (dialogueTouch === null) return false;
  c.state.frame.dialogueTouchPending = null;
  if (c.rop3) c.rop3.dialogueTouchPending = null;
  if (curSnap.skipping === true) return false;
  const step = c.rop3AdvanceDialogueTap();
  if (step === 'page') {
    return rop3PaintDialogueTouchStep(c, c.rop3.session.snapshot(), { animate: false }).then(() => true);
  }
  if (step === 'close') {
    return rop3HandleDialogueTapClose(c, slice).then(() => true);
  }
  if (!Number.isInteger(curSnap.dialogue?.dwell)) {
    return rop3PaintDialogueTouchStep(c, c.rop3.session.snapshot(), {
      elapsedMs: slice.sliceWallMs,
      animate: true,
      advance: true,
    }).then(() => true);
  }
  return false;
}

/**
 * [rop3-parity-vm] a COUNTED box (op48/54/55 dwell != 1) closes itself on the
 * event frame clock and ignores OK. Native frame order: EventMgr_Render
 * 0x4c024 tickEvent -> tickMovie (tickTextBox's setCurLineLength step, THEN
 * the reveal test + the [em+0x80] dwell 0x49f40-0x49f6c) and only then
 * drawText. The VM tick reads the reveal the PREVIOUS paint left (frame k
 * sees k glyph steps, like native), then this frame paints.
 * @param {any} c
 * @param {any} slice
 * @returns {Promise<boolean>}
 */
async function rop3HandleDialogueDwellSlice(c, slice) {
  const session = c.rop3.session;
  session.tick(slice.sliceWallMs);
  drainRoP3Audio(c); // S16-11: dispatch the tick's script audio before painting
  const live = session.snapshot();
  const dwellTerm = maybeDispatchRoP3Terminal(c, live.wait, undefined, slice);
  if ((dwellTerm && typeof dwellTerm.then === 'function') ? await dwellTerm : dwellTerm) return true;
  if (slice.isCleanupFrame) {
    try { session.dialogueRevealStep?.({ consumeOnly: true }); } catch { /* expected: best-effort */ }
    return false;
  }
  if (live.wait === 'dialogue' && live.dialogue?.rawText) {
    c.syncRoP3DialoguePaging(live);
    await c.rop3PaintRoomAndDialogue(live.dialogue.rawText, {
      page: c.state.dialogue.pageIndex,
      mode: live.dialogue?.mode ?? 0,
      opcode: live.dialogue?.opcode ?? null,
      battleFace: live.dialogue?.battleFace === true,
      charId: live.dialogue?.charId ?? null,
      elapsedMs: null, // the tick above already advanced MC_knlCurrentTime
    });
    return false;
  }
  if (session.lastFrameNoDraw !== true
    && !(Number.isInteger(session.game?.titleBannerStep) && session.game.titleBannerStep >= 0)) {
    // [P3-S21-V01] The counted box exhausted its dwell: EventMgr_tickMovie
    // @0x49f18/@0x49f54-@0x49f6c calls EventMgr_initTextBox @0x48b8c
    // (textId -1 @0x48bb4) and EventMgr_tickEvent resumes the script on
    // this same Render (@0x4bf08-@0x4bf74). EventMgr_Render @0x4bfe4
    // then draws the active owner: the room map @0x4c294 for the next
    // delay/effect wait, and isTalkState @0x417a4 reads the negative
    // textId so no textbox is drawn. Only a true event completion
    // (@0x4c028 cmp -> @0x4c02c beq @0x4c248) returns without drawing.
    const eventCompleted = live.wait === null && session?._frameWasEvent === true;
    if (!eventCompleted) {
      await c.rop3RenderRoomWithBand();
      c.state.frame.waitFrameRepainted = true;
    }
  }
  return false;
}

/**
 * Fast-forward owns progress (EventMgr_movieSkip 0x37a5c via tickSkipping:
 * dialogue waits are discarded in the same tick). advanceDialogue would be a
 * skip-gated no-op here and stall the drain, so the frame is ticked, never
 * single-stepped.
 * @param {any} c
 * @param {any} slice
 * @returns {Promise<boolean>}
 */
async function rop3HandleDialogueSkipSlice(c, slice) {
  const session = c.rop3.session;
  session.tick(50);
  drainRoP3Audio(c); // S16-11: the tick's op92 requests before any paint
  // EventMgr_movieSkip's op44/45 arm @0x49b6c draws the battle face
  // inside this frame's tickEvent; paint that recorded call list at
  // its native point, before Render's own draws.
  try { session.paintBattleMovieSkip?.(); } catch (error) { c.canvas.dataset.rop3BattleError = String((/** @type {any} */ (error))?.message ?? error); }
  const live = session.snapshot();
  const skipTerm = maybeDispatchRoP3Terminal(c, live.wait, undefined, slice);
  if ((skipTerm && typeof skipTerm.then === 'function') ? await skipTerm : skipTerm) return true;
  // EventMgr_Render @0x4c024-@0x4c02c: a tickEvent that ends the
  // event returns 0 and Render returns before every draw — the
  // framebuffer is kept for this timer frame (GameFrame_Render
  // draws the room on the following frame). That completion gate
  // is separate from the op24 lastFrameNoDraw gate.
  // EventMgr_Render @0x4c034 returns before every draw while the
  // skip byte still holds. When this frame's tickEvent stopped the
  // skip (op87 @0x4aed8 stopSkip/setSelect), Render draws the new
  // wait in the same frame (@0x4c368) after ONE clock advance.
  const skipEventCompleted = live.wait === null
    && (session.funcQueue?.length ?? 0) === 0
    && session?._frameWasEvent === true;
  if (live.skipping !== true && !skipEventCompleted) {
    // S14-03: that same Render's room paint owns the one
    // EventMgr frame step (S09-V01), so do not also step here.
    await rop3PaintProducedWait(c, live, slice.sliceWallMs);
  } else {
    c.rop3.stepDialogueSkipClock?.(); // S09-V01: skip frame steps the event clock
  }
  return false;
}

/**
 * EventMgr_tickEvent 0x4bf08/0x4bf6c: the frame after keyPressedInTextBox
 * 0x48c84 (initTextBox) or 0x48ccc (initBattleTextBox) dispatches the next
 * instruction. Render then draws that result. The tick returns before the
 * select timer, so this opening frame does not also advance it.
 * @param {any} c
 * @param {any} slice
 * @returns {Promise<boolean>}
 */
async function rop3HandleDialogueClosePendingSlice(c, slice) {
  const session = c.rop3.session;
  session.tick(slice.sliceWallMs, c.state.frame.pumpLastTs);
  drainRoP3Audio(c);
  const live = session.snapshot();
  const closeTerm = maybeDispatchRoP3Terminal(c, live.wait, undefined, slice);
  if ((closeTerm && typeof closeTerm.then === 'function') ? await closeTerm : closeTerm) return true;
  // Render now draws the dispatched wait (text, choice, popup or
  // close-up) in this same frame; no second clock advance.
  if (!(await rop3DrawTerminalFrame(c, live))) {
    await rop3PaintProducedWait(c, live, slice.sliceWallMs);
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} curSnap
 * @param {any} slice
 * @returns {Promise<boolean>}
 */
async function rop3HandleDialogueSlice(c, curSnap, slice) {
  const dlgTouch = rop3HandleDialogueTouch(c, curSnap, slice);
  if ((dlgTouch && typeof dlgTouch.then === 'function') ? await dlgTouch : dlgTouch) return true;
  if (curSnap.skipping === true) return await rop3HandleDialogueSkipSlice(c, slice);
  if (Number.isInteger(curSnap.dialogue?.dwell)) return await rop3HandleDialogueDwellSlice(c, slice);
  if (slice.isCleanupFrame) {
    try { c.rop3.session.dialogueRevealStep?.({ consume: true }); } catch { /* expected: best-effort */ }
    return false;
  }
  if (typeof c.rop3.session.dialogueClosePending === 'function' && c.rop3.session.dialogueClosePending()) {
    return await rop3HandleDialogueClosePendingSlice(c, slice);
  }
  const text = curSnap.dialogue?.rawText ?? '';
  if (text) {
    // [p3-G3] Paint the CURRENT held page (the tap/OK leg owns the
    // page cursor); the wait is never advanced here.
    c.syncRoP3DialoguePaging(curSnap);
    await c.rop3PaintRoomAndDialogue(text, {
      page: c.state.dialogue.pageIndex,
      mode: curSnap.dialogue?.mode ?? 0,
      opcode: curSnap.dialogue?.opcode ?? null,
      battleFace: curSnap.dialogue?.battleFace === true,
      charId: curSnap.dialogue?.charId ?? null,
      // A held frame is a whole EventMgr_Render frame: the particle
      // wall clock is MC_knlCurrentTime (ParticleOnIdle @0x85f40),
      // not the RoP3_TICK_MS constant (the frame period is 1000/fps).
      elapsedMs: slice.sliceWallMs,
    });
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} curSnap
 * @param {any} slice
 * @returns {Promise<void>}
 */
async function rop3HandleSelectSlice(c, curSnap, slice) {
  const session = c.rop3.session;
  if (shellOf(c).menu !== null || shellOf(c).leaf !== null) {
    // [p3-G3] select-right-softkey-opens-menu: the -16 arm of
    // EventMgr_KeyPressed @0x49804 opens the GameMenu OVER the parked
    // select and pauses the clocks; while the shell owns the frame
    // the select wait holds untouched.
    // S10-11: MainFrame_Process @0x6e4d8 advances the shared counter every frame;
    // menu frames over select must keep parity for closePhase (@0x493f8).
    session.mainFrameProcess?.();
    if (session) session.gameFrameCount = session._mainFrameCount;
    return;
  }
  // [S01-04] Native EventMgr_Proc @0x49924: poll and consume latched touch via
  // EventMgr_checkTouchPoint @0x49878 before clearing with MainFrame_initTouchPoint @0x6e1d8.
  const pending = c.state.frame.selectTouchPending;
  if (pending !== null && pending !== undefined) {
    c.state.frame.selectTouchPending = null;
    c.syncRoP3SelectMount(curSnap);
    hostOf(c).select.handlePointer(pending.lx, pending.ly);
  }
  // [p3-G3] The live select frame: EventMgr_Render @0x4bfe4 draws
  // map -> prompt text -> the select box (rows + cursor + STimer),
  // and the frame still ticks the native countdown
  // (advanceGameTime @ tick: timer expiry commits the cursor row,
  // the answered close-fade runs to its release). The WAIT belongs
  // to the player: taps and keys answer it through the mounted
  // select surface, never here.
  let sliceNow = null;
  if (!slice.isCleanupFrame) {
    c.state.frame.selectFrameNo = (c.state.frame.selectFrameNo + 1) % 10;
    await c.rop3PaintRoomAndDialogue(curSnap.dialogue?.rawText ?? '');
    // [rop3-parity-faces] ops 87/88 inside an argument battle: Render
    // @0x4c150 draws drawBattleFace (+0x74) and drawBattleSelect (+0x75)
    await rop3PaintSelectBattleLayer(c);
    // EventMgr_drawSTimer @0x48ec0-@0x48ee8 reads the CURRENT wall clock
    // before @0x48ff8 draws the strip, so this frame's pending interval
    // belongs to THIS draw (S21-18); the tick below then keeps the
    // native post-draw close-phase progression (@0x493f8-@0x4941c).
    // S10-01 / S18-03: one draw = one wall sample (MC_knlCurrentTime,
    // the same integer wall domain as STimerPause(0) @0x428c8). The
    // painter preview and the VM banking below share this draw
    // timestamp (native bank + now - start @0x48ec0-0x48f18), never
    // the pump-to-pump slice interval or the rAF origin.
    sliceNow = wallNow(c);
    try { hostOf(c).select.paint(slice.sliceWallMs, sliceNow); } catch (error) { c.canvas.dataset.rop3SelectError = String((/** @type {any} */ (error))?.message ?? error); }
  }
  // EventMgr_STimerOn/Pause/drawSTimer @0x429f8/@0x4288c/@0x48d64 read
  // MC_knlCurrentTime: the select countdown accrues the draw-time
  // interval from its own STimer anchor (same wall-clock origin as
  // selectTimerStart, so the key-to-draw interval is counted).
  if (sliceNow === null) sliceNow = wallNow(c);
  session.tick(slice.sliceWallMs, sliceNow);
}

/**
 * @param {any} c
 * @param {any} curSnap
 * @param {any} slice
 * @returns {Promise<void>}
 */
async function rop3HandlePopupSlice(c, curSnap, slice) {
  // [p3-G3] popup waits hold for the OK tap / OK key
  // (dismissPopup above the EventMgr @0x49730 text wait arm).
  if ((shellOf(c).leaf?.kind === 'item' && shellOf(c).leaf.qm) || slice.isCleanupFrame) {
    // QuickMenu_Render @0x89cfc draws the notice over the bag (rop3QuickMenuSlice).
    return;
  }
  const mfBeforePopupRoom = c.rop3.session?._mainFrameCount;
  // [rop3-parity-acquire] EventMgr_drawEvtPopup @0x42368 over the room
  // (the held EventMgr_Render frame owns the particle wall clock).
  await c.rop3RenderRoomWithBand({ elapsedMs: slice.sliceWallMs });
  // [P3-S21-V02 / S11-04 / S19-01] MainFrame_Process @0x6e4d8 runs once per
  // timer frame: heldRenderFrame inside rop3RenderRoomWithBand steps it on
  // the live boot; a harness that stubs rop3RenderRoomWithBand steps it here.
  if (c.rop3.session?._mainFrameCount === mfBeforePopupRoom) {
    try { c.rop3.session.mainFrameProcess?.(); } catch { /* expected: counter owner */ }
  }
  const frameNo = rop3ResolvePopupFrameNo(c, true);
  const p = curSnap.popup ?? c.rop3.session.popup;
  const gm = c.state.art.content?.textBanks?.['t/T_GM']?.entries ?? [];
  c.rop3.paintAcquisition(p, {
    item: /** @param {any} id @returns {any} */ (id) => c.rop3ShellCatalog(getRoP3ItemName, id),
    char: /** @param {any} id @returns {any} */ (id) => c.rop3ShellCatalog(getCharName, id),
    keyword: /** @param {any} id @returns {any} */ (id) => c.rop3ShellCatalog(getKeywordSubect, id),
    profile: /** @param {any} id @returns {any} */ (id) => c.rop3ShellCatalog(getProfileSubect, id),
    message: /** @param {any} id @returns {any} */ (id) => gm[id] ?? null,
    // [P3-S21-V02] EventMgr_drawDnArrow @0x42204 reads the global
    // MainFrame_Get() word ([0] read at 0x42214-0x4221c, signed
    // remainder 10 at 0x42220-0x42238, draw while <= 4 at
    // 0x4223c-0x42244). No local mod-10 blink counter: the shared
    // word keeps its resets and the 1000,1001 -> 0 wrap.
  }, { frameNo });
}

/**
 * [P3-C20] op53 close-up hold: the player's OK (KeyPressed 0x497dc-0x497f4
 * clears [em+0x7c]) is the only release, but the frame still runs tickMovie's
 * close-up class 0x4a060 (BUSY while [0x7c] != 0, 0x4a06c), so a released
 * hold frees and resumes on the NEXT frame (0x4a070). The VM accrues no
 * clock here (it banks only at room idle).
 * @param {any} c
 * @param {any} slice
 * @returns {Promise<boolean>}
 */
async function rop3HandleCloseUpSlice(c, slice) {
  const session = c.rop3.session;
  session.tick(slice.sliceWallMs);
  drainRoP3Audio(c); // S16-11: op92 at the opcode, before the close-up repaint
  // [P3-C22] EventMgr_Render @0x4bfe4 draws EVERY hold frame: Map_drawMap @0x4c294 (hidden), then
  // drawCloseUp @0x4c408 -> @0x4684c (the load snapshot blit @0x468c8 + drawCloseUpImage @0x50b64).
  // A released hold frees on this tick (@0x4a084); paint what the resumed script parked on.
  const live = session.snapshot();
  const cuTerm = maybeDispatchRoP3Terminal(c, live.wait, undefined, slice);
  if ((cuTerm && typeof cuTerm.then === 'function') ? await cuTerm : cuTerm) return true;
  if (slice.isCleanupFrame) return false;
  if (live.wait === 'dialogue' && live.dialogue?.rawText) {
    c.syncRoP3DialoguePaging(live);
    await c.rop3PaintRoomAndDialogue(live.dialogue.rawText, {
      page: c.state.dialogue.pageIndex, mode: live.dialogue?.mode ?? 0, opcode: live.dialogue?.opcode ?? null,
      battleFace: live.dialogue?.battleFace === true, charId: live.dialogue?.charId ?? null,
    });
  } else {
    await c.rop3RenderRoomWithBand();
  }
  return false;
}

/**
 * MiniGame_Render frame: the minigame owns the frame (wall tick for the
 * countdown plus the frame-counted rules).
 * @param {any} c
 * @param {number} sliceWallMs
 * @returns {void}
 */
function rop3HandleMiniSlice(c, sliceWallMs) {
  const mini = c.state.mini.active;
  if (!mini) { c.mountRoP3Minigame(); return; }
  if (mini.loading === true) {
    // [P3-C40] LoadFrame_Process @0x6d8cc owns the frame: no MiniGame_Render, no minigame or room clock.
    return;
  }
  if (mini.state.done) return;
  // The minigame owns the frame: a wall-clock tick for the
  // countdown plus the frame-counted rules; MiniGame_Render runs
  // the room clock while PLAY is up (RoP2 pump parity).
  // Real elapsed ms since the last mini frame (MC_knlCurrentTime); a
  // direct slice without a pump falls back to the 50 ms frame.
  const pendMs = Number.isFinite(mini.wallPendingMs) ? mini.wallPendingMs : null;
  const wallMs = pendMs === null ? 50 : Math.floor(pendMs); // integer ms (MC_knlCurrentTime)
  mini.wallPendingMs = pendMs === null ? undefined : pendMs - wallMs; // the fraction carries
  mini.clockMs += wallMs;
  const miniBeforeStep = mini;
  c.rop3MiniStep({ type: 'tick', nowMs: mini.clockMs, frames: 1, wallMs, roomMs: sliceWallMs, roomWallMs: sliceWallMs });
  const miniStateAfter = miniBeforeStep.state;
  if (miniStateAfter.popup === ROP3_MG_POPUP.PLAY && !miniStateAfter.done) {
    c.state.session.sessionObj.minigameAdvanceClock(sliceWallMs); // GameFrame_drawTimer @0x5129c also reads MC_knlCurrentTime
  } else if (!miniStateAfter.done) {
    // ORIGINAL-BUG P3-S13-07: GameFrame_ShowNotify @0x50154 unpauses chapter/R clocks on resume, so popup frames bank dwell behind the card without polling.
    // [S13-07] MiniGame_Render's popup arm (@0x7dfc8 `ldrsb popup;
    // cmn #1; bne @0x7dff8`) tails to DrawPopUp and never reaches
    // drawTimer(1) @0x7dfe8, and it never re-pauses the room clocks
    // either. A clock resumed by GameFrame_ShowNotify @0x50168/
    // @0x50174 therefore keeps RUNNING behind the card: charge the
    // visible dwell on the banking seam (a still-paused clock accrues
    // nothing, @0x500fc) and never poll — alarms/expiry wait for the
    // first room-idle drawTimer(0) after the exit. The ROOM interval
    // is the slice's, not the local minigame's: ShowNotify restamps
    // the room anchor (@0x50114/@0x4fe1c) at the show instant while
    // the minigame's own wall clock resumes on its first frame.
    try { c.rop3.session.bankRoP3Timers(sliceWallMs); } catch { /* expected: clock owner */ }
  }
}

/**
 * [P3-S21-04] A delay/title/ramp frame that resumes the script into a text box
 * draws that resumed box in the SAME native Render (EventMgr_tickEvent ->
 * tickMovie release -> drawText 0x4c284). [S19-26] ...except on an op24 chain
 * hand-off frame (lastFrameNoDraw), where EventMgr_Render returns at 0x4c02c
 * before drawText.
 * @param {any} c
 * @param {any} waitBefore
 * @param {any} live
 * @param {any} slice
 * @returns {Promise<void>}
 */
async function rop3PaintRoomOrTimedResult(c, waitBefore, live, slice) {
  if (slice.isCleanupFrame || c.rop3.session.lastFrameNoDraw === true) return;
  if (waitBefore !== 'dialogue' && live.wait === 'dialogue' && live.dialogue?.rawText) {
    c.syncRoP3DialoguePaging(live);
    await c.rop3PaintRoomAndDialogue(live.dialogue.rawText, {
      page: c.state.dialogue.pageIndex,
      mode: live.dialogue?.mode ?? 0,
      opcode: live.dialogue?.opcode ?? null,
      battleFace: live.dialogue?.battleFace === true,
      charId: live.dialogue?.charId ?? null,
    });
    return;
  }
  if (Number.isInteger(c.rop3.session.game?.titleBannerStep) && c.rop3.session.game.titleBannerStep >= 0) return;
  // [P3-S21-16] EventMgr_Render @0x4c024 calls EventMgr_tickEvent; when the
  // event completes (0x4c028 cmp r0, #0 -> 0x4c02c beq 0x4c248), Render returns
  // immediately WITHOUT drawing Map or HUD. GameFrame_Render runs on the following
  // frame once its element is installed.
  const eventCompleted = waitBefore !== null && live.wait === null && c.rop3.session?._frameWasEvent === true;
  if (!eventCompleted) {
    await c.rop3RenderRoomWithBand();
    // QuickSave_Render @0x532c8 draws the EventMgr frame and then falls
    // through to the band @0x53300; the overlay tail re-applies the band
    // (and MissionData_drawPop) after this repaint, so an ending's
    // yield/delay tail keeps the notice visible.
    c.state.frame.waitFrameRepainted = true;
  }
}

/**
 * Room shell overlay frame (bag / notebook / GameMenu over the room).
 * @param {any} c
 * @param {number} sliceWallMs
 * @returns {boolean}
 */
function rop3HandleRoomShellOverlay(c, sliceWallMs) {
  const shell = shellOf(c);
  if (shell.leaf?.kind !== 'item' && !shell.leaf?.nb && shell.menu === null) return false;
  c.rop3PublishWorld3Dispatch();
  if (shell.leaf?.kind === 'item') c.rop3QuickMenuSlice(sliceWallMs);
  else if (shell.leaf?.nb) c.rop3NotebookSlice(sliceWallMs);
  else if (shell.menu !== null) rop3GameMenuSlice(c);
  rop3MissionPopSlice(c);
  if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
  return true;
}

/**
 * Room-idle / timed wait frame (delay, yield, screenFx, op62 title):
 * real elapsed ms for the clock cells (a direct slice without a pump
 * keeps the 50 ms frame). EventMgr_Render 0x4bfe4 ticks the script
 * (0x4c024) and draws THIS frame (0x4c294 / the title tail
 * 0x4c190-0x4c1a0), so the rAF pump renders every slice, banner
 * included: the extra rAF repaints replay this plan (S21-08).
 * GameFrame_Process 0x51ef4-0x51ef8: after the entry poll, the
 * first-draw flag SetFirstDraw 0x50338/0x50344 arms SM_PlayBg(1) on
 * the loaded latch. It runs once per GameFrame entry, before the tick
 * that clears [gf+4] (0x51eb8..0x51ee0 / _parFirstDrawReset).
 * @param {any} c
 * @param {any} curSnap
 * @param {any} slice
 * @returns {Promise<boolean>}
 */
async function rop3HandleRoomOrTimedSlice(c, curSnap, slice) {
  const session = c.rop3.session;
  // GameFrame_Process @0x51ef4-@0x51ef8: after the entry poll, the
  // first-draw flag SetFirstDraw @0x50338/@0x50344 arms SM_PlayBg(1) on
  // the loaded latch. It runs once per GameFrame entry, before the tick
  // that clears [gf+4] (@0x51eb8..@0x51ee0 / _parFirstDrawReset).
  if (curSnap.wait === null && (session.funcQueue?.length ?? 0) === 0
    && shellOf(c).menu === null && shellOf(c).leaf === null && !hostOf(c).saves?.quickSavePopup
    && session._parFirstDraw === true) {
    // ORIGINAL-BUG P3-S16-13: the native first-draw PlayBg resurrects the loaded latch after an event's op91(-1); the port keeps it.
    try { hostOf(c).audio.handle({ type: 'firstDraw' }); } catch { /* expected: reducer */ }
  }
  if (slice.retiredEventEnded) {
    if (slice.isCleanupFrame) rop3ApplyCleanupFrame(c, true);
    else await c.rop3RenderRoomWithBand();
    if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
    return true;
  }
  const waitBefore = curSnap.wait;
  session.tick(slice.sliceWallMs);
  const live = session.snapshot();
  if (waitBefore === 'loader') {
    // S13-03: kind-4 loader frame reloaded resources; sync scene and nav for the resumed frame owner
    c.rop3.syncSceneFromVm();
    c.rop3ResetWorldNav();
  }
  drainRoP3Audio(c); // S16-11: the tick's op92 requests before the room render
  // [P3-S21-07] EventMgr_Render @0x4bfe4 runs tickEvent @0x4c024 and then
  // reads the terminal flags on the SAME pass: gameover [em+0x503]
  // (@0x4c040-@0x4c048 -> drawGameOver @0x4c270, loadGameOver @0x43914
  // sets state/cell 0 at @0x4393c) and staff [em+0x5c9]
  // (@0x4c04c-@0x4c054 -> drawStaff @0x4c264, loadStaff @0x4637c sets
  // active at @0x4639c). A terminal the tick just entered is mounted and
  // drawn in THIS frame; no extra scheduled callback is needed.
  const roomTerm = maybeDispatchRoP3Terminal(c, live.wait, undefined, slice);
  if ((roomTerm && typeof roomTerm.then === 'function') ? await roomTerm : roomTerm) return true;
  const nav = c.state.world.nav;
  if (nav && nav.mapId === session.mapId && typeof c.rop3PublishIdleNav === 'function') c.rop3PublishIdleNav(nav);
  if (typeof c.rop3PublishWorldTouchResult === 'function') c.rop3PublishWorldTouchResult();
  if (rop3HandleRoomShellOverlay(c, slice.sliceWallMs)) {
    if (slice.isCleanupFrame) rop3ApplyCleanupFrame(c, true);
    return true;
  }
  await rop3PaintRoomOrTimedResult(c, waitBefore, live, slice);
  return false;
}

/**
 * Paint the black cleanup frame (or delete its dataset flag).
 * @param {any} c
 * @param {boolean} active
 * @returns {void}
 */
function rop3ApplyCleanupFrame(c, active) {
  const canvas = c.canvas;
  const hasCanvas = canvas != null;
  if (!active) {
    if (hasCanvas && canvas.dataset) delete canvas.dataset.rop3CleanupFrame;
    return;
  }
  const ctx2d = c.renderer?.ctx ?? (hasCanvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null);
  if (ctx2d) {
    ctx2d.globalAlpha = 1;
    ctx2d.fillStyle = '#000';
    ctx2d.fillRect(0, 0, (hasCanvas ? canvas.width : 240) || 240, (hasCanvas ? canvas.height : 400) || 400);
  }
  if (hasCanvas && canvas.dataset) canvas.dataset.rop3CleanupFrame = '1';
}

// -------------------------------- painting --------------------------------

// MainFrame_Render @0x6e654 runs once per scheduled timer frame; extra
// rAF callbacks preserve the completed pixels. The pump publishes its
// due flag here so rop3PaintFrame can tell a scheduled repaint (owner
// base) from an extra one (keep the frame, no lone toast composite).
/**
 * [P3-S21-01] `admitted` is true only while a native timer delivery owns
 * this callback (MIDASKernelManager::timerLoop 0x9a7c0 dispatches strictly
 * when now + 10 > deadline, 0x9a810-0x9a8f8). The op62 banner Render
 * belongs to timerCB 0x7ea68/0x7ea6c, so it starts only then: a paint
 * started on a non-due rAF would run outside any tracked transaction and
 * wrongly hold the next due Process.
 * @param {any} c
 * @param {boolean} [admitted]
 * @returns {any}
 */
function rop3PaintFrame(c, admitted = true) {
  if (!c.gate.isCurrent(c.token)) return undefined;
  const host = hostOf(c);
  const frame = c.state.frame;
  try {
    const go = host.gameover.status();
    if (go.mounted && go.running) {
      host.gameover.paint();
      rop3PaintMissionPopupOverlay(c);
      return undefined;
    }
    const cr = host.credits.status();
    if (cr.mounted && cr.running) {
      host.credits.paint();
      rop3PaintMissionPopupOverlay(c);
      return undefined;
    }
    if (c.state.mini.active) {
      c.paintRoP3MiniFrame();
      rop3MissionPopOverOwner(c);
      return undefined;
    }
    if (!c.state.session.gameStarted) {
      // MainFrame_Render @0x6e654 is one scheduled frame: owner Render
      // @0x6e66c, then the MissionData_drawPop tail @0x6e674 in the
      // slice after the awaited owner paint. Extra rAFs preserve the
      // completed pixels instead of re-laying the toast alone.
      if (!frame.paintFrameDue) return undefined;
      host.title.paint();
      return undefined;
    }
    // [p3-G2] hud-room-title-banner-missing: GameFrame_Render @0x51e00 runs
    // EVERY room frame while op62 parks the interpreter — Map_drawMap (a
    // fresh base, so the banner's blend-3 dim @0x4f9f8 never accumulates),
    // then the banner tail @0x51e40-54. The VM steps the [em+0x41c] state
    // byte (game.titleBannerStep) in its own tick; the repaint here is the
    // per-frame twin. paintRoP3HudBandFromLoop (inside rop3RenderRoomWith-
    // Band) draws dim + sprite + title for steps 0..20.
    if (Number.isInteger(c.rop3.session.game?.titleBannerStep) && c.rop3.session.game.titleBannerStep >= 0
      && !frame.bannerRenderBusy && admitted === true) {
      frame.bannerRenderBusy = true;
      // [P3-S21-01] This repaint is the frame's GameFrame_Render tail
      // (@0x51e00-@0x51e54). Hand the promise back to the pump so the
      // timer transaction stays open until the banner paint finishes.
      const bannerPromise = c.rop3RenderRoomWithBand()
        .catch(/** @param {any} error @returns {any} */ (error) => { recordHostError(c, error); })
        .finally(() => {
          frame.bannerRenderBusy = false;
          frame.bannerPaintTail = null;
        });
      frame.bannerPaintTail = bannerPromise;
      return bannerPromise;
    }
  } catch (error) {
    recordHostError(c, error);
  }
  return undefined;
}

// --------------------------------- pumping --------------------------------

/**
 * @param {any} c
 * @param {(ts: number) => any} cb
 * @returns {number}
 */
function requestHostFrame(c, cb) {
  const win = c.win;
  if (win && typeof win.requestAnimationFrame === 'function') return win.requestAnimationFrame(cb) || 0;
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb) || 0;
  return 0;
}

/**
 * @param {any} c
 * @param {number} handle
 * @returns {void}
 */
function cancelHostFrame(c, handle) {
  const win = c.win;
  if (win && typeof win.cancelAnimationFrame === 'function') {
    win.cancelAnimationFrame(handle);
    return;
  }
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle);
}

/**
 * Re-arm the single rAF pump while the app is visible and the boot is live.
 * @param {any} c
 * @returns {void}
 */
function schedulePump(c) {
  const frame = c.state.frame;
  if (frame.appHidden || !c.gate.isCurrent(c.token) || c.state.session.nativeFaulted) return;
  const pump = typeof c.rop3Pump === 'function' ? c.rop3Pump : /** @param {any} ts @returns {any} */ (ts) => rop3Pump(c, ts);
  const nextRaf = requestHostFrame(c, pump);
  frame.pumpRaf = nextRaf || 0;
}

/**
 * MC_knlCurrentTime / rAF sample for one pump delivery.
 * @param {any} c
 * @param {number} ts
 * @returns {any} the clock sample bag.
 */
function samplePumpClocks(c, ts) {
  const frame = c.state.frame;
  // Frame cadence keeps the monotonic rAF timestamp; the clock slices
  // and the one-shot timer deadline use the native integer wall sample
  // (MC_knlCurrentTime @0x9a78c = ftime). Hidden gaps are re-anchored in
  // rop3OnAppShow and never enter these deltas.
  const rafNow = Number.isFinite(ts) ? ts : monoNow(c);
  const rawDt = frame.pumpLastTs ? Math.max(rafNow - frame.pumpLastTs, 0) : 0;
  frame.pumpLastTs = rafNow;
  frame.pumpPerfLastMs = Number.isFinite(ts) ? ts : monoNow(c);
  // Production samples MC_knlCurrentTime (Date.now). The committed host
  // harness executes this function with only the original bindings; it
  // keeps the base rAF-delta feed when the wall clock is absent.
  const hasWall = typeof c.rop3WallNow === 'function';
  const wallSample = hasWall ? wallNow(c) : Math.trunc(rafNow);
  // [S18-02] MIDASKernelManager::timerLoop @0x9a7c0 runs on the same
  // signed wall clock as MyTimer; rAF only polls it.
  const now = hasWall ? wallSample : rafNow;
  const prevWall = typeof frame.pumpWallLastMs === 'number' ? frame.pumpWallLastMs : 0;
  let roomRawDt = rawDt;
  if (frame.showRoomAnchorMs !== null) {
    roomRawDt = rafNow - frame.showRoomAnchorMs;
    frame.showRoomAnchorMs = null;
  }
  // Signed: a backward wall correction lengthens the native remainder.
  const wallDtRaw = hasWall ? (prevWall ? wallSample - prevWall : 0) : roomRawDt;
  const wallDt = clampClock(c, wallDtRaw);
  frame.pumpWallLastMs = wallSample;
  return { rafNow, rawDt, hasWall, now, wallDt };
}

/**
 * Fold the pump wall delta into the minigame/room/playtime pending banks.
 * @param {any} c
 * @param {any} clock
 * @returns {void}
 */
function addPumpPending(c, clock) {
  const frame = c.state.frame;
  // MiniGame_TimerSet/TimerPause @0x79180/@0x790f8 read MC_knlCurrentTime
  // (real milliseconds), not frames: the minigame clock accrues the real
  // elapsed time. The hidden interval is added by rop3OnAppShow: the
  // native MiniGame_SetElementFunc installs GameFrame_HideNotify/
  // ShowNotify (GOT +0x768/+0x8dc), which never pause the ctx clock.
  // The minigame ctx clock is its own wall pump: it never takes the room
  // ShowNotify anchor (TimerPause(0) @0x50114 restamps the ROOM start), so
  // without a host wall clock it keeps the rAF delta.
  const miniDt = clock.hasWall ? clock.wallDt : clock.rawDt;
  const mini = c.state.mini.active;
  if (mini && mini.loading !== true) mini.wallPendingMs = (mini.wallPendingMs ?? 0) + miniDt;
  // GameFrame_TimerPause/TimerOn/drawTimer (@0x500dc/@0x501a8/@0x5129c)
  // read MC_knlCurrentTime too: the room-idle chapter/R clocks accrue the
  // real elapsed ms of the slices they run in.
  frame.roomWallPendingMs = (frame.roomWallPendingMs ?? frame.roomWallFracMs) + clock.wallDt;
  frame.playWallPendingMs = (typeof frame.playWallPendingMs === 'number' ? frame.playWallPendingMs : 0) + clock.wallDt;
}

/**
 * [P3-S21-12] MIDASKernelManager::timerLoop 0x9a7c0: one live one-shot
 * deadline. For a future deadline the kernel compares now + 10 ms
 * (slack `mov r0,#0xa` 0x9a7d4, `adds` 0x9a810-0x9a81c) against it and
 * dispatches only when now+10 > deadline STRICTLY (0x9a8f4-0x9a8f8).
 * Both sides are MC_knlCurrentTime (0x9a7e4): ftime's CLOCK_REALTIME value,
 * not a monotonic tick. ORIGINAL-BUG P3-S18-R2-02: the original's frame
 * deadline follows the non-monotonic wall clock, so an OS clock rollback
 * stalls frame delivery until the wall clock catches up.
 * @param {any} c
 * @param {number} now
 * @returns {any}
 */
function pumpAdmission(c, now) {
  const frame = c.state.frame;
  const pumpState = c.rop3.session;
  if (!(pumpState._hostPumpDeadline > 0)) pumpState._hostPumpDeadline = now + 10;
  const mainFrameDue = (now + 10) > pumpState._hostPumpDeadline;
  // [P3-S21-01] timerCB @0x7ea48 does not return until Process, Render, flush and the
  // post-flush poll have finished, so a second kernel poll cannot start
  // another delivery while that callback (banner included) is still inside an await.
  const callbackPending = pumpState._hostCallbackPending === true
    || pumpState._hostFrameBusy === true
    || frame.sliceBusy
    || frame.bannerRenderBusy === true;
  return { mainFrameDue, callbackPending };
}

/**
 * [P3-P3R2J-INT-01] QuitGame_KeyPressed only installs the load word: Yes
 * releases BGM 0x5942c, puts 5 in r0 0x59430 and tail-branches to
 * LoadFrame_setLoadWhat 0x59438 -> 0x6d750 (str r0,[@loadWhat] 0x6d764).
 * The word is consumed only by LoadFrame_Process 0x6d8cc, which clears it
 * 0x6d934 and tail-calls LoadFrame_Finalize 0x6d944 (MainMenu_OnMsgOpen
 * 0x6d85c). Process runs from MainFrame_Process 0x6e510 [pc] inside
 * timerCB 0x7ea68, i.e. only in an admitted timer callback; a callback
 * still awaiting its Render/paint must not finalize the loader or mount
 * MainMenu early.
 * @param {any} c
 * @returns {void}
 */
function quitPendingLoadWhat5(c) {
  const host = hostOf(c);
  if ((c.state.session.pendingLoadWhat5 || host?.pendingLoadWhat5) && !c.state.session.gameStarted) {
    c.state.session.pendingLoadWhat5 = false;
    if (host) host.pendingLoadWhat5 = false;
    if (typeof c.rop3ReturnToMainMenu === 'function') c.rop3ReturnToMainMenu('lw5:quit');
  }
}

/**
 * GameFrame_PlaytimeStart/Pause fold for the admitted frame.
 * @param {any} c
 * @returns {void}
 */
function foldPumpPlaytime(c) {
  const frame = c.state.frame;
  // GameFrame_PlaytimeStart/Pause @0x4fd30/@0x4fc94 read MC_knlCurrentTime:
  // the play clock accrues the slice's real whole ms (fraction carries).
  let playPend = typeof frame.playWallPendingMs === 'number' ? frame.playWallPendingMs : frame.periodMs;
  // GameFrame_PlaytimeStart @0x4fd30 / PlaytimePause @0x4fcc4 fold the
  // load once. That remainder is still in this pending wall delta.
  if (typeof frame.playWallCreditMs === 'number' && frame.playWallCreditMs > 0 && playPend > 0) {
    const credited = Math.min(frame.playWallCreditMs, playPend);
    frame.playWallCreditMs -= credited;
    playPend -= credited;
  }
  const playMs = Math.floor(playPend);
  frame.playWallPendingMs = playPend - playMs;
  rop3PlaytimeSlice(c, playMs); // before the QuickSave write below (fold first)
}

/**
 * Begin one admitted timer callback: stamp the frame start, publish the frame
 * sequence, fold playtime and build the completion closure
 * (S07-R2-03: elapsed = completion - start).
 * @param {any} c
 * @param {number} now
 * @returns {any}
 */
function beginPumpFrame(c, now) {
  c.renderer?.beginPresentBatch?.();
  const pumpState = c.rop3.session;
  const frameStart = now;
  /** @returns {number} */
  const sampleCompletionClock = () => monoNow(c);
  // [S07-R2-03] Native timerCB @0x7ea64 stamps MC_knlCurrentTime at frame start,
  // and MyTimer_setTimerAfterPaint @0x7e954 samples MC_knlCurrentTime at completion
  // to compute elapsed = completion - start. Sample an explicit completion clock
  // paired with the frame start so elapsed measures the callback's real duration
  // without confusing clock domains.
  const completionStart = typeof c.rop3WallNow === 'function' ? frameStart : sampleCompletionClock();
  // timerCB @0x7ea68/0x7ea6c: one Process/Render per delivery. Publish
  // its id before either the slice or the banner starts painting.
  pumpState._hostFrameSeq = (pumpState._hostFrameSeq ?? 0) + 1;
  foldPumpPlaytime(c);
  let batchEnded = false;
  /** @returns {void} */
  const endBatch = () => {
    if (batchEnded) return;
    batchEnded = true;
    c.renderer?.endPresentBatch?.();
  };
  /** @returns {void} */
  const completeFrame = () => {
    completePumpFrame(c, frameStart, completionStart, sampleCompletionClock);
    endBatch();
  };
  return { completeFrame, endBatch };
}

/**
 * MyTimer_setTimerAfterPaint 0x7e94c: re-arm the one-shot kernel deadline.
 * @param {any} c
 * @param {number} frameStart
 * @param {number} completionStart
 * @param {() => number} sampleCompletionClock
 * @returns {void}
 */
function completePumpFrame(c, frameStart, completionStart, sampleCompletionClock) {
  rop3SyncElementFrameRate(c);
  const hasWall = typeof c.rop3WallNow === 'function';
  const finishNow = hasWall ? wallNow(c) : frameStart + Math.max(sampleCompletionClock() - completionStart, 0);
  const elapsed = clampClock(c, finishNow - frameStart);
  const armNow = hasWall ? wallNow(c) : finishNow;
  c.rop3.session._hostPumpDeadline = armNow + Math.max(10, c.state.frame.periodMs - elapsed);
}

/**
 * MC_knlCurrentTime for the menu Renders' Map_drawMap(0): the same unconsumed
 * slice interval rop3GameSlice will take (a menu owns the frame, so that slice
 * takes no tick of its own).
 * @param {any} c
 * @returns {number}
 */
function pumpMenuSliceMs(c) {
  const frame = c.state.frame;
  const menuPend = typeof frame.roomWallPendingMs === 'number' && Number.isFinite(frame.roomWallPendingMs)
    ? frame.roomWallPendingMs : null;
  return menuPend === null ? frame.periodMs : Math.floor(menuPend);
}

/**
 * @param {any} c
 * @returns {boolean} true while the System sheet's paper is still moving.
 */
function sysPaperIsMoving(c) {
  const shell = shellOf(c);
  if (shell.leaf?.kind !== 'sys' || shell.leaf.subLeaf) return false;
  const mot = shell.menu?.paper?.paperMot ?? shell.leaf?.paper?.paperMot;
  return mot !== undefined && mot !== 0x0d;
}

/**
 * @param {any} c
 * @param {any} savePopup
 * @returns {boolean} true for a manual (state 0) notice.
 */
function manualSaveState(c, savePopup) {
  const saves = hostOf(c).saves;
  if (!savePopup || typeof saves.status !== 'function') return false;
  let reported = null;
  try { reported = saves.status(); } catch { reported = null; }
  return reported?.quickSaveState === 0;
}

/**
 * [S15-07 / S08-04] SysMenu_Render 0x5700c: SysMenu_ProcessSave 0x531e8
 * runs BEFORE paint (only once the SysMenu sheet has settled to paper 0x0d
 * 0x5702c). SysMenu_Render only runs while the sys MenuFrame owns the frame;
 * the CLR tail (SysMenu_KeyPressed 0x59760) closes the leaf and leaves the
 * notice parked off-screen, so a deferred notice stops being driven here.
 * @param {any} c
 * @returns {any}
 */
function pumpSaveGate(c) {
  const shell = shellOf(c);
  const sysPaperMoving = sysPaperIsMoving(c);
  // [S08-V01-HELP-OWNER] SysMenu_ProcessSave @0x531e8 runs only from
  // SysMenu_Render @0x5703c, i.e. while the System list owns the frame.
  // Once Help/Quit is installed the save word freezes (a busy save
  // stays at step 3 with zero writes) until the list owns again.
  // The consume below is already list-gated (isSysLeaf needs no
  // subLeaf), so gating canAdvanceSave stops both legs.
  const sysSubLeafOwnsFrame = Boolean(shell?.leaf?.kind === 'sys' && shell.leaf.subLeaf);
  // SysMenu_Render @0x5703c is the only caller of SysMenu_ProcessSave @0x531e8,
  // and only while this sheet owns the frame. A manual notice (state 0)
  // therefore stops once the player leaves SysMenu. A scripted notice
  // (state 1, QuickSave_Render) keeps the old driver. A missing status
  // is not treated as manual: extracted pumps have no status().
  const savePopup = hostOf(c).saves?.quickSavePopup;
  const manualSave = manualSaveState(c, savePopup);
  const sysOwnsFrame = shell.leaf?.kind === 'sys' && !shell.leaf.subLeaf;
  // A manual notice is driven only while a shell element (the System
  // sheet, a pre-game title leaf, or the in-game menu) owns the frame.
  // A bare extracted host has no shell bindings at all; there the save
  // machine is driven directly by the harness (SB-03).
  const shellElement = Boolean(shell.menu || shell.leaf || shell.titleLeaf);
  const canAdvanceSave = Boolean(savePopup
    && savePopup.deferred !== true && !sysPaperMoving && !sysSubLeafOwnsFrame
    && (!manualSave || sysOwnsFrame || !shellElement));
  return { canAdvanceSave, sysPaperMoving };
}

/**
 * The per-delivery owner slices after the save phase: GameMenu frame, the
 * retained SysMenu touch consume, QuickMenu, notebook and QuickSave band.
 * @param {any} c
 * @param {number} menuSliceMs
 * @returns {void}
 */
function pumpOwnerSlices(c, menuSliceMs) {
  const gate = pumpSaveGate(c);
  const host = hostOf(c);
  if (gate.canAdvanceSave) {
    try { host.saves.advanceSave(); } catch (error) {
      c.canvas.dataset.rop3SaveError = String((/** @type {any} */ (error))?.message ?? error);
    }
  }
  rop3GameMenuSlice(c); // GameMenu_drawDefaultBg (in-game menu frame)
  // [S15-07 / S08-V01] SysMenu_Render @0x5700c: SysMenu_checkTouchPoint @0x55cf8 consumes touch AFTER paint.
  const shell = shellOf(c);
  const isSysLeaf = Boolean(shell?.leaf?.kind === 'sys' && !shell.leaf.subLeaf && !gate.sysPaperMoving);
  // S15-01: a retained manual tap is the -5 SysMenu_checkTouchPoint
  // @0x55cf8 consumes in SysMenu_Render @0x5700c; once another
  // GameMenu tab owns the frame, CharMenu_Render @0x33f34 /
  // KeywordMenu_Render / GameMenu own the input and SysMenu never
  // runs, so the parked save word must not consume their touch.
  if (gate.canAdvanceSave || (host.saves?.pendingTouch && isSysLeaf)) {
    try {
      const res = host.saves.consumePendingTouch();
      if (res?.closed === true) {
        if (typeof c.publishRoP3VmState === 'function') c.publishRoP3VmState();
      }
    } catch (error) {
      c.canvas.dataset.rop3SaveError = String((/** @type {any} */ (error))?.message ?? error);
    }
  }
  c.rop3QuickMenuSlice(menuSliceMs); // QuickMenu_Render (HUD '3' item bag)
  c.rop3NotebookSlice(menuSliceMs); // MissionMenu_Render / MiniMap_Render (HUD 7 / 9)
  rop3QuickSaveBandSlice(c); // QuickSave_Render @0x532c8 (in-room overlay)
}

/**
 * Await the banner repaint tail and close the timer transaction.
 * @param {any} c
 * @param {any} bannerTail
 * @param {() => void} completeFrame
 * @returns {Promise<void>}
 */
async function awaitPumpBanner(c, bannerTail, completeFrame) {
  const pumpState = c.rop3.session;
  pumpState._hostFrameBusy = true;
  pumpState._hostFrameInFlight = true;
  pumpState._hostCallbackPending = true;
  c.canvas.dataset.rop3FrameBusy = '1';
  return Promise.resolve(bannerTail).then(() => undefined, /** @param {any} error @returns {any} */ (error) => {
    recordHostError(c, error);
  }).finally(() => {
    pumpState._hostFrameBusy = false;
    pumpState._hostFrameInFlight = false;
    pumpState._hostCallbackPending = false;
    c.canvas.dataset.rop3FrameBusy = '0';
    completeFrame();
  });
}

/**
 * No pending slice/owner tail: paint the scheduled frame immediately.
 * @param {any} c
 * @param {any} pipe
 * @returns {any}
 */
function pumpPaintNow(c, pipe) {
  const frame = c.state.frame;
  frame.paintFrameDue = true;
  let framePaint;
  try { framePaint = rop3PaintFrame(c, true); } catch (error) {
    recordHostError(c, error);
  }
  const bannerTail = (framePaint && typeof framePaint.then === 'function') ? framePaint : frame.bannerPaintTail;
  if (bannerTail && typeof bannerTail.then === 'function') return awaitPumpBanner(c, bannerTail, pipe.completeFrame);
  c.canvas.dataset.rop3FrameBusy = '0';
  pipe.completeFrame();
  return Promise.resolve();
}

/**
 * Await the slice/owner/banner tails, then paint the scheduled frame and
 * close the timer transaction.
 * @param {any} c
 * @param {any} sliceResult
 * @param {boolean} slicePending
 * @param {any} ownerTail
 * @param {any} pipe
 * @returns {Promise<void>}
 */
async function awaitPumpSlicePaint(c, sliceResult, slicePending, ownerTail, pipe) {
  const pumpState = c.rop3.session;
  const frame = c.state.frame;
  pumpState._hostFrameBusy = true;
  pumpState._hostFrameInFlight = true;
  pumpState._hostCallbackPending = true;
  c.canvas.dataset.rop3FrameBusy = '1';
  return (async () => {
    try {
      if (slicePending) {
        try { await sliceResult; } catch (error) {
          recordHostError(c, error);
        }
      }
      frame.paintFrameDue = true;
      let framePaint;
      try { framePaint = rop3PaintFrame(c, true); } catch (error) {
        recordHostError(c, error);
      }
      const bannerTail = (framePaint && typeof framePaint.then === 'function') ? framePaint : frame.bannerPaintTail;
      if (bannerTail && typeof bannerTail.then === 'function') {
        try { await bannerTail; } catch (error) {
          recordHostError(c, error);
        }
      }
      if (ownerTail && typeof ownerTail.then === 'function') {
        try { await ownerTail; } catch { /* expected: paint tail reports itself */ }
      }
      if (frame.missionPopOwnerPaints > 0 && frame.activePaintTail) {
        try { await frame.activePaintTail; } catch { /* expected: paint tail reports itself */ }
      }
    } finally {
      pumpState._hostFrameBusy = false;
      pumpState._hostFrameInFlight = false;
      pumpState._hostCallbackPending = false;
      c.canvas.dataset.rop3FrameBusy = '0';
      pipe.completeFrame();
    }
  })();
}

/**
 * [P3-S21-01 / S21-02 / S18-01 / S04-01] timerCB 0x7ea48 runs one whole
 * Process/Render/flush/audio transaction (with MissionData_drawPop 0x6e674
 * running inside rop3GameSlice after the awaited owner Render) before
 * tail-calling MyTimer_setTimerAfterPaint 0x7eaac.
 * @param {any} c
 * @param {any} pipe
 * @returns {any}
 */
function pumpRunFrame(c, pipe) {
  const frame = c.state.frame;
  let sliceResult;
  try {
    sliceResult = rop3GameSlice(c); // void rop3GameSlice(); / await rop3GameSlice();
  } catch (error) {
    recordHostError(c, error);
  }
  const slicePending = Boolean(sliceResult && typeof sliceResult.then === 'function' && frame.sliceBusy);
  const ownerTail = (frame.missionPopOwnerPaints > 0 && frame.activePaintTail) ? frame.activePaintTail : null;
  if (!slicePending && !ownerTail) return pumpPaintNow(c, pipe);
  return awaitPumpSlicePaint(c, sliceResult, slicePending, ownerTail, pipe);
}

/**
 * One pump delivery: sample the clocks, admit the kernel deadline and run the
 * Process/Render slice or the extra repaint.
 * @param {any} c
 * @param {number} ts
 * @returns {any}
 */
function pumpFrame(c, ts) {
  const clock = samplePumpClocks(c, ts);
  addPumpPending(c, clock);
  const admit = pumpAdmission(c, clock.now);
  if (!admit.mainFrameDue || admit.callbackPending) {
    c.state.frame.paintFrameDue = false;
    rop3PaintFrame(c, false);
    return undefined;
  }
  quitPendingLoadWhat5(c);
  const pipe = beginPumpFrame(c, clock.now);
  let handedOff = false;
  try {
    const menuSliceMs = pumpMenuSliceMs(c);
    pumpOwnerSlices(c, menuSliceMs);
    const result = pumpRunFrame(c, pipe);
    handedOff = true;
    return result;
  } finally {
    if (!handedOff) pipe.endBatch();
  }
}

// [p3-G3] pump-auto-dismisses-dialogue-select-popup: the ORIGINAL parks
// the interpreter at every text/select/popup wait and waits INDEFINITELY
// for player input (EventMgr_KeyPressed @0x4964c: every arm is key-gated
// — OK @0x496a0/@0x49844->keyPressedInTextBox @0x48c0c, the select row
// pair @0x496b0-@0x496c4, -16 @0x49804, skip @0x49740;
// EventMgr_checkTouchPoint @0x49878 injects -5 on a tap; nothing on the
// native side ever auto-answers a wait outside _bSkipEvent fast-forward).
// The pump therefore NO LONGER dismisses dialogue/select/popup waits:
// they end on the tap route / keydown legs only.
// [P3-C20] No pump epoch answers a wait, the new-game opening included.
/**
 * The single rAF pump.
 * @param {any} c
 * @param {number} ts
 * @returns {any}
 */
function rop3Pump(c, ts) {
  const frame = c.state.frame;
  frame.pumpRaf = 0;
  if (!c.gate.isCurrent(c.token)) return undefined;
  // CSV_getByte @0x6a6e0 does not return into timerCB. Do not arm another frame.
  if (c.state.session.nativeFaulted) return undefined;
  if (frame.appHidden) {
    // No frame slices while hidden; stop scheduling rAF (BUG-20) until
    // rop3OnAppShow restarts the loop. The installed notify pair determines
    // which wall clocks keep the gap (credited by rop3OnAppShow): GameFrame
    // @0x50180 pauses room/playtime; the event/menu SM pair @0x6e568 does
    // not. Neither pair resets minigame ctx or particle wall anchors.
    return undefined;
  }
  c.state.input.resumePending = false;
  // The callback's Process/Render promise. Callers that sample a finished
  // timer frame (the notice arrow) await this; requestAnimationFrame ignores it.
  let frameDone;
  // timerCB @0x7ea48 is ONE serialized callback: Process @0x7ea68,
  // Render @0x7ea6c, flush @0x7ea98, audio polls @0x7ea9c/@0x7eaa0, and
  // only then MyTimer_setTimerAfterPaint @0x7eaac. A poll that arrives
  // while that whole frame is still painting must not start a second
  // Process/Render or re-arm the timer. The latch lives on the session so
  // the extracted pump carries no extra free binding.
  const inFlight = c.rop3?.session ?? null;
  if (inFlight && (inFlight._hostFrameInFlight === true || inFlight._hostFrameBusy === true
    || inFlight._hostCallbackPending === true || inFlight._hostMenuOpenPending === true)) {
    schedulePump(c);
    return undefined;
  }
  try {
    frameDone = pumpFrame(c, ts);
  } catch (error) {
    recordHostError(c, error);
  }
  schedulePump(c);
  return frameDone;
}

// ------------------------------ app lifecycle -----------------------------

/**
 * GameFrame_HideNotify 0x50180 / the sound-only SM pair 0x6e568.
 * @param {any} c
 * @returns {void}
 */
function rop3OnAppHide(c) {
  const frame = c.state.frame;
  if (!c.gate.isCurrent(c.token) || frame.appHidden) return;
  if (frame.pumpRaf) {
    cancelHostFrame(c, frame.pumpRaf);
    frame.pumpRaf = 0;
  }
  // v6 app FIFO (mid 198 @0x3d1a4): tracked touch UPs flush BEFORE the
  // pause effects. A key-only hold is NOT flushed (v6 synthesizes no
  // key UP on pause; the guest hold survives the suspend).
  try { c.state.input.hostBoundary?.flush(); } catch { /* expected: hide boundary never fails */ }
  // onPauseApp @0x84e18 -> MainFrame_HideNotify @0x6e5f4: the active
  // element's hide callback runs BEFORE the timer stop. For the NetMenu
  // that is NetMenu_HideNotify @0x80ccc -> Network_Error @0x7f740: a
  // pending rank request is cancelled (state 2, Close) and its deferred
  // answer can no longer be accepted.
  try { hostOf(c).front.hideNotify?.(); } catch { /* expected: adapter best-effort */ }
  frame.appHidden = true;
  c.state.input.resumePending = false;
  if (c.rop3?.session) c.rop3.session._hostPumpDeadline = 0; // disarmed until the next visible frame
  // GameFrame_HideNotify @0x5018c-@0x5019c banks and pauses playtime/R/Timer
  // at hide. The installed event/menu SM pair leaves their anchors alone.
  const hideNow = wallNow(c);
  const prevPumpWall = typeof frame.pumpWallLastMs === 'number' ? frame.pumpWallLastMs : 0;
  const hideTail = clampClock(c, (prevPumpWall && hideNow) ? hideNow - prevPumpWall : 0);
  const pendRoom = typeof frame.roomWallPendingMs === 'number' && Number.isFinite(frame.roomWallPendingMs) ? frame.roomWallPendingMs : 0;
  const particleTail = pendRoom + hideTail;
  frame.hiddenWallMs = hideNow;
  handleRoP3AppHideClocks(c);
  if (c.state.session.gameStarted) hideStartedGame(c, { hideTail, pendRoom, particleTail });
  else hidePreGameClocks(c, hideNow);
  try { hostOf(c).audio.suspend(); } catch { /* expected: adapter best-effort */ }
  c.canvas.dataset.rop3Hidden = '1';
}

/**
 * EventMgr_tickEvent 0x4bf6c-0x4bf80 retains ownership even after the queue
 * drains while a moving-camera tail is busy.
 * @param {any} c
 * @returns {boolean}
 */
function isGameFrameOwnerNow(c) {
  try {
    const sess = c.rop3?.session;
    if (!sess) return false;
    const qLen = Array.isArray(sess.funcQueue) ? sess.funcQueue.length : 0;
    return sess.wait === null && qLen === 0 && sess.skipping !== true;
  } catch { return false; }
}

/**
 * Hide-time owner accounting for a started run.
 * @param {any} c
 * @param {any} hidden
 * @returns {void}
 */
function hideStartedGame(c, hidden) {
  const frame = c.state.frame;
  const mini = c.state.mini.active;
  if (mini && mini.loading === true) {
    // ORIGINAL-BUG P3-S02-R2-01: LoadFrame uses MainFrame_Null as lifecycle callbacks, leaving playtime running while hidden.
    // LoadFrame_SetElementFunc @0x6d6f4 installs MainFrame_Null for both
    // lifecycle callbacks (@0x6d71c/@0x6d728), so nothing pauses or
    // re-anchors the inherited running clocks. Keep the unsampled
    // input-to-hide tail with the playtime clock (S18-09).
    mini.loaderHidden = true;
    if (hidden.hideTail !== 0) {
      frame.playWallPendingMs = (typeof frame.playWallPendingMs === 'number' && Number.isFinite(frame.playWallPendingMs) ? frame.playWallPendingMs : 0) + hidden.hideTail;
    }
    // The native loader runs on the frame timer, which the hide stops, so
    // it can never finish while hidden; the port's art promise can. The
    // show must still follow the hide-time owner (the loader's empty
    // callbacks), not the owner the async completion left behind.
    mini.hiddenLoaderOwner = true;
    return;
  }
  // EventMgr_OnMsgEvent @0x41f54 installs sound-only MainFrame_GameHideNotifySM @0x6e568 /
  // GameShowNotifySM @0x6e534 (0x41f8c/0x41f9c); EventMgr_ShowNotify @0x42924 and
  // HideNotify @0x42958 are dead code. EventMgr, GameMenu, leaf and quick-save notice
  // owners keep chapter/R clocks paused and leave running wall clocks alone.
  const shell = shellOf(c);
  const isMenuOwner = (shell.menu !== null || shell.leaf !== null || !!hostOf(c).saves?.quickSavePopup);
  const isGameFrameOwner = isGameFrameOwnerNow(c);
  const isSoundOnlyOwner = isMenuOwner || ((!mini) && !isGameFrameOwner);
  if (hidden.particleTail !== 0) {
    try { c.rop3.session.advanceParticleClock(hidden.particleTail); } catch { /* expected: best-effort */ }
  }
  if (isSoundOnlyOwner) {
    // ORIGINAL-BUG P3-S02-05: EventMgr_OnMsgEvent @0x41fb4 installs audio-only MainFrame_GameHideNotifySM/ShowNotifySM (@0x6e568/@0x6e534), leaving a timed choice deadline running while hidden.
    // ORIGINAL-BUG P3-S06-26: QuickMenu_OnMsgOpen @0x89e88 and MiniMap_OnMsgOpen @0x86e5c install audio-only MainFrame_GameHideNotifySM @0x6e568 without PlaytimePause(1), leaving playtime counting while hidden.
    // Keep the unsampled tail with each pending wall interval; show
    // consumes it without running an extra event/render frame.
    frame.roomWallPendingMs = hidden.pendRoom + hidden.hideTail;
    frame.playWallPendingMs = (typeof frame.playWallPendingMs === 'number' && Number.isFinite(frame.playWallPendingMs) ? frame.playWallPendingMs : 0) + hidden.hideTail;
    return;
  }
  // GameFrame owner or MiniGame owner (GameFrame_HideNotify @0x50180):
  if (mini && hidden.hideTail !== 0) {
    mini.wallPendingMs = (Number.isFinite(mini.wallPendingMs) ? mini.wallPendingMs : 0) + hidden.hideTail;
  }
  try { c.state.session.sessionObj?.pauseRoP3Timers(true, { lifecycle: true }); } catch { /* expected: best-effort */ }
}

/**
 * Hide-time anchor reset for the title/menu owners.
 * @param {any} c
 * @param {number} hideNow
 * @returns {void}
 */
function hidePreGameClocks(c, hideNow) {
  const frame = c.state.frame;
  frame.pumpWallLastMs = hideNow;
  frame.pumpPerfLastMs = 0;
}

/**
 * Bank the minigame owner's pre-show room pending interval.
 * @param {any} c
 * @returns {void}
 */
function bankMiniHiddenInterval(c) {
  const frame = c.state.frame;
  if (!c.state.mini.active) return;
  const roomPendMs = Number.isFinite(frame.roomWallPendingMs)
    ? frame.roomWallPendingMs : (Number.isFinite(frame.roomWallFracMs) ? frame.roomWallFracMs : 0);
  const preShowMs = Math.floor(roomPendMs);
  frame.roomWallPendingMs = undefined;
  frame.roomWallFracMs = 0;
  if (preShowMs > 0) {
    try { c.rop3.session?.bankRoP3Timers?.(preShowMs); } catch { /* expected: clock owner */ }
  }
}

/**
 * MainFrame_GameShowNotifySM 0x6e534 (sound only) gap accounting.
 * ORIGINAL-BUG P3-S18-02: event/menu notifications leave running playtime and
 * STimer counting while hidden.
 * @param {any} c
 * @param {boolean} hasWall
 * @param {number} hiddenGap
 * @returns {void}
 */
function applyShowSoundOnlyGap(c, hasWall, hiddenGap) {
  const frame = c.state.frame;
  const selectGap = hiddenGap + (typeof frame.roomWallPendingMs === 'number' && Number.isFinite(frame.roomWallPendingMs) ? frame.roomWallPendingMs : 0);
  const playGap = hiddenGap + (typeof frame.playWallPendingMs === 'number' && Number.isFinite(frame.playWallPendingMs) ? frame.playWallPendingMs : 0);
  if (hasWall) {
    // Particles already consumed the room pending at hide; consume it
    // for STimer too so the next frame cannot charge it a second time.
    frame.roomWallPendingMs = undefined;
    frame.roomWallFracMs = 0;
    frame.playWallPendingMs = 0;
  }
  try { playtimeAdvanceRoP3(frame.playClock, playGap, c.patchPolicy ?? null); } catch { /* expected: playtime clock optional */ }
  try { c.rop3.session.advanceSelectTimer?.(selectGap); } catch { /* expected: select timer optional */ }
}

/**
 * GameFrame_ShowNotify 0x50154 running-owner arm.
 * @param {any} c
 * @param {any} mini
 * @param {number} hiddenGap
 * @returns {void}
 */
function applyShowRunningOwner(c, mini, hiddenGap) {
  const frame = c.state.frame;
  // GameFrame owner or MiniGame owner (GameFrame_ShowNotify @0x50154):
  // MiniGame_SetElementFunc @0x7d3a8 installs GameFrame_HideNotify/ShowNotify,
  // never MiniGame_TimerPause: ctx clock keeps its wall anchor and spends the hidden time.
  // ORIGINAL-BUG P3-S18-01: room clocks freeze while hidden but minigame deadline keeps running.
  if (mini) {
    mini.wallPendingMs = (Number.isFinite(mini.wallPendingMs) ? mini.wallPendingMs : 0) + hiddenGap;
  }
  // ORIGINAL-BUG P3-S13-07: GameFrame_ShowNotify @0x50154 unconditionally unpauses chapter and R clocks on resume, even while a minigame popup is displayed.
  resumeShowRoomTimersIfAllowed(c, c.state.session.sessionObj);
  try { playtimePauseRoP3(frame.playClock, c.rop3.session.game, 0); } catch { /* expected: playtime clock optional */ }
}

/**
 * Show-time owner accounting for a started run.
 * @param {any} c
 * @param {any} host
 * @param {boolean} hasWall
 * @param {number} hiddenGap
 * @returns {void}
 */
function showStartedGame(c, host, hasWall, hiddenGap) {
  const frame = c.state.frame;
  const mini = c.state.mini.active;
  const loaderOwnsShow = Boolean(mini
    && (mini.loading === true || mini.hiddenLoaderOwner === true || mini.loaderHidden === true));
  if (mini) {
    mini.hiddenLoaderOwner = false;
    mini.loaderHidden = false;
  }
  if (loaderOwnsShow) {
    // LoadFrame_SetElementFunc @0x6d6f4 installs MainFrame_Null for both
    // callbacks (@0x6d71c/@0x6d728): the loader owns the frame but no
    // clock is paused or re-anchored, so an inherited running playtime
    // clock keeps the whole hidden interval.
    // ORIGINAL-BUG P3-S02-R2-01: LoadFrame uses MainFrame_Null as lifecycle callbacks, leaving playtime running while hidden.
    // ORIGINAL-BUG P3-S18-R2-09: the original counts playtime through a hidden minigame loader because the LoadFrame callbacks are empty, so the hidden interval is never dropped.
    if (hasWall && hiddenGap !== 0) {
      frame.playWallPendingMs = (typeof frame.playWallPendingMs === 'number' && Number.isFinite(frame.playWallPendingMs) ? frame.playWallPendingMs : 0) + hiddenGap;
    }
    return;
  }
  const shell = shellOf(c);
  const isMenuOwner = (shell.menu !== null || shell.leaf !== null || !!host?.saves?.quickSavePopup);
  const isGameFrameOwner = isGameFrameOwnerNow(c);
  const isSoundOnlyOwner = isMenuOwner || ((!mini) && !isGameFrameOwner);
  try { c.rop3.session.advanceParticleClock(hiddenGap); } catch { /* expected: best-effort */ }
  if (isSoundOnlyOwner) applyShowSoundOnlyGap(c, hasWall, hiddenGap);
  else applyShowRunningOwner(c, mini, hiddenGap);
}

/**
 * MainFrame_ShowNotify 0x6e594 installed element show callback
 * (Title_ShowNotify 0x3f970 re-arms the pre-draw SM_PlayBg).
 * @param {any} c
 * @param {any} host
 * @returns {void}
 */
function showTitleNotify(c, host) {
  if (!c.state.session.gameStarted && (host?.title?.status?.()?.phase === 'title' || c.canvas?.dataset?.rop3State === 'title')) {
    try { c.rop3?.titleShowNotify?.(); } catch { /* expected: title show callback optional */ }
  }
}

/**
 * MainFrame_ShowNotify audio callback selection and resume (P3-S08-15 /
 * P3-S12-R2-07 original-bug reproduction).
 * @param {any} c
 * @param {any} host
 * @returns {void}
 */
function resumeShowAudio(c, host) {
  const shell = shellOf(c);
  const isCharMenu = shell?.collection?.view === 'CharMenu' || shell?.leaf?.kind === 'char' || shell?.leaf?.view === 'char';
  const isMinigameLoading = c.state.mini.active?.loading === true;
  let defaultShowCallback = c.state.session.gameStarted ? 'gamesm' : 'null';
  if (isCharMenu) defaultShowCallback = 'sm';
  if (isMinigameLoading) defaultShowCallback = 'null';
  // MainFrame_ShowNotify @0x6e594 calls the installed element show callback:
  // - CharMenu_OnMsgOpen @0x340e4 installs MainFrame_ShowNotifySM @0x6e560 (unconditional SM_PlayBg(1))
  // - LoadFrame_SetElementFunc @0x6d728 installs MainFrame_Null @0x6dad8 (bx lr)
  // - Title_ShowNotify @0x3f970: clears MainFrame+4 (strb 0, [r0, #4]), re-arming Title_Render pre-draw SM_PlayBg
  // - Other owners install MainFrame_GameShowNotifySM @0x6e534 (SM_PlayBg(1) only if _bInGame != 0)
  // ORIGINAL-BUG P3-S08-15: out-of-game Help/Options resume stays silent.
  // ORIGINAL-BUG P3-S12-R2-07: CharMenu_OnMsgOpen @0x34064 installs unconditional MainFrame_ShowNotifySM (@0x6e560 -> SM_PlayBg(1)), resurrecting title BGM outside gameplay.
  const showCallback = host?.showAudioCallback?.(isMinigameLoading, isCharMenu) ?? defaultShowCallback;
  try { host.audio.resume({ inGame: c.state.session.gameStarted, callback: showCallback }); } catch { /* expected: audio adapter optional */ }
}

/**
 * Restart the single rAF pump after a show.
 * @param {any} c
 * @returns {void}
 */
function resumePumpLoop(c) {
  if (typeof c.rop3Pump === 'function' && !c.state.session.nativeFaulted && !c.state.frame.pumpRaf) {
    c.state.frame.pumpRaf = requestHostFrame(c, c.rop3Pump) || 0;
  }
}

/**
 * GameFrame_ShowNotify 0x50154 / the sound-only SM pair 0x6e534.
 * @param {any} c
 * @returns {void}
 */
function rop3OnAppShow(c) {
  const frame = c.state.frame;
  if (!c.gate.isCurrent(c.token) || !frame.appHidden) return;
  frame.appHidden = false;
  c.state.input.resumePending = true;
  frame.showRoomAnchorMs = monoNow(c);
  bankMiniHiddenInterval(c);
  const hasWall = typeof c.rop3WallNow === 'function';
  const wallShowNow = hasWall ? wallNow(c) : 0;
  const hiddenStart = typeof frame.hiddenWallMs === 'number' ? frame.hiddenWallMs : 0;
  const hiddenGap = clampClock(c, hasWall && hiddenStart ? wallShowNow - hiddenStart : 0);
  frame.hiddenWallMs = 0;
  frame.pumpWallLastMs = wallShowNow; // each owner accounts for its hidden interval below
  frame.pumpPerfLastMs = 0;
  frame.pumpLastTs = 0; // re-anchor: the hidden gap is never charged
  // [P3-S21-12] MainFrame_ShowNotify @0x6e5b4 show callback then @0x6e5c4 MyTimer_setTimer
  // -> @0x7ea1c mov r2,#10 -> @0x7ea2c MC_knlStartTimer arms the initial 10 ms timer
  // -> @0x7ea38 b MyTimer_setFrameRateMenu @0x7e934 = 20 fps. The kernel
  // admission @0x9a8e8/@0x9a8f4 compares that deadline on the WALL clock
  // (@0x9a7e4 MIDASKernelManager::currentTime), so the arm uses it too.
  const showNow = hasWall ? wallShowNow : monoNow(c);
  if (c.rop3?.session) c.rop3.session._hostPumpDeadline = showNow + 10;
  const host = hostOf(c);
  // ORIGINAL-BUG P3-S21-11: resume overwrites the player's game speed with 20 fps
  frame.periodMs = host?.showFramePeriodMs?.() ?? 50;
  c.canvas.dataset.rop3FramePeriod = String(frame.periodMs);
  if (c.state.session.gameStarted) showStartedGame(c, host, hasWall, hiddenGap);
  handleRoP3AppShowClocks(c, hiddenGap);
  showTitleNotify(c, host);
  resumeShowAudio(c, host);
  c.canvas.dataset.rop3Hidden = '0';
  resumePumpLoop(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop3VisibilityRoute(c) {
  if (typeof c.doc === 'undefined' || c.doc === null || c.doc.hidden) rop3OnAppHide(c);
  else rop3OnAppShow(c);
}

/**
 * [p3-G3] no-hide-show-lifecycle-pack3: pack 3's OWN lifecycle owner, the
 * same shape pack 2 got in 987f39d. The native GameFrame_HideNotify 0x50180
 * runs SM_StopSound 0x8a438 + PlaytimePause/RTimerPause/TimerPause(1);
 * GameFrame_ShowNotify 0x50154 runs SM_PlayBg(1) 0x8a564 + the unpause
 * trio + ResumeSound 0x8a1ac. Event/menu owners install the sound-only
 * SM pair 0x6e568/0x6e534 instead. Pack 3 registers its own set, gated
 * on this boot's token.
 * @param {any} c
 * @returns {void}
 */
function attachRop3LifecycleListeners(c) {
  const doc = c.doc;
  if (doc && typeof doc.addEventListener === 'function') {
    for (const [evt, fn] of [
      ['visibilitychange', () => rop3VisibilityRoute(c)],
      ['pagehide', () => rop3OnAppHide(c)],
      ['pageshow', () => rop3OnAppShow(c)],
    ]) {
      try { doc.addEventListener(evt, fn, c.listenerOpts); } catch { /* expected: non-DOM harness */ }
    }
  }
  const win = c.win;
  if (win && typeof win.addEventListener === 'function') {
    try {
      win.addEventListener('blur', () => {
        if (typeof c.shouldSkipVisibleBlurForFocusLoss === 'function' && c.shouldSkipVisibleBlurForFocusLoss()) return;
        rop3OnAppHide(c);
      }, c.listenerOpts);
      win.addEventListener('focus', () => rop3OnAppShow(c), c.listenerOpts);
      win.addEventListener('pagehide', () => rop3OnAppHide(c), c.listenerOpts);
      win.addEventListener('pageshow', () => rop3OnAppShow(c), c.listenerOpts);
    } catch { /* expected: non-DOM harness */ }
  }
}

// ------------------------------- installation -----------------------------

/**
 * Build the frame clock / hide-show clock seam bag.
 * @param {any} c
 * @returns {any}
 */
function installFrameClockApi(c) {
  return {
    /** @returns {number} */
    rop3WallNow: () => wallNow(c),
    /** @returns {number} */
    rop3MonotonicNow: () => monoNow(c),
    /** @returns {void} */
    rop3SetElementFrameRate: () => rop3SetElementFrameRate(c),
    /** @returns {void} */
    rop3SyncElementFrameRate: () => rop3SyncElementFrameRate(c),
    /** @returns {boolean} */
    rop3HideEventOwnsFrame: () => rop3HideEventOwnsFrame(c),
    /** @returns {void} */
    pauseHideLoadPlayClock: () => pauseHideLoadPlayClock(c),
    /** @returns {void} */
    pauseHideEventClocks: () => pauseHideEventClocks(c),
    /** @returns {void} */
    pauseHideMiniTimer: () => pauseHideMiniTimer(c),
    /** @returns {void} */
    handleRoP3AppHideClocks: () => handleRoP3AppHideClocks(c),
    /** @param {number} hiddenGap @returns {void} */
    resumeShowMiniTimer: /** @param {any} hiddenGap @returns {any} */ (hiddenGap) => resumeShowMiniTimer(c, hiddenGap),
    /** @param {number} hiddenGap @returns {void} */
    resumeShowPlayClocks: /** @param {any} hiddenGap @returns {any} */ (hiddenGap) => resumeShowPlayClocks(c, hiddenGap),
    /** @param {any} sess @returns {void} */
    resumeShowRoomTimersIfAllowed: /** @param {any} sess @returns {any} */ (sess) => resumeShowRoomTimersIfAllowed(c, sess),
    /** @param {number} hiddenGap @returns {void} */
    handleRoP3AppShowClocks: /** @param {any} hiddenGap @returns {any} */ (hiddenGap) => handleRoP3AppShowClocks(c, hiddenGap),
  };
}

/**
 * Build the notebook / shell key seam bag.
 * @param {any} c
 * @returns {any}
 */
function installNotebookShellApi(c) {
  return {
    /** @returns {void} */
    clearRop3NotebookHold: () => clearRop3NotebookHold(c),
    /** @returns {void} */
    restoreCloseFrontBgm: () => restoreCloseFrontBgm(c),
    /** @returns {void} */
    clearNbPendingOnRelease: () => clearNbPendingOnRelease(c),
    /** @returns {void} */
    clearCollPendingOnRelease: () => clearCollPendingOnRelease(c),
    /** @param {any} nb @param {any} leaf @param {number} key @param {boolean} paperMoving @returns {string} */
    applyTimelineKey: /** @param {any} nb @param {any} leaf @param {any} key @param {any} paperMoving @returns {any} */ (nb, leaf, key, paperMoving) => applyTimelineKey(c, nb, leaf, key, paperMoving),
    /** @param {any} nb @param {any} leaf @param {any} hold @returns {any} */
    releaseTimelineDeferredHold: /** @param {any} nb @param {any} leaf @param {any} hold @returns {any} */ (nb, leaf, hold) => releaseTimelineDeferredHold(c, nb, leaf, hold),
    /** @returns {number} */
    rop3MainFrameWord: () => rop3MainFrameWord(c),
    /** @param {any} promise @returns {Promise<void>} */
    rop3TrackActivePaint: /** @param {any} promise @returns {any} */ (promise) => rop3TrackActivePaint(c, promise),
  };
}

/**
 * Build the mission-pop toast seam bag.
 * @param {any} c
 * @returns {any}
 */
function installMissionPopApi(c) {
  return {
    /** @returns {void} */
    rop3MissionPopDrain: () => rop3MissionPopDrain(c),
    /** @returns {void} */
    rop3PaintMissionPopupOverlay: () => rop3PaintMissionPopupOverlay(c),
    /** @returns {void} */
    rop3PaintWaitOverlays: () => rop3PaintWaitOverlays(c),
    /** @param {any} ops @returns {void} */
    rop3PaintMissionPopOps: /** @param {any} ops @returns {any} */ (ops) => rop3PaintMissionPopOps(c, ops),
    /** @returns {void} */
    rop3MissionPopOverOwner: () => rop3MissionPopOverOwner(c),
    /** @returns {void} */
    rop3OwnerPaintStart: () => rop3OwnerPaintStart(c),
    /** @returns {void} */
    rop3OwnerPaintDone: () => rop3OwnerPaintDone(c),
    /** @param {any} draw @returns {any} */
    rop3MissionPopPaint: /** @param {any} draw @returns {any} */ (draw) => rop3MissionPopPaint(c, draw),
    /** @param {number} lx @param {number} ly @returns {string} */
    rop3DeferShellTap: /** @param {any} lx @param {any} ly @returns {any} */ (lx, ly) => rop3DeferShellTap(c, lx, ly),
    /** @returns {boolean} */
    rop3ShellMenuSettled: () => rop3ShellMenuSettled(c),
  };
}

/**
 * Build the per-frame owner slice seam bag.
 * @param {any} c
 * @returns {any}
 */
function installSliceApi(c) {
  return {
    /** @returns {void} */
    rop3GameMenuSlice: () => rop3GameMenuSlice(c),
    /** @returns {void} */
    rop3QuickSaveBandSlice: () => rop3QuickSaveBandSlice(c),
    /** @returns {any} */
    rop3MissionPopSlice: () => rop3MissionPopSlice(c),
    /** @param {any} g @returns {boolean} */
    rop3PauseForTitleTimeline: /** @param {any} g @returns {any} */ (g) => rop3PauseForTitleTimeline(c, g),
    /** @param {number} dtMs @returns {void} */
    rop3PlaytimeSlice: /** @param {any} dtMs @returns {any} */ (dtMs) => rop3PlaytimeSlice(c, dtMs),
    /** @param {any} live @returns {any} */
    rop3DrawTerminalFrame: /** @param {any} live @returns {any} */ (live) => rop3DrawTerminalFrame(c, live),
    /** @returns {Promise<void>} */
    rop3GameSlice: () => rop3GameSlice(c),
  };
}

/**
 * Build the paint / pump seam bag.
 * @param {any} c
 * @returns {any}
 */
function installPaintPumpApi(c) {
  return {
    /** @param {boolean} [admitted] @returns {any} */
    rop3PaintFrame: /** @param {any} admitted @returns {any} */ (admitted = true) => rop3PaintFrame(c, admitted),
    /** @param {number} ts @returns {any} */
    rop3Pump: /** @param {any} ts @returns {any} */ (ts) => rop3Pump(c, ts),
  };
}

/**
 * Build the app lifecycle seam bag.
 * @param {any} c
 * @returns {any}
 */
function installLifecycleApi(c) {
  return {
    /** @returns {void} */
    rop3OnAppHide: () => rop3OnAppHide(c),
    /** @returns {void} */
    rop3OnAppShow: () => rop3OnAppShow(c),
    /** @returns {void} */
    rop3VisibilityRoute: () => rop3VisibilityRoute(c),
    /** @returns {void} */
    attachRop3LifecycleListeners: () => attachRop3LifecycleListeners(c),
  };
}

/**
 * Create the Pack-3 frame-loop host and install its entry points on `c`.
 * All mutable host state is read/written through `c.state`; `c.rop3`,
 * `c.canvas`, `c.renderer`, `c.doc`, `c.win`, `c.gate`, `c.token` and the
 * cross-lane methods are used dynamically so the eventual cutover in
 * `src/packs/rop3/index.js` stays a pure call swap.
 * @param {any} c
 * @returns {any} the installed api object (also assigned onto `c`)
 */
export function createRop3FrameLoopHost(c) {
  if (!c?.state) throw new Error('createRop3FrameLoopHost: host context state is required');
  const api = Object.assign({},
    installFrameClockApi(c),
    installNotebookShellApi(c),
    installMissionPopApi(c),
    installSliceApi(c),
    installPaintPumpApi(c),
    installLifecycleApi(c),
  );
  Object.assign(c, api);
  return api;
}
