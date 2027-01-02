// @ts-check
/** GAME-PACK 4 (RoP4) native particle system, byte for byte.
 *
 *  Guest authority: `.analysis/rop4/native/libroomofprey4.arm32`, the `Particle`
 *  class (Particle.cpp). The same object drives two native consumers:
 *   - the 28 `par` map placements (`Objects::LoadObject 0xbcf78` builds one
 *     `Particle::CreateFrom 0xc1768` per placement from the `ptb2` table
 *     df(1481 + id)_0, drawn by `Objects::DrawObject 0xbbb34` kind 5 through
 *     `Particle::Process 0xc3010` + `Particle::Paint 0xc00c4`, the paint
 *     callback being `DrawParticleObject 0xbdb00`);
 *   - the event screen effect (`EventMgr::LoadParEff 0x80d9c` / `DrawParEff
 *     0x808dc`, callback `DrawParticleEffect 0x817d8`), same tables df1480..
 *     df1490.
 *
 *  Memory model: the native layouts are kept (Uint8Array cells + DataView
 *  accessors) so a whole object can be compared byte for byte with the guest
 *  under Unicorn (tools/rop-audit/rop4-particle-cpu.py ->
 *  tests/rop4-parity-resources.test.js). Pointers are replaced by array
 *  references.
 *
 *   Particle (0x24 bytes)     +4 callback, +8 user, +0xc live flag (ResetTarget
 *                             sets it), +0xd "needs reset" flag (CreateFrom sets
 *                             it, Paint clears it after a callback), +0x10 speed
 *                             (50), +0x14 seed (1234), +0x18 targets (0x40 each),
 *                             +0x1c capacity, +0x20 count.
 *   PartTarget (0x40 bytes)   +0 type (1 = begin, 2 = trail), +1 shape, +2/+3
 *                             percent range, +4..+0xa rect (x1, y1, x2, y2 s16),
 *                             +0xc/+0xe count range, +0x10 animations (0x50 each),
 *                             +0x14 capacity, +0x18 count, +0x1c/+0x1d/+0x1e/+0x1f
 *                             kind bytes, +0x20..+0x3a s16 ranges, +0x3c play
 *                             counter (u16).
 *   PartAnimation (0x50)      see the A_* offsets below.
 *
 *  Shared global state (FxUtil): `_RandomTable` (256 u32) and `_RandValue` (an
 *  LCG state, x * 214013 + 2531011 per step); module singleton `ROP4_FX`.
 */

const dvOf = /** @param {any} u8 */ (u8) => new DataView(u8.buffer, u8.byteOffset, u8.byteLength);

/** FxUtil::Cos1024Table: 257 s32 entries = round(65536 * cos(i * pi / 512)) (.rodata 0xe7878). */
export const ROP4_COS1024 = Int32Array.from([
  65536, 65535, 65531, 65525, 65516, 65505, 65492, 65476, 65457, 65436, 65413, 65387, 65358, 65328, 65294, 65259,
  65220, 65180, 65137, 65091, 65043, 64993, 64940, 64884, 64827, 64766, 64704, 64639, 64571, 64501, 64429, 64354,
  64277, 64197, 64115, 64031, 63944, 63854, 63763, 63668, 63572, 63473, 63372, 63268, 63162, 63054, 62943, 62830,
  62714, 62596, 62476, 62353, 62228, 62101, 61971, 61839, 61705, 61568, 61429, 61288, 61145, 60999, 60851, 60700,
  60547, 60392, 60235, 60075, 59914, 59750, 59583, 59415, 59244, 59071, 58896, 58718, 58538, 58356, 58172, 57986,
  57798, 57607, 57414, 57219, 57022, 56823, 56621, 56418, 56212, 56004, 55794, 55582, 55368, 55152, 54934, 54714,
  54491, 54267, 54040, 53812, 53581, 53349, 53114, 52878, 52639, 52398, 52156, 51911, 51665, 51417, 51166, 50914,
  50660, 50404, 50146, 49886, 49624, 49361, 49095, 48828, 48559, 48288, 48015, 47741, 47464, 47186, 46906, 46624,
  46341, 46056, 45769, 45480, 45190, 44898, 44604, 44308, 44011, 43713, 43412, 43110, 42806, 42501, 42194, 41886,
  41576, 41264, 40951, 40636, 40320, 40002, 39683, 39362, 39040, 38716, 38391, 38064, 37736, 37407, 37076, 36744,
  36410, 36075, 35738, 35401, 35062, 34721, 34380, 34037, 33692, 33347, 33000, 32652, 32303, 31952, 31600, 31248,
  30893, 30538, 30182, 29824, 29466, 29106, 28745, 28383, 28020, 27656, 27291, 26925, 26558, 26190, 25821, 25451,
  25080, 24708, 24335, 23961, 23586, 23210, 22834, 22457, 22078, 21699, 21320, 20939, 20557, 20175, 19792, 19409,
  19024, 18639, 18253, 17867, 17479, 17091, 16703, 16314, 15924, 15534, 15143, 14751, 14359, 13966, 13573, 13180,
  12785, 12391, 11996, 11600, 11204, 10808, 10411, 10014, 9616, 9218, 8820, 8421, 8022, 7623, 7224, 6824,
  6424, 6023, 5623, 5222, 4821, 4420, 4019, 3617, 3216, 2814, 2412, 2010, 1608, 1206, 804, 402,
  0,
])

/** FxUtil::Tan1024Table: 256 s32 entries = floor(65536 * tan((i + 0.5) * pi / 512)) (.rodata 0xe7478). */
export const ROP4_TAN1024 = Int32Array.from([
  201, 603, 1005, 1407, 1810, 2212, 2615, 3018, 3421, 3824, 4228, 4632, 5036, 5441, 5846, 6251,
  6657, 7064, 7471, 7879, 8287, 8696, 9105, 9515, 9926, 10338, 10751, 11164, 11578, 11993, 12409, 12827,
  13245, 13664, 14084, 14505, 14927, 15351, 15776, 16202, 16629, 17058, 17488, 17919, 18352, 18787, 19223, 19660,
  20099, 20540, 20983, 21427, 21873, 22321, 22770, 23222, 23676, 24131, 24589, 25049, 25511, 25975, 26441, 26910,
  27381, 27855, 28331, 28809, 29291, 29774, 30261, 30750, 31242, 31737, 32235, 32736, 33240, 33747, 34257, 34771,
  35288, 35809, 36333, 36860, 37391, 37926, 38465, 39007, 39554, 40105, 40660, 41219, 41782, 42350, 42922, 43499,
  44081, 44667, 45259, 45855, 46457, 47063, 47676, 48293, 48917, 49546, 50181, 50822, 51469, 52122, 52782, 53448,
  54121, 54801, 55487, 56181, 56883, 57592, 58308, 59033, 59765, 60506, 61255, 62013, 62779, 63555, 64340, 65135,
  65939, 66753, 67578, 68413, 69258, 70115, 70983, 71863, 72755, 73659, 74575, 75504, 76447, 77403, 78373, 79358,
  80357, 81371, 82401, 83447, 84509, 85589, 86686, 87800, 88934, 90086, 91258, 92450, 93663, 94897, 96153, 97433,
  98735, 100063, 101415, 102793, 104198, 105631, 107092, 108583, 110104, 111658, 113244, 114864, 116519, 118211, 119940, 121709,
  123519, 125371, 127267, 129209, 131198, 133237, 135327, 137471, 139671, 141929, 144248, 146630, 149079, 151597, 154188, 156855,
  159601, 162430, 165347, 168355, 171460, 174666, 177979, 181404, 184947, 188615, 192416, 196355, 200442, 204686, 209095, 213681,
  218453, 223425, 228610, 234021, 239674, 245588, 251779, 258270, 265082, 272241, 279774, 287713, 296091, 304947, 314324, 324269,
  334837, 346089, 358094, 370933, 384696, 399487, 415427, 432658, 451343, 471678, 493891, 518259, 545112, 574853, 607978, 645102,
  686999, 734655, 789353, 852780, 927215, 1015802, 1123011, 1255414, 1423088, 1642314, 1941209, 2372887, 3051161, 4271947, 7120270, 21361347,
])

