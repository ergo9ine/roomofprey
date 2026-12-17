/**
 * Room of Prey 5 — form-paint / popup UI regressions.
 *
 * Covers the structural fixes for:
 *   P5-UI-01  hydrated native menu sprites + localized fallback labels
 *   P5-UI-04  native Form 59 modal card / centred YES-NO rest rects
 *   P5-UI-11  pressed-panel highlight (btn.pressed and frame.pressedPanel)
 *   P5-UI-17  offline card below the header + Korean notices
 *   P5-UI-18  Form 08 save/story dialog card, OK button, no parent-header bleed
 *   P5-UI-21  F29 acquisition banner clamped at x >= 16 + styled skip prompt
 *   P5-UI-22  ExtraPop whitespace wrapping with live metrics/stroke padding
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ROP5_EXTRAPOP_TEXT_WIDTH,
  ROP5_FORM_HYDRATION,
  buildRop5FormPaintPlan,
  paintRoP5ExtraPop,
  paintRoP5RouterStack,
  rop5ButtonIsPressed,
  rop5WrapExtraPopLines,
} from '../../../src/packs/rop5/render/form-paint.js';
import {
  ROP5_INFO_POPUP_MARGIN,
  rop5InfoPopupBanner,
} from '../../../src/packs/rop5/ui/item-info-popup.js';
import { createRoP5ExtraPop } from '../../../src/packs/rop5/ui/extra-unlock-popup.js';

const SURFACE = Object.freeze({ width: 960, height: 640 });

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const texts = [];
  const draws = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    setTransform() {},
    drawImage(...args) {
      draws.push(args);
    },
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text, x, y, style: this.fillStyle });
    },
    strokeText() {},
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
  };
  return { ctx, fills, strokes, texts, draws };
}

function hiddenSprite(setNo, dataIdx, rect = {}) {
  return {
    kind: 3,
    idWord: 0x8001,
    x: rect.x ?? 0,
    y: rect.y ?? 0,
    w: rect.w ?? 100,
    h: rect.h ?? 100,
    children: [],
    tail: { spriteSetId: setNo, spriteIndex: dataIdx },
  };
}

function container(children, hidden = true) {
  return {
    kind: 8,
    idWord: hidden ? 0x8001 : 0x0001,
    x: 0,
    y: 0,
    w: 960,
    h: 640,
    children,
    tail: { UNKNOWN_HEAD_S8: 0x11, UNKNOWN_HEAD_U16B: 0, UNKNOWN_HEAD_U16C: 0 },
  };
}

function syntheticForm(formId, children) {
  return { formId, header: { w: 960, h: 640 }, children };
}

function fakeRouter({
  stack = [],
  forms = {},
  rows = {},
  views = {},
  infos = {},
  popup = null,
  pressedPanel = null,
  option = null,
} = {}) {
  return {
    stackOf: () => stack.map((frame) => ({ ...frame })),
    formOf: (formId) => forms[formId] ?? null,
    rowsOf: (screen) => rows[screen] ?? [],
    vmViewOf: (screen) => views[screen] ?? null,
    frameInfoOf: (screen) => infos[screen] ?? null,
    popupStateOf: () => popup,
    pressedPanelOf: () => pressedPanel,
    optionStateOf: () => option,
  };
}

const set39Tables = (text) => {
  const pool = new TextEncoder().encode(`${text}\0`);
  const rows = new Uint8Array(300 * 4);
  new DataView(rows.buffer).setUint32(135 * 4, 0, true);
  return { pool, sheets: { SET_39: { count: 300, stride: 4, rows } } };
};

/* ------------------------------- P5-UI-23 ------------------------------- */

test('P5-UI-23: route nodes clip to the viewport while perimeter controls still paint', () => {
  const form = syntheticForm(43, [
    container([hiddenSprite(470, 0, { w: 960, h: 640 })], false),
  ]);
  const rows = {
    route: [
      {
        kind: 'route-node', panel: 'RouteNode#0', chapter: 0,
        rect: { x: 140, y: 120, w: 36, h: 84 },
        contentX: 784, tileW: 120, label: 'EP.1',
      },
      { panel: 'OptionBtn', rect: { x: 0, y: 126, w: 132, h: 79 } },
    ],
  };
  const router = fakeRouter({
    stack: [{ screen: 'route', formId: 43 }],
    forms: { 43: form },
    rows,
    pressedPanel: 'RouteNode#0',
  });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.ok(frame.spriteOps.length > 0, 'hydrated native art is present');
  // Native corridor: left rail 148 + top 62, 812x448 viewport (no right rail).
  assert.deepEqual(frame.routeViewport, { x: 148, y: 62, w: 812, h: 448 });
  const node = frame.buttons.find((button) => button.panel === 'RouteNode#0');
  assert.equal(node.role, 'route-node');
  assert.deepEqual(node.paintRect, { x: 784, y: 120, w: 120, h: 84 }, 'paint keeps the full uniform card width');
  assert.equal(node.rect.w, 36, 'the clipped hit rect is unchanged');
  assert.equal(node.chapter, 0, 'route-node timeline fields survive into the plan button');

  const { ctx, fills, texts } = recordingCtx();
  paintRoP5RouterStack(ctx, router, null, { surface: SURFACE });
  // Wave 2: `paintRoP5RouteMap` owns the page — no wireframe plates at all;
  // the pressed emblem swap + node texts still paint (headless text path).
  assert.ok(!fills.some((fill) => fill.style === 'rgba(44, 91, 145, 0.98)'), 'no pressed wireframe plate');
  assert.ok(!fills.some((fill) => fill.style === 'rgba(22, 34, 54, 0.9)'), 'no perimeter wireframe plate');
  assert.ok(texts.some((entry) => entry.text === 'EP.1'), 'dynamic chapter label is painted');
  assert.equal(node.pressed, true, 'pressed state rides the plan button for the emblem swap');

  const idle = fakeRouter({ stack: [{ screen: 'route', formId: 43 }], forms: { 43: form }, rows });
  const idleCtx = recordingCtx();
  paintRoP5RouterStack(idleCtx.ctx, idle, null, { surface: SURFACE });
  assert.ok(!idleCtx.fills.some((fill) => fill.style === 'rgba(22, 34, 54, 0.9)'), 'idle page keeps zero wireframe plates');
  assert.ok(idleCtx.texts.some((entry) => entry.text === 'EP.1'), 'idle route nodes keep their texts');
});

