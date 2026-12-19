// Wave 6B Job 2: native Form 4 (`1_3.bin` GameMenu), Form 13 (`1_12.bin`
// SystemMenu), and Form 14 (`1_13.bin` Options) tests migrated onto the
// canonical `cfl-ui` adapters + `drawCflUiForm`, plus canonical `form-paint.js`
// hydration/required-sets checks and Form 1 `ui/hud.js` tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
} from '../../../src/packs/rop5/render/form-paint.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import {
  CFL_UI_EVENT,
  CFL_UI_TOUCH_TYPE,
  drawCflUiForm,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  createCflUiGameMenuForm,
  createCflUiOptionsForm,
} from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { createCflUiSystemMenuForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import { roP5HudFormOps, roP5HudLayout } from '../../../src/packs/rop5/ui/hud.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const PRESS = CFL_UI_TOUCH_TYPE.PRESS;
const RELEASE_IN = CFL_UI_TOUCH_TYPE.RELEASE_IN;

/** Parse one real shipped gameui blob (`public/assets5/blobs/gameui.png/1_<id-1>.bin`). */
function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

const PARSED_4 = realParsedForm(4);
const PARSED_13 = realParsedForm(13);
const PARSED_14 = realParsedForm(14);

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const texts = [];
  const draws = [];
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
    rect: noop,
    clip: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, font: this.font });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, fills, strokes, texts, draws };
}

