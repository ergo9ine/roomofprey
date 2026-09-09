/**
 * Approved ROP1-B323 (S04-V02, also covering round-26 S24-02): opcode 47
 * (EventMgr_setScreenFade 0x355bc) unconditionally stores _screenAlpha = 254
 * (0x355d4..0x355e4) or 1 when dirOut == 0 and overwrites _screenColor
 * (0x355f4/0x3562c) without reading the prior overlay. On map 15 F3/F4 and
 * map 100 F0/F1 (46(1) then 47(3,2)) the solid black screen (alpha 0) snaps
 * to nearly-clear white and reveals the darkened room; on map 103 F0/F1
 * (dark red alpha 0 then 47(2,5)) it snaps to solid white; and in the
 * ending-5 scene (map 108 F2, S24-02) a fade to black after the 39% brown
 * tint (alpha 155) shows the untinted room for four frames. The approved
 * correction starts the fade at the overlay's current darkness with the
 * fade's own colour, so the screen never brightens; with no overlay up
 * (alpha -1 or 255) opcode 47 runs exactly as the APK.
 *
 * Native evidence: EventMgr_setScreenFade 0x355bc..0x3563c,
 * EventMgr_setScreenEffect opcode-47 arm 0x382c4..0x382e4.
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
    if (n++ > limit) throw new Error(`fade stall wait=${wait} alpha=${session.snapshot().alpha}`);
    session.tick();
    alphas.push(session.snapshot().alpha);
  }
  return alphas;
}

test('Approved ROP1-B323 (S04-V02): 47(3,2) from solid black starts at the overlay darkness, never brightens', () => {
  // Map 15/100 class: 46(1) then 47(3,2) in one function.
  const s = synthSession(['', '2e012f0302']);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade', 'opcode 47 blocks');
  // Native reset would be alpha 254, step -31 (room revealed at 1/255 opacity).
  assert.equal(s.snapshot().alpha, 0, 'fade starts at the current overlay alpha 0, not 254');
  assert.deepEqual(s.snapshot().screenColor, { r: 255, g: 255, b: 255 }, 'fade keeps its own colour');
  assert.equal(s.fade.step, -31, 'fade step unchanged');
  const alphas = runWait(s, 'fade');
  assert.deepEqual(alphas, [0, 0], 'solid white throughout, no room frame, then done');
  assert.equal(s.snapshot().alpha, 0, 'end state is solid white like the APK');
});

test('Approved ROP1-B323 (S04-V02): 47(1,2) after the 39% brown tint (alpha 155) never brightens past the tint', () => {
  // 46(1), then 44(0,134,86,57,155) settles at floor 155: 39% brown tint.
  const s = synthSession(['', '2e012c008656399b', '2f0102']);
  s.loadMap(900);
  runWait(s, 'fade44');
  assert.equal(s.snapshot().alpha, 155, 'tint settled at stored alpha 155');
  const f2 = queueFunction(s, 2);
  s.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s.snapshot().alpha, 155, 'fade starts at the tint darkness, not 254');
  assert.deepEqual(s.snapshot().screenColor, { r: 0, g: 0, b: 0 }, 'fade to black');
  const alphas = runWait(s, 'fade');
  assert.deepEqual(alphas, [124, 77, 6, 0, 0], 'stored alpha only falls (screen only darkens)');
  assert.equal(s.snapshot().alpha, 0, 'end state is solid black');
});

test('Approved ROP1-B323 (S04-V02): 47(2,5) from solid dark red keeps native start 1 and fades to the scene', () => {
  // Map 103 class: 44(0,135,14,0,0) settles at solid dark red (alpha 0).
  const s = synthSession(['', '2c00870e0000', '2f0205']);
  s.loadMap(900);
  runWait(s, 'fade44');
  assert.equal(s.snapshot().alpha, 0, 'dark red settled at stored alpha 0');
  assert.deepEqual(s.snapshot().screenColor, { r: 135, g: 14, b: 0 }, 'dark red overlay');
  const f2 = queueFunction(s, 2);
  s.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s.snapshot().alpha, 1, 'fade-in keeps the native 1 start, not 0');
  assert.deepEqual(s.snapshot().screenColor, { r: 255, g: 255, b: 255 }, 'fade colour is white');
  assert.equal(s.fade.step, 12, 'fade step unchanged');
  const alphas = runWait(s, 'fade');
  assert.deepEqual(alphas, [13, 31, 58, 98, 158, 218, 255, 255], 'fades to clear like the APK');
  assert.equal(s.snapshot().alpha, 255, 'end state is clear');
});

test('Approved ROP1-B323 (S04-V02): with no overlay up, opcode 47 is unchanged', () => {
  // Disabled sentinel (-1) after a fresh load.
  const s = synthSession(['', '', '2f0302']);
  s.loadMap(900);
  assert.equal(s.snapshot().alpha, -1, 'no overlay up after load');
  const f2 = queueFunction(s, 2);
  s.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s.snapshot().alpha, 254, 'native reset from the disabled sentinel');
  const alphas = runWait(s, 'fade');
  assert.deepEqual(alphas, [223, 176, 105, 34, 0, 0], 'native fade curve from 254');

  // Settled clear (255) after a completed fade to scene.
  const s2 = synthSession(['', '2e012f0005', '2f0302']);
  s2.loadMap(900);
  runWait(s2, 'fade');
  assert.equal(s2.snapshot().alpha, 255, 'completed 47(0,5) leaves the scene clear');
  const g2 = queueFunction(s2, 2);
  s2.execute(g2, g2.instructions[g2.pc]);
  assert.equal(s2.snapshot().alpha, 254, 'native reset from the clear state');
  assert.equal(s2.fade.step, -31, 'fade step unchanged');
});
