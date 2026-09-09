// P6-TQ: the timing quick-time widget a player times a touch against
// (QTEElementTiming::__Draw @0x1fbcf0 / __Init @0x1fbfb0, THEATER blob) and
// its agreement with the judge (createRoP6QteModel, render/rop6/qte.js):
// the painted marker is inside the painted window exactly when the model's
// window flag is set, on every tick of every shipped op137 row — so a press
// the player lands on the drawn window wins, and one off it loses.
// Record: .analysis/rop6/audit/TQ1-timing-touch.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../src/game/rop6/script.js';
import { createRoP6QteModel, roP6QteSpec, ROP6_QTE_VERDICT } from '../src/render/rop6/qte.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import {
  ROP6_TIMING_ART,
  ROP6_TIMING_LAYOUT_SRC,
  planRoP6TimingWidget,
  roP6TimingLayout,
  roP6TimingWindowAlpha,
  stepRoP6TimingAnim,
} from '../src/render/rop6/timing-paint.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STAGED = path.join(ROOT, 'public', 'assets6');

async function timingRows() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const rows = [];
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) for (const cmd of b.commands) if (cmd.op === 137) rows.push({ block: b.id, spec: roP6QteSpec(137, cmd.args) });
  }
  return rows;
}

const DESIGN = { cx: 640, cy: 384, surfaceW: 1280, surfaceH: 768 };
const paintedInside = (plan) => plan.marker.x >= plan.window.x && plan.marker.x <= plan.window.x + plan.window.w;
const roles = (plan) => plan.ops.map((o) => o.role);

test('P6-TQ layout: __Init @0x1fbfb0 scalars at scale 100 (the 1280x768 design frame)', () => {
  const L = roP6TimingLayout(1280, 100);
  // trunc(k·100/100 + 0.5): `vcvt.s32.f32` op bit 7 = 1 = round toward zero (@0x1fc062..@0x1fc11a, V-TQ fix):
  // 1000.5 -> 1000, 184.5 -> 184, 15.5 -> 15, 425.5 -> 425, 136.5 -> 136, 300.5 -> 300.
  assert.deepEqual(L, { viewW: 1280, scale: 100, bound: 1000, x0: 140, cx: 640, barY: 184, windowH: 15, promptY: 425, highlightY: 136, resultY: 300 });
  assert.deepEqual({ ...ROP6_TIMING_LAYOUT_SRC }, { bound: 1000, barY: 184, windowH: 15, promptY: 425, highlightY: 136, resultY: 300, fadeFrames: 10 });
  // A 5:3 phone frame at the two-stage UI scale keeps the same shape (x0 = (W - bound) >> 1).
  const P = roP6TimingLayout(390, 32);
  assert.equal(P.bound, 320);
  assert.equal(P.x0, 35);
  assert.equal(roP6TimingLayout(1280, Number.NaN), null, 'no scale, no layout');
});

test('P6-TQ window fade: DeltaFrame +0x17c Init(0,100,10) — 10% per draw, opaque from the 10th', () => {
  assert.deepEqual([0, 1, 2, 5, 9, 10, 11, 60].map(roP6TimingWindowAlpha), [0, 10, 20, 50, 90, 100, 100, 100]);
});