test('P5-UI-23: collection plates paint instead of vanishing under the native background', () => {
  const form = syntheticForm(12, [
    container([hiddenSprite(17, 23, { w: 1600, h: 1200 })], false),
  ]);
  const rows = {
    collection: [
      { panel: 'CategoryTab_0', label: '인물', rect: { x: 0, y: 56, w: 240, h: 44 } },
      {
        panel: 'CollectionItem_0', label: '양태일', title: '양태일', unlocked: true,
        description: '양태일은 회색도시 형사다', rect: { x: 24, y: 120, w: 300, h: 300 },
      },
      { panel: 'CollectionCancel', label: '닫기', rect: { x: 320, y: 552, w: 320, h: 56 } },
    ],
  };
  const router = fakeRouter({ stack: [{ screen: 'collection', formId: 12 }], forms: { 12: form }, rows });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.ok(frame.spriteOps.length > 0, 'native collection background is hydrated');
  const { ctx, fills, texts } = recordingCtx();
  paintRoP5RouterStack(ctx, router, null, { surface: SURFACE });
  assert.ok(!fills.some((fill) => fill.style === 'rgba(22, 34, 54, 0.9)'), 'zero navy wireframe fills');
  assert.ok(!texts.some((entry) => entry.text === '컬렉션' && entry.y === 25), 'no fake 컬렉션 header bar at y=25');
  assert.ok(texts.some((entry) => entry.text === '인물'), 'category tab copy painted');
  assert.ok(texts.some((entry) => entry.text === '양태일'), 'unlocked item copy painted');
  assert.ok(texts.some((entry) => entry.text === '닫기'), 'cancel copy painted');
});

