// P5 UI structural regressions: Collection, Options, form-59 modals, RouteMap
// collisions/scrolling, Escape routing, pointer press state, Extra hydration,
// StoryBut type-9 text, and offline SystemMenu/RouteMap notices.
import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRoP5EscapeKey } from '../../../src/packs/rop5/host/input-bridge.js';
import { paintRoP5TitleRouterStack, routeRoP5TitlePointer } from '../../../src/packs/rop5/host/title-router.js';
import {
  ROP5_COLLECTION_CATEGORY,
  ROP5_COLLECTION_COUNTS,
  ROP5_FORM_COMMON_INFO,
  ROP5_OPTION_TABS,
  ROP5_STORY_CONFIRM_TEXT_ROW,
  ROP5_EXTRA_CATEGORY,
  ROP5_EXTRA_FIRST_PAGE_FORM,
  ROP5_EXTRA_HUB_FORM,
  buildRoP5CollectionState,
  buildRoP5ExtraState,
  createOptionState,
  createRoP5CollectionView,
  createRoP5ConfirmView,
  createRoP5ExtraView,
  optionPress,
  optionRowLabel,
  roP5CollectionViewRows,
  roP5ConfirmRows,
  rop5CollectionCategoryLabel,
  rop5ExtraActivate,
  rop5ExtraRows,
  rop5ModalButtonLayout,
  rop5RouteLayout,
  rop5RouteScrollMetrics,
  rop5RouteScrollRow,
  routeNodeRows,
  ROUTE_WIRING,
  OPTION_WIRING,
  GAMEMENU_WIRING,
  SYSTEMMENU_WIRING,
  POPUP_WIRING,
  ROP5_EXTRA_CLOSE_TICKS,
} from '../../../src/packs/rop5/ui/screens.js';
import {
  createRoP5FormRouter,
  ROP5_COLLECTION_TAB_CLOSE_TICKS,
  ROP5_GAMEMENU_CLOSE_TICKS,
} from '../../../src/packs/rop5/ui/router.js';

/* ------------------------------ fixtures ------------------------------ */

function makeTables({ extra = true } = {}) {
  const strings = [];
  const offsets = new Map();
  let pos = 0;
  const intern = (s) => {
    if (offsets.has(s)) return offsets.get(s);
    const off = pos;
    offsets.set(s, off);
    strings.push(s);
    pos += Buffer.byteLength(s) + 1;
    return off;
  };
  const sheet = (count, stride, fill) => {
    const rows = new Uint8Array(count * stride);
    const dv = new DataView(rows.buffer);
    fill(dv, intern);
    return { count, stride, rows };
  };
  const tables = { pool: null, sheets: {} };
  tables.sheets.SET_06 = sheet(6, 0x34, (dv, put) => {
    for (let r = 0; r < 6; r += 1) {
      dv.setUint32(r * 0x34 + 0, put(`Name${r}`), true);
      dv.setUint32(r * 0x34 + 4, put(`이름${r}`), true);
      dv.setUint32(r * 0x34 + 8, put('남'), true);
      dv.setUint32(r * 0x34 + 12, put('1월 1일'), true);
      dv.setUint32(r * 0x34 + 16, put('A'), true);
      dv.setUint32(r * 0x34 + 20, put(`직업${r}`), true);
      dv.setUint16(r * 0x34 + 0x22, 33, true);
    }
  });
  tables.sheets.SET_16 = sheet(8, 28, (dv, put) => {
    for (let r = 0; r < 8; r += 1) {
      dv.setUint32(r * 28 + 4, put('메인스트림'), true);
      dv.setUint32(r * 28 + 8, put(`사건${r}`), true);
      dv.setUint32(r * 28 + 16, put(`사건 설명${r}`), true);
    }
  });
  tables.sheets.SET_19 = sheet(5, 20, (dv, put) => {
    for (let r = 0; r < 5; r += 1) {
      dv.setUint32(r * 20 + 4, put('종로구'), true);
      dv.setUint32(r * 20 + 8, put(`장소${r}`), true);
      dv.setUint32(r * 20 + 12, put(`장소 설명${r}`), true);
    }
  });
  tables.sheets.SET_18 = sheet(7, 20, (dv, put) => {
    for (let r = 0; r < 7; r += 1) {
      dv.setUint32(r * 20 + 4, put('문화'), true);
      dv.setUint32(r * 20 + 8, put(`잡학${r}`), true);
      dv.setUint32(r * 20 + 12, put(`잡학 설명${r}`), true);
    }
  });
  tables.sheets.SET_39 = sheet(300, 4, (dv, put) => {
    const rows = {
      44: '예',
      45: '아니오',
      50: '인물 정보가 컬렉션에 추가되었습니다.',
      51: '사건 정보가 컬렉션에 추가되었습니다.',
      52: '지역 정보가 컬렉션에 추가되었습니다.',
      53: '잡학 정보가 컬렉션에 추가되었습니다.',
      109: '기본 설정으로 되돌리겠습니까?',
      135: '최근 저장된 시점으로 돌아갑니다.\n정말 돌아가시겠습니까?',
      279: '게임을 중단하고 나가시겠습니까?\n저장되지 않은 내용은 삭제됩니다.',
    };
    for (const [row, text] of Object.entries(rows)) dv.setUint32(Number(row) * 4, put(text), true);
  });
  if (extra) {
    tables.sheets.SET_12 = sheet(3, 24, (dv, put) => {
      for (let r = 0; r < 3; r += 1) {
        dv.setUint32(r * 24, put(`엔딩${r}`), true);
        dv.setUint32(r * 24 + 20, put(`엔딩 설명${r}`), true);
      }
    });
    tables.sheets.SET_10 = sheet(3, 12, (dv, put) => {
      for (let r = 0; r < 3; r += 1) {
        dv.setUint32(r * 12, put(`업적${r}`), true);
        dv.setUint32(r * 12 + 8, put(`업적 조건${r}`), true);
      }
    });
    tables.sheets.SET_13 = sheet(3, 16, (dv, put) => {
      for (let r = 0; r < 3; r += 1) {
        dv.setUint32(r * 16 + 4, put('스토리'), true);
        dv.setUint32(r * 16 + 8, put(`아트${r}`), true);
      }
    });
    tables.sheets.SET_11 = sheet(3, 16, (dv, put) => {
      for (let r = 0; r < 3; r += 1) {
        dv.setUint32(r * 16 + 8, put(`사운드${r}`), true);
        dv.setUint32(r * 16 + 12, put('BGM'), true);
      }
    });
  }
  const pool = new Uint8Array(pos);
  let at = 0;
  for (const s of strings) {
    pool.set(new TextEncoder().encode(s), at);
    at += Buffer.byteLength(s) + 1;
  }
  tables.pool = pool;
  return tables;
}

