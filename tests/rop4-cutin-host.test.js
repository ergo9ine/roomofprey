/** [P4-C30] The op64 cut-in on the live page (startRoP4 on the DOM stub, B-S09): the event frame draws the picture while the VM owns the
 *  park (vm-rop4 op 64 + tickCutin), one native frame per hand-driven pump step (`surfaceTick(1)`; the page's own game pump is not
 *  started here).
 *
 *  The original under unicorn (B-S09 design Appendix B): the shipped game booted to the free-roam room of scene 163 (the room this page
 *  continues into), the scene 6 F13 bytes `20(29,0,1,4) 64(1,5) 63(1,255,82) 18 73(2,83)` set with scene 6's strings and dispatched:
 *  op64 runs in f0; f0..f4 each draw the 0x96 dim over the playfield (0, 0, 360, 240) and df600_0 (240 x 240) at (180, 120), anchor
 *  0x12 (@0x8aa98, @0x83be4), +0x35c 5..1; in f5 the count ends (FreeCloseImage @0x87268) and op63 draws the same picture under its
 *  line. A skip key (or the TALK page's skip button) released before f2 ends it in f2 (MovieSkip -> InitTextBox; op63 bypassed, op18
 *  parks). An OK key or a tap on the playfield during the count changes nothing. A key hold 64(1,1) let go before f4 releases in f4.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.ImageData ??= class {
  constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
};
// one `surfaceTick(1)` = one native frame: the page's own game pump interval would add frames between the steps
const nativeSetInterval = globalThis.setInterval;
globalThis.setInterval = (fn, ms, ...rest) => (String(fn).includes('rop4SurfaceTick')
  ? { ref() { return this; }, unref() { return this; } }
  : nativeSetInterval(fn, ms, ...rest));
const { bootHost, waitFor, ROOT } = await import('./helpers/rop4-host-stub.js');
const { idleSlotSeed } = await import('./helpers/rop4-idle-seed.js');

const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();
const host = () => env.host();
const S6 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'scenario.json'), 'utf8')).scenes.find((s) => s.id === 6);
// the scene 163 room's view (Scene::InitVar @0xa7a04: a 324 x 240 map on the 360 x 240 playfield), as tests/rop4-parity-dialogue.test.js
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };
const DIM = { op: 'fillA', rec: null, x: 0, y: 0, w: 360, h: 240, anchor: null, argb: 0x96000000 };
const PICTURE = { op: 'region', rec: 'df600_0', x: 180, y: 120, w: 240, h: 240, anchor: 0x12, argb: null };
const C_SKIP = '141d000104' + '400105' + '3f01ff52' + '12';
const C_HOLD = '141d000104' + '400101' + '12';
const C_F13 = '141d000104' + '400105' + '3f01ff52';

/** The bytes on the live room of scene 163 (its map record, this chunk, scene 6's strings): the entry chunk runs at once, op20 parks. */
function park(hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(163, {
    ...s.mapsById.get(163),
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: S6.strings,
  });
  assert.equal(s.loadMap(163).wait, 'yield', 'the dispatch frame: op20');
}
function dispatchKey(type, k) {
  const ev = {
    type, key: k, code: k === '#' ? 'Digit3' : k, repeat: false, target: null, stopped: false, defaultPrevented: false,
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
const event = () => host().surfaces().event;
const shown = (e) => [e.ops.filter((o) => o.op === 'fillA' && o.argb === 0x96000000).length, e.ops.filter((o) => o.rec === 'df600_0').length];
const fxOf = (mark) => boot().session.effects.slice(mark)
  .filter((e) => ['cutinShow', 'cutinFree', 'dialogue', 'effectImage'].includes(e?.type))
  .map((e) => [e.type, e.opcode ?? null, e.via ?? null]);
async function mounted() {
  await waitFor(() => canvas.dataset.rop4Event === 'cutin:64', 'the cut-in frame mounted', 5000);
}
/** op18's frame, then the script end: the event frame is down and the room idle. */
async function ended() {
  await waitFor(() => { host().surfaceTick(1); return canvas.dataset.rop4Event === undefined && boot().session.wait === null; }, 'the script ended', 5000);
}

test('setup: Continue lands at room idle in scene 163 (the room the original was run on)', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => {
    if (canvas.dataset.rop4Phase === 'game') host()?.surfaceTick(1);
    return canvas.dataset.rop4Phase === 'game' && boot()?.session?.wait === null;
  }, 'room idle', 20000);
  assert.equal(boot().session.mapId, 163);
  assert.equal(canvas.dataset.rop4Event, undefined);
});

