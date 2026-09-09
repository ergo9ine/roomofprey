/** S21-23 — the chapter timer's digit strip is acquired before it runs.
 *
 * NATIVE GameFrame_TimerOn @0x43174 stores the duration at 0x43184 and the
 * wall-clock anchor at 0x43198, then tail-calls GM_LoadImage @0x4c18c for
 * i/IMG_TIMER at 0x431c0. GameFrame_drawTimer @0x45108 requires that loaded
 * handle (0x45140) and a nonzero duration (0x4514c) before drawing the eight
 * countdown cells. The caller cannot resume before the successful decode
 * returns, so no interactive frame runs with an absent timer HUD.
 *
 * The browser port loads i/IMG_TIMER on demand in the HUD painter. The test
 * creates the production boot with that PNG held unresolved and asserts the
 * boot (before any gameplay) already requested it; the host painter then hits
 * the same renderer-cache entry.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S21-23 boot requests i/IMG_TIMER before the first chapter timer can run', async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const record = manifestJson.records.find((r) => r.name === 'i/IMG_TIMER');
  assert.ok(record, 'shipped i/IMG_TIMER record');
  const timerSrcs = new Set((record.imageIds ?? []).map((id) => manifestJson.images.find((i) => i.id === id)?.src));
  assert.equal(timerSrcs.size > 0, true);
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
      if (timerSrcs.has(src)) {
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
  assert.equal(held.length, 1, 'GameFrame_TimerOn @0x431c0 equivalent load started at boot');
  assert.equal(boot.frameArtPending(), 1, 'the digit strip is an outstanding render resource');
  for (const p of held) p.resolve({ __id: p.src, width: 99, height: 13, px: new Uint8ClampedArray(99 * 13 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(boot.frameArtPending(), 0, 'the strip is resident before scene 24 can activate the timer');
});
