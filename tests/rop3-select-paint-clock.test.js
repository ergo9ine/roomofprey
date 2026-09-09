/** Pack-3 select CLOCK proof — the digit cells come from the SERVED record.
 *
 *  Sprite 0x11/0x12 (the pair `EventMgr_drawContinue @0x42094` hands to
 *  `Gbm_getGbm bl @0x5a374` / `DM_DrawEffect bl @0x3da44`) resolves to the
 *  `_cGUIImage` Gbm bank (`[GOT+0x5a4]` word 0xa6ea4 -> struct 0xbcba8),
 *  whose record is `i/MGR_GUI` — Gbm_CreateGbmData @0x5a7ac filled once from
 *  the name literal 0x9ff50, call @0x50e24 (tails @0x809a4, @0x8dcd0). The
 *  bank's slot array is stride 0x18 (smulbb @0x5a398) with id == child
 *  ordinal, and manifest record 82 ships EXACTLY 31 children (ids 0x00..0x1E)
 *  — cell 0x11 = child 17 (9x5), cell 0x12 = child 18 (15x8). No staging was
 *  required: both PNGs are already served under public/assets3/images/.
 *
 *  This suite PLANS + PAINTS a timed select with 7 s remaining at THREE
 *  display sizes and asserts the digit cells land at the pinned
 *  (W-19 @0x47604, H-25 @0x47600) anchor on their native offsets (0x11 at
 *  x+3 `add r1,r6,#3 @0x421dc` FIRST when the gate is open, 0x12 at x
 *  `mov r1,r6 @0x4214c` ALWAYS) with NON-ZERO pixel counts decoded straight
 *  from the served PNG bytes (independent zlib oracle; images are NEVER
 *  opened/attached — dimensions, sha256 and pixel counts only). The 0x11
 *  gate runs on the live frameNo twin (mainFrame[0], units = frame mod 10
 *  <= 4 @0x420d0/@0x420d4 — gate open => BOTH cells, gate closed => 0x12
 *  only), NEVER on the countdown (native discards tens @0x420bc-@0x420c4).
 *  Untimed selects paint NO clock; a blank canvas scores 0; an absent host
 *  seam still refuses by record NAME.
 *
 *  Run individually: `node --test tests/rop3-select-paint-clock.test.js`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  rop3SelectGeometry,
  describeRoP3SelectDraw,
  paintRoP3SelectPlan,
  rop3ClockGate,
  ROP3_PAINT,
} from '../src/render/rop3/select.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PW = ROP3_PAINT.paint;

/* ---------------- served-record oracle (manifest + PNG bytes) ---------------- */

function servedCell(id) {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'public', 'assets3', 'manifest.json'), 'utf8'));
  const rec = manifest.records.find((r) => r.name === PW.clock.record);
  assert.ok(rec, `${PW.clock.record} is in the manifest`);
  assert.equal(rec.index, PW.clock.recordIndex, 'manifest record index matches the table');
  assert.equal(rec.imageIds.length, 31, 'the served record carries 31 children (ids 0x00..0x1E)');
  const childIdx = PW.clock.cells[id].child;
  assert.ok(childIdx < rec.imageIds.length, 'the cell child exists in the served record');
  const imgId = rec.imageIds[childIdx];
  const entry = manifest.images.find((e) => e.id === imgId);
  assert.ok(entry, `manifest images entry for child ${childIdx}`);
  const file = path.join(ROOT, '..', 'public', entry.src.replace(/^\/+/, ''));
  const raw = fs.readFileSync(file);
  assert.equal(createHash('sha256').update(raw).digest('hex'), entry.sha256, 'served PNG sha256 matches the manifest');
  const img = decodePngRgba(raw);
  assert.deepEqual([img.width, img.height], [PW.clock.cells[id].w, PW.clock.cells[id].h],
    `cell ${id} served dimensions match the table`);
  let alpha = 0;
  for (let i = 3; i < img.px.length; i += 4) if (img.px[i] > 0) alpha += 1;
  assert.ok(alpha > 0, `cell ${id} carries ${alpha} > 0 non-transparent pixels (never zero art)`);
  return { tag: `gui${childIdx}`, width: img.width, height: img.height, px: img.px, childIdx };
}

/** Independent RGBA8 PNG decoder (node:zlib oracle — same pattern as
 *  tests/rop2-effects-paint.test.js; the image is never attached). */
