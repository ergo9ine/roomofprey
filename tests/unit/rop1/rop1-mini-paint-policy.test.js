// WEB-04 / WEB-05 regression: Pack 1 minigame popup paint + PNG decode
// must follow the active PatchPolicy on the drawing path, not only in the
// accessibility text / lookup helpers.
//
// - WEB-04: paintMiniPopup previously drew INSTRUCTION_TEXTS directly, so
//   strict-original still showed the B318/B319 corrections on canvas while
//   popupLine (instructionFor/controlTextFor/...) served the native rows.
// - WEB-05: loadPngImage kept tRNS before browser decode even when B143
//   was disabled; the decoder destroyed the original RGB of tRNS-keyed
//   pixels (to black), and the later native magenta key then painted them
//   opaque black. Wall hammer, dryer tool/steam and lock art all share
//   loadPngImage, and their hit tests consume the decoded canvas alpha.
//
// The popup painter and the PNG loader below are the real production
// functions (loadPngImage is exported from view.js like paintOuterBands).
// Only the browser seams that Node cannot provide are doubled: a glyph
// recorder for the bitmap font, and a PNG decoder double that faithfully
// reproduces the browser behaviour at issue (tRNS alpha 0 destroys RGB
// through premultiplication) over real, valid PNG bytes built here.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

import {
  controlTextFor,
  failureTextFor,
  instructionFor,
  successTextFor,
} from '../../../src/packs/rop1/domain/minigames/constants.js';
import { layoutMiniPopupText, paintMiniPopup } from '../../../src/packs/rop1/domain/minigames/popup.js';
import { loadPngImage } from '../../../src/packs/rop1/presentation/minigames/view.js';
import {
  createPatchPolicy,
  setActivePatchPolicy,
} from '../../../src/packs/rop1/domain/patches/policy.js';
import { applyPngColorkey, stripPngTrns } from '../../../src/resources/assets.js';

/* ---------------- policy helpers ---------------- */

function trackedPolicy({ mode = 'patched', overrides = null } = {}) {
  const events = [];
  const policy = createPatchPolicy({
    mode,
    ...(overrides ? { overrides } : {}),
    onPatchFired: (event) => events.push(event),
  });
  return { policy, events };
}

function twinPolicy({ mode = 'patched', overrides = null } = {}) {
  // Same mode/overrides without telemetry, for accessibility lookups that
  // must not pollute the paint receipts under assertion.
  return createPatchPolicy({ mode, ...(overrides ? { overrides } : {}) });
}

/* ---------------- WEB-04: popup paint follows B318/B319 ---------------- */

function paintPopupGlyphs({ id, popup, policy = null, font = {}, arrow = {} }) {
  const glyphs = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    fillRect() {},
    drawImage() {},
    getImageData(_x, _y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData() {},
  };
  const result = paintMiniPopup(ctx, { id, popup }, {
    font: {
      drawGlyph(_ctx, ch, x, y, color) { glyphs.push({ ch, x, y, color }); },
      ...font,
    },
    arrow,
    policy,
  });
  return { result, glyphs };
}

/** Glyph chars grouped into lines by colour runs (gold first, white second). */
function paintedLines(glyphs) {
  const lines = [];
  for (const g of glyphs) {
    const last = lines[lines.length - 1];
    if (!last || last.color !== g.color) lines.push({ color: g.color, text: g.ch });
    else last.text += g.ch;
  }
  return lines.map((line) => line.text);
}

function expectedGlyphText(text, x = 80, y = 149) {
  return layoutMiniPopupText(text, x, y, 85).map((g) => g.ch).join('');
}

function assertPopupPaint({ id, popup, policyOpts, expectedTexts, expectedEvents }) {
  const { policy, events } = trackedPolicy(policyOpts);
  const { result, glyphs } = paintPopupGlyphs({ id, popup, policy });
  assert.equal(result, true);
  assert.ok(glyphs.length > 0, 'popup must draw glyphs');
  const lines = paintedLines(glyphs);
  assert.equal(lines.length, expectedTexts.length, `popup line count for id ${id}/${popup}`);
  expectedTexts.forEach((expected, i) => {
    assert.equal(lines[i], expectedGlyphText(expected), `line ${i} for id ${id}/${popup}`);
  });
  assert.deepEqual(
    events.map((e) => [e.id, e.detail?.textId]),
    expectedEvents,
    `patch receipts for id ${id}/${popup}`,
  );
  for (const event of events) assert.equal(event.site, 'minigame.popupText');
  return { lines, events };
}

