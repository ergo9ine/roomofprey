/** S21-V03 (round 3) — reproduce the ORIGINAL's lost chapter warning.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Render @0x45850 runs Map_drawMap @0x45858 (which runs
 *     Cursor_drawCursor -> Cursor_doingOkKey) and then, without re-testing the
 *     owner it just installed, GameFrame_drawTimer(0) @0x45880.
 *   - GameFrame_drawTimer @0x45108 also polls a PAUSED clock: @0x45124 picks
 *     the banked remain and still reaches the alarm compare @0x45740..0x45788.
 *     A crossed threshold clears the minute byte (-1 @0x45798), pauses the
 *     timer (@0x4579c), calls EventMgr_checkAndDoEvent(-1, event) @0x457b0,
 *     releases the key (@0x457b8) and clears the event byte (-1 @0x457bc)
 *     REGARDLESS of the dispatch result.
 *   - EventMgr_checkEvent @0x3f7a8 rejects any new condition while the current
 *     script token [em+0x34] is non-zero (@0x3f7d4..@0x3f7dc -> return 0
 *     @0x3f800). A warning that arrives after the same render started a world
 *     event is therefore discarded for good.
 *
 *  The port used to skip this poll whenever the new snapshot was busy, which
 *  silently repaired the original. src/app.js rop2PollRoomTimerAfterInput now
 *  keeps the OLD GameFrame render's timer tail when the dispatch came from the
 *  render tail (rop2RenderOwnedEventPending) and vm-rop2's pollRoomTimer polls
 *  the paused clock on that path. This test runs the shipped SCR_M_126 maze
 *  timer (3 min limit, 1 min / event 5 alarm) and the shipped door-2 dispatch.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}
const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

const FN_NAMES = ['rop2PollRoomTimerAfterInput'];
const DECLS = extractDeclarations(appSrc, FN_NAMES);

function createTimerTailHarness() {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(126);
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2 = {
    session,
    menuLoading: null,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 0,
    chapterClockSampleAt: 0,
  };
  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    Date,
    canvas,
    rop2,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2RenderOwnedEventPending: false,
  };
  vm.createContext(sandbox);
  vm.runInContext(DECLS.get('rop2PollRoomTimerAfterInput'), sandbox);
  const settle = (pick = 1) => {
    for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0); i += 1) {
      if (session.wait === 'dialogue') {
        while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
        session.requestDialogueAdvance(() => true);
      } else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(pick);
      else if (session.wait === 'delay') session.cutDelay();
      session.tick(50);
    }
  };
  return { session, sandbox, canvas, settle };
}

/** Shipped maze state: SCR_M_126 idle, chapter clock at exactly 60000 ms left
 *  (the strict alarm compare does not fire on equality), one 50 ms frame
 *  charged, then the shipped bottom-edge OK (moveEdge(2)). */
function armThresholdFrame(session) {
  while (session.game.timer2.elapsedMs < 120000) session.tick(50, null, { deferPoll: true });
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 60000,
    'the alarm threshold is reached exactly (strict compare waits)');
  session.tick(50, null, { deferPoll: true }); // this callback's GameFrame_Process frame
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 59950);
  const dispatched = session.moveEdge(2); // Cursor_doingOkKey edge path: TimerPause(1) then onMsgMoveEdge
  assert.equal(dispatched, true);
  assert.equal(session.game.timer2.paused, true, 'the world-event dispatch paused the chapter clock');
}

