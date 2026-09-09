/** Pack-4 native-parity pins - the sprite players the frames draw with:
 *  SpriteMgr::SP_DrawSprite_Res @0xca404 / SP_DrawMirrorSprite @0xca464 ->
 *  SP_DrawSpriteEff @0xc9f2c over definitions loaded by SP_LoadSpriteRes @0xcb094.
 *  Golden vectors: tests/fixtures/rop4-parity-ui/sprite-vectors.json
 *  (tools/rop-audit/rop4-ui-sprites-cpu.py runs the shipped routines under Unicorn). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { Gfx } from '../src/render/rop4/uigfx.js';
import { spDrawEff, spriteResource } from '../src/render/rop4/uisprite.js';
import { ROOT, loadDef, imageHandle } from './helpers/rop4-ui-assets.js';

const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => ELF.readUInt32LE(va);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'sprite-vectors.json'), 'utf8'));

test('native instruction words behind SP_DrawSpriteEff (symbol + address)', () => {
  assert.equal(u32(0xc9f44), 0xe3530000, 'cmp r3,#0 (merger null -> return) @0xc9f44');
  assert.equal(u32(0xc9f6c), 0xba00008f, 'blt (sub < 0 -> return) @0xc9f6c');
  assert.equal(u32(0xc9ffc), 0xe35b087f, 'cmp fp,#0x7f0000 (blank part) @0xc9ffc');
  assert.equal(u32(0xca048), 0x12688000, 'rsbne r8,r8,#0 (flip negates the x extent) @0xca048');
  assert.equal(u32(0xca0fc), 0xe3520064, 'cmp r2,#0x64 (percent X == 100 skips the parity shift) @0xca0fc');
  assert.equal(u32(0xca138), 0x02488001, 'subeq r8,r8,#1 (odd scaled width) @0xca138');
  assert.equal(u32(0xca2cc), 0x02488001, 'subeq r8,r8,#1 (odd image width, flipped plain part) @0xca2cc');
  assert.equal(u32(0xca194), 0xebff514e, 'bl GrpMgr::DrawEffect @0xca194 (extended part)');
  assert.equal(u32(0xca348), 0xebff5116, 'bl GrpMgr::DrawImage @0xca348 (plain part)');
  assert.equal(u32(0xca310), 0xebff5109, 'bl GrpMgr::DrawImageMirror @0xca310 (mirrored plain part)');
  assert.equal(u32(0xca294), 0xebff510e, 'bl GrpMgr::DrawEffect @0xca294 (override path)');
  // SP_LoadSpriteRes @0xcb094: single relative image -> container id = imgId itself
  assert.equal(u32(0xcb0f4), 0xe3530001, 'cmp r3,#1 @0xcb0f4');
  assert.equal(u32(0xcb10c), 0x01a03008, 'moveq r3,r8 (container = imgId when relImgCount == 1) @0xcb10c');
  assert.equal(u32(0xcb110), 0x10833007, 'addne r3,r3,r7 (rel[i] + imgId otherwise) @0xcb110');
});

const KIND = { region: 'r', region2: 'r2', rot: 'rot', rot2: 'rot2' };
const leafArgs = (op) => ((op.op === 'region' || op.op === 'rot')
  ? [op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor]
  : [op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor]);

test('every SP_DrawSprite_Res / SP_DrawMirrorSprite vector reproduces the native draw calls', () => {
  const bad = [];
  const res = new Map();
  const resOf = (c) => {
    const k = `${c.def}/${c.img}`;
    if (!res.has(k)) res.set(k, spriteResource(loadDef(c.def), c.img));
    return res.get(k);
  };
  for (const [i, c] of V.cases.entries()) {
    const r = resOf(c);
    const g = new Gfx();
    const ref = { value: c.frame };
    spDrawEff(g, r.def, (child, idx) => imageHandle(r.containers[child], idx), c.action, c.sub, ref, c.x, c.y, c.sA, c.sB, c.flip);
    const got = g.ops.map((op) => ({ k: KIND[op.op], a: leafArgs(op), alpha: op.alpha, mode: op.mode,
      cont: r.containers.indexOf(op.rec), child: op.child }));
    const want = c.ops.map((op) => ({ k: op.k, a: op.a, alpha: op.alpha, mode: op.mode, cont: op.cont, child: op.child }));
    try {
      assert.deepEqual(got, want);
      const fr = ref.value >= 0x80 ? ref.value - 0x100 : ref.value;
      assert.equal(fr, c.frameAfter, 'frame byte written back');
    } catch (e) { bad.push(`${i} ${c.fn} def ${c.def} a${c.action}.${c.sub} f${c.frame} flip=${c.flip}: ${String(e.message).slice(0, 400)}`); }
  }
  assert.deepEqual(bad.slice(0, 4), []);
  assert.ok(V.cases.length >= 4000);
});

test('vectors exercise plain, extended, scaled, mirrored, flipped and override parts', () => {
  const seen = new Set();
  for (const c of V.cases) {
    if (c.flip) seen.add('flip');
    if (c.sA !== -1 || c.sB !== -1) seen.add('override');
    for (const op of c.ops) seen.add(op.k);
  }
  for (const k of ['flip', 'override', 'r', 'r2']) assert.ok(seen.has(k), k);
  // spriteResource: the single-image rule
  const r = spriteResource(loadDef(2198), 2197);
  assert.deepEqual(r.containers, ['df2197_0']);
});
