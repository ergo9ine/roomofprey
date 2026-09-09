/** Pack-4 native-parity pins - the GrpMgr image wrappers every UI frame draws through
 *  (DrawImage / DrawImageMirror / DrawImageClip / DrawEffect / DrawEffectClip ->
 *  DrawImageRotateClip / DrawImageRotateExClip -> SDKGraphics::drawRegion /
 *  drawRegionRoatate). Golden vectors: tests/fixtures/rop4-parity-ui/effect-vectors.json
 *  (tools/rop-audit/rop4-ui-effects-cpu.py runs the SHIPPED wrappers under Unicorn and
 *  records the leaf calls + the [g+0x19] / [g+0x1a] bytes). src/render/rop4/uigfx.js
 *  must reproduce every leaf call. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Gfx, calcAnchorR, effectTransform } from '../src/render/rop4/uigfx.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => ELF.readUInt32LE(va); // text segment: file offset == vaddr
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'effect-vectors.json'), 'utf8'));

test('native instruction words behind the wrappers (symbol + address)', () => {
  assert.equal(u32(0x9e7a8), 0xeaff38dc, 'GrpMgr::DrawImage @0x9e7a8 = b SDKGraphics::drawImage(…,int) @0x6cb20');
  assert.equal(u32(0x9e750), 0xeaff38d7, 'GrpMgr::DrawImageMirror @0x9e73c tail-calls SDKGraphics::drawImage @0x6cab4');
  assert.equal(u32(0x9e730), 0xebffffc1, 'GrpMgr::DrawEffect @0x9e6d4 bl DrawEffectClip @0x9e63c');
  assert.equal(u32(0x9e67c), 0x1a00000d, 'DrawEffectClip @0x9e63c: (p1,p2) != (100,100) -> Ex @0x9e6b8');
  assert.equal(u32(0x9e6d0), 0xeaffff06, 'DrawEffectClip @0x9e6d0 b DrawImageRotateExClip @0x9e2f0');
  assert.equal(u32(0x9e6b4), 0xeaffff78, 'DrawEffectClip @0x9e6b4 b DrawImageRotateClip @0x9e49c');
  assert.equal(u32(0x9e550), 0xebfff355, 'DrawImageRotateClip @0x9e550 bl CalcAnchorR @0x9b2ac');
  assert.equal(u32(0x9e3a0), 0xebfff3c1, 'DrawImageRotateExClip @0x9e3a0 bl CalcAnchorR @0x9b2ac');
  assert.equal(u32(0x9e62c), 0xebff1950, 'DrawImageRotateClip @0x9e62c bl SDKGraphics::drawRegionRoatate @0x64b74');
  assert.equal(u32(0x9e430), 0xebff1746, 'DrawImageRotateExClip @0x9e430 bl SDKGraphics::drawRegion(…,int,int) @0x64150');
  assert.equal(u32(0x9e5c0), 0xe3a03012, 'DrawImageRotateClip @0x9e5c0 mov r3,#0x12 (centre anchor)');
  assert.equal(u32(0x9e594), 0xe5c47019, 'strb r7,[r4,#0x19] (alpha) @0x9e594');
  assert.equal(u32(0x9e598), 0xe5c4801a, 'strb r8,[r4,#0x1a] (blend mode) @0x9e598');
  assert.equal(u32(0x9e5e0), 0xe3e03000, 'mvn r3,#0 @0x9e5e0: alpha restored to 0xff after the draw');
  // CalcAnchorR @0x9b2ac: angle 180 / 270 / 90 arms
  assert.equal(u32(0x9b2b8), 0xe35c00b4, 'cmp ip,#0xb4 (180) @0x9b2b8');
  assert.equal(u32(0x9b2c8), 0xe15c0005, 'cmp ip,r5 (270) @0x9b2c8');
  assert.equal(u32(0x9b2d0), 0xe35c005a, 'cmp ip,#0x5a (90) @0x9b2d0');
  // the {0, 2, 1, 3} transform table DrawImageRotateClip indexes (word at .got-relative lr+4)
  assert.equal(ELF.readUInt32LE(0xe6c4c + 4), 0x03010200, 'rotate table bytes 00 02 01 03');
});

const IMG = (c) => ({ rec: `df${c.img[0]}_0`, child: c.img[1], w: c.img[2], h: c.img[3] });

function replay(c) {
  const g = new Gfx();
  const img = IMG(c);
  const a = c.args;
  switch (c.fn) {
    case 'DrawEffectClip': g.drawEffectClip(img, a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], a[12]); break;
    case 'DrawEffect': g.drawEffect(img, a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8]); break;
    case 'DrawImage': g.drawImage(img, a[0], a[1], a[2]); break;
    case 'DrawImageMirror': g.drawImageMirror(img, a[0], a[1], a[2], a[3]); break;
    case 'DrawImageClip': g.drawImageClip(img, a[0], a[1], a[2], a[3], a[4], a[5], a[6]); break;
    default: throw new Error(c.fn);
  }
  return g;
}

function leafArgs(op) {
  if (op.op === 'region' || op.op === 'rot') return [op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor];
  return [op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor];
}
const KIND = { region: 'r', region2: 'r2', rot: 'rot', rot2: 'rot2' };

test('every wrapper vector reproduces the native leaf calls (1400 calls)', () => {
  const bad = [];
  for (const [i, c] of V.cases.entries()) {
    let g;
    try { g = replay(c); } catch (e) { bad.push(`${i} ${c.fn}: ${e.message}`); continue; }
    const got = g.ops.map((op) => ({ k: KIND[op.op], a: leafArgs(op), alpha: op.alpha, mode: op.mode }));
    const want = c.ops.map((op) => ({ k: op.k, a: op.a, alpha: op.alpha, mode: op.mode }));
    try {
      assert.deepEqual(got, want);
      assert.deepEqual([g.alpha, g.mode], c.after);
    } catch { bad.push(`${i} ${c.fn} ${JSON.stringify(c.args)}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); }
  }
  assert.deepEqual(bad.slice(0, 6), []);
  assert.ok(V.cases.length >= 1400);
});

test('vectors cover every leaf kind and every quarter angle', () => {
  const kinds = new Set(); const angles = new Set();
  for (const c of V.cases) {
    for (const op of c.ops) kinds.add(op.k);
    if (c.fn === 'DrawEffectClip') angles.add(c.args[11]);
  }
  assert.deepEqual([...kinds].sort(), ['r', 'r2', 'rot', 'rot2']);
  for (const a of [0, 90, 180, 270, 45, 360]) assert.ok(angles.has(a), `angle ${a}`);
});

test('CalcAnchorR / effectTransform spot checks (hand-derived from @0x9b2ac / @0x9e554)', () => {
  assert.deepEqual(calcAnchorR(100, 100, 20, 10, 0x12, 0), [100, 100]);
  assert.deepEqual(calcAnchorR(100, 100, 20, 10, 4 | 0x20, 0), [90, 95]);
  assert.deepEqual(calcAnchorR(100, 100, 20, 10, 1 | 8, 0), [110, 105]);
  assert.deepEqual(calcAnchorR(100, 100, 20, 10, 4 | 0x20, 180), [110, 105]);
  assert.equal(effectTransform(0, 180), 3);
  assert.equal(effectTransform(1, 270), 2);
  assert.equal(effectTransform(2, 0), 2);
  assert.throws(() => effectTransform(4, 180), /rotate table/);
});