test('WEB-04: patched paint draws B318 corrections for puzzle (8/9) and lock success (18)', () => {
  assertPopupPaint({
    id: 2, popup: 0, policyOpts: {},
    expectedTexts: ['흩어진 블록을 순서대로 배열하라', '화면터치:블록이동;확인:완료'],
    expectedEvents: [['ROP1-B318', 8], ['ROP1-B318', 9]],
  });
  assertPopupPaint({
    id: 4, popup: 2, policyOpts: {},
    expectedTexts: ['도어록 해제'],
    expectedEvents: [['ROP1-B318', 18]],
  });
});

test('WEB-04: patched paint draws B319 correction for lock instructions (16)', () => {
  assertPopupPaint({
    id: 4, popup: 0, policyOpts: {},
    expectedTexts: ['세 자리 숫자로 된 암호를 입력하라', '화살표터치:번호변경;숫자터치:선택;확인:완료'],
    expectedEvents: [['ROP1-B319', 16]],
  });
});

test('WEB-04: strict-original paint draws native rows with no B318/B319 receipts', () => {
  assertPopupPaint({
    id: 2, popup: 0, policyOpts: { mode: 'strict-original' },
    expectedTexts: ['흩어진 블럭을 순서대로 배열하라', '화면터치:블럭이동;확인:완료'],
    expectedEvents: [],
  });
  assertPopupPaint({
    id: 4, popup: 0, policyOpts: { mode: 'strict-original' },
    expectedTexts: ['세자리 숫자로 된 암호를 입력하라', '화살표터치:번호변경;숫자터치:선택;확인:완료'],
    expectedEvents: [],
  });
  assertPopupPaint({
    id: 4, popup: 2, policyOpts: { mode: 'strict-original' },
    expectedTexts: ['도어락 해제'],
    expectedEvents: [],
  });
});

test('WEB-04: individual B318/B319 overrides gate only their own rows', () => {
  // B318 off (patched otherwise): 8/9/18 native, 16 still corrected.
  assertPopupPaint({
    id: 2, popup: 0, policyOpts: { overrides: { 'ROP1-B318': false } },
    expectedTexts: ['흩어진 블럭을 순서대로 배열하라', '화면터치:블럭이동;확인:완료'],
    expectedEvents: [],
  });
  assertPopupPaint({
    id: 4, popup: 0, policyOpts: { overrides: { 'ROP1-B318': false } },
    expectedTexts: ['세 자리 숫자로 된 암호를 입력하라', '화살표터치:번호변경;숫자터치:선택;확인:완료'],
    expectedEvents: [['ROP1-B319', 16]],
  });
  assertPopupPaint({
    id: 4, popup: 2, policyOpts: { overrides: { 'ROP1-B318': false } },
    expectedTexts: ['도어락 해제'],
    expectedEvents: [],
  });
  // B319 off (patched otherwise): 16 native, 8/9 still corrected.
  assertPopupPaint({
    id: 4, popup: 0, policyOpts: { overrides: { 'ROP1-B319': false } },
    expectedTexts: ['세자리 숫자로 된 암호를 입력하라', '화살표터치:번호변경;숫자터치:선택;확인:완료'],
    expectedEvents: [],
  });
  assertPopupPaint({
    id: 2, popup: 0, policyOpts: { overrides: { 'ROP1-B319': false } },
    expectedTexts: ['흩어진 블록을 순서대로 배열하라', '화면터치:블록이동;확인:완료'],
    expectedEvents: [['ROP1-B318', 8], ['ROP1-B318', 9]],
  });
  // Strict with only B318 re-enabled follows the same split.
  assertPopupPaint({
    id: 2, popup: 0, policyOpts: { mode: 'strict-original', overrides: { 'ROP1-B318': true } },
    expectedTexts: ['흩어진 블록을 순서대로 배열하라', '화면터치:블록이동;확인:완료'],
    expectedEvents: [['ROP1-B318', 8], ['ROP1-B318', 9]],
  });
  assertPopupPaint({
    id: 4, popup: 0, policyOpts: { mode: 'strict-original', overrides: { 'ROP1-B318': true } },
    expectedTexts: ['세자리 숫자로 된 암호를 입력하라', '화살표터치:번호변경;숫자터치:선택;확인:완료'],
    expectedEvents: [],
  });
});

