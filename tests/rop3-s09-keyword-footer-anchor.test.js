/** S09-03: Keyword room/character footer right-anchor matches native HF_DrawItemTextAnchorH2.
 *
 *  KeywordMenu_drawBg @0x6be3c (0x6c454-0x6c46c formats "%s/%s" from keyword room
 *  and character; 0x6c488-0x6c4c0 calls HF_DrawItemTextAnchorH2 @0x670c8 at
 *  CX+106, CY+129 [out-of-game -12], width 212, end strlen-1, right anchor 2).
 *
 *  HF_DrawItemTextAnchorH2 @0x670c8 (0x67168-0x67184) anchor-2 right alignment
 *  measures with HF_GetWidth2 @0x62e3c (which returns 1 + bounded advance sum)
 *  and subtracts its result from anchor x: `r8 = x - w`.
 *
 *  For shipped 감옥/류태현 (11 bytes): pen sum is 62, 1-based native width is 63.
 *  With CX=120, x is 226, so the native origin is 226 - 63 = 163 (not 226 - 62 = 164).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  describeRoP3KeywordNative,
  nbCmEffState,
  rop3NotebookOps,
  rop3NotebookText,
  paintRoP3NotebookOps,
} from '../src/render/rop3/notebook.js';
import { layoutRoP3Text } from '../src/render/rop3/text.js';

test('S09-03: KeywordMenu footer right anchor subtracts native 1-based bounded width (HF_DrawItemTextAnchorH2 @0x670c8)', () => {
  const st = {
    cat: 0,
    tab: 0,
    mm: { cur: 0, top: 0, count: 1 },
    cm: nbCmEffState(),
    ids: [0],
  };
  const ctx = {
    st,
    inGame: true,
    paperMot: 0xd,
    lcd: { CX: 120, CY: 200, W: 240, H: 400 },
    miniMapIdx: 0,
    keyCnt: 1,
    textWidth: () => 10,
    textLen: (t) => t.length,
    maxFrame: () => 1,
    getSwitchKeyword: () => 2, // read
    roomOf: () => 0,
    charOf: () => 0,
    textOf: (k) => {
      if (k === 'RoomTitle:0') return '감옥';
      if (k === 'CharName:0') return '류태현';
      if (k === 'KeywordSubect:0') return '수기';
      return '';
    },
  };

  const calls = describeRoP3KeywordNative(ctx);
  // Find footer call ['HF_DrawItemTextAnchorH2', 'BUF', 226, 329, 212, 'S:감옥/류태현', 0, 0, 10, 2]
  const footerCall = calls.find((c) => c[0] === 'HF_DrawItemTextAnchorH2' && c[9] === 2);
  assert.ok(footerCall, 'footer call present in describeRoP3KeywordNative');
  assert.equal(footerCall[2], 226, 'footer call anchor x is CX + 106 = 226');

  const ops = rop3NotebookOps([footerCall], { text: (tok) => rop3NotebookText(tok) });
  assert.equal(ops.length, 1);
  assert.equal(ops[0].kind, 'nbpage');
  assert.equal(ops[0].anchor, 2);

  const drawOrigins = [];
  const font = {
    font: {},
    layout: (val, opt) => layoutRoP3Text(val, opt),
    drawPage: (_target, _font, page, originX, originY) => {
      drawOrigins.push({
        text: page.lines[0]?.items?.map((it) => it.char).join(''),
        originX,
        originY,
      });
    },
  };

  paintRoP3NotebookOps({}, ops, { font });
  assert.equal(drawOrigins.length, 1);
  assert.equal(drawOrigins[0].text, '감옥/류태현');
  // Native HF_GetWidth2 is 1 + 5*11 + 7 = 63. Anchor x (226) - 63 = 163.
  assert.equal(drawOrigins[0].originX, 163);
});
