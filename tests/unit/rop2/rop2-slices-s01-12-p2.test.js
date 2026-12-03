// Consolidated unit suite (12 source files): tests/unit/rop2/rop2-slices-s01-12-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent } from '../../../src/game/state.js';
import { createRoP2Boot, rop2SceneBackdropId } from '../../../src/packs/rop2/core/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { cursorHandoffRescanRoP2, cursorInitRoP2, cursorRefreshRoP2, hitTestRoP2, resolveWorldTapRoP2, ROP2_EDGE_NONE, ROP2_EVENT_NONE, ROP2_TRIGGER_ENTRY, ROP2_TRIGGER_OK, rop2MapViewRect } from '../../../src/packs/rop2/core/cursor.js';
import { decodeRunSave, encodeRunSave, PLAYTIME_CLAMP_MS } from '../../../src/packs/rop2/core/saves.js';
import { backgroundName, decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { getSwitchSelect } from '../../../src/packs/rop2/core/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { isRoP2IdleRoomOwner, paintRoP2TimerHud, planTimerHud, roP2TimerReadout, spriteResourceNames } from '../../../src/packs/rop2/render/room.js';
import { ROP2_SAVE_POPUP } from '../../../src/packs/rop2/render/secondary.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2SelectAdapter } from '../../../src/packs/rop2/ui/host/select.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, ROP2_NOKEY as __imp_1_ROP2_NOKEY, rop2GameFrameKeyGate, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY as __imp_2_ROP2_NOKEY, rop2KeyIntent } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/ui/menu.js';
import { saveFlowGate, saveFlowSelect, saveFlowTick } from '../../../src/packs/rop2/ui/secondary.js';
import { hitTestRoP2IdleBottom, ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { chromePath } from '../../helpers/chrome-path.mjs';
import { APP_SRC as __imp_0_APP_SRC, extractFunction } from '../../helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import { decodePngRgba, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { bootRoP2Host } from '../../helpers/rop2-s22-host.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs, { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { dirname, extname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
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

// --- tests/rop2-s02-r4-01-chapter-warning-pause-sample.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r4-01-chapter-warning-pause-sample", async () => {
/** S02-R4-01 — Chapter warning pauses accrue through a fresh pause-time clock sample
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_drawTimer @0x45108:
 *     0x4511c bl GameFrame_getCurRemainTime (@0x43058): samples MC_knlCurrentTime @0x43094 (sample 1)
 *     0x45800 bl MC_knlCurrentTime: second sample for expiry compare @0x457c0 (sample 2)
 *     0x4574c..0x45788: strict remaining < warningMinutes * 60000 check
 *     0x4579c bl GameFrame_TimerPause(1) (@0x430c0): pause timer before event dispatch
 *     0x457b0 bl EventMgr_checkAndDoEvent(-1, eventId): dispatch warning event
 *   - GameFrame_TimerPause @0x430c0:
 *     Running-to-paused path (@0x43100..0x4311c) samples MC_knlCurrentTime @0x43104 (sample 3)
 *     and stores elapsed + now - start at 0x4311c.
 *     This freezes the timer with elapsed accrued up to the actual pause sample.
 *     Expiry compare at 0x457c0 uses the independent earlier snapshot (sample 2).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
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

const FN_NAMES = ['rop2PollRoomTimerAfterInput'];
const DECLS = extractDeclarations(appSrc, FN_NAMES);

test('S02-R4-01 ELF words: GameFrame_drawTimer alarm path calls TimerPause(1) which samples MC_knlCurrentTime @0x43104', () => {
  // GameFrame_drawTimer @0x45108
  assert.equal(u32(0x4511c), 0xebfff7cd, 'bl GameFrame_getCurRemainTime @0x4511c');
  assert.equal(u32(0x45788), 0x9a00000c, 'bls #0x457c0 @0x45788 (strict remain < alarmMs)');
  assert.equal(u32(0x4579c), 0xebfff647, 'bl GameFrame_TimerPause @0x4579c on alarm');
  assert.equal(u32(0x457b0), 0xebffe860, 'bl EventMgr_checkAndDoEvent @0x457b0 on alarm');
  assert.equal(u32(0x45800), 0xeb00d0d9, 'bl MC_knlCurrentTime @0x45800 for expiry re-sample');

  // GameFrame_TimerPause @0x430c0: running-to-paused path samples MC_knlCurrentTime @0x43104 and stores elapsed
  assert.equal(u32(0x43104), 0xeb00da98, 'bl MC_knlCurrentTime @0x43104 in TimerPause(1)');
  assert.equal(u32(0x4311c), 0xe1c422f0, 'strd r2, r3, [r4, #0x20] @0x4311c (store elapsed + now - start)');
});

function settle(session, pick = 1) {
  for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0); i += 1) {
    if (session.wait === 'dialogue') {
      while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
      session.requestDialogueAdvance(() => true);
    } else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(pick);
    else if (session.wait === 'delay') session.cutDelay();
    session.tick(50);
  }
}

test('S02-R4-01 shipped SCR_M_126: chapter warning freezes at pause sample (elapsed 120003, remaining 59997)', () => {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(126);
  settle(session);

  // SCR_M_126 function 0: opcode 28 [3] (3 min = 180000 ms), opcode 29 [1, 5] (1 min warning, chunk 5)
  assert.equal(session.game.timer2.limitMs, 180000);
  assert.equal(session.game.timer2.tickAlarmMinutes, 1);
  assert.equal(session.game.timer2.tickAlarmEventId, 5);

  session.game.timer2.elapsedMs = 0;

  // Simulate entry at 121001 (delta 120001 since start 1000 -> remain 59999 < 60000)
  // clock provider: first read at expiry compare (121002 - 121001 = 1 ms extra)
  //                 second read at pause time (121003 - 121001 = 2 ms extra)
  let n = 0;
  const deltas = [1, 2];
  const clock = () => deltas[Math.min(n++, deltas.length - 1)];

  const fired = session.pollRoomTimer(clock, 120001);
  assert.equal(fired, 'alarm', 'warning alarm fired');
  assert.equal(session.game.timer2.paused, true, 'TimerPause(1) paused the timer');
  assert.equal(session.game.timer2.tickAlarmMinutes, -1, 'alarm disarmed');
  assert.equal(session.game.timer2.tickAlarmEventId, -1, 'event disarmed');
  assert.equal(session.game.timer2.elapsedMs, 120003, 'elapsed accrued through pause-time sample 121003 (120001 + 2)');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 59997, 'remaining frozen at 59997 ms');

  const alarmFx = session.effects.find((e) => e.type === 'timerAlarm');
  assert.ok(alarmFx, 'timerAlarm effect produced');
  assert.equal(alarmFx.remainMs, 59997, 'effect carries post-pause remaining 59997 ms');
  assert.equal(session.effects.some((e) => e.type === 'timerExpiry'), false, 'expiry did not fire (tested sample 2: 120002 < 180000)');
});

test('S02-R4-01 production host rop2PollRoomTimerAfterInput with shipped SCR_M_24: freezes at pause-time sample 121003', () => {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(24);
  settle(session);

  assert.equal(session.wait, null, 'scene 24 settled to room idle');
  assert.equal(session.game.timer2.limitMs, 600000, '10 minute timer armed');
  assert.equal(session.game.timer2.tickAlarmMinutes, 8, '8 minute warning armed');
  assert.equal(session.game.timer2.tickAlarmEventId, 18, 'warning condition chunk 18');

  // Set up host harness
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2 = {
    session,
    menuLoading: null,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 1000,
    chapterClockSampleAt: 1000,
  };

  let dateNowCalls = 0;
  // Date.now reads:
  // 1: wallAt at entry = 121001 (renderDeltaMs = 121001 - 1000 = 120001 -> remain = 479999 < 480000)
  // 2: expiry clock sample = 121002 (expiryElapsedMs = 120001 + 1 = 120002)
  // 3: pause clock sample = 121003 (t.elapsedMs = 120001 + 2 = 120003)
  const dateReads = [121001, 121002, 121003, 121003, 121003];
  const customDate = {
    now: () => dateReads[Math.min(dateNowCalls++, dateReads.length - 1)],
  };

  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    Date: customDate,
    canvas,
    rop2,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RenderOwnedEventPending: false,
  };
  vm.createContext(sandbox);
  vm.runInContext(DECLS.get('rop2PollRoomTimerAfterInput'), sandbox);

  session.effects.length = 0;
  const polled = sandbox.rop2PollRoomTimerAfterInput(session.snapshot());
  assert.equal(polled, true, 'pollRoomTimer fired');
  assert.equal(session.game.timer2.paused, true, 'timer is paused');
  assert.equal(session.game.timer2.elapsedMs, 120003, 'elapsed accrued through pause sample 121003');
  assert.equal(session.snapshot().timer2.remainingMs, 479997, 'remaining frozen at 479997 ms');
  assert.equal(rop2.chapterClockSampleAt, 0, 'host dropped chapterClockSampleAt when paused to avoid charging twice');

  const alarmFx = session.effects.find((e) => e.type === 'timerAlarm');
  assert.ok(alarmFx, 'timerAlarm effect produced');
  assert.equal(alarmFx.remainMs, 479997, 'alarm effect carries post-pause remaining 479997 ms');
  assert.notEqual(session.wait, null, 'function 41 started');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-r5-01-choice-clock-rollback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r5-01-choice-clock-rollback", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S02-R5-01: Reproduce signed wall-clock rollback in timed choice creation, pause/resume, and hide/show paths.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_drawSTimer @0x3d484:
 *      0x3d77c..0x3d7e4 subtracts both MC_knlCurrentTime samples (@0x3d798, @0x3d7c8)
 *      from the signed 64-bit STimer anchor ([ev+0x3a0]) without a zero floor;
 *      0x3d7f4..0x3d88c derives displayed seconds from the first sample;
 *      0x3d728..0x3d764 commits the selected switch (GameData_setSwitchSelect @0x406f8)
 *      when displayed seconds <= 0.
 *  - EventMgr_STimerOn @0x3a484:
 *      0x3a4a8..0x3a4bc stamps [ev+0x3a0] = currentTime() and zeroes [ev+0x3a8].
 *  - EventMgr_STimerPause @0x3a25c:
 *      0x3a298..0x3a2a0 re-stamps [ev+0x3a0] = currentTime() on resume (arg 0);
 *      0x3a2a8..0x3a2cc folds signed [ev+0x3a8] + currentTime() - [ev+0x3a0] on pause (arg 1)
 *      with no zero floor.
 *  - EventMgr_OnMsgEvent @0x39b9c:
 *      Installs MainFrame_GameHideNotifySM @0x5c01c and MainFrame_GameShowNotifySM @0x5bfe8,
 *      which only control sound and leave STimer anchored to wall time.
 *  - MC_knlCurrentTime @0x79b6c -> MIDASKernelManager::currentTime @0x80a14 -> ftime @0x1d89c
 *      (libmidas_bridge.so @0x1bc06c -> system_clock::now @0x326534 -> CLOCK_REALTIME).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'))
  && fs.existsSync(path.join(ASSETS, 'manifest.json'));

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
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

function createShippedSession() {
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
  return { scenario, session };
}

function prepareScene2BeforeChoice(scenario, session) {
  const scene2 = scenario.byScene.get(2);
  const fn21Chunk = scene2.functions.chunks.find((c) => c.id === 21);
  const fn21Ins = decodeRoP2Function(fn21Chunk.hex, { mapId: 2, chunkId: 21 });
  const itemSite = fn21Ins.find((ins) => ins.offset === 54);
  assert.equal(itemSite?.opcode, 31, 'shipped SCR_M_02 F21@54 grants item 9');
  assert.deepEqual(Array.from(itemSite?.operands ?? []), [9]);

  const fn25Chunk = scene2.functions.chunks.find((c) => c.id === 25);
  const fn25Ins = decodeRoP2Function(fn25Chunk.hex, { mapId: 2, chunkId: 25 });
  const choiceSite = fn25Ins.find((ins) => ins.offset === 79);
  assert.equal(choiceSite?.opcode, 65, 'shipped SCR_M_02 F25@79 is timed choice opcode 65');
  assert.deepEqual(Array.from(choiceSite?.operands ?? []), [15, 104, 105, 106, 0, 1]);

  session.enterMap(2);
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 300) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'scene 2 entry drained to idle');

  session.execute({ id: 21, pc: 0 }, { opcode: 31, operands: [9], offset: 54 });
  if (session.wait === 'popup') session.dismissPopup();
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 500) {
    guard += 1;
    session.tick(50);
  }
  const slot9 = session.game.itemSlots.indexOf(9);
  assert.ok(slot9 >= 0, 'item 9 in inventory');
  session.selectUseSlot(slot9);
  session.setUseCursorIndex(9);
  assert.equal(session.inspect(7), true, 'shipped C7 routes useItemEq(9) -> F25');
  return { fn25Ins };
}

function makeExtraScope() {
  return {
    rop2AccrueInheritedMenuPlaytime() {},
    rop2GameFrameKeyProcFrame() {},
    rop2PollRoomTimerAfterInput() {},
    rop2ReplayLatchedWorldOk() {},
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav() {},
    rop2PublishNavCursor() {},
    rop2PublishRoomCursor() {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone() {},
    ROP2_DRAW_BACK: null,
    rop2MenuScheduledStep() {},
    rop2MenuRenderTailTouch() {},
    rop2MenuAnimPending: false,
    async rop2RepaintScheduled() {},
  };
}

function selectSwitchBit(session, idx) {
  return getSwitchSelect(session.game, idx) ? 1 : 0;
}

test('S02-R5-01 ELF words: drawSTimer signed two-sample subtraction, STimerPause signed fold, and timeout switch write', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
  assert.equal(branchTarget(BIN, 0x3d798), 0x79b6c, '0x3d798: bl MC_knlCurrentTime (first sample)');
  assert.equal(u32(0x3d7b4), 0xe0566002, '0x3d7b4: subs r6, r6, r2');
  assert.equal(u32(0x3d7b8), 0xe0c77003, '0x3d7b8: sbc r7, r7, r3');
  assert.equal(branchTarget(BIN, 0x3d7c8), 0x79b6c, '0x3d7c8: bl MC_knlCurrentTime (second sample)');
  assert.equal(u32(0x3d7d4), 0xe0582002, '0x3d7d4: subs r2, r8, r2');
  assert.equal(u32(0x3d7d8), 0xe0c93003, '0x3d7d8: sbc r3, r9, r3');
  assert.equal(branchTarget(BIN, 0x3d764), 0x406f8, '0x3d764: bl GameData_setSwitchSelect');
  assert.equal(u32(0x3a2bc), 0xe0562002, '0x3a2bc: STimerPause subs r2, r6, r2');
  assert.equal(u32(0x3a2c4), 0xe0922000, '0x3a2c4: STimerPause adds r2, r2, r0');
  assert.equal(branchTarget(BIN, 0x80a20), 0x1d89c, '0x80a20: currentTime -> ftime PLT');
});

test('S02-R5-01 shipped SCR_M_02 F25@79 hide/resume rollback: 101000->14s, 98000->17s, 112001->2s (bit0=0), 114001->0s (bit0=1)', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(async () => {
  const { scenario, session } = createShippedSession();
  prepareScene2BeforeChoice(scenario, session);
  let guard = 0;
  while (session.wait !== 'select' && guard < 300) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select');
  session.select.timerElapsedMs = 0;
  session.select.displaySeconds = 15;
  session.select.firstDrawDone = true;
  session.select.timerAnchorMs = null;

  const h = createRealRoP2HostContext({ src: APP_SRC, session, extraScope: makeExtraScope() });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    selectClockSampleAt: 100000,
    chapterClockSampleAt: 0,
  });

  // Draw at 101000 shows 14
  h.setNow(101000);
  h.sandbox.rop2FrameLastSample = 101000;
  h.sandbox.rop2.frameSampleAt = 101000;
  h.sandbox.rop2GameSlice(1000);
  h.sandbox.rop2.frameSampleAt = 0;
  assert.equal(session.select.displaySeconds, 14);
  assert.equal(selectSwitchBit(session, 0), 0);

  // Hide at 101000, resume at 98000 -> shows 17
  h.setNow(101000);
  h.sandbox.rop2OnAppHide();
  h.setNow(98000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(98000);
  assert.equal(session.select.timerElapsedMs, -2000);
  assert.equal(session.select.displaySeconds, 17);
  assert.equal(selectSwitchBit(session, 0), 0);

  // At 112001 (+14001 ms from 98000 => elapsed 12001 ms) shows 2 and select bit 0 is still 0
  h.setNow(112001);
  h.sandbox.rop2FrameLastSample = 98000;
  h.sandbox.rop2.frameSampleAt = 112001;
  h.sandbox.rop2GameSlice(14001);
  h.sandbox.rop2.frameSampleAt = 0;
  assert.equal(session.select.timerElapsedMs, 12001);
  assert.equal(session.select.displaySeconds, 2);
  assert.equal(session.select.confirmed, false);
  assert.equal(selectSwitchBit(session, 0), 0);

  // At 114001 (elapsed 14001 ms) shows 0 and commits select bit 0 = 1
  h.setNow(114001);
  h.sandbox.rop2FrameLastSample = 112001;
  h.sandbox.rop2.frameSampleAt = 114001;
  h.sandbox.rop2GameSlice(2000);
  h.sandbox.rop2.frameSampleAt = 0;
  assert.equal(session.select.timerElapsedMs, 14001);
  assert.equal(session.select.displaySeconds, 0);
  assert.equal(session.select.confirmed, true);
  assert.equal(selectSwitchBit(session, 0), 1);
}));

test('S02-R5-01 shipped SCR_M_02 F25@79 creation render rollback: STimerOn at 100000 then drawSTimer at 98000 preserves -2000 ms / 17 s and commits at 114001', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(() => {
  const { scenario, session } = createShippedSession();
  prepareScene2BeforeChoice(scenario, session);

  // Advance F25 up to the final dialogue right before opcode 65 @ offset 79,
  // then advance dialogue with wall clock wired so opcode 65 STimerOn stamps 100000
  // and the creation host frame draws STimer at rolled-back sample 98000.
  let guard = 0;
  while (guard < 300) {
    guard += 1;
    const head = session.funcQueue?.[0];
    const nextIns = head?.instructions?.[head.pc];
    if (session.wait === 'dialogue' && nextIns?.opcode === 65 && nextIns?.offset === 79) {
      break;
    }
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'dialogue', 'parked at dialogue right before F25@79 opcode 65');

  // Sample order:
  // 1) STimerOn @0x3a4a8 inside advanceDialogue() -> 100000
  // 2) rop2GameSlice head Date.now() (wallAt) -> 100000
  // 3) drawSTimer sample1 @0x3d798 -> 98000
  // 4) drawSTimer sample2 @0x3d7c8 -> 98000
  let samples = [100000, 100000, 98000, 98000];
  let sampleIdx = 0;
  const readWall = () => samples[Math.min(sampleIdx++, samples.length - 1)];

  const h = createRealRoP2HostContext({ src: APP_SRC, session, extraScope: makeExtraScope() });
  h.sandbox.Date = { now: readWall };
  h.sandbox.performance = { now: readWall };
  session.setWallClockNow(readWall);
  try {
    session.advanceDialogue();
  } finally {
    session.setWallClockNow(null);
  }
  assert.equal(session.wait, 'select', 'F25@79 timed choice created');
  assert.equal(session.select.timerAnchorMs, 100000, 'STimerOn stamped 100000');

  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    frameSampleAt: 100000,
    lastClockSampleAt: 99950,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
  });

  // Creation frame at head 100000: wallAt=100000, STimerOn=100000, drawSTimer samples 98000/98000
  h.sandbox.rop2GameSlice(50);
  h.sandbox.rop2.frameSampleAt = 0;
  assert.equal(session.wait, 'select');
  assert.equal(session.select.timerElapsedMs, -2000, 'creation render preserves signed 98000 - 100000 = -2000 ms');
  assert.equal(session.select.displaySeconds, 17, 'creation render shows 17 s after -2000 ms rollback');
  assert.equal(selectSwitchBit(session, 0), 0);

  // Next frame at 112001 (deltaMs from head 100000 is 12001 ms): APK elapsed is 112001 - 100000 = 12001 ms -> 2 s, unconfirmed
  samples = [112001];
  sampleIdx = 0;
  h.sandbox.rop2.frameSampleAt = 112001;
  h.sandbox.rop2GameSlice(12001);
  h.sandbox.rop2.frameSampleAt = 0;
  assert.equal(session.select.timerElapsedMs, 12001, 'at 112001 elapsed is 12001 ms');
  assert.equal(session.select.displaySeconds, 2, 'at 112001 displays 2 s');
  assert.equal(session.select.confirmed, false);
  assert.equal(selectSwitchBit(session, 0), 0);

  // Frame at 114001 (+2000 ms): APK elapsed is 14001 ms -> 0 s, commits select bit 0 = 1
  samples = [114001];
  sampleIdx = 0;
  h.sandbox.rop2.frameSampleAt = 114001;
  h.sandbox.rop2GameSlice(2000);
  h.sandbox.rop2.frameSampleAt = 0;
  assert.equal(session.select.timerElapsedMs, 14001);
  assert.equal(session.select.displaySeconds, 0);
  assert.equal(session.select.confirmed, true);
  assert.equal(selectSwitchBit(session, 0), 1);
}));

test('S02-R5-01 shipped SCR_M_02 F25@79 STimerPause CLR fold & resume render rollback preserve signed deltas', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(() => {
  const { scenario, session } = createShippedSession();
  prepareScene2BeforeChoice(scenario, session);
  let guard = 0;
  while (session.wait !== 'select' && guard < 300) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select');
  session.select.timerElapsedMs = 0;
  session.select.displaySeconds = 15;
  session.select.firstDrawDone = true;
  session.select.timerAnchorMs = null;

  let currentNow = 101000;
  const h = createRealRoP2HostContext({ src: APP_SRC, session, extraScope: makeExtraScope() });
  h.sandbox.Date = { now: () => currentNow };
  h.sandbox.performance = { now: () => currentNow };
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    frameSampleAt: 101000,
    lastClockSampleAt: 100000,
    selectClockSampleAt: 100000,
    chapterClockSampleAt: 0,
  });

  // Draw at 101000 -> elapsed 1000 ms, displaySeconds 14
  h.sandbox.rop2GameSlice(1000);
  h.sandbox.rop2.frameSampleAt = 0;
  assert.equal(session.select.timerElapsedMs, 1000);
  assert.equal(session.select.displaySeconds, 14);
  assert.equal(h.sandbox.rop2.selectClockSampleAt, 101000);

  // Mount production select seam and press CLR at rolled-back wall time 98000 (-3000 ms -> banked -2000 ms)
  const seamStart = APP_SRC.indexOf('// ---- select (op64/65) seam ----');
  const seamEnd = APP_SRC.indexOf('// ---- acquisition popup seam ----', seamStart);
  let menuOpen = false;
  const seam = new Function('rop2', 'canvas', 'wall', 'openMenu', `
    const Date = { now: wall };
    const rop2FrameLastSample = 101000;
    const rop2VmFn = (name) => rop2.session[name];
    const openRoP2SelectMenuOverSelect = async () => { openMenu(); return true; };
    ${extractFunction(APP_SRC, 'rop2FoldSelectTimerWall')}
    return { ${APP_SRC.slice(seamStart, seamEnd)} };
  `)(h.sandbox.rop2, h.canvas, () => currentNow, () => { menuOpen = true; });
  const adapter = createRoP2SelectAdapter({ canvas: h.canvas, session: seam });
  adapter.mount();

  currentNow = 98000;
  assert.equal(adapter.handleKey('CLR'), 'back');
  assert.equal(menuOpen, true);
  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, -2000, 'STimerPause(1) @0x3a2bc..0x3a2cc folds 1000 + (98000 - 101000) = -2000 ms');
  assert.equal(session.select.displaySeconds, 17);

  // Close menu and resume: STimerPause(0) stamps 200000, then backward jump makes drawSTimer sample 199000/199000 (-1000 ms more => -3000 ms / 18 s)
  menuOpen = false;
  const resumeReads = [200000, 200000, 199000, 199000];
  let idx = 0;
  h.sandbox.Date = { now: () => resumeReads[Math.min(idx++, resumeReads.length - 1)] };
  h.sandbox.rop2.frameSampleAt = 200000;
  h.sandbox.rop2GameSlice(50);
  h.sandbox.rop2.frameSampleAt = 0;
  assert.equal(session.select.timerPaused, false);
  assert.equal(session.select.timerElapsedMs, -3000, 'resume render preserves -2000 + (199000 - 200000) = -3000 ms');
  assert.equal(session.select.displaySeconds, 18, '15000 - (-3000) = 18000 ms displays 18 s');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-r5-02-notebook-clock-rollback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r5-02-notebook-clock-rollback", async () => {
      const ROP2_NOKEY = __imp_1_ROP2_NOKEY;
      const APP_SRC = __imp_0_APP_SRC;
/** S02-R5-02: Opening the notebook preserves signed backward wall-clock deltas in chapter and playtime banks.
 *
 * Native rules in libroomofprey2.arm32:
 *  - GameFrame_KeyProc @0x44d3c:
 *      CLR (-16) and shortcut keys '7' (0x37) / '9' (0x39) enter 0x44ec4,
 *      calling GameFrame_TimerPause(1) at 0x44ec8 and GameFrame_PlaytimePause(1)
 *      at 0x44ed0 before opening GameMenu.
 *  - GameFrame_TimerPause @0x430c0:
 *      0x43100..0x4311c samples MC_knlCurrentTime (@0x43104) and stores signed
 *      64-bit elapsed + now - anchor into [timer+0x20] without a zero floor.
 *  - GameFrame_PlaytimePause @0x42f98:
 *      0x42fd4..0x42ff8 samples MC_knlCurrentTime (@0x42fd4) and stores signed
 *      64-bit _lPlayTime + now - anchor without a zero floor.
 *  - libmidas_bridge.so ftime @0x1bc06c -> system_clock::now @0x326534 -> CLOCK_REALTIME.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'))
  && fs.existsSync(path.join(ASSETS, 'manifest.json'));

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
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

function bootShippedScene24Idle() {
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
  const scene24 = scenario.byScene.get(24);
  const fn0 = scene24.functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(fn0.hex, { mapId: 24, chunkId: 0 });
  const timerIns = fn0Ins.find((ins) => ins.offset === 121);
  assert.equal(timerIns?.opcode, 28, 'shipped SCR_M_24 F0@121 starts chapter timer via opcode 28');
  assert.deepEqual(Array.from(timerIns?.operands ?? []), [10]);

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
  session.enterMap(24);
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0 || session.entrySettle) && guard < 400) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'scene 24 drained to room exploration');
  assert.equal(session.game.timer2.limitMs, 600000, 'ten-minute chapter timer armed');
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;
  session.game.playTimeMs = 10000;
  session.playTimePaused = false;
  session.game.titleBannerStep = -1;
  return session;
}

function buildModalKeyHarness(session, readWall) {
  const keyLatch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu({ keyLatch, onClearTouchPoint: () => {} });
  const canvas = { dataset: {} };
  const rop2 = {
    session,
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100000,
    lastClockSampleAt: 100000,
  };
  const scope = {
    rop2,
    rop2Menu: menu,
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2GameStarted: true,
    rop2Mini: null,
    rop2KeyLatch: keyLatch,
    ROP2_NOKEY,
    ROP2_DIR: { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 },
    ROP2_GF_DEFERRED_KEYS,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    rop2KeyIntent,
    rop2WorldCameraState: () => 0,
    rop2TakeTouchPoint: () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing VM method ${name}`);
      return fn;
    },
    rop2MenuArt: { banks: {}, font: {} },
    rop2DrawBackOpen: () => {},
    rop2MenuLastResolvedCell: null,
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    rop2IdleCursorStep: () => 'move',
    rop2IdlePressOk: async () => 'ok',
    rop2IdleCursorReset: () => 'reset',
    rop2OpenQuickMenu: () => 'qm',
    rop2WorldQuikSave: () => 'quicksave',
    rop2IdleSituEvent: async () => 'situ',
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    Date: { now: readWall },
  };
  const code = `
    ${extractFunction(APP_SRC, 'rop2GameFrameOwnsKeys')}
    ${extractFunction(APP_SRC, 'openRoP2NativeMenu')}
    ${extractFunction(APP_SRC, 'openRoP2ShortMenu')}
    ${extractFunction(APP_SRC, 'rop2GameFrameKeyArm')}
    ${extractFunction(APP_SRC, 'rop2GameFrameKeyProcFrame')}
    return { rop2GameFrameKeyProcFrame, openRoP2NativeMenu, openRoP2ShortMenu };
  `;
  const fns = new Function(...Object.keys(scope), code)(...Object.values(scope));
  return {
    rop2,
    menu,
    keyLatch,
    canvas,
    ...fns,
    pressKeyAndStep: async (nativeCode) => {
      rop2GameFrameKeyPressed(keyLatch, nativeCode, 100000);
      const verdict = fns.rop2GameFrameKeyProcFrame(session.snapshot());
      for (let i = 0; i < 8; i += 1) await Promise.resolve();
      return verdict;
    },
  };
}

test('S02-R5-02 ELF words: KeyProc CLR/7/9 calls TimerPause(1) + PlaytimePause(1) with signed 64-bit subtraction', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
  assert.equal(u32(0x44ec4), 0xe3a00001, '0x44ec4: mov r0, #1');
  assert.equal(branchTarget(BIN, 0x44ec8), 0x430c0, '0x44ec8: bl GameFrame_TimerPause');
  assert.equal(u32(0x44ecc), 0xe3a00001, '0x44ecc: mov r0, #1');
  assert.equal(branchTarget(BIN, 0x44ed0), 0x42f98, '0x44ed0: bl GameFrame_PlaytimePause');

  assert.equal(branchTarget(BIN, 0x43104), 0x79b6c, '0x43104: TimerPause -> MC_knlCurrentTime');
  assert.equal(u32(0x4310c), 0xe0562002, '0x4310c: subs r2, r6, r2');
  assert.equal(u32(0x43114), 0xe0922000, '0x43114: adds r2, r2, r0');

  assert.equal(branchTarget(BIN, 0x42fd4), 0x79b6c, '0x42fd4: PlaytimePause -> MC_knlCurrentTime');
  assert.equal(u32(0x42fe8), 0xe0522006, '0x42fe8: subs r2, r2, r6');
  assert.equal(u32(0x42ff0), 0xe0922000, '0x42ff0: adds r2, r2, r0');
});

test('S02-R5-02 shipped SCR_M_24 CLR notebook open banks signed backward deltas (-2000 chapter / 602000 remain, 8010 playtime) and persists on save', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(async () => {
  const session = bootShippedScene24Idle();
  const samples = [98000, 98010];
  let idx = 0;
  const h = buildModalKeyHarness(session, () => samples[Math.min(idx++, samples.length - 1)]);

  await h.pressKeyAndStep(-16); // CLR -> openRoP2NativeMenu

  assert.equal(h.menu.isOpen(), true, 'notebook opened');
  assert.equal(session.game.timer2.paused, true, 'chapter timer paused');
  assert.equal(session.game.timer2.elapsedMs, -2000, 'TimerPause(1) banks 98000 - 100000 = -2000 ms');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 602000, 'remaining chapter time is 602000 ms');
  assert.equal(session.game.playTimeMs, 8010, 'PlaytimePause(1) banks 10000 + (98010 - 100000) = 8010 ms');
  assert.equal(session.playTimePaused, true);
  assert.equal(h.rop2.playtimePaused, true);

  // Save state reflects the signed banks (chapter remainder 602000 ms, playtime 8010 ms)
  const rawSave = encodeRunSave(projectRoP2RunRecord(session));
  const decoded = decodeRunSave(rawSave);
  assert.equal(decoded.playTimeMs, 8010, 'persisted playTimeMs retains 8010 ms');
  assert.equal(decoded.timerRemainingMs, 602000, 'persisted chapter remainder is 602000 ms');
}));

test('S02-R5-02 shipped SCR_M_24 shortcut keys 7 and 9 bank independent signed backward deltas', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(async () => {
  for (const keyCode of [0x37, 0x39]) {
    const session = bootShippedScene24Idle();
    const samples = [98000, 98010];
    let idx = 0;
    const h = buildModalKeyHarness(session, () => samples[Math.min(idx++, samples.length - 1)]);

    await h.pressKeyAndStep(keyCode);

    assert.equal(h.menu.isOpen(), true, `shortcut 0x${keyCode.toString(16)} opened menu`);
    assert.equal(session.game.timer2.paused, true);
    assert.equal(session.game.timer2.elapsedMs, -2000, `key 0x${keyCode.toString(16)}: chapter elapsed -2000 ms`);
    assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 602000);
    assert.equal(session.game.playTimeMs, 8010, `key 0x${keyCode.toString(16)}: playtime 8010 ms`);
    assert.equal(session.playTimePaused, true);
  }
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-r5-03-playtime-save-cap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r5-03-playtime-save-cap", async () => {
/**
 * S02-R5-03: Playtime is capped while accruing instead of when saving.
 *
 * Native references (libroomofprey2.arm32):
 * - GameFrame_PlaytimePause @0x42f98:
 *   0x42fd4 calls MC_knlCurrentTime; 0x42fe8..0x42ffc adds signed 64-bit
 *   (now - anchor) to _lPlayTime with no upper clamp.
 * - GameFrame_PlaytimeForRank @0x42ad0..0x42b08:
 *   caps signed 64-bit playtime above 0x15752618 (359999000 ms, 99:59:59).
 * - GameData_SaveGame @0x41750 (0x41994..0x419b4) and
 *   GameData_SaveEndSwitch @0x414d4 (0x415e0..0x41604):
 *   load _lPlayTime, call GameFrame_PlaytimeForRank, strd the capped word back
 *   to live _lPlayTime, and serialize record+0x1ea.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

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
    const pVaddr = buf.readUInt32LE(off + 0x08);
    const pMemsz = buf.readUInt32LE(off + 0x14);
    const pOffset = buf.readUInt32LE(off + 0x04);
    if (va >= pVaddr && va < pVaddr + pMemsz) return pOffset + (va - pVaddr);
  }
  return null;
}

function createMemoryStorage() {
  const map = new Map();
  return {
    map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

function bootShippedScene2Idle() {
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
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0 || session.entrySettle) && guard < 400) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'acquisition') session.dismissAcquisition();
    else if (session.wait === 'loader') session.resolveLoader();
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'scene 2 drained to room exploration');
  session.entrySettle = false;
  session.playTimePaused = false;
  session._playtimePausedByModal = false;
  return session;
}

function decodeStoredAt(storage) {
  for (const raw of storage.map.values()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.at === 'string') {
        return decodeRunSave(Uint8Array.from(Buffer.from(parsed.at, 'hex')));
      }
    } catch { /* non-JSON entry */ }
  }
  assert.fail('expected stored run-save envelope with "at" record');
}

