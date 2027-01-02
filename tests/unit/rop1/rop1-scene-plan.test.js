// rop1 scene-plan: pure Draw-List IR planners mirroring renderer.js order.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FLASHLIGHT_RADII,
  MINIMAP_CANCEL_ART,
  flashlightRadiusFor,
  focusRadiusFor,
  planHudFullBottomDrawList,
  planMapDrawList,
  planMinimapDrawList,
  planPopupDrawList,
  planSceneDrawList,
  planStatusDrawList,
  planTitleBannerDrawList,
  planTitleDrawList,
  titleBannerPlan,
  validateMinimapCancelArt,
} from '../../../src/packs/rop1/presentation/render/scene-plan.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';

const img = (id, width = 10, height = 10) => ({ id, width, height });
const fontStub = { measureLine: (text) => ({ width: String(text).length * 10 }) };
const patched = { isEnabled: () => true, patchFired: () => {} };
const strict = { isEnabled: () => false, patchFired: () => {} };
const policyWith = (ids) => ({ isEnabled: (id) => ids.includes(id), patchFired: () => {} });

const HUD_DIMS = [
  { w: 10, h: 12 }, { w: 36, h: 9 }, { w: 48, h: 9 },
  { w: 6, h: 9 }, { w: 240, h: 10 }, { w: 39, h: 10 },
];
const hudUi = () => HUD_DIMS.map((dim, index) => img(`hud${index}`, dim.w, dim.h));

function assertFrozenList(list) {
  assert.equal(list.schema, 'rop1-draw-list/1');
  assert.equal(typeof list.owner, 'string');
  assert.equal(typeof list.tag, 'string');
  assert.ok(Object.isFrozen(list));
  assert.ok(Object.isFrozen(list.ops));
  assert.ok(list.ops.every((op) => Object.isFrozen(op)));
}

function findIndex(ops, predicate) {
  const index = ops.findIndex(predicate);
  assert.notEqual(index, -1, 'expected op not found');
  return index;
}

function spriteWrappedInClip(ops, image) {
  const index = findIndex(ops, (op) => op.op === 'blit' && op.image === image);
  return index > 0 && ops[index - 1].op === 'clipPush';
}

describe('constants and pure helpers', () => {
  it('FLASHLIGHT_RADII and flashlightRadiusFor match the ping-pong table', () => {
    assert.deepEqual([...FLASHLIGHT_RADII], [60, 59, 58, 59]);
    assert.ok(Object.isFrozen(FLASHLIGHT_RADII));
    assert.equal(flashlightRadiusFor(0), 60);
    assert.equal(flashlightRadiusFor(1), 59);
    assert.equal(flashlightRadiusFor(2), 58);
    assert.equal(flashlightRadiusFor(3), 59);
    assert.equal(flashlightRadiusFor(4), 60);
    assert.equal(flashlightRadiusFor(-1), 59);
  });

  it('focusRadiusFor covers spot/cancel/hold and null phases', () => {
    assert.equal(focusRadiusFor({ phase: 'spot' }), 60);
    assert.equal(focusRadiusFor({ phase: 'cancel', counter: 0 }), 210);
    assert.equal(focusRadiusFor({ phase: 'cancel', counter: 5 }), 60);
    assert.equal(focusRadiusFor({ phase: 'hold', counter: 2 }), 100);
    assert.equal(focusRadiusFor({ phase: 'move', counter: 2 }), null);
    assert.equal(focusRadiusFor(null), null);
  });

  it('MINIMAP_CANCEL_ART descriptor and validator are exact', () => {
    assert.deepEqual({ ...MINIMAP_CANCEL_ART }, {
      record: 'c/RPT1', child: 9, x: 240, y: 400, anchor: 0x24, w: 20, h: 20,
    });
    assert.equal(validateMinimapCancelArt(img('cancel', 20, 20)), true);
    assert.throws(() => validateMinimapCancelArt(img('bad', 10, 20)), /minimap cancel/);
  });

  it('titleBannerPlan geometry, alphas, and ROP1-B268 divider fade', () => {
    assert.equal(titleBannerPlan(0, 240, 348, null, true, patched), null);
    const plan = titleBannerPlan(21, 240, 348, 2, true, policyWith(['ROP1-B268']));
    assert.equal(plan.bandY, 161);
    assert.equal(plan.bandAlpha, 190);
    assert.equal(plan.half, 60);
    assert.equal(plan.decor.alpha, 50);
    assert.equal(plan.decor.gray, 'rgb(32,32,32)');
    assert.equal(plan.decor.fade, 'rgb(50,50,50)');
    assert.deepEqual({ ...plan.decor.icon }, { art: 'p/RMFL2', child: 0, x: 60, y: 163, anchor: 0x21 });
    const legacy = titleBannerPlan(21, 240, 348, 2, true, strict);
    assert.equal(legacy.decor.gray, 'rgb(163,163,163)');
  });
});

