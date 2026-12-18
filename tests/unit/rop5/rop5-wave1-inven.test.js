// RoP5 wave 1: canonical Form 3 (`cFormInven`) inventory + HUD equipped badge.
//
// Pins the native contract only:
// - empty Item singleton refuses with `no-item` (cFormInven::OnOpen @0x14b838);
// - real `blobs/gameui.png/1_2.bin` (800x480) + `SET_230` painting;
// - arrows cycle, centre/use uses, cancel closes, PassChar hands off;
// - HUD Observe art is never hijacked by Talk, equipped item shows its icon.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { createRoP5GameSwitch, createRoP5Item } from '../../../src/packs/rop5/core/vm.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import {
  ROP5_INVEN_FORM_ID,
  ROP5_INVEN_SPRITE_SET,
  createRoP5InvenModel,
  handleRoP5InvenTouch,
  paintRoP5Inven,
  rop5InvenFormGeometry,
  rop5InvenRequiredImages,
  rop5InvenRequiredSets,
} from '../../../src/packs/rop5/ui/inven.js';
import {
  ROP5_HUD_TUTO_IDX,
  roP5HudFormOps,
  rop5HudControlGate,
  rop5HudControlRect,
  rop5HudControlVerdict,
  rop5HudTouchStep,
} from '../../../src/packs/rop5/ui/hud.js';
import {
  rop5PlayCloseInvenDrawer,
  rop5PlayEquippedItem,
  rop5PlayHudControlTouch,
  rop5PlayHudLiveProps,
  rop5PlayHudTutoAvailable,
  rop5PlayInvenTouch,
  rop5PlayOpenInvenDrawer,
} from '../../../src/packs/rop5/host/boot-play-input.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
const loadTables = () => parseRoP5Tables(new Uint8Array(
  fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin')),
));

const SLOTS = [3, -1, 5, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1];
const IMG_SETS = [12, -1, 14, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1];
const snapshot = (extra = {}) => ({ slots: [...SLOTS], imgSets: [...IMG_SETS], ...extra });

function tap(model, rect) {
  const press = handleRoP5InvenTouch(model, { phase: 'press', x: rect.x + 2, y: rect.y + 2, seq: 1 }, null);
  assert.ok(press, 'press returns a capture verdict');
  return handleRoP5InvenTouch(model, { phase: 'release', x: rect.x + 2, y: rect.y + 2, seq: 2 }, press.captured);
}

test('wave1-inven: empty inventory refuses no-item at 800x480', () => {
  const empty = createRoP5InvenModel({
    itemSnapshot: { slots: new Array(15).fill(-1), imgSets: new Array(15).fill(-1) },
    surface: SURFACE,
  });
  assert.deepEqual({ ...empty }, {
    open: false, reason: 'no-item', count: 0, formId: 3, formW: 800, formH: 480,
  });
  assert.equal(Object.isFrozen(empty), true);
});

test('wave1-inven: geometry loads real 1_2.bin Form 3 (800x480, formIndex 2)', async () => {
  assert.equal(ROP5_INVEN_FORM_ID, 3);
  assert.equal(ROP5_INVEN_SPRITE_SET, 230);
  const geom = await rop5InvenFormGeometry(fetchBytes, SURFACE);
  assert.ok(geom, 'geometry available');
  assert.equal(geom.form.formId, 3);
  assert.equal(geom.form.formIndex, 2);
  assert.equal(geom.form.header.w, 800);
  assert.equal(geom.form.header.h, 480);
  assert.deepEqual({ ...geom.surface }, { width: 960, height: 640 });

  assert.equal(await rop5InvenFormGeometry(async () => { throw new Error('missing'); }), null);
  assert.equal(await rop5InvenFormGeometry(null), null);

  const model = createRoP5InvenModel({ itemSnapshot: snapshot(), form: geom.form, surface: SURFACE });
  assert.equal(model.open, true);
  assert.equal(model.form.header.w, 800);
  assert.ok(model.rects.LArrow.x < model.rects.RArrow.x, 'arrows sit on opposite edges');
  assert.equal(model.rects.itemSlots.length, 2);
  assert.deepEqual([...rop5InvenRequiredSets(model)], [230]);
  assert.deepEqual(rop5InvenRequiredImages(model), [
    { setNo: 12, imgNo: 0 },
    { setNo: 14, imgNo: 0 },
  ]);
});

