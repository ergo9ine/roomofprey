// Pause & In-Game Menu painter fixes: P6-UI-08/18/20/21/22/23.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import {
  mountRoP6OptionScreen,
  ROP6_INGAMEMENU_RAIL_LABELS,
  ROP6_INGAMEMENU_RAIL_STYLE,
  rop6ContrastRatio,
  rop6InGameMenuRailPlan,
} from '../../../src/packs/rop6/ui/menus.js';
import {
  paintRoP6Summary,
  paintRoP6SummaryPlan,
  planRoP6Summary,
  planRoP6SummaryPaint,
  ROP6_SUMMARY_TAB_STYLE,
} from '../../../src/packs/rop6/render/summary-paint.js';
import {
  planRoP6MissionPaint,
  ROP6_MISSION_BOTTOM_RECTS,
} from '../../../src/packs/rop6/render/mission-paint.js';
import {
  paintRoP6CostumePlan,
  planRoP6CostumePaint,
  ROP6_COSTUME_TEXT_AREAS,
  ROP6_COSTUME_TOTAL_RATE_RECT,
} from '../../../src/packs/rop6/render/costume-paint.js';
import {
  planRoP6CollectionList,
  planRoP6CollectionPaint,
  ROP6_COLLECTION_CLAIM_RECT,
  ROP6_COLLECTION_FOOTER_TOP,
  ROP6_COLLECTION_POINTS_X,
  ROP6_COLLECTION_REWARD_GAP,
} from '../../../src/packs/rop6/render/collection-paint.js';
import {
  optionOps,
  ROP6_OPTION_DEBUG_MARKER_COLOR,
  ROP6_OPTION_EXTRA_LABELS,
  ROP6_OPT_FULLVIEW_BLOBS,
} from '../../../src/packs/rop6/render/options-paint.js';
import { createRoP6OptionScreen } from '../../../src/packs/rop6/ui/options.js';
import {
  invenDetail,
  visibleRoP6InvenCells,
} from '../../../src/packs/rop6/ui/inventory-screen.js';
import { planRoP6MainMenu } from '../../../src/packs/rop6/render/main-menu-painter.js';

const TITLE_SIZE = 38; // ROP6_FONT_SLOTS[0]
const BODY_SIZE = 28; // ROP6_FONT_SLOTS[1]

function textBand(op, size) {
  return { top: op.y - (size >> 1), bottom: op.y + (size >> 1) };
}

function overlaps(a, b) {
  return a.top < b.bottom && b.top < a.bottom;
}

function summaryScreen() {
  return {
    tabCount: () => 2,
    tab: () => 0,
    page: () => '1부 01.',
    title: () => 'TITLE',
    quote: () => 'QUOTE',
    body: () => 'BODY',
    filmstrip: () => ({ items: [] }),
    scrollButtons: () => ({ prev: { shown: false, state: 2 }, next: { shown: false, state: 2 } }),
  };
}

function missionScreen(chapter = '1부. 어떤 남자', location = '서울역 광장') {
  return {
    model: {
      empty: false,
      title: '1. 쓸만한 담배 꽁초를 찾아라',
      chapter,
      location,
      shownSubs: 1,
      subs: [{ text: '1. 쓸만한 담배 꽁초를 찾아라', cleared: false, state: 1 }],
      hints: [],
    },
    scroll: { first: 0, last: -1 },
  };
}

function costumeScreen() {
  return {
    mode: 1,
    charIndex: 0,
    roster: [{ idx: 0, name: '홍길동' }],
    infoList: () => ({
      characterName: '홍길동',
      items: [{ unlocked: true, title: '형사', detail: '서울역의 형사' }],
    }),
    listing: (part) => ({
      rows: [
        { art: { set: 9000 + part, cut: 0 }, name: part === 0 ? '기본 모자' : '기본 정장', state: 2 },
        { art: { set: 9010 + part, cut: 0 }, name: '잠금 의상', state: 0 },
      ],
      window: { start: 0, count: 2, stride: 162 },
    }),
  };
}

