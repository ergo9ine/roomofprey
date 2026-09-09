/** S09-08 — the shipped extended-CP949 syllable 쫒 reproduces the original
 *  out-of-range glyph, not a diagnostic missing-glyph box.
 *
 *  HF_DrawTextAnchorH2ForPanicR @0x669d4-0x66a0c computes
 *  idx=(lead-0xb0)*94+trail-0xa1 without bounds checks. For the shipped pair
 *  a6 69 (SCR_M_173 text18, "이사람들 빨리 쫒아내요!") idx=-996, so the word is
 *  read at _aabHanInfo(0xbcf44)-1992 = 0xbc77c, the face-10 sprite holder:
 *  0x0000 before SP_loadSprite loads s/SPR_CH_04, 0x1600 once its shipped
 *  action-count byte 0x16 is stored. The native composition of those words
 *  draws 6 and 21 ink pixels (ORIGINAL-BUG P3-S09-08).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { rop3FaceLoad, rop3FaceReleaseAll } from '../src/render/rop3/faces.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function bootRenderer(W = 240, H = 400) {
  const ctx = {
    canvas: { width: W, height: H },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {},
    fillRect() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } };
}

/** Paint one dialogue page through the real paintDialogue path and return the
 *  per-colour fillRect counts, i.e. the glyph ink it blits. */
function inkCounts(boot, ctx) {
  const pixels = new Map();
  const orig = ctx.fillRect;
  ctx.fillRect = function (x, y, w, h) {
    for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, ctx.fillStyle);
  };
  try {
    boot.paintDialogue('쫒', { mode: 0, opcode: 56, frameNo: 0 });
  } finally {
    ctx.fillRect = orig;
  }
  const out = new Map();
  for (const color of pixels.values()) out.set(color, (out.get(color) ?? 0) + 1);
  return out;
}

test('쫒 draws the native OOB composition (6 px before face 10, 21 px after)', { skip: !HAVE }, async () => {
  const renderer = bootRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const before = inkCounts(boot, renderer.ctx);
  assert.equal(before.size, 1, 'one glyph colour');
  assert.deepEqual([...before.values()], [6], 'word 0x0000 composition: 6 ink pixels (native), not the 41-pixel missing-glyph box');
  rop3FaceLoad(boot.session.faces3, 10);
  const after = inkCounts(boot, renderer.ctx);
  assert.deepEqual([...after.values()], [21], 'word 0x1600 composition after SP_loadSprite writes the 0x16 action count: 21 ink pixels');
  rop3FaceReleaseAll(boot.session.faces3);
  const released = inkCounts(boot, renderer.ctx);
  assert.deepEqual([...released.values()], [21], 'SP_freeSprite @0x8b340 leaves the holder word at 0x1600 after release');
});
