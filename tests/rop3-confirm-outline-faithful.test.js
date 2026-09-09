/** S09-11 — the selected start-confirm button reproduces the original outline.
 *
 *  MainMenu_drawYesNo @0x6e79c draws the unselected button through
 *  HF_DrawTextAnchorH @0x68afc and the selected one through HF_DrawTextOutline
 *  @0x662dc (@0x6e854 / @0x6e920) with white fill. The outline RGB argument is
 *  the return of Text_getTextSize @0x8f448 (the label's CP949 BYTE length):
 *  예 -> 0x000002, 아니오 -> 0x000006, both quantize to black. That looks like
 *  an original bug (length passed where a colour belongs) and is reproduced
 *  as ORIGINAL-BUG P3-S09-11.
 *
 *  MainMenu_drawOkPop @0x6f294 draws its OK label through the same routine
 *  with the intended explicit outline 0x37322a (@0x6f334-0x6f350).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describeRoP3StartConfirmDraw } from '../src/render/rop3/startconfirm.js';
import { paintRoP3Plan } from '../src/ui/rop3/index.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP3Text, drawRoP3Page } from '../src/render/rop3/text.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'font-glyphs.json')) && fs.existsSync(path.join(A3, 'content.json'));
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function harness() {
  const font = createBitmapFont(read(path.join(A3, 'font-glyphs.json')));
  const content = read(path.join(A3, 'content.json'));
  const entries = (name) => content.textBanks[name].entries ?? content.textBanks[name];
  const texts = (bank, id) => entries(bank === 5 ? 't/T_MAINM' : 't/T_SYS')[id] ?? null;
  const pixels = new Map();
  const ctx = {
    globalAlpha: 1, fillStyle: '#000',
    fillRect(x, y, w, h) {
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, ctx.fillStyle);
    },
    strokeRect() {}, drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
  };
  const paint = (plan) => paintRoP3Plan(ctx, plan, { font: { font, layout: layoutRoP3Text, drawPage: drawRoP3Page } });
  return { texts, pixels, paint };
}

test('selected 예/아니오 use the native Text_getTextSize word as a black outline', { skip: !HAVE }, () => {
  const { texts, pixels, paint } = harness();
  const plan = describeRoP3StartConfirmDraw({ kind: 'continue', yesNoSel: 0, texts, readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' } });
  const yes = plan.draws.find((d) => d.text === '예');
  const no = plan.draws.find((d) => d.text === '아니오');
  // Text_getTextSize @0x8f448 counts CP949 bytes: 예 = 2, 아니오 = 6.
  assert.equal(no.outline, 6, 'selected 아니오 passes Text_getTextSize = 6 as the outline RGB word');
  assert.equal(yes.outline, null, 'unselected 예 is plain HF_DrawTextAnchorH @0x6e818');
  paint(plan);
  // Both labels: 139 fill pixels + 219 outline-only pixels (the native run);
  // exactly one earlier white pixel is overwritten by the black outline.
  const ink = [...pixels.entries()].filter(([k, c]) => {
    const [x, y] = k.split(',').map(Number);
    return c !== '#000' && x >= 55 && x < 185 && y >= 278 && y < 298;
  });
  assert.equal(ink.length, 358);
  assert.equal(ink.filter(([, c]) => c === '#000000').length, 220, '219 outline-only + the covered fill pixel');
  assert.equal(pixels.get('153,288'), '#000000', 'native outline overwrites this earlier fill pixel');
});

test('result-card OK uses the explicit 0x37322a outline', { skip: !HAVE }, () => {
  const { texts, pixels, paint } = harness();
  const plan = describeRoP3StartConfirmDraw({ kind: 'restartSaved', texts });
  const ok = plan.draws.find((d) => d.kind === 'text-outline' && d.selected === true);
  assert.equal(ok.text, 'OK');
  assert.equal(ok.outline, 0x37322a, 'MainMenu_drawOkPop literal @0x6f2b4');
  paint(plan);
  const outlined = [...pixels.values()].filter((c) => c === '#313029').length; // 0x37322a -> 565 0x3130 -> #313029
  assert.equal(outlined, 104, 'the OK label carries its intended outline pixels');
});
