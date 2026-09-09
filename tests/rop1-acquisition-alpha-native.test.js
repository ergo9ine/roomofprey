import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { paintAcquisition } from '../src/render/native-acquisition.js';
import { describeAcquisitionDraw } from '../src/ui/native-acquisition.js';

// Original ELF efbedbec...ba930: EventMgr_drawEvtPopup 0x36314 loads
// alpha140, 0x3633c calls DM_FillRectAlphaRGB (0x32b0c). The RGB565 path
// unpacks destination, multiplies by 255-alpha, shifts right8, and repacks.
// These fixed triples were read from actual saved V11 base PNGs and the
// original native payload. Collection: rop1-v11-popup-math-20261002-v2.json,
// SHA47481b4f285cf06b2823e966d7f1eaaa11512c2f23e400501e0375e72afbc697.
// No scratch file or fresh guest run is needed to run this regression.
const SAVED_PIXELS = [
  // model row, x,y, actual base RGB, native565, erroneous Canvas565
  [2, 62, 132, [29, 26, 33], 2113, 2145],
  [2, 150, 132, [21, 13, 19], 32, 2081],
  [2, 151, 132, [34, 31, 36], 2145, 2146],
  [2, 114, 143, [71, 70, 65], 6371, 8451],
  [2, 165, 147, [89, 87, 77], 8484, 10532],
  [9, 90, 132, [109, 98, 95], 10564, 12645],
  [9, 165, 135, [133, 106, 93], 14692, 14725],
  [31, 91, 132, [47, 53, 53], 4258, 4291],
  [31, 107, 132, [4, 6, 21], 0, 1],
  [31, 97, 162, [21, 25, 35], 65, 2114],
  [160, 62, 132, [70, 68, 73], 6372, 8420],
  [160, 148, 137, [8, 8, 8], 0, 32],
];
const pack = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
// Independent channel-domain formula (does not import native-alpha.js).
const nativeBlack140 = word => ((Math.floor((word >> 11) * 115 / 256)) << 11)
  | ((Math.floor(((word >> 5) & 63) * 115 / 256)) << 5)
  | Math.floor((word & 31) * 115 / 256);
const assets = { rmi: { 2: 'item' }, gameUi: ['person'], rmkw: ['keyword'], rmgc: [0, 1, 2, 3, 'arrow'] };
const plan = type => describeAcquisitionDraw({ type, itemId: 2, characterRow: 3, keywordId: 5, name: 'subject', common: 'common' });

function pixelRenderer() {
  const pixels = new Uint8ClampedArray(240 * 400 * 4), calls = [], stack = [];
  for (let k = 0; k < pixels.length; k += 4) pixels.set([213, 173, 93, 255], k);
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 0.37, fillStyle: '#123456', strokeStyle: '#abcdef', lineWidth: 5,
    save() { calls.push('save'); stack.push([this.globalAlpha, this.fillStyle, this.strokeStyle, this.lineWidth]); },
    restore() { calls.push('restore'); [this.globalAlpha, this.fillStyle, this.strokeStyle, this.lineWidth] = stack.pop(); },
    // Model the old opaque-destination Canvas operation, so the old product
    // fails on actual output words rather than only on a forbidden method.
    fillRect(x, y, w, h) {
      calls.push(['canvas-fill', x, y, w, h]); assert.equal(this.fillStyle, '#000');
      for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) {
        const p = (row * 240 + col) * 4;
        for (let channel = 0; channel < 3; channel++) pixels[p + channel] = Math.round(pixels[p + channel] * (1 - this.globalAlpha));
      }
    },
    getImageData(x, y, w, h) {
      calls.push(['read', x, y, w, h]); const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) data.set(pixels.subarray(((y + row) * 240 + x) * 4, ((y + row) * 240 + x + w) * 4), row * w * 4);
      return { data, width: w, height: h };
    },
    putImageData(image, x, y) {
      calls.push(['write', x, y, image.width, image.height]);
      for (let row = 0; row < image.height; row++) pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4), ((y + row) * 240 + x) * 4);
    },
    strokeRect(x, y, w, h) {
      calls.push(['border', x, y, w, h]); assert.equal(this.globalAlpha, 1); assert.equal(this.lineWidth, 1);
      assert.equal(this.strokeStyle, 'rgb(100,100,100)');
      const left = Math.floor(x), top = Math.floor(y), right = Math.floor(x + w), bottom = Math.floor(y + h);
      for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) {
        if (row === top || row === bottom || col === left || col === right) pixels.set([100, 100, 100, 255], (row * 240 + col) * 4);
      }
    },
  };
  return { ctx, pixels, calls, font: {}, drawAnchored(...a) { calls.push(['image', ...a]); }, drawRunText(...a) { calls.push(['text', ...a]); } };
}
const pixelWord = (renderer, x, y) => { const p = (y * 240 + x) * 4; return pack(...renderer.pixels.subarray(p, p + 3)); };

