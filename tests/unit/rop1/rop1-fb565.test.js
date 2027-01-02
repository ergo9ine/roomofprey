// rop1 fb565: 0-diff parity vs native-alpha / native-mask / font / display.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { describe, it } from 'node:test';
import {
  G6_DISPLAY,
  R5_DISPLAY,
  ROP1_FB_HEIGHT,
  ROP1_FB_WIDTH,
  Rop1Fb565,
  createFb565ContextShim,
  pack565,
  parseCssColor,
} from '../../../src/packs/rop1/presentation/render/fb565.js';
import {
  blendNativeAlphaRectInBuffer,
  blendNativeScreenImageClipInBuffer,
  paintNativeAlphaImage,
  paintNativeAlphaRect,
} from '../../../src/platform/classic/native-alpha.js';
import { paintNativeMask } from '../../helpers/legacy-native-mask.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { drawLaidOutPage, layoutText } from '../../../src/platform/classic/text.js';
import { createPatchPolicy, setActivePatchPolicy } from '../../../src/packs/rop1/domain/patches/policy.js';
import { probeDrawableOnContext } from '../../../src/packs/rop1/domain/native-choice-state.js';

function rng32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomWords(count, rng) {
  const words = new Uint16Array(count);
  for (let i = 0; i < count; i += 1) words[i] = Math.floor(rng() * 65536) & 0xffff;
  return words;
}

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

function localPack(r, g, b) {
  return (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)) & 0xffff;
}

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
      const word = localPack((value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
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

function createMockCanvas(width, height, pixels) {
  const canvas = {
    width,
    height,
    pixels: new Uint8ClampedArray(pixels),
    getContext(kind) {
      assert.equal(kind, '2d');
      return {
        getImageData(x, y, w, h) {
          const data = new Uint8ClampedArray(w * h * 4);
          for (let row = 0; row < h; row += 1) {
            const src = ((y + row) * width + x) * 4;
            data.set(canvas.pixels.subarray(src, src + w * 4), row * w * 4);
          }
          return { width: w, height: h, data };
        },
      };
    },
  };
  return canvas;
}

const fontData = JSON.parse(readFileSync(new URL('../../../public/assets/font.json', import.meta.url), 'utf8'));
const font = createBitmapFont(fontData);
const KOREAN_CHAR = fontData.unicodeKeys[0];
const KOREAN_CHAR_2 = fontData.unicodeKeys[1234];

function recordingPolicy(mode) {
  const events = [];
  const policy = createPatchPolicy({ mode, onPatchFired: (event) => events.push(event) });
  return { policy, events };
}

describe('constants and colour helpers', () => {
  it('pins framebuffer defaults and fields', () => {
    assert.equal(ROP1_FB_WIDTH, 240);
    assert.equal(ROP1_FB_HEIGHT, 400);
    const fb = new Rop1Fb565();
    assert.equal(fb.kind, 'rop1-fb565');
    assert.equal(fb.width, 240);
    assert.equal(fb.height, 400);
    assert.equal(fb.words.length, 240 * 400);
    assert.deepEqual(fb.clip, { x: 0, y: 0, w: 240, h: 400 });
    assert.deepEqual(fb._clipStack, []);
    assert.ok(fb.words.every((word) => word === 0));
  });

  it('pins pack565', () => {
    assert.equal(pack565(255, 255, 255), 0xffff);
    assert.equal(pack565(0, 0, 0), 0);
    assert.equal(pack565(248, 0, 0), 0xf800);
    assert.equal(pack565(0, 252, 0), 0x07e0);
    assert.equal(pack565(0, 0, 248), 0x001f);
    assert.equal(pack565(255, 128, 7), localPack(255, 128, 7));
  });

  it('parses every documented colour form', () => {
    assert.deepEqual(parseCssColor('#f00'), [255, 0, 0, 255]);
    assert.deepEqual(parseCssColor('#FF8800'), [255, 136, 0, 255]);
    assert.deepEqual(parseCssColor('#ff880080'), [255, 136, 0, 128]);
    assert.deepEqual(parseCssColor('rgb(10, 20, 30)'), [10, 20, 30, 255]);
    assert.deepEqual(parseCssColor('rgba(10,20,30,0.5)'), [10, 20, 30, 128]);
    assert.deepEqual(parseCssColor('rgba(10,20,30,0)'), [10, 20, 30, 0]);
    assert.deepEqual(parseCssColor('black'), [0, 0, 0, 255]);
    assert.deepEqual(parseCssColor('white'), [255, 255, 255, 255]);
    assert.deepEqual(parseCssColor('red'), [255, 0, 0, 255]);
    assert.deepEqual(parseCssColor('green'), [0, 128, 0, 255]);
    assert.deepEqual(parseCssColor('blue'), [0, 0, 255, 255]);
    assert.deepEqual(parseCssColor('gray'), [128, 128, 128, 255]);
    assert.deepEqual(parseCssColor('grey'), [128, 128, 128, 255]);
    assert.deepEqual(parseCssColor('yellow'), [255, 255, 0, 255]);
    assert.deepEqual(parseCssColor('transparent'), [0, 0, 0, 0]);
    assert.deepEqual(parseCssColor(0xff8800), [255, 136, 0, 255]);
    assert.deepEqual(parseCssColor([1, 2, 3]), [1, 2, 3, 255]);
    assert.deepEqual(parseCssColor([1, 2, 3, 4]), [1, 2, 3, 4]);
  });

  it('throws TypeError on unparseable colours', () => {
    for (const bad of ['bogus', '#12345', '#ggg', 'rgb(1,2)', '', null, undefined, {}, true]) {
      assert.throws(() => parseCssColor(bad), TypeError, String(bad));
    }
  });
});

describe('fillAlphaRect parity with blendNativeAlphaRectInBuffer', () => {
  it('is 0-diff over random pixels, alphas and rects', () => {
    const rng = rng32(0x5eed);
    const W = 24;
    const H = 20;
    const rects = [
      { x: 1, y: 1, w: 10, h: 8 },
      { x: -3, y: -2, w: 12, h: 10 },
      { x: 5, y: 0, w: 100, h: 100 },
      { x: 0, y: 0, w: W, h: H },
    ];
    const colors = [[0, 0, 0], [255, 255, 255], [10, 200, 30]];
    for (const alpha of [0, 1, 17, 128, 200, 254, 255]) {
      for (const rect of rects) {
        for (const color of colors) {
          const words = randomWords(W * H, rng);
          const reference = workingFromWords(words);
          blendNativeAlphaRectInBuffer(reference, 0, 0, W, H, rect, alpha, color);
          const fb = new Rop1Fb565(W, H);
          fb.words.set(words);
          fb.fillAlphaRect(rect.x, rect.y, rect.w, rect.h, alpha, color);
          assert.deepEqual(fb.toWorkingRgba(), reference, `alpha=${alpha} rect=${JSON.stringify(rect)}`);
        }
      }
    }
  });

  it('alpha 0 is a no-op and must not quantize', () => {
    const fb = new Rop1Fb565(4, 3);
    fb.words.set(randomWords(12, rng32(7)));
    const before = new Uint16Array(fb.words);
    fb.fillAlphaRect(0, 0, 4, 3, 0, [255, 255, 255]);
    assert.deepEqual(fb.words, before);
  });

  it('honours the clip rectangle', () => {
    const fb = new Rop1Fb565(8, 6);
    fb.clear(0xffff);
    fb.setClip(2, 1, 3, 3);
    fb.fillAlphaRect(0, 0, 8, 6, 255, [0, 0, 0]);
    assert.equal(fb.words[0], 0xffff);
    assert.equal(fb.words[1 * 8 + 2], 0, '255 alpha black fill darkens inside clip');
    assert.equal(fb.words[1 * 8 + 5], 0xffff);
  });
});

describe('clip stack and basic fills', () => {
  it('intersects, saves, restores and resets', () => {
    const fb = new Rop1Fb565(10, 10);
    fb.setClip(2, 2, 20, 20);
    assert.deepEqual(fb.clip, { x: 2, y: 2, w: 8, h: 8 });
    fb.saveClip();
    fb.setClip(0, 0, 9, 9);
    assert.deepEqual(fb.clip, { x: 2, y: 2, w: 7, h: 7 });
    fb.restoreClip();
    assert.deepEqual(fb.clip, { x: 2, y: 2, w: 8, h: 8 });
    fb.restoreClip();
    assert.deepEqual(fb.clip, { x: 2, y: 2, w: 8, h: 8 }, 'empty restore is a no-op');
    fb.resetClip();
    assert.deepEqual(fb.clip, { x: 0, y: 0, w: 10, h: 10 });
    fb.setClip(50, 50, 5, 5);
    assert.deepEqual(fb.clip, { x: 50, y: 50, w: 0, h: 0 });
  });

  it('fillRect565 clips, truncates and ignores empty rects', () => {
    const fb = new Rop1Fb565(6, 5);
    fb.fillRect565(-2, -1, 4, 3, 0x1234);
    fb.fillRect565(4.9, 3.9, 5, 5, 0xabcd);
    fb.fillRect565(0, 0, 0, 4, 0xffff);
    fb.fillRect565(0, 0, -3, 2, 0xffff);
    const expected = new Uint16Array(30);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) expected[row * 6 + col] = 0x1234;
    }
    for (let row = 3; row < 5; row += 1) {
      for (let col = 4; col < 6; col += 1) expected[row * 6 + col] = 0xabcd;
    }
    assert.deepEqual(fb.words, expected);
  });

  it('clear fills everything ignoring the clip', () => {
    const fb = new Rop1Fb565(4, 3);
    fb.setClip(1, 1, 1, 1);
    fb.clear(0x7777);
    assert.ok(fb.words.every((word) => word === 0x7777));
    fb.clear();
    assert.ok(fb.words.every((word) => word === 0));
  });

  it('fillRectRgb handles opaque, /255 partial and zero alpha', () => {
    const fb = new Rop1Fb565(3, 1);
    fb.fillRectRgb(0, 0, 1, 1, '#ff0000');
    fb.fillRectRgb(1, 0, 1, 1, [255, 0, 0, 128]);
    fb.fillRectRgb(2, 0, 1, 1, [255, 0, 0, 0]);
    assert.equal(fb.words[0], 0xf800);
    assert.equal(fb.words[1], localPack(128, 0, 0));
    assert.equal(fb.words[2], 0);
    const fb2 = new Rop1Fb565(1, 1);
    fb2.fillRectRgb(0, 0, 1, 1, '#ff000080');
    assert.equal(fb2.words[0], localPack(128, 0, 0));
  });
});