describe('planTitleDrawList', () => {
  it('emits clear -> background -> sprite/image (nativeAlpha) -> corner -> centered text', () => {
    const background = img('bg', 240, 400);
    const sprite0 = img('s0');
    const sprite1 = img('s1');
    const group0 = img('g0', 20, 20);
    const corner = img('corner', 30, 30);
    const state = {
      backgroundAnchor: { x: 120, y: 200, anchor: 0x12 },
      ops: [
        { op: 'sprite', parts: [{ image: 0, x: 5, y: 6 }, { image: 1, x: 1, y: 2 }], x: 10, y: 20, alpha: 0.5 },
        { op: 'image', index: 0, x: 30, y: 40, anchor: 9, alpha: 1 },
        { op: 'corner', x: 50, y: 60, anchor: 9, alpha: 0.5 },
        { op: 'text', text: 'HELLO', x: 120, y: 300, color: '#123456' },
      ],
    };
    const assets = { background, group: [group0], corner, spriteImages: [[sprite0, sprite1]] };
    const list = planTitleDrawList(state, assets, fontStub);
    assertFrozenList(list);
    assert.deepEqual(list.ops.map((op) => op.op), [
      'clear', 'blit', 'blit', 'blit', 'blit', 'blit', 'textLine',
    ]);
    const [clear, bg, spr0, spr1, grp, cor, text] = list.ops;
    assert.deepEqual({ ...clear }, { op: 'clear', word: 0 });
    assert.equal(bg.image, background);
    assert.deepEqual([bg.x, bg.y, bg.alpha, bg.nativeAlpha], [0, 0, 255, false]);
    assert.equal(spr0.image, sprite0);
    assert.deepEqual([spr0.x, spr0.y, spr0.alpha, spr0.nativeAlpha], [15, 26, 128, true]);
    assert.deepEqual([spr1.x, spr1.y], [11, 22]);
    assert.equal(grp.image, group0);
    assert.deepEqual([grp.x, grp.y, grp.alpha, grp.nativeAlpha], [30, 40, 255, true]);
    assert.equal(cor.image, corner);
    assert.deepEqual([cor.alpha, cor.nativeAlpha], [128, false]);
    // HELLO width 50 -> nativeWidth 51 -> left 120 - (51 >> 1) = 95.
    assert.deepEqual(
      { text: text.text, x: text.x, y: text.y, color: text.color, align: text.align },
      { text: 'HELLO', x: 95, y: 300, color: '#123456', align: 'left' },
    );
  });

  it('without a font, centered text keeps its center align intent', () => {
    const state = {
      backgroundAnchor: { x: 0, y: 0, anchor: 9 },
      ops: [{ op: 'text', text: 'HI', x: 120, y: 10, color: '#fff' }],
    };
    const list = planTitleDrawList(state, { background: img('bg') });
    const text = list.ops.at(-1);
    assert.deepEqual([text.x, text.align], [120, 'center']);
  });
});

