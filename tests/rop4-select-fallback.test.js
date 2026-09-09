/** Pack-4 choice box input on the live app host (startRoP4 on the DOM stub; P4-C12, P4-C13).
 *
 *  The original builds the box inside the script op (EventMgr::SetSelect @0x874e4): state 0, the opening animation (`str sl(0),[r3,#0x1c]`
 *  @0x87710 for ops 0x6a / 0x6b), and the cursor at -1 (`mvn r1,#0; bl Menu::SetCurSel` @0x87748-@0x8774c). A touch release answers only
 *  in state 1 and only the highlighted bar (EventMgr::onReleasedComponent: `cmp r7,#1` @0x865a4, `cmp r5,r0,asr #16; beq @0x8670c`
 *  @0x865b4-@0x865b8); a release on another bar highlights it (SE 0x66a, SetCurSel, @0x865bc-@0x865f8) and the box stays. Keys:
 *  EventMgr::KeyPressed @0x847c8 feeds only the QTE; the KeyReleased select arm (@0x862e0-@0x863b0) takes an OK key (GameFrame::IsOkKey
 *  @0x93dcc: 0x10 / 0x1000) in state 1 with a bar highlighted and tail-calls SetSelectOkKey @0x85990 (state 2 `str r1(2),[r2,#0x1c]`
 *  @0x859bc; switch (base << 2) + cursor := 1, @0x859e8-@0x85a0c); no key moves the cursor. The page runs that box on its event frame;
 *  before the frame is up nothing may answer the choice.
 *
 *  The choice is a crafted op107 [timer 0 (untimed), stimMode 0, question 1, options 2 / 3, group base 8] (the SetSelect operand order of
 *  GetFuncByteToken @0x874a4): answering bar k latches switch (8 << 2) + k.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootHost, settle, waitFor } from './helpers/rop4-host-stub.js';
import { idleSlotSeed } from './helpers/rop4-idle-seed.js';
import { resolveRoP4SelectSlot } from '../src/render/rop4/dialogue.js';

const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();
const host = () => env.host();

const SELECT = '6b000001020308';
const GROUP = 8;
const STRINGS = {
  count: 4,
  entries: [{ id: 1, text: 'Q', hex: '51' }, { id: 2, text: 'A', hex: '41' }, { id: 3, text: 'B', hex: '42' }, { id: 4, text: 'L', hex: '4c' }],
};
const craft = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex }] }, conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: STRINGS,
});
/** A crafted room whose entry chunk runs at once, from the frame a fresh room entry has (nothing queued, no park). No publish edge:
 *  the event frame is not asked for. */
function park(id, hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(id, craft(id, hex));
  s.loadMap(id);
}
/** The frame-clock waits between two ops belong to the pump: tick them until the player wait `wait`. */
function runTo(wait) {
  const s = boot().session;
  for (let i = 0; i < 200 && s.wait !== wait; i += 1) {
    if (s.wait !== null && s.wait !== 'yield' && s.wait !== 'delay') break;
    s.tick();
  }
  boot().syncSceneFromVm();
  assert.equal(s.wait, wait);
}
const results = (mark) => boot().session.effects.slice(mark).filter((e) => e?.type === 'selectResult').map((e) => [e.index, e.switchIndex]);
const box = () => host().surfaces().select;
const centre = (r) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
/** One finger: press, one native frame (GameImpl::update reads the latch), release, one frame. */
async function tap(x, y) {
  canvas.firePointer('pointerdown', x, y);
  host().surfaceTick(1);
  await settle(20);
  canvas.firePointer('pointerup', x, y);
  host().surfaceTick(1);
  await settle(20);
}
/** A key event through the document listeners in registration order (the pack-4 capture lane first, as the browser's capture phase);
 *  stopPropagation ends the walk. */