describe('blitImage', () => {
  function sampleSource() {
    const rng = rng32(42);
    const data = new Uint8ClampedArray(8 * 6 * 4);
    for (let i = 0; i < 48; i += 1) {
      data[i * 4] = Math.floor(rng() * 256);
      data[i * 4 + 1] = Math.floor(rng() * 256);
      data[i * 4 + 2] = Math.floor(rng() * 256);
      data[i * 4 + 3] = i % 7 === 0 ? 0 : Math.floor(rng() * 256);
    }
    return data;
  }

  it('nativeAlpha is 0-diff against paintNativeAlphaImage', () => {
    const W = 16;
    const H = 12;
    const rng = rng32(99);
    const srcData = sampleSource();
    for (const alpha of [0, 1, 63, 128, 200, 254]) {
      const words = randomWords(W * H, rng);
      const mock = createMockCtx(W, H, workingFromWords(words));
      paintNativeAlphaImage(mock, { w: 8, h: 6, data: srcData }, 3, 2, alpha);
      const fb = new Rop1Fb565(W, H);
      fb.words.set(words);
      fb.blitImage({ width: 8, height: 6, data: srcData }, 3, 2, { nativeAlpha: true, alpha });
      assert.deepEqual(fb.toWorkingRgba(), mock.data, `alpha=${alpha}`);
    }
  });

  it('opaque alpha copies quantized words; non-native partial blends /255', () => {
    const fb = new Rop1Fb565(2, 1);
    fb.blitImage({ width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128]) }, 0, 0);
    assert.equal(fb.words[0], 0xf800);
    assert.equal(fb.words[1], localPack(0, 128, 0));
    const fb2 = new Rop1Fb565(1, 1);
    fb2.blitImage({ w: 1, h: 1, data: new Uint8ClampedArray([255, 0, 0, 128]) }, 0, 0);
    assert.equal(fb2.words[0], localPack(128, 0, 0));
    const fb3 = new Rop1Fb565(1, 1);
    fb3.blitImage({ width: 1, height: 1, data: new Uint8ClampedArray([200, 100, 50, 255]) }, 0, 0, { alpha: 128 });
    const eff = 128;
    const expected = localPack(
      Math.round((200 * eff + 0) / 255),
      Math.round((100 * eff + 0) / 255),
      Math.round((50 * eff + 0) / 255),
    );
    assert.equal(fb3.words[0], expected);
  });

  it('supports Image565, fb565 and {fb} sources, flips and scaling', () => {
    const red = 0xf800;
    const green = 0x07e0;
    const blue = 0x001f;
    const white = 0xffff;
    const img = {
      kind: 'rop1-image565', width: 2, height: 2,
      words: new Uint16Array([red, green, blue, white]),
      alpha: new Uint8Array([255, 255, 255, 255]),
    };
    const plain = new Rop1Fb565(2, 2);
    plain.blitImage(img, 0, 0);
    assert.deepEqual(plain.words, new Uint16Array([red, green, blue, white]));

    const flipped = new Rop1Fb565(2, 2);
    flipped.blitImage(img, 0, 0, { flipH: true, flipV: true });
    assert.deepEqual(flipped.words, new Uint16Array([white, blue, green, red]));

    const scaled = new Rop1Fb565(4, 4);
    scaled.blitImage(img, 0, 0, { dw: 4, dh: 4 });
    assert.deepEqual(scaled.words, new Uint16Array([
      red, red, green, green,
      red, red, green, green,
      blue, blue, white, white,
      blue, blue, white, white,
    ]));

    const srcFb = new Rop1Fb565(2, 2);
    srcFb.words.set([red, green, blue, white]);
    const viaFb = new Rop1Fb565(2, 2);
    viaFb.blitImage({ fb: srcFb }, 0, 0);
    assert.deepEqual(viaFb.words, new Uint16Array([red, green, blue, white]));
    const viaInstance = new Rop1Fb565(2, 2);
    viaInstance.blitImage(srcFb, 0, 0);
    assert.deepEqual(viaInstance.words, new Uint16Array([red, green, blue, white]));

    const big = {
      kind: 'rop1-image565', width: 4, height: 4,
      words: Uint16Array.from({ length: 16 }, (_, i) => i * 0x1111),
      alpha: new Uint8Array(16).fill(255),
    };
    const down = new Rop1Fb565(2, 2);
    down.blitImage(big, 0, 0, { dw: 2, dh: 2 });
    assert.deepEqual(down.words, new Uint16Array([big.words[0], big.words[2], big.words[8], big.words[10]]));

    const cropped = new Rop1Fb565(2, 2);
    cropped.blitImage(big, 0, 0, { sx: 1, sy: 1, sw: 2, sh: 2 });
    assert.deepEqual(cropped.words, new Uint16Array([big.words[5], big.words[6], big.words[9], big.words[10]]));
  });

  it('throws on unsupported sources', () => {
    const fb = new Rop1Fb565(2, 2);
    assert.throws(() => fb.blitImage(null, 0, 0), TypeError);
    assert.throws(() => fb.blitImage({ id: 'nope' }, 0, 0), TypeError);
  });
});

