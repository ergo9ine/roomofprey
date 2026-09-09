/** [S16-UNREL follow-up] The first battle frame waits for its artwork.
 *
 *  Native rule (libroomofprey3.arm32): EventMgr_battleStart @0x4a0ec creates
 *  the i/MGR_BATTLE bank synchronously (Gbm_CreateGbmData @0x5a7ac via bl
 *  @0x4a118, once — the @0x4a108/@0x4a10c null check skips a resident bank),
 *  so the guest's first battle dialogue frame always paints with resident
 *  art. EventMgr_drawBattleGra @0x468f8 takes the mode-10 arm (beq @0x46928
 *  to @0x46d7c); e79 == 1 selects the double strip and e78 == 0 selects
 *  level 3 (@0x46da0). With the shipped 23x65 child-1 tiles at lcdW 240 the
 *  strip loop emits 22 GM_DrawEffect calls (@0x46c98 and its flipped
 *  counterpart: x = 0,23,...,230 at y = 149 and y = 214). The port therefore
 *  stages the bank at the battle-entry / first-paint boundary
 *  (boot.prepareBattleArt, awaited by the production host painter) before
 *  committing that frame, while boot itself stays narrow (only the resident
 *  s/SPR_CM_EFF + i/MGR_CM_EFF select sprite is awaited there).
 *
 *  Reachability: shipped scene 2, function 5 (opcode 47 battleStart then
 *  opcode 45 [0,1,0,0,1,34], reached via the situation switch the preceding
 *  choice branches set). The prelude below replays that complete shipped
 *  function through the production VM; the paints then run through the
 *  production host function rop3PaintRoomAndDialogue sliced from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';
import { createRoP3RepaintHost, extractRoP3RepaintSource } from './helpers/rop3-s04-host-repaint.js';
import { rop3DialoguePageView, rop3DialogueAdvance } from '../src/game/rop3/boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Replay the complete shipped scene-2 function 5 up to its battle box. */
async function reachShippedBattle() {
  const { boot, renderer } = await bootPack3();
  const s = boot.session;
  s.loadMap(2);
  for (let i = 0; s.busy && i < 100; i++) s.tick(50);
  assert.equal(s.busy, false, 'scene entry settles before the replay');
  const scene = boot.pack3.scenario.byScene.get(2);
  s.funcQueue.push({ id: 5, pc: 0, instructions: s.decodeFunction(scene, 5) });
  s.pump();
  for (let i = 0; i < 2000 && s.dialogue?.opcode !== 45; i++) {
    if (s.wait === 'dialogue') {
      boot.paintDialogue(s.dialogue.rawText, { mode: s.dialogue.mode, opcode: s.dialogue.opcode, frameNo: i });
      s.advanceDialogue();
      s.tick(50);
    } else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.dialogue?.opcode, 45, 'the shipped scene-2 function 5 reaches its battle box');
  assert.deepEqual(
    { e74: s.faces3.bt.e74, e76: s.faces3.bt.e76, e78: s.faces3.bt.e78, e79: s.faces3.bt.e79 },
    { e74: 1, e76: 10, e78: 0, e79: 1 },
    'the shipped box is the mode-10 double-strip level-3 case (22 native tiles)',
  );
  await boot.prepareDialogueFaces();
  return { boot, renderer, s };
}

/** Hold every i/MGR_BATTLE image fetch behind a releasable gate. */
function holdBattleLoads(renderer, boot) {
  const record = boot.pack3.manifest.recordByName.get('i/MGR_BATTLE');
  const sources = new Set(record.imageIds.map((id) => boot.pack3.manifest.imageById.get(id).src));
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const gate = { requested: 0, released: false };
  const originalLoad = renderer.loadImage.bind(renderer);
  renderer.loadImage = async (src, ...rest) => {
    if (sources.has(src)) {
      gate.requested += 1;
      if (!gate.released) await held;
    }
    return originalLoad(src, ...rest);
  };
  return {
    gate,
    release: () => { gate.released = true; release(); },
  };
}

