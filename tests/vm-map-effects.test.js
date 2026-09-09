/** Map effects, focus spotlight, shake offsets, cursor glide, camera recenter. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0, strings = [], sprites = [] } = {}) {
  return {
    id, imageId, doors: [], sprites,
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map, imageDimensions = { 0: { w: 275, h: 206 } }) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions,
});

/** Tick exactly while wait equals kind; returns tick count. */
function ticksWhile(session, kind, limit = 500) {
  let n = 0;
  while (session.snapshot().wait === kind) {
    if (n++ > limit) throw new Error(`${kind} stall`);
    session.tick();
  }
  return n;
}

// ---------- R10: blind / cover / flash ----------

// Pin moved 2026-09-20: move-back-means native Map_SetEffFlash 0x4e97c + procCamera 0x51060-0x51074
// (ends on reading 0, spanning count+1 = 4 ticks).
test('48(203) keeps mode 2, count 3, completes then resumes on the next owner tick', () => {
  const s = synthSession(synthMap({ funcs: ['', '30cb'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'mapEffect');
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'flash');
  assert.equal(fx.type, 3);
  assert.equal(fx.mode, 2);
  assert.equal(fx.counter, 3);
  assert.equal(fx.total, 3);
  assert.equal(ticksWhile(s, 'mapEffect'), 5);
  const end = s.snapshot();
  assert.equal(end.status, 'done');
  assert.equal(end.mapEffect, null);
  assert.deepEqual(end.flash, { param: 3 }); // persistent record shape kept
});

// Pin moved 2026-09-20: move-back-means native Map_setBlind 0x4e748 (counter = type, 0x4e794)
// and procCamera 0x51060 (type+1 = 11 ticks).
test('41(10) finishes in 11 ticks and resumes on tick 12', () => {
  const s = synthSession(synthMap({ funcs: ['', '290a'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'mapEffect');
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'blind');
  assert.equal(fx.type, 10);
  assert.equal(fx.mode, 0);
  assert.equal(fx.counter, 10);
  assert.equal(fx.total, 10);
  assert.equal(ticksWhile(s, 'mapEffect'), 12);
  const end = s.snapshot();
  assert.equal(end.status, 'done');
  assert.deepEqual(end.blind, { mode: 0, type: 10 });
});

// Pin moved 2026-09-20: move-back-means native Map_setBlind 0x4e748 (counter = type, 0x4e794)
// and procCamera 0x51060 (type+1 = 6 ticks).
test('41(105) is mode 1, finishes in 6 ticks and resumes on tick 7', () => {
  const s = synthSession(synthMap({ funcs: ['', '2969'] }));
  s.loadMap(900);
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'blind');
  assert.equal(fx.type, 5);
  assert.equal(fx.mode, 1);
  assert.equal(fx.counter, 5);
  assert.equal(fx.total, 5);
  assert.equal(ticksWhile(s, 'mapEffect'), 7);
  assert.deepEqual(s.snapshot().blind, { mode: 1, type: 5 });
});

// Pin moved 2026-09-20: move-back-means native Map_SetEffCoverIn 0x4e894 (counter = type = 80),
// 0x4e880-0x4e8c0 (dir 2 is bottom-up, vertical span = showH = 206), and step = 206/80 = 2.
test('45 cover uses direction speed and counter=type (80), step=span/type (2)', () => {
  const s = synthSession(synthMap({ funcs: ['', '2d5001'] }));
  s.loadMap(900);
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'coverIn');
  assert.equal(fx.type, 80);
  assert.equal(fx.mode, 0);
  assert.equal(fx.speed, 2);
  assert.equal(fx.counter, 80);
  assert.equal(fx.total, 80);
  assert.equal(fx.step, 2);
  assert.equal(ticksWhile(s, 'mapEffect'), 82);
  const end = s.snapshot();
  assert.deepEqual(end.cover, { inward: true, type: 80, speed: 2 });
});

test('45 packed > 99 is coverOut', () => {
  const s = synthSession(synthMap({ funcs: ['', '2d6901'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().mapEffect.kind, 'coverOut');
  ticksWhile(s, 'mapEffect');
  assert.equal(s.snapshot().status, 'done');
  assert.deepEqual(s.snapshot().cover, { inward: false, type: 5, speed: 2 });
});

// ---------- R11: focus ----------

test('op3 direct=0 glides, holds 10 ticks, then persists a spot', () => {
  // direct 0, x=100, y=60.
  const s = synthSession(synthMap({ funcs: ['', '030064003c00'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'focus');
  assert.equal(s.snapshot().focus.phase, 'move');
  const seen = new Set();
  let n = 0;
  while (s.snapshot().wait === 'focus') {
    if (n++ > 500) throw new Error('focus stall');
    seen.add(s.snapshot().focus.phase);
    s.tick();
  }
  assert.ok(seen.has('move') && seen.has('hold'), `phases: ${[...seen]}`);
  const end = s.snapshot();
  assert.equal(end.wait, 'yield'); // tickMovie observes cleared effOn on the next tick.
  assert.equal(end.status, 'waiting');
  assert.equal(end.focus.phase, 'spot');
  assert.deepEqual([end.focus.x, end.focus.y], [100, 60]);
  // Camera reached reviseCamera(100,60): targetScroll on 275x206.
  assert.deepEqual([end.camera.x, end.camera.y], [0, 0]);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
});

// Pin moved 2026-09-20: move-back-means native Map_setFoucsDirectMove 0x4f0f4-0x4f108
// (state 10, counter 2, phase 0) and procCamera 0x5109c (reloads counter 10, phase 1 -> 12 ticks total).
test('op3 direct!=0 applies immediately with a 2-tick direct delay + 10-tick closing iris', () => {
  const s = synthSession(synthMap({ funcs: ['', '030164003c00'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'focus');
  assert.equal(s.snapshot().focus.phase, 'direct');
  assert.equal(ticksWhile(s, 'focus'), 12);
  assert.equal(s.snapshot().focus.phase, 'spot');
});

test('op4 runs the 5-tick cancel counter 5..1 then clears', () => {
  const s = synthSession(synthMap({ funcs: ['', '04'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'focus');
  const counters = [];
  while (s.snapshot().wait === 'focus') {
    counters.push(s.snapshot().focus.counter);
    s.tick();
  }
  assert.deepEqual(counters, [5, 4, 3, 2, 1]);
  assert.equal(s.snapshot().focus, null);
});

// Pin moved 2026-09-20: move-back-means native Map_setFocusObject 0x4f3cc-0x4f46c
// (calls setSmoothCamera 0x4eab0, camera state 1 smooth scroll, wait is camera, NO iris).
test('op0 with invalid kind smooth-scrolls to the map origin via camera wait (no focus iris)', () => {
  // Map 12 fn19 case: 0(85,66).
  const s = synthSession(synthMap({ funcs: ['', '005542'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera');
  assert.equal(s.snapshot().focus, null);
  ticksWhile(s, 'camera');
  const end = s.snapshot();
  assert.deepEqual([end.camera.x, end.camera.y], [0, 0]);
  assert.equal(end.focus, null);
});

// Pin moved 2026-09-20: move-back-means native Map_setFocusObject 0x4f3cc (camera state 1 smooth scroll, wait is camera, NO iris).
test('op0 with valid kind resolves object and smooth-scrolls via camera wait (no focus iris)', () => {
  const s = synthSession(synthMap({
    funcs: ['', '000400'],
    sprites: [{ x: 100, y: 80 }],
  }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera');
  assert.equal(s.snapshot().focus, null);
  ticksWhile(s, 'camera');
  const end = s.snapshot();
  assert.equal(end.status, 'done');
  assert.equal(end.focus, null);
});

// ---------- R12: shake snapshot ----------

test('shake exposes current dx/dy/callsLeft and nulls on done', () => {
  const s = synthSession(synthMap({ funcs: ['', '31030e01'] }));
  s.loadMap(900);
  let v = s.snapshot();
  assert.equal(v.wait, 'shake');
  assert.equal(v.shake.callsLeft, 4);
  for (let i = 0; i < 4; i++) {
    s.tick();
    v = s.snapshot();
    assert.equal(v.wait, 'shake');
    assert.ok(v.shake.dx >= -5 && v.shake.dx <= 5, `dx ${v.shake.dx}`);
    assert.ok(v.shake.dy >= -5 && v.shake.dy <= 5, `dy ${v.shake.dy}`);
    assert.equal(v.shake.callsLeft, 3 - i);
  }
  s.tick();
  v = s.snapshot();
  assert.equal(v.shake, null);
  assert.equal(v.wait, 'delay');
});

// ---------- R45: cursor glide ----------

test('op7 glides 5px per tick and reserves camera until the room owner resumes', () => {
  const dims = { 0: { w: 350, h: 206 } };
  // Place at (50,100), then glide to (323,100).
  const s = synthSession(synthMap({ funcs: ['', '06320064000743016400'] }), dims);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'cursor');
  s.tick(); // op6 one-tick wait clears, op7 starts the glide
  assert.equal(s.snapshot().wait, 'cursor');
  const path = [];
  let n = 0;
  while (s.snapshot().wait === 'cursor') {
    if (n++ > 200) throw new Error('glide stall');
    path.push([s.snapshot().cursor.x, s.snapshot().camera.x]);
    s.tick();
  }
  const end = s.snapshot();
  assert.deepEqual([end.cursor.x, end.cursor.y], [323, 100]);
  assert.ok(path.length > 10, `glide takes many ticks, got ${path.length}`);
  // First glide step is exactly the 5px cursor speed.
  assert.equal(path[1][0] - path[0][0], 5);
  assert.equal(end.camera.x, 55, 'EventMgr cursor wait never calls procCamera');
  assert.deepEqual(end.cursorCameraTarget, { x: 110, y: 0 }, 'option 1 reserves a half-LCD pan');
  assert.equal(end.wait, 'yield', 'movement clear still belongs to tickMovie');
  s.tick();
  assert.equal(s.snapshot().status, 'done');
  assert.equal(s.snapshot().camera.x, 55, 'script resume does not also run an idle camera tick');
  s.tick();
  assert.equal(s.snapshot().camera.x, 60, 'next idle tick applies the first 5px camera step');
});

test('op6 places the cursor immediately, reserves camera and waits one tick', () => {
  const dims = { 0: { w: 350, h: 206 } };
  const s = synthSession(synthMap({ funcs: ['', '0643016400'] }), dims);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'cursor');
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [323, 100]);
  assert.equal(s.snapshot().camera.x, 55);
  assert.deepEqual(s.snapshot().cursorCameraTarget, { x: 110, y: 0 });
  s.tick();
  assert.equal(s.snapshot().status, 'done');
});

// ---------- R46: recenter ----------

test('scripted camera completion recenters an off-view cursor', () => {
  const dims = { 0: { w: 350, h: 206 } };
  // Direct camera to world (300,100) -> scroll (110,0). The loader now
  // centers; supply an explicitly off-view cursor AFTER loading.
  const s = synthSession(synthMap({ funcs: ['', '012c016400'] }), dims);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera');
  s.game.cursor = { x: 0, y: 0 };
  s.tick(); // apply
  s.tick(); // done + recenter
  const end = s.snapshot();
  assert.deepEqual([end.camera.x, end.camera.y], [110, 0]);
  // Approved ROP1-B15 (S05-02): camera 110 + showW/2, showH/2 without DPY 52.
  assert.deepEqual([end.cursor.x, end.cursor.y], [230, 103]);
});
