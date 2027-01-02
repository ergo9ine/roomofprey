// Rop1Fb565 / Rop1Renderer ARM32 parity: 0-diff checks against the pure
// reference algorithms (native-alpha, native-mask, font, SCREEN5_LUT,
// UNORM display expansion) plus the pure-Node audit harness. Zero canvas
// implementations, zero DOM globals; plain `node --test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compareFb565ToNative,
  compareFb565ToRgba,
  createFb565SoftwareEnv,
  createNodeRop1Renderer,
  diffDrawLists as harnessDiffDrawLists,
  runAuditSurfaces,
} from '../../../tools/rop-audit/rop1-fb565-harness.mjs';
import { diffDrawLists } from '../../../src/packs/rop1/presentation/render/draw-list.js';
import {
  G6_DISPLAY,
  R5_DISPLAY,
  RGB565_DISPLAY_LUT,
  Rop1Fb565,
  pack565,
} from '../../../src/packs/rop1/presentation/render/fb565.js';
import { createPatchPolicy } from '../../../src/packs/rop1/domain/patches/policy.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import {
  SCREEN5_LUT,
  blendNativeScreenImageClipInBuffer,
  paintNativeAlphaImage,
  paintNativeAlphaRect,
} from '../../../src/platform/classic/native-alpha.js';
import { paintNativeMask } from '../../helpers/legacy-native-mask.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const fontData = JSON.parse(readFileSync(path.join(ROOT, 'public/assets/font.json'), 'utf8'));
const font = createBitmapFont(fontData);
const KO1 = fontData.unicodeKeys[0];
const KO2 = fontData.unicodeKeys[1234];

/** Deterministic LCG returning floats in [0, 1). */
function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Deterministic pseudo-random RGB565 words. */
function randomWords(count, seed) {
  const rng = seededRng(seed);
  const words = new Uint16Array(count);
  for (let i = 0; i < count; i += 1) words[i] = Math.floor(rng() * 65536) & 0xffff;
  return words;
}

/** Truncation working RGBA bytes for a word array (fb.toWorkingRgba form). */
function workingFromWords(words) {
  const data = new Uint8ClampedArray(words.length * 4);
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    data[i * 4] = (word >>> 11) << 3;
    data[i * 4 + 1] = ((word >>> 5) & 0x3f) << 2;
    data[i * 4 + 2] = (word & 0x1f) << 3;
    data[i * 4 + 3] = 255;
  }
  return data;
}

/** Little-endian RGB565 bytes encoded by hand (independent of fb565). */
function wordsToLeBytes(words) {
  const bytes = new Uint8Array(words.length * 2);
  for (let i = 0; i < words.length; i += 1) {
    bytes[2 * i] = words[i] & 0xff;
    bytes[2 * i + 1] = (words[i] >> 8) & 0xff;
  }
  return bytes;
}

/** Pure-JS mock ctx storing RGBA pixels (getImageData/putImageData subrects). */
function createMockCtx(width, height, initialData) {
  const data = new Uint8ClampedArray(initialData);
  return {
    canvas: { width, height },
    data,
    getImageData(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const src = ((y + row) * width + x) * 4;
        out.set(data.subarray(src, src + w * 4), row * w * 4);
      }
      return { width: w, height: h, data: out };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row += 1) {
        const dst = ((y + row) * width + x) * 4;
        data.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4), dst);
      }
    },
  };
}

