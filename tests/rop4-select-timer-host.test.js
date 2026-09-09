/** Pack-4 timed choice on the live app host (startRoP4 on the DOM stub; P4-C14, P4-C31).
 *
 *  The original's choice-box clock (EventMgr STimer; DrawSTimer @0x85a3c) is armed by SetSelect and paused at once (STimerPause(1)
 *  @0x875d4 / @0x876fc); only a highlighted bar starts it (DrawSelect @0x85f9c-@0x85fb4 -> STimerPause(0) @0x86104). A box nobody
 *  touched never runs out and never answers. Once a bar is highlighted the clock runs; when it reaches the limit while the box waits
 *  (state 1) DrawSTimer answers the bar highlighted then (@0x85b10-@0x85b28 -> SetSelectOkKey @0x85f10), like an OK release; moving
 *  the highlight does not restart it; ops 104 / 105 run the same clock without drawing it. The cursor can never go back to -1
 *  (Menu::SetCurSel @0xab6fc accepts every bar a release can name), so the original has no expiry with nothing highlighted. Nothing
 *  else paints a select clock (DrawSTimer's only caller is DrawSelect, bl @0x85fc0). Frame-exact against the original run under
 *  unicorn: tests/rop4-select-timer.test.js.
 *
 *  Crafted ops (operand order of GetFuncByteToken @0x874a4): op107 [timer 1 s, stimMode 1, question 1, options 2 / 3, group base 8],
 *  op105 [timer 1 s / 5 s, options 2 / 3, group base 8]; bar k latches switch (8 << 2) + k. The box runs on the page's clock (real
 *  time here), so the waits are wall-clock.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootHost, settle, waitFor } from './helpers/rop4-host-stub.js';
import { idleSlotSeed } from './helpers/rop4-idle-seed.js';

const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();
const host = () => env.host();

const LIMIT_MS = 1000;
const OP107 = '6b010101020308';
const OP105 = '6901020308';
const GROUP = 8;
const STRINGS = {
  count: 4,
  entries: [{ id: 1, text: 'Q', hex: '51' }, { id: 2, text: 'A', hex: '41' }, { id: 3, text: 'B', hex: '42' }, { id: 4, text: 'L', hex: '4c' }],
};
const craft = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex }] }, conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: STRINGS,
});
/** A crafted room whose entry chunk runs at once (no publish edge: the event frame is not asked for). */
function park(id, hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(id, craft(id, hex));
  s.loadMap(id);
}
const results = (mark) => boot().session.effects.slice(mark).filter((e) => e?.type === 'selectResult').map((e) => [e.index, e.switchIndex]);
const box = () => host().surfaces().select;
const centre = (r) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
/** One finger: press, one native frame, release, one native frame. */
async function tap(x, y) {
  canvas.firePointer('pointerdown', x, y);
  host().surfaceTick(1);
  await settle(20);
  canvas.firePointer('pointerup', x, y);
  host().surfaceTick(1);
  await settle(20);
}
/** Mount the parked choice's box (its publish edge) and let it open (state 0 -> 1 by its own animation). */
async function opened(op) {
  host().syncSurfaces();
  await waitFor(() => canvas.dataset.rop4Event === `select:${op}`, `the op${op} box mounted`, 5000);
  await waitFor(() => { host().surfaceTick(1); return box()?.state === 1; }, 'the box opened', 5000);
  return box();
}
/** Native frames about every 25 ms of wall clock until `pred` (returns the ms it took) or `ms` passed (returns null). */
async function pumpUntil(pred, ms) {
  const t0 = Date.now();
  for (;;) {
    host().surfaceTick(1);
    if (pred()) return Date.now() - t0;
    if (Date.now() - t0 > ms) return null;
    await settle(25);
  }
}
/** The closing animation released the script, the event frame closed and the resume tail published the crafted room. */
async function ended(scene) {
  await waitFor(() => { host().surfaceTick(1); return boot().session.wait !== 'select'; }, 'the closing animation released the script', 5000);
  await waitFor(() => canvas.dataset.rop4Event === undefined && canvas.dataset.rop4Scene === String(scene), 'the script ended and its tail published', 5000);
}

test('Continue lands at room idle with no event frame up', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  assert.equal(canvas.dataset.rop4Event, undefined);
  assert.equal(host().surfaces().select, null);
});

