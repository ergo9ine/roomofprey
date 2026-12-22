// @ts-check
/**
 * Room of Prey 5 — `cfl-ui` hub adapters for RouteMap / Intro / Popups
 * (Wave 3B Shard 1).
 *
 * Loads the real shipped `gameui.png` blobs (Form 43 `1_42.bin`, Form 44
 * `1_43.bin`, Form 8 `1_7.bin`, Form 59 `1_58.bin`) and pins:
 * release-inside-only keypress callbacks, structured traceSink ops at
 * native font sizes (slot-0 38px on 960x640, slot-1 20px), the golden
 * Episode Intro summary wrap, per-instance isolation, and the pure-draw
 * invariant (10 draws never mutate animation state).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  decodeFttEntry,
  findFttEntry,
  parseFttContainer,
  parseImageInfos,
  parseImageMappings,
} from '../../../src/platform/primitives/ftt-container.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import {
  CFL_UI_EVENT,
  CFL_UI_TOUCH_TYPE,
  drawCflUiForm,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  ROP5_FORM43_HYDRATION,
  ROP5_ROUTE_BITMAP_IMAGES,
  ROP5_ROUTE_BITMAP_SETS,
  ROP5_ROUTE_REQUIRED_SETS,
  createCflUiRouteMapForm,
  rop5RouteRequiredSets,
} from '../../../src/packs/rop5/ui/cfl-ui/forms/routemap-form.js';
import { createCflUiIntroForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/intro-form.js';
import { createCflUiPopupForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/popup-form.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { getRop5FontMetrics, setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';
import { compareTraces, TRACE_FORMAT } from '../../../tools/diff-harness/rop5_ui_diff.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const FORMS_DIR = path.join(ROOT, 'src', 'packs', 'rop5', 'ui', 'cfl-ui', 'forms');
const INTRO_SUMMARY = '태권도장 사범으로 일하던 양시백.\n앞이 보이지 않는 위기에 처한 그 앞에 뜻밖의 해결책이 나타난다.';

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

const PARSED_43 = realParsedForm(43);
const PARSED_44 = realParsedForm(44);
const PARSED_8 = realParsedForm(8);
const PARSED_59 = realParsedForm(59);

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

/** @param {any[]} ops @param {string} kind ops of one trace kind */
function byKind(ops, kind) {
  return ops.filter((op) => op.kind === kind);
}

const CANONICAL_KINDS = new Set(['sprite', 'image', 'text', 'rect', 'number']);

/**
 * Assert canonical `rop5-draw-trace-v1` fields on one box-carrying op:
 * integer alpha byte 0..255, 4-tuple integer box/clip, `source-over`
 * blend, boolean flip.
 * @param {any} op @param {string} label
 */
function assertCanonicalBoxOp(op, label) {
  assert.ok(op, `${label} op present`);
  assert.ok(Number.isInteger(op.alpha) && op.alpha >= 0 && op.alpha <= 255, `${label} alpha is a 0..255 byte`);
  assert.ok(
    Array.isArray(op.box) && op.box.length === 4 && op.box.every((n) => Number.isInteger(n)),
    `${label} box is a 4-tuple of integers`,
  );
  assert.ok(
    Array.isArray(op.clip) && op.clip.length === 4 && op.clip.every((n) => Number.isInteger(n)),
    `${label} clip is a 4-tuple of integers`,
  );
  assert.equal(op.blend, 'source-over', `${label} blend is source-over`);
  assert.equal(typeof op.flip, 'boolean', `${label} flip is boolean`);
}

/**
 * Assert every op in one `drawCflUiForm` stream satisfies canonical
 * `rop5-draw-trace-v1` invariants: canonical kind only, integer alpha
 * byte 0..255, 4-tuple integer clip, `source-over` blend, boolean flip
 * on sprite/image ops, and 4-tuple integer box on text/rect/number ops.
 * @param {any[]} ops @param {string} label
 */
function assertCanonicalOpStream(ops, label) {
  assert.ok(ops.length > 0, `${label} emits at least one trace op`);
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const opLabel = `${label}[${i}:${op?.kind}]`;
    assert.ok(CANONICAL_KINDS.has(op?.kind), `${opLabel} uses a canonical op kind`);
    if (op.kind === 'sprite' || op.kind === 'image') {
      assert.ok(Number.isInteger(op.alpha) && op.alpha >= 0 && op.alpha <= 255, `${opLabel} alpha is a 0..255 byte`);
      assert.ok(
        Array.isArray(op.clip) && op.clip.length === 4 && op.clip.every((n) => Number.isInteger(n)),
        `${opLabel} clip is a 4-tuple of integers`,
      );
      assert.equal(op.blend, 'source-over', `${opLabel} blend is source-over`);
      assert.equal(typeof op.flip, 'boolean', `${opLabel} flip is boolean`);
    } else {
      assertCanonicalBoxOp(op, opLabel);
    }
  }
}