function wiringForm(wiring, rects = {}, width = 960, height = 640) {
  const maxReg = Math.max(...wiring.map((w) => w.reg));
  const regOrder = Array.from({ length: maxReg + 1 }, () => ({
    kind: 1, idWord: 1, x: 0, y: 0, w: 0, h: 0, children: [], tail: null,
  }));
  for (const row of wiring) {
    const r = rects[row.panel] ?? { x: 0, y: 0, w: 0, h: 0 };
    regOrder[row.reg] = {
      kind: 1, idWord: 1, x: r.x, y: r.y, w: r.w, h: r.h, children: [], tail: null,
    };
  }
  return { header: { w: width, h: height }, regOrder, children: regOrder };
}

const ROUTE_RECTS = {
  ReflashBtn: { x: 0, y: 280, w: 128, h: 80 },
  FriendBtn: { x: 397, y: 530, w: 190, h: 110 },
  FilmBuyBtn: { x: 323, y: 0, w: 248, h: 56 },
  TokenBuyBtn: { x: 596, y: 0, w: 174, h: 56 },
  CashBuyBtn: { x: 799, y: 0, w: 156, h: 56 },
  OptionBtn: { x: 828, y: 435, w: 132, h: 79 },
  ShopBtn: { x: 845, y: 507, w: 115, h: 133 },
  CollectionBtn: { x: 0, y: 435, w: 132, h: 79 },
  ExtraBtn: { x: 0, y: 514, w: 131, h: 126 },
  InvitationBtn: { x: 211, y: 530, w: 190, h: 110 },
  GiftBoxBtn: { x: 584, y: 530, w: 190, h: 110 },
  CPI_Icon: { x: 832, y: 52, w: 128, h: 92 },
};

function makeRoute() {
  return {
    vector: Array.from({ length: 21 }, (_, i) => ({
      kind: i === 20 ? 3 : 1,
      index: i,
      playable: true,
      chapter: i,
      state: 0,
    })),
  };
}

function makeForms(tables) {
  const popupRects = {
    AllTouch: { x: 0, y: 0, w: 960, h: 640 },
    LeftButton: { x: 158, y: 385, w: 312, h: 92 },
    RightButton: { x: 481, y: 385, w: 312, h: 92 },
    IntuBut: { x: 745, y: 131, w: 200, h: 70 },
  };
  return {
    43: wiringForm(ROUTE_WIRING, ROUTE_RECTS),
    14: wiringForm(OPTION_WIRING, {
      GamePlay_Line1_LBtn: { x: 448, y: 197, w: 205, h: 60 },
      GamePlay_Line1_RBtn: { x: 653, y: 197, w: 205, h: 60 },
      GamePlay_Line2_LBtn: { x: 448, y: 258, w: 205, h: 60 },
      GamePlay_Line2_RBtn: { x: 653, y: 258, w: 205, h: 60 },
      Sound_Line1_LBtn: { x: 448, y: 232, w: 205, h: 60 },
      Sound_Line1_RBtn: { x: 653, y: 232, w: 205, h: 60 },
      Sound_Line2_LBtn: { x: 448, y: 293, w: 205, h: 60 },
      Sound_Line2_RBtn: { x: 653, y: 293, w: 205, h: 60 },
      Sound_Line3_LBtn: { x: 448, y: 354, w: 205, h: 60 },
      Sound_Line3_RBtn: { x: 653, y: 354, w: 205, h: 60 },
      Touch_LogoutBtn: { x: 396, y: 332, w: 320, h: 70 },
      Touch_WithdrawalBtn: { x: 583, y: 462, w: 135, h: 51 },
      Touch_CustomerCenterBtn: { x: 387, y: 462, w: 135, h: 51 },
      CancelBtn: { x: 857, y: 0, w: 103, h: 98 },
      DefaultBtn: { x: 791, y: 576, w: 169, h: 64 },
      SoundBtnA: { x: 0, y: 539, w: 150, h: 80 },
      GamePlayBtnA: { x: 0, y: 444, w: 150, h: 80 },
    }),
    4: wiringForm(GAMEMENU_WIRING, {
      CancelBut: { x: 820, y: 0, w: 140, h: 140 },
      SaveBut: { x: 570, y: 0, w: 193, h: 92 },
      StoryBut: { x: 593, y: 92, w: 187, h: 70 },
      CollBut: { x: 652, y: 162, w: 189, h: 118 },
      SystemBut: { x: 841, y: 176, w: 119, h: 144 },
    }),
    13: wiringForm(SYSTEMMENU_WIRING, {
      OptionBtn: { x: 223, y: 264, w: 140, h: 140 },
      HelpBtn: { x: 423, y: 264, w: 140, h: 140 },
      MainMenuBtn: { x: 623, y: 264, w: 140, h: 140 },
      CancelBtn: { x: 857, y: 0, w: 103, h: 98 },
    }),
    8: wiringForm(POPUP_WIRING, popupRects),
    59: wiringForm([], {}, 960, 640),
  };
}

function tap(router, rect) {
  const x = rect.x + Math.max(1, Math.floor(rect.w / 2));
  const y = rect.y + Math.max(1, Math.floor(rect.h / 2));
  router.press(x, y);
  return router.release(x, y);
}

function rowOf(router, screen, panel) {
  return router.rowsOf(screen).find((r) => r.panel === panel) ?? null;
}

function overlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/* ------------------------------ paint probe ------------------------------ */

function recordingCtx() {
  const fills = [];
  const texts = [];
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 0, font: '',
    textAlign: '', textBaseline: '', globalAlpha: 1,
    save() {},
    restore() {},
    fillRect(x, y, w, h) { fills.push({ x, y, w, h, style: this.fillStyle }); },
    strokeRect() {},
    fillText(text, x, y) { texts.push({ text, x, y, style: this.fillStyle }); },
    strokeText() {},
    measureText(text) { return { width: Array.from(String(text)).length * 9 }; },
  };
  return { ctx, fills, texts };
}

const DESIGN_SURFACE = Object.freeze({ width: 960, height: 640 });

/* ------------------------------ P5-UI-02 ------------------------------ */

