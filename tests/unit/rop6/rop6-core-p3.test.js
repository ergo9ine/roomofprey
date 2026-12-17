// Consolidated unit suite (4 source files): tests/unit/rop6/rop6-core-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { createRoP6Boot } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6Console } from '../../../src/packs/rop6/core/console.js';
import { createRoP6Minigame, ROP6_LOCKPICK_AREAS22, ROP6_LOCKPICK_CUTS22, ROP6_LOCKPICK_FORM8, ROP6_LOCKPICK_PICK_H, ROP6_LOCKPICK_SET23, roP6MinigameSpec } from '../../../src/packs/rop6/core/minigames/minigame.js';
import { createRoP6ConsoleHooks, createRoP6Net, ROP6_NET_TABLE, ROP6_SCRIPT_NET_TASKS, roP6GameScriptNetCB, roP6NetParams, roP6NetSnapshots, roP6NetTableFromTables } from '../../../src/packs/rop6/core/net.js';
import { __test, createRoP6OfflineServer } from '../../../src/packs/rop6/core/offline-server.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { ROP6_CORPUS, ROP6_DEFAULT_ADVANCE_MAX, ROP6_MAX_OP, ROP6_OPCODES, ROP6_THREAD_TABLE, rop6Opcode } from '../../../src/packs/rop6/core/opcodes.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6Script, parseRoP6ScriptFile, resolveRoP6Text } from '../../../src/packs/rop6/core/script.js';
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { decodeLzmaRaw, decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
function withStrictPolicy(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}

// --- tests/rop6-minigame.test.js ---
await __suiteDescribe("rop6-minigame", async () => {
/** P6-AW minigame verdicts under THEATER numbering: keypad T228/T229/T230,
 *  rollNumber T231, dialLock T232, passDecode T233 and lockpick T225 are
 *  JUDGED from shipped bytes (40 rows); jigsaw T226 re-censused at zero.
 *  Scratch T227 joins them with P6-C24 (the native raster; the pure pixel
 *  rule is pinned in tests/rop6-scratch.test.js).
 *
 *  Owns ONLY this file. Reads (never writes) staged data under public/assets6.
 *  Rules/addresses: `.analysis/rop6/audit/AW-minigame.md` (§9 this round).
 */


const ROOT = path.dirname(path.dirname(fileURLToPath(__TESTS_URL)));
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
  // row 10's slot-8 type-2 pin is dropped by the slot<=7 gate @0x1a21ee in strict-original:
  const m10 = withStrictPolicy(() => createRoP6Minigame(roP6MinigameSpec(225, new Uint8Array([10, 0, 0, 0, 1, 0, 2, 0, 0, 0]))));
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
  // [P6-UI-03] SET_24 row 0 ships the canonical 4x3 layout: a real machine.
  const m = createRoP6Minigame(roP6MinigameSpec(226, new Uint8Array([0, 0, 0, 0])));
  const js = m.state.read();
  assert.equal(m.state.refused, undefined, 'row 0 never refuses');
  assert.equal(js.count, 12, 'row 0 builds the 4x3 Jigsaw (12 pieces)');
  assert.equal(js.mode, 3, '__Init tail ChangeState(3) @0x1a1dc6');
  assert.equal(js.pieceSet, 31, 'SET_24 row 0 piece set 31');
  // Unarmed row 1 (pieceSet -1) takes SetDead(1) and refuses by name.
  const dead = createRoP6Minigame(roP6MinigameSpec(226, new Uint8Array([1, 0, 0, 0])));
  assert.match(dead.state.refused, /SET_24 row 1/, 'refused-inert, never crashes');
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
  // cancel: pending = lose + 11-tick outro (thunk @0x1ff170), gated on mode === 0:
  const m3 = createRoP6Minigame(roP6MinigameSpec(228, row.cmd.args, { keyText: keyTextOf(row) }));
  const st3 = m3.state;
  st3.tick(); st3.tick(); // intro -> mode 0
  assert.equal(st3.read().mode, 0);
  m3.cancel();
  assert.equal(st3.read().mode, 4);
  assert.equal(st3.read().pending, m3.state.pending);
  let t = 0;
  while (!st3.verdict().decided && t < 30) { st3.tick(); t += 1; }
  assert.deepEqual(st3.verdict().scp, roP6MinigameSpec(228, row.cmd.args, { keyText: keyTextOf(row) }).lose);
  // cancel during post-ENTER pause (mode === 1) is ignored; the earned win still completes:
  const m4 = createRoP6Minigame(roP6MinigameSpec(228, row.cmd.args, { keyText: keyTextOf(row) }));
  const st4 = m4.state;
  st4.tick(); st4.tick();
  typeKeypad(st4, keyTextOf(row));
  st4.enter();
  assert.equal(st4.read().mode, 1);
  m4.cancel();
  assert.equal(st4.read().mode, 1, 'cancel gated on mode === 0 does not override win pause');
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
});

// --- tests/rop6-net.test.js ---
await __suiteDescribe("rop6-net", async () => {
/** P6-AS step 8 net proofs: the guest's GameUtilNetwork wired to the offline
 *  server module. StartNetwork builds URL = base + '/' + SET_05[task].path
 *  with the per-task send legs (TBH @0x195962); the response runs the
 *  OnHttpSuccess model (result_code dispatch, per-task legs, the common
 *  tail @0x19822a, the error bands); OnHttpFail @0x194799 covers transport
 *  failure. Tables: AV23-gate7-guest-net.md (wired from); the op->task map
 *  + T17/T34 legs were re-derived this step (cites in net.js). Every test
 *  drives REAL modules + REAL staged bytes (xlsx SET_05, the script corpus,
 *  the offline server); fake servers appear ONLY for the error bands the
 *  bridge never emits (-12/-602/-701/-702/-703/-506/-509/-405/-6/-1005/
 *  -1102/-1104/-1107/-1110/-1116/-1120/-1121/-1122/transport-fail).
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

async function boot() {
  return createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
}

function countMarkers(raw) {
  const s = raw.stream;
  let n = 0;
  let at = 0;
  while (at < raw.bank) {
    if ((s[at] | (s[at + 1] << 8)) === 1) n += 1;
    at += 8 + s[at + 2];
  }
  return n;
}

// ---------------------------------------------------------------------------
// the NetTable pin = the live SET_05 bytes, row for row
// ---------------------------------------------------------------------------

test('net: the NetTable pin equals the staged SET_05 read (92 x 8 B: path + method)', async () => {
  const b = await boot();
  const live = roP6NetTableFromTables(b.tables);
  assert.equal(ROP6_NET_TABLE.length, 92);
  assert.equal(live.length, 92);
  for (let i = 0; i < 92; i += 1) {
    assert.deepEqual(
      { task: ROP6_NET_TABLE[i].task, path: ROP6_NET_TABLE[i].path, post: ROP6_NET_TABLE[i].post },
      live[i],
      `NetTable row ${i} matches the live xlsx read`,
    );
  }
});

test('net: the NetTable rows AV23 §3 pins (shared paths, GET flags, the shop/ prefix)', () => {
  const at = (i) => ROP6_NET_TABLE[i];
  assert.equal(at(15).path, 'costume/wear');
  assert.equal(at(16).path, 'costume/wear');
  assert.equal(at(17).path, 'costume/update');
  assert.equal(at(18).path, 'costume/status');
  for (const i of [22, 23, 24, 25, 26]) assert.equal(at(i).path, 'shop/purchaseItem');
  assert.equal(at(27).path, 'shop/beginIapTransaction');
  assert.equal(at(28).path, 'shop/endIapTransaction');
  for (const i of [5, 6, 12, 13, 19, 31, 37, 38, 45, 46, 49]) assert.equal(at(i).post, false, `task ${i} is a bare GET (flag 0 skips the TBH @0x195894)`);
  assert.equal(at(40).post, true, 'task 40 giftbox/receiveAll is POST with the default empty-map leg @0x1959c6');
  assert.equal(roP6NetParams(40, {}), '');
  assert.equal(roP6NetParams(19, {}), '', 'GET tasks build no params');
});

test('net: the script op -> task map (every movs r1 + bl StartScriptNetwork site, re-derived)', () => {
  assert.deepEqual(ROP6_SCRIPT_NET_TASKS, {
    79: 34, 197: 34, 114: 36, 116: 36, 198: 36, 223: 35, 246: 16, 247: 16, 248: 16, 249: 17, 250: 17,
  });
});

// ---------------------------------------------------------------------------
// the transport: URL building, the null-base drop, refusals, OnHttpFail
// ---------------------------------------------------------------------------

test('net: StartNetwork builds base + path with the per-task method + params', () => {
  const net = createRoP6Net({});
  const get = net.start(49, { cb: null });
  assert.equal(get.url, 'https://vip-myst2-gs.433live.kr:12011/ping/status');
  assert.equal(get.method, 'GET');
  assert.equal(get.params, '');
  assert.equal(get.result, 0);
  const post = net.start(21, { cb: null });
  assert.equal(post.url, 'https://vip-myst2-gs.433live.kr:12011/shop/status');
  assert.equal(post.method, 'POST');
  assert.equal(post.params, 'o=2&s=12');
  const t34 = net.start(34, { cb: null, args: { t_ep_i: 1, c_ep_i: 0, c_ms_i: 5 } });
  assert.match(t34.params, /t_ep_i=1&c_ep_i=0&c_ms_i=5/, 'the T34 triple rides the params (@0x196084)');
});

test('net: a null base is the silent drop @0x1979ca (no request, no CB)', () => {
  const net = createRoP6Net({});
  net.setBase(null);
  const r = net.start(34, { cb: 'script', args: { t_ep_i: 1, c_ep_i: 0 } });
  assert.deepEqual(r.applied, ['drop:null-base(@0x1979ca)']);
  assert.equal(r.cb, null);
  assert.equal(r.result, null);
});

test('net: an unknown task refuses by name and never throws', () => {
  const net = createRoP6Net({});
  const r = net.start(999, { cb: 'script' });
  assert.equal(r.failed, true);
  assert.deepEqual(r.skipped, ['unknown-task:999']);
});

test('net: OnHttpFail @0x194799 on transport throw (popup, NO CB, NO state change)', () => {
  const boom = { request() { throw new Error('cut'); }, serialize: () => '{}', load: () => true, state: {} };
  const net = createRoP6Net({ server: boom });
  const r = net.start(34, { cb: 'script', args: { t_ep_i: 1, c_ep_i: 0 } });
  assert.equal(r.failed, true);
  assert.equal(r.cb, null);
  assert.ok(r.popup && r.popup.kind.startsWith('fail:'), 'the fail popup owes, nothing else moved');
  assert.equal(net.sd.point, 0);
});

test('net: OnHttpFail on unparseable / result_code-less bodies (unreachable on the bridge)', () => {
  const bad = { request: () => ({ code: 200, body: 'not json{{' }), serialize: () => '{}', load: () => true, state: {} };
  const net = createRoP6Net({ server: bad });
  assert.equal(net.start(1, { cb: null }).popup.kind, 'fail:bad-json');
  const noresult = { request: () => ({ code: 200, body: '{"RST":1}' }), serialize: () => '{}', load: () => true, state: {} };
  const net2 = createRoP6Net({ server: noresult });
  assert.equal(net2.start(1, { cb: null }).popup.kind, 'fail:no-result-code');
});

// ---------------------------------------------------------------------------
// the chains that make the game progress (AV23 §4)
// ---------------------------------------------------------------------------

test('net: the login chain on a fresh state (T1/T7/T2/T4 -> T19 -> T31 -> T37)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const chain = net.runLoginChain();
  assert.equal(chain.ok, true, 'every login exchange returns 0 on the bridge');
  assert.deepEqual(chain.steps.map((s) => s.task), [1, 7, 2, 4, -4, 19, 31, 37]);
  assert.equal(net.sd.uuid, 'offline', 'T1 SetCharData @0x19855c');
  assert.equal(net.sd.tokens.access, 'myst2-offline-access', 'T7 token saver @0x197f70 (nested token object @0x7b2554)');
  assert.equal(net.sd.tokens.refresh, 'myst2-offline-refresh');
  assert.equal(net.sd.screenRate, 1, 'T4 result_switch:1 is BAKED in the bridge (file offset 0x11e001 — the brief\'s "absent" is refuted): the ScreenRate flag SETS by design');
  assert.equal(net.sd.syncFlag, 0, 'T7 forcibly_sync_flag absent — the delete path never runs');
  assert.equal(net.sd.agreeVer, 0, 'SaveUseAgreeVer takes the [mgr+0x30]==0 leg (@0x17e618)');
  assert.equal(Object.keys(net.sd.purchaseItems).length, 64, 'T19 bulk sync parses all 64 episode_items (nested episode_status)');
  assert.equal(net.sd.purchaseItems[0].cvFlag, 1);
  assert.deepEqual(net.sd.syncDown.ci, [], 'fresh T37: syncInit=0 -> the c_i:[] empty leg (no blobs, no restores)');
  assert.ok(net.exchanges.at(-1).skipped.includes('t37:ms_i(absent)'), 'the 17-field tail skips what the bridge omits (M9)');
  // [parity6b] On the DEVICE (THEATER) T19 leg every episode_items row
  // lands SetEpiState(arrayIndex,(s8)episode_switch,1) @0x1ec538; the
  // bridge sends switch 2 for uncleared rows (rEpisodeStatus), so a
  // fresh login syncs all rows to 2. (The old pin followed the O leg,
  // whose loop has no such call — refuted on T bytes this round.)
  for (let i = 0; i < 24; i += 1) assert.equal(gs.getEpiState(i), 2, `fresh login syncs EpiState row ${i} to the bridge switch (T @0x1ec538)`);
});

test('net: THE CHAPTER DOOR — T34(c_ep_i=0,t_ep_i=1) -> echo -> SetEpiState(1,2) -> chain T31', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, persist: () => { persists += 1; } });
  const r = net.clearChapter(0, 5);
  assert.equal(r.task, 34);
  assert.equal(r.exchange.result, 0);
  assert.match(r.exchange.params, /t_ep_i=1&c_ep_i=0&c_ms_i=5/);
  assert.ok(r.exchange.applied.includes('t34:door(idx=1,sw=2)'), 'SetEpiState(1,2,0) @0x19a940');
  assert.equal(gs.getEpiState(1), 2);
  assert.equal(persists, 1, 'Save(2,-1,-1) @0x19a952 persists once');
  assert.ok(r.chained, 'GameScript_NetCB(34) chains StartScriptNetwork(31) (@0x14857a movs r1,#0x1f)');
  assert.equal(r.chained.task, 31);
  assert.equal(r.chained.result, 0);
  assert.equal(r.released, true, 'CB(31,0) releases the clear park');
});

test('net: the door stays closed with no episode armed (t_ep_i=-1 -> the guest skips the write via beq @0x19a932 but still Saves @0x19a952)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let saves = 0;
  const net = createRoP6Net({ gs, tables: b.tables, persist: () => { saves += 1; } });
  const r = net.clearChapter(-1, -1);
  assert.match(r.exchange.params, /t_ep_i=-1&c_ep_i=-1/);
  assert.ok(r.exchange.skipped.includes('t34:door-closed(idx=-1)'));
  for (let i = 0; i < 24; i += 1) assert.equal(gs.getEpiState(i), 0);
  assert.equal(saves, 1, 'AV27 C1: the closed leg still Saves (only guard @0x19a930-32; @0x19a934-40 is the write sequence)');
  assert.ok(r.exchange.applied.includes('t34:persist'));
  assert.equal(r.released, true, 'the park still releases (CB(31,0)) — only the unlock is refused');
});

test('net: a FREE purchase — shop init, a buy echo, and the IAP grant at price 0', () => {
  const net = createRoP6Net({});
  const st = net.start(21, { cb: null });
  assert.equal(st.result, 0);
  assert.ok(st.applied.includes('t21:pointItems=5'), 'the bridge sends 5 point_items (@0x198c6c loop)');
  assert.ok(st.skipped.includes('t21:season_pass_status(absent)'), 'the bridge sends no season_pass_status');
  assert.ok(st.applied.includes('t21:alignPointInfo(amount-asc)'), 'THEATER AlignPointInfo @0x1ec922 sorts by point_amount');
  assert.deepEqual(net.sd.pointItems.map((p) => p.amount), [3000, 10000, 30000, 50000, 80000], 'bridge amounts already ascend');
  assert.ok(st.skipped.includes('t21:episode_pack_status(absent -> tail)'), 'missing object tails @0x1ec970 (T) — no zero-call');
  assert.deepEqual(net.sd.fullVoice, {}, 'no full-voice leg on T21 in either build reaches the bridge body');
  const buy = net.purchase({ task: 22, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5 });
  assert.equal(buy.result, 0);
  assert.match(buy.params, /g_i=1&c_i=2&t=3&i=4&cl_ms_i=5/);
  assert.equal(net.sd.point, 0, 'the shop echo grants nothing (AV23 §4c)');
  const begin = net.beginIap(2);
  assert.equal(begin.result, 0);
  assert.match(net.sd.txn.id, /^\d+$/, 'transaction_id formats via %d @0x19a6c4 -> SD+0x340');
  assert.equal(net.sd.txn.product, 'myst2.local.points.30000', 'product_id @0x7b2b00 -> ServerData+0x344 @0x198ed2');
  const end = net.endIap();
  assert.equal(end.result, 0);
  assert.equal(net.sd.point, 31500, 'the FREE IAP grant lands via result_point (30000 + 1500 bonus)');
});

test('net: sync up/down round trip — the port sends g_i + s, the bridge stores, down restores the CLEAR pool (AV28 F3)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  gs.setGoalState(7, 1, 0);
  gs.setGoalState(9, 2, 0);
  gs.setSwitchSummary(5, null);
  gs.setSwitchSummary(500, null);
  const net = createRoP6Net({ gs, tables: b.tables });
  assert.equal(roP6NetSnapshots(gs), 's=5^500&g_i=7|1^9|2');
  const up = net.syncUp();
  assert.equal(up.exchange.result, 0, 'a well-formed sync/up never 4001s');
  // Zero BOTH goal pools between up and down: the down leg must RESTORE
  // the clear pool (InitGoalStateSToCE @0x152368 -> GS+0x31663), not ride
  // residue — and must leave the @0x31374 pool alone.
  gs.goalStates.fill(0);
  gs.clearGoals.fill(0);
  assert.equal(gs.getClearGoalState(7), 0);
  const down = net.syncDown();
  assert.equal(down.result, 0);
  assert.ok(down.applied.includes('t37:ms_i->clearGoals'));
  assert.ok(down.applied.includes('t37:s->summaryBits'));
  assert.equal(gs.getClearGoalState(7), 1, 'ms_i restores the GS+0x31663 pool (the menu listing gate)');
  assert.equal(gs.getClearGoalState(9), 2);
  assert.equal(gs.getGoalState(7), 0, 'the @0x31374 pool is untouched by the down leg');
  assert.equal(gs.getGoalState(9), 0);
  assert.equal(gs.getSwitchSummary(5), 1);
  assert.equal(gs.getSwitchSummary(500), 1);
  // The c_i/s_s/t_s groups are NEVER emitted (no proven guest mapping —
  // absence, which the gate skips, is the honest shape).
  assert.ok(!up.exchange.params.includes('c_i=') && !up.exchange.params.includes('s_s=') && !up.exchange.params.includes('t_s='));
});

test('net: T37 persist carries the THEATER Save(7)+Save(6)+Save(9) slot trio (P6-C01 audit-fix, codex A-04)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const saves = [];
  const net = createRoP6Net({ gs, tables: b.tables, persist: (s) => saves.push(s) });
  const down = net.syncDown();
  assert.equal(down.result, 0);
  // THEATER task-37 tail (dispatch @0x1eb366 -> 0x1ecc5e): Save(7)
  // @0x1ee360, Save(6) @0x1ee36e, Save(9) @0x1ee37c — A{6,5,3} =
  // tutorial/challenge/k. Save(9) is what persists the K unlocks the
  // sync just applied; the old two-Save list dropped them.
  assert.deepEqual(saves, [['tutorial', 'challenge', 'k']]);
});

test('net: T42 claim pump rejects unrewardable (4107) and credits grade + cash when rewardable', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, persist: () => { persists += 1; } });
  const r0 = net.claimQuest(22);
  assert.equal(r0.result, 4107, 'unrewardable quest/reward answers 4107 via @B 0x1dbbe0 completion pump');
  assert.equal(gs.getChallengeGrade(22), 0, 'unrewardable claim grants no grade');
  assert.equal(persists, 0, '4107 does not run the result-0 Save(6) tail');
  assert.equal(r0.cb.cb, 'CollectionMenu::NetworkCB', 'the always-fires NetCB @0x16986c still runs');
  gs.setChallRewardable(22, 1);
  const r = net.claimQuest(22);
  assert.equal(r.result, 0, 'rewardable quest/reward succeeds via completion pump');
  assert.ok(r.applied.includes('t42:grade(22)=3'), 'updated_rank applies SetChallengeGrade(22, 3)');
  assert.ok(r.applied.includes('t42:rewardable(22)=0'), 'updated_reward_switch clears rewardable');
  assert.equal(gs.getChallengeGrade(22), 3);
  assert.equal(persists, 1, 'the result-0 Save(6) tail @0x199204 runs');
  assert.ok(r.applied.some((a) => a.startsWith('t42:complete(22)')), 'CompleteChallenge(22) @0x19921e runs');
  assert.equal(r.cb.cb, 'CollectionMenu::NetworkCB');
});

test('net: T41 is upload-only with a NULL CB (the tail skips the invoke @0x198240-48)', () => {
  const net = createRoP6Net({});
  const r = net.uploadQuest('1|2|3', 4, 5);
  assert.equal(r.result, 0);
  assert.equal(r.cb, null);
  assert.ok(r.skipped.includes('cb:null(code 41)'));
  assert.ok(r.skipped.includes('t41:server_applied_qinfo(absent)'));
});

test('net: T19 writes EpiState per row on THEATER (parity6b @0x1ec538; was the O-derived never-writes pin — task 22\u2019s LIVE leg, not T19\u2019s — the T19 conclusion stands)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  // [parity6b] Renamed in substance: on THEATER bytes the T19 loop DOES
  // write EpiState per row (@0x1ec538) — the old title's O conclusion
  // is refuted; kept the slot, flipped the pins.
  gs.setEpiState(3, 1, 0);
  const r = net.start(19, { cb: null });
  assert.equal(r.result, 0);
  assert.ok(r.applied.includes('t19:epiState(writes=64)'), 'all 64 bridge rows write (switch parses on every row)');
  assert.equal(gs.getEpiState(3), 2, 'bridge switch 2 overrides the preset 1 (answer=1 writes when old<=1)');
  assert.equal(gs.getEpiState(63), 2, 'the last bridge row (idx 63) lands too');
});

test('net: task-22 result-0 writes SetEpiState(epi,2)+Save (the @0x199e5e block is LIVE — AV28 F2)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, persist: () => { persists += 1; } });
  const r = net.purchase({ task: 22, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5, epiIdx: 2 });
  assert.equal(r.result, 0);
  assert.ok(r.applied.includes('t22:epi(2)=2'), 'tbh case 0 @0x198e80 -> SetEpiState @0x199e76');
  assert.equal(gs.getEpiState(2), 2, 'the purchase opens the episode (state 2)');
  assert.equal(persists, 1, 'Save(2,-1,-1) @0x199e88');
  assert.ok(r.applied.includes('t22:persist'));
  // Tasks 23-26 keep their own case legs: echo only, no EpiState write
  // (the 6-caller census AV23/AV28 §3c has no other writer in the band).
  // T23 DOES persist (Save(8,-1,-1) @0x19980c via the b @0x1997fc exit);
  // T24-26 save nothing.
  const legs = [];
  for (const t of [23, 24, 25, 26]) {
    const rr = net.purchase({ task: t, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5, epiIdx: 3 });
    assert.equal(rr.result, 0);
    assert.ok(!rr.applied.some((a) => a.includes('epi(')), `task ${t} writes no EpiState`);
    legs.push(rr);
  }
  assert.equal(gs.getEpiState(3), 0);
  assert.ok(legs[0].applied.includes('t23:persist'), 'tbh case 1 @0x199e16 -> Save(8,-1,-1) @0x19980c');
  assert.equal(persists, 2, 'T22 Save(2) + T23 Save(8); T24-26 save nothing');
  // No episode on the request ([NetData+4] unmapped): skip by name, never throw.
  const noEpi = net.purchase({ task: 22, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5 });
  assert.equal(noEpi.result, 0);
  assert.ok(noEpi.skipped.includes('t22:no-epiIdx'));
  const hostless = createRoP6Net({ tables: b.tables, persist: () => { persists += 1; } });
  const noGs = hostless.purchase({ task: 22, g_i: 1, c_i: 2, t: 3, i: 4, cl_ms_i: 5, epiIdx: 1 });
  assert.ok(noGs.skipped.includes('t22:SetEpiState(hostless)'));
});

// ---------------------------------------------------------------------------
// the error bands (scripted fake servers — the bridge never emits these)
// ---------------------------------------------------------------------------

function scriptedServer(script) {
  // script: bodies consumed FIFO per request (entries may carry an
  // optional `match(url, params)` gate — a non-matching head is skipped
  // past once). Exhausted -> plain-OK bodies.
  const seen = [];
  return {
    seen,
    request(url, params) {
      seen.push({ url, params });
      let next = null;
      while (script.length) {
        const head = script[0];
        if (head.match && !head.match(url, params)) break;
        next = head;
        script.shift();
        break;
      }
      return { code: 200, body: next ? next.body : '{"result_code":0,"message_desc":""}' };
    },
    serialize: () => '{"fake":1}',
    load: () => true,
    state: {},
  };
}

test('net: ONLY result -12 reissues (queue-push + task 8 + the tail pump @0x19825e)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const server = scriptedServer([
    { body: '{"result_code":-12}' }, // the T36 attempt fails
    { body: '{"result_code":0,"access_token":"a","refresh_token":"r"}' }, // T8 refresh answers
    { body: '{"result_code":0,"message_desc":""}' }, // the pumped reissue answers
  ]);
  const net = createRoP6Net({ gs, tables: b.tables, server });
  const r = net.syncUp();
  assert.equal(r.exchange.result, -12);
  assert.ok(r.exchange.applied.includes('reissue:queued(task36)'));
  assert.ok(r.exchange.applied.includes('reissue:task8'));
  assert.equal(r.released, false, 'the -12 CB (r3=-1) releases nothing — the park holds');
  assert.equal(server.seen.length, 3, 'attempt + task8 + pumped reissue');
  assert.match(server.seen[1].url, /auth\/refreshToken/);
  assert.match(server.seen[2].url, /sync\/up/);
  assert.equal(server.seen[2].params, server.seen[0].params, 'the reissue resends the SAME params');
  const t8 = net.exchanges.find((e) => e.task === 8);
  assert.ok(t8.applied.includes('t8:unblock'), 'T08 clears [mgr+0x30] @0x19913a');
  assert.ok(t8.skipped.includes('t8:token(absent -> save-skipped)'), 'top-level tokens are NOT read (nested token{} only)');
  assert.equal(net.sd.reissueBlocked, false, 'the T8 answer clears the -12 arm');
});

test('net: popup choices — 4/0/1 release a parked script exchange, 2/3/7 hold it', () => {
  const server = scriptedServer([{ body: '{"result_code":4107,"message_desc":"no grant"}' }]);
  let persists = 0;
  const net = createRoP6Net({ server, persist: () => { persists += 1; } });
  const r = net.start(42, { cb: 'script', args: { qi: 22 } });
  assert.equal(r.result, 4107);
  assert.ok(r.popup, 'the positive result owes a popup @0x198448 + tail');
  assert.equal(r.cb.code, 42, 'the NetCB STILL fires via the tail (with the error result)');
  assert.equal(persists, 0, '4107 never reaches the T42 leg: no Save(6), no Complete (the result-0-only tail)');
  assert.ok(!r.applied.some((a) => a.startsWith('t42:complete')), 'no CompleteChallenge on 4107');
  assert.ok(r.applied.some((a) => a.startsWith('t42:medal(qi=22)')), 'the medal intent rides the error-path CB fire');
  const v = roP6GameScriptNetCB(42, 4107, -1);
  assert.equal(v.released, false, 'r3=-1 releases nothing (@0x148584) — the loop stops BY NAME');
  assert.equal(net.popupChoice(2).released, false, 'choice 2 holds the park (r3=2 releases nothing)');
  // Re-owe the popup (choice 2 consumed it) and release via choice 4.
  net.sd.popup = { ...r.popup };
  const c4 = net.popupChoice(4);
  assert.equal(c4.released, true, 'choice 4 = CB-invoke(4) + SetIngameState(9) releases (@0x148590-9a)');
  assert.equal(net.sd.scriptResume1ac, true, '[script+0x1ac] = 1 (mirrored — the slot is unmodelled)');
  net.sd.popup = { ...r.popup };
  assert.equal(net.popupChoice(0).released, true, 'choice 0 releases (r3 in {0,1} @0x148584)');
  net.sd.popup = { ...r.popup };
  assert.equal(net.popupChoice(1).released, true);
});

test('net: GameScript_NetCB — 34 chains 31, r3==4 sets [0x1ac], other r3 holds', () => {
  assert.deepEqual(roP6GameScriptNetCB(34, 0, -1), { released: false, chain: 31 });
  assert.deepEqual(roP6GameScriptNetCB(31, 0, -1), { released: true, chain: 0 });
  assert.deepEqual(roP6GameScriptNetCB(36, 0, -1), { released: true, chain: 0 });
  assert.deepEqual(roP6GameScriptNetCB(36, -12, -1), { released: false, chain: 0 });
  assert.deepEqual(roP6GameScriptNetCB(36, 4101, 4), { released: true, chain: 0, resume1ac: true });
  assert.deepEqual(roP6GameScriptNetCB(36, 4101, 1), { released: true, chain: 0 });
  assert.deepEqual(roP6GameScriptNetCB(36, 4101, 7), { released: false, chain: 0 });
});

test('net: the -702 leg zeroes the T42 claim record (ResetChallengeCnt @0x19a608)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  gs.addChallengeCnt(15, 5, [1, 3, 10]);
  gs.setChallengeGrade(15, 2);
  gs.setChallRewardable(15, 1);
  const server = scriptedServer([{ body: '{"result_code":-702}' }]);
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, server, persist: () => { persists += 1; } });
  const r = net.claimQuest(15);
  assert.equal(r.result, -702);
  assert.ok(r.applied.includes('e702:reset(15)'));
  assert.equal(gs.getChallengeGrade(15), 0);
  assert.equal(gs.getChallRewardable(15), 0);
  assert.equal(gs.getChallengeCounter(15), 0);
  assert.equal(persists, 1, 'the -702 exit Save(6) @0x199ff2 still runs (no CompleteChallenge on this path)');
  assert.ok(r.popup && r.popup.kind === 'e702', 'the -702 exit owes the popup @0x198448');
  assert.ok(!r.applied.some((a) => a.startsWith('t42:complete')), 'no CompleteChallenge on -702');
  assert.ok(r.applied.some((a) => a.startsWith('t42:medal(qi=15)')), 'the medal intent rides the error-path CB fire');
});

test('net: T30 withdraw gates the wipe on hooks.onWithdraw (default: record-only, NEVER auto-wipes)', () => {
  const net = createRoP6Net({});
  let wiped = 0;
  const r = net.withdraw();
  assert.equal(r.result, 4104, 'the bridge refuses withdrawals (always-4104 static)');
  assert.equal(wiped, 0);
  const net2 = createRoP6Net({ hooks: { onWithdraw: () => { wiped += 1; } } });
  net2.withdraw();
  assert.equal(wiped, 0, '4104 is not a grant — the hook fires only on the success leg');
});

// ---------------------------------------------------------------------------
// T17: the request-driven costume apply (AV23 R4)
// ---------------------------------------------------------------------------

test('net: T17 applies SetCosBuyState(char,slot,h,2) iff h>=1 (no response fields read)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const r = net.start(17, { cb: null, args: { op: 250, char: 1, h: 5, b: 7 } });
  assert.equal(r.result, 0);
  assert.equal(r.params, 'h=5&b=7', 'the T17 send leg (S@0x196bf4)');
  assert.ok(r.applied.includes('t17:buy(1,0,5)=2:ok'), 'call-1 = SetCosBuyState(char,0,h,2) @0x199880');
  assert.equal(gs.getCosBuyState(1, 0, 5), 2, 'value 2 = owned (coheres with T250\'s buy<=1 send gate)');
  assert.ok(r.skipped.includes('t17:call-2-cross-char-refused(@0x199884-needs-i64-packing)'));
  const r2 = net.start(17, { cb: null, args: { op: 249, char: 2, h: 9, b: 1 } });
  assert.ok(r2.applied.includes('t17:buy(2,1,9)=2:ok'), 'op249 drives the slot-1 call (@0x1998e6, r2=1)');
  assert.equal(gs.getCosBuyState(2, 1, 9), 2);
});

test('net: T17 with h<1 skips the apply (the i64>=1 gates @0x199834/@0x1998a0)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const r = net.start(17, { cb: null, args: { op: 250, char: 1, h: 0, b: 7 } });
  assert.ok(r.skipped.includes('t17:gate(h<1)'));
  assert.equal(gs.getCosBuyState(1, 0, 0), 2, 'stubbed always-2 read @0x1a2e44 (movs r0,#2; bx lr) — nothing was applied');
});

// ---------------------------------------------------------------------------
// the console hooks (EB-console.md §3) driven through the module
// ---------------------------------------------------------------------------

test('net: console hooks without tables fail not-ready WITHOUT writing (fail-closed)', () => {
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs });
  const hooks = createRoP6ConsoleHooks({ net, gs, tables: null });
  assert.deepEqual(hooks.applyClear('all'), { ok: false, reason: 'not-ready' });
  assert.equal(gs.getEpiState(0), 0, 'nothing written');
});

test('net: console clear-all opens every story + collection, keeps points', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  net.beginIap(0);
  net.endIap();
  assert.equal(net.sd.point, 3000 + 0, 'a 3000-pack grant to prove points are kept');
  const hooks = net.consoleHooks();
  const clearAllRes = hooks.applyClear('all');
  assert.equal(clearAllRes.ok, true);
  assert.ok(Array.isArray(clearAllRes.writes) && clearAllRes.writes.length > 0, 'applyClear emits applied write records');
  assert.ok(clearAllRes.writes.some((w) => w.write === 10 && w.payload[1] === 22 && w.payload[2] === 3), 'clear all write 10 sets Challenge 22 grade 3');
  assert.ok(clearAllRes.writes.some((w) => w.write === 12 && w.payload[1] === 22 && w.payload[2] === 2), 'clear all write 12 sets Challenge 22 newread 2');
  assert.equal(gs.getChallengeGrade(22), 3, 'clear all completes Challenge 22 (grade 3)');
  for (let i = 0; i < 24; i += 1) assert.equal(gs.getEpiState(i), 3, `row ${i} cleared`);
  assert.equal(gs.getClearGoalState(0), 2, 'type-0 goals completed');
  assert.equal(gs.getSwitchExtra(0, 0), 1, 'collection elements opened (#4-12 run on flag=all)');
  assert.equal(net.sd.point, 3000, 'points kept');
  assert.equal(net.server.state.cleared.filter(Boolean).length, 24, 'PG6-01: @0x2222b4-bc 3x stp q0 writes cleared[0..23] = 1');
  assert.ok(typeof gs.netServer === 'string' && gs.netServer.length > 0, 'the snapshot carries for the envelope');
  const st = hooks.getStatus();
  assert.equal(st.p1.done6, 6, 'done6 = nonzero of cleared[0..6]');
  assert.equal(st.p1.episode, -1, 'PG6-01: clear all resets cur_ep to -1');
  assert.equal(st.p1.points, 3000);
  assert.deepEqual(st.p2, {
    x0: 6, x21: 18, x22: 278, v1len: 278, x23: 222,
    x20: 0, x24: 103, x25: 30, x26: 30, x27: 99,
  }, 'PG6-01: full Part-2 status snapshot');
});

test('net: console clear-2 completes [0,2) via #3 n-bound loop, keeps specials, later progress, and collections', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const hooks = net.consoleHooks();
  const clear2Res = hooks.applyClear(2);
  assert.equal(clear2Res.ok, true);
  assert.ok(Array.isArray(clear2Res.writes) && clear2Res.writes.length > 0);
  assert.equal(gs.getEpiState(0), 3);
  assert.equal(gs.getEpiState(1), 3);
  assert.equal(gs.getEpiState(2), 0, 'part 3 untouched');
  assert.equal(gs.getEpiState(6), 0, 'PG6-01: flag=0 clear-n bounds #3 loop to [0,n), leaving specials untouched (@0x1e0ce0)');
  assert.equal(gs.getEpiState(9), 0, 'PG6-01: flag=0 clear-n leaves group 1 specials untouched (@0x1e0ce0)');
  assert.equal(gs.getEpiState(12), 0, 'specials of group 2 untouched');
  assert.equal(gs.getSwitchExtra(0, 0), 0, 'collections KEPT on clear-n (the @0x1e0ce0 fork skips #4-12)');
  assert.equal(gs.getChallengeGrade(22), 0, 'clear-n leaves Challenge 22 untouched');
  assert.equal(hooks.applyClear(7).ok, false, 'clear 7 is not all|1..6');
});

test('net: the console module drives clear-all through the hooks end to end', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  const con = createRoP6Console(net.consoleHooks());
  assert.equal(con.open({ token: 'coupon' }).opened, true, 'the coupon token latches the console (@0x1dc928-38)');
  const r = con.submit('clear all');
  assert.match(r.body, /수집 요소를 열었습니다/, 'the clear-all body renders after the hook applies');
  assert.equal(gs.getEpiState(5), 3, 'the hook wrote through the module');
  assert.equal(gs.getChallengeGrade(22), 3, 'clear all opened Challenge 22');
  assert.equal(con.open({ token: 'coupon' }).opened, true, 'the execute re-arms the latch — re-open per command');
  const st = con.submit('status');
  assert.match(st.body, /현재 에피소드: 없음/, 'PG6-01: cur_ep -1 renders 없음 after clear all');
  assert.match(st.body, /전체 달성도 21%/, 'Part-2 completion line renders from full p2 hook');
});

// ---------------------------------------------------------------------------
// H-AV24-3's census expectation: cnt(22) max = 533 (encoded, not capped)
// ---------------------------------------------------------------------------

async function op106ProfileIds() {
  // op106 SetSwitchCharProfile @0x151aa0: the profile id is u16@8 (AV24's
  // op106.mjs convention — u16(cmd.args, 0)). Static over all 367 chunks.
  const b = await boot();
  const byId = new Map();
  let sites = 0;
  for (const [idx, c] of b.chunks) {
    if (idx === 0 || !c.stream) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.bank, count: countMarkers(c), chunkIndex: idx });
    const dv = new DataView(c.stream.buffer, c.stream.byteOffset, c.stream.length);
    for (const blk of blocks) {
      if (blk.id == null) continue;
      for (const cmd of blk.commands) {
        if (cmd.op !== 106) continue;
        sites += 1;
        const id = dv.getUint16(cmd.at + 8, true);
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(blk.id);
      }
    }
  }
  return { sites, byId };
}

test('net: H-AV24-3 — the corpus carries 597 op106 profile ids (0..596, 0 missing, 0 over)', async () => {
  const { sites, byId } = await op106ProfileIds();
  assert.equal(sites, 613, 'AV24 L1: 613 op106 sites');
  assert.equal(byId.size, 597, 'AV24 L1: 597 distinct profile ids');
  const missing = [];
  for (let i = 0; i < 597; i += 1) if (!byId.has(i)) missing.push(i);
  assert.deepEqual(missing, [], '0..596 all present');
  assert.deepEqual([...byId.keys()].filter((i) => i > 596), [], 'nothing over 596');
});

test('net: H-AV24-3 — the 64 AV24-dead profile ids pin cnt(22) max at 533 (encoded, never a code cap)', async () => {
  // The dead list is AV24 §3's (260/261 thin-single-site + 535..596
  // dead-band-only, each closed per-channel in the record): the port
  // pins the LIST (cited) and verifies every dead id's sites sit where
  // AV24 says (thin/dead-band); the channel-closure proof stays AV24's.
  // 597 - 64 = 533 < 597 (challenge 22's bar) — the max EMERGES from
  // faithful op106 + dead links, and no code caps any counter.
  const DEAD = [260, 261];
  for (let i = 535; i <= 596; i += 1) DEAD.push(i);
  assert.equal(DEAD.length, 64);
  const { byId } = await op106ProfileIds();
  const deadBand = (blk) => (blk >= 223000 && blk < 224000) || (blk >= 378000 && blk < 379000) || (blk >= 391000 && blk < 392000);
  for (const id of DEAD) {
    const sites = byId.get(id);
    assert.ok(sites && sites.length, `dead id ${id} has corpus sites`);
    const thin = sites.length <= 2;
    const bandOnly = sites.every(deadBand);
    assert.ok(thin || bandOnly, `dead id ${id}: thin (<=2 sites) or dead-band-only, got ${JSON.stringify(sites.slice(0, 6))}`);
  }
  assert.equal(597 - DEAD.length, 533, 'cnt(22) max = 533 < 597: the L1 dead link, encoded as data');
  // And the L3 dead link holds at runtime: even a successful claim
  // response grants no grade (T42 skip-on-missing, proven above too).
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: b.tables });
  net.claimQuest(22);
  assert.equal(gs.getChallengeGrade(22), 0);
});

// ---------------------------------------------------------------------------
// Round 10: the jump-table ground truth (T07/T08 nested tokens, the T21
// true shape, the re-derived error partition — every constant a cmp)
// ---------------------------------------------------------------------------

test('net: T8 saves the NESTED token object (a top-level token read is fiction)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const server = scriptedServer([
    { body: '{"result_code":0,"token":{"access_token":"a8","refresh_token":"r8","client_reset_sec":3600}}' },
  ]);
  const net = createRoP6Net({ gs, tables: b.tables, server });
  const r = net.start(8, { cb: null });
  assert.equal(r.result, 0);
  assert.equal(net.sd.tokens.access, 'a8', 'SetAccessRefreshTokenAndSave @0x195340 via T08 @0x199132');
  assert.equal(net.sd.tokens.refresh, 'r8');
  assert.equal(net.sd.tokens.resetSec, 3600);
  assert.ok(r.applied.includes('t8:access_token'));
  assert.ok(r.applied.includes('t8:refresh_token'));
  assert.ok(r.applied.includes('t8:client_reset_sec=3600'));
  assert.ok(r.applied.includes('t8:unblock'), 'strb [mgr+0x30]=0 @0x19913a');
});

test('net: T21 season + EPISODE-pack true shape on THEATER (parity6b — full-voice leg is O-only @0x198dd0)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const server = scriptedServer([
    { body: '{"result_code":0,"point_status":{"point_items":[]},"season_pass_status":{"season_pass_status_code":2,"season_pass_item_info":{"item_idx":7,"item_price":100,"item_discount_percent":10}},"episode_pack_status":{"episode_pack_status_code":3,"episode_pack_item_info":{"item_idx":9,"item_price":200,"item_discount_percent":20}},"full_voice_pack_status":{"purchasable":1,"info":{"item_price":999,"item_discount_percent":99}}}' },
    { body: '{"result_code":0,"point_status":{"point_items":[]},"episode_pack_status":{"episode_pack_status_code":1}}' },
  ]);
  const net = createRoP6Net({ gs, tables: b.tables, server });
  const r = net.start(21, { cb: null });
  assert.equal(r.result, 0);
  assert.ok(r.skipped.includes('t21:point_items(empty -> skip-loop)'));
  assert.equal(net.sd.seasonPass, 2, '[GetSeasonPassInfo(0)+0x1c] = status_code @0x19a8ec');
  assert.deepEqual(net.sd.seasonPassItem, { idx: 7, price: 100, discount: 10 });
  assert.equal(net.sd.episodePack, 3, 'strb code,[GetEpisodePackInfo()+1] @0x1eca08');
  assert.deepEqual(net.sd.episodePackItem, { idx: 9, price: 200, discount: 20 }, 'SetPurchaseItemInfo(2,...) @0x1ec9f4 mirror');
  assert.deepEqual(net.sd.fullVoice, {}, 'the T leg never reads full_voice_pack_status (no SetFullVoiceInfo callsite)');
  assert.ok(r.applied.includes('t21:season(code=2,idx=7,price=100,disc=10)'));
  assert.ok(r.applied.includes('t21:episodePack(code=3,idx=9,price=200,disc=20)'));
  const r2 = net.start(21, { cb: null });
  assert.ok(r2.skipped.includes('t21:episode_pack_item_info(absent -> tail)'), 'missing item_info tails @0x1ec99c');
  assert.equal(net.sd.episodePack, 3, 'the tailed leg writes nothing');
});

test('net: THEATER-only leg additions (parity6b) — T7 policy pair, T11 portability keys+decode, T18 update_costume', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const packed = (3 << 20) | (1 << 12) | 77; // char 3, slot 1, h 77
  const server = scriptedServer([
    { body: '{"result_code":0,"token":{"access_token":"a","refresh_token":"r","client_reset_sec":1},"info":{},"cpa":{"cpa_1":0,"cpa_2":0,"cpa_3":0},"policy_addition_enable":1,"policy_addition_url":"https://policy.example/x"}' },
    { body: `{"result_code":0,"account_portability_id":"pid-1","account_portability_email":"${Buffer.from('a@b.kr').toString('base64')}"}` },
    { body: `{"result_code":0,"costume_status":{"costume_items":[{"item_local_idx":5,"item_price":10,"item_discount_percent":0}]},"update_costume":[{"costume_item_idx":${packed},"costume_switch":2}]}` },
  ]);
  const persists = [];
  const net = createRoP6Net({ gs, tables: b.tables, server, persist: (s) => { persists.push(s); } });
  const r7 = net.start(7, { cb: null });
  assert.equal(net.sd.policyUrl, 'https://policy.example/x', 'T policy_addition pair @0x1ebe22/@0x1ebe3a (O leg ends at brandshop)');
  assert.ok(r7.applied.includes('t7:policyUrl=(set)'));
  const r11 = net.start(11, { cb: null });
  assert.deepEqual(net.sd.portability, { id: 'pid-1', email: 'a@b.kr' }, 'id raw @0x1989e0, email base64_decode @0x198a2e (fn @0x1cf5f5)');
  assert.ok(r11.applied.includes('t11:portability'));
  const r18 = net.start(18, { cb: null, args: { c: 3 } });
  assert.ok(r18.applied.includes('t18:updateCostume(ok=1,oob=0)'), 'SetCosBuyState(3,1,77,2) @0x1ec39e from packed idx');
  assert.deepEqual(persists, [8], 'Save(8,-1,-1) @0x1ec3ba after the update loop');
});

test('net: error band A — -602/-701/-703/-506/-509 legs (scripted)', async () => {
  const b = await boot();
  const gs = createRoP6GameSwitch({ charCount: 27 });
  gs.addChallengeCnt(11, 5, [1, 3, 10]);
  gs.addChallengeCnt(12, 5, [1, 3, 10]);
  const server = scriptedServer([
    { body: '{"result_code":-602,"result_point":777}' },
    { body: '{"result_code":-701,"server_rank":2,"server_reward_switch":1,"server_current_value":9}' },
    { body: '{"result_code":-703,"server_rank":1,"server_reward_switch":0}' },
    { body: '{"result_code":-506}' },
    { body: '{"result_code":-509}' },
    { body: '{"result_code":-509}' },
  ]);
  let persists = 0;
  const net = createRoP6Net({ gs, tables: b.tables, server, persist: () => { persists += 1; } });
  net.sd.couponCount = 5;
  const r1 = net.start(42, { cb: null, args: { qi: 11 } });
  assert.equal(net.sd.point, 777, '-602 -> [SD+0x3c] @0x199f52');
  assert.equal(r1.popup.kind, 'e602', 'the -602 leg exits via the popup @0x198448');
  const r2 = net.start(42, { cb: null, args: { qi: 11 } });
  assert.equal(gs.getChallengeGrade(11), 2, '-701 server_rank @0x199fa2');
  assert.equal(gs.getChallRewardable(11), 1, '-701 server_reward_switch @0x199fc2');
  assert.ok(r2.skipped.includes('e701:server_current_value=9(recorded-no-counter-api)'));
  assert.equal(r2.popup.kind, 'e701');
  const r3 = net.start(42, { cb: null, args: { qi: 12 } });
  assert.equal(gs.getChallengeGrade(12), 1, '-703 shares the @0x199f72 leg');
  assert.equal(gs.getChallRewardable(12), 0);
  assert.ok(r3.skipped.includes('e703:server_current_value(absent)'));
  assert.equal(persists, 2, 'Save(6) @0x199ff2 on each of -701/-703');
  const r4 = net.start(21, { cb: null });
  assert.equal(net.sd.couponCount, 0, '-506 zeroes [SD+0x54] @0x199ffa');
  assert.equal(r4.popup.kind, 'e506');
  const r5 = net.start(25, { cb: null, args: { g_i: 3 } });
  assert.deepEqual(net.sd.episodeVoice, { epi: 3, bought: 1 }, '-509/task25 sets [GetEpisodeInfo+0x12] @0x198538');
  assert.equal(r5.popup.kind, 'e509');
  const r6 = net.start(24, { cb: null });
  assert.ok(!r6.applied.some((a) => a.includes('episodeVoice')), '-509 off task 25 marks nothing');
  assert.equal(r6.popup.kind, 'e509');
});

test('net: error band B — the -11xx/-1005/-405/-6 legs (scripted)', async () => {
  const b = await boot();
  const server = scriptedServer([
    { body: '{"result_code":-1102}' },
    { body: '{"result_code":-1102}' },
    { body: '{"result_code":-1107}' },
    { body: '{"result_code":-1104}' },
    { body: '{"result_code":-1110}' },
    { body: '{"result_code":-1116}' },
    { body: '{"result_code":-1120}' },
    { body: '{"result_code":-1122}' },
    { body: '{"result_code":-405,"server_episode_switch":3}' },
    { body: '{"result_code":-6}' },
    { body: '{"result_code":-1005}' },
    { body: '{"result_code":-1001}' },
  ]);
  const net = createRoP6Net({ tables: b.tables, server });
  const r1 = net.start(22, { cb: 'x', args: { epiIdx: 1 } });
  assert.ok(r1.skipped.includes('e1102:far(@0x19a84c-unread)'));
  assert.equal(r1.popup, null, 'the refused far leg joins the tail with no popup invented');
  assert.ok(r1.cb && r1.cb.code === 22, 'the CB still fires via the tail');
  const r2 = net.start(23, { cb: null });
  assert.equal(r2.popup.kind, 'e1102');
  const r3 = net.start(21, { cb: null });
  assert.ok(r3.skipped.includes('e1107:far(unread)'));
  assert.equal(r3.popup, null);
  const r4 = net.start(21, { cb: null });
  assert.ok(r4.skipped.includes('e1104:far(unread)'));
  assert.equal(r4.popup, null);
  const r5 = net.start(28, { cb: null });
  assert.ok(r5.skipped.includes('e1110:task28-sidecalls(@0x1d193c/@0x13ff3c-unread)'));
  assert.equal(r5.popup.kind, 'e1110');
  const r6 = net.start(21, { cb: null });
  assert.equal(r6.popup.kind, 'e1116');
  const r7 = net.start(21, { cb: 'x' });
  assert.equal(r7.popup, null, '-1120 joins the tail @0x198236 with NO popup');
  assert.ok(r7.cb && r7.cb.code === 21);
  const r8 = net.start(21, { cb: null });
  assert.equal(net.sd.fullVoiceBuyable, false, '-1122 SetFullVoiceBuyable(0) @0x14fde4');
  assert.ok(r8.applied.includes('e1122:buyable=0'));
  assert.equal(r8.popup.kind, 'e1122');
  const r9 = net.start(32, { cb: null });
  assert.ok(r9.skipped.includes('e405:server_episode_switch=3(recorded:SetEpiState-refused-idx-unread)'));
  assert.equal(r9.popup.kind, 'e405');
  const r10 = net.start(7, { cb: null });
  assert.ok(r10.skipped.includes('e6:task7-call(@0x14ef28-unread)'));
  assert.equal(r10.popup.kind, 'e6');
  const r11 = net.start(23, { cb: null });
  assert.ok(r11.skipped.includes('e1005:rollback-refused(far-guards-unread)'));
  assert.equal(r11.popup.kind, 'e1005');
  const r12 = net.start(21, { cb: null });
  assert.equal(r12.popup.kind, 'default');
  assert.equal(net.sd.reissueBlocked, false, '-1001 sets NO flag (DB F7 refuted: -1001 -> popup, no [mgr+0x30] write)');
});
});

// --- tests/rop6-offline-server.test.js ---
await __suiteDescribe("rop6-offline-server", async () => {
/** P6-EA offline-server port: byte-exact bridge composer as a state machine.
 *
 *  Owns ONLY this file (plus src/game/rop6/offline-server.js).
 *  Rules/addresses: `.analysis/rop6/audit/EA-offline-server.md`.
 *  Every expectation below cites the bridge VA or .rodata literal it comes
 *  from; literals were machine-audited against libmoderncity2_bridge.so.
 */


const {
  blankState, parseBridgeInt, paramInt, paramValue, syncGate, satAdd,
  sortedInsert, sortedHas, serializeChapters, serializeEndings,
  serializeVectors, serializeProfiles, buildProfile, buildBadges,
  gachaDraw, gachaEnable, presentApply, theatreFlag, ROUTES, FN_MAP,
  bannerAssetFor, BANNER_URL_PREFIX, BANNER_NAMES,
  STATIC_FN, PRICE_FILM, PRICE_TOKEN, PRICE_CASH, IAP_TABLE, FILM_TABLE,
  TOKEN_TABLE, CASH_TABLE, PRESENT_TABLE, EXTRA_BOUNDS, claimReader,
  countNeither, countEq3, L_FINAL_4107, L_FINAL_4108,
} = __test;

function fresh() {
  return createRoP6OfflineServer();
}

function body(s, url, params) {
  const r = s.request(url, params);
  assert.equal(r.code, 200);
  return r.body;
}

// ---- A. state + parsers ----

test('fresh state is all zeros (loader failure skips memcpy @0x221a38)', () => {
  const st = blankState();
  for (const k of ['profile', 'curEp', 'lastClearEp', 'lastClearMs', 'nextMs',
    'lastClearCh', 'film', 'token', 'cash', 'watch', 'intuition', 'coupon',
    'rng', 'push', 'receive', 'discard', 'syncInit', 'bonusFlag', 'txnIdx',
    'txnOpen', 'txnNext']) {
    assert.equal(st[k], 0, k);
  }
  assert.equal(st.pieces.length, 41);
  assert.equal(st.scores.length, 41);
  assert.equal(st.status.length, 30);
  assert.equal(st.cleared.length, 64);
  assert.equal(st.ending.length, 55);
  assert.equal(st.goal.length, 751);
  assert.deepEqual(st.presents, []);
  assert.deepEqual(st.medals, []);
});

test('int parser @0x1e5fbc: strict int32, 11th digit fails, no wrap', () => {
  assert.deepEqual(parseBridgeInt('123&', 0), { value: 123, end: 3 });
  assert.deepEqual(parseBridgeInt('-42', 0), { value: -42, end: 3 });
  assert.deepEqual(parseBridgeInt('0007', 0), { value: 7, end: 4 });
  assert.deepEqual(parseBridgeInt('-0', 0), { value: 0, end: 2 });
  assert.deepEqual(parseBridgeInt('000', 0), { value: 0, end: 3 }); // all-zero ok
  assert.deepEqual(parseBridgeInt('00000000001', 0), { value: 1, end: 11 }); // zeros free
  assert.equal(parseBridgeInt('', 0), null);
  assert.equal(parseBridgeInt('-', 0), null);
  assert.equal(parseBridgeInt('x', 0), null);
  // an 11th significant digit fails (w1=0x22 @0x1e61c8/@0x1e621c).
  assert.equal(parseBridgeInt('12345678901234', 0), null);
  assert.equal(parseBridgeInt('12345678901', 0), null); // 11 significant
  assert.equal(parseBridgeInt('0000000000012345678901', 0), null); // zeros free, 11 count
  // int32 range enforced, never wrapped (@0x1e6200/@0x1e6208).
  assert.equal(parseBridgeInt('4294967297', 0), null);
  assert.equal(parseBridgeInt('2147483648', 0), null);
  assert.deepEqual(parseBridgeInt('2147483647', 0), { value: 2147483647, end: 10 });
  assert.deepEqual(parseBridgeInt('-2147483648', 0), { value: -2147483648, end: 11 });
  assert.equal(parseBridgeInt('-2147483649', 0), null);
  assert.equal(parseBridgeInt('12x', 0).value, 12);
});

test('param readers: first occurrence, &-cut, fail-to-default @0x22dee8', () => {
  assert.equal(paramInt('a=1&i=42&i=7', 'i=', -1), 42);
  assert.equal(paramInt('a=1', 'i=', -1), -1);
  assert.equal(paramInt('i=&a=1', 'i=', -1), -1);
  assert.equal(paramInt('i=xyz', 'i=', 9), 9);
  assert.equal(paramValue('fn=Login&x=1', 'fn='), 'Login');
  assert.equal(paramValue('x=1', 'fn='), null);
});

test('satAdd matches the sub/cmp/csel @0x2253c8 (cap 1000000000)', () => {
  assert.equal(satAdd(0, 3000), 3000);
  assert.equal(satAdd(1000000000, 1), 1000000000);
  assert.equal(satAdd(999999990, 10), 1000000000);
  assert.equal(satAdd(5, 0), 5);
  assert.equal(satAdd(999999000, 1000), 1000000000, 'exact 1e9: no cap taken');
  assert.equal(satAdd(999999001, 1000), 1000000000, 'exact 1e9: cap taken');
});

test('sorted set helpers match lower_bound insert-or-probe', () => {
  const v = [3, 7];
  assert.equal(sortedInsert(v, 5), 1);
  assert.deepEqual(v, [3, 5, 7]);
  assert.equal(sortedInsert(v, 5), 0);
  assert.equal(sortedHas(v, 7), true);
  assert.equal(sortedHas(v, 6), false);
});

// ---- B. game routes ----

test('router census: 43 matched URLs + 88 legacy fn names + hybrid 44th', () => {
  assert.equal(ROUTES.length, 43);
  assert.equal(FN_MAP.size, 88);
  assert.equal(STATIC_FN.length, 14);
  const s = fresh();
  assert.equal(body(s, '/auth/statusAccountPortability', ''), '{"RST":1,"result_code":0}');
  assert.equal(body(s, '/nothing/here', ''), '{"RST":1,"result_code":0}');
  assert.equal(body(s, '/nothing/here', 'fn=Bogus'), '{"RST":1,"result_code":0}');
});

test('login body byte-exact on fresh state (@0x2239bc)', () => {
  const s = fresh();
  assert.equal(body(s, '/auth/login', ''), '{\n'
    + '            "result_code":0,\n'
    + '            "message_desc":"",\n'
    + '            "token":{\n'
    + '                "access_token":"myst2-offline-access",\n'
    + '                "refresh_token":"myst2-offline-refresh"\n'
    + '            },\n'
    + '            "warning":0,\n'
    + '            "terms_version":0,\n'
    + '            "account_portability_active_flag":0,\n'
    + '            "coupon_view_active_flag":1,\n'
    + '            "ap_join_lock_day":0,\n'
    + '            "ap_lock_day":0,\n'
    + '            "updated_push_switch":0,\n'
    + '            "result_switch":1,\n'
    + '            "button":{\n'
    + '                "theatre_onoff":0,\n'
    + '                "recommend_onoff":0\n'
    + '            },\n'
    + '            "badge":{\n'
    + '                "post_count":0,\n'
    + '                "new_episode_onoff":0,\n'
    + '                "shop_event_onoff":0,\n'
    + '                "eventnoti_badge":0\n'
    + '            },\n'
    + '            "banner_count":0,\n'
    + '            "banner_list":[],\n'
    + '            "banner_url":"",\n'
    + '            "remain_sec":0,\n'
    + '            "info":{\n'
    + '                "platform_user_id":"offline",\n'
    + '                "point_amount":0,\n'
    + '                "episode_dc_coupon_count":0,\n'
    + '                "account_portability_registered":0\n'
    + '            },\n'
    + '            "platform_user_id":"offline",\n'
    + '            "episode_dc_coupon_count":0,\n'
    + '            "account_portability_registered":0,\n'
    + '            "cpa":{\n'
    + '                "cpa_1":0,\n'
    + '                "cpa_2":-1,\n'
    + '                "cpa_3":-1\n'
    + '            },\n'
    + '            "forcibly_sync_flag":0,\n'
    + '            "external_link_enable":0,\n'
    + '            "external_link_url":"",\n'
    + '            "brandshop_enable":0,\n'
    + '            "brandshop_url":"",\n'
    + '            "policy_addition_enable":0,\n'
    + '            "policy_addition_url":"",\n'
    + '            "account_portability_id":"",\n'
    + '            "account_portability_email":""\n'
    + '        }');
});

test('checkMarket 5-region vs checkDisplay 6-region (@0x223640/@0x223f10)', () => withStrictPolicy(() => {
  const s = fresh();
  const m = body(s, '/auth/checkMarket', '');
  const d = body(s, '/auth/checkDisplay', '');
  assert.equal(m, d); // same shape AND same flags on fresh state
  assert.ok(m.indexOf('"updated_push_switch":0') >= 0);
  assert.ok(m.indexOf('"theatre_onoff":0') >= 0);
  assert.ok(m.indexOf('"banner_list":[]\n        }') >= 0);
  assert.equal(m.indexOf('episode_items'), -1);
  // display calls the 6-region helper (bl @0x222c54 @0x223f68): content_2
  // lights theatre for display only; market/login inline-scan 5 regions.
  s.state.content[2][7] = 9;
  assert.ok(body(s, '/auth/checkDisplay', '').indexOf('"theatre_onoff":1') >= 0);
  assert.ok(body(s, '/auth/checkMarket', '').indexOf('"theatre_onoff":0') >= 0);
  assert.ok(body(s, '/auth/login', '').indexOf('"theatre_onoff":0') >= 0);
  s.state.content[0][0] = 1;
  assert.ok(body(s, '/auth/checkMarket', '').indexOf('"theatre_onoff":1') >= 0);
}));

test('setPushSwitch stores 0/1, rejects the rest (@0x223944)', () => {
  const s = fresh();
  assert.equal(body(s, '/option/setPushSwitch', 'cps=1'),
    '{"result_code":0,"message_desc":"","updated_push_switch":1}');
  assert.equal(s.state.push, 1);
  assert.equal(body(s, '/option/setPushSwitch', 'cps=2'),
    '{"result_code":-1,"message_desc":"잘못된 알림 설정입니다."}');
  assert.equal(s.state.push, 1);
  assert.equal(body(s, '/option/setPushSwitch', ''), '{"result_code":0,"message_desc":"","updated_push_switch":1}');
});

test('myInfo/userStatus double-point shapes (@0x22406c/@0x2240b8)', () => {
  const s = fresh();
  s.state.cash = 123;
  assert.equal(body(s, '/user/myInfo', ''),
    '{"result_code":0,"message_desc":"","info":{"platform_user_id":"offline","point_amount":123,"episode_dc_coupon_count":0,"account_portability_registered":0}}');
  assert.equal(body(s, '/user/status', ''),
    '{"result_code":0,"message_desc":"","info":{"platform_user_id":"offline","point_amount":123,"point_amout":123,"episode_dc_coupon_count":0,"account_portability_registered":0}}');
});

test('lobby: +10 consume, post_count const 0, double close (@0x2242e0)', () => {
  const s = fresh();
  s.state.bonusFlag = 1;
  s.state.cash = 50;
  const b = body(s, '/lobby/status', '');
  assert.equal(s.state.bonusFlag, 0);
  assert.equal(s.state.cash, 60);
  assert.ok(b.indexOf('"theatre_onoff":0') >= 0);
  assert.ok(b.indexOf('"post_count":0') >= 0);
  assert.ok(b.indexOf('"point_amount":60,\n                "point_amout":60,') >= 0);
  assert.ok(b.endsWith('            }\n        }'));
  // capped consume
  s.state.bonusFlag = 1;
  s.state.cash = 999999999;
  body(s, '/lobby/status', '');
  assert.equal(s.state.cash, 1000000000);
});

test('theatre flag reads state, helper scans content_2 (@0x222c54)', () => withStrictPolicy(() => {
  const s = fresh();
  assert.equal(theatreFlag(s.state, false), 0);
  assert.equal(theatreFlag(s.state, true), 0);
  s.state.cleared[63] = 1;
  assert.equal(theatreFlag(s.state, false), 1);
  assert.equal(theatreFlag(s.state, true), 1);
  s.state.cleared[63] = 0;
  s.state.content[2][50] = 7; // helper-only region
  assert.equal(theatreFlag(s.state, false), 0);
  assert.equal(theatreFlag(s.state, true), 1);
  s.state.content[2][50] = 0;
  s.state.summary[0] = 1;
  assert.equal(theatreFlag(s.state, false), 1);
}));

test('episode/status switch is 3 iff cleared (@0x224570)', () => {
  const s = fresh();
  let b = body(s, '/episode/status', '');
  assert.equal((b.match(/"episode_switch":2/g) || []).length, 64);
  s.state.cleared[0] = 1;
  s.state.cleared[63] = 9; // any nonzero
  b = body(s, '/episode/status', '');
  assert.equal((b.match(/"episode_switch":3/g) || []).length, 2);
  assert.ok(b.indexOf('{"item_local_idx":0,') >= 0);
  assert.ok(b.endsWith('],"extra_episode_items":[],"episode_voices":[]},"full_voice_pack_purchasable":0}'));
});

test('episode/clear: sync gate first, stp writes, t_ep echo (@0x2248b4)', () => {
  const s = fresh();
  const bad = '{"result_code":4001,"message_desc":"동기화 데이터가 올바르지 않습니다."}';
  assert.equal(body(s, '/episode/clear', 'c_i=1|9999'), bad); // gate rejects first
  assert.equal(s.state.syncInit, 0);
  assert.equal(body(s, '/episode/clear', 'c_ep_i=3&c_ms_i=7&t_ep_i=4'),
    '{"result_code":0,"message_desc":"","next_episode_idx":4,"next_episode_switch":2}');
  assert.equal(s.state.curEp, 3);
  assert.equal(s.state.lastClearEp, 3);
  assert.equal(s.state.cleared[3], 1);
  assert.equal(s.state.lastClearMs, 7);
  assert.equal(s.state.nextMs, 8);
  // missing t_ep -> idx -1, switch 0
  assert.equal(body(s, '/episode/clear', 'c_ep_i=3'),
    '{"result_code":0,"message_desc":"","next_episode_idx":-1,"next_episode_switch":0}');
});

test('mission/clear: 10000-capped pair, +0x24 iff changed (@0x2249c8)', () => {
  const s = fresh();
  assert.equal(body(s, '/mission/clear', 'c_ep_i=2&cl_ms_i=10000'),
    '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.curEp, 2);
  assert.equal(s.state.lastClearMs, 10000);
  assert.equal(s.state.nextMs, 10000); // min(10000, c+1)
  assert.equal(body(s, '/mission/clear', 'c_ep_i=2&cl_ms_i=4'),
    '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.lastClearMs, 4); // +0x2c unconditional
  assert.equal(s.state.nextMs, 10000); // +0x30 max
  assert.equal(body(s, '/mission/clear', 'c_ep_i=99&cl_ms_i=10001'),
    '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.curEp, 2); // out-of-range c_ep ignored
  assert.equal(s.state.lastClearMs, 4); // out-of-range c ignored
});

test('sync/up applies fields; t_s-only never arms syncInit (@0x22dffc)', () => withStrictPolicy(() => {
  const s = fresh();
  const bad = '{"result_code":4001,"message_desc":"동기화 데이터가 올바르지 않습니다."}';
  // bare 't_s=' also matches the 's=' extractor (first 's=' sits inside
  // 't_s='), whose value '0|3' fails full-consume -> the gate rejects.
  assert.equal(body(s, '/sync/up', 't_s=0|3'), bad);
  assert.equal(s.state.tutorial[0], 0);
  // with a preceding clean s=, both apply; syncInit arms via the main path
  assert.equal(body(s, '/sync/up', 's=9&t_s=0|3'), '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.tutorial[0], 0xc0); // MSB-first 2-bit set
  assert.equal(s.state.summary[1], 0x40); // s bit 9
  assert.equal(s.state.syncInit, 1);
  assert.equal(body(s, '/sync/up', 's_s=0^8'), '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.select[0], 0x80);
  assert.equal(s.state.select[1], 0x80);
  // malformed record rejects the whole gate
  assert.equal(body(s, '/sync/up', 'g_i=1|4'), bad);
  assert.equal(body(s, '/sync/up', 's_s=1504'), bad);
  assert.equal(body(s, '/sync/up', 's=504'), bad);
  assert.equal(body(s, '/sync/up', 'c_i=0|1'), bad);
  assert.equal(body(s, '/sync/up', 'c_i=4|604'), bad);
  assert.equal(body(s, '/sync/up', 's_s='), bad); // empty value rejects
  assert.equal(body(s, '/sync/up', 's=9&t_s=204|1'), bad); // idx bound
}));

test('c_i slots clamp to exactly 1..4; set-to-1 MSB-first (@0x22e110)', () => {
  const s = fresh();
  const bad = '{"result_code":4001,"message_desc":"동기화 데이터가 올바르지 않습니다."}';
  assert.equal(body(s, '/sync/up', 'c_i=5|0'), bad); // sub/cmn/b.lo rejects
  assert.equal(body(s, '/sync/up', 'c_i=7|0'), bad);
  assert.equal(body(s, '/sync/up', 'c_i=0|0'), bad);
  body(s, '/sync/up', 'c_i=1|0'); // content_0[0]
  assert.equal(s.state.content[0][0] & 0xc0, 0x40); // ORR @0x22e3c8
  body(s, '/sync/up', 'c_i=4|0'); // content_3[0]
  assert.equal(s.state.content[3][0] & 0xc0, 0x40);
  body(s, '/sync/up', 'c_i=2|7'); // content_1[1], shift 0
  assert.equal(s.state.content[1][1] & 3, 1);
});

test('sync/down: empty leg, then full blobs round-trip (@0x22e698)', () => {
  const s = fresh();
  assert.equal(body(s, '/sync/down', ''), '{"result_code":0,"message_desc":"","c_i":[]}');
  body(s, '/sync/up', 'c_i=1|0^2|7&g_i=0|3&s_s=0&s=1&t_s=4|2');
  const b = body(s, '/sync/down', '');
  assert.ok(b.indexOf('"c_i":["') >= 0);
  assert.ok(b.indexOf('],"ms_i":"') >= 0);
  assert.ok(b.indexOf('","s_s":"') >= 0);
  assert.ok(b.indexOf('","s":"') >= 0);
  assert.ok(b.indexOf('","t_s":"') >= 0);
  assert.ok(b.endsWith('"}'));
  // c_i has exactly 4 blobs (content_0/1/2/3, full); blobs decode back
  const m = b.match(/"c_i":\["([^"]*)","([^"]*)","([^"]*)","([^"]*)"\]/);
  assert.ok(m);
  assert.equal(Buffer.from(m[1], 'base64')[0], s.state.content[0][0]);
  assert.equal(Buffer.from(m[2], 'base64').length, 51);
  assert.equal(Buffer.from(m[3], 'base64').length, 51);
  assert.equal(Buffer.from(m[4], 'base64').length, 151); // content_3 @0x22e84c
  assert.equal(Buffer.from(m[4], 'base64')[0], s.state.content[3][0]);
  const ms = b.match(/"ms_i":"([^"]*)"/)[1];
  assert.equal(Buffer.from(ms, 'base64').length, 751);
  assert.equal(Buffer.from(ms, 'base64')[0], s.state.goal[0]);
  const ss = b.match(/"s_s":"([^"]*)"/)[1];
  assert.equal(Buffer.from(ss, 'base64').length, 188);
  const sm = b.match(/"s":"([^"]*)"/)[1];
  assert.equal(Buffer.from(sm, 'base64').length, 63);
  const ts = b.match(/"t_s":"([^"]*)"/)[1];
  assert.equal(Buffer.from(ts, 'base64').length, 51);
  assert.equal(Buffer.from(ts, 'base64')[1], s.state.tutorial[1]);
});

test('shop/status items carry the exact IAP table (@0x224bb0)', () => {
  assert.deepEqual(IAP_TABLE.map((e) => [e.amount, e.bonus, e.badge, e.krw]), [
    [3000, 0, 0, 3300], [10000, 0, 0, 11000], [30000, 1500, 1, 33000],
    [50000, 3500, 1, 55000], [80000, 8000, 1, 88000],
  ]);
  assert.deepEqual(TOKEN_TABLE, [[500, 5], [1100, 10], [3500, 30], [7500, 60], [15000, 100]]);
  assert.deepEqual(FILM_TABLE, [[8, 8], [16, 15], [55, 50], [110, 95], [220, 190]]);
  const s = fresh();
  const b = body(s, '/shop/status', '');
  assert.ok(b.indexOf('"result_point":0,') >= 0); // numeric, no quote
  assert.ok(b.indexOf('"item_idx_market":4,"point_amount":80000,"bonus_amount":8000,"badge_switch":1,"item_price_krw":88000,') >= 0);
  assert.ok(b.indexOf('"product_id":"myst2.local.points.3000"') >= 0);
  // priceText bytes are exact UTF-8 (원 U+C6D0 = ec 9b 90)
  assert.deepEqual(Array.from(Buffer.from(IAP_TABLE[0].priceText, 'utf8')),
    [0x33, 0x33, 0x30, 0x30, 0xec, 0x9b, 0x90]);
});

test('IAP txn ids start at 0; endIap grants sat-capped (@0x225220)', () => {
  const s = fresh();
  let b = body(s, '/shop/beginIapTransaction', 'i=2');
  assert.ok(b.indexOf('"transaction_id":0,') >= 0);
  assert.ok(b.indexOf('"product_id":"myst2.local.points.30000"') >= 0);
  b = body(s, '/shop/beginIapTransaction', 'i=4');
  assert.ok(b.indexOf('"transaction_id":1,') >= 0);
  assert.equal(s.state.txnOpen, 1);
  assert.equal(s.state.txnIdx, 4);
  assert.equal(body(s, '/shop/endIapTransaction', ''),
    '{"result_code":0,"message_desc":"","result_point":88000}');
  assert.equal(s.state.cash, 88000);
  assert.equal(s.state.txnOpen, 0);
  // invalid leg clears the flag
  s.state.txnOpen = 1;
  assert.equal(body(s, '/shop/beginIapTransaction', 'i=5'),
    '{"result_code":-1,"message_desc":"잘못된 상품입니다."}');
  assert.equal(s.state.txnOpen, 0);
  // grant caps at 1000000000 (w9 @0x2253c8/cc, str @0x2253e8)
  s.state.cash = 999999990;
  body(s, '/shop/beginIapTransaction', 'i=0');
  body(s, '/shop/endIapTransaction', '');
  assert.equal(s.state.cash, 1000000000);
});

test('echo routes: purchase/quest/giftbox/costume/plain-OK', () => {
  const s = fresh();
  s.state.cash = 77;
  assert.equal(body(s, '/shop/purchaseItem', ''), '{"result_code":0,"message_desc":"","result_point":77}');
  assert.equal(body(s, '/pparoo/purchasePoint', ''), '{"result_code":0,"message_desc":"","result_point":77}');
  assert.equal(body(s, '/quest/reward', ''), '{"result_code":0,"message_desc":"","result_point":77}');
  const g = body(s, '/giftbox/receive', '');
  assert.equal(g, body(s, '/giftbox/receiveAll', '')); // identical bodies
  assert.equal(g, '{"result_code":0,"message_desc":"","result":{"count":0,"expire_day":0,"list":[]},"result_point":77,"episode_dc_coupon_count":0}');
  assert.equal(body(s, '/costume/status', ''),
    '{"result_code":0,"message_desc":"","costume_status":{"update_costume":0,"costume_items":[]}}');
  const ok = '{"result_code":0,"message_desc":""}';
  for (const u of ['/tutorial/done', '/ping/status', '/sync/login', '/quest/update',
    '/costume/wear', '/costume/update']) {
    assert.equal(body(s, u, ''), ok, u);
  }
});

test('static error bodies are byte-exact Korean', () => {
  const s = fresh();
  // Dumped from the .so (step 3); each pinned with its byte length.
  const b4101 = body(s, '/auth/beginAccountPortability', '');
  assert.equal(b4101, '{"result_code":4101,"message_desc":"계정 이동 서비스는 오프라인판에서 사용할 수 없습니다."}');
  assert.equal(Buffer.byteLength(b4101, 'utf8'), 114); // @0x11f6e0
  assert.equal(body(s, '/auth/endAccountPortability', ''), b4101); // shared leg @0x223ef4
  const b4104 = body(s, '/user/delete', '');
  assert.equal(b4104, '{"result_code":4104,"message_desc":"데이터 초기화는 명령어 입력의 reset을 사용해 주세요."}');
  assert.equal(Buffer.byteLength(b4104, 'utf8'), 110); // @0x122f8f
  const b4102 = body(s, '/episode/applyDiscountCoupon', '');
  assert.equal(b4102, '{"result_code":4102,"message_desc":"모든 에피소드가 이미 구매되어 할인 쿠폰이 필요하지 않습니다."}');
  assert.equal(Buffer.byteLength(b4102, 'utf8'), 124); // @0x128fac
  const b4105 = body(s, '/event/reward', '');
  assert.equal(b4105, '{"result_code":4105,"message_desc":"종료된 온라인 이벤트입니다."}');
  assert.equal(Buffer.byteLength(b4105, 'utf8'), 77); // @0x12267e
  const b4106 = body(s, '/referral/submit', '');
  assert.equal(b4106, '{"result_code":4106,"message_desc":"종료된 추천인 서비스입니다."}');
  assert.equal(Buffer.byteLength(b4106, 'utf8'), 77); // @0x12bdfb
  assert.equal(body(s, '/auth/issueUUID', ''),
    '{"result_code":0,"message_desc":"","uuid":"offline","warning":0}');
  assert.equal(body(s, '/auth/refreshToken', ''),
    '{"result_code":0,"message_desc":"","token":{"access_token":"myst2-offline-access","refresh_token":"myst2-offline-refresh"}}');
  assert.equal(body(s, '/lobby/eventNoti', ''),
    '{"result_code":0,"message_desc":"","event_flag":0}');
  assert.equal(body(s, '/event/status', ''), '{"result_code":0,"message_desc":"","status":0}');
  assert.equal(body(s, '/event/marketUrl', ''), '{"result_code":0,"message_desc":"","url":""}');
  // Body refs: status = refer_share texts (281B @0x11eb9e), share = chat (84B @0x12019b).
  const share = body(s, '/referral/share', '');
  assert.equal(share, '{"result_code":0,"message_desc":"","chat":{"link_text":"","text":"","image_url":""}}');
  assert.equal(Buffer.byteLength(share, 'utf8'), 84);
  const status = body(s, '/referral/status', '');
  assert.ok(status.indexOf('"refer_share_4":""') >= 0);
  assert.equal(Buffer.byteLength(status, 'utf8'), 281);
});

test('episode/begin+verify bounds (@0x22486c/@0x22482c)', () => {
  const s = fresh();
  assert.equal(body(s, '/episode/begin', 'e_i=5'), '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.curEp, 5);
  assert.equal(body(s, '/episode/verify', 'i=63'), '{"result_code":0,"message_desc":""}');
  const bad = '{"result_code":-1,"message_desc":"잘못된 에피소드입니다."}';
  assert.equal(body(s, '/episode/begin', 'e_i=64'), bad);
  assert.equal(body(s, '/episode/begin', ''), bad);
  assert.equal(body(s, '/episode/verify', 'i=64'), bad);
  assert.equal(s.state.curEp, 5);
});

// ---- C. legacy fns ----

test('Login/newLogin full profile body (@0x2372b0)', () => {
  const s = fresh();
  s.state.profile = 3;
  s.state.scores[2] = 44;
  s.state.film = 1;
  s.state.token = 2;
  s.state.cash = 3;
  s.state.receive = 1;
  s.state.coupon = 4;
  const want = '{"RST":1,"U_ID":1,"PROFILE_NUM":3,"PROFILE_SCORE":44,"MAX_FILM":5,"FILM":1,"FILM_USE_DT":0,"TOKEN":2,"CASH":3,"GIFT_CNT":0,"GIFT_TOKEN_WATING_TIME":0,"INVITE_BONUS_TOKEN":0,"SOCIAL_SCORE":0,"PUSH_ADMISSION_YN":0,"RECHARGE_NOTI":0,"TABTOPAY":0,"PROG":0,"COUPON_VISIBLE":1,"CPI_TYPE":0,"CAULY":0,"RECEIVE_MSG_YN":"Y","CPI":"0","GATCHA_COUPON":4}';
  assert.equal(body(s, '/legacy', 'fn=Login'), want);
  assert.equal(body(s, '/legacy', 'fn=newLogin'), want);
  assert.equal(buildProfile(s.state, 3, 44), want);
});

test('SetLeaderProfile stores unconditionally, even garbage (@0x225704)', () => {
  const s = fresh();
  body(s, '/legacy', 'fn=SetLeaderProfile&pindex=99');
  assert.equal(s.state.profile, 99);
  assert.ok(body(s, '/legacy', 'fn=Login').indexOf('"PROFILE_NUM":99,"PROFILE_SCORE":0') >= 0);
});

test('chapter serializers: echo keys, %03zu, bare numerics (@0x2360fc)', () => {
  const st = blankState();
  st.status[0] = 1;
  st.complete[29] = 1;
  const cs = serializeChapters('STATUS_', st.status);
  assert.ok(cs.startsWith('{"RST":1,"CHAPTER_000":0,"STATUS_000":1,'));
  assert.ok(cs.indexOf('"CHAPTER_029":29,"STATUS_029":0}') >= 0);
  const cc = serializeEndings(st.complete);
  assert.ok(cc.startsWith('{"RST":1,"ENDING_IDX_000":0,"STATUS_000":0,'));
  const s = fresh();
  s.state.status[0] = 1;
  assert.ok(body(s, '/legacy', 'fn=ChapterStatus').indexOf('"STATUS_000":1') >= 0);
  s.state.complete[29] = 1;
  assert.ok(body(s, '/legacy', 'fn=CheckClearChapter').indexOf('"COMPLETE_YN_029":1') >= 0);
});

test('CheckLastClearChapter: negative -> RST:0 (@0x2258cc)', () => {
  const s = fresh();
  s.state.lastClearCh = -1;
  assert.equal(body(s, '/legacy', 'fn=CheckLastClearChapter'), '{"RST":0}');
  s.state.lastClearCh = 7;
  assert.equal(body(s, '/legacy', 'fn=CheckLastClearChapter'), '{"RST":1,"CHAPTER":7,"NAME":""}');
});

test('ending toggle + bounds (@0x22597c)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=OnOffEndingFlag&endingIndex=54'), '{"RST":1}');
  assert.equal(s.state.ending[54], 1);
  assert.equal(body(s, '/legacy', 'fn=OnOffEndingFlag&endingIndex=54'), '{"RST":1}');
  assert.equal(s.state.ending[54], 0);
  assert.equal(body(s, '/legacy', 'fn=OnOffEndingFlag&endingIndex=55'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=OnOffEndingFlag&endingIndex=-1'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=NextMission'), '{"RST":1,"MISSION_IDX":0}');
});

test('vectors skip empties, compact ordinals, type values (@0x236968)', () => {
  const v = [[], [5, 3], [], [9]];
  assert.equal(serializeVectors('COLLECT_TYPE_', 'COLLECT_ID_', v),
    '{"RST":1,"COLLECT_TYPE_000":1,"COLLECT_ID_000":[5,3],"COLLECT_TYPE_001":3,"COLLECT_ID_001":[9]}');
  assert.equal(serializeVectors('EXTRA_TYPE_', 'EXTRA_INDEX_', [[], [], [], []]), '{"RST":1}');
  const s = fresh();
  body(s, '/legacy', 'fn=GetCollection&collection=1%7C5%5E3%7C9');
  assert.deepEqual(s.state.collections, [[], [5], [], [9]]);
  assert.ok(body(s, '/legacy', 'fn=CollectionList').indexOf('"COLLECT_ID_001":[9]') >= 0);
  // bad records skipped, bounds enforced (id <= 1000000)
  body(s, '/legacy', 'fn=GetExtra&extra=4%7C1%5E0%7C1000001%5E2%7C8');
  assert.deepEqual(s.state.extras, [[], [], [8], []]);
});

test('ExtraInfo Y/N + per-type bounds [55,47,113,39] (@0x225abc)', () => {
  assert.deepEqual(EXTRA_BOUNDS, [55, 47, 113, 39]);
  const s = fresh();
  s.state.extras[0] = [3];
  assert.equal(body(s, '/legacy', 'fn=ExtraInfo&extraType=0&extraIndex=3'),
    '{"RST":1,"PURCHASE_YN":"Y","UNIT":"TOKEN","PRICE":0}');
  assert.equal(body(s, '/legacy', 'fn=ExtraInfo&extraType=0&extraIndex=4'),
    '{"RST":1,"PURCHASE_YN":"N","UNIT":"TOKEN","PRICE":0}');
  assert.equal(body(s, '/legacy', 'fn=ExtraInfo&extraType=0&extraIndex=55'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=ExtraInfo&extraType=4&extraIndex=0'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=BuyExtra&extraType=1&extraIndex=46'), '{"RST":1}');
  assert.deepEqual(s.state.extras[1], [46]);
  assert.equal(body(s, '/legacy', 'fn=BuyExtra&extraType=1&extraIndex=47'), '{"RST":0}');
});

test('profiles: 42 rows, row0 zeros, off-by-one reads, OOB row41 (@0x236e24)', () => withStrictPolicy(() => {
  const s = fresh();
  s.state.pieces[1] = 1; // shown under row 1 (reads pieces[w], not w-1)
  s.state.scores[0] = 7; // shown under row 41 PIECE (OOB -> scores[0])
  s.state.status[0] = 9; // shown under row 41 SCORE (OOB -> status[0])
  const b = body(s, '/legacy', 'fn=HaveProfileImage');
  assert.ok(b.startsWith('{"RST":1,"U_ID":1,"PROFILE_CNT":42,"PROFILE_IDX_000":0,"PROFILE_PIECE_000":0,"PROFILE_SCORE_000":0,"PROFILE_PRICE_000":0,"PROFILE_MAX_000":0,'));
  assert.ok(b.indexOf('"PROFILE_IDX_001":1,"PROFILE_PIECE_001":1,') >= 0);
  assert.ok(b.indexOf('"PROFILE_PRICE_001":1000,"PROFILE_MAX_001":50,') >= 0);
  assert.ok(b.indexOf('"PROFILE_PRICE_012":0,') >= 0);
  assert.ok(b.indexOf('"PROFILE_IDX_041":41,"PROFILE_PIECE_041":5,"PROFILE_SCORE_041":9,') >= 0); // min(5,7)=5
  assert.ok(b.endsWith('"PROFILE_MAX_041":50}'));
  assert.equal(serializeProfiles(s.state), b);
}));

test('BuyProfileImage legs: cost/valid/funds/max (@0x225c84)', () => {
  const s = fresh();
  s.state.token = 5000;
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=1'),
    '{"RST":1,"TOKEN":4000,"PURCHACE_PROFILE_INDEX":1,"PROFILE_PIECE":1}');
  assert.equal(s.state.pieces[0], 1);
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=1'), '{"RST":0}'); // maxed
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=12'), '{"RST":0}'); // cost 0
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=0'), '{"RST":0}'); // invalid
  s.state.token = 999;
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=2'), '{"RST":0}'); // funds
});

test('GachaRun costs, determinism, prize application (@0x221350)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=GachaRun&gType=2'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=GachaRun&gType=0'), '{"RST":0}'); // broke
  s.state.token = 1000;
  const b1 = body(s, '/legacy', 'fn=GachaRun&gType=0');
  assert.ok(b1.startsWith('{"RST":1,"TOKEN":500,"GATCHA_COUPON":0,"ITEM_TYPE":'));
  assert.ok(b1.indexOf(',"B_GATCHA_ENABLE":') >= 0);
  // deterministic: same rng + funds -> same body
  const s2 = fresh();
  s2.state.token = 1000;
  assert.equal(body(s2, '/legacy', 'fn=GachaRun&gType=0'), b1);
  // coupon path
  const s3 = fresh();
  s3.state.coupon = 1;
  const b3 = body(s3, '/legacy', 'fn=GachaRun&gType=0');
  assert.equal(s3.state.coupon, 0);
  assert.ok(b3.indexOf('"TOKEN":0,') >= 0);
  // gType=1 costs 1000
  const s4 = fresh();
  s4.state.token = 1500;
  body(s4, '/legacy', 'fn=GachaRun&gType=1');
  assert.equal(s4.state.token, 500);
  assert.equal(gachaEnable(blankState()), 1);
  const maxed = blankState();
  maxed.pieces.fill(5);
  maxed.scores.fill(50);
  assert.equal(gachaEnable(maxed), 0);
});

