// Anti-hack parity regressions: genuine engine invariants driven through
// the real production painters/router (no static-proxy shortcuts).
// - Blend modes: sprite data blends + link Photoshop blends composite
//   through `paintRoP5Scene`; flashback/negative are scene screen-fx ops.
// - HUD MenuBut pressed clip + inquiry `pnlQuestBut` rect / 201:16 timing.
// - Router multi-tick closes (Route 8, GameMenu 20, Extra 9, Collection
//   tab 10) over the real parsed forms/tables.
// - Collection Form 56 leave: only the 2 top visible unlocked notes of
//   the selected character are marked read.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  collectMissedInputs, compareTraces, parseCliArgs, runCli,
} from '../../../tools/diff-harness/rop5_ui_diff.mjs';

import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { rop5RouterForms } from '../../../src/packs/rop5/host/boot.js';
import {
  ROP5_BLEND_MODES,
  ROP5_LINKFLAG_BLEND,
  ROP5_PS_BLEND_MODES,
  rop5VividLightChannel,
} from '../../../src/packs/rop5/render/sprite.js';
import { paintRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import { roP5HudMenuButFx } from '../../../src/packs/rop5/ui/hud.js';
import {
  createRoP5Inquiry,
  roP5InquiryTick,
  ROP5_INQUIRY_NATIVE,
  ROP5_INQUIRY_NATIVE_RECTS,
} from '../../../src/packs/rop5/ui/inquiry.js';
import {
  buildRoP5CollectionState,
  ROP5_COLLECTION_CATEGORY,
  ROP5_EXTRA_CLOSE_TICKS,
} from '../../../src/packs/rop5/ui/screens.js';
import {
  createRoP5FormRouter,
  ROP5_COLLECTION_TAB_CLOSE_TICKS,
  ROP5_GAMEMENU_CLOSE_TICKS,
  ROP5_ROUTE_CLOSE_TICKS,
} from '../../../src/packs/rop5/ui/router.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });

/** Recording 2D context: captures composite/alpha at each paint call. */
function recordingCtx() {
  const draws = [];
  const fills = [];
  const stack = [];
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
    save() {
      stack.push({
        globalAlpha: this.globalAlpha,
        globalCompositeOperation: this.globalCompositeOperation,
        filter: this.filter,
      });
    },
    restore() {
      const prev = stack.pop();
      if (!prev) return;
      this.globalAlpha = prev.globalAlpha;
      this.globalCompositeOperation = prev.globalCompositeOperation;
      this.filter = prev.filter;
    },
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    beginPath: () => {},
    rect: () => {},
    clip: () => {},
    fillRect(x, y, w, h) {
      fills.push({
        x, y, w, h,
        style: this.fillStyle,
        alpha: this.globalAlpha,
        composite: this.globalCompositeOperation,
      });
    },
    drawImage(...args) {
      draws.push({
        args,
        alpha: this.globalAlpha,
        composite: this.globalCompositeOperation,
      });
    },
    fillText: () => {},
    strokeText: () => {},
    measureText: (text) => ({ width: String(text).length * 8 }),
    // Pixel readback surface for the vivid-light composite: identity CTM,
    // destination pixels preset via `ctx._dstData` (RGBA, row-major).
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    setTransform: () => {},
    transform: () => {},
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      if (ctx._dstData) data.set(ctx._dstData.subarray(0, data.length));
      return { data, width: w, height: h };
    },
    putImageData(img, dx, dy) {
      draws.push({ args: ['putImageData', img, dx, dy], alpha: ctx.globalAlpha, composite: ctx.globalCompositeOperation });
    },
  };
  return { ctx, draws, fills };
}

/** Scratch-canvas mock: records the part render, serves source pixels. */
function mockScratchCanvasClass(srcRgba) {
  class MockScratchCtx {
    constructor() {
      this.globalAlpha = 1;
      this.globalCompositeOperation = 'source-over';
      this.filter = 'none';
      this.drawn = [];
      this.put = null;
    }
    setTransform() {}
    transform() {}
    translate() {}
    scale() {}
    rotate() {}
    save() {}
    restore() {}
    clearRect() {}
    fillRect() {}
    drawImage(...args) { this.drawn.push(args); }
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < data.length; i += 4) data.set(srcRgba, i);
      return { data, width: w, height: h };
    }
    createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }
    putImageData(img, dx, dy) { this.put = { img, dx, dy }; }
  }
  return class MockScratchCanvas {
    constructor(w, h) { this.width = w; this.height = h; this.ctx = new MockScratchCtx(); }
    getContext() { return this.ctx; }
  };
}

