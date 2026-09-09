/** Pack-2 S10-05 (round 2): a notebook tap changes the picture on the NEXT owner frame.
 *
 * Native ELF libroomofprey2.arm32:
 *  - GameMenu_SetElementFunc @0x45ce4 installs Process = GameMenu_Process @0x45988, which is a
 *    bare `bx lr`, and Render = GameMenu_Render @0x49918.
 *  - GameMenu_Render draws drawBack @0x4991c, drawTitleIcon @0x49920, drawCancel @0x49924 and only
 *    then tests MainFrame_isTouchState @0x49928 and tail-calls GameMenu_checkTouchPoint @0x4993c:
 *    a stored tap changes the selection AFTER that frame's picture was drawn.
 *  - CharMenu_Render @0x2fd0c (drawBg/drawCancel, then isTouchState @0x2fd60 / checkTouchPoint
 *    @0x2fd7c) and KeywordMenu_Render @0x5a830 (drawCancel @0x5a890, isTouchState @0x5a894,
 *    checkTouchPoint @0x5a8b0) have the same post-draw touch phase.
 *
 * The test drives the production host (routeRoP2LogicalTap, rop2GameSlice, rop2MenuTouchFrame,
 * rop2MenuRenderTailTouch) with the production notebook model and key latch; the scheduled paint
 * is a recorder that logs the selection the picture is drawn from.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { APP_SRC, extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: GameMenu_Process is bx lr; Render draws, then isTouchState / checkTouchPoint', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x45988), 0xe12fff1e, 'GameMenu_Process: bx lr');
  // GameMenu_Render @0x49918: three draws, then bl isTouchState @0x49928, tail b checkTouchPoint @0x4993c
  for (const addr of [0x4991c, 0x49920, 0x49924, 0x49928]) {
    assert.equal(BIN.readUInt32LE(addr) >>> 24 & 0x0f, 0x0b, `bl at ${addr.toString(16)}`);
  }
  assert.equal(BIN.readUInt32LE(0x4993c) >>> 24, 0xea, 'tail b GameMenu_checkTouchPoint @0x4993c');
});

function makeHost() {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu({ keyLatch: latch, onClearTouchPoint: () => rop2TakeTouchPoint(latch) });
  const painted = []; // the notebook tab each scheduled picture is drawn from
  const unscheduled = []; // immediate repaints (renderRoP2MenuFrame calls)
  let stepped = 0;
  const session = {
    gameFrameCount: 0,
    snapshot: () => ({ wait: null, queue: [] }),
    stepMainFrame() { stepped += 1; session.gameFrameCount += 1; },
  };
  const sandbox = {
    canvas: { dataset, width: 240, height: 400 },
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    rop2GameStarted: true,
    rop2SoftkeyStarted: true,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2OptOverlay: false,
    rop2CollectionHub: { status: () => ({ mounted: false }), tick() {} },
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    },
    rop2Hud: { eventZonesOf: () => ({}) },
    hitTestRoP2IdleBottom: (x, y) => (x >= 200 && y >= 384 && y <= 400 ? { key: 'CLR', action: 'notebook' } : null),
    document: { getElementById: () => null },
    executeRoP2MenuIntent: async () => {},
    installRoP2DefaultFrameRate: () => {},
    renderRoP2MenuFrame: async () => { unscheduled.push(menu.snapshot().tab); },
    rop2MenuTouchBusy: false,
    rop2: { session, advanceRoomTick: () => false },
    rop2VmFn: (name) => session[name],
    getRoP2FrameSliceMs: () => 50,
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuAnimPending: false,
    rop2PublishWaitState: () => {},
    // The scheduled notebook paint draws from the model as it stands, like renderRoP2MenuFrame.
    rop2RepaintScheduled: async () => { painted.push(menu.snapshot().tab); },
    rop2EventTouchFrameHead: () => {},
    syncRoP2SurfaceTransitions: () => {},
    drainRoP2Audio: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SessionTickedThisSlice: false,
    ROP2_DRAW_BACK: {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => {},
  };
  const fns = ['routeRoP2LogicalTap', 'rop2MenuTouchFrame', 'rop2MenuRenderTailTouch', 'rop2GameSlice']
    .map((name) => extractFunction(APP_SRC, name));
  vm.runInNewContext(
    `${fns.join('\n\n')}
    this.routeRoP2LogicalTap = routeRoP2LogicalTap;
    this.rop2GameSlice = rop2GameSlice;`,
    sandbox,
  );
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    menu, latch, painted, unscheduled, dataset, session, sandbox, flush,
    stepped: () => stepped,
    tap: (x, y) => sandbox.routeRoP2LogicalTap(x, y),
    async slice() {
      sandbox.rop2GameSlice(50);
      await flush();
    },
  };
}

test('S10-05: the tap frame paints the OLD tab, the next frame the new one (root notebook over a choice)', async () => {
  const h = makeHost();
  h.menu.open(-1, { selectPopup: true }); // restricted root, default tab 1
  assert.equal(h.menu.snapshot().tab, 1);
  await h.tap(98, 200); // keyword icon, inside the tab-2 zone
  assert.deepEqual(h.latch.touch, { x: 98, y: 200 }, 'the press only parks the point');
  assert.equal(h.menu.snapshot().tab, 1, 'nothing changes at input time');

  await h.slice();
  assert.deepEqual(h.painted, [1], 'GameMenu_Render draws the old selection before its touch tail');
  assert.equal(h.menu.snapshot().tab, 2, 'the tail GameMenu_checkTouchPoint then applied the tap');
  assert.equal(h.latch.touch, null, 'the tap was consumed exactly once');
  assert.deepEqual(h.unscheduled, [], 'no immediate post-touch repaint exposes the new model early');

  await h.slice();
  assert.deepEqual(h.painted, [1, 2], 'the following owner frame paints the new selection');
});

test('S10-05: a tap on the cancel zone closes at the tail; the room repaint is the only extra paint', async () => {
  const h = makeHost();
  h.menu.open(-1);
  await h.tap(200, 372);
  await h.slice();
  assert.deepEqual(h.painted, [0], 'the closing frame still drew the notebook');
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.unscheduled.length, 1, 'a closed menu hands the canvas back to the room once');
});

test('S10-05: the notebook frame still counts MainFrame and a point parked under the previous owner dies on it', async () => {
  const h = makeHost();
  h.menu.open(-1);
  await h.tap(5, 5); // a miss: the tail still clears the stored point
  await h.slice();
  assert.equal(h.latch.touch, null);
  assert.equal(h.stepped(), 1, 'MainFrame_Process runs for the notebook frame');
});
