/** S02-03: Scripted collection-save acknowledgement event-state cleanup frame
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - QuickSave_KeyPressed @0x53020: for scripted mode 1 in DONE step 1,
 *     writes 4 to eventManager+0x503 and calls EventMgr_OnMsgEvent @0x41f54.
 *   - EventMgr_OnMsgEvent @0x41f54: installs event callbacks, pauses timers,
 *     and clears touch latches.
 *   - EventMgr_Render @0x4bfe4: ticks script @0x4c024, detects +0x503 != 0xff
 *     @0x4c040, and branches to drawGameOver @0x4c270 -> @0x442a8.
 *   - EventMgr_drawGameOver @0x442a8: fills the complete 240x400 LCD black,
 *     then state 4 calls EventMgr_freeGameOver @0x43568 (which resets +0x503
 *     to 0xff) and returns without drawing text or room.
 *   - Dialogue resumes on the following frame.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import {
  SAVE_STEP,
  SAVE_STATE,
} from '../src/ui/rop3/quicksave3.js';
import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import { createRoP3GameOverAdapter } from '../src/ui/rop3/index.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { rop3MapImageDims } from '../src/render/rop3/room.js';
import { rop3OpenTextBox, rop3TextBoxTick, rop3TextBoxDrawPlan } from '../src/render/rop3/textbox.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const BOOT_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');

function extractFromFile(source, name) {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const child of node) stack.push(child);
      continue;
    }
    // Named function expressions too: the production keydown handler is one
    // (document.addEventListener('keydown', function rop3HandleKeyDown …)).
    if ((node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression') && node.id?.name === name) {
      return source.slice(...node.range);
    }
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  throw new assert.AssertionError({ message: `${name} not found in source` });
}

function extract(name) {
  return extractFromFile(SOURCE, name);
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('S02-03: RoP3GameSession implements onMsgEvent(4) setting eventCleanupState to 4 and pausing timers', () => {
  const session = new RoP3GameSession({
    maps: [],
    sprites: [],
    gamePack: { id: 3 },
    clearCount: 0,
  });

  assert.equal(typeof session.onMsgEvent, 'function', 'RoP3GameSession must implement onMsgEvent');
  assert.equal(session.eventCleanupState, 0xff, 'initial eventCleanupState is 0xff');
  assert.equal(session.snapshot().eventCleanupState, 0xff, 'initial snapshot exposes eventCleanupState 0xff');

  session.game.timer2.limitMs = 120000;
  session.pauseRoP3Timers(false);
  session.onMsgEvent(4);

  assert.equal(session.eventCleanupState, 4, 'onMsgEvent(4) sets eventCleanupState to 4');
  assert.equal(session.snapshot().eventCleanupState, 4, 'snapshot exposes eventCleanupState 4');
  assert.equal(session.game.timer2.paused, true, 'onMsgEvent pauses chapter timer');
});

test('S02-03: scripted save acknowledgement in QuickSaveMachine drives session.onMsgEvent(4)', () => {
  const session = new RoP3GameSession({
    maps: [],
    sprites: [],
    gamePack: { id: 3 },
    clearCount: 0,
  });

  const saves = createRoP3SavesAdapter({
    storage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    session,
    publish() {},
  });

  // Request scripted collection save (mode 1)
  const req = saves.requestQuickSave({ mode: 1 });
  assert.equal(req.ok, true);
  assert.equal(saves.saveStep, SAVE_STEP.BUSY); // step 3
  assert.equal(saves.quickSaveState, SAVE_STATE.SCRIPTED);

  // Advance step 3 -> 2
  saves.tick(50);
  assert.equal(saves.saveStep, SAVE_STEP.PROCESS);

  // Advance step 2 -> 1 (DONE)
  saves.tick(50);
  assert.equal(saves.saveStep, SAVE_STEP.DONE);

  // Acknowledge save: any key per QuickSave_KeyPressed @0x53020
  const keyRes = saves.handleKey('OK');
  assert.equal(keyRes.closed, true);
  assert.equal(saves.saveStep, SAVE_STEP.IDLE);
  assert.equal(session.snapshot().eventCleanupState, 4, 'scripted acknowledgement sets session.eventCleanupState to 4');
});

test('S02-03: host game slice renders black cleanup frame and resets eventCleanupState to 0xff', async () => {
  const paintedDialogues = [];
  const roomRenders = [];
  let fills = [];

  const canvas = {
    width: 240,
    height: 400,
    dataset: {},
  };

  const renderer = {
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      fillRect(x, y, w, h) { fills.push({ x, y, w, h, fillStyle: this.fillStyle }); },
    },
  };

  let steppedDialogue = false;
  const session = {
    eventCleanupState: 4,
    snapshot() {
      return {
        wait: 'dialogue',
        dialogue: { rawText: 'test dialogue', mode: 0 },
        eventCleanupState: this.eventCleanupState,
      };
    },
    retireAckedPopup() {},
    dialogueRevealStep() { steppedDialogue = true; },
  };

  const sandbox = vm.createContext({
    canvas,
    renderer,
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3Host: {
      saves: { quickSavePopup: null },
      audio: { poll() {} },
    },
    rop3: {
      session,
      paintQuickSaveBand: async () => {},
    },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    rop3PaintRoomAndDialogue: async (text) => { paintedDialogues.push(text); },
    rop3RenderRoomWithBand: async () => { roomRenders.push(1); },
    publishRoP3VmState() {},
  });

  // Extract and run rop3QuickSaveBandSlice and rop3GameSlice
  vm.runInContext(
    `${extract('rop3QuickSaveBandSlice')}\n`
    + `${extract('rop3GameSlice')}\n`
    + 'globalThis.__qsSlice = rop3QuickSaveBandSlice;\n'
    + 'globalThis.__gameSlice = rop3GameSlice;\n',
    sandbox,
  );

  // 1. Cleanup frame: band slice must NOT repaint room
  sandbox.__qsSlice();
  await tick();
  assert.equal(roomRenders.length, 0, 'rop3QuickSaveBandSlice must not repaint room when eventCleanupState is 4');

  // 2. Cleanup frame: game slice fills LCD black and resets state to 0xff
  await sandbox.__gameSlice(50);
  assert.equal(canvas.dataset.rop3CleanupFrame, '1', 'game slice sets rop3CleanupFrame dataset flag');
  assert.equal(session.eventCleanupState, 0xff, 'game slice resets session.eventCleanupState to 0xff');
  assert.equal(steppedDialogue, true, 'game slice steps dialogue text reveal during cleanup frame');
  assert.equal(paintedDialogues.length, 0, 'dialogue paint suppressed during cleanup frame');
  assert.deepEqual(fills, [{ x: 0, y: 0, w: 240, h: 400, fillStyle: '#000' }], 'cleanup frame fills LCD black');

  // 3. Next frame: dialogue renders normally
  fills = [];
  await sandbox.__gameSlice(50);
  assert.equal(canvas.dataset.rop3CleanupFrame, undefined, 'rop3CleanupFrame dataset flag cleared on next frame');
  assert.equal(paintedDialogues.length, 1, 'dialogue paints on subsequent frame');
});

test('S02-03: boot dialogue reveal progression across cleanup frame matches native (2 -> 3 -> 4 -> 5)', async () => {
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8')));
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const mtDims = (name) => {
    const rec = manifest.records.find((r) => r.name === name);
    const im = manifest.images.find((i) => i.id === rec?.imageIds?.[0]);
    return im ? { w: im.width, h: im.height } : null;
  };
  const imageDimensions = new Map(maps.map((m) => [m.imageId, rop3MapImageDims(m.imageId, mtDims)]));

  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(143);
  s.wait = null;
  s.funcQueue = [];
  s.dialogue = null;

  // Run scene 143 F2 opcode 95 + 55
  const inst95 = s.decodeFunction(s.mapsById.get(143), 2).find((i) => i.offset === 58);
  const inst55 = s.decodeFunction(s.mapsById.get(143), 2).find((i) => i.offset === 60);
  s.execute({ id: 2, pc: 0 }, inst95);
  s.execute({ id: 2, pc: 0 }, inst55);
  assert.equal(s.wait, 'dialogue');

  const text = s.dialogue.rawText;
  const tb = rop3OpenTextBox({ raw: text, op: 55, mode: 3, maxLines: 3, textAuto: false, width: 220 });
  const dialogueBox = { tb, fresh: false, instant: false, textStepped: false, view: null, faceDraws: [] };
  rop3TextBoxTick(tb); // Pre-tick behind DONE band (cursor starts at 2)
  assert.equal(tb.cursor, 2);

  const boot = vm.createContext({
    session: s,
    liveDialogueBox: () => tb,
    dialogueBox,
    evtClock: { n: 1, frames: 1 },
    rop3TextBoxTick,
    rop3FaceTalkerMotion() {},
    rop3FacePause() {},
    rop3FaceDraw: () => [],
    faceMaxFrame: () => 0,
  });
  vm.runInContext(
    `${extractFromFile(BOOT_SOURCE, 'stepDialogueTextReveal')}\n`
    + `${extractFromFile(BOOT_SOURCE, 'tickDialogueReveal')}\n`,
    boot,
  );
  s.dialogueRevealStep = boot.stepDialogueTextReveal;

  s.onMsgEvent(4); // Trigger cleanup state 4
  assert.equal(s.eventCleanupState, 4);

  const fills = [];
  let paintCount = 0;
  let audioPolls = 0;
  const host = vm.createContext({
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3Fx: { landingAnchor: false },
    canvas: { width: 240, height: 400, dataset: {} },
    renderer: { ctx: { fillRect: (...args) => fills.push(args) } },
    rop3: { session: s, stepMainFrame() {} },
    rop3Host: { audio: { poll: () => { audioPolls += 1; } } },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    publishRoP3VmState() {},
    rop3PublishWorld3Dispatch() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    rop3PaintRoomAndDialogue: async () => {
      paintCount += 1;
      boot.tickDialogueReveal();
      rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });
    },
  });
  vm.runInContext(extract('rop3GameSlice'), host);

  // 1. Black cleanup frame: cursor advances 2 -> 3, textStepped consumed (false), fill black, audio poll called
  await host.rop3GameSlice();
  assert.equal(tb.cursor, 3, 'cursor advances 2 -> 3 in cleanup frame');
  assert.equal(dialogueBox.textStepped, false, 'textStepped marker consumed in cleanup frame');
  assert.equal(s.eventCleanupState, 255, 'eventCleanupState reset to 0xff');
  assert.equal(paintCount, 0, 'normal room/dialogue painting suppressed');
  assert.equal(audioPolls, 1, 'universal post-render audio poll executed');
  assert.deepEqual(fills, [[0, 0, 240, 400]]);

  // 2. First following dialogue frame: cursor advances 3 -> 4
  await host.rop3GameSlice();
  assert.equal(tb.cursor, 4, 'cursor advances 3 -> 4 on first dialogue frame');
  assert.equal(paintCount, 1);
  assert.equal(audioPolls, 3); // entry + exit poll

  // 3. Second following dialogue frame: cursor advances 4 -> 5
  await host.rop3GameSlice();
  assert.equal(tb.cursor, 5, 'cursor advances 4 -> 5 on second dialogue frame');
  assert.equal(paintCount, 2);
  assert.equal(audioPolls, 5);
});

test('S02-03: gameover cleanup frame holds the op18 wait and defers teardown/refresh to the next frame', async () => {
  // Native (libroomofprey3.arm32, ARM):
  // - EventMgr_tickMovie gameover arm @0x4a04c-0x4a05c: while em+0x503 != 0xff
  //   the opcode stays BUSY (bne @0x4a058 -> return 1 @0x49f94).
  // - EventMgr_Render @0x4c024 ticks BEFORE the em+0x503 check @0x4c040, which
  //   branches to drawGameOver @0x4c270.
  // - EventMgr_drawGameOver fills black @0x442e4; state 4 takes @0x4435c ->
  //   @0x4453c -> EventMgr_freeGameOver, whose 0xff write @0x43568 lands AFTER
  //   the tick already held the opcode. The HINT tail resumes next frame.
  // Reachability: shipped scene 15 F32 byte 152 op18[0] (bad ending),
  // byte 154 op55[3,129,1] HINT; reached via F9 op89 group 18 row 2 -> C18.
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8')));
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const mtDims = (name) => {
    const rec = manifest.records.find((r) => r.name === name);
    const im = manifest.images.find((i) => i.id === rec?.imageIds?.[0]);
    return im ? { w: im.width, h: im.height } : null;
  };
  const imageDimensions = new Map(maps.map((m) => [m.imageId, rop3MapImageDims(m.imageId, mtDims)]));
  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(15);
  s.wait = null;
  s.funcQueue = [];
  const instructions = s.decodeFunction(s.mapsById.get(15), 32);
  const at = instructions.findIndex((x) => x.opcode === 18);
  assert.ok(at >= 0, 'shipped scene 15 F32 holds an op18');
  assert.equal(instructions[at].offset, 152);
  assert.equal(instructions[at].operands[0], 0);
  assert.equal(instructions[at + 1].opcode, 55);
  assert.equal(instructions[at + 1].offset, 154);
  assert.deepEqual(
    [instructions[at + 1].operands[0], instructions[at + 1].operands[1], instructions[at + 1].operands[2]],
    [3, 129, 1],
  );
  const entry = { id: 32, pc: at, instructions };
  s.execute(entry, instructions[at]);
  entry.pc = at + 1;
  s.funcQueue = [entry];
  assert.equal(s.wait, 'gameover');
  assert.equal(s.pendingRequest?.type, 'gameover');

  let resolved = 0;
  const noop = () => {};
  const adapter = createRoP3GameOverAdapter({
    session: {
      onMsgEvent: (n) => s.onMsgEvent(n),
      pauseRoP3Timers: (f) => s.pauseRoP3Timers(f),
      gameoverCollectionSave: () => true,
      gameoverFlushEndings: noop,
      gameoverResolve: () => { resolved += 1; return s.resolveGameOver(); },
    },
  });
  adapter.mount({ endingId: s.pendingRequest.id });
  for (let i = 0; i < 120 && !adapter.status().saveDone; i += 1) adapter.tick(50);
  assert.equal(adapter.status().saveDone, true, 'collection modal reaches DONE');
  assert.equal(adapter.handleKey('OK'), 'accepted');
  assert.equal(s.wait, 'gameover');
  assert.equal(s.eventCleanupState, 4);
  assert.equal(adapter.status().state, 4);

  // The production paint path, not a counter: the frame-2 defect hid behind
  // a refresh stub (room/HUD without the HINT paint). All four host
  // functions below are extracted from src/app.js and executed together.
  const calls = [];
  const fills = [];
  let audioPolls = 0;
  const canvas = { width: 240, height: 400, dataset: {} };
  const host = vm.createContext({
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3DialogueBlinkFrame: 0,
    rop3WaitFrameRepainted: false,
    rop3Fx: { landingAnchor: false },
    canvas,
    renderer: {
      ctx: {
        globalAlpha: 1,
        fillStyle: '',
        fillRect(...args) { fills.push({ args, fillStyle: this.fillStyle }); calls.push({ kind: 'black' }); },
      },
    },
    rop3: {
      session: s,
      stepMainFrame() {},
      syncSceneFromVm() {},
      renderRoom: async (opts) => { calls.push({ kind: 'room', wait: s.wait, opts }); return {}; },
      paintDialogue: (text, opts) => { calls.push({ kind: 'dialogue', text, opts }); return {}; },
      paintEventTop() {},
    },
    rop3Host: {
      audio: { poll: () => { audioPolls += 1; calls.push({ kind: 'audio' }); } },
      gameover: adapter,
      saves: { quickSavePopup: null },
    },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    publishRoP3VmState() {},
    publishRoP3RoomStats() {},
    rop3PublishWorld3Dispatch() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    rop3ResetWorldNav() {},
    ensureRoP3GameOverMount() {},
    paintRoP3HudBandFromLoop: async () => { calls.push({ kind: 'hud' }); },
  });
  for (const name of ['rop3GameSlice', 'refreshRoP3RoomAfterTerminal', 'rop3RenderRoomWithBand', 'rop3PaintRoomAndDialogue']) {
    vm.runInContext(extract(name), host);
  }

  // 1. Cleanup frame: the op18 wait holds, no teardown/resolve/refresh runs,
  //    the LCD fills black, input retires and the post-render poll still runs.
  //    Native: EventMgr_Render @0x4c024 ticks (BUSY, opcode held), the em+0x503
  //    check @0x4c040 branches to drawGameOver @0x4c270: black fill @0x442e4,
  //    then state 4 frees (0xff write @0x43568) DURING the same draw.
  await host.rop3GameSlice();
  assert.equal(s.wait, 'gameover', 'cleanup frame keeps the gameover wait (tickMovie @0x4a058 BUSY)');
  assert.equal(s.pendingRequest?.type, 'gameover');
  assert.equal(s.dialogue, null, 'HINT input is not exposed a frame early');
  assert.equal(s.eventCleanupState, 0xff, 'freeGameOver 0xff write @0x43568');
  assert.equal(adapter.status().inputRetired, true, 'the black cleanup draw retires terminal input (native 0xff owns KeyPressed @0x49670)');
  assert.equal(resolved, 0, 'teardown/resolve deferred to the next frame');
  assert.deepEqual(calls.map((c) => c.kind), ['black', 'audio'], 'cleanup frame paints black, then the post-render poll');
  assert.deepEqual(fills, [{ args: [0, 0, 240, 400], fillStyle: '#000' }], 'cleanup frame fills LCD black (@0x442e4)');
  assert.equal(audioPolls, 1, 'universal post-render audio poll executed');
  assert.equal(canvas.dataset.rop3CleanupFrame, '1');
  assert.equal(canvas.dataset.rop3HostError, undefined);

  // 2. Next frame: the entry poll runs (the byte is 0xff: @0x4bffc beq @0x4c27c),
  //    teardown resolves into the shipped HINT tail (tickMovie release @0x49f70
  //    + tick @0x4bf6c), and the SAME slice paints room + HINT + HUD
  //    (drawText @0x4c284 in that same EventMgr_Render).
  calls.length = 0;
  await host.rop3GameSlice();
  assert.equal(resolved, 1);
  assert.equal(s.wait, 'dialogue', 'HINT tail opens on the frame after the cleanup');
  assert.ok(s.dialogue?.rawText?.length > 0, 'shipped HINT text parks');
  assert.equal(s.dialogue?.opcode, 55);
  assert.equal(s.dialogue?.textId, 129);
  assert.equal(s.eventCleanupState, 0xff);
  assert.equal(fills.length, 1, 'only the cleanup frame fills black');
  assert.equal(audioPolls, 3, 'two universal post-render polls plus the frame-2 entry poll');
  assert.deepEqual(
    calls.map((c) => c.kind),
    ['audio', 'room', 'dialogue', 'hud', 'audio'],
    'frame 2 runs the entry poll, then paints room + HINT + HUD, then the post-render poll',
  );
  const painted = calls.find((c) => c.kind === 'dialogue');
  assert.equal(painted.text, s.dialogue.rawText, 'the painted box is the resolved HINT');
  assert.equal(painted.opts?.opcode, 55);
  assert.equal(canvas.dataset.rop3HostError, undefined);
});

test("S02-03: '#' between the black cleanup frame and the next event frame arms skip through the production key handler", async () => {
  // Native (libroomofprey3.arm32, ARM):
  // - EventMgr_freeGameOver writes em+0x503 = 0xff DURING the black cleanup
  //   draw (@0x43568), while em+8 still holds opcode 18 until the next
  //   frame's tickMovie release (@0x49f70).
  // - EventMgr_KeyPressed @0x49670 admits input once the byte is 0xff; with
  //   no select or notice popup, '#' (0x23) takes @0x49740-@0x49778 and
  //   stores skip = 1 at @0x49774. Any other key is swallowed inert.
  // Reachability: shipped scene 15 F32 bad ending (F9 op89 group 18 row 2 ->
  // C18 -> F32 byte 152 op18[0]); press '#' after the collection DONE ack's
  // black frame, before the following event frame.
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8')));
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const mtDims = (name) => {
    const rec = manifest.records.find((r) => r.name === name);
    const im = manifest.images.find((i) => i.id === rec?.imageIds?.[0]);
    return im ? { w: im.width, h: im.height } : null;
  };
  const imageDimensions = new Map(maps.map((m) => [m.imageId, rop3MapImageDims(m.imageId, mtDims)]));
  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(15);
  s.wait = null;
  s.funcQueue = [];
  const instructions = s.decodeFunction(s.mapsById.get(15), 32);
  const at = instructions.findIndex((x) => x.opcode === 18);
  assert.equal(instructions[at].offset, 152);
  assert.equal(instructions[at + 1].opcode, 55);
  assert.deepEqual(
    [instructions[at + 1].operands[0], instructions[at + 1].operands[1], instructions[at + 1].operands[2]],
    [3, 129, 1],
  );
  const entry = { id: 32, pc: at, instructions };
  s.execute(entry, instructions[at]);
  entry.pc = at + 1;
  s.funcQueue = [entry];

  const noop = () => {};
  const adapter = createRoP3GameOverAdapter({
    session: {
      onMsgEvent: (n) => s.onMsgEvent(n),
      pauseRoP3Timers: (f) => s.pauseRoP3Timers(f),
      gameoverCollectionSave: () => true,
      gameoverFlushEndings: noop,
      gameoverResolve: () => s.resolveGameOver(),
    },
  });
  adapter.mount({ endingId: s.pendingRequest.id });
  for (let i = 0; i < 120 && !adapter.status().saveDone; i += 1) adapter.tick(50);
  assert.equal(adapter.handleKey('OK'), 'accepted');
  assert.equal(s.eventCleanupState, 4);
  assert.equal(adapter.status().inputRetired, false, 'input still owned before the black frame');

  const calls = [];
  const canvas = { width: 240, height: 400, dataset: {} };
  const host = vm.createContext({
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3DialogueBlinkFrame: 0,
    rop3WaitFrameRepainted: false,
    rop3Fx: { landingAnchor: false },
    rop3SkipTaps: 0,
    gate: { isCurrent: () => true },
    token: {},
    rop3InputLive: () => true,
    isEditableKeyTarget: () => false,
    canvas,
    renderer: { ctx: { fillRect: (...args) => calls.push({ kind: 'black', args }) } },
    rop3: {
      session: s,
      stepMainFrame() {},
      syncSceneFromVm() {},
      renderRoom: async () => { calls.push({ kind: 'room' }); return {}; },
      paintDialogue: (text, opts) => { calls.push({ kind: 'dialogue', text, opts }); return {}; },
      paintEventTop() {},
    },
    rop3Host: {
      audio: {
        poll: () => { calls.push({ kind: 'audio' }); },
        noteGesture() {},
      },
      gameover: adapter,
      saves: { quickSavePopup: null },
    },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    publishRoP3VmState() {},
    publishRoP3RoomStats() {},
    rop3PublishWorld3Dispatch() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    rop3ResetWorldNav() {},
    ensureRoP3GameOverMount() {},
    paintRoP3HudBandFromLoop: async () => { calls.push({ kind: 'hud' }); },
  });
  for (const name of ['rop3GameSlice', 'refreshRoP3RoomAfterTerminal', 'rop3RenderRoomWithBand', 'rop3PaintRoomAndDialogue', 'rop3SkipEntryAllows']) {
    vm.runInContext(extract(name), host);
  }

  // 1. Black cleanup frame retires terminal input while the op18 wait holds.
  await host.rop3GameSlice();
  assert.equal(s.wait, 'gameover');
  assert.equal(s.eventCleanupState, 0xff);
  assert.equal(adapter.status().inputRetired, true, 'freeGameOver 0xff write (@0x43568) retires input during the black draw');

  // 2. Between frames the PRODUCTION keydown handler diverts '#' to the skip
  //    arm instead of the state-4 adapter.
  vm.runInContext(`${extract('rop3HandleKeyDown')}\nglobalThis.__kd = rop3HandleKeyDown;`, host);
  const keyEvent = (key) => {
    const ev = {
      key,
      target: null,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() { ev.defaultPrevented = true; },
      stopPropagation() { ev.propagationStopped = true; },
    };
    host.__kd(ev);
    return ev;
  };
  const hash = keyEvent('#');
  assert.equal(hash.defaultPrevented, true, "'#' is consumed");
  assert.equal(s.snapshot().skipping, true, "'#' arms skip while opcode 18 is still held (native @0x49774)");
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:#:skip:0x23');
  const hashAgain = keyEvent('#');
  assert.equal(hashAgain.defaultPrevented, true, 'a second "#" stays consumed (native: skip set -> return @0x49664)');
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:#:inert');
  const other = keyEvent('a');
  assert.equal(other.defaultPrevented, true, 'other keys still land on the (inert) terminal owner, like the native swallow');
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:a:inert');
  assert.equal(s.snapshot().skipping, true);
  assert.equal(s.wait, 'gameover', 'input never advances the held wait');

  // 3. Next frame: the continuation resolves (the pump fast-forwards past the
  //    HINT under skip — pre-existing movieSkip) while Render draws nothing
  //    (@0x4c034 returns after tickEvent while skip holds).
  calls.length = 0;
  await host.rop3GameSlice();
  assert.equal(s.snapshot().skipping, true);
  assert.notEqual(s.wait, 'gameover', 'the next event frame releases the held opcode');
  assert.deepEqual(calls.map((c) => c.kind), ['audio', 'audio'], 'entry + post-render polls, no draw while skip holds');
  assert.equal(calls.filter((c) => c.kind === 'dialogue').length, 0, 'the HINT never paints under skip');
  assert.equal(canvas.dataset.rop3HostError, undefined);
});

test('S02-03: delay wait in cleanup frame decrements delayTicks and executes post-render audio poll', async () => {
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8')));
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const mtDims = (name) => {
    const rec = manifest.records.find((r) => r.name === name);
    const im = manifest.images.find((i) => i.id === rec?.imageIds?.[0]);
    return im ? { w: im.width, h: im.height } : null;
  };
  const imageDimensions = new Map(maps.map((m) => [m.imageId, rop3MapImageDims(m.imageId, mtDims)]));
  const delaySession = new RoP3GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0 });
  delaySession.enterMap(142);
  delaySession.wait = null;
  delaySession.funcQueue = [];

  // Run scene 142 F2 opcode 95 + opcode 13[20]
  const inst95 = delaySession.decodeFunction(delaySession.mapsById.get(142), 2).find((i) => i.offset === 139);
  const inst13 = delaySession.decodeFunction(delaySession.mapsById.get(142), 2).find((i) => i.offset === 141);
  delaySession.execute({ id: 2, pc: 0 }, inst95);
  delaySession.execute({ id: 2, pc: 0 }, inst13);
  delaySession.tick(50);
  delaySession.tick(50);

  const delayBefore = delaySession.snapshot();
  assert.equal(delayBefore.wait, 'delay');
  assert.equal(delayBefore.delayTicks, 18);

  delaySession.onMsgEvent(4);
  assert.equal(delaySession.eventCleanupState, 4);

  const fills = [];
  let audioPolls = 0;
  let roomPaints = 0;
  const host = vm.createContext({
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3Fx: { landingAnchor: false },
    canvas: { width: 240, height: 400, dataset: {} },
    renderer: { ctx: { fillRect: (...args) => fills.push(args) } },
    rop3: { session: delaySession, stepMainFrame() {} },
    rop3Host: { audio: { poll: () => { audioPolls += 1; } } },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    publishRoP3VmState() {},
    rop3PublishWorld3Dispatch() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    rop3RenderRoomWithBand: async () => { roomPaints += 1; },
  });
  vm.runInContext(extract('rop3GameSlice'), host);

  await host.rop3GameSlice();
  const delayAfter = delaySession.snapshot();
  assert.equal(delayAfter.delayTicks, 17, 'delayTicks must decrement 18 -> 17 (EventMgr_tickMovie @0x4a08c-0x4a09c)');
  assert.equal(delayAfter.eventCleanupState, 255, 'cleanup state reset to 255');
  assert.equal(roomPaints, 0, 'room paint suppressed during cleanup frame');
  assert.equal(audioPolls, 1, 'universal post-render audio poll executed');
  assert.deepEqual(fills, [[0, 0, 240, 400]], 'black cleanup fill performed');
});
