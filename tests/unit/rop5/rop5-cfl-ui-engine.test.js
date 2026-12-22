// @ts-check
/**
 * Room of Prey 5 — retained `cfl-ui` engine (Rewrite Wave 2, Shard 5).
 *
 * Loads the real shipped `gameui.png` blobs (Form 44 / 53 / 43 / 1) and pins:
 *   - non-singleton two-instance isolation
 *   - DrawContainerImpl stage-0 intercept / pre+children+post / single-child
 *   - ProcessTick repeat modes + Event-4 interception
 *   - pure-draw invariant (10 draws never advance an animation)
 *   - reverse-Z hit-testing, modal gate, press/move/release touch machine
 *   - traceSink sprite/text/rect/number ops with FreeType wrapped lines
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import {
  ROP5_CONTROL_KINDS,
  ROP5_ID_HIDDEN,
  ROP5_ID_MODAL_MASK,
  ROP5_ID_PLAYING,
  ROP5_ID_REGISTER,
  ROP5_ID_SELF_HIT,
  ROP5_ID_SINGLE_CHILD,
  ROP5_ID_SKIP_DRAW,
  ROP5_ID_SWALLOW,
} from '../../../src/packs/rop5/ui/forms.js';
import { roP5AnchoredLayout } from '../../../src/packs/rop5/core/coords.js';
import {
  CFL_UI_EVENT,
  CFL_UI_TOUCH_TYPE,
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
  createCflUiControl,
  createCflUiForm,
  createCflUiManager,
  drawCflUiForm,
  drawCflUiManager,
  paintCflUiSprite,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  ROP5_FONT_SLOTS,
  getRop5FontMetrics,
  setRop5FontMetrics,
  wrapRop5TextLines,
} from '../../../src/packs/rop5/render/typography.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const REAL_FORM_IDS = Object.freeze([44, 53, 43, 1]);

function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

const REAL_PARSED = {};
for (const formId of REAL_FORM_IDS) REAL_PARSED[formId] = realParsedForm(formId);

afterEach(() => {
  setRop5FontMetrics(null);
});

function recordingCtx() {
  const draws = [];
  const fills = [];
  const texts = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textBaseline: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    setTransform() {},
    getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; },
    drawImage(...args) { draws.push(args); },
    fillRect(x, y, w, h) { fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha }); },
    strokeRect() {},
    fillText(text, x, y) { texts.push({ text: String(text), x, y, style: this.fillStyle }); },
    strokeText(text, x, y) { texts.push({ text: String(text), x, y, style: this.strokeStyle, stroke: true }); },
    measureText(text) { return { width: Array.from(String(text)).length * 10 }; },
    beginPath() {},
    rect() {},
    clip() {},
  };
  return { ctx, draws, fills, texts };
}

/** Wrap a recording ctx so clip-scoping calls are captured in order. */
function clipSpyCtx() {
  const base = recordingCtx();
  const clipCalls = [];
  for (const name of ['save', 'restore', 'beginPath', 'rect', 'clip']) {
    const orig = base.ctx[name];
    base.ctx[name] = (...args) => {
      clipCalls.push([name, ...args]);
      return orig(...args);
    };
  }
  return { ...base, clipCalls };
}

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
    spriteImage: (setNo, idx) => ({ tag: `s${setNo}:${idx}`, width: 8, height: 6 }),
    imageAt: (setNo, idx) => ({
      drawable: { tag: `i${setNo}:${idx}`, width: 10, height: 12 },
      w: 10,
      h: 12,
    }),
  };
}

/** Build one parsed-control-shaped record (forms.js output shape). */
function parsedControl(kind, o = {}) {
  return {
    offset: o.offset ?? 0,
    kind,
    kindName: ROP5_CONTROL_KINDS[kind],
    idWord: o.idWord ?? (ROP5_ID_SELF_HIT | ROP5_ID_REGISTER),
    id16: 0,
    x: o.x ?? 0,
    y: o.y ?? 0,
    w: o.w ?? 100,
    h: o.h ?? 100,
    depth: 0,
    children: o.children ?? [],
    tail: o.tail ?? {},
  };
}

function parsedFormOf(children, formId = 99) {
  const regOrder = [];
  const visit = (c) => {
    if ((c.idWord & ROP5_ID_REGISTER) !== 0) regOrder.push(c);
    for (const child of c.children) visit(child);
  };
  for (const child of children) visit(child);
  return {
    formIndex: formId - 1,
    formId,
    header: {
      idWord: 0x4001, id16: 0, x: 0, y: 0, w: 960, h: 640,
      count: children.length, formMode: 0, headerParamA: 0, headerParamB: 0, headerParamC: 0,
    },
    children,
    regOrder,
  };
}

function spriteParsed(setNo, dataIdx, o = {}) {
  return parsedControl(3, {
    ...o,
    tail: {
      spriteSetId: setNo, spriteIndex: dataIdx,
      originOffsetX: 0, originOffsetY: 0,
      spriteAutoStart: true, spriteRepeatMode: 0,
      ...(o.tail ?? {}),
    },
  });
}

function panelOf(children, o = {}) {
  return parsedControl(8, {
    ...o,
    children,
    tail: { anchorMode: 0, marginX: 0, marginY: 0, count: children.length, ...(o.tail ?? {}) },
  });
}

function walkControls(roots, visit) {
  for (const root of roots) {
    visit(root);
    walkControls(root.children, visit);
  }
}

function findControl(form, predicate) {
  let found = null;
  walkControls(form.roots, (ctrl) => {
    if (!found && predicate(ctrl)) found = ctrl;
  });
  return found;
}

function orderForm() {
  const a = spriteParsed(111, 0, { x: 0, y: 0, w: 50, h: 50 });
  const b = spriteParsed(222, 1, { x: 60, y: 0, w: 50, h: 50 });
  const panel = panelOf([a, b], { x: 0, y: 0, w: 200, h: 100 });
  const form = createCflUiForm(parsedFormOf([panel], 99), { surface: SURFACE });
  return { form, panel: form.roots[0], a: form.roots[0].children[0], b: form.roots[0].children[1] };
}

test('cfl-ui barrel: frozen event/touch constants and factory exports', () => {
  assert.deepEqual({ ...CFL_UI_EVENT }, { KEYPRESS: 1, DRAW: 3, SPRITE_END: 4 });
  assert.deepEqual({ ...CFL_UI_TOUCH_TYPE }, { NONE: 0, PRESS: 1, MOVE_OUT: 2, RELEASE_IN: 3, RELEASE_OUT: 4 });
  assert.equal(typeof createCflUiControl, 'function');
  assert.equal(typeof createCflUiForm, 'function');
  assert.equal(typeof createCflUiManager, 'function');
  assert.equal(typeof drawCflUiForm, 'function');
  assert.equal(typeof drawCflUiManager, 'function');
  assert.equal(typeof cflUiAlphaByte, 'function');
  assert.equal(typeof cflUiAnchoredBox, 'function');
  assert.equal(typeof cflUiBlendMode, 'function');
  assert.equal(typeof cflUiClipRect, 'function');
  assert.equal(typeof cflUiIntersectClip, 'function');
  assert.equal(typeof paintCflUiSprite, 'function');
});

test('cfl-ui real forms: roots, registration order and anchored rects match the blobs', () => {
  for (const formId of REAL_FORM_IDS) {
    const parsed = REAL_PARSED[formId];
    const form = createCflUiForm(parsed, { surface: SURFACE });
    assert.equal(form.formId, formId);
    assert.equal(form.roots.length, parsed.children.length, `form ${formId} roots`);
    assert.equal(form.regOrder.length, parsed.regOrder.length, `form ${formId} reg count`);
    assert.deepEqual(
      form.regOrder.map((c) => c.offset),
      parsed.regOrder.map((c) => c.offset),
      `form ${formId} reg offsets in pre-order`,
    );
    const layout = roP5AnchoredLayout(parsed, SURFACE.width, SURFACE.height);
    for (let i = 0; i < parsed.regOrder.length; i += 1) {
      const ctrl = form.controlByReg(i);
      assert.equal(ctrl.regIndex, i);
      assert.deepEqual(ctrl.rect, layout.get(parsed.regOrder[i]), `form ${formId} reg ${i} rect`);
      assert.equal(ctrl.form, form, 'controls point back at their own form');
    }
    assert.equal(form.controlByReg(-1), null);
    assert.equal(form.controlByReg(parsed.regOrder.length), null);
    assert.equal(form.modal, false);
    assert.equal(form.isVisible(), true);
  }

  const form43 = createCflUiForm(REAL_PARSED[43], { surface: SURFACE });
  const before = form43.roots.map((c) => ({ ...c.rect }));
  assert.equal(form43.resize(960, 640), false, 'same-size resize is a no-op');
  assert.equal(form43.resize(1136, 640), true);
  assert.notDeepEqual(form43.roots.map((c) => ({ ...c.rect })), before, 'anchored roots moved');
});