test('wave1-inven: embedded defaults open synchronously and honour curSlot', () => {
  const model = createRoP5InvenModel({ itemSnapshot: snapshot({ curSlot: 2 }), surface: SURFACE });
  assert.equal(model.open, true);
  assert.equal(model.form, null);
  assert.equal(model.selected, 1, 'curSlot 2 is the second occupied item');
  assert.equal(model.curSelSlot, 2);
  assert.deepEqual({ ...model.items[0] }, { slot: 0, itemIdx: 3, imgSet: 12, imgNo: 0 });
  assert.deepEqual({ ...model.items[1] }, { slot: 2, itemIdx: 5, imgSet: 14, imgNo: 0 });
  for (const key of ['LArrow', 'RArrow', 'useButton', 'cancelButton', 'cancelZone', 'descBox']) {
    assert.ok(model.rects[key]?.w > 0 && model.rects[key]?.h > 0, `${key} rect`);
  }
  assert.ok(model.sprites.some((s) => s.setNo === 230 && s.dataIdx === 13), 'background SET_230:13');
  assert.ok(model.sprites.some((s) => s.setNo === 230 && s.dataIdx === 16), 'strip SET_230:16');
  assert.ok(model.sprites.some((s) => s.setNo === 230 && s.dataIdx === 19), 'top-box SET_230:19');
});

test('wave1-inven: arrows cycle with wrap, slot tap selects or uses', () => {
  const model = createRoP5InvenModel({ itemSnapshot: snapshot(), surface: SURFACE });
  const left = tap(model, model.rects.LArrow);
  assert.equal(left.action, 'select');
  assert.equal(left.selected, 1, 'left from first wraps to last');
  assert.equal(left.model.selected, 1);
  assert.equal(left.model.curSelSlot, 2);
  assert.equal(left.close, false);

  const right = tap(left.model, left.model.rects.RArrow);
  assert.equal(right.action, 'select');
  assert.equal(right.selected, 0, 'right from last wraps to first');

  const picked = tap(model, model.rects.itemSlots[1]);
  assert.equal(picked.action, 'select');
  assert.equal(picked.selected, 1);

  const centre = tap(model, model.rects.itemSlots[0]);
  assert.equal(centre.action, 'use', 'already-selected centre tap uses');
  assert.equal(centre.itemIdx, 3);
  assert.equal(centre.slot, 0);
  assert.equal(centre.close, true);
});

test('wave1-inven: arrows stop only on real items, placeholder belt keeps selection', () => {
  // Zeroed Item memory: every slot holds the SET_03 row-0 placeholder.
  // The native belt draws it everywhere but arrow navigation only stops
  // on occupied (itemIdx > 0) slots, so both arrows keep the selection.
  const placeholders = createRoP5InvenModel({
    itemSnapshot: { slots: new Array(15).fill(0), imgSets: new Array(15).fill(-1) },
    surface: SURFACE,
  });
  assert.equal(placeholders.count, 15);
  assert.equal(placeholders.selected, 0);
  const right = tap(placeholders, placeholders.rects.RArrow);
  assert.equal(right.action, 'select');
  assert.equal(right.selected, 0, 'right arrow with no real item keeps selection');
  assert.equal(right.model.curSelSlot, 0);
  const left = tap(placeholders, placeholders.rects.LArrow);
  assert.equal(left.selected, 0, 'left arrow with no real item keeps selection');

  // Mixed belt: placeholder slots are skipped en route to the real item.
  const mixed = createRoP5InvenModel({
    itemSnapshot: {
      slots: [0, 0, 3, ...new Array(12).fill(0)],
      imgSets: [-1, -1, 12, ...new Array(12).fill(-1)],
    },
    surface: SURFACE,
  });
  assert.equal(mixed.items[2].itemIdx, 3);
  const seek = tap(mixed, mixed.rects.RArrow);
  assert.equal(seek.selected, 2, 'right arrow skips placeholder slots to the real item');
  assert.equal(seek.model.curSelSlot, 2);
});

test('wave1-inven: UseButton uses, ButCancel and CancelZone close', () => {
  const model = createRoP5InvenModel({ itemSnapshot: snapshot({ curSlot: 2 }), surface: SURFACE });
  const used = tap(model, model.rects.useButton);
  assert.equal(used.action, 'use');
  assert.equal(used.itemIdx, 5);
  assert.equal(used.slot, 2);
  assert.equal(used.close, true);

  for (const rect of [model.rects.cancelButton, model.rects.cancelZone]) {
    const cancelled = tap(model, rect);
    assert.equal(cancelled.action, 'cancel');
    assert.equal(cancelled.close, true);
    assert.equal(cancelled.model, model);
  }
});

