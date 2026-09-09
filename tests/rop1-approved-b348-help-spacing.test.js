import assert from 'node:assert/strict';
import test from 'node:test';

import { getHelpBody, getHelpTitle, getHelpEntry } from '../src/resources/native-help-text.js';
import { paginateHelpBody, helpDefaultColor, createHelpMenu } from '../src/ui/native-secondary-menu.js';
import { helpPlan } from '../src/render/native-secondary-menu.js';

// Approved ROP1-B348 (S08-R32-01): The APK help bank t/RTH_TOUCH (VFS record 468, loadCommon 0x5bf50..0x5bf5c bank 3)
// is drawn verbatim by HelpMenu_Render 0x49d1c (0x49da4..0x49db4, title = getLinkedText(3, topic)) and
// HelpMenu_setText 0x499c8 (0x49a00..0x49a18, body = getLinkedText(3, topic+8)) with no transform.
// Entry 3 '게임진행방식', entry 9 '...게임저장; ...미니맵보기; ...메뉴열기', entry 15 '...강제종료...'
// are spacing slips; the game's non-touch help t/RTH writes the same action spaced ('메뉴 열기'),
// and earlier approvals already spaced 인물 파일 / 키워드 파일 in the same key list.
// The owener approved spacing of five words; '확인키' stays as shipped.
test('Approved ROP1-B348 (S08-R32-01): help title and action labels spaced, 확인키 stays, pagination unchanged', () => {
  // Title topic 3.
  assert.equal(getHelpTitle(3), '게임 진행 방식', 'title 3 spaced');
  assert.equal(getHelpEntry(3).byteOffset, 63, 'title byteOffset still 63');
  assert.equal(getHelpTitle(3).includes('게임진행방식'), false, 'title no longer joined');
  assert.equal(getHelpTitle(3).includes('게임 진행 방식'), true, 'title spaced form present');

  // Body topic 1: three action labels.
  const body1 = getHelpBody(1);
  assert.ok(body1.includes('게임 저장'), 'body1 contains 게임 저장');
  assert.ok(!body1.includes('게임저장'), 'body1 does not contain 게임저장');
  assert.ok(body1.includes('미니맵 보기'), 'body1 contains 미니맵 보기');
  assert.ok(!body1.includes('미니맵보기'), 'body1 does not contain 미니맵보기');
  assert.ok(body1.includes('메뉴 열기'), 'body1 contains 메뉴 열기');
  assert.ok(!body1.includes('메뉴열기'), 'body1 does not contain 메뉴열기');
  // Earlier fixes still hold, and the deliberately kept joined line-1 form overlaps only via '일반/아이템커서변경' (not one of these five).
  assert.ok(body1.includes('인물 파일'), 'B327 인물 파일 stays');
  assert.ok(body1.includes('키워드 파일'), 'B327 키워드 파일 stays');
  assert.ok(body1.includes('맵터치$: 커서'), 'B254 map-touch space stays');
  // Pagination: 3 pages, 18 lines unchanged (layout rule in fix-input).
  for (const phase of ['nogame', 'ingame']) {
    const state = createHelpMenu({ topic: 1, phase });
    assert.equal(state.pageCount, 3, `topic1 pageCount 3 in ${phase}`);
    assert.equal(state.title, '기본 조작', `topic1 title in ${phase}`);
  }
  const pages1 = paginateHelpBody(body1, { iconsEnabled: true, defaultColor: helpDefaultColor(1) });
  assert.equal(pages1.length, 3, 'topic1 paginate 3 pages');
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
  const plan2 = helpPlan(createHelpMenu({ topic: 1, page: 2, phase: 'ingame' }));
  const bodyLines2 = plan2.ops.find((op) => op.op === 'body-lines');
  assert.ok(bodyLines2, 'topic1 page2 body-lines exists');
  const lines2 = bodyLines2.lines.map(glyphText);
  assert.ok(lines2.some((l) => l === '임 저장'), `page2 contains '임 저장': ${JSON.stringify(lines2)}`);
  const plan3 = helpPlan(createHelpMenu({ topic: 1, page: 3, phase: 'ingame' }));
  const bodyLines3 = plan3.ops.find((op) => op.op === 'body-lines');
  const lines3 = bodyLines3.lines.map(glyphText);
  assert.ok(lines3.some((l) => l === '맵 보기'), `page3 contains '맵 보기': ${JSON.stringify(lines3)}`);

  // Body topic 2: '확인키' stays joined as shipped.
  const body2 = getHelpBody(2);
  assert.ok(body2.includes('확인키'), 'body2 still contains 확인키');
  assert.ok(!body2.includes('확인 키') || body2.includes('확인키'), '확인 키 not introduced');
  // Actually 확인키 must stay and not be spaced to 확인 키.
  assert.equal(body2.includes('확인 키'), false, 'body2 does not contain spaced 확인 키');
  for (const phase of ['nogame', 'ingame']) {
    assert.equal(createHelpMenu({ topic: 2, phase }).pageCount, 4, `topic2 pageCount 4 in ${phase}`);
  }
  const pages2 = paginateHelpBody(body2, { iconsEnabled: false, defaultColor: helpDefaultColor(2) });
  assert.equal(pages2.length, 4);
  assert.equal(pages2.flatMap((p) => p.lines).length, 24, 'topic2 24 lines');

  // Body topic 7: 강제 종료.
  const body7 = getHelpBody(7);
  assert.ok(body7.includes('강제 종료'), 'body7 contains 강제 종료');
  assert.ok(!body7.includes('강제종료'), 'body7 does not contain 강제종료');
  for (const phase of ['nogame', 'ingame']) {
    assert.equal(createHelpMenu({ topic: 7, phase }).pageCount, 2, `topic7 pageCount 2 in ${phase}`);
  }
  const pages7 = paginateHelpBody(body7, { iconsEnabled: false, defaultColor: helpDefaultColor(7) });
  assert.equal(pages7.length, 2);
  assert.equal(pages7.flatMap((p) => p.lines).length, 11, 'topic7 11 lines');
  const plan7 = helpPlan(createHelpMenu({ topic: 7, page: 1, phase: 'ingame' }));
  const bodyLines7 = plan7.ops.find((op) => op.op === 'body-lines');
  const lines7 = bodyLines7.lines.map(glyphText);
  assert.ok(lines7.some((l) => l === '게임 중 강제 종'), `topic7 page1 line '게임 중 강제 종': ${JSON.stringify(lines7)}`);

  // Help bank framing unchanged: offsets unchanged.
  assert.equal(getHelpEntry(9).byteOffset, 243);
  assert.equal(getHelpEntry(15).byteOffset, 1529);
  assert.equal(getHelpEntry(10).byteOffset, 486);
});