test('cfl-ui isolation: two forms from one parsed blob never alias mutable state', () => {
  const parsed = REAL_PARSED[44];
  const a = createCflUiForm(parsed, { surface: SURFACE });
  const b = createCflUiForm(parsed, { surface: SURFACE });
  assert.notEqual(a.roots, b.roots);
  assert.notEqual(a.regOrder, b.regOrder);
  assert.notEqual(a.roots[0], b.roots[0]);
  assert.notEqual(a.roots[0].children, b.roots[0].children);
  assert.notEqual(a.roots[0].handlers, b.roots[0].handlers);

  const spriteA = findControl(a, (c) => c.kind === 3 && c.spriteSetId === 470);
  const spriteB = findControl(b, (c) => c.kind === 3 && c.spriteSetId === 470);
  assert.ok(spriteA && spriteB);
  assert.notEqual(spriteA, spriteB);
  assert.notEqual(spriteA.anim, spriteB.anim);
  const bSpriteBefore = {
    set: spriteB.spriteSetId, idx: spriteB.spriteIndex, hidden: spriteB.isHidden(), idWord: spriteB.idWord,
  };
  spriteA.setVisible(false);
  spriteA.setSprite(999, 2, 0);
  assert.equal(spriteA.isHidden(), true);
  assert.equal(spriteA.spriteSetId, 999);
  assert.equal(spriteB.spriteSetId, bSpriteBefore.set);
  assert.equal(spriteB.spriteIndex, bSpriteBefore.idx);
  assert.equal(spriteB.isHidden(), bSpriteBefore.hidden);
  assert.equal(spriteB.idWord, bSpriteBefore.idWord);
  a.show(false);
  assert.equal(b.isVisible(), true, 'hiding form A never hides form B');

  // Label text isolation on a synthetic tree built from one parsed record.
  const labelParsed = parsedControl(2, {
    x: 0, y: 0, w: 100, h: 40,
    tail: { alignFlags: 0, lineParam: 0, textColor: 0xffffff, multiline: true },
  });
  const textParsedForm = parsedFormOf([panelOf([labelParsed], { w: 200, h: 100 })], 77);
  const ta = createCflUiForm(textParsedForm, { surface: SURFACE });
  const tb = createCflUiForm(textParsedForm, { surface: SURFACE });
  const labelA = findControl(ta, (c) => c.kind === 2);
  const labelB = findControl(tb, (c) => c.kind === 2);
  labelA.setText('바뀐 글자');
  assert.equal(labelA.text, '바뀐 글자');
  assert.equal(labelB.text, '', 'form B label keeps its own empty text');
});

test('cfl-ui control: all sixteen kinds decode with kind fields and flag methods', () => {
  const kinds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 14, 15, 16, 17];
  const fatTail = {
    imageSetId: 3, imageIndex: 9, drawFlagA: 1, drawFlagB: 2,
    alignFlags: 5, labelNumValue: 12, baseImg: 10, digitSpacing: 2,
    lineParam: 7, textColor: 0xffffff, textColorHex: '#ffffff', multiline: true, shadowFlags: 1,
    spriteSetId: 4, spriteIndex: 2, originOffsetX: 1, originOffsetY: 2,
    spriteAutoStart: false, spriteRepeatMode: 1,
    buttonSpriteSetId: 6, buttonSpriteIndex: 3, buttonMode: 2,
    rectFlags: 9, colorRgb: 0x223344, alpha: 255, scroller: 1,
  };
  for (const kind of kinds) {
    const ctrl = createCflUiControl(parsedControl(kind, { tail: { ...fatTail } }));
    assert.equal(ctrl.kind, kind);
    assert.equal(ctrl.kindName, ROP5_CONTROL_KINDS[kind]);
    assert.deepEqual(ctrl.children, []);
    assert.ok(ctrl.handlers instanceof Map);
    assert.equal(ctrl.handlers.size, 0);
    assert.equal(ctrl.parent, null);
    assert.equal(ctrl.regIndex, null);
  }

  const image = createCflUiControl(parsedControl(0, { tail: { imageSetId: 3, imageIndex: 9 } }));
  assert.equal(image.imageSetId, 3);
  assert.equal(image.imageIndex, 9);
  image.setImage(8, 4);
  assert.equal(image.imageSetId, 8);
  assert.equal(image.imageIndex, 4);

  const num = createCflUiControl(parsedControl(1, {
    tail: { alignFlags: 5, labelNumValue: 12, imageSetId: 7, baseImg: 10, digitSpacing: 2 },
  }));
  assert.equal(num.numberValue, 12);
  assert.equal(num.baseImg, 10);
  num.setNumber(5, { leadingZero: true });
  assert.equal(num.numberValue, 5);
  assert.equal(num.leadingZero, true);

  const label = createCflUiControl(parsedControl(2, {
    tail: { alignFlags: 1, lineParam: 3, textColor: 0xffffff, multiline: true },
  }));
  assert.equal(label.text, '');
  assert.equal(label.fontSlot, 0);
  assert.equal(label.fontSize, 38);
  label.setText('안녕', { fontSlot: 1, fontSize: 20 });
  assert.equal(label.text, '안녕');
  assert.equal(label.fontSlot, 1);
  assert.equal(label.fontSize, 20);

  const rect = createCflUiControl(parsedControl(11, {
    tail: { rectFlags: 9, colorRgb: 0x112233, alpha: 128 },
  }));
  assert.equal(rect.colorRgb, 0x112233);
  assert.equal(rect.alpha, 128 / 255);
  assert.equal(rect.gradient, null);
  rect.setColor(0x445566, 0.5);
  assert.equal(rect.colorRgb, 0x445566);
  assert.equal(rect.alpha, 0.5);

  const sprite = createCflUiControl(spriteParsed(4, 2, { tail: { spriteRepeatMode: 1 } }));
  assert.equal(sprite.spriteSetId, 4);
  assert.equal(sprite.anim.dataIdx, 2);
  assert.equal(sprite.repeatMode, 1);
  assert.notEqual(sprite.idWord & ROP5_ID_PLAYING, 0, 'auto-start sprite begins playing');
  sprite.anim.cutIdx = 3;
  sprite.anim.tick = 9;
  sprite.anim.endFlag = 1;
  assert.equal(sprite.startWithRepeatMode(5), true);
  assert.equal(sprite.repeatMode, 1, 'repeat mode masks to two bits');
  assert.equal(sprite.anim.cutIdx, 0);
  assert.equal(sprite.anim.tick, 0);
  assert.equal(sprite.anim.endFlag, 0);
  sprite.stopSprite();
  assert.equal(sprite.idWord & ROP5_ID_PLAYING, 0);

  const buttonSprite = createCflUiControl(parsedControl(4, {
    tail: { buttonSpriteSetId: 6, buttonSpriteIndex: 3, buttonMode: 2 },
  }));
  assert.equal(buttonSprite.buttonMode, 2);
  assert.equal(buttonSprite.spriteSetId, 6);
  assert.equal(buttonSprite.anim.dataIdx, 3);
  const buttonPlain = createCflUiControl(parsedControl(4, {
    tail: { buttonSpriteSetId: 6, buttonSpriteIndex: 3, buttonMode: 1 },
  }));
  assert.equal(buttonPlain.anim, null, 'non-sprite buttons carry no animation');

  const panel = createCflUiControl(panelOf([]));
  panel.children.push(createCflUiControl(parsedControl(3)));
  panel.children.push(createCflUiControl(parsedControl(3)));
  assert.equal(panel.setActiveChild(99), 1, 'active child clamps to the last child');
  assert.equal(panel.setActiveChild(-5), 0);

  const flags = createCflUiControl(parsedControl(3));
  assert.equal(flags.isTouchable(), true);
  flags.idWord |= ROP5_ID_SWALLOW;
  assert.equal(flags.swallowsTouch(), true);
  assert.equal(flags.isTouchable(), false, 'swallow bit breaks the touchable mask equality');
  flags.setVisible(false);
  assert.equal(flags.isHidden(), true);
  assert.notEqual(flags.idWord & ROP5_ID_HIDDEN, 0);
  flags.setVisible(true);
  assert.equal(flags.isHidden(), false);
  let calls = 0;
  flags.setEventHandler(CFL_UI_EVENT.KEYPRESS, () => { calls += 1; return true; });
  assert.equal(flags.fireEvent(CFL_UI_EVENT.KEYPRESS, {}), true);
  assert.equal(calls, 1);
  flags.clearEventHandler(CFL_UI_EVENT.KEYPRESS);
  assert.equal(flags.fireEvent(CFL_UI_EVENT.KEYPRESS, {}), false);
});

test('cfl-ui draw: stage-0 intercept skips children and post-draw; normal order is pre/children/post', () => {
  const { form, panel, a, b } = orderForm();
  const { ctx } = recordingCtx();
  const assets = fakeAssets();
  const order = [];
  panel.setEventHandler(CFL_UI_EVENT.DRAW, (e) => { order.push(`panel:${e.stage}`); return false; });
  a.setEventHandler(CFL_UI_EVENT.DRAW, (e) => { order.push(`a:${e.stage}`); return false; });
  b.setEventHandler(CFL_UI_EVENT.DRAW, (e) => { order.push(`b:${e.stage}`); return false; });
  drawCflUiForm(ctx, form, assets, { traceSink: (op) => order.push(`op:${op.setNo}`) });
  assert.deepEqual(order, [
    'panel:0', 'a:0', 'op:111', 'a:1', 'b:0', 'op:222', 'b:1', 'panel:1',
  ]);

  const second = orderForm();
  const seen = [];
  second.panel.setEventHandler(CFL_UI_EVENT.DRAW, (e) => {
    seen.push(`panel:${e.stage}`);
    return e.stage === 0;
  });
  const ops = [];
  drawCflUiForm(ctx, second.form, assets, { traceSink: (op) => ops.push(op) });
  assert.deepEqual(seen, ['panel:0'], 'intercepted pre-draw skips post-draw');
  assert.deepEqual(ops, [], 'intercepted pre-draw skips every child');
});

test('cfl-ui draw: bit22 single-active-child containers draw only the active child', () => {
  const { form, panel } = orderForm();
  panel.idWord |= ROP5_ID_SINGLE_CHILD;
  assert.equal(panel.isSingleActiveChild(), true);
  const { ctx } = recordingCtx();
  const assets = fakeAssets();
  const ops = [];
  const sink = (op) => ops.push(op.setNo);
  drawCflUiForm(ctx, form, assets, { traceSink: sink });
  assert.deepEqual(ops, [111]);
  panel.setActiveChild(1);
  ops.length = 0;
  drawCflUiForm(ctx, form, assets, { traceSink: sink });
  assert.deepEqual(ops, [222]);
  panel.setActiveChild(99);
  assert.equal(panel.activeChildIndex, 1);
});

