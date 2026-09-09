/** S01-01 — Skipped face-dialogue actions do not mutate portraits.
 *
 *  Native rule (guest3.arm32): EventMgr_setTextScript @0x4a548:
 *    0x4a554 consumes operands first via EventMgr_getTextScriptToken.
 *    0x4a55c-0x4a56c exempts only battle opcodes 44 and 45 ((op - 44) <= 1).
 *    0x4a570-0x4a580 tests _eventManager+0x17 (skip flag) and returns immediately
 *    (@0x4a600) before any face setters (op49/50 @0x4a6f8/0x4a7fc), close-up,
 *    print-direction, or textbox setters.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

test('S01-01: skipped op50/op49 does not mutate faces3 (EventMgr_setTextScript @0x4a548)', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 2, pc: 0 };

  // Set up initial face pair as in SCR_M_79 F2: face 1 on right, face 0 on left
  s.execute(entry, { opcode: 49, operands: [0, 0, 1] });
  s.execute(entry, { opcode: 49, operands: [1, 0, 2] });

  const initialSlots = Array.from(s.faces3.slots);
  assert.equal(s.faces3.slots[0], 1, 'Face A raw is 1');
  assert.equal(s.faces3.slots[3], 1, 'Face A side is 1 (right)');
  assert.equal(s.faces3.slots[9], 0, 'Face B raw is 0');
  assert.equal(s.faces3.slots[12], 0, 'Face B side is 0 (left)');

  // Shipped SCR_M_79 F2 byte 185: op50(5, 4, 31) while skipping
  s.skipping = true;
  const res = s.execute(entry, { opcode: 50, operands: [5, 4, 31] });
  assert.equal(res, 1, 'returns 1 to advance script during skip');

  // Faces must be completely unchanged by skipped op50
  assert.deepEqual(Array.from(s.faces3.slots), initialSlots, 'faces3 untouched during skip');

  // Stop skipping and execute byte 234: op49(1, 0, 39)
  s.skipping = false;
  s.execute(entry, { opcode: 49, operands: [1, 0, 39] });

  // Face A is 1 (right), Face B is 0 (left)
  assert.equal(s.faces3.slots[0], 1, 'Face A raw remains 1');
  assert.equal(s.faces3.slots[3], 1, 'Face A side remains 1 (right)');
  assert.equal(s.faces3.slots[9], 0, 'Face B raw remains 0');
  assert.equal(s.faces3.slots[12], 0, 'Face B side remains 0 (left)');
});

test('S01-01: skipped op56/op52/op48 does not mutate printPDir/closeImage/closeUp (EventMgr_setTextScript @0x4a548)', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 2, pc: 0 };

  s.game.printPDir = 1;
  s.game.closeImage = 99;
  s.game.closeUpOn = 0;

  s.skipping = true;
  s.execute(entry, { opcode: 56, operands: [5, 10] });
  assert.equal(s.game.printPDir, 1, 'printPDir untouched during skip');

  s.execute(entry, { opcode: 52, operands: [12, 3, 20] });
  assert.equal(s.game.closeImage, 99, 'closeImage untouched during skip');
  assert.equal(s.game.printPDir, 1, 'printPDir untouched during skip');

  s.execute(entry, { opcode: 48, operands: [10, 1] });
  assert.equal(s.game.closeUpOn, 0, 'closeUpOn untouched during skip');
});

test('S01-01: op44/45 battle setters DO execute even when skipping (EventMgr_setTextScript @0x4a55c-0x4a56c)', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 2, pc: 0 };

  s.skipping = true;
  // op45: setTextBox_BattleSolo(s8 x5, u8 textId) -> operands: [a, b, c, d, e, textId]
  s.execute(entry, { opcode: 45, operands: [0, 2, 0, 0, 0, 10] });
  assert.equal(s.faces3.slots[0], 2, 'Battle solo face slot is updated even during skip');
});