function decodePngRgba(raw) {
  assert.equal(raw.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const w = raw.readUInt32BE(16);
  const h = raw.readUInt32BE(20);
  assert.equal(raw[24], 8);
  assert.equal(raw[25], 6);
  const idat = [];
  let offset = 8;
  while (offset < raw.length) {
    const len = raw.readUInt32BE(offset);
    const type = raw.subarray(offset + 4, offset + 8).toString();
    if (type === 'IDAT') idat.push(raw.subarray(offset + 8, offset + 8 + len));
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  const data = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8ClampedArray(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y += 1) {
    const filter = data[pos++];
    for (let x = 0; x < stride; x += 1) {
      const i = y * stride + x;
      const a = x >= 4 ? px[i - 4] : 0;
      const b = y > 0 ? px[i - stride] : 0;
      const c = x >= 4 && y > 0 ? px[i - stride - 4] : 0;
      let recon = data[pos++];
      if (filter === 1) recon = (recon + a) & 0xff;
      else if (filter === 2) recon = (recon + b) & 0xff;
      else if (filter === 3) recon = (recon + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        recon = (recon + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      } else assert.equal(filter, 0);
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

/* ---------------- software canvas that measures LANDED pixels ---------------- */

function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  const landed = [];
  const images = [];
  return {
    px, landed, images,
    globalAlpha: 1, fillStyle: '', textBaseline: '', textAlign: '',
    save() {}, restore() {},
    fillRect(x, y, w, h) { landed.push(['fillRect', { x, y, w, h, rgb: this.fillStyle }]); },
    fillText(t, x, y) { landed.push(['fillText', { t, x, y }]); },
    drawImage(img, x, y) {
      let covered = 0;
      for (let row = 0; row < img.height; row += 1) {
        const dy = y + row;
        if (dy < 0 || dy >= H) continue;
        for (let col = 0; col < img.width; col += 1) {
          const dx = x + col;
          if (dx < 0 || dx >= W) continue;
          const s = (row * img.width + col) * 4;
          const a = img.px[s + 3];
          if (a === 0) continue;
          const d = (dy * W + dx) * 4;
          px[d] = img.px[s]; px[d + 1] = img.px[s + 1]; px[d + 2] = img.px[s + 2];
          px[d + 3] = Math.max(px[d + 3], a);
          covered += 1;
        }
      }
      images.push({ img: img.tag, x, y, covered });
    },
  };
}

/* ---------------- the proofs ---------------- */

test('served record: i/MGR_GUI children 17/18 ARE cells 0x11/0x12 with real art', () => {
  const tens = servedCell('tens');
  const units = servedCell('units');
  assert.deepEqual([tens.childIdx, units.childIdx], [17, 18], 'slot id == child ordinal (stride 0x18, [bank+8] @0x5a39c)');
});

test('timed select @240x400 with 7 s, gate open: BOTH digit cells paint at the anchor with non-zero pixels', () => {
  // MOVE-BACK-MEANS: the turned pin below (`tens`/`units` FROM THE
  // COUNTDOWN, e.g. [7,0,7] for 7 s) goes back ONLY if the words2 clock
  // decode stops standing — the value word is mainFrame[0] (`ldr r3,[r0]
  // @0x420ac`, MainFrame_Get @0x84df8), tens is DISCARDED (`mul r2 @0x420c4`
  // overwrites), and units = frameCount mod 10 gates 0x11 (`cmp #4 @0x420d0`
  // / `ble @0x420d4`). Until then the gate runs on the live frameNo twin.
  const canvas = makeCanvas(240, 400);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 7, frameNo: 2 },
  });
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.kind, clock.value, clock.frameNo, clock.units, clock.gateOpen, clock.record],
    ['clock', 7, 2, 2, true, 'i/MGR_GUI'],
    'countdown 7 gates only WHETHER the op exists; units=2/gate open from frameNo 2 (frame mod 10 <= 4 @0x420d0)');
  assert.ok(!('tens' in clock), 'no stale tens field (native discards tens @0x420bc-@0x420c4)');
  const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: [undefined, undefined, undefined] });
  assert.ok(audit.clock.refused, 'a 3-entry clockBank cannot carry children 17/18 — refused by name, never remapped');
  assert.match(audit.clock.refused, /i\/MGR_GUI.*children 0x11\/0x12.*not supplied/s);
  const audit2 = paintRoP3SelectPlan(canvas, plan, {
    clockBank: (() => { const bank = new Array(31); bank[17] = tens; bank[18] = units; return bank; })(),
  });
  assert.deepEqual(audit2.clock, { x: 221, y: 375, value: 7, frameNo: 2, units: 2, gateOpen: true });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [
    ['gui17', 224, 375], ['gui18', 221, 375],
  ], 'cell 0x11 (child 17) at anchor+3 FIRST (@0x421dc), cell 0x12 (child 18) AT the anchor (@0x4214c)');
  assert.ok(canvas.images[0].covered > 0 && canvas.images[1].covered > 0,
    `non-zero landed pixels from the served PNGs: ${canvas.images.map((i) => i.covered).join(' / ')}`);
});

