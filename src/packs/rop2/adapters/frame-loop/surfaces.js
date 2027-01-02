// @ts-check
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import {
  ROP2_DRAW_BACK, rop2DrawBackStep,
} from '../../presentation/render/menu.js';
import { netManageFrame } from '../../presentation/ui/net-manage.js';
import {
  readRop2WallMs, syncRop2ScenePaintRetry,
} from '../state.js';
import { rop2RepaintAfterTap } from './repaint.js';
import { ROP2_FRAME_FALLBACK_POLICY } from './shared.js';

/**
 * NetMenu state 24 (SMS upload) & state 8 timeout frames advance on the
 * scheduled Render only.
 * @param {any} c
 * @param {number} renderDt
 * @returns {void}
 */
export function tickRop2OptOverlayNetManage(c, renderDt) {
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
export function runRop2MenuSweepSlice(c, enteredBefore, globalFrame) {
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
export function tickRop2FrameSurfaces(c, snap, frame) {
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
export function finishRop2GameSliceTail(c, snap) {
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
export function flushRop2ClosedMenuRepaint(c, snap) {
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
export function finishRop2WorldSavePollTail(c) {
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
 * S11-05: classify wait transitions once per admitted frame.
 * @param {any} c
 * @returns {void}
 */
export function syncRop2SurfaceTransitions(c) {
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
export function classifyRop2Transition(c, snap, menu) {
  const blocked = applyRop2BlockedTransition(c, snap);
  if (blocked !== null) return blocked;
  return applyRop2RenderGateTransition(c, snap, menu) ? true : null;
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean | null}
 */
export function applyRop2BlockedTransition(c, snap) {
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
export function applyRop2RenderGateTransition(c, snap, menu) {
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
