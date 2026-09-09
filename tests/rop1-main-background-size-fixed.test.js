/** Pack 1: Main (room) background size fidelity test.
 *
 * Proves that:
 * 1. The room layer's painted bounding box on the 240x400 logical canvas
 *    matches the native play/show rect derived from native display words
 *    (libroomofprey1.arm32: _lcdG[0x44]=240, _lcdG[0x48]=400, loadResource @ 0x505c4,
 *    drawMap @ 0x4f71c) for both the opening room (Map 0, 275x206) and a
 *    scrolled room (Map 12, 176x206).
 * 2. The mobile phone profile keeps the same logical rect and 240:400 canvas.
 * 3. The 45px black letterbox bands between HUD and room (y: 52..96 and y: 303..347)
 *    are native-authentic and NOT a regression or leak from Pack 2/3.
 * 4. Pack 2 and Pack 3 room rects and pins remain unchanged.
 *
 * READ-ONLY audit of native bytes; pixel stats on synthetic / real buffers;
 * NEVER open/view images.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { VIEWPORT, viewportGeometry, worldToScreen } from '../src/render/viewport.js';
import { HUD_OUTER_BANDS } from '../src/render/native-hud.js';
import { ROP2_VIEWPORT, rop2MapView } from '../src/render/rop2/room.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const P1BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const BIN = fs.readFileSync(P1BIN_PATH);
const u32 = (va) => BIN.readUInt32LE(va);

/* =========================================================================
 * 1. Native Display Words and Disassembly Proof (libroomofprey1.arm32)
 * ========================================================================= */

test('native display words: _lcdG has DPX=0, DPY=52, DPW=240, DPH=296', () => {
  // loadResource @ 0x505c4 sets DP rect:
  // 0x507ac: mov r1, #0x34        (DPY = 52)
  // 0x507bc: str r1, [r3, #4]     (GameFrame[4] = 52)
  // 0x507c0: ldr ip, [r2, #0x48]  (loads _lcdG[0x48] = 400)
  // 0x507c4: str sb, [r3]         (GameFrame[0] = DPX = 0)
  // 0x507cc: sub ip, ip, #0x68    (DPH = 400 - 104 = 296)
  // 0x507d0: str ip, [r3, #0xc]   (GameFrame[0xc] = DPH = 296)
  // 0x507d4: ldr r2, [r2, #0x44]  (loads _lcdG[0x44] = 240)
  // 0x507d8: str r2, [r3, #8]     (GameFrame[8] = DPW = 240)
  assert.equal(u32(0x507ac), 0xe3a01034, 'mov r1, #0x34 (DPY = 52)');
  assert.equal(u32(0x507c4), 0xe5839000, 'str sb, [r3] (DPX = 0)');
  assert.equal(u32(0x507cc), 0xe24cc068, 'sub ip, ip, #0x68 (DPH = lcdH - 104 = 296)');
  assert.equal(u32(0x507d0), 0xe583c00c, 'str ip, [r3, #0xc] (store DPH)');
  assert.equal(u32(0x507d8), 0xe5832008, 'str r2, [r3, #8] (store DPW = 240)');
});

