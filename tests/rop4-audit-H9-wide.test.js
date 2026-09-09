/** RoP4 audit H9 — the V2-WIDE placement rule, per arm, with the real words.
 *
 *  CLAIM (full derivation + every cite in `.analysis/rop4/audit/H9-wide.md`):
 *  the pack-4 engine CENTRES every wide sprite part on its post-scale,
 *  post-transpose footprint — the same rule 9ec8e93 landed for packs 2/3 —
 *  and the port paints wide parts through `src/render/rop4/wide-anchor.js`
 *  (`rop4WideBox`/`rop4WideFootprint`). The anchor-9 family (room bg, popup
 *  kind-3, timer digits) pre-shifts through `GrpMgr::CalcAnchorR @0x9b2ac`
 *  and lands TOP-LEFT; those placements must NOT pass through the rule.
 *
 *  Pins below are words of `.analysis/rop4/native/libroomofprey4.arm32`
 *  (file offsets == vaddrs for code; data words read at vaddr - 0x1000).
 *  HARD RULE honored: no image is ever opened — ids, dims, words, counts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_WIDE_ANCHOR, ROP4_TL_ANCHOR_PRE,
  rop4WideBox, rop4WideFootprint, rop4ScaledExtent,
} from '../src/render/rop4/wide-anchor.js';
import { compositeEffectSprite } from '../src/render/rop4/effect-sprites.js';
import { compositePopupIcon } from '../src/render/rop4/itempopup.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const CODE_END = 981412; // PT_LOAD[0] filesz (data seg: fileoff = vaddr - 0x1000)

const w32 = (addr) => BIN.readUInt32LE(addr);
const d32 = (vaddr) => BIN.readUInt32LE(vaddr - 0x1000); // data segment
function branchTarget(at) {
  const word = w32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* ---------------- 1. dispatch arm: DrawEffectClip @0x9e63c ---------------- */

test('H9: DrawEffectClip dispatches 100/100 to RotateClip and everything else to RotateExClip', () => {
  assert.equal(w32(0x9e658), 0xe3540064, '@0x9e658 cmp r4,#0x64 (scale W == 100)');
  assert.equal(w32(0x9e65c), 0x035c0064, '@0x9e65c cmpeq ip,#0x64 (scale H == 100)');
  assert.equal(branchTarget(0x9e6b4), 0x9e49c, '@0x9e6b4 b GrpMgr::DrawImageRotateClip @0x9e49c');
  assert.equal(branchTarget(0x9e6d0), 0x9e2f0, '@0x9e6d0 b GrpMgr::DrawImageRotateExClip @0x9e2f0');
  // DrawEffect @0x9e6d4 feeds the leaf-centring pair from the IMAGE struct:
  assert.equal(w32(0x9e6dc), 0xe5916004, '@0x9e6dc ldr r6,[r1,#4] (img HEIGHT)');
  assert.equal(w32(0x9e6e8), 0xe58d6004, '@0x9e6e8 str r6,[sp,#4] (a3 = the h centre-divisor)');
  assert.equal(w32(0x9e6fc), 0xe5917000, '@0x9e6fc ldr r7,[r1] (img WIDTH)');
  assert.equal(w32(0x9e714), 0xe58d7000, '@0x9e714 str r7,[sp] (a2 = the w centre-divisor)');
});

/* ---------------- 2. plain/blend/180/gray arm @100/100: drawRegion @0x682a4 ---------------- */

test('H9: RotateClip FORCES anchor 0x12 and the plain leaf centres (x-=W>>1 @0x6835c, y-=H>>1 @0x68368)', () => {
  // Anchor bake + virtual leaf call (slot 0 of _ZTV11SDKGraphics @0xf0fd0+8):
  assert.equal(w32(0x9e5c0), 0xe3a03012, '@0x9e5c0 mov r3,#0x12');
  assert.equal(w32(0x9e5c4), 0xe58d3014, '@0x9e5c4 str r3,[sp,#0x14] (leaf anchor arg = 0x12)');
  assert.equal(w32(0x9e5dc), 0xe59cf000, '@0x9e5dc ldr pc,[ip] (vtable slot 0)');
  assert.equal(d32(0xf0fd8), 0x682a4, '_ZTV11SDKGraphics+8 slot0 = SDKGraphics::drawRegion @0x682a4');
  // Leaf-centring words (anchor loaded @0x682e8, bit tests + asr#1 subtracts):
  assert.equal(w32(0x682e8), 0xe59d20bc, '@0x682e8 ldr r2,[sp,#0xbc] (anchor arg)');
  assert.equal(w32(0x6834c), 0xe3120002, '@0x6834c tst r2,#2');
  assert.equal(w32(0x6835c), 0x1043a0ca, '@0x6835c subne sl,r3,sl,asr #1 (x -= W>>1)');
  assert.equal(w32(0x68364), 0xe3120010, '@0x68364 tst r2,#0x10');
  assert.equal(w32(0x68368), 0x104110c9, '@0x68368 subne r1,r1,sb,asr #1 (y -= H>>1)');
  // 180 reaches THIS leaf too with a flip MODE byte read from the GOT block:
  assert.equal(w32(0x9e570), 0x059d101c, '@0x9e570 ldreq r1,[sp,#0x1c] (mode idx, angle==180/270 arm)');
});

