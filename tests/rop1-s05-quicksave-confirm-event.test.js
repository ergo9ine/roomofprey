// Native ground truth (libroomofprey1.arm32):
// QuikSave_Render 0x5b934..0x5b954 consumes touch (0x5b944), processes save (0x5b948),
// calls GameFrame_Render (0x5b94c), and jumps to drawPopupMsg (0x5b954).
// It never reinstalls QuikSave callbacks after GameFrame_Render.
// When an unfinished cursor OK animation completes during GameFrame_Render
// (Cursor_doingOkKey 0x309e4 -> EventMgr_checkAndDoEvent 0x3943c -> EventMgr_OnMsgEvent 0x377f0),
// EventMgr installs Null Process, EventMgr_Render, and EventMgr_KeyPressed through
// MainFrame_ElementAt 0x4da70. The retiring QuikSave frame finishes presenting its notice,
// but subsequent frames and input belong to EventMgr without requiring save acknowledgement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { NativeCursorInput, isRoomIdle, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import * as quick from '../src/ui/native-quicksave.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');

function createFixture({ withContact = true, functionHex = '250000' } = {}) {
  const map = {
    id: 900,
    imageId: 0,
    doors: [{ x: 30, y: 140, w: 20, h: 20, state: 1, imageIndex: -1, eventId: 3 }],
    sprites: [],
    zones: [],
    conditions: { chunks: [{ id: 0, hex: '' }, { id: 3, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: functionHex }] },
    strings: { entries: [{ id: 0, text: 'dialogue' }] },
  };
  const session = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(900);
  session.drainEffects();

  const input = session.nativeCursorInput;
  input.setMovement(2, 4, 'examine');
  if (withContact) {
    input.contact = { mode: 'examine', hit: { kind: 'door', eventId: 3, index: 0 }, edge: 0 };
  } else {
    input.contact = { mode: 'examine', hit: null, edge: 0 };
  }
  input.pressOk('examine', 4);
  // Advance 3 frames so the 4th paint completes confirmation:
  input.painted({ ...input.confirmation });
  input.painted({ ...input.confirmation });
  input.painted({ ...input.confirmation });
  assert.equal(input.confirmation.frame, 3);

  let busy = false;
  let presented = false;
  const nativeMenu = createNativeMenu();
  const c = vm.createContext({
    ...quick,
    session,
    maps: session.mapsById,
    sprites: session.nativeCursorSpriteDefs,
    GAME_PACK: { id: 1 },
    request: 1,
    NativeCursorInput,
    isRoomIdle,
    resolveSceneLayout,
    describeCursor,
    screen: 'game',
    paused: false,
    halt: false,
    appHidden: false,
    mg: null,
    secondary: null,
    lastSnap: session.snapshot(),
    lastMapId: 900,
    miniLoaderOwner: null,
    pendingActions: [],
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    menuRepaintWanted: null,
    menuReturnPaint: null,
    menuTickCount: 0,
    nativeCursorOwner: null,
    quickSaveGen: 1,
    quickSaveState: { gen: 1, nativePack1: true, phase: quick.QUICKSAVE_PHASE_DONE, session, token: 1 },
    quickSavePaint: { gen: 1, seq: 1, phase: quick.QUICKSAVE_PHASE_DONE },
    gameTickMs: 55,
    gameFrame: 7,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    playtimeMs: 300,
    timerRun: { running: false, minutes: 0, remainingMs: 0 },
    timerExpired: false,
    nativeMenu,
    minimapController: { isOpen: () => false },
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeTitleReturnOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    canSaveAt: () => ({ ok: true }),
    gate: { isCurrent: token => token === c.request },
    paintOwner: {
      busy: () => busy,
      begin: () => { if (busy) return false; busy = true; return true; },
      isOwner: token => busy && token === c.request,
      finish: token => { if (token === c.request) busy = false; },
    },
    canvas: { setAttribute() {} },
    syncChrome() {},
    hideFrameError() {},
    notify() {},
    reportError(error) { throw error; },
    pauseWithBoundary(error) { throw error; },
    portraits: { step() {} },
    placedSprites: { commit() {} },
    buildSceneState: () => ({ map: { cursor: { mode: 'examine' } }, face: null, placedAdvances: [] }),
    describeCommonNoticeDraw: plan => plan,
    menuUiText: (_id, fallback) => fallback,
    paintCommonNotice: () => {},
    renderer: {
      font: {},
      invalidate() {},
      present() { presented = true; },
      async prepareScene(sceneState) {
        if (sceneState?.map?.nativeCursorPaint) {
          sceneState.map.nativeCursorPaint();
        }
        return { status: 'ready' };
      },
      commitPreparedScene(_prepared, { choice }) {
        choice({});
        return { status: 'painted' };
      },
    },
    armedUseSlot: null,
    useCursorArmed: false,
    tapUsesItem: () => false,
    eligibleRoomEdge: () => 0,
    hitTest: () => null,
    shouldPauseTimerOnConfirm: () => false,
    pauseTimer: () => {},
    closeNativeMenuSilent: () => {},
    consumeEntryEffects: () => {},
    dialogueKeyOf: () => null,
    syncPlacedBank: () => {},
    ensureTrack: () => {},
    trackKeyFor: () => null,
    lastDialogueKey: null,
    lastPanelSig: null,
    nativeMenuArtAvailable: () => true,
    processQuickSaveRender: () => true,
    processNativeQuitSaveRender: () => true,
    consumeNativeWorldPoint: () => {},
    syncNativeCursorMovementMode: () => {},
    stampQuickSavePaint: () => {},
    finishNativeRoomTimerPaint: () => {},
  });

  const names = [
    'currentNativeCursorOwner', 'nativeCursorPaintReceipt', 'finishNativeCursorPaint',
    'quickSaveOwnsInput', 'quickSavePhase', 'quickSaveIsCurrent', 'renderGame',
  ];
  vm.runInContext(extractHostFunctions(source, names).source, c);
  return { c, session, nativeMenu, getPresented: () => presented };
}