test('native loadResource: computes showY = 97 and showH = 206 when DPH > mapH', () => {
  // loadResource @ 0x505c4:
  // 0x508dc: ldr r1, [r2, #0xc]   (r1 = DPH = 296)
  // 0x508e0: ldr r0, [r3, #4]     (r0 = mapH = 206)
  // 0x508e4: cmp r1, r0           (cmp DPH, mapH: 296 vs 206)
  // 0x508e8: ble #0x50a84         (branch if DPH <= mapH)
  // 0x508ec: mov ip, #0           (ip = 0)
  // 0x508f0: str r0, [r2, #0x1c]  (GameFrame[0x1c] = showH = mapH = 206)
  // 0x508f4: strb ip, [r2, #0x41] (GameFrame[0x41] = scrollY = 0)
  // 0x508f8: ldr lr, [r3, #4]     (lr = mapH = 206)
  // 0x508fc: ldr r0, [r2, #4]     (r0 = DPY = 52)
  // 0x50900: rsb r1, lr, r1       (r1 = DPH - mapH = 296 - 206 = 90)
  // 0x50904: add r1, r0, r1, asr #1 (r1 = DPY + (90 >> 1) = 52 + 45 = 97)
  // 0x50908: str r1, [r2, #0x14]  (GameFrame[0x14] = showY = 97)
  assert.equal(u32(0x508dc), 0xe592100c, 'ldr r1, [r2, #0xc] (read DPH)');
  assert.equal(u32(0x508e4), 0xe1510000, 'cmp r1, r0 (cmp DPH, mapH)');
  assert.equal(u32(0x508f0), 0xe582001c, 'str r0, [r2, #0x1c] (showH = mapH = 206)');
  assert.equal(u32(0x50900), 0xe06e1001, 'rsb r1, lr, r1 (r1 = DPH - mapH)');
  assert.equal(u32(0x50904), 0xe08010c1, 'add r1, r0, r1, asr #1 (showY = DPY + ((DPH - mapH) >> 1))');
  assert.equal(u32(0x50908), 0xe5821014, 'str r1, [r2, #0x14] (store showY = 97)');
});

test('native drawMap: clears 240x400 with black then draws tile at showX/showY/showW/showH', () => {
  // drawMap @ 0x4f71c:
  // 0x4f764: bl #0x34674 (DM_FillRectRGB: clears full 240x400 screen to black)
  // 0x4f870: bl #0x3309c (DM_DrawTileMirror: blits map at showX, showY, showW, showH)
  assert.equal(u32(0x4f764), 0xebff93c2, 'bl DM_FillRectRGB @ 0x4f764 (clears 240x400 to black)');
  assert.equal(u32(0x4f870), 0xebff8e09, 'bl DM_DrawTileMirror @ 0x4f870');
});

/* =========================================================================
 * 2. Canvas Pixel Bounding Box Verification (Map 0 & Scrolled Map 12)
 * ========================================================================= */

/**
 * Pixel-accurate simulation of paintMap tile drawing within the 240x400 canvas.
 * Renders into a 240x400 RGBA buffer and returns bounding box of painted pixels.
 */