describe('blitScreenClip parity', () => {
  it('is 0-diff against blendNativeScreenImageClipInBuffer (green LSB drop)', () => {
    const W = 20;
    const H = 16;
    const rng = rng32(1234);
    const srcData = new Uint8ClampedArray(10 * 8 * 4);
    for (let i = 0; i < 80; i += 1) {
      srcData[i * 4] = Math.floor(rng() * 256);
      srcData[i * 4 + 1] = Math.floor(rng() * 256);
      srcData[i * 4 + 2] = Math.floor(rng() * 256);
      srcData[i * 4 + 3] = i % 5 === 0 ? 0 : 255;
    }
    const crop = { x: 2, y: 1, w: 7, h: 5 };
    const words = randomWords(W * H, rng);
    const reference = workingFromWords(words);
    blendNativeScreenImageClipInBuffer(reference, 0, 0, W, H, { w: 10, data: srcData }, 4, 3, crop);
    const fb = new Rop1Fb565(W, H);
    fb.words.set(words);
    fb.blitScreenClip({ width: 10, height: 8, data: srcData }, 4, 3, crop);
    assert.deepEqual(fb.toWorkingRgba(), reference);

    const imgWords = new Uint16Array(80);
    const imgAlpha = new Uint8Array(80);
    for (let i = 0; i < 80; i += 1) {
      imgWords[i] = localPack(srcData[i * 4], srcData[i * 4 + 1], srcData[i * 4 + 2]);
      imgAlpha[i] = srcData[i * 4 + 3];
    }
    const fb2 = new Rop1Fb565(W, H);
    fb2.words.set(words);
    fb2.blitScreenClip({ kind: 'rop1-image565', width: 10, height: 8, words: imgWords, alpha: imgAlpha }, 4, 3, crop);
    assert.deepEqual(fb2.toWorkingRgba(), reference);

    for (let row = 3; row < 8; row += 1) {
      for (let col = 4; col < 11; col += 1) {
        const srcIndex = (row - 3 + crop.y) * 10 + (col - 4 + crop.x);
        if (srcData[srcIndex * 4 + 3] === 0) continue;
        assert.equal((fb.words[row * W + col] >> 5) & 1, 0, 'green LSB must be dropped');
      }
    }
  });
});

