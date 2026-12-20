// Wave 3 Job 3 (`w3-worldmap`, migrated Wave 6B Job 3): Form 35 (`1_34.bin`)
// Seoul WorldMap canonical `createCflUiWorldMapForm` + `drawCflUiForm`
// checks, Korean SET_07 location labels, and the structural mid-chapter
// destination unlock fix (SET_14 rows name investigation maps with no chapter
// start, so progress-gated unlock soft-locked).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { rop5BuildWorldMapModel } from '../../../src/packs/rop5/host/boot.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import {
  createRoP5WorldMapView,
  rop5WorldMapRows,
  rop5WorldMapActivate,
} from '../../../src/packs/rop5/ui/worldmap.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
} from '../../../src/packs/rop5/render/form-paint.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiWorldMapForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const loadTables = () => parseRoP5Tables(
  new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin'))),
);
const realParsedForm = (formId) => parseRoP5Form(
  new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'gameui.png', `1_${formId - 1}.bin`))),
  { formIndex: formId - 1 },
);
const SURFACE = Object.freeze({ width: 960, height: 640 });
const FORM35_HYDRATION = ROP5_FORM_HYDRATION[35];
const WORLDMAP_REQUIRED_SETS = ROP5_FORM_REQUIRED_SETS[35];

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const texts = [];
  const arcs = [];
  const draws = [];
  const scales = [];
  const translates = [];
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
    translate(x, y) {
      translates.push([x, y]);
    },
    scale(x, y) {
      scales.push([x, y]);
    },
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
    arc(x, y, r) {
      arcs.push({ x, y, r });
    },
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle });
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
  return { ctx, fills, strokes, texts, arcs, draws, scales, translates };
}

/** Real sprite-set asset adapter backed by shipped `sprite.png/1_<n>.bin` blobs. */
function createSpriteAssets(seen = null) {
  const spriteDir = path.join(ASSETS5, 'blobs', 'sprite.png');
  const cache = new Map();
  const spriteSet = (setNo) => {
    if (seen) seen.push({ type: 'spriteSet', setNo });
    if (!Number.isInteger(setNo) || setNo < 0) return null;
    if (!cache.has(setNo)) {
      const filePath = path.join(spriteDir, `1_${setNo}.bin`);
      cache.set(
        setNo,
        fs.existsSync(filePath)
          ? parseRoP5SpriteSet(new Uint8Array(fs.readFileSync(filePath)), setNo, { allowTrailing: true })
          : null,
      );
    }
    return cache.get(setNo);
  };
  return {
    spriteSet,
    spriteImage(setNo, idx) {
      if (seen) seen.push({ type: 'spriteImage', setNo, idx });
      return { width: 8, height: 8, setNo, idx };
    },
    imageAt(setNo, idx) {
      if (seen) seen.push({ type: 'imageAt', setNo, idx });
      return { drawable: { width: 60, height: 60, setNo, idx }, w: 60, h: 60 };
    },
    imageSize: () => ({ w: 8, h: 8 }),
    measure: () => 8,
  };
}

function createWorldMap(model, extra = {}) {
  return createCflUiWorldMapForm(realParsedForm(35), {
    surface: SURFACE,
    entries: model.entries,
    cursor: model.cursor,
    ...extra,
  });
}

function drawWithTrace(ctx, form, assets) {
  const ops = [];
  drawCflUiForm(ctx, form, assets, { traceSink: (op) => ops.push(op) });
  return ops;
}

function spriteOpsFor(ops, setNo, dataIdx = null) {
  return ops.filter(
    (op) => op.kind === 'sprite' && op.setNo === setNo && (dataIdx === null || op.dataIdx === dataIdx),
  );
}

function assertNoWireframes(fills) {
  for (const fill of fills) {
    assert.notEqual(fill.style, '#162236', 'no #162236 wireframe fill');
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
  }
  assert.ok(!fills.some((f) => f.h === 50), 'no fake 50px header bar fill');
}