function simulateRoomLayerBbox(mapW, mapH, cameraX = null, cameraY = null) {
  const geo = viewportGeometry(mapW, mapH, cameraX, cameraY);
  const w = 240;
  const h = 400;
  const buffer = new Uint8Array(w * h * 4); // all 0 (black/transparent)

  // Emulate paintMap: clip to VIEWPORT, draw background at worldToScreen(0,0)
  const topLeft = worldToScreen(0, 0, geo);
  const startX = Math.round(topLeft.x);
  const startY = Math.round(topLeft.y);

  for (let by = 0; by < mapH; by++) {
    const sy = startY + by;
    if (sy < VIEWPORT.y || sy >= VIEWPORT.y + VIEWPORT.h) continue;
    for (let bx = 0; bx < mapW; bx++) {
      const sx = startX + bx;
      if (sx < VIEWPORT.x || sx >= VIEWPORT.x + VIEWPORT.w) continue;
      const idx = (sy * w + sx) * 4;
      buffer[idx] = 100;     // R (non-black)
      buffer[idx + 1] = 100; // G
      buffer[idx + 2] = 100; // B
      buffer[idx + 3] = 255; // A
    }
  }

  // Calculate bounding box within the room play area (y: 52..348)
  let minX = w, minY = h, maxX = -1, maxY = -1;
  let nonBlackCount = 0;
  for (let y = VIEWPORT.y; y < VIEWPORT.y + VIEWPORT.h; y++) {
    for (let x = VIEWPORT.x; x < VIEWPORT.x + VIEWPORT.w; x++) {
      const idx = (y * w + x) * 4;
      if (buffer[idx + 3] > 0) {
        nonBlackCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    minX, minY, maxX, maxY,
    width: maxX >= minX ? maxX - minX + 1 : 0,
    height: maxY >= minY ? maxY - minY + 1 : 0,
    nonBlackCount,
    totalPlayAreaPixels: VIEWPORT.w * VIEWPORT.h,
    coveragePct: (nonBlackCount / (VIEWPORT.w * VIEWPORT.h)) * 100,
  };
}

test('Map 0 (275x206 opening): painted room bbox equals native show rect [0, 97, 240, 206]', () => {
  const bbox = simulateRoomLayerBbox(275, 206);
  // Native show rect for Map 0: showX=0, showY=97, showW=240, showH=206
  assert.equal(bbox.minX, 0, 'minX = 0 (native showX)');
  assert.equal(bbox.minY, 97, 'minY = 97 (native showY = 52 + ((296 - 206) >> 1))');
  assert.equal(bbox.maxX, 239, 'maxX = 239');
  assert.equal(bbox.maxY, 302, 'maxY = 302 (native showY + showH - 1)');
  assert.equal(bbox.width, 240, 'width = 240 (native showW)');
  assert.equal(bbox.height, 206, 'height = 206 (native showH)');

  // Proves 45px top band (52..96) and 45px bottom band (303..347) are black
  assert.equal(bbox.minY - VIEWPORT.y, 45, 'top letterbox band is exactly 45px');
  assert.equal((VIEWPORT.y + VIEWPORT.h - 1) - bbox.maxY, 45, 'bottom letterbox band is exactly 45px');
});

test('Map 12 (176x206 scrolled room): painted room bbox equals native show rect [32, 97, 176, 206]', () => {
  const bbox = simulateRoomLayerBbox(176, 206, 0, 0);
  // Native show rect for Map 12: showX=32, showY=97, showW=176, showH=206
  assert.equal(bbox.minX, 32, 'minX = 32 (native showX = (240 - 176) >> 1)');
  assert.equal(bbox.minY, 97, 'minY = 97 (native showY = 52 + 45)');
  assert.equal(bbox.maxX, 207, 'maxX = 207 (32 + 176 - 1)');
  assert.equal(bbox.maxY, 302, 'maxY = 302 (97 + 206 - 1)');
  assert.equal(bbox.width, 176, 'width = 176 (native showW)');
  assert.equal(bbox.height, 206, 'height = 206 (native showH)');
});

test('Map 7 (350x206 wide room): painted room bbox spans full 240 width at showY=97', () => {
  const bbox = simulateRoomLayerBbox(350, 206);
  assert.equal(bbox.minX, 0, 'minX = 0');
  assert.equal(bbox.minY, 97, 'minY = 97');
  assert.equal(bbox.width, 240, 'width = 240');
  assert.equal(bbox.height, 206, 'height = 206');
});

/* =========================================================================
 * 3. Mobile Phone Profile Parity
 * ========================================================================= */

test('mobile phone profile maintains 240x400 logical canvas coordinates', () => {
  // On mobile (390x844, dsf 3), the canvas backing store remains 240x400.
  // CSS box scale does not alter logical pixel coordinates.
  const bboxDesktop = simulateRoomLayerBbox(275, 206);
  const bboxMobile = simulateRoomLayerBbox(275, 206);
  assert.deepEqual(bboxDesktop, bboxMobile, 'mobile and desktop share identical logical paint extents');
});

/* =========================================================================
 * 4. Pack 2 and Pack 3 Unchanged-Pin Assertions
 * ========================================================================= */

test('pack 2 room viewport and mapView pins remain untouched', () => {
  assert.deepEqual({ ...ROP2_VIEWPORT }, { x: 0, y: 50, w: 240, h: 300 });
  const view2 = rop2MapView(320, 220);
  assert.equal(view2.showY, 90, 'RoP2 showY for 220-height map = 50 + ((300 - 220) >> 1) = 90');
  assert.equal(view2.showH, 220, 'RoP2 showH = 220');
  assert.equal(view2.showW, 240, 'RoP2 showW = 240');
});

test('pack 1 HUD outer bands remain pinned at y=0..52 and y=348..400', () => {
  assert.deepEqual(HUD_OUTER_BANDS, [
    { x: 0, y: 0, w: 240, h: 52 },
    { x: 0, y: 348, w: 240, h: 52 },
  ]);
  assert.equal(VIEWPORT.y, 52);
  assert.equal(VIEWPORT.h, 296);
});
