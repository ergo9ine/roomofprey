// Wave 2 Job 2: Form 2 TalkS native indices, Form 26 dual-ribbon MapName,
// Form 27 BigGoal (`SET_70:6..17`), and Form 1 HUD badge digits.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_TALK_BUTTONS,
  rop5TalkButtonArt,
  rop5TalkButtonRect,
} from '../../../src/packs/rop5/ui/dialogue.js';
import { roP5HudFormOps, roP5HudLayout } from '../../../src/packs/rop5/ui/hud.js';
import {
  paintRoP5Scene,
  planRoP5BigGoalOps,
  planRoP5Scene,
} from '../../../src/packs/rop5/render/scene.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiBannerForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/banner-form.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FORM27_BYTES = new Uint8Array(
  fs.readFileSync(path.join(HERE, '..', '..', '..', 'public', 'assets5', 'blobs', 'gameui.png', '1_26.bin')),
);
const FORM27 = parseRoP5Form(FORM27_BYTES, { formIndex: 26 });
const SURFACE = Object.freeze({ width: 960, height: 640 });

function recordingCtx() {
  const log = [];
  const state = {
    font: '', fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1,
    textAlign: '', textBaseline: '',
  };
  const stack = [];
  const push = (kind, args) => log.push({ kind, args, ...state });
  const ctx = {
    log,
    get font() { return state.font; },
    set font(v) { state.font = v; },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v) { state.lineWidth = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v) { state.textAlign = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v) { state.textBaseline = v; },
    save() { stack.push({ ...state }); push('save', []); },
    restore() {
      const prev = stack.pop();
      if (prev) Object.assign(state, prev);
      push('restore', []);
    },
    beginPath() { push('beginPath', []); },
    rect(x, y, w, h) { push('rect', [x, y, w, h]); },
    clip() { push('clip', []); },
    fillRect(x, y, w, h) { push('fillRect', [x, y, w, h]); },
    strokeRect(x, y, w, h) { push('strokeRect', [x, y, w, h]); },
    fillText(s, x, y) { push('fillText', [s, x, y]); },
    strokeText(s, x, y) { push('strokeText', [s, x, y]); },
    drawImage(...args) { push('drawImage', args); },
    translate() {},
    scale() {},
    rotate() {},
    measureText(s) { return { width: String(s).length * 10 }; },
  };
  return ctx;
}

function fills(ctx, text) {
  return ctx.log.filter((e) => e.kind === 'fillText' && (text === undefined || e.args[0] === text));
}

// ---------------------------------------------------------------------------
// Form 2 TalkS buttons: native `1_1.bin` rest/pressed indices, flush skip
// ---------------------------------------------------------------------------

test('TalkS: auto/backlog/skip use the native rest+pressed dataIdx pairs', () => {
  assert.deepEqual(ROP5_TALK_BUTTONS.auto.rest, { setNo: 5, dataIdx: 39 });
  assert.deepEqual(ROP5_TALK_BUTTONS.auto.pressed, { setNo: 5, dataIdx: 42 });
  assert.deepEqual(ROP5_TALK_BUTTONS.backlog.rest, { setNo: 5, dataIdx: 43 });
  assert.deepEqual(ROP5_TALK_BUTTONS.backlog.pressed, { setNo: 5, dataIdx: 46 });
  assert.deepEqual(ROP5_TALK_BUTTONS.skip.rest, { setNo: 5, dataIdx: 18 });
  assert.deepEqual(ROP5_TALK_BUTTONS.skip.pressed, { setNo: 5, dataIdx: 21 });
  assert.equal(ROP5_TALK_BUTTONS.skip.reg, 8);
  assert.notEqual(ROP5_TALK_BUTTONS.skip.pressed.dataIdx, 19, 'never the 5:19 close animation');
  assert.deepEqual(rop5TalkButtonArt('auto', false), { setNo: 5, dataIdx: 39 });
  assert.deepEqual(rop5TalkButtonArt('auto', true), { setNo: 5, dataIdx: 42 });
  assert.deepEqual(rop5TalkButtonArt('backlog', false), { setNo: 5, dataIdx: 43 });
  assert.deepEqual(rop5TalkButtonArt('backlog', true), { setNo: 5, dataIdx: 46 });
  assert.deepEqual(rop5TalkButtonArt('skip', false), { setNo: 5, dataIdx: 18 });
  assert.deepEqual(rop5TalkButtonArt('skip', true), { setNo: 5, dataIdx: 21 });
});

