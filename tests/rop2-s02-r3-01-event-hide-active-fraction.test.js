/** S02-01 (round 3) — Hiding the page folds the active wall-clock fraction on
 *  event-owned and inherited clocks before clearing the host clock anchors.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameShowNotifySM @0x5bfe8
 *     and MainFrame_GameHideNotifySM @0x5c01c (sound-only; EventMgr_HideNotify
 *     @0x39958 and EventMgr_ShowNotify @0x3995c are bare `bx lr` stubs).
 *   - EventMgr_STimerOn @0x3a484 stores duration (@0x3a4a4) and MC_knlCurrentTime
 *     start (@0x3a4a8..@0x3a4b0 at eventManager+0x3a0); EventMgr_drawSTimer
 *     @0x3d484 subtracts live wall time (@0x3d77c..@0x3d7e0) and commits the
 *     selected switch when the displayed second reaches 0 (@0x3d728..@0x3d770).
 *   - GameFrame_PlaytimePause @0x42f98 folds `now - runningStart` into _lPlayTime
 *     (@0x42fd4..@0x42ff8), and GameFrame_getCurRemainTime @0x43058 computes
 *     `limit + start - accum - now` (@0x4308c..@0x430b8) for an unpaused chapter
 *     timer armed by GameFrame_TimerOn @0x43174 (@0x43198).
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
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { getSwitchSelect } from '../src/game/rop2/state2.js';
import { createRoP2KeyLatch, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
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

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

const HOST_FN_NAMES = [
  'rop2VmFn',
  'rop2PollRoomTimerAfterInput',
  'rop2MenuInheritsPlaytime',
  'rop2AccrueInheritedMenuPlaytime',
  'rop2GameSlice',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
  'rop2OnAppHide',
  'rop2OnAppShow',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

function createEventHideHarness({ sceneId, startClock = 1000 }) {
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
  const origStepMainFrame = session.stepMainFrame.bind(session);
  session.stepMainFrame = () => {
    const res = origStepMainFrame();
    if (intraTickWorkMs > 0) {
      clock += intraTickWorkMs;
      intraTickWorkMs = 0;
    }
    return res;
  };
  let selectPopup = false;
  const canvas = { dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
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
        selectPopup = opts.selectPopup === true;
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
    rop2Qm: { open: false },
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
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
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuArt: {},
    globalFrame: 0,
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackLineY: 400,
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
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    rop2EventTouchFrameHead: () => {
      if (preTickWorkMs > 0) {
        clock += preTickWorkMs;
        preTickWorkMs = 0;
      }
    },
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
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);

  return {
    session,
    sandbox,
    rop2,
    pumpAt: async (ms, { preTickMs = 0, intraTickMs = 0 } = {}) => {
      clock = ms;
      preTickWorkMs = preTickMs;
      intraTickWorkMs = intraTickMs;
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

function assertNoHostErrors(h) {
  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined, 'no rop2HostError emitted');
  for (const [k, v] of Object.entries(h.sandbox.canvas.dataset)) {
    assert.ok(!k.endsWith('Error'), `unexpected dataset error ${k}=${v}`);
  }
}

test('S02-01 ELF words: EventMgr lifecycle callbacks leave STimer, playtime, and unpaused chapter clocks anchored to wall time', () => {
  // EventMgr_HideNotify @0x39958 / ShowNotify @0x3995c are bare bx lr stubs
  assert.equal(u32(0x39958), 0xe12fff1e, 'bx lr @0x39958 (EventMgr_HideNotify)');
  assert.equal(u32(0x3995c), 0xe12fff1e, 'bx lr @0x3995c (EventMgr_ShowNotify)');

  // EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameHideNotifySM @0x5c01c ([sp]) and MainFrame_GameShowNotifySM @0x5bfe8 ([sp,#4])
  const gotBase = 0x39bb4 + 8 + u32(0x39bfc);
  const hideSlot = gotBase + u32(0x39c0c); // [sp] -> HideNotify
  const showSlot = gotBase + u32(0x39c04); // [sp, #4] -> ShowNotify
  assert.equal(u32(showSlot), 0x5bfe8, 'EventMgr_OnMsgEvent GOT show callback -> MainFrame_GameShowNotifySM @0x5bfe8');
  assert.equal(u32(hideSlot), 0x5c01c, 'EventMgr_OnMsgEvent GOT hide callback -> MainFrame_GameHideNotifySM @0x5c01c');

  // EventMgr_STimerOn @0x3a484 and EventMgr_STimerPause(0) @0x3a25c stamp MC_knlCurrentTime at the operation instant
  assert.equal(u32(0x3a4a8), 0xeb00fdaf, 'bl MC_knlCurrentTime @0x3a4a8 in EventMgr_STimerOn');
  assert.equal(u32(0x3a4b0), 0xe18500f3, 'strd r0, [r5, r3] @0x3a4b0 (eventManager+0x3a0 start)');
  assert.equal(u32(0x3a298), 0xeb00fe33, 'bl MC_knlCurrentTime @0x3a298 in EventMgr_STimerPause(0)');
  assert.equal(u32(0x3a2a0), 0xe18400f3, 'strd r0, [r4, r3] @0x3a2a0 (eventManager+0x3a0 resume)');

  // EventMgr_drawSTimer @0x3d484 samples MC_knlCurrentTime (@0x3d798) and commits on displayed sec == 0 (@0x3d728..@0x3d770)
  assert.equal(u32(0x3d798), 0xeb00f0f3, 'bl MC_knlCurrentTime @0x3d798 in EventMgr_drawSTimer');
  assert.equal(u32(0x3d764), 0xeb000be3, 'bl GameData_setSelectSwitch @0x3d764 on STimer timeout');

  // GameFrame_TimerOn @0x43174, GameFrame_PlaytimePause @0x42f98, and GameFrame_getCurRemainTime @0x43058
  assert.equal(u32(0x4318c), 0xeb00da76, 'bl MC_knlCurrentTime @0x4318c in GameFrame_TimerOn');
  assert.equal(u32(0x43198), 0xe1c501f8, 'strd r0, [r5, #0x18] @0x43198 in GameFrame_TimerOn');
  assert.equal(u32(0x42fd4), 0xeb00dae4, 'bl MC_knlCurrentTime @0x42fd4 in GameFrame_PlaytimePause');
  assert.equal(u32(0x43094), 0xeb00dab4, 'bl MC_knlCurrentTime @0x43094 in GameFrame_getCurRemainTime');
});

test('S02-01 shipped SCR_M_08 timed choice: hiding at 1025 after 1000 anchor folds 25 ms into STimer and playtime, committing switch 14 at 15010', async () => {
  setRoP2FrameSliceMs(50);

  // Verify shipped SCR_M_08 function 5 offset 64 is opcode 65 [15, 19, 20, 21, 14, 15].
  const chunk5 = scenario.byScene.get(8).functions.chunks.find((c) => c.id === 5);
  const fn5Ins = decodeRoP2Function(chunk5.hex, { mapId: 8, chunkId: 5 });
  const op65Site = fn5Ins.find((ins) => ins.offset === 64);
  assert.equal(op65Site?.opcode, 65);
  assert.deepEqual(Array.from(op65Site?.operands ?? []), [15, 19, 20, 21, 14, 15]);

  async function reachScene8TimedChoiceAnchored({ armPreTickMs = 0 } = {}) {
    const h = createEventHideHarness({ sceneId: 8, startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.requestDialogueAdvance(() => true);
      } else if (h.session.wait === 'popup') {
        h.session.dismissPopup();
      }
      t += 50;
      await h.pumpAt(t);
      assertNoHostErrors(h);
    }
    assert.equal(h.session.wait, null, 'scene 8 entry settled to idle room');
    assert.equal(h.session.inspect(6), true, 'normal inspection 6 selects chunk 6 -> function 5');

    guard = 0;
    while (h.session.wait !== 'select' && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.requestDialogueAdvance(() => true);
      } else if (h.session.wait === 'popup') {
        h.session.dismissPopup();
      }
      t += 50;
      await h.pumpAt(t, { preTickMs: t === 3850 ? armPreTickMs : 0 });
      assertNoHostErrors(h);
    }
    assert.ok(t > 1000, 'reached shipped SCR_M_08 timed choice on a scheduled host pump frame');
    assert.equal(h.session.wait, 'select', 'reached shipped SCR_M_08 timed choice');
    assert.deepEqual(h.session.select.selectIds, [14, 15]);
    assert.equal(h.session.select.timerElapsedMs, 0);
    return { h, anchor: t };
  }

  // 1) Default row 0 commits switch 14 at resumed draw anchor + 14010 (+25 pre-hide, +13975 hidden, +10 resumed).
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored();
    assert.equal(h.rop2.lastClockSampleAt, anchor);
    const playBase = h.session.game.playTimeMs;

    h.hideAt(anchor + 25);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 25, 'hide folds 25 ms pre-hide active fraction into STimer');
    assert.equal(h.session.select.closePhase, 0, 'hide does not commit timeout');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);
    assert.equal(h.session.game.playTimeMs - playBase, 25, 'hide folds 25 ms pre-hide active fraction into _lPlayTime');

    await h.showAt(anchor + 14000);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14000, 'show adds 13,975 ms hidden gap without committing');
    assert.equal(h.session.select.closePhase, 0, 'show leaves selection open until EventMgr_Render');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);
    assert.equal(h.session.game.playTimeMs - playBase, 14000, 'show accrues hidden gap onto _lPlayTime');

    await h.pumpAt(anchor + 14010);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14010, 'resumed draw reaches native 14,010 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 1, 'displayed second == 0 commits select switch 14');
    assert.ok(h.session.select.closePhase >= 1, 'timeout enters close phase');
    assert.equal(h.session.game.playTimeMs - playBase, 14010, 'playtime includes full 14,010 ms');
  }

  // 2) Pre-render row move after show (before anchor + 14010 draw) is accepted and commits row 1 (switch 15).
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored();
    h.hideAt(anchor + 25);
    await h.showAt(anchor + 14000);
    const moved = h.session.moveSelectCursor(1);
    assert.equal(moved.moved, true, 'row move accepted before first resumed EventMgr_Render');
    await h.pumpAt(anchor + 14010);
    assertNoHostErrors(h);
    assert.equal(getSwitchSelect(h.session.game, 14), 0);
    assert.equal(getSwitchSelect(h.session.game, 15), 1, 'timeout commits updated row 1');
  }

  // 3) Notebook-paused choice (EventMgr_STimerPause(1) @0x3a25c + selectPopup GameMenu):
  //    STimer stays frozen across hide/show while inherited _lPlayTime folds the 25 ms pre-hide fraction.
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored();
    const playBase = h.session.game.playTimeMs;
    h.session.setSelectTimerPaused(true);
    h.sandbox.rop2Menu.open(-1, { selectPopup: true });
    h.hideAt(anchor + 25);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 0, 'paused STimer does not accrue on hide');
    assert.equal(h.session.game.playTimeMs - playBase, 25, 'selectPopup menu folds 25 ms pre-hide playtime');
    await h.showAt(anchor + 14000);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 0, 'paused STimer stays frozen across hidden gap');
    assert.equal(h.session.game.playTimeMs - playBase, 14000, 'selectPopup menu accrues hidden gap onto playtime');
  }
});

test('S02-01 shipped SCR_M_08 pre-tick work: hiding at anchor+75 after 20 ms pre-tick work folds 75 ms and commits switch 14 at anchor+14010', async () => {
  setRoP2FrameSliceMs(50);

  async function reachScene8TimedChoiceAnchored({ armPreTickMs = 0 } = {}) {
    const h = createEventHideHarness({ sceneId: 8, startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.requestDialogueAdvance(() => true);
      } else if (h.session.wait === 'popup') {
        h.session.dismissPopup();
      }
      t += 50;
      await h.pumpAt(t);
      assertNoHostErrors(h);
    }
    assert.equal(h.session.inspect(6), true);
    guard = 0;
    while (h.session.wait !== 'select' && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.requestDialogueAdvance(() => true);
      } else if (h.session.wait === 'popup') {
        h.session.dismissPopup();
      }
      t += 50;
      await h.pumpAt(t, { preTickMs: t === 3850 ? armPreTickMs : 0 });
      assertNoHostErrors(h);
    }
    return { h, anchor: t };
  }

  // 1) Round-2 witness (MyTimer_timerCB @0x68c60 -> EventMgr_Render @0x3fb08 -> EventMgr_drawSTimer @0x3d484):
  //    already-running choice frame at anchor + 50 with 20 ms pre-tick work charges [anchor, anchor + 50]
  //    in tick(), and S18-R3-02's drawSTimer Render sample (@0x3d798) adds the 20 ms Process work:
  //    the draw reads [anchor, anchor + 70] = 70 ms. Hiding at anchor + 75 then folds
  //    [anchor + 70, anchor + 75] = 5 ms (total 75 ms, NOT 55 ms) and commits switch 14 at
  //    resumed draw anchor + 14010.
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored();
    const playBase = h.session.game.playTimeMs;

    await h.pumpAt(anchor + 50, { preTickMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 70,
      'the drawSTimer Render sample charges the 50 ms slice plus the 20 ms pre-tick Process work');

    h.hideAt(anchor + 75);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 75, 'hide at anchor + 75 reaches native 75 ms (not 55 ms)');
    assert.equal(h.session.game.playTimeMs - playBase, 75, 'playtime at anchor + 75 reaches native 75 ms (not 55 ms)');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    await h.showAt(anchor + 14000);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14000, 'show at anchor + 14000 reaches 14,000 ms');
    assert.equal(h.session.game.playTimeMs - playBase, 14000, 'playtime at anchor + 14000 reaches 14,000 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    await h.pumpAt(anchor + 14010, { preTickMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14030,
      'resumed draw at anchor + 14010 + 20 ms Process work reads the native 14,030 ms Render sample');
    assert.equal(getSwitchSelect(h.session.game, 14), 1, 'EventMgr_drawSTimer @0x3d764 commits switch 14 at the 14,030 ms draw');
    assert.ok(h.session.select.closePhase >= 1, 'timeout enters close phase');
    assert.equal(h.session.game.playTimeMs - playBase, 14010, 'playtime reaches native 14,010 ms');
  }

  // 2) Separate genuine arm/resume anchors (EventMgr_STimerOn @0x3a4a8 / EventMgr_STimerPause(0) @0x3a298):
  //    when op65 arms or STimerPause(0) resumes after 20 ms of pre-tick work, already-running playtime
  //    keeps frameHeadAt while STimer records its real wall arm/resume timestamp.
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored({ armPreTickMs: 20 });
    const playAtArm = h.session.game.playTimeMs;

    // Next frame at anchor + 50 without hide deducts the 20 ms pre-arm offset from STimer and
    // adds the S18-R3-02 Render sample (15 ms pre-tick) -> [anchor + 20, anchor + 65] = 45 ms:
    await h.pumpAt(anchor + 50, { preTickMs: 15 });
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 45, 'next frame charges [anchor + 20, anchor + 65] = 45 ms to STimer');
    assert.equal(h.session.game.playTimeMs - playAtArm, 50, 'already-running playtime charges full [anchor, anchor + 50] = 50 ms');

    // Pause over selectPopup menu, close menu, and resume on anchor + 150 with 20 ms pre-tick work:
    h.session.setSelectTimerPaused(true);
    h.sandbox.rop2Menu.open(-1, { selectPopup: true });
    await h.pumpAt(anchor + 100, { preTickMs: 10 });
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 45);
    h.sandbox.rop2Menu.close();

    await h.pumpAt(anchor + 150, { preTickMs: 20 }); // EventMgr_STimerPause(0) resumes at anchor + 170
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerPaused, false);
    assert.equal(h.session.select.timerElapsedMs, 45, 'resume frame charges 0 ms to STimer');

    const playBeforeHide = h.session.game.playTimeMs;
    h.hideAt(anchor + 195);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 70, 'hide at anchor + 195 folds [anchor + 170, anchor + 195] = 25 ms onto STimer');
    assert.equal(h.session.game.playTimeMs - playBeforeHide, 45, 'hide at anchor + 195 folds [anchor + 150, anchor + 195] = 45 ms onto playtime');
  }
});

test('S02-01 shipped SCR_M_126 unpaused chapter timer and repeated hides keep every pre-hide active fraction', async () => {
  setRoP2FrameSliceMs(50);

  // Verify shipped SCR_M_126 function 0 offset 108 starts op28 [3] (180,000 ms) and yields on op54 at offset 113.
  const chunk0 = scenario.byScene.get(126).functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(chunk0.hex, { mapId: 126, chunkId: 0 });
  assert.equal(fn0Ins.find((ins) => ins.offset === 108)?.opcode, 28);
  assert.deepEqual(Array.from(fn0Ins.find((ins) => ins.offset === 108)?.operands ?? []), [3]);
  assert.equal(fn0Ins.find((ins) => ins.offset === 113)?.opcode, 54);

  const h = createEventHideHarness({ sceneId: 126, startClock: 2550 });
  let t = 2550;
  await h.pumpAt(t);
  assertNoHostErrors(h);

  // Drive first-entry dialogue/delays solely through the real host pump until op28[3] arms at t = 10050.
  let guard = 0;
  while (h.session.game.timer2.limitMs !== 180000 && guard < 400) {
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
    assertNoHostErrors(h);
  }
  const anchor = t;
  assert.equal(anchor, 10050, 'shipped scene 126 op28[3] armed on the t = 10050 host pump frame');
  assert.equal(h.session.game.timer2.limitMs, 180000, 'shipped scene 126 entry armed 180,000 ms chapter timer');
  assert.equal(h.session.game.timer2.paused, false, 'entry-armed chapter timer runs unpaused during the event');
  assert.equal(h.session.game.timer2.elapsedMs, 0, 'freshly armed chapter timer starts at 0 ms elapsed');
  assert.notEqual(h.session.wait, null, 'scene 126 entry event is still active on op54 yield');
  const playBase = h.session.game.playTimeMs;

  // Same 25 ms pre-hide + 13,975 ms hidden + 10 ms resumed witness
  // -> 14,010 ms elapsed => 165,990 ms remaining and +14,010 ms playtime.
  h.hideAt(anchor + 25);
  assertNoHostErrors(h);
  assert.equal(h.session.snapshot().timer2.remainingMs, 179975, 'hide folds 25 ms into unpaused event chapter timer');
  assert.equal(h.session.game.playTimeMs - playBase, 25);

  await h.showAt(anchor + 14000);
  assertNoHostErrors(h);
  assert.equal(h.session.snapshot().timer2.remainingMs, 166000, 'show folds 13,975 ms hidden gap');
  assert.equal(h.session.game.playTimeMs - playBase, 14000);

  await h.pumpAt(anchor + 14010);
  assertNoHostErrors(h);
  assert.equal(h.session.snapshot().timer2.remainingMs, 165990, 'resumed event frame reaches native 165,990 ms remaining');
  assert.equal(h.session.game.playTimeMs - playBase, 14010, 'playtime reaches native 14,010 ms');

  // Repeated hide before the next 10 ms frame after show: +12 ms pre-hide + 78 ms hidden + 6 ms pre-hide + 94 ms hidden = +190 ms -> 14,200 ms total.
  h.hideAt(anchor + 14022);
  await h.showAt(anchor + 14100);
  h.hideAt(anchor + 14106);
  await h.showAt(anchor + 14200);
  assertNoHostErrors(h);
  assert.equal(h.session.snapshot().timer2.remainingMs, 180000 - 14200, 'back-to-back hides preserve every pre-hide active fraction');
  assert.equal(h.session.game.playTimeMs - playBase, 14200);
});

test('S02-01 shipped SCR_M_126 pre-tick work: running event chapter timer folds from charged frame head while op28 arm retains real wall anchor', async () => {
  setRoP2FrameSliceMs(50);

  async function reachScene126Timer({ armPreTickMs = 0 } = {}) {
    const h = createEventHideHarness({ sceneId: 126, startClock: 2550 });
    let t = 2550;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while (h.session.game.timer2.limitMs !== 180000 && guard < 400) {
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
      await h.pumpAt(t, { preTickMs: t === 10050 ? armPreTickMs : 0 });
      assertNoHostErrors(h);
    }
    return { h, anchor: t };
  }

  // 1) Already-running chapter timer at anchor + 50 with 20 ms pre-tick work:
  //    hiding at anchor + 75 folds [anchor + 50, anchor + 75] = 25 ms -> 75 ms elapsed (179,925 ms remaining).
  {
    const { h, anchor } = await reachScene126Timer();
    const playBase = h.session.game.playTimeMs;

    await h.pumpAt(anchor + 50, { preTickMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179950);

    h.hideAt(anchor + 75);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179925, 'hide at anchor + 75 reaches native 179,925 ms remaining (75 ms elapsed)');
    assert.equal(h.session.game.playTimeMs - playBase, 75, 'playtime reaches native 75 ms');

    await h.showAt(anchor + 14000);
    await h.pumpAt(anchor + 14010, { preTickMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 165990, 'resumed event frame reaches native 165,990 ms remaining');
    assert.equal(h.session.game.playTimeMs - playBase, 14010, 'playtime reaches native 14,010 ms');
  }

  // 2) Mid-frame op28[3] arm (GameFrame_TimerOn @0x43174 -> MC_knlCurrentTime @0x4318c) after 20 ms pre-tick work:
  //    playtime keeps frameHeadAt (anchor), while chapter timer retains its genuine wall arm (anchor + 20).
  {
    const { h, anchor } = await reachScene126Timer({ armPreTickMs: 20 });
    const playAtArm = h.session.game.playTimeMs;

    h.hideAt(anchor + 45);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179975, 'newly armed chapter timer folds [anchor + 20, anchor + 45] = 25 ms');
    assert.equal(h.session.game.playTimeMs - playAtArm, 45, 'already-running playtime folds [anchor, anchor + 45] = 45 ms');
  }
});

test('S02-01 intra-tick arm/resume anchors: work INSIDE tick before op28, op65, or STimerPause(0) stamps the real operation instant', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Shipped SCR_M_126 fn 0 offset 108 (GameFrame_TimerOn @0x4318c/@0x43198):
  //    tick at 10550, 20 ms work INSIDE tick before op28[3] at 10570, hide at 10595
  //    -> remainingMs = 179,975 (native 25 ms elapsed, NOT pre-tick 45 ms -> 179,955).
  {
    const h = createEventHideHarness({ sceneId: 126, startClock: 3050 });
    let t = 3050;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while (h.session.game.timer2.limitMs !== 180000 && guard < 400) {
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
      await h.pumpAt(t, { intraTickMs: t === 10550 ? 20 : 0 });
      assertNoHostErrors(h);
    }
    assert.equal(t, 10550, 'tick entered at 10550 while op28[3] executed after 20 ms intra-tick work at 10570');
    const playAtArm = h.session.game.playTimeMs;

    h.hideAt(10595);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179975, 'hide at 10595 folds [10570, 10595] = 25 ms -> 179,975 ms remaining');
    assert.equal(h.session.game.playTimeMs - playAtArm, 45, 'already-running playtime folds [10550, 10595] = 45 ms');

    await h.showAt(24570);
    await h.pumpAt(24580);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 165990, 'resumed draw at 24580 reaches native 165,990 ms remaining (14,010 ms elapsed since 10570)');
  }

  // 2) Shipped SCR_M_126 without hide: intra-tick 20 ms offset before op28[3] at 10570
  //    deducts 20 ms on the following 10600 tick ([10570, 10600] = 30 ms -> 179,970 ms remaining).
  {
    const h = createEventHideHarness({ sceneId: 126, startClock: 3050 });
    let t = 3050;
    await h.pumpAt(t);
    let guard = 0;
    while (h.session.game.timer2.limitMs !== 180000 && guard < 400) {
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
      await h.pumpAt(t, { intraTickMs: t === 10550 ? 20 : 0 });
    }
    await h.pumpAt(10600);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179970, 'following tick at 10600 charges only [10570, 10600] = 30 ms');
  }
});

test('S02-01 intra-tick STimer arm/resume on shipped SCR_M_08: op65 at 3870 after 3850 tick folds 25 ms at 3895 and leaves switch 14 unset at 17870', async () => {
  setRoP2FrameSliceMs(50);

  // Shipped SCR_M_08 fn 5 offset 64 (EventMgr_STimerOn @0x3a4a8/@0x3a4b0) and intra-tick STimerPause(0) (@0x3a298/@0x3a2a0):
  // tick at 3850, 20 ms work INSIDE tick before op65 at 3870, hide at 3895 -> 25 ms (NOT 45 ms);
  // show at 17860 / draw at 17870 reaches 14,000 ms (remain 1000 ms -> 1 s > 0) and leaves switch 14 unset,
  // committing switch 14 on the next draw.
  {
    const h = createEventHideHarness({ sceneId: 8, startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      t += 50;
      await h.pumpAt(t);
    }
    assert.equal(h.session.inspect(6), true);
    guard = 0;
    while (h.session.wait !== 'select' && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      t += 50;
      await h.pumpAt(t, { intraTickMs: t === 3850 ? 20 : 0 });
    }
    assert.equal(t, 3850, 'tick entered at 3850 while op65 armed STimer after 20 ms intra-tick work at 3870');
    const playAtArm = h.session.game.playTimeMs;

    h.hideAt(3895);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 25, 'hide at 3895 folds [3870, 3895] = 25 ms (not 45 ms)');
    assert.equal(h.session.game.playTimeMs - playAtArm, 45, 'already-running playtime folds [3850, 3895] = 45 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    await h.showAt(17860);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 13990, 'show at 17860 adds 13,965 ms hidden gap -> 13,990 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    await h.pumpAt(17870);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14000, 'draw at 17870 reaches 14,000 ms (1000 ms remaining -> 1 s > 0)');
    assert.equal(getSwitchSelect(h.session.game, 14), 0, 'switch 14 remains unset at 14,000 ms elapsed');
    assert.equal(h.session.select.closePhase, 0, 'choice stays open at 14,000 ms elapsed');

    // Pause over selectPopup menu, close menu, and resume on 17920 with 20 ms work INSIDE tick before STimerPause(0) at 17940:
    h.session.setSelectTimerPaused(true);
    h.sandbox.rop2Menu.open(-1, { selectPopup: true });
    await h.pumpAt(17920);
    assert.equal(h.session.select.timerElapsedMs, 14000);
    h.sandbox.rop2Menu.close();

    await h.pumpAt(17970, { intraTickMs: 20 }); // STimerPause(0) resumes at 17990
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerPaused, false);
    assert.equal(h.session.select.timerElapsedMs, 14000, 'resume frame charges 0 ms and does not expire at 14,000 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    h.hideAt(17995);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14005, 'hide at 17995 folds [17990, 17995] = 5 ms from intra-tick STimerPause(0) anchor');
    await h.showAt(17995);
    await h.pumpAt(18005);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14015);
    assert.equal(getSwitchSelect(h.session.game, 14), 1, 'subsequent resumed draw past 14,000 ms commits switch 14');
  }
});