function key(type, k, code = k) {
  const ev = {
    type, key: k, code, repeat: false, target: null, stopped: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  for (const fn of [...(env.docListeners.get(type) ?? [])]) {
    if (ev.stopped) break;
    fn(ev);
  }
  return ev;
}
async function opened() {
  await waitFor(() => { host().surfaceTick(1); return box()?.state === 1; }, 'the box opened (state 0 -> 1 by its own animation)', 5000);
  return box();
}
/** The script ran out: the event frame closed and the resume tail published the crafted room (rop4EventResume closes the frame before
 *  its paint; its publish edge comes later and must not land on the next scenario's park). */
async function ended(scene) {
  await waitFor(() => canvas.dataset.rop4Event === undefined && canvas.dataset.rop4Scene === String(scene), 'the script ended and its tail published', 5000);
}
async function released(mark) {
  await waitFor(() => { host().surfaceTick(1); return boot().session.wait !== 'select'; }, 'the closing animation released the script', 5000);
  return results(mark);
}
/** A point inside row 0 of the old page-side band model (resolveRoP4SelectSlot, DrawSelect @0x85f54 pitch 31): the place the removed
 *  blind tap used to answer. */
function bandPoint(row) {
  for (let y = 8; y < 240; y += 2) if (resolveRoP4SelectSlot(0x6b, 200, y, 400, 240) === row) return { x: 200, y };
  return null;
}

test('Continue lands at room idle with no event frame up', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  assert.equal(canvas.dataset.rop4Event, undefined);
  assert.equal(host().surfaces().select, null);
});

test('a choice published while the line before it is still mounting gets its box once that mount settles (the dropped sync is replayed)', async () => {
  park(146, `49ff04${SELECT}`); // op73 (255, 4): SetTextBox(4) parks the line; op107 follows in the same chunk
  assert.equal(boot().session.wait, 'dialogue');
  host().syncSurfaces(); // the line's publish edge: rop4EventSync starts its mount and awaits the preparation
  // the line is answered while that mount is in flight (the legacy lane's tap): the script runs on into the choice
  boot().session.advanceDialogue();
  runTo('select');
  host().syncSurfaces(); // the choice's publish edge, while rop4EventSync is still busy with the line
  await waitFor(() => canvas.dataset.rop4Event === 'select:107', 'the choice box mounted after the stale line mount settled', 5000);
  const b = box();
  assert.equal(b.op, 0x6b);
  assert.equal(b.max, 2, 'op107 has two bars');
  assert.equal(b.cur, -1, 'SetSelect leaves the cursor at -1 (@0x87748-@0x8774c)');
});

test('on the open box a tap only highlights its bar; a second tap on the same bar answers it (onReleasedComponent @0x865b4-@0x865b8)', async () => {
  const mark = boot().session.effects.length;
  const b = await opened();
  assert.equal(b.cur, -1, 'nothing highlighted when the box opens');
  const p = centre(b.bars[0]);
  await tap(p.x, p.y);
  assert.deepEqual([box().state, box().cur], [1, 0], 'the first release highlights bar 0 (SetCurSel @0x865dc); the box stays open');
  assert.equal(boot().session.wait, 'select');
  assert.deepEqual(results(mark), [], 'nothing answered yet');
  await tap(p.x, p.y);
  assert.deepEqual(await released(mark), [[0, GROUP << 2]], 'the second release answers bar 0: switch (8 << 2) + 0 (SetSelectOkKey @0x859f0-@0x85a0c)');
  await ended(146);
});

