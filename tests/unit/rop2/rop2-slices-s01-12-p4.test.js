// Consolidated unit suite (8 source files): tests/unit/rop2/rop2-slices-s01-12-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent } from '../../../src/game/state.js';
import { createRoP2Boot } from '../../../src/packs/rop2/core/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { ROP2_DIR } from '../../../src/packs/rop2/core/cursor.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { getEachMapSitu } from '../../../src/packs/rop2/core/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition, ROP2_ACQ } from '../../../src/packs/rop2/render/acquisition.js';
import { describeRoP2CollectionDraw, paintRoP2CollectionPlan } from '../../../src/packs/rop2/render/collection.js';
import { describeRoP2MenuDraw, ROP2_MENU_BOTTOM, roP2MenuBandAudit, validateRoP2MenuAssets } from '../../../src/packs/rop2/render/menu.js';
import { paintRoP2QuickMenu } from '../../../src/packs/rop2/render/quick-menu.js';
import { ROP2_SAVE_POPUP } from '../../../src/packs/rop2/render/secondary.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text } from '../../../src/packs/rop2/render/text.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/ui/host/collection-hub.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { nativeBag } from '../../../src/packs/rop2/ui/item-menu.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, rop2GameFrameKeyGate, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY, rop2KeyIntent } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/ui/menu.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuFrame, rop2QuickMenuKey, rop2QuickMenuRender } from '../../../src/packs/rop2/ui/quick-menu.js';
import { saveFlowSelect, saveFlowTick } from '../../../src/packs/rop2/ui/secondary.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { APP_SRC as __imp_0_APP_SRC, extractFunction } from '../../helpers/rop2-host-test-harness.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => setActiveRoP2PatchPolicy(null));
    }
    setActiveRoP2PatchPolicy(null);
    return res;
  } catch (err) {
    setActiveRoP2PatchPolicy(null);
    throw err;
  }
}

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-s05-r5-02-paused-world-timer-poll.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r5-02-paused-world-timer-poll", async () => {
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


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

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
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s06-04-paused-timer-rearm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s06-04-paused-timer-rearm", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S06-04: Rearming a paused chapter timer (opcode 28) uses the resume clock sample
 *  instead of the initial TimerOn sample.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_TimerOn @0x43174:
 *       0x4318c bl MC_knlCurrentTime @0x79b6c (sample 1)
 *       0x43198 strd r0, r1, [r5, #0x18] (stores start)
 *       0x4319c strd r2, r3, [r5, #0x20] (clears elapsed)
 *       0x431a0 mov r0, #0
 *       0x431a4 bl GameFrame_TimerPause @0x430c0
 *   - GameFrame_TimerPause @0x430c0:
 *       0x430dc ldrb r3, [r4, #0x28] (existing pause byte)
 *       0x430e0 cmp r3, r6
 *       0x430e4 beq 0x430fc (no-op if already 0)
 *       0x430ec strb r6, [r4, #0x28] (stores 0)
 *       0x430f4 bl MC_knlCurrentTime @0x79b6c (sample 2!)
 *       0x430f8 strd r0, r1, [r4, #0x18] (overwrites start with sample 2)
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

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

test('S06-04 native words: GameFrame_TimerOn @0x43174 samples clock then calls GameFrame_TimerPause @0x430c0 which re-samples on resume', () => {
  // GameFrame_TimerOn @0x43174
  assert.equal(branchTarget(BIN, 0x4318c), 0x79b6c, 'bl MC_knlCurrentTime @0x4318c');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x43198)), 0xe1c501f8, 'strd r0, r1, [r5, #0x18] @0x43198');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4319c)), 0xe1c522f0, 'strd r2, r3, [r5, #0x20] @0x4319c');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x431a0)), 0xe3a00000, 'mov r0, #0 @0x431a0');
  assert.equal(branchTarget(BIN, 0x431a4), 0x430c0, 'bl GameFrame_TimerPause @0x431a4');

  // GameFrame_TimerPause @0x430c0
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430dc)), 0xe5d43028, 'ldrb r3, [r4, #0x28] @0x430dc');
  assert.equal(branchTarget(BIN, 0x430f4), 0x79b6c, 'bl MC_knlCurrentTime @0x430f4 on resume');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430f8)), 0xe1c401f8, 'strd r0, r1, [r4, #0x18] @0x430f8 on resume');
});

test('S06-04 VM opcode 28: rearming paused timer samples twice and publishes second sample into chapterAt', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  // 1. Rearm when paused: takes two clock samples
  session.game.timer2 = {
    limitMs: 180000,
    elapsedMs: 60000,
    paused: true,
    loaded: true,
    tickAlarmMinutes: -1,
    tickAlarmEventId: -1,
  };

  const samples = [1000000, 1000003, 1000010];
  let sampleIdx = 0;
  session.setWallClockNow(() => {
    const s = samples[sampleIdx];
    sampleIdx += 1;
    return s;
  });

  // Execute opcode 28[2] (2 minutes = 120000 ms) via session.execute
  session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [2], offset: 0 });

  assert.equal(sampleIdx, 2, 'sampled wall clock twice during rearm of paused timer');
  assert.equal(session.lastClockAnchors().chapterAt, 1000003, 'chapterAt received second sample 1000003');
  assert.equal(session.game.timer2.limitMs, 120000, 'limitMs set to 120000');
  assert.equal(session.game.timer2.elapsedMs, 0, 'elapsedMs reset to 0');
  assert.equal(session.game.timer2.paused, false, 'paused reset to false');

  // 2. Rearm when unpaused: takes only ONE clock sample
  session.game.timer2.paused = false;
  sampleIdx = 0;
  session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [5], offset: 0 });

  assert.equal(sampleIdx, 1, 'sampled wall clock once when rearming already-running timer');
  assert.equal(session.lastClockAnchors().chapterAt, 1000000, 'chapterAt received first sample 1000000');
});