function twoCutLookup() {
  const data = {
    cuts: [
      { frame: 0, dx: 0, dy: 0, duration: 0, link: 0 },
      { frame: 0, dx: 0, dy: 0, duration: 0, link: 0 },
    ],
    cutCount: 2,
  };
  return (setNo) => (setNo === 5 ? { spriteDatas: [data] } : null);
}

function makeModeSprite(mode) {
  return createCflUiControl(spriteParsed(5, 0, {
    idWord: ROP5_ID_REGISTER,
    tail: { spriteRepeatMode: mode },
  }));
}

test('cfl-ui processTick: repeat modes 0 loop, 1 hide-on-end, 2 hold-last-cut', () => {
  const lookup = twoCutLookup();

  const loop = makeModeSprite(0);
  assert.equal(loop.processTick(lookup), true, 'first tick advances the cut');
  assert.equal(loop.anim.cutIdx, 1);
  assert.equal(loop.processTick(lookup), true, 'wrap tick reports the end');
  assert.equal(loop.anim.cutIdx, 0, 'mode 0 wraps back to the first cut');
  assert.equal(loop.repeatMode, 0);
  assert.equal(loop.isHidden(), false);
  assert.notEqual(loop.idWord & ROP5_ID_PLAYING, 0, 'mode 0 keeps playing');

  const hide = makeModeSprite(1);
  hide.processTick(lookup);
  hide.processTick(lookup);
  assert.equal(hide.isHidden(), true, 'mode 1 hides on end');
  assert.notEqual(hide.idWord & ROP5_ID_PLAYING, 0, 'mode 1 only hides; playing bit is retained');
  assert.equal(hide.processTick(lookup), false, 'hidden mode-1 sprite does not tick');
  hide.setVisible(true);
  assert.equal(hide.processTick(lookup), true, 're-showing without a restart resumes ticking');
  assert.equal(hide.anim.cutIdx, 1);
  hide.stopSprite();
  assert.equal(hide.idWord & ROP5_ID_PLAYING, 0, 'explicit stop disarms a mode-1 sprite');
  assert.equal(hide.processTick(lookup), false, 'explicit stop prevents further ticks');
  assert.equal(hide.anim.cutIdx, 1, 'stopped sprite stays on its cut');

  const hold = makeModeSprite(2);
  const holdEnds = [];
  hold.setEventHandler(CFL_UI_EVENT.SPRITE_END, (payload) => {
    holdEnds.push(payload);
    return false;
  });
  hold.processTick(lookup);
  hold.processTick(lookup);
  assert.equal(holdEnds.length, 1, 'first wrap notifies; handler returning false does not intercept');
  assert.deepEqual(
    [hold.anim.cutIdx, hold.anim.tick, hold.anim.countA, hold.anim.endFlag],
    [1, 0, 0, 1],
    'mode 2 jumps to the last cut with tick/countA reset and endFlag set',
  );
  assert.equal(hold.isHidden(), false);
  assert.notEqual(hold.idWord & ROP5_ID_PLAYING, 0, 'mode 2 only holds the last cut; playing bit is retained');
  assert.equal(hold.processTick(lookup), true, 'armed held sprite ticks again');
  assert.equal(holdEnds.length, 2, 'expiring the held last cut notifies again');
  assert.deepEqual(
    [hold.anim.cutIdx, hold.anim.tick, hold.anim.countA, hold.anim.endFlag],
    [1, 0, 0, 1],
    'second wrap re-holds the last cut',
  );
  hold.stopSprite();
  assert.equal(hold.idWord & ROP5_ID_PLAYING, 0, 'explicit stop disarms a mode-2 sprite');
  assert.equal(hold.processTick(lookup), false, 'explicit stop prevents further ticks');
  assert.equal(holdEnds.length, 2, 'stopped held sprite never notifies again');

  hold.startWithRepeatMode(2);
  assert.equal(hold.anim.cutIdx, 0, 'restarting a held sprite rewinds it');
  assert.notEqual(hold.idWord & ROP5_ID_PLAYING, 0);
});

test('cfl-ui processTick: Event 4 handler returning true intercepts the disposition', () => {
  const lookup = twoCutLookup();
  const ctrl = makeModeSprite(1);
  const payloads = [];
  ctrl.setEventHandler(CFL_UI_EVENT.SPRITE_END, (payload) => {
    payloads.push(payload);
    return true;
  });
  ctrl.processTick(lookup);
  assert.equal(ctrl.processTick(lookup), true);
  assert.equal(payloads.length, 1);
  assert.equal(payloads[0].sender, ctrl);
  assert.equal(payloads[0].eventId, CFL_UI_EVENT.SPRITE_END);
  assert.equal(payloads[0].setNo, 5);
  assert.equal(payloads[0].dataIdx, 0);
  assert.equal(payloads[0].repeatMode, 1);
  assert.equal(ctrl.isHidden(), false, 'intercepted disposition never hides');
  assert.notEqual(ctrl.idWord & ROP5_ID_PLAYING, 0, 'intercepted disposition keeps playing');
});

test('cfl-ui processTick: early-outs leave animation state untouched', () => {
  const lookup = twoCutLookup();
  const stopped = makeModeSprite(0);
  stopped.stopSprite();
  const stoppedTick = stopped.anim.tick;
  assert.equal(stopped.processTick(lookup), false);
  assert.equal(stopped.anim.tick, stoppedTick);

  const hidden = makeModeSprite(0);
  hidden.setVisible(false);
  assert.equal(hidden.processTick(lookup), false, 'hidden sprites never tick');

  const playing = makeModeSprite(0);
  assert.equal(playing.processTick(null), false, 'missing lookup is a soft miss');
  assert.equal(playing.processTick(() => null), false, 'missing set is a soft miss');
  assert.equal(playing.processTick(() => ({})), false, 'missing data is a soft miss');
});

test('cfl-ui processTick: a real Form 44 tree ticks its playing sprites', () => {
  const form = createCflUiForm(REAL_PARSED[44], { surface: SURFACE });
  const sprite = findControl(form, (c) => c.kind === 3 && c.spriteSetId === 470);
  assert.ok(sprite);
  assert.notEqual(sprite.idWord & ROP5_ID_PLAYING, 0, '470:0 auto-starts');
  const lookup = () => ({
    spriteDatas: [{ cuts: [{ frame: 0, dx: 0, dy: 0, duration: 0, link: 0 }], cutCount: 1 }],
  });
  assert.equal(form.processTick(lookup), true, 'at least the looping hero advances');
});

/** Fresh two-sprite container form for `form.processTick` gating tests. */
function tickContainerForm(kind, { single = false, active = 0 } = {}) {
  const container = parsedControl(kind, {
    children: [spriteParsed(5, 0), spriteParsed(5, 0)],
    tail: { count: 2 },
  });
  const form = createCflUiForm(parsedFormOf([container], 99), { surface: SURFACE });
  const ctrl = form.roots[0];
  if (single) ctrl.idWord |= ROP5_ID_SINGLE_CHILD;
  ctrl.activeChildIndex = active;
  return { form, container: ctrl, a: ctrl.children[0], b: ctrl.children[1] };
}

test('cfl-ui processTick: hidden ancestor freezes a nested sprite until shown', () => {
  const lookup = twoCutLookup();
  const sprite = spriteParsed(5, 0, { tail: { spriteRepeatMode: 1 } });
  const inner = panelOf([sprite]);
  const form = createCflUiForm(parsedFormOf([panelOf([inner])], 99), { surface: SURFACE });
  const innerCtrl = form.roots[0].children[0];
  const spriteCtrl = innerCtrl.children[0];
  const ends = [];
  spriteCtrl.setEventHandler(CFL_UI_EVENT.SPRITE_END, (payload) => {
    ends.push(payload);
    return false;
  });
  innerCtrl.setVisible(false);
  assert.equal(form.processTick(lookup), false);
  assert.equal(form.processTick(lookup), false);
  assert.deepEqual([spriteCtrl.anim.cutIdx, spriteCtrl.anim.tick], [0, 0]);
  assert.notEqual(spriteCtrl.idWord & ROP5_ID_PLAYING, 0, 'playing state survives the freeze');
  assert.equal(spriteCtrl.isHidden(), false, 'mode-1 end disposition never ran while hidden');
  assert.deepEqual(ends, []);

  innerCtrl.setVisible(true);
  assert.equal(form.processTick(lookup), true);
  assert.equal(spriteCtrl.anim.cutIdx, 1, 'showing the ancestor resumes the animation');
  assert.equal(form.processTick(lookup), true);
  assert.equal(ends.length, 1);
  assert.equal(ends[0].sender, spriteCtrl);
  assert.equal(spriteCtrl.isHidden(), true, 'resumed mode-1 sprite ends by hiding');
  assert.notEqual(spriteCtrl.idWord & ROP5_ID_PLAYING, 0, 'mode-1 end retains the playing bit');
  assert.equal(form.processTick(lookup), false, 'now-hidden sprite stays frozen');
  assert.equal(ends.length, 1, 'hidden sprite fires no further end event');
  spriteCtrl.setVisible(true);
  assert.equal(form.processTick(lookup), true, 're-showing the sprite itself resumes without a restart');
  assert.equal(spriteCtrl.anim.cutIdx, 1);
});