test('wave1-inven: PassChar hands the selected item to the tapped character', () => {
  const model = createRoP5InvenModel({
    itemSnapshot: snapshot(),
    surface: SURFACE,
    passChars: [2, 7],
  });
  assert.equal(model.passChars.length, 2);
  assert.equal(model.rects.passButtons.length, 2);
  const handed = tap(model, model.rects.passButtons[1]);
  assert.equal(handed.action, 'pass-char');
  assert.equal(handed.charId, 7);
  assert.equal(handed.itemIdx, 3);
  assert.equal(handed.slot, 0);
  assert.equal(handed.close, true);

  const noPass = createRoP5InvenModel({ itemSnapshot: snapshot(), surface: SURFACE });
  assert.deepEqual([...noPass.passChars], []);
  assert.deepEqual([...noPass.rects.passButtons], []);
});

test('wave1-inven: press/move/release capture semantics never fall through', () => {
  const model = createRoP5InvenModel({ itemSnapshot: snapshot(), surface: SURFACE });
  const use = model.rects.useButton;
  const press = handleRoP5InvenTouch(model, { phase: 'press', x: use.x + 2, y: use.y + 2 }, null);
  assert.equal(press.captured, 'use');
  assert.equal(press.action, null, 'press alone never activates');
  const moved = handleRoP5InvenTouch(model, { phase: 'moved', x: use.x + 2, y: use.y + 2 }, press.captured);
  assert.equal(moved.action, null);
  assert.equal(moved.captured, 'use');
  // Release outside the captured control must not activate it.
  const stray = handleRoP5InvenTouch(model, { phase: 'release', x: 5, y: 185 }, press.captured);
  assert.equal(stray.action, null);
  assert.equal(stray.close, false);
  assert.equal(stray.handled, true);
  // A bare release on a control still activates (host pump may skip press).
  const bare = handleRoP5InvenTouch(model, { phase: 'release', x: use.x + 2, y: use.y + 2 }, null);
  assert.equal(bare.action, 'use');
});

test('wave1-inven: real Item snapshot (createRoP5Item) builds the carousel', () => {
  const tables = loadTables();
  const sheet = tables.sheets.SET_03;
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const imgSetOf = (id) => view.getInt16(id * sheet.stride + 0x10, true);
  const item = createRoP5Item({ imgSetOf });
  item.initInventorySlot();
  item.initValue();
  assert.equal(item.insertItem(1), true);
  assert.equal(item.insertItem(2), true);
  const model = createRoP5InvenModel({ itemSnapshot: item.snapshot(), tables, surface: SURFACE });
  assert.equal(model.count, 2);
  assert.deepEqual(model.items.map((entry) => entry.itemIdx), [1, 2]);
  assert.ok(model.items.every((entry) => entry.imgSet >= 0), 'SET_03 image sets resolved');
  assert.deepEqual({ ...model.items[0] }, { slot: 0, itemIdx: 1, imgSet: 982, imgNo: 0 });
  assert.deepEqual([...rop5InvenRequiredSets(model)], [230]);
  assert.ok(
    rop5InvenRequiredImages(model).some((img) => img.setNo === 982 && img.imgNo === 0),
    'real SET_03 crowbar (item 1) resolves raw image 982/0',
  );
});