test('S06-04 host production route: tick publishes rearmed resume sample to chapterClockSampleAt', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.game.timer2 = {
    limitMs: 180000,
    elapsedMs: 60000,
    paused: true,
    loaded: true,
    tickAlarmMinutes: -1,
    tickAlarmEventId: -1,
  };

  const samples = [1000000, 1000003, 1000010];
  let sampleIdx = 0;
  const mockDate = {
    now: () => {
      const s = samples[sampleIdx] ?? 1000010;
      sampleIdx += 1;
      return s;
    },
  };

  // Queue script function with opcode 28[2]
  session.funcQueue = [{
    id: 0,
    instructions: [
      { opcode: 28, operands: [2], offset: 0 },
    ],
    pc: 0,
  }];

  const scope = {
    rop2: {
      session,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      playtimePaused: false,
    },
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`rop2 world input MISSING: ${name}`);
      return fn;
    },
    rop2Host: { audio: { handle() {} } },
    canvas: { dataset: {} },
    Date: mockDate,
    Math,
    Boolean,
    Number,
    sliceMs: 50,
    frameHeadAt: 1000000,
    pumpWallAnchored: true,
    prevSelectTimedRunning: false,
    prevChapterRunning: false,
    prevTimerArmGen: 0,
    minigameExitLoaderAtHead: false,
    eventMgrBusyAtHead: false,
  };

  // In host frame tick:
  // When session ticks and executes op28[2], it should publish anchors.chapterAt (1000003)
  session.setWallClockNow(() => mockDate.now());
  session._tickInner(50);
  session.setWallClockNow(null);

  const anchors = session.lastClockAnchors();
  assert.equal(anchors.chapterAt, 1000003, 'anchors.chapterAt is second sample 1000003');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s06-r3-v01-quickmenu-hide-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s06-r3-v01-quickmenu-hide-playtime", async () => {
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


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s06-r4-01-quickmenu-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s06-r4-01-quickmenu-pen", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S06-01 (round 4, reproduce-original): QuickMenu painting leaves the shared
 *  HF pen set to 0xcea32d (#cea32d), leaking to later unpainted menus (e.g. NetMenu state 4).
 *
 *  Native libroomofprey2.arm32:
 *   - QuickMenu_drawItemName @0x6f368:
 *       0x6f37c ldr r0, [pc, #0x80] -> 0x6f404 (0xcea32d)
 *       0x6f380 bl HF_SetColor @0x52c50
 *       No subsequent HF_SetColor follows in QuickMenu_Render @0x70bfc.
 *   - GameMenu_Render @0x49918: calls drawBack, drawTitleIcon, drawClrMenu; none sets HF pen.
 *   - NetMenu_drawBox @0x6abb8:
 *       0x6ac4c bl HF_DrawTextAnchorH2 @0x55188 directly with NO HF_SetColor before or after,
 *       inheriting whatever global HF pen is active.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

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
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));

test('S06-01 native words: QuickMenu_drawItemName @0x6f368 sets 0xcea32d and NetMenu_drawBox @0x6abb8 inherits it', () => {
  // 0x6f37c loads literal 0xcea32d from 0x6f404
  const pc = 0x6f37c + 8;
  const ldrInstr = BIN.readUInt32LE(vaOff(BIN, 0x6f37c));
  assert.equal((ldrInstr & 0xfffff000) >>> 0, 0xe59f0000, 'ldr r0, [pc, #imm]');
  const offset = ldrInstr & 0xfff;
  const literalVa = pc + offset;
  assert.equal(literalVa, 0x6f404, 'literal VA is 0x6f404');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, literalVa)), 0x00cea32d, 'literal word is 0xcea32d');

  // 0x6f380 bl HF_SetColor @0x52c50
  assert.equal(branchTarget(BIN, 0x6f380), 0x52c50, 'bl HF_SetColor @0x6f380');

  // NetMenu_drawBox @0x6abb8 draws text directly without HF_SetColor
  assert.equal(branchTarget(BIN, 0x6ac4c), 0x55188, 'bl HF_DrawTextAnchorH2 @0x6ac4c in NetMenu_drawBox');
});

test('S06-01 unit: paintRoP2QuickMenu returns penColor and updates assets.pen', () => {
  const qm = createRoP2QuickMenu({ bag: new Int8Array(32).fill(-1) });
  qm.open = true;
  const { draws } = rop2QuickMenuRender(qm);
  assert.ok(draws.some((d) => d[0] === 'color' && d[1] === 0xcea32d), 'draws contain 0xcea32d');

  const pen = { color: '#ffffff' };
  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, clearRect() {},
    beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
    drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  };
  const audit = paintRoP2QuickMenu(dummyCtx, draws, { pen });
  assert.equal(audit.penColor, '#cea32d', 'audit.penColor is #cea32d');
  assert.equal(pen.color, '#cea32d', 'assets.pen.color updated to #cea32d');
});

test('S06-01 host production route: QuickMenu paint updates rop2HfPen and is inherited by unpainted NetMenu state 4', () => withStrictOriginalRoP2(() => {
  const hfPen = { color: '#ffffff' };
  const qm = createRoP2QuickMenu({ bag: new Int8Array(32).fill(-1) });
  qm.open = true;
  const { draws: qmDraws } = rop2QuickMenuRender(qm);

  const scope = {
    rop2Qm: { open: true, notifyItem: null, q: qm.q, frame: 0 },
    rop2QmDraws: qmDraws,
    rop2MenuArt: {
      banks: { GUI: [], GMEM: [], CMENU: [], I: [] },
      font: null,
    },
    rop2HfPen: hfPen,
    renderer: {
      ctx: {
        save() {}, restore() {}, fillRect() {}, clearRect() {},
        beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
        drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      },
    },
    rop2: { content },
    roP2Text: () => '',
    describeRoP2AcquisitionDraw: () => ({ draws: [] }),
    paintRoP2Acquisition: () => {},
    paintRoP2QuickMenu,
    canvas: { dataset: {} },
    ensureRoP2MenuArt: async () => {},
    rop2RepaintAfterTap: async () => {},
  };

  const fnSrc = extractFunction(APP_SRC, 'paintRoP2QuickMenuPanel');
  const paintPanel = new Function(...Object.keys(scope), `${fnSrc}; return paintRoP2QuickMenuPanel;`)(...Object.values(scope));

  // 1. Paint QuickMenu panel
  paintPanel();
  assert.equal(hfPen.color, '#cea32d', 'host rop2HfPen.color retains gold pen #cea32d from QuickMenu');

  // 2. Open menu, switch to Options tab, key UP to row 7, key OK to enter NetMenu state 4 without render
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen,
    getActivePen: () => hfPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4); // Options tab
  menu.key('up'); // row 7
  menu.key('OK'); // enters NetMenu state 4

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor, '#cea32d', 'NetMenu state 4 inherits gold pen from QuickMenu');
  assert.equal(menu.netManagePaintPen(), '#cea32d', 'NetMenu paint pen is gold (#cea32d)');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#cea32d', 'data management body label emitted in gold (#cea32d)');
}));

test('S06-01 native words: EventMgr_drawEvtPopup @0x39f58 sets 0xffffff and QuickMenu_Render leaves it', () => {
  // 0x3a068 mvn r0, #0xff000000 -> 0x00ffffff
  const mvnInstr = BIN.readUInt32LE(vaOff(BIN, 0x3a068));
  assert.equal(mvnInstr, 0xe3e004ff, 'mvn r0, #0xff000000 @0x3a068');

  // 0x3a06c bl HF_SetColor @0x52c50
  assert.equal(branchTarget(BIN, 0x3a06c), 0x52c50, 'bl HF_SetColor @0x3a06c in EventMgr_drawEvtPopup');

  // QuickMenu_Render @0x70bfc calls EventMgr_drawEvtPopup at 0x70ff0 and exits without color reset
  assert.equal(branchTarget(BIN, 0x70ff0), 0x39f58, 'bl EventMgr_drawEvtPopup @0x70ff0 in QuickMenu_Render');
  assert.equal(branchTarget(BIN, 0x70ff4), 0x70c9c, 'b 0x70c9c @0x70ff4 exits QuickMenu_Render without resetting HF pen');
});