function artworkCollectionScreen() {
  const mode = {
    idx: 2,
    key: 'artwork',
    catCount: 3,
    subs: [
      { sub: 0, cat: 7, name: '아트웍크', rows: [] },
      { sub: 1, cat: 8, name: 'B.G.M', rows: [] },
      { sub: 2, cat: 9, name: '도전과제', rows: [] },
    ],
    rateText: '아트워크 수집율 0% (0/30)',
    pitch: 150,
    base: { x: 377, y: 86, w: 903, h: 622 },
  };
  const rows = Array.from({ length: 6 }, (_, i) => ({
    id: i,
    pos: i,
    unlocked: false,
    isNew: false,
    name: i === 5 ? '--수집하지 못한 항목--' : `아트워크 ${i + 1}`,
  }));
  return {
    mode: () => mode,
    subtab: () => ({ sub: 0, cat: 7, rows }),
    window: () => ({ first: 0, last: 5, y0: 0, scroll: 0, max: 0, count: 6 }),
    rowRect: (i) => ({ x: 377, y: 86 + i * 150, w: 903, h: 150 }),
    state: { sub: 0, playing: null, markShown: false, artOpen: null },
    model: { totalRateText: '전체 수집율 0% (0/325)', modes: [], newCounts: [] },
  };
}

function trophyCollectionScreen() {
  const mode = {
    idx: 0,
    key: 'trophy',
    catCount: 3,
    subs: [{ sub: 0, cat: 0, name: '도전과제', rows: [] }],
    rateText: '도전과제 수집율 100% (1/1)',
    pitch: 224,
    base: { x: 377, y: 86, w: 903, h: 622 },
  };
  const row = {
    id: 4,
    pos: 0,
    achieved: true,
    unlocked: true,
    isNew: false,
    name: '첫 번째 업적',
    desc: '설명',
    cur: 1,
    next: 1,
    points: 100,
    grade: 1,
    claimable: false,
  };
  return {
    mode: () => mode,
    subtab: () => ({ sub: 0, cat: 0, rows: [row] }),
    window: () => ({ first: 0, last: 0, y0: 0, scroll: 0, max: 0, count: 1 }),
    rowRect: () => ({ x: 377, y: 86, w: 903, h: 224 }),
    state: { sub: 0, playing: null, markShown: false, artOpen: null },
    model: { totalRateText: '전체 수집율 100% (1/1)', modes: [], newCounts: [] },
  };
}

const OPTION_STRINGS = Object.freeze({
  tab: ['게임', '사운드', '네트워크', '계정'],
  gameTitle: ['진동', '게임알림', '화면표시'],
  gameLabels: [['없음', '있음'], ['수신거부', '수신'], ['5:3', '화면맞춤']],
  soundTitle: ['배경음크기', '효과음크기', '음성크기'],
  soundZero: 'OFF',
  accountTitle: ['ID', '메일', '비밀번호', '비밀번호 확인'],
  defaultGame: '기본값',
  defaultSound: '기본값',
  exit: '나가기',
});

test('P6-UI-08: InGameMenu rail + Save/Load labels are >= 4.5:1', () => {
  const plan = rop6InGameMenuRailPlan();
  const labels = plan.ops.filter((o) => o.t === 'text').map((o) => o.str);
  for (const label of ['줄거리', '인물', '수집품', '환경설정', '저장', '로드']) {
    assert.ok(labels.includes(label), `label ${label} present`);
  }
  assert.deepEqual(ROP6_INGAMEMENU_RAIL_LABELS.slice(1), ['줄거리', '인물', '수집품', '환경설정']);
  assert.ok(plan.contrast.rail >= 4.5, `rail ${plan.contrast.rail}`);
  assert.ok(plan.contrast.railActive >= 4.5, `active rail ${plan.contrast.railActive}`);
  assert.ok(plan.contrast.save >= 4.5, `save ${plan.contrast.save}`);
  assert.ok(plan.contrast.load >= 4.5, `load ${plan.contrast.load}`);
  for (const op of plan.ops) {
    const ratio = rop6ContrastRatio(op.color, op.bg);
    assert.ok(ratio >= 4.5, `op ${op.area} contrast ${ratio}`);
  }
  // [P6-UI-08 wave-4b] Text + 44 px pill ride the native BOTTOM caption band
  // (132x128 rail buttons), leaving the upper icon art uncovered while fully
  // masking the baked cyan-glow caption.
  const railOps = plan.ops.filter((o) => /^rail\d+$/.test(o.area));
  assert.equal(railOps.length, 5);
  railOps.forEach((op, i) => {
    const top = 108 + i * 132;
    const bottom = top + 128;
    assert.equal(op.y, bottom - 26, `rail${i} caption y`);
    assert.equal(op.plateY, bottom - 48, `rail${i} pill y`);
    assert.equal(op.plateH, 44, `rail${i} pill h`);
    assert.ok(op.plateY <= op.y && op.y < op.plateY + op.plateH, `rail${i} text inside pill`);
    assert.ok(op.plateY >= top + 76, `rail${i} pill clears the upper icon art`);
    assert.ok(op.plateY + op.plateH <= bottom, `rail${i} pill stays inside the row`);
  });
  const save = plan.ops.find((o) => o.area === 'save');
  const load = plan.ops.find((o) => o.area === 'load');
  assert.deepEqual([save.y, save.plateY, save.plateH], [54 - 16, 54 - 30, 28]);
  assert.deepEqual([load.y, load.plateY, load.plateH], [108 - 16, 108 - 30, 28]);
  assert.notEqual(ROP6_INGAMEMENU_RAIL_STYLE.text, ROP6_INGAMEMENU_RAIL_STYLE.backdrop);
});