test('P4-C31: no countdown is painted while a timed choice waits without its box (the box is the only painter, bl @0x85fc0)', async () => {
  park(146, '6905020308'); // op105, 5 s: natively never a visible clock (variant 0)
  assert.equal(boot().session.wait, 'select');
  for (let i = 0; i < 3; i += 1) host().surfaceTick(1);
  canvas.firePointer('pointerdown', 200, 150);
  host().surfaceTick(1);
  canvas.firePointer('pointerup', 200, 150);
  await settle(40);
  assert.equal(canvas.dataset.rop4SelectTimer, undefined, 'no page-side countdown (the base painted a seconds digit here)');
  const b = await opened(105);
  assert.equal(canvas.dataset.rop4SelectTimer, undefined);
  assert.deepEqual(b.timer, { limit: 5000, acc: 0, paused: 1, variant: 0 }, 'the box: 5 s, paused, never drawn (104 / 105)');
  const mark = boot().session.effects.length;
  const p = centre(b.bars[0]);
  await tap(p.x, p.y);
  await tap(p.x, p.y);
  assert.deepEqual(results(mark), [[0, GROUP << 2]], 'answered by touch: highlight, then the highlighted bar');
  await ended(146);
});

test('an untouched timed box never starts its clock: past the limit it still waits with the cursor at -1 (STimerPause(1) @0x875d4)', async () => {
  park(147, OP107);
  const b = await opened(107);
  assert.deepEqual([b.cur, b.timer], [-1, { limit: LIMIT_MS, acc: 0, paused: 1, variant: 1 }], 'armed paused, run time 0');
  const mark = boot().session.effects.length;
  const t = await pumpUntil(() => boot().session.wait !== 'select', LIMIT_MS + 1200);
  assert.equal(t, null, 'never released');
  assert.deepEqual(results(mark), [], 'no answer');
  assert.deepEqual([box().state, box().cur, box().timer.paused, box().timer.acc], [1, -1, 1, 0], 'still waiting, the clock never ran');
});

test('the first highlight starts the clock; when it runs out the highlighted bar is answered (DrawSTimer @0x85f10)', async () => {
  const mark = boot().session.effects.length;
  const p = centre(box().bars[1]); // the box of the previous test
  await tap(p.x, p.y);
  assert.deepEqual([box().state, box().cur, box().timer.paused], [1, 1, 0], 'bar 1 highlighted, the clock runs (STimerPause(0) @0x86104)');
  assert.deepEqual(results(mark), [], 'a highlight never answers');
  const t = await pumpUntil(() => results(mark).length > 0, LIMIT_MS + 2000);
  assert.ok(t !== null && t >= LIMIT_MS - 100 && t <= LIMIT_MS + 1000, `answered when the clock ran out (${t} ms after the highlight)`);
  assert.deepEqual(results(mark), [[1, (GROUP << 2) + 1]], 'switch (8 << 2) + 1');
  await ended(147);
});

test('moving the highlight keeps the clock: the bar highlighted when it runs out is answered, a limit after the FIRST highlight', async () => {
  park(148, OP107);
  const b = await opened(107);
  const mark = boot().session.effects.length;
  const p1 = centre(b.bars[1]);
  await tap(p1.x, p1.y);
  const t0 = Date.now();
  await pumpUntil(() => false, LIMIT_MS / 2);
  const p0 = centre(b.bars[0]);
  await tap(p0.x, p0.y);
  assert.deepEqual([box().cur, box().timer.paused, results(mark)], [0, 0, []], 'bar 0 highlighted, the clock still running, no answer');
  await pumpUntil(() => results(mark).length > 0, LIMIT_MS + 2000);
  const t = Date.now() - t0;
  assert.ok(t >= LIMIT_MS - 100 && t < LIMIT_MS + 400, `answered a limit after the first highlight, not after the move (${t} ms)`);
  assert.deepEqual(results(mark), [[0, GROUP << 2]], 'switch (8 << 2) + 0');
  await ended(148);
});

test('op105 (quarrel page) runs the same clock without drawing it and answers the highlighted bar', async () => {
  park(149, OP105);
  const b = await opened(105);
  assert.deepEqual(b.timer, { limit: LIMIT_MS, acc: 0, paused: 1, variant: 0 });
  const mark = boot().session.effects.length;
  const p = centre(b.bars[0]);
  await tap(p.x, p.y);
  const t = await pumpUntil(() => results(mark).length > 0, LIMIT_MS + 2000);
  assert.ok(t !== null && t >= LIMIT_MS - 100 && t <= LIMIT_MS + 1000, `answered when the clock ran out (${t} ms)`);
  assert.deepEqual(results(mark), [[0, GROUP << 2]]);
  await ended(149);
});
