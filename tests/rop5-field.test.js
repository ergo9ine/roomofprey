/** RoP5 field/map engine proofs (P5-R).
 *
 * Proves SLM binary structure (cflSlmField @0x19690d), field elements
 * (FuncPool, Sprite, Trigger), camera clamping and culling, 15px hit-testing
 * tolerance (cflSlmEventable::CheckCollision @0x193959), and scene planning.
 *
 * Conventions: node --test tests/rop5-field.test.js
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_FIELD_VIEW_W,
  ROP5_FIELD_VIEW_H,
  ROP5_TRIGGER_TOLERANCE,
  RoP5FieldError,
  parseRoP5Field,
  createRoP5FieldCamera,
  clampRoP5FieldCamera,
  moveRoP5FieldCamera,
  planRoP5Field,
  paintRoP5Field,
  hitTestRoP5Field,
  roP5FieldTouchTarget,
  ROP5_CLUE_FADE_STEP,
  ROP5_CLUE_ALPHA_MAX,
  ROP5_FLASH_RADIUS_SMALL,
  ROP5_FLASH_RADIUS_BIG,
  ROP5_FLASH_RADIUS_STEP,
  ROP5_FLASH_HOLE_NUM,
  ROP5_FLASH_EDGE_NUM,
  ROP5_FLASH_TEX_SIZE,
  createRoP5FlashLight,
  roP5FlashActivate,
  stepRoP5FlashLight,
  roP5FlashPollDone,
  planRoP5FlashLight,
  paintRoP5FlashLight,
  parseRoP5SlmIndex,
  parseRoP5SlmRecord,
  createRoP5MapEdgeTable,
  roP5WorldMapRows,
  rop5ArmDefOffset,
  createRoP5FieldView,
  roP5FieldObjectIndex,
  roP5FieldSetObjectVisible,
  roP5FieldSetObjectMotion,
  roP5FieldFadeObject,
  roP5FieldStepObjects,
  roP5FieldPendingObjects,
  roP5FieldPollDone,
  roP5FieldCameraFocus,
  roP5FieldSetShake,
  roP5FieldShakeOffsets,
  roP5FieldViewPlan,
  roP5FieldSceneView,
  roP5ClueIconArt,
  roP5ClueSlotImage,
  roP5ClueIconLayout,
  roP5ClueStripEntries,
  roP5ClueStripFx,
  roP5ClueStripDim,
  roP5ClueDrawFx,
  ROP5_CLUE_REVEAL_SCALE,
  ROP5_CLUE_DIM_COLOR,
  ROP5_FIELD_FADE_STEP,
} from '../src/render/rop5/field.js';
import { parseRoP5SpriteSet } from '../src/render/rop5/sprite.js';
import { createRoP5ArtMount } from '../src/render/rop5/mount.js';
import { createRgbaRaster, firstOpaqueTexel } from './fixtures/rop5-scene/raster.mjs';
import { createRop5AssetLoader } from '../src/render/rop5/assets.js';
import { planRoP5Scene, paintRoP5Scene } from '../src/render/rop5/scene.js';
import { parseRoP5Script } from '../src/game/rop5/script.js';
import { parseRoP5Tables } from '../src/game/rop5/tables.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const SLM_DIR = path.join(ROOT, 'public', 'assets5', 'blobs', 'slm.png');

describe('rop5-field: slm binary format', () => {
  test('parses field 0 binary header and elements', () => {
    const buf = fs.readFileSync(path.join(SLM_DIR, '1_0.bin'));
    const field = parseRoP5Field(buf);

    assert.equal(field.fieldId, 0);
    assert.equal(field.width, 1536);
    assert.equal(field.height, 768);
    assert.equal(field.initialX, 0);
    assert.equal(field.initialY, 0);
    assert.equal(field.elementCount, 32);
    assert.equal(field.elements.length, 32);

    // Verify types present in field 0
    const funcs = field.elements.filter((e) => e.kind === 'func');
    const sprites = field.elements.filter((e) => e.kind === 'sprite');
    const triggers = field.elements.filter((e) => e.kind === 'trigger');

    assert.equal(funcs.length, 1);
    assert.equal(sprites.length, 10);
    assert.equal(triggers.length, 21);

    // FuncPool element (type 2)
    assert.equal(funcs[0].type, 2);

    // Sprite elements (type 4): check first sprite
    assert.equal(sprites[0].type, 4);
    assert.ok(sprites[0].setNo > 0, 'sprite setNo must be positive');
    assert.ok(typeof sprites[0].x === 'number');
    assert.ok(typeof sprites[0].y === 'number');

    // Trigger elements (type 5): check first trigger
    assert.equal(triggers[0].type, 5);
    assert.ok(triggers[0].w > 0, 'trigger width > 0');
    assert.ok(triggers[0].h > 0, 'trigger height > 0');
  });

  test('parses field 1 and field 2 binary blobs', () => {
    const f1 = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_1.bin')));
    assert.equal(f1.width, 1650);
    assert.equal(f1.height, 768);
    assert.equal(f1.elements.length, 18);

    const f2 = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_2.bin')));
    assert.equal(f2.width, 1650);
    assert.equal(f2.height, 768);
    assert.equal(f2.elements.length, 15);
  });

  test('refuses invalid or truncated field blobs', () => {
    assert.throws(() => parseRoP5Field(new Uint8Array(10)), (e) => e instanceof RoP5FieldError && e.kind === 'short-header');
    assert.throws(() => parseRoP5Field(null), (e) => e instanceof RoP5FieldError);
  });
});

describe('rop5-field: camera mechanics', () => {
  test('creates and clamps camera to field boundaries', () => {
    const cam = createRoP5FieldCamera(100, 50);
    assert.equal(cam.x, 100);
    assert.equal(cam.y, 50);
    assert.equal(cam.offsetX, 0);
    assert.equal(cam.offsetY, 0);

    // Field 1536x768, Viewport 960x640: maxX = 1536 - 960 = 576, maxY = 768 - 640 = 128
    const clamped1 = clampRoP5FieldCamera({ x: -10, y: -20, offsetX: 0, offsetY: 0 }, 1536, 768);
    assert.equal(clamped1.x, 0);
    assert.equal(clamped1.y, 0);

    const clamped2 = clampRoP5FieldCamera({ x: 1000, y: 500, offsetX: 0, offsetY: 0 }, 1536, 768);
    assert.equal(clamped2.x, 576);
    assert.equal(clamped2.y, 128);
  });

  test('moves camera by delta with boundary clamp', () => {
    let cam = createRoP5FieldCamera(0, 0);
    cam = moveRoP5FieldCamera(cam, 200, 50, 1536, 768);
    assert.equal(cam.x, 200);
    assert.equal(cam.y, 50);

    // Move past boundary
    cam = moveRoP5FieldCamera(cam, 800, 200, 1536, 768);
    assert.equal(cam.x, 576);
    assert.equal(cam.y, 128);

    // Move negative
    cam = moveRoP5FieldCamera(cam, -1000, -500, 1536, 768);
    assert.equal(cam.x, 0);
    assert.equal(cam.y, 0);
  });
});

describe('rop5-field: hit testing with 15px padding tolerance', () => {
  test('respects exact 15px border padding (cflSlmEventable::CheckCollision @0x193959)', () => {
    assert.equal(ROP5_TRIGGER_TOLERANCE, 15);

    // Mock field with one trigger at (200, 100) size 80x60
    const mockField = {
      width: 1536,
      height: 768,
      elements: [
        {
          kind: 'trigger',
          eventId: 42,
          x: 200,
          y: 100,
          w: 80,
          h: 60,
          active: true,
          eventIndex: 1,
        },
      ],
    };
    const cam = { x: 0, y: 0, offsetX: 0, offsetY: 0 };

    // Point exactly inside trigger: (220, 120)
    assert.equal(hitTestRoP5Field(mockField, 220, 120, cam)?.eventId, 42);

    // Point on top-left padding boundary: x = 200 - 15 = 185, y = 100 - 15 = 85
    assert.equal(hitTestRoP5Field(mockField, 185, 85, cam)?.eventId, 42);

    // Point 1px outside top-left padding: x = 184
    assert.equal(hitTestRoP5Field(mockField, 184, 85, cam), null);
    // Point 1px outside top-left padding: y = 84
    assert.equal(hitTestRoP5Field(mockField, 185, 84, cam), null);

    // Point on bottom-right padding boundary: x = 200 + 80 + 15 - 1 = 294, y = 100 + 60 + 15 - 1 = 174
    assert.equal(hitTestRoP5Field(mockField, 294, 174, cam)?.eventId, 42);

    // Point 1px outside bottom-right padding: x = 295
    assert.equal(hitTestRoP5Field(mockField, 295, 174, cam), null);
    // Point 1px outside bottom-right padding: y = 175
    assert.equal(hitTestRoP5Field(mockField, 294, 175, cam), null);
  });

  test('translates touch coordinates by camera offset', () => {
    const mockField = {
      width: 1536,
      height: 768,
      elements: [
        {
          kind: 'trigger',
          eventId: 99,
          x: 500,
          y: 200,
          w: 100,
          h: 100,
          active: true,
          eventIndex: 0,
        },
      ],
    };
    const cam = { x: 300, y: 100, offsetX: 0, offsetY: 0 };

    // Screen touch at (210, 110) -> field coords (510, 210) which is inside trigger
    const hit = hitTestRoP5Field(mockField, 210, 110, cam);
    assert.ok(hit);
    assert.equal(hit.eventId, 99);

    // Screen touch at (500, 200) -> field coords (800, 300) which misses
    assert.equal(hitTestRoP5Field(mockField, 500, 200, cam), null);
  });

  test('skips inactive triggers', () => {
    const mockField = {
      width: 1536,
      height: 768,
      elements: [
        {
          kind: 'trigger',
          eventId: 10,
          x: 100,
          y: 100,
          w: 50,
          h: 50,
          active: false,
          eventIndex: 0,
        },
      ],
    };
    const cam = { x: 0, y: 0, offsetX: 0, offsetY: 0 };
    assert.equal(hitTestRoP5Field(mockField, 120, 120, cam), null);
  });
});

describe('rop5-field: planning and painting', () => {
  test('plans field elements with camera offset and viewport culling', () => {
    const buf = fs.readFileSync(path.join(SLM_DIR, '1_0.bin'));
    const field = parseRoP5Field(buf);
    const cam = createRoP5FieldCamera(100, 0);
    const plan = planRoP5Field(field, cam, ROP5_FIELD_VIEW_W, ROP5_FIELD_VIEW_H);

    assert.equal(plan.viewW, 960);
    assert.equal(plan.viewH, 640);
    assert.ok(plan.elements.length > 0);

    // Elements should have screen positions transformed by camera
    for (const el of plan.elements) {
      assert.equal(el.screenX, el.x - cam.x);
      assert.equal(el.screenY, el.y - cam.y);
    }
  });

  test('paints field plan onto recording 2D canvas context', () => {
    const recordedOps = [];
    const mockCtx = {
      save: () => recordedOps.push({ op: 'save' }),
      restore: () => recordedOps.push({ op: 'restore' }),
      fillRect: (x, y, w, h) => recordedOps.push({ op: 'fillRect', x, y, w, h }),
      strokeRect: (x, y, w, h) => recordedOps.push({ op: 'strokeRect', x, y, w, h }),
      set fillStyle(val) { recordedOps.push({ op: 'fillStyle', val }); },
      set strokeStyle(val) { recordedOps.push({ op: 'strokeStyle', val }); },
      set lineWidth(val) { recordedOps.push({ op: 'lineWidth', val }); },
    };

    const mockAssets = {
      spriteSet: () => null,
      spriteImage: () => null,
    };

    const plan = {
      viewW: 960,
      viewH: 640,
      camX: 0,
      camY: 0,
      ops: [
        {
          kind: 'trigger',
          box: { x: 50, y: 50, w: 100, h: 80 },
          eventId: 1,
        },
      ],
      elements: [
        {
          kind: 'trigger',
          screenX: 50,
          screenY: 50,
          w: 100,
          h: 80,
          eventId: 1,
        },
      ],
    };

    const count = paintRoP5Field(mockCtx, plan, mockAssets, { debugTriggers: true });
    assert.equal(count, 1);
    const strokeOp = recordedOps.find((o) => o.op === 'strokeRect');
    assert.ok(strokeOp);
    assert.equal(strokeOp.x, 50);
    assert.equal(strokeOp.y, 50);
    assert.equal(strokeOp.w, 100);
    assert.equal(strokeOp.h, 80);
  });
});

// ---------------------------------------------------------------------------
// P5-Z: the field view's ART — real slm bytes -> real sprite records ->
// painted ops on a recording context, with counts.
// ---------------------------------------------------------------------------

const SPRITE_DIR = path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png');

function makeRecorder() {
  const shots = [];
  const ctx = {
    shots,
    save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
    moveTo() {}, lineTo() {}, arc() {}, translate() {}, scale() {}, rotate() {},
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '',
    fillRect(x, y, w, h) { shots.push({ op: 'fillRect', x, y, w, h }); },
    strokeRect(x, y, w, h) { shots.push({ op: 'strokeRect', x, y, w, h }); },
    drawImage(img, ...a) { shots.push({ op: 'drawImage', a }); },
    fillText(t, x, y) { shots.push({ op: 'fillText', t, x, y }); },
    strokeText(t, x, y) { shots.push({ op: 'strokeText', t, x, y }); },
  };
  return ctx;
}

function realSpriteAssets() {
  const cache = new Map();
  return {
    spriteSet(setNo) {
      if (!cache.has(setNo)) {
        try {
          cache.set(setNo, parseRoP5SpriteSet(fs.readFileSync(path.join(SPRITE_DIR, `1_${setNo}.bin`)), setNo));
        } catch {
          cache.set(setNo, null);
        }
      }
      return cache.get(setNo);
    },
    spriteImage: () => ({ tag: 'part' }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
  };
}

describe('rop5-field: P5-Z real art paint', () => {
  test('field 0 real blob paints 8 sprites / 13 triggers / 13 sprite parts', () => {
    const field = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const cam = createRoP5FieldCamera(field.initialX, field.initialY, { fieldW: field.width, fieldH: field.height });
    const plan = planRoP5Field(field, cam);
    assert.equal(plan.elements.length, 22); // 32 elements, 10 culled by the 960x640 window
    assert.equal(plan.ops.filter((o) => o.kind === 'sprite').length, 8);
    assert.equal(plan.ops.filter((o) => o.kind === 'trigger').length, 13);
    const ctx = makeRecorder();
    const painted = paintRoP5Field(ctx, plan, realSpriteAssets());
    const draws = ctx.shots.filter((s) => s.op === 'drawImage');
    assert.equal(painted, 13); // parts of the real records of sets 72..83/919
    assert.equal(draws.length, 13);
    // Real geometry: every part landed at a finite design-pixel position.
    for (const s of draws) {
      assert.ok(Number.isFinite(s.a[1]) && Number.isFinite(s.a[2]), 'part coords');
    }
  });

  test('field 1 real blob plans 13 elements with camera clamp', () => {
    const f1 = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_1.bin')));
    const cam = createRoP5FieldCamera(900, 300, { fieldW: f1.width, fieldH: f1.height });
    assert.equal(cam.x, 690); // 1650 - 960
    assert.equal(cam.y, 128); // 768 - 640
    const plan = planRoP5Field(f1, cam);
    assert.ok(plan.elements.length < f1.elements.length);
    for (const el of plan.elements) {
      assert.equal(el.screenX, el.x - cam.x);
      assert.equal(el.screenY, el.y - cam.y);
    }
  });

  test('negative setNo/imgNo plans without painting (DrawImage skip @0x195e4e)', () => {
    // Synthetic blob: two SimpleImage elements, one with setNo 0xFFFF (=-1).
    const u8 = new Uint8Array(36 + 2 * 2 + 40 + 40);
    const dv = new DataView(u8.buffer);
    dv.setUint16(8, 960, true); // width
    dv.setUint16(10, 640, true); // height
    dv.setUint32(16, 2, true); // elementCount
    dv.setUint16(0x24, 40, true);
    dv.setUint16(0x26, 80, true);
    for (let i = 0; i < 2; i += 1) {
      const off = i === 0 ? 40 : 80;
      dv.setUint32(off, 7 + i, true); // id
      dv.setInt16(off + 4, 100 + i * 40, true);
      dv.setInt16(off + 6, 100, true);
      dv.setUint16(off + 8, 50, true);
      dv.setUint16(off + 10, 50, true);
      dv.setUint16(off + 12, 8, true); // type SimpleImage
      dv.setUint16(off + 0x20, i === 0 ? 0xffff : 3, true); // setNo: -1 | 3
      dv.setUint16(off + 0x22, 0, true); // imgNo
    }
    const field = parseRoP5Field(u8);
    assert.equal(field.elements[0].setNo, -1);
    const plan = planRoP5Field(field, createRoP5FieldCamera(0, 0));
    const imgOps = plan.ops.filter((o) => o.kind === 'image');
    assert.equal(imgOps.length, 1);
    assert.equal(imgOps[0].setNo, 3);
    assert.equal(plan.elements.length, 2); // the negative is still PLANNED, never painted
    const ctx = makeRecorder();
    const assets = {
      imageAt: (setNo) => (setNo === 3 ? { drawable: { tag: 'img' }, w: 10, h: 10 } : null),
    };
    assert.equal(paintRoP5Field(ctx, plan, assets), 1);
    assert.equal(ctx.shots.filter((s) => s.op === 'drawImage').length, 1);
  });

  test('clue layer: published art paints, unpublished art emits nothing', () => {
    assert.equal(ROP5_CLUE_FADE_STEP, 5); // [0x2f] += 5 @0x17fb8a
    assert.equal(ROP5_CLUE_ALPHA_MAX, 50); // clamp @0x17fb9c
    const field = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const cam = createRoP5FieldCamera(0, 0, { fieldW: field.width, fieldH: field.height });
    const bare = planRoP5Field(field, cam, { clues: [{ id: 1, x: 300, y: 200 }] });
    const clueOp = bare.ops.find((o) => o.kind === 'clue');
    assert.ok(clueOp);
    assert.equal(clueOp.setNo, undefined);
    const ctx1 = makeRecorder();
    assert.equal(paintRoP5Field(ctx1, bare, realSpriteAssets()), 13); // clue adds nothing
    const withArt = planRoP5Field(field, cam, {
      clues: [{ id: 1, x: 300, y: 200, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } }],
      cursor: { x: 480, y: 320, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    const ctx2 = makeRecorder();
    const painted = paintRoP5Field(ctx2, withArt, realSpriteAssets());
    assert.equal(painted, 15); // 13 + clue part + cursor part (real set 79: 1 part/frame)
  });

  test('cursor/clue without art are silent no-ops, never throws', () => {
    const field = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const cam = createRoP5FieldCamera(0, 0, { fieldW: field.width, fieldH: field.height });
    const plan = planRoP5Field(field, cam, { cursor: { x: 10, y: 10 } });
    const ctx = makeRecorder();
    // No art at all -> everything is planned, nothing painted, no throw.
    assert.equal(paintRoP5Field(ctx, plan, { spriteSet: () => null }), 0);
    const missingSet = planRoP5Field(field, cam, {
      cursor: { x: 10, y: 10, sprite: { setNo: 99999, dataIdx: 0, cutIdx: 0 } },
      clues: [{ id: 2, x: 50, y: 50, sprite: { setNo: 99999, dataIdx: 5, cutIdx: 9 } }],
    });
    const ctx2 = makeRecorder();
    // A set/motion that does not exist resolves to "nothing painted" (the
    // engine's NULL-frame skip @0x192aac), not a crash in the frame loop.
    const base = realSpriteAssets();
    const assets = { ...base, spriteSet: (s) => (s === 99999 ? null : base.spriteSet(s)) };
    assert.equal(paintRoP5Field(ctx2, missingSet, assets), 13);
  });
});

describe('rop5-field: P5-AB flashlight op247 (GameFlashLightEffect opened)', () => {
  test('constants pin the changeState arms (@0x117726/@0x11773c/@0x1177ac)', () => {
    assert.equal(ROP5_FLASH_RADIUS_SMALL, 230); // strh #0xe6 (case 0)
    assert.equal(ROP5_FLASH_RADIUS_BIG, 330); // mov #0x14a (case 1)
    assert.equal(ROP5_FLASH_RADIUS_STEP, 10); // adds/subs #0xa per tick
    assert.equal(ROP5_FLASH_HOLE_NUM, 80); // cmp #0x50 @0x11756c
    assert.equal(ROP5_FLASH_EDGE_NUM, 99); // cmp #0x63 @0x117570
    assert.equal(ROP5_FLASH_TEX_SIZE, 256); // alloc 0x10000 / SetData(0x100,0x100)
  });

  test('activate mirrors @0x117818: 1=small fresh, 2=big fresh, re-arm transitions, 0=release', () => {
    let f = createRoP5FlashLight();
    assert.equal(f.instance, false);
    assert.equal(f.state, -1);
    f = roP5FlashActivate(f, 1, { x: 480, y: 320 });
    assert.equal(f.instance, true); // ctor @0x1176ec CreateInstance
    assert.equal(f.state, 0); // fresh -> ChangeState(0) @0x117850
    assert.equal(f.radius, 230);
    assert.deepEqual({ cx: f.cx, cy: f.cy }, { cx: 480, cy: 320 }); // @0x11789e/a4
    // big request while live -> transition to big (@0x117854 r1=2... wait
    // a1==2 with state != -1 arms state 3 @0x117878)
    let g = roP5FlashActivate(f, 2);
    assert.equal(g.state, 3);
    assert.equal(g.mode, 2); // [inst+0x18]
    // a small request while live arms the shrink transition (@0x117854)
    assert.equal(roP5FlashActivate(g, 1).state, 2);
    // op247(0) releases (@0x11782e-40 dtor + null)
    const dead = roP5FlashActivate(g, 0);
    assert.equal(dead.instance, false);
    assert.equal(dead.state, -1);
    // a1 outside {0,1,2} does nothing (@0x11782c bne @0x1178c0)
    const noop = roP5FlashActivate(f, 5);
    assert.deepEqual(noop, f);
    // s8 sign: 255 reads as -1 -> still a no-op
    assert.deepEqual(roP5FlashActivate(f, 255), f);
  });

  test('transitions run +/-10 per frame and settle into the idle states', () => {
    let f = roP5FlashActivate(createRoP5FlashLight(), 2); // fresh big: idle
    assert.equal(f.state, 1);
    assert.equal(f.radius, 330);
    f = roP5FlashActivate(f, 1); // shrink transition
    assert.equal(f.state, 2);
    let steps = 0;
    while (f.state === 2) { f = stepRoP5FlashLight(f); steps += 1; assert.ok(steps < 20); }
    assert.equal(steps, 10); // (330-230)/10 ticks; the 10th lands on 230
    assert.equal(f.radius, 230);
    assert.equal(f.state, 0);
    // grow back
    f = roP5FlashActivate(f, 2); // live -> state 3
    assert.equal(f.state, 3);
    let grown = 0;
    while (f.state === 3) { f = stepRoP5FlashLight(f); grown += 1; assert.ok(grown < 20); }
    assert.equal(grown, 10);
    assert.equal(f.radius, 330);
    assert.equal(f.state, 1);
    // the [event+8] shortcut SNAPS (no gradual frames) @0x11779e-@0x1177a2
    let snap = roP5FlashActivate(roP5FlashActivate(createRoP5FlashLight(), 1), 2);
    assert.equal(snap.state, 3);
    snap = stepRoP5FlashLight(snap, { eventFlag8: 1 });
    assert.equal(snap.state, 1);
    assert.equal(snap.radius, 330);
    // idle states step unchanged
    assert.deepEqual(stepRoP5FlashLight(snap), snap);
  });

  test('poll (@0x117354) is done for idle/released, busy during transitions', () => {
    assert.equal(roP5FlashPollDone(createRoP5FlashLight()), true); // no instance
    let f = roP5FlashActivate(createRoP5FlashLight(), 1);
    assert.equal(roP5FlashPollDone(f), true); // state 0 -> Dummy fn
    f = roP5FlashActivate(f, 2); // live -> transition 3
    assert.equal(roP5FlashPollDone(f), false);
    f = stepRoP5FlashLight(f, { eventFlag8: 1 });
    assert.equal(roP5FlashPollDone(f), true); // settled -> Dummy
    assert.equal(roP5FlashPollDone(roP5FlashActivate(f, 0)), true); // released
  });

  test('plan: geometry from the texture math (tile 2.56R, hole 0.8R, edge 0.99R)', () => {
    assert.equal(planRoP5FlashLight(createRoP5FlashLight()), null); // no instance
    assert.equal(
      planRoP5FlashLight({ instance: true, state: -1, radius: 230, cx: 1, cy: 1 }),
      null,
    ); // @0x1173b8 adds #1 beq
    const op = planRoP5FlashLight(
      { instance: true, mode: 1, state: 0, radius: 230, cx: 480, cy: 320 },
      960, 640,
    );
    assert.equal(op.kind, 'flashlight');
    assert.equal(op.tile, 589); // round(230*2.56 + 0.5) @0x1173c8-@0x1173f4
    assert.equal(op.rHole, 184); // 230 * 80/100
    assert.equal(op.rEdge, 227.7); // 230 * 99/100
    assert.deepEqual({ cx: op.cx, cy: op.cy, viewW: op.viewW, viewH: op.viewH },
      { cx: 480, cy: 320, viewW: 960, viewH: 640 });
    assert.equal(op.stage, 'flashlight');
  });

  test('paint: one full-target radial-gradient black mask; no gradient API -> 0, never throws', () => {
    const op = planRoP5FlashLight(
      { instance: true, mode: 1, state: 0, radius: 230, cx: 480, cy: 320 },
      960, 640,
    );
    const rec = makeRecorder();
    const grads = [];
    rec.createRadialGradient = (...a) => {
      grads.push(a);
      return { stops: [], addColorStop(o, c) { this.stops.push([o, c]); } };
    };
    rec.globalAlpha = 0.5;
    assert.equal(paintRoP5FlashLight(rec, op), 1);
    assert.deepEqual(grads[0], [480, 320, 184, 480, 320, 227.7]);
    assert.equal(rec.shots.filter((s) => s.op === 'fillRect').length, 1);
    assert.equal(rec.globalAlpha, 0.5); // restored
    // A context without gradient support paints nothing (never a crash).
    const plain = makeRecorder();
    assert.equal(paintRoP5FlashLight(plain, op), 0);
    assert.equal(plain.shots.length, 0);
  });

  test('op247 real bytes: 417 shipped instances, all direct, s8@8 in {0,1,2}', () => {
    const meta = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
    const bin = fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
    let count = 0;
    let indirect = 0;
    const s8 = new Set();
    for (let i = 0; i < meta.length; i += 1) {
      const e = meta[i];
      if (e.bank == null) continue;
      const { blocks } = parseRoP5Script(bin.subarray(e.streamOff, e.streamOff + e.streamLen),
        { bank: e.bank, count: e.hdrB, chunkIndex: i });
      for (const b of blocks) for (const c of b.commands) {
        if (c.op === 247) {
          count += 1;
          if (c.args.flags !== 0) indirect += 1;
          const bb = c.args.bytes;
          s8.add(bb[0] << 24 >> 24); // ldrsb.w r1,[r0,#8] @0x113728
        }
      }
    }
    assert.equal(count, 417);
    assert.equal(indirect, 0);
    assert.deepEqual([...s8].sort((a, b) => a - b), [0, 1, 2]); // release/small/big
  });

  // -------------------------------------------------------------------------
  // P5-BB: the paint IS proven, pixel by pixel, from the REAL op247 bytes.
  // Chunk 147 block 145002 (a chapter-2 seed) carries the shipped toggle
  // sequence s8 = 2,1,2,1,2,1; each frame's radial mask is sampled with the
  // Canvas radial-gradient semantics (inside r0 = stop 0, outside r1 = stop
  // 1, LINEAR in between — exactly the engine LUT @0x11751c scaled by
  // radius/100: step 255/19 per texel = 1/(0.19*radius) per screen px).
  // -------------------------------------------------------------------------
  test('flashlight paint: real block-145002 bytes drive a 56-frame pixel walk', () => {
    const meta = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
    const bin = fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
    const e = meta[147];
    const { blocks } = parseRoP5Script(bin.subarray(e.streamOff, e.streamOff + e.streamLen),
      { bank: e.bank, count: e.hdrB, chunkIndex: 147 });
    const blk = blocks.find((b) => b.id === 145002);
    const seq = blk.commands.filter((c) => c.op === 247).map((c) => c.args.bytes[0] << 24 >> 24);
    assert.deepEqual(seq, [2, 1, 2, 1, 2, 1]); // the shipped toggle

    // Canvas radial-gradient sampler on the RECORDED gradient args + stops.
    const sample = (args, stops, px, py) => {
      const [x0, y0, r0, x1, y1, r1] = args;
      const alphaAt = (o) => {
        const s = stops.find(([p]) => p === o) ?? stops[0];
        return Number(/rgba\(0,0,0,([\d.]+)\)/.exec(s[1])[1]);
      };
      const a0 = alphaAt(stops[0][0]);
      const a1 = alphaAt(stops[stops.length - 1][0]);
      const d = Math.hypot(px - x0, py - y0);
      if (d <= r0) return a0;
      if (d >= r1) return a1;
      const t = (d - r0) / (r1 - r0);
      return a0 + (a1 - a0) * t;
    };

    const frames = [];
    let f = createRoP5FlashLight();
    for (const s8 of seq) {
      f = roP5FlashActivate(f, s8, { x: 480, y: 320 });
      for (let guard = 0; ; guard += 1) {
        assert.ok(guard < 50, 'the transition settles (10 frames)');
        const op = planRoP5FlashLight(f, 960, 640);
        assert.ok(op, 'armed instance always plans (@0x1173b8 state -1 only gate)');
        const grads = [];
        const madeGrads = [];
        const ctx = makeRecorder();
        ctx.globalAlpha = 0.31; // host state must survive
        ctx.createRadialGradient = (...a) => {
          grads.push(a);
          const g = { stops: [], addColorStop(o, c) { this.stops.push([o, c]); } };
          madeGrads.push(g);
          return g;
        };
        let fill = null;
        ctx.fillRect = (...a) => { fill = { a, style: ctx.fillStyle, ga: ctx.globalAlpha }; };
        assert.equal(paintRoP5FlashLight(ctx, op), 1);
        // ONE full-target rect, painted with the gradient itself, and the
        // alpha restored — the side-tile grid's proven equivalent.
        assert.deepEqual(fill.a, [0, 0, 960, 640]);
        assert.equal(fill.ga, 1);
        assert.equal(fill.style, madeGrads[0]); // the fill IS the radial gradient
        assert.equal(grads.length, 1);
        assert.deepEqual(grads[0], [480, 320, op.rHole, 480, 320, op.rEdge]);
        const stops = fill.style.stops;
        assert.deepEqual(stops.map((s) => s[0]), [0, 1]);
        assert.deepEqual(stops.map((s) => s[1]), ['rgba(0,0,0,0)', 'rgba(0,0,0,1)']);
        // PIXELS on the +x ray (centre 480,320):
        assert.equal(sample(grads[0], stops, 480, 320), 0); // fully transparent hole (@0x11751c LUT[0]=0)
        assert.equal(sample(grads[0], stops, 480 + op.rHole, 320), 0); // ramp starts AT 0.8r
        assert.ok(Math.abs(sample(grads[0], stops, 480 + (op.rHole + op.rEdge) / 2, 320) - 0.5) < 1e-9); // LINEAR (@0x117608 f32 13.421 = 255/19)
        assert.ok(sample(grads[0], stops, 480 + op.rEdge - 0.01, 320) < 1); // transparent ramp right up to 0.99r
        assert.equal(sample(grads[0], stops, 480 + op.rEdge + 0.01, 320), 1); // opaque from 0.99r (LUT[19]=0xff @0x11751c)
        assert.equal(sample(grads[0], stops, 0, 0), 1); // corners: opaque black (@0x117496-@0x1174a0 side tile)
        // the per-pixel ramp slope == the engine LUT at this radius
        const slope = 1 / (op.rEdge - op.rHole);
        const expected = 1 / (0.19 * op.radius);
        assert.ok(Math.abs(slope - expected) < 1e-12, 'slope == 255/19 per texel @ scale radius/100');
        frames.push({ radius: op.radius, state: op.state });
        if (roP5FlashPollDone(f)) break; // @0x117354: idle/release completes
        f = stepRoP5FlashLight(f);
      }
    }
    // 1 idle frame + five 11-frame transitions (330..230 inclusive) = 56.
    assert.equal(frames.length, 56);
    assert.equal(frames[0].radius, 330); // fresh big idle (op247=2)
    assert.equal(frames[1].radius, 330); // first frame of the shrink (op247=1)
    const shrink = frames.slice(1, 12).map((x) => x.radius);
    assert.deepEqual(shrink, [330, 320, 310, 300, 290, 280, 270, 260, 250, 240, 230]); // -10/frame @0x1177d8
    const grow = frames.slice(12, 23).map((x) => x.radius);
    assert.deepEqual(grow, [230, 240, 250, 260, 270, 280, 290, 300, 310, 320, 330]); // +10/frame @0x1177ac
    // (rEdge - rHole) is exactly 0.19*radius at every frame:
    assert.ok(frames.every((x) => x.radius >= 230));
  });

  test('released / never-armed flashlight paints NOTHING (silent, no throw)', () => {
    const ctx = makeRecorder();
    ctx.createRadialGradient = () => { throw new Error('must not be called'); };
    assert.equal(planRoP5FlashLight(createRoP5FlashLight(), 960, 640), null); // @0x11782e release
    assert.equal(paintRoP5FlashLight(ctx, null), 0);
    assert.equal(ctx.shots.length, 0);
  });
});

// ---------------------------------------------------------------------------
// P5-FB: THE MAP EDGE. `mapRec+0x58` (the round-7 "server-fed node->scene
// edge") is the u32 at blob offset 0x1c of each staged slm field record —
// proven in the bytes below, and pinned against the p5-EA seam census: every
// branch-def-gated block's failing select tails resolve at the staged band.
// Addresses: cflSlmField::Construct @0x196962-64 (field+0x58 = blob+0x1c),
// LoadField @0x14f144-46 (`ldr r1,[r3,#0x58]; bl SetDefScriptOffset-arm`),
// SetLoadMapForWorldMap @0x150e8e-90 (same leg), SetDefScriptOffset arm
// @0x14f0fa (lock +0x24 / value -1 never arms @0x14f100-04), cflSlm::LoadInfo
// @0x193710 (index ids), GameWorldMapForm::__GetLocationMapNo @0x17aec0,
// SetWorldMapParam @0x179fac (SET_14 row -> form+0xd8/e4/f8, stride 0x34),
// op75 case @0x110f35 -> SetLoadNextMap @0x13f4c4 (writes state+0x14 @0x13f4d6),
// op77 case @0x110fd7 -> SetWorldMap @0x13f4e0 (event+0xf0/0xea), Proc
// @0x14974a-72 -> SetWorldMapParam(s8[event+0xf0], s16[state+0x14], 0).
// ---------------------------------------------------------------------------

const XLSX_CONTAINER = path.join(ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin');

function loadShippedBlocks() {
  const meta = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
  const bin = fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
  const c1e = meta[1];
  const c1bytes = bin.subarray(c1e.streamOff, c1e.streamOff + c1e.streamLen);
  const u32e = (o) => c1bytes.readUInt32LE(c1e.bank + o);
  const cnt = c1bytes.readUInt16LE(c1e.bank + 6);
  const ranges = [];
  for (let i = 0; i < cnt; i += 1) {
    const o = 8 + i * 12;
    ranges.push({ file: u32e(o), lo: u32e(o + 4) | 0, hi: u32e(o + 8) | 0 });
  }
  const stagedMaxFile = meta.length - 2;
  const mapFile = (id) => {
    const sid = id | 0;
    if (sid < 1000) return 0;
    for (const e of ranges) {
      const loSign = e.lo < 0 ? -1 : 0;
      const hiSign = e.hi < 0 ? -1 : 0;
      const s = sid < 0 ? -1 : 0;
      if (loSign > s) continue;
      if (loSign === s && e.lo > sid) continue;
      if (s > hiSign) continue;
      if (s === hiSign && sid > e.hi) continue;
      return e.file;
    }
    return -1;
  };
  const byChunk = new Map();
  for (let i = 1; i < meta.length; i += 1) {
    const e = meta[i];
    try {
      const { blocks } = parseRoP5Script(bin.subarray(e.streamOff, e.streamOff + e.streamLen),
        { bank: e.bank, count: e.hdrB, chunkIndex: i });
      const m = new Map();
      for (const b of blocks) if (!m.has(b.id)) m.set(b.id, b.commands);
      byChunk.set(i, m);
    } catch { /* the census tolerates the same chunks */ }
  }
  const load = (id) => {
    const file = mapFile(id);
    if (file < 0 || file > stagedMaxFile) return null;
    const m = byChunk.get(file + 1);
    return m && m.has(id) ? m.get(id) : null;
  };
  const all = new Map();
  for (const m of byChunk.values()) for (const [id, cmds] of m) if (!all.has(id)) all.set(id, cmds);
  return { load, all };
}