test('TalkS: skip rect is flush at the native anchor (844,583 on 960x640)', () => {
  assert.deepEqual(rop5TalkButtonRect('skip', SURFACE), { x: 844, y: 583, w: 116, h: 49 });
  assert.deepEqual(rop5TalkButtonRect('skip', null), { x: 844, y: 583, w: 116, h: 49 });
  assert.deepEqual(
    rop5TalkButtonRect('skip', { width: 720, height: 480 }),
    { x: 604, y: 423, w: 116, h: 49 },
  );
});

// ---------------------------------------------------------------------------
// Form 26 MapName: two stacked centre-anchored SET_70 ribbons
// ---------------------------------------------------------------------------

function mapNamePlan(mn) {
  const plan = planRoP5Scene({ viewW: 960, viewH: 640, mapName: mn });
  return plan.ops.filter((op) => op.stage === 'uiOverlay' && (op.kind === 'mapname' || op.sprite?.setNo === 70));
}

test('MapName hold: dual ribbons 70:0 + 70:3, cut 0, alpha 100, centred anchors', () => {
  const ops = mapNamePlan({
    name: '폐쇄된 공사장', subName: '공사장 안내', state: 1, counter: 0, alpha: 0, tick: 0,
  });
  const sprites = ops.filter((op) => op.kind === 'sprite');
  assert.equal(sprites.length, 4, 'backdrop pair + dual ribbons');
  assert.deepEqual(
    sprites.map((op) => [op.x, op.y, op.sprite.dataIdx, op.sprite.cutIdx]),
    [[83, 120, 18, 0], [83, 120, 19, 0], [256, 236, 0, 0], [306, 281, 3, 0]],
    'hold is unshifted (never 70:4 at dx=+110) and cut-pinned',
  );
  assert.ok(sprites.every((op) => op.sprite.setNo === 70));
  assert.deepEqual(sprites.map((op) => op.role), ['mapname-bg', 'mapname-bg-glow', 'mapname-upper', 'mapname-lower']);
  const texts = ops.filter((op) => op.kind === 'mapname');
  assert.equal(texts.length, 2);
  assert.equal(texts[0].text, '폐쇄된 공사장');
  assert.equal(texts[1].text, '공사장 안내');
  assert.equal(texts[1].subText, '공사장 안내');
  // CalcAlphaValue (scene.js): hold alpha = min(100, (counter + 1) * 10),
  // so counter 0 is 10 and the ramp saturates at counter 9 (inside the
  // native 43-tick hold) and stays 100 at counter 43.
  for (const t of texts) assert.equal(t.alpha, 10, 'hold alpha at counter 0 is (0+1)*10');
  for (const counter of [9, 43]) {
    const settled = mapNamePlan({
      name: '폐쇄된 공사장', subName: '공사장 안내', state: 1, counter,
    }).filter((op) => op.kind === 'mapname');
    assert.ok(settled.every((t) => t.alpha === 100), `hold alpha saturates at counter ${counter}`);
  }
  // Slot 0 upper / Slot 1 lower text ops (native ELF ABGR colours):
  // upper fill #ffb400 (0xff00b4ff) / outline #390200 (0xff000239).
  assert.deepEqual(
    texts.map((t) => [t.fontSlot, t.fontSize, t.fill, t.outline]),
    [[0, 38, '#ffb400', '#390200'], [1, 20, '#ffffff', '#353535']],
    'Slot 0/Slot 1 fill/outline/font fields',
  );
  assert.deepEqual(texts[0].rect, { x: 316, y: 253, w: 355, h: 43 });
  assert.deepEqual(texts[1].rect, { x: 328, y: 302, w: 355, h: 30 });
});