test('P6-UI-18: Summary paints tab numeral "1부" with the filmBg sprite backing', () => {
  const plan = planRoP6SummaryPaint(summaryScreen());
  const tabs = plan.ops.filter((o) => o.t === 'tabText');
  assert.deepEqual(tabs.map((o) => [o.str, o.color]), [
    ['1부', ROP6_SUMMARY_TAB_STYLE.active],
    ['2부', ROP6_SUMMARY_TAB_STYLE.inactive],
  ]);
  assert.ok(tabs.every((o) => o.area === 'tab0-numeral' || o.area === 'tab1-numeral'));
  // Device caption panels (1204,179/250,64,35) at slot 1, centred
  // (native summary_default op [59]: Act panel x=1197, centre=1229).
  assert.deepEqual(tabs.map((o) => [o.x, o.y, o.w, o.slot]), [[1229, 196, 64, 1], [1236, 267, 64, 1]]);
  // Form-19 regOrder: backdrop, filmBg, bookmark/top/bottom chrome, cancel last.
  const blobNames = plan.ops.filter((o) => o.t === 'blob').map((o) => o.name);
  assert.deepEqual(blobNames.slice(0, 5), ['backdrop', 'filmBg', 'bookmarkBg', 'topBg', 'bottomBg']);
  assert.equal(blobNames[blobNames.length - 1], 'cancel');
  assert.equal(plan.ops.find((o) => o.name === 'topBg').x, 368);
  assert.equal(plan.ops.find((o) => o.name === 'bottomBg').x, 178);
  // No synthetic backing plate: the filmBg chrome sprite owns the area.
  assert.equal(plan.ops.some((o) => o.t === 'backing'), false);
  assert.ok(plan.ops.some((o) => o.t === 'blob' && o.name === 'filmBg'), 'filmBg sprite op present');
  const calls = [];
  const target = {
    text: (str, x, y) => calls.push(['text', str, x, y]),
    still: () => {},
    blitBlob: (off) => calls.push(['blob', off]),
  };
  const result = paintRoP6SummaryPlan(plan, target, { still: () => ({ w: 1, h: 1 }), blob: () => ({}) });
  assert.equal(result.painted.tabText, 2);
  assert.equal(result.painted.backing, 0);
  assert.ok(calls.some((c) => c[0] === 'text' && c[1] === '1부'));
  const canvasCalls = [];
  const ctx = {
    setFill: () => {},
    fillRect: () => canvasCalls.push(['fill']),
    text: (str) => canvasCalls.push(['text', str]),
    drawImage: () => canvasCalls.push(['image']),
  };
  const canvasPaint = paintRoP6Summary(ctx, planRoP6Summary(summaryScreen()), { get: () => null });
  assert.equal(canvasPaint.tabTexts, 2);
  assert.ok(canvasCalls.some((c) => c[0] === 'text' && c[1] === '1부'));
});

