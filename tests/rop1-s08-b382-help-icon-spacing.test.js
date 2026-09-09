import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { getHelpBody, getHelpEntry } from '../src/resources/native-help-text.js';
import { paginateHelpBody, helpDefaultColor, createHelpMenu } from '../src/ui/native-secondary-menu.js';
import { helpPlan } from '../src/render/native-secondary-menu.js';

// Approved ROP1-B382 (S08-03): The APK help bank t/RTH_TOUCH (VFS record 468,
// payload 3797871) entry 9 is served verbatim by HelpMenu_setText 0x499e8
// (getLinkedText(3, topic+8)) and paginated by HF_GetLineCount 0x47410 at
// width 96, 6 lines a page. Entry 9 joins '아이콘1번째'..'아이콘5번째',
// 'MAP아이콘' and 'MENU아이콘'; pack 1 serves the spaced standard
// ('아이콘 1번째'..'아이콘 5번째', 'MAP 아이콘', 'MENU 아이콘') while
// '맵터치' stays as shipped — an input name like '확인키' (ROP1-B348).
// The spaced variant keeps the body at 18 lines on 3 pages (6/6/6).
test('Approved ROP1-B382 (S08-03): icon key labels spaced, 맵터치 stays, pagination unchanged', () => {
  const body1 = getHelpBody(1);
  for (let n = 1; n <= 5; n += 1) {
    assert.ok(body1.includes(`아이콘 ${n}번째`), `body1 contains 아이콘 ${n}번째`);
    assert.ok(!body1.includes(`아이콘${n}번째`), `body1 drops 아이콘${n}번째`);
  }
  assert.ok(body1.includes('MAP 아이콘'), 'body1 contains MAP 아이콘');
  assert.ok(!body1.includes('MAP아이콘'), 'body1 drops MAP아이콘');
  assert.ok(body1.includes('MENU 아이콘'), 'body1 contains MENU 아이콘');
  assert.ok(!body1.includes('MENU아이콘'), 'body1 drops MENU아이콘');
  assert.ok(body1.includes('맵터치'), 'body1 keeps 맵터치 (input name, like 확인키)');
  assert.ok(!body1.includes('맵 터치'), 'body1 does not space 맵터치');
  // Earlier approvals still hold.
  assert.ok(body1.includes('인물 파일'), 'B327 인물 파일 stays');
  assert.ok(body1.includes('키워드 파일'), 'B327 키워드 파일 stays');
  assert.ok(body1.includes('맵터치$: 커서'), 'B254 map-touch space stays');
  assert.ok(body1.includes('일반/아이템커서변경'), 'B327 line-1 joined form stays');
  // Help bank framing unchanged: offsets unchanged.
  assert.equal(getHelpEntry(9).byteOffset, 243);
  // Pagination: 3 pages, 18 lines unchanged (layout rule in fix-input).
  for (const phase of ['nogame', 'ingame']) {
    const state = createHelpMenu({ topic: 1, phase });
    assert.equal(state.pageCount, 3, `topic1 pageCount 3 in ${phase}`);
    assert.equal(state.title, '기본 조작', `topic1 title in ${phase}`);
  }
  const pages1 = paginateHelpBody(body1, { iconsEnabled: true, defaultColor: helpDefaultColor(1) });
  assert.equal(pages1.length, 3, 'topic1 paginate 3 pages');
  assert.deepEqual(pages1.map((p) => p.lines.length), [6, 6, 6], 'topic1 6/6/6 lines');
  assert.equal(pages1.flatMap((p) => p.lines).length, 18, 'topic1 18 lines');
  // No line starts with punctuation (layout rule).
  for (const p of pages1) {
    for (const ln of p.lines) {
      const txt = ln.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
      assert.ok(!/^\s*[;,.]/.test(txt), `no punctuation-leading line: ${JSON.stringify(txt)}`);
    }
  }
  // Render-plan lines show the spaced forms.
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  const plan1 = helpPlan(createHelpMenu({ topic: 1, page: 1, phase: 'ingame' }));
  const bodyLines1 = plan1.ops.find((op) => op.op === 'body-lines');
  const lines1 = bodyLines1.lines.map(glyphText);
  assert.ok(lines1.some((l) => l === '아이콘 1번째: 일'), `page1 line 1 spaced: ${JSON.stringify(lines1)}`);
  const plan3 = helpPlan(createHelpMenu({ topic: 1, page: 3, phase: 'ingame' }));
  const bodyLines3 = plan3.ops.find((op) => op.op === 'body-lines');
  const lines3 = bodyLines3.lines.map(glyphText);
  assert.ok(lines3.some((l) => l === 'MAP 아이콘: 미니'), `page3 has MAP 아이콘 line: ${JSON.stringify(lines3)}`);
  assert.ok(lines3.some((l) => l === 'MENU 아이콘: 메'), `page3 has MENU 아이콘 line: ${JSON.stringify(lines3)}`);

  // Body topic 2: '확인키를' stays as shipped (input name, ROP1-B348).
  const body2 = getHelpBody(2);
  assert.ok(body2.includes('확인키를'), 'body2 keeps 확인키를');
  assert.equal(body2.includes('확인 키'), false, 'body2 does not space 확인키');
});

test('Approved ROP1-B382 (S08-03): the marker sits on its site', () => {
  const helpSrc = fs.readFileSync(new URL('../src/resources/native-help-text.js', import.meta.url), 'utf8');
  assert.match(helpSrc, /\/\/ Approved ROP1-B382 \(S08-03\):/);
});