test('MapName appear/close: 70:1+70:4 ramp in, 70:2+70:5 ramp out at CalcAlphaValue 10*c', () => {
  const appear = mapNamePlan({ name: '항구', dText: '부두 설명', state: 0, counter: 0 });
  assert.deepEqual(
    appear.filter((op) => op.kind === 'sprite').map((op) => op.sprite.dataIdx),
    [18, 19, 1, 4],
  );
  // Scene CalcAlphaValue: state 0 (appear) text alpha is 0 at every
  // counter; the ribbon sprites carry the animation via their cutIdx.
  assert.equal(appear.find((op) => op.kind === 'mapname').alpha, 0, 'appear text alpha is 0 (state 0)');
  assert.equal(appear.find((op) => op.role === 'mapname-upper').sprite.cutIdx, 0);

  const appear2 = mapNamePlan({ name: '항구', state: 0, counter: 2 });
  assert.equal(appear2.find((op) => op.kind === 'mapname').alpha, 0, 'appear alpha stays 0 at counter 2');
  assert.equal(appear2.find((op) => op.role === 'mapname-upper').sprite.cutIdx, 2);
  // Appear datas are 16-cut loops: counter 16 wraps back to cut 0.
  const appearWrap = mapNamePlan({ name: '항구', state: 0, counter: 16 });
  assert.equal(appearWrap.find((op) => op.role === 'mapname-upper').sprite.cutIdx, 0, 'appear cut wraps at 16');

  const close = mapNamePlan({ name: '항구', subName: '설명', state: 2, counter: 3 });
  assert.deepEqual(
    close.filter((op) => op.kind === 'sprite').map((op) => op.sprite.dataIdx),
    [18, 19, 2, 5],
  );
  assert.equal(close.find((op) => op.kind === 'mapname').alpha, 30, 'close alpha is (6-3)*10');
  // Close ramp endpoints: counter 0 -> 60, counter 6 -> 0.
  assert.equal(
    mapNamePlan({ name: '항구', subName: '설명', state: 2, counter: 0 })
      .find((op) => op.kind === 'mapname').alpha,
    60,
    'close alpha at counter 0 is 6*10',
  );
  assert.equal(
    mapNamePlan({ name: '항구', subName: '설명', state: 2, counter: 6 })
      .find((op) => op.kind === 'mapname').alpha,
    0,
    'close alpha at counter 6 is 0',
  );
});

test('MapName: no sub text emits only the upper ribbon; explicit x/y overrides it', () => {
  const bare = mapNamePlan({ name: '항구', state: 1, counter: 0 });
  assert.equal(bare.filter((op) => op.kind === 'sprite').length, 3, 'backdrop pair + upper ribbon only');
  assert.equal(bare.filter((op) => op.kind === 'mapname').length, 1);

  const placed = mapNamePlan({ name: '항구', subName: '설명', state: 1, counter: 0, x: 100, y: 120 });
  const sprites = placed.filter((op) => op.kind === 'sprite');
  assert.deepEqual([sprites[2].x, sprites[2].y], [100, 120], 'caller x/y wins for the upper ribbon');
  assert.deepEqual([sprites[3].x, sprites[3].y], [306, 281], 'lower ribbon keeps its native anchor');
});

