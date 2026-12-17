// Wave 2 Job 1 (`w2-logo-title-intro`): native logo State 1, Form 53/54
// Kakao-vs-Guest branching, and Form 44 `title-paint.js` parity fixes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createRoP5LogoState, paintRoP5LogoState, ROP5_LOGO_DURATIONS,
} from '../../../src/packs/rop5/host/logo-state.js';
import {
  rop5TitleHandlePreTitleInput, rop5TitleProcess, rop5TitleStartUp,
} from '../../../src/packs/rop5/host/boot-title.js';
import {
  rop5IntroActiveRegs, rop5IntroPanelDrawCall, rop5PaintTitleCalls, rop5TitleVersionDrawCall,
} from '../../../src/packs/rop5/render/title-paint.js';
import { freshRoP5Fx } from '../../../src/packs/rop5/render/sprite.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function mockCtx(width = 960, height = 640) {
  const calls = { fills: [], draws: [], texts: [] };
  const ctx = {
    canvas: { width, height },
    fillStyle: null,
    strokeStyle: null,
    globalAlpha: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    fillRect(x, y, w, h) {
      calls.fills.push({ x, y, w, h, fillStyle: ctx.fillStyle, globalAlpha: ctx.globalAlpha });
    },
    drawImage(...args) { calls.draws.push(args); },
    fillText(text, x, y) {
      calls.texts.push({ kind: 'fill', text: String(text), x, y, fillStyle: ctx.fillStyle, strokeStyle: ctx.strokeStyle, globalAlpha: ctx.globalAlpha, font: ctx.font });
    },
    strokeText(text, x, y) {
      calls.texts.push({ kind: 'stroke', text: String(text), x, y, fillStyle: ctx.fillStyle, strokeStyle: ctx.strokeStyle, globalAlpha: ctx.globalAlpha, font: ctx.font });
    },
    measureText(text) { return { width: Array.from(String(text)).length * 9 }; },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
  };
  return { ctx, calls };
}

/** Minimal parsed sprite set (link 0 inert; cuts/frames as given). */
function fakeSpriteSet(setNo, imageSetNo, frames, datas) {
  return {
    header: { setNo, imageSetNo },
    links: [{ index: 0, flags: 0, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0, rgb: [0, 0, 0] }],
    frames: frames.map((parts, index) => ({
      index,
      linkIdx: 0,
      parts: parts.map((p) => ({ image: p.image ?? 0, dx: p.dx ?? 0, dy: p.dy ?? 0, flip: 0, link: 0 })),
    })),
    spriteDatas: datas.map((cuts, index) => ({
      index,
      cuts: cuts.map((c) => ({ frame: c.frame ?? 0, dx: c.dx ?? 0, dy: c.dy ?? 0, duration: 1, link: 0 })),
    })),
  };
}

function logoAssets() {
  const calls = { imageAt: [], spriteSet: [], spriteImage: [] };
  const headphone = fakeSpriteSet(1260, 12600, [[{ image: 0 }]], [[{ frame: 0 }, { frame: 0 }]]);
  return {
    calls,
    imageAt(setNo, imgNo) {
      calls.imageAt.push([setNo, imgNo]);
      return { drawable: { id: `${setNo}/${imgNo}` }, w: 10, h: 10 };
    },
    spriteSet(setNo) {
      calls.spriteSet.push(setNo);
      return setNo === 1260 || setNo === 1261
        ? headphone
        : { header: {}, links: [], frames: [], spriteDatas: [] };
    },
    spriteImage(setNo, imageIdx) {
      calls.spriteImage.push([setNo, imageIdx]);
      return { id: `spr${setNo}/${imageIdx}`, w: 20, h: 20 };
    },
    imageSize() { return { w: 20, h: 20 }; },
  };
}

function stepN(state, n) {
  let snap = state.snapshot();
  for (let i = 0; i < n; i += 1) snap = state.step();
  return snap;
}

// ---------------------------------------------------------------------------
// logo state machine: thresholds, SET_40 art, skip
// ---------------------------------------------------------------------------

