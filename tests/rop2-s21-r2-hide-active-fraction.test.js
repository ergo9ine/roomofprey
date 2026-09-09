/** S21-08 — hiding gameplay folds the active wall-time fraction since the last
 *  frame sample into playtime and the chapter timer before pausing both clocks.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_HideNotify @0x43158 (installed by GameFrame_SetElementFunc
 *     @0x432f4 and MiniGame_SetElementFunc @0x67d40) calls SM_StopSound @0x714f4
 *     (@0x4315c), GameFrame_PlaytimePause(1) @0x42f98 (@0x43164), and tail-calls
 *     GameFrame_TimerPause(1) @0x430c0 (@0x43170).
 *   - GameFrame_PlaytimePause @0x42f98 checks _bPlaytimePause (+0x38) at
 *     @0x42fa4-@0x42fb8; on 0 -> 1 (@0x42fc0-@0x42ff8) it samples
 *     MC_knlCurrentTime @0x79b6c (@0x42fd4) and writes _lPlayTime += now - start.
 *   - GameFrame_TimerPause @0x430c0 checks limit > 0 (@0x430cc-@0x430d8) and
 *     _bTimerPause (+0x28) at @0x430dc-@0x430e4; on 0 -> 1 (@0x430ec-@0x4311c)
 *     it samples MC_knlCurrentTime @0x79b6c (@0x43104) and writes
 *     [GameFrame+0x20] += now - [GameFrame+0x18].
 *   - GameFrame_ShowNotify @0x43138 calls GameFrame_PlaytimePause(0) (@0x43148)
 *     and tail-calls GameFrame_TimerPause(0) (@0x43154), stamping a fresh start
 *     timestamp at resume without charging the hidden interval.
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
import { loadRoP2Scenario, backgroundName, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  KEY as ROP2_MG_KEY,
  POPUP as ROP2_MG_POPUP,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
  createMiniGame,
  stepMiniGame,
  disposeMiniGame,
  applyPointer,
  miniKeyProcClearsLatch,
} from '../src/game/rop2/minigames/index.js';
import { createRoP2KeyLatch, rop2TakeTouchPoint, rop2MiniGameKeyPressed, rop2MiniGameProcessFrame } from '../src/ui/rop2/keylatch.js';
import {
  getRoP2FrameSliceMs,
  setRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';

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
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'assets2/');
const imageDimensions = new Map();
for (const room of scenario.byRoom.values()) {
  const rec = manifest.recordByName.get(backgroundName(room.imageId));
  const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
}
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));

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

const flushMicrotasks = async () => {
  for (let i = 0; i < 16; i += 1) await Promise.resolve();
};

function createGameplayHideHarness({ sceneId = 24, startClock = 90000 } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(sceneId);

  let clock = startClock;
  let menuOpen = false;
  let menuSelectPopup = false;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'rop2PollRoomTimerAfterInput',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'openRoP2NativeMenu',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2FrameOwnerOnce',
    'rop2ResumeInputFrameDone',
    'rop2Pump',
    'rop2OnAppHide',
    'rop2OnAppShow',
  ];
  const decls = extractDeclarations(appSrc, fnNames);

  const rop2 = {
    session,
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    renderRoom: async () => session.snapshot(),
  };

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    JSON,
    Promise,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2Session: {
      minigameCreateCtx: (slot) => session.minigameCreateCtx(slot),
      minigameResolve: (pack) => session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => session[name],
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint,
    rop2MiniGameProcessFrame,
    applyPointer,
    miniKeyProcClearsLatch,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: session.wait,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2PlaytimePaused: false,
    rop2GameplayResumeAt: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: sceneId, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: `${sceneId}:120:120:0:0`,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2MenuLoading: null,
    rop2MenuLoadSeq: 0,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: {
      isOpen: () => menuOpen,
      open: (_tab, opts) => {
        menuOpen = true;
        menuSelectPopup = opts?.selectPopup === true;
      },
      close: () => { menuOpen = false; },
      syncExternal: () => {},
      snapshot: () => ({ overview: true, tab: 0, selectPopup: menuSelectPopup }),
      networkHide: () => {},
      advanceNetManage: () => {},
    },
    rop2Qm: { open: false },
    rop2Host: {
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      saves: { saveProfile: () => {} },
      title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    ROP2_DRAW_BACK: {},
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    ensureRoP2MenuArt: async () => ({}),
    ensureRoP2MiniArt: async () => ({ images: {}, banks: {}, sprites: {}, spriteImages: {}, texts: {}, font: null }),
    renderRoP2MenuFrame: async () => {},
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    rop2EventTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2PublishWaitState: (snap) => { canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle'; },
    paintRoP2MiniFrame: () => {},
    paintRoP2Overlays: () => {},
    abortRoP2Minigame: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => decls.get(n)).join('\n\n'), sandbox);

  return {
    session,
    sandbox,
    keyLatch,
    setClock: (ms) => { clock = ms; },
    getClock: () => clock,
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushMicrotasks();
    },
    hideAt: (ms) => {
      clock = ms;
      sandbox.rop2OnAppHide();
    },
    showAt: async (ms) => {
      clock = ms;
      sandbox.rop2OnAppShow();
      await sandbox.rop2FrameOwnerOnce(ms);
      await flushMicrotasks();
    },
    openMenu: () => sandbox.openRoP2NativeMenu(),
    closeMenu: () => {
      sandbox.rop2Menu.close();
      sandbox.rop2FirstDrawPending = true;
    },
  };
}

test('S21-08 ELF words: GameFrame_HideNotify/ShowNotify fold active fraction via PlaytimePause and TimerPause', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // GameFrame_PlaytimePause @0x42f98
  assert.equal(u32(0x42fb8), 0x0a000004, 'beq #0x42fd0 @0x42fb8 (idempotent when _bPlaytimePause unchanged)');
  assert.equal(u32(0x42fc8), 0xeb00dae7, 'bl MC_knlCurrentTime @0x42fc8 (stamp start on resume)');
  assert.equal(u32(0x42fd4), 0xeb00dae4, 'bl MC_knlCurrentTime @0x42fd4 (sample now on pause)');
  assert.equal(u32(0x42fe8), 0xe0522006, 'subs r2, r2, r6 @0x42fe8 (_lPlayTime - runningStart)');
  assert.equal(u32(0x42ff0), 0xe0922000, 'adds r2, r2, r0 @0x42ff0 (+ now)');
  // GameFrame_TimerPause @0x430c0
  assert.equal(u32(0x430e4), 0x0a000004, 'beq #0x430fc @0x430e4 (idempotent when _bTimerPause unchanged)');
  assert.equal(u32(0x430f4), 0xeb00da9c, 'bl MC_knlCurrentTime @0x430f4 (stamp start on resume)');
  assert.equal(u32(0x43104), 0xeb00da98, 'bl MC_knlCurrentTime @0x43104 (sample now on pause)');
  assert.equal(u32(0x4310c), 0xe0562002, 'subs r2, r6, r2 @0x4310c (accum - runningStart)');
  assert.equal(u32(0x43114), 0xe0922000, 'adds r2, r2, r0 @0x43114 (+ now)');
  // GameFrame_ShowNotify @0x43138 and GameFrame_HideNotify @0x43158
  assert.equal(u32(0x43148), 0xebffff92, 'bl GameFrame_PlaytimePause @0x43148 in ShowNotify');
  assert.equal(u32(0x43154), 0xeaffffd9, 'b GameFrame_TimerPause @0x43154 in ShowNotify');
  assert.equal(u32(0x43164), 0xebffff8b, 'bl GameFrame_PlaytimePause @0x43164 in HideNotify');
  assert.equal(u32(0x43170), 0xeaffffd2, 'b GameFrame_TimerPause @0x43170 in HideNotify');
});

test('S21-08 shipped scene 24: gameplay hide banks active fraction, excludes hidden gap, and honours menu pause', async () => {
  setRoP2FrameSliceMs(50);
  const h = createGameplayHideHarness({ sceneId: 24, startClock: 90000 });

  // Verify shipped SCR_M_24 function 0 offset 121 is op28 [10] (10-minute chapter timer).
  const chunk0 = scenario.byScene.get(24).functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(chunk0.hex, { mapId: 24, chunkId: 0 });
  const op28Site = fn0Ins.find((ins) => ins.offset === 121);
  assert.equal(op28Site?.opcode, 28);
  assert.deepEqual(Array.from(op28Site?.operands ?? []), [10]);

  // Complete shipped scene 24 entry through the real host pump so the final
  // entry callback lands at t = 100000 with op28[10] armed and wait === null.
  let t = 90000;
  await h.pumpAt(t); // arms initial timer deadline at 90050, sample = 90000
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 400) {
    guard += 1;
    if (h.session.wait === 'dialogue') {
      h.session.advanceDialogue();
      continue;
    }
    if (h.session.wait === 'popup') {
      h.session.dismissPopup();
      continue;
    }
    if (h.session.wait === 'select') {
      h.session.respondSelect(0);
      continue;
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.session.wait, null, 'scene 24 entry reached GameFrame idle');
  assert.equal(h.session.game.timer2.limitMs, 600000, 'shipped op28[10] armed 600,000 ms chapter timer');
  assert.equal(h.session.game.timer2.paused, false);
  assert.equal(h.session.game.timer2.elapsedMs, 0);

  // Align one clean idle frame at t = 100000 so rop2FrameLastSample === 100000.
  await h.pumpAt(100000);
  const playAt100000 = h.session.game.playTimeMs;
  const chapAt100000 = h.session.game.timer2.elapsedMs;
  assert.equal(h.sandbox.rop2FrameLastSample, 100000);

  // Hide 25 ms after the last frame sample (t = 100025): both clocks bank +25 ms and pause.
  h.hideAt(100025);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 25, 'hide banks active 25 ms into playtime');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 25, 'hide banks active 25 ms into chapter timer');
  assert.equal(h.session.game.timer2.paused, true, 'GameFrame_HideNotify pauses chapter timer');
  assert.equal(h.sandbox.rop2FrameLastSample, 0, 'hide clears frame sample');

  // Show 1000 ms later (t = 101025): hidden interval adds 0 ms, both clocks unpause at 101025.
  await h.showAt(101025);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 25, 'hidden 1000 ms excluded from idle playtime');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 25, 'hidden 1000 ms excluded from chapter timer');
  assert.equal(h.session.game.timer2.paused, false, 'GameFrame_ShowNotify unpauses chapter timer');

  // Repeated switch before next frame (hide 15 ms after Show at t = 101040): banks +15 ms.
  h.hideAt(101040);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 40, 'second hide before next frame banks 15 ms');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 40, 'second hide before next frame banks 15 ms to chapter');
  await h.showAt(102040);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 40);
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 40);

  // Run one resumed frame (arm at 102040, fire at 102090 -> +50 ms):
  await h.pumpAt(102040);
  await h.pumpAt(102090);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 90);
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 90);

  // Open and close room GameMenu (KeyProc paused both clocks via PlaytimePause(1) + TimerPause(1)),
  // then hide 30 ms later BEFORE the next GameFrame_Process callback lifts the pause:
  // native PlaytimePause(1)/TimerPause(1) are idempotent on already-paused clocks (0 ms added).
  assert.equal(await h.openMenu(), true);
  h.closeMenu();
  h.hideAt(102120);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 90, 'paused gameplay adds 0 ms on hide');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 90, 'paused chapter timer adds 0 ms on hide');
  await h.showAt(103120);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 90);
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 90);
});

test('S21-08 minigame PLAY: GameFrame_HideNotify folds active fraction onto playtime and chapter clocks', async () => {
  setRoP2FrameSliceMs(50);
  const h = createGameplayHideHarness({ sceneId: 5, startClock: 200000 });

  // Drain shipped scene 5 entry, arm chapter timer via op28[10], and enter shipped slot-2 minigame (inspect 8).
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
    guard += 1;
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else h.session.tick(50);
  }
  h.session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [10], offset: 0 });
  assert.equal(h.session.inspect(8), true);
  guard = 0;
  while (h.session.wait !== 'minigame' && guard < 200) {
    guard += 1;
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else h.session.tick(50);
  }
  assert.equal(h.session.wait, 'minigame');

  // Pump loadWhat-6 mount and dismiss INTRO popup to enter PLAY, then run one PLAY frame at 200200.
  await h.pumpAt(200000);
  await h.pumpAt(200050); // mounts rop2Mini
  assert.ok(h.sandbox.rop2Mini, 'minigame mounted');
  rop2MiniGameKeyPressed(h.keyLatch, ROP2_MG_KEY.OK);
  await h.pumpAt(200100); // dismisses INTRO -> PLAY
  await h.pumpAt(200150); // PLAY frame 1 (resume edge unpauses chapter timer)
  await h.pumpAt(200200); // PLAY frame 2 (accrues 50 ms on PLAY)
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY);
  assert.equal(h.session.game.timer2.paused, false);
  assert.equal(h.sandbox.rop2FrameLastSample, 200200);

  const playBeforeHide = h.session.game.playTimeMs;
  const chapBeforeHide = h.session.game.timer2.elapsedMs;

  // Hide 25 ms after last frame sample (t = 200225): folds +25 ms into both clocks and pauses chapter.
  h.hideAt(200225);
  assert.equal(h.session.game.playTimeMs, playBeforeHide + 25, 'minigame hide banks 25 ms into playtime');
  assert.equal(h.session.game.timer2.elapsedMs, chapBeforeHide + 25, 'minigame hide banks 25 ms into chapter timer');
  assert.equal(h.session.game.timer2.paused, true);

  // Show 1000 ms later (t = 201225): hidden interval excluded from playtime and chapter timer.
  await h.showAt(201225);
  assert.equal(h.session.game.playTimeMs, playBeforeHide + 25);
  assert.equal(h.session.game.timer2.elapsedMs, chapBeforeHide + 25);
});

test('S21-08 minigame INTRO first frame: loadWhat-6 callback anchors clock sample so hide adds +25 ms, not +75 ms', async () => {
  // Native libroomofprey2.arm32:
  //  - MiniGame_LoadMiniGame @0x67ce0 calls GameFrame_TimerPause(1) @0x430c0
  //    (@0x67cf4) and LoadFrame_setLoadWhat(6) @0x5b598 (@0x67d18) while leaving
  //    _bPlaytimePause == 0.
  //  - LoadFrame_Process @0x5b6f8 arm 6 (@0x5b73c -> @0x5b760) calls
  //    MiniGame_LoadRes @0x68810 and tail-calls LoadFrame_Finalize @0x5b628,
  //    whose arm 6 (@0x5b6b8) calls MiniGame_SetElementFunc @0x67d40.
  //  - MiniGame_SetElementFunc @0x67d40 loads GOT slot 0x690 (@0x67da8 -> 0x8c3e8
  //    = 0x43158 GameFrame_HideNotify); GameFrame_HideNotify @0x43164 calls
  //    GameFrame_PlaytimePause(1) @0x42fd4-@0x42ff8, folding now - start once.
  //  - In the port, the loadWhat-6 slice (107100) already charges [107050, 107100]
  //    (50 ms) via accruePlayTime, so hiding at 107125 during INTRO before any
  //    PLAY frame must fold only [107100, 107125] = +25 ms (not +75 ms).
  const vaOff = (va) => {
    const phoff = BIN.readUInt32LE(28);
    const phentsize = BIN.readUInt16LE(42);
    const phnum = BIN.readUInt16LE(44);
    for (let i = 0; i < phnum; i += 1) {
      const p = phoff + i * phentsize;
      if (BIN.readUInt32LE(p) === 1) {
        const off = BIN.readUInt32LE(p + 4);
        const vaddr = BIN.readUInt32LE(p + 8);
        const filesz = BIN.readUInt32LE(p + 16);
        if (va >= vaddr && va < vaddr + filesz) return off + (va - vaddr);
      }
    }
    throw new Error(`unmapped VA 0x${va.toString(16)}`);
  };
  const u32 = (va) => BIN.readUInt32LE(vaOff(va));
  assert.equal(u32(0x67cec), 0xe3a00001, 'mov r0, #1 @0x67cec');
  assert.equal(u32(0x67cf4), 0xebff6cf1, 'bl GameFrame_TimerPause @0x67cf4 in MiniGame_LoadMiniGame');
  assert.equal(u32(0x67d00), 0xe3a00006, 'mov r0, #6 @0x67d00');
  assert.equal(u32(0x67d18), 0xebffce1e, 'bl LoadFrame_setLoadWhat @0x67d18 in MiniGame_LoadMiniGame');
  assert.equal(u32(0x5b760), 0xeb00342a, 'bl MiniGame_LoadRes @0x5b760 in LoadFrame_Process');
  assert.equal(u32(0x5b6b8), 0xeb0031a0, 'bl MiniGame_SetElementFunc @0x5b6b8 in LoadFrame_Finalize');
  const gotBase = 0x67d4c + 8 + u32(0x67d98);
  const hideSlot = gotBase + u32(0x67da8);
  assert.equal(u32(hideSlot), 0x43158, 'MiniGame_SetElementFunc GOT slot 0x690 resolves to GameFrame_HideNotify @0x43158');

  setRoP2FrameSliceMs(50);
  const h = createGameplayHideHarness({ sceneId: 5, startClock: 106900 });

  // Drain shipped scene 5 entry to idle and arm chapter timer via op28[10]:
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
    guard += 1;
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else h.session.tick(50);
  }
  h.session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [10], offset: 0 });

  // Arm host pump at 106900 and run one idle callback at 106950:
  await h.pumpAt(106900);
  await h.pumpAt(106950);
  assert.equal(h.session.wait, null);

  // Trigger shipped room 5 inspect(8) (slot-2 minigame) and drive through the
  // real host pump so op20's parse frame lands at 107050 (EventMgr_onFunctions
  // @0x3ec94) and EventMgr_tickEvent @0x3fa6c retires into wait==='minigame'
  // on the next callback at 107100:
  assert.equal(h.session.inspect(8), true);
  let t = 106950;
  guard = 0;
  while (h.session.wait !== 'minigame' && guard < 200) {
    guard += 1;
    if (h.session.wait === 'dialogue') {
      h.session.advanceDialogue();
      continue;
    }
    if (h.session.wait === 'popup') {
      h.session.dismissPopup();
      continue;
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(t, 107100, 'shipped scene-5 inspect(8) retired to wait===minigame at 107100 (after op20 parse frame at 107050)');
  assert.equal(h.sandbox.rop2Mini, null, 'minigame not yet mounted before loadWhat-6 callback');
  assert.equal(h.sandbox.rop2.lastClockSampleAt, 107100);
  assert.equal(h.session.game.timer2.paused, true, 'MiniGame_LoadMiniGame paused chapter timer');

  const playAt107100 = h.session.game.playTimeMs;
  const chapAt107100 = h.session.game.timer2.elapsedMs;

  // 107150: loadWhat-6 callback charges [107100, 107150] (+50 ms) and mounts first INTRO frame:
  await h.pumpAt(107150);
  assert.ok(h.sandbox.rop2Mini, 'loadWhat-6 callback mounted rop2Mini');
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO, 'mounted on first INTRO frame');
  assert.equal(h.sandbox.rop2Mini.slices, 0, 'no MiniGame_Render PLAY slice has run yet');
  const playAt107150 = h.session.game.playTimeMs;
  assert.equal(playAt107150 - playAt107100, 50, 'loadWhat-6 callback charged 50 ms playtime');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt107100, 'chapter timer remained paused on loadWhat-6');

  // 107175: hide 25 ms after first INTRO mount before any subsequent frame:
  h.hideAt(107175);
  assert.equal(
    h.session.game.playTimeMs - playAt107150,
    25,
    'GameFrame_HideNotify folds +25 ms since 107150 loadWhat-6 sample (not +75 ms since 107100)'
  );
  assert.equal(h.session.game.playTimeMs - playAt107100, 75, 'total playtime across [107100, 107175] is 75 ms');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt107100, 'paused chapter timer adds 0 ms on INTRO hide');

  // 108175: show 1000 ms later excludes hidden interval from playtime:
  await h.showAt(108175);
  assert.equal(h.session.game.playTimeMs - playAt107100, 75, 'hidden 1000 ms excluded from minigame INTRO playtime');
});