test('cfl-ui processTick: hidden sibling subtree is skipped without stopping later siblings', () => {
  const hiddenSprite = spriteParsed(5, 0, { tail: { spriteRepeatMode: 1 } });
  const first = spriteParsed(5, 0);
  const last = spriteParsed(5, 0);
  const root = panelOf([first, panelOf([hiddenSprite]), last]);
  const form = createCflUiForm(parsedFormOf([root], 99), { surface: SURFACE });
  const [firstCtrl, hiddenPanel, lastCtrl] = form.roots[0].children;
  const hiddenCtrl = hiddenPanel.children[0];
  hiddenPanel.setVisible(false);
  lastCtrl.idWord |= ROP5_ID_SKIP_DRAW;
  assert.equal(form.processTick(twoCutLookup()), true);
  assert.equal(firstCtrl.anim.cutIdx, 1, 'first sibling advanced');
  assert.equal(lastCtrl.anim.cutIdx, 1, 'later sibling still runs; skip-draw never gates ticks');
  assert.equal(hiddenCtrl.anim.cutIdx, 0, 'hidden subtree stayed frozen');
  assert.notEqual(hiddenCtrl.idWord & ROP5_ID_PLAYING, 0);
});

test('cfl-ui processTick: hidden and modal form gates freeze every sprite', () => {
  const lookup = twoCutLookup();
  const { form, a, b } = tickContainerForm(8);
  form.show(false);
  assert.equal(form.processTick(lookup), false);
  assert.deepEqual([a.anim.cutIdx, b.anim.cutIdx], [0, 0]);
  form.show(true);
  form.idWord |= ROP5_ID_MODAL_MASK;
  assert.equal(form.modal, true);
  assert.equal(form.processTick(lookup), false);
  assert.deepEqual([a.anim.cutIdx, b.anim.cutIdx], [0, 0]);
  form.idWord &= ~ROP5_ID_MODAL_MASK;
  assert.equal(form.processTick(lookup), true);
  assert.deepEqual([a.anim.cutIdx, b.anim.cutIdx], [1, 1], 'both sprites resume once ungated');
});

test('cfl-ui processTick: only a single-child Panel restricts ticks to the active child', () => {
  const cases = [
    { kind: 8, single: true, active: 1, cuts: [0, 1] },
    { kind: 8, single: false, active: 1, cuts: [1, 1] },
    { kind: 14, single: true, active: 0, cuts: [1, 1] },
    { kind: 9, single: true, active: 0, cuts: [1, 1] },
    { kind: 17, single: true, active: 0, cuts: [1, 1] },
  ];
  for (const entry of cases) {
    const { form, a, b } = tickContainerForm(entry.kind, {
      single: entry.single,
      active: entry.active,
    });
    const label = `kind ${entry.kind} single=${entry.single}`;
    assert.equal(form.processTick(twoCutLookup()), true, label);
    assert.deepEqual([a.anim.cutIdx, b.anim.cutIdx], entry.cuts, label);
  }

  const outOfRange = tickContainerForm(8, { single: true, active: 99 });
  assert.equal(outOfRange.form.processTick(twoCutLookup()), false, 'out-of-range active slot ticks nothing');
  assert.deepEqual([outOfRange.a.anim.cutIdx, outOfRange.b.anim.cutIdx], [0, 0]);

  const hiddenActive = tickContainerForm(8, { single: true, active: 0 });
  hiddenActive.a.setVisible(false);
  assert.equal(hiddenActive.form.processTick(twoCutLookup()), false);
  assert.deepEqual(
    [hiddenActive.a.anim.cutIdx, hiddenActive.b.anim.cutIdx],
    [0, 0],
    'inactive sibling stays frozen and the hidden active sprite skips itself',
  );
});

test('cfl-ui pure draw: ten draws never mutate anim, idWord or visibility', () => {
  const { form, a } = orderForm();
  a.anim.cutIdx = 0;
  a.anim.tick = 7;
  const animRef = a.anim;
  const before = { tick: a.anim.tick, cutIdx: a.anim.cutIdx, idWord: a.idWord, hidden: a.isHidden() };
  const { ctx } = recordingCtx();
  const assets = fakeAssets();
  for (let i = 0; i < 10; i += 1) drawCflUiForm(ctx, form, assets, {});
  assert.equal(a.anim, animRef, 'draw keeps the same anim object');
  assert.deepEqual(
    { tick: a.anim.tick, cutIdx: a.anim.cutIdx, idWord: a.idWord, hidden: a.isHidden() },
    before,
  );

  const real = createCflUiForm(REAL_PARSED[44], { surface: SURFACE });
  const sprite = findControl(real, (c) => c.kind === 3 && c.spriteSetId === 470);
  sprite.anim.tick = 3;
  const realBefore = { tick: sprite.anim.tick, cutIdx: sprite.anim.cutIdx, idWord: sprite.idWord };
  for (let i = 0; i < 10; i += 1) drawCflUiForm(ctx, real, assets, {});
  assert.deepEqual(
    { tick: sprite.anim.tick, cutIdx: sprite.anim.cutIdx, idWord: sprite.idWord },
    realBefore,
  );
});

function hitForm() {
  const bottom = spriteParsed(111, 0, { x: 0, y: 0, w: 100, h: 100 });
  const top = spriteParsed(222, 1, { x: 50, y: 50, w: 100, h: 100 });
  const panel = panelOf([bottom, top], { x: 0, y: 0, w: 200, h: 200 });
  const form = createCflUiForm(parsedFormOf([panel], 99), { surface: SURFACE });
  return { form, panel: form.roots[0], bottom: form.roots[0].children[0], top: form.roots[0].children[1] };
}

test('cfl-ui hitTest: reverse-Z order, walk-up, hidden/swallow prunes, modal and hidden form gates', () => {
  const { form, panel, bottom, top } = hitForm();
  assert.equal(form.hitTest(75, 75), top, 'later sibling wins at the overlap');
  assert.equal(form.hitTest(10, 10), bottom);
  assert.equal(form.hitTest(150, 150), panel, 'touchable container answers outside its children');
  assert.equal(form.hitTest(500, 500), null);

  const plain = hitForm();
  plain.bottom.idWord = ROP5_ID_REGISTER;
  plain.top.idWord = ROP5_ID_REGISTER;
  assert.equal(plain.form.hitTest(10, 10), plain.panel, 'non-touchable leaf walks up to its container');

  const hiddenTop = hitForm();
  hiddenTop.top.setVisible(false);
  assert.equal(hiddenTop.form.hitTest(75, 75), hiddenTop.bottom, 'hidden top sibling is pruned');

  const swallowTop = hitForm();
  swallowTop.top.idWord |= ROP5_ID_SWALLOW;
  assert.equal(swallowTop.form.hitTest(75, 75), swallowTop.bottom, 'swallow top sibling is pruned');

  form.idWord |= ROP5_ID_MODAL_MASK;
  assert.equal(form.modal, true);
  assert.equal(form.hitTest(10, 10), null, 'modal-gated form never hits');
  form.idWord &= ~ROP5_ID_MODAL_MASK;
  assert.equal(form.hitTest(10, 10), bottom);

  form.show(false);
  assert.equal(form.hitTest(10, 10), null, 'hidden form never hits');
  form.show(true);
  assert.equal(form.hitTest(10, 10), bottom);
});

test('cfl-ui hitTest: SplitContainer returns itself for cell hits only with SELF_HIT', () => {
  const buildSplit = (containerIdWord) => {
    const leaf = spriteParsed(31, 0, { x: 10, y: 10, w: 20, h: 20 });
    const cell = parsedControl(17, {
      x: 10, y: 10, w: 100, h: 100, children: [leaf],
      tail: { anchorMode: 0, marginX: 0, marginY: 0, count: 1 },
    });
    const split = parsedControl(9, {
      idWord: containerIdWord, x: 0, y: 0, w: 200, h: 200, children: [cell],
      tail: { anchorMode: 0, marginX: 0, marginY: 0, count: 1 },
    });
    const form = createCflUiForm(parsedFormOf([split], 88), { surface: SURFACE });
    return { form, split: form.roots[0], cell: form.roots[0].children[0], leaf: form.roots[0].children[0].children[0] };
  };

  const selfHit = buildSplit(ROP5_ID_SELF_HIT | ROP5_ID_REGISTER);
  assert.equal(selfHit.form.hitTest(80, 80), selfHit.split, 'cell area returns the split container');
  // Child rects are parent-relative: the leaf sits at cell(10,10)+leaf(10,10).
  assert.equal(selfHit.form.hitTest(25, 25), selfHit.leaf, 'non-cell descendant returns itself');

  const noSelfHit = buildSplit(ROP5_ID_REGISTER);
  assert.equal(noSelfHit.form.hitTest(80, 80), noSelfHit.cell, 'without SELF_HIT the cell answers');
});