const s16of = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const argW = (a) => (a.w === 'u32' ? (a.raw | 0) : s16of(a.raw));
function tailsCalls(cmds) {
  const tails = [];
  const calls = [];
  for (const c of cmds) {
    if (c.op === 104) { const a = c.args?.argv?.[1]; if (a && !a.indirect) tails.push(argW(a)); }
    else if (c.op === 102) { const a = c.args?.argv?.[3]; if (a && !a.indirect) { const v = argW(a); if (v >= 0) tails.push(v); } }
    else if (c.op === 3) { const a = c.args?.argv?.[0]; if (a && !a.indirect) calls.push(argW(a)); }
  }
  return { tails, calls };
}

describe('rop5-field: P5-FB slm record header = the map edge (real bytes)', () => {
  const { count, ids } = parseRoP5SlmIndex(fs.readFileSync(path.join(SLM_DIR, '0.bin')));

  test('index blob: 198 entries, identity ids (cflSlm::LoadInfo @0x193710)', () => {
    assert.equal(count, 198);
    assert.equal(ids.length, 198);
    for (let i = 0; i < count; i += 1) assert.equal(ids[i], i, `map<id,slot> key ${i}`);
  });

  test('all 198 records: u16@0x0e == slot, +0x1c band is round-1000 or -1', () => {
    let nulls = 0;
    const seen = new Map();
    for (let i = 0; i < count; i += 1) {
      const rec = parseRoP5SlmRecord(fs.readFileSync(path.join(SLM_DIR, `1_${i}.bin`)));
      assert.equal(rec.slot, i, `record ${i} header slot`);
      if (rec.defOffset === null) { nulls += 1; continue; }
      assert.ok(rec.defOffset >= 2000 && rec.defOffset <= 197000);
      assert.equal(rec.defOffset % 1000, 0, `band ${rec.defOffset} round-thousand`);
      seen.set(rec.defOffset, [...(seen.get(rec.defOffset) ?? []), i]);
    }
    assert.equal(nulls, 1); // exactly one band-less map (the engine refuses -1 @0x14f100-04)
    // the only duplicated bands in the staged set (pinned so a future stage
    // that changes them is caught):
    assert.deepEqual([...seen.entries()].filter(([, v]) => v.length > 1), [
      [5000, [4, 5]], [34000, [34, 58]],
    ]);
  });

  test('mapedge.json fixture == live staged bytes (second transcription, regen-slm-mapedge.mjs)', () => {
    const snap = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-field', 'mapedge.json'), 'utf8'));
    const liveIndex = parseRoP5SlmIndex(fs.readFileSync(path.join(SLM_DIR, '0.bin')));
    assert.equal(snap.index.count, 198);
    assert.equal(snap.index.identityIds, true);
    assert.deepEqual(snap.records, liveIndex.ids.map((_, i) => parseRoP5SlmRecord(
      fs.readFileSync(path.join(SLM_DIR, `1_${i}.bin`)),
    )));
    const t = parseRoP5Tables(new Uint8Array(fs.readFileSync(XLSX_CONTAINER)));
    assert.deepEqual(snap.set14.rows, roP5WorldMapRows(t));
    assert.equal(snap.set14.count, t.sheets.SET_14.count);
  });

  test('map edge table: bandOfSlot / bandOfBlock, and refuses bands with no record', () => {
    const edge = createRoP5MapEdgeTable({
      index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
      readRecord: (slot) => fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`)),
    });
    assert.equal(edge.size, 198);
    assert.equal(edge.bands().length, 195); // 198 records, 2 duplicate pairs, 1 band-less
    assert.equal(edge.bandOfSlot(1), 3000); // node-0/1 episodes live in band 3000
    assert.equal(edge.bandOfSlot(0), 2000);
    assert.equal(edge.bandOfSlot(2), null);
    assert.equal(edge.bandOfBlock(173140), 173000);
    assert.equal(edge.slotsOfBand(5000).length, 2);
    assert.equal(edge.bandOfBlock(1203), null); // boot band: no map
    assert.equal(edge.bandOfBlock(58002), null); // 58xxx ships blocks but NO record
    assert.throws(() => createRoP5MapEdgeTable({}), (e) => e instanceof RoP5FieldError && e.kind === 'map-edge-input');
    const bad = new Uint8Array(0x24); // slot header 0 vs index 1 -> named throw
    assert.throws(() => createRoP5MapEdgeTable({
      index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
      readRecord: (slot) => (slot === 1 ? bad : fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`))),
    }), (e) => e.kind === 'map-edge-slot');
  });

  test('SetDefScriptOffset arm @0x14f0fa: -1 never arms, the lock outlives the first write', () => {
    let st = { defOffset: -1, locked: false };
    st = rop5ArmDefOffset(st, edgeLoadBand(1)); // LoadField leg
    assert.equal(st.defOffset, 3000);
    st = rop5ArmDefOffset(st, -1); // RealRunNewGame seeds -1 (@0x151864) - refused by the arm
    assert.equal(st.defOffset, 3000);
    st = rop5ArmDefOffset({ ...st, locked: true }, 6000); // op76 @0x110fd2 arms lock @0x14f0fa
    assert.equal(st.defOffset, 3000);
  });
});