test('S02-R5-03 native words: PlaytimePause @0x42f98 is uncapped; PlaytimeForRank @0x42ad0 caps at SaveGame/SaveEndSwitch', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);

  // GameFrame_PlaytimePause @0x42fe8..0x42ffc stores signed _lPlayTime + now - anchor directly.
  const ppOff = vaOff(buf, 0x42fe8);
  assert.notEqual(ppOff, null);
  assert.equal(buf.readUInt32LE(ppOff + 0x00), 0xe0522006, '0x42fe8: subs r2, r2, r6');
  assert.equal(buf.readUInt32LE(ppOff + 0x08), 0xe0922000, '0x42ff0: adds r2, r2, r0');
  assert.equal(buf.readUInt32LE(ppOff + 0x10), 0xe1cc20f0, '0x42ff8: strd r2, r3, [ip]');
  assert.equal(buf.readUInt32LE(ppOff + 0x14), 0xe8bd81f0, '0x42ffc: pop {r4..r8, pc} (no ForRank call)');

  // GameFrame_PlaytimeForRank @0x42ad0..0x42b08 literal pool @0x42b08 = 0x15752618 (359999000).
  const frLitOff = vaOff(buf, 0x42b08);
  assert.notEqual(frLitOff, null);
  assert.equal(buf.readUInt32LE(frLitOff), PLAYTIME_CLAMP_MS, '0x42b08: 0x15752618');

  // GameData_SaveEndSwitch @0x415f0 -> PlaytimeForRank @0x42ad0, 0x41600 strd live bank.
  const sesOff = vaOff(buf, 0x415f0);
  assert.notEqual(sesOff, null);
  assert.equal(buf.readUInt32LE(sesOff + 0x00), 0xeb000536, '0x415f0: bl GameFrame_PlaytimeForRank');
  assert.equal(buf.readUInt32LE(sesOff + 0x10), 0xe1c700f0, '0x41600: strd r0, r1, [r7] (_lPlayTime)');

  // GameData_SaveGame @0x419a0 -> PlaytimeForRank @0x42ad0, 0x419b0 strd live bank.
  const sgOff = vaOff(buf, 0x419a0);
  assert.notEqual(sgOff, null);
  assert.equal(buf.readUInt32LE(sgOff + 0x00), 0xeb00044a, '0x419a0: bl GameFrame_PlaytimeForRank');
  assert.equal(buf.readUInt32LE(sgOff + 0x10), 0xe1c600f0, '0x419b0: strd r0, r1, [r6] (_lPlayTime)');
});

