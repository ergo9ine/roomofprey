/** S05-02: Idle-room Hide and Show collapse distinct clock samples.
 *
 *  Native reference:
 *  - GameFrame_ShowNotify @0x43138:
 *      0x43140 bl SM_PlayBg(1) @0x71618
 *      0x43144 mov r0, #0
 *      0x43148 bl GameFrame_PlaytimePause @0x42f98
 *      0x4314c mov r0, #0
 *      0x43154 b  GameFrame_TimerPause @0x430c0
 *  - GameFrame_PlaytimePause @0x42f98:
 *      0x42fc8 bl MC_knlCurrentTime @0x79b6c
 *      0x42fcc strd r0, r1, [r5, #0x30] (anchors playtime resume)
 *  - GameFrame_TimerPause @0x430c0:
 *      0x430f4 bl MC_knlCurrentTime @0x79b6c
 *      0x430f8 strd r0, r1, [r4, #0x18] (anchors chapter timer resume)
 *  - MC_knlCurrentTime @0x79b6c -> MIDASKernelManager::currentTime @0x80a14:
 *      0x80a20 bl ftime PLT @0x1d89c
 *    Fresh host time is sampled for each pause/resume edge.
 *  - GameFrame_getCurRemainTime @0x43058 running arm:
 *      0x4308c ldrd r6, r7, [r0, #0x10] (limit)
 *      0x43090 ldrd r8, sb, [r0, #0x18] (start anchor)
 *      0x43094 bl MC_knlCurrentTime @0x79b6c
 *      0x43098 ldrd r4, r5, [r4, #0x20] (accum bank)
 *      0x4309c adds r2, r8, r6 (start + limit)
 *      0x430a4 subs r2, r2, r4 (- accum)
 *      0x430ac subs r2, r2, r0 (- currentTime)
 *    Returns limit + start - accum - currentTime.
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
import { createRoP2KeyLatch, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import {
  getRoP2FrameSliceMs,
  setRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';
import { extractFunction, APP_SRC } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);

test('S05-02 native words: GameFrame_ShowNotify calls GameFrame_PlaytimePause then GameFrame_TimerPause, each sampling MC_knlCurrentTime', () => {
  // GameFrame_ShowNotify @0x43138
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4313c)), 0xe3a00001, 'mov r0, #1 @0x4313c');
  assert.equal(branchTarget(BIN, 0x43140), 0x71618, 'bl SM_PlayBg @0x43140');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x43144)), 0xe3a00000, 'mov r0, #0 @0x43144');
  assert.equal(branchTarget(BIN, 0x43148), 0x42f98, 'bl GameFrame_PlaytimePause @0x43148');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4314c)), 0xe3a00000, 'mov r0, #0 @0x4314c');
  assert.equal(branchTarget(BIN, 0x43154), 0x430c0, 'b GameFrame_TimerPause @0x43154');

  // GameFrame_PlaytimePause @0x42f98 resume arm (r0 == 0 @0x42fc8) calls MC_knlCurrentTime
  assert.equal(branchTarget(BIN, 0x42fc8), 0x79b6c, 'bl MC_knlCurrentTime @0x42fc8 in GameFrame_PlaytimePause resume');
  // strd r0, r1, [r5, #0x30] @0x42fcc
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x42fcc)), 0xe1c503f0, 'strd r0, r1, [r5, #0x30] @0x42fcc');

  // GameFrame_TimerPause @0x430c0 resume arm (r0 == 0 @0x430f4) calls MC_knlCurrentTime
  assert.equal(branchTarget(BIN, 0x430f4), 0x79b6c, 'bl MC_knlCurrentTime @0x430f4 in GameFrame_TimerPause resume');
  // strd r0, r1, [r4, #0x18] @0x430f8
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430f8)), 0xe1c401f8, 'strd r0, r1, [r4, #0x18] @0x430f8');

  // GameFrame_getCurRemainTime @0x43058 running arm reads MC_knlCurrentTime and calculates limit + start - accum - now
  assert.equal(branchTarget(BIN, 0x43094), 0x79b6c, 'bl MC_knlCurrentTime @0x43094 in GameFrame_getCurRemainTime');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4309c)), 0xe0982006, 'adds r2, r8, r6 @0x4309c (start + limit)');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430a4)), 0xe0522004, 'subs r2, r2, r4 @0x430a4 ((start + limit) - accum)');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430ac)), 0xe0522000, 'subs r2, r2, r0 @0x430ac (((start + limit) - accum) - now)');
});

test('S05-02 host production route: idle app-show samples playtime and chapter timer independently in native order', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.game.playTimeMs = 500000;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 500000,
    paused: true,
    loaded: true,
    tickAlarmMinutes: 8,
    tickAlarmEventId: 17,
  };

  const callLog = [];
  const samples = [
    1000003, // playtimeResumeNow (PlaytimePause(0) @0x42fc8)
    1000007, // timerResumeNow (TimerPause(0) @0x430f4)
    1000008, // MC_knlSetTimer arm @0x79bb4 (fresh read, due 1000018)
    1000000, // timerLoop gate @0x80a6c; 1000010 is not > 1000018
    1001000, // hideNow (PlaytimePause(1))
    1001004, // timerPauseNow (TimerPause(1))
    1001100, // extra / fallback
  ];
  let sampleIdx = 0;
  const mockDate = {
    now: () => {
      const val = samples[sampleIdx] ?? 1001100;
      sampleIdx += 1;
      return val;
    },
  };

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: true,
    rop2HostBoundary: null,
    rop2ResumeInputHeld: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2FrameBusy: false,
    getRoP2FrameSliceMs: () => 50,
    rop2GameSlice: () => true,
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    rop2ResumeInputFrameDone: () => {},
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2OptOverlay: null,
    rop2EventHiddenAt: null,
    rop2MiniHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    renderer: { presentation: { invalidate() {} } },
    hostCtx: { gameTickMs: 50 },
    setRoP2FrameSliceMs: () => {},
    canvas: { dataset: {} },
    rop2Host: { title: { showNotify() {}, hideNotify() {} }, audio: { resume() {}, suspend() {} } },
    rop2: {
      session,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      playtimePaused: true,
      appHidden: true,
      collSaveBusy: false,
    },
    rop2VmFn: (name) => {
      callLog.push(name);
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`rop2 world input MISSING: ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
  };

  const showSrc = extractFunction(APP_SRC, 'rop2OnAppShow');
  const hideSrc = extractFunction(APP_SRC, 'rop2OnAppHide');
  const frameSrc = extractFunction(APP_SRC, 'rop2FrameOwnerOnce');
  const runner = new Function('scope', `with (scope) {
    ${showSrc};
    ${hideSrc};
    ${frameSrc};
    return { show: rop2OnAppShow, hide: rop2OnAppHide, frame: rop2FrameOwnerOnce };
  }`)(scope);

  runner.show();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await runner.frame(1000000);

  // Playtime resumed first at sample 1000003 (PlaytimePause(0))
  assert.equal(scope.rop2.gameplayResumeAt, 1000003, 'rop2.gameplayResumeAt receives separate playtime sample');
  assert.equal(scope.rop2.playtimePaused, false, 'playtime is unpaused');

  // Chapter timer resumed second at sample 1000007 (TimerPause(0))
  assert.equal(scope.rop2.chapterClockSampleAt, 1000007, 'rop2.chapterClockSampleAt receives separate chapter sample');
  assert.equal(session.game.timer2.paused, false, 'chapter timer is unpaused');

  // Now perform Hide:
  runner.hide();

  // Playtime accrued: 1001000 - 1000003 = 997 ms (500000 + 997 = 500997 ms)
  assert.equal(session.game.playTimeMs, 500997, 'playtime accrued using distinct playtime resume anchor');

  // Chapter timer accrued: 1001004 - 1000007 = 997 ms (500000 + 997 = 500997 ms)
  // If chapStart had fallen back to gameplayResumeAt (1000003), it would be 1001004 - 1000003 = 1001 ms.
  assert.equal(session.game.timer2.elapsedMs, 500997, 'chapter timer accrued using distinct chapter resume anchor');
});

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
const HOST_DECLS = extractDeclarations(APP_SRC, HOST_FN_NAMES);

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

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

function createRoomPollHarness({ sceneId = 26, startClock = 1000 } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(sceneId);

  let clock = startClock;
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
      isOpen: () => false,
      open: () => {},
      close: () => {},
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup: false }),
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
    pumpAt: async (ms) => {
      clock = ms;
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

test('S05-02 host production route: Show carries independently sampled anchors into first gameplay frame, preserving chapter remaining time until deadline expiry', async () => {
  const epoch = 1700000000000;
  const h = createRoomPollHarness({ sceneId: 26, startClock: epoch + 1000 });
  let t = epoch + 1000;
  for (let i = 0; i < 500; i += 1) {
    if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else if (h.session.wait === 'select') h.session.respondSelect(0);
    await h.pumpAt(t);
    if (h.session.wait === null && !h.session.funcQueue.length && i > 0) break;
    t += 50;
  }
  assert.equal(h.session.wait, null, 'shipped scene 26 settles to idle');
  assert.equal(h.session.funcQueue.length, 0);

  Object.assign(h.session.game.timer2, {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 599900,
    paused: true,
    tickAlarmMinutes: 0,
    tickAlarmEventId: 0,
  });
  h.session.game.playTimeMs = 599900;
  h.session.playTimePaused = true;
  h.rop2.playtimePaused = true;
  h.sandbox.rop2AppHidden = true;
  h.rop2.appHidden = true;

  // PlaytimePause @0x42fc8, TimerPause @0x430f4, MC_knlSetTimer @0x79bb4 and
  // timerLoop @0x80a6c each read the clock. Arm and gate stay on the chapter
  // sample so this call rejects; the pump below is the first admitted frame.
  const showReads = [epoch + 1000000, epoch + 1000003, epoch + 1000003, epoch + 1000003];
  let now = epoch + 1000100;
  h.sandbox.Date = { now: () => (showReads.length ? showReads.shift() : now) };

  // Production Show:
  h.showAt(epoch + 1000000);
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await h.sandbox.rop2FrameOwnerOnce(epoch + 1000000);
  assert.equal(h.rop2.gameplayResumeAt, epoch + 1000000, 'playtime resume anchor stamped at show');
  assert.equal(h.rop2.chapterClockSampleAt, epoch + 1000003, 'chapter resume anchor stamped at show');

  // First post-resume pump at now = epoch + 1000100 (100 ms after showAt, 97 ms after chapter anchor):
  await h.pumpAt(now);

  const remaining = h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs;
  // Native rule (GameFrame_getCurRemainTime @0x43058):
  // limit (600000) + chapterAnchor (1000003) - bank (599900) - now (1000100) = 3 ms.
  assert.equal(remaining, 3, 'first resumed frame must retain the native chapter anchor (3 ms remaining)');
  assert.equal(h.session.wait, null, 'world input remains active on first frame with 3 ms remaining');
  assert.equal(h.session.funcQueue.length, 0, 'no timeout sequence dispatched early');

  // Advance to next frame past expiry deadline (now = epoch + 1000150):
  now = epoch + 1000150;
  await h.pumpAt(now);
  const remainingAtExpiry = h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs;
  assert.ok(remainingAtExpiry <= 0, 'chapter timer reaches expiry at anchor + deadline');
  assert.equal(h.session.wait, 'screenFx', 'timer expiry dispatches scene 26 func 35 fade screenFx');
});