/* ---------------- 3. 90/270 arm: drawRegionRoatate @0x64b74 (transposed) ---------------- */

test('H9: the rotate arm bakes 0x12 and centres the TRANSPOSED footprint (crossed @0x64c28/@0x64c34)', () => {
  assert.equal(w32(0x9e618), 0xe3a0c012, '@0x9e618 mov ip,#0x12');
  assert.equal(w32(0x9e628), 0xe58dc014, '@0x9e628 str ip,[sp,#0x14]');
  assert.equal(w32(0x9e62c), 0xebff1950, '@0x9e62c bl SDKGraphics::drawRegionRoatate @0x64b74');
  assert.equal(branchTarget(0x9e62c), 0x64b74, 'bl target is the rotate leaf');
  assert.equal(w32(0x64bb8), 0xe59d20b4, '@0x64bb8 ldr r2,[sp,#0xb4] (anchor arg)');
  assert.equal(w32(0x64c1c), 0xe3120002, '@0x64c1c tst r2,#2');
  assert.equal(w32(0x64c28), 0x104070c7, '@0x64c28 subne r7,r0,r7,asr #1 (x -= A3>>1 — transposed)');
  assert.equal(w32(0x64c30), 0xe3120010, '@0x64c30 tst r2,#0x10');
  assert.equal(w32(0x64c34), 0x104130c3, '@0x64c34 subne r3,r1,r3,asr #1 (y -= A2>>1 — transposed)');
});

/* ---------------- 4. scaled arm: DrawImageRotateExClip @0x9e2f0 ---------------- */

test('H9: the scaled twins bake 0x12; drawRegion @0x64150 centres the SCALED dst box', () => {
  assert.equal(w32(0x9e3a0), 0xebfff3c1, '@0x9e3a0 bl GrpMgr::CalcAnchorR @0x9b2ac (caller-anchor pre-shift)');
  assert.equal(branchTarget(0x9e3a0), 0x9b2ac, 'CalcAnchorR from the ExClip');
  assert.equal(w32(0x9e428), 0xe3a0c012, '@0x9e428 mov ip,#0x12');
  assert.equal(w32(0x9e42c), 0xe58dc01c, '@0x9e42c str ip,[sp,#0x1c] (10-int leaf anchor slot)');
  assert.equal(branchTarget(0x9e430), 0x64150, '@0x9e430 bl drawRegion(scaled) @0x64150');
  assert.equal(w32(0x9e484), 0xe3a0c012, '@0x9e484 mov ip,#0x12 (rotate twin)');
  assert.equal(w32(0x9e488), 0xe58dc01c, '@0x9e488 str ip,[sp,#0x1c]');
  assert.equal(branchTarget(0x9e48c), 0x6368c, '@0x9e48c bl drawRegionRoatate(scaled) @0x6368c');
  // dst = img*scale/100 (mul + the /100 magic), then centring:
  assert.equal(w32(0x641b8), 0xe007079b, '@0x641b8 mul r7,fp,r7 (img-extent x scale)');
  assert.equal(w32(0x641bc), 0xe000009c, '@0x641bc mul r0,ip,r0 (twin)');
  assert.equal(w32(0x64318), 0xe31e0002, '@0x64318 tst lr,#2');
  assert.equal(w32(0x64328), 0x104000c7, '@0x64328 subne r0,r0,r7,asr #1 (x -= dstW>>1)');
  assert.equal(w32(0x64330), 0xe3120010, '@0x64330 tst r2,#0x10');
  assert.equal(w32(0x64344), 0xe59d2058, '@0x64344 ldr r2,[sp,#0x58] (dstH pair feeds y -= dstH>>1)');
});