/**
 * Assert ZERO duplicate text emissions: no repeated `(panel, role, text)`
 * tuple among the text ops of one draw.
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
function fireKey(ctrl, touchType, extra = {}) {
  return ctrl.fireEvent(CFL_UI_EVENT.KEYPRESS, {
    sender: ctrl, touchType, regIndex: ctrl.regIndex ?? null, ...extra,
  });
}

const RELEASE_IN = CFL_UI_TOUCH_TYPE.RELEASE_IN;
const PRESS = CFL_UI_TOUCH_TYPE.PRESS;

test('route/intro/popup adapters: exports the three factories', () => {
  assert.equal(typeof createCflUiRouteMapForm, 'function');
  assert.equal(typeof createCflUiIntroForm, 'function');
  assert.equal(typeof createCflUiPopupForm, 'function');
});

test('routemap Form 43: release-inside fires Option/Extra/Collection and node select; press does not', () => {
  const nodes = [{ index: 0, title: 'EP1' }, { index: 1, title: 'EP2' }];
  const opened = [];
  const selected = [];
  const closes = [];
  const route = createCflUiRouteMapForm(PARSED_43, {
    surface: SURFACE,
    nodes,
    onOpenOptions: () => opened.push('options'),
    onOpenExtra: () => opened.push('extra'),
    onOpenCollection: () => opened.push('collection'),
    onSelectNode: (arg) => selected.push(arg),
    onClose: (arg) => closes.push(arg),
  });
  assert.equal(route.form.formId, 43);
  const optionCtrl = route.form.controlByReg(107);
  const extraCtrl = route.form.controlByReg(104);
  const collectionCtrl = route.form.controlByReg(108);
  const areaCtrl = route.form.controlByReg(5);
  assert.ok(optionCtrl && extraCtrl && collectionCtrl && areaCtrl, 'Form 43 regs 104/107/108/5 exist');

  for (const ctrl of [optionCtrl, extraCtrl, collectionCtrl]) {
    assert.equal(fireKey(ctrl, PRESS), false, 'PRESS never fires a routemap button');
  }
  assert.equal(fireKey(areaCtrl, PRESS, { nodeIndex: 1 }), false);
  assert.deepEqual(opened, []);
  assert.deepEqual(selected, []);

  assert.equal(fireKey(optionCtrl, RELEASE_IN), true);
  assert.equal(fireKey(extraCtrl, RELEASE_IN), true);
  assert.equal(fireKey(collectionCtrl, RELEASE_IN), true);
  assert.deepEqual(opened, ['options', 'extra', 'collection']);

  assert.equal(fireKey(areaCtrl, RELEASE_IN, { nodeIndex: 1 }), true);
  assert.deepEqual(selected, [{ nodeIndex: 1, node: nodes[1] }]);

  optionCtrl.fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  assert.deepEqual(closes, [{ reason: 'sprite-end' }]);
});

test('routemap Form 43: scrollX round-trips, per-node 505 completion separates from 1183 Key HUD, native SET_30/32 badge gated at zero', () => {
  withFontMetrics(() => {
    const route = createCflUiRouteMapForm(PARSED_43, {
      surface: SURFACE, completion: 57, keyCount: 120, unreadCount: 0,
    });
    assert.equal(route.getScrollX(), 0);
    const initial = drawOps(route.form);
    assert.deepEqual(byKind(initial, 'number').find((op) => op.role === 'node-completion').box, [462, 360, 18, 18]);
    assert.equal(byKind(initial, 'image').find((op) => op.role === 'node-completion-pct').x, 480);
    route.setScrollX(240);
    assert.equal(route.getScrollX(), 240);
    assert.equal(route.getKeyCount(), 120);
    assert.equal(route.getUnreadCount(), 0);

    let ops = drawOps(route.form);
    assertCanonicalOpStream(ops, 'routemap:57:120:0');
    assertNoDuplicateTextOps(ops, 'routemap:57:120:0');

    // Per-node completion % renders in SET_505:19 + SET_505:20 under the node.
    const compNums = byKind(ops, 'number').filter((op) => op.role === 'node-completion');
    assert.equal(compNums.length, 1, 'exactly one playable node completion op on fresh EP.1');
    assert.equal(compNums[0].value, 57);
    assert.equal(compNums[0].setNo, 505);
    assert.equal(compNums[0].baseImg, 19);
    assert.equal(compNums[0].alpha, 255);
    assert.deepEqual(compNums[0].box, [462 - 240, 360, 18, 18]);
    assert.deepEqual(compNums[0].clip, [0, 0, 960, 640]);
    const compPct = byKind(ops, 'image').filter((op) => op.role === 'node-completion-pct');
    assert.equal(compPct.length, 1);
    assert.equal(compPct[0].setNo, 505);
    assert.equal(compPct[0].imgNo, 20);
    assert.equal(compPct[0].x, 480 - 240);
    assert.equal(compPct[0].y, 360);

    // Top-bar Key HUD renders max(keyCount - 10, 0) clamped at 99+ in SET_1183:9/10.
    const keyHud = byKind(ops, 'number').filter((op) => op.role === 'key-hud');
    assert.equal(keyHud.length, 1, 'keyCount 120 emits exactly one 1183 Key HUD number op');
    assert.equal(keyHud[0].value, 99);
    assert.equal(keyHud[0].maxVal, 99);
    assert.equal(keyHud[0].displayText, '99+');
    assert.equal(keyHud[0].setNo, 1183);
    assert.equal(keyHud[0].baseImg, 9);
    assert.deepEqual(keyHud[0].box, [800, 17, 40, 27]);
    const keyPlus = byKind(ops, 'image').filter((op) => op.role === 'key-hud-plus');
    assert.equal(keyPlus.length, 1, 'keyCount >= 109 appends 1183:10 plus glyph');
    assert.equal(keyPlus[0].setNo, 1183);
    assert.equal(keyPlus[0].imgNo, 10);
    assert.equal(keyPlus[0].x, 840);
    assert.equal(keyPlus[0].y, 17);
    assert.equal(
      byKind(ops, 'number').filter((op) => op.role === 'collection-unread-badge').length,
      0,
      'unreadCount 0 never emits a collection badge',
    );

    // keyCount 20 -> extra 10 with no plus glyph.
    route.setKeyCount(20);
    ops = drawOps(route.form);
    assertCanonicalOpStream(ops, 'routemap:57:20:0');
    const keyTen = byKind(ops, 'number').find((op) => op.role === 'key-hud');
    assert.ok(keyTen);
    assert.equal(keyTen.value, 10);
    assert.equal(keyTen.displayText, '10');
    assert.equal(byKind(ops, 'image').filter((op) => op.role === 'key-hud-plus').length, 0);

    // keyCount <= 9 hides the 1183 Key HUD completely.
    route.setKeyCount(9);
    ops = drawOps(route.form);
    assertCanonicalOpStream(ops, 'routemap:57:9:0');
    assert.equal(byKind(ops, 'number').filter((op) => op.role === 'key-hud').length, 0);
    assert.equal(byKind(ops, 'image').filter((op) => op.role === 'key-hud-plus').length, 0);

    // Native SET_30 + SET_32:1 corner badge on CollectionBtn when unreadCount > 0.
    route.setUnreadCount(3);
    ops = drawOps(route.form);
    assertCanonicalOpStream(ops, 'routemap:57:9:3');
    const badge3 = byKind(ops, 'number').filter((op) => op.role === 'collection-unread-badge');
    assert.equal(badge3.length, 1, 'unreadCount 3 emits native SET_32:1 collection badge');
    assert.equal(badge3[0].value, 3);
    assert.equal(badge3[0].setNo, 32);
    assert.equal(badge3[0].baseImg, 1);
    assert.ok(byKind(ops, 'sprite').some((op) => op.setNo === 30 && op.dataIdx === 1), '1..9 maps to SET_30 variant 1');

    route.setUnreadCount(12);
    const ops12 = drawOps(route.form);
    assertCanonicalOpStream(ops12, 'routemap:57:9:12');
    const badge12 = byKind(ops12, 'number').find((op) => op.role === 'collection-unread-badge');
    assert.ok(badge12, 'unreadCount 12 emits native SET_32:1 badge');
    assert.equal(badge12.value, 12);
    assert.ok(byKind(ops12, 'sprite').some((op) => op.setNo === 30 && op.dataIdx === 0), '10..99 maps to SET_30 variant 0');
    assert.equal(route.getUnreadCount(), 12);
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('intro Form 44: release-inside fires Cancel/NewGame/Replay; voice presses consumed; press does not', () => {
  const cancels = [];
  const closes = [];
  let newGames = 0;
  let replays = 0;
  const intro = createCflUiIntroForm(PARSED_44, {
    surface: SURFACE,
    onCancel: (arg) => cancels.push(arg),
    onNewGame: () => { newGames += 1; },
    onReplay: () => { replays += 1; },
    onClose: (arg) => closes.push(arg),
  });
  assert.equal(intro.form.formId, 44);
  for (const reg of [97, 98, 99]) {
    assert.ok(intro.form.controlByReg(reg), `Form 44 reg ${reg} exists`);
    assert.equal(fireKey(intro.form.controlByReg(reg), PRESS), false, `reg ${reg} PRESS is inert`);
  }
  assert.deepEqual(cancels, []);
  assert.equal(newGames, 0);
  assert.equal(replays, 0);

  assert.equal(fireKey(intro.form.controlByReg(97), RELEASE_IN), true);
  assert.equal(fireKey(intro.form.controlByReg(98), RELEASE_IN), true);
  assert.equal(fireKey(intro.form.controlByReg(99), RELEASE_IN), true);
  assert.deepEqual(cancels, [{ reason: 'cancel' }]);
  assert.equal(newGames, 1, 'RightBottomBtn1 fires onNewGame');
  assert.equal(replays, 1, 'RightBottomBtn2 fires onReplay');

  assert.equal(fireKey(intro.form.controlByReg(102), RELEASE_IN), true, 'VoiceBuyBtn consumed');
  assert.equal(fireKey(intro.form.controlByReg(103), RELEASE_IN), true, 'VoiceDownloadBtn consumed');
  assert.equal(newGames, 1);
  assert.equal(replays, 1);

  intro.form.controlByReg(97).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  assert.deepEqual(closes, [{ reason: 'sprite-end' }]);
});

test('intro Form 44: summary wraps golden at 38px; completion and voice at 20px; setMeta updates', () => {
  withFontMetrics(() => {
    const intro = createCflUiIntroForm(PARSED_44, {
      surface: SURFACE, summaryText: INTRO_SUMMARY, completionPct: 0,
    });
    assert.deepEqual(intro.getMeta(), {
      chapter: 0, summaryText: INTRO_SUMMARY, completionPct: 0, voiceStatus: '음성 적용중',
    });

    const ops = drawOps(intro.form);
    assertCanonicalOpStream(ops, 'intro');
    assertNoDuplicateTextOps(ops, 'intro');
    const summary = findText(ops, INTRO_SUMMARY);
    assert.ok(summary, 'summary text op emitted');
    assert.equal(summary.fontSize, 38, 'summary at slot-0 38px on 960x640');
    assert.equal(summary.fontSlot, 0);
    assert.equal(summary.lineHeight, 50);
    assert.equal(summary.color, '#b8b8b8');
    assert.equal(summary.outlineColor, '#000000');
    assert.equal(summary.alpha, 255);
    assert.deepEqual(summary.box, [315, 276, 645, 50]);
    assert.deepEqual(summary.clip, [315, 231, 645, 141]);
    assert.deepEqual(summary.wrappedLines, [
      '태권도장 사범으로 일하던 양시백.',
      '앞이 보이지 않는 위기에 처한 그 앞에 뜻밖',
      '의 해결책이 나타난다.',
    ]);

    const completion = findText(ops, '0%');
    assert.ok(completion, 'completion text op emitted');
    assert.equal(completion.fontSize, 20, 'completion at slot-1 20px');
    assert.equal(completion.fontSlot, 1);
    assert.equal(completion.alpha, 255);
    assert.deepEqual(completion.box, [896, 409, 64, 24]);
    assert.deepEqual(completion.clip, [896, 406, 64, 30]);

    const voice = findText(ops, '음성 적용중');
    assert.ok(voice, 'voice status text op emitted');
    assert.equal(voice.fontSize, 20);
    assert.equal(voice.fontSlot, 1);
    assert.equal(voice.color, '#878787');
    assert.equal(voice.alpha, 255);
    assert.deepEqual(voice.box, [0, 575, 123, 24]);
    assert.deepEqual(voice.clip, [0, 571, 123, 32]);

    intro.setMeta({ chapter: 2, completionPct: 42, voiceStatus: '음성 다운로드중' });
    assert.deepEqual(intro.getMeta(), {
      chapter: 2, summaryText: INTRO_SUMMARY, completionPct: 42, voiceStatus: '음성 다운로드중',
    });
    const next = drawOps(intro.form);
    assertCanonicalOpStream(next, 'intro:updated');
    assertNoDuplicateTextOps(next, 'intro:updated');
    assert.ok(findText(next, '42%'), 'setMeta completion paints updated percent');
    assert.equal(findText(next, '0%'), null);
    assert.ok(findText(next, '음성 다운로드중'), 'setMeta voice status paints updated copy');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('popup Form 8 yesno: release-inside confirms/cancels; press and sprite-end routing', () => {
  const confirms = [];
  const cancels = [];
  const dismisses = [];
  const popup = createCflUiPopupForm(PARSED_8, {
    surface: SURFACE, bodyText: '게임 저장이 완료되었습니다.', mode: 'yesno',
    onConfirm: (...args) => confirms.push(args),
    onCancel: (...args) => cancels.push(args),
    onDismiss: (arg) => dismisses.push(arg),
  });
  assert.equal(popup.form.formId, 8);
  const leftCtrl = popup.form.controlByReg(44);
  const rightCtrl = popup.form.controlByReg(45);
  assert.ok(leftCtrl && rightCtrl, 'Form 8 Left/RightButton regs exist');
  assert.equal(fireKey(leftCtrl, PRESS), false);
  assert.equal(fireKey(rightCtrl, PRESS), false);
  assert.deepEqual(confirms, []);
  assert.deepEqual(cancels, []);

  assert.equal(fireKey(leftCtrl, RELEASE_IN), true);
  assert.equal(fireKey(rightCtrl, RELEASE_IN), true);
  assert.deepEqual(confirms, [[]], 'confirm fires with no argument');
  assert.deepEqual(cancels, [[]], 'cancel fires with no argument');

  leftCtrl.fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  assert.deepEqual(dismisses, [{ reason: 'sprite-end' }]);
});

test('popup Form 8: body and yes/no labels at 38px on 960x640 (golden boxes)', () => {
  withFontMetrics(() => {
    const popup = createCflUiPopupForm(PARSED_8, {
      surface: SURFACE, bodyText: '게임 저장이 완료되었습니다.', mode: 'yesno',
    });
    const ops = drawOps(popup.form);
    assertCanonicalOpStream(ops, 'popup8:yesno');
    assertNoDuplicateTextOps(ops, 'popup8:yesno');
    const scrims = byKind(ops, 'rect').filter((op) => op.role === 'scrim');
    assert.equal(scrims.length, 1, 'popup Form 8 emits exactly one scrim rect');
    assert.equal(scrims[0].alpha, 204, 'scrim alpha is integer byte 204');
    assert.deepEqual(scrims[0].box, [0, 0, 960, 640]);
    assert.deepEqual(scrims[0].clip, [0, 0, 960, 640]);

    const body = findText(ops, '게임 저장이 완료되었습니다.');
    assert.ok(body, 'body text op emitted');
    assert.equal(body.fontSize, 38, 'body at slot-0 38px on 960x640');
    assert.equal(body.fontSlot, 0);
    assert.equal(body.color, '#ff7800');
    assert.equal(body.outlineColor, '#080908');
    assert.equal(body.alpha, 255);
    assert.deepEqual(body.box, [81, 297, 800, 50]);
    assert.deepEqual(body.clip, [81, 264, 800, 117]);
    assert.deepEqual(body.wrappedLines, ['게임 저장이 완료되었습니다.']);

    const yes = findText(ops, '예');
    assert.ok(yes, 'yes label op emitted');
    assert.equal(yes.fontSize, 38);
    assert.equal(yes.color, '#ffffff');
    assert.equal(yes.outlineColor, '#b96e35');
    assert.equal(yes.alpha, 255);
    assert.deepEqual(yes.box, [229, 417, 190, 50]);
    assert.deepEqual(yes.clip, [229, 423, 190, 48]);

    const no = findText(ops, '아니오');
    assert.ok(no, 'no label op emitted');
    assert.equal(no.fontSize, 38);
    assert.equal(no.color, '#ffffff');
    assert.equal(no.outlineColor, '#8a3929');
    assert.equal(no.alpha, 255);
    assert.deepEqual(no.box, [569, 417, 190, 50]);
    assert.deepEqual(no.clip, [569, 423, 190, 48]);

    assert.ok(ops.indexOf(scrims[0]) < ops.indexOf(body), 'scrim precedes body');
    assert.ok(ops.indexOf(body) < ops.indexOf(yes), 'body precedes yes');
    assert.ok(ops.indexOf(yes) < ops.indexOf(no), 'yes precedes no');

    const savePopup = createCflUiPopupForm(PARSED_8, {
      surface: SURFACE, bodyText: '게임 저장이 완료되었습니다.', mode: 'yesno', popupType: 0,
    });
    const saveBody = findText(drawOps(savePopup.form), '게임 저장이 완료되었습니다.');
    assert.equal(saveBody.color, '#ffffff', 'popupType 0 uses white body text');
    assert.equal(saveBody.outlineColor, '#501b1a', 'popupType 0 uses #501b1a outline');

    const intuPopup = createCflUiPopupForm(PARSED_8, {
      surface: SURFACE, bodyText: '\n이 실마리를 대입하시겠습니까?', mode: 'yesno', intuitionCount: 109,
    });
    assert.equal(intuPopup.getIntuitionCount(), 109);
    const intuOps = drawOps(intuPopup.form);
    assertCanonicalOpStream(intuOps, 'popup8:intuition109');
    assertNoDuplicateTextOps(intuOps, 'popup8:intuition109');
    const intuBody = findText(intuOps, '\n이 실마리를 대입하시겠습니까?');
    assert.deepEqual(intuBody.wrappedLines, ['이 실마리를 대입하시겠습니까?']);
    const plusImg = byKind(intuOps, 'image').find((op) => op.setNo === 1183 && op.imgNo === 10);
    assert.ok(plusImg, 'intuitionCount > 99 emits SET_1183:10 plus image');
    assert.deepEqual(plusImg.clip, [885, 107, 60, 27]);
    const intuNum = byKind(intuOps, 'number').find((op) => op.setNo === 1183);
    assert.ok(intuNum, 'intuitionCount > 0 emits SET_1183 number op');
    assert.equal(intuNum.value, 99);
    assert.deepEqual(intuNum.box, [886, 107, 38, 27]);
    assert.deepEqual(intuNum.clip, [885, 107, 60, 27]);

    intuPopup.setIntuitionCount(5);
    const intu5Ops = drawOps(intuPopup.form);
    assert.equal(byKind(intu5Ops, 'image').filter((op) => op.setNo === 1183).length, 0);
    assert.equal(byKind(intu5Ops, 'number').find((op) => op.setNo === 1183).value, 5);

    intuPopup.setIntuitionCount(0);
    assert.equal(intuPopup.getIntuitionCount(), 0);
    const intu0Ops = drawOps(intuPopup.form);
    assert.equal(byKind(intu0Ops, 'number').filter((op) => op.setNo === 1183).length, 0);
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('popup Form 8 notice/ok: AllTouch dismisses, ok shows only the confirm label, setBody round-trips', () => {
  withFontMetrics(() => {
    const dismisses = [];
    let confirms = 0;
    const popup = createCflUiPopupForm(PARSED_8, {
      surface: SURFACE, bodyText: '공지 내용', mode: 'notice',
      onConfirm: () => { confirms += 1; },
      onDismiss: (arg) => dismisses.push(arg),
    });
    assert.equal(popup.getMode(), 'notice');
    assert.equal(popup.getBody(), '공지 내용');
    const noticeOps = drawOps(popup.form);
    assertCanonicalOpStream(noticeOps, 'popup8:notice');
    assertNoDuplicateTextOps(noticeOps, 'popup8:notice');
    const noticeScrim = byKind(noticeOps, 'rect').filter((op) => op.role === 'scrim');
    assert.equal(noticeScrim.length, 1);
    assert.equal(noticeScrim[0].alpha, 204);
    assert.equal(findText(noticeOps, '예'), null, 'notice mode paints no confirm label');
    assert.equal(findText(noticeOps, '아니오'), null, 'notice mode paints no cancel label');

    const touchCtrl = popup.form.controlByReg(43);
    assert.ok(touchCtrl, 'Form 8 AllTouch reg 43 exists');
    assert.equal(fireKey(touchCtrl, PRESS), false);
    assert.equal(fireKey(touchCtrl, RELEASE_IN), true);
    assert.deepEqual(dismisses, [{ reason: 'touch' }]);
    assert.equal(confirms, 0, 'notice dismiss never confirms');

    popup.setMode('ok');
    assert.equal(popup.getMode(), 'ok');
    assert.equal(fireKey(popup.form.controlByReg(44), RELEASE_IN), true);
    assert.equal(confirms, 1, 'ok mode LeftButton confirms');
    const okOps = drawOps(popup.form);
    assertCanonicalOpStream(okOps, 'popup8:ok');
    assertNoDuplicateTextOps(okOps, 'popup8:ok');
    const okScrim = byKind(okOps, 'rect').filter((op) => op.role === 'scrim');
    assert.equal(okScrim.length, 1);
    assert.equal(okScrim[0].alpha, 204);
    assert.ok(findText(okOps, '예'), 'ok mode paints the confirm label');
    assert.equal(findText(okOps, '예').alpha, 255);
    assert.equal(findText(okOps, '아니오'), null, 'ok mode paints no cancel label');

    popup.setBody('확인하세요.');
    assert.equal(popup.getBody(), '확인하세요.');
    const bodyOps = drawOps(popup.form);
    assertCanonicalOpStream(bodyOps, 'popup8:ok:rebody');
    assertNoDuplicateTextOps(bodyOps, 'popup8:ok:rebody');
    assert.ok(findText(bodyOps, '확인하세요.'), 'setBody repaints the new body');
    assert.equal(findText(bodyOps, '공지 내용'), null);

    popup.setMode('bogus');
    assert.equal(popup.getMode(), 'ok', 'unknown mode normalizes to ok');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('popup Form 59: Left confirms, Right/Close cancel, Center confirms; notice dismisses; 20px slot-1 labels', () => {
  withFontMetrics(() => {
    let confirms = 0;
    let cancels = 0;
    const dismisses = [];
    const popup = createCflUiPopupForm(PARSED_59, {
      surface: SURFACE, bodyText: '게임 저장이 완료되었습니다.', mode: 'yesno',
      onConfirm: () => { confirms += 1; },
      onCancel: () => { cancels += 1; },
      onDismiss: (arg) => dismisses.push(arg),
    });
    assert.equal(popup.form.formId, 59);
    const leftCtrl = popup.form.controlByReg(77);
    const rightCtrl = popup.form.controlByReg(78);
    const closeCtrl = popup.form.controlByReg(76);
    const centerCtrl = popup.form.controlByReg(79);
    assert.ok(leftCtrl && rightCtrl && closeCtrl && centerCtrl, 'Form 59 regs 76-79 exist');
    assert.equal(fireKey(leftCtrl, PRESS), false);
    assert.equal(confirms, 0);

    assert.equal(fireKey(leftCtrl, RELEASE_IN), true);
    assert.equal(fireKey(rightCtrl, RELEASE_IN), true);
    assert.equal(fireKey(closeCtrl, RELEASE_IN), true);
    assert.equal(confirms, 1, 'LeftBtn confirms');
    assert.equal(cancels, 2, 'RightBtn and CloseBtn cancel');

    const yesnoOps = drawOps(popup.form);
    assertCanonicalOpStream(yesnoOps, 'popup59:yesno');
    assertNoDuplicateTextOps(yesnoOps, 'popup59:yesno');
    const yesnoScrim = byKind(yesnoOps, 'rect').filter((op) => op.role === 'scrim');
    assert.equal(yesnoScrim.length, 1, 'popup Form 59 yesno emits one scrim rect');
    assert.equal(yesnoScrim[0].alpha, 204);
    assert.deepEqual(yesnoScrim[0].box, [0, 0, 960, 640]);
    assert.deepEqual(yesnoScrim[0].clip, [0, 0, 960, 640]);
    const yesLabel59 = findText(yesnoOps, '예');
    const noLabel59 = findText(yesnoOps, '아니오');
    assert.ok(yesLabel59, 'Form 59 yesno emits yes label');
    assert.deepEqual(yesLabel59.box, [321, 410, 113, 40]);
    assert.deepEqual(yesLabel59.clip, [321, 410, 113, 40]);
    assert.ok(noLabel59, 'Form 59 yesno emits no label');
    assert.deepEqual(noLabel59.box, [523, 410, 113, 40]);
    assert.deepEqual(noLabel59.clip, [523, 410, 113, 40]);

    popup.setMode('ok');
    assert.equal(fireKey(centerCtrl, RELEASE_IN), true);
    assert.equal(confirms, 2, 'CenterBtn confirms in ok mode');

    const ops = drawOps(popup.form);
    assertCanonicalOpStream(ops, 'popup59:ok');
    assertNoDuplicateTextOps(ops, 'popup59:ok');
    const okScrim = byKind(ops, 'rect').filter((op) => op.role === 'scrim');
    assert.equal(okScrim.length, 1, 'popup Form 59 ok emits one scrim rect');
    assert.equal(okScrim[0].alpha, 204);
    const body = findText(ops, '게임 저장이 완료되었습니다.');
    assert.ok(body, 'Form 59 body op emitted');
    assert.equal(body.fontSize, 20, 'Form 59 body at slot-1 20px (native ingame_smallpopup_59)');
    assert.equal(body.fontSlot, 1);
    assert.equal(body.alpha, 255);
    assert.deepEqual(body.box, [315, 161, 328, 214]);
    assert.deepEqual(body.clip, [315, 161, 328, 214]);
    const okLabel = findText(ops, '예');
    assert.ok(okLabel, 'Form 59 ok label emitted');
    assert.equal(okLabel.fontSize, 20);
    assert.equal(okLabel.fontSlot, 1);
    assert.equal(okLabel.alpha, 255);
    assert.deepEqual(okLabel.box, [420, 410, 113, 40]);
    assert.deepEqual(okLabel.clip, [420, 410, 113, 40]);
    assert.equal(findText(ops, '아니오'), null, 'Form 59 ok mode paints no cancel label');

    popup.setMode('notice');
    assert.equal(confirms, 2);
    const noticeOps = drawOps(popup.form);
    assertCanonicalOpStream(noticeOps, 'popup59:notice');
    assertNoDuplicateTextOps(noticeOps, 'popup59:notice');
    const noticeScrim = byKind(noticeOps, 'rect').filter((op) => op.role === 'scrim');
    assert.equal(noticeScrim.length, 1, 'popup Form 59 notice emits one scrim rect');
    assert.equal(noticeScrim[0].alpha, 204);
    assert.equal(findText(noticeOps, '예'), null, 'Form 59 notice mode paints no confirm label');
    assert.equal(findText(noticeOps, '아니오'), null, 'Form 59 notice mode paints no cancel label');
    assert.equal(fireKey(closeCtrl, RELEASE_IN), true);
    assert.deepEqual(dismisses, [{ reason: 'touch' }], 'Form 59 notice CloseBtn dismisses on touch');

    leftCtrl.fireEvent(CFL_UI_EVENT.SPRITE_END, {});
    assert.deepEqual(dismisses, [{ reason: 'touch' }, { reason: 'sprite-end' }]);
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('route/intro/popup: two instances from shared blobs stay fully isolated', () => {
  withFontMetrics(() => {
    const routeA = createCflUiRouteMapForm(PARSED_43, { surface: SURFACE, keyCount: 5 });
    const routeB = createCflUiRouteMapForm(PARSED_43, { surface: SURFACE, keyCount: 20 });
    assert.notEqual(routeA.form, routeB.form);
    routeA.setKeyCount(120);
    routeA.setScrollX(300);
    routeA.setUnreadCount(2);
    assert.equal(routeB.getKeyCount(), 20, 'routemap B keyCount untouched');
    assert.equal(routeB.getScrollX(), 0, 'routemap B scrollX untouched');
    assert.equal(routeB.getUnreadCount(), 0, 'routemap B unreadCount untouched');
    const opsB = drawOps(routeB.form);
    assert.ok(byKind(opsB, 'number').some((op) => op.role === 'key-hud' && op.displayText === '10'), 'B paints its own Key HUD');
    assert.equal(byKind(opsB, 'number').some((op) => op.displayText === '99+'), false);

    const introA = createCflUiIntroForm(PARSED_44, { surface: SURFACE, summaryText: '가' });
    const introB = createCflUiIntroForm(PARSED_44, { surface: SURFACE, summaryText: '나' });
    introA.setMeta({ completionPct: 42 });
    assert.equal(introB.getMeta().completionPct, 0, 'intro B meta untouched');
    assert.ok(findText(drawOps(introA.form), '42%'), 'A paints its own percent');
    assert.equal(findText(drawOps(introB.form), '42%'), null, 'B never leaks A percent');

    const popA = createCflUiPopupForm(PARSED_8, { surface: SURFACE, bodyText: '에이' });
    const popB = createCflUiPopupForm(PARSED_8, { surface: SURFACE, bodyText: '비이', mode: 'yesno' });
    popA.setBody('에이 수정');
    popA.setMode('notice');
    assert.equal(popB.getBody(), '비이', 'popup B body untouched');
    assert.equal(popB.getMode(), 'yesno', 'popup B mode untouched');
    assert.ok(findText(drawOps(popA.form), '에이 수정'), 'A paints its own body');
    assert.equal(findText(drawOps(popA.form), '비이'), null, 'A never leaks B body');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('route/intro/popup: ten draws never mutate anim, idWord, or adapter state', () => {
  withFontMetrics(() => {
    const route = createCflUiRouteMapForm(PARSED_43, {
      surface: SURFACE, keyCount: 12, unreadCount: 2,
    });
    route.setScrollX(140);
    const intro = createCflUiIntroForm(PARSED_44, {
      surface: SURFACE, summaryText: INTRO_SUMMARY, completionPct: 7,
    });
    const popup = createCflUiPopupForm(PARSED_59, {
      surface: SURFACE, bodyText: '공지', mode: 'yesno',
    });
    const cases = [
      { form: route.form, label: 'routemap' },
      { form: intro.form, label: 'intro' },
      { form: popup.form, label: 'popup59' },
    ];
    for (const entry of cases) {
      const sprite = entry.form.regOrder.find((ctrl) => ctrl.anim !== null);
      assert.ok(sprite, `${entry.label} form carries animated sprite controls`);
      const before = {
        tick: sprite.anim.tick, cutIdx: sprite.anim.cutIdx, endFlag: sprite.anim.endFlag,
        idWord: sprite.idWord, hidden: sprite.isHidden(),
      };
      for (let i = 0; i < 10; i += 1) drawOps(entry.form);
      assert.equal(sprite.anim.tick, before.tick, `${entry.label} draw never advances anim.tick`);
      assert.equal(sprite.anim.cutIdx, before.cutIdx, `${entry.label} draw never advances anim.cutIdx`);
      assert.equal(sprite.anim.endFlag, before.endFlag, `${entry.label} draw never mutates endFlag`);
      assert.equal(sprite.idWord, before.idWord, `${entry.label} draw never mutates idWord/visibility`);
      assert.equal(sprite.isHidden(), before.hidden);
    }
    assert.equal(route.getScrollX(), 140, 'draw never mutates scrollX');
    assert.equal(route.getKeyCount(), 12, 'draw never mutates keyCount');
    assert.equal(route.getUnreadCount(), 2, 'draw never mutates unreadCount');
    assert.deepEqual(intro.getMeta(), {
      chapter: 0, summaryText: INTRO_SUMMARY, completionPct: 7, voiceStatus: '음성 적용중',
    }, 'draw never mutates intro meta');
    assert.equal(popup.getBody(), '공지', 'draw never mutates popup body');
    assert.equal(popup.getMode(), 'yesno', 'draw never mutates popup mode');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('route/intro/popup sources: ts-check headers, ZERO WeakMap, ZERO draw counters, no host imports, no JSDoc address tags', () => {
  const files = ['routemap-form.js', 'intro-form.js', 'popup-form.js'];
  const present = fs.readdirSync(FORMS_DIR);
  for (const name of files) {
    assert.ok(present.includes(name), `${name} present in forms dir`);
  }
  for (const name of files) {
    const source = fs.readFileSync(path.join(FORMS_DIR, name), 'utf8');
    assert.ok(source.startsWith('// @ts-check'), `${name} carries ts-check`);
    assert.doesNotMatch(source, /new\s+WeakMap/, `${name} allocates no WeakMap`);
    assert.doesNotMatch(source, /\.draws\s*\+=/, `${name} has no .draws += counter`);
    assert.doesNotMatch(source, /\.draws\s*\+\+/, `${name} has no .draws ++ counter`);
    assert.doesNotMatch(source, /drawCount\s*(\+\+|\+=)/, `${name} has no drawCount counter`);
    assert.doesNotMatch(source, /(?:from|import\s*\()\s*['"][^'"]*host\//, `${name} never imports host`);
    assert.equal(source.includes('@0x'), false, `${name} has no @0x JSDoc address tags`);
  }
});

const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui');

/** Load shipped `image.png` dims + real `sprite.png` sets (read-only). */
function createRealAssets() {
  const containerBytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'containers', 'image.png')));
  const parsed = parseFttContainer(containerBytes, { name: 'image.png' });
  const mapEntry = findFttEntry(parsed, '/0');
  const infoEntry = findFttEntry(parsed, '/1');
  if (!mapEntry || !infoEntry) throw new Error('image.png missing /0 or /1');
  const mappings = parseImageMappings(decodeFttEntry(containerBytes, mapEntry, { name: 'image.png' }).data);
  const { sets } = parseImageInfos(decodeFttEntry(containerBytes, infoEntry, { name: 'image.png' }).data, mappings.count);
  const imageSets = new Map(sets.map((s) => [s.index, s.images]));
  const spriteCache = new Map();
  const spriteDir = path.join(ASSETS5, 'blobs', 'sprite.png');
  const spriteSet = (setNo) => {
    if (!Number.isInteger(setNo) || setNo < 0) return null;
    if (!spriteCache.has(setNo)) {
      const filePath = path.join(spriteDir, `1_${setNo}.bin`);
      spriteCache.set(
        setNo,
        fs.existsSync(filePath)
          ? parseRoP5SpriteSet(new Uint8Array(fs.readFileSync(filePath)), setNo, { allowTrailing: true })
          : null,
      );
    }
    return spriteCache.get(setNo);
  };
  const imageDims = (imgSetNo, imgNo) => {
    const info = imageSets.get(imgSetNo)?.[imgNo];
    if (!info || !Number.isFinite(info.w) || !Number.isFinite(info.h)) return null;
    return { width: info.w, height: info.h };
  };
  return {
    spriteSet,
    spriteImage(setNo, imgNo) {
      const imgSetNo = spriteSet(setNo)?.header?.imageSetNo;
      return Number.isInteger(imgSetNo) ? imageDims(imgSetNo, imgNo) : null;
    },
    imageAt(setNo, imgNo) {
      const dims = imageDims(setNo, imgNo);
      return dims ? { drawable: dims, w: dims.width, h: dims.height } : null;
    },
  };
}

