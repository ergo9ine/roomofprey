/** Pack-3 choice reopen aging — EventMgr_setSelect @0x430c8 ->
 *  Gamedata_makeSelectedData @0x4eea4.
 *
 *  Native: EventMgr_setSelect loads the last operand (the selection group) at
 *  @0x43168 (`ldrb r0,[sl,#0xd]`) and calls Gamedata_makeSelectedData
 *  @0x4316c BEFORE presenting the popup. That routine walks the group's four
 *  slots (group*4+i)&0xff (@0x4eea4-@0x4eeb8), reads each 2-bit switch
 *  (Gamedata_getSelectSwitch @0x4d05c, @0x4eec0), and rewrites ONLY the slots
 *  that hold exactly 1 (cmp #0x1000000 after `lsl #0x18`) to 2 with
 *  GameData_setSelectSwitch(slot,2) (@0x4eee4-@0x4eeec). Values 0, 2 and 3
 *  stay. Cond 8 (@0x4b778) requires the selected slot to equal 1, so the old
 *  answer no longer matches after a reopen.
 *
 *  Port defect: _executeSelect built the new popup without aging the group,
 *  so a previous 1 stayed 1 and a later, different answer left two live
 *  answers (the first one winning any cond-8 branch).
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

test('guest words: setSelect ages the group before the popup', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x43168, 0xe5da000d, 'setSelect: ldrb r0,[sl,#0xd] (group operand)'],
    [0x4316c, 0xeb002f4c, 'setSelect: bl Gamedata_makeSelectedData'],
    [0x4eea4, 0xe1a00100, 'makeSelectedData: lsl r0,r0,#2 (group*4)'],
    [0x4eeb8, 0xe20660ff, 'makeSelectedData: and r6,r6,#0xff (wrapped slot)'],
    [0x4eec0, 0xebfff865, 'makeSelectedData: bl Gamedata_getSelectSwitch'],
    [0x4eec4, 0xe1a00c00, 'makeSelectedData: lsl r0,r0,#0x18 (low byte)'],
    [0x4eec8, 0xe3500401, 'makeSelectedData: cmp r0,#0x1000000 (old value == 1)'],
    [0x4eee8, 0xe3a01002, 'makeSelectedData: mov r1,#2 (demote)'],
    [0x4eeec, 0xebffffd8, 'makeSelectedData: bl GameData_setSelectSwitch'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Scene 0 whose entry condition chunk 0 queues function 0; function 0 is two
 *  op87 choices with the same selection group 0 (3 rows, no prompt). */
function reopenSession(funcHex) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: funcHex.length / 2, hex: funcHex }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** op87 [secs=0][row1=1][row2=2][row3=3][group=0]. */
const OP87_GROUP0 = '570001020300';

/** Finish the live choice through the production frame path: beginSelectConfirm
 *  (the select adapter's selectConfirm seam) then the real ticks that run the
 *  close fade and the following frame's resume. */
function answerAndClose(s, row) {
  assert.equal(s.wait, 'select', 'a choice is live');
  const id = s.select.id;
  s.beginSelectConfirm(row, id);
  for (let i = 0; i < 40 && s.wait === 'select'; i += 1) s.tick(50);
}

test('reopening a choice demotes its previous answer 1 -> 2 before the new popup', () => {
  const s = reopenSession(OP87_GROUP0 + OP87_GROUP0);
  assert.equal(s.wait, 'select', 'entry queued the first choice');
  assert.equal(s.select.switchBase, 0);
  assert.equal(s.game.swSelectBytes[0] ?? 0, 0, 'no answer yet');

  answerAndClose(s, 0); // Yes
  assert.equal(s.wait, 'select', 'the second choice opened');
  assert.equal(s.select.switchBase, 0, 'same selection group');
  // slot0 (bits 6-7) was 1; makeSelectedData demotes it to 2 -> 0x80
  assert.equal((s.game.swSelectBytes[0] ?? 0) & 0xff, 0x80, 'the old Yes is 2, not 1');

  answerAndClose(s, 1); // No
  // slot0 = 2 (0x80) and the new slot1 = 1 (0x10) -> 0x90. A stale Yes would
  // leave slot0 = 1 -> 0x50, which is what the base build produced.
  assert.equal((s.game.swSelectBytes[0] ?? 0) & 0xff, 0x90, 'only the new answer is 1');
  assert.equal(s.wait, null, 'the two-choice function drained');
});

test('a slot already at 2 or 3 is retained (only 1 is demoted)', () => {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: OP87_GROUP0.length / 2, hex: OP87_GROUP0 }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  // A save/bank state that carries group 0 as slot0 = 2, slot1 = 3, slot2 = 0,
  // slot3 = 1 (2-bit bank, slot0 = bits 6-7): 0x80 | 0x30 | 0x00 | 0x01 = 0xb1.
  s.game.swSelectBytes[0] = 0xb1;
  s.enterMap(0); // the entry chunk opens group 0 through EventMgr_setSelect
  assert.equal(s.wait, 'select');
  assert.equal(s.game.swSelectBytes[0] & 0xff, 0xb2, 'slot0=2 and slot1=3 stay; only slot3 1 -> 2');
});