describe('ROP1 acquisition RGB565 alpha140', () => {
  for (const type of [0, 1, 2]) {
    it(`type${type}: saved actual background/native vectors reject Canvas rounding`, () => {
      for (const [row, x, y, rgb, expected, oldCanvas] of SAVED_PIXELS) {
        const r = pixelRenderer(); r.pixels.set([...rgb, 255], (y * 240 + x) * 4);
        paintAcquisition(r, plan(type), assets);
        assert.equal(pixelWord(r, x, y), expected, `native saved row${row} at ${x},${y}`);
        assert.notEqual(pixelWord(r, x, y), oldCanvas);
      }
    });

    it(`type${type}: all 65536 destination words use native truncation once`, () => {
      const interior = 115 * 49;
      for (let start = 0; start < 65536; start += interior) {
        const r = pixelRenderer(), length = Math.min(interior, 65536 - start);
        for (let i = 0; i < length; i++) {
          const word = start + i, x = 62 + i % 115, y = 132 + Math.floor(i / 115);
          const rr = word >> 11, gg = (word >> 5) & 63, bb = word & 31;
          // PNG-style replicated low bits must be discarded before blending.
          r.pixels.set([(rr << 3) | (rr >> 2), (gg << 2) | (gg >> 4), (bb << 3) | (bb >> 2), 255], (y * 240 + x) * 4);
        }
        paintAcquisition(r, plan(type), assets);
        for (let i = 0; i < length; i++) assert.equal(pixelWord(r, 62 + i % 115, 132 + Math.floor(i / 115)), nativeBlack140(start + i), `word ${start + i}`);
        assert.equal(r.calls.filter(c => c[0] === 'write').length, 1);
      }
    });
  }

  it('touches exactly the 117x51 frame, preserves opaque border, art order and caller state', () => {
    const r = pixelRenderer(), before = r.pixels.slice();
    paintAcquisition(r, plan(0), assets, true);
    for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
      const p = (y * 240 + x) * 4;
      if (x < 61 || x > 177 || y < 131 || y > 181) assert.deepEqual(r.pixels.subarray(p, p + 4), before.subarray(p, p + 4));
      else if (x === 61 || x === 177 || y === 131 || y === 181) assert.equal(pixelWord(r, x, y), pack(100, 100, 100));
    }
    assert.deepEqual(r.calls.map(c => Array.isArray(c) ? c[0] : c), ['save', 'read', 'write', 'border', 'image', 'text', 'text', 'image', 'restore']);
    assert.deepEqual(r.calls[1], ['read', 61, 131, 117, 51]);
    assert.deepEqual(r.calls[2], ['write', 61, 131, 117, 51]);
    assert.deepEqual(r.calls[7], ['image', 'arrow', 166, 173, 9, 1]);
    assert.deepEqual([r.ctx.globalAlpha, r.ctx.fillStyle, r.ctx.strokeStyle, r.ctx.lineWidth], [0.37, '#123456', '#abcdef', 5]);
  });

  it('missing original art fails before any read, write or state save', () => {
    const r = pixelRenderer(), before = r.pixels.slice();
    assert.throws(() => paintAcquisition(r, plan(0), { ...assets, rmi: {} }), /p\/RMI/);
    assert.deepEqual(r.calls, []); assert.deepEqual(r.pixels, before);
  });

  it('unsupported pixel context fails closed without approximate fallback or art draw', () => {
    const r = pixelRenderer(), before = r.pixels.slice(); delete r.ctx.getImageData;
    assert.throws(() => paintAcquisition(r, plan(0), assets), TypeError);
    assert.deepEqual(r.calls, ['save', 'restore']); assert.deepEqual(r.pixels, before);
  });
});