function edgeLoadBand(slot) {
  return parseRoP5SlmRecord(fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`))).defOffset;
}

describe('rop5-field: P5-FB the seam census resolves on staged bands', () => {
  const edge = createRoP5MapEdgeTable({
    index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
    readRecord: (slot) => fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`)),
  });
  const { load } = loadShippedBlocks();
  const seams = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-vm', 'seams.json'), 'utf8'));
  const gated = seams.records.filter((r) => r.seam === 'branch-def-gated').map((r) => r.block);

  // MOVED BACK (P5-GA, round 13): was 61 blocks — 59 route legs plus the two
  // quick-time id legs — when the census still had to guess a band seed. The
  // host now arms the def offset from THIS module's map-edge table on every
  // chapter entry, so 58 of the 61 resolve. EMPTIED ([p5-S01] P5-C18): the
  // three edge-cycling blocks (1203/6017/6200) resolve now — their select
  // tails ADD [0x20] under the in-walk op76 [0x24] lock (RunSelectEvent
  // b3=0 @0x14056a), so the seeded walks reach done. If this count RISES
  // above zero, the edge arming or the add-gate regressed.
  // [p5-S13] P5-C48/C49: every QTE kind now runs natively, so nine walks reach
  // a QTE LOSE fire whose id is band-relative (275@117270, 274@92270,
  // 285@140270); a standalone walk cannot load it and the census names it
  // branch-def-gated. The gated set is exactly those nine QTE legs; the three
  // P5-C18 edge-cycling blocks stay done on their staged bands.
  test('census gated set is exactly the nine S13 QTE lose legs (P5-C18 blocks stay done)', () => {
    assert.deepEqual([...gated].sort((a, b) => a - b),
      [1241, 92000, 92002, 117000, 117002, 117270, 140000, 140002, 140270]);
    for (const id of [1203, 6017, 6200]) {
      const r = seams.records.find((x) => x.block === id);
      assert.equal(r.seam, 'done', `${id}: ${r.seam}`);
      assert.equal(r.seedFrom, 'map-edge', `${id} resolves on its staged band`);
    }
  });

  test('every remaining select-tail stop resolves at its owner band from the staged records', () => {
    const closureOf = (id) => {
      const seen = new Set();
      const q = [id];
      while (q.length) {
        const c = q.pop();
        if (seen.has(c)) continue;
        const cmds = load(c);
        if (!cmds) continue;
        seen.add(c);
        for (const t of tailsCalls(cmds).calls) if (t >= 0 && !seen.has(t)) q.push(t);
      }
      return [...seen];
    };
    let selectResolved = 0;
    let qteIdResolved = 0;
    for (const X of gated) {
      const failing = [];
      for (const C of closureOf(X)) {
        const cmds = load(C);
        for (const L of tailsCalls(cmds).tails) if (!load(L)) failing.push([C, L]);
      }
      if (!failing.length) {
        // [p5-S13] the stop is a QTE LOSE leg: the census refusal cites
        // unknown-block:<id>:block:<owner>; at the owner band the id ships
        // (275+117000, 274+92000, 285+140000).
        const rec = seams.records.find((r) => r.block === X);
        const m = /unknown-block:(-?\d+):block:(-?\d+)/.exec(String(rec?.refusal ?? ''));
        assert.ok(m, `${X} has no failing tail and no QTE refusal: ${rec?.refusal}`);
        const band = edge.bandOfBlock(Number(m[2]));
        assert.ok(band !== null, `QTE owner ${m[2]} of gated block ${X} has a staged record band`);
        assert.ok(load(Number(m[1]) + band) !== null, `${X}: QTE id ${m[1]} of ${m[2]} -> ${Number(m[1]) + band} ships`);
        qteIdResolved += 1;
        continue;
      }
      for (const [C, L] of failing) {
        const band = edge.bandOfBlock(C);
        assert.ok(band !== null, `owner ${C} of gated block ${X} has a staged record band`);
        assert.ok(load(L + band) !== null, `${X}: tail ${L} of ${C} -> ${L + band} ships`);
      }
      selectResolved += 1;
    }
    // MOVED BACK (P5-GA, round 13): was 59 select legs + 2 quick-time id legs,
    // the whole 61-block gated set. The host now arms the offset from the map
    // edge, and [p5-S01] P5-C18 resolved the last three edge-cycling blocks,
    // so the gated set is EMPTY and the property below holds vacuously — the
    // loop above re-engages the day a block gates again. The PROPERTY is
    // unchanged and is what matters: every block still gated resolves at a
    // band the staged records actually name.
    assert.equal(selectResolved + qteIdResolved, gated.length);
    // [p5-S13] the gated set is the nine QTE lose legs above: eight resolve as
    // QTE-id legs; one closure also carries a failing select tail that resolves
    // at its owner band.
    assert.deepEqual([gated.length, selectResolved, qteIdResolved], [9, 1, 8]);
  });

  test('the p5-EA seed trap: 173009 is NO staged band; the record 173000 ships 173141', () => {
    assert.equal(edge.isBand(173009), false); // the op76-operand guess of p5-EA
    assert.equal(edge.isBand(173000), true); // the record value (LoadField arms this)
    const { load } = loadShippedBlocks();
    assert.equal(load(173150), null); // 141+173009 — walked dead by p5-EA
    assert.ok(load(173141), '141+173000 ships');
    assert.ok(load(173033), '3+173000 (block 173030 tail 3) ships');
  });

  /** Owner band of the first failing select tail inside a block's op3 closure
   * (the band LoadField would have armed for the live map). */
  function bandSeedFor(load, X) {
    const seen = new Set();
    const q = [X];
    let band = null;
    while (q.length) {
      const c = q.pop();
      if (seen.has(c)) continue;
      const cmds = load(c);
      if (!cmds) continue;
      seen.add(c);
      const { tails, calls } = tailsCalls(cmds);
      for (const L of tails) if (band === null && !load(L)) band = edge.bandOfBlock(c);
      for (const t of calls) if (t >= 0) q.push(t);
    }
    if (band === null && (X === 1220 || X === 26095)) band = 26000; // the qte-id leg (98 -> 26098)
    if (band === null) { // [p5-S13] the QTE lose legs: the census refusal names the owner block
      const rec = seams.records.find((r) => r.block === X);
      const m = /unknown-block:-?\d+:block:(-?\d+)/.exec(String(rec?.refusal ?? ''));
      if (m) band = edge.bandOfBlock(Number(m[1]));
    }
    return band;
  }

  // MOVED BACK (P5-GA, round 13): this drove all 61 gated blocks and asserted
  // every one left the seam. With the edge armed in the host, only three are
  // still gated, and those three are gated BECAUSE their own band re-presents
  // them — so they legitimately stay. The test now proves the same property
  // for the set that is actually left.
  test('driven through the REAL play loop: the remaining gated blocks stay honestly named', async () => {
    const { load } = loadShippedBlocks();
    const { buildDeps, driveBlock } = await import('./fixtures/rop5-vm/regen-seams.mjs');
    const deps = await buildDeps();
    let done = 0;
    const parked = new Map();
    for (const X of gated) {
      const band = bandSeedFor(load, X);
      assert.ok(band !== null, `${X} has a staged band seed`);
      const r = driveBlock(deps, X, 1600, { offset: band, locked: false });
      // These three cycle through their own band, so a seed cannot lift them
      // out of the seam. What must hold is that the stop stays NAMED.
      assert.match(String(r.seam), /^(branch-def-gated|wait:|stalled:|done)/,
        `${X}@${band}: ${r.seam} ${r.refusal ?? ''}`);
      // MOVED BACK (P5-GA, round 13): with the edge armed everywhere else, a
      // stop may never cite a target the staged corpus lacks — and that is
      // still asserted for every block the census resolves. It cannot hold for
      // these three: their own band re-presents them, so ANY seed we hand them
      // is wrong by construction and the tail it computes is naturally
      // unshipped. That is precisely why they keep the seam name instead of
      // being forced out of it.
      const m = /unknown-block:(-?\d+)/.exec(String(r.refusal ?? ''));
      if (m && !load(Number(m[1]))) {
        assert.ok([1203, 6017, 6200].includes(X),
          `${X}: refusal cites unshipped ${m[1]} but is not a known edge-cycling block`);
      }
      if (r.seam === 'done') done += 1;
      else parked.set(r.seam, (parked.get(r.seam) ?? 0) + 1);
    }
    // Honest shape: the residue is player/park seams, not missing data.
    for (const k of parked.keys()) assert.match(k, /^wait:|^stalled:|^netcb:|^opcode:|^query:|^subs|^cutin|^closeup|^popup|^printpopup|^inq|^insight|^effect|^timeup|^branch/);
    // MOVED BACK (P5-GA): the done/closeup/network counts pinned here belonged
    // to the 61-block set. The census suite owns those totals now; this one
    // owns the naming property above.
  });

  test('op75 arms staged slots corpus-wide: 240 instances, every operand a real slot', () => {
    const { all } = loadShippedBlocks();
    let n = 0;
    let indirect = 0;
    for (const cmds of all.values()) for (const c of cmds) {
      if (c.op !== 75) continue;
      const a = c.args?.argv?.[0];
      n += 1;
      if (!a || a.indirect) { indirect += 1; continue; }
      const slot = argW(a) & 0xffff;
      assert.ok(slot >= 0 && slot < 198, `op75 slot ${slot}`);
      assert.equal(edge.bandOfSlot(slot) !== null || slot === 2, true, `slot ${slot} record exists`);
    }
    assert.equal(n, 240);
    assert.equal(indirect, 0);
  });
});