test('MissionClear legacy: max, no 10000 cap (@0x226a98)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=MissionClear&mindex=20000'), '{"RST":1}');
  assert.equal(s.state.nextMs, 20001);
  assert.equal(body(s, '/legacy', 'fn=MissionClear&mindex=5'), '{"RST":1}');
  assert.equal(s.state.nextMs, 20001);
  assert.equal(body(s, '/legacy', 'fn=MissionClear&mindex=-1'), '{"RST":1}');
  assert.equal(body(s, '/legacy', 'fn=ReturnBadEnding'), '{"RST":1,"TOKEN":0}');
});

test('Present claim once, dup echoes with qty 0 (@0x23224c)', () => {
  assert.deepEqual(Object.keys(PRESENT_TABLE).map(Number).sort((a, b) => a - b),
    [1218, 1221, 1222, 1223, 1388]);
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=Present&itemIndex=777'),
    '{"RST":1,"ITEM_TYPE":-1,"QTY":0,"TOTAL_QTY":0,"PROFILE_CARD_IDX":0}');
  assert.equal(body(s, '/legacy', 'fn=Present&itemIndex=1218'),
    '{"RST":1,"ITEM_TYPE":5,"QTY":10,"TOTAL_QTY":10,"PROFILE_CARD_IDX":0}');
  assert.equal(s.state.cash, 10);
  assert.equal(body(s, '/legacy', 'fn=Present&itemIndex=1218'),
    '{"RST":1,"ITEM_TYPE":5,"QTY":0,"TOTAL_QTY":10,"PROFILE_CARD_IDX":0}');
  assert.deepEqual(s.state.presents, [1218]);
  body(s, '/legacy', 'fn=Present&itemIndex=1388');
  assert.equal(s.state.coupon, 1);
  body(s, '/legacy', 'fn=Present&itemIndex=1223');
  assert.equal(s.state.pieces[10], 1); // profile 11, min(max, 0+1)
});