test('P6-TQ art: every set-225 role resolves in the staged sprite set (ChangeAction cap @0x1f4200 = dataCount)', () => {
  const u8 = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${ROP6_TIMING_ART.set}.bin`)));
  const set = parseRoP6SpriteSet(u8, ROP6_TIMING_ART.set);
  assert.equal(set.header.setNo, 225);
  assert.equal(set.spriteDatas.length, 27, 'dataCount [set+0x32]');
  const idx = [ROP6_TIMING_ART.marker, ROP6_TIMING_ART.highlight, ROP6_TIMING_ART.markerWin, ROP6_TIMING_ART.markerLose];
  for (const k of ['banner', 'bar', 'track', 'promptOut', 'promptIn', 'success', 'fail']) idx.push(...Object.values(ROP6_TIMING_ART[k]));
  for (const i of idx) assert.ok(i >= 0 && i < set.spriteDatas.length && set.spriteDatas[i].cuts.length > 0, `data ${i} is a real action`);
  assert.equal(set.spriteDatas[ROP6_TIMING_ART.marker].cuts.length, 4, 'marker loops 4 cuts');
  assert.equal(set.spriteDatas[ROP6_TIMING_ART.banner.loop].cuts.length, 12, 'banner loop 12 cuts');
  // The bar art spans the 1000-unit bound: the track image sits at dx -500 (exactly the
  // bound, centred on W/2), the backing bar at dx -510 (10 units of frame each side).
  const barFrame = set.frames[set.spriteDatas[ROP6_TIMING_ART.bar.loop].cuts[0].frameIdx ?? set.spriteDatas[ROP6_TIMING_ART.bar.loop].cuts[0].frame];
  const trackFrame = set.frames[set.spriteDatas[ROP6_TIMING_ART.track.loop].cuts[0].frameIdx ?? set.spriteDatas[ROP6_TIMING_ART.track.loop].cuts[0].frame];
  assert.equal(barFrame.parts[0].dx, -510);
  assert.equal(trackFrame.parts[0].dx, -500);
  // The loop stepper advances one cut per draw and wraps (Draw(pt,1) + ToNextCut state 1).
  let a = null;
  const seen = [];
  for (let i = 0; i < 9; i += 1) { a = stepRoP6TimingAnim(set, ROP6_TIMING_ART.marker, a); seen.push(a.cutIdx); }
  assert.deepEqual(seen, [1, 2, 3, 0, 1, 2, 3, 0, 1]);
});

test('P6-TQ plan: 5133 (the 5017 fork) — __Draw order, window rect, marker, highlight only in the window', async () => {
  const row = (await timingRows()).find((r) => r.block === 5133);
  assert.ok(row, 'block 5133 ships op137');
  assert.deepEqual([row.spec.stepSrc, row.spec.startSrc, row.spec.spanSrc, row.spec.win, row.spec.lose], [30, 300, 400, 19, 120]);
  const m = createRoP6QteModel(row.spec, { ...DESIGN });
  m.tick(null); // appear -> current
  assert.equal(planRoP6TimingWidget(m.state), null, 'the window resolves on the first CURRENT tick — nothing to paint before it');
  m.tick(null); // first CURRENT tick: window resolved, marker at one step
  let plan = planRoP6TimingWidget(m.state, { draws: 1 });
  assert.deepEqual(roles(plan), ['bar', 'window', 'track', 'marker', 'prompt', 'banner'], 'out of the window: no highlight');
  assert.deepEqual(plan.ops[1].rect, { x: 440, y: 177, w: 400, h: 15 }, 'window = {start+x0, barY-(h>>1), span, h}');
  assert.equal(plan.ops[1].argb, 0xffd9e7ed);
  assert.equal(plan.ops[1].alpha, 10);
  assert.equal(plan.ops.find((o) => o.role === 'prompt').data, ROP6_TIMING_ART.promptOut.loop);
  while (!m.state.inWindow) m.tick(null);
  plan = planRoP6TimingWidget(m.state, { draws: 30 });
  assert.equal(m.state.pos, 300);
  assert.deepEqual(roles(plan), ['bar', 'window', 'track', 'marker', 'highlight', 'prompt', 'banner']);
  assert.equal(plan.marker.x, 440, 'marker at pos + x0');
  assert.deepEqual(plan.ops.find((o) => o.role === 'highlight'), { op: 'sprite', role: 'highlight', set: 225, data: 6, cut: 0, x: 440, y: 136 });
  assert.equal(plan.ops.find((o) => o.role === 'prompt').data, ROP6_TIMING_ART.promptIn.loop);
  assert.equal(plan.ops[1].alpha, 100);
  // The finger lands on what it saw: press now -> WIN (19 -> band 5019).
  m.tick({ press: true, x: 0, y: 0 });
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.win);
});

test('P6-TQ plan agrees with the judge on every tick of all 23 shipped rows (design surface)', async () => {
  const rows = await timingRows();
  assert.equal(rows.length, 23, 'op137 ships 23 rows');
  for (const { block, spec } of rows) {
    const m = createRoP6QteModel(spec, { ...DESIGN });
    let insideTicks = 0;
    for (let t = 0; t < 400; t += 1) {
      m.tick(null);
      const plan = planRoP6TimingWidget(m.state, { draws: t + 1 });
      if (!plan) { assert.ok(t < 2, `block ${block}: the window resolves by the first CURRENT tick`); continue; }
      assert.equal(paintedInside(plan), m.state.inWindow, `block ${block} tick ${t}: painted marker inside the painted window == window flag (pos ${m.state.pos})`);
      assert.equal(plan.ops.some((o) => o.role === 'highlight'), m.state.inWindow, `block ${block} tick ${t}: highlight iff in window`);
      if (m.state.inWindow) insideTicks += 1;
    }
    assert.ok(insideTicks > 0, `block ${block}: the window is reachable`);
    // A press on a painted-inside frame wins; on a painted-outside frame it loses.
    const w = createRoP6QteModel(spec, { ...DESIGN });
    for (let t = 0; t < 400; t += 1) {
      w.tick(null);
      const plan = planRoP6TimingWidget(w.state);
      if (plan && paintedInside(plan)) break;
    }
    w.tick({ press: true, x: 0, y: 0 });
    assert.equal(w.verdict(), ROP6_QTE_VERDICT.win, `block ${block}: press on the drawn window wins`);
    const l = createRoP6QteModel(spec, { ...DESIGN });
    l.tick(null);
    l.tick(null);
    assert.equal(paintedInside(planRoP6TimingWidget(l.state)), false, `block ${block}: the marker starts left of the window`);
    l.tick({ press: true, x: 0, y: 0 });
    assert.equal(l.verdict(), ROP6_QTE_VERDICT.lose, `block ${block}: press off the drawn window loses`);
  }
});

test('P6-TQ plan maps a phone-surface model (scale 30; P6-QX: OLD 32 under round-half-even) onto the design bar by 1000/bound', async () => {
  const row = (await timingRows()).find((r) => r.block === 5133);
  const m = createRoP6QteModel(row.spec, { cx: 195, cy: 117, surfaceW: 390, surfaceH: 234 });
  m.tick(null);
  m.tick(null);
  // [p6-QX] every scalar truncates (THEATER __Init @0x1fbfb0, vcvt RZ @0x1fc062-@0x1fc11a) and so does the scale
  // itself (gm8 = trunc(30.97) = 30 @0x1923a8): OLD { bound: 320, step: 10, start: 96, span: 128 } at scale 32.
  assert.deepEqual(m.state.window, { bound: 300, step: 9, start: 90, span: 120 }, 'the model runs at the surface scale (roP6QteScaleFromSurface(390,234) = 30)');
  const plan = planRoP6TimingWidget(m.state);
  assert.deepEqual(plan.window, { x: 440, w: 400 }, 'the same design window as at scale 100');
  let disagree = 0;
  for (let t = 0; t < 200; t += 1) {
    m.tick(null);
    if (paintedInside(planRoP6TimingWidget(m.state)) !== m.state.inWindow) disagree += 1;
  }
  assert.equal(disagree, 0, '5133 at scale 30: painted and judged agree on every tick');
});

test('P6-TQ plan refuses an unresolved window (inert model, nothing to time against)', () => {
  const m = createRoP6QteModel({ kind: 'timing', stepSrc: 30, startSrc: 300, spanSrc: 400, win: 19, lose: 120 }, { cx: 0, cy: 0 });
  m.tick(null);
  m.tick(null);
  assert.equal(m.state.window, null);
  assert.equal(planRoP6TimingWidget(m.state), null);
});
