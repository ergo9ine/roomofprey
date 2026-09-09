/** S14-03: '#' on a battle line draws the final face before the choice.
 *
 * EventMgr_KeyPressed @0x49760 tests +0x74 and @0x49864 calls
 * EventMgr_initBattleTextBox @0x48b10 before the skip store @0x49774.
 * initBattleTextBox @0x48b34 stores textId -1 and @0x48b54-@0x48b5c zeroes
 * MainFrame, and it leaves +0x9c alone. movieSkip opcodes 44/45 @0x49b6c
 * call EventMgr_drawText @0x48874 (not initTextBox @0x49b78). The next
 * MainFrame_Process is 1, so that draw is action 4 cell 1 and the choice
 * draw (EventMgr_drawBattleSelect @0x4949c) is action 5 cell 2, leaving
 * cell 3. The harness drives setSkipEvent, tick and paintBattleFrame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { rop3BattleSolo } from '../src/render/rop3/battle.js';
import { decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';
import { functionSource } from './helpers/rop3-s18-host.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PRIOR = 'AB';
const LINE = 'CD';
const PRIOR_PAINT = { mode: 0, opcode: 49, battleFace: false };
const BATTLE_PAINT = { mode: 10, opcode: 45, battleFace: true };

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

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

test('[S14-03] fast-forward draws the battle face once, then the choice advances it', async () => {
  const b = await boot();
  const s = b.session;
  s.funcQueue = [];
  s.select = null;
  s.skipping = false;
  s.wait = 'dialogue';
  s.dialogue = { rawText: PRIOR, opcode: 49, mode: 0, battleFace: false, textId: 42 };
  b.paintDialogue(PRIOR, PRIOR_PAINT);
  b.paintDialogue(PRIOR, PRIOR_PAINT);
  await b.renderRoom({ animate: true });

  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  assert.equal(s.faces3.loaded[1], true);
  assert.equal(s.faces3.cell[1], 0);
  assert.equal(s.faces3.slots[2], 4, 'talking action');
  assert.equal(s.faces3.slots[1], 5, 'resting action');

  const op87 = decodeRoP3FunctionChunk(Uint8Array.from([0x57, 0x14, 0x2c, 0x2d, 0x2e, 0x09]));
  s.funcQueue = [{ id: 5, pc: 0, instructions: op87 }];
  s.wait = 'dialogue';
  s.dialogue = { rawText: LINE, opcode: 45, mode: 10, battleFace: true, textId: 43 };
  s.skipping = false;
  b.paintDialogue(LINE, BATTLE_PAINT);
  assert.equal(s.faces3.cell[1], 1, 'the first painted battle frame leaves the speaker on cell 1');
  await b.renderRoom({ animate: true });
  assert.equal(s.faces3.cell[1], 1, 'the room paint between frames does not step the face');

  s.setSkipEvent(true);
  assert.equal(s.dialogue.textId, -1, 'initBattleTextBox @0x48b34 clears the text id at the key');
  assert.equal(s._mainFrameCount, 0, 'initBattleTextBox @0x48b5c zeroes MainFrame at the key');
  assert.equal(s.skipping, true);

  s.tick(50);
  assert.equal(s.wait, 'select', 'opcode 87 opens on this skip frame');
  assert.equal(s.faces3.bt.e75, 1);
  assert.equal(s.faces3.cell[1], 2, 'movieSkip drawText @0x49b6c draws action 4 cell 1 and leaves cell 2');
  assert.equal(s._mainFrameCount, 1, 'that draw sees MainFrame 1');

  await b.renderRoom({ animate: true });
  b.paintBattleFrame({});
  assert.equal(s.faces3.cell[1], 3, 'the choice draw at frame 1 uses action 5 cell 2 and leaves cell 3');
});

test('[S14-03] the scheduled skip slice paints the movieSkip draw and the opened choice', async () => {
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
  for (const name of ['renderRoom', 'paintDialogue', 'paintBattleFrame']) {
    const orig = b[name].bind(b);
    b[name] = (...args) => { trace.push(name); return orig(...args); };
  }
  Object.assign(host.context, {
    rop3SliceBusy: false, rop3GameStarted: true, rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null }, rop3Mini: null, rop3PumpLastTs: 1000, rop3SelectFrameNo: 0,
    rop3Host: { saves: {}, audio: { poll: nop }, select: { paint() { trace.push('select.paint'); } } },
    syncRoP3SelectMount: nop, drainRoP3Audio: nop, rop3PublishWorld3Dispatch: nop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: nop, rop3Fx: {}, rop3PaintWaitOverlays: nop,
  });
  vm.runInContext(`${functionSource('rop3GameSlice')}\n${functionSource('rop3WaitKeySync')}\n${functionSource('rop3RenderRoomWithBand')}`,
    vm.createContext(host.context));

  const rawMaps = await fetchJson('maps.json');
  const scene = rawMaps.scenes.find((x) => x.id === 2);
  const ops = decodeRoP3FunctionChunk(Buffer.from(scene.functions.chunks[5].hex, 'hex'));
  assert.equal(ops.find((o) => o.offset === 94).opcode, 45, 'SCR_M_02 F5 text42 is the op45 battle line');
  assert.equal(ops.find((o) => o.offset === 101).opcode, 45, 'the next shipped line is text43');
  assert.equal(ops.find((o) => o.offset === 108).opcode, 87, 'op87 opens the battle choice right after it');
  assert.deepEqual(Array.from(ops.find((o) => o.offset === 108).operands), [20, 44, 45, 46, 9]);

  s.enterMap(2);
  s.funcQueue = [];
  s.select = null;
  s.dialogue = null;
  s.wait = null;
  s.skipping = false;
  for (const off of [66, 73, 80, 87, 94]) {
    s.execute({ id: 5, pc: 0 }, ops.find((o) => o.offset === off));
    for (let i = 0; i < 80 && s.wait === 'dialogue'; i += 1) {
      await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
      if (i > 2 && b.completeDialogueReveal() === 'close') s.advanceDialogue();
    }
  }
  s.execute({ id: 5, pc: 0 }, ops.find((o) => o.offset === 101));
  s.funcQueue = [{ id: 5, pc: 0, instructions: ops.filter((o) => o.offset >= 108) }];
  await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.textId, 43);

  const skipPaints = [];
  const origSkipPaint = s.paintBattleMovieSkip;
  s.paintBattleMovieSkip = (...args) => {
    const audit = origSkipPaint?.(...args);
    skipPaints.push(audit);
    return audit;
  };
  s.setSkipEvent(true);
  assert.equal(s.skipping, true);
  trace.length = 0;
  writes.n = 0;
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  await host.context.rop3GameSlice();

  assert.equal(host.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, 'select', 'op87 still opens on the skip frame');
  assert.equal(s.skipping, false);
  assert.ok(trace.includes('paintBattleFrame'), 'S14-03: the skip frame must paint the newly opened battle choice');
  assert.ok(writes.n > 0, 'the skip frame writes the canvas');
  assert.equal(s.faces3.cell[1], 3, 'movieSkip drawText @0x49b6c (cell 1) and drawBattleSelect @0x4c368 (cell 2) both run');
  assert.equal(s._mainFrameCount, 1, 'one clock advance: MainFrame_Process runs once before both draws');
  assert.equal(skipPaints.length, 1, 'the slice consumes the movieSkip draw at its native point');
  assert.ok(skipPaints[0]?.drawn > 0, 'the movieSkip drawText face reaches the canvas');
});

/** Production-slice harness for the shipped skip edge cases below: the real
 *  boot session plus the extracted rop3GameSlice, with canvas writes counted
 *  and the room/battle paint entry points traced. */