test('P5-UI-23: hydrated Extra icons stay unobscured while the native close X suppresses duplicate labels', () => {
  const form = syntheticForm(48, [
    container([
      hiddenSprite(470, 0, { w: 1280, h: 800 }),
      hiddenSprite(465, 3, { w: 120, h: 120 }),
      hiddenSprite(22, 23, { x: 851, y: 0, w: 130, h: 130 }),
    ], false),
  ]);
  const rows = {
    extra: [
      {
        kind: 'tab', panel: 'ExtraTab_0', id: 0, active: true, label: '엔딩 0/55',
        unlockedCount: 0, totalCount: 55, rect: { x: 0, y: 56, w: 240, h: 44 },
      },
      {
        kind: 'item', panel: 'ExtraItem_0', id: 0, unlocked: true, title: '엔딩 A', label: '엔딩 A',
        description: '엔딩 설명', rect: { x: 0, y: 120, w: 960, h: 80 },
      },
      { kind: 'cancel', panel: 'ExtraCancel', label: '닫기', rect: { x: 320, y: 552, w: 320, h: 56 } },
      { kind: 'next', panel: 'ExtraNext', label: '다음', rect: { x: 640, y: 552, w: 320, h: 56 } },
    ],
  };
  const router = fakeRouter({ stack: [{ screen: 'extra', formId: 48 }], forms: { 48: form }, rows });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.equal(frame.offline, false);
  assert.ok(frame.spriteOps.length > 0, 'extra native banner/cards are hydrated');
  assert.ok(frame.spriteOps.some((op) => op.sprite.setNo === 470 && op.sprite.dataIdx === 0),
    'hydrated Extra background op present');
  assert.ok(frame.spriteOps.some((op) => op.sprite.setNo === 465 && op.sprite.dataIdx === 3),
    'hydrated Extra medallion op present');
  assert.ok(frame.spriteOps.some((op) => op.sprite.setNo === 22 && op.sprite.dataIdx === 23),
    'hydrated Extra close X op present');

  const headless = recordingCtx();
  paintRoP5RouterStack(headless.ctx, router, null, { surface: SURFACE });
  assert.ok(!headless.fills.some((fill) => fill.style === 'rgba(22, 34, 54, 0.9)'), 'zero navy wireframe fills');
  assert.ok(!headless.fills.some((fill) => fill.x === 0 && fill.y === 0 && fill.w === 960 && fill.h === 50),
    'no fake 50px header bar');
  // Form 48 hub paints native SET_465 baked art only: no synthetic tab/item
  // copy is painted over it (counters need SET_507 images; progress remains).
  assert.ok(!headless.texts.some((entry) => entry.text === '엔딩 0/55'),
    'no synthetic tab copy over baked SET_465 art');
  assert.ok(!headless.texts.some((entry) => entry.text === '엔딩 A'),
    'no synthetic item title over baked SET_465 art');
  assert.ok(headless.texts.some((entry) => typeof entry.text === 'string' && entry.text.includes('엑스트라 달성도')),
    'hub progress text paints');

  const live = recordingCtx();
  const parsedSet = () => ({
    frames: Array.from({ length: 64 }, (_, d) => ({
      parts: [{ image: d, dx: 0, dy: 0, link: 0, flip: 0 }],
      linkIdx: 0,
    })),
    links: [{ flags: 0 }],
    spriteDatas: Array.from({ length: 64 }, (_, d) => ({
      cuts: [{ frame: d, dx: 0, dy: 0, link: 0 }],
    })),
    datas: null,
  });
  const liveAssets = {
    spriteSet: () => parsedSet(),
    spriteImage: (setNo, image) => ({ tag: `set${setNo}:${image}`, width: 8, height: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    // Hub counters are SET_507 digit/slash images (507:13 digits, 507:14 slash).
    imageAt: (setNo, idx) => ({ drawable: { tag: `img${setNo}:${idx}`, width: 80, height: 20 }, w: 80, h: 20 }),
    measure: () => 8,
  };
  paintRoP5RouterStack(live.ctx, router, liveAssets, { surface: SURFACE });
  const tags = live.draws.map((args) => args[0]?.tag);
  assert.ok(tags.includes('set22:23'), 'native Extra close X SET_22:23 paints');
  assert.ok(tags.includes('set465:3'), 'native SET_465 medallion paints unobstructed');
  assert.ok(tags.includes('set465:0'), 'native SET_465 header paints unobstructed');
  assert.ok(tags.includes('set465:43'), 'native SET_465 banner paints unobstructed');
  assert.ok(tags.includes('img507:13'), 'SET_507 counter digits paint');
  assert.ok(tags.includes('img507:14'), 'SET_507 counter slash paints');
  assert.ok(!live.texts.some((entry) => entry.text === '닫기'),
    'native close X suppresses the duplicate Close text overlay');
  assert.ok(!live.texts.some((entry) => entry.text === '엔딩 A'),
    'no synthetic item copy over baked SET_465 art');
  assert.ok(!live.texts.some((entry) => entry.text === '엔딩 0/55'),
    'no synthetic tab copy over baked SET_465 art');
  assert.ok(!live.texts.some((entry) => entry.text === '다음'),
    'no synthetic next label over the Form 48 hub art');
  assert.ok(live.texts.some((entry) => typeof entry.text === 'string' && entry.text.includes('엑스트라 달성도')),
    'hub progress text still paints over live art');
  assert.ok(!live.fills.some((fill) => fill.style === 'rgba(22, 34, 54, 0.9)'), 'live art hides zero wireframe fills');
});


test('P5-UI-23: blank SpriteSet 30 ovals stay off the route corner icons until unread', () => {
  const form = syntheticForm(43, [
    container([
      hiddenSprite(470, 0, { w: 960, h: 640 }),
      { ...hiddenSprite(30, 0, { w: 46, h: 34 }), idWord: 0x0001 },
    ], false),
  ]);
  const router = fakeRouter({ stack: [{ screen: 'route', formId: 43 }], forms: { 43: form } });
  const blank = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.ok(!blank.spriteOps.some((op) => op.sprite.setNo === 30), 'blank unread oval suppressed');
  const unread = buildRop5FormPaintPlan(router, { surface: SURFACE, unreadCount: 3 }).frames[0];
  assert.ok(unread.spriteOps.some((op) => op.sprite.setNo === 30), 'live unread badge keeps its oval');
});

/* ------------------------------- P5-UI-03 ------------------------------- */

test('P5-UI-03: Options drops the summary body and the duplicate bottom-left tab box', () => {
  const rows = {
    options: [
      { kind: 'option-tab', panel: 'OptionTab_GamePlay', label: '▶ 게임플레이', active: true, rect: { x: 0, y: 56, w: 213, h: 44 } },
      { kind: 'option-tab', panel: 'OptionTab_Sound', label: '사운드', active: false, rect: { x: 213, y: 56, w: 213, h: 44 } },
      { panel: 'GamePlay_Line1_LBtn', rect: { x: 448, y: 197, w: 205, h: 60 } },
      { panel: 'GamePlay_Line1_RBtn', rect: { x: 653, y: 197, w: 205, h: 60 } },
      { panel: 'GamePlay_Line2_LBtn', rect: { x: 448, y: 258, w: 205, h: 60 } },
      { panel: 'GamePlay_Line2_RBtn', rect: { x: 653, y: 258, w: 205, h: 60 } },
      { panel: 'SoundBtnA', rect: { x: 24, y: 560, w: 160, h: 52 } },
      { panel: 'CancelBtn', rect: { x: 760, y: 560, w: 160, h: 52 } },
    ],
  };
  const router = fakeRouter({
    stack: [{ screen: 'options', formId: 14 }],
    rows,
    option: { vib: 1, push: 0, bg: 40, eff: 60, voice: 100, vol: { bg: 40, eff: 60, voice: 100 } },
  });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.equal(frame.body, '', 'no BGM/SE/Voice summary through the tab strip');
  assert.ok(!frame.buttons.some((button) => button.panel === 'SoundBtnA'), 'duplicate bottom-left tab box removed');
  assert.deepEqual(frame.optionRows.map((row) => row.title), ['진동', '게임 알림']);
  const activeTab = frame.buttons.find((button) => button.panel === 'OptionTab_GamePlay');
  assert.equal(activeTab.role, 'option-tab');
  assert.equal(activeTab.active, true, 'active tab keeps its filled chip');
  assert.equal(frame.buttons.find((button) => button.panel === 'OptionTab_Sound').active, false);
  const vib = frame.optionRows[0];
  assert.equal(vib.left.label, 'OFF');
  assert.equal(vib.right.label, 'ON');
  assert.notEqual(vib.left.label, vib.right.label, 'left/right never share a duplicate label');
  assert.equal(vib.value, 'ON');
  assert.equal(frame.optionRows[1].value, 'OFF');

  const { ctx, texts, fills } = recordingCtx();
  paintRoP5RouterStack(ctx, router, null, { surface: SURFACE });
  for (const want of ['진동', '게임 알림', 'OFF', 'ON']) {
    assert.ok(texts.some((entry) => entry.text === want), `painted '${want}'`);
  }
  assert.ok(!texts.some((entry) => /BGM\s+\d+%/.test(entry.text)), 'summary line never paints');
  assert.ok(!fills.some((fill) => fill.style === 'rgba(22, 34, 54, 0.9)' && fill.y >= 197 && fill.y <= 318),
    'options rows do not repaint opaque navy plates');
});

test('P5-UI-03: volume rows use distinct -/+ steps around a value badge and bar', () => {
  const rows = {
    options: [
      { kind: 'option-tab', panel: 'OptionTab_Sound', label: '▶ 사운드', active: true, rect: { x: 0, y: 56, w: 213, h: 44 } },
      { panel: 'Sound_Line1_LBtn', rect: { x: 448, y: 232, w: 205, h: 60 } },
      { panel: 'Sound_Line1_RBtn', rect: { x: 653, y: 232, w: 205, h: 60 } },
      { panel: 'Sound_Line2_LBtn', rect: { x: 448, y: 293, w: 205, h: 60 } },
      { panel: 'Sound_Line2_RBtn', rect: { x: 653, y: 293, w: 205, h: 60 } },
      { panel: 'Sound_Line3_LBtn', rect: { x: 448, y: 354, w: 205, h: 60 } },
      { panel: 'Sound_Line3_RBtn', rect: { x: 653, y: 354, w: 205, h: 60 } },
      { panel: 'GamePlayBtnA', rect: { x: 24, y: 560, w: 160, h: 52 } },
    ],
  };
  const router = fakeRouter({
    stack: [{ screen: 'options', formId: 14 }],
    rows,
    option: { vol: { bg: 40, eff: 60, voice: 100 }, bg: 40, eff: 60, voice: 100, vib: 1, push: 1 },
  });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.deepEqual(frame.optionRows.map((row) => row.title), ['배경음', '효과음', '음성']);
  assert.deepEqual(frame.optionRows.map((row) => row.value), ['4', '6', '10']);
  assert.deepEqual(frame.optionRows.map((row) => [row.left.label, row.right.label]),
    [['−', '+'], ['−', '+'], ['−', '+']]);
  assert.deepEqual(frame.optionRows.map((row) => row.ratio), [0.4, 0.6, 1]);
  const { ctx, texts } = recordingCtx();
  paintRoP5RouterStack(ctx, router, null, { surface: SURFACE });
  for (const want of ['배경음', '효과음', '음성', '4', '6', '10', '−', '+']) {
    assert.ok(texts.some((entry) => entry.text === want), `painted '${want}'`);
  }
});

test('P5-UI-03: live assets suppress the fake option tab bar and step labels', () => {
  const rows = {
    options: [
      { kind: 'option-tab', panel: 'OptionTab_GamePlay', label: '▶ 게임플레이', active: true, rect: { x: 0, y: 56, w: 213, h: 44 } },
      { kind: 'option-tab', panel: 'OptionTab_Sound', label: '사운드', active: false, rect: { x: 213, y: 56, w: 213, h: 44 } },
      { panel: 'GamePlay_Line1_LBtn', rect: { x: 448, y: 197, w: 205, h: 60 } },
      { panel: 'GamePlay_Line1_RBtn', rect: { x: 653, y: 197, w: 205, h: 60 } },
      { panel: 'GamePlay_Line2_LBtn', rect: { x: 448, y: 258, w: 205, h: 60 } },
      { panel: 'GamePlay_Line2_RBtn', rect: { x: 653, y: 258, w: 205, h: 60 } },
      { panel: 'CancelBtn', rect: { x: 760, y: 560, w: 160, h: 52 } },
    ],
  };
  const router = fakeRouter({
    stack: [{ screen: 'options', formId: 14 }],
    rows,
    option: { vib: 1, push: 0, bg: 40, eff: 60, voice: 100, vol: { bg: 40, eff: 60, voice: 100 } },
  });
  const datas = Array.from({ length: 512 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }));
  const liveAssets = {
    spriteSet: () => ({
      frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
      links: [{ flags: 0 }],
      spriteDatas: datas,
      datas,
    }),
    spriteImage: (setNo, idx) => ({ setNo, idx }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    measure: () => 8,
  };
  const live = recordingCtx();
  paintRoP5RouterStack(live.ctx, router, liveAssets, { surface: SURFACE });
  assert.ok(!live.fills.some((fill) => fill.y === 56 && fill.h === 44
    && ['rgba(47, 101, 164, 0.94)', 'rgba(16, 27, 44, 0.78)'].includes(fill.style)),
    'live assets paint zero dark option-tab plates');
  for (const unwanted of ['▶ 게임플레이', '사운드', '게임 플레이', '기본값', '끄기', '켜기', '−', '+']) {
    assert.ok(!live.texts.some((entry) => entry.text === unwanted), `live assets suppress '${unwanted}'`);
  }
  for (const want of ['진동', '게임 알림', 'ON', 'OFF']) {
    assert.ok(live.texts.some((entry) => entry.text === want), `live row text '${want}' still painted`);
  }

  const headless = recordingCtx();
  paintRoP5RouterStack(headless.ctx, router, null, { surface: SURFACE });
  assert.ok(headless.fills.some((fill) => fill.y === 56 && fill.h === 44
    && ['rgba(47, 101, 164, 0.94)', 'rgba(16, 27, 44, 0.78)'].includes(fill.style)),
    'headless keeps the option-tab plate');
  for (const want of ['▶ 게임플레이', 'OFF', 'ON']) {
    assert.ok(headless.texts.some((entry) => entry.text === want), `headless keeps '${want}'`);
  }
});

test('P5-UI-03: GameMenu with empty subGoals never duplicates mainGoal into SubGoalText', () => {
  const router = fakeRouter({ stack: [{ screen: 'gameMenu', formId: 4 }] });
  const meta = { mainGoal: '탑형 남자를 찾아라', subGoals: [], location: '회색도시 — 사건 현장' };
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE, gameMenuMeta: meta }).frames[0];
  assert.equal(frame.gameMenuMeta.mainGoal, '탑형 남자를 찾아라');
  assert.deepEqual(frame.gameMenuMeta.subGoals, [], 'empty subGoals stay empty (no mainGoal fallback)');
  const { ctx, texts } = recordingCtx();
  paintRoP5RouterStack(ctx, router, null, { surface: SURFACE, gameMenuMeta: meta });
  assert.equal(texts.filter((entry) => entry.text === '탑형 남자를 찾아라').length, 1,
    'mainGoal paints once (MainGoalText only, never duplicated into SubGoalText)');
});