test('P6-UI-20: Mission title/sub rows and the bottom chapter/location bar never overlap', () => {
  const screen = missionScreen();
  const { ops } = planRoP6MissionPaint(screen, { indent: 35 });
  const byArea = new Map(ops.filter((o) => o.t === 'text').map((o) => [o.area, o]));
  const chapter = textBand(byArea.get('chapter'), BODY_SIZE);
  const location = textBand(byArea.get('location'), BODY_SIZE);
  const title = textBand(byArea.get('title'), TITLE_SIZE);
  const sub0 = textBand(byArea.get('sub0'), BODY_SIZE);
  assert.equal(byArea.get('title').y, 52, 'title keeps its native m_pnlMissionTitleArea centre');
  assert.ok(sub0.top > title.bottom, 'title sits above row 1');
  const band = ops.find((o) => o.t === 'blob' && o.name === 'm_sgBottomInfoAreaBG');
  assert.equal(band.y, 707, 'bottom bar uses the anchored runtime rect');
  assert.equal(band.y, ROP6_MISSION_BOTTOM_RECTS.m_sgBottomInfoAreaBG.y);
  assert.equal(byArea.get('chapter').y, 736);
  assert.equal(byArea.get('location').y, 736);
  assert.equal(byArea.get('chapter').color, 0xffa8c2c2, 'chapter uses the bright bottom-strip ink');
  assert.ok(rop6ContrastRatio(byArea.get('chapter').color, 0xff14181e) >= 7, 'chapter reaches >=7:1 on the dark strip');
  // chapter box [169, 633] stays left of the right-aligned location box [636, 1264].
  const chapterX = byArea.get('chapter').x;
  const locationX = byArea.get('location').x - byArea.get('location').w;
  assert.equal(chapterX, 169);
  assert.ok(chapterX + ROP6_MISSION_BOTTOM_RECTS.m_pnlCurrentChapterArea.w <= locationX, 'zero horizontal overlap between chapter & location');
  assert.equal(overlaps(chapter, title), false, 'chapter vs title');
  assert.equal(overlaps(location, title), false, 'location vs title');
  assert.equal(overlaps(chapter, sub0), false, 'chapter vs row 1');
  assert.equal(overlaps(location, sub0), false, 'location vs row 1');
});

test('P6-UI-21: Character paints tabs, name/bio, costume titles and rate', () => {
  const screen = costumeScreen();
  const plan = planRoP6CostumePaint(screen);
  const texts = plan.ops.filter((o) => o.t === 'text');
  const byArea = new Map(texts.map((o) => [o.area, o]));
  assert.equal(byArea.get('infoTab').str, '인물정보');
  assert.equal(byArea.get('costumeTab').str, '복장변경');
  // Device tab-caption panels (491/724,22,180,35) at slot 1, centred
  // (native costume_character_default tab titles ride fontSlot 1).
  assert.deepEqual([byArea.get('infoTab').x, byArea.get('infoTab').y, byArea.get('infoTab').slot], [581, 39, 1]);
  assert.deepEqual([byArea.get('costumeTab').x, byArea.get('costumeTab').y, byArea.get('costumeTab').slot], [814, 39, 1]);
  // Form-20 regOrder chrome anchors: backdrop first, contentBg anchored
  // x=461, bound0 at panel y=82, cancel (x=-4) after the char carousel.
  const blobOps = plan.ops.filter((o) => o.t === 'blob');
  assert.equal(blobOps[0].name, 'backdrop');
  assert.deepEqual([blobOps[0].x, blobOps[0].y], [-2, -2]);
  assert.equal(plan.ops.find((o) => o.name === 'contentBg').x, 461);
  assert.equal(plan.ops.find((o) => o.name === 'bound0').y, 82);
  const cancelIdx = plan.ops.findIndex((o) => o.name === 'cancel');
  const carouselIdx = plan.ops.findIndex((o) => o.name === 'charSlot0');
  assert.ok(cancelIdx > carouselIdx, 'cancel paints after the char carousel (regOrder)');
  assert.equal(plan.ops[cancelIdx].x, -4);
  assert.equal(byArea.get('charName').str, '홍길동');
  assert.equal(byArea.get('charBio').str, '서울역의 형사');
  assert.equal(byArea.get('part0row0-title').str, '기본 모자');
  assert.equal(byArea.get('part1row0-title').str, '기본 정장');
  assert.equal(byArea.get('rate'), undefined, 'no legacy text rate overlay');
  const rateOp = plan.ops.find((o) => o.t === 'imageNumber' && o.area === 'totalRate');
  assert.ok(rateOp, 'totalRate emits as native imageNumber op');
  assert.equal(rateOp.set, 99);
  assert.equal(rateOp.baseImg, 7);
  assert.equal(rateOp.value, '50');
  assert.equal(rateOp.str, '50');
  assert.deepEqual(rateOp.rect, ROP6_COSTUME_TOTAL_RATE_RECT);
  // [P6-UI-21] Name/bio sit in the clean bottom-left slot below the
  // portrait header block (bio above name), never colliding vertically.
  assert.deepEqual(ROP6_COSTUME_TEXT_AREAS.charName, { x: 135, y: 696, w: 322, h: 32 });
  assert.deepEqual(ROP6_COSTUME_TEXT_AREAS.charBio, { x: 135, y: 620, w: 322, h: 68 });
  assert.deepEqual(ROP6_COSTUME_TEXT_AREAS.rate, { x: 209, y: 737, w: 245, h: 32 });
  const nameRect = ROP6_COSTUME_TEXT_AREAS.charName;
  const bioRect = ROP6_COSTUME_TEXT_AREAS.charBio;
  assert.ok(bioRect.y + bioRect.h < nameRect.y, 'bio band ends above the name band');
  assert.ok(nameRect.x + nameRect.w < 464, 'name stays left of the char arrows (ends at x457)');
  assert.ok(nameRect.y + nameRect.h < 737, 'name ends above the rate strip');
  assert.ok(byArea.get('charBio').y < byArea.get('charName').y, 'bio center sits above name center');
  const calls = [];
  const imageNumCalls = [];
  const target = {
    text: (str, x, y, o) => calls.push([str, x, y, o]),
    imageNumber: (op) => imageNumCalls.push(op),
    strip: () => {},
    blitBlob: () => {},
  };
  const result = paintRoP6CostumePlan(plan, target, { blob: () => ({}), strip: () => ({ w: 162, h: 162 }) });
  assert.ok(result.painted.text >= 7);
  assert.equal(result.painted.imageNumber, 1);
  assert.ok(calls.some((c) => c[0] === '홍길동'));
  const rateCall = imageNumCalls.find((o) => o.area === 'totalRate');
  assert.ok(rateCall, 'totalRate executes through target.imageNumber');
  assert.equal(rateCall.set, 99);
  assert.equal(rateCall.baseImg, 7);
  assert.equal(rateCall.value, '50');
});

