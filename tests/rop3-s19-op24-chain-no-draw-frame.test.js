/** S19-26: the op24 nonbattle chain hand-off is an EventMgr no-draw frame.
 *
 * Native rule (libroomofprey3.arm32):
 *  - EventMgr_tickEvent @0x4bed4, opcode-0x18 (24) arm @0x4bf1c..@0x4bf44:
 *    initNewTemp (@0x49c08) + checkAndDoEvent(-1, [em+0xe]) (@0x4be10), then
 *    the ONLY value returned is the battle-text byte [em+0x74]
 *    (ldrb @0x4bf38, subs @0x4bf3c, movne #1 @0x4bf40). A successful
 *    NONbattle chain returns 0 even though its next text is already parked.
 *  - EventMgr_Render @0x4bfe4: `bl 0x4bed4` @0x4c024, `cmp r0,#0` @0x4c028,
 *    `beq 0x4c248` @0x4c02c — straight to the epilogue, before the clear,
 *    Map_drawMap, drawText, drawScreenEffect and the mosaic. The guest keeps
 *    the previous framebuffer for that one frame, and the draw-stepped room
 *    (scroll sprite, cover, particles) does not advance.
 *
 * The opening reaches that chain naturally: the tutorial YES answer ends
 * scene-0 function 1 with opcode24[1]; the NEXT EventMgr frame dispatches
 * scene-1 function 3 (opcode57) and parks its text. The test walks the shipped
 * script by player input and inspects the real canvas draw calls around that
 * hand-off frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3Host, startRoP3NewGame } from './helpers/rop3-host-boot.js';
import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';

const ctx = await bootRoP3Host();
const { canvas, ds, key, press, frameLog } = ctx;
const flushRec = (n) => ctx.flushFrames(n, { record: true });

await startRoP3NewGame(ctx);
await ctx.flushFrames(4);
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames: flushRec,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 0, maxFrames: 8000,
  until: (d) => d.rop3State === 'wait:select',
});
// The next natural yield -> dialogue transition after the tutorial choice is
// the op24 chain hand-off (the tutorial F1 ends in opcode24[1]).
frameLog.length = 0;
let sawSelect = false;
let handoff = -1;
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames: flushRec,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 0, maxFrames: 8000,
  until: () => {
    for (let i = 0; i < frameLog.length; i += 1) {
      const f = frameLog[i];
      if (f.state === 'wait:select') sawSelect = true;
      if (sawSelect && i > 0 && frameLog[i - 1].state === 'wait:yield' && f.state === 'wait:dialogue') {
        handoff = i;
        return true;
      }
    }
    return false;
  },
});

test('the tutorial-YES op24 chain hand-off happens on a naturally reached frame', () => {
  assert.ok(sawSelect, 'the walker answered the shipped tutorial choice');
  assert.ok(handoff > 0, 'a wait:yield -> wait:dialogue hand-off followed the choice');
  assert.equal(frameLog[handoff].state, 'wait:dialogue', 'the chained event parked its text wait');
  assert.ok(String(frameLog[handoff].dialogue ?? '').length > 0, 'the chained event text is published');
  assert.notEqual(frameLog[handoff].dialogue, frameLog[handoff - 1].dialogue, 'the hand-off started a NEW text');
  assert.equal(ds().rop3HostError, undefined, 'no host error on the chain frame');
});

test('S19-26 the chain frame emits NO draw (native EventMgr_Render @0x4c02c)', () => {
  assert.ok(frameLog[handoff - 1].drawCalls > 0,
    `the preceding event frame painted the canvas (${frameLog[handoff - 1].drawCalls} calls)`);
  assert.equal(frameLog[handoff].drawCalls, 0,
    'EventMgr_tickEvent returned 0 (nonbattle) and EventMgr_Render returned at @0x4c248: the previous framebuffer is kept');
});

test('S19-26 rendering resumes on the next EventMgr frame', async () => {
  await flushRec(2);
  const next = frameLog[handoff + 1];
  assert.ok(next, 'the next frame was recorded');
  assert.equal(next.state, 'wait:dialogue', 'the new textbox still owns the next frame');
  assert.ok(next.drawCalls > 0, `the next EventMgr frame paints again (${next.drawCalls} calls)`);
  assert.equal(ds().rop3HostError, undefined, 'no host error while rendering resumed');
});