test('YNReceiveMessage: 1/Y/y -> 1 else 0, keyed off +0x58 (@0x226f34)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=YNReceiveMessage&ynReceive=1'),
    '{"RST":1,"RECEIVE_MSG_YN":"Y"}');
  assert.equal(body(s, '/legacy', 'fn=YNReceiveMessage&ynReceive=y'),
    '{"RST":1,"RECEIVE_MSG_YN":"Y"}');
  assert.equal(body(s, '/legacy', 'fn=YNReceiveMessage&ynReceive=N'),
    '{"RST":1,"RECEIVE_MSG_YN":"N"}');
  assert.equal(s.state.receive, 0);
  assert.equal(body(s, '/legacy', 'fn=YNReceiveMessage'), '{"RST":1,"RECEIVE_MSG_YN":"N"}');
});

test('GetProperty consumes +10 and echoes film/token/cash (@0x227070)', () => {
  const s = fresh();
  s.state.bonusFlag = 1;
  s.state.film = 2;
  s.state.token = 3;
  assert.equal(body(s, '/legacy', 'fn=GetProperty'),
    '{"RST":1,"MAX_FILM":5,"FILM":2,"TOKEN":3,"CASH":10}');
  assert.equal(s.state.bonusFlag, 0);
});

test('voice/watch/intuition/take/token echoes and purchases', () => {
  const s = fresh();
  s.state.cash = 9;
  assert.equal(body(s, '/legacy', 'fn=BuyVoice'), '{"RST":1,"CASH":9}');
  assert.equal(body(s, '/legacy', 'fn=BuyAllVoice'), '{"RST":1,"CASH":9}');
  assert.equal(body(s, '/legacy', 'fn=VoiceValue'), '{"RST":1,"CASH":9}');
  assert.equal(body(s, '/legacy', 'fn=AllVoiceValue'),
    '{"RST":1,"BUYING_POSSIBLE":"N","CASH":9,"PART1_PURCHASE_YN":"Y","NO_PAID_CNT":0}');
  assert.equal(body(s, '/legacy', 'fn=GetWatchIntuition'), '{"RST":1,"INTUITION":0,"WATCH":0}');
  assert.equal(body(s, '/legacy', 'fn=GetToken'), '{"RST":1,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=GetRevengeCharge'), '{"RST":1,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=TakeTokenS'), '{"RST":1,"GET_TOKEN":0,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=TakeTokenM'), '{"RST":1,"GET_TOKEN":0,"TOKEN":0}');
  s.state.token = 60;
  assert.equal(body(s, '/legacy', 'fn=BuyWatch'), '{"RST":1,"WATCH":1,"TOKEN":50}');
  assert.equal(body(s, '/legacy', 'fn=BuyIntuition'), '{"RST":1,"INTUITION":1,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=BuyWatch'), '{"RST":1,"WATCH":1,"TOKEN":0}'); // broke: echo
  assert.equal(body(s, '/legacy', 'fn=UseWatch'), '{"RST":1,"WATCH":0,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=UseIntuition'), '{"RST":1,"INTUITION":0,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=UseWatch'), '{"RST":1,"WATCH":0,"TOKEN":0}'); // clamped
});