/* ------------------------------- P5-UI-01 ------------------------------- */

test('P5-UI-01: every live menu form has a canonical hydration bank', () => {
  for (const formId of [4, 8, 12, 13, 14, 29, 43, 48, 59, 62, 63, 64]) {
    const bank = ROP5_FORM_HYDRATION[formId];
    assert.ok(bank, `form ${formId} hydration bank exists`);
    // Wave 2 canonical banks: 28/29 carry sprites only (no panel list).
    assert.ok(Array.isArray(bank.panels), `form ${formId} names native panels`);
    assert.ok(Array.isArray(bank.sprites) && bank.sprites.length > 0, `form ${formId} reveals native sprite cuts`);
  }
});

test('P5-UI-01: ancestor 0x8000 no longer prunes hydrated native form sprites', () => {
  const form = syntheticForm(13, [
    container([
      hiddenSprite(21, 23, { w: 1280, h: 800 }),
      hiddenSprite(18, 16, { w: 140, h: 140 }),
      hiddenSprite(18, 26, { w: 140, h: 140 }),
    ]),
  ]);
  const router = fakeRouter({ stack: [{ screen: 'menu', formId: 13 }], forms: { 13: form } });
  const plan = buildRop5FormPaintPlan(router, { surface: SURFACE });
  const ops = plan.frames[0].spriteOps;
  assert.ok(ops.some((op) => op.sprite.setNo === 21 && op.sprite.dataIdx === 23), 'hydrated background sprite');
  assert.ok(ops.some((op) => op.sprite.setNo === 18 && op.sprite.dataIdx === 16), 'hydrated card sprite');
  assert.ok(ops.some((op) => op.sprite.setNo === 18 && op.sprite.dataIdx === 26), 'hydrated second card sprite');
  assert.ok(ops.every((op) => op.role !== 'form-sprite' || op.sprite.setNo !== 999), 'no unrelated bank leak');
});