/* ------------------------------------------------------------ constants */

export const ROP4_PART_MAGIC = 0x32627470; // "ptb2" (.rodata @0xe7c80, compared @0xc179c)
export const PART_SIZE = 0x24;
export const TARGET_SIZE = 0x40;
export const ANIM_SIZE = 0x50;
/** Particle::Particle 0xc0948 + CreateFrom 0xc17f0-0xc1808. */
export const PART_SPEED = 50; // +0x10
export const PART_SEED = 1234; // +0x14 (0x4d2: `mov r3,#1232; add r3,r3,#2` @0xc17dc)

/** PartAnimation field offsets (ctor 0xc02e8, ResetAnimation 0xc0410,
 *  ResetTargetPos 0xc03e4, PlayAnimation 0xc1adc). */
const A = Object.freeze({
  EXISTS: 0, RUN: 1, DONE: 2, DUR: 4, PACK: 8, X0: 0xc, Y0: 0x10, ANCX: 0x14, ANCY: 0x18, OPACITY: 0x1c,
  X: 0x20, Y: 0x24, OFFX: 0x28, OFFY: 0x2c, TGTX: 0x30, TGTY: 0x34, VX: 0x38, VY: 0x3c, VACC: 0x40,
  ANGLE: 0x44, TICK: 0x48, DELAY: 0x4c,
});

/* ------------------------------------------------------------ int helpers */

const i32 = /** @param {any} x */ (x) => x | 0;
/** __divsi3 (0xe09dc): truncating, x / 0 = 0 (__div0 returns, `mov r0,#0`). */
const sdiv = /** @param {any} a @param {any} b */ (a, b) => (b === 0 ? 0 : (a / b) | 0);
/** unsigned remainder of __aeabi_uidivmod (0xe09c4): x % 0 = x. */
const umod = /** @param {any} a @param {any} b */ (a, b) => (b === 0 ? a >>> 0 : (a >>> 0) % (b >>> 0));
/** signed remainder of __aeabi_idivmod (0xe0ab8): x - trunc(x / y) * y, x % 0 = x. */
const smod = /** @param {any} a @param {any} b */ (a, b) => (b === 0 ? a | 0 : (a - Math.imul(sdiv(a, b), b)) | 0);
/** __aeabi_ldivmod (0xe1b60) quotient, low word; x / 0 = 0 (via __div0). */
const ldiv32 = /** @param {bigint} num @param {bigint} den */ (num, den) => {
  if (den === 0n) return 0;
  return Number(BigInt.asIntN(32, num / den));
};

/** Native 16-step integer square root used by Targeting (0xc12e0 / 0xc1398):
 *  the candidate square is compared as a SIGNED int32 (so roots >= 46341 are
 *  accepted unconditionally). */
/** @param {any} x */
function isqrt16(x) {
  let r1 = 0;
  let r3 = 0;
  for (let k = 0; k < 16; k += 1) {
    r3 = r1 | (0x8000 >>> k);
    if (x < Math.imul(r3, r3)) r3 = r1;
    r1 = r3;
  }
  return r3;
}

/* ------------------------------------------------------------ FxUtil */

/** x -> x * 214013 + 2531011 (mod 2^32), the inlined LCG step everywhere. */
const lcg = /** @param {any} s */ (s) => (Math.imul(s, 214013) + 2531011) >>> 0;

/** Shared FxUtil state: `_RandomTable` (256 u32) and `_RandValue` (LCG state). */
export function createFx() {
  return { table: new Uint32Array(256), value: 0 };
}
export const ROP4_FX = createFx();

/** Three LCG steps folded into one value (0xc0e10-0xc0e4c, 0xc162c-0xc1678,
 *  ...): bits 30/31 from step 1, bits 15..29 from step 2, bits 0..14 from
 *  step 3. Writes the third state to `fx.value`. */
/** @param {any} fx */
function foldedRand(fx) {
  const s1 = lcg(fx.value);
  const s2 = lcg(s1);
  const s3 = lcg(s2);
  fx.value = s3;
  return (((s1 >>> 16) << 30) | ((s2 >>> 1) & 0x3fff8000) | ((s3 << 1) >>> 17)) >>> 0;
}

/** Regenerates `_RandomTable` from `seed` and leaves the final state in
 *  `_RandValue` (ResetTarget 0xc162c-0xc169c, Targeting 0xc0a70-0xc0ae0). */
/** @param {any} fx @param {any} seed */
export function seedFxTable(fx, seed) {
  fx.value = seed >>> 0;
  for (let i = 0; i < 256; i += 1) fx.table[i] = foldedRand(fx);
}

/** FxUtil::GetValue(lo, hi, idx) 0xc05d4: idx >= 0 reads `_RandomTable[idx & 255]`,
 *  idx < 0 draws the folded LCG; the value is reduced into [lo, hi]. */
/** @param {any} fx @param {any} lo @param {any} hi @param {any} idx */
export function fxGetValue(fx, lo, hi, idx) {
  const range = i32(hi - lo + 1);
  const v = idx >= 0 ? fx.table[idx & 0xff] : foldedRand(fx);
  return i32(umod(v, range) + lo);
}

/* ------------------------------------------------------------ cells */

/** A PartAnimation (80 bytes), zeroed (ctor 0xc02e8). */
function newAnim() {
  const b = new Uint8Array(ANIM_SIZE);
  return { b, v: dvOf(b) };
}
/** @param {any} a */
function cloneAnim(a) {
  const b = Uint8Array.from(a.b);
  return { b, v: dvOf(b) };
}
const r32 = /** @param {any} c @param {any} o */ (c, o) => c.v.getInt32(o, true);
const w32 = /** @param {any} c @param {any} o @param {any} x */ (c, o, x) => c.v.setInt32(o, x, true);
const r16 = /** @param {any} c @param {any} o */ (c, o) => c.v.getInt16(o, true);
const w16 = /** @param {any} c @param {any} o @param {any} x */ (c, o, x) => c.v.setInt16(o, x, true);
const ru16 = /** @param {any} c @param {any} o */ (c, o) => c.v.getUint16(o, true);
const wu16 = /** @param {any} c @param {any} o @param {any} x */ (c, o, x) => c.v.setUint16(o, x, true);

