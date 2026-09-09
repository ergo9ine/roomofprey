/** S19-01 — the acquisition notice's arrow blinks on the shared MainFrame word, wrap included.
 *
 *  Native EventMgr_drawEvtPopup @0x42368 draws the notice arrow through EventMgr_drawDnArrow
 *  @0x42204 (@0x42508-@0x42528, at (lcdW-29, popupY+42)); that routine reads MainFrame_Get()
 *  (@0x42214/@0x4221c), computes the signed remainder of the word modulo 10 (@0x42220-@0x42238) and
 *  draws GUI children 0x11 and 0x12 only when it is <= 4 (@0x4223c / bgt @0x42244). The word is the
 *  one MainFrame_Process @0x6e4d8 steps every timer callback: @0x6e4e8 compares the OLD value with
 *  1000, @0x6e4ec-@0x6e4f0 stores old+1 and @0x6e4f8-@0x6e504 zeroes it when old > 1000, so it runs
 *  ... 999, 1000, 1001, 0, 1, 2 ...; setEvtPopup @0x42014 resets nothing. A notice held across the
 *  wrap therefore shows SEVEN consecutive arrow-on frames (counts 1000, 1001, 0, 1, 2, 3, 4), where a
 *  private modulo-10 counter can only ever show five. The port drove the arrow from an acquisition-only
 *  `% 10` counter (rop3SelectFrameNo).
 *
 *  Drive: the real src/app.js on the fake-DOM host: New Game, the tutorial declined by native input
 *  (scene 0 / F4 pc15 -> profile notice op102), then the held notice is painted for 1100 timer frames.
 *  The arrow is read from the canvas calls: GUI children blitted at (211, y) and (214, y).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3Host, startRoP3NewGame } from './helpers/rop3-host-boot.js';
import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';

const ctx = await bootRoP3Host();
const { canvas, ds, flushFrames, flushFramesFast, key, press } = ctx;

await startRoP3NewGame(ctx);
await flushFrames(4);
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 1, maxFrames: 8000, // decline the basic-controls tutorial
  until: (d) => d.rop3State === 'wait:popup',
});

test('S19-01: a notice held over the MainFrame wrap shows a seven-frame arrow-on interval', async () => {
  assert.equal(ds().rop3State, 'wait:popup', 'the profile notice (op102) owns the frame');
  const calls = canvas.context2d.calls;
  // One sample per COMPLETED timer callback. flushFramesFast awaits the promise rop3Pump returns
  // (rop3GameSlice: MainFrame_Process @0x6e4d8, then EventMgr_Render / drawDnArrow). A fixed 2 ms
  // delay samples the canvas before that paint lands and splits a five-frame blink.
  const on = [];
  for (let f = 0; f < 4000 && on.length < 1100; f += 1) {
    calls.length = 0; // the canvas call log is this test's own observation buffer
    const turns = await flushFramesFast(1);
    if (!calls.some(([name]) => name === 'drawImage')) continue;
    assert.equal(turns[0]?.completed, true, 'the painted frame waited for the timer callback render promise');
    const xs = new Map();
    for (const [name, args] of calls) {
      // S11-03 rasterizes GUI 0x11/0x12 with DM_DrawEffect blend mode 4 via putImageData(dst, x, y).
      if ((name !== 'putImageData' && name !== 'drawImage') || (args[1] !== 211 && args[1] !== 214)) continue;
      xs.set(args[2], (xs.get(args[2]) ?? new Set()).add(args[1]));
    }
    on.push([...xs.values()].some((set) => set.has(211) && set.has(214)));
  }
  assert.equal(on.length, 1100, 'collected 1100 painted frames');
  assert.equal(ds().rop3State, 'wait:popup', 'the notice was held throughout');
  assert.equal(ds().rop3HostError, undefined);
  assert.ok(on.some(Boolean) && on.some((v) => !v), 'the arrow blinks');

  // runs of consecutive arrow-on frames (a run touching either end of the window may be cut short)
  const runs = [];
  let run = 0;
  for (let i = 0; i < on.length; i += 1) {
    if (on[i]) run += 1;
    if ((!on[i] || i === on.length - 1) && run > 0) { runs.push({ len: run, end: i - (on[i] ? 0 : 1) }); run = 0; }
  }
  const inner = runs.slice(1, -1);
  assert.ok(inner.length > 100, 'about one blink per ten frames');
  const sevens = inner.filter((r) => r.len === 7);
  assert.equal(sevens.length, 1, `exactly one seven-frame interval (the 1001 -> 0 wrap): ${JSON.stringify(inner.filter((r) => r.len !== 5))}`);
  assert.ok(inner.filter((r) => r.len !== 5 && r.len !== 7).length === 0, 'every other blink is five frames');
});
