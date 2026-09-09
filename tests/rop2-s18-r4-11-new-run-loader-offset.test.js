/** S18-R4-11: First new-run clock charge excludes loader work before PlaytimeStart.
 *
 *  Native:
 *  - LoadFrame_Process @0x5b6f8:
 *      0x5b798 bl GameData_LoadGame @0x42298
 *      0x5b79c bl MenuFrame_ReleaseRes @0x63a94
 *      0x5b7a0 bl GameFrame_PlaytimeStart @0x43008
 *  - GameFrame_PlaytimeStart @0x43008:
 *      0x43014 bl MC_knlCurrentTime @0x79b6c
 *      0x43018 strd r0, r1, [r4, #0x30] (G+0x30 playtime running anchor)
 *    Preceding LoadGame and ReleaseRes work occurs before G+0x30 is stamped.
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

test('S18-R4-11 native words: LoadFrame_Process calls GameData_LoadGame before PlaytimeStart', () => {
  const elfPath = locatePack2Elf(ROOT);
  assert.ok(fs.existsSync(elfPath), `pack-2 ELF must exist at ${elfPath}`);
  const buf = fs.readFileSync(elfPath);

  // LoadFrame_Process @0x5b6f8:
  assert.equal(branchTarget(buf, 0x5b798), 0x42298, 'bl GameData_LoadGame @0x5b798');
  assert.equal(branchTarget(buf, 0x5b79c), 0x63a94, 'bl MenuFrame_ReleaseRes @0x5b79c');
  assert.equal(branchTarget(buf, 0x5b7a0), 0x43008, 'bl GameFrame_PlaytimeStart @0x5b7a0');

  // GameFrame_PlaytimeStart @0x43008:
  assert.equal(branchTarget(buf, 0x43014), 0x79b6c, 'bl MC_knlCurrentTime @0x43014 in PlaytimeStart');
  // strd r0, r1, [r4, #0x30] @0x43018 (stores into G+0x30)
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x43018)), 0xe1c403f0, 'strd r0, r1, [r4, #0x30] @0x43018');
});

test('S18-R4-11 host production route: startRoP2Run new carries pre-PlaytimeStart loader offset into first frame', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.playTimePaused = false;
  session.game.playTimeMs = 0;

  let currentClock = 10020;
  const mockDate = { now: () => currentClock };

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2GameStarted: false,
    rop2StartInFlight: false,
    rop2Host: {
      audio: { handle() {} },
      title: { unmount() {}, mount() {} },
      saves: {
        beginNewGame: () => {
          // Simulates 20 ms of loader work (LoadGame, saving map-0 auto-save)
          currentClock = 10020;
        },
      },
    },
    rop2ReleaseRunInterpreter: () => {},
    rop2ResetMenuResourcePhases: () => {},
    rop2Menu: {},
    preloadRoP2MenuArt: () => {},
    beginRoP2Opening: async () => {},
    rop2: {
      session,
      pack2: { scenario: { firstSceneId: 0 } },
      playtimePaused: false,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      // Admission timestamp of the title frame, as published on the
      // initialized rop2 host state by rop2FrameOwnerOnce (S21-UNREL-6: no
      // typeof guard around a free rop2FrameLastSample binding).
      frameSampleAt: 10000,
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
  };

  const startSrc = extractFunction(APP_SRC, 'startRoP2Run');
  const runner = new Function('scope', `with (scope) {\n${startSrc}\nreturn startRoP2Run;\n}`)(scope);

  await runner('new');

  // Verify that notePlaytimeMidFrameOffset recorded the 20 ms loader offset (10020 - 10000)
  assert.equal(session._playtimeMidFrameOffsetMs, 20, 'session recorded 20 ms loader offset before PlaytimeStart');

  // Simulate enterMap / resetTransient occurring during scene entry:
  session.resetTransient();
  assert.equal(session._playtimeMidFrameOffsetMs, 20, 'resetTransient preserves _playtimeMidFrameOffsetMs');

  // Now the first gameplay frame arrives at now = 10100 (elapsed = 10100 - 10000 = 100 ms):
  session.tick(100, () => 0, { deferPoll: true });

  // Playtime must accrue 100 - 20 = 80 ms, matching native execution:
  assert.equal(session.game.playTimeMs, 80, 'first gameplay frame accrues 80 ms (excluding 20 ms loader work)');
});
