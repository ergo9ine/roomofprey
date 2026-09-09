/** Pack 2 round-2 surface S05 — the timer callback's owner is fixed at the
 * frame head (S05-03).
 *
 * NATIVE timerCB @0x68c60 calls MainFrame_Process once (@0x68c80) and then
 * MainFrame_Render once (@0x68c84); the render cannot re-enter the process
 * callback after it installs a new owner. EventMgr_OnMsgEvent @0x39b9c
 * installs Process=MainFrame_Null (@0x39bbc) with Render=EventMgr_Render
 * (@0x39bcc). EventMgr_Render @0x3fb08 calls EventMgr_tickEvent @0x3fb5c; a
 * 0 return means "script exhausted" and EventMgr_tickEvent installs
 * GameFrame_SetElementFunc (@0x3fa84/@0x3fae0/@0x3faf4), after which
 * EventMgr_Render branches to its epilogue at 0x3fb64 and returns without
 * Map_drawMap (0x3fbb8) or any GameFrame_Process. GameFrame_Process/KeyProc
 * therefore first run on the NEXT timer callback.
 *
 * The test drives the production rop2GameSlice from src/app.js with a real
 * pack-2 boot session and observes the GameFrame-only seams (world touch
 * head, KeyProc, OK replay, first-draw rescan, room/cursor walk, timer poll).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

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

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

/** Build the real rop2GameSlice over a real session; the GameFrame-only
 *  seams are spies so the owner of each slice is observable. */
function gameSliceHarness(boot) {
  const calls = {
    worldTouch: 0, keyProc: 0, replayOk: 0, advanceRoomTick: 0,
    timerPoll: 0, situ: 0, roomCursorRefresh: 0, okDone: 0,
  };
  const dataset = {};
  const nav = {
    mapId: boot.session.mapId,
    block: boot.session.camFx,
    view: { mapW: 240, mapH: 400, showX: 0, showY: 50, showW: 240, showH: 300, camX: 0, camY: 50, maxCamX: 0, maxCamY: 100, scrollX: 0, scrollY: 1 },
    cursor: { x: 120, y: 160, edgeDir: 100, type: 0, lastDir: 0 },
    camera: { x: 0, y: 50 },
    hover: null,
  };
  const scope = {
    rop2: {
      session: boot.session,
      isScenePaintPending: () => false,
      noteDialogueArt: () => {},
      primeFrameArt: () => {},
      advanceRoomTick: () => { calls.advanceRoomTick += 1; return false; },
      takeRoomCursorOkDone: () => false,
      roomCursorOkBusy: () => false,
      tickGameFrameSitu: () => { calls.situ += 1; return false; },
      dialogueInputBlocked: () => false,
    },
    canvas: { dataset },
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2Mini: null,
    rop2VmFn: (name) => {
      const fn = boot.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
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
    rop2WorldNavStale: () => false,
    rop2WorldNav: nav,
    rop2WorldNavPublished: `${nav.mapId}:${nav.cursor.x}:${nav.cursor.y}:${nav.camera.x}:${nav.camera.y}`,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: (n, verb) => { if (verb === 'refresh') calls.roomCursorRefresh += 1; },
    cursorHandoffRescanRoP2: () => ({ cursor: nav.cursor, edgeDir: 100, hover: null }),
    rop2WorldData: () => ({ doors: [], objects: [], zones: [], edgeMap: [] }),
    rop2WorldTouchFrameHead: () => { calls.worldTouch += 1; },
    rop2GameFrameKeyProcFrame: () => { calls.keyProc += 1; },
    rop2ReplayLatchedWorldOk: () => { calls.replayOk += 1; },
    rop2RunWorldOkDone: () => { calls.okDone += 1; },
    rop2PollRoomTimerAfterInput: () => { calls.timerPoll += 1; return false; },
    rop2RepaintAfterTap: async () => boot.session.snapshot(),
    rop2OptOverlay: null,
    rop2DrawBackStep: () => {},
    rop2MenuAnimPending: false,
    rop2RepaintScheduled: async () => {},
    netManageFrame: () => ({ state: null }),
    rop2ApplyNetworkCadence: () => {},
    rop2PublishWaitState: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2WorldOkDue: false,
    rop2RouteBusy: false,
    rop2CollSaveStep: 0,
    rop2FlushDeferredInputs: () => false,
  };
  const body = extractFunction(APP_SOURCE, 'rop2GameSlice');
  const make = new Function('scope', `with (scope) {
    let rop2FirstDrawPending = false;
    let rop2EventReturnFrame = false;
    ${body}
    return { run: rop2GameSlice, firstDraw: () => rop2FirstDrawPending };
  }`);
  const api = make(scope);
  return { slice: () => api.run(), firstDraw: () => api.firstDraw(), calls };
}

test('S05-03: the slice that drains an EventMgr script does not run GameFrame input or its first-draw rescan', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(0);
  settle(session);
  assert.equal(session.wait, null, 'scene 0 is idle after its intro');

  // Shipped scene-0 event 5 is one dialogue line (textId 25). EventMgr owns
  // the frame until the OK acknowledgement is serviced by a render.
  assert.equal(session.dispatchEvent(1, 5), true, 'the inspect event starts');
  assert.equal(session.wait, 'dialogue', 'EventMgr owns the frame (Process=MainFrame_Null)');
  assert.equal(session.requestDialogueAdvance(() => true), true, 'the OK press is acknowledged');

  const host = gameSliceHarness(boot);
  host.slice();
  assert.equal(session.wait, null, 'this slice drained the script');
  assert.deepEqual(host.calls, {
    worldTouch: 0, keyProc: 0, replayOk: 0, advanceRoomTick: 0,
    timerPoll: 0, situ: 0, roomCursorRefresh: 0, okDone: 0,
  }, 'EventMgr installed GameFrame but the rest of this callback belongs to EventMgr_Render');
  assert.equal(host.firstDraw(), true, 'SetElementFunc armed the GameFrame first-draw rescan for the next frame');

  // timerCB's next callback has GameFrame as both Process and Render owner.
  host.slice();
  assert.equal(session.wait, null, 'the idle room stays idle');
  assert.equal(host.calls.worldTouch, 1, 'GameFrame_Process checkTouchPoint runs now');
  assert.equal(host.calls.keyProc, 1, 'GameFrame_KeyProc @0x44d3c runs now');
  assert.equal(host.calls.advanceRoomTick, 1, 'GameFrame_Render -> Map_drawMap walks the cells now');
  assert.equal(host.calls.timerPoll, 1, 'GameFrame_Render -> drawTimer polls now');
  assert.equal(host.firstDraw(), false, 'the first-draw rescan ran on this frame');
  assert.equal(host.calls.roomCursorRefresh, 1, 'the handoff rescan republished the stationary cursor');
});
