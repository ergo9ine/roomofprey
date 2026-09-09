/** S12-R4-03: Hiding a notebook opened by touch over a timed choice discards its outstanding timer correction.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_drawSelect @0x3d8fc:
 *    The entered choice Render continues after its touch callback changes ownership:
 *    0x3dc54-0x3dc58 resumes STimer, then 0x3db2c calls drawSTimer.
 *  - EventMgr_drawSTimer @0x3d484:
 *    0x3d77c-0x3d7e0 computes remaining time from limit + stored start - accumulated - current time,
 *    with two current-time samples (0x3d798 and 0x3d7c8). It never changes the stored start/accumulator
 *    during a draw.
 *  - MainFrame_GameHideNotifySM @0x5c01c:
 *    The notebook hide callback tests _bInGame and only calls SM_StopSound at 0x5c038;
 *    the show callback 0x5bfe8 only calls SM_PlayBg. Neither changes STimer.
 *
 * Port fix:
 *  - vm-rop2.js advanceSelectClock({ commit: false }):
 *    Consume _selectMidFrameOffsetMs and _selectRenderPrechargedMs when advancing choice clock during notebook dwell.
 *  - app.js rop2OnAppHide():
 *    Clear precharges after menu accruals rather than before, so fractional pre-hide dwell consumes outstanding correction credits.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { APP_SRC, extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeSession() {
  return new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
}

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

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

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
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}

const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
const branchTarget = (va) => {
  const insn = u32(va);
  const op = (insn >>> 24) & 0x0e;
  assert.ok(op === 0x0a, `expected B or BL at 0x${va.toString(16)}`);
  let imm24 = insn & 0x00ffffff;
  if (imm24 & 0x00800000) imm24 -= 0x01000000;
  return (va + 8 + (imm24 << 2)) >>> 0;
};

test('S12-R4-03: ELF pins EventMgr_drawSelect resume and MainFrame_GameHideNotifySM sound-only hide', { skip: !BIN && 'guest binary not staged' }, () => {
  // EventMgr_drawSelect @0x3d8fc sets r0=0 at 0x3dc54 and calls EventMgr_STimerPause(0) @0x3dc58 to resume
  assert.equal(u32(0x3dc54), 0xe3a00000, '0x3dc54: mov r0, #0');
  assert.equal(branchTarget(0x3dc58), 0x3a25c, '0x3dc58: bl EventMgr_STimerPause');
  // and calls EventMgr_drawSTimer @0x3db2c
  assert.equal(branchTarget(0x3db2c), 0x3d484, '0x3db2c: bl EventMgr_drawSTimer');

  // EventMgr_drawSTimer @0x3d484 samples MC_knlCurrentTime @0x3d798 and @0x3d7c8
  assert.equal(branchTarget(0x3d798), 0x79b6c, '0x3d798: bl MC_knlCurrentTime');
  assert.equal(branchTarget(0x3d7c8), 0x79b6c, '0x3d7c8: bl MC_knlCurrentTime');

  // MainFrame_GameHideNotifySM @0x5c01c calls SM_StopSound @0x5c038 (0x714f4 is SM_StopSound)
  assert.equal(branchTarget(0x5c038), 0x714f4, '0x5c038: b SM_StopSound');
});

test('S12-R4-03: advanceSelectClock commit:false consumes mid-frame offset and render precharge', () => {
  const session = makeSession();
  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 12887,
    timerPaused: false,
    displaySeconds: 2,
    closePhase: 0,
  };
  session.noteSelectMidFrameOffset(8);
  session._selectRenderPrechargedMs = 2;

  // Advance clock by 10ms during notebook dwell (commit: false, consumePrecharge: true)
  session.advanceSelectClock(10, { commit: false, consumePrecharge: true });

  // 8ms offset is skipped, 2ms precharge is consumed -> net delta added to timerElapsedMs is 0ms
  assert.equal(session._selectMidFrameOffsetMs, 0, 'mid-frame offset consumed');
  assert.equal(session._selectRenderPrechargedMs, 0, 'render precharge consumed');
  assert.equal(session.select.timerElapsedMs, 12887, 'timerElapsedMs retains 12887 without phantom +10ms charge');
  assert.equal(session.select.displaySeconds, 2);

  // Subsequent advance of 40ms adds full 40ms since corrections are now settled
  session.advanceSelectClock(40, { commit: false, consumePrecharge: true });
  assert.equal(session.select.timerElapsedMs, 12927, 'subsequent advance adds full delta');
});

test('S12-R4-03: host rop2OnAppHide preserves precharge credits across fractional menu accrual', () => {
  const session = makeSession();
  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 12887,
    timerPaused: false,
    displaySeconds: 2,
    closePhase: 0,
  };
  session.noteSelectMidFrameOffset(8);
  session._selectRenderPrechargedMs = 2;

  let currentNow = 100050;
  const rop2 = {
    session,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100050,
    selectClockSampleAt: 100050,
    chapterClockSampleAt: 0,
  };

  const sandbox = {
    performance: { now: () => currentNow },
    Date: { now: () => currentNow },
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { dataset: {} },
    rop2HostBoundary: { flush: () => {} },
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2GameSlice: () => true,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2OptOverlay: null,
    renderer: {},
    rop2WorldSaveStep: 0,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => true },
    rop2MenuInheritsPlaytime: () => true,
    rop2VmFn: (name) => {
      if (name === 'accruePlayTime') return function accruePlayTime() {};
      if (name === 'accrueChapterTime') return function accrueChapterTime() {};
      if (name === 'pauseGameTimer') return function pauseGameTimer() {};
      return () => {};
    },
    rop2Host: { title: {} },
    getRoP2FrameSliceMs: () => 50,
    rop2,
  };

  vm.createContext(sandbox);

  const fnAccrue = extractFunction(APP_SRC, 'rop2AccrueInheritedMenuPlaytime');
  const fnHide = extractFunction(APP_SRC, 'rop2OnAppHide');
  vm.runInContext(`${fnAccrue}\n\n${fnHide}`, sandbox);

  // Advance time by 10ms and trigger app hide at 100060
  currentNow = 100060;
  sandbox.rop2OnAppHide();

  // rop2OnAppHide must accrue 10ms into inherited menu playtime:
  // With corrections preserved, 8ms offset + 2ms precharge are consumed, leaving timerElapsedMs at 12887
  // (At base, clearHostClockPrecharges wiped corrections first, causing timerElapsedMs to jump to 12897)
  assert.equal(session.select.timerElapsedMs, 12887, 'timerElapsedMs retains 12887 after hide');
  assert.equal(session._selectMidFrameOffsetMs, 0);
  assert.equal(session._selectRenderPrechargedMs, 0);
});

test('S12-R4-03: end-to-end trace with hide retains 1003ms remaining and display 1 without timeout', async () => {
  const session = makeSession();
  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 12885,
    timerPaused: false,
    displaySeconds: 2,
    closePhase: 0,
    options: ['1', '2'],
    cursor: 0,
  };

  // Retiring choice render at frame 100000:
  // Resume at 100008, samples at 100009/100010
  // renderExtra2 = 10, offset = 8 -> precharge = 2ms, baseElapsed = 12885 + 2 = 12887
  session.setWallClockNow(() => currentNow);
  session.noteSelectMidFrameOffset(8);
  session._selectRenderPrechargedMs = 2;
  session.select.timerElapsedMs = 12887;

  let currentNow = 100050;
  const rop2 = {
    session,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100050,
    selectClockSampleAt: 100050,
    chapterClockSampleAt: 0,
  };

  const sandbox = {
    performance: { now: () => currentNow },
    Date: { now: () => currentNow },
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { dataset: {} },
    rop2HostBoundary: { flush: () => {} },
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2GameSlice: () => true,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2OptOverlay: null,
    renderer: {},
    rop2WorldSaveStep: 0,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => true },
    rop2MenuInheritsPlaytime: () => true,
    rop2VmFn: (name) => {
      if (name === 'accruePlayTime') return function accruePlayTime() {};
      if (name === 'accrueChapterTime') return function accrueChapterTime() {};
      if (name === 'pauseGameTimer') return function pauseGameTimer() {};
      return () => {};
    },
    rop2Host: { title: {} },
    getRoP2FrameSliceMs: () => 50,
    rop2,
  };

  vm.createContext(sandbox);
  const fnAccrue = extractFunction(APP_SRC, 'rop2AccrueInheritedMenuPlaytime');
  const fnHide = extractFunction(APP_SRC, 'rop2OnAppHide');
  const fnShow = extractFunction(APP_SRC, 'rop2OnAppShow');
  const fnDone = extractFunction(APP_SRC, 'rop2ResumeInputFrameDone');
  const fnFrame = extractFunction(APP_SRC, 'rop2FrameOwnerOnce');
  vm.runInContext(`${fnAccrue}\n\n${fnHide}\n\n${fnShow}\n\n${fnDone}\n\n${fnFrame}`, sandbox);

  // Hide at 100060 (10ms into frame 100050)
  currentNow = 100060;
  sandbox.rop2OnAppHide();
  assert.equal(session.select.timerElapsedMs, 12887, 'precharge/offset consumed on hide accrual');

  // Show at 101060: P2L9-NAT-01 accrues the 1000ms hidden wall gap on the first resumed host frame
  currentNow = 101060;
  sandbox.rop2OnAppShow();
  await sandbox.rop2FrameOwnerOnce(currentNow);
  assert.equal(session.select.timerElapsedMs, 12887 + 1000); // 13887

  // Next frame callback at 101100 (40ms elapsed since show)
  currentNow = 101100;
  sandbox.rop2AccrueInheritedMenuPlaytime(40);
  assert.equal(session.select.timerElapsedMs, 13887 + 40); // 13927

  // Return to choice at frame 101120:
  // Post-show frame head at 101100 (50ms delta since show/menu tick at 101050).
  // Return render at 101120 has sample 101120 (renderExtra = 20ms).
  // Total wall time from resume (100008 to 100060: 52ms; 101060 to 101120: 60ms; total 1112ms).
  // 12885 + 1112 = 13997ms elapsed. Remaining = 15000 - 13997 = 1003ms.
  // 1003ms > 0 -> displaySeconds = 1, timeout NOT expired.
  currentNow = 101120;
  session.advanceSelectClock(50, { commit: true, frameHeadAt: 101100, renderMs: 20 });
  assert.equal(session.select.timerElapsedMs, 13997, 'concrete trace elapsed matches native 13997ms');
  assert.equal(session.select.displaySeconds, 1, 'remaining 1003ms displays 1 second');
  assert.equal(session.wait, 'select', 'choice has not timed out');
  assert.equal(session.select.closePhase, 0, 'closePhase remains 0');
});
