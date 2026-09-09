import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROP3_CREDITS_TIMING,
  createRoP3CreditsState,
  describeRoP3CreditsDraw,
  paintRoP3CreditsPlan,
} from '../src/render/rop3/credits.js';

// Native HF_DrawTextAnchorH2 @ 0x67d78 (called by EventMgr_drawStaff @ 0x46150 at 0x46274):
// 0x68284: ldrsb r3, [r3] (reads HEIGHT_HAN = 11)
// 0x68290: add r3, r3, #5 (11 + 5 = 16)
// 0x68294: add r2, r2, r3 (y += 16)
// Native staff-roll pitch is exactly 16 pixels per row.
test('staff credits use native 16-pixel row pitch (EventMgr_drawStaff 0x46150, HF_DrawTextAnchorH2 0x67d78)', () => {
  assert.equal(
    ROP3_CREDITS_TIMING.lineStride,
    16,
    'ROP3_CREDITS_TIMING.lineStride must be 16 (HEIGHT_HAN 11 + 5)',
  );

  const text = 'Line 0;Line 1;Line 2;Line 3;Line 4;Line 5';
  const state = createRoP3CreditsState({ text, lineCount: 6 });
  state.scrollY = 100;
  const plan = describeRoP3CreditsDraw(state);
  const textOp = plan.draws.find((d) => d.kind === 'roll-text');
  assert.ok(textOp, 'roll-text draw op must exist');
  assert.equal(textOp.lineStride, 16, 'plan draw op lineStride must be 16');

  const drawnLines = [];
  const fakeCtx = {
    save() {},
    restore() {},
    fillRect() {},
    set fillStyle(_v) {},
    set globalAlpha(_v) {},
  };
  const fakeFontAssets = {
    font: {
      font: {},
      layout(str, opts) {
        const parts = str.split(';');
        return {
          pages: [
            {
              lines: parts.map((t, idx) => ({
                text: t,
                width: 100,
                lineIndex: idx,
              })),
            },
          ],
        };
      },
      drawPage(_ctx, _font, page, x, y, opts) {
        drawnLines.push({ text: page.lines[0].text, x, y, lineHeight: opts?.lineHeight });
      },
    },
  };

  paintRoP3CreditsPlan(fakeCtx, plan, fakeFontAssets);
  assert.equal(drawnLines.length, 6);
  assert.equal(drawnLines[0].y, 100);
  assert.equal(drawnLines[1].y, 116);
  assert.equal(drawnLines[3].y, 148); // 100 + 3 * 16
  assert.equal(drawnLines[5].y, 180); // 100 + 5 * 16
});