/** Recording 2D ctx with transform no-ops and a `drawImage` call counter. */
function realRecordingCtx() {
  let drawImages = 0;
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textBaseline: '',
    globalAlpha: 1,
    get drawImageCount() { return drawImages; },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage() { drawImages += 1; },
    fillRect() {},
    fillText() {},
    strokeText() {},
    measureText(text) { return { width: Array.from(String(text)).length * 10 }; },
    beginPath() {},
    rect() {},
    clip() {},
  };
}

/** Assert zero duplicate ops keyed by canonical visual identity. */
function assertNoDuplicateOps(ops, label) {
  const seen = new Set();
  for (const op of ops) {
    const key = [
      op.kind, op.panel ?? '', op.role ?? '', op.setNo ?? '', op.dataIdx ?? '',
      op.imgNo ?? '', op.x ?? '', op.y ?? '',
      Array.isArray(op.box) ? op.box.join(',') : '',
      op.text ?? '',
    ].join('|');
    assert.equal(seen.has(key), false, `${label}: duplicate op ${key}`);
    seen.add(key);
  }
}

/** Build a `rop5-draw-trace-v1` wrapper and run strict zero-tolerance diff. */
function strictCompare(scenario, formId, tick, ops) {
  const golden = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, `${scenario}.json`), 'utf8'));
  const web = {
    format: TRACE_FORMAT,
    scenario,
    viewport: [SURFACE.width, SURFACE.height],
    source: 'web-cfl-ui',
    status: 'ok',
    fontMetrics: true,
    frames: [{ tick, forms: [formId], ops, reqs: [] }],
  };
  return compareTraces(golden, web, { strict: true, coordTol: 0, alphaTol: 0 });
}