test('P6-UI-22: Collection tab labels, footer clip, mode tabs and non-duplicated rewards', () => {
  const artScreen = artworkCollectionScreen();
  const artPlan = planRoP6CollectionPaint(artScreen);
  const tabTexts = artPlan.ops.filter((o) => o.t === 'text' && /-label$/.test(o.area)).map((o) => o.str);
  assert.ok(tabTexts.includes('도전과제'));
  assert.ok(tabTexts.includes('B.G.M'));
  assert.ok(tabTexts.includes('아트워크'));
  assert.equal(tabTexts.includes('아트웍크'), false, 'typo repaired');
  // Form-21 regOrder head + container clips: backdrop first, contentsBg
  // clipped to the (377,0,903,707) contents panel; every row clone rides
  // the native row-base clip (377,86,903,621) (collection_main.json).
  const blobOps = artPlan.ops.filter((o) => o.t === 'blob');
  assert.deepEqual([blobOps[0].name, blobOps[0].off, blobOps[0].x, blobOps[0].y], ['backdrop', 164, -2, -2]);
  assert.deepEqual(blobOps[1].clip, { x: 377, y: 0, w: 903, h: 707 });
  const rowBg = blobOps.find((o) => o.name === 'row0Bg');
  assert.deepEqual(rowBg.clip, { x: 377, y: 86, w: 903, h: 621 });
  const cancelOp = artPlan.ops.find((o) => o.name === 'cancel');
  assert.equal(cancelOp.x, -4, 'cancel anchored at the authored -4 (not -3)');
  assert.ok(artPlan.ops.indexOf(cancelOp) > artPlan.ops.findIndex((o) => o.name === 'bottomBg'), 'cancel paints after the bottom band (regOrder)');
  assert.ok(!artPlan.ops.some((o) => String(o.area).startsWith('row5')), 'row 5 clipped entirely');
  for (const op of artPlan.ops) {
    if (!String(op.area).startsWith('row')) continue;
    assert.ok(op.y < ROP6_COLLECTION_FOOTER_TOP, `${op.area} stays above footer (${op.y})`);
  }
  // [P6-UI-22] Four visible left mode tabs: native set-89 blob buttons carry
  // baked labels (artwork active); no spurious text overlays stamped on top.
  const modeTabs = artPlan.ops.filter((o) => /^modeTab\d+-label$/.test(o.area || ''));
  assert.deepEqual(modeTabs, [], 'native mode blobs carry baked labels; no spurious modeTab*-label texts');
  const modeBlobs = artPlan.ops.filter((o) => o.t === 'blob' && /^mode\d+(Act|NoAct)$/.test(o.name));
  assert.deepEqual(modeBlobs.map((o) => o.name), ['mode0NoAct', 'mode1NoAct', 'mode2Act', 'mode3NoAct'], 'artwork mode is active');
  assert.deepEqual(modeBlobs.map((o) => o.off), [5204, 5336, 5516, 5600]);

  const trophyScreen = trophyCollectionScreen();
  const trophyPlan = planRoP6CollectionPaint(trophyScreen);
  const rewarded = trophyPlan.ops.find((o) => o.area === 'row0-reward');
  const points = trophyPlan.ops.find((o) => o.area === 'row0-points');
  assert.equal(rewarded, undefined, 'the native rewordMark already paints 보상; no duplicate text');
  assert.equal(points.t, 'imageNumber');
  assert.equal(points.set, 151);
  assert.equal(points.str, '+100');
  assert.equal(points.align, 0x11);
  assert.ok(trophyPlan.ops.some((o) => o.t === 'blob' && o.name === 'row0RewordMark'));
  const list = planRoP6CollectionList(trophyScreen);
  assert.ok(list.rows.length >= 1);
  assert.ok(list.rows[0].texts.some((t) => t.role === 'reward'), 'list planner stays pure');
  // [wave-4b] `+100` starts a clean gap after the baked `보상` caption
  // (the old value box at ptCell.x+6 collided; the new x adds 12 px).
  const listRow = list.rows[0];
  const rewardText = listRow.texts.find((t) => t.role === 'reward');
  const pointsText = listRow.texts.find((t) => t.role === 'points');
  assert.ok(rewardText && pointsText);
  assert.equal(pointsText.rect.x, 377 + ROP6_COLLECTION_POINTS_X);
  const pointsCenter = pointsText.rect.x + (pointsText.rect.w >> 1);
  const approxPointsLeft = pointsCenter - 35; // +100 at the 28 px slot (~69 px)
  assert.ok(approxPointsLeft - (377 + 771 + 6) >= ROP6_COLLECTION_REWARD_GAP, '보상 / +100 visual gap');
  assert.ok(pointsText.rect.x + pointsText.rect.w <= 1280, '+100 stays on-screen');

  trophyScreen.subtab().rows[0].claimable = true;
  const claimPlan = planRoP6CollectionPaint(trophyScreen);
  const claim = claimPlan.ops.find((o) => o.area === 'row0-claim');
  assert.equal(claim.str, '보상 받기');
  assert.deepEqual([claim.x, claim.y], [
    377 + ROP6_COLLECTION_CLAIM_RECT.x + (ROP6_COLLECTION_CLAIM_RECT.w >> 1),
    86 + ROP6_COLLECTION_CLAIM_RECT.y + (ROP6_COLLECTION_CLAIM_RECT.h >> 1),
  ]);
  assert.equal(claim.t, 'text');
  // [wave-4b] The host slate plate covers the whole baked accept sprite and
  // the label sits dead-centre inside it (no doubled ghost caption).
  assert.deepEqual(claim.boxRect, { x: 1096, y: 179, w: 132, h: 64 });
  assert.equal(claim.boxActive, true);
  assert.ok(rop6ContrastRatio(claim.color, 0xff2c3a4e) >= 4.5, 'claim label legible on the slate plate');
  assert.equal(claimPlan.ops.some((o) => o.area === 'row0-reward'), false);
  assert.ok(claimPlan.ops.some((o) => o.t === 'blob' && o.name === 'row0Accept'));
});