describe('planMapDrawList', () => {
  const geometry = viewportGeometry(100, 100, 0, 0); // show (70,150,100,100)
  const background = img('bg', 100, 100);
  const spriteImage = img('spr', 10, 10);
  const sprites = [{ x: 0, y: 0, parts: [{ image: 0, x: 0, y: 0 }] }];
  const spriteImages = [[spriteImage]];

  it('covered emits empty ops', () => {
    const list = planMapDrawList(geometry, background, spriteImages, sprites, [], {
      covered: true,
      patchPolicy: patched,
    });
    assertFrozenList(list);
    assert.equal(list.ops.length, 0);
  });

  it('background paints flipped inside the show clip', () => {
    const list = planMapDrawList(geometry, background, spriteImages, sprites, [], {
      flipH: true,
      flipV: true,
      patchPolicy: strict,
    });
    const bgIndex = findIndex(list.ops, (op) => op.op === 'blit' && op.image === background);
    const bg = list.ops[bgIndex];
    assert.deepEqual([bg.x, bg.y, bg.flipH, bg.flipV], [70, 150, true, true]);
    assert.equal(list.ops[bgIndex - 1].op, 'clipPush');
    assert.deepEqual(
      { x: list.ops[bgIndex - 1].x, y: list.ops[bgIndex - 1].y, w: list.ops[bgIndex - 1].w, h: list.ops[bgIndex - 1].h },
      { x: 70, y: 150, w: 100, h: 100 },
    );
    assert.equal(list.ops[bgIndex + 1].op, 'clipPop');
  });

  it('ROP1-B380 clips placed sprites at rest; strict draws unclipped', () => {
    const clipped = planMapDrawList(geometry, background, spriteImages, sprites, [], { patchPolicy: patched });
    assert.equal(spriteWrappedInClip(clipped.ops, spriteImage), true);
    const unclipped = planMapDrawList(geometry, background, spriteImages, sprites, [], { patchPolicy: strict });
    assert.equal(spriteWrappedInClip(unclipped.ops, spriteImage), false);
  });

  it('ROP1-B286 clips sprites during a cover wipe; strict keeps overhang', () => {
    const options = {
      mapEffect: { kind: 'coverIn', speed: 1, type: 2, counter: 1, total: 2 },
    };
    const clipped = planMapDrawList(geometry, background, spriteImages, sprites, [], {
      ...options,
      patchPolicy: policyWith(['ROP1-B286']),
    });
    assert.equal(spriteWrappedInClip(clipped.ops, spriteImage), true);
    const unclipped = planMapDrawList(geometry, background, spriteImages, sprites, [], {
      ...options,
      patchPolicy: policyWith(['ROP1-B380']),
    });
    assert.equal(spriteWrappedInClip(unclipped.ops, spriteImage), false);
  });

  it('ROP1-B347 clips overhanging sprites only while shake is active', () => {
    const edgeSprites = [{ x: 95, y: 0, parts: [{ image: 0, x: 0, y: 0 }] }];
    const clipped = planMapDrawList(geometry, background, spriteImages, edgeSprites, [], {
      nativeShake: { dx: 1, dy: 0 },
      patchPolicy: policyWith(['ROP1-B347']),
    });
    assert.equal(spriteWrappedInClip(clipped.ops, spriteImage), true);
    const unclipped = planMapDrawList(geometry, background, spriteImages, edgeSprites, [], {
      nativeShake: { dx: 1, dy: 0 },
      patchPolicy: strict,
    });
    assert.equal(spriteWrappedInClip(unclipped.ops, spriteImage), false);
  });

  it('ROP1-B13 blind stripes round up (patched) vs native floor (strict)', () => {
    const blindGeometry = viewportGeometry(206, 206, 0, 0); // show (17,97,206,206)
    const blindOptions = { mapEffect: { kind: 'blind', mode: 0, type: 1, counter: 1 } };
    const stripes = (list) => list.ops.filter(
      (op) => op.op === 'fillRect' && op.color === '#000' && op.w === 206,
    );
    const patchedList = planMapDrawList(blindGeometry, img('bgb', 206, 206), [], [], [], {
      ...blindOptions,
      patchPolicy: policyWith(['ROP1-B13']),
    });
    const patchedStripes = stripes(patchedList);
    assert.equal(patchedStripes.length, 11);
    assert.deepEqual([patchedStripes.at(-1).y, patchedStripes.at(-1).h], [297, 6]);
    const strictList = planMapDrawList(blindGeometry, img('bgb', 206, 206), [], [], [], {
      ...blindOptions,
      patchPolicy: strict,
    });
    assert.equal(stripes(strictList).length, 10);
  });

  it('ROP1-B156 cover spread redistributes the body (native LCD clip only)', () => {
    const cover = { kind: 'coverIn', speed: 1, type: 2, counter: 1, total: 3 };
    const body = (list) => list.ops.find(
      (op) => op.op === 'fillRect' && op.color === '#000' && op.w === 100,
    );
    const base = { mapEffect: cover, nativeCursorBoundary: true };
    const spread = planMapDrawList(geometry, background, [], [], [], {
      ...base,
      patchPolicy: policyWith(['ROP1-B156']),
    });
    assert.deepEqual([body(spread).y, body(spread).h], [150, 33]);
    const band = spread.ops.find((op) => op.op === 'fillAlphaRect' && op.alpha === 200);
    assert.deepEqual([band.y, band.h], [183, 6]);
    const nativeList = planMapDrawList(geometry, background, [], [], [], {
      ...base,
      patchPolicy: strict,
    });
    assert.equal(body(nativeList).h, 50);
  });

  it('ROP1-B325 horizontal shake strip blackens only uncovered columns when approved', () => {
    const shaken = {
      mapW: 300, mapH: 400, displayedW: 240, displayedH: 296, originX: -63, originY: 52,
    };
    const approved = planMapDrawList(shaken, img('big', 300, 400), [], [], [], {
      nativeShake: { dx: -5, dy: 0, approvedB325: true },
      patchPolicy: patched,
    });
    const strip = approved.ops.find((op) => op.op === 'fillRect' && op.color === '#000' && op.h === 296);
    assert.deepEqual([strip.x, strip.w], [237, 3]);
    const nativeList = planMapDrawList(shaken, img('big', 300, 400), [], [], [], {
      nativeShake: { dx: -5, dy: 0 },
      patchPolicy: patched,
    });
    const nativeStrip = nativeList.ops.find((op) => op.op === 'fillRect' && op.color === '#000' && op.h === 296);
    assert.deepEqual([nativeStrip.x, nativeStrip.w], [235, 5]);
  });

  it('ROP1-B410 vertical shake strip clamps to the uncovered rows when approved', () => {
    const shaken = {
      mapW: 240, mapH: 400, displayedW: 240, displayedH: 296, originX: 0, originY: -55,
    };
    const approved = planMapDrawList(shaken, img('big', 240, 400), [], [], [], {
      nativeShake: { dx: 0, dy: -5 },
      approvedB410: true,
      patchPolicy: patched,
    });
    const strip = approved.ops.find((op) => op.op === 'fillRect' && op.color === '#000' && op.w === 240);
    assert.deepEqual([strip.y, strip.h], [345, 3]);
    const nativeList = planMapDrawList(shaken, img('big', 240, 400), [], [], [], {
      nativeShake: { dx: 0, dy: -5 },
      patchPolicy: patched,
    });
    const nativeStrip = nativeList.ops.find((op) => op.op === 'fillRect' && op.color === '#000' && op.w === 240);
    assert.deepEqual([nativeStrip.y, nativeStrip.h], [343, 5]);
  });

  it('flashlight and focusSpot masks thread closedDisc with the LCD clip', () => {
    const list = planMapDrawList(geometry, background, [], [], [], {
      flashlight: { x: 10, y: 10, radius: 58 },
      focusSpot: { x: 20, y: 20, phase: 'spot' },
      nativeCursorBoundary: true,
      nativeFocusLcdClip: true,
      patchPolicy: patched,
    });
    const masks = list.ops.filter((op) => op.op === 'maskShape');
    assert.equal(masks.length, 2);
    assert.deepEqual([masks[0].cx, masks[0].cy, masks[0].radius], [80, 160, 58]);
    assert.deepEqual({ ...masks[0].clip }, { x: 0, y: 0, w: 240, h: 400 });
    assert.equal(masks[0].closedDisc, true);
    assert.deepEqual([masks[1].cx, masks[1].cy, masks[1].radius], [90, 170, 60]);
    assert.equal(masks[1].closedDisc, true);
    const legacy = planMapDrawList(geometry, background, [], [], [], {
      flashlight: { x: 10, y: 10, radius: 58 },
      patchPolicy: patched,
    });
    const legacyMask = legacy.ops.find((op) => op.op === 'maskShape');
    assert.deepEqual({ ...legacyMask.clip }, { x: 70, y: 150, w: 100, h: 100 });
    assert.equal(legacyMask.closedDisc, false);
  });

  it('debug markers stroke inside the show clip after the suffix', () => {
    const list = planMapDrawList(geometry, background, [], [], [{ x: 10, y: 10 }], {
      patchPolicy: strict,
    });
    const marker = list.ops.find((op) => op.op === 'strokeRect');
    assert.deepEqual([marker.x, marker.y, marker.w, marker.h], [76.5, 156.5, 7, 7]);
    assert.equal(marker.color, 'rgba(255,255,255,0.55)');
  });
});