test('MapName paint: banner measurer only (ctx.measureText), centred Slot 0/Slot 1 text', () => {
  let dialogueMeasureCalls = 0;
  const assets = {
    measure: (_b, _pos, len) => { dialogueMeasureCalls += 1; return len * 38; },
    spriteSet: () => null,
    spriteImage: () => null,
    imageSize: () => null,
    imageAt: () => null,
  };
  const plan = planRoP5Scene({
    viewW: 960, viewH: 640,
    mapName: { name: '폐쇄된 공사장', subName: '공사장 안내', state: 1, counter: 0 },
  });
  const ctx = recordingCtx();
  paintRoP5Scene(ctx, plan, assets);
  assert.equal(dialogueMeasureCalls, 0, 'the 38px dialogue measurer is never borrowed');

  const upperText = '폐쇄된 공사장';
  const upper = fills(ctx, upperText);
  assert.equal(upper.length, 1);
  // Native Slot 0 ABGR colours: fill #ffb400 / outline #390200.
  assert.equal(upper[0].fillStyle, '#ffb400');
  assert.equal(upper[0].strokeStyle, '#390200');
  assert.equal(upper[0].font, '38px "RoP5Yba", serif', 'Slot 0 big face, no synthetic bold');
  assert.equal(upper[0].globalAlpha, 0.1, 'hold counter 0 alpha is 10% via globalAlpha');
  assert.deepEqual([upper[0].args[1], upper[0].args[2]], [455.5, 289.5]);
  const upperCentre = 316 + 355 / 2; // live Slot 0 text rect centre
  const upperTextW = upperText.length * 10 + (upperText.length - 1); // Slot 0 letterSpace 1
  assert.ok(Math.abs((upper[0].args[1] + upperTextW / 2) - upperCentre) < 0.001);

  const lowerText = '공사장 안내';
  const lower = fills(ctx, lowerText);
  assert.equal(lower.length, 1);
  assert.equal(lower[0].fillStyle, '#ffffff');
  assert.equal(lower[0].strokeStyle, '#353535', 'Slot 1 lower outline colour');
  assert.equal(lower[0].font, '20px "RoP5NanumGothic", sans-serif', 'Slot 1 face for lower ribbon');
  assert.equal(lower[0].globalAlpha, 0.1, 'lower text shares the hold alpha');
  // Form 26 native Slot 1 box [505,302,355,24], align 10 (top), baseline 19:
  // expected raw lower y is 302 + 19 = 321.
  assert.deepEqual([lower[0].args[1], lower[0].args[2]], [475.5, 321]);
  const lowerCentre = 328 + 355 / 2; // live Slot 1 text rect centre
  const lowerTextW = lowerText.length * 10; // Slot 1 letterSpace 0
  assert.ok(Math.abs((lower[0].args[1] + lowerTextW / 2) - lowerCentre) < 0.001);
  assert.ok(ctx.log.some((e) => e.kind === 'strokeText' && e.args[0] === upperText), 'outline pass for Slot 0');
  assert.ok(ctx.log.some((e) => e.kind === 'strokeText' && e.args[0] === lowerText), 'outline pass for Slot 1');
});

// ---------------------------------------------------------------------------
// Form 27 BigGoal: SET_70 band/divider/label/emblem planner + painter
// ---------------------------------------------------------------------------

test('BigGoal plan: hold/appear/close index triples at the native anchors', () => {
  const hold = planRoP5BigGoalOps({ kind: 'big', state: 1, text: '목표', alphaPct: 100 }, 960, 640);
  assert.deepEqual(hold.map((op) => op.sprite.dataIdx), [6, 9, 12]);
  assert.deepEqual(hold.map((op) => op.role), ['biggoal-bg', 'biggoal-divider', 'biggoal-label']);
  assert.deepEqual(
    hold.map((op) => [op.x, op.y]),
    [[-159, 208], [204, 276], [459, 253]],
  );
  assert.ok(hold.every((op) => op.sprite.setNo === 70 && op.alpha === 100));

  // The SET_12 stamp is the label (70:12 hold); the emblem (70:15/16/17)
  // is appended only for achieved banners, at (91, 60) — kind alone
  // never adds it.
  const achieved = planRoP5BigGoalOps({ kind: 'big', state: 1, text: '목표', alphaPct: 100, achieved: true }, 960, 640);
  assert.deepEqual(achieved.map((op) => op.sprite.dataIdx), [6, 9, 12, 15]);
  assert.deepEqual([achieved[3].x, achieved[3].y, achieved[3].role], [91, 60, 'biggoal-emblem']);

  const appear = planRoP5BigGoalOps({ kind: 'big', state: 0, text: '목표' }, 960, 640);
  assert.deepEqual(appear.map((op) => op.sprite.dataIdx), [7, 10, 13]);
  assert.deepEqual(
    appear.map((op) => [op.x, op.y]),
    hold.map((op) => [op.x, op.y]),
    'appear keeps the hold anchors',
  );
  assert.deepEqual(
    planRoP5BigGoalOps({ kind: 'big', state: 0, text: '목표', achieved: true }, 960, 640)
      .map((op) => op.sprite.dataIdx),
    [7, 10, 13, 16],
    'achieved appear adds emblem 70:16',
  );

  const close = planRoP5BigGoalOps({ kind: 'big', state: 2, text: '목표', alphaPct: 50 }, 960, 640);
  assert.deepEqual(close.map((op) => op.sprite.dataIdx), [8, 11, 14]);
  assert.ok(close.every((op) => op.alphaPct === 50));
  assert.deepEqual(
    planRoP5BigGoalOps({ kind: 'big', state: 2, text: '목표', alphaPct: 50, achieved: true }, 960, 640)
      .map((op) => op.sprite.dataIdx),
    [8, 11, 14, 17],
    'achieved close adds emblem 70:17',
  );

  const small = planRoP5BigGoalOps({ kind: 'goal', state: 1, text: '목표' }, 960, 640);
  assert.deepEqual(small.map((op) => op.sprite.dataIdx), [6, 9, 12], 'no emblem unless achieved');

  assert.deepEqual(planRoP5BigGoalOps(null, 960, 640), []);
});