describe('maskShape parity with paintNativeMask', () => {
  const W = 24;
  const H = 20;

  function runCase({ cx, cy, r, clip, closedDisc, mode }) {
    const rng = rng32(555);
    const words = randomWords(W * H, rng);
    const mockSide = recordingPolicy(mode);
    const mock = createMockCtx(W, H, workingFromWords(words));
    paintNativeMask(mock, cx, cy, r, clip, { closedDisc, policy: mockSide.policy });
    const fbSide = recordingPolicy(mode);
    const fb = new Rop1Fb565(W, H);
    fb.words.set(words);
    fb.maskShape(cx, cy, r, clip, { closedDisc, policy: fbSide.policy });
    assert.deepEqual(fb.toWorkingRgba(), mock.data, `${mode} closed=${closedDisc} r=${r} c=(${cx},${cy})`);
    assert.deepEqual(
      fbSide.events.map((event) => ({ id: event.id, site: event.site, detail: event.detail })),
      mockSide.events.map((event) => ({ id: event.id, site: event.site, detail: event.detail })),
    );
    return { fb, fbEvents: fbSide.events };
  }

  it('patched closedDisc lights the closed disc and fires ROP1-B285', () => {
    const { fbEvents } = runCase({
      cx: 12, cy: 10, r: 18, clip: { x: 0, y: 0, w: W, h: H }, closedDisc: true, mode: 'patched',
    });
    assert.equal(fbEvents.length, 1);
    assert.equal(fbEvents[0].id, 'ROP1-B285');
    assert.equal(fbEvents[0].site, 'nativeMask.paintNativeMask.closedDisc');
    assert.deepEqual(fbEvents[0].detail, { x: 12, y: 10, radius: 18 });
  });

  it('strict-original keeps the native half-open square without firing', () => {
    const { fbEvents } = runCase({
      cx: 12, cy: 10, r: 18, clip: { x: 0, y: 0, w: W, h: H }, closedDisc: true, mode: 'strict-original',
    });
    assert.equal(fbEvents.length, 0);
  });

  it('closedDisc false never fires and stays half-open', () => {
    const { fbEvents } = runCase({
      cx: 12.4, cy: 9.6, r: 14.9, clip: { x: 2, y: 1, w: 18, h: 16 }, closedDisc: false, mode: 'patched',
    });
    assert.equal(fbEvents.length, 0);
  });

  it('small radius and boolean-true options match with the active policy', () => {
    runCase({ cx: 5, cy: 5, r: 4, clip: { x: 0, y: 0, w: W, h: H }, closedDisc: true, mode: 'patched' });
    const rng = rng32(31);
    const words = randomWords(W * H, rng);
    const { policy, events } = recordingPolicy('patched');
    const previous = setActivePatchPolicy(policy);
    try {
      const mock = createMockCtx(W, H, workingFromWords(words));
      paintNativeMask(mock, 12, 10, 9, { x: 0, y: 0, w: W, h: H }, true);
      const fb = new Rop1Fb565(W, H);
      fb.words.set(words);
      fb.maskShape(12, 10, 9, { x: 0, y: 0, w: W, h: H }, true);
      assert.deepEqual(fb.toWorkingRgba(), mock.data);
      assert.equal(events.length, 2, 'both sides fired the approved patch');
    } finally {
      setActivePatchPolicy(previous);
    }
  });

  it('explicit clip ignores fb.clip; null clip uses fb.clip', () => {
    const rng = rng32(77);
    const words = randomWords(W * H, rng);
    const mock = createMockCtx(W, H, workingFromWords(words));
    paintNativeMask(mock, 12, 10, 15, { x: 0, y: 0, w: W, h: H }, {});
    const fb = new Rop1Fb565(W, H);
    fb.words.set(words);
    fb.setClip(2, 2, 5, 5);
    fb.maskShape(12, 10, 15, { x: 0, y: 0, w: W, h: H }, {});
    assert.deepEqual(fb.toWorkingRgba(), mock.data);

    const smallClip = { x: 2, y: 2, w: 5, h: 5 };
    const mock2 = createMockCtx(W, H, workingFromWords(words));
    paintNativeMask(mock2, 12, 10, 15, smallClip, {});
    const fb2 = new Rop1Fb565(W, H);
    fb2.words.set(words);
    fb2.setClip(2, 2, 5, 5);
    fb2.maskShape(12, 10, 15, null, {});
    assert.deepEqual(fb2.toWorkingRgba(), mock2.data);
  });
});