test('WEB-04: painted rows match the accessibility rows under the same policy', () => {
  const cases = [
    { id: 2, popup: 0, opts: {}, texts: (p) => [instructionFor(2, p), controlTextFor(2, p)] },
    { id: 2, popup: 0, opts: { mode: 'strict-original' }, texts: (p) => [instructionFor(2, p), controlTextFor(2, p)] },
    { id: 4, popup: 0, opts: { overrides: { 'ROP1-B319': false } }, texts: (p) => [instructionFor(4, p), controlTextFor(4, p)] },
    { id: 4, popup: 2, opts: { mode: 'strict-original' }, texts: (p) => [successTextFor(4, p)] },
    { id: 6, popup: 3, opts: {}, texts: (p) => [failureTextFor(6, p)] },
  ];
  for (const { id, popup, opts, texts } of cases) {
    const { policy } = trackedPolicy(opts);
    const twin = twinPolicy(opts);
    const { glyphs } = paintPopupGlyphs({ id, popup, policy });
    assert.deepEqual(
      paintedLines(glyphs),
      texts(twin).map((t) => expectedGlyphText(t)),
      `canvas and accessibility rows diverge for id ${id}/${popup}`,
    );
  }
});

test('WEB-04: no receipt is emitted when the corrected glyphs are never drawn', () => {
  const { policy, events } = trackedPolicy({});
  assert.throws(() => paintPopupGlyphs({ id: 2, popup: 0, policy, font: { drawGlyph: null } }), /bitmap font/);
  assert.deepEqual(events, []);
  assert.throws(() => paintPopupGlyphs({ id: 2, popup: 0, policy, arrow: null }), /child4/);
  assert.deepEqual(events, []);
});

test('WEB-04: omitted policy falls back to the active policy, as the host probe exercised', () => {
  const strict = trackedPolicy({ mode: 'strict-original' });
  const patched = trackedPolicy({});
  try {
    setActivePatchPolicy(strict.policy);
    const strictPaint = paintPopupGlyphs({ id: 4, popup: 0, policy: null });
    assert.ok(paintedLines(strictPaint.glyphs)[0].includes('세자리'));
    assert.deepEqual(strict.events, []);

    setActivePatchPolicy(patched.policy);
    const patchedPaint = paintPopupGlyphs({ id: 4, popup: 0, policy: null });
    assert.ok(paintedLines(patchedPaint.glyphs)[0].includes('세 자리'));
    assert.deepEqual(patched.events.map((e) => e.id), ['ROP1-B319']);
  } finally {
    setActivePatchPolicy(null);
  }
});

/* ---------------- WEB-05: PNG decode retains RGB when B143 is off ---------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, payload) {
  const out = new Uint8Array(12 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, payload.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  view.setUint32(8 + payload.length, crc32(out.subarray(4, 8 + payload.length)));
  return out;
}

function concatBytes(parts) {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/** Valid 8-bit palette PNG (colour type 3), filter-0 scanlines. */
function palettePng({ width, palette, alphas = null, rows }) {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, rows.length);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // colour type: indexed
  const raw = concatBytes(rows.map((row) => concatBytes([Uint8Array.from([0]), Uint8Array.from(row)])));
  const parts = [
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('PLTE', Uint8Array.from(palette.flat())),
  ];
  if (alphas) parts.push(pngChunk('tRNS', Uint8Array.from(alphas)));
  parts.push(pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', new Uint8Array(0)));
  return concatBytes(parts);
}

/** Valid 8-bit RGB PNG (colour type 2) with a single-colour tRNS. */
function rgbPng({ width, rows, trnsRgb = null }) {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, rows.length);
  ihdr[8] = 8;
  ihdr[9] = 2; // colour type: truecolour
  const raw = concatBytes(rows.map((row) => concatBytes([
    Uint8Array.from([0]), Uint8Array.from(row.flat()),
  ])));
  const parts = [
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
  ];
  if (trnsRgb) {
    const trns = new Uint8Array(6);
    const trnsView = new DataView(trns.buffer);
    trnsRgb.forEach((v, i) => trnsView.setUint16(i * 2, v << 8));
    parts.push(pngChunk('tRNS', trns));
  }
  parts.push(pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', new Uint8Array(0)));
  return concatBytes(parts);
}