test('cfl-ui manager lifecycle: stack order, replacement, duplicates, hide/close/destroy, resize, tick, emitReq', () => {
  const reqs = [];
  const manager = createCflUiManager({
    surface: SURFACE,
    onReq: (req) => { reqs.push(req); },
  });
  const makeForm = (id) => createCflUiForm(parsedFormOf([
    panelOf([spriteParsed(1, 0)], { x: 0, y: 0, w: 100, h: 100 }),
  ], id), { surface: SURFACE });
  const a = makeForm(44);
  const b = makeForm(53);
  const c = makeForm(44);

  assert.equal(manager.showForm(a), a);
  assert.equal(manager.topForm(), a);
  assert.equal(manager.getForm(44), a);
  manager.showForm(b);
  assert.deepEqual(manager.visibleForms(), [a, b]);
  assert.equal(manager.topForm(), b);

  assert.equal(manager.hideForm(44), true);
  assert.equal(a.isVisible(), false);
  assert.deepEqual(manager.visibleForms(), [b]);
  manager.showForm(a);
  assert.deepEqual(manager.visibleForms(), [b, a], 're-showing moves the form to the top');

  manager.showForm(c);
  assert.deepEqual(manager.visibleForms(), [b, c], 'same-id show replaces the older instance');
  assert.equal(manager.getForm(44), c);

  manager.showForm(a, { allowDuplicate: true });
  assert.deepEqual(manager.visibleForms(), [b, c, a], 'duplicates stack only when allowed');

  assert.equal(manager.closeForm(44), true);
  assert.deepEqual(manager.visibleForms(), [b]);
  assert.equal(manager.getForm(44), null);
  assert.equal(manager.closeForm(44), false);

  const bControl = findControl(b, (ctrl) => ctrl.kind === 3);
  bControl.setEventHandler(CFL_UI_EVENT.KEYPRESS, () => true);
  assert.equal(manager.destroyForm(b), true);
  assert.equal(manager.topForm(), null);
  assert.equal(manager.getForm(53), null);
  assert.equal(bControl.handlers.size, 0, 'destroy clears control handlers');
  assert.equal(b.isVisible(), false);

  const req = { type: 'probe' };
  assert.equal(manager.emitReq(req), req);
  assert.deepEqual(reqs, [req]);

  const tickManager = createCflUiManager({ surface: SURFACE });
  const tickForm = orderForm().form;
  tickManager.showForm(tickForm);
  const anySetLookup = () => ({
    spriteDatas: [{
      cuts: [
        { frame: 0, dx: 0, dy: 0, duration: 0, link: 0 },
        { frame: 0, dx: 0, dy: 0, duration: 0, link: 0 },
      ],
      cutCount: 2,
    }],
  });
  assert.equal(tickManager.tick(anySetLookup), true, 'manager tick advances stacked sprites');
  assert.equal(tickManager.resize(1136, 640), true);
  assert.equal(tickForm.surface.width, 1136);
  assert.equal(tickManager.resize(1136, 640), false, 'same-size manager resize is a no-op');

  const backManager = createCflUiManager({ surface: SURFACE });
  const backA = makeForm(44);
  const backB = makeForm(53);
  backManager.showForm(backA);
  backManager.showForm(backB, { modal: true, blocksBack: true });
  assert.equal(backManager.dispatchBack().action, 'blocked');
  assert.equal(backManager.topForm(), backB);
  assert.equal(backManager.closeForm(backB), true);
  assert.equal(backManager.dispatchBack().action, 'popped');
  assert.equal(backManager.topForm(), null);
  assert.equal(backManager.getForm(44), null);
});

function touchForms() {
  const baseBottom = spriteParsed(111, 0, { x: 0, y: 0, w: 100, h: 100 });
  const basePanel = panelOf([baseBottom], { x: 0, y: 0, w: 960, h: 640 });
  const base = createCflUiForm(parsedFormOf([basePanel], 44), { surface: SURFACE });
  const topSprite = spriteParsed(222, 1, { x: 50, y: 50, w: 100, h: 100 });
  const topPanel = panelOf([topSprite], { x: 0, y: 0, w: 200, h: 200 });
  const overlay = createCflUiForm(parsedFormOf([topPanel], 53), { surface: SURFACE });
  return {
    base,
    overlay,
    basePanel: base.roots[0],
    baseSprite: base.roots[0].children[0],
    topPanel: overlay.roots[0],
    topSprite: overlay.roots[0].children[0],
  };
}

test('cfl-ui touch: press/move/release phases, capture guard, hover transfer, modal stop', () => {
  const { base, overlay, baseSprite, topPanel, topSprite } = touchForms();
  const manager = createCflUiManager({ surface: SURFACE });
  manager.showForm(base);
  manager.showForm(overlay, { modal: true });

  const miss = { hitTested: false, handled: false, formId: null, regIndex: null, touchType: 0, sender: null };
  assert.deepEqual(manager.press(900, 600), miss, 'modal stop: the base panel underneath never sees the press');
  assert.deepEqual(manager.move(75, 75), miss, 'move without capture is an honest miss');
  assert.deepEqual(manager.release(75, 75), miss, 'release without capture is an honest miss');

  const events = [];
  topSprite.setEventHandler(CFL_UI_EVENT.KEYPRESS, (e) => {
    events.push(e.touchType);
    return true;
  });

  const press = manager.press(75, 75);
  assert.equal(press.hitTested, true);
  assert.equal(press.handled, true);
  assert.equal(press.formId, 53);
  assert.equal(press.regIndex, topSprite.regIndex);
  assert.equal(press.touchType, CFL_UI_TOUCH_TYPE.PRESS);
  assert.equal(press.sender, topSprite);
  assert.equal(manager.captured, topSprite);

  assert.deepEqual(manager.press(75, 75), { hitTested: false, handled: false, reason: 'captured' });

  const moveIn = manager.move(80, 80);
  assert.equal(moveIn.hitTested, true);
  assert.equal(moveIn.touchType, CFL_UI_TOUCH_TYPE.PRESS);
  assert.deepEqual(events, [1, 1], 'move inside the capture re-fires PRESS');

  const moveOut = manager.move(10, 10);
  assert.equal(moveOut.hitTested, false);
  assert.equal(moveOut.touchType, CFL_UI_TOUCH_TYPE.MOVE_OUT);
  assert.equal(moveOut.sender, topSprite, 'move-out still addresses the captured control');
  assert.equal(manager.hover, topPanel, 'hover transfers without firing');
  assert.deepEqual(events, [1, 1], 'move-out fires nothing');

  const releaseOut = manager.release(10, 10);
  assert.equal(releaseOut.hitTested, false);
  assert.equal(releaseOut.handled, true);
  assert.equal(releaseOut.touchType, CFL_UI_TOUCH_TYPE.RELEASE_OUT);
  assert.equal(releaseOut.sender, topSprite);
  assert.deepEqual(events, [1, 1, 4]);
  assert.equal(manager.captured, null);
  assert.equal(manager.hover, null, 'release-out clears hover');

  manager.press(75, 75);
  const releaseIn = manager.release(75, 75);
  assert.equal(releaseIn.hitTested, true);
  assert.equal(releaseIn.touchType, CFL_UI_TOUCH_TYPE.RELEASE_IN);
  assert.equal(releaseIn.sender, topSprite);
  assert.deepEqual(events, [1, 1, 4, 1, 3]);

  manager.press(75, 75);
  assert.deepEqual(manager.cancel(), miss);
  assert.equal(manager.captured, null);
  assert.equal(manager.hover, null);
  assert.deepEqual(manager.release(75, 75), miss, 'cancelled capture releases as a miss');
  assert.deepEqual(events, [1, 1, 4, 1, 3, 1], 'cancel itself fires nothing');

  manager.press(75, 75);
  topSprite.setVisible(false);
  assert.deepEqual(manager.move(80, 80), { hitTested: false, handled: false }, 'drag/hidden bits drop the capture');
  assert.equal(manager.captured, null);
  topSprite.setVisible(true);

  assert.equal(manager.closeForm(overlay), true);
  const baseEvents = [];
  baseSprite.setEventHandler(CFL_UI_EVENT.KEYPRESS, (e) => { baseEvents.push(e.touchType); });
  const basePress = manager.press(10, 10);
  assert.equal(basePress.hitTested, true);
  assert.equal(basePress.handled, false, 'unconsumed press reports handled:false honestly');
  const baseRelease = manager.release(10, 10);
  assert.equal(baseRelease.touchType, CFL_UI_TOUCH_TYPE.RELEASE_IN);
  assert.equal(baseRelease.handled, false);
  assert.deepEqual(baseEvents, [1, 3]);
});

test('cfl-ui trace: real Form 44 emits sprite ops carrying formId; other real forms draw clean', () => {
  const assets = fakeAssets();
  for (const formId of REAL_FORM_IDS) {
    const form = createCflUiForm(REAL_PARSED[formId], { surface: SURFACE });
    const { ctx, draws } = recordingCtx();
    const ops = [];
    drawCflUiForm(ctx, form, assets, { traceSink: (op) => ops.push(op) });
    assert.ok(ops.every((op) => op.kind === 'sprite' && op.formId === formId), `form ${formId} op forms`);
    assert.ok(ops.every((op) => Array.isArray(op.clip) && op.clip.length === 4
      && op.clip.every((n) => Number.isInteger(n))), `form ${formId} canonical clip tuples`);
    assert.ok(ops.every((op) => Number.isInteger(op.alpha) && op.alpha >= 0 && op.alpha <= 255
      && typeof op.blend === 'string' && op.blend !== ''
      && typeof op.flip === 'boolean'
      && Array.isArray(op.srcRect) && op.srcRect.length === 4
      && op.srcRect[0] === 0 && op.srcRect[1] === 0 && op.srcRect[2] === op.w && op.srcRect[3] === op.h),
    `form ${formId} canonical alpha/blend/flip/srcRect`);
    if (formId === 44 || formId === 43 || formId === 1) {
      assert.ok(ops.length > 0, `form ${formId} traces visible sprites`);
    }
    if (formId === 44) {
      assert.ok(draws.length > 0, 'sprite parts reach the canvas');
      assert.equal(ops[0].setNo, 470);
      assert.equal(ops[0].dataIdx, 0);
      assert.equal(ops[0].imgNo, 0);
    }
  }
});

