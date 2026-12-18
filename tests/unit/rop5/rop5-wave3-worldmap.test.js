// Wave 3 Job 3 (`w3-worldmap`): Form 35 (`1_34.bin`) Seoul WorldMap
// native art painter, Korean SET_07 location labels, and the structural
// mid-chapter destination unlock fix (SET_14 rows name investigation
// maps with no chapter start, so progress-gated unlock soft-locked).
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
import {
  ROP5_FORM35_HYDRATION,
  ROP5_WORLDMAP_REQUIRED_SETS,
  paintRoP5WorldMap,
} from '../../../src/packs/rop5/render/worldmap-paint.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const loadTables = () => parseRoP5Tables(
  new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin'))),
);
const PLAN = Object.freeze({ viewW: 960, viewH: 640 });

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

/** Fake scene assets: records requested sets and resolved sprite data. */
function recordingAssets(seen, requested) {
  return {
    requestSet(setNo) {
      requested.push(setNo);
    },
    requestImage(setNo, idx) {
      seen.push({ type: 'requestImage', setNo, idx });
    },
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      const datas = Array.from({ length: 512 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }));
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
        links: [{ flags: 0 }],
        spriteDatas: proxied,
        datas: proxied,
      };
    },
    spriteImage: (setNo, idx) => ({ setNo, idx }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    measure: () => 8,
  };
}

function seenData(seen, setNo) {
  return seen.filter((e) => e.type === 'data' && e.setNo === setNo).map((e) => e.dataIdx);
}

const spr = (setNo, dataIdx, x = 0, y = 0) => ({
  kind: 'sprite', stage: 'uiForm', x, y, sprite: { setNo, dataIdx, cutIdx: 0 },
});

/** Real router-shaped frame: worldmap rows as buttons + SET_422 ops. */
function worldMapFrame(model, pressedPanel = null) {
  const view = createRoP5WorldMapView(model);
  const buttons = rop5WorldMapRows(view, 960, 640).map((row) => ({ ...row }));
  const spriteOps = ROP5_FORM35_HYDRATION.sprites.map((s, i) => spr(s.set, s.data, i * 37, i * 53));
  return { screen: 'worldmap', formId: 35, pressedPanel, buttons, spriteOps };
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
    [...ROP5_FORM35_HYDRATION.panels],
    ['pnlWorldMapBG', 'pnlLocationInfoTextArea', 'pnlLocationImageArea', 'pnlHighestLayer',
      'pnlArrowUp', 'pnlArrowDown', 'pnlArrowLeft', 'pnlArrowRight'],
  );
  assert.deepEqual(
    ROP5_FORM35_HYDRATION.sprites.map((s) => `${s.set}:${s.data}:${s.role}`),
    ['422:0:form-rail', '422:3:form-arrow', '422:6:form-arrow', '422:9:form-arrow', '422:12:form-arrow'],
  );
  assert.deepEqual([...ROP5_FORM35_HYDRATION.hideSets], []);
  assert.deepEqual(
    [...ROP5_WORLDMAP_REQUIRED_SETS],
    [423, ...Array.from({ length: 22 }, (_, i) => 424 + i), 422],
  );
  assert.ok(Object.isFrozen(ROP5_FORM35_HYDRATION), 'hydration frozen');
  assert.ok(Object.isFrozen(ROP5_FORM35_HYDRATION.panels), 'panels frozen');
  assert.ok(Object.isFrozen(ROP5_WORLDMAP_REQUIRED_SETS), 'required sets frozen');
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

