/** S06-V02: The first room frame after closing MENU (GameFrame_Process)
 *  resumes the chapter timer before playtime, installing chapter anchor
 *  at the first clock sample and playtime anchor at the second.
 *
 *  Native libroomofprey2.arm32:
 *   - GameMenu_Close @0x49940:
 *       0x4997c b GameFrame_SetElementFunc @0x432f4 (reinstalls GameFrame, does not resume clocks)
 *   - GameFrame_Process @0x458b4:
 *       0x458bc ldrb r3, [r0, #0x28] (chapter pause G+0x28)
 *       0x458c4 bne 0x45948 -> 0x4594c bl GameFrame_TimerPause(0)
 *       0x458c8 bl GameFrame_Get
 *       0x458cc ldrb r3, [r0, #0x38] (playtime pause G+0x38)
 *       0x458d4 bne 0x4593c -> 0x45940 bl GameFrame_PlaytimePause(0)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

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

test('S06-V02 native words: GameMenu_Close reinstalls GameFrame and GameFrame_Process resumes chapter timer before playtime', () => {
  // GameMenu_Close @0x49940 reinstalls GameFrame at 0x4997c
  assert.equal(branchTarget(BIN, 0x4997c), 0x432f4, 'b GameFrame_SetElementFunc @0x4997c');

  // GameFrame_Process @0x458b4 tests chapter pause first
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x458bc)), 0xe5d03028, 'ldrb r3, [r0, #0x28] (chapter pause)');
  assert.equal(branchTarget(BIN, 0x458c4), 0x45948, 'bne 0x45948 for chapter timer resume');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x45948)), 0xe3a00000, 'mov r0, #0 @0x45948');
  assert.equal(branchTarget(BIN, 0x4594c), 0x430c0, 'bl GameFrame_TimerPause @0x4594c');

  // Then tests playtime pause
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x458cc)), 0xe5d03038, 'ldrb r3, [r0, #0x38] (playtime pause)');
  assert.equal(branchTarget(BIN, 0x458d4), 0x4593c, 'bne 0x4593c for playtime resume');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4593c)), 0xe3a00000, 'mov r0, #0 @0x4593c');
  assert.equal(branchTarget(BIN, 0x45940), 0x42f98, 'bl GameFrame_PlaytimePause @0x45940');
});

test('S06-V02 production VM tick: first idle GameFrame tick resumes chapter timer then playtime', () => {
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

  const samples = [1010000, 1010007, 1010020];
  let sampleIdx = 0;
  session.setWallClockNow(() => {
    const val = samples[sampleIdx] ?? 1010020;
    sampleIdx += 1;
    return val;
  });

  session.tick(50);

  const anchors = session.lastClockAnchors();

  // Chapter timer should have received the FIRST sample (1010000)
  assert.equal(anchors.chapterAt, 1010000, 'chapter timer resumed at first clock sample 1010000');
  assert.equal(session.game.timer2.paused, false, 'chapter timer is unpaused');
  assert.equal(session.game.timer2.elapsedMs, 100000, 'chapter elapsedMs untouched across resume edge');

  // Playtime should have received the SECOND sample (1010007)
  assert.equal(anchors.playtimeAt, 1010007, 'playtime resumed at second clock sample 1010007');
  assert.equal(session.playTimePaused, false, 'playtime is unpaused');
  assert.equal(session.game.playTimeMs, 10000, 'playTimeMs untouched across resume edge');
});
