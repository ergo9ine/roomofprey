// Wave 2 Job 1 (`w2-logo-title-intro`): native logo State 1, Form 53/54
// Kakao-vs-Guest branching, and Form 44 `intro-form.js` / `surface.js` parity.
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
import { rop5TitleVersionDrawCall } from '../../../src/packs/rop5/render/surface.js';
import { rop5IntroActiveRegs } from '../../../src/packs/rop5/ui/intro-meta.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiIntroForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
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
// Form 44 cfl-ui intro-form parity
// ---------------------------------------------------------------------------

function loadForm44() {
  return parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/gameui.png/1_43.bin'))),
    { formIndex: 43 },
  );
}

function introAssetsFromSets(sets, dimsBySet = {}) {
  return {
    spriteSet: (setNo) => sets.get(setNo) ?? null,
    spriteImage(setNo, imgIdx) {
      const dims = dimsBySet[setNo]?.[imgIdx] ?? dimsBySet[setNo]?.default ?? { w: 100, h: 40 };
      return { id: `spr${setNo}/${imgIdx}`, width: dims.w, height: dims.h };
    },
    imageAt: () => null,
  };
}

function drawIntroOps(opts, sets, dimsBySet = {}) {
  const form44 = loadForm44();
  const adapter = createCflUiIntroForm(form44, { surface: { width: 960, height: 640 }, ...opts });
  const { ctx, calls } = mockCtx();
  const ops = [];
  drawCflUiForm(ctx, adapter.form, introAssetsFromSets(sets, dimsBySet), { traceSink: (op) => ops.push(op) });
  return { adapter, ctx, calls, ops };
}