/**
 * Browser-decoder double: parses the real PNG bytes and reproduces the
 * premultiplication loss at issue. A pixel whose decoded alpha is 0
 * comes back with its RGB destroyed (black); partial alpha keeps its
 * RGB here (the idealised unpremultiplied read-back). Colour types 3
 * (palette/tRNS alphas) and 2 (single tRNS colour) are supported, both
 * with filter-0 scanlines only, as generated above.
 */
function simulateBrowserDecode(bytes) {
  assert.equal(bytes[0], 0x89, 'decoder double: PNG signature');
  let width = 0; let height = 0; let colourType = 0;
  let palette = null; let alphas = null; let trnsColour = null;
  const idatParts = [];
  for (let off = 8; off < bytes.length;) {
    const length = (bytes[off] * 2 ** 24 + bytes[off + 1] * 2 ** 16 + bytes[off + 2] * 2 ** 8 + bytes[off + 3]) >>> 0;
    const kind = String.fromCharCode(bytes[off + 4], bytes[off + 5], bytes[off + 6], bytes[off + 7]);
    const payload = bytes.subarray(off + 8, off + 8 + length);
    if (kind === 'IHDR') {
      width = payload[0] * 2 ** 24 + payload[1] * 2 ** 16 + payload[2] * 2 ** 8 + payload[3];
      height = payload[4] * 2 ** 24 + payload[5] * 2 ** 16 + payload[6] * 2 ** 8 + payload[7];
      assert.equal(payload[8], 8);
      colourType = payload[9];
      assert.equal(payload[12], 0, 'decoder double: non-interlaced only');
    } else if (kind === 'PLTE') {
      palette = payload;
    } else if (kind === 'tRNS') {
      if (colourType === 3) alphas = payload;
      else trnsColour = [payload[0], payload[2], payload[4]];
    } else if (kind === 'IDAT') {
      idatParts.push(payload);
    } else if (kind === 'IEND') {
      break;
    }
    off += 12 + length;
  }
  const raw = inflateSync(concatBytes(idatParts));
  const bpp = colourType === 3 ? 1 : 3;
  const stride = width * bpp;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    assert.equal(raw[y * (1 + stride)], 0, 'decoder double: filter 0 only');
    for (let x = 0; x < width; x += 1) {
      const si = y * (1 + stride) + 1 + x * bpp;
      let r; let g; let b; let a = 255;
      if (colourType === 3) {
        const idx = raw[si];
        r = palette[idx * 3]; g = palette[idx * 3 + 1]; b = palette[idx * 3 + 2];
        a = alphas && idx < alphas.length ? alphas[idx] : 255;
      } else {
        r = raw[si]; g = raw[si + 1]; b = raw[si + 2];
        if (trnsColour && r === trnsColour[0] && g === trnsColour[1] && b === trnsColour[2]) a = 0;
      }
      const di = (y * width + x) * 4;
      if (a === 0) { r = 0; g = 0; b = 0; } // premultiplication destroys RGB
      data[di] = r; data[di + 1] = g; data[di + 2] = b; data[di + 3] = a;
    }
  }
  return {
    width, height, data,
    close() {},
  };
}

class FakeCanvas {
  constructor() {
    this.width = 0;
    this.height = 0;
    this._pixels = null;
    this._ctx = null;
  }

  getContext(kind) {
    assert.equal(kind, '2d');
    if (!this._ctx) {
      const canvas = this;
      this._ctx = {
        canvas,
        drawImage(bitmap) { canvas._pixels = new Uint8ClampedArray(bitmap.data); },
        getImageData(_x, _y, w, h) {
          return {
            width: w,
            height: h,
            data: new Uint8ClampedArray(canvas._pixels ?? new Uint8ClampedArray(w * h * 4)),
          };
        },
        createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
        putImageData(image) { canvas._pixels = new Uint8ClampedArray(image.data); },
      };
    }
    return this._ctx;
  }
}

const fakeDocument = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    return new FakeCanvas();
  },
};

