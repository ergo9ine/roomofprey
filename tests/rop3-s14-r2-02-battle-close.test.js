/** S14-02: the battle-choice closing frame still draws the faces.
 *
 * EventMgr_Render @0x4c174 tests +0x75 and branches to EventMgr_drawBattleSelect
 * @0x4c368. drawBattleSelect draws the listener (@0x49564), the speaker
 * (@0x495e0) and the gradient (@0x49618), then tails to EventMgr_drawSelect
 * @0x49624. Only that tail's phase-8 arm (@0x49450-@0x49468) clears +0x75.
 * The harness calls the real boot.paintBattleFrame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { rop3BattleStart } from '../src/render/rop3/battle.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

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

test('[S14-02] phase 8 still draws the battle select, then clears +0x75', async () => {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  const boot = await createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
  const s = boot.session;
  rop3BattleStart(s.faces3);
  const bt = s.faces3.bt;
  bt.e74 = 0;
  bt.e75 = 1;
  bt.e76 = 10;
  bt.mode = 10;
  s.faces3.slots[0] = 1;
  s.faces3.slots[1] = 4;
  s.faces3.slots[9] = -1;
  s.faces3.loaded[1] = false;
  s.faces3.cell[1] = 9;
  s.select = { closePhase: 8, id: 1 };

  const audit = boot.paintBattleFrame({});
  assert.equal(bt.e75, 0, 'drawSelect phase 8 clears +0x75 after the draws');
  assert.equal(s.faces3.cell[1], 1, 'the closing frame still steps the speaker cell');
  assert.ok(audit && (audit.missing.includes(1) || audit.drawn > 0), 'the speaker sprite call is emitted');
});