async function waitForRequest(gate) {
  for (let i = 0; i < 50 && gate.requested === 0; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

test('S16-UNREL: a delayed battle load still yields a complete first battle frame', async () => {
  const { boot, renderer, s } = await reachShippedBattle();
  const { gate, release } = holdBattleLoads(renderer, boot);
  const host = createRoP3RepaintHost(boot);
  renderer.ops.length = 0;
  const paint = host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  await waitForRequest(gate);
  assert.ok(gate.requested > 0, 'the first battle frame stages i/MGR_BATTLE (lazy: not boot-preloaded)');
  release();
  await paint;
  const writes = renderer.ops.filter((op) => op[0] === 'putImageData').length;
  assert.equal(writes, 23, 'the first committed battle frame holds the room plus all 22 native strip tiles');
});

test('S16-UNREL: a battle paint retired mid-load commits nothing', async () => {
  const { boot, renderer, s } = await reachShippedBattle();
  const { gate, release } = holdBattleLoads(renderer, boot);
  const host = createRoP3RepaintHost(boot);
  renderer.ops.length = 0;
  const paint = host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  await waitForRequest(gate);
  assert.ok(gate.requested > 0, 'the paint is parked inside the held battle fetch');
  const owner = s.dialogue;
  for (let i = 0; i < 10 && s.dialogue === owner && s.wait === 'dialogue'; i++) {
    s.advanceDialogue();
    s.tick(50);
  }
  assert.ok(s.dialogue !== owner || s.wait !== 'dialogue', 'the box moved on while the fetch was in flight');
  release();
  await paint;
  assert.equal(renderer.ops.length, 0, 'the retired battle frame paints nothing');
});

test('S16-UNREL: outside a battle the staging gate loads nothing', async () => {
  const { boot, renderer } = await bootPack3();
  assert.equal(typeof boot.prepareBattleArt, 'function', 'boot stages battle art at the first-paint boundary');
  const { gate, release } = holdBattleLoads(renderer, boot);
  const ready = await boot.prepareBattleArt();
  release();
  assert.equal(ready, true, 'no battle owns the frame: the painter may proceed');
  assert.equal(gate.requested, 0, 'the narrowed boot barrier stays narrow: no battle fetch outside a battle');
});

/** Slice the production pump + lifecycle callbacks out of src/app.js.
 *
 *  Native rule (libroomofprey3.arm32): MainFrame_HideNotify @0x6e5f4 runs the
 *  active element hide callback (@0x6e620), stops the timer
 *  (MyTimer_unSetTimer @0x7e9cc via bl @0x6e624), marks suspended (@0x6e628 /
 *  @0x6e62c) and tails SM_StopSound @0x8a434 (@0x6e640). A completed
 *  suspension has no pending image continuation that can commit another
 *  frame, so the web staging continuation must respect the live host
 *  boundary too: a battle paint retired by the real rop3OnAppHide commits
 *  no canvas operation and flips no frame flag or draw state. The held box
 *  itself survives for the next visible slice (the art is staged by then).
 */
function extractProductionGameSlice() {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
  const wanted = new Set(['rop3GameSlice', 'rop3OnAppHide']);
  const found = new Map();
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
      found.set(node.id.name, source.slice(...node.range));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true })));
  for (const name of wanted) assert.ok(found.has(name), `missing production function ${name}`);
  return `${extractRoP3RepaintSource(source)}\n${[...found.values()].join('\n')}`;
}

test('S16-UNREL: a battle paint retired by the real app-hide callback commits nothing', async () => {
  const { boot, renderer, s } = await reachShippedBattle();
  const { gate, release } = holdBattleLoads(renderer, boot);
  const noop = () => {};
  const canvas = { dataset: {} };
  const c = {
    rop3: boot, canvas, token: 1, gate: { isCurrent: () => true }, rop3AppHidden: false,
    rop3DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop3DialogueBlinkFrame: 0, rop3WaitFrameRepainted: false,
    rop3DialoguePageView, rop3DialogueAdvance,
    publishRoP3VmState: noop, publishRoP3RoomStats: noop, paintRoP3HudBandFromLoop: async () => {},
    rop3ShellCatalog: () => null, getCharName: () => null,
    rop3SliceBusy: false, rop3GameStarted: true,
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0, rop3PumpLastTs: 50,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: { saves: {}, audio: { poll: noop, suspend: noop }, front: {} },
    rop3Mini: null, rop3Fx: {}, rop3HostBoundary: { flush: noop },
    syncRoP3SelectMount: noop, rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3PublishWorldTouchResult: noop, rop3HudPendingStep: () => 'none', rop3WorldNav: null, rop3PublishIdleNav: noop,
    rop3FinishWorldDispatchJournal: noop, rop3PaintWaitOverlays: noop, rop3ResetWorldNav: noop,
    rop3ConsumeMainMenuHandoff: () => false,
  };
  const context = vm.createContext(c);
  vm.runInContext(`${extractProductionGameSlice()}\nthis.paint = rop3GameSlice; this.hide = rop3OnAppHide;`, context);
  renderer.ops.length = 0;
  const dialogueBefore = s.dialogue;
  let settled = false;
  const paint = context.paint().finally(() => { settled = true; });
  await waitForRequest(gate);
  assert.ok(gate.requested > 0, 'the production slice parks inside the held battle fetch');
  assert.equal(settled, false, 'the slice awaits the first battle paint');
  assert.equal(renderer.ops.length, 0, 'no partial room/face frame while the bank is held');
  context.hide();
  assert.equal(context.rop3AppHidden, true, 'the real production hide callback ran');
  renderer.ops.length = 0;
  release();
  await paint;
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(canvas.dataset.rop3HostError ?? null, null, 'the retired slice raises no host error');
  assert.equal(renderer.ops.length, 0, 'a battle paint retired by the real app-hide callback must commit no canvas operation');
  assert.equal(context.rop3WaitFrameRepainted, false, 'no frame flag flips on the retired paint');
  assert.equal(context.rop3DialogueBlinkFrame, 0, 'no draw-state advance on the retired paint');
  assert.equal(s.wait, 'dialogue', 'the held box survives for the next visible slice');
  assert.equal(s.dialogue, dialogueBefore, 'the live dialogue owner is untouched by the retire');
});

test('S16-UNREL: a host-retired staging resolves false', async () => {
  const { boot, renderer } = await reachShippedBattle();
  const { gate, release } = holdBattleLoads(renderer, boot);
  const staging = boot.prepareBattleArt({ isCurrent: () => false });
  await waitForRequest(gate);
  assert.ok(gate.requested > 0, 'the staging is parked inside the held battle fetch');
  release();
  assert.equal(await staging, false, 'a retired owner must paint nothing');
});
