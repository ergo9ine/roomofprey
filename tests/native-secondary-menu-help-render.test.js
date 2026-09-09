/** Native help + shared arrow/scrollbar: topics, six-line pages, phase geometry, exact lines. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHelpBody,
  getHelpTitle,
  HELP_TOPIC_COUNT,
} from '../src/resources/native-help-text.js';
import {
  arrowLines,
  createHelpMenu,
  helpDefaultColor,
  helpKey,
  helpPageCount,
  helpPageLines,
  helpRenderCached,
  helpSetTopic,
  helpTitleBar,
  helpTouch,
  isHelpGreenTopic,
  layoutHelpBody,
  paginateHelpBody,
  scrollBarHit,
  scrollBarPlan,
} from '../src/ui/native-secondary-menu.js';
import { createRecordingAdapter, helpPlan, paintPlan } from '../src/render/native-secondary-menu.js';

// APK t/RTH_TOUCH entry 13 as shipped (VFS payload 3797871 + byteOffset 1289).
// Approved ROP1-B241 (S20-V01) replaces the DRAWN topic-5 text in the port
// (src/resources/native-help-text.js), so the native width/span oracles below
// stay pinned to the shipped APK string.
const SHIPPED_TOPIC5 = '홈페이지 :;www.eamobile;.co.kr;이메일 :;surpport@eamobile.co.kr;전화 :;02-559-8787';

test('exact bank3 extraction: eight topics, body id = topic + 8', () => {
  assert.equal(HELP_TOPIC_COUNT, 8);
  assert.equal(getHelpTitle(0), '검은 방');
  assert.equal(getHelpTitle(7), '기타');
  assert.ok(getHelpBody(1).includes('인물 파일'));
  assert.ok(getHelpBody(4).includes('KEY'));
  assert.throws(() => getHelpTitle(8), RangeError);
  assert.throws(() => getHelpBody(-1), RangeError);
});

test('ROP1-B24 (S08-R3-02) + ROP1-B254 (S08-Y03) multitasking help corrects the shipped KET and double-space typos', () => {
  // Approved ROP1-B24 (S08-R3-02): HelpMenu_setText 0x499f0 reads bank3 entry 12.
  // Shipped t/RTH_TOUCH entry 12 has typo KET at offset 3799101; the port corrects KET to KEY.
  // Approved ROP1-B254 (S08-Y03): the shipped entry also has '통화 중  또는' with two
  // spaces (HelpMenu_setText 0x49a18 draws both 7-px advances); the port writes one.
  // Approved ROP1-B313 (S08-01): the shipped '어플리케이션' is improved to '애플리케이션'.
  assert.equal(getHelpBody(4),
    '멀티태스킹 지원 단말기에서는 통화 중 또는 멀티태스킹 KEY 구동 시 애플리케이션이 일시 정지되지 않을 수 있습니다.');
  assert.ok(!getHelpBody(4).includes('KET'));
  assert.ok(!getHelpBody(4).includes('통화 중  또는'));
  const pages = paginateHelpBody(getHelpBody(4), { iconsEnabled: false, defaultColor: helpDefaultColor(4) });
  const firstPageText = pages[0].lines.flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  assert.ok(firstPageText.includes('KEY'), firstPageText);
});

test('ROP1-B22 (S08-02) + ROP1-B254 (S08-Y03) + ROP1-B327 (S08-01) + Approved ROP1-B348 (S08-R32-01) + Approved ROP1-B382 (S08-03) controls help', () => {
  // Approved ROP1-B22 (S08-02): HelpMenu_setText 0x499c8 selects bank3[topic+8] at 0x499e8-0x49a18;
  // shipped t/RTH_TOUCH entry9 has 인물파일파일 at VFS3798114 (byte99).
  // Approved ROP1-B254 (S08-Y03): the shipped map-touch entry has '\맵터치$:커서'
  // without the space every other entry uses after '$:'.
  // Approved ROP1-B327 (S08-01): the APK joins 인물파일 and 키워드파일; the port spaces 인물 파일 and 키워드 파일
  // (아이템커서 변경 stays joined because its space would make 19 lines/4 pages).
  // Approved ROP1-B348 (S08-R32-01): the APK joins 게임저장 / 미니맵보기 / 메뉴열기; the port writes 게임 저장, 미니맵 보기, 메뉴 열기.
  // Approved ROP1-B382 (S08-03): the APK joins 아이콘1번째..아이콘5번째, MAP아이콘, MENU아이콘; the port writes the spaced standard ('맵터치' stays).
  // HelpMenu_Render 0x49da4..0x49db4, HelpMenu_setText 0x49a00..0x49a18 (bank 3, VFS record 468).
  const correctedBody = [
    '\\아이콘 1번째$: 일반/아이템커서변경',
    '\\아이콘 2번째$: 인벤토리 순서대로 아이템커서 변경',
    '\\아이콘 3번째$: 인물 파일',
    '\\아이콘 4번째$: 키워드 파일',
    '\\아이콘 5번째$: 게임 저장',
    '\\맵터치$: 커서 이동/선택/조사/사용',
    '\\MAP 아이콘$: 미니맵 보기',
    '\\MENU 아이콘$: 메뉴 열기',
  ].join(';');
  assert.equal(getHelpBody(1), correctedBody);
  const pages = paginateHelpBody(getHelpBody(1), { iconsEnabled: true });
  // Approved ROP1-B382 (S08-03) retarget: the spaced icon labels shift the byte spans.
  assert.deepEqual(pages.map(({ span }) => [span.startByte, span.startByte + span.byteLength]),
    [[0, 104], [104, 183], [183, 251]]);
  for (const phase of ['nogame', 'ingame']) {
    let state = helpKey(createHelpMenu({ phase }), 6).state;
    assert.deepEqual([state.topic, state.title, state.page, state.pageCount], [1, '기본 조작', 1, 3]);
    assert.equal(state.bodyText, correctedBody);
    const first = helpPlan(state).ops.find((op) => op.op === 'body-lines');
    const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
    // Approved ROP1-B382 (S08-03) retarget: the spaced icon 3 line ends page 1.
    assert.equal(glyphText(first.lines.at(-1)), '아이콘 3번째: 인');
    state = helpKey(state, 8).state;
    assert.equal(state.page, 2);
    const second = helpPlan(state).ops.find((op) => op.op === 'body-lines');
    assert.equal(glyphText(second.lines[0]), '물 파일');
  }
});

test('Approved ROP1-B254 (S08-Y03): help plans draw the corrected 통화 중 / 발생할 / 맵터치 texts', () => {
  // HelpMenu_setText 0x49a18 reads bank3[topic+8] and draws it verbatim through
  // HF_DrawTextAnchorH2 0x48858 (a space at pen>0 is a 7-px advance, so the
  // shipped double space really widened '중  또는'; only leading spaces are
  // skipped). The port keeps the layout engine and corrects exactly the three
  // shipped typos; B22/B24 stay applied.
  const planLines = (topic, page) => {
    const state = createHelpMenu({ topic, page, phase: 'ingame' });
    const plan = helpPlan(state);
    const body = plan.ops.find((op) => op.op === 'body-lines');
    assert.ok(body, `topic ${topic} page ${page} body-lines`);
    return body.lines.map((line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
  };

  const t4 = planLines(4, 1);
  assert.ok(t4.some((line) => line.includes('중 또는 멀티태스')), t4.join('|'));
  assert.ok(!t4.some((line) => line.includes('중  또는')), 'single space only');
  assert.ok(getHelpBody(4).includes('KEY'), 'ROP1-B24 KET->KEY stays applied');

  const t7 = planLines(7, 2);
  assert.ok(t7.some((line) => line.includes('발생할 수')));
  assert.ok(!getHelpBody(7).includes('발생 할'));

  const t1 = planLines(1, 2);
  assert.ok(t1.some((line) => line.includes('맵터치: 커서')), t1.join('|'));
  assert.ok(!getHelpBody(1).includes('맵터치$:커서'));
  assert.ok(getHelpBody(1).includes('인물 파일;'), 'ROP1-B327 spaced name; ROP1-B22 duplicate remains corrected');
  assert.ok(!getHelpBody(1).includes('인물파일파일'));
});

test('topic/page wrap with reset to page 1 on topic change', () => {
  let state = createHelpMenu({ topic: 0, page: 1, phase: 'ingame', revision: 1 });
  assert.equal(state.title, getHelpTitle(0));
  // Left from topic 0 wraps to 7.
  ({ state } = helpKey(state, -3));
  assert.equal(state.topic, 7);
  assert.equal(state.page, 1);
  ({ state } = helpKey(state, 6));
  assert.equal(state.topic, 0);
  // Page down wraps last -> 1 when multi-page; single-page bodies stay 1.
  const count = state.pageCount;
  assert.ok(count >= 1);
  const down = helpKey(state, 8).state;
  assert.equal(down.page, count > 1 ? 2 : 1);
  const up = helpKey(state, 2).state;
  assert.equal(up.page, count);
  // Explicit topic set resets page even from a later page.
  const later = count > 1 ? { ...state, page: count } : state;
  const reset = helpSetTopic(later, 3);
  assert.equal(reset.page, 1);
  assert.equal(reset.title, getHelpTitle(3));
});

test('cached Help resolves a topic change after the same Render scroll touch', () => {
  const initial = createHelpMenu({ phase: 'nogame', renderCached: true, revision: 7 });
  const keyed = helpKey(initial, -4).state;
  assert.equal(keyed.topic, 1);
  assert.equal(keyed.bodyText, initial.bodyText);
  assert.equal(keyed.pageCount, 2);
  const touched = helpTouch(keyed, 175, 240).state;
  assert.equal(touched.page, 2);
  const rendered = helpRenderCached(touched);
  assert.deepEqual([rendered.topic, rendered.page, rendered.pageCount, rendered.cachedTopic], [1, 1, 3, 1]);
  assert.equal(rendered.bodyText, getHelpBody(1));
  assert.equal(rendered.title, getHelpTitle(1));
  assert.equal(rendered.ownerRevision, 7);
  assert.equal(helpRenderCached(rendered), rendered);
});

test('cached Help keyboard topic change resolves without a pending touch', () => {
  const initial = createHelpMenu({ topic: 0, page: 2, renderCached: true });
  const keyed = helpKey(initial, -3).state;
  assert.deepEqual([keyed.topic, keyed.page, keyed.cachedTopic], [7, 2, 0]);
  const rendered = helpRenderCached(keyed);
  assert.deepEqual([rendered.topic, rendered.page, rendered.cachedTopic], [7, 1, 7]);
  assert.equal(rendered.bodyText, getHelpBody(7));
});

test('cached Help same-Render topic roundtrip preserves page and cached text', () => {
  const initial = createHelpMenu({ topic: 0, page: 2, renderCached: true });
  const right = helpKey(initial, -4).state;
  const left = helpKey(right, -3).state;
  assert.equal(helpRenderCached(left), left);
  assert.deepEqual([left.topic, left.page, left.pageCount], [0, 2, 2]);
  assert.equal(left.bodyText, initial.bodyText);
  assert.equal(left.title, initial.title);
  const legacy = createHelpMenu({ topic: 0, page: 2 });
  assert.equal(helpRenderCached(legacy), legacy);
  assert.equal(helpKey(helpKey(legacy, -4).state, -3).state.page, 1);
});

test('six-line source-span pages from printable spans, reflowed at y0 (no UTF16 slicing)', () => {
  const body = getHelpBody(2); // long inventory body
  const lines = layoutHelpBody(body);
  assert.ok(lines.length > 6);
  const count = helpPageCount(body);
  assert.equal(count, Math.floor((lines.length - 1) / 6) + 1);
  const p0 = helpPageLines(body, 0);
  assert.ok(p0.length <= 6);
  const p1 = helpPageLines(body, 1);
  assert.ok(p1.length >= 1 && p1.length <= 6);
  // Every page reflows at page-local y0 (native draws the raw span afresh).
  assert.equal(p0[0].items[0].y, 0);
  assert.equal(p1[0].items[0].y, 0);
  assert.equal(p0[0].items[0].rawIndex, 0);
  // Pages are disjoint line spans, not re-wrapped fabrications.
  const flat0 = p0.map((l) => l.items.map((it) => it.rawIndex).join(',')).join('|');
  const flat1 = p1.map((l) => l.items.map((it) => it.rawIndex).join(',')).join('|');
  assert.notEqual(flat0, flat1);
  assert.throws(() => helpPageLines(body, count), RangeError);
});

test('printable page boundaries match native spans for all eight topics', () => {
  // Probe-verified canonical first-rawIndex per page (APK printable cuts
  // at width 96); topic5 differs from naive slicing exactly at raw57.
  // Approved ROP1-B327 (S08-01): topic1 page 3 start shifts 107->109 for the two added notebook spaces.
  // Approved ROP1-B348 (S08-R32-01): topic1 page 3 start shifts 109->110 for the three added action spaces.
  // Approved ROP1-B382 (S08-03): topic1 page 2 start shifts 61->64, page 3 start shifts 110->115 for the seven added icon spaces.
  const expected = {
    0: [0, 51], 1: [1, 64, 115], 2: [0, 52, 107, 164], 3: [0, 49, 105, 151],
    4: [0, 58], 5: [0, 57], 6: [0, 43], 7: [0, 54],
  };
  for (let topic = 0; topic < 8; topic++) {
    const body = topic === 5 ? SHIPPED_TOPIC5 : getHelpBody(topic);
    const pages = paginateHelpBody(body, { iconsEnabled: topic === 1, defaultColor: helpDefaultColor(topic) });
    const firsts = pages.map((p) => {
      const first = p.lines[0].items.find((it) => it.kind === 'glyph' || it.kind === 'icon');
      return first.rawIndex;
    });
    assert.deepEqual(firsts, expected[topic], `topic ${topic} page boundaries`);
    for (const page of pages) {
      assert.equal(page.lines[0].items[0].y, 0);
      assert.ok(page.span.byteLength > 0);
    }
  }
  // Topic5 concrete span: page2 starts at raw57 (전 of 전화), CP949 byte64.
  const t5 = paginateHelpBody(SHIPPED_TOPIC5, { iconsEnabled: false, defaultColor: helpDefaultColor(5) });
  assert.equal(t5[1].span.startRaw, 57);
  assert.equal(t5[1].span.startByte, 64);
  assert.equal(SHIPPED_TOPIC5.slice(57, 59), '전화'.slice(0, 2));
});

test('original-byte oracle boundaries hold exactly for all eight topics', () => {
  // Direct transcription of HF_GetByteLenPrintable@0x4732c /
  // HF_GetLineCount@0x47410 over the original APK bank (no candidate or
  // existing-JS-layout involvement, no string mutation, no tolerance).
  // Topics 1, 2, 4 and 7 use the Approved ROP1-B22/B24/B254/B288/B327/B348 corrected bodies,
  // so their byte bounds follow the port text; all other topics stay original.
  // Approved ROP1-B288 (S08-02): topic2 page 4 start shifts 163->164, oracle 268->269/349->350; topic7 oracle 161->162 due to one added space each.
  // Approved ROP1-B327 (S08-01): topic1 oracle 175/239 shift to 177/241 for the two added notebook spaces.
  // Approved ROP1-B348 (S08-R32-01): topic1 oracle 177/241 shift to 178/244 for the three added action spaces, topic7 oracle 92/162 -> 91/163.
  // Approved ROP1-B382 (S08-03): topic1 oracle 178/244 shift to 183/251 for the seven added icon spaces.
  const oracle = {
    0: [0, 90, 130],
    1: [0, 104, 183, 251],
    2: [0, 88, 177, 269, 350],
    3: [0, 83, 180, 258, 339],
    4: [0, 98, 111],
    5: [0, 64, 82],
    6: [0, 67, 156],
    7: [0, 91, 163],
  };
  for (let topic = 0; topic < 8; topic++) {
    const body = topic === 5 ? SHIPPED_TOPIC5 : getHelpBody(topic);
    const pages = paginateHelpBody(body, { iconsEnabled: topic === 1, defaultColor: helpDefaultColor(topic) });
    const bounds = [pages[0].span.startByte, ...pages.map((p) => p.span.startByte + p.span.byteLength)];
    assert.deepEqual(bounds, oracle[topic], `topic ${topic} oracle bytes`);
    // Spans tile the source contiguously: no dropped or double-covered byte.
    for (let p = 1; p < pages.length; p++) {
      assert.equal(pages[p].span.startByte, pages[p - 1].span.startByte + pages[p - 1].span.byteLength);
    }
  }
  // Topic4 page2 keeps the leading wrap space byte98 in metadata while
  // draw still skips it at y0.
  const t4 = paginateHelpBody(getHelpBody(4), { iconsEnabled: false, defaultColor: helpDefaultColor(4) });
  assert.deepEqual([t4[1].span.startByte, t4[1].span.startByte + t4[1].span.byteLength], [98, 111]);
  assert.equal(t4[1].lines[0].items[0].y, 0);
  const first = t4[1].lines[0].items[0];
  assert.ok(first.rawIndex > 0); // the byte98 space itself is not drawn
});

test('ordinary topics parse no icons; ink defaults to RGB75 (topic6 light)', () => {
  // Topic5's www.eamobile/.co.kr/email letters stay glyphs; topic1
  // (image topic) also carries no a..i icon letters in its source, so
  // geometry is exact rather than provisional anywhere.
  for (let topic = 0; topic < 8; topic++) {
    const pages = paginateHelpBody(getHelpBody(topic), { iconsEnabled: topic === 1, defaultColor: helpDefaultColor(topic) });
    const icons = pages.flatMap((p) => p.lines.flatMap((l) => l.items)).filter((it) => it.kind === 'icon');
    assert.equal(icons.length, 0, `topic ${topic} icon items`);
  }
  assert.equal(helpDefaultColor(0), '#4b4b4b');
  assert.equal(helpDefaultColor(6), '#f7f4ce');
  const p0 = helpPageLines(getHelpBody(0), 0, { iconsEnabled: false, defaultColor: helpDefaultColor(0) });
  assert.equal(p0[0].items[0].color, '#4b4b4b');
  const g0 = helpPageLines(getHelpBody(6), 0, { iconsEnabled: false, defaultColor: helpDefaultColor(6) });
  assert.equal(g0[0].items[0].color, '#f7f4ce');
});

test('phase geometry is distinct and exact', () => {
  const ingame = createHelpMenu({ topic: 0, phase: 'ingame', revision: 1 });
  const nogame = createHelpMenu({ topic: 0, phase: 'nogame', revision: 1 });
  const pi = helpPlan(ingame);
  const pn = helpPlan(nogame);
  const bodyI = pi.ops.find((op) => op.op === 'body-lines');
  const bodyN = pn.ops.find((op) => op.op === 'body-lines');
  assert.deepEqual([bodyI.x, bodyI.y, bodyI.width], [70, 144, 96]);
  assert.deepEqual([bodyN.x, bodyN.y, bodyN.width], [72, 178, 96]);
  const titleI = pi.ops.find((op) => op.op === 'text' && op.align === 'center');
  assert.deepEqual([titleI.x, titleI.y], [118, 115]);
  // Topic arrows come from the title bar helper, not invented rects.
  const bar = helpTitleBar(118, 115);
  assert.deepEqual([bar.barX, bar.barY], [82, 132]);
  assert.deepEqual([bar.leftZone.x, bar.leftZone.y], [66, 122]);
  assert.deepEqual([bar.rightZone.x, bar.rightZone.y], [156, 122]);
  const barN = helpTitleBar(120, 149);
  assert.deepEqual([barN.leftZone.x, barN.leftZone.y], [68, 156]);
  // Touch on the left arrow zone moves one topic left with page reset.
  const touched = helpTouch(ingame, 66 + 1, 122 + 1);
  assert.equal(touched.state.topic, 7);
  assert.equal(touched.state.page, 1);
});

test('green product panel only on topic 6; version literal only no-game topic5 last page', () => {
  assert.equal(isHelpGreenTopic(6), true);
  assert.equal(isHelpGreenTopic(5), false);
  const green = helpPlan(createHelpMenu({ topic: 6, phase: 'ingame', revision: 1 }));
  assert.ok(green.ops.some((op) => op.op === 'fill' && op.color.r === 0 && op.color.g === 144));
  const plain = helpPlan(createHelpMenu({ topic: 0, phase: 'ingame', revision: 1 }));
  assert.ok(!plain.ops.some((op) => op.op === 'fill' && op.color.r === 0 && op.color.g === 144));
  const last = createHelpMenu({ topic: 5, phase: 'nogame', revision: 1 });
  const plast = helpPlan({ ...last, page: last.pageCount });
  assert.ok(plast.ops.some((op) => op.op === 'text' && op.text === 'v.1.0.0'));
  const first = helpPlan(last);
  if (last.pageCount > 1) assert.ok(!first.ops.some((op) => op.op === 'text' && op.text === 'v.1.0.0'));
});

test('help close routes: in-game back to QuitMenu, title back to main', () => {
  assert.equal(helpKey(createHelpMenu({ topic: 0, phase: 'ingame', revision: 1 }), -16).effect.reason, 'quit-menu');
  assert.equal(helpKey(createHelpMenu({ topic: 0, phase: 'nogame', revision: 1 }), 5).effect.reason, 'title-main');
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame', revision: 1 }), 200, 380).effect.reason, 'quit-menu');
});

test('drawArrow produces nine inclusive segments per direction (exact endpoints)', () => {
  const left = arrowLines(3, 83, 121);
  assert.equal(left.length, 9);
  assert.deepEqual(left[0], { x1: 83, y1: 121, x2: 83, y2: 121 });
  assert.deepEqual(left[8], { x1: 89, y1: 119, x2: 89, y2: 123 });
  const right = arrowLines(4, 161, 121);
  assert.equal(right.length, 9);
  assert.throws(() => arrowLines(9, 0, 0), RangeError);
});

test('drawScrollBar is one-based with floor step and no remainder stretch', () => {
  const plan = scrollBarPlan(175, 117, 2, 2, 88);
  assert.equal(plan.step, 44);
  assert.deepEqual([plan.track.x, plan.track.y, plan.track.w, plan.track.h], [176, 124, 3, 88]);
  assert.deepEqual([plan.thumb.x, plan.thumb.y], [176, 124 + 44]);
  assert.deepEqual([plan.upArrow.x, plan.upArrow.y], [177, 114]);
  const odd = scrollBarPlan(180, 144, 3, 1, 72);
  assert.equal(odd.step, 24); // floor(72/3), final thumb not stretched
  // Half-hit under Approved ROP1-B136 (S08-01): strict upper bounds give
  // the shared y=213 edge to the lower half.
  assert.equal(scrollBarHit(175, 177, 72, 175, 177 + 36), 'down');
  assert.equal(scrollBarHit(175, 177, 72, 175, 177 + 35), 'up');
  assert.equal(scrollBarHit(175, 177, 72, 100, 100), null);
});

test('help paint draws the body through required pens and never invents links', () => {
  const state = createHelpMenu({ topic: 5, phase: 'ingame', revision: 11 });
  const plan = helpPlan(state);
  assert.ok(!JSON.stringify(plan).includes('tel:'));
  assert.ok(!JSON.stringify(plan).includes('http'));
  const bodyOp = plan.ops.find((op) => op.op === 'body-lines');
  assert.ok(Array.isArray(bodyOp.lines) && bodyOp.lines.length > 0);
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 11), 'painted');
  // The body reaches text pens at the native body origin (not just the heading).
  // Approved ROP1-B241: the corrected game-inquiry body is three lines
  // ('이메일 :', 'nostalgic9ine', '@gmail.com').
  const bodyTexts = adapter.calls.filter((c) => c.pen === 'text' && c.x >= 70 && c.x < 170 && c.y >= 144);
  assert.ok(bodyTexts.length >= 3);
  assert.equal(paintPlan(adapter, plan, 12), 'stale');
});