test('P5-UI-02 collection: left vertical tabs, right-pane items, native data, counts, and zero-gap rows', () => {
  const tables = makeTables();
  const state = buildRoP5CollectionState(tables, {
    [ROP5_COLLECTION_CATEGORY.CHARACTER]: [0, 1, 2, 3, 4, 5],
    [ROP5_COLLECTION_CATEGORY.CASEFILE]: [0, 1, 2],
  });
  // State 1 / Form 55 (`tab: 'intro'`) is the landing view: the four native
  // Form 58 category tabs rest on the left rail with no category active (so
  // no '▶ ' active prefix), and there is no synthetic 5th tab.
  const introView = createRoP5CollectionView(state, { pageSize: 5 });
  assert.equal(introView.tab, 'intro');
  assert.equal(introView.formId, 55);
  const introRows = roP5CollectionViewRows(introView, 960, 640);
  const introTabs = introRows.filter((r) => r.kind === 'tab');
  assert.deepEqual(introTabs.map((t) => t.label), [
    '인물 6/6', '사건 3/8', '지역 0/5', '잡학 0/7',
  ]);
  assert.equal(introTabs.length, 4);
  assert.ok(introTabs.every((t) => t.active === false), 'no category tab is active on the Form 55 landing');
  assert.ok(!introRows.some((r) => r.kind === 'item'), 'Form 55 landing has no item rows until a category tab is chosen');
  const view = createRoP5CollectionView(state, { pageSize: 5, tab: 'character' });
  assert.equal(view.tab, 'character');
  assert.equal(view.formId, 56);
  const rows = roP5CollectionViewRows(view, 960, 640);
  const tabs = rows.filter((r) => r.kind === 'tab');
  assert.equal(tabs.length, 4);
  assert.deepEqual(tabs.map((t) => t.id), [0, 1, 2, 3]);
  assert.equal(tabs[0].active, true);
  assert.equal(tabs[1].active, false);
  assert.ok(tabs[0].label.endsWith('인물 6/6'), 'active character tab carries the native 6/6 count');
  assert.deepEqual(tabs.slice(1).map((t) => t.label), ['사건 3/8', '지역 0/5', '잡학 0/7']);
  const cancel = rows.find((r) => r.kind === 'cancel');
  assert.deepEqual({ ...cancel.rect }, { x: 830, y: 0, w: 130, h: 130 });
  const tabYs = [248, 344, 440, 535];
  for (let i = 0; i < tabs.length; i += 1) {
    assert.deepEqual({ ...tabs[i].rect }, { x: 0, y: tabYs[i], w: 160, h: 80 }, `tab ${i} sits on the left rail`);
    assert.equal(overlap(tabs[i].rect, cancel.rect), false, `tab ${i} clear of CollectionCancel`);
    if (i > 0) assert.ok(tabs[i].rect.y > tabs[i - 1].rect.y, `tab ${i} stacked below tab ${i - 1}`);
  }

  const items = rows.filter((r) => r.kind === 'item');
  assert.equal(items.length, 3, 'Form 56 shows three portraits');
  assert.equal(items[0].title, '이름0');
  assert.equal(items[0].description, '직업0 · 남 · 1월 1일 · A');
  assert.deepEqual(items[0].artwork, {
    sheet: 'SET_06', row: 0, charLinkIdx: 0, spriteSet: 33, faceSprite: 33,
    age: 0, heightCm: 0, weightKg: 0, charImgIdx: 0,
  });
  assert.equal(items[0].unlockCount, 6);
  assert.equal(items[0].totalCount, 6);
  assert.deepEqual(items.map((r) => r.rect), [161, 281, 401].map((y) => ({ x: 212, y, w: 110, h: 130 })));
  const caseView = createRoP5CollectionView(state, { pageSize: 5, tab: 'case' });
  const caseItems = roP5CollectionViewRows(caseView, 960, 640).filter((r) => r.kind === 'item');
  assert.equal(caseItems.length, 5);
  assert.equal(caseItems[0].rect.y, 179);
  for (let i = 1; i < caseItems.length; i += 1) {
    assert.equal(caseItems[i].rect.y, caseItems[i - 1].rect.y + caseItems[i - 1].rect.h, `item ${i} is contiguous`);
  }
  const prev = rows.find((r) => r.kind === 'prev');
  const next = rows.find((r) => r.kind === 'next');
  const last = caseItems.at(-1);
  assert.equal(last.rect.y + last.rect.h, 539, 'five rows fill the painted 360px pane');
  assert.ok(caseItems.every((r) => r.rect.x === 415 && r.rect.w === 545), 'item hits exclude the folder rail');
  assert.deepEqual({ ...prev.rect }, { x: 238, y: 151, w: 58, h: 38 });
  assert.deepEqual({ ...next.rect }, { x: 238, y: 529, w: 58, h: 38 });
  assert.equal(overlap(prev.rect, cancel.rect), false);
  assert.equal(overlap(next.rect, cancel.rect), false);

  const smallRows = roP5CollectionViewRows(view, 480, 320);
  const smallTabs = smallRows.filter((r) => r.kind === 'tab');
  const smallCancel = smallRows.find((r) => r.kind === 'cancel');
  assert.ok(smallTabs.every((t) => t.rect.x === 0), 'small tabs stay on the left rail');
  assert.ok(smallTabs.every((t) => !overlap(t.rect, smallCancel.rect)), 'left rails clear CollectionCancel at 480x320');
  const smallItems = smallRows.filter((r) => r.kind === 'item');
  assert.ok(smallItems.every((r) => r.rect.x === 106 && r.rect.w === 55), 'small portraits keep their hit boxes');
  const smallCases = roP5CollectionViewRows(caseView, 480, 320).filter((r) => r.kind === 'item');
  assert.ok(smallCases.every((r) => r.rect.x === 208 && r.rect.w === 272), 'small items stay in the right pane');
  assert.ok(smallRows.filter((r) => r.kind === 'prev' || r.kind === 'next').every((r) => r.rect.x >= 100));

  const collection = buildRoP5CollectionState(tables, true);
  const router = createRoP5FormRouter({
    forms: makeForms(tables),
    surface: DESIGN_SURFACE,
    collection,
  });
  assert.equal(router.open('collection', { origin: 'route' }).opened, true);
  assert.equal(router.collectionViewOf().tab, 'intro', 'router opens Collection on Form 55 State 1');
  assert.equal(router.collectionViewOf().formId, 55);
  assert.equal(rowOf(router, 'collection', 'CategoryTab_4'), null, 'no synthetic 5th tab is mounted');
  assert.deepEqual(
    router.rowsOf('collection').filter((r) => r.kind === 'tab').map((r) => r.panel),
    ['CategoryTab_0', 'CategoryTab_1', 'CategoryTab_2', 'CategoryTab_3'],
  );
  const characterTab = rowOf(router, 'collection', 'CategoryTab_0');
  assert.deepEqual({ ...characterTab.rect }, { x: 0, y: 248, w: 160, h: 80 });
  tap(router, characterTab.rect);
  assert.ok(router.stackOf().some((f) => f.screen === 'collection'), 'tapping 인물 keeps Collection open');
  for (let i = 0; i < ROP5_COLLECTION_TAB_CLOSE_TICKS - 1; i += 1) router.tick();
  assert.equal(router.collectionViewOf().tab, 'intro', 'tab switch commits only on the 10th tick');
  router.tick();
  assert.equal(router.collectionViewOf().tab, 'character');
  assert.equal(router.collectionViewOf().formId, 56);
  assert.equal(router.collectionViewOf().state.activeCategory, ROP5_COLLECTION_CATEGORY.CHARACTER);
  assert.equal(rowOf(router, 'collection', 'CategoryTab_0').active, true);
  assert.ok(router.rowsOf('collection').some((r) => r.kind === 'item'), 'character tab opens pageable item rows');
  assert.ok(router.rowsOf('collection').some((r) => r.kind === 'next'), 'character tab opens the paging strip');
  assert.ok(!router.logOf().some((e) => e.fx === 'collection-close'), '인물 never closes Collection');

  assert.equal(rop5CollectionCategoryLabel(tables, ROP5_COLLECTION_CATEGORY.CHARACTER), '인물');
  assert.equal(rop5CollectionCategoryLabel(tables, ROP5_COLLECTION_CATEGORY.CASEFILE), '사건');
  assert.equal(rop5CollectionCategoryLabel(tables, ROP5_COLLECTION_CATEGORY.LOCATION), '지역');
  assert.equal(rop5CollectionCategoryLabel(tables, ROP5_COLLECTION_CATEGORY.MISCELLANY), '잡학');
  assert.equal(ROP5_COLLECTION_CATEGORY.PROFILE, undefined, 'no synthetic PROFILE category');
  assert.equal(ROP5_COLLECTION_COUNTS.CHARACTER, 9);
  assert.equal(ROP5_COLLECTION_COUNTS.CASEFILE, 304);
  assert.equal(ROP5_COLLECTION_COUNTS.LOCATION, 76);
  assert.equal(ROP5_COLLECTION_COUNTS.MISCELLANY, 161);
  assert.equal(ROP5_COLLECTION_COUNTS.PROFILE, undefined, 'SET_36 is not a Collection category');
  assert.equal(ROP5_COLLECTION_COUNTS.TOTAL, 550);
});