const REAL_ASSETS = createRealAssets();

test('routemap Form 43 hydrated parity: matches routemap_hub_rest (64/64, 57 sprite + 5 number + 2 image, pure draw)', () => {
  withFontMetrics(() => {
    const route = createCflUiRouteMapForm(PARSED_43, {
      surface: SURFACE, keyCount: 0, unreadCount: 0,
    });
    for (let t = 0; t < 45; t += 1) route.form.processTick(REAL_ASSETS.spriteSet);
    const ctx = realRecordingCtx();
    const ops = [];
    drawCflUiForm(ctx, route.form, REAL_ASSETS, { traceSink: (op) => ops.push(op) });

    assert.equal(ops.length, 64, 'routemap emits all 64 native ops');
    assert.equal(byKind(ops, 'sprite').length, 57);
    assert.equal(byKind(ops, 'number').length, 5);
    assert.equal(byKind(ops, 'image').length, 2);
    assert.equal(byKind(ops, 'text').length, 0);
    assert.ok(ctx.drawImageCount > 0, 'resource counters and sprites paint onto ctx');
    assertNoDuplicateOps(ops, 'routemap_hub_rest');
    assertNoDuplicateTextOps(ops, 'routemap_hub_rest');

    const cmp = strictCompare('routemap_hub_rest', 43, 45, ops);
    assert.equal(cmp.summary.matchedOps, 64);
    assert.equal(cmp.summary.missingNativeOps, 0);
    assert.equal(cmp.summary.extraWebOps, 0);
    assert.equal(cmp.summary.fieldMismatches, 0);
    assert.equal(cmp.summary.zOrderSwaps, 0);
    assert.equal(cmp.summary.totalDiagnostics, 0);

    const sprite = route.form.regOrder.find((ctrl) => ctrl.anim !== null && !ctrl.isHidden());
    assert.ok(sprite, 'hydrated Form 43 has visible animated sprite controls');
    const before = { tick: sprite.anim.tick, cutIdx: sprite.anim.cutIdx, idWord: sprite.idWord };
    for (let i = 0; i < 10; i += 1) {
      drawCflUiForm(realRecordingCtx(), route.form, REAL_ASSETS, { traceSink: () => {} });
    }
    assert.equal(sprite.anim.tick, before.tick);
    assert.equal(sprite.anim.cutIdx, before.cutIdx);
    assert.equal(sprite.idWord, before.idWord);

    assert.equal(route.form.controlByReg(68).isHidden(), true, 'offline ReflashBtn hidden');
    assert.equal(route.form.controlByReg(89).isHidden(), true, 'offline CPI_Icon hidden');
    assert.equal(route.form.controlByReg(14).parent.isHidden(), true, 'duplicate SET_30 badge hidden');
    assert.equal(route.form.controlByReg(80).parent.isHidden(), true, 'duplicate collection SET_30 badge hidden');
  });
});

