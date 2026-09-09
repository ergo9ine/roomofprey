/** [P3-S21-06] Dialogue acknowledgement paints in the scheduled Render, not
 *  in the key/touch callback, and a closing touch resumes the script in the
 *  same timer delivery.
 *
 *  Native:
 *    EventMgr_keyPressedInTextBox @0x48c0c: the final-page OK tail-calls
 *    EventMgr_initTextBox @0x48b8c at @0x48c84 (textId -1 @0x48bb4, length 0
 *    @0x48bbc); it never renders or pumps the interpreter.
 *    MainFrame_setTouchPoint @0x6e0f4 only latches the point; EventMgr_Proc
 *    @0x49924 consumes it at @0x49948-@0x49958 through
 *    EventMgr_checkTouchPoint @0x49878 (KeyPressed(-5)) during Process.
 *    The same delivery's EventMgr_Render @0x4bfe4 then runs tickEvent
 *    @0x4c024: tickMovie @0x4bf08 sees the cleared box and @0x4bf6c resumes
 *    the script, so the next owner is painted by THAT Render.
 *
 *  The tests run the production rop3Pump/rop3GameSlice/rop3WaitKeySync of
 *  src/app.js over the real shipped scene 0 and its text 6 -> text 7 chain.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { sliceHost, driveSession } from './helpers/rop3-s21-r2-host.js';

const FUNCS = ['rop3AdvanceDialogueTap', 'rop3WaitKeySync', 'rop3RepaintAfterTap', 'rop3DrawTerminalFrame'];

async function text6Host() {
  const paints = [];
  const h = await sliceHost({
    scene: 0,
    rop3Extra: { completeDialogueReveal: () => 'close' },
    ctxExtra: {
      rop3DialogueAdvance: () => 'close',
      rop3PaintRoomAndDialogue: async (text) => { paints.push(text); },
    },
    extraFunctions: FUNCS,
  });
  driveSession(h.s, (s) => s.wait === 'dialogue' && s.dialogue?.textId === 6);
  return { ...h, paints };
}

test('S21-06: keyboard OK mutates the text box without painting; the next frame paints text 7', async () => {
  const h = await text6Host();
  assert.equal(h.s.dialogue?.textId, 6);
  const verdict = h.c.rop3WaitKeySync(h.s.snapshot(), 'OK');
  assert.equal(verdict, 'advance', 'the final page closes the box');
  assert.equal(h.s.dialogue, null, 'keyPressedInTextBox @0x48c84 cleared textId without pumping');
  assert.equal(h.s.dialogueClosePending(), true, 'close stays pending for the next tickEvent (S14-04)');
  await new Promise(setImmediate); // any callback continuation would paint here
  assert.deepEqual(h.paints, [], 'the key callback runs no Render (@0x48c90 has no draw)');

  await h.pump(1000); // the next scheduled timer delivery
  assert.equal(h.s.wait, 'dialogue', 'EventMgr_tickEvent @0x4bf6c resumed the script');
  assert.equal(h.s.dialogue?.textId, 7, 'text 7 opened on that frame');
  assert.deepEqual(h.paints, [h.s.dialogue.rawText], 'the scheduled Render painted text 7, not an empty box');
});

test('S21-06: a touch close retires the box and paints the resulting text 7 in the same frame', async () => {
  const h = await text6Host();
  assert.equal(h.s.dialogue?.textId, 6);
  h.c.rop3DialogueTouchPending = { lx: 120, ly: 300 };
  await h.pump(1000); // EventMgr_Proc consumes the point, then the same Render runs
  assert.equal(h.s.wait, 'dialogue', 'the touch delivery resumed the script');
  assert.equal(h.s.dialogue?.textId, 7, 'text 7 is already installed by this frame');
  assert.equal(h.s._dialogueRetirePending, false, 'the acknowledgement was retired in-frame');
  assert.deepEqual(h.paints, [h.s.dialogue.rawText], 'the same Render painted text 7, never a blank room');
});

test('S21-06: a touch close that opens a selection mounts and paints it in the same frame', async () => {
  // Shipped scene 26 entry runs manual op56(-1,26) at offset 183, immediately
  // followed by op90(10,1,27,28,29,61) at 186. Native: EventMgr_Proc @0x49948
  // consumes the touch (@0x49958 via checkTouchPoint @0x49878); the SAME
  // EventMgr_Render @0x4bfe4 runs tickEvent @0x4c024, which resumes op90 via
  // onFunctions @0x4adf0/@0x4aef0 (setSelect @0x430c8), then draws the prompt
  // and the select at @0x4c284/@0x4c32c (drawSelect @0x491e0) in that Render.
  const events = [];
  let mounted = false;
  const h = await sliceHost({
    scene: 26,
    rop3Extra: { completeDialogueReveal: () => 'close' },
    ctxExtra: {
      rop3DialogueAdvance: () => 'close',
      rop3SelectFrameNo: 0,
      rop3PaintRoomAndDialogue: async (text) => { events.push(`paint-text:${text}`); },
      rop3RenderRoomWithBand: async () => { events.push('paint-room'); },
    },
    extraFunctions: [...FUNCS, 'syncRoP3SelectMount'],
  });
  h.c.rop3Host.select = {
    status: () => ({ mounted }),
    mount: () => { mounted = true; events.push('mount-select'); },
    unmount: () => { mounted = false; events.push('unmount-select'); },
    paint: () => { events.push('paint-select'); },
  };
  h.s.dialogueRevealProbe = () => true;
  h.s.dialogueRevealStep = () => {};
  driveSession(h.s, (s) => s.wait === 'dialogue' && s.dialogue?.textId === 26);
  const ops = h.s.decodeFunction(h.s.mapsById.get(26), 0);
  const cut = ops.findIndex((op) => op.offset === 183);
  assert.equal(ops[cut].opcode, 56, 'the shipped box is op56(-1,26)');
  assert.equal(ops[cut + 1].opcode, 90, 'op90 follows immediately at offset 186');
  h.c.rop3DialogueTouchPending = { lx: 120, ly: 300 };
  await h.pump(1000); // EventMgr_Proc consumes the point, then the same Render runs
  assert.equal(h.s.wait, 'select', 'the touch delivery resumed the script into op90');
  assert.equal(h.s.dialogue?.textId, 27, 'the op90 prompt is already installed by this frame');
  assert.equal(h.s._dialogueRetirePending, false, 'the acknowledgement was retired in-frame');
  assert.equal(mounted, true, 'the select surface mounted in the same Render');
  assert.deepEqual(events, ['mount-select', `paint-text:${h.s.dialogue.rawText}`, 'paint-select'],
    'the same Render painted the prompt and the selection, never a bare room');
});
