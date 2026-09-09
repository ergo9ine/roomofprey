/** S01-V01 — Closing a normal dialogue executes the next action on the next
 *  admitted EventMgr frame, not inside the key callback.
 *
 *  Native:
 *    EventMgr_keyPressedInTextBox @0x48c0c: when the fully revealed final page
 *    is acknowledged with OK, 0x48c68-0x48c84 tail-calls EventMgr_initTextBox
 *    @0x48b8c. initTextBox clears textId (+0x86 = -1 @0x48bb4) and zeroes
 *    MainFrame (@0x48bdc). Neither path executes the next script action.
 *    EventMgr_tickEvent @0x4bed4: 0x4bf08 calls tickMovie @0x49d48; its text arm
 *    finds textId == -1, returns 0, and 0x4bf10 beq EventMgr_tick @0x4bf6c
 *    resumes script interpretation on the NEXT event frame.
 *
 *  Port defect (prior to fix):
 *    RoP3GameSession.advanceDialogue delegated to super.advanceDialogue()
 *    which synchronously called this.pump(). The following opcode (in scene 0 F0,
 *    text 7 immediately following text 6) executed inside the key callback
 *    before the next frame tick.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { STAGED, SKIP_NATIVE, word, bootPack3 } from './helpers/rop3-s04-boot.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';

test('S01-V01 native words: initTextBox tail-call and tickMovie frame resume', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x48c84), 0xeaffffc0, 'EventMgr_keyPressedInTextBox @0x48c84 b EventMgr_initTextBox');
  assert.equal(word(0x4bf08), 0xebfff78e, 'EventMgr_tickEvent @0x4bf08 bl tickMovie');
  assert.equal(word(0x4bf10), 0x0a000015, 'EventMgr_tickEvent @0x4bf10 beq EventMgr_tick');
});

test('S01-V01 session.advanceDialogue clears dialogue wait and defers next action to next tick', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  // Advance pre-roll until scene 0 F0 reaches text 6 (op56, byte 216)
  for (let i = 0; i < 500; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 6) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.wait, 'dialogue', 'parked on text 6');
  assert.equal(S.dialogue?.textId, 6, 'dialogue textId is 6');

  // Acknowledge dialogue OK
  S.advanceDialogue();

  // Natively, text box is cleared immediately (textId = -1), but continuation has NOT run
  assert.equal(S.wait, null, 'dialogue wait is cleared without synchronous script pump');
  assert.equal(S.dialogue, null, 'textbox text is cleared immediately (@0x48b8c)');

  // Next EventMgr frame: tickEvent polls tickMovie, finds cleared box, and EventMgr_tick resumes
  S.tick(50);
  assert.equal(S.wait, 'dialogue', 'next frame resumes script interpretation (@0x4bf6c)');
  assert.equal(S.dialogue?.textId, 7, 'text 7 opened on the next frame');
});

test('S01-V01 host tap and repaint close dialogue without opening next text before slice', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  for (let i = 0; i < 500; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 6) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.dialogue?.textId, 6);
  const host = createRoP3RepaintHost(boot);
  // Render text 6 and tick so the box is measured (P3-S05-18)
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

  // First tap completes reveal (typing -> fully revealed)
  assert.equal(host.rop3AdvanceDialogueTap(), 'reveal', 'first tap completes typewriter reveal');
  // Second tap closes
  assert.equal(host.rop3AdvanceDialogueTap(), 'close', 'second tap closes dialogue');
  // S14-04: keyPressedInTextBox only clears the box; the EventMgr wait stays
  // pending until the next tickEvent dispatches the next instruction.
  assert.equal(S.wait, 'dialogue', 'wait stays pending for the next tickEvent');
  assert.equal(S.dialogue, null, 'dialogue cleared');
  assert.equal(S.dialogueClosePending(), true, 'the close is pending for the next frame');

  // Input-triggered repaint draws the room with dialogue closed (not text 7)
  await host.rop3RepaintAfterTap();
  assert.equal(S.wait, 'dialogue', 'repaint does not resume script');
  assert.equal(S.dialogue, null, 'repaint leaves dialogue closed');

  // Next frame slice resumes script
  S.tick(50);
  assert.equal(S.wait, 'dialogue', 'next frame resumes script');
  assert.equal(S.dialogue?.textId, 7, 'text 7 active on next frame');
});

test('S01-V01 text9 continuation opens delay10 without ticking it on the opening frame', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  // Advance through opening scene 0 until reaching text 9 (op56, byte 225)
  for (let i = 0; i < 3000; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 9) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.wait, 'dialogue');
  assert.equal(S.dialogue?.textId, 9, 'reached text 9');

  // Acknowledge text 9: clears dialogue wait and sets _dialogueRetirePending = true
  S.advanceDialogue();
  assert.equal(S.wait, null, 'text 9 acknowledged');

  // Next frame: retireAckedDialogue pumps continuation (op13(10)), leaving wait = 'delay' and delayTicks = 10.
  // It must NOT decrement delay on this opening frame!
  S.tick(50);
  assert.equal(S.wait, 'delay', 'continuation parked on delay');
  assert.equal(S.delayTicks, 10, 'native tickEvent opens op13(10) without decrementing on opening frame');

  // Subsequent frame decrements delay
  S.tick(50);
  assert.equal(S.wait, 'delay');
  assert.equal(S.delayTicks, 9, 'following frame decrements delay to 9');
});