/* ---------------- 5. the sprite join + the 0x12-harding callers ---------------- */

test('H9: SP_DrawSpriteEff @0xc9f2c adds the def extents and hard-codes anchor 0x12', () => {
  assert.equal(w32(0xca144), 0xe59da094, '@0xca144 ldr sl,[sp,#0x94] (X0)');
  assert.equal(w32(0xca150), 0xe08a2842, '@0xca150 add r2,sl,r2,asr #16 (X = X0 + s16 extentX)');
  assert.equal(w32(0xca158), 0xe59d0098, '@0xca158 ldr r0,[sp,#0x98] (Y0)');
  assert.equal(w32(0xca170), 0xe0803843, '@0xca170 add r3,r0,r3,asr #16 (Y = Y0 + s16 extentY)');
  assert.equal(w32(0xca17c), 0xe3a0c012, '@0xca17c mov ip,#0x12 (anchor, HARD)');
  assert.equal(w32(0xca190), 0xe58dc018, '@0xca190 str ip,[sp,#0x18]');
  assert.equal(branchTarget(0xca194), 0x9e6d4, '@0xca194 bl GrpMgr::DrawEffect @0x9e6d4');
  // The extents are the def frame cells read via the s16 leaf @0xd2818:
  assert.equal(branchTarget(0xca02c), 0xd2818, '@0xca02c bl s16 leaf (extentX, frame +2)');
  assert.equal(branchTarget(0xca03c), 0xd2818, '@0xca03c bl s16 leaf (extentY, frame +4)');
  // The room-object sites bake it twice (both DrawObject arms):
  assert.equal(w32(0xbbf24), 0xe3a0c012, '@0xbbf24 mov ip,#0x12 (kind-2 arm)');
  assert.equal(w32(0xbbf34), 0xe58dc014, '@0xbbf34 str ip,[sp,#0x14]');
  assert.equal(branchTarget(0xbbf38), 0xca4bc, '@0xbbf38 bl SP_DrawSprite @0xca4bc');
  assert.equal(w32(0xbbf60), 0xe3a0c012, '@0xbbf60 mov ip,#0x12 (kind-1 arm)');
  assert.equal(w32(0xbbf74), 0xe58dc014, '@0xbbf74 str ip,[sp,#0x14]');
  assert.equal(branchTarget(0xbbf78), 0xca4bc, '@0xbbf78 bl SP_DrawSprite @0xca4bc');
  // op75 icons + popup kind-1 carry 0x12 straight into the same chain:
  assert.equal(w32(0x800a0), 0xe3a0c012, '@0x800a0 mov ip,#0x12 (DrawIconImg)');
  assert.equal(w32(0x800b4), 0xe58dc018, '@0x800b4 str ip,[sp,#0x18]');
  assert.equal(branchTarget(0x800b8), 0x9e6d4, '@0x800b8 bl DrawEffect @0x9e6d4');
  assert.equal(w32(0x95658), 0xe3a0c012, '@0x95658 mov ip,#0x12 (collect popup KIND-1)');
  assert.equal(w32(0x9565c), 0xe58dc028, '@0x9565c str ip,[sp,#0x28]');
  assert.equal(branchTarget(0x95694), 0x9e63c, '@0x95694 bl DrawEffectClip @0x9e63c');
});

/* ---------------- 6. the anchor-9 family: TOP-LEFT by design ---------------- */