function fakeSet70() {
  const data = { cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] };
  return {
    frames: [{ linkIdx: 0, parts: [{ image: 0, dx: 0, dy: 0, flip: 0, link: 0 }] }],
    links: [{ flags: 0 }],
    spriteDatas: Array.from({ length: 18 }, () => data),
  };
}

test('BigGoal paint: Form 27 cfl-ui paints SET_70 sprites plus centred goal text at alpha', () => {
  const seenSets = [];
  const assets = {
    spriteSet: (setNo) => { seenSets.push(setNo); return setNo === 70 ? fakeSet70() : null; },
    spriteImage: () => ({}),
    imageSize: () => ({ w: 10, h: 10 }),
  };
  const ctx = recordingCtx();
  const goalText = '공사장을 조사하라';
  const banner = createCflUiBannerForm(FORM27, {
    text: goalText, phase: 'idle', alpha: 0.5, surface: SURFACE,
  });
  const ops = [];
  drawCflUiForm(ctx, banner.form, assets, { traceSink: (op) => ops.push(op) });
  assert.ok(seenSets.includes(70), 'painter resolves SET_70');
  assert.ok(ctx.log.some((e) => e.kind === 'drawImage'), 'band sprites paint through the sprite path');
  const text = fills(ctx, goalText);
  assert.equal(text.length, 1);
  assert.equal(text[0].fillStyle, '#ffffff');
  assert.equal(text[0].strokeStyle, '#000000');
  assert.equal(text[0].font, '38px "RoP5Yba", serif', 'Slot 0 big goal face');
  assert.equal(text[0].globalAlpha, 0.5, 'alpha applies cleanly via globalAlpha');
  assert.ok(ops.some((op) => op.kind === 'sprite' && op.setNo === 70), 'SET_70 sprite ops emitted');
  assert.ok(ops.some((op) => op.kind === 'text' && op.text === goalText), 'goal text op emitted');
});

test('BigGoal paint: missing spriteSet(70) silent-skips sprites while goal text still lands', () => {
  const ctx = recordingCtx();
  const banner = createCflUiBannerForm(FORM27, {
    text: '목표 달성', phase: 'idle', alpha: 1, surface: SURFACE,
  });
  const ops = [];
  drawCflUiForm(ctx, banner.form, { spriteSet: () => null }, { traceSink: (op) => ops.push(op) });
  assert.equal(fills(ctx, '목표 달성').length, 1, 'goal text still lands without SET_70');
  assert.ok(ops.some((op) => op.kind === 'text' && op.text === '목표 달성'));

  const nullCtx = recordingCtx();
  const banner2 = createCflUiBannerForm(FORM27, {
    text: '목표', phase: 'idle', alpha: 1, surface: SURFACE,
  });
  drawCflUiForm(nullCtx, banner2.form, null);
  assert.equal(fills(nullCtx, '목표').length, 1, 'null assets still paint goal text without throwing');
});

// ---------------------------------------------------------------------------
// Form 1 HUD badge digits: unread count + observe count
// ---------------------------------------------------------------------------