test('wave1-inven: paint draws SET_230 + item icons + Korean SET_03 text', () => {
  const tables = loadTables();
  const set230 = parseRoP5SpriteSet(
    new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/sprite.png/1_230.bin'))), 230,
  );
  const cache = new Map([[230, set230]]);
  const loadSet = (setNo) => {
    if (cache.has(setNo)) return cache.get(setNo);
    try {
      const parsed = parseRoP5SpriteSet(new Uint8Array(
        fs.readFileSync(path.join(ASSETS5, `blobs/sprite.png/1_${setNo}.bin`)),
      ), setNo);
      cache.set(setNo, parsed);
      return parsed;
    } catch {
      return null;
    }
  };
  const draws = [];
  const texts = [];
  const spriteCalls = [];
  const imageCalls = [];
  const ctx = {
    font: '', fillStyle: '', textBaseline: '',
    save() { /* paint stub */ },
    restore() { /* paint stub */ },
    translate() { /* paint stub */ },
    scale() { /* paint stub */ },
    rotate() { /* paint stub */ },
    drawImage(...args) { draws.push(args); },
    fillText(text) { texts.push(String(text)); },
    measureText(text) { return { width: String(text).length * 10 }; },
  };
  const assets = {
    spriteSet: (setNo) => { spriteCalls.push(setNo); return loadSet(setNo); },
    imageSize: () => ({ w: 32, h: 32 }),
    spriteImage: () => ({ width: 32, height: 32 }),
    imageAt: (setNo, imgNo) => {
      imageCalls.push([setNo, imgNo]);
      return { w: 120, h: 120, drawable: { tag: `img:${setNo}:${imgNo}` } };
    },
  };
  const model = createRoP5InvenModel({ itemSnapshot: snapshot(), tables, surface: SURFACE });
  const painted = paintRoP5Inven(ctx, model, assets, { tables });
  assert.ok(painted > 0, 'paint executed');
  assert.ok(draws.length > 0, 'real sprite parts reached drawImage');
  assert.ok(texts.includes('서랍 열쇠'), `SET_03 name painted (${texts.join(' | ')})`);
  assert.ok(texts.some((t) => t.includes('서랍을 여는 열쇠')), 'SET_03 description painted');
  assert.ok(!texts.includes('사용'), 'live SET_230 art owns the UseButton label (no duplicate text op)');
  const headlessTexts = [];
  const headlessCtx = {
    font: '', fillStyle: '', textBaseline: '',
    fillText(text) { headlessTexts.push(String(text)); },
    measureText(text) { return { width: String(text).length * 10 }; },
  };
  assert.ok(paintRoP5Inven(headlessCtx, model, null, { tables }) > 0, 'headless Form 3 paint executed');
  assert.ok(headlessTexts.includes('서랍 열쇠'), 'headless SET_03 name painted');
  assert.ok(headlessTexts.some((t) => t.includes('서랍을 여는 열쇠')), 'headless SET_03 description painted');
  // Item icons are raw IMAGE assets (`SET_03` imgSet/imgNo), never sprite sets.
  assert.ok(imageCalls.some(([setNo, imgNo]) => setNo === 12 && imgNo === 0), 'imageAt(12, 0) for slot 0');
  assert.ok(imageCalls.some(([setNo, imgNo]) => setNo === 14 && imgNo === 0), 'imageAt(14, 0) for slot 2');
  // Belt indicators are raw SET_230 images via imageAt: selected 230:3,
  // every other belt slot 230:4 (DrawItemBelt).
  assert.ok(imageCalls.some(([setNo, imgNo]) => setNo === 230 && imgNo === 3), 'belt marker imageAt(230, 3) selected');
  assert.ok(imageCalls.some(([setNo, imgNo]) => setNo === 230 && imgNo === 4), 'belt marker imageAt(230, 4) unselected');
  assert.ok(!imageCalls.some(([setNo, imgNo]) => setNo === 230 && imgNo === 5), 'no 230:5 belt marker');
  assert.equal(spriteCalls.includes(12), false, 'spriteSet must not load item image set 12');
  assert.equal(spriteCalls.includes(14), false, 'spriteSet must not load item image set 14');
  const itemDraw = (tag) => draws.find((args) => args[0]?.tag === tag);
  // Selected centre item: native 1_2.bin centre panel (400, 57) on the
  // 960x640 surface; DrawItemBelt anchor is the panel centre (480, 117),
  // drawn 100% (120x120) -> left (420, 57).
  assert.deepEqual(itemDraw('img:12:0')?.slice(1), [
    0, 0, 120, 120, 420, 57, 120, 120,
  ], 'selected item draws 100% (120x120) at the native centre slot (420, 57)');
  // Belt distance 2 (rightmost panel (721, 57)): 80% scale (96x96),
  // anchor = panel centre (801, 117) + (120-96)/2 -> (813, 129),
  // so the scaled left is (765, 81).
  assert.deepEqual(itemDraw('img:14:0')?.slice(1), [
    0, 0, 120, 120, 765, 81, 96, 96,
  ], 'belt-distance-2 item draws 80% (96x96) at (765, 81)');
});