function spriteAssets({ datas, links = [{ flags: 0 }] }) {
  const parsed = {
    frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
    links,
    spriteDatas: datas,
    datas,
  };
  return {
    spriteSet: () => parsed,
    spriteImage: (setNo, idx) => ({ setNo, idx, w: 8, h: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    measure: () => 8,
  };
}

function spriteAssetsWithParts(parts, { datas, links = [{ flags: 0 }] }) {
  const parsed = {
    frames: [{ parts, linkIdx: 0 }],
    links,
    spriteDatas: datas,
    datas,
  };
  return {
    spriteSet: () => parsed,
    spriteImage: (setNo, idx) => ({ setNo, idx, w: 8, h: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    measure: () => 8,
  };
}

function paintOneSprite(op, assets) {
  const rec = recordingCtx();
  const painted = paintRoP5Scene(rec.ctx, { ops: [op], viewW: 960, viewH: 640 }, assets);
  return { ...rec, painted };
}

/* ---------------- blend modes: data + link compositing ---------------- */

test('anti-hack: blend selector tables name the implemented modes', () => {
  assert.deepEqual({ ...ROP5_BLEND_MODES }, {
    0: 'multiply', 1: 'lighter', 2: 'screen', 3: 'color-dodge', 4: 'hard-light',
  });
  assert.deepEqual({ ...ROP5_PS_BLEND_MODES }, {
    5: 'color-burn', 6: 'overlay', 7: 'vivid-light',
  });
});

test('anti-hack: sprite data blends composite screen/multiply/color-dodge/lighter', () => {
  // `unknown1` bits ((v>>>2)&7)-1 index [screen, multiply, color-dodge, lighter].
  const cases = [
    ['screen', 1 << 2],
    ['multiply', 2 << 2],
    ['color-dodge', 3 << 2],
    ['lighter', 4 << 2], // Canvas2D additive (linear-dodge) composite
  ];
  for (const [composite, unknown1] of cases) {
    const assets = spriteAssets({
      datas: [{ unknown1, cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }],
    });
    const op = {
      kind: 'sprite', stage: 'uiOverlay', x: 10, y: 20,
      sprite: { setNo: 999, dataIdx: 0, cutIdx: 0 },
    };
    const { draws, painted } = paintOneSprite(op, assets);
    assert.ok(painted > 0, `${composite}: sprite painted`);
    assert.equal(draws.length, 1, `${composite}: exactly one blit`);
    assert.equal(draws[0].composite, composite, `${composite}: blit composite`);
    assert.equal(draws[0].alpha, 1, `${composite}: data blend alpha 100`);
  }
});

test('anti-hack: link blend selectors 0..6 composite through the PS map', () => {
  const expected = [
    'multiply', 'lighter', 'screen', 'color-dodge',
    'hard-light', 'color-burn', 'overlay',
  ];
  for (let selector = 0; selector <= 6; selector += 1) {
    const links = [
      { flags: 0 },
      { flags: ROP5_LINKFLAG_BLEND, selector, amount: 100, index: 1 },
    ];
    const assets = spriteAssets({
      datas: [{ unknown1: 0, cuts: [{ frame: 0, dx: 0, dy: 0, link: 1 }] }],
      links,
    });
    const op = {
      kind: 'sprite', stage: 'uiOverlay', x: 0, y: 0,
      sprite: { setNo: 999, dataIdx: 0, cutIdx: 0 },
    };
    const { draws, painted } = paintOneSprite(op, assets);
    assert.ok(painted > 0, `selector ${selector}: sprite painted`);
    assert.equal(draws.length, 1, `selector ${selector}: exactly one blit`);
    assert.equal(draws[0].composite, expected[selector], `selector ${selector} composite`);
  }
});

test('anti-hack: vivid-light (selector 7) blends per-pixel, never hard-light', () => {
  const links = [
    { flags: 0 },
    { flags: ROP5_LINKFLAG_BLEND, selector: 7, amount: 100, index: 1 },
  ];
  const assets = spriteAssets({
    datas: [{ unknown1: 0, cuts: [{ frame: 0, dx: 0, dy: 0, link: 1 }] }],
    links,
  });
  const op = {
    kind: 'sprite', stage: 'uiOverlay', x: 0, y: 0,
    sprite: { setNo: 999, dataIdx: 0, cutIdx: 0 },
  };
  const rec = recordingCtx();
  const dst = [200, 30, 90, 255];
  const src = [16, 128, 240, 255];
  rec.ctx._dstData = new Uint8ClampedArray(8 * 8 * 4);
  for (let i = 0; i < rec.ctx._dstData.length; i += 4) rec.ctx._dstData.set(dst, i);
  const prev = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = mockScratchCanvasClass(src);
  let painted = 0;
  try {
    painted = paintRoP5Scene(rec.ctx, { ops: [op], viewW: 960, viewH: 640 }, assets);
  } finally {
    globalThis.OffscreenCanvas = prev;
  }
  assert.ok(painted > 0, 'selector 7: sprite painted');
  assert.equal(rec.draws.length, 1, 'selector 7: exactly one write-back blit');
  assert.equal(rec.draws[0].composite, 'copy', 'selector 7: blended write-back, not a native composite');
  assert.ok(!rec.draws.some((d) => d.composite === 'hard-light'), 'no hard-light fallback');
  const scratch = rec.draws[0].args[0];
  assert.equal(scratch.ctx.drawn.length, 1, 'part rendered once to scratch');
  assert.deepEqual(scratch.ctx.drawn[0].slice(1), [0, 0, 8, 8], 'scratch render at the part rect');
  assert.ok(scratch.ctx.put, 'blended pixels written to scratch');
  const blended = scratch.ctx.put.img.data;
  const expectedPx = dst.map((d, c) => (c < 3
    ? Math.round(255 * rop5VividLightChannel(dst[c] / 255, src[c] / 255))
    : 255));
  for (let i = 0; i < blended.length; i += 4) {
    assert.deepEqual([...blended.subarray(i, i + 4)], expectedPx, `vivid pixel ${i / 4}`);
  }
});

test('anti-hack: vivid-light channel math is the real per-channel blend', () => {
  // s<=0.5: 1-(1-b)/(2s); s>0.5: b/(2(1-s)), clamped to [0,1].
  assert.equal(rop5VividLightChannel(0.5, 0.25), 0);
  assert.equal(rop5VividLightChannel(0.2, 0.75), 0.4);
  assert.equal(rop5VividLightChannel(0, 0), 0);
  assert.equal(rop5VividLightChannel(1, 1), 1);
});

test('anti-hack: flashback and negative screen-fx paint their native rects', () => {
  const paintFx = (op) => {
    const rec = recordingCtx();
    const painted = paintRoP5Scene(rec.ctx, { ops: [op], viewW: 960, viewH: 640 }, null);
    return { ...rec, painted };
  };
  // flashback entering: 3x overlay white + 1x source-over white at val/255.
  const entering = paintFx({
    kind: 'screenfx-overlay', mode: 'flashback', fx: { state: 'in', val: 128 },
  });
  assert.equal(entering.painted, 1);
  assert.deepEqual(entering.fills.map((f) => f.composite),
    ['overlay', 'overlay', 'overlay', 'source-over']);
  assert.ok(entering.fills.every((f) => f.w === 960 && f.h === 640 && f.style === '#ffffff'));
  assert.ok(entering.fills.every((f) => Math.abs(f.alpha - 128 / 255) < 1e-9));
  // flashback hold: only the source-over rect at full alpha.
  const hold = paintFx({
    kind: 'screenfx-overlay', mode: 'flashback', fx: { state: 'hold' },
  });
  assert.deepEqual(hold.fills.map((f) => f.composite), ['source-over']);
  assert.equal(hold.fills[0].alpha, 1);
  // negative hold: one difference white rect at full alpha; val lane at 64/255.
  const negative = paintFx({
    kind: 'screenfx-overlay', mode: 'negative', fx: { state: 'hold' },
  });
  assert.deepEqual(negative.fills.map((f) => [f.composite, f.alpha]),
    [['difference', 1]]);
  const negativeFade = paintFx({
    kind: 'screenfx-overlay', mode: 'negative', fx: { state: 'in', val: 64 },
  });
  assert.equal(negativeFade.fills[0].composite, 'difference');
  assert.ok(Math.abs(negativeFade.fills[0].alpha - 64 / 255) < 1e-9);
});

test('anti-hack: alpha 0 parts invoke onZeroAlphaPart once, issue no drawImage for them, and are never lifted to epsilon alpha', () => {
  const runScene = (op, assets) => {
    const rec = recordingCtx();
    const zeroCalls = [];
    rec.ctx.onZeroAlphaPart = (part, drawable) => { zeroCalls.push({ part, drawable }); };
    const painted = paintRoP5Scene(rec.ctx, { ops: [op], viewW: 960, viewH: 640 }, assets);
    return { ...rec, painted, zeroCalls };
  };
  const baseOp = {
    kind: 'sprite', stage: 'uiOverlay', x: 10, y: 20,
    sprite: { setNo: 999, dataIdx: 0, cutIdx: 0 },
  };

  // Single zero-alpha part via a cut link whose amount is 0.
  const viaLink = runScene(baseOp, spriteAssets({
    datas: [{ unknown1: 0, cuts: [{ frame: 0, dx: 0, dy: 0, link: 1 }] }],
    links: [{ flags: 0 }, { flags: 0, amount: 0, index: 1 }],
  }));
  assert.equal(viaLink.zeroCalls.length, 1,
    `link alpha 0: onZeroAlphaPart must fire exactly once (got ${viaLink.zeroCalls.length})`);
  assert.equal(viaLink.zeroCalls[0].part.fx.alpha, 0,
    `link alpha 0: callback part alpha must stay 0 (got ${viaLink.zeroCalls[0].part.fx.alpha})`);
  assert.equal(viaLink.zeroCalls[0].drawable.idx, 0,
    'link alpha 0: callback must receive the part drawable');
  assert.equal(viaLink.draws.length, 0,
    `link alpha 0: zero drawImage calls expected (got ${viaLink.draws.length})`);
  assert.equal(viaLink.painted, 0,
    `link alpha 0: paintRoP5Scene must return 0 painted parts (got ${viaLink.painted})`);

  // Single zero-alpha part via op.alpha = 0.
  const viaOp = runScene({ ...baseOp, alpha: 0 }, spriteAssets({
    datas: [{ unknown1: 0, cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }],
  }));
  assert.equal(viaOp.zeroCalls.length, 1,
    `op alpha 0: onZeroAlphaPart must fire exactly once (got ${viaOp.zeroCalls.length})`);
  assert.equal(viaOp.zeroCalls[0].part.fx.alpha, 0,
    `op alpha 0: callback part alpha must stay 0 (got ${viaOp.zeroCalls[0].part.fx.alpha})`);
  assert.equal(viaOp.zeroCalls[0].drawable.idx, 0,
    'op alpha 0: callback must receive the part drawable');
  assert.equal(viaOp.draws.length, 0,
    `op alpha 0: zero drawImage calls expected (got ${viaOp.draws.length})`);
  assert.equal(viaOp.painted, 0,
    `op alpha 0: paintRoP5Scene must return 0 painted parts (got ${viaOp.painted})`);

  // Mixed frame: one alpha 0 part + one alpha 100 part in the same frame.
  const mixed = runScene(baseOp, spriteAssetsWithParts(
    [
      { image: 0, dx: 0, dy: 0, link: 1, flip: 0 },
      { image: 1, dx: 8, dy: 0, link: 0, flip: 0 },
    ],
    {
      datas: [{ unknown1: 0, cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }],
      links: [{ flags: 0 }, { flags: 0, amount: 0, index: 1 }],
    },
  ));
  assert.equal(mixed.zeroCalls.length, 1,
    `mixed: onZeroAlphaPart must fire exactly once for the zero part (got ${mixed.zeroCalls.length})`);
  assert.equal(mixed.zeroCalls[0].part.image, 0,
    `mixed: callback must name the zero-alpha part image 0 (got ${mixed.zeroCalls[0].part.image})`);
  assert.equal(mixed.zeroCalls[0].part.fx.alpha, 0,
    `mixed: callback part alpha must stay 0 (got ${mixed.zeroCalls[0].part.fx.alpha})`);
  assert.equal(mixed.zeroCalls[0].drawable.idx, 0,
    'mixed: callback must receive the zero part drawable');
  assert.equal(mixed.draws.length, 1,
    `mixed: exactly one drawImage for the visible part (got ${mixed.draws.length})`);
  assert.equal(mixed.draws[0].args[0].idx, 1,
    'mixed: the single blit must be the visible part (image 1)');
  assert.equal(mixed.painted, 1,
    `mixed: paintRoP5Scene must return 1 painted part (got ${mixed.painted})`);
  assert.ok(mixed.zeroCalls.every((c) => c.part.fx.alpha !== 0.01),
    'mixed: zero-alpha part must never be lifted to epsilon alpha');
  assert.ok(mixed.draws.every((d) => d.alpha !== 0.01),
    'mixed: no blit may carry epsilon alpha');
});

/* ---------------- HUD pressed clip + pnlQuestBut / 201:16 ---------------- */

test('anti-hack: HUD MenuBut pressed fx carries the native panel clip', () => {
  assert.deepEqual(roP5HudMenuButFx('pressed'), {
    kind: 'sprite', stage: 'uiOverlay', role: 'hud-menubut', x: 851, y: 0,
    sprite: { setNo: 231, dataIdx: 3, cutIdx: 0 },
    clip: { x: 851, y: 0, w: 109, h: 110 },
  });
});

test('anti-hack: pnlQuestBut seed rect and the 12-tick 201:16 quest-out gate', () => {
  assert.deepEqual({ ...ROP5_INQUIRY_NATIVE_RECTS.pnlQuestBut }, { x: 350, y: 356, w: 261, h: 108 });
  assert.equal(ROP5_INQUIRY_NATIVE.questOutDataIdx, 16);
  assert.equal(ROP5_INQUIRY_NATIVE.questOutTicks, 12);
  // Live 201:16 (12 duration-0 cuts) holds quest-out for 12 ticks, then
  // the [0x164] end enters the confirm state (@0x17f78a).
  const datas201 = [];
  datas201[16] = { cuts: Array.from({ length: 12 }, () => ({ duration: 0 })) };
  const env = {
    assets: {
      spriteSet: (setNo) => (setNo === 201 ? { spriteDatas: datas201, datas: datas201 } : null),
    },
  };
  let view = {
    ...createRoP5Inquiry({}), stage: 'answer', mot: 'quest-out', motFrame: 0, motFresh: false,
  };
  for (let i = 0; i < 11; i += 1) view = roP5InquiryTick(view, env);
  assert.equal(view.stage, 'answer', 'still playing 201:16 at tick 11');
  assert.equal(view.mot, 'quest-out');
  view = roP5InquiryTick(view, env);
  assert.equal(view.stage, 'confirm', '201:16 ends on tick 12 into confirm');
  assert.ok(view.fx.some((e) => e.type === 'popup' && e.popupType === 2));
});

/* ---------------- router multi-tick closes over real forms ---------------- */

let realCache = null;
async function loadReal() {
  if (!realCache) {
    const readAsset = async (rel) => new Uint8Array(
      fs.readFileSync(path.join(ROOT, 'public', 'assets5', rel)),
    );
    const tables = parseRoP5Tables(
      new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/xlsx.png/container.bin'))),
    );
    const forms = await rop5RouterForms(readAsset);
    realCache = { tables, forms };
  }
  return realCache;
}

function tapPanel(router, screen, panel) {
  const row = (router.rowsOf(screen) ?? []).find((r) => r.panel === panel);
  assert.ok(row, `${screen}/${panel} row exists`);
  const x = row.rect.x + 2;
  const y = row.rect.y + 2;
  router.press(x, y);
  return router.release(x, y);
}

function ticks(router, n) {
  for (let i = 0; i < n; i += 1) router.tick();
}

test('anti-hack: GameMenu Cancel close takes the genuine 20 ticks', async () => {
  const { forms } = await loadReal();
  assert.equal(ROP5_GAMEMENU_CLOSE_TICKS, 20);
  const router = createRoP5FormRouter({ forms, surface: SURFACE });
  router.open('gameMenu');
  tapPanel(router, 'gameMenu', 'CancelBut');
  ticks(router, ROP5_GAMEMENU_CLOSE_TICKS - 1);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu'], 'still closing at tick 19');
  router.tick();
  assert.deepEqual(router.stackOf(), [], 'SetDead on tick 20');
  assert.ok(router.logOf().some((e) => e.fx === 'game-menu-dead'));
});

test('anti-hack: Route OptionBtn close takes the genuine 8 ticks', async () => {
  const { forms } = await loadReal();
  assert.equal(ROP5_ROUTE_CLOSE_TICKS, 8);
  const saves = [];
  const router = createRoP5FormRouter({
    forms, surface: SURFACE, save: (info) => { saves.push(info); return { saved: true }; },
  });
  router.showPage('route', ['OptionBtn']);
  router.open('route');
  tapPanel(router, 'route', 'OptionBtn');
  ticks(router, ROP5_ROUTE_CLOSE_TICKS - 1);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'still closing at tick 7');
  router.tick();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['options'], 'options opens on tick 8');
  assert.deepEqual(saves, [{ saveType: 4, via: 'router case 1 @0x16009e (SaveDataType(4))' }]);
});

test('anti-hack: Extra hub close takes the genuine 9 ticks', async () => {
  const { forms, tables } = await loadReal();
  assert.equal(ROP5_EXTRA_CLOSE_TICKS, 9);
  const router = createRoP5FormRouter({ forms, tables, surface: SURFACE });
  assert.equal(router.open('extra', { origin: 'route' }).opened, true);
  assert.equal(router.vmViewOf('extra').hub, true);
  tapPanel(router, 'extra', 'EndingBtn');
  ticks(router, ROP5_EXTRA_CLOSE_TICKS - 1);
  assert.equal(router.vmViewOf('extra').hub, true, 'hub still closing at tick 8');
  router.tick();
  assert.equal(router.vmViewOf('extra').hub, false, 'Ending sub-form opens on tick 9');
  assert.equal(router.vmViewOf('extra').formId, 49);
});

test('anti-hack: Collection tab switch takes the genuine 10 ticks', async () => {
  const { forms, tables } = await loadReal();
  assert.equal(ROP5_COLLECTION_TAB_CLOSE_TICKS, 10);
  const collection = buildRoP5CollectionState(tables, null);
  const router = createRoP5FormRouter({ forms, tables, surface: SURFACE, collection });
  assert.equal(router.open('collection', { origin: 'route' }).opened, true);
  assert.equal(router.collectionViewOf().tab, 'intro');
  tapPanel(router, 'collection', 'CategoryTab_0');
  ticks(router, ROP5_COLLECTION_TAB_CLOSE_TICKS - 1);
  assert.equal(router.collectionViewOf().tab, 'intro', 'still on intro at tick 9');
  router.tick();
  assert.equal(router.collectionViewOf().tab, 'character', 'character tab commits on tick 10');
  assert.equal(router.collectionViewOf().formId, 56);
});

/* ---------------- collection leave marks only the top 2 notes ---------------- */

test('anti-hack: leaving Form 56 marks only the 2 top visible unlocked notes read', async () => {
  const { forms, tables } = await loadReal();
  // Seed: SET_17 notes 0..47 unlocked for Category 0 (48 unread-flagged
  // notes across the characters; char 0 owns notes 0..14). The coll
  // switch stub starts with note 14 already read (cell 2), the rest
  // unread (cell 1): stub read count 1, unread-note count 48.
  const cells = new Map();
  for (let i = 0; i <= 47; i += 1) cells.set(i, i === 14 ? 2 : 1);
  const gameSwitch = {
    getSwitchCollData: (kind, idx) => (kind === 0 ? (cells.get(idx) ?? 0) : 0),
    setSwitchCollData: (kind, idx, val) => { if (kind === 0) cells.set(idx, val); },
  };
  const readCellCount = () => [...cells.values()].filter((v) => v === 2).length;
  const unlocks = {
    [ROP5_COLLECTION_CATEGORY.CHARACTER]: new Set(Array.from({ length: 48 }, (_, i) => i)),
  };
  const collection = buildRoP5CollectionState(tables, unlocks, { unread: true });
  const unreadNoteCount = (readNotes) => collection.items[0].reduce((sum, char, charIdx) => (
    sum + (char.notes ?? []).filter((note) => (
      note.unlocked && note.unread && !readNotes.has(`${charIdx}:${note.index}`)
    )).length
  ), 0);
  assert.equal(readCellCount(), 1, 'one seeded read cell before leaving');
  assert.equal(unreadNoteCount(new Set()), 48, '48 unread notes before leaving');

  const router = createRoP5FormRouter({
    forms, tables, surface: SURFACE, collection, gameSwitch,
    save: () => ({ saved: true }),
  });
  assert.equal(router.open('collection', { origin: 'route' }).opened, true);
  tapPanel(router, 'collection', 'CategoryTab_0');
  ticks(router, ROP5_COLLECTION_TAB_CLOSE_TICKS);
  assert.equal(router.collectionViewOf().tab, 'character');
  // Leave character via the casefile tab (10-tick switch commits the leave).
  tapPanel(router, 'collection', 'CategoryTab_1');
  ticks(router, ROP5_COLLECTION_TAB_CLOSE_TICKS);
  assert.equal(router.collectionViewOf().tab, 'case');

  // Only char 0's top two visible notes (indices 14, 13) are marked:
  // 14 was already read in the switch, 13 transitions 1 -> 2, and no
  // other seeded cell changes.
  assert.equal(readCellCount(), 2, 'read-cell count 1 -> 2 after leaving');
  assert.equal(cells.get(13), 2);
  assert.equal(cells.get(14), 2);
  assert.equal(cells.get(12), 1, 'third note down stays unread');
  assert.equal(cells.get(15), 1, 'next character note stays unread');
  assert.deepEqual(
    router.logOf().filter((e) => e.fx === 'collection-read-switch').map((e) => e.index),
    [13],
    'only the unread top note transitions in the switch',
  );
  const frame = router.formStackOf()?.entries?.at(-1)?.payload?.frame;
  assert.ok(frame?.readNotes instanceof Set, 'live frame carries the read-note set');
  assert.deepEqual([...frame.readNotes].sort(), ['0:13', '0:14']);
  assert.equal(unreadNoteCount(frame.readNotes), 46, 'unread Category 0 drops 48 -> 46');
});

/* ---------------- Wave 0 architectural anti-hack static guards ---------------- */

function wave0JsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...wave0JsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out.sort();
}

function wave0RelativeForward(base, file) {
  return path.relative(base, file).split(path.sep).join('/');
}

function wave0MatchedFiles(baseDir, pattern) {
  return wave0JsFiles(baseDir)
    .filter((file) => pattern.test(fs.readFileSync(file, 'utf8')))
    .map((file) => wave0RelativeForward(baseDir, file))
    .sort();
}

test('anti-hack (wave0): rop5_ui_diff defaults to strict, alphaTol=0, and non-zero exit on mismatch', async () => {
  const parsed = parseCliArgs(['--all']);
  assert.equal(parsed.strict, true,
    `parseCliArgs(['--all']).strict must default to true (got ${parsed.strict})`);
  assert.equal(parsed.alphaTol, 0,
    `parseCliArgs(['--all']).alphaTol must default to 0 (got ${parsed.alphaTol})`);
  assert.equal(parseCliArgs(['--all-events']).rejectMissedInputs, true,
    `parseCliArgs(['--all-events']).rejectMissedInputs must default to true (got ${parseCliArgs(['--all-events']).rejectMissedInputs})`);
  assert.equal(parseCliArgs(['--all']).rejectMissedInputs, true,
    `parseCliArgs(['--all']).rejectMissedInputs must default to true (got ${parseCliArgs(['--all']).rejectMissedInputs})`);

  const makeTrace = (alpha) => ({
    format: 'rop5-draw-trace-v1',
    scenario: 'title_b_idle',
    status: 'ok',
    viewport: [960, 640],
    frames: [{
      tick: 0,
      forms: [53],
      ops: [{
        kind: 'sprite', formId: 53, setNo: 777, dataIdx: 0, cutIdx: 0,
        x: 10, y: 20, w: 100, h: 50, alpha, blend: 'source-over', flip: false, clip: null,
      }],
      reqs: [],
    }],
  });

  const mismatch = compareTraces(makeTrace(255), makeTrace(253), {});
  assert.equal(mismatch.ok, false,
    `compareTraces default {} must reject alpha 255 vs 253 (got ok=${mismatch.ok}: ${JSON.stringify(mismatch.diagnostics)})`);
  assert.ok(mismatch.diagnostics.some((d) => d.field === 'alpha'),
    `compareTraces default {} mismatch must report field 'alpha' (got ${JSON.stringify(mismatch.diagnostics.map((d) => d.field))})`);

  // Wave 1B lock: missed-input rejection is ON by default, with no flags
  // and with an empty options object alike.
  assert.equal(compareTraces(makeTrace(255), makeTrace(255)).summary.rejectMissedInputs, true,
    'compareTraces(makeTrace(255), makeTrace(255)) without options must default summary.rejectMissedInputs to true');
  assert.equal(compareTraces(makeTrace(255), makeTrace(255), {}).summary.rejectMissedInputs, true,
    'compareTraces with {} must default summary.rejectMissedInputs to true');

  const missedNative = {
    ...makeTrace(255),
    seed: { taps: [{ tick: 1, x: 10, y: 20, hitTested: false }] },
  };
  const missedRejectedNoOpts = compareTraces(missedNative, makeTrace(255));
  assert.equal(missedRejectedNoOpts.summary.rejectMissedInputs, true,
    'compareTraces without options must reject missed inputs by default');
  assert.equal(missedRejectedNoOpts.ok, false,
    `compareTraces with a seed.taps hitTested:false entry and no options must not be ok (got ok=${missedRejectedNoOpts.ok})`);
  assert.ok(missedRejectedNoOpts.diagnostics.some((d) => d.category === 'missed_input'),
    `compareTraces with a seed.taps hitTested:false entry and no options must report category 'missed_input' (got ${JSON.stringify(missedRejectedNoOpts.diagnostics.map((d) => d.category))})`);
  const missedRejectedEmptyOpts = compareTraces(missedNative, makeTrace(255), {});
  assert.equal(missedRejectedEmptyOpts.ok, false,
    `compareTraces with a seed.taps hitTested:false entry and {} must not be ok (got ok=${missedRejectedEmptyOpts.ok})`);
  assert.ok(missedRejectedEmptyOpts.diagnostics.some((d) => d.category === 'missed_input'),
    `compareTraces with a seed.taps hitTested:false entry and {} must report category 'missed_input' (got ${JSON.stringify(missedRejectedEmptyOpts.diagnostics.map((d) => d.category))})`);

  const tmpRoot = fs.mkdtempSync(path.join(tmpdir(), 'rop5-wave0-anti-hack-'));
  const originalLog = console.log;
  try {
    const nativeDir = path.join(tmpRoot, 'native');
    const webDir = path.join(tmpRoot, 'web');
    fs.mkdirSync(nativeDir, { recursive: true });
    fs.mkdirSync(webDir, { recursive: true });
    fs.writeFileSync(path.join(nativeDir, 'title_b_idle.json'), JSON.stringify(makeTrace(255)));
    fs.writeFileSync(path.join(webDir, 'title_b_idle.json'), JSON.stringify(makeTrace(253)));
    console.log = () => {};
    let result;
    try {
      result = await runCli([
        '--scenario', 'title_b_idle',
        '--native-dir', nativeDir,
        '--web-dir', webDir,
        '--out', path.join(tmpRoot, 'report.json'),
      ]);
    } finally {
      console.log = originalLog;
    }
    assert.ok(result.code !== 0,
      `runCli must exit non-zero on a strict mismatch (got code=${result.code})`);
    assert.equal(result.code, 1,
      `runCli must exit with code 1 on a strict mismatch (got code=${result.code})`);
  } finally {
    console.log = originalLog;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('anti-hack (wave0): render/** WeakMap and draw-mutation ratchet', () => {
  // Frozen Wave-0 baseline (exact equality, monotonic): scene.js/sprite.js
  // are pixel/view caches and tree-painter.js is the remaining legacy FormTree
  // WeakMap cache (form-paint.js draw-mutation counters, title-paint.js, and
  // route-paint.js were retired in Pack 5 Wave 1b). ZERO new files may match;
  // when a later wave removes a baseline file, tighten this list in the same
  // change.
  const renderDir = path.join(ROOT, 'src', 'packs', 'rop5', 'render');
  const pattern = /(?:new\s+WeakMap\b|\.draws\s*\+=|\.drawCount\s*(?:\+\+|=\s*[^;\n]*drawCount\s*\+\s*1)|\.timelineDrawCount\s*(?:\+\+|=\s*[^;\n]*timelineDrawCount\s*\+\s*1))/;
  const actual = wave0MatchedFiles(renderDir, pattern);
  const expected = [
    'scene.js', 'sprite.js', 'tree-painter.js',
  ];
  assert.deepEqual(actual, expected,
    `render WeakMap/draw-mutation ratchet drifted: actual=${JSON.stringify(actual)} `
    + `expected=${JSON.stringify(expected)} (zero new files; tighten on removal)`);
  const drawMutationPattern = /(?:\.draws\s*\+=|\.drawCount\s*(?:\+\+|=\s*[^;\n]*drawCount\s*\+\s*1)|\.timelineDrawCount\s*(?:\+\+|=\s*[^;\n]*timelineDrawCount\s*\+\s*1))/;
  assert.deepEqual(wave0MatchedFiles(renderDir, drawMutationPattern), [],
    'render/** must contain ZERO draw-mutation counters (exact zero lock)');
});

test('anti-hack (wave0): alpha: 0.01 ghost-part ratchet', () => {
  // Zero epsilon-alpha ghost-part lifts anywhere under src/packs/rop5/:
  // zero-alpha parts are reported via ctx.onZeroAlphaPart, never drawn.
  const rop5Dir = path.join(ROOT, 'src', 'packs', 'rop5');
  const actual = wave0MatchedFiles(rop5Dir, /alpha:\s*0\.01\b/);
  assert.deepEqual(actual, [],
    `alpha: 0.01 ghost-part ratchet drifted: actual=${JSON.stringify(actual)} expected=[]`);
});

test('anti-hack (wave0): canvas.dataset.rop5State/Popup read ratchet', () => {
  // Wave 3 demotes dataset.rop5State/rop5Popup to write-only telemetry;
  // no other file may touch those dataset attributes.
  const rop5Dir = path.join(ROOT, 'src', 'packs', 'rop5');
  const actual = wave0MatchedFiles(rop5Dir, /dataset\.rop5(?:State|Popup)\b/);
  assert.deepEqual(actual, ['host/session.js'],
    `dataset.rop5State/Popup ratchet drifted: actual=${JSON.stringify(actual)} expected=["host/session.js"]`);
});

test('anti-hack (wave0): rop5_web_trace.mjs state-surgery ratchet', () => {
  // Wave 1B rewrite lock: rop5_web_trace.mjs boots the real runtime via
  // bootPack5 and performs ZERO state surgery / painter-internal imports.
  // Exact-zero counts (not upper bounds): any surgery site or forbidden
  // import reintroduced here fails this test.
  const tracePath = path.join(ROOT, 'tools', 'diff-harness', 'rop5_web_trace.mjs');
  const content = fs.readFileSync(tracePath, 'utf8');
  const countOf = (pattern) => (content.match(pattern) || []).length;
  const openTickCount = countOf(/openTick\s*-=/g);
  const camXCount = countOf(/camX\s*-=/g);
  const camYCount = countOf(/camY\s*\+=/g);
  const extraBgmStartedCount = countOf(/extraBgmStarted\s*=\s*false/g);
  const reqsSpliceCount = countOf(/reqs\.splice/g);
  const keypadCutIdxOfCount = countOf(/keypadCutIdxOf/g);
  const charAdvancePxCount = countOf(/charAdvancePx/g);
  assert.equal(openTickCount, 0,
    `rop5_web_trace.mjs openTick -= count is ${openTickCount}, Wave 1B lock is exactly 0`);
  assert.equal(camXCount, 0,
    `rop5_web_trace.mjs camX -= count is ${camXCount}, Wave 1B lock is exactly 0`);
  assert.equal(camYCount, 0,
    `rop5_web_trace.mjs camY += count is ${camYCount}, Wave 1B lock is exactly 0`);
  assert.equal(extraBgmStartedCount, 0,
    `rop5_web_trace.mjs extraBgmStarted = false count is ${extraBgmStartedCount}, Wave 1B lock is exactly 0`);
  assert.equal(reqsSpliceCount, 0,
    `rop5_web_trace.mjs reqs.splice count is ${reqsSpliceCount}, Wave 1B lock is exactly 0`);
  assert.equal(keypadCutIdxOfCount, 0,
    `rop5_web_trace.mjs keypadCutIdxOf count is ${keypadCutIdxOfCount}, Wave 1B lock is exactly 0`);
  assert.equal(charAdvancePxCount, 0,
    `rop5_web_trace.mjs charAdvancePx count is ${charAdvancePxCount}, Wave 1B lock is exactly 0`);

  assert.ok(/import\s*\{[^}]*\bbootPack5\b[^}]*\}\s*from\s*['"][^'"]*src\/packs\/rop5\/index\.js['"]/.test(content),
    'rop5_web_trace.mjs must import bootPack5 from src/packs/rop5/index.js');

  // Zero static (from '...') or dynamic (import('...')) imports of any
  // legacy painter / scene / field / staff / cutin / inventory module:
  // render/*-paint.js, render/tree-painter.js, render/scene.js,
  // render/field.js, render/staff.js, render/cutin.js, ui/inven.js.
  const importSpecifiers = [...content.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)]
    .map((match) => match[1]);
  const forbiddenImportPattern = /(?:^|\/)render\/(?:[^/]+-paint\.js|tree-painter\.js|scene\.js|field\.js|staff\.js|cutin\.js)$|(?:^|\/)ui\/inven\.js$/;
  const forbiddenImports = importSpecifiers.filter((specifier) => forbiddenImportPattern.test(specifier));
  assert.equal(forbiddenImports.length, 0,
    `rop5_web_trace.mjs must have zero forbidden render/ui imports (got ${JSON.stringify(forbiddenImports)} from specifiers ${JSON.stringify(importSpecifiers)})`);
});

test('anti-hack (wave1b): collectMissedInputs detects synthetic seed.taps misses and event fixtures have zero missed inputs', () => {
  // Permanent synthetic guard for the `seed.taps` contract: stays valid
  // even after Wave 1 replaces the legacy fixtures with 0 missed taps.
  const synthetic = collectMissedInputs({
    seed: {
      taps: [
        { tick: 1, x: 10, y: 20, hitTested: false },
        { tick: 2, x: 30, y: 40, hitTested: true },
      ],
    },
  });
  assert.equal(synthetic.length, 1,
    `collectMissedInputs synthetic seed.taps must return exactly 1 miss (got ${synthetic.length})`);
  assert.equal(synthetic[0].scope, 'seed',
    `synthetic miss scope must be 'seed' (got ${synthetic[0].scope})`);
  assert.equal(synthetic[0].hitTested, false,
    `synthetic miss hitTested must be false (got ${synthetic[0].hitTested})`);

  // Wave 1B lock: zero missed seed.taps across all 15 event fixtures.
  // Exact equality (not an upper bound): any missed input fails here.
  const legacyEventDir = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui-events');
  const files = fs.readdirSync(legacyEventDir)
    .filter((file) => file.endsWith('.json'))
    .sort();
  assert.equal(files.length, 15,
    `expected 15 event fixtures, found ${files.length}: ${files.join(', ')}`);
  const totalMissed = files.reduce((sum, file) => {
    const trace = JSON.parse(fs.readFileSync(path.join(legacyEventDir, file), 'utf8'));
    return sum + collectMissedInputs(trace).length;
  }, 0);
  assert.equal(totalMissed, 0,
    `event fixtures seed.taps missed-input count is ${totalMissed}, Wave 1B lock is exactly 0`);

  // Explicit spot-check of the insight fixture (already covered by the
  // total above, locked independently at exactly zero).
  const insightPath = path.join(legacyEventDir, 'event_insight_22_and_subs_34.json');
  assert.ok(fs.existsSync(insightPath),
    `expected insight fixture at ${insightPath}`);
  const insightTrace = JSON.parse(fs.readFileSync(insightPath, 'utf8'));
  const insightMissed = collectMissedInputs(insightTrace).length;
  assert.equal(insightMissed, 0,
    `event_insight_22_and_subs_34.json missed inputs is ${insightMissed}, Wave 1B lock is exactly 0`);
});

/* ---------------- Wave 1B golden fixture integrity lock ---------------- */

test('anti-hack (wave1b): golden fixtures across all 3 parity directories are intact', () => {
  const fixtureDirs = [
    { rel: 'tests/fixtures/rop5-parity-ui', expectedFiles: 46 },
    { rel: 'tests/fixtures/rop5-parity-ui-events', expectedFiles: 15 },
    { rel: 'tests/fixtures/rop5-parity-ui-sessions', expectedFiles: 3 },
  ];
  const hostPathPattern = /[A-Za-z]:[\\/]|\/Users\//;
  let totalFiles = 0;
  for (const { rel, expectedFiles } of fixtureDirs) {
    const dir = path.join(ROOT, rel);
    const files = fs.readdirSync(dir)
      .filter((file) => file.endsWith('.json'))
      .sort();
    assert.equal(files.length, expectedFiles,
      `expected ${expectedFiles} fixtures in ${rel}, found ${files.length}: ${files.join(', ')}`);
    for (const file of files) {
      totalFiles += 1;
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const trace = JSON.parse(raw);
      assert.equal(trace.fontMetrics, true,
        `${rel}/${file} trace.fontMetrics must be true (got ${trace.fontMetrics})`);
      assert.equal(hostPathPattern.test(raw), false,
        `${rel}/${file} must contain zero absolute host paths matching ${hostPathPattern}`);
      let unresolvedOps = 0;
      const frames = Array.isArray(trace.frames) ? trace.frames : [];
      for (const frame of frames) {
        const ops = Array.isArray(frame?.ops) ? frame.ops : [];
        for (const op of ops) {
          if (!op || (op.kind !== 'sprite' && op.kind !== 'image')) continue;
          const setNo = op.setNo ?? op.sprite?.setNo;
          const imgNo = op.imgNo ?? op.sprite?.imgNo;
          if ((typeof setNo === 'number' && setNo < 0) || (typeof imgNo === 'number' && imgNo < 0)) {
            unresolvedOps += 1;
          }
        }
      }
      assert.equal(unresolvedOps, 0,
        `${rel}/${file} must have zero sprite/image ops with setNo < 0 (zero -1/-1 unresolved ops), got ${unresolvedOps}`);
    }
  }
  assert.equal(totalFiles, 64,
    `expected 64 golden fixtures across all 3 parity directories (46 + 15 + 3), found ${totalFiles}`);
});
