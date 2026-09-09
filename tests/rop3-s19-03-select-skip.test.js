/** S19-03 — an open choice suppresses the SKIP button of the textbox under it.
 *
 *  Native EventMgr_drawTextFrame @0x47444: at @0x476ac it calls EventMgr_isSelectPopup
 *  @0x41a30 ([em+0x18] == 4 and the select timer halfword [em+0x1a] == -1 or > 0), and
 *  @0x476b0-@0x476b4 (`subs fp,r0,#0 / bne #0x4746c`) branches over the whole SKIP arm
 *  @0x476b8-@0x4770c (GUI child 0x1b at (0, LCD_H - height)) whenever a selection is open.
 *  Only the non-selection arm draws it. The port drew the SKIP art under every mode-0/1
 *  textbox, including the very first tutorial question (scene 0 / F1 pc585 op90).
 *
 *  Drive: the real pack-3 boot (boot.paintDialogue — the painter the pump calls) on the shipped
 *  opening: the first dialogue box (SKIP drawn) and then the tutorial question (op90 select).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootPack3 } from './helpers/rop3-boot-fixture.js';

const settle = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

test('S19-03: the opening tutorial question draws no SKIP; an ordinary dialogue box still does', async () => {
  const { boot, renderer } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  boot.enterScene(0);

  const skipDraws = (from) => renderer.ops.slice(from).filter((o) => o[0] === 'drawImage' && o[2] === 0 && o[3] === 382).length;
  let dialogueView = null;
  let dialogueSkips = 0;
  for (let i = 0; i < 3000 && s.wait !== 'select'; i += 1) {
    if (s.wait === 'dialogue') {
      const mark = renderer.ops.length;
      const opts = { mode: s.dialogue.mode ?? 0, opcode: s.dialogue.opcode ?? null };
      let view = boot.paintDialogue(s.dialogue.rawText, opts);
      if (dialogueView === null && view?.plan?.skip) { // GUI art decodes asynchronously: paint once more when ready
        await settle();
        view = boot.paintDialogue(s.dialogue.rawText, opts);
        dialogueView = view;
        dialogueSkips = skipDraws(mark);
      }
      const k = boot.completeDialogueReveal();
      if (k === 'close') s.advanceDialogue(); else s.tick(50);
    } else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select', 'the shipped opening reaches the tutorial question');
  assert.equal(s.select.opcode, 90);
  assert.ok(dialogueView?.plan?.skip, 'control: an ordinary mode-0 dialogue box carries the SKIP art plan');
  assert.equal(dialogueView.plan.skip.child, 0x1b);
  assert.ok(dialogueSkips > 0, 'control: that box draws GUI child 0x1b at (0, 382)');

  assert.equal(s.dialogue.rawText, '{[기본 조작]&} 튜토리얼을 보시겠습니까?&');
  await settle();
  const mark = renderer.ops.length;
  let view = null;
  for (let i = 0; i < 6; i += 1) view = boot.paintDialogue(s.dialogue.rawText, { mode: s.dialogue.mode ?? 0, opcode: 90 });
  assert.ok(view.plan.sheet, 'the question still draws its textbox sheet and prompt');
  assert.ok(view.drawn > 0, 'the prompt text is drawn');
  assert.equal(view.plan.skip, null, 'EventMgr_drawTextFrame @0x476b0-@0x476b4 skips the SKIP arm on a select popup');
  assert.equal(skipDraws(mark), 0, 'no GUI child 0x1b blit under the choice');
});