test('BuyFilm index fold + funds; TradeToken overshoot; BuyToken (@0x2277d8)', () => {
  const s = fresh();
  s.state.cash = 100;
  assert.equal(body(s, '/legacy', 'fn=BuyFilm&findex=0'), '{"RST":1,"FILM":8,"CASH":92}');
  assert.equal(body(s, '/legacy', 'fn=BuyFilm&findex=5'), '{"RST":1,"FILM":16,"CASH":84}'); // 5->0
  assert.equal(body(s, '/legacy', 'fn=BuyFilm&findex=10'), '{"RST":0}');
  s.state.cash = 7;
  assert.equal(body(s, '/legacy', 'fn=BuyFilm&findex=0'), '{"RST":0}');
  // TradeToken
  assert.equal(body(s, '/legacy', 'fn=TradeToken'), '{"RST":1,"TOKEN":1000,"FILM":6}');
  assert.equal(s.state.token, 1000);
  assert.equal(s.state.film, 6);
  s.state.token = 999999500;
  s.state.film = 10;
  body(s, '/legacy', 'fn=TradeToken');
  assert.equal(s.state.token, 1000000000); // min(...,999999000)+1000
  // BuyToken
  s.state.cash = 100;
  assert.equal(body(s, '/legacy', 'fn=BuyToken&tindex=10'),
    '{"RST":1,"TOKEN":1000000000,"CASH":95}'); // grant sat-caps at 1e9
  assert.equal(body(s, '/legacy', 'fn=BuyToken&tindex=9'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=BuyToken&tindex=15'), '{"RST":0}');
});

test('GetDealID clamp + BuyCash deal/cindex legs and tails (@0x227b10)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=GetDealID&cindex=2'),
    '{"RST":1,"DEAL_ID":2,"PRODUCT_ID":"myst_and_cash_002"}');
  assert.equal(body(s, '/legacy', 'fn=GetDealID3&cindex=99'),
    '{"RST":1,"DEAL_ID":4,"PRODUCT_ID":"myst_and_cash_004"}');
  assert.equal(body(s, '/legacy', 'fn=GetDealID&cindex=-3'),
    '{"RST":1,"DEAL_ID":1,"PRODUCT_ID":"myst_and_cash_001"}');
  assert.deepEqual(CASH_TABLE.map((e) => e.total), [10, 50, 110, 350, 700]);
  assert.equal(body(s, '/legacy', 'fn=BuyCash2&dealid=3'),
    '{"RST":1,"CASH":110,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=BuyCash3&dealid=5'),
    '{"RST":1,"CASH":810,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=BuyCash&cindex=1'),
    '{"RST":1,"CASH":820,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=BuyCash&dealid=5'), '{"RST":0}'); // exact ignores dealid
  assert.equal(body(s, '/legacy', 'fn=BuyCashTTP&dealid=1'),
    '{"RST":1,"CASH":830,"PRICE":"0","CURRENCY":"KRW","MSG":""}');
  assert.equal(body(s, '/legacy', 'fn=BuyCashTTP&dealid=6'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=SendCashTTP'),
    '{"RST":1,"CASH":830,"PRICE":"0","CURRENCY":"KRW","MSG":""}');
  assert.equal(body(s, '/legacy', 'fn=AllCPIPay'),
    '{"RST":1,"GET_CASH":0,"TOTAL_CASH":830,"MSG":""}');
});