test('w3-worldmap: paintRoP5WorldMap paints Seoul map + SET_422 chrome + Korean labels live', () => {
  const tables = loadTables();
  const model = rop5BuildWorldMapModel(tables, 0);
  const frame = worldMapFrame(model);
  const locRow = frame.buttons.find((b) => b.kind === 'location');
  const seen = [];
  const requested = [];
  const { ctx, fills, strokes, texts, arcs, scales, translates } = recordingCtx();
  const painted = paintRoP5WorldMap(ctx, frame, PLAN, recordingAssets(seen, requested));
  assert.ok(painted > 0, 'base + map + pins + chrome + labels painted');

  // Live mode warms the Seoul map, all native pin sets, and chrome, then fills base.
  assert.deepEqual(requested, [...ROP5_WORLDMAP_REQUIRED_SETS], 'requestSet warms 423, 424..445, 422');
  assert.deepEqual(
    { ...fills[0] }, { x: 0, y: 0, w: 960, h: 640, style: '#000000' },
    'opaque #000000 base first',
  );
  assert.equal(fills.length, 2, 'only the opaque base + one black nameplate fill: no synthetic pill or cards');
  assert.equal(fills[1].style, '#000000', 'pin nameplate sits on a #000000 plate');
  assert.deepEqual(strokes, [], 'no synthetic pill/card strokes');
  assert.deepEqual(arcs, [], 'no synthetic circles');

  // SET_423:0 Seoul map under the camera translate (default 0,0).
  assert.ok(seenData(seen, 423).includes(0), 'SET_423:0 Seoul map painted');
  assert.equal(translates.length, 1, 'one backdrop translate call');
  assert.ok(translates[0][0] === 0 && translates[0][1] === 0, 'backdrop translates by (-camX, -camY)');
  assert.deepEqual(scales, [], 'Seoul backdrop is not rescaled by the painter');

  // Live paint also warms the IMG 465 pin images (0..9); the mock imageAt
  // returns null, so no IMG 465 blit lands, but every warm is recorded.
  for (let imgNo = 0; imgNo < 10; imgNo += 1) {
    assert.ok(
      seen.some((e) => e.type === 'requestImage' && e.setNo === 465 && e.idx === imgNo),
      `live paint warms IMG 465:${imgNo}`,
    );
  }

  // No location is selected in the default frame, so no SET_424..445
  // location card is painted yet; SET_422 vignettes + the right arrow
  // paint, while up/down stay hidden until the player pans and left
  // stays hidden at camX 0. The 422:0 rail plate is never drawn.
  const pinSet = 424 + locRow.loc;
  assert.deepEqual(seenData(seen, pinSet), [], 'unselected frame paints no SET_424..445 location card');
  for (const data of [12, 23, 24, 25, 26]) assert.ok(seenData(seen, 422).includes(data), `422:${data} chrome`);
  assert.ok(!seenData(seen, 422).includes(0), 'no SET_422:0 rail plate drawn');
  assert.ok(!seenData(seen, 422).includes(3), 'up arrow hidden before any pan');
  assert.ok(!seenData(seen, 422).includes(6), 'down arrow hidden before any pan');
  assert.ok(!seenData(seen, 422).includes(9), 'left arrow hidden at camX 0');

  // Slot 1 pin label (once, #ffffff unselected) + the Slot 0 rail prompt.
  // No location is selected, so the district info text is not painted.
  const paintedTexts = texts.map((t) => t.text);
  assert.equal(
    paintedTexts.filter((text) => text === locRow.label).length,
    1,
    'place name painted once as the Slot 1 pin label',
  );
  assert.ok(!paintedTexts.includes(locRow.district), 'no selected location: district info text not painted');
  assert.ok(!paintedTexts.includes('목적지'), 'no rail prompt text in the native rest frame');
  assert.ok(
    texts.some((t) => t.text === locRow.label && t.style === '#ffffff'),
    'pin label white',
  );
  assert.ok(!paintedTexts.includes('이동할 장소를 선택하세요'), 'no synthetic header pill');
  assert.ok(!paintedTexts.includes('닫기'), 'no synthetic CancelBtn label');
  assertNoWireframes(fills);

  // Interior camera after a user pan reveals all four SET_422 pan-arrow
  // groups (still no rail plate).
  const camSeen = [];
  const camFrame = { ...worldMapFrame(model), vmView: { camX: 100, camY: 100, userPanned: true } };
  paintRoP5WorldMap(recordingCtx().ctx, camFrame, PLAN, recordingAssets(camSeen, []));
  for (const data of [3, 6, 9, 12]) {
    assert.ok(seenData(camSeen, 422).includes(data), `interior camera 422:${data} chrome`);
  }
  assert.ok(!seenData(camSeen, 422).includes(0), 'interior camera still paints no rail plate');

  // Pressed location paints its SET_424..445 location card (dataIdx 0),
  // the SET_422:21 selected halo, and turns the pin label #eb7400.
  const pressedSeen = [];
  const pressedCtx = recordingCtx();
  paintRoP5WorldMap(pressedCtx.ctx, worldMapFrame(model, 'loc0'), PLAN, recordingAssets(pressedSeen, []));
  assert.ok(seenData(pressedSeen, pinSet).includes(0), 'pressed location paints the SET_424..445 location card');
  assert.ok(seenData(pressedSeen, 422).includes(21), 'pressed location paints the SET_422:21 selected halo');
  assert.ok(
    pressedCtx.texts.some((t) => t.text === locRow.label && t.style === '#eb7400'),
    'pressed pin label turns #eb7400',
  );
  assertNoWireframes(pressedCtx.fills);
});

