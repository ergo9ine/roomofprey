// Pure synthetic byte-array qualification. No PNG, file, Canvas, browser,
// game or guest execution. A numeric representation label is never a
// production-cause, cursor-safety or physical-display certification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRgb565Representation } from '../tools/rop-audit/rop1-parity-evidence.mjs';

const UNPROVEN = Object.freeze({
  cursor_contamination: 'NOT_ASSESSED',
  physical_display: 'NOT_PROVEN',
  full_pack_parity: 'NOT_PROVEN',
});
const SAME_BUCKET = 'SAME_RGB565_BUCKET_RGBA8_DIFFERENCE';
const UNCLASSIFIED = 'UNCLASSIFIED_RGBA8_DIFFERENCE';
const rgba = pixels => Buffer.from(pixels.flat());
const pixel = (r, g, b, a = 255) => [r, g, b, a];
const repeated = (width, height, value = pixel(0, 0, 0)) =>
  Buffer.alloc(width * height * 4).fill(Buffer.from(value));

function expected(overrides = {}) {
  return {
    rgba_different_pixels: 0,
    rgb565_different_pixels: 0,
    alpha_different_pixels: 0,
    rgba_max_channel_delta: 0,
    difference_bounds: null,
    native_canonical_expansion_mismatches: 0,
    opaque_pair: true,
    classification: 'EXACT_RGBA8',
    ...UNPROVEN,
    ...overrides,
  };
}
function compare(native, web, width, height, overrides = {}) {
  const beforeNative = Buffer.from(native), beforeWeb = Buffer.from(web);
  const result = analyzeRgb565Representation(native, web, width, height);
  assert.deepEqual(result, expected(overrides));
  assert.deepEqual(native, beforeNative, 'Classification must not normalize or overwrite native evidence');
  assert.deepEqual(web, beforeWeb, 'Classification must not normalize or overwrite web evidence');
  for (const [key, value] of Object.entries(UNPROVEN)) assert.equal(result[key], value);
  return result;
}

test('exact opaque RGBA8 has zero numeric differences without parity promotion', () => {
  const native = rgba([pixel(0, 0, 0), pixel(255, 255, 255)]);
  compare(native, Buffer.from(native), 2, 1);
});

test('canonical native plus opaque low-bit differences is only a same-bucket representation label', () => {
  compare(rgba([pixel(8, 4, 8)]), rgba([pixel(9, 5, 9)]), 1, 1, {
    rgba_different_pixels: 1,
    rgba_max_channel_delta: 1,
    difference_bounds: [0, 0, 0, 0],
    classification: SAME_BUCKET,
  });
});

test('alpha-only difference remains a difference in all existing alpha-aware metrics', () => {
  compare(rgba([pixel(8, 4, 8)]), rgba([pixel(8, 4, 8, 254)]), 1, 1, {
    rgba_different_pixels: 1,
    rgb565_different_pixels: 1,
    alpha_different_pixels: 1,
    rgba_max_channel_delta: 1,
    difference_bounds: [0, 0, 0, 0],
    opaque_pair: false,
    classification: UNCLASSIFIED,
  });
});

test('maximum channel delta includes alpha and counts each changed pixel only once', () => {
  compare(rgba([pixel(8, 4, 8)]), rgba([pixel(9, 5, 9, 191)]), 1, 1, {
    rgba_different_pixels: 1,
    rgb565_different_pixels: 1,
    alpha_different_pixels: 1,
    rgba_max_channel_delta: 64,
    difference_bounds: [0, 0, 0, 0],
    opaque_pair: false,
    classification: UNCLASSIFIED,
  });
});

test('exact translucent bytes do not become opaque or prove a display/cursor cause', () => {
  const native = rgba([pixel(8, 4, 8, 0)]);
  compare(native, Buffer.from(native), 1, 1, { opaque_pair: false });
});