test('timed select @240x400, gate closed: ONLY the steady 0x12 cell paints (native @0x420d8 arm)', () => {
  const canvas = makeCanvas(240, 400);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 7, frameNo: 7 },
  });
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.frameNo, clock.units, clock.gateOpen], [7, 7, false],
    'frame 7 mod 10 = 7 > 4 closes the gate — the countdown (7 s) is irrelevant to the phase');
  const bank = new Array(31); bank[17] = tens; bank[18] = units;
  const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
  assert.deepEqual(audit.clock, { x: 221, y: 375, value: 7, frameNo: 7, units: 7, gateOpen: false });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [['gui18', 221, 375]],
    'gate closed paints ONLY 0x12 at (x,y)');
  assert.ok(canvas.images[0].covered > 0, 'the steady cell still puts real pixels down');
});

test('timed select @240x400 without frameNo: 0x12 lands, 0x11 fails closed by name (never a guessed phase)', () => {
  const canvas = makeCanvas(240, 400);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 7 },
  });
  const clock = plan.draws.at(-1);
  assert.ok(clock && clock.kind === 'clock', 'the op still exists (0x12 is unconditional natively)');
  assert.deepEqual([clock.frameNo, clock.units, clock.gateOpen], [null, null, false]);
  assert.match(plan.refused.join('\n'), /frameNo.*MainFrame_Process twin/s,
    'the refused entry names the missing live twin');
  const bank = new Array(31); bank[17] = tens; bank[18] = units;
  paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [['gui18', 221, 375]],
    'without the twin the paint takes the 0x12-only shape');
});

test('rop3ClockGate: the unit is the gate (throws fail-closed, never guesses)', () => {
  assert.deepEqual(rop3ClockGate(0), { frame: 0, units: 0, gateOpen: true });
  assert.deepEqual(rop3ClockGate(4), { frame: 4, units: 4, gateOpen: true });
  assert.deepEqual(rop3ClockGate(5), { frame: 5, units: 5, gateOpen: false });
  assert.deepEqual(rop3ClockGate(1002), { frame: 0, units: 0, gateOpen: true });
  assert.throws(() => rop3ClockGate(-1), /not a usable MainFrame_Process twin/);
  assert.throws(() => rop3ClockGate(1.5), /not a usable MainFrame_Process twin/);
  assert.throws(() => rop3ClockGate('3'), /not a usable MainFrame_Process twin/);
});

test('clock gate wraps % 1002 exactly like the native MainFrame_Process reset', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const screen = { W: 240, H: 400, CX: 120 };
  const at = (frameNo) => describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen, timer: { displaySeconds: 7, frameNo },
  }).draws.at(-1);
  // Native runs 0..1001 then resets to 0 (old > 1000 @0x6e4f8-@0x6e504).
  assert.deepEqual([at(1002).frameNo, at(1002).units, at(1002).gateOpen], [0, 0, true]);
  assert.deepEqual([at(1001).frameNo, at(1001).units, at(1001).gateOpen], [1001, 1, true]);
  assert.deepEqual([at(1007).frameNo, at(1007).units, at(1007).gateOpen], [5, 5, false]);
  assert.deepEqual([at(2013).frameNo, at(2013).units, at(2013).gateOpen], [9, 9, false]);
});

