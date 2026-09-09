/** [P3-S21-18] The timed-choice strip is drawn with THIS frame's wall clock.
 *
 *  Native EventMgr_drawSTimer @0x48d64 reads the current signed-64 wall-ms at
 *  @0x48ec0-@0x48ee8 BEFORE it divides the remaining time into seconds
 *  (@0x48e00-@0x48e84) and fills trunc(seconds*87/totalSec) pixels
 *  (@0x48ff8-@0x49030). EventMgr_drawSelect @0x493c8-@0x493d0 resumes a
 *  paused timer (STimerOn @0x4288c) without advancing it, draws during the
 *  current Render (@0x493f4), and only then runs the phase progression
 *  (@0x493f8-@0x4941c). The VM's post-draw close phase must stay untouched.
 *
 *  The host therefore hands the adapter the draw timestamp
 *  (`paint(sliceWallMs, sliceNow)`) instead of painting the previous elapsed
 *  value; the slice ms survives only as the anchor-less fallback.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true });
let fnSlice = null;
const selectMethodSnippets = [];
function walkAst(node) {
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
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) v.forEach(walkAst);
    else if (v && typeof v === 'object') walkAst(v);
  }
}
walkAst(ast);

function makeAdapter(overrides = {}) {
  const sel = {
    options: [{ labelText: 'A' }, { labelText: 'B' }, { labelText: 'C' }],
    selected: 1, closePhase: 0, id: 4, opcode: 89,
    timerTotalSec: 10, timerLimitMs: 10000, timerElapsedMs: 0, timerPaused: false,
    timerShow: 1, timerLoaded: true, displaySeconds: 10,
    ...overrides,
  };
  const fills = [];
  const dataset = {};
  const ctx2d = {
    fillRect: (...a) => fills.push(a), strokeRect: () => {}, drawImage: () => {},
    save: () => {}, restore: () => {}, beginPath: () => {}, rect: () => {}, clip: () => {},
    translate: () => {}, scale: () => {}, fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const adapter = createRoP3SelectAdapter({
    session: { selectState: () => sel },
    canvas: { dataset },
    ctx: ctx2d,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 45,
    selectFrameNo: () => 0,
    paintAssets: () => ({ clockBank: null, clockSprites: null, font: null }),
    publish: (key, value) => { dataset[key] = String(value); },
  });
  adapter.mount();
  return { adapter, fills, dataset, sel };
}

const barFills = (plan) => plan.plan.calls.filter((c) => c[0] === 'fill' && c[4] === 5).map((c) => c[3]);

test('10 s timed select: the pending 50 ms frame draws 09 / 78 px, not 10 / 87 px', () => {
  const { adapter } = makeAdapter();
  assert.deepEqual(barFills(adapter.drawPlan(0)), [87, 87], 'elapsed 0: bar back + full 10 s foreground');
  const pending = adapter.drawPlan(50);
  assert.deepEqual(barFills(pending), [87, 78],
    'elapsed 50 ms -> remaining 9950 ms -> floor 9 s -> trunc(9*87/10) = 78 px');
});

test('a paused timer keeps its stored elapsed (drawSelect @0x493c4 resumes without advancing)', () => {
  const { adapter, sel } = makeAdapter({ timerPaused: true });
  sel.timerElapsedMs = 5000;
  sel.displaySeconds = 5;
  const plan = adapter.drawPlan(50);
  assert.deepEqual(barFills(plan), [87, 43],
    'the pause frame draws the stored 5 s (43 px), never the pending 50 ms');
});

test('paint(50) executes the current-clock strip on the canvas', () => {
  const { adapter, fills } = makeAdapter();
  adapter.paint(50);
  const widths = fills.filter((f) => f[3] === 5).map((f) => f[2]);
  assert.deepEqual(widths, [87, 78], `bar back 87 + current-clock foreground 78 (${widths.join(',')})`);
});

test('wiring: production select frame paints before the tick with the shared draw timestamp', async () => {
  // Behavioral wiring check (no source regex): the production host slice
  // (rop3GameSlice extracted from src/app.js) with the production select
  // adapter, seam and VM tick. Native EventMgr_drawSTimer @0x48ec0-0x48f18
  // samples MC_knlCurrentTime once per draw (bank + now - start); the paint
  // preview and the tick banking share that draw timestamp, and the paint
  // runs before the post-draw phase progression tick (@0x493f8-0x4941c).
  assert.ok(fnSlice, 'rop3GameSlice found in app.js');
  const hex = '5a0a012c2d2e01'; // op90 10 s timed select
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const session = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  session.enterMap(0);
  assert.equal(session.wait, 'select');
  const seamCtx = vm.createContext({
    rop3: { session }, canvas: { dataset: {} }, rop3StimerImage: () => null,
    rop3Shell: { menu: null, leaf: null }, rop3OpenGameMenu: () => 'menu',
  });
  vm.runInContext(`globalThis.sessionSeam = { ${selectMethodSnippets.join(',\n')} };`, seamCtx);
  const wall = { now: 990 };
  const adapter = createRoP3SelectAdapter({
    publish: () => {}, session: seamCtx.sessionSeam, now: () => wall.now,
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();
  // Observe-only wrappers around the REAL adapter paint and VM tick.
  const order = [];
  const realTick = session.tick.bind(session);
  session.tick = (ms, now) => { order.push(['tick', ms, now]); return realTick(ms, now); };
  const noop = () => {};
  const sandbox = {
    rop3: { session, stepMainFrame: noop, prepareDialogueFaces: async () => {}, paintBattleFrame: noop },
    canvas: { dataset: {} }, rop3SliceBusy: false, rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: (ms, now) => { order.push(['paint', ms, now]); return adapter.paint(ms, now); } },
      audio: { poll: noop }, saves: {},
    },
    rop3SelectFrameNo: 0, rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0, rop3Fx: {}, rop3PumpWallLastMs: 1000, rop3PumpLastTs: 1000,
    rop3WallNow: () => wall.now, rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: noop, publishRoP3VmState: noop, rop3PaintWaitOverlays: noop,
    rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: noop,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\nglobalThis.slice = rop3GameSlice;`, ctx);
  wall.now = 990;
  adapter.handleKey('down');
  // Slow first draw at 1060 after a 50 ms pump slice.
  wall.now = 1060;
  await ctx.slice();
  assert.equal(sandbox.canvas.dataset.rop3HostError, undefined);
  assert.deepEqual(order.map((o) => o[0]), ['paint', 'tick'],
    'EventMgr_drawSTimer runs before the post-draw phase progression tick');
  assert.equal(order[0][1], 50, 'paint still receives the pump slice ms');
  assert.equal(order[0][2], 1060, 'paint receives the draw timestamp');
  assert.equal(order[1][2], 1060, 'tick banks the same draw timestamp');
  assert.equal(session.select.timerElapsedMs, 70, '1060 - 990: the full key-to-draw tail');
  const st = seamCtx.sessionSeam.selectState();
  assert.equal(st.timerPaused, false);
  assert.equal(st.timerPendingStartMs, null, 'the key start was consumed by the draw');
  assert.equal(st.timerLastSampleMs, 1060, 'the seam carries the STimer draw sample');
});