/** A PartTarget (64 bytes, zeroed) + its animation array (empty: capacity 0).
 *  Particle::Particle 0xc0948 memsets its one target (no PartTarget ctor runs), and
 *  CreateFrom's grown target array is memset / memcpy'd the same way. */
function newTarget() {
  const b = new Uint8Array(TARGET_SIZE);
  return { b, v: dvOf(b), anims: [] };
}

/* ------------------------------------------------------------ PartAnimation */

/** PartAnimation::SetOpacity(a, b, c) 0xc0350. */
/** @param {any} an @param {any} a @param {any} b @param {any} c */
function animSetOpacity(an, a, b, c) {
  w32(an, A.OPACITY, sdiv(i32(Math.imul(b, a) + Math.imul(c - b, r32(an, A.DUR))), c));
}
/** PartAnimation::SetTarget(x, y) 0xc0378. */
/** @param {any} an @param {any} x @param {any} y */
function animSetTarget(an, x, y) {
  w32(an, A.TGTX, i32(x + r32(an, A.ANCX)));
  w32(an, A.TGTY, i32(y + r32(an, A.ANCY)));
}
/** PartAnimation::PullTarget(a, b) 0xc0394. */
/** @param {any} an @param {any} a @param {any} b */
function animPullTarget(an, a, b) {
  const tx = sdiv(i32(Math.imul(a, r32(an, A.ANCX)) + Math.imul(b - a, r32(an, A.TGTX))), b);
  w32(an, A.TGTX, tx);
  const ty = sdiv(i32(Math.imul(r32(an, A.TGTY), b - a) + Math.imul(r32(an, A.ANCY), a)), b);
  w32(an, A.TGTY, ty);
}
/** PartAnimation::ResetTargetPos(flag, x, y) 0xc03e4. */
/** @param {any} an @param {any} flag @param {any} x @param {any} y */
function animResetTargetPos(an, flag, x, y) {
  w32(an, A.ANGLE, 0);
  an.b[A.EXISTS] = flag & 0xff;
  w32(an, A.TGTX, x);
  w32(an, A.TGTY, y);
  w32(an, A.ANCX, x);
  w32(an, A.ANCY, y);
  w32(an, A.VX, 0);
  w32(an, A.VY, 0);
  w32(an, A.VACC, 0);
}
/** PartAnimation::ResetAnimation(flag, dur, x, y, pack, angle, delay) 0xc0410. */
/** @param {any} ctx */
function animReset(ctx) {
  const { an, flag, dur, x, y, pack, angle, delay } = ctx;
  w32(an, A.DUR, dur);
  w32(an, A.OPACITY, flag === 1 ? 0 : dur);
  an.b[A.RUN] = 1;
  w32(an, A.PACK, pack);
  w32(an, A.DELAY, i32(-delay));
  w32(an, A.X, x);
  w32(an, A.Y, y);
  w32(an, A.TGTX, r32(an, A.ANCX));
  w32(an, A.TGTY, r32(an, A.ANCY));
  w32(an, A.VACC, 0);
  w32(an, A.ANGLE, angle);
  an.b[A.DONE] = 0;
  w32(an, A.X0, x);
  w32(an, A.Y0, y);
  w32(an, A.OFFX, 0);
  w32(an, A.OFFY, 0);
  w32(an, A.VX, 0);
  w32(an, A.VY, 0);
  w32(an, A.TICK, i32(-delay));
}
/** PartAnimation::ClearAnimation(flag) 0xc0494. */
/** @param {any} an @param {any} flag */
function animClear(an, flag) {
  an.b[A.DONE] = flag ? 1 : 0;
  an.b[A.RUN] = 0;
}

/* ------------------------------------------------------------ PartTarget */

/** PartTarget::Init(type) 0xc04a4. */
/** @param {any} t @param {any} type */
function targetInit(t, type) {
  const v = type === 1 ? 1 : 100;
  w16(t, 0xe, v);
  w16(t, 0xc, v);
  wu16(t, 0x3c, 0);
  w16(t, 0x26, 100);
  t.b[0] = type;
  t.b[1] = 0;
  t.b[2] = 100;
  t.b[3] = 100;
  for (let o = 4; o <= 0xa; o += 2) w16(t, o, 0);
  w32(t, 0x18, 0);
  for (let o = 0x1c; o <= 0x1f; o += 1) t.b[o] = 0;
  w16(t, 0x20, 0);
  w16(t, 0x22, 0);
  w16(t, 0x24, 100);
  for (let o = 0x28; o <= 0x32; o += 2) w16(t, o, 0);
  for (let o = 0x34; o <= 0x3a; o += 2) w16(t, o, 9);
}

/* ------------------------------------------------------------ Targeting */

/** PartBegin::Targeting(n, seed) 0xc0a38: reseeds the FxUtil table, sizes the
 *  animation array to `n`, walks a path of `n` points whose shape is
 *  `target[1]` (0..17: `m = shape % 9`, group `shape / 9`) and lays the
 *  animation slots (ResetTargetPos) over the target rectangle.
 *   - shapes 9..17: a growing circular spiral (cos table, 0xc0c10-0xc0cc4);
 *     shapes 0..8: a square spiral with 512-unit steps and run lengths
 *     1,1,2,2,3,3.. (0xc0d74-0xc0da0, 0xc1218-0xc1278);
 *   - m in 3..5: +-(0..2047) folded-LCG jitter on both axes (0xc1090-0xc11bc);
 *     m in 6..8: +-128 jitter (0xc1494-0xc153c);
 *   - shape % 3 = 1 / 2: points scaled by dist / diag - dist (0xc1380-0xc1460);
 *   - shape > 17 (or n < 1): all points at the origin. */
/** @param {any} fx @param {any} t @param {any} n @param {any} seed */
export function targeting(fx, t, n, seed) {
  seedFxTable(fx, seed);
  const shape = t.b[1];
  const m9 = shape % 9;
  const ctx = {
    fx, t, n, shape,
    X: new Int32Array(Math.max(n, 0)),
    Y: new Int32Array(Math.max(n, 0)),
    isG2: shape >= 9 && shape <= 17,
    flagB: shape <= 17 && m9 >= 3 && m9 <= 5,
    flagC: shape === 19 || (shape !== 19 && m9 >= 6 && m9 <= 8),
    minX: 0, maxX: 0, minY: 0, maxY: 0,
    cx: 0, cy: 0, diag: 0,
    r7: 0, r4: 0x200, phase: 0, runLen: 1, runPos: 0, px: 0, py: 0,
  };
  targetingGrowAnims(ctx);
  w32(t, 0x18, n);
  if (shape <= 17 && n >= 1) {
    if (n > 1) {
      targetingWalkPoints(ctx);
      targetingCentre(ctx);
    }
    targetingRescale(ctx);
  }
  targetingLayout(ctx);
}

