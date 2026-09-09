/** S19-V01 — an UP/DOWN key on the opening tutorial question only moves the cursor row.
 *
 *  Native EventMgr_KeyPressed @0x4964c: the select arm @0x496c8-@0x49724 changes the selection
 *  cursor and the cursor effect (the first-row arm @0x49848-@0x49860 starts the timer only);
 *  neither calls tickTextBox, setCurLineLength or Render. EventMgr_tickTextBox @0x48384 runs from
 *  the frame-driven EventMgr_tickMovie select arm @0x4a0a8-@0x4a0b4 (setCurLineLength only at
 *  @0x483b8/@0x483d0), i.e. once per timer callback. The prompt therefore reveals the same amount
 *  per timer frame no matter how many keys arrive in between. The port's key leg repainted the
 *  room and prompt (rop3WaitKeySync -> rop3PaintRoomAndDialogue) and every such paint stepped the
 *  typewriter one frame.
 *
 *  Drive: the real src/app.js on the fake-DOM host: New Game, the shipped opening walked by native
 *  input to scene 0 / F1 pc585 op90 (text 101, rows 102/103), then arrow keys while it types.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3Host, startRoP3NewGame } from './helpers/rop3-host-boot.js';
import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';

const ctx = await bootRoP3Host();
const { canvas, ds, flushFrames, key, press } = ctx;
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const typed = () => {
  const m = /^(\d+):(typing|full)$/.exec(ds().rop3DialogueReveal ?? '');
  return m ? { n: Number(m[1]), state: m[2] } : null;
};

await startRoP3NewGame(ctx);
await flushFrames(4);
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 0, maxFrames: 8000,
  until: (d) => d.rop3State === 'wait:select',
});

test('S19-V01: arrow keys move the row but do not step the prompt typewriter between timer frames', async () => {
  assert.equal(ds().rop3State, 'wait:select');
  assert.equal(ds().rop3Map, '0', 'the opening scene 0 question');
  await flushFrames(3); // the box's first Render is untyped; from then on one glyph step per timer frame
  await settle(60);
  const t0 = typed();
  assert.ok(t0 && t0.state === 'typing', `the prompt is still typing (${ds().rop3DialogueReveal})`);

  const sel0 = ds().rop3SelectSel;
  key('2'); // DOWN
  await settle(80);
  const afterDown = typed();
  assert.notEqual(ds().rop3SelectSel, sel0, 'the key moved the selected row');
  assert.equal(afterDown.n, t0.n, 'EventMgr_KeyPressed @0x496c8-@0x49724 never runs tickTextBox: no extra glyph');
  key('8'); // UP
  await settle(80);
  key('2');
  await settle(80);
  assert.equal(typed().n, t0.n, 'three keys between two timer callbacks reveal nothing');
  assert.equal(ds().rop3HostError, undefined);

  // The next timer callback (EventMgr_tickMovie select arm) steps the prompt exactly once. The pump may skip a
  // rAF slice while an earlier async paint still runs (a loaded machine): deliver rAFs until one frame landed.
  let t1 = typed();
  for (let f = 0; f < 12 && t1.n === t0.n; f += 1) {
    await flushFrames(1);
    for (let w = 0; w < 100 && typed().n === t0.n; w += 1) await settle(10);
    t1 = typed();
  }
  assert.ok(t1.n > t0.n, 'the scheduled frame advances the typewriter');
  assert.ok(t1.n - t0.n <= 3, `once per timer frame (revealed ${t1.n - t0.n})`);
});