test('routemap Form 43 SPRITE_END: active appear->idle transitions; offline-gated regs stay hidden', () => {
  const route = createCflUiRouteMapForm(PARSED_43, { surface: SURFACE });
  const shelfRest = route.form.controlByReg(2);
  const shelfAppear = route.form.controlByReg(3);
  shelfRest.setVisible(false);
  shelfAppear.setVisible(true);
  assert.equal(shelfAppear.fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true);
  assert.equal(shelfAppear.isHidden(), true, 'appear reg hides after SPRITE_END');
  assert.equal(shelfRest.isHidden(), false, 'idle reg shows after SPRITE_END');

  const reflashRest = route.form.controlByReg(68);
  const reflashAppear = route.form.controlByReg(69);
  assert.equal(reflashAppear.fireEvent(CFL_UI_EVENT.SPRITE_END, {}), false, 'offline appear reg ignored');
  assert.equal(reflashRest.isHidden(), true, 'offline ReflashBtn stays hidden');
});

test('intro Form 44 hydrated parity: matches episode_intro_startup (34/34, 31 sprite + 3 text, pure draw)', () => {
  withFontMetrics(() => {
    const intro = createCflUiIntroForm(PARSED_44, {
      surface: SURFACE, summaryText: INTRO_SUMMARY, completionPct: 0, voiceStatus: '음성 적용중',
    });
    const ctx = realRecordingCtx();
    const ops = [];
    drawCflUiForm(ctx, intro.form, REAL_ASSETS, { traceSink: (op) => ops.push(op) });

    assert.equal(ops.length, 34, 'intro emits all 34 native ops');
    assert.equal(byKind(ops, 'sprite').length, 31);
    assert.equal(byKind(ops, 'text').length, 3);
    assert.ok(ctx.drawImageCount > 0, 'intro sprites paint onto ctx');
    assertNoDuplicateOps(ops, 'episode_intro_startup');
    assertNoDuplicateTextOps(ops, 'episode_intro_startup');

    const cmp = strictCompare('episode_intro_startup', 44, 145, ops);
    assert.equal(cmp.summary.matchedOps, 34);
    assert.equal(cmp.summary.missingNativeOps, 0);
    assert.equal(cmp.summary.extraWebOps, 0);
    assert.equal(cmp.summary.fieldMismatches, 0);
    assert.equal(cmp.summary.zOrderSwaps, 0);
    assert.equal(cmp.summary.totalDiagnostics, 0);

    const summary = findText(ops, INTRO_SUMMARY);
    assert.deepEqual(summary.box, [315, 276, 645, 50]);
    assert.deepEqual(summary.clip, [315, 231, 645, 141]);
    assert.equal(summary.fontSlot, 0);
    assert.equal(summary.color, '#b8b8b8');
    assert.equal(summary.outlineColor, '#000000');

    const pct = findText(ops, '0%');
    assert.deepEqual(pct.box, [896, 409, 64, 24]);
    assert.deepEqual(pct.clip, [896, 406, 64, 30]);
    assert.equal(pct.fontSlot, 1);

    const voice = findText(ops, '음성 적용중');
    assert.deepEqual(voice.box, [0, 575, 123, 24]);
    assert.deepEqual(voice.clip, [0, 571, 123, 32]);
    assert.equal(voice.fontSlot, 1);
    assert.equal(voice.color, '#878787');

    assert.equal(intro.form.controlByReg(80).isHidden(), true, 'replay RBB2 hidden without continue save');
    assert.equal(intro.form.controlByReg(65).isHidden(), true, 'locked voice badge hidden');
    assert.equal(intro.form.controlByReg(17).isHidden(), true, 'pressed CancelBtn overlay hidden');

    const sprite = intro.form.regOrder.find((ctrl) => ctrl.anim !== null && !ctrl.isHidden());
    assert.ok(sprite, 'hydrated Form 44 has visible animated sprite controls');
    const before = { tick: sprite.anim.tick, cutIdx: sprite.anim.cutIdx, idWord: sprite.idWord };
    for (let i = 0; i < 10; i += 1) {
      drawCflUiForm(realRecordingCtx(), intro.form, REAL_ASSETS, { traceSink: () => {} });
    }
    assert.equal(sprite.anim.tick, before.tick);
    assert.equal(sprite.anim.cutIdx, before.cutIdx);
    assert.equal(sprite.idWord, before.idWord);
  });
});