/**
 * Grow the animation array to `n` entries (copies the old ones, zero fills).
 * @param {any} ctx
 */
function targetingGrowAnims(ctx) {
  const { t, n } = ctx;
  const cap = r32(t, 0x14);
  if (n > cap) {
    const grown = [];
    for (let i = 0; i < n; i += 1) grown.push(i < cap ? cloneAnim(t.anims[i]) : newAnim());
    t.anims = grown;
    w32(t, 0x14, n);
  }
}

/**
 * Circular-spiral point i (shapes 9..17) from the angle/radius accumulators.
 * @param {any} ctx
 * @param {any} i
 */
function targetingG2Point(ctx, i) {
  const r7 = ctx.r7;
  const idxA = (r7 + 767) & 1023;
  const ci1 = 256 - Math.abs((r7 & 511) - 256);
  const idxB = (r7 + 1535) & 1023;
  const ci2 = 256 - Math.abs(((r7 + 768) & 511) - 256);
  const sg1 = idxA > 511 ? 1 : -1;
  const sg2 = idxB > 511 ? 1 : -1;
  ctx.X[i] = Math.imul(sg1, Math.imul(ctx.r4, ROP4_COS1024[ci1])) >> 16;
  ctx.Y[i] = Math.imul(sg2, Math.imul(ctx.r4, ROP4_COS1024[ci2])) >> 16;
}

/**
 * Square-spiral point i (shapes 0..8) and its run bookkeeping.
 * @param {any} ctx
 * @param {any} i
 */
function targetingSquarePoint(ctx, i) {
  ctx.X[i] = ctx.px;
  ctx.Y[i] = ctx.py;
  if (ctx.phase === 0) ctx.X[i] = i32(ctx.X[i] + 0x200);
  else if (ctx.phase === 1) ctx.Y[i] = i32(ctx.py + 0x200);
  else if (ctx.phase === 2) ctx.X[i] = i32(ctx.X[i] - 0x200);
  else if (ctx.phase === 3) ctx.Y[i] = i32(ctx.py - 0x200);
  ctx.px = ctx.X[i];
  ctx.py = ctx.Y[i];
}

/**
 * Folded-LCG jitter arm B (m in 3..5): two folded draws per axis.
 * @param {any} ctx
 * @param {any} i
 */
function targetingJitterB(ctx, i) {
  const { fx, X, Y } = ctx;
  let s = fx.value;
  for (let k = 0; k < 3; k += 1) s = lcg(s);
  const a3 = s;
  for (let k = 0; k < 3; k += 1) s = lcg(s);
  let jit = ((a3 << 5) >>> 21) - 0x400;
  X[i] = Math.imul((s & 0x10000) !== 0 ? 1 : -1, i32(jit + X[i]));
  for (let k = 0; k < 3; k += 1) s = lcg(s);
  const b3 = s;
  for (let k = 0; k < 3; k += 1) s = lcg(s);
  jit = ((b3 << 5) >>> 21) - 0x400;
  Y[i] = Math.imul((s & 0x10000) !== 0 ? 1 : -1, i32(jit + Y[i]));
  fx.value = s;
}

/**
 * Folded-LCG jitter arm C (m in 6..8): +-128 on both axes.
 * @param {any} ctx
 * @param {any} i
 */
function targetingJitterC(ctx, i) {
  const { fx, X, Y } = ctx;
  let s = fx.value;
  for (let k = 0; k < 3; k += 1) s = lcg(s);
  X[i] = i32((((s >>> 16) & 0xff) - 128) + X[i]);
  for (let k = 0; k < 3; k += 1) s = lcg(s);
  Y[i] = i32((((s >>> 16) & 0xff) - 128) + Y[i]);
  fx.value = s;
}

/**
 * Advance the spiral accumulators one point.
 * @param {any} ctx
 */
function targetingAdvance(ctx) {
  if (ctx.isG2) {
    const d = BigInt(Math.imul(ctx.r4, 0x6487e));
    const step = ldiv32(8n << 32n, d);
    ctx.r7 = smod(i32(step + ctx.r7), 1024);
    ctx.r4 = i32(ctx.r4 + ((i32(step + (step >>> 31))) >> 1));
    return;
  }
  ctx.runPos += 1;
  if (ctx.runPos === ctx.runLen) {
    if ((ctx.phase & 1) !== 0) ctx.runLen += 1;
    ctx.phase = (ctx.phase + 1) & 3;
    ctx.runPos = 0;
  }
}

/**
 * Walk points 1..n-1 (spiral point, jitter, bounding box, advance).
 * @param {any} ctx
 */
function targetingWalkPoints(ctx) {
  const { X, Y, n } = ctx;
  for (let i = 1; i < n; i += 1) {
    if (ctx.isG2) targetingG2Point(ctx, i);
    else targetingSquarePoint(ctx, i);
    if (ctx.flagB) targetingJitterB(ctx, i);
    else if (ctx.flagC) targetingJitterC(ctx, i);
    if (Y[i] <= ctx.minY) ctx.minY = Y[i];
    if (ctx.maxY < Y[i]) ctx.maxY = Y[i];
    if (ctx.maxX < X[i]) ctx.maxX = X[i];
    if (ctx.minX >= X[i]) ctx.minX = X[i];
    targetingAdvance(ctx);
  }
}

/**
 * Bounding box of the walked points -> centre + diagonal.
 * @param {any} ctx
 */
function targetingCentre(ctx) {
  const dx = i32(ctx.maxX - ctx.minX);
  const dy = i32(ctx.maxY - ctx.minY);
  const d2 = i32(Math.imul(dx, dx) + Math.imul(dy, dy));
  ctx.cx = (i32(ctx.maxX + ctx.minX) / 2) | 0;
  ctx.cy = (i32(ctx.maxY + ctx.minY) / 2) | 0;
  ctx.diag = d2 <= 0 ? 0 : isqrt16(d2);
}

/**
 * Centre every point on the walk centre, rescale by shape % 3, and rebuild
 * the bounding box over the centred points.
 * @param {any} ctx
 */
function targetingRescale(ctx) {
  const { X, Y, n } = ctx;
  const mode3 = ctx.shape % 3;
  const den = BigInt(i32(n << 8));
  for (let i = 0; i < n; i += 1) {
    X[i] = i32(X[i] - ctx.cx);
    Y[i] = i32(Y[i] - ctx.cy);
    if (mode3 !== 0) {
      const d2 = i32(Math.imul(X[i], X[i]) + Math.imul(Y[i], Y[i]));
      const dist = d2 <= 0 ? 0 : isqrt16(d2);
      const mul = BigInt(mode3 === 1 ? dist : i32(ctx.diag - dist));
      X[i] = ldiv32(BigInt.asIntN(64, BigInt(X[i]) * mul), den);
      Y[i] = ldiv32(BigInt.asIntN(64, BigInt(Y[i]) * mul), den);
    }
    if (i === 0) {
      ctx.minX = X[i];
      ctx.maxX = X[i];
      ctx.minY = Y[i];
      ctx.maxY = Y[i];
    } else {
      if (ctx.maxX < X[i]) ctx.maxX = X[i];
      if (ctx.minX >= X[i]) ctx.minX = X[i];
      if (ctx.minY >= Y[i]) ctx.minY = Y[i];
      if (Y[i] > ctx.maxY) ctx.maxY = Y[i];
    }
  }
}

