/** RoP4 graphics metrics: [graphics+0x20]/[graphics+0x24] are DEVICE-QUERIED.
 *
 * VERDICT (stated first): BOTH cells are DEVICE-QUERIED, not constants.
 * Chain, every hop pinned by instruction word + address:
 *
 *   GameImpl::getGraphics @0x97c1c returns the shared SDKGraphics instance
 *     (`ldr r0,[r3,#0x38] @0x97c30`; installed via GameImpl::setGraphics
 *     @0x97ed4 = `b @0x76fc4` into SDKUtils::setGraphics,
 *     `str r4,[r3,#0x158] @0x76fd4`).
 *   SDKGraphics::init @0x6e878 (sole caller SDKCanvas::paint, `bl @0x6e878`
 *     @0x61d48) writes graphics+0x20/+0x24 TWICE on the fresh-image path:
 *     first from the live framebuffer (`str r1,[r4,#0x20] @0x6e908`,
 *     `str r3,[r4,#0x24] @0x6e910`, sourced from
 *     `bl MC::grpGetScreenFrameBuffer @0x6e8fc`), then OVERWRITES both from
 *     the SDK singleton (`str r3,[r4,#0x20] @0x6e954`,
 *     `str r2,[r4,#0x24] @0x6e95c`, sourced from
 *     `bl SDK::GetInstance @0x6e934` + `ldr r3,[r2] @0x6e944` /
 *     `ldr r2,[r2,#4] @0x6e958`).
 *   The SDK singleton dims are copied from the same framebuffer by
 *     SDKCanvas::refreshDeviceInfo @0x61dd4 (`str r1,[r2] @0x61df8`,
 *     `str r1,[r2,#4] @0x61e04`, via `bl @0xd75a4 @0x61de8`).
 *   The framebuffer (kernel+0x4e0, via `addeq r0,r0,#0x4e0 @0xd75bc`) has ONE
 *     writer image-wide: MIDASKernelManager::setWIPIDisplayInfo @0xdf7b4
 *     (`str r0,[r4,#0x4e0] @0xdf81c`, `str r2,[r4,#0x4e4] @0xdf824`),
 *     which stores its reloaded JNI int args (saved @0xdf7c0/@0xdf7cc,
 *     reloaded @0xdf7f8/@0xdf7fc — pure register/stack copies, NO
 *     immediates anywhere on the path).
 *   Its sole caller is the JNI entry
 *     Java_co_kr_eamobile_CletEntry_nativeInitDisplay @0xdbf34
 *     (`bl @0xdf7b4 @0xdbf84`, args r1=[sp,#0x48], r2=[sp,#0x4c]):
 *     width/height cross from Java at runtime. That is the definition of
 *     device-queried.
 *
 * Consequence: the InitVar formula stays PARAMETRIC (S+6 = W-40, S+8 = H).
 * No pixel is pinned here; the projection test below uses HYPOTHETICAL
 * inputs and pins only the arithmetic, never a device fact.
 *
 * Owns: this file + tests/fixtures/rop4-graphics-metrics/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey4.arm32. No image is opened.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graphics-metrics', 'metrics.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  assert.ok((word & 0x0f000000) === 0x0b000000, `word @${at.toString(16)} is not a BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const w = (hexAddr) => guestW32(parseInt(hexAddr, 16));

test('rop4 graphics metrics: getGraphics returns [Game+0x38] (SDKGraphics)', () => {
  for (const [a, word] of Object.entries(FIX.getGraphics.words)) {
    assert.equal(w(a), parseInt(word, 16), `word @${a}`);
  }
  assert.equal(w('0x97c30'), 0xe5930038, 'ldr r0,[r3,#0x38] @0x97c30');
  assert.equal(w('0x97ed4'), 0xeaff7c3a, 'GameImpl::setGraphics b @0x76fc4');
  assert.equal(w('0x76fd4'), 0xe5834158, 'str r4,[r3,#0x158] @0x76fd4');
});

test('rop4 graphics metrics: init writes +0x20/+0x24 twice (fb, then SDK copy)', () => {
  assert.equal(guestBranchTarget(0x6e8fc), 0xd75a4, 'bl @0x6e8fc -> grpGetScreenFrameBuffer');
  assert.equal(w('0x6e908'), 0xe5841020, 'str r1,[r4,#0x20] @0x6e908 (first)');
  assert.equal(w('0x6e910'), 0xe5843024, 'str r3,[r4,#0x24] @0x6e910 (first)');
  assert.equal(guestBranchTarget(0x6e934), 0x61548, 'bl @0x6e934 -> SDK::GetInstance');
  assert.equal(w('0x6e944'), 0xe5923000, 'ldr r3,[r2] @0x6e944 (SDK.w)');
  assert.equal(w('0x6e958'), 0xe5922004, 'ldr r2,[r2,#4] @0x6e958 (SDK.h)');
  assert.equal(w('0x6e954'), 0xe5843020, 'str r3,[r4,#0x20] @0x6e954 (FINAL)');
  assert.equal(w('0x6e95c'), 0xe5842024, 'str r2,[r4,#0x24] @0x6e95c (FINAL)');
});

test('rop4 graphics metrics: SDK dims are copied from the framebuffer', () => {
  assert.equal(guestBranchTarget(0x61de8), 0xd75a4, 'bl @0x61de8 -> grpGetScreenFrameBuffer');
  assert.equal(w('0x61df8'), 0xe5821000, 'str r1,[r2] @0x61df8 (SDK.w := fb.w)');
  assert.equal(w('0x61e04'), 0xe5821004, 'str r1,[r2,#4] @0x61e04 (SDK.h := fb.h)');
  assert.equal(w('0xd75bc'), 0x02800e4e, 'addeq r0,r0,#0x4e0 @0xd75bc (fb = kernel+0x4e0)');
});

test('rop4 graphics metrics: sole fb writer stores JNI args (no immediates)', () => {
  assert.equal(w('0xdf7c0'), 0xe5802500, 'str r2,[r0,#0x500] @0xdf7c0 (save JNI h)');
  assert.equal(w('0xdf7cc'), 0xe58014fc, 'str r1,[r0,#0x4fc] @0xdf7cc (save JNI w)');
  assert.equal(w('0xdf7f8'), 0xe5942500, 'ldr r2,[r4,#0x500] @0xdf7f8 (reload h)');
  assert.equal(w('0xdf7fc'), 0xe59404fc, 'ldr r0,[r4,#0x4fc] @0xdf7fc (reload w)');
  assert.equal(w('0xdf81c'), 0xe58404e0, 'str r0,[r4,#0x4e0] @0xdf81c (fb.w := JNI w)');
  assert.equal(w('0xdf824'), 0xe58424e4, 'str r2,[r4,#0x4e4] @0xdf824 (fb.h := JNI h)');
  assert.equal(guestBranchTarget(0xdbf84), 0xdf7b4, 'bl @0xdbf84 -> setWIPIDisplayInfo');
  assert.equal(w('0xdbf7c'), 0xe59d1048, 'ldr r1,[sp,#0x48] @0xdbf7c (JNI w arg)');
  assert.equal(w('0xdbf80'), 0xe59d204c, 'ldr r2,[sp,#0x4c] @0xdbf80 (JNI h arg)');
});

test('rop4 graphics metrics: verdict is DEVICE-QUERIED for both cells', () => {
  assert.equal(FIX.verdict['+0x20'], 'DEVICE-QUERIED');
  assert.equal(FIX.verdict['+0x24'], 'DEVICE-QUERIED');
});

// Projection math ONLY: hypothetical inputs, pins arithmetic — never a device fact.
function projectOrigins(W, H) {
  const S6 = W - 40; // sub r1,r1,#0x28 @0xa7a60
  const S8 = H;      // strh r0,[r7,#8] @0xa7a48
  const cx = S6 >> 1;
  return {
    // ops 104/105: x = cx-0x3f; y = S8+bias+31*sl, bias -88 (op104) / -57 (op105)
    // ops 106/107: x = cx-C[sl]; y = 61+31*sl, C = [0x3b,0x36,0x39]
    op104: [0, 1, 2].map((sl) => ({ x: cx - 0x3f, y: S8 - 88 + 31 * sl })),
    op105: [0, 1].map((sl) => ({ x: cx - 0x3f, y: S8 - 57 + 31 * sl })),
    op106: [0x3b, 0x36, 0x39].map((C, sl) => ({ x: cx - C, y: 61 + 31 * sl })),
  };
}

test('rop4 graphics metrics: parametric projection lands on a 400x240 canvas IF fed live', () => {
  const p = projectOrigins(400, 240); // HYPOTHETICAL: port canvas, not a device read
  assert.deepEqual(p.op104[0], { x: 117, y: 152 });
  assert.deepEqual(p.op104[2], { x: 117, y: 214 });
  assert.deepEqual(p.op105[1], { x: 117, y: 214 });
  assert.deepEqual(p.op106[0], { x: 121, y: 61 });
  assert.deepEqual(p.op106[2], { x: 123, y: 123 });
  for (const bars of Object.values(p)) {
    for (const b of bars) {
      assert.ok(b.x >= 0 && b.x < 400 && b.y >= 0 && b.y < 240,
        `bar origin (${b.x},${b.y}) on 400x240 under live-feed hypothesis`);
    }
  }
});
