import assert from 'node:assert/strict';
import test from 'node:test';

import { getHelpBody, getHelpTitle, getHelpEntry } from '../src/resources/native-help-text.js';
import { paginateHelpBody, helpDefaultColor, createHelpMenu } from '../src/ui/native-secondary-menu.js';
import { helpPlan } from '../src/render/native-secondary-menu.js';

// Approved ROP1-B327 (S08-01): HelpMenu_setText 0x499c8 reads getLinkedText(3, topic+8) from t/RTH_TOUCH (VFS record 468);
// HelpMenu_Render 0x49d1c draws topic 1 (id 9) at width 96 / 6 lines via HF_DrawTextIncludeImage.
// The APK writes '일반/아이템커서변경' joined on line 1 but '아이템커서 변경' spaced on line 2,
// and '인물파일' / '키워드파일' joined, while the game names those pages '인물 파일' / '키워드 파일' elsewhere.
// Port spaces 인물 파일 and 키워드 파일, keeps 아이템커서 변경 joined (its space would make 19 lines/4 pages);
// measured with paginateHelpBody (equal to HF_GetLineCount): shipped 18/3, spaced 18/3, full 19/4.
// Approved ROP1-B348 (S08-R32-01) separately spaces 게임 저장 etc.; B327 spans shift again to [0,101),[101,178),[178,244).
// Approved ROP1-B382 (S08-03) spaces the icon key labels; spans shift again to [0,104),[104,183),[183,251).
test('Approved ROP1-B327 (S08-01) + Approved ROP1-B348 (S08-R32-01): help topic 기본 조작 notebook names spaced', () => {
  const body = getHelpBody(1);

  // Corrected forms present, joined forms absent for the two notebook names.
  assert.ok(body.includes('인물 파일'), 'body contains 인물 파일');
  assert.ok(!body.includes('인물파일'), 'body does not contain joined 인물파일');
  assert.ok(body.includes('키워드 파일'), 'body contains 키워드 파일');
  assert.ok(!body.includes('키워드파일'), 'body does not contain joined 키워드파일');
  // Line-1 vs line-2 asymmetry stays as shipped (spacing line 1 would overflow to 4 pages).
  assert.ok(body.includes('일반/아이템커서변경'), 'line 1 stays joined');
  assert.ok(body.includes('아이템커서 변경'), 'line 2 stays spaced');
  assert.ok(!body.includes('일반/아이템커서 변경'), 'line-1 spaced form not applied');
  // Earlier corrections still hold.
  assert.ok(body.includes('맵터치$: 커서'), 'B254 map-touch space stays');
  assert.ok(!body.includes('인물파일파일'), 'B22 duplicate stays corrected');

  // Entry id/byte offset unchanged (framing).
  assert.equal(getHelpEntry(9).byteOffset, 243);
  assert.equal(getHelpTitle(1), '기본 조작');

  // Page count stays 3 (18 lines), spans follow B327 plus B348 and B382 spaces.
  const pages = paginateHelpBody(body, { iconsEnabled: true, defaultColor: helpDefaultColor(1) });
  assert.equal(pages.length, 3, 'topic1 page count 3');
  // Approved ROP1-B382 (S08-03) retarget: the spaced icon labels shift the byte spans.
  assert.deepEqual(
    pages.map((p) => [p.span.startByte, p.span.startByte + p.span.byteLength]),
    [[0, 104], [104, 183], [183, 251]],
    'topic1 spans [0,104),[104,183),[183,251) after B382',
  );

  // Render-plan lines: the split now reads '물 파일' on page 2.
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  const state1 = createHelpMenu({ topic: 1, page: 1, phase: 'ingame' });
  assert.equal(state1.pageCount, 3);
  const plan1 = helpPlan(state1);
  const body1 = plan1.ops.find((op) => op.op === 'body-lines');
  assert.ok(body1);
  // Approved ROP1-B382 (S08-03) retarget: the spaced icon 3 line ends page 1.
  assert.equal(glyphText(body1.lines.at(-1)), '아이콘 3번째: 인');
  const state2 = createHelpMenu({ topic: 1, page: 2, phase: 'ingame' });
  const plan2 = helpPlan(state2);
  const body2 = plan2.ops.find((op) => op.op === 'body-lines');
  assert.equal(glyphText(body2.lines[0]), '물 파일');

  // Every other help topic is unchanged (titles + a spot body).
  assert.equal(getHelpTitle(0), '검은 방');
  assert.equal(getHelpTitle(7), '기타');
  assert.ok(getHelpBody(0).includes('밀실을 조사하여'));
  assert.ok(getHelpBody(4).includes('애플리케이션이'));
  assert.ok(getHelpBody(7).includes('여러 가지'));
});