test('cfl-ui trace: synthetic leaves emit rect/image/number/text/sprite ops', () => {
  const rect = parsedControl(11, {
    x: 0, y: 0, w: 50, h: 20,
    tail: { rectFlags: 0, colorRgb: 0x112233, alpha: 128 },
  });
  const image = parsedControl(0, {
    x: 60, y: 0, w: 30, h: 20,
    tail: { imageSetId: 3, imageIndex: 9, drawFlagA: 0, drawFlagB: 0 },
  });
  const number = parsedControl(1, {
    x: 100, y: 0, w: 80, h: 20,
    tail: { alignFlags: 0, labelNumValue: 42, imageSetId: 7, baseImg: 10, digitSpacing: 1 },
  });
  const text = parsedControl(2, {
    x: 0, y: 30, w: 200, h: 100,
    tail: { alignFlags: 0, lineParam: 0, textColor: 0xffffff, textColorHex: '#ffffff', multiline: true },
  });
  const button = parsedControl(4, {
    x: 0, y: 140, w: 40, h: 40,
    tail: { buttonSpriteSetId: 9, buttonSpriteIndex: 2, buttonMode: 2 },
  });
  const panel = panelOf([rect, image, number, text, button], { x: 0, y: 0, w: 400, h: 200 });
  const form = createCflUiForm(parsedFormOf([panel], 99), { surface: SURFACE });
  const ctrls = form.roots[0].children;
  ctrls[3].setText('안녕 세상');
  ctrls[2].setNumber(7, { leadingZero: true });

  const { ctx, draws, fills } = recordingCtx();
  const ops = [];
  drawCflUiForm(ctx, form, fakeAssets(), { traceSink: (op) => ops.push(op) });

  const byKind = Object.fromEntries(ops.map((op) => [op.kind, op]));
  assert.deepEqual(byKind.rect, {
    kind: 'rect', formId: 99, box: [0, 0, 50, 20],
    color: '#112233', alpha: 128, blend: 'source-over', clip: [0, 0, 50, 20],
  });
  assert.deepEqual(byKind.image, {
    kind: 'image', formId: 99, setNo: 3, imgNo: 9, x: 60, y: 0, w: 30, h: 20,
    srcRect: [0, 0, 30, 20], alpha: 255, blend: 'source-over', flip: false, clip: [60, 0, 30, 20],
  });
  assert.equal(byKind.number.kind, 'number');
  assert.equal(byKind.number.formId, 99);
  assert.equal(byKind.number.setNo, 7);
  assert.equal(byKind.number.baseImg, 10);
  assert.equal(byKind.number.value, 7);
  assert.deepEqual(byKind.number.box, [100, 0, 80, 20]);
  assert.equal(byKind.number.alpha, 255);
  assert.equal(byKind.number.blend, 'source-over');
  assert.deepEqual(byKind.number.clip, [100, 0, 80, 20]);
  const tags = draws.map((args) => args[0]?.tag);
  assert.ok(tags.includes('i3:9'), 'image tile painted');
  assert.ok(tags.includes('i7:10'), 'leading-zero digit tile painted first');
  assert.ok(tags.includes('i7:17'), 'value digit tile painted second');
  assert.ok(fills.some((f) => f.style === '#112233'), 'rect fill reaches the canvas');

  assert.equal(byKind.text.kind, 'text');
  assert.equal(byKind.text.formId, 99);
  assert.equal(byKind.text.text, '안녕 세상');
  assert.deepEqual(byKind.text.box, [0, 30, 200, 100]);
  assert.equal(byKind.text.alpha, 255);
  assert.equal(byKind.text.blend, 'source-over');
  assert.deepEqual(byKind.text.clip, [0, 30, 200, 100]);
  assert.equal(byKind.text.fontSlot, 0);
  assert.equal(byKind.text.fontSize, 38);
  assert.equal(byKind.text.lineHeight, 50);
  assert.equal(byKind.text.baselineOffset, 40);
  assert.equal(byKind.text.color, '#ffffff');
  assert.ok(Array.isArray(byKind.text.wrappedLines) && byKind.text.wrappedLines.length >= 1);

  assert.equal(byKind.sprite.kind, 'sprite');
  assert.equal(byKind.sprite.formId, 99);
  assert.equal(byKind.sprite.setNo, 9);
  assert.equal(byKind.sprite.dataIdx, 2);
  assert.equal(byKind.sprite.alpha, 255);
  assert.equal(byKind.sprite.blend, 'source-over');
  assert.equal(byKind.sprite.flip, false);
  assert.deepEqual(byKind.sprite.clip, [0, 140, 40, 40]);
  assert.deepEqual(byKind.sprite.srcRect, [0, 0, byKind.sprite.w, byKind.sprite.h]);
  assert.ok(tags.includes('s9:0'), 'button sprite-mode part painted');
});

test('cfl-ui trace: FreeType metrics drive wrappedLines (loaded, then cleared in finally)', () => {
  const text = '태권도장 사범으로 일하던 양시백입니다 계속 이어지는 문장입니다';
  const label = parsedControl(2, {
    x: 0, y: 0, w: 200, h: 300,
    tail: { alignFlags: 0, lineParam: 0, textColor: 0xffffff, textColorHex: '#ffffff', multiline: true },
  });
  const small = parsedControl(16, {
    x: 0, y: 310, w: 200, h: 40,
    tail: {
      alignFlags: 0, lineParam: 0, textColor: 0xffffff, textColorHex: '#ffffff',
      multiline: false, textColor565: 0xffff,
    },
  });
  const form = createCflUiForm(
    parsedFormOf([panelOf([label, small], { x: 0, y: 0, w: 200, h: 360 })], 55),
    { surface: SURFACE },
  );
  const big = form.roots[0].children[0];
  const smallCtrl = form.roots[0].children[1];
  big.setText(text);
  smallCtrl.setText('가나다', { fontSize: 20 });

  const metrics = ROP5_FONT_METRICS;
  try {
    setRop5FontMetrics(metrics);
    const { ctx } = recordingCtx();
    const ops = [];
    drawCflUiForm(ctx, form, fakeAssets(), { traceSink: (op) => ops.push(op) });
    const textOps = ops.filter((op) => op.kind === 'text');
    assert.equal(textOps.length, 2);
    assert.deepEqual(textOps[0].wrappedLines, [
      '태권도장 사', '범으로 일하', '던 양시백입니', '다 계속 이어', '지는 문장입', '니다',
    ]);
    assert.deepEqual(
      textOps[0].wrappedLines,
      wrapRop5TextLines(ctx, text, 200, ROP5_FONT_SLOTS.slot0.big),
      'trace lines equal the direct FreeType wrap',
    );
    assert.equal(textOps[1].fontSize, 20);
    assert.equal(textOps[1].lineHeight, 36, 'small UI selects slot0.small metrics');
    assert.equal(textOps[1].baselineOffset, 29);
    assert.deepEqual(textOps[1].wrappedLines, ['가나다']);
    assert.ok(textOps.every((op) => op.formId === 55));
  } finally {
    setRop5FontMetrics(null);
  }
  assert.equal(getRop5FontMetrics(), null, 'metrics never leak past the test');
});

test('cfl-ui manager draw: visible forms paint bottom-to-top with per-form trace ids', () => {
  const makeRectForm = (formId, rgb) => createCflUiForm(parsedFormOf([
    panelOf([parsedControl(11, {
      x: 0, y: 0, w: 10, h: 10,
      tail: { rectFlags: 0, colorRgb: rgb, alpha: 255 },
    })], { x: 0, y: 0, w: 100, h: 100 }),
  ], formId), { surface: SURFACE });
  const manager = createCflUiManager({ surface: SURFACE });
  manager.showForm(makeRectForm(201, 0xff0000));
  manager.showForm(makeRectForm(202, 0x00ff00));
  const { ctx } = recordingCtx();
  const ops = [];
  const drawn = drawCflUiManager(ctx, manager, fakeAssets(), { traceSink: (op) => ops.push(op) });
  assert.equal(drawn, 2);
  assert.deepEqual(ops.map((op) => op.formId), [201, 202]);
  assert.deepEqual(ops.map((op) => op.color), ['#ff0000', '#00ff00']);
});

test('cfl-ui canonical helpers: alpha byte, blend mode and clip rect tuples', () => {
  const alphaCases = [
    [0, 0], [1, 255], [0.5, 128], [0.25, 64], [-0.2, 0], [1.4, 255],
    [Number.NaN, 255], [Infinity, 255], [-Infinity, 255], [undefined, 255], [null, 255],
  ];
  for (const [input, expected] of alphaCases) {
    assert.equal(cflUiAlphaByte(input), expected, `alphaByte(${String(input)})`);
  }

  assert.equal(cflUiBlendMode(null), 'source-over');
  assert.equal(cflUiBlendMode(undefined), 'source-over');
  assert.equal(cflUiBlendMode(''), 'source-over');
  assert.equal(cflUiBlendMode('   '), 'source-over');
  assert.equal(cflUiBlendMode('lighter'), 'lighter');
  assert.equal(cflUiBlendMode('screen'), 'screen');
  assert.equal(cflUiBlendMode('Multiply'), 'multiply');
  assert.equal(cflUiBlendMode(16), 'multiply');
  assert.equal(cflUiBlendMode(0), 'source-over');

  const form800 = { surface: { width: 800, height: 600 } };
  assert.deepEqual(cflUiClipRect({ clip: { x: 1, y: 2, w: 3, h: 4 } }, form800), [1, 2, 3, 4]);
  assert.deepEqual(cflUiClipRect({ clip: [1, 2, 3, 4] }, form800), [1, 2, 3, 4]);
  assert.deepEqual(cflUiClipRect({ x: 5, y: 6, w: 7, h: 8 }, form800), [5, 6, 7, 8]);
  assert.deepEqual(cflUiClipRect([5, 6, 7, 8], form800), [5, 6, 7, 8]);
  assert.deepEqual(cflUiClipRect(null, form800), [0, 0, 800, 600]);
  assert.deepEqual(cflUiClipRect({ clip: null }, form800), [0, 0, 800, 600]);
  assert.deepEqual(cflUiClipRect(null, null), [0, 0, 960, 640]);
  assert.deepEqual(cflUiClipRect(undefined, { surface: { width: 0, height: -5 } }), [0, 0, 960, 640]);
  assert.deepEqual(cflUiClipRect([1, 2, 3], form800), [0, 0, 800, 600]);
  assert.deepEqual(cflUiClipRect({ x: 1.9, y: 2.9, w: 3.9, h: 4.9 }, null), [1, 2, 3, 4]);
});