test('P5-UI-02 collection: locked rows keep identity masked and do not leak titles', () => {
  const tables = makeTables();
  const state = buildRoP5CollectionState(tables, { [ROP5_COLLECTION_CATEGORY.CHARACTER]: [0] });
  const view = createRoP5CollectionView(state, { pageSize: 5, tab: 'character' });
  assert.equal(view.tab, 'character', 'item rows only exist on a category tab, not the Form 55 intro landing');
  const rows = roP5CollectionViewRows(view, 480, 320);
  const unlocked = rows.find((r) => r.kind === 'item' && r.unlocked);
  assert.ok(unlocked);
  assert.equal(unlocked.title, '이름0', 'the collected row keeps its real identity for contrast');
  const locked = rows.find((r) => r.kind === 'item' && !r.unlocked);
  assert.ok(locked);
  assert.equal(locked.title, null);
  assert.equal(locked.label, '잠김');
  assert.equal(locked.description, null);
  assert.equal(locked.artwork, null);
  assert.equal(locked.lockedLook, 0xff000000, 'locked tile is tinted black @0x12ac66');
  assert.ok(!JSON.stringify(locked).includes('이름1'), 'locked row leaks no character name');
});

/* ------------------------------ P5-UI-03 ------------------------------ */

test('P5-UI-03 options: native GamePlayBtnA/SoundBtnA pages gate mode 0 Touch_* controls', () => {
  const forms = makeForms(makeTables());
  const router = createRoP5FormRouter({
    forms,
    surface: { width: 960, height: 640 },
    option: createOptionState({ push: 1 }),
  });
  assert.equal(router.open('options').opened, true);
  let rows = router.rowsOf('options');
  assert.ok(!rows.some((r) => r.panel.startsWith('OptionTab_')), 'no synthetic OptionTab rows');
  assert.ok(rows.some((r) => r.panel === 'SoundBtnA'), 'native SoundBtnA tab control is live on mode 0');
  assert.ok(!rows.some((r) => r.panel === 'GamePlayBtnA'), 'inactive GamePlayBtnA is not live on mode 0');
  assert.ok(rows.some((r) => r.panel === 'Touch_LogoutBtn'), 'mode 0 shows the account controls');
  assert.ok(rows.some((r) => r.panel === 'Touch_WithdrawalBtn'));
  assert.ok(rows.some((r) => r.panel === 'Touch_CustomerCenterBtn'));
  assert.ok(!rows.some((r) => r.panel.startsWith('Sound_Line')), 'sound rows stay off mode 0');
  assert.equal(rowOf(router, 'options', 'GamePlay_Line1_RBtn').label, '진동 켜짐');
  assert.equal(rowOf(router, 'options', 'GamePlay_Line2_RBtn').label, '게임 알림 켜짐');

  tap(router, rowOf(router, 'options', 'SoundBtnA').rect);
  assert.equal(router.optionStateOf().tab, ROP5_OPTION_TABS.SOUND);
  assert.equal(router.optionStateOf().mode, 1);
  rows = router.rowsOf('options');
  assert.ok(rows.some((r) => r.panel === 'Sound_Line1_RBtn'));
  assert.ok(rows.some((r) => r.panel === 'GamePlayBtnA'));
  assert.ok(!rows.some((r) => r.panel === 'SoundBtnA'));
  assert.ok(!rows.some((r) => r.panel === 'Touch_LogoutBtn'), 'account controls hide on mode 1');

  tap(router, rowOf(router, 'options', 'Sound_Line1_RBtn').rect);
  assert.equal(router.optionStateOf().vol.bg, 50);
  assert.equal(router.optionStateOf().bg, 50, 'form-paint flattened view follows live state');
  assert.match(rowOf(router, 'options', 'Sound_Line1_RBtn').label, /배경음 50%/);

  tap(router, rowOf(router, 'options', 'GamePlayBtnA').rect);
  assert.equal(router.optionStateOf().tab, ROP5_OPTION_TABS.GAMEPLAY);
  assert.equal(router.optionStateOf().mode, 0);
  rows = router.rowsOf('options');
  assert.ok(rows.some((r) => r.panel === 'Touch_LogoutBtn'));
  assert.ok(rows.some((r) => r.panel === 'SoundBtnA'));
  assert.ok(!rows.some((r) => r.panel.startsWith('Sound_Line')));
  tap(router, rowOf(router, 'options', 'GamePlay_Line2_RBtn').rect);
  assert.equal(router.optionStateOf().push, 0);
  assert.equal(rowOf(router, 'options', 'GamePlay_Line2_RBtn').label, '게임 알림 꺼짐');

  const accountPress = optionPress(createOptionState({ push: 1 }), 'Touch_LogoutBtn');
  assert.equal(accountPress.fx.at(-1).type, 'refusal');
  assert.equal(accountPress.fx.at(-1).reason, 'online-only');
  assert.match(optionRowLabel(createOptionState({ vol: { bg: 70 }, push: 0 }), 'Sound_Line1_LBtn'), /70%/);
});

/* ------------------------------ P5-UI-04 ------------------------------ */