test('P6-UI-23: Option paints Network/Account captions and no in-game debug borders', () => {
  const network = optionOps({
    shot: { tab: 2, mode: 'ingame', createArg: 0 },
    strings: OPTION_STRINGS,
    view: { mode: 'ingame' },
  });
  const networkTexts = network.filter((o) => o.t === 'text').map((o) => o.str);
  assert.ok(networkTexts.includes(ROP6_OPTION_EXTRA_LABELS.networkUid));
  assert.ok(networkTexts.includes(ROP6_OPTION_EXTRA_LABELS.offlineUid));
  const uid = network.find((o) => o.t === 'text' && o.str === ROP6_OPTION_EXTRA_LABELS.networkUid);
  const offline = network.find((o) => o.t === 'text' && o.str === ROP6_OPTION_EXTRA_LABELS.offlineUid);
  // `아이디` lives inside m_pnlUserID_TitleArea (x204..453), left of the black
  // UID well; `오프라인 UID` is centred inside m_pnlUserID_TextArea.
  assert.equal(uid.align, 'left');
  assert.equal(uid.cx, 204 + 8);
  assert.equal(uid.cy, 505 + 22);
  assert.equal(offline.align, 'center');
  assert.equal(offline.cx, 497 + 216);
  assert.equal(offline.cy, 506 + 22);
  assert.ok(offline.cy < 590, 'offline UID never floats below the copy button');

  const account = optionOps({
    shot: { tab: 3, mode: 'ingame', createArg: 0 },
    strings: OPTION_STRINGS,
    view: { mode: 'ingame' },
  });
  const accountTexts = account.filter((o) => o.t === 'text').map((o) => o.str);
  assert.equal(accountTexts.filter((s) => s === ROP6_OPTION_EXTRA_LABELS.accountPlaceholder).length, 4);
  const accountTitles = account.filter((o) => o.t === 'text' && o.str !== ROP6_OPTION_EXTRA_LABELS.accountPlaceholder && o.cx === 190 + 301);
  assert.equal(accountTitles.length, 4);
  for (const [i, op] of accountTitles.entries()) {
    assert.equal(op.align, 'right', `account title ${i} matches native OnDraw_AccountOption_Title right alignment`);
    assert.equal(op.cx, 190 + 301, `account title ${i} anchors at right edge of m_pnlTitleArea_*`);
  }
  const placeholders = account.filter((o) => o.t === 'text' && o.str === ROP6_OPTION_EXTRA_LABELS.accountPlaceholder);
  assert.ok(placeholders.every((o) => o.cx === 519 && o.align === 'left'), 'values sit cleanly in each field box');
  const markers = account.filter((o) => o.t === 'marker');
  assert.equal(markers.length, 0, 'In-Game Option emits no debug cell borders');
  const standalone = optionOps({
    shot: { tab: 3, mode: 'standalone', createArg: 0 },
    strings: OPTION_STRINGS,
    view: { mode: 'standalone' },
  });
  const standaloneMarkers = standalone.filter((o) => o.t === 'marker');
  assert.ok(standaloneMarkers.length > 0, 'standalone keeps diagnostic markers');
  assert.ok(standaloneMarkers.some((o) => o.color === 0xff818fa1));
  assert.ok(standaloneMarkers.every((o) => o.color !== ROP6_OPTION_DEBUG_MARKER_COLOR));
  const debugInGame = optionOps({
    shot: { tab: 3, mode: 'ingame', createArg: 0 },
    strings: OPTION_STRINGS,
    view: { mode: 'ingame', debugMarkers: true },
  });
  const debugMarkers = debugInGame.filter((o) => o.t === 'marker');
  assert.ok(debugMarkers.length > 0);
  for (const marker of debugMarkers) {
    assert.equal(marker.color, ROP6_OPTION_DEBUG_MARKER_COLOR);
    assert.ok(rop6ContrastRatio(marker.color, 0xff14181e) < 2, 'debug marker is not stark');
  }
});

