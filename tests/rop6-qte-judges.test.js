// P6-BA: the rush/release/timing judges a player must pass. Every shipped
// op135/op136/op137 command drives the model: correct player input wins,
// wrong input loses, and the verdict scripts match the command bytes.
//
// P6-QT (THEATER blob): the tab family (op141 Tab, op139+op140 TabRush chain)
// is judged by the DEVICE rule — a ring at x%,y% of the 1280x768 view, radius
// 75, touches ignored during its 11-frame APPEAR, a frame-count budget in the
// CURRENT state that TIMES OUT into a LOSE, an outside press that costs
// nothing, and a chain that loses at its end when any node failed. See the
// "P6-QT" tests at the bottom and .analysis/rop6/audit/QT1-tabrush.md.
//
// P6-QX (THEATER blob, .analysis/rop6/audit/QX1-qte-fidelity.md): every
// `+0.5 then vcvt.s32.f32` TRUNCATES (op bit 7 = 1, EEBD/EEFD 7AE7), rush and
// release are Timer elements with a real frame time limit (the op's first
// operand) and an 18-frame APPEAR, release polls the pressed finger every frame
// and its clock stands while the finger holds inside the circle, and the slide
// is a 3x3 checkpoint chain touched in key order, lost only by its timer. The
// round-9 pins that said otherwise are re-pinned below, old -> new, with the
// bytes that decide them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script, resolveRoP6Text } from '../src/game/rop6/script.js';
import {
  ROP6_QTE_ELEMENT_STATE,
  ROP6_QTE_FILL,
  ROP6_QTE_SLIDE,
  ROP6_QTE_TAB,
  ROP6_QTE_VERDICT,
  ROP6_QTE_WIDGET_SET,
  createRoP6QteModel,
  roP6QteFillRate,
  roP6QteFrameWidth,
  roP6QteRoundHalfEven,
  roP6QteScaleFromSurface,
  roP6QteScaleFromWidth,
  roP6QteScaled,
  roP6QteSlideGrid,
  roP6QteSpec,
  roP6QteTabCentre,
  roP6QteTimingScalars,
  roP6QteTrunc,
  roP6QteZoomFromSurface,
} from '../src/render/rop6/qte.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STAGED = path.join(ROOT, 'public', 'assets6');
const f32bits = (x) => {
  const b = new DataView(new ArrayBuffer(4));
  b.setFloat32(0, x);
  return b.getUint32(0).toString(16);
};

async function corpusRows(wantOps) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const rows = [];
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) {
      for (const cmd of b.commands) {
        if (wantOps.includes(cmd.op)) rows.push([c.index, b.id, cmd]);
      }
    }
  }
  return rows;
}

const s16at = (a, o) => { const v = a[o] | (a[o + 1] << 8); return v > 0x7fff ? v - 0x10000 : v; };
const u32at = (a, o) => (a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0;
const i32of = (v) => (v > 0x7fffffff ? v - 0x100000000 : v);

// The loop's live widget geometry, pinned to staged bytes by the test
// below: radius = 288>>1 = 144, widgetH = 288, surface 1280x768 (5:3,
// so the letterboxed frame is the full 1280 and the scale is 100).
const GEOM_FILL = { cx: 640, cy: 384, radius: 144, widgetH: 288, surfaceW: 1280, surfaceH: 768 };
const GEOM_TIMING = { cx: 640, cy: 384, radius: 144, surfaceW: 1280, surfaceH: 768 };

test('P6-BA settled scalars (re-pinned by P6-QX: vcvt.s32.f32 TRUNCATES): scale/height/rate replicate the engine float pipelines', () => {
  // The zoom percent: trunc(100·W/1280 + 0.5) (THEATER cGameManager::InitInstance @0x192364: 1280.0f @0x1923e8,
  // 0.5f @0x1923ec, `vcvt.s32.f32 s15, s15` = EEFD 7AE7 @0x1923a8, op bit 7 = 1 = round toward zero).
  assert.equal(roP6QteScaleFromWidth(1280), 100);
  assert.equal(roP6QteScaleFromWidth(0), 0);
  assert.equal(roP6QteScaleFromWidth(null), null);
  assert.equal(roP6QteScaleFromWidth(-3), null);
  // The +0x7c idiom trunc(scale·px/100 + 0.5) (THEATER rush @0x1f8b4c / release @0x1f89cc): odd pixels no longer
  // round up. OLD (round-half-even) -> NEW: 239 -> 240 became 239, 61 -> 62 became 61; 288.5 -> 288 either way.
  assert.equal(roP6QteScaled(288, 100), 288);
  assert.equal(roP6QteScaled(239, 100), 239);
  assert.equal(roP6QteScaled(61, 100), 61);
  assert.equal(roP6QteScaled(288, null), null);
  // The conversion itself: round toward zero, both signs (the round-half-even helper stays exported, not used).
  assert.equal(roP6QteTrunc(2.5), 2);
  assert.equal(roP6QteTrunc(3.5), 3);
  assert.equal(roP6QteTrunc(-1.5), -1);
  assert.ok(roP6QteTrunc(-0.5) === 0, 'trunc(-0.5) is (-)0');
  assert.equal(roP6QteTrunc(Number.NaN), 0, 'VCVT of a NaN is 0');
  assert.equal(roP6QteRoundHalfEven(2.5), 2);
  assert.equal(roP6QteRoundHalfEven(3.5), 4);
  // The fill rate: float(+0x7c)/float(+0x10) (THEATER @0x1f8bb0-@0x1f8bc6) — bit-identical to the engine vdiv.f32.
  assert.equal(f32bits(roP6QteFillRate(288, 30, 100)), '4119999a'); // 9.6f
  assert.equal(f32bits(roP6QteFillRate(288, 4, 100)), '42900000'); // 72.0f
  assert.equal(f32bits(roP6QteFillRate(288, 60, 100)), '4099999a'); // 4.8f
  assert.equal(roP6QteFillRate(null, 30, 100), null);
  assert.equal(roP6QteFillRate(288, 30, null), null);
  // The timing map (THEATER __Init @0x1fbfb0, every vcvt @0x1fc062-@0x1fc11a RZ): the clamp row is unchanged; the odd
  // step 15 (block 208602) no longer rounds up — OLD 16 -> NEW 15.
  assert.deepEqual(roP6QteTimingScalars(80, 800, 300, 100), { bound: 1000, step: 80, start: 700, span: 300 });
  assert.deepEqual(roP6QteTimingScalars(15, 750, 200, 100), { bound: 1000, step: 15, start: 750, span: 200 });
  assert.deepEqual(roP6QteTimingScalars(30, 300, 400, 100), { bound: 1000, step: 30, start: 300, span: 400 });
  assert.equal(roP6QteTimingScalars(30, 300, 400, null), null);
  // Widget sets: rush = 28, release = 27.
  assert.deepEqual(ROP6_QTE_WIDGET_SET, { rush: 28, release: 27, widgetFrame: 0 });
});

test('P6-BA/AV7 letterbox (re-pinned by P6-QX): gIFBSizeW = 5·min(w/5,h/3) (@0x13ed24), scale follows the frame — 5:3 vs 16:9', () => {
  assert.equal(roP6QteFrameWidth(1280, 768), 1280); // 5:3 -> full width
  assert.equal(roP6QteFrameWidth(1280, 720), 1200); // 16:9 -> letterboxed
  assert.equal(roP6QteFrameWidth(1920, 1080), 1800);
  assert.equal(roP6QteFrameWidth(1080, 2400), 1080);
  assert.equal(roP6QteFrameWidth(null, 768), null);
  assert.equal(roP6QteFrameWidth(1280, null), null);
  // Both stages truncate (THEATER): gm8 = trunc(100·W/1280.0f + 0.5f) @0x1923a8, then cflUi::ChangeUIZoomRate
  // @0x23f414: outside the eps deadband (0x3727c5ac @0x23f468) +0x98 = gm8/100.0f and +0x9c = trunc(0.5f + z·100.0f)
  // (`vmla` @0x23f452, EEBD 7AC7 @0x23f45a).
  assert.equal(roP6QteScaleFromSurface(1280, 768), 100); // the deadband keeps the ctor's 100
  assert.equal(roP6QteScaleFromSurface(1280, 720), 94);
  assert.equal(roP6QteScaleFromSurface(1920, 1080), 141, 'OLD 142 (half-even, then the second stage) -> NEW 141');
  assert.equal(roP6QteScaleFromSurface(1280, null), null);
  assert.equal(roP6QteScaleFromSurface(390, 234), 30, 'the phone canvas: OLD 32 -> NEW 30 (gm8 = trunc(30.97) = 30)');
  assert.equal(roP6QteScaleFromWidth(1210), 95, 'OLD 96 -> NEW 95 (gm8 trunc(95.03) = 95, z·100 = 95.0)');
  assert.equal(roP6QteScaleFromWidth(380), 30, 'OLD 31 -> NEW 30');
  assert.equal(roP6QteScaleFromWidth(1200), 94);
  // The zoom +0x98 rides with it (the slide radius and guide speed read it): 1.0 in the deadband, else gm8/100.
  assert.deepEqual(roP6QteZoomFromSurface(1280, 768), { scale: 100, zoom: 1, gm8: 100 });
  assert.equal(roP6QteZoomFromSurface(390, 234).zoom, Math.fround(0.3));
});

test('P6-BA widget frames: set-27/28 img0 are staged 288x288 bytes (the +0x74/+0x7c record)', async () => {
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))),
  });
  const rel0 = await loader.loadImage(27, 0);
  const rush0 = await loader.loadImage(28, 0);
  assert.equal(rel0.w, 288); assert.equal(rel0.h, 288);
  assert.equal(rush0.w, 288); assert.equal(rush0.h, 288);
});

