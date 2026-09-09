/** S18-R4-04: Backward wall-clock correction during a hidden event decreases elapsed time
 *
 *  Native libroomofprey2.arm32:
 *   - MIDASKernelManager::currentTime @0x80a14:
 *       0x80a20 bl ftime
 *       0x80a24..0x80a3c returns seconds*1000 + millitm (wall time, not monotonic)
 *   - EventMgr_drawSTimer @0x3d484:
 *       0x3d798 / 0x3d7c8 bl MC_knlCurrentTime
 *       0x3d7b4 subs r6, r6, r2 / 0x3d7b8 sbc r7, r7, r3 (signed subtract now - anchor)
 *   - GameFrame_getCurRemainTime @0x43058:
 *       0x43094 bl MC_knlCurrentTime
 *       0x430a4 subs r2, r2, r4 / 0x430a8 sbc r3, r3, r5 / 0x430ac subs r2, r2, r0 (signed subtract)
 *   - GameFrame_PlaytimePause @0x42f98:
 *       0x42fd4 bl MC_knlCurrentTime
 *       0x42fe8..0x42ff8 signed delta now - anchor folded into _lPlayTime
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { APP_SRC } from './helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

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

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);

test('S18-R4-04 native words: guest currentTime uses ftime; drawSTimer, getCurRemainTime, PlaytimePause use signed subtraction', () => {
  // EventMgr_drawSTimer @0x3d484
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x3d7b4)), 0xe0566002, 'subs r6, r6, r2 @0x3d7b4');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x3d7b8)), 0xe0c77003, 'sbc r7, r7, r3 @0x3d7b8');

  // GameFrame_getCurRemainTime @0x43058
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430a4)), 0xe0522004, 'subs r2, r2, r4 @0x430a4');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430a8)), 0xe0c33005, 'sbc r3, r3, r5 @0x430a8');

  // GameFrame_PlaytimePause @0x42f98
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x42fe8)), 0xe0522006, 'subs r2, r2, r6 @0x42fe8');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x42fec)), 0xe0c33007, 'sbc r3, r3, r7 @0x42fec');
});

test('S18-R4-04 VM clocks: negative deltaMs decreases choice, chapter, and playtime elapsed counters', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  // Playtime accepts negative delta
  session.game.playTimeMs = 5000;
  session.accruePlayTime(-1000);
  assert.equal(session.game.playTimeMs, 4000, 'playtime decreased by 1000 ms');

  // Chapter timer accepts negative delta
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 5000,
    paused: false,
    loaded: true,
  };
  session.accrueChapterTime(-1000);
  assert.equal(session.game.timer2.elapsedMs, 4000, 'chapter elapsed decreased by 1000 ms');

  // Timed choice accepts negative delta
  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 5000,
    timerPaused: false,
    displaySeconds: 10,
    closePhase: 0,
    options: [],
  };
  session.advanceSelectClock(-1000, { commit: false });
  assert.equal(session.select.timerElapsedMs, 4000, 'choice elapsed decreased by 1000 ms');
  assert.equal(session.select.displaySeconds, 11, 'displaySeconds increased to 11 seconds (15 - 4)');
});

test('S18-R4-04 host production hide/show route: backward wall-clock rollback during hidden event reduces elapsed time', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 5000,
    timerPaused: false,
    displaySeconds: 10,
    closePhase: 0,
    options: [],
  };
  session.game.playTimeMs = 5000;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 5000,
    paused: false,
    loaded: true,
  };

  const h = createRealRoP2HostContext({ src: APP_SRC, session });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 5000,
    selectClockSampleAt: 5000,
    chapterClockSampleAt: 5000,
  });
  h.sandbox.rop2EventHiddenAt = 10000;
  h.sandbox.rop2AppHidden = true;
  h.sandbox.Date = { now: () => 9000 };

  // System time rollback occurs: show at wall clock 9000 (after hide at 10000).
  // Native parity P2L9-NAT-01: the ShowNotify body runs in the first resumed
  // host frame, not in the visibility handler.
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(9000);

  // Choice timer accrued negative gap -1000 ms: elapsed is 4000 ms, displaySeconds is 11
  assert.equal(session.select.timerElapsedMs, 4000, 'choice elapsed rolled back to 4000 ms');
  assert.equal(session.select.displaySeconds, 11, 'choice displays 11 seconds remaining');

  // Chapter timer accrued negative gap -1000 ms: elapsed is 4000 ms
  assert.equal(session.game.timer2.elapsedMs, 4000, 'chapter elapsed rolled back to 4000 ms');

  // Playtime accrued negative gap -1000 ms: playtime is 4000 ms
  assert.equal(session.game.playTimeMs, 4000, 'playtime rolled back to 4000 ms');
});
