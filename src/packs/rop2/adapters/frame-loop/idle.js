// @ts-check
import { installRoP2DefaultFrameRate } from '../../domain/cadence.js';

/**
 * Native EventMgr_Render tail classification (gameover/credits mounts and
 * the return-to-idle flags) for the idle slice snapshot.
 * @param {any} c
 * @param {any} animSnap
 * @param {{ minigameExitLoaderAtHead: boolean, eventMgrBusyAtHead: boolean, eventMgrOwnedAtHead: boolean }} head
 * @returns {boolean} eventMgrRenderPending
 */
export function applyRop2IdleRenderVerdicts(c, animSnap, head) {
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
export function runRop2IdleProcessFrame(c, animSnap, eventFrameDrained) {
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
export function rescanRop2IdleFirstDraw(c, animSnap, eventFrameDrained) {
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
export function isRop2IdleRoomForPickup(c, s) {
  if (!s || s.error || s.wait !== null) return false;
  if ((s.funcQueue?.length ?? 0) > 0 || (s.queue?.length ?? 0) > 0) return false;
  if (c.state.menu.active.isOpen() || c.rop2.menuLoading || c.state.qm.active?.open || c.state.mini.active) return false;
  return c.state.save.worldSaveStep === 0 && c.state.save.collSaveStep === 0;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function deliverRop2IdlePickups(c) {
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
export function finishRop2IdleSliceRepaint(c, ctx) {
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
export function runRop2IdleRenderVerdict(c, animSnap, head, enteredBefore) {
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
export function resolveRop2IdleRenderGate(rop2, animSnap, head, eventRetiredToIdleNow) {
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
export function readRop2FirstIdleRenderDue(c, postIdleSnap) {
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
export function runRop2PendingLoadWhat3(c) {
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
export function runRop2PreKeyFirstDrawRescan(c, animSnap, eventFrameDrained) {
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