test('P5-UI-04 form 59: native centered card and exact reg 77/78 button rects', () => {
  const layout = rop5ModalButtonLayout(960, 640);
  assert.deepEqual(layout.pnlTouch_LeftBtn, { x: 247, y: 380, w: 230, h: 109 });
  assert.deepEqual(layout.pnlTouch_RightBtn, { x: 477, y: 380, w: 230, h: 109 });
  assert.deepEqual(layout.pnlCard, { x: 251, y: 124, w: 457, h: 391 });
  const single = rop5ModalButtonLayout(960, 640, { single: true });
  assert.equal(single.pnlTouch_OkBtn.x, 365);

  const view = createRoP5ConfirmView({
    callback: 'NoticeDefaultTouched', textRow: 109, labels: { yes: '예', no: '아니오' },
  });
  const rows = roP5ConfirmRows(view, 960, 640);
  assert.deepEqual(rows.map((r) => r.panel), [
    'pnlCard', 'pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn',
  ]);
  assert.deepEqual(rows.find((r) => r.panel === 'pnlTouch_LeftBtn').rect, layout.pnlTouch_LeftBtn);
  assert.deepEqual(rows.find((r) => r.panel === 'pnlTouch_RightBtn').rect, layout.pnlTouch_RightBtn);
  assert.ok(rows.every((r) => r.rect.y < 500), 'no bottom-edge full-width strip');
});

test('P5-UI-04 router confirm uses the same centered rects and NO returns to Options', () => {
  const forms = makeForms(makeTables());
  const router = createRoP5FormRouter({ forms, surface: { width: 960, height: 640 } });
  router.open('options');
  tap(router, rowOf(router, 'options', 'DefaultBtn').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['options', 'confirm']);
  const no = rowOf(router, 'confirm', 'pnlTouch_RightBtn');
  assert.deepEqual(no.rect, { x: 477, y: 380, w: 230, h: 109 });
  tap(router, no.rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['options']);
});

/* ------------------------------ P5-UI-05 ------------------------------ */

test('P5-UI-05 route layout: no node under Reflash/edge rails, HScroll clear of Friend, header clearance, Option/Shop gap', () => {
  const route = makeRoute();
  const rows = routeNodeRows(route, 960, 640, { scrollX: 0 });
  const reflash = { x: 0, y: 280, w: 128, h: 80 };
  assert.ok(rows.every((r) => !overlap(r.rect, reflash)), 'no node overlaps ReflashBtn');
  assert.ok(rows.every((r) => r.rect.x >= 140), 'nodes start after the left rail');

  const scroll = rop5RouteScrollRow(960, 640);
  assert.ok(scroll);
  assert.equal(overlap(scroll.rect, { x: 397, y: 530, w: 190, h: 110 }), false, 'HScrollBar is clear of FriendBtn');
  assert.equal(scroll.rect.y + scroll.rect.h <= 530, true);

  const layout = rop5RouteLayout(960, 640);
  assert.ok(layout.headerH >= 56);
  const metrics = rop5RouteScrollMetrics(rows.length, 960, 640);
  assert.ok(metrics.maxScroll > 0, 'the timeline is wider than the viewport');
  const scrolled = routeNodeRows(route, 960, 640, { scrollX: metrics.maxScroll });
  assert.ok(scrolled.every((r) => !overlap(r.rect, reflash)), 'scrolled nodes still clear ReflashBtn');
  assert.ok(layout.viewport.x + layout.viewport.w <= 960, 'viewport right edge reaches x=960 (rightRail=0)');
  assert.ok(scrolled.every((r) => r.rect.x >= 140 && r.rect.x + r.rect.w <= layout.viewport.x + layout.viewport.w));
  // Wave 2 native corridor: the first node clamps at the viewport edge in
  // both states, so the pan shows on the (unclamped) paint box instead.
  assert.notEqual(scrolled[0].paintRect.x, rows[0].paintRect.x, 'HScroll offset pans the node strip');
});

test('P5-UI-05 router: RouteMap HScrollBar drag pans nodes, top bar clears header, Option/Shop are separated', () => {
  const forms = makeForms(makeTables());
  const router = createRoP5FormRouter({ forms, route: makeRoute(), surface: { width: 960, height: 640 } });
  assert.equal(router.open('route').opened, true);
  const rows = router.rowsOf('route');
  const reflash = rowOf(router, 'route', 'ReflashBtn').rect;
  const nodes = rows.filter((r) => r.kind === 'route-node');
  assert.ok(nodes.every((r) => !overlap(r.rect, reflash)));
  // Wave 2 native top bar: resource buttons live inside the 62px header band.
  assert.ok(rowOf(router, 'route', 'FilmBuyBtn').rect.y + rowOf(router, 'route', 'FilmBuyBtn').rect.h <= 62);
  assert.ok(rowOf(router, 'route', 'TokenBuyBtn').rect.y + rowOf(router, 'route', 'TokenBuyBtn').rect.h <= 62);
  assert.ok(rowOf(router, 'route', 'CashBuyBtn').rect.y + rowOf(router, 'route', 'CashBuyBtn').rect.h <= 62);
  // Wave 2 native top bar: the CPI icon rides with the cash pill cluster.
  const cpi = rowOf(router, 'route', 'CPI_Icon').rect;
  assert.ok(cpi.h > 0 && cpi.y < 640, 'CPI icon keeps its native top-bar slot');
  const option = rowOf(router, 'route', 'OptionBtn').rect;
  const shop = rowOf(router, 'route', 'ShopBtn').rect;
  assert.ok(shop.y >= option.y + option.h, `Option bottom ${option.y + option.h}, Shop top ${shop.y}`);
  const track = rowOf(router, 'route', 'HScrollBar').rect;
  assert.equal(overlap(track, rowOf(router, 'route', 'FriendBtn').rect), false);

  const before = rowOf(router, 'route', 'RouteNode#0').paintRect.x;
  router.press(track.x + track.w - 1, track.y + 5);
  router.release(track.x + track.w - 1, track.y + 5);
  assert.ok(router.logOf().some((e) => e.fx === 'route-scroll'));
  // The hit rect clamps at the viewport edge; the paint box pans freely.
  assert.notEqual(rowOf(router, 'route', 'RouteNode#0').paintRect.x, before, 'drag to the end pans the strip');
  const afterNodes = router.rowsOf('route').filter((r) => r.kind === 'route-node');
  assert.ok(afterNodes.every((r) => !overlap(r.rect, reflash)));
});

/* ------------------------------ P5-UI-10 ------------------------------ */