test('H9: anchor 9 pre-shifts through CalcAnchorR (x+=W>>1 @0x9b3ec, y+=H>>1 @0x9b3a8) and cancels the leaf', () => {
  // The pre-shift arms (angle 0):
  assert.equal(w32(0x9b3ec), 0xe590c000, '@0x9b3ec ldr ip,[r0] (anchor-1 arm)');
  assert.equal(w32(0x9b3f0), 0xe08c20c2, '@0x9b3f0 add r2,ip,r2,asr #1 (x += W>>1)');
  assert.equal(w32(0x9b3f4), 0xe5802000, '@0x9b3f4 str r2,[r0]');
  assert.equal(w32(0x9b3a8), 0xe5912000, '@0x9b3a8 ldr r2,[r1] (anchor-8 arm)');
  assert.equal(w32(0x9b3ac), 0xe08230c3, '@0x9b3ac add r3,r2,r3,asr #1 (y += H>>1)');
  // The three site bakes:
  assert.equal(w32(0xa943c), 0xe3a0e009, '@0xa943c mov lr,#9 (Map::DrawMapImg — the ROOM BG)');
  assert.equal(w32(0xa9444), 0xe58de028, '@0xa9444 str lr,[sp,#0x28]');
  assert.equal(branchTarget(0xa9450), 0x9e63c, '@0xa9450 bl DrawEffectClip @0x9e63c');
  assert.equal(w32(0x95ba4), 0xe3a0c009, '@0x95ba4 mov ip,#9 (popup KIND-3)');
  assert.equal(w32(0x95ba8), 0xe58dc028, '@0x95ba8 str ip,[sp,#0x28]');
  assert.equal(branchTarget(0x95bc4), 0x9e63c, '@0x95bc4 bl DrawEffectClip @0x9e63c');
  assert.equal(w32(0x9257c), 0xe3a0e009, '@0x9257c mov lr,#9 (GameData::DrawTimer digits)');
  assert.equal(w32(0x92580), 0xe58de010, '@0x92580 str lr,[sp,#0x10] (DrawImageClip @0x9adb4 last arg)');
  assert.equal(branchTarget(0x9258c), 0x9adb4, '@0x9258c bl GrpMgr::DrawImageClip @0x9adb4');
});

/* ---------------- 7. CalcAnchor is dead; CalcAnchorR has exactly the two clips ---------------- */

test('H9: GrpMgr::CalcAnchor @0x9b248 has ZERO callers; CalcAnchorR exactly {0x9e3a0,0x9e550} (full-code scan)', () => {
  const callersOf = (target) => {
    const hits = [];
    for (let a = 0; a < CODE_END - 3; a += 4) {
      const word = w32(a);
      const op = (word >>> 24) & 0xf;
      if (op !== 0xa && op !== 0xb) continue;
      let imm = (word & 0xffffff) << 2;
      if (imm & 0x02000000) imm -= 0x04000000;
      if (((a + 8 + imm) >>> 0) === target) hits.push(a);
    }
    return hits;
  };
  assert.deepEqual(callersOf(0x9b248), [], 'the centring helper is dead code (inlined in the leaves)');
  assert.deepEqual(callersOf(0x9b2ac), [0x9e3a0, 0x9e550], 'CalcAnchorR: exactly the two rotate-clip dispatches');
});

/* ---------------- 8. the rule as CODE: rop4WideBox / footprint / scaled ---------------- */

test('H9: rop4WideBox centres the plain arm and crosses the 90/270 footprint', () => {
  assert.equal(ROP4_WIDE_ANCHOR, 0x12, 'the forced leaf anchor');
  assert.equal(ROP4_TL_ANCHOR_PRE, 9, 'the top-left family pre-shift anchor');
  // Plain: (word 200,120) + 89x83 child -> (200-44, 120-41) = (156,79).
  assert.deepEqual({ ...rop4WideBox(200, 120, { w: 89, h: 83 }) }, { x: 156, y: 79, w: 89, h: 83, anchor: 0x12 },
    'plain/blend/180/gray centring (@0x6835c/@0x68368)');
  // 180 = plain geometry (@0x9e570 flip-mode): same box.
  assert.deepEqual({ ...rop4WideBox(200, 120, { w: 89, h: 83, angle: 180 }) }, { x: 156, y: 79, w: 89, h: 83, anchor: 0x12 },
    '180 keeps the un-transposed footprint (@0x9e584-@0x9e590 falls into the plain call)');
  // 90/270: transposed footprint (x -= H>>1 @0x64c28, y -= W>>1 @0x64c34).
  assert.deepEqual({ ...rop4WideFootprint({ w: 89, h: 83, angle: 90 }) }, { footW: 83, footH: 89, transposed: true });
  assert.deepEqual({ ...rop4WideBox(200, 120, { w: 89, h: 83, angle: 270 }) }, { x: 200 - 41, y: 120 - 44, w: 83, h: 89, anchor: 0x12 });
  // Scaled: dst = trunc(img*scale/100) (@0x641b8-@0x641e4), centred (@0x64328/@0x64344).
  assert.equal(rop4ScaledExtent(89, 150), 133, 'trunc((89*150)/100)');
  assert.deepEqual({ ...rop4WideBox(200, 120, { w: 89, h: 83, scaleW: 150, scaleH: 50 }) },
    { x: 200 - 66, y: 120 - 20, w: 133, h: 41, anchor: 0x12 }, 'centred on the POST-SCALE box');
  // Fail-closed: garbage in, throw out — never a placed part.
  assert.throws(() => rop4WideBox(0, 0, { w: 3.5, h: 2 }), /integer/, 'non-integer extent throws');
  assert.throws(() => rop4WideBox(0, 0, { w: -4, h: 2 }), /negative/, 'negative extent throws');
  assert.throws(() => rop4ScaledExtent(89, 0), /scale/, 'zero scale throws (leaf guard @0x641e8-@0x641f4)');
});

