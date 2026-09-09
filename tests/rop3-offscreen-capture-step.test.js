/** [P3-C06 / audit A-01] EventMgr_setBlur @0x42808 / EventMgr_setGrayScale @0x42748: the
 *  on-arm's Map_drawMap(0) (@0x42864 / @0x427b0) is a REAL draw — Map_drawMap calls
 *  Objects_drawObject (@0x83abc) for every kept node (@0x753e0), which steps the kind-1
 *  (MainFrame&1 gate @0x83c1c-@0x83c48) and kind-3 (@0x83dc0-@0x83dd0) cells. The retained
 *  picture is frozen afterwards, so the capture must consume exactly one object step and
 *  the room must resume after the off arm exactly where a plain extra Map_drawMap(0) would
 *  have left it. Real boot/VM/render modules, real staged art, a software canvas. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import * as W from '../src/game/rop3/world3.js';
import { decodePngRgba, makeSoftwareCanvas } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets3');
const images = new Map();

async function setup(scene) {
  const c = makeSoftwareCanvas(240, 400);
  c.ctx.createImageData = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
  const boot = await createRoP3Boot({
    renderer: {
      ctx: c.ctx,
      async loadImage(src) {
        if (!images.has(src)) images.set(src, { ...decodePngRgba(path.join(ROOT, 'public', src)), __src: src });
        return images.get(src);
      },
    },
    fetchJson: async (n) => JSON.parse(fs.readFileSync(path.join(ASSETS, n), 'utf8')),
    href: 'http://localhost/',
  });
  boot.enterScene(scene);
  const s = boot.session;
  s.wait = 'popup'; s.funcQueue = []; s.dialogue = null;
  s.game.seeTime = null;
  s._mainFrameCount = 2; // an even MainFrame counter: the kind-1 gate is open
  W.mapSetCameraEffOff(s.world3);
  s._world3DrawMap(0);
  return { boot, s, c };
}
const diff = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n += 1;
  return n;
};

// 48: op76 (grayscale, mode 2) at entry; 41: op64 (blur, mode 1) — the opening alarm scene.
for (const [scene, kind] of [[48, 2], [41, 1]]) {
  test(`[P3-C06/A-01] scene ${scene}: the ${kind === 2 ? 'grayscale' : 'blur'} capture consumes one object step; the first live draw after off matches the native step control`, async () => {
    const control = await setup(scene);
    const actual = await setup(scene);
    await control.boot.renderRoom({ animate: true, eventLayers: false }); // the previous live Map_drawMap
    await actual.boot.renderRoom({ animate: true, eventLayers: false });
    // native control: setBlur/setGrayScale's Map_drawMap(0) == one more stepping draw
    control.s._world3DrawMap(0);
    await control.boot.renderRoom({ animate: true, eventLayers: false });
    // actual: the real on arm (capture), one offscreen frame, the real off arm
    actual.s._setOffscreen(kind, true);
    const snap = await actual.boot.renderRoom({ animate: true });
    assert.deepEqual([snap.offscreen?.mode, snap.offscreen?.captured, snap.spritesDrawn], [kind, true, 0], 'the offscreen frame replays the snapshot without drawing objects');
    actual.s._setOffscreen(kind, false);
    control.s._world3DrawMap(0); actual.s._world3DrawMap(0);
    await control.boot.renderRoom({ animate: true, eventLayers: false });
    await actual.boot.renderRoom({ animate: true, eventLayers: false });
    assert.equal(diff(control.c.px, actual.c.px), 0, 'the room resumes at the native object phase after the off arm');
  });
}

test('[P3-C06/A-01] snapshot re-blits after the capture never step the object cells', async () => {
  const a = await setup(48);
  const b = await setup(48);
  await a.boot.renderRoom({ animate: true, eventLayers: false });
  await b.boot.renderRoom({ animate: true, eventLayers: false });
  a.s._setOffscreen(2, true); b.s._setOffscreen(2, true);
  await a.boot.renderRoom({ animate: true }); // capture (+1 step) and the first offscreen frame
  await b.boot.renderRoom({ animate: true });
  for (let i = 0; i < 5; i += 1) await b.boot.renderRoom({ animate: true }); // 5 more offscreen frames
  a.s._setOffscreen(2, false); b.s._setOffscreen(2, false);
  a.s._world3DrawMap(0); b.s._world3DrawMap(0);
  await a.boot.renderRoom({ animate: true, eventLayers: false });
  await b.boot.renderRoom({ animate: true, eventLayers: false });
  assert.equal(diff(a.c.px, b.c.px), 0, 'only the capture steps; the held snapshot frames do not');
});
