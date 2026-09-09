/** RGB565 quantization for gameover fills and ending description text (S17-05).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *
 * 1. EventMgr_drawGra @0x4414c:
 *    - 0x4424c-0x44284 fills top bar through DM_FillRectRGB @0x3e2b4 with 0x474747.
 *    - MC_grpGetPixelFromRGB 16-bit branch @0x91c30-0x91c40 converts 0x474747 to
 *      565 word 0x4228 (expanding back to #424542, not unquantized #474747).
 *
 * 2. EndDscMenu_drawText @0x8bd08:
 *    - Unlocked descriptions load 0x37322a from literal @0x8c108 at 0x8c0dc,
 *      call HF_SetColor @0x8c0e0, then MenuFrame_drawPageText @0x8c0e4.
 *    - HF_SetColor @0x639b4 calls MC_grpGetPixelFromRGB, converting 0x37322a to
 *      565 word 0x3185 (expanding back to #313029, not unquantized #37322a).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  paintRoP3GameOverPlan, roP3GameOverRenderFrame, createRoP3GameOverState,
} from '../src/render/rop3/gameover.js';
import { paintRoP3NotebookOps } from '../src/render/rop3/notebook.js';

test('S17-05: game-over top bar fill applies RGB565 quantization (0x474747 -> #424542)', () => {
  let topBarColor = null;
  const fakeCtx = {
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    _fill: '',
    set fillStyle(v) { this._fill = v; },
    get fillStyle() { return this._fill; },
    fillRect(x, y, w, h) {
      if (y === 0 && h === 52) topBarColor = this.fillStyle;
    },
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData() {},
    drawImage() {},
  };

  const plan = roP3GameOverRenderFrame(createRoP3GameOverState(5));
  const assets = {
    banks: { 'i/IMG_GO_GRA': { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
  };

  paintRoP3GameOverPlan(fakeCtx, plan, assets);
  assert.equal(
    topBarColor,
    '#424542',
    'native EventMgr_drawGra @0x4424c top bar 0x474747 quantizes to 565 word 0x4228 (#424542)',
  );
});

test('S17-05: ending description page text applies RGB565 quantization (0x37322a -> #313029)', () => {
  let laidOutColor = null;
  const fakeFont = {
    font: {},
    layout(text, opts) {
      laidOutColor = opts.defaultColor;
      return { pages: [{ lines: [{ text, width: 20 }] }] };
    },
    drawPage() {},
  };

  paintRoP3NotebookOps(
    {},
    [{ kind: 'nbpage', text: '안녕', x: 10, y: 10, w: 100, color: 0x37322a }],
    { font: fakeFont },
  );

  assert.equal(
    laidOutColor,
    '#313029',
    'native EndDscMenu_drawText @0x8bd08 pen 0x37322a quantizes to 565 word 0x3185 (#313029)',
  );
});
