/** RoP4 item popup position proof: renders popup at two display sizes, asserts native formula.
 *
 *  Native authority (all `libroomofprey4.arm32`):
 *  - Draw routine: collect-popup draw @0x9544c (sole BL caller @0x962f4).
 *  - Camera struct S = [P+0xc0] (P = [GOT+0x328]):
 *    S+0x7c (X base) = 0 (ctor @0x97888 / init @0x968d4 store literal 0)
 *    S+0x80 (Y base) = 0 (ctor @0x97870 / init @0x968d0 store literal 0)
 *    S+0x8c (W-40) = W - 0x28 (device-derived via getGraphics @0x97c1c @0x968e4)
 *    S+0x90 (H) = H (device-derived @0x968f4)
 *    S+0x84 = (W-40)>>1 (@0x96908)
 *    S+0x88 = H>>1 (@0x96904)
 *  - Formula:
 *    Icon: X = (s16)(u16(S7c + 0x14)), Y = (s16)(u16(S80 + 0x37))
 *          -> (20,55) at 400x240 and 800x480 (constant RAM base 0)
 *    Text: x = S7c + 0x5a = 90
 *          y = S80 + 0x28 = 40 (with image) / S80 + 0x3a = 58 (text-only)
 *    Kind-3 box: X = W - 176, Y = H - 124
 *    Kind-3 text: X = W - 95, Y = H - 122
 *  - Disciplined paint predicate: pixels with alpha > 127 AND r+g+b > 30.
 *    A blank canvas scores 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  layoutRoP4ItemPopup,
  popupDrawsIcon,
  popupIconPlacement,
  popupTextOrigin,
  popupKind3Geometry,
  resolveRoP4PopupStruct,
  describeRoP4ItemPopupDraw,
  describeRoP4ItemPopupIcon,
  resolvePopupIconPixels,
  compositePopupIcon,
  countRop4PaintedPixels,
  paintRoP4ItemPopup,
  paintRoP4ItemPopupIcon,
  ROP4_ITEMPOPUP_ICON,
} from '../src/render/rop4/itempopup.js';

import { displayHalves } from '../src/render/rop4/effect-sprites.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function mockContext() {
  const log = [];
  return {
    log,
    strokeStyle: null,
    fillStyle: null,
    strokeRect(x, y, w, h) { log.push({ op: 'strokeRect', x, y, w, h }); },
    fillRect(x, y, w, h) { log.push({ op: 'fillRect', x, y, w, h }); },
    fillText(text, x, y) { log.push({ op: 'fillText', text, x, y }); },
    putImageData(img, x, y) { log.push({ op: 'putImageData', img, x, y }); },
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
  };
}



test('rop4 popup proof: blank canvas scores 0', () => {
  const blank400 = new Uint8ClampedArray(400 * 240 * 4);
  assert.equal(countRop4PaintedPixels(blank400, 400 * 240), 0, 'blank 400x240 buffer scores 0');
  const blank800 = new Uint8ClampedArray(800 * 480 * 4);
  assert.equal(countRop4PaintedPixels(blank800, 800 * 480), 0, 'blank 800x480 buffer scores 0');
});

test('rop4 popup proof: icon placement at two display sizes (400x240 and 800x480) lands at native formula (20,55)', () => {
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.equal(popupDrawsIcon(layout), true, 'kind-1 draws icon');

  // Size 1: 400x240 logical halves
  const halves400 = displayHalves({ w: 400, h: 240 }, 0, 0);
  const S400 = resolveRoP4PopupStruct(halves400);
  assert.deepEqual([S400.s7c, S400.s80, S400.s8c, S400.s90], [0, 0, 360, 240]);
  const at400 = popupIconPlacement(layout, halves400);
  assert.deepEqual({ ...at400 }, { x: 20, y: 55, w: 26, h: 28 }, 'icon lands at (20,55) at 400x240');
  assert.equal(at400.x, S400.s7c + 0x14, 'icon X follows S7c+0x14');
  assert.equal(at400.y, S400.s80 + 0x37, 'icon Y follows S80+0x37');

  // Size 2: 800x480 double display halves
  const halves800 = displayHalves({ w: 800, h: 480 }, 0, 0);
  const S800 = resolveRoP4PopupStruct(halves800);
  assert.deepEqual([S800.s7c, S800.s80, S800.s8c, S800.s90], [0, 0, 760, 480]);
  const at800 = popupIconPlacement(layout, halves800);
  assert.deepEqual({ ...at800 }, { x: 20, y: 55, w: 26, h: 28 }, 'icon lands at (20,55) at 800x480');
  assert.equal(at800.x, S800.s7c + 0x14, 'icon X follows S7c+0x14');
  assert.equal(at800.y, S800.s80 + 0x37, 'icon Y follows S80+0x37');

  // Default resolution without explicit halves also yields (20,55)
  const atDefault = popupIconPlacement(layout);
  assert.deepEqual({ ...atDefault }, { x: 20, y: 55, w: 26, h: 28 }, 'default live resolution lands at (20,55)');
});

test('rop4 popup proof: text-only popup uses y=58, image popup uses y=40, both use x=90', () => {
  // Text-only popup: kind-0 (op48 item)
  const itemLayout = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 });
  assert.equal(popupDrawsIcon(itemLayout), false, 'op48 is text-only');
  const textOnlyOrigin = popupTextOrigin(itemLayout);
  assert.deepEqual({ ...textOnlyOrigin }, { x: 90, y: 58 }, 'text-only uses (90,58)');

  // Text-only popup: kind-2 (op114 keyword)
  const kwLayout = layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 7 });
  assert.equal(popupDrawsIcon(kwLayout), false, 'op114 is text-only');
  const kwOrigin = popupTextOrigin(kwLayout);
  assert.deepEqual({ ...kwOrigin }, { x: 90, y: 58 }, 'op114 text-only uses (90,58)');

  // Image popup: kind-1 (op117 profile)
  const profileLayout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.equal(popupDrawsIcon(profileLayout), true, 'op117 has image');
  const imgOrigin = popupTextOrigin(profileLayout);
  assert.deepEqual({ ...imgOrigin }, { x: 90, y: 40 }, 'image popup text uses (90,40)');

  // Describe draw records include textOrigin matching the formula
  const descTextOnly = describeRoP4ItemPopupDraw(itemLayout);
  assert.deepEqual({ ...descTextOnly.textOrigin }, { x: 90, y: 58 }, 'describe draw carries text-only y=58');
  const labelCall = descTextOnly.calls.find((c) => c.kind === 'item-popup-label');
  assert.deepEqual({ ...labelCall.at }, { x: 90, y: 58 }, 'label call placed at (90,58)');

  const descImage = describeRoP4ItemPopupDraw(profileLayout);
  assert.deepEqual({ ...descImage.textOrigin }, { x: 90, y: 40 }, 'describe draw carries image y=40');
  const imgLabelCall = descImage.calls.find((c) => c.kind === 'item-popup-label');
  assert.deepEqual({ ...imgLabelCall.at }, { x: 90, y: 40 }, 'image label call placed at (90,40)');
});

test('rop4 popup proof: renders popup to canvas at two display sizes and scores > 0', async () => {
  const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  const cg = await boot.cgPixels();
  const cgMap = cg.pixels;

  // Test render at 400x240
  const ctx400 = mockContext();
  const halves400 = displayHalves({ w: 400, h: 240 }, 0, 0);
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  const rep400 = paintRoP4ItemPopup(ctx400, cgMap, layout, halves400);
  assert.deepEqual({ ...rep400.textOrigin }, { x: 90, y: 40 });
  // [tick-fix] audit H9: the kind-1 icon CENTRES on its anchor (@0x95658 -> leaf @0x6835c/@0x68368): placedAt is the centred box, the anchor point stays (20,55)
  assert.deepEqual({ ...rep400.icon.placedAt }, { x: 7, y: 41, w: 26, h: 28 });
  assert.deepEqual({ ...rep400.icon.anchor }, { x: 20, y: 55, w: 26, h: 28 });
  assert.equal(rep400.icon.painted, 373, 'icon paints 373 disciplined pixels');
  const iconCall400 = ctx400.log.find((c) => c.op === 'putImageData');
  assert.ok(iconCall400, 'icon putImageData invoked');
  assert.equal(iconCall400.x, 7); // [tick-fix] H9 centred
  assert.equal(iconCall400.y, 41);
  const textCall400 = ctx400.log.find((c) => c.op === 'fillText' && c.text.includes('#10'));
  assert.ok(textCall400, 'text fillText invoked');
  assert.equal(textCall400.x, 90);
  assert.equal(textCall400.y, 40);

  // Test render at 800x480
  const ctx800 = mockContext();
  const halves800 = displayHalves({ w: 800, h: 480 }, 0, 0);
  const rep800 = paintRoP4ItemPopup(ctx800, cgMap, layout, halves800);
  assert.deepEqual({ ...rep800.textOrigin }, { x: 90, y: 40 });
  assert.deepEqual({ ...rep800.icon.placedAt }, { x: 7, y: 41, w: 26, h: 28 }); // [tick-fix] H9 centred box (design words are display-independent)
  assert.equal(rep800.icon.painted, 373, 'icon paints 373 disciplined pixels at 800x480');
  const iconCall800 = ctx800.log.find((c) => c.op === 'putImageData');
  assert.ok(iconCall800, 'icon putImageData invoked at 800x480');
  assert.equal(iconCall800.x, 7); // [tick-fix] H9 centred
  assert.equal(iconCall800.y, 41);

  // Test composite into buffer at 400x240: scores 373 painted pixels (blank scored 0)
  const target400 = { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) };
  assert.equal(countRop4PaintedPixels(target400.data, 400 * 240), 0, 'buffer starts blank');
  const icon = resolvePopupIconPixels(cgMap);
  const comp400 = compositePopupIcon(target400, icon, { x: 20, y: 55 });
  assert.equal(comp400.painted, 377, 'compositePopupIcon writes 377 non-transparent pixels');
  assert.equal(countRop4PaintedPixels(target400.data, 400 * 240), 373, 'buffer scores 373 disciplined painted pixels');

  // Test composite into buffer at 800x480: scores 373 painted pixels (blank scored 0)
  const target800 = { width: 800, height: 480, data: new Uint8ClampedArray(800 * 480 * 4) };
  assert.equal(countRop4PaintedPixels(target800.data, 800 * 480), 0, '800 buffer starts blank');
  const comp800 = compositePopupIcon(target800, icon, { x: 20, y: 55 });
  assert.equal(comp800.painted, 377, 'compositePopupIcon writes 377 non-transparent pixels');
  assert.equal(countRop4PaintedPixels(target800.data, 800 * 480), 373, '800 buffer scores 373 disciplined painted pixels');
});

test('rop4 popup proof: kind-3 device-derived box and text follow live halves (W-176, H-124)', () => {
  // At 400x240
  const halves400 = displayHalves({ w: 400, h: 240 }, 0, 0);
  const geom400 = popupKind3Geometry(halves400);
  assert.deepEqual(geom400.box, { x: 224, y: 116 }, 'kind-3 box at 400x240: (400-176, 240-124) = (224,116)');
  assert.deepEqual(geom400.text, { x: 305, y: 118 }, 'kind-3 text at 400x240: (400-95, 240-122) = (305,118)');

  // At 800x480
  const halves800 = displayHalves({ w: 800, h: 480 }, 0, 0);
  const geom800 = popupKind3Geometry(halves800);
  assert.deepEqual(geom800.box, { x: 624, y: 356 }, 'kind-3 box at 800x480: (800-176, 480-124) = (624,356)');
  assert.deepEqual(geom800.text, { x: 705, y: 358 }, 'kind-3 text at 800x480: (800-95, 480-122) = (705,358)');
});
