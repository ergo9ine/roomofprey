// @ts-check
/* RoP2 host ADAPTER — native GAMEOVER presentation (GameFrame_drawGameOver).
 *
 * Steps the committed pure machine src/render/rop2/gameover.js once per due
 * game frame (57 frames to the QuikSave modal per ROP2_GAMEOVER_TIMING),
 * paints with `paintRoP2GameOverPlan` and enforces the input gate (every key
 * inert until the modal reaches saveStep 1 — QuikSave_KeyPressed 0x45aa4).
 * Time-parameterised replay (`at(elapsedMs)`) is exposed for the harness via
 * `rop2GameOverPlanAt`.
 *
 * ctx.session SEAM (all optional, guarded):
 *  gameoverId() -> integer 0..255 | null  (pendingRequest.id at mount)
 *  gameoverFlushEndings()                 ('ending-bank-persist' event: the
 *                                          native GameData_SaveEndSwitch flush
 *                                          at modal frame 1)
 *  gameoverPlayFrame(ms)                  (one presentation frame of the
 *                                          running play clock — skipped on
 *                                          the resume edge after the modal
 *                                          open; session.accruePlayTime)
 *  gameoverResolve()                      (session.resolveGameOver — leaves
 *                                          the wait)
 *  gameoverFinish(endingId, destination)  ('teardown': destination from
 *                                          rop2GameOverDestination — rewind
 *                                          (ids 3..9: wipe + mapToLoad 15) or
 *                                          script-resume — host applies it)
 *
 * Dataset keys: rop2GameOver (active/inert/done), rop2GameOverId,
 * rop2GameOverPhase, rop2GameOverFrame, rop2GameOverSaveStep,
 * rop2GameOverEvent, rop2GameOverPaint, rop2GameOverKey,
 * rop2GameOverDestination, rop2GameOverError.
 */