/** Install fetch/createImageBitmap doubles serving `bytesByUrl`; restore with the returned fn. */
function installPngBrowser(bytesByUrl) {
  const previousFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
  const previousBitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  const fetches = [];
  globalThis.fetch = async (url) => {
    fetches.push(String(url));
    const bytes = bytesByUrl.get(String(url));
    assert.ok(bytes, `unexpected fetch ${url}`);
    return { ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer };
  };
  globalThis.createImageBitmap = async (blob) => simulateBrowserDecode(new Uint8Array(await blob.arrayBuffer()));
  return {
    fetches,
    restore() {
      if (previousFetch) Object.defineProperty(globalThis, 'fetch', previousFetch);
      else delete globalThis.fetch;
      if (previousBitmap) Object.defineProperty(globalThis, 'createImageBitmap', previousBitmap);
      else delete globalThis.createImageBitmap;
    },
  };
}

function makeLoaderRt(policy) {
  return { deps: { patchPolicy: policy }, imageCache: new Map(), doc: fakeDocument };
}

async function loadPixels(rt, url) {
  const canvas = await loadPngImage(rt, url);
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  return { canvas, pixels: Array.from({ length: canvas.width * canvas.height }, (_v, i) => Array.from(data.subarray(i * 4, i * 4 + 4))) };
}

// Pixel 0: native magenta key. Pixel 1: tRNS-transparent, non-magenta RGB
// (the WEB-05 victim). Pixel 2: plain opaque. Pixel 3: partial tRNS alpha.
const PALETTE = [[255, 0, 255], [12, 200, 96], [30, 40, 50], [250, 160, 20]];
const PALETTE_PNG = palettePng({ width: 4, palette: PALETTE, alphas: [255, 0, 255, 128], rows: [[0, 1, 2, 3]] });

test('WEB-05: strict decode retains tRNS-keyed RGB, then keys only magenta', async () => {
  const browser = installPngBrowser(new Map([['/art.png', PALETTE_PNG]]));
  try {
    const { policy, events } = trackedPolicy({ mode: 'strict-original' });
    const { pixels } = await loadPixels(makeLoaderRt(policy), '/art.png');
    assert.deepEqual(pixels[0], [255, 0, 255, 0], 'magenta stays transparent (RGB is not asserted: canvases may zero it)');
    assert.deepEqual(pixels[1], [12, 200, 96, 255], 'tRNS-keyed pixel keeps its original RGB, opaque');
    assert.deepEqual(pixels[2], [30, 40, 50, 255]);
    assert.deepEqual(pixels[3], [250, 160, 20, 255], 'partial tRNS alpha is discarded natively');
    assert.deepEqual(events, [], 'strict mode fires no B143 receipt');
  } finally {
    browser.restore();
  }
});

test('WEB-05: patched (default B143) decode unchanged: tRNS alpha honoured, magenta keyed', async () => {
  const browser = installPngBrowser(new Map([['/art.png', PALETTE_PNG]]));
  try {
    const { policy, events } = trackedPolicy({});
    const { pixels } = await loadPixels(makeLoaderRt(policy), '/art.png');
    assert.equal(pixels[0][3], 0, 'magenta keyed even in patched mode');
    assert.deepEqual(pixels[1], [0, 0, 0, 0], 'tRNS transparent pixel stays transparent (decoder destroyed its RGB)');
    assert.deepEqual(pixels[2], [30, 40, 50, 255]);
    assert.deepEqual(pixels[3], [250, 160, 20, 128], 'partial tRNS alpha preserved');
    assert.deepEqual(events.map((e) => [e.id, e.site, e.detail.url]), [['ROP1-B143', 'minigame.loadPngImage', '/art.png']]);
  } finally {
    browser.restore();
  }
});

test('WEB-05: B143 override alone flips the decode in both modes', async () => {
  const browser = installPngBrowser(new Map([['/art.png', PALETTE_PNG]]));
  try {
    const off = trackedPolicy({ overrides: { 'ROP1-B143': false } });
    const offPixels = (await loadPixels(makeLoaderRt(off.policy), '/art.png')).pixels;
    assert.deepEqual(offPixels[1], [12, 200, 96, 255]);
    assert.deepEqual(off.events, []);

    const on = trackedPolicy({ mode: 'strict-original', overrides: { 'ROP1-B143': true } });
    const onPixels = (await loadPixels(makeLoaderRt(on.policy), '/art.png')).pixels;
    assert.deepEqual(onPixels[1], [0, 0, 0, 0]);
    assert.deepEqual(onPixels[3], [250, 160, 20, 128]);
    assert.deepEqual(on.events.map((e) => e.id), ['ROP1-B143']);
  } finally {
    browser.restore();
  }
});

