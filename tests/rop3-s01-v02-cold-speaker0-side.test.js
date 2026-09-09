/** S01-V02 — A cold Continue puts the first speaker-0 name plate on the opposite side.
 *
 *  Native (guest3.arm32):
 *    EventMgr_initGlobal @0x4c4d8: clears all 0x648 event-manager bytes, including
 *    previous speaker +0xd1 (0) and side +0xd2 (0).
 *    EventMgr_setPrintPDir @0x416fc:
 *      0x4170c: ldrsb r3, [r2, #0xd1] (previous speaker)
 *      0x41710: ldrb r1, [r2, #0xd2]  (current side)
 *      0x41714: cmn r3, #1            (tests previous speaker == -1)
 *      0x41728: cmp r3, r0            (compares previous speaker with incoming speaker)
 *      0x4172c: bxeq lr               (if equal, returns without changing side!)
 *    When speaker 0 is the first speaker on a cold boot/Continue, incoming 0 == previous 0,
 *    so the equality branch returns immediately leaving side 0 (right name plate).
 *    EventMgr_drawNameBox @0x47114: cmp r8, #0 -> side 0 uses the right-hand plate.
 *
 *  Port defect (prior to fix):
 *    dialogueBox.pdir initialized as { last: -1, side: 0 }. The first speaker 0 saw
 *    last == -1 and forced side = 1 (left mirrored plate).
 *
 *  Policy: reproduce-original (ORIGINAL-BUG P3-S01-R2-V02).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { STAGED, SKIP_NATIVE, word, bootPack3, ROOT } from './helpers/rop3-s04-boot.js';

test('S01-V02 native words: setPrintPDir speaker-equality early return and drawNameBox side-0 arm', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x4170c), 0xe1d23dd1, 'EventMgr_setPrintPDir @0x4170c ldrsb r3, [r2, #0xd1]');
  assert.equal(word(0x41710), 0xe5d210d2, 'EventMgr_setPrintPDir @0x41710 ldrb r1, [r2, #0xd2]');
  assert.equal(word(0x41714), 0xe3730001, 'EventMgr_setPrintPDir @0x41714 cmn r3, #1');
  assert.equal(word(0x41728), 0xe1530000, 'EventMgr_setPrintPDir @0x41728 cmp r3, r0');
  assert.equal(word(0x4172c), 0x012fff1e, 'EventMgr_setPrintPDir @0x4172c bxeq lr');
  assert.equal(word(0x47114), 0xe3580000, 'EventMgr_drawNameBox @0x47114 cmp r8, #0');
  assert.equal(word(0x47118), 0x1a00004e, 'EventMgr_drawNameBox @0x47118 bne #0x47258');
});

test('S01-V02 cold boot first speaker-0 dialogue keeps side 0 (right name plate)', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(1);
  await boot.renderRoom();

  // Shipped scene 1 C14 F18 byte 6: op56(0, 100), speaker 0 text 100
  S.execute({ id: 18, pc: 0 }, { opcode: 56, operands: [0, 100], offset: 0 });
  assert.equal(S.wait, 'dialogue');

  const view1 = boot.paintDialogue(S.dialogue.rawText, {
    mode: 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });

  assert.equal(boot.dialogueNameId(), 0, 'speaker is 0');

  assert.ok(view1?.name, 'name box is present');
  assert.equal(view1.name.id, 0, 'name box id is speaker 0');
  assert.equal(view1.name.side, 0, 'cold boot speaker 0 retains side 0 (right plate, reproducing original bug)');
  assert.equal(view1.name.mirror, false, 'side 0 is plain (not mirrored)');
  assert.equal(view1.name.x, 163, 'side 0 name plate is positioned on the right (240 - 77 = 163)');

  // Subsequent dialogue with speaker 1 changes speaker: side toggles to 1 (left)
  S.execute({ id: 18, pc: 3 }, { opcode: 56, operands: [1, 101], offset: 3 });
  const view2 = boot.paintDialogue(S.dialogue.rawText, {
    mode: 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });
  assert.ok(view2?.name);
  assert.equal(view2.name.id, 1);
  assert.equal(view2.name.side, 1, 'speaker 1 toggles side to 1 (left)');
  assert.equal(view2.name.mirror, true, 'side 1 is mirrored');
  assert.equal(view2.name.x, 0, 'side 1 name plate is positioned on the left');
});

test('S01-V02 marker hygiene: boot.js carries ORIGINAL-BUG P3-S01-R2-V02 marker', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  assert.match(bootSrc, /\/\/\s*ORIGINAL-BUG\s+P3-S01-R2-V02:/, 'boot.js has ORIGINAL-BUG P3-S01-R2-V02 marker comment');
});