describe('w2 logo state: thresholds and art slots', () => {
  it('durations are the frozen native table [40, 75, 20]', () => {
    assert.deepEqual([...ROP5_LOGO_DURATIONS], [40, 75, 20]);
    assert.equal(Object.isFrozen(ROP5_LOGO_DURATIONS), true);
  });

  it('steps inclusive thresholds 41+76+21 = 138 frames; spriteFrame persists then resets', () => {
    const state = createRoP5LogoState();
    assert.deepEqual({ ...state.snapshot() }, {
      substate: 0, frame: 0, spriteFrame: 0, done: false, smallUi: false,
      imgSetNo: 1808, imgNoMain: 2, imgNoBar: 1, sprSetNo: 1260, fadeAlphaPct: 0,
    });
    assert.equal(Object.isFrozen(state.snapshot()), true);
    let snap = stepN(state, 40);
    assert.deepEqual([snap.substate, snap.frame], [0, 40], 'Kakao frame 40 still renders (strict >)');
    snap = state.step();
    assert.deepEqual([snap.substate, snap.frame, snap.spriteFrame, snap.done], [1, 0, 0, false]);
    snap = stepN(state, 75);
    assert.deepEqual([snap.substate, snap.frame, snap.spriteFrame], [1, 75, 75],
      'spriteFrame persists across Substate 1 (0..75)');
    snap = state.step();
    assert.deepEqual([snap.substate, snap.frame, snap.spriteFrame], [2, 0, 76],
      'Substate 2 entry carries the live NextCut cursor (reset happens on Substate 1 entry)');
    snap = stepN(state, 19);
    assert.deepEqual([snap.substate, snap.frame, snap.fadeAlphaPct], [2, 19, 95]);
    snap = state.step();
    assert.deepEqual([snap.substate, snap.frame, snap.fadeAlphaPct, snap.spriteFrame], [2, 20, 100, 96],
      'frame 20 is the 100% black final fade frame');
    snap = state.step();
    assert.deepEqual([snap.substate, snap.frame, snap.done, snap.spriteFrame], [3, 0, true, 0]);
    snap = state.step();
    assert.deepEqual([snap.substate, snap.done], [3, true]);

    // cGameLogo::Process renders 138 frames total: 41 + 76 + 21 inclusive.
    const countState = createRoP5LogoState();
    let frames = 0;
    while (!countState.snapshot().done) { countState.step(); frames += 1; }
    assert.equal(frames, 138, '138 rendered logo frames before done');
  });

  it('skip() advances 0->1 then >=1->done; skip(true)/skip({all}) jumps to done', () => {
    const a = createRoP5LogoState();
    assert.deepEqual([a.skip().substate, a.snapshot().frame], [1, 0]);
    const doneSnap = a.skip();
    assert.deepEqual([doneSnap.substate, doneSnap.done], [3, true]);
    const b = createRoP5LogoState();
    assert.equal(b.skip(true).done, true);
    const c = createRoP5LogoState();
    assert.equal(c.skip({ all: true }).done, true);
  });

  it('small UI swaps to 1809/1261 and requiredAssets follows', () => {
    const state = createRoP5LogoState({ smallUi: true });
    const snap = state.snapshot();
    assert.deepEqual([snap.imgSetNo, snap.sprSetNo], [1809, 1261]);
    assert.deepEqual(state.requiredAssets(), {
      images: [[1809, 2], [1809, 1]],
      spriteSets: [1261],
    });
    assert.deepEqual(createRoP5LogoState().requiredAssets(), {
      images: [[1808, 2], [1808, 1]],
      spriteSets: [1260],
    });
  });

  it('reads SET_40 row-0 s16 slots when provided, exact fallbacks otherwise', () => {
    const rows = new Uint8Array(0x832 + 2);
    const dv = new DataView(rows.buffer);
    dv.setInt16(0x10c, 1708, true);
    dv.setInt16(0x110, 1709, true);
    dv.setInt16(0x11a, 7, true);
    dv.setInt16(0x11e, 9, true);
    dv.setInt16(0x82c, 1160, true);
    dv.setInt16(0x830, 1161, true);
    const tables = { sheets: { SET_40: { rows } } };
    const big = createRoP5LogoState({ tables }).snapshot();
    assert.deepEqual([big.imgSetNo, big.imgNoMain, big.imgNoBar, big.sprSetNo], [1708, 9, 7, 1160]);
    const small = createRoP5LogoState({ tables, smallUi: true }).snapshot();
    assert.deepEqual([small.imgSetNo, small.sprSetNo], [1709, 1161]);

    for (const t of [undefined, null, {}, { sheets: {} }, { sheets: { SET_40: { rows: new Uint8Array(4) } } }]) {
      const snap = createRoP5LogoState({ tables: t }).snapshot();
      assert.deepEqual([snap.imgSetNo, snap.imgNoMain, snap.imgNoBar, snap.sprSetNo], [1808, 2, 1, 1260]);
    }
  });
});

// ---------------------------------------------------------------------------
// logo painting: Kakao splash, headphone sprite, fade overlay
// ---------------------------------------------------------------------------

describe('w2 logo paint', () => {
  it('substate 0 fills #fff209 and blits 1808/2 + 1808/1 at native offsets (big UI)', () => {
    const { ctx, calls } = mockCtx();
    const assets = logoAssets();
    const ops = paintRoP5LogoState(ctx, createRoP5LogoState(), assets, { width: 960, height: 640 });
    assert.equal(ops, 3); // fill + 2 raw images
    assert.deepEqual(calls.fills, [{ x: 0, y: 0, w: 960, h: 640, fillStyle: '#fff209', globalAlpha: 1 }]);
    assert.deepEqual(assets.calls.imageAt, [[1808, 2], [1808, 1]]);
    assert.deepEqual(calls.draws.map((d) => [d[0].id, d[1], d[2]]), [
      ['1808/2', 480 - 89, 320 - 96],
      ['1808/1', 480 - 65, 320 + 221],
    ]);
  });

  it('substate 0 small UI uses 1809 with the small offsets', () => {
    const { ctx, calls } = mockCtx();
    const assets = logoAssets();
    paintRoP5LogoState(ctx, createRoP5LogoState({ smallUi: true }), assets, { width: 960, height: 640 });
    assert.deepEqual(assets.calls.imageAt, [[1809, 2], [1809, 1]]);
    assert.deepEqual(calls.draws.map((d) => [d[1], d[2]]), [[480 - 43, 320 - 47], [480 - 31, 320 + 109]]);
  });

  it('substate 1 fills black and paints headphone sprite 1260 data 0 centred', () => {
    const { ctx, calls } = mockCtx();
    const assets = logoAssets();
    const state = createRoP5LogoState();
    state.skip(); // 0 -> 1
    const ops = paintRoP5LogoState(ctx, state.snapshot(), assets, { width: 960, height: 640 });
    assert.equal(ops, 2); // fill + 1 sprite part
    assert.equal(calls.fills[0].fillStyle, '#000000');
    assert.deepEqual(assets.calls.spriteSet, [1260]);
    assert.deepEqual(assets.calls.spriteImage, [[1260, 0]]);
    assert.equal(calls.draws.length, 1);
    assert.deepEqual(calls.draws[0].slice(1), [480, 320, 20, 20]);
  });

  it('substate 1/2 use snap.spriteFrame for SPRITE_1260:0 and paint the 100% black frame 20', () => {
    // 1808:0 + 1808:3 4:33 splash cut: frame 1 adds the blinking-colon tile.
    const splash = fakeSpriteSet(1260, 1808, [
      [{ image: 0 }],
      [{ image: 0 }, { image: 3 }],
    ], [
      [{ frame: 0, duration: 0 }, { frame: 1, duration: 0 }],
    ]);
    // fakeSpriteSet stores duration 1; the splash NextCut cursor advances every tick.
    splash.spriteDatas[0].cuts[0].duration = 0;
    splash.spriteDatas[0].cuts[1].duration = 0;
    const calls = { spriteSet: [], spriteImage: [] };
    const assets = {
      spriteSet(setNo) { calls.spriteSet.push(setNo); return setNo === 1260 ? splash : null; },
      spriteImage(setNo, idx) {
        calls.spriteImage.push([setNo, idx]);
        return { id: `${setNo}/${idx}`, w: 10, h: 10 };
      },
      imageSize() { return { w: 10, h: 10 }; },
      imageAt() { return null; },
    };
    const state = createRoP5LogoState();
    state.skip(); // 0 -> 1

    const frame0 = mockCtx();
    const ops0 = paintRoP5LogoState(frame0.ctx, state.snapshot(), assets, { width: 960, height: 640 });
    assert.equal(ops0, 2, 'black fill + one 1260:0 part');
    assert.deepEqual(calls.spriteImage, [[1260, 0]]);

    let snap = stepN(state, 1);
    assert.deepEqual([snap.substate, snap.spriteFrame], [1, 1]);
    calls.spriteImage.length = 0;
    const frame1 = mockCtx();
    const ops1 = paintRoP5LogoState(frame1.ctx, snap, assets, { width: 960, height: 640 });
    assert.equal(ops1, 3, 'black fill + the two-part blinking-colon cut');
    assert.deepEqual(calls.spriteImage, [[1260, 0], [1260, 3]],
      'spriteFrame 1 selects the alternate NextCut cursor (1808:0+3)');

    // Substate 2 ends on frame 20: a full 100% black fade over the splash.
    const fadeState = createRoP5LogoState();
    const fadeSnap = stepN(fadeState, 41 + 76 + 20);
    assert.deepEqual(
      [fadeSnap.substate, fadeSnap.frame, fadeSnap.spriteFrame, fadeSnap.fadeAlphaPct],
      [2, 20, 96, 100],
      'frame 20 is the final 100% black Substate 2 frame',
    );
    const fade = mockCtx();
    const ops2 = paintRoP5LogoState(fade.ctx, fadeSnap, assets, { width: 960, height: 640 });
    assert.equal(ops2, 3, 'black fill + 1260:0 + full fade overlay');
    assert.deepEqual(fade.calls.fills, [
      { x: 0, y: 0, w: 960, h: 640, fillStyle: '#000000', globalAlpha: 1 },
      { x: 0, y: 0, w: 960, h: 640, fillStyle: '#000000', globalAlpha: 1 },
    ], 'frame 20 paints the opaque final black fade');
  });

  it('done paints nothing', () => {
    const { ctx, calls } = mockCtx();
    const state = createRoP5LogoState();
    state.skip(true);
    assert.equal(paintRoP5LogoState(ctx, state, logoAssets(), { width: 960, height: 640 }), 0);
    assert.deepEqual(calls.fills, []);
    assert.deepEqual(calls.draws, []);
  });
});

