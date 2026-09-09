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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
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