test('cfl-ui paintCflUiSprite: paints, emits one canonical sprite op, applies opts.clip scoping', () => {
  const spy = clipSpyCtx();
  const ops = [];
  const pt = { x: 100, y: 50 };
  const count = paintCflUiSprite(spy.ctx, fakeAssets(), 9, 2, 0, pt, {
    traceSink: (op) => ops.push(op),
    formId: 53,
    role: 'hero',
    panel: 'main',
    clip: [1, 2, 30, 40],
    alpha: 0.5,
  });
  assert.equal(count, 1);
  assert.equal(ops.length, 1);
  assert.deepEqual(ops[0], {
    kind: 'sprite',
    formId: 53,
    role: 'hero',
    panel: 'main',
    setNo: 9,
    dataIdx: 2,
    cutIdx: 0,
    imgNo: 0,
    x: 100,
    y: 50,
    w: 8,
    h: 6,
    srcRect: [0, 0, 8, 6],
    alpha: 128,
    blend: 'source-over',
    flip: false,
    clip: [1, 2, 30, 40],
  });
  assert.ok(spy.draws.length > 0, 'sprite part reaches the canvas');
  assert.deepEqual(spy.clipCalls.slice(0, 4), [
    ['save'], ['beginPath'], ['rect', 1, 2, 30, 40], ['clip'],
  ]);
  assert.deepEqual(spy.clipCalls.at(-1), ['restore']);
  assert.equal(spy.clipCalls.filter((c) => c[0] === 'rect').length, 1);
  assert.deepEqual(pt, { x: 100, y: 50 }, 'paint origin is never mutated');

  const bare = clipSpyCtx();
  assert.equal(paintCflUiSprite(bare.ctx, fakeAssets(), 9, 2, 0, { x: 0, y: 0 }, {}), 1, 'painting without a trace sink still reports the visible part');
  assert.ok(bare.draws.length > 0);
  assert.equal(bare.clipCalls.filter((c) => c[0] === 'rect').length, 0, 'no opts.clip means no ctx clipping');
});

test('cfl-ui paintCflUiSprite: zero-alpha parts are skipped and missing sets are safe', () => {
  const zeroAssets = {
    spriteSet: () => ({
      frames: [{
        parts: [
          { image: 0, dx: 0, dy: 0, link: 1, flip: 0 },
          { image: 1, dx: 5, dy: 0, link: 0, flip: 1 },
        ],
        linkIdx: 0,
      }],
      links: [
        { flags: 0, index: 0, amount: 100, selector: 0 },
        { flags: 0, index: 1, amount: 0, selector: 0 },
      ],
      spriteDatas: [{ cuts: [{ frame: 0, dx: 0, dy: 0, duration: 0, link: 0 }], cutCount: 1 }],
      datas: null,
    }),
    spriteImage: (setNo, idx) => ({ tag: `z${setNo}:${idx}`, width: 4, height: 4 }),
  };
  const { ctx } = recordingCtx();
  const ops = [];
  const count = paintCflUiSprite(ctx, zeroAssets, 7, 0, 0, { x: 10, y: 20 }, {
    traceSink: (op) => ops.push(op),
  });
  assert.equal(count, 1, 'only the visible part is counted');
  assert.equal(ops.length, 1);
  assert.equal(ops[0].imgNo, 1, 'the zero-alpha part emits no op');
  assert.equal(ops[0].flip, true);
  assert.equal(ops[0].x, 15);
  assert.equal(ops[0].formId, null, 'formId defaults to null without form/formId opts');
  assert.deepEqual(ops[0].clip, [0, 0, 960, 640]);

  const safeOps = [];
  const sink = (op) => safeOps.push(op);
  assert.equal(paintCflUiSprite(ctx, null, 9, 0, 0, { x: 0, y: 0 }, { traceSink: sink }), 0);
  assert.equal(paintCflUiSprite(ctx, {}, 9, 0, 0, { x: 0, y: 0 }, { traceSink: sink }), 0);
  assert.equal(paintCflUiSprite(ctx, fakeAssets(), 9, 999, 0, { x: 0, y: 0 }, { traceSink: sink }), 0);
  assert.equal(paintCflUiSprite(ctx, fakeAssets(), 9, 0, 99, { x: 0, y: 0 }, { traceSink: sink }), 0);
  assert.deepEqual(safeOps, [], 'missing set/data/cut emits nothing and never throws');
});

test('cfl-ui container clip: ctx save/beginPath/rect/clip/restore scopes a clipped control and its children', () => {
  const clipForm = (clip) => {
    const sprite = spriteParsed(111, 0, { x: 0, y: 0, w: 50, h: 50 });
    const panel = panelOf([sprite], { x: 0, y: 0, w: 200, h: 100 });
    const form = createCflUiForm(parsedFormOf([panel], 99), { surface: SURFACE });
    form.roots[0].clip = clip;
    return form;
  };
  for (const clip of [{ x: 5, y: 6, w: 70, h: 80 }, [5, 6, 70, 80]]) {
    const spy = clipSpyCtx();
    const ops = [];
    drawCflUiForm(spy.ctx, clipForm(clip), fakeAssets(), { traceSink: (op) => ops.push(op) });
    assert.deepEqual(spy.clipCalls.slice(0, 4), [
      ['save'], ['beginPath'], ['rect', 5, 6, 70, 80], ['clip'],
    ]);
    assert.deepEqual(spy.clipCalls.at(-1), ['restore'], 'clip scope always restores');
    assert.equal(spy.clipCalls.filter((c) => c[0] === 'rect').length, 1);
    assert.equal(spy.clipCalls.filter((c) => c[0] === 'clip').length, 1);
    assert.equal(ops.length, 1, 'children still draw (and trace) inside the clip');
  }

  const flat = clipSpyCtx();
  const flatOps = [];
  drawCflUiForm(flat.ctx, clipForm({ x: 0, y: 0, w: 0, h: 10 }), fakeAssets(), {
    traceSink: (op) => flatOps.push(op),
  });
  assert.equal(flat.clipCalls.filter((c) => c[0] === 'rect' || c[0] === 'clip').length, 0, 'zero-width clip never clips the canvas');
  assert.equal(flatOps.length, 1, 'drawing continues without an applicable clip');
});

test('cfl-ui helpers: cflUiIntersectClip and cflUiAnchoredBox', () => {
  const a = [100, 50, 300, 200];
  const b = [200, 150, 300, 200];
  assert.deepEqual(cflUiIntersectClip(a, b), [200, 150, 200, 100]);
  assert.deepEqual(cflUiIntersectClip([0, 0, 960, 640], [10, 5, 940, 32]), [10, 5, 940, 32]);
  assert.deepEqual(cflUiIntersectClip([0, 0, 100, 100], [200, 200, 50, 50]), [200, 200, 0, 0]);
  assert.deepEqual(cflUiIntersectClip({ x: 10, y: 20, w: 50, h: 40 }, [30, 10, 50, 40]), [30, 20, 30, 30]);
  assert.deepEqual(cflUiIntersectClip(null, [1, 2, 3, 4]), [1, 2, 3, 4]);
  assert.deepEqual(cflUiIntersectClip([1, 2, 3, 4], null), [1, 2, 3, 4]);
  assert.deepEqual(cflUiIntersectClip(null, null), [0, 0, 0, 0]);
  const copy = cflUiIntersectClip(a, [0, 0, 960, 640]);
  assert.notEqual(copy, a, 'returns a fresh clip array');
  copy[0] = 999;
  assert.equal(a[0], 100);

  assert.deepEqual(cflUiAnchoredBox([100, 200, 80, 50]), [100, 200, 80, 50]);
  assert.deepEqual(cflUiAnchoredBox([100, 200, 80, 50], 'left', 'middle'), [100, 175, 80, 50]);
  assert.deepEqual(cflUiAnchoredBox([100, 200, 80, 50], 'center', 'middle'), [60, 175, 80, 50]);
  assert.deepEqual(cflUiAnchoredBox([100, 200, 80, 50], 'right', 'bottom'), [20, 150, 80, 50]);
  assert.deepEqual(cflUiAnchoredBox([100, 200, 81, 51], 'center', 'middle'), [60, 175, 81, 51]);
  assert.deepEqual(cflUiAnchoredBox([100.4, 200.6, 40.9, 20.9], 'left', 'top'), [100, 200, 40, 20]);
  assert.deepEqual(cflUiAnchoredBox([0, 0, 0, 0], 'center', 'middle'), [0, 0, 0, 0]);
});

