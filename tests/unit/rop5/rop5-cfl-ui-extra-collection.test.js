// @ts-check
/**
 * Room of Prey 5 — `cfl-ui` Extra (48-52) & Collection (55-58) adapters.
 *
 * Loads the real shipped `gameui.png` blobs (Forms 48/49/55/56 via
 * `1_47`/`1_48`/`1_54`/`1_55`, plus Form 58 for the tab rail) and pins:
 * the `#00436f` alpha-128 scrim + footer ops, 38px item/profile texts on
 * 960x640, release-inside-only keypress callbacks, the Form 56 leave
 * anti-hack invariant (only the top two visible unlocked/unread notes),
 * per-instance isolation, and the pure-draw invariant over 10 draws.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import {
  CFL_UI_EVENT,
  CFL_UI_TOUCH_TYPE,
  drawCflUiForm,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiExtraForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/extra-form.js';
import { createCflUiCollectionForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/collection-form.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { getRop5FontMetrics, setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const FORMS_DIR = path.join(ROOT, 'src', 'packs', 'rop5', 'ui', 'cfl-ui', 'forms');

afterEach(() => {
  setRop5FontMetrics(null);
});

/** Run `fn` with the real FreeType metrics installed, always cleared after. */
function withFontMetrics(fn) {
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    return fn();
  } finally {
    setRop5FontMetrics(null);
  }
}

/** Parse one real shipped gameui blob (Form id -> `1_<id-1>.bin`). */
function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

const PARSED_48 = realParsedForm(48);
const PARSED_49 = realParsedForm(49);
const PARSED_55 = realParsedForm(55);
const PARSED_56 = realParsedForm(56);
const PARSED_58 = realParsedForm(58);

/** Minimal recording 2d context (same duck type as the hub-forms test). */
function recordingCtx() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textBaseline: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    drawImage() {},
    fillRect() {},
    fillText() {},
    strokeText() {},
    measureText(text) { return { width: Array.from(String(text)).length * 10 }; },
    beginPath() {},
    rect() {},
    clip() {},
  };
}

/** Fake sprite/image assets: one 1-cut frame per set/data (draw-safe). */
function fakeAssets() {
  const spriteSet = () => ({
    frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
    links: [{ flags: 0, index: 0 }],
    spriteDatas: Array.from({ length: 64 }, () => ({
      cuts: [{ frame: 0, dx: 0, dy: 0, duration: 0, link: 0 }],
      cutCount: 1,
    })),
    datas: null,
  });
  return {
    spriteSet,
    spriteImage: () => ({ width: 8, height: 6 }),
    imageAt: () => ({ drawable: { width: 10, height: 12 }, w: 10, h: 12 }),
  };
}

/** Draw one adapter form and collect every trace op it emits. */
function drawOps(form) {
  const ops = [];
  drawCflUiForm(recordingCtx(), form, fakeAssets(), { traceSink: (op) => ops.push(op) });
  return ops;
}

/** @param {any[]} ops @param {string} text first text op with this copy */
function findText(ops, text) {
  return ops.find((op) => op.kind === 'text' && op.text === text) ?? null;
}

const CANONICAL_OP_KINDS = new Set(['sprite', 'image', 'text', 'rect', 'number']);

/** @param {any} value @returns {boolean} true for a 4-element integer `[x, y, w, h]` tuple */
function isInt4(value) {
  return Array.isArray(value) && value.length === 4 && value.every((n) => Number.isInteger(n));
}

/**
 * Assert every op conforms to canonical `rop5-draw-trace-v1` shape:
 * canonical kind, integer alpha byte `0..255`, 4-tuple integer `clip`,
 * 4-tuple integer `box` on `text`/`rect`/`number` (and when present on
 * `sprite`/`image`), string `'source-over'` blend, and boolean `flip`
 * on `sprite`/`image` (and whenever present).
 * @param {any[]} ops @param {string} label @param {{ allowEmpty?: boolean }} [opts]
 */
function assertCanonicalOps(ops, label, opts = {}) {
  if (!opts.allowEmpty) {
    assert.ok(ops.length > 0, `${label}: emitted at least one op`);
  }
  ops.forEach((op, index) => {
    const tag = `${label}[${index}] (${String(op?.kind)})`;
    assert.ok(CANONICAL_OP_KINDS.has(op.kind), `${tag}: canonical op kind`);
    assert.ok(
      Number.isInteger(op.alpha) && op.alpha >= 0 && op.alpha <= 255,
      `${tag}: alpha is an integer byte 0..255`,
    );
    if (op.kind === 'sprite' || op.kind === 'image') {
      assert.equal(typeof op.flip, 'boolean', `${tag}: flip is boolean`);
      if ('box' in op) assert.ok(isInt4(op.box), `${tag}: box is a 4-element integer array`);
    } else {
      assert.ok(isInt4(op.box), `${tag}: box is a 4-element integer array`);
      if ('flip' in op) assert.equal(typeof op.flip, 'boolean', `${tag}: flip is boolean`);
    }
    assert.ok(isInt4(op.clip), `${tag}: clip is a 4-element integer array`);
    assert.equal(typeof op.blend, 'string', `${tag}: blend is string`);
    assert.equal(op.blend, 'source-over', `${tag}: blend is source-over`);
  });
}