/**
 * The percent seed (a draw per target, 100 for the begin target), then the
 * final layout of the animation slots over the target rectangle.
 * @param {any} ctx
 */
function targetingLayout(ctx) {
  const { fx, t, n, X, Y } = ctx;
  let pct;
  if (t.b[0] === 1) pct = 100;
  else {
    const lo = r16(t, 0xc);
    const hi = r16(t, 0xe);
    pct = i32(umod(foldedRand(fx), i32(hi + 1 - lo)) + lo);
  }
  if (n <= 0) return;
  const w = i32(ctx.maxX + 2 - ctx.minX);
  const h = i32(ctx.maxY + 2 - ctx.minY);
  const x1 = r16(t, 4);
  const y1 = r16(t, 6);
  const x2 = r16(t, 8);
  const y2 = r16(t, 10);
  let acc = 100;
  for (let i = 0; i < n; i += 1) {
    const ax = i32(1 - ctx.minX + X[i]);
    const px = sdiv(i32(Math.imul(i32(x2 - x1), ax) + ax), w) - ((i32(x2 - x1) / 2) | 0);
    const ay = i32(1 - ctx.minY + Y[i]);
    const py = sdiv(i32(Math.imul(i32(y2 - y1), ay) + ay), h) - ((i32(y2 - y1) / 2) | 0);
    animResetTargetPos(t.anims[i], acc > 99 ? 1 : 0, px, py);
    acc = i32(acc - Math.imul(100, (acc / 100) | 0) + pct);
  }
}

/* ------------------------------------------------------------ Particle */

const s8 = /** @param {any} x */ (x) => ((x & 0xff) << 24) >> 24;

/** Particle::CreateFrom(table, callback, user) 0xc1768 over a `ptb2` record:
 *  magic, s8 target count, then per target a 16-byte header (rect, count range,
 *  shape, percent range, skip) and - for every target but the first - the
 *  animation block (kinds, ranges, optional extras). Returns null when the
 *  magic differs. `cb(user, index, x, y, byte1f, alpha)` is the paint callback. */
/** @param {any} raw @param {any} cb @param {any} user @param {any} fx */
export function createParticle(raw, cb, user = null, fx = ROP4_FX) {
  const magic = (raw[0] | (raw[1] << 8) | (raw[2] << 16) | (raw[3] << 24)) >>> 0;
  if (magic !== ROP4_PART_MAGIC) return null;
  const count = s8(raw[4]);
  const b = new Uint8Array(PART_SIZE);
  const p = { b, v: dvOf(b), cb, user, targets: [newTarget()], fx };
  w32(p, 0x1c, 1);
  b[0xd] = 1;
  w32(p, 0x10, PART_SPEED);
  w32(p, 0x14, PART_SEED);
  b[0xc] = 0;
  if (count > 1) {
    const grown = [];
    for (let i = 0; i < count; i += 1) {
      if (i < 1) {
        const old = p.targets[0];
        const nb = Uint8Array.from(old.b);
        grown.push({ b: nb, v: dvOf(nb), anims: old.anims });
      } else grown.push(newTarget());
    }
    p.targets = grown;
    w32(p, 0x1c, count);
  }
  w32(p, 0x20, count);
  let o = 5;
  const u16 = /** @param {any} q */ (q) => raw[q] | (raw[q + 1] << 8);
  for (let i = 0; i < count; i += 1) {
    const t = p.targets[i];
    const type = i === 0 ? 1 : 2;
    w32(t, 0x18, 0);
    targetInit(t, type);
    for (let k = 0; k < 6; k += 1) wu16(t, 4 + 2 * k, u16(o + 2 * k));
    t.b[1] = raw[o + 12];
    t.b[2] = raw[o + 13];
    t.b[3] = raw[o + 14];
    const skip = s8(raw[o + 15]);
    o += 16;
    if (skip > 0) o += skip;
    if (type > 1) {
      t.b[0x1c] = raw[o];
      wu16(t, 0x20, u16(o + 1));
      wu16(t, 0x22, u16(o + 3));
      wu16(t, 0x24, u16(o + 5));
      wu16(t, 0x26, u16(o + 7));
      t.b[0x1d] = raw[o + 9];
      wu16(t, 0x28, u16(o + 10));
      wu16(t, 0x2a, u16(o + 12));
      wu16(t, 0x2c, u16(o + 14));
      wu16(t, 0x2e, u16(o + 16));
      o += 18;
      if (r32(t, 0x2c) !== 0) {
        wu16(t, 0x30, u16(o));
        wu16(t, 0x32, u16(o + 2));
        o += 4;
      }
      const k1e = raw[o];
      t.b[0x1e] = k1e;
      o += 1;
      if (k1e !== 0) {
        for (let k = 0; k < 4; k += 1) wu16(t, 0x34 + 2 * k, u16(o + 2 * k));
        o += 8;
      }
      wu16(t, 0x3c, 0);
      t.b[0x1f] = raw[o];
      o += 1;
    }
  }
  resetTarget(p);
  return p;
}

/** Particle::ResetTarget 0xc15f0: only when the +0xd flag is set. Marks the
 *  object live (+0xc), regenerates the FxUtil table from the seed, draws the
 *  common animation count from target 0's range and re-runs Targeting on every
 *  live target, stopping all animations. */
/** @param {any} p */
export function resetTarget(p) {
  if (p.b[0xd] === 0) return;
  const fx = p.fx;
  p.b[0xc] = 1;
  seedFxTable(fx, r32(p, 0x14));
  if (r32(p, 0x20) === 0) return;
  const t0 = p.targets[0];
  const n = fxGetValue(fx, r16(t0, 0xc), r16(t0, 0xe), -1);
  for (let ti = 0; ti < r32(p, 0x20); ti += 1) {
    const t = p.targets[ti];
    if (t.b[0] !== 0) targeting(fx, t, n, r32(p, 0x14));
    wu16(t, 0x3c, 0); // StopAnimation
    for (let j = 0; j < r32(t, 0x18); j += 1) animClear(t.anims[j], false);
  }
}

/** Particle::Process 0xc3010: targets 1 .. count-2 play their animations
 *  against the previous target (the last target is only an end marker). */
/** @param {any} p */
export function processParticle(p) {
  const n = r32(p, 0x20);
  if (n - 1 <= 0) return;
  for (let i = 1; r32(p, 0x20) - 1 > i; i += 1) {
    const t = p.targets[i];
    const prev = p.targets[i - 1];
    if (t.b[0] <= 1) continue;
    if (prev.b[0] === 0) continue;
    playAnimation(p.fx, t, prev, r32(p, 0x10));
  }
}