test('S06-01 unit: paintRoP2Acquisition returns penColor #ffffff and updates assets.pen', () => {
  const contentForDraw = {
    ...content,
    itemById: (id) => content?.itemById?.get(id) ?? null,
  };
  const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: 3 }, contentForDraw, 0);
  const img = (size) => ({ width: size.w, height: size.h });
  const assets = {
    banks: {
      I: { 3: img(ROP2_ACQ.sizes.itemIcon) },
      GUI: { 11: img(ROP2_ACQ.sizes.gui11), 13: img(ROP2_ACQ.sizes.gui13), 14: img(ROP2_ACQ.sizes.gui14) },
      CMENU: { 15: img(ROP2_ACQ.sizes.cmenu15) },
    },
    pen: { color: '#cea32d' },
  };
  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, clearRect() {},
    beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
    drawImage() {}, fillText() {}, strokeRect() {},
  };
  const audit = paintRoP2Acquisition(dummyCtx, plan, assets);
  assert.equal(audit.penColor, '#ffffff', 'audit.penColor is #ffffff');
  assert.equal(assets.pen.color, '#ffffff', 'assets.pen.color updated to #ffffff');
});

test('S06-01 host production route: QuickMenu notification paint leaves white pen #ffffff inherited by NetMenu state 4', () => {
  const hfPen = { color: '#ffffff' };
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
  const qm = createRoP2QuickMenu();
  openRoP2QuickMenu(qm, {
    bag: [1, 2],
    roster: [],
    cursor: { shown: 1, type: 0, itemType: -1 },
    useData: [-1, -1, 0],
    content,
  }, 1);

  rop2QuickMenuKey(qm, -1); // inventory -> command row
  rop2QuickMenuKey(qm, -5); // select combine
  rop2QuickMenuRender(qm); // command applied at render
  rop2QuickMenuKey(qm, -4); // partner: item2
  rop2QuickMenuKey(qm, -5); // recipe0: item1 + item2 -> item3
  assert.equal(qm.notifyItem, 3, 'combination produced item 3 notification');

  const { draws: qmDraws } = rop2QuickMenuRender(qm);
  assert.ok(qmDraws.some((d) => d[0] === 'evt'), 'draws include evt notification');

  const img = (size) => ({ width: size.w, height: size.h });
  const art = {
    banks: {
      GUI: { 13: img(ROP2_ACQ.sizes.gui13), 14: img(ROP2_ACQ.sizes.gui14) },
      GMEM: [],
      CMENU: [],
      I: { 3: img(ROP2_ACQ.sizes.itemIcon) },
    },
    font: null,
  };

  const scope = {
    rop2Qm: qm,
    rop2QmDraws: qmDraws,
    rop2MenuArt: art,
    rop2HfPen: hfPen,
    renderer: {
      ctx: {
        save() {}, restore() {}, fillRect() {}, clearRect() {},
        beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
        drawImage() {}, fillText() {}, strokeRect() {},
        getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      },
    },
    rop2: { content },
    roP2Text: (_c, _bank, id) => raw.textBanks['t/T_GM'].entries[id],
    describeRoP2AcquisitionDraw,
    paintRoP2Acquisition,
    paintRoP2QuickMenu,
    canvas: { dataset: {} },
    ensureRoP2MenuArt: async () => {},
    rop2RepaintAfterTap: async () => {},
  };

  const fnSrc = extractFunction(APP_SRC, 'paintRoP2QuickMenuPanel');
  const paintPanel = new Function(...Object.keys(scope), `${fnSrc}; return paintRoP2QuickMenuPanel;`)(...Object.values(scope));

  // 1. Paint QuickMenu panel with notification
  paintPanel();
  assert.equal(hfPen.color, '#ffffff', 'host rop2HfPen.color updated to white #ffffff from notification');

  // 2. Dismiss notification with OK (closes QuickMenu synchronously)
  rop2QuickMenuKey(qm, -5);
  assert.equal(qm.open, false, 'QuickMenu closed after notification OK');

  // 3. Fast path: open menu, switch to Options tab, key UP to row 7, key OK to enter NetMenu state 4 without render
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen,
    getActivePen: () => hfPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4); // Options tab
  menu.key('up'); // row 7
  menu.key('OK'); // enters NetMenu state 4

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(menu.netManagePaintPen(), '#ffffff', 'NetMenu paint pen is white (#ffffff)');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#ffffff', 'data management body label emitted in white (#ffffff)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s06-round2-hud-chrome.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s06-round2-hud-chrome", async () => {
/** Pack-2 (검은방 2) round-2 HUD/chrome fixes: S06-01, S06-02, S06-03, S06-V01, S06-06.
 *
 * Native ground (scratch/apk/assets/guest/libroomofprey2.arm32):
 *  - GameFrame_drawUI @0x42b0c ldrb [_iSpaceFrm] for BOTH strip alphas
 *    (@0x42ba0 / @0x42c14: (-40*frm-1)&0xff), blits, then stores frm-1 once
 *    (@0x42c80 ldrb / 0x42c8c subgt / 0x42c90 strbgt). Its only callers are
 *    GameFrame_Render @0x4585c and MiniGame_Render @0x686f0, so the fade
 *    steps once per owner frame, not once per web repaint.
 *  - Cursor_doingOkKey @0x30dd4 stores 4 at 0x30e34 inside GameFrame_Render's
 *    Map_drawMap (@0x45858 -> Cursor_drawCursor @0x5f6e4), i.e. BEFORE the
 *    same frame's drawUI @0x4585c; that frame draws 95 and stores 3.
 *  - EventMgr_Render @0x3fb08: 0x3fb5c bl EventMgr_tickEvent, 0x3fb60 cmp
 *    r0,#0, 0x3fb64 beq 0x3fc98 — the frame that finishes the event draws
 *    nothing (no Map_drawMap, no drawUI).
 *  - GameMenu_Render @0x49918 = GameMenu_drawBack (0x47fd4; in-game arm
 *    Map_drawMap @0x48048 + tint @0x4807c), drawTitleIcon 0x47a9c,
 *    drawCancel 0x4738c. drawUI's xref has no GameMenu caller, and kind 3 of
 *    GameFrame_drawUIBack @0x44424 (the actor badge) is called only from
 *    GameFrame_Render @0x45874.
 *  - GameFrame_SetElementFunc @0x432f4 (reached by GameMenu_Close @0x4997c)
 *    re-arms the situation badge whenever _isSituOn != 0: 0x43320 ldrb,
 *    0x43328 beq, 0x4332c mov r0,#1, 0x43330 bl GameFrame_setSituDraw
 *    @0x43298, which stores slide=9/mode=1 while shown (0x432d0-0x432e4);
 *    the next checkSitu @0x4356c steps slide to 8 (@0x435b0).
 *  - NetMenu_Render @0x6b9e0 draws Cancel only in states 4 and 6 (call sites
 *    0x6bf84 and 0x6be18); states 5/7/8/20/23/24 branch back at 0x6bca0
 *    without it.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootPack2() {
  assert.ok(fs.existsSync(path.join(ASSETS, 'manifest.json')), 'assets2 must be staged (no silent skip)');
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, renderer };
}

function settle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

/* --------------------------------------------------------------- S06-01 */

test('S06-01: the strip fade steps once per owner frame and the event-return frame draws nothing', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  // The production host seam: EventMgr_Render @0x3fb64's no-draw frame.
  assert.equal(typeof boot.noteEventReturnFrame, 'function', 'boot exposes the event-return frame marker');
  boot.enterScene(0);
  settle(s);
  // An accepted hotspot OK: first-room pickup hotspot (event 1) dispatches,
  // then the host mirrors Cursor_doingOkKey's store (0x30e34) before the
  // slice's paint. The event owns that paint, so no strips are drawn on it.
  assert.equal(s.dispatchEvent(2, 1), true, 'first-room pickup event');
  boot.noteSpaceFlash();
  const frames = [];
  let returned = false;
  for (let n = 0; n < 400 && !returned; n += 1) {
    const busyAtHead = s.wait !== null || s.funcQueue.length > 0;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
    const endedHere = busyAtHead && s.wait === null && s.funcQueue.length === 0;
    boot.advanceRoomTick(); // one 50 ms slice = one MainFrame frame
    // Host: eventMgrBusyAtHead && returnedToIdle marks the EventMgr_Render
    // frame (0x3fb64) before the slice's repaints run.
    if (endedHere) boot.noteEventReturnFrame();
    const a = await boot.renderRoom();
    const b = await boot.renderRoom(); // the slice's second chained paint
    if (endedHere) {
      assert.equal(a.drawUI?.eventReturn, true, 'EventMgr_Render @0x3fc98: the finishing frame draws no strips');
      assert.equal(a.drawUI?.skipped, true);
      assert.equal(b.drawUI?.eventReturn, true, '... and neither does the slice\'s second repaint');
      assert.equal(boot.spaceFlashFrames(), 4, '... nor does it consume a fade step');
      frames.push(null);
      returned = true;
    } else if (a.drawUI) {
      assert.equal(b.drawUI.alpha255, a.drawUI.alpha255, 'a repaint of the same frame reuses the drawn alpha');
      frames.push(a.drawUI.alpha255);
    }
  }
  assert.equal(returned, true, 'the pickup event returns to idle');
  assert.deepEqual(frames, [null], 'no GameFrame frame draws the strips during the event; only the no-draw return frame');
  // The OK frame's drawUI drew 95 and stored 3 (the host's event paint does
  // not show the GameFrame chrome, but the counter steps), so the fade after
  // the event is 135,175,215,255 — one step per owner frame even though the
  // host paints every slice twice.
  const alphas = [];
  for (let n = 0; n < 5; n += 1) {
    boot.advanceRoomTick();
    const a = await boot.renderRoom();
    const b = await boot.renderRoom();
    assert.equal(b.drawUI.alpha255, a.drawUI.alpha255, 'the double paint does not burn a step');
    alphas.push(a.drawUI.alpha255);
  }
  assert.deepEqual(alphas, [135, 175, 215, 255, 255], 'the strips restore at the native rate (@0x42c8c)');
  assert.equal(boot.spaceFlashFrames(), 0);
});

