/** [P3-S21-V01] A counted textbox that closes itself draws the following
 *  delay's room in the SAME frame and leaves no stale textbox image.
 *
 *  Native: EventMgr_tickMovie @0x49d48 op48/54/55 arm @0x49f18 checks the manual
 *  hold, ticks the revealed text @0x49f34 and decrements the counted dwell
 *  @0x49f54-@0x49f60; at zero it calls EventMgr_initTextBox @0x48b8c, which
 *  writes textId -1 @0x48bb4 and clears the text length @0x48bbc, and
 *  EventMgr_tickEvent @0x4bf08-@0x4bf74 resumes the script in this same Render.
 *  EventMgr_Render @0x4bfe4 remains active in the following delay, clears the
 *  framebuffer @0x4c07c and draws Map_drawMap @0x4c294; isTalkState @0x417a4
 *  reads the now-negative textId, so no textbox is drawn.
 *
 *  The test drives the production rop3Pump of src/app.js over the shipped
 *  scene-0 opening (op48 text 13, dwell 20 at VFS byte 3715239, followed by
 *  op13 delay 10).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { sliceHost, driveSession } from './helpers/rop3-s21-r2-host.js';

test('S21-V01: the counted-dialogue closing frame paints the next delay room without the box', async () => {
  const h = await sliceHost({ scene: 0 });
  const s = h.s;
  // Pixel output is abstracted: the typewriter counts as fully revealed.
  s.dialogueRevealProbe = () => true;
  s.dialogueRevealStep = () => {};
  driveSession(s, (x) => x.wait === 'dialogue' && Number.isInteger(x.dialogue?.dwell));
  let ts = 1000;
  let closing = null;
  for (let i = 0; i < 80 && closing === null; i += 1) {
    ts += 50;
    const before = { room: h.log.room, text: h.log.dialogue.length };
    const waitBefore = s.wait;
    await h.pump(ts);
    if (waitBefore === 'dialogue' && s.wait !== 'dialogue') {
      closing = {
        waitAfter: s.wait,
        room: h.log.room - before.room,
        text: h.log.dialogue.length - before.text,
      };
    }
  }
  assert.ok(closing, 'the real scene-0 opening reaches and closes a counted box');
  assert.equal(closing.waitAfter, 'delay', 'the next instruction is the op13 delay');
  assert.equal(closing.room, 1,
    'EventMgr_Render draws the following delay room on the closing frame (@0x4c294)');
  assert.equal(closing.text, 0, 'the closed textbox is not drawn again (@0x417a4 isTalkState)');
});