test('WEB-05: RGB PNG with a tRNS colour retains that colour in strict mode', async () => {
  const rgb = rgbPng({
    width: 3,
    rows: [[[255, 0, 255], [12, 200, 96], [30, 40, 50]]],
    trnsRgb: [12, 200, 96],
  });
  const browser = installPngBrowser(new Map([['/rgb.png', rgb]]));
  try {
    const strict = trackedPolicy({ mode: 'strict-original' });
    const strictPixels = (await loadPixels(makeLoaderRt(strict.policy), '/rgb.png')).pixels;
    assert.equal(strictPixels[0][3], 0);
    assert.deepEqual(strictPixels[1], [12, 200, 96, 255]);
    assert.deepEqual(strictPixels[2], [30, 40, 50, 255]);

    const patched = trackedPolicy({});
    const patchedPixels = (await loadPixels(makeLoaderRt(patched.policy), '/rgb.png')).pixels;
    assert.deepEqual(patchedPixels[1], [0, 0, 0, 0]);
    assert.deepEqual(patchedPixels[2], [30, 40, 50, 255]);
  } finally {
    browser.restore();
  }
});

test('WEB-05: valid PNG without tRNS decodes identically in both modes', async () => {
  const plain = palettePng({ width: 4, palette: PALETTE, rows: [[0, 1, 2, 3]] });
  const browser = installPngBrowser(new Map([['/plain.png', plain]]));
  try {
    for (const opts of [{}, { mode: 'strict-original' }]) {
      const { policy } = trackedPolicy(opts);
      const { pixels } = await loadPixels(makeLoaderRt(policy), '/plain.png');
      assert.equal(pixels[0][3], 0, 'magenta keyed');
      assert.deepEqual(pixels[1], [12, 200, 96, 255]);
      assert.deepEqual(pixels[2], [30, 40, 50, 255]);
      assert.deepEqual(pixels[3], [250, 160, 20, 255]);
    }
  } finally {
    browser.restore();
  }
});

test('WEB-05: cache key separates modes and B143 overrides (no stale cross-mode canvas)', async () => {
  const browser = installPngBrowser(new Map([['/art.png', PALETTE_PNG]]));
  try {
    const patched = trackedPolicy({});
    const strict = trackedPolicy({ mode: 'strict-original' });
    const patchedOff = trackedPolicy({ overrides: { 'ROP1-B143': false } });
    const rt = makeLoaderRt(patched.policy);

    const first = await loadPixels(rt, '/art.png');
    assert.deepEqual(first.pixels[1], [0, 0, 0, 0]);
    const again = await loadPixels(rt, '/art.png');
    assert.equal(again.canvas, first.canvas, 'same mode/url reuses the cached decode');
    assert.equal(browser.fetches.length, 1);

    rt.deps.patchPolicy = strict.policy;
    const strictLoaded = await loadPixels(rt, '/art.png');
    assert.notEqual(strictLoaded.canvas, first.canvas);
    assert.deepEqual(strictLoaded.pixels[1], [12, 200, 96, 255], 'strict decode is not the stale patched canvas');
    assert.equal(browser.fetches.length, 2);

    rt.deps.patchPolicy = patchedOff.policy; // same mode string, B143 flipped
    const offLoaded = await loadPixels(rt, '/art.png');
    assert.deepEqual(offLoaded.pixels[1], [12, 200, 96, 255]);
    assert.equal(browser.fetches.length, 3, 'override flip must not reuse the B143-on key');

    rt.deps.patchPolicy = patched.policy;
    const backAgain = await loadPixels(rt, '/art.png');
    assert.equal(backAgain.canvas, first.canvas, 'patched key still cached after other modes loaded');
    assert.equal(browser.fetches.length, 3);
  } finally {
    browser.restore();
  }
});

