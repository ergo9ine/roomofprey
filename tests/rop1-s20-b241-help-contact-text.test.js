/**
 * Approved ROP1-B241 (S20-V01), owner decisions 2026-11-13:
 * "게임 문의에 이메일을 nostalgic9ine@gmail.com 으로 변경. 전화번호 삭제."
 * followed by "홈페이지 문구도 제거해줘." - the game-inquiry page now shows
 * only the e-mail label and address.
 *
 * Native rule: loadCommon 0x5bf50-0x5bf5c loads linked bank 3 't/RTH_TOUCH';
 * HelpMenu_setText 0x499e8-0x49a18 selects bank3[topic+8] (body 13 for topic 5
 * '게임 문의') and lays it out at width 0x60 with six-line pages
 * (HF_GetLineCount 0x47410; /6 magic 0x2aaaaaab at 0x49b5c; six lines at
 * 0x49aa4). The port draws the same bank through createHelpMenu ->
 * helpPlan('body-lines'); the approved correction lives in the pack-1 text
 * layer only (src/resources/native-help-text.js). Shipped assets are untouched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  getHelpBank,
  getHelpBody,
  getHelpTopic,
  HELP_TOPIC_COUNT,
} from '../src/resources/native-help-text.js';
import { TRTI_BANK } from '../src/resources/linked-text.js';
import {
  createHelpMenu,
  helpDefaultColor,
  helpGeometryOf,
  helpTitleBar,
  paginateHelpBody,
} from '../src/ui/native-secondary-menu.js';
import { helpPlan } from '../src/render/native-secondary-menu.js';

const APPROVED_BODY = '이메일 :;nostalgic9ine@gmail.com';
// Shipped APK t/RTH_TOUCH entry 13 (VFS payload 3797871 + byteOffset 1289),
// kept here so the width oracle still pins the original native layout.
const SHIPPED_BODY = '홈페이지 :;www.eamobile;.co.kr;이메일 :;surpport@eamobile.co.kr;전화 :;02-559-8787';
// Digest of entries 0..12,14,15 (everything except the approved entry 13) as
// `${id}\0${text}\n`, UTF-8, after the Approved ROP1-B22/B24/B254 corrections.
// Re-stamped for ROP1-B254 (S08-Y03); the base value for the pre-B254 text was
// c253d4ecfb7a2f2c20e7ccc55c6dc6d6c2aae03d8571273ff1bde4b797be231b.
// Approved ROP1-B288 (S08-02) retarget: entries 10/15 gain one space each
// ('여러개의' -> '여러 개의', '여러가지' -> '여러 가지' in
// src/resources/native-help-text.js); the post-B254 value was
// 46430ed32a2c2a30ac9db5c054152f86f4e95de8fff79745401deabfe9b33e1c.
// Approved ROP1-B313 (S08-01) retarget: entry 12 '어플리케이션' -> '애플리케이션' in
// src/resources/native-help-text.js; the post-B288 value was
// 2424fc9b21a7bc5314e5183bb5d8f53c20a52d596a5285dd3b1392847167f2da.
// Approved ROP1-B327 (S08-01) retarget: entry 9 '인물파일' -> '인물 파일' and
// '키워드파일' -> '키워드 파일' in src/resources/native-help-text.js; the post-B313 value was
// 2d8ee5a2405c11b45a3c8dd0e0625b70143b3dddf40ea82836193d4675392d60.
// Approved ROP1-B348 (S08-R32-01) retarget: entry 3 '게임진행방식' -> '게임 진행 방식',
// entry 9 '게임저장' -> '게임 저장', '미니맵보기' -> '미니맵 보기', '메뉴열기' -> '메뉴 열기',
// entry 15 '강제종료' -> '강제 종료' in src/resources/native-help-text.js; '확인키' stays joined.
// HelpMenu_Render 0x49d1c 0x49da4..0x49db4, HelpMenu_setText 0x499c8 0x499e8..0x49a18; the post-B327 value was
// 1673971e47ba80d9cedd5d1395220f8a408102a45fd72fb4cee3f1ebcc2d5aab.
// Approved ROP1-B382 (S08-03) retarget: entry 9 '아이콘1번째' -> '아이콘 1번째' (and 2..5),
// 'MAP아이콘' -> 'MAP 아이콘', 'MENU아이콘' -> 'MENU 아이콘' in
// src/resources/native-help-text.js; '맵터치' stays joined; the post-B348 value was
// 5e0db03f2764f810e08768e3d3de6224a86913518fa964d2b0bd2d6591f37386.
const OTHER_ENTRIES_SHA256 = 'bb2616c187f33809b83fcc6f982b6c16df9664d22e25ff26977dfe0c9458854f';

const glyphText = (line) => line.items
  .filter((it) => it.kind === 'glyph' || it.kind === 'icon')
  .map((it) => it.char ?? it.letter).join('');

test('ROP1-B241: drawn game-inquiry body carries only the new e-mail', () => {
  assert.equal(HELP_TOPIC_COUNT, 8);
  assert.equal(getHelpTopic(5).title, '게임 문의');
  assert.equal(getHelpTopic(5).bodyId, 13);
  assert.equal(getHelpBody(5), APPROVED_BODY);
  // Owner decision 2026-11-13: no homepage label/address, no telephone
  // label/number and none of the shipped misspelling remain.
  for (const gone of ['홈페이지', 'eamobile', '.co.kr', '전화', '02-559-8787', 'surpport']) {
    assert.ok(!getHelpBody(5).includes(gone), `topic 5 must not contain ${gone}`);
  }
  // Every other bank entry is the shipped base text, except the
  // Approved ROP1-B288 spacing corrections in entries 10 and 15, the
  // Approved ROP1-B313 spelling correction in entry 12 and the
  // Approved ROP1-B327 notebook-name spacing in entry 9.
  const other = getHelpBank()
    .filter((entry) => entry.id !== 13)
    .map((entry) => `${entry.id}\u0000${entry.text}\n`).join('');
  assert.equal(createHash('sha256').update(other, 'utf8').digest('hex'), OTHER_ENTRIES_SHA256);
});

test('ROP1-B241: the support bank (t/RTI) is not drawn in pack 1 and stays shipped', () => {
  // InfoMenu_Render 0x4970c-0x49718 reads bank 4 ids 7 and 8 only
  // (getLinkedText(4, r5+7) for r5=0,1); the port has no pack-1 consumer of
  // TRTI_BANK, so entries 3 ('02-565-8062') and 5 (old e-mail) stay archival.
  assert.equal(TRTI_BANK.length, 9);
  assert.equal(TRTI_BANK[3], '02-565-8062');
  assert.equal(TRTI_BANK[5], 'surpport@eamobile.co.kr');
  for (let topic = 0; topic < HELP_TOPIC_COUNT; topic++) {
    const drawn = helpPlan(createHelpMenu({ topic, phase: 'ingame' }))
      .ops.filter((op) => op.op === 'body-lines')
      .flatMap((op) => op.lines).map(glyphText).join('\n');
    assert.ok(!drawn.includes('02-565-8062'), `topic ${topic} draws the support number`);
    assert.ok(!drawn.includes('surpport@eamobile.co.kr'), `topic ${topic} draws the support e-mail`);
  }
});

test('ROP1-B241: topic 5 paginates to one three-line page and drops the scrollbar (ROP1-B210 re-derived)', () => {
  const pages = paginateHelpBody(getHelpBody(5), { iconsEnabled: false, defaultColor: helpDefaultColor(5) });
  assert.equal(pages.length, 1);
  assert.deepEqual(pages[0].lines.map(glyphText), [
    '이메일 :', 'nostalgic9ine', '@gmail.com',
  ]);
  // HF_GetByteLenPrintable width 96: ASCII occupies 7 px with a pen+6 wrap
  // test, so the 23-character address wraps at 13 characters (91 px <= 96).
  assert.deepEqual(pages[0].lines.map((line) => line.width), [47, 91, 70]);
  for (const line of pages[0].lines) assert.ok(line.width <= 96, `line '${glyphText(line)}' overflows`);
  // The shipped text needed a second page (8 printable lines -> floor(7/6)+1).
  assert.equal(paginateHelpBody(SHIPPED_BODY, { iconsEnabled: false, defaultColor: helpDefaultColor(5) }).length, 2);
  // Topic bar keeps eight topics; only the page count changed.
  const geo = helpGeometryOf('ingame');
  assert.equal(helpTitleBar(geo.title.x, geo.title.y).segments.length, 8);
});

test('ROP1-B241: the production help plan paints the corrected topic in both phases', () => {
  for (const phase of ['ingame', 'nogame']) {
    const state = createHelpMenu({ topic: 5, phase });
    assert.equal(state.pageCount, 1);
    const plan = helpPlan(state);
    const title = plan.ops.find((op) => op.op === 'text' && op.align === 'center');
    assert.equal(title.text, '게임 문의');
    const body = plan.ops.filter((op) => op.op === 'body-lines');
    assert.equal(body.length, 1);
    const lines = body[0].lines.map(glyphText);
    assert.deepEqual(lines, [
      '이메일 :', 'nostalgic9ine', '@gmail.com',
    ]);
    assert.ok(lines.includes('@gmail.com'));
    assert.equal(body[0].pageCount, 1);
    assert.ok(!lines.some((line) => line.includes('전화') || line.includes('02-559-8787')));
    assert.ok(!lines.some((line) => line.includes('홈페이지') || line.includes('eamobile')));
    assert.ok(!plan.ops.some((op) => op.op === 'scrollbar'), 'single page must not paint the scrollbar');
  }
});
