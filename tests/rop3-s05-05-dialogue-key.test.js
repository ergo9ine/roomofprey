/** S05-05 — Closing a dialogue from the keyboard does not advance the script before the next admitted frame.
 *
 *  Native:
 *    EventMgr_KeyPressed @0x4964c: dispatches key to EventMgr_keyPressedInTextBox @0x48c0c;
 *    it does not tick the interpreter.
 *    EventMgr_keyPressedInTextBox @0x48c0c: 0x48c60-0x48c84 calls initTextBox @0x48b8c only,
 *    setting textId to -1 (@0x48bb4). No script tick or next token load occurs.
 *    EventMgr_tickMovie @0x49d48: plain-dialogue wait calls isTalkState @0x49fdc. Once closed,
 *    returns 0, allowing EventMgr_tickEvent @0x4bf08 -> EventMgr_tick @0x4bf6c to interpret
 *    the next opcode during EventMgr_Render (@0x4c024).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { STAGED, SKIP_NATIVE, word, bootPack3 } from './helpers/rop3-s04-boot.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';

test('S05-05 native words: keyPressedInTextBox tail-call and tickMovie isTalkState', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x48c84), 0xeaffffc0, 'EventMgr_keyPressedInTextBox @0x48c84 b EventMgr_initTextBox');
  assert.equal(word(0x49fdc), 0xebffddec, 'EventMgr_tickMovie @0x49fdc bl isTalkState');
  assert.equal(word(0x4bf08), 0xebfff78e, 'EventMgr_tickEvent @0x4bf08 bl tickMovie');
});

test('S05-05: keyboard OK closes dialogue to wait:null and does not advance script before next frame', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  // Advance pre-roll until reaching dialogue text 6
  for (let i = 0; i < 500; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 6) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.wait, 'dialogue', 'reached text 6');
  assert.equal(S.dialogue?.textId, 6);

  const host = createRoP3RepaintHost(boot);
  // Render and tick so the box is measured (P3-S05-18)
  await host.rop3PaintRoomAndDialogue(S.dialogue.rawText, {
    mode: S.dialogue.mode ?? 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });
  S.tick(50);
  await host.rop3PaintRoomAndDialogue(S.dialogue.rawText, {
    mode: S.dialogue.mode ?? 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });

  // First OK reveals
  const r1 = host.rop3AdvanceDialogueTap();
  assert.equal(r1, 'reveal', 'first OK completes reveal');
  assert.equal(S.wait, 'dialogue', 'wait remains dialogue');

  // Second OK closes textbox
  const r2 = host.rop3AdvanceDialogueTap();
  assert.equal(r2, 'close', 'second OK closes textbox');
  // S14-04: the box is cleared at the key; the wait is dispatched by the next tickEvent.
  assert.equal(S.wait, 'dialogue', 'textbox closed (id -1), close pending for the next frame');
  assert.equal(S.dialogue, null, 'no text installed');
  assert.equal(S.dialogueClosePending(), true, 'the close is pending for the next frame');

  // A third OK before the next frame sees closed box and does nothing
  const r3 = host.rop3AdvanceDialogueTap();
  assert.equal(r3, 'none', 'further OK before next frame finds no talk state');
  assert.equal(S.wait, 'dialogue', 'wait remains pending until the next frame');

  // Next frame slice runs EventMgr_tickEvent (@0x4bf08 -> @0x4bf6c), resuming script to text 7
  S.tick(50);
  assert.equal(S.wait, 'dialogue', 'next frame resumes script');
  assert.equal(S.dialogue?.textId, 7, 'text 7 opened on next frame');
});