test('S02-R5-03 shipped SCR_M_02 exploration + idle hide rollback + saveRun preserves peak above cap minus rollback', () => withStrictOriginalRoP2(() => {
  const session = bootShippedScene2Idle();
  assert.equal(session.game.timer2.limitMs, 0, 'shipped scene 2 has no chapter timer');

  let wallNow = 100000;
  session.setWallClockNow(() => wallNow);
  session.game.playTimeMs = 10000;
  session.playTimePaused = false;

  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    initialPumpTs: wallNow,
    extraScope: {
      rop2FlushDeferredInputs: () => {},
      rop2ApplyNetworkCadence: () => {},
      rop2WorldNavStale: () => false,
      rop2WorldNav: null,
      rop2GameFrameKeyProcFrame: () => {},
      rop2ReplayLatchedWorldOk: () => {},
      rop2WorldOkDue: false,
      rop2PollRoomTimerAfterInput: () => false,
    },
  });
  h.sandbox.rop2.playtimePaused = false;
  h.sandbox.rop2.lastClockSampleAt = wallNow;
  h.sandbox.rop2.gameplayResumeAt = 0;

  // Accrue 360,000,000 ms across both tick/advanceGameClock and accruePlayTime
  // (equivalent to 100 hours in an unpaused exploration room).
  wallNow += 180000000;
  h.setNow(wallNow);
  session.frameSampleAt = wallNow;
  h.sandbox.rop2GameSlice(180000000);
  assert.equal(session.game.playTimeMs, 180010000);

  wallNow += 180000000;
  h.setNow(wallNow);
  session.accruePlayTime(180000000);
  h.sandbox.rop2.lastClockSampleAt = wallNow;

  // Peak before hide is 360,010,000 ms (uncapped during accrual).
  assert.equal(session.game.playTimeMs, 360010000, 'accrued peak retains excess above 359999000');

  // Automatic/system wall-clock rollback of -30,000 ms right before HideNotify.
  wallNow -= 30000;
  h.setNow(wallNow);
  h.sandbox.rop2OnAppHide();
  assert.equal(session.game.playTimeMs, 359980000, 'hide pause subtracts 30000 from uncapped 360010000');

  // Resume and persist through the real save adapter (GameData_SaveGame @0x41750).
  const storage = createMemoryStorage();
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
      saveProfileState: () => ({ options: session.rop2Options, endings: session.profile.endings }),
    },
  });
  assert.equal(saves.saveRun(), true);
  const decoded = decodeStoredAt(storage);
  assert.equal(decoded.playTimeMs, 359980000, 'saved playtime is 359980000, not 359969000');
  assert.equal(session.game.playTimeMs, 359980000);
}));

test('S02-R5-03 saveRun and saveEndSwitch still clamp >359999000 ms and fold back into live _lPlayTime', () => {
  const session = bootShippedScene2Idle();
  session.game.clearCount = 1;
  session.game.playTimeMs = 10000;
  session.advanceGameClock(360000000, 1);
  assert.equal(session.game.playTimeMs, 360010000, 'live bank exceeds 359999000 before save');

  const storage = createMemoryStorage();
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
      saveProfileState: () => ({ options: session.rop2Options, endings: session.profile.endings }),
    },
  });

  // GameData_SaveGame @0x419a0..0x419b4 + @0x41a50..0x41a5c
  assert.equal(saves.saveRun(), true);
  assert.equal(session.game.playTimeMs, PLAYTIME_CLAMP_MS, 'SaveGame folds clamped 359999000 into live _lPlayTime');
  assert.equal(session.game.rankTimeMs, PLAYTIME_CLAMP_MS, 'SaveGame copies clamped playtime into _lRankTime for clearCount===1');
  assert.equal(decodeStoredAt(storage).playTimeMs, PLAYTIME_CLAMP_MS);
  assert.equal(decodeStoredAt(storage).rankTimeMs, PLAYTIME_CLAMP_MS);

  // Accrue past the clamp again and verify GameData_SaveEndSwitch @0x415f0..0x41604.
  session.accruePlayTime(25000);
  assert.equal(session.game.playTimeMs, PLAYTIME_CLAMP_MS + 25000);
  session.game.rankTimeMs = 1234;
  assert.equal(saves.flushCollectionSave(), true);
  assert.equal(session.game.playTimeMs, PLAYTIME_CLAMP_MS, 'SaveEndSwitch folds clamped 359999000 into live _lPlayTime');
  assert.equal(session.game.rankTimeMs, PLAYTIME_CLAMP_MS, 'SaveEndSwitch copies clamped playtime into _lRankTime for clearCount===1');
  assert.equal(decodeStoredAt(storage).playTimeMs, PLAYTIME_CLAMP_MS);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-r5-v01-room-timer-second-sample-rollback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r5-v01-room-timer-second-sample-rollback", async () => {
