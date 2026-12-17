/**
 * Room of Prey 5 — P5-UI-08 minigame UI hydration wave 2.
 *
 * Exercises the native `SpriteSet` frame/ornament/panel planning added to
 * the six owned form controllers (F36 lockpick, F37 jigsaw, F38 scratch,
 * F39 montage, F40 keypad, F42 dial): staged `1_35..1_41.bin` plate bounds,
 * frame-BG / metal-ornament ops, active control states and the anchored
 * plan integration. Every fixture is the shipped `gameui.png` form blob.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ROP5_DIAL_FORM_PLATES,
  createRoP5DialLock,
  roP5DialPlan,
  roP5DialSurface,
  rop5DialFormPlates,
  stepRoP5DialLock,
} from '../../../src/packs/rop5/core/minigames/dial.js';
import {
  ROP5_JIGSOW_FORM_PLATES,
  ROP5_JIGSOW_STATE,
  createRoP5Jigsow,
  planRoP5Jigsow,
  rop5JigsowFormPlates,
} from '../../../src/packs/rop5/core/minigames/jigsaw.js';
import {
  ROP5_KEYPAD_PLATES,
  createRoP5Keypad,
  pressRoP5Keypad,
  roP5KeypadFx,
  roP5KeypadSurface,
  rop5KeypadFormPlates,
  tickRoP5Keypad,
} from '../../../src/packs/rop5/core/minigames/keypad.js';
import {
  ROP5_LOCKPICK_FORM_PLATES,
  roP5LockPickPlan,
  rop5LockPickFormPlates,
} from '../../../src/packs/rop5/core/minigames/lockpick.js';
import {
  ROP5_MONTAGE_FORM_PLATES,
  createRoP5Montage,
  roP5MontagePaintOps,
  roP5MontagePress,
  rop5MontageFormOverlays,
  rop5MontageFormPlates,
} from '../../../src/packs/rop5/core/minigames/montage.js';
import {
  ROP5_SCRATCH_FORM_PLATES,
  ROP5_SCRATCH_STATE,
  createRoP5Scratch,
  roP5ScratchPlan,
  roP5ScratchSurface,
  rop5ScratchFormPlates,
} from '../../../src/packs/rop5/core/minigames/scratch.js';
import { roP5AnchoredLayout } from '../../../src/packs/rop5/core/coords.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');

function formBlob(formId) {
  return new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public/assets5/blobs/gameui.png', `1_${formId - 1}.bin`,
  )));
}

/** Parsed form + native anchored layout (reg = registration-order rects). */
function geometryOf(formId) {
  const form = parseRoP5Form(formBlob(formId), { formIndex: formId - 1 });
  const rects = roP5AnchoredLayout(form, 960, 640);
  return { form, layout: { rects, reg: form.regOrder.map((c) => rects.get(c)) } };
}

/** Every sprite control of `setNo` in form-tree draw order. */
function spriteControls(geometry, setNo) {
  const out = [];
  const walk = (control) => {
    if (control.kind === 3 && control.tail?.spriteSetId === setNo) {
      out.push({ dataIdx: control.tail.spriteIndex, rect: geometry.layout.rects.get(control) });
    }
    for (const child of control.children ?? []) walk(child);
  };
  for (const top of geometry.form.children ?? []) walk(top);
  return out;
}

function plateOf(table, dataIdx) {
  return table.find((plate) => plate.dataIdx === dataIdx);
}

/* ------------------------------ plate tables ----------------------------- */