describe('rop5-field: P5-FB SET_14 carries the world-map node->map table', () => {
  // SetWorldMapParam @0x179fac reads [xls+0x58] (= SET_14 per ROP5_SET_FIELDS
  // [14] = {set:14, field:0x58}), count via GetXlsCount(set 14) @0x179fb4,
  // stride 0x34 @0x179fe0-88; __GetLocationMapNo @0x17aec0 scans 5 s16
  // locations (row+2..0xa -> form+0xd8..) and returns (row+0xc+4i -> form+
  // 0xe4, row+0x10+4i -> form+0xf8) for the tapped cursor (s8[form+0xd7]).

  test('every mapNo cell is a staged slot or -1; op77 params address real rows', () => {
    const t = parseRoP5Tables(new Uint8Array(fs.readFileSync(XLSX_CONTAINER)));
    assert.equal(t.sheets.SET_14.count, 22);
    assert.equal(t.sheets.SET_14.stride, 0x34);
    const rows = roP5WorldMapRows(t);
    assert.equal(rows.length, 22);
    const edge = createRoP5MapEdgeTable({
      index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
      readRecord: (slot) => fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`)),
    });
    for (const r of rows) {
      const real = r.entries.filter((e) => e.mapNo !== -1);
      assert.equal(real.length, 1, `row ${r.row}: exactly one real mapNo`);
      for (const e of real) {
        assert.ok(e.mapNo >= 0 && e.mapNo < 198, `row ${r.row} mapNo ${e.mapNo} is a staged slot`);
        assert.equal(e.second, -1, 'second==-1 -> defOffset arms from the RECORD (@0x150e88-90)');
        assert.ok(edge.bandOfSlot(e.mapNo) !== null || e.mapNo === 2);
      }
    }
    // The full node->scene walk on ONE cited row: op77 param 2 -> row 2 ->
    // tap loc 5 -> mapNo 11 -> LoadField arms record(11).defOffset.
    const row2 = rows[2];
    assert.equal(row2.entries[0].loc, 5);
    const slot = row2.entries[0].mapNo;
    assert.equal(slot, 11);
    assert.ok(edge.bandOfSlot(slot) % 1000 === 0 && edge.bandOfSlot(slot) >= 2000);
    // op77 census: 15 instances, params {0,1,2,4..14} (param 3 never shipped).
    const { all } = loadShippedBlocks();
    const params = new Set();
    for (const cmds of all.values()) for (const c of cmds) {
      if (c.op === 77) { const a = c.args?.argv?.[0]; if (a && !a.indirect) params.add(argW(a)); }
    }
    assert.deepEqual([...params].sort((x, y) => x - y), [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });
});

// ---------------------------------------------------------------------------
// P5-GB (round 13): THE FIELD VIEW SURFACE. A real staged `slm.png/1_<slot>.bin`
// is turned into a live view — the room sprite + interactive object sprites at
// their positions, the clue (@0x17fbf4) and cursor (@0x14f2f4) layers the frame
// draws at @0x15166e/@0x1516a4, under the camera (cflCameraCtrl @0x194588) and
// the op93 shake (@0x10cf10) — then composed by `planRoP5Scene` and painted with
// REAL decoded sprite bytes. Object opcodes (SetMoveFieldEvent / procEvent
// @0x10d35a) drive appear / change-motion / fade. Proofs by name with counts.
// ---------------------------------------------------------------------------

function makePixelRecorder() {
  const shots = [];
  const ctx = {
    shots,
    save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
    moveTo() {}, lineTo() {}, arc() {}, translate(x, y) { shots.push({ op: 'translate', x, y }); },
    scale() {}, rotate() {},
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '',
    fillRect(x, y, w, h) { shots.push({ op: 'fillRect', x, y, w, h }); },
    strokeRect(x, y, w, h) { shots.push({ op: 'strokeRect', x, y, w, h }); },
    drawImage(img, ...a) { shots.push({ op: 'drawImage', a }); },
    fillText() {}, strokeText() {},
  };
  return ctx;
}

// Synchronous sprite-set adapter over the REAL staged bytes (a null image size
// still resolves the part list; parts land at finite design-pixel coords).
function fieldSpriteAssets(dims = { w: 512, h: 512 }) {
  const cache = new Map();
  return {
    spriteSet(setNo) {
      if (!cache.has(setNo)) {
        try {
          cache.set(setNo, parseRoP5SpriteSet(fs.readFileSync(path.join(SPRITE_DIR, `1_${setNo}.bin`)), setNo));
        } catch {
          cache.set(setNo, null);
        }
      }
      return cache.get(setNo);
    },
    spriteImage: () => ({ tag: 'part' }),
    imageSize: () => ({ ...dims }),
    imageAt: () => null,
    measure: () => 10,
  };
}

describe('rop5-field: P5-GB the field view surface (room + objects + camera)', () => {
  const field0 = createRoP5FieldView(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));

  test('createRoP5FieldView parses field 0: room sprite + objects + triggers', () => {
    assert.equal(field0.objects.length, 32); // one runtime per element
    assert.equal(field0.viewW, 960);
    assert.equal(field0.viewH, 640);
    // index 1 is the ROOM (set 72 at (0,0), full 1536x768 field)
    const room = field0.objects[1];
    assert.equal(room.setNo, 72);
    assert.equal(room.kind, 'sprite');
    assert.deepEqual({ x: room.x, y: room.y, w: room.w, h: room.h }, { x: 0, y: 0, w: 1536, h: 768 });
    assert.equal(room.motion, 0);
    assert.equal(room.visible, true);
    assert.equal(room.fade, 100);
    // an interactive object: uid 20 -> set 79 (64x64)
    assert.equal(roP5FieldObjectIndex(field0, 20), field0.byUid.get(20));
    assert.equal(field0.objects[field0.byUid.get(20)].setNo, 79);
    // triggers get a runtime entry too (addressing by uid still resolves)
    const trig = field0.objects.find((o) => o.kind === 'trigger');
    assert.ok(trig);
    assert.equal(roP5FieldObjectIndex(field0, trig.uid), trig.index);
    // fresh view: nothing in flight -> the obj/field poll is done (@0x10d35a AND)
    assert.equal(roP5FieldPollDone(field0), true);
    assert.deepEqual(roP5FieldPendingObjects(field0), []);
  });

  test('object opcode reducers: appear / change motion / hide, with poll', () => {
    // change motion on uid 20 (set 79) marks it animating -> poll busy (cflSlmSprite
    // ::ProcChangeMot @0x1962cc, the type-4 arm of procEvent @0x10d35a)
    let v = roP5FieldSetObjectMotion(field0, 20, 2);
    const o = v.objects[v.byUid.get(20)];
    assert.equal(o.motion, 2);
    assert.equal(o.animating, true);
    assert.equal(roP5FieldPollDone(v), false);
    const pend = roP5FieldPendingObjects(v);
    assert.equal(pend.length, 1);
    assert.equal(pend[0].type, o.type); // 4
    assert.equal(pend[0].kind, 'motion');
    // the host reports the sprite reached its list end -> done
    v = roP5FieldStepObjects(v, { settled: [o.index] });
    assert.equal(v.objects[o.index].animating, false);
    assert.equal(roP5FieldPollDone(v), true);
    // a no-change motion is a silent no-op (nothing to poll)
    assert.equal(roP5FieldSetObjectMotion(v, 20, 2), v);
    // an unresolved target never throws (the reachable-opcode invariant)
    assert.equal(roP5FieldSetObjectMotion(v, 999999, 5), v);
    // APPEAR / hide: a hidden object paints nothing but stays planned
    const shown = roP5FieldSetObjectVisible(v, 20, true);
    const hidden = roP5FieldSetObjectVisible(v, 20, false);
    assert.equal(hidden.objects[hidden.byUid.get(20)].visible, false);
    const planShown = roP5FieldViewPlan(shown).ops.filter((op) => op.kind === 'sprite');
    const planHidden = roP5FieldViewPlan(hidden).ops.filter((op) => op.kind === 'sprite');
    assert.equal(planShown.length, planHidden.length + 1); // hidden drops exactly one sprite
    assert.equal(roP5FieldSetObjectVisible(v, 999999, false), v);
  });

  test('fade sweep runs +/-10/frame to the target and completes (procEvent fade)', () => {
    assert.equal(ROP5_FIELD_FADE_STEP, 10);
    // image objects carry a fade; fade a trigger-independent one to 0 (a sprite
    // has no fade paint, so use an image element; field 0 has none — fade the
    // model directly and check the ramp reaches the target).
    let v = roP5FieldFadeObject(field0, 20, 0); // setNo-79 object (sprite)
    assert.equal(v.objects[v.byUid.get(20)].fadeTo, 0);
    assert.equal(v.objects[v.byUid.get(20)].fading, true);
    assert.equal(roP5FieldPollDone(v), false);
    let frames = 0;
    while (!roP5FieldPollDone(v) && frames < 40) { v = roP5FieldStepObjects(v); frames += 1; }
    assert.equal(frames, 10); // 100 -> 0 at -10/frame (@0x141e98-style step)
    assert.equal(v.objects[v.byUid.get(20)].fade, 0);
    assert.equal(v.objects[v.byUid.get(20)].fading, false);
    // unresolved target: silent no-op
    assert.equal(roP5FieldFadeObject(field0, 999999, 50), field0);
  });

  test('camera focus pans to the field point and clamps to bounds (@0x194588)', () => {
    // field 0 is 1536x768, viewport 960x640 -> maxX 576, maxY 128
    let v = roP5FieldCameraFocus(field0, 0, 0);
    assert.equal(v.camera.x, 0); // would be -480, clamped
    assert.equal(v.camera.y, 0);
    v = roP5FieldCameraFocus(v, 1536, 768);
    assert.equal(v.camera.x, 576); // 1536 - 960/2 = 1056 -> clamp 576
    assert.equal(v.camera.y, 128);
    v = roP5FieldCameraFocus(v, 800, 400); // centre-ish -> pans
    assert.equal(v.camera.x, Math.max(0, Math.min(576, 800 - 480)));
  });

  test('shake (op93 field-shake @0x10cf10) arms and yields bounded offsets', () => {
    let v = roP5FieldSetShake(field0, true, 8);
    assert.deepEqual(v.camera.shake, { on: true, amp: 8 });
    const offs = [];
    for (let phase = 0; phase < 12; phase += 1) offs.push(roP5FieldShakeOffsets(v, phase));
    for (const o of offs) {
      assert.ok(Math.abs(o.x) <= 8 && Math.abs(o.y) <= 8, `offset in +/-amp: ${JSON.stringify(o)}`);
      assert.ok(Number.isInteger(o.x) && Number.isInteger(o.y), 'integer px offsets');
    }
    // released -> no offset
    v = roP5FieldSetShake(field0, false, 8);
    assert.equal(roP5FieldShakeOffsets(v, 3).x, 0);
    assert.equal(roP5FieldShakeOffsets(v, 3).y, 0);
    // the shake offset folds into the plan's camera translation
    const vShake = roP5FieldSetShake(field0, true, 8);
    const planA = roP5FieldViewPlan(field0, { phase: 0 });
    const planB = roP5FieldViewPlan(vShake, { phase: 1 });
    assert.notEqual(planA.camX, planB.camX);
  });

  test('planRoP5Field view-plan: room first, objects at camera-translated px', () => {
    const v = roP5FieldCameraFocus(field0, 1536, 768); // pan to the far edge
    const plan = roP5FieldViewPlan(v);
    const sprites = plan.ops.filter((o) => o.kind === 'sprite');
    assert.ok(sprites.length >= 1);
    const room = sprites[0]; // set 72 still planned (it spans the field)
    assert.equal(room.setNo, 72);
    // an object at field x=988 (uid 5, set 82): screen = 988 - cam.x
    const camX = plan.camX;
    const o82 = sprites.find((s) => s.setNo === 82);
    if (o82) assert.equal(o82.x, 988 - camX);
    for (const s of sprites) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y));
  });

  test('scene bridge: a real staged field paints its room + objects (parts counted)', () => {
    const frag = roP5FieldSceneView(field0);
    assert.equal(frag.slm, true);
    // 8 visible sprite objects survive the 960x640 window at camera 0 (same
    // cull as the P5-Z plan); no clues/cursor published -> no extra fx.
    assert.equal(frag.field.elements.length, 8);
    assert.ok(frag.field.elements.every((e) => e.kind === 'sprite'));
    assert.equal(frag.fx.length, 0);
    const view = {
      viewW: 960, viewH: 640, state1: true,
      clear: { color: 0xff000000 }, chars: [null, null, null, null, null],
      ...frag,
    };
    const plan = planRoP5Scene(view);
    const slmBg = plan.ops.filter((o) => o.stage === 'slmBg');
    assert.equal(slmBg.length, 8);
    assert.ok(slmBg.every((o) => o.kind === 'sprite'));
    const ctx = makePixelRecorder();
    const painted = paintRoP5Scene(ctx, plan, fieldSpriteAssets());
    const parts = ctx.shots.filter((s) => s.op === 'drawImage');
    // The room (set 72) is a multi-part mosaic; every visible sprite contributes
    // its real frame parts. All parts land at finite design pixels.
    assert.ok(painted >= 8, `painted ${painted}`);
    assert.ok(parts.length >= 8, `parts ${parts.length}`);
    for (const p of parts) assert.ok(Number.isFinite(p.a[1]) && Number.isFinite(p.a[2]));
    // The room itself (set 72) decodes > 1 part (the 6-tile 512x512 mosaic):
    const room = fieldSpriteAssets().spriteSet(72);
    const roomFrame = room.frames[room.spriteDatas[0].cuts[0].frame];
    assert.equal(roomFrame.parts.length, 6);
  });

  test('clue + cursor layers route to @0x15166e / @0x1516a4 stages', () => {
    const v = roP5FieldSceneView(field0, {
      clues: [{ id: 1, x: 320, y: 475, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } }],
      cursor: { x: 480, y: 320, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    assert.ok(v.fx.some((f) => f.stage === 'clue' && f.kind === 'sprite'));
    assert.ok(v.fx.some((f) => f.stage === 'cursorMot' && f.kind === 'sprite'));
    const view = {
      viewW: 960, viewH: 640, state1: true,
      clear: { color: 0xff000000 }, chars: [null, null, null, null, null], ...v,
    };
    const plan = planRoP5Scene(view);
    assert.ok(plan.ops.some((o) => o.stage === 'clue' && o.kind === 'sprite'));
    assert.ok(plan.ops.some((o) => o.stage === 'cursorMot' && o.kind === 'sprite'));
    const ctx = makePixelRecorder();
    const painted = paintRoP5Scene(ctx, plan, fieldSpriteAssets());
    assert.ok(painted >= 10, `room+obj+clue+cursor painted ${painted}`);
  });

  test('missing object art is the engine silent skip (@0x192aac), never a throw', () => {
    const frag = roP5FieldSceneView(field0);
    const view = { viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, ...frag };
    const plan = planRoP5Scene(view);
    // An adapter whose sprite cache is empty (the uncached-cut-in / field-object
    // case): every sprite op silent-skips to 0 parts, no throw (INVARIANT).
    const noCache = {
      spriteSet: () => null,
      spriteImage: () => null,
      imageSize: () => null,
      imageAt: () => null,
      measure: () => 10,
    };
    const ctx = makePixelRecorder();
    const painted = paintRoP5Scene(ctx, plan, noCache);
    // Only the opaque target-clear paints; every field sprite silent-skips.
    assert.equal(painted, 1);
    assert.equal(ctx.shots.filter((s) => s.op === 'drawImage').length, 0);
    assert.equal(ctx.shots.filter((s) => s.op === 'fillRect').length, 1);
  });
});

// ---------------------------------------------------------------------------
// P5-GB (round 13): the ART GATE, made explicit with container evidence.
// The census parks the cut-in / close-up frames on `art:null`, and QTE times
// out to a LOSS "because no art is staged". This proves that is a MOUNT-POLICY
// (the play loop's paint cache does not hold those image sets), NOT missing
// data: the staged containers decode real, non-trivial pixels for exactly the
// sets those surfaces reference. See GB-fieldview.md §4.
// ---------------------------------------------------------------------------
describe('rop5-field: P5-GB the art gate is a mount, not missing bytes (container evidence)', () => {
  const ASSETS5 = path.join(ROOT, 'public', 'assets5');
  const fetchBytes = async (rel) => fs.readFileSync(path.join(ASSETS5, rel));
  const loader = createRop5AssetLoader({ fetchBytes });

  test('the field room tiles decode real pixels (set 72 image-set 74)', async () => {
    const img = await loader.loadImage(74, 0);
    assert.ok(img.w > 0 && img.h > 0);
    const nz = img.rgba.reduce((n, b) => (b !== 0 ? n + 1 : n), 0);
    assert.ok(nz > 1000, `room tile has real pixels (${nz})`);
  });

  test('cut-in / close-up char + overlay art all decode (park was not a data gap)', async () => {
    // cut-in char (op197..200) art set (301) -> image set (344); the SET_40
    // overlays (223 -> 225, 255 -> 256); close-up (op201) art.
    const cases = [
      ['cutin301/344', 344, 0],
      ['cutin320/363', 363, 0],
      ['overlay223/225', 225, 0],
      ['overlay255/256', 256, 0],
    ];
    for (const [label, set, img] of cases) {
      const im = await loader.loadImage(set, img);
      assert.ok(im.w > 0 && im.h > 0, `${label} decoded ${im.w}x${im.h}`);
      const nz = im.rgba.reduce((n, b) => (b !== 0 ? n + 1 : n), 0);
      assert.ok(nz > 0, `${label} has ${nz} non-zero bytes (bytes present, not empty)`);
    }
  });

  test('a real cut-in frame PAINTS real parts once the art is mounted', async () => {
    // Build the room-sprite adapter with REAL tile sizes resolved from the
    // loader, then paint a cut-in op (a CHARACTER art image at native size +
    // fade alpha). This is the exact op planRoP5CutIn emits; with the art in
    // the cache it paints, proving the census `art:null` is a cache absence.
    const im = await loader.loadImage(344, 0); // cut-in char (set 301's art)
    const ctx = makePixelRecorder();
    const { paintRoP5CutInArt } = await import('../src/render/rop5/cutin.js');
    const op = { kind: 'cutin-art', setNo: 344, imgNo: 0, x: 300, y: 200, alpha: 1 };
    const assets = { imageAt: () => ({ drawable: { tag: 'img' }, w: im.w, h: im.h }) };
    const painted = paintRoP5CutInArt(ctx, op, assets);
    assert.equal(painted, 1);
    assert.equal(ctx.shots.filter((s) => s.op === 'drawImage').length, 1);
  });
});

// ---------------------------------------------------------------------------
// P5-GB (round 13): THE 58xxx BLOCKS — what are they, precisely. Round 12 left
// 108 blocks refused because no staged slm record names band 58000. Re-derived
// from the shipped bytes + the staged records below (GB-fieldview.md §5):
//  - they are one contiguous episode in script chunk 60 (ids 58000..58352),
//  - NOTHING outside the band references them: 0 external absolute op3 calls,
//    0 select tails resolving into 58xxx from another owner band, 0 op75
//    SetLoadNextMap(58) — and the 16 route-head closures reach none of them,
//  - no op83 in the band clears a route node,
//  - the staged records cover every round-thousand band 2000..197000 EXCEPT
//    58000 (all 198 field files present — no file was removed), so SetDefScriptOffset
//    (fed ONLY by a record, @0x196962 field+0x58 = blob+0x1c -> LoadField
//    @0x14f144) can NEVER arm band 58000 offline.
//  VERDICT: cut episode content — the map field for band 58000 is absent while
//  its script chunk shipped; unreachable offline, not a port bug.
// ---------------------------------------------------------------------------
describe('rop5-field: P5-GB the 58xxx blocks are cut/unarmable episode content', () => {
  const { all } = loadShippedBlocks();
  const ids58 = [...all.keys()].filter((x) => x >= 58000 && x < 59000).sort((x, y) => x - y);

  test('108 blocks, contiguous, ids 58000..58352', () => {
    assert.equal(ids58.length, 108);
    assert.equal(ids58[0], 58000);
    assert.equal(ids58[ids58.length - 1], 58352);
  });

  test('the staged records name EVERY band 2000..197000 except 58000 (no file removed)', () => {
    const edge = createRoP5MapEdgeTable({
      index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
      readRecord: (slot) => fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`)),
    });
    assert.equal(edge.size, 198);
    let missing = [];
    for (let band = 2000; band <= 197000; band += 1000) if (!edge.isBand(band)) missing.push(band);
    assert.deepEqual(missing, [58000]); // the only gap
    assert.equal(edge.bandOfBlock(58002), null); // and it stays refused
    assert.equal(edge.bandOfBlock(58352), null);
  });

  test('0 external references into the band; only intra-band op3 self-calls', () => {
    let ext3 = 0; let extTail = 0; let intra3 = 0; let in58 = 0;
    const loadBand = (id) => Math.floor(id / 1000) * 1000;
    for (const [id, cmds] of all) {
      const self = id >= 58000 && id < 59000;
      if (self) in58 += 1;
      for (const c of cmds) {
        const av = c.args?.argv || [];
        if (c.op === 3) { const a = av[0]; if (a && !a.indirect) { const t = argW(a); if (t >= 58000 && t < 59000) { if (self) intra3 += 1; else ext3 += 1; } } }
        if (c.op === 104 || c.op === 102) { const a = (c.op === 104 ? av[1] : av[3]); if (a && !a.indirect) { const abs = argW(a) + loadBand(id); if (abs >= 58000 && abs < 59000 && !self) extTail += 1; } }
      }
    }
    assert.equal(in58, 108);
    assert.equal(ext3, 0);
    assert.equal(extTail, 0);
    assert.ok(intra3 > 0, 'the band calls itself (it is real script content, not empty)');
  });

  test('no op75 loads a slot whose record would name 58000; no op83 clears a node', () => {
    let slot58 = 0; let clears = 0;
    for (const id of ids58) for (const c of all.get(id)) {
      if (c.op === 83) clears += 1;
    }
    for (const [id, cmds] of all) for (const c of cmds) {
      if (c.op === 75) { const a = c.args?.argv?.[0]; if (a && !a.indirect && argW(a) === 58) slot58 += 1; }
    }
    assert.equal(slot58, 0); // SetLoadNextMap(58) never ships
    assert.equal(clears, 0); // the 58xxx episode clears no route node
  });
});


