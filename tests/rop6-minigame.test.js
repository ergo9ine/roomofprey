/** P6-AW minigame verdicts under THEATER numbering: keypad T228/T229/T230,
 *  rollNumber T231, dialLock T232, passDecode T233 and lockpick T225 are
 *  JUDGED from shipped bytes (40 rows); jigsaw T226 re-censused at zero.
 *  Scratch T227 joins them with P6-C24 (the native raster; the pure pixel
 *  rule is pinned in tests/rop6-scratch.test.js).
 *
 *  Owns ONLY this file. Reads (never writes) staged data under public/assets6.
 *  Rules/addresses: `.analysis/rop6/audit/AW-minigame.md` (§9 this round).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script, resolveRoP6Text } from '../src/game/rop6/script.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6UiFormElements } from '../src/ui/rop6/binder.js';
import {
  roP6MinigameSpec,
  createRoP6Minigame,
  ROP6_LOCKPICK_SET23,
  ROP6_LOCKPICK_AREAS22,
  ROP6_LOCKPICK_CUTS22,
  ROP6_LOCKPICK_FORM8,
  ROP6_LOCKPICK_PICK_H,
} from '../src/render/rop6/minigame.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const STAGED = path.join(ROOT, 'public', 'assets6');
const stage = (...segs) => new Uint8Array(fs.readFileSync(path.join(STAGED, ...segs)));

let CORPUS = null;
let CORPUS_STREAMS = null;
function corpusMini() {
  if (!CORPUS) {
    const bytes = stage('blobs', 'script000.png', 'container.bin');
    const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
    const rows = [];
    CORPUS_STREAMS = new Map();
    for (const c of decoded.chunks) {
      if (c.index === 0 || !c.stream) continue;
      const bank = c.hdrA - 8;
      CORPUS_STREAMS.set(c.index, { stream: c.stream, bank });
      const { blocks } = parseRoP6Script(c.stream, { bank, count: c.hdrB, chunkIndex: c.index });
      for (const b of blocks) for (const cmd of b.commands) rows.push({ chunk: c.index, block: b.id, cmd, bank });
    }
    CORPUS = rows;
  }
  return CORPUS;
}
/** Resolve the key TEXT RUN for a shipped key-carrying row (bank+u32@8). */
function keyTextOf(row) {
  const { stream, bank } = CORPUS_STREAMS.get(row.chunk);
  const r = resolveRoP6Text(stream, bank, u32(row.cmd.args, 0));
  return typeof r === 'string' ? r : r.text;
}
const u16 = (a, o) => a[o] | (a[o + 1] << 8);
const s16 = (a, o) => { const v = u16(a, o); return v > 32767 ? v - 65536 : v; };
const u32 = (a, o) => ((a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0);
const s8 = (a, o) => (a[o] > 127 ? a[o] - 256 : a[o]);

// Guest-byte reader (same VA mapping as tests/rop6-render.test.js): the F1/F2
// catcher tests pin the decode FORMULA from the binary, not from the model.
// THEATER is the device build (F1 strides, F3 press bytes); the ORIGINAL is
// kept ONLY for the F2 lockpick gate bytes (T re-verify OPEN — record §9).
function guestReader(file) {
  const bin = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest', file)));
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const phoff = dv.getUint32(0x1c, true);
  const phes = dv.getUint16(0x2a, true);
  const phnum = dv.getUint16(0x2c, true);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const e = phoff + i * phes;
    if (dv.getUint32(e, true) !== 1) continue; // PT_LOAD
    segs.push({ o: dv.getUint32(e + 4, true), v: dv.getUint32(e + 8, true), m: dv.getUint32(e + 20, true) });
  }
  const off = (va) => { const s = segs.find((x) => va >= x.v && va < x.v + x.m); if (!s) throw new Error(`vaddr ${va} not in a PT_LOAD`); return s.o + (va - s.v); };
  return {
    u16: (va) => dv.getUint16(off(va), true),
    u32: (va) => dv.getUint32(off(va), true),
    bytes: (va, n) => Array.from(bin.subarray(off(va), off(va) + n)),
    cstr: (va) => { let s = ''; for (let i = 0; ; i += 1) { const b = bin[off(va) + i]; if (b === 0) return s; s += String.fromCharCode(b); } },
  };
}
const T = guestReader('libmyst2.theater.5579f076.arm32');
const O = guestReader('libmyst2.original.4a6c17d3.arm32');
const gu16 = (va) => T.u16(va);
const gu32 = (va) => T.u32(va);
const gbytes = (va, n) => T.bytes(va, n);
const gcstr = (va) => T.cstr(va);

// ================= frozen data re-derivation =================

test('P6-AW frozen: SET_23 (lockpick cylinder table) matches the xlsx container', () => {
  const T = parseRoP6Tables(stage('blobs', 'xlsx.png', 'container.bin'));
  const s = T.sheets.SET_23;
  assert.equal(s.count, 12);
  assert.equal(s.stride, 40);
  assert.equal(s.fileOffset, 170224);
  const got = [];
  for (let r = 0; r < s.count; r += 1) {
    const row = [];
    for (let i = 0; i < 20; i += 1) row.push(u16(s.rows, r * s.stride + i * 2));
    got.push(row);
  }
  assert.deepEqual(ROP6_LOCKPICK_SET23, got);
});

test('P6-AW frozen: sprite set 22 areas/cuts match 1_22.bin', () => {
  const s = parseRoP6SpriteSet(stage('blobs', 'sprite.png', '1_22.bin'), 22);
  assert.equal(s.areas.length, 118);
  const gotAreas = s.areas.map((a) => {
    const r = [];
    for (let i = 0; i < 8; i += 2) r.push(s16(a.raw, i));
    return r;
  });
  assert.deepEqual(ROP6_LOCKPICK_AREAS22, gotAreas);
  for (const d of s.spriteDatas) {
    const f = ROP6_LOCKPICK_CUTS22[d.index];
    if (f === undefined) continue;
    assert.equal(f.cc, d.cutCount, `data ${d.index} cutCount`);
    if (f.u10) assert.deepEqual(f.u10, d.cuts.map((c) => c.unknown10), `data ${d.index} u10`);
    if (f.u11) assert.deepEqual(f.u11, d.cuts.map((c) => c.unknown11), `data ${d.index} u11`);
    if (f.dur) assert.deepEqual(f.dur, d.cuts.map((c) => c.duration), `data ${d.index} dur`);
  }
  // datas whose areas are never queried really are all-0xff (no-box guards):
  for (const di of [5, 6, 7]) {
    const d = s.spriteDatas[di];
    assert.ok(d.cuts.every((c) => c.unknown10 === 0xff && c.unknown11 === 0xff), `data ${di} all 0xff`);
  }
});

test('P6-AW frozen: form 8 verdict rects match gameui 1_7.bin', () => {
  const info = stage('blobs', 'gameui.png', '0.bin');
  const fb = stage('blobs', 'gameui.png', '1_7.bin');
  const f = parseRoP6Form(fb, { formIndex: 7 });
  assert.equal(f.formId, 8);
  const els = rop6UiFormElements(fb, info, f);
  const byName = new Map(els.map((e) => [e.name, e.rect]));
  assert.equal(els.length, 31);
  assert.deepEqual(
    els.map((e) => e.name),
    ['m_pnlLowestLayer', 'm_pnlBackGround', ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `m_pnlCylinder_S${i}`),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `m_pnlCylinder_M${i}`),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `m_pnlCylinder_B${i}`),
      'm_sprKeyHole_Normal', 'm_sprKeyHole_Succeeded', 'm_pnlProcess'],
  );
  const F8 = ROP6_LOCKPICK_FORM8;
  assert.deepEqual(byName.get('m_pnlBackGround'), { x: F8.bg.x, y: F8.bg.y, w: F8.bg.w, h: F8.bg.h });
  for (let i = 0; i < 10; i += 1) {
    assert.equal(byName.get(`m_pnlCylinder_S${i}`).x, F8.laneX[i], `S${i} x`);
    assert.equal(byName.get(`m_pnlCylinder_S${i}`).y, F8.laneY, `S${i} y`);
  }
  for (let i = 0; i < 8; i += 1) {
    for (const k of ['M', 'B']) {
      assert.equal(byName.get(`m_pnlCylinder_${k}${i}`).x, F8.laneX[i], `${k}${i} x`);
      assert.equal(byName.get(`m_pnlCylinder_${k}${i}`).y, F8.laneY, `${k}${i} y`);
    }
  }
  assert.deepEqual(byName.get('m_sprKeyHole_Normal'), { x: F8.keyhole.x, y: F8.keyhole.y, w: F8.keyhole.w, h: F8.keyhole.h });
});

