/** S04-03 — Close-up background capture omits its native room-animation step.
 *
 *  Native: EventMgr_loadCloseImage @0x4a4ac loads ic/IMG_CU_%02d and its frame,
 *  allocates the offscreen buffer at 0x4a504, calls Map_drawMap(0) at 0x4a50c,
 *  then blurs the result at 0x4a520 (DM_BoxBlurLCD). EventMgr_Render also calls
 *  Map_drawMap(0) at 0x4c294 before drawCloseUp copies the saved background.
 *  In Objects_drawObject @0x83abc, the top-overlay (kind 1) draw stores the
 *  returned sprite cell at 0x83c10, tests the hold argument at 0x83c14, and,
 *  on an even MainFrame counter (0x83c1c bl MainFrame_Get; 0x83c24 tst r3, #1),
 *  increments desc+0x1a at 0x83c44..0x83c48.
 *  Both Map_drawMap passes supply hold 0. On an even MainFrame counter, opening
 *  a close-up advances kind-1 overlay cells during capture and again during the
 *  outer event-frame room draw.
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

test('S04-03 native words: Objects_drawObject kind-1 top overlay store and MainFrame parity gate', { skip: SKIP_NATIVE }, () => {
  // Objects_drawObject @0x83abc: kind-1 top-overlay store returned cell
  assert.equal(word(0x83c10), 0xe5c70002, 'Objects_drawObject @0x83c10 strb r0, [r7, #2]');
  assert.equal(word(0x83c14), 0xe35b0000, 'Objects_drawObject @0x83c14 cmp fp, #0 (test hold)');
  assert.equal(word(0x83c1c), 0xeb000475, 'Objects_drawObject @0x83c1c bl MainFrame_Get');
  assert.equal(word(0x83c24), 0xe3130001, 'Objects_drawObject @0x83c24 tst r3, #1 (even MainFrame counter check)');
  assert.equal(word(0x83c44), 0xe2822001, 'Objects_drawObject @0x83c44 add r2, r2, #1');
  assert.equal(word(0x83c48), 0xe5c32002, 'Objects_drawObject @0x83c48 strb r2, [r3, #2]');
});

test('S04-03 close-up capture consumes room-overlay animation step under even MainFrame counter', async (t) => {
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

  // Scene 0 (room 0) top overlay is sao/SPR_AO_00
  boot.enterScene(0);
  const s = boot.session;
  s.wait = 'popup';
  s.funcQueue = [];
  s.dialogue = null;
  s.game.seeTime = null;
  s._mainFrameCount = 12; // even MainFrame counter: gate is open
  W.mapSetCameraEffOff(s.world3);
  s.world3.cam[W.CAM.COVERED] = 0;
  s.world3.cam[W.CAM.MAP_DELETE] = 0;
  s._world3DrawMap(0);

  const key = 'ov:top:21:185:1';

  // Initial render: steps cell 0 -> 1 on even counter 12
  await boot.renderRoom({ animate: true, eventLayers: false });
  assert.equal(boot.roomMotion().get(key)?.cell, 1, 'top overlay starts at cell 1 on even frame');

  // Trigger op52 [0, 255, 0] close-up load
  s.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [0, 255, 0], offset: 0 });
  assert.ok(s.closeUpLoad, 'op52 loaded close-up');
  assert.equal(s.closeUpLoad.image, 0);

  // Close-up frame render with even MainFrame counter: capture steps 1 -> 2, outer event render steps 2 -> 3
  s._mainFrameCount = 12;
  const r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.ok(r.closeUp, 'close-up layer painted');
  assert.equal(r.closeUp.captured, true, 'snapshot captured');
  assert.equal(boot.roomMotion().get(key)?.cell, 3, 'overlay reaches cell 3 (capture stepped 1->2, event render stepped 2->3)');
});

test('S04-03 close-up capture respects MainFrame parity gate when odd', async (t) => {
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

  boot.enterScene(0);
  const s = boot.session;
  s.wait = 'popup';
  s.funcQueue = [];
  s.dialogue = null;
  s.game.seeTime = null;
  s._mainFrameCount = 11; // odd MainFrame counter: gate is closed
  W.mapSetCameraEffOff(s.world3);
  s.world3.cam[W.CAM.COVERED] = 0;
  s.world3.cam[W.CAM.MAP_DELETE] = 0;
  s._world3DrawMap(0);

  const key = 'ov:top:21:185:1';

  // Initial render: odd counter, cell stays 0
  await boot.renderRoom({ animate: true, eventLayers: false });
  assert.equal(boot.roomMotion().get(key)?.cell, 0, 'top overlay stays at cell 0 on odd frame');

  // Trigger close-up load
  s.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [0, 255, 0], offset: 0 });
  assert.ok(s.closeUpLoad, 'op52 loaded close-up');

  // Render close-up with odd MainFrame counter: parity gate remains closed, cell stays 0
  s._mainFrameCount = 11;
  await boot.renderRoom({ animate: true, closeUp: true });
  assert.equal(boot.roomMotion().get(key)?.cell, 0, 'parity gate remains closed on odd frame; cell does not advance');
});
