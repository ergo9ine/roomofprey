import assert from 'node:assert/strict';
import test from 'node:test';

import { getHelpBody, getHelpTitle, getHelpEntry } from '../src/resources/native-help-text.js';
import { paginateHelpBody, helpDefaultColor, helpPageCount, createHelpMenu } from '../src/ui/native-secondary-menu.js';
import { helpPlan } from '../src/render/native-secondary-menu.js';

// Approved ROP1-B288 (S08-02): HelpMenu_setText 0x499c8 reads getLinkedText(3, topic+8) from t/RTH_TOUCH (VFS record 468);
// entry 10 contains '여러개의', entry 15 contains '여러가지'. Port improves to '여러 개의' / '여러 가지' (same class as ROP1-B254).
test('Approved ROP1-B288 (S08-02): help texts spacing corrected', () => {
  const body2 = getHelpBody(2);
  const body7 = getHelpBody(7);

  // Corrected forms present, joined forms absent.
  assert.ok(body2.includes('여러 개의'), 'body2 contains 여러 개의');
  assert.ok(!body2.includes('여러개의'), 'body2 does not contain 여러개의');
  // The preceding correctly spaced '두 개의' remains.
  assert.ok(body2.includes('두 개의'), 'body2 keeps 두 개의');
  assert.ok(body7.includes('여러 가지'), 'body7 contains 여러 가지');
  assert.ok(!body7.includes('여러가지'), 'body7 does not contain 여러가지');
  // B254 correction still holds.
  assert.ok(body7.includes('발생할 수'), 'body7 keeps 발생할 수');
  assert.ok(!body7.includes('발생 할'), 'body7 does not contain 발생 할');

  // Entry ids/byte offsets unchanged (framing).
  assert.equal(getHelpEntry(10).byteOffset, 486);
  assert.equal(getHelpEntry(15).byteOffset, 1529);
  assert.equal(getHelpTitle(2), '인벤토리');
  assert.equal(getHelpTitle(7), '기타');

  // Page counts unchanged vs APK: topic 2 has 4 pages, topic 7 has 2 pages.
  assert.equal(paginateHelpBody(body2, { iconsEnabled: false, defaultColor: helpDefaultColor(2) }).length, 4, 'topic2 page count 4');
  assert.equal(paginateHelpBody(body7, { iconsEnabled: false, defaultColor: helpDefaultColor(7) }).length, 2, 'topic7 page count 2');

  // Render-plan lines: topic2 page3 line3 is '이템을 여러 개의', topic7 page2 line3 is '여러 가지 문제가'
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');

  const pages2 = paginateHelpBody(body2, { iconsEnabled: false, defaultColor: helpDefaultColor(2) });
  const lines2p3 = pages2[2].lines.map(glyphText);
  const joined2 = lines2p3.join('\n');
  assert.ok(joined2.includes('여러 개의'), `topic2 p3 contains 여러 개의: ${JSON.stringify(lines2p3)}`);
  assert.ok(!joined2.includes('여러개의'), 'topic2 p3 no joined');

  const pages7 = paginateHelpBody(body7, { iconsEnabled: false, defaultColor: helpDefaultColor(7) });
  const lines7p2 = pages7[1].lines.map(glyphText);
  const joined7 = lines7p2.join('\n');
  assert.ok(joined7.includes('여러 가지'), `topic7 p2 contains 여러 가지: ${JSON.stringify(lines7p2)}`);
  assert.ok(!joined7.includes('여러가지'), 'topic7 p2 no joined');

  // HelpPlan renders the corrected bodies without throwing.
  const s2 = createHelpMenu({ topic: 2, page: 3, phase: 'ingame' });
  const plan2 = helpPlan(s2);
  assert.ok(plan2.ops.some((op) => op.op === 'body-lines'));
  const s7 = createHelpMenu({ topic: 7, page: 2, phase: 'ingame' });
  const plan7 = helpPlan(s7);
  assert.ok(plan7.ops.some((op) => op.op === 'body-lines'));

  // Other topics unchanged: check that topic 1 (기본 조작) still contains the admitted joined form '일반/아이템커서변경' which is not corrected (it would overflow).
  const body1 = getHelpBody(1);
  assert.ok(body1.includes('일반/아이템커서변경'), 'topic1 keeps 일반/아이템커서변경 (not corrected)');
  assert.ok(body1.includes('맵터치'), 'topic1 keeps 맵터치');
});
