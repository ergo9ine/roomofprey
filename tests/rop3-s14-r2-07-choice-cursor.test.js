/** S14-07: a battle-choice direction key does not erase the faces.
 *
 * EventMgr_KeyPressed @0x496c8-@0x49724 resets the cursor effect, moves the
 * row and resumes STimer. It does not draw. The next EventMgr_Render
 * @0x4c368 draws the faces and the choice together. The harness drives
 * production rop3WaitKeySync over the real room painter.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { rop3BattleSolo } from '../src/render/rop3/battle.js';
import { decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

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

function productionFunction(name) {
  const source = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  let body = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) body = source.slice(...node.range);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  if (!body) throw new Error(`missing production function ${name}`);
  return body;
}

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

test('[S14-07] DOWN on a battle choice does not redraw the room', async () => {
  const b = await boot();
  const s = b.session;
  const draws = [];
  const renderRoom = b.renderRoom.bind(b);
  const paintBattleFrame = b.paintBattleFrame.bind(b);
  b.renderRoom = async (...args) => { draws.push('room'); return renderRoom(...args); };
  b.paintBattleFrame = (opts) => { draws.push('battle'); return paintBattleFrame(opts); };

  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  const op87 = decodeRoP3FunctionChunk(Uint8Array.from([0x57, 0x14, 0x2c, 0x2d, 0x2e, 0x09]));
  s.funcQueue = [{ id: 5, pc: 0, instructions: op87 }];
  s.wait = null;
  s.dialogue = null;
  s.select = null;
  s.skipping = false;
  s.tick(50);
  assert.equal(s.wait, 'select');
  assert.equal(s.select.selected, s.select.options.length, 'the choice opens on the none cursor');
  b.paintBattleFrame({});
  draws.length = 0;

  const select = createRoP3SelectAdapter({
    publish: () => {},
    session: {
      selectState: () => s.select,
      selectShift: (delta) => s.moveSelectCursor(delta),
      selectConfirm: (row, id, via) => s.beginSelectConfirm(row, id, via),
      selectBack: () => 'back',
      selectTimerStart: () => {},
    },
    now: () => 1000,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  select.mount();
  const waitKey = vm.runInNewContext(
    `${productionFunction('rop3WaitKeySync')}\n;rop3WaitKeySync`,
    {
      rop3: b,
      canvas: { dataset: {} },
      syncRoP3SelectMount: () => {},
      rop3Host: { select },
      rop3PaintRoomAndDialogue: async () => { draws.push('host-room'); },
      rop3RepaintAfterTap: async () => { draws.push('host-repaint'); },
      publishRoP3VmState: () => {},
      rop3AdvanceDialogueTap: () => 'none',
      syncRoP3DialoguePaging: () => null,
      rop3DialoguePaging: {},
    },
    { filename: 'src/app.js#rop3WaitKeySync' },
  );

  assert.equal(waitKey(s.snapshot(), 'down'), 'select:shift:first');
  await new Promise((resolvePromise) => { setImmediate(resolvePromise); });
  assert.equal(s.select.selected, 0, 'strh 0 @0x4984c');
  assert.deepEqual(draws, [], 'the key does not fill the room or repaint the battle layer');
});
