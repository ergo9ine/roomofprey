/** S21-20 — the situation badge reads the shared MainFrame counter.
 *
 * NATIVE: MainFrame_Process @0x5bf9c loads MainFrame[0], compares it with
 * 1000, stores old+1 and rewrites 0 when old > 1000 (0x5bfa4-0x5bfc8).
 * GameFrame_checkSitu @0x4356c mode 2 calls MainFrame_Get (0x435d0) and
 * advances the u8 dot counter only when `counter & 7 == 0`
 * (0x435d4-0x435e4). drawUIBack paints `dotCounter & 3` dots.
 *
 * The test boots the shipped scene 19 (its entry function 0 enables the room
 * badge with opcode 77 [29,1]) and drives the production idle frame pair:
 * session.tick(50) (MainFrame_Process) then boot.tickGameFrameSitu().
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootScene19() {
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
  boot.enterScene(19);
  for (let n = 0; n < 4000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.wait, null);
  // Nine idle frames finish the badge slide into mode 2 (dots 0).
  for (let i = 0; i < 12; i += 1) { s.tick(50); boot.tickGameFrameSitu(); }
  assert.equal(boot.situState().mode, 2);
  assert.equal(boot.situState().dots, 0);
  return { boot, s };
}

test('S21-20 situation dots advance on the 1001 -> 0 MainFrame wrap frame', async () => {
  const { boot, s } = await bootScene19();
  // Frame head: old 1001 > 1000 resets the shared word to 0 (@0x5bfc0-8);
  // checkSitu then sees counter 0 and advances the dots (@0x435d4-e4).
  s.gameFrameCount = 1001;
  s.tick(50);
  assert.equal(s.gameFrameCount, 0, 'MainFrame_Process wrap 1001 -> 0');
  boot.tickGameFrameSitu();
  assert.equal(boot.situState().dots, 1, 'counter 0 & 7 == 0 advances the shared-clock dots');
  // A private badge clock would now sit at 13 and stay silent on this frame.
  s.gameFrameCount = 7;
  s.tick(50); // 7 -> 8
  assert.equal(s.gameFrameCount, 8);
  boot.tickGameFrameSitu();
  assert.equal(boot.situState().dots, 2, 'the shared counter still drives the 8-frame cadence');
});