test('w3-worldmap: live view entry leg hides backdrop+pins for 15 draws, then settles', () => {
  const tables = loadTables();
  const model = rop5BuildWorldMapModel(tables, 0);
  const view = createRoP5WorldMapView(model);
  const frame = { screen: 'worldmap', formId: 35, vmView: view, buttons: [], spriteOps: [] };
  const locRow = rop5WorldMapRows(view, 960, 640).find((b) => b.kind === 'location');

  // First live draw is inside the entry leg: vignette chrome paints, but
  // the SET_423 backdrop and the location layer stay hidden (native
  // tick-10 frame shows only corners + arrows).
  const firstSeen = [];
  const firstCtx = recordingCtx();
  paintRoP5WorldMap(firstCtx.ctx, frame, PLAN, recordingAssets(firstSeen, []));
  assert.ok(!seenData(firstSeen, 423).includes(0), 'entry draw paints no SET_423 backdrop');
  assert.ok(seenData(firstSeen, 422).includes(23), 'entry draw paints the vignette corners');
  assert.ok(!firstCtx.texts.some((t) => t.text === locRow.label), 'entry draw paints no pin label');

  // After 15 further draws the entry leg completes: backdrop at cut 0
  // (the static probe's sampled frame) and the pin label appear.
  let settledSeen = [];
  let settledCtx = recordingCtx();
  for (let i = 0; i < 15; i += 1) {
    settledSeen = [];
    settledCtx = recordingCtx();
    paintRoP5WorldMap(settledCtx.ctx, frame, PLAN, recordingAssets(settledSeen, []));
  }
  assert.ok(seenData(settledSeen, 423).includes(0), 'settled draw paints SET_423:0 backdrop');
  assert.ok(settledCtx.texts.some((t) => t.text === locRow.label), 'settled draw paints the pin label');
});