test('W6C1: fresh empty Form 14 hides the detail header (SetState(2) got gate)', () => {
  const emptyRow = { item: -1, name: '', desc: '' };
  const empty = {
    type: 1, selected: -1, passCount: 0, passNames: [null, null],
    slots: Array(9).fill(-1), rows: Array.from({ length: 9 }, () => ({ ...emptyRow })),
    sel: { a47a: -1, a478: -1, a47d: -1, a481: -1 },
  };
  const vis = visibleRoP6InvenCells(empty);
  assert.ok(vis.includes('_sgInvenBack'), 'back skin paints');
  assert.ok(vis.includes('_sgGoGame'), 'GoGame (USE) paints on the empty show');
  for (const name of ['_sgOption', '_pnlTOption', '_sgTextBack0', '_sgTextBack1', '_pnlText0', '_pnlText1', '_pnlItemUseTxt']) {
    assert.equal(vis.includes(name), false, `${name} hidden while got == 0`);
  }
  assert.equal(invenDetail(empty).text, '', 'no detail text op on the empty bag');
  const filled = {
    ...empty,
    slots: [12, ...Array(8).fill(-1)],
    rows: empty.rows.map((r, i) => (i === 0 ? { ...r, item: 12, name: 'n', desc: 'd' } : r)),
  };
  const filledVis = visibleRoP6InvenCells(filled);
  for (const name of ['_sgOption', '_sgTextBack0', '_pnlItemUseTxt']) {
    assert.ok(filledVis.includes(name), `${name} shows once got > 0`);
  }
});

