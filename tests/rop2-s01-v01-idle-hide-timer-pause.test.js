/** S01-V01: Idle app-hide folds the chapter timer at the earlier playtime sample.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_HideNotify @0x43158:
 *       0x4315c bl SM_StopSound @0x714f4
 *       0x43160 mov r0, #1
 *       0x43164 bl GameFrame_PlaytimePause @0x42f98
 *       0x43168 mov r0, #1
 *       0x43170 b  GameFrame_TimerPause @0x430c0
 *   - GameFrame_PlaytimePause @0x42f98:
 *       0x42fd4 bl MC_knlCurrentTime @0x79b6c
 *       0x42fe4-0x42ff8 folds now - anchor into _lPlayTime
 *   - GameFrame_TimerPause @0x430c0:
 *       0x43104 bl MC_knlCurrentTime @0x79b6c
 *       0x43108-0x4311c folds now - anchor into timer2 (gameFrame+0x20)
 *   - MC_knlCurrentTime @0x79b6c -> MIDASKernelManager::currentTime @0x80a14:
 *       0x80a20 bl ftime PLT @0x1d89c
 *     Two successive clock calls can cross a millisecond boundary.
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
  // 0xeb000000 bl imm24 or 0xea000000 b imm24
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

test('S01-V01 native words: GameFrame_HideNotify calls GameFrame_PlaytimePause then GameFrame_TimerPause, each sampling MC_knlCurrentTime', () => {
  // GameFrame_HideNotify @0x43158
  assert.equal(branchTarget(BIN, 0x4315c), 0x714f4, 'bl SM_StopSound @0x4315c');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x43160)), 0xe3a00001, 'mov r0, #1 @0x43160');
  assert.equal(branchTarget(BIN, 0x43164), 0x42f98, 'bl GameFrame_PlaytimePause @0x43164');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x43168)), 0xe3a00001, 'mov r0, #1 @0x43168');
  assert.equal(branchTarget(BIN, 0x43170), 0x430c0, 'b GameFrame_TimerPause @0x43170');

  // GameFrame_PlaytimePause @0x42f98 calls MC_knlCurrentTime @0x42fd4
  assert.equal(branchTarget(BIN, 0x42fd4), 0x79b6c, 'bl MC_knlCurrentTime @0x42fd4 in GameFrame_PlaytimePause');

  // GameFrame_TimerPause @0x430c0 calls MC_knlCurrentTime @0x43104
  assert.equal(branchTarget(BIN, 0x43104), 0x79b6c, 'bl MC_knlCurrentTime @0x43104 in GameFrame_TimerPause');

  // MC_knlCurrentTime tail-branch to currentTime @0x80a14
  assert.equal(branchTarget(BIN, 0x79b78), 0x80a14, 'b MIDASKernelManager::currentTime @0x79b78');
});

test('S01-V01 host production route: idle app-hide folds chapter timer at fresh clock sample after playtime fold', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.game.playTimeMs = 0;
  session.game.timer2 = {
    limitMs: 1200000,
    elapsedMs: 0,
    paused: false,
    loaded: true,
    tickAlarmMinutes: 8,
    tickAlarmEventId: 17,
  };

  const samples = [100123, 100124, 100124, 100124];
  let sampleIdx = 0;
  const mockDate = {
    now: () => {
      const val = samples[sampleIdx] ?? 100124;
      sampleIdx += 1;
      return val;
    },
  };

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: false,
    rop2HostBoundary: null,
    rop2Host: { title: { hideNotify() {} }, audio: { suspend() {} } },
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2OptOverlay: null,
    rop2EventHiddenAt: null,
    rop2MiniHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    canvas: { dataset: {} },
    rop2: {
      session,
      gameplayResumeAt: 100000,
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
    Date: mockDate,
    Math,
    Boolean,
  };

  const hideSrc = extractFunction(APP_SRC, 'rop2OnAppHide');
  const onHide = new Function(...Object.keys(scope), `${hideSrc}; return rop2OnAppHide;`)(...Object.values(scope));

  onHide();

  // Playtime folded at sample 1 (100123 - 100000 = 123 ms)
  assert.equal(session.game.playTimeMs, 123, 'playtime folded at first sample (123 ms)');

  // Chapter timer folded at sample 2 (100124 - 100000 = 124 ms)
  assert.equal(session.game.timer2.elapsedMs, 124, 'chapter timer folded at successive sample (124 ms)');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');
  assert.equal(scope.rop2.playtimePaused, true, 'playtimePaused is true');
});