test('w3-worldmap: headless paint + locked + minimal ctx never throw', () => {
  const tables = loadTables();
  const model = rop5BuildWorldMapModel(tables, 0);
  const frame = worldMapFrame(model);
  const locRow = frame.buttons.find((b) => b.kind === 'location');

  // Headless (assets null): opaque base + Slot 1 pin labels on their
  // #000000 plates paint cleanly; no synthetic pill, cards, rail prompt,
  // or Cancel control exists, and no district info text without a selection.
  const headless = recordingCtx();
  const painted = paintRoP5WorldMap(headless.ctx, frame, PLAN, null);
  assert.ok(painted > 0, 'headless base + labels + info text painted');
  assert.deepEqual(
    { ...headless.fills[0] },
    { x: 0, y: 0, w: 960, h: 640, style: '#000000' },
    'headless opaque #000000 base',
  );
  assert.equal(headless.fills.length, 2, 'headless paints only base + black nameplate fills');
  assert.equal(headless.fills[1].style, '#000000', 'headless pin nameplate plate is #000000');
  assert.deepEqual(headless.strokes, [], 'headless paints no synthetic strokes');
  assert.deepEqual(headless.arcs, [], 'headless paints no synthetic pin arcs');
  const headlessTexts = headless.texts.map((t) => t.text);
  assert.ok(headlessTexts.includes(locRow.label), 'headless Korean place name painted');
  assert.ok(!headlessTexts.includes(locRow.district), 'headless unselected frame paints no district info text');
  assert.ok(!headlessTexts.includes('목적지'), 'headless paints no rail prompt text');
  assert.ok(!headlessTexts.includes('이동할 장소를 선택하세요'), 'no synthetic move-prompt pill');
  assert.ok(!headlessTexts.includes('닫기'), 'no synthetic Form 35 cancel label');
  assertNoWireframes(headless.fills);
  assert.equal(paintRoP5WorldMap(null, frame, PLAN, null), 0, 'null ctx paints nothing');
  assert.equal(paintRoP5WorldMap(recordingCtx().ctx, null, PLAN, null), 0, 'null frame paints nothing');

  // Locked location: painter stays clean and non-throwing; refusal lives in
  // rop5WorldMapActivate, never in a synthetic muted card.
  const lockedModel = rop5BuildWorldMapModel(tables, 0, { lockedMaps: [3] });
  const lockedCtx = recordingCtx();
  const lockedPainted = paintRoP5WorldMap(lockedCtx.ctx, worldMapFrame(lockedModel), PLAN, null);
  assert.ok(lockedPainted > 0, 'locked map still paints base + native labels');
  assert.deepEqual(
    { ...lockedCtx.fills[0] },
    { x: 0, y: 0, w: 960, h: 640, style: '#000000' },
    'locked mode keeps the opaque base',
  );
  assert.equal(lockedCtx.fills.length, 2, 'locked mode paints only base + black nameplate fills');
  assert.deepEqual(lockedCtx.strokes, [], 'locked mode paints no synthetic card stroke');
  assert.ok(lockedCtx.texts.some((t) => t.text === locRow.label), 'locked location keeps its native label');
  assert.ok(!lockedCtx.texts.some((t) => t.text === locRow.district), 'locked unselected frame paints no district info text');
  assert.ok(!lockedCtx.texts.some((t) => t.text === '잠김'), 'no synthetic locked subtitle');
  assertNoWireframes(lockedCtx.fills);

  // Minimal ctx (no arc/measureText/transforms): pin labels, info text, and
  // base still paint, and the Seoul transform guard keeps live mode safe.
  const minimal = recordingCtx();
  delete minimal.ctx.arc;
  delete minimal.ctx.measureText;
  const minimalPainted = paintRoP5WorldMap(minimal.ctx, frame, PLAN, recordingAssets([], []));
  assert.ok(minimalPainted > 0, 'minimal ctx still paints base + labels');
  assert.ok(minimal.texts.some((t) => t.text === locRow.label), 'minimal ctx paints the name');
  assert.ok(!minimal.texts.some((t) => t.text === locRow.district), 'minimal ctx paints no district info text');
  assert.ok(!minimal.texts.some((t) => t.text === '목적지'), 'minimal ctx paints no rail prompt text');
  const bare = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    fillRect() {}, strokeRect() {}, fillText() {}, strokeText() {},
  };
  assert.equal(typeof paintRoP5WorldMap(bare, frame, PLAN, recordingAssets([], [])), 'number',
    'bare ctx + live assets never throws');
});
