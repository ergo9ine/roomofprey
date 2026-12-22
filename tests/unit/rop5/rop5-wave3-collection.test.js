// Wave 3 Job 1 (`w3-collection`, migrated Wave 6C Job 3): canonical
// `createCflUiCollectionForm` + `drawCflUiForm` coverage over the real
// shipped `gameui.png` Collection blobs (Forms 12, 15, 55, 56, 57, 58:
// `1_11.bin`, `1_14.bin`, `1_54.bin`..`1_57.bin`), plus `ROP5_FORM_HYDRATION[12]`
// / `ROP5_FORM_REQUIRED_SETS[12]` and the `ui/screens.js` Form 15 / 58 reducers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
} from '../../../src/packs/rop5/render/form-paint.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { getRop5FontMetrics, setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';
import {
  CFL_UI_EVENT,
  CFL_UI_TOUCH_TYPE,
  drawCflUiForm,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiCollectionForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import {
  COLLECTION_COMMON_WIRING,
  COMMON_INFO_WIRING,
  createRoP5CollectionView,
  roP5CollectionActivate,
  roP5CollectionViewRows,
  rop5CollectionCommonPress,
  rop5WiringForForm,
} from '../../../src/packs/rop5/ui/screens.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const GAMEUI_DIR = path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const PRESS = CFL_UI_TOUCH_TYPE.PRESS;
const RELEASE_IN = CFL_UI_TOUCH_TYPE.RELEASE_IN;

const ROP5_FORM12_HYDRATION = ROP5_FORM_HYDRATION[12];
const ROP5_COLLECTION_REQUIRED_SETS = ROP5_FORM_REQUIRED_SETS[12];

const formCache = new Map();
function realParsedForm(formId) {
  if (!formCache.has(formId)) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(GAMEUI_DIR, `1_${formId - 1}.bin`)));
    formCache.set(formId, parseRoP5Form(bytes, { formIndex: formId - 1 }));
  }
  return formCache.get(formId);
}

afterEach(() => {
  setRop5FontMetrics(null);
});

