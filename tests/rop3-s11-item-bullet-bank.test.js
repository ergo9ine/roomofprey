/** S11-01 — the remaining-ammunition pips draw _cGUIImage, not _cItemImage.
 *
 *  Native re-derivation (guest3.arm32):
 *   - Item_drawBullet @0x69860: `sub r0,r0,#0x36` / `cmp r0,#7` /
 *     `addls pc,pc,r0,lsl #2` @0x69878, table @0x69884: item 0x36 -> mov
 *     r4,#4 @0x699d0, 0x3b -> #3 @0x699c8, 0x3c -> #2 @0x699c0, 0x3d -> #1
 *     @0x698a4.
 *   - @0x698b8 `ldr r1,[pc,#0x128]` reads the literal @0x699e8 = 0x5a4; the
 *     GOT base from @0x69864/@0x69870 + the slot at @0x6991c resolve
 *     GOT[0x5a4] = 0xbcba8 = _cGUIImage (i/MGR_GUI), then Gbm_getGbm(child 4)
 *     @0x69928. The last pip is 100 % (@0x69920 moveq fp,#0x64), the others
 *     60 % (@0x69924 movne fp,#0x3c), at showX+3+9i / showY+3 (@0x698c4,
 *     @0x699ac, @0x69988/@0x69998).
 *   - Item_drawCursorItem's own composite reads _cItemImage at GOT 0xa50
 *     (@0x69a30/@0x69a4c), so the two banks must stay distinct.
 *
 *  The host paint (src/game/rop3/boot.js renderRoom cursor arm) must therefore
 *  resolve the pip child from i/MGR_GUI. This test drives the real boot paint
 *  over the real session/world3 cursor and records which served image the
 *  final (opaque) pip is blitted with.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import * as W3 from '../src/game/rop3/world3.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const manifest = readJson(path.join(A3, 'manifest.json'));
const images = new Map(manifest.images.map((i) => [i.src, i]));
const record = (name) => manifest.records.find((r) => r.name === name);

function recordingCanvas() {
  const calls = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', calls,
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {},
    arc() {}, fill() {}, strokeRect() {}, fillText() {},
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(img, x, y) { calls.push(['drawImage', img?.src ?? null, x, y, img?.width, img?.height]); },
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData() {},
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
  };
  return ctx;
}

async function bootWith(heldItem) {
  const ctx = recordingCanvas();
  const renderer = {
    ctx,
    async loadImage(src) {
      const d = images.get(src) ?? { width: 8, height: 8 };
      // px lets the wide-part raster take its node fast path (no temp canvas).
      return { width: d.width, height: d.height, src, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus() {},
  });
  const cur = boot.session.world3.cur;
  W3.__bytes.wr8(cur, W3.CUR.SHOW, 1);
  W3.__bytes.wr8(cur, W3.CUR.TYPE, 1);
  W3.__bytes.wr8(cur, W3.CUR.MOT, 0);
  W3.__bytes.wr16(cur, W3.CUR.ITEM, heldItem);
  W3.__bytes.wr16(cur, W3.CUR.X, 0x20);
  W3.__bytes.wr16(cur, W3.CUR.Y, 0x20);
  const ops = W3.peekDrawMap(boot.session.world3, 1, boot.session.world3Hooks?.drawLists?.() ?? {}, { fgiOption: 1, bgiOption: 1 })
    .filter((o) => o.op === 'cursor');
  const r = await boot.renderRoom({ frameOps: ops, eventTop: false, eventLayers: false });
  return { ctx, ops, r };
}

test('S11-01 native words: Item_drawBullet reads GOT 0x5a4 = _cGUIImage, 4/3/2/1 pips', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x698b8), 0xe59f1128, 'ldr r1,[pc,#0x128] -> literal 0x5a4 (GOT slot)');
  assert.equal(BIN.readUInt32LE(0x699e8), 0x000005a4, 'GOT offset 0x5a4 = _cGUIImage (0xbcba8)');
  assert.equal(BIN.readUInt32LE(0x699d0), 0xe3a04004, 'item 0x36 -> 4 pips');
  assert.equal(BIN.readUInt32LE(0x699c8), 0xe3a04003, 'item 0x3b -> 3 pips');
  assert.equal(BIN.readUInt32LE(0x699c0), 0xe3a04002, 'item 0x3c -> 2 pips');
  assert.equal(BIN.readUInt32LE(0x698a4), 0xe3a04001, 'item 0x3d -> 1 pip');
});

test('S11-01: the pip draw ops name the GUI bank, the cursor composite keeps the item bank', async () => {
  const { ops } = await bootWith(0x36);
  const gbm = ops.filter((o) => o.kind === 'gbm');
  assert.deepEqual(gbm.slice(0, 2).map((o) => [o.bank, o.child]), [['item', 0xab], ['item', 0x47]],
    'Item_drawCursorItem composite still reads _cItemImage');
  const pips = gbm.slice(2);
  assert.equal(pips.length, 4, 'item 0x36 draws four pips');
  for (const p of pips) assert.deepEqual([p.bank, p.child], ['gui', 4], '_cGUIImage child 4');
  assert.deepEqual(pips.map((p) => p.alpha), [153, 153, 153, 255], 'last pip 100 %, others 60 %');
  assert.deepEqual(pips.map((p) => p.x), [3, 12, 21, 30], 'showX+3+9i');
  assert.ok(pips.every((p) => p.y === 3), 'showY+3');
});

test('S11-01: the host blits the opaque pip from i/MGR_GUI[4] for every gun item', async () => {
  const gui4 = images.get(manifest.images.find((i) => i.id === record('i/MGR_GUI').imageIds[4]).src);
  const item4 = images.get(manifest.images.find((i) => i.id === record('i/MGR_I').imageIds[4]).src);
  assert.notEqual(gui4.src, item4.src, 'the two served child-4 images are distinct');
  for (const item of [0x36, 0x3b, 0x3c, 0x3d]) {
    const { ctx } = await bootWith(item);
    const drawn = ctx.calls.filter((c) => c[0] === 'drawImage').map((c) => c[1]);
    assert.ok(drawn.includes(gui4.src), `item 0x${item.toString(16)}: the opaque pip draws i/MGR_GUI[4]`);
    assert.ok(!drawn.includes(item4.src), `item 0x${item.toString(16)}: i/MGR_I[4] is never used as a pip`);
    // The dim pips go through the wide-part raster, so the pip count shows in
    // the world3 op list; the boot paint must not have failed closed.
    assert.ok(!ctx.calls.some((c) => c[0] === 'drawImage' && c[1] === null), 'every blit resolves');
  }
});
