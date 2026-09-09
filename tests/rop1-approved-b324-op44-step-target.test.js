/**
 * Approved ROP1-B324 (S04-V03 part a): opcode 44 with direction 0 stores
 * op4 into _screenAlphaMin (EventMgr_setScreenEffect 0x38480..0x38488) and
 * sets _screenAlphaDx = -5 even when _screenAlpha is already darker than
 * op4, so EventMgr_tickAlpha 0x3532c..0x35344 clamps alpha up to op4 in a
 * single tick (map 50 F8: 0 -> 190; map 110 F0/F1: 1 -> 40). The approved
 * correction moves the overlay toward op4 at the normal accelerating
 * 5-per-tick step instead of jumping. Direction 1 (part b) still fades to
 * fully clear and ignores op4; every other opcode-44 case is unchanged.
 *
 * Native evidence: EventMgr_setScreenEffect 0x38264..0x3848c,
 * EventMgr_tickAlpha 0x352dc..0x3537c, EventMgr_tickMovie 0x37e44.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';

function synthMap(funcs) {
  return {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
    strings: { entries: [] },
  };
}

function synthSession(funcs) {
  return new GameSession({
    mapsJson: { maps: [synthMap(funcs)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
}

function queueFunction(session, id) {
  const map = session.mapsById.get(session.mapId);
  const entry = { id, pc: 0, instructions: session.decodeFunction(map, id) };
  session.funcQueue.push(entry);
  return entry;
}

/** Tick until the given wait ends; return the alphas seen while waiting. */
function runWait(session, wait, limit = 40) {
  const alphas = [];
  let n = 0;
  while (session.snapshot().wait === wait) {
    if (n++ > limit) throw new Error(`alpha stall wait=${wait} alpha=${session.snapshot().alpha}`);
    session.tick();
    alphas.push(session.snapshot().alpha);
  }
  return alphas;
}

test('Approved ROP1-B324 (S04-V03): map 50 F8 steps 0 -> 190 instead of jumping in one tick', () => {
  // 46(1), then 44(0,160,0,0,190).
  const s = synthSession(['', '2e012c00a00000be']);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade44');
  assert.equal(s.snapshot().alpha, 0, 'solid crimson at stored alpha 0');
  const alphas = runWait(s, 'fade44');
  assert.deepEqual(alphas, [5, 12, 22, 37, 59, 92, 141, 190, 190], 'accelerating 5-per-tick step to the target');
  assert.equal(s.snapshot().alpha, 190, 'settles at op4 like the APK');
  assert.deepEqual(s.snapshot().screenColor, { r: 160, g: 0, b: 0 }, 'colour unchanged');
});

test('Approved ROP1-B324 (S04-V03): map 110 F0 steps 1 -> 40 instead of jumping in one tick', () => {
  // 46(1), 44(0,10,10,10,1) settles at 1, then 44(0,10,10,10,40).
  const s = synthSession(['', '2e012c000a0a0a01', '2c000a0a0a28']);
  s.loadMap(900);
  runWait(s, 'fade44');
  assert.equal(s.snapshot().alpha, 1, 'first tint settled at stored alpha 1');
  const f2 = queueFunction(s, 2);
  s.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s.snapshot().alpha, 1, 'second fade starts at alpha 1');
  const alphas = runWait(s, 'fade44');
  assert.deepEqual(alphas, [6, 13, 23, 38, 40, 40], 'accelerating step to 40');
  assert.equal(s.snapshot().alpha, 40, 'settles at op4 like the APK');
});

test('Approved ROP1-B324 (S04-V03): direction 1 still fades to fully clear and ignores op4', () => {
  // 46(1), then 44(1,134,86,57,155): op4 155 ignored, ends at 255.
  const s = synthSession(['', '2e012c018656399b']);
  s.loadMap(900);
  assert.equal(s.snapshot().alpha, 1, 'direction 1 nudges 0 to 1');
  const alphas = runWait(s, 'fade44');
  assert.deepEqual(alphas, [6, 13, 23, 38, 60, 93, 142, 215, 255, 255], 'native brighten curve to 255');
  assert.equal(s.snapshot().alpha, 255, 'ignores op4 155 like the APK');
});

test('Approved ROP1-B324 (S04-V03): direction 0 from above the floor and at the floor are unchanged', () => {
  // 44(0,50,55,60,0) from the disabled sentinel starts at 254 (ROP1-B251).
  const s = synthSession(['', '2c0032373c00']);
  s.loadMap(900);
  assert.equal(s.snapshot().alpha, 254, 'disabled sentinel starts at 254');
  const alphas = runWait(s, 'fade44');
  assert.deepEqual(alphas, [249, 241, 229, 211, 184, 143, 81, 19, 0, 0], 'native darken curve to 0');
  assert.equal(s.snapshot().alpha, 0);

  // Already at the floor: stays at the floor, native tick count.
  const s2 = synthSession(['', '2e012c008656399b', '2c008656399b']);
  s2.loadMap(900);
  runWait(s2, 'fade44');
  assert.equal(s2.snapshot().alpha, 155, 'tint settled at stored alpha 155');
  const f2 = queueFunction(s2, 2);
  s2.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s2.snapshot().alpha, 155, 'second fade starts at alpha 155');
  const alphas2 = runWait(s2, 'fade44');
  assert.deepEqual(alphas2, [155, 155], 'no step when already at the target');
});