test('cross-bucket RGB differences are unclassified even when both expansions are canonical', () => {
  compare(rgba([pixel(8, 4, 8)]), rgba([pixel(16, 8, 16)]), 1, 1, {
    rgba_different_pixels: 1,
    rgb565_different_pixels: 1,
    rgba_max_channel_delta: 8,
    difference_bounds: [0, 0, 0, 0],
    classification: UNCLASSIFIED,
  });
});

test('noncanonical native RGB prevents a same-bucket classification', () => {
  compare(rgba([pixel(9, 5, 9)]), rgba([pixel(8, 4, 8)]), 1, 1, {
    rgba_different_pixels: 1,
    rgba_max_channel_delta: 1,
    difference_bounds: [0, 0, 0, 0],
    native_canonical_expansion_mismatches: 1,
    classification: UNCLASSIFIED,
  });
});

test('exact noncanonical bytes are exact RGBA8 but their native canonical failure is still reported', () => {
  const native = rgba([pixel(9, 5, 9)]);
  compare(native, Buffer.from(native), 1, 1, { native_canonical_expansion_mismatches: 1 });
});

test('difference bounds are inclusive and cover sparse RGBA changes instead of an assumed origin', () => {
  const native = repeated(4, 3), web = Buffer.from(native);
  web[(0 * 4 + 3) * 4] = 7;
  web[(2 * 4 + 1) * 4 + 1] = 3;
  compare(native, web, 4, 3, {
    rgba_different_pixels: 2,
    rgba_max_channel_delta: 7,
    difference_bounds: [1, 0, 3, 2],
    classification: SAME_BUCKET,
  });
});

test('alpha-only coordinates contribute to bounds including the last image row', () => {
  const native = repeated(3, 2), web = Buffer.from(native);
  web[(0 * 3 + 2) * 4 + 3] = 0;
  web[(1 * 3 + 0) * 4 + 3] = 254;
  compare(native, web, 3, 2, {
    rgba_different_pixels: 2,
    rgb565_different_pixels: 2,
    alpha_different_pixels: 2,
    rgba_max_channel_delta: 255,
    difference_bounds: [0, 0, 2, 1],
    opaque_pair: false,
    classification: UNCLASSIFIED,
  });
});

test('canonical expansion is the declared round policy, not a bit-replication display oracle', () => {
  // Independent fixed values: buckets R3/G12/B7 round to 25/49/58.
  // Bit replication would instead produce 24/48/57 in the same buckets.
  compare(rgba([pixel(25, 49, 58)]), rgba([pixel(24, 48, 57)]), 1, 1, {
    rgba_different_pixels: 1,
    rgba_max_channel_delta: 1,
    difference_bounds: [0, 0, 0, 0],
    classification: SAME_BUCKET,
  });
});

test('numeric differences are symmetric but native-canonical admission is intentionally asymmetric', () => {
  const canonical = rgba([pixel(25, 49, 58)]), noncanonical = rgba([pixel(24, 48, 57)]);
  const forward = compare(canonical, noncanonical, 1, 1, {
    rgba_different_pixels: 1, rgba_max_channel_delta: 1,
    difference_bounds: [0, 0, 0, 0], classification: SAME_BUCKET,
  });
  const reverse = compare(noncanonical, canonical, 1, 1, {
    rgba_different_pixels: 1, rgba_max_channel_delta: 1,
    difference_bounds: [0, 0, 0, 0],
    native_canonical_expansion_mismatches: 1, classification: UNCLASSIFIED,
  });
  for (const key of ['rgba_different_pixels', 'rgb565_different_pixels', 'alpha_different_pixels',
    'rgba_max_channel_delta', 'difference_bounds']) assert.deepEqual(forward[key], reverse[key]);
});

test('canonical expansion mismatch counts pixels, not channels, and ignores alpha for that one metric', () => {
  const native = rgba([pixel(9, 5, 9), pixel(16, 8, 16, 0)]);
  compare(native, Buffer.from(native), 2, 1, {
    native_canonical_expansion_mismatches: 1, opaque_pair: false,
  });
});