test('intro Form 44 SPRITE_END: active appear->idle transitions; inactive overlays stay hidden', () => {
  const intro = createCflUiIntroForm(PARSED_44, { surface: SURFACE });
  const stripeRest = intro.form.controlByReg(1);
  const stripeAppear = intro.form.controlByReg(2);
  stripeRest.setVisible(false);
  stripeAppear.setVisible(true);
  assert.equal(stripeAppear.fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true);
  assert.equal(stripeAppear.isHidden(), true);
  assert.equal(stripeRest.isHidden(), false);

  assert.equal(intro.form.controlByReg(30).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), false);
  assert.equal(intro.form.controlByReg(29).isHidden(), true, 'inactive SubEP badge stays hidden');
});

test('routemap/intro hydration isolation and no hardcoded cutIdx overrides', () => {
  const routeA = createCflUiRouteMapForm(PARSED_43, {
    surface: SURFACE, currencies: { film: 5, maxFilm: 5, token: 120, cash: 30 },
  });
  const routeB = createCflUiRouteMapForm(PARSED_43, { surface: SURFACE });
  const opsA = [];
  const opsB = [];
  drawCflUiForm(realRecordingCtx(), routeA.form, REAL_ASSETS, { traceSink: (op) => opsA.push(op) });
  drawCflUiForm(realRecordingCtx(), routeB.form, REAL_ASSETS, { traceSink: (op) => opsB.push(op) });
  assert.deepEqual(byKind(opsA, 'number').map((op) => op.value), [0, 5, 5, 120, 30]);
  assert.deepEqual(byKind(opsB, 'number').map((op) => op.value), [0, 0, 0, 0, 0]);

  const introA = createCflUiIntroForm(PARSED_44, { surface: SURFACE, hasContinue: true });
  const introB = createCflUiIntroForm(PARSED_44, { surface: SURFACE, hasContinue: false });
  assert.equal(introA.form.controlByReg(80).isHidden(), false);
  assert.equal(introB.form.controlByReg(80).isHidden(), true);

  for (const name of ['routemap-form.js', 'intro-form.js']) {
    const source = fs.readFileSync(path.join(FORMS_DIR, name), 'utf8');
    assert.doesNotMatch(source, /cutIdx\s*:\s*[1-9]\d*/, `${name} has no hardcoded nonzero cutIdx override`);
  }
});

