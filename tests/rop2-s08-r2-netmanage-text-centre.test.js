/** Pack 2 S08-09 (round 2, ORIGINAL_BUG reproduced): HF_DrawTextAnchorH2
 *  mode 1 centres a printed line from the CAPPED HF_GetWidth2 measurement,
 *  not from the glyphs it actually prints.
 *
 *  Native libroomofprey2.arm32:
 *   - NetMenu_drawOkCancel @0x6ad74 sends the state-5 body (shipped
 *     T_SKT[1]) to HF_DrawTextAnchorH2 @0x55188 at x 120, wrap width 200.
 *   - HF_GetWidth2 @0x523cc starts at pen 1 (@0x523fc), adds each glyph
 *     advance and returns the PREVIOUS pen when the next would pass the cap
 *     (@0x5242c..0x52440); the anchor origin is `x - (w >> 1)`
 *     (@0x55518-0x55520 / 0x55c40-0x55c48).
 *   - The printer's own wrap test fits the last glyph by its inclusive
 *     extent (pen+advance-1, @0x555a4..0x555d4), so that glyph is printed
 *     outside the measured width: the first four shipped lines are 11 px
 *     wider than their centre measure.
 *
 *  Both pack-2 NetManage painters must keep that original offset.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { rop2HfGetWidth, rop2HfGetWidthCapped } from '../src/render/rop2/text.js';
import { describeRoP2NetManageDraw } from '../src/render/rop2/secondary.js';
import { describeRoP2MenuDraw } from '../src/render/rop2/menu.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
const BODY = content.textBanks['t/T_SKT'].entries[1];
const LINES = [
  '데이타 저장하기 기능은 번호변경/기기',
  '변경/부득이한 게임삭제후 재 다운로드',
  '시 지금까지 저장된 게임데이타(아이템',
  '/룸/게임설정)를 보호하기 위한 기능입',
  '니다.',
  '(통화료/정보료 무료)',
];

test('S08-09: the state-5 body centres each line from the capped HF_GetWidth2 measure', () => {
  assert.deepEqual(LINES.map((l) => rop2HfGetWidth(l)), [201, 201, 201, 202, 29, 113],
    'full glyph advance (the port measure the original does NOT use here)');
  assert.deepEqual(LINES.map((l) => rop2HfGetWidthCapped(l, 200)), [190, 190, 190, 191, 29, 113],
    'HF_GetWidth2 @0x523cc cap-200 measure');
  assert.deepEqual(LINES.map((l) => 120 - (rop2HfGetWidthCapped(l, 200) >> 1)), [25, 25, 25, 25, 106, 64],
    'HF_DrawTextAnchorH2 @0x55188 mode-1 origin x - (w >> 1)');

  const plan = describeRoP2NetManageDraw({ netState: 5, cursor: 1, bodyText: BODY, labels: ['예', '아니오'] });
  const body = plan.draws.filter((d) => d.kind === 'text' && LINES.includes(d.text));
  assert.deepEqual(body.map((d) => d.centreWidth), [190, 190, 190, 191, 29, 113],
    'the plan centres from the capped measure while the printed line keeps every glyph');
  assert.deepEqual(body.map((d) => 120 - (d.centreWidth >> 1)), [25, 25, 25, 25, 106, 64]);
});

test('S08-09: the in-game data-management painter keeps the same original offset', () => {
  const ops = describeRoP2MenuDraw(
    { open: true, tab: 4, installed: 4, anim: 0, netmanage: { netState: 5, cursor: 1 } },
    { gameFrameCount: 0 },
    content,
    { inGame: true },
  );
  const body = (ops.draws ?? []).filter((d) => d.kind === 'opt-label' && LINES.includes(d.text));
  assert.deepEqual(body.map((d) => d.centreWidth), [190, 190, 190, 191, 29, 113]);
});
