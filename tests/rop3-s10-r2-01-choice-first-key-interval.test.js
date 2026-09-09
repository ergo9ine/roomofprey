/** S10-01: First keyboard selection loses its key-to-frame countdown interval.
 *
 * Native ELF libroomofprey3.arm32:
 *  - EventMgr_KeyPressed @0x4964c: UP/DOWN on "none" cursor (0x49848-0x49860) writes cursor 0
 *    (@0x4984c) and calls EventMgr_STimerPause(0) immediately when the clock was paused
 *    (@0x49850-0x49860).
 *  - EventMgr_STimerPause @0x4288c: 0x428c8-0x428d0 stores MC_knlCurrentTime in eventManager+0x440
 *    as the start timestamp.
 *  - EventMgr_drawSTimer @0x48ec0-0x48f18: recomputes elapsed from banked + now - start;
 *    key at 1793650000990 and draw at 1793650001000 count 10 ms and display 9 seconds.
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

test('guest words: KeyPressed starts STimer at key event and stores MC_knlCurrentTime', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x49848, 0xe5d23450, 'ldrb r3, [r2, #0x450] (check if timer was paused)'],
    [0x4984c, 0xe1c870b0, 'strh r7, [r8] (cursor row = 0)'],
    [0x49850, 0xe3530000, 'cmp r3, #0'],
    [0x49858, 0xe1a00007, 'mov r0, r7 (r0 = 0 -> pause flag = 0)'],
    [0x49860, 0xeaffe409, 'b #0x4288c <EventMgr_STimerPause>'],
    [0x428c8, 0xeb014405, 'bl MC_knlCurrentTime'],
    [0x428cc, 0xe3a03d11, 'mov r3, #0x440'],
    [0x428d0, 0xe18400f3, 'strd r0, r1, [r4, r3] (store 64-bit start time)'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

function openTimedSelect(secs = 10) {
  // op90 [secs, style=1, prompt=44, row1=45, row2=46, group=1]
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
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, secs);
  return s;
}

function extractProductionRop3Session(session) {
  const sandbox = {
    rop3: { session },
    canvas: { dataset: {} },
    rop3StimerImage: () => null,
    rop3Shell: { menu: null, leaf: null },
    rop3OpenGameMenu: () => 'menu',
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`globalThis.sessionSeam = { ${selectMethodSnippets.join(',\n')} };`, ctx);
  return ctx.sessionSeam;
}

test('S10-01: selectState exposes timerPendingStartMs and painter charges only key-to-draw interval', () => {
  const session = openTimedSelect(10);
  const sessionSeam = extractProductionRop3Session(session);
  let wallTime = 1793650000990;

  let publishedPlan = null;
  const adapter = createRoP3SelectAdapter({
    publish: (key, val) => {
      if (key === 'rop3SelectPaint' && val) {
        try { publishedPlan = JSON.parse(val); } catch { /* ignore */ }
      }
    },
    session: sessionSeam,
    now: () => wallTime,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();

  // First DOWN key from none selects row 0 and sets timerPendingStartMs
  assert.equal(adapter.handleKey('down'), 'shift:first');
  const st = sessionSeam.selectState();
  assert.equal(st.timerPendingStartMs, 1793650000990, 'selectState must expose timerPendingStartMs');

  // Draw 10 ms later at 1793650001000
  wallTime = 1793650001000;
  adapter.paint(50);
  assert.ok(publishedPlan, 'paint published a plan');

  // VM tick at the draw timestamp charges 10 ms (1793650001000 - 1793650000990)
  session.tick(50, wallTime);
  assert.equal(session.select.timerElapsedMs, 10, 'key-to-frame countdown interval counted 10 ms');
  assert.equal(session.select.displaySeconds, 9, 'floor((10000 - 10) / 1000) displays 9 s');
});

