/** Pack-3 choice close uses the GLOBAL MainFrame frame counter (EventMgr
 *  drawSelect @0x493f8-@0x49420), not a selection-local clock.
 *
 *  Native: drawSelect calls MainFrame_Get @0x84df8 at 0x493f8, loads its first
 *  word (@0x493fc), and only when that word is EVEN (`tst r3,#1` @0x49400)
 *  advances the close phase 1..7 (@0x49408-@0x4941c). EventMgr_initTextBox
 *  @0x48b8c obtains the same MainFrame pointer at 0x48bd4 and stores 0 into its
 *  first word at 0x48bdc. A fully revealed op89/90 prompt confirms through
 *  setSelectOkKey @0x48cdc -> keyPressedInTextBox @0x48c0c, whose close arm
 *  @0x48c84 calls initTextBox, and the first closing draw therefore sees the
 *  reset count 1 (odd) no matter how long the choice was on screen.
 *
 *  Port defect: advanceGameTime used gameFrameCount, a counter advanced only
 *  by selection frames and never reset at the textbox-close boundary.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: the close parity reads MainFrame_Get; initTextBox zeroes it', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x493f8, 0xeb00ee7e, 'drawSelect: bl MainFrame_Get'],
    [0x493fc, 0xe5903000, 'drawSelect: ldr r3,[r0] (global frame count)'],
    [0x49400, 0xe3130001, 'drawSelect: tst r3,#1 (even frames only)'],
    [0x49404, 0x1a000008, 'drawSelect: bne 0x4942c (odd -> no phase step)'],
    [0x49418, 0x92833001, 'drawSelect: addls r3,r3,#1 (phase 1..7)'],
    [0x4941c, 0x9582301c, 'drawSelect: strls r3,[r2,#0x1c]'],
    [0x48bd4, 0xeb00f087, 'initTextBox: bl MainFrame_Get'],
    [0x48bdc, 0xe5805000, 'initTextBox: str r5(=0),[r0] (reset)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

function sessionFor(funcHex, strings = { count: 0, entries: [] }) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: funcHex.length / 2, hex: funcHex }] },
    strings,
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('a revealed op90 prompt closes its textbox at confirm and resets the close clock', () => {
  // op90 [secs=0][style=1][prompt=1][row1=2][row2=3][group=0]
  const s = sessionFor('5a000101020300', { count: 1, entries: [{ id: 1, text: '어떻게 할까?' }] });
  assert.equal(s.wait, 'select');
  assert.equal(s.select.bodyTextId, 1);
  assert.equal(s.dialogue?.rawText, '어떻게 할까?');
  // S05-15: EventMgr_setSelectOkKey @0x48d3c calls EventMgr_keyPressedInTextBox
  // @0x48c0c, which runs initTextBox (resetting MainFrame) when the prompt box
  // reaches its close arm.
  s.selectPromptOkKey = () => 'close';
  // 101 ordinary selection frames (what a player spends reading the prompt).
  for (let i = 0; i < 101; i += 1) s.tick(50);
  assert.equal(s.wait, 'select');
  assert.equal(s.select.closePhase, 0, 'still open for an answer');
  s.moveSelectCursor(0 - s.select.selected);
  s.beginSelectConfirm(0, s.select.id);
  // keyPressedInTextBox @0x48c84 -> initTextBox @0x48bd4-0x48bdc: word := 0.
  assert.equal(s._mainFrameCount, 0, 'the confirm closed the prompt box and reset MainFrame');
  s.tick(50); // first closing draw: count 1 (odd) -> phase stays 1
  assert.equal(s.select.closePhase, 1, 'the first closing draw sees the reset count 1, not 102');
  s.tick(50); // count 2 (even) -> phase 2
  assert.equal(s.select.closePhase, 2);
});

test('the close parity follows the global frame clock, not the selection frames', () => {
  // op13[3] (3-frame delay) then op87 [0][1][2][3][group 0]. The select opens
  // on global frame 3; the player confirms without waiting a select frame.
  const s = sessionFor('0d03570001020300');
  assert.equal(s.wait, 'delay');
  for (let i = 0; i < 3; i += 1) s.tick(50);
  assert.equal(s.wait, 'select', 'the delay released into the choice');
  assert.equal(s._mainFrameCount, 3, 'three global frames ran before the popup');
  s.moveSelectCursor(0 - s.select.selected);
  s.beginSelectConfirm(0, s.select.id); // op87 has no prompt textbox: no reset
  assert.equal(s._mainFrameCount, 3);
  s.tick(50); // global count 4 is even -> the phase steps on THIS first draw
  assert.equal(s.select.closePhase, 2, 'phase 2 on the first closing draw (count 4)');
});
