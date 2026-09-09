/** S05-02 (round 5) — A timer-pausing input that leaves GameFrame as the
 *  active MainFrame owner still polls alarm and expiry in that frame's
 *  GameFrame_Render -> GameFrame_drawTimer(0), using banked elapsed with zero
 *  post-pause accrual.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Process @0x458b4:
 *     0x458bc..0x458c4 -> 0x45948..0x4594c resumes a previously paused chapter
 *     timer at the START of Process, then runs touch (0x458d8..0x458e0) and
 *     GameFrame_KeyProc (0x458e4 -> @0x44d3c). At 0x44f94..0x44fac, `*` calls
 *     GameFrame_TimerPause(1) (@0x430c0) before testing `_isSituOn`, retaining
 *     GameFrame ownership when `_isSituOn == 0`.
 *   - GameFrame_Render @0x45850:
 *     0x4587c `mov r0, #0`; 0x45880 `bl GameFrame_drawTimer` (@0x45108).
 *   - GameFrame_drawTimer @0x45108:
 *     0x4511c calls GameFrame_getCurRemainTime (@0x43058, paused arm returns
 *     `limitMs - bankedElapsed`); 0x45124..0x4513c checks `paused` (`[r4,#0x28]`)
 *     and loads banked `[r4,#0x20]` into `[sp,#0x50]` without calling
 *     MC_knlCurrentTime (@0x45800). With `loaded != 0` and `limitMs != 0`
 *     (0x45140..0x45158), drawTimer still runs:
 *       - 0x4574c..0x457bc: strict mode-0 alarm (`remain < minutes * 60000`),
 *         disarming minute/event bytes and dispatching `EventMgr_checkAndDoEvent(-1, evt)`.
 *       - 0x457c0..0x45834: expiry (`elapsed >= limitMs`), setting switch 44 = 1,
 *         calling GameFrame_TimerOff (@0x43224), and tail-calling
 *         `EventMgr_checkAndDoEvent(-1, 13)`.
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
import { getSwitchEvent } from '../src/game/state.js';
import { getEachMapSitu } from '../src/game/rop2/state2.js';
import {
  ROP2_KEY,
  ROP2_NOKEY,
  rop2KeyIntent,
} from '../src/ui/rop2/keys.js';
import {
  ROP2_GF_DEFERRED_KEYS,
  createRoP2KeyLatch,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyProcTail,
  rop2TakeTouchPoint,
} from '../src/ui/rop2/keylatch.js';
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
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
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
  const phoff = BIN.readUInt32LE(0x1c);
  const phentsize = BIN.readUInt16LE(0x2a);
  const phnum = BIN.readUInt16LE(0x2c);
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
  'rop2GameFrameOwnsKeys',
  'rop2WorldCameraState',
  'rop2SituOn',
  'rop2IdleSituEvent',
  'rop2GameFrameKeyArm',
  'rop2GameFrameKeyProcFrame',
  'rop2PollRoomTimerAfterInput',
  'rop2GameSlice',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
];
const HOST_DECLS = extractDeclarations(APP_SRC, HOST_FN_NAMES);

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

function enterScene24Idle(session) {
  // Shipped route: SCR_M_23 function 21 executes opcode 77(9, 0) at +178 then
  // opcode 46(24) at +183; SCR_M_24 function 0 arms 10 minutes at +121 and
  // alarm (8, 18) at +123 without enabling situation.
  session.loadMap(23);
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 2000) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  session.execute({ id: 21, pc: 178 }, { opcode: 77, operands: [9, 0], offset: 178 });
  session.execute({ id: 21, pc: 183 }, { opcode: 46, operands: [24], offset: 183 });
  guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 2000) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

function createWorldTimerPollHarness({ startClock = 100000 } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  enterScene24Idle(session);

  let clock = startClock;
  let preKeyProcMs = 0;
  let postKeyProcMs = 0;
  let menuOpen = false;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();

  const rop2 = {
    session,
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: startClock,
    frameSampleAt: startClock,
    selectClockSampleAt: 0,
    chapterClockSampleAt: startClock,
    lastSliceMs: 50,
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
      if (postKeyProcMs > 0) {
        clock += postKeyProcMs;
        postKeyProcMs = 0;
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
    String,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer: { present: () => {} },
    hostCtx: { gameTickMs: 50 },
    rop2,
    getEachMapSitu,
    ROP2_NOKEY,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_DIR: { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 },
    ROP2_TRIGGER_ENTRY: 255,
    rop2KeyIntent,
    rop2KeyLatch: keyLatch,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    rop2TakeTouchPoint,
    rop2DrainWorldDispatch: async () => {},
    rop2IdleCursorStep: () => 'step',
    rop2IdlePressOk: async () => 'ok',
    rop2IdleCursorReset: () => 'reset',
    rop2WorldQuikSave: () => 'quicksave',
    rop2OpenQuickMenu: () => 'quickmenu:refused',
    openRoP2NativeMenu: async () => {
      menuOpen = true;
      return true;
    },
    openRoP2ShortMenu: async () => {
      menuOpen = true;
      return 'short-menu-1';
    },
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
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup: false }),
      advanceNetManage: () => {},
      networkHide: () => {},
    },
    rop2Qm: { open: false },
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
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
    rop2RenderOwnedEventPending: false,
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
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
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
    rop2EventTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {
      if (preKeyProcMs > 0) {
        clock += preKeyProcMs;
        preKeyProcMs = 0;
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
    rop2WorldSaveAdvance: () => false,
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
    keyLatch,
    setClock: (ms) => { clock = ms; },
    setMenuOpen: (v) => { menuOpen = v; },
    latchKeyAt: (code, ms) => {
      clock = ms;
      return rop2GameFrameKeyPressed(keyLatch, code, ms, ms);
    },
    pumpAt: async (ms, { keyProcOffsetMs = 0, renderOffsetMs = 0 } = {}) => {
      clock = ms;
      preKeyProcMs = keyProcOffsetMs;
      postKeyProcMs = renderOffsetMs;
      sandbox.rop2Pump();
      await flushMicrotasks();
    },
  };
}

test('S05-02 ELF words: GameFrame_Render calls drawTimer(0) after Process KeyProc; paused drawTimer polls alarm and expiry from banked elapsed', () => {
  // GameFrame_Process @0x458b4: resumes at head (@0x458bc..0x458c4 -> @0x45948), then calls KeyProc @0x458e4
  assert.equal(u32(0x458bc), 0xe5d03028, '0x458bc: ldrb r3, [r0, #0x28] (paused at Process start)');
  assert.equal(u32(0x458e4), 0xebfffd14, '0x458e4: bl GameFrame_KeyProc (@0x44d3c)');
  // GameFrame_Render @0x45850: calls GameFrame_drawTimer(0) @0x45880
  assert.equal(u32(0x4587c), 0xe3a00000, '0x4587c: mov r0, #0');
  assert.equal(u32(0x45880), 0xebfffe20, '0x45880: bl GameFrame_drawTimer (@0x45108)');
  // GameFrame_drawTimer @0x45108: paused arm loads banked [r4, #0x20] without MC_knlCurrentTime
  assert.equal(u32(0x45124), 0xe5d43028, '0x45124: ldrb r3, [r4, #0x28] (paused)');
  assert.equal(u32(0x45134), 0x0a0001af, '0x45134: beq #0x457f8 (unpaused -> sample clock)');
  assert.equal(u32(0x45138), 0xe1c402d0, '0x45138: ldrd r0, r1, [r4, #0x20] (banked elapsed)');
  assert.equal(u32(0x4513c), 0xe1cd05f0, '0x4513c: strd r0, r1, [sp, #0x50]');
  // Mode-0 alarm check @0x4574c..0x457bc and expiry tail @0x457c0..0x45834 have no pause guard
  assert.equal(u32(0x457b0), 0xebffe860, '0x457b0: bl EventMgr_checkAndDoEvent (-1, alarmEvt)');
  assert.equal(u32(0x457d4), 0xe3a0002c, '0x457d4: mov r0, #0x2c (switch 44)');
  assert.equal(u32(0x457dc), 0xebfff10c, '0x457dc: bl GameData_setSwitchEvent (44, 1)');
  assert.equal(u32(0x457e0), 0xebfff68f, '0x457e0: bl GameFrame_TimerOff (@0x43224)');
  assert.equal(u32(0x457e8), 0xe3a0100d, '0x457e8: mov r1, #0xd (event 13)');
  assert.equal(u32(0x457f4), 0xeaffe84f, '0x457f4: b EventMgr_checkAndDoEvent (-1, 13)');
});

test('S05-02 production rop2Pump deadline frame: disabled * pausing at 600,000 / 600,000 still fires switch 44, TimerOff, and event 13 in that frame', async () => {
  setRoP2FrameSliceMs(50);
  try {
    const h = createWorldTimerPollHarness({ startClock: 100000 });
    await h.pumpAt(100000);
    assert.equal(h.session.wait, null);
    assert.equal(h.sandbox.rop2SituOn(), false, 'room 9 situation icon disabled from SCR_M_23 fn 21');
    assert.equal(h.session.game.timer2.limitMs, 600000);

    // Position running timer 50 ms before the 600,000 ms deadline (alarm already consumed earlier).
    h.session.game.timer2.tickAlarmMinutes = -1;
    h.session.game.timer2.tickAlarmEventId = -1;
    h.session.game.timer2.elapsedMs = 599950;
    h.session.game.timer2.paused = false;

    // Latch '*' before the due frame at 100,050: Process ticks +50 ms to 600,000,
    // KeyProc '*' pauses the timer with situation disabled (retaining GameFrame),
    // and GameFrame_Render -> drawTimer(0) must expire the timer in THIS frame.
    assert.equal(h.latchKeyAt(ROP2_KEY.STAR, 100010), true);
    await h.pumpAt(100050);

    assert.equal(h.sandbox.canvas.dataset.rop2SoftkeyTap, 'key:*:consume-situ-off');
    assert.equal(getSwitchEvent(h.session.game, 44), 1, 'expiry set switch 44 = 1 on the paused render');
    assert.equal(h.session.game.timer2.loaded, false, 'GameFrame_TimerOff unloaded the HUD');
    assert.equal(h.session.game.timer2.limitMs, 0, 'GameFrame_TimerOff cleared limitMs');
    assert.equal(h.session.funcQueue[0]?.id, 40, 'EventMgr_checkAndDoEvent(-1, 13) queued SCR_M_24 function 40');
    assert.notEqual(h.session.wait, null, 'expiry event owns EventMgr immediately');
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S05-02 production KeyProc + rop2PollRoomTimerAfterInput at 479,999 ms remaining: disabled * pause still disarms 8-minute alarm and dispatches event 18', async () => {
  const h = createWorldTimerPollHarness({ startClock: 200000 });
  assert.equal(h.sandbox.rop2SituOn(), false);
  assert.equal(h.session.game.timer2.limitMs, 600000);
  assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
  assert.equal(h.session.game.timer2.tickAlarmEventId, 18);

  // At 120,001 ms elapsed / 600,000 ms limit (479,999 ms remaining < 480,000 ms),
  // KeyProc '*' pauses the timer at 200,000 while retaining GameFrame, and
  // GameFrame_Render runs at 200,014 (+14 ms post-pause).
  h.session.game.timer2.elapsedMs = 120001;
  h.session.game.timer2.paused = false;
  h.session.setWallClockNow(null);
  h.rop2.frameSampleAt = 200000;
  h.rop2.chapterClockSampleAt = 200000;
  h.rop2.lastClockSampleAt = 200000;

  assert.equal(h.latchKeyAt(ROP2_KEY.STAR, 200000), true);
  assert.equal(h.sandbox.rop2GameFrameKeyProcFrame(h.session.snapshot()), '*-pending');
  await flushMicrotasks();
  assert.equal(h.session.game.timer2.paused, true);
  assert.equal(h.session.game.timer2.elapsedMs, 120001);

  h.setClock(200014);
  const polled = h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot());
  assert.equal(polled, true, 'GameFrame_Render drawTimer polled the paused chapter timer');
  assert.equal(h.session.game.timer2.tickAlarmMinutes, -1, '8-minute alarm disarmed (@0x45798)');
  assert.equal(h.session.game.timer2.tickAlarmEventId, -1, 'alarm event id disarmed (@0x457bc)');
  assert.equal(
    h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs,
    479999,
    'paused drawTimer kept exact 479,999 ms banked remaining with zero post-pause accrual',
  );
  assert.equal(h.session.funcQueue[0]?.id, 41, 'condition 18 dispatched SCR_M_24 function 41');
  assert.notEqual(h.session.wait, null, 'event 18 started in the same frame');
});

test('S05-02 paused world poll adds zero post-pause wall time when not due and respects menu / QuickMenu / QuikSave / EventMgr owner gates', async () => {
  const h = createWorldTimerPollHarness({ startClock: 300000 });
  h.session.game.timer2.tickAlarmMinutes = -1;
  h.session.game.timer2.tickAlarmEventId = -1;
  h.session.game.timer2.elapsedMs = 599990; // 10 ms short of 600,000 ms deadline
  h.session.game.timer2.paused = false;
  h.session.setWallClockNow(null);
  h.rop2.frameSampleAt = 300000;
  h.rop2.chapterClockSampleAt = 300000;

  // Disabled '*' at 300,000 pauses at 599,990 ms; +30 ms of render delay must NOT accrue or expire!
  assert.equal(h.latchKeyAt(ROP2_KEY.STAR, 300000), true);
  assert.equal(h.sandbox.rop2GameFrameKeyProcFrame(h.session.snapshot()), '*-pending');
  await flushMicrotasks();
  assert.equal(h.session.game.timer2.paused, true);
  assert.equal(h.session.game.timer2.elapsedMs, 599990);

  h.setClock(300030);
  assert.equal(h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot()), false);
  assert.equal(h.session.game.timer2.elapsedMs, 599990, 'zero post-pause accrual during GameFrame_Render');
  assert.equal(h.session.game.timer2.loaded, true);
  assert.equal(getSwitchEvent(h.session.game, 44), 0);

  // At exact deadline (600,000 / 600,000) while paused, non-GameFrame owners suppress drawTimer:
  h.session.game.timer2.elapsedMs = 600000;
  h.setMenuOpen(true);
  assert.equal(h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot()), false, 'GameMenu suppresses poll');
  h.setMenuOpen(false);

  h.rop2.menuLoading = { seq: 1 };
  assert.equal(h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot()), false, 'cold menuLoading suppresses poll');
  h.rop2.menuLoading = null;

  h.sandbox.rop2Qm.open = true;
  assert.equal(h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot()), false, 'QuickMenu suppresses poll');
  h.sandbox.rop2Qm.open = false;

  h.sandbox.rop2WorldSaveStep = 3;
  assert.equal(h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot()), false, 'QuikSave owns its own poll');
  h.sandbox.rop2WorldSaveStep = 0;

  // Enabled situation '*' installs EventMgr (condition 11 -> function 39), replacing GameFrame_Render:
  h.session.execute({ id: 35, pc: 103 }, { opcode: 77, operands: [28, 1], offset: 103 });
  h.session.tick(0);
  h.session.game.timer2.elapsedMs = 600000;
  h.session.game.timer2.paused = false;
  h.rop2.chapterClockSampleAt = 400000;
  h.setClock(400000);
  assert.equal(await h.sandbox.rop2IdleSituEvent(), 'world:situ:dispatched');
  assert.equal(h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot()), false, 'EventMgr owner suppresses GameFrame poll');
  assert.equal(getSwitchEvent(h.session.game, 44), 0, 'installed EventMgr was not clobbered by expiry');
});