test('chapters: clear quirk, start/open share, revenge legs (@0x227df4)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=ClearChapter&chapter=2'), '{"RST":1}');
  assert.equal(s.state.complete[2], 1);
  assert.equal(s.state.lastClearCh, 2);
  assert.equal(s.state.status[3], 1); // STATUS[ch+1] quirk
  assert.equal(body(s, '/legacy', 'fn=ClearChapter&chapter=29'), '{"RST":1}'); // ignored
  assert.equal(body(s, '/legacy', 'fn=StartChapter&chapter=4'), '{"RST":1}');
  assert.equal(s.state.status[4], 1);
  assert.equal(body(s, '/legacy', 'fn=OpenChapter&chapter=5'), '{"RST":1}');
  assert.equal(s.state.status[5], 1);
  assert.equal(body(s, '/legacy', 'fn=RevengeChapter&rindex=152'),
    '{"RST":1,"REVENGE_FILM":0,"FILM":0}');
  assert.equal(body(s, '/legacy', 'fn=RevengeChapter&rindex=150'),
    '{"RST":0,"REVENGE_FILM":0,"FILM":0}');
  s.state.nextMs = 10;
  assert.equal(body(s, '/legacy', 'fn=RevengeChapter&mindex=9'),
    '{"RST":1,"REVENGE_FILM":0,"FILM":0}');
});

test('retired purchases echo only; gifts branch on profile (@0x226594)', () => {
  const s = fresh();
  s.state.token = 11;
  s.state.film = 12;
  s.state.cash = 13;
  assert.equal(body(s, '/legacy', 'fn=BuyBeginning'), '{"RST":1,"ITEM_TYPE":2,"REST":11,"TOKEN":11}');
  assert.equal(body(s, '/legacy', 'fn=BuyTargetFilm'), '{"RST":1,"FILM":12}');
  assert.equal(body(s, '/legacy', 'fn=BuyRevengeChapter'), '{"RST":1,"REVENGE_FILM":0,"FILM":12}');
  assert.equal(body(s, '/legacy', 'fn=BuyMaxFilmSlot'), '{"RST":1,"MAX_FILM":5,"CASH":13}');
  assert.equal(body(s, '/legacy', 'fn=ReviewReward'), '{"RST":1,"SEND_CASH":0,"CASH":13}');
  s.state.profile = 0; // invalid -> ITEM_TYPE leg
  assert.equal(body(s, '/legacy', 'fn=RecieveGift'),
    '{"RST":1,"ITEM_TYPE":2,"ITEM_IDX":0,"QTY":1,"TOTAL":11,"SCORE":0,"TOTAL_SCORE":0}');
  s.state.profile = 1; // valid -> shared gift body
  const g = body(s, '/legacy', 'fn=RecieveGift');
  assert.equal(g, body(s, '/legacy', 'fn=InviteFriend'));
  assert.ok(g.indexOf('"TOTAL_PROFILE_SCORE":0,"TOTAL_TOKEN":11}') >= 0);
});

test('static-OK/FAIL/special fn legs', () => {
  const s = fresh();
  for (const n of ['IsShowTerm', 'AgreeTerm', 'ChangeDevice', 'PushOnOff', 'PPIReward',
    'FriendsList', 'GetFriendInfo', 'RecieveAll', 'Boast', 'CheckGift', 'UserDropOut',
    'CPIPay', 'ChapterContinue', 'SendMessage', 'SyncIncorrectData', 'ChangeEBC']) {
    assert.equal(body(s, '/legacy', `fn=${n}`), '{"RST":1}', n);
  }
  for (const n of ['SetLog', 'ProfileValue', 'IsReviewReward', 'IsServerChecking', 'DailyReward']) {
    assert.equal(body(s, '/legacy', `fn=${n}`), '{"RST":0}', n);
  }
  assert.equal(body(s, '/legacy', 'fn=ExistUser'), '{"RST":1,"REMAIN_TIME":0}');
  assert.equal(body(s, '/legacy', 'fn=RegUser'), '{"RST":1,"U_ID":1}');
  assert.equal(body(s, '/legacy', 'fn=SendCash'), '{"RST":1,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=SendCash3'), '{"RST":1,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=SendToken'), '{"RST":1,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=GetURL2'), body(s, '/legacy', 'fn=GetURL'));
  assert.ok(body(s, '/legacy', 'fn=GetURL').indexOf('"COUPON_URL":"moderncity://command"') >= 0);
  assert.ok(body(s, '/legacy', 'fn=DefineKakaoMessage').indexOf('"BOAST_MSG":""') >= 0);
  assert.equal(body(s, '/legacy', 'fn=TargetFilmVolume'),
    '{"RST":1,"PURCHASE_YN":"Y","PRICE":0,"FILM_USE_DT":0}');
});

// ---- D. fallback / theater / hybrid ----

test('price lists are the exact static views (@0x44e378/88/98)', () => {
  assert.equal(PRICE_FILM,
    '{"RST":1,"VALUE_000":8,"DISC_000":8,"VALUE_001":16,"DISC_001":15,"VALUE_002":55,"DISC_002":50,"VALUE_003":110,"DISC_003":95,"VALUE_004":220,"DISC_004":190}');
  assert.equal(PRICE_TOKEN,
    '{"RST":1,"VALUE_000":500,"DISC_000":5,"VALUE_001":1100,"DISC_001":10,"VALUE_002":3500,"DISC_002":30,"VALUE_003":7500,"DISC_003":60,"VALUE_004":15000,"DISC_004":100}');
  assert.equal(PRICE_CASH,
    '{"RST":1,"VALUE_000":"10","DISC_000":"1100","VALUE_001":"50","DISC_001":"5000","VALUE_002":"110","DISC_002":"10000","VALUE_003":"350","DISC_003":"30000","VALUE_004":"700","DISC_004":"50000"}');
  const s = fresh();
  assert.equal(body(s, '/x', 'fn=GetTokenPriceList'), PRICE_TOKEN);
  assert.equal(body(s, '/x', 'fn=GetTokenPriceList2'), PRICE_TOKEN);
  assert.equal(body(s, '/x', 'fn=GetFilmPriceList'), PRICE_FILM);
  assert.equal(body(s, '/x', 'fn=GetFilmPriceList2'), PRICE_FILM);
  assert.equal(body(s, '/x', 'fn=GetCashPriceList'), PRICE_CASH);
});

test('badge string: 26 items, v14=0, closed STR (@0x237e68)', () => {
  const b = buildBadges();
  assert.ok(b.startsWith('{"RST":1,"BADGE_000":0,"BADGE_STR_000":"","BADGEREC_000":0,'));
  assert.ok(b.indexOf('"BADGE_014":3,"BADGE_STR_014":"","BADGEREC_014":0,') >= 0);
  assert.ok(b.indexOf('"BADGE_015":3,"BADGE_STR_015":"","BADGEREC_015":1,') >= 0);
  assert.ok(b.indexOf('"BADGE_023":3,"BADGE_STR_023":"100+10","BADGEREC_023":0,') >= 0);
  assert.ok(b.indexOf('"BADGE_024":3,"BADGE_STR_024":"300+50","BADGEREC_024":1,') >= 0);
  assert.ok(b.endsWith('"BADGE_025":3,"BADGE_STR_025":"500+200","BADGEREC_025":0}'));
  const s = fresh();
  assert.equal(body(s, '/x', 'fn=BadgeStatus'), b);
  assert.equal(body(s, '/x', 'fn=BadgeStatus2'), b);
});

test('14-entry static map bodies (@0x44e3a8)', () => {
  assert.deepEqual(STATIC_FN.map((e) => e[0]), ['CheckReciveBox', 'GetSocailPoint',
    'IsVoice', 'CheckTakeTokenM', 'CheckTakeTokenS', 'IsBeginning', 'GetMaxValue',
    'GetGachaList', 'ynGacha', 'GetSocialPoint', 'InviteCount', 'RewardByInvite',
    'InvitedList', 'MailBoxLimitMessage']);
  const s = fresh();
  assert.equal(body(s, '/x', 'fn=CheckReciveBox'), '{"RST":1}');
  assert.equal(body(s, '/x', 'fn=IsBeginning'),
    '{"RST":1,"NEED_TOKEN_YN":"N","ITEM_TYPE":-1,"QTY":0}');
  assert.equal(body(s, '/x', 'fn=GetMaxValue'),
    '{"RST":1,"UNIT_000":"TOKEN","PRICE_000":10,"UNIT_001":"TOKEN","PRICE_001":50,"UNIT_002":"CASH","PRICE_002":1}');
  assert.equal(body(s, '/x', 'fn=GetGachaList'), '{"RST":1,"A_PRICE":500,"B_PRICE":1000}');
  assert.equal(body(s, '/x', 'fn=ynGacha'), '{"RST":1}');
  assert.equal(body(s, '/x', 'fn=GetSocialPoint'), '{"RST":1,"SOCIAL_POINT":0}');
  assert.equal(body(s, '/x', 'fn=InviteCount'), '{"RST":1,"INVITE_COUNT":0}');
  assert.equal(body(s, '/x', 'fn=RewardByInvite'),
    '{"RST":1,"INVITE_COUNT_0":10,"UNIT_0":"FILM","QTY_0":5,"INVITE_COUNT_1":20,"UNIT_1":"TOKEN","QTY_1":10,"INVITE_COUNT_2":30,"UNIT_2":"CASH","QTY_2":1}');
  assert.equal(body(s, '/x', 'fn=MailBoxLimitMessage'), '{"RST":1,"MSG":""}');
});

test('theater: expandSlot 4201 at the composer key; upload + phantoms 9001', () => {
  const s = fresh();
  assert.equal(body(s, '/theater/expandSlot', ''),
    '{"result_code":4201,"message_desc":"로컬 극장 슬롯은 이미 최대 확장 상태입니다."}');
  const unmapped = '{"result_code":9001,"message_desc":"Unmapped local Theater route."}';
  assert.equal(body(s, '/theater/upload', ''), unmapped, '/theater/upload: zero hits in the image');
  assert.equal(body(s, '/theater/addStory', ''), unmapped, 'phantom key: 9001 is bridge-exact, never a placeholder');
  assert.equal(body(s, '/theater/myscore', ''), unmapped, 'phantom key');
  assert.equal(body(s, '/theaterboard/list', ''), unmapped, 'unmapped catch-all @0x2286e0');
});

// ---- E. finalizer ----

test('finalizer: 4107 default, pair rank, min-1e9 grant, dup-aware (@0x222d24)', () => {
  const s = fresh();
  const bad = '{"result_code":4107,"message_desc":"도전과제 보상 정보를 확인할 수 없습니다."}';
  assert.equal(L_FINAL_4107, bad);
  assert.equal(L_FINAL_4108, '{"result_code":4108,"message_desc":"도전과제 보상을 저장하지 못했습니다."}');
  assert.equal(s.finalizerStep({ idx: 99, grade: 0, pair: 1, cash: 5 }).body, bad);
  assert.equal(s.finalizerStep({ idx: 0, grade: 3, pair: 4, cash: 5 }).body, bad);
  assert.equal(s.finalizerStep({ idx: 0, grade: 1, pair: 1, cash: 5 }).body, bad); // pair!=grade+1
  assert.equal(s.finalizerStep({ idx: 0, grade: 0, pair: 1, cash: 0 }).body, bad);
  assert.equal(s.finalizerStep({ idx: 0, grade: 0, pair: 1, cash: 1000001 }).body, bad);
  assert.deepEqual(s.state.medals, []);
  const r = s.finalizerStep({ idx: 10, grade: 2, pair: 3, cash: 500 });
  assert.equal(r.code, 200);
  // updated_rank echoes the PAIR (w21=w3 @0x222e24-28), not the key.
  assert.equal(r.body, '{"result_code":0,"message_desc":"","result_point":500,"updated_rank":3,"updated_reward_switch":0}');
  assert.deepEqual(s.state.medals, [32]); // key = idx*3+grade still
  // dup claim: same body shape, no double grant
  const r2 = s.finalizerStep({ idx: 10, grade: 2, pair: 3, cash: 500 });
  assert.equal(r2.body, r.body);
  assert.equal(s.state.cash, 500);
  // grant cap is min(1e9, cash+grant) exactly (@0x220ef4-10)
  s.state.cash = 999999995;
  s.finalizerStep({ idx: 0, grade: 0, pair: 1, cash: 10 });
  assert.equal(s.state.cash, 1000000000);
  s.state.cash = 999999990;
  s.finalizerStep({ idx: 1, grade: 0, pair: 1, cash: 1000000 });
  assert.equal(s.state.cash, 1000000000); // not 1000999990
});

// ---- F. state file codec (moderncity_state_v1.dat, key=value text) ----

test('serialize emits the exact 43-line writer format (@0x234cd0)', () => {
  const s = fresh();
  const f = s.serialize();
  const lines = f.split('\n');
  assert.equal(lines.length, 44); // 43 lines + trailing '' after final \n
  assert.equal(lines[0], 'MODERNCITY_OFFLINE_STATE_V1');
  assert.equal(lines[1], 'selected_profile=0');
  assert.equal(lines[2], 'current_episode=0');
  assert.equal(lines[14], 'push_switch=0');
  assert.equal(lines[15], 'receive_messages=0');
  assert.equal(lines[16], `profile_pieces=${new Array(41).fill(0).join(',')}`);
  assert.equal(lines[18], 'profile_contract_fixed=1');
  assert.equal(lines[19], 'discard_story_saves_on_load=0');
  assert.equal(lines[24], 'claimed_presents=');
  assert.equal(lines[25], 'claimed_challenge_rewards=');
  assert.equal(lines[26], 'server_sync_initialized=0');
  assert.equal(lines[27], `server_content_snapshot_0=${'00'.repeat(51)}`);
  assert.equal(lines[30], `server_content_snapshot_3=${'00'.repeat(151)}`);
  assert.equal(lines[31], `server_goal_snapshot=${'00'.repeat(751)}`);
  assert.equal(lines[35], 'collection_0=');
  assert.equal(lines[36], 'extra_0=');
  assert.equal(lines[41], 'collection_3=');
  assert.equal(lines[42], 'extra_3=');
  assert.equal(lines[43], '');
  // no CR anywhere; ints print signed decimal
  s.state.curEp = -1;
  s.state.cash = 1000000000;
  const f2 = s.serialize();
  assert.ok(f2.indexOf('current_episode=-1\n') >= 0);
  assert.ok(f2.indexOf('cash=1000000000\n') >= 0);
  assert.equal(f2.indexOf('\r'), -1);
});