test('S05-03: background cursor confirmation completing an event during QuikSave retires quicksave ownership', async () => {
  const h = createFixture({ withContact: true });
  assert.equal(h.c.quickSaveOwnsInput(), true, 'quicksave owns input before paint');
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'room is idle before confirm');

  await h.c.renderGame(h.c.request, null, true);

  assert.equal(h.getPresented(), true, 'quicksave notice frame was presented');
  assert.equal(isRoomIdle(h.session.snapshot()), false, 'event was dispatched by cursor confirmation');
  assert.equal(h.c.quickSaveState, null, 'quickSaveState must be retired after event transfer (QuikSave_Render 0x5b94c)');
  assert.equal(h.c.quickSaveOwnsInput(), false, 'quicksave must release input ownership to EventMgr');
});

// When an event completes instantly within its first tick (e.g. empty function chunk { id: 1, hex: '' }
// as shipped on map 22 function 27), EventMgr_tickEvent 0x39510 calls EventMgr_endEvent(1) 0x3800c
// and GameFrame_SetElementFunc 0x3dbbc (0x39654..0x3965c) to restore GameFrame callbacks in MainFrame_ElementAt.
// QuikSave_Render 0x5b94c does not reinstall QuikSave callbacks, so quickSaveState must still be retired
// even though the room is idle immediately after the tick.
test('S05-03: background cursor confirmation completing an instant event (empty function) during QuikSave retires quicksave ownership', async () => {
  const h = createFixture({ withContact: true, functionHex: '' });
  assert.equal(h.c.quickSaveOwnsInput(), true, 'quicksave owns input before paint');
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'room is idle before confirm');

  await h.c.renderGame(h.c.request, null, true);

  assert.equal(h.getPresented(), true, 'quicksave notice frame was presented');
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'instant event completed in first tick');
  assert.equal(h.c.quickSaveState, null, 'quickSaveState must be retired after event transfer (QuikSave_Render 0x5b94c)');
  assert.equal(h.c.quickSaveOwnsInput(), false, 'quicksave must release input ownership to EventMgr/GameFrame');
});

// Approved ROP1-B237 (S15-02): the bag / Quit tab / title confirmation legs
// after a pre-empted quick save are pinned against the real shipped app (real
// canvas hotspot click, real '0' quick save, real renderGame pre-emption, real
// notebook / QuitMenu / title host paths) in
// tests/rop1-s15-02-quicksave-preempt-host.test.js, compared with the same
// path run without a quick save. The former isolated fixture assertions here
// never reached the host and could not fail on a real leak.

test('S05-03 guard: background cursor confirmation without an event hit keeps quicksave ownership', async () => {
  const h = createFixture({ withContact: false });
  assert.equal(h.c.quickSaveOwnsInput(), true);

  await h.c.renderGame(h.c.request, null, true);

  assert.equal(h.getPresented(), true);
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'room remains idle when no event is hit');
  assert.ok(h.c.quickSaveState, 'quickSaveState is retained when no event takes over');
  assert.equal(h.c.quickSaveOwnsInput(), true);
});