/* ---------------------------------------------------------- S06-02/V01 */

test('S06-02/V01: the notebook underlay is the bare Map_drawMap room while open and restores GameFrame chrome on close', async () => {
  const { boot, renderer } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  // Force the item-use actor off the hero: GameFrame_drawUIBack kind 3 then
  // draws IMG_GUI child 11 + the actor name (0x444d0-0x44538).
  s.game.useDataChar = (s.game.heroChar + 1) & 0x7f;
  const full = await boot.renderRoom();
  assert.equal(full.drawUI?.skipped, false, 'the GameFrame owner paints drawUI');
  assert.ok(full.actorBadge, '... and the actor badge');
  assert.equal(full.hudBand?.owner, 'idle');
  const bare = await boot.renderRoom({ gameFrame: false });
  assert.equal(bare.drawUI, null, 'GameMenu_Render never calls drawUI @0x42b0c');
  assert.equal(bare.actorBadge, null, 'drawUIBack kind 3 has no GameMenu caller (@0x45874 only)');
  assert.equal(bare.situation, null);
  assert.equal(bare.hudBand?.owner, 'quickmenu-none', 'no GameFrame softkey band under the notebook');

  // Drive the real host renderRoP2MenuFrame + publishRoP2BandAudit from src/app.js:
  //  - Open notebook (GameMenu_Render @0x49918 -> GameMenu_drawBack @0x47fd4 ->
  //    Map_drawMap @0x48048 + tint @0x4807c): bare map underlay, no drawUI/badge.
  //  - Closed notebook return after key/touch close (GameMenu_Close @0x49940 ->
  //    GameFrame_SetElementFunc @0x432f4 at 0x4997c, next frame GameFrame_Render
  //    @0x45850 -> drawUI @0x4585c / drawGameBotUI @0x45860 / drawUIBack @0x45874):
  //    paints with full GameFrame chrome (drawUI non-null, hudBand.owner 'idle').
  const ast = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });
  let renderNode = null;
  let bandNode = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'renderRoP2MenuFrame') renderNode = node;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'publishRoP2BandAudit') bandNode = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  assert.ok(renderNode, 'renderRoP2MenuFrame function declaration found');
  assert.ok(bandNode, 'publishRoP2BandAudit function declaration found');

  const rop2Menu = createRoP2NativeMenu({
    getSnapshot: () => s.snapshot(),
    getRoster: () => boot.routeGameMenuCharRoster(true),
    getContent: () => boot.content,
  });
  const roomRenders = [];
  let closeDuringFirstRender = false;
  const canvas = { width: 240, height: 400, dataset: {} };
  const rawSandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math,
    rop2: {
      session: s,
      content: boot.content,
      routeGameMenuCharRoster: (inGame) => boot.routeGameMenuCharRoster(inGame),
      renderRoom: async (options) => {
        if (closeDuringFirstRender) {
          closeDuringFirstRender = false;
          rop2Menu.close();
        }
        const result = await boot.renderRoom(options);
        roomRenders.push({ options, result });
        return result;
      },
    },
    rop2Menu,
    rop2MenuOpt: null,
    rop2MenuSaveRunner: null,
    rop2MenuLastResolvedCell: null,
    rop2Host: { audio: { handle() {} } },
    ensureRoP2MenuArt: async () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
    describeRoP2MenuDraw,
    validateRoP2MenuAssets: () => {},
    paintRoP2Menu: () => ({ leaf: {}, text: [] }),
    roP2MenuBandAudit,
    syncRoP2MenuChrome() {},
    getSwitchKeyword: () => 0,
    getSwitchChar: () => 0,
    keywordSwitchEnabled: () => false,
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    rop2MenuOptValues: () => undefined,
    rop2MiniMapExtras: () => ({}),
    rop2ProfileSwitchOf: () => 0,
    roP2ProfilePortraitAction: () => 23,
    renderer,
    canvas,
    ROP2_MENU_BOTTOM,
  };
  const hostCtx = vm.createContext(rawSandbox);
  vm.runInContext(APP_SRC.slice(bandNode.start, bandNode.end), hostCtx);
  vm.runInContext(APP_SRC.slice(renderNode.start, renderNode.end), hostCtx);

  // 1) Open notebook: underlay is bare Map_drawMap (gameFrame: false), band owner 'menu'.
  rop2Menu.open();
  await vm.runInContext('renderRoP2MenuFrame()', hostCtx);
  assert.equal(roomRenders.length, 1, 'open notebook renders room once');
  assert.equal(roomRenders[0].options?.gameFrame, false, 'open notebook passes gameFrame:false');
  assert.equal(roomRenders[0].result.drawUI, null, 'open notebook underlay omits drawUI');
  assert.equal(roomRenders[0].result.actorBadge, null, 'open notebook underlay omits actor badge');
  assert.equal(JSON.parse(canvas.dataset.rop2Band).owner, 'menu', 'open notebook owns the HUD band');

  // 2) Key/touch close (app.js:23132 / 23496): menu is already closed when
  //    renderRoP2MenuFrame runs -> must paint with full GameFrame chrome, never a bare gap frame.
  roomRenders.length = 0;
  rop2Menu.key('CLR');
  assert.equal(rop2Menu.isOpen(), false, 'CLR closes the root notebook');
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: false })', hostCtx);
  assert.equal(roomRenders.length, 1, 'closed-menu return paints full room once without a bare pass');
  assert.notEqual(roomRenders[0].result.drawUI, null, 'closed-menu return paints drawUI (@0x4585c)');
  assert.equal(roomRenders[0].result.drawUI?.skipped, false, 'closed-menu drawUI is active');
  assert.ok(roomRenders[0].result.actorBadge, 'closed-menu return restores the actor badge (@0x45874)');
  assert.equal(roomRenders[0].result.hudBand?.owner, 'idle', 'closed-menu return restores GameFrame band (@0x45860)');
  assert.equal(JSON.parse(canvas.dataset.rop2Band)?.owner, 'idle', 'dataset band audit reflects GameFrame idle owner');

  // 3) Mid-await close: if the menu closes while the bare underlay await is in flight,
  //    renderRoP2MenuFrame repaints with full GameFrame chrome before returning.
  roomRenders.length = 0;
  rop2Menu.open();
  closeDuringFirstRender = true;
  await vm.runInContext('renderRoP2MenuFrame()', hostCtx);
  assert.equal(roomRenders.length, 2, 'mid-await close repaints over the bare underlay with full chrome');
  assert.equal(roomRenders[0].options?.gameFrame, false);
  assert.notEqual(roomRenders[1].result.drawUI, null, 'mid-await close final paint includes drawUI');
  assert.ok(roomRenders[1].result.actorBadge, 'mid-await close final paint includes actor badge');
  assert.equal(roomRenders[1].result.hudBand?.owner, 'idle', 'mid-await close final paint has idle band');
  assert.equal(JSON.parse(canvas.dataset.rop2Band)?.owner, 'idle', 'mid-await close publishes idle band audit');

  // Source wiring check on renderRoP2MenuFrame body.
  const body = APP_SRC.slice(renderNode.start, renderNode.end);
  assert.match(body, /rop2\.renderRoom\([^)]*\{ gameFrame: false \} : undefined\)/,
    'renderRoP2MenuFrame gates gameFrame:false on the open menu');
});