/** Mock ctx capturing font fillRect runs into packed RGB565 words. */
function createRecorder(width, height) {
  const words = new Uint16Array(width * height);
  const recorder = {
    canvas: { width, height },
    fillStyle: '#000000',
    words,
    fillRect(x, y, w, h) {
      const hex = /^#([0-9a-f]{6})$/i.exec(String(recorder.fillStyle));
      assert.ok(hex, `recorder only handles #rrggbb, got ${recorder.fillStyle}`);
      const value = Number.parseInt(hex[1], 16);
      const word = pack565((value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
      for (let row = Math.trunc(y); row < Math.trunc(y + h); row += 1) {
        for (let col = Math.trunc(x); col < Math.trunc(x + w); col += 1) {
          if (col < 0 || row < 0 || col >= width || row >= height) continue;
          words[row * width + col] = word;
        }
      }
    },
  };
  return recorder;
}

/** Framebuffer of the given size preloaded with `words`. */
function makeFb(width, height, words) {
  const fb = new Rop1Fb565(width, height);
  if (words) fb.words.set(words);
  return fb;
}

/** Assert 0-diff working-bytes parity between an fb and reference RGBA. */
function assertWorkingParity(fb, referenceData, label) {
  const cmp = compareFb565ToRgba(referenceData, fb, { working: true });
  assert.equal(cmp.match, true, `${label}: first diffs ${JSON.stringify(cmp.firstDiffs.slice(0, 3))}`);
  assert.equal(cmp.diffCount, 0, label);
  assert.equal(cmp.totalPixels, fb.width * fb.height, label);
  assert.deepEqual(fb.toWorkingRgba(), referenceData, label);
}

describe('native-alpha rect parity: paintNativeAlphaRect vs fillAlphaRect', () => {
  const ALPHAS = [0, 1, 50, 105, 130, 140, 150, 190, 200, 254, 255];
  const COLORS = [[255, 0, 0], [0, 200, 40], [12, 34, 56], [255, 255, 255]];
  const W = 18;
  const H = 12;

  function runRectCase(alpha, color, rect) {
    const words = randomWords(W * H, 0x1000 + alpha * 31 + color[0]);
    const mock = createMockCtx(W, H, workingFromWords(words));
    paintNativeAlphaRect(mock, rect, alpha, color);
    const fb = makeFb(W, H, words);
    fb.fillAlphaRect(rect.x, rect.y, rect.w, rect.h, alpha, color);
    assertWorkingParity(fb, mock.data, `alpha=${alpha} color=${color} rect=${JSON.stringify(rect)}`);
  }

  it('is 0-diff across the alpha sweep, colors, and clipped rects', () => {
    for (const alpha of ALPHAS) {
      for (const color of COLORS) runRectCase(alpha, color, { x: 2, y: 1, w: 11, h: 8 });
    }
    for (const alpha of [1, 130, 255]) {
      runRectCase(alpha, [180, 90, 40], { x: -4, y: -3, w: 12, h: 9 });
      runRectCase(alpha, [180, 90, 40], { x: 12, y: 8, w: 40, h: 40 });
    }
  });

  it('alpha 0 is a no-op and never quantizes either side', () => {
    const words = randomWords(24, 7);
    const fb = makeFb(6, 4, words);
    fb.fillAlphaRect(0, 0, 6, 4, 0, [255, 255, 255]);
    assert.deepEqual(fb.words, words);
    const mock = createMockCtx(6, 4, workingFromWords(words));
    paintNativeAlphaRect(mock, { x: 0, y: 0, w: 6, h: 4 }, 0, [255, 255, 255]);
    assert.deepEqual(mock.data, workingFromWords(words));
  });
});

describe('native-alpha image parity: paintNativeAlphaImage vs blitImage', () => {
  const ALPHAS = [0, 1, 50, 105, 130, 140, 150, 190, 200, 254, 255];
  const SRC_W = 9;
  const SRC_H = 7;

  function sampleSource() {
    const rng = seededRng(4242);
    const data = new Uint8ClampedArray(SRC_W * SRC_H * 4);
    for (let i = 0; i < SRC_W * SRC_H; i += 1) {
      data[i * 4] = Math.floor(rng() * 256);
      data[i * 4 + 1] = Math.floor(rng() * 256);
      data[i * 4 + 2] = Math.floor(rng() * 256);
      data[i * 4 + 3] = i % 4 === 0 ? 0 : 40 + Math.floor(rng() * 216);
    }
    return data;
  }

  function runImageCase(alpha, x, y) {
    const W = 20;
    const H = 14;
    const words = randomWords(W * H, 0x2000 + alpha);
    const srcData = sampleSource();
    const mock = createMockCtx(W, H, workingFromWords(words));
    paintNativeAlphaImage(mock, { w: SRC_W, h: SRC_H, data: srcData }, x, y, alpha);
    const fb = makeFb(W, H, words);
    fb.blitImage({ width: SRC_W, height: SRC_H, data: srcData }, x, y, { nativeAlpha: true, alpha });
    assertWorkingParity(fb, mock.data, `alpha=${alpha} at (${x},${y})`);
  }

  it('is 0-diff across the alpha sweep', () => {
    for (const alpha of ALPHAS) runImageCase(alpha, 3, 2);
  });

  it('is 0-diff when clipped at negative and overflowing origins', () => {
    runImageCase(140, -3, -2);
    runImageCase(200, 15, 10);
    runImageCase(255, -8, 12);
  });
});

describe('native-mask parity: paintNativeMask vs maskShape', () => {
  const W = 150;
  const H = 140;
  const FULL_CLIP = { x: 0, y: 0, w: W, h: H };
  const PARTIAL_CLIP = { x: 20, y: 15, w: 80, h: 70 };

  function recordingPolicy(mode) {
    const events = [];
    const policy = createPatchPolicy({ mode, onPatchFired: (event) => events.push(event) });
    return { policy, events };
  }

  function runMaskCase({ r, clip, closedDisc, mode }) {
    const cx = 75;
    const cy = 70;
    const words = randomWords(W * H, 555);
    const mockSide = recordingPolicy(mode);
    const mock = createMockCtx(W, H, workingFromWords(words));
    paintNativeMask(mock, cx, cy, r, clip, { closedDisc, policy: mockSide.policy });
    const fbSide = recordingPolicy(mode);
    const fb = makeFb(W, H, words);
    fb.maskShape(cx, cy, r, clip, { closedDisc, policy: fbSide.policy });
    const label = `mode=${mode} closed=${closedDisc} r=${r} clip=${JSON.stringify(clip)}`;
    assertWorkingParity(fb, mock.data, label);
    assert.deepEqual(
      fbSide.events.map((e) => ({ id: e.id, site: e.site, detail: e.detail })),
      mockSide.events.map((e) => ({ id: e.id, site: e.site, detail: e.detail })),
      label,
    );
    return { fb, events: fbSide.events };
  }

  it('is 0-diff for both disc modes across radii and clips (patched policy)', () => {
    for (const r of [10, 58, 59, 60]) {
      for (const closedDisc of [false, true]) {
        runMaskCase({ r, clip: FULL_CLIP, closedDisc, mode: 'patched' });
        runMaskCase({ r, clip: PARTIAL_CLIP, closedDisc, mode: 'patched' });
      }
    }
  });

  it('strict-original keeps the half-open square even with closedDisc requested', () => {
    for (const r of [10, 60]) {
      runMaskCase({ r, clip: FULL_CLIP, closedDisc: true, mode: 'strict-original' });
      runMaskCase({ r, clip: PARTIAL_CLIP, closedDisc: false, mode: 'strict-original' });
    }
  });

  it('patched closed disc lights (cx+r, cy); native half-open blacks it', () => {
    const words = new Uint16Array(W * H).fill(0xffff);
    const paint = (closedDisc, mode) => {
      const side = recordingPolicy(mode);
      const mock = createMockCtx(W, H, workingFromWords(words));
      paintNativeMask(mock, 75, 70, 60, FULL_CLIP, { closedDisc, policy: side.policy });
      const fb = makeFb(W, H, words);
      fb.maskShape(75, 70, 60, FULL_CLIP, { closedDisc, policy: side.policy });
      assertWorkingParity(fb, mock.data, `closed=${closedDisc} mode=${mode}`);
      return { fb, events: side.events };
    };
    const closed = paint(true, 'patched');
    const half = paint(false, 'patched');
    const at = (fb) => fb.words[70 * W + (75 + 60)];
    assert.notEqual(at(closed.fb), 0xffff, 'closed disc bands the (cx+r, cy) pixel');
    assert.notEqual(at(closed.fb), 0, '(cx+r, cy) is inside the closed disc, not black');
    assert.equal(at(half.fb), 0, 'native half-open square leaves (cx+r, cy) black');
    assert.equal(closed.events.length, 2, 'both sides fired ROP1-B285');
    assert.equal(closed.events[0].id, 'ROP1-B285');
    assert.equal(half.events.length, 0, 'closedDisc false never fires');
  });
});

describe('font parity: font.drawLine/drawGlyph vs fb.drawTextLine/drawGlyph', () => {
  function assertWordsParity(fb, recorder, label) {
    const cmp = compareFb565ToNative(wordsToLeBytes(recorder.words), fb);
    assert.equal(cmp.match, true, `${label}: ${JSON.stringify(cmp.firstDiffs.slice(0, 3))}`);
    assert.equal(cmp.diffCount, 0, label);
    assert.deepEqual(fb.words, recorder.words, label);
  }

  it('drawGlyph is 0-diff for Korean, ASCII and missing glyphs', () => {
    const cases = [[KO1, 2, 3], [KO2, 0, 0], ['A', 4, 2], ['g', 1, 1], ['★', 3, 4]];
    for (const [ch, x, y] of cases) {
      const recorder = createRecorder(48, 32);
      font.drawGlyph(recorder, ch, x, y, '#ff8800');
      const fb = new Rop1Fb565(48, 32);
      const advance = fb.drawGlyph(font, ch, x, y, '#ff8800');
      assertWordsParity(fb, recorder, `glyph ${JSON.stringify(ch)}`);
      assert.equal(advance, font.glyphForChar(ch).advance, `advance ${JSON.stringify(ch)}`);
    }
  });

  it('drawTextLine is 0-diff against drawLine for mixed Korean + ASCII text', () => {
    const texts = [`${KO1}Az${KO2}9`, 'Hello-123', `${KO2}${KO1}`];
    for (const text of texts) {
      const recorder = createRecorder(160, 32);
      const expected = font.drawLine(recorder, text, 4, 3, { color: '#00ff00' });
      const fb = new Rop1Fb565(160, 32);
      const actual = fb.drawTextLine(font, text, 4, 3, { color: '#00ff00' });
      assertWordsParity(fb, recorder, `line ${JSON.stringify(text)}`);
      assert.deepEqual(actual, { width: expected.width, drawn: expected.drawn });
    }
  });

  it('centered drawTextLine matches centered drawLine exactly', () => {
    const text = `Za${KO1}b`;
    const recorder = createRecorder(160, 32);
    const expected = font.drawLine(recorder, text, 4, 3, { color: '#ff0000', align: 'center', boxWidth: 120 });
    const fb = new Rop1Fb565(160, 32);
    const actual = fb.drawTextLine(font, text, 4, 3, { color: '#ff0000', align: 'center', boxWidth: 120 });
    assertWordsParity(fb, recorder, 'centered line');
    assert.deepEqual(actual, { width: expected.width, drawn: expected.drawn });
  });
});

describe('SCREEN5_LUT mode-4 parity: blitScreenClip formula', () => {
  it('pins every SCREEN5_LUT entry to the truncating screen formula', () => {
    assert.equal(SCREEN5_LUT.length, 1024);
    for (let s = 0; s < 32; s += 1) {
      for (let d = 0; d < 32; d += 1) {
        const expected = (31 - Math.trunc(((31 - s) * (31 - d)) / 31)) << 3;
        assert.equal(SCREEN5_LUT[(s << 5) | d], expected, `s=${s} d=${d}`);
      }
    }
  });

  it('blitScreenClip is 0-diff against blendNativeScreenImageClipInBuffer', () => {
    const W = 20;
    const H = 16;
    const rng = seededRng(1234);
    const srcData = new Uint8ClampedArray(10 * 8 * 4);
    for (let i = 0; i < 80; i += 1) {
      srcData[i * 4] = Math.floor(rng() * 256);
      srcData[i * 4 + 1] = Math.floor(rng() * 256);
      srcData[i * 4 + 2] = Math.floor(rng() * 256);
      srcData[i * 4 + 3] = i % 5 === 0 ? 0 : 255;
    }
    const crop = { x: 2, y: 1, w: 7, h: 5 };
    const words = randomWords(W * H, 777);
    const reference = workingFromWords(words);
    blendNativeScreenImageClipInBuffer(reference, 0, 0, W, H, { w: 10, data: srcData }, 4, 3, crop);
    const fb = makeFb(W, H, words);
    fb.blitScreenClip({ width: 10, height: 8, data: srcData }, 4, 3, crop);
    assertWorkingParity(fb, reference, 'screen clip buffer parity');
    for (let row = 3; row < 8; row += 1) {
      for (let col = 4; col < 11; col += 1) {
        const srcIndex = (row - 3 + crop.y) * 10 + (col - 4 + crop.x);
        if (srcData[srcIndex * 4 + 3] === 0) continue;
        assert.equal((fb.words[row * W + col] >> 5) & 1, 0, 'green LSB must be dropped');
      }
    }
  });

  it('matches a hand-computed screen-blend pixel exactly', () => {
    const dstWord = (9 << 11) | (37 << 5) | 21;
    const sR5 = 20;
    const sG6 = 40;
    const sB5 = 7;
    const srcPixel = new Uint8ClampedArray([(sR5 << 3) | 7, (sG6 << 2) | 3, (sB5 << 3) | 5, 255]);
    const fb = makeFb(1, 1, new Uint16Array([dstWord]));
    fb.blitScreenClip({ width: 1, height: 1, data: srcPixel }, 0, 0, { x: 0, y: 0, w: 1, h: 1 });
    const expected = pack565(
      SCREEN5_LUT[(sR5 << 5) | (dstWord >>> 11)],
      SCREEN5_LUT[((sG6 >> 1) << 5) | (((dstWord >>> 5) & 0x3f) >> 1)],
      SCREEN5_LUT[(sB5 << 5) | (dstWord & 0x1f)],
    );
    assert.equal(fb.words[0], expected);
    assert.equal((fb.words[0] >> 5) & 1, 0, 'green LSB dropped by the 5-bit table');
  });
});

describe('display expansion parity: RGB565_DISPLAY_LUT / toDisplayRgba', () => {
  function expectedDisplay(word) {
    return [
      Math.round(((word >>> 11) & 0x1f) * 255 / 31),
      Math.round(((word >>> 5) & 0x3f) * 255 / 63),
      Math.round((word & 0x1f) * 255 / 31),
      255,
    ];
  }

  it('pins R5/G6 tables and expands all 65536 codewords with 0 mismatches', () => {
    assert.equal(RGB565_DISPLAY_LUT.length, 65536);
    for (let i = 0; i < 32; i += 1) assert.equal(R5_DISPLAY[i], Math.round((i * 255) / 31));
    for (let i = 0; i < 64; i += 1) assert.equal(G6_DISPLAY[i], Math.round((i * 255) / 63));
    const fb = new Rop1Fb565(256, 256);
    for (let i = 0; i < 65536; i += 1) fb.words[i] = i;
    const out = fb.toDisplayRgba();
    const lutBytes = new Uint8Array(RGB565_DISPLAY_LUT.buffer, RGB565_DISPLAY_LUT.byteOffset, 65536 * 4);
    let mismatches = 0;
    for (let word = 0; word < 65536; word += 1) {
      const exp = expectedDisplay(word);
      const o = word * 4;
      if (out[o] !== exp[0] || out[o + 1] !== exp[1] || out[o + 2] !== exp[2] || out[o + 3] !== 255) {
        mismatches += 1;
      }
      if (lutBytes[o] !== exp[0] || lutBytes[o + 1] !== exp[1] || lutBytes[o + 2] !== exp[2] || lutBytes[o + 3] !== 255) {
        mismatches += 1;
      }
    }
    assert.equal(mismatches, 0);
  });

  it('toWorkingRgba keeps truncation expansion (not UNORM)', () => {
    const fb = makeFb(3, 1, new Uint16Array([0xffff, 0x0000, (3 << 11) | (5 << 5) | 7]));
    assert.deepEqual([...fb.toWorkingRgba()], [248, 252, 248, 255, 0, 0, 0, 255, 24, 20, 56, 255]);
    assert.deepEqual([...fb.toDisplayRgba().subarray(8, 12)], expectedDisplay((3 << 11) | (5 << 5) | 7));
  });
});

describe('compare helpers: 1-bit detection and firstDiffs cap', () => {
  const W = 8;
  const H = 6;

  function patternFb() {
    const words = Uint16Array.from({ length: W * H }, (_, i) => (i * 0x1111) & 0xffff);
    return makeFb(W, H, words);
  }

  it('compareFb565ToNative reports a perfect match with zero deltas', () => {
    const fb = patternFb();
    const cmp = compareFb565ToNative(fb.toRgb565LeBytes(), fb);
    assert.deepEqual(cmp, { match: true, diffCount: 0, totalPixels: 48, maxChannelDelta: 0, firstDiffs: [] });
  });

  it('compareFb565ToNative pinpoints a single flipped blue LSB', () => {
    const fb = patternFb();
    const bytes = fb.toRgb565LeBytes();
    const mutated = Uint8Array.from(bytes);
    mutated[2 * 13] ^= 1;
    const cmp = compareFb565ToNative(mutated, fb);
    assert.equal(cmp.match, false);
    assert.equal(cmp.diffCount, 1);
    assert.equal(cmp.totalPixels, 48);
    assert.equal(cmp.maxChannelDelta, 8);
    assert.deepEqual(cmp.firstDiffs, [{
      x: 5, y: 1, nativeWord: fb.words[13] ^ 1, actualWord: fb.words[13],
    }]);
  });

  it('compareFb565ToNative caps firstDiffs at 20 while counting all diffs', () => {
    const fb = patternFb();
    const mutated = Uint8Array.from(fb.toRgb565LeBytes());
    for (let i = 0; i < 30; i += 1) mutated[2 * i] ^= 0xff;
    const cmp = compareFb565ToNative(mutated, fb);
    assert.equal(cmp.match, false);
    assert.equal(cmp.diffCount, 30);
    assert.equal(cmp.firstDiffs.length, 20);
    assert.equal(cmp.firstDiffs[0].x, 0);
    assert.equal(cmp.firstDiffs[0].y, 0);
    assert.equal(cmp.firstDiffs[19].x, 3);
    assert.equal(cmp.firstDiffs[19].y, 2);
  });

  it('compareFb565ToRgba detects a 1-count channel change in display and working modes', () => {
    const fb = patternFb();
    const display = fb.toDisplayRgba();
    assert.equal(compareFb565ToRgba(display, fb).match, true);
    const mutated = Uint8ClampedArray.from(display);
    mutated[13 * 4 + 1] ^= 1;
    const cmp = compareFb565ToRgba(mutated, fb);
    assert.equal(cmp.match, false);
    assert.equal(cmp.diffCount, 1);
    assert.equal(cmp.maxChannelDelta, 1);
    assert.deepEqual(cmp.firstDiffs, [{
      x: 5,
      y: 1,
      expected: [...display.subarray(13 * 4, 13 * 4 + 4)],
      actual: [...mutated.subarray(13 * 4, 13 * 4 + 4)],
    }]);
    const workingCmp = compareFb565ToRgba(fb.toWorkingRgba(), fb, { working: true });
    assert.equal(workingCmp.match, true);
    assert.equal(workingCmp.diffCount, 0);
  });

  it('compareFb565ToRgba caps firstDiffs at 20 and counts every differing pixel', () => {
    const fb = patternFb();
    const mutated = Uint8ClampedArray.from(fb.toDisplayRgba());
    for (let i = 0; i < 25; i += 1) mutated[i * 4] ^= 1;
    const cmp = compareFb565ToRgba(mutated, fb);
    assert.equal(cmp.diffCount, 25);
    assert.equal(cmp.firstDiffs.length, 20);
    assert.equal(cmp.maxChannelDelta, 1);
  });

  it('both compare helpers reject wrong-sized buffers', () => {
    const fb = patternFb();
    assert.throws(() => compareFb565ToNative(new Uint8Array(4), fb), RangeError);
    assert.throws(() => compareFb565ToRgba(new Uint8Array(8), fb), RangeError);
    assert.throws(() => compareFb565ToNative(fb.toRgb565LeBytes(), null), TypeError);
  });
});

describe('createNodeRop1Renderer pure-Node smoke (real public/assets bytes)', () => {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, 'public/assets/manifest.json'), 'utf8'));

  it('builds a null-canvas renderer with an fs-backed byte source', async () => {
    const renderer = createNodeRop1Renderer(ROOT, { font });
    assert.equal(renderer.canvas, null);
    assert.equal(renderer.presentation, null);
    assert.equal(renderer.nativeRgb565Presentation, true);
    assert.equal(renderer.fb.width, 240);
    assert.equal(renderer.fb.height, 400);
    assert.equal(renderer.font, font);
    const fetchBytes = renderer.assetStore.fetchBytes;
    const abs = await fetchBytes('/assets/font.json');
    const rel = await fetchBytes('assets/font.json');
    assert.ok(abs.length > 1000);
    assert.deepEqual(rel, abs);
  });

  it('rejects asset URLs that escape the root', async () => {
    const renderer = createNodeRop1Renderer(ROOT);
    const fetchBytes = renderer.assetStore.fetchBytes;
    await assert.rejects(fetchBytes('/assets/../../package.json'), /escapes root/);
    await assert.rejects(fetchBytes('assets/../../../etc/passwd'), /escapes root/);
  });

  it('lazily loads the real font when opts.font is true', async () => {
    const renderer = createNodeRop1Renderer(ROOT, { font: true });
    const loaded = await renderer.fontReady;
    assert.equal(renderer.font, loaded);
    assert.equal(loaded.glyphForChar('A').kind, 'ascii');
    assert.equal(loaded.glyphForChar(KO1).kind, 'korean');
  });

  it('loads a real PNG and renders a 0-diff scene through the harness', async () => {
    const renderer = createNodeRop1Renderer(ROOT, { font });
    const pngItem = manifest.images.find((im) => im.format === 'png');
    assert.ok(pngItem, 'manifest carries a png image');
    const image = await renderer.loadImage(pngItem.src, pngItem.format);
    assert.equal(image.kind, 'rop1-image565');
    assert.equal(image.width, pngItem.width);
    assert.equal(image.height, pngItem.height);
    renderer.clear();
    renderer.fb.fillAlphaRect(8, 8, 100, 50, 140, [200, 120, 40]);
    renderer.fb.blitImage(image, 16, 80, { nativeAlpha: true, alpha: 190 });
    const policy = createPatchPolicy({ mode: 'patched' });
    renderer.fb.maskShape(120, 220, 60, { x: 0, y: 120, w: 240, h: 200 }, { closedDisc: true, policy });
    renderer.drawRunText(`${KO1}Aa`, 12, 330, '#ffffff', 'left');
    const bytes = renderer.toRgb565Bytes();
    assert.equal(bytes.length, 240 * 400 * 2);
    const cmp = compareFb565ToNative(bytes, renderer.fb);
    assert.equal(cmp.match, true);
    assert.equal(cmp.diffCount, 0);
    assert.equal(cmp.totalPixels, 240 * 400);
    let nonZero = 0;
    for (const word of renderer.fb.words) if (word !== 0) nonZero += 1;
    assert.ok(nonZero > 0, 'scene painted non-zero pixels');
  });

  it('runs with zero DOM globals and re-exports diffDrawLists', () => {
    assert.equal(typeof globalThis.document, 'undefined');
    assert.equal(typeof globalThis.window, 'undefined');
    assert.equal(typeof createNodeRop1Renderer, 'function');
    assert.equal(harnessDiffDrawLists, diffDrawLists);
    const a = [{ op: 'clear', word: 0 }, { op: 'fillRect565', x: 1, y: 2, w: 3, h: 4, word: 5 }];
    const same = harnessDiffDrawLists(a, JSON.parse(JSON.stringify(a)));
    assert.equal(same.equal, true);
    const changed = JSON.parse(JSON.stringify(a));
    changed[1].word = 6;
    const diff = harnessDiffDrawLists(a, changed);
    assert.equal(diff.equal, false);
    assert.equal(diff.firstDiff.field, 'word');
    assert.equal(diff.firstDiff.expected, 5);
    assert.equal(diff.firstDiff.actual, 6);
  });
});

