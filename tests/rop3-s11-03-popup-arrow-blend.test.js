/** S11-03 — Acquisition-popup arrows use native blend mode 4 instead of overwriting background.
 *
 *  Native re-derivation (guest3.arm32):
 *   - EventMgr_drawDnArrow @0x42204:
 *     - reads MainFrame_Get() % 10 (visible while <= 4)
 *     - draws GUI child 0x11 (17) at (x+3, y) and child 0x12 (18) at (x, y)
 *     - calls DM_DrawEffect with blend=4, alpha=255 (0xff), flip=0x10, anchor=9.
 *
 *  The port's paintAcquisition previously called ctx.drawImage (overwriting background
 *  with opaque bounding box), and EventMgr_drawDnArrow in notebook.js pushed gbm ops
 *  without blend or flip.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop3NotebookOps } from '../src/render/rop3/notebook.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S11-03 native words: EventMgr_drawDnArrow passes blend=4, flip=0x10, anchor=9', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // EventMgr_drawDnArrow @0x42204
  assert.equal(BIN.readUInt32LE(0x4224c), 0xe3a01011, 'mov r1, #0x11 (child 17) @0x4224c');
  assert.equal(BIN.readUInt32LE(0x42258), 0xe3a0b004, 'mov fp, #4 (blend 4) @0x42258');
  assert.equal(BIN.readUInt32LE(0x4225c), 0xe3a0a010, 'mov sl, #0x10 (flip 0x10) @0x4225c');
  assert.equal(BIN.readUInt32LE(0x42288), 0xe3a03009, 'mov r3, #9 (anchor 9) @0x42288');
  assert.equal(BIN.readUInt32LE(0x4229c), 0xe58db024, 'str fp, [sp, #0x24] (blend 4) @0x4229c');
  assert.equal(BIN.readUInt32LE(0x422a0), 0xe58d1028, 'str r1, [sp, #0x28] (alpha 255) @0x422a0');
});

test('S11-03: rop3NotebookOps emits EventMgr_drawDnArrow with blend 4 and flip 0x10', () => {
  const ops = rop3NotebookOps([['EventMgr_drawDnArrow', 100, 200]], {
    lcd: { CX: 120, CY: 200 },
    frameNo: 0,
  });
  const arrows = ops.filter((op) => op.record === 'i/MGR_GUI' && (op.child === 0x11 || op.child === 0x12));
  assert.equal(arrows.length, 2, 'both arrow cells emitted');
  for (const arrow of arrows) {
    assert.equal(arrow.blend, 4, 'arrow must use blend mode 4');
    assert.equal(arrow.flip, 0x10, 'arrow must use flip 0x10');
    assert.equal(arrow.anchor, 9, 'arrow must use anchor 9');
  }
});

test('S11-03: paintAcquisition rasterizes arrow using blend effect rather than bare drawImage', async () => {
  const drawImageCalls = [];
  const W = 240; const H = 400;
  const ctx = {
    canvas: { width: W, height: H },
    drawImage(...args) { drawImageCalls.push(args); },
    fillRect() {},
    save() {}, restore() {}, translate() {}, scale() {},
    getImageData: () => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage() {
      return { width: 8, height: 8, px: new Uint8ClampedArray(8 * 8 * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus() {},
  });
  const popup = { type: 0, itemId: 1 };
  // First call initiates lazy loading of guiArt
  boot.paintAcquisition(popup, { item: () => 'A', char: () => 'B', keyword: () => 'C', profile: () => 'D', message: () => 'E' }, { frameNo: 0 });
  await new Promise((r) => setTimeout(r, 200));

  drawImageCalls.length = 0;
  boot.paintAcquisition(popup, {
    item: () => 'Test Item',
    char: () => 'Char',
    keyword: () => 'Key',
    profile: () => 'Prof',
    message: () => 'Msg',
  }, { frameNo: 0 });

  // At base: boot.paintAcquisition called ctx.drawImage for the arrow (GUI 17/18).
  // With fix: boot.paintAcquisition uses paintWidePartOp blend mode 4 instead of bare ctx.drawImage.
  // Verify that bare ctx.drawImage was not called for the arrow cells (at y=161 or 160).
  const arrowBareBlits = drawImageCalls.filter((call) => call[2] >= 155 && call[2] <= 170);
  assert.equal(arrowBareBlits.length, 0, 'arrow must not be drawn via bare drawImage');
});
