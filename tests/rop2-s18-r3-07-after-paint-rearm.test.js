/** Pack-2 S18 round 3 — MyTimer_setTimerAfterPaint / MC_knlSetTimer re-arm.
 *
 *  Native ground truth (libroomofprey2.arm32; the committed test locates the
 *  binary through .analysis/rop2/native like the other pack-2 tests):
 *   - MyTimer_setTimerAfterPaint @0x68b64:
 *       0x68b6c  bl MC_knlCurrentTime   (after-paint cost sample)
 *       0x68b84  subs r0,r0,r6 / 0x68b88 sbc r1,r1,r7  (SIGNED 64-bit
 *                `now - frameStart`; no clamp on the elapsed value)
 *       0x68b8c-0x68b94  delay = period - elapsed
 *       0x68bc8/0x68bd0  only the DELAY is floored at 10 ms
 *       0x68bbc  bl CUSTOM_extSetTimer(timer@+0x18, delay)
 *   - CUSTOM_extSetTimer @0x23744 non-LG arm (0x23774-0x2377c) tail-calls
 *     MC_knlSetTimer @0x79b7c, which samples MIDASKernelManager::currentTime
 *     a SECOND time at 0x79bb4 and stores `sample + delay` at 0x79bd8.
 *
 *  The test executes the real src/app.js rop2FrameOwnerOnce (the production
 *  re-arm site) with a scripted Date.now sequence, so each native read is a
 *  distinct sample.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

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
const hx = (n) => `0x${n.toString(16).padStart(8, '0')}`;

function sliceFunctionBody(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) throw new Error(`missing function ${name} in src/app.js`);
  return src.slice(found.start, found.end);
}

const OWNER = sliceFunctionBody(APP_SRC, 'rop2FrameOwnerOnce');
const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };

/** Run one production re-arm. `samples` are the Date.now() reads the frame
 *  performs: callback-start (timerCB @0x68c68, if 2 samples passed defaults
 *  to frameStart), after-paint cost, timer-arm. */
async function rearm({ frameStart, period, samples }) {
  let read = 0;
  const allSamples = samples.length === 2 ? [frameStart, ...samples] : samples;
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Math, Number, Promise,
    Date: {
      now: () => {
        const value = allSamples[Math.min(read, allSamples.length - 1)];
        read += 1;
        return value;
      },
    },
    getRoP2FrameSliceMs: () => period,
    rop2GameSlice: () => true,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    renderer: { present: () => {} },
    canvas: { dataset: {} },
    rop2Host: { audio: { handle: () => {} }, title: { flushHostFrameTail: () => {} } },
    rop2: { session: null, frameSampleAt: 0 },
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: frameStart,
    rop2GameSlice,
  };
  function rop2GameSlice() { return true; }
  const fn = new Function('scope', `with (scope) {\n${OWNER}\nreturn rop2FrameOwnerOnce;\n}`);
  const ok = await fn(scope)(frameStart);
  await flush();
  return { ok, reads: read, due: scope.rop2FrameDue };
}

test('S18-R3-07 native words: signed 64-bit elapsed, only the delay floored at 10 ms', () => {
  // MyTimer_setTimerAfterPaint @0x68b64
  assert.equal(hx(u32(0x68b6c)), '0xeb0043fe', 'bl MC_knlCurrentTime @0x68b6c (cost sample)');
  assert.equal(hx(u32(0x68b84)), '0xe0500006', 'subs r0,r0,r6 @0x68b84 (signed elapsed low)');
  assert.equal(hx(u32(0x68b88)), '0xe0c11007', 'sbc r1,r1,r7 @0x68b88 (signed elapsed high)');
  assert.equal(hx(u32(0x68b90)), '0xe0566000', 'subs r6,r6,r0 @0x68b90 (period - elapsed)');
  assert.equal(hx(u32(0x68bc8)), '0xe356000a', 'cmp r6,#0xa @0x68bc8 (10 ms delay floor)');
  // MC_knlSetTimer @0x79b7c independently samples the clock before its store
  assert.equal(hx(u32(0x79bb4)), '0xeb001b96', 'bl MIDASKernelManager::currentTime @0x79bb4');
  assert.equal(hx(u32(0x79bd8)), '0xe1c480f0', 'strd r8,sb,[r4] @0x79bd8 (deadline = arm sample + delay)');
});

test('S18-R3-07: a clock rollback inside the frame keeps the old wall deadline (signed elapsed, no inner clamp)', async () => {
  // frameStart 100000, period 50, after-paint cost read 90000 (clock corrected
  // 10 s backwards during Process/Render), timer-arm read 90000:
  //   elapsed = 90000 - 100000 = -10000
  //   delay   = 50 - (-10000) = 10050 (only floored at 10)
  //   deadline = 90000 + 10050 = 100050 = frameStart + period
  const frame = await rearm({ frameStart: 100000, period: 50, samples: [90000, 90000] });
  assert.equal(frame.ok, true);
  assert.equal(frame.due, 100050,
    'the retained negative elapsed keeps the native deadline (a clamp would arm 90050)');
});

test('S18-R3-08: the re-armed deadline is anchored on a SECOND clock read (MC_knlSetTimer @0x79bb4)', async () => {
  // frameStart 1000, period 50, after-paint cost read 1040 (delay 10),
  // timer-arm read 1041: MC_knlSetTimer stores armRead + delay = 1051.
  // A single-sample port stores 1050 and only performs one read.
  const frame = await rearm({ frameStart: 1000, period: 50, samples: [1040, 1041] });
  assert.equal(frame.ok, true);
  assert.equal(frame.reads, 3, 'timerCB start sample + MyTimer cost sample + MC_knlSetTimer arm sample');
  assert.equal(frame.due, 1051,
    'the 1 ms between the cost read and the arm call stays in the new one-shot timer');
});
