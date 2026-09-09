/** Pack-2 collection hub + EndMenu PAINT proof (no browser, no images).
 *
 *  Paints the pinned plans against the pinned words through
 *  `paintRoP2CollectionPlan` on a stub canvas context (records fills, draws
 *  nothing to screen): the hub at S=0 must put three rows at 236/261/286
 *  with selected #4c4c4c / unselected #ffffff; the EndMenu with N open
 *  endings must paint N child-3 icons out of 30 cells; a blank canvas must
 *  score 0 (so the proof is not a round-trip against itself — every value
 *  is checked against the native word, not against the plan builder).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  describeRoP2CollectionDraw,
  paintRoP2CollectionPlan,
} from '../src/render/rop2/collection.js';

function stubCtx() {
  return {
    globalAlpha: 1, fillStyle: '#000000', fills: [], texts: [],
    save() {}, restore() {}, beginPath() {}, rect() {}, fill() {},
    fillRect(x, y, w, h) { this.fills.push({ x, y, w, h, style: this.fillStyle }); },
    fillText(text, x, y) { this.texts.push({ text: String(text), x, y, style: this.fillStyle }); },
  };
}

test('paint: hub S=0 puts three rows at 236/261/286 in the pinned colours', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'main', heading: 'H', rows: ['r0', 'r1', 'r2'], sel: 1, percent: 12, popup: '',
  });
  const ctx = stubCtx();
  const audit = paintRoP2CollectionPlan(ctx, plan);
  assert.ok(audit.score > 0, 'non-blank paint scores above 0');
  const rects = audit.rects.filter((r) => !r.frame && !r.popup);
  assert.deepEqual(rects.map((r) => r.y), [236, 261, 286], 'rows at 236/261/286 (@0x74610 y0, @0x746d0 step 25)');
  assert.deepEqual(rects.map((r) => r.w), [132, 144, 132], 'sel w 144 / unsel 132 (@0x7464c/@0x74648)');
  const rowTexts = audit.texts.filter((t) => t.kind === 'text' && ['r0', 'r1', 'r2'].includes(t.text));
  assert.deepEqual(rowTexts.map((t) => t.y), [239, 264, 289], 'labels at y+3 (@0x746b0)');
  const styles = Object.fromEntries(rowTexts.map((t) => [t.text, ctx.texts.find((c) => c.text === t.text)?.style]));
  assert.equal(styles.r1, '#ffffff', 'selected row white (@0x74644)');
  assert.equal(styles.r0, '#4c4c4c', 'unselected row grey (@0x7490c)');
  assert.equal(styles.r2, '#4c4c4c', 'unselected row grey (@0x7490c)');
  const head = audit.texts.find((t) => t.text === 'H 12%');
  assert.equal(head.y, 142, 'percent header "%s %d%s" at y142 (@0x74598)');
  assert.ok(audit.rects.some((r) => r.frame && r.x === 38 && r.y === 137 && r.w === 164 && r.h === 20),
    'header frame (38,137,164,20)');
  assert.ok(audit.rects.some((r) => r.popup && r.y === 171 && r.h === 53), 'popup band (0,171,240,53)');
});

test('paint: EndMenu with N open endings paints N acquired icons + (30-N) dots of 30 cells', () => {
  const N = 7;
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, open: i < N }));
  const plan = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 0 });
  const ctx = stubCtx();
  const audit = paintRoP2CollectionPlan(ctx, plan);
  assert.equal(audit.cells.length, 30, '30 cells painted, never 32 (setMenu(4,8,30) @0x734d4)');
  // r0=3/0 is drawIcon's SWITCH VALUE (re-decoded): open → CMENU 15, locked → GMEM dot.
  assert.equal(audit.cells.filter((c) => c.child === 15).length, N, `N=${N} open → N acquired icons (getSwitchEnd @0x40208)`);
  assert.equal(audit.cells.filter((c) => c.child === 0).length, 30 - N, 'locked → GMEM dot (@0x59bd4)');
  assert.ok(audit.score > 0, 'non-blank paint scores above 0');
});

test('paint: a blank canvas scores 0', () => {
  const ctx = stubCtx();
  const audit = paintRoP2CollectionPlan(ctx, {
    kind: 'rop2-collection', view: 'blank',
    draws: [{ kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' }],
  });
  assert.equal(audit.score, 0, 'clear-only canvas scores 0 — the rows/icons above are what score');
});

test('S12-03: Locked keyword description line at y225 (KeywordDscMenu_drawText @0x59618, 0x596c0 CY+25=225)', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'keyword',
    detail: { title: 'kw-title', sw: 0 },
    page: 0,
    pages: 1,
    lockedLabel: '미입수 키워드',
  });
  const textOp = plan.draws.find((d) => d.kind === 'text' && d.text === '미입수 키워드');
  assert.ok(textOp, 'locked label text draw exists');
  assert.equal(textOp.x, 120);
  assert.equal(textOp.y, 225, 'KeywordDscMenu_drawText 0x596c0 CY+25=225');
});

test('S12-04: Ending list outlines use grey #959595 instead of white (EndMenu_drawBg @0x738d8 literal 0x73940=0x959595)', () => {
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, open: false, subject: `outline${i}` }));
  const plan = describeRoP2CollectionDraw({
    view: 'endmenu',
    heading: '엔딩 0/30',
    cells,
    sel: 0,
  });
  const subjectOp = plan.draws.find((d) => d.kind === 'text' && d.text === 'outline0');
  assert.ok(subjectOp, 'outline text op exists');
  assert.equal(subjectOp.y, 355);
  assert.equal(subjectOp.color, '#959595', 'EndMenu_drawBg @0x738d8 literal 0x73940=0x959595');
});

test('S12-07: Character collection header frame y is 126 (CharMenu_Render @0x2fdac CY-74=126)', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'char',
    heading: '캐릭터',
    cells: [],
    sel: 0,
    openTotal: 0,
  });
  const frameOp = plan.draws.find((d) => d.kind === 'frame');
  assert.ok(frameOp, 'frame op exists');
  assert.equal(frameOp.y, 126, 'CharMenu_Render @0x2fdac CY-74=126');
  assert.equal(frameOp.x, 38);
  assert.equal(frameOp.w, 164);
  assert.equal(frameOp.h, 20);
});

test('S12-09: Unlocked ending description omits outline (EndDscMenu_drawText @0x73254 draws title and body only)', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'end',
    detail: { title: 'ending-01', subject: 'outline-text', body: 'ending description text', sw: 1 },
    page: 0,
    pages: 1,
  });
  const subjectOp = plan.draws.find((d) => d.kind === 'text' && d.text === 'outline-text');
  assert.equal(subjectOp, undefined, 'EndDscMenu_drawText @0x73254 has no subject draw');
});

test('S12-14: Collection reward popup colours, arrow, and saving baseline (Collection_Render @0x747c4/0x7483c/0x748c4)', () => {
  // 1. Reward popup at tick 0 (frame % 10 <= 4): gold name and blinking arrows at (191, 186) and (187, 186)
  const rewardPlan = describeRoP2CollectionDraw({
    view: 'main',
    heading: '도감',
    rows: ['엔딩', '캐릭터', '키워드'],
    sel: 0,
    percent: 100,
    popup: 'm1;m2',
    popupState: 1,
    reward: { iconIdx: 132, name: '엔딩의 열쇠', line: '아이템 입수' },
    tick: 0,
  });
  const nameOp = rewardPlan.draws.find((d) => d.kind === 'text' && d.text === '엔딩의 열쇠');
  assert.ok(nameOp, 'reward name op exists');
  assert.equal(nameOp.color, '#e8ad4a', 'reward name is gold 0xe8ad4a @0x747c4');

  const arrows0 = rewardPlan.draws.filter((d) => d.kind === 'reward-arrow');
  assert.equal(arrows0.length, 2, 'two arrow parts at frame 0 (frame%10 <= 4)');
  assert.equal(arrows0[0].child, 14);
  assert.equal(arrows0[0].x, 191);
  assert.equal(arrows0[0].y, 186);
  assert.equal(arrows0[1].child, 13);
  assert.equal(arrows0[1].x, 187);
  assert.equal(arrows0[1].y, 186);

  // 2. Reward popup at tick 5 (frame % 10 > 4): arrow does not draw
  const rewardPlan5 = describeRoP2CollectionDraw({
    view: 'main',
    heading: '도감',
    rows: ['엔딩', '캐릭터', '키워드'],
    sel: 0,
    percent: 100,
    popup: 'm1;m2',
    popupState: 1,
    reward: { iconIdx: 132, name: '엔딩의 열쇠', line: '아이템 입수' },
    tick: 5,
  });
  const arrows5 = rewardPlan5.draws.filter((d) => d.kind === 'reward-arrow');
  assert.equal(arrows5.length, 0, 'arrow hidden at frame 5 (frame%10 > 4)');

  // 3. Saving text popup (state 4/5): baseline y192 (177 + 20 - (HEIGHT_HAN >> 1) = 192)
  const textPlan = describeRoP2CollectionDraw({
    view: 'main',
    heading: '도감',
    rows: ['엔딩', '캐릭터', '키워드'],
    sel: 0,
    percent: 100,
    popupState: 4,
    popupText: '저장중',
  });
  const saveTextOp = textPlan.draws.find((d) => d.kind === 'text' && d.text === '저장중');
  assert.ok(saveTextOp, 'save text op exists');
  assert.equal(saveTextOp.y, 192, 'saving text y192 @0x748c4-0x748e4');
});

test('S12-V04: Main guidance rows step by 16px and description layout uses 16px line pitch (Collection_Render @0x745e4, HF_DrawItemTextAnchorH2 @0x544b8)', () => {
  // Main collection guidance lines step by 16 (y184 and y200)
  const mainPlan = describeRoP2CollectionDraw({
    view: 'main',
    heading: '도감',
    rows: ['엔딩', '캐릭터', '키워드'],
    sel: 0,
    percent: 0,
    popup: '첫번째 줄;두번째 줄',
  });
  const guidanceTexts = mainPlan.draws.filter((d) => d.kind === 'text' && (d.text === '첫번째 줄' || d.text === '두번째 줄'));
  assert.equal(guidanceTexts.length, 2);
  assert.equal(guidanceTexts[0].y, 184, 'guidance line 1 starts at y184');
  assert.equal(guidanceTexts[1].y, 200, 'guidance line 2 starts at y200 (184 + 16 @0x62ebc)');

  // Collection description layout uses 16px line pitch
  const ctx = stubCtx();
  const descPlan = {
    view: 'endmenu',
    draws: [{ kind: 'desc', x: 26, y: 225, width: 188, maxLines: 6, text: '줄1;줄2;줄3', color: '#ffffff' }],
  };
  paintRoP2CollectionPlan(ctx, descPlan);
  assert.deepEqual(ctx.texts.map((t) => t.y), [225, 241, 257], 'desc lines advance by 16px (225, 241, 257 @0x54628)');
});

test('S12-V05: Numbered titles measure prefix and subject separately with native initial 1 (KeywordMenu_drawTitle @0x594e8, HF_GetWidth2 @0x523cc)', () => {
  const ctx = stubCtx();
  const mockFont = {
    font: {},
    layout: (text) => ({ pages: [{ lines: [{ items: [{ char: text, drawX: 0 }], lineIndex: 0 }] }] }),
    drawPage: (c, font, page, x, y) => { c.fillText(page.lines[0].items[0].char, x, y); return 1; },
  };
  const assets = {
    font: mockFont,
  };
  // 1. Numbered title: prefix '01.' and subject 'PDA'
  const numPlan = {
    view: 'keyword',
    draws: [{ kind: 'num-title', number: 0, text: 'PDA', cx: 120, y: 191, color: '#ffffff' }],
  };
  paintRoP2CollectionPlan(ctx, numPlan, assets);
  // '01.' has w1=19, 'PDA' has w2=19, x0 = 120 - ((19+19)>>1) = 101
  const prefix = ctx.texts.find((t) => t.text === '01.');
  const subject = ctx.texts.find((t) => t.text === 'PDA');
  assert.ok(prefix, 'prefix 01. drawn');
  assert.ok(subject, 'subject PDA drawn');
  assert.equal(prefix.x, 101, 'prefix starts at x101 (KeywordMenu_drawTitle @0x59590)');
  assert.equal(subject.x, 120, 'subject starts at x120 (KeywordMenu_drawTitle @0x59594/0x595bc)');

  // 2. Centered label with odd advance (e.g. Korean character '가', advance 11)
  const ctx2 = stubCtx();
  const labelPlan = {
    view: 'main',
    draws: [{ kind: 'text', text: '가', x: 120, y: 142, color: '#ffffff', mode: 'center' }],
  };
  paintRoP2CollectionPlan(ctx2, labelPlan, assets);
  const label = ctx2.texts.find((t) => t.text === '가');
  assert.ok(label);
  // rop2HfGetWidth('가') = 1 + 11 = 12; 120 - (12 >> 1) = 114
  assert.equal(label.x, 114, 'centered odd-advance text uses 120 - (rop2HfGetWidth >> 1) = 114 (HF_DrawTextAnchorH @0x55f84)');
});

test('S07-38: Multiline ending text outlines center each line individually (HF_DrawItemTextAnchorH2 @0x544b8 / ItemData_DrawTextAnchor @0x56858)', () => {
  const lineCalls = [];
  const assets = {
    font: {
      font: {},
      layout: (str) => {
        const lines = str.split(';').map((s, idx) => ({
          lineIndex: idx,
          items: Array.from(s).map((ch, ci) => ({ char: ch, drawX: ci * 10 })),
        }));
        return { pages: [{ lines }] };
      },
      drawPage: (c, font, page, x, y) => {
        const text = page.lines[0].items.map((it) => it.char).join('');
        lineCalls.push({ text, x, y });
        return 1;
      },
    },
  };
  const ctx = stubCtx();
  const outlinePlan = {
    view: 'endmenu',
    draws: [{ kind: 'text', text: '[류태현 루트];앞선 행동이 부른 비극', x: 120, y: 355, color: '#959595', mode: 'center', anchor: 1 }],
  };
  paintRoP2CollectionPlan(ctx, outlinePlan, assets);
  assert.equal(lineCalls.length, 2, 'two lines drawn');
  assert.equal(lineCalls[0].text, '[류태현 루트]');
  assert.equal(lineCalls[1].text, '앞선 행동이 부른 비극');
  // First line: width 74 -> x = 120 - (74 >> 1) = 83, y = 355
  assert.equal(lineCalls[0].x, 83);
  assert.equal(lineCalls[0].y, 355);
  // Second line: width 118 -> x = 120 - (118 >> 1) = 61, y = 355 + 16 = 371
  assert.equal(lineCalls[1].x, 61);
  assert.equal(lineCalls[1].y, 371);
});