test('routemap Form 43 dynamic live features: multi-node timeline, recharge timer, pressed swaps, scrollbar, fades, playAppear processTick, bridge exports', () => {
  assert.ok(Object.isFrozen(ROP5_FORM43_HYDRATION));
  assert.ok(Object.isFrozen(ROP5_ROUTE_REQUIRED_SETS));
  assert.deepEqual([...ROP5_ROUTE_BITMAP_SETS], [1407, 1155, 1156, 1157, 505, 1183, 32]);
  assert.equal(ROP5_ROUTE_BITMAP_IMAGES.length, 12);
  assert.ok(rop5RouteRequiredSets({ bgSetNo: 88, nodes: [{ titleSpriteSet: 550 }] }).includes(88));
  assert.ok(rop5RouteRequiredSets({ bgSetNo: 88, nodes: [{ titleSpriteSet: 550 }] }).includes(550));

  const nodes = [
    {
      kind: 'route-node', nodeKind: 0, panel: 'RoutePart#0', nodeIndex: -1, partIdx: 0,
      state: 3, playable: false, visible: true, paintRect: { x: 148, y: 243, w: 154, h: 154 },
    },
    {
      kind: 'route-node', nodeKind: 1, panel: 'RouteNode#0', nodeIndex: 0, chapter: 0,
      faceSet: 471, faceIdx: 0, state: 3, playable: true, completion: 100,
      visible: true, paintRect: { x: 501, y: 243, w: 154, h: 154 },
    },
    {
      kind: 'route-node', nodeKind: 2, panel: 'RouteNode#10', nodeIndex: 10, parentNodeIndex: 0,
      chapter: 10, faceSet: 471, faceIdx: 1, state: 2, playable: true, completion: 35,
      visible: true, paintRect: { x: 501, y: 389, w: 154, h: 154 },
    },
    {
      kind: 'route-node', nodeKind: 3, panel: 'RouteNode#1', nodeIndex: 1, chapter: 1,
      faceSet: 471, faceIdx: 2, state: 0, playable: true, isFocus: true, existDg: true,
      completion: 42, bgSpriteSet: 72, numSpriteSet: 512, titleSpriteSet: 545,
      visible: true, paintRect: { x: 815, y: 243, w: 154, h: 154 },
    },
  ];
  const clipRects = [];
  const ctx = {
    ...realRecordingCtx(),
    rect(x, y, w, h) { clipRects.push([x, y, w, h]); },
  };
  const route = createCflUiRouteMapForm(PARSED_43, {
    surface: SURFACE,
    nodes,
    routeViewport: { x: 148, y: 62, w: 812, h: 448 },
    scrollX: 120,
    scrollMax: 400,
    scrollAlpha: 80,
    film: 3,
    maxFilm: 5,
    rechargeSec: 3661,
    token: 250,
    cash: 15,
    keyCount: 109,
    pressedPanel: 'FriendBtn',
    tapBurst: { nodeIndex: 1, cutIdx: 3 },
    bgFadeAlpha: 40,
    fadeOutAlpha: 25,
    playAppear: true,
  });

  // Tick 10: rail appear 460:1 still running -> opaque black cover, no timeline yet.
  for (let t = 0; t < 10; t += 1) route.form.processTick(REAL_ASSETS.spriteSet);
  const opsAppear = [];
  drawCflUiForm(realRecordingCtx(), route.form, REAL_ASSETS, { traceSink: (op) => opsAppear.push(op) });
  assert.ok(opsAppear.some((op) => op.kind === 'sprite' && op.setNo === 460 && op.dataIdx === 1 && op.cutIdx === 10), 'tick 10 plays 460:1 cut 10');
  assert.equal(opsAppear.some((op) => op.kind === 'sprite' && op.setNo === 463), false, 'timeline hidden while rail appears');
  assert.ok(opsAppear.some((op) => op.kind === 'rect' && op.role === 'route-bg-fade' && op.alpha === 255), 'opaque bg cover during rail appear');

  // Tick 35: rail settled (460:0), numeral settled (512:0), focus transitioned (463:35 -> 463:34).
  for (let t = 0; t < 25; t += 1) route.form.processTick(REAL_ASSETS.spriteSet);
  const opsLive = [];
  drawCflUiForm(ctx, route.form, REAL_ASSETS, { traceSink: (op) => opsLive.push(op) });
  assert.ok(clipRects.some(([x, y, w, h]) => x === 148 && y === 62 && w === 812 && h === 448), 'chapter nodes clip to routeViewport at x=148');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 460 && op.dataIdx === 0), 'rail settled to 460:0');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 512 && op.dataIdx === 0), 'numeral settled to 512:0 via processTick');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 34), 'focus halo settled to 463:34 loop via processTick');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 22), 'cleared main uses 463:22');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 26), 'uncleared sub uses 463:26');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 32), 'cleared-parent uncleared-sub branch uses 463:32');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 50), 'cleared main draws CLEAR 463:50');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 51), 'new-open sub draws NEW 463:51');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 58), 'extra node draws EXTRA 463:58');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 40), 'existDg focus node draws CONTINUE 463:40');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 57 && op.cutIdx === 3), 'tapBurst draws 463:57 cut 3');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 896 && op.dataIdx === 6), 'pressed FriendBtn swaps to 896:6');
  assert.ok(opsLive.some((op) => op.kind === 'sprite' && op.setNo === 891 && op.dataIdx === 0), 'film < maxFilm shows 891:0 recharge bg');
  assert.deepEqual(
    byKind(opsLive, 'number').filter((op) => op.setNo === 1156).map((op) => op.value),
    [1, 1, 1],
    'rechargeSec 3661 formats 01:01:01 in 1156:2',
  );
  assert.equal(byKind(opsLive, 'image').filter((op) => op.setNo === 1156 && op.imgNo === 1).length, 2, 'two 1156:1 colons');
  assert.deepEqual(
    byKind(opsLive, 'number').filter((op) => op.role === 'node-completion').map((op) => op.value),
    [100, 35, 42],
    'every playable node renders its own 505:19 completion %',
  );
  assert.ok(byKind(opsLive, 'image').some((op) => op.setNo === 1407 && op.imgNo === 0), 'HScrollBar 1407:0 thumb drawn when scrollAlpha > 0');
  assert.ok(byKind(opsLive, 'number').some((op) => op.role === 'key-hud' && op.displayText === '99+'), 'Key HUD 1183:9 99+ drawn for keyCount 109');
  assert.ok(byKind(opsLive, 'image').some((op) => op.role === 'key-hud-plus' && op.setNo === 1183 && op.imgNo === 10), 'Key HUD 1183:10 + drawn');
  assert.ok(byKind(opsLive, 'rect').some((op) => op.role === 'route-bg-fade'), 'bgFadeAlpha overlay emitted');
  assert.ok(byKind(opsLive, 'rect').some((op) => op.role === 'route-fade-out'), 'fadeOutAlpha overlay emitted');
});
