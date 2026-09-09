/** P6-FAN unit proofs (pack 6, 회색도시 2): THE FIELD MOVES LIKE THE DEVICE.
 *
 *  The animator is a pure function of (action table, tick): per-object cut
 *  animation + timed fades in guest ticks (paint never advances). Every tick
 *  count below is a THEATER vaddr behavior (`libmyst2.theater.5579f076.arm32`),
 *  proven under the unicorn emulator (`D:/p6-brief/tmp-FAN/fan-emu.py`, FAN1
 *  §2.5) and carried by `src/render/rop6/fan.js`. Record:
 *  `.analysis/rop6/audit/FAN1-field-motion.md`.
 *   - Cut: a cut of duration d paints on d+1 drawn frames; the list wraps to 0
 *     with endFlag = 1 unconditionally (`NextCut @0x24dc44`, MATCH 130/130 on
 *     real set-106 bytes); the in-flight second sprite advances too
 *     (advance = 1 `@0x203da2`).
 *   - SetActionIndex `@0x24db94`: the index stores always; same/negative only
 *     clears endFlag (cut/tick preserved); any other index resets.
 *   - Fades step once per script tick (`ProcEvent_ChangeObjMotion @0x204ec8`),
 *     rate = 100.0f/(float)a in f32 (`Math.fround` or a=3/a=6 swap one tick
 *     early): Hide finishes on Proc #1 (instant), Show takes a calls, Change
 *     from alpha 100 takes a calls except a=3/a=6 (a+1, the out-leg's
 *     +7.62939453125e-06 residue).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  freshRoP6Fan,
  fanSetAction,
  stepRoP6FanCut,
  fanFadeRate,
  stepRoP6FadeHide,
  stepRoP6FadeShow,
  stepRoP6FadeChange,
} from '../src/render/rop6/fan.js';
import { createRoP6CoverLane, ROP6_COVER_COVERED } from '../src/render/rop6/cover.js';
import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { parseRoP6Field, parseRoP6SlmIndex } from '../src/render/rop6/field.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS6 = path.join(HERE, '..', 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } };
};

// A cut of duration d paints on d+1 drawn frames: durations [1, 0] paint
// cut 0 twice, cut 1 once, then wrap (the NextCut @0x24dcd4 tick path).
const DATA_1_0 = { cuts: [{ duration: 1 }, { duration: 0 }], cutCount: 2 };

test('fan cut: duration d paints d+1 frames, then the list wraps to 0 with endFlag = 1 (NextCut @0x24dc44)', () => {
  const fan = freshRoP6Fan(0);
  stepRoP6FanCut(fan, DATA_1_0); // tick 1 <= 1: hold cut 0
  assert.equal(fan.cut, 0);
  assert.equal(fan.tick, 1);
  assert.equal(fan.end, 0);
  stepRoP6FanCut(fan, DATA_1_0); // tick 2 > 1: advance to cut 1
  assert.equal(fan.cut, 1);
  assert.equal(fan.tick, 0);
  assert.equal(fan.end, 0);
  stepRoP6FanCut(fan, DATA_1_0); // tick 1 > 0: advance past the end -> wrap
  assert.equal(fan.cut, 0);
  assert.equal(fan.tick, 0);
  assert.equal(fan.end, 1);
  stepRoP6FanCut(fan, DATA_1_0); // the wrap is unconditional (the loop byte only clears endFlag): cut 0 paints again
  assert.equal(fan.cut, 0);
  assert.equal(fan.tick, 1);
  assert.equal(fan.end, 1);
});

test('fan cut: a missing set / out-of-range data leaves the state untouched (the device guards return 1)', () => {
  const fan = freshRoP6Fan(3);
  fan.cut = 2;
  fan.tick = 4;
  stepRoP6FanCut(fan, null);
  assert.deepEqual([fan.cut, fan.tick, fan.end], [2, 4, 0]);
  stepRoP6FanCut(fan, { cuts: [], cutCount: 0 });
  assert.deepEqual([fan.cut, fan.tick, fan.end], [2, 4, 0]);
});

test('fan cut: the in-flight second sprite advances with the main one (advance = 1 @0x203da2)', () => {
  const fan = freshRoP6Fan(0);
  fan.second = { motion: 1, cut: 0, tick: 0, end: 0, alpha: 0, loop: 0 };
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0);
  assert.equal(fan.cut, 0);
  assert.equal(fan.second.cut, 0);
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0);
  assert.equal(fan.cut, 1);
  assert.equal(fan.second.cut, 1);
});

test('fan set: the same index only clears endFlag (cut/tick preserved @0x24dbba); a new index resets', () => {
  const fan = freshRoP6Fan(2);
  fan.cut = 3;
  fan.tick = 7;
  fan.end = 1;
  fanSetAction(fan, 2);
  assert.deepEqual([fan.motion, fan.cut, fan.tick, fan.end], [2, 3, 7, 0]);
  fanSetAction(fan, 5);
  assert.deepEqual([fan.motion, fan.cut, fan.tick, fan.end], [5, 0, 0, 0]);
});

test('fan cut: the arming-tick hold is selective — {main} holds the main only, {second} the second only', () => {
  const fan = freshRoP6Fan(0);
  fan.second = { motion: 1, cut: 0, tick: 0, end: 0, alpha: 0, loop: 0 };
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0, { main: true, second: false }); // a SetActionIndex reset: the main holds, the second runs
  assert.deepEqual([fan.cut, fan.tick], [0, 0]);
  assert.deepEqual([fan.second.cut, fan.second.tick], [0, 1]);
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0, { main: false, second: true }); // a kind-2 arm: the main runs, the fresh second holds
  assert.deepEqual([fan.cut, fan.tick], [0, 1]);
  assert.deepEqual([fan.second.cut, fan.second.tick], [0, 1]);
  stepRoP6FanCut(fan, DATA_1_0, DATA_1_0, null); // any other arm advances both, like the device's draw-then-advance
  assert.deepEqual([fan.cut, fan.tick], [1, 0]);
  assert.deepEqual([fan.second.cut, fan.second.tick], [1, 0]);
});

test('fan set: a negative / out-of-range index still stores, clearing endFlag only (@0x24db94)', () => {
  const fan = freshRoP6Fan(2);
  fan.cut = 3;
  fan.tick = 7;
  fanSetAction(fan, -1);
  assert.deepEqual([fan.motion, fan.cut, fan.tick, fan.end], [-1, 3, 7, 0]);
});

test('fan rate: 100.0f/(float)a in f32 (the port stepper MUST use f32, FAN1 §2.5)', () => {
  assert.equal(fanFadeRate(5), 20);
  assert.equal(fanFadeRate(6), Math.fround(100 / 6));
  assert.equal(fanFadeRate(3), Math.fround(100 / 3));
});

test('fan hide: kind 0 with a > 1 hides INSTANTLY on Proc #1 (__ProcChangeAction_Hide @0x203758)', () => {
  const r = stepRoP6FadeHide({ out: 0, rate: fanFadeRate(10) }); // [st+4] starts 0.0: 1 shipped site 45055[6] uid 5 a=10
  assert.deepEqual(r, { done: true, alpha: 0, show: 0 });
});

test('fan show: kind 1 takes a Proc calls, final alpha 100 (ships ZERO timed sites)', () => {
  const run = (a) => {
    const fade = { out: 0, rate: fanFadeRate(a) }; // ChangeMotion kind 1: [st+4] = 0.0 @0x203c80
    const alphas = [];
    for (let i = 0; i < a; i += 1) alphas.push(stepRoP6FadeShow(fade));
    return alphas;
  };
  assert.deepEqual(run(5).map((r) => r.alpha), [20, 40, 60, 80, 100]);
  assert.equal(run(5)[4].done, true);
  assert.equal(run(5)[3].done, false);
  assert.deepEqual(run(3).map((r) => [r.alpha, r.done]), [[33, false], [67, false], [100, true]]);
});

test('fan change: kind 2 cross-ramps and swaps on Proc #a (a=2/4/5/10/20 exact)', () => {
  const run = (a, start = 100) => {
    const fade = { out: start, inn: 0, rate: fanFadeRate(a) }; // [st+4] = current main alpha @0x203c22
    const seq = [];
    for (let i = 0; i < a; i += 1) seq.push(stepRoP6FadeChange(fade));
    return seq;
  };
  assert.deepEqual(run(5).map((r) => [r.alpha, r.alpha2, r.done]), [
    [80, 20, false], [60, 40, false], [40, 60, false], [20, 80, false], [0, 100, true],
  ]);
  assert.deepEqual(run(2).map((r) => [r.alpha, r.alpha2, r.done]), [[50, 50, false], [0, 100, true]]);
  assert.deepEqual(run(4).map((r) => [r.alpha, r.alpha2, r.done]), [
    [75, 25, false], [50, 50, false], [25, 75, false], [0, 100, true],
  ]);
  const r10 = run(10);
  assert.equal(r10.filter((r) => !r.done).length, 9);
  assert.deepEqual([r10[0].alpha, r10[0].alpha2, r10[9].done], [90, 10, true]);
  assert.equal(run(20)[19].done, true);
  assert.equal(run(20)[18].done, false);
});

test('fan change: a=3/a=6 swap one tick LATE (the out-leg f32 residue +7.62939453125e-06)', () => {
  const run = (a) => {
    const fade = { out: 100, inn: 0, rate: fanFadeRate(a) };
    const seq = [];
    for (let i = 0; i < a + 1; i += 1) seq.push(stepRoP6FadeChange(fade));
    return seq;
  };
  assert.deepEqual(run(3).map((r) => [r.alpha, r.alpha2, r.done]), [
    [67, 33, false], [33, 67, false], [0, 100, false], [0, 100, true],
  ]);
  assert.deepEqual(run(6).map((r) => [r.alpha, r.alpha2, r.done]), [
    [83, 17, false], [67, 33, false], [50, 50, false], [33, 67, false], [17, 83, false],
    [0, 100, false], [0, 100, true],
  ]);
});

test('fan change: re-armed at alpha 40 (a=5) the in-leg dominates: still 5 Procs', () => {
  const fade = { out: 40, inn: 0, rate: fanFadeRate(5) };
  const seq = [];
  for (let i = 0; i < 5; i += 1) seq.push(stepRoP6FadeChange(fade));
  assert.deepEqual(seq.map((r) => [r.alpha, r.alpha2, r.done]), [
    [20, 20, false], [0, 40, false], [0, 60, false], [0, 80, false], [0, 100, true],
  ]);
});

test('fan nudge: Update_N MoveField lands on tick N+1 (Draw_N shows pre-Update; -11 total)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadFieldBytes(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin'))), 1);
  loop.fieldPan(100, 0); // map 1 is 1536 wide ([0,256]): the -x wipe runs unclamped
  assert.equal(loop.fieldView().cam.x, 100);
  loop.startBlock(2007); // CoverIn sub 2 speed 10, then CoverOut (the front-story wipe pair)
  const seen = [];
  for (let i = 0; i < 120; i += 1) {
    const r = loop.tick();
    const cv = loop.coverView();
    seen.push({ waits: r.waits || [], seg: cv.seg ? { ...cv.seg } : null, camx: loop.fieldView().cam.x });
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status !== 'busy' && r.status !== 'running') break;
    if (cv.seg && cv.seg.id === 1 && cv.seg.f >= 5) break;
  }
  const t0 = seen.findIndex((e) => e.seg && e.seg.id === 1 && e.seg.f === 0);
  assert.ok(t0 > 0, 'the wipe arms (seg 1:2/10 f0 sampled)');
  assert.equal(seen[t0].camx, 100, 'the Draw_0 tick shows the pre-Update cam (nudge_0 stages, invisible)');
  assert.deepEqual(seen.slice(t0 + 1, t0 + 6).map((e) => e.camx), [99, 97, 94, 89, 89],
    'ticks f1..f5: the staged -1/-2/-3/-5 land one tick late, then silence (-11 total @0x19d83a-@0x19d8aa)');
});

test('fan cover: saveLevel is -1 idle / 0 busy; coverd rests at sub 20 (PlayEffect_Coverd @0x1a68dc)', () => {
  const lane = createRoP6CoverLane();
  assert.equal(lane.saveLevel(), -1, 'idle: save[0] = 0xff (GetEffectSaveData @0x1a64b8)');
  assert.equal(lane.snapshot(), null, 'idle: no snapshot to carry');
  assert.equal(lane.coverd(0), true, 'idle: Coverd news a cover at rest, return 1 (@0x1a6900-@0x1a6904)');
  assert.equal(lane.saveLevel(), 0, 'busy: save[0] = the level');
  assert.equal(lane.step().sub, ROP6_COVER_COVERED, 'Init(sub=0x14=20, speed=0): the next frame is fully covered');
  assert.equal(lane.view().sub, ROP6_COVER_COVERED, 'the rest state paints sub 20');
  assert.equal(lane.coverd(0), false, 'an active cover -> no-op, return 0 (@0x1a68ec)');
  assert.equal(lane.view().sub, ROP6_COVER_COVERED, 'the no-op touches nothing');
});

test('fan cover: a mid-wipe snapshot restores exactly and runs on identically (the PORT extension, FAN1 §2.4)', () => {
  const a = createRoP6CoverLane();
  a.push(167, 2, 10);
  a.step();
  a.step();
  a.step();
  const snap = a.snapshot();
  assert.ok(snap && snap.active && snap.active.sub === 2, 'mid-wipe: a live sub-2 snapshot');
  const b = createRoP6CoverLane();
  assert.equal(b.restore(snap), true, 'a well-formed snapshot restores');
  for (let i = 0; i < 6; i += 1) {
    const va = a.step();
    const vb = b.step();
    assert.deepEqual([vb.sub, vb.kind, vb.ops.length], [va.sub, va.kind, va.ops.length], `step ${i}: the restored lane runs on identically`);
  }
  assert.equal(b.restore(null), false, 'null restores nothing');
  assert.equal(b.restore({ active: { sub: 99, speed: 1, cnt: 0, a: { x: 0, y: 0, vx: 0, vy: 0 }, b: { x: 0, y: 0, vx: 0, vy: 0 } }, queue: [], seg: null }), false, 'a bad sub restores nothing');
  assert.equal(b.restore({ active: null, queue: [{ op: 167, a: 'x', speed: 1 }], seg: null }), false, 'a bad queue entry restores nothing');
});

test('fan first window: a ShowField moment paints cut 0 exactly durs[0]+1 frames (31 for map-21 uid 17), never 32 (K-FAN21)', async () => {
  // THEATER (blob bytes): ShowField creates the objects, then the frame's Draw
  // paints cut [spr+6] and NextCut advances (advance = 1 @0x203d66/@0x203da2,
  // NextCut iff advance != 0 @0x24de50, hold iff duration >= ++tick
  // @0x24dcae-@0x24dcb0) — no leg exempts the first Draw, so the first window
  // holds durs[0]+1 like every window. The port used to paint (0,0) twice on a
  // mid-tick swap (the swap tick's record-default cut 0 + the next tick's
  // fresh fan (0,0): 32 = 1 record + 31 fan); the swap now seeds fresh clocks
  // whose next fanTick performs the swap tick's deferred NextCut.
  const slmIds = Array.from(parseRoP6SlmIndex(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')))).ids);
  const recordBytes = (map) => {
    const f = slmIds.indexOf(map);
    assert.ok(f >= 0, `map ${map} is in slm.png/0.bin`);
    return new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', `1_${f}.bin`)));
  };
  const rec21 = parseRoP6Field(recordBytes(21), 21);
  const child = rec21.children.find((c) => c.uid === 17);
  assert.ok(child && child.type === 3, 'map 21 uid 17 is a sprite child');
  const sprites = new Map();
  const ensureSet = (setNo) => {
    if (!sprites.has(setNo)) {
      sprites.set(setNo, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', `1_${setNo}.bin`))), setNo));
    }
    return sprites.get(setNo);
  };
  const durs = ensureSet(child.setNo).spriteDatas[child.motion].cuts.map((c) => c.duration);
  assert.deepEqual(durs, [30, 2, 1, 0, 1, 2, 50, 0, 0, 0, 100, 10], 'uid 17 durations are the staged bytes');
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites, artReady: () => true });
  for (const m of [0, 1, 4, 9, 21]) {
    loop.preloadFieldBytes(recordBytes(m), m);
    for (const c of parseRoP6Field(recordBytes(m), m).children) if (c.type === 3 && Number.isInteger(c.setNo)) ensureSet(c.setNo);
  }
  loop.startEpisode({ epiNum: 0, goalIdx: -1 }); // entry-new (the browser twin arms goal -1)
  loop.mapFirstScript(); // fireStart (RunMapFirstScript @0x177a28)
  const cuts = [];
  for (let i = 0; i < 3000 && cuts.length < 45; i += 1) {
    const r = loop.tick();
    const hf = loop.holdField();
    if (hf && Number.isInteger(hf.map)) {
      loop.preloadFieldBytes(recordBytes(hf.map), hf.map);
      for (const c of parseRoP6Field(recordBytes(hf.map), hf.map).children) if (c.type === 3 && Number.isInteger(c.setNo)) ensureSet(c.setNo);
    }
    const fs = loop.fieldState();
    if (fs.loaded && fs.fieldNo === 21) {
      const op = loop.sceneView().fieldOps.find((o) => o && o.uid === 17);
      assert.ok(op, `uid 17 paints on map 21 (frame ${loop.frame})`);
      cuts.push(op.cut);
    }
    const waits = r.waits || [];
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
    else if (waits.includes('itempop')) loop.closePopup();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'seam' || r.status === 'refused') break;
  }
  assert.ok(cuts.length >= 40, `uid 17 sampled on >= 40 frames (${cuts.length})`);
  const firstRun = cuts.findIndex((c) => c !== 0);
  assert.equal(firstRun, durs[0] + 1, `the first cut-0 window holds exactly ${durs[0] + 1} frames (got ${firstRun})`);
  assert.deepEqual(cuts.slice(firstRun, firstRun + durs[1] + 1), new Array(durs[1] + 1).fill(1), 'cut 1 holds exactly durs[1]+1 frames');
});

test('fan first window: a directly applied field paints cut 0 exactly durs[0]+1 frames (loadFieldBytes, K-FAN21)', async () => {
  const slmIds = Array.from(parseRoP6SlmIndex(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')))).ids);
  const f = slmIds.indexOf(21);
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const sprites = new Map();
  sprites.set(431, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', '1_431.bin'))), 431));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites, artReady: () => true });
  assert.equal(loop.loadFieldBytes(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', `1_${f}.bin`))), 21).loaded, true);
  const cuts = [];
  for (let i = 0; i < 40; i += 1) {
    loop.tick();
    cuts.push(loop.sceneView().fieldOps.find((o) => o && o.uid === 17).cut);
  }
  assert.equal(cuts.findIndex((c) => c !== 0), 31, `the direct path holds cut 0 exactly 31 frames (got ${cuts.findIndex((c) => c !== 0)})`);
});

test('fan cover: saveManual carries cover/coverSnap and loadManual restores the rest (SetEffect_bySaveData @0x1a6ba4)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2009);
  for (let i = 0; i < 60; i += 1) { const r = loop.tick(); if ((r.waits || []).includes('text')) break; }
  assert.ok(loop.saveManual({ netOk: true }).saved, 'an idle save lands');
  const idle = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const ri = idle.loadManual({ confirm: true });
  assert.equal(ri.position.cover, -1, 'idle: save[0] = -1 (0xff), no snapshot');
  assert.equal(ri.position.coverSnap, null, 'idle: no snapshot carried');
  assert.equal(idle.coverView().sub, null, 'idle: nothing restores, the lane stays idle');
  assert.equal(loop.restoreCoverSnap({ cover: 0 }), true, 'a bare level >= 0 coverds (save[0]s8 >= 0 -> PlayEffect_Coverd @0x1a6ba8)');
  loop.tick(); // the lane steps inside the tick; the parked text wait holds the script
  assert.equal(loop.coverView().sub, ROP6_COVER_COVERED, 'the rest state is sub 20, fully covered, no animation');
  assert.ok(loop.saveManual({ netOk: true }).saved, 'a covered save lands');
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const r2 = loop2.loadManual({ confirm: true });
  assert.equal(r2.position.cover, 0, 'the level rides the envelope PORT-CARRIED (native offsets unshifted)');
  assert.equal(loop2.coverView().sub, ROP6_COVER_COVERED, 'Continue lands behind the restored cover, not behind black');
  assert.equal(loop2.restoreCoverSnap({ cover: -1 }), false, '-1 restores nothing');
  assert.equal(loop2.restoreCoverSnap(null), false, 'null restores nothing, never throws');
});