test('WEB-05: failed decode rejects and does not poison the cache', async () => {
  const truncated = PALETTE_PNG.subarray(0, 20);
  const bytesByUrl = new Map([['/art.png', truncated]]);
  const browser = installPngBrowser(bytesByUrl);
  try {
    const { policy } = trackedPolicy({ mode: 'strict-original' });
    const rt = makeLoaderRt(policy);
    await assert.rejects(loadPngImage(rt, '/art.png'), /png:/);
    bytesByUrl.set('/art.png', PALETTE_PNG);
    const { pixels } = await loadPixels(rt, '/art.png');
    assert.deepEqual(pixels[1], [12, 200, 96, 255], 'retry after failure decodes fresh');
  } finally {
    browser.restore();
  }
});

test('WEB-05: stripPngTrns validates PNGs and never mutates the source bytes', () => {
  const source = Uint8Array.from(PALETTE_PNG);
  const snapshot = Uint8Array.from(source);

  const stripped = stripPngTrns(source, { keepTrns: false });
  assert.deepEqual(source, snapshot, 'source bytes unchanged');
  assert.notEqual(stripped.bytes, source);
  assert.equal(stripped.stripped, 1);
  assert.ok(!Buffer.from(stripped.bytes).includes('tRNS'), 'tRNS chunk removed before decode');
  // The stripped bytes are what the strict loader hands the decoder:
  // simulated decode now yields the original RGB for the tRNS pixel.
  const decoded = simulateBrowserDecode(stripped.bytes);
  assert.deepEqual(Array.from(decoded.data.subarray(4, 8)), [12, 200, 96, 255]);

  const kept = stripPngTrns(source, { keepTrns: true });
  assert.deepEqual(kept.bytes, snapshot, 'kept bytes are byte-identical');
  assert.equal(kept.stripped, 0);
  assert.deepEqual(source, snapshot);

  assert.throws(() => stripPngTrns(Uint8Array.from([1, 2, 3]), { keepTrns: false }), /signature/);
  assert.throws(() => stripPngTrns(source.subarray(0, 20), { keepTrns: false }), /truncated/);
  assert.throws(
    () => stripPngTrns(concatBytes([source, Uint8Array.from([0])]), { keepTrns: false }),
    /trailing/,
  );
});

test('WEB-05: applyPngColorkey native rule keys magenta only (assets helper)', () => {
  const magenta = new Uint8ClampedArray([255, 0, 255, 200, 12, 200, 96, 0]);
  const strict = applyPngColorkey(Uint8ClampedArray.from(magenta), { policy: twinPolicy({ mode: 'strict-original' }) });
  assert.deepEqual(Array.from(strict), [255, 0, 255, 0, 12, 200, 96, 255]);
  const patched = applyPngColorkey(Uint8ClampedArray.from(magenta), { policy: twinPolicy({}) });
  assert.deepEqual(Array.from(patched), [255, 0, 255, 0, 12, 200, 96, 0], 'patched preserves decoded alpha except magenta');
});

/* ---- WEB-05 harness cadence: settled intro is native Process #1 ---- */

function countsBeforeIntro(commands) {
  let processes = 0; let renders = 0;
  for (const command of commands) {
    if (command.frame === 'intro') return { processes, renders };
    if (command.call === 'MainFrame_Process') processes += 1;
    else if (command.call === 'MainFrame_Render') renders += 1;
  }
  assert.fail('intro frame missing from published commands');
}

test('WEB-05 harness: published wall/lock commands run exactly one Process before intro', async () => {
  const root = resolve(import.meta.dirname, '../../..');
  const wallAudit = await import(pathToFileURL(resolve(root, 'tools/rop-audit/rop1-wall-render-cpu-audit.mjs')).href);
  const lockAudit = await import(pathToFileURL(resolve(root, 'tools/rop-audit/rop1-lock-repeat-cpu-audit.mjs')).href);
  // Counts are taken at the intro frame snapshot: the intro Process and
  // its Render have both completed, and no earlier Process/Render ran.
  assert.deepEqual(countsBeforeIntro(wallAudit.wallRenderCommands()), { processes: 1, renders: 1 });
  const plans = lockAudit.lockRepeatCpuPlans();
  assert.equal(plans.length, 9);
  for (const plan of plans) {
    assert.deepEqual(countsBeforeIntro(lockAudit.lockRepeatCpuCommands(plan)), { processes: 1, renders: 1 }, plan.name);
  }
});