// ---------------------------------------------------------------------------
// Form 53/54 branching in boot-title
// ---------------------------------------------------------------------------

function fakeTitleRt() {
  const sessionCalls = [];
  const ctrl28 = { offset: 28, x: 220, y: 362, w: 486, h: 120 };
  const ctrl29 = { offset: 29, x: 373, y: 532, w: 197, h: 89 };
  const regOrder = Array.from({ length: 30 }, (_, i) => ({ offset: i, x: 0, y: 0, w: 0, h: 0 }));
  regOrder[28] = ctrl28;
  regOrder[29] = ctrl29;
  const record = (name) => (x, y) => { sessionCalls.push([name, x, y]); return { status: 'fire' }; };
  const rt = {
    activeFormId: 53,
    form: { regOrder },
    layout: new Map([
      [ctrl28, { x: 220, y: 362, w: 486, h: 120 }],
      [ctrl29, { x: 373, y: 532, w: 197, h: 89 }],
    ]),
    origin: { x: 0, y: 0 },
    ROP5_TITLE_TOUCH_PHASE: { press: 'press', moved: 'move', release: 'release', cancelled: 'cancel' },
    session: {
      press: record('press'),
      move: record('move'),
      release: record('release'),
      cancel: () => { sessionCalls.push(['cancel']); return { status: 'cancelled' }; },
    },
    titleAdvancePending: false,
    entered: true,
    dead: false,
    closing: null,
    freezeTitle: (o) => o,
  };
  return { rt, sessionCalls };
}

describe('w2 title branching (Form 53/54)', () => {
  it('reg 29 Guest Play sets guest pending, feeds session first, process routes to ep1', () => {
    const { rt, sessionCalls } = fakeTitleRt();
    rop5TitleHandlePreTitleInput(rt, { kind: 'touch', phase: 'press', x: 400, y: 560, seq: 1 });
    assert.deepEqual(sessionCalls, [['press', 400, 560]]);
    assert.deepEqual({ ...rt.titleAdvancePending }, { to: 1, dest: 'guest-ep1', guest: true });
    const rel = rop5TitleHandlePreTitleInput(rt, { kind: 'touch', phase: 'release', x: 400, y: 560, seq: 2 });
    assert.deepEqual(sessionCalls, [['press', 400, 560], ['release', 400, 560]]);
    assert.equal(rel.status, 'advance');
    const processed = rop5TitleProcess(rt);
    assert.deepEqual({ ...processed.advanceTitle }, { from: 53, to: 1, dest: 'guest-ep1', guest: true });
    assert.equal(rt.titleAdvancePending, false);
  });

  it('reg 28 Kakao/Start sets route pending; release anywhere else also routes', () => {
    for (const [x, y] of [[300, 400], [480, 320], [10, 10]]) {
      const { rt } = fakeTitleRt();
      rop5TitleHandlePreTitleInput(rt, { kind: 'touch', phase: 'press', x, y, seq: 1 });
      assert.deepEqual({ ...rt.titleAdvancePending }, { to: 43, dest: 'route', guest: false }, `press at ${x},${y}`);
      rop5TitleHandlePreTitleInput(rt, { kind: 'touch', phase: 'release', x, y, seq: 2 });
      const processed = rop5TitleProcess(rt);
      assert.deepEqual(
        { ...processed.advanceTitle },
        { from: 53, to: 43, dest: 'route', guest: false },
        `release at ${x},${y}`,
      );
    }
  });

  it('Enter (13) and Space (32) set route pending', () => {
    for (const code of [13, 32]) {
      const { rt } = fakeTitleRt();
      const out = rop5TitleHandlePreTitleInput(rt, { kind: 'key', phase: 'press', code, seq: 9 });
      assert.equal(out.status, 'advance');
      assert.deepEqual({ ...rop5TitleProcess(rt).advanceTitle }, { from: 53, to: 43, dest: 'route', guest: false });
    }
  });

  it('moved/cancel feed the session without setting pending', () => {
    const { rt, sessionCalls } = fakeTitleRt();
    rop5TitleHandlePreTitleInput(rt, { kind: 'touch', phase: 'moved', x: 400, y: 560, seq: 1 });
    assert.deepEqual(sessionCalls, [['move', 400, 560]]);
    assert.equal(rt.titleAdvancePending, false);
    rop5TitleHandlePreTitleInput(rt, { kind: 'touch', phase: 'cancelled', x: 400, y: 560, seq: 2 });
    assert.deepEqual(sessionCalls.at(-1), ['cancel']);
    assert.equal(rt.titleAdvancePending, false);
  });

  it('falls back to authored control rects when the layout has no entry', () => {
    const { rt } = fakeTitleRt();
    rt.layout = new Map();
    rop5TitleHandlePreTitleInput(rt, { kind: 'touch', phase: 'release', x: 400, y: 560, seq: 1 });
    assert.deepEqual({ ...rt.titleAdvancePending }, { to: 1, dest: 'guest-ep1', guest: true });
  });

  it('process defaults a legacy boolean / to-less pending to the route cleanly', () => {
    const { rt } = fakeTitleRt();
    rt.titleAdvancePending = true;
    assert.deepEqual(
      { ...rop5TitleProcess(rt).advanceTitle },
      { from: 53, to: 43, dest: 'route', guest: false },
    );
    rt.titleAdvancePending = { dest: 'guest-ep1', guest: true };
    const out = rop5TitleProcess(rt).advanceTitle;
    assert.equal(out.to, 43);
    assert.equal(out.dest, 'guest-ep1');
    assert.equal(out.guest, true);
  });
});