describe('font rasterization parity', () => {
  it('drawGlyph matches createBitmapFont for Korean, ASCII and missing glyphs', () => {
    for (const [ch, x, y] of [[KOREAN_CHAR, 2, 3], [KOREAN_CHAR_2, 0, 0], ['A', 4, 2], ['g', 1, 1]]) {
      const recorder = createRecorder(32, 24);
      font.drawGlyph(recorder, ch, x, y, '#ff8800');
      const fb = new Rop1Fb565(32, 24);
      const advance = fb.drawGlyph(font, ch, x, y, '#ff8800');
      assert.deepEqual(fb.words, recorder.words, `char ${JSON.stringify(ch)}`);
      assert.equal(advance, font.glyphForChar(ch).advance);
    }
    const recorder = createRecorder(32, 24);
    font.drawGlyph(recorder, '★', 3, 4, '#ffffff');
    const fb = new Rop1Fb565(32, 24);
    const advance = fb.drawGlyph(font, '★', 3, 4, '#ffffff');
    assert.deepEqual(fb.words, recorder.words);
    assert.equal(advance, 11);
    const word = 0xffff;
    assert.equal(fb.words[4 * 32 + 3], word);
    assert.equal(fb.words[4 * 32 + 13], word);
    assert.equal(fb.words[9 * 32 + 8], word, 'center dot of the fallback box');
  });

  it('drawGlyph honours a custom asciiBaselineShift from the font object', () => {
    const mockFont = {
      asciiBaselineShift: 5,
      glyphForChar(ch) {
        if (ch === 'X') {
          return { kind: 'ascii', rowBytes: new Uint8Array([0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), advance: 7 };
        }
        return { kind: 'missing', advance: 11 };
      },
    };
    const fb = new Rop1Fb565(16, 32);
    fb.drawGlyph(mockFont, 'X', 2, 10, '#ffffff');
    assert.equal(fb.words[15 * 16 + 2], 0xffff);
    assert.equal(fb.words[12 * 16 + 2], 0);
  });

  it('drawGlyph honours the clip', () => {
    const fb = new Rop1Fb565(24, 16);
    const full = new Rop1Fb565(24, 16);
    full.drawGlyph(font, KOREAN_CHAR, 0, 0, '#ffffff');
    fb.setClip(3, 2, 10, 8);
    fb.drawGlyph(font, KOREAN_CHAR, 0, 0, '#ffffff');
    for (let i = 0; i < fb.words.length; i += 1) {
      const x = i % 24;
      const y = Math.floor(i / 24);
      const inside = x >= 3 && x < 13 && y >= 2 && y < 10;
      assert.equal(fb.words[i], inside ? full.words[i] : 0, `pixel ${x},${y}`);
    }
  });

  it('drawTextLine matches font.drawLine including centering and errors', () => {
    const text = `Za${KOREAN_CHAR}b★`;
    const recorder = createRecorder(120, 24);
    const expected = font.drawLine(recorder, text, 4, 3, { color: '#00ff00' });
    const fb = new Rop1Fb565(120, 24);
    const actual = fb.drawTextLine(font, text, 4, 3, { color: '#00ff00' });
    assert.deepEqual(fb.words, recorder.words);
    assert.deepEqual(actual, { width: expected.width, drawn: expected.drawn });

    const recorderC = createRecorder(120, 24);
    const expectedC = font.drawLine(recorderC, text, 4, 3, { color: '#ff0000', align: 'center', boxWidth: 90 });
    const fbC = new Rop1Fb565(120, 24);
    const actualC = fbC.drawTextLine(font, text, 4, 3, { color: '#ff0000', align: 'center', boxWidth: 90 });
    assert.deepEqual(fbC.words, recorderC.words);
    assert.deepEqual(actualC, { width: expectedC.width, drawn: expectedC.drawn });

    assert.throws(() => fb.drawTextLine(font, 'A', 0, 0, { align: 'right' }), RangeError);
    assert.throws(() => fb.drawTextLine(font, 'A', 0, 0, { align: 'center' }), TypeError);
    assert.throws(() => fb.drawTextLine(font, 42, 0, 0), TypeError);
    assert.throws(() => fb.drawTextLine(font, 'A', 0.5, 0), TypeError);
  });

  it('drawTextPage matches font.drawTextPage for raw lines', () => {
    const lines = [
      [
        { char: 'A', x: 0, advance: 7, color: '#ff0000' },
        { char: KOREAN_CHAR, x: 7, advance: 11 },
        { char: 'z', x: 18, advance: 7 },
      ],
      [
        { char: 'b', x: 0, advance: 7 },
        { char: '★', x: 7, advance: 11 },
      ],
    ];
    const recorder = createRecorder(64, 48);
    const expected = font.drawTextPage(recorder, lines, 3, 4, { lineHeight: 17 });
    const fb = new Rop1Fb565(64, 48);
    const actual = fb.drawTextPage(font, lines, 3, 4, { lineHeight: 17 });
    assert.deepEqual(fb.words, recorder.words);
    assert.equal(actual.drawn, expected.drawn);
    assert.equal(actual.icons, 0);
  });

  it('drawTextPage handles icons via callback and fallback box like drawLaidOutPage', () => {
    const page = {
      lines: [{
        items: [
          { kind: 'glyph', char: 'A', x: 0, drawX: 0, y: 0, advance: 7, color: '#ffffff' },
          { kind: 'icon', iconIndex: 2, x: 7, drawX: 6, y: 0, advance: 16, color: '#ff0000' },
          { kind: 'glyph', char: KOREAN_CHAR, x: 23, drawX: 22, y: 0, advance: 11 },
        ],
      }],
    };
    const fbCalls = [];
    const fb = new Rop1Fb565(64, 24);
    const withIcon = fb.drawTextPage(font, page, 5, 6, {
      drawIcon: (target, index, px, py, color) => {
        fbCalls.push([target === fb, index, px, py, color]);
        target.fillRect565(px, py, 3, 2, 0x07e0);
      },
    });
    assert.deepEqual(withIcon, { drawn: 2, icons: 1 });
    assert.deepEqual(fbCalls, [[true, 2, 11, 6, '#ff0000']]);

    const recorder = createRecorder(64, 24);
    const recCalls = [];
    const laid = drawLaidOutPage(recorder, font, page, 5, 6, {
      drawIcon: (rctx, index, px, py, color) => {
        recCalls.push([index, px, py, color]);
        rctx.fillStyle = '#00ff00';
        rctx.fillRect(px, py, 3, 2);
      },
    });
    assert.deepEqual(laid, { drawn: 2, icons: 1 });
    assert.deepEqual(recCalls, [[2, 11, 6, '#ff0000']]);
    assert.deepEqual(
      fb.words.filter((word) => word === 0x07e0).length,
      recorder.words.filter((word) => word === 0x07e0).length,
    );

    const fbFallback = new Rop1Fb565(64, 24);
    const fallbackResult = fbFallback.drawTextPage(font, page, 5, 6);
    assert.deepEqual(fallbackResult, { drawn: 2, icons: 1 });
    const red = 0xf800;
    assert.equal(fbFallback.words[6 * 64 + 11], red);
    assert.equal(fbFallback.words[6 * 64 + 26], red);
    assert.equal(fbFallback.words[16 * 64 + 11], red);
    assert.equal(fbFallback.words[11 * 64 + 19], red, 'fallback center dot');
  });

  it('drawTextPage matches layoutText + drawLaidOutPage for a real page', () => {
    const page = layoutText(`Z${KOREAN_CHAR}Q`, { font, width: 100 }).pages[0];
    const recorder = createRecorder(120, 32);
    drawLaidOutPage(recorder, font, page, 5, 6);
    const fb = new Rop1Fb565(120, 32);
    const result = fb.drawTextPage(font, page, 5, 6);
    assert.deepEqual(fb.words, recorder.words);
    assert.equal(result.icons, 0);
    assert.throws(() => fb.drawTextPage(font, null, 0, 0), TypeError);
  });
});

describe('buffer operations', () => {
  it('toDisplayRgba matches the UNORM formula for all 65536 words', () => {
    assert.equal(R5_DISPLAY.length, 32);
    assert.equal(G6_DISPLAY.length, 64);
    for (let i = 0; i < 32; i += 1) assert.equal(R5_DISPLAY[i], Math.round((i * 255) / 31));
    for (let i = 0; i < 64; i += 1) assert.equal(G6_DISPLAY[i], Math.round((i * 255) / 63));
    const fb = new Rop1Fb565(256, 256);
    for (let i = 0; i < 65536; i += 1) fb.words[i] = i;
    const out = fb.toDisplayRgba();
    let mismatches = 0;
    for (let word = 0; word < 65536; word += 1) {
      const o = word * 4;
      const r = Math.round(((word >>> 11) & 0x1f) * 255 / 31);
      const g = Math.round(((word >>> 5) & 0x3f) * 255 / 63);
      const b = Math.round((word & 0x1f) * 255 / 31);
      if (out[o] !== r || out[o + 1] !== g || out[o + 2] !== b || out[o + 3] !== 255) mismatches += 1;
    }
    assert.equal(mismatches, 0);
    const reused = new Uint8ClampedArray(256 * 256 * 4);
    assert.equal(fb.toDisplayRgba(reused), reused);
  });

  it('toWorkingRgba uses truncation expansion', () => {
    const fb = new Rop1Fb565(2, 1);
    fb.words.set([0xffff, (31 << 11) | (63 << 5) | 31]);
    assert.deepEqual([...fb.toWorkingRgba()], [248, 252, 248, 255, 248, 252, 248, 255]);
  });

  it('toRgb565LeBytes is little-endian and reuses the output buffer', () => {
    const fb = new Rop1Fb565(2, 2);
    fb.words.set([0x1234, 0xabcd, 0x0001, 0xff00]);
    const expected = new Uint8Array([0x34, 0x12, 0xcd, 0xab, 0x01, 0x00, 0x00, 0xff]);
    assert.deepEqual(fb.toRgb565LeBytes(), expected);
    const out = new Uint8Array(8);
    assert.equal(fb.toRgb565LeBytes(out), out);
    assert.deepEqual(out, expected);
  });

  it('clone and copyFrom are isolated and validated', () => {
    const fb = new Rop1Fb565(4, 3);
    fb.words.set(randomWords(12, rng32(3)));
    fb.setClip(1, 1, 2, 2);
    const clone = fb.clone();
    assert.deepEqual(clone.words, fb.words);
    assert.deepEqual(clone.clip, fb.clip);
    clone.words[0] ^= 0xffff;
    clone.setClip(0, 0, 1, 1);
    assert.notEqual(clone.words[0], fb.words[0]);
    assert.deepEqual(fb.clip, { x: 1, y: 1, w: 2, h: 2 });

    const target = new Rop1Fb565(4, 3);
    target.copyFrom(fb);
    assert.deepEqual(target.words, fb.words);
    target.words[1] = 0;
    assert.notEqual(target.words[1], fb.words[1]);
    assert.throws(() => target.copyFrom(new Rop1Fb565(2, 2)), TypeError);
    assert.throws(() => target.copyFrom(null), TypeError);
  });
});

describe('strokeRect and drawLine', () => {
  it('strokeRect draws the inclusive 1px border exactly once per pixel', () => {
    const fb = new Rop1Fb565(8, 6);
    fb.strokeRect(2, 1, 5, 4, '#ffffff');
    const expected = new Uint16Array(48);
    for (let x = 2; x < 7; x += 1) {
      expected[1 * 8 + x] = 0xffff;
      expected[4 * 8 + x] = 0xffff;
    }
    for (let y = 2; y < 4; y += 1) {
      expected[y * 8 + 2] = 0xffff;
      expected[y * 8 + 6] = 0xffff;
    }
    assert.deepEqual(fb.words, expected);

    const single = new Rop1Fb565(3, 3);
    single.strokeRect(1, 1, 1, 1, '#ffffff');
    assert.equal(single.words[1 * 3 + 1], 0xffff);
    assert.equal(single.words.filter((word) => word !== 0).length, 1);

    const blended = new Rop1Fb565(4, 4);
    blended.clear(localPack(100, 100, 100));
    blended.strokeRect(0, 0, 4, 4, [255, 0, 0, 128]);
    const corner = localPack(
      Math.round((255 * 128 + 96 * 127) / 255),
      Math.round((0 * 128 + 100 * 127) / 255),
      Math.round((0 * 128 + 96 * 127) / 255),
    );
    assert.equal(blended.words[0], corner);
    assert.equal(blended.words[2], corner);
  });

  it('drawLine draws inclusive Bresenham lines honouring the clip', () => {
    const points = (fb) => {
      const found = [];
      for (let i = 0; i < fb.words.length; i += 1) {
        if (fb.words[i] !== 0) found.push([i % fb.width, Math.floor(i / fb.width)]);
      }
      return found;
    };
    const horizontal = new Rop1Fb565(6, 3);
    horizontal.drawLine(0, 1, 5, 1, '#ffffff');
    assert.deepEqual(points(horizontal), [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1]]);

    const diagonal = new Rop1Fb565(4, 4);
    diagonal.drawLine(0, 0, 3, 3, '#ffffff');
    assert.deepEqual(points(diagonal), [[0, 0], [1, 1], [2, 2], [3, 3]]);

    const shallow = new Rop1Fb565(4, 2);
    shallow.drawLine(0, 0, 3, 1, '#ffffff');
    assert.deepEqual(points(shallow), [[0, 0], [1, 0], [2, 1], [3, 1]]);

    const clipped = new Rop1Fb565(6, 3);
    clipped.setClip(2, 0, 2, 3);
    clipped.drawLine(0, 1, 5, 1, '#ffffff');
    assert.deepEqual(points(clipped), [[2, 1], [3, 1]]);
  });
});