test('P5-UI-08: form-36 lockpick plates match 1_35.bin (set 449 rail + body)', () => {
  const geometry = geometryOf(36);
  const sprites = spriteControls(geometry, 449);
  assert.deepEqual(sprites.map((s) => s.dataIdx), [0, 1, 2], 'native rail/body/lit body');
  for (const plate of ROP5_LOCKPICK_FORM_PLATES) {
    const native = sprites.find((s) => s.dataIdx === plate.dataIdx);
    assert.deepEqual([plate.x, plate.y], [native.rect.x, native.rect.y]);
  }
  assert.equal(plateOf(ROP5_LOCKPICK_FORM_PLATES, 0).role, 'lockpick-rail');
  assert.equal(plateOf(ROP5_LOCKPICK_FORM_PLATES, 1).role, 'lockpick-body');
  assert.equal(plateOf(ROP5_LOCKPICK_FORM_PLATES, 2).role, 'lockpick-body-active');
});

test('P5-UI-08: form-37/f38 shared card plate matches 1_36/1_37.bin (set 451)', () => {
  for (const [formId, table] of [[37, ROP5_JIGSOW_FORM_PLATES], [38, ROP5_SCRATCH_FORM_PLATES]]) {
    const geometry = geometryOf(formId);
    const native = spriteControls(geometry, 451)[0];
    assert.deepEqual([table[0].x, table[0].y], [native.rect.x, native.rect.y], `form ${formId}`);
    assert.equal(table[0].dataIdx, 0);
    assert.equal(table[0].role, formId === 37 ? 'jigsow-frame' : 'scratch-frame');
  }
});

test('P5-UI-08: form-39 montage plates match 1_38.bin (set 455 frame/glints)', () => {
  const geometry = geometryOf(39);
  const sprites = spriteControls(geometry, 455);
  for (const plate of ROP5_MONTAGE_FORM_PLATES) {
    const native = sprites.find((s) => s.dataIdx === plate.dataIdx
      && s.rect.x === plate.x && s.rect.y === plate.y);
    assert.ok(native, `native plate data ${plate.dataIdx} at ${plate.x},${plate.y}`);
  }
  assert.deepEqual(ROP5_MONTAGE_FORM_PLATES.map((p) => p.role),
    ['montage-frame', 'montage-glint-a', 'montage-glint-b', 'montage-ornament']);
});

test('P5-UI-08: form-40 keypad plates match 1_39.bin (set 457 frame + ornaments)', () => {
  const geometry = geometryOf(40);
  const sprites = spriteControls(geometry, 457);
  const native = (dataIdx) => sprites.find((s) => s.dataIdx === dataIdx).rect;
  for (const plate of ROP5_KEYPAD_PLATES) {
    const rect = native(plate.dataIdx);
    const centred = {
      x: 480 + plate.rect[0],
      y: 320 + plate.rect[1],
      w: plate.rect[2],
      h: plate.rect[3],
    };
    assert.deepEqual(centred, rect, `plate ${plate.role} anchored rect`);
  }
});

test('P5-UI-08: form-42 dial plates match 1_41.bin (set 459 frame + ring)', () => {
  const geometry = geometryOf(42);
  const sprites = spriteControls(geometry, 459);
  for (const plate of ROP5_DIAL_FORM_PLATES) {
    const native = sprites.find((s) => s.dataIdx === plate.dataIdx);
    assert.deepEqual([plate.x, plate.y], [native.rect.x, native.rect.y]);
  }
  assert.deepEqual(ROP5_DIAL_FORM_PLATES.map((p) => p.role), ['dial-frame', 'dial-ring']);
});

/* --------------------------------- lockpick ------------------------------- */

function lockPickPlanFor(outcome) {
  const geometry = geometryOf(36);
  const set = { spriteDatas: {
    4: { cutCount: 1 }, 5: { cutCount: 1 }, 6: { cutCount: 1 },
    7: { cutCount: 1 }, 8: { cutCount: 1 }, 18: { cutCount: 1 },
  } };
  const game = {
    kind: 'lockpick',
    geometry: {
      ...geometry,
      setNo: 449,
      set,
      pickHome: geometry.layout.reg[1],
      endClipHome: { x: 834, y: 372 },
      sprites: { pick: 4, successPick: 5, failA: 6, failB: 7, finger: 8, successEnd: 18 },
    },
    cylinders: [],
    outcome,
    clipFrame: 0,
    hint: false,
    state: 0,
    alpha: 100,
    pickX: 100,
    pickY: 350,
  };
  return { game, ops: roP5LockPickPlan(game, 960, 640) };
}

