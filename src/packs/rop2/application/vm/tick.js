// @ts-check
/** Pack 2 VM session tick loop and destination services. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import {
  cursorProcCursor,
  cursorIsMoving,
} from '../../domain/camera.js';
import {
  stepRoP2Sky,
  rop2SkyBusy,
} from '../../domain/sky.js';

/*
 * RoP2 frame tick. `deltaMs` is the game-time slice this frame moves
 * (default: the synthetic 20 fps pace, 50 ms). The pause policy from
 * _resolved-unknowns [timer-clock-model] is encoded by WHO may accrue:
 * room-idle frames (GameFrame_Process @0x45948 resumes + GameFrame_Render
 * @0x45880 polls) and in-play minigame frames (host-driven
 * advanceGameClock(mode 1), MiniGame_Render @0x687f0/0x687a8) run the
 * chapter clock; dialogue/select/menu/script-fade/map-load frames never
 * touch it. The select countdown ticks on EVENT frames
 * (EventMgr_Render → drawSelect → drawSTimer), i.e. while wait==='select'.
 */
/** @param {any} [deltaMs] @param {any} [clock] @param {any} [opts] @returns {any}
 * @this {any}
 */
export function tickImpl(deltaMs = undefined, clock = null, opts = {}) {
  const { deferPoll = false, now = null, selectRenderMs = 0, frameHeadAt = this._frameHeadAt ?? 0 } = opts;
  const stepMs = deltaMs ?? this.gamePack?.timer?.tickMs ?? 50;
  const prevWallNowFn = this._activeWallNowFn;
  if (prevWallNowFn === null) {
    const liveSelectAt = this.wait === 'select' && this.select && !this.select.firstDrawDone ? (this.select.timerAnchorMs ?? null) : null;
    this._lastCallClockAnchors = { playtimeAt: null, selectAt: liveSelectAt, chapterAt: null };
  }
  if (typeof now === 'function') this._activeWallNowFn = now;
  const prevHead = this._frameHeadAt;
  this._frameHeadAt = Number.isFinite(frameHeadAt) && frameHeadAt > 0 ? frameHeadAt : 0;
  try {
    return this._tickInner(stepMs, clock, { deferPoll, selectRenderMs, frameHeadAt: this._frameHeadAt });
  } finally {
    this._activeWallNowFn = prevWallNowFn;
    this._frameHeadAt = prevHead;
  }
}

/** @param {any} [deltaMs] @param {any} [clock] @param {any} [opts] @returns {any}
 * @this {any}
 */