/* --------------------------------------------------------------- S06-03 */

test('S06-03: GameFrame_SetElementFunc re-arms the situation badge without a sampled frame', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  assert.equal(typeof boot.noteGameFrameSetElement, 'function', 'boot exposes the GameFrame_SetElementFunc rearm');
  boot.enterScene(19); // its entry function enables the room badge (op77 [29,1])
  settle(s);
  for (let i = 0; i < 12; i += 1) { s.tick(50); boot.advanceRoomTick(); boot.tickGameFrameSitu(); }
  assert.deepEqual(boot.situState(), { mode: 2, slide: 0, dots: 0, on: 1 }, 'the badge is fully shown');
  // GameFrame_SetElementFunc @0x43320-0x43330: _isSituOn != 0 -> setSituDraw(1)
  // -> slide=9/mode=1 (@0x432d0-0x432e4); the next checkSitu steps to 8.
  boot.noteGameFrameSetElement();
  assert.deepEqual(boot.situState(), { mode: 1, slide: 9, dots: 0, on: 1 }, 're-armed on the owner handoff');
  s.tick(50);
  boot.advanceRoomTick();
  boot.tickGameFrameSitu();
  assert.deepEqual(boot.situState(), { mode: 1, slide: 8, dots: 0, on: 1 }, 'the next Process draws the first slide step');
  // A hidden badge is not resurrected by the handoff (0x43328 beq): op77
  // value 0 clears _isSituOn, and SetElementFunc then draws nothing.
  s.effects.push({ type: 'situSwitch', value: 0 });
  boot.tickGameFrameSitu();
  assert.equal(boot.situState().on, 0, 'op77 clear hides the badge');
  boot.noteGameFrameSetElement();
  assert.deepEqual(boot.situState(), { mode: 0, slide: 9, dots: 0, on: 0 }, 'a hidden badge stays hidden');
  // Host wiring: the notebook close (GameMenu_Close @0x4997c) and the
  // QuickMenu return (QuickMenu_PassKey/Close @0x6f934/@0x6f990) run it.
  assert.match(APP_SRC, /onClose:\s*\(\)\s*=>\s*\{(?:[^{}]|\{[^{}]*\})*rop2\.noteGameFrameSetElement\?\.\(\);\s*syncRoP2MenuChrome\(\);\s*\}/,
    'GameMenu_Close re-arms the badge');
  const qm = APP_SRC.slice(APP_SRC.indexOf('function rop2QmAfter('), APP_SRC.indexOf('async function rop2QmKey('));
  assert.match(qm, /rop2\.noteGameFrameSetElement\?\.\(\)/, 'QuickMenu_PassKey/Close re-arms the badge');
});

/* --------------------------------------------------------------- S06-06 */