test('P5-UI-08: lockpick plan paints the native rail and static lock body', () => {
  const { game, ops } = lockPickPlanFor(0);
  const plates = rop5LockPickFormPlates(game);
  assert.deepEqual(plates.map((p) => [p.role, p.sprite.dataIdx, p.x, p.y]), [
    ['lockpick-rail', 0, 132, 332],
    ['lockpick-body', 1, 679, 223],
  ]);
  assert.ok(ops.some((op) => op.role === 'lockpick-rail' && op.sprite.dataIdx === 0));
  assert.ok(ops.some((op) => op.role === 'lockpick-body' && op.sprite.dataIdx === 1));
  assert.ok(!ops.some((op) => op.role === 'lockpick-body-active'));
});

test('P5-UI-08: lockpick success swaps the body to the lit set-449 data 2', () => {
  const { game, ops } = lockPickPlanFor(1);
  assert.deepEqual(rop5LockPickFormPlates(game).map((p) => p.role),
    ['lockpick-rail', 'lockpick-body-active']);
  assert.ok(ops.some((op) => op.role === 'lockpick-body-active' && op.sprite.dataIdx === 2));
  assert.ok(!ops.some((op) => op.role === 'lockpick-body'));
});

test('P5-UI-08: lockpick keeps the geometry-less plan empty (no synthetic chrome)', () => {
  assert.deepEqual(roP5LockPickPlan({ geometry: null }, 960, 640), []);
  assert.deepEqual(rop5LockPickFormPlates({ geometry: null }), []);
});

test('P5-UI-08: lockpick minimal geometry still keeps the proven rail plate', () => {
  const set = { spriteDatas: {
    4: { cutCount: 1 }, 5: { cutCount: 1 }, 6: { cutCount: 1 },
    7: { cutCount: 1 }, 8: { cutCount: 1 },
  } };
  const game = {
    geometry: {
      setNo: 449,
      set,
      pickHome: { x: 132, y: 332 },
      endClipHome: { x: 834, y: 372 },
      layout: { reg: Array.from({ length: 29 }, () => ({ x: 851, y: 0, w: 109, h: 110 })) },
      sprites: { pick: 4, successPick: 5, failA: 6, failB: 7, finger: 8, successEnd: 18 },
    },
    cylinders: [], outcome: 0, clipFrame: 0, hint: false,
    state: 0, alpha: 100, pickX: 100, pickY: 350,
  };
  const rail = roP5LockPickPlan(game, 960, 640).find((op) => op.role === 'lockpick-rail');
  assert.deepEqual([rail.x, rail.y, rail.sprite.dataIdx], [132, 332, 0]);
});

/* -------------------------------- keypad --------------------------------- */

function keypadSurface(geometry = null) {
  const st = createRoP5Keypad({ code: '12', okScript: 40, failScript: 41 });
  st.geometry = geometry;
  for (let i = 0; i < 11; i += 1) tickRoP5Keypad(st);
  assert.equal(st.state, 0, 'intro lands in PLAY');
  return { st, surface: roP5KeypadSurface(st) };
}

test('P5-UI-08: keypad plane publishes geometry-anchored frame plates', () => {
  const { surface } = keypadSurface(geometryOf(40));
  assert.deepEqual(surface.plates.map((p) => [p.role, p.rect.x, p.rect.y, p.rect.w, p.rect.h]), [
    ['keypad-frame', 253, 83, 433, 497],
    ['keypad-panel-top', 252, 82, 433, 235],
    ['keypad-metal-frame', 190, 43, 576, 568],
  ]);
  assert.deepEqual(surface.display, { x: 362, y: 120, w: 222, h: 68, slotW: 37 });
  const plates = rop5KeypadFormPlates(surface);
  assert.deepEqual(plates.map((p) => [p.sprite.setNo, p.sprite.dataIdx, p.over]), [
    [457, 0, false], [457, 34, true], [457, 1, true],
  ]);
});