test('P5-UI-01: non-hydrated forms keep their authored hidden subtrees hidden', () => {
  const form = syntheticForm(77, [
    container([hiddenSprite(999, 1)], true),
    container([{ ...hiddenSprite(998, 2), idWord: 0x0001 }], false),
  ]);
  const router = fakeRouter({ stack: [{ screen: 'unknown', formId: 77 }], forms: { 77: form } });
  const plan = buildRop5FormPaintPlan(router, { surface: SURFACE });
  assert.deepEqual(plan.frames[0].spriteOps.map((op) => op.sprite.setNo), [998]);
});

test('P5-UI-01: Form 4 GameMenu hydrates all four radial buttons and labels', () => {
  const specs = ROP5_FORM_HYDRATION[4].sprites;
  for (const data of [3, 7, 11, 15, 19, 22, 25, 28]) {
    assert.ok(specs.some((s) => s.set === 4 && s.data === data), `Form 4 hydrates 4:${data}`);
  }
  const form = syntheticForm(4, [
    container([
      hiddenSprite(4, 0, { w: 340, h: 341 }),
      hiddenSprite(4, 3, { w: 116, h: 115 }),
      hiddenSprite(4, 19, { w: 133, h: 91 }),
      hiddenSprite(4, 7, { w: 116, h: 115 }),
      hiddenSprite(4, 22, { w: 138, h: 66 }),
      hiddenSprite(4, 11, { w: 116, h: 115 }),
      hiddenSprite(4, 25, { w: 213, h: 128 }),
      hiddenSprite(4, 15, { w: 116, h: 115 }),
      hiddenSprite(4, 28, { w: 125, h: 107 }),
      hiddenSprite(30, 0, { w: 46, h: 34 }),
    ]),
  ]);
  const router = fakeRouter({ stack: [{ screen: 'gameMenu', formId: 4 }], forms: { 4: form } });
  const ops = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0].spriteOps;
  for (const data of [3, 7, 11, 15, 19, 22, 25, 28]) {
    assert.ok(ops.some((op) => op.sprite.setNo === 4 && op.sprite.dataIdx === data), `plan emits 4:${data}`);
  }
  assert.ok(!ops.some((op) => op.sprite.setNo === 30), 'unread badge oval stays hidden when count=0');
});

test('P5-UI-01: fallback button labels are localized, never raw ASCII slugs', () => {
  const rows = {
    menu: [
      { panel: 'HelpBtn', rect: { x: 10, y: 10, w: 120, h: 48 } },
      { panel: 'CollBut', rect: { x: 10, y: 70, w: 120, h: 48 } },
      { panel: 'MysteryWireframe', rect: { x: 10, y: 130, w: 120, h: 48 } },
    ],
  };
  const router = fakeRouter({ stack: [{ screen: 'menu', formId: 13 }], rows });
  const buttons = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0].buttons;
  assert.deepEqual(buttons.map((button) => button.label), ['도움말', '컬렉션', '시스템 메뉴']);
  for (const button of buttons) assert.doesNotMatch(button.label, /^[A-Za-z][A-Za-z0-9_]*$/);
});

/* ------------------------------- P5-UI-11 ------------------------------- */

test('P5-UI-11: pressed state is read from btn.pressed and frame.pressedPanel', () => {
  assert.equal(rop5ButtonIsPressed({ panel: 'HelpBtn', pressed: true }, null), true);
  assert.equal(rop5ButtonIsPressed({ panel: 'HelpBtn' }, { pressedPanel: 'HelpBtn' }), true);
  assert.equal(rop5ButtonIsPressed({ panel: 'HelpBtn' }, { pressedPanel: 'OptionBtn' }), false);
  assert.equal(rop5ButtonIsPressed(null, { pressedPanel: 'HelpBtn' }), false);
});

test('P5-UI-11: router pressed panel repaints the button with a clear highlight', () => {
  const rows = {
    menu: [{ panel: 'HelpBtn', rect: { x: 100, y: 220, w: 140, h: 60 } }],
  };
  const router = fakeRouter({
    stack: [{ screen: 'menu', formId: 13 }],
    rows,
    pressedPanel: 'HelpBtn',
  });
  const plan = buildRop5FormPaintPlan(router, { surface: SURFACE });
  assert.equal(plan.frames[0].pressedPanel, 'HelpBtn');
  assert.equal(plan.frames[0].buttons[0].pressed, true);

  const frameRouter = fakeRouter({
    stack: [{ screen: 'menu', formId: 13, pressedPanel: 'HelpBtn' }],
    rows,
  });
  const framePlan = buildRop5FormPaintPlan(frameRouter, { surface: SURFACE });
  assert.equal(framePlan.frames[0].pressedPanel, 'HelpBtn');
  assert.equal(framePlan.frames[0].buttons[0].pressed, true);

  const { ctx, fills, strokes } = recordingCtx();
  paintRoP5RouterStack(ctx, router, null, { surface: SURFACE });
  assert.ok(fills.some((fill) => fill.style === 'rgba(44, 91, 145, 0.98)'), 'pressed fill');
  assert.ok(fills.some((fill) => fill.style === 'rgba(255, 224, 138, 0.24)'), 'pressed inset highlight');
  assert.ok(strokes.some((stroke) => stroke.style === '#ffe6a3' && stroke.lineWidth === 3), 'pressed border');
});

/* --------------------------- P5-UI-04/P5-UI-18 -------------------------- */

