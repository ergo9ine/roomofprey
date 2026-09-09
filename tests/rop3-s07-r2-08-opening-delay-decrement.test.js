/** S07-R2-08: New-game landing paints opening delay with its native first decrement
 *
 * Native rule:
 * - LoadFrame_Finalize @0x6d7e0: LW3 nextFrame 4 calls EventMgr_onMsgMapLoaded @0x6d894,
 *   installing the scene's event renderer in the loader Process itself.
 * - timerCB @0x7ea48: MainFrame_Process at 0x7ea68 is immediately followed by
 *   MainFrame_Render at 0x7ea6c, which dispatches newly installed EventMgr_Render on
 *   the same loader frame.
 * - EventMgr_onFunctions @0x4ac58: Opcode 13 sets authored delay = 10 (ms/SCR_M_00).
 * - EventMgr_tickMovie @0x49d48: Opcode 13 dispatch 0x49db0 -> 0x4a08c: load [em+4],
 *   subtract 1 at 0x4a094, store at 0x4a09c. Loader Process plus first Render leaves
 *   delay = 9, not 10. The first text box begins on painted frame index 9.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function fakeRenderer(dimensions = new Map()) {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    strokeRect: (x, y, w, h) => ops.push(['strokeRect', x, y, w, h]),
    drawImage: (img, x, y) => ops.push(['drawImage', img.__id ?? 'img', x, y]),
    beginPath: () => {},
    rect: () => {},
    roundRect: () => {},
    fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  return {
    ctx,
    ops,
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
}

async function bootPack3() {
  const base = path.join(A3);
  const fetchJson = async (name) => readJson(path.join(base, name));
  const manifestJson = readJson(path.join(base, 'manifest.json'));
  const dimensions = new Map();
  for (const img of manifestJson.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const renderer = fakeRenderer(dimensions);
  const status = { text: '' };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: (t) => { status.text = t; },
  });
  return { boot, renderer, status };
}

test('S07-R2-08: drainOpening({ holdDialogue: true }) consumes native first delay decrement (10 -> 9)', async () => {
  const { boot } = await bootPack3();
  boot.session.resetRoP3Run();
  const held = await boot.drainOpening({ holdDialogue: true });

  // Native: EventMgr_tickMovie @0x4a08c decrements delay from 10 to 9 on loader-frame Render
  assert.equal(held.wait, 'delay');
  assert.equal(boot.session.delayTicks, 9, 'first painted opening frame must end with delay 9, not 10');

  // Exactly 9 subsequent timer ticks burn down the delay to reach opcode 54 disclaimer
  for (let i = 0; i < 9; i += 1) {
    boot.session.tick(50);
  }
  assert.equal(boot.session.wait, 'dialogue', 'opcode 54 disclaimer begins on painted frame index 9');
  assert.equal(boot.session.dialogue.opcode, 54);
});
