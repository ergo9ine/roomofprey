// Unit suite: src/packs/rop1/presentation/render/png565.js (ROP1-B142 / ROP1-B143 gating).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it, test } from 'node:test';
import { createPatchPolicy } from '../../../src/packs/rop1/domain/patches/policy.js';
import {
  decodePngBytes,
  decodePngToImage565,
  deriveInvertedImage565,
  image565FromRgba,
  isImage565,
  packRgb565,
} from '../../../src/packs/rop1/presentation/render/png565.js';
import { deriveInvertedRgba } from '../../../src/platform/classic/background.js';

const IMAGES_DIR = resolve(import.meta.dirname, '../../../public/assets/images');
const MAGENTA_565 = 0xf81f;

// ---- synthetic PNG builder (stored zlib blocks, filter-0 scanlines) ----

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(typeAscii, payload) {
  let c = 0xffffffff;
  for (let i = 0; i < 4; i += 1) c = CRC_TABLE[(c ^ typeAscii.charCodeAt(i)) & 0xff] ^ (c >>> 8);
  for (let i = 0; i < payload.length; i += 1) c = CRC_TABLE[(c ^ payload[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(buf) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i += 1) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function writeU32BE(buf, offset, val) {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function chunkOf(typeAscii, payload) {
  const out = new Uint8Array(12 + payload.length);
  writeU32BE(out, 0, payload.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = typeAscii.charCodeAt(i);
  out.set(payload, 8);
  writeU32BE(out, 8 + payload.length, crc32(typeAscii, payload));
  return out;
}

function zlibStored(data) {
  const blockCount = Math.max(1, Math.ceil(data.length / 65535));
  const out = new Uint8Array(2 + blockCount * 5 + data.length + 4);
  out[0] = 0x78;
  out[1] = 0x01;
  let zPos = 2;
  let sPos = 0;
  for (let blk = 0; blk < blockCount; blk += 1) {
    const len = Math.min(65535, data.length - sPos);
    const nlen = (~len) & 0xffff;
    out[zPos] = blk === blockCount - 1 ? 1 : 0;
    out[zPos + 1] = len & 0xff;
    out[zPos + 2] = (len >>> 8) & 0xff;
    out[zPos + 3] = nlen & 0xff;
    out[zPos + 4] = (nlen >>> 8) & 0xff;
    out.set(data.subarray(sPos, sPos + len), zPos + 5);
    zPos += 5 + len;
    sPos += len;
  }
  writeU32BE(out, zPos, adler32(data));
  return out;
}

function scanlinesOf(width, rows, bpp) {
  const stride = width * bpp;
  const scan = new Uint8Array(rows.length * (1 + stride));
  rows.forEach((row, y) => scan.set(row, y * (1 + stride) + 1));
  return scan;
}

/**
 * Build a PNG. `rows` are raw (filter-0) row bytes, one per scanline.
 */
function buildPng({ width, height, colorType = 6, bitDepth = 8, interlace = 0, palette = null, trns = null, gamma = false, rows }) {
  const bpp = { 2: 3, 3: 1, 6: 4 }[colorType] ?? 4;
  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, width);
  writeU32BE(ihdr, 4, height);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  ihdr[12] = interlace;
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunkOf('IHDR', ihdr)];
  if (gamma) parts.push(chunkOf('gAMA', new Uint8Array([0, 0, 0xb1, 0x8f])));
  if (palette !== null) parts.push(chunkOf('PLTE', Uint8Array.from(palette.flat())));
  if (trns !== null) parts.push(chunkOf('tRNS', Uint8Array.from(trns)));
  parts.push(chunkOf('IDAT', zlibStored(scanlinesOf(width, rows, bpp))));
  parts.push(chunkOf('IEND', new Uint8Array(0)));
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function recordingPolicy(mode) {
  const events = [];
  const policy = createPatchPolicy({
    mode,
    onPatchFired: (event) => events.push(event),
  });
  return { policy, events };
}

function listPngFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listPngFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.png')) out.push(full);
  }
  return out.sort();
}

const realFiles = listPngFiles(IMAGES_DIR);

describe('png565 basics', () => {
  it('packs RGB565 words', () => {
    assert.equal(packRgb565(0, 0, 0), 0x0000);
    assert.equal(packRgb565(255, 255, 255), 0xffff);
    assert.equal(packRgb565(255, 0, 255), MAGENTA_565);
    assert.equal(packRgb565(255, 0, 0), 0xf800);
    assert.equal(packRgb565(0, 255, 0), 0x07e0);
    assert.equal(packRgb565(0, 0, 255), 0x001f);
  });

  it('validates Image565 shape', () => {
    const img = image565FromRgba(2, 1, new Uint8Array([255, 0, 255, 255, 10, 20, 30, 128]), { id: 'x' });
    assert.equal(isImage565(img), true);
    assert.equal(Object.isFrozen(img), true);
    assert.equal(img.kind, 'rop1-image565');
    assert.equal(img.words[0], MAGENTA_565);
    assert.equal(img.alpha[0], 0);
    assert.equal(img.alpha[1], 255);
    assert.equal(isImage565(null), false);
    assert.equal(isImage565('nope'), false);
    assert.equal(isImage565({ kind: 'rop1-image565', width: 1, height: 1, words: new Uint16Array(2), alpha: new Uint8Array(2) }), false);
    assert.equal(isImage565({ kind: 'rop1-image565', width: -1, height: 1, words: new Uint16Array(0), alpha: new Uint8Array(0) }), false);
    assert.throws(() => image565FromRgba(2, 1, new Uint8Array(4)), /png565:/);
  });
});

describe('real assets', () => {
  test('decodes every PNG under public/assets/images/', () => {
    assert.equal(realFiles.length, 692);
    let decodedCount = 0;
    for (const file of realFiles) {
      const bytes = readFileSync(file);
      const decoded = decodePngBytes(bytes);
      assert.ok(decoded.width > 0 && decoded.height > 0, file);
      assert.equal(decoded.rgba.length, decoded.width * decoded.height * 4, file);
      const img = decodePngToImage565(bytes, { url: file });
      assert.equal(isImage565(img), true, file);
      assert.equal(img.width, decoded.width, file);
      assert.equal(img.height, decoded.height, file);
      assert.equal(img.words.length, decoded.width * decoded.height, file);
      assert.equal(img.alpha.length, decoded.width * decoded.height, file);
      assert.equal(Object.isFrozen(img), true, file);
      decodedCount += 1;
    }
    assert.equal(decodedCount, 692);
  });
});

describe('ROP1-B143 tRNS preservation', () => {
  function findIndexedTrnsRealFile() {
    for (const file of realFiles) {
      const bytes = readFileSync(file);
      const decoded = decodePngBytes(bytes);
      if (decoded.colorType === 3 && decoded.hasTrns) return { file, bytes, decoded };
    }
    return null;
  }

  it('patched preserves tRNS alpha on a real indexed PNG and fires once', () => {
    const found = findIndexedTrnsRealFile();
    assert.ok(found !== null, 'expected a real indexed+tRNS PNG');
    const { bytes, decoded } = found;
    const patched = recordingPolicy('patched');
    const img = decodePngToImage565(bytes, { format: 'png', url: 'real://trns', policy: patched.policy });
    assert.equal(patched.events.length, 1);
    assert.equal(patched.events[0].id, 'ROP1-B143');
    assert.equal(patched.events[0].site, 'png565.decodePngToImage565');
    assert.deepEqual(patched.events[0].detail, { url: 'real://trns' });
    for (let i = 0; i < img.words.length; i += 1) {
      const expected = img.words[i] === MAGENTA_565 ? 0 : decoded.rgba[i * 4 + 3];
      assert.equal(img.alpha[i], expected, `pixel ${i}`);
    }
    const strict = recordingPolicy('strict-original');
    const strictImg = decodePngToImage565(bytes, { format: 'png', url: 'real://trns', policy: strict.policy });
    assert.equal(strict.events.length, 0);
    for (let i = 0; i < strictImg.words.length; i += 1) {
      assert.equal(strictImg.alpha[i], strictImg.words[i] === MAGENTA_565 ? 0 : 255, `pixel ${i}`);
    }
    const notPack1 = recordingPolicy('patched');
    const notPack1Img = decodePngToImage565(bytes, { format: 'png', policy: notPack1.policy, pack1: false });
    assert.equal(notPack1.events.length, 0);
    assert.deepEqual([...notPack1Img.alpha], [...strictImg.alpha]);
  });

  it('patched vs strict on a synthetic indexed PNG with tRNS', () => {
    const bytes = buildPng({
      width: 3,
      height: 1,
      colorType: 3,
      palette: [[255, 0, 0], [255, 0, 255], [0, 255, 0]],
      trns: [128, 200],
      rows: [new Uint8Array([0, 1, 2])],
    });
    const decoded = decodePngBytes(bytes);
    assert.equal(decoded.hasTrns, true);
    assert.deepEqual([...decoded.rgba], [
      255, 0, 0, 128,
      255, 0, 255, 200,
      0, 255, 0, 255,
    ]);
    const patched = recordingPolicy('patched');
    const img = decodePngToImage565(bytes, { format: 'png', url: 'synthetic://idx', policy: patched.policy });
    assert.equal(patched.events.length, 1);
    assert.equal(patched.events[0].id, 'ROP1-B143');
    assert.deepEqual([...img.words], [0xf800, MAGENTA_565, 0x07e0]);
    assert.deepEqual([...img.alpha], [128, 0, 255]);
    const strict = recordingPolicy('strict-original');
    const strictImg = decodePngToImage565(bytes, { format: 'png', policy: strict.policy });
    assert.equal(strict.events.length, 0);
    assert.deepEqual([...strictImg.alpha], [255, 0, 255]);
  });
});

describe('ROP1-B142 opaque-black restore', () => {
  const row = new Uint8Array([0, 0, 0, 0, 255, 0, 255, 0, 10, 20, 30, 255]);

  it('patched restores [0,0,0,0] opaque black, keeps magenta transparent', () => {
    const bytes = buildPng({ width: 3, height: 1, colorType: 6, rows: [row] });
    const patched = recordingPolicy('patched');
    const img = decodePngToImage565(bytes, { format: 'rgb565-indexed', policy: patched.policy });
    assert.deepEqual([...img.words], [0x0000, MAGENTA_565, packRgb565(10, 20, 30)]);
    assert.deepEqual([...img.alpha], [255, 0, 255]);
    assert.equal(patched.events.length, 1);
    assert.equal(patched.events[0].id, 'ROP1-B142');
    assert.equal(patched.events[0].site, 'png565.decodePngToImage565');
    assert.deepEqual(patched.events[0].detail, { restored: 1, width: 3, height: 1 });
    const strict = recordingPolicy('strict-original');
    const strictImg = decodePngToImage565(bytes, { format: 'rgb565-indexed', policy: strict.policy });
    assert.equal(strict.events.length, 0);
    assert.deepEqual([...strictImg.words], [0x0000, MAGENTA_565, packRgb565(10, 20, 30)]);
    assert.deepEqual([...strictImg.alpha], [0, 0, 255]);
  });

  it('does not fire when nothing is restored', () => {
    const bytes = buildPng({
      width: 1,
      height: 1,
      colorType: 6,
      rows: [new Uint8Array([255, 0, 255, 0])],
    });
    const patched = recordingPolicy('patched');
    const img = decodePngToImage565(bytes, { format: 'rgb565-indexed', policy: patched.policy });
    assert.deepEqual([...img.alpha], [0]);
    assert.equal(patched.events.length, 0);
  });
});

describe('gAMA handling', () => {
  it('records hasGamma and ignores gAMA natively', () => {
    const rows = [new Uint8Array([9, 8, 7, 255, 200, 100, 50, 255])];
    const withGamma = buildPng({ width: 2, height: 1, colorType: 6, gamma: true, rows });
    const withoutGamma = buildPng({ width: 2, height: 1, colorType: 6, rows });
    const a = decodePngBytes(withGamma);
    const b = decodePngBytes(withoutGamma);
    assert.equal(a.hasGamma, true);
    assert.equal(b.hasGamma, false);
    assert.deepEqual([...a.rgba], [...b.rgba]);
    const imgA = decodePngToImage565(withGamma);
    const imgB = decodePngToImage565(withoutGamma);
    assert.deepEqual([...imgA.words], [...imgB.words]);
    assert.deepEqual([...imgA.alpha], [...imgB.alpha]);
  });
});

describe('deriveInvertedImage565', () => {
  const srcRgba = new Uint8Array([
    255, 0, 255, 255,
    255, 255, 184, 255,
    255, 32, 8, 255,
    0, 0, 64, 255,
    0, 0, 0, 255,
  ]);

  it('matches deriveInvertedRgba including protected words and multi-step emergence', () => {
    const img = image565FromRgba(5, 1, srcRgba, { id: 'inv-src' });
    assert.deepEqual([...img.words], [MAGENTA_565, 0xfff7, 0xf901, 0x0008, 0x0000]);
    assert.equal(deriveInvertedImage565(img, 0), img);
    const inv1 = deriveInvertedImage565(img, 1);
    assert.deepEqual([...inv1.words], [MAGENTA_565, 0xfff7, 0xf901, 0xfff7, 0xffff]);
    assert.equal(inv1.id, 'inv-src::inv1');
    assert.equal(Object.isFrozen(inv1), true);
    assert.notEqual(inv1.alpha, img.alpha);
    assert.deepEqual([...inv1.alpha], [...img.alpha]);
    const inv2 = deriveInvertedImage565(img, 2);
    assert.deepEqual([...inv2.words], [MAGENTA_565, 0xfff7, 0xf901, 0xfff7, 0x0000]);
    const srcForRgba = new Uint8ClampedArray(srcRgba.length);
    srcForRgba.set(srcRgba);
    for (let px = 0; px < 5; px += 1) srcForRgba[px * 4 + 3] = img.alpha[px];
    for (const count of [0, 1, 2, 3]) {
      const expected = deriveInvertedRgba(srcForRgba, count);
      const actual = deriveInvertedImage565(img, count);
      for (let px = 0; px < 5; px += 1) {
        const o = px * 4;
        assert.equal(packRgb565(expected[o], expected[o + 1], expected[o + 2]), actual.words[px], `count ${count} pixel ${px}`);
        assert.equal(expected[o + 3], actual.alpha[px], `count ${count} pixel ${px} alpha`);
      }
    }
    assert.deepEqual([...img.words], [MAGENTA_565, 0xfff7, 0xf901, 0x0008, 0x0000]);
  });

  it('rejects invalid invert counts and invalid images', () => {
    const img = image565FromRgba(1, 1, new Uint8Array([1, 2, 3, 255]));
    assert.throws(() => deriveInvertedImage565(img, -1), RangeError);
    assert.throws(() => deriveInvertedImage565(img, 1.5), RangeError);
    assert.throws(() => deriveInvertedImage565(img, Number.NaN), RangeError);
    assert.throws(() => deriveInvertedImage565(null, 1), /png565:/);
    assert.throws(() => deriveInvertedImage565({}, 1), /png565:/);
  });
});

describe('error handling', () => {
  const validBytes = () => buildPng({
    width: 2,
    height: 1,
    colorType: 6,
    rows: [new Uint8Array([1, 2, 3, 255, 4, 5, 6, 255])],
  });

  it('rejects a bad PNG signature', () => {
    const bytes = validBytes();
    bytes[0] = 0x00;
    assert.throws(() => decodePngBytes(bytes), /png565:/);
  });

  it('rejects a truncated chunk', () => {
    const bytes = validBytes();
    assert.throws(() => decodePngBytes(bytes.subarray(0, bytes.length - 10)), /png565:/);
  });

  it('rejects unsupported bitDepth and interlace', () => {
    const deep = buildPng({
      width: 1, height: 1, colorType: 6, bitDepth: 16,
      rows: [new Uint8Array([1, 2, 3, 255])],
    });
    assert.throws(() => decodePngBytes(deep), /png565: unsupported bitDepth/);
    const interlaced = buildPng({
      width: 1, height: 1, colorType: 6, interlace: 1,
      rows: [new Uint8Array([1, 2, 3, 255])],
    });
    assert.throws(() => decodePngBytes(interlaced), /png565: unsupported interlaced PNG/);
  });

  it('rejects unsupported colorType and missing PLTE', () => {
    const gray = buildPng({
      width: 1, height: 1, colorType: 0,
      rows: [new Uint8Array([128])],
    });
    assert.throws(() => decodePngBytes(gray), /png565: unsupported colorType/);
    const noPalette = buildPng({
      width: 1, height: 1, colorType: 3,
      rows: [new Uint8Array([0])],
    });
    assert.throws(() => decodePngBytes(noPalette), /png565: missing PLTE/);
  });

  it('rejects an unknown format', () => {
    assert.throws(() => decodePngToImage565(validBytes(), { format: 'jpeg' }), /png565: unknown format/);
  });
});