test('S06-06: the net screens that natively omit Cancel validate without cancel ops', async () => {
  const content = readJson(path.join(ASSETS, 'content.json'));
  const menuFor = (netState) => ({
    open: true, overview: false, tab: 4, installed: 4, sub: null, anim: 0, notice: null,
    netmanage: { netState, cursor: 1 },
  });
  const snap = { gameFrameCount: 0, inventory: [] };
  for (const netState of [4, 6]) {
    const ops = describeRoP2MenuDraw(menuFor(netState), snap, content, { inGame: true });
    assert.equal(ops.suppressCancel, false, `NetMenu state ${netState} draws Cancel @0x6bf84/@0x6be18`);
    assert.equal(ops.draws.filter((d) => d.kind === 'cancel-band' || d.kind === 'cancel-label').length, 2);
  }
  for (const netState of [5, 7, 8, 20, 23, 24]) {
    const ops = describeRoP2MenuDraw(menuFor(netState), snap, content, { inGame: true });
    assert.equal(ops.suppressCancel, true, `NetMenu state ${netState} branches back at 0x6bca0 with no Cancel`);
    assert.equal(ops.draws.filter((d) => d.kind === 'cancel-band' || d.kind === 'cancel-label').length, 0);
    // Missing banks still fail closed (the popup frame/text need real art),
    // but the optional Cancel must not be reported as missing chrome.
    let message = '';
    try { validateRoP2MenuAssets(ops, { banks: {}, font: null }); } catch (error) { message = String(error.message); }
    assert.ok(message.length > 0, 'the validator still fails closed on missing art');
    assert.doesNotMatch(message, /cancel ops/, `state ${netState}: no cancel requirement`);
    let forced = '';
    try { validateRoP2MenuAssets({ ...ops, suppressCancel: false }, { banks: {}, font: null }); } catch (error) { forced = String(error.message); }
    assert.match(forced, /cancel ops/, 'the gate still requires Cancel when the owner draws it');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s06-v01-modal-menu-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s06-v01-modal-menu-pause", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S06-V01: Opening MENU folds both clocks at their live pause edges
 *  (chapter timer then playtime, each sampling MC_knlCurrentTime) instead
 *  of freezing at the earlier frame head.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_KeyProc @0x44d3c:
 *       0x44ec4 mov r0, #1
 *       0x44ec8 bl GameFrame_TimerPause @0x430c0 (chapter timer pause first)
 *       0x44ecc mov r0, #1
 *       0x44ed0 bl GameFrame_PlaytimePause @0x42f98 (playtime pause second)
 *       0x45048 bl GameMenu_OnMsgOpen @0x49ff4
 *   - GameFrame_TimerPause @0x430c0:
 *       0x43104 bl MC_knlCurrentTime @0x79b6c
 *       0x4311c strd r2, r3, [r4, #0x20] (folds now - start into G+0x20)
 *   - GameFrame_PlaytimePause @0x42f98:
 *       0x42fd4 bl MC_knlCurrentTime @0x79b6c
 *       0x42ff8 strd r2, r3, [ip] (folds now - start into _lPlayTime)
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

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

test('S06-V01 native words: GameFrame_KeyProc calls TimerPause(1) then PlaytimePause(1), each sampling MC_knlCurrentTime', () => {
  // GameFrame_KeyProc CLR arm:
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x44ec4)), 0xe3a00001, 'mov r0, #1 @0x44ec4');
  assert.equal(branchTarget(BIN, 0x44ec8), 0x430c0, 'bl GameFrame_TimerPause @0x44ec8');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x44ecc)), 0xe3a00001, 'mov r0, #1 @0x44ecc');
  assert.equal(branchTarget(BIN, 0x44ed0), 0x42f98, 'bl GameFrame_PlaytimePause @0x44ed0');

  // GameFrame_TimerPause @0x430c0 calls MC_knlCurrentTime @0x43104
  assert.equal(branchTarget(BIN, 0x43104), 0x79b6c, 'bl MC_knlCurrentTime @0x43104 in GameFrame_TimerPause');

  // GameFrame_PlaytimePause @0x42f98 calls MC_knlCurrentTime @0x42fd4
  assert.equal(branchTarget(BIN, 0x42fd4), 0x79b6c, 'bl MC_knlCurrentTime @0x42fd4 in GameFrame_PlaytimePause');
});

test('S06-V01 host production route: openRoP2NativeMenu folds chapter time then playtime at successive clock samples', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.game.playTimeMs = 10050;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 100050,
    paused: false,
    loaded: true,
    tickAlarmMinutes: -1,
    tickAlarmEventId: -1,
  };

  // Frame head is at 1000050. During KeyProc:
  // TimerPause samples 1000053 (+3 ms)
  // PlaytimePause samples 1000057 (+7 ms)
  const samples = [1000053, 1000057, 1000060];
  let sampleIdx = 0;
  const mockDate = {
    now: () => {
      const val = samples[sampleIdx] ?? 1000060;
      sampleIdx += 1;
      return val;
    },
  };

  const scope = {
    rop2Menu: { isOpen: () => false, open: () => {}, syncExternal: () => {} },
    rop2: {
      session,
      menuLoading: false,
      menuLoadSeq: 0,
      playtimePaused: false,
      gameplayResumeAt: 0,
      chapterClockSampleAt: 1000050,
      lastClockSampleAt: 1000050,
    },
    rop2KeyLatch: null,
    rop2TakeTouchPoint: () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`rop2 world input MISSING: ${name}`);
      return fn;
    },
    rop2MenuArt: { banks: {}, font: {} },
    rop2DrawBackOpen: () => {},
    rop2MenuLastResolvedCell: null,
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    rop2GameSlice: async () => {},
    rop2RenderAfterMenuOpen: async () => {},
    rop2RepaintAfterTap: async () => {},
    Date: mockDate,
    Math,
    Boolean,
  };

  const fnSrc = extractFunction(APP_SRC, 'openRoP2NativeMenu');
  const openMenu = new Function(...Object.keys(scope), `${fnSrc}; return openRoP2NativeMenu;`)(...Object.values(scope));

  await openMenu();

  // Chapter timer accrued 3ms (1000053 - 1000050 = 3, elapsed 100000 -> 100053)
  assert.equal(session.game.timer2.elapsedMs, 100053, 'chapter timer folded at first sample (+3 ms)');
  assert.equal(session.game.timer2.paused, true, 'chapter timer paused');

  // Playtime accrued 7ms (1000057 - 1000050 = 7, playTimeMs 10000 -> 10057)
  assert.equal(session.game.playTimeMs, 10057, 'playtime folded at second sample (+7 ms)');
  assert.equal(scope.rop2.playtimePaused, true, 'rop2.playtimePaused is true');
  assert.equal(session.playTimePaused, true, 'session.playTimePaused is true');
});