test('a counted cut-in ignores the OK key and a tap on the playfield; the skip key ends it at once and op63 is skipped (MovieSkip)', async () => {
  park(C_SKIP);
  host().surfaceTick(1); // f0: op64 parks
  assert.deepEqual([boot().session.wait, boot().session.cutin.left], ['cutin', 5]);
  await mounted();
  host().surfaceTick(1); // f1
  assert.deepEqual([event().op, event().lock, ...shown(event())], [64, 4, 1, 1]);
  const okUp = dispatchKey('keyup', 'Enter');
  assert.equal(okUp.defaultPrevented, true);
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:cutin:ignored');
  canvas.firePointer('pointerdown', 200, 120);
  host().surfaceTick(1); // f2
  canvas.firePointer('pointerup', 200, 120);
  host().surfaceTick(1); // f3: the frame's Touch_Proc -> KeyReleased(0x10): nothing on a counted cut-in
  assert.deepEqual([boot().session.wait, boot().session.cutin.left, boot().session.cutin.flag], ['cutin', 2, 0], 'the count runs on');
  const mark = boot().session.effects.length;
  dispatchKey('keyup', '#');
  await waitFor(() => canvas.dataset.rop4Event === undefined, 'the frame closed', 5000);
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'MovieSkip'], ['dialogue', 63, 'skip'], ['effectImage', 18, 'FreeAllSpr']]);
  await waitFor(() => String(canvas.dataset.rop4SoftkeyTap).endsWith(':released-cutin'), 'the skip lane published', 5000);
  await ended();
});

test('a key hold (64(1,1)) waits for the OK key; its release lets go and the next frame ends it (@0x86454 -> @0x86db0 -> @0x87268)', async () => {
  park(C_HOLD);
  host().surfaceTick(1);
  await mounted();
  for (let f = 1; f <= 3; f += 1) host().surfaceTick(1);
  assert.deepEqual([boot().session.wait, boot().session.cutin.flag, boot().session.cutin.left], ['cutin', 1, 0], 'held');
  assert.deepEqual([event().op, event().lock, event().flag, ...shown(event())], [64, 0, 1, 1, 1]);
  dispatchKey('keyup', 'Enter');
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:cutin:hold-released');
  assert.equal(boot().session.cutin.flag, 0);
  const mark = boot().session.effects.length;
  host().surfaceTick(1); // the release frame: +0x35c 0 -> -1, FreeCloseImage, op18 parks
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'FreeCloseImage'], ['effectImage', 18, 'FreeAllSpr']]);
  assert.equal(canvas.dataset.rop4Event, undefined, 'op18 is not a frame op: the frame closes in the release frame');
  await ended();
});

test('the TALK page\'s skip button ends a counted cut-in the same way (onReleasedComponent @0x86698 -> KeyReleased(0x40000))', async () => {
  park(C_SKIP);
  host().surfaceTick(1);
  await mounted();
  host().surfaceTick(1);
  const mark = boot().session.effects.length;
  canvas.firePointer('pointerdown', 381, 223);
  host().surfaceTick(1);
  canvas.firePointer('pointerup', 381, 223);
  host().surfaceTick(1); // the frame's Process takes the release before this frame's TickMovie ([A-01]: the skip lands in this frame)
  await waitFor(() => canvas.dataset.rop4Event === undefined, 'the frame closed', 5000);
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'MovieSkip'], ['dialogue', 63, 'skip'], ['effectImage', 18, 'FreeAllSpr']]);
  await ended();
});

test('[A-01] a skip-button release latched before the expiry frame (+0x35c 1) is consumed before that frame\'s TickMovie: MovieSkip, op63 bypassed', async () => {
  // Native order (full game under unicorn, audit A-01): GameImpl::update @0x9969c dispatches the touch latches (virtual [vt+0x48]
  // @0x996ec) before SDKCanvas::paint -> EventMgr::PreRender `bl TickEvent` @0x8a958 -> TickMovie. A press before f4 and a release
  // before f5 over 64(1,5) therefore raises +0x7c5 (onReleasedComponent @0x86698 -> KeyReleased(0x40000)) while +0x35c is still 1:
  // f5 is MovieSkip(64) @0x86a78 -> op18, no picture, op63 bypassed - not the counted FreeCloseImage end with op63 shown.
  park(C_SKIP);
  host().surfaceTick(1); // f0: op64 parks
  await mounted();
  host().surfaceTick(1); // +0x35c 4
  host().surfaceTick(1); // 3
  host().surfaceTick(1); // 2
  assert.equal(boot().session.cutin.left, 2);
  canvas.firePointer('pointerdown', 381, 223);
  host().surfaceTick(1); // the press is taken; +0x35c 1
  assert.deepEqual([boot().session.wait, boot().session.cutin.left], ['cutin', 1]);
  canvas.firePointer('pointerup', 381, 223);
  const mark = boot().session.effects.length;
  host().surfaceTick(1); // the expiry frame: the release must reach this frame's TickMovie, not the next mount
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'MovieSkip'], ['dialogue', 63, 'skip'], ['effectImage', 18, 'FreeAllSpr']]);
  assert.equal(boot().session.wait, 'yield', 'op18 parks; op63 was bypassed, not shown');
  assert.equal(canvas.dataset.rop4Event, undefined, 'the frame closes in the skip frame');
  await ended();
});