test('HUD unread: oval op is followed by a hud-unread-count digit op', () => {
  const ops = roP5HudFormOps({ surface: SURFACE, unreadCount: 3 });
  const badgeIdx = ops.findIndex((op) => op.role === 'hud-unread');
  assert.ok(badgeIdx >= 0);
  const digits = ops[badgeIdx + 1];
  assert.deepEqual(
    {
      kind: digits.kind, stage: digits.stage, role: digits.role,
      text: digits.text, fontSize: digits.fontSize,
    },
    {
      kind: 'hud-badge-text', stage: 'uiOverlay', role: 'hud-unread-count',
      text: '3', fontSize: 15,
    },
  );
  // Native bitmap digits: IMG_32:1 strip, 11x16 cells, align 9
  // (SET_40 digit columns 0x60c/0x60e), count carried on the op.
  assert.deepEqual(
    {
      setNo: digits.setNo, dataIdx: digits.dataIdx, imgNo: digits.imgNo,
      imageSetNo: digits.imageSetNo, imageIdx: digits.imageIdx,
      width: digits.width, height: digits.height, align: digits.align,
      bitmapDigits: digits.bitmapDigits, count: digits.count,
    },
    {
      setNo: 32, dataIdx: 1, imgNo: 1,
      imageSetNo: 32, imageIdx: 1,
      width: 11, height: 16, align: 9,
      bitmapDigits: true, count: 3,
    },
    'unread count is the IMG_32:1 bitmap-digit op',
  );
  assert.deepEqual(digits.digitCols, [0x60c, 0x60e]);
  assert.deepEqual(ops[badgeIdx].sprite, { setNo: 30, dataIdx: 1, cutIdx: 0 }, 'single-digit pill sprite');
  assert.deepEqual([ops[badgeIdx].x, ops[badgeIdx].y], [919, 0], 'single-digit pill at (W-41, 0)');
  assert.deepEqual(digits.box, { x: 930, y: 9, w: 11, h: 16 }, 'single digit box at (W-30, 9)');

  const twelve = roP5HudFormOps({ surface: SURFACE, unreadCount: 12 });
  const twelveDigits = twelve.find((op) => op.role === 'hud-unread-count');
  assert.equal(twelveDigits.text, '12');
  assert.deepEqual(twelveDigits.box, { x: 925, y: 9, w: 22, h: 16 }, 'two-digit box at (W-35, 9)');
  assert.deepEqual(
    twelve.find((op) => op.role === 'hud-unread').sprite,
    { setNo: 30, dataIdx: 0, cutIdx: 0 },
    'two-digit pill sprite',
  );

  const none = roP5HudFormOps({ surface: SURFACE, unreadCount: 44, notificationCount: 0 });
  assert.equal(none.some((op) => op.role === 'hud-unread-count'), false);
});