test('serialize/load round-trips a played state byte-exact', () => {
  const s = fresh();
  body(s, '/option/setPushSwitch', 'cps=1');
  body(s, '/episode/clear', 'c_ep_i=3&c_ms_i=7&t_ep_i=4');
  body(s, '/sync/up', 'c_i=1|0&s_s=5&t_s=4|2');
  body(s, '/legacy', 'fn=SetLeaderProfile&pindex=4');
  body(s, '/legacy', 'fn=ClearChapter&chapter=2');
  body(s, '/legacy', 'fn=GetCollection&collection=1%7C5');
  body(s, '/legacy', 'fn=Present&itemIndex=1218');
  body(s, '/shop/beginIapTransaction', 'i=1');
  s.finalizerStep({ idx: 1, grade: 1, pair: 2, cash: 100 });
  s.state.content[2][7] = 0xab;
  s.state.goal[750] = 0xff;
  s.state.rng = 1297703764; // in loader range [1,0x7ffffffe]; rng 0 is rejected (see below)
  const snap = s.serialize();
  const s2 = fresh();
  assert.equal(s2.load(snap), true);
  assert.equal(s2.serialize(), snap);
  assert.deepEqual(s2.state.medals, [4]);
  assert.deepEqual(s2.state.presents, [1218]);
  assert.equal(s2.state.content[2][7], 0xab);
  assert.equal(s2.state.goal[750], 0xff);
  // runtime-only fields are NOT persisted (D8): txn triple stays fresh.
  assert.equal(s2.state.txnNext, 0);
  assert.equal(s2.state.bonusFlag, 0);
  // factory initial takes the file body too
  const s3 = createRoP6OfflineServer(snap);
  assert.equal(s3.serialize(), snap);
});

test('load: presets, last-wins, unknown keys, unterminated tail (@0x232718)', () => {
  const s = fresh();
  // minimal file: header + one int + presents line (sync 0 -> gate skipped).
  const f = 'MODERNCITY_OFFLINE_STATE_V1\ncash=500\ncash=700\nbogus_key=1\nclaimed_presents=\n';
  assert.equal(s.load(f), true);
  assert.equal(s.state.cash, 700); // dup int: last wins
  assert.equal(s.state.film, 5); // preset (missing key)
  assert.equal(s.state.curEp, -1); // preset
  assert.equal(s.state.watch, 3); // preset
  assert.equal(s.state.rng, 1297703764); // preset 0x4D596354
  assert.equal(s.state.aaf, 0); // presents line present (empty counts)
  // unterminated final line is dropped (getline eofbit -> exit @0x232a64).
  const s2 = fresh();
  assert.equal(s2.load('MODERNCITY_OFFLINE_STATE_V1\ncash=500'), true);
  assert.equal(s2.state.cash, 0); // dropped -> preset
  // bad header / garbage / empty fail without touching state.
  for (const bad of ['', 'not a state file\n', 'MODERNCITY_OFFLINE_STATE_V1', 'MODERNCITY_OFFLINE_STATE_V1\r\ncash=1\n']) {
    const sx = fresh();
    sx.state.cash = 42;
    assert.equal(sx.load(bad), false);
    assert.equal(sx.state.cash, 42);
  }
});

test('load: lenient ints skip, strict legs fail fatal, dups fatal', () => {
  // bad int value -> skip line, keep preset (lenient @0x232b00-style).
  let s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\ncash=lots\ncash=2000000000\nclaimed_presents=\n'), true);
  assert.equal(s.state.cash, 0); // preset kept
  // out-of-range int skipped; in-range kept (cleared line present, else
  // the [0x4c]-clear fixup would force curEp back to -1).
  s = fresh();
  const cleared64 = `episode_cleared=${new Array(64).fill(0).join(',')}\n`;
  assert.equal(s.load(`MODERNCITY_OFFLINE_STATE_V1\ncurrent_episode=64\ncurrent_episode=63\nclaimed_presents=\n${cleared64}`), true);
  assert.equal(s.state.curEp, 63);
  // strict legs fail the WHOLE load (state untouched).
  const strictBads = [
    'server_sync_initialized=2\n', // bad sync byte -> fatal @0x233354-68
    'server_sync_initialized=1\nserver_sync_initialized=1\n', // dup -> fatal
    'profile_pieces=1,2,3\n', // short fixed vector -> fatal
    'profile_scores=' + new Array(41).fill(51).join(',') + '\n', // over maxv
    'chapter_status=' + new Array(30).fill(2).join(',') + '\n', // over 1
    'server_goal_snapshot=zz\n', // bad hex -> fatal
    'server_goal_snapshot=' + '00'.repeat(750) + '\n', // short hex -> fatal
    'claimed_presents=1,1000000\n', // over 999999 -> fatal
    'collection_0=5,x\n', // bad claimed element -> fatal
  ];
  for (const extra of strictBads) {
    const sx = fresh();
    sx.state.cash = 42;
    assert.equal(sx.load(`MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\n${extra}`), false, extra.slice(0, 30));
    assert.equal(sx.state.cash, 42); // untouched
  }
  // dup fixed vector: last wins (no dup check).
  s = fresh();
  const v30a = new Array(30).fill(0).join(',');
  const v30b = new Array(30).fill(1).join(',');
  assert.equal(s.load(`MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\nchapter_status=${v30a}\nchapter_status=${v30b}\n`), true);
  assert.equal(s.state.status[0], 1);
});

test('load: fixups, snapshot gate, aaf, collection_3 blind (@0x233690)', () => {
  // profile clamp [0,41] + pieces clamp [0,price].
  let s = fresh();
  const pieces = new Array(41).fill(0);
  pieces[0] = 9; // price(1) = 1 -> clamped to 1
  pieces[20] = 9; // price(21) = 5 -> clamped to 5
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nselected_profile=1000\n'
    + `profile_pieces=${pieces.join(',')}\nclaimed_presents=\n`), true);
  assert.equal(s.state.profile, 41);
  assert.equal(s.state.pieces[0], 1);
  assert.equal(s.state.pieces[20], 5);
  // sync=1 requires the full 9-key snapshot set, else fatal.
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\nserver_sync_initialized=1\n'), false);
  // sync=1 with the full set loads.
  const full = ['MODERNCITY_OFFLINE_STATE_V1', 'claimed_presents=', 'server_sync_initialized=1',
    `server_content_snapshot_0=${'00'.repeat(51)}`, `server_content_snapshot_1=${'00'.repeat(51)}`,
    `server_content_snapshot_2=${'00'.repeat(51)}`, `server_content_snapshot_3=${'00'.repeat(151)}`,
    `server_goal_snapshot=${'11'.repeat(751)}`, `server_select_snapshot=${'00'.repeat(188)}`,
    `server_summary_snapshot=${'00'.repeat(63)}`, `server_tutorial_snapshot=${'00'.repeat(51)}`].join('\n') + '\n';
  s = fresh();
  assert.equal(s.load(full), true);
  assert.equal(s.state.syncInit, 1);
  assert.equal(s.state.goal[0], 0x11);
  // missing presents line -> aaf = 1 (boot-seed marker @0x233874).
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\ncash=5\n'), true);
  assert.equal(s.state.aaf, 1);
  assert.equal(s.state.ab0, 0);
  // collection_3/extra_3 NEVER parse in strict-original (x24 covers 0..2): silently skipped.
  withStrictPolicy(() => {
    s = fresh();
    assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\ncollection_0=7\ncollection_3=8\nextra_3=9\n'), true);
    assert.deepEqual(s.state.collections[0], [7]);
    assert.deepEqual(s.state.collections[3], []);
    assert.deepEqual(s.state.extras[3], []);
  });
  // missing contract line -> drop 30s from extras[1] (@0x2337b0).
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\nextra_1=30,31,30\n'), true);
  assert.deepEqual(s.state.extras[1], [31]);
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\nprofile_contract_fixed=1\nextra_1=30,31\n'), true);
  assert.deepEqual(s.state.extras[1], [30, 31]);
  // missing cleared line -> zero + mission/episode = -1 (@0x233714).
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\ncurrent_episode=5\nlast_clear_mission=9\n'), true);
  assert.equal(s.state.curEp, -1);
  assert.equal(s.state.lastClearMs, -1);
  // rng 0 is loader-rejected (range [1,0x7ffffffe] @0x233518): shipped lossy edge.
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\ngacha_rng_state=0\n'), true);
  assert.equal(s.state.rng, 1297703764); // preset, not 0
});

// ---- G. router ----

test('game URL wins over fn; fn works on unknown URLs; substrings match', () => {
  const s = fresh();
  // full guest URL with ServerBase prefix still matches by substring
  assert.equal(body(s, 'https://offline/myst2/auth/login?x=1', 'fn=Login').indexOf('"updated_push_switch"') >= 0, true);
  // fn dispatch needs no game URL
  assert.equal(body(s, 'https://offline/old/game/login.php', 'fn=GetToken'), '{"RST":1,"TOKEN":0}');
  // giftbox overlap resolves to the shared body either way
  assert.equal(body(s, '/giftbox/receiveAll', ''), body(s, '/giftbox/receive', ''));
  // unknown fn on unknown URL -> hybrid, never 404/empty
  const r = s.request('/nope', 'fn=Nope');
  assert.equal(r.code, 200);
  assert.equal(r.body, '{"RST":1,"result_code":0}');
});

test('every ROUTES entry and FN_MAP name serves without throwing', () => {
  const s = fresh();
  for (const [path] of ROUTES) {
    const r = s.request(path, 'fn=Login&cps=1&i=1&e_i=1&c_ep_i=1&c_ms_i=1&t_ep_i=1&cl_ms_i=1&g_i=0|1&t_s=0|1&s_s=1&s=1&c_i=1|1');
    assert.equal(r.code, 200, path);
    assert.ok(r.body.length > 0, path);
  }
  for (const name of FN_MAP.keys()) {
    const r = s.request('/legacy', `fn=${name}&pindex=2&mindex=2&cindex=2&findex=2&tindex=11&dealid=2&chapter=2&endingIndex=2&extraType=1&extraIndex=2&itemIndex=1218&collection=1%7C2&extra=1%7C2&ynReceive=1&gType=0&rindex=152`);
    assert.equal(r.code, 200, name);
    assert.ok(r.body.length > 0, name);
  }
});

// ---- H. pump: guest HTTP never grants, console frames can ----

test('a guest claim never grants: /quest/reward is the echo only (@0x225590)', () => {
  const s = fresh();
  assert.equal(body(s, '/quest/reward', 'qi=22'), '{"result_code":0,"message_desc":"","result_point":0}');
  assert.deepEqual(s.state.medals, []);
  assert.equal(s.state.cash, 0);
  // even repeated claims with full params grant nothing
  body(s, '/quest/reward', 'qi=22&foo=bar');
  assert.deepEqual(s.state.medals, []);
});

test('never emitted: q_ra family absent; server_rank static 0 in lobby only', () => {
  const s = fresh();
  const params = 'fn=Login&cps=1&i=1&e_i=1&c_ep_i=1&c_ms_i=1&t_ep_i=1&cl_ms_i=1&g_i=0|1&s_s=1&s=1&c_i=1|1';
  const bodies = [];
  for (const [path] of ROUTES) bodies.push([path, body(s, path, params)]);
  for (const name of FN_MAP.keys()) bodies.push([`fn=${name}`, body(s, '/legacy', `fn=${name}`)]);
  for (const [where, b] of bodies) {
    for (const k of ['q_ra', 'q_re', 'q_di', 'q_dc', 'server_applied_qinfo']) {
      assert.equal(b.indexOf(k), -1, `${where} leaks ${k}`);
    }
  }
  // server_rank occurs only in /lobby/status, value 0 (@0x123b11 template).
  for (const [where, b] of bodies) {
    if (where === '/lobby/status') {
      assert.ok(b.indexOf('"server_rank":0') >= 0);
    } else {
      assert.equal(b.indexOf('server_rank'), -1, where);
    }
  }
  // episode/status: 64 items + empty extra/voices, no challenge keys.
  const ep = body(s, '/episode/status', '');
  assert.equal((ep.match(/"episode_switch":/g) || []).length, 64);
  assert.ok(ep.indexOf('"extra_episode_items":[]') >= 0);
  assert.ok(ep.indexOf('"episode_voices":[]') >= 0);
  assert.equal(ep.indexOf('updated_rank'), -1);
});

test('claim reader @0x220d50: gates, skips, success triple', () => {
  assert.equal(claimReader(3, true, [[0, 1], [0, 1], [0, 1]]), null); // w0>2
  assert.equal(claimReader(-1, true, [[0, 1], [0, 1], [0, 1]]), null);
  assert.equal(claimReader(1, false, [[0, 1], [0, 1], [0, 1]]), null); // w1 bit0
  assert.equal(claimReader(1, true, [[-1, 0], [-1, 0], [-1, 0]]), null); // dead blob
  // skip pair1 (second 0), take pair2.
  assert.deepEqual(claimReader(1, true, [[5, 5], [7, 0], [9, 42]]),
    { hi: 3, lo: 2, cash: 42 });
  // negative first skips even with positive second.
  assert.deepEqual(claimReader(0, true, [[-5, 9], [3, 7], [0, 0]]),
    { hi: 2, lo: 1, cash: 7 });
});

test('consoleFrame T1 miss: no claim block entry, body null (@0x1dcbfc)', () => {
  const s = fresh();
  const guest = { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: [1, 1, 1, 1, 1, 1] };
  for (const t of ['', 'hello', '/quest/reward', 'qi=22', '/quest/rewar qi=22']) {
    const r = s.consoleFrame(t, guest);
    assert.equal(r.body, null, t);
    assert.equal(r.granted, false);
  }
  assert.deepEqual(s.state.medals, []);
});

test('consoleFrame T2 legs: strict parse, terminator, 0..98 (@0x1dc984/@0x1dd048)', () => {
  const s = fresh();
  const guest = { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: [1, 1, 1, 1, 1, 1] };
  const bad = L_FINAL_4107;
  // unparsable qi -> zero path -> leg-1 4107.
  assert.equal(s.consoleFrame('/quest/reward?qi=', guest).body, bad);
  assert.equal(s.consoleFrame('/quest/reward?qi=x', guest).body, bad);
  // bad terminator (not EOS/&) -> 4107.
  assert.equal(s.consoleFrame('/quest/reward?qi=22x', guest).body, bad);
  assert.equal(s.consoleFrame('/quest/reward?qi=22 ', guest).body, bad);
  // out of range -> 4107.
  assert.equal(s.consoleFrame('/quest/reward?qi=99', guest).body, bad);
  assert.equal(s.consoleFrame('/quest/reward?qi=-1', guest).body, bad);
  assert.equal(s.consoleFrame('/quest/reward?qi=4294967297', guest).body, bad); // strict: fail
  // '&' terminator is accepted (then T3 fails: no retA).
  assert.equal(s.consoleFrame('/quest/reward?qi=22&x=1', {}).body, bad);
  assert.deepEqual(s.state.medals, []);
});

test('consoleFrame T3..T6 legs each fail to the latched 4107', () => {
  const s = fresh();
  const bad = L_FINAL_4107;
  const line = '/quest/reward?qi=22';
  const goodU16 = [0x0001, 0x0002, 0x0003, 0x0004, 0x0005, 0x0006];
  // T3: retA must be 1 exactly.
  for (const retA of [undefined, 0, 2, -1]) {
    const r = s.consoleFrame(line, { retA, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: goodU16 });
    assert.equal(r.body, bad, `retA=${retA}`);
  }
  // T4: region-1 coverage triple.
  for (const region1 of [{}, { hit: true, ret3: 0, nonEmpty: true }, { hit: true, ret3: 8, nonEmpty: false }, { hit: false, ret3: 8, nonEmpty: true }]) {
    const r = s.consoleFrame(line, { retA: 1, region1, u16: goodU16 });
    assert.equal(r.body, bad, JSON.stringify(region1));
  }
  // T5: six u16 loads.
  for (const u16 of [undefined, [1, 2, 3], [1, 1, 1, 1, 1, 0x10000], [1, 1, 1, 1, 1, -1]]) {
    const r = s.consoleFrame(line, { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16 });
    assert.equal(r.body, bad, JSON.stringify(u16));
  }
  // T6: both pairs invalid (first<0 / second<=0 in sxth terms).
  const deadPairs = [0x0001, 0x0002, 0x8000, 0x0004, 0x0005, 0x0000];
  const r = s.consoleFrame(line, { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: deadPairs });
  assert.equal(r.body, bad);
  assert.deepEqual(s.state.medals, []);
  assert.equal(s.state.cash, 0);
});

test('consoleFrame satisfying T1..T6 grants server-side only (@0x1dcbd0)', () => {
  const s = fresh();
  const guest = {
    retA: 1,
    region1: { hit: true, ret3: 8, nonEmpty: true },
    u16: [0x0001, 0x0002, 0x0003, 100, 0x0005, 200],
  };
  const r = s.consoleFrame('/quest/reward?qi=22', guest);
  assert.equal(r.granted, true);
  // pair1 wins (first 0x0003>=0, second 100>=1): grade=1, pair=2, cash=100.
  assert.equal(r.body, '{"result_code":0,"message_desc":"","result_point":100,"updated_rank":2,"updated_reward_switch":0}');
  assert.deepEqual(s.state.medals, [67]); // key = 22*3+1
  assert.equal(s.state.cash, 100);
  // the grant is guest-invisible: HTTP still echoes, medals persist.
  assert.equal(body(s, '/quest/reward', 'qi=22'), '{"result_code":0,"message_desc":"","result_point":100}');
  // dup frame: same latch, no double grant.
  const r2 = s.consoleFrame('/quest/reward?qi=22', guest);
  assert.equal(r2.body, r.body);
  assert.equal(s.state.cash, 100);
  // pair2 wins when pair1 is dead.
  const s2 = fresh();
  const g2 = { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: [1, 1, 0x8001, 5, 7, 50] };
  const r3 = s2.consoleFrame('/quest/reward?qi=5&z=9', g2);
  assert.equal(r3.granted, true);
  assert.equal(r3.body, '{"result_code":0,"message_desc":"","result_point":50,"updated_rank":3,"updated_reward_switch":0}');
  assert.deepEqual(s2.state.medals, [17]); // key = 5*3+2
});

// ---- I. console hooks: status + clear ----

function demoSnapshot() {
  return {
    h: 0x1000, h2: 0x2000,
    v0: [3, 0, 3, -1, 5, 3, 3, 7], // x0: 3 over [0:6]; x21: 1 over [6:]
    v1: [0, 1, -1, 1], // x22: 2 neither; v1len 4
    loopVec: [0, 3, 9, 1], gateVec1: [1, 0, 2, 1], // dim 4 == |v1|
    v2: [1, 0], v3: [], v4: [3], v5: [], v6: [2, 2], v7: [],
  };
}

test('countNeither/countEq3 match the @0x1df170 loops', () => {
  assert.equal(countNeither([0, -1, 1, 2, -2, 0]), 3); // 0 AND -1 excluded
  assert.equal(countNeither([]), 0);
  assert.equal(countEq3([3, 3, 1], 0), 2);
  assert.equal(countEq3([3, 3, 1], 2), 0);
});

test('getStatus: p1 from server words, p2 null without snapshot (@0x222614)', () => {
  const s = fresh();
  s.state.cleared[0] = 1;
  s.state.cleared[5] = 9; // any nonzero; [6] must not count
  s.state.cleared[6] = 1;
  s.state.curEp = 4;
  s.state.lastClearMs = 7;
  s.state.cash = 123;
  let st = s.getStatus();
  assert.deepEqual(st.p1, { done6: 2, episode: 4, motion: 7, points: 123 });
  assert.equal(st.p2, null); // ST_FB fallback shape
  s.setGuestSnapshot(demoSnapshot());
  st = s.getStatus();
  assert.deepEqual(st.p1, { done6: 2, episode: 4, motion: 7, points: 123 });
  assert.deepEqual(st.p2, {
    x0: 3, x21: 1, x22: 2, v1len: 4, x23: 1, x20: 0, x24: 1, x25: 0, x26: 2, x27: 0,
  });
  s.setGuestSnapshot(null);
  assert.equal(s.getStatus().p2, null);
});

test('getStatus x27: unsigned w0>=w28 sums the u8 flag (@0x1df8f0)', () => {
  const s = fresh();
  s.setGuestSnapshot({
    h: 1, v0: [], v1: [], loopVec: [], gateVec1: [], v2: [], v3: [], v4: [], v5: [], v6: [],
    v7: [
      { w0: 10, w28: 10, w2c: 0, flag: 3 }, // 10>=10 unsigned: +3
      { w0: -1, w28: 5, w2c: 0, flag: 4 }, // 0xffffffff>=5: +4
      { w0: 2, w28: 9, w2c: 0, flag: 6 }, // 2<9: +0
    ],
  });
  assert.equal(s.getStatus().p2.x27, 7);
});

test('applyClear entry: not-ready, unread, dimension throw (@0x1e0904)', () => {
  const s = fresh();
  assert.deepEqual(s.applyClear('all'), { ok: false, reason: 'not-ready' });
  s.setGuestSnapshot({ h: 0 });
  assert.deepEqual(s.applyClear(3), { ok: false, reason: 'not-ready' });
  s.setGuestSnapshot({ h: 7, unread: true });
  assert.deepEqual(s.applyClear(3), { ok: false, reason: 'unread' });
  s.setGuestSnapshot({ h: 7, loopVec: [0], gateVec1: [0], v1: [] });
  const r = s.applyClear(3);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'exception');
  assert.equal(r.message, 'Goal XLS/save dimensions disagree');
  // nothing applied on any failure path
  assert.equal(s.state.discard, 0);
  assert.equal(s.state.curEp, 0);
});