test('P5-UI-08: keypad fx keeps under/over plate order and native key rects', () => {
  const { st } = keypadSurface(geometryOf(40));
  pressRoP5Keypad(st, '1', 1); // touch-type 1 shows the face overlay
  const surface = roP5KeypadSurface(st);
  const fx = roP5KeypadFx(surface);
  const sprites = fx.filter((op) => op.kind === 'sprite');
  assert.deepEqual(sprites.map((op) => [op.sprite.setNo, op.sprite.dataIdx]), [
    [457, 0],
    [457, 2],
    [457, 34],
    [457, 1],
    [263, 0],
  ]);
  assert.equal(sprites[0].role, 'keypad-frame');
  assert.equal(sprites[1].x, 295);
  assert.equal(sprites[1].y, 227);
  assert.equal(sprites[2].role, 'keypad-panel-top');
  assert.equal(sprites[3].role, 'keypad-metal-frame');
  assert.ok(surface.keys.find((k) => k.key === '1').pressed);
});

test('P5-UI-08: keypad authored fallback keeps the same three plates without art', () => {
  const { surface } = keypadSurface(null);
  assert.deepEqual(surface.plates.map((p) => [p.role, p.rect.x, p.rect.y]), [
    ['keypad-frame', 253, 83],
    ['keypad-panel-top', 252, 82],
    ['keypad-metal-frame', 190, 43],
  ]);
  assert.deepEqual(rop5KeypadFormPlates(surface).map((p) => p.sprite.dataIdx), [0, 34, 1]);
});

/* --------------------------------- jigsaw --------------------------------- */

function jigsaw(geometry = null) {
  const game = createRoP5Jigsow({
    rowData: { row: 0, image: 452, cols: 4, rows: 3, count: 12 },
    success: 10, cancel: 11,
    board: { x: 200, y: 169, w: 548, h: 300 },
    tray: { x: 121, y: 86, w: 710, h: 460 },
    rand: () => 0,
  });
  game.geometry = geometry;
  return game;
}

test('P5-UI-08: jigsaw plan starts with the native form-37 card plate', () => {
  const geometry = geometryOf(37);
  const game = jigsaw({ ...geometry, cancel: geometry.layout.reg[8] });
  const plan = planRoP5Jigsow(game);
  assert.equal(plan.ops[0].kind, 'jigsow-dim');
  assert.deepEqual(plan.ops[1], {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'jigsow-frame',
    x: 37,
    y: 62,
    sprite: { setNo: 451, dataIdx: 0, cutIdx: 0 },
  });
  assert.equal(rop5JigsowFormPlates(game).length, 1);
});

test('P5-UI-08: jigsaw without geometry keeps pieces but no synthetic frame', () => {
  const game = jigsaw(null);
  const plan = planRoP5Jigsow(game);
  assert.ok(!plan.ops.some((op) => op.role === 'jigsow-frame'));
  assert.ok(!plan.ops.some((op) => op.kind === 'sprite'));
  assert.equal(rop5JigsowFormPlates(game).length, 0);
});

test('P5-UI-08: jigsaw cancel paints its pressed set-263 state in PLAY', () => {
  const geometry = geometryOf(37);
  const game = jigsaw({ ...geometry, cancel: geometry.layout.reg[8] });
  game.state = ROP5_JIGSOW_STATE.PLAYING;
  game.cancelPressed = true;
  const cancel = planRoP5Jigsow(game).ops.find((op) => op.role === 'jigsow-cancel');
  assert.deepEqual([cancel.sprite.setNo, cancel.sprite.dataIdx, cancel.x, cancel.y], [263, 4, 851, 0]);
});