test('[A-01] a tap letting a key hold go releases in the same frame whose update takes it (Touch_Proc before TickMovie-64)', async () => {
  // Native (audit A-01 secondary run): the playfield tap's release reaches KeyReleased(0x10) in GameImpl::update, so +0x358 clears
  // (@0x86454) before that frame's TickMovie-64 counts +0x35c 0 -> -1 and releases (@0x86db0-@0x86dc0 -> @0x87268): one frame, not two.
  park(C_HOLD);
  host().surfaceTick(1);
  await mounted();
  host().surfaceTick(1);
  assert.deepEqual([boot().session.wait, boot().session.cutin.flag, boot().session.cutin.left], ['cutin', 1, 0], 'held');
  canvas.firePointer('pointerdown', 200, 120);
  host().surfaceTick(1); // the press is taken; still held
  assert.equal(boot().session.wait, 'cutin');
  canvas.firePointer('pointerup', 200, 120);
  const mark = boot().session.effects.length;
  host().surfaceTick(1); // the release frame itself ends the hold
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'FreeCloseImage'], ['effectImage', 18, 'FreeAllSpr']]);
  assert.equal(boot().session.wait, 'yield', 'op18 parks in the release frame');
  assert.equal(canvas.dataset.rop4Event, undefined);
  await ended();
});

test('a counted cut-in (64(1,5)) is drawn from the frame that runs op64 for its 5 frames, as the original, then op63 takes the picture over', async () => {
  park(C_F13);
  host().surfaceTick(1); // f0: op64 parks; the frame starts fetching the picture
  assert.deepEqual([boot().session.wait, boot().session.cutin.left, boot().session.cutin.image], ['cutin', 5, 1]);
  host().surfaceTick(1);
  host().surfaceTick(1);
  assert.equal(boot().session.cutin.left, 5, 'the picture is not up yet: the pump holds the frame (and the count)');
  await mounted();
  const e0 = event();
  assert.deepEqual([e0.kind, e0.released, e0.op, e0.lock, e0.flag, e0.image], ['cutin', false, 64, 5, 0, 'df600_0']);
  assert.deepEqual(Object.fromEntries(Object.keys(VIEW).map((k) => [k, e0.view[k]])), VIEW);
  assert.deepEqual(e0.ops.filter((o) => o.argb === 0x96000000), [DIM], 'PreRender @0x8aa98-@0x8aacc');
  assert.deepEqual(e0.ops.filter((o) => o.rec === 'df600_0'), [PICTURE], 'DrawCloseUp @0x83bdc');
  const seen = [];
  for (let f = 1; f <= 5; f += 1) {
    host().surfaceTick(1);
    const e = event();
    seen.push([boot().session.wait, e.kind, e.op, e.lock, ...shown(e)]);
  }
  assert.deepEqual(seen, [
    ['cutin', 'cutin', 64, 4, 1, 1],
    ['cutin', 'cutin', 64, 3, 1, 1],
    ['cutin', 'cutin', 64, 2, 1, 1],
    ['cutin', 'cutin', 64, 1, 1, 1],
    ['dialogue', 'cutin', -1, 0, 1, 1], // f5: ended (FreeCloseImage); the frame keeps its last picture until op63's box is up
  ]);
  await waitFor(() => canvas.dataset.rop4Event === 'dialogue:63', 'op63 mounted on the same frame', 5000);
  host().surfaceTick(1);
  const e6 = event();
  assert.deepEqual([e6.kind, e6.op, e6.image, ...shown(e6)], ['dialogue', 63, 'df600_0', 1, 1]);
  assert.deepEqual(e6.ops.filter((o) => o.rec === 'df600_0'), [PICTURE], 'op63 draws it in the same place');
});