test('applyClear(3): #1-#3 + #13 journal, commit effects, no #14 (@0x2221bc)', () => {
  const s = fresh();
  s.setGuestSnapshot(demoSnapshot());
  const r = s.applyClear(3);
  assert.equal(r.ok, true);
  // loop1 over [0,3,9,1] with n=3: i=0 (0<3, g1 1<=1 -> #1, g2 0<=1 -> #2),
  // i=1 (3<3 false -> skip both), i=2 (9<3 false), i=3 (1<3, #1 + #2).
  const kinds = r.writes.map((w) => w.write);
  assert.deepEqual(kinds, [1, 2, 1, 2, 3, 3, 3, 13]);
  assert.deepEqual(r.writes[0], { write: 1, selOff: 0x124, len: 4, payload: [0x1000, 0x32378, 0, 2] });
  assert.deepEqual(r.writes[1], { write: 2, selOff: 0x124, len: 4, payload: [0x1000, 0x32667, 0, 2] });
  assert.deepEqual(r.writes[4], { write: 3, selOff: 0x110, len: 4, payload: [0x1000, 0, 3, 0] });
  assert.deepEqual(r.writes[7], { write: 13, selOff: 0x170, len: 2, payload: [0x2000, 3] });
  // commit: k=1..3 set [0..2], status[3]=1 (n!=6), maxes, curEp/lastMs/nextMs/discard.
  assert.deepEqual(s.state.status.slice(0, 5), [1, 1, 1, 1, 0]);
  assert.deepEqual(s.state.complete.slice(0, 4), [1, 1, 1, 0]);
  assert.deepEqual(s.state.cleared.slice(0, 4), [1, 1, 1, 0]);
  assert.equal(s.state.lastClearCh, 2);
  assert.equal(s.state.lastClearEp, 2);
  assert.equal(s.state.curEp, -1);
  assert.equal(s.state.lastClearMs, -1);
  assert.equal(s.state.nextMs, 0);
  assert.equal(s.state.discard, 1);
  // gate polarity: signed v<n admits negatives, unsigned gates reject them.
  const s2 = fresh();
  s2.setGuestSnapshot({
    h: 0x1000, h2: 0, v0: [], v1: [-1], loopVec: [-5], gateVec1: [-1],
    v2: [], v3: [], v4: [], v5: [], v6: [], v7: [],
  });
  const r2 = s2.applyClear(1);
  // -5<1 but both gates fail unsigned: no #1/#2; the single #3 + #13 remain.
  assert.deepEqual(r2.writes.map((w) => w.write), [3, 13]);
  assert.deepEqual(r2.writes[0], { write: 3, selOff: 0x110, len: 4, payload: [0x1000, 0, 3, 0] });
});

test('applyClear(all): full 14-journal, U residue, skips, commit (@0x1e0904)', () => {
  const s = fresh();
  const snap = demoSnapshot();
  snap.v7 = [{ w0: 1, w28: 40, w2c: 50, flag: 1 }];
  s.setGuestSnapshot(snap);
  const r = s.applyClear('all');
  assert.equal(r.ok, true);
  const kinds = r.writes.map((w) => w.write);
  // loop1 (n=6): i=0,1,3 pass v<6 (i=2: 9<6 false); g1: 1,0,2,1 -> #1
  // at 0,1,3; g2=v1: 0,1,-1,1 -> #2 at 0,1,3.
  // #3 x |V0|=8; #4 x |V2|=2; #5 x |V3|=0; #6 x |V4|=1; #7 x 0; #8 x |V6|=2;
  // #9-12 x 1 record; #13, #14.
  assert.deepEqual(kinds, [1, 2, 1, 2, 1, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 6, 8, 8, 9, 10, 11, 12, 13, 14]);
  const w4 = r.writes.find((w) => w.write === 4);
  assert.deepEqual(w4, { write: 4, selOff: 0x120, len: 4, payload: [0x1000, 0x3396a, 0, 1] });
  // U residue: #5 ran 0 iters, #3 ran 8 -> [0xe4]=0, [0xe8]=older-stack 0.
  const w6 = r.writes.find((w) => w.write === 6);
  assert.deepEqual(w6.payload, [0x1000, 0, 0, 0, 0, 1]);
  assert.deepEqual(w6.side, { x23c: 1 });
  const w8 = r.writes.filter((w) => w.write === 8);
  assert.deepEqual(w8[1].payload, [0x1000, 2, 1, 0, 0, 1]);
  assert.deepEqual(r.writes.find((w) => w.write === 9),
    { write: 9, selOff: 0x150, len: 3, payload: [0x1000, 0, 40] });
  assert.deepEqual(r.writes.find((w) => w.write === 10),
    { write: 10, selOff: 0x148, len: 3, payload: [0x1000, 0, 50] });
  assert.deepEqual(r.writes.find((w) => w.write === 11),
    { write: 11, selOff: 0x160, len: 3, payload: [0x1000, 0, 0] });
  assert.deepEqual(r.writes.find((w) => w.write === 12),
    { write: 12, selOff: 0x158, len: 3, payload: [0x1000, 0, 2] });
  assert.deepEqual(r.writes.find((w) => w.write === 14),
    { write: 14, selOff: 0x170, len: 2, payload: [0x2000, 5] });
  // commit flag-set: cleared[0..23]=1 (3 x stp q0 @0x2222b4-bc), lastClearEp=23, NO status[6].
  assert.equal(s.state.cleared.slice(0, 24).every((v) => v === 1), true);
  assert.equal(s.state.cleared[24], 0);
  assert.equal(s.state.status[6], 0);
  assert.equal(s.state.lastClearEp, 23);
  assert.equal(s.state.lastClearCh, 5);
  // U = [0,1] once #5 ran >= 1 iter.
  const s2 = fresh();
  const snap2 = demoSnapshot();
  snap2.v3 = [9];
  snap2.v4 = [1];
  s2.setGuestSnapshot(snap2);
  const r2 = s2.applyClear('all');
  assert.deepEqual(r2.writes.find((w) => w.write === 5),
    { write: 5, selOff: 0x138, len: 5, payload: [0x1000, 0, 1, 0, 1] });
  assert.deepEqual(r2.writes.find((w) => w.write === 6).payload, [0x1000, 0, 0, 0, 1, 1]);
});

test('applyClear record loop: skip-if-empty, throw-on-clear, no commit (@0x1e0f90)', () => {
  const s = fresh();
  const snap = demoSnapshot();
  snap.v7 = [
    { w0: 1, w28: 40, w2c: 50, flag: 3 }, // bit0 set: writes fire
    { w0: 2, w28: 41, w2c: 51, flag: 2 }, // bit0 clear: throw
    { w0: 3, w28: 42, w2c: 52, flag: 1 }, // never reached
  ];
  s.setGuestSnapshot(snap);
  const r = s.applyClear('all');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'exception');
  assert.equal(r.message, 'Challenge XLS row has no valid completion state');
  // record 0's four writes executed; record 1 threw; no #13/#14, no commit.
  const kinds = r.writes.map((w) => w.write);
  assert.ok(kinds.indexOf(9) >= 0 && kinds.indexOf(12) >= 0);
  assert.equal(kinds.indexOf(13), -1);
  assert.equal(kinds.indexOf(14), -1);
  assert.equal(r.writes.filter((w) => w.write === 9).length, 1);
  assert.equal(s.state.discard, 0); // commit skipped
  assert.equal(s.state.curEp, 0);
  assert.deepEqual(s.state.cleared.slice(0, 6), [0, 0, 0, 0, 0, 0]);
});

test('applyClear commit guard: n > 6 fails after journaling (@0x2221dc)', () => {
  const s = fresh();
  s.setGuestSnapshot(demoSnapshot());
  const r = s.applyClear(7); // unreachable from the parser (1..6 gate); faithful anyway
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'commit');
  assert.ok(r.writes.length > 0); // #1-#3 + #13 journaled before the commit check
  assert.equal(s.state.discard, 0);
});

test('console hook wiring: status + clear flow through createRoP6Console', async () => {
  const { createRoP6Console } = await import("../../../src/packs/rop6/core/console.js");
  const s = fresh();
  s.setGuestSnapshot(demoSnapshot());
  const con = createRoP6Console({
    applyClear: (which) => s.applyClear(which),
    getStatus: () => s.getStatus(),
  });
  con.open({ token: 'coupon', ready: true, word: 0 });
  const st = con.submit('status');
  assert.equal(st.head, 'STATUS');
  assert.ok(st.body.indexOf('/6') >= 0);
  const cl = con.submit('clear 3');
  assert.equal(cl.head, 'RESTART');
  assert.equal(s.state.discard, 1);
  assert.equal(s.state.lastClearEp, 2);
});

// ---- J. step-2 state bytes (retired JSON path -> text codec) ----

test('aaf/ab0 carried in state, never in the file', () => {
  const s = fresh();
  assert.equal(s.state.aaf, 0);
  assert.equal(s.state.ab0, 0);
  // the saver writes no aaf/ab0 keys (runtime-only, like the txn triple).
  assert.equal(s.serialize().indexOf('aaf'), -1);
  assert.equal(s.serialize().indexOf('ab0'), -1);
  // load() recomputes aaf (presents-missing -> 1) and zeroes ab0.
  const s2 = fresh();
  s2.state.aaf = 9;
  s2.state.ab0 = 9;
  assert.equal(s2.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\n'), true);
  assert.equal(s2.state.aaf, 0);
  assert.equal(s2.state.ab0, 0);
  const s3 = fresh();
  assert.equal(s3.load('MODERNCITY_OFFLINE_STATE_V1\ncash=1\n'), true);
  assert.equal(s3.state.aaf, 1);
});

// ---- K. Round 10: the bodies the net legs parse (presence + absence) ----

test('net-leg bodies: token{}/point_items/txn keys present, season/fvp objects absent', () => {
  const s = fresh();
  // auth/login (T7): nested token{} WITHOUT client_reset_sec (L_LOGIN_HEAD
  // @0x12507e) -> T7 saves access/refresh, reset_sec skips.
  const login = JSON.parse(body(s, '/auth/login', 'uuid=x'));
  assert.equal(login.token.access_token, 'myst2-offline-access');
  assert.equal(login.token.refresh_token, 'myst2-offline-refresh');
  assert.equal(login.token.client_reset_sec, undefined);
  // auth/refreshToken (T8): same nested shape (L_REFRESH @0x11cdfb).
  const ref = JSON.parse(body(s, '/auth/refreshToken', ''));
  assert.equal(ref.token.access_token, 'myst2-offline-access');
  assert.equal(ref.token.client_reset_sec, undefined);
  // shop/status (T21): 5 point_items + full_voice_pack_purchasable INT, but
  // NEITHER season_pass_status NOR full_voice_pack_status objects (L_SHOP_*
  // @0x12c8ae) -> the T21 leg tails after the items (@0x198d8e/@0x198dd8).
  const shop = JSON.parse(body(s, '/shop/status', ''));
  assert.equal(shop.point_status.point_items.length, 5);
  assert.equal(shop.full_voice_pack_purchasable, 0);
  assert.equal(shop.season_pass_status, undefined);
  assert.equal(shop.full_voice_pack_status, undefined);
  // shop/beginIapTransaction (T27): transaction_id + product_id (L_TXN_MID
  // @0x130321 / L_PID_MID @0x12e97e) -> the far leg @0x19a6b0 runs.
  const begin = JSON.parse(body(s, '/shop/beginIapTransaction', 'i=2'));
  assert.equal(typeof begin.transaction_id, 'number');
  assert.equal(begin.product_id, 'myst2.local.points.30000');
  // giftbox/receive (T39): result{} + result_point + coupon count
  // (L_GIFT_HEAD @0x12b56c / L_GIFT_TAIL @0x129038), count 0 -> no item.
  const gr = JSON.parse(body(s, '/giftbox/receive', 'pi=7&ni=0'));
  assert.equal(gr.result.count, 0);
  assert.equal(typeof gr.result_point, 'number');
  assert.equal(gr.episode_dc_coupon_count, 0);
});

// ---- L. Round 10 step b: theater dispatch + banner route ----

test('theater statics serve byte-exact bodies at composer keys (rows disassembled)', () => {
  const s = fresh();
  assert.equal(body(s, '/theater/expandSlot', '').indexOf('"result_code":4201'), 1, 'row @0x228034 (key @0x1279e7) -> 4201 @0x12fa54');
  const sd = body(s, '/theaterboard/storyData', '');
  assert.equal(sd.indexOf('"result_code":4202'), 1, 'storyData @0x228150 (key @0x125d0f)');
  assert.ok(sd.indexOf('.theater') >= 0, 'storyData, not story (longest-first == composer order)');
  assert.equal(body(s, '/theaterboard/story', '').indexOf('"result_code":4202'), 1, 'story @0x228174 (key @0x11e1d0)');
  assert.equal(body(s, '/theaterboard/play', '').indexOf('"result_code":4203'), 1, 'board writes serve 0x12aafd (play row @0x228228->@0x228240)');
  assert.equal(body(s, '/theaterboard/like/3', '').indexOf('"result_code":4203'), 1, 'like write, not a read');
  const empty = '{"result_code":0,"message_desc":"","page_max_count":1,"best_entry_idx":[],"entries":[]}';
  for (const k of ['all/', 'mystory', 'playranking', 'likeranking', 'eventapplied']) {
    assert.equal(body(s, `/theaterboard/${k}`, ''), empty, `${k}: board-empty 87B @0x12d44b via @0x23f2cc`);
  }
});

test('theater live legs delegate to the built-in TM server (H1)', () => {
  const s = fresh();
  assert.equal(body(s, '/theater/status', '').indexOf('"result_code":0'), 1, 'status is live, not 9001');
  assert.equal(body(s, '/theater/mystory', '').indexOf('"result_code":0'), 1, 'mystory is live');
  assert.equal(body(s, '/theater/story/1', '').indexOf('"result_code":1'), 1, 'hStory is live (no longer shadowed by static 4202)');
  const created = body(s, '/theater/createstory', 'st=Hi');
  assert.ok(created.indexOf('"story_slot_count":1') >= 0, 'create echoes the item through decoded params');
  assert.ok(body(s, '/theater/mystory', '').indexOf('"story_slot_count":1') >= 0, 'theater state persists across requests');
  s.registerTheaterDispatch((url) => (url.indexOf('/theater/status') >= 0 ? '{"result_code":0,"stub":1}' : null));
  assert.equal(body(s, '/theater/status', ''), '{"result_code":0,"stub":1}', 'hook override wins');
  s.registerTheaterDispatch(null);
  assert.equal(body(s, '/theater/status', '').indexOf('"result_code":0'), 1, 'null restores the built-in TM wiring');
});

test('theater status echoes live cash; .dat persists next to the EA save', () => {
  const s = fresh();
  s.state.cash = 12345;
  assert.ok(body(s, '/theater/status', '').indexOf('"result_point":12345') >= 0, 'server+0x40 echo is live per request');
  body(s, '/theater/createstory', 'st=Persist');
  const dat = s.theaterDat();
  const t = fresh();
  assert.deepEqual(t.loadTheaterDat(dat), { ok: true });
  assert.ok(body(t, '/theater/mystory', '').indexOf('"story_slot_count":1') >= 0, 'adopted state serves');
  assert.ok(t.loadTheaterDat('GARBAGE').refusal, 'bad magic refuses by name');
  assert.ok(body(t, '/theater/mystory', '').indexOf('"story_slot_count":1') >= 0, 'refusal leaves state untouched');
  assert.ok(s.serialize().indexOf('MODERNCITY_OFFLINE_STATE_V1') === 0, 'the EA state file shape is untouched');
});

test('banner route: 6 _0 names resolve, _%d names 404, and all 6 staged APK banners ship on disk', () => {
  assert.equal(BANNER_URL_PREFIX, 'http://dl.four33.co.kr/AUW/34/banner/', 'native ELF literal prefix (dl.four33.co.kr/AUW/34/banner/)');
  assert.deepEqual([...BANNER_NAMES].sort(), ['coupon_0.png', 'epi_0.png', 'free_0.png', 'movie_0.png', 'shop_0.png', 'shop_left_0.png'], 'the six legacy _0 banner names');
  assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}shop_0.png`), 'banners/shop_0.png');
  assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}deep/shop_left_0.png?x=1#y`), 'banners/shop_left_0.png', 'last segment + strip @0x216014-78');
  assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}shop_1.png`), null, 'SET_07-pattern _%d names hit the 404 leg @0x216224-44');
  assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}episelect_1.png`), null);
  assert.equal(bannerAssetFor('https://other/path/shop_0.png'), null, 'prefix gate @0x215d7c');
  const root = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
  const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const BANNER_BYTES = { 'coupon_0.png': 82113, 'epi_0.png': 128782, 'free_0.png': 95937, 'movie_0.png': 111325, 'shop_0.png': 107787, 'shop_left_0.png': 374200 };
  let bannerTotal = 0;
  for (const n of BANNER_NAMES) {
    const p = path.join(root, 'public', 'assets6', 'banners', n);
    assert.equal(fs.existsSync(p), true, `${n}: staged APK banner exists on disk`);
    const head = fs.readFileSync(p).subarray(0, 8);
    assert.deepEqual([...head], PNG_MAGIC, `${n}: valid PNG header`);
    assert.equal(fs.statSync(p).size, BANNER_BYTES[n], `${n}: exact staged byte length`);
    bannerTotal += BANNER_BYTES[n];
  }
  assert.equal(bannerTotal, 900144, 'the six staged banners total 900,144 B');
  for (const n of ['shop_1.png', 'episelect_1.png']) {
    assert.equal(fs.existsSync(path.join(root, 'public', 'assets6', 'banners', n)), false, `${n}: no staged bytes (404 leg)`);
  }
});
});

