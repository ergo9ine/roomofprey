/** S14-08: an unloaded solo listener draws no portrait fragments.
 *
 * EventMgr_setTextBox_BattleSolo @0x4a1a4 loads only the speaker.
 * @0x4a254 stores the listener id with no load. EventMgr_drawBattleSelect
 * @0x49564 still calls SP_drawSprite, which returns 0 at @0x8af9c when the
 * image manager is null (@0x8af60-@0x8af84). The harness drives the real
 * boot.prepareDialogueFaces and boot.paintBattleFrame. Face 0 is cached
 * first, then released by the solo restart, so a paint that ignores
 * faces3.loaded still blits the cached portrait.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { rop3BattleSolo, rop3BattleSelectOpen } from '../src/render/rop3/battle.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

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

function shot(st) {
  return {
    slots: st.slots.slice(),
    cell: st.cell.slice(),
    loaded: st.loaded.slice(),
    bt: { ...st.bt },
  };
}

function restore(st, n) {
  st.slots.splice(0, st.slots.length, ...n.slots);
  st.cell.splice(0, st.cell.length, ...n.cell);
  st.loaded.splice(0, st.loaded.length, ...n.loaded);
  Object.assign(st.bt, n.bt);
}

test('[S14-08] an unloaded solo listener draws no cached portrait', async () => {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  const boot = await createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
  const st = boot.session.faces3;
  rop3BattleSolo(st, { a: 0, b: 0, c: -1, d: 4, e: 1, cx: 0 });
  assert.equal(st.loaded[0], true, 'the first solo loads the speaker');
  await boot.prepareDialogueFaces();

  rop3BattleSolo(st, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  rop3BattleSelectOpen(st, { cx: 120 });
  assert.equal(st.slots[9], 0, 'BattleSolo @0x4a254 stores listener 0');
  assert.equal(st.loaded[0], false, 'the restart released the listener');
  assert.equal(st.loaded[1], true, 'only the speaker is loaded');
  await boot.prepareDialogueFaces();

  const base = shot(st);
  base.slots[9] = -1;
  restore(st, base);
  const speakerOnly = boot.paintBattleFrame({});
  restore(st, base);
  st.slots[9] = 0;
  const withListener = boot.paintBattleFrame({});

  assert.ok(speakerOnly.drawn > 0, 'the loaded speaker still paints');
  assert.equal(withListener.drawn, speakerOnly.drawn, 'SP_drawSprite of the unloaded listener draws nothing');
});
