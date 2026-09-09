/** S17-20 — room overlay/FGI advancement uses the process MainFrame parity.
 *
 *  Native (libroomofprey2.arm32):
 *   - MainFrame_Process @0x5bf9c steps the ONE process word every frame,
 *     whatever element owns the screen (0x5bfac-0x5bfc8).
 *   - Objects_drawObject kind 1 @0x6d97c-@0x6d9a8 reads that word after the
 *     sprite draw (SP_drawSprite @0x6da60/0x6d96c) and advances object+0x1a
 *     only on an even frame.
 *   - Map_drawFgi @0x5d45c tests the same parity at 0x5d738-0x5d744 and walks
 *     the type-4 offset down only on an even frame (@0x5d75c-@0x5d774).
 *  Menus, QuickMenu, QuikSave and covered/map-delete frames all step the
 *  word, so the parity at the next visible room frame is NOT a per-room
 *  render count. The boot's old private roomTick made the first frame-parity
 *  test always odd: the type-4 offset stayed 293 for both phases and the
 *  overlay cell walk ran every second *room* frame.
 *
 *  The test drives the real boot (createRoP2Boot → enterScene → advanceRoomTick
 *  → roomFgiState) — the production room-frame path.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const MANIFEST = readJson(path.join(ASSETS, 'manifest.json'));
const DIMS = new Map(MANIFEST.images.map((i) => [i.src, { width: i.width, height: i.height }]));

async function bootPack2() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {}, putImageData() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = DIMS.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
}

function settle(session) {
  for (let n = 0; n < 6000 && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

async function roomBoot() {
  const boot = await bootPack2();
  boot.enterScene(0); // sprite + kind-1 overlay room with the type-4 fgi/IMG_FGI_00 foreground
  settle(boot.session);
  boot.session.rop2Options[4] = 1; // 맵효과 on (Map_drawFgi gate @0x5f6c0)
  return boot;
}

test('S17-20 the first room frame reads MainFrame parity (Objects_drawObject @0x6d97c / Map_drawFgi @0x5d738)', async () => {
  const even = await roomBoot();
  const evenStart = even.roomFgiState().offset;
  assert.equal(evenStart, 293, 'IMG_FGI_00 width seeds the wrap offset (@0x5d75c)');
  even.session.gameFrameCount = 100; // even: the foreground walks one pixel (@0x5d75c-@0x5d774)
  const evenMoved = even.advanceRoomTick();
  assert.equal(even.roomFgiState().offset, 292,
    'move back means 293 (the private first roomTick was 1, odd, so the even-frame walk never ran)');
  assert.equal(evenMoved, true, 'the first observed overlay cell is drawn');

  const odd = await roomBoot();
  odd.session.gameFrameCount = 101; // odd: the foreground does NOT walk
  odd.advanceRoomTick();
  assert.equal(odd.roomFgiState().offset, 293,
    'move back means 292 (a per-room counter is blind to the live MainFrame parity)');
});

test('S17-20 overlay cells advance after the draw only on even MainFrame frames (draw-then-increment @0x6d9a4)', async () => {
  const boot = await roomBoot();
  // Consume the initial observation, then hold the SAME odd global frame
  // twice: the cell is drawn but not advanced, so the second frame changes
  // no drawn cell. The old private counter advanced on its second call.
  boot.session.gameFrameCount = 100;
  assert.equal(boot.advanceRoomTick(), true, 'first observed cell (global 100)');
  boot.session.gameFrameCount = 101;
  assert.equal(boot.advanceRoomTick(), true, 'global 101 draws the advanced cell');
  boot.session.gameFrameCount = 101;
  assert.equal(boot.advanceRoomTick(), false,
    'move back means true (private roomTick 2 was even and advanced the overlay)');
});