/**
 * S02-V01: Room timer expires after a backward second clock sample that keeps
 * the APK timer alive (original bug reproduced).
 *
 * Native references (libroomofprey2.arm32):
 * - GameFrame_drawTimer @0x45108:
 *   0x4511c calls GameFrame_getCurRemainTime @0x43058 for the first display/alarm sample
 *   and 0x45120 stores that remaining time at [sp, #0x68] (reloaded at 0x4519c/0x451b4
 *   for the 8 MM:SS:CC HUD digit blits).
 *   0x457f8..0x4581c calls MC_knlCurrentTime @0x45800 for a second realtime sample,
 *   computes signed 64-bit accumulated + now - anchor without a zero floor or max with
 *   sample 1, and stores it separately at [sp, #0x50] (@0x4581c).
 *   0x457c0..0x45834 compares signed [sp, #0x50] against duration; only expiry sets
 *   event switch 44, calls GameFrame_TimerOff @0x43224, and dispatches chunk 13 @0x457f4.
 * - EventMgr_setParam1 @0x3b0b0:
 *   0x3b124..0x3b144 opcode 28 arms GameFrame_TimerOn(s8(minutes) * 60000);
 *   shipped SCR_M_109 F0@199 has [28, 3] (180000 ms) and C13 = [21] -> F21.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const MAPS_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const SCENARIO = loadRoP2Scenario(MAPS_JSON);
const VM_MAPS = [...SCENARIO.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const IMG_DIMS = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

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
  throw new Error(`unmapped VA 0x${va.toString(16)}`);
}

function extractDeclaration(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = src.slice(node.start, node.end);
      return;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `missing ${name} in src/app.js`);
  return found;
}

const POLL_DECL = extractDeclaration(APP_SRC, 'rop2PollRoomTimerAfterInput');
const PAINT_DECL = extractDeclaration(APP_SRC, 'paintRoP2RoomTimerHud');

function bootScene109At100000() {
  const scene109 = SCENARIO.byScene.get(109);
  const fn0 = scene109.functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(fn0.hex, { mapId: 109, chunkId: 0 });
  const op28 = fn0Ins.find((ins) => ins.offset === 199);
  assert.equal(op28?.opcode, 28, 'shipped SCR_M_109 F0@199 is opcode 28');
  assert.deepEqual(Array.from(op28?.operands ?? []), [3], 'shipped SCR_M_109 F0@199 arms 3 minutes');
  const c13 = scene109.conditions.chunks.find((c) => c.id === 13);
  assert.equal(c13?.hex, '15', 'shipped SCR_M_109 C13 dispatches F21 (0x15)');

  const session = new RoP2GameSession({
    maps: VM_MAPS,
    sprites: [],
    imageDimensions: IMG_DIMS,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  let wallNow = 100000;
  session.setWallClockNow(() => wallNow);
  session.loadMap(109);
  for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0 || session.entrySettle); i += 1) {
    if (session.wait === 'dialogue') {
      while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
      session.requestDialogueAdvance(() => true);
    } else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'delay') session.cutDelay();
    session.tick(50);
  }
  session.setWallClockNow(null);
  assert.equal(session.wait, null, 'SCR_M_109 settled to room exploration');
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.limitMs, 180000, '3-minute timer armed');
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;
  session._roomTimerRenderPrechargedMs = 0;
  session._chapterMidFrameOffsetMs = 0;
  return session;
}

function makeRoomPollSandbox(session, dateReads) {
  let idx = 0;
  const cells = [];
  const ctx = {
    save() {},
    restore() {},
    drawImage(...args) {
      cells.push(args[1] / 9);
    },
  };
  const rop2 = {
    session,
    menuLoading: null,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    frameSampleAt: 100000,
    chapterClockSampleAt: 100000,
  };
  const sandbox = {
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    Date: {
      now: () => dateReads[Math.min(idx++, dateReads.length - 1)],
    },
    canvas: { width: 240, height: 400, dataset: {} },
    renderer: { ctx },
    rop2,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RenderOwnedEventPending: false,
    rop2TimerArt: { width: 99, height: 13 },
    rop2WorldNav: { view: { showY: 50 } },
    roP2TimerReadout,
    planTimerHud,
    paintRoP2TimerHud,
    isRoP2IdleRoomOwner,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${POLL_DECL}\n${PAINT_DECL}`, sandbox);
  return { sandbox, rop2, cells };
}

test('S02-V01 native words: GameFrame_drawTimer @0x45108 keeps sample 1 at [sp+0x68] for digits and sample 2 at [sp+0x50] for expiry', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);
  const u32 = (va) => buf.readUInt32LE(vaOff(buf, va));

  assert.equal(u32(0x4511c), 0xebfff7cd, '0x4511c: bl GameFrame_getCurRemainTime (sample 1)');
  assert.equal(u32(0x45120), 0xe1cd06f8, '0x45120: strd r0, r1, [sp, #0x68] (save sample 1 remain)');
  assert.equal(u32(0x4519c), 0xe1cd06d8, '0x4519c: ldrd r0, r1, [sp, #0x68] (digit division reads sample 1)');
  assert.equal(u32(0x451b4), 0xe1cd66d8, '0x451b4: ldrd r6, r7, [sp, #0x68] (digit remainder reads sample 1)');
  assert.equal(u32(0x45800), 0xeb00d0d9, '0x45800: bl MC_knlCurrentTime (sample 2)');
  assert.equal(u32(0x4580c), 0xe0566002, '0x4580c: subs r6, r6, r2 (accum - anchor)');
  assert.equal(u32(0x45814), 0xe0966000, '0x45814: adds r6, r6, r0 (+ sample2)');
  assert.equal(u32(0x4581c), 0xe1cd65f0, '0x4581c: strd r6, r7, [sp, #0x50] (store sample 2 separately)');
  assert.equal(u32(0x45828), 0xe59d1050, '0x45828: ldr r1, [sp, #0x50] (expiry compares sample 2)');
  assert.equal(u32(0x457dc), 0xebfff10c, '0x457dc: bl GameData_setSwitchEvent(44, 1)');
  assert.equal(u32(0x457e0), 0xebfff68f, '0x457e0: bl GameFrame_TimerOff');
  assert.equal(u32(0x457f4), 0xeaffe84f, '0x457f4: b EventMgr_checkAndDoEvent(-1, 13)');
});

test('S02-V01 shipped SCR_M_109 HUD blits: first-sample MM:SS:CC survives forward (101000/101011) and rollback (280001/277001) expiry resamples', () => withStrictOriginalRoP2(() => {
  // 1. Ordinary forward exploration frame: sample 1 = 101000 (179000 ms -> 02:59:00),
  //    sample 2 = 101011 (banks 1011 ms -> 178989 ms = 02:58:98). HUD must blit 02:59:00.
  const forwardSession = bootScene109At100000();
  const { sandbox: fwdBox, rop2: fwdRop2, cells: fwdCells } = makeRoomPollSandbox(forwardSession, [101000, 101011]);
  assert.equal(fwdBox.rop2PollRoomTimerAfterInput(forwardSession.snapshot()), false);
  fwdBox.paintRoP2RoomTimerHud();
  assert.deepEqual(
    fwdCells,
    [0, 2, 10, 5, 9, 10, 0, 0],
    'first-sample MM:SS:CC (02:59:00) must survive second expiry read (101011)',
  );
  assert.equal(forwardSession.game.timer2.elapsedMs, 1011, 'bank retains second sample 1011 ms');
  assert.equal(forwardSession.snapshot().timer2.remainingMs, 178989);
  assert.equal(fwdRop2.chapterClockSampleAt, 101011);

  // Repeated overlay paint on the same guest frame (rop2PaintFrame + rop2RepaintNow) preserves 02:59:00.
  fwdCells.length = 0;
  fwdBox.paintRoP2RoomTimerHud();
  assert.deepEqual(fwdCells, [0, 2, 10, 5, 9, 10, 0, 0], 'repeated same-frame overlay pass keeps 02:59:00');

  // 2. Rollback frame: sample 1 = 280001 (-1 ms -> clamps to 00:00:00),
  //    sample 2 = 277001 (177001 ms < 180000 ms -> stays alive with 2999 ms in bank).
  const session = bootScene109At100000();
  const { sandbox, rop2, cells } = makeRoomPollSandbox(session, [280001, 277001]);

  const fired = sandbox.rop2PollRoomTimerAfterInput(session.snapshot());
  sandbox.paintRoP2RoomTimerHud();
  assert.equal(fired, false, 'backward second sample 277001 keeps expiryElapsed 177001 < 180000');
  assert.deepEqual(
    cells,
    [0, 0, 10, 0, 0, 10, 0, 0],
    'rollback frame paints 00:00:00 from sample 1 (280001) instead of 00:02:99 from sample 2 (277001)',
  );
  assert.equal(getSwitchEvent(session.game, 44), 0, 'event switch 44 stays 0');
  assert.equal(session.wait, null, 'no timeout dialogue dispatched');
  assert.equal(session.funcQueue?.length ?? 0, 0, 'C13 -> F21 not queued');
  assert.equal(session.game.timer2.loaded, true, 'timer stays loaded');
  assert.equal(session.game.timer2.limitMs, 180000, 'timer stays armed');
  assert.equal(session.game.timer2.elapsedMs, 177001, 'signed elapsed matches 277001 - 100000');
  assert.equal(session.snapshot().timer2.remainingMs, 2999, '2999 ms remain on the armed timer');
  assert.equal(rop2.chapterClockSampleAt, 277001, 'chapter clock anchor tracks second sample 277001');

  // 3. Positive control on a fresh SCR_M_109 session: forward samples 280001/280002 expire,
  //    paint one 00:00:00 frame via takeTimerExpiryPaint, and dispatch C13 -> F21.
  const control = bootScene109At100000();
  const { sandbox: ctrlBox, cells: ctrlCells } = makeRoomPollSandbox(control, [280001, 280002]);
  const ctrlFired = ctrlBox.rop2PollRoomTimerAfterInput(control.snapshot());
  ctrlBox.paintRoP2RoomTimerHud();
  assert.equal(ctrlFired, true, 'forward second sample 280002 expires');
  assert.deepEqual(ctrlCells, [0, 0, 10, 0, 0, 10, 0, 0], 'expiring frame paints 00:00:00 once');
  assert.equal(getSwitchEvent(control.game, 44), 1, 'event switch 44 set to 1 on expiry');
  assert.equal(control.game.timer2.loaded, false, 'TimerOff disarmed timer');
  assert.equal(control.game.timer2.limitMs, 0);
  assert.notEqual(control.wait, null, 'C13 -> F21 timeout dialogue entered');
}));

test('S02-V01 shipped SCR_M_109: full rop2GameSlice + paintRoP2RoomTimerHud paints 00:00:00 on rollback, updates HUD on next slice, and expires at 280000', () => withStrictOriginalRoP2(() => {
  const session = bootScene109At100000();
  let clockSeq = [];
  let fallbackClock = 280000;
  const readClock = () => (clockSeq.length > 0 ? clockSeq.shift() : fallbackClock);
  const cells = [];

  let hostRef = null;
  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    initialPumpTs: 100000,
    extraFunctions: ['rop2PollRoomTimerAfterInput', 'paintRoP2RoomTimerHud'],
    extraScope: {
      rop2FlushDeferredInputs: () => {},
      rop2ApplyNetworkCadence: () => {},
      rop2WorldNavStale: () => false,
      rop2WorldNav: {
        mapId: 109,
        cursor: { x: 120, y: 120, type: 0 },
        camera: { x: 0, y: 0 },
        hover: null,
        view: { showY: 50 },
      },
      rop2WorldNavPublished: '109:120:120:0:0',
      rop2PublishNavCursor: () => {},
      rop2FirstDrawPending: false,
      rop2TimerArt: { width: 99, height: 13 },
      roP2TimerReadout,
      planTimerHud,
      paintRoP2TimerHud,
      isRoP2IdleRoomOwner,
      rop2GameFrameKeyProcFrame: () => {},
      rop2ReplayLatchedWorldOk: () => {},
      rop2WorldOkDue: false,
      rop2CollSaveStep: 0,
      rop2RenderOwnedEventPending: false,
    },
  });
  hostRef = h;
  hostRef.sandbox.Date = { now: readClock };
  hostRef.sandbox.renderer = {
    ctx: {
      save() {},
      restore() {},
      drawImage(...args) { cells.push(args[1] / 9); },
    },
  };
  hostRef.sandbox.rop2.playtimePaused = false;
  hostRef.sandbox.rop2.lastClockSampleAt = 100000;
  hostRef.sandbox.rop2.chapterClockSampleAt = 100000;

  // Frame head at 280000 (180000 ms elapsed); Render poll reads 280001 then rolls back to 277001.
  fallbackClock = 277001;
  clockSeq = [280000, 280001, 277001];
  hostRef.sandbox.rop2.frameSampleAt = 280000;
  hostRef.sandbox.rop2GameSlice(180000);
  cells.length = 0;
  hostRef.sandbox.paintRoP2RoomTimerHud();
  assert.deepEqual(cells, [0, 0, 10, 0, 0, 10, 0, 0], 'rollback slice blits 00:00:00 from sample 1');
  assert.equal(getSwitchEvent(session.game, 44), 0);
  assert.equal(session.wait, null);
  assert.equal(session.snapshot().timer2.remainingMs, 2999, '2999 ms left after rollback during Render');

  // Next frame 2899 ms later at 279900 (100 ms remaining = 00:00:10), with sample 2 at 279905 (95 ms remaining):
  // HUD blits 00:00:10 from sample 1 while bank holds 95 ms.
  fallbackClock = 279905;
  clockSeq = [279900, 279900, 279905];
  hostRef.sandbox.rop2.frameSampleAt = 279900;
  hostRef.sandbox.rop2GameSlice(2899);
  cells.length = 0;
  hostRef.sandbox.paintRoP2RoomTimerHud();
  assert.deepEqual(cells, [0, 0, 10, 0, 0, 10, 1, 0], 'next slice clears previous frame paint and blits 00:00:10');
  assert.equal(getSwitchEvent(session.game, 44), 0);
  assert.equal(session.snapshot().timer2.remainingMs, 95, '95 ms left after second sample 279905');

  // Next frame 99 ms after frame head 279900 (at 279999; 5 ms render precharge consumed -> 1 ms left): still alive!
  fallbackClock = 279999;
  clockSeq = [279999, 279999, 279999];
  hostRef.sandbox.rop2.frameSampleAt = 279999;
  hostRef.sandbox.rop2GameSlice(99);
  assert.equal(getSwitchEvent(session.game, 44), 0);
  assert.equal(session.snapshot().timer2.remainingMs, 1, '1 ms left at 279999');

  // Next 1 ms at 280000 reaches 180000 ms -> expires and dispatches C13 -> F21.
  fallbackClock = 280000;
  clockSeq = [280000, 280000, 280000];
  hostRef.sandbox.rop2.frameSampleAt = 280000;
  hostRef.sandbox.rop2GameSlice(1);
  assert.equal(getSwitchEvent(session.game, 44), 1);
  assert.equal(session.game.timer2.limitMs, 0);
  assert.notEqual(session.wait, null);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-r5-v02-alarm-pause-negative-bank.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r5-v02-alarm-pause-negative-bank", async () => {
/**
 * S02-V02: Chapter alarm pause preserves a negative elapsed bank from a
 * backward third clock sample (original bug reproduced).
 *
 * Native references (libroomofprey2.arm32):
 * - GameFrame_drawTimer @0x45108:
 *   0x4576c..0x45788 compares first-sample remaining time against alarm threshold.
 *   On crossing, 0x45798 disarms tickAlarmMinutes, 0x4579c calls GameFrame_TimerPause(1)
 *   (taking a fresh third wall sample before dispatching the alarm chunk), and
 *   0x457b0 calls EventMgr_checkAndDoEvent(-1, eventId).
 * - GameFrame_TimerPause @0x430c0:
 *   0x43100..0x4311c calls MC_knlCurrentTime @0x43104 and stores signed 64-bit
 *   elapsed + now - anchor at [timer+0x20] without flooring at 0.
 * - EventMgr_onConditions @0x3f1c0:
 *   case 9 @0x3f528..0x3f5b0 calls GameFrame_getCurRemainTime @0x43058 and compares
 *   signed remaining time; shipped SCR_M_24 C18 sees 602000 ms, queues no branch,
 *   and leaves the negative elapsed bank intact.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const MAPS_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const SCENARIO = loadRoP2Scenario(MAPS_JSON);
const VM_MAPS = [...SCENARIO.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const IMG_DIMS = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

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
  throw new Error(`unmapped VA 0x${va.toString(16)}`);
}

function extractDeclaration(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = src.slice(node.start, node.end);
      return;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `missing ${name} in src/app.js`);
  return found;
}

const POLL_DECL = extractDeclaration(APP_SRC, 'rop2PollRoomTimerAfterInput');

function bootScene24At100000() {
  const scene24 = SCENARIO.byScene.get(24);
  const fn0 = scene24.functions.chunks.find((c) => c.id === 0);
  const fn0Bytes = Buffer.from(fn0.hex, 'hex');
  assert.deepEqual(Array.from(fn0Bytes.subarray(121, 126)), [28, 10, 29, 8, 18], 'shipped SCR_M_24 F0@121..125 is [28,10,29,8,18]');
  const fn0Ins = decodeRoP2Function(fn0.hex, { mapId: 24, chunkId: 0 });
  assert.equal(fn0Ins.find((ins) => ins.offset === 121)?.opcode, 28);
  assert.equal(fn0Ins.find((ins) => ins.offset === 123)?.opcode, 29);

  const session = new RoP2GameSession({
    maps: VM_MAPS,
    sprites: [],
    imageDimensions: IMG_DIMS,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  let wallNow = 100000;
  session.setWallClockNow(() => wallNow);
  session.loadMap(24);
  for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0 || session.entrySettle); i += 1) {
    if (session.wait === 'dialogue') {
      while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
      session.requestDialogueAdvance(() => true);
    } else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'delay') session.cutDelay();
    session.tick(50);
  }
  session.setWallClockNow(null);
  assert.equal(session.wait, null, 'SCR_M_24 settled to room exploration');
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.limitMs, 600000, '10-minute timer armed');
  assert.equal(session.game.timer2.tickAlarmMinutes, 8, '8-minute warning armed');
  assert.equal(session.game.timer2.tickAlarmEventId, 18, 'warning condition chunk 18');
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;
  session._roomTimerRenderPrechargedMs = 0;
  session._chapterMidFrameOffsetMs = 0;
  return session;
}

test('S02-V02 native words: drawTimer alarm @0x4579c -> TimerPause(1) @0x43104 -> onConditions case 9 @0x3f590', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);
  const u32 = (va) => buf.readUInt32LE(vaOff(buf, va));

  assert.equal(u32(0x4579c), 0xebfff647, '0x4579c: bl GameFrame_TimerPause(1)');
  assert.equal(u32(0x457b0), 0xebffe860, '0x457b0: bl EventMgr_checkAndDoEvent(-1, eventId)');
  assert.equal(u32(0x43104), 0xeb00da98, '0x43104: bl MC_knlCurrentTime (third sample)');
  assert.equal(u32(0x4310c), 0xe0562002, '0x4310c: subs r2, r6, r2 (signed elapsed - anchor)');
  assert.equal(u32(0x43114), 0xe0922000, '0x43114: adds r2, r2, r0 (+ sample3)');
  assert.equal(u32(0x4311c), 0xe1c422f0, '0x4311c: strd r2, r3, [r4, #0x20] (no zero clamp)');
  assert.equal(u32(0x3f590), 0xeb000eb0, '0x3f590: bl GameFrame_getCurRemainTime (case 9 mode 0)');
  assert.equal(u32(0x3f594), 0xe1570001, '0x3f594: cmp r7, r1 (signed high word)');
});

test('S02-V02 shipped SCR_M_24: draw samples 220001/220002 + pause sample 98000 bank -2000 and C18 queues nothing', () => withStrictOriginalRoP2(() => {
  const session = bootScene24At100000();

  // Sample 1: 220001 -> remain 479999 < 480000 (crosses 8-min alarm)
  // Sample 2: 220002 -> expiryElapsed 120002 < 600000 (no expiry)
  // Sample 3: 98000  -> TimerPause(1) delta 98000 - 220001 = -122001 -> elapsed -2000
  const dateReads = [220001, 220002, 98000, 98000];
  let idx = 0;
  const rop2 = {
    session,
    menuLoading: null,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    frameSampleAt: 100000,
    chapterClockSampleAt: 100000,
  };
  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    Date: { now: () => dateReads[Math.min(idx++, dateReads.length - 1)] },
    canvas: { width: 240, height: 400, dataset: {} },
    rop2,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RenderOwnedEventPending: false,
  };
  vm.createContext(sandbox);
  vm.runInContext(POLL_DECL, sandbox);

  session.effects.length = 0;
  const polled = sandbox.rop2PollRoomTimerAfterInput(session.snapshot());
  assert.equal(polled, true, 'alarm threshold crossed on sample 1');
  assert.equal(session.game.timer2.paused, true, 'TimerPause(1) paused the chapter timer');
  assert.equal(session.game.timer2.tickAlarmMinutes, -1, 'alarm minutes disarmed');
  assert.equal(session.game.timer2.tickAlarmEventId, -1, 'alarm event id disarmed');
  assert.equal(session.game.timer2.elapsedMs, -2000, 'signed negative elapsed bank -2000 preserved');
  assert.equal(session.snapshot().timer2.remainingMs, 602000, 'remaining chapter time is 602000 ms');

  const alarmFx = session.effects.find((e) => e.type === 'timerAlarm');
  assert.ok(alarmFx, 'timerAlarm effect emitted');
  assert.equal(alarmFx.remainMs, 602000, 'alarm effect carries 602000 ms remaining');

  // Shipped SCR_M_24 C18 branches check remain < 3 min (F42) and remain < 8 min (F41);
  // against 602000 ms neither branch matches, so nothing is queued and exploration continues.
  assert.equal(session.wait, null, 'real C18 queued no branch against 602000 ms');
  assert.equal(session.funcQueue?.length ?? 0, 0, 'function queue remains empty');

  // Persist right after pause: saved record carries 602000 ms.
  const savedPaused = decodeRunSave(encodeRunSave(projectRoP2RunRecord(session)));
  assert.equal(savedPaused.timerRemainingMs, 602000, 'save persists 602000 ms remaining');

  // Resume on the next exploration frame via real rop2GameSlice: unpauses at 98050 with -2000 intact,
  // then accrues +50 ms on the following frame at 98100 -> -1950 elapsed (601950 ms remaining).
  let currentNow = 98050;
  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    initialPumpTs: 98050,
    extraFunctions: ['rop2PollRoomTimerAfterInput'],
    extraScope: {
      rop2FlushDeferredInputs: () => {},
      rop2ApplyNetworkCadence: () => {},
      rop2WorldNavStale: () => false,
      rop2WorldNav: null,
      rop2GameFrameKeyProcFrame: () => {},
      rop2ReplayLatchedWorldOk: () => {},
      rop2WorldOkDue: false,
      rop2CollSaveStep: 0,
      rop2RenderOwnedEventPending: false,
    },
  });
  h.sandbox.Date = { now: () => currentNow };
  h.sandbox.rop2.playtimePaused = false;
  h.sandbox.rop2.frameSampleAt = 98050;
  h.sandbox.rop2GameSlice(50);
  assert.equal(session.game.timer2.paused, false, 'GameFrame_Process unpaused chapter timer');
  assert.equal(session.game.timer2.elapsedMs, -2000, 'unpause frame preserves -2000 bank');

  currentNow = 98100;
  h.sandbox.rop2.frameSampleAt = 98100;
  h.sandbox.rop2GameSlice(50);
  assert.equal(session.game.timer2.elapsedMs, -1950, 'subsequent frame accrues from -2000 to -1950');
  assert.equal(decodeRunSave(encodeRunSave(projectRoP2RunRecord(session))).timerRemainingMs, 601950);
}));

test('S02-V02 pollTimer alarmRemainMs preserves signed t.limitMs - t.elapsedMs without zero clamp', () => withStrictOriginalRoP2(() => {
  const session = bootScene24At100000();
  // Sample 1: elapsed 120001 -> remain 479999 < 480000 (fires alarm)
  // Sample 2: +1 -> expiryElapsed 120002 < 600000 (no expiry)
  // Sample 3: +490000 -> TimerPause(1) elapsed 610001 -> signed remain -10001
  const deltas = [1, 490000];
  let idx = 0;
  const fired = session.pollRoomTimer(() => deltas[Math.min(idx++, deltas.length - 1)], 120001);
  assert.equal(fired, 'alarm');
  assert.equal(session.game.timer2.elapsedMs, 610001);
  const alarmFx = session.effects.find((e) => e.type === 'timerAlarm');
  assert.equal(alarmFx?.remainMs, -10001, 'alarmRemainMs is signed limitMs - elapsedMs without Math.max(0, ...)');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-r5-v03-idle-resume-prearm-interval.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r5-v03-idle-resume-prearm-interval", async () => {
      const ROP2_NOKEY = __imp_2_ROP2_NOKEY;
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



const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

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

test('S02-V03 production host route: signed rollback before MC_knlSetTimer rearm (200000/200007 -> 199030 -> 199040) banks 9040/9040 on quick save and across later frames', () => withStrictOriginalRoP2(async () => {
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
}));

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-v01-quicksave-queued-tap-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-v01-quicksave-queued-tap-frame", async () => {
/** S02-V01: A queued tap suppresses the world quick-save completion frame.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - QuikSave_Render @0x465e4:
 *     0x465f0: bl SysMenu_ProcessSave @0x46514 (advances step 2 -> 1, writes
 *              save, calls MenuFrame_setPopupMsg(0, 0x0f (저장완료), 0x50))
 *     0x46600: bl GameFrame_Render @0x45850
 *     0x46648: bl MenuFrame_DrawFrame @0x62520 (draws popup frame)
 *     0x46650: bl MenuFrame_drawPopupMsg @0x62f58 (draws "저장완료" message)
 *     0x46654: bl MainFrame_isTouchState @0x5bf60 (checks touch AFTER drawing)
 *     0x46670: b QuikSave_checkTouchPoint @0x45a78
 *   - QuikSave_checkTouchPoint @0x45a78:
 *     0x45a78: mvn r0, #4 (-5 OK key)
 *     0x45a7c: b QuikSave_KeyPressed @0x45a8c
 *   - QuikSave_KeyPressed @0x45a8c:
 *     0x45aa4: cmp r2, #1 (step == 1 done)
 *     0x45ad4: b MenuFrame_keyPressPopupMsg @0x614b4
 *     0x45ad8: bl GameFrame_SetElementFunc @0x432f4
 *
 *  In the original APK, the completion frame draws the "저장완료" popup before
 *  QuikSave_checkTouchPoint processes any touch event and closes the popup for
 *  the next frame. In the port, a queued tap consumed by the completion frame
 *  previously called publishRoP2SavePopup({ closePopup: true }) immediately,
 *  wiping dataset.rop2WorldSave to 'idle' before paintRoP2WorldSavePopupHud ran,
 *  suppressing the completion frame and causing visible flicker.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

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
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const contentJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));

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
  'publishRoP2SavePopup',
  'rop2WorldQuikSave',
  'rop2WorldSaveAdvance',
  'rop2WorldSaveModalInput',
  'rop2SaveTouchFrameHead',
  'paintRoP2WorldSavePopupHud',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

test('S02-V01 ELF words: QuikSave_Render draws popup before checking touch state', () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // QuikSave_Render @0x465e4
  assert.equal(u32(0x465f0), 0xebffffc7, '0x465f0: bl SysMenu_ProcessSave (@0x46514)');
  assert.equal(u32(0x46600), 0xe5d33000, '0x46600: ldrb r3, [r3]');
  assert.equal(u32(0x46648), 0xeb006fb4, '0x46648: bl MenuFrame_DrawFrame (@0x62520)');
  assert.equal(u32(0x46650), 0xeb007240, '0x46650: bl MenuFrame_drawPopupMsg (@0x62f58)');
  assert.equal(u32(0x46654), 0xeb005641, '0x46654: bl MainFrame_isTouchState (@0x5bf60)');
  assert.equal(u32(0x46670), 0xeafffd00, '0x46670: b QuikSave_checkTouchPoint (@0x45a78)');

  // QuikSave_checkTouchPoint @0x45a78: calls MainFrame_KeyPressed(-5)
  assert.equal(u32(0x45a78), 0xe92d4010, '0x45a78: push {r4, lr}');
  assert.equal(u32(0x45a7c), 0xe3e00004, '0x45a7c: mvn r0, #4 (-5 OK)');
  assert.equal(u32(0x45a80), 0xeb00576b, '0x45a80: bl MainFrame_KeyPressed (@0x5b834)');
  assert.equal(u32(0x45a88), 0xea005901, '0x45a88: b MainFrame_initTouchPoint (@0x5be94)');

  // QuikSave_KeyPressed @0x45a8c step 1 ack
  assert.equal(u32(0x45aa4), 0xe3520001, '0x45aa4: cmp r2, #1');
  assert.equal(u32(0x45ad4), 0xea006e76, '0x45ad4: b MenuFrame_keyPressPopupMsg (@0x614b4)');
  assert.equal(u32(0x45ad8), 0xebfff605, '0x45ad8: bl GameFrame_SetElementFunc (@0x432f4)');
});

function createSaveHarness() {
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const paintedLog = [];
  let saveWrites = 0;
  const renderer = {
    ctx: {
      canvas,
      globalAlpha: 1,
      fillStyle: '',
      save() {},
      restore() {},
      fillRect() {},
      beginPath() {},
      arc() {},
      stroke() {},
      fill() {},
      closePath() {},
    },
  };
  const sandbox = {
    canvas,
    renderer,
    rop2KeyLatch,
    rop2WorldSaveStep: 0,
    rop2WorldSavePopupFrame: false,
    rop2CollSaveStep: 0,
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    paintRoP2WorldSavePopup: (_ctx, opts) => {
      paintedLog.push(opts);
      return { geom: { x: 0, y: 177, w: 240, h: 40 }, textWidth: 60 };
    },
    rop2HostArt: { font: null },
    installRoP2DefaultFrameRate: () => {},
    rop2Host: {
      saves: {
        saveRun: () => {
          saveWrites++;
          return true;
        },
      },
      audio: { handle: () => {} },
    },
    runDigest: () => ({ ok: true }),
    rop2: {
      content: contentJson,
      session: { pausePlayTime: () => {}, pollRoomTimer: () => null },
    },
    JSON,
    Number,
    String,
    Math,
  };

  vm.createContext(sandbox);
  for (const fn of HOST_DECLS.values()) {
    vm.runInContext(fn, sandbox);
  }

  const advance = () => {
    vm.runInContext('rop2WorldSaveAdvance()', sandbox);
    vm.runInContext('rop2SaveTouchFrameHead()', sandbox);
    vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  };

  return { canvas, rop2KeyLatch, paintedLog, sandbox, advance, writes: () => saveWrites };
}

test('S02-V01 production host: queued tap retains completion popup paint on completion frame', () => {
  const h = createSaveHarness();
  const { canvas, rop2KeyLatch, paintedLog, sandbox } = h;

  // Frame 0: Open world quicksave (step 3 pending, saving popup staged)
  vm.runInContext('rop2WorldQuikSave()', sandbox);
  assert.equal(sandbox.rop2WorldSaveStep, 3);

  // Frame 1: advance 3 -> 2 (saving popup painted)
  vm.runInContext('rop2WorldSaveAdvance()', sandbox);
  assert.equal(sandbox.rop2WorldSaveStep, 2);
  vm.runInContext('rop2SaveTouchFrameHead()', sandbox);
  vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  assert.equal(paintedLog.length, 1);
  assert.equal(paintedLog[0].id, 14, 'Frame 1 paints saving popup (T_SYS[14] "저장중")');

  // Player taps screen while saving frame is displayed (parked in keyLatch for completion frame)
  assert.equal(rop2SetTouchPoint(rop2KeyLatch, 120, 200), true);
  assert.ok(rop2KeyLatch.touch, 'tap queued in keyLatch');

  // Frame 2: advance 2 -> 1 (save done, "저장완료" staged)
  vm.runInContext('rop2WorldSaveAdvance()', sandbox);
  assert.equal(sandbox.rop2WorldSaveStep, 1, 'step is 1 after ProcessSave write');

  // Frame 2: touch head consumes queued tap and acks
  vm.runInContext('rop2SaveTouchFrameHead()', sandbox);
  assert.equal(sandbox.rop2WorldSaveStep, 0, 'modal input step reset to 0 (handed back to GameFrame)');
  assert.equal(canvas.dataset.rop2WorldSave, 'idle', 'live modal state closed to idle on acknowledgement frame');

  // Frame 2: paint popup HUD — completion popup MUST NOT be suppressed by the consumed tap
  vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  assert.equal(paintedLog.length, 2, 'completion frame painted popup');
  assert.equal(paintedLog[1].id, 15, 'completion frame paints done popup (T_SYS[15] "저장완료")');

  const paintInfo = JSON.parse(canvas.dataset.rop2WorldSavePaint);
  assert.equal(paintInfo.id, 15, 'dataset.rop2WorldSavePaint carries completed id 15');

  // Frame 3: advance drops popup to idle
  vm.runInContext('rop2WorldSaveAdvance()', sandbox);
  assert.equal(canvas.dataset.rop2WorldSave, 'idle', 'Frame 3 keeps popup at idle');
  vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  assert.equal(paintedLog.length, 2, 'no extra paints after popup closed');
});

test('S02-V01 / S02-REVIEW-01: touch acknowledgement followed by rapid key 0 paints saving frame for both saves', () => {
  const h = createSaveHarness();

  // Save 1, Frame 0: Open world quicksave (step 3 pending)
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  assert.equal(h.sandbox.rop2WorldSaveStep, 3);

  // Save 1, Frame 1: advance 3 -> 2 (saving popup painted)
  h.advance();
  assert.equal(h.paintedLog.length, 1);
  assert.equal(h.paintedLog[0].id, 14, 'Save 1 Frame 1 paints saving popup (T_SYS[14])');

  // Tap queued during saving frame
  assert.equal(rop2SetTouchPoint(h.rop2KeyLatch, 120, 200), true);

  // Save 1, Frame 2: advance 2 -> 1 (write 1), touch head acks, paint renders completion popup
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 0, 'save 1 completed and acknowledged');
  assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', 'live modal state is idle after acknowledgement');
  assert.equal(h.paintedLog.length, 2);
  assert.equal(h.paintedLog[1].id, 15, 'Save 1 Frame 2 paints completion popup (T_SYS[15])');
  assert.equal(h.writes(), 1);

  // A new 0 key opens save 2 before next frame (QuikSave_OnMsgOpen @0x45b08: step 3, T_SYS[14])
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  assert.equal(h.sandbox.rop2WorldSaveStep, 3);
  const reopenedPopup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(reopenedPopup.id, 14);

  // Save 2, Frame 3: SysMenu_ProcessSave @0x465ac steps 3 -> 2 without wiping popup
  // QuikSave_Render @0x46648/0x46650 MUST draw the saving popup (T_SYS[14])
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 2);
  assert.notEqual(h.canvas.dataset.rop2WorldSave, 'idle', 'saving popup must not be wiped out by old hold');
  const savingPopup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(savingPopup.id, 14, 'save 2 popup is T_SYS[14]');
  assert.equal(h.paintedLog.length, 3, 'Save 2 Frame 3 paints saving popup');
  assert.equal(h.paintedLog[2].id, 14, 'Save 2 Frame 3 painted id 14');

  // Save 2, Frame 4: advance 2 -> 1 (write 2), completion popup painted
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 1);
  assert.equal(h.writes(), 2);
  assert.equal(h.paintedLog.length, 4);
  assert.equal(h.paintedLog[3].id, 15, 'Save 2 Frame 4 paints completion popup (T_SYS[15])');

  assert.deepEqual(h.paintedLog.map((p) => p.id), [14, 15, 14, 15], 'both saves paint [14, 15]');
});

test('S02-V01 / S02-REVIEW-01: ordinary key acknowledgement followed by rapid key 0 paints saving frame for both saves', () => {
  const h = createSaveHarness();

  // Save 1, Frame 0: Open world quicksave
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  h.advance(); // Frame 1: 3 -> 2, paints 14
  h.advance(); // Frame 2: 2 -> 1, writes save 1, paints 15
  assert.equal(h.paintedLog.length, 2);
  assert.deepEqual(h.paintedLog.map((p) => p.id), [14, 15]);
  assert.equal(h.sandbox.rop2WorldSaveStep, 1);

  // User acknowledges via key (rop2WorldSaveModalInput @0x45a8c without render-tail hold)
  const swallowed = vm.runInContext('rop2WorldSaveModalInput()', h.sandbox);
  assert.equal(swallowed, true);
  assert.equal(h.sandbox.rop2WorldSaveStep, 0);
  assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', 'ordinary key acknowledgement closes to idle');

  // A new 0 key opens save 2 before next frame (GameFrame_KeyProc @0x44f68 -> QuikSave_OnMsgOpen @0x45b08)
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  assert.equal(h.sandbox.rop2WorldSaveStep, 3);

  // Save 2, Frame 3: ProcessSave steps 3 -> 2 and draws saving popup
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 2);
  assert.notEqual(h.canvas.dataset.rop2WorldSave, 'idle', 'saving popup must not be wiped out by old hold');
  assert.equal(h.paintedLog.length, 3, 'Save 2 Frame 3 paints saving popup');
  assert.equal(h.paintedLog[2].id, 14, 'Save 2 Frame 3 painted id 14');

  // Save 2, Frame 4: ProcessSave steps 2 -> 1, writes save 2, draws completion popup
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 1);
  assert.equal(h.writes(), 2);
  assert.equal(h.paintedLog.length, 4);
  assert.equal(h.paintedLog[3].id, 15, 'Save 2 Frame 4 paints completion popup');

  assert.deepEqual(h.paintedLog.map((p) => p.id), [14, 15, 14, 15], 'both saves paint [14, 15]');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-v01-quicksave-repaint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-v01-quicksave-repaint", async () => {
/** S02-V01 / S02-REVIEW2-01: QuikSave completion presentation survives room repaints.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - QuikSave_Render @0x465e4:
 *     0x465f0: bl SysMenu_ProcessSave @0x46514 (step 2 -> 1, writes save, sets T_SYS[15] popup)
 *     0x46674: bl GameFrame_Render @0x45850 (renders room underlay)
 *     0x46648: bl MenuFrame_DrawFrame @0x62520 (draws popup frame)
 *     0x46650: bl MenuFrame_drawPopupOnlyMsg @0x62f58 (draws completion message)
 *     0x46654: bl MainFrame_isTouchState @0x5bf60 (checks touch AFTER room and popup draw)
 *     0x46670: b QuikSave_checkTouchPoint @0x45a78
 *   - QuikSave_checkTouchPoint @0x45a78:
 *     0x45a7c: mvn r0, #4 (-5 OK key)
 *     0x45a80: bl MainFrame_KeyPressed @0x5b834 -> QuikSave_KeyPressed @0x45a8c
 *     0x45a88: b MainFrame_initTouchPoint @0x5be94
 *   - QuikSave_KeyPressed @0x45a8c:
 *     0x45ad4: b MenuFrame_keyPressPopupMsg @0x614b4
 *     0x45ad8: bl GameFrame_SetElementFunc @0x432f4
 *
 *  The completion frame always ends with T_SYS[15] over the room, including when
 *  a tap parked during the saving frame acknowledges it. In the port, when an
 *  animated room repaint runs during the completion callback (rop2RepaintAfterTap /
 *  rop2RepaintChain), it clears the canvas and redraws the room. The retained
 *  completion presentation must survive through every room repaint of the callback
 *  and only expire on the next callback or new save, so the presented screen
 *  faithfully displays T_SYS[15] over the room on both animation phases.
 */