/* ---------------- 9. the composite primitive CENTRES ---------------- */

function tinyTarget(w, h) {
  return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
}
function onePixelSprite() {
  const rgba = new Uint8ClampedArray(3 * 5 * 4); // 3x5, one lit pixel at (0,0)
  rgba[0] = 255; rgba[3] = 255;
  return { w: 3, h: 5, rgba };
}

test('H9: compositeEffectSprite centres the footprint on the anchor word; compositePopupIcon stays the raw top-left twin', async () => {
  // (H9-wide.md §0: the join hard-codes 0x12; the leaf subtracts half.)
  const t = tinyTarget(40, 40);
  const done = compositeEffectSprite(t, onePixelSprite(), { x: 20, y: 20 });
  assert.deepEqual({ ...done.placedAt }, { x: 20 - 1, y: 20 - 2 }, 'box top-left = anchor - (3>>1, 5>>1)');
  assert.deepEqual({ ...done.anchor }, { x: 20, y: 20 }, 'the word is echoed (reports pin the WORD)');
  const d = ((20 - 2) * 40 + (20 - 1)) * 4;
  assert.equal(t.data[d], 255, 'the lit pixel lands at the CENTRED box, not the word');
  assert.equal(done.painted, 1, 'one disciplined pixel');
  // The top-left twin (anchor-9 family: room bg / kind-3 / timer) is raw:
  const t2 = tinyTarget(40, 40);
  const done2 = compositePopupIcon(t2, onePixelSprite(), { x: 20, y: 20 });
  assert.deepEqual({ ...done2.placedAt }, { x: 20, y: 20 }, 'compositePopupIcon does NOT centre (anchor 9 @0x9b3ec/@0x9b3a8 cancels)');
  const d2 = (20 * 40 + 20) * 4;
  assert.equal(t2.data[d2], 255, 'twin pixel lands AT the word');
});

/* ---------------- 10. the staged records the moved pins are computed from ---------------- */

test('H9: the moved pins are the staged records minus half their own footprint', () => {
  // focus df1493_0 child 0 = 89x83 -> live-centre word (200,120) draws at (156,79)
  const focus = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', 'df1493_0.json'), 'utf8'));
  assert.deepEqual([focus.children[0].w, focus.children[0].h], [89, 83], 'df1493_0 child 0 dims');
  assert.deepEqual({ ...rop4WideBox(200, 120, { w: focus.children[0].w, h: focus.children[0].h }) },
    { x: 156, y: 79, w: 89, h: 83, anchor: 0x12 });
  // popup kind-1 df2124_0 child 1 = 26x28 -> word (20,55) draws at (7,41)
  const popup = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2124_0.json'), 'utf8'));
  assert.deepEqual([popup.children[1].w, popup.children[1].h], [26, 28], 'df2124_0 child 1 dims');
  assert.deepEqual({ ...rop4WideBox(20, 55, { w: popup.children[1].w, h: popup.children[1].h }) },
    { x: 7, y: 41, w: 26, h: 28, anchor: 0x12 });
  // evt-spr df1495_0 child 0 = 80x120 -> word (90,120) draws at (50,60)
  const evtspr = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', 'df1495_0.json'), 'utf8'));
  assert.deepEqual([evtspr.children[0].w, evtspr.children[0].h], [80, 120], 'df1495_0 child 0 dims');
  assert.deepEqual({ ...rop4WideBox(90, 120, { w: evtspr.children[0].w, h: evtspr.children[0].h }) },
    { x: 50, y: 60, w: 80, h: 120, anchor: 0x12 });
});
