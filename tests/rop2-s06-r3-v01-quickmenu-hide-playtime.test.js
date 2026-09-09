/** S06-V01 (folded into S02 round 3) — Hiding the QuickMenu (and peer sound-only
 *  owners) preserves the visible partial frame on inherited running playtime,
 *  anchored at the real VM PlaytimePause(0) operation instant.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_KeyProc @0x44d3c ('3' arm @0x44fbc..@0x44fc8) calls
 *     GameFrame_TimerPause(1) (@0x44fc0) and QuickMenu_OnMsgOpen(1) (@0x44fc8)
 *     without calling GameFrame_PlaytimePause.
 *   - QuickMenu_OnMsgOpen @0x7090c bypasses the bag-count guard in mode 1
 *     (@0x70944..@0x70974) and installs sound-only MainFrame_GameHideNotifySM
 *     @0x5c01c and MainFrame_GameShowNotifySM @0x5bfe8 via MainFrame_ElementAt
 *     (@0x70a1c).
 *   - MainFrame_HideNotify @0x5c0a8 invokes MainFrame_GameHideNotifySM @0x5c01c
 *     and stops the pump without pausing or reanchoring playtime;
 *     MainFrame_ShowNotify @0x5c048 reinstalls the 10 ms resume timer.
 *   - GameFrame_PlaytimePause @0x42f98 stamps [GameFrame+0x30] = MC_knlCurrentTime
 *     on arg 0 (@0x42fc8..@0x42fcc) and folds `currentTime - [GameFrame+0x30]`
 *     into _lPlayTime on arg 1 (@0x42fd4..@0x42ff8).
 *   - MC_knlCurrentTime @0x79b6c calls MIDASKernelManager::currentTime @0x80a14
 *     (ftime PLT @0x1d89c at @0x80a20, seconds * 1000 + millitm @0x80a24..@0x80a3c).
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
import { ROP2_NOKEY, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import {
  createRoP2KeyLatch,
  rop2TakeTouchPoint,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyProcTail,
  ROP2_GF_DEFERRED_KEYS,
} from '../src/ui/rop2/keylatch.js';
import {
  createRoP2QuickMenu,
  openRoP2QuickMenu,
  rop2QuickMenuKey,
  rop2QuickMenuFrame,
  rop2QuickMenuRender,
} from '../src/ui/rop2/quickmenu.js';
import { nativeBag } from '../src/ui/rop2/itemmenu.js';
import { ROP2_SAVE_POPUP } from '../src/render/rop2/secondary.js';
import { saveFlowSelect, saveFlowTick } from '../src/ui/rop2/secondary.js';
import { ROP2_DIR } from '../src/game/rop2/cursor2.js';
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
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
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
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

function vaOff(va) {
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
}

const u32 = (va) => BIN.readUInt32LE(vaOff(va));
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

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

const HOST_FN_NAMES = [
  'rop2VmFn',
  'rop2GameFrameOwnsKeys',
  'rop2PollRoomTimerAfterInput',
  'rop2GameFrameKeyProcFrame',
  'rop2GameFrameKeyArm',
  'rop2MenuInheritsPlaytime',
  'rop2AccrueInheritedMenuPlaytime',
  'openRoP2NativeMenu',
  'rop2QmPublish',
  'rop2QmWorld',
  'rop2QmSync',
  'rop2ResetMainFrame',
  'rop2OpenQuickMenu',
  'rop2QmAfter',
  'rop2QmKey',
  'rop2QmTick',
  'rop2CollectionQuikSaveOpen',
  'rop2CollectionSaveAdvance',
  'rop2ConsumeMenuHandoff',
  'rop2GameSlice',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
  'rop2OnAppHide',
  'rop2OnAppShow',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

function createQuickMenuLifecycleHarness({ sceneId = 0, startClock = 1000 } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(sceneId);

  let clock = startClock;
  let preTickWorkMs = 0;
  let intraTickWorkMs = 0;
  let menuOpen = false;
  let selectPopup = false;

  const origStepMainFrame = session.stepMainFrame.bind(session);
  session.stepMainFrame = () => {
    const res = origStepMainFrame();
    if (intraTickWorkMs > 0) {
      clock += intraTickWorkMs;
      intraTickWorkMs = 0;
    }
    return res;
  };

  const canvas = { dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const qm = createRoP2QuickMenu();

  const rop2 = {
    session,
    content: { itemById: new Map(), charById: new Map() },
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    routeCharRoster: () => [0],
    roomCursorVisual: () => ({ type: session.game.cursorType ?? 0, motion: 0, savedMotion: 0 }),
    roomCursorShown: () => true,
    setRoomCursorType: () => {},
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    noteGameFrameSetElement: () => {},
    noteEventReturnFrame: () => {},
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
  };

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    Array,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer: { present: () => {} },
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2Host: {
      pendingLoadWhat3: null,
      saves: { flushCollectionSave: () => true },
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      title: {
        tick: () => {},
        status: () => ({ mounted: false }),
        hideNotify: () => {},
        showNotify: () => {},
        networkHide: () => {},
        flushHostFrameTail: () => {},
      },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false, playtimePaused: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false }) },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false, artPending: false }) },
    rop2Menu: {
      isOpen: () => menuOpen,
      open: (_tab = -1, opts = {}) => {
        menuOpen = true;
        selectPopup = opts?.selectPopup === true;
      },
      close: () => {
        menuOpen = false;
        selectPopup = false;
      },
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup }),
      syncExternal: () => {},
      advanceNetManage: () => {},
      networkHide: () => {},
    },
    rop2Qm: qm,
    rop2QmDraws: [],
    openRoP2QuickMenu,
    rop2QuickMenuKey,
    rop2QuickMenuFrame,
    rop2QuickMenuRender,
    nativeBag,
    rop2QuickMenuArtBlocked: () => false,
    ROP2_NOKEY,
    ROP2_DIR,
    ROP2_GF_DEFERRED_KEYS,
    rop2KeyIntent,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    rop2WorldCameraState: () => 0,
    rop2IdleCursorStep: () => 'step',
    rop2IdlePressOk: async () => 'ok',
    rop2OpenShortMenu: async () => 'short',
    openRoP2ShortMenu: async () => 'short',
    rop2WorldQuikSave: () => 'quicksave',
    rop2IdleCursorReset: () => 'reset',
    rop2IdleSituEvent: async () => 'situ',
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint,
    rop2HostBoundary: { flush: () => {} },
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MenuAnimPending: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2RunFxSeen: 0,
    ROP2_SAVE_POPUP,
    saveFlowSelect,
    saveFlowTick,
    publishRoP2SavePopup: () => {},
    persistRoP2Profile: () => {},
    rop2ReturnToMainMenu: () => {},
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuArt: {},
    globalFrame: 0,
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackLineY: 400,
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    renderRoP2MenuFrame: async () => {},
    ensureRoP2MenuArt: async () => ({}),
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    paintRoP2Overlays: () => {},
    paintRoP2RoomTimerHud: () => {},
    rop2EventTouchFrameHead: () => {
      if (preTickWorkMs > 0) {
        clock += preTickWorkMs;
        preTickWorkMs = 0;
      }
    },
    rop2WorldTouchFrameHead: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);

  return {
    session,
    sandbox,
    rop2,
    qm,
    keyLatch,
    latchKey: (code) => rop2GameFrameKeyPressed(keyLatch, code),
    openQuickMenuNow: () => sandbox.rop2OpenQuickMenu(),
    closeQuickMenuNow: () => sandbox.rop2QmKey(-16),
    openMenuNow: () => sandbox.openRoP2NativeMenu(),
    closeMenuNow: () => {
      sandbox.rop2Menu.close();
      sandbox.rop2FirstDrawPending = true;
    },
    pumpAt: async (ms, { preTickMs = 0, intraTickMs = 0 } = {}) => {
      clock = ms;
      preTickWorkMs = preTickMs;
      intraTickWorkMs = intraTickMs;
      sandbox.rop2Pump();
      await flushMicrotasks();
    },
    frameOwnerAt: async (ms, { preTickMs = 0, intraTickMs = 0 } = {}) => {
      clock = ms;
      preTickWorkMs = preTickMs;
      intraTickWorkMs = intraTickMs;
      const ran = await sandbox.rop2FrameOwnerOnce(ms);
      await flushMicrotasks();
      return ran;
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

function assertNoHostErrors(h) {
  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined, 'no rop2HostError emitted');
  for (const [k, v] of Object.entries(h.sandbox.canvas.dataset)) {
    assert.ok(!k.endsWith('Error'), `unexpected dataset error ${k}=${v}`);
  }
}

async function reachShippedScene0Idle(startClock = 1000) {
  const h = createQuickMenuLifecycleHarness({ sceneId: 0, startClock });
  let t = startClock;
  await h.pumpAt(t);
  assertNoHostErrors(h);
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 1200) {
    guard += 1;
    if (h.session.wait === 'dialogue') {
      h.session.requestDialogueAdvance(() => true);
    } else if (h.session.wait === 'popup') {
      h.session.dismissPopup();
    } else if (h.session.wait === 'select') {
      h.session.respondSelect(0);
    }
    t += 50;
    await h.pumpAt(t);
    assertNoHostErrors(h);
  }
  t += 50;
  await h.pumpAt(t);
  assertNoHostErrors(h);
  assert.equal(h.session.wait, null, 'shipped SCR_M_00 settled to idle GameFrame');
  assert.equal(nativeBag(h.session.game.itemSlots).filter((v) => v !== -1).length, 0, 'normal new-game room 0 bag is empty');
  assert.equal(h.session.game.heroChar ?? 0, 0, 'hero 0');
  assert.equal(h.session.game.cursorType ?? 0, 0, 'cursor type 0');
  return { h, t };
}

test('S06-V01 ELF words: GameFrame_KeyProc \'3\', QuickMenu_OnMsgOpen, MainFrame_GameHideNotifySM, PlaytimePause, and MC_knlCurrentTime', () => {
  // GameFrame_KeyProc @0x44d3c '3' arm (@0x44fbc..@0x44fc8): TimerPause(1) + QuickMenu_OnMsgOpen(1), no PlaytimePause
  assert.equal(u32(0x44fbc), 0xe3a00001, 'mov r0, #1 @0x44fbc');
  assert.equal(u32(0x44fc0), 0xebfff83e, 'bl GameFrame_TimerPause @0x44fc0');
  assert.equal(branchTarget(0x44fc0), 0x430c0, 'calls GameFrame_TimerPause @0x430c0');
  assert.equal(u32(0x44fc4), 0xe3a00001, 'mov r0, #1 @0x44fc4');
  assert.equal(u32(0x44fc8), 0xeb00ae4f, 'bl QuickMenu_OnMsgOpen @0x44fc8');
  assert.equal(branchTarget(0x44fc8), 0x7090c, 'calls QuickMenu_OnMsgOpen @0x7090c');

  // QuickMenu_OnMsgOpen @0x7090c: mode 1 bypasses bag-count guard (@0x70944..@0x70948 -> @0x70974)
  assert.equal(u32(0x70944), 0xe3500000, 'cmp r0, #0 @0x70944');
  assert.equal(u32(0x70948), 0x1a000009, 'bne #0x70974 @0x70948 (mode != 0 bypasses bag-count guard)');
  assert.equal(u32(0x70a1c), 0xebffabd7, 'bl MainFrame_ElementAt @0x70a1c');
  assert.equal(branchTarget(0x70a1c), 0x5b980, 'calls MainFrame_ElementAt @0x5b980');

  // QuickMenu_OnMsgOpen GOT callbacks -> MainFrame_GameShowNotifySM @0x5bfe8 and MainFrame_GameHideNotifySM @0x5c01c
  const qmGotBase = 0x7091c + 8 + u32(0x70a58);
  const qmShowSlot = qmGotBase + u32(0x709e8 + 8 + 0x7c);
  const qmHideSlot = qmGotBase + u32(0x709ec + 8 + 0x7c);
  assert.equal(u32(qmShowSlot), 0x5bfe8, 'QuickMenu ShowNotify -> MainFrame_GameShowNotifySM @0x5bfe8');
  assert.equal(u32(qmHideSlot), 0x5c01c, 'QuickMenu HideNotify -> MainFrame_GameHideNotifySM @0x5c01c');

  // GameFrame_PlaytimePause @0x42f98: arg 0 stamps [GameFrame+0x30] (@0x42fc8..@0x42fcc), arg 1 folds (@0x42fd4..@0x42ff8)
  assert.equal(u32(0x42fc8), 0xeb00dae7, 'bl MC_knlCurrentTime @0x42fc8 in GameFrame_PlaytimePause(0)');
  assert.equal(u32(0x42fcc), 0xe1c503f0, 'strd r0, r1, [r5, #0x30] @0x42fcc');
  assert.equal(u32(0x42fd4), 0xeb00dae4, 'bl MC_knlCurrentTime @0x42fd4 in GameFrame_PlaytimePause(1)');
  assert.equal(u32(0x42fd8), 0xe1c563d0, 'ldrd r6, r7, [r5, #0x30] @0x42fd8');
  assert.equal(u32(0x42ff8), 0xe1cc20f0, 'strd r2, r3, [ip] @0x42ff8 (_lPlayTime fold)');

  // MC_knlCurrentTime @0x79b6c -> MIDASKernelManager::currentTime @0x80a14 (ftime millisecond wall clock)
  assert.equal(branchTarget(0x79b78), 0x80a14, 'MC_knlCurrentTime tail-calls MIDASKernelManager::currentTime @0x80a14');
  assert.equal(u32(0x80a20), 0xebfe739d, 'bl ftime@PLT @0x80a20');
  assert.equal(branchTarget(0x80a20), 0x1d89c, 'targets ftime@PLT @0x1d89c');
  assert.equal(u32(0x80a24), 0xe1dd20b8, 'ldrh r2, [sp, #8] (millitm) @0x80a24');
  assert.equal(u32(0x80a28), 0xe59d0004, 'ldr r0, [sp, #4] (time seconds) @0x80a28');
  assert.equal(u32(0x80a34), 0xe0e32091, 'smlal r2, r3, r1, r0 (seconds * 1000 + millitm) @0x80a34');
});

test('S06-V01 shipped SCR_M_00 empty-bag QuickMenu: visible partial frame + hidden gap + 10 ms resume match native (5017 -> 5027 ms)', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Reach shipped SCR_M_00 idle (empty bag, hero 0, cursor type 0), open mode-1 QuickMenu via real '3' KeyProc arm,
  //    and verify t=anchor / hide anchor+17 / show anchor+5017 -> +5017 ms, next 10 ms frame anchor+5027 -> +5027 ms.
  {
    const { h, t: idleAt } = await reachShippedScene0Idle(1000);
    h.latchKey(0x33); // '3'
    const openFrameAt = idleAt + 50;
    await h.pumpAt(openFrameAt);
    assertNoHostErrors(h);
    assert.equal(h.qm.open, true, 'mode-1 QuickMenu opened with empty bag on shipped SCR_M_00');

    // Admitted QuickMenu frame at anchor = openFrameAt + 50 (mirrors t=1000 -> hide 1017 -> show 6017 -> resume 6027):
    const anchor = openFrameAt + 50;
    await h.pumpAt(anchor);
    assertNoHostErrors(h);
    const playAtAnchor = h.session.game.playTimeMs;

    h.hideAt(anchor + 17);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playAtAnchor, 17, 'hide folds 17 ms visible partial frame into _lPlayTime');

    await h.showAt(anchor + 5017);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playAtAnchor, 5017, 'hide at +17 and show at +5017 contribute 5017 ms (not 5000 ms)');

    const ran = await h.frameOwnerAt(anchor + 5027);
    assert.equal(ran, true, '10 ms post-show timerCB admitted at +5027');
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playAtAnchor, 5027, 'resumed 10 ms QuickMenu frame reaches native 5027 ms (not 5010 ms)');
  }

  // 2) Shipped SCR_M_24 armed chapter timer: '3' KeyProc (@0x44fc0 TimerPause(1)) freezes chapter timer
  //    while QuickMenu playtime banks visible partial + hidden gap + 10 ms resumed frame.
  {
    const h = createQuickMenuLifecycleHarness({ sceneId: 24, startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 400) {
      guard += 1;
      if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      else if (h.session.wait === 'select') h.session.respondSelect(0);
      t += 50;
      await h.pumpAt(t);
    }
    t += 50;
    await h.pumpAt(t);
    assert.equal(h.session.game.timer2.limitMs, 600000);
    assert.equal(h.session.game.timer2.paused, false);

    h.latchKey(0x33); // '3'
    await h.pumpAt(t + 50);
    assert.equal(h.qm.open, true);
    assert.equal(h.session.game.timer2.paused, true, 'GameFrame_KeyProc \'3\' @0x44fc0 paused chapter timer');
    const chapRemainAtOpen = h.session.snapshot().timer2.remainingMs;

    const anchor = t + 100;
    await h.pumpAt(anchor);
    const playAtAnchor = h.session.game.playTimeMs;
    h.hideAt(anchor + 17);
    await h.showAt(anchor + 5017);
    await h.frameOwnerAt(anchor + 5027);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playAtAnchor, 5027);
    assert.equal(h.session.snapshot().timer2.remainingMs, chapRemainAtOpen, 'paused chapter timer unchanged across QuickMenu hide/show/resume');
  }

  // 2) Visible fractions 0, 1, 49 under QuickMenu plus ordinary GameFrame control (17 ms visible kept, 5000 ms hidden excluded):
  for (const frac of [0, 1, 49]) {
    const { h, t: idleAt } = await reachShippedScene0Idle(1000);
    h.latchKey(0x33);
    await h.pumpAt(idleAt + 50);
    const anchor = idleAt + 100;
    await h.pumpAt(anchor);
    const playAtAnchor = h.session.game.playTimeMs;
    h.hideAt(anchor + frac);
    await h.showAt(anchor + frac + 5000);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playAtAnchor, 5000 + frac, `QuickMenu fraction ${frac} ms preserved across hide/show`);
  }
  {
    const { h, t: idleAt } = await reachShippedScene0Idle(1000);
    const playAtAnchor = h.session.game.playTimeMs;
    h.hideAt(idleAt + 17);
    await h.showAt(idleAt + 5017);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playAtAnchor, 17, 'ordinary GameFrame control banks 17 ms visible tail and excludes 5000 ms hidden gap');
  }
});

test('S06-V01 intra-tick PlaytimePause(0) + QuickMenu \'3\' + hide on shipped SCR_M_00 stamps actual resume instant (5017 ms, not pre-tick 5037 ms)', async () => {
  setRoP2FrameSliceMs(50);

  // 1) After normal GameMenu close (session.playTimePaused === true) with '3' latched,
  //    frame head at +0 runs 20 ms intra-tick work before GameFrame_Process PlaytimePause(0)
  //    (@0x45940 -> @0x42fc8) stamps [GameFrame+0x30] at +20, and KeyProc '3' (@0x44fbc..@0x44fc8)
  //    opens QuickMenu on the same slice. Hiding at +37 and showing at +5037 must fold
  //    [+20, +37] + 5000 = 5017 ms (NOT pre-tick [+0, +37] + 5000 = 5037 ms).
  {
    const { h, t: idleAt } = await reachShippedScene0Idle(1000);
    await h.openMenuNow();
    assert.equal(h.session.playTimePaused, true, 'GameFrame-origin menu paused playtime');
    await h.pumpAt(idleAt + 50);
    h.closeMenuNow();
    h.latchKey(0x33); // '3' opens QuickMenu in KeyProc of the resume slice

    const resumeHead = idleAt + 100;
    const playBeforeResume = h.session.game.playTimeMs;
    await h.pumpAt(resumeHead, { intraTickMs: 20 }); // PlaytimePause(0) stamps resumeHead + 20
    assertNoHostErrors(h);
    assert.equal(h.qm.open, true, 'KeyProc \'3\' opened QuickMenu on the resume slice');
    assert.equal(h.session.playTimePaused, false, 'PlaytimePause(0) resumed playtime');
    assert.equal(h.session.game.playTimeMs, playBeforeResume, 'resume frame folds 0 ms into _lPlayTime');

    h.hideAt(resumeHead + 37);
    assertNoHostErrors(h);
    assert.equal(
      h.session.game.playTimeMs - playBeforeResume,
      17,
      'QuickMenu hide at +37 folds [resumeHead + 20, resumeHead + 37] = 17 ms (not pre-tick 37 ms)',
    );

    await h.showAt(resumeHead + 5037);
    assertNoHostErrors(h);
    assert.equal(
      h.session.game.playTimeMs - playBeforeResume,
      5017,
      'QuickMenu show at +5037 reaches native 5017 ms (not 5037 ms)',
    );

    await h.frameOwnerAt(resumeHead + 5047);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playBeforeResume, 5027, 'resumed 10 ms QuickMenu frame reaches 5027 ms');
  }

  // 2) QuickMenu slice preserves residual _playtimeMidFrameOffsetMs (qmPlayRem) when a short slice
  //    has not yet consumed the full intra-tick PlaytimePause(0) offset:
  {
    const { h, t: idleAt } = await reachShippedScene0Idle(1000);
    await h.openMenuNow();
    await h.pumpAt(idleAt + 50);
    h.closeMenuNow();
    h.latchKey(0x33);

    const resumeHead = idleAt + 100;
    const playBeforeResume = h.session.game.playTimeMs;
    await h.pumpAt(resumeHead, { intraTickMs: 25 }); // PlaytimePause(0) at resumeHead + 25 (offset 25 ms)
    assert.equal(h.qm.open, true);

    // Run a 10 ms QuickMenu slice at resumeHead + 10 (15 ms offset still unconsumed -> accounted through resumeHead + 25):
    h.rop2.frameSampleAt = resumeHead + 10;
    h.sandbox.rop2GameSlice(10);
    h.rop2.frameSampleAt = 0;
    assert.equal(h.session.game.playTimeMs, playBeforeResume, '10 ms QuickMenu slice before +25 resume adds 0 ms');

    h.hideAt(resumeHead + 42);
    assertNoHostErrors(h);
    assert.equal(
      h.session.game.playTimeMs - playBeforeResume,
      17,
      'QuickMenu hide at +42 folds [resumeHead + 25, resumeHead + 42] = 17 ms (not [resumeHead + 10, +42] = 32 ms)',
    );
  }
});

test('S06-V01 peer sound-only owners: QuikSave(1) collSaveBusy and selectPopup GameMenu respect inherited pause flags and re-anchors', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Shipped SCR_M_125 fn 0 (ending in op70 -> QuikSave_OnMsgOpen(1) @0x45b08,
  //    MainFrame_GameHideNotifySM @0x5c01c) driven via real rop2ConsumeMenuHandoff / rop2CollectionQuikSaveOpen:
  //    - On the op70 open frame (_playtimePausedByModal === true from @0x45b48 PlaytimePause(1)),
  //      playtime stays paused across hide/show.
  //    - After the next frame's EventMgr_Render (@0x3fcd0 PlaytimePause(0)) resumes playtime
  //      with 20 ms intra-tick work while collSaveBusy === true, hiding folds the post-resume activeFracMs.
  {
    const h = createQuickMenuLifecycleHarness({ sceneId: 125, startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    let guard = 0;
    while (!h.rop2.collSaveBusy && guard < 1200) {
      guard += 1;
      if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      t += 50;
      await h.pumpAt(t);
      assertNoHostErrors(h);
    }
    assert.equal(h.rop2.collSaveBusy, true, 'real rop2CollectionQuikSaveOpen opened QuikSave(1) from shipped SCR_M_125 op70');
    assert.equal(h.session._playtimePausedByModal, true, 'op70 QuikSave_OnMsgOpen(1) @0x45b48 paused playtime');
    const playAtOp70 = h.session.game.playTimeMs;

    // Hide on the op70 open frame before EventMgr_Render resumes playtime:
    h.hideAt(t + 15);
    await h.showAt(t + 1015);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs, playAtOp70, 'QuikSave(1) open-frame PlaytimePause(1) holds across hide/show');

    // Next scheduled frame runs EventMgr_Render PlaytimePause(0) (@0x3fcd0) after 20 ms intra-tick work
    // while QuikSave(1) remains active (collSaveBusy === true):
    await h.frameOwnerAt(t + 1025, { intraTickMs: 20 }); // PlaytimePause(0) stamps t + 1045
    assertNoHostErrors(h);
    assert.equal(h.rop2.collSaveBusy, true, 'QuikSave(1) still active during saving frame');
    assert.equal(h.session._playtimePausedByModal, false, 'EventMgr_Render @0x3fcd0 resumed playtime');
    assert.equal(h.session.game.playTimeMs, playAtOp70, 'resume frame folds 0 ms into _lPlayTime');

    h.hideAt(t + 1062);
    assertNoHostErrors(h);
    assert.equal(
      h.session.game.playTimeMs - playAtOp70,
      17,
      'QuikSave(1) hide folds [t + 1045, t + 1062] = 17 ms visible playtime while collSaveBusy is true',
    );
    await h.showAt(t + 6062);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playAtOp70, 5017, 'QuikSave(1) show adds 5000 ms hidden gap -> 5017 ms');
  }

  // 2) Sound-only selectPopup GameMenu: rop2OnAppShow re-anchors lastClockSampleAt = showAt
  //    even when frameSampleAt is non-zero, so a back-to-back hide folds only the new visible tail.
  {
    const { h, t: idleAt } = await reachShippedScene0Idle(1000);
    const playBase = h.session.game.playTimeMs;
    h.sandbox.rop2Menu.open(-1, { selectPopup: true });
    h.rop2.frameSampleAt = idleAt; // stale non-zero frameSampleAt must not pollute show anchor

    h.hideAt(idleAt + 17);
    assert.equal(h.session.game.playTimeMs - playBase, 17);
    await h.showAt(idleAt + 5017);
    assert.equal(h.session.game.playTimeMs - playBase, 5017);
    assert.equal(h.rop2.lastClockSampleAt, idleAt + 5017, 'selectPopup show re-anchors lastClockSampleAt to showAt');

    h.hideAt(idleAt + 5029);
    await h.showAt(idleAt + 6029);
    assertNoHostErrors(h);
    assert.equal(h.session.game.playTimeMs - playBase, 6029, 'second hide/show folds [5017, 5029] + 1000 = 1012 ms without double-charging');
  }
});