function withFontMetrics(fn) {
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    return fn();
  } finally {
    setRop5FontMetrics(null);
  }
}

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const strokeTexts = [];
  const texts = [];
  const draws = [];
  const rects = [];
  let clips = 0;
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    clip() {
      clips += 1;
    },
    rect(x, y, w, h) {
      rects.push({ x, y, w, h });
    },
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, font: this.font });
    },
    strokeText(text, x, y) {
      strokeTexts.push({ text: String(text), x, y, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return {
    ctx, fills, strokes, strokeTexts, texts, draws, rects, clipCount: () => clips,
  };
}

function fakeAssets(seen = [], options = {}) {
  const drawable = options.drawable ?? { marker: 'detail-drawable', width: 80, height: 120 };
  const wrapper = { w: 80, h: 120, drawable };
  const spriteSet = (setNo) => {
    seen.push({ type: 'spriteSet', setNo });
    const datas = Array.from({ length: 512 }, () => ({
      cuts: [{ frame: 0, dx: 0, dy: 0, duration: 0, link: 0 }],
      cutCount: 1,
    }));
    const proxied = new Proxy(datas, {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && /^\d+$/.test(prop)) {
          seen.push({ type: 'data', setNo, dataIdx: Number(prop) });
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    return {
      frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
      links: [{ flags: 0, index: 0 }],
      spriteDatas: proxied,
      datas: proxied,
    };
  };
  return {
    wrapper,
    drawable,
    spriteSet,
    spriteImage: (setNo, idx) => ({ setNo, idx, width: 8, height: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt(setNo, imgNo) {
      seen.push({ type: 'imageAt', setNo, imgNo });
      if (setNo === 32 && imgNo === 1) {
        return { w: 80, h: 16, drawable: { marker: 'badge-strip', width: 80, height: 16 } };
      }
      return wrapper;
    },
    measure: () => 8,
  };
}

function drawTrace(ctx, form, assets) {
  const ops = [];
  drawCflUiForm(ctx, form, assets, { traceSink: (op) => ops.push(op) });
  return ops;
}

function findTextOp(ops, text) {
  return ops.find((op) => op.kind === 'text' && op.text === text) ?? null;
}

function findImageOps(ops, setNo, imgNo = null) {
  return ops.filter(
    (op) => op.kind === 'image' && op.setNo === setNo && (imgNo === null || op.imgNo === imgNo),
  );
}

function findSpriteOps(ops, setNo, dataIdx = null) {
  return ops.filter(
    (op) => op.kind === 'sprite' && op.setNo === setNo && (dataIdx === null || op.dataIdx === dataIdx),
  );
}

function findNumberOps(ops, role) {
  return ops.filter((op) => op.kind === 'number' && op.role === role);
}

function badgeDigitsAt(draws, y) {
  const rows = draws.filter((args) => args.length >= 9 && args[0]?.marker === 'badge-strip' && args[6] === y);
  rows.sort((a, b) => a[5] - b[5]);
  return rows.map((args) => String(Math.round(args[1] / 8))).join('');
}

function fireKey(ctrl, touchType) {
  return ctrl.fireEvent(CFL_UI_EVENT.KEYPRESS, { touchType });
}

function assertNoWireframes(fills, ops) {
  for (const fill of fills) {
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
    assert.notEqual(fill.style, '#162236');
  }
  for (const op of ops) {
    if (op.kind === 'text') {
      assert.notEqual(op.text, '컬렉션', 'no fake 50px header bar title');
    }
  }
}

function specNotes() {
  return [
    { id: 'n0', label: '성별', value: '남', unlocked: true, read: false, unread: true },
    { id: 'n1', label: '비밀', value: '숨김', unlocked: false, read: false, unread: true },
    { id: 'n2', label: '특기', value: '추리', unlocked: true, read: false, unread: true },
    { id: 'n3', label: '비고', value: '관찰', unlocked: true, read: false, unread: true },
  ];
}

test('wave3-collection: FORM12 hydration covers the six SET_17 rest sprites', () => {
  const pairs = ROP5_FORM12_HYDRATION.sprites.map((sprite) => `${sprite.set}:${sprite.data}`);
  assert.equal(ROP5_FORM12_HYDRATION.sprites.length, 6);
  for (const pair of ['17:23', '17:0', '17:3', '17:6', '17:9', '17:15']) {
    assert.ok(pairs.includes(pair), `missing ${pair}`);
  }
  assert.deepEqual(
    [...ROP5_FORM12_HYDRATION.panels],
    ['CategoryTab_0', 'CategoryTab_1', 'CategoryTab_2', 'CategoryTab_3', 'CollectionItem_0'],
  );
  assert.deepEqual([...ROP5_FORM12_HYDRATION.hideSets], []);
  assert.ok(Object.isFrozen(ROP5_FORM12_HYDRATION));
  assert.ok(Object.isFrozen(ROP5_FORM12_HYDRATION.sprites));
  assert.ok(Object.isFrozen(ROP5_COLLECTION_REQUIRED_SETS));
  assert.deepEqual([...ROP5_COLLECTION_REQUIRED_SETS], [16, 17, 19, 21, 30, 263, 1127, 1128, 1130]);
});

test('wave3-collection: headless, null, and minimal-ctx safety across Forms 12, 15, 55, 56, 57, 58', () => {
  const adapters = [
    createCflUiCollectionForm(realParsedForm(12), { surface: SURFACE }),
    createCflUiCollectionForm(realParsedForm(15), {
      surface: SURFACE, title: '항목', categoryLabel: '기타', bodyText: '본문', itemIndex: 1, itemTotal: 2,
    }),
    createCflUiCollectionForm(realParsedForm(55), {
      surface: SURFACE, unlocked: 10, total: 100, hasTargetGoal: false,
    }),
    createCflUiCollectionForm(realParsedForm(56), {
      surface: SURFACE,
      viewMode: '1card',
      characters: [{ name: '양태일', unread: true }],
      notes: [{ label: '성별', value: '남' }],
    }),
    createCflUiCollectionForm(realParsedForm(57), {
      surface: SURFACE,
      folders: [{ title: '메인스트림', unlocked: 1, total: 2, unread: true }],
      rows: [{ title: '사건0', unlocked: true }],
    }),
    createCflUiCollectionForm(realParsedForm(58), {
      surface: SURFACE, activeTab: 0, tabCounts: [2, 12, 101, 0],
    }),
  ];
  const minimalCtx = {};
  const rec = recordingCtx();
  assert.doesNotThrow(() => drawCflUiForm(rec.ctx, null, null));
  assert.doesNotThrow(() => drawCflUiForm(null, null, null));

  for (const adapter of adapters) {
    assert.doesNotThrow(() => drawCflUiForm(null, adapter.form, null), `null ctx safe for Form ${adapter.formId}`);
    assert.doesNotThrow(() => drawCflUiForm(minimalCtx, adapter.form, null), `minimal ctx safe for Form ${adapter.formId}`);
    const traceOps = drawTrace(null, adapter.form, null);
    assert.ok(Array.isArray(traceOps), `trace emitted safely without ctx/assets for Form ${adapter.formId}`);
    const localRec = recordingCtx();
    const ops = drawTrace(localRec.ctx, adapter.form, null);
    assertNoWireframes(localRec.fills, ops);
  }
});

test('wave3-collection: Form 12 hides backdrop/chrome roots at rest and wires appear->idle transitions', () => {
  const coll = createCflUiCollectionForm(realParsedForm(12), { surface: SURFACE });
  assert.equal(coll.formId, 12);
  assert.ok(coll.form.roots.length > 0, 'Form 12 parsed roots exist');
  assert.ok(coll.form.roots.every((root) => root.isHidden()), 'all Form 12 roots hidden at rest');

  const seen = [];
  const rec = recordingCtx();
  const ops = drawTrace(rec.ctx, coll.form, fakeAssets(seen));
  assert.equal(ops.length, 0, 'Form 12 emits no stray ops at rest');
  assert.equal(seen.length, 0, 'no hidden #New or Form 15 sprites leak on Form 12 rest draw');
  assertNoWireframes(rec.fills, ops);

  // Appear -> idle SPRITE_END legs on Form 12 (3->2, 6->5, 9->8, 12->11, 15->14, 18->17).
  for (const [appearReg, idleReg] of [[3, 2], [6, 5], [9, 8], [12, 11], [15, 14], [18, 17]]) {
    const appear = coll.form.controlByReg(appearReg);
    const idle = coll.form.controlByReg(idleReg);
    appear.setVisible(true);
    idle.setVisible(false);
    assert.equal(appear.fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true, `reg ${appearReg} transitions to ${idleReg}`);
    assert.equal(appear.isHidden(), true, `appear reg ${appearReg} hidden after SPRITE_END`);
    assert.equal(idle.isHidden(), false, `idle reg ${idleReg} shown after SPRITE_END`);
    assert.equal(idle.fireEvent(CFL_UI_EVENT.SPRITE_END, {}), false, `idle reg ${idleReg} suppresses loop end`);
  }
});

test('wave4-collection: Form 58 common rail hydrates active/inactive tabs, unread badge tiers, and digits', () => {
  const seen = [];
  const assets = fakeAssets(seen);
  const rec = recordingCtx();
  const selected = [];
  const closes = [];
  const coll = createCflUiCollectionForm(realParsedForm(58), {
    surface: SURFACE,
    activeTab: 0,
    tabCounts: [2, 12, 101, 0],
    onSelectTab: (arg) => selected.push(arg),
    onClose: (arg) => closes.push(arg),
  });
  assert.equal(coll.formId, 58);

  // Idle rail sprites visible; appear/disappear/press overlays hidden.
  for (const reg of [0, 3, 6, 76]) {
    assert.equal(coll.form.controlByReg(reg).isHidden(), false, `Form 58 idle reg ${reg} visible`);
  }
  for (const reg of [1, 2, 4, 5, 7, 8, 77, 78, 79]) {
    assert.equal(coll.form.controlByReg(reg).isHidden(), true, `Form 58 overlay reg ${reg} hidden`);
  }

  // Active tab 0 shows active reg 13 (rest 9 hidden); tabs 1..3 show rest regs.
  assert.equal(coll.form.controlByReg(9).isHidden(), true);
  assert.equal(coll.form.controlByReg(13).isHidden(), false);
  for (const [restReg, activeReg] of [[19, 23], [29, 33], [39, 43]]) {
    assert.equal(coll.form.controlByReg(restReg).isHidden(), false);
    assert.equal(coll.form.controlByReg(activeReg).isHidden(), true);
  }

  // Badge width tiers: 2 -> d1 (17), 12 -> d2 (26), 101 -> d3 (38), 0 -> none.
  const tierChecks = [
    [16, 17, 18, 17],
    [26, 27, 28, 26],
    [36, 37, 38, 38],
    [46, 47, 48, null],
  ];
  for (const [d2, d1, d3, expected] of tierChecks) {
    for (const reg of [d2, d1, d3]) {
      assert.equal(
        coll.form.controlByReg(reg).parent.isHidden(),
        reg !== expected,
        `badge reg ${reg} parent visibility (expected ${expected})`,
      );
    }
  }

  const ops = drawTrace(rec.ctx, coll.form, assets);
  assert.ok(ops.length > 0, 'Form 58 draws rail sprites and badge counters');
  assertNoWireframes(rec.fills, ops);
  const badgeOps = findNumberOps(ops, 'tabCount');
  assert.deepEqual(
    badgeOps.map((op) => ({ setNo: op.setNo, baseImg: op.baseImg, value: op.value })),
    [
      { setNo: 32, baseImg: 1, value: 2 },
      { setNo: 32, baseImg: 1, value: 12 },
      { setNo: 32, baseImg: 1, value: 101 },
    ],
  );
  const renderedDigits = badgeOps.map((op) => badgeDigitsAt(rec.draws, op.clip[1]));
  assert.deepEqual(renderedDigits, ['2', '12', '101'], 'SET_32:1 digit strip renders unread counts');

  // Standalone common (activeTab: null) shows all 4 rest tabs and hides active tabs.
  coll.setState({ activeTab: null, tabCounts: [0, 0, 0, 101] });
  for (const [restReg, activeReg] of [[9, 13], [19, 23], [29, 33], [39, 43]]) {
    assert.equal(coll.form.controlByReg(restReg).isHidden(), false);
    assert.equal(coll.form.controlByReg(activeReg).isHidden(), true);
  }
  assert.equal(coll.form.controlByReg(48).parent.isHidden(), false, 'tab 3 count 101 enables d3 tier');
  assert.equal(coll.form.controlByReg(17).parent.isHidden(), true, 'tab 0 count 0 hides d1 tier');

  // Re-activating tab 0 and completing appear leg 10 -> shows active reg 13 (not rest 9).
  coll.setState({ activeTab: 0 });
  coll.form.controlByReg(10).setVisible(true);
  coll.form.controlByReg(13).setVisible(false);
  coll.form.controlByReg(9).setVisible(false);
  assert.equal(coll.form.controlByReg(10).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true);
  assert.equal(coll.form.controlByReg(13).isHidden(), false, 'appear leg 10 lands on active reg 13');
  assert.equal(coll.form.controlByReg(9).isHidden(), true);

  // Release-inside-only tab selection and cancel close.
  assert.equal(fireKey(coll.form.controlByReg(51), PRESS), false);
  assert.equal(selected.length, 0);
  assert.equal(fireKey(coll.form.controlByReg(52), RELEASE_IN), true);
  assert.deepEqual(selected.map((e) => ({ category: e.category, tab: e.tab })), [{ category: 1, tab: 'case' }]);
  assert.equal(fireKey(coll.form.controlByReg(50), RELEASE_IN), true);
  assert.deepEqual(closes, [{ reason: 'cancel' }]);
});

test('wave4-collection: Form 55 intro paints achievement percentage and empty-goal fallback natively', () => {
  withFontMetrics(() => {
    const rec = recordingCtx();
    const coll = createCflUiCollectionForm(realParsedForm(55), {
      surface: SURFACE,
      unlocked: 0,
      total: 550,
      hasTargetGoal: false,
    });
    assert.equal(coll.formId, 55);
    for (const reg of [0, 3, 6]) {
      assert.equal(coll.form.controlByReg(reg).isHidden(), false, `Form 55 rest sprite reg ${reg} visible`);
    }
    for (const reg of [1, 2, 4, 5, 7, 8]) {
      assert.equal(coll.form.controlByReg(reg).isHidden(), true, `Form 55 overlay reg ${reg} hidden`);
    }

    const ops = drawTrace(rec.ctx, coll.form, fakeAssets());
    assertNoWireframes(rec.fills, ops);

    const title = findTextOp(ops, '총 컬렉션 달성도');
    assert.ok(title, 'achievement label emitted');
    assert.equal(title.fontSlot, 0);
    assert.equal(title.fontSize, 38);
    assert.equal(title.color, '#f2fa18');
    assert.equal(title.outlineColor, '#343a10');
    assert.deepEqual(title.box, [433, 162, 336, 50]);
    assert.deepEqual(title.clip, [433, 162, 336, 60]);

    const pct = findTextOp(ops, '0% (0/550)');
    assert.ok(pct, 'achievement value emitted');
    assert.equal(pct.fontSlot, 1);
    assert.equal(pct.fontSize, 20);
    assert.equal(pct.color, '#99b113');
    assert.equal(pct.outlineColor, '#4f560a');
    assert.deepEqual(pct.box, [776, 180, 176, 24]);

    const emptyGoal = findTextOp(ops, '현재 목표와 관련된 정보가 없습니다.');
    assert.ok(emptyGoal, 'empty target goal message emitted');
    assert.equal(emptyGoal.fontSlot, 1);
    assert.equal(emptyGoal.fontSize, 20);
    assert.equal(emptyGoal.color, '#7a6f69');
    assert.equal(emptyGoal.outlineColor, '#262121');
    assert.deepEqual(emptyGoal.box, [343, 456, 607, 24]);

    // Non-empty floor percentage and hiding empty-goal line when a target goal exists.
    coll.setState({ unlocked: 173, total: 544, hasTargetGoal: true });
    const withGoalOps = drawTrace(recordingCtx().ctx, coll.form, fakeAssets());
    assert.ok(findTextOp(withGoalOps, '31% (173/544)'), 'floor percentage updates on setState');
    assert.equal(findTextOp(withGoalOps, '현재 목표와 관련된 정보가 없습니다.'), null, 'empty goal line hidden when hasTargetGoal=true');

    // Empty targetGoals array also triggers the empty-goal line.
    const emptyArr = createCflUiCollectionForm(realParsedForm(55), {
      surface: SURFACE, unlocked: 1, total: 2, targetGoals: [],
    });
    const emptyArrOps = drawTrace(recordingCtx().ctx, emptyArr.form, fakeAssets());
    assert.ok(findTextOp(emptyArrOps, '현재 목표와 관련된 정보가 없습니다.'), 'empty targetGoals shows fallback');
  });
  assert.equal(getRop5FontMetrics(), null);
});

test('wave4b-collection: Form 56 1-card profile renders character strip, pips, bust sprites, profile rows, and arrows', () => {
  withFontMetrics(() => {
    const characters = [
      { name: '양태일', unread: true },
      { name: '박윤서', unread: false },
      { name: '권혜연', unread: true },
    ];
    const notes = [
      { label: '성별', value: '남' },
      { label: '연령', value: '27' },
      { label: '생일', value: '12월 12일' },
      { label: '신장', value: '182cm' },
      { label: '체중', value: '76kg' },
      { label: '혈액형', value: 'A' },
      { label: '직업', value: '형사직업' },
    ];
    const coll = createCflUiCollectionForm(realParsedForm(56), {
      surface: SURFACE,
      viewMode: '1card',
      charIndex: 0,
      charStart: 0,
      characters,
      notes,
      notesUnlocked: 0,
      notesTotal: 1,
    });
    assert.equal(coll.formId, 56);
    assert.equal(coll.form.controlByReg(21).isHidden(), false, '1-card panel visible');
    assert.equal(coll.form.controlByReg(27).isHidden(), true, '2-card panel hidden');
    assert.equal(coll.form.controlByReg(11).isHidden(), true, 'no UP arrow at charStart 0');
    assert.equal(coll.form.controlByReg(16).isHidden(), true, 'no DOWN arrow with 3 characters');
    // The native frame trace includes the common fade-in before the mode-specific idle.
    for (const reg of [63, 64, 65, 66, 67]) {
      assert.equal(coll.form.controlByReg(reg).isHidden(), true, `toggle reg ${reg} waits for the bg appear leg`);
    }
    assert.equal(coll.form.controlByReg(2).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true, 'bg appear leg ends');
    assert.equal(coll.form.controlByReg(64).isHidden(), false, 'toggle fade-in begins after the background');
    assert.equal(coll.form.controlByReg(64).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true);
    assert.equal(coll.form.controlByReg(66).isHidden(), false, '1-card toggle reaches idle (1128:8)');
    for (const reg of [63, 64, 65, 67]) {
      assert.equal(coll.form.controlByReg(reg).isHidden(), true, `toggle reg ${reg} stays hidden in 1-card mode`);
    }
    assert.equal(coll.form.controlByReg(66).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), false, 'idle toggle suppresses loop end');

    const rec = recordingCtx();
    const ops = drawTrace(rec.ctx, coll.form, fakeAssets());
    assertNoWireframes(rec.fills, ops);

    // Strip portraits (selected set 275, unselected set 276) and unread badge 18:7.
    const portraits = ops.filter((op) => op.kind === 'image' && op.role === 'characterPortrait');
    assert.equal(portraits.length, 3);
    assert.deepEqual(portraits.map((p) => [p.setNo, p.x, p.y]), [
      [275, 212, 161],
      [276, 212, 281],
      [276, 212, 401],
    ]);
    const unreadBadges = ops.filter((op) => op.kind === 'image' && op.role === 'characterUnread');
    assert.deepEqual(unreadBadges.map((b) => [b.setNo, b.imgNo, b.x, b.y]), [
      [18, 7, 252, 171],
      [18, 7, 252, 411],
    ]);

    const selName = findTextOp(ops, '양태일');
    const unselName = findTextOp(ops, '박윤서');
    assert.equal(selName.color, '#ffffff');
    assert.equal(selName.outlineColor, '#34a0ea');
    assert.equal(unselName.color, '#f1f403');
    assert.equal(unselName.outlineColor, '#5c5f0c');

    assert.equal(findImageOps(ops, 18, 10).filter((op) => op.role === 'characterPip')[0].x, 188);
    assert.equal(findImageOps(ops, 18, 10).filter((op) => op.role === 'characterPip')[0].y, 353, 'three names fit a single window, centered in the 310px rail');
    assert.equal(findSpriteOps(ops, 264, 0).length, 1, 'bust bg 264:0 painted');
    assert.equal(findSpriteOps(ops, 264, 3).length, 1, 'bust name 264:3 painted');
    assert.equal(findSpriteOps(ops, 1128, 0).length, 0, 'no 2-card backs in 1-card mode');

    for (const label of ['성별', '연령', '생일', '신장', '체중', '혈액형', '직업']) {
      assert.ok(findTextOp(ops, label), `profile label ${label} emitted`);
    }
    const genderLabel = findTextOp(ops, '성별');
    assert.deepEqual(genderLabel.box, [384, 203, 172, 50]);
    const jobVal = findTextOp(ops, '형사직업');
    assert.equal(jobVal.x, 587);
    assert.equal(jobVal.color, '#f4f7a2');
    assert.equal(jobVal.outlineColor, '#373906');
    assert.equal(jobVal.fontSlot, 0);
    assert.equal(jobVal.fontSize, 38);

    assert.equal(findNumberOps(ops, 'notesUnlocked')[0].value, 0);
    assert.equal(findNumberOps(ops, 'notesTotal')[0].value, 1);

    // Scrolling a 7-character strip reveals both UP and DOWN appear arrow legs.
    coll.setState({
      charStart: 1,
      selectedCharIndex: 3,
      characters: Array.from({ length: 7 }, (_, i) => ({ name: `인물${i}`, unread: i === 3 })),
    });
    assert.equal(coll.form.controlByReg(11).isHidden(), false, 'UP arrow leg visible when charStart > 0');
    assert.equal(coll.form.controlByReg(16).isHidden(), false, 'DOWN arrow leg visible when more remain');
    const scrolledOps = drawTrace(recordingCtx().ctx, coll.form, fakeAssets());
    assert.ok(findTextOp(scrolledOps, '인물3'), 'scrolled selected character visible');
    assert.equal(findTextOp(scrolledOps, '인물3').color, '#ffffff');
  });
  assert.equal(getRop5FontMetrics(), null);
});

test('wave4b-collection: Form 56 2-card mode renders note cards, locked masking, unread badge, indices, and arrows', () => {
  withFontMetrics(() => {
    const coll = createCflUiCollectionForm(realParsedForm(56), {
      surface: SURFACE,
      viewMode: '2card',
      charIndex: 0,
      characters: [{ name: '첫째인물', unread: false }],
      cards: [
        { text: '노트본문일', unlocked: true, unread: true, indexValue: 15 },
        { text: '노트본문이', unlocked: true, unread: false, indexValue: 14 },
        { text: '비밀노트삼', unlocked: false, unread: true, indexValue: 13 },
      ],
      notesUnlocked: 2,
      notesTotal: 3,
    });
    assert.equal(coll.form.controlByReg(27).isHidden(), false, '2-card panel visible');
    assert.equal(coll.form.controlByReg(21).isHidden(), true, '1-card panel hidden');
    // 2-card toggle lifecycle: hidden at construction, fade-in reg64
    // (1128:6) after the bg leg, then idle reg63 (1128:5) on its end.
    for (const reg of [63, 64, 65, 66, 67]) {
      assert.equal(coll.form.controlByReg(reg).isHidden(), true, `toggle reg ${reg} waits for the bg appear leg`);
    }
    assert.equal(coll.form.controlByReg(2).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true, 'bg appear leg ends');
    assert.equal(coll.form.controlByReg(64).isHidden(), false, '2-card toggle fade-in leg (1128:6) active');
    assert.equal(coll.form.controlByReg(63).isHidden(), true, '2-card idle not shown yet');
    assert.equal(coll.form.controlByReg(67).isHidden(), true, '1-card fade-out leg hidden');
    assert.equal(coll.form.controlByReg(64).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true, 'fade-in leg ends');
    assert.equal(coll.form.controlByReg(64).isHidden(), true, 'fade-in leg hidden at rest');
    assert.equal(coll.form.controlByReg(63).isHidden(), false, '2-card toggle idle (1128:5) shown');
    assert.equal(coll.form.controlByReg(66).isHidden(), true, '1-card idle stays hidden');
    assert.equal(coll.form.controlByReg(36).isHidden(), true, 'no card UP arrow on page 0');
    assert.equal(coll.form.controlByReg(41).isHidden(), false, 'card DOWN arrow on page 0 with 3 cards');

    const rec = recordingCtx();
    const ops = drawTrace(rec.ctx, coll.form, fakeAssets());
    assertNoWireframes(rec.fills, ops);

    const cardSprites = findSpriteOps(ops, 1128, 0);
    assert.equal(cardSprites.length, 2, 'two 1128:0 card backings drawn');
    assert.deepEqual(cardSprites.map((op) => [op.x, op.y]), [[376, 134], [376, 357]]);

    const firstBody = findTextOp(ops, '노트본문일');
    const secondBody = findTextOp(ops, '노트본문이');
    assert.equal(firstBody.x, 402);
    assert.equal(secondBody.x, 402);
    assert.ok(secondBody.y > firstBody.y + 200, 'second card body sits in the y=357 band');
    assert.equal(firstBody.color, '#adab92');
    assert.equal(firstBody.outlineColor, '#3f401a');
    assert.equal(firstBody.fontSlot, 0);

    const cardUnread = ops.filter((op) => op.kind === 'image' && op.role === 'noteCardUnread');
    assert.deepEqual(cardUnread.map((op) => [op.setNo, op.imgNo, op.x, op.y]), [[18, 6, 384, 118]]);
    assert.deepEqual(findNumberOps(ops, 'noteCardIndex').map((op) => op.value), [15, 14]);
    assert.equal(findImageOps(ops, 18, 10).filter((op) => op.role === 'cardPip')[0].x, 340);
    assert.equal(findImageOps(ops, 18, 10).filter((op) => op.role === 'cardPip')[0].y, 353, 'one selectable pair has a centered marker');
    assert.equal(findNumberOps(ops, 'notesUnlocked')[0].value, 2);
    assert.equal(findNumberOps(ops, 'notesTotal')[0].value, 3);

    // Page 1 masks the locked card and reveals the card UP arrow leg.
    coll.setState({ cardPage: 1 });
    assert.equal(coll.form.controlByReg(36).isHidden(), false, 'card UP arrow leg visible on page 1');
    const page1Ops = drawTrace(recordingCtx().ctx, coll.form, fakeAssets());
    assert.equal(findTextOp(page1Ops, '비밀노트삼'), null, 'locked card text never leaks');
    assert.ok(findTextOp(page1Ops, '??????'), 'locked card masked as ??????');
    assert.equal(page1Ops.filter((op) => op.kind === 'image' && op.role === 'noteCardUnread').length, 0);
  });
  assert.equal(getRop5FontMetrics(), null);
});

test('wave4b-collection: Form 56 leave() marks only the top 2 visible unlocked/unread notes read', () => {
  const notes = specNotes();
  const marked = [];
  const closes = [];
  const coll = createCflUiCollectionForm(realParsedForm(56), {
    surface: SURFACE,
    notes,
    scrollIndex: 0,
    onMarkRead: (ids) => marked.push(ids),
    onClose: (arg) => closes.push(arg),
  });
  assert.deepEqual(coll.leave(), ['n0'], 'locked n1 skipped; n2/n3 outside top 2 untouched');
  assert.deepEqual(marked, [['n0']]);
  assert.deepEqual(closes, [{ reason: 'leave', markedRead: ['n0'] }]);
  assert.equal(coll.getState().notes[0].read, true);
  assert.equal(coll.getState().notes[1].read, false);
  assert.equal(coll.getState().notes[2].read, false);
  assert.equal(coll.getState().notes[3].read, false);
  assert.equal(notes[0].read, false, 'caller notes array never mutated');
  assert.deepEqual(coll.leave(), [], 'second leave is a no-op');
  assert.equal(marked.length, 1, 'onMarkRead not re-fired when nothing changed');

  // Cancel (reg 50) release-in invokes leave(); scrollIndex=2 marks both n2 and n3.
  const marked2 = [];
  const coll2 = createCflUiCollectionForm(realParsedForm(56), {
    surface: SURFACE,
    notes: specNotes(),
    scrollIndex: 2,
    onMarkRead: (ids) => marked2.push(ids),
  });
  assert.equal(fireKey(coll2.form.controlByReg(50), PRESS), false);
  assert.equal(marked2.length, 0, 'PRESS never invokes leave');
  assert.equal(fireKey(coll2.form.controlByReg(50), RELEASE_IN), true);
  assert.deepEqual(marked2, [['n2', 'n3']], 'top 2 visible unlocked/unread notes marked');

  // Profile toggle reg 71 release-in on Form 56 also routes through leave().
  const marked3 = [];
  const coll3 = createCflUiCollectionForm(realParsedForm(56), {
    surface: SURFACE,
    notes: [
      { index: 10, unlocked: true, read: false },
      { row: 11, unlocked: true, read: true },
      { index: 12, unlocked: true, read: false },
    ],
    scrollIndex: 0,
    onMarkRead: (ids) => marked3.push(ids),
  });
  assert.equal(fireKey(coll3.form.controlByReg(71), RELEASE_IN), true);
  assert.deepEqual(marked3, [[10]], 'index fallback marks only unlocked/unread top-2');
});

test('wave4-collection: Form 57 case/location/misc theater folders, rows, masking, counters, and arrows', () => {
  withFontMetrics(() => {
    const folders = [
      { title: '메인스트림', unlocked: 10, total: 60, unread: true },
      { title: '위기의 남자', unlocked: 44, total: 44, unread: false },
      { title: '잠긴폴더', unlocked: 0, total: 5, locked: true },
    ];
    const rows = [
      { title: '사건0', unlocked: true },
      { title: 'SECRETROW', unlocked: false },
    ];
    const coll = createCflUiCollectionForm(realParsedForm(57), {
      surface: SURFACE,
      activeTab: 1,
      totalFolders: 4,
      folderStart: 0,
      folderIndex: 0,
      folders,
      rows,
      listUnlocked: 10,
      listTotal: 60,
    });
    assert.equal(coll.formId, 57);
    assert.equal(coll.form.controlByReg(16).isHidden(), true, 'folder UP leg hidden at start 0');
    assert.equal(coll.form.controlByReg(21).isHidden(), false, 'folder DOWN leg visible');
    assert.equal(coll.form.controlByReg(40).isHidden(), true, 'list UP leg hidden at page 0');
    assert.equal(coll.form.controlByReg(45).isHidden(), false, 'list DOWN leg visible for total 60');

    const rec = recordingCtx();
    const ops = drawTrace(rec.ctx, coll.form, fakeAssets());
    assertNoWireframes(rec.fills, ops);

    // Case-tab folder icons: slot 0 selected -> 41, slot 1 unselected -> 0.
    const folderIcons = ops.filter((op) => op.kind === 'image' && op.role === 'folderIcon');
    assert.deepEqual(folderIcons.map((op) => [op.setNo, op.imgNo]), [[21, 41], [21, 0], [21, 2]]);
    assert.deepEqual(
      ops.filter((op) => op.kind === 'image' && op.role === 'folderUnread').map((op) => [op.x, op.y]),
      [[238, 181]],
    );

    const selFolder = findTextOp(ops, '메인스트림');
    const unselFolder = findTextOp(ops, '위기의 남자');
    assert.equal(selFolder.color, '#ffe700');
    assert.equal(selFolder.outlineColor, '#b97000');
    assert.equal(unselFolder.color, '#b2b810');
    assert.equal(unselFolder.outlineColor, '#321e00');
    assert.equal(findTextOp(ops, '잠긴폴더'), null, 'locked folder name never leaks');
    assert.equal(ops.filter((op) => op.kind === 'text' && op.role === 'folderTitle' && op.text === '??????').length, 1);
    assert.deepEqual(findNumberOps(ops, 'folderUnlocked').map((op) => op.value), [10, 44, 0]);
    assert.deepEqual(findNumberOps(ops, 'folderTotal').map((op) => op.value), [60, 44, 5]);
    assert.equal(findImageOps(ops, 18, 16).length, 3, 'folder slashes painted');

    const rowTitle = findTextOp(ops, '사건0');
    assert.equal(rowTitle.x, 510);
    assert.equal(rowTitle.color, '#c78716');
    assert.equal(rowTitle.outlineColor, '#361c0b');
    assert.equal(findTextOp(ops, 'SECRETROW'), null, 'locked row title never leaks');
    const lockedRow = ops.find((op) => op.kind === 'text' && op.role === 'itemTitle' && op.text === '??????');
    assert.equal(lockedRow.x, 510);
    assert.equal(lockedRow.color, '#828282');
    assert.deepEqual(
      ops.filter((op) => op.kind === 'image' && op.role === 'rowIcon').map((op) => [op.setNo, op.imgNo, op.x, op.y]),
      [[18, 13, 455, 186], [18, 1, 455, 258]],
    );
    assert.deepEqual(
      findNumberOps(ops, 'rowNumber').map((op) => [op.baseImg, op.value]),
      [[19, 1], [21, 2]],
    );
    assert.equal(findNumberOps(ops, 'listUnlocked')[0].value, 10);
    assert.equal(findNumberOps(ops, 'listTotal')[0].value, 60);
    assert.equal(findImageOps(ops, 18, 10).filter((op) => op.role === 'folderPip')[0].x, 165);
    assert.equal(findImageOps(ops, 18, 10).filter((op) => op.role === 'listPip')[0].x, 390);

    // Location/misc tabs use index*2 + selected for folder icons; scrolling shows UP legs.
    for (const tab of [2, 3]) {
      const theater = createCflUiCollectionForm(realParsedForm(57), {
        surface: SURFACE,
        activeTab: tab,
        folderStart: 1,
        listPage: 1,
        folders,
        rows,
      });
      assert.equal(theater.form.controlByReg(16).isHidden(), false, `tab ${tab} folder UP leg visible`);
      assert.equal(theater.form.controlByReg(40).isHidden(), false, `tab ${tab} list UP leg visible`);
      const tOps = drawTrace(recordingCtx().ctx, theater.form, fakeAssets());
      const tIcons = tOps.filter((op) => op.kind === 'image' && op.role === 'folderIcon');
      assert.deepEqual(tIcons.map((op) => op.imgNo), [1, 2], `tab ${tab} folder icon indices`);
    }
  });
  assert.equal(getRop5FontMetrics(), null);
});

test('wave3b-collection: Form 15 detail popup renders backdrop, header, body, rules, digits, image, and close leg', () => {
  withFontMetrics(() => {
    const seen = [];
    const assets = fakeAssets(seen);
    const rec = recordingCtx();
    const coll = createCflUiCollectionForm(realParsedForm(15), {
      surface: SURFACE,
      title: '홍길동이름',
      categoryLabel: '문화',
      bodyText: '형사 설명 본문',
      itemIndex: 1,
      itemTotal: 20,
      imageSetNo: 44,
      imageNo: 2,
      imageW: 80,
      imageH: 120,
    });
    assert.equal(coll.formId, 15);
    for (const reg of [4, 13, 17]) {
      assert.equal(coll.form.controlByReg(reg).isHidden(), false, `Form 15 rest reg ${reg} visible`);
    }
    assert.equal(coll.form.controlByReg(22).isHidden(), false, 'Form 15 close appear leg (263:1) starts visible');
    assert.equal(coll.form.controlByReg(21).isHidden(), true, 'Form 15 close idle leg (263:0) starts hidden');

    const ops = drawTrace(rec.ctx, coll.form, assets);
    assertNoWireframes(rec.fills, ops);

    const backdrop = ops.find((op) => op.kind === 'rect' && op.role === 'backdrop');
    assert.equal(backdrop.color, '#000000');
    assert.deepEqual(backdrop.box, [0, 0, 960, 640]);

    const detailImg = ops.find((op) => op.kind === 'image' && op.role === 'detailImage');
    assert.ok(detailImg, 'detail image emitted');
    assert.equal(detailImg.setNo, 44);
    assert.equal(detailImg.imgNo, 2);
    assert.ok(rec.draws.some((args) => args[0] === assets.drawable), 'unwrapped drawable reaches drawImage');
    assert.ok(rec.draws.every((args) => args[0] !== assets.wrapper), 'wrapper never reaches drawImage');

    const title = findTextOp(ops, '홍길동이름');
    assert.equal(title.color, '#ffd200');
    assert.equal(title.outlineColor, '#380801');
    assert.equal(title.fontSlot, 0);
    assert.deepEqual(title.box, [210, 2, 500, 50]);

    const category = findTextOp(ops, '문화');
    assert.equal(category.color, '#f0a647');
    assert.equal(category.outlineColor, '#3c0e03');
    assert.equal(category.fontSlot, 1);

    const body = findTextOp(ops, '형사 설명 본문');
    assert.equal(body.color, '#ffffff');
    assert.equal(body.outlineColor, '#000000');
    assert.equal(body.fontSlot, 0);
    assert.deepEqual(body.box, [62, 243, 836, 63]);

    assert.equal(findImageOps(ops, 17, 25).length, 6, '6 left rule caps');
    assert.equal(findImageOps(ops, 17, 26).length, 6, '6 middle rules');
    assert.equal(findImageOps(ops, 17, 27).length, 6, '6 right rule caps');
    assert.equal(findImageOps(ops, 17, 22).length, 1, 'bottom bar 17:22');
    assert.deepEqual(
      ops.filter((op) => op.kind === 'image' && op.role === 'indexDigit').map((op) => op.imgNo),
      [2, 2, 3],
      'index 001 uses per-glyph 17:(2+digit)',
    );
    assert.deepEqual(
      ops.filter((op) => op.kind === 'image' && op.role === 'totalDigit').map((op) => op.srcRect[0]),
      [0, 16, 0],
      'total 020 slices 17:18 strip',
    );

    // Appear -> idle transition on Form 15 close X (22 -> 21).
    assert.equal(coll.form.controlByReg(22).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true);
    assert.equal(coll.form.controlByReg(22).isHidden(), true);
    assert.equal(coll.form.controlByReg(21).isHidden(), false);

    // Empty optional fields omit image/title/category/body ops cleanly.
    const blank = createCflUiCollectionForm(realParsedForm(15), { surface: SURFACE });
    const blankOps = drawTrace(recordingCtx().ctx, blank.form, fakeAssets());
    assert.equal(blankOps.some((op) => op.role === 'detailImage'), false);
    assert.equal(blankOps.some((op) => op.role === 'detailTitle'), false);
    assert.equal(blankOps.some((op) => op.role === 'detailCategory'), false);
    assert.equal(blankOps.some((op) => op.role === 'detailBody'), false);
  });
  assert.equal(getRop5FontMetrics(), null);
});

function m2CollectionState() {
  const item = (idx, unlocked, extra = {}) => Object.freeze({
    id: idx, title: `항목${idx}`, unlocked, description: '설명', ...extra,
  });
  return Object.freeze({
    activeCategory: 0,
    selectedIndex: 0,
    labels: Object.freeze({}),
    items: Object.freeze({
      0: Object.freeze([item(0, true, { tag: '갑' }), item(1, false, { tag: '갑' }), item(2, true, { tag: '을' }), item(3, true, { tag: '병' })]),
      1: Object.freeze([item(0, true)]),
      2: Object.freeze([]),
      3: Object.freeze([]),
    }),
    counts: Object.freeze({
      total: 5, unlocked: 4,
      byCategory: Object.freeze({
        0: Object.freeze({ unlocked: 3, total: 4 }),
        1: Object.freeze({ unlocked: 1, total: 1 }),
        2: Object.freeze({ unlocked: 0, total: 0 }),
        3: Object.freeze({ unlocked: 0, total: 0 }),
      }),
    }),
  });
}

test('m2-p5: Form 15 wiring + detail rows page prev/next over valid entries', () => {
  assert.equal(rop5WiringForForm(15), COMMON_INFO_WIRING);
  const ev1 = COMMON_INFO_WIRING.filter((r) => r.event === 1).map((r) => r.reg);
  assert.deepEqual(ev1, [1, 25, 26, 27, 28]);
  const form15 = createCflUiCollectionForm(realParsedForm(15), { surface: SURFACE }).form;
  assert.deepEqual(form15.controlByReg(25).rect, { x: 0, y: 100, w: 100, h: 540 });
  assert.deepEqual(form15.controlByReg(26).rect, { x: 860, y: 100, w: 100, h: 540 });
  assert.deepEqual(form15.controlByReg(27).rect, { x: 830, y: 0, w: 130, h: 130 });

  const view = createRoP5CollectionView(m2CollectionState(), { tab: 'detail', selected: 0, pageSize: 2 });
  const rows = roP5CollectionViewRows(view, 960, 640);
  const prev = rows.find((r) => r.kind === 'detail-prev');
  const next = rows.find((r) => r.kind === 'detail-next');
  assert.ok(prev && next, 'detail tab carries Form 15 page rows');
  assert.equal(prev.panel, 'pnlLeftPageBtn');
  assert.equal(next.panel, 'pnlRightPageBtn');
  assert.deepEqual(prev.rect, { x: 0, y: 100, w: 100, h: 540 });
  assert.deepEqual(next.rect, { x: 860, y: 100, w: 100, h: 540 });

  const stepped = roP5CollectionActivate(view, next);
  assert.equal(stepped.view.selected, 2, 'next skips the locked entry (valid-index step)');
  assert.ok(stepped.fx.some((e) => e.type === 'sound' && e.id === 34), '__SetPageScrollDir sound 34');
  assert.ok(stepped.fx.some((e) => e.type === 'collection-detail-page' && e.index === 2));
  const back = roP5CollectionActivate(stepped.view, prev);
  assert.equal(back.view.selected, 0);
  const wrapped = roP5CollectionActivate(stepped.view, next);
  assert.equal(wrapped.view.selected, 3);
  const wrappedBack = roP5CollectionActivate(wrapped.view, next);
  assert.equal(wrappedBack.view.selected, 0, 'next wraps to the first valid entry');
});

test('m2-p5: Form 58 common press drives tabs/scrolls/profile/cancel', () => {
  assert.equal(rop5WiringForForm(58), COLLECTION_COMMON_WIRING);
  const ev1Regs = COLLECTION_COMMON_WIRING.filter((r) => r.event === 1).map((r) => r.reg);
  assert.deepEqual(ev1Regs, [50, 51, 52, 53, 54, 56, 57, 58, 59, 60, 61, 62, 63, 65, 66, 67, 68, 69, 71, 72, 73, 74]);

  const view = createRoP5CollectionView(m2CollectionState(), { tab: 'character', pageSize: 2 });
  const inert = rop5CollectionCommonPress(view, 51, 1);
  assert.equal(inert.view, view, 'touch type 1 only swaps sprites natively');
  assert.deepEqual(inert.fx, []);

  const tabbed = rop5CollectionCommonPress(view, 52);
  assert.equal(tabbed.view.tab, 'case');
  assert.ok(tabbed.fx.some((e) => e.type === 'sound' && e.id === 24));

  const pageDown = rop5CollectionCommonPress(view, 68);
  assert.equal(pageDown.view.page, 1, 'file scroll down steps the page');
  const pageFloor = rop5CollectionCommonPress(pageDown.view, 68);
  assert.ok(pageFloor.fx.some((e) => e.type === 'refusal' && e.reason === 'rop5-collection-page-max'));

  // CharForm folder scroll (kind 1) steps the 3-portrait window by one
  // (4 characters => last full-window start is 1), then refuses at max.
  const folder = rop5CollectionCommonPress(view, 66);
  assert.equal(folder.view.charStart, 1, 'folder scroll down steps the character window');
  assert.ok(folder.fx.some((e) => e.type === 'collection-folder-scroll' && e.start === 1));
  const folderFloor = rop5CollectionCommonPress(folder.view, 66);
  assert.equal(folderFloor.view, folder.view, 'character window cannot scroll past the last full window');
  assert.ok(folderFloor.fx.some((e) => e.type === 'refusal' && e.reason === 'rop5-collection-folder-max'));

  const profile = rop5CollectionCommonPress(view, 69);
  assert.equal(profile.view.dossierMode, 0, 'ProfileBtn toggles dossier mode');
  assert.ok(profile.fx.some((e) => e.type === 'sound' && e.id === 28));

  const closed = rop5CollectionCommonPress(view, 50);
  assert.ok(closed.fx.some((e) => e.type === 'close'));
  assert.ok(closed.fx.some((e) => e.type === 'sound' && e.id === 18));
});