test('HUD observe: hud-observe-count emits only for a valid visible count', () => {
  const layout = roP5HudLayout(null, SURFACE);
  const ops = roP5HudFormOps({ surface: SURFACE, observeVisible: true, observeCount: 7 });
  const digits = ops.find((op) => op.role === 'hud-observe-count');
  assert.ok(digits);
  assert.equal(digits.kind, 'hud-badge-text');
  assert.equal(digits.stage, 'uiOverlay');
  assert.equal(digits.text, '7');
  assert.equal(digits.fontSize, 27);
  // Native bitmap digits: IMG_1184:3 strip, 20x27 cells, plus art at
  // imageIdx 24 only when the count exceeds 99.
  assert.deepEqual(
    {
      setNo: digits.setNo, imgNo: digits.imgNo,
      imageSetNo: digits.imageSetNo, imageIdx: digits.imageIdx, dataIdx: digits.dataIdx,
      digitW: digits.digitW, digitH: digits.digitH, width: digits.width, height: digits.height,
      plusImageIdx: digits.plusImageIdx, plus: digits.plus, showPlus: digits.showPlus,
      plusArt: digits.plusArt, count: digits.count,
    },
    {
      setNo: 1184, imgNo: 3,
      imageSetNo: 1184, imageIdx: 3, dataIdx: 3,
      digitW: 20, digitH: 27, width: 20, height: 27,
      plusImageIdx: 24, plus: false, showPlus: false,
      plusArt: null, count: 7,
    },
    'observe count is the IMG_1184:3 bitmap-digit op',
  );
  assert.deepEqual(digits.box, { x: 7, y: 560, w: 20, h: 27 }, 'single-digit observe box');
  assert.deepEqual(digits.box, { ...layout.observeCountSingle }, 'box is layout.observeCountSingle');
  assert.ok(ops.indexOf(digits) > ops.findIndex((op) => op.role === 'hud-observe'), 'digits follow the observe sprite');

  const zero = roP5HudFormOps({ surface: SURFACE, observeVisible: true, observeCount: 0 });
  assert.equal(zero.find((op) => op.role === 'hud-observe-count').text, '0');

  // Two-digit counts widen to the double box; >99 adds the plus art.
  const ten = roP5HudFormOps({ surface: SURFACE, observeVisible: true, observeCount: 10 })
    .find((op) => op.role === 'hud-observe-count');
  assert.equal(ten.text, '10');
  assert.deepEqual(ten.box, { x: 7, y: 560, w: 60, h: 27 }, 'double-digit observe box');
  const hundred = roP5HudFormOps({ surface: SURFACE, observeVisible: true, observeCount: 100 })
    .find((op) => op.role === 'hud-observe-count');
  assert.equal(hundred.text, '100');
  assert.equal(hundred.plus, true);
  assert.equal(hundred.showPlus, true);
  assert.deepEqual(hundred.plusArt, { imageSetNo: 1184, imageIdx: 24, digitW: 20, digitH: 27 });

  for (const bad of [null, undefined, -1, 1.5, '7']) {
    const quiet = roP5HudFormOps({ surface: SURFACE, observeVisible: true, observeCount: bad });
    assert.equal(quiet.some((op) => op.role === 'hud-observe-count'), false, `observeCount=${bad} stays quiet`);
  }
  const guest = roP5HudFormOps({ surface: SURFACE, guestFlag: 1, observeVisible: true, observeCount: 7 });
  assert.equal(guest.some((op) => op.role === 'hud-observe-count'), false, 'guest flag suppresses the badge');
  const hidden = roP5HudFormOps({ surface: SURFACE, observeVisible: false, observeCount: 7 });
  assert.equal(hidden.some((op) => op.role === 'hud-observe-count'), false);
});

test('HUD badges paint through paintRoP5Scene as hud-badge-text ops', () => {
  const hudOps = roP5HudFormOps({ surface: SURFACE, unreadCount: 3, observeVisible: true, observeCount: 7 });
  const plan = planRoP5Scene({ viewW: 960, viewH: 640, fx: hudOps });
  const ctx = recordingCtx();
  const assets = { spriteSet: () => null, spriteImage: () => null, imageSize: () => null, imageAt: () => null };
  paintRoP5Scene(ctx, plan, assets);
  const three = fills(ctx, '3');
  const seven = fills(ctx, '7');
  assert.equal(three.length, 1);
  assert.equal(seven.length, 1);
  assert.equal(three[0].fillStyle, '#ffffff');
  assert.equal(three[0].strokeStyle, '#000000');
  assert.equal(three[0].font, '20px "RoP5NanumGothic", sans-serif', 'Slot 1 fallback face');
  assert.equal(seven[0].font, '20px "RoP5NanumGothic", sans-serif', 'Slot 1 fallback face');

  const badgeOnly = recordingCtx();
  const painted = paintRoP5Scene(badgeOnly, {
    viewW: 960, viewH: 640,
    ops: [{
      kind: 'hud-badge-text', stage: 'uiOverlay', role: 'hud-unread-count',
      box: { x: 900, y: 0, w: 35, h: 34 }, text: '3', fontSize: 15,
    }],
  }, assets);
  assert.equal(painted, 1);
  assert.equal(fills(badgeOnly, '3').length, 1);

  // Bitmap-digit path: with IMG_32:1 / IMG_1184:3 strips mounted, the
  // same ops paint digit slices (no Slot 1 text fallback).
  const bitmapCtx = recordingCtx();
  const bitmapCalls = [];
  const bitmapAssets = {
    spriteSet: () => null,
    spriteImage: () => null,
    imageSize: () => null,
    imageAt: (setNo, imgNo) => {
      bitmapCalls.push([setNo, imgNo]);
      if (setNo === 32 && imgNo === 1) return { drawable: { tag: 'strip32' }, w: 110, h: 16 };
      if (setNo === 1184 && imgNo === 3) return { drawable: { tag: 'strip1184' }, w: 200, h: 27 };
      return null;
    },
  };
  assert.equal(paintRoP5Scene(bitmapCtx, plan, bitmapAssets), 2, 'one painted count per badge op');
  assert.deepEqual(bitmapCalls, [[32, 1], [1184, 3]], 'IMG_32:1 unread strip, then IMG_1184:3 observe strip');
  assert.deepEqual(
    bitmapCtx.log.filter((e) => e.kind === 'drawImage').map((e) => e.args),
    [
      [{ tag: 'strip32' }, 33, 0, 11, 16, 930, 9, 11, 16],
      [{ tag: 'strip1184' }, 140, 0, 20, 27, 7, 560, 20, 27],
    ],
    'digit slices: unread 3 at sx 33, observe 7 at sx 140',
  );
  assert.equal(fills(bitmapCtx, '3').length, 0, 'bitmap path paints no fallback text');
  assert.equal(fills(bitmapCtx, '7').length, 0, 'bitmap path paints no fallback text');
});

