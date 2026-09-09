import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createRoP2Boot, rop2SceneBackdropId } from '../src/game/rop2/boot.js';
import {
  ROP2_DIR,
  ROP2_EDGE_NONE,
  ROP2_EVENT_NONE,
  ROP2_TRIGGER_ENTRY,
  ROP2_TRIGGER_OK,
  cursorHandoffRescanRoP2,
  cursorInitRoP2,
  cursorRefreshRoP2,
  cursorStepRoP2,
  hitTestRoP2,
  rop2MapViewRect,
} from '../src/game/rop2/cursor2.js';
import { spriteResourceNames } from '../src/render/rop2/room.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import {
  ROP2_GF_DEFERRED_KEYS,
  ROP2_NOKEY,
  createRoP2KeyLatch,
  rop2CursorMoveStep,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyProcTail,
  rop2GameFrameKeyReleased,
} from '../src/ui/rop2/keylatch.js';
import { ROP2_KEY } from '../src/ui/rop2/keys.js';
import { extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 2000) {
  for (let i = 0; i < limit && !(session.wait === null && session.funcQueue.length === 0); i += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

function makeFirstDrawOrderHarness(boot, latch) {
  let clockMs = 1000;
  const dataset = {};
  const dispatches = [];
  const fnNames = [
    'rop2ResetWorldNav',
    'rop2BindNavToVmBlocks',
    'rop2WorldNavStale',
    'rop2PublishRoomCursor',
    'rop2PublishRoomCamera',
    'rop2PublishNavCursor',
    'rop2WorldObjects',
    'rop2WorldData',
    'rop2IdleCursorStep',
    'rop2GameFrameOwnsKeys',
    'rop2GameFrameKeyProcFrame',
    'rop2IdlePressOk',
    'rop2RunWorldOkDone',
    'rop2GameSlice',
  ];
  const fnBodies = fnNames.map((n) => extractFunction(APP_SOURCE, n)).join('\n');
  const scope = {
    rop2: boot,
    rop2SceneBackdropId,
    rop2KeyLatch: latch,
    canvas: { dataset },
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2VmFn: (name) => {
      const fn = boot.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldCameraPainted: null,
    rop2WorldOkLatch: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkPending: null,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2PrevWait: null,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => boot.session.camFx?.state ?? 0,
    rop2PublishWorldGate: () => {},
    dispatches,
    rop2DrainWorldDispatch: async (info) => { dispatches.push(info); },
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2RepaintAfterTap: async () => boot.session.snapshot(),
    rop2RepaintScheduled: async () => {},
    rop2Host: {
      audio: { handle: () => {} },
      title: { tick: () => {} },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false }) },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    drainRoP2Audio: () => {},
    getRoP2FrameSliceMs: () => 50,
    installRoP2DefaultFrameRate: () => {},
    rop2OptOverlay: null,
    rop2DrawBackStep: () => {},
    rop2MenuAnimPending: false,
    netManageFrame: () => ({ state: null }),
    rop2ApplyNetworkCadence: () => {},
    rop2PublishWaitState: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2FlushDeferredInputs: () => false,
    rop2GameFrameKeyArm: () => 'noop',
    rop2KeyIntent: () => 'OK',
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    cursorStepRoP2,
    hitTestRoP2,
    rop2CursorMoveStep,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    ROP2_GF_DEFERRED_KEYS,
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_DIR,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_ENTRY,
    ROP2_TRIGGER_OK,
    ROP2_NOKEY,
    ROP2_KEY,
    Date: { now: () => clockMs },
  };
  return new Function('scope', `with (scope) {
    let rop2FirstDrawPending = false;
    let rop2EventReturnFrame = false;
    ${fnBodies}
    return {
      resetNav: () => rop2ResetWorldNav(),
      getNav: () => rop2WorldNav,
      step: (dir, nowMs) => { clockMs = nowMs; return rop2IdleCursorStep(dir, nowMs); },
      pressOk: () => rop2IdlePressOk(),
      setFirstDrawPending: (v) => { rop2FirstDrawPending = v; },
      getFirstDrawPending: () => rop2FirstDrawPending,
      slice: () => rop2GameSlice(),
      dispatches: () => dispatches,
      dataset: canvas.dataset,
    };
  }`)(scope);
}

// S05-03 (ORIGINAL-BUG P2-S05-R3-03):
// - GameMenu_Close @ 0x49940 -> GameFrame_SetElementFunc @ 0x432f4 -> GameFrame_SetFirstDraw
//   @ 0x43284 stores GameFrame+4 = 1 (@0x43290).
// - On the next GameFrame_Process @ 0x458b4, GameFrame_KeyProc runs FIRST (@0x458e4) and the
//   first-draw Cursor_checkObject rescan runs AFTER it (@0x45910).
// - Over SCR_M_64 unlocked door 1 at (108, 60), pressing OK on that first-draw frame first runs
//   Cursor_pressOkKey @ 0x30c2c (motion = 1, okLatch = 1), and then the first-draw Cursor_checkObject
//   @ 0x306fc misses door 0 (Cursor_setBeforeCursor @ 0x308a8) and re-enters unlocked door 1
//   (Cursor_changeFootCursor @ 0x30c08), resetting motion to 0 while leaving +0x21 okLatch = 1.
// - No confirm animation or door dispatch occurs, and further OK presses remain blocked until
//   a real cursor movement or tap clears the stale +0x21 latch.
test('S05-03: first-draw Cursor_checkObject runs after KeyProc in rop2GameSlice, cancelling door>=1 OK motion while keeping okLatch=1', async () => {
  const boot = await bootPack2();
  boot.enterScene(64);
  const s = boot.session;
  settle(s);
  await boot.renderRoom();
  assert.equal(s.game.doors[1]?.state, 1, 'SCR_M_64 entry script opens door index 1');

  const latch = createRoP2KeyLatch();
  const host = makeFirstDrawOrderHarness(boot, latch);
  host.resetNav();

  // Move from start (140, 160) on room 23 (280x220) to (108, 60) over unlocked door 1.
  rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, 1000, 1000);
  host.step(ROP2_DIR.LEFT, 1100);
  host.step(ROP2_DIR.LEFT, 1200);
  rop2GameFrameKeyReleased(latch);
  for (let i = 0; i < 4; i += 1) host.step(ROP2_DIR.LEFT, 1400 + i * 50);
  for (let i = 0; i < 20; i += 1) host.step(ROP2_DIR.UP, 2000 + i * 50);
  assert.deepEqual({ x: host.getNav().cursor.x, y: host.getNav().cursor.y }, { x: 108, y: 60 });
  assert.equal(host.getNav().hover?.kind, 'door');
  assert.equal(host.getNav().hover?.index, 1);

  // Simulate GameMenu_Close -> GameFrame_SetElementFunc -> SetFirstDraw(1), with OK pressed
  // before the next scheduled GameFrame_Process slice.
  host.setFirstDrawPending(true);
  rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, 3500, 3500);

  await host.slice();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(host.getFirstDrawPending(), false, 'first-draw rescan executed and cleared firstDrawPending');
  const visAfterFirstDraw = boot.roomCursorVisual();
  assert.equal(visAfterFirstDraw.type, 2, 'cursor remains foot');
  assert.equal(visAfterFirstDraw.motion, 0, 'post-KeyProc first-draw Cursor_checkObject reset motion from 1 to 0');
  assert.equal(visAfterFirstDraw.okLatch, 1, 'stale +0x21 okLatch=1 survives Cursor_changeFootCursor');

  // 30 subsequent GameFrame slices dispatch nothing because motion is 0.
  for (let f = 0; f < 30; f += 1) {
    await host.slice();
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(host.dispatches().length, 0, '30 frames dispatch no door event');
  assert.equal(s.mapId, 64);

  // A second OK press is swallowed by the stale +0x21 okLatch (@0x30c44-0x30c4c).
  const blockedOk = await host.pressOk();
  assert.equal(blockedOk, 'world:ok-latched', 'stale +0x21 latch blocks subsequent OK presses');

  // Stepping the cursor inside door 1 ((108, 60) -> (108, 65)) clears the stale okLatch (@0x31cd0),
  // after which an ordinary non-first-draw OK completes and dispatches door 1.
  rop2GameFrameKeyReleased(latch);
  host.step(ROP2_DIR.DOWN, 4000);
  assert.equal(boot.roomCursorVisual().okLatch, 0, 'cursor movement clears stale +0x21 okLatch');

  rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, 4200, 4200);
  for (let f = 0; f < 12; f += 1) {
    await host.slice();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.equal(host.dispatches().length, 1, 'subsequent non-first-draw OK dispatches door 1 after 11 frames');
  assert.equal(host.dispatches()[0].eventId, s.game.doors[1].eventId & 0xff);
});
