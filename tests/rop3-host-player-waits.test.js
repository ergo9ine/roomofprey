/** [P3-C20] production host slices with the real VM.
 *
 *  Executes exact AST slices of `src/app.js`'s `rop3GameSlice` (the one rAF
 *  pump's per-frame body) against a real `RoP3GameSession` on synthetic one-
 *  chunk maps. Every rule is pinned to `.analysis/rop3/native/guest3.arm32`:
 *
 *   - a tap text box is BUSY every frame and only the OK key closes it
 *     (EventMgr_KeyPressed @0x4964c is key-gated; tickMovie @0x49f94);
 *   - a counted box (op48/54/55 dwell != 1) closes itself on the event-frame
 *     clock and ignores OK (tickMovie @0x49f40-@0x49f6c);
 *   - an op53 close-up is held until the OK verb clears [em+0x7c]
 *     (KeyPressed @0x497dc-@0x497f4) and frees on the NEXT frame's close-up
 *     class (tickMovie @0x4a060/@0x4a06c -> @0x4a070).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { rop3CloseUpLive } from '../src/render/rop3/event-closeup.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { loadWorld, newSession } from './fixtures/rop3-routes/lib.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set(['rop3GameSlice', 'applyRoP3RunLanding']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && EXTRACT.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
for (const name of EXTRACT) assert.ok(found.has(name), `missing production function ${name}`);

const noop = () => {};

function session(chunk, strings = ['text']) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: chunk.length / 2, hex: chunk }] },
    strings: { count: strings.length, entries: strings.map((text, id) => ({ id, text })) },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

const marker = (s) => s.effects.filter((e) => e.type === 'sound' && e.a === 7).length; // op92 0x07 marker

/** The exact `rop3GameSlice` host closure with the bindings the design
 *  verified; every missing binding would publish rop3HostError. */
function makeGameSlice(s) {
  const c = {
    rop3: { session: s, syncSceneFromVm: noop },
    canvas: { dataset: {} },
    rop3SliceBusy: false, rop3GameStarted: true,
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: { saves: {}, audio: { handle: noop } },
    rop3Mini: null, rop3Fx: {},
    syncRoP3SelectMount: noop, rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3PublishWorldTouchResult: noop, rop3HudPendingStep: () => 'none',
    rop3WorldNav: null, rop3PublishIdleNav: noop,
    rop3FinishWorldDispatchJournal: noop, publishRoP3VmState: noop, rop3PaintWaitOverlays: noop,
    rop3ResetWorldNav: noop, syncRoP3DialoguePaging: noop,
    rop3ConsumeMainMenuHandoff: () => false, rop3DialoguePaging: { pageIndex: 0 },
    rop3RenderRoomWithBand: async () => { c.paints.push('room'); },
    rop3PaintRoomAndDialogue: async (t) => { c.paints.push(`dlg:${t}`); },
    paints: [],
  };
  vm.runInContext(`${found.get('rop3GameSlice')}\nglobalThis.gameSlice = rop3GameSlice;`,
    vm.createContext(c), { timeout: 10000 });
  c.check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined, `host error: ${c.canvas.dataset.rop3HostError}`);
  };
  return c;
}

async function slice(c, ms = 50) {
  c.rop3RoomWallPendingMs = ms;
  await c.gameSlice();
  await Promise.resolve();
  c.check();
}

/** [P3-C20] the production run-landing seam with a thrower for runToIdle. */
function makeRunLanding(s) {
  const c = {
    canvas: { dataset: {} },
    rop3: { session: s, enterScene: (id) => s.loadMap(id), runToIdle() { throw new Error('[P3-C20] a live run landing must never drain'); } },
    importRoP3RunRecord: noop, rop3RenderRoomWithBand: async () => ({}),
    rop3Fx: {}, rop3ResetWorldNav: noop, rop3Host: { audio: { handle: noop } },
    drainRoP3Audio: noop, // S16-02: the landing drains the landed header/tick before the repaint
    publishRoP3VmState: noop, notify: noop,
  };
  vm.runInContext(`${found.get('applyRoP3RunLanding')}\nglobalThis.applyLanding = applyRoP3RunLanding;`,
    vm.createContext(c), { timeout: 10000 });
  return c;
}

test('[P3-C20] a tap box holds 30 pump slices and publishes no marker', async () => {
  const s = session('38ff005c07'); // op56 [255, 0], then the op92 0x07 marker
  s.enterMap(0);
  assert.equal(s.wait, 'dialogue', 'op56 parks on the text box');
  assert.equal(s.dialogue.dwell, null, 'op56 with operands 255/0 is a tap box (no dwell)');
  const c = makeGameSlice(s);
  for (let i = 0; i < 30; i += 1) await slice(c);
  assert.equal(s.wait, 'dialogue', '30 slices with no input and the box still owns the frame (tickMovie @0x49f94)');
  assert.equal(marker(s), 0, 'the op92 marker never ran: the wait was never advanced');
});