test('W6C1: OptionMenu List2 hides game row 2 when the server flag is off', () => {
  const option9 = [1, 1, 0, 1, 50, 60, 100, 0, 0];
  const off = createRoP6OptionScreen({
    mode: 'standalone', option9, strings: OPTION_STRINGS, loggedIn: false,
  });
  assert.equal(off.snapshot().fullviewAllowed, false, 'offline session defaults the __Appear gate off');
  const offOps = optionOps({ shot: off.snapshot(), strings: OPTION_STRINGS, view: { mode: 'standalone' } });
  const offTexts = offOps.filter((o) => o.t === 'text').map((o) => o.str);
  assert.equal(offTexts.includes(OPTION_STRINGS.gameTitle[2]), false, 'row-2 title hidden');
  assert.equal(offTexts.includes(OPTION_STRINGS.gameLabels[2][1]), false, 'row-2 centre hidden');
  assert.ok(offTexts.includes(OPTION_STRINGS.gameTitle[0]), 'row 0 still paints');
  assert.equal(offOps.some((o) => o.t === 'sprite' && ROP6_OPT_FULLVIEW_BLOBS.has(o.blob)), false, 'row-2 art hidden');
  assert.equal(off.visible().some((v) => v.kind === 'row' && v.row === 2), false, 'row-2 touches hidden');

  const explicit = createRoP6OptionScreen({
    mode: 'standalone', option9, strings: OPTION_STRINGS, fullviewAllowed: true,
  });
  assert.equal(explicit.snapshot().fullviewAllowed, true, 'explicit flag beats the logged-in default');
  const onOps = optionOps({ shot: explicit.snapshot(), strings: OPTION_STRINGS, view: { mode: 'standalone' } });
  assert.ok(onOps.some((o) => o.t === 'text' && o.str === OPTION_STRINGS.gameTitle[2]), 'row 2 paints when allowed');
  const viewOff = optionOps({
    shot: explicit.snapshot(), strings: OPTION_STRINGS,
    view: { mode: 'standalone', serverFullview: false },
  });
  assert.equal(
    viewOff.some((o) => o.t === 'text' && o.str === OPTION_STRINGS.gameTitle[2]), false,
    'view override hides row 2 too',
  );

  // Live browser play: netLogin arms [ServerData+0x2e5] (screenRate=1)
  // while the account session stays logged out — the mount must keep
  // game row 2 (화면표시) visible and tappable off serverFullview alone.
  const assets6 = path.join(fileURLToPath(new URL('../../../', import.meta.url)), 'public', 'assets6');
  const tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(assets6, 'blobs', 'xlsx.png', 'container.bin'))));
  const formBytes = new Uint8Array(fs.readFileSync(path.join(assets6, 'blobs', 'gameui.png', '1_21.bin')));
  const form22 = parseRoP6Form(formBytes, { formIndex: 21 });
  const live = mountRoP6OptionScreen(form22, {
    tables, option9, mode: 'standalone', loggedIn: false, serverFullview: true,
  });
  assert.equal(live.screen.snapshot().fullviewAllowed, true, 'serverFullview beats loggedIn:false at the mount');
  const row2 = live.screen.visible().find((v) => v.kind === 'row' && v.row === 2 && v.dir === 'R');
  assert.ok(row2, 'game row 2 touches stay visible when serverFullview is on');
  const intents = live.screen.tap(row2.rect.x + (row2.rect.w >> 1), row2.rect.y + (row2.rect.h >> 1));
  assert.ok(intents.some((i) => i.type === 'option-row' && i.tab === 'game' && i.row === 2), 'game row 2 stays tappable');
});

test('W6C1: Form 25 rate outline is the channel-swapped SetNOLFontColor word', () => {
  const hub = {
    refusal: null,
    artSets: () => ({ bg: 247, contSpr: -1, epi: 0 }),
    visible: [],
    flags: { hasSave: false },
    byName: new Map(),
    anchoredByName: null,
    rateText: () => '0%',
    continueText: () => '',
  };
  const plan = planRoP6MainMenu(hub, {});
  const rate = plan.texts.find((t) => t.role === 'rate');
  assert.ok(rate, 'rate text planned');
  assert.equal(rate.shadow, 0xff828080, 'swap(0xff808082) outline, not the raw word');
  assert.equal(rate.color, 0xffffffff);
  assert.equal(rate.slot, 1, 'SetCurFont(1) slot');
});