test('P5-UI-04: Form 59 confirm uses the native dialog card and centred YES/NO rects', () => {
  const rows = {
    confirm: [
      { panel: 'pnlTouch_CloseBtn', kind: 'button', rect: { x: 920, y: 0, w: 40, h: 40 } },
      { panel: 'pnlTouch_LeftBtn', kind: 'yes', rect: { x: 0, y: 576, w: 480, h: 64 } },
      { panel: 'pnlTouch_RightBtn', kind: 'no', rect: { x: 480, y: 576, w: 480, h: 64 } },
    ],
  };
  const router = fakeRouter({
    stack: [{ screen: 'confirm', formId: 59 }],
    rows,
    views: { confirm: { text: '기본 설정으로 되돌리겠습니까?', labels: { yes: '예', no: '아니오' } } },
  });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.equal(frame.modal, true);
  assert.ok(frame.card.y >= 64, 'dialog card clears the parent header');
  assert.deepEqual(frame.card, { x: 251, y: 116, w: 457, h: 391 });
  const byPanel = Object.fromEntries(frame.buttons.map((button) => [button.panel, button]));
  assert.deepEqual(byPanel.pnlTouch_LeftBtn.rect, { x: 247, y: 380, w: 230, h: 109 });
  assert.deepEqual(byPanel.pnlTouch_RightBtn.rect, { x: 477, y: 380, w: 230, h: 109 });
  assert.equal(byPanel.pnlTouch_LeftBtn.label, '예');
  assert.equal(byPanel.pnlTouch_RightBtn.label, '아니오');
});

test('P5-UI-18: SavePopup type 0 dims the parent, paints the Form 8 band and uses AllTouch with no OK', () => {
  const router = fakeRouter({
    stack: [
      { screen: 'gameMenu', formId: 4 },
      { screen: 'popup', formId: 8 },
    ],
    rows: {
      popup: [{ panel: 'AllTouch', kind: 'alltouch', rect: { x: 0, y: 0, w: 960, h: 640 } }],
    },
    infos: { gameMenu: { offlineForm: false }, popup: { popupType: 0, offlineForm: false } },
    popup: { type: 0, mode: 2 },
  });
  const plan = buildRop5FormPaintPlan(router, { surface: SURFACE });
  assert.equal(plan.frames.length, 2);
  assert.equal(plan.modalTop, 1);
  const popup = plan.frames[1];
  assert.equal(popup.modal, true);
  assert.equal(popup.body, '게임 저장이 완료되었습니다.');
  assert.deepEqual(popup.buttons, [], 'type 0 uses AllTouch only; no synthetic OkBtn button');
  assert.ok(!popup.buttons.some((button) => button.panel === 'OkBtn'), 'no OkBtn on save popup');

  const { ctx, fills, texts } = recordingCtx();
  paintRoP5RouterStack(ctx, router, null, { surface: SURFACE });
  // Native Form 8 FillFullAlphaRect(0, 0, 0, 80): #000000 at effective
  // alpha 204/255 (0.8) — ctx.globalAlpha * fillStyle alpha, not a tinted rgba.
  const fillStyleAlpha = (style) => {
    const match = /rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)/.exec(String(style ?? ''));
    return match ? Number(match[1]) : 1;
  };
  assert.ok(
    fills.some((fill) => fill.x === 0 && fill.y === 0 && fill.w === 960 && fill.h === 640
      && (fill.style === '#000000' || fill.style === 'rgba(0, 0, 0, 0.8)')
      && Math.abs((fill.alpha ?? 1) * fillStyleAlpha(fill.style) - 204 / 255) < 0.02),
    'dimmed backdrop: #000000 full-screen at effective alpha 204/255',
  );
  assert.ok(fills.some((fill) => fill.x === -159 && fill.y === 152 && fill.w === 1280 && fill.h === 276),
    'headless Form 8 fallback band');
  assert.ok(texts.some((entry) => entry.text === '게임 저장이 완료되었습니다.'), 'notice inside the band');
  assert.ok(!texts.some((entry) => entry.text === '확인'), 'no synthetic OK label on type 0');
  assert.ok(!texts.some((entry) => entry.text === '게임 메뉴'), 'parent header suppressed under the modal');
});

test('P5-UI-18: story confirm resolves SET_39 row 135 and never uses the fallback line', () => {
  const line = '최근 저장된 시점으로 돌아갑니다.\n정말 돌아가시겠습니까?';
  const router = fakeRouter({
    stack: [{ screen: 'popup', formId: 8 }],
    infos: { popup: { popupType: 9, offlineForm: false } },
    popup: { type: 9, mode: 2 },
  });
  const plan = buildRop5FormPaintPlan(router, { surface: SURFACE, tables: set39Tables(line) });
  assert.equal(plan.frames[0].body, line);
  assert.notEqual(plan.frames[0].body, '계속하려면 터치하세요.');
});

test('P5-UI-18: F08 modal painting reaches the native banner sprite bank', () => {
  const form = syntheticForm(8, [container([hiddenSprite(27, 7, { w: 136, h: 106 })], false)]);
  const spriteSetNos = [];
  const assets = {
    spriteSet: (setNo) => {
      spriteSetNos.push(setNo);
      return null;
    },
  };
  const router = fakeRouter({
    stack: [{ screen: 'popup', formId: 8 }],
    forms: { 8: form },
    infos: { popup: { popupType: 0, offlineForm: false } },
    popup: { type: 0, mode: 2 },
  });
  const { ctx } = recordingCtx();
  paintRoP5RouterStack(ctx, router, assets, { surface: SURFACE });
  // Wave 2: the native modal painter owns Form 8 (27 banner bank included);
  // a null sprite set still falls back to the drawn card + texts.
  assert.ok(spriteSetNos.includes(27), 'F08 native banner set 27 reaches the painter');
});

/* ------------------------------- P5-UI-17 ------------------------------- */

