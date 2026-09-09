/** S14-04: closing a battle line does not open the next choice inside the key.
 *
 * EventMgr_keyPressedInTextBox @0x48c0c: a fully read line with [em+0x74]
 * set takes @0x48c68-@0x48c70 to the initBattleTextBox tail @0x48cc8-@0x48ccc
 * (ordinary boxes tail-call initTextBox @0x48c84). Neither calls the
 * interpreter. EventMgr_tickEvent @0x4bf08 / @0x4bf6c on the next render
 * dispatches the following instruction. The harness drives the production
 * host OK (app.js rop3AdvanceDialogueTap) and the production key router
 * (rop3WaitKeySync), then the session tick that owns the dispatch.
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
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';
import { functionSource } from './helpers/rop3-s18-host.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const LINE = 'CD';
const BATTLE_PAINT = { mode: 10, opcode: 45, battleFace: true };

function bankGet2(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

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

test('[S14-04] the closing OK leaves the choice for the next tick', async () => {
  const b = await boot();
  const s = b.session;
  const host = createRoP3RepaintHost(b);
  const selectKeys = [];
  const waitKey = vm.runInNewContext(
    `${productionFunction('rop3WaitKeySync')}\n;rop3WaitKeySync`,
    {
      rop3AdvanceDialogueTap: () => host.rop3AdvanceDialogueTap(),
      rop3: b,
      canvas: host.canvas,
      syncRoP3DialoguePaging: host.syncRoP3DialoguePaging,
      rop3DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
      rop3PaintRoomAndDialogue: async () => {},
      publishRoP3VmState: () => {},
      rop3RepaintAfterTap: async () => {},
      syncRoP3SelectMount: () => {},
      rop3Host: { select: { handleKey: (key) => { selectKeys.push(key); return key; } } },
    },
    { filename: 'src/app.js#rop3WaitKeySync' },
  );

  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  const op87 = decodeRoP3FunctionChunk(Uint8Array.from([0x57, 0x14, 0x2c, 0x2d, 0x2e, 0x09]));
  s.funcQueue = [{ id: 5, pc: 0, instructions: op87 }];
  s.select = null;
  s.skipping = false;
  s.wait = 'dialogue';
  s.dialogue = { rawText: LINE, opcode: 45, mode: 10, battleFace: true, textId: 43 };

  b.paintDialogue(LINE, BATTLE_PAINT);
  let step = null;
  for (let i = 0; i < 8 && step !== 'close'; i += 1) {
    b.paintDialogue(LINE, BATTLE_PAINT);
    step = host.rop3AdvanceDialogueTap();
  }
  assert.equal(step, 'close', 'the production OK closes a fully read battle line');
  assert.equal(s.wait, 'dialogue', 'the choice is not dispatched inside the key event');
  assert.equal(s.dialogue, null, 'initBattleTextBox @0x48b10 clears the text at the key');
  assert.equal(s.select, null);
  assert.equal(s.faces3.bt.e75, 0, 'drawBattleSelect stays off until the next tickEvent');
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0);
  assert.equal(s._mainFrameCount, 0, 'initBattleTextBox @0x48b5c zeroes MainFrame at the key');

  assert.equal(waitKey(s.snapshot(), 'down'), 'dialogue:swallow');
  assert.equal(host.rop3AdvanceDialogueTap(), 'none', 'a second OK sees textId -1 and does not interpret');
  assert.deepEqual(selectKeys, [], 'DOWN/OK before the next frame never reach the choice');
  assert.throws(() => s.beginSelectConfirm(0), /not waiting for selection/);
  assert.equal(s.select, null);
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0);

  s.tick(50);
  assert.equal(s.wait, 'select', 'EventMgr_tickEvent @0x4bf6c opens op87 on the next frame');
  assert.equal(s.select.closePhase, 0);
  assert.equal(s.select.confirmed, false);
  assert.equal(s.select.selected, s.select.options.length, 'the choice opens on the none cursor');
  assert.equal(s.faces3.bt.e75, 1);
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0, 'row 0 is not committed by the opening frame');
  assert.equal(s._mainFrameCount, 1, 'MainFrame_Process ran once before the dispatch');

  const appSrc = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  const pending = appSrc.indexOf('dialogueClosePending()');
  const dial = appSrc.lastIndexOf("snap.wait === 'dialogue'", pending);
  const sel = appSrc.indexOf("snap.wait === 'select'", pending);
  assert.ok(pending > dial && dial > 0, 'the dialogue frame asks whether the close is still pending');
  assert.ok(sel > pending, 'that check is the dialogue arm, before the held-select arm');
  assert.ok(appSrc.slice(dial, sel).includes('rop3.session.tick(sliceWallMs, rop3PumpLastTs)'),
    'the next scheduled frame ticks the pending close');
});

test('[S14-04] the scheduled frame that resumes the script paints its acquisition popup', async () => {
  const writes = { n: 0 };
  const nop = () => {};
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save: nop, restore: nop, translate: nop, scale: nop, beginPath: nop, fill: nop, stroke: nop, rect: nop,
    roundRect: nop, strokeRect: nop,
    clearRect() { writes.n += 1; }, fillRect() { writes.n += 1; },
    putImageData() { writes.n += 1; }, drawImage() { writes.n += 1; },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    setTransform: nop, resetTransform: nop, clip: nop, moveTo: nop, lineTo: nop, measureText: () => ({ width: 0 }),
  };
  const renderer = {
    ctx,
    async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) }; },
  };
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  const b = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
  const s = b.session;
  const host = createRoP3RepaintHost(b);
  const trace = [];
  for (const name of ['renderRoom', 'paintAcquisition']) {
    const orig = b[name].bind(b);
    b[name] = (...args) => { trace.push(name); return orig(...args); };
  }
  Object.assign(host.context, {
    rop3SliceBusy: false, rop3GameStarted: true, rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null }, rop3Mini: null, rop3PumpLastTs: 1000, rop3SelectFrameNo: 0,
    rop3Host: { saves: {}, audio: { poll: nop }, select: { paint() { trace.push('select.paint'); } } },
    syncRoP3SelectMount: nop, drainRoP3Audio: nop, rop3PublishWorld3Dispatch: nop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: nop, rop3Fx: {}, rop3PaintWaitOverlays: nop,
    rop3Content: {}, getRoP3ItemName: () => null, getKeywordSubect: () => null, getProfileSubect: () => null,
  });
  vm.runInContext(`${functionSource('rop3GameSlice')}\n${functionSource('rop3WaitKeySync')}\n${functionSource('rop3RenderRoomWithBand')}`,
    vm.createContext(host.context));

  const rawMaps = await fetchJson('maps.json');
  const scene1 = rawMaps.scenes.find((x) => x.id === 1);
  const bytes = Buffer.from(scene1.functions.chunks[18].hex, 'hex');
  const ops1 = decodeRoP3FunctionChunk(bytes);
  assert.equal(ops1.find((o) => o.offset === 48).opcode, 56, 'SCR_M_01 F18 op56 text107 at +48');
  assert.deepEqual(Array.from(ops1.find((o) => o.offset === 48).operands), [255, 107]);
  assert.equal(ops1.find((o) => o.offset === 51).opcode, 37, 'the shipped item1 acquisition follows it');
  assert.deepEqual(Array.from(ops1.find((o) => o.offset === 51).operands), [1]);

  s.enterMap(1);
  s.funcQueue = [];
  s.select = null;
  s.dialogue = null;
  s.wait = null;
  s.skipping = false;
  s.execute({ id: 18, pc: 0 }, ops1.find((o) => o.offset === 48));
  s.funcQueue = [{ id: 18, pc: 0, instructions: ops1.filter((o) => o.offset >= 51) }];
  let step = null;
  for (let i = 0; i < 80 && step !== 'close'; i += 1) {
    await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
    if (i > 2) step = host.rop3AdvanceDialogueTap();
  }
  assert.equal(step, 'close');
  trace.length = 0;
  writes.n = 0;
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  await host.context.rop3GameSlice();

  assert.equal(host.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.itemId, 1);
  assert.ok(trace.includes('paintAcquisition'), 'S14-04: first scheduled frame after dialogue close must paint its acquisition popup');
  assert.ok(trace.includes('renderRoom'), 'the popup is lowered onto the room in the same Render');
  assert.ok(writes.n > 0, 'the resumed notice reaches the canvas');
});