/* --------------------------------- scratch -------------------------------- */

function scratch(geometry = null) {
  return createRoP5Scratch({
    row: { row: 0, imageId: 496, foreCount: 2, foreOffsets: [{ x: 0, y: 0 }, { x: 274, y: 0 }] },
    success: 10, cancel: 11,
    foreSizes: [{ w: 274, h: 300 }, { w: 274, h: 300 }],
    origin: { x: 200, y: 169 },
    geometry,
  });
}

test('P5-UI-08: scratch plan paints the form-38 card on the scratch stage first', () => {
  const geometry = geometryOf(38);
  const game = scratch({ ...geometry, origin: { x: 200, y: 169 }, cancelRect: geometry.layout.reg[6] });
  const plan = roP5ScratchPlan(roP5ScratchSurface(game));
  assert.equal(plan.ops[0].role, 'scratch-dim');
  assert.deepEqual(plan.ops[1], {
    kind: 'sprite',
    stage: 'scratch',
    role: 'scratch-frame',
    x: 37,
    y: 62,
    sprite: { setNo: 451, dataIdx: 0, cutIdx: 0 },
  });
  assert.ok(plan.ops.findIndex((op) => op.role === 'scratch-frame')
    < plan.ops.findIndex((op) => op.kind === 'fore'), 'frame under the fore grid');
  assert.equal(rop5ScratchFormPlates(roP5ScratchSurface(game)).length, 1);
});

test('P5-UI-08: scratch cancel uses its pressed state and geometry rect', () => {
  const geometry = geometryOf(38);
  const game = scratch({ ...geometry, origin: { x: 200, y: 169 }, cancelRect: geometry.layout.reg[6] });
  game.state = ROP5_SCRATCH_STATE.PLAY;
  game.cancelPressed = true;
  const plan = roP5ScratchPlan(roP5ScratchSurface(game));
  const cancel = plan.ops.find((op) => op.role === 'scratch-cancel');
  assert.deepEqual([cancel.sprite.setNo, cancel.sprite.dataIdx], [263, 4]);
  assert.deepEqual([cancel.x, cancel.y], [851, 0]);
});

/* ----------------------------------- dial --------------------------------- */

test('P5-UI-08: dial plan z-order is frame < face < ring', () => {
  const geometry = geometryOf(42);
  const dial = createRoP5DialLock(
    { targets: [1, 2, 3], successScript: 10, cancelScript: 11 },
    { geometry, cx: 481, cy: 351, radius: 155 },
  );
  const plan = roP5DialPlan(roP5DialSurface(dial));
  const frame = plan.ops.find((op) => op.role === 'dial-frame');
  const ring = plan.ops.find((op) => op.role === 'dial-ring');
  const face = plan.ops.find((op) => op.role === 'dial-face');
  assert.deepEqual([frame.sprite.setNo, frame.sprite.dataIdx, frame.x, frame.y], [459, 24, 257, 143]);
  assert.deepEqual([ring.sprite.setNo, ring.sprite.dataIdx, ring.x, ring.y], [459, 25, 257, 143]);
  assert.ok(face, 'dial-face op present');
  assert.deepEqual([face.kind, face.setNo, face.imageIdx], ['dial-image', 501, 1],
    'dial face is the IMG 501:1 dial-image op under the ring');
  assert.ok(plan.ops.indexOf(frame) < plan.ops.indexOf(face), 'frame < face');
  assert.ok(plan.ops.indexOf(face) < plan.ops.indexOf(ring), 'face < ring (SET_459:25 pointer sits above the wheel)');
});

