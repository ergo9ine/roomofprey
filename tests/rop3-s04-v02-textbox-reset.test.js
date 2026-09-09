/** S04-V02 — closing a fully revealed ordinary textbox resets the shared
 *  MainFrame counter.
 *
 *  Native: EventMgr_keyPressedInTextBox @0x48c0c tail-calls
 *  EventMgr_initTextBox @0x48b8c at @0x48c84; EventMgr_tickMovie does the same
 *  when the dwell reaches 0 @0x49f6c. EventMgr_initTextBox @0x48bd4 calls
 *  MainFrame_Get and @0x48bdc stores 0 into MAINFRAME[0]. On the next frame
 *  MainFrame_Process @0x6e4d8 gives 1, so the kind-1 half-rate gate
 *  (@0x83c1c/@0x83c24) holds its cell for that frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { STAGED, SKIP_NATIVE, word, bootPack3, scene1TitleDone, inspectHotspot10 } from './helpers/rop3-s04-boot.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';

test('S04-V02 native words: textbox init zeroes MAINFRAME[0]', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x48bdc), 0xe5805000, 'EventMgr_initTextBox @0x48bdc str r5,[r0] with r5 = 0');
  assert.equal(word(0x48c84), 0xeaffffc0, 'EventMgr_keyPressedInTextBox @0x48c84 b EventMgr_initTextBox');
  assert.equal(word(0x49f6c), 0xebfffb06, 'EventMgr_tickMovie @0x49f6c bl EventMgr_initTextBox');
  assert.equal(word(0x83c24), 0xe3130001, 'Objects_drawObject @0x83c24 tst MainFrame,#1');
  assert.equal(word(0x83c44), 0xe2822001, 'Objects_drawObject @0x83c44 add r2,r2,#1 (even-frame kind-1 step)');
});

test('S04-V02 closing a fully revealed box resets MainFrame[0] (@0x48bdc)', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  for (let i = 0; i < 3; i += 1) S.tick(52);
  assert.equal(S._mainFrameCount, 3, 'MainFrame_Process counted the held frames');
  S.advanceDialogue(); // EventMgr_keyPressedInTextBox @0x48c84 -> initTextBox
  assert.equal(S._mainFrameCount, 0, 'EventMgr_initTextBox @0x48bdc zeroes the shared counter');
  S.tick(52);
  assert.equal(S._mainFrameCount, 1, 'the next MainFrame_Process gives 1 (kind-1 parity gate holds)');
});

test('S04-V02 the close-key continuation steps no object cell; the next timed frame (odd counter) keeps it (@0x83c24)', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  const host = createRoP3RepaintHost(boot);
  const live = S.dialogue;
  const shape = { mode: live.mode ?? 0, opcode: live.opcode ?? null, battleFace: live.battleFace === true, charId: live.charId ?? null };
  // The shipped first room's top overlay is sao/SPR_AO_00 (50 cells, p7 alpha
  // 185 at cell 38 / 190 at 39): a natural held run walks it one cell per even
  // MainFrame (@0x83c24 tst MainFrame,#1 -> @0x83c48 add cell).
  for (let i = 0; i < 74; i += 1) await host.rop3PaintRoomAndDialogue(live.rawText, { ...shape, elapsedMs: 52 });
  const overlayKey = [...boot.roomMotion().keys()].find((k) => k.startsWith('ov:top:'));
  assert.ok(overlayKey, 'the first room has the SPR_AO_00 top overlay');
  assert.equal(S._mainFrameCount, 73, 'a natural held run reaches MainFrame 73');
  const cellOf = () => boot.roomMotion().get(overlayKey)?.cell;
  const before = { mf: S._mainFrameCount, clock: S._particleClockMs, cell: cellOf() };
  assert.equal(before.cell, 38, 'the SPR_AO_00 overlay sits on cell 38 (alpha 185)');
  assert.equal(host.rop3AdvanceDialogueTap(), 'close', 'a fully revealed box: the OK tail-calls initTextBox (@0x48c84)');
  await host.rop3RepaintAfterTap(); // the host close continuation the review flagged
  assert.equal(S._mainFrameCount, 0, 'EventMgr_initTextBox @0x48bdc zeroes MainFrame[0]');
  assert.equal(cellOf(), before.cell, 'the close repaint runs no Map_drawMap, so Objects_drawObject does not step the cell');
  assert.equal(S._particleClockMs, before.clock, 'and the input-only repaint charges no particle ms');
  S.tick(52); // the next native frame: MainFrame_Process gives 1
  await boot.renderRoom({ animate: true, elapsedMs: 52 });
  assert.equal(S._mainFrameCount, 1, 'the next frame counts 1');
  assert.equal(cellOf(), before.cell, 'counter 1 is odd: the kind-1 gate fails and the cell stays (base: cell 39 from the close repaint)');
});
