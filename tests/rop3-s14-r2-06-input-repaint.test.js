/** S14-06: an input-only battle repaint does not tick the typewriter.
 *
 * EventMgr_keyPressedInTextBox @0x48cbc-@0x48cc4 calls only PauseText(0)
 * @0x41a78. PauseText @0x41adc-@0x41af4 increments pauseSkip and stores
 * pauseState 2; cursor +0x98 is unchanged. tickTextBox runs on the next
 * tickMovie (@0x4bf08). The harness drives production rop3AdvanceDialogueTap
 * and rop3RepaintAfterTap (animate:false) over the live boot painter.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { rop3BattleSolo } from '../src/render/rop3/battle.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = 'A`BCDE';
const PAINT = { mode: 10, opcode: 45, battleFace: true };

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {}, setTransform() {}, resetTransform() {}, clip() {}, moveTo() {}, lineTo() {},
    measureText: () => ({ width: 0 }),
  };
  return {
    ctx,
    async loadImage(src) {
      const width = 16;
      const height = 16;
      return { __src: String(src), width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

function revealedOf(canvas) {
  const raw = canvas.dataset.rop3DialogueReveal ?? '';
  const n = Number(raw.split(':')[0]);
  if (!Number.isInteger(n)) throw new Error(`no reveal cursor in ${raw}`);
  return n;
}

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

test('[S14-06] the pause OK repaint keeps the typewriter cursor', async () => {
  const b = await boot();
  const s = b.session;
  const host = createRoP3RepaintHost(b);
  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  s.funcQueue = [];
  s.select = null;
  s.skipping = false;
  s.wait = 'dialogue';
  s.dialogue = { rawText: RAW, opcode: 45, mode: 10, battleFace: true, textId: 41 };

  for (let i = 0; i < 3; i += 1) await host.rop3PaintRoomAndDialogue(RAW, PAINT);
  const paused = revealedOf(host.canvas);
  const cell = s.faces3.cell[1];
  assert.ok(paused > 0, 'the pause frame has revealed text');
  assert.equal(host.rop3AdvanceDialogueTap(), 'reveal', 'PauseText(0) @0x41adc consumes the OK');

  await host.rop3RepaintAfterTap();
  assert.equal(revealedOf(host.canvas), paused, 'the input repaint does not run tickTextBox');
  assert.equal(s.faces3.cell[1], cell, 'the input repaint does not step the battle face');
  assert.equal(s.wait, 'dialogue');

  await host.rop3PaintRoomAndDialogue(RAW, PAINT);
  assert.ok(revealedOf(host.canvas) > paused, 'the next scheduled frame owns the typewriter step');
});