// ---------------------------------------------------------------------------
// P5-HB (round 14): THE FIELD FRAME, PAINTED. The view bridge + the art mount
// (`src/render/rop5/mount.js`) + the composer put REAL staged pixels on a
// software buffer: the room's six tiles (sprite set 72 -> image set 74, blob
// header +4 @0x192e3c) at their part offsets, the object sprites at their
// element positions under the camera, the cursor sprite, and the clue strip
// resolved from SET_25 (`roP5ClueIconArt` @0x17fad6/@0x17fada, icons `2i+1`
// @0x17fce6-ec, strip layout @0x17fa10-@0x17fa22/@0x17f9ea). Pixel proofs:
// destination samples equal source texels; per-layer counts.
// ---------------------------------------------------------------------------

const HB_ASSETS5 = path.join(ROOT, 'public', 'assets5');
const HB_SPRITE_DIR = path.join(HB_ASSETS5, 'blobs', 'sprite.png');
let _hbLoader;
function hbLoader() {
  if (!_hbLoader) {
    _hbLoader = createRop5AssetLoader({
      fetchBytes: async (rel) => fs.readFileSync(path.join(HB_ASSETS5, rel)),
    });
  }
  return _hbLoader;
}
function hbMount() {
  return createRoP5ArtMount({
    loadSetBytes: (set) => fs.readFileSync(path.join(HB_SPRITE_DIR, `1_${set}.bin`)),
    loadImage: (set, img) => hbLoader().loadImage(set, img),
    createDrawable: ({ w, h, rgba }) => ({ w, h, rgba }),
  });
}
async function hbWarm(mount, plan) {
  for (const op of plan.ops) {
    if (op.kind === 'blit' && op.el) mount.assets.imageAt(op.el.setNo, op.el.imgNo);
    else if (op.kind === 'cutin-art' || op.kind === 'closeup-art') mount.assets.imageAt(op.setNo, op.imgNo);
    else if (op.kind === 'sprite' || op.kind === 'char') {
      const setNo = op.sprite?.setNo ?? op.el?.setNo;
      const parsed = mount.assets.spriteSet(setNo);
      for (const frame of parsed.frames ?? []) {
        for (const part of frame.parts ?? []) mount.assets.spriteImage(setNo, part.image);
      }
    }
  }
  await mount.drain();
}