test('P5-UI-10 Escape: modal No, submenu cancel, Field GameMenu, Intro F59 confirm (no direct exit)', () => {
  const forms = makeForms(makeTables());
  const exits = [];
  const router = createRoP5FormRouter({
    forms, route: makeRoute(), surface: { width: 960, height: 640 }, onExit: () => exits.push('exit'),
  });
  router.open('route');
  const routeEscape = router.escape();
  assert.equal(routeEscape.action, 'exit-confirm');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route', 'confirm']);
  assert.equal(router.escape().action, 'cancel');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'NO closes back to RouteMap');

  router.close();
  router.open('options');
  assert.equal(router.escape().action, 'cancel');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'Options Escape returns to RouteMap');

  router.close();
  router.open('gameMenu');
  assert.equal(router.escape().action, 'cancel');
  assert.equal(router.gameMenuStateOf(), 3, 'GameMenu Escape starts the native close motion');
  for (let i = 0; i < ROP5_GAMEMENU_CLOSE_TICKS - 1; i += 1) router.tick();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu'], 'GameMenu still closing one tick before OnSpriteEnd');
  router.tick();
  assert.deepEqual(router.stackOf(), [], 'the 20-tick close motion tears the GameMenu down cleanly');

  const intro = [];
  const introEvent = { key: 'Escape', preventDefault() {} };
  assert.equal(handleRoP5EscapeKey({
    event: introEvent,
    isHidden: false,
    isSuspended: false,
    isPlayActive: false,
    hasRouterStack: false,
    popupState: 'none',
    formId: 44,
    formState: 'open',
    onOpenExitConfirm: () => { intro.push('confirm'); return true; },
    onExit: () => intro.push('exit'),
  }), 'exit-confirm');
  assert.deepEqual(intro, ['confirm'], 'Intro Escape never bypasses to /');

  let menu = 0;
  assert.equal(handleRoP5EscapeKey({
    event: { key: 'Escape', preventDefault() {} },
    isPlayActive: true,
    onOpenGameMenu: () => { menu += 1; },
  }), 'game-menu');
  assert.equal(menu, 1);

  let routed = 0;
  assert.equal(handleRoP5EscapeKey({
    event: { key: 'Escape', preventDefault() {} },
    hasRouterStack: true,
    onRouterEscape: () => { routed += 1; return { handled: true }; },
  }), 'router');
  assert.equal(routed, 1);

  // YES on the route exit confirm requests the host exit exactly once.
  router.open('confirm', { model: { callback: 'ExitToSelector', textRow: 279, sub: 2, tables: makeTables() } });
  tap(router, rowOf(router, 'confirm', 'pnlTouch_LeftBtn').rect);
  assert.equal(exits.length, 1);
  assert.deepEqual(router.stackOf(), []);
});

/* ------------------------------ P5-UI-11 ------------------------------ */

test('P5-UI-10 Intro Escape confirm paints over the Intro and its YES/NO rows route', () => {
  const tables = makeTables();
  const forms = makeForms(tables);
  const exits = [];
  const router = createRoP5FormRouter({
    forms, tables, surface: DESIGN_SURFACE, onExit: () => exits.push('exit'),
  });
  const openIntroConfirm = () => router.open('confirm', {
    model: { callback: 'ExitToSelector', textRow: 279, sub: 2, tables },
  }).opened === true;

  assert.equal(handleRoP5EscapeKey({
    event: { key: 'Escape', preventDefault() {} },
    isHidden: false,
    isSuspended: false,
    isPlayActive: false,
    isBacklogOpen: false,
    hasRouterStack: false,
    popupState: 'none',
    formId: 44,
    formState: 'open',
    onOpenExitConfirm: openIntroConfirm,
    onExit: () => exits.push('exit'),
  }), 'exit-confirm');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['confirm']);

  const { ctx, texts } = recordingCtx();
  assert.ok(
    paintRoP5TitleRouterStack(ctx, router, null, { surface: DESIGN_SURFACE, tables }) > 0,
    'the modal paints over the still-mounted Intro frame',
  );
  assert.ok(texts.some((entry) => entry.text === '예'), 'YES label painted');
  assert.ok(texts.some((entry) => entry.text === '아니오'), 'NO label painted');

  const no = rowOf(router, 'confirm', 'pnlTouch_RightBtn');
  routeRoP5TitlePointer(router, 'press', no.rect.x + 2, no.rect.y + 2);
  assert.equal(routeRoP5TitlePointer(router, 'release', no.rect.x + 2, no.rect.y + 2).handled, true);
  assert.deepEqual(router.stackOf(), [], 'NO closes the Intro confirm');
  assert.equal(exits.length, 0);
  assert.equal(paintRoP5TitleRouterStack(ctx, router, null, { surface: DESIGN_SURFACE, tables }), 0);

  assert.equal(openIntroConfirm(), true);
  const close = rowOf(router, 'confirm', 'pnlTouch_CloseBtn');
  routeRoP5TitlePointer(router, 'press', close.rect.x + 2, close.rect.y + 2);
  routeRoP5TitlePointer(router, 'release', close.rect.x + 2, close.rect.y + 2);
  assert.deepEqual(router.stackOf(), [], 'Close dismisses the Intro confirm');
  assert.equal(exits.length, 0);

  assert.equal(openIntroConfirm(), true);
  const yes = rowOf(router, 'confirm', 'pnlTouch_LeftBtn');
  routeRoP5TitlePointer(router, 'press', yes.rect.x + 2, yes.rect.y + 2);
  routeRoP5TitlePointer(router, 'release', yes.rect.x + 2, yes.rect.y + 2);
  assert.equal(exits.length, 1, 'YES requests the host exit exactly once');
  assert.deepEqual(router.stackOf(), []);
});

test('P5-UI-10 Escape closes an open BackLog before it can open the GameMenu', () => {
  let closed = 0;
  let menu = 0;
  const event = { key: 'Escape', preventDefault() {} };
  assert.equal(handleRoP5EscapeKey({
    event,
    isHidden: false,
    isSuspended: false,
    isPlayActive: true,
    isBacklogOpen: true,
    hasRouterStack: false,
    popupState: 'none',
    onCloseBacklog: () => { closed += 1; },
    onOpenGameMenu: () => { menu += 1; },
  }), 'backlog-closed');
  assert.equal(closed, 1);
  assert.equal(menu, 0, 'GameMenu never opens behind the log');
  assert.equal(handleRoP5EscapeKey({
    event: { key: 'Escape', preventDefault() {} },
    isPlayActive: true,
    isBacklogOpen: false,
    onCloseBacklog: () => { closed += 1; },
    onOpenGameMenu: () => { menu += 1; },
  }), 'game-menu');
  assert.equal(menu, 1);
});

/* ------------------------------ P5-UI-11 ------------------------------ */