/** Particle::Paint(x, y) 0xc00c4: for every live animation of targets 1.. (last
 *  index first) calls cb(user, index, x, y, target[0x1f], alpha) at the target
 *  rectangle centre + the animation offset; a delayed animation (tick < 0) that
 *  sits exactly on its predecessor is skipped. Clears the +0xd flag after a
 *  callback. */
/** @param {any} p @param {any} offX @param {any} offY */
export function paintParticle(p, offX, offY) {
  if (p.b[0xc] === 0) return;
  p.b[0xd] = 1;
  if (r32(p, 0x20) <= 1) return;
  for (let ti = 1; ti < r32(p, 0x20); ti += 1) {
    const t = p.targets[ti];
    for (let j = r32(t, 0x18) - 1; j >= 0; j -= 1) {
      const an = t.anims[j];
      if (an.b[A.RUN] === 0) continue;
      if (r32(an, A.TICK) < 0 && j !== 0) {
        const pv = t.anims[j - 1];
        if (i32(r32(an, A.OFFX) + r32(an, A.X)) === i32(r32(pv, A.OFFX) + r32(pv, A.X))
          && i32(r32(an, A.OFFY) + r32(an, A.Y)) === i32(r32(pv, A.OFFY) + r32(pv, A.Y))) {
          p.b[0xd] = 0; // the skip jumps to the `strb r9,[r10,#0xd]` @0xc01d8 too
          continue;
        }
      }
      const cxr = i32(r16(t, 8) + r16(t, 4));
      const cyr = i32(r16(t, 10) + r16(t, 6));
      const x = i32(offX + ((cxr / 2) | 0) + r32(an, A.OFFX) + r32(an, A.X));
      const y = i32(offY + ((cyr / 2) | 0) + r32(an, A.OFFY) + r32(an, A.Y));
      p.cb(p.user, j, x, y, t.b[0x1f], r32(an, A.OPACITY));
      p.b[0xd] = 0;
    }
  }
}

/* ------------------------------------------------------------ PlayAnimation */

/** The two quarter-wave index forms PlayAnimation / Targeting inline (angles in
 *  1/1024 turn, result a signed 16.16 value): `trigA(v)` indexes with
 *  (v + 768) & 511 and takes its sign from (v + 1535) & 1023, `trigB(v)` indexes
 *  with v & 511 and takes its sign from (v + 767) & 1023. */
/** @param {any} v */
function trigA(v) {
  const sg = ((v + 1535) & 1023) > 511 ? 1 : -1;
  return Math.imul(sg, ROP4_COS1024[256 - Math.abs(((v + 768) & 511) - 256)]);
}
/** @param {any} v */
function trigB(v) {
  const sg = ((v + 767) & 1023) > 511 ? 1 : -1;
  return Math.imul(sg, ROP4_COS1024[256 - Math.abs((v & 511) - 256)]);
}

/** The wobble rotation + envelope tail shared by every `target[0x1e]` kind
 *  (0xc25b0-0xc2714). Kind 4 stores (w1, w2) as is; the others rotate the wobble
 *  into the heading of the slot (atan2 of target - position through the tan
 *  table 0xc2d84-0xc2e84; straight up / down are the special arms 0xc2d44 /
 *  0xc25ec). Then both offsets are scaled by min((F - |2t - F|)^2, 4F) / 4F. */
/** @param {any} an @param {any} w1 @param {any} w2 @param {any} tick @param {any} life @param {any} k1e */
function wobbleTail(an, w1, w2, tick, life, k1e) {
  let ox;
  let oy;
  if (k1e === 4) {
    ox = w1;
    oy = w2;
  } else {
    const dX = i32(r32(an, A.TGTX) - r32(an, A.X));
    const dY = i32(r32(an, A.TGTY) - r32(an, A.Y));
    let f1 = 65536; // basis value from the heading
    let pr0 = 255; // sign selector of the second term
    let u = 512; // heading index (1/1024 turn)
    let s2 = -1;
    let straightUp = false;
    if (dX !== 0) {
      let slope = sdiv(i32(dY << 16), dX);
      if (slope < 0) slope = i32(-slope);
      let idx = 0;
      while (idx < 256 && slope >= ROP4_TAN1024[idx]) idx += 1;
      let th = idx;
      if ((dX >>> 31) !== (dY >>> 31)) th = 0x200 - th;
      th = ((th + (dY < 0 ? 0x200 : 0)) & 1023) + 0x100;
      u = th & 1023;
      f1 = ROP4_COS1024[256 - Math.abs((th & 511) - 256)];
      pr0 = (u + 767) & 1023;
      s2 = pr0 < 0x200 ? -1 : 1;
    } else if (dY < 0) straightUp = true;
    if (straightUp) {
      // @0xc2d44 -> @0xc2664 with cos(256) = 0: the 16.16 products wrap in 32 bits,
      // so the wobble comes out as its low 16 bits (sign extended)
      ox = i32(Math.imul(w1, 65536) + 0x7fff) >> 16;
      oy = i32(Math.imul(w2, 65536) + 0x7fff) >> 16;
    } else {
      const idx1 = (u + 1535) & 1023;
      const c1 = ROP4_COS1024[256 - Math.abs(((u + 768) & 511) - 256)];
      const s28 = idx1 >= 0x200 ? 1 : -1;
      const s3 = pr0 <= 511 ? -1 : 1;
      const s4 = idx1 <= 511 ? -1 : 1;
      const a = Math.imul(w1, Math.imul(s2, f1));
      ox = i32(i32(a + 0x7fff) - Math.imul(s28, Math.imul(c1, w2))) >> 16;
      oy = i32(Math.imul(Math.imul(c1, w1), s4) + i32(Math.imul(Math.imul(w2, f1), s3) + 0x7fff)) >> 16;
    }
  }
  w32(an, A.OFFX, ox);
  w32(an, A.OFFY, oy);
  // @0xc26cc: envelope
  const sl = life - Math.abs(i32((tick << 1) - life));
  const lim = life << 2;
  let sq = Math.imul(sl, sl);
  if (sq >= lim) sq = lim;
  w32(an, A.OFFX, sdiv(Math.imul(sq, ox), lim));
  w32(an, A.OFFY, sdiv(Math.imul(oy, sq), lim));
}

/** One spawn of PlayAnimation (0xc1b70-0xc1f2c): a not-yet-running slot starts
 *  when the begin target is the type-1 head, or when its own matching slot is
 *  done. Draws the delay / duration / heading from the FxUtil table + LCG. */
