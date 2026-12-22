// @ts-check
/**
 * Room of Prey 5 — `cfl-ui` hub form adapters (Wave 3A Shard 4).
 *
 * Loads the real shipped `gameui.png` blobs (Form 53 `1_52.bin`, Form 14
 * `1_13.bin`, Form 4 `1_3.bin`) and pins: release-inside-only keypress
 * callbacks, structured traceSink text ops at native font sizes
 * (slot-0 38px on 960x640, slot-1 20px), per-instance isolation, and the
 * pure-draw invariant (10 draws never mutate animation state).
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
import {
  createCflUiGameMenuForm,
  createCflUiOptionsForm,
  createCflUiTitleForm,
} from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import {
  ROP5_FONT_SLOTS,
  getRop5FontMetrics,
  measureRop5CharWidth,
  setRop5FontMetrics,
} from '../../../src/packs/rop5/render/typography.js';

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

const PARSED_53 = realParsedForm(53);
const PARSED_54 = realParsedForm(54);
const PARSED_14 = realParsedForm(14);
const PARSED_4 = realParsedForm(4);

/** Minimal recording 2d context (same duck type as the engine test). */
function recordingCtx() {
  const ctx = {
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
  return ctx;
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

const CANONICAL_OP_KINDS = new Set(['sprite', 'image', 'text', 'rect', 'number']);

/** Assert a value is a 4-element finite integer array `[x, y, w, h]`. */
function assertIntRect(value, label) {
  assert.ok(Array.isArray(value) && value.length === 4, `${label} must be a 4-element array`);
  for (let i = 0; i < 4; i += 1) {
    assert.ok(Number.isInteger(value[i]), `${label}[${i}] must be an integer, got ${String(value[i])}`);
  }
}

/** Assert every emitted trace op satisfies the canonical rop5-draw-trace-v1 shape. */
function assertCanonicalOps(ops, label) {
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const where = `${label} ops[${i}]`;
    assert.ok(CANONICAL_OP_KINDS.has(op.kind), `${where} has non-canonical kind '${String(op.kind)}'`);
    assert.ok(
      Number.isInteger(op.alpha) && op.alpha >= 0 && op.alpha <= 255,
      `${where} alpha must be integer 0..255, got ${String(op.alpha)}`,
    );
    assert.equal(op.blend, 'source-over', `${where} blend must be 'source-over'`);
    assertIntRect(op.clip, `${where}.clip`);
    if (op.kind === 'text' || op.kind === 'rect' || op.kind === 'number') {
      assertIntRect(op.box, `${where}.box`);
    }
    if (op.kind === 'sprite' || op.kind === 'image') {
      assert.equal(typeof op.flip, 'boolean', `${where} flip must be boolean`);
    }
  }
}

/** Assert zero duplicate text ops within a single draw. */
function assertNoDuplicateTexts(ops, label) {
  const seen = new Set();
  for (const op of ops) {
    if (op.kind !== 'text') continue;
    const key = `${op.panel ?? ''}|${op.role ?? ''}|${op.text ?? ''}|${Array.isArray(op.box) ? op.box.join(',') : ''}`;
    assert.equal(seen.has(key), false, `${label} emitted duplicate text op: ${key}`);
    seen.add(key);
  }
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

/**
 * Expected raw per-glyph paints for one structured text op: each glyph
 * starts at the op box x plus the cumulative FreeType advances of the
 * preceding glyphs and their letterSpace; y is box top + baseline.
 */
function expectedGlyphPaints(text, box, font, letterSpace) {
  const y = box[1] + font.baselineOffset;
  let x = box[0];
  return Array.from(text).map((ch) => {
    const paint = { text: ch, x, y };
    x += measureRop5CharWidth(ch, font) + letterSpace;
    return paint;
  });
}

/** Fire a KEYPRESS touch phase on a control; returns the handler result. */
function fireKey(ctrl, touchType) {
  return ctrl.fireEvent(CFL_UI_EVENT.KEYPRESS, {
    sender: ctrl, touchType, regIndex: ctrl.regIndex ?? null,
  });
}

const RELEASE_IN = CFL_UI_TOUCH_TYPE.RELEASE_IN;
const PRESS = CFL_UI_TOUCH_TYPE.PRESS;

test('hub forms barrel: exports the three adapter factories', () => {
  assert.equal(typeof createCflUiTitleForm, 'function');
  assert.equal(typeof createCflUiOptionsForm, 'function');
  assert.equal(typeof createCflUiGameMenuForm, 'function');
});

test('title Form 53: release-inside fires Kakao/Guest, press alone does not', () => {
  let kakao = 0;
  let guest = 0;
  const phases = [];
  const title = createCflUiTitleForm(PARSED_53, {
    surface: SURFACE,
    onKakaoLogin: () => { kakao += 1; },
    onGuestStart: () => { guest += 1; },
    onSpritePhase: (phase) => { phases.push(phase); },
  });
  assert.equal(title.form.formId, 53);
  const kakaoCtrl = title.form.controlByReg(28);
  const guestCtrl = title.form.controlByReg(29);
  assert.ok(kakaoCtrl && guestCtrl, 'Form 53 regs 28/29 exist');

  assert.equal(fireKey(kakaoCtrl, PRESS), false);
  assert.equal(fireKey(guestCtrl, PRESS), false);
  assert.equal(kakao, 0, 'PRESS never fires KakaoLogin');
  assert.equal(guest, 0, 'PRESS never fires GuestStart');

  assert.equal(fireKey(kakaoCtrl, RELEASE_IN), true);
  assert.equal(fireKey(guestCtrl, RELEASE_IN), true);
  assert.equal(kakao, 1);
  assert.equal(guest, 1);

  const spriteCtrl = title.form.controlByReg(0);
  spriteCtrl.fireEvent(CFL_UI_EVENT.SPRITE_END, {
    sender: spriteCtrl, setNo: 777, dataIdx: 0, repeatMode: 0,
  });
  assert.deepEqual(phases, [{ regIndex: 0, setNo: 777, dataIdx: 0, repeatMode: 0 }]);
});

test('title Form 53: traceSink emits the version op; two instances stay isolated', () => {
  withFontMetrics(() => {
    assert.ok(getRop5FontMetrics(), 'metrics installed inside withFontMetrics');
    const a = createCflUiTitleForm(PARSED_53, { surface: SURFACE, versionText: '1.0.0' });
    const b = createCflUiTitleForm(PARSED_54, { surface: SURFACE, versionText: '9.9.9' });
    assert.equal(b.form.formId, 54, 'Form 54 (1_53.bin) builds through the same adapter');
    assert.ok(b.form.controlByReg(28) && b.form.controlByReg(29), 'Form 54 touch regs guarded present');

    const ops = drawOps(a.form);
    assertCanonicalOps(ops, 'title53');
    assertNoDuplicateTexts(ops, 'title53');
    const allTexts = ops.filter((op) => op.kind === 'text');
    assert.equal(allTexts.length, 1, 'title Form 53 emits strictly 1 text op');
    assert.equal(allTexts[0].panel, 'VersionText');
    const versions = allTexts.filter((op) => op.text === '1.0.0');
    assert.equal(versions.length, 1, 'exactly one version text op per draw');
    assert.equal(versions[0].fontSize, 20);
    assert.equal(versions[0].fontSlot, 1);
    assert.equal(versions[0].color, '#adbdb2');
    assert.equal(versions[0].outlineColor, '#edefee');
    assert.equal(versions[0].alpha, 255);
    assert.equal(versions[0].blend, 'source-over');
    assert.deepEqual(versions[0].box, [10, 9, 940, 24]);
    assert.deepEqual(versions[0].clip, [10, 5, 940, 32]);
    assert.deepEqual(versions[0].wrappedLines, ['1.0.0']);
    assert.equal(a.getVersionText(), '1.0.0');

    a.setVersionText('2.0.0');
    assert.equal(a.getVersionText(), '2.0.0');
    assert.equal(b.getVersionText(), '9.9.9', 'instance B version untouched by A');
    const bOps = drawOps(b.form);
    assertCanonicalOps(bOps, 'title54');
    assert.equal(bOps.filter((op) => op.kind === 'text').length, 1, 'title Form 54 emits strictly 1 text op');
    assert.ok(findText(bOps, '9.9.9'), 'instance B paints its own version');
    assert.equal(findText(bOps, '2.0.0'), null, 'instance B never leaks A text');
    assert.ok(findText(drawOps(a.form), '2.0.0'), 'instance A paints the updated version');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('options Form 14 (fromMainMenu): backdrop sets, 38px rows, 20px footer', () => {
  withFontMetrics(() => {
    const adapter = createCflUiOptionsForm(PARSED_14, {
      surface: SURFACE, fromMainMenu: true,
    });
    assert.equal(adapter.form.formId, 14);
    assert.equal(adapter.fromMainMenu, true);
    assert.equal(adapter.getTab(), 'gameplay');
    assert.deepEqual(adapter.getOptions(), {
      vib: false, push: false, bg: 5, eff: 5, voice: 5, memberNo: '0', version: '1.0.0',
    });

    const ops = drawOps(adapter.form);
    assertCanonicalOps(ops, 'opt14-mainMenu');
    assertNoDuplicateTexts(ops, 'opt14-mainMenu');
    assert.equal(ops.some((op) => op.kind === 'mode'), false, 'no non-canonical mode op emitted');
    assert.ok(ops.some((op) => op.kind === 'sprite' && op.setNo === 72 && op.dataIdx === 0 && op.role === 'backdrop'));
    assert.ok(ops.some((op) => op.kind === 'sprite' && op.setNo === 470 && op.dataIdx === 0 && op.role === 'backdrop'));
    assert.equal(ops.filter((op) => op.kind === 'text').length, 5, 'options gameplay tab emits strictly 5 text ops');

    for (const label of ['진동', '게임 알림', 'OFF']) {
      const op = findText(ops, label);
      assert.ok(op, `trace emits ${label}`);
      assert.equal(op.fontSize, 38, `${label} at slot-0 38px on 960x640`);
      assert.equal(op.lineHeight, 50, `${label} slot-0 height 50`);
      assert.equal(op.color, '#f6ffc1');
      assert.equal(op.outlineColor, '#616509');
      assert.equal(op.alpha, 255);
      assert.equal(op.blend, 'source-over');
    }
    assert.deepEqual(findText(ops, '진동').box, [200, 199, 224, 50]);
    assert.deepEqual(findText(ops, '진동').clip, [200, 189, 224, 76]);
    assert.deepEqual(findText(ops, '게임 알림').box, [200, 260, 224, 50]);
    assert.deepEqual(findText(ops, '게임 알림').clip, [200, 250, 224, 76]);
    assert.deepEqual(findText(ops, 'OFF').box, [527, 199, 250, 50]);
    assert.deepEqual(findText(ops, 'OFF').clip, [527, 209, 250, 36]);
    const pushValue = ops.find((op) => op.kind === 'text' && op.role === 'pushValue');
    assert.ok(pushValue, 'trace emits pushValue OFF');
    assert.deepEqual(pushValue.box, [527, 260, 250, 50]);
    assert.deepEqual(pushValue.clip, [527, 270, 250, 36]);

    const footer = findText(ops, '카카오 회원번호 : 0\n현재 버전 : 1.0.0');
    assert.ok(footer, 'footer text op emitted');
    assert.equal(footer.fontSize, 20);
    assert.equal(footer.fontSlot, 1);
    assert.equal(footer.color, '#a8a333');
    assert.equal(footer.outlineColor, '#2e2c01');
    assert.equal(footer.alpha, 255);
    assert.equal(footer.blend, 'source-over');
    assert.equal(footer.lineHeight, 24);
    assert.equal(footer.baselineOffset, 19);
    // Canonical fixture box [560,434,589,24] is center-anchored (align 18):
    // web top-left y = native center 434 minus half the 2-line extent (2*24).
    assert.deepEqual(footer.box, [266, 410, 589, 48]);
    assert.deepEqual(footer.clip, [266, 407, 589, 54]);
    assert.deepEqual(footer.wrappedLines, ['카카오 회원번호 : 0', '현재 버전 : 1.0.0']);
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('options Form 14 (in-game): tab switch, toggles, levels, default, cancel, sprite-end', () => {
  withFontMetrics(() => {
    const changes = [];
    const closes = [];
    let defaults = 0;
    const adapter = createCflUiOptionsForm(PARSED_14, {
      surface: SURFACE,
      fromMainMenu: false,
      initialOptions: { memberNo: '12345' },
      onChange: (change) => { changes.push(change); },
      onClose: (arg) => { closes.push(arg); },
      onDefault: () => { defaults += 1; },
    });
    const ops0 = drawOps(adapter.form);
    assertCanonicalOps(ops0, 'opt14-inGame-game');
    assertNoDuplicateTexts(ops0, 'opt14-inGame-game');
    assert.equal(ops0.some((op) => op.kind === 'mode'), false, 'no non-canonical mode op emitted');
    assert.ok(ops0.some((op) => op.kind === 'sprite' && op.setNo === 21 && op.dataIdx === 23 && op.role === 'backdrop'));
    assert.ok(ops0.some((op) => op.kind === 'sprite' && op.setNo === 17 && op.dataIdx === 24), 'in-game scrolling grid appear leg (17:24) draws at tick 0');
    adapter.form.controlByReg(5).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
    assert.equal(closes.length, 0, 'appear-leg SPRITE_END hands off without closing');
    const opsAfterAppear = drawOps(adapter.form);
    assert.ok(opsAfterAppear.some((op) => op.kind === 'sprite' && op.setNo === 17 && op.dataIdx === 23), 'scrolling grid idle leg (17:23) takes over after appear');
    assert.equal(ops0.filter((op) => op.kind === 'text').length, 5, 'options gameplay tab emits strictly 5 text ops');

    // PRESS never toggles; release-inside on the vib/push arrows does.
    assert.equal(fireKey(adapter.form.controlByReg(26), PRESS), false);
    assert.equal(adapter.getOptions().vib, false);
    fireKey(adapter.form.controlByReg(26), RELEASE_IN);
    fireKey(adapter.form.controlByReg(39), RELEASE_IN);
    assert.equal(adapter.getOptions().vib, true, 'GamePlay_Line1_RBtn toggles vib on');
    assert.equal(adapter.getOptions().push, true, 'GamePlay_Line2_LBtn toggles push on');
    assert.ok(changes.length >= 2, 'onChange fired for toggle interactions');
    assert.ok(findText(drawOps(adapter.form), 'ON'), 'toggled row values paint ON');

    // Sound tab: title rows at 38px, arrows step levels within 0..10.
    fireKey(adapter.form.controlByReg(147), RELEASE_IN);
    assert.equal(adapter.getTab(), 'sound', 'SoundBtnA switches to the sound tab');
    const soundOps = drawOps(adapter.form);
    assertCanonicalOps(soundOps, 'opt14-inGame-sound');
    assertNoDuplicateTexts(soundOps, 'opt14-inGame-sound');
    assert.equal(soundOps.filter((op) => op.kind === 'text').length, 6, 'options sound tab emits strictly 6 text ops');
    for (const label of ['배경음', '효과음', '음성']) {
      const op = findText(soundOps, label);
      assert.ok(op, `sound trace emits ${label}`);
      assert.equal(op.fontSize, 38);
      assert.equal(op.color, '#f6ffc1');
    }
    assert.deepEqual(findText(soundOps, '배경음').box, [200, 234, 224, 50]);
    assert.deepEqual(findText(soundOps, '배경음').clip, [200, 224, 224, 76]);
    assert.deepEqual(findText(soundOps, '효과음').box, [200, 295, 224, 50]);
    assert.deepEqual(findText(soundOps, '효과음').clip, [200, 285, 224, 76]);
    assert.deepEqual(findText(soundOps, '음성').box, [200, 356, 224, 50]);
    assert.deepEqual(findText(soundOps, '음성').clip, [200, 346, 224, 76]);
    fireKey(adapter.form.controlByReg(77), RELEASE_IN);
    assert.equal(adapter.getOptions().bg, 6, 'Sound_Line1_RBtn steps bg up');
    fireKey(adapter.form.controlByReg(76), RELEASE_IN);
    fireKey(adapter.form.controlByReg(76), RELEASE_IN);
    assert.equal(adapter.getOptions().bg, 4, 'Sound_Line1_LBtn steps bg down');
    adapter.setOptions({ voice: 10 });
    fireKey(adapter.form.controlByReg(105), RELEASE_IN);
    assert.equal(adapter.getOptions().voice, 10, 'voice level clamps at 10');

    // Tab back, then Default resets the spec defaults (identity kept).
    fireKey(adapter.form.controlByReg(145), RELEASE_IN);
    assert.equal(adapter.getTab(), 'gameplay', 'GamePlayBtnA switches back');
    fireKey(adapter.form.controlByReg(144), RELEASE_IN);
    assert.equal(defaults, 1, 'DefaultBtn fires onDefault');
    assert.deepEqual(adapter.getOptions(), {
      vib: false, push: false, bg: 5, eff: 5, voice: 5, memberNo: '12345', version: '1.0.0',
    });

    // Cancel closes with a reason; sprite-end completes the close.
    fireKey(adapter.form.controlByReg(143), RELEASE_IN);
    assert.deepEqual(closes, [{ reason: 'cancel' }]);
    adapter.form.controlByReg(143).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
    assert.deepEqual(closes, [{ reason: 'cancel' }, { reason: 'sprite-end' }]);

    // Programmatic accessors: getOptions returns a copy, setTab round-trips.
    const copy = adapter.getOptions();
    copy.vib = true;
    assert.equal(adapter.getOptions().vib, false, 'mutating the copy never aliases state');
    adapter.setTab('sound');
    assert.equal(adapter.getTab(), 'sound');
    adapter.setTab('gameplay');
    assert.equal(adapter.getTab(), 'gameplay');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('options Form 14: ten draws never mutate anim, idWord, or option state', () => {
  withFontMetrics(() => {
    const adapter = createCflUiOptionsForm(PARSED_14, { surface: SURFACE });
    const sprite = adapter.form.regOrder.find((ctrl) => ctrl.anim !== null);
    assert.ok(sprite, 'options form carries animated sprite controls');
    const before = {
      tick: sprite.anim.tick, cutIdx: sprite.anim.cutIdx, endFlag: sprite.anim.endFlag,
      idWord: sprite.idWord, hidden: sprite.isHidden(), options: adapter.getOptions(), tab: adapter.getTab(),
    };
    for (let i = 0; i < 10; i += 1) drawOps(adapter.form);
    assert.equal(sprite.anim.tick, before.tick, 'draw never advances anim.tick');
    assert.equal(sprite.anim.cutIdx, before.cutIdx, 'draw never advances anim.cutIdx');
    assert.equal(sprite.anim.endFlag, before.endFlag);
    assert.equal(sprite.idWord, before.idWord, 'draw never mutates idWord/visibility');
    assert.equal(sprite.isHidden(), before.hidden);
    assert.deepEqual(adapter.getOptions(), before.options, 'draw never mutates options');
    assert.equal(adapter.getTab(), before.tab);
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('gamemenu Form 4: release-inside buttons fire actions; press alone does not', () => {
  const actions = [];
  const closes = [];
  const menu = createCflUiGameMenuForm(PARSED_4, {
    surface: SURFACE,
    onAction: (arg) => { actions.push(arg); },
    onClose: (arg) => { closes.push(arg); },
  });
  assert.equal(menu.form.formId, 4);
  assert.equal(fireKey(menu.form.controlByReg(59), PRESS), false, 'SaveBut PRESS is inert');
  assert.equal(actions.length, 0);

  for (const reg of [59, 60, 61, 62]) {
    assert.equal(fireKey(menu.form.controlByReg(reg), RELEASE_IN), true);
  }
  assert.deepEqual(
    actions.map((arg) => arg.action),
    ['SaveBut', 'StoryBut', 'CollBut', 'SystemBut'],
  );
  assert.deepEqual(actions.map((arg) => arg.panel), ['SaveBut', 'StoryBut', 'CollBut', 'SystemBut']);

  fireKey(menu.form.controlByReg(58), RELEASE_IN);
  assert.deepEqual(closes, [{ reason: 'cancel' }]);
  menu.form.controlByReg(58).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  assert.deepEqual(closes, [{ reason: 'cancel' }, { reason: 'sprite-end' }]);
});

test('gamemenu Form 4: scrim rect, 38px goal/location, 20px sub-goals, tuple location, badge gating', () => {
  withFontMetrics(() => {
    const menu = createCflUiGameMenuForm(PARSED_4, {
      surface: SURFACE,
      mainGoal: '공사현장에서 나가라',
      subGoals: ['공사현장에서 나가라', '두 번째 목표'],
      location: ['폐쇄된 공사장', '서대문구 북아현동'],
      unreadCount: 0,
    });
    const ops = drawOps(menu.form);
    assertCanonicalOps(ops, 'gamemenu-0');
    assertNoDuplicateTexts(ops, 'gamemenu-0');

    const rects = ops.filter((op) => op.kind === 'rect' && op.color === '#353c23');
    assert.equal(rects.length, 1, 'exactly one scrim rect per draw');
    assert.equal(rects[0].alphaByte, 204);
    assert.equal(rects[0].alpha, 204, 'scrim alpha is integer byte 204');
    assert.equal(rects[0].blend, 'source-over');
    assert.deepEqual(rects[0].box, [0, 0, 960, 640]);
    assert.deepEqual(rects[0].clip, [0, 0, 960, 640]);

    const mainGoals = ops.filter((op) => op.kind === 'text' && op.role === 'MainGoalText');
    assert.equal(mainGoals.length, 1, 'strictly 1 MainGoalText op emitted');
    const mainGoal = mainGoals[0];
    assert.equal(mainGoal.fontSize, 38, 'MainGoalText at slot-0 38px on 960x640');
    assert.equal(mainGoal.lineHeight, 50);
    assert.equal(mainGoal.color, '#ffffff');
    assert.equal(mainGoal.outlineColor, '#1d7fb7');
    assert.equal(mainGoal.alpha, 255);
    assert.equal(mainGoal.blend, 'source-over');
    assert.deepEqual(mainGoal.box, [34, 62, 446, 50]);
    assert.deepEqual(mainGoal.clip, [34, 62, 446, 50]);

    const subGoals = ops.filter((op) => op.kind === 'text' && op.role === 'SubGoalText');
    assert.equal(subGoals.length, 2, 'strictly N SubGoalText ops emitted');
    assert.ok(subGoals.every((op) => op.fontSize === 20 && op.fontSlot === 1));
    assert.ok(subGoals.every((op) => op.color === '#ffffff' && op.outlineColor === '#000000'));
    assert.ok(subGoals.every((op) => op.alpha === 255 && op.blend === 'source-over'));
    assert.deepEqual(subGoals[0].box, [72, 128, 408, 24]);
    assert.deepEqual(subGoals[0].clip, [34, 119, 446, 238]);
    assert.deepEqual(subGoals[1].box, [72, 153, 408, 24]);
    assert.deepEqual(subGoals[1].clip, [34, 119, 446, 238]);

    const locations = ops.filter((op) => op.kind === 'text' && op.role === 'LocationText');
    assert.equal(locations.length, 1, 'strictly 1 LocationText op emitted');
    const location = locations[0];
    assert.equal(location.text, '폐쇄된 공사장/서대문구 북아현동', 'tuple location joins with /');
    assert.equal(location.fontSize, 38);
    assert.equal(location.outlineColor, '#1d7fb7');
    assert.equal(location.alpha, 255);
    assert.equal(location.blend, 'source-over');
    assert.deepEqual(location.box, [34, 572, 886, 50]);
    assert.deepEqual(location.clip, [34, 572, 886, 50]);

    assert.equal(ops.filter((op) => op.kind === 'text').length, 4, 'total text ops = 1 main + 2 sub + 1 location');
    assert.equal(ops.some((op) => op.kind === 'badge'), false, 'no non-canonical badge op emitted');
    assert.equal(
      ops.some((op) => op.role === 'unread-badge'),
      false,
      'unreadCount 0 never emits a badge',
    );
    assert.deepEqual(menu.getMeta(), {
      mainGoal: '공사현장에서 나가라',
      subGoals: ['공사현장에서 나가라', '두 번째 목표'],
      location: ['폐쇄된 공사장', '서대문구 북아현동'],
      unreadCount: 0,
    });
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('gamemenu Form 4: badge emits only above zero; setMeta updates location and count', () => {
  withFontMetrics(() => {
    const menu = createCflUiGameMenuForm(PARSED_4, {
      surface: SURFACE,
      mainGoal: '현재 목표',
      location: '폐쇄된 공사장/서대문구 북아현동',
      unreadCount: 3,
    });
    let ops = drawOps(menu.form);
    assertCanonicalOps(ops, 'gamemenu-3');
    assertNoDuplicateTexts(ops, 'gamemenu-3');
    assert.equal(ops.some((op) => op.kind === 'badge'), false, 'no non-canonical badge op emitted');
    const badgeSprites3 = ops.filter((op) => op.kind === 'sprite' && op.role === 'unread-badge');
    const badgeTexts3 = ops.filter((op) => op.kind === 'text' && op.role === 'unread-badge');
    assert.equal(badgeSprites3.length, 1, 'unreadCount 3 emits exactly one badge sprite');
    assert.equal(badgeSprites3[0].setNo, 30);
    assert.equal(badgeSprites3[0].dataIdx, 1, '1..9 maps to SET_30 variant 1');
    assert.equal(badgeTexts3.length, 1, 'unreadCount 3 emits exactly one badge text');
    assert.equal(badgeTexts3[0].count, 3);
    assert.equal(badgeTexts3[0].text, '3');
    assert.equal(badgeTexts3[0].setNo, 30);
    assert.equal(badgeTexts3[0].dataIdx, 1, '1..9 maps to SET_30 variant 1');
    assert.ok(findText(ops, '폐쇄된 공사장/서대문구 북아현동'), 'string location passes through');

    menu.setMeta({ location: ['해방촌', '용산구'], unreadCount: 12 });
    ops = drawOps(menu.form);
    assertCanonicalOps(ops, 'gamemenu-12');
    assertNoDuplicateTexts(ops, 'gamemenu-12');
    assert.equal(ops.some((op) => op.kind === 'badge'), false, 'no non-canonical badge op emitted');
    assert.ok(findText(ops, '해방촌/용산구'), 'setMeta tuple location reformats with /');
    const badgeSprite12 = ops.find((op) => op.kind === 'sprite' && op.role === 'unread-badge');
    const badgeText12 = ops.find((op) => op.kind === 'text' && op.role === 'unread-badge');
    assert.equal(badgeSprite12.setNo, 30);
    assert.equal(badgeSprite12.dataIdx, 0, '10..99 maps to SET_30 variant 0');
    assert.equal(badgeText12.count, 12);
    assert.equal(badgeText12.text, '12');
    assert.equal(badgeText12.dataIdx, 0, '10..99 maps to SET_30 variant 0');
    assert.equal(menu.getMeta().unreadCount, 12);

    menu.setMeta({ unreadCount: 120 });
    ops = drawOps(menu.form);
    assertCanonicalOps(ops, 'gamemenu-120');
    assertNoDuplicateTexts(ops, 'gamemenu-120');
    assert.equal(ops.some((op) => op.kind === 'badge'), false, 'no non-canonical badge op emitted');
    const badgeSprite120 = ops.find((op) => op.kind === 'sprite' && op.role === 'unread-badge');
    const badgeText120 = ops.find((op) => op.kind === 'text' && op.role === 'unread-badge');
    assert.equal(badgeSprite120.setNo, 30);
    assert.equal(badgeSprite120.dataIdx, 2, '100+ maps to SET_30 variant 2');
    assert.equal(badgeText120.count, 120);
    assert.equal(badgeText120.text, '120');
    assert.equal(badgeText120.dataIdx, 2, '100+ maps to SET_30 variant 2');

    menu.setMeta({ unreadCount: 0 });
    ops = drawOps(menu.form);
    assertCanonicalOps(ops, 'gamemenu-reset-0');
    assert.equal(ops.some((op) => op.kind === 'badge'), false, 'no non-canonical badge op emitted');
    assert.equal(ops.some((op) => op.role === 'unread-badge'), false, 'badge suppressed again at 0');
    assert.equal(menu.getMeta().unreadCount, 0);
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('gamemenu Form 4: installed metrics paint goal/location per glyph, ops stay whole', () => {
  withFontMetrics(() => {
    const slot0 = ROP5_FONT_SLOTS.slot0.big;
    const letterSpace = ROP5_FONT_METRICS.slots.slot0_big.letterSpace;
    assert.equal(letterSpace, slot0.letterSpace, 'metrics slot0_big letterSpace matches the slot-0 font spec');
    // Distinct slot0_big overrides (not the hangul default) make the
    // cumulative x steps observable glyph by glyph.
    const mainGoal = '가고구';
    const location = '용산구';
    const advances = Array.from(mainGoal, (ch) => measureRop5CharWidth(ch, slot0));
    assert.equal(new Set(advances).size, advances.length, 'mainGoal glyphs carry distinct FreeType advances');

    const menu = createCflUiGameMenuForm(PARSED_4, {
      surface: SURFACE, mainGoal, location, unreadCount: 0,
    });

    // Raw context spy (no renderer mock). measureText is a sentinel
    // (7px/code point) that no FreeType advance equals: with metrics
    // installed it must never drive glyph positions.
    const fills = [];
    const strokes = [];
    const ctx = {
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
      fillText(text, x, y) {
        fills.push({ text: String(text), x, y, args: arguments.length });
      },
      strokeText(text, x, y) {
        strokes.push({ text: String(text), x, y, args: arguments.length });
      },
      measureText(text) { return { width: Array.from(String(text)).length * 7 }; },
      beginPath() {},
      rect() {},
      clip() {},
    };
    const ops = [];
    drawCflUiForm(ctx, menu.form, fakeAssets(), { traceSink: (op) => ops.push(op) });
    assertCanonicalOps(ops, 'gamemenu-glyphs');
    assertNoDuplicateTexts(ops, 'gamemenu-glyphs');

    // Structured trace: exactly one complete op per goal/location text.
    const goals = ops.filter((op) => op.kind === 'text' && op.role === 'MainGoalText');
    const locations = ops.filter((op) => op.kind === 'text' && op.role === 'LocationText');
    assert.equal(ops.filter((op) => op.kind === 'text').length, 2, 'per-glyph paint never splits structured text ops');
    assert.equal(goals.length, 1, 'strictly 1 MainGoalText op');
    assert.equal(locations.length, 1, 'strictly 1 LocationText op');
    assert.equal(goals[0].text, mainGoal);
    assert.deepEqual(goals[0].wrappedLines, [mainGoal]);
    assert.deepEqual(goals[0].box, [34, 62, 446, 50]);
    assert.equal(locations[0].text, location);
    assert.deepEqual(locations[0].wrappedLines, [location]);
    assert.deepEqual(locations[0].box, [34, 572, 886, 50]);

    // Raw paint: single-glyph fillText/strokeText at FreeType steps.
    const expectedGoal = expectedGlyphPaints(mainGoal, goals[0].box, slot0, letterSpace);
    const expectedLocation = expectedGlyphPaints(location, locations[0].box, slot0, letterSpace);
    const glyphCount = expectedGoal.length + expectedLocation.length;
    assert.equal(fills.length, glyphCount, 'paint is exactly one fillText per glyph');
    assert.equal(strokes.length, glyphCount, 'paint is exactly one strokeText per glyph');
    assert.equal(
      fills.some((entry) => entry.text === mainGoal || entry.text === location),
      false,
      'no whole-string fillText slips through',
    );
    for (const entry of [...fills, ...strokes]) {
      assert.equal(Array.from(entry.text).length, 1, `painted unit '${entry.text}' is a single glyph`);
      assert.equal(entry.args, 3, 'fillText/strokeText never receive a 4th maxW arg');
    }
    const atY = (entries, y) => entries
      .filter((entry) => entry.y === y)
      .map((entry) => ({ text: entry.text, x: entry.x, y: entry.y }));
    assert.deepEqual(atY(fills, expectedGoal[0].y), expectedGoal, 'MainGoalText glyphs at advance+letterSpace steps');
    assert.deepEqual(atY(fills, expectedLocation[0].y), expectedLocation, 'LocationText glyphs at advance+letterSpace steps');
    assert.deepEqual(atY(strokes, expectedGoal[0].y), expectedGoal, 'MainGoalText outline strokes follow the same glyph steps');
    assert.deepEqual(atY(strokes, expectedLocation[0].y), expectedLocation, 'LocationText outline strokes follow the same glyph steps');
  });
  assert.equal(getRop5FontMetrics(), null, 'metrics cleared in finally');
});

test('hub form sources: ts-check headers, ZERO WeakMap, ZERO draw-mutation counters, no host imports', () => {
  const files = ['title-form.js', 'options-form.js', 'gamemenu-form.js', 'routemap-form.js', 'intro-form.js', 'popup-form.js', 'extra-form.js', 'collection-form.js', 'index.js'];
  assert.deepEqual(fs.readdirSync(FORMS_DIR).sort(), [...files].sort());
  for (const name of files) {
    const source = fs.readFileSync(path.join(FORMS_DIR, name), 'utf8');
    assert.ok(source.startsWith('// @ts-check'), `${name} carries ts-check`);
    assert.doesNotMatch(source, /new\s+WeakMap/, `${name} allocates no WeakMap`);
    assert.doesNotMatch(source, /\.draws\s*\+=/, `${name} has no .draws += counter`);
    assert.doesNotMatch(source, /\.draws\s*\+\+/, `${name} has no .draws ++ counter`);
    assert.doesNotMatch(source, /drawCount\s*(\+\+|\+=)/, `${name} has no drawCount counter`);
    assert.doesNotMatch(source, /(?:from|import\s*\()\s*['"][^'"]*host\//, `${name} never imports host`);
  }
});