import {
  createRoP2GameOverState, advanceRoP2GameOver, rop2GameOverKeyPress,
  rop2GameOverRenderFrame, rop2GameOverDestination, rop2GameOverPlanAt,
  paintRoP2GameOverPlan, ROP2_GAMEOVER_MODAL,
} from '../../presentation/render/game-over.js';
import { makeFrameClock, DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../../platform/primitives/frame-clock.js';
import { makePublisher, callSeam, clientPointer, jsonCap, bankText } from '../../../../platform/shell/surface-contract.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint, rop2InitTouchPoint } from '../../presentation/ui/key-latch.js';
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {any} RoP2GameOverCtx
 * @typedef {any} RoP2GameOverState
 * @typedef {any} RoP2GameOverRuntime
 * @typedef {(key: string, value: any) => void} RoP2GameOverPublish
 */

/**
 * @param {RoP2GameOverCtx} ctx
 * @returns {number | null}
 */
function readNowOf(ctx) {
  if (typeof ctx.now === 'function') {
    try {
      const v = ctx.now();
      return Number.isFinite(v) ? v : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * @param {RoP2GameOverCtx} ctx
 * @returns {number}
 */
function resolveGameOverTickMs(ctx) {
  if (typeof ctx.gameplayCadence === 'function') return ctx.gameplayCadence();
  if (Number.isFinite(ctx.gameplayCadence) && ctx.gameplayCadence > 0) return ctx.gameplayCadence;
  if (typeof ctx.gameplayTickMs === 'function') return ctx.gameplayTickMs();
  if (Number.isFinite(ctx.gameplayTickMs) && ctx.gameplayTickMs > 0) return ctx.gameplayTickMs;
  if (typeof ctx.gameTickMs === 'function') return ctx.gameTickMs();
  if (Number.isFinite(ctx.gameTickMs) && ctx.gameTickMs > 0 && ctx.gameTickMs !== ROP2_HOST_TICK_MS) {
    return ctx.gameTickMs;
  }
  return getRoP2FrameSliceMs();
}

/**
 * @param {RoP2GameOverCtx} ctx
 * @param {any} fallbackFrame
 * @returns {number}
 */
function sessionGameOverMainFrameParity(ctx, fallbackFrame) {
  let globalFrame = callSeam(ctx.session, 'gameoverStepMainFrame');
  if (typeof globalFrame !== 'number') globalFrame = callSeam(ctx.session, 'gameoverFrameCount');
  if (typeof globalFrame !== 'number') {
    globalFrame = typeof ctx.session?.gameFrameCount === 'number' ? ctx.session.gameFrameCount : fallbackFrame;
  }
  return globalFrame & 1;
}

/**
 * @param {RoP2GameOverCtx} ctx
 * @returns {RoP2GameOverRuntime}
 */
function createGameOverRuntime(ctx) {
  const publish = /** @type {RoP2GameOverPublish} */ (makePublisher(ctx));
  const privateTouchLatch = ctx.keyLatch ? null : createRoP2KeyLatch();
  const touchLatch = ctx.keyLatch ?? privateTouchLatch;
  const clockCtx = {
    ...ctx,
    get gameTickMs() {
      return resolveGameOverTickMs(ctx);
    },
  };
  const frames = /** @type {any} */ (makeFrameClock(clockCtx));
  /** @type {RoP2GameOverState} */
  const state = { mounted: false, run: null, paintRun: null, endingId: null, lastEvents: [], skipNextPlayFrame: false, skipInitialClockCharge: false, pendingTeardown: null, teardownPainted: false };
  return {
    ctx,
    publish,
    frames,
    state,
    touchLatch,
    privateTouchLatch,
    readNow: () => readNowOf(ctx),
    sessionMainFrameParity: (/** @type {any} */ fallbackFrame) => sessionGameOverMainFrameParity(ctx, fallbackFrame),
  };
}

/* SysMenu_ProcessSave 0x46514 runs at the QuikSave_Render HEAD
 *  (0x465f0) before EventMgr_Render draws 0x4667c, so BOTH modal steps
 *  paint the word they just wrote: the 3 -> 2 frame (0x465ac, first popup
 *  render) and the 2 -> 1 persist frame (0x46560) — never the pre-step
 *  word. Every other state paints its pre-tail draw (0x43a78). */
/**
 * @param {any} prev
 * @param {any} stepped
 * @returns {any}
 */
function modalProcessSaveStep(prev, stepped) {
  return (prev.state === 3 && stepped.state.state === 3
    && stepped.state.saveStep !== prev.saveStep) ? stepped.state.saveStep : null;
}

/**
 * @param {RoP2GameOverRuntime} r
 * @returns {any}
 */
function modalTextsOf(r) {
  const content = r.ctx.content?.() ?? null;
  const saving = bankText(content, 't/T_SYS', /** @type {any} */ (ROP2_GAMEOVER_MODAL.savingTextId));
  const saved = bankText(content, 't/T_SYS', /** @type {any} */ (ROP2_GAMEOVER_MODAL.savedTextId));
  return saving && saved
    ? { saving, saved, failed: ROP2_GAMEOVER_MODAL.failedText } // Approved ROP2-B02
    : null;
}

/**
 * @param {RoP2GameOverRuntime} r
 * @param {any[]} events
 * @param {any} [prevRun]
 * @returns {void}
 */
function handleGameOverFrameEvents(r, events, prevRun = null) {
  const { ctx, publish, state } = r;
  if (!events.length) return;
  state.lastEvents = events.slice();
  publish('rop2GameOverEvent', events.join(','));
  for (const evt of events) {
    if (evt === 'ending-bank-persist') {
      // Approved ROP2-B02: the seam reports the real write result; a false
      // result keeps the native done step but shows the failure word.
      const ok = callSeam(ctx.session, 'gameoverFlushEndings');
      const failed = ok === false
        && applyRoP2Patch(ctx.policy, 'ROP2-B02', 'QuikSave_ProcessSave:gameover-write-failure');
      state.run = { ...state.run, saveFailed: failed };
      // The persist frame paints the post-ProcessSave snapshot (stepped.state
      // was already captured into paintRun before this seam ran). Apply the
      // real write result to that snapshot too: Approved ROP2-B02 must show
      // 콜렉션 저장 실패 on the first completed frame, not one frame late.
      if (state.paintRun) state.paintRun = { ...state.paintRun, saveFailed: failed };
      publish('rop2GameOverSaveFailed', failed ? '1' : '0');
    }
    if (evt === 'teardown') {
      // Native draw-then-free: the state-4 Render paints the solid-black
      // frame (bl @0x43a74, word 0xebffcc10) and frees at its END
      // (b freeGameOver @0x43c64, word 0xeafffea9) in ONE invocation.
      // Stage the free half: restore the pre-teardown state-4 frame (a
      // freed state renders nothing) so it stays paintable for this
      // pump's paint; commitTeardown runs on the next tick after it.
      state.run = prevRun ?? state.run;
      state.pendingTeardown = { endingId: state.endingId, destination: rop2GameOverDestination(state.endingId) };
      state.teardownPainted = false;
    }
  }
}

/**
 * @param {RoP2GameOverRuntime} r
 * @returns {void}
 */
function commitGameOverTeardown(r) {
  const { ctx, publish, state } = r;
  const staged = state.pendingTeardown;
  state.pendingTeardown = null;
  state.teardownPainted = false;
  state.paintRun = null;
  if (!staged) return;
  publish('rop2GameOverDestination', jsonCap(staged.destination));
  publish('rop2GameOver', 'done');
  const resolved = callSeam(ctx.session, 'gameoverResolve');
  callSeam(ctx.session, 'gameoverFinish', staged.endingId, staged.destination);
  state.run = null;
  void resolved;
}

/**
 * @param {RoP2GameOverRuntime} r
 * @param {any} [prevRun]
 * @returns {void}
 */
function consumeGameOverModalTouch(r, prevRun = null) {
  const { ctx, publish, state, touchLatch } = r;
  const t = rop2TakeTouchPoint(touchLatch);
  if (!t) return;
  // ORIGINAL-BUG P2-S17-R2-02: QuikSave_OnMsgOpen @0x45b9c latches touches via MainFrame_setTouchPoint @0x5be18 and QuikSave_Render @0x46654 consumes them after SysMenu_ProcessSave @0x465f0 and draw, so a saving-frame tap acknowledges the completion frame.
  if (prevRun && prevRun.saveStep !== 1
    && applyRoP2Patch(resolveRoP2PatchPolicy(ctx.policy), 'ROP2-B19', 'QuikSave_Render:ignore-pre-saved-touch', { prevSaveStep: prevRun.saveStep, x: t.x, y: t.y })) {
    publish('rop2GameOverKey', `${t.x},${t.y}:inert`);
    return;
  }
  const res = rop2GameOverKeyPress(state.run);
  state.run = res.state;
  publish('rop2GameOverKey', `${t.x},${t.y}:${res.accepted ? 'accepted' : 'inert'}`);
}

/**
 * @param {RoP2GameOverRuntime} r
 * @param {number} lx
 * @param {number} ly
 * @returns {any}
 */
function handleGameOverPointer(r, lx, ly) {
  const { ctx, publish, state, touchLatch } = r;
  if (!state.mounted || !state.run) return null;
  if ((state.run.state !== 3 || state.run.saveStep !== 1)
    && applyRoP2Patch(resolveRoP2PatchPolicy(ctx.policy), 'ROP2-B19', 'QuikSave_checkTouchPoint:ignore-saving-touch', { state: state.run.state, saveStep: state.run.saveStep })) {
    publish('rop2GameOverKey', `${lx},${ly}:inert`);
    return 'inert';
  }
  // QuikSave_OnMsgOpen @0x45b9c (and EventMgr_OnMsgEvent @0x39bd0 before it)
  // installs MainFrame_setTouchPoint @0x5be18: a press only latches (x, y)
  // while signed _tPointX <= 0; QuikSave_Render @0x46654 consumes it.
  const stored = rop2SetTouchPoint(touchLatch, lx, ly);
  if (state.run.state !== 3 || state.pendingTeardown) {
    publish('rop2GameOverKey', `${lx},${ly}:inert`);
    return 'inert';
  }
  const verdict = stored ? 'touch-pending' : 'touch-dropped';
  publish('rop2GameOverKey', `${lx},${ly}:${verdict}`);
  return verdict;
}

/**
 * @param {RoP2GameOverRuntime} r
 * @returns {any}
 */
function handleGameOverKey(r) {
  const { ctx, publish, state } = r;
  if (!state.mounted || !state.run) return null;
  const res = rop2GameOverKeyPress(state.run);
  state.run = res.state;
  // S21-15: an inert key (res.accepted=false) changes no Process state, so the
  // current draw snapshot stays; only an accepted key presents the new state.
  if (res.accepted) {
    const keepCompletion = state.paintRun?.state === 3 && state.paintRun?.saveStep === 1
      && applyRoP2Patch(resolveRoP2PatchPolicy(ctx.policy), 'ROP2-B19', 'QuikSave_Render:keep-completion-caption-on-close', { endingId: state.endingId });
    if (!keepCompletion) state.paintRun = null;
  }
  publish('rop2GameOverKey', res.accepted ? 'accepted' : 'inert');
  return res.accepted ? 'accepted' : 'inert';
}

/**
 * @param {RoP2GameOverRuntime} r
 * @param {any} [options]
 * @returns {boolean}
 */
function mountGameOverAdapter(r, options = {}) {
  const { ctx, publish, state, privateTouchLatch } = r;
  const id = Number.isInteger(options.endingId) ? options.endingId : callSeam(ctx.session, 'gameoverId');
  if (!Number.isInteger(id) || id < 0 || id > 255) {
    publish('rop2GameOverError', `rop2 gameover adapter: bad ending id ${String(id)}`);
    return false;
  }
  if (privateTouchLatch) rop2InitTouchPoint(privateTouchLatch);
  state.mounted = true;
  state.endingId = id;
  state.run = createRoP2GameOverState(id);
  state.paintRun = state.run; // the mount frame draws the load state
  state.skipNextPlayFrame = false;
  // S01-06: the op15/op26 frame's session tick already charged this span.
  state.skipInitialClockCharge = options.skipInitialClockCharge === true;
  state.pendingTeardown = null;
  state.teardownPainted = false;
  state.lastEvents = [];
  publish('rop2GameOver', 'active');
  publish('rop2GameOverId', String(id));
  publish('rop2GameOverDestination', '');
  return true;
}

/**
 * @param {RoP2GameOverRuntime} r
 * @param {any} clockDeltaMs
 * @param {any} [mainFrameParity]
 * @returns {number}
 */
function stepGameOverFrame(r, clockDeltaMs, mainFrameParity = null) {
  const { ctx, frames, state, touchLatch } = r;
  if (!state.mounted || !state.run) return 0;
  if (state.pendingTeardown) {
    if (state.teardownPainted) {
      // S17-03: EventMgr_Render @0x3fb08 / GameFrame_PlaytimePause @0x42f98
      // keeps both clocks running across the post-freeGameOver resume frame.
      const suppressReleaseClock = state.skipInitialClockCharge;
      state.skipInitialClockCharge = false;
      const chargeMs = Number.isFinite(clockDeltaMs) && clockDeltaMs > 0 ? clockDeltaMs : frames.tickMs;
      if (!suppressReleaseClock) {
        callSeam(ctx.session, 'gameoverChapterFrame', chargeMs);
        if (state.skipNextPlayFrame) state.skipNextPlayFrame = false;
        else callSeam(ctx.session, 'gameoverPlayFrame', chargeMs);
      }
      commitGameOverTeardown(r);
    }
    return 0;
  }
  const suppressClock = state.skipInitialClockCharge;
  state.skipInitialClockCharge = false;
  const frameHeadNow = r.readNow();
  state.frameHeadNow = frameHeadNow;
  return frames.step((/** @type {number} */ frameIndex) => {
    if (state.pendingTeardown) return;
    const prev = state.run;
    const parity = Number.isInteger(mainFrameParity) ? (mainFrameParity & 1) : r.sessionMainFrameParity(frameIndex);
    const stepped = advanceRoP2GameOver(prev, parity);
    // QuikSave_Render's ProcessSave runs at the render HEAD (0x465f0)
    // before EventMgr_Render draws 0x4667c, so the step word/status is
    // visible on that same draw; every other state paints its pre-tail
    // snapshot (drawGameOver draws before 0x43a88).
    const modalStep = modalProcessSaveStep(prev, stepped);
    state.paintRun = stepped.events.includes('ending-bank-persist') ? stepped.state
      : (modalStep === null ? prev : { ...prev, saveStep: modalStep });
    state.run = stepped.state;
    handleGameOverFrameEvents(r, stepped.events, prev);
    const chargeMs = Number.isFinite(clockDeltaMs) && clockDeltaMs > 0 ? clockDeltaMs : frames.tickMs;
    if (!suppressClock) {
      callSeam(ctx.session, 'gameoverChapterFrame', chargeMs);
      if (state.skipNextPlayFrame) {
        state.skipNextPlayFrame = false;
        state.playResumeAnchor = r.readNow() ?? frameHeadNow;
      } else {
        callSeam(ctx.session, 'gameoverPlayFrame', chargeMs);
        state.playResumeAnchor = (state.playResumeAnchor ?? frameHeadNow) !== null
          ? (state.playResumeAnchor ?? frameHeadNow) + chargeMs
          : null;
      }
    }
    if (stepped.events.includes('modal-open')) {
      rop2InitTouchPoint(touchLatch); // QuikSave_OnMsgOpen @0x45b9c -> ElementPointXY @0x5bec8 -> initTouchPoint @0x5becc
      state.skipNextPlayFrame = true;
      const pauseNow = r.readNow();
      const anchor = state.frameHeadNow ?? state.playResumeAnchor;
      if (pauseNow !== null && anchor !== null) {
        const remainder = Math.max(0, Math.floor(pauseNow - anchor));
        if (remainder > 0) (/** @type {any} */ (callSeam))(ctx.session, 'gameoverPlayFrame', remainder);
      }
    }
    if (prev.state === 3) consumeGameOverModalTouch(r, prev);
  });
}

/**
 * @param {RoP2GameOverRuntime} r
 * @param {any} dtMs
 * @param {any} clockDeltaMs
 * @param {any} [mainFrameParity]
 * @returns {number}
 */
function tickGameOverAdapter(r, dtMs, clockDeltaMs, mainFrameParity = null) {
  const { ctx, frames, state, touchLatch } = r;
  if (!state.mounted || !state.run) return 0;
  if (state.pendingTeardown) {
    // The free half commits on the first tick AFTER the staged dismiss
    // frame painted — never in the staging pump (the landing repaints
    // synchronously and would overpaint the black frame in the same pass).
    if (state.teardownPainted) {
      const suppressReleaseClock = state.skipInitialClockCharge;
      state.skipInitialClockCharge = false;
      const chargeMs = Number.isFinite(clockDeltaMs) && clockDeltaMs > 0
        ? clockDeltaMs
        : (Number.isFinite(dtMs) && dtMs > 0 ? dtMs : frames.tickMs);
      if (!suppressReleaseClock) {
        callSeam(ctx.session, 'gameoverChapterFrame', chargeMs);
        if (state.skipNextPlayFrame) state.skipNextPlayFrame = false;
        else callSeam(ctx.session, 'gameoverPlayFrame', chargeMs);
      }
      commitGameOverTeardown(r);
    }
    return 0;
  }
  const suppressClock = state.skipInitialClockCharge;
  state.skipInitialClockCharge = false;
  const frameHeadNow = r.readNow();
  state.frameHeadNow = frameHeadNow;
  return frames.advance(dtMs, (/** @type {number} */ frameIndex) => {
    if (state.pendingTeardown) return; // staged mid-burst: frozen (native freed in the stage frame)
    const prev = state.run;
    const parity = Number.isInteger(mainFrameParity) ? (mainFrameParity & 1) : r.sessionMainFrameParity(frameIndex);
    const stepped = advanceRoP2GameOver(prev, parity); // MainFrame bit0 gate 0x43bc8
    // QuikSave_Render's ProcessSave runs at the render HEAD (0x465f0)
    // before the draw; the step word is visible on that same frame.
    const modalStep = modalProcessSaveStep(prev, stepped);
    state.paintRun = stepped.events.includes('ending-bank-persist') ? stepped.state
      : (modalStep === null ? prev : { ...prev, saveStep: modalStep });
    state.run = stepped.state;
    handleGameOverFrameEvents(r, stepped.events, prev);
    // [round-2 item 7] The play clock runs through the presentation
    // (EventMgr_Render resumes it @0x3fcd0 every frame): the frames up to
    // the modal open are folded by QuikSave_OnMsgOpen(1)'s PlaytimePause(1)
    // (@0x45b48) into the word SaveEndSwitch writes; the frame right
    // after that pause is the resume edge (PlaytimePause(0) restarts the
    // span there — the gap is never counted), later modal frames run on.
    // The flush reads the word BEFORE this frame's slice is added.
    // SP4: the chapter runs on every gameover frame (no TimerPause caller
    // on the path — OnMsgOpen(1) folds playtime, never the chapter).
    const chargeMs = Number.isFinite(clockDeltaMs) && clockDeltaMs > 0 ? clockDeltaMs : frames.tickMs;
    if (!suppressClock) {
      callSeam(ctx.session, 'gameoverChapterFrame', chargeMs);
      if (state.skipNextPlayFrame) {
        state.skipNextPlayFrame = false;
        state.playResumeAnchor = r.readNow() ?? frameHeadNow;
      } else {
        callSeam(ctx.session, 'gameoverPlayFrame', chargeMs);
        state.playResumeAnchor = (state.playResumeAnchor ?? frameHeadNow) !== null
          ? (state.playResumeAnchor ?? frameHeadNow) + chargeMs
          : null;
      }
    }
    if (stepped.events.includes('modal-open')) {
      rop2InitTouchPoint(touchLatch); // QuikSave_OnMsgOpen @0x45b9c -> ElementPointXY @0x5bec8 -> initTouchPoint @0x5becc
      state.skipNextPlayFrame = true;
      const pauseNow = r.readNow();
      const anchor = state.frameHeadNow ?? state.playResumeAnchor;
      if (pauseNow !== null && anchor !== null) {
        const remainder = Math.max(0, Math.floor(pauseNow - anchor));
        if (remainder > 0) (/** @type {any} */ (callSeam))(ctx.session, 'gameoverPlayFrame', remainder);
      }
    }
    if (prev.state === 3) consumeGameOverModalTouch(r, prev);
  });
}

/**
 * @param {RoP2GameOverRuntime} r
 * @returns {any}
 */
function paintGameOverAdapter(r) {
  const { ctx, publish, state } = r;
  if (!state.mounted || !ctx.ctx || !state.run) return null;
  // S18-15: GameFrame_drawGameOver @0x437c8 paints the CURRENT state and
  // counter first; the +1/transition tail runs at 0x43a88/0x43c3c/0x43c68.
  // `paintRun` is that pre-tail snapshot. It is consumed only after a
  // completed plan replay, so the app's step-then-paint order renders the
  // final frame of each state (draws 15/26/57) instead of the next one.
  const view = state.paintRun ?? state.run;
  publish('rop2GameOverFrame', String(view.frame));
  publish('rop2GameOverSaveStep', String(view.saveStep ?? ''));
  const assets = ctx.assets?.() ?? null;
  if (!assets) { publish('rop2GameOverArt', 'pending'); return null; }
  try {
    const plan = rop2GameOverRenderFrame(view, { texts: modalTextsOf(r) });
    publish('rop2GameOverPhase', plan.phase);
    const audit = /** @type {any} */ (paintRoP2GameOverPlan(ctx.ctx, plan, assets));
    publish('rop2GameOverPaint', jsonCap(audit, 2000));
    publish('rop2GameOverError', '');
    state.paintRun = null; // tail committed: the next paint sees the advanced state
    if (state.pendingTeardown) state.teardownPainted = true;
    return audit;
  } catch (error) {
    publish('rop2GameOverError', String((/** @type {any} */ (error))?.message ?? error));
    state.paintRun = null;
    // A fail-closed draw still ends the terminal (native frees
    // unconditionally at the end of the state-4 Render); only a
    // host-not-ready early-return above stays staged.
    if (state.pendingTeardown) state.teardownPainted = true;
    return null;
  }
}

/**
 * @param {RoP2GameOverRuntime} r
 * @returns {boolean}
 */
function unmountGameOverAdapter(r) {
  const { publish, state, privateTouchLatch } = r;
  if (privateTouchLatch) rop2InitTouchPoint(privateTouchLatch);
  state.mounted = false;
  state.run = null;
  state.paintRun = null;
  state.pendingTeardown = null;
  state.teardownPainted = false;
  publish('rop2GameOver', 'unmounted');
  return true;
}

/**
 * @param {RoP2GameOverRuntime} r
 * @returns {any}
 */
function statusGameOverAdapter(r) {
  const { frames, state } = r;
  return {
    mounted: state.mounted,
    endingId: state.endingId,
    running: !!state.run,
    state: state.run?.state ?? null,
    frame: state.run?.frame ?? null,
    saveStep: state.run?.saveStep ?? null,
    spriteCell: state.run?.spriteCell ?? null,
    saveFailed: state.run?.saveFailed === true,
    keyAccepted: state.run?.keyAccepted ?? false,
    freed: state.run?.freed ?? false,
    lastEvents: state.lastEvents.slice(),
    // S17-R3-02: GameFrame_drawGameOver's state-4 black draw calls
    // freeGameOver @0x43710 in the same invocation (@0x43c64), writing
    // GO-active=0xff immediately; the staged host teardown must not keep
    // the game-over key owner once that frame has painted.
    inputRetired: state.pendingTeardown !== null && state.teardownPainted === true,
    frames: frames.frames,
    // QuikSave_OnMsgOpen @0x45b48 pauses playtime once; QuikSave_Render @0x4667c
    // -> EventMgr_Render @0x3fcd0 resumes PlaytimePause(0) on next frame.
    playtimePaused: state.skipNextPlayFrame,
  };
}

/**
 * @param {RoP2GameOverCtx} [ctx]
 * @returns {any}
 */
export function createRoP2GameOverAdapter(ctx = {}) {
  const r = createGameOverRuntime(ctx);
  const handlePointer = /** @type {(lx: number, ly: number) => any} */ ((lx, ly) => handleGameOverPointer(r, lx, ly));
  const handleKey = /** @type {() => any} */ (() => handleGameOverKey(r));
  return Object.freeze({
    surface: 'gameover',
    /** @param {any} [options] @returns {boolean} */
    mount(options = {}) { return mountGameOverAdapter(r, options); },
    /** @param {any} [clockDeltaMs] @param {any} [mainFrameParity] @returns {number} */
    stepFrame(clockDeltaMs, mainFrameParity = null) { return stepGameOverFrame(r, clockDeltaMs, mainFrameParity); },
    /** @param {any} [dtMs] @param {any} [clockDeltaMs] @param {any} [mainFrameParity] @returns {number} */
    tick(dtMs, clockDeltaMs, mainFrameParity = null) { return tickGameOverAdapter(r, dtMs, clockDeltaMs, mainFrameParity); },
    /** @returns {any} */
    paint() { return paintGameOverAdapter(r); },
    handlePointer,
    handleClientPointer: clientPointer(ctx, handlePointer),
    handleKey,
    /** @returns {boolean} */
    dismiss() { return handleGameOverKey(r) === 'accepted'; },
    /** @returns {boolean} */
    unmount() { return unmountGameOverAdapter(r); },
    /** @returns {any} */
    status() { return statusGameOverAdapter(r); },
    // Pure mirrors for the headless harness / QA replay:
    /** @returns {any} */
    plan() {
      if (!r.state.run) return null;
      try { return rop2GameOverRenderFrame(r.state.paintRun ?? r.state.run, { texts: modalTextsOf(r) }); } catch { return null; }
    },
    /** @param {any} elapsedMs @param {any} [options] @returns {any} */
    at(elapsedMs, options = {}) {
      return rop2GameOverPlanAt(r.state.endingId, elapsedMs, /** @type {any} */ ({
        gameTickMs: r.frames.tickMs, tickPhase: options.tickPhase ?? 0,
        keyElapsedMs: options.keyElapsedMs ?? null, texts: modalTextsOf(r),
      }));
    },
  });
}
