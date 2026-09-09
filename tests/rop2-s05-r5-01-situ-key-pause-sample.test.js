/** S05-01 (round 5) — Situation-key (`*`) pause banks chapter time through a
 *  fresh pause sample before testing `_isSituOn`.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_KeyProc @0x44d3c:
 *     0x44e84 (index 0x2a + 0x10 = 0x3a): `b #0x44f94`
 *     0x44f94 `mov r0, #1`; 0x44f98 `bl GameFrame_TimerPause` (@0x430c0) BEFORE
 *     0x44fa4 `ldrb r3, [r3]` (`_isSituOn`) and 0x44fac `bne #0x45038`
 *     (0x45038..0x45040 `EventMgr_checkAndDoEvent(-1, 11)`).
 *   - GameFrame_TimerPause @0x430c0:
 *     For a positive 64-bit timer (`limitMs > 0`) transitioning `paused` 0 -> 1,
 *     0x430ec stores `paused = 1`, 0x43104 calls `MC_knlCurrentTime` (@0x79b6c),
 *     and 0x4310c..0x4311c banks `accumulated + now - anchor` into `[r4, #0x20]`.
 *   - GameData_setSwitchSitu @0x41b8c:
 *     Zero branch clears the global situation bit (0x41bb4..0x41bc0), calls
 *     `Map_getMapIndex` (0x41bc4 -> @0x5d204), and tails
 *     `GameData_setEachSituSwitch(currentRoom, 0)` (0x41bdc -> @0x41adc).
 *     Shipped `ms/SCR_M_23` function 21 executes `opcode 77(9, 0)` at +178 then
 *     `opcode 46(24)` at +183; `ms/SCR_M_24` (room 9) function 0 arms 10 minutes
 *     with `opcode 28(10)` at +121 and alarm `opcode 29(8, 18)` at +123 with no
 *     `opcode 77`, leaving `_isSituOn == 0` while `*` is accepted at idle.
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

function enterScene24ViaShippedPredecessor(session) {
  // Shipped ms/SCR_M_23 (room 9) function 21 clears current room 9 situation
  // via opcode 77(9, 0) at +178, fades out with opcode 30(30) at +181, and
  // transitions into scene 24 via opcode 46(24) at +183.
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
}

function createSituPauseHarness({ startClock = 100000 } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  enterScene24ViaShippedPredecessor(session);

  let clock = startClock;
  let preKeyProcMs = 0;
  let postKeyProcMs = 0;
  const canvas = { width: 240, height: 400, dataset: {} };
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
    rop2OpenQuickMenu: () => 'quickmenu',
    openRoP2NativeMenu: async () => false,
    openRoP2ShortMenu: async () => 'menu',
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
    latchStarAt: (ms) => {
      clock = ms;
      return rop2GameFrameKeyPressed(keyLatch, ROP2_KEY.STAR, ms, ms);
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

test('S05-01 ELF words and shipped SCR_M_23 -> SCR_M_24 route: KeyProc * calls TimerPause(1) before _isSituOn', () => {
  // GameFrame_KeyProc @0x44d3c: '*' (0x2a) -> table index 0x3a at 0x44e84 -> 0x44f94
  assert.equal(u32(0x44e84), 0xea000042, '0x44e84: b #0x44f94 (* arm)');
  assert.equal(u32(0x44f94), 0xe3a00001, '0x44f94: mov r0, #1');
  assert.equal(u32(0x44f98), 0xebfff848, '0x44f98: bl GameFrame_TimerPause (@0x430c0)');
  assert.equal(u32(0x44fa4), 0xe5d33000, '0x44fa4: ldrb r3, [r3] (_isSituOn)');
  assert.equal(u32(0x44fac), 0x1a000021, '0x44fac: bne #0x45038 (enabled situation)');
  assert.equal(u32(0x45040), 0xebffea3c, '0x45040: bl EventMgr_checkAndDoEvent (-1, 11)');

  // GameFrame_TimerPause @0x430c0: running-to-paused arm samples MC_knlCurrentTime @0x43104
  assert.equal(u32(0x430ec), 0xe5c46028, '0x430ec: strb r6, [r4, #0x28] (paused := 1)');
  assert.equal(u32(0x43104), 0xeb00da98, '0x43104: bl MC_knlCurrentTime (@0x79b6c)');
  assert.equal(u32(0x4310c), 0xe0562002, '0x4310c: subs r2, r6, r2 (accum - anchor low)');
  assert.equal(u32(0x43114), 0xe0922000, '0x43114: adds r2, r2, r0 (+ now low)');
  assert.equal(u32(0x4311c), 0xe1c422f0, '0x4311c: strd r2, r3, [r4, #0x20] (store banked elapsed)');

  // GameData_setSwitchSitu @0x41b8c: zero branch clears current room icon via setEachSituSwitch(Map_getMapIndex(), 0)
  assert.equal(u32(0x41bc4), 0xeb006d8e, '0x41bc4: bl Map_getMapIndex (@0x5d204)');
  assert.equal(u32(0x41bdc), 0xeaffffbe, '0x41bdc: b GameData_setEachSituSwitch (@0x41adc)');

  // Shipped data witness: SCR_M_23 fn 21 +178 is 77(9,0), +183 is 46(24);
  // SCR_M_24 fn 0 +121 is 28(10), +123 is 29(8,18), with zero op77 instructions.
  const s23Fn21 = decodeRoP2Function(
    scenario.byScene.get(23).functions.chunks.find((c) => c.id === 21).hex,
    { mapId: 23, chunkId: 21 },
  );
  assert.deepEqual(Array.from(s23Fn21.find((i) => i.offset === 178)?.operands ?? []), [9, 0]);
  assert.deepEqual(Array.from(s23Fn21.find((i) => i.offset === 183)?.operands ?? []), [24]);

  const s24Fn0 = decodeRoP2Function(
    scenario.byScene.get(24).functions.chunks.find((c) => c.id === 0).hex,
    { mapId: 24, chunkId: 0 },
  );
  assert.equal(s24Fn0.filter((i) => i.opcode === 77).length, 0, 'SCR_M_24 fn 0 never enables situation');
  assert.deepEqual(Array.from(s24Fn0.find((i) => i.offset === 121)?.operands ?? []), [10]);
  assert.deepEqual(Array.from(s24Fn0.find((i) => i.offset === 123)?.operands ?? []), [8, 18]);
});

test('S05-01 production KeyProc * on shipped SCR_M_24: 600,000 ms timer anchored at 100,000 and paused at 100,037 retains 599,963 ms', async () => {
  const h = createSituPauseHarness({ startClock: 95000 });
  let guard = 0;
  while ((h.session.wait !== null || h.session.funcQueue.length > 0) && guard++ < 900) {
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else if (h.session.wait === 'select') h.session.respondSelect(0);
    else h.session.tick(50);
  }
  assert.equal(h.session.wait, null, 'SCR_M_24 entry settled to idle');
  assert.equal(h.sandbox.rop2SituOn(), false, 'room 9 situation icon remains disabled from SCR_M_23 fn 21');
  assert.equal(h.session.game.timer2.limitMs, 600000);

  // Anchor the running 10-minute timer at 100,000 with 0 ms elapsed (VM wall callback cleared as after tick()).
  h.session.game.timer2.elapsedMs = 0;
  h.session.game.timer2.paused = false;
  h.session.setWallClockNow(null);
  h.rop2.frameSampleAt = 100000;
  h.rop2.chapterClockSampleAt = 100000;
  h.rop2.lastClockSampleAt = 100000;

  assert.equal(h.latchStarAt(100010), true, 'star key latched into GameFrame _iKeyCode');
  h.setClock(100037);
  const verdict = h.sandbox.rop2GameFrameKeyProcFrame(h.session.snapshot());
  await flushMicrotasks();

  assert.equal(verdict, '*-pending');
  assert.equal(h.sandbox.canvas.dataset.rop2SoftkeyTap, 'key:*:consume-situ-off');
  assert.equal(h.session.game.timer2.paused, true, 'GameFrame_TimerPause(1) paused the chapter timer');
  assert.equal(h.session.game.timer2.elapsedMs, 37, 'TimerPause(1) banked 100,037 - 100,000 = 37 ms');
  assert.equal(
    h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs,
    599963,
    'remaining time is 599,963 ms, not frozen at 600,000 ms',
  );
  assert.equal(h.rop2.chapterClockSampleAt, 0, 'host chapter anchor cleared on pause');
});

test('S05-01 full rop2Pump slice: repeated disabled-* presses accumulate intra-frame pause tails without post-pause drift or resume double-charge', async () => {
  setRoP2FrameSliceMs(50);
  try {
    const h = createSituPauseHarness({ startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    let guard = 0;
    while ((h.session.wait !== null || h.session.funcQueue.length > 0) && guard++ < 400) {
      if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      else if (h.session.wait === 'select') h.session.respondSelect(0);
      t += 50;
      await h.pumpAt(t);
    }
    // First idle GameFrame callback anchors the 600,000 ms timer cleanly.
    t += 50;
    await h.pumpAt(t);
    assert.equal(h.session.wait, null);
    assert.equal(h.sandbox.rop2SituOn(), false);
    const baseElapsed = h.session.game.timer2.elapsedMs;

    // Press #1: latch '*', next frame head at t + 50 (+50 ms in tick), KeyProc runs +37 ms later,
    // and Render runs +11 ms after KeyProc (which must NOT accrue because TimerPause(1) already ran).
    assert.equal(h.latchStarAt(t + 10), true);
    t += 50;
    await h.pumpAt(t, { keyProcOffsetMs: 37, renderOffsetMs: 11 });
    assert.equal(h.session.game.timer2.paused, true);
    assert.equal(
      h.session.game.timer2.elapsedMs,
      baseElapsed + 50 + 37,
      'first * banks 50 ms frame slice + 37 ms KeyProc pause sample (ignoring 11 ms post-pause render work)',
    );

    // Next unpaused GameFrame at t + 100: GameFrame_Process TimerPause(0) resumes at t + 100 (0 ms fold),
    // and KeyProc presses '*' again +29 ms later in that resumed frame!
    assert.equal(h.latchStarAt(t + 60), true);
    t += 100;
    await h.pumpAt(t, { keyProcOffsetMs: 29, renderOffsetMs: 9 });
    assert.equal(h.session.game.timer2.paused, true);
    assert.equal(
      h.session.game.timer2.elapsedMs,
      baseElapsed + 50 + 37 + 29,
      'resumed frame banks exact 29 ms from TimerPause(0) anchor to second * pause',
    );
    assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined);
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S05-01 enabled situation (SCR_M_24 fn 35 -> cond 11 -> fn 39) and signed rollback also bank pause sample at 0x43104', async () => {
  const h = createSituPauseHarness({ startClock: 95000 });
  let guard = 0;
  while ((h.session.wait !== null || h.session.funcQueue.length > 0) && guard++ < 900) {
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else if (h.session.wait === 'select') h.session.respondSelect(0);
    else h.session.tick(50);
  }

  // Signed rollback witness (ORIGINAL-BUG P2-S17-R4-03 / P2-S18-R4-04 parity):
  // TimerPause @0x4310c..0x4311c stores signed accumulated + now - anchor.
  h.session.game.timer2.elapsedMs = 100;
  h.session.game.timer2.paused = false;
  h.rop2.chapterClockSampleAt = 100000;
  h.setClock(99985);
  assert.equal(await h.sandbox.rop2IdleSituEvent(), 'consume-situ-off');
  assert.equal(h.session.game.timer2.paused, true);
  assert.equal(h.session.game.timer2.elapsedMs, 85, 'signed -15 ms delta banked on backward clock sample');

  // Enable situation 28 as shipped SCR_M_24 function 35 (+103 opcode 77(28, 1)) does,
  // settle its one-frame yield back to idle, unpause at 200,000, and press * at 200,042:
  // TimerPause(1) @0x44f98 banks +42 ms before EventMgr_checkAndDoEvent(-1, 11) @0x45040 starts function 39.
  h.session.execute({ id: 35, pc: 103 }, { opcode: 77, operands: [28, 1], offset: 103 });
  h.session.tick(0);
  assert.equal(h.session.wait, null);
  assert.equal(h.sandbox.rop2SituOn(), true, 'situation 28 enabled icon on current room 9');
  h.session.game.timer2.elapsedMs = 85;
  h.session.game.timer2.paused = false;
  h.rop2.chapterClockSampleAt = 200000;
  h.setClock(200042);
  const res = await h.sandbox.rop2IdleSituEvent();
  assert.equal(res, 'world:situ:dispatched');
  assert.equal(h.session.game.timer2.paused, true);
  assert.equal(h.session.game.timer2.elapsedMs, 85 + 42, 'enabled * banked +42 ms before dispatching condition 11');
  assert.notEqual(h.session.wait, null, 'condition 11 started function 39');
});
