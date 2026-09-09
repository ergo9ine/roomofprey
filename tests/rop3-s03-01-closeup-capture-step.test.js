/** S03-01 — Close-up snapshot omits a room-object animation step.
 *
 *  Native: EventMgr_loadCloseImage @0x4a4ac allocates the offscreen buffer
 *  at 0x4a504, sets r0=0 at 0x4a508, calls Map_drawMap(0) at 0x4a50c, then
 *  blurs that capture at 0x4a520 (DM_BoxBlurLCD). EventMgr_Render separately
 *  calls Map_drawMap(0) at 0x4c294 on the normal event load frame.
 *  In Objects_drawObject @0x83abc, kind-3 plain draw calls SP_drawSprite at
 *  0x83f38 and stores the return to pool+0x44 at 0x83f3c. With hold=0 and
 *  object hold!=255, increment/store is at 0x83dc8..0x83dd0.
 *  The capture is an ordinary map draw: kind-3 objects advance their cell
 *  during capture (e.g. 2 -> 3), and advance again during the normal event
 *  frame render (3 -> 4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import * as W from '../src/game/rop3/world3.js';
import { decodePngRgba, makeSoftwareCanvas } from './rop2-pixel-oracle.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets3');
const NATIVE_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const NATIVE = fs.existsSync(NATIVE_PATH) ? fs.readFileSync(NATIVE_PATH) : null;
const SKIP_NATIVE = NATIVE === null ? 'guest3.arm32 not staged' : false;
const word = (va) => NATIVE.readUInt32LE(va);

test('S03-01 native words: EventMgr_loadCloseImage and Objects_drawObject kind-3 step', { skip: SKIP_NATIVE }, () => {
  // EventMgr_loadCloseImage @0x4a4ac: Map_drawMap(0) @0x4a50c, DM_BoxBlurLCD @0x4a520
  assert.equal(word(0x4a508), 0xe3a00000, 'EventMgr_loadCloseImage @0x4a508 mov r0, #0');
  assert.equal(word(0x4a50c), 0xeb00ab38, 'EventMgr_loadCloseImage @0x4a50c bl Map_drawMap(0)');
  assert.equal(word(0x4a520), 0xebffc7fc, 'EventMgr_loadCloseImage @0x4a520 bl DM_BoxBlurLCD');

  // EventMgr_Render @0x4bfe4: Map_drawMap(0) @0x4c294
  assert.equal(word(0x4c294), 0xeb00a3d6, 'EventMgr_Render @0x4c294 bl Map_drawMap(0)');

  // Objects_drawObject @0x83abc: kind-3 plain draw / store at pool+0x44 and increment
  assert.equal(word(0x83f38), 0xeb001c06, 'Objects_drawObject @0x83f38 bl SP_drawSprite');
  assert.equal(word(0x83f3c), 0xe5c70044, 'Objects_drawObject @0x83f3c strb r0, [r7, #0x44]');
  assert.equal(word(0x83dc8), 0xe2866001, 'Objects_drawObject @0x83dc8 add r6, r6, #1');
  assert.equal(word(0x83dd0), 0xe5c76044, 'Objects_drawObject @0x83dd0 strb r6, [r7, #0x44]');
});

test('S03-01 close-up capture consumes one room-object animation step (scene 32 resource 85)', async (t) => {
  if (!fs.existsSync(path.join(ASSETS, 'manifest.json'))) return t.skip('public/assets3 not staged');

  const images = new Map();
  const c = makeSoftwareCanvas(240, 400);
  c.ctx.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });

  const boot = await createRoP3Boot({
    renderer: {
      ctx: c.ctx,
      async loadImage(src) {
        if (!images.has(src)) images.set(src, { ...decodePngRgba(path.join(ROOT, 'public', src)), __src: src });
        return images.get(src);
      },
    },
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8')),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });

  // Scene 32 (room 14, 302호) has resource 85 at sprite 5
  boot.enterScene(32);
  const s = boot.session;
  s.wait = 'popup';
  s.funcQueue = [];
  s.dialogue = null;
  s.game.seeTime = null;
  W.mapSetCameraEffOff(s.world3);
  s.world3.cam[W.CAM.COVERED] = 0;
  s.world3.cam[W.CAM.MAP_DELETE] = 0;
  s._world3DrawMap(0);

  const idx85 = s.game.spritePool.ids.indexOf(85);
  assert.ok(idx85 >= 0, 'scene 32 has sprite resource 85 in pool');

  // Advance 2 frames: cell starts at 0, steps 0 -> 1 -> 2
  await boot.renderRoom({ animate: true, eventLayers: false });
  await boot.renderRoom({ animate: true, eventLayers: false });
  assert.equal(s.game.spritePool.cells[idx85], 2, 'resource 85 starts at cell 2 before close-up');

  // Trigger op52 [13, 255, 28] close-up load (EventMgr_setTextScript @0x4a744 -> EventMgr_loadCloseImage)
  s.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [13, 255, 28], offset: 0 });
  assert.ok(s.closeUpLoad, 'op52 loaded close-up');
  assert.equal(s.closeUpLoad.image, 13);

  // Close-up frame render: capture steps 2 -> 3, normal event frame render steps 3 -> 4
  const r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.ok(r.closeUp, 'close-up layer painted');
  assert.equal(r.closeUp.captured, true, 'snapshot captured');
  assert.equal(s.game.spritePool.cells[idx85], 4, 'cell reaches 4 (capture stepped 2->3, event render stepped 3->4)');
});
