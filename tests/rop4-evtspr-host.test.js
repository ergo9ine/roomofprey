/** [P4-C29] The event sprites on the live page (startRoP4 on the DOM stub, B-S11): in the frames the event frame draws (an op64 cut-in)
 *  they are its PreRender's, over the cut-in picture (the app.js evtSprite sink after eventmgr.js drawCloseUp); in the other frames of the
 *  script (an op16 delay) the room surface's (boot.js). One native frame per hand-driven pump step (`surfaceTick(1)`; the page's own game
 *  pump is not started here).
 *
 *  The original under unicorn (B-S11 design §1.5): scene 163's free-roam room (camera view 18, 0, 324, 240), the chunk dispatched with
 *  CheckAndDoEvent(-1, 1) (op20 runs in the call). `20(29,0,1,4) 64(1,5)` draws sprite 29 action 0 frame k in fk at (180, 120) after the
 *  0x96 dim and df600_0 (f0's first leaf: df1520_0 child 1, 46 x 39 at (103, 31), anchor 0x12; 14 plain + 3 scaled leaves), then
 *  fill(360,0,40,240), fill(0,0,18,240), fill(342,0,20,240); the frame op18 runs draws nothing. `20(7,0,1,4) 16(3)` draws sprite 7
 *  frames 0, 1, 2 in f0, f1, f2 at (180, 120).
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
const evt = () => host().surfaces().evtSpr;
const pick = (e) => (e === null ? null : [e.layer, e.draws.map((d) => [d.slot, d.sprite, d.action, d.frame, d.x, d.y])]);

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
/** The script runs out: the event frame is down and the room idle. */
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
  assert.equal(evt(), null);
});

test('a cut-in: sprite 29 is drawn by the event frame OVER the picture from the op64 frame on, a frame further each native frame', async () => {
  park('141d000104' + '400105' + '12' + '1002'); // 20(29,0,1,4) 64(1,5) 18 16(2)
  host().surfaceTick(1); // f0: op64 parks; the frame fetches the picture and the sprite's containers (the pump holds meanwhile)
  await waitFor(() => canvas.dataset.rop4Event === 'cutin:64', 'the cut-in frame mounted', 5000);
  const e0 = host().surfaces().event;
  const pic = e0.ops.findIndex((o) => o.rec === 'df600_0');
  const spr = e0.ops.findIndex((o) => o.rec === 'df1520_0');
  assert.ok(pic >= 0 && spr > pic, 'DrawScreenEffect @0x8abfc comes after DrawCloseUp @0x8aad8');
  assert.deepEqual(e0.ops[spr], { op: 'region', rec: 'df1520_0', x: 103, y: 31, w: 46, h: 39, anchor: 0x12, argb: null }, 'the original\'s first leaf');
  assert.equal(e0.ops.filter((o) => o.rec === 'df1520_0').length, 14, 'f0: 14 plain leaves (the seam lists no scaled ones)');
  assert.deepEqual(pick(evt()), ['event', [[0, 29, 0, 0, 180, 120]]]);
  for (let f = 1; f <= 4; f += 1) {
    host().surfaceTick(1);
    assert.deepEqual(pick(evt()), ['event', [[0, 29, 0, f, 180, 120]]], `f${f}`);
  }
  host().surfaceTick(1); // f5: the count ends; op18 frees the slots in the same frame and the frame closes
  await waitFor(() => canvas.dataset.rop4Event === undefined && evt() === null, 'the frame closed, nothing drawn', 5000);
  await ended();
});

test('a delay: sprite 7 is painted on the room surface (no event frame), a frame further each native frame; op18 ends it', async () => {
  park('1407000104' + '1003' + '12' + '1002'); // 20(7,0,1,4) 16(3) 18 16(2)
  for (let f = 0; f <= 2; f += 1) {
    host().surfaceTick(1);
    await waitFor(() => evt()?.draws?.[0]?.frame === f, `f${f} painted`, 5000);
    assert.equal(canvas.dataset.rop4Event, undefined, 'no event frame during a delay');
    assert.deepEqual(pick(evt()), ['room', [[0, 7, 0, f, 180, 120]]]);
    assert.deepEqual([evt().painted, evt().fills, evt().missing, evt().unpainted], [true, 3, [], []]);
  }
  host().surfaceTick(1); // f3: op18
  await waitFor(() => evt() === null, 'FreeAllSpr: nothing drawn from its frame', 5000);
  await ended();
});
