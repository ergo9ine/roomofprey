/** S18-R4-06: The frame callback independently samples its start timestamp.
 *
 *  Native:
 *  - MIDASKernelManager::timerLoop @0x80a48:
 *      0x80a6c bl MIDASKernelManager::currentTime @0x80a14 (admission timestamp)
 *      0x80ab0 unsets timer, 0x80ac4 queues, 0x80b48 dispatches callback.
 *  - timerCB @0x68c60:
 *      0x68c68 bl MC_knlCurrentTime @0x79b6c (independent callback-start sample)
 *      0x68c7c strd r0, r1, [r3] (stores into _mTimer[0])
 *  - MyTimer_setTimerAfterPaint @0x68b64:
 *      0x68b6c bl MC_knlCurrentTime @0x79b6c (after-paint sample)
 *      0x68b80 ldrd r6, r7, [r3] (loads _mTimer[0] callback-start sample)
 *      0x68b84 subs r0, r0, r6 / 0x68b88 sbc r1, r1, r7 (cost = afterPaint - callbackStart)
 *      0x68b90 subs r6, r6, r0 (delay = period - cost)
 *      0x68bc8 cmp r6, #10 (delay floored at 10 ms)
 *  - MC_knlSetTimer @0x79b7c:
 *      0x79bb4 bl MIDASKernelManager::currentTime @0x80a14 (arm sample)
 *      0x79bd8 strd r8, sb, [r4] (deadline = armSample + delay)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
    const pType = buf.readUInt32LE(base);
    if (pType !== 1) continue;
    const pVaddr = buf.readUInt32LE(base + 8);
    const pFilesz = buf.readUInt32LE(base + 16);
    const pOffset = buf.readUInt32LE(base + 4);
    if (va >= pVaddr && va < pVaddr + pFilesz) {
      return pOffset + (va - pVaddr);
    }
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

test('S18-R4-06 native instructions: timerCB samples currentTime independently of timerLoop admission', () => {
  const elfPath = locatePack2Elf(ROOT);
  assert.ok(fs.existsSync(elfPath), `pack-2 ELF must exist at ${elfPath}`);
  const buf = fs.readFileSync(elfPath);

  // timerLoop @0x80a6c: bl MIDASKernelManager::currentTime @0x80a14
  const loopBl = buf.readUInt32LE(vaOff(buf, 0x80a6c));
  assert.equal('0x' + loopBl.toString(16), '0xebffffe8', 'bl currentTime @0x80a6c in timerLoop');

  // timerCB @0x68c68: bl MC_knlCurrentTime @0x79b6c
  const cbBl = buf.readUInt32LE(vaOff(buf, 0x68c68));
  assert.equal('0x' + cbBl.toString(16), '0xeb0043bf', 'bl MC_knlCurrentTime @0x68c68 in timerCB');

  // timerCB @0x68c7c: strd r0, r1, [r3] (store into _mTimer[0])
  const cbStrd = buf.readUInt32LE(vaOff(buf, 0x68c7c));
  assert.equal('0x' + cbStrd.toString(16), '0xe1c300f0', 'strd r0, r1, [r3] @0x68c7c in timerCB');

  // MyTimer_setTimerAfterPaint:
  // 0x68b6c bl MC_knlCurrentTime
  const costBl = buf.readUInt32LE(vaOff(buf, 0x68b6c));
  assert.equal('0x' + costBl.toString(16), '0xeb0043fe', 'bl MC_knlCurrentTime @0x68b6c in MyTimer_setTimerAfterPaint');

  // 0x68b80 ldrd r6, r7, [r3] (loads _mTimer[0] callback-start sample)
  const costLdrd = buf.readUInt32LE(vaOff(buf, 0x68b80));
  assert.equal('0x' + costLdrd.toString(16), '0xe1c360d0', 'ldrd r6, r7, [r3] @0x68b80');

  // 0x68b84 subs r0, r0, r6 (cost = afterPaint - callbackStart)
  const costSubs = buf.readUInt32LE(vaOff(buf, 0x68b84));
  assert.equal('0x' + costSubs.toString(16), '0xe0500006', 'subs r0, r0, r6 @0x68b84');
});

test('S18-R4-06: rop2FrameOwnerOnce samples Date.now() at callback entry for frameStart', async () => {
  const ownerSrc = extractFunction(APP_SRC, 'rop2FrameOwnerOnce');
  assert.ok(ownerSrc, 'rop2FrameOwnerOnce must be extracted from src/app.js');

  const nowReads = [];
  const samples = [10001, 10020, 10021];
  let sampleIndex = 0;

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Math,
    Number,
    Promise,
    Date: {
      now: () => {
        const val = samples[sampleIndex++];
        nowReads.push(val);
        return val;
      },
    },
    getRoP2FrameSliceMs: () => 50,
    rop2GameSlice: () => true,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    renderer: { present: () => {} },
    canvas: { dataset: {} },
    rop2Host: { audio: { handle: () => {} }, title: { flushHostFrameTail: () => {} } },
    rop2: { session: null, frameSampleAt: 0 },
    rop2FrameBusy: false,
    rop2FrameDue: 10000,
    rop2FrameLastSample: 9950,
    rop2AppHidden: false,
  };

  const fn = new Function('scope', `with (scope) {\n${ownerSrc}\nreturn rop2FrameOwnerOnce;\n}`);
  const admissionTime = 10000;
  const admitted = await fn(scope)(admissionTime);

  assert.equal(admitted, true, 'frame must be admitted at nowMs=10000 for due=10000');
  assert.equal(nowReads.length, 3, 'Date.now() must be read 3 times: frameStart, afterPaint, armAt');
  assert.equal(nowReads[0], 10001, 'first Date.now() read must be callback frameStart');
  assert.equal(nowReads[1], 10020, 'second Date.now() read must be afterPaint cost sample');
  assert.equal(nowReads[2], 10021, 'third Date.now() read must be timer-arm sample');

  // Delay calculation: Math.max(10, period - (after - frameStart))
  // = Math.max(10, 50 - (10020 - 10001)) = 50 - 19 = 31 ms.
  // rop2FrameDue = armAt + delayMs = 10021 + 31 = 10052 ms.
  // (At base, frameStart reused admissionTime 10000, yielding delay 30 and due 10051).
  assert.equal(scope.rop2FrameDue, 10052, 'next deadline must be 10052 ms reflecting independent frameStart');
});