test('S10-01: rop3GameSlice passes wall timestamp to tick, preserving key-to-draw interval', async () => {
  const session = openTimedSelect(10);
  const sessionSeam = extractProductionRop3Session(session);
  let wallTime = 1793650000990;

  const adapter = createRoP3SelectAdapter({
    publish: () => {},
    session: sessionSeam,
    now: () => wallTime,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();

  // DOWN key at epoch timestamp
  adapter.handleKey('down');
  assert.equal(session.select.timerPendingStartMs, 1793650000990);

  // Next frame draw/tick at epoch 1793650001000 (10 ms later).
  // rop3PumpLastTs is rAF timestamp (e.g. 1010).
  wallTime = 1793650001000;
  const noop = () => {};
  const sandbox = {
    rop3: {
      session,
      stepMainFrame: noop,
      prepareDialogueFaces: async () => {},
      paintBattleFrame: noop,
    },
    canvas: { dataset: {} },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: noop },
      audio: { poll: noop },
      saves: {},
    },
    rop3SelectFrameNo: 0,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3Fx: {},
    rop3PumpLastTs: 1010, // rAF timestamp from browser
    rop3WallNow: () => wallTime,
    rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: noop,
    publishRoP3VmState: noop,
    rop3PaintWaitOverlays: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: noop,
  };

  assert.ok(fnSlice, 'rop3GameSlice found in app.js');
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\nglobalThis.slice = rop3GameSlice;`, ctx);
  await ctx.slice();

  assert.equal(sandbox.canvas.dataset.rop3HostError, undefined, `host error: ${sandbox.canvas.dataset.rop3HostError}`);
  assert.equal(session.select.timerElapsedMs, 10, 'rop3GameSlice counted 10 ms key-to-draw interval');
  assert.equal(session.select.displaySeconds, 9, 'displays 9 seconds');
});

test('S10-01: multi-frame select draw does not corrupt shared pump anchor and preserves full playtime/select interval', async () => {
  const session = openTimedSelect(10);
  const sessionSeam = extractProductionRop3Session(session);
  session.select.selected = 0;
  session.startSelectTimerAt(990);

  let wallTime = 1010;
  const noop = () => {};
  const adapter = createRoP3SelectAdapter({
    publish: () => {},
    session: sessionSeam,
    now: () => wallTime,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();

  const sandbox = {
    rop3: {
      session,
      stepMainFrame: noop,
      prepareDialogueFaces: async () => {},
      paintBattleFrame: noop,
    },
    canvas: { dataset: {} },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: (ms, now) => adapter.paint(ms, now) },
      audio: { poll: noop },
      saves: {},
    },
    rop3SelectFrameNo: 0,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3Fx: {},
    rop3PumpWallLastMs: 1000,
    rop3PumpLastTs: 1000,
    rop3WallNow: () => wallTime,
    rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: noop,
    publishRoP3VmState: noop,
    rop3PaintWaitOverlays: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: noop,
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\nglobalThis.slice = rop3GameSlice;`, ctx);

  // First draw at 1010 (sliceWallMs = 50 from pending 50)
  await ctx.slice();
  assert.equal(session.select.timerElapsedMs, 20, 'first draw counts key-to-draw: 1010 - 990 = 20 ms');
  assert.equal(sandbox.rop3PumpWallLastMs, 1000, 'draw does not overwrite shared pump anchor');
  assert.equal(sandbox.rop3PlayWallPendingMs, 0);

  // Next pump callback at 1050 (50 ms since last pump at 1000)
  const secondPump = 1050;
  const wallDt = secondPump - sandbox.rop3PumpWallLastMs;
  sandbox.rop3RoomWallPendingMs = wallDt;
  sandbox.rop3PlayWallPendingMs += wallDt;
  sandbox.rop3PumpWallLastMs = secondPump;

  // Second draw at 1060
  wallTime = 1060;
  await ctx.slice();

  assert.equal(sandbox.rop3PlayWallPendingMs, 50, 'playtime receives full 50 ms wall interval');
  assert.equal(session.select.timerElapsedMs, 70, 'second draw accumulates full 70 ms (matching native EventMgr_drawSTimer 0x48ec0)');
});

// ---- S10-01 round 3: the STimer accrues draw-time intervals from its own
// anchor (EventMgr_drawSTimer @0x48ec0-0x48f18: elapsed = bank + now - start),
// never the pump-to-pump slice interval. Every vector below drives the
// production host slice (rop3GameSlice extracted from src/app.js) and the
// production select adapter/VM verbs with skewed pump/draw instants.