test('P5-UI-17: offline cards start below the header and use Korean notices', () => {
  const router = fakeRouter({
    stack: [{ screen: 'extra', formId: 48 }],
    infos: { extra: { offlineForm: true, notice: 'offline-extra-menu' } },
    rows: {
      extra: [
        { panel: 'pnlCard', rect: { x: 24, y: 24, w: 912, h: 592 } },
        { panel: 'CancelBtn', rect: { x: 756, y: 560, w: 180, h: 56 } },
      ],
    },
  });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.equal(frame.offline, true);
  assert.ok(frame.card.y >= 64, `card y=${frame.card.y} clears the header`);
  assert.equal(frame.card.y, 64);
  assert.match(frame.body, /오프라인/);
  assert.doesNotMatch(frame.body, /offline-/);
  assert.deepEqual(frame.buttons.map((button) => [button.panel, button.label]), [['CancelBtn', '닫기']]);

  const { ctx, texts } = recordingCtx();
  paintRoP5RouterStack(ctx, router, null, { surface: SURFACE });
  // Wave 2: the fake 50px header bar is suppressed on native-art screens.
  assert.ok(!texts.some((entry) => entry.text === '엑스트라'), 'no fake header title on extra');
  assert.ok(texts.some((entry) => entry.text.includes('오프라인 모드')), 'localized notice drawn');
  assert.ok(!texts.some((entry) => entry.text.includes('pnlCard')), 'no pnlCard slug');
  assert.ok(!texts.some((entry) => entry.text.includes('offline-')), 'no offline-* slug');
});

/* ------------------------------- P5-UI-21 ------------------------------- */

test('P5-UI-21: F29 banner is clamped at x >= 16 on desktop and phone surfaces', () => {
  for (const width of [960, 412]) {
    const banner = rop5InfoPopupBanner({ title: '컬렉션입수', text: '본문' }, width, Math.round(width * 2 / 3));
    assert.ok(banner.x >= ROP5_INFO_POPUP_MARGIN, `banner x=${banner.x} >= 16`);
    assert.ok(banner.x + banner.w <= width, 'banner stays inside the canvas');
    assert.ok(banner.skip.x >= banner.x, 'skip prompt anchored inside the card');
    assert.equal(banner.skip.label, '건너뛰기');
  }
});