test('wave1-inven: real SET_03 crowbar (item 1) paints raw image 982/0, not spriteSet(982)', () => {
  const tables = loadTables();
  const model = createRoP5InvenModel({
    itemSnapshot: {
      slots: [1, ...new Array(14).fill(-1)],
      imgSets: new Array(15).fill(-1),
      curItem: 1,
    },
    tables,
    surface: SURFACE,
  });
  assert.deepEqual({ ...model.items[0] }, { slot: 0, itemIdx: 1, imgSet: 982, imgNo: 0 });
  assert.deepEqual(rop5InvenRequiredImages(model), [{ setNo: 982, imgNo: 0 }]);

  const draws = [];
  const spriteCalls = [];
  const imageCalls = [];
  const ctx = {
    font: '', fillStyle: '', textBaseline: '',
    save() { /* paint stub */ },
    restore() { /* paint stub */ },
    drawImage(...args) { draws.push(args); },
    fillText() { /* crowbar paint pin needs no text lane */ },
  };
  const assets = {
    spriteSet: (setNo) => { spriteCalls.push(setNo); return null; },
    imageAt: (setNo, imgNo) => {
      imageCalls.push([setNo, imgNo]);
      return { w: 120, h: 120, drawable: { tag: `img:${setNo}:${imgNo}` } };
    },
  };
  const painted = paintRoP5Inven(ctx, model, assets, { tables });
  assert.ok(painted > 0, 'crowbar paint executed');
  // Live Form 3 paint order: belt icons first (empty slots draw the
  // SET_03 row-0 placeholder 981:0, the crowbar 982:0 exactly once at
  // centre), then the 15 belt indicators (selected 230:3, then fourteen
  // 230:4 markers for this one-item belt).
  assert.deepEqual(imageCalls, [
    [981, 0],
    [981, 0],
    [982, 0],
    [981, 0],
    [981, 0],
    [230, 3],
    ...Array.from({ length: 14 }, () => [230, 4]),
  ], 'imageAt(981/982, 0) belt icons + imageAt(230, 3/4) belt markers');
  assert.equal(
    imageCalls.filter(([setNo, imgNo]) => setNo === 982 && imgNo === 0).length,
    1,
    'crowbar drawn via imageAt(982, 0) exactly once',
  );
  assert.equal(spriteCalls.includes(982), false, 'spriteSet(982) is never consulted for the crowbar');
  const draw = draws.find((args) => args[0]?.tag === 'img:982:0');
  assert.ok(draw, 'real image 982/0 drawable reached drawImage');
  assert.deepEqual(
    draw.slice(1),
    [0, 0, 120, 120, 420, 57, 120, 120],
    'selected crowbar draws at 100% (120x120) at the native centre slot (420, 57)',
  );
});

test('wave1-inven: HUD observe art survives Talk and equipped item badges', () => {
  const both = roP5HudFormOps({ surface: SURFACE, observeVisible: true, talkVisible: true });
  const observe = both.find((op) => op.role === 'hud-observe');
  const talk = both.find((op) => op.role === 'hud-talk');
  assert.deepEqual(observe.sprite, { setNo: 919, dataIdx: 0, cutIdx: 0 }, 'rest observe intact under Talk');
  assert.deepEqual(talk.sprite, { setNo: 8, dataIdx: 0, cutIdx: 0 });

  const active = roP5HudFormOps({
    surface: SURFACE, observeVisible: true, talkVisible: true, observeActive: true,
  });
  assert.equal(active.find((op) => op.role === 'hud-observe').sprite.dataIdx, 4, 'activated observe frame');

  const equippedItem = { itemIdx: 3, imgSet: 12 };
  const ops = roP5HudFormOps({ surface: SURFACE, equippedItem });
  const badge = ops.find((op) => op.role === 'hud-equipped');
  assert.ok(badge, 'equipped icon op present');
  assert.equal(badge.kind, 'blit');
  assert.equal(badge.stage, 'uiOverlay');
  assert.equal(badge.el.setNo, 12);
  assert.equal(badge.el.imgNo, 0);
  assert.equal(badge.el.align, 0x12);
  assert.equal(badge.el.fx.flags, 0x100);
  assert.equal(badge.el.fx.scaleX, 90);
  assert.equal(badge.el.fx.scaleY, 90);
  assert.equal(badge.el.fx.alpha, 100);
  assert.equal(badge.el.box.x, 55);
  assert.equal(badge.el.box.y, 106);
  assert.equal(badge.el.box.w, 108);
  assert.equal(badge.el.box.h, 108);

  const smallBadge = roP5HudFormOps({
    surface: { width: 800, height: 480 }, smallUi: true, equippedItem,
  }).find((op) => op.role === 'hud-equipped');
  assert.ok(smallBadge, 'small-UI equipped icon op present');
  assert.equal(smallBadge.kind, 'blit');
  assert.equal(smallBadge.el.setNo, 12);
  assert.equal(smallBadge.el.imgNo, 0);
  assert.equal(smallBadge.el.fx.scaleX, 50);
  assert.equal(smallBadge.el.fx.scaleY, 50);
  assert.equal(smallBadge.el.box.x, 48);
  assert.equal(smallBadge.el.box.y, 78);
  assert.equal(smallBadge.el.box.w, 60);
  assert.equal(smallBadge.el.box.h, 60);

  assert.equal(rop5HudControlGate('itemBut', {
    itemActive: false, closeMode: -1, tutoAvailable: 1, equippedItem,
  }), null, 'equipped item keeps itemBut live');
  const verdict = rop5HudControlVerdict('itemBut', 3, { equippedItem });
  assert.equal(verdict.unequip, true, 'itemBut release is the unequip toggle');
  assert.equal(verdict.equippedItem.imgSet, 12);
  assert.equal(verdict.consumed, true);
});