/** @param {any} ctx */
function spawnSlot(ctx) {
  const { t, begin, an, i, speed, half } = ctx;
  if (!begin) return;
  if (an.b[A.DONE] !== 0) return;
  const ba = begin.anims;
  let sb = i;
  while (sb >= 0 && ba[sb].b[A.EXISTS] === 0) sb -= 1;
  if (begin.b[0] !== 1) {
    const done = sb >= 0 ? ba[sb].b[A.DONE] : 0;
    if (done === 0) return;
  }
  const dxc = i32((((r16(begin, 8) + r16(begin, 4)) / 2) | 0) - (((r16(t, 8) + r16(t, 4)) / 2) | 0));
  const dyc = i32((((r16(begin, 10) + r16(begin, 6)) / 2) | 0) - (((r16(t, 10) + r16(t, 6)) / 2) | 0));
  const [rt, pack] = spawnSlotPack(ctx);
  const v1 = i32(umod(rt, i32(r16(t, 0x22) + 1 - r16(t, 0x20))) + r16(t, 0x20));
  const counter = (v1 + ru16(t, 0x3c)) & 0xffff;
  wu16(t, 0x3c, counter);
  const dur = spawnSlotDuration(ctx, sb, begin);
  const ban = sb >= 0 ? ba[sb] : null;
  const xa = i32(dxc + (ban ? r32(ban, A.TGTX) : 0));
  const ya = i32(dyc + (ban ? r32(ban, A.TGTY) : 0));
  const angle = spawnSlotAngle(ctx);
  const delay = sdiv(i32(half + ((counter << 16) >> 16)), speed);
  animReset({ an, flag: begin.b[0], dur, x: xa, y: ya, pack, angle, delay });
}

/**
 * The spawn pack word: kinds with a wobble (k1e !== 0) fold one LCG draw and
 * derive the low byte from the square-root-of-zero quotient; kind 0 packs 0.
 * @param {any} ctx
 * @returns {any}
 */
function spawnSlotPack(ctx) {
  const { fx, t, i } = ctx;
  if (t.b[0x1e] === 0) return [fx.table[i & 255], 0];
  // 32-step "square root" of the constant r8 = 0 (0xc1c78): the signed
  // candidate-square test accepts every root whose square wraps to <= 0
  let acc = 0;
  for (let k = 0; k < 32; k += 1) {
    let cand = acc | (0x80000000 >>> k);
    if (0 < Math.imul(cand, cand)) cand = acc;
    acc = cand;
  }
  const folded = foldedRand(fx);
  const rt = fx.table[i & 255];
  const g1 = i32(umod(rt, i32(r16(t, 58) + 1 - r16(t, 56))) + r16(t, 56));
  const g2 = i32(umod(rt, i32(r16(t, 54) + 1 - r16(t, 52))) + r16(t, 52));
  const lo = i32(sdiv(acc, Math.imul(0x3243f, i32(g1 + g2))) + 2);
  const pack = ((folded << 24) >>> 16) | (lo <= 255 ? lo : 255);
  return [rt, pack];
}

/**
 * Spawn duration drawn from the matching begin slot (or a folded draw).
 * @param {any} ctx
 * @param {any} sb
 * @param {any} begin
 * @returns {any}
 */
function spawnSlotDuration(ctx, sb, begin) {
  const { fx } = ctx;
  const bb2 = begin.b[2];
  const rtB = sb >= 0 ? fx.table[sb & 255] : foldedRand(fx);
  return i32(umod(rtB, i32(begin.b[3] + 1 - bb2)) + bb2);
}

/**
 * Spawn heading drawn from the target's angle range.
 * @param {any} ctx
 * @returns {any}
 */
function spawnSlotAngle(ctx) {
  const { fx, t, i } = ctx;
  const s48 = r16(t, 0x30);
  const s50 = r16(t, 0x32);
  const rtT = fx.table[i & 255];
  const v2 = i32(umod(rtT, i32(s50 - s48 + 1)) + s48);
  if (v2 === -1) return umod(foldedRand(fx), 360);
  if (i32(s50 - s48) > 180) return umod(i32(umod(rtT, i32(s48 + 361 - s50)) + s50), 360);
  return i32(v2 - Math.imul(360, sdiv(v2, 360)));
}

/** (|rem(x, 4g) - 2g| - g): the ping-pong wobble of kinds 3 and 5. */
const pingPong = /** @param {any} x @param {any} g */ (x, g) => {
  let r = i32(Math.imul(-2, g) + smod(x, i32(g << 2)));
  if (r < 0) r = i32(-r);
  return i32(r - g);
};

/** Wobble components of the trig kinds 1, 2, 4 (0xc28c4-0xc2b4c). */
/** @param {any} fx @param {any} t @param {any} i @param {any} v */
function trigWobble(fx, t, i, v) {
  const g1 = fxGetValue(fx, r16(t, 52), r16(t, 54), i);
  const g2 = fxGetValue(fx, r16(t, 56), r16(t, 58), i);
  return [i32(Math.imul(trigA(v), g1) + 0x7fff) >> 16, i32(Math.imul(trigB(v), g2) + 0x7fff) >> 16];
}

/** One running slot of PlayAnimation (0xc1f5c-0xc2714). */
/** @param {any} ctx */
function runSlot(ctx) {
  const { fx, t, an, i, speed, half } = ctx;
  const rt = fx.table[i & 255];
  const s36 = r16(t, 0x24);
  const s38 = r16(t, 0x26);
  const vdur = i32(umod(rt, i32(s38 + 1 - s36)) + s36);
  const life0 = sdiv(i32(vdur + half), speed);
  const life = life0 >= 1 ? life0 : 1;
  const tick = i32(r32(an, A.TICK) + 1);
  w32(an, A.TICK, tick);
  if (tick <= 0) {
    runSlotDelay(ctx, tick);
    return;
  }
  if (tick > life) {
    animClear(an, true);
    return;
  }
  const x0 = r32(an, A.X0);
  const y0 = r32(an, A.Y0);
  const [num, den] = runSlotEasing(ctx, tick, life);
  w32(an, A.X, i32(sdiv(Math.imul(i32(r32(an, A.TGTX) - x0), num), den) + x0));
  w32(an, A.Y, i32(sdiv(Math.imul(i32(r32(an, A.TGTY) - y0), num), den) + y0));
  runSlotVelocities(ctx, rt, tick, life);
  runSlotWobble(ctx, tick, life);
}

/**
 * Start-delay opacity arm of a running slot (tick <= 0).
 * @param {any} ctx
 * @param {any} tick
 */
function runSlotDelay(ctx, tick) {
  const { fx, t, begin, an, i } = ctx;
  const d = i32(-r32(an, A.DELAY));
  const e = i32(tick - r32(an, A.DELAY));
  const hd = (d + (d >>> 31)) >> 1;
  switch (t.b[0x1c]) {
    case 0: animSetOpacity(an, 0, 1, 1); break;
    case 2: animSetOpacity(an, 100, 1, 1); break;
    case 1:
    case 3: {
      if (begin.b[0] === 1) animSetOpacity(an, 0, i32(d - e), d);
      else animSetOpacity(an, t.b[0x1c] === 1 ? 0 : 100, e > hd ? i32(d - e) : e, hd);
      break;
    }
    case 4: animSetOpacity(an, 50 * Math.abs(smod(i32(i + e), 4) - 2), 1, 1); break;
    case 5: {
      const m = i32(i + e);
      const rv = m < 0 ? foldedRand(fx) : fx.table[m & 255];
      animSetOpacity(an, 50 * Math.abs((rv & 3) - 2), 1, 1);
      break;
    }
    default: break;
  }
}