test('S21-V03 ELF words: the old GameFrame render keeps its timer tail and clears a rejected alarm', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // GameFrame_Render @0x45850: Map_drawMap then drawTimer, no owner re-test
  assert.equal(u32(0x45858), 0xeb006612, '0x45858: bl Map_drawMap');
  assert.equal(u32(0x45880), 0xebfffe20, '0x45880: bl GameFrame_drawTimer (@0x45108)');
  // drawTimer paused arm selects the banked remain and still checks the alarm
  assert.equal(u32(0x45124), 0xe5d43028, '0x45124: ldrb r3, [r4, #0x28] (paused flag)');
  assert.equal(u32(0x45744), 0xe15a0005, '0x45744: cmp sl, r5 (mode 0 alarm arm)');
  assert.equal(u32(0x45758), 0xe3720001, '0x45758: cmn r2, #1 (alarm armed?)');
  assert.equal(u32(0x45798), 0xe5c35000, '0x45798: strb r5, [r3] (minute byte := -1)');
  assert.equal(u32(0x457b0), 0xebffe860, '0x457b0: bl EventMgr_checkAndDoEvent');
  assert.equal(u32(0x457b8), 0xebfffe2a, '0x457b8: bl GameFrame_KeyReleased (-5)');
  assert.equal(u32(0x457bc), 0xe5c65000, '0x457bc: strb r5, [r6] (event byte := -1)');
  // EventMgr_checkEvent @0x3f7a8 rejects while the current token stands
  assert.equal(u32(0x3f7d4), 0xe5942034, '0x3f7d4: ldr r2, [r4, #0x34] (current script token)');
  assert.equal(u32(0x3f7dc), 0x1a000007, '0x3f7dc: bne -> return 0 (reject)');
  assert.equal(u32(0x3f800), 0xe3a00000, '0x3f800: mov r0, #0 (rejected)');
});

test('S21-V03: the render-tail warning is consumed by the old GameFrame timer tail and lost', () => {
  const h = createTimerTailHarness();
  h.settle(0);
  assert.equal(h.session.wait, null, 'shipped entry settles to idle');
  const effectsBefore = h.session.effects.length;

  armThresholdFrame(h.session);

  // This callback's GameFrame_Render is still the one that started the event:
  // rop2RunWorldOkDone marks the render-tail dispatch before it runs.
  h.sandbox.rop2RenderOwnedEventPending = true;
  const polled = h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot());
  assert.equal(polled, true, 'the old render timer tail still polled (GameFrame_drawTimer @0x45880)');

  const t = h.session.game.timer2;
  assert.equal(t.tickAlarmMinutes, -1, 'the crossed minute byte was cleared (@0x45798)');
  assert.equal(t.tickAlarmEventId, -1, 'the event byte was cleared (@0x457bc)');
  assert.equal(t.paused, true, 'the alarm footer pauses the clock (@0x4579c)');
  const alarmEffects = h.session.effects.slice(effectsBefore).filter((e) => e.type === 'timerAlarm');
  assert.equal(alarmEffects.length, 1, 'the warning was attempted once in this render');

  // The busy EventMgr token makes checkAndDoEvent reject it (@0x3f7d4..@0x3f7dc):
  // the event is NOT queued; the prompt script keeps running untouched.
  assert.equal(h.session.wait, 'screenFx', 'the render-tail dispatch still owns the frame');

  // Return to the maze through the shipped second option and let idle frames
  // run: the APK has already discarded the warning, so event 5 never starts.
  h.settle(1);
  assert.equal(h.session.mapId, 126, 'the shipped second option stays in the maze');
  for (let i = 0; i < 6; i += 1) h.session.tick(50);
  const late = h.session.effects.slice(effectsBefore).filter((e) => e.type === 'timerAlarm');
  assert.equal(late.length, 1, 'no retained warning fires after the room returns (event 5 stays discarded)');
  assert.equal(h.session.effects.slice(effectsBefore).some((e) => e.type === 'mapReverse' || e.type === 'param1'),
    false, 'the lost warning\'s flashlight script (function 10) never ran');
});

