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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { getSwitchSelect } from '../src/game/rop2/state2.js';
import { loadRoP2Scenario, backgroundName, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { APP_SRC, extractFunction } from './helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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

test('S02-R5-01 shipped SCR_M_02 F25@79 hide/resume rollback: 101000->14s, 98000->17s, 112001->2s (bit0=0), 114001->0s (bit0=1)', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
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
});

test('S02-R5-01 shipped SCR_M_02 F25@79 creation render rollback: STimerOn at 100000 then drawSTimer at 98000 preserves -2000 ms / 17 s and commits at 114001', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => {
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
});

test('S02-R5-01 shipped SCR_M_02 F25@79 STimerPause CLR fold & resume render rollback preserve signed deltas', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => {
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
});