test('[P3-C20] a counted box closes itself after its dwell (the contrast case)', async () => {
  const s = session('3000145c07'); // op48 [0, 20]
  s.enterMap(0);
  assert.equal(s.wait, 'dialogue');
  const c = makeGameSlice(s);
  let n = 0;
  for (; n < 60 && s.wait === 'dialogue'; n += 1) await slice(c);
  assert.equal(n, 20, 'the 20-frame dwell closes the box itself (tickMovie @0x49f40-@0x49f6c)');
  assert.equal(marker(s), 1, 'the chunk resumed past the box');
});

test('[P3-C20] op53 close-up: held 30 slices; after the OK verb the NEXT slice frees and resumes', async () => {
  const s = session('3509015c07'); // op53 [9, 1]
  s.enterMap(0);
  assert.equal(s.wait, 'closeUp');
  const c = makeGameSlice(s);
  for (let i = 0; i < 30; i += 1) await slice(c);
  assert.equal(s.wait, 'closeUp', 'no frame clock releases the hold (tickMovie @0x4a06c)');
  assert.equal(marker(s), 0);
  s.releaseCloseUp(); // the verb the tap/OK leg calls (KeyPressed @0x497f4)
  await slice(c);
  assert.notEqual(s.wait, 'closeUp', 'the released hold frees on the next frame (@0x4a070)');
  assert.equal(marker(s), 1, 'exactly one marker after the release');
});

const gate = (s) => rop3CloseUpLive({
  wait: s.wait, dialogueOpcode: s.dialogue?.opcode ?? null,
  latchedOpcode: s.game?.latchedOpcode ?? -1, skipping: s.skipping === true, load: s.closeUpLoad ?? null,
});

test('[P3-C22] op53 hold: every held slice paints the EventMgr frame', async () => {
  const s = session('3509015c07'); // op53 [9, 1] then the op92 0x07 marker
  s.enterMap(0);
  const c = makeGameSlice(s);
  for (let i = 0; i < 30; i += 1) {
    await slice(c);
    assert.ok(gate(s), `the close-up gate is live after held slice ${i + 1}`);
  }
  assert.equal(c.paints.length, 30, 'every held slice painted');
  assert.deepEqual(c.paints, new Array(30).fill('room'), 'each held slice repaints the room under the close-up');
  s.releaseCloseUp();
  await slice(c);
  assert.equal(c.paints.length, 31);
  assert.equal(gate(s), null, 'the released hold paints no close-up');
});

test('[P3-C22] op53 then op56: the release slice paints the resumed text box', async () => {
  const s = session('35090138ff005c07'); // op53 [9, 1] then op56 [255, 0]
  s.enterMap(0);
  const c = makeGameSlice(s);
  await slice(c);
  s.releaseCloseUp();
  await slice(c);
  assert.equal(s.wait, 'dialogue', 'the resumed script parks on its text box');
  assert.equal(c.paints[c.paints.length - 1], 'dlg:text', 'the release slice paints the resumed dialogue');
});

test('[P3-C22] counted op53 [49,5]: 5 visible frames', async () => {
  const s = session('3531055c07'); // op53 [49, 5] then the marker
  s.enterMap(0);
  assert.ok(gate(s), 'live on the load frame');
  const c = makeGameSlice(s);
  for (let i = 1; i <= 4; i += 1) { await slice(c); assert.ok(gate(s), `live after slice ${i}`); }
  await slice(c);
  assert.equal(gate(s), null, 'null after slice 5');
  // [P3-S21-16] EventMgr_Render @0x4c024-@0x4c02c returns immediately without drawing on event completion
  assert.deepEqual(c.paints, new Array(4).fill('room'), 'completion slice returns before drawing');
  await slice(c); // following frame: GameFrame installed
  assert.deepEqual(c.paints, new Array(5).fill('room'), 'following installed GameFrame paints the room');
  assert.equal(marker(s), 1, 'the marker ran after the counted close-up ended');
});

test('[P3-C20] a continued run parks on its entry text (scene 92), never drained', async () => {
  const s = newSession(loadWorld());
  const c = makeRunLanding(s);
  await c.applyLanding({ run: { mapId: 92 } }, {});
  assert.equal(c.canvas.dataset.rop3SaveError, undefined, `the landing must not call runToIdle (${c.canvas.dataset.rop3SaveError})`);
  assert.equal(JSON.parse(c.canvas.dataset.rop3RunRestored).mapId, 92);
  assert.equal(s.wait, 'yield', 'the entry arms the deferred map frame');
  let n = 0;
  while (n < 60 && s.wait !== 'dialogue') { s.tick(); n += 1; }
  assert.equal(s.wait, 'dialogue', 'the entry parks on its first authored text');
  assert.equal(s.dialogue.textId, 0);
  assert.equal(s.dialogue.opcode, 50, 'op50 entry box');
  assert.equal(s.dialogue.dwell, null, 'tap box carries no dwell');
  assert.equal(s.dialogue.rawText, '그래도 다행이에요.`;못된 놈들이 아니어서.');
  for (let i = 0; i < 30; i += 1) s.tick();
  assert.equal(s.wait, 'dialogue', '30 frames leave the entry box parked (tickMovie @0x49f94)');
  assert.equal(s.dialogue.textId, 0, 'the text did not advance without a key');
});