test('timed select @200x360 with 7 s: the anchor is live, nothing baked', () => {
  const canvas = makeCanvas(200, 360);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 88, W: 200, H: 360, rowHs: [26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['yes', 'no'], sel: 0,
    screen: { W: 200, H: 360, CX: 100 }, timer: { displaySeconds: 7, frameNo: 3 },
  });
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.x, clock.y], [181, 335], '(W-19 @0x47604, H-25 @0x47600) at the second size');
  assert.deepEqual([clock.frameNo, clock.units, clock.gateOpen], [3, 3, true]);
  const bank = new Array(31); bank[17] = tens; bank[18] = units;
  const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
  assert.deepEqual(audit.clock, { x: 181, y: 335, value: 7, frameNo: 3, units: 3, gateOpen: true });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [
    ['gui17', 184, 335], ['gui18', 181, 335],
  ]);
  assert.ok(canvas.images.every((i) => i.covered > 0), 'both cells put real pixels on the smaller screen too');
});

test('timed select @320x480 with 7 s: anchor, box and rows stay live at the third size', () => {
  const canvas = makeCanvas(320, 480);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 87, W: 320, H: 480, rowHs: [26, 26, 26] });
  assert.deepEqual([g.boxX, g.boxY], [(320 - 193) >> 1, 480 - 121],
    'arm A: boxX=(W-193)>>1, boxY=H-121 (7*s0+6 @0x4896c region, H-0x71 @0x477dc)');
  assert.ok(g.rows.every((r) => r.w === 193), 'row width stays the pinned 193 at the third size');
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 1,
    screen: { W: 320, H: 480, CX: 160 }, timer: { displaySeconds: 7, frameNo: 14 },
  });
  assert.equal(plan.placed, true);
  assert.deepEqual([plan.frame.x, plan.frame.y, plan.frame.w, plan.frame.h], [0, 359, 320, 121],
    'the backdrop spans the full width at boxY (240-case: [0,279,240,121])');
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.x, clock.y], [301, 455], '(W-19, H-25) at 320x480');
  assert.deepEqual([clock.frameNo, clock.units, clock.gateOpen], [14, 4, true],
    'frame 14 mod 10 = 4 opens the gate (boundary)');
  const bank = new Array(31); bank[17] = tens; bank[18] = units;
  const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
  assert.deepEqual(audit.clock, { x: 301, y: 455, value: 7, frameNo: 14, units: 4, gateOpen: true });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [
    ['gui17', 304, 455], ['gui18', 301, 455],
  ]);
  assert.ok(canvas.images.every((i) => i.covered > 0), 'both cells put real pixels on the biggest screen too');
  assert.deepEqual(audit.texts.map((t) => [t.row, t.color]), [[0, '#c7c1b8'], [1, '#ffffff'], [2, '#c7c1b8']],
    'sel=1 colours the middle row at the third size too');
});

test('untimed select paints NO clock at all', () => {
  const canvas = makeCanvas(240, 400);
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const base = { geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen: { W: 240, H: 400, CX: 120 } };
  for (const timer of [undefined, { displaySeconds: -1 }]) {
    const plan = describeRoP3SelectDraw({ ...base, ...(timer ? { timer } : {}) });
    assert.equal(plan.draws.some((d) => d.kind === 'clock'), false, 'no STimer arm => no clock op');
    const bank = new Array(31); bank[17] = servedCell('tens'); bank[18] = servedCell('units');
    const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
    assert.equal(audit.clock, null);
    assert.equal(canvas.images.length, 0, 'zero digit pixels painted');
  }
});

test('blank canvas scores 0; the seam-absent refusal names the record', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 7 },
  });
  assert.throws(() => paintRoP3SelectPlan(null, plan, {}), /blank canvas scores 0/);
  assert.throws(() => paintRoP3SelectPlan({}, plan, {}), /blank canvas scores 0/);
  const canvas = makeCanvas(240, 400);
  const audit = paintRoP3SelectPlan(canvas, plan, {});
  assert.match(String(audit.clock.refused), /i\/MGR_GUI \(manifest rec 82.*not supplied/s);
  assert.equal(canvas.images.length, 0);
  let touched = 0;
  for (let i = 3; i < canvas.px.length; i += 4) if (canvas.px[i] > 0) touched += 1;
  assert.equal(touched, 0, 'the refused clock put ZERO pixels on the buffer');
  assert.ok(canvas.landed.some((l) => l[0] === 'fillRect'), 'while the backdrop rect still landed');
});
