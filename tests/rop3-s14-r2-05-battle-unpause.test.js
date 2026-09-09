/** S14-05: resuming a paused battle line keeps the talking action.
 *
 * EventMgr_PauseText(0) @0x41adc increments pauseSkip and stores pauseState=2.
 * The copy of +0xc0 into +0xc1 at @0x41af8 is ldrbeq/strbeq, so it runs only
 * when battle flag +0x74 is 0 (@0x41ae0 cmp, @0x41ae8). The harness paints the
 * live box through boot.paintDialogue until the pause latches, then calls the
 * host OK arm boot.completeDialogueReveal (app.js rop3AdvanceDialogueTap).
 * That arm folds 'unpause' into 'reveal'; the face slots are the observable.
 *
 * "A`B" at speed 0: paint 0 is the fresh Render (no tick), paint 1 reveals
 * 'A', paint 2's tick walks the backtick and sets pauseState=1. The next OK
 * is PauseText(0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { rop3BattleSolo } from '../src/render/rop3/battle.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = 'A`B';
const PAINT = { mode: 10, opcode: 45, battleFace: true };

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {},
  };
  return { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16 }; } };
}

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

/** Three live paints, then one OK. Returns the host key verdict. */
function resumeAtPause(b) {
  const s = b.session;
  s.wait = 'dialogue';
  s.dialogue = { rawText: RAW, opcode: 45, mode: 10, battleFace: true, textId: 41 };
  const views = [];
  for (let i = 0; i < 3; i += 1) views.push(b.paintDialogue(RAW, PAINT));
  assert.equal(views[1].revealed, 1, 'the second paint reveals only A');
  assert.equal(views[2].revealed, 3, 'the third paint walks the pause');
  return b.completeDialogueReveal();
}

test('[S14-05] a battle-text unpause keeps the talking action', async () => {
  const b = await boot();
  const s = b.session;
  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  assert.equal(s.faces3.bt.e74, 1);
  assert.equal(s.faces3.slots[1], 5, 'resting action +0xc0');
  assert.equal(s.faces3.slots[2], 4, 'talking action +0xc1');
  assert.equal(resumeAtPause(b), 'reveal');
  assert.equal(s.faces3.slots[2], 4, 'PauseText(0) does not copy +0xc0 while +0x74 is set');
  assert.equal(s.faces3.slots[1], 5);
});

test('[S14-05] an ordinary unpause still copies the resting action', async () => {
  const b = await boot();
  const s = b.session;
  s.faces3.bt = { e74: 0 };
  s.faces3.slots[1] = 5;
  s.faces3.slots[2] = 4;
  assert.equal(resumeAtPause(b), 'reveal');
  assert.equal(s.faces3.slots[2], 5, 'PauseText(0) copies +0xc0 to +0xc1 when +0x74 is clear');
});