test('P5-UI-11 pointer press state is tracked and rendered on native option controls', () => {
  const forms = makeForms(makeTables());
  const router = createRoP5FormRouter({
    forms, surface: { width: 960, height: 640 }, option: createOptionState({ push: 1 }),
  });
  router.open('options');
  const soundTab = rowOf(router, 'options', 'SoundBtnA');
  const x = soundTab.rect.x + 2;
  const y = soundTab.rect.y + 2;
  router.press(x, y);
  assert.equal(router.pressedPanel, 'SoundBtnA');
  assert.equal(rowOf(router, 'options', 'SoundBtnA').pressed, true);
  assert.equal(rowOf(router, 'options', 'GamePlay_Line1_LBtn').pressed, false);
  router.release(x, y);
  assert.equal(router.pressedPanel, null);
  assert.ok(!router.rowsOf('options').some((r) => r.panel === 'SoundBtnA'),
    'release on SoundBtnA switches to the sound page');
  const backTab = rowOf(router, 'options', 'GamePlayBtnA');
  const bx = backTab.rect.x + 2;
  const by = backTab.rect.y + 2;
  router.press(bx, by);
  assert.equal(router.pressedPanel, 'GamePlayBtnA');
  assert.equal(rowOf(router, 'options', 'GamePlayBtnA').pressed, true);
  assert.equal(rowOf(router, 'options', 'Sound_Line1_RBtn').pressed, false);
  router.cancel();
  assert.equal(router.pressedPanel, null);
  assert.equal(rowOf(router, 'options', 'GamePlayBtnA').pressed, false);
});

/* ------------------------------ P5-UI-16 ------------------------------ */

test('P5-UI-16 Extra opens at the Form 48 medallion hub before entering category sub-forms', () => {
  const tables = makeTables();
  const state = buildRoP5ExtraState(tables, {
    [ROP5_EXTRA_CATEGORY.ENDING]: [0, 1],
    [ROP5_EXTRA_CATEGORY.ACHIEVEMENT]: [0],
    [ROP5_EXTRA_CATEGORY.ARTWORK]: [],
    [ROP5_EXTRA_CATEGORY.SOUNDTRACK]: [0],
  });
  assert.deepEqual(state.categories.map((c) => [c.label, c.unlocked, c.total]), [
    ['엔딩', 2, 3],
    ['도전과제', 1, 3],
    ['아트워크', 0, 3],
    ['사운드트랙', 1, 3],
  ]);
  assert.equal(state.categories[0].items[0].title, '엔딩0');
  assert.equal(state.categories[0].items[2].title, null, 'locked ending title stays masked');
  assert.ok(state.categories.every((c) => c.unread === 0));

  const view = createRoP5ExtraView(state);
  assert.equal(view.hub, true);
  assert.equal(view.formId, ROP5_EXTRA_HUB_FORM);
  assert.equal(view.menu, 'hub');
  const hubRows = rop5ExtraRows(view, 960, 640);
  const medallions = hubRows.filter((r) => r.kind === 'medallion');
  assert.deepEqual(medallions.map((r) => [r.panel, r.label, r.formId]), [
    ['EndingBtn', '엔딩 2/3', ROP5_EXTRA_FIRST_PAGE_FORM],
    ['AchievementBtn', '도전과제 1/3', ROP5_EXTRA_FIRST_PAGE_FORM + 1],
    ['ArtworkBtn', '아트워크 0/3', ROP5_EXTRA_FIRST_PAGE_FORM + 2],
    ['SoundBtn', '사운드트랙 1/3', ROP5_EXTRA_FIRST_PAGE_FORM + 3],
  ]);
  assert.ok(!hubRows.some((r) => r.kind === 'tab' || r.kind === 'item'),
    'Form 48 hub shows medallions before any category list');
  const hubCancel = hubRows.find((r) => r.kind === 'cancel' && r.panel === 'ExtraCancel');
  assert.ok(hubCancel);
  assert.deepEqual(hubCancel.rect, { x: 830, y: 0, w: 130, h: 130 });
  assert.ok(hubRows.every((r) => !String(r.label ?? '').includes('Spr 30') && r.unread !== 1));

  const keys = ['ending', 'achievement', 'artwork', 'soundtrack'];
  for (let i = 0; i < medallions.length; i += 1) {
    const out = rop5ExtraActivate(view, medallions[i]);
    assert.equal(out.view.hub, false);
    assert.equal(out.view.formId, ROP5_EXTRA_FIRST_PAGE_FORM + i);
    assert.equal(out.view.menu, keys[i]);
    assert.ok(out.fx.some((fx) => fx.type === 'extra-category' && fx.category === i));
    assert.ok(out.fx.some((fx) => fx.type === 'extra-page-open' && fx.formId === ROP5_EXTRA_FIRST_PAGE_FORM + i));
    const pageRows = rop5ExtraRows(out.view, 960, 640);
    assert.ok(pageRows.every((r) => r.kind !== 'medallion' && r.kind !== 'tab'));
    assert.ok(pageRows.some((r) => r.kind === 'cancel' && r.panel === 'ExtraCancel'));
  }
  const endingView = rop5ExtraActivate(view, medallions[0]).view;
  const endingRows = rop5ExtraRows(endingView, 960, 640);
  assert.ok(endingRows.some((r) => r.kind === 'item' && r.label === '엔딩0'));
  const endingItems = endingRows.filter((r) => r.kind === 'item');
  assert.ok(endingItems.every((r) => r.unread === 0));
  assert.ok(endingRows.every((r) => !String(r.label ?? '').includes('Spr 30') && r.unread !== 1));

  const forms = makeForms(tables);
  const router = createRoP5FormRouter({
    forms, surface: { width: 960, height: 640 }, extra: state,
  });
  assert.equal(router.open('extra').opened, true);
  assert.equal(router.vmViewOf('extra').hub, true);
  assert.equal(router.vmViewOf('extra').formId, ROP5_EXTRA_HUB_FORM);
  assert.ok(router.rowsOf('extra').some((r) => r.kind === 'medallion' && r.panel === 'EndingBtn'));
  tap(router, rowOf(router, 'extra', 'EndingBtn').rect);
  for (let i = 0; i < ROP5_EXTRA_CLOSE_TICKS - 1; i += 1) router.tick();
  assert.equal(router.vmViewOf('extra').hub, true, 'hub close transition still running one tick before the sub-form opens');
  router.tick();
  assert.equal(router.vmViewOf('extra').hub, false);
  assert.equal(router.vmViewOf('extra').formId, ROP5_EXTRA_FIRST_PAGE_FORM);
  assert.ok(router.rowsOf('extra').some((r) => r.kind === 'item' && r.title === '엔딩0'));
  const locked = router.rowsOf('extra').find((r) => r.kind === 'item' && !r.unlocked);
  assert.ok(locked);
  tap(router, locked.hitRect ?? locked.rect);
  assert.ok(router.logOf().some((e) => e.fx === 'refusal' && e.reason === 'rop5-extra-item-locked'));
  tap(router, rowOf(router, 'extra', 'ExtraCancel').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['extra']);
  assert.equal(router.vmViewOf('extra').hub, true);
  tap(router, rowOf(router, 'extra', 'ExtraCancel').rect);
  assert.deepEqual(router.stackOf(), []);
});