describe('createFb565ContextShim', () => {
  it('exposes the documented default properties', () => {
    const fb = new Rop1Fb565(6, 4);
    const ctx = createFb565ContextShim(fb);
    assert.equal(ctx.canvas.width, 6);
    assert.equal(ctx.canvas.height, 4);
    assert.equal(ctx.canvas.fb, fb);
    assert.equal(ctx.fb, fb);
    assert.equal(ctx.fillStyle, '#000000');
    assert.equal(ctx.strokeStyle, '#000000');
    assert.equal(ctx.globalAlpha, 1);
    assert.equal(ctx.lineWidth, 1);
    assert.equal(ctx.imageSmoothingEnabled, false);
    assert.equal(ctx.font, '14px sans-serif');
    assert.equal(ctx.textAlign, 'left');
    assert.equal(ctx.globalCompositeOperation, 'source-over');
  });

  it('fillRect honours fillStyle, globalAlpha, transforms and save/restore', () => {
    const fb = new Rop1Fb565(8, 4);
    const ctx = createFb565ContextShim(fb);
    ctx.fillStyle = '#ff0000';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, 0, 1, 1);
    assert.equal(fb.words[0], localPack(128, 0, 0));
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(3, 2);
    ctx.fillRect(0, 0, 2, 1);
    assert.equal(fb.words[2 * 8 + 3], 0xf800);
    assert.equal(fb.words[2 * 8 + 4], 0xf800);
    ctx.restore();
    ctx.fillRect(0, 0, 2, 1);
    assert.equal(fb.words[0], 0xf800);
    assert.equal(fb.words[1], 0xf800);
    ctx.save();
    ctx.scale(2, 1);
    ctx.clearRect(0, 3, 2, 1);
    ctx.restore();
    assert.equal(fb.words[3 * 8 + 3], 0);
  });

  it('clip() isolates drawing and restore() releases it', () => {
    const fb = new Rop1Fb565(8, 4);
    const ctx = createFb565ContextShim(fb);
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.beginPath();
    ctx.rect(2, 1, 3, 2);
    ctx.clip();
    ctx.fillRect(0, 0, 8, 4);
    ctx.restore();
    assert.equal(fb.words[1 * 8 + 2], 0xffff);
    assert.equal(fb.words[0], 0);
    assert.equal(fb.words[3 * 8 + 4], 0);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 1, 1);
    assert.equal(fb.words[0], 0xf800);
  });

  it('getImageData and putImageData ignore clip and transform', () => {
    const fb = new Rop1Fb565(4, 3);
    fb.words.set([0xf800, 0x07e0, 0x001f, 0xffff, 0, 0, 0, 0, 0, 0, 0, 0]);
    const ctx = createFb565ContextShim(fb);
    fb.setClip(0, 0, 1, 1);
    const image = ctx.getImageData(0, 0, 4, 1);
    assert.deepEqual([...image.data], [
      248, 0, 0, 255, 0, 252, 0, 255, 0, 0, 248, 255, 248, 252, 248, 255,
    ]);
    const outside = ctx.getImageData(-1, -1, 2, 2);
    assert.deepEqual([...outside.data.slice(0, 4)], [0, 0, 0, 0]);
    assert.throws(() => ctx.getImageData(0, 0, 0, 1), RangeError);

    ctx.translate(50, 50);
    ctx.putImageData({ width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]) }, 1, 1);
    assert.equal(fb.words[1 * 4 + 1], 0xf800);
    assert.equal(fb.words[1 * 4 + 2], 0x07e0);
    ctx.putImageData({ width: 1, height: 1, data: new Uint8ClampedArray([200, 100, 50, 0]) }, 3, 2);
    assert.equal(fb.words[2 * 4 + 3], localPack(200, 100, 50));
    ctx.resetTransform();
    const created = ctx.createImageData(3, 2);
    assert.equal(created.width, 3);
    assert.equal(created.data.length, 24);
    assert.throws(() => ctx.createImageData(0, 2), RangeError);
  });

  it('drawImage supports 3, 5 and 9 arg forms plus negative-scale flips', () => {
    const img = {
      kind: 'rop1-image565', width: 2, height: 2,
      words: new Uint16Array([0xf800, 0x07e0, 0x001f, 0xffff]),
      alpha: new Uint8Array([255, 255, 255, 255]),
    };
    const fb = new Rop1Fb565(8, 6);
    const ctx = createFb565ContextShim(fb);
    ctx.drawImage(img, 0, 0);
    ctx.drawImage(img, 3, 0, 4, 4);
    ctx.drawImage(img, 0, 1, 2, 1, 0, 2, 2, 2);
    assert.equal(fb.words[0 * 8 + 0], 0xf800);
    assert.equal(fb.words[0 * 8 + 1], 0x07e0);
    assert.equal(fb.words[0 * 8 + 5], 0x07e0);
    assert.equal(fb.words[3 * 8 + 4], 0x001f);
    assert.equal(fb.words[3 * 8 + 5], 0xffff);
    assert.equal(fb.words[2 * 8 + 0], 0x001f);
    assert.equal(fb.words[3 * 8 + 1], 0xffff);
    assert.throws(() => ctx.drawImage(img, 1), TypeError);

    const flipFb = new Rop1Fb565(8, 4);
    const flipCtx = createFb565ContextShim(flipFb);
    const strip = {
      kind: 'rop1-image565', width: 2, height: 1,
      words: new Uint16Array([0xf800, 0x07e0]),
      alpha: new Uint8Array([255, 255]),
    };
    flipCtx.save();
    flipCtx.translate(4, 0);
    flipCtx.scale(-1, 1);
    flipCtx.drawImage(strip, 0, 2);
    flipCtx.restore();
    assert.equal(flipFb.words[2 * 8 + 2], 0x07e0);
    assert.equal(flipFb.words[2 * 8 + 3], 0xf800);
    flipCtx.drawImage(strip, 0, 0);
    assert.equal(flipFb.words[0 * 8 + 0], 0xf800);
    assert.equal(flipFb.words[0 * 8 + 1], 0x07e0);
  });

  it('strokeRect .5 crisp convention covers the inclusive bounds', () => {
    const fb = new Rop1Fb565(128, 80);
    const ctx = createFb565ContextShim(fb);
    const at = (x, y) => fb.words[y * fb.width + x];
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(10.5, 20.5, 99, 49);
    assert.equal(at(10, 20), 0xffff, 'top-left');
    assert.equal(at(109, 20), 0xffff, 'top-right');
    assert.equal(at(10, 69), 0xffff, 'bottom-left');
    assert.equal(at(109, 69), 0xffff, 'bottom-right');
    assert.equal(at(60, 20), 0xffff, 'top edge midpoint');
    assert.equal(at(10, 44), 0xffff, 'left edge midpoint');
    assert.equal(at(110, 20), 0, 'past the right edge stays unpainted');
    assert.equal(at(10, 70), 0, 'past the bottom edge stays unpainted');
    assert.equal(at(9, 20), 0, 'before the left edge stays unpainted');
    assert.equal(at(60, 44), 0, 'interior stays unpainted');
  });

  it('strokeRect with exact integers keeps the existing behaviour', () => {
    const fb = new Rop1Fb565(8, 6);
    const ctx = createFb565ContextShim(fb);
    const at = (x, y) => fb.words[y * fb.width + x];
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(1, 1, 4, 3);
    assert.equal(at(1, 1), 0xffff);
    assert.equal(at(4, 1), 0xffff);
    assert.equal(at(1, 3), 0xffff);
    assert.equal(at(4, 3), 0xffff);
    assert.equal(at(5, 1), 0);
    assert.equal(at(1, 4), 0);
    assert.equal(at(2, 2), 0);
  });

  it('strokeRect and path stroke paint through the shim', () => {
    const fb = new Rop1Fb565(8, 6);
    const ctx = createFb565ContextShim(fb);
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(1, 1, 4, 3);
    assert.equal(fb.words[1 * 8 + 1], 0xffff);
    assert.equal(fb.words[1 * 8 + 4], 0xffff);
    assert.equal(fb.words[2 * 8 + 2], 0);
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(5, 5);
    ctx.stroke();
    assert.equal(fb.words[5 * 8 + 0], 0xffff);
    assert.equal(fb.words[5 * 8 + 5], 0xffff);
    ctx.fillText('hello', 0, 0);
    ctx.strokeText('hello', 0, 0);
  });

  it('drawImage and blitImage accept a mock Canvas without stale caching', () => {
    const pixels = [
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 255, 255,
    ];
    const mockCanvas = createMockCanvas(2, 2, pixels);

    const fb = new Rop1Fb565(2, 2);
    assert.doesNotThrow(() => fb.blitImage(mockCanvas, 0, 0));
    assert.deepEqual(fb.words, new Uint16Array([0xf800, 0x07e0, 0x001f, 0xffff]));

    const shimFb = new Rop1Fb565(4, 3);
    const ctx = createFb565ContextShim(shimFb);
    assert.doesNotThrow(() => ctx.drawImage(mockCanvas, 1, 1));
    assert.equal(shimFb.words[1 * 4 + 1], 0xf800);
    assert.equal(shimFb.words[1 * 4 + 2], 0x07e0);
    assert.equal(shimFb.words[2 * 4 + 1], 0x001f);
    assert.equal(shimFb.words[2 * 4 + 2], 0xffff);

    // Mutating the mock canvas must be visible on the next blit (no cache).
    mockCanvas.pixels.set([
      255, 255, 0, 255, 0, 255, 255, 255,
      255, 0, 255, 255, 0, 0, 0, 255,
    ]);
    const fb2 = new Rop1Fb565(2, 2);
    fb2.blitImage(mockCanvas, 0, 0);
    assert.deepEqual(fb2.words, new Uint16Array([
      localPack(255, 255, 0), localPack(0, 255, 255),
      localPack(255, 0, 255), 0x0000,
    ]));
    const shimFb2 = new Rop1Fb565(2, 2);
    createFb565ContextShim(shimFb2).drawImage(mockCanvas, 0, 0);
    assert.deepEqual(shimFb2.words, fb2.words);
  });

  it('createPattern validates art for probeDrawableOnContext', () => {
    const fb = new Rop1Fb565(4, 4);
    const ctx = createFb565ContextShim(fb);
    const image = {
      kind: 'rop1-image565', width: 2, height: 2,
      words: new Uint16Array(4), alpha: new Uint8Array(4),
    };
    assert.deepEqual(ctx.createPattern(image, 'no-repeat'), {
      kind: 'rop1-fb565-pattern', source: image, repetition: 'no-repeat',
    });
    assert.equal(ctx.createPattern(ctx.canvas).kind, 'rop1-fb565-pattern');
    assert.equal(ctx.createPattern(fb).repetition, 'repeat');
    assert.equal(probeDrawableOnContext(ctx, image), true);
    assert.throws(() => ctx.createPattern(null), TypeError);
    assert.throws(() => ctx.createPattern(undefined), TypeError);
    assert.throws(() => ctx.createPattern({ broken: true, width: 4, height: 4 }), TypeError);
    assert.throws(
      () => ctx.createPattern({ complete: false, naturalWidth: 0, naturalHeight: 0, width: 4, height: 4 }),
      TypeError,
    );
    assert.throws(() => ctx.createPattern({ complete: true, naturalWidth: 0, naturalHeight: 4 }), TypeError);
    assert.throws(() => ctx.createPattern({ width: 0, height: 4 }), TypeError);
    assert.throws(() => ctx.createPattern('x'), TypeError);
    assert.throws(() => probeDrawableOnContext(ctx, null), /unavailable/);
    assert.ok(ctx.createPattern({ complete: true, naturalWidth: 3, naturalHeight: 2 }));
  });

  it('paintNativeAlphaRect through the shim matches fillAlphaRect', () => {
    const words = randomWords(16 * 12, rng32(2024));
    const fbA = new Rop1Fb565(16, 12);
    fbA.words.set(words);
    const fbB = new Rop1Fb565(16, 12);
    fbB.words.set(words);
    paintNativeAlphaRect(createFb565ContextShim(fbA), { x: 2, y: 1, w: 5, h: 4 }, 173, [9, 80, 240]);
    fbB.fillAlphaRect(2, 1, 5, 4, 173, [9, 80, 240]);
    assert.deepEqual(fbA.words, fbB.words);
  });
});