test('w3-worldmap: FORM35 hydration + required sets name the native art', () => {
  assert.deepEqual(
    [...FORM35_HYDRATION.panels],
    ['pnlWorldMapBG', 'pnlLocationInfoTextArea', 'pnlLocationImageArea', 'pnlHighestLayer',
      'pnlArrowUp', 'pnlArrowDown', 'pnlArrowLeft', 'pnlArrowRight'],
  );
  assert.deepEqual(
    FORM35_HYDRATION.sprites.map((s) => `${s.set}:${s.data}:${s.role}`),
    ['422:0:form-rail', '422:3:form-arrow', '422:6:form-arrow', '422:9:form-arrow', '422:12:form-arrow'],
  );
  assert.deepEqual([...FORM35_HYDRATION.hideSets], []);
  assert.deepEqual(
    [...WORLDMAP_REQUIRED_SETS],
    [423, ...Array.from({ length: 22 }, (_, i) => 424 + i), 422],
  );
  assert.ok(Object.isFrozen(FORM35_HYDRATION), 'hydration frozen');
  assert.ok(Object.isFrozen(FORM35_HYDRATION.panels), 'panels frozen');
  assert.ok(Object.isFrozen(WORLDMAP_REQUIRED_SETS), 'required sets frozen');
});

test('w3-worldmap: model carries Korean SET_07 label/district, unlocked without progress opts', () => {
  const tables = loadTables();
  const model = rop5BuildWorldMapModel(tables, 0);
  assert.ok(model, 'row 0 model built');
  const entry = model.entries.find((e) => e.mapNo === 3);
  assert.ok(entry, 'map 3 destination present');
  assert.equal(entry.label, '양지 태권도장', 'SET_07 Korean location name');
  assert.equal(entry.district, '종로구 효제동', 'SET_07 Korean district');
  assert.equal(entry.unlocked, true, 'structurally unlocked by default');

  // The soft-lock regression: map 3 starts no chapter, so the old
  // progress gate (curMap/fieldMap/chapter/cleared) left it locked.
  const stranded = rop5BuildWorldMapModel(
    tables, 0, { curMap: -1, fieldMap: -1, chapter: -1, cleared: [] },
  );
  assert.equal(
    stranded.entries.find((e) => e.mapNo === 3).unlocked, true,
    'mid-chapter destination unlocked even with curMap -1',
  );
  assert.ok(
    model.entries.filter((e) => e.mapNo < 0).every((e) => e.unlocked === false),
    'mapNo -1 padding entries stay locked',
  );

  // Explicit lock channels: lockedMaps (array or Set) and isUnlocked.
  const bySet = rop5BuildWorldMapModel(tables, 0, { isUnlocked: (e) => e.mapNo !== 3 });
  assert.equal(bySet.entries.find((e) => e.mapNo === 3).unlocked, false, 'isUnlocked false locks');
  assert.equal(bySet.entries.find((e) => e.mapNo === 3).label, '양지 태권도장', 'label survives the lock');
});