async function sliceHarness() {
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
  for (const name of ['renderRoom', 'paintDialogue', 'paintBattleFrame', 'paintAcquisition']) {
    const orig = b[name].bind(b);
    b[name] = (...args) => { trace.push(name); return orig(...args); };
  }
  Object.assign(host.context, {
    rop3SliceBusy: false, rop3GameStarted: true, rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null }, rop3Mini: null, rop3PumpLastTs: 1000, rop3SelectFrameNo: 0,
    rop3Host: { saves: {}, audio: { poll: nop }, select: { paint() { trace.push('select.paint'); } } },
    syncRoP3SelectMount: nop, drainRoP3Audio: nop, rop3PublishWorld3Dispatch: nop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: nop, rop3Fx: {}, rop3PaintWaitOverlays: nop,
  });
  vm.runInContext(`${functionSource('rop3GameSlice')}\n${functionSource('rop3WaitKeySync')}\n${functionSource('rop3RenderRoomWithBand')}`,
    vm.createContext(host.context));
  return { b, s, host, trace, writes };
}

/** [S14-03] A battle skip immediately before battleEnd paints the
 *  still-loaded face.
 *
 *  Native: EventMgr_movieSkip opcodes 44/45 @0x49b6c bl EventMgr_drawText
 *  @0x48874 INSIDE tickEvent, before the pump continues; drawBattleFace
 *  @0x47b88 runs while the face is still loaded. The following op46
 *  battleEnd @0x48a78 releases the faces (@0x48a80) and frees the battle
 *  art (@0x48a90), then clears +0x75/+0x74. A deferred paint replays the
 *  recorded call list after that release and drops the face sprite.
 *  Shipped case: SCR_M_02 F51 text241 at +70, followed by op46 at +77. */