test('P5-UI-16 Extra opened from the RouteMap returns there on Escape and Back', () => {
  const tables = makeTables();
  const state = buildRoP5ExtraState(tables, {
    [ROP5_EXTRA_CATEGORY.ENDING]: [0, 1],
    [ROP5_EXTRA_CATEGORY.ACHIEVEMENT]: [0],
    [ROP5_EXTRA_CATEGORY.ARTWORK]: [],
    [ROP5_EXTRA_CATEGORY.SOUNDTRACK]: [0],
  });
  const router = createRoP5FormRouter({
    forms: makeForms(tables), route: makeRoute(), surface: DESIGN_SURFACE, extra: state,
  });
  assert.equal(router.open('extra', { origin: 'route' }).opened, true);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['extra'], 'the route frame is already closed');
  assert.equal(router.escape().action, 'cancel');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'Escape re-opens the RouteMap, not a black screen');

  router.close();
  assert.equal(router.open('extra', { origin: 'route' }).opened, true);
  tap(router, rowOf(router, 'extra', 'ExtraCancel').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'the Back/Cancel tap re-opens the RouteMap');
});

/* ------------------------------ P5-UI-18 ------------------------------ */

test('P5-UI-18 StoryBut type 9 opens with the real SET_39 row 135 string', () => {
  const tables = makeTables();
  const forms = makeForms(tables);
  const router = createRoP5FormRouter({ forms, tables, surface: { width: 960, height: 640 } });
  router.open('gameMenu');
  tap(router, rowOf(router, 'gameMenu', 'StoryBut').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu', 'popup']);
  assert.equal(router.frameInfoOf('popup').popupType, 9);
  assert.equal(
    router.frameInfoOf('popup').popupText,
    '최근 저장된 시점으로 돌아갑니다.\n정말 돌아가시겠습니까?',
  );
  assert.equal(ROP5_STORY_CONFIRM_TEXT_ROW, 135);
  tap(router, rowOf(router, 'popup', 'RightButton').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu']);
});

/* ------------------------------ P5-UI-24 ------------------------------ */

test('P5-UI-24 SystemMenu/GameMenu labels and offline help/RouteMap notices', () => {
  const tables = makeTables();
  const forms = makeForms(tables);
  const router = createRoP5FormRouter({ forms, tables, route: makeRoute(), surface: { width: 960, height: 640 } });
  router.open('gameMenu');
  assert.equal(rowOf(router, 'gameMenu', 'CollBut').label, '컬렉션');
  router.close();
  router.open('menu');
  assert.equal(rowOf(router, 'menu', 'HelpBtn').label, '도움말');
  tap(router, rowOf(router, 'menu', 'HelpBtn').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu', 'popup']);
  assert.match(router.frameInfoOf('popup').popupText, /오프라인 모드에서는 도움말 웹뷰/);
  tap(router, rowOf(router, 'popup', 'AllTouch').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu']);

  router.close();
  router.open('route');
  tap(router, rowOf(router, 'route', 'GiftBoxBtn').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route', 'popup']);
  assert.match(router.frameInfoOf('popup').popupText, /오프라인 모드에서는 우편함/);
  tap(router, rowOf(router, 'popup', 'AllTouch').rect);
  router.close();
  router.open('route');
  tap(router, rowOf(router, 'route', 'FilmBuyBtn').rect);
  assert.match(router.frameInfoOf('popup').popupText, /필름 상점/);
});

/* ------------------------------ P5-UI-26 ------------------------------ */

test('P5-UI-26 F15 is noted as cBaseFormCommonInfo and option state exposes paint labels', () => {
  assert.equal(ROP5_FORM_COMMON_INFO, 15);
  const state = createOptionState({ vol: { bg: 50 }, push: 1 });
  assert.equal(optionRowLabel(state, 'Sound_Line1_RBtn'), '배경음 50% +');
  assert.equal(optionRowLabel(state, 'Touch_LogoutBtn'), '로그아웃');
});

test('Form 49 ExtraEnding item taps emit ui_sound 98 (unlocked and locked)', () => {
  const tables = makeTables();
  const state = buildRoP5ExtraState(tables, {
    [ROP5_EXTRA_CATEGORY.ENDING]: [0],
    [ROP5_EXTRA_CATEGORY.ACHIEVEMENT]: [],
    [ROP5_EXTRA_CATEGORY.ARTWORK]: [],
    [ROP5_EXTRA_CATEGORY.SOUNDTRACK]: [],
  });
  const sounds = [];
  const router = createRoP5FormRouter({
    forms: makeForms(tables),
    surface: { width: 960, height: 640 },
    extra: state,
    audio: { playUiSound: (id) => { sounds.push(id); } },
  });
  assert.equal(router.open('extra').opened, true);
  tap(router, rowOf(router, 'extra', 'EndingBtn').rect);
  for (let i = 0; i < ROP5_EXTRA_CLOSE_TICKS; i += 1) router.tick();
  sounds.length = 0;

  const unlocked = router.rowsOf('extra').find((r) => r.kind === 'item' && r.unlocked);
  assert.ok(unlocked, 'Ending row 0 is unlocked');
  tap(router, unlocked.hitRect ?? unlocked.rect);
  assert.deepEqual(sounds, [98], 'unlocked Ending tap emits ui_sound 98');
  assert.equal(router.vmViewOf('extra').selected, unlocked.id);

  const locked = router.rowsOf('extra').find((r) => r.kind === 'item' && !r.unlocked);
  assert.ok(locked, 'locked Ending row present');
  tap(router, locked.hitRect ?? locked.rect);
  assert.deepEqual(sounds, [98, 98], 'locked Ending tap also emits ui_sound 98');
  assert.ok(router.logOf().some((e) => e.fx === 'refusal' && e.reason === 'rop5-extra-item-locked'));
});

test('Form 15 collection detail exposes 1-based subfolder itemIndex, itemTotal, and categoryLabel', () => {
  const tables = makeTables();
  const collection = buildRoP5CollectionState(tables, {
    [ROP5_COLLECTION_CATEGORY.CHARACTER]: [],
    [ROP5_COLLECTION_CATEGORY.CASEFILE]: [],
    [ROP5_COLLECTION_CATEGORY.LOCATION]: [],
    [ROP5_COLLECTION_CATEGORY.MISCELLANY]: [0, 1],
  });
  const router = createRoP5FormRouter({
    forms: makeForms(tables),
    surface: { width: 960, height: 640 },
    collection,
  });
  assert.equal(router.open('collection').opened, true);
  const miscTab = router.rowsOf('collection').find((r) => r.panel === 'CategoryTab_3');
  assert.ok(miscTab);
  tap(router, miscTab.rect);
  for (let i = 0; i < ROP5_COLLECTION_TAB_CLOSE_TICKS; i += 1) router.tick();
  const firstItem = router.rowsOf('collection').find((r) => r.kind === 'item' && r.unlocked);
  assert.ok(firstItem);
  tap(router, firstItem.rect);
  const detailView = router.collectionViewOf();
  assert.equal(detailView.tab, 'detail');
  assert.equal(detailView.categoryLabel, '문화');
  assert.equal(detailView.itemIndex, 1);
  assert.equal(detailView.itemTotal, 7);
});