// ---------------------------------------------------------------------------
// Form 44 title-paint parity
// ---------------------------------------------------------------------------

function panelCtx(completionRate = 0) {
  const title = fakeSpriteSet(545, 5450, [[{ image: 0 }], [{ image: 1 }]], [[{ frame: 0 }], [{ frame: 1 }]]);
  const face = fakeSpriteSet(472, 4720, [[{ image: 0 }]], [[{ frame: 0 }]]);
  return {
    origin: { x: 0, y: 0 },
    menu: { b22c: 1, b22d: 0, b22e: 0 },
    introMeta: { bg: 470, title: 545, face: 472, partNum: 546, chNum: 547, kind: 1, summary: '요약' },
    spriteSets: new Map([[545, title], [472, face]]),
    images: new Map([
      ['5450/0', { w: 100, h: 40 }],
      ['5450/1', { w: 100, h: 40 }],
      ['4720/0', { w: 633, h: 768 }],
    ]),
    rbbPressed: 0,
    completionRate,
  };
}

describe('w2 Form 44 panel parity', () => {
  it('reg 5 chapter title uses SET_545 data 1 (opaque white), not black data 0', () => {
    const call = rop5IntroPanelDrawCall(5, { x: 10, y: 20, w: 300, h: 60 }, panelCtx());
    assert.equal(call.kind, 'panel-sprite');
    assert.deepEqual([call.set, call.index, call.frame], [545, 1, 1]);
  });

  it('reg 4 face uses center-y at 1:1 (472:0 unscaled, drawY -64 on 640px)', () => {
    const call = rop5IntroPanelDrawCall(4, { x: 0, y: 0, w: 633, h: 640 }, panelCtx());
    assert.deepEqual([call.set, call.index], [472, 0]);
    assert.equal(call.scaleX, 1);
    assert.equal(call.scaleY, 1);
    assert.deepEqual([call.x, call.y], [0, -64]);
    assert.equal(call.bounds.h, 768);
  });

  it('reg 38 completion text matches native EFont set 1 (20px white on black, centred)', () => {
    const call = rop5IntroPanelDrawCall(38, { x: 0, y: 0, w: 100, h: 30 }, panelCtx(0));
    assert.deepEqual(
      {
        text: call.text, fontSize: call.fontSize, fill: call.fill,
        outline: call.outline, align: call.align,
      },
      { text: '0%', fontSize: 20, fill: '#ffffff', outline: '#000000', align: 'center' },
    );
    assert.equal(rop5IntroPanelDrawCall(38, { x: 0, y: 0, w: 100, h: 30 }, panelCtx(37.6)).text, '38%');
  });

  it('Form 44 keeps the native 464:25 badge and 0% text for every probe rate', () => {
    // Byte-proven Form 44 (`1_43.bin`): reg 35 is the g6 completion badge
    // sprite control 464:25; reg 38 is its pnlComlateRateText.
    const form = parseRoP5Form(
      new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/gameui.png/1_43.bin'))),
      { formIndex: 43 },
    );
    assert.equal(form.formId, 44);
    const badge = form.regOrder[35];
    assert.deepEqual([badge.tail.spriteSetId, badge.tail.spriteIndex], [464, 25],
      'reg 35 is 464:25 in the native form blob');
    for (const probe of [{ completionRate: 0 }, { completionRate: 12 }, { completionRate: 42 }, {}]) {
      const regs = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 }, probe);
      assert.equal(regs.has(35), true, `probe ${JSON.stringify(probe)}: native 464:25 badge kept`);
      assert.equal(regs.has(38), true, `probe ${JSON.stringify(probe)}: native 0% text kept`);
    }
    const zero = rop5IntroPanelDrawCall(38, { x: 0, y: 0, w: 100, h: 30 }, panelCtx(0));
    assert.equal(zero.text, '0%');
    assert.equal(zero.fill, '#ffffff');
    assert.equal(zero.outline, '#000000');
    assert.equal(zero.fontSize, 20);
  });

  it('paints native RBB #764500 outline, #b8b8b8 summary, 0% badge and pnlFadeOut', () => {
    const abgrToCss = (word) => `#${[word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff]
      .map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    assert.equal(abgrToCss(0xff004576), '#764500', 'ELF ABGR 0xff004576 is R=76 G=45 B=00');
    assert.equal(abgrToCss(0xff00b4ff), '#ffb400', 'ELF ABGR 0xff00b4ff is the MapName gold');

    const summary = rop5IntroPanelDrawCall(9, { x: 40, y: 40, w: 300, h: 100 }, panelCtx());
    const badge = rop5IntroPanelDrawCall(38, { x: 600, y: 400, w: 100, h: 30 }, panelCtx(0));
    const fade = rop5IntroPanelDrawCall(95, { x: 0, y: 0, w: 960, h: 640 }, { ...panelCtx(), fadeOutAlpha: 54 });
    assert.deepEqual([summary.role, summary.fill, summary.outline], ['pnlSummaryText_MainEP', '#b8b8b8', '#000000']);
    assert.deepEqual([badge.role, badge.text, badge.fontSize], ['pnlComlateRateText', '0%', 20]);
    assert.deepEqual([fade.kind, fade.role, fade.fill, fade.alpha], ['fade', 'pnlFadeOut', '#000000', 0.54]);

    const rbb = {
      kind: 'panel-text', reg: 78, role: 'RightBottomBtn1', text: '시작하기',
      rect: { x: 621, y: 534, w: 339, h: 101 },
      fontSize: 18, lineHeight: 28, align: 'left', fill: '#fff', outline: '#000',
    };
    const { ctx, calls } = mockCtx();
    const res = rop5PaintTitleCalls(ctx, {
      designSize: { width: 960, height: 640 },
      calls: [rbb, summary, badge, fade],
    }, new Map());
    assert.equal(res.painted, 4, 'RBB + summary + badge + fade all painted');
    assert.equal(res.hovers, 0, 'no synthetic hover overlay');

    const rbbFill = calls.texts.find((t) => t.kind === 'fill' && t.text === '시작하기');
    assert.ok(rbbFill, 'RBB label painted');
    assert.equal(rbbFill.fillStyle, '#ffffff', 'RBB native white fill');
    assert.equal(rbbFill.strokeStyle, '#764500', 'RBB native outline #764500 (ABGR 0xff004576)');
    assert.equal(calls.texts.some((t) => t.kind === 'stroke' && t.text === '시작하기'
      && t.strokeStyle === '#764500'), true, 'outline stroke pass uses the same native colour');

    const summaryFill = calls.texts.find((t) => t.kind === 'fill' && t.text === '요약');
    assert.ok(summaryFill, 'summary text painted');
    assert.equal(summaryFill.fillStyle, '#b8b8b8', 'native summary grey');

    const badgeFill = calls.texts.find((t) => t.kind === 'fill' && t.text === '0%');
    assert.ok(badgeFill, '0% completion badge painted');
    assert.equal(badgeFill.fillStyle, '#ffffff');

    const screenFills = calls.fills.filter((f) => f.x === 0 && f.y === 0 && f.w === 960 && f.h === 640);
    // `P5-UI-25` default clear restored: the opaque black clear paints
    // first, then the pnlFadeOut rect itself (overlay callers opt out
    // with { clear: false }).
    assert.equal(screenFills.length, 2, 'default black clear + pnlFadeOut full-screen rect');
    assert.deepEqual(
      [screenFills[0].fillStyle, screenFills[0].globalAlpha],
      ['#000000', 1],
      'default clear is the first opaque black fill',
    );
    const fadeFill = screenFills.find((f) => f.globalAlpha === 0.54);
    assert.ok(fadeFill, 'pnlFadeOut rect painted after the clear');
    assert.deepEqual(
      [fadeFill.fillStyle, fadeFill.globalAlpha],
      ['#000000', 0.54],
      'pnlFadeOut alpha runs on globalAlpha, not a tinted colour',
    );
  });

  it('active regs always include reg 35 (464:25) and reg 38; completion never hides them', () => {
    const atZero = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 });
    assert.equal(atZero.has(35), true, 'native badge stays on at 0%');
    assert.equal(atZero.has(38), true, 'native 0% text stays on');

    const noOpts = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 });
    assert.equal(noOpts.has(35), true);
    assert.equal(noOpts.has(38), true);
    const positive = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 });
    assert.equal(positive.has(35), true);
    assert.equal(positive.has(38), true);
    const kind3 = rop5IntroActiveRegs({ b22c: 3, b22d: 0 }, { kind: 3 });
    assert.equal(kind3.has(35), false, 'kind 3 uses its own badge bank, not the kind-1 g6 rest');
    assert.equal(kind3.has(38), false);
  });

  it('startUp stores probe.completionRate (default 0) and feeds active regs', () => {
    const run = (probe) => {
      const preloaded = [];
      const rt = {
        tables: { sheets: {} },
        introMeta: panelCtx().introMeta,
        menuBase: {},
        rop5RouteNodes: () => [{ index: 7, kind: 1, row: 2, chapterArg: 0 }],
        rop5CheckMenu: (m) => m,
        spriteSets: new Map(),
        preloadIntroSprite: async (id) => { preloaded.push(id); },
        freezeTitle: (o) => o,
        fail: (m) => { throw new Error(m); },
      };
      rop5TitleStartUp(rt, { chapter: 7, existDg: false, ...probe });
      return { rt, preloaded };
    };
    const withRate = run({ completionRate: 42 });
    assert.equal(withRate.rt.completionRate, 42);
    assert.equal(withRate.rt.activeRegs.has(35), true, 'native 464:25 badge stays on');
    assert.ok(withRate.preloaded.includes(545));
    const zeroRate = run({ completionRate: 0 });
    assert.equal(zeroRate.rt.completionRate, 0);
    assert.equal(zeroRate.rt.activeRegs.has(35), true, '0% keeps the native badge reg 35');
    assert.equal(zeroRate.rt.activeRegs.has(38), true);
    // Omitted probe rate: stored as 0 for the text, same native badge visibility.
    const noRate = run({});
    assert.equal(noRate.rt.completionRate, 0);
    assert.equal(noRate.rt.activeRegs.has(35), true);
    assert.equal(noRate.rt.activeRegs.has(38), true);
  });

  it('active regs split MainEP (reg 6/9) from SubEP/Extra (reg 10/13)', () => {
    const main = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 });
    assert.deepEqual([main.has(6), main.has(9), main.has(10), main.has(13)], [true, true, false, false],
      'kind 1 (MainEP) shows 464:28 at reg 6 + pnlSummaryText_MainEP reg 9');
    assert.equal(main.has(26), true, 'kind 1 chapter badge reg 26');
    assert.equal(main.has(21), true, 'kind 1 part number reg 21');

    const sub = rop5IntroActiveRegs({ b22c: 2, b22d: 0 }, { kind: 2 });
    assert.deepEqual([sub.has(6), sub.has(9), sub.has(10), sub.has(13)], [false, false, true, true],
      'kind 2 (SubEP) shows 464:28 at reg 10 + pnlSummaryText_SubEP reg 13');
    assert.equal(sub.has(29), true, 'kind 2 chapter badge reg 29');
    assert.equal(sub.has(21), false, 'kind 2 has no MainEP part-number reg');

    const extra = rop5IntroActiveRegs({ b22c: 3, b22d: 0 }, { kind: 3 });
    assert.deepEqual([extra.has(6), extra.has(9), extra.has(10), extra.has(13)], [false, false, true, true],
      'kind 3 (Extra) shows 464:28 at reg 10 + pnlSummaryText_SubEP reg 13');
    assert.equal(extra.has(32), true, 'kind 3 chapter badge reg 32');

    // Meta-kind fallback when the menu carries no b22c: kind 2/3 meta still
    // routes to the SubEP bank, anything else defaults to MainEP.
    assert.equal(rop5IntroActiveRegs({ b22d: 0 }, { kind: 2 }).has(10), true);
    assert.equal(rop5IntroActiveRegs({ b22d: 0 }, { kind: 2 }).has(13), true);
    assert.equal(rop5IntroActiveRegs({ b22d: 0 }, { kind: 3 }).has(13), true);
    assert.equal(rop5IntroActiveRegs({ b22d: 0 }, { kind: 1 }).has(6), true);
    assert.equal(rop5IntroActiveRegs(null, null).has(9), true, 'no menu/meta defaults to MainEP');
  });

  it('version call paints native 1.0.0 (DrawTitleGameVer), SET_39 preserved only when meaningful', () => {
    // Synthetic SET_39 tables: row 267 prefix + row 1 suffix over a pool.
    const set39Tables = (prefix, suffix) => {
      const enc = new TextEncoder();
      const pre = enc.encode(prefix);
      const suf = enc.encode(suffix);
      const pool = new Uint8Array([...pre, 0, ...suf, 0]);
      const rows = new Uint8Array(268 * 4);
      const dv = new DataView(rows.buffer);
      dv.setUint32(1 * 4, pre.length + 1, true);
      dv.setUint32(267 * 4, 0, true);
      return { pool, sheets: { SET_39: { stride: 4, count: 268, rows } } };
    };
    const rect = { x: 10, y: 5, w: 940, h: 32 };

    // Native title_b_idle N024: '1.0.0', #adbdb2 on #edefee, slot 1, centred.
    const fromNull = rop5TitleVersionDrawCall(23, rect, null);
    assert.equal(fromNull.text, '1.0.0', 'missing tables format the app version, not v 20');
    assert.deepEqual(
      [fromNull.fill, fromNull.outline, fromNull.fontSlot, fromNull.align],
      ['#adbdb2', '#edefee', 1, 'center'],
    );

    // The shipped SET_39 join is the 'v 20' placeholder: by default it
    // formats as the app version; useAppVersion:false keeps the table text.
    assert.equal(rop5TitleVersionDrawCall(23, rect, set39Tables('v ', '20')).text, '1.0.0');
    assert.equal(
      rop5TitleVersionDrawCall(23, rect, set39Tables('v ', '20'), { useAppVersion: false }).text,
      'v 20',
      'useAppVersion:false preserves the SET_39 table text',
    );
    assert.equal(rop5TitleVersionDrawCall(23, rect, set39Tables('', '')).text, '1.0.0',
      'empty SET_39 join formats the app version');
    assert.equal(
      rop5TitleVersionDrawCall(23, rect, set39Tables('', ''), { useAppVersion: false }).text,
      'v 20',
      'empty SET_39 with useAppVersion:false keeps the legacy fallback',
    );

    // A meaningful SET_39 join is preserved (existing table expectations).
    assert.equal(rop5TitleVersionDrawCall(23, rect, set39Tables('빌드 ', '7')).text, '빌드 7');

    // An explicit appVersion wins over every table state.
    assert.equal(
      rop5TitleVersionDrawCall(23, rect, set39Tables('빌드 ', '7'), { appVersion: '1.0.0' }).text,
      '1.0.0',
    );
    assert.equal(rop5TitleVersionDrawCall(23, rect, null, { appVersion: '2.3.4' }).text, '2.3.4');
    assert.equal(
      rop5TitleVersionDrawCall(23, rect, set39Tables('v ', '20'), { appVersion: '' }).text,
      '1.0.0',
      'empty appVersion falls through to the app-version format',
    );
  });

  it('P5-UI-25: bare lists clear by default; clear:false/overlay/noClear suppress; explicit clear op paints itself', () => {
    const panel = rop5IntroPanelDrawCall(5, { x: 10, y: 20, w: 300, h: 60 }, panelCtx());
    assert.equal(panel.kind, 'panel-sprite', 'reg 5 is a clean panel-sprite call');
    const drawables = new Map([['5450/1', { id: 'title-img' }]]);

    // Default clear restored (Wave 3A regression): a bare panel-call list
    // with no explicit 'clear' op emits the opaque black RCT first.
    const bare = mockCtx();
    const bareRes = rop5PaintTitleCalls(bare.ctx, {
      designSize: { width: 960, height: 640 }, calls: [panel],
    }, drawables);
    assert.ok(bareRes.painted >= 1, 'panel-sprite part painted');
    assert.deepEqual(bare.calls.fills,
      [{ x: 0, y: 0, w: 960, h: 640, fillStyle: '#000000', globalAlpha: 1 }],
      'bare list emits exactly the default clear fillRect');
    assert.ok(bare.calls.draws.length >= 1, 'panel-sprite drawable drawn');

    // Overlay callers (web trace interleaving panels over the form tree)
    // opt out explicitly; each alias suppresses the clear.
    for (const opts of [{ clear: false }, { overlay: true }, { noClear: true }]) {
      const opted = mockCtx();
      const optedRes = rop5PaintTitleCalls(opted.ctx, {
        designSize: { width: 960, height: 640 }, calls: [panel],
      }, drawables, opts);
      assert.ok(optedRes.painted >= 1, `opts ${JSON.stringify(opts)} still paints the panel`);
      assert.equal(opted.calls.fills.length, 0, `opts ${JSON.stringify(opts)} suppresses the clear`);
      assert.ok(opted.calls.draws.length >= 1, 'panel drawable still drawn when clear suppressed');
    }

    // Full-frame live drawList (formId carried): native RCT clears first.
    const full = mockCtx();
    const fullRes = rop5PaintTitleCalls(full.ctx, {
      formId: 44, designSize: { width: 960, height: 640 }, calls: [panel],
    }, drawables);
    assert.ok(fullRes.painted >= 1);
    assert.deepEqual(full.calls.fills[0],
      { x: 0, y: 0, w: 960, h: 640, fillStyle: '#000000', globalAlpha: 1 },
      'full-frame list clears to opaque black first (native N000)');

    // An explicit 'clear' op paints itself in-loop (no double clear).
    const explicit = mockCtx();
    const explicitRes = rop5PaintTitleCalls(explicit.ctx, {
      designSize: { width: 960, height: 640 },
      calls: [{ kind: 'clear' }, panel],
    }, drawables);
    assert.ok(explicitRes.painted >= 1, 'panel still paints after the explicit clear op');
    assert.deepEqual(explicit.calls.fills,
      [{ x: 0, y: 0, w: 960, h: 640, fillStyle: '#000000', globalAlpha: 1 }],
      'explicit clear op emits one full-frame fill, no pre-clear double');
  });

  it('tagged assets: panel parts resolve via spriteSet priming + spriteImage(raw); Map fallback intact', () => {
    // Title set with appear data 2 (frame 0: raw images 0 and 1).
    const title = fakeSpriteSet(545, 5450, [[{ image: 0 }, { image: 1, dx: 100 }]], [
      [{ frame: 0 }], [{ frame: 0 }], [{ frame: 0 }],
    ]);
    const ctxForCall = {
      origin: { x: 0, y: 0 },
      menu: { b22c: 1, b22d: 0, b22e: 0 },
      introMeta: { bg: 470, title: 545, face: 472, partNum: 546, chNum: 547, kind: 1, summary: '요약' },
      spriteSets: new Map([[545, title]]),
      images: new Map([['5450/0', { w: 100, h: 40 }], ['5450/1', { w: 100, h: 40 }]]),
      rbbPressed: 0,
      completionRate: 0,
    };
    const call = rop5IntroPanelDrawCall(5, { x: 10, y: 20, w: 300, h: 60 }, ctxForCall);
    assert.deepEqual([call.set, call.index], [545, 2], 'appear-seed data 2 when the set carries it');
    assert.deepEqual(call.parts.map((p) => p.rawImageIdx), [0, 1], 'parts keep their raw image indices');

    // Tagged assets: spriteSet access primes spriteDatas[2].cuts[0], then
    // each part resolves through spriteImage(set, rawImageIdx).
    const accessed = [];
    const proxiedDatas = new Proxy(title.spriteDatas, {
      get(target, prop, receiver) {
        accessed.push(String(prop));
        return Reflect.get(target, prop, receiver);
      },
    });
    const tagged = {
      spriteSet(setNo) {
        assert.equal(setNo, 545);
        return { spriteDatas: proxiedDatas };
      },
      spriteImage(setNo, idx) {
        return { id: `tag${setNo}/${idx}`, w: 100, h: 40 };
      },
    };
    const viaAssets = mockCtx();
    const res = rop5PaintTitleCalls(viaAssets.ctx, {
      designSize: { width: 960, height: 640 }, calls: [call],
    }, new Map(), { assets: tagged });
    assert.equal(res.painted, 2, 'both tagged parts painted');
    assert.ok(accessed.includes('2'), 'spriteDatas[2] accessed to prime the tagged sprite context');
    assert.deepEqual(viaAssets.calls.draws.map((d) => d[0].id), ['tag545/0', 'tag545/1'],
      'drawImage receives the tagged sprite drawables, not Map images');

    // Without assets the drawables Map path is unchanged.
    const viaMap = mockCtx();
    const mapRes = rop5PaintTitleCalls(viaMap.ctx, {
      designSize: { width: 960, height: 640 }, calls: [call],
    }, new Map([['5450/0', { id: 'map0' }], ['5450/1', { id: 'map1' }]]));
    assert.equal(mapRes.painted, 2);
    assert.deepEqual(viaMap.calls.draws.map((d) => d[0].id), ['map0', 'map1'],
      'Map fallback drawables paint when no tagged assets are supplied');
  });

  it('Form 44 appear-seed fallbacks: face 472:1, chapter 512:1, partNum 976:0 empty, RBB 464:4 (b22d=0)', () => {
    const face = fakeSpriteSet(472, 4720, [[{ image: 0 }]], [[{ frame: 0 }], [{ frame: 0 }], [{ frame: 0 }]]);
    const chNum = fakeSpriteSet(512, 5120, [[{ image: 0 }]], [[{ frame: 0 }], [{ frame: 0 }]]);
    const partNum = fakeSpriteSet(976, 9760, [[]], [[{ frame: 0 }], [{ frame: 0 }]]);
    const rbb = fakeSpriteSet(464, 5060, [[{ image: 1 }]], Array.from({ length: 15 }, () => [{ frame: 0 }]));
    const ctx = {
      origin: { x: 0, y: 0 },
      menu: { b22c: 1, b22d: 0, b22e: 0 },
      introMeta: { bg: 72, title: 545, face: 472, partNum: 976, chNum: 512, kind: 1, summary: '요약' },
      spriteSets: new Map([[472, face], [512, chNum], [976, partNum], [464, rbb]]),
      images: new Map([
        ['4720/0', { w: 633, h: 768 }],
        ['5120/0', { w: 144, h: 116 }],
        ['5060/1', { w: 339, h: 101 }],
      ]),
      rbbPressed: 0,
      completionRate: 0,
    };
    const faceCall = rop5IntroPanelDrawCall(4, { x: 0, y: 0, w: 960, h: 640 }, ctx);
    assert.deepEqual([faceCall.set, faceCall.index], [472, 1], 'face appear-seed data 1 (native 472:1)');
    const chCall = rop5IntroPanelDrawCall(25, { x: 0, y: 0, w: 144, h: 116 }, ctx);
    assert.deepEqual([chCall.set, chCall.index], [512, 1], 'chapter numeral appear-seed data 1 (512:1)');
    const partCall = rop5IntroPanelDrawCall(21, { x: 0, y: 0, w: 187, h: 64 }, ctx);
    assert.deepEqual([partCall.set, partCall.index], [976, 0], 'part numeral appear-seed data 0');
    assert.equal(partCall.parts.length, 0, 'data 0 first cut is empty: no 976/1248 glyph at settled Ep1');
    const rbbCall = rop5IntroPanelDrawCall(78, { x: 621, y: 534, w: 339, h: 101 }, ctx);
    assert.deepEqual([rbbCall.set, rbbCall.index], [464, 4], 'RBB1 appear-seed data 4 when b22d===0 (464:4)');
  });

  it('background 72:0 at native 83% scale centred on both axes (-157, 1)', () => {
    const bg = fakeSpriteSet(72, 74, [
      [
        { image: 0 }, { image: 1, dx: 512 }, { image: 2, dx: 1024 },
        { image: 3, dy: 512 }, { image: 4, dx: 512, dy: 512 }, { image: 5, dx: 1024, dy: 512 },
      ],
    ], [[{ frame: 0 }]]);
    const ctx = {
      origin: { x: 0, y: 0 },
      menu: { b22c: 1, b22d: 0, b22e: 0 },
      introMeta: { bg: 72, title: 545, face: 472, partNum: 976, chNum: 512, kind: 1, summary: '요약' },
      spriteSets: new Map([[72, bg]]),
      images: new Map([
        ['74/0', { w: 512, h: 512 }], ['74/1', { w: 512, h: 512 }], ['74/2', { w: 512, h: 512 }],
        ['74/3', { w: 512, h: 256 }], ['74/4', { w: 512, h: 256 }], ['74/5', { w: 512, h: 256 }],
      ]),
      surface: { width: 960, height: 640 },
      rbbPressed: 0,
      completionRate: 0,
    };
    const call = rop5IntroPanelDrawCall(0, { x: 0, y: 0, w: 960, h: 640 }, ctx);
    assert.deepEqual([call.set, call.index], [72, 0]);
    assert.equal(call.scaleX, 0.83, '640/768 at integer percent');
    assert.deepEqual([call.x, call.y], [-157, 1], 'centred 1275x638 backdrop origin (425px tiles)');
    assert.deepEqual([call.bounds.w, call.bounds.h], [1536, 768]);
  });

  it('voice badge: regs 61/64 active; reg 64 text is slot1 #878787 centred at (61.5, 587)', () => {
    const regs = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 });
    assert.equal(regs.has(61), true, '464:58 voice badge sprite reg 61 active');
    assert.equal(regs.has(64), true, 'voice badge text reg 64 active');
    // Native panel/clip is {0, 571, 123, 32}; native N31 text box is
    // 123x24 with align 18, centred at (61, 587).
    const call = rop5IntroPanelDrawCall(64, { x: 0, y: 571, w: 123, h: 32 }, panelCtx());
    assert.equal(call.kind, 'panel-text');
    assert.deepEqual(
      {
        role: call.role, text: call.text, fontSize: call.fontSize,
        fill: call.fill, outline: call.outline, align: call.align, valign: call.valign,
      },
      {
        role: 'pnlVoiceBadgeText', text: '음성 적용중', fontSize: 20,
        fill: '#878787', outline: '#000000', align: 'center', valign: 'middle',
      },
      'native N31 text parameters (slot1, #878787 on black, centred)',
    );
    assert.deepEqual(call.rect, { x: 0, y: 575, w: 123, h: 24 },
      '123x24 text box centred in the 123x32 panel');
    assert.equal(call.rect.x + call.rect.w / 2, 61.5, 'horizontal centre matches native box[0]=61');
    assert.equal(call.rect.y + call.rect.h / 2, 587, 'vertical centre matches native box[1]=587');
    // An already-sized native text box passes through unchanged.
    const sized = rop5IntroPanelDrawCall(64, { x: 0, y: 575, w: 123, h: 24 }, panelCtx());
    assert.deepEqual(sized.rect, { x: 0, y: 575, w: 123, h: 24 });
  });
});

// ---------------------------------------------------------------------------
// tiled kind:'sprite' compositing
// ---------------------------------------------------------------------------

describe('w2 title paint compositing', () => {
  it('composites a tiled sprite call (split at y=433) at 1x offscreen, one blit', () => {
    const offDraws = [];
    const octx = {
      save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
      fillRect() {}, drawImage: (...a) => offDraws.push(a),
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
    };
    const off = { width: 0, height: 0, getContext: () => octx };
    const mainDraws = [];
    const ctx = {
      canvas: { width: 960, height: 640, ownerDocument: { createElement: () => off } },
      fillStyle: null,
      save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
      setTransform() {}, fillRect() {},
      drawImage: (...a) => mainDraws.push(a),
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
      measureText: (s) => ({ width: String(s).length * 10 }),
      fillText() {}, strokeText() {},
    };
    const part = (image, y, h) => ({ image, x: 0, y, imgW: 960, imgH: h, flip: 0, fx: freshRoP5Fx() });
    const list = {
      designSize: { width: 960, height: 640 },
      calls: [{ kind: 'sprite', set: 470, index: 0, parts: [part('470/0', 0, 433), part('470/1', 433, 207)] }],
    };
    const res = rop5PaintTitleCalls(ctx, list, new Map([['470/0', { id: 'a' }], ['470/1', { id: 'b' }]]));
    assert.equal(res.painted, 2);
    assert.deepEqual([off.width, off.height], [960, 640]);
    assert.equal(offDraws.length, 2);
    assert.equal(mainDraws.length, 1);
    assert.equal(mainDraws[0][0], off);
    assert.deepEqual(mainDraws[0].slice(1), [0, 0, 960, 640]);
  });
});
