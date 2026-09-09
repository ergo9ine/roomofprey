/** S21 follow-up round 2 — scope and maintainability regression tests.
 *
 *  Verifies that round-1 changes stay strictly scoped to the six S21 items
 *  without altering unrelated host surfaces:
 *   1. rop2WorldQuikSave pauses chapter and playtime clocks across completed-save
 *      acknowledgment until GameFrame_Process (or ShowNotify) resumes them, so an
 *      intervening hide adds 0 ms to both clocks.
 *   2. rop2EventTouchFrameHead consumes stored EventMgr touches at the frame
 *      head even while rop2RouteBusy or rop2.isScenePaintPending() holds.
 *   3. rop2RunWorldOkDone and rop2ReplayLatchedWorldOk defer only during S21-04
 *      menu loading, not solely because rop2Menu.isOpen() is true.
 *   4. S21-06 host loader handling applies strictly to minigame-exit loaders,
 *      leaving op46 (kind 4) and op24 (kind 5) loaders on their pre-existing
 *      repaint, touch/key, and gameFrameSetElement paths.
 *   5. host/audio.js and host/index.js do not add LoadFrame show-notify or
 *      LoadFrame/menu-loading installed-element owner overrides.
 *   6. Host lifecycle state fields live on the startRoP2 rop2 state object
 *      with no late let rop2MenuLoading declaration or typeof rop2X guards.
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
import { loadRoP2Scenario, backgroundName } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { saveFlowSelect, saveFlowTick, saveFlowGate } from '../src/ui/rop2/secondary.js';
import { ROP2_SAVE_POPUP } from '../src/render/rop2/secondary.js';
import {
  createRoP2KeyLatch,
  ROP2_NOKEY,
  ROP2_GF_DEFERRED_KEYS,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyProcTail,
  rop2MiniGameKeyPressed,
} from '../src/ui/rop2/keylatch.js';
import {
  ROP2_KEY,
  rop2NativeKeyForBrowserKey,
  rop2KeyIntent,
  rop2BrowserKeyIntent,
} from '../src/ui/rop2/keys.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
  setRoP2FrameSliceMs,
} from '../src/game/rop2/cadence.js';
import {
  createRoP2HostAdapters,
  resolveRoP2InstalledElementOwner,
} from '../src/ui/rop2/host/index.js';
import { ROP2_SHOW_NOTIFY_NOOP_OWNERS } from '../src/ui/rop2/host/audio.js';
import { ROP2_HUD_DESCRIPTOR, isPointInRoP2Zone } from '../src/render/native-hud.js';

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

function drainSessionToIdle(session, maxSteps = 1000) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard++ < maxSteps) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue?.length ?? 0, 0);
}

test('S21-UNREL-1: world QuikSave pauses chapter and playtime clocks through acknowledgment until GameFrame_Process', async () => {
  // Native libroomofprey2.arm32:
  //  - GameFrame_KeyProc @0x44f68-@0x44f7c pauses chapter (bl GameFrame_TimerPause
  //    @0x44f6c) and playtime (bl GameFrame_PlaytimePause @0x44f74) before calling
  //    QuikSave_OnMsgOpen(0) @0x45b08 (@0x44f7c); QuikSave_OnMsgOpen itself calls
  //    GameFrame_PlaytimePause(1) @0x45b48.
  //  - QuikSave_KeyPressed @0x45a8c acknowledges a completed world save (_saveStep==1,
  //    mode==0) by calling GameFrame_SetElementFunc @0x432f4 (@0x45ad8) WITHOUT
  //    unpausing either clock; only the subsequent GameFrame_Process @0x458b4
  //    resumes PlaytimePause(0) (@0x4593c-@0x45940) and TimerPause(0) (@0x45948-@0x4594c).
  //  - Consequently, if GameFrame_HideNotify @0x43158 fires after acknowledgment and
  //    before the next GameFrame_Process callback, both pause flags are still 1 and
  //    HideNotify adds 0 ms to both playtime and chapter clocks.
  const u32 = (va) => BIN.readUInt32LE(va);
  assert.equal(u32(0x44f68), 0xe3a00001, 'mov r0, #1 @0x44f68');
  assert.equal(u32(0x44f6c), 0xebfff853, 'bl GameFrame_TimerPause @0x44f6c in GameFrame_KeyProc');
  assert.equal(u32(0x44f70), 0xe3a00001, 'mov r0, #1 @0x44f70');
  assert.equal(u32(0x44f74), 0xebfff807, 'bl GameFrame_PlaytimePause @0x44f74 in GameFrame_KeyProc');
  assert.equal(u32(0x44f7c), 0xeb0002e1, 'bl QuikSave_OnMsgOpen @0x44f7c in GameFrame_KeyProc');
  assert.equal(u32(0x45b44), 0xe3a00001, 'mov r0, #1 @0x45b44');
  assert.equal(u32(0x45b48), 0xebfff512, 'bl GameFrame_PlaytimePause @0x45b48 in QuikSave_OnMsgOpen');
  assert.equal(u32(0x45ad8), 0xebfff605, 'bl GameFrame_SetElementFunc @0x45ad8 in QuikSave_KeyPressed');
  assert.equal(u32(0x45940), 0xebfff594, 'bl GameFrame_PlaytimePause(0) @0x45940 in GameFrame_Process');
  assert.equal(u32(0x4594c), 0xebfff5db, 'bl GameFrame_TimerPause(0) @0x4594c in GameFrame_Process');

  setRoP2FrameSliceMs(50);
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(24);
  drainSessionToIdle(session);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.paused, false);

  let clock = 49950;
  let saveCalls = 0;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const fnNames = [
    'publishRoP2SavePopup',
    'rop2WorldQuikSave',
    'rop2WorldSaveAdvance',
    'rop2WorldSaveModalInput',
    'rop2PollRoomTimerAfterInput',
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
    lastClockSampleAt: 0,
    lastSliceMs: 50,
    playtimePaused: false,
    gameplayResumeAt: 0,
    menuLoading: null,
    menuLoadSeq: 0,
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
    content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 24 }, (_, i) => `sys:${i}`) } } },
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
    rop2VmFn: (name) => session[name],
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2AccrueInheritedMenuPlaytime: () => false,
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
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2PublishWaitState: () => {},
    paintRoP2Overlays: () => {},
    runDigest: () => ({ mapId: 24 }),
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2FrameBusy: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 24, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '24:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    ROP2_DRAW_BACK: {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2Host: {
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      saves: { saveRun: () => { saveCalls += 1; return true; } },
      title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => decls.get(n)).join('\n\n'), sandbox);

  const pumpAt = async (ms) => {
    clock = ms;
    sandbox.rop2Pump();
    for (let i = 0; i < 16; i += 1) await Promise.resolve();
  };

  // Arm pump at 49950 and align one clean idle GameFrame callback at 50000:
  await pumpAt(49950);
  await pumpAt(50000);
  assert.equal(rop2.lastClockSampleAt, 50000);
  assert.equal(session.game.timer2.paused, false);
  assert.equal(rop2.playtimePaused, false);

  const playAt50000 = session.game.playTimeMs;
  const chapAt50000 = session.game.timer2.elapsedMs;

  // Open world QuikSave at 50000:
  rop2SetTouchPoint(keyLatch, 60, 80);
  const verdict = sandbox.rop2WorldQuikSave();
  assert.equal(verdict, 'quicksave:saving');
  assert.equal(sandbox.rop2WorldSaveStep, 3, 'world quicksave entered pending step');
  assert.equal(keyLatch.touch, null, 'QuikSave_OnMsgOpen cleared pending touch');

  // Advance through saving (50050: 3->2, 50100: 2->1 + saveRun) and retain completed popup through 51000:
  for (let t = 50050; t <= 51000; t += 50) {
    await pumpAt(t);
  }
  assert.equal(saveCalls, 1, 'ProcessSave wrote run save once');
  assert.equal(sandbox.rop2WorldSaveStep, 1, 'completed popup retained at 51000');
  assert.equal(session.game.playTimeMs, playAt50000, 'playtime frozen while modal open');
  assert.equal(session.game.timer2.elapsedMs, chapAt50000, 'chapter timer frozen while modal open');

  // Acknowledge completed popup at 51000 (QuikSave_KeyPressed @0x45ad8 -> SetElementFunc without unpausing):
  assert.equal(sandbox.rop2WorldSaveModalInput(), true);
  assert.equal(sandbox.rop2WorldSaveStep, 0, 'completed world quicksave acknowledged');
  assert.equal(canvas.dataset.rop2QuicksaveAck, '1');

  // Hide at 51010 before the next GameFrame_Process callback: native HideNotify adds 0 / 0!
  clock = 51010;
  sandbox.rop2OnAppHide();
  assert.equal(session.game.playTimeMs - playAt50000, 0, 'ack -> hide before GameFrame_Process adds 0 ms to playtime (not 1010 ms)');
  assert.equal(session.game.timer2.elapsedMs - chapAt50000, 0, 'ack -> hide before GameFrame_Process adds 0 ms to chapter timer (not 1010 ms)');
  assert.equal(session.game.timer2.paused, true, 'chapter timer stays paused across ack and HideNotify');
  assert.equal(rop2.playtimePaused, true, 'playtime stays paused across ack and HideNotify');

  // Show at 52010: hidden interval adds 0 / 0, and ShowNotify resumes both clocks on first resumed frame (P2L9-NAT-01):
  clock = 52010;
  sandbox.rop2OnAppShow();
  // classes.dex @0x3cfac -> GameFrame_ShowNotify @0x43138 executes during first resumed host frame:
  await pumpAt(52010);
  assert.equal(session.game.playTimeMs, playAt50000);
  assert.equal(session.game.timer2.elapsedMs, chapAt50000);
  assert.equal(session.game.timer2.paused, false, 'GameFrame_ShowNotify unpauses chapter timer');
  assert.equal(rop2.playtimePaused, false, 'GameFrame_ShowNotify unpauses playtime');

  // Non-hide resume path: open QuikSave again after an idle frame, complete, ack, and let GameFrame_Process unpause:
  await pumpAt(52060);
  assert.equal(sandbox.rop2WorldQuikSave(), 'quicksave:saving');
  assert.equal(session.game.timer2.paused, true, 'world quicksave pauses chapter timer');
  assert.equal(rop2.playtimePaused, true, 'world quicksave pauses playtime');
  await pumpAt(52110);
  await pumpAt(52160);
  assert.equal(sandbox.rop2WorldSaveStep, 1);
  assert.equal(sandbox.rop2WorldSaveModalInput(), true);
  assert.equal(session.game.timer2.paused, true, 'ack leaves chapter timer paused until GameFrame_Process');
  assert.equal(rop2.playtimePaused, true, 'ack leaves playtime paused until GameFrame_Process');
  await pumpAt(52210);
  assert.equal(session.game.timer2.paused, false, 'next GameFrame_Process unpauses chapter timer');
  assert.equal(rop2.playtimePaused, false, 'next GameFrame_Process unpauses playtime');
});

test('S21-UNREL-2: rop2EventTouchFrameHead consumes stored event touch even while rop2RouteBusy or isScenePaintPending holds', async () => {
  // EventMgr_Render @0x3fb08 -> @0x3fcb8-@0x3fcc4 (EventMgr_checkTouchPoint @0x39b04
  // -> MainFrame_initTouchPoint @0x5be94) consumes _tPoint at the frame head; S21-V02
  // must not hold stored touches behind rop2RouteBusy or isScenePaintPending.
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(0);
  drainSessionToIdle(session);
  assert.equal(session.inspect(5), true);
  while (session.wait !== 'dialogue') session.tick(50);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  let scenePaintPending = false;
  const decls = extractDeclarations(appSrc, [
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
  ]);
  const rop2 = {
    session,
    isScenePaintPending: () => scenePaintPending,
  };
  const sandbox = {
    Number,
    String,
    JSON,
    Promise,
    canvas,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2MenuLoading: null,
    rop2RouteBusy: true,
    rop2AdvanceDialogueTap: () => 'reveal',
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2MovieSkipArm: async () => 'start-skip',
    rop2PublishWorldGate: () => {},
    rop2Host: {
      select: { handlePointer: () => 'none' },
      acquisition: { handlePointer: () => 'none' },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext([...decls.values()].join('\n\n'), sandbox);

  // 1. rop2RouteBusy === true: stored touch is consumed at frame head, not held:
  rop2SetTouchPoint(keyLatch, 120, 200);
  sandbox.rop2EventTouchFrameHead();
  await new Promise((r) => setImmediate(r));
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(keyLatch.touch, null, 'stored event touch consumed while rop2RouteBusy is true');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '120,200:advance-reveal');
  session.clearPreSteppedMainFrame();

  // 2. isScenePaintPending() === true: stored touch is also consumed, not held:
  sandbox.rop2RouteBusy = false;
  scenePaintPending = true;
  rop2SetTouchPoint(keyLatch, 100, 180);
  sandbox.rop2EventTouchFrameHead();
  await new Promise((r) => setImmediate(r));
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(keyLatch.touch, null, 'stored event touch consumed while isScenePaintPending is true');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '100,180:advance-reveal');
});

test('S21-UNREL-3: rop2RunWorldOkDone and rop2ReplayLatchedWorldOk defer on menu loading only, not rop2Menu.isOpen()', async () => {
  // S21-04 (GameMenu_Init @0x46798/@0x467fc -> MainFrame_SetElementFunc @0x5b6a0)
  // only requires deferring world OK dispatch/replay while cold menu loading is
  // in flight; rop2GameSlice already exits early when rop2Menu.isOpen().
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(0);
  drainSessionToIdle(session);

  const canvas = { width: 240, height: 400, dataset: {} };
  const decls = extractDeclarations(appSrc, [
    'rop2RunWorldOkDone',
    'rop2ReplayLatchedWorldOk',
  ]);
  let dispatchedCalls = 0;
  let replayCalls = 0;
  const rop2 = {
    session: {
      mapId: session.mapId,
      camFx: null,
      effects: [],
      funcQueue: [],
      game: session.game,
      dispatchEvent: (trigger, eventId) => {
        dispatchedCalls += 1;
        return trigger === 2 && eventId === 8;
      },
      moveEdge: () => false,
    },
    menuLoading: { origin: 'room' },
    roomCursorVisual: () => ({ type: 1 }),
    noteSpaceFlash: () => {},
  };
  const sandbox = {
    Number,
    String,
    Promise,
    canvas,
    rop2,
    rop2Menu: { isOpen: () => true },
    rop2MenuLoading: rop2.menuLoading,
    rop2SoftkeyTapBusy: false,
    rop2WorldOkDue: false,
    rop2WorldOkPending: {
      type: 'event',
      trigger: 2,
      eventId: 8,
      verbLabel: 'inspect',
      kind: 'bg',
      mapId: session.mapId,
      block: null,
      okSeq: 7,
    },
    rop2WorldOkLatch: { source: 'touch' },
    rop2WorldInputOpenAtIdle: () => true,
    rop2DrainWorldDispatch: async () => {},
    rop2IdlePressOk: async () => {
      replayCalls += 1;
      return 'world:ok';
    },
  };
  vm.createContext(sandbox);
  vm.runInContext([...decls.values()].join('\n\n'), sandbox);

  // While menu loading is active (S21-04), both defer:
  sandbox.rop2RunWorldOkDone();
  sandbox.rop2ReplayLatchedWorldOk({ error: null, wait: null, queue: [] });
  assert.equal(dispatchedCalls, 0, 'rop2RunWorldOkDone defers during menu loading');
  assert.equal(replayCalls, 0, 'rop2ReplayLatchedWorldOk defers during menu loading');
  assert.notEqual(sandbox.rop2WorldOkPending, null);
  assert.notEqual(sandbox.rop2WorldOkLatch, null);

  // Clear menu loading while rop2Menu.isOpen() remains true: neither function
  // has an extra rop2Menu.isOpen() deferral gate anymore.
  rop2.menuLoading = null;
  sandbox.rop2MenuLoading = null;
  sandbox.rop2RunWorldOkDone();
  await new Promise((r) => setImmediate(r));
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(dispatchedCalls, 1, 'rop2RunWorldOkDone dispatches when menuLoading is null even if rop2Menu.isOpen()');
  assert.equal(sandbox.rop2WorldOkPending, null);

  sandbox.rop2ReplayLatchedWorldOk({ error: null, wait: null, queue: [] });
  await new Promise((r) => setImmediate(r));
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(replayCalls, 1, 'rop2ReplayLatchedWorldOk replays when menuLoading is null even if rop2Menu.isOpen()');
  assert.equal(sandbox.rop2WorldOkLatch, null);
});

function extractPack2KeydownHandler(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(src.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  const handler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  if (!handler) throw new Error('missing pack-2 keydown handler in src/app.js');
  return handler;
}

test('S21-UNREL-4: op46 and op24 loaders keep pre-existing repaint, touch/key, and gameFrameSetElement behaviour', async () => {
  // S21-06 applies only to MiniGame_ExitMiniGame @0x67ee8 (reason: 'minigame-exit');
  // ordinary op46 (kind 4) and op24 (kind 5) loaders keep their retiring repaint,
  // EventMgr touch/key routing, and kind-5 gameFrameSetElement latch on title return.
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(0);
  drainSessionToIdle(session);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  let renderRoomCalls = 0;
  let overlayCalls = 0;
  let repaintChain = Promise.resolve();

  const decls = extractDeclarations(appSrc, [
    'rop2InstalledElementOwner',
    'rop2GameFrameOwnsKeys',
    'rop2PollRoomTimerAfterInput',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrameHead',
    'rop2WorldTouchFrameHead',
    'rop2MiniKeyForEvent',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2RepaintNow',
    'routeRoP2LogicalTap',
    'rop2ReturnToMainMenu',
    'rop2ConsumeMenuHandoff',
  ]);
  const keydownCode = extractPack2KeydownHandler(appSrc);

  const rop2 = {
    session,
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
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
    renderRoom: async () => {
      renderRoomCalls += 1;
      return {
        mapId: session.mapId,
        spritesDrawn: 0,
        partsDrawn: 0,
        bgW: 240,
        bgH: 206,
        mapDeleted: false,
        mapFade: 255,
        camFx: 0,
        fx: false,
        cellsAdvanced: false,
      };
    },
  };

  const sandbox = {
    Array,
    Date,
    Math,
    Number,
    String,
    JSON,
    Promise,
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_DRAW_BACK: {},
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    resolveRoP2InstalledElementOwner,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2BrowserKeyIntent,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyProcTail,
    rop2MiniGameKeyPressed,
    getRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2FrameSliceMs,
    gate: { isCurrent: () => true },
    token: 's21-unrel-4',
    document: { getElementById: () => null },
    renderer: { ctx: {} },
    canvas,
    rop2,
    rop2VmFn: (name) => session[name],
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false, close: () => {} },
    rop2MenuLoading: null,
    rop2MenuKeyConsumed: false,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2RunFxSeen: session.effects.length,
    rop2Fx: { lastMap: 0 },
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2PlaytimePaused: false,
    rop2GameplayResumeAt: 0,
    rop2EventRetiredToIdleThisSlice: false,
    rop2IdleFirstRenderPending: false,
    rop2WorldNav: { mapId: 0, view: { showY: 0 }, cursor: { x: 120, y: 100 }, camera: { x: 0, y: 0 } },
    rop2WorldNavPublished: '',
    rop2WorldOkDue: false,
    rop2PrevWait: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2KeyLatch: keyLatch,
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldInputOpenAtIdle: () => true,
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuArtBlocked: () => false,
    rop2ReleaseRunInterpreter: () => {},
    publishRoP2SavePopup: () => {},
    rop2CollectionQuikSaveOpen: () => {},
    rop2RepaintAfterTap: ({ scheduled = false } = {}) => {
      repaintChain = repaintChain.then(() => sandbox.rop2RepaintNow({ scheduled }));
      return repaintChain;
    },
    rop2RepaintScheduled: () => sandbox.rop2RepaintAfterTap({ scheduled: true }),
    paintRoP2Overlays: () => {
      overlayCalls += 1;
    },
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    rop2MovieSkipArm: async () => 'start-skip',
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, hover: null, edgeDir: 100 }),
    rop2WorldData: () => ({}),
    rop2GameFrameKeyProcFrame: () => null,
    rop2ReplayLatchedWorldOk: () => {},
    rop2RunWorldOkDone: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    drainRoP2Audio: () => {},
    rop2CollectionHub: {
      status: () => ({ mounted: false }),
      tick: () => {},
      handlePointer: () => 'none',
      handleKey: () => null,
    },
    rop2Host: null,
  };

  sandbox.rop2Host = createRoP2HostAdapters({
    ctx: { save() {}, restore() {}, fillRect() {}, drawImage() {}, fillText() {} },
    canvas,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    mapper: { toLogical: (x, y) => ({ x, y }) },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    now: () => 1000,
    content: () => ({ items: [], keywords: [], chars: [], profiles: [], textBanks: {} }),
    assets: () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
    kwImage: () => null,
    createPlayer: () => ({ play: () => Promise.resolve(), pause() {} }),
    globalFrame: () => session.gameFrameCount | 0,
    session: {
      selectState: () => null,
      selectMove: () => {},
      selectShift: () => {},
      selectShowY: () => 0,
      selectConfirm: () => {},
      selectBack: () => {},
      popupState: () => null,
      popupDismiss: () => {},
      gameoverId: () => null,
      gameoverResolve: () => {},
      gameoverFlushEndings: () => true,
      gameoverPlayFrame: () => {},
      gameoverChapterFrame: () => {},
      gameoverStepMainFrame: () => {},
      gameoverFrameCount: () => 0,
      gameoverFinish: () => {},
      creditsPlayFrame: () => {},
      creditsChapterFrame: () => {},
      creditsFinished: () => {},
      resetMainFrame: () => { session.gameFrameCount = 0; },
      collectionMainFrame: () => session.gameFrameCount | 0,
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
    },
    inGame: () => sandbox.rop2GameStarted,
    elementOwner: () => sandbox.rop2InstalledElementOwner(),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

  vm.createContext(sandbox);
  vm.runInContext(`${[...decls.values()].join('\n\n')}\nthis.keydown = ${keydownCode};`, sandbox);

  // 1. op46 (kind 4) loader: retiring callback repaints, overlays run, and
  // touches/keys are NOT swallowed as loader:null-touch / loader:null-key:
  session.funcQueue = [{ id: 99, pc: 0, instructions: [{ opcode: 46, operands: Uint8Array.from([1]), offset: 0 }] }];
  session.pump();
  assert.equal(session.wait, 'yield');
  sandbox.rop2PrevWait = 'yield';
  renderRoomCalls = 0;
  overlayCalls = 0;

  sandbox.rop2GameSlice(50);
  sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(overlayCalls, 1, 'rop2PaintFrame does not suppress op46 loader overlays');
  await repaintChain;
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader?.kind, 4);
  assert.equal(session.pendingLoader?.reason, undefined);
  assert.equal(renderRoomCalls, 1, 'op46 retiring callback into loader repaints');
  assert.equal(overlayCalls, 2, 'rop2RepaintNow also composes overlays on op46 loader repaint');

  await sandbox.routeRoP2LogicalTap(80, 120);
  assert.notEqual(canvas.dataset.rop2SoftkeyTap, '80,120:loader:null-touch', 'op46 loader does not swallow touch as loader:null-touch');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '80,120:event:touch-pending');
  rop2TakeTouchPoint(keyLatch);

  sandbox.keydown({
    key: 'Enter',
    target: null,
    preventDefault: () => {},
    stopPropagation: () => {},
  });
  assert.notEqual(canvas.dataset.rop2SoftkeyTap, 'key:Enter:loader:null-key', 'op46 loader does not swallow key as loader:null-key');

  // Complete op46 and drain map 1 to idle before staging op24:
  sandbox.rop2GameSlice(50);
  await repaintChain;
  drainSessionToIdle(session);
  sandbox.rop2RunFxSeen = session.effects.length;
  sandbox.rop2Host.audio.handle({ type: 'gameFrameProcess' });
  assert.equal(sandbox.rop2Host.audio.status().policy.gameFrameFirstDrawPending, false);

  // 2. op24 (kind 5) loader: retiring callback repaints, and LoadFrame_Process
  // latches rop2FirstDrawPending + installRoP2DefaultFrameRate + gameFrameSetElement
  // before returning to the title:
  sandbox.rop2WorldNav = null;
  setRoP2FrameSliceMs(100);
  session.funcQueue = [{ id: 98, pc: 0, instructions: [{ opcode: 24, operands: Uint8Array.from([]), offset: 0 }] }];
  session.pump();
  assert.equal(session.wait, 'yield');
  sandbox.rop2PrevWait = 'yield';
  renderRoomCalls = 0;

  sandbox.rop2GameSlice(50);
  await repaintChain;
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader?.kind, 5);
  assert.equal(renderRoomCalls, 1, 'op24 retiring callback into loader repaints');

  sandbox.rop2GameSlice(50);
  await repaintChain;
  assert.equal(sandbox.rop2GameStarted, false, 'op24 loadWhat 5 returned to main menu');
  assert.equal(sandbox.rop2FirstDrawPending, true, 'kind-5 return latched rop2FirstDrawPending');
  assert.equal(getRoP2FrameSliceMs(), 50, 'kind-5 return restored default frame rate');
  assert.equal(
    sandbox.rop2Host.audio.status().policy.gameFrameFirstDrawPending,
    true,
    'kind-5 return latched audio gameFrameSetElement (gameFrameFirstDrawPending === true on title)'
  );
  restoreRoP2DefaultFrameSliceMs();
});

test('S21-UNREL-5: host audio NOOP owners and menu-loading resolution remain scoped while loader resolves LoadFrame', () => {
  // resolveRoP2InstalledElementOwner maps MainFrame's ShowNotify owners:
  // menu-loading keeps GameFrame before the menu opens, while installed loaders
  // (S16-04: LoadFrame_SetElementFunc @0x5b53c -> MainFrame_Null @0x5b884)
  // resolve LoadFrame without entering ROP2_SHOW_NOTIFY_NOOP_OWNERS.
  assert.deepEqual([...ROP2_SHOW_NOTIFY_NOOP_OWNERS], ['OptMenu', 'options']);
  assert.equal(
    resolveRoP2InstalledElementOwner({
      rop2GameStarted: true,
      rop2MenuLoading: { origin: 'room' },
      session: { snapshot: () => ({ wait: null, queue: [] }) },
    }),
    'GameFrame',
    'menu-loading object does not override GameFrame ShowNotify owner before menu opens'
  );
  assert.equal(
    resolveRoP2InstalledElementOwner({
      rop2GameStarted: true,
      session: { snapshot: () => ({ wait: 'loader', queue: [] }) },
    }),
    'LoadFrame',
    'loader wait resolves LoadFrame (LoadFrame_SetElementFunc @0x5b53c -> MainFrame_Null)'
  );
});

test('S21-UNREL-6: startRoP2 initializes host lifecycle state fields on rop2 without late declarations or typeof guards', async () => {
  // Maintainability: startRoP2 initializes the S21 lifecycle state fields on
  // rop2 immediately after createRoP2Boot so host lifecycle functions read/write
  // rop2.<field> directly without late let rop2MenuLoading declarations or
  // typeof rop2X === 'boolean'/'object' harness workarounds.
  // Drive openRoP2NativeMenu, rop2OnAppHide/Show, and rop2CollectionQuikSaveOpen
  // with only rop2.<field> state (no top-level rop2MenuLoading / rop2PlaytimePaused):
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(24);
  drainSessionToIdle(session);

  let clock = 70000;
  let resolveMenuArt = null;
  const menuArtPromise = new Promise((r) => { resolveMenuArt = r; });
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const decls = extractDeclarations(appSrc, [
    'openRoP2NativeMenu',
    'publishRoP2SavePopup',
    'rop2CollectionQuikSaveOpen',
    'rop2FrameOwnerOnce',
    'rop2ResumeInputFrameDone',
    'rop2OnAppHide',
    'rop2OnAppShow',
  ]);
  const rop2 = {
    session,
    content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 24 }, (_, i) => `sys:${i}`) } } },
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 70000,
    lastSliceMs: 50,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
  };
  let menuOpened = false;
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
    rop2VmFn: (name) => session[name],
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint,
    saveFlowSelect,
    setRoP2FrameSliceMs,
    setRoP2NetworkCadence: () => {},
    rop2AccrueInheritedMenuPlaytime: () => false,
    ensureRoP2MenuArt: () => menuArtPromise,
    rop2DrawBackOpen: () => {},
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    renderRoP2MenuFrame: async () => {},
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2FrameBusy: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameDue: 70050,
    rop2FrameLastSample: 70000,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2MenuLastResolvedCell: null,
    rop2OptOverlay: null,
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: {
      isOpen: () => menuOpened,
      open: () => { menuOpened = true; },
      syncExternal: () => {},
      networkHide: () => {},
    },
    rop2Qm: { open: false },
    rop2Host: {
      audio: { suspend: () => {}, resume: () => {} },
      title: { hideNotify: () => {}, networkHide: () => {} },
      gameover: { status: () => ({ playtimePaused: false }) },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext([...decls.values()].join('\n\n'), sandbox);

  const openPromise = sandbox.openRoP2NativeMenu();
  assert.equal(rop2.menuLoading?.origin, 'room', 'openRoP2NativeMenu writes loadToken onto rop2.menuLoading');
  assert.equal(rop2.menuLoadSeq, 1, 'openRoP2NativeMenu increments rop2.menuLoadSeq');
  assert.equal(rop2.playtimePaused, true, 'openRoP2NativeMenu sets rop2.playtimePaused');
  resolveMenuArt({});
  assert.equal(await openPromise, true);
  assert.equal(rop2.menuLoading, null, 'openRoP2NativeMenu clears rop2.menuLoading after mount');

  menuOpened = false;
  rop2.playtimePaused = false;
  rop2.lastClockSampleAt = 70000;
  clock = 70020;
  sandbox.rop2OnAppHide();
  assert.equal(rop2.playtimePaused, true, 'rop2OnAppHide sets rop2.playtimePaused');
  assert.equal(rop2.lastClockSampleAt, 0, 'rop2OnAppHide clears rop2.lastClockSampleAt');
  clock = 71020;
  sandbox.rop2OnAppShow();
  // Native P2L9-NAT-01 (classes.dex @0x3cfac -> GameFrame_ShowNotify @0x43138): ShowNotify runs in first resumed host frame:
  await sandbox.rop2FrameOwnerOnce(71020);
  assert.equal(rop2.playtimePaused, false, 'rop2FrameOwnerOnce clears rop2.playtimePaused');
  assert.equal(rop2.gameplayResumeAt, 71020, 'rop2FrameOwnerOnce stamps rop2.gameplayResumeAt');

  assert.equal(sandbox.rop2CollectionQuikSaveOpen(), true);
  assert.equal(rop2.collSaveBusy, true, 'rop2CollectionQuikSaveOpen mirrors rop2.collSaveBusy');

  const startFn = extractDeclarations(appSrc, ['startRoP2']).get('startRoP2');
  assert.ok(startFn, 'startRoP2 exists in src/app.js');

  for (const field of [
    'menuLoading',
    'menuLoadSeq',
    'playtimePaused',
    'gameplayResumeAt',
    'lastClockSampleAt',
    'lastSliceMs',
    'eventRetiredToIdleThisSlice',
    'idleFirstRenderPending',
    'miniMounting',
    'miniMountInFlight',
    'collSaveBusy',
  ]) {
    assert.match(
      startFn.slice(0, 1800),
      new RegExp(`\\b${field}\\s*:`),
      `startRoP2 initializes rop2.${field} at the top of the boot scope`
    );
  }

  assert.doesNotMatch(
    startFn,
    /\blet\s+rop2(MenuLoading|MenuLoadSeq)\b/,
    'startRoP2 must not declare late let rop2MenuLoading / rop2MenuLoadSeq bindings'
  );
  assert.doesNotMatch(
    startFn,
    /typeof\s+rop2(MenuLoading|MenuLoadSeq|PlaytimePaused|GameplayResumeAt|EventRetiredToIdleThisSlice|IdleFirstRenderPending|MiniMounting|FrameLastSample|RepaintChain|KeyLatch)\b/,
    'startRoP2 must not use typeof guards around host lifecycle variables'
  );
});