test('P5-UI-08: dial cancel paints its pressed set-263 state in INPUT', () => {
  const geometry = geometryOf(42);
  let dial = createRoP5DialLock(
    { targets: [1, 2, 3], successScript: 10, cancelScript: 11 },
    { geometry, cx: 481, cy: 351, radius: 155 },
  );
  for (let i = 0; i < 11; i += 1) dial = stepRoP5DialLock(dial);
  assert.equal(dial.state, 0, 'fade-in lands in INPUT');
  dial = { ...dial, cancelPressed: true };
  const cancel = roP5DialPlan(roP5DialSurface(dial)).ops.find((op) => op.role === 'dial-cancel');
  assert.deepEqual([cancel.sprite.setNo, cancel.sprite.dataIdx, cancel.x, cancel.y], [263, 4, 851, 0]);
});

test('P5-UI-08: dial helper stays empty without mounted form-42 geometry', () => {
  assert.deepEqual(rop5DialFormPlates({ geometry: null }), []);
  assert.deepEqual(rop5DialFormPlates({ geometry: { form: { formId: 41 } } }), []);
});

/* ---------------------------------- montage ------------------------------- */

function montageGeometry() {
  const geometry = geometryOf(39);
  const spriteRect = (dataIdx) => spriteControls(geometry, 455).find((s) => s.dataIdx === dataIdx).rect;
  const set = parseRoP5SpriteSet(new Uint8Array(fs.readFileSync(
    path.join(ROOT, 'public/assets5/blobs/sprite.png/1_455.bin'),
  )), 455);
  return {
    ...geometry,
    sets: { 455: set },
    portraitSet: 456,
    portrait: {
      face: [0, 6, 13], hairBack: [0, 6, 13, 18, 22, 26],
      hairFront: [0, 6, 13, 18, 22, 26], eye: [0, 6, 13, 18, 22],
      nose: [0, 6, 13, 18], mouth: [0, 6, 13, 18],
    },
    change: { set: 455, data: 19 },
    texts: {
      parts: ['a', 'b', 'c', 'd', 'e'], cancel: 'c', ok: 'o', testimony: 't',
      acceptOk: 'ao', acceptCancel: 'ac', title: 'ti', body: ['b1'],
      yes: 'y', no: 'n', check: 'ck',
    },
    backdrops: [{ set: 455, data: 1, rect: spriteRect(1) }],
    overlays: [
      { set: 455, data: 17, rect: spriteRect(17) },
      { set: 455, data: 18, rect: spriteRect(18) },
      { set: 455, data: 0, rect: spriteRect(0) },
    ],
  };
}

test('P5-UI-08: montage helpers expose the frame and looping ornament plates', () => {
  const geometry = montageGeometry();
  const view = { geometry, frames: 0 };
  assert.deepEqual(rop5MontageFormPlates(view).map((op) => [op.sprite.setNo, op.sprite.dataIdx]),
    [[455, 1]]);
  assert.deepEqual(rop5MontageFormOverlays(view).map((op) => op.sprite.dataIdx), [17, 18, 0]);
  assert.deepEqual(rop5MontageFormPlates({ geometry: null }), []);
});

test('P5-UI-08: montage native paint keeps the frame and pressed arrow states', () => {
  const view = createRoP5Montage({ match: 1, mismatch: 11, cancel: 12, geometry: montageGeometry() });
  const ops = roP5MontagePaintOps(view, 960, 640);
  assert.ok(ops.some((op) => op.kind === 'sprite' && op.role === 'montage-frame'
    && op.sprite.dataIdx === 1), 'frame data 1');
  assert.ok(ops.some((op) => op.kind === 'sprite' && op.sprite.dataIdx === 18), 'looping glint data 18');
  const arrowAt = (state) => roP5MontagePaintOps(state, 960, 640)
    .find((op) => op.role === 'montage-arrow' && op.x === 758 && op.y === 158);
  const pressed = roP5MontagePress(view, 'face-right');
  assert.equal(arrowAt(pressed).sprite.dataIdx, 7, 'pressed right arrow');
  assert.equal(arrowAt(roP5MontagePress(pressed, null)).sprite.dataIdx, 5, 'idle right arrow after release');
});