test('P5-UI-21: InfoPopup native SET_86 owns the acquire banner without duplicate gold text', () => {
  const form29 = syntheticForm(29, [
    container([
      hiddenSprite(86, 3, { x: 0, y: 0, w: 960, h: 640 }),
      hiddenSprite(86, 0, { x: 100, y: 100, w: 200, h: 60 }),
      hiddenSprite(86, 6, { x: 80, y: 190, w: 300, h: 300 }),
      hiddenSprite(1022, 0, { x: 844, y: 583, w: 116, h: 49 }),
    ], false),
  ]);
  const rows = {
    popupInfo: [
      { panel: 'pnlAllTouch', kind: 'alltouch', rect: { x: 0, y: 0, w: 960, h: 640 } },
      { panel: 'pnlTouchSkip', kind: 'skip', rect: { x: 844, y: 592, w: 116, h: 48 } },
    ],
  };
  const router = fakeRouter({
    stack: [{ screen: 'popupInfo', formId: 29 }],
    forms: { 29: form29 },
    infos: { popupInfo: { offlineForm: false } },
    views: {
      popupInfo: { title: '컬렉션입수', text: '인물 정보가 컬렉션에 추가되었습니다.', page: 0 },
    },
    rows,
  });

  const headless = recordingCtx();
  paintRoP5RouterStack(headless.ctx, router, null, { surface: SURFACE });
  const acquisition = headless.texts.find((entry) => entry.text === '컬렉션입수');
  assert.ok(acquisition, 'acquisition title painted');
  assert.ok(acquisition.x >= 16, `acquisition x=${acquisition.x} >= 16`);
  assert.ok(headless.texts.some((entry) => entry.text === '인물 정보가 컬렉션에 추가되었습니다.'),
    'description painted');
  assert.ok(headless.fills.some((fill) => fill.x === 72 && fill.y === 64 && fill.w === 816 && fill.h === 512),
    'headless fallback card painted');
  assert.ok(!headless.texts.some((entry) => entry.style === '#ffcf70'), 'no synthetic gold acquire text overlay');
  assert.ok(!headless.texts.some((entry) => entry.text === '아이템을 획득합니다.' || entry.text === '획득'),
    'no synthetic acquire label');
  assert.ok(!headless.texts.some((entry) => entry.text === 'pnlTouchSkip'), 'no raw pnlTouchSkip slug');
  assert.ok(!headless.fills.some((fill) => fill.style === 'rgba(22, 34, 54, 0.92)'), 'no opaque skip plate');

  const plan = buildRop5FormPaintPlan(router, { surface: SURFACE });
  const ops = plan.frames[0].spriteOps;
  assert.ok(ops.some((op) => op.sprite.setNo === 86 && op.sprite.dataIdx === 0 && op.role === 'modal-banner'),
    'native SET_86:0 gold acquire banner planned');
  assert.ok(ops.some((op) => op.sprite.setNo === 1022 && op.sprite.dataIdx === 0 && op.role === 'form-skip'),
    'native SET_1022:0 skip sprite planned');

  const live = recordingCtx();
  const parsedSet = () => ({
    frames: Array.from({ length: 16 }, (_, d) => ({
      parts: [{ image: d, dx: 0, dy: 0, link: 0, flip: 0 }],
      linkIdx: 0,
    })),
    links: [{ flags: 0 }],
    spriteDatas: Array.from({ length: 16 }, (_, d) => ({
      cuts: [{ frame: d, dx: 0, dy: 0, link: 0 }],
    })),
    datas: null,
  });
  const liveAssets = {
    spriteSet: () => parsedSet(),
    spriteImage: (setNo, image) => ({ tag: `set${setNo}:${image}`, width: 8, height: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    measure: () => 8,
  };
  paintRoP5RouterStack(live.ctx, router, liveAssets, { surface: SURFACE });
  const tags = live.draws.map((args) => args[0]?.tag);
  assert.ok(tags.includes('set86:0'), 'native SET_86:0 banner paints');
  assert.ok(tags.includes('set1022:0'), 'native SET_1022:0 skip sprite paints');
  assert.ok(!live.fills.some((fill) => fill.x === 72 && fill.y === 64 && fill.w === 816 && fill.h === 512),
    'native popup sprites replace the headless fallback card');
  assert.ok(live.texts.some((entry) => entry.text === '컬렉션입수'), 'title paints over native art');
  assert.ok(
    !live.texts.some((entry) => entry.style === '#ffcf70'
      || entry.text === '아이템을 획득합니다.' || entry.text === '획득'),
    'no duplicate synthetic acquire label over native art',
  );
  assert.ok(!live.texts.some((entry) => entry.text === 'pnlTouchSkip'), 'no raw pnlTouchSkip slug');
});

/* ------------------------------- P5-UI-22 ------------------------------- */

const extraPopMeasure = (_bytes, _pos, len) => (len >= 3 ? 16 : 8);

test('P5-UI-22: ExtraPop wraps at whitespace before splitting a Korean token', () => {
  assert.deepEqual(rop5WrapExtraPopLines('사운드트랙 등록', ROP5_EXTRAPOP_TEXT_WIDTH, extraPopMeasure), ['사운드트랙 등록']);
  assert.deepEqual(rop5WrapExtraPopLines('사운드트랙 등록', 120, extraPopMeasure), ['사운드트랙', '등록']);
  assert.ok(rop5WrapExtraPopLines('사운드트랙 등록', 120, extraPopMeasure).every((line) => line !== '록'));
});

test('P5-UI-22: a token wider than the box is the only case split mid-token', () => {
  const lines = rop5WrapExtraPopLines('아주아주아주긴토큰입니다', 60, extraPopMeasure);
  assert.ok(lines.length > 1);
  assert.equal(lines.join(''), '아주아주아주긴토큰입니다');
});

test('P5-UI-22: painted ExtraPop text keeps 사운드트랙 등록 intact', () => {
  const { ctx, texts } = recordingCtx();
  const assets = { spriteSet: () => null, measure: extraPopMeasure };
  paintRoP5ExtraPop(ctx, {
    set: 295, action: 8, cut: 0, state: 3, kind: 3, idx: 0, title: '사운드트랙 등록',
  }, assets, { surface: SURFACE });
  assert.ok(texts.some((entry) => entry.text === '사운드트랙 등록'));
  assert.ok(!texts.some((entry) => entry.text === '록'));
});

test('P5-UI-22: extra-unlock-popup drawn record paints through the same wrap path', () => {
  const popup = createRoP5ExtraPop();
  assert.equal(popup.add(3, 0), true);
  let drawn = null;
  for (let i = 0; i < 200 && !drawn; i += 1) {
    popup.step();
    const last = popup.drawn();
    if (last?.state === 2) drawn = last;
  }
  assert.ok(drawn, 'state 2 drawn record reached');
  const { ctx, texts } = recordingCtx();
  paintRoP5ExtraPop(ctx, { ...drawn, title: '사운드트랙 등록' }, {
    spriteSet: () => null,
    measure: extraPopMeasure,
  }, { surface: SURFACE });
  assert.ok(texts.some((entry) => entry.text === '사운드트랙 등록'));
  assert.ok(!texts.some((entry) => entry.text === '록'));
});

/* ------------------------------- P5-UI-17 ------------------------------- */

function modalSpriteAssets() {
  const parsed = () => ({
    frames: Array.from({ length: 16 }, (_, d) => ({
      parts: [{ image: d, dx: 0, dy: 0, link: 0, flip: 0 }],
      linkIdx: 0,
    })),
    links: [{ flags: 0 }],
    spriteDatas: Array.from({ length: 16 }, (_, d) => ({
      cuts: [{ frame: d, dx: 0, dy: 0, link: 0 }],
    })),
    datas: null,
  });
  return {
    spriteSet: () => parsed(),
    spriteImage: (setNo, image) => ({ tag: `set${setNo}:${image}`, width: 8, height: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    measure: () => 8,
  };
}

test('P5-UI-17: offline Form 62 modal paints Form 59 art only, never stale SET_907/SET_908 ops', () => {
  const form = syntheticForm(62, [
    container([hiddenSprite(907, 0, { w: 960, h: 640 })], true),
    container([
      { ...hiddenSprite(908, 0, { x: 24, y: 64, w: 200, h: 60 }), idWord: 0x0001 },
    ], false),
  ]);
  const router = fakeRouter({
    stack: [{ screen: 'shop', formId: 62 }],
    forms: { 62: form },
    infos: { shop: { offlineForm: true, notice: 'offline-all-owned' } },
    rows: { shop: [{ panel: 'CancelBtn', rect: { x: 320, y: 552, w: 320, h: 56 } }] },
  });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  assert.equal(frame.offline, true);
  assert.ok(frame.spriteOps.some((op) => op.sprite.setNo === 907 && op.sprite.dataIdx === 0),
    'offline Form 62 plan carries stale 907:0 backdrop op');
  assert.ok(frame.spriteOps.some((op) => op.sprite.setNo === 908 && op.sprite.dataIdx === 0),
    'offline Form 62 plan carries stale 908:0 STORE tag op');

  const live = recordingCtx();
  paintRoP5RouterStack(live.ctx, router, modalSpriteAssets(), { surface: SURFACE });
  const tags = live.draws.map((args) => args[0]?.tag);
  assert.ok(live.fills.some((fill) => fill.style === 'rgba(3, 6, 12, 0.62)'
    && fill.x === 0 && fill.y === 0 && fill.w === 960 && fill.h === 640), 'dim scrim painted');
  assert.ok(tags.includes('set906:0'), 'Form 59 card 906:0 painted');
  // Offline uses Form 59 OnlyText (ShowPopup_OnlyText @0x176434): the 906:7
  // close plate is intentionally hidden and the single button is the
  // opaque 906:3 rest plate (never the 906:4 appear cut).
  assert.ok(!tags.includes('set906:7'), 'OnlyText suppresses the 906:7 close plate');
  assert.ok(tags.includes('set906:3'), 'Form 59 single-button rest plate 906:3 painted');
  assert.ok(!tags.includes('set906:4'), '906:4 appear cut never paints as a rest plate');
  assert.ok(live.texts.some((entry) => entry.text === '확인'), 'OnlyText OK label paints');
  assert.ok(live.texts.some((entry) => typeof entry.text === 'string' && entry.text.includes('오프라인')),
    'offline notice paints inside the Form 59 card');
  assert.ok(!tags.includes('set907:0'), 'stale SET_907:0 opaque backdrop never painted');
  assert.ok(!tags.includes('set908:0'), 'stale SET_908:0 orange STORE tag never painted');
  assert.ok(!tags.some((tag) => /^set90[78]:/.test(tag ?? '')), 'no SET_907/SET_908 ops drawn');
});
