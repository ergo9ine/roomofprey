/** S24-R4-01 (ORIGINAL-BUG): a key pressed and released between world ticks
 *  is discarded, exactly as the APK does.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_KeyPressed @0x43430 accepts a press only while
 *     _iKeyCode == -9999 (0x43460 cmp / 0x43464 beq); it stores the key at
 *     0x43478 and the press time at 0x43484, never running the action.
 *   - GameFrame_KeyReleased @0x45068 clears _lMouseCTime @0x450a8 and stores
 *     -9999 into _iKeyCode on BOTH cursor arms (@0x450cc and @0x450e8).
 *   - GameFrame_KeyProc @0x44d3c returns immediately when the word still
 *     holds -9999 (@0x44d5c cmp / 0x44d60 beq @0x44d84).
 *  onHandleEvent @0x2e654..0x2e670 dispatches key-down/up separately, with no
 *  GameFrame_Process between them, so a short tap between world ticks leaves
 *  nothing for the next KeyProc. The port reproduces this; the test pins it so
 *  a later "fix" cannot silently diverge from the APK.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  ROP2_GF_DEFERRED_KEYS,
  ROP2_NOKEY,
  createRoP2KeyLatch,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyReleased,
  rop2GameFrameKeyProcTail,
} from '../src/ui/rop2/keylatch.js';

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

const ELF_PATH = locatePack2Elf(ROOT);

test('P2-S24-R4-01 native words: KeyReleased overwrites _iKeyCode before KeyProc can act', () => {
  if (!fs.existsSync(ELF_PATH)) return; // ordinary checkout without the staged APK
  const buf = fs.readFileSync(ELF_PATH);
  // GameFrame_KeyPressed @0x43430, empty-latch gate and the two stores.
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x43460)), 0xe1520003, 'cmp r2, r3 @0x43460');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x43478)), 0xe5856000, 'str r6, [r5] @0x43478');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x43484)), 0xe1c300f0, 'strd r0, r1, [r3] @0x43484');
  // GameFrame_KeyReleased @0x45068: both cursor arms store the -9999 sentinel.
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x450cc)), 0xe5823000, 'str r3, [r2] @0x450cc');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x450e8)), 0xe5823000, 'str r3, [r2] @0x450e8');
  // GameFrame_KeyProc @0x44d3c: the sentinel arm returns before the table.
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x44d58)), 0xe5962000, 'ldr r2, [r6] @0x44d58');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x44d5c)), 0xe1520003, 'cmp r2, r3 @0x44d5c');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x44d60)), 0x0a000007, 'beq 0x44d84 @0x44d60');
});

test('P2-S24-R4-01 production latch: a tap released before KeyProc leaves no action', () => {
  const latch = createRoP2KeyLatch();
  assert.equal(ROP2_GF_DEFERRED_KEYS.has(0x30), true, "'0' is a deferred GameFrame key");
  assert.equal(rop2GameFrameKeyPressed(latch, 0x30, 100, 100), true, 'the empty latch accepts the press');
  assert.equal(latch.code, 0x30, 'the key waits in _iKeyCode');
  assert.equal(rop2GameFrameKeyGate(latch), true, 'the next KeyProc would admit it');
  // KeyReleased arrives between world ticks: GameFrame_KeyReleased @0x450cc.
  rop2GameFrameKeyReleased(latch);
  assert.equal(latch.code, ROP2_NOKEY, 'release overwrites the pending key with -9999');
  assert.equal(rop2GameFrameKeyGate(latch), false, 'the next KeyProc sees the empty sentinel');
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared', 'nothing was spent');

  // Control: a press that survives to the next KeyProc is still admitted.
  const held = createRoP2KeyLatch();
  assert.equal(rop2GameFrameKeyPressed(held, 0x30, 200, 200), true);
  assert.equal(rop2GameFrameKeyGate(held), true);
  assert.equal(rop2GameFrameKeyProcTail(held), 'cleared', 'the admitted one-shot is spent');
});