/** Fake sprite/image assets that record every resolved `(setNo, dataIdx)`. */
function recordingAssets(seen = []) {
  return {
    spriteSet(setNo) {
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
    },
    spriteImage: (setNo, idx) => ({ setNo, idx, width: 8, height: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => ({ drawable: { width: 8, height: 8 }, w: 8, h: 8 }),
    measure: () => 8,
  };
}

function drawFormTrace(form, ctx, assets) {
  const ops = [];
  drawCflUiForm(ctx, form, assets, { traceSink: (op) => ops.push(op) });
  return ops;
}

function hasSpriteOp(ops, setNo, dataIdx) {
  return ops.some((op) => op.kind === 'sprite' && op.setNo === setNo && op.dataIdx === dataIdx);
}

function seenData(seen, setNo) {
  return seen.filter((entry) => entry.type === 'data' && entry.setNo === setNo).map((entry) => entry.dataIdx);
}

function fireKey(ctrl, touchType) {
  return ctrl.fireEvent(CFL_UI_EVENT.KEYPRESS, { touchType });
}

function fireSpriteEnd(form, regs) {
  for (const reg of regs) {
    form.controlByReg(reg).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  }
}

function assertNoWireframes(fills) {
  for (const fill of fills) {
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
    assert.notEqual(fill.style, '#162236');
  }
}

function hydrationPairs(hydration) {
  return hydration.sprites.map((sprite) => `${sprite.set}:${sprite.data}`);
}

test('wave2-gamemenu: FORM4 hydration covers SET_4 + SET_10 panels + SET_263 cancel', () => {
  const form4Hydration = ROP5_FORM_HYDRATION[4];
  const form4Sets = ROP5_FORM_REQUIRED_SETS[4];
  const pairs = hydrationPairs(form4Hydration);
  for (const pair of ['4:0', '4:3', '4:7', '4:11', '4:15', '4:19', '4:22', '4:25', '4:28', '263:0', '10:0', '10:3', '10:12', '10:9']) {
    assert.ok(pairs.includes(pair), `missing ${pair}`);
  }
  // Native Z-order: labels (19/22/25/28) BEFORE circles (3/7/11/15),
  // then 263 + badge, then the SET_10 panels.
  const at = (pair) => pairs.indexOf(pair);
  assert.ok(at('4:0') < at('4:19') && at('4:19') < at('4:3'), '4:0, labels before circles');
  assert.ok(at('4:28') < at('4:3') && at('4:15') < at('263:0'), 'labels, circles, then cancel');
  assert.ok(at('263:0') < at('30:0') && at('30:2') < at('10:0'), 'badge after cancel, before panels');
  assert.ok(at('10:0') < at('10:3') && at('10:12') < at('10:9'), 'panel order 10:0,10:3,10:12,10:9');
  const cancel = form4Hydration.sprites.find((sprite) => sprite.set === 263 && sprite.data === 0);
  assert.equal(cancel.role, 'form-cancel');
  assert.equal(cancel.panel, 'CancelBut');
  const mainGoal = form4Hydration.sprites.find((sprite) => sprite.set === 10 && sprite.data === 0);
  assert.equal(mainGoal.role, 'form-panel');
  assert.equal(mainGoal.panel, 'MainGoalText');
  const location = form4Hydration.sprites.find((sprite) => sprite.set === 10 && sprite.data === 12);
  assert.equal(location.panel, 'LocationText');
  assert.deepEqual([...form4Hydration.hideSets], [30]);
  assert.deepEqual([...form4Sets], [4, 10, 263, 30]);
  assert.ok(Object.isFrozen(form4Hydration));
  assert.ok(Object.isFrozen(form4Sets));
});

test('wave2-gamemenu: cfl-ui Form 4 paints hydrated SET_4/SET_10/SET_263, pressed swaps, ABGR 38px/20px texts', () => {
  const actions = [];
  const closes = [];
  const menu = createCflUiGameMenuForm(PARSED_4, {
    surface: SURFACE,
    mainGoal: '탑형 남자를 찾아라',
    subGoals: ['단서 찾기', { text: '증거 수집', cleared: true }, '심문하기'],
    location: ['회색도시', '사건 현장'],
    unreadCount: 0,
    onAction: (arg) => actions.push(arg),
    onClose: (arg) => closes.push(arg),
  });
  assert.equal(menu.form.formId, 4);

  // Stage-1 appear legs play before Stage-2 SET_10 panels enter.
  const appearRec = recordingCtx();
  const appearOps = drawFormTrace(menu.form, appearRec.ctx, recordingAssets());
  for (const [setNo, dataIdx] of [[4, 1], [4, 4], [4, 8], [4, 12], [4, 16], [263, 1]]) {
    assert.ok(hasSpriteOp(appearOps, setNo, dataIdx), `Stage-1 appear ${setNo}:${dataIdx}`);
  }
  assert.ok(!hasSpriteOp(appearOps, 10, 0) && !hasSpriteOp(appearOps, 10, 1), 'SET_10 stays hidden until 4:16 ends');

  // Complete Stage-1 appear legs (`35` triggers Stage-2 SET_10 appear legs).
  fireSpriteEnd(menu.form, [2, 17, 21, 25, 35, 39]);
  assert.equal(closes.length, 0, 'appear-leg SPRITE_END hands off without closing');
  const stage2Rec = recordingCtx();
  const stage2Ops = drawFormTrace(menu.form, stage2Rec.ctx, recordingAssets());
  for (const dataIdx of [1, 4, 13, 10]) {
    assert.ok(hasSpriteOp(stage2Ops, 10, dataIdx), `Stage-2 appear 10:${dataIdx}`);
  }

  // Complete Stage-2 appear legs so every rest sprite is active.
  fireSpriteEnd(menu.form, [44, 47, 52, 55]);

  const seen = [];
  const restRec = recordingCtx();
  const restOps = drawFormTrace(menu.form, restRec.ctx, recordingAssets(seen));
  for (const [setNo, dataIdx] of [
    [4, 0], [4, 19], [4, 22], [4, 25], [4, 28],
    [4, 3], [4, 7], [4, 11], [4, 15],
    [263, 0],
    [10, 0], [10, 3], [10, 12], [10, 9],
  ]) {
    assert.ok(hasSpriteOp(restOps, setNo, dataIdx), `rest sprite ${setNo}:${dataIdx} emitted`);
    assert.ok(seenData(seen, setNo).includes(dataIdx), `rest sprite ${setNo}:${dataIdx} resolved`);
  }

  const scrimOp = restOps.find((op) => op.kind === 'rect' && op.role === 'backdrop');
  assert.ok(scrimOp, 'backdrop scrim rect emitted');
  assert.equal(scrimOp.color, '#353c23');
  assert.equal(scrimOp.alpha, 204);
  assert.equal(scrimOp.alphaByte, 204);
  assert.deepEqual(scrimOp.box, [0, 0, 960, 640]);
  assert.deepEqual(
    restRec.fills.find((fill) => fill.style === '#353c23'),
    { x: 0, y: 0, w: 960, h: 640, style: '#353c23', alpha: 204 / 255 },
    'native #353c23 scrim at alpha 204 (FillFullAlphaRect 80%)',
  );
  assertNoWireframes(restRec.fills);

  const mainGoal = restOps.find((op) => op.kind === 'text' && op.panel === 'MainGoalText');
  assert.ok(mainGoal, 'MainGoalText op emitted');
  assert.equal(mainGoal.text, '탑형 남자를 찾아라');
  assert.equal(mainGoal.fontSlot, 0);
  assert.equal(mainGoal.fontSize, 38);
  assert.equal(mainGoal.lineHeight, 50);
  assert.equal(mainGoal.color, '#ffffff');
  assert.equal(mainGoal.outlineColor, '#1d7fb7');
  assert.equal(mainGoal.alpha, 255);
  assert.equal(mainGoal.blend, 'source-over');

  const subGoals = restOps.filter((op) => op.kind === 'text' && op.panel === 'SubGoalText');
  assert.deepEqual(subGoals.map((op) => op.text), ['단서 찾기', '증거 수집', '심문하기']);
  for (const op of subGoals) {
    assert.equal(op.fontSlot, 1);
    assert.equal(op.fontSize, 20);
    assert.equal(op.color, '#ffffff');
    assert.equal(op.outlineColor, '#000000');
    assert.equal(op.alpha, 255);
  }

  const location = restOps.find((op) => op.kind === 'text' && op.panel === 'LocationText');
  assert.ok(location, 'LocationText op emitted');
  assert.equal(location.text, '회색도시/사건 현장');
  assert.equal(location.fontSlot, 0);
  assert.equal(location.fontSize, 38);
  assert.equal(location.lineHeight, 50);
  assert.equal(location.color, '#ffffff');
  assert.equal(location.outlineColor, '#1d7fb7');

  const paintedTexts = restRec.texts.map((entry) => entry.text);
  for (const text of ['탑형 남자를 찾아라', '단서 찾기', '증거 수집', '심문하기', '회색도시/사건 현장']) {
    assert.ok(paintedTexts.includes(text), `ctx.fillText painted ${text}`);
  }
  assert.ok(!paintedTexts.includes('게임 메뉴'), 'no fake top bar title');

  // Pressed reg swaps (SaveBut panel 59 -> pressed reg 18 / 4:5, CancelBut panel 58 -> 40 / 263:2).
  menu.setPressedReg(59);
  assert.equal(menu.getPressedReg(), 18);
  const savePressedRec = recordingCtx();
  const savePressedOps = drawFormTrace(menu.form, savePressedRec.ctx, recordingAssets());
  assert.ok(hasSpriteOp(savePressedOps, 4, 5), 'SaveBut pressed variant 4:5');
  assert.ok(!hasSpriteOp(savePressedOps, 4, 3), 'SaveBut rest 4:3 swapped out');
  assertNoWireframes(savePressedRec.fills);

  menu.setPressedReg(58);
  assert.equal(menu.getPressedReg(), 40);
  const cancelPressedRec = recordingCtx();
  const cancelPressedOps = drawFormTrace(menu.form, cancelPressedRec.ctx, recordingAssets());
  assert.ok(hasSpriteOp(cancelPressedOps, 263, 2), 'CancelBut pressed variant 263:2');
  assert.ok(!hasSpriteOp(cancelPressedOps, 263, 0), 'CancelBut rest 263:0 swapped out');
  assert.ok(hasSpriteOp(cancelPressedOps, 4, 3), 'SaveBut rest 4:3 restored');
  assertNoWireframes(cancelPressedRec.fills);

  menu.setPressedReg(null);
  assert.equal(menu.getPressedReg(), null);
  const resetOps = drawFormTrace(menu.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(resetOps, 4, 3) && hasSpriteOp(resetOps, 263, 0), 'rest faces restored');
  assert.ok(!hasSpriteOp(resetOps, 4, 5) && !hasSpriteOp(resetOps, 263, 2), 'pressed variants hidden');

  // Release-inside keypresses fire actions; PRESS alone does not.
  assert.equal(fireKey(menu.form.controlByReg(59), PRESS), false);
  assert.equal(actions.length, 0);
  for (const reg of [59, 60, 61, 62]) assert.equal(fireKey(menu.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(actions.map((arg) => arg.panel), ['SaveBut', 'StoryBut', 'CollBut', 'SystemBut']);
  assert.equal(fireKey(menu.form.controlByReg(58), RELEASE_IN), true);
  assert.deepEqual(closes, [{ reason: 'cancel' }]);
});

test('wave3-gamemenu: cfl-ui Form 4 unread badge variants (0 hidden, 3->30:1, 12->30:0, 120->30:2)', () => {
  const menu = createCflUiGameMenuForm(PARSED_4, {
    surface: SURFACE,
    mainGoal: '목표',
    location: '현장',
    unreadCount: 0,
  });

  const ops0 = drawFormTrace(menu.form, recordingCtx().ctx, recordingAssets());
  assert.ok(!ops0.some((op) => op.role === 'unread-badge'), 'unreadCount 0 hides badge');

  const cases = [
    { count: 3, dataIdx: 1, box: [801, 153, 35, 34] },
    { count: 12, dataIdx: 0, box: [796, 153, 46, 34] },
    { count: 120, dataIdx: 2, box: [790, 153, 57, 34] },
  ];
  for (const { count, dataIdx, box } of cases) {
    menu.setMeta({ unreadCount: count });
    const rec = recordingCtx();
    const seen = [];
    const ops = drawFormTrace(menu.form, rec.ctx, recordingAssets(seen));
    const spriteIdx = ops.findIndex((op) => op.kind === 'sprite' && op.role === 'unread-badge');
    const textIdx = ops.findIndex((op) => op.kind === 'text' && op.role === 'unread-badge');
    assert.ok(spriteIdx >= 0 && textIdx > spriteIdx, `count ${count}: badge sprite emitted before count text`);
    const badgeSprite = ops[spriteIdx];
    const badgeText = ops[textIdx];
    assert.equal(badgeSprite.setNo, 30);
    assert.equal(badgeSprite.dataIdx, dataIdx);
    assert.equal(badgeSprite.panel, 'CollBut');
    assert.ok(seenData(seen, 30).includes(dataIdx), `SET_30:${dataIdx} resolved`);
    assert.equal(badgeText.text, String(count));
    assert.equal(badgeText.count, count);
    assert.equal(badgeText.setNo, 30);
    assert.equal(badgeText.dataIdx, dataIdx);
    assert.equal(badgeText.fontSlot, 1);
    assert.equal(badgeText.fontSize, 20);
    assert.equal(badgeText.color, '#ffffff');
    assert.equal(badgeText.outlineColor, '#000000');
    assert.deepEqual(badgeText.box, box);
    assert.ok(rec.texts.some((entry) => entry.text === String(count)), `ctx.fillText drew ${count}`);
  }

  menu.setMeta({ unreadCount: 0 });
  const opsReset = drawFormTrace(menu.form, recordingCtx().ctx, recordingAssets());
  assert.ok(!opsReset.some((op) => op.role === 'unread-badge'), 'resetting unreadCount to 0 hides badge');
});

test('wave2-systemmenu: FORM13 hydration and cfl-ui Form 13 (SET_17/18/21/263, pressed swaps, appear)', () => {
  const form13Hydration = ROP5_FORM_HYDRATION[13];
  const form13Sets = ROP5_FORM_REQUIRED_SETS[13];
  const pairs = hydrationPairs(form13Hydration);
  for (const pair of ['21:23', '17:23', '21:0', '21:3', '18:0', '18:3', '18:16', '18:20', '18:23', '18:26', '18:30', '18:33', '18:36', '18:40', '18:43', '263:0']) {
    assert.ok(pairs.includes(pair), `missing ${pair}`);
  }
  const cancel = form13Hydration.sprites.find((sprite) => sprite.set === 263);
  assert.equal(cancel.panel, 'CancelBtn');
  assert.equal(cancel.role, 'form-cancel');
  assert.deepEqual([...form13Hydration.hideSets], []);
  assert.deepEqual([...form13Sets], [17, 18, 21, 263]);
  assert.ok(Object.isFrozen(form13Hydration));
  assert.ok(Object.isFrozen(form13Sets));

  const hits = [];
  const sys = createCflUiSystemMenuForm(PARSED_13, {
    surface: SURFACE,
    noneAppearTicks: 2,
    onOption: (e) => hits.push(e.panel),
    onHelp: (e) => hits.push(e.panel),
    onMainMenu: (e) => hits.push(e.panel),
    onClose: (e) => hits.push(e.panel),
  });
  assert.equal(sys.form.formId, 13);

  const seen = [];
  const rec = recordingCtx();
  const ops = drawFormTrace(sys.form, rec.ctx, recordingAssets(seen));
  for (const [setNo, dataIdx] of [
    [21, 23], [17, 23], [21, 0], [21, 3],
    [18, 0], [18, 3], [18, 16], [18, 20], [18, 23],
    [18, 26], [18, 30], [18, 33], [18, 36], [18, 40], [18, 43],
    [263, 0],
  ]) {
    assert.ok(hasSpriteOp(ops, setNo, dataIdx), `rest sprite ${setNo}:${dataIdx} emitted`);
    assert.ok(seenData(seen, setNo).includes(dataIdx), `rest sprite ${setNo}:${dataIdx} resolved`);
  }
  assert.ok(ops.some((op) => op.kind === 'rect' && op.color === '#000000' && op.alpha === 255), 'NoneAppearDirection cover active at tick 0');
  assert.ok(!rec.texts.some((entry) => entry.text === '시스템 메뉴'), 'no fake header bar');
  assert.equal(rec.strokes.length, 0, 'native sprite swap owns press; no synthetic strokeRect border');
  assertNoWireframes(rec.fills);

  // Advance past noneAppearTicks to dismiss the entry cover.
  sys.form.processTick(null);
  sys.form.processTick(null);
  const settledOps = drawFormTrace(sys.form, recordingCtx().ctx, recordingAssets());
  assert.ok(!settledOps.some((op) => op.kind === 'rect' && op.color === '#000000'), 'NoneAppearDirection hides after noneAppearTicks');

  // Pressed swaps: HelpBtn panel reg 53 -> 16 (18:28), CancelBtn panel reg 55 -> 49 (263:2).
  sys.setPressedReg(53);
  assert.equal(sys.getPressedReg(), 16);
  const helpRec = recordingCtx();
  const helpOps = drawFormTrace(sys.form, helpRec.ctx, recordingAssets());
  assert.ok(hasSpriteOp(helpOps, 18, 28), 'HelpBtn pressed variant 18:28');
  assert.ok(!hasSpriteOp(helpOps, 18, 26), 'HelpBtn rest 18:26 swapped out');
  assert.ok(hasSpriteOp(helpOps, 18, 16) && hasSpriteOp(helpOps, 18, 36) && hasSpriteOp(helpOps, 263, 0));
  assertNoWireframes(helpRec.fills);

  sys.setPressedReg(55);
  assert.equal(sys.getPressedReg(), 49);
  const cancelOps = drawFormTrace(sys.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(cancelOps, 263, 2), 'CancelBtn pressed variant 263:2');
  assert.ok(!hasSpriteOp(cancelOps, 263, 0), 'CancelBtn rest 263:0 swapped out');
  assert.ok(hasSpriteOp(cancelOps, 18, 26), 'HelpBtn rest 18:26 restored');

  sys.setPressedReg(null);
  assert.equal(sys.getPressedReg(), null);
  const restAgain = drawFormTrace(sys.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(restAgain, 18, 26) && hasSpriteOp(restAgain, 263, 0));

  // Appear mode: Stage-1 `17:24` (reg 2) triggers Stage-2 appear legs via SPRITE_END.
  const appearSys = createCflUiSystemMenuForm(PARSED_13, { surface: SURFACE, appear: true });
  const a0 = drawFormTrace(appearSys.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(a0, 17, 24) && hasSpriteOp(a0, 263, 1), 'Stage-1 appear legs active');
  assert.ok(!hasSpriteOp(a0, 18, 17) && !hasSpriteOp(a0, 18, 16), 'Stage-2 hidden before 17:24 ends');
  fireSpriteEnd(appearSys.form, [2]);
  const a1 = drawFormTrace(appearSys.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(a1, 17, 23) && hasSpriteOp(a1, 18, 17) && hasSpriteOp(a1, 21, 1), 'Stage-2 appear legs start on 17:24 SPRITE_END');

  // Release-inside button keypresses only.
  for (const reg of [52, 53, 54, 55]) assert.equal(fireKey(sys.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(hits, []);
  for (const reg of [52, 53, 54, 55]) assert.equal(fireKey(sys.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(hits, ['OptionBtn', 'HelpBtn', 'MainMenuBtn', 'CancelBtn']);
});

test('wave2-options: FORM14 hydration covers chrome + tabs + rows and required sets', () => {
  const form14Hydration = ROP5_FORM_HYDRATION[14];
  const form14Sets = ROP5_FORM_REQUIRED_SETS[14];
  const pairs = hydrationPairs(form14Hydration);
  for (const pair of ['21:23', '17:23', '17:15', '21:0', '21:3', '28:23', '28:26', '263:0', '28:19', '28:29', '28:33', '28:36', '28:40', '28:0', '28:8', '28:4']) {
    assert.ok(pairs.includes(pair), `missing ${pair}`);
  }
  for (const pair of ['470:0', '28:30', '28:34', '28:37', '28:41']) {
    assert.ok(!pairs.includes(pair), `native rest hydration has no ghost ${pair}`);
  }
  assert.deepEqual([...form14Sets], [21, 17, 28, 263]);
  assert.ok(Object.isFrozen(form14Hydration));
  assert.ok(Object.isFrozen(form14Sets));
});

test('wave2-options: cfl-ui Form 14 gameplay vs sound tabs, ABGR 38px/20px texts, and pressed regs', () => {
  const opt = createCflUiOptionsForm(PARSED_14, {
    surface: SURFACE,
    fromMainMenu: false,
    initialOptions: { memberNo: '777', version: '2.1.0' },
  });
  assert.equal(opt.form.formId, 14);
  assert.equal(opt.getTab(), 'gameplay');
  assert.deepEqual(opt.getBackdropSets(), [21, 17]);

  // Complete appear-leg handoffs (`17:24`, `21:4`, `28:24`, `28:27`, `263:1`, `28:37`).
  fireSpriteEnd(opt.form, [5, 110, 116, 119, 122, 137]);

  const gSeen = [];
  const gRec = recordingCtx();
  const gOps = drawFormTrace(opt.form, gRec.ctx, recordingAssets(gSeen));
  assert.ok(hasSpriteOp(gOps, 21, 23), 'in-game backdrop 21:23 emitted');
  assert.ok(!hasSpriteOp(gOps, 470, 0), '470:0 absent for in-game Options');
  for (const [setNo, dataIdx] of [
    [17, 23], [17, 15], [21, 0], [21, 3],
    [28, 23], [28, 26], [263, 0], [28, 19],
    [28, 33], [28, 36], [28, 0], [28, 8], [28, 4],
    [28, 46], [28, 49], [28, 53], [28, 57],
  ]) {
    assert.ok(hasSpriteOp(gOps, setNo, dataIdx), `gameplay sprite ${setNo}:${dataIdx} emitted`);
    assert.ok(seenData(gSeen, setNo).includes(dataIdx), `gameplay sprite ${setNo}:${dataIdx} resolved`);
  }
  assert.ok(!hasSpriteOp(gOps, 28, 29) && !hasSpriteOp(gOps, 28, 40), 'sound-active tab sprites absent on gameplay tab');
  for (const dataIdx of [30, 34, 37, 41]) {
    assert.ok(!hasSpriteOp(gOps, 28, dataIdx), `settled gameplay tab leaks no ghost 28:${dataIdx}`);
  }
  assert.equal(opt.form.controlByReg(10).isHidden(), false, 'gameplay container reg 10 visible');
  assert.equal(opt.form.controlByReg(60).isHidden(), true, 'sound container reg 60 hidden');

  const gTextOps = gOps.filter((op) => op.kind === 'text');
  assert.equal(gTextOps.length, 5, 'gameplay tab emits 5 text ops (2 titles, 2 values, footer)');
  for (const text of ['진동', '게임 알림', 'OFF']) {
    const op = gTextOps.find((entry) => entry.text === text);
    assert.ok(op, `gameplay text ${text}`);
    assert.equal(op.fontSlot, 0);
    assert.equal(op.fontSize, 38);
    assert.equal(op.lineHeight, 50);
    assert.equal(op.color, '#f6ffc1');
    assert.equal(op.outlineColor, '#616509');
    assert.equal(op.alpha, 255);
  }
  const footer = gTextOps.find((entry) => entry.panel === 'IDVersionText');
  assert.ok(footer, 'footer text op emitted');
  assert.equal(footer.text, '카카오 회원번호 : 777\n현재 버전 : 2.1.0');
  assert.equal(footer.fontSlot, 1);
  assert.equal(footer.fontSize, 20);
  assert.equal(footer.color, '#a8a333');
  assert.equal(footer.outlineColor, '#2e2c01');

  const gPaintedTexts = gRec.texts.map((entry) => entry.text);
  for (const banned of ['환경 설정', '게임 플레이', '사운드', '기본값', '푸시 알림', '켜짐', '꺼짐']) {
    assert.ok(!gPaintedTexts.includes(banned), `gameplay never paints ${banned}`);
  }
  assertNoWireframes(gRec.fills);

  // Switch to sound tab via SoundBtnA (reg 147).
  assert.equal(fireKey(opt.form.controlByReg(147), RELEASE_IN), true);
  assert.equal(opt.getTab(), 'sound');
  assert.equal(opt.form.controlByReg(10).isHidden(), true, 'gameplay container reg 10 hidden on sound tab');
  assert.equal(opt.form.controlByReg(60).isHidden(), false, 'sound container reg 60 visible on sound tab');

  const sRec = recordingCtx();
  const sOps = drawFormTrace(opt.form, sRec.ctx, recordingAssets());
  assert.ok(hasSpriteOp(sOps, 28, 29), 'inactive GamePlay tab 28:29');
  assert.ok(hasSpriteOp(sOps, 28, 40), 'active Sound tab 28:40');
  assert.ok(!hasSpriteOp(sOps, 28, 33) && !hasSpriteOp(sOps, 28, 36), 'gameplay-tab pair hidden on sound tab');
  const sTextOps = sOps.filter((op) => op.kind === 'text');
  assert.equal(sTextOps.length, 6, 'sound tab emits 6 text ops (3 titles, 3 values)');
  for (const label of ['배경음', '효과음', '음성', '5']) {
    const op = sTextOps.find((entry) => entry.text === label);
    assert.ok(op, `sound text ${label}`);
    assert.equal(op.fontSize, 38);
    assert.equal(op.color, '#f6ffc1');
    assert.equal(op.outlineColor, '#616509');
  }
  assert.ok(!sTextOps.some((op) => op.panel === 'IDVersionText' || op.text === '진동'), 'gameplay copy absent on sound tab');

  // Step Sound_Line3_RBtn pressed swap (100 -> 101 / 28:5), CancelBtn (121 -> 122 / 263:1), DefaultBtn (125 -> 126 / 28:20).
  opt.setPressedReg(100);
  assert.equal(opt.getPressedReg(), 101);
  assert.ok(hasSpriteOp(drawFormTrace(opt.form, recordingCtx().ctx, recordingAssets()), 28, 5), 'Sound_Line3_RBtn pressed 28:5');
  opt.setPressedReg(121);
  assert.equal(opt.getPressedReg(), 122);
  const cOps = drawFormTrace(opt.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(cOps, 263, 1) && !hasSpriteOp(cOps, 263, 0), 'CancelBtn pressed 263:1 swaps out 263:0');
  opt.setPressedReg(125);
  assert.equal(opt.getPressedReg(), 126);
  const dOps = drawFormTrace(opt.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(dOps, 28, 20) && !hasSpriteOp(dOps, 28, 19), 'DefaultBtn pressed 28:20 swaps out 28:19');

  // Switch back to gameplay tab and verify GamePlay_Line1_LBtn (13 -> 14 / 28:1) and CustomerCenter (53 -> 55 / 28:59).
  assert.equal(fireKey(opt.form.controlByReg(145), RELEASE_IN), true);
  assert.equal(opt.getTab(), 'gameplay');
  opt.setPressedReg(13);
  assert.equal(opt.getPressedReg(), 14);
  assert.ok(hasSpriteOp(drawFormTrace(opt.form, recordingCtx().ctx, recordingAssets()), 28, 1), 'GamePlay_Line1_LBtn pressed 28:1');
  opt.setPressedReg(53);
  assert.equal(opt.getPressedReg(), 55);
  const aOps = drawFormTrace(opt.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(aOps, 28, 59) && !hasSpriteOp(aOps, 28, 57), 'Touch_CustomerCenterBtn pressed 28:59 swaps out 28:57');
  opt.setPressedReg(null);
  assert.equal(opt.getPressedReg(), null);
  const restoredOps = drawFormTrace(opt.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(restoredOps, 263, 0) && hasSpriteOp(restoredOps, 28, 19) && hasSpriteOp(restoredOps, 28, 57));
  assertNoWireframes(sRec.fills);
});

test('wave3-options: cfl-ui Form 14 fromMainMenu backdrop, appear handoff, and zero ghost transitions at rest', () => {
  const mainOpt = createCflUiOptionsForm(PARSED_14, { surface: SURFACE, fromMainMenu: true });
  assert.deepEqual(mainOpt.getBackdropSets(), [72, 470]);
  const mainOps = drawFormTrace(mainOpt.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(mainOps, 72, 0) && hasSpriteOp(mainOps, 470, 0), 'fromMainMenu paints 72:0 + 470:0 backdrop');
  assert.ok(!hasSpriteOp(mainOps, 21, 23) && !hasSpriteOp(mainOps, 17, 23) && !hasSpriteOp(mainOps, 17, 24), 'in-game backdrop suppressed on fromMainMenu');

  // In-game appear leg `17:24` hands off to `17:23`, and `28:37` hands off to `28:36`.
  const inGame = createCflUiOptionsForm(PARSED_14, { surface: SURFACE, fromMainMenu: false });
  const initialOps = drawFormTrace(inGame.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(initialOps, 17, 24) && hasSpriteOp(initialOps, 28, 37), 'appear legs start active at tick 0');
  fireSpriteEnd(inGame.form, [5, 110, 116, 119, 122, 137]);
  const restOps = drawFormTrace(inGame.form, recordingCtx().ctx, recordingAssets());
  assert.ok(hasSpriteOp(restOps, 17, 23) && hasSpriteOp(restOps, 28, 36), 'idle legs replace appear legs');
  for (const dataIdx of [30, 34, 37, 41]) {
    assert.ok(!hasSpriteOp(restOps, 28, dataIdx), `settled rest leaks no ghost transition 28:${dataIdx}`);
  }
});

test('cfl-ui minimal-ctx safety: GameMenu, SystemMenu, and Options draw cleanly on stub ctx and null assets', () => {
  // Minimal text-and-rect stub (no save/restore/beginPath/rect/clip/translate/scale/drawImage/measureText).
  // `paintRop5TextBlock` requires `strokeText` alongside `fillText` when an outline is set.
  const minimalCtx = { fillRect() {}, fillText() {}, strokeText() {} };
  const bareCtx = {};
  const adapters = [
    createCflUiGameMenuForm(PARSED_4, {
      surface: SURFACE,
      mainGoal: '목표',
      subGoals: ['세부 목표'],
      location: ['회색도시', '현장'],
      unreadCount: 5,
    }),
    createCflUiSystemMenuForm(PARSED_13, { surface: SURFACE }),
    createCflUiOptionsForm(PARSED_14, { surface: SURFACE, fromMainMenu: false }),
    createCflUiOptionsForm(PARSED_14, { surface: SURFACE, fromMainMenu: true }),
  ];

  for (const adapter of adapters) {
    const sprite = adapter.form.regOrder.find((ctrl) => ctrl.anim !== null);
    assert.ok(sprite, `form ${adapter.form.formId} carries animated sprite controls`);
    const before = { tick: sprite.anim.tick, cutIdx: sprite.anim.cutIdx, idWord: sprite.idWord };
    for (const ctx of [minimalCtx, bareCtx, null]) {
      assert.doesNotThrow(() => {
        const ops = drawFormTrace(adapter.form, ctx, null);
        assert.ok(Array.isArray(ops), `form ${adapter.form.formId} emits trace array with null assets`);
      });
    }
    assert.deepEqual(
      { tick: sprite.anim.tick, cutIdx: sprite.anim.cutIdx, idWord: sprite.idWord },
      before,
      `form ${adapter.form.formId} draw never mutates animation or visibility state`,
    );
  }
});

test('wave3-hud: Form 1 bottom buttons at native coordinates, pass panel hidden, badge digits are 11x16', () => {
  const surface = { width: 960, height: 640 };
  const ops = roP5HudFormOps({
    surface,
    passVisible: false,
    backVisible: true,
    observeVisible: true,
    talkVisible: true,
    unreadCount: 3,
  });
  const byRole = (role) => ops.find((op) => op.role === role);
  assert.deepEqual([byRole('hud-menubut').x, byRole('hud-menubut').y], [851, 0], 'menuBut 231:0 at (851,0)');
  assert.deepEqual(byRole('hud-menubut').sprite, { setNo: 231, dataIdx: 0, cutIdx: 0 });
  assert.deepEqual([byRole('hud-back').x, byRole('hud-back').y], [264, 585], 'backBtn 6:0 at (264,585)');
  assert.deepEqual(byRole('hud-back').sprite, { setNo: 6, dataIdx: 0, cutIdx: 0 });
  // Ops sit at the anchored containers; the 919/8 sprite frame parts
  // carry (+50,+46)/(+101,+106) internally, so the painted art lands
  // at (-1,555) / (850,547) with no double offset here.
  assert.deepEqual([byRole('hud-observe').x, byRole('hud-observe').y], [-51, 509], 'observeBtn 919:0 container at (-51,509), art renders at (-1,555)');
  assert.deepEqual(byRole('hud-observe').sprite, { setNo: 919, dataIdx: 0, cutIdx: 0 });
  assert.deepEqual([byRole('hud-talk').x, byRole('hud-talk').y], [749, 441], 'talkBtn 8:0 container at (749,441), art renders at (850,547)');
  assert.deepEqual(byRole('hud-talk').sprite, { setNo: 8, dataIdx: 0, cutIdx: 0 });
  assert.equal(byRole('hud-pass'), undefined, 'passPanel 3:0 hidden when passVisible is false');
  assert.equal(byRole('hud-item'), undefined, 'no item slot in the native rest state');

  const digits = byRole('hud-unread-count');
  assert.equal(digits.setNo, 32, 'unread digits from IMG 32:1');
  assert.equal(digits.imgNo, 1);
  assert.deepEqual([digits.width, digits.height], [11, 16], 'single 11x16 digit cell, never the 110x16 strip');
  assert.deepEqual(digits.box, { x: 930, y: 9, w: 11, h: 16 });
  assert.equal(digits.count, 3);

  const layout = roP5HudLayout(null, surface);
  assert.deepEqual(layout.backBtn, { x: 264, y: 585, w: 113, h: 55 });
  assert.deepEqual(layout.observeBtn, { x: -51, y: 509, w: 84, h: 85 });
  assert.deepEqual(layout.talkBtn, { x: 749, y: 441, w: 99, h: 85 });
  assert.deepEqual(layout.menuArt, { x: 851, y: 0, w: 109, h: 110 });
});