test('wave1-inven: equipped crowbar resolves SET_03 imgRef and HudLiveProps requests its raw image', () => {
  const imageRequests = [];
  const crowbarSnap = () => Object.freeze({
    slots: Object.freeze([1, ...new Array(14).fill(-1)]),
    imgSets: Object.freeze([982, ...new Array(14).fill(-1)]),
    useMode: 1,
    curItem: 1,
    curSlot: 0,
  });
  const rt = {
    tables: loadTables(),
    item: { snapshot: crowbarSnap },
    mount: { requestImage: (setNo, imgNo) => { imageRequests.push([setNo, imgNo]); } },
    fieldMap: 0,
    gameSwitch: { getSwitchMapBackScpIdx: () => -1 },
    dPass: { gs28: -1 },
    guestFlag: () => 0,
    hudTutoAvailable: () => 1,
    fieldView: null,
    fieldObservable: true,
  };
  assert.deepEqual({ ...rop5PlayEquippedItem(rt) }, { itemIdx: 1, imgSet: 982, imgNo: 0 });
  const live = rop5PlayHudLiveProps(rt);
  assert.deepEqual({ ...live.equippedItem }, { itemIdx: 1, imgSet: 982, imgNo: 0 });
  assert.deepEqual(imageRequests, [[982, 0]], 'equipped badge image is decoded eagerly, not a frame late');
});

// --- per-control tutorial gates (`AvailableTouchForTuto(idx)`) -------------
function stepHudControlForTest(hudState, touchPhase, rec, ctx) {
  const step = rop5HudTouchStep(hudState, touchPhase, rec.x, rec.y, ctx.surface, ctx.form);
  if (!step) return null;
  hudState.capturedControl = step.nextCaptured;
  if (step.gated !== null) return null;
  const v = step.verdict;
  const status = touchPhase === 'press' ? 'down' : touchPhase === 'moved' ? 'moved' : 'release';
  if (v.type !== 3) {
    return { status, seq: rec.seq, handled: true, panel: step.control, verb: `${step.control}-${status}`, type: v.type };
  }
  if (step.control !== 'observeBtn') {
    return { status, seq: rec.seq, handled: true, panel: step.control, verb: step.control, type: 3 };
  }
  const granted = ctx.grantObserve?.() === true;
  if (granted) hudState.observeActive = true;
  return {
    status, seq: rec.seq, handled: true, panel: 'observeBtn',
    verb: granted ? 'observe-on' : 'observe-refused', granted, type: 3,
  };
}

function makeTutoRt(bits = [], passChars = null) {
  const gs = createRoP5GameSwitch();
  for (const bit of bits) gs.setTutorialSwitch(bit, 1);
  gs.setSwitchMapBackScpIdx(0, 77);
  const item = createRoP5Item({ imgSetOf: (id) => (id === 3 ? 12 : 14) });
  item.initValue();
  item.initInventorySlot();
  assert.equal(item.insertItem(3), true);
  item.loadItem([[3, 12], ...Array.from({ length: 14 }, () => [-1, -1])]);
  const rt = {
    gameSwitch: gs,
    item,
    tables: null,
    surface: SURFACE,
    mount: { requestSet() { /* prefetches are unobserved here */ } },
    hudState: {
      capturedControl: null, menuArt: 'rest', passArt: 'rest', backArt: 'rest',
      observeArt: 'rest', talkArt: 'rest', closeMode: -1, passOpen: false, observeActive: false,
    },
    eventLog: [],
    netLog: [],
    frozenPlay: (v) => Object.freeze(v),
    invenDrawer: null,
    invenCapture: null,
    invenForm: null,
    invenFormPromise: null,
    fetchBytes: null,
    passChars,
    fieldMap: 0,
    fieldView: {},
    fieldObservable: true,
    dPass: { gs28: 88 },
    guestFlag: () => 0,
    audio: {},
    hostProfile: { data: { watch: 0 } },
    persistHost() { /* no wallet spend in these lanes */ },
    refuse() { /* no script lane is driven here */ },
    session: null,
    downPoint: null,
  };
  rt.hudTutoAvailable = (idx = -1) => rop5PlayHudTutoAvailable(rt, idx);
  rt.hudLiveProps = () => rop5PlayHudLiveProps(rt);
  rt.hudSync = () => {};
  rt.hudMenuButLive = () => true;
  rt.activeHudForm = () => null;
  rt.openInvenDrawer = (via = 'itembut') => rop5PlayOpenInvenDrawer(rt, via);
  rt.closeInvenDrawer = (via = 'touch') => rop5PlayCloseInvenDrawer(rt, via);
  rt.openInGameMenu = () => ({ status: 'refused', reason: 'test-stub' });
  rt.rop5StepHudControl = stepHudControlForTest;
  return { rt, gs, item };
}