test('S06-V01 host integration: MENU pause after real VM resume and real host publication banks the native playtime tail', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.funcQueue = [];
  session.game.playTimeMs = 10000;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 100000,
    paused: true,
    loaded: true,
    tickAlarmMinutes: -1,
    tickAlarmEventId: -1,
  };
  session.playTimePaused = true;

  // 1. First resumed room frame ticks at frameHeadAt = 1010000:
  // TimerPause(0) samples 1010000, PlaytimePause(0) samples 1010007
  const resumeValues = [1010000, 1010007];
  let rIdx = 0;
  session.tick(50, null, { deferPoll: true, now: () => resumeValues[rIdx++], frameHeadAt: 1010000 });
  const resumeAnchors = session.lastClockAnchors();
  assert.equal(resumeAnchors.chapterAt, 1010000);
  assert.equal(resumeAnchors.playtimeAt, 1010007);

  // 2. Real host playtime-anchor publication (src/app.js:23101-23111):
  // publishes lastClockSampleAt = 1010007 and notes offset 7ms into the VM
  const host = {
    session,
    menuLoading: false,
    menuLoadSeq: 0,
    gameplayResumeAt: 0,
    chapterClockSampleAt: resumeAnchors.chapterAt,
    lastClockSampleAt: 0,
    playtimePaused: false,
  };
  const pubStart = APP_SRC.indexOf('const postPlaytimeRunning = Boolean(');
  const pubEnd = APP_SRC.indexOf('const postSel = ', pubStart);
  const pubScope = {
    rop2: host,
    anchors: resumeAnchors,
    pumpWallAnchored: true,
    frameHeadAt: 1010000,
    prevPlaytimeRunning: false,
    wallAt: 1010000,
    Boolean,
    Math,
  };
  new Function(...Object.keys(pubScope), APP_SRC.slice(pubStart, pubEnd))(...Object.values(pubScope));
  assert.equal(session._playtimeMidFrameOffsetMs, 7, 'offset 7 recorded in VM for next room frame');
  assert.equal(host.lastClockSampleAt, 1010007, 'lastClockSampleAt anchored at 1010007');

  // 3. User presses MENU during that frame.
  // GameFrame_KeyProc samples 1010010 for chapter pause, then 1010017 for playtime pause.
  const pauseSamples = [1010010, 1010017];
  let pIdx = 0;
  const mockDate = {
    now: () => {
      const v = pauseSamples[pIdx++];
      return v;
    },
  };

  const scope = {
    rop2Menu: { isOpen: () => false, open: () => {}, syncExternal: () => {} },
    rop2: host,
    rop2KeyLatch: null,
    rop2TakeTouchPoint: () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`rop2 world input MISSING: ${name}`);
      return fn;
    },
    rop2MenuArt: { banks: {}, font: {} },
    rop2DrawBackOpen: () => {},
    rop2MenuLastResolvedCell: null,
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    Date: mockDate,
    Math,
    Boolean,
  };

  const fnSrc = extractFunction(APP_SRC, 'openRoP2NativeMenu');
  const openMenu = new Function(...Object.keys(scope), `${fnSrc}; return openRoP2NativeMenu;`)(...Object.values(scope));

  await openMenu();

  // Native chapter bank: 100000 + (1010010 - 1010000) = 100010
  assert.equal(session.game.timer2.elapsedMs, 100010, 'chapter bank folded to 100010');
  // Native playtime bank: 10000 + (1010017 - 1010007) = 10010 (offset was already in anchor, must not be subtracted again)
  assert.equal(session.game.playTimeMs, 10010, 'playtime bank folded to 10010 without deducting resume offset twice');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s06-v02-resume-clock-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s06-v02-resume-clock-order", async () => {
