/** S10-02: Opening the reference menu discards the running choice clock tail.
 *
 * Native ELF libroomofprey3.arm32:
 *  - EventMgr_KeyPressed @0x4964c: CLR over a live choice (0x49818-0x4981c) calls
 *    EventMgr_STimerPause(1) before GameMenu_OnMsgOpen @0x59108.
 *  - EventMgr_STimerPause @0x4288c: 0x428d8-0x42900 banks previous elapsed + MC_knlCurrentTime - start
 *    into +0x448 before pausing:
 *    [0x428f0] subs r2, r6, r2  (accum - start)
 *    [0x428f8] adds r2, r2, r0  (+ now => accum + (now - start))
 *    [0x42900] strd r2, r3, [r4, r5] (store into +0x448)
 *  - If already paused (0x428b4 cmp r3, r0 -> beq 0x428d4), returns without banking again.
 *  - Untimed choice (0x428a4 cmp ip, #0 -> ble 0x42908) banks nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true });

let fnSlice = null;
let fnOpenMenu = null;
const selectMethodSnippets = [];

function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
    for (const p of node.init.properties) {
      if (p.key?.name && p.key.name.startsWith('select')) {
        selectMethodSnippets.push(appSrc.slice(...p.range));
      }
    }
  }
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3GameSlice') {
    fnSlice = appSrc.slice(...node.range);
  }
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3OpenGameMenu') {
    fnOpenMenu = appSrc.slice(...node.range);
  }
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') walk(v);
  }
}
walk(ast);

test('guest words: CLR calls STimerPause(1) and banks (now - start) into accum', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x49818, 0xe3a00001, 'mov r0, #1 (pause flag = 1)'],
    [0x4981c, 0xebffe41a, 'bl #0x4288c <EventMgr_STimerPause>'],
    [0x428a4, 0xe35c0000, 'cmp ip, #0 (limit > 0 test)'],
    [0x428b4, 0xe1530000, 'cmp r3, r0 (same-flag test)'],
    [0x428e4, 0xeb0143fe, 'bl MC_knlCurrentTime'],
    [0x428f0, 0xe0562002, 'subs r2, r6, r2 (accum - start)'],
    [0x428f8, 0xe0922000, 'adds r2, r2, r0 (+ now)'],
    [0x42900, 0xe18420f5, 'strd r2, r3, [r4, r5] (store into +0x448)'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

function openTimedSelect(secs = 10) {
  const hex = `5a${secs.toString(16).padStart(2, '0')}012c2d2e01`;
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S10-02: pauseSelectTimer banks the running clock tail into timerElapsedMs', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.select.timerPaused = false;
  session.select.timerElapsedMs = 2000;
  session.select.timerLastSampleMs = 1000;

  // Key event arrives 30 ms after the last frame sample
  const keyAt = 1030;
  assert.equal(session.pauseSelectTimer(keyAt), true);
  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 2030, 'accum includes the 30 ms tail before the menu');
  assert.equal(session.select.displaySeconds, 7, 'floor((10000 - 2030) / 1000) = 7');

  // Second pause while paused does not charge again (same-flag no-op @0x428b4)
  assert.equal(session.pauseSelectTimer(1060), false);
  assert.equal(session.select.timerElapsedMs, 2030, 'second pause is a no-op');

  // Next frame draw after menu close unpauses without charging menu dwell
  session.advanceGameTime(50, 60000);
  assert.equal(session.select.timerPaused, false);
  assert.equal(session.select.timerElapsedMs, 2030, 'menu dwell excluded');
});

test('S10-02: pauseSelectTimer banks outstanding first-key start interval', () => {
  const session = openTimedSelect(10);
  // DOWN key at 1000
  session.startSelectTimerAt(1000);
  assert.equal(session.select.timerPendingStartMs, 1000);
  assert.equal(session.select.timerPaused, false);

  // CLR pressed at 1025 before any frame tick
  assert.equal(session.pauseSelectTimer(1025), true);
  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 25, 'banks 25 ms from pending start');
  assert.equal(session.select.timerPendingStartMs, null);
});

test('S10-02: rop3OpenGameMenu banks running clock tail into session timerElapsedMs', async () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.select.timerPaused = false;
  session.select.timerElapsedMs = 2000;

  let wallNow = 1000;
  const sandbox = {
    rop3: {
      session,
      stepMainFrame: () => {},
      prepareDialogueFaces: async () => {},
      paintBattleFrame: () => {},
    },
    canvas: { dataset: {} },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: () => {} },
      audio: { poll: () => {} },
      saves: {},
    },
    rop3SelectFrameNo: 0,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3Fx: {},
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3WallNow: () => wallNow,
    rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: () => {},
    publishRoP3VmState: () => {},
    rop3PaintWaitOverlays: () => {},
    rop3PublishWorld3Dispatch: () => {},
    drainRoP3Audio: () => {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: () => {},
    // Menu opener mocks
    tabStripHitMap: () => [1, 2, 3, 4, 5],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    rop3GameMenu: { cur: 0, count: 5 },
    createGmUiMachine: () => ({}),
    createPaperMachine: () => ({}),
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0, 0, 0],
    rop3SelectPopupLive: () => true,
  };

  // Run a slice at wall time 1000 to establish last sample
  assert.ok(fnSlice, 'rop3GameSlice found in app.js');
  assert.ok(fnOpenMenu, 'rop3OpenGameMenu found in app.js');

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\n${fnOpenMenu}\nglobalThis.slice = rop3GameSlice; globalThis.openMenu = rop3OpenGameMenu;`, ctx);
  await ctx.slice();
  assert.equal(session.select.timerElapsedMs, 2050, 'slice at 1000 charged 50 ms');

  // CLR key arrives 30 ms later at 1030
  wallNow = 1030;
  ctx.openMenu();

  assert.equal(session.select.timerPaused, true, 'menu paused choice timer');
  assert.equal(session.select.timerElapsedMs, 2080, 'rop3OpenGameMenu banked the 30 ms tail (2050 + 30)');
});

test('S10-02: rop3OpenGameMenu with intervening browser rAF banks timer sample, not latest pump', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.select.timerPaused = false;
  session.select.timerElapsedMs = 2000;
  session.select.timerLastSampleMs = 1000;

  let wallNow = 1030;
  const sandbox = {
    rop3: { session },
    canvas: { dataset: {} },
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { select: { paint: () => {} }, audio: { poll: () => {} }, saves: {} },
    rop3GameStarted: true,
    rop3PumpWallLastMs: 1016, // intervening browser callback at 1016
    rop3PumpLastTs: 1000,
    rop3WallNow: () => wallNow,
    tabStripHitMap: () => [0, 1, 2, 3, 4],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    rop3GameMenu: { cur: 0, count: 5 },
    createGmUiMachine: () => ({}),
    createPaperMachine: () => ({}),
    rop3OptionCells: () => Array(10).fill(0),
    rop3SelectPopupLive: () => true,
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnOpenMenu}\nglobalThis.openMenu = rop3OpenGameMenu;`, ctx);
  ctx.openMenu();

  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 2030, 'banks 30 ms from last timer sample (1000->1030), not 14 ms from rAF');
  assert.equal(sandbox.rop3PumpWallLastMs, 1016, 'shared pump anchor is not overwritten by select pause');
});

test('S10-02: rop3OpenGameMenu before first draw banks pending first-key start, not last pump', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.startSelectTimerAt(1040); // first key at 1040

  let wallNow = 1045; // pause at 1045
  const sandbox = {
    rop3: { session },
    canvas: { dataset: {} },
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { select: { paint: () => {} }, audio: { poll: () => {} }, saves: {} },
    rop3GameStarted: true,
    rop3PumpWallLastMs: 1000, // previous browser pump at 1000
    rop3PumpLastTs: 1000,
    rop3WallNow: () => wallNow,
    tabStripHitMap: () => [0, 1, 2, 3, 4],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    rop3GameMenu: { cur: 0, count: 5 },
    createGmUiMachine: () => ({}),
    createPaperMachine: () => ({}),
    rop3OptionCells: () => Array(10).fill(0),
    rop3SelectPopupLive: () => true,
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnOpenMenu}\nglobalThis.openMenu = rop3OpenGameMenu;`, ctx);
  ctx.openMenu();

  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 5, 'banks 5 ms from first key (1040->1045), not 45 ms from last pump');
  assert.equal(sandbox.rop3PumpWallLastMs, 1000, 'shared pump anchor is not overwritten by select pause');
});
