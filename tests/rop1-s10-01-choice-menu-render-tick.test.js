/**
 * S10-01 (round 21): a MENU CLR tap during an unconfirmed choice is
 * Render-owned and must not paint the notebook one tick early.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - EventMgr_Render 0x39688 starts with MainFrame_isTouchState 0x4e014
 *   (0x39694). When a point is latched it calls EventMgr_checkTouchPoint
 *   0x35788 (0x39744) and then BRANCHES BACK to 0x396a8: the same invocation
 *   still runs EventMgr_tickEvent 0x39510, EventMgr_drawMap 0x3786c,
 *   EventMgr_drawScreenEffect 0x370e8, EventMgr_drawText and
 *   EventMgr_drawSelect 0x35b30, so the retiring choice frame is painted.
 * - EventMgr_checkTouchPoint 0x35788: EventMgr_isSelectPopup 0x35534 and
 *   phase == 9 (0x357a8..0x357b0) -> MainFrame_checkPointSoftKey2 0x4db78
 *   (0x35810). On a hit it calls GMenuFrame_OnMsgGameMenu(1) 0x3b2b8
 *   (0x35820).
 * - GMenuFrame_OnMsgGameMenu 0x3b2b8 -> GMenuFrame_Initialize 0x3b208
 *   (Char/KW/Option init, setSelMenu) then tail-calls
 *   GMenuFrame_SetElementFunc 0x3af28 (0x3b2c4): MainFrame_ElementAt 0x4da70
 *   installs GMenuFrame_Render 0x3b484 and MainFrame_ElementPointXY 0x4df7c
 *   clears the touch point. GMenuFrame_Initialize 0x3b260 tail-calls
 *   MyTimer_setFrameRateMenu 0x56760, which stores the 50 ms menu period.
 *   Nothing paints GMenuFrame during the tap tick; the next 50 ms tick
 *   dispatches the installed 0x3b484.
 *
 * The port used to open the notebook inside consumeNativeChoicePoint before
 * session.tick/renderGame, so renderGame composed the menu on the tap tick and
 * skipped the retiring EventMgr frame (paintNativeChoice/didRender). The fix
 * keeps the native state install on the tap tick and commits it after that
 * tick's paint; the menu composes on the next tick. This test drives the real
 * gameStep/renderGame/consumeNativeChoicePoint/commitNativeMenuOpen with the
 * real GameSession, choice controller and native menu; only render leaves are
 * spies, so it asserts ordering and the paint owner, not pixels.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { choiceRequestFor, isChoiceSoftkeyPoint } from '../src/game/native-choice-host.js';
import { dialogueLayout } from '../src/render/scene.js';

function build({ pack = 1 } = {}) {
  const h = makeS05Host({ w: 275, h: 206, pack, script: '330708090304', strings: [
    { id: 7, text: 'Choose' }, { id: 8, text: 'First' }, { id: 9, text: 'Second' },
  ] });
  const { c, session } = h;
  const log = [];
  const didRender = [];
  c.dialogueLayout = dialogueLayout;
  c.layoutText = (rawText) => {
    const chars = Array.from(rawText);
    return { pages: [{ rawStart: 0, rawEnd: chars.length,
      lines: [{ items: chars.map((ch, i) => ({ kind: 'glyph', char: ch, rawIndex: i, advance: 8 })) }] }] };
  };
  c.bitmapFont = {};
  c.iconAdvances = [];
  c.textRevealMode = 'basic';
  c.pagesCache = { key: null, textbox: null, pages: [], nativePagePending: false,
    nativeRevealPage: 0, nativeRawOffset: 0 };
  c.pageIndex = 0;
  c.revealShown = 0;
  c.isChoiceSoftkeyPoint = isChoiceSoftkeyPoint;
  c.notify = (msg) => log.push(['notify', String(msg)]);
  if (c.paintOwner) {
    c.paintOwner.begin = (token) => { log.push(['paintOwner.begin', token]); return true; };
    c.paintOwner.finish = () => {};
    c.paintOwner.isOwner = () => true;
  }
  Object.assign(c, {
    menuReturnPaint: null, menuRepaintWanted: null, quickSaveState: null, INSPECT: false,
    buildInspector() {}, syncChrome() {}, lastGeometry: null, lastPanelSig: null,
    syncNativeCursorMovementMode() {}, nativeMenuArtAvailable: () => true,
    nativeTitleReturnOwnsInput: () => false,
    portraits: { ...(c.portraits || {}), step() {} },
    placedSprites: { commit() {} },
    buildSceneState: (sceneSnap, opts) => {
      log.push(['buildSceneState', {
        nativeEventMap: opts?.nativeEventMap === true,
        deferTimerSample: opts?.deferTimerSample === true,
        sceneStatus: sceneSnap?.status ?? null, sceneWait: sceneSnap?.wait ?? null,
      }]);
      return { map: null, face: null, placedAdvances: [], timer: null, effectSprite: null, effectImage: null };
    },
    console,
    preflightMenuComposition: async () => { log.push(['preflightMenuComposition']); return { status: 'ready', prepared: {} }; },
    beginOverviewMenuRender: () => { log.push(['beginOverviewMenuRender']); return true; },
    commitMenuComposition: () => { log.push(['commitMenuComposition']); return 'painted'; },
    renderer: {
      render: async () => { log.push(['renderer.render']); return { status: 'painted' }; },
      prepareScene: async () => ({ prep: true }),
      commitPreparedScene: (_prep, opts) => {
        if (opts?.choice) { log.push(['commitPreparedScene.choice']); opts.choice({}); }
        else log.push(['commitPreparedScene.room']);
        return { status: 'painted' };
      },
      present() { log.push(['renderer.present']); },
      invalidate() {},
    },
    syncChoiceOwner: () => c.choiceOwner,
    buildNativeChoicePlan: () => ({ close: false }),
    resolveChoiceArt: async () => ({}),
    validateNativeChoiceAssets: () => {},
    probeChoiceDrawable: () => {},
    choiceReceiptCurrent: () => true,
    paintNativeChoice: () => { log.push(['paintNativeChoice']); },
    paintSessionAcquisitionOverlay: async () => {},
    choicePaintTracker: { shouldAdvance: () => false },
    sessionAcquireModel: () => null,
    resolveAcquisitionArt: async () => ({}),
    validateAcquisitionAssets: () => {},
    acquisitionIdentityOf: () => null,
    popupAckStillValid: () => false,
    sessionPopupSeq: 0,
    GAME_PACK: { id: pack },
    GameHaltError: class GameHaltError extends Error {},
    OpeningHaltError: class OpeningHaltError extends Error {},
    QUICKSAVE_DONE_TEXT_ID: 0, QUICKSAVE_NOTICE_WIDTH: 0,
    QUICKSAVE_PHASE_DONE: 0, QUICKSAVE_SAVING_TEXT_ID: 0,
    processNativeQuitSaveRender: () => true, processQuickSaveRender: () => true,
    stampQuickSavePaint() {}, quickSavePaint: null, quickSaveGen: 0,
    consumeNativeWorldPoint() {}, lastTick: 0,
    menuUiText: () => '', paintAcquisition() {}, paintCommonNotice() {},
    describeCommonNoticeDraw: () => null, finishNativeCursorPaint: () => true,
    finishNativeRoomTimerPaint: () => true, timerRemainingMs: () => 0,
    takeOwnedAction() {}, terminalGo() {}, ensureGameOverOwner() {},
    closeNativeMenuSilent() {}, choiceResumeDue: () => false,
    pack1InputLive: () => false, canvas: { dataset: {} },
    nativeCursorPaintReceipt: () => null,
  });
  loadFunctions(c, ['tickDialogueReveal', 'pagesForDialogue', 'flatPageItems', 'advanceRevealStep',
    'choiceOwnerLive', 'choiceTapRow', 'choiceConfirmRow', 'queueNativeChoicePoint',
    'queueNativeChoiceRow', 'consumeNativeChoicePoint', 'renderGame', 'composeMenuFrame']);
  c.choiceOwner = { session, id: session.select.id,
    controller: createNativeChoice(choiceRequestFor(session.snapshot())), pendingPoint: null };
  const origDid = session.didRender.bind(session);
  session.didRender = () => { didRender.push(log.length); return origDid(); };
  return { ...h, c, session, log, didRender };
}

async function warm(h) {
  const pending = h.c.gameStep(h.c.request);
  if (pending && typeof pending.then === 'function') await pending;
  h.log.length = 0;
  h.didRender.length = 0;
}

test('S10-01: the MENU CLR tap tick paints the retiring choice frame; the notebook composes on the next tick', async () => {
  const h = build();
  const { c, session, log } = h;
  await warm(h);
  c.queueNativeChoicePoint(200, 390);
  assert.deepEqual({ ...c.choiceOwner.pendingPoint }, { x: 200, y: 390 });
  const step = c.gameStep(c.request);
  assert.equal(c.nativeMenu.isOpen(), false, 'the tap tick must not compose the notebook');

  await step;
  // Tap tick = one EventMgr_Render invocation: touch service, tickEvent,
  // drawMap/drawText/drawSelect (the port's choice commit + didRender).
  assert.ok(log.some(([kind]) => kind === 'paintNativeChoice'), 'the retiring choice frame is painted');
  assert.ok(log.some(([kind]) => kind === 'commitPreparedScene.choice'), 'the choice commits as the frame owner');
  assert.equal(log.some(([kind]) => kind === 'commitMenuComposition'), false, 'GMenuFrame does not paint on the tap tick');
  const scene = log.find(([kind]) => kind === 'buildSceneState')?.[1];
  assert.equal(scene?.nativeEventMap, true, 'EventMgr_drawMap owns the tap tick');
  assert.equal(h.didRender.length, 1, 'EventMgr_Render advanced the room render once (didRender)');
  assert.equal(session.select.selected, 0);
  assert.equal(session.select.confirmed, false);
  // The GMenuFrame install itself belongs to the tap tick (menu init,
  // 50 ms period, cleared touch point), exactly as GMenuFrame_SetElementFunc
  // 0x3af28/MainFrame_ElementPointXY 0x4df7c; only the paint moves.
  assert.equal(c.nativeMenu.isOpen(), true, 'the notebook state installs at the end of the tap tick');
  assert.equal(c.nativeMenu.snapshot().choiceRef, true);
  assert.equal(c.nativeMenu.snapshot().tab, 1);
  assert.equal(c.choiceOwner.pendingPoint, null, 'ElementPointXY clears the raw touch slot');

  // Next frame = the installed GMenuFrame_Render: the menu cadence branch
  // calls renderGame directly (no VM tick) and composes the notebook.
  log.length = 0;
  await c.renderGame(c.request, null, true);
  assert.ok(log.some(([kind]) => kind === 'commitMenuComposition'), 'the notebook composes on the next tick');
  assert.equal(log.some(([kind]) => kind === 'paintNativeChoice'), false, 'no second choice paint');
  assert.equal(session.select.selected, 0);
  assert.equal(session.select.confirmed, false);
});

test('S10-01 control: no MENU CLR tap keeps the ordinary choice tick unchanged', async () => {
  const h = build();
  await warm(h);
  await h.c.gameStep(h.c.request);
  assert.ok(h.log.some(([kind]) => kind === 'paintNativeChoice'));
  assert.equal(h.log.some(([kind]) => kind === 'commitMenuComposition'), false);
  assert.equal(h.didRender.length, 1);
  assert.equal(h.c.nativeMenu.isOpen(), false);
});

test('S10-01 control: the keyboard entry (CLR/Escape path) still opens immediately', async () => {
  const h = build();
  await warm(h);
  // App key routing for the choice 'cancel' action calls openNativeMenu(1,
  // { choiceRef: true }) directly; that path is KeyPressed-owned in the APK
  // and keeps its immediate commit/paint schedule.
  assert.equal(h.c.openNativeMenu(1, { choiceRef: true }), true);
  assert.equal(h.c.nativeMenu.isOpen(), true);
  assert.equal(h.c.nativeMenu.snapshot().choiceRef, true);
  assert.equal(h.c.nativeMenu.snapshot().tab, 1);
  h.log.length = 0;
  await h.c.renderGame(h.c.request, null, true);
  assert.ok(h.log.some(([kind]) => kind === 'commitMenuComposition'));
  assert.equal(h.log.some(([kind]) => kind === 'paintNativeChoice'), false);
});

test('S10-01: packs 2-6 never take the Render-owned Pack-1 deferral', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = build({ pack });
    await warm(h);
    // consumeNativeChoicePoint itself is Pack-1 gated; a stored Phase-9 point
    // must not install any notebook state in the shared host.
    h.c.choiceOwner.pendingPoint = { x: 200, y: 390 };
    await h.c.gameStep(h.c.request);
    assert.equal(h.c.nativeMenu.isOpen(), false, `pack ${pack}`);
    assert.equal(h.c.choiceOwner.pendingMenuOpen ?? null, null, `pack ${pack}`);
  }
});