/**
 * Assert zero duplicate text ops per draw keyed by `(panel, role, text)`.
 * @param {any[]} ops @param {string} label
 */
function assertNoDuplicateTextOps(ops, label) {
  const seen = new Set();
  for (const op of ops) {
    if (op.kind !== 'text') continue;
    const key = `${op.panel}|${op.role}|${op.text}`;
    assert.ok(!seen.has(key), `${label}: duplicate text op for ${key}`);
    seen.add(key);
  }
}

/** Fire a KEYPRESS touch phase on a control; returns the handler result. */
function fireKey(ctrl, touchType) {
  assert.ok(ctrl, 'control exists for keypress');
  return ctrl.fireEvent(CFL_UI_EVENT.KEYPRESS, {
    sender: ctrl, touchType, regIndex: ctrl.regIndex ?? null,
  });
}

const RELEASE_IN = CFL_UI_TOUCH_TYPE.RELEASE_IN;
const PRESS = CFL_UI_TOUCH_TYPE.PRESS;

/** Fresh four-note set from the spec leave case (ids n0..n3). */
function specNotes() {
  return [
    { id: 'n0', unlocked: true, read: false, title: '첫 번째 기록' },
    { id: 'n1', unlocked: false, read: false, title: '잠긴 기록' },
    { id: 'n2', unlocked: true, read: false, title: '세 번째 기록' },
    { id: 'n3', unlocked: true, read: false, title: '네 번째 기록' },
  ];
}

test('extra factories: both adapters are functions returning the exposed shape', () => {
  assert.equal(typeof createCflUiExtraForm, 'function');
  assert.equal(typeof createCflUiCollectionForm, 'function');
  const extra = createCflUiExtraForm(PARSED_48, { surface: SURFACE });
  assert.equal(extra.formId, 48);
  assert.ok(extra.form);
  assert.equal(typeof extra.getState, 'function');
  assert.equal(typeof extra.setState, 'function');
  const coll = createCflUiCollectionForm(PARSED_55, { surface: SURFACE });
  assert.equal(coll.formId, 55);
  assert.equal(typeof coll.leave, 'function');
  assert.deepEqual(extra.getState(), {
    formId: 48, unlocked: 0, total: 254, items: [], selectedIndex: 0,
  });
  assert.deepEqual(coll.getState(), {
    formId: 55, unlocked: 0, total: 544, notes: [], scrollIndex: 0,
  });
});