describe('planHudFullBottomDrawList', () => {
  it('ROP1-B240 hides *MAP on unmapped rooms but keeps center clips and backing', () => {
    const ui = hudUi();
    const touch = img('touch', 76, 12);
    const hidden = planHudFullBottomDrawList(ui, touch, undefined, 40);
    assertFrozenList(hidden);
    assert.equal(hidden.ops.some((op) => op.op === 'blit' && op.image === ui[1]), false);
    const shown = planHudFullBottomDrawList(ui, touch, undefined, 5);
    const leftLabel = shown.ops.find((op) => op.op === 'blit' && op.image === ui[1]);
    assert.deepEqual([leftLabel.x, leftLabel.y], [2, 389]);
    for (const list of [hidden, shown]) {
      const clips = list.ops.filter((op) => op.op === 'blitScreenClip' && op.image === touch);
      assert.equal(clips.length, 5);
      assert.deepEqual({ ...clips[0] }, {
        op: 'blitScreenClip', image: touch, x: 73, y: 386, crop: { x: 0, y: 0, w: 9, h: 12 },
      });
      const backing = list.ops.filter((op) => op.op === 'fillAlphaRect' && op.alpha === 150);
      assert.equal(backing.length, 18);
      assert.ok(backing.every((op) => op.color.join(',') === '0,0,0'));
    }
  });
});