function tapDrawer(rt, rect) {
  rop5PlayInvenTouch(rt, { phase: 'press', x: rect.x + 2, y: rect.y + 2, seq: 1 });
  return rop5PlayInvenTouch(rt, { phase: 'release', x: rect.x + 2, y: rect.y + 2, seq: 2 });
}

test('wave1-inven: ROP5_HUD_TUTO_IDX pins native AvailableTouchForTuto indices', () => {
  assert.deepEqual({ ...ROP5_HUD_TUTO_IDX }, {
    menuBut: -1, itemBut: 0, backBtn: -1, talkBtn: -1, passToggle: -1, observeBtn: 19,
  });
  assert.equal(Object.isFrozen(ROP5_HUD_TUTO_IDX), true);
});

test('wave1-inven: bits [0,1,2] unlock itemBut only (EP.1 block 2025)', () => {
  const { rt } = makeTutoRt([0, 1, 2]);
  assert.equal(rop5PlayHudTutoAvailable(rt, 0), 1);
  assert.equal(rop5PlayHudTutoAvailable(rt, -1), 0);
  assert.equal(rop5PlayHudTutoAvailable(rt, 19), 0);
  const live = rop5PlayHudLiveProps(rt);
  assert.equal(live.tutoAvailableFor(0), 1);
  assert.equal(live.tutoAvailableFor(-1), 0);
  assert.equal(rop5HudControlGate('itemBut', live), null);
  assert.equal(rop5HudControlGate('menuBut', live), 'tutorial @0x14b792');
  assert.equal(rop5HudControlGate('backBtn', live), 'tutorial @0x14b726');
  assert.equal(rop5HudControlGate('talkBtn', live), 'tutorial @0x14b3fa');
  assert.equal(rop5HudControlGate('passToggle', live), 'tutorial @0x14b482');
  assert.equal(rop5HudControlGate('observeBtn', live), 'tutorial @0x14b2ec');
  assert.equal(rop5HudControlGate('itemBut', { itemActive: true, tutoAvailable: 0 }), 'tutorial @0x14b842');
  assert.equal(rop5HudControlGate('itemBut', { itemActive: true, tutoAvailable: 1 }), null);
});

test('wave1-inven: bit 19 unlocks observeBtn only', () => {
  const { rt } = makeTutoRt([19]);
  const live = rop5PlayHudLiveProps(rt);
  assert.equal(live.tutoAvailableFor(19), 1);
  assert.equal(rop5HudControlGate('observeBtn', live), null);
  assert.equal(rop5HudControlGate('itemBut', live), 'tutorial @0x14b842');
  assert.equal(rop5HudControlGate('menuBut', live), 'tutorial @0x14b792');
});

test('wave1-inven: open clears bit 0, use clears bits 1+2 and unlocks menuBut', () => {
  const { rt, gs, item } = makeTutoRt([0, 1, 2]);
  const requestedSets = [];
  const requestedImages = [];
  rt.mount = {
    requestSet: (setNo) => { requestedSets.push(setNo); },
    requestImage: (setNo, imgNo) => { requestedImages.push([setNo, imgNo]); },
  };
  const opened = rop5PlayOpenInvenDrawer(rt, 'itembut');
  assert.deepEqual(requestedSets, [230], 'drawer requests only the Form 3 sprite set');
  assert.deepEqual(requestedImages, [[12, 0]], 'drawer requests raw item images separately');
  assert.equal(opened.status, 'drawer-open');
  assert.equal(rt.invenDrawer?.open, true);
  assert.equal(gs.getTutorialSwitch(0), 0);
  assert.equal(gs.getTutorialSwitch(1), 1);
  assert.equal(gs.getTutorialSwitch(2), 1);

  const verdict = tapDrawer(rt, rt.invenDrawer.rects.useButton);
  assert.equal(verdict.verb, 'inven-use');
  assert.equal(rt.invenDrawer, null);
  assert.equal(item.isItemCursorState(), 1);
  assert.equal(gs.getTutorialSwitch(1), 0);
  assert.equal(gs.getTutorialSwitch(2), 0);
  assert.equal(gs.availableTouchForTuto(-1), 1);
  assert.equal(
    rop5HudControlGate('menuBut', { ...rt.hudState, ...rop5PlayHudLiveProps(rt) }),
    null,
    'menuBut is immediately unlocked after equip',
  );
});

