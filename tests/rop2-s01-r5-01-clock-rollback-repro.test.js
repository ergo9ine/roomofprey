/** S01-01 (Round 5): Reproduce signed wall-clock rollback across selection, chapter, and playtime clocks.
 *
 * Native rules in libroomofprey2.arm32:
 *   - MIDASKernelManager::currentTime @0x80a14 (via MC_knlCurrentTime @0x79b6c):
 *       0x80a20 bl ftime (@0x1d89c PLT -> host system_clock::now)
 *       0x80a24..0x80a3c returns signed 64-bit sec*1000 + millitm (non-monotonic wall clock)
 *   - EventMgr_OnMsgEvent @0x39b9c:
 *       0x39ba0..0x39bc4 installs MainFrame_GameHideNotifySM @0x5c01c and
 *       MainFrame_GameShowNotifySM @0x5bfe8 via MainFrame_ElementAt @0x5b980;
 *       both callbacks are sound-only and leave STimer, _lPlayTime, and an
 *       unpaused chapter timer anchored to wall time.
 *   - EventMgr_drawSTimer @0x3d484 (running arm @0x3d77c..0x3d7e0, render @0x3d4c8..0x3d8dc):
 *       0x3d7a8..0x3d7c4 computes signed 64-bit remaining = anchor + limit - accum - now1
 *       0x3d7d4..0x3d7e0 computes signed 64-bit elapsed = accum - anchor + now2
 *       0x3d500 cmp r8, r3 / 0x3d518 bgt #0x3d7f4 treats negative elapsed (r3 = -1 < 0)
 *       as un-expired (limit > elapsed); elapsed = -2000 on a 15 s timer yields
 *       remaining = 17000, displaySeconds = 17, digit srcX [7, 49], 65 px bar bg (@0x3d6e0)
 *       and 73 px fill bar ((17 * 65) / 15 @0x3d8bc..0x3d8d0, @0x3d6f8..0x3d724).
 *   - EventMgr_STimerPause @0x3a25c (pause arm @0x3a2a8..0x3a2cc):
 *       0x3a2bc..0x3a2c8 folds signed 64-bit accum - anchor + now without zero-clamping.
 *   - GameFrame_PlaytimePause @0x42f98 (pause arm @0x42fd4..0x42ff8):
 *       0x42fe8..0x42ff8 folds signed 64-bit _lPlayTime - anchor + now without clamping.
 *   - GameFrame_HideNotify @0x43158 / GameFrame_ShowNotify @0x43138 / GameFrame_TimerPause @0x430c0:
 *       0x43164 bl PlaytimePause(1) then 0x43170 b TimerPause(1); TimerPause @0x43100..0x4311c
 *       folds signed 64-bit elapsed - anchor + now without clamping; ShowNotify @0x43148/@0x43154
 *       re-anchors both without counting hidden time.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, backgroundName, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  rop2SelectTimerValue,
  rop2SelectGeometryFromTexts,
  describeRoP2SelectDraw,
} from '../src/render/rop2/select.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { APP_SRC } from './helpers/rop2-host-test-harness.js';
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

function reachScene2TimedChoice(scenario, session) {
  const scene2 = scenario.byScene.get(2);
  const fn21Chunk = scene2.functions.chunks.find((c) => c.id === 21);
  const fn21Ins = decodeRoP2Function(fn21Chunk.hex, { mapId: 2, chunkId: 21 });
  const itemSite = fn21Ins.find((ins) => ins.offset === 54);
  assert.equal(itemSite?.opcode, 31, 'shipped SCR_M_02 F21+54 grants item 9');
  assert.deepEqual(Array.from(itemSite?.operands ?? []), [9]);

  const fn25Chunk = scene2.functions.chunks.find((c) => c.id === 25);
  const fn25Ins = decodeRoP2Function(fn25Chunk.hex, { mapId: 2, chunkId: 25 });
  const choiceSite = fn25Ins.find((ins) => ins.offset === 79);
  assert.equal(choiceSite?.opcode, 65, 'shipped SCR_M_02 F25+79 is timed 2-option choice');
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
  assert.ok(slot9 >= 0, 'remote item 9 inserted into inventory');
  session.selectUseSlot(slot9);
  session.setUseCursorIndex(9);
  assert.equal(session.inspect(7), true, 'shipped condition 7 routes item 9 to action 25');

  while (session.wait !== 'select' && guard < 600) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select');
  assert.equal(session.select.timerTotalSec, 15);
  assert.equal(session.select.bodyTextId, 104);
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

function makeOpsCtx() {
  const ops = [];
  return {
    ops,
    fillStyle: '',
    globalAlpha: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    save() { ops.push({ op: 'save' }); },
    restore() { ops.push({ op: 'restore' }); },
    translate(x, y) { ops.push({ op: 'translate', x, y }); },
    scale(sx, sy) { ops.push({ op: 'scale', sx, sy }); },
    fillRect(x, y, w, h) {
      ops.push({ op: 'fillRect', x, y, w, h, color: this.fillStyle, alpha: this.globalAlpha });
    },
    drawImage(img, ...args) { ops.push({ op: 'drawImage', tag: img?.tag ?? '?', args }); },
    fillText(text, x, y) { ops.push({ op: 'fillText', text, x, y }); },
  };
}

test('S01-01 native ELF words: EventMgr sound-only callbacks, signed STimer/Playtime/TimerPause arithmetic, and ftime import', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));

  // EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameHideNotifySM @0x5c01c ([sp]) and MainFrame_GameShowNotifySM @0x5bfe8 ([sp, #4]).
  const gotBase = 0x39bb4 + 8 + u32(0x39bfc);
  const hideSlot = gotBase + u32(0x39c0c);
  const showSlot = gotBase + u32(0x39c04);
  assert.equal(u32(hideSlot), 0x5c01c, 'EventMgr_OnMsgEvent GOT hide callback -> MainFrame_GameHideNotifySM @0x5c01c');
  assert.equal(u32(showSlot), 0x5bfe8, 'EventMgr_OnMsgEvent GOT show callback -> MainFrame_GameShowNotifySM @0x5bfe8');
  assert.equal(branchTarget(BIN, 0x39bec), 0x5b980, '0x39bec: bl MainFrame_ElementAt');
  assert.equal(branchTarget(BIN, 0x5c038), 0x714f4, 'MainFrame_GameHideNotifySM @0x5c038 tail-calls SM_StopSound');
  assert.equal(branchTarget(BIN, 0x5c008), 0x71618, 'MainFrame_GameShowNotifySM @0x5c008 tail-calls SM_PlayBg');

  // MIDASKernelManager::currentTime @0x80a14 calls ftime PLT @0x1d89c.
  assert.equal(branchTarget(BIN, 0x80a20), 0x1d89c, '0x80a20: bl ftime PLT');

  // EventMgr_STimerPause @0x3a25c pause arm @0x3a2bc..0x3a2c8: signed accum - anchor + now.
  assert.equal(u32(0x3a2bc), 0xe0562002, '0x3a2bc: subs r2, r6, r2');
  assert.equal(u32(0x3a2c0), 0xe0c73003, '0x3a2c0: sbc r3, r7, r3');
  assert.equal(u32(0x3a2c4), 0xe0922000, '0x3a2c4: adds r2, r2, r0');
  assert.equal(u32(0x3a2c8), 0xe0a33001, '0x3a2c8: adc r3, r3, r1');

  // EventMgr_drawSTimer @0x3d484: signed remaining (0x3d7b4..0x3d7c4), signed elapsed (0x3d7d4..0x3d7e0),
  // signed high-word compare (0x3d500 cmp r8, r3; 0x3d518 bgt 0x3d7f4), and 65px bar math (0x3d6e0, 0x3d8bc..0x3d8cc).
  assert.equal(u32(0x3d7b4), 0xe0566002, '0x3d7b4: subs r6, r6, r2');
  assert.equal(u32(0x3d7b8), 0xe0c77003, '0x3d7b8: sbc r7, r7, r3');
  assert.equal(u32(0x3d7d4), 0xe0582002, '0x3d7d4: subs r2, r8, r2');
  assert.equal(u32(0x3d7d8), 0xe0c93003, '0x3d7d8: sbc r3, r9, r3');
  assert.equal(u32(0x3d7dc), 0xe0922000, '0x3d7dc: adds r2, r2, r0');
  assert.equal(u32(0x3d7e0), 0xe0a33001, '0x3d7e0: adc r3, r3, r1');
  assert.equal(u32(0x3d500), 0xe1580003, '0x3d500: cmp r8, r3 (signed high word)');
  assert.equal(u32(0x3d518), 0xca0000b5, '0x3d518: bgt 0x3d7f4 (un-expired when limit > signed elapsed)');
  assert.equal(u32(0x3d6e0), 0xe3a03041, '0x3d6e0: mov r3, #0x41 (65px timer bar background)');
  assert.equal(u32(0x3d8bc), 0xe3a01041, '0x3d8bc: mov r1, #0x41 (65px fill multiplier)');
  assert.equal(u32(0x3d8c4), 0xe1610183, '0x3d8c4: smulbb r1, r3, r1 (displaySeconds * 65)');

  // GameFrame_PlaytimePause @0x42f98 and GameFrame_TimerPause @0x430c0 signed fold.
  assert.equal(u32(0x42fe8), 0xe0522006, '0x42fe8: subs r2, r2, r6');
  assert.equal(u32(0x42fec), 0xe0c33007, '0x42fec: sbc r3, r3, r7');
  assert.equal(u32(0x42ff0), 0xe0922000, '0x42ff0: adds r2, r2, r0');
  assert.equal(u32(0x42ff4), 0xe0a33001, '0x42ff4: adc r3, r3, r1');
  assert.equal(u32(0x4310c), 0xe0562002, '0x4310c: subs r2, r6, r2');
  assert.equal(u32(0x43110), 0xe0c73003, '0x43110: sbc r3, r7, r3');
  assert.equal(u32(0x43114), 0xe0922000, '0x43114: adds r2, r2, r0');
  assert.equal(u32(0x43118), 0xe0a33001, '0x43118: adc r3, r3, r1');
});

test('S01-01 shipped SCR_M_02 timed choice: pre-hide wall-clock rollback preserves 4000 ms elapsed / 11 s remaining across selection, chapter, and playtime clocks', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { scenario, session } = createShippedSession();
  reachScene2TimedChoice(scenario, session);

  // Align choice start at wall time 100000 ms, with running playtime and an unpaused 10-minute chapter timer.
  session.select.timerElapsedMs = 0;
  session.select.displaySeconds = 15;
  session.select.firstDrawDone = true;
  session.select.timerAnchorMs = null;
  session.game.playTimeMs = 0;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 0,
    paused: false,
    loaded: true,
    tickAlarmMinutes: -1,
    tickAlarmEventId: 0,
  };

  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    extraScope: makeExtraScope(),
  });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    selectClockSampleAt: 100000,
    chapterClockSampleAt: 100000,
  });

  // Observe 5000 ms elapsed at wall time 105000 ms through the real host slice.
  h.setNow(105000);
  h.sandbox.rop2FrameLastSample = 105000;
  h.sandbox.rop2GameSlice(5000);
  assert.equal(session.select.timerElapsedMs, 5000, 'choice observed at 5000 ms elapsed');
  assert.equal(session.select.displaySeconds, 10, 'choice displays 10 s at 105000 ms');
  assert.equal(session.game.playTimeMs, 5000, 'playtime observed at 5000 ms');
  assert.equal(session.game.timer2.elapsedMs, 5000, 'unpaused chapter timer observed at 5000 ms');

  // OS wall-clock correction moves clock backward to 103000 ms before hide (-2000 ms pre-hide delta),
  // then app resumes at 104000 ms (+1000 ms hidden interval) => net 4000 ms elapsed, 11 s remaining.
  h.setNow(103000);
  h.sandbox.rop2OnAppHide();
  assert.equal(session.select.timerElapsedMs, 3000, 'pre-hide -2000 ms rollback folded into selection clock');
  assert.equal(session.select.displaySeconds, 12, 'selection displays 12 s after pre-hide rollback to 3000 ms');
  assert.equal(session.game.playTimeMs, 3000, 'pre-hide -2000 ms rollback folded into playtime');
  assert.equal(session.game.timer2.elapsedMs, 3000, 'pre-hide -2000 ms rollback folded into unpaused chapter clock');

  h.setNow(104000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(104000);

  assert.equal(session.select.timerElapsedMs, 4000, 'APK selection elapsed after 103000 hide / 104000 show is 4000 ms');
  assert.equal(session.select.displaySeconds, 11, 'APK selection displays 11 seconds remaining');
  assert.equal(session.game.playTimeMs, 4000, 'APK playtime is 4000 ms');
  assert.equal(session.game.timer2.elapsedMs, 4000, 'APK unpaused chapter elapsed is 4000 ms');
});

test('S01-01 shipped SCR_M_02 timed choice: rollback past timer start preserves -2000 ms elapsed, 17 s display, 73 px fill bar, and delayed auto-commit', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { scenario, session } = createShippedSession();
  reachScene2TimedChoice(scenario, session);

  session.select.timerElapsedMs = 0;
  session.select.displaySeconds = 15;
  session.select.firstDrawDone = true;
  session.select.timerAnchorMs = null;
  session.game.playTimeMs = 0;

  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    extraScope: makeExtraScope(),
  });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    selectClockSampleAt: 100000,
    chapterClockSampleAt: 0,
  });

  // Sample at 105000 ms (5000 ms elapsed), hide at 105000 ms, then roll wall clock back to 98000 ms (-7000 ms).
  h.setNow(105000);
  h.sandbox.rop2FrameLastSample = 105000;
  h.sandbox.rop2GameSlice(5000);
  assert.equal(session.select.timerElapsedMs, 5000);

  h.setNow(105000);
  h.sandbox.rop2OnAppHide();
  h.setNow(98000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(98000);

  assert.equal(session.select.timerElapsedMs, -2000, 'APK preserves signed -2000 ms choice elapsed');
  assert.equal(session.select.displaySeconds, 17, 'APK displays 17 seconds remaining for -2000 ms elapsed');
  assert.equal(session.game.playTimeMs, -2000, 'APK preserves signed -2000 ms playtime');

  // Direct render helper and full createRoP2SelectAdapter paint path:
  const timerVal = rop2SelectTimerValue(15, -2000);
  assert.deepEqual(timerVal, { remaining: 17000, displaySeconds: 17, expired: false });

  const texts = session.select.options.map((o) => o.labelText);
  const geometry = rop2SelectGeometryFromTexts(texts, { lcdW: 240, lcdH: 400, showY: 36 });
  const drawPlan = describeRoP2SelectDraw({
    geometry,
    texts,
    sel: 0,
    timer: { totalSec: 15, elapsedMs: -2000 },
    closePhase: 0,
  });
  const stimerCells = drawPlan.draws.filter((d) => d.kind === 'strip-cell' && d.bank === 'STIMER');
  assert.deepEqual(stimerCells.map((d) => d.srcX), [7, 49, 70], 'digits "17" use srcX 7 and 49, unit cell 70');
  const barRects = drawPlan.draws.filter((d) => d.kind === 'rect' && d.h === 2 && d.alphaPct === undefined);
  assert.equal(barRects.length, 2, 'opaque background and fill bar rects emitted');
  assert.equal(barRects[0].w, 65, 'timer background bar width is 65 px (@0x3d6e0)');
  assert.equal(barRects[1].w, 73, 'timer fill bar width is floor(17 * 65 / 15) = 73 px (@0x3d8bc..0x3d8d0)');

  const published = {};
  const opsCtx = makeOpsCtx();
  const selectAdapter = createRoP2SelectAdapter({
    canvas: { width: 240, height: 400 },
    ctx: opsCtx,
    publish: (k, v) => { published[k] = v; },
    assets: () => ({ banks: { STIMER: [{ width: 77, height: 9, tag: 'stimer' }] } }),
    session: {
      selectState: () => ({
        opcode: 65,
        selected: session.select.selected,
        closePhase: session.select.closePhase,
        id: session.select.id,
        options: session.select.options,
        timerTotalSec: session.select.timerTotalSec,
        timerElapsedMs: session.select.timerElapsedMs,
      }),
      selectShowY: () => 36,
    },
  });
  selectAdapter.mount();
  const audit = selectAdapter.paint();
  assert.equal(audit?.kind, 'rop2-select');
  assert.equal(published.rop2SelectError, '');
  const publishedTimer = JSON.parse(published.rop2SelectTimer);
  assert.equal(publishedTimer.elapsedMs, -2000);
  assert.equal(publishedTimer.remaining, 17000);
  assert.equal(publishedTimer.displaySeconds, 17);
  assert.equal(publishedTimer.expired, false);
  const blits = opsCtx.ops.filter((o) => o.op === 'drawImage');
  assert.deepEqual(blits.map((o) => o.args[0]).slice(0, 3), [7, 49, 70]);

  // Auto-selection requires 16001 ms after 98000 (at 112001 ms elapsed is 12001 ms -> still 2 s open;
  // at 114000 ms elapsed is 14000 ms -> 1 s open; at 114001 ms elapsed is 14001 ms -> 0 s auto-commits).
  h.setNow(112001);
  h.sandbox.rop2FrameLastSample = 112001;
  h.sandbox.rop2GameSlice(14001);
  assert.equal(session.select.confirmed, false, 'at +14001 ms from 98000 (elapsed 12001 ms), choice has NOT auto-committed');
  assert.equal(session.select.displaySeconds, 2);

  h.setNow(114000);
  h.sandbox.rop2FrameLastSample = 114000;
  h.sandbox.rop2GameSlice(1999);
  assert.equal(session.select.confirmed, false, 'at elapsed 14000 ms (remaining 1000 ms = 1 s), choice is still open');
  assert.equal(session.select.displaySeconds, 1);

  h.setNow(114001);
  h.sandbox.rop2FrameLastSample = 114001;
  h.sandbox.rop2GameSlice(1);
  assert.equal(session.select.confirmed, true, 'at elapsed 14001 ms (displaySeconds 0), choice auto-commits');
});

test('S01-01 shipped SCR_M_24 op28 [10] idle GameFrame chapter timer: pre-hide rollback preserves 3000 ms elapsed / 597000 ms remaining and pauses hidden time', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { scenario, session } = createShippedSession();
  const scene24 = scenario.byScene.get(24);
  const fn0Chunk = scene24.functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(fn0Chunk.hex, { mapId: 24, chunkId: 0 });
  const timerSite = fn0Ins.find((ins) => ins.offset === 121);
  assert.equal(timerSite?.opcode, 28, 'shipped SCR_M_24 F0+121 is op28 TimerOn');
  assert.deepEqual(Array.from(timerSite?.operands ?? []), [10]);

  session.enterMap(24);
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 400) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'loader') session.completePendingLoader();
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'scene 24 entry drained to idle GameFrame');
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.paused, false);

  // Start clean idle observation at wall time 100000 ms, advance to 105000 ms (5000 ms elapsed).
  session.entrySettle = false;
  session.game.playTimeMs = 0;
  session.game.timer2.elapsedMs = 0;

  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    extraScope: makeExtraScope(),
  });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    collSaveBusy: false,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 100000,
  });

  h.setNow(105000);
  h.sandbox.rop2FrameLastSample = 105000;
  h.sandbox.rop2GameSlice(5000);
  assert.equal(session.game.timer2.elapsedMs, 5000, 'chapter timer at 5000 ms elapsed');
  assert.equal(session.game.playTimeMs, 5000, 'playtime at 5000 ms');

  // Hide at rolled-back wall time 103000 ms (-2000 ms), then show at 104000 ms (idle pauses while hidden).
  h.setNow(103000);
  h.sandbox.rop2OnAppHide();
  assert.equal(session.game.timer2.paused, true, 'GameFrame_HideNotify pauses chapter timer');
  assert.equal(session.game.timer2.elapsedMs, 3000, 'APK chapter timer folds -2000 ms pre-hide delta -> 3000 ms');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 597000, 'APK chapter timer retains 597000 ms remaining');
  assert.equal(session.game.playTimeMs, 3000, 'APK playtime folds -2000 ms pre-hide delta -> 3000 ms');

  h.setNow(104000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(104000);

  assert.equal(session.game.timer2.paused, false, 'GameFrame_ShowNotify resumes chapter timer');
  assert.equal(session.game.timer2.elapsedMs, 3000, 'hidden interval 103000..104000 is not counted while paused');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 597000, '597000 ms remaining after resume');
  assert.equal(session.game.playTimeMs, 3000, 'hidden interval is not counted in idle playtime');

  // Monotonic increasing-clock control: hide at 105500 (+1500 ms from 104000), show at 110000 => 4500 ms elapsed, 595500 ms remaining.
  h.setNow(105500);
  h.sandbox.rop2OnAppHide();
  h.setNow(110000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(110000);
  assert.equal(session.game.timer2.elapsedMs, 4500, 'increasing-clock control banks +1500 ms pre-hide tail');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 595500);
  assert.equal(session.game.playTimeMs, 4500);
});
