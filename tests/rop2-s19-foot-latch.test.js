/** S19-13 — entering the foot cursor also clears the held-movement key latch.
 *
 *  Native Cursor_changeFootCursor @0x30108: after the saved-free/non-foot
 *  guard (@0x30124/@0x30134) and Cursor_setCursorMot(2,0,0) @0x3015c, it
 *  stores 0 into two GOT bytes: _iPlayMotCnt @0x9c462 (0x30178) and, only if
 *  it was nonzero, _isFastMotionSet @0x9c460 (0x3017c/0x30180). The latter is
 *  the latch Cursor_moveAndCheck @0x31c94 tests before it starts the held
 *  action 2 (@0x320f4 arms): a direction still held at the foot change must
 *  restart action 2 on the next frame, so the port clears the same latch when
 *  the REAL boot cursor setter performs the transition.
 *
 *  The visual and the latch are separate host objects, so the rule rides the
 *  production `setRoomCursor` refresh path (src/game/rop2/boot.js) and the
 *  app publisher passes the live latch. This test drives that setter with a
 *  real pack-2 boot over the shipped assets.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { ROP2_DIR, ROP2_EDGE_NONE } from '../src/game/rop2/cursor2.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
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
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

test('S19-13: a refresh that enters the foot cursor clears rop2KeyLatch.fastMotion', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(1);
  settle(session);
  const sceneId = session.mapId;
  assert.equal(sceneId, 1, 'scene 1 is the room under test');
  const latch = createRoP2KeyLatch();

  boot.setRoomCursor({ sceneId, x: 125, y: 20, verb: 'init' });

  // Enter the down edge while the held-movement latch is armed (the state a
  // >500 ms hold leaves behind: Cursor_moveAndCheck set action 2/latch).
  latch.fastMotion = true;
  const foot = boot.setRoomCursor({
    sceneId, x: 125, y: 212, verb: 'refresh',
    refreshed: { edgeDir: ROP2_DIR.DOWN, hover: {} }, doors: [],
    keyLatch: latch,
  });
  assert.equal(foot.visual.type, 2, 'the down edge switches to the foot cursor');
  assert.equal(foot.visual.halfToggle, 0, '@0x30178 half-rate draw counter cleared');
  assert.equal(latch.fastMotion, false, '@0x3017c/@0x30180 fast-motion latch cleared');

  // Native no-op guard: already a foot cursor (type 2) returns at 0x30134
  // before either store, so an armed latch stays armed.
  latch.fastMotion = true;
  boot.setRoomCursor({
    sceneId, x: 125, y: 212, verb: 'refresh',
    refreshed: { edgeDir: ROP2_DIR.DOWN, hover: {} }, doors: [],
    keyLatch: latch,
  });
  assert.equal(latch.fastMotion, true, 'changeFootCursor is a no-op when already a foot cursor');

  // A refresh with no foot transition never touches the latch either.
  boot.setRoomCursor({ sceneId, x: 125, y: 200, verb: 'init' });
  latch.fastMotion = true;
  const plain = boot.setRoomCursor({
    sceneId, x: 125, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } }, doors: [],
    keyLatch: latch,
  });
  assert.equal(plain.visual.type, 0, 'no edge keeps the examine cursor');
  assert.equal(latch.fastMotion, true, 'no transition, no clear');

  // checkObject's door-state foot change (@0x30bfc-0x30c08) calls the same
  // Cursor_changeFootCursor, so it clears the latch as well.
  boot.setRoomCursor({ sceneId, x: 125, y: 200, verb: 'init' });
  latch.fastMotion = true;
  const door = boot.setRoomCursor({
    sceneId, x: 125, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } },
    doors: [{ state: 1 }],
    keyLatch: latch,
  });
  assert.equal(door.visual.type, 2, 'an open door switches to the foot cursor');
  assert.equal(latch.fastMotion, false, 'the door-state changeFootCursor clears the latch too');
});
