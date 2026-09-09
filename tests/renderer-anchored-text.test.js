/** Anchored text off-by-one: Renderer.drawRunText uses the native width.
 *
 * Native evidence: HF_GetWidth2 0x470f4 starts its nonempty width
 * accumulator at 1 (`mov r7,#1`); ItemData_DrawTextAnchor 0x4a638 lands
 * anchor2 at x-width and anchor1 at x-(width>>1); HF_DrawTextAnchorH2
 * anchor1 0x48954..0x4896c draws at x-(width>>1). The common-notice
 * painter already applies the +1 (native-common-notice.js); this suite
 * pins the generic drawRunText path on stub and real fonts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Renderer } from '../src/render/renderer.js';
import { createBitmapFont } from '../src/render/font.js';

const stubFont = (widthOf) => ({
  measureLine: (text) => ({ width: widthOf(text) }),
  drawLine: (ctx, text, x, y, opts) => {
    ctx.drawn.push({ text, x, y, color: opts?.color });
  },
});
const stubRenderer = (widthOf) => {
  const drawn = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ imageSmoothingEnabled: false }),
  };
  const renderer = new Renderer(canvas);
  renderer.setFont(stubFont(widthOf));
  renderer.ctx.drawn = drawn;
  const font = renderer.font;
  font.drawLine = (ctx, text, x, y, opts) => {
    drawn.push({ text, x, y, color: opts?.color });
  };
  return { renderer, drawn };
};

test('center/right pens use 1+width (HF_GetWidth2 0x470f4), empty stays', () => {
  const { renderer, drawn } = stubRenderer(() => 11);
  renderer.drawRunText('odd-width', 120, 200, '#fff', 'center');
  // Native (11+1)>>1 = 6 left of x; the old width>>1 = 5 was 1px right.
  assert.equal(drawn[0].x, 114);
  renderer.drawRunText('odd-width', 168, 200, '#fff', 'right');
  assert.equal(drawn[1].x, 168 - 12);
  renderer.drawRunText('odd-width', 11, 337, '#fff', 'left');
  assert.equal(drawn[2].x, 11);
});

test('even widths keep the legacy pen; empty text draws at x', () => {
  const { renderer, drawn } = stubRenderer(() => 10);
  renderer.drawRunText('even', 120, 200, '#fff', 'center');
  assert.equal(drawn[0].x, 120 - 5); // (10+1)>>1 = 5, same as 10>>1
  renderer.drawRunText('even', 168, 200, '#fff', 'right');
  assert.equal(drawn[1].x, 168 - 11);
  const empty = stubRenderer(() => 0);
  empty.renderer.drawRunText('', 120, 200, '#fff', 'center');
  assert.equal(empty.drawn[0].x, 120);
  empty.renderer.drawRunText('', 168, 200, '#fff', 'right');
  assert.equal(empty.drawn[1].x, 168);
});

test('real bitmap font: anchored pens follow 1+measured width', () => {
  const fontJson = JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', import.meta.url), 'utf8'));
  const font = createBitmapFont(fontJson);
  const canvas = { width: 0, height: 0, getContext: () => ({ imageSmoothingEnabled: false }) };
  const renderer = new Renderer(canvas);
  const pens = [];
  // The recovered font object is frozen: delegate through a wrapper that
  // records the anchored pen instead of painting glyphs.
  renderer.setFont({
    ...font,
    drawLine: (ctx, text, x, y, opts) => {
      pens.push({ text, x });
      void ctx;
      void y;
      void opts;
    },
  });
  const width = font.measureLine('검은 방').width;
  assert.ok(width > 0);
  renderer.drawRunText('검은 방', 120, 124, '#fff', 'center');
  assert.equal(pens[0].x, 120 - ((width + 1) >> 1));
  renderer.drawRunText('검은 방', 190, 124, '#fff', 'right');
  assert.equal(pens[1].x, 190 - (width + 1));
});
