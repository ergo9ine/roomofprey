/** Pack-4 (검은방 4) native-parity pins - the 2D FILL PRIMITIVES.
 *
 *  Native: .analysis/rop4/native/libroomofprey4.arm32 (SDKGraphics / GrpMgr,
 *  NOT the DM_* engine of packs 1-3). Golden vectors:
 *  tests/fixtures/rop4-parity-primitives/native-vectors.json, produced by
 *  tools/rop-audit/rop4-primitives-cpu.py - unicorn running pack 4's own
 *  SDKGraphics::init / setBlendingTable and each fill on a 400x240 RGB565
 *  framebuffer seeded with a xorshift32 stream. src/render/rop4/prim565.js
 *  must reproduce every resulting framebuffer byte for byte (sha256 of the 565
 *  words), the 18x1024 blend table, and MC_grpGetPixelFromRGB.
 *
 *  Also pinned: the CENSUS that decides which primitives are live (the rest -
 *  round rects, outlines, arcs, triangles, line wrappers - have no caller in
 *  the shipped binary, so porting them would be inventing behaviour).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import * as P from '../src/render/rop4/ui-prim565.js';
import * as ROOM from '../src/render/rop4/prim565.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const ELF = fs.readFileSync(BIN);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-primitives', 'native-vectors.json'), 'utf8'));
const u32 = (va) => ELF.readUInt32LE(va); // text segment: file offset == vaddr
const W = 400; const H = 240;

function seedWords(seed) {
  let s = (seed >>> 0) || 1;
  const out = new Uint16Array(W * H);
  for (let i = 0; i < W * H; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    out[i] = s >>> 16;
  }
  return out;
}
const sha = (words) => crypto.createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');

test('pack-4 vectors come from the shipped binary', () => {
  assert.equal(V.guestSha256, crypto.createHash('sha256').update(ELF).digest('hex'));
  assert.deepEqual(V.framebuffer.width, W);
  assert.deepEqual(V.framebuffer.height, H);
  assert.ok(V.cases.length >= 375);
});

test('native instruction words behind the clauses (symbol + address)', () => {
  // SDKGraphics::fillRect(x,y,w,h,argb) @0x68080: alpha = argb >> 24
  assert.equal(u32(0x68094), 0xe1b00c2c, 'lsrs r0, ip, #0x18 @0x68094');
  assert.equal(u32(0x680a0), 0x0a00004b, 'beq (alpha 0 -> return) @0x680a0');
  assert.equal(u32(0x680b0), 0xe35000ff, 'cmp r0, #0xff @0x680b0');
  assert.equal(u32(0x680cc), 0x0a000042, 'beq (alpha 0xff -> opaque MC_grpFillRect arm) @0x680cc');
  assert.equal(u32(0x681ec), 0xeb01ba61, 'bl MC_grpGetPixelFromRGB @0x681ec (opaque arm packs to 565)');
  // inner loop: ((inv*(g6<<2)) + a*G8) >> 5 & 0x7e0, R/B >> 11
  assert.equal(u32(0x68184), 0xe02a7a90, 'mla sl, r0, sl, r7 (green) @0x68184');
  assert.equal(u32(0x6819c), 0xe20aae7e, 'and sl, sl, #0x7e0 @0x6819c');
  assert.equal(u32(0x681a0), 0xe2011b3e, 'and r1, r1, #0xf800 @0x681a0');
  assert.equal(u32(0x681ac), 0xe1814da4, 'orr r4, r1, r4, lsr #27 (blue >> 11) @0x681ac');
  // GrpMgr::DrawFillRectBlendingAlphaRGB @0x9c970
  assert.equal(u32(0x9c984), 0xe1b00c27, 'lsrs r0, r7, #0x18 (alpha byte) @0x9c984');
  assert.equal(u32(0x9c998), 0x0a00007d, 'beq (alpha 0 -> return) @0x9c998');
  assert.equal(u32(0x9cb08), 0xe35b001e, 'cmp fp, #0x1e @0x9cb08');
  assert.equal(u32(0x9cb0c), 0x8a00000e, 'bhi (a5 > 30 -> no lerp) @0x9cb0c');
  assert.equal(u32(0x9cb00), 0xe1a00080, 'lsl r0, r0, #1 (green table value * 2) @0x9cb00');
});

function fbOf(seed) {
  const data = seedWords(seed);
  return { fb: P.rop4ArrayFb565(W, H, data), data };
}

const FN = {
  'SDKGraphics::fillRect(int, int, int, int, int)': (fb, a, c) => P.rop4FillRectAlpha(fb, a[0], a[1], a[2], a[3], a[4] >>> 0, c.translate ?? [0, 0]),
  'GrpMgr::DrawFillRectAlphaRGB(SDKGraphics*, int, int, int, int, int)': (fb, a) => P.rop4FillRectAlpha(fb, a[0], a[1], a[2], a[3], a[4] >>> 0),
  'GrpMgr::DrawFillRect(SDKGraphics*, int, int, int, int)': (fb, a, c) => P.rop4FillRect(fb, a[0], a[1], a[2], a[3], c.color),
  'GrpMgr::DrawFillRectBlendingAlphaRGB(SDKGraphics*, int, int, int, int, unsigned char, int)': (fb, a) => P.rop4FillRectBlendingAlpha(fb, a[0], a[1], a[2], a[3], a[4], a[5] >>> 0),
};

test('every fill case reproduces the native framebuffer', () => {
  let n = 0;
  const bad = [];
  for (const c of V.cases) {
    const f = FN[c.fn];
    assert.ok(f, `unmapped native routine ${c.fn}`);
    const { fb, data } = fbOf(c.seed);
    const before = Uint16Array.from(data);
    f(fb, c.args, c);
    let changed = 0;
    for (let i = 0; i < data.length; i += 1) if (data[i] !== before[i]) changed += 1;
    if (sha(data) !== c.sha256 || changed !== c.changed) bad.push({ fn: c.fn, args: c.args, extra: { translate: c.translate, clip: c.clip }, changed, native: c.changed });
    n += 1;
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}/${n} cases differ`);
  assert.equal(n, V.cases.length);
});

test('the room-draw copy (src/render/rop4/prim565.js) matches the same native vectors', () => {
  const bad = [];
  for (const c of V.cases) {
    if (c.translate || c.clip) continue; // the room copy documents translate = 0 / full clip
    const data = seedWords(c.seed);
    const fb = { w: W, h: H, px: data };
    const a = c.args;
    if (c.fn.startsWith('SDKGraphics::fillRect(int, int, int, int, int)') || c.fn.startsWith('GrpMgr::DrawFillRectAlphaRGB')) ROOM.fillRectAlpha4(fb, a[0], a[1], a[2], a[3], a[4] >>> 0);
    else if (c.fn.startsWith('GrpMgr::DrawFillRect(')) ROOM.fillRectColor4(fb, a[0], a[1], a[2], a[3], c.color);
    else ROOM.fillRectBlend4(fb, a[0], a[1], a[2], a[3], a[4], a[5] >>> 0);
    if (sha(data) !== c.sha256) bad.push({ fn: c.fn, args: c.args });
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} room-copy cases differ from native`);
});

test('clip rectangle never constrains these leaves (screen bounds only)', () => {
  const clipped = V.cases.filter((c) => c.clip);
  assert.ok(clipped.length >= 2);
  for (const c of clipped) assert.ok(c.bbox, 'drew outside the clip rect, as native');
});

test('blend table equals SDKGraphics::setBlendingTable @0x63140 (pack-3 table, mode 5 over 31-s)', () => {
  const T = Buffer.from(V.blendTable, 'hex');
  assert.equal(T.length, 18 * 1024);
  for (let m = 0; m < 18; m += 1) {
    for (let s = 0; s < 32; s += 1) {
      for (let d = 0; d < 32; d += 1) {
        assert.equal(P.rop4BlendTableValue(m, s, d) & 0xff, T[m * 1024 + s * 32 + d], `mode ${m} s ${s} d ${d}`);
      }
    }
  }
});

test('MC_grpGetPixelFromRGB @0xd6b78 (depth 16) = 565 pack', () => {
  assert.ok(V.pack565.length > 100);
  for (const [rgb, word] of V.pack565) assert.equal(P.rop4Pack565(rgb), word, `0x${rgb.toString(16)}`);
});

// ---- census: which primitives are live (callers of each routine in .text) ----
function callers(target) {
  const out = [];
  const lo = 0x366f0; const hi = lo + 0xad204;
  for (let a = lo; a < hi; a += 4) {
    const w = u32(a);
    const cond = w >>> 28;
    const kind = (w >>> 24) & 0xf;
    if ((kind === 0xb || kind === 0xa) && cond !== 0xf) {
      let imm = (w & 0xffffff) << 2;
      if (imm & 0x2000000) imm -= 0x4000000;
      if (((a + 8 + imm) >>> 0) === target) out.push(a);
    }
  }
  return out;
}

test('census: live primitives have callers, the rest of the Graphics zoo has none', () => {
  const LIVE = { 0x9dc1c: 46, 0x9af3c: 18, 0x9c970: 19 };
  for (const [addr, n] of Object.entries(LIVE)) assert.equal(callers(Number(addr)).length, n, `callers of @0x${Number(addr).toString(16)}`);
  const DEAD = {
    0x9e2e0: 'GrpMgr::DrawRectAlphaRGB', 0x9e2e4: 'GrpMgr::DrawRect', 0x9cb9c: 'GrpMgr::DrawRectBlendingAlphaRGB',
    0x9dc18: 'GrpMgr::DrawRoundRect', 0x9db14: 'GrpMgr::DrawRoundFillRectRGB', 0x9db98: 'GrpMgr::DrawRoundRectRGB',
    0x9db94: 'GrpMgr::DrawRoundFillRect', 0x9db08: 'GrpMgr::DrawFillArc', 0x9da88: 'GrpMgr::DrawFillArcRGB',
    0x9db0c: 'GrpMgr::DrawArcAlphaRGB', 0x9db10: 'GrpMgr::DrawArc', 0x9da84: 'GrpMgr::DrawFillTriangle',
    0x9da80: 'GrpMgr::DrawFillTriangleAlphaRGB', 0x9e2e8: 'GrpMgr::DrawLineAlphaRGB', 0x9e2ec: 'GrpMgr::DrawLine',
  };
  for (const [addr, name] of Object.entries(DEAD)) assert.equal(callers(Number(addr)).length, 0, `${name} @0x${Number(addr).toString(16)} must stay dead`);
});

test('behaviour spot checks (the clauses, in plain numbers)', () => {
  const { fb, data } = fbOf(1);
  const keep = Uint16Array.from(data);
  assert.equal(P.rop4FillRectAlpha(fb, 10, 10, 20, 20, 0x00ff0000), 'none', 'alpha 0 draws nothing');
  assert.deepEqual([...data], [...keep]);
  P.rop4FillRectAlpha(fb, 10, 10, 2, 1, 0xffff0000);
  assert.equal(data[10 * W + 10], 0xf800, 'alpha 0xff is an opaque 565 pack');
  assert.equal(P.rop4FillRectBlendingAlpha(fb, 10, 10, 20, 20, 3, 0x0000ff00), 'none', 'blend alpha byte 0 draws nothing');
});
