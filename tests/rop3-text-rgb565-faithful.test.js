import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutRoP3Text, drawRoP3Page, drawRoP3PageAligned } from '../src/render/rop3/text.js';
import { describeRoP3CreditsDraw, createRoP3CreditsState, paintRoP3CreditsPlan } from '../src/render/rop3/credits.js';

// Native HF_GetColorBy @ 0x63838, MC_grpGetPixelFromRGB @ 0x91be0, HF_DrawPixel @ 0x63f78:
// All text ink colors, including CTT escapes ($ = 0xa32d24 -> 0xa164, | = 0xab5636 -> 0xaaa6)
// and base pen colors, are quantized to RGB565 in the 16-bit framebuffer.

test('drawRoP3Page quantizes CTT escape and base colors to RGB565 (HF_GetColorBy 0x63838, MC_grpGetPixelFromRGB 0x91be0)', () => {
  const drawnGlyphs = [];
  const fakeCtx = {
    fillRect() {},
  };
  const fakeFont = {
    drawGlyph(_ctx, ch, x, y, color) {
      drawnGlyphs.push({ ch, x, y, color });
    },
  };

  // Test with '$' ($[1.밀실탈출:검은방3]) and '|'
  const layout = layoutRoP3Text('$A|B', { defaultColor: '#c7bdad' });
  drawRoP3Page(fakeCtx, fakeFont, layout.pages[0], 0, 0);

  assert.equal(drawnGlyphs.length, 2);
  // Raw $ is #a32d24; 565-quantized is #a52c21 (0xa164)
  assert.equal(drawnGlyphs[0].color, '#a52c21', 'CTT escape $ must be quantized to RGB565 #a52c21');
  // Raw | is #ab5636; 565-quantized is #ad5531 (0xaaa6)
  assert.equal(drawnGlyphs[1].color, '#ad5531', 'CTT escape | must be quantized to RGB565 #ad5531');

  // Test drawRoP3PageAligned with base color #c7bdad
  drawnGlyphs.length = 0;
  const layoutBase = layoutRoP3Text('A', { defaultColor: '#c7bdad' });
  drawRoP3PageAligned(fakeCtx, fakeFont, layoutBase.pages[0], 10, 20);
  assert.equal(drawnGlyphs.length, 1);
  // #c7bdad quantized to 565: 0xc7>>3=24 (up5=198=0xc6), 0xbd>>2=47 (up6=190=0xbe), 0xad>>3=21 (up5=173=0xad) -> #c6bead
  assert.equal(drawnGlyphs[0].color, '#c6bead', 'base color must be quantized to RGB565');
});

test('credits roll text quantizes CTT escape heading colors to RGB565', () => {
  const drawnGlyphs = [];
  const fakeCtx = {
    save() {},
    restore() {},
    fillRect() {},
    set fillStyle(_v) {},
    set globalAlpha(_v) {},
  };
  const fontAssets = {
    font: {
      font: {
        drawGlyph(_ctx, ch, x, y, color) {
          drawnGlyphs.push({ ch, x, y, color });
        },
      },
      layout: layoutRoP3Text,
      drawPage: drawRoP3Page,
    },
  };

  const state = createRoP3CreditsState({ text: '|Header', lineCount: 1 });
  const plan = describeRoP3CreditsDraw(state);
  paintRoP3CreditsPlan(fakeCtx, plan, fontAssets);

  assert.ok(drawnGlyphs.length > 0);
  assert.equal(drawnGlyphs[0].color, '#ad5531', 'heading | glyph must be drawn with RGB565 color #ad5531');
});
