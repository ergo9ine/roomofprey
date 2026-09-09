/** S10-03 — Hiding a pending choice banks the visible clock tail before the hide.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_drawSTimer @0x3d484 (0x3d77c..0x3d7e8):
 *     computes remaining = limit(+0x398) + anchor(+0x3a0) - accum(+0x3a8) - now
 *     and elapsed = accum - anchor + now against MC_knlCurrentTime @0x79b6c,
 *     with no frame quantization.
 *   - GameFrame_PlaytimePause @0x42f98 (0x42fd4..0x42ff8):
 *     banks _lPlayTime += MC_knlCurrentTime() - runningStart(+0x30), including
 *     the visible fraction between the last Render and a hide.
 *   - MainFrame_GameHideNotifySM @0x5c01c (0x5c01c..0x5c038):
 *     only checks _bInGame and tail-calls SM_StopSound @0x714f4 without pausing
 *     or re-anchoring STimer, playtime, or an inherited chapter clock.
 *   - MIDASKernelManager::currentTime @0x80a14 (0x80a20..0x80a34):
 *     combines ftime seconds * 1000 + milliseconds.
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
import { createRoP2KeyLatch, rop2TakeTouchPoint, rop2MiniGameProcessFrame } from '../src/ui/rop2/keylatch.js';
import {
  POPUP as ROP2_MG_POPUP,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
  createMiniGame,
  stepMiniGame,
  disposeMiniGame,
  applyPointer,
  miniKeyProcClearsLatch,
} from '../src/game/rop2/minigames/index.js';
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
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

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

function createScene2ChoiceHideHarness({ startClock = 95000 } = {}) {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'maps.json'), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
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

  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(2);

  let clock = startClock;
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
    'rop2ResumeInputFrameDone',
    'rop2FrameOwnerOnce',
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
    Boolean,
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
    rop2WorldNav: { mapId: 2, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '2:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2MenuLoading: null,
    rop2MenuLoadSeq: 0,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: {
      isOpen: () => false,
      open: () => {},
      close: () => {},
      syncExternal: () => {},
      snapshot: () => ({ overview: true, tab: 0, selectPopup: false }),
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
    scenario,
    session,
    sandbox,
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
  };
}

test('S10-03: ELF pins live wall-clock subtraction in EventMgr_drawSTimer, GameFrame_PlaytimePause, and currentTime', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // EventMgr_drawSTimer @0x3d77c..0x3d7e8: reads anchor(+0x3a0), limit(+0x398), accum(+0x3a8) and MC_knlCurrentTime @0x79b6c.
  assert.equal(u32(0x3d77c), 0xe3a0ae3a, '0x3d77c: mov sl, #0x3a0 (STimer anchor)');
  assert.equal(u32(0x3d780), 0xe3a03fe6, '0x3d780: mov r3, #0x398 (STimer limit)');
  assert.equal(u32(0x3d798), 0xeb00f0f3, '0x3d798: bl MC_knlCurrentTime');
  assert.equal(u32(0x3d7a4), 0xe3a0efea, '0x3d7a4: mov lr, #0x3a8 (STimer accum)');
  assert.equal(u32(0x3d7c0), 0xe0566000, '0x3d7c0: subs r6, r6, r0 (- now)');
  // GameFrame_PlaytimePause @0x42fd4..0x42ff8: _lPlayTime += now - runningStart.
  assert.equal(u32(0x42fd4), 0xeb00dae4, '0x42fd4: bl MC_knlCurrentTime');
  assert.equal(u32(0x42fe8), 0xe0522006, '0x42fe8: subs r2, r2, r6');
  assert.equal(u32(0x42ff0), 0xe0922000, '0x42ff0: adds r2, r2, r0');
  // MainFrame_GameHideNotifySM @0x5c01c: sound-only tail-call to SM_StopSound @0x714f4.
  assert.equal(u32(0x5c038) >>> 24, 0xea, '0x5c038: tail-calls SM_StopSound');
  // MIDASKernelManager::currentTime @0x80a14: sec*1000 + ms via smlal.
  assert.equal(u32(0x80a2c), 0xe3a01ffa, '0x80a2c: mov r1, #0x3e8 (1000)');
  assert.equal(u32(0x80a34), 0xe0e32091, '0x80a34: smlal r2, r3, r1, r0');
});

test('S10-03: shipped SCR_M_02 F25+79 15s choice retains the 25 ms pre-hide visible tail across hide/show', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  setRoP2FrameSliceMs(50);
  const h = createScene2ChoiceHideHarness({ startClock: 95000 });
  const { scenario, session } = h;

  // Verify shipped SCR_M_02 F25+79 is op65 [15, 104, 105, 106, 0, 1].
  const fn25Chunk = scenario.byScene.get(2).functions.chunks.find((c) => c.id === 25);
  const fn25Ins = decodeRoP2Function(fn25Chunk.hex, { mapId: 2, chunkId: 25 });
  const choiceSite = fn25Ins.find((ins) => ins.offset === 79);
  assert.equal(choiceSite?.opcode, 65);
  assert.deepEqual(Array.from(choiceSite?.operands ?? []), [15, 104, 105, 106, 0, 1]);

  // Drain scene 2 entry to idle, grant item 9 via shipped F21+54,
  // and dispatch C7 (use item 9 on room 2 event 7 -> F25+79).
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 300) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, null);

  // Grant item 9 via shipped F21+54 (op31 [9]) and arm item cursor for C7 (event 7).
  session.execute({ id: 21, pc: 0 }, { opcode: 31, operands: [9], offset: 54 });
  if (session.wait === 'popup') session.dismissPopup();
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 500) {
    guard += 1;
    session.tick(50);
  }
  const slot9 = session.game.itemSlots.indexOf(9);
  assert.ok(slot9 >= 0, 'item 9 inserted into inventory');
  session.selectUseSlot(slot9);
  session.setUseCursorIndex(9);
  assert.equal(session.inspect(7), true, 'shipped SCR_M_02 C7 dispatches F25 when using item 9 on event 7');

  while (session.wait !== 'select' && guard < 600) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select');
  assert.equal(session.select.bodyTextId, 104);
  assert.equal(session.select.timerTotalSec, 15);

  // Arm host pump at 99950 and run one clean choice frame at t = 100000.
  await h.pumpAt(99950);
  await h.pumpAt(100000);
  assert.equal(h.sandbox.rop2FrameLastSample, 100000);
  assert.equal(h.sandbox.rop2.lastClockSampleAt, 100000);

  const selectAt100000 = session.select.timerElapsedMs;
  const playAt100000 = session.game.playTimeMs;
  const framesAt100000 = session.gameFrameCount;

  // Hide at 100025 (+25 ms visible tail) and show at 110025 (+10000 ms hidden gap) = 10025 ms total.
  h.hideAt(100025);
  await h.showAt(110025);

  assert.equal(
    session.select.timerElapsedMs - selectAt100000,
    10025,
    'pending choice deadline accrues 25 ms pre-hide tail + 10000 ms hidden interval = 10025 ms',
  );
  assert.equal(
    session.game.playTimeMs - playAt100000,
    10025,
    'inherited playtime accrues 25 ms pre-hide tail + 10000 ms hidden interval = 10025 ms',
  );
  assert.equal(session.gameFrameCount, framesAt100000, 'MainFrame count freezes across hide/show');

  // Repeated switch before the next resumed frame (hide 110040, show 111040 -> +1015 ms):
  h.hideAt(110040);
  h.showAt(111040);
  assert.equal(session.select.timerElapsedMs - selectAt100000, 11040, 'second switch before next frame keeps its 15 ms visible tail');
  assert.equal(session.game.playTimeMs - playAt100000, 11040);
});