describe('rop5-hb: the mounted field frame paints real bytes (texel-exact)', () => {
  let _hbTables;
  async function hbTables() {
    if (!_hbTables) {
      const { DEFAULT_PACK, extractEntry } = await import('../scripts/rop5-pack.mjs');
      const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
      _hbTables = parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
    }
    return _hbTables;
  }

  test('the room mosaic paints texel-exact; the cursor and objects add counted parts', async () => {
    const view = createRoP5FieldView(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const frag = roP5FieldSceneView(view, {
      cursor: { x: 480, y: 300, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    const m = hbMount();
    const plan = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, ...frag, clear: { color: 0xff000000 } });
    await hbWarm(m, plan);
    const r = createRgbaRaster(960, 640);
    const painted = paintRoP5Scene(r.ctx, plan, { ...m.assets, measure: () => 10 });
    assert.ok(painted >= 14, `painted ${painted} (room 6 + objects + cursor parts)`);
    // Set 72 frame 0 = six 512x512 tiles at part offsets (0,0),(512,0),(1024,0),
    // (0,512),(512,512),(1024,512), link 0 (the parse below re-reads the blob);
    // an opaque texel of tile 1 at (x,y) lands UNMIXED at (512+x, y).
    const parsed72 = parseRoP5SpriteSet(fs.readFileSync(path.join(HB_SPRITE_DIR, '1_72.bin')), 72);
    assert.equal(parsed72.header.imageSetNo, 74);
    assert.deepEqual(parsed72.frames[0].parts.map((p) => [p.image, p.dx, p.dy]),
      [[0, 0, 0], [1, 512, 0], [2, 1024, 0], [3, 0, 512], [4, 512, 512], [5, 1024, 512]]);
    const tile1 = await hbLoader().loadImage(74, 1);
    const it = firstOpaqueTexel(tile1, { minChannel: 60 });
    assert.ok(it, 'tile image 74/1 has an opaque texel');
    const got = r.sample(512 + it.x, it.y);
    assert.deepEqual(got, [it.rgb[0], it.rgb[1], it.rgb[2], 255],
      `room tile 1 texel (${it.x},${it.y}) painted at (${512 + it.x},${it.y})`);
    const bright = r.countRegion(0, 0, 960, 640, (rr, gg, bb, aa) => aa > 0 && (rr > 24 || gg > 24 || bb > 24));
    assert.ok(bright > 150000, `the room covers ${bright} opaque non-black px of the 960x640 window`);
    const roomParts = r.stats().drawImages.filter((d) => d.img && d.img.w === 512).length;
    assert.ok(roomParts >= 6, `six room tiles drew (${roomParts})`);
    const cursorParts = r.stats().drawImages.filter((d) => d.img && d.img.w === 177).length;
    assert.ok(cursorParts >= 1, 'the cursor sprite (set 79 -> image 81, 177x271) drew');
  });

  test('the clue strip resolves from SET_25 and its icons change strip pixels', async () => {
    const tables = await hbTables();
    // AddClue @0x17fac0: row*24, u16@0 = the icon IMAGE SET (@0x17fad6), s8@2
    // = the slot count (@0x17fada); slot i draws image 2i+1 (@0x17fce6-ec);
    // layout @0x17f9b8: pitch 135, first centre (logW>>1)-70-(span>>1)
    // (@0x17fa00-10), y = logH-65 (@0x17f9e6-8a), align 0x12 (@0x17fcfa).
    assert.deepEqual(roP5ClueIconArt(tables, 0), { setNo: 299, slots: 3 });
    assert.equal(roP5ClueIconArt(tables, 4), null); // u16@0 == 0xffff -> silent
    assert.equal(roP5ClueSlotImage(1), 3);
    assert.deepEqual(roP5ClueIconLayout(3, 960, 640).map((p) => [p.cx, p.cy]),
      [[210, 575], [345, 575], [480, 575]]);
    const entries = roP5ClueStripEntries(tables, 0, { alpha: 50 });
    assert.equal(entries[0].setNo, 299);
    assert.equal(entries[0].imgNo, 1);
    assert.equal(entries[0].align, 0x12);
    assert.equal(entries[0].screenSpace, true); // DrawClue runs at @0x15166e, outside the field pass
    // The composer-ready BASE pass: one native-size centred blit per slot
    // (@0x17fce2-@0x17fd04), NO dim (that is the separate state-2 op) —
    // host-pushable into view.fx with NO field mounted.
    const fx = roP5ClueStripFx(tables, 0, { alpha: 45 });
    assert.equal(fx.length, 3);
    assert.deepEqual([fx[0].kind, fx[0].el.setNo, fx[0].el.imgNo, fx[0].el.align, fx[0].el.fx.alpha],
      ['blit', 299, 1, 0x12, 45]);
    assert.equal(fx[2].el.imgNo, 5); // 2*slot+1 @0x17fce6
    assert.equal(roP5ClueStripFx(tables, 4), null); // u16@0 == -1 -> nothing to draw
    // The state-2 backdrop `FillFullAlphaRect(gfx,0xff,0xff,0xff,alpha)`
    // @0x17fc80-90 is WHITE at the reveal percent (50 -> 0.5, 50-10*reveal).
    const dim = roP5ClueStripDim(50);
    assert.equal(dim.kind, 'rect');
    assert.deepEqual([dim.el.box.x, dim.el.box.y, dim.el.box.w, dim.el.box.h], [0, 0, 960, 640]);
    assert.equal(dim.el.color, 0xffffffff); // WHITE, not black
    assert.equal(dim.el.alpha, 0.5);

    const view = createRoP5FieldView(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const base = { viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 } };
    const m = hbMount();
    const planOff = planRoP5Scene({ ...base, ...roP5FieldSceneView(view, {}) });
    const planOn = planRoP5Scene({ ...base, ...roP5FieldSceneView(view, { clues: entries }) });
    assert.ok(planOn.ops.some((o) => o.stage === 'clue' && o.kind === 'blit'), 'the strip emits clue blits');
    await hbWarm(m, planOn);
    const rOn = createRgbaRaster(960, 640);
    const rOff = createRgbaRaster(960, 640);
    paintRoP5Scene(rOff.ctx, planOff, { ...m.assets, measure: () => 10 });
    const paintedOn = paintRoP5Scene(rOn.ctx, planOn, { ...m.assets, measure: () => 10 });
    assert.ok(paintedOn > 7, `painted ${paintedOn}`);
    let changed = 0;
    for (const [x0, y0, x1, y1] of [[155, 520, 265, 630], [290, 520, 400, 630], [425, 520, 535, 630]]) {
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const a = rOn.sample(x, y);
          const b = rOff.sample(x, y);
          if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) changed += 1;
        }
      }
    }
    assert.ok(changed > 200, `the clue strip painted ${changed} changed px across its three slots`);
    // One EXACT texel: the icon alpha is the ramp (50/100), so the strip pixel
    // equals half the source texel plus half of what lay beneath it.
    const icon = await hbLoader().loadImage(299, 1);
    const it = firstOpaqueTexel(icon);
    assert.ok(it, 'icon 299/1 has an opaque texel');
    const sx = 210 - (icon.w >> 1) + it.x;
    const sy = 575 - (icon.h >> 1) + it.y;
    const under = rOff.sample(sx, sy);
    const over = rOn.sample(sx, sy);
    assert.ok(it.rgb.every((c, i) => Math.abs(over[i] - Math.round(c * 0.5 + under[i] * 0.5)) <= 2),
      `clue texel ${it.rgb} at 50% over ${under} -> ${over}`);
  });

  test('[p5-S04] roP5ClueDrawFx composes the DrawClue dim + base + revealed passes', async () => {
    const tables = await hbTables();
    const icons = Object.freeze([0, 1, 2].map((slot) => Object.freeze({ slot, alpha: 50 })));
    // (a) state 2, reveal 0, dim 50, revealed slot 2 (alpha 50, scale 107)
    const a = roP5ClueDrawFx(tables, {
      row: 0, state: 2, slots: 3, arg: 1, reveal: 0, dimAlpha: 50,
      icons, revealed: Object.freeze([Object.freeze({ slot: 2, alpha: 50, scale: 107 })]),
    });
    assert.deepEqual(a.map((o) => o.kind), ['rect', 'blit', 'blit', 'blit', 'blit']);
    assert.deepEqual([a[0].el.color, a[0].el.alpha, a[0].el.box.x, a[0].el.box.y], [ROP5_CLUE_DIM_COLOR, 0.5, 0, 0]);
    assert.deepEqual(
      a.slice(1).map((o) => [o.el.imgNo, o.el.box.x, o.el.box.y, o.el.fx.scaleX, o.el.fx.flags]),
      [[1, 210, 575, 100, 0], [3, 345, 575, 100, 0], [5, 480, 575, 100, 0], [4, 480, 575, 107, 0x100]],
    );
    // (b) state 3, revealed 0 and 2 -> no rect; b1,b0,b3,b5,b4
    const b = roP5ClueDrawFx(tables, {
      row: 0, state: 3, slots: 3, arg: 0, reveal: 9, dimAlpha: null, icons,
      revealed: Object.freeze([
        Object.freeze({ slot: 0, alpha: 50, scale: 100 }),
        Object.freeze({ slot: 2, alpha: 50, scale: 100 }),
      ]),
    });
    assert.deepEqual(b.map((o) => o.kind), ['blit', 'blit', 'blit', 'blit', 'blit']);
    assert.deepEqual(b.map((o) => o.el.imgNo), [1, 0, 3, 5, 4]);
    assert.deepEqual(b.map((o) => o.el.fx.flags), [0, 0, 0, 0, 0]);
    // (c) state 1, fade 25 -> 3 blits at alpha 25, no dim
    const c = roP5ClueDrawFx(tables, {
      row: 0, state: 1, slots: 3, arg: 1, reveal: 0, dimAlpha: null,
      icons: Object.freeze([0, 1, 2].map((slot) => Object.freeze({ slot, alpha: 25 }))),
      revealed: Object.freeze([]),
    });
    assert.equal(c.length, 3);
    assert.ok(c.every((o) => o.el.fx.alpha === 25));
    // (d) row 4 (set 0xffff): rect only
    const d = roP5ClueDrawFx(tables, {
      row: 4, state: 2, slots: 0, arg: 1, reveal: 0, dimAlpha: 50,
      icons: Object.freeze([]), revealed: Object.freeze([]),
    });
    assert.deepEqual(d.map((o) => o.kind), ['rect']);
    // The LUT is the ten @0x27dd1b bytes
    assert.deepEqual([...ROP5_CLUE_REVEAL_SCALE], [107, 105, 103, 100, 98, 96, 95, 96, 98, 100]);
    // Pixel check: the white .5 dim over a black clear -> ~127 grey; no dim -> 0
    const planA = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, fx: [a[0]] });
    const planB = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, fx: [] });
    const rA = createRgbaRaster(960, 640);
    const rB = createRgbaRaster(960, 640);
    paintRoP5Scene(rA.ctx, planA, { measure: () => 10 });
    paintRoP5Scene(rB.ctx, planB, { measure: () => 10 });
    const pa = rA.sample(10, 10);
    const pb = rB.sample(10, 10);
    assert.ok(pa[0] >= 120 && pa[0] <= 135, `white dim pixel ${pa}`);
    assert.equal(pb[0], 0);
  });
});

