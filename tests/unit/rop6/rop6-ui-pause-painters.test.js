// Pause & In-Game Menu painter fixes: P6-UI-08/18/20/21/22/23.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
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
  ROP6_SUMMARY_BACKING,
  ROP6_SUMMARY_TAB_STYLE,
} from '../../../src/packs/rop6/render/summary-paint.js';
import {
  planRoP6MissionPaint,
  ROP6_MISSION_BOTTOM_RECTS,
} from '../../../src/packs/rop6/render/mission-paint.js';
import {
  paintRoP6CostumePlan,
  planRoP6CostumePaint,
  ROP6_COSTUME_RATE_LABEL,
  ROP6_COSTUME_TEXT_AREAS,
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
} from '../../../src/packs/rop6/render/options-paint.js';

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

test('P6-UI-18: Summary paints tab numeral "1" and an opaque film backing', () => {
  const plan = planRoP6SummaryPaint(summaryScreen());
  const tabs = plan.ops.filter((o) => o.t === 'tabText');
  assert.deepEqual(tabs.map((o) => [o.str, o.color]), [
    ['1', ROP6_SUMMARY_TAB_STYLE.active],
    ['2', ROP6_SUMMARY_TAB_STYLE.inactive],
  ]);
  assert.ok(tabs.every((o) => o.area === 'tab0-numeral' || o.area === 'tab1-numeral'));
  const backing = plan.ops.find((o) => o.t === 'backing');
  assert.ok(backing, 'backing op present');
  assert.deepEqual([backing.x, backing.y, backing.w, backing.h], [
    ROP6_SUMMARY_BACKING.x, ROP6_SUMMARY_BACKING.y, ROP6_SUMMARY_BACKING.w, ROP6_SUMMARY_BACKING.h,
  ]);
  assert.equal(backing.color, ROP6_SUMMARY_BACKING.color);
  // The backing is dark/opaque, not a translucent wash.
  assert.ok(((backing.color >>> 24) & 0xff) === 0xff);
  const calls = [];
  const target = {
    text: (str, x, y) => calls.push(['text', str, x, y]),
    still: () => {},
    blitBlob: (off) => calls.push(['blob', off]),
  };
  const result = paintRoP6SummaryPlan(plan, target, { still: () => ({ w: 1, h: 1 }), blob: () => ({}) });
  assert.equal(result.painted.tabText, 2);
  assert.equal(result.painted.backing, 1);
  assert.ok(calls.some((c) => c[0] === 'text' && c[1] === '1'));
  const canvasCalls = [];
  const ctx = {
    setFill: () => {},
    fillRect: () => canvasCalls.push(['fill']),
    text: (str) => canvasCalls.push(['text', str]),
    drawImage: () => canvasCalls.push(['image']),
  };
  const canvasPaint = paintRoP6Summary(ctx, planRoP6Summary(summaryScreen()), { get: () => null });
  assert.equal(canvasPaint.tabTexts, 2);
  assert.ok(canvasCalls.some((c) => c[0] === 'text' && c[1] === '1'));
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
  assert.equal(byArea.get('infoTab').str, '캐릭터 정보');
  assert.equal(byArea.get('costumeTab').str, '코스튬');
  assert.equal(byArea.get('charName').str, '홍길동');
  assert.equal(byArea.get('charBio').str, '서울역의 형사');
  assert.equal(byArea.get('part0row0-title').str, '기본 모자');
  assert.equal(byArea.get('part1row0-title').str, '기본 정장');
  assert.equal(byArea.get('rate').str, `${ROP6_COSTUME_RATE_LABEL} 50%`);
  assert.equal((byArea.get('rate').str.match(/%/gu) || []).length, 1, 'exactly one trailing percent');
  assert.equal(byArea.get('rate').area, 'rate');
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
  const target = {
    text: (str, x, y, o) => calls.push([str, x, y, o]),
    strip: () => {},
    blitBlob: () => {},
  };
  const result = paintRoP6CostumePlan(plan, target, { blob: () => ({}), strip: () => ({ w: 162, h: 162 }) });
  assert.ok(result.painted.text >= 7);
  assert.ok(calls.some((c) => c[0] === '홍길동'));
  assert.ok(calls.some((c) => c[0] === `${ROP6_COSTUME_RATE_LABEL} 50%`));
  // [wave-4b] `area` must survive the executor: index.js paints the opaque
  // rate plate only when `oo.area === 'rate'`.
  const rateCall = calls.find((c) => c[0] === `${ROP6_COSTUME_RATE_LABEL} 50%`);
  assert.equal(rateCall[3].area, 'rate');
  assert.equal(rateCall[3].slot, 1);
});

test('P6-UI-22: Collection tab labels, footer clip, mode tabs and non-duplicated rewards', () => {
  const artScreen = artworkCollectionScreen();
  const artPlan = planRoP6CollectionPaint(artScreen);
  const tabTexts = artPlan.ops.filter((o) => o.t === 'text' && /-label$/.test(o.area)).map((o) => o.str);
  assert.ok(tabTexts.includes('도전과제'));
  assert.ok(tabTexts.includes('B.G.M'));
  assert.ok(tabTexts.includes('아트워크'));
  assert.equal(tabTexts.includes('아트웍크'), false, 'typo repaired');
  assert.ok(!artPlan.ops.some((o) => String(o.area).startsWith('row5')), 'row 5 clipped entirely');
  for (const op of artPlan.ops) {
    if (!String(op.area).startsWith('row')) continue;
    assert.ok(op.y < ROP6_COLLECTION_FOOTER_TOP, `${op.area} stays above footer (${op.y})`);
  }
  // [P6-UI-22] Four visible left mode tabs: native blob buttons first
  // (artwork active), then clean labels — no opaque card stamped over art.
  const modeTabs = artPlan.ops.filter((o) => /^modeTab\d+-label$/.test(o.area));
  assert.deepEqual(modeTabs.map((o) => o.str), ['도전과제', '엔딩', '아트워크', 'B.G.M']);
  const modeBlobs = artPlan.ops.filter((o) => o.t === 'blob' && /^mode\d+(Act|NoAct)$/.test(o.name));
  assert.deepEqual(modeBlobs.map((o) => o.name), ['mode0NoAct', 'mode1NoAct', 'mode2Act', 'mode3NoAct'], 'artwork mode is active');
  assert.deepEqual(modeBlobs.map((o) => o.off), [5204, 5336, 5516, 5600]);
  assert.deepEqual(modeTabs.map((o) => o.boxRect), [undefined, undefined, undefined, undefined], 'no opaque dark-slate cards over native art');
  assert.ok(modeTabs.every((o) => o.t === 'text' && o.fallbackBox === true && o.boxRect === undefined));
  assert.deepEqual([modeTabs[0].x, modeTabs[0].y], [158 + 74, 78 + 52]);

  const trophyScreen = trophyCollectionScreen();
  const trophyPlan = planRoP6CollectionPaint(trophyScreen);
  const rewarded = trophyPlan.ops.find((o) => o.area === 'row0-reward');
  const points = trophyPlan.ops.find((o) => o.area === 'row0-points');
  assert.equal(rewarded, undefined, 'the native rewordMark already paints 보상; no duplicate text');
  assert.equal(points.str, '+100');
  assert.equal(points.align, 'center');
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