test('S02-V01 / S02-REVIEW2-01: retained quicksave completion popup survives room animation repaint across phases', () => withStrictOriginalRoP2(async () => {
  const host = await bootRoP2Host();
  const visual = [];
  let frame = 0;

  host.canvas.dataset = new Proxy(host.canvas.dataset, {
    set(target, key, value) {
      if (key === 'rop2WorldSavePaint') {
        visual.push({ frame, operation: 'popup', id: JSON.parse(value).id });
      }
      target[key] = value;
      return true;
    },
  });

  const context = host.canvas.context2d;
  const originalFill = context.fillRect.bind(context);
  context.fillRect = (...args) => {
    if (args[0] === 0 && args[1] === 0 && args[2] === 240 && args[3] === 400) {
      visual.push({ frame, operation: 'clear' });
    }
    originalFill(...args);
  };

  const pump = async () => {
    frame += 1;
    await host.pump(1);
  };

  function getPresentedId(frameNum) {
    const v = visual.filter((e) => e.frame === frameNum);
    const popupIndex = v.findLastIndex((e) => e.operation === 'popup');
    const clearIndex = v.findLastIndex((e) => e.operation === 'clear');
    return popupIndex >= 0 && (clearIndex < 0 || popupIndex > clearIndex) ? v[popupIndex].id : null;
  }

  await host.startRunToIdle();
  assert.equal(host.dataset().rop2State, 'idle');
  visual.length = 0;

  // --- Phase 0 (room animation clear occurs on saving frame) ---
  // Frame 1: saving frame (step 2, T_SYS[14] "저장중")
  host.key('0');
  await pump();
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).step, 2);
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).id, 14);

  // Park tap during saving frame
  host.pointer(100, 200);

  // Frame 2: completion frame (save written, touch acked, T_SYS[15] "저장완료")
  await pump();
  assert.equal(host.dataset().rop2WorldSave, 'idle', 'live modal closed to idle');
  assert.equal(getPresentedId(2), 15, 'Phase 0 completion frame presents T_SYS[15]');

  // Frame 3: post-completion idle frame (popup must expire and not paint)
  await pump();
  assert.equal(getPresentedId(3), null, 'Phase 0 post-completion frame paints no popup');

  // --- Phase 1 (room animation clear occurs on completion frame) ---
  // Frame 4: saving frame (step 2, T_SYS[14] "저장중")
  host.key('0');
  await pump();
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).step, 2);
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).id, 14);

  // Park tap during saving frame
  host.pointer(100, 200);

  // Frame 5: completion frame with room repaint clear
  await pump();
  assert.equal(host.dataset().rop2WorldSave, 'idle', 'live modal closed to idle');

  const v5 = visual.filter((e) => e.frame === 5);
  const clear5Index = v5.findLastIndex((e) => e.operation === 'clear');
  const popup5Index = v5.findLastIndex((e) => e.operation === 'popup');
  assert.ok(clear5Index >= 0, 'Phase 1 completion frame triggers room repaint clear');
  assert.ok(popup5Index > clear5Index, 'Phase 1 completion popup repainted after room clear');
  assert.equal(getPresentedId(5), 15, 'Phase 1 completion frame presents T_SYS[15]');

  // Frame 6: post-completion idle frame
  await pump();
  assert.equal(getPresentedId(6), null, 'Phase 1 post-completion frame paints no popup');

  const presentedSequence = [1, 2, 3, 4, 5].map(getPresentedId);
  assert.deepEqual(presentedSequence, [14, 15, null, 14, 15], 'presented popup sequence across both save phases');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s03-r3-rgb565-presentation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s03-r3-rgb565-presentation", async () => {