describe('[p5-S12] P5-C17 eventable fields and the touch rule', () => {
  test('parse carries the Eventable gates/event/collision/door words (map 0 door trigger)', () => {
    const field = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const el = field.elements.find((e) => e.index === 22);
    assert.deepEqual(
      { uid: el.uid, type: el.type, action: el.action, armed: el.armed, event: el.event, door: el.door, trigU44: el.trigU44 },
      { uid: 19, type: 5, action: 1, armed: 1, event: 20, door: true, trigU44: false },
    );
    assert.deepEqual([...el.collision], [0, 0, 0, 0]);
    assert.equal(el.word0, 0x9000);
  });
  test('view target: door hit, miss, ObjShow gate', () => {
    const bytes = fs.readFileSync(path.join(SLM_DIR, '1_0.bin'));
    const view = createRoP5FieldView(bytes, { viewW: 960, viewH: 640 });
    assert.deepEqual([view.camera.x, view.camera.y], [0, 0]);
    assert.deepEqual(roP5FieldTouchTarget(view, 872, 581), { index: 22, uid: 19, type: 5, event: 20, trigU44: false, door: true });
    assert.equal(roP5FieldTouchTarget(view, 5, 5), null);
    assert.equal(roP5FieldTouchTarget(view, 872, 581, { objShow: () => 0 }), null);
  });
  test('axis rule: strict ±15 overlap (the inside miss)', () => {
    const view = {
      camera: { x: 0, y: 0 },
      objects: [{ index: 0, uid: 1, type: 5, action: 1, armed: 1, event: 7, x: 100, y: 100, w: 20, h: 40, collision: [0, 0, 0, 0] }],
    };
    for (const x of [86, 104, 106, 134]) assert.ok(roP5FieldTouchTarget(view, x, 120), `hit x=${x}`);
    for (const x of [85, 105, 135]) assert.equal(roP5FieldTouchTarget(view, x, 120), null, `miss x=${x}`);
    assert.ok(roP5FieldTouchTarget(view, 110, 86));
    assert.equal(roP5FieldTouchTarget(view, 110, 85), null);
    assert.ok(roP5FieldTouchTarget(view, 110, 154));
    assert.equal(roP5FieldTouchTarget(view, 110, 155), null);
  });
  test('scan order: negative keeps scanning, gates skip, camera shifts', () => {
    const mk = (over) => ({ index: 0, uid: 1, type: 5, action: 1, armed: 1, event: 7, x: 100, y: 100, w: 40, h: 40, collision: [0, 0, 0, 0], ...over });
    const two = { camera: { x: 0, y: 0 }, objects: [mk({ index: 0, uid: 1, event: -1 }), mk({ index: 1, uid: 2, event: 5 })] };
    assert.equal(roP5FieldTouchTarget(two, 120, 120).event, 5);
    assert.equal(roP5FieldTouchTarget({ camera: { x: 0, y: 0 }, objects: [mk({ armed: 0 })] }, 120, 120), null);
    assert.equal(roP5FieldTouchTarget({ camera: { x: 0, y: 0 }, objects: [mk({ action: 2 })] }, 120, 120), null);
    assert.equal(roP5FieldTouchTarget({ camera: { x: 0, y: 0 }, objects: [mk({ type: 4 })] }, 120, 120), null);
    const cam = { camera: { x: 50, y: 10 }, objects: [mk({})] };
    assert.ok(roP5FieldTouchTarget(cam, 54, 110));
  });
});
