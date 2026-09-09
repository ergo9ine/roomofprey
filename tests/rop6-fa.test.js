/** P6-FA unit proofs (pack 6, 회색도시 2): WHAT THE PLAYER SEES ON THE FIELD.
 *
 *  Every byte claim is a THEATER vaddr (`libmyst2.theater.5579f076.arm32`, the
 *  build the device runs). Record: `.analysis/rop6/audit/FA1-field-art.md`.
 *   - F4 cover wipes: `render/rop6/cover.js` replays GameEffectObj_Cover exactly
 *     as the THEATER code runs it (fixture = that code executed under an ARM
 *     emulator for every shipped (subtype, speed) pair), and the loop steps one
 *     object per tick behind the VM poll.
 *   - F2 object retarget: the op122/123/124 emits carry kind + the motion from
 *     s16@12 (the old emit applied the kind 2 as the data index), and the loop's
 *     objMotion keeps the END state per (shown field, uid).
 *   - F6 the numeric sprite painter is positional; out of range draws nothing.
 *   - F5 the inventory icon size is a scale percent of the 120x120 icon.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Cover, createRoP6CoverLane, ROP6_COVER_RSC, ROP6_COVER_COVERED, ROP6_COVER_ARGB } from '../src/render/rop6/cover.js';
import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { createRoP6Session, rop6ChunksFromDecode } from '../src/game/rop6/vm.js';
import { parseRoP6ScriptFile } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { createRoP6GameSwitch } from '../src/game/rop6/save.js';
import { parseRoP6SpriteSet, describeRoP6IndexWithActionID } from '../src/render/rop6/sprite.js';
import { paintRoP6Scene } from '../src/render/rop6/scene.js';
import { paintRoP6CutOp } from '../src/render/rop6/paint.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import { parseFttContainer, decodeFttEntry, parseImageMappings, parseImageInfos } from '../src/render/rop6/ftt.js';
import { parseRoP6Field, parseRoP6SlmIndex } from '../src/render/rop6/field.js';
import { ROP6_INVEN_ICON_SIZE, rop6InvenIconDrawSize } from '../src/render/rop6/inven-paint.js';
import { ROP6_INVEN_ROW } from '../src/ui/rop6/inven.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const readA6 = (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => readA6(rel);
const SURFACE = { width: 1280, height: 768 };
const COVER_FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-cover', 'theater-cover-traces.json'), 'utf8'));

const encOp = (d) => (d.op === 'sprite' ? `S${d.set}/${d.data}@${d.x},${d.y}` : (d.rect ? `F${d.rect.join(',')}` : 'F*'));

// ---------------------------------------------------------------------------
// F4: the cover object vs the THEATER code itself
// ---------------------------------------------------------------------------

test('fa cover: the resource table is the one InitResourceDataTable @0x19d1f4 writes (emulated readback)', () => {
  assert.deepEqual(ROP6_COVER_RSC.map((p) => [...p]), COVER_FIXTURE.table, 's_arRscData @0xa06954 after the emulated InitResourceDataTable');
  assert.equal(ROP6_COVER_COVERED, 20);
  assert.equal(ROP6_COVER_ARGB, 0xff000000);
});

test('fa cover: every fixture pair (the 85 shipped + 26 never shipped) replays the THEATER Draw/Update frame by frame (111 pairs)', () => {
  const combos = Object.entries(COVER_FIXTURE.combos);
  // V-FA mustFix 2: the old "108 shipped pairs" was a grid (18 subtypes x speeds {1,4,6,8,10,12})
  // holding 82 shipped pairs + 26 never shipped; the 3 shipped pairs it lacked (3:2, 10:11, 13:2)
  // were run through the same THEATER code under the emulator and added (the census test below).
  assert.equal(combos.length, 111, '85 shipped (subtype, speed) pairs + 26 never shipped');
  let frames = 0;
  for (const [key, c] of combos) {
    const [sub, speed] = key.split(':').map(Number);
    const cv = createRoP6Cover();
    cv.init(sub, speed);
    for (let i = 0; i < c.frames.length; i += 1) {
      const ops = cv.draw().map(encOp).join(' ');
      const up = cv.update();
      const got = `${ops}|${up.nudge ? `M${up.nudge.dx},${up.nudge.dy}` : ''}|${cv.sub}/${cv.fin}/${cv.cnt}`;
      assert.equal(got, c.frames[i], `pair ${key} frame ${i}`);
      frames += 1;
    }
  }
  assert.ok(frames > 1000, `${frames} frames compared`);
});

test('fa cover: CoverIn ends COVERED (whole-target black) and stays; CoverOut ends finished', () => {
  const cin = createRoP6Cover();
  cin.init(3, 1); // the commonest op167 (3,1): 214 sites
  assert.deepEqual(cin.draw(), [{ op: 'sprite', set: 51, data: 0, x: 0, y: 384 }, { op: 'fill', rect: [0, 0, -100, 768], argb: ROP6_COVER_ARGB }]);
  cin.update();
  cin.update(); // speed reached -> ChangeSubType(20) @0x19d830
  assert.equal(cin.sub, ROP6_COVER_COVERED);
  for (let i = 0; i < 5; i += 1) {
    assert.deepEqual(cin.draw(), [{ op: 'fill', rect: null, argb: ROP6_COVER_ARGB }], 'Draw_Covered @0x19c51c fills the whole target');
    cin.update();
  }
  assert.equal(cin.fin, 0, 'Update_Covered @0x19c518 is bx lr: the cover never finishes by itself');
  const cout = createRoP6Cover();
  cout.init(13, 1); // the commonest op168 (3,1): 254 sites -> subtype 13
  cout.update();
  cout.update();
  assert.equal(cout.fin, 1, 'Update_Normal @0x19d7e2 marks a CoverOut finished');
});

test('fa cover: an out-of-range subtype keeps the Dummy pair (draws nothing, never finishes) — @0x19d5e2', () => {
  const cv = createRoP6Cover();
  cv.init(30, 6);
  for (let i = 0; i < 12; i += 1) { assert.deepEqual(cv.draw(), []); cv.update(); }
  assert.equal(cv.fin, 0);
});

test('fa cover lane: CoverIn->CoverOut in one tick keep the device order behind the @0x19881a poll; CoverIn while active is a no-op', () => {
  const lane = createRoP6CoverLane();
  lane.push(167, 2, 10); // 2009[23] op167 (2,0,10,0)
  lane.push(168, 3, 1); // 2009[34] op168 (3,0,1,0) -> subtype 13
  const seen = [];
  for (let f = 0; f < 16; f += 1) {
    const s = lane.step();
    seen.push(`${s.applied.join(',')}|${s.ops.map(encOp).join(' ')}|${s.sub}`);
  }
  const exp2 = COVER_FIXTURE.combos['2:10'].frames;
  // speed 10: the wipe-in draws 11 frames (the start + 10 moves) and turns covered in frame 10's Update
  for (let f = 0; f <= 10; f += 1) assert.equal(seen[f].split('|')[1], exp2[f].split('|')[0], `wipe-in frame ${f} = THEATER (2,10)`);
  assert.equal(seen[0].split('|')[0], 'in:2/10', 'the CoverIn applies first');
  for (let f = 1; f <= 10; f += 1) assert.equal(seen[f].split('|')[0], '', `frame ${f}: the CoverOut waits (poll: active, subtype != 20)`);
  assert.equal(seen[10].split('|')[2], '20', 'frame 10 Update: covered (ChangeSubType(20) @0x19d830)');
  assert.ok(seen[11].startsWith('out:reinit:13/1|'), `frame 11: the poll opens and the CoverOut re-inits the covered object (${seen[11]})`);
  const exp13 = COVER_FIXTURE.combos['13:1'].frames;
  assert.equal(seen[11].split('|')[1], exp13[0].split('|')[0], 'the wipe-out frame 0 = THEATER (13,1)');
  assert.equal(seen[12].split('|')[1], exp13[1].split('|')[0], 'the wipe-out frame 1 = THEATER (13,1)');
  assert.equal(seen[12].split('|')[2], 'null', 'the finished CoverOut is removed in that Update (GameEffectManager::Update @0x1a6ad2)');
  assert.equal(seen[13], '||null', 'nothing left to draw');
  const lane2 = createRoP6CoverLane();
  lane2.push(167, 3, 1);
  lane2.step();
  lane2.step(); // covered now
  lane2.push(167, 0, 6); // CoverIn while active -> no-op (@0x1a69a0)
  const s = lane2.step();
  assert.deepEqual(s.applied, ['in:ignored-active:20']);
  assert.deepEqual(s.ops, [{ op: 'fill', rect: null, argb: ROP6_COVER_ARGB }]);
  lane2.reset();
  assert.deepEqual(lane2.step().ops, []);
});

// ---------------------------------------------------------------------------
// F2: op122/123/124 — the VM emits and the loop's END state
// ---------------------------------------------------------------------------

let CHUNKS = null;
function realChunks() {
  if (!CHUNKS) CHUNKS = rop6ChunksFromDecode(parseRoP6ScriptFile(readA6('blobs/script000.png/container.bin'), { decompress: (p) => decompressLzmaAlone(p) }));
  return CHUNKS;
}

test('fa vm: the REAL block 4021 op122 (command 14, uid 13) emits kind 2 and motion = s16@12 = 1 (the old emit said 2)', () => {
  const sess = createRoP6Session({ chunks: realChunks() });
  sess.loadDefOffset(4000, false);
  sess.fireBlock(4021);
  const verbOf = { printpopup: 'resolvePrintPopup', itempop: 'closePopup', mono: 'resolveMono', talk: 'resolveTalk', fadestate: 'resolveFade', effect: 'resolveEffect', cover: 'resolveCover', effwait: 'resolveEffWait', staff: 'resolveStaff', cutin: 'resolveCutIn', goal: 'resolveGoal', obj: 'resolveObj', camera: 'resolveCamera', camera2: 'resolveCamera', field: 'resolveField', fieldzoom: 'resolveField', flashlightcam: 'resolveField', flashlight: 'resolveFlashLight', network: 'resolveNet', clear: 'resolveNet', costume: 'resolveNet' };
  const objs = [];
  for (let i = 0; i < 3000; i += 1) {
    const st = sess.tick(1000 + i * 16);
    for (const e of sess.takeEvents()) if (e.k === 'obj') objs.push(e);
    for (const w of st.waits || []) {
      if (w === 'delay') continue;
      if (w === 'text') { sess.advanceText(); continue; }
      const v = verbOf[w];
      if (v) sess[v]();
    }
    if (st.status === 'done' || st.status === 'refused' || st.status === 'seam') break;
  }
  const o = objs.find((e) => e.op === 122 && e.uid === 13);
  assert.ok(o, `op122 uid 13 emitted (${JSON.stringify(objs.map((e) => [e.op, e.uid]))})`);
  assert.equal(o.kind, 2, 'stub @0x19b848: movs r2,#2 @0x19b85e is the KIND');
  assert.equal(o.motion, 1, 'the motion is b = s16@12 (r6 -> stack arg @0x19b858/@0x19b86a)');
  assert.equal(o.a, 1);
  assert.equal(o.b, 1);
  // map 4's uid 13 is a sprite child whose set has 2 datas: motion 1 exists, the old motion 2 did not.
  const ids = Array.from(parseRoP6SlmIndex(readA6('blobs/slm.png/0.bin')).ids);
  const f4 = parseRoP6Field(readA6(`blobs/slm.png/1_${ids.indexOf(4)}.bin`), 4);
  const child = f4.children.find((c) => c.uid === 13 && c.type === 3);
  const set = parseRoP6SpriteSet(readA6(`blobs/sprite.png/1_${child.setNo}.bin`), child.setNo);
  assert.equal(set.spriteDatas.length, 2, `set ${child.setNo} has 2 datas`);
  assert.ok(o.motion < set.spriteDatas.length, 'b names a data the set has');
});

const synthCmdP = (op, fwd, args) => {
  const h = new Uint8Array(8 + fwd);
  h[0] = op & 0xff; h[1] = (op >> 8) & 0xff; h[2] = fwd;
  for (let i = 0; i < args.length; i += 1) h[8 + i] = args[i] & 0xff;
  return h;
};
function syntheticBoot(sceneCmds) {
  const parts = [];
  let prevFwd = 0;
  const push = (h) => { h[3] = prevFwd; prevFwd = h[2]; parts.push(h); };
  push(synthCmdP(1, 4, [1000 & 0xff, (1000 >> 8) & 0xff, 0, 0])); // block 1000
  for (const c of sceneCmds) push(c);
  const len = parts.reduce((a, p) => a + p.length, 0);
  const stream = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  return {
    chunks: new Map([[1, { stream: ranges, bank: 0 }], [2, { stream, bank: len }]]),
    gameSwitch: createRoP6GameSwitch({}),
    entry: { note: 'synthetic p6-FA object/cover wiring (real op layouts, constructed order)' },
    ctx2dOf: () => null,
  };
}
let BOOT = null;
async function realBoot() {
  if (!BOOT) BOOT = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return BOOT;
}
function driveSynthetic(loop, max = 400) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

test('fa loop: objMotion keeps the op122/123/124 END state per SHOWN field (kind, motion = b, visibility, flag = s8@14==0)', async () => {
  const b = await realBoot();
  const cmds = [
    synthCmdP(122, 8, [13, 0, 1, 0, 1, 0, 0, 0]), // uid 13, a 1 (immediate), b 1, s8@14 0 -> flag 1: Show(1) + motion 1
    synthCmdP(122, 8, [5, 0, 6, 0, 0, 0, 1, 0]), // uid 5, a 6 (timed cross-fade), b 0, s8@14 1 -> flag 0, Show untouched
    synthCmdP(123, 4, [7, 0, 1, 0]), // uid 7: kind 0, a 1 -> Show(0)
    synthCmdP(124, 8, [9, 0, 0, 0, 2, 0, 0, 0]), // uid 9: kind 1, a 0 -> Show(1) + motion 2
    synthCmdP(2, 0, []),
  ];
  const loop = createRoP6PlayLoop({ boot: syntheticBoot(cmds), tables: b.tables, surface: SURFACE });
  const ids = Array.from(parseRoP6SlmIndex(readA6('blobs/slm.png/0.bin')).ids);
  const f4 = readA6(`blobs/slm.png/1_${ids.indexOf(4)}.bin`);
  const f1 = readA6(`blobs/slm.png/1_${ids.indexOf(1)}.bin`);
  assert.equal(loop.loadFieldBytes(f4, 4).refusal ?? null, null, 'map 4 shown');
  loop.startBlock(1000);
  const r = driveSynthetic(loop);
  assert.equal(r.status, 'done', 'the obj parks release (motion) and the block drains');
  const pick = (m) => (m ? { kind: m.kind, motion: m.motion, a: m.a, b: m.b, flag: m.flag, visible: m.visible, op: m.op } : null);
  assert.deepEqual(pick(loop.objMotion(13)), { kind: 2, motion: 1, a: 1, b: 1, flag: 1, visible: true, op: 122 });
  assert.deepEqual(pick(loop.objMotion(5)), { kind: 2, motion: 0, a: 6, b: 0, flag: 0, visible: null, op: 122 }, 'timed leg: Show untouched (@0x203c0e-0x203c70)');
  assert.deepEqual(pick(loop.objMotion(7)), { kind: 0, motion: null, a: 1, b: 0, flag: 0, visible: false, op: 123 }, 'Show(0) @0x203bf0');
  assert.deepEqual(pick(loop.objMotion(9)), { kind: 1, motion: 2, a: 0, b: 2, flag: 1, visible: true, op: 124 });
  // the live object is the SHOWN field's: map 1's uid 13 is another object
  assert.equal(loop.loadFieldBytes(f1, 1).refusal ?? null, null, 'map 1 shown');
  assert.equal(loop.objMotion(13), null, 'uid 13 on map 1 inherits nothing from map 4');
  assert.equal(loop.loadFieldBytes(f4, 4).refusal ?? null, null, 'map 4 shown again');
  assert.equal(loop.objMotion(13).motion, 1, 'map 4 keeps its retarget');
});

test('fa loop: the cover lane steps one device frame per tick and the host reads coverView()', async () => {
  const b = await realBoot();
  const cmds = [
    synthCmdP(167, 4, [3, 0, 6, 0]), // CoverIn (3,6): 85 shipped sites
    synthCmdP(2, 0, []),
  ];
  const loop = createRoP6PlayLoop({ boot: syntheticBoot(cmds), tables: b.tables, surface: SURFACE });
  loop.startBlock(1000);
  const views = [];
  for (let i = 0; i < 12; i += 1) {
    loop.tick();
    const v = loop.coverView();
    views.push(v.ops.map(encOp).join(' '));
  }
  const exp = COVER_FIXTURE.combos['3:6'].frames.map((f) => f.split('|')[0]);
  const start = views.findIndex((v) => v !== '');
  assert.ok(start >= 0, 'the cover appears');
  for (let f = 0; f < 7; f += 1) assert.equal(views[start + f], exp[f], `tick ${start + f} = THEATER (3,6) frame ${f}`);
  assert.equal(views[start + 8], 'F*', 'then the whole target stays black');
  loop.startBlock(1000);
  assert.deepEqual(loop.coverView().ops, [], 'a host-named scene starts with no cover object');
});

test('fa loop: shipped blocks 2014/3018/4021/8002 — every cover the loop steps equals the THEATER trace, frame by frame', async () => {
  const b = await realBoot();
  const want = {
    2014: ['in:2/6', 'out:reinit:12/8', 'in:2/8', 'out:reinit:13/1'],
    3018: ['in:4/6', 'out:reinit:13/6', 'in:3/6', 'out:reinit:13/1'],
    4021: ['in:3/6', 'out:reinit:13/1'],
    8002: ['in:3/1', 'out:reinit:15/8'],
  };
  for (const blk of Object.keys(want).map(Number)) {
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
    loop.startBlock(blk);
    const log = [];
    let r = null;
    for (let i = 0; i < 4000; i += 1) {
      r = loop.tick();
      const v = loop.coverView();
      log.push({ applied: v.applied, ops: v.ops.map(encOp).join(' ') });
      const w = r.waits || [];
      if (w.includes('text')) loop.advanceText();
      else if (w.includes('choice')) loop.answerChoice(0);
      else if (w.includes('itempop')) loop.closePopup();
      else if (w.includes('printpopup')) loop.resolvePrintPopup();
      if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
    }
    for (let i = 0; i < 20; i += 1) { loop.tick(); const v = loop.coverView(); log.push({ applied: v.applied, ops: v.ops.map(encOp).join(' ') }); }
    assert.equal(r.status, 'done', `block ${blk} plays to done`);
    const segs = [];
    log.forEach((e, at) => { for (const a of e.applied) segs.push({ at, a }); });
    assert.deepEqual(segs.map((s) => s.a), want[blk], `block ${blk}: the cover ops the lane applied, in the device order`);
    for (const s of segs) {
      const m = /(\d+)\/(\d+)$/.exec(s.a);
      const frames = COVER_FIXTURE.combos[`${m[1]}:${m[2]}`].frames;
      for (let k = 0; k <= +m[2]; k += 1) assert.equal(log[s.at + k].ops, frames[k].split('|')[0], `block ${blk} ${s.a} frame ${k} = THEATER`);
    }
  }
});

// ---------------------------------------------------------------------------
// F6: the numeric painter is positional; out of range draws nothing
// ---------------------------------------------------------------------------

function countingCtx() {
  const calls = [];
  const target = { canvas: { width: 1280, height: 768 } };
  const ctx = new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      return (...args) => { calls.push({ k, args }); };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return { ctx, calls };
}

test('fa scene: SetSprite/ChangeAction are positional — set 525 (1 data) paints motion 0 and NOTHING for motion 1/2', async () => {
  const set = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_525.bin'), 525);
  assert.equal(set.spriteDatas.length, 1, 'SET_09 row 10 -> sprite 525 has ONE data');
  const loader = createRop6AssetLoader({ fetchBytes });
  const imgs = new Map();
  for (const part of set.frames[set.spriteDatas[0].cuts[0].frame].parts) {
    imgs.set(part.image, await loader.loadImage(set.header.imageSetNo, part.image));
  }
  const deps = { set: (s) => (s === 525 ? set : null), image: (s, i) => (s === set.header.imageSetNo ? imgs.get(i) ?? null : null) };
  const paintOne = (motion) => {
    const { ctx, calls } = countingCtx();
    const res = paintRoP6Scene(ctx, { ops: [{ op: 'sprite', set: 525, motion, x: 640, y: 384 }] }, deps);
    return { painted: res.painted ?? res, draws: calls.filter((c) => c.k === 'drawImage').length };
  };
  const m0 = paintOne(0);
  assert.ok(m0.draws > 0, `motion 0 draws (${m0.draws})`);
  for (const m of [1, 2, -1]) {
    const r = paintOne(m);
    assert.equal(r.draws, 0, `motion ${m} draws nothing (ChangeAction @0x1f4206-0x1f4212 / GetCutCount @0x24ddf0) — the old fallback painted data 0`);
  }
});

test('fa sprite: the action id is record u16@2 (SetSpriteDataInfo @0x24b832 -> data+6, compared @0x24d6b0)', () => {
  const s = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_135.bin'), 135);
  const raw = readA6('blobs/sprite.png/1_135.bin');
  for (const d of s.spriteDatas) {
    assert.equal(d.actionId, raw[d.at + 2] | (raw[d.at + 3] << 8), 'u16@2');
    assert.equal(d.unknown4, raw[d.at + 4] | (raw[d.at + 5] << 8), 'u16@4');
  }
  assert.equal(describeRoP6IndexWithActionID(s.spriteDatas, 2), 2, 'the by-id lookup reads u16@2');
});

test('fa sprite: data1 bit 0 mirrors the cut around the draw point (DrawCut @0x24d2b8 -> flModelMatrixTansformWithAxis @0x27f302)', async () => {
  // cover sprite 51: data 0 and data 1 share frame 0 and cut link 0; only data1 differs (0 / 1)
  const set = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_51.bin'), 51);
  assert.deepEqual(set.spriteDatas.map((d) => [d.data1, d.cuts[0].frame, d.cuts[0].link]), [[0, 0, 0], [1, 0, 0]]);
  const loader = createRop6AssetLoader({ fetchBytes });
  const img0 = await loader.loadImage(set.header.imageSetNo, 0);
  assert.deepEqual([img0.w ?? img0.width, img0.h ?? img0.height], [300, 451], 'image set 63 / 0');
  const deps = { set: (s) => (s === 51 ? set : null), image: (s, i) => (s === set.header.imageSetNo && i === 0 ? img0 : null) };
  const run = (dataIdx) => {
    const { ctx, calls } = countingCtx();
    const r = paintRoP6CutOp(ctx, { set: 51, dataIdx, cutIdx: 0, x: 400, y: 384 }, deps);
    return { r, draws: calls.filter((c) => c.k === 'drawImage').map((c) => c.args.slice(1, 3)), mirrors: calls.filter((c) => c.k === 'scale' && c.args[0] === -1).length };
  };
  const d0 = run(0);
  const d1 = run(1);
  assert.deepEqual(d0.draws, [[400 - 130, 384 - 450], [400 - 130, 384]], 'data 0: parts at point + part offset');
  assert.equal(d0.mirrors, 0);
  assert.deepEqual(d1.draws, [[2 * 400 - (400 - 130) - 300, 384 - 450], [2 * 400 - (400 - 130) - 300, 384]], 'data 1: x mirrored around the draw point, y untouched');
  assert.equal(d1.mirrors, 2, 'each part image is drawn flipped');
  // 59 field sprite children start on a mirrored data (36 maps; e.g. map 13's uid 0 = set 445 motion 0)
  const s445 = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_445.bin'), 445);
  assert.equal(s445.spriteDatas[0].data1 & 1, 1, 'set 445 data 0 carries the mirror bit');
});

// ---------------------------------------------------------------------------
// F5: the icon size is a percent of the 120x120 icon
// ---------------------------------------------------------------------------

test('fa inven: every SET_11 icon is 120x120 in the image record, and DrawItemIdx scale 100 draws it 1:1', async () => {
  const b = await realBoot();
  const name = 'image.png';
  const bytes = readA6(`containers/${name}`);
  const parsed = parseFttContainer(bytes, { name });
  const find = (p) => { let t = null; const walk = (l) => { for (const e of l) { if (e.file && e.path === p) t = e; else if (e.children) walk(e.children); } }; walk(parsed.entries); return t; };
  const mappings = parseImageMappings(decodeFttEntry(bytes, find('/0'), { name }).data);
  const { sets } = parseImageInfos(decodeFttEntry(bytes, find('/1'), { name }).data, mappings.count);
  const s11 = b.tables.sheets.SET_11;
  assert.equal(s11.count, 282);
  const dims = new Map();
  for (let r = 0; r < s11.count; r += 1) {
    const dv = new DataView(s11.rows.buffer, s11.rows.byteOffset + r * s11.stride, s11.stride);
    const set = dv.getInt16(ROP6_INVEN_ROW.ICON_SET_AT, true);
    const img = dv.getUint16(ROP6_INVEN_ROW.ICON_IMG_AT, true);
    const im = sets[set] && sets[set].images[img];
    assert.ok(im, `row ${r}: icon ${set}/${img} has an image record`);
    const k = `${im.w}x${im.h}`;
    dims.set(k, (dims.get(k) || 0) + 1);
  }
  assert.deepEqual([...dims.entries()], [['120x120', 282]], 'all 282 icons are 120x120');
  assert.equal(ROP6_INVEN_ICON_SIZE, 100, 'the inventory passes scale 100 (movs r2,#0x64 @0x15895e)');
  assert.deepEqual(rop6InvenIconDrawSize({ w: 120, h: 120 }), { w: 120, h: 120 }, 'scale 100 skips SetScale2D (@0x1f3fe4-0x1f3ff6): 1:1');
  assert.deepEqual(rop6InvenIconDrawSize({ w: 120, h: 120 }, 50), { w: 60, h: 60 });
  assert.equal(rop6InvenIconDrawSize(null), null);
});