test('w3-worldmap: lockedMaps marks map 3 locked and activation refuses by name', () => {
  const tables = loadTables();
  for (const lockedMaps of [[3], new Set([3])]) {
    const model = rop5BuildWorldMapModel(tables, 0, { lockedMaps });
    assert.equal(model.entries.find((e) => e.mapNo === 3).unlocked, false, 'map 3 explicitly locked');
    const view = createRoP5WorldMapView(model);
    const row = rop5WorldMapRows(view, 960, 640).find((r) => r.kind === 'location' && r.mapNo === 3);
    assert.ok(row, 'location row for map 3');
    const refused = rop5WorldMapActivate(view, row);
    assert.equal(refused.fx[0].type, 'refusal');
    assert.match(refused.fx[0].reason, /worldmap-location-locked/);
  }
  // Unlocked sibling still resolves through the vm-verb lane.
  const open = rop5BuildWorldMapModel(tables, 0);
  const view = createRoP5WorldMapView(open);
  const row = rop5WorldMapRows(view, 960, 640).find((r) => r.kind === 'location' && r.mapNo === 3);
  const picked = rop5WorldMapActivate(view, row);
  assert.ok(picked.fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveWorldMap' && f.args[0] === 3));
});

test('w3-worldmap: view entries and rows preserve district + loc', () => {
  const tables = loadTables();
  const model = rop5BuildWorldMapModel(tables, 0);
  const view = createRoP5WorldMapView(model);
  const entry = view.entries.find((e) => e.mapNo === 3);
  assert.equal(entry.district, '종로구 효제동', 'view entry preserves district');
  const row = rop5WorldMapRows(view, 960, 640).find((r) => r.kind === 'location' && r.mapNo === 3);
  assert.equal(row.district, '종로구 효제동', 'location row preserves district');
  assert.equal(row.loc, 1, 'location row preserves loc');
  assert.equal(row.label, '양지 태권도장', 'location row preserves label');
});

test('w3-worldmap: createCflUiWorldMapForm paints Seoul map + SET_422 chrome + Korean labels live', () => {
  const tables = loadTables();
  const model = rop5BuildWorldMapModel(tables, 0);
  const view = createRoP5WorldMapView(model);
  const locRow = rop5WorldMapRows(view, 960, 640).find((b) => b.kind === 'location');
  const seen = [];
  const assets = createSpriteAssets(seen);
  const wm = createWorldMap(model, { camX: 0, camY: 0 });
  const rec = recordingCtx();
  const ops = drawWithTrace(rec.ctx, wm.form, assets);
  assert.ok(ops.length > 0, 'base + map + pins + chrome + labels emitted');
  assert.ok(rec.draws.length > 0, 'native sprites and pin images drawn');

  // Opaque #000000 base first, followed strictly by #000000 pin nameplates.
  assert.deepEqual(
    { ...rec.fills[0] }, { x: 0, y: 0, w: 960, h: 640, style: '#000000' },
    'opaque #000000 base first',
  );
  assert.equal(rec.fills.length, 3, 'opaque base + two black nameplate fills (no synthetic pill or cards)');
  assert.ok(rec.fills.every((f) => f.style === '#000000'), 'every rect fill is #000000');
  assert.deepEqual(rec.strokes, [], 'no synthetic pill/card strokes');
  assert.deepEqual(rec.arcs, [], 'no synthetic circles');

  // SET_423:0 Seoul map backdrop at camera (0, 0), drawn 1:1 (no rescaling).
  const baseMapOps = spriteOpsFor(ops, 423, 0);
  assert.ok(baseMapOps.length > 0, 'SET_423:0 Seoul map painted');
  assert.ok(
    baseMapOps.every((op) => op.w === op.srcRect[2] && op.h === op.srcRect[3]),
    'Seoul backdrop tiles are not rescaled by drawCflUiForm',
  );
  assert.ok(seen.some((e) => e.type === 'spriteSet' && e.setNo === 423), 'live draw reads SET_423');
  assert.ok(seen.some((e) => e.type === 'spriteSet' && e.setNo === 422), 'live draw reads SET_422');
  assert.ok(seen.some((e) => e.type === 'imageAt' && e.setNo === 465), 'live draw reads IMG 465');

  // Both authored pins (loc 0 + loc 1) paint their unselected IMG 465 icons.
  assert.ok(ops.some((op) => op.kind === 'image' && op.setNo === 465 && op.imgNo === 0), 'IMG 465:0 painted');
  assert.ok(ops.some((op) => op.kind === 'image' && op.setNo === 465 && op.imgNo === locRow.iconType),
    `IMG 465:${locRow.iconType} painted`);

  // No location is selected yet: no SET_424..445 card, no 422:21 halo.
  // Vignettes 422:23..26 and the right arrow appear clip (422:13) paint;
  // rail (422:0..2) and up/down/left arrows stay hidden at (0, 0) pre-pan.
  assert.equal(spriteOpsFor(ops, locRow.pinSpriteSet).length, 0, 'unselected frame paints no location card');
  assert.equal(spriteOpsFor(ops, 422, 21).length, 0, 'unselected frame paints no 422:21 halo');
  for (const data of [13, 23, 24, 25, 26]) {
    assert.ok(spriteOpsFor(ops, 422, data).length > 0, `422:${data} chrome painted`);
  }
  for (const hiddenData of [0, 1, 2, 3, 4, 6, 7, 9, 10]) {
    assert.equal(spriteOpsFor(ops, 422, hiddenData).length, 0, `422:${hiddenData} hidden in initial frame`);
  }

  // Korean SET_07 pin labels paint once each with #ffffff unselected ink.
  const paintedTexts = rec.texts.map((t) => t.text);
  assert.equal(
    paintedTexts.filter((text) => text === locRow.label).length,
    1,
    'place name painted once as Slot 1 pin label',
  );
  assert.ok(paintedTexts.includes('폐쇄된 공사장'), 'cursor pin label painted');
  assert.ok(!paintedTexts.includes(locRow.district), 'no selected location: district info text not painted');
  assert.ok(!paintedTexts.includes('목적지'), 'no rail prompt text in native rest frame');
  assert.ok(
    rec.texts.some((t) => t.text === locRow.label && t.style === '#ffffff'),
    'unselected pin label uses #ffffff ink',
  );
  assert.ok(
    ops.some((op) => op.kind === 'text' && op.text === locRow.label && op.color === '#ffffff'),
    'unselected trace text op uses #ffffff ink',
  );
  assert.ok(!paintedTexts.includes('이동할 장소를 선택하세요'), 'no synthetic header pill');
  assert.ok(!paintedTexts.includes('닫기'), 'no synthetic CancelBtn label');
  assertNoWireframes(rec.fills);

  // Interior camera after a user pan shifts SET_423:0 by (-100, -100) and
  // reveals all four SET_422 edge-arrow appear groups (still no rail plate).
  wm.setState({ camX: 100, camY: 100, panned: true });
  const panOps = drawWithTrace(recordingCtx().ctx, wm.form, assets);
  const panMapOps = spriteOpsFor(panOps, 423, 0);
  assert.equal(panMapOps[0].x, baseMapOps[0].x - 100, 'map backdrop pans -camX');
  assert.equal(panMapOps[0].y, baseMapOps[0].y - 100, 'map backdrop pans -camY');
  for (const data of [4, 7, 10, 13]) {
    assert.ok(spriteOpsFor(panOps, 422, data).length > 0, `interior camera 422:${data} arrow appear`);
  }
  assert.equal(spriteOpsFor(panOps, 422, 0).length, 0, 'interior camera still paints no rail plate');

  // Selecting locRow (index 0, map 3) paints its SET_425 card, 422:21 halo,
  // selected pin image (5 + iconType), and turns its label #eb7400 while
  // the unselected sibling stays #ffffff.
  wm.setSelectedPin(locRow.entry);
  wm.setState({ cardShown: true });
  const selCtx = recordingCtx();
  const selOps = drawWithTrace(selCtx.ctx, wm.form, assets);
  assert.ok(spriteOpsFor(selOps, locRow.pinSpriteSet, 0).length > 0,
    `selected location paints SET_${locRow.pinSpriteSet}:0 card`);
  assert.ok(spriteOpsFor(selOps, 422, 21).length > 0, 'selected location paints 422:21 halo');
  assert.ok(
    selOps.some((op) => op.kind === 'image' && op.setNo === 465 && op.imgNo === 5 + locRow.iconType),
    `selected pin uses IMG 465:${5 + locRow.iconType}`,
  );
  assert.ok(
    selCtx.texts.some((t) => t.text === locRow.label && t.style === '#eb7400'),
    'selected pin label turns #eb7400',
  );
  assert.ok(
    selOps.some((op) => op.kind === 'text' && op.text === locRow.label && op.color === '#eb7400'),
    'selected trace text op uses #eb7400',
  );
  assert.ok(
    selCtx.texts.some((t) => t.text === '폐쇄된 공사장' && t.style === '#ffffff'),
    'unselected sibling pin label stays #ffffff',
  );
  assertNoWireframes(selCtx.fills);
});

test('w3-worldmap: appear/settle progression runs via genuine processTick, draws stay pure', () => {
  const tables = loadTables();
  const model = rop5BuildWorldMapModel(tables, 0);
  const assets = createSpriteAssets();
  const wm = createWorldMap(model, {
    camX: 100,
    camY: 100,
    panned: true,
    showRail: true,
  });
  const appearPairs = [
    { appearReg: 2, idleReg: 1, appearData: 1, idleData: 0, label: 'rail' },
    { appearReg: 7, idleReg: 6, appearData: 4, idleData: 3, label: 'arrow-up' },
    { appearReg: 10, idleReg: 9, appearData: 7, idleData: 6, label: 'arrow-down' },
    { appearReg: 13, idleReg: 12, appearData: 10, idleData: 9, label: 'arrow-left' },
    { appearReg: 16, idleReg: 15, appearData: 13, idleData: 12, label: 'arrow-right' },
  ];

  // Repeated pure draws never advance tickCount or appear/idle visibility.
  let ops = [];
  for (let i = 0; i < 10; i += 1) {
    ops = drawWithTrace(recordingCtx().ctx, wm.form, assets);
  }
  assert.equal(wm.getState().tickCount, 0, 'drawCflUiForm never advances tickCount');
  for (const p of appearPairs) {
    assert.equal(wm.form.controlByReg(p.appearReg).isHidden(), false, `${p.label} appear visible at tick 0`);
    assert.equal(wm.form.controlByReg(p.idleReg).isHidden(), true, `${p.label} idle hidden at tick 0`);
    assert.equal(wm.form.controlByReg(p.appearReg).anim.cutIdx, 0, `${p.label} appear cut stays 0`);
    assert.ok(spriteOpsFor(ops, 422, p.appearData).length > 0, `${p.label} appear sprite emitted`);
    assert.equal(spriteOpsFor(ops, 422, p.idleData).length, 0, `${p.label} idle sprite withheld`);
  }

  // Mid-appear (4 genuine ticks): appear clips advance, idle stays hidden.
  for (let t = 0; t < 4; t += 1) wm.form.processTick(assets.spriteSet);
  assert.equal(wm.getState().tickCount, 4);
  for (const p of appearPairs) {
    assert.equal(wm.form.controlByReg(p.appearReg).isHidden(), false, `${p.label} appear still visible at tick 4`);
    assert.equal(wm.form.controlByReg(p.appearReg).anim.cutIdx, 4, `${p.label} appear cut advanced to 4`);
    assert.equal(wm.form.controlByReg(p.idleReg).isHidden(), true, `${p.label} idle still hidden at tick 4`);
  }

  // Completing the 9-cut appear clips fires SPRITE_END and flips to idle.
  for (let t = 0; t < 5; t += 1) wm.form.processTick(assets.spriteSet);
  assert.equal(wm.getState().tickCount, 9);
  const idleOps = drawWithTrace(recordingCtx().ctx, wm.form, assets);
  for (const p of appearPairs) {
    assert.equal(wm.form.controlByReg(p.appearReg).isHidden(), true, `${p.label} appear hidden after SPRITE_END`);
    assert.equal(wm.form.controlByReg(p.idleReg).isHidden(), false, `${p.label} idle visible after SPRITE_END`);
    assert.equal(spriteOpsFor(idleOps, 422, p.appearData).length, 0, `${p.label} appear no longer emitted`);
    assert.ok(spriteOpsFor(idleOps, 422, p.idleData).length > 0, `${p.label} idle sprite emitted`);
  }

  // Current-pin dynamic pulse/mark (422:22, 422:19) hold cut 0 through settleTicks (36),
  // then progress once tickCount > settleTicks.
  while (wm.getState().tickCount < 36) wm.form.processTick(assets.spriteSet);
  const preSettleOps = drawWithTrace(recordingCtx().ctx, wm.form, assets);
  assert.equal(spriteOpsFor(preSettleOps, 422, 22)[0].cutIdx, 0, '422:22 holds cut 0 through tick 36');
  assert.equal(spriteOpsFor(preSettleOps, 422, 19)[0].cutIdx, 0, '422:19 holds cut 0 through tick 36');

  for (let t = 0; t < 4; t += 1) wm.form.processTick(assets.spriteSet);
  assert.equal(wm.getState().tickCount, 40);
  const settledOps = drawWithTrace(recordingCtx().ctx, wm.form, assets);
  assert.equal(spriteOpsFor(settledOps, 422, 22)[0].cutIdx, 4, '422:22 advances after settleTicks');
  assert.equal(spriteOpsFor(settledOps, 422, 19)[0].cutIdx, 4, '422:19 advances after settleTicks');
});

test('w3-worldmap: headless paint + locked + minimal ctx never throw', () => {
  const tables = loadTables();
  const model = rop5BuildWorldMapModel(tables, 0);
  const locRow = rop5WorldMapRows(createRoP5WorldMapView(model), 960, 640).find((b) => b.kind === 'location');
  const wm = createWorldMap(model, { camX: 0, camY: 0 });

  // Headless (assets null): opaque base + Slot 1 pin labels on #000000 plates
  // paint cleanly with zero synthetic pills, cards, or Cancel controls.
  const headless = recordingCtx();
  const headlessOps = drawWithTrace(headless.ctx, wm.form, null);
  assert.ok(headlessOps.length > 0, 'headless base + labels emitted');
  assert.deepEqual(
    { ...headless.fills[0] },
    { x: 0, y: 0, w: 960, h: 640, style: '#000000' },
    'headless opaque #000000 base',
  );
  assert.equal(headless.fills.length, 3, 'headless paints only base + black nameplate fills');
  assert.ok(headless.fills.every((f) => f.style === '#000000'), 'headless nameplate plates are #000000');
  assert.deepEqual(headless.strokes, [], 'headless paints no synthetic strokes');
  assert.deepEqual(headless.arcs, [], 'headless paints no synthetic pin arcs');
  const headlessTexts = headless.texts.map((t) => t.text);
  assert.ok(headlessTexts.includes(locRow.label), 'headless Korean place name painted');
  assert.ok(!headlessTexts.includes(locRow.district), 'headless unselected frame paints no district info text');
  assert.ok(!headlessTexts.includes('목적지'), 'headless paints no rail prompt text');
  assert.ok(!headlessTexts.includes('이동할 장소를 선택하세요'), 'no synthetic move-prompt pill');
  assert.ok(!headlessTexts.includes('닫기'), 'no synthetic Form 35 cancel label');
  assertNoWireframes(headless.fills);
  assert.doesNotThrow(() => drawCflUiForm(null, wm.form, null), 'null ctx never throws');
  const nullFormCtx = recordingCtx();
  assert.doesNotThrow(() => drawCflUiForm(nullFormCtx.ctx, null, null), 'null form never throws');
  assert.equal(nullFormCtx.fills.length, 0, 'null form paints nothing');

  // Locked location: form stays clean and non-throwing; refusal lives in
  // rop5WorldMapActivate, never in a synthetic muted card.
  const lockedModel = rop5BuildWorldMapModel(tables, 0, { lockedMaps: [3] });
  const lockedWm = createWorldMap(lockedModel, { camX: 0, camY: 0 });
  const lockedCtx = recordingCtx();
  const lockedOps = drawWithTrace(lockedCtx.ctx, lockedWm.form, null);
  assert.ok(lockedOps.length > 0, 'locked map still emits base + native labels');
  assert.deepEqual(
    { ...lockedCtx.fills[0] },
    { x: 0, y: 0, w: 960, h: 640, style: '#000000' },
    'locked mode keeps the opaque base',
  );
  assert.equal(lockedCtx.fills.length, 3, 'locked mode paints only base + black nameplate fills');
  assert.deepEqual(lockedCtx.strokes, [], 'locked mode paints no synthetic card stroke');
  assert.ok(lockedCtx.texts.some((t) => t.text === locRow.label), 'locked location keeps its native label');
  assert.ok(!lockedCtx.texts.some((t) => t.text === locRow.district), 'locked unselected frame paints no district info text');
  assert.ok(!lockedCtx.texts.some((t) => t.text === '잠김'), 'no synthetic locked subtitle');
  assertNoWireframes(lockedCtx.fills);

  // Minimal ctx (no arc/measureText) + live assets still paints base + labels.
  const liveAssets = createSpriteAssets();
  const minimal = recordingCtx();
  delete minimal.ctx.arc;
  delete minimal.ctx.measureText;
  const minimalOps = drawWithTrace(minimal.ctx, wm.form, liveAssets);
  assert.ok(minimalOps.length > 0, 'minimal ctx still emits base + labels');
  assert.ok(minimal.texts.some((t) => t.text === locRow.label), 'minimal ctx paints the name');
  assert.ok(!minimal.texts.some((t) => t.text === locRow.district), 'minimal ctx paints no district info text');
  assert.ok(!minimal.texts.some((t) => t.text === '목적지'), 'minimal ctx paints no rail prompt text');
  const bare = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    fillRect() {}, strokeRect() {}, fillText() {}, strokeText() {},
  };
  assert.doesNotThrow(
    () => drawCflUiForm(bare, wm.form, liveAssets),
    'bare ctx + live assets never throws',
  );
});