describe('planSceneDrawList', () => {
  function sceneFixture(policy) {
    const ui = hudUi();
    const touch = img('touch', 76, 12);
    const state = {
      map: {
        background: img('mapbg', 100, 100),
        mapW: 100,
        mapH: 100,
        camera: { x: 0, y: 0 },
        sprites: [{ x: 0, y: 0, parts: [{ image: 0, x: 0, y: 0 }] }],
        markers: [],
      },
      badge: { name: '대상' },
      overlay: { opacity: 1, storedAlpha: 0, nativeRgb565: [120, 160, 255] },
      effectSprite: { parts: [{ image: 0, x: 0, y: 0 }], x: 10, y: 10 },
      effectImage: { x: 20, y: 20, anchor: 9 },
      closeup: { x: 5, y: 6 },
      face: {
        partsBase: [{ image: 0, x: 0, y: 0 }],
        partsExpr: [{ image: 1, x: 1, y: 1 }],
        x: 30,
        y: 30,
      },
      frame: { x: 1, y: 328, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaa' },
      name: {
        text: '이름', x: 6, y: 315, align: 'left', color: '#000',
        box: { x: 1, y: 313, w: 43, h: 15 },
        slants: [{ x: 44, y: 314, w: 2, h: 14 }],
      },
      text: { page: { lines: [] }, x: 11, y: 337 },
      popup: { keywordId: 0 },
      arrow: { x: 219, y: 380, up: true },
      title: { counter: 10, text: '방 제목', showW: 240, showBottom: 348, nativeRgb565: true, floor: 1 },
      timer: { remainingMs: 61000 },
      patchPolicy: policy,
      hud: { outer: true, bottom: 'full', textRight: 'skip', mapId: 5 },
    };
    const resolved = {
      state,
      showMap: state.map,
      geometry: viewportGeometry(100, 100, 0, 0),
      background: img('bg', 100, 100),
      mapImages: [[img('spr')]],
      fxImages: [img('fxspr')],
      fxImage: img('fximg'),
      closeupImage: img('closeup'),
      faceImages: [img('face0'), img('face1')],
      iconImages: [img('icon0')],
      mapCursor: null,
      hudUi: ui,
      hudTouch: touch,
      timerStrip: img('timer', 107, 11),
      arrowImage: img('arrow', 9, 7),
      badgeImage: img('badge', 10, 12),
      floorBadgeImage: img('floor', 21, 20),
    };
    return { state, resolved, ui };
  }

  it('ROP1-B161 held color: exact fillRect565 (patched) vs alpha255 mix (strict)', () => {
    const patchedScene = sceneFixture(patched).resolved;
    const patchedList = planSceneDrawList(patchedScene, { font: fontStub });
    const exact = patchedList.ops.find((op) => op.op === 'fillRect565');
    assert.deepEqual(
      { x: exact.x, y: exact.y, w: exact.w, h: exact.h, word: exact.word },
      { x: 0, y: 0, w: 240, h: 400, word: 32031 },
    );
    const strictScene = sceneFixture(strict).resolved;
    const strictList = planSceneDrawList(strictScene, { font: fontStub });
    assert.equal(strictList.ops.some((op) => op.op === 'fillRect565'), false);
    const mixed = strictList.ops.find(
      (op) => op.op === 'fillAlphaRect' && op.w === 240 && op.h === 400 && op.alpha === 255,
    );
    assert.deepEqual([...mixed.color], [120, 160, 255]);
  });

  it('full Z-order: map -> badge -> HUD -> timer -> overlay -> fx -> closeup -> face -> frame -> name -> textRight -> text -> popup -> arrow -> extra -> title', () => {
    const { resolved, ui } = sceneFixture(patched);
    const extra = Object.freeze({ op: 'fillRect', x: 0, y: 0, w: 1, h: 1, color: '#f00' });
    const list = planSceneDrawList(resolved, { font: fontStub, extraOps: [extra] });
    assertFrozenList(list);
    const { ops } = list;
    const at = (predicate) => findIndex(ops, predicate);
    const index = {
      clear: at((op) => op.op === 'clear'),
      map: at((op) => op.op === 'blit' && op.image.id === 'bg'),
      badge: at((op) => op.op === 'blit' && op.image.id === 'badge'),
      outer: at((op) => op.op === 'fillRect' && op.w === 240 && op.h === 52),
      bottomBacking: at((op) => op.op === 'fillAlphaRect' && op.y === 385),
      timer: at((op) => op.op === 'blit' && op.image.id === 'timer'),
      overlay: at((op) => op.op === 'fillRect565'),
      effectSprite: at((op) => op.op === 'blit' && op.image.id === 'fxspr'),
      effectImage: at((op) => op.op === 'blit' && op.image.id === 'fximg'),
      closeupDim: at((op) => op.op === 'fillAlphaRect' && op.alpha === 200),
      face: at((op) => op.op === 'blit' && op.image.id === 'face0'),
      frameFill: at((op) => op.op === 'fillAlphaRect' && op.y === 328),
      namebox: at((op) => op.op === 'fillAlphaRect' && op.y === 313),
      name: at((op) => op.op === 'textLine' && op.text === '이름'),
      textRight: at((op) => op.op === 'blit' && op.image === ui[5]),
      text: at((op) => op.op === 'textPage'),
      popup: at((op) => op.op === 'fillRect' && op.y === 140),
      arrow: at((op) => op.op === 'blit' && op.image.id === 'arrow'),
      extra: ops.indexOf(extra),
      titleBand: at((op) => op.op === 'fillAlphaRect' && op.y === 161),
    };
    const ordered = Object.values(index);
    for (let i = 1; i < ordered.length; i += 1) {
      assert.ok(ordered[i] > ordered[i - 1], `Z-order step ${i} out of order`);
    }
    assert.deepEqual([ops[index.arrow].x, ops[index.arrow].y], [219, 379]);
    assert.equal(ops[index.text].icons[0].id, 'icon0');
    assert.equal(ops[index.timer].sw, 9);
    const frameBorder = ops.find((op) => op.op === 'strokeRect' && op.x === 1 && op.y === 328);
    assert.deepEqual(
      { ...frameBorder },
      { op: 'strokeRect', x: 1, y: 328, w: 238, h: 57, color: '#aaa' },
    );
  });
});

describe('planTitleBannerDrawList', () => {
  it('ROP1-B155 odd-width anchor and ROP1-B268 badge alpha/divider fade', () => {
    const badgeImage = img('floor', 21, 20);
    const title = { counter: 21, text: '제목', showW: 240, showBottom: 348, nativeRgb565: true, floor: 2 };
    const list = planTitleBannerDrawList(title, badgeImage, policyWith(['ROP1-B155', 'ROP1-B268']), fontStub);
    assertFrozenList(list);
    const badge = list.ops.find((op) => op.op === 'blit' && op.image === badgeImage);
    // Patched right edge x=60: left = 60 - 21 = 39; decor alpha 50 fades badge.
    assert.deepEqual([badge.x, badge.y, badge.alpha], [39, 163, 50]);
    const line1 = list.ops.find((op) => op.op === 'fillRect' && op.x === 66);
    assert.equal(line1.color, 'rgb(32,32,32)');
    const line2 = list.ops.find((op) => op.op === 'fillRect' && op.x === 77);
    assert.equal(line2.color, 'rgb(50,50,50)');
    const text = list.ops.find((op) => op.op === 'textLine');
    assert.deepEqual([text.x, text.y, text.align], [86, 176, 'left']);
    const strictList = planTitleBannerDrawList(title, badgeImage, strict, fontStub);
    const strictBadge = strictList.ops.find((op) => op.op === 'blit' && op.image === badgeImage);
    // Native double-subtract lands one pixel right: left = 61 - 21 = 40, opaque.
    assert.deepEqual([strictBadge.x, strictBadge.alpha], [40, 255]);
    const strictLine1 = strictList.ops.find((op) => op.op === 'fillRect' && op.x === 66);
    assert.equal(strictLine1.color, 'rgb(163,163,163)');
  });

  it('counter 0 draws nothing', () => {
    const list = planTitleBannerDrawList(
      { counter: 0, text: 'x', showW: 240, showBottom: 348 },
      img('floor', 21, 20),
      patched,
      fontStub,
    );
    assert.equal(list.ops.length, 0);
  });
});

describe('planMinimapDrawList and planPopupDrawList', () => {
  it('minimap: dimmer -> note -> rooms -> current -> right titles -> cancel', () => {
    const note = img('note');
    const room = img('room');
    const current = img('current');
    const cancel = img('cancel', 20, 20);
    const plan = {
      available: true,
      note: { x: 120, y: 200, parts: [{ image: 0, x: -5, y: -5 }] },
      drawList: [{ x: 120, y: 200, parts: [{ image: 0, x: 0, y: 0 }] }],
      currentRoomDraw: { x: 120, y: 200, parts: [{ image: 0, x: 2, y: 2 }] },
      titles: [
        { text: '3층', x: 120, y: 124, color: '#000', align: 'right' },
        { text: '방이름', x: 190, y: 124, color: '#000', align: 'right' },
      ],
    };
    const list = planMinimapDrawList(plan, [[note], [room], [current]], cancel, { font: fontStub });
    assertFrozenList(list);
    const [dimmer, noteBlit, roomBlit, currentBlit, title0, title1, cancelBlit] = list.ops;
    assert.deepEqual(
      { op: dimmer.op, w: dimmer.w, h: dimmer.h, alpha: dimmer.alpha },
      { op: 'fillAlphaRect', w: 240, h: 400, alpha: 200 },
    );
    assert.deepEqual([...dimmer.color], [0, 0, 0]);
    assert.equal(noteBlit.image, note);
    assert.equal(roomBlit.image, room);
    assert.equal(currentBlit.image, current);
    // Right-aligned with font: '3층' width 20 -> nativeWidth 21 -> 120-21=99.
    assert.deepEqual([title0.x, title0.align, title0.color], [99, 'left', '#000']);
    assert.deepEqual([title1.x, title1.y], [159, 124]);
    assert.deepEqual([cancelBlit.x, cancelBlit.y], [220, 380]);
    const noFont = planMinimapDrawList(plan, [[note], [room], [current]], cancel);
    const rawTitle = noFont.ops.find((op) => op.op === 'textLine');
    assert.deepEqual([rawTitle.x, rawTitle.align], [120, 'right']);
  });

  it('minimap unavailable plan paints nothing', () => {
    assert.equal(planMinimapDrawList({ available: false }, []).ops.length, 0);
    assert.equal(planMinimapDrawList(null, []).ops.length, 0);
  });

  it('popup: known keyword box with centered heading/subject; unknown id is explicit', () => {
    const list = planPopupDrawList({ keywordId: 0 }, fontStub);
    assertFrozenList(list);
    const [fill, stroke, heading, subject] = list.ops;
    assert.deepEqual(
      { op: fill.op, x: fill.x, y: fill.y, w: fill.w, h: fill.h, color: fill.color },
      { op: 'fillRect', x: 78, y: 140, w: 84, h: 44, color: '#000' },
    );
    assert.deepEqual({ ...stroke }, { op: 'strokeRect', x: 78, y: 140, w: 84, h: 44, color: '#aaa' });
    assert.equal(heading.text, '키워드 입수');
    assert.equal(subject.text, '의문의 초대');
    assert.deepEqual([heading.x, heading.y, heading.align], [90, 148, 'left']);
    assert.deepEqual([subject.y], [164]);
    const unknown = planPopupDrawList({ keywordId: 999 }, fontStub);
    assert.equal(unknown.ops.at(-1).text, '알 수 없는 키워드 999');
    const noFont = planPopupDrawList({ keywordId: 79 });
    const rawHeading = noFont.ops.find((op) => op.op === 'textLine');
    assert.deepEqual([rawHeading.x, rawHeading.align], [120, 'center']);
  });
});

describe('planStatusDrawList', () => {
  it('clear + centered lines at 22px pitch from y150', () => {
    const list = planStatusDrawList({ lines: ['one', 'two'] });
    assertFrozenList(list);
    assert.deepEqual(list.ops.map((op) => op.op), ['clear', 'textLine', 'textLine']);
    assert.deepEqual(
      list.ops.slice(1).map((op) => [op.text, op.x, op.y, op.align]),
      [['one', 120, 150, 'center'], ['two', 120, 172, 'center']],
    );
  });
});