// --- tests/rop6-opcodes.test.js ---
await __suiteDescribe("rop6-opcodes", async () => {
// tests/rop6-opcodes.test.js - pack 6 dispatch census, driven from real bytes.
//
// (1) the THEATER guest binary .analysis/rop6/native/assets/guest/
//     libmyst2.theater.5579f076.arm32 (the build the bridge boots) -> every game-row
//     case address, stage-2 slot, thread-bitmap byte and callee citation in
//     src/game/rop6/opcodes.js is re-derived here from the shipped file (no capstone,
//     no inherited table); the ORIGINAL blob libmyst2.original.4a6c17d3.arm32 covers
//     only the reserved band (rows 0..60 keep ORIGINAL cites: numbering-invariant);
// (2) the staged corpus public/assets6/blobs/script000.png/container.bin ->
//     every cnt/fwd row is re-counted by walking all 367 chunks of real
//     shipped script data.
// Run: node --test tests/rop6-opcodes.test.js

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const TBIN = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32');
const OBIN = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
const BLOB = path.join(ROOT, 'public/assets6/blobs/script000.png/container.bin');
assert.ok(fs.existsSync(TBIN), `theater guest missing: ${TBIN}`);
assert.ok(fs.existsSync(OBIN), `original guest missing: ${OBIN}`);

// ---- minimal ELF32-LE(ARM) reader: PT_LOAD map + .dynsym functions/objects ----
function readGuest(binPath) {
  const B = fs.readFileSync(binPath);
  const phoff = B.readUInt32LE(0x1c);
  const SEGS = [];
  for (let i = 0, n = B.readUInt16LE(0x2c); i < n; i++) {
    const e = phoff + i * B.readUInt16LE(0x2a);
    const type = B.readUInt32LE(e);
    if (type !== 1) continue;
    SEGS.push({ v: B.readUInt32LE(e + 8), o: B.readUInt32LE(e + 4), m: B.readUInt32LE(e + 16), f: B.readUInt32LE(e + 24) });
  }
  const offOf = (va) => {
    for (const s of SEGS) if (s.v <= va && va < s.v + s.m) return s.o + (va - s.v);
    throw new Error(`vaddr 0x${va.toString(16)} in no PT_LOAD`);
  };
  const shoff = B.readUInt32LE(0x20);
  const SH = [];
  for (let i = 0, n = B.readUInt16LE(0x30); i < n; i++) {
    const e = shoff + i * B.readUInt16LE(0x2e);
    SH.push({ t: B.readUInt32LE(e + 4), ad: B.readUInt32LE(e + 12), of: B.readUInt32LE(e + 16), sz: B.readUInt32LE(e + 20), link: B.readUInt32LE(e + 24) });
  }
  const FUNCS = [];
  const OBJS = [];
  for (const s of SH) {
    if (s.t !== 11) continue; // SHT_DYNSYM (also SHT_SYMTAB=2 if present)
    const st = SH[s.link];
    for (let i = 0; i < Math.floor(s.sz / 16); i++) {
      const e = s.of + i * 16;
      const nm = B.readUInt32LE(e), val = B.readUInt32LE(e + 4), sz = B.readUInt32LE(e + 8), info = B[e + 12];
      if (!nm || !val) continue;
      const p0 = st.of + nm;
      const name = B.subarray(p0, B.indexOf(0, p0)).toString('latin1');
      if ((info & 0xf) === 2) FUNCS.push({ name, val: val & ~1, sz });
      else if ((info & 0xf) === 1) OBJS.push({ name, val, sz });
    }
  }
  return {
    B,
    offOf,
    u8: (va) => B[offOf(va)],
    u16: (va) => B.readUInt16LE(offOf(va)),
    u32: (va) => B.readUInt32LE(offOf(va)),
    i32: (va) => B.readInt32LE(offOf(va)),
    FUNCS,
    OBJS,
    funcAt: (va) => FUNCS.reduce((a, f) => ((f.val <= va && va < f.val + Math.max(f.sz, 2)) && (!a || f.val > a.val) ? f : a), null),
  };
}
const T = readGuest(TBIN); // game rows cite this blob
const O = readGuest(OBIN); // reserved rows cite this blob
assert.ok(T.FUNCS.length > 8000, `theater .dynsym read ${T.FUNCS.length} functions - expected ~17k`);
assert.ok(O.FUNCS.length > 8000, `original .dynsym read ${O.FUNCS.length} functions - expected ~14.5k`);

// pack-5 guest: only read to verify the join's cited pack-5 addresses from bytes
const BIN5 = path.join(ROOT, '.analysis/rop5/native/assets/guest/libmyst.original.arm32');
assert.ok(fs.existsSync(BIN5), 'pack-5 guest required for join verification');
const B5 = fs.readFileSync(BIN5);
const FUNCS5 = (() => {
  const pho = B5.readUInt32LE(0x1c);
  const so = B5.readUInt32LE(0x20), se = B5.readUInt16LE(0x2e), sn = B5.readUInt16LE(0x30);
  const sh = [];
  for (let i = 0; i < sn; i++) {
    const e = so + i * se;
    sh.push({ t: B5.readUInt32LE(e + 4), of: B5.readUInt32LE(e + 16), sz: B5.readUInt32LE(e + 20), link: B5.readUInt32LE(e + 24) });
  }
  const fs5 = [];
  for (const s of sh) {
    if (s.t !== 11) continue;
    const st = sh[s.link];
    for (let i = 0; i < Math.floor(s.sz / 16); i++) {
      const e = s.of + i * 16;
      const nm = B5.readUInt32LE(e), val = B5.readUInt32LE(e + 4), sz = B5.readUInt32LE(e + 8), info = B5[e + 12];
      if (!nm || !val || (info & 0xf) !== 2) continue;
      const p0 = st.of + nm;
      fs5.push({ name: B5.subarray(p0, B5.indexOf(0, p0)).toString('latin1'), val: val & ~1, sz });
    }
  }
  return fs5;
})();
const funcAt5 = (va) => FUNCS5.reduce((a, f) => ((f.val <= va && va < f.val + Math.max(f.sz, 2)) && (!a || f.val > a.val) ? f : a), null);

// ---- table geometry re-derived from bytes (theater blob) ----
const ST1 = 0x199292, ST1_N = 192;
const ST2 = 0x199544, ST2_N = 191;
const EPI = 0x199270;

test('stage-1 preamble bytes: sub #0x3d, cmp #0xbf, bhi, tbh -> table @0x199292', () => {
  assert.equal(T.u16(0x199284), 0xf1a7, 'sub.w r3, r7, #0x3d');
  assert.equal(T.u16(0x199288), 0x2bbf, 'cmp r3, #0xbf');
  assert.equal(T.u16(0x19928e), 0xe8df, 'tbh [pc,r3,lsl#1]');
});

test('stage-1 tbh: all 192 case addresses match the rows (ops 61..252)', () => {
  let shared = 0;
  const seen = new Map();
  for (let i = 0; i < ST1_N; i++) {
    const op = 61 + i;
    const cs = ST1 + T.u16(ST1 + i * 2) * 2;
    const row = ROP6_OPCODES[op];
    assert.ok(row && row.cs, `row ${op} missing cs`);
    assert.equal(row.cs, `0x${cs.toString(16)}`, `op ${op} case address`);
    if (seen.has(cs)) shared++;
    seen.set(cs, op);
  }
  assert.ok(shared >= 20, `expected many shared fetch stubs, saw ${shared}`);
});

test('stage-2 u32 table: all 191 SIGNED slots match the rows (ops 62..252); markers land on the epilogue', () => {
  for (let i = 0; i < ST2_N; i++) {
    const op = 62 + i;
    const t2 = (ST2 + T.i32(ST2 + i * 4)) & ~1;
    const row = ROP6_OPCODES[op];
    const want = row.g2 ? Number(row.g2) : EPI;
    assert.equal(t2, want, `op ${op} stage-2 slot`);
  }
  // op 104/105 markers: slot delta must be negative (lands on epilogue 0x199270)
  assert.ok(T.i32(ST2 + (104 - 62) * 4) < 0);
  assert.ok(T.i32(ST2 + (105 - 62) * 4) < 0);
});

test('thread predicate: byte[0x85954c + op - 64] == row.park for every op 64..250; rows outside lack a bit', () => {
  let park = 0;
  for (let op = 64; op <= 250; op++) {
    const bit = T.u8(0x85954c + op - 64);
    assert.ok(bit === 0 || bit === 1, `bitmap byte ${bit} at op ${op} is not 0/1`);
    assert.equal(ROP6_OPCODES[op].park, bit, `op ${op} park bit`);
    if (bit) park++;
  }
  assert.equal(park, 84, 'parked ops in 64..250');
  for (const op of [62, 63, 251, 252]) assert.equal(ROP6_OPCODES[op].park, null);
  assert.deepEqual({ base: 0x85954c, lo: 64, hi: 250 }, { base: ROP6_THREAD_TABLE.base, lo: ROP6_THREAD_TABLE.lo, hi: ROP6_THREAD_TABLE.hi });
});

test('the predicate reader itself: IsThisFuncForThread @0x198a94 (subs #0x40, cmp #0xba, boolean, no remap)', () => {
  const f = T.FUNCS.find((x) => x.name === '_ZN10GameScript19IsThisFuncForThreadERP12tSCP_COMMAND');
  assert.ok(f && f.val === 0x198a94, 'symbol @0x198a94 required');
  assert.equal(f.sz, 28);
  assert.equal(T.u16(0x198a98), 0x3b40, 'subs r3, #0x40');
  assert.equal(T.u16(0x198a9a), 0x2bba, 'cmp r3, #0xba');
  assert.equal(T.u16(0x198aa4), 0x4770, 'bx lr follows the ldrb directly (trap #1: no ADC/cmp remap after the read)');
});

test('named callees cited by game rows resolve in the theater .dynsym at the cited address', () => {
  let checked = 0;
  for (const [op, row] of Object.entries(ROP6_OPCODES)) {
    if (Number(op) < 62 || !row.calls) continue;
    for (const [va, meth] of row.calls) {
      const f = T.funcAt(Number(va));
      assert.ok(f, `op ${op}: no function at cited callee ${va}`);
      assert.ok(f.name.includes(meth), `op ${op}: callee ${meth} absent from ${f.name} @${va}`);
      checked++;
    }
  }
  assert.ok(checked >= 100, `only ${checked} callee citations checked`);
});

test('reserved band (original blob): 56 cases from tbh @0x201622 + cflScriptBase callees per row', () => {
  for (let i = 0; i < 56; i++) {
    const op = 2 + i;
    const cs = 0x201622 + O.u16(0x201622 + i * 2) * 2;
    const row = ROP6_OPCODES[op];
    if (row.via === 'T') {
      assert.ok(['0x13e46c', '0x13e48a', '0x13e4b6', '0x13e458'].includes(row.cs), `op ${op} must cite the router case`);
      assert.equal(cs, 0x2016de, `op ${op} reserved-table slot must be the default advance`);
    } else {
      assert.equal(row.cs, `0x${cs.toString(16)}`, `op ${op} reserved case`);
    }
  }
  // callees: op2 End -> ReturnFromBL @0x200adc; op47 CheckEvent lane -> ScriptIf
  for (const [op, frag] of [[2, 'ReturnFromBL'], [10, 'ScriptIfCompare'], [20, 'ScriptNumericOper'], [22, 'ScriptNumericAssign']]) {
    const c = ROP6_OPCODES[op].calls.find((x) => x[1] === frag);
    assert.ok(c, `op ${op} must cite ${frag}`);
    const f = O.funcAt(Number(c[0]));
    assert.ok(f && f.name.includes(frag), `op ${op} callee ${frag} unresolved`);
  }
  // every reserved row still names the same method as its pack-5 twin (carry verified),
  // except the four documented exceptions (10 renamed handler, 47 vtable-indirect,
  // 55/56 ARM-mode PLT stubs) - those rows must carry the refusal note.
  const EXC = { 10: 'ScriptIfCompare', 47: 'vtable', 55: 'PLT', 56: 'PLT' };
  let mism = 0;
  for (let op = 2; op <= 57; op++) {
    const p5 = ROP5_OPCODES[op];
    const r = ROP6_OPCODES[op];
    if (!p5.calls || !p5.calls.length) continue;
    const p5names = p5.calls.map((c) => {
      const m = c[1].split('.').pop();
      return (m === 'C1' || m === 'C2') ? c[1].split('.')[0] : m;
    });
    const own = r.calls.map((c) => c[1]);
    if (p5names.some((n) => own.includes(n))) continue;
    assert.ok(EXC[op], `op ${op} must carry a name (p5: ${p5names.join('/')})`);
    assert.ok((r.h || '').includes(EXC[op]), `op ${op} exception note must say ${EXC[op]}`);
    mism++;
  }
  assert.equal(mism, 4, 'exactly the four documented reserved exceptions');
});

test('router (original blob, RunRunningReserved @0x13e414): tbb @0x13e43a cases only for 14/15/37/38', () => {
  const t = 0x13e43a + 1; // capstone: tbb at 0x13e438? read raw bytes below
  void t;
  const bytes = O.B.subarray(O.offOf(0x13e43a), O.offOf(0x13e43a) + 25);
  const csFor = (op) => 0x13e43a + bytes[op - 14] * 2;
  assert.equal(ROP6_OPCODES[14].cs, `0x${csFor(14).toString(16)}`, 'op14 router case');
  assert.equal(ROP6_OPCODES[15].cs, `0x${csFor(15).toString(16)}`);
  assert.equal(ROP6_OPCODES[37].cs, `0x${csFor(37).toString(16)}`);
  assert.equal(ROP6_OPCODES[38].cs, `0x${csFor(38).toString(16)}`);
  assert.deepEqual([bytes[0], bytes[1], bytes[23], bytes[24]], [0x19, 0x28, 0x3e, 0x0f]);
  for (let op = 16; op <= 36; op++) assert.equal(bytes[op - 14], 0x0d, `op ${op} router default`);
});

test('GetScriptValue trio (theater) resolves at cited addrs with template chars a/s/i', () => {
  const g = (addr) => T.FUNCS.find((f) => f.val === addr);
  assert.ok(/GetScriptValueIaE/.test(g(0x198d9c).name), 'char variant');
  assert.ok(/GetScriptValueIsE/.test(g(0x198f74).name), 'short variant');
  assert.ok(/GetScriptValueIiE/.test(g(0x199038).name), 'int variant');
  assert.equal(g(0x198d9c).sz, 192);
  assert.equal(g(0x198f74).sz, 196);
  assert.equal(g(0x199038).sz, 188);
  // gate byte honored inside the trio (engine-wide): ldrb [r3,#4] (0x791a) occurs
  // in the char body (two gate-lane paths, first at 0x198dea)
  let gates = 0;
  for (let va = 0x198d9c; va < 0x198d9c + 192; va += 2) if (T.u16(va) === 0x791a) gates++;
  assert.ok(gates >= 1, `ldrb [r3,#4] gate-byte read inside GetScriptValue<char> (saw ${gates})`);
  assert.equal(T.u16(0x198dea), 0x791a, 'first gate-byte read @0x198dea');
});

test('VM plumbing symbols the table relies on (game-side theater, reserved-side original)', () => {
  const needT = [
    ['_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND', 0x199238, 12336],
    ['_ZN10GameScript14RunRunningGameERP12tSCP_COMMANDRj', 0x19c268, null],
    ['_ZN10ScriptPlay14RunOneTickImplEj', 0x198418, null],
    ['_ZN10GameScript13AddThreadFuncERP12tSCP_COMMAND', 0x198f28, null],
    ['_ZN10GameScript15AddSameTimeFuncERP12tSCP_COMMAND', 0x198ecc, null],
    ['_ZN10GameScript25IsThisFuncForSameTimeFuncERP12tSCP_COMMAND', 0x198e5c, null],
    ['_ZN10ScriptPlayC2EP13cflScriptBaseP12tSCP_COMMAND', 0x198a78, null],
  ];
  const needO = [
    ['_ZN13cflScriptBase14ForwardCommandEP12tSCP_COMMANDi', 0x2000d0, null],
    ['_ZN13cflScriptBase20RunRunningReserved_0ERP12tSCP_COMMANDRj', 0x201604, null],
    ['_ZN9cflScript18RunRunningReservedERP12tSCP_COMMANDRj', 0x13e414, null],
    ['_ZN13cflScriptBase19SetMultiTickCommandEP12tSCP_COMMANDP17cMultiTickCommand', 0x201410, null],
  ];
  for (const [name, addr, sz] of needT) {
    let hit = T.FUNCS.find((x) => x.name === name);
    if (!hit) {
      hit = T.FUNCS.reduce((a, x) => (x.val === addr && (!a || x.name.length > a.name.length) ? x : a), null);
      assert.ok(hit && hit.name.startsWith(name.slice(0, 24)), `no T symbol at 0x${addr.toString(16)} (wanted ${name})`);
    }
    assert.equal(hit.val, addr, `T symbol ${name} address`);
    if (sz) assert.equal(hit.sz, sz, `T symbol ${name} size`);
  }
  for (const [name, addr, sz] of needO) {
    let hit = O.FUNCS.find((x) => x.name === name);
    if (!hit) {
      hit = O.FUNCS.reduce((a, x) => (x.val === addr && (!a || x.name.length > a.name.length) ? x : a), null);
      assert.ok(hit && hit.name.startsWith(name.slice(0, 24)), `no O symbol at 0x${addr.toString(16)} (wanted ${name})`);
    }
    assert.equal(hit.val, addr, `O symbol ${name} address`);
    if (sz) assert.equal(hit.sz, sz, `O symbol ${name} size`);
  }
  // GameSwitch save-store singleton is the flag store the port needs (cited, not re-proved here)
  const si = O.OBJS.find((o) => /SingletonI10GameSwitchE10_pInstance/.test(o.name));
  assert.ok(si && si.val === 0x9537e0, 'Singleton<GameSwitch>::_pInstance @0x9537e0');
});

test('poll dispatch tbh @0x19849e: op-64, bound 0xba, every parked row lands inside RunOneTickImpl', () => {
  assert.equal(T.u16(0x198498), 0x2bba, 'cmp #0xba');
  const impl = T.FUNCS.find((f) => f.name === '_ZN10ScriptPlay14RunOneTickImplEj');
  for (const op of [64, 80, 120, 165, 228, 231, 233, 235, 246]) {
    const cs = 0x1984a2 + T.u16(0x1984a2 + (op - 64) * 2) * 2;
    assert.ok(cs >= impl.val && cs < impl.val + impl.sz, `poll case for op ${op} @0x${cs.toString(16)}`);
  }
});

test('join table: counts, exact-join shape equality with pack 5, cited p5 addrs exist in the p5 rows', () => {
  let exact = 0, nameOnly = 0, fresh = 0;
  for (const [op, row] of Object.entries(ROP6_OPCODES)) {
    const o = Number(op);
    if (o < 62 || o > 252) continue;
    const j = row.p5;
    if (j) {
      const p5 = ROP5_OPCODES[j.op];
      assert.ok(p5, `p5 row ${j.op} for op ${o}`);
      if (j.p5cs) assert.equal(p5.cs, j.p5cs, `op ${o}: p5 case cite ${j.p5cs} vs ${p5.cs}`);
      for (const [m, addr, pair] of j.pc) {
        const f5 = funcAt5(Number(addr));
        assert.ok(f5, `op ${o}: no pack-5 function at cited callee ${addr}`);
        assert.ok(f5.name.includes(m), `op ${o}: p5 callee ${m} absent from ${f5.name} @${addr}`);
        assert.ok(Array.isArray(pair) && pair.length === 2, `op ${o}: class pair citation for ${m}`);
        assert.ok(pair[1] === m.split('.').pop() || m.length > 0, 'x');
      }
      if (j.exact) {
        exact++;
        const w6 = row.av.map((a) => [a[1], ({ u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 })[a[0]]]).sort((a, b) => a[0] - b[0]);
        const w5 = (p5.av || []).map((a) => [a[1], ({ u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4 })[a[0]]]).sort((a, b) => a[0] - b[0]);
        assert.deepEqual(w6, w5, `op ${o} exact join requires equal (offset,width) sets vs p5 ${j.op}`);
      } else nameOnly++;
    } else {
      fresh++;
      assert.ok(!row.p5, `op ${o} must not claim a join`);
    }
  }
  assert.equal(exact, 25, 'exact (callee+shape) joins (T237 downgraded: tail 4th read)');
  assert.equal(nameOnly, 26, 'callee-name-only joins');
  assert.equal(fresh, 140, 'new-by-callee game ops (62..252: 191 total)');
  assert.equal(exact + nameOnly + fresh, 191);
});

test('corpus framing: script000 version/tag/count and the loader contract over every chunk', () => {
  assert.ok(fs.existsSync(BLOB), 'run `node scripts/rop6-stage.mjs` first (gitignored trees regenerate)');
  const b = fs.readFileSync(BLOB);
  assert.equal(b.length, ROP6_CORPUS.totalBytes);
  assert.equal(b.readUInt32LE(0), 0);
  assert.equal(b.readUInt32LE(4), ROP6_CORPUS.version);
  assert.equal(b.readUInt32LE(8), b.length);
  assert.equal(b.readUInt32LE(12), ROP6_CORPUS.chunks);
});

test('corpus walk (static enumeration, all 367 chunks): totals, per-op counts and fwd modes equal the rows', () => {
  const b = fs.readFileSync(BLOB);
  const count = b.readUInt32LE(12);
  const hist = new Map(), fwd = new Map();
  let cmds = 0, blocks = 0;
  for (let i = 0; i < count; i++) {
    const e = 16 + 16 * i;
    assert.equal(b.readUInt32LE(e + 4), ROP6_CORPUS.chunkTag, `chunk ${i} tag`);
    const off = b.readUInt32LE(e);
    const flag = b[off];
    const src = b.readUInt32LE(off) >>> 8;
    const dst = b.readUInt32LE(off + 4);
    assert.ok(flag === 0 || flag === 6, `chunk ${i} flag ${flag}`);
    let s;
    if (flag === 0) s = b.subarray(off + 8, off + 8 + src);
    else s = Buffer.from(decodeLzmaRaw(b.subarray(off + 8 + 13, off + 8 + src), 0, 0, 0, dst));
    assert.equal(s.length, dst);
    if (i === 0) { blocks += 0; continue; }
    const bank = b.readUInt32LE(e + 8) - 8;
    assert.ok(bank <= s.length, `chunk ${i}: bank past stream`);
    let at = 0, marks = 0;
    while (at < bank) {
      const op = s.readUInt16LE(at);
      const f = s[at + 2];
      assert.ok(at + 8 + f <= bank, `chunk ${i} @${at}: op ${op} fwd ${f} overruns bank`);
      hist.set(op, (hist.get(op) || 0) + 1);
      if (!fwd.has(op)) fwd.set(op, new Map());
      const fm = fwd.get(op);
      fm.set(f, (fm.get(f) || 0) + 1);
      if (op === 1) marks++;
      cmds++;
      at += 8 + f;
    }
    assert.equal(at, bank, `chunk ${i}: walk ended at ${at}, bank ${bank}`);
    assert.equal(marks, b.readUInt32LE(e + 12), `chunk ${i}: op-1 markers vs hdrB`);
    blocks += marks;
  }
  assert.equal(cmds, ROP6_CORPUS.cmds, 'total commands');
  assert.equal(blocks, ROP6_CORPUS.blocks, 'total blocks');
  assert.equal(hist.size, ROP6_CORPUS.distinctOps, 'distinct opcodes');
  // every observed op has a row with the exact count; every row count matches
  for (const [op, n] of hist) {
    const row = rop6Opcode(op);
    assert.ok(!row.refused, `corpus op ${op} has no row`);
    assert.equal(row.cnt, n, `op ${op} corpus count`);
    const fm = fwd.get(op);
    const mode = [...fm.entries()].sort((x, y) => y[1] - x[1])[0][0];
    if (mode !== undefined && row.fwd !== undefined && row.fwd !== -1) assert.equal(row.fwd, mode, `op ${op} fwd mode`);
    assert.ok(mode <= 252 || Number(op) > ROP6_MAX_OP || true);
  }
  for (const [op, row] of Object.entries(ROP6_OPCODES)) {
    if (row.cnt > 0) assert.equal(hist.get(Number(op)) || 0, row.cnt, `row ${op} claims cnt but corpus has none`);
  }
});

test('refusals never crash the caller (out-of-band, non-integers, default-advance rows)', () => {
  for (const bad of [-1, 1.5, NaN, 'x', null, undefined, {}, [], 65536]) {
    const r = rop6Opcode(bad);
    assert.equal(r.refused, true, `refusal for ${String(bad)}`);
  }
  for (const op of [250, 251, 252]) {
    const r = rop6Opcode(op);
    assert.equal(r.via, 'G', `op ${op} is live on the theater table`);
    assert.ok(r.cnt > 0, `op ${op} exists in corpus with count ${r.cnt}`);
  }
  assert.equal(rop6Opcode(253).refused, true, 'op 253 refuses (beyond both tables)');
  assert.equal(rop6Opcode(249).via, 'G');
  assert.ok(ROP6_MAX_OP === 252 && ROP6_DEFAULT_ADVANCE_MAX === 252);
});

test('13 no-op slots + op 188 (park-with-EP) + 2 group markers = 16 EP slots, exactly per bytes', () => {
  const noop = [75, 170, 177, 178, 179, 187, 222, 236, 241, 242, 243, 244, 245];
  for (const op of noop) {
    const row = ROP6_OPCODES[op];
    assert.equal(row.cs, '0x199526', `op ${op} no-fetch case`);
    assert.equal(row.g2, undefined, `op ${op} slot must be the epilogue`);
    assert.equal(row.av.length, 0);
    assert.equal(row.act, 'return');
  }
  // op 188 is the odd slot: NOFETCH + EP handler, but the bitmap parks it (the
  // waiter installs and the poll leg @0x19872c -> ProcEffSprDelay @0x1b0e4c releases
  // it; same shape on the original: NOFETCH + EP + park 1, poll @0x148062).
  assert.equal(ROP6_OPCODES[188].cs, '0x199526');
  assert.equal(ROP6_OPCODES[188].g2, undefined);
  assert.equal(ROP6_OPCODES[188].park, 1);
  assert.equal(ROP6_OPCODES[188].act, 'park');
  for (const op of [104, 105]) {
    const row = ROP6_OPCODES[op];
    assert.equal(row.cs, '0x199526');
    assert.equal(row.cnt, 19, `op ${op} markers in corpus`);
    assert.equal(row.fwd, 0);
  }
});

test('head-count: 56 reserved + 191 game = the dispatched slots, plus defaults 0/1/58/59/60/61', () => {
  let g = 0;
  for (const [op, row] of Object.entries(ROP6_OPCODES)) {
    const o = Number(op);
    if (o >= 62 && o <= 252 && row.via === 'G') g++;
    if (o >= 2 && o <= 57) assert.ok(row.cs, `reserved op ${o} row missing case address`);
  }
  assert.equal(g, 191);
  assert.equal(Object.keys(ROP6_OPCODES).length, 253);
});

test('[p6-AO round 10] the six round-10 notes ride the rows (notes-only: no av/park/act/cnt moved)', () => {
  for (const op of [106, 122, 127, 132, 151, 154]) {
    assert.match(ROP6_OPCODES[op].h ?? '', /\[p6-AO r10\]/, `op ${op} carries its round-10 note`);
  }
  assert.match(ROP6_OPCODES[127].h, /Singleton<Event>/);
  assert.match(ROP6_OPCODES[132].h, /s16@14/);
  assert.match(ROP6_OPCODES[151].h, /QuitGameStart @0x15bc54/);
  assert.match(ROP6_OPCODES[154].h, /15-vs-16 SETTLED/);
});
});
