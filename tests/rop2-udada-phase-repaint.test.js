/** S21-26 — every udada flash phase is a base-room repaint boundary.
 *
 * NATIVE Map_setUdada @0x5df20 (non-skip arm 0x5df34-0x5df5c) sets
 * [camera+0x3d]=0 and stages effect sprite 2; Map_drawMap @0x5f0a8 tail
 * 0x5f9b0 reads the signed phase and paints: phases 1/2 mode 14 colour
 * 0x16585f (0x5faac), phase 4 mode 1 colour 0x300e04 (0x5fa7c), phase 5 mode
 * 2 colour 0x004b55 (0x5f9e8). The draw precedes the increment at 0x5fa28;
 * phase 6 advances to 7 -> -1 and frees sprite 2 at 0x5fa64-0x5fa78.
 * EventMgr_Render @0x3fbb8 calls Map_drawMap on every non-skip frame, so
 * each phase (including the colourless clearing ones 3 and 6) repaints the
 * room.
 *
 * The test boots the shipped scene 43 entry (unconditional function 0,
 * opcode 63 at byte 133 after its dialogue) and uses the production frame
 * seam advanceRoomTick(), whose true verdict is the host's repaint request.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootToUdada() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(43);
  for (let n = 0; n < 6000 && s.wait !== 'udada'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.wait, 'udada', 'scene 43 function 0 reaches its opcode 63 flash');
  return { boot, s };
}

test('S21-26 all six no-skip udada phases request a room repaint', async () => {
  const { boot, s } = await bootToUdada();
  await boot.renderRoom({ gameFrame: true }); // the entry frame's completed paint
  const phases = [];
  for (let i = 0; i < 6; i += 1) {
    s.tick(50); // MainFrame tick: stepUdada stores the phase this frame draws
    const drawn = s.camFx.udadaDrawn;
    const advanced = boot.advanceRoomTick();
    const paint = await boot.renderRoom({ gameFrame: true });
    phases.push({ drawn, advanced, overlays: paint.camFx.overlays });
  }
  assert.deepEqual(phases.map((p) => p.drawn), [1, 2, 3, 4, 5, 6], 'phases 1..6 are drawn before the counter ends at -1');
  assert.deepEqual(phases.map((p) => p.advanced), [true, true, true, true, true, true],
    'every udada phase (colourless 3/6 included) repaints the base room');
  assert.deepEqual(phases.map((p) => p.overlays.includes('udada')),
    [true, true, false, true, true, false],
    'mode14 cyan on 1/2, mode1 dark-red on 4, mode2 teal on 5; 3/6 clear the fill');
});