describe('w2 Form 44 panel parity', () => {
  it('reg 5 chapter title uses SET_545 data 1 (opaque white) when settled and data 2 at startup', () => {
    const title = fakeSpriteSet(545, 5450, [[{ image: 0 }], [{ image: 1 }], [{ image: 1 }]], [
      [{ frame: 0 }], [{ frame: 1 }], [{ frame: 2 }],
    ]);
    const rest = drawIntroOps({ phase: 'rest', titleSetNo: 545 }, new Map([[545, title]]));
    const restTitle = rest.ops.find((op) => op.kind === 'sprite' && op.panel === 'pnlChapterTitle');
    assert.ok(restTitle, 'rest chapter title op emitted');
    assert.deepEqual([restTitle.setNo, restTitle.dataIdx], [545, 1]);

    const startup = drawIntroOps({ animatePanels: false, titleSetNo: 545 }, new Map([[545, title]]));
    const startupTitle = startup.ops.find((op) => op.kind === 'sprite' && op.panel === 'pnlChapterTitle');
    assert.deepEqual([startupTitle.setNo, startupTitle.dataIdx], [545, 2], 'appear-seed data 2 at startup');
  });

  it('reg 4 face uses center-y at 1:1 (472:0 unscaled, drawY -64 on 640px)', () => {
    const face = fakeSpriteSet(472, 4720, [[{ image: 0 }]], [[{ frame: 0 }]]);
    const { ops } = drawIntroOps(
      { phase: 'rest', faceSetNo: 472 },
      new Map([[472, face]]),
      { 472: { 0: { w: 633, h: 768 } } },
    );
    const faceOp = ops.find((op) => op.kind === 'sprite' && op.panel === 'pnlCharcterFace');
    assert.ok(faceOp, 'portrait op emitted');
    assert.deepEqual([faceOp.setNo, faceOp.dataIdx, faceOp.x, faceOp.y, faceOp.h], [472, 0, 0, -64, 768]);
  });

  it('reg 38 completion text matches native EFont set 1 (20px white on black, centred)', () => {
    const zero = drawIntroOps({ animatePanels: false, completionPct: 0 }, new Map());
    const op0 = zero.ops.find((op) => op.kind === 'text' && op.panel === 'pnlComlateRateText');
    assert.ok(op0);
    assert.deepEqual(
      { text: op0.text, fontSize: op0.fontSize, fill: op0.fill, outlineColor: op0.outlineColor, align: op0.align },
      { text: '0%', fontSize: 20, fill: '#ffffff', outlineColor: '#000000', align: 'center' },
    );
    const pct38 = drawIntroOps({ animatePanels: false, completionPct: 38 }, new Map());
    assert.equal(pct38.ops.find((op) => op.kind === 'text' && op.panel === 'pnlComlateRateText')?.text, '38%');
  });

  it('Form 44 keeps the native 464:25 badge and 0% text for every probe rate', () => {
    const form = loadForm44();
    assert.equal(form.formId, 44);
    const badge = form.regOrder[35];
    assert.deepEqual([badge.tail.spriteSetId, badge.tail.spriteIndex], [464, 25],
      'reg 35 is 464:25 in the native form blob');
    for (const probe of [{ completionRate: 0 }, { completionRate: 12 }, { completionRate: 42 }, {}]) {
      const regs = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 }, probe);
      assert.equal(regs.has(35), true, `probe ${JSON.stringify(probe)}: native 464:25 badge kept`);
      assert.equal(regs.has(38), true, `probe ${JSON.stringify(probe)}: native 0% text kept`);
    }
    const { ops } = drawIntroOps({ animatePanels: false, completionPct: 0 }, new Map());
    const comp = ops.find((op) => op.kind === 'text' && op.panel === 'pnlComlateRateText');
    assert.equal(comp.text, '0%');
    assert.equal(comp.fill, '#ffffff');
    assert.equal(comp.outlineColor, '#000000');
    assert.equal(comp.fontSize, 20);
  });

  it('paints native #b8b8b8 summary, 0% badge, and pnlFadeOut black overlay', () => {
    const abgrToCss = (word) => `#${[word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff]
      .map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    assert.equal(abgrToCss(0xff004576), '#764500', 'ELF ABGR 0xff004576 is R=76 G=45 B=00');
    assert.equal(abgrToCss(0xff00b4ff), '#ffb400', 'ELF ABGR 0xff00b4ff is the MapName gold');

    const { calls, ops } = drawIntroOps({
      animatePanels: false,
      summaryText: '요약',
      completionPct: 0,
      fadeOutAlpha: 54,
    }, new Map());
    const summaryOp = ops.find((op) => op.kind === 'text' && op.panel === 'pnlSummaryText_MainEP');
    const badgeOp = ops.find((op) => op.kind === 'text' && op.panel === 'pnlComlateRateText');
    const fadeOp = ops.find((op) => op.kind === 'rect' && op.panel === 'pnlFadeOut');
    assert.deepEqual([summaryOp.fill, summaryOp.outlineColor], ['#b8b8b8', '#000000']);
    assert.deepEqual([badgeOp.text, badgeOp.fontSize], ['0%', 20]);
    assert.deepEqual([fadeOp.color, fadeOp.alpha], ['#000000', Math.round(0.54 * 255)]);

    const summaryFill = calls.texts.find((t) => t.kind === 'fill' && t.text === '요약');
    assert.ok(summaryFill, 'summary text painted');
    assert.equal(summaryFill.fillStyle, '#b8b8b8', 'native summary grey');

    const badgeFill = calls.texts.find((t) => t.kind === 'fill' && t.text === '0%');
    assert.ok(badgeFill, '0% completion badge painted');
    assert.equal(badgeFill.fillStyle, '#ffffff');

    const fadeFill = calls.fills.find((f) => f.x === 0 && f.y === 0 && f.w === 960 && f.h === 640 && f.globalAlpha === 0.54);
    assert.ok(fadeFill, 'pnlFadeOut full-screen rect painted at 0.54 globalAlpha');
    assert.equal(fadeFill.fillStyle, '#000000');
  });

  it('active regs always include reg 35 (464:25) and reg 38; completion never hides them', () => {
    const atZero = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 });
    assert.equal(atZero.has(35), true, 'native badge stays on at 0%');
    assert.equal(atZero.has(38), true, 'native 0% text stays on');
    const kind3 = rop5IntroActiveRegs({ b22c: 3, b22d: 0 }, { kind: 3 });
    assert.equal(kind3.has(35), false, 'kind 3 uses its own badge bank, not the kind-1 g6 rest');
    assert.equal(kind3.has(38), false);
  });

  it('startUp stores probe.completionRate (default 0) and feeds active regs', () => {
    const run = (probe) => {
      const preloaded = [];
      const rt = {
        tables: { sheets: {} },
        introMeta: { bg: 470, title: 545, face: 472, partNum: 546, chNum: 547, kind: 1, summary: '요약' },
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

    assert.equal(rop5IntroActiveRegs({ b22d: 0 }, { kind: 2 }).has(10), true);
    assert.equal(rop5IntroActiveRegs({ b22d: 0 }, { kind: 2 }).has(13), true);
    assert.equal(rop5IntroActiveRegs({ b22d: 0 }, { kind: 3 }).has(13), true);
    assert.equal(rop5IntroActiveRegs({ b22d: 0 }, { kind: 1 }).has(6), true);
    assert.equal(rop5IntroActiveRegs(null, null).has(9), true, 'no menu/meta defaults to MainEP');
  });

  it('version call paints native 1.0.0 (DrawTitleGameVer), SET_39 preserved only when meaningful', () => {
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

    const fromNull = rop5TitleVersionDrawCall(23, rect, null);
    assert.equal(fromNull.text, '1.0.0', 'missing tables format the app version, not v 20');
    assert.deepEqual(
      [fromNull.fill, fromNull.outline, fromNull.fontSlot, fromNull.align],
      ['#adbdb2', '#edefee', 1, 'center'],
    );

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
    assert.equal(rop5TitleVersionDrawCall(23, rect, set39Tables('빌드 ', '7')).text, '빌드 7');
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

  it('Form 44 appear-seed fallbacks: face 472:1, chapter 512:1, partNum 976:0 empty, RBB 464:4 (b22d=0)', () => {
    const face = fakeSpriteSet(472, 4720, [[{ image: 0 }]], [[{ frame: 0 }], [{ frame: 0 }], [{ frame: 0 }]]);
    const chNum = fakeSpriteSet(512, 5120, [[{ image: 0 }]], [[{ frame: 0 }], [{ frame: 0 }]]);
    const partNum = fakeSpriteSet(976, 9760, [[]], [[{ frame: 0 }], [{ frame: 0 }]]);
    const rbb = fakeSpriteSet(464, 5060, [[{ image: 1 }]], Array.from({ length: 64 }, () => [{ frame: 0 }]));
    const { ops } = drawIntroOps({
      animatePanels: false,
      menu: { b22c: 1, b22d: 0, b22e: 0 },
      introMeta: { bg: 72, title: 545, face: 472, partNum: 976, chNum: 512, kind: 1, summary: '요약' },
    }, new Map([[472, face], [512, chNum], [976, partNum], [464, rbb]]), {
      472: { 0: { w: 633, h: 768 } },
      512: { 0: { w: 144, h: 116 } },
      464: { 1: { w: 339, h: 101 } },
    });
    const faceOp = ops.find((op) => op.kind === 'sprite' && op.panel === 'pnlCharcterFace');
    assert.deepEqual([faceOp.setNo, faceOp.dataIdx], [472, 1], 'face appear-seed data 1 (native 472:1)');
    const chOp = ops.find((op) => op.kind === 'sprite' && op.panel === 'pnlChapterNumber');
    assert.deepEqual([chOp.setNo, chOp.dataIdx], [512, 1], 'chapter numeral appear-seed data 1 (512:1)');
    assert.equal(ops.some((op) => op.kind === 'sprite' && op.panel === 'pnlPartNumber'), false,
      'data 0 first cut is empty: no 976 glyph at settled Ep1 startup');
    const rbbOp = ops.find((op) => op.kind === 'sprite' && op.panel === 'RightBottomBtn1');
    assert.deepEqual([rbbOp.setNo, rbbOp.dataIdx], [464, 4], 'RBB1 appear-seed data 4 when b22d===0 (464:4)');
  });

  it('background 72:0 at native 83% scale centred on both axes (-157, 1)', () => {
    const bg = fakeSpriteSet(72, 74, [
      [
        { image: 0 }, { image: 1, dx: 512 }, { image: 2, dx: 1024 },
        { image: 3, dy: 512 }, { image: 4, dx: 512, dy: 512 }, { image: 5, dx: 1024, dy: 512 },
      ],
    ], [[{ frame: 0 }]]);
    const { ops } = drawIntroOps({ animatePanels: false, bgSetNo: 72 }, new Map([[72, bg]]), {
      72: {
        0: { w: 512, h: 512 }, 1: { w: 512, h: 512 }, 2: { w: 512, h: 512 },
        3: { w: 512, h: 256 }, 4: { w: 512, h: 256 }, 5: { w: 512, h: 256 },
      },
    });
    const bgOps = ops.filter((op) => op.kind === 'sprite' && op.panel === 'pnlBGLayer');
    assert.equal(bgOps.length, 6, 'all 6 panoramic BG tiles emitted');
    assert.deepEqual([bgOps[0].setNo, bgOps[0].dataIdx, bgOps[0].x, bgOps[0].y, bgOps[0].w], [72, 0, -157, 1, 425]);
  });

  it('voice badge: regs 61/64 active; reg 64 text is slot1 #878787 centred at (61, 587)', () => {
    const regs = rop5IntroActiveRegs({ b22c: 1, b22d: 0 }, { kind: 1 });
    assert.equal(regs.has(61), true, '464:58 voice badge sprite reg 61 active');
    assert.equal(regs.has(64), true, 'voice badge text reg 64 active');
    const { ops } = drawIntroOps({ animatePanels: false }, new Map());
    const voiceOp = ops.find((op) => op.kind === 'text' && op.panel === 'VoiceStatusText');
    assert.ok(voiceOp);
    assert.deepEqual(
      {
        text: voiceOp.text, fontSize: voiceOp.fontSize, fill: voiceOp.fill,
        outlineColor: voiceOp.outlineColor, align: voiceOp.align, anchorX: voiceOp.anchorX,
      },
      {
        text: '음성 적용중', fontSize: 20, fill: '#878787',
        outlineColor: '#000000', align: 'center', anchorX: 61,
      },
    );
    assert.equal(voiceOp.y + voiceOp.h / 2, 587, 'vertical centre matches native box[1]=587');
  });
});