test('S21-V03 / S21-R3-REVIEW-01: paused render tail does not accrue wall time or expire a 50ms remaining timer', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // GameFrame_drawTimer @0x45108 paused arm: uses banked elapsed without MC_knlCurrentTime
  assert.equal(u32(0x45124), 0xe5d43028, '0x45124: ldrb r3, [r4, #0x28] (paused flag)');
  assert.equal(u32(0x45134), 0x0a0001af, '0x45134: beq #0x457f8 (unpaused -> sample wall clock)');
  assert.equal(u32(0x45138), 0xe1c402d0, '0x45138: ldrd r0, r1, [r4, #0x20] (banked elapsed)');
  assert.equal(u32(0x4513c), 0xe1cd05f0, '0x4513c: strd r0, r1, [sp, #0x50] (banked to stack)');
  assert.equal(u32(0x457c0), 0xe5943014, '0x457c0: ldr r3, [r4, #0x14] (limit high)');
  assert.equal(u32(0x45824), 0xe5943010, '0x45824: ldr r3, [r4, #0x10] (limit low)');

  const h = createTimerTailHarness();
  h.settle(0);
  assert.equal(h.session.wait, null, 'shipped entry settles to idle');

  // Run the shipped SCR_M_126 chapter clock down to 50ms remaining
  let guard = 0;
  while ((h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs > 50
    || h.session.wait !== null
    || (h.session.funcQueue?.length ?? 0) > 0) && guard < 10000) {
    guard += 1;
    h.session.tick(50);
  }
  assert.equal(h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs, 50,
    'timer reached exactly 50ms remaining before edge move');
  assert.equal(h.session.wait, null);
  assert.equal(h.session.game.timer2.tickAlarmMinutes, -1, 'one-minute alarm was already consumed');

  // Trigger the bottom edge prompt (moveEdge(2)), which pauses the clock via TimerPause(1)
  const dispatched = h.session.moveEdge(2);
  assert.equal(dispatched, true);
  assert.equal(h.session.game.timer2.paused, true, 'the world dispatch paused the chapter clock');

  // Model a 50ms render clock cost / scheduler gap between the two host Date.now reads
  let wallReads = 0;
  h.sandbox.Date = {
    now: () => {
      wallReads += 1;
      return wallReads === 1 ? 1000000 : 1000050;
    },
  };
  h.sandbox.rop2RenderOwnedEventPending = true;
  const effectsBefore = h.session.effects.length;
  const polled = h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot());

  // Immediate verdict during the render tail:
  // Banked remain (50ms) < limit (180000ms) and no wall elapsed added -> must NOT expire
  assert.equal(polled, false, 'paused render tail did not fire expiry or alarm');
  assert.equal(h.session.game.timer2.loaded, true, 'timer remains loaded');
  assert.equal(h.session.game.timer2.limitMs, 180000, 'timer keeps 180000ms limit');
  assert.equal(h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs, 50, 'timer keeps 50ms remaining');
  assert.equal(h.session.effects.slice(effectsBefore).some((e) => e.type === 'timerExpiry'), false,
    'render tail wall time must not emit timerExpiry effect');

  // Answer prompt with shipped second option (stay in maze), returning to maze idle
  h.settle(1);
  assert.equal(h.session.mapId, 126, 'the shipped second option stays in the maze');
  assert.equal(h.session.wait, null, 'maze returns to idle');
  assert.equal(h.session.game.timer2.loaded, true, 'the maze clock remains armed after prompt resumes');
  assert.equal(h.session.game.timer2.limitMs, 180000, 'the maze clock keeps its limit');

  // The clock resumes in maze idle: tick 0 unpauses it, tick 1 advances the remaining 50ms and expires
  h.session.tick(50);
  assert.equal(h.session.game.timer2.paused, false, 'idle room frame unpauses the timer');
  h.session.tick(50);
  assert.equal(h.session.game.timer2.loaded, false, 'timer expires after resume in idle room');
  assert.equal(h.session.effects.slice(effectsBefore).some((e) => e.type === 'timerExpiry'), true,
    'timerExpiry effect fired after resume in idle room');
});
