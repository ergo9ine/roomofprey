/** Pack-3 (검은방 3) native-parity pins — the DM_* DRAWING PRIMITIVES.
 *
 *  Native: .analysis/rop3/native/guest3.arm32. Golden vectors:
 *  tests/fixtures/rop3-parity-primitives/native-vectors.json, produced by
 *  tools/rop-audit/rop3-primitives-cpu.py — unicorn running pack 3's own
 *  DM_Initialize @0x3f5e0 (565 arm, blend tables) and then each routine on a
 *  240x400 RGB565 framebuffer seeded with a xorshift32 stream (the pack-2
 *  generator's seeded case list, so the two packs are directly comparable).
 *  src/render/rop3/prim565.js must reproduce every resulting framebuffer byte
 *  for byte (sha256 over the 565 words).
 *
 *  What this file pins as FIXED:
 *   1. the leaves pack 3 shares with pack 2 (fill, alpha fill, rects, lines,
 *      round rect, mosaic, 565 pack) are the same bytes on pack 3's binary;
 *   2. pack 3's blend table differs in mode 5 (colour dodge over 31 - s,
 *      @0x3b8d0) — every blending fill rides pack 3's own table;
 *   3. DM_FillRectBlendingAlphaRGB with alpha byte 0 stores nothing on pack 3
 *      (@0x395ac), unlike pack 2;
 *   4. the pack-3 Constant_* border helpers and MenuFrame_drawRoundLineRect;
 *   5. DM_BoxBlurLCD565 (the GameMenu backdrop snapshot blur).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import * as P from '../src/render/rop3/prim565.js';
import * as P2 from '../src/render/rop2/prim565.js';
import { effectBlendTableValue } from '../src/render/rop2/effects.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const ELF = fs.readFileSync(BIN);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-primitives', 'native-vectors.json'), 'utf8'));
const u32 = (va) => ELF.readUInt32LE(va); // text segment: file offset == vaddr
const W = 240; const H = 400;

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

function replayRand(c) {
  const log = c.rand ?? [];
  let k = 0;
  return (lo, hi) => {
    assert.ok(k < log.length, `UM_Rand call #${k} beyond the native log`);
    const [elo, ehi, v] = log[k];
    assert.deepEqual([lo, hi], [elo, ehi], `UM_Rand call #${k} range`);
    k += 1;
    return v;
  };
}

const FN = {
  DM_ProdLcdMosaic: (fb, c, x, y, w, h, block) => P.dmProdLcdMosaic(fb, x, y, w, h, block, replayRand(c)),
  DM_FillRectRGB: (fb, c, ...a) => P.dmFillRectRGB(fb, ...a),
  DM_FillRectAlphaRGB: (fb, c, ...a) => P.dmFillRectAlphaRGB(fb, ...a),
  DM_FillRectBlendingRGB: (fb, c, ...a) => P.dmFillRectBlendingRGB3(fb, ...a),
  DM_FillRectBlendingAlphaRGB: (fb, c, ...a) => P.dmFillRectBlendingAlphaRGB3(fb, ...a),
  DM_DrawRectRGB: (fb, c, ...a) => P.dmDrawRectRGB(fb, ...a),
  DM_DrawRectAlphaRGB: (fb, c, ...a) => P.dmDrawRectAlphaRGB(fb, ...a),
  DM_DrawRectBlendingAlphaRGB: (fb, c, ...a) => P.dmDrawRectBlendingAlphaRGB3(fb, ...a),
  DM_FillRoundRectRGB: (fb, c, ...a) => P.dmFillRoundRectRGB(fb, ...a),
  DM_DrawLineRGB: (fb, c, ...a) => P.dmDrawLineRGB(fb, ...a),
  MenuFrame_drawRoundLineRect: (fb, c, ...a) => P.rop3MenuFrameRoundLineRect(fb, ...a),
  Constant_drawBorderRect: (fb, c, ...a) => P.rop3ConstantDrawBorderRect(fb, ...a),
  Constant_fillBorderRect: (fb, c, ...a) => P.rop3ConstantFillBorderRect(fb, ...a),
  Constant_drawBorderRectBlending: (fb, c, ...a) => P.rop3ConstantDrawBorderRectBlending(fb, ...a),
  Constant_drawRoundRect: (fb, c, ...a) => P.rop3ConstantDrawRoundRect(fb, ...a),
  DM_BoxBlurLCD: (fb, c, n) => P.dmBoxBlurLCD(fb, n),
};

test('guest words: the fixture is pack 3\'s ELF and the divergent arms are the pinned instructions', () => {
  assert.equal(V.guestSha256, crypto.createHash('sha256').update(ELF).digest('hex'), 'vectors were generated from guest3.arm32');
  assert.equal(V.framebuffer.format, 'rgb565le');
  assert.equal(V.cases.some((c) => c.error), false, 'no harness case errored');
  // DM_SetBlendingTable565 mode-5 arm: cmp r6,#0x1f / ldreq r0,[sp,#0x30] / beq / ... / bl __aeabi_idiv / cmp r0,#0x1f
  assert.equal(u32(0x3b8d0), 0xe356001f, 'cmp r6, #0x1f (s == 31 skips the divide)');
  assert.equal(u32(0x3b8e0), 0xe59d103c, 'ldr r1, [sp, #0x3c] (divisor 31 - s)');
  assert.equal(u32(0x3b8f0), 0xe350001f, 'cmp r0, #0x1f (clamp)');
  // DM_FillRectBlendingAlphaRGB: ldrb r7,[sp,#0x78] (alpha byte) ... cmp r7,#0 ... beq exit
  assert.equal(u32(0x39588), 0xe5dd7078, 'ldrb r7, [sp, #0x78]');
  assert.equal(u32(0x395ac), 0xe3570000, 'cmp r7, #0');
  assert.equal(u32(0x395c4) >>> 24, 0x0a, 'beq (alpha 0 -> no store)');
});

test('every native framebuffer vector is reproduced byte for byte', () => {
  const seen = new Set();
  for (const c of V.cases) {
    const f = FN[c.fn];
    assert.ok(f, `port covers ${c.fn}`);
    seen.add(c.fn);
    const fb = P.rop3ArrayFb565(W, H, seedWords(c.seed));
    f(fb, c, ...c.args.map((a) => a | 0));
    assert.equal(sha(fb.data), c.sha256, `${c.fn}(${c.args.join(', ')}) seed ${c.seed}`);
  }
  assert.ok(seen.size >= 15, `covered ${seen.size} routines`);
});

test('DM_ProcPixelBlending (3000 words) and MC_grpGetPixelFromRGB match pack 3', () => {
  for (const [src, dst, mode, alpha, out] of V.procPixelBlending) {
    assert.equal(P.rop3ProcPixelBlending(src, dst, mode, alpha), out, `blend(${src}, ${dst}, ${mode}, ${alpha})`);
  }
  for (const [rgb, word] of V.pack565) assert.equal(P.rop3Pack565(rgb), word, `pack ${rgb.toString(16)}`);
});

test('pack 3 diverges from pack 2 exactly where the guest does (mode 5, alpha 0)', () => {
  // Mode-5 table: s=1, d=30 -> 31*30/30 = 31 on pack 3 (pack 2: 31*30/31 = 30).
  assert.equal(P.rop3BlendTableValue(5, 1, 30), 31);
  assert.equal(P.rop3BlendTableValue(5, 31, 0), 0);
  assert.equal(P.rop3BlendTableValue(5, 31, 1), 31);
  for (let m = 0; m < 18; m += 1) {
    if (m === 5) continue;
    for (let s = 0; s < 32; s += 3) for (let d = 0; d < 32; d += 3) {
      assert.equal(P.rop3BlendTableValue(m, s, d), effectBlendTableValue(m, s, d), `mode ${m} (${s}, ${d}) shared with pack 2`);
    }
  }
  const before = seedWords(0x1234);
  const fb3 = P.rop3ArrayFb565(W, H, before.slice());
  assert.equal(P.dmFillRectBlendingAlphaRGB3(fb3, 10, 20, 5, 3, 3, 0, 0x8d8c8d), 'none');
  assert.equal(sha(fb3.data), sha(before), 'alpha 0 leaves the framebuffer untouched');
  const fb2 = P2.rop2ArrayFb565(W, H, before.slice());
  P2.dmFillRectBlendingAlphaRGB(fb2, 10, 20, 5, 3, 3, 0, 0x8d8c8d);
  assert.notEqual(sha(fb2.data), sha(before), 'pack 2 does draw at alpha 0 (the reason pack 3 needs its own variant)');
});

test('GM_DrawImageBlendingClip565 (pack 3, GM_RevisionAlpha565): the shared wide-part rasterizer with ROP3_LEAF565 reproduces every vector', async () => {
  const { paintWidePartOp } = await import('../src/render/rop2/effects.js');
  assert.equal(u32(0x5c768), 0xe2822001, 'GM_RevisionAlpha565: a5 + 1');
  assert.equal(u32(0x5c76c), 0xe2833002, 'GM_RevisionAlpha565: a6 + 2');
  assert.equal(u32(0x60820) >>> 24, 0xeb, 'bl GM_RevisionAlpha565 in the blending leaf');
  const up5 = (v) => (v << 3) | (v >> 2); const up6 = (v) => (v << 2) | (v >> 4);
  const raster = (words) => {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i += 1) { const w0 = words[i]; data.set([up5(w0 >> 11), up6((w0 >> 5) & 0x3f), up5(w0 & 0x1f), 255], i * 4); }
    return {
      canvas: { width: W, height: H },
      getImageData(x, y, w, h) { const out = new Uint8ClampedArray(w * h * 4); for (let yy = 0; yy < h; yy += 1) out.set(data.subarray(((y + yy) * W + x) * 4, ((y + yy) * W + x + w) * 4), yy * w * 4); return { width: w, height: h, data: out }; },
      putImageData(img, x, y) { for (let yy = 0; yy < img.height; yy += 1) data.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), ((y + yy) * W + x) * 4); },
      words() { const o = new Uint16Array(W * H); for (let i = 0; i < W * H; i += 1) o[i] = ((data[i * 4] >> 3) << 11) | ((data[i * 4 + 1] >> 2) << 5) | (data[i * 4 + 2] >> 3); return o; },
    };
  };
  let differs = 0;
  for (const c of V.blendLeaf) {
    const data = Buffer.from(c.data, 'hex');
    const px = new Uint8ClampedArray(c.w * c.h * 4);
    for (let i = 0; i < c.w * c.h; i += 1) {
      const w0 = c.palette[data[i]];
      if (w0) px.set([up5(w0 >> 11), up6((w0 >> 5) & 0x3f), up5(w0 & 0x1f), 255], i * 4);
    }
    const img = { width: c.w, height: c.h, px };
    const part = { op: 'drawEffect', child: 'syn', left: c.x, top: c.y, boxW: c.w, boxH: c.h, mode: c.flip, scale: c.blend, alpha255: c.alpha, angle: 0,
      effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: c.alpha } };
    const ctx = raster(seedWords(c.seed));
    paintWidePartOp(ctx, { ...part, leaf565: P.ROP3_LEAF565 }, img, undefined, 'rop3-test');
    assert.equal(sha(ctx.words()), c.sha256, `leaf flip ${c.flip} blend ${c.blend} alpha ${c.alpha}`);
    const ctx2 = raster(seedWords(c.seed));
    paintWidePartOp(ctx2, part, img, undefined, 'rop2-arith');
    if (sha(ctx2.words()) !== c.sha256) differs += 1;
  }
  assert.ok(differs >= 6, `pack 2's unrevised arithmetic misses pack 3 (${differs} of ${V.blendLeaf.length} differ)`);
});

test('[P3-C06] DM_GrayLcd565 @0x3a098: words, all 65536 565 words, seeded frames, and the offscreen post-process (Unicorn)', () => {
  for (const [va, w] of [[0x3a234, 0xe5d23086], [0x3a23c, 0x0a000002], [0x3a24c, 0xeaffff91], [0x3a0e0, 0xe202cb3e], [0x3a0e4, 0xe1a0c44c],
    [0x3a0e8, 0xe1a0a182], [0x3a0ec, 0xe08cc08c], [0x3a0f0, 0xe2022e7e], [0x3a0f4, 0xe08cc0a2], [0x3a0f8, 0xe20aa0ff], [0x3a0fc, 0xe08cc00a],
    [0x3a100, 0xe1a021cc], [0x3a104, 0xe3120c03], [0x3a10c, 0xe1a03182], [0x3a110, 0xe1a02402], [0x3a114, 0xe2033e7e], [0x3a118, 0xe1a0ca8c],
    [0x3a11c, 0xe2022b3e], [0x3a124, 0xe1833dac], [0x3c538, 0xeaffff57], [0x3c2d8, 0xb3a02002], [0x3c504, 0xebff9243]]) {
    assert.equal(u32(va), w >>> 0, `@0x${va.toString(16)}`);
  }
  const lut = new Uint16Array(65536);
  for (let p = 0; p < 65536; p += 1) lut[p] = P.rop3GrayWord565(p);
  assert.equal(sha(lut), '588bc5a9d0652275d5d0d6a8763fc4dc257efe066443f068560f44268aa19134', 'Unicorn DM_GrayLcd565 over every word');
  assert.deepEqual([0, 0xffff, 0xf800, 0x07e0, 0x001f, 0x1234, 0x8410].map(P.rop3GrayWord565), [0, 0xffdf, 0x5aeb, 0x7bef, 0x18e3, 0x39e7, 0x8410]);
  for (const [seed, want] of [
    [0x1234, '9aad5ef731a7773a37a3abebf80cb5dcb0c173463769a604d300304be99502f0'],
    [0x9e3779b9, 'f84abd6972ce6e6a6b339fea02ccf32a26407eff289a3b6c50ed61956b52c3cd'],
    [0xdeadbeef, 'e6aeb3f61618f4b6cd2013bacbc45667f0e20a3789b8fe3eb205179221f90ebb'],
  ]) {
    const fb = P.rop3ArrayFb565(W, H, seedWords(seed));
    assert.equal(P.dmGrayLcd(fb), 'exact');
    assert.equal(sha(fb.data), want, `seed ${seed.toString(16)}`);
  }
  const blur = P.rop3ArrayFb565(W, H, seedWords(0x1234));
  assert.equal(P.rop3OffscreenProcess(blur, 1), 'exact');
  assert.equal(sha(blur.data), 'ee51d2c11b9416a8628d70c3264e2b0df066be04eef15b27aa83811977070a5d', 'setBlur: DM_BoxBlurLCD(lcd, 1) == offscreen (Unicorn)');
  const grey = P.rop3ArrayFb565(W, H, seedWords(0x1234));
  assert.equal(P.rop3OffscreenProcess(grey, 2), 'exact');
  assert.equal(sha(grey.data), '9aad5ef731a7773a37a3abebf80cb5dcb0c173463769a604d300304be99502f0', 'setGrayScale: grey(screen) == offscreen (Unicorn)');
  assert.equal(P.rop3OffscreenProcess(P.rop3ArrayFb565(W, H, seedWords(1)), 0), 'none');
});
