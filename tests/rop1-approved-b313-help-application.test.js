import assert from 'node:assert/strict';
import test from 'node:test';

import { getHelpBody, getHelpTitle, getHelpEntry } from '../src/resources/native-help-text.js';
import { paginateHelpBody, helpDefaultColor, createHelpMenu } from '../src/ui/native-secondary-menu.js';
import { helpPlan } from '../src/render/native-secondary-menu.js';

// Approved ROP1-B313 (S08-01): HelpMenu_setText 0x499c8 reads getLinkedText(3, topic+8) from t/RTH_TOUCH (VFS record 468);
// entry 12 contains '어플리케이션'. Standard spelling is '애플리케이션'; the port improves to '애플리케이션' (same class as ROP1-B302/B254/B288).
test('Approved ROP1-B313 (S08-01): help topic 멀티태스킹 spelling corrected', () => {
  const body = getHelpBody(4);

  // Corrected form present, original non-standard form absent.
  assert.equal(body, '멀티태스킹 지원 단말기에서는 통화 중 또는 멀티태스킹 KEY 구동 시 애플리케이션이 일시 정지되지 않을 수 있습니다.');
  assert.ok(body.includes('애플리케이션이'), 'body contains 애플리케이션이');
  assert.ok(!body.includes('어플리케이션'), 'body does not contain 어플리케이션');
  // Earlier corrections still hold.
  assert.ok(body.includes('KEY'), 'body keeps KEY');
  assert.ok(!body.includes('KET'), 'body does not contain KET');
  assert.ok(!body.includes('통화 중  또는'), 'single space only');

  // Entry id/byte offset unchanged (framing).
  assert.equal(getHelpEntry(12).byteOffset, 1176);
  assert.equal(getHelpTitle(4), '멀티태스킹');

  // Page count and byte spans unchanged vs APK: topic 4 has 2 pages, spans [0,98), [98,111).
  const pages = paginateHelpBody(body, { iconsEnabled: false, defaultColor: helpDefaultColor(4) });
  assert.equal(pages.length, 2, 'topic4 page count 2');
  assert.deepEqual(
    pages.map((p) => [p.span.startByte, p.span.startByte + p.span.byteLength]),
    [[0, 98], [98, 111]],
    'topic4 spans stay [0,98),[98,111)',
  );

  // Render-plan lines: topic4 page1 line5 is '애플리케이션이 일' (same break as the original '어플리케이션이 일').
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  const lines = pages[0].lines.map(glyphText);
  assert.equal(lines[4], '애플리케이션이 일', `topic4 p1 line5: ${JSON.stringify(lines)}`);
  const joined = lines.join('');
  assert.ok(joined.includes('애플리케이션이 일시'), 'page1 contains 애플리케이션이 일시 across lines 5-6');

  // HelpPlan renders the corrected body without throwing.
  const s = createHelpMenu({ topic: 4, page: 1, phase: 'ingame' });
  const plan = helpPlan(s);
  assert.ok(plan.ops.some((op) => op.op === 'body-lines'));
});