test('WEB-05 harness: raster host settled intro is stable frame 1; extra advanceFrame(0) ticks to frame 2 and shifts only the arrow', async () => {
  const root = resolve(import.meta.dirname, '../../..');
  const fromRoot = (rel) => pathToFileURL(resolve(root, rel)).href;
  const { extractHostFunctions, readRop1HostSources } = await import(fromRoot('tools/rop-audit/rop1-audio-fast-audit.mjs'));
  const { HOST_NAMES, loadMiniExitModules, createMiniExitHost } = await import(fromRoot('tools/rop-audit/rop1-mini-exit-fast-audit.mjs'));
  const { createRasterMiniEnvironment } = await import(fromRoot('tools/rop-audit/rop1-ui-cpu-audit.mjs'));
  const policyModule = await import(fromRoot('src/packs/rop1/domain/patches/policy.js'));
  const previousPolicy = policyModule.getActivePatchPolicy();
  policyModule.setActivePatchPolicy(policyModule.STRICT_ORIGINAL_POLICY);
  const modules = await loadMiniExitModules(root);
  const host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const env = createRasterMiniEnvironment(root);
  let h = null;
  try {
    h = createMiniExitHost(host, modules, env, 4, {
      beforeMount(c) {
        c.childItems = (name) => modules.assets.groupChildren(modules.manifest, name).map((i) => ({ url: i.src, format: i.format }));
        c.sprites = modules.sprites;
      },
    });
    await env.raster.settle();
    const canvases = h.walk((e) => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400);
    assert.equal(canvases.length, 1);
    const ctx = canvases[0].getContext('2d');
    const frame1 = Uint8ClampedArray.from(ctx.getImageData(0, 0, 240, 400).data);
    assert.equal(h.ctx.gameFrame, 1, 'settled intro must be gameFrame 1 (first MainFrame_Process boundary)');
    assert.equal(h.mounted.session.snapshot().popup, 0, 'settled intro must still show the instructions popup');
    assert.equal(h.pending(), 1, 'settled intro must be the live scheduled canvas (one frame pending)');
    // Stable: re-sampling the settled canvas without a tick is identical.
    assert.deepEqual(Uint8ClampedArray.from(ctx.getImageData(0, 0, 240, 400).data), frame1);
    // NO-INPUT control: an extra zero-time tick is a real second frame.
    h.advanceFrame(0);
    assert.equal(h.ctx.gameFrame, 2);
    assert.equal(h.mounted.session.snapshot().popup, 0);
    const frame2 = ctx.getImageData(0, 0, 240, 400).data;
    let diffPixels = 0; let bounds = null;
    for (let p = 0; p < 240 * 400; p += 1) {
      const q = p * 4;
      const a = ((frame1[q] >> 3) << 11) | ((frame1[q + 1] >> 2) << 5) | (frame1[q + 2] >> 3);
      const b = ((frame2[q] >> 3) << 11) | ((frame2[q + 1] >> 2) << 5) | (frame2[q + 2] >> 3);
      if (a === b) continue;
      diffPixels += 1;
      const x = p % 240; const y = Math.floor(p / 240);
      bounds = bounds ?? [240, 400, -1, -1];
      bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y);
      bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
    }
    assert.ok(diffPixels > 0, 'extra tick must move the popup arrow phase');
    // Popup-0 arrow union over both phases (anchor 158,246; art 9x7):
    // the extra tick may shift only those pixels, nothing else.
    assert.ok(bounds[0] >= 158 && bounds[1] >= 245 && bounds[2] <= 166 && bounds[3] <= 252,
      `extra tick may only shift the popup arrow area, saw bounds ${bounds}`);
    // The mod-6 phase cycle returns: five more scheduled frames reach
    // gameFrame 7, whose canvas is again exactly the settled frame 1.
    for (let i = 0; i < 5; i += 1) h.advanceFrame(55);
    assert.equal(h.ctx.gameFrame, 7);
    assert.deepEqual(Uint8ClampedArray.from(ctx.getImageData(0, 0, 240, 400).data), frame1,
      'frame 7 phase must reproduce the settled frame 1 canvas exactly');
  } finally {
    try { h?.close(); } finally { env.restore(); policyModule.setActivePatchPolicy(previousPolicy); }
  }
});