/**
 * S03-01 (Round 3): Pack 2 presents native normalized RGB565 texture colours
 * instead of bit-replicated RGB565 channels, while keeping working raster pixels
 * unchanged.
 *
 * Native ground truth:
 * - MainActivity$GameSurface.<init> (classes.dex code_item @0x3ca58):
 *   instructions @0x3ca9e..0x3caaa load depth=16, stencil=0, R=5, G=6, B=5, A=0
 *   and @0x3caae invokes setEGLConfigChooser(5, 6, 5, 0, 16, 0).
 * - MIDASKernelManager::createTextures @0x806f0 (libroomofprey2.arm32):
 *   @0x80724..0x80734 selects 0x46180000 (9728.0f = GL_NEAREST) and @0x8073c
 *   passes bpp = 16 >> 3 = 2 to Texture2D::Texture2D @0x811e4.
 * - Texture2D::Texture2D @0x811e4 (@0x81488..0x814a8): for bpp == 2 stores
 *   type = 0x8363 (GL_UNSIGNED_SHORT_5_6_5) at +0xb0 and format = 0x1907
 *   (GL_RGB) at +0xac and +0xa0.
 * - Texture2D::createTexture @0x819c8 (@0x81a30..0x81a8c): applies +0xbc
 *   (GL_NEAREST) to GL_TEXTURE_MIN_FILTER (0x2801) and GL_TEXTURE_MAG_FILTER
 *   (0x2800), and allocates 256x512 GL_RGB / GL_UNSIGNED_SHORT_5_6_5 storage.
 * - Texture2D::bindTextureFromDirect @0x81904 (@0x81940..0x81968): uploads the
 *   unchanged 16-bit RGB565 LCD framebuffer as GL_RGB / GL_UNSIGNED_SHORT_5_6_5.
 * - Map_drawMap @0x5f0a8 on Room 0 (ms/SCR_M_00, mt/IMG_M_00) after the shipped
 *   opening settles at camera (0, 0) with default mapEffect = 0 (OptMenu_setFirst
 *   @0x46868..0x46870) produces RGB565 word 0x2106 at LCD(0, 122) and 0x18c5 at
 *   LCD(40, 122), which presents on the 5/6/5 target as RGB(33, 32, 49) and
 *   RGB(25, 24, 41) rather than bit-replicated RGB(24, 24, 41).
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const ROOT = join(here, '..');
const PUB = join(ROOT, 'public');
const P2BIN_PATH = join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const P2BIN = existsSync(P2BIN_PATH) ? readFileSync(P2BIN_PATH) : null;
const u32 = (va) => P2BIN.readUInt32LE(va);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets2/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && urlPath.endsWith('.js')) return join(ROOT, urlPath.slice(1));
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

test('S03-01 native ELF words: Texture2D RGB565 format/type (@0x81490..0x814a8), GL_NEAREST (@0x80724..0x80734, @0x81a30..0x81a58) and direct upload (@0x81940..0x81968)', { skip: !P2BIN }, () => {
  // createTextures @0x80724..0x8073c: 0x46180000 = 9728.0f (GL_NEAREST), bpp = r8 >> 3.
  assert.equal(u32(0x80724), 0x03a0a446, 'moveq sl, #0x46000000');
  assert.equal(u32(0x80734), 0x028aa706, 'addeq sl, sl, #0x180000 (9728.0f = GL_NEAREST)');
  assert.equal(u32(0x8073c), 0xe1a081c8, 'asr r8, r8, #3 (16 -> 2 bytesPerPixel)');

  // Texture2D ctor @0x81488..0x814a8: bpp == 2 -> type 0x8363 (GL_UNSIGNED_SHORT_5_6_5), format 0x1907 (GL_RGB).
  assert.equal(u32(0x81488), 0xe3530002, 'cmp r3, #2');
  assert.equal(u32(0x81490), 0xe3a02c83, 'mov r2, #0x8300');
  assert.equal(u32(0x81494), 0xe3a03c19, 'mov r3, #0x1900');
  assert.equal(u32(0x81498), 0xe2833007, 'add r3, r3, #7 (0x1907 = GL_RGB)');
  assert.equal(u32(0x8149c), 0xe2822063, 'add r2, r2, #0x63 (0x8363 = GL_UNSIGNED_SHORT_5_6_5)');
  assert.equal(u32(0x814a0), 0xe58420b0, 'str r2, [r4, #0xb0]');
  assert.equal(u32(0x814a4), 0xe58430ac, 'str r3, [r4, #0xac]');
  assert.equal(u32(0x814a8), 0xe58430a0, 'str r3, [r4, #0xa0]');

  // bindTextureFromDirect @0x81940..0x81944 forwards +0xb0 (0x8363) and +0xac (0x1907).
  assert.equal(u32(0x81940), 0xe594c0b0, 'ldr ip, [r4, #0xb0]');
  assert.equal(u32(0x81944), 0xe594e0ac, 'ldr lr, [r4, #0xac]');
});

test('S03-01 Room 0 post-intro presentation normalizes RGB565 channels (0x18c5 -> RGB(25,24,41)) while preserving working raster pixels', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    // Serve a clean shell with the production .stage / .frame-wrap / #game DOM
    // without auto-starting src/entry.js so this test drives Renderer +
    // createRoP2Boot + attachRop2Display + nativeNearestSurfaceFor directly to
    // Room 0 post-intro idle, then the next test boots full ?game=2 via app.js.
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.route(`${origin}/__s03_room0.html`, (route) => route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: `<!DOCTYPE html><html lang="ko" data-pack="2"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head>
<body style="margin:0;padding:0;background:#000"><main class="stage" style="padding:0"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></main></body></html>`,
    }));
    await page.goto(`${origin}/__s03_room0.html`, { waitUntil: 'domcontentloaded' });

    const out = await page.evaluate(async () => {
      const { Renderer } = await import('/src/render/renderer.js');
      const { attachRop2Display } = await import('/src/render/rop1-display.js');
      const { nativeNearestSurfaceFor } = await import('/src/render/native-presentation.js');
      const { createRoP2Boot } = await import('/src/packs/rop2/core/boot.js');

      const canvas = globalThis.document.getElementById('game');
      const renderer = new Renderer(canvas, { nativeRgb565Presentation: false });
      const rop2 = await createRoP2Boot({
        renderer,
        fetchJson: async (name) => {
          const url = String(name).startsWith('/') ? name : `/assets2/${name}`;
          const r = await globalThis.fetch(url);
          if (!r.ok) throw new Error(`fetch failed: ${url}`);
          return r.json();
        },
        href: `${globalThis.location.origin}/?game=2`,
      });
      const display = attachRop2Display(canvas);
      renderer.installPresentation(nativeNearestSurfaceFor(canvas, display));

      // Advance the shipped opening (ms/SCR_M_00) to first-room idle.
      const drain = await rop2.drainOpening({ holdDialogue: false });
      let roomAudit = null;
      for (let i = 0; i < 8; i += 1) {
        rop2.session.tick(50);
        rop2.advanceRoomTick();
        roomAudit = await rop2.renderRoom({ animate: true, gameFrame: true, ptone: true });
      }
      const presentedOk = renderer.present();

      const working = canvas.getContext('2d').getImageData(0, 0, 240, 400).data;
      const glCanvas = globalThis.document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = glCanvas.getContext('webgl');
      const actual = new Uint8Array(240 * 400 * 4);
      gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, actual);

      // Replay the 16-bit RGB565 words through an actual WebGL GL_RGB /
      // GL_UNSIGNED_SHORT_5_6_5 texture into a gl.RGB565 FBO (matching
      // Texture2D @0x81490..0x814a8 and GameSurface.<init> DEX @0x3ca58..0x3caae).
      const words = new Uint16Array(240 * 400);
      for (let i = 0, p = 0; p < words.length; i += 4, p += 1) {
        words[p] = ((working[i] >> 3) << 11) | ((working[i + 1] >> 2) << 5) | (working[i + 2] >> 3);
      }
      const refCanvas = globalThis.document.createElement('canvas');
      refCanvas.width = 240;
      refCanvas.height = 400;
      const ref = refCanvas.getContext('webgl', { alpha: false, antialias: false });
      const compile = (type, src) => {
        const sh = ref.createShader(type);
        ref.shaderSource(sh, src);
        ref.compileShader(sh);
        return sh;
      };
      const prog = ref.createProgram();
      ref.attachShader(prog, compile(ref.VERTEX_SHADER,
        'attribute vec2 p;attribute vec2 t;varying highp vec2 uv;void main(){gl_Position=vec4(p,0.,1.);uv=t;}'));
      ref.attachShader(prog, compile(ref.FRAGMENT_SHADER,
        'precision highp float;varying highp vec2 uv;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,uv);}'));
      ref.linkProgram(prog);
      ref.useProgram(prog);
      for (const [name, arr] of [
        ['p', [-1, -1, 1, -1, -1, 1, 1, 1]],
        ['t', [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]],
      ]) {
        ref.bindBuffer(ref.ARRAY_BUFFER, ref.createBuffer());
        ref.bufferData(ref.ARRAY_BUFFER, new Float32Array(arr), ref.STATIC_DRAW);
        const loc = ref.getAttribLocation(prog, name);
        ref.enableVertexAttribArray(loc);
        ref.vertexAttribPointer(loc, 2, ref.FLOAT, false, 0, 0);
      }
      ref.bindTexture(ref.TEXTURE_2D, ref.createTexture());
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MIN_FILTER, ref.NEAREST);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MAG_FILTER, ref.NEAREST);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_S, ref.CLAMP_TO_EDGE);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_T, ref.CLAMP_TO_EDGE);
      ref.pixelStorei(ref.UNPACK_ALIGNMENT, 2);
      ref.texImage2D(ref.TEXTURE_2D, 0, ref.RGB, 256, 512, 0, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, null);
      ref.texSubImage2D(ref.TEXTURE_2D, 0, 0, 0, 240, 400, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, words);
      const fbo = ref.createFramebuffer();
      ref.bindFramebuffer(ref.FRAMEBUFFER, fbo);
      const rbo = ref.createRenderbuffer();
      ref.bindRenderbuffer(ref.RENDERBUFFER, rbo);
      ref.renderbufferStorage(ref.RENDERBUFFER, ref.RGB565, 240, 400);
      ref.framebufferRenderbuffer(ref.FRAMEBUFFER, ref.COLOR_ATTACHMENT0, ref.RENDERBUFFER, rbo);
      const fboComplete = ref.checkFramebufferStatus(ref.FRAMEBUFFER) === ref.FRAMEBUFFER_COMPLETE;
      ref.disable(ref.DITHER);
      ref.viewport(0, 0, 240, 400);
      ref.drawArrays(ref.TRIANGLE_STRIP, 0, 4);
      const expected = new Uint8Array(240 * 400 * 4);
      ref.readPixels(0, 0, 240, 400, ref.RGBA, ref.UNSIGNED_BYTE, expected);

      const workAt = (x, y) => {
        const o = (y * 240 + x) * 4;
        return [working[o], working[o + 1], working[o + 2], working[o + 3]];
      };
      const glAt = (buf, x, y) => {
        const o = ((399 - y) * 240 + x) * 4;
        return [buf[o], buf[o + 1], buf[o + 2], buf[o + 3]];
      };
      let fboDiffs = 0;
      let row122NormalizedCols = 0;
      for (let y = 0; y < 400; y += 1) {
        for (let x = 0; x < 240; x += 1) {
          const a = glAt(actual, x, y);
          const e = glAt(expected, x, y);
          if (a[0] !== e[0] || a[1] !== e[1] || a[2] !== e[2] || a[3] !== e[3]) fboDiffs += 1;
          if (y === 122) {
            const w = workAt(x, y);
            if (a[0] !== w[0] || a[1] !== w[1] || a[2] !== w[2]) row122NormalizedCols += 1;
          }
        }
      }
      return {
        drain: { idle: drain.idle, steps: drain.steps, mapId: drain.mapId },
        camera: roomAudit.camera,
        presentedOk,
        fboComplete,
        fboDiffs,
        row122NormalizedCols,
        word0_122: words[122 * 240 + 0],
        word40_122: words[122 * 240 + 40],
        working0_122: workAt(0, 122),
        working40_122: workAt(40, 122),
        presented0_122: glAt(actual, 0, 122),
        presented40_122: glAt(actual, 40, 122),
      };
    });

    assert.equal(out.drain.idle, true, 'shipped opening drains to Room 0 idle');
    assert.deepEqual(out.camera, { x: 0, y: 0 }, 'post-intro Room 0 camera settles at (0, 0)');
    assert.equal(out.presentedOk, true);
    assert.equal(out.fboComplete, true, 'WebGL RGB565 reference FBO is complete');
    assert.equal(out.word0_122, 0x2106, 'LCD(0, 122) has native RGB565 word 0x2106');
    assert.equal(out.word40_122, 0x18c5, 'LCD(40, 122) has native RGB565 word 0x18c5');
    assert.deepEqual(out.working0_122, [33, 32, 49, 255], 'working raster keeps bit-replicated 0x2106');
    assert.deepEqual(out.working40_122, [24, 24, 41, 255], 'working raster keeps bit-replicated 0x18c5 for blend arithmetic');
    assert.deepEqual(out.presented0_122, [33, 32, 49, 255], 'presented LCD(0, 122) matches normalized 0x2106');
    assert.deepEqual(out.presented40_122, [25, 24, 41, 255], 'presented LCD(40, 122) normalizes 0x18c5 r5=3 from 24 to 25');
    assert.ok(out.row122NormalizedCols > 0, `row 122 has ${out.row122NormalizedCols} columns where normalized 565 differs from bit replication`);
    assert.equal(out.fboDiffs, 0, 'all 96,000 presented Room 0 pixels match WebGL GL_RGB/UNSIGNED_SHORT_5_6_5 -> RGB565 FBO');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('S03-01 live ?game=2 app.js boot presents normalized RGB565 channels across resize and context restore without mutating #game', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.addInitScript(() => {
      globalThis.__s03Capture = null;
      globalThis.__s03DrawSeq = 0;
      globalThis.__s03LastPresented = null;
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const origDraw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        const res = origDraw.apply(this, args);
        const c = this.canvas;
        if (c?.dataset?.rop2Presentation === 'nearest') {
          const presented = new Uint8Array(c.width * c.height * 4);
          this.readPixels(0, 0, c.width, c.height, this.RGBA, this.UNSIGNED_BYTE, presented);
          globalThis.__s03LastPresented = presented;
          globalThis.__s03DrawSeq += 1;
          if (!globalThis.__s03Capture) {
            const game = globalThis.document.getElementById('game');
            const working = Uint8Array.from(game.getContext('2d').getImageData(0, 0, 240, 400).data);
            // Wait for the first non-black painted frame that contains at least
            // one channel where normalized 565 != bit-replicated 565.
            let differing = 0;
            for (let i = 0; i < working.length; i += 4) {
              const nr = Math.round((working[i] >> 3) * 255 / 31);
              const ng = Math.round((working[i + 1] >> 2) * 255 / 63);
              const nb = Math.round((working[i + 2] >> 3) * 255 / 31);
              if (nr !== working[i] || ng !== working[i + 1] || nb !== working[i + 2]) differing += 1;
            }
            if (differing > 0) {
              globalThis.__s03Capture = { working, presented, differing, w: c.width, h: c.height };
              globalThis.requestAnimationFrame = () => 0;
            }
          }
        }
        return res;
      };
    });

    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/?game=2`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => globalThis.__s03Capture !== null, null, { timeout: 60000 });

    const check = await page.evaluate(() => {
      const { working, presented, differing } = globalThis.__s03Capture;
      let mismatches = 0;
      for (let y = 0; y < 400; y += 1) {
        for (let x = 0; x < 240; x += 1) {
          const wi = (y * 240 + x) * 4;
          const gi = ((399 - y) * 240 + x) * 4;
          const er = Math.round((working[wi] >> 3) * 255 / 31);
          const eg = Math.round((working[wi + 1] >> 2) * 255 / 63);
          const eb = Math.round((working[wi + 2] >> 3) * 255 / 31);
          if (presented[gi] !== er || presented[gi + 1] !== eg || presented[gi + 2] !== eb || presented[gi + 3] !== 255) {
            mismatches += 1;
          }
        }
      }
      // Verify #game working canvas still holds exact bit-replicated pixels (not overwritten).
      const afterWorking = globalThis.document.getElementById('game').getContext('2d').getImageData(0, 0, 240, 400).data;
      let workingMutated = 0;
      for (let i = 0; i < working.length; i += 1) {
        if (afterWorking[i] !== working[i]) workingMutated += 1;
      }
      return { differing, mismatches, workingMutated };
    });

    assert.ok(check.differing > 0, `captured live frame has ${check.differing} normalized-vs-replicated pixels`);
    assert.equal(check.mismatches, 0, 'every live presented pixel matches normalized RGB565');
    assert.equal(check.workingMutated, 0, 'live #game working raster is never mutated by presentation');

    // Verify context loss + restoration re-uploads the normalized lastFrame.
    await page.evaluate(() => {
      const gl = globalThis.document.querySelector('[data-rop2-presentation="nearest"]').getContext('webgl');
      globalThis.__s03Lose = gl.getExtension('WEBGL_lose_context');
      globalThis.__s03Lose.loseContext();
    });
    await page.waitForFunction(
      () => globalThis.document.querySelector('[data-rop2-presentation="nearest"]').style.display === 'none',
    );
    await page.evaluate(() => globalThis.__s03Lose.restoreContext());
    await page.waitForFunction(
      () => globalThis.document.querySelector('[data-rop2-presentation="nearest"]').style.display !== 'none',
    );
    // S22-05 original-bug reproduction: nativeResumeApp 0x7cfa4 recreates the
    // LCD texture with NULL data (createTexture 0x819c8) and does not upload
    // the pre-hide LCD, so the restored draw samples zero-filled storage.
    const restoredNonZero = await page.evaluate(() => {
      const restored = globalThis.__s03LastPresented;
      let nonZero = 0;
      for (let i = 0; i < restored.length; i += 4) {
        if (restored[i] || restored[i + 1] || restored[i + 2]) nonZero += 1;
      }
      return nonZero;
    });
    assert.equal(restoredNonZero, 0,
      'restored WebGL context draws the recreated NULL texture, not the retained normalized frame');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s03-r5-01-alarm-frame-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s03-r5-01-alarm-frame-hold", async () => {
      const ROP2_NOKEY = __imp_1_ROP2_NOKEY;
/** S03-01 — Timer alarm paints its new room effects one frame early and drops
 *  the current frame's HUD.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Render @0x45850..0x458a8:
 *     0x45854 bl Map_procCamera (@0x60410)
 *     0x45858 bl Map_drawMap (@0x5f0a8)
 *     0x4585c bl GameFrame_drawUI (@0x42b0c)
 *     0x45860 bl GameFrame_drawGameBotUI (@0x44bb0)
 *     0x45864 bl GameFrame_drawGameSituation (@0x44b58)
 *     0x45874 bl GameFrame_drawUIBack (@0x44424)
 *     0x45880 bl GameFrame_drawTimer(0) (@0x45108)
 *     0x45884..0x458a4 optional bl GameFrame_drawTitle (@0x43d44)
 *   - GameFrame_drawTimer @0x45108..0x45834:
 *     0x4511c bl GameFrame_getCurRemainTime (@0x43058) — entry remain sample
 *     0x45164..0x4573c 8x bl GM_DrawEffectClip (@0x4bd20) — timer digits drawn first
 *     0x45740..0x457bc mode==0 strict remain < _cTimerMin*60000 check:
 *       0x4579c bl GameFrame_TimerPause(1) (@0x430c0)
 *       0x457b0 bl EventMgr_checkAndDoEvent(-1, _cTimerEvent) (@0x3f938)
 *       0x457b8 bl GameFrame_KeyReleased(-5) (@0x45068)
 *   - EventMgr_checkAndDoEvent @0x3f938..0x3f988:
 *     0x3f96c bl EventMgr_tickEvent (@0x3fa04) — runs initial script batch
 *     0x3f980 bl EventMgr_OnMsgEvent (@0x39b9c) — installs EventMgr for NEXT frame
 *   - Map_setMapReverse @0x5cc48:
 *     writes [camera+0x36], read only inside Map_drawMap (@0x5ec18 / @0x5f26c),
 *     which already finished at 0x45858 before GameFrame_drawTimer ran at 0x45880.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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

const elfPath = locatePack2Elf(ROOT);
const BIN = fs.existsSync(elfPath) ? fs.readFileSync(elfPath) : null;
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));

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
function branchTarget(va) {
  const ins = u32(va);
  const kind = (ins >>> 24) & 0x0f;
  assert.ok(kind === 0x0a || kind === 0x0b, `expected B/BL at 0x${va.toString(16)}, got 0x${ins.toString(16)}`);
  const imm24 = ins & 0x00ffffff;
  const signed = (imm24 & 0x800000) ? (imm24 | ~0xffffff) : imm24;
  return (va + 8 + (signed << 2)) >>> 0;
}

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
  'rop2PublishWaitState',
  'rop2PollRoomTimerAfterInput',
  'syncRoP2SurfaceTransitions',
  'rop2PaintFrame',
  'paintRoP2Overlays',
  'ensureRoP2TimerArt',
  'paintRoP2RoomTimerHud',
  'rop2RepaintNow',
  'rop2GameSlice',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

async function createAlarmProductionHarness({ intraPauseExtraMs = 0 } = {}) {
  const dimsBySrc = new Map(manifestJson.images.map((img) => [img.src, { width: img.width, height: img.height }]));
  const ops = [];
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '#000000',
    save() { ops.push(['save']); },
    restore() { ops.push(['restore']); },
    translate(x, y) { ops.push(['translate', x, y]); },
    scale(x, y) { ops.push(['scale', x, y]); },
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, ctx.fillStyle]); },
    drawImage(img, ...rest) { ops.push(['drawImage', img?.__id ?? 'img', ...rest]); },
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData(d, x, y) { ops.push(['putImageData', x, y, d.width, d.height]); },
  };
  const cache = new Map();
  const renderer = {
    ctx,
    cache,
    present() {},
    loadImage(src) {
      if (cache.has(src)) return cache.get(src);
      const d = dimsBySrc.get(src) ?? { width: 16, height: 16 };
      const p = Promise.resolve({
        __id: src,
        width: d.width,
        height: d.height,
        canvas: { __id: src, width: d.width, height: d.height },
        px: new Uint8ClampedArray(d.width * d.height * 4),
      });
      cache.set(src, p);
      return p;
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(assetsDir, name), 'utf8')),
    href: 'http://127.0.0.1/?game=2',
  });

  const roomPaints = [];
  const origRenderRoom = rop2.renderRoom;
  rop2.renderRoom = async (options) => {
    const out = await origRenderRoom(options);
    roomPaints.push({ options: { ...options }, out });
    return out;
  };

  let clock = 10000;
  let dateReadsInPoll = 0;
  let inTimerPoll = false;
  const origPollRoomTimer = rop2.session.pollRoomTimer.bind(rop2.session);
  rop2.session.pollRoomTimer = (clockFn, renderDeltaMs, opts) => {
    inTimerPoll = true;
    dateReadsInPoll = 0;
    try {
      return origPollRoomTimer(clockFn, renderDeltaMs, opts);
    } finally {
      inTimerPoll = false;
    }
  };

  const timerRec = manifestJson.records.find((r) => r.name === 'i/IMG_TIMER');
  const timerMeta = manifestJson.images.find((i) => i.id === timerRec.imageIds[0]);
  const timerArt = await renderer.loadImage(timerMeta.src);
  const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
  const spaceSrc = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]).src;
  const guiRec = manifestJson.records.find((r) => r.name === 'i/IMG_GUI');
  const quickSrcs = new Set([0, 1, 2, 3, 4].map((idx) => manifestJson.images.find((i) => i.id === guiRec.imageIds[idx]).src));
  const menuSrc = manifestJson.images.find((i) => i.id === guiRec.imageIds[12]).src;

  const sandbox = {
    Date: {
      now: () => {
        if (inTimerPoll) {
          dateReadsInPoll += 1;
          if (dateReadsInPoll >= 1 && intraPauseExtraMs > 0) {
            return clock + intraPauseExtraMs;
          }
        }
        return clock;
      },
    },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => rop2.session[name],
    rop2Host: {
      pendingLoadWhat3: null,
      pendingLoadWhat5: null,
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      title: {
        tick: () => {},
        paint: () => {},
        paintMenuFrameBack: () => {},
        status: () => ({ mounted: false, phase: 'menu' }),
        hasStagedInput: () => false,
      },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { stepFrame: () => {}, paint: () => {}, status: () => ({ mounted: false, running: false }) },
      credits: { stepFrame: () => {}, paint: () => {}, status: () => ({ mounted: false, running: false }) },
    },
    rop2CollectionHub: { tick: () => {}, paint: () => {}, status: () => ({ mounted: false, artPending: false }) },
    rop2Menu: {
      isOpen: () => false,
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup: false }),
      syncExternal: () => {},
      advanceNetManage: () => {},
    },
    rop2Qm: { open: false },
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2KeyLatch: createRoP2KeyLatch(),
    ROP2_NOKEY,
    rop2TakeTouchPoint,
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2PrevWait: null,
    rop2RenderOwnedEventPending: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MenuAnimPending: false,
    rop2WorldSaveStep: 0,
    rop2WorldSavePopupFrame: false,
    rop2CollSaveStep: 0,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2HfPen: { color: '#ffffff' },
    rop2TimerArt: timerArt,
    rop2TimerArtPromise: Promise.resolve(timerArt),
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    renderRoP2MenuFrame: async () => {},
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    isRoP2IdleRoomOwner,
    planTimerHud,
    roP2TimerReadout,
    paintRoP2TimerHud,
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => ({ pageCount: 1 }),
    paintRoP2WorldSavePopupHud: () => {},
    paintRoP2QuickMenuPanel: () => {},
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2FlushDeferredInputs: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2,
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => false,
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2RepaintAfterTap: null,
    rop2RepaintScheduled: null,
  };
  vm.createContext(sandbox);
  for (const name of HOST_FN_NAMES) {
    vm.runInContext(HOST_DECLS.get(name), sandbox);
  }
  sandbox.rop2RepaintAfterTap = () => {
    const next = sandbox.rop2RepaintChain.then(
      () => sandbox.rop2RepaintNow({ scheduled: false }),
      () => sandbox.rop2RepaintNow({ scheduled: false }),
    );
    sandbox.rop2RepaintChain = next.catch(() => {});
    return next;
  };
  sandbox.rop2RepaintScheduled = () => {
    const next = sandbox.rop2RepaintChain.then(
      () => sandbox.rop2RepaintNow({ scheduled: true }),
      () => sandbox.rop2RepaintNow({ scheduled: true }),
    );
    sandbox.rop2RepaintChain = next.catch(() => {});
    return next;
  };

  async function flushRepaints() {
    await sandbox.rop2RepaintChain;
    await new Promise((r) => setImmediate(r));
    await sandbox.rop2RepaintChain;
  }

  function advanceClock(ms) {
    clock += ms;
  }

  return {
    rop2,
    sandbox,
    ops,
    roomPaints,
    timerSrc: timerMeta.src,
    spaceSrc,
    quickSrcs,
    menuSrc,
    flushRepaints,
    advanceClock,
    getClock: () => clock,
  };
}

function settleToIdle(session) {
  for (let n = 0; n < 4000 && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM error: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue.length, 0);
}

test('S03-01 ELF words: GameFrame_Render @0x45850 draws Map_drawMap and HUD before GameFrame_drawTimer @0x45880 dispatches alarm @0x457b0', (t) => {
  if (!BIN) {
    t.diagnostic('guest ELF not present: word pins skipped');
    return;
  }
  // GameFrame_Render @0x45850 call order:
  assert.equal(branchTarget(0x45854), 0x60698, '0x45854 bl Map_procCamera');
  assert.equal(branchTarget(0x45858), 0x5f0a8, '0x45858 bl Map_drawMap');
  assert.equal(branchTarget(0x4585c), 0x42b0c, '0x4585c bl GameFrame_drawUI');
  assert.equal(branchTarget(0x45860), 0x44bb0, '0x45860 bl GameFrame_drawGameBotUI');
  assert.equal(branchTarget(0x45864), 0x44b58, '0x45864 bl GameFrame_drawGameSituation');
  assert.equal(branchTarget(0x45874), 0x44424, '0x45874 bl GameFrame_drawUIBack');
  assert.equal(branchTarget(0x45880), 0x45108, '0x45880 bl GameFrame_drawTimer');
  assert.equal(branchTarget(0x458a4), 0x43d44, '0x458a4 b GameFrame_drawTitle');

  // GameFrame_drawTimer @0x45108: entry remain sample -> 8 digit blits -> alarm dispatch -> expiry dispatch
  assert.equal(branchTarget(0x4511c), 0x43058, '0x4511c bl GameFrame_getCurRemainTime');
  assert.equal(branchTarget(0x4573c), 0x4bcc0, '0x4573c last bl GM_DrawEffectClip before alarm check');
  assert.equal(branchTarget(0x4579c), 0x430c0, '0x4579c bl GameFrame_TimerPause');
  assert.equal(branchTarget(0x457b0), 0x3f938, '0x457b0 bl EventMgr_checkAndDoEvent (alarm)');
  assert.equal(branchTarget(0x457b8), 0x45068, '0x457b8 bl GameFrame_KeyReleased(-5)');
  assert.equal(branchTarget(0x457f4), 0x3f938, '0x457f4 bl EventMgr_checkAndDoEvent (expiry)');

  // EventMgr_checkAndDoEvent @0x3f938 runs one tickEvent and installs EventMgr for next frame
  assert.equal(branchTarget(0x3f96c), 0x3fa04, '0x3f96c bl EventMgr_tickEvent');
  assert.equal(branchTarget(0x3f980), 0x39b9c, '0x3f980 bl EventMgr_OnMsgEvent');
});

test('S03-01 production host + boot on shipped SCR_M_126: alarm frame holds pre-alarm room, flashlight, cursor, HUD and entry-sampled digits until next slice', async () => {
  // intraPauseExtraMs = 35 verifies GameFrame_drawTimer @0x4511c entry-sampled digits
  // paint 00:59:99 (remain 59990 ms) even when GameFrame_TimerPause(1) @0x4579c
  // resamples MC_knlCurrentTime 35 ms later (remain 59955 ms -> 00:59:95).
  const h = await createAlarmProductionHarness({ intraPauseExtraMs: 35 });
  const { rop2, sandbox } = h;
  const s = rop2.session;

  rop2.enterScene(126);
  settleToIdle(s);

  const view = rop2MapViewRect(240, 300);
  const initCursor = cursorInitRoP2(view, -1);
  sandbox.rop2WorldNav = {
    mapId: 126,
    block: s.camFx,
    view,
    cursor: initCursor,
    camera: { x: view.camX, y: view.camY },
  };
  rop2.setRoomCursor({ sceneId: 126, x: initCursor.x, y: initCursor.y, verb: 'init' });

  // Prime initial idle room paint so P2HL-1 gate is open
  await sandbox.rop2RepaintAfterTap();
  await h.flushRepaints();
  sandbox.rop2PrevWait = null;

  assert.equal(s.game.timer2.loaded, true);
  assert.equal(s.game.timer2.limitMs, 180000);
  assert.equal(s.game.timer2.tickAlarmMinutes, 1);
  assert.equal(s.game.timer2.tickAlarmEventId, 5);
  assert.equal(s.camFx.reverse, 0, 'pre-alarm SCR_M_126 reverse is 0');
  assert.equal(s.camFx.flashLight, 1, 'pre-alarm SCR_M_126 flashlight is on');

  // Anchor pump clock so the next 50 ms GameFrame slice crosses 00:59:99 (elapsed 120010 ms -> remain 59990 ms)
  s.game.timer2.elapsedMs = 119960;
  rop2.frameSampleAt = h.getClock();
  rop2.chapterClockSampleAt = h.getClock();
  h.advanceClock(50);
  rop2.frameSampleAt = h.getClock();

  h.ops.length = 0;
  h.roomPaints.length = 0;

  // Frame F0: GameFrame slice whose drawTimer(0) fires the 1-minute alarm (event 18)
  sandbox.rop2GameSlice(50);
  await h.flushRepaints();

  // VM state already ran event 18's initial tickEvent (op5(0), op55(1), op29(2)) and TimerPause(1)
  assert.equal(s.wait, 'delay', 'alarm chunk 18 parked on op29(2) delay');
  assert.equal(s.camFx.reverse, 1, 'VM camera reverse byte is already 1 after checkAndDoEvent');
  assert.equal(s.camFx.flashLight, 0, 'VM flashlight byte is already 0 after checkAndDoEvent');
  assert.equal(s.game.timer2.paused, true, 'TimerPause(1) paused the chapter timer');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'alarm disarmed');
  assert.equal(s.game.timer2.elapsedMs, 120045, 'TimerPause(1) banked the +35 ms pause sample');

  // Yet Frame F0's painted picture MUST be the pre-alarm GameFrame render!
  assert.ok(h.roomPaints.length >= 1, 'alarm slice repainted');
  const f0 = h.roomPaints[0].out;
  assert.equal(f0.background.background, 'plain', 'Frame F0 map background is NOT inverted yet');
  assert.equal(
    h.ops.filter((o) => o[0] === 'fillRect' && o[5] === '#ffffff').length,
    0,
    'Frame F0 map background has no reverse white fill',
  );
  assert.notEqual(f0.flashLight, null, 'Frame F0 still paints the pre-alarm flashlight mask');
  assert.ok(f0.order.includes('mask'), 'Frame F0 layer order includes mask');
  assert.notEqual(f0.cursor, null, 'Frame F0 still paints the world cursor');
  assert.equal(f0.drawUI?.skipped, false, 'Frame F0 paints GameFrame_drawUI strips');
  assert.equal(f0.hudBand.owner, 'idle', 'Frame F0 paints GameFrame_drawGameBotUI idle band');
  assert.equal(f0.hudBand.icons.length, 5, 'Frame F0 paints all 5 quick icons');
  assert.equal(h.roomPaints.length, 1, 'alarm slice repainted exactly once');
  assert.equal(h.roomPaints[0].options.frameOwnerHold, true, 'alarm slice painted with frameOwnerHold: true');
  assert.equal(sandbox.rop2RenderOwnedEventPending, true, 'alarm slice holds GameFrame render ownership');
  assert.equal(sandbox.rop2PrevWait, null, 'surface transition is deferred to the next slice');
  assert.equal(
    h.ops.filter((o) => o[0] === 'drawImage' && o[1] === h.spaceSrc).length,
    2,
    'Frame F0 blits both i/IMG_SPACE letterbox strips',
  );
  assert.equal(
    h.ops.filter((o) => o[0] === 'drawImage' && h.quickSrcs.has(o[1])).length,
    5,
    'Frame F0 blits all 5 quick-icon sprites',
  );
  assert.equal(
    h.ops.filter((o) => o[0] === 'drawImage' && o[1] === h.menuSrc).length,
    1,
    'Frame F0 blits the MENU label',
  );

  // Entry-sampled timer digits on Frame F0: 59990 ms -> 00:59:99 (NOT post-pause 59955 ms -> 00:59:95)
  const f0TimerOps = h.ops.filter((o) => o[0] === 'drawImage' && o[1] === h.timerSrc);
  assert.equal(f0TimerOps.length, 8, 'Frame F0 paints all 8 chapter timer cells');
  assert.deepEqual(
    f0TimerOps.map((o) => o[2]),
    [0, 0, 90, 45, 81, 90, 81, 81],
    'Frame F0 timer cells match entry sample 00:59:99',
  );

  // Frame F1: the next scheduled 50 ms callback runs EventMgr_Render
  h.advanceClock(50);
  rop2.frameSampleAt = h.getClock();
  h.ops.length = 0;
  h.roomPaints.length = 0;

  sandbox.rop2GameSlice(50);
  await h.flushRepaints();

  assert.equal(sandbox.rop2RenderOwnedEventPending, false, 'next slice clears render-owned hold');
  assert.equal(h.roomPaints.length, 1, 'next slice paints the newly installed EventMgr frame');
  assert.equal(h.roomPaints[0].options.frameOwnerHold, false);
  const f1 = h.roomPaints[0].out;
  assert.equal(f1.background.background, 'effect', 'Frame F1 paints the op55(1) effect map background');
  assert.equal(f1.background.blend, 0x11, 'Frame F1 paints the op55(1) inverted blend 0x11');
  assert.equal(
    h.ops.filter((o) => o[0] === 'fillRect' && o[5] === '#ffffff').length,
    1,
    'Frame F1 fills the show rect white under blend 0x11',
  );
  assert.equal(f1.flashLight, null, 'Frame F1 reflects op5(0) flashlight off');
  assert.equal(f1.cursor, null, 'Frame F1 hides the world cursor under EventMgr');
  assert.equal(f1.drawUI, null, 'EventMgr_Render omits GameFrame_drawUI');
  assert.equal(f1.hudBand.owner, 'event-none', 'EventMgr_Render delay omits GameFrame_drawGameBotUI');
  assert.equal(
    h.ops.filter((o) => o[0] === 'drawImage' && o[1] === h.timerSrc).length,
    0,
    'EventMgr_Render draws no chapter timer cells on Frame F1',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s03-r5-v01-cursor-confirm-door-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s03-r5-v01-cursor-confirm-door-hold", async () => {
      const ROP2_NOKEY = __imp_1_ROP2_NOKEY;
/** S03-V01 — Cursor confirmation paints a scripted door change on the
 *  already-owned GameFrame one frame early.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Render @0x45850:
 *     0x45858 bl Map_drawMap (@0x5f0a8)
 *     0x4585c bl GameFrame_drawUI (@0x42b0c)
 *     0x45860 bl GameFrame_drawGameBotUI (@0x44bb0)
 *     0x45864 bl GameFrame_drawGameSituation (@0x44b58)
 *     0x45874 bl GameFrame_drawUIBack (@0x44424)
 *     0x45880 bl GameFrame_drawTimer(0) (@0x45108)
 *   - Map_drawMap @0x5f0a8:
 *     0x5f1e0 bl Map_drawMapImg (@0x5ec18)
 *     0x5f1f0..0x5f6b0 walks def + top room object lists (Objects_drawObject)
 *     0x5f6b8..0x5f6dc Map_drawFgi + Map_drawFlashLight
 *     0x5f6e4 bl Cursor_drawCursor (@0x30eb8)
 *     0x5f6e8..0x5fa78 camera-effect overlays (camFx state switch 3..20, tone, udada)
 *   - Cursor_drawCursor @0x30eb8:
 *     draws the cursor / item icon first, then on the terminal OK frame
 *     (0x31124 for inspect/foot, 0x31170 for item) calls Cursor_doingOkKey (@0x30dd4).
 *   - Cursor_doingOkKey @0x30dd4:
 *     0x30e10 bl GameFrame_TimerPause(1) (@0x430c0)
 *     0x30e1c bl EventMgr_OnEventMsgOkKey (@0x3f9e8 -> EventMgr_checkAndDoEvent @0x3f938)
 *     0x30e2c..0x30e34 sets _iSpaceFrm = 4 when checkAndDoEvent returned nonzero.
 *   - Objects_setMotion @0x6d2b4:
 *     0x6d308 strb hold,[r1,#0x19]; 0x6d30c strb action,[r1,#0x17]; 0x6d310 strb 0,[r1,#0x1a]
 *     mutates the placement state immediately without re-running Map_drawMap's
 *     already-completed object walk.
 *
 *  On shipped SCR_M_94 / Room 39 (5층 중앙계단), confirming right-hand door 2 at
 *  world (220, 85) while switch 362 is unset latches event 4 (cond4 -> F4:
 *  43 03 21 03 03 01 00 2b ff 04 — sound 3, Objects_setMotion(3, 3, 1, 0) on
 *  SPR_NO_228 / ino/IMG_NO_228, then dialogue text 4). On the confirming
 *  GameFrame, SPR_NO_228 was already walked at action 0 (empty cell, 0 blits,
 *  pixel (232,148) RGB565=4229); the 39x115 child 0 at (201,145) (pixel
 *  (232,148) RGB565=2) first paints on the following frame.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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

const elfPath = locatePack2Elf(ROOT);
const BIN = fs.existsSync(elfPath) ? fs.readFileSync(elfPath) : null;
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const publicDir = path.join(ROOT, 'public');
const assetsDir = path.join(publicDir, 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));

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
function branchTarget(va) {
  const ins = u32(va);
  const kind = (ins >>> 24) & 0x0f;
  assert.ok(kind === 0x0a || kind === 0x0b, `expected B/BL at 0x${va.toString(16)}, got 0x${ins.toString(16)}`);
  const imm24 = ins & 0x00ffffff;
  const signed = (imm24 & 0x800000) ? (imm24 | ~0xffffff) : imm24;
  return (va + 8 + (signed << 2)) >>> 0;
}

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
  'rop2WorldCameraState',
  'rop2ResetWorldNav',
  'rop2BindNavToVmBlocks',
  'rop2WorldNavStale',
  'rop2PublishRoomCursor',
  'rop2PublishRoomCamera',
  'rop2WorldObjects',
  'rop2WorldData',
  'rop2PublishWorldGate',
  'rop2IdlePressOk',
  'rop2RunWorldOkDone',
  'rop2DrainWorldDispatch',
  'rop2PublishWaitState',
  'rop2PollRoomTimerAfterInput',
  'syncRoP2SurfaceTransitions',
  'rop2PaintFrame',
  'paintRoP2Overlays',
  'ensureRoP2TimerArt',
  'paintRoP2RoomTimerHud',
  'rop2RepaintNow',
  'rop2GameSlice',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

function rgb888To565(r, g, b) {
  return (((r >> 3) & 0x1f) << 11) | (((g >> 2) & 0x3f) << 5) | ((b >> 3) & 0x1f);
}

const decodedPngCache = new Map();
function loadStagedPng(src) {
  let hit = decodedPngCache.get(src);
  if (!hit) {
    const filePath = path.join(publicDir, src.replace(/^\//, ''));
    const decoded = decodePngRgba(filePath);
    hit = {
      __id: src,
      width: decoded.width,
      height: decoded.height,
      px: decoded.px,
      canvas: { __id: src, width: decoded.width, height: decoded.height, px: decoded.px },
    };
    decodedPngCache.set(src, hit);
  }
  return hit;
}

async function createCursorConfirmHarness() {
  const swCanvas = makeSoftwareCanvas(240, 400);
  swCanvas.dataset = {};
  const { ctx } = swCanvas;
  ctx.fillStyle = '#000000';
  ctx.beginPath = () => {};
  ctx.rect = () => {};
  ctx.clip = () => {};
  ctx.fill = () => {};
  ctx.roundRect = () => {};
  ctx.fillText = () => {};

  const origFillRect = ctx.fillRect.bind(ctx);
  ctx.fillRect = (x, y, rw, rh) => {
    const fsVal = String(ctx.fillStyle ?? '#000000');
    const shortHex = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(fsVal);
    if (shortHex) {
      ctx.fillStyle = `#${shortHex[1]}${shortHex[1]}${shortHex[2]}${shortHex[2]}${shortHex[3]}${shortHex[3]}`.toLowerCase();
      return origFillRect(x, y, rw, rh);
    }
    const rgbaMatch = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/.exec(fsVal);
    if (rgbaMatch) {
      const prevAlpha = ctx.globalAlpha;
      ctx.fillStyle = `rgb(${rgbaMatch[1]},${rgbaMatch[2]},${rgbaMatch[3]})`;
      ctx.globalAlpha = prevAlpha * Number(rgbaMatch[4]);
      origFillRect(x, y, rw, rh);
      ctx.globalAlpha = prevAlpha;
      ctx.fillStyle = fsVal;
      return undefined;
    }
    ctx.fillStyle = fsVal.startsWith('#') ? fsVal.toLowerCase() : fsVal;
    return origFillRect(x, y, rw, rh);
  };

  const drawCalls = [];
  const origDrawImage = ctx.drawImage.bind(ctx);
  ctx.drawImage = (img, ...rest) => {
    drawCalls.push({ src: img?.__id ?? 'img', args: rest });
    return origDrawImage(img, ...rest);
  };

  const cache = new Map();
  const renderer = {
    ctx,
    cache,
    clear() {
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 240, 400);
      ctx.restore();
    },
    present() {},
    loadImage(src) {
      if (cache.has(src)) return cache.get(src);
      const surface = loadStagedPng(src);
      const p = Promise.resolve(surface);
      cache.set(src, p);
      return p;
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(assetsDir, name), 'utf8')),
    href: 'http://127.0.0.1/?game=2',
  });

  const roomPaints = [];
  const origRenderRoom = rop2.renderRoom;
  rop2.renderRoom = async (options) => {
    const out = await origRenderRoom(options);
    roomPaints.push({ options: { ...options }, out });
    return out;
  };

  const timerRec = manifestJson.records.find((r) => r.name === 'i/IMG_TIMER');
  const timerMeta = manifestJson.images.find((i) => i.id === timerRec.imageIds[0]);
  const timerArt = await renderer.loadImage(timerMeta.src);
  const spr228Rec = manifestJson.records.find((r) => r.name === 'ino/IMG_NO_228');
  const spr228Src = manifestJson.images.find((i) => i.id === spr228Rec.imageIds[0]).src;

  let clock = 10000;
  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    Uint8Array,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas: swCanvas,
    renderer,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => rop2.session[name],
    rop2Host: {
      pendingLoadWhat3: null,
      pendingLoadWhat5: null,
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      title: {
        tick: () => {},
        paint: () => {},
        paintMenuFrameBack: () => {},
        status: () => ({ mounted: false, phase: 'menu' }),
        hasStagedInput: () => false,
      },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { stepFrame: () => {}, paint: () => {}, status: () => ({ mounted: false, running: false }) },
      credits: { stepFrame: () => {}, paint: () => {}, status: () => ({ mounted: false, running: false }) },
    },
    rop2CollectionHub: { tick: () => {}, paint: () => {}, status: () => ({ mounted: false, artPending: false }) },
    rop2Menu: {
      isOpen: () => false,
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup: false }),
      syncExternal: () => {},
      advanceNetManage: () => {},
    },
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2KeyLatch: createRoP2KeyLatch(),
    ROP2_NOKEY,
    rop2TakeTouchPoint,
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SoftkeyTapBusy: false,
    rop2PrevWait: null,
    rop2RenderOwnedEventPending: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MenuAnimPending: false,
    rop2WorldSaveStep: 0,
    rop2WorldSavePopupFrame: false,
    rop2CollSaveStep: 0,
    rop2WorldPendingDispatch: null,
    rop2WorldOkPending: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkDue: false,
    rop2WorldOkLatch: null,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldCameraPainted: null,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2HfPen: { color: '#ffffff' },
    rop2TimerArt: timerArt,
    rop2TimerArtPromise: Promise.resolve(timerArt),
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    renderRoP2MenuFrame: async () => {},
    rop2SceneBackdropId,
    rop2MapViewRect,
    cursorInitRoP2,
    resolveWorldTapRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    hitTestRoP2,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_OK,
    ROP2_TRIGGER_ENTRY,
    parseSpriteRecord,
    spriteResourceNames,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    isRoP2IdleRoomOwner,
    planTimerHud,
    roP2TimerReadout,
    paintRoP2TimerHud,
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => ({ pageCount: 1 }),
    paintRoP2WorldSavePopupHud: () => {},
    paintRoP2QuickMenuPanel: () => {},
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2FlushDeferredInputs: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PublishNavCursor: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => false,
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2RepaintAfterTap: null,
    rop2RepaintScheduled: null,
  };
  vm.createContext(sandbox);
  for (const name of HOST_FN_NAMES) {
    vm.runInContext(HOST_DECLS.get(name), sandbox);
  }
  sandbox.rop2RepaintAfterTap = () => {
    const next = sandbox.rop2RepaintChain.then(
      () => sandbox.rop2RepaintNow({ scheduled: false }),
      () => sandbox.rop2RepaintNow({ scheduled: false }),
    );
    sandbox.rop2RepaintChain = next.catch(() => {});
    return next;
  };
  sandbox.rop2RepaintScheduled = () => {
    const next = sandbox.rop2RepaintChain.then(
      () => sandbox.rop2RepaintNow({ scheduled: true }),
      () => sandbox.rop2RepaintNow({ scheduled: true }),
    );
    sandbox.rop2RepaintChain = next.catch(() => {});
    return next;
  };

  async function flushRepaints() {
    await sandbox.rop2RepaintChain;
    await new Promise((r) => setImmediate(r));
    await sandbox.rop2RepaintChain;
    await new Promise((r) => setImmediate(r));
    await sandbox.rop2RepaintChain;
  }

  return {
    rop2,
    sandbox,
    swCanvas,
    drawCalls,
    roomPaints,
    spr228Src,
    flushRepaints,
    advanceClock: (ms) => { clock += ms; },
    pixel565: (x, y) => {
      const [r, g, b] = pixelAt(swCanvas.px, 240, x, y);
      return rgb888To565(r, g, b);
    },
  };
}

function settleToIdle(session) {
  for (let n = 0; n < 4000 && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM error: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue.length, 0);
}

test('S03-V01 ELF words: Map_drawMap @0x5f0a8 walks room objects before Cursor_drawCursor @0x5f6e4 -> Cursor_doingOkKey @0x30dd4', (t) => {
  if (!BIN) {
    t.diagnostic('guest ELF not present: word pins skipped');
    return;
  }
  // Map_drawMap @0x5f0a8 draws background + object lists before Cursor_drawCursor @0x5f6e4,
  // and runs the camera-effect state switch immediately after @0x5f6e8..0x5f700.
  assert.equal(branchTarget(0x5f1e0), 0x5ec18, '0x5f1e0 bl Map_drawMapImg');
  assert.equal(branchTarget(0x5f6e4), 0x30eb8, '0x5f6e4 bl Cursor_drawCursor');
  assert.equal(u32(0x5f6fc), 0xe3530011, '0x5f6fc cmp r3, #0x11 (post-cursor camera overlay switch)');

  // Cursor_drawCursor @0x30eb8 calls Cursor_doingOkKey @0x30dd4 on the terminal OK frame
  assert.equal(branchTarget(0x31124), 0x30dd4, '0x31124 bl Cursor_doingOkKey (inspect/foot terminal cell)');
  assert.equal(branchTarget(0x31170), 0x30dd4, '0x31170 bl Cursor_doingOkKey (item terminal cell)');

  // Cursor_doingOkKey @0x30dd4 pauses timer, calls EventMgr_OnEventMsgOkKey, and sets _iSpaceFrm = 4
  assert.equal(branchTarget(0x30e10), 0x430c0, '0x30e10 bl GameFrame_TimerPause');
  assert.equal(branchTarget(0x30e1c), 0x3f9e8, '0x30e1c bl EventMgr_OnEventMsgOkKey');
  assert.equal(u32(0x30e2c), 0xe3a02004, '0x30e2c mov r2, #4');
  assert.equal(u32(0x30e34), 0xe5c32000, '0x30e34 strb r2, [r3] (_iSpaceFrm = 4)');

  // Objects_setMotion @0x6d2b4 mutates placement hold/action/cell in place without repainting
  assert.equal(u32(0x6d2c8), 0xe3500003, '0x6d2c8 cmp r0, #3');
  assert.equal(u32(0x6d308), 0xe5c13019, '0x6d308 strb r3, [r1, #0x19] (hold)');
  assert.equal(u32(0x6d30c), 0xe5c12017, '0x6d30c strb r2, [r1, #0x17] (action)');
  assert.equal(u32(0x6d310), 0xe5c1c01a, '0x6d310 strb ip, [r1, #0x1a] (cell = 0)');
});

test('S03-V01 production host + boot on shipped SCR_M_94 door 2: confirming GameFrame keeps action-0 closed door (RGB565 4229) and paints action-1 child (RGB565 2) on next frame', async () => {
  const h = await createCursorConfirmHarness();
  const { rop2, sandbox } = h;
  const s = rop2.session;

  rop2.enterScene(94);
  settleToIdle(s);
  sandbox.rop2ResetWorldNav();
  sandbox.rop2FirstDrawPending = false;

  // Prime idle room paint on SCR_M_94 / Room 39 (5층 중앙계단, switch 362 unset)
  await sandbox.rop2RepaintAfterTap();
  await h.flushRepaints();
  sandbox.rop2PrevWait = null;

  assert.equal(h.drawCalls.filter((c) => c.src === h.spr228Src).length, 0, 'idle room: SPR_NO_228 action 0 emits 0 parts');
  assert.equal(h.pixel565(232, 148), 4229, 'idle room pixel (232,148) matches APK closed-door backdrop RGB565=4229');

  // Move cursor to world (220, 85) over right-hand door 2 (world box 216,76 24x91 -> event 4)
  s.setRoomCursor(220, 85);
  void sandbox.rop2WorldNav.cursor; // sync nav cursor from VM block
  const pressVerdict = await sandbox.rop2IdlePressOk();
  assert.equal(pressVerdict, 'world:press:hotspot:key-ok:4', 'Cursor_pressOkKey @0x30c50 latches door 2 event 4');
  assert.equal(rop2.roomCursorOkBusy(), true);

  // Step 50 ms GameFrame slices until the terminal OK cell dispatches Cursor_doingOkKey @0x30dd4
  let confirmSteps = 0;
  while (s.wait === null && confirmSteps < 16) {
    h.drawCalls.length = 0;
    h.roomPaints.length = 0;
    h.advanceClock(50);
    sandbox.rop2GameSlice(50);
    await h.flushRepaints();
    confirmSteps += 1;
  }

  // ---- Confirming GameFrame (Frame F0) ----
  assert.ok(confirmSteps >= 1 && confirmSteps <= 12, `confirmed on terminal OK frame ${confirmSteps}`);
  assert.equal(s.game.spriteMotions[3], 1, 'VM mutated placement 3 (SPR_NO_228) action to 1 immediately');
  assert.equal(s.game.objMotion['3:3']?.action, 1, 'Objects_setMotion @0x6d30c stored action 1 immediately');
  assert.equal(s.wait, 'dialogue', 'EventMgr installed text 4 dialogue wait immediately');

  assert.equal(
    h.pixel565(232, 148),
    4229,
    'confirming GameFrame pixel (232,148) stays APK closed-door RGB565=4229 (not premature open-door RGB565=2)',
  );
  assert.equal(
    h.drawCalls.filter((c) => c.src === h.spr228Src).length,
    0,
    'confirming GameFrame MUST NOT blit IMG_NO_228 child 0 yet (Map_drawMap walked objects before Cursor_drawCursor @0x5f6e4)',
  );
  assert.equal(h.roomPaints.length, 1, 'confirming slice painted the GameFrame room once');
  const f0 = h.roomPaints[0];
  assert.equal(f0.options.frameOwnerHold, true, 'confirming slice kept frameOwnerHold');
  assert.notEqual(f0.out.cursor, null, 'Cursor_drawCursor @0x5f6e4 still painted the terminal OK cursor cell');
  assert.equal(f0.out.drawUI?.skipped, false, 'GameFrame_drawUI @0x4585c ran after Cursor_doingOkKey');
  assert.equal(f0.out.drawUI?.spaceFrm, 4, 'post-cursor _iSpaceFrm=4 (@0x30e34) painted on the confirming GameFrame');
  assert.equal(f0.out.drawUI?.alpha255, 95, '_iSpaceFrm=4 strip alpha 95 painted on confirming GameFrame');
  assert.equal(f0.out.hudBand?.owner, 'idle', 'GameFrame_drawGameBotUI @0x45860 painted idle HUD band');
  assert.equal(f0.out.hudBand?.icons?.length, 5, 'all 5 quick icons painted on confirming GameFrame');
  assert.notEqual(sandbox.canvas.dataset.rop2DialogueState, 'held', 'dialogue deferred until next frame');

  // ---- Next scheduled slice (Frame F1: EventMgr_Render @0x3fb08) ----
  h.drawCalls.length = 0;
  h.roomPaints.length = 0;
  h.advanceClock(50);
  sandbox.rop2GameSlice(50);
  await h.flushRepaints();

  assert.equal(h.roomPaints.length, 1, 'next slice painted EventMgr room once');
  const f1 = h.roomPaints[0];
  assert.equal(f1.options.frameOwnerHold, false, 'next slice released frameOwnerHold');
  const doorBlitsF1 = h.drawCalls.filter((c) => c.src === h.spr228Src);
  assert.equal(doorBlitsF1.length, 1, 'EventMgr frame blits 39x115 IMG_NO_228 child 0 once');
  assert.deepEqual(doorBlitsF1[0].args.slice(0, 2), [201, 145], 'IMG_NO_228 child 0 blitted at (201, 145)');
  assert.equal(h.pixel565(232, 148), 2, 'EventMgr frame pixel (232,148) now equals APK open-door RGB565=2');
  assert.equal(f1.out.cursor, null, 'EventMgr_Render hides world cursor');
  assert.equal(f1.out.drawUI, null, 'EventMgr_Render omits GameFrame_drawUI');
  assert.equal(sandbox.canvas.dataset.rop2DialogueState, 'held', 'dialogue text 4 painted on EventMgr frame');
});

test('S03-V01 synchronous 0-wait object change and post-cursor camera overlay follow native Map_drawMap split', async () => {
  const h = await createCursorConfirmHarness();
  const { rop2, sandbox } = h;
  const s = rop2.session;

  rop2.enterScene(94);
  settleToIdle(s);
  sandbox.rop2ResetWorldNav();
  sandbox.rop2FirstDrawPending = false;
  await sandbox.rop2RepaintAfterTap();
  await h.flushRepaints();
  sandbox.rop2PrevWait = null;

  // Intercept dispatchEvent to simulate a synchronous 0-wait script batch in Cursor_doingOkKey
  // that mutates placement 3 (SPR_NO_228 -> action 1) AND triggers a camera flash (state 3),
  // returning to idle with wait === null.
  const origDispatch = s.dispatchEvent.bind(s);
  s.dispatchEvent = () => {
    s.game.spriteMotions[3] = 1;
    s.game.objMotion = { ...(s.game.objMotion ?? {}), '3:3': { action: 1, hold: 0, gen: 1 } };
    s.camFx.state = 3;
    s.camFx.count = 0;
    s.camFx.phase = 0;
    return true;
  };

  try {
    s.setRoomCursor(220, 85);
    void sandbox.rop2WorldNav.cursor;
    assert.equal(await sandbox.rop2IdlePressOk(), 'world:press:hotspot:key-ok:4');

    let confirmSteps = 0;
    while (rop2.roomCursorOkBusy() && confirmSteps < 16) {
      h.drawCalls.length = 0;
      h.roomPaints.length = 0;
      h.advanceClock(50);
      sandbox.rop2GameSlice(50);
      await h.flushRepaints();
      confirmSteps += 1;
    }

    // Confirming frame F0: pre-cursor object walk still saw action 0, while post-cursor
    // camera overlay switch (@0x5f6e8, after Cursor_drawCursor @0x5f6e4) saw state 3 flash!
    assert.equal(s.wait, null, 'script finished synchronously with 0 wait');
    assert.equal(
      h.drawCalls.filter((c) => c.src === h.spr228Src).length,
      0,
      'confirming frame holds pre-cursor SPR_NO_228 action 0 even on 0-wait dispatch',
    );
    assert.equal(h.roomPaints.length, 1);
    assert.ok(
      h.roomPaints[0].out.order.includes('camFx:flash'),
      'post-cursor Map_drawMap camera overlay (@0x5f6e8) paints on the confirming frame',
    );

    // Next slice F1: advanceRoomTick detects paintedObjectSig change and repaints action 1!
    s.camFx.state = 0;
    h.drawCalls.length = 0;
    h.roomPaints.length = 0;
    h.advanceClock(50);
    sandbox.rop2GameSlice(50);
    await h.flushRepaints();

    assert.equal(h.roomPaints.length, 1, 'next idle slice repaints updated 1-cell sprite via paintedObjectSig');
    assert.equal(h.drawCalls.filter((c) => c.src === h.spr228Src).length, 1, 'IMG_NO_228 child 0 painted on next slice');
    assert.equal(h.pixel565(232, 148), 2, 'pixel (232,148) updated to RGB565=2 on next slice');
  } finally {
    s.dispatchEvent = origDispatch;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
