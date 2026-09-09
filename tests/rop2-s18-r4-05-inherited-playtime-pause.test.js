/** S18-R4-05: Process-lifetime playtime pause byte preserved through New Game loader.
 *
 *  Native:
 *  - GameFrame_KeyProc @0x44d3c:
 *      0x44ed0 bl GameFrame_PlaytimePause(1) @0x42f98 (menu sets G+0x38 = 1)
 *  - LoadFrame_Process @0x5b6f8:
 *      0x5b798 bl GameData_LoadGame(1) @0x42298 (does not clear G+0x38)
 *      0x5b79c bl MenuFrame_ReleaseRes @0x63a94 (does not clear G+0x38)
 *      0x5b7a0 bl GameFrame_PlaytimeStart @0x43008 (stamps G+0x30 anchor only; keeps G+0x38 = 1)
 *  - EventMgr_Render @0x3fb08 / GameFrame_Process @0x458c8:
 *      0x3fb30 ldrb r3, [r0, #0x38]
 *      0x3fb38 bne @0x3fccc -> 0x3fcd0 bl GameFrame_PlaytimePause(0)
 *    Resumes at its own sample after the room has loaded.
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
    const base = phoff + i * phentsize;
    if (buf.readUInt32LE(base) !== 1) continue;
    const pOffset = buf.readUInt32LE(base + 4);
    const pVaddr = buf.readUInt32LE(base + 8);
    const pFilesz = buf.readUInt32LE(base + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) {
      return pOffset + (va - pVaddr);
    }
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

test('S18-R4-05 native words: GameFrame_KeyProc pauses playtime, EventMgr_Render unpauses when G+0x38 is set', () => {
  const elfPath = locatePack2Elf(ROOT);
  assert.ok(fs.existsSync(elfPath), `pack-2 ELF must exist at ${elfPath}`);
  const buf = fs.readFileSync(elfPath);

  // GameFrame_KeyProc @0x44d3c:
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x44ecc)), 0xe3a00001, 'mov r0, #1 @0x44ecc');
  assert.equal(branchTarget(buf, 0x44ed0), 0x42f98, 'bl GameFrame_PlaytimePause(1) @0x44ed0');

  // EventMgr_Render @0x3fb08:
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3fb30)), 0xe5d03038, 'ldrb r3, [r0, #0x38] @0x3fb30');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3fb34)), 0xe3530000, 'cmp r3, #0 @0x3fb34');
  assert.equal(branchTarget(buf, 0x3fb38), 0x3fccc, 'bne @0x3fccc when paused');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3fccc)), 0xe3a00000, 'mov r0, #0 @0x3fccc');
  assert.equal(branchTarget(buf, 0x3fcd0), 0x42f98, 'bl GameFrame_PlaytimePause(0) @0x3fcd0');
});

test('S18-R4-05 host production route: inherited pause byte is preserved across release/new/load', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  let currentClock = 10000;
  const mockDate = { now: () => currentClock };
  session.setWallClockNow(() => currentClock);

  // Inherited pause from previous in-process game menu
  session.playTimePaused = true;
  session.game.playTimeMs = 0;

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2GameStarted: false,
    rop2StartInFlight: false,
    rop2Host: {
      audio: { handle() {} },
      title: { unmount() {}, mount() {} },
      saves: {
        beginNewGame: () => {},
      },
    },
    rop2ResetMenuResourcePhases: () => {},
    rop2Menu: {},
    preloadRoP2MenuArt: () => {},
    rop2FrameLastSample: 0,
    rop2VmFn: (name) => session[name],
    rop2: {
      session,
      pack2: { scenario: { firstSceneId: 0 } },
      playtimePaused: true,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      enterScene: () => {
        // enterScene runs enterMap which calls resetTransient
        session.resetTransient();
      },
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
  };

  const releaseSrc = extractFunction(APP_SRC, 'rop2ReleaseRunInterpreter');
  const startSrc = extractFunction(APP_SRC, 'startRoP2Run');

  const runner = new Function('scope', `with (scope) {
    ${releaseSrc};
    ${startSrc};
    return { release: rop2ReleaseRunInterpreter, start: startRoP2Run };
  }`)(scope);

  // 1. Release run interpreter (title return)
  runner.release();
  assert.equal(session.playTimePaused, true, 'rop2ReleaseRunInterpreter preserves session.playTimePaused');

  // 2. PlaytimeStart at 10000
  currentClock = 10000;
  // 20 ms of loadRes/asset loading occurs before first room frame:
  scope.beginRoP2Opening = async () => {
    scope.rop2.enterScene();
    assert.equal(session.playTimePaused, true, 'resetTransient preserves session.playTimePaused');
    currentClock = 10020; // 20 ms after PlaytimeStart
    // First EventMgr_Render / tick(0) runs at 10020:
    session.tick(0, () => 0, { deferPoll: true });
    if (scope.rop2.playtimePaused && !session.playTimePaused) {
      scope.rop2.playtimePaused = false;
      scope.rop2.gameplayResumeAt = session._lastCallClockAnchors.playtimeAt || currentClock;
    }
  };

  await runner.start('new');

  assert.equal(session.playTimePaused, false, 'session.playTimePaused resumed on first room frame');
  assert.equal(session._lastCallClockAnchors.playtimeAt, 10020, 'playtime anchor set to 10020 at first room frame');

  // 3. Later frame at 10100 (80 ms after room frame resume at 10020):
  currentClock = 10100;
  session.tick(80, () => 0, { deferPoll: true });

  // Must bank 80 ms, NOT 100 ms (excluding 20 ms loadRes time):
  assert.equal(session.game.playTimeMs, 80, 'new run banks 80 ms, excluding 20 ms loadRes time');
});