test('MapName paint: text panels clip to their native rects before the glyphs', () => {
  const assets = {
    measure: () => 0,
    spriteSet: () => null,
    spriteImage: () => null,
    imageSize: () => null,
    imageAt: () => null,
  };
  const plan = planRoP5Scene({
    viewW: 960, viewH: 640,
    mapName: { name: '폐쇄된 공사장', subName: '공사장 안내', state: 1, stateTicks: 35, tick: 45 },
  });
  const ctx = recordingCtx();
  paintRoP5Scene(ctx, plan, assets);
  const rectIndex = (rect) => ctx.log.findIndex((e) => e.kind === 'rect' && e.args.join(',') === rect.join(','));
  const fillIndex = (text) => ctx.log.findIndex((e) => e.kind === 'fillText' && e.args[0] === text);
  assert.equal(rectIndex([316, 253, 355, 43]) >= 0, true, 'upper text panel clip (316,253,355,43)');
  assert.ok(rectIndex([316, 253, 355, 43]) < fillIndex('폐쇄된 공사장'), 'upper clip precedes the upper glyphs');
  assert.equal(rectIndex([328, 302, 355, 30]) >= 0, true, 'lower text panel clip (328,302,355,30)');
  assert.ok(rectIndex([328, 302, 355, 30]) < fillIndex('공사장 안내'), 'lower clip precedes the lower glyphs');
});

test('BigGoal paint: Form 27 cfl-ui clips to reg-4 panel and honours an outline override', () => {
  const ctx = recordingCtx();
  const custom = createCflUiBannerForm(FORM27, {
    text: '공사현장에서 나가라', phase: 'idle', outlineColor: '#353535', surface: SURFACE,
  });
  const customOps = [];
  drawCflUiForm(ctx, custom.form, { spriteSet: () => null }, { traceSink: (op) => customOps.push(op) });
  const textOp = customOps.find((op) => op.kind === 'text');
  assert.deepEqual(textOp?.clip, [0, 282, 960, 66], 'panel clip matches reg-4 (0,282,960,66)');
  assert.equal(fills(ctx, '공사현장에서 나가라')[0].strokeStyle, '#353535', 'explicit outline lane wins');

  const plain = recordingCtx();
  const def = createCflUiBannerForm(FORM27, {
    text: '공사현장에서 나가라', phase: 'idle', surface: SURFACE,
  });
  drawCflUiForm(plain, def.form, { spriteSet: () => null });
  assert.equal(fills(plain, '공사현장에서 나가라')[0].strokeStyle, '#000000', 'default outline stays black');
});
