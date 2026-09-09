/** S02-V01 (round 3) — Room chapter-timer polls sample the live chapter clock
 *  through the render poll (including visible work since the frame head) and
 *  advance the chapter clock anchor without double-charging on the next frame
 *  or on a post-poll background hide.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Process @0x458b4 runs input/KeyProc (@0x458e4) and unpauses a
 *     paused chapter clock via GameFrame_TimerPause(0) (@0x4594c) before
 *     MainFrame_Render reaches GameFrame_Render @0x45850.
 *   - GameFrame_Render @0x45850 runs Map_procCamera (@0x45854), Map_drawMap
 *     (@0x45858), and the HUD draws (@0x4585c..@0x45874) before calling
 *     GameFrame_drawTimer(0) at @0x45880.
 *   - GameFrame_drawTimer @0x45108 calls GameFrame_getCurRemainTime @0x43058 at
 *     @0x4511c, whose running arm (@0x4308c..@0x430b8) reads MC_knlCurrentTime
 *     (@0x43094) and returns `limit + start - accum - now`.
 *   - Strict alarm check (@0x4574c..@0x45788) compares that render-time sample
 *     against `minutes * 60000`, disarming both bytes, calling
 *     GameFrame_TimerPause(1) (@0x4579c), and dispatching
 *     EventMgr_checkAndDoEvent(-1, eventId) (@0x457b0). The running expiry arm
 *     re-samples MC_knlCurrentTime at @0x45800 for the @0x457c0 expiry check.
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
import { getSwitchEvent } from '../src/game/state.js';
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

const HOST_FN_NAMES = [
  'rop2VmFn',
  'rop2PollRoomTimerAfterInput',
  'rop2MenuInheritsPlaytime',
  'rop2AccrueInheritedMenuPlaytime',
  'openRoP2NativeMenu',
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

function createRoomPollHarness({ sceneId = 24, startClock = 1000 } = {}) {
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
  let visibleWorkMs = 0;
  const origStepMainFrame = session.stepMainFrame.bind(session);
  session.stepMainFrame = () => {
    const res = origStepMainFrame();
    if (intraTickWorkMs > 0) {
      clock += intraTickWorkMs;
      intraTickWorkMs = 0;
    }
    return res;
  };
  let openMenuDuringKeyProc = false;
  let menuOpen = false;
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
    advanceRoomTick: () => {
      if (visibleWorkMs > 0) {
        clock += visibleWorkMs;
        visibleWorkMs = 0;
      }
      return false;
    },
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
    rop2GameFrameKeyProcFrame: () => {
      if (openMenuDuringKeyProc) {
        openMenuDuringKeyProc = false;
        void sandbox.openRoP2NativeMenu();
      }
    },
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
    latchMenuOpenForNextFrame: () => {
      openMenuDuringKeyProc = true;
    },
    openMenuNow: () => sandbox.openRoP2NativeMenu(),
    closeMenuNow: () => {
      sandbox.rop2Menu.close();
      sandbox.rop2FirstDrawPending = true;
    },
    pumpAt: async (ms, { preTickMs = 0, intraTickMs = 0, workMs = 0 } = {}) => {
      clock = ms;
      preTickWorkMs = preTickMs;
      intraTickWorkMs = intraTickMs;
      visibleWorkMs = workMs;
      sandbox.rop2Pump();
      await flushMicrotasks();
    },
    hideAt: (ms) => {
      clock = ms;
      sandbox.rop2OnAppHide();
    },
    showAt: (ms) => {
      clock = ms;
      sandbox.rop2OnAppShow();
    },
  };
}

function assertNoHostErrors(h) {
  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined, 'no rop2HostError emitted');
  for (const [k, v] of Object.entries(h.sandbox.canvas.dataset)) {
    assert.ok(!k.endsWith('Error'), `unexpected dataset error ${k}=${v}`);
  }
}

async function settleScene24ToAnchoredIdle(startClock = 1000) {
  const h = createRoomPollHarness({ sceneId: 24, startClock });
  let t = startClock;
  await h.pumpAt(t);
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 400) {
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
  }
  // Run the post-retire first idle GameFrame callback so rop2FrameLastSample
  // and rop2.chapterClockSampleAt are cleanly anchored with 0 ms elapsed.
  t += 50;
  await h.pumpAt(t);
  assertNoHostErrors(h);
  assert.equal(h.session.wait, null, 'scene 24 settled to idle GameFrame');
  assert.equal(h.session.game.timer2.limitMs, 600000);
  assert.equal(h.session.game.timer2.paused, false);
  assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
  assert.equal(h.session.game.timer2.tickAlarmEventId, 18);
  const baseElapsed = h.session.game.timer2.elapsedMs;
  const basePlay = h.session.game.playTimeMs;
  return { h, anchor: t - baseElapsed, frameAt: t, baseElapsed, basePlay };
}

test('S02-V01 ELF words: GameFrame_Render polls GameFrame_drawTimer -> GameFrame_getCurRemainTime at render wall time after Process/KeyProc', () => {
  // GameFrame_Process @0x458b4: KeyProc @0x458e4 and TimerPause(0) @0x4594c -> @0x430f4/@0x430f8
  assert.equal(u32(0x458e4), 0xebfffd14, 'bl GameFrame_KeyProc @0x458e4 in GameFrame_Process');
  assert.equal(u32(0x4594c), 0xebfff5db, 'bl GameFrame_TimerPause @0x4594c in GameFrame_Process');
  assert.equal(u32(0x430f4), 0xeb00da9c, 'bl MC_knlCurrentTime @0x430f4 in GameFrame_TimerPause(0)');
  assert.equal(u32(0x430f8), 0xe1c401f8, 'strd r0, [r4, #0x18] @0x430f8 in GameFrame_TimerPause(0)');

  // GameFrame_Render @0x45850: Map_drawMap @0x45858 precedes GameFrame_drawTimer(0) @0x45880
  assert.equal(u32(0x45858), 0xeb006612, 'bl Map_drawMap @0x45858 in GameFrame_Render');
  assert.equal(u32(0x45880), 0xebfffe20, 'bl GameFrame_drawTimer @0x45880 in GameFrame_Render');

  // GameFrame_getCurRemainTime @0x43058: running arm samples MC_knlCurrentTime @0x43094
  assert.equal(u32(0x43094), 0xeb00dab4, 'bl MC_knlCurrentTime @0x43094 in GameFrame_getCurRemainTime');

  // GameFrame_drawTimer @0x45108: entry getCurRemainTime @0x4511c, strict alarm < @0x45788,
  // TimerPause(1) @0x4579c, checkAndDoEvent @0x457b0, and second expiry sample @0x45800
  assert.equal(u32(0x4511c), 0xebfff7cd, 'bl GameFrame_getCurRemainTime @0x4511c in GameFrame_drawTimer');
  assert.equal(u32(0x45788), 0x9a00000c, 'bls #0x457c0 @0x45788 (strict remain < alarmMs)');
  assert.equal(u32(0x4579c), 0xebfff647, 'bl GameFrame_TimerPause @0x4579c on alarm');
  assert.equal(u32(0x457b0), 0xebffe860, 'bl EventMgr_checkAndDoEvent @0x457b0 on alarm');
  assert.equal(u32(0x45800), 0xeb00d0d9, 'bl MC_knlCurrentTime @0x45800 for expiry re-sample');
});

test('S02-V01 shipped SCR_M_24 witness: 119,990 ms at frame head + 20 ms visible work reaches 479,990 ms at render poll and fires function 41', async () => {
  setRoP2FrameSliceMs(50);

  // Verify shipped SCR_M_24 function 0 offsets 121/123 and condition chunk 18.
  const scene24 = scenario.byScene.get(24);
  const chunk0 = scene24.functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(chunk0.hex, { mapId: 24, chunkId: 0 });
  assert.equal(fn0Ins.find((ins) => ins.offset === 121)?.opcode, 28);
  assert.deepEqual(Array.from(fn0Ins.find((ins) => ins.offset === 121)?.operands ?? []), [10]);
  assert.equal(fn0Ins.find((ins) => ins.offset === 123)?.opcode, 29);
  assert.deepEqual(Array.from(fn0Ins.find((ins) => ins.offset === 123)?.operands ?? []), [8, 18]);
  const cond18 = scene24.conditions.chunks.find((c) => c.id === 18);
  assert.equal(cond18?.hex, 'ff020404f503002af5080029');

  // 1) Native witness: frame head at anchor + 119,990, render poll at anchor + 120,010 (+20 ms visible work)
  //    -> remainMs = 479,990 < 480,000, pauses timer, disarms alarm, and queues shipped function 41.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    h.session.effects.length = 0;

    await h.pumpAt(anchor + 119990, { workMs: 20 });
    assert.equal(h.session.game.timer2.elapsedMs, 120010, 'render poll folds 20 ms visible work into elapsedMs');
    assert.equal(h.session.snapshot().timer2.remainingMs, 479990, 'remainingMs matches native 479,990 ms');
    assert.equal(h.session.game.timer2.paused, true, 'alarm calls GameFrame_TimerPause(1)');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, -1, 'alarm disarms _iTimerTickTime');
    assert.equal(h.session.game.timer2.tickAlarmEventId, -1, 'alarm disarms _iTimerTickEvtNum');

    const alarmFx = h.session.effects.find((e) => e.type === 'timerAlarm');
    assert.ok(alarmFx, 'timerAlarm effect emitted on this frame');
    assert.equal(alarmFx.eventId, 18);
    assert.equal(alarmFx.remainMs, 479990);
    assert.notEqual(h.session.wait, null, 'condition chunk 18 queued and started warning function 41');
  }

  // 2) Strict `<` boundary (@0x45784..@0x45788): frame head at anchor + 119,980 + 20 ms work
  //    = 120,000 ms elapsed (480,000 ms remaining == threshold) waits for the next poll.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    await h.pumpAt(anchor + 119980, { workMs: 20 });
    assert.equal(h.session.snapshot().timer2.remainingMs, 480000);
    assert.equal(h.session.game.timer2.paused, false, 'equality does not fire alarm');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
    assert.equal(h.session.wait, null);

    await h.pumpAt(anchor + 120030, { workMs: 0 });
    assert.equal(h.session.snapshot().timer2.remainingMs, 479970);
    assert.equal(h.session.game.timer2.paused, true, 'subsequent poll below threshold fires alarm');
    assert.notEqual(h.session.wait, null);
  }
});

test('S02-V01 chapter render-poll anchor never double-charges across subsequent frames, hides, menu resume, or expiry', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Non-expiring visible work is not double-charged on the next frame OR on a post-poll hide.
  {
    const { h, anchor, basePlay } = await settleScene24ToAnchoredIdle(1000);

    // Frame 1 at anchor + 100 with 20 ms visible work before poll (pollAt = anchor + 120):
    await h.pumpAt(anchor + 100, { workMs: 20 });
    assert.equal(h.session.game.timer2.elapsedMs, 120, 'poll at anchor + 120 includes 20 ms visible work');

    // Frame 2 at anchor + 150 with 0 ms visible work: total must be 150 ms, NOT 170 ms!
    await h.pumpAt(anchor + 150, { workMs: 0 });
    assert.equal(h.session.game.timer2.elapsedMs, 150, 'next frame charges only [120, 150], not [100, 150]');
    assert.equal(h.session.game.playTimeMs - basePlay + (h.session.game.timer2.elapsedMs - 150), h.session.game.playTimeMs - basePlay);

    // Frame 3 at anchor + 200 with 20 ms visible work (pollAt = anchor + 220), then hide at anchor + 235:
    const playAt150 = h.session.game.playTimeMs;
    await h.pumpAt(anchor + 200, { workMs: 20 });
    assert.equal(h.session.game.timer2.elapsedMs, 220);
    h.hideAt(anchor + 235);
    assert.equal(h.session.game.timer2.elapsedMs, 235, 'post-poll hide folds only [220, 235] = 15 ms onto chapter');
    assert.equal(h.session.game.playTimeMs - playAt150, 85, 'playtime folds [150, 200] + [200, 235] = 85 ms');

    // Show at anchor + 1235 and run resumed frame (arm at 1235, fire at 1285 with 10 ms visible work -> +60 ms):
    h.showAt(anchor + 1235);
    await h.pumpAt(anchor + 1235);
    await h.pumpAt(anchor + 1285, { workMs: 10 });
    assert.equal(h.session.game.timer2.elapsedMs, 295, 'resumed frame adds 50 + 10 ms with no stale deduction');
  }

  // 2) Resume frame after GameFrame-origin menu: GameFrame_Process TimerPause(0) unpauses at frame head,
  //    and the same frame's 20 ms visible work before drawTimer is included at the render poll.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    await h.pumpAt(anchor + 100, { workMs: 0 });
    const elapsedBeforeMenu = h.session.game.timer2.elapsedMs;
    await h.openMenuNow();
    assert.equal(h.session.game.timer2.paused, true);
    await h.pumpAt(anchor + 150); // menu frame (paused)
    h.closeMenuNow();
    await h.pumpAt(anchor + 200, { workMs: 20 }); // GameFrame_Process resumes at 200, drawTimer polls at 220
    assert.equal(h.session.game.timer2.paused, false);
    assert.equal(h.session.game.timer2.elapsedMs, elapsedBeforeMenu + 20, 'resume frame counts its 20 ms visible work');
  }

  // 3) Input-before-poll order preserved, and visible work crossing total limit triggers expiry on that frame.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    h.session.game.timer2.tickAlarmMinutes = -1;
    h.session.game.timer2.tickAlarmEventId = -1;

    // KeyProc opening menu on the deadline frame suppresses drawTimer poll:
    h.latchMenuOpenForNextFrame();
    await h.pumpAt(anchor + 599990, { workMs: 20 });
    assert.equal(getSwitchEvent(h.session.game, 44), 0, 'KeyProc menu open prevents expiry poll');
    h.closeMenuNow();

    // Unpaused idle frame starting 10 ms before 600,000 ms and spending 15 ms visible work expires now:
    await h.pumpAt(anchor + 600040, { workMs: 15 }); // resume frame unpauses at 600040; elapsed was 599990 + 15 = 600005
    assertNoHostErrors(h);
    assert.equal(getSwitchEvent(h.session.game, 44), 1, 'visible work crossing limitMs sets expiry bit 44');
    assert.equal(h.session.game.timer2.limitMs, 0, 'GameFrame_TimerOff disarmed expired timer');
  }
});

test('S02-V01 shipped SCR_M_24 pre-tick + post-tick work: 119,970 ms at frame head + 20 ms pre-tick + 20 ms post-tick reaches 479,990 ms and dispatches chunk 18', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Reviewer witness (GameFrame_Render @0x45850 -> GameFrame_drawTimer @0x45880 -> GameFrame_getCurRemainTime @0x43058):
  //    frame head at anchor + 119,970 + 20 ms pre-tick work + 20 ms post-tick work
  //    -> elapsed 120,010 ms / remaining 479,990 ms, pauses timer, disarms alarm, dispatches chunk 18 (function 41).
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    h.session.effects.length = 0;

    await h.pumpAt(anchor + 119970, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 120010, 'render poll folds both 20 ms pre-tick and 20 ms post-tick work');
    assert.equal(h.session.snapshot().timer2.remainingMs, 479990, 'remainingMs reaches native 479,990 ms (not 480,010 ms)');
    assert.equal(h.session.game.timer2.paused, true, 'GameFrame_drawTimer @0x4579c pauses timer on alarm');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, -1);
    assert.equal(h.session.game.timer2.tickAlarmEventId, -1);

    const alarmFx = h.session.effects.find((e) => e.type === 'timerAlarm');
    assert.ok(alarmFx, 'timerAlarm effect emitted');
    assert.equal(alarmFx.eventId, 18);
    assert.equal(alarmFx.remainMs, 479990);
    assert.notEqual(h.session.wait, null, 'condition chunk 18 dispatched shipped function 41');
  }

  // 2) Strict `<` equality boundary (@0x45784..@0x45788) with pre-tick + post-tick work:
  //    anchor + 119,960 + 20 ms pre-tick + 20 ms post-tick = 120,000 ms elapsed / 480,000 ms remaining -> no alarm.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    await h.pumpAt(anchor + 119960, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 480000);
    assert.equal(h.session.game.timer2.paused, false, 'equality at 480,000 ms does not fire alarm');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
    assert.equal(h.session.wait, null);
  }

  // 3) Alarm precedes expiry when a single render poll crosses both thresholds (@0x45744 then @0x457c0):
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    h.session.effects.length = 0;

    await h.pumpAt(anchor + 599970, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    const timerFxTypes = h.session.effects
      .filter((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry')
      .map((e) => e.type);
    assert.deepEqual(timerFxTypes, ['timerAlarm', 'timerExpiry'], 'GameFrame_drawTimer runs alarm (@0x45744) before expiry (@0x457c0)');
    assert.equal(getSwitchEvent(h.session.game, 44), 1);
    assert.equal(h.session.game.timer2.limitMs, 0);
  }

  // 4) Exact supplement deduction on the next tick and genuine resume anchor retention:
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);

    // Running timer: anchor + 100 + 20 ms pre-tick + 20 ms post-tick = 140 ms (40 ms supplement);
    // next frame at anchor + 150 deducts that exact 40 ms supplement -> 150 ms total.
    await h.pumpAt(anchor + 100, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 140, 'running timer supplements 40 ms at render poll');

    await h.pumpAt(anchor + 150, { preTickMs: 0, workMs: 0 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 150, 'next tick deducts exact 40 ms render supplement');

    // Menu pause + resume frame with pre-tick + post-tick work:
    // GameFrame_Process TimerPause(0) (@0x4594c) resumes at anchor + 270 (250 + 20 ms pre-tick),
    // so render poll at anchor + 290 (+20 ms post-tick) charges only the 20 ms post-resume work,
    // and next frame at anchor + 300 (+15 ms pre-tick + 10 ms post-tick -> poll at 325) reaches +55 ms since 270.
    const elapsedBeforeMenu = h.session.game.timer2.elapsedMs;
    await h.openMenuNow();
    assert.equal(h.session.game.timer2.paused, true);
    await h.pumpAt(anchor + 200, { preTickMs: 10 });
    assertNoHostErrors(h);
    h.closeMenuNow();

    await h.pumpAt(anchor + 250, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.paused, false);
    assert.equal(h.session.game.timer2.elapsedMs, elapsedBeforeMenu + 20, 'resume frame retains real TimerPause(0) anchor (270) and supplements [270, 290] = 20 ms');

    await h.pumpAt(anchor + 300, { preTickMs: 15, workMs: 10 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, elapsedBeforeMenu + 55, 'following frame reaches exact [270, 325] = 55 ms since resume');
  }
});

test('S02-V01 intra-tick TimerPause(0) resume on shipped SCR_M_24: resume at 5720 after 5700 tick accrues 20 ms at 5740 and holds 480,000 ms equality at 125670', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Reviewer witness (GameFrame_Process @0x4594c -> GameFrame_TimerPause(0) @0x430f4/@0x430f8):
  //    50 ms banked at 5600 before normal menu open, menu frame at 5650, menu close,
  //    resume frame/tick at 5700, actual TimerPause(0) after 20 ms intra-tick process work at 5720,
  //    render poll after another 20 ms at 5740 -> accrues 20 ms (70 ms total, NOT 40 ms -> 90 ms).
  //    Subsequent draw polling at 125670 (50 + (125670 - 5720) = 120,000 ms elapsed) holds remaining
  //    480,000 ms with no alarm, and the next poll crosses < 480,000 ms to dispatch chunk 18.
  {
    const { h, frameAt, baseElapsed } = await settleScene24ToAnchoredIdle(1000);
    assert.equal(frameAt, 5600);
    assert.equal(baseElapsed, 50, '50 ms banked before menu open');
    h.session.effects.length = 0;

    await h.openMenuNow();
    assert.equal(h.session.game.timer2.paused, true);
    await h.pumpAt(5650);
    assert.equal(h.session.game.timer2.elapsedMs, 50);
    h.closeMenuNow();

    await h.pumpAt(5700, { intraTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.paused, false);
    assert.equal(
      h.session.game.timer2.elapsedMs - baseElapsed,
      20,
      'resume at 5720 + render at 5740 accrues 20 ms since resume (not 40 ms from pre-tick 5700)',
    );
    assert.equal(h.session.snapshot().timer2.remainingMs, 599930);

    // Draw polling at 125670 (frame head 125650 + 20 ms render work -> 125670):
    // 50 + (125670 - 5720) = 120,000 ms elapsed -> 480,000 ms remaining (strict `<` does not fire alarm).
    await h.pumpAt(125650, { workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 480000, 'draw at 125670 reaches exact native 480,000 ms remaining');
    assert.equal(h.session.game.timer2.paused, false, '480,000 ms equality does not fire alarm');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
    assert.equal(h.session.wait, null, 'chunk 18 is not dispatched at 125670');

    // Following frame at 125700 crosses < 480,000 ms and dispatches condition chunk 18 (function 41):
    await h.pumpAt(125700);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 479970);
    assert.equal(h.session.game.timer2.paused, true);
    assert.equal(h.session.effects.find((e) => e.type === 'timerAlarm')?.eventId, 18);
    assert.notEqual(h.session.wait, null, 'chunk 18 dispatched on next poll below 480,000 ms');
  }

  // 2) Next-tick deduction and post-poll hide after intra-tick TimerPause(0) resume:
  //    5700 tick -> 5720 resume -> 5740 poll (70 ms); next tick at 5750 deducts both 20 ms intra-tick
  //    offset and 20 ms render supplement -> 80 ms total; post-poll hide at 5765 folds [5750, 5765] = 15 ms -> 95 ms.
  {
    const { h } = await settleScene24ToAnchoredIdle(1000);
    await h.openMenuNow();
    await h.pumpAt(5650);
    h.closeMenuNow();

    await h.pumpAt(5700, { intraTickMs: 20, workMs: 20 });
    assert.equal(h.session.game.timer2.elapsedMs, 70);

    await h.pumpAt(5750, { workMs: 0 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 80, 'next tick at 5750 reaches exact 50 + (5750 - 5720) = 80 ms');

    h.hideAt(5765);
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 95, 'hide at 5765 reaches exact 50 + (5765 - 5720) = 95 ms');
  }
});