/**
 * Easing numerator/denominator of a running slot, by kind byte 0x1d.
 * @param {any} ctx
 * @param {any} tick
 * @param {any} life
 * @returns {any}
 */
function runSlotEasing(ctx, tick, life) {
  let num = 0;
  let den = 0;
  switch (ctx.t.b[0x1d]) {
    case 0: num = tick; den = life; break;
    case 1: num = Math.imul(tick, tick); den = Math.imul(life, life); break;
    case 2:
      den = Math.imul(life, life);
      num = i32(Math.imul(tick - life, life - tick) + den);
      break;
    case 3: {
      const h = life >> 1;
      if (tick > h) {
        const a = i32(life - h);
        den = Math.imul(a, a) << 1;
        num = i32(Math.imul(tick - life, life - tick) + den);
      } else {
        den = Math.imul(h, h) << 1;
        num = Math.imul(tick, tick);
      }
      break;
    }
    case 4: {
      const h = life >> 1;
      if (tick > h) {
        const a = i32(life - h);
        const b = i32(tick - h);
        den = Math.imul(a, a) << 1;
        num = i32(Math.imul(b, b) + Math.imul(a, a));
      } else {
        const hh = Math.imul(h, h);
        den = hh << 1;
        num = i32(Math.imul(tick - h, h - tick) + hh);
      }
      break;
    }
    default: break;
  }
  return [num, den];
}

/**
 * Velocity accumulation, pull-target and fade of a running slot.
 * @param {any} ctx
 * @param {any} rt
 * @param {any} tick
 * @param {any} life
 */
function runSlotVelocities(ctx, rt, tick, life) {
  const { t, an, speed } = ctx;
  const s40 = r16(t, 0x28);
  const vA = i32(umod(rt, i32(r16(t, 0x2a) + 1 - s40)) + s40);
  if (vA !== 0) {
    const q = ldiv32(BigInt(i32(vA << 16)) * BigInt(speed), 1000n);
    const acc = i32(r32(an, A.VACC) + q);
    w32(an, A.VACC, acc);
    w32(an, A.VY, i32(r32(an, A.VY) + acc));
  }
  const s44 = r16(t, 0x2c);
  const vB = i32(umod(rt, i32(r16(t, 0x2e) + 1 - s44)) + s44);
  if (vB !== 0) {
    const ang = sdiv(i32(r32(an, A.ANGLE) << 10), 360);
    const p = BigInt(vB) * BigInt(speed);
    w32(an, A.VX, i32(r32(an, A.VX) + ldiv32(p * BigInt(trigA(ang)), 1000n)));
    w32(an, A.VY, i32(r32(an, A.VY) - ldiv32(p * BigInt(trigB(ang)), 1000n)));
  }
  if (vA !== 0 || vB !== 0) animSetTarget(an, i32(r32(an, A.VX) + 0x7fff) >> 16, i32(r32(an, A.VY) + 0x7fff) >> 16);
  const shape = t.b[1];
  const m9 = shape % 9;
  if (shape === 19 || (m9 >= 6 && m9 <= 8)) animPullTarget(an, tick, life);
  const b2 = t.b[2];
  animSetOpacity(an, i32(umod(rt, i32(t.b[3] + 1 - b2)) + b2), tick, life);
}

/**
 * Wobble components of a running slot (kinds 0..5), then the shared tail.
 * @param {any} ctx
 * @param {any} tick
 * @param {any} life
 */
function runSlotWobble(ctx, tick, life) {
  const { fx, t, an, i } = ctx;
  const k1e = t.b[0x1e];
  if (k1e === 0) return;
  const b8 = an.b[A.PACK];
  const pack = r32(an, A.PACK);
  let w1 = 0;
  let w2 = 0;
  switch (k1e) {
    case 1:
      [w1, w2] = trigWobble(fx, t, i, sdiv(Math.imul(b8 << 9, i32(life - tick)), life));
      break;
    case 2:
      [w1, w2] = trigWobble(fx, t, i, sdiv(i32(Math.imul(tick, b8) << 9), life));
      break;
    case 3: {
      const g = fxGetValue(fx, r16(t, 52), r16(t, 54), i);
      const x1 = sdiv(Math.imul(i32(Math.imul(tick, b8) << 1), g), life);
      w1 = pingPong(x1, g);
      const g2 = fxGetValue(fx, r16(t, 56), r16(t, 58), i);
      const y1 = sdiv(Math.imul(Math.imul(tick, b8), g2), life);
      w2 = pingPong(y1, g2);
      break;
    }
    case 4: {
      const v = sdiv(Math.imul((pack & 255) << 9, i32(tick + (pack >> 8))), life);
      [w1, w2] = trigWobble(fx, t, i, v);
      w2 = Math.abs(w2);
      break;
    }
    case 5: {
      const d1 = 7 + ((pack >> 8) & 15);
      const m1 = i32(Math.imul(sdiv(tick, d1), d1) + tick);
      const g = fxGetValue(fx, r16(t, 52), r16(t, 54), i);
      w1 = pingPong(sdiv(Math.imul(Math.imul(m1, b8 << 2), g), life << 1), g);
      const d2 = 7 + ((pack >> 12) & 15);
      const m2 = i32(Math.imul(sdiv(tick, d2), d2) + tick);
      const g2 = fxGetValue(fx, r16(t, 56), r16(t, 58), i);
      w2 = pingPong(sdiv(Math.imul(Math.imul(m2, b8 << 2), g2), life << 1), g2);
      break;
    }
    default: break;
  }
  wobbleTail(an, w1, w2, tick, life, k1e);
}

/** PartTarget::PlayAnimation(begin, speed) 0xc1adc: advances every animation
 *  slot of `t` one frame (spawn / start delay / eased move / velocities / fade
 *  / wobble / expiry, see spawnSlot + runSlot) and drains the stagger counter
 *  by `speed`. */
/** @param {any} fx @param {any} t @param {any} begin @param {any} speed */
export function playAnimation(fx, t, begin, speed) {
  const n = r32(t, 0x18);
  const half = (speed + (speed >>> 31)) >> 1;
  for (let i = 0; i < n; i += 1) {
    const an = t.anims[i];
    if (an.b[A.EXISTS] === 0) continue;
    if (an.b[A.RUN] !== 0) runSlot({ fx, t, begin, an, i, speed, half });
    else spawnSlot({ fx, t, begin, an, i, speed, half });
  }
  // @0xc1f40 reads the counter with ldrsh: a counter past 0x7fff drains to 0
  const left = r16(t, 0x3c) - speed;
  wu16(t, 0x3c, left < 0 ? 0 : left);
}