/** P6-QX: a TAP between two frames = a down edge and an up edge (the pressed bit is clear again by the frame),
 *  then the frame that reads them (cflInputSingleTouchParser bits, QX1 §2). */
const tapFrame = (m, x, y) => { m.tick({ press: true, x, y }); m.tick({ lift: true, x, y }); m.tick(null); };
/** Run frames until the element is CURRENT (device state 0); returns the frame count. */
const toCurrent = (m) => { let g = 0; while (m.state.el !== ROP6_QTE_ELEMENT_STATE.current && g < 400) { m.tick(null); g += 1; } return m.state.frames; };
/** Idle frames until a verdict; returns the frame on which it became visible. */
const idleToVerdict = (m, cap = 4000) => { let g = 0; while (m.verdict() === 0 && g < cap) { m.tick(null); g += 1; } return m.state.frames; };

test('P6-QX rush/release art: set 28 / set 27, APPEAR 18, CURRENT 1, SUCCESS 17, FAIL 27 cuts from the staged bytes', () => {
  // __GetBaseSpriteInfo rush @0x1f7764 (set 0x1c; tbb @0x1f776c: CURRENT 5, APPEAR 4, SUCCESS 6, FAIL 7) and release
  // @0x1f7728 (set 0x1b: 1, 0, 2, 3); the phase length is GetCutCount of the motion (+0x2c @0x1f7b1e-@0x1f7b22).
  assert.deepEqual(ROP6_QTE_FILL.rush.motion, { current: 5, appear: 4, success: 6, fail: 7 });
  assert.deepEqual(ROP6_QTE_FILL.release.motion, { current: 1, appear: 0, success: 2, fail: 3 });
  for (const kind of ['rush', 'release']) {
    const set = ROP6_QTE_FILL[kind].set;
    const parsed = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${set}.bin`))), set);
    for (const phase of ['appear', 'current', 'success', 'fail']) {
      assert.equal(parsed.spriteDatas[ROP6_QTE_FILL[kind].motion[phase]].cutCount, ROP6_QTE_FILL.cuts[phase], `${kind} set ${set} ${phase}`);
    }
  }
  assert.deepEqual(ROP6_QTE_FILL.cuts, { appear: 18, current: 1, success: 17, fail: 27 });
});

test('P6-QX rush (re-pins P6-BA "no lose leg"): all 14 shipped rows — taps inside win within the time limit, an idle or missed rush TIMES OUT into LOSE', async () => {
  const rows = await corpusRows([135]);
  assert.equal(rows.length, 14);
  for (const [chunk, id, cmd] of rows) {
    const a = cmd.args;
    const spec = roP6QteSpec(135, a);
    assert.equal(spec.win, s16at(a, 4), `rush win @chunk${chunk}/${id}`);
    assert.equal(spec.lose, s16at(a, 6), `rush lose @chunk${chunk}/${id}`);
    assert.ok(spec.win >= 0 && spec.lose >= 0, `shipped ids non-negative @chunk${chunk}/${id}`);
    assert.equal(spec.rateDiv, Math.max(s16at(a, 2), 1));
    // THEATER handler @0x19bd42-@0x19bd56 -> Play_Rush @0x1ffc70 -> Rush C1 @0x1f8a6c -> Timer C1(1, A, B, sfx):
    // +8 = max(A,0) = the s16@8 operand is the time limit in CURRENT frames.
    assert.equal(spec.budget, Math.max(s16at(a, 0), 0));
    assert.equal(spec.windowTotal, spec.budget);
    assert.ok(spec.budget > 0, `every shipped rush has a time limit @chunk${chunk}/${id}`);
    // Correct play: one tap a frame from the first CURRENT frame wins.
    const m = createRoP6QteModel(spec, { ...GEOM_FILL });
    assert.equal(toCurrent(m), 19, '18 APPEAR frames, the 19th enters CURRENT (@0x1f7ce6-@0x1f7cea)');
    assert.equal(m.state.rate, roP6QteFillRate(288, spec.rateDiv, 100), `rate resolves @chunk${chunk}/${id}`);
    assert.equal(m.state.scale, 100);
    let taps = 0;
    while (m.state.el === ROP6_QTE_ELEMENT_STATE.current && taps < spec.budget) { tapFrame(m, 640, 384); taps += 1; }
    assert.equal(m.state.el, ROP6_QTE_ELEMENT_STATE.success, `earned taps reach SUCCESS @chunk${chunk}/${id} (${taps} taps, budget ${spec.budget})`);
    const judged = m.state.frames;
    assert.equal(idleToVerdict(m), judged + 18, 'SUCCESS plays 17 cuts, the verdict lands 18 frames after the judging frame');
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.win);
    // Wrong play: idleness times out — the LOSE verdict lands at frame 48 + budget (CURRENT from 19, armed on the
    // frame whose counter reaches the budget (19+B, @0x1f7e4e), FAIL judged on 20+B (@0x1f7e96), 27 FAIL cuts).
    const idle = createRoP6QteModel(spec, { ...GEOM_FILL });
    assert.equal(idleToVerdict(idle), 48 + spec.budget, `idle rush loses on frame 48+budget @chunk${chunk}/${id}`);
    assert.equal(idle.verdict(), ROP6_QTE_VERDICT.lose);
    assert.equal(idle.state.bar, 0);
    // Taps OUTSIDE the circle fill nothing and the clock runs out the same way.
    const miss = createRoP6QteModel(spec, { ...GEOM_FILL });
    toCurrent(miss);
    while (miss.verdict() === 0 && miss.state.frames < 2000) tapFrame(miss, 640 + 9000, 384);
    assert.equal(miss.verdict(), ROP6_QTE_VERDICT.lose, `outside taps lose @chunk${chunk}/${id}`);
    assert.equal(miss.state.frames, 48 + spec.budget);
    assert.equal(miss.state.bar, 0);
    assert.ok(miss.state.outside >= spec.budget - 1, 'every CURRENT tap was judged outside');
  }
  // The carry TRUNCATES (THEATER `vcvt.s32.f32` EEBD 7AE7 @0x1f81b8): block 372056 (a1 = 50, rate 5.76) carries 5 on
  // the first tap — OLD (round-half-even) 6 -> NEW 5.
  const row372056 = rows.find(([, id]) => id === 372056);
  assert.ok(row372056, 'chunk with block 372056 ships');
  const m372056 = createRoP6QteModel(roP6QteSpec(135, row372056[2].args), { ...GEOM_FILL });
  toCurrent(m372056);
  tapFrame(m372056, 640, 384);
  assert.equal(m372056.state.bar, 5, 'trunc(5.76) = 5');
  assert.equal(m372056.state.barF, Math.fround(Math.fround(5.76) - 5));
});

test('P6-QX rush timeline: APPEAR ignores taps, one tap a frame at most, the clock is checked BEFORE the bar (a fill on the arming frame still loses)', () => {
  const spec = { kind: 'rush', budget: 5, rateDiv: 4, win: 1, lose: 2 }; // rate 72: two taps fill
  // A tap during APPEAR is never read (Base::__UpdateProc_Appear @0x1f7cd0 reads no parser bit).
  const m0 = createRoP6QteModel(spec, { ...GEOM_FILL });
  for (let i = 0; i < 10; i += 1) tapFrame(m0, 640, 384);
  assert.equal(m0.state.bar, 0);
  assert.equal(m0.state.taps, 0);
  assert.equal(m0.state.el, ROP6_QTE_ELEMENT_STATE.appear);
  // Two downs queued between the same two frames are ONE down edge (status bit 0x40 @0x27b846).
  const m1 = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(m1);
  m1.tick({ press: true, x: 640, y: 384 }); m1.tick({ lift: true, x: 640, y: 384 });
  m1.tick({ press: true, x: 640, y: 384 }); m1.tick({ lift: true, x: 640, y: 384 });
  m1.tick(null);
  assert.equal(m1.state.bar, 72, 'one fill per frame');
  // Taps on frames 22 and 23 (counter 3, 4): the bar is full before the clock arms -> SUCCESS on 24, WIN on 42.
  const w = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(w); // frame 19
  w.tick(null); w.tick(null); // frames 20, 21
  tapFrame(w, 640, 384); tapFrame(w, 640, 384); // frames 22, 23
  assert.equal(w.state.bar, 100);
  w.tick(null); // frame 24: the bar check wins; the clock would arm only after it on this frame
  assert.equal(w.state.el, ROP6_QTE_ELEMENT_STATE.success);
  assert.equal(idleToVerdict(w), 42);
  assert.equal(w.verdict(), ROP6_QTE_VERDICT.win);
  // Taps on frames 23 and 24 (counter 4, 5): frame 24 arms the clock (budget 5 <= counter 5) AND fills the bar —
  // frame 25's Timer::__ResultCheck (asked first by Rush::__ResultCheck @0x1f7eb8) returns 2: FAIL despite bar 100.
  const l = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(l);
  l.tick(null); l.tick(null); l.tick(null); // frames 20-22
  tapFrame(l, 640, 384); tapFrame(l, 640, 384); // frames 23, 24
  assert.equal(l.state.bar, 100);
  assert.equal(l.state.armed, 1, 'armed on frame 24 (@0x1f7e4e)');
  l.tick(null); // frame 25
  assert.equal(l.state.el, ROP6_QTE_ELEMENT_STATE.fail);
  assert.equal(idleToVerdict(l), 25 + 28);
  assert.equal(l.verdict(), ROP6_QTE_VERDICT.lose);
  // The down point is +0x24, the LATEST down-or-move point of the frame: a down outside dragged inside before the
  // frame fills (TMove copies its point into +0x24, @0x27b7aa-@0x27b7b4).
  const mv = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(mv);
  mv.tick({ press: true, x: 0, y: 0 }); mv.tick({ move: true, x: 640, y: 384 }); mv.tick({ x: 640, y: 384 });
  assert.equal(mv.state.bar, 72);
  // A finger RESTING on the circle fills nothing: rush reads only the down edge (BeenTouchDown @0x1f8180).
  const rest = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(rest);
  for (let i = 0; i < 4; i += 1) rest.tick({ x: 640, y: 384 });
  assert.equal(rest.state.bar, 0);
});

test('P6-QX release (re-pins P6-BA "no lose leg"): all 16 shipped rows — a hold inside wins, an idle release TIMES OUT; the clock stands while the finger holds inside', async () => {
  const rows = await corpusRows([136]);
  assert.equal(rows.length, 16);
  for (const [chunk, id, cmd] of rows) {
    const a = cmd.args;
    const spec = roP6QteSpec(136, a);
    assert.equal(spec.win, s16at(a, 4), `release win @chunk${chunk}/${id}`);
    assert.equal(spec.lose, s16at(a, 6), `release lose @chunk${chunk}/${id}`);
    assert.ok(spec.win >= 0 && spec.lose >= 0, `shipped ids non-negative @chunk${chunk}/${id}`);
    assert.equal(spec.budget, Math.max(s16at(a, 0), 0));
    assert.ok(spec.budget > 0, `every shipped release has a time limit @chunk${chunk}/${id}`);
    // Correct play: the finger held inside from the first frame (IsTouchPressed polled every frame @0x1f800e-@0x1f801e).
    const m = createRoP6QteModel(spec, { ...GEOM_FILL });
    let guard = 0;
    while (m.verdict() === 0 && guard < 2000) { m.tick({ x: 640, y: 384 }); guard += 1; }
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.win, `sustained hold wins @chunk${chunk}/${id} (${guard} frames)`);
    assert.equal(m.state.counter, 1, 'the clock never moved while the finger held inside (@0x1f80b8-@0x1f80c8)');
    // Idleness times out: LOSE on frame 48 + budget.
    const idle = createRoP6QteModel(spec, { ...GEOM_FILL });
    assert.equal(idleToVerdict(idle), 48 + spec.budget, `idle release loses on frame 48+budget @chunk${chunk}/${id}`);
    assert.equal(idle.verdict(), ROP6_QTE_VERDICT.lose);
    // A finger held OUTSIDE the circle is no hold: the clock runs out on the same frame, the bar never fills.
    const out = createRoP6QteModel(spec, { ...GEOM_FILL });
    guard = 0;
    while (out.verdict() === 0 && guard < 2000) { out.tick({ x: 640 + 9000, y: 384 }); guard += 1; }
    assert.equal(out.verdict(), ROP6_QTE_VERDICT.lose);
    assert.equal(out.state.frames, 48 + spec.budget);
    assert.equal(out.state.bar, 0);
  }
  // Block 3103 (chunk 4, the @3016 wall): args (60,30,18,19,499). A hold wins and fires WIN leg 18.
  const wall = rows.find(([, id]) => id === 3103);
  assert.ok(wall, 'block 3103 ships');
  const [wChunk, , wCmd] = wall;
  assert.equal(wChunk, 4);
  const wSpec = roP6QteSpec(136, wCmd.args);
  assert.deepEqual([wSpec.budget, wSpec.rateDiv, wSpec.win, wSpec.lose, wSpec.sfx], [60, 30, 18, 19, 499]);
  // The clock stands for exactly the held frames: hold 3 frames (bar 28 < 100), then let go — the LOSE moves from
  // frame 108 (48+60) to 111. (Those 3 frames' fill drains away: acc -= 0.96 a frame, carried at <= -1.0f.)
  const st = createRoP6QteModel(wSpec, { ...GEOM_FILL });
  toCurrent(st);
  for (let i = 0; i < 3; i += 1) st.tick({ x: 640, y: 384 });
  assert.equal(st.state.bar, 28);
  assert.equal(st.state.held, 3);
  assert.equal(idleToVerdict(st), 108 + 3);
  assert.equal(st.verdict(), ROP6_QTE_VERDICT.lose);
  // Pressed, not tapped: a tap between frames leaves no pressed bit at the frame's poll — it fills nothing.
  const tp = createRoP6QteModel(wSpec, { ...GEOM_FILL });
  toCurrent(tp);
  for (let i = 0; i < 5; i += 1) tapFrame(tp, 640, 384);
  assert.equal(tp.state.bar, 0);
  assert.equal(tp.state.held, 0);
  // The drain carries only a WHOLE negative unit (`bls` @0x1f8042 -> @0x1f805e; -1.0f @0x1f8110) and truncates:
  // block 93027 (a1 = 60, rate 4.8): one hold -> bar 4 (OLD round-half-even 5); one pause -> acc 0.8-0.48 = 0.32,
  // no carry, bar 4 (OLD: RN(-0.68) = -1 -> 4 after 5); four pauses -> acc -1.12 carries -1 -> bar 3.
  const row93027 = rows.find(([, id]) => id === 93027);
  assert.ok(row93027, 'block 93027 ships');
  const dm = createRoP6QteModel(roP6QteSpec(136, row93027[2].args), { ...GEOM_FILL });
  toCurrent(dm);
  dm.tick({ x: 640, y: 384 });
  assert.equal(dm.state.bar, 4, 'trunc(4.8) = 4');
  dm.tick(null);
  assert.equal(dm.state.bar, 4, 'acc 0.32 > -1.0f: no carry');
  dm.tick(null); dm.tick(null);
  assert.equal(dm.state.bar, 4, 'acc -0.64: still no carry');
  dm.tick(null);
  assert.equal(dm.state.bar, 3, 'acc -1.12 <= -1.0f carries trunc(-1.12) = -1');
});

test('P6-BA timing: all 23 shipped rows judge presses by the window, idleness never judges (no timeout)', async () => {
  const rows = await corpusRows([137]);
  assert.equal(rows.length, 23);
  for (const [chunk, id, cmd] of rows) {
    const a = cmd.args;
    const spec = roP6QteSpec(137, a);
    // The __Init triple + verdict scripts match the command bytes.
    assert.equal(spec.stepSrc, s16at(a, 0), `stepSrc @chunk${chunk}/${id}`);
    assert.equal(spec.startSrc, s16at(a, 2), `startSrc @chunk${chunk}/${id}`);
    assert.equal(spec.spanSrc, i32of(u32at(a, 4)), `spanSrc @chunk${chunk}/${id}`);
    assert.equal(spec.win, i32of(u32at(a, 8)), `timing win @chunk${chunk}/${id}`);
    assert.equal(spec.lose, i32of(u32at(a, 12)), `timing lose @chunk${chunk}/${id}`);
    const expect = roP6QteTimingScalars(spec.stepSrc, spec.startSrc, spec.spanSrc, 100);
    // Correct play: wait for the window, press -> win.
    const m = createRoP6QteModel(spec, { ...GEOM_TIMING });
    m.tick(null); // appear -> current (@0x1a9c50)
    m.tick(null); // first current frame resolves the window scalars
    assert.deepEqual(m.state.window, expect, `scalars resolve @chunk${chunk}/${id}`);
    let guard = 0;
    while (!m.state.inWindow && guard < 4000) { m.tick(null); guard += 1; }
    assert.ok(m.state.inWindow, `window reachable @chunk${chunk}/${id}`);
    m.tick({ press: true });
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.win, `press inside wins @chunk${chunk}/${id}`);
    // Wrong play: press outside -> lose at once (no second chance).
    const m2 = createRoP6QteModel(spec, { ...GEOM_TIMING });
    m2.tick(null);
    guard = 0;
    while (m2.state.inWindow && guard < 4000) { m2.tick(null); guard += 1; }
    assert.ok(!m2.state.inWindow, `outside reachable @chunk${chunk}/${id}`);
    m2.tick({ press: true });
    assert.equal(m2.verdict(), ROP6_QTE_VERDICT.lose, `press outside loses @chunk${chunk}/${id}`);
    // Idleness never judges: NO TIMEOUT EXISTS (@0x1a77a0-@0x1a7896 —
    // ResultCheck only verdicts on a press event).
    const idle = createRoP6QteModel(spec, { ...GEOM_TIMING });
    for (let i = 0; i < 2000; i += 1) idle.tick(null);
    assert.equal(idle.verdict(), 0, `idleness never judges @chunk${chunk}/${id}`);
  }
});

test('P6-BA/AV7 boundary: pos == bound reverses at once (blt @0x1a77c2 skips only pos < bound)', () => {
  const spec = roP6QteSpec(137, Uint8Array.from([250, 0, 100, 0, 100, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0]));
  const m = createRoP6QteModel(spec, { bound: 1000, step: 250, start: 100, span: 100, cx: 0, cy: 0, radius: 10 });
  m.tick(null); // appear -> current
  m.tick(null); m.tick(null); m.tick(null); // pos 250, 500, 750
  assert.equal(m.state.pos, 750);
  assert.equal(m.state.dir, 1);
  m.tick(null); // pos 750 + 250 = 1000 == bound
  assert.equal(m.state.pos, 1000);
  assert.equal(m.state.dir, -1, 'pos >= bound reverses: blt @0x1a77c2 falls through on equality');
});

test('P6-BA signedness: ldrsh halves (negative ids clamp, never wrap)', () => {
  // win = -1 (0xFFFF): the engine skips the branch (@0x1a9bca blt);
  // the model must decode -1, not 65535.
  const neg = roP6QteSpec(135, Uint8Array.from([10, 0, 5, 0, 0xFF, 0xFF, 0xFE, 0xFF, 0, 0, 0, 0]));
  assert.equal(neg.win, -1);
  assert.equal(neg.lose, -2);
  const negDiv = roP6QteSpec(136, Uint8Array.from([0xFD, 0xFF, 0xFB, 0xFF, 1, 0, 2, 0, 0, 0, 0, 0]));
  assert.equal(negDiv.budget, 0, 'max(a0,0): -3 clamps to 0, not 65533');
  assert.equal(negDiv.rateDiv, 1, 'max(a1,1): -5 clamps to 1, not 65531');
  const negT = roP6QteSpec(137, Uint8Array.from([0xFF, 0xFF, 0xFE, 0xFF, 10, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0]));
  assert.equal(negT.stepSrc, -1);
  assert.equal(negT.startSrc, -2);
});

test('P6-BA inert without geom: no widgetH/surfaceW, no verdict (trap #4)', async () => {
  const [r135, r136, r137] = await Promise.all([corpusRows([135]), corpusRows([136]), corpusRows([137])]);
  const rush = roP6QteSpec(135, r135[0][2].args);
  const rel = roP6QteSpec(136, r136[0][2].args);
  const tim = roP6QteSpec(137, r137[0][2].args);
  const m1 = createRoP6QteModel(rush, { cx: 640, cy: 384, radius: 144 });
  for (let i = 0; i < 200; i += 1) m1.tick({ press: true, x: 640, y: 384 });
  assert.equal(m1.verdict(), 0, 'rush without widgetH/surfaceW stays inert');
  assert.equal(m1.state.rate, null);
  const m2 = createRoP6QteModel(rel, { cx: 640, cy: 384, radius: 144, surfaceW: 1280, surfaceH: 768 });
  for (let i = 0; i < 200; i += 1) m2.tick({ x: 640, y: 384 });
  assert.equal(m2.verdict(), 0, 'release without widgetH stays inert');
  const m3 = createRoP6QteModel(tim, {});
  for (let i = 0; i < 200; i += 1) m3.tick({ press: true });
  assert.equal(m3.verdict(), 0, 'timing without surfaceW stays inert');
  assert.equal(m3.state.window, null);
  const m4 = createRoP6QteModel(tim, { surfaceW: 1280 });
  for (let i = 0; i < 200; i += 1) m4.tick({ press: true });
  assert.equal(m4.verdict(), 0, 'timing without surfaceH stays inert (the frame needs both dims)');
  assert.equal(m4.state.window, null);
});

test('P6-QX2 MF1: the cold first rush/release stays FROZEN while the set-27/28 widget is in flight, then plays normally once it lands', async () => {
  // V-QX MF1: before the staged read lands, the production loop's live getters read radius 0 / widgetH 0, which
  // made roP6QteFillRate return 0 (not null) — so the new Timer ran APPEAR + CURRENT and LOSEd the first rush/release
  // of a session while containers/image02.png was still in flight. The device never runs a frame with rate 0 /
  // radius 0: LoadImgSet @0x1f44bc runs synchronously (bl @0x1f8af4/@0x1f8974) inside Rush C1 @0x1f8a6c / Release C1 @0x1f88e8, before APPEAR
  // is even entered @0x1ffcae — so the model freezes on the unresolved widget instead of timing out.
  assert.equal(roP6QteFillRate(0, 10, 100), 0, 'the scalar stays 0 for a 0-height widget (finite in, finite out): the freeze lives in the model, not the scalar');
  const [r135, r136] = await Promise.all([corpusRows([135]), corpusRows([136])]);
  const r135row = r135.find((r) => s16at(r[2].args, 0) > 0); // a timed row: the old code LOSEd it at 48+B
  const r136row = r136.find((r) => s16at(r[2].args, 0) > 0);
  assert.ok(r135row && r136row, 'timed rush/release rows ship');
  const coldGeom = () => { // the loop's live getter shape (boot.js buildQteModel) before the read lands
    const cell = { radius: 0 };
    const geom = { cx: 640, cy: 384, surfaceW: 1280, surfaceH: 768 };
    Object.defineProperty(geom, 'radius', { enumerable: true, configurable: true, get: () => cell.radius });
    Object.defineProperty(geom, 'widgetH', { enumerable: true, configurable: true, get: () => 2 * cell.radius });
    return { geom, cell };
  };
  const tap = (mm, x, y) => { mm.tick({ press: true, x, y }); mm.tick({ lift: true, x, y }); mm.tick(null); };
  // RUSH: 100 centre taps (300 frames) while cold — nothing judges, nothing times out (the old code LOSEd at 48+B).
  const rc = coldGeom();
  const rush = createRoP6QteModel(roP6QteSpec(135, r135row[2].args), rc.geom);
  for (let i = 0; i < 100; i += 1) tap(rush, 640, 384);
  assert.equal(rush.verdict(), 0, 'cold rush: no verdict while the widget is in flight');
  assert.equal(rush.state.elName, 'appear', 'cold rush: APPEAR never advances');
  assert.equal(rush.state.counter, 0, 'cold rush: the CURRENT counter never moves');
  assert.ok(rush.state.frozen > 0, `cold rush: frozen frames counted (${rush.state.frozen})`);
  // The read lands into the SAME live model (staged set-28 img0 = 288x288, r = 288>>1 = 144): it plays normally.
  rc.cell.radius = 144;
  for (let i = 0; i < 19 && rush.state.elName !== 'current'; i += 1) rush.tick(null);
  assert.equal(rush.state.elName, 'current', 'landed rush: CURRENT from frame 19 after the landing');
  tap(rush, 640, 384);
  assert.ok(rush.state.bar > 0, `landed rush: a centre tap fills (bar ${rush.state.bar})`);
  assert.ok(rush.state.left < rush.state.budget, `landed rush: the clock runs (left ${rush.state.left}/${rush.state.budget})`);
  // RELEASE: a finger held at the centre while cold — frozen, never filled, the clock never stands (the old code
  // ran APPEAR into CURRENT and then sat at bar 0 with the clock stood: dx=dy=0 is inside r=0, fill += 0).
  const lc = coldGeom();
  const rel = createRoP6QteModel(roP6QteSpec(136, r136row[2].args), lc.geom);
  for (let i = 0; i < 300; i += 1) rel.tick({ x: 640, y: 384 });
  assert.equal(rel.verdict(), 0, 'cold release: no verdict while the widget is in flight');
  assert.equal(rel.state.elName, 'appear', 'cold release: APPEAR never advances');
  assert.equal(rel.state.held, 0, 'cold release: no held frame counted');
  assert.ok(rel.state.frozen > 0, `cold release: frozen frames counted (${rel.state.frozen})`);
  lc.cell.radius = 144; // staged set-27 img0 = 288x288
  for (let i = 0; i < 19 && rel.state.elName !== 'current'; i += 1) rel.tick(null);
  assert.equal(rel.state.elName, 'current', 'landed release: CURRENT from frame 19 after the landing');
  rel.tick({ x: 640, y: 384 });
  assert.ok(rel.state.bar > 0, `landed release: a held frame fills (bar ${rel.state.bar})`);
  assert.equal(rel.state.held, 1, 'landed release: the hold stood the clock');
});

// ===========================================================================
// P6-QT: the tab family on the THEATER blob (libmyst2.theater.5579f076.arm32)
// ===========================================================================

/** Every op139/op140/op141 row of the shipped corpus with its block id. */
async function tabFamilyRows() {
  const rows = await corpusRows([139, 140, 141]);
  const chains = [];
  let cur = null;
  const tabs = [];
  for (const [chunk, block, cmd] of rows) {
    if (cmd.op === 139) { cur = { chunk, block, spec: roP6QteSpec(139, cmd.args), nodes: [] }; chains.push(cur); }
    else if (cmd.op === 140) cur.nodes.push(roP6QteSpec(140, cmd.args));
    else tabs.push({ chunk, block, spec: roP6QteSpec(141, cmd.args) });
  }
  return { chains, tabs };
}

/** Tick a model `n` frames with no touch. */
const idle = (m, n) => { for (let i = 0; i < n; i += 1) m.tick(null); };
/** A touch-down event between frames (queued), then the frame that judges it. */
const pressThenFrame = (m, x, y) => { m.tick({ press: true, x, y }); m.tick(null); };

test('P6-QT op141 Tab: all 4 shipped rows decode to the THEATER operand map and the ring centres', async () => {
  const { tabs } = await tabFamilyRows();
  // Play_Tab(x%, y%, budget, win, lose, sfx) = s16@12, s16@14, u32@8, s16@16, s16@18, u32@20
  // (handler call @0x199b46; ldrsh @0x199b30-0x199b42). The round-9 decode read x% as the budget.
  assert.deepEqual(tabs.map((t) => [t.block, t.spec.budget, t.spec.x, t.spec.y, t.spec.win, t.spec.lose, t.spec.sfx]), [
    [2103, 50, 50, 50, 7, 8, 251],
    [3102, 30, 50, 60, 16, 17, 74],
    [8101, 50, 30, 60, 12, 13, 321],
    [61015, 20, 50, 50, 16, 14, 499],
  ]);
  // centre = (trunc(x*W/100), trunc(y*H/100)) on the 1280x768 view (QTEElementTab::C1 @0x1f8c32-0x1f8c52)
  assert.deepEqual(tabs.map((t) => roP6QteTabCentre(t.spec.x, t.spec.y)), [
    { x: 640, y: 384 }, { x: 640, y: 460 }, { x: 384, y: 460 }, { x: 640, y: 384 },
  ]);
  // 60% of 768 = 460.8 -> 460 (the signed /100 idiom truncates toward zero); a missing operand
  // falls back to the view-box centre (Base::C1 @0x1f888e-0x1f8896)
  assert.deepEqual(roP6QteTabCentre(60, 60), { x: 768, y: 460 });
  assert.deepEqual(roP6QteTabCentre(undefined, undefined), { x: 640, y: 384 });
  assert.deepEqual(roP6QteTabCentre(-50, 50), { x: -640, y: 384 }, 'signed: toward zero');
  // the op141 halves are SIGNED (ldrsh): a negative win/lose id skips its branch (@0x1ffa52 blt)
  const neg = roP6QteSpec(141, Uint8Array.from([10, 0, 0, 0, 0xFE, 0xFF, 5, 0, 0xFF, 0xFF, 0xFE, 0xFF, 1, 0, 0, 0]));
  assert.deepEqual([neg.budget, neg.x, neg.y, neg.win, neg.lose, neg.sfx], [10, -2, 5, -1, -2, 1]);
});

test('P6-QT op139/op140: the 7 shipped chains and 24 node rows decode to the THEATER node map', async () => {
  const { chains } = await tabFamilyRows();
  // Set_TabRushNode(a1..a5) = (x% s16@10, y% s16@12, budget s16@8, delay s16@14, sfx u32@16) via the
  // handler @0x19bc96/@0x19bcb8; __SetNode @0x1f8f30 stores {+0 x, +4 y, +8 budget, +0xc delay, +0x10 sfx}.
  assert.equal(chains.length, 7);
  assert.equal(chains.reduce((a, c) => a + c.nodes.length, 0), 24, 'the op140 rows ARE the chain: 2+5+2+5+4+2+4 = 24');
  for (const c of chains) {
    // op139's u32@8 is vector::reserve(count) only (C1 @0x1f8db8-0x1f8dfa) — equal to the rows here, never load-bearing
    assert.equal(c.spec.nodes, c.nodes.length, `block ${c.block}: declared reserve == rows`);
  }
  assert.deepEqual(chains.map((c) => [c.block, c.spec.win, c.spec.lose, c.nodes.map((n) => [n.x, n.y, n.budget, n.delay, n.sfx])]), [
    [232036, 37, 38, [[30, 30, 40, 0, 104], [60, 30, 40, 10, 104]]],
    [235184, 185, 186, [[30, 45, 40, 0, 0], [60, 45, 40, 10, 0], [20, 45, 40, 20, 0], [70, 45, 40, 30, 0], [50, 45, 40, 40, 0]]],
    [250036, 37, 38, [[30, 30, 40, 0, 230], [60, 30, 40, 10, 230]]],
    [260184, 185, 186, [[30, 45, 40, 0, 0], [60, 45, 40, 10, 0], [20, 45, 40, 20, 0], [70, 45, 40, 30, 0], [50, 45, 40, 40, 0]]],
    [331400, 401, 402, [[30, 25, 50, 10, 288], [30, 65, 50, 20, 288], [60, 25, 50, 30, 288], [60, 65, 50, 40, 288]]],
    [361007, 17, 4, [[40, 40, 20, 0, 325], [80, 90, 40, 20, 327]]],
    [361009, 19, 4, [[90, 30, 50, 0, 312], [50, 40, 50, 10, 327], [60, 20, 50, 20, 328], [80, 80, 50, 20, 329]]],
  ]);
  // a node row is a plain spec: signed halves (ldrsh @0x19bcaa-0x19bcb2)
  const n = roP6QteSpec(140, Uint8Array.from([0xF6, 0xFF, 0xFB, 0xFF, 7, 0, 0xFE, 0xFF, 9, 0, 0, 0]));
  assert.deepEqual([n.budget, n.x, n.y, n.delay, n.sfx], [-10, -5, 7, -2, 9]);
});

test('P6-QT sprite set 29: the four tab motions last 11 / 24 / 25 / 21 cuts (the phase lengths come from the staged bytes)', () => {
  // GetBaseSpriteInfo @0x1f77bc: set 0x1d; tbb @0x1f77c4 maps state 0 -> motion 1, 1 -> 0, 2 -> 2, 3 -> 3;
  // SetBaseSprite_byState @0x1f7ac4 stores cGameSprite::GetCutCount (@0x24dde0: data[action].cutCount, byte @+4)
  // in +0x2c (@0x1f7b1e-0x1f7b22); SetSprite's `motion` is a data INDEX (ChangeAction @0x1f4200 -> SetActionIndex).
  const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', '1_29.bin')));
  const set = parseRoP6SpriteSet(bytes, 29);
  assert.equal(set.header.dataCount, 4);
  assert.deepEqual(set.spriteDatas.map((d) => d.cutCount), [11, 24, 25, 21]);
  const motion = ROP6_QTE_TAB.motion;
  assert.equal(set.spriteDatas[motion.appear].cutCount, ROP6_QTE_TAB.cuts.appear);
  assert.equal(set.spriteDatas[motion.current].cutCount, ROP6_QTE_TAB.cuts.current);
  assert.equal(set.spriteDatas[motion.success].cutCount, ROP6_QTE_TAB.cuts.success);
  assert.equal(set.spriteDatas[motion.fail].cutCount, ROP6_QTE_TAB.cuts.fail);
  assert.deepEqual(ROP6_QTE_ELEMENT_STATE, { current: 0, appear: 1, success: 2, fail: 3 }, 'THEATER numbering: Appear is state 1, Current is state 0');
});

test('P6-QT tab timeline: APPEAR ignores touches, the window is budget-1 frames, the base check runs BEFORE the touch check, outside costs nothing', async () => {
  const { tabs } = await tabFamilyRows();
  const spec = tabs[0].spec; // block 2103: budget 50, ring at (640,384)
  // frame numbering: frames = model ticks; the element's first __Update is frame 1 (tick 0).
  // APPEAR = frames 1..11 (11 cuts), ChangeState(0) on frame 12 (counter 1 post-proc), presses are
  // judged on frames 13..10+budget+1 = 13..61, the timeout frame is 12+budget = 62.
  const windowFirst = 13;
  const windowLast = 11 + spec.budget; // 61
  const timeoutFrame = 12 + spec.budget; // 62
  const at = (frame) => { // press queued BEFORE `frame`, then run to the verdict
    const m = createRoP6QteModel(spec, {});
    idle(m, frame - 1);
    m.tick({ press: true, x: 640, y: 384 });
    let guard = 0;
    while (!m.verdict() && guard < 300) { m.tick(null); guard += 1; }
    return { verdict: m.verdict(), frames: m.state.frames, child: m.state.children[0] };
  };
  // EARLY: frames 1..12 are APPEAR (+ the ChangeState frame): ignored, the ring then times out
  for (const f of [1, 6, 11, 12]) assert.equal(at(f).verdict, ROP6_QTE_VERDICT.lose, `a press judged on frame ${f} (appear) is ignored`);
  // IN WINDOW: the first and the last window frames win; the verdict lands 26 frames after the press frame
  assert.deepEqual([at(windowFirst).verdict, at(windowFirst).frames], [ROP6_QTE_VERDICT.win, windowFirst + 26]);
  assert.deepEqual([at(windowLast).verdict, at(windowLast).frames], [ROP6_QTE_VERDICT.win, windowLast + 26]);
  // LATE: on the timeout frame the BASE check (budget <= counter) returns 2 before the touch check even looks
  assert.equal(at(timeoutFrame).verdict, ROP6_QTE_VERDICT.lose, 'a press on the timeout frame loses');
  assert.equal(at(timeoutFrame).frames, timeoutFrame + 22, 'the 21-cut fail phase is noticed 22 frames after the frame it was entered on');
  // idle: the same LOSE, at the same frame
  const m = createRoP6QteModel(spec, {});
  idle(m, timeoutFrame + 21);
  assert.equal(m.verdict(), 0, 'still in the fail animation');
  m.tick(null);
  assert.equal([m.verdict(), m.state.frames].join(), `${ROP6_QTE_VERDICT.lose},${timeoutFrame + 22}`);
  // outside presses cost nothing: 40 of them across the window change no verdict and no budget
  const o = createRoP6QteModel(spec, {});
  idle(o, 12);
  for (let i = 0; i < 40; i += 1) pressThenFrame(o, 640 + 9000, 384);
  assert.equal(o.verdict(), 0);
  assert.equal(o.state.outside, 40);
  assert.equal(o.state.children[0].counter, 12 - 11 + 40, 'the counter is the frame clock, not a miss count');
  assert.equal(o.state.children[0].name, 'current');
});

test('P6-QT tab position: the ring is at x%,y% of the view with radius 75 — the 3102 ring sits 76 px below the screen centre, so a centre tap MISSES it', async () => {
  const { tabs } = await tabFamilyRows();
  const t3102 = tabs.find((t) => t.block === 3102).spec; // x 50%, y 60% -> (640,460), budget 30
  const tryAt = (spec, x, y) => {
    const m = createRoP6QteModel(spec, {});
    idle(m, 12);
    pressThenFrame(m, x, y);
    return m.state.children[0].name;
  };
  assert.equal(tryAt(t3102, 640, 460), 'success', 'the ring centre');
  // dist^2 <= 75^2 (Base::__CollisionCheck @0x1f76cc: sub/mul/mla, `cmp; ite gt` @0x1f76e6): inclusive
  assert.equal(tryAt(t3102, 640, 460 - 75), 'success', 'exactly on the rim');
  assert.equal(tryAt(t3102, 640, 460 - 76), 'current', 'one design pixel outside the rim');
  assert.equal(tryAt(t3102, 640 + 75, 460), 'success');
  assert.equal(tryAt(t3102, 640 + 75, 461), 'current', '75^2 + 1 > 75^2');
  assert.equal(tryAt(t3102, 640 + 53, 460 + 53), 'success', '53^2 + 53^2 = 5618 <= 5625');
  assert.equal(tryAt(t3102, 640 + 54, 460 + 53), 'current', '54^2 + 53^2 = 5725 > 5625');
  // THE CENTRE OF THE SCREEN IS NOT ON THIS RING: (640,384) is 76 px above (640,460)
  assert.equal(tryAt(t3102, 640, 384), 'current', 'a blind centre tap misses the 3102 ring by one pixel');
  assert.equal(tryAt(t3102, 640, 385), 'success', '…and 385 is inside');
  // block 2103's ring IS at the centre (x 50%, y 50%)
  assert.equal(tryAt(tabs[0].spec, 640, 384), 'success');
  // 8101 is left of centre (30%, 60%)
  const t8101 = tabs.find((t) => t.block === 8101).spec;
  assert.equal(tryAt(t8101, 384, 460), 'success');
  assert.equal(tryAt(t8101, 640, 384), 'current');
  // plan() publishes the real centre and the byte radius for the renderer / the finger
  const m = createRoP6QteModel(t3102, {});
  idle(m, 12);
  const ring = m.plan().find((o) => o.op === 'sprite');
  assert.deepEqual([ring.set, ring.x, ring.y, ring.radius, ring.state], [29, 640, 460, 75, 'current']);
});

test('P6-QT tab press event: a touch-down between frames is QUEUED for the next frame tick — never an extra tick', async () => {
  const { tabs } = await tabFamilyRows();
  const m = createRoP6QteModel(tabs[0].spec, {});
  idle(m, 12);
  const frames0 = m.state.frames;
  const counter0 = m.state.children[0].counter;
  m.tick({ press: true, x: 640, y: 384 });
  m.tick({ press: true, x: 10, y: 10 }); // a second down before the frame: the latest one wins (single-touch parser)
  assert.equal(m.state.frames, frames0, 'no frame elapsed');
  assert.equal(m.state.children[0].counter, counter0, 'the window clock did not move');
  assert.equal(m.state.queued, 2);
  m.tick(null);
  assert.equal(m.state.frames, frames0 + 1);
  assert.equal(m.state.outside, 1, 'the LATEST touch-down (10,10) was judged, and it is outside');
  assert.equal(m.state.children[0].name, 'current');
  // held points / lifts are not presses
  m.tick({ x: 640, y: 384 });
  m.tick({ lift: true, x: 640, y: 384 });
  assert.equal(m.state.children[0].name, 'current', 'a held point or a lift never hits the ring');
});

test('P6-QT tab: nothing wins by itself — 2000 idle frames on every shipped tab and chain end in LOSE, never WIN (trap #4)', async () => {
  const { chains, tabs } = await tabFamilyRows();
  for (const t of tabs) {
    const m = createRoP6QteModel(t.spec, {});
    idle(m, 2000);
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.lose, `tab ${t.block} idle loses`);
    assert.equal(m.state.frames, 2000);
  }
  for (const c of chains) {
    const m = createRoP6QteModel(c.spec, {});
    for (const n of c.nodes) assert.equal(m.addNode(n), true);
    idle(m, 2000);
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.lose, `chain ${c.block} idle loses`);
    assert.equal(m.state.hits, 0);
    assert.equal(m.state.misses, c.nodes.length);
  }
});

/** Play one chain: `plan` decides per frame which live current rings get a touch. */
function playChain(chain, { hit = () => true, geom = {}, cap = 600 } = {}) {
  const m = createRoP6QteModel(chain.spec, geom);
  for (const n of chain.nodes) m.addNode(n);
  const log = { spawn: [], release: null };
  let seen = 0;
  for (let f = 1; f <= cap && !m.verdict(); f += 1) {
    const live = m.state.children.filter((c) => c.name === 'current');
    const target = live.find((c) => hit(c.tag, c));
    if (target) m.tick({ press: true, x: target.x, y: target.y });
    m.tick(null);
    if (m.state.spawned > seen) { log.spawn.push(...Array(m.state.spawned - seen).fill(m.state.frames)); seen = m.state.spawned; }
    log.release = m.verdict() ? m.state.frames : null;
  }
  return { m, log };
}

test('P6-QT TabRush chain 361007 (2 nodes): spawn schedule, per-node windows, WIN at the last node, LOSE at the END when one node failed', async () => {
  const { chains } = await tabFamilyRows();
  const c = chains.find((x) => x.block === 361007); // nodes (40,40,b20,d0) and (80,90,b40,d20)
  // node centres: (512,307) and (1024,691)
  const m0 = createRoP6QteModel(c.spec, {});
  for (const n of c.nodes) m0.addNode(n);
  assert.equal(m0.state.nodes.length, 2, 'N = the op140 rows added');
  assert.deepEqual(roP6QteTabCentre(c.nodes[0].x, c.nodes[0].y), { x: 512, y: 307 });
  assert.deepEqual(roP6QteTabCentre(c.nodes[1].x, c.nodes[1].y), { x: 1024, y: 691 });
  // WIN: every node pressed at its first current frame.
  // n0 spawns on frame 1 (tick 0); CURRENT on frame 12; pressed on frame 13 -> success; its child notifies
  // on frame 13+26 = 39. n1 (delay 20) spawns on tick 20 = frame 21 (counter 0 after the spawn tick, +1 per
  // frame, `delay <= counter` @0x1f8cb2) — CURRENT on frame 32, pressed on frame 33, notified on frame 59; the
  // chain's own ResultCheck (nodes spawned, no live child, success 2 >= N 2) wins on the NEXT frame: 60.
  const win = playChain(c);
  assert.equal(win.m.verdict(), ROP6_QTE_VERDICT.win);
  assert.deepEqual(win.log.spawn, [1, 21]);
  assert.equal(win.log.release, 60);
  assert.deepEqual([win.m.state.hits, win.m.state.misses, win.m.state.nodesDone], [2, 0, 2]);
  // LOSE at the END: n0 missed (left to time out: budget 20 -> fail on frame 12+20 = 32, notified 22 frames later
  // on frame 54); n1 hit. The chain still plays n1 to its end, then verdicts LOSE (success 1 < N 2, @0x1f782c).
  const lose = playChain(c, { hit: (tag) => tag === 2 });
  assert.equal(lose.m.verdict(), ROP6_QTE_VERDICT.lose);
  assert.deepEqual([lose.m.state.hits, lose.m.state.misses], [1, 1]);
  assert.equal(lose.m.state.children.length, 0, 'the verdict fires only once no child is alive');
  assert.ok(lose.log.release > 54, 'n1 was still played after n0 failed');
  // WRONG POSITION never consumes a node: presses 80 px off every ring are ignored and the chain times out
  const wrong = createRoP6QteModel(c.spec, {});
  for (const n of c.nodes) wrong.addNode(n);
  for (let f = 0; f < 400 && !wrong.verdict(); f += 1) {
    const live = wrong.state.children.filter((r) => r.name === 'current');
    if (live.length) wrong.tick({ press: true, x: live[0].x + 80, y: live[0].y });
    wrong.tick(null);
  }
  assert.equal(wrong.verdict(), ROP6_QTE_VERDICT.lose);
  assert.equal(wrong.state.hits, 0);
  assert.ok(wrong.state.outside > 0, 'the wrong-position presses were judged and ignored');
  // LATE: a press after a node's window never revives it
  const late = createRoP6QteModel(c.spec, {});
  for (const n of c.nodes) late.addNode(n);
  idle(late, 12 + c.nodes[0].budget + 2); // n0 (budget 20): timed out on frame 32, now failing
  const n0 = late.state.children.find((r) => r.tag === 1);
  assert.equal(n0.name, 'fail');
  pressThenFrame(late, n0.x, n0.y);
  assert.equal(late.state.children.find((r) => r.tag === 1).name, 'fail', 'a fail animation takes no touch');
});

test('P6-QT TabRush: EVERY shipped chain wins node by node at the node positions, and loses when any single node is left alone', async () => {
  const { chains } = await tabFamilyRows();
  for (const c of chains) {
    const win = playChain(c);
    assert.equal(win.m.verdict(), ROP6_QTE_VERDICT.win, `chain ${c.block} wins when every node is pressed at its own ring`);
    assert.equal(win.m.state.hits, c.nodes.length);
    assert.equal(win.log.spawn.length, c.nodes.length);
    for (let skip = 1; skip <= c.nodes.length; skip += 1) {
      const lose = playChain(c, { hit: (tag) => tag !== skip });
      assert.equal(lose.m.verdict(), ROP6_QTE_VERDICT.lose, `chain ${c.block} loses when node ${skip} is left alone`);
      assert.equal(lose.m.state.hits, c.nodes.length - 1);
      assert.equal(lose.m.state.misses, 1);
    }
  }
});

test('P6-QT TabRush spawn rule: the next node waits its DELAY, unless no child is alive (then it spawns at once); delay 0 spawns in the same frame', () => {
  const node = (over) => ({ budget: 50, x: 50, y: 50, delay: 0, sfx: 0, ...over });
  const mk = (nodes) => {
    const m = createRoP6QteModel({ kind: 'tabRush', nodes: nodes.length, win: 1, lose: 2 }, {});
    for (const n of nodes) m.addNode(node(n));
    return m;
  };
  // delay 0 x3: all three rings spawn on frame 1 (the loop re-tests the next node at counter 0, @0x1f8d36)
  const a = mk([{}, {}, {}]);
  a.tick(null);
  assert.equal(a.state.spawned, 3);
  // delay 10: the second ring spawns on frame 11 (counter 0 after the spawn frame, +1 per frame, spawn when 10 <= counter)
  const b = mk([{}, { delay: 10 }]);
  for (let f = 1; f <= 10; f += 1) { b.tick(null); assert.equal(b.state.spawned, 1, `frame ${f}`); }
  b.tick(null);
  assert.equal(b.state.spawned, 2, 'frame 11');
  // a huge delay is overridden by an EMPTY list: node 1 has budget 1 (times out at once); when its ring is
  // gone (frame 12+1 fail... noticed 22 frames later) the long-delay node 2 spawns immediately
  const c = mk([{ budget: 1 }, { delay: 1000 }]);
  let spawnedAt = 0;
  for (let f = 1; f <= 60 && !spawnedAt; f += 1) { c.tick(null); if (c.state.spawned === 2) spawnedAt = c.state.frames; }
  // budget 1: CURRENT on frame 12 with counter 1 -> the next frame's base check (1 <= 1) fails it (frame 13); the
  // fail phase (21 cuts) notifies on frame 13+22 = 35 (the ring is removed, list empty) and node 2 spawns on the
  // NEXT chain update, frame 36 — NOT on frame 1001
  assert.equal(spawnedAt, 36);
  // a chain with no nodes at all wins at once: ResultCheck @0x1f7808 with nextIdx 0 >= N 0 and no children
  const e = mk([]);
  e.tick(null);
  assert.equal(e.verdict(), ROP6_QTE_VERDICT.win);
  // addNode is the Set_TabRushNode guard: only a live TabRush takes a node, never after the verdict
  const done = mk([]);
  done.tick(null);
  assert.equal(done.addNode(node({})), false);
  assert.equal(createRoP6QteModel(roP6QteSpec(141, Uint8Array.from(new Array(16).fill(0))), {}).addNode(node({})), false);
});

test('P6-QT tab family: geom.paused freezes the QTE clock (Singleton<Tutorial> alive: Base::__Update @0x1f81f4-0x1f8202 returns at once)', async () => {
  const { tabs } = await tabFamilyRows();
  let paused = true;
  const m = createRoP6QteModel(tabs[0].spec, { paused: () => paused });
  idle(m, 500);
  assert.equal(m.verdict(), 0, 'a frozen QTE never times out');
  assert.equal(m.state.children[0].age, 0, 'its clock did not move');
  paused = false;
  idle(m, 12);
  assert.equal(m.state.children[0].name, 'current');
  assert.equal(m.state.frames, 512, 'frames count model ticks; the element clock resumed from zero');
});

// ===========================================================================
// P6-QX: the slide (op138) on the THEATER blob — a checkpoint-node chain
// ===========================================================================

/** Every op138 row with its node key resolved exactly as the VM does (GetText leg, `keyTextOf` in vm.js). */
async function slideRows() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const rows = [];
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const bank = c.hdrA - 8;
    const { blocks } = parseRoP6Script(c.stream, { bank, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) {
      for (const cmd of b.commands) {
        if (cmd.op !== 138) continue;
        const key = resolveRoP6Text(c.stream, bank, i32of(u32at(cmd.args, 0)));
        const keyText = key && typeof key.text === 'string' ? key.text : null;
        rows.push({ chunk: c.index, block: b.id, args: cmd.args, keyText, spec: roP6QteSpec(138, cmd.args, { keyText }) });
      }
    }
  }
  return rows;
}

const GEOM_SLIDE = { surfaceW: 1280, surfaceH: 768 };
/** Frames until the slide enters CURRENT; returns that frame. */
const slideToCurrent = (m) => { let g = 0; while (m.state.el !== ROP6_QTE_ELEMENT_STATE.current && g < 2000) { m.tick(null); g += 1; } return m.state.frames; };
/** Trace the chain: one move edge on the next node per frame (the finger dragged node to node). */
const traceFrame = (m) => {
  const n = m.state.nodes[m.state.nodesDone];
  if (n) m.tick({ move: true, x: n.x, y: n.y });
  m.tick({ x: n ? n.x : 0, y: n ? n.y : 0 });
};
/** The timer's FAIL frame offset from CURRENT, re-derived here in f32 (not by calling the model): +0x80 = 25/+8,
 *  +0x84 accumulates once per CURRENT-proc call (the entry frame's included), one cut per whole unit, FAIL at the
 *  first result check that sees cut 24. */
const failOffset = (budget) => {
  const f = Math.fround;
  const step = f(f(25) / f(budget));
  let acc = 0; let cut = 0; let k = 0;
  while (cut < 24) { k += 1; acc = f(acc + step); while (acc >= 1) { acc = f(acc - 1); cut += 1; } }
  return k; // the k-th call (entry frame = call 1) reaches cut 24; the next frame FAILS
};

test('P6-QX slide decode: the 18 shipped op138 rows — THEATER operand map (key u32@8, time limit u32@12, s16 WIN/LOSE)', async () => {
  const rows = await slideRows();
  assert.equal(rows.length, 18);
  for (const r of rows) {
    const a = r.args;
    assert.match(r.keyText, /^[1-9]{3,}$/, `key resolves to a digit run @${r.block}`);
    assert.deepEqual(r.spec.nodes, [...r.keyText].map((ch) => ch.charCodeAt(0) - 0x30));
    assert.equal(r.spec.budget, Math.max(i32of(u32at(a, 4)), 0), `+8 = max(a1,0) = u32@12 @${r.block}`);
    assert.ok(r.spec.budget > 0);
    assert.equal(r.spec.win, s16at(a, 8));
    assert.equal(r.spec.lose, s16at(a, 10));
  }
  const by = Object.fromEntries(rows.map((r) => [r.block, r]));
  assert.deepEqual([by[3101].keyText, by[3101].spec.budget, by[3101].spec.win, by[3101].spec.lose], ['456', 80, 14, 15]);
  assert.deepEqual([by[5134].keyText, by[5134].spec.budget, by[5134].spec.win, by[5134].spec.lose], ['159', 90, 121, 122]);
  assert.deepEqual([by[292013].keyText, by[292013].spec.budget], ['1478963', 150]);
  assert.deepEqual([by[359006].keyText, by[359006].spec.budget, by[359006].spec.win, by[359006].spec.lose], ['456987', 100, 361, 8]);
  assert.deepEqual([by[361010].keyText, by[361010].spec.budget], ['159', 20]);
  // Edge decodes: a one-char key builds NO node (strlen <= 1 @0x200a54-@0x200a58); non-digits are skipped.
  assert.deepEqual(roP6QteSpec(138, by[3101].args, { keyText: '5' }).nodes, []);
  assert.deepEqual(roP6QteSpec(138, by[3101].args, { keyText: '4a0 6' }).nodes, [4, 6]);
});

test('P6-QX slide grid and set 224: the checkpoint points (@0x85c4f8, trunc at the UI scale) and the motion lengths from the staged bytes', () => {
  // Scale 100 = the design frame: the 3x3 phone-keypad grid, digit d = point d-1.
  assert.deepEqual(roP6QteSlideGrid(100), [
    { x: 126, y: 176 }, { x: 640, y: 176 }, { x: 1154, y: 176 },
    { x: 126, y: 406 }, { x: 640, y: 406 }, { x: 1154, y: 406 },
    { x: 126, y: 636 }, { x: 640, y: 636 }, { x: 1154, y: 636 },
  ]);
  // Scale 30 (a 390x234 framebuffer): every coordinate trunc(30·v/100 + 0.5) (`vcvt.s32.f32` RZ @0x200048/@0x200082).
  assert.deepEqual(roP6QteSlideGrid(30).slice(0, 3), [{ x: 38, y: 53 }, { x: 192, y: 53 }, { x: 346, y: 53 }]);
  assert.equal(roP6QteSlideGrid(null), null);
  assert.deepEqual([ROP6_QTE_SLIDE.radius, ROP6_QTE_SLIDE.guideSpeed, ROP6_QTE_SLIDE.timerCuts, ROP6_QTE_SLIDE.resultHold], [110, 60, 25, 30]);
  const parsed = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', '1_224.bin'))), 224);
  for (const [motion, durs] of Object.entries(ROP6_QTE_SLIDE.durations)) {
    const d = parsed.spriteDatas[Number(motion)];
    assert.equal(d.cutCount, durs.length, `set 224 motion ${motion} cut count`);
    assert.deepEqual(d.cuts.map((c) => c.duration), [...durs], `set 224 motion ${motion} per-cut durations (cut byte +8)`);
  }
});

test('P6-QX slide timeline (block 3101, key 456, 80 frames): banner 9, guide 18, timer appear 9 -> CURRENT on 36; idle FAILS on 113 and loses on 175', async () => {
  const rows = await slideRows();
  const spec = rows.find((r) => r.block === 3101).spec;
  const m = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  m.tick(null);
  assert.equal(m.state.sub, -1);
  assert.deepEqual(m.state.nodes.map((n) => [n.x, n.y]), [[126, 406], [640, 406], [1154, 406]]);
  assert.equal(m.state.idle.length, 6, 'the six checkpoints the key does not use are drawn, never collided');
  for (let i = 1; i < 9; i += 1) m.tick(null);
  assert.equal(m.state.frames, 9);
  assert.equal(m.state.sub, 0, 'the banner appear (motion 15, 9 cuts) ends on frame 9 and starts the guide (EvtHdr old 0)');
  assert.deepEqual(m.state.guide, { x: 126, y: 406 });
  // The guide covers 514 + 514 px at 60 px a frame: 1028/60 -> its 18th step (frame 27) passes the end.
  let g = 0;
  while (m.state.sub === 0 && g < 100) { m.tick(null); g += 1; }
  assert.equal(m.state.frames, 27);
  assert.equal(m.state.sub, 1, 'the guide done: the timer sprite appears (Init(224,7,6,-1,-1))');
  assert.equal(m.state.timer.state, 0);
  assert.equal(slideToCurrent(m), 36, 'the 9-cut timer appear ends on frame 36 -> CURRENT');
  assert.equal(m.state.step, Math.fround(Math.fround(25) / Math.fround(80)));
  assert.equal(failOffset(80), 77);
  while (m.state.el === ROP6_QTE_ELEMENT_STATE.current) m.tick(null);
  assert.equal(m.state.frames, 36 + 77, 'FAIL is judged on the frame after the 77th accumulation puts the timer on its last cut');
  assert.equal(m.state.el, ROP6_QTE_ELEMENT_STATE.fail);
  assert.equal(idleToVerdict(m), 113 + 62, 'FAIL: result appear 22 calls, 30 loop frames, banner end 10 cuts, read next frame');
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.lose);
  // The same slide traced node by node from the first CURRENT frame: the last node is struck on frame 38, the result
  // check of frame 39 sees +0x50 >= N -> SUCCESS, the verdict lands 80 frames later.
  const w = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  slideToCurrent(w);
  traceFrame(w); traceFrame(w); traceFrame(w);
  assert.equal(w.state.nodesDone, 3);
  assert.equal(w.state.frames, 39);
  assert.equal(w.state.el, ROP6_QTE_ELEMENT_STATE.current);
  w.tick(null);
  assert.equal(w.state.el, ROP6_QTE_ELEMENT_STATE.success);
  assert.equal(idleToVerdict(w), 40 + 80, 'SUCCESS: result appear 40 calls, 30 loop frames, banner end 10 cuts, read next frame');
  assert.equal(w.verdict(), ROP6_QTE_VERDICT.win);
});

test('P6-QX slide: all 18 shipped rows WIN by tracing the drawn nodes in order and LOSE by the timer; a straight drag, a reversed trace or a resting finger never wins', async () => {
  const rows = await slideRows();
  for (const r of rows) {
    const { spec, block } = r;
    // Win: trace from the first CURRENT frame.
    const w = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    const c = slideToCurrent(w);
    let g = 0;
    while (w.state.el === ROP6_QTE_ELEMENT_STATE.current && g < 200) { traceFrame(w); g += 1; }
    assert.equal(w.state.el, ROP6_QTE_ELEMENT_STATE.success, `traced slide succeeds @${block}`);
    assert.equal(w.state.frames, c + spec.nodes.length + 1, `one node per frame, judged the frame after the last @${block}`);
    const s = w.state.frames;
    assert.equal(idleToVerdict(w), s + 80);
    assert.equal(w.verdict(), ROP6_QTE_VERDICT.win, `WIN @${block}`);
    // Lose: idle — the FAIL frame is CURRENT + failOffset(budget).
    const l = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    const cl = slideToCurrent(l);
    assert.equal(cl, c);
    while (l.state.el === ROP6_QTE_ELEMENT_STATE.current) l.tick(null);
    assert.equal(l.state.frames, c + failOffset(spec.budget), `FAIL frame @${block}`);
    assert.equal(idleToVerdict(l), c + failOffset(spec.budget) + 62);
    assert.equal(l.verdict(), ROP6_QTE_VERDICT.lose, `LOSE @${block}`);
    // A straight drag across the middle (the round-9 harness gesture (440,384)->(840,384), 10 px a frame) touches no
    // node of any key within 110 px (the closest is the '258' keys' (640,176): 208 px) -> it times out.
    const d = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    slideToCurrent(d);
    d.tick({ press: true, x: 440, y: 384 });
    for (let x = 440; d.state.el === ROP6_QTE_ELEMENT_STATE.current; x = Math.min(840, x + 10)) { d.tick({ move: true, x, y: 384 }); d.tick({ x, y: 384 }); }
    assert.equal(d.state.nodesDone, 0, `the straight drag strikes no node @${block}`);
    assert.equal(idleToVerdict(d), c + failOffset(spec.budget) + 62);
    assert.equal(d.verdict(), ROP6_QTE_VERDICT.lose);
    // A reversed trace strikes only what equals the first node; a finger resting on node 0 (no edges) strikes nothing.
    const rv = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    slideToCurrent(rv);
    for (const n of [...rv.state.nodes].reverse()) { rv.tick({ move: true, x: n.x, y: n.y }); rv.tick({ x: n.x, y: n.y }); }
    assert.ok(rv.state.nodesDone < spec.nodes.length, `a reversed trace does not complete @${block}`);
    const rest = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    slideToCurrent(rest);
    const n0 = rest.state.nodes[0];
    for (let i = 0; i < 10; i += 1) rest.tick({ x: n0.x, y: n0.y });
    assert.equal(rest.state.nodesDone, 0, 'IsTouchPressed is not read by the slide: a resting finger strikes nothing');
  }
});

test('P6-QX slide hit rule: within 110 design px inclusive (f32), ONE node per frame, the move edge point first, and strikes during the demonstration count', async () => {
  const rows = await slideRows();
  const spec = rows.find((r) => r.block === 3101).spec; // nodes (126,406) (640,406) (1154,406)
  const m = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  slideToCurrent(m);
  m.tick({ move: true, x: 126 + 110, y: 406 }); m.tick(null);
  assert.equal(m.state.nodesDone, 1, 'distance 110 = r: hit (inclusive, `ite lt` @0x200830)');
  m.tick({ move: true, x: 640 + 110.01, y: 406 }); m.tick(null);
  assert.equal(m.state.nodesDone, 1, 'distance 110.01: miss');
  // Two node points inside ONE frame: only the latest down-or-move point is read (+0x24), one collision per frame.
  m.tick({ move: true, x: 640, y: 406 }); m.tick({ move: true, x: 1154, y: 406 }); m.tick(null);
  assert.equal(m.state.nodesDone, 1, 'the frame saw (1154,406) only — node 1 was not struck');
  m.tick({ move: true, x: 640, y: 406 }); m.tick(null);
  m.tick({ move: true, x: 1154, y: 406 }); m.tick(null);
  assert.equal(m.state.nodesDone, 3);
  // A down edge strikes too (BeenTouchDown when no move @0x2008ea-@0x2008fe).
  const dn = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  slideToCurrent(dn);
  dn.tick({ press: true, x: 126, y: 406 }); dn.tick({ x: 126, y: 406 });
  assert.equal(dn.state.nodesDone, 1);
  // The appear frames run the CURRENT proc too (vtbl+0x28 @0x20038c-@0x200392): a trace during the guide counts, and
  // the result check (inert until the timer loops, [+0x124] == 1) then succeeds on the CURRENT entry frame.
  const early = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  for (let i = 0; i < 12; i += 1) early.tick(null);
  assert.equal(early.state.el, ROP6_QTE_ELEMENT_STATE.appear);
  traceFrame(early); traceFrame(early); traceFrame(early);
  assert.equal(early.state.nodesDone, 3);
  assert.equal(early.state.el, ROP6_QTE_ELEMENT_STATE.appear, 'no verdict while the timer has not looped');
  while (early.state.el === ROP6_QTE_ELEMENT_STATE.appear) early.tick(null);
  assert.equal(early.state.frames, 36);
  assert.equal(early.state.el, ROP6_QTE_ELEMENT_STATE.success, 'SUCCESS on the CURRENT entry frame');
});

test('P6-QX slide stays frozen without its geometry or its key (trap #4: never judged, never timed out)', async () => {
  const rows = await slideRows();
  const spec = rows.find((r) => r.block === 3101).spec;
  const noSurf = createRoP6QteModel(spec, {});
  for (let i = 0; i < 400; i += 1) noSurf.tick(null);
  assert.equal(noSurf.verdict(), 0);
  assert.equal(noSurf.state.frozen, 400);
  const noKey = createRoP6QteModel(roP6QteSpec(138, rows[0].args), { ...GEOM_SLIDE });
  for (let i = 0; i < 400; i += 1) noKey.tick(null);
  assert.equal(noKey.verdict(), 0);
  assert.equal(noKey.state.frozen, 400);
});