describe('createFb565SoftwareEnv pure-Node software environment', () => {
  it('loads the real manifest and resolves asset bytes under public/', async () => {
    const env = createFb565SoftwareEnv(ROOT);
    assert.equal(env.root, path.resolve(ROOT));
    assert.ok(Array.isArray(env.manifest.images));
    assert.ok(env.manifest.images.some((item) => item.format === 'png'));
    const abs = await env.fetchBytes('/assets/font.json');
    const rel = await env.fetchBytes('assets/font.json');
    assert.ok(abs.length > 1000);
    assert.deepEqual(rel, abs);
  });

  it('createCanvas returns an RGB565-backed canvas with a 2d context', () => {
    const env = createFb565SoftwareEnv(ROOT);
    const canvas = env.createCanvas(240, 400);
    assert.equal(canvas.width, 240);
    assert.equal(canvas.height, 400);
    assert.ok(canvas.fb instanceof Rop1Fb565);
    assert.equal(canvas.fb.words.length, 240 * 400);
    const ctx = canvas.getContext('2d');
    assert.equal(ctx.canvas, canvas);
    assert.equal(ctx.fb, canvas.fb);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 4, 4);
    assert.notEqual(canvas.fb.words[0], 0);
    const small = env.createCanvas(8, 6);
    assert.deepEqual([small.width, small.height, small.fb.words.length], [8, 6, 48]);
  });

  it('loadFont reads the real bitmap font synchronously (and awaited)', async () => {
    const env = createFb565SoftwareEnv(ROOT);
    const loaded = env.loadFont();
    assert.equal(typeof loaded.glyphForChar, 'function');
    assert.equal(loaded.glyphForChar('A').kind, 'ascii');
    assert.equal(loaded.glyphForChar(KO1).kind, 'korean');
    const awaited = await env.loadFont();
    assert.equal(awaited.glyphForChar(KO2).kind, 'korean');
  });

  it('createRenderer delegates to the null-canvas Node renderer', async () => {
    const env = createFb565SoftwareEnv(ROOT);
    const renderer = env.createRenderer({ font: true });
    assert.equal(renderer.canvas, null);
    assert.equal(renderer.fb.width, 240);
    assert.equal(renderer.fb.height, 400);
    const loaded = await renderer.fontReady;
    assert.equal(renderer.font, loaded);
    const bare = env.createRenderer();
    assert.equal(bare.canvas, null);
    assert.equal(bare.fb.width, 240);
  });

  it('fetchBytes rejects traversal escapes and non-file URLs', async () => {
    const env = createFb565SoftwareEnv(ROOT);
    await assert.rejects(env.fetchBytes('/assets/../../package.json'), /escapes root/);
    await assert.rejects(env.fetchBytes('assets/../../../etc/passwd'), /escapes root/);
    await assert.rejects(env.fetchBytes('../package.json'), /escapes root/);
    await assert.rejects(env.fetchBytes('https://example.com/x.png'), /refusing non-file asset URL/);
  });

  it('accepts a file URL root and still resolves the manifest', () => {
    const env = createFb565SoftwareEnv(new URL('../../../', import.meta.url));
    assert.equal(path.resolve(env.root), path.resolve(ROOT));
    assert.ok(Array.isArray(env.manifest.images));
  });
});

