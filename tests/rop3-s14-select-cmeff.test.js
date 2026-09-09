/** S14-05: the first keyboard-selected row must play check action 8.
 *
 * EventMgr_setSelect @0x430c8 initializes the cursor check sprite with
 * MenuFrame_changeCMCursorEff(0, 9) at 0x432d4-0x432e4; no check sprite is
 * drawn while the cursor is "none" (== rows). EventMgr_KeyPressed @0x4964c's
 * accepted UP/DOWN arm calls changeCMCursorEff(0, 8) at 0x496dc-0x496e4
 * BEFORE the none->row0 branch at 0x49848-0x4984c, so the first selected row
 * uses action 8. MenuFrame_changeCMCursorEff @0x77258 stores the action and
 * resets the cell byte; MenuFrame_drawCMEff @0x78a98 draws that pair and
 * advances the cell until SP_getMaxFrame.
 *
 * The test boots the real staged pack, opens two op87 choices through the VM
 * opcode path, drives the production select adapter (request action 8) and
 * the production boot drawSelectCMEff, and reads the returned action/cell.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const A3 = path.join(root, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function fakeRenderer(dimensions) {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    fillRect: (...a) => ops.push(['fillRect', ...a]),
    strokeRect: (...a) => ops.push(['strokeRect', ...a]),
    drawImage: (img, ...a) => ops.push(['drawImage', img?.__id ?? 'img', ...a]),
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, save() {}, restore() {},
    translate() {}, scale() {}, clip() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  return {
    ctx,
    ops,
    async loadImage(src) {
      const d = dimensions.get(src) ?? { width: 8, height: 8 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
}

function selectSeam(session) {
  return {
    selectState() {
      const s = session.select;
      if (!s) return null;
      return {
        options: s.options.map((o) => ({ labelText: o.labelText })),
        selected: s.selected, closePhase: s.closePhase, id: s.id, opcode: s.opcode,
      };
    },
    selectShift: (delta) => session.moveSelectCursor(delta),
    selectTimerStart: (nowMs) => session.startSelectTimerAt(nowMs),
  };
}

test('[S14-05] first keyboard row selection plays action 8 from cell 0', async () => {
  const manifestJson = readJson(path.join(A3, 'manifest.json'));
  const dimensions = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const renderer = fakeRenderer(dimensions);
  const boot = await createRoP3Boot({
    renderer, fetchJson: async (name) => readJson(path.join(A3, name)), href: 'http://localhost/?game=3', setStatus() {},
  });
  const draw = () => boot.drawSelectCMEff(renderer.ctx, { x: 10, y: 10 });
  // The check sprite's container surfaces load asynchronously; draw until the
  // real painter has them (the pre-art call only starts the load).
  const drawReady = async () => {
    for (let i = 0; i < 60; i += 1) {
      const r = draw();
      if (r) return r;
      await new Promise((resolve) => setImmediate(resolve));
    }
    throw new Error('cmeff art never loaded');
  };
  const openChoice = () => boot.session._executeSelect(87, [20, 44, 45, 46, 9], {});
  const adapter = createRoP3SelectAdapter({
    publish: () => {}, session: selectSeam(boot.session), now: () => 0,
    selectCmEff: (action) => boot.selectCmEff(action),
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  adapter.mount();

  // setSelect initializes action 9 (0x432e4); the none cursor draws no check.
  openChoice();
  const opened = await drawReady();
  assert.deepEqual(opened, { action: 9, cell: 0 }, 'setSelect action 9 @0x432e4');

  // First keyboard selection: the adapter requests action 8 (0x496dc) and
  // lands row 0; the drawer must keep that request for this new choice id.
  openChoice();
  assert.equal(adapter.handleKey('down'), 'shift:first');
  const first = await drawReady();
  assert.deepEqual(first, { action: 8, cell: 0 }, 'first selected row draws action 8 cell 0');
  const cells = [first.cell];
  for (let i = 0; i < 3; i += 1) cells.push(draw().cell);
  assert.deepEqual(cells, [0, 1, 2, 3], 'action 8 advances one cell per drawn frame @0x78ac8-@0x78b2c');
  assert.deepEqual(draw(), { action: 8, cell: 3 }, 'the final cell is held (no loop)');

  // A later choice that is drawn before any key still opens on action 9.
  openChoice();
  assert.deepEqual(await drawReady(), { action: 9, cell: 0 }, 'a new choice without a key request resets to action 9');
});