test('extra Form 48: scrim rect, footer ops at 390/547 with fixture clip, category & close on release-in only', () => {
  withFontMetrics(() => {
    const categories = [];
    const closes = [];
    const extra = createCflUiExtraForm(PARSED_48, {
      surface: SURFACE,
      formId: 48,
      unlocked: 8,
      total: 254,
      onSelectCategory: (arg) => { categories.push(arg); },
      onClose: (arg) => { closes.push(arg); },
    });
    assert.equal(extra.form.formId, 48);
    const closeCtrl = extra.form.controlByReg(73);
    const endingCtrl = extra.form.controlByReg(74);
    const soundCtrl = extra.form.controlByReg(77);
    assert.ok(closeCtrl && endingCtrl && soundCtrl, 'Form 48 hub regs 73/74/77 exist');

    assert.equal(fireKey(endingCtrl, PRESS), false);
    assert.equal(fireKey(closeCtrl, PRESS), false);
    assert.equal(categories.length, 0, 'PRESS never fires a category');
    assert.equal(closes.length, 0, 'PRESS never closes');

    assert.equal(fireKey(endingCtrl, RELEASE_IN), true);
    assert.equal(fireKey(soundCtrl, RELEASE_IN), true);
    assert.deepEqual(categories.map((arg) => arg.category), [0, 3]);
    assert.deepEqual(categories.map((arg) => arg.key), ['ending', 'soundtrack']);
    assert.equal(fireKey(closeCtrl, RELEASE_IN), true);
    assert.deepEqual(closes, [{ reason: 'cancel' }]);
    closeCtrl.fireEvent(CFL_UI_EVENT.SPRITE_END, {});
    assert.deepEqual(closes, [{ reason: 'cancel' }, { reason: 'sprite-end' }]);

    const ops = drawOps(extra.form);
    assertCanonicalOps(ops, 'Extra Form 48');
    assertNoDuplicateTextOps(ops, 'Extra Form 48');
    const rects = ops.filter((op) => op.kind === 'rect' && op.color === '#00436f');
    assert.equal(rects.length, 1, 'exactly one scrim rect per draw');
    assert.equal(rects[0].alphaByte, 128);
    assert.equal(rects[0].alpha, 128, 'scrim alpha is canonical byte 128');
    assert.deepEqual(rects[0].box, [0, 0, 960, 640]);
    assert.deepEqual(rects[0].clip, [0, 0, 960, 640]);
    assert.equal(rects[0].blend, 'source-over');

    const label = findText(ops, '엑스트라 달성도');
    assert.ok(label, 'footer label op emitted');
    assert.equal(label.box[0], 390);
    assert.deepEqual(label.box, [390, 591, 341, 24]);
    assert.deepEqual(label.clip, [354, 587, 341, 32]);
    assert.equal(label.alpha, 255);
    assert.equal(label.blend, 'source-over');
    assert.equal(label.fontSize, 20);
    assert.equal(label.fontSlot, 1);
    assert.equal(label.color, '#0c84c8');
    assert.equal(label.outlineColor, '#000000');

    const rate = findText(ops, '3% (8/254)');
    assert.ok(rate, 'footer percentage op emitted (floor pct)');
    assert.equal(rate.box[0], 547);
    assert.deepEqual(rate.box, [547, 591, 341, 24]);
    assert.deepEqual(rate.clip, [354, 587, 341, 32]);
    assert.equal(rate.alpha, 255);
    assert.equal(rate.blend, 'source-over');
    assert.equal(rate.fontSize, 20);
    assert.equal(rate.fontSlot, 1);
    assert.equal(rate.color, '#84e4f5');
    assert.equal(rate.outlineColor, '#000000');

    // Form 48 rest hydration: base sprites visible, overlays & duplicate 30:0/30:2 badges hidden.
    for (const reg of [2, 6, 9, 12, 15, 18, 25, 32, 39, 46, 49, 52, 55, 62, 65, 68]) {
      assert.equal(extra.form.controlByReg(reg).isHidden(), false, `rest sprite reg ${reg} visible`);
    }
    for (const reg of [3, 4, 5, 7, 8, 10, 11, 13, 14, 16, 17, 19, 20, 21, 69, 70]) {
      assert.equal(extra.form.controlByReg(reg).isHidden(), true, `overlay sprite reg ${reg} hidden`);
    }
    for (const reg of [22, 24, 29, 31, 36, 38, 43, 45]) {
      assert.equal(extra.form.controlByReg(reg).parent.isHidden(), true, `dup badge parent of reg ${reg} hidden`);
    }
    for (const reg of [23, 30, 37, 44]) {
      assert.equal(extra.form.controlByReg(reg).parent.isHidden(), false, `1-digit badge parent of reg ${reg} visible`);
    }

    // Wider inherited arg.clip on footer panel still preserves explicit [354, 587, 341, 32].
    const wideOps = [];
    extra.form.controlByReg(71).fireEvent(CFL_UI_EVENT.DRAW, {
      sender: extra.form.controlByReg(71),
      form: extra.form,
      stage: 1,
      clip: [0, 0, 960, 640],
      traceSink: (op) => wideOps.push(op),
    });
    assert.deepEqual(findText(wideOps, '엑스트라 달성도')?.clip, [354, 587, 341, 32]);
    assert.deepEqual(findText(wideOps, '3% (8/254)')?.clip, [354, 587, 341, 32]);

    // Counter panels reg 58-61 are visible and preserve their native panel clips.
    const wideCounterOps = [];
    extra.form.controlByReg(60).fireEvent(CFL_UI_EVENT.DRAW, {
      sender: extra.form.controlByReg(60),
      form: extra.form,
      stage: 1,
      clip: [0, 0, 960, 640],
      traceSink: (op) => wideCounterOps.push(op),
    });
    assert.equal(wideCounterOps.length, 3, 'one counter panel emits unlocked, slash, total');
    for (const op of wideCounterOps) {
      assert.deepEqual(op.clip, [574, 411, 99, 21], 'counter clip stays clamped to native reg 60 rect');
    }
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('extra Form 48: SET_507 counters and SET_32 badges emit canonical ops, paint drawImage, and respect z-order', () => {
  const drawCalls = [];
  const requestedImages = [];
  const ctx = {
    ...recordingCtx(),
    drawImage(...args) { drawCalls.push(args); },
  };
  const assets = {
    ...fakeAssets(),
    imageAt(setNo, imgNo) {
      requestedImages.push([setNo, imgNo]);
      if (setNo === 507 && imgNo === 13) return { drawable: { tag: '507:13', width: 110, height: 21 }, w: 110, h: 21 };
      if (setNo === 507 && imgNo === 14) return { drawable: { tag: '507:14', width: 11, height: 21 }, w: 11, h: 21 };
      if (setNo === 32 && imgNo === 1) return { drawable: { tag: '32:1', width: 110, height: 16 }, w: 110, h: 16 };
      return { drawable: { width: 10, height: 12 }, w: 10, h: 12 };
    },
  };
  withFontMetrics(() => {
    const extra = createCflUiExtraForm(PARSED_48, {
      surface: SURFACE,
      formId: 48,
      unlocked: 8,
      total: 254,
    });
    const ops = [];
    drawCflUiForm(ctx, extra.form, assets, { traceSink: (op) => ops.push(op) });
    assertCanonicalOps(ops, 'Extra Form 48 counters');
    assertNoDuplicateTextOps(ops, 'Extra Form 48 counters');

    // Four SET_32 unread badges (digits 1, value 2) sit directly after each SET_30:1 sprite.
    const badgeNums = ops.filter((op) => op.kind === 'number' && op.setNo === 32);
    assert.equal(badgeNums.length, 4, 'exactly 4 SET_32 badge number ops');
    assert.deepEqual(
      badgeNums.map((op) => ({ box: op.box, clip: op.clip, value: op.value, baseImg: op.baseImg, digits: op.digits, align: op.align, leadingZero: op.leadingZero })),
      [
        { box: [328, 243, 11, 16], clip: [317, 234, 11, 16], value: 2, baseImg: 1, digits: 1, align: 2, leadingZero: false },
        { box: [501, 243, 11, 16], clip: [490, 234, 11, 16], value: 2, baseImg: 1, digits: 1, align: 2, leadingZero: false },
        { box: [678, 243, 11, 16], clip: [667, 234, 11, 16], value: 2, baseImg: 1, digits: 1, align: 2, leadingZero: false },
        { box: [845, 243, 11, 16], clip: [834, 234, 11, 16], value: 2, baseImg: 1, digits: 1, align: 2, leadingZero: false },
      ],
    );
    for (const badge of badgeNums) {
      const idx = ops.indexOf(badge);
      assert.equal(ops[idx - 1]?.kind, 'sprite', 'badge numeral follows its sprite');
      assert.equal(ops[idx - 1]?.setNo, 30, 'badge numeral follows SET_30 sprite');
      assert.equal(ops[idx - 1]?.dataIdx, 1, '1-digit badge uses SET_30:1');
    }

    // Four SET_507 counter groups (unlocked + slash + total = 12 ops) sit between baked titles and rail/header/footer.
    const counterOps = ops.filter((op) => op.setNo === 507);
    assert.equal(counterOps.length, 12, 'exactly 12 SET_507 counter ops (8 number + 4 slash image)');
    assert.deepEqual(
      counterOps.filter((op) => op.kind === 'number').map((op) => [op.value, op.digits, op.box, op.clip]),
      [
        [2, 2, [252, 411, 22, 21], [252, 411, 55, 21]],
        [55, 2, [285, 411, 22, 21], [252, 411, 55, 21]],
        [2, 2, [422, 411, 22, 21], [422, 411, 55, 21]],
        [47, 2, [455, 411, 22, 21], [422, 411, 55, 21]],
        [2, 2, [596, 411, 22, 21], [574, 411, 99, 21]],
        [113, 3, [629, 411, 33, 21], [574, 411, 99, 21]],
        [2, 2, [763, 411, 22, 21], [763, 411, 55, 21]],
        [39, 2, [796, 411, 22, 21], [763, 411, 55, 21]],
      ],
    );
    assert.deepEqual(
      counterOps.filter((op) => op.kind === 'image').map((op) => [op.imgNo, op.x, op.y, op.w, op.h, op.align, op.clip]),
      [
        [14, 274, 411, 11, 21, 9, [252, 411, 55, 21]],
        [14, 444, 411, 11, 21, 9, [422, 411, 55, 21]],
        [14, 618, 411, 11, 21, 9, [574, 411, 99, 21]],
        [14, 785, 411, 11, 21, 9, [763, 411, 55, 21]],
      ],
    );
    const lastTitleIdx = ops.findLastIndex((op) => op.kind === 'sprite' && op.setNo === 465 && op.dataIdx === 28);
    const firstRailIdx = ops.findIndex((op) => op.kind === 'sprite' && op.setNo === 22 && op.dataIdx === 0);
    assert.ok(lastTitleIdx >= 0 && firstRailIdx > lastTitleIdx, 'baked titles precede left rail');
    for (const op of counterOps) {
      const idx = ops.indexOf(op);
      assert.ok(idx > lastTitleIdx && idx < firstRailIdx, 'SET_507 counter op sits strictly between titles and rail');
    }

    // Real Canvas2D drawImage painting occurred for SET_32:1, SET_507:13, and SET_507:14.
    assert.ok(requestedImages.some(([s, i]) => s === 32 && i === 1), 'requested SET_32:1 strip');
    assert.ok(requestedImages.some(([s, i]) => s === 507 && i === 13), 'requested SET_507:13 strip');
    assert.ok(requestedImages.some(([s, i]) => s === 507 && i === 14), 'requested SET_507:14 slash');
    assert.ok(drawCalls.some((args) => args[0]?.tag === '32:1'), 'painted SET_32:1 to ctx.drawImage');
    assert.ok(drawCalls.some((args) => args[0]?.tag === '507:13' && args[5] === 252 && args[6] === 411), 'painted cat 0 unlocked digits at (252,411)');
    assert.ok(drawCalls.some((args) => args[0]?.tag === '507:13' && args[1] === 55 && args[5] === 285 && args[6] === 411), 'painted cat 0 total digit 5 at (285,411)');
    assert.ok(drawCalls.some((args) => args[0]?.tag === '507:14' && args[1] === 274 && args[2] === 411), 'painted cat 0 slash at (274,411)');

    // Custom categoryCounts and unreadCounts update footer, counters, and badge width variants cleanly.
    const customCounts = [[0, 42], [2, 54], [5, 114], [1, 44]];
    const custom = createCflUiExtraForm(PARSED_48, {
      surface: SURFACE,
      categoryCounts: customCounts,
      unreadCounts: [0, 3, 12, 105],
    });
    customCounts[0][0] = 99;
    assert.equal(custom.getState().unlocked, 8, 'sum derived from categoryCounts');
    assert.equal(custom.getState().total, 254, 'total sum derived from categoryCounts');
    assert.equal(custom.getState().categoryCounts[0][0], 0, 'constructor clones caller categoryCounts');
    const customOps = drawOps(custom.form);
    assertCanonicalOps(customOps, 'Extra Form 48 custom counts');
    assert.ok(findText(customOps, '3% (8/254)'), 'footer uses derived sum');
    assert.deepEqual(
      customOps.filter((op) => op.setNo === 507 && op.kind === 'number').map((op) => op.value),
      [0, 42, 2, 54, 5, 114, 1, 44],
    );
    assert.deepEqual(
      customOps.filter((op) => op.setNo === 32 && op.kind === 'number').map((op) => [op.value, op.digits]),
      [[3, 1], [12, 2], [105, 3]],
    );
    for (const reg of [22, 23, 24]) {
      assert.equal(custom.form.controlByReg(reg).parent.isHidden(), true, `cat 0 unread=0 hides badge reg ${reg}`);
    }
    assert.equal(custom.form.controlByReg(30).parent.isHidden(), false, 'cat 1 unread=3 shows 1-digit badge');
    assert.equal(custom.form.controlByReg(36).parent.isHidden(), false, 'cat 2 unread=12 shows 2-digit badge');
    assert.equal(custom.form.controlByReg(45).parent.isHidden(), false, 'cat 3 unread=105 shows 3-digit badge');
    const stateCopy = custom.getState();
    stateCopy.categoryCounts[1][0] = 999;
    stateCopy.unreadCounts[1] = 999;
    assert.equal(custom.getState().categoryCounts[1][0], 2, 'mutating getState categoryCounts never aliases');
    assert.equal(custom.getState().unreadCounts[1], 3, 'mutating getState unreadCounts never aliases');
    custom.setState({ categoryCounts: [[1, 10], [2, 20], [3, 30], [4, 40]], unreadCounts: [0, 0, 0, 0] });
    assert.equal(custom.getState().unlocked, 10);
    assert.equal(custom.getState().total, 100);
    assert.equal(drawOps(custom.form).filter((op) => op.setNo === 32).length, 0, 'setState unreadCounts=0 clears badges');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('extra Form 49: item title/description at 38px, replay & row select on release-in only', () => {
  withFontMetrics(() => {
    const plays = [];
    const selects = [];
    const closes = [];
    const items = [
      { title: '빗나간 추궁', description: '첫 엔딩 설명', unlocked: true },
      { title: '잃어버린 표적', description: '두 번째 엔딩 설명', unlocked: true },
    ];
    const extra = createCflUiExtraForm(PARSED_49, {
      surface: SURFACE,
      formId: 49,
      items,
      selectedIndex: 0,
      onReplay: (arg) => { plays.push(arg); },
      onSelectItem: (arg) => { selects.push(arg); },
      onClose: (arg) => { closes.push(arg); },
    });
    assert.equal(extra.formId, 49);
    assert.equal(extra.form.formId, 49);

    const ops = drawOps(extra.form);
    assertCanonicalOps(ops, 'Extra Form 49');
    assertNoDuplicateTextOps(ops, 'Extra Form 49');
    const title = findText(ops, '빗나간 추궁');
    assert.ok(title, 'item title op emitted');
    assert.equal(title.fontSize, 38, 'item title at slot-0 38px on 960x640');
    assert.equal(title.fontSlot, 0);
    assert.deepEqual(title.box, [580, 142, 350, 50]);
    assert.deepEqual(title.clip, [485, 123, 475, 360]);
    const row1Title = findText(ops, '잃어버린 표적');
    assert.equal(row1Title.fontSize, 38);
    assert.deepEqual(row1Title.box, [580, 214, 350, 50]);
    assert.deepEqual(row1Title.clip, [485, 123, 475, 360]);
    const desc = findText(ops, '첫 엔딩 설명');
    assert.ok(desc, 'selected item description op emitted');
    assert.equal(desc.fontSize, 38, 'item description at slot-0 38px on 960x640');
    assert.deepEqual(desc.box, [122, 194, 308, 235]);
    assert.ok(
      ops.filter((op) => op.kind === 'rect' && op.color === '#00436f').length >= 1,
      'Form 49 also paints the scrim rect',
    );

    const replayCtrl = extra.form.controlByReg(26);
    assert.ok(replayCtrl, 'Form 49 replay reg 26 exists');
    assert.equal(fireKey(replayCtrl, PRESS), false);
    assert.equal(plays.length, 0, 'PRESS never fires replay');
    assert.equal(fireKey(replayCtrl, RELEASE_IN), true);
    assert.equal(plays.length, 1);
    assert.equal(plays[0].kind, 'replay');

    const row1 = extra.form.controlByReg(46);
    assert.ok(row1, 'Form 49 second row reg exists');
    assert.equal(fireKey(row1, PRESS), false);
    assert.equal(selects.length, 0);
    assert.equal(fireKey(row1, RELEASE_IN), true);
    assert.equal(selects.length, 1);
    assert.equal(selects[0].index, 1, 'second row selects item index 1');
    assert.equal(extra.getState().selectedIndex, 1);

    fireKey(extra.form.controlByReg(67), RELEASE_IN);
    assert.deepEqual(closes, [{ reason: 'cancel' }]);
    extra.form.controlByReg(67).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
    assert.deepEqual(closes, [{ reason: 'cancel' }, { reason: 'sprite-end' }]);
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('collection Form 55: total-completion title at 38px (yellow) plus 20px percentage line', () => {
  withFontMetrics(() => {
    const coll = createCflUiCollectionForm(PARSED_55, {
      surface: SURFACE,
      formId: 55,
      unlocked: 173,
      total: 544,
    });
    assert.equal(coll.formId, 55);
    const ops = drawOps(coll.form);
    assertCanonicalOps(ops, 'Collection Form 55');
    assertNoDuplicateTextOps(ops, 'Collection Form 55');

    const title = findText(ops, '총 컬렉션 달성도');
    assert.ok(title, 'collection title op emitted');
    assert.equal(title.fontSize, 38, 'title at slot-0 38px on 960x640');
    assert.equal(title.fontSlot, 0);
    assert.equal(title.color, '#f2fa18');
    assert.equal(title.outlineColor, '#343a10');
    assert.deepEqual(title.box, [433, 162, 336, 50]);
    assert.deepEqual(title.clip, [433, 162, 336, 60]);
    assert.equal(title.alpha, 255);
    assert.equal(title.blend, 'source-over');

    const pct = findText(ops, '31% (173/544)');
    assert.ok(pct, 'percentage line op emitted (floor pct)');
    assert.equal(pct.fontSize, 20);
    assert.equal(pct.fontSlot, 1);
    assert.equal(pct.color, '#99b113');
    assert.equal(pct.outlineColor, '#4f560a');
    assert.deepEqual(pct.box, [776, 180, 176, 24]);
    assert.deepEqual(pct.clip, [784, 162, 176, 60]);
    assert.equal(pct.alpha, 255);
    assert.equal(pct.blend, 'source-over');

    // Form 55 rest hydration: base sprites visible, overlays hidden.
    for (const reg of [0, 3, 6]) {
      assert.equal(coll.form.controlByReg(reg).isHidden(), false, `Form 55 rest sprite reg ${reg} visible`);
    }
    for (const reg of [1, 2, 4, 5, 7, 8]) {
      assert.equal(coll.form.controlByReg(reg).isHidden(), true, `Form 55 overlay sprite reg ${reg} hidden`);
    }
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('collection Form 56 leave(): only top-two visible unlocked/unread notes are marked', () => {
  // scrollIndex 0: visible = [n0 unlocked, n1 locked] -> only n0 marked.
  const notes = specNotes();
  const markedCalls = [];
  const closes = [];
  const coll = createCflUiCollectionForm(PARSED_56, {
    surface: SURFACE,
    formId: 56,
    notes,
    scrollIndex: 0,
    onMarkRead: (ids) => { markedCalls.push(ids); },
    onClose: (arg) => { closes.push(arg); },
  });
  assert.equal(coll.formId, 56);
  const returned = coll.leave();
  assert.deepEqual(returned, ['n0']);
  assert.deepEqual(markedCalls, [['n0']], 'onMarkRead fires once with only n0');
  assert.deepEqual(closes, [{ reason: 'leave', markedRead: ['n0'] }]);
  const state0 = coll.getState();
  assert.equal(state0.notes[0].read, true, 'n0 read on the local copy');
  assert.equal(state0.notes[1].read, false, 'locked n1 is never marked');
  assert.equal(state0.notes[2].read, false, 'n2 outside the top two is untouched');
  assert.equal(state0.notes[3].read, false, 'n3 outside the top two is untouched');
  assert.equal(notes[0].read, false, 'caller array is not mutated (local copy only)');
  assert.equal(notes[2].read, false);

  // scrollIndex 2: visible = [n2, n3], both unlocked+unread -> both marked.
  const coll2 = createCflUiCollectionForm(PARSED_56, {
    surface: SURFACE,
    formId: 56,
    notes: specNotes(),
    scrollIndex: 2,
    onMarkRead: (ids) => { markedCalls.push(ids); },
    onClose: (arg) => { closes.push(arg); },
  });
  assert.deepEqual(coll2.leave(), ['n2', 'n3']);
  const state2 = coll2.getState();
  assert.deepEqual(state2.notes.map((n) => n.read), [false, false, true, true]);

  // A second leave on the same instance marks nothing further.
  const before = markedCalls.length;
  assert.deepEqual(coll2.leave(), []);
  assert.equal(markedCalls.length, before, 'onMarkRead stays silent when nothing is marked');

  // Index fallback: notes without ids mark by absolute list index.
  const byIndex = createCflUiCollectionForm(PARSED_56, {
    surface: SURFACE,
    notes: [
      { unlocked: true, read: false },
      { unlocked: true, read: true },
      { unlocked: true, read: false },
    ],
    scrollIndex: 0,
  });
  assert.equal(byIndex.formId, 56, 'formId falls back to the parsed blob form');
  assert.deepEqual(byIndex.leave(), [0], 'already-read index 1 is skipped');
});

test('collection Form 56: Cancel release-in invokes leave(); tabs on Form 58 fire onSelectTab', () => {
  const closes = [];
  const marked = [];
  const coll56 = createCflUiCollectionForm(PARSED_56, {
    surface: SURFACE,
    formId: 56,
    notes: specNotes(),
    scrollIndex: 0,
    onMarkRead: (ids) => { marked.push(ids); },
    onClose: (arg) => { closes.push(arg); },
  });
  const cancel = coll56.form.controlByReg(50);
  assert.ok(cancel, 'Form 56 cancel reg 50 exists');
  assert.equal(fireKey(cancel, PRESS), false);
  assert.equal(marked.length, 0, 'PRESS never leaves');
  assert.equal(fireKey(cancel, RELEASE_IN), true);
  assert.deepEqual(marked, [['n0']], 'Cancel on Form 56 marks via leave()');
  assert.deepEqual(closes, [{ reason: 'leave', markedRead: ['n0'] }]);

  const tabs = [];
  const closes58 = [];
  const coll58 = createCflUiCollectionForm(PARSED_58, {
    surface: SURFACE,
    formId: 58,
    onSelectTab: (arg) => { tabs.push(arg); },
    onClose: (arg) => { closes58.push(arg); },
  });
  assert.equal(coll58.formId, 58);
  assert.equal(fireKey(coll58.form.controlByReg(51), PRESS), false);
  assert.equal(tabs.length, 0, 'PRESS never selects a tab');
  assert.equal(fireKey(coll58.form.controlByReg(51), RELEASE_IN), true);
  assert.equal(fireKey(coll58.form.controlByReg(54), RELEASE_IN), true);
  assert.deepEqual(tabs.map((arg) => arg.category), [0, 3]);
  assert.deepEqual(tabs.map((arg) => arg.tab), ['character', 'misc']);
  fireKey(coll58.form.controlByReg(50), RELEASE_IN);
  assert.deepEqual(closes58, [{ reason: 'cancel' }]);
  coll58.form.controlByReg(50).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  assert.deepEqual(closes58, [{ reason: 'cancel' }, { reason: 'sprite-end' }]);
  const ops58 = drawOps(coll58.form);
  assertCanonicalOps(ops58, 'Collection Form 58', { allowEmpty: true });
  assertNoDuplicateTextOps(ops58, 'Collection Form 58');
});

test('extra & collection: per-instance isolation and setState/getState copy semantics', () => {
  const a = createCflUiExtraForm(PARSED_48, { surface: SURFACE, unlocked: 8, total: 254 });
  const b = createCflUiExtraForm(PARSED_48, { surface: SURFACE, unlocked: 0, total: 254 });
  a.setState({ unlocked: 127 });
  assert.equal(a.getState().unlocked, 127);
  assert.equal(b.getState().unlocked, 0, 'instance B untouched by A setState');
  const copy = a.getState();
  copy.unlocked = 999;
  copy.items.push({ title: '침입' });
  assert.equal(a.getState().unlocked, 127, 'mutating a getState copy never aliases state');
  assert.equal(a.getState().items.length, 0);

  const c1 = createCflUiCollectionForm(PARSED_56, {
    surface: SURFACE, notes: specNotes(), scrollIndex: 0,
  });
  const c2 = createCflUiCollectionForm(PARSED_56, {
    surface: SURFACE, notes: specNotes(), scrollIndex: 0,
  });
  c1.leave();
  assert.equal(c1.getState().notes[0].read, true);
  assert.equal(c2.getState().notes[0].read, false, 'leave on one instance never marks the other');
  c2.setState({ scrollIndex: 2 });
  assert.equal(c2.getState().scrollIndex, 2);
  assert.equal(c1.getState().scrollIndex, 0);
});

test('extra & collection: ten pure draws never mutate anim, idWord, or adapter state', () => {
  withFontMetrics(() => {
    const extra = createCflUiExtraForm(PARSED_48, {
      surface: SURFACE,
      unlocked: 8,
      total: 254,
      items: [{ title: '항목', description: '설명' }],
    });
    const coll = createCflUiCollectionForm(PARSED_56, {
      surface: SURFACE,
      notes: specNotes().map((note, idx) => (idx === 0 ? { ...note, value: '남' } : note)),
      scrollIndex: 0,
    });
    for (const adapter of [extra, coll]) {
      const sprite = adapter.form.regOrder.find((ctrl) => ctrl.anim !== null);
      assert.ok(sprite, 'form carries animated sprite controls');
      const before = {
        tick: sprite.anim.tick,
        cutIdx: sprite.anim.cutIdx,
        endFlag: sprite.anim.endFlag,
        idWord: sprite.idWord,
        hidden: sprite.isHidden(),
        state: adapter.getState(),
      };
      for (let i = 0; i < 10; i += 1) drawOps(adapter.form);
      assert.equal(sprite.anim.tick, before.tick, 'draw never advances anim.tick');
      assert.equal(sprite.anim.cutIdx, before.cutIdx, 'draw never advances anim.cutIdx');
      assert.equal(sprite.anim.endFlag, before.endFlag, 'draw never touches endFlag');
      assert.equal(sprite.idWord, before.idWord, 'draw never mutates idWord/visibility');
      assert.equal(sprite.isHidden(), before.hidden);
      assert.deepEqual(adapter.getState(), before.state, 'draw never mutates adapter state');
    }
    // Profile/detail texts on Form 56 render at slot-0 38px in the same pass.
    const ops = drawOps(coll.form);
    assertCanonicalOps(ops, 'Collection Form 56');
    assertNoDuplicateTextOps(ops, 'Collection Form 56');
    const title = findText(ops, '첫 번째 기록');
    assert.ok(title, 'Form 56 renders a note title');
    assert.equal(title.fontSize, 38, 'Form 56 detail text at 38px on 960x640');
    assert.deepEqual(title.box, [384, 203, 172, 50]);
    assert.deepEqual(title.clip, [394, 173, 172, 357]);
    assert.equal(title.alpha, 255);
    assert.equal(title.blend, 'source-over');
    const value = findText(ops, '남');
    assert.ok(value, 'Form 56 renders a note value on reg 26');
    assert.deepEqual(value.box, [587, 203, 283, 50]);
    assert.deepEqual(value.clip, [577, 173, 283, 357]);
    assert.ok(ops.indexOf(title) < ops.indexOf(value), 'labels draw before values');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('extra & collection sources: ts-check, no WeakMap allocation, no draw counters, no host imports', () => {
  const files = ['extra-form.js', 'collection-form.js'];
  const atHex = new RegExp('@' + '0x');
  for (const name of files) {
    const source = fs.readFileSync(path.join(FORMS_DIR, name), 'utf8');
    assert.ok(source.startsWith('// @ts-check'), `${name} carries ts-check`);
    assert.doesNotMatch(source, /new\s+WeakMap/, `${name} allocates no WeakMap`);
    assert.doesNotMatch(source, /\.draws\s*\+=/, `${name} has no .draws += counter`);
    assert.doesNotMatch(source, /\.draws\s*\+\+/, `${name} has no .draws ++ counter`);
    assert.doesNotMatch(source, /drawCount\s*(\+\+|\+=)/, `${name} has no drawCount counter`);
    assert.doesNotMatch(source, atHex, `${name} has no at-hex JSDoc tag`);
    assert.doesNotMatch(source, /(?:from|import\s*\()\s*['"][^'"]*host\//, `${name} never imports host`);
  }
});
