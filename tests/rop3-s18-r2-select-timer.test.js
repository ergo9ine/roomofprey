/** S18 round 2: the first-key choice countdown uses one wall-clock domain.
 *
 * Native: EventMgr_KeyPressed @0x49848-@0x49860 stores row 0 and calls
 * EventMgr_STimerPause(0) @0x4288c at the INPUT instant; that path samples
 * MC_knlCurrentTime and stores the 64-bit anchor at @0x428c8-@0x428d0.
 * EventMgr_drawSTimer @0x48ec0 (and the second sample @0x48eec) reads the same
 * integer wall clock, so the first draw after the key charges the key-to-draw
 * interval, not zero and not the whole unrelated rAF origin.
 *
 * The tests drive the real VM tick and the real select preview adapter.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const EPOCH = 1_800_000_000_000; // an ordinary epoch wall date

function selectSession() {
  // op90 [secs=10][style=1][prompt=1][row1=2][row2=3][group=0]
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 7, hex: '5a0a0101020300' }] },
    strings: { count: 1, entries: [{ id: 1, text: '어떻게 할까?' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

function adapterFor(s) {
  const fills = [];
  const ctx2d = {
    fillRect: (...a) => fills.push(a), strokeRect: () => {}, drawImage: () => {},
    save: () => {}, restore: () => {}, beginPath: () => {}, rect: () => {}, clip: () => {},
    translate: () => {}, scale: () => {}, fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const adapter = createRoP3SelectAdapter({
    session: { selectState: () => s.select },
    canvas: { dataset: {} },
    ctx: ctx2d,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 45,
    selectFrameNo: () => 0,
    paintAssets: () => ({ clockBank: null, clockSprites: null, font: null }),
    publish: () => {},
  });
  adapter.mount();
  return { adapter, fills };
}

const barFills = (plan) => plan.plan.calls.filter((c) => c[0] === 'fill' && c[4] === 5).map((c) => c[3]);

test('S18-03: the first key anchors at the event wall sample and the next draw charges key-to-draw', () => {
  const s = selectSession();
  assert.equal(s.wait, 'select');
  // The "none" cursor: the first UP/DOWN stores row 0 and starts STimer at
  // the event instant (EventMgr_KeyPressed @0x4984c-@0x49860).
  assert.equal(s.startSelectTimerAt(EPOCH + 25), true);
  assert.equal(s.select.timerPendingStartMs, EPOCH + 25);
  // The next draw samples the wall clock 50 ms after the previous draw.
  s.tick(50, EPOCH + 50);
  assert.equal(s.select.timerElapsedMs, 25,
    'EventMgr_STimerPause(0) @0x428c8..drawSTimer @0x48ec0 charges the 25 ms key-to-draw interval');
  assert.equal(s.select.displaySeconds, 9, '10 s limit with 9975 ms left floors to 9 s');
});

test('S18-03: the draw preview and the VM draw share the same key-to-draw advance', () => {
  const s = selectSession();
  const { adapter } = adapterFor(s);
  assert.equal(s.startSelectTimerAt(EPOCH + 25), true);
  const advance = s.selectDrawAdvanceMs(50, EPOCH + 50);
  assert.equal(advance, 25);
  // drawSTimer @0x48ec0 samples the wall clock BEFORE the strip is drawn.
  assert.deepEqual(barFills(adapter.drawPlan(advance)), [87, 78],
    'preview: elapsed 25 ms -> 9 s -> trunc(9*87/10) = 78 px');
  s.tick(50, EPOCH + 50);
  assert.deepEqual(barFills(adapter.drawPlan(0)), [87, 78],
    'the banked VM state paints the same 9 s strip');
  assert.equal(s.select.timerElapsedMs, 25, 'the preview never charges the whole 50 ms slice');
});

// drawSTimer @0x48ec0-0x48f18 computes bank + (currentTime - start) in signed
// 64-bit arithmetic (adds/adc, subs/sbc) and nothing caps it by the pump
// interval: the draw charges the whole key-to-draw wall interval, including the
// work done after the pump sampled its own delta.
test('S18-03: the first draw charges the full key-to-draw wall interval, not the pump delta', () => {
  const s = selectSession();
  assert.equal(s.startSelectTimerAt(EPOCH + 1025), true); // STimerPause(0) @0x428c8 key sample
  // The pump sampled 1050 (delta 50); the draw sample after the paint work is 1100.
  assert.equal(s.selectDrawAdvanceMs(50, EPOCH + 1100), 75, 'preview: 1100-1025, not min(50, 75)');
  s.tick(50, EPOCH + 1100);
  assert.equal(s.select.timerElapsedMs, 75, 'bank: the real tick charges the same 75 ms');
});

test('S18-03: later draws charge the draw-to-draw wall interval (anchor = previous draw sample)', () => {
  const s = selectSession();
  assert.equal(s.startSelectTimerAt(EPOCH + 1025), true);
  s.tick(50, EPOCH + 1100);
  // The next pump delta is 50 but the wall moved 90 since the previous draw
  // sample: drawSTimer subtracts the same start cell, so the total is
  // now - key = 1190 - 1025 = 165 (no second pump-delta cap).
  assert.equal(s.selectDrawAdvanceMs(50, EPOCH + 1190), 90);
  s.tick(50, EPOCH + 1190);
  assert.equal(s.select.timerElapsedMs, 165);
});

test('S18-03: the elapsed arithmetic is signed (a wall step back is not clamped to zero)', () => {
  const s = selectSession();
  assert.equal(s.startSelectTimerAt(EPOCH + 1025), true);
  assert.equal(s.selectDrawAdvanceMs(50, EPOCH + 1000), -25,
    'subs/sbc @0x48ec8-0x48ee0 keep the negative interval');
});