test('Buffer views compare only their declared pixels and preserve surrounding sentinel bytes', () => {
  const nativeStorage = Buffer.from([77, 77, 8, 4, 8, 255, 77]);
  const webStorage = Buffer.from([66, 66, 9, 5, 9, 255, 66]);
  const beforeNative = Buffer.from(nativeStorage), beforeWeb = Buffer.from(webStorage);
  compare(nativeStorage.subarray(2, 6), webStorage.subarray(2, 6), 1, 1, {
    rgba_different_pixels: 1, rgba_max_channel_delta: 1,
    difference_bounds: [0, 0, 0, 0], classification: SAME_BUCKET,
  });
  assert.deepEqual(nativeStorage, beforeNative); assert.deepEqual(webStorage, beforeWeb);
});

test('zero, fractional, unsafe, nonnumeric and over-cap dimensions fail closed', () => {
  const b = rgba([pixel(0, 0, 0)]);
  for (const dimensions of [[0, 1], [1, 0], [-1, 1], [1, -1], [0.5, 1], [1, 0.5],
    [NaN, 1], [1, Infinity], ['1', 1], [1, undefined], [true, 1], [1n, 1],
    [Number.MAX_SAFE_INTEGER, 2], [1024, 1025], [1048577, 1]]) {
    assert.throws(() => analyzeRgb565Representation(b, b, ...dimensions));
  }
});

test('exact Buffer lengths are required and typed arrays are not silently admitted', () => {
  const b = rgba([pixel(0, 0, 0)]);
  for (const bad of [null, undefined, [], [0, 0, 0, 255], 'rgba', new Uint8Array(b),
    b.buffer, { length: 4, 0: 0, 1: 0, 2: 0, 3: 255 }]) {
    assert.throws(() => analyzeRgb565Representation(bad, b, 1, 1));
    assert.throws(() => analyzeRgb565Representation(b, bad, 1, 1));
  }
  for (const bad of [Buffer.alloc(0), Buffer.alloc(3), Buffer.alloc(5), Buffer.alloc(8)]) {
    assert.throws(() => analyzeRgb565Representation(bad, b, 1, 1));
    assert.throws(() => analyzeRgb565Representation(b, bad, 1, 1));
  }
  assert.throws(() => analyzeRgb565Representation(b, b, 1, 2));
});

test('the exact 1024-times-1024 cap is accepted without granting full image-space parity', () => {
  const native = repeated(1024, 1024);
  compare(native, native, 1024, 1024);
});

test('all 65536 synthetic RGB565 words satisfy the declared round-expansion admission', () => {
  const native = Buffer.alloc(65536 * 4);
  for (let word = 0; word < 65536; word++) {
    const r = word >>> 11, g = (word >>> 5) & 63, b = word & 31;
    native.set([Math.floor((r * 255 + 15) / 31), Math.floor((g * 255 + 31) / 63),
      Math.floor((b * 255 + 15) / 31), 255], word * 4);
  }
  compare(native, Buffer.from(native), 256, 256);
});

test('all synthetic round-expanded words versus bucket-lower bytes remain explicitly RGBA-unequal', () => {
  const native = Buffer.alloc(65536 * 4), web = Buffer.alloc(native.length);
  for (let word = 0; word < 65536; word++) {
    const r = word >>> 11, g = (word >>> 5) & 63, b = word & 31;
    native.set([Math.floor((r * 255 + 15) / 31), Math.floor((g * 255 + 31) / 63),
      Math.floor((b * 255 + 15) / 31), 255], word * 4);
    web.set([r * 8, g * 4, b * 8, 255], word * 4);
  }
  // Round equals the bucket lower value only for R/B indices 0..2 and
  // G indices 0..10: 3*11*3 = 99 exact words, not 65536 exact colors.
  compare(native, web, 256, 256, {
    rgba_different_pixels: 65536 - 99,
    rgba_max_channel_delta: 7,
    difference_bounds: [0, 0, 255, 255],
    classification: SAME_BUCKET,
  });
});
