/** [P3-S21-07] A terminal the script enters is mounted and drawn in that frame.
 *
 *  Native: EventMgr_Render @0x4bfe4 runs tickEvent @0x4c024 and then reads the
 *  terminal flags on the SAME pass: gameover [em+0x503] @0x4c040-@0x4c048
 *  branches to drawGameOver @0x4c270 (EventMgr_loadGameOver @0x43914 set
 *  state/cell 0 at @0x4393c and that Render draws it), staff [em+0x5c9]
 *  @0x4c04c-@0x4c054 branches to drawStaff @0x4c264 (loadStaff @0x4637c sets
 *  active at @0x4639c; the same Render draws staff Y=397). No extra scheduled
 *  callback is needed to mount a terminal.
 *
 *  The test runs the production rop3Pump/rop3GameSlice of src/app.js over the
 *  shipped scene 112 entry, whose function 0 reaches op18(13) at offset 172
 *  (VFS byte offset 3830098) after a delay.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { sliceHost } from './helpers/rop3-s21-r2-host.js';

test('S21-07: the gameover entered by the event tick is mounted and painted in that frame', async () => {
  const events = [];
  const go = { mounted: false, freed: false };
  const h = await sliceHost({
    scene: 112,
    ctxExtra: {
      rop3Session: { gameoverId: () => 13 },
      refreshRoP3RoomAfterTerminal: async () => {},
      rop3Host: {
        saves: {}, audio: { poll() {}, handle() {}, suspend() {}, resume() {} },
        gameover: {
          status: () => ({ mounted: go.mounted, freed: go.freed, running: true }),
          mount() { events.push('mount'); go.mounted = true; return true; },
          unmount() { events.push('unmount'); go.mounted = false; },
          tick() { events.push('tick'); },
          paint() { events.push('paint'); },
          handlePointer() { return 'none'; },
        },
        credits: {
          status: () => ({ mounted: false, done: false, running: false }),
          mount() { return false; }, unmount() {}, tick() {}, paint() {}, handlePointer() { return 'none'; },
        },
      },
    },
    extraFunctions: ['ensureRoP3GameOverMount', 'ensureRoP3CreditsMount', 'rop3DrawTerminalFrame'],
  });
  const s = h.s;
  // The pixel typewriter is abstracted: every glyph run counts as revealed.
  s.dialogueRevealProbe = () => true;
  s.dialogueRevealStep = () => {};
  let ts = 1000;
  let entered = null;
  for (let i = 0; i < 600 && entered === null; i += 1) {
    ts += 50;
    events.length = 0;
    const before = s.wait;
    await h.pump(ts);
    if (s.wait !== before && (s.wait === 'gameover' || s.wait === 'credits')) {
      entered = { frame: i, from: before, events: [...events] };
    }
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) { try { s.advanceDialogue(); } catch { /* revealed */ } }
    else if (s.wait === 'popup' && s.popup !== null) s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
  }
  assert.ok(entered, 'the shipped scene 112 entry reaches op18');
  assert.deepEqual(entered.events, ['mount', 'tick', 'paint'],
    `EventMgr_Render draws the terminal it just entered (frame ${entered.frame}): ${entered.events}`);
  assert.equal(h.c.canvas.dataset.rop3State, 'gameover');
});