test('cfl-ui hierarchical clip: activeClip intersects parent rect, preserves parent for non-positive children, and passes arg.clip copies', () => {
  const zeroSprite = spriteParsed(111, 0, { x: 0, y: 0, w: 0, h: 0 });
  const negSprite = spriteParsed(222, 1, { x: 10, y: 10, w: -5, h: 20 });
  const croppedSprite = spriteParsed(333, 2, { x: 400, y: 20, w: 100, h: 200 });
  const inner = panelOf([zeroSprite, negSprite, croppedSprite], { x: 231, y: 370, w: 466, h: 100 });
  const outer = panelOf([inner], { x: 200, y: 350, w: 500, h: 150 });
  const form = createCflUiForm(parsedFormOf([outer], 99), { surface: SURFACE });

  const outerCtrl = form.roots[0];
  const innerCtrl = outerCtrl.children[0];
  const [zeroCtrl, negCtrl, croppedCtrl] = innerCtrl.children;
  // Set absolute anchored rects mirroring native panels whose parent is full-screen or overlapping.
  outerCtrl.rect = { x: 200, y: 350, w: 500, h: 150 };
  innerCtrl.rect = { x: 231, y: 370, w: 466, h: 100 };
  zeroCtrl.rect = { x: 231, y: 370, w: 0, h: 0 };
  negCtrl.rect = { x: 240, y: 380, w: -5, h: 20 };
  croppedCtrl.rect = { x: 650, y: 390, w: 100, h: 200 };

  const seenClips = [];
  outerCtrl.setEventHandler(CFL_UI_EVENT.DRAW, (e) => {
    seenClips.push(['outer', e.stage, [...e.clip]]);
    e.clip[0] = -999; // Mutating arg.clip must not leak into children or post-draw.
    return false;
  });
  innerCtrl.setEventHandler(CFL_UI_EVENT.DRAW, (e) => {
    seenClips.push(['inner', e.stage, [...e.clip]]);
    return false;
  });
  zeroCtrl.setEventHandler(CFL_UI_EVENT.DRAW, (e) => {
    seenClips.push(['zero', e.stage, [...e.clip]]);
    return false;
  });
  negCtrl.setEventHandler(CFL_UI_EVENT.DRAW, (e) => {
    seenClips.push(['neg', e.stage, [...e.clip]]);
    return false;
  });
  croppedCtrl.setEventHandler(CFL_UI_EVENT.DRAW, (e) => {
    seenClips.push(['cropped', e.stage, [...e.clip]]);
    return false;
  });

  const spy = clipSpyCtx();
  const ops = [];
  drawCflUiForm(spy.ctx, form, fakeAssets(), { traceSink: (op) => ops.push(op) });

  assert.deepEqual(seenClips, [
    ['outer', 0, [200, 350, 500, 150]],
    ['inner', 0, [231, 370, 466, 100]],
    ['zero', 0, [231, 370, 466, 100]],
    ['zero', 1, [231, 370, 466, 100]],
    ['neg', 0, [231, 370, 466, 100]],
    ['neg', 1, [231, 370, 466, 100]],
    ['cropped', 0, [650, 390, 47, 80]],
    ['cropped', 1, [650, 390, 47, 80]],
    ['inner', 1, [231, 370, 466, 100]],
    ['outer', 1, [200, 350, 500, 150]],
  ]);
  assert.deepEqual(ops.map((op) => [op.setNo, op.clip]), [
    [111, [231, 370, 466, 100]],
    [222, [231, 370, 466, 100]],
    [333, [231, 370, 466, 100]],
  ]);
  // No canvas clip is emitted here: the paintable 8x6 parts all fit the
  // parent panel, so the redundant paint clip is optimized away even though
  // the cropped leaf rect [650,390,100,200] exceeds it (see the form70 test
  // below for a part that actually spills past its panel).
  assert.equal(spy.clipCalls.filter((c) => c[0] === 'rect').length, 0,
    'implicit rect clips do not call ctx.clip() when the 8x6 parts fit the parent panel');

  // Explicit ctrl.clip intersects with parent clip and applies ctx.clip().
  innerCtrl.clip = [200, 360, 200, 60];
  const spyExplicit = clipSpyCtx();
  const explicitOps = [];
  drawCflUiForm(spyExplicit.ctx, form, fakeAssets(), { traceSink: (op) => explicitOps.push(op) });
  assert.deepEqual(spyExplicit.clipCalls.slice(0, 4), [
    ['save'], ['beginPath'], ['rect', 200, 360, 200, 60], ['clip'],
  ]);
  assert.deepEqual(explicitOps.map((op) => [op.setNo, op.clip]), [
    [111, [200, 360, 200, 60]],
    [222, [200, 360, 200, 60]],
    [333, [200, 360, 200, 60]],
  ]);
});

test('cfl-ui hierarchical clip: sprite beyond its authored box paints to the panel clip, not its own rect', () => {
  // Native cflUiSprite::Draw @0x19c1b6 does not clip parts to the sprite's
  // own rect; cflUiContainer::Draw @0x19d074 clips only to the parent panel.
  // Form-70-like stage: parent abs [55,66,850,612] clipped by the 960x640
  // surface gives inherited [55,66,850,574] for its children.
  const assets = {
    spriteSet: (setNo) => ({
      frames: [{
        parts: [{
          image: 0,
          dx: setNo === 701 ? 10 : 5,
          dy: setNo === 701 ? 530 : 560,
          link: 0,
          flip: 0,
        }],
        linkIdx: 0,
      }],
      links: [{ flags: 0, index: 0 }],
      spriteDatas: Array.from({ length: 64 }, () => ({
        cuts: [{ frame: 0, dx: 0, dy: 0, duration: 0, link: 0 }],
        cutCount: 1,
      })),
      datas: null,
    }),
    spriteImage: (setNo, idx) => (setNo === 701
      ? { tag: `s${setNo}:${idx}`, width: 40, height: 20 }
      : { tag: `s${setNo}:${idx}`, width: 40, height: 40 }),
    imageAt: (setNo, idx) => ({
      drawable: { tag: `i${setNo}:${idx}`, width: 40, height: 40 },
      w: 40,
      h: 40,
    }),
  };
  const stripSprite = spriteParsed(701, 0, { x: 0, y: 0, w: 200, h: 512 });
  const pastSprite = spriteParsed(702, 0, { x: 245, y: 0, w: 120, h: 600 });
  const panel = panelOf([stripSprite, pastSprite], { x: 55, y: 66, w: 850, h: 612 });
  const form = createCflUiForm(parsedFormOf([panel], 70), { surface: SURFACE });
  const panelCtrl = form.roots[0];
  const [stripCtrl, pastCtrl] = panelCtrl.children;
  panelCtrl.rect = { x: 55, y: 66, w: 850, h: 612 };
  stripCtrl.rect = { x: 55, y: 66, w: 200, h: 512 };
  pastCtrl.rect = { x: 300, y: 66, w: 120, h: 600 };
  const hookClips = [];
  stripCtrl.setEventHandler(CFL_UI_EVENT.DRAW, (e) => {
    hookClips.push([...e.clip]);
    return false;
  });

  const spy = clipSpyCtx();
  const ops = [];
  drawCflUiForm(spy.ctx, form, assets, { traceSink: (op) => ops.push(op) });

  // The DRAW hook still sees the leaf-intersected clip, but the default
  // sprite trace carries only the inherited panel clip: the strip sprite
  // (part at y=596, below its h=512 box ending at 578) stays visible.
  assert.deepEqual(hookClips, [[55, 66, 200, 512], [55, 66, 200, 512]]);
  assert.deepEqual(ops.map((op) => [op.setNo, op.x, op.y, op.w, op.h, op.clip]), [
    [701, 65, 596, 40, 20, [55, 66, 850, 574]],
    [702, 305, 626, 40, 40, [55, 66, 850, 574]],
  ]);
  const inheritedIdx = spy.clipCalls.findIndex(
    (c) => c[0] === 'rect' && c[1] === 55 && c[2] === 66 && c[3] === 850 && c[4] === 574,
  );
  assert.notEqual(inheritedIdx, -1, 'part past the panel is canvas-clipped to the panel');
  assert.deepEqual(spy.clipCalls.slice(inheritedIdx - 2, inheritedIdx + 2), [
    ['save'], ['beginPath'], ['rect', 55, 66, 850, 574], ['clip'],
  ]);
  assert.ok(spy.clipCalls.slice(inheritedIdx + 2).some((c) => c[0] === 'restore'),
    'panel clip restores after painting');
  assert.equal(spy.clipCalls.some((c) => c[0] === 'rect' && c[1] === 55 && c[2] === 66 && c[3] === 200),
    false, 'strip sprite authored box never scopes the canvas clip');
  assert.equal(spy.clipCalls.some((c) => c[0] === 'rect' && c[1] === 300 && c[2] === 66),
    false, 'past-panel sprite authored box never scopes the canvas clip');

  // An explicit leaf clip overrides the inherited panel clip for that sprite.
  pastCtrl.clip = [100, 100, 300, 200];
  const explicitSpy = clipSpyCtx();
  const explicitOps = [];
  drawCflUiForm(explicitSpy.ctx, form, assets, { traceSink: (op) => explicitOps.push(op) });
  assert.deepEqual(explicitOps.map((op) => [op.setNo, op.clip]), [
    [701, [55, 66, 850, 574]],
    [702, [100, 100, 300, 200]],
  ]);
  const explicitIdx = explicitSpy.clipCalls.findIndex(
    (c) => c[0] === 'rect' && c[1] === 100 && c[2] === 100 && c[3] === 300 && c[4] === 200,
  );
  assert.notEqual(explicitIdx, -1, 'explicit leaf clip scopes the canvas paint');
  assert.deepEqual(explicitSpy.clipCalls.slice(explicitIdx - 2, explicitIdx + 2), [
    ['save'], ['beginPath'], ['rect', 100, 100, 300, 200], ['clip'],
  ]);
});

test('cfl-ui sources: ts-check headers, no shared-cache factories, no draw counters, layer-clean imports', () => {
  const dir = path.join(ROOT, 'src', 'packs', 'rop5', 'ui', 'cfl-ui');
  const files = ['control.js', 'form.js', 'manager.js', 'draw-container.js', 'index.js'];
  for (const name of files) {
    const source = fs.readFileSync(path.join(dir, name), 'utf8');
    assert.ok(source.startsWith('// @ts-check'), `${name} carries ts-check`);
    assert.doesNotMatch(source, /new\s+WeakMap/, `${name} allocates no weak caches`);
    assert.doesNotMatch(source, /\.draws\s*\+=/, `${name} has no draw counters`);
    assert.doesNotMatch(source, /drawCount\s*(\+\+|\+=)/, `${name} has no draw counters`);
    assert.doesNotMatch(source, /(?:from|import\s*\()\s*['"][^'"]*host\//, `${name} never imports host`);
    if (name !== 'draw-container.js') {
      assert.doesNotMatch(source, /(?:from|import\s*\()\s*['"][^'"]*render\//, `${name} stays out of render`);
    }
  }
});
