/** S19-02 — the select-timeout fade follows the ONE MainFrame word.
 *
 *  Native EventMgr_drawSelect @0x491e0: row bars at @0x49358 with the live phase, then
 *  `bl EventMgr_drawSTimer @0x48d64` (@0x493f4; its @0x48e88-@0x48ea4 tail call into
 *  setSelectOkKey @0x48cdc bumps the close phase 0 -> 1 on expiry), then
 *  `bl MainFrame_Get @0x84df8` (@0x493f8) / `ldr r3,[r0]` / `tst r3,#1` / `bne`
 *  (@0x493fc-@0x49404): the 1 -> 2 step happens only when the GLOBAL MainFrame word is
 *  even. That word is stepped by MainFrame_Process @0x6e4d8 and zeroed by
 *  EventMgr_initBattleTextBox @0x48b54-@0x48b5c / initTextBox @0x48bdc; there is no
 *  separate selection-only count in the APK. The port tested `gameFrameCount` (the tick
 *  count advanceGameTime bumps only while a select waits) instead of `_mainFrameCount`.
 *
 *  Drive: the real RoP3GameSession.tick (MainFrame_Process + advanceGameTime, the call the
 *  pack-3 host makes every select slice) on the shipped narrow op87 shape
 *  [20 s, 44, 45, 46, group 9] (scene 2 / F5 pc108).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

function selectSession(hex, strings) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: strings.length, entries: strings },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** The shipped narrow battle choice shape: op87 [20 s, 44, 45, 46, group 9]. */
const narrow = () => selectSession('57142c2d2e09', [
  { id: 44, text: 'a' }, { id: 45, text: 'b' }, { id: 46, text: 'c' },
]);

/** Park a timed choice with its STimer running on a row, `shortMs` short of expiry. */
function armed(s, shortMs) {
  assert.equal(s.wait, 'select');
  s.moveSelectCursor(0 - s.select.selected); // a row is under the cursor
  s.tick(50); // drawSelect @0x493c0 resumes the paused STimer
  s.select.timerElapsedMs = s.select.timerLimitMs - shortMs;
}

test('S19-02: the timeout tail step reads the global MainFrame word, not the selection tick count', () => {
  // Odd MainFrame word at expiry, even selection tick count: native (@0x49400 tst #1) leaves phase 1.
  const s = narrow();
  assert.equal(s.select.opcode, 87);
  armed(s, 10);
  s._mainFrameCount = 380; // MainFrame_Process of the expiry frame makes it 381 (odd)
  s.gameFrameCount = 411; // advanceGameTime of that frame makes it 412 (even)
  s.tick(50);
  assert.equal(s._mainFrameCount, 381);
  assert.equal(s.gameFrameCount, 412);
  assert.equal(s.select.confirmed, true, 'drawSTimer confirmed on expiry');
  assert.equal(s.select.closePhase, 1, 'odd MainFrame: setSelectOkKey bumped 0 -> 1 and the tail step is skipped');
  // The fade then advances on every even word: phase 8 at count 394, the popup frees at 395.
  const trace = new Map();
  for (let i = 0; i < 14 && s.wait === 'select'; i += 1) {
    s.tick(50);
    trace.set(s._mainFrameCount, [s.select.closePhase, s.select.released === true]);
  }
  assert.deepEqual(trace.get(382), [2, false]);
  assert.deepEqual(trace.get(393), [7, false]);
  assert.deepEqual(trace.get(394), [8, false], 'phase 8 reached at MainFrame 394');
  assert.deepEqual(trace.get(395), [8, true], 'the card releases the frame after');
});

test('S19-02: an even MainFrame word steps the same frame even when the selection count is odd', () => {
  const s = narrow();
  armed(s, 10);
  s._mainFrameCount = 381; // becomes 382 (even)
  s.gameFrameCount = 410; // becomes 411 (odd)
  s.tick(50);
  assert.equal(s._mainFrameCount, 382);
  assert.equal(s.select.closePhase, 2, 'even MainFrame: the tail step 1 -> 2 runs in the expiry frame');
});
