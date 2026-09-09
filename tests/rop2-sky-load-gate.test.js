/** S21-24 — in-scene image phases must not advance while their art loads.
 *
 * NATIVE EventMgr_loadSkyImg @0x3e288 calls GM_LoadImage for sky0 (0x3e330)
 * and sky1 (0x3e2e0) before setting loaded=1/phase=0/counter=0 at
 * 0x3e2fc-0x3e318. EventMgr_drawSkyImg @0x3c1b0 paints the current phase and
 * only then increments the counter at 0x3c23c (signed comparisons at
 * 0x3c260/0x3c298 yield 20 phase-0 frames, one phase-1 frame, 20 phase-2
 * frames). A successful cold load therefore cannot be followed by phase
 * advancement without its blits: the guest is synchronous.
 *
 * The test boots the shipped scene 116 entry (unconditional function 0,
 * opcode 25(1) at byte 207), holds the two i/IMG_SKY PNGs unresolved, and
 * drives the production P2HL-1 gate (boot.primeFrameArt / isScenePaintPending)
 * exactly as the app pump does: no VM slice while the gate is closed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootDeferredSky() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const skySrcs = new Set(manifestJson.records
    .filter((r) => r.name === 'i/IMG_SKY_0' || r.name === 'i/IMG_SKY_1')
    .flatMap((r) => (r.imageIds ?? []).map((id) => manifestJson.images.find((i) => i.id === id)?.src)));
  const held = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src, format) {
      if (skySrcs.has(src)) {
        const p = new Promise((resolve) => { held.push({ src, resolve }); });
        renderer.cache.set(src, p);
        return p;
      }
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(116);
  return { boot, s, held };
}

test('S21-24 the sky phase cannot advance while its two images are pending', async () => {
  const { boot, s, held } = await bootDeferredSky();
  // Settle the scene-id half of the P2HL-1 gate first (the room background).
  await boot.renderRoom({ gameFrame: true });
  assert.equal(boot.isScenePaintPending(), false, 'the freshly loaded scene is painted');
  // Run the entry until opcode 25 activates the sky (dialogue lines are paged).
  for (let n = 0; n < 4000 && (s.sky?.loaded ?? 0) === 0; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.sky.loaded, 1, 'scene 116 entry reaches opcode 25(1)');
  boot.primeFrameArt?.(); // the host starts the phase's images after the tick
  assert.equal(boot.isScenePaintPending(), true, 'the sky image load keeps the loader owner');
  const phase = s.sky.phase;
  for (let i = 0; i < 20; i += 1) {
    if (boot.isScenePaintPending()) continue; // the app pump runs NO slice
    s.tick(50);
    boot.primeFrameArt?.();
  }
  assert.equal(s.sky.phase, phase, 'no sky frame advances while the PNGs are unresolved');
  assert.ok(held.length >= 1, 'the two i/IMG_SKY requests are in flight');
  for (const p of held) p.resolve({ __id: p.src, width: 200, height: 370, px: new Uint8ClampedArray(200 * 370 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(boot.isScenePaintPending(), false, 'the gate opens when the images resolve');
  const phases = [];
  // The activation frame's own paint (the repaint queued by the activating slice).
  phases.push((await boot.renderRoom({ gameFrame: true })).sky.phase);
  for (let i = 0; i < 40; i += 1) {
    s.tick(50);
    boot.primeFrameArt?.();
    const paint = await boot.renderRoom({ gameFrame: true });
    assert.ok(paint.order.includes('sky'), 'every transition frame paints its sky blits');
    phases.push(paint.sky.phase);
  }
  assert.deepEqual(
    phases.filter((p) => p === 0).length + ',' + phases.filter((p) => p === 1).length + ',' + phases.filter((p) => p === 2).length,
    '20,1,20',
    'EventMgr_drawSkyImg: 20 phase0 + one phase1 (height 370 vs lcd 400, hold -30) + 20 phase2',
  );
});