test('[S14-03] a battle skip before battleEnd paints the still-loaded face', async () => {
  const { s, host, writes } = await sliceHarness();
  const rawMaps = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/maps.json'), 'utf8'));
  const scene = rawMaps.scenes.find((x) => x.id === 2);
  const ops = decodeRoP3FunctionChunk(Buffer.from(scene.functions.chunks[51].hex, 'hex'));
  const target = ops.find((o) => o.offset === 70);
  assert.equal(target.opcode, 45, 'SCR_M_02 F51 text241 is the op45 battle line');
  assert.deepEqual(Array.from(target.operands), [0, 1, 0, 0, 1, 241]);
  assert.equal(ops.find((o) => o.offset === 77).opcode, 46, 'op46 battleEnd follows immediately');

  s.enterMap(2);
  s.funcQueue = [];
  s.select = null;
  s.dialogue = null;
  s.wait = null;
  s.skipping = false;
  for (const op of ops.filter((o) => o.offset < 70 && [44, 45, 47].includes(o.opcode))) {
    s.execute({ id: 51, pc: 0 }, op);
    if (s.wait === 'dialogue') await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  }
  s.execute({ id: 51, pc: 0 }, target);
  s.funcQueue = [{ id: 51, pc: 0, instructions: ops.filter((o) => o.offset > 70) }];
  await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.faces3.loaded[1], true, 'the warmed battle line has its face loaded');

  const skipPaints = [];
  const origSkipPaint = s.paintBattleMovieSkip;
  s.paintBattleMovieSkip = (...args) => {
    const audit = origSkipPaint?.(...args);
    skipPaints.push(audit);
    return audit;
  };
  s.setSkipEvent(true);
  assert.equal(s.skipping, true);
  writes.n = 0;
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  await host.context.rop3GameSlice();

  assert.equal(host.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, 'yield', 'the skip drain stops at a hard yield with skip still held');
  assert.equal(s.skipping, true, 'EventMgr_Render @0x4c034 holds the movieSkip frame');
  assert.equal(s.faces3.loaded[1], false, 'op46 battleEnd @0x48a80 released the face after the draw');
  assert.equal(skipPaints.length, 1, 'the slice consumes the movieSkip draw once');
  assert.ok(skipPaints[0]?.drawn > 0, 'S14-03: movieSkip must paint the loaded face before the following battleEnd releases it');
  assert.deepEqual(skipPaints[0]?.missing ?? null, [], 'no recorded face is dropped as unloaded');
  assert.ok(writes.n > 0, 'the skip frame writes the canvas');
});

/** [S14-03] A skip that exhausts the event draws nothing on that frame.
 *
 *  Native: the completed EventMgr_tick returns 0, so EventMgr_Render
 *  @0x4c024 sees cmp r0,#0 @0x4c028 and beq @0x4c02c returns before the
 *  clear, Map_drawMap, text and overlays — the framebuffer is kept for
 *  this timer frame. This completion gate is separate from the op24
 *  lastFrameNoDraw gate. Shipped case: SCR_M_01 F19 text109 at +3 (the
 *  last bed-reinspection line) ends the function. */
test('[S14-03] a skip that exhausts the event draws nothing on that frame', async () => {
  const { s, host, trace, writes } = await sliceHarness();
  const rawMaps = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/maps.json'), 'utf8'));
  const scene = rawMaps.scenes.find((x) => x.id === 1);
  const ops = decodeRoP3FunctionChunk(Buffer.from(scene.functions.chunks[19].hex, 'hex'));
  assert.equal(ops.length, 2, 'SCR_M_01 F19 is two op56 lines');
  const target = ops.find((o) => o.offset === 3);
  assert.equal(target.opcode, 56, 'the final bed-reinspection line');
  assert.deepEqual(Array.from(target.operands), [255, 109]);

  s.enterMap(1);
  s.funcQueue = [];
  s.select = null;
  s.dialogue = null;
  s.wait = null;
  s.skipping = false;
  s.execute({ id: 19, pc: 0 }, target);
  s.funcQueue = [{ id: 19, pc: 0, instructions: ops.filter((o) => o.offset > 3) }];
  await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  assert.equal(s.wait, 'dialogue');

  s.setSkipEvent(true);
  assert.equal(s.skipping, true);
  trace.length = 0;
  writes.n = 0;
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  await host.context.rop3GameSlice();

  assert.equal(host.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, null, 'the skip drain ends the event');
  assert.equal(s.funcQueue.length, 0);
  assert.equal(s._frameWasEvent, true);
  assert.equal(s.lastFrameNoDraw, false, 'this is the completion gate, not the op24 gate');
  assert.equal(s._eventRendersFrame(), false);
  assert.deepEqual(trace, [], 'S14-03: the completed-event skip frame must preserve the framebuffer (no room repaint)');
  assert.equal(writes.n, 0, 'S14-03: the completed-event skip frame must preserve the framebuffer (no room repaint)');
});