export function _tickInnerImpl(deltaMs = undefined, clock = null, opts = {}) {
  const { deferPoll = false, selectRenderMs = 0, frameHeadAt = this._frameHeadAt ?? 0 } = opts;
  const stepMs = deltaMs ?? this.gamePack?.timer?.tickMs ?? 50;
  this.throwIfBlocked();
  this._roomTimerPaintRemainMs = null;
  this.op21HandoffFrame = false;
  this.selectRetiredThisFrame = false;
  const g = this.game;
  const d = Number.isFinite(stepMs) && stepMs > 0 ? stepMs : 0;
  const frameTail = this._tickFrameTail();
  const { resumePausedChapterTimer, resumePausedModalClock, loaderReturnFrame } = this._tickResumeClocks();
  this._tickAccruePlaytime(g, d, loaderReturnFrame, resumePausedModalClock);
  this._tickChapterClock(d, resumePausedChapterTimer);
  this._tickRoomCameraFrame();
  if (this.pendingMinigame !== null) {
    this._servicePendingMinigame();
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  if (this.wait === 'screenFx') return this._tickScreenFxWait(g);
  if (this.wait === 'udada') {
    const udadaSnap = this._tickUdadaWait();
    if (udadaSnap !== null) return udadaSnap;
  }
  if (this.wait === 'title') return this._tickTitleWait(g);
  if (this.wait === 'loader') return this._tickLoaderWait();
  return this._tickTail(d, frameTail, clock, { deferPoll, selectRenderMs, frameHeadAt });
}

/** @this {any} */
export function _tickFrameTailImpl() {
  let frameTail;
  if (this._mainFramePreStepped) {
    frameTail = this._preSteppedFrameTail;
    this._mainFramePreStepped = false;
  } else {
    frameTail = this.gameFrameCount;
    this.stepMainFrame();
  }
  return frameTail;
}

/** @this {any} */
export function _tickResumeClocksImpl() {
  // D5 world-clock fold: GameFrame_Process @0x45940 accrues _lPlayTime EVERY
  // game frame — the pump's 50 ms slice is that frame (dialogue/popup/fade
  // frames run inside EventMgr_Render's GameFrame walk and accrue too; the
  // menu, quicksave and notify pauses are the @0x44ec4/@0x45b48/@0x43148
  // edges, and the pump stops calling tick() exactly for the menu/terminal
  // owners). The @0x42ad0 clamp folds back into RAM here; the clearCnt==1
  // rank copy @0x419b8/@0x41a50 lives on the save lane (saves.js codec).
  // The importCheckpoint LOAD frame (native LoadFrame_Process @0x5b77c ->
  // GameData_LoadGame + GameFrame_loadRes) owns `entrySettle`: the restored
  // _lPlayTime must stay EXACTLY the saved word — the clock resumes on the
  // first live tick after the load, exactly like timer2's paused re-arm.
  const resumePausedModalClock = this._playtimePausedByModal === true;
  const loaderReturnFrame = this.wait === 'loader' && this.pendingLoader?.kind === 5; // LoadFrame_Process lw5 @0x5b740: no _lPlayTime fold
  const isGameFrame = this.wait === null && this.funcQueue.length === 0 && !this.skipping;
  const resumePausedChapterTimer = isGameFrame && !this.entrySettle && !loaderReturnFrame
    && Boolean(this.game.timer2?.paused && this.game.timer2?.loaded && this.game.timer2?.limitMs > 0);
  if (resumePausedChapterTimer) {
    // S06-V02: GameFrame_Process @0x458b4 tests chapter pause G+0x28 first (@0x458bc)
    // and calls TimerPause(0) @0x4594c before testing playtime pause G+0x38 (@0x458cc).
    this.pauseGameTimer(false);
  }
  if (resumePausedModalClock) {
    this._playtimePausedByModal = false; // EventMgr_Render @0x3fcd0 PlaytimePause(0): re-anchor only
    this._playtimeMidFrameOffsetMs = 0;
    if (!this.entrySettle && !loaderReturnFrame && !this.playTimePaused) {
      this._lastCallClockAnchors.playtimeAt = this._sampleWallClockNow();
    }
  }
  return { resumePausedChapterTimer, resumePausedModalClock, loaderReturnFrame };
}

/** @param {any} g @param {any} d @param {any} loaderReturnFrame @param {any} resumePausedModalClock @returns {any}
 * @this {any}
 */
export function _tickAccruePlaytimeImpl(g, d, loaderReturnFrame, resumePausedModalClock) {
  if (!this.entrySettle && !loaderReturnFrame) {
    if (this.playTimePaused) {
      // S18-01: GameFrame_Process @0x458c8-0x458d4 -> @0x45940 (and
      // EventMgr_Render @0x3fb2c -> @0x3fcd0) calls PlaytimePause(0) at the
      // head of the first resumed frame, stamping G[0x30] = now with zero
      // fold into _lPlayTime.
      this.playTimePaused = false;
      this._playtimeMidFrameOffsetMs = 0;
      this._lastCallClockAnchors.playtimeAt = this._sampleWallClockNow();
    } else if (d > 0 && !resumePausedModalClock) {
      const offset = this._playtimeMidFrameOffsetMs > 0 ? this._playtimeMidFrameOffsetMs : 0;
      const skipMs = offset > 0 ? Math.min(d, offset) : 0;
      this._playtimeMidFrameOffsetMs = offset - skipMs;
      const netPlayMs = d - skipMs;
      if (netPlayMs > 0) {
        this._applyTickPlaytime(g, netPlayMs);
      }
    }
  }
}

/** @param {any} d @param {any} resumePausedChapterTimer @returns {any}
 * @this {any}
 */
export function _tickChapterClockImpl(d, resumePausedChapterTimer) {
  // SP4 / S02-V02 / S18-03: the chapter wall clock runs on EVERY frame unless
  // a pause owner holds it — EventMgr/loader frames accrue here (no poll; the
  // drawTimer poll runs only in the idle branch below) and so do SKIPPED
  // frames: EventMgr_KeyPressed' '#' arm @0x3d378-@0x3d398 only sets
  // [em+0x17], movieSkip @0x3b46c never calls GameFrame_TimerPause, and
  // GameFrame_getCurRemainTime @0x43058 derives remain from the live wall
  // time (@0x4308c-@0x430b0), so the real interval of a skip frame is lost
  // from the clock exactly like any other frame. The skip-drive helpers keep
  // their synthetic ticks neutral by passing 0 (see boot.js pumpRoute /
  // tests/headless/rop2-scene-model.mjs pumpMirror), never by dropping real
  // elapsed time here. The load frame needs no gate (loadTimer arrives
  // paused).
  // S11-03: EventMgr_movieSkip @0x3b46c cases 0x1f/0x44/0x48/0x4a (@0x3b50c/
  // @0x3b5a0/@0x3b5b0/@0x3b5b8 -> @0x3b5d4) call EventMgr_stopSkip @0x3960c
  // (clearing only [ev+0x17] @0x39620) and return 0, servicing this frame as
  // an ordinary tickMovie wait.
  if (this.skipping && this._isMovieSkipStopPopup()) {
    this.skipping = false;
  }
  if (d > 0 && !resumePausedChapterTimer) {
    const netChapterMs = this._consumeRoomTimerPrecharge(d);
    if (netChapterMs > 0) {
      this.accrueChapterTime(netChapterMs);
      if (this._frameHeadAt > 0) {
        this._lastCallClockAnchors.chapterAt = this._frameHeadAt;
      }
    }
  }
}

/** @this {any} */
export function _tickRoomCameraFrameImpl() {
  // [vm-parity] `Map_procCamera @0x60698` has exactly three callers:
  // GameFrame_Render @0x45854 (the ROOM-idle frame: every frame), and —
  // on EVENT frames, whose render is EventMgr_Render @0x3fb08 (tickEvent +
  // Map_drawMap, never procCamera) — only EventMgr_tickMovie's Map_isEffOn
  // arm @0x3dff0 and movieSkip's @0x3b650, i.e. while the last opcode's
  // arm is the camera arm (`_parkCameraArm`). A camera effect left running
  // under any other event park (dialogue, delay, select, popup, …) is
  // FROZEN natively; the old unconditional per-tick step ran it through
  // them in parallel.
  const roomFrame = this.wait === null && this.funcQueue.length === 0;
  if (roomFrame && this.camFx.state !== 0) {
    if (this.skipping) this.finishCameraFxInstant();
    else this.stepCameraFx();
  }
  // GameFrame_Render @0x45858: Map_drawMap right after that procCamera —
  // its blind-in / cover-out post-paint step (round-2 item 4).
  if (roomFrame && !this.skipping) this._drawMapPostPass();
}

/** @param {any} g @returns {any}
 * @this {any}
 */
export function _tickScreenFxWaitImpl(g) {
  if (this.skyWait) return this._tickScreenFxSky(g);
  if (this.cursorMoveWait && !this.screenFx.active) return this._tickScreenFxCursor(g);
  if (this.mapFadeWait) return this._tickScreenFxMapFade(g);
  return this._tickScreenFxGeneric(g);
}

/** @param {any} g @returns {any}
 * @this {any}
 */
export function _tickScreenFxSkyImpl(g) {
  // tickMovie case 25 @0x3df50: busy while [ev+0x4e0] && [ev+0x4e1] != 3,
  // then THIS frame's EventMgr_Render drawSkyImg (@0x3fbd8) walks one
  // step. Under skip movieSkip case 25 (@0x3b4f4 → @0x3b5cc) reports
  // done at once and EventMgr_Render draws nothing (@0x3fb6c).
  if (!this.skipping && rop2SkyBusy(this.sky)) {
    stepRoP2Sky(this.sky);
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  this.skyWait = false;
  this.wait = null;
  const resumed = this._tickResumeAfterPump(g);
  if (resumed !== null) return resumed;
  stepRoP2Sky(this.sky); // this frame's render: phase 3 keeps sky 1 up
  this.advanceEvtSprFrame();
  return this.snapshot();
}

/** @param {any} g @returns {any}
 * @this {any}
 */
export function _tickScreenFxCursorImpl(g) {
  // tickMovie cases 7/8 @0x3df84-0x3df98: `bl Cursor_isCursorMoving;
  // beq not-busy; bl Cursor_procCursor; mov r0,#1` — the completing
  // step still reports BUSY; the script resumes the frame after. Under
  // skip movieSkip @0x3b5e0-0x3b5f4 runs ONE procCursor (its skip arm
  // lands the move) iff Map_isEffOn, then reports not busy.
  if (!this.skipping && cursorIsMoving(this.cursorBlock)) {
    cursorProcCursor(this._camCtx());
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  if (this.skipping && this.camFx.effOn) cursorProcCursor(this._camCtx());
  this.cursorMoveWait = false;
  this.wait = null;
  const resumed = this._tickResumeAfterPump(g);
  if (resumed !== null) return resumed;
  this.advanceEvtSprFrame();
  return this.snapshot();
}

/** @param {any} g @returns {any}
 * @this {any}
 */
export function _tickScreenFxMapFadeImpl(g) {
  // tickMovie Map_isEffOn arm @0x3dfe4-0x3dff8: `bl Map_isEffOn; cmp
  // r0,#0; beq @0x3deb0` (not busy → EventMgr_tick resumes the script
  // in THIS frame) else `bl Map_procCamera; mov r0,#1` — the step that
  // clears [camera+0x2c] still reports BUSY, so the script resumes on
  // the NEXT frame (the old port resumed on the terminal step's frame).
  // Under skip, movieSkip @0x3b644-0x3b654 runs ONE procCamera (the
  // skip snap arms) and returns 1 → tickMovie @0x3dee4 not busy →
  // the script resumes in the same frame.
  if (this.camFx.effOn && !this.skipping) {
    this.stepCameraFx();
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  if (this.camFx.effOn) this.finishCameraFxInstant();
  this.mapFadeWait = false;
  this.wait = null;
  const resumed = this._tickResumeAfterPump(g);
  if (resumed !== null) return resumed;
  this.advanceEvtSprFrame();
  return this.snapshot();
}

/** @param {any} g @returns {any}
 * @this {any}
 */
export function _tickScreenFxGenericImpl(g) {
  // tickMovie @0x3df34 (57/59): one procEvt step per frame while busy;
  // the script does NOT advance on the finishing frame (the arm still
  // returns BUSY), so completion clears the wait WITHOUT a same-tick
  // pump — the next tick resumes.
  if (this.skipping) {
    // movieSkip @0x3b5bc: procEvt's skip arm finishes in ONE call, then
    // the script advances.
    this.finishScreenFxInstant();
    this.wait = null;
    const resumed = this._tickResumeAfterPump(g, true);
    return resumed;
  }
  this.stepScreenFx();
  // The finishing frame is still BUSY (tickMovie returns 1 while the
  // script park lives, @0x3fa3c-0x3fa48), so it must never expose
  // wait===null with a running script: the host publishes 'idle' on
  // wait===null ALONE and a real tap in that one-frame window would hit
  // the world pipeline against a busy EventMgr (native routes it to
  // EventMgr instead — inert). Park the frame on the port's one-frame
  // 'yield': the next tick's tickNormal('yield') clears it and pumps the
  // script, exactly the frame the native tickEvent resumes on.
  if (!this.screenFx.active) this.wait = 'yield';
  this.advanceEvtSprFrame(); // Render-phase: single (effect waits are never talk)
  return this.snapshot();
}

/** @param {any} g @param {any} [forceTick] @returns {any}
 * @this {any}
 */
export function _tickResumeAfterPumpImpl(g, forceTick = false) {
  this.pump();
  if (!forceTick && !this.skipping) return null;
  if (this.wait === 'yield' || this.wait === 'title') {
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  const skippedSnap = this.core.tick();
  if (this.wait !== 'title' && (g.titleBannerStep | 0) >= 0) g.titleBannerStep = -1;
  this.advanceEvtSprFrame();
  return skippedSnap;
}

/** @param {any} g @returns {any}
 * @this {any}
 */
export function _tickTitleWaitImpl(g) {
  // GameFrame_drawTitle @0x44060: +1 step per render frame; at step 25
  // (@0x43e20) the banner frees itself and world input returns (-1).
  if (this.skipping) {
    // EventMgr_movieSkip case 48 @0x3b630: skip forces the byte to -1.
    g.titleBannerStep = -1;
    this.effects.push({ type: 'titleDone', mapId: this.mapId, via: 'skip' });
    this.wait = null;
    this.pump();
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  // [S01-04] Native tickMovie @0x3df70 tests [em+0x370] bit 0x80 BEFORE
  // drawTitle runs. drawTitle @0x43dd4 reads the step, paints frames 0-24,
  // and INCREMENTS at the tail @0x44060. Step 25's computed alpha has the
  // high bit set (@0x43e14), so drawTitle frees the banner and writes
  // step=0xff — but tickMovie already reported busy for that frame.
  // The NEXT frame (26) sees 0xff → high bit set → clears opcode → not
  // busy. At step 25, GameFrame_drawTitle @0x43e14..0x43e28 frees the banner
  // (strb -1 @0x43e24) without painting, but tickMovie already reported
  // busy for that frame. Callback 27 sees step -1 (bit 0x80 set @0x3df78)
  // -> clears opcode @0x3deb0 -> resumes.
  if ((g.titleBannerStep | 0) < 0) {
    // Banner was freed to -1 on the previous callback; tickMovie @0x3df80
    // clears opcode 48 and returns 0 to resume script.
    this.wait = null;
    this.pump();
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  g.titleBannerStep = (g.titleBannerStep | 0) + 1;
  if ((g.titleBannerStep | 0) > 24) {
    g.titleBannerStep = -1;
    this.effects.push({ type: 'titleDone', mapId: this.mapId });
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  this.advanceEvtSprFrame();
  return this.snapshot();
}

/** @this {any} */
export function _tickLoaderWaitImpl() {
  // [S01-07] Native LoadFrame_Process @0x5b6f8: kind 4/5 runs on the frame
  // AFTER the loader frame was installed. Frame 1 parked on wait: 'loader'
  // while preserving prior display; this frame (Frame 2) processes the
  // destination map load / main menu handoff.
  const loader = this.pendingLoader;
  this.pendingLoader = null;
  this.wait = null;
  if (loader) {
    if (loader.kind === 4) {
      this.effects.push({ type: 'mapLoad', mapId: this.mapId, targetMapId: loader.targetMapId, loadWhat: 4 });
      this.enterMap(loader.targetMapId);
      // S21-03: timerCB @0x68c60 runs MainFrame_Render @0x68c84 right after LoadFrame_Process @0x5b6f8.
      // The newly installed EventMgr owner runs its Render in the same callback (EventMgr_Render @0x3fb08
      // -> EventMgr_tickEvent @0x3fb5c), advancing the entry wait before drawing without an extra MainFrame step.
      this._serviceDestinationEventRender();
    } else if (loader.kind === 5) {
      this.effects.push({ type: 'mapLoad', mapId: this.mapId, targetMapId: null, loadWhat: 5 });
    }
  }
  this.advanceEvtSprFrame();
  return this.snapshot();
}

/** @param {any} d @param {any} frameTail @param {any} clock @param {any} opts @returns {any}
 * @this {any}
 */
export function _tickTailImpl(d, frameTail, clock, { deferPoll, selectRenderMs, frameHeadAt }) {
  const g = this.game;
  let selectClosedThisFrame = false;
  if (this.wait === null && this.funcQueue.length === 0) {
    // Defensive: `_bSkipEvent` is EVENT-frame state (initTemp clears it at
    // the terminus @0x37fbc), so a skip flag on an idle room is unreachable
    // natively; refuse the resume+poll in that state anyway (the frame's
    // chapter accrual above already happened, exactly like any other frame).
    // Otherwise this IS the GameFrame_Render
    // @0x45880 owner: resume edge (@0x45948) then the drawTimer poll.
    if (!this.skipping) {
      this.pauseGameTimer(false); // GameFrame_Process resume edge
      if (!deferPoll) this.pollTimer(0, clock);
    }
  } else if (this.wait === 'select' && d > 0) {
    const live = this.select;
    this.advanceGameTime(d, frameTail, selectRenderMs, frameHeadAt);
    // EventMgr_Render @0x3fb5c calls tickEvent before drawSelect @0x3fc04:
    // drawSelect @0x3d918 cmp #8 closes the selection popup on the render tail.
    // The frame which closes phase 8 still observed an active selection in tickEvent,
    // so the following script opcode executes on the NEXT frame.
    if (this.wait !== 'select' || this.select !== live) {
      selectClosedThisFrame = true;
      this.selectRetiredThisFrame = true;
    }
  }
  let snap = selectClosedThisFrame ? this.snapshot() : this.core.tick();
  if (!this.op21HandoffFrame && this.wait === 'select' && this.select && this.select.timerTotalSec > 0 && !this.select.firstDrawDone) {
    this._drawRoP2SelectTimer(0, { answered: false, renderMs: selectRenderMs, frameHeadAt, creation: true });
    snap = this.snapshot();
  }
  if (this.wait !== 'title' && (g.titleBannerStep | 0) >= 0) g.titleBannerStep = -1;
  this.advanceEvtSprFrame();
  return snap;
}

/** @param {any} g @param {any} netPlayMs @returns {any}
 * @this {any}
 */
export function _applyTickPlaytimeImpl(g, netPlayMs) {
  // ORIGINAL-BUG P2-S18-R4-01 (gated under Approved ROP2-B24): resumed frames accrue onto the banked signed total (@0x42fe8-@0x42ff8 has no lower bound)
  let prior = Number.isFinite(g.playTimeMs) ? g.playTimeMs : 0;
  if (prior < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_Process:floor-negative-playtime', { mapId: this.mapId, prior })) {
    prior = 0;
  }
  g.playTimeMs = prior + netPlayMs;
  if (this._frameHeadAt > 0) {
    this._lastCallClockAnchors.playtimeAt = this._frameHeadAt;
  } else if (this._lastCallClockAnchors.playtimeAt !== null) {
    this._lastCallClockAnchors.playtimeAt += netPlayMs;
  }
}

/** @this {any} */
export function _tickUdadaWaitImpl() {
  // [vm-parity] tickMovie case 63 @0x3dec4 at the frame start: `bl
  // Map_getUdada; tst r0,#0x80; bne not-busy` — busy while the
  // [camera+0x3d] counter is >= 0, then this frame's Map_drawMap pass.
  // Approved ROP2-B01 (docs/rop2-original-bug-fixes.md): a skip raised
  // while the counter is still >= 0 ends the flash on this frame. The
  // original hangs there: under skip EventMgr_Render returns before
  // Map_drawMap (@0x3fb6c-0x3fb74), movieSkip's case 63 only returns 0
  // (@0x3b58c), and EventMgr_KeyPressed drops every key while the skip
  // byte holds (@0x3d2b4-0x3d2bc), so the counter never moves again.
  // The port applies drawMap's own skip arm (stepUdada, @0x5fa38-0x5fa4c:
  // counter := 7 → -1, EvtSpr 2 freed @0x5fa78) and paints no flash fill
  // from this frame on (udadaDrawn := -1); the next frame resumes the
  // script with skip still raised. A skip raised before op63 keeps the
  // native setter no-op (Map_setUdada @0x5df34, the op63 case).
  if ((this.camFx.udada | 0) >= 0) {
    if (this.skipping) {
      if (applyRoP2Patch(this.patchPolicy, 'ROP2-B01', 'EventMgr_tickMovie:op63-udada-skip', { mapId: this.mapId, udada: this.camFx.udada })) {
        this.stepUdada();
      }
      // strict-original: native ARM32 hang — EventMgr_Render returns before Map_drawMap under skip (@0x3fb6c..@0x3fb74)
    } else {
      this.stepUdada();
    }
    this.advanceEvtSprFrame();
    return this.snapshot();
  }
  this.wait = null; // not busy → EventMgr_tick resumes in this frame (super.tick pumps)
  return null;
}

/** @this {any} */
export function _serviceDestinationEventRenderImpl() {
  if (this.wait === null && this.funcQueue.length === 0) return;
  if (this.wait === 'loader') return;
  if (this.releaseFinishedSprite()) return;
  const g = this.game;
  if (this.wait === 'udada') return this._serviceDestUdada();
  if (this.wait === 'title') return this._serviceDestTitle(g);
  if (this.skipping) {
    this.tickSkipping();
    return;
  }
  if (this.wait === 'screenFx') return this._serviceDestScreenFx(g);
  this.tickNormal();
}

/** @this {any} */
export function _serviceDestUdadaImpl() {
  if ((this.camFx.udada | 0) >= 0) {
    this.stepUdada();
    this.advanceEvtSprFrame();
    return;
  }
  this.wait = null;
  this.pump();
  this.advanceEvtSprFrame();
  return;
}

/** @param {any} g @returns {any}
 * @this {any}
 */
export function _serviceDestTitleImpl(g) {
  if (this.skipping) {
    g.titleBannerStep = -1;
    this.effects.push({ type: 'titleDone', mapId: this.mapId, via: 'skip' });
    this.wait = null;
    this.pump();
    this.advanceEvtSprFrame();
    return;
  }
  if ((g.titleBannerStep | 0) < 0) {
    this.wait = null;
    this.pump();
    this.advanceEvtSprFrame();
    return;
  }
  // Native same-callback order: EventMgr_Render @0x3fb5c runs tickEvent
  // (tickMovie @0x3df70-0x3df80 only tests bit 0x80 of the pre-draw byte),
  // then GameFrame_drawTitle @0x3fc1c paints the CURRENT step (read
  // @0x43dd4, wash @0x43e54) and increments only at its tail
  // @0x4405c-0x44060. The port painter (boot renderRoom) consumes the
  // live titleBannerStep after this tick, and the next tick's title arm
  // applies that post-draw +1 before its own paint. So this creation
  // callback must hold the step (op48 left it at 0) and only stay busy:
  // it paints step 0 at 20%, steps 1..24 follow on callbacks 2..25,
  // callback 26 frees while busy, and callback 27 resumes.
  if ((g.titleBannerStep | 0) > 24) {
    // Entry step 25: drawTitle @0x43e14-0x43e24 frees to -1 without
    // painting, but tickMovie already reported busy for this callback.
    g.titleBannerStep = -1;
    this.effects.push({ type: 'titleDone', mapId: this.mapId });
    this.advanceEvtSprFrame();
    return;
  }
  this.advanceEvtSprFrame();
  return;
}

/** @param {any} _g @returns {any}
 * @this {any}
 */
export function _serviceDestScreenFxImpl(_g) {
  if (this.mapFadeWait) {
    if (this.camFx.effOn) {
      this.stepCameraFx();
    } else {
      this.mapFadeWait = false;
      this.wait = null;
      this.pump();
    }
  } else if (this.skyWait) {
    if (!this.skipping && rop2SkyBusy(this.sky)) {
      stepRoP2Sky(this.sky);
    } else {
      this.skyWait = false;
      this.wait = null;
      this.pump();
    }
  } else if (this.cursorMoveWait && !this.screenFx.active) {
    if (!this.skipping && cursorIsMoving(this.cursorBlock)) {
      cursorProcCursor(this._camCtx());
    } else {
      if (this.skipping && this.camFx.effOn) cursorProcCursor(this._camCtx());
      this.cursorMoveWait = false;
      this.wait = null;
      this.pump();
    }
  } else {
    this.stepScreenFx();
    if (!this.screenFx.active) this.wait = 'yield';
  }
  return;
}


// ---- event effect layer (EventMgr_setEffectImage 0x3e8b0, setMosaic
// 0x39630, setPTone 0x39234, procEvt 0x392f4, drawEffSprite 0x3be48,
// Map_setMapDelete 0x5cc74, Map_setFadeInOUt 0x5ccb0; decode in
// .analysis/rop2/opening-cinematic.md) ----
