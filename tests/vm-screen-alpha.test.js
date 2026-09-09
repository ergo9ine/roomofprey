/** Unified screen-alpha regression (R02): opcodes 44/46/47 share one _screenAlpha slot. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0, strings = [] } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
});

/** Tick until the wait leaves 'fade'/'fade44' (cap prevents hangs). */
function runFade(session, limit = 40) {
  const alphas = [];
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait !== 'fade' && v.wait !== 'fade44') return { alphas, end: v, ticks: n };
    if (n++ > limit) throw new Error(`fade stall wait=${v.wait} alpha=${v.alpha}`);
    session.tick();
    alphas.push(session.snapshot().alpha);
  }
}

test('46(1) then 47(0,5) fades 1 -> 255 in ~9 ticks (native _screenAlpha)', () => {
  const s = synthSession(synthMap({ funcs: ['', '2e012f0005'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade');
  // Approved ROP1-B323 (S04-V02): fade-in keeps the native 1 start so drawMap still runs.
  assert.equal(s.snapshot().alpha, 1);
  const { alphas, end, ticks } = runFade(s);
  assert.ok(ticks <= 12, `fade took ${ticks} ticks`);
  for (let i = 1; i < alphas.length; i++) {
    assert.ok(alphas[i] >= alphas[i - 1], `alpha must rise: ${alphas}`);
  }
  assert.equal(end.alpha, 255);
  assert.deepEqual(end.screenColor, { r: 0, g: 0, b: 0 });
  assert.equal(end.status, 'done');
});

test('47(1,5) fades to opaque black 0 with black screenColor', () => {
  const s = synthSession(synthMap({ funcs: ['', '2e012f0105'] }));
  s.loadMap(900);
  // Approved ROP1-B323 (S04-V02): 47 from solid black starts at 0, not the native 254.
  assert.equal(s.snapshot().alpha, 0);
  const { end } = runFade(s);
  assert.equal(end.alpha, 0);
  assert.deepEqual(end.screenColor, { r: 0, g: 0, b: 0 });
});

test('47 kind 2 uses white screenColor and ends transparent', () => {
  const s = synthSession(synthMap({ funcs: ['', '2f0205'] }));
  s.loadMap(900);
  assert.deepEqual(s.snapshot().screenColor, { r: 255, g: 255, b: 255 });
  const { end } = runFade(s);
  assert.equal(end.alpha, 255);
});

// Pin moved 2026-09-20: move-back-means native EventMgr_setScreenEffect 0x383a8-0x383b4
// nudges _screenAlpha only when currently 0 (cmp r1, #0; moveq r1, #1); fade to scene
// requires black/opaque base (e.g. 46(1)).
test('44(1,160,0,0,190) from 46(1) ends at 255 with red screenColor, accelerated (~9 ticks)', () => {
  const s = synthSession(synthMap({ funcs: ['', '2e012c01a00000be'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade44');
  assert.equal(s.snapshot().alpha, 1);
  const { alphas, end, ticks } = runFade(s);
  assert.ok(ticks <= 14, `op44 took ${ticks} ticks (fixed +-5 would take ~51)`);
  assert.ok(alphas.length >= 3 && alphas[2] - alphas[0] > 10, `step accelerates: ${alphas}`);
  assert.equal(end.alpha, 255);
  assert.deepEqual(end.screenColor, { r: 160, g: 0, b: 0 });
});

// Pin moved 2026-09-20: move-back-means native EventMgr_setScreenEffect 0x38480-0x38488
// stores tail as _screenAlphaFloor. 44(0,...,0) fades to 0; 44(0,...,255) clamps at floor 255.
test('44(0,...,0) fades from the 254 start to opaque 0 with stored RGB', () => {
  const s = synthSession(synthMap({ funcs: ['', '2c0032373c00'] }));
  s.loadMap(900);
  // Approved ROP1-B251 (S09-01): direction 0 treats the disabled -1 like 255.
  assert.equal(s.snapshot().alpha, 254, 'disabled alpha starts the fade at 254');
  const { end } = runFade(s);
  assert.equal(end.alpha, 0);
  assert.deepEqual(end.screenColor, { r: 50, g: 55, b: 60 });
});

test('44(0,...,255) clamps at floor 255 per native EventMgr_tickAlpha 0x3532c', () => {
  const s = synthSession(synthMap({ funcs: ['', '2c0032373cff'] }));
  s.loadMap(900);
  // S04-01: B251's -1 -> 254 start applies only when floor < 255; at floor
  // 255 the APK keeps -1 (EventMgr_drawAlpha 0x35860 bhi, no fill) and the
  // first tick (-1 + -5 = -6) clamps to 255 in one step.
  assert.equal(s.snapshot().alpha, -1, 'disabled alpha stays -1 (no fill) at floor 255');
  const { end } = runFade(s);
  assert.equal(end.alpha, 255);
  assert.deepEqual(end.screenColor, { r: 50, g: 55, b: 60 });
});

test('46(0) releases the overlay to -1', () => {
  const s = synthSession(synthMap({ funcs: ['', '2e012e00'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().alpha, -1);
  assert.equal(s.snapshot().status, 'done');
});