test('P6-AW frozen: pick frame height 44 recomputed from parts + staged images', async () => {
  const s = parseRoP6SpriteSet(stage('blobs', 'sprite.png', '1_22.bin'), 22);
  const loader = createRop6AssetLoader({ fetchBytes: async (rel) => stage(...rel.split('/')) });
  // GetFrameSize @0x1c2d78: min/max over parts of (dx, dy, dx+imgW, dy+imgH).
  const f20 = s.frames[20];
  let minX = 0; let minY = 0; let maxX = 0; let maxY = 0;
  for (const p of f20.parts) {
    const im = await loader.loadImage(s.header.imageSetNo, p.image);
    minX = Math.min(minX, p.dx); minY = Math.min(minY, p.dy);
    maxX = Math.max(maxX, p.dx + im.w); maxY = Math.max(maxY, p.dy + im.h);
  }
  assert.equal(maxY - minY, ROP6_LOCKPICK_PICK_H);
  assert.equal(maxY - minY, 44);
});

// ================= lockpick population =================

function lockpickRows() {
  return corpusMini().filter((r) => r.cmd.op === 225);
}

test('P6-AW lockpick: all 15 shipped rows decode (set/win/lose from real bytes)', () => {
  const rows = lockpickRows();
  assert.equal(rows.length, 15);
  const seen = [];
  for (const { chunk, block, cmd } of rows) {
    const spec = roP6MinigameSpec(225, cmd.args);
    assert.equal(spec.key, u32(cmd.args, 0), `set idx chunk${chunk}/${block}`);
    assert.equal(spec.win, u16(cmd.args, 4), `win chunk${chunk}/${block}`);
    assert.equal(spec.lose, u16(cmd.args, 6), `lose chunk${chunk}/${block}`);
    seen.push(spec.key);
    const m = createRoP6Minigame(spec);
    assert.ok(!m.state.refused, `set ${spec.key} judges chunk${chunk}/${block}`);
    assert.equal(m.state.extraArmed, false, `s16@16 never arms chunk${chunk}/${block} (0 on twelve, -1 on three)`);
    for (let i = 0; i < 11; i++) m.state.tick(); // intro -> play
    assert.equal(m.state.read().mode, 0, 'intro is 11 ticks');
  }
  assert.deepEqual([...new Set(seen)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('P6-AW lockpick: block 36025 row pins + origin (set 0: 3 pins; row 10 drops slot 8)', () => {
  const rows = lockpickRows();
  const r36025 = rows.find((r) => r.block === 36025);
  assert.ok(r36025, 'the route-frontier row ships in chunk 37 / block 36025');
  const spec36025 = roP6MinigameSpec(225, r36025.cmd.args);
  assert.equal(spec36025.key, 0, 'c37/36025 arms cylinder set 0 (win 22 / lose 23)');
  const m = createRoP6Minigame(spec36025);
  const r = m.state.read();
  assert.deepEqual(r.pins.map((p) => [p.slot, p.type, p.param]), [[1, 0, 30], [4, 2, 25], [8, 0, 20]]);
  assert.equal(r.pos, -372, 'bgX(-392) + trunc(100/5)');
  assert.equal(r.posY, 36, 'bgY(-15) + ((147 - 44) >> 1)');
  // negative area edges round toward zero (vcvt.s32 of x+0.5): -739 -> -738, -116 -> -115, -732 -> -731:
  assert.deepEqual([r.pickFat.x, r.pickFat.y, r.pickFat.w, r.pickFat.h], [-1110, -79, 738, 275]);
  assert.deepEqual([r.pickThin.x, r.pickThin.y, r.pickThin.w, r.pickThin.h], [-1103, 46, 732, 23]);
  assert.deepEqual([r.endZone.x, r.endZone.y, r.endZone.w, r.endZone.h], [354, 21, 29, 63]);
  // row 10's slot-8 type-2 pin is dropped by the slot<=7 gate @0x1a21ee:
  const m10 = createRoP6Minigame(roP6MinigameSpec(225, new Uint8Array([10, 0, 0, 0, 1, 0, 2, 0, 0, 0])));
  assert.deepEqual(m10.state.read().pins.map((p) => p.slot), [2, 4, 6]);
});

// ---- careful driver: touch-space steps, crossing only on provably safe frames ----
const xov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
const yov = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h;

function driveLockpickWin(st, maxTicks = 6000) {
  for (let i = 0; i < 11; i++) st.tick();
  assert.equal(st.read().mode, 0);
  const r0 = st.read();
  const fb = r0.pickFat;
  const pressX = Math.floor(fb.x + fb.w / 2);
  const pressY = Math.floor(fb.y + fb.h / 2);
  assert.equal(st.press(pressX, pressY).hit, true, 'grab inside the fat box');
  const off = pressX - r0.pos; // fixed while dragging rightward only
  let touchX = pressX;
  let tickNo = 11;
  let legTick = -1;
  const step = () => { st.tick(); tickNo += 1; if (legTick < 0 && st.read().mode !== 0) legTick = tickNo; };
  for (let t = 11; t < maxTicks; t++) {
    const r = st.read();
    if (r.mode !== 0) {
      step();
      const v = st.verdict();
      if (v.decided) return { ticks: tickNo, legTick, scp: v.scp };
      continue;
    }
    if (r.idx >= r.count) {
      touchX += 25; // all pins passed: rush the end zone (win-leg only)
      st.dragTo(touchX);
      step();
      continue;
    }
    const pin = r.pins[r.idx];
    const posAfter = (touchX + 2) - off;
    const nb = { x: r.pickThin.x + (posAfter - r.pos), y: r.pickThin.y, w: r.pickThin.w, h: r.pickThin.h };
    if (!(xov(nb, pin.box) && yov(nb, pin.box) && pin.rec7 !== 1)) {
      touchX += 2;
      st.dragTo(touchX);
    }
    step();
  }
  throw new Error('lockpick win driver exhausted its tick budget');
}

test('P6-AW lockpick: block 36025 is WON by a careful player (scp 22, 29-frame win path)', () => {
  const rows = lockpickRows();
  const r36025 = rows.find((r) => r.block === 36025);
  const spec = roP6MinigameSpec(225, r36025.cmd.args);
  const m = createRoP6Minigame(spec);
  const out = driveLockpickWin(m.state);
  assert.equal(out.scp, spec.win, 'win script = u16@12 from the command bytes');
  assert.equal(out.scp, 22);
  assert.equal(out.ticks - out.legTick, 29, 'crossing -> win-anim 19f -> outro 10f -> fire');
});

test('P6-AW lockpick: EVERY shipped set 0..11 is winnable (win script from bytes)', () => {
  const rows = lockpickRows();
  for (const { chunk, block, cmd } of rows) {
    const spec = roP6MinigameSpec(225, cmd.args);
    const m = createRoP6Minigame(spec);
    const out = driveLockpickWin(m.state);
    assert.equal(out.scp, spec.win, `set ${spec.key} chunk${chunk}/${block} wins its own u16@12`);
  }
});

test('P6-AW lockpick: touching an armed pin loses (scp 23, 30-frame death path)', () => {
  const rows = lockpickRows();
  const r36025 = rows.find((r) => r.block === 36025);
  const spec = roP6MinigameSpec(225, r36025.cmd.args);
  const m = createRoP6Minigame(spec);
  const st = m.state;
  for (let i = 0; i < 11; i++) st.tick();
  const r0 = st.read();
  const fb = r0.pickFat;
  const pressX = Math.floor(fb.x + fb.w / 2);
  st.press(pressX, Math.floor(fb.y + fb.h / 2));
  let touchX = pressX;
  let tickNo = 11;
  // approach in +1 touch steps to the last no-overlap pos (pickR = pos+1:
  // area w 732 stays, area x -732 rounds to -731): every approach tick is
  // x-clear, hence safe whatever the pin does.
  const pinL = r0.pins[0].box.x;
  const overlapAt = (p) => p + 1 > pinL;
  while (!overlapAt(st.read().pos + 1) && st.read().mode === 0) {
    touchX += 1;
    st.dragTo(touchX);
    st.tick();
    tickNo += 1;
  }
  assert.equal(st.read().mode, 0, 'parked short of the pin, still playing');
  assert.ok(!overlapAt(st.read().pos), 'parked with no x-overlap');
  assert.ok(overlapAt(st.read().pos + 2), 'one +2 step guarantees x-overlap');
  // wait for an armed + y-overlapping frame, then step into the pin
  let waited = 0;
  for (; waited < 500; waited++) {
    const r = st.read();
    const pin = r.pins[r.idx];
    const nb = { x: r.pickThin.x + 2, y: r.pickThin.y, w: r.pickThin.w, h: r.pickThin.h };
    if (pin.rec7 !== 1 && xov(nb, pin.box) && yov(nb, pin.box)) break;
    st.tick();
    tickNo += 1;
  }
  assert.ok(waited < 500, 'an armed+y-overlapping frame recurs');
  touchX += 2;
  st.dragTo(touchX);
  st.tick(); // the check sees the overlap -> ChangeState(2)
  tickNo += 1;
  const legTick = tickNo;
  assert.equal(st.read().mode, 2, 'overlap with an armed pin = death leg');
  while (!st.verdict().decided && tickNo < legTick + 60) { st.tick(); tickNo += 1; }
  assert.deepEqual(st.verdict(), { decided: true, scp: spec.lose });
  assert.equal(st.verdict().scp, 23);
  assert.equal(tickNo - legTick, 30, 'touch -> death-anim 20f -> outro 10f -> fire');
});

test('P6-AW lockpick: idle never decides; miss/lift/ratchet match the bytes', () => {
  const rows = lockpickRows();
  const spec = roP6MinigameSpec(225, rows[0].cmd.args);
  const m = createRoP6Minigame(spec);
  const st = m.state;
  for (let i = 0; i < 411; i++) st.tick(); // intro + 400 idle frames
  assert.equal(st.read().mode, 0, 'no timeout exists');
  assert.deepEqual(st.verdict(), { decided: false, scp: null }, 'no auto-win, no auto-loss');
  const r = st.read();
  assert.equal(st.press(r.pickFat.x - 10, 50).hit, false, 'press outside the fat box misses');
  assert.equal(st.dragTo(9999).pos, r.pos, 'drag without a grab never moves the pick');
  st.press(Math.floor(r.pickFat.x + r.pickFat.w / 2), 50);
  const p1 = st.read().pos;
  st.dragTo(-2000); // hard left: the le leg rewrites the offset, pos frozen
  assert.equal(st.read().pos, p1, 'leftward drag never moves the pick (ratchet @0x1a2894)');
  st.lift();
  st.tick(); // lift frame: checks skipped, pins still advance
  assert.equal(st.read().mode, 0);
  // inputs after the verdict are inert (Update exits unless mode == 0):
  st.press(0, 0);
  assert.deepEqual(st.verdict(), { decided: false, scp: null });
});

test('P6-AW lockpick: bad set idx refuses by name without crashing', () => {
  const m = createRoP6Minigame(roP6MinigameSpec(225, new Uint8Array([12, 0, 0, 0, 1, 0, 2, 0, 0, 0])));
  assert.match(m.state.refused, /bad cylinder-set idx 12/, 'engine SetDead(1) path @0x1a2ab6');
  m.state.press(0, 0); m.state.dragTo(5); m.state.lift(); m.state.tick();
  assert.deepEqual(m.state.verdict(), { decided: false, scp: null });
});

test('parity6b lockpick: the param<=0 (30/0 rate) refusal is unreachable on shipped SET_23', () => {
  // Every LIVE pin (type 0/1/2 — cmp #2/bhi @T 0x1f662c-32; types 1/2 need
  // slot<=7 — cmp #7/bgt @T 0x1f669a-c/0x1f66ae-b0; rate = 30.0f/param,
  // vldr @T 0x1f66c8 = 0x41f00000, vdiv @T 0x1f6688) in the frozen shipped
  // table carries param > 0, so setupLockpick's VFP-Inf refusal can only
  // fire on unshipped data. (0xffff = no pin; row 10 slot-8 type-2 drops.)
  for (const [setIdx, row] of ROP6_LOCKPICK_SET23.entries()) {
    for (let slot = 0; slot < 10; slot += 1) {
      const type = row[slot];
      if (type > 2) continue;
      if (type !== 0 && slot > 7) continue;
      assert.ok(row[10 + slot] > 0, `set ${setIdx} slot ${slot} type ${type} param ${row[10 + slot]} must be > 0`);
    }
  }
});

// ================= dialLock (T232) =================

function dialRows() {
  return corpusMini().filter((r) => r.cmd.op === 232);
}

test('P6-AW dial: the ONE shipped T232 row decodes (key 6,33,35,-1, count 3)', () => {
  const rows = dialRows();
  assert.equal(rows.length, 1);
  const { chunk, block, cmd } = rows[0];
  assert.equal(block, 222075, 'T232 ships exactly c193/222075 (was O-flashlight)');
  const a = cmd.args;
  assert.equal(a.length, 12, 'fwd 12 covers int8 idx 2..5 + int16 idx 0/6/8/10');
  // INDEPENDENT decode (no model code): the formula the F1-catcher test
  // pins from THEATER bytes — int8(idx)=s8(cmd+8+idx) @idx 2,3,4,5,
  // int16(idx)=s16(cmd+8+idx) @idx 0,6,8,10:
  const tKey = [s8(a, 2), s8(a, 3), s8(a, 4), s8(a, 5)];
  assert.deepEqual(tKey, [6, 33, 35, -1], `TRUE key = s8(cmd+10..13) chunk${chunk}/${block}`);
  const spec = roP6MinigameSpec(232, a);
  assert.deepEqual(spec.key, [6, 33, 35, 255], 'model key matches the independent decode');
  assert.equal(spec.count, 3, 'key[3] = -1 (bit7 set) terminates the wheel loop — the first count-3 row');
  assert.equal(s16(a, 6), 76, 'TRUE win = s16(cmd+14)');
  assert.equal(s16(a, 8), 77, 'TRUE lose = s16(cmd+16)');
  assert.equal(s16(a, 10), -1, 'TRUE sb = s16(cmd+18)');
  assert.equal(spec.win, 76, 'model win matches');
  assert.equal(spec.lose, 77, 'model lose matches');
  assert.equal(spec.sb, -1, 'model sb matches');
  assert.equal(spec.hint, false, '(int16(0)==1) ADC @0x19a5a0: hint off shipped');
  const m = createRoP6Minigame(spec);
  assert.ok(!m.state.refused, 'dial judges from args alone — never refuses shipped rows');
  assert.equal(m.state.extraArmed, false, 'sb -1 < 0: extraArmed off (cosmetic)');
  for (let i = 0; i < 11; i++) m.state.tick();
  assert.equal(m.state.read().mode, 0, 'intro is 11 ticks');
});

// exact single-detent driver: rotate() sheds trunc(|rem+d|/7.2) steps, so
// d = +/-7.3 - rem lands exactly one detent from any remainder.
function dialWheel(st, target) {
  st.press();
  let guard = 0;
  while (st.preview() !== target && guard++ < 140) {
    const cur = st.preview();
    const fwd = (((target - cur) % 50) + 50) % 50; // negative rotation climbs 0,1,2..
    const back = (((cur - target) % 50) + 50) % 50;
    const rem = st.read().angle160;
    st.rotate(fwd <= back ? -7.3 - rem : 7.3 - rem);
  }
  assert.ok(guard < 140, `detent driver reaches ${target}`);
  return st.enter();
}

test('P6-AW dial: block 222075 (key 6,33,35, count 3) is WON by dialling (scp 76)', () => {
  const row = dialRows().find((r) => r.block === 222075);
  const spec = roP6MinigameSpec(232, row.cmd.args);
  const m = createRoP6Minigame(spec);
  const st = m.state;
  for (let i = 0; i < 11; i++) st.tick();
  for (const t of [6, 33, 35]) {
    const r = dialWheel(st, t);
    assert.equal(r.value, t);
  }
  assert.equal(st.read().mode, 1, 'memcmp equal -> ChangeState(1) (T anchor @0x1fb034)');
  assert.deepEqual(st.read().dialled, [6, 33, 35, 0], '3 wheels committed (count 3); slot 3 untouched');
  let t = 0;
  while (!st.verdict().decided && t < 30) { st.tick(); t += 1; }
  assert.deepEqual(st.verdict(), { decided: true, scp: spec.win });
  assert.equal(st.verdict().scp, 76, 'win script = s16(cmd+14) from the command bytes');
});

test('P6-AW dial: the OLD dial rows are keypads now (old -> new verdicts)', () => {
  // Under O these three commands decoded as dials: c3/c207 (key 0,0,95,1)
  // UNWINNABLE (95 outside the 0..49 clamp), c232 winnable -> 18. Under T
  // they are keypads — re-judged in the keypad section below; here the
  // DECODE under both numbers proves the renumber (same bytes, new game):
  for (const block of [2351, 236016, 261016]) {
    const row = corpusMini().find((r) => r.cmd.op === 230 && r.block === block);
    assert.ok(row, `block ${block} ships an op230 command`);
    const spec = roP6MinigameSpec(230, row.cmd.args, { keyText: keyTextOf(row) });
    assert.equal(spec.game, 'keypad', `block ${block}: op230 decodes as a keypad under T`);
    assert.ok(!createRoP6Minigame(spec).state.refused, `block ${block}: judged, not refused`);
  }
});

test('P6-AW dial: a wrong 3-wheel commit loses; gating matches the bytes', () => {
  const row = dialRows().find((r) => r.block === 222075);
  const spec = roP6MinigameSpec(232, row.cmd.args);
  const m = createRoP6Minigame(spec);
  const st = m.state;
  assert.deepEqual(st.enter(), { committed: false }, 'lift without press: +0x1d9 clear (T latch @0x1fb3ae)');
  assert.equal(st.rotate(30).shed, false, 'rotation without press: no event');
  for (let i = 0; i < 11; i++) st.tick();
  for (const t of [1, 1, 1]) dialWheel(st, t); // != (6,33,35)
  assert.equal(st.read().mode, 2, 'memcmp != 0 -> ChangeState(2)');
  let t = 0;
  while (!st.verdict().decided && t < 30) { st.tick(); t += 1; }
  assert.deepEqual(st.verdict(), { decided: true, scp: spec.lose });
  assert.equal(st.verdict().scp, 77, 'lose script = s16(cmd+16) from the command bytes');
  assert.equal(st.preview(), st.read().r5, 'preview is observable');
  st.press(); st.rotate(10); st.enter(); st.cancel(); st.tick();
  assert.deepEqual(st.verdict(), { decided: true, scp: spec.lose }, 'inputs after fire are inert');
});

test('P6-AW dial: cancel runs the 11-tick outro, never fires early', () => {
  const row = dialRows().find((r) => r.block === 222075);
  const m = createRoP6Minigame(roP6MinigameSpec(232, row.cmd.args));
  const st = m.state;
  for (let i = 0; i < 11; i++) st.tick();
  st.cancel();
  for (let i = 0; i < 10; i++) {
    st.tick();
    assert.deepEqual(st.verdict(), { decided: false, scp: null }, `outro tick ${i + 1}: no fire yet`);
  }
  st.tick();
  assert.deepEqual(st.verdict(), { decided: true, scp: 77 }, 'fire on the 11th outro tick');
});

// ================= AV2b catchers: F1 decode, F2 flick, F3 remainder =================
// These tests pin the FORMULA from guest bytes + corpus bounds, not from the
// model — the green suite that shipped F1/F2 asserted model-shaped values.

test('P6-AW F1-catcher: T int8/int16 strides + fetch indexes are guest-derived', () => {
  // THEATER int8 helper @0x198d9c: leg-1 pool entries are pc-RELATIVE
  // (ldr + add rN,pc @0x198da0-@0x198dae — skipping the add misreads both
  // legs as one slot and wrongly concludes +2idx; record §9):
  assert.equal(gu32(0x198e4c), 0x00856a38, 'int8 leg-1 pool A');
  assert.equal(gu32(0x198e50), 0x00856a38, 'int8 leg-1 pool B (same CONTENT, different slot after add)');
  const slotA = 0x00856a38 + 0x198dac; // add r4,pc @0x198da8
  const slotB = 0x00856a38 + 0x198db0; // add r3,pc @0x198dac
  assert.equal(slotA, 0x9ef7e4);
  assert.equal(slotB, 0x9ef7e8);
  const nameA = gcstr(gu32(gu32(slotA) + 4)); // typeinfo+4 HOLDS the name pointer
  const nameB = gcstr(gu32(gu32(slotB) + 4));
  assert.equal(nameA, 'a', 'slot A = typeid(signed char)');
  assert.equal(nameB, 'h', 'slot B = typeid(unsigned char)');
  assert.notEqual(nameA, nameB, 'leg-1 DEAD (names differ) -> int8(idx) = s8(cmd+8+idx), leg 2');
  // THEATER int16 helper @0x198f74: legs 1-2 die the same way ("s" vs "h",
  // "s" vs "a") -> leg-3 fallback (bit7-clear even idx reads u16(cmd+8+idx)):
  assert.equal(gu32(0x199028), 0x00856868, 'int16 leg-1 pool A');
  assert.equal(gu32(0x19902c), 0x00856860, 'int16 leg-1 pool B');
  assert.equal(gcstr(gu32(gu32(0x00856868 + 0x198f84) + 4)), 's', 'leg-1 slot A');
  assert.equal(gcstr(gu32(gu32(0x00856860 + 0x198f88) + 4)), 'h', 'leg-1 slot B');
  assert.equal(gu32(0x199030), 0x0085683e, 'int16 leg-2 pool @Align(PC,4)+0x90 (odd: a pc-relative delta, not a VA)');
  assert.equal(gcstr(gu32(gu32(0x0085683e + 0x198fa6) + 4)), 'a', 'leg-2 reference is "a", still != "s"');
  // the T selector @0x8007e4 is byte-identical to O's @0x764544 except its
  // one position-dependent bl target (bytes 48..51) — same semantics:
  const tbl = gbytes(0x8007e4, 128);
  const obl = O.bytes(0x764544, 128);
  assert.deepEqual(tbl.slice(0, 48), obl.slice(0, 48), 'selector head identical (cmp/eq-fast-path)');
  assert.deepEqual(tbl.slice(52), obl.slice(52), 'selector tail identical (strcmp path)');
  // fetch indexes, read as movs r2,#N halfwords (0x2200|(2<<8)|N):
  const movsR2 = (va) => { const h = gu16(va); assert.equal(h & 0xf800, 0x2000, `movs @0x${va.toString(16)}`); assert.equal((h >> 8) & 7, 2); return h & 0xff; };
  assert.deepEqual([0x19a516, 0x19a528, 0x19a534, 0x19a540].map(movsR2), [2, 3, 4, 5], 'T232 int8 idx');
  assert.deepEqual([0x19a50e, 0x19a54c, 0x19a558, 0x19a568].map(movsR2), [0, 6, 8, 10], 'T232 int16 idx');
  assert.deepEqual([0x19991a, 0x199928, 0x199936, 0x199944].map(movsR2), [0, 4, 6, 8], 'T228/229/230 u32@0 + int16 idx (shared case @0x19991a)');
  assert.deepEqual([0x19a47e, 0x19a48a, 0x19a496, 0x19a4a6, 0x19a4b6].map(movsR2), [0, 4, 6, 8, 10], 'T231 u32@0 + int16 idx');
  assert.deepEqual([0x19a5ca, 0x19a5d6, 0x19a5e2, 0x19a5ee].map(movsR2), [0, 4, 8, 12], 'T233 4xu32 idx');
  // GLOBAL proof: op80 fetches int8 idx 2,3 with fwd 4 (bytes 8..11) over
  // 23,680 rows — a +2idx stride would read bytes 12,14 past every command:
  assert.deepEqual([0x19a0e4, 0x19a0f6].map(movsR2), [2, 3], 'T op80 int8 idx from case bytes');
  const op80 = corpusMini().filter((r) => r.cmd.op === 80);
  assert.ok(op80.length > 23000, `op80 ships ${op80.length} rows`);
  for (const r of op80) assert.equal(r.cmd.args.length, 4, 'op80 fwd is 4: bytes 8..11 only');
});

test('P6-AW F2-catcher: a flick over an armed overlapping pin must NOT win', () => {
  // gate bytes first (ORIGINAL addrs — the lockpick rule body is O-derived;
  // T-body re-verification is OPEN, record §9): ldrsh count/sxth idx/cmp/
  // bgt.w/B @0x1a2a76-82 — bgt.w exits BACKWARD (@0x1a2812), the endzone
  // branch goes FORWARD:
  assert.deepEqual(O.bytes(0x1a2a76, 12),
    [0xb4, 0xf9, 0x24, 0x22, 0x1b, 0xb2, 0x9a, 0x42, 0x3f, 0xf7, 0xc8, 0xae],
    'ldrsh/sxth/cmp/bgt.w bytes (bgt.w decodes to target @0x1a2812, EXIT)');
  assert.deepEqual(O.bytes(0x1a2a82, 2), [0x15, 0xe7], 'b @0x1a28b0 (endzone, forward)');
  // behavior (the gate probe5 case): pin0 safe, press, flick to pos 360 —
  // the thin pick overlaps the end zone AND armed pin1 overlaps the pick:
  const rows = lockpickRows();
  const r36025 = rows.find((r) => r.block === 36025);
  const st = createRoP6Minigame(roP6MinigameSpec(225, r36025.cmd.args)).state;
  for (let i = 0; i < 11; i++) st.tick();
  // spin to a frame where pin0 is safe AND pin1 is mid-sweep armed with the
  // flicked thin pick (pos 360) overlapping it by >= 20px in y: two pin
  // advances (<= ~15px drift, no rec7 flip with cut <= 24) keep the overlap:
  const thinAt = (pos, thin) => ({ x: thin.x + (pos - st.read().pos), y: thin.y, w: thin.w, h: thin.h });
  const yOverlap = (a, b) => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  let spins = 0;
  for (;;) {
    const q = st.read();
    const nb = thinAt(360, q.pickThin);
    const p0 = q.pins[0];
    const p1 = q.pins[1];
    if (p0.rec7 === 1 && p1.rec7 === 0 && p1.cut <= 24 && yOverlap(nb, p1.box) >= 20) break;
    st.tick();
    assert.ok(spins++ < 30000, 'a deep-overlap armed frame recurs');
  }
  const q = st.read();
  const fb = q.pickFat;
  const px = Math.floor(fb.x + fb.w / 2);
  st.press(px, Math.floor(fb.y + fb.h / 2));
  const dx = px - st.read().pos;
  st.dragTo(360 + dx);
  st.tick();
  const qf = st.read();
  assert.equal(qf.mode, 0, 'flick frame: idx advanced but the win leg did NOT run');
  assert.equal(qf.idx, 1, 'passed pin0 only');
  assert.ok(xov(qf.pickThin, qf.endZone) && yov(qf.pickThin, qf.endZone), 'thin pick overlaps the end zone (old code won HERE)');
  const p1 = qf.pins[1];
  assert.ok(p1.rec7 !== 1 && xov(qf.pickThin, p1.box) && yov(qf.pickThin, p1.box), 'armed pin1 overlaps the thin pick');
  st.tick();
  assert.equal(st.read().mode, 2, 'next frame dies on pin1 — native behavior');
  let t = 0;
  while (!st.verdict().decided && t < 60) { st.tick(); t += 1; }
  assert.deepEqual(st.verdict(), { decided: true, scp: 23 }, 'flick loses the lose script, never wins 22');
});

test('P6-AW F3: press zeroes the dial remainder (T +0x160 @0x1fb3a8)', () => {
  const row = dialRows().find((r) => r.block === 222075);
  const st = createRoP6Minigame(roP6MinigameSpec(232, row.cmd.args)).state;
  for (let i = 0; i < 11; i++) st.tick();
  assert.deepEqual(gbytes(0x1fb3a6, 6), [0x00, 0x23, 0xc4, 0xf8, 0x60, 0x31], 'movs r3,#0 + str.w r3,[r4,#0x160] @0x1fb3a6');
  st.press();
  const r1 = st.rotate(8.0);
  assert.equal(r1.shed, true, '+8 sheds one detent');
  st.enter();
  st.press();
  assert.equal(st.read().angle160, 0, 're-press zeroes the remainder');
  const r2 = st.rotate(6.5);
  assert.equal(r2.shed, false, '+6.5 < 7.2 sheds nothing (stale 0.8 would have shed)');
  assert.equal(r2.r5, st.preview(), 'preview unchanged');
});

test('P6-AW dial: key[0]<0||key[1]<0 refuses by name (SetDead, O @0x1a71b4)', () => {
  for (const args of [
    new Uint8Array([0, 0, 0x80, 0, 0, 0, 18, 0, 0, 0, 0, 0]),
    new Uint8Array([0, 0, 0, 0x91, 0, 0, 18, 0, 0, 0, 0, 0]),
  ]) {
    const m = createRoP6Minigame(roP6MinigameSpec(232, args));
    assert.match(m.state.refused, /SetDead/, 'named refusal, never a crash');
    m.state.press(); m.state.rotate(30); m.state.enter(); m.state.cancel(); m.state.tick();
    assert.deepEqual(m.state.verdict(), { decided: false, scp: null });
  }
});

// ================= jigsaw + API shape =================

test('P6-AW jigsaw: op226 re-census is still ZERO (independent walk)', () => {
  const n = corpusMini().filter((r) => r.cmd.op === 226).length;
  assert.equal(n, 0, 'no op226 command in any of the 367 chunks');
  const ops = {};
  for (const r of corpusMini()) ops[r.cmd.op] = (ops[r.cmd.op] || 0) + 1;
  assert.deepEqual(
    Object.fromEntries(Object.entries(ops).filter(([op]) => op >= 225 && op <= 233).map(([op, c]) => [op, c])),
    { 225: 15, 227: 1, 228: 11, 229: 1, 230: 3, 231: 3, 232: 1, 233: 5 },
    'the T minigame band: 40 rows, op226 absent',
  );
  const m = createRoP6Minigame(roP6MinigameSpec(226, new Uint8Array([0, 0, 0, 0])));
  assert.match(m.state.refused, /ships 0 commands/, 'refused-inert, never crashes');
});

test('P6-AW API: the verifier-facing player actions exist with the settled names', () => {
  const lp = createRoP6Minigame(roP6MinigameSpec(225, lockpickRows()[0].cmd.args));
  for (const fn of ['press', 'dragTo', 'lift', 'tick', 'verdict', 'read']) {
    assert.equal(typeof lp.state[fn], 'function', `lockpick.${fn}`);
  }
  const dl = createRoP6Minigame(roP6MinigameSpec(232, dialRows()[0].cmd.args));
  for (const fn of ['press', 'rotate', 'enter', 'cancel', 'tick', 'verdict', 'preview', 'read']) {
    assert.equal(typeof dl.state[fn], 'function', `dialLock.${fn}`);
  }
  const kpRow = corpusMini().find((r) => r.cmd.op === 228);
  const kp = createRoP6Minigame(roP6MinigameSpec(228, kpRow.cmd.args, { keyText: keyTextOf(kpRow) }));
  for (const fn of ['digit', 'back', 'enter', 'cancel', 'tick', 'verdict', 'read']) {
    assert.equal(typeof kp.state[fn], 'function', `keypad.${fn}`);
  }
  const pdRow = corpusMini().find((r) => r.cmd.op === 233);
  const pd = createRoP6Minigame(roP6MinigameSpec(233, pdRow.cmd.args, { keyText: keyTextOf(pdRow) }));
  for (const fn of ['keyPress', 'back', 'enter', 'cancel', 'tick', 'verdict', 'read']) {
    assert.equal(typeof pd.state[fn], 'function', `passDecode.${fn}`);
  }
});

// ================= keypad (T228 normal / T229 type2 / T230 morse) =================

function keypadRows(op) {
  return corpusMini().filter((r) => r.cmd.op === op);
}

/** Type every char of a keypad key through widget ids 0..11 ("0123456789*#"). */
function typeKeypad(st, key) {
  const chars = '0123456789*#';
  for (const c of key) {
    const r = st.digit(chars.indexOf(c));
    assert.equal(r.accepted, true, `key id for '${c}' accepted`);
  }
}

/** Tick until the fire (keypad ENTER-to-fire is 71 ticks: pause 60 + outro 11). */
function tickKeypadFire(st, budget = 90) {
  let t = 0;
  while (!st.verdict().decided && t < budget) { st.tick(); t += 1; }
  assert.ok(st.verdict().decided, 'a judged keypad fires within budget');
  return t;
}

test('P6-AW keypad: all 11 T228 rows decode (text keys 3..5 chars, flags4=0)', () => {
  const rows = keypadRows(228);
  assert.equal(rows.length, 11);
  const keys = [];
  for (const row of rows) {
    assert.equal(row.cmd.flags4, 0, `chunk${row.chunk}/${row.block}: the GetText bpl leg @0x19c092 is taken`);
    const key = keyTextOf(row);
    keys.push(key);
    assert.match(key, /^[0-9]{3,5}$/, `chunk${row.chunk}/${row.block}: digit key within the len gate`);
    const spec = roP6MinigameSpec(228, row.cmd.args, { keyText: key });
    assert.equal(spec.game, 'keypad');
    assert.equal(spec.variant, 'normal');
    assert.equal(spec.bool, false);
    assert.equal(spec.keyText, key);
    assert.equal(spec.win, s16(row.cmd.args, 4), 'win = s16(cmd+12)');
    assert.equal(spec.lose, s16(row.cmd.args, 6), 'lose = s16(cmd+14)');
    const m = createRoP6Minigame(spec);
    assert.ok(!m.state.refused, `chunk${row.chunk}/${row.block}: judged`);
  }
  assert.deepEqual(keys.sort(), ['1189', '3484', '3649', '3649', '382', '481', '481', '519', '529', '55394', '55394'].sort());
});

test('P6-AW keypad: EVERY T228 row is WON by typing its key (own win script)', () => {
  for (const row of keypadRows(228)) {
    const spec = roP6MinigameSpec(228, row.cmd.args, { keyText: keyTextOf(row) });
    const st = createRoP6Minigame(spec).state;
    st.tick(); st.tick();
    assert.equal(st.read().mode, 0, 'intro is 2 ticks');
    typeKeypad(st, spec.keyText);
    const r = st.enter();
    assert.deepEqual([r.judged, r.won], [true, true]);
    assert.equal(st.read().mode, 1, 'exact entry -> ChangeState(1)');
    const t = tickKeypadFire(st);
    assert.equal(t, 71, 'ENTER -> 60-tick pause -> 11-tick outro -> fire');
    assert.deepEqual(st.verdict(), { decided: true, scp: spec.win });
  }
});

test('P6-AW keypad: block 9400 pins the timing + the lose legs (wrong/short ENTER)', () => {
  const row = keypadRows(228).find((r) => r.block === 9400);
  const spec = roP6MinigameSpec(228, row.cmd.args, { keyText: keyTextOf(row) });
  assert.equal(spec.keyText, '1189', 'c10/9400 key is still "1189" (FALSE 5th arg, per the job brief)');
  // wrong ENTER LOSES (T @0x1ff216; O @0x1a9688 — the old "wrong keeps open" was wrong):
  const st = createRoP6Minigame(spec).state;
  st.tick(); st.tick();
  typeKeypad(st, '1186');
  const r = st.enter();
  assert.deepEqual([r.judged, r.won], [true, false]);
  assert.equal(st.read().mode, 2, 'mismatch -> ChangeState(2)');
  const t = tickKeypadFire(st);
  assert.equal(t, 71);
  assert.deepEqual(st.verdict(), { decided: true, scp: spec.lose });
  // short ENTER loses too (missing slots read past the vector end):
  const st2 = createRoP6Minigame(spec).state;
  st2.tick(); st2.tick();
  typeKeypad(st2, '118');
  st2.enter();
  assert.equal(st2.read().mode, 2);
  tickKeypadFire(st2);
  assert.deepEqual(st2.verdict(), { decided: true, scp: spec.lose });
  // back() pops; input caps at key length; idle never decides:
  const st3 = createRoP6Minigame(spec).state;
  for (let i = 0; i < 402; i++) st3.tick();
  assert.deepEqual(st3.verdict(), { decided: false, scp: null }, 'no timeout exists');
  typeKeypad(st3, '11');
  assert.equal(st3.back().accepted, true);
  assert.equal(st3.read().inputLen, 1);
  typeKeypad(st3, '189');
  assert.equal(st3.digit(9).accepted, false, 'capped at key length (ldr/cmp/blt @0x1fef2c-36)');
  assert.equal(st3.digit(12).accepted, false, 'id > 11 rejected (@0x1fef00)');
});

test('P6-AW keypad: T229 CreateType2 takes the 11-char key (no len gate)', () => {
  const rows = keypadRows(229);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.block, 359026, 'T229 ships exactly c330/359026');
  assert.equal(row.cmd.flags4, 0, 'GetText leg @0x19c09c taken');
  const key = keyTextOf(row);
  assert.equal(key, '82871061101', 'the 11-char key (len-1 = 10 > 5: Create would SetDead)');
  const spec = roP6MinigameSpec(229, row.cmd.args, { keyText: key });
  assert.equal(spec.variant, 'type2');
  assert.equal(spec.bool, false, 'Type2 zeroes the bool (@0x19adb8)');
  assert.equal(spec.keyText, key, 'no len gate on the Type2 path (ldrb +0x1e0 @0x1ff614 + cbnz @0x1ff620 skips it)');
  assert.deepEqual([spec.win, spec.lose], [27, 28]);
  const st = createRoP6Minigame(spec).state;
  st.tick(); st.tick();
  typeKeypad(st, key);
  st.enter();
  assert.equal(st.read().mode, 1);
  tickKeypadFire(st);
  assert.deepEqual(st.verdict(), { decided: true, scp: 27 }, 'OLD (O roll key 3505 -> 27) vs NEW (Type2 keypad -> 27): same script, new game');
});

test('P6-AW keypad: T230 bool TRUE (Morse skin) judges the same rule', () => {
  const rows = keypadRows(230);
  assert.equal(rows.length, 3);
  const want = new Map([[2351, { key: '1358', win: 351 }], [236016, { key: '4157', win: 351 }], [261016, { key: '4157', win: 17 }]]);
  for (const row of rows) {
    assert.equal(row.cmd.flags4, 0, `chunk${row.chunk}/${row.block}: GetText leg taken`);
    const w = want.get(row.block);
    assert.ok(w, `known T230 block ${row.block}`);
    const spec = roP6MinigameSpec(230, row.cmd.args, { keyText: keyTextOf(row) });
    assert.equal(spec.keyText, w.key);
    assert.equal(spec.variant, 'morse');
    assert.equal(spec.bool, true, 'r7=(op!=228) @0x19ae04');
    const st = createRoP6Minigame(spec).state;
    assert.equal(st.keypadBool, true);
    st.tick(); st.tick();
    typeKeypad(st, w.key);
    st.enter();
    tickKeypadFire(st);
    assert.deepEqual(st.verdict(), { decided: true, scp: w.win }, `block ${row.block} wins its own s16(cmd+12)`);
  }
});

test('P6-AW keypad: refusals + cancel follow the bytes, never crash', () => {
  const row = keypadRows(228)[0];
  // no keyText: unresolved bank offset refuses inertly:
  const m0 = createRoP6Minigame(roP6MinigameSpec(228, row.cmd.args));
  assert.match(m0.state.refused, /bank offset/, 'unresolved key refuses by name');
  m0.state.digit(1); m0.state.back(); m0.state.enter();
  // len > 6 on Create: the SetDead(1) path @0x1ff7b8 — no verdict, ever:
  const m1 = createRoP6Minigame(roP6MinigameSpec(228, row.cmd.args, { keyText: '12345678' }));
  assert.match(m1.state.refused, /SetDead/, 'len-1 > 5 refuses by name');
  m1.state.digit(1); m1.state.tick();
  assert.equal(m1.state.verdict, undefined, 'refused keypad has no verdict (never decides)');
  // untypable chars with a valid length are JUDGED: ENTER always loses:
  const m2 = createRoP6Minigame(roP6MinigameSpec(228, row.cmd.args, { keyText: '12+34' }));
  assert.ok(!m2.state.refused, "'+' is kept (no charset gate in __Init) but untypable");
  const st2 = m2.state;
  st2.tick(); st2.tick();
  for (const id of [1, 2, 3, 4, 5]) st2.digit(id); // closest typable to '12+34'
  st2.enter();
  assert.equal(st2.read().mode, 2, 'untypable key byte can never match -> lose');
  // cancel: pending = lose + 11-tick outro (thunk @0x1ff170), live even mid-pause:
  const m3 = createRoP6Minigame(roP6MinigameSpec(228, row.cmd.args, { keyText: keyTextOf(row) }));
  const st3 = m3.state;
  st3.tick(); st3.tick();
  typeKeypad(st3, keyTextOf(row));
  st3.enter(); // winning ENTER...
  assert.equal(st3.read().mode, 1);
  m3.cancel(); // ...but cancel overrides to the lose script:
  assert.equal(st3.read().mode, 4);
  assert.equal(st3.read().pending, m3.state.pending);
  let t = 0;
  while (!st3.verdict().decided && t < 30) { st3.tick(); t += 1; }
  assert.deepEqual(st3.verdict().scp, roP6MinigameSpec(228, row.cmd.args, { keyText: keyTextOf(row) }).lose);
});

// ================= scratch (T227, P6-C24) =================

function scratchRow() {
  const rows = corpusMini().filter((r) => r.cmd.op === 227);
  assert.equal(rows.length, 1, 'one shipped scratch row');
  assert.equal(rows[0].block, 178301);
  return rows[0];
}

function rubTileFull(st, x0) {
  for (let y = -10; y <= 310; y += 35) {
    st.scratchPress(x0 - 20, y);
    st.scratchMove(x0 + 120, y);
  }
}

test('P6-C24 scratch: shipped row decodes; press alone and gap rubs clear nothing', () => {
  const spec = roP6MinigameSpec(227, scratchRow().cmd.args);
  assert.equal(spec.game, 'scratch');
  assert.equal(spec.win, 302);
  assert.equal(spec.lose, 303);
  const m = createRoP6Minigame(spec);
  const st = m.state;
  assert.ok(st.scratchRaster, 'the model owns the raster');
  st.scratchPress(50, 150); // DOWN only: anchor @0x1f990a, no dab
  assert.equal(st.progress, 0);
  st.scratchPress(150, 150);
  st.scratchMove(400, 150); // entirely inside the gap between the tiles
  assert.equal(st.progress, 0, 'gap rubs clear nothing (per-image clip @0x1f93a0)');
  assert.equal(st.done, false);
  m.cancel();
  assert.equal(st.verdictScp, 303, 'cancel loses (thunk @0x1f9798)');
});

test('P6-C24 scratch: 200px stroke = 22% and re-rubbing it adds 0 (max-accumulate)', () => {
  const st = createRoP6Minigame({ game: 'scratch', key: 0, win: 302, lose: 303 }).state;
  st.scratchMove(50, 250); // move with no press seen: anchors, never dabs
  assert.equal(st.progress, 0);
  st.scratchPress(50, 50);
  st.scratchMove(50, 250);
  assert.equal(st.progress, 22, 'floor of the native 22.8% average (200px stroke, one tile)');
  const [p0, p1] = st.read().scratchPct;
  assert.ok(Math.abs(p0 - 45.6) < 0.4, `tile0 ${p0}`);
  assert.equal(p1, 0);
  st.scratchPress(50, 50);
  st.scratchMove(50, 250); // identical stroke over cleared pixels
  assert.equal(st.progress, 22, 'overlap never double-counts (cmp/ble @0x1f954a)');
  assert.equal(st.done, false);
});

test('P6-C24 scratch: win needs the tile AVERAGE >= 80 (one full tile holds at 50)', () => {
  const st = createRoP6Minigame({ game: 'scratch', key: 0, win: 302, lose: 303 }).state;
  rubTileFull(st, 0);
  assert.equal(st.progress, 50);
  assert.equal(st.done, false, 'avg @0x1f98ea: a single cleared tile cannot win');
  rubTileFull(st, 448);
  assert.equal(st.done, true);
  assert.equal(st.verdictScp, 302, 'avg >= 80.0 -> win (@0x1f98fa)');
  assert.ok(st.progress >= 80 && st.progress < 100, `input stops at the crossing (progress ${st.progress}), not at a full rub`);
  st.scratchPress(50, 50);
  st.scratchMove(50, 60);
  assert.equal(st.verdictScp, 302, 'feeds after done are inert');
});

// ================= rollNumber (T231) =================

test('P6-AW roll: all 3 T231 rows decode + win by the wheels (was O-UseSpecificItem)', () => {
  const rows = corpusMini().filter((r) => r.cmd.op === 231);
  assert.equal(rows.length, 3);
  const want = new Map([[8021, { key: 3195, win: 23 }], [8022, { key: 3195, win: 23 }], [89009, { key: 2982, win: 7 }]]);
  for (const row of rows) {
    const w = want.get(row.block);
    assert.ok(w, `known T231 block ${row.block}`);
    const spec = roP6MinigameSpec(231, row.cmd.args);
    assert.equal(spec.game, 'rollNumber');
    assert.equal(spec.key, w.key, 'key = u32(cmd+8) <= 9999');
    assert.equal(spec.win, w.win, 'win = s16(cmd+12)');
    const st = createRoP6Minigame(spec).state;
    assert.ok(!st.refused, 'judged from args alone');
    for (let i = 0; i < 4; i += 1) st.roll(i, Number(String(spec.key).padStart(4, '0')[i]));
    assert.deepEqual(st.verdict(), { decided: true, scp: w.win }, `block ${row.block}: wheels == key -> win (@0x1fe164 rule)`);
  }
});

test('P6-AW roll: key > 9999 refuses by name (T __Init cmp @0x1fe3aa + bhi @0x1fe3b4)', () => {
  const m = createRoP6Minigame(roP6MinigameSpec(231, new Uint8Array([0x10, 0x27, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0])));
  assert.match(m.state.refused, /> 9999/, 'named refusal, never a crash');
});

// ================= passDecode (T233) =================

function passRows() {
  return corpusMini().filter((r) => r.cmd.op === 233);
}

function typePass(st, word) {
  const chars = '0123456789*#';
  for (const c of word) {
    const r = st.keyPress(chars.indexOf(c));
    assert.equal(r.accepted, true, `passDecode key '${c}' accepted`);
  }
}

test('P6-AW passDecode: all 5 T233 rows decode (3-char keys, maxTries, win/lose)', () => {
  const rows = passRows();
  assert.equal(rows.length, 5);
  const want = new Map([
    [239403, { key: '481', maxTries: 9, win: 27, lose: 28 }],
    [283403, { key: '481', maxTries: 9, win: 27, lose: 28 }],
    [357037, { key: '962', maxTries: 6, win: 35, lose: 36 }],
    [358099, { key: '529', maxTries: 6, win: 400, lose: 401 }],
    [358108, { key: '382', maxTries: 6, win: 109, lose: 402 }],
  ]);
  assert.equal(new Set(rows.map((r) => r.block)).size, 5, 'five distinct blocks');
  for (const row of rows) {
    assert.equal(row.cmd.flags4, 0, `chunk${row.chunk}/${row.block}: GetText leg @0x19c046 taken`);
    assert.equal(row.cmd.args.length, 16, 'fwd 16: 4xu32');
    const w = want.get(row.block);
    assert.ok(w, `known T233 block ${row.block}`);
    const key = keyTextOf(row);
    assert.equal(key, w.key, 'key = text run at bank+u32@8');
    const spec = roP6MinigameSpec(233, row.cmd.args, { keyText: key });
    assert.equal(spec.game, 'passDecode');
    assert.equal(spec.keyText, w.key, '3 valid distinct chars kept (@0x1fd8e8-@0x1fd97e)');
    assert.equal(spec.maxTries, w.maxTries, 'maxTries = u32(cmd+12)');
    assert.equal(spec.win, w.win, 'win = u32(cmd+16)');
    assert.equal(spec.lose, w.lose, 'lose = u32(cmd+20)');
    assert.ok(!createRoP6Minigame(spec).state.refused, 'judged — no RNG path on shipped rows');
  }
});

test('P6-AW passDecode: EVERY shipped row is WON first try (own win script)', () => {
  for (const row of passRows()) {
    const spec = roP6MinigameSpec(233, row.cmd.args, { keyText: keyTextOf(row) });
    const st = createRoP6Minigame(spec).state;
    for (let i = 0; i < 11; i++) st.tick();
    assert.equal(st.read().mode, 0, 'intro mode 4 is 11 ticks');
    typePass(st, spec.keyText);
    const r = st.enter();
    assert.deepEqual([r.judged, r.won, r.strikes], [true, true, 3]);
    assert.deepEqual(r.results, ['strike', 'strike', 'strike']);
    assert.equal(st.read().mode, 1, 'sl==3 -> ChangeState(1) (bgt @0x1fd42c -> @0x1fd4b2)');
    let t = 0;
    while (!st.verdict().decided && t < 60) { st.tick(); t += 1; }
    assert.equal(t, 42, 'win -> 31-tick pause -> 11-tick outro -> fire');
    assert.deepEqual(st.verdict(), { decided: true, scp: spec.win });
  }
});

test('P6-AW passDecode: strike/ball/miss + try counting + the lose leg (block 358099)', () => {
  const row = passRows().find((r) => r.block === 358099); // key "529", maxTries 6
  const spec = roP6MinigameSpec(233, row.cmd.args, { keyText: keyTextOf(row) });
  const st = createRoP6Minigame(spec).state;
  for (let i = 0; i < 11; i++) st.tick();
  // "593" vs "529": pos0 exact (strike), '9' at another slot (ball),
  // '3' nowhere (miss):
  typePass(st, '593');
  const r1 = st.enter();
  assert.deepEqual([r1.won, r1.strikes, r1.results], [false, 1, ['strike', 'ball', 'miss']]);
  assert.equal(st.read().mode, 3, 'sl<3 + tries left -> ChangeState(3)');
  assert.equal(st.read().tries, 1);
  assert.equal(st.read().count, 0, 'input cleared for the next try');
  for (let i = 0; i < 11; i++) st.tick();
  assert.equal(st.read().mode, 0, 'next-try pause is 11 ticks');
  // a short ENTER wastes a try (count > 0 gates, empty slots read 0x00):
  st.keyPress(5);
  const rShort = st.enter();
  assert.deepEqual([rShort.judged, rShort.won], [true, false]);
  assert.equal(st.read().tries, 2, 'short ENTER consumed a try');
  for (let i = 0; i < 11; i++) st.tick();
  // four more wrong tries hit maxTries 6 -> lose leg:
  for (let k = 0; k < 4; k += 1) {
    typePass(st, '000');
    const r = st.enter();
    assert.equal(r.won, false);
    if (k < 3) for (let i = 0; i < 11; i++) st.tick();
  }
  assert.equal(st.read().tries, 6);
  assert.equal(st.read().mode, 2, 'tries>=maxTries(>0) -> ChangeState(2) (gate @0x1fd446-4c -> @0x1fd4fa)');
  let t = 0;
  while (!st.verdict().decided && t < 60) { st.tick(); t += 1; }
  assert.equal(t, 42, 'lose -> 31-tick pause -> 11-tick outro -> fire');
  assert.deepEqual(st.verdict(), { decided: true, scp: 401 });
});

test('P6-AW passDecode: back/enter gates, cancel, infinite tries, RNG refusal', () => {
  const row = passRows()[0];
  const spec = roP6MinigameSpec(233, row.cmd.args, { keyText: keyTextOf(row) });
  // gates: enter with count 0 is a no-op; input caps at 3; back pops:
  const st = createRoP6Minigame(spec).state;
  for (let i = 0; i < 11; i++) st.tick();
  assert.deepEqual(st.enter(), { judged: false }, 'count 0: ENTER ignored (@0x1fd386)');
  typePass(st, '481');
  assert.equal(st.keyPress(0).accepted, false, 'capped at 3 (ldrsb/cmp @0x1fcf90-94)');
  assert.equal(st.keyPress(12).accepted, false, 'id > 11 rejected');
  assert.equal(st.back().accepted, true);
  assert.equal(st.read().count, 2);
  // cancel: pending = lose + 11-tick outro (@0x1fcdec):
  st.back(); st.back();
  assert.deepEqual(st.enter(), { judged: false }, 'back to count 0: ENTER ignored again');
  const api = createRoP6Minigame(spec);
  const stc = api.state;
  for (let i = 0; i < 11; i++) stc.tick();
  api.cancel();
  assert.equal(stc.read().mode, 5);
  for (let i = 0; i < 10; i++) { stc.tick(); assert.equal(stc.verdict().decided, false, `outro tick ${i + 1}: no fire`); }
  stc.tick();
  assert.deepEqual(stc.verdict(), { decided: true, scp: spec.lose }, 'fire on the 11th outro tick');
  // maxTries 0 = INFINITE tries (ble @0x1fd448 skips the lose leg when maxTries <= 0):
  const inf = createRoP6Minigame({ game: 'passDecode', keyText: '481', maxTries: 0, win: 27, lose: 28 }).state;
  for (let i = 0; i < 11; i++) inf.tick();
  for (let k = 0; k < 20; k += 1) { typePass(inf, '000'); inf.enter(); for (let i = 0; i < 11; i++) inf.tick(); }
  assert.equal(inf.read().tries, 20);
  assert.equal(inf.read().mode, 0, 'never loses with maxTries 0');
  assert.deepEqual(inf.verdict(), { decided: false, scp: null });
  // keys the engine would roll dice for REFUSE by name (RNG @0x1fd7fc unproven):
  for (const bad of ['48', '112', '4+2', '444']) {
    const m = createRoP6Minigame(roP6MinigameSpec(233, row.cmd.args, { keyText: bad }));
    assert.match(m.state.refused || '', /RNG|refused/, `key "${bad}" refuses by name`);
    m.state.keyPress(0); m.state.back(); m.state.enter();
  }
  // ...while a longer key with 3 valid distinct leading chars is KEPT (tail ignored):
  const m4 = createRoP6Minigame(roP6MinigameSpec(233, row.cmd.args, { keyText: '48199' }));
  assert.equal(m4.state.refused, undefined);
});

test('P6-AW passDecode: kept set is EXACTLY digit|*|# over all 256 byte values (AV45 fix)', () => {
  // Per-char validity, exhaustively: the ADC @0x1fd946-4a computes r2=(c==0x2a),
  // the ite @0x1fd952 keeps digits + '*', the LIVE '#' branch @0x1fd998 keeps '#'.
  // (The phase-2 model kept digit|<=0x2a — 41 values too many; shipped-inert.)
  const row = passRows()[0];
  const keptNow = [];
  for (let v = 0; v < 256; v += 1) {
    const tail = (v === 0x31 || v === 0x39) ? '28' : '19'; // distinct valid filler
    const key = String.fromCharCode(v) + tail;
    const spec = roP6MinigameSpec(233, row.cmd.args, { keyText: key });
    if (spec.keyText === key) keptNow.push(v);
  }
  assert.deepEqual(keptNow, [0x23, 0x2a, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39]);
  // the retired over-keep, pinned exactly: 41 values stop being kept —
  // 0x00-0x22 (35) + 0x24-0x29 (6). (Gate AV45 wrote "39": its own ranges
  // sum to 41; the bytes say 41.)
  const keptOld = [];
  for (let v = 0; v < 256; v += 1) {
    if ((v >= 0x30 && v <= 0x39) || v <= 0x2a) keptOld.push(v);
  }
  const removed = keptOld.filter((v) => !keptNow.includes(v));
  assert.equal(removed.length, 41);
  assert.deepEqual(removed, [...Array(0x23).keys()].concat([0x24, 0x25, 0x26, 0x27, 0x28, 0x29]));
  // '#' and '*' are live-kept through the full model (win drives):
  for (const key of ['#19', '*28']) {
    const spec = roP6MinigameSpec(233, row.cmd.args, { keyText: key });
    assert.equal(spec.keyText, key, `"${key}" kept: '#' via @0x1fd998, '*' via the main gate`);
    const st = createRoP6Minigame(spec).state;
    for (let i = 0; i < 11; i++) st.tick();
    typePass(st, key);
    assert.deepEqual(st.enter().won, true);
  }
});

// ================= old -> new verdict table (round 10 phase 2) =================

test('P6-AW renumber: every shipped minigame row re-judged under T (old -> new)', () => {
  // [block, old verdict under O, new verdict under T] — "verdict" = the game
  // the bytes arm + the script a correct player earns. O verdicts from the
  // round-9 record; T verdicts re-driven above and pinned here in one place:
  const table = [
    // [block, old, new]
    [359026, 'O229 roll key 3505 -> win 27', 'T229 type2 keypad "82871061101" -> win 27'],
    [2351, 'O230 dial (0,0,95,1) UNWINNABLE', 'T230 morse keypad "1358" -> win 351'],
    [236016, 'O230 dial (0,0,95,1) UNWINNABLE', 'T230 morse keypad "4157" -> win 351'],
    [261016, 'O230 dial (0,0,17,0) -> win 18', 'T230 morse keypad "4157" -> win 17'],
    [8021, 'O231 UseSpecificItem (no verdict)', 'T231 roll key 3195 -> win 23'],
    [8022, 'O231 UseSpecificItem (no verdict)', 'T231 roll key 3195 -> win 23'],
    [89009, 'O231 UseSpecificItem (no verdict)', 'T231 roll key 2982 -> win 7'],
    [222075, 'O232 FlashLight (no verdict)', 'T232 dial (6,33,35) -> win 76'],
    [239403, 'O233 NoOp (skipped)', 'T233 passDecode "481" tries 9 -> win 27'],
    [283403, 'O233 NoOp (skipped)', 'T233 passDecode "481" tries 9 -> win 27'],
    [357037, 'O233 NoOp (skipped)', 'T233 passDecode "962" tries 6 -> win 35'],
    [358099, 'O233 NoOp (skipped)', 'T233 passDecode "529" tries 6 -> win 400'],
    [358108, 'O233 NoOp (skipped)', 'T233 passDecode "382" tries 6 -> win 109'],
  ];
  assert.equal(table.length, 13, '13 re-keyed rows (T229/230/231/232/233)');
  for (const [block, oldV, newV] of table) {
    const rows = corpusMini().filter((r) => r.block === block && r.cmd.op >= 229 && r.cmd.op <= 233);
    assert.equal(rows.length, 1, `block ${block}: exactly one T-band command (${oldV} => ${newV})`);
  }
  // ...plus the 27 unchanged rows (T225 x15, T227 x1, T228 x11) = 40:
  const rest = corpusMini().filter((r) => [225, 227, 228].includes(r.cmd.op));
  assert.equal(rest.length, 27);
});