test('a tap on a bar before the box is up never answers: the choice stays parked and the tap mounts the box (the ignored state-0 release)', async () => {
  park(147, SELECT);
  assert.equal(boot().session.wait, 'select');
  assert.equal(canvas.dataset.rop4Event, undefined, 'no publish edge: no event frame');
  const id = boot().session.select.id;
  const mark = boot().session.effects.length;
  const p = bandPoint(0);
  assert.ok(p, 'a point inside row 0 of the band model');
  await tap(p.x, p.y);
  assert.equal(boot().session.wait, 'select', 'the choice still waits');
  assert.equal(boot().session.select.id, id, 'the same box');
  assert.deepEqual(results(mark), [], 'no switch was written');
  assert.equal(canvas.dataset.rop4Tap, `${p.x},${p.y}:select-unmounted`);
  assert.equal(canvas.dataset.rop4TapDispatch, 'parked:select');
  await waitFor(() => canvas.dataset.rop4Event === 'select:107', 'the refused tap mounted the box', 5000);
  assert.equal(box().cur, -1, 'the box comes up with nothing highlighted');
});

test('on the open box the OK key answers on its RELEASE, and only a highlighted bar; the arrows move nothing (KeyReleased @0x86374-@0x863b0)', async () => {
  const mark = boot().session.effects.length;
  const b = await opened(); // the box the refused tap mounted
  key('keydown', 'Enter');
  key('keyup', 'Enter');
  host().surfaceTick(1);
  assert.deepEqual([box().state, box().cur], [1, -1], 'an OK release with nothing highlighted is ignored (GetCurSel == -1, @0x86398-@0x863a4)');
  key('keydown', 'ArrowDown');
  key('keyup', 'ArrowDown');
  host().surfaceTick(1);
  assert.equal(box().cur, -1, 'no key moves the cursor');
  assert.equal(canvas.dataset.rop4SelectCursor, undefined, 'no page-side cursor');
  const p = centre(b.bars[1]);
  await tap(p.x, p.y);
  assert.deepEqual([box().state, box().cur], [1, 1], 'a touch highlights bar 1');
  key('keydown', 'Enter');
  host().surfaceTick(1);
  assert.deepEqual([box().state, box().cur], [1, 1], 'the press does nothing (KeyPressed @0x847c8 feeds only the QTE)');
  assert.deepEqual(results(mark), []);
  key('keyup', 'Enter');
  assert.equal(box().state, 2, 'the release runs SetSelectOkKey: state 2 (`str r1(2),[r2,#0x1c]` @0x859bc)');
  assert.deepEqual(await released(mark), [[1, (GROUP << 2) + 1]], 'bar 1: switch (8 << 2) + 1');
  await ended(147);
});

test('keys before the box is up never answer: the arrows do nothing, the OK press is ignored, the OK release mounts the box', async () => {
  park(148, SELECT);
  assert.equal(boot().session.wait, 'select');
  assert.equal(canvas.dataset.rop4Event, undefined, 'no publish edge: no event frame');
  const id = boot().session.select.id;
  const mark = boot().session.effects.length;
  key('keydown', 'ArrowDown');
  key('keyup', 'ArrowDown');
  assert.equal(canvas.dataset.rop4SelectCursor, undefined, 'no page-side cursor (the old arrow navigation is gone)');
  const down = key('keydown', 'Enter');
  await settle(30);
  assert.equal(down.defaultPrevented, true, 'the page keeps the key');
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'key:Enter:mask0x10:select:press-ignored');
  assert.equal(boot().session.wait, 'select');
  assert.equal(boot().session.select.id, id);
  assert.deepEqual(results(mark), [], 'the press answers nothing (KeyPressed @0x847c8 has no select arm)');
  const up = key('keyup', 'Enter');
  assert.equal(up.defaultPrevented, true);
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:select:ok-ignored');
  assert.deepEqual(results(mark), [], 'the release finds no open box with a highlighted bar');
  await waitFor(() => canvas.dataset.rop4Event === 'select:107', 'the OK release mounted the box', 5000);
  assert.equal(box().cur, -1);
  // the room goes back to idle: highlight, then answer, by touch
  const b = await opened();
  const p = centre(b.bars[0]);
  await tap(p.x, p.y);
  await tap(p.x, p.y);
  assert.deepEqual(await released(mark), [[0, GROUP << 2]]);
  await ended(148);
});
