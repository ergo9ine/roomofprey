/** S09-14 — the title's v.1.0.2 is drawn with the pack-3 bitmap font.
 *
 *  Title_Render @0x3ff88 for motions 1..4 branches to 0x40274:
 *  HF_SetColor(0xa1855a), X=CX=120, Y=CY-0x65=99, outline 0x282828,
 *  anchor 1, then HF_DrawTextOutline @0x662dc with the literal "v.1.0.2"
 *  (@0x402a8). The HF drawer measures 34 px (origin 103), draws the ASCII
 *  row at baseline+1 and stamps a one-pixel outline; the native coverage is
 *  236 pixels (176 outline / 60 fill).
 *
 *  ensureTitleArt used to omit the already-loaded font, so the live title
 *  fell back to Canvas fillText at (120,99) with the browser font, no
 *  centring and no outline.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function titleRenderer() {
  const pixels = new Map();
  const fillText = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {},
    fillRect(x, y, w, h) {
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, ctx.fillStyle);
    },
    fillText(text, x, y) { fillText.push([text, x, y]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { renderer: { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } }, pixels, fillText };
}

test('live title motion 1..4 paints v.1.0.2 through the HFE bitmap, not fillText', { skip: !HAVE }, async () => {
  const { renderer, pixels, fillText } = titleRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  // Run the splash and the motion-0 title until Title_Render enters 1..4;
  // the state reports the POST-step motion, so paint once more at that state.
  let status = null;
  for (let i = 0; i < 500; i += 1) {
    await boot.paintTitle();
    status = boot.titleStatus();
    if (status.motion >= 1 && status.motion <= 4) break;
  }
  assert.ok(status.motion >= 1 && status.motion <= 4, 'title reached motion 1..4');
  pixels.clear();
  fillText.length = 0;
  await boot.paintTitle();
  assert.deepEqual(fillText, [], 'no browser fillText for the version string');

  const window = ([k, c]) => {
    const [x, y] = k.split(',').map(Number);
    return c !== '#000000' && x >= 95 && x < 145 && y >= 90 && y < 120;
  };
  const ink = [...pixels.entries()].filter(window);
  assert.equal(ink.length, 236, 'native unique ink/outline coverage');
  const fill = ink.filter(([, c]) => c === '#a5865a'); // 0xa1855a -> 565 0xa586
  const outline = ink.filter(([, c]) => c === '#292829'); // 0x282828 -> 565 0x2928
  assert.equal(fill.length, 60);
  assert.equal(outline.length, 176);
  const xs = (list, pick) => list.map(([k]) => Number(k.split(',')[pick]));
  assert.equal(Math.min(...xs(fill, 0)), 103, 'centred bitmap origin x = 120 - (34 >> 1)');
  assert.equal(Math.min(...xs(fill, 1)), 100, 'ASCII ink baseline = row origin 99 + 1');
  assert.equal(Math.min(...xs(outline, 0)), 102, 'one-pixel outline left of the origin');
  assert.equal(Math.max(...xs(outline, 0)), 135);
  assert.deepEqual([Math.min(...xs(outline, 1)), Math.max(...xs(outline, 1))], [99, 109]);
});
