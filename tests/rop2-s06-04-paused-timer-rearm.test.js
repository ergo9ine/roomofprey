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