test('wave1-inven: pass-char clears tutorial bits 1 and 6', () => {
  const { rt, gs, item } = makeTutoRt([1, 6], [7]);
  const opened = rop5PlayOpenInvenDrawer(rt, 'itembut');
  assert.equal(opened.status, 'drawer-open');
  assert.equal(gs.getTutorialSwitch(1), 1);
  assert.equal(gs.getTutorialSwitch(6), 1);
  const verdict = tapDrawer(rt, rt.invenDrawer.rects.passButtons[0]);
  assert.equal(verdict.verb, 'inven-pass-char');
  assert.equal(rt.invenDrawer, null);
  assert.equal(item.snapshot().passChar, 7);
  assert.equal(gs.getTutorialSwitch(1), 0);
  assert.equal(gs.getTutorialSwitch(6), 0);
});

test('wave1-inven: unassigned pass strip answers sound 15 only and keeps the drawer open', () => {
  const model = createRoP5InvenModel({ itemSnapshot: snapshot(), surface: SURFACE });
  assert.deepEqual([...model.rects.passButtons], [], 'no pass chars assigned');
  assert.equal(model.rects.passBase.length, 6, 'authored pass strip panels exist regardless');
  const stripTap = tap(model, model.rects.passBase[0]);
  assert.equal(stripTap.action, 'pass-strip');
  assert.equal(stripTap.close, false);
  assert.equal(stripTap.selected, model.selected);

  const { rt } = makeTutoRt([]);
  const sounds = [];
  rt.audio = { playUiSound: (id) => { sounds.push(id); } };
  rop5PlayOpenInvenDrawer(rt, 'itembut');
  const verdict = tapDrawer(rt, rt.invenDrawer.rects.passBase[0]);
  assert.equal(verdict.verb, 'inven-pass-strip');
  assert.deepEqual(sounds, [15], 'pass strip plays the UI click through the host');
  assert.ok(rt.invenDrawer?.open, 'drawer stays open after an unassigned pass tap');
});

test('wave1-inven: carousel select stamps the reg-3 drawer sweep start tick', () => {
  const model = createRoP5InvenModel({ itemSnapshot: snapshot(), surface: SURFACE });
  assert.equal(model.drawerAnimStart, null);
  const rect = model.rects.RArrowTouch;
  const press = handleRoP5InvenTouch(model, { phase: 'press', x: rect.x + 2, y: rect.y + 2, seq: 1, tick: 45 }, null);
  const released = handleRoP5InvenTouch(
    model, { phase: 'release', x: rect.x + 2, y: rect.y + 2, seq: 2, tick: 45 }, press.captured,
  );
  assert.equal(released.action, 'select');
  assert.equal(released.model.drawerAnimStart, 45, 'select stamps the sweep start');
  // Without a tick on the rec the host drawer clock stamps it instead.
  const unticked = createRoP5InvenModel({ itemSnapshot: snapshot(), surface: SURFACE });
  const plain = tap(unticked, unticked.rects.RArrowTouch);
  assert.equal(plain.model.drawerAnimStart, null, 'tick-less rec leaves the stamp to the host');
});

test('wave1-inven: observe release grants observe and clears tutorial bit 19', () => {
  const { rt, gs } = makeTutoRt([19]);
  assert.equal(gs.getTutorialSwitch(19), 1);
  const rect = rop5HudControlRect('observeBtn', SURFACE);
  assert.ok(rect && rect.w > 0 && rect.h > 0);
  const x = rect.x + (rect.w >> 1);
  const y = rect.y + (rect.h >> 1);
  const pressed = rop5PlayHudControlTouch(rt, { phase: 'press', x, y, seq: 1 }, 'press');
  assert.ok(pressed?.handled, 'observe press is captured while bit 19 guides it');
  const released = rop5PlayHudControlTouch(rt, { phase: 'release', x, y, seq: 2 }, 'release');
  assert.equal(released.verb, 'observe-on');
  assert.equal(rt.hudState.observeActive, true);
  assert.ok(rt.netLog.includes('offline-grant:observe:req0x13'));
  assert.equal(gs.getTutorialSwitch(19), 0);
});