/** S06-V02: The first room frame after closing MENU (GameFrame_Process)
 *  resumes the chapter timer before playtime, installing chapter anchor
 *  at the first clock sample and playtime anchor at the second.
 *
 *  Native libroomofprey2.arm32:
 *   - GameMenu_Close @0x49940:
 *       0x4997c b GameFrame_SetElementFunc @0x432f4 (reinstalls GameFrame, does not resume clocks)
 *   - GameFrame_Process @0x458b4:
 *       0x458bc ldrb r3, [r0, #0x28] (chapter pause G+0x28)
 *       0x458c4 bne 0x45948 -> 0x4594c bl GameFrame_TimerPause(0)
 *       0x458c8 bl GameFrame_Get
 *       0x458cc ldrb r3, [r0, #0x38] (playtime pause G+0x38)
 *       0x458d4 bne 0x4593c -> 0x45940 bl GameFrame_PlaytimePause(0)
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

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

test('S06-V02 native words: GameMenu_Close reinstalls GameFrame and GameFrame_Process resumes chapter timer before playtime', () => {
  // GameMenu_Close @0x49940 reinstalls GameFrame at 0x4997c
  assert.equal(branchTarget(BIN, 0x4997c), 0x432f4, 'b GameFrame_SetElementFunc @0x4997c');

  // GameFrame_Process @0x458b4 tests chapter pause first
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x458bc)), 0xe5d03028, 'ldrb r3, [r0, #0x28] (chapter pause)');
  assert.equal(branchTarget(BIN, 0x458c4), 0x45948, 'bne 0x45948 for chapter timer resume');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x45948)), 0xe3a00000, 'mov r0, #0 @0x45948');
  assert.equal(branchTarget(BIN, 0x4594c), 0x430c0, 'bl GameFrame_TimerPause @0x4594c');

  // Then tests playtime pause
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x458cc)), 0xe5d03038, 'ldrb r3, [r0, #0x38] (playtime pause)');
  assert.equal(branchTarget(BIN, 0x458d4), 0x4593c, 'bne 0x4593c for playtime resume');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4593c)), 0xe3a00000, 'mov r0, #0 @0x4593c');
  assert.equal(branchTarget(BIN, 0x45940), 0x42f98, 'bl GameFrame_PlaytimePause @0x45940');
});

test('S06-V02 production VM tick: first idle GameFrame tick resumes chapter timer then playtime', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.funcQueue = [];
  session.game.playTimeMs = 10000;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 100000,
    paused: true,
    loaded: true,
    tickAlarmMinutes: -1,
    tickAlarmEventId: -1,
  };
  session.playTimePaused = true;

  const samples = [1010000, 1010007, 1010020];
  let sampleIdx = 0;
  session.setWallClockNow(() => {
    const val = samples[sampleIdx] ?? 1010020;
    sampleIdx += 1;
    return val;
  });

  session.tick(50);

  const anchors = session.lastClockAnchors();

  // Chapter timer should have received the FIRST sample (1010000)
  assert.equal(anchors.chapterAt, 1010000, 'chapter timer resumed at first clock sample 1010000');
  assert.equal(session.game.timer2.paused, false, 'chapter timer is unpaused');
  assert.equal(session.game.timer2.elapsedMs, 100000, 'chapter elapsedMs untouched across resume edge');

  // Playtime should have received the SECOND sample (1010007)
  assert.equal(anchors.playtimeAt, 1010007, 'playtime resumed at second clock sample 1010007');
  assert.equal(session.playTimePaused, false, 'playtime is unpaused');
  assert.equal(session.game.playTimeMs, 10000, 'playTimeMs untouched across resume edge');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-02-collection-restart-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-02-collection-restart-pen", async () => {
/** S07-02 (round 4, reproduce-original): Collection painting leaves the shared
 *  HF pen stale for fast Restart Saved entry.
 *
 *  Native libroomofprey2.arm32:
 *   - Collection_Render @0x744c0: 3-row loop sets HF_SetColor @0x7467c; unselected
 *     rows use literal 0x4c4c4c @0x7490c. Initial cursor 0 renders row 2 unselected,
 *     leaving global HF pen at 0x4c4c4c (RGB565 0x4a69).
 *   - ResReQ_Render @0x74a34: Saved state 1 dispatch @0x74c54..0x74cf8 draws
 *     Text(4,36) ('저장했습니다.') at return 0x74cfc via HF_DrawTextAnchorH2 @0x74cf8
 *     BEFORE HF_SetColor(0xffffff) @0x74d28..0x74d2c resets white for OK label.
 *   - Key flow Title -> Start -> Collection Render -> CLR -> Restart -> Yes ->
 *     ResReQ Yes inherits 0x4c4c4c when intermediate confirmation owners have not rendered.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const A2 = (f) => path.join(ROOT, 'public', 'assets2', f);

const content = loadRoP2Content(JSON.parse(fs.readFileSync(A2('content.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(A2('manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(A2('sprites.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(A2('font-glyphs.json'), 'utf8'));

function payloadRec(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}

function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}

const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'),
    PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'),
    I: bankStubs('i/IMG_I'),
  },
  sprites: {
    M_SUB: payloadRec('s/SPR_M_SUB'),
    TITLE: payloadRec('s/SPR_TITLE'),
    MAIN: payloadRec('s/SPR_MAIN'),
  },
  spriteImages: {
    M_SUB: bankStubs('i/IMG_M_SUB'),
    TITLE: bankStubs('i/IMG_TITLE'),
    MAIN: bankStubs('i/IMG_MAIN'),
  },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function makeMockCtx() {
  return {
    canvas: { width: 240, height: 400 },
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    fillRect() {},
    drawImage() {},
    fillText() {},
    measureText() { return { width: 0 }; },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
  };
}

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-02 native words: Collection_Render leaves 0x4c4c4c and ResReQ state 1 inherits pen before white reset', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // Collection_Render @0x7467c calls HF_SetColor and @0x7490c contains literal 0x4c4c4c
  assert.equal(bin.readUInt32LE(0x7490c), 0x004c4c4c, 'Collection_Render literal @0x7490c == 0x4c4c4c');
  assert.equal(branchTarget(bin, 0x7467c), 0x52c50, 'bl HF_SetColor @0x7467c');
  assert.equal(branchTarget(bin, 0x746bc), 0x55f00, 'bl HF_DrawTextAnchorH @0x746bc');

  // ResReQ_Render state 1 draws T_MAINM[36] @0x74cf8 before HF_SetColor(0xffffff) @0x74d2c
  assert.equal(branchTarget(bin, 0x74cf8), 0x55188, 'bl HF_DrawTextAnchorH2 @0x74cf8 (Saved body)');
  assert.equal(bin.readUInt32LE(0x74d28), 0xe3e004ff, 'mvn r0, #0xff000000 @0x74d28 (white)');
  assert.equal(branchTarget(bin, 0x74d2c), 0x52c50, 'bl HF_SetColor @0x74d2c (after Saved body)');
});

test('S07-02 unit: paintRoP2CollectionPlan publishes final pen #4c4c4c from initial cursor 0 rows', () => {
  const mockCtx = makeMockCtx();
  const plan = describeRoP2CollectionDraw({
    view: 'main',
    heading: '달성률',
    rows: ['엔딩 리스트', '프로필 리스트', '키워드 리스트'],
    sel: 0,
    percent: 10,
  });

  const audit = paintRoP2CollectionPlan(mockCtx, plan, hostAssets);
  assert.equal(audit?.penColor, '#4c4c4c', 'Collection main view with sel 0 finishes on unselected row pen #4c4c4c');
});

test('S07-02 host integration: fast Restart Saved entry after Collection paint inherits #4c4c4c rather than stale title #333333', () => withStrictOriginalRoP2(() => {
  const sharedHfPen = { color: '#333333' }; // Seeded by Title_Render @0x38910
  const mockCtx = makeMockCtx();

  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };
  const now = 1000;
  const game = { mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [], collSwitch: new Uint8Array(64) };
  const saves = createRoP2SavesAdapter({
    storage,
    nowMs: () => now,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });
  saves.beginNewGame();
  saves.reloadTitleRun();

  const titleAdapter = createRoP2TitleAdapter({
    ctx: mockCtx,
    hfPen: sharedHfPen,
    assets: () => hostAssets,
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    session: {
      titleHasSave: () => saves.hasRunSave(),
      titleConfirmInfo: () => saves.peekRun(),
      titleActivate: (target) => {
        if (target === 'confirm:restart:save') {
          saves.loadRun({ full: false, handoff: false });
          return true;
        }
        return false;
      },
    },
  });

  const collectionHub = createRoP2CollectionHubAdapter({
    ctx: mockCtx,
    hfPen: sharedHfPen,
    assets: () => hostAssets,
    content: () => content,
    session: {},
  });

  // 1. Initial title state has sharedHfPen #333333
  assert.equal(sharedHfPen.color, '#333333', 'initial title process pen is #333333');

  // 2. Mount collection hub and paint scheduled frame (cursor 0)
  collectionHub.mount();
  const paintResult = collectionHub.paint({ scheduled: true });
  assert.ok(paintResult, 'collection painted');

  // Shared pen must now reflect the final rendered collection row: #4c4c4c
  assert.equal(sharedHfPen.color, '#4c4c4c', 'collection paint publishes final pen #4c4c4c to shared hfPen');

  // 3. Dismiss collection hub (CLR back to Start menu)
  collectionHub.dismiss();

  // 4. Mount title, navigate through to Start menu, to Restart (row 2), and confirm fast without intermediate confirmation renders
  titleAdapter.mount();
  titleAdapter.handleKey('OK'); // intro -> idle
  titleAdapter.handleKey('OK'); // idle -> exit
  titleAdapter.handleKey('OK'); // exit -> pendingToMenu
  titleAdapter.tick(50);        // pendingToMenu -> toMenu() -> phase: 'menu'
  titleAdapter.handleKey('OK'); // main menu row 0 (Start) -> phase: 'start' (startSel = 1 with existing save)
  titleAdapter.handleKey('down'); // row 1 -> row 2: 다시하기 (Restart)
  titleAdapter.handleKey('OK');   // open restart confirmation dialog (confirmSel: 1 = 아니오)

  // Fast confirmation keys: Left (Yes) -> OK -> Left (Yes) -> OK
  titleAdapter.handleKey('left'); // select Yes (confirmSel: 0)
  titleAdapter.handleKey('OK');   // confirms restart -> enters ResReQ state 0 (isRestart: 0)
  titleAdapter.handleKey('left'); // select Yes in ResReQ (isRestart: 1)
  titleAdapter.handleKey('OK');   // confirms ResReQ -> enters ResReQ state 1 (Saved)

  const snap = titleAdapter.status();
  assert.equal(snap.phase, 'resreq', 'title phase is resreq');
  assert.equal(snap.resreq.resState, 1, 'resreq state is 1 (Saved)');
  assert.equal(snap.resreq.penColor, '#4c4c4c', 'resreq inherits #4c4c4c from collection paint');

  // Describe ResReQ draw plan and assert Saved body text color
  const plan = titleAdapter.plan();
  const savedBody = plan.draws.find((d) => d.kind === 'text' && d.y === 205);
  assert.ok(savedBody, 'found Saved body text op at y=205');
  assert.equal(savedBody.color, '#4c4c4c', 'Saved body text inherits #4c4c4c from Collection');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