describe('multi-surface audit: nine Pack-1 categories render deterministically', () => {
  const EXPECTED = [
    'splash', 'title', 'map-hud-spotlight', 'dialogue', 'choice',
    'common-notice', 'notebook', 'terminal', 'minigame-popup',
  ];

  it('runAuditSurfaces passes schema, non-zero, and 0-diff repeat checks', async () => {
    const summary = await runAuditSurfaces(ROOT);
    assert.equal(summary.ok, true);
    assert.equal(summary.mode, 'audit-surfaces');
    assert.equal(summary.totalSurfaces, 9);
    assert.equal(summary.surfacesPassed, 9);
    assert.deepEqual(summary.surfaces.map((surface) => surface.name), EXPECTED);
    for (const surface of summary.surfaces) {
      assert.equal(surface.schema, 'rop1-draw-list/1', surface.name);
      assert.ok(surface.nonZeroPixels > 0, `${surface.name}: nonZeroPixels`);
      assert.equal(surface.match, true, `${surface.name}: repeat match`);
      assert.equal(surface.diffCount, 0, `${surface.name}: diffCount`);
      assert.equal(surface.ok, true, surface.name);
      assert.ok(surface.ops > 0, `${surface.name}: ops`);
    }
  });

  it('--audit-surfaces CLI exits 0 with the compact JSON summary', () => {
    const harness = path.join(ROOT, 'tools/rop-audit/rop1-fb565-harness.mjs');
    const out = execFileSync(process.execPath, [harness, '--audit-surfaces'], { cwd: ROOT, encoding: 'utf8' });
    const summary = JSON.parse(out.trim().split('\n').at(-1));
    assert.equal(summary.ok, true);
    assert.equal(summary.mode, 'audit-surfaces');
    assert.equal(summary.surfacesPassed, 9);
    assert.equal(summary.totalSurfaces, 9);
    assert.deepEqual(summary.surfaces.map((surface) => surface.name), EXPECTED);
  });
});
