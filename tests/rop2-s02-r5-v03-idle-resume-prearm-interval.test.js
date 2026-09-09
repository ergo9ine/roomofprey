/**
 * S02-V03: Idle resume loses the playtime and chapter interval before callback timer rearm.
 *
 * Native references (libroomofprey2.arm32):
 * - GameFrame_ShowNotify @0x43138:
 *   0x43148 calls GameFrame_PlaytimePause(0) (@0x42f98 -> MC_knlCurrentTime @0x42fc8,
 *   strd [r5, #0x30] @0x42fcc), then 0x43154 tail-calls GameFrame_TimerPause(0)
 *   (@0x430c0 -> MC_knlCurrentTime @0x430f4, strd [r4, #0x18] @0x430f8).
 * - MainFrame_ShowNotify @0x5c048:
 *   0x5c078 calls MyTimer_setTimer @0x68c04 -> MC_knlSetTimer @0x79b7c, which takes
 *   its own currentTime sample at 0x79bb4 and stores sample + delay at 0x79bd8.
 *   MIDASKernelManager::timerLoop @0x80a6c takes a separate admission sample with
 *   strict unsigned (now + 10 > deadline) at 0x80a98..0x80aa4 / 0x80b7c..0x80b80.
 *   timerCB @0x68c60 samples MC_knlCurrentTime again at 0x68c68. None of these calls
 *   re-anchors the playtime or chapter resume timestamps.
 * - GameFrame_KeyProc @0x44d3c ('0' quick-save arm @0x44f68..0x44f7c):
 *   calls GameFrame_TimerPause(1) @0x44f6c, GameFrame_PlaytimePause(1) @0x44f74, then
 *   QuikSave_OnMsgOpen(0) @0x44f7c, banking all elapsed time since the separate
 *   ShowNotify anchors.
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
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { decodeRunSave } from '../src/game/rop2/saves.js';
import {
  createRoP2SavesAdapter,
  projectRoP2RunRecord,
} from '../src/ui/rop2/host/saves.js';
import { saveFlowSelect, saveFlowTick, saveFlowGate } from '../src/ui/rop2/secondary.js';
import { ROP2_SAVE_POPUP } from '../src/render/rop2/secondary.js';
import {
  ROP2_NOKEY,
  ROP2_KEY,
  rop2KeyIntent,
} from '../src/ui/rop2/keys.js';
import {
  ROP2_GF_DEFERRED_KEYS,
  createRoP2KeyLatch,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyProcTail,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
} from '../src/ui/rop2/keylatch.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
  setRoP2FrameSliceMs,
} from '../src/game/rop2/cadence.js';
import {
  ROP2_HUD_DESCRIPTOR,
  hitTestRoP2IdleBottom,
} from '../src/render/native-hud.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ASSETS, 'content.json'), 'utf8')));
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

const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));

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
  walk(ast);
  for (const name of names) {
    assert.ok(found.has(name), `expected ${name} in src/app.js`);
  }
  return found;
}

const HOST_FN_NAMES = [
  'rop2PublishWaitState',
  'rop2GameFrameOwnsKeys',
  'rop2PollRoomTimerAfterInput',
  'rop2GameFrameKeyProcFrame',
  'rop2GameFrameKeyArm',
  'rop2WorldTouchFrame',
  'rop2WorldTouchFrameHead',
  'publishRoP2SavePopup',
  'rop2WorldQuikSave',
  'rop2WorldSaveAdvance',
  'rop2WorldSaveModalInput',
  'rop2GameSlice',
  'syncRoP2SurfaceTransitions',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
  'rop2OnAppHide',
  'rop2OnAppShow',
];
const HOST_DECLS = extractDeclarations(APP_SRC, HOST_FN_NAMES);

function bootShippedScene109Idle() {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(109);
  for (let guard = 0; guard < 2000 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0); guard += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.mapId, 109);
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue.length, 0);
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.limitMs, 180000);
  assert.equal(session.game.timer2.paused, false);
  return session;
}

function createResumeHarness(session, nextNow) {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots, collSwitch: session.game.collSwitch }),
      saveProfileState: () => ({
        options: session.profile?.options ?? [1, 1, 1, 4, 0, 1, 0],
        endings: session.profile?.endings ?? [0, 0, 0, 0],
        smsAgreeCount: 0,
      }),
    },
    publish: () => {},
  });
  let roomAnimSteps = 0;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    content,
    lastClockSampleAt: 90000,
    chapterClockSampleAt: 90000,
    selectClockSampleAt: 0,
    frameSampleAt: 0,
    lastSliceMs: 50,
    playtimePaused: false,
    gameplayResumeAt: 0,
    resumeShowArmed: false,
    appHidden: false,
    resumeShowPending: false,
    resumeAudioPending: false,
    visibilityGen: 0,
    menuLoading: null,
    menuLoadSeq: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => {
      roomAnimSteps += 1;
      return false;
    },
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    noteGameFrameSetElement: () => {},
    syncSceneFromVm: () => {},
  };
  const sandbox = {
    Date: { now: nextNow },
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer: { present: () => {}, presentation: { invalidate: () => {} } },
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => session[name],
    rop2KeyLatch: keyLatch,
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_DIR: { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 },
    ROP2_GF_DEFERRED_KEYS,
    rop2KeyIntent,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    hitTestRoP2IdleBottom,
    rop2SituOn: () => false,
    handleRoP2WorldTap: () => 'world:miss',
    rop2WorldCameraState: () => 0,
    rop2IdleCursorStep: () => 'spent',
    rop2IdlePressOk: () => Promise.resolve('ok'),
    rop2IdleCursorReset: () => 'spent',
    rop2OpenQuickMenu: () => 'spent',
    rop2IdleSituEvent: () => Promise.resolve('spent'),
    openRoP2NativeMenu: () => Promise.resolve(false),
    openRoP2ShortMenu: () => Promise.resolve('spent'),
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
    rop2MenuInheritsPlaytime: () => false,
    rop2ResumeInputFrameDone: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    rop2EventTouchFrameHead: () => {},
    rop2SaveTouchFrameHead: () => {},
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
    paintRoP2Overlays: () => {},
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    runDigest: () => ({ mapId: session.mapId }),
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2VisibilityGen: 0,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 90000,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2EventReturnFrame: false,
    rop2WorldOkDue: false,
    rop2WorldNav: {
      mapId: session.mapId,
      cursor: { x: 120, y: 120, type: 0 },
      camera: { x: 0, y: 0 },
      hover: null,
      view: { showY: 36 },
    },
    rop2WorldNavPublished: `${session.mapId}:120:120:0:0`,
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
      saves,
      title: { tick: () => {}, hideNotify: () => {}, showNotify: () => {}, networkHide: () => {}, flushHostFrameTail: () => {} },
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);
  return {
    sandbox,
    rop2,
    keyLatch,
    store,
    getRoomAnimSteps: () => roomAnimSteps,
  };
}

test('S02-V03 native ELF proof: ShowNotify stamps separate anchors before MC_knlSetTimer rearms, timerLoop enforces strict now+10>deadline, and KeyProc 0 pauses both clocks', () => {
  // GameFrame_ShowNotify @0x43138 -> PlaytimePause(0) @0x43148, TimerPause(0) @0x43154
  assert.equal(branchTarget(BIN, 0x43148), 0x42f98, 'bl GameFrame_PlaytimePause @0x43148');
  assert.equal(branchTarget(BIN, 0x43154), 0x430c0, 'b GameFrame_TimerPause @0x43154');
  assert.equal(branchTarget(BIN, 0x42fc8), 0x79b6c, 'PlaytimePause(0) samples MC_knlCurrentTime @0x42fc8');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x42fcc)), 0xe1c503f0, 'strd r0, r1, [r5, #0x30] @0x42fcc');
  assert.equal(branchTarget(BIN, 0x430f4), 0x79b6c, 'TimerPause(0) samples MC_knlCurrentTime @0x430f4');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430f8)), 0xe1c401f8, 'strd r0, r1, [r4, #0x18] @0x430f8');

  // MainFrame_ShowNotify @0x5c078 -> MyTimer_setTimer @0x68c04 -> MC_knlSetTimer @0x79b7c
  assert.equal(branchTarget(BIN, 0x5c078), 0x68c04, 'bl MyTimer_setTimer @0x5c078');
  assert.equal(branchTarget(BIN, 0x79bb4), 0x80a14, 'MC_knlSetTimer samples currentTime @0x79bb4');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x79bc4)), 0xe0988000, 'adds r8, r8, r0 @0x79bc4');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x79bcc)), 0xe0a99001, 'adc sb, sb, r1 @0x79bcc');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x79bd8)), 0xe1c480f0, 'strd r8, sb, [r4] @0x79bd8');

  // MIDASKernelManager::timerLoop @0x80a6c strict admission: now + 10 > deadline
  assert.equal(branchTarget(BIN, 0x80a6c), 0x80a14, 'timerLoop samples currentTime @0x80a6c');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x80a98)), 0xe0900006, 'adds r0, r0, r6 @0x80a98');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x80aa0)), 0xe1510003, 'cmp r1, r3 @0x80aa0');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x80b7c)), 0xe1500002, 'cmp r0, r2 @0x80b7c');
  assert.equal(branchTarget(BIN, 0x80b80), 0x80aa8, 'bhi #0x80aa8 (strict >) @0x80b80');

  // timerCB @0x68c60 samples MC_knlCurrentTime @0x68c68
  assert.equal(branchTarget(BIN, 0x68c68), 0x79b6c, 'timerCB samples MC_knlCurrentTime @0x68c68');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x68c7c)), 0xe1c300f0, 'strd r0, r1, [r3] @0x68c7c');

  // GameFrame_KeyProc @0x44f68..0x44f7c '0' quick-save arm
  assert.equal(branchTarget(BIN, 0x44f6c), 0x430c0, 'bl GameFrame_TimerPause(1) @0x44f6c');
  assert.equal(branchTarget(BIN, 0x44f74), 0x42f98, 'bl GameFrame_PlaytimePause(1) @0x44f74');
  assert.equal(branchTarget(BIN, 0x44f7c), 0x45b08, 'bl QuikSave_OnMsgOpen(0) @0x44f7c');

  // Shipped scene 109 F0@199 has opcode 28 [3] (3-minute timer)
  const scene109 = scenario.byScene.get(109);
  assert.ok(scene109, 'shipped scene 109 exists');
  const f0Chunk = scene109.functions.chunks.find((c) => c.id === 0);
  assert.ok(f0Chunk, 'shipped scene 109 F0 exists');
  const f0 = fromHex(f0Chunk.hex);
  assert.equal(f0[199], 28, 'scene 109 F0@199 opcode 28');
  assert.equal(f0[200], 3, 'scene 109 F0@200 operand 3 minutes');
});

test('S02-V03 production host route: scene 109 hide/show with separate ShowNotify (200000/200007), rearm (200030) and first callback (200040) banks 10040/10040 on quick save', async () => {
  const session = bootShippedScene109Idle();
  session.game.playTimeMs = 0;
  session.game.timer2.elapsedMs = 0;

  const samples = [
    100000, // HideNotify PlaytimePause(1) sample
    100007, // HideNotify TimerPause(1) sample
    200000, // ShowNotify PlaytimePause(0) sample
    200007, // ShowNotify TimerPause(0) sample
    200030, // MC_knlSetTimer armNow (deadline = 200040)
    200030, // timerLoop admission sample: 200030 + 10 > 200040 is false
  ];
  let fallbackNow = 200040;
  const h = createResumeHarness(session, () => (samples.length > 0 ? samples.shift() : fallbackNow));

  try {
    // 1. Hide at 100000 / 100007 from anchors at 90000 -> banks 10000 and 10007
    h.sandbox.rop2OnAppHide();
    assert.equal(session.game.playTimeMs, 10000, 'HideNotify banks 10000 ms playtime');
    assert.equal(session.game.timer2.elapsedMs, 10007, 'HideNotify banks 10007 ms chapter elapsed');
    assert.equal(session.game.timer2.paused, true, 'chapter timer paused on hide');
    assert.equal(h.rop2.playtimePaused, true, 'playtime paused on hide');

    // 2. Show + first host frame: ShowNotify stamps 200000 / 200007, MC_knlSetTimer arms at 200030 (due 200040),
    //    and strict timerLoop admission (200030 + 10 > 200040) rejects this millisecond.
    h.sandbox.rop2OnAppShow();
    const showFrameAdmitted = await h.sandbox.rop2FrameOwnerOnce(200030);
    assert.equal(showFrameAdmitted, false, 'arm millisecond 200030 is rejected by strict now+10 > deadline');
    assert.equal(h.rop2.gameplayResumeAt, 200000, 'PlaytimePause(0) anchor stamped at 200000');
    assert.equal(h.rop2.chapterClockSampleAt, 200007, 'TimerPause(0) anchor stamped at 200007');
    assert.equal(h.sandbox.rop2FrameDue, 200040, 'MC_knlSetTimer deadline set to 200030 + 10 = 200040');
    assert.equal(h.getRoomAnimSteps(), 0, 'no room animation step ran before admitted callback');

    // 3. First admitted callback at 200040 with '0' quick-save latched:
    //    accrues [200000, 200030] (30 ms play) + [200007, 200030] (23 ms chapter) + [200030, 200040] (10 ms slice)
    fallbackNow = 200040;
    rop2GameFrameKeyPressed(h.keyLatch, 0x30, 200040);
    const firstAdmitted = await h.sandbox.rop2FrameOwnerOnce(200040);
    assert.equal(firstAdmitted, true, 'callback admitted at 200040 (200040 + 10 > 200040)');
    assert.equal(h.getRoomAnimSteps(), 1, 'exactly one animation step ran on the admitted callback');
    assert.equal(session.game.playTimeMs, 10040, 'playtime includes 30 ms pre-rearm + 10 ms slice = 10040 ms');
    assert.equal(session.game.timer2.elapsedMs, 10040, 'chapter elapsed includes 23 ms pre-rearm + 10 ms slice = 10040 ms');
    assert.equal(
      session.game.timer2.limitMs - session.game.timer2.elapsedMs,
      169960,
      'remaining chapter time is 180000 - 10040 = 169960 ms',
    );
    assert.equal(session.game.timer2.paused, true, 'KeyProc 0 paused chapter timer');
    assert.equal(h.rop2.playtimePaused, true, 'KeyProc 0 paused playtime');
    assert.ok(h.sandbox.rop2WorldSaveStep !== 0, 'QuikSave modal armed by KeyProc 0');

    // 4. Drive SysMenu_ProcessSave frames (step 3 -> 2 -> 1) to write the actual run save record
    for (const saveFrameClock of [200090, 200140]) {
      fallbackNow = saveFrameClock;
      h.sandbox.rop2Pump();
      for (let i = 0; i < 8; i += 1) await Promise.resolve();
    }
    assert.equal(h.sandbox.canvas.dataset.rop2Quicksave, 'saved', 'QuikSave wrote the run checkpoint');
    let atHex = null;
    for (const raw of h.store.values()) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.at === 'string') atHex = parsed.at;
      } catch { /* non-JSON entry */ }
    }
    assert.ok(atHex, 'serialized rop2:at save record exists');
    const decoded = decodeRunSave(fromHex(atHex));
    assert.equal(decoded.playTimeMs, 10040, 'persisted run save playtime matches APK 10040 ms');
    assert.equal(decoded.timerRemainingMs, 169960, 'persisted run save remaining timer matches APK 169960 ms');
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S02-V03 production host route: subsequent exploration frames do not double-charge ShowNotify pre-rearm intervals', async () => {
  const session = bootShippedScene109Idle();
  session.game.playTimeMs = 0;
  session.game.timer2.elapsedMs = 0;

  const samples = [
    100000, // HideNotify PlaytimePause(1)
    100007, // HideNotify TimerPause(1)
    200000, // ShowNotify PlaytimePause(0)
    200007, // ShowNotify TimerPause(0)
    200030, // MC_knlSetTimer armNow
    200030, // timerLoop admission sample (not admitted)
  ];
  let fallbackNow = 200040;
  const h = createResumeHarness(session, () => (samples.length > 0 ? samples.shift() : fallbackNow));

  try {
    h.sandbox.rop2OnAppHide();
    h.sandbox.rop2OnAppShow();
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(200030), false);

    // First admitted frame at 200040 (without quick save)
    fallbackNow = 200040;
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(200040), true);
    assert.equal(session.game.playTimeMs, 10040);
    assert.equal(session.game.timer2.elapsedMs, 10040);
    assert.equal(h.rop2.gameplayResumeAt, 0, 'gameplayResumeAt cleared after first admitted frame');
    assert.equal(h.rop2.lastClockSampleAt, 200040, 'playtime anchor advanced to 200040');
    assert.equal(h.rop2.chapterClockSampleAt, 200040, 'chapter anchor advanced to 200040');
    assert.equal(h.getRoomAnimSteps(), 1);

    // Second admitted frame at 200090 (+50 ms): charges only +50 ms on each clock
    h.sandbox.rop2Pump(); // arms next due if needed or runs owner
    for (let i = 0; i < 8; i += 1) await Promise.resolve();
    fallbackNow = 200090;
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(200090), true);
    assert.equal(session.game.playTimeMs, 10090, 'second frame charges only 50 ms playtime');
    assert.equal(session.game.timer2.elapsedMs, 10090, 'second frame charges only 50 ms chapter elapsed');
    assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 169910);
    assert.equal(h.getRoomAnimSteps(), 2, 'one animation step per admitted callback');
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S02-V03 production host route: signed rollback before MC_knlSetTimer rearm (200000/200007 -> 199030 -> 199040) banks 9040/9040 on quick save and across later frames', async () => {
  const session = bootShippedScene109Idle();
  session.game.playTimeMs = 0;
  session.game.timer2.elapsedMs = 0;

  const samples = [
    100000, // HideNotify PlaytimePause(1) -> banks 10000
    100007, // HideNotify TimerPause(1) -> banks 10007
    200000, // ShowNotify PlaytimePause(0) anchor
    200007, // ShowNotify TimerPause(0) anchor
    199030, // MC_knlSetTimer armNow after backward clock jump (deadline = 199040)
    199030, // timerLoop admission sample: 199030 + 10 > 199040 is false
  ];
  let fallbackNow = 199040;
  const h = createResumeHarness(session, () => (samples.length > 0 ? samples.shift() : fallbackNow));

  try {
    h.sandbox.rop2OnAppHide();
    assert.equal(session.game.playTimeMs, 10000);
    assert.equal(session.game.timer2.elapsedMs, 10007);

    h.sandbox.rop2OnAppShow();
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(199030), false, 'arm millisecond rejected');
    assert.equal(h.rop2.gameplayResumeAt, 200000);
    assert.equal(h.rop2.chapterClockSampleAt, 200007);
    assert.equal(h.sandbox.rop2FrameDue, 199040);

    // First admitted callback at 199040 with '0' quick-save:
    // signed deltas: play = 10000 + (199040 - 200000) = 9040; chapter = 10007 + (199040 - 200007) = 9040.
    fallbackNow = 199040;
    rop2GameFrameKeyPressed(h.keyLatch, 0x30, 199040);
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(199040), true, 'callback admitted at 199040');
    assert.deepEqual(
      { play: session.game.playTimeMs, chapter: session.game.timer2.elapsedMs },
      { play: 9040, chapter: 9040 },
      'pause banks must include signed resume-to-arm interval',
    );
    assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 170960);

    for (const saveFrameClock of [199090, 199140]) {
      fallbackNow = saveFrameClock;
      h.sandbox.rop2Pump();
      for (let i = 0; i < 8; i += 1) await Promise.resolve();
    }
    let atHex = null;
    for (const raw of h.store.values()) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.at === 'string') atHex = parsed.at;
      } catch { /* non-JSON entry */ }
    }
    assert.ok(atHex, 'serialized rop2:at save record exists');
    const decoded = decodeRunSave(fromHex(atHex));
    assert.equal(decoded.playTimeMs, 9040, 'persisted run save playtime is 9040 ms');
    assert.equal(decoded.timerRemainingMs, 170960, 'persisted run save remaining timer is 170960 ms');
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }

  // Also verify mixed rollback (200000 / 199007, arm 199030, frame 199040 -> 9040 / 10040)
  // and subsequent frame accrual (+50 ms -> 9090 / 10090) without double-charging.
  const mixedSession = bootShippedScene109Idle();
  mixedSession.game.playTimeMs = 0;
  mixedSession.game.timer2.elapsedMs = 0;
  const mixedSamples = [100000, 100007, 200000, 199007, 199030, 199030];
  let mixedNow = 199040;
  const mh = createResumeHarness(mixedSession, () => (mixedSamples.length > 0 ? mixedSamples.shift() : mixedNow));
  try {
    mh.sandbox.rop2OnAppHide();
    mh.sandbox.rop2OnAppShow();
    assert.equal(await mh.sandbox.rop2FrameOwnerOnce(199030), false);
    mixedNow = 199040;
    assert.equal(await mh.sandbox.rop2FrameOwnerOnce(199040), true);
    assert.deepEqual(
      { play: mixedSession.game.playTimeMs, chapter: mixedSession.game.timer2.elapsedMs },
      { play: 9040, chapter: 10040 },
      'mixed ShowNotify rollback banks 9040 play and 10040 chapter',
    );
    mh.sandbox.rop2Pump();
    for (let i = 0; i < 8; i += 1) await Promise.resolve();
    mixedNow = 199090;
    assert.equal(await mh.sandbox.rop2FrameOwnerOnce(199090), true);
    assert.deepEqual(
      { play: mixedSession.game.playTimeMs, chapter: mixedSession.game.timer2.elapsedMs },
      { play: 9090, chapter: 10090 },
      'next exploration frame adds only 50 ms to each clock',
    );
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S02-V03 genuine within-frame resume offset (without ShowNotify) still deducts intra-slice offset', () => {
  const session = bootShippedScene109Idle();
  session.game.playTimeMs = 0;
  session.game.timer2.elapsedMs = 0;
  const h = createResumeHarness(session, () => 10050);
  try {
    // Simulate a within-frame resume stamped at 10020 inside a [10000, 10050] slice (e.g. beginRoP2Opening):
    h.rop2.resumeShowArmed = false;
    h.rop2.gameplayResumeAt = 10020;
    h.rop2.chapterClockSampleAt = 10035;
    h.rop2.frameSampleAt = 10050;
    h.sandbox.rop2GameSlice(50);
    assert.equal(session.game.playTimeMs, 30, 'within-frame play offset 20 ms deducted from 50 ms slice');
    assert.equal(session.game.timer2.elapsedMs, 15, 'within-frame chapter offset 35 ms deducted from 50 ms slice');
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});