function makeR3Harness(session, sessionSeam, wall) {
  const noop = () => {};
  const adapter = createRoP3SelectAdapter({
    publish: () => {},
    session: sessionSeam,
    now: () => wall.now,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();
  const sandbox = {
    rop3: {
      session,
      stepMainFrame: noop,
      prepareDialogueFaces: async () => {},
      paintBattleFrame: noop,
      captureGameMenuSnapshot: async () => ({}),
    },
    canvas: { dataset: {} },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: (ms, now) => adapter.paint(ms, now) },
      audio: { poll: noop },
      saves: {},
    },
    rop3SelectFrameNo: 0,
    rop3RoomWallPendingMs: undefined,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3Fx: {},
    rop3PumpWallLastMs: null,
    rop3PumpLastTs: 0,
    rop3WallNow: () => wall.now,
    rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: noop,
    publishRoP3VmState: noop,
    rop3PaintWaitOverlays: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: noop,
    tabStripHitMap: () => [0, 1, 2, 3, 4],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    rop3GameMenu: { cur: 0, count: 5 },
    createGmUiMachine: () => ({ changeGmUiState: noop }),
    createPaperMachine: () => ({ changePaperState: noop }),
    rop3OptionCells: () => Array(10).fill(0),
    rop3SelectPopupLive: () => true,
  };
  assert.ok(fnSlice, 'rop3GameSlice found in app.js');
  assert.ok(fnOpenMenu, 'rop3OpenGameMenu found in app.js');
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\n${fnOpenMenu}\nglobalThis.slice = rop3GameSlice; globalThis.openMenu = rop3OpenGameMenu;`, ctx);
  return { adapter, sandbox, ctx };
}

async function driveR3Pumps(h, wall, key, pumps, draws) {
  wall.now = key;
  h.adapter.handleKey('down');
  let lastPump = pumps[0] - 50;
  for (let i = 0; i < pumps.length; i++) {
    const wallDt = pumps[i] - lastPump;
    h.sandbox.rop3RoomWallPendingMs = wallDt;
    h.sandbox.rop3PlayWallPendingMs += wallDt;
    h.sandbox.rop3PumpWallLastMs = pumps[i];
    lastPump = pumps[i];
    wall.now = draws[i];
    await h.ctx.slice();
    assert.equal(h.sandbox.canvas.dataset.rop3HostError, undefined, `host error: ${h.sandbox.canvas.dataset.rop3HostError}`);
  }
}

test('S10-01-R3: growing render tail accrues draw-to-draw intervals (native 20/111 ms)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000, 1050], [1010, 1101]);
  // Native EventMgr_drawSTimer @0x48ec0-0x48f18: 1010 - 990 = 20, then
  // 1101 - 990 = 111. The pump slice (50 ms) is not the STimer interval.
  assert.equal(session.select.timerElapsedMs, 111, 'draws 1010/1101 accrue 20 then 111 ms, not 20/70');
  assert.equal(session.select.displaySeconds, 9, 'floor((10000 - 111) / 1000) = 9');
  assert.equal(session.select.closePhase, 0);
  assert.equal(h.sandbox.rop3PumpWallLastMs, 1050, 'shared pump anchor keeps pump time');
});

test('S10-01-R3: pausing after a slow draw banks the same draw-time value (native 120 ms)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000, 1050], [1010, 1101]);
  wall.now = 1110;
  assert.equal(h.ctx.openMenu(), 'open');
  // Native EventMgr_STimerPause(1) @0x428d8-0x42900: 111 + (1110 - 1101) = 120.
  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 120, 'pause banks the draw-anchored tail, not 79 ms');
});

test('S10-01-R3: first draw beyond the pump interval charges the full key-to-draw tail (70 ms)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000], [1060]);
  // Native: 1060 - 990 = 70. The 50 ms pump slice must not clamp the tail.
  assert.equal(session.select.timerElapsedMs, 70, 'key-to-draw 70 ms, not the 50 ms pump slice');
  assert.equal(session.select.displaySeconds, 9);
});

test('S10-01-R3: shrinking render tail does not overcharge (1000 ms, 9 s)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000, 1990], [1010, 1990]);
  // Native: 1990 - 990 = 1000. A 990 ms pump slice must not add 1010 ms.
  assert.equal(session.select.timerElapsedMs, 1000, 'draws accrue 1000 ms, not 1010');
  assert.equal(session.select.displaySeconds, 9, 'floor((10000 - 1000) / 1000) = 9, not 8');
  assert.equal(session.select.closePhase, 0);
});

test('S10-01-R3: near-expiry draw stays open at 1 s (9000 ms, phase 0)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000, 9990], [1010, 9990]);
  // Native: 9990 - 990 = 9000, floor 1 s, still waiting (drawSTimer @0x48e88
  // confirms only at displayed 0). The pump-charged 9010 ms would confirm early.
  assert.equal(session.select.timerElapsedMs, 9000, 'draws accrue 9000 ms, not 9010');
  assert.equal(session.select.displaySeconds, 1);
  assert.equal(session.select.closePhase, 0, 'no premature timeout');
  assert.equal(session.select.confirmed, false);
});

test('S10-01-R3: regular 50 ms frames with one delayed first draw match native display and expiry', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 1000 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  const pumps = Array.from({ length: 181 }, (_, i) => 1000 + 50 * i);
  const draws = pumps.map((t, i) => t + (i === 0 ? 10 : 0));
  wall.now = 1000;
  h.adapter.handleKey('down');
  let lastPump = pumps[0] - 50;
  for (let i = 0; i < pumps.length; i++) {
    const wallDt = pumps[i] - lastPump;
    h.sandbox.rop3RoomWallPendingMs = wallDt;
    h.sandbox.rop3PlayWallPendingMs += wallDt;
    h.sandbox.rop3PumpWallLastMs = pumps[i];
    lastPump = pumps[i];
    wall.now = draws[i];
    await h.ctx.slice();
    if (draws[i] === 2000) {
      // Native: 2000 - 1000 = 1000, floor 9 s. Pump charging gives 1010/8 s.
      assert.equal(session.select.timerElapsedMs, 1000);
      assert.equal(session.select.displaySeconds, 9);
    }
  }
  // Native at 10000: 9000 ms, floor 1 s, still waiting. Pump charging gives
  // 9010 ms, 0 s and closePhase 1 (premature confirm).
  assert.equal(session.select.timerElapsedMs, 9000);
  assert.equal(session.select.displaySeconds, 1);
  assert.equal(session.select.closePhase, 0, 'native still waits at 10000 ms');
});

test('S10-01-R3: painter previews the draw-time interval and ignores the pump slice', () => {
  const session = openTimedSelect(10);
  const sessionSeam = extractProductionRop3Session(session);
  const wall = { now: 990 };
  const adapter = createRoP3SelectAdapter({
    publish: () => {},
    session: sessionSeam,
    now: () => wall.now,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();
  adapter.handleKey('down');
  session.tick(50, 1010);
  assert.equal(session.select.timerElapsedMs, 20);
  // A slow second draw at 9990 after a 50 ms pump slice: the preview must show
  // the draw-time value (20 + 8980 = 9000, 1 s), not the pump-charged 70 ms.
  // Native EventMgr_drawSTimer @0x48ec0-0x48f18 samples the draw instant.
  const preview = adapter.drawPlan(50, 9990);
  assert.equal(preview.plan.stimer.seconds, 1, 'preview shows 1 s from the draw instant');
  assert.equal(preview.plan.stimer.timeout, false, 'preview does not time out');
  assert.equal(session.select.timerElapsedMs, 20, 'preview banks nothing');
  assert.equal(session.select.displaySeconds, 9, 'stored display untouched by the preview');
  session.tick(50, 9990);
  assert.equal(session.select.timerElapsedMs, 9000, 'tick banks the same draw interval the painter previewed');
  assert.equal(session.select.displaySeconds, 1);
});

test('S10-01-R3: advanceGameTime accrues the draw interval, ignoring the pump delta', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.startSelectTimerAt(990);
  session.tick(50, 1010);
  assert.equal(session.select.timerElapsedMs, 20, 'key-to-draw 1010 - 990');
  // The pump reports 50 ms but the draw is 91 ms after the last sample:
  // native EventMgr_drawSTimer @0x48ec0-0x48f18 charges 91 ms.
  session.tick(50, 1101);
  assert.equal(session.select.timerElapsedMs, 111, 'draw-to-draw 1101 - 1010, not the 50 ms pump delta');
  assert.equal(session.select.timerLastSampleMs, 1101, 'the STimer sample travels with the draw');
});

test('S10-01-R3: advanceSelectTimer leaves the draw anchor alone so the returning draw charges the hidden gap once', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.startSelectTimerAt(990);
  session.tick(50, 1010);
  assert.equal(session.select.timerElapsedMs, 20);
  // MainFrame_GameShowNotifySM @0x6e534 is audio-only (SM_PlayBg @0x8a564):
  // the show callback never banks the hidden wall interval. The STimer keeps
  // its start (+0x440) and bank (+0x448), so the next drawSTimer
  // @0x48ec0-0x48f18 charges the whole 1010 -> 6050 interval.
  session.advanceSelectTimer(5000);
  assert.equal(session.select.timerElapsedMs, 20, 'show does not bank a hidden gap');
  assert.equal(session.select.timerLastSampleMs, 1010, 'the STimer draw sample is preserved');
  assert.equal(session.select.closePhase, 0, 'show does not confirm');
  // Next draw at 6050: native bank + now - start = 6050 - 990 = 5060, charged
  // once from the preserved sample.
  session.tick(50, 6050);
  assert.equal(session.select.timerElapsedMs, 5060);
});
