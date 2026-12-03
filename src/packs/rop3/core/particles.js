/** GAME-PACK 3 (RoP3) — the native particle system (ParticleOpen @0x86080,
 *  ParticleGenerate @0x85a14, ParticleOnIdle @0x85a78 and their internal_*
 *  helpers in .analysis/rop3/native/guest3.arm32), byte for byte. Two
 *  consumers: the cursor's "p/P_CUR" (Cursor_loadRes @0x374c8;
 *  Cursor_pressOkKey @0x35be8 bursts it, Map_drawMap @0x763cc idles it
 *  through Cursor_drawParticle @0x35310) and the cond-18 map pars
 *  (Objects_makeParObj @0x840c8 over "po/PAR_PO_%02d", idled by
 *  Objects_drawObject's kind-5 arm @0x83e18 through Objects_drawParticle
 *  @0x83f9c — parObjMake / parObjDraw at the end of this file).
 *
 *  Memory model: the 0x40-byte set header, the 0x48-byte emitter records and
 *  the 0x28-byte particle records are the native layouts (Uint8Arrays);
 *  pointers are replaced by array references. Verified call by call against
 *  the guest under Unicorn by tools/rop-audit/rop3-particle-cpu.py ->
 *  tests/rop3-parity-room-particles.test.js.
 *
 *  env: rand(lo, hi) UM_Rand @0x8f698, now() MC_knlCurrentTime (ms, BigInt
 *  or number), draw(emitter, x, y, alphaByte, arg) the set's callback.
 */

import { applyRoP3Patch } from './patches/policy.js';

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const u16 = (v) => v & 0xffff;

function idiv(a, b) {
  a |= 0; b |= 0;
  if (b === 0) return 0;
  return (a / b) | 0;
}

/** smull hi 32 of (x * m) as a signed int. */
function mulhi(x, m) {
  return Number((BigInt(x | 0) * BigInt(m | 0)) >> 32n) | 0;
}
/** trunc(x / 100) via the guest's 0x51eb851f / asr #5 sequence. */
const div100 = (x) => (mulhi(x, 0x51eb851f) >> 5) - (x >> 31);
/** trunc(x / 1000000) via 0x431bde83 / asr #18. */
const div1e6 = (x) => (mulhi(x, 0x431bde83) >> 18) - (x >> 31);
/** trunc(x / 10) via 0x66666667 / asr #2. */
const div10 = (x) => (mulhi(x, 0x66666667) >> 2) - (x >> 31);

/** sin_table @0xa8198 / cos_table @0xa81e0: 72 s8 entries, 5 degrees apart. */
export const ROP3_SIN_TABLE = Object.freeze([0, 9, 17, 26, 34, 42, 50, 57, 64, 71, 77, 82, 87, 91, 94, 97, 98, 99, 100, 99, 98, 97, 94, 91, 87, 82, 77, 71, 64, 57, 50, 42, 34, 26, 17, 9, 0, -9, -17, -26, -34, -42, -50, -57, -64, -71, -77, -82, -87, -91, -94, -97, -98, -99, -100, -99, -98, -97, -94, -91, -87, -82, -77, -71, -64, -57, -50, -42, -34, -26, -17, -9]);
export const ROP3_COS_TABLE = Object.freeze([100, 99, 98, 97, 94, 91, 87, 82, 77, 71, 64, 57, 50, 42, 34, 26, 17, 9, 0, -9, -17, -26, -34, -42, -50, -57, -64, -71, -77, -82, -87, -91, -94, -97, -98, -99, -100, -99, -98, -97, -94, -91, -87, -82, -77, -71, -64, -57, -50, -42, -34, -26, -17, -9, 0, 9, 17, 26, 34, 42, 50, 57, 64, 71, 77, 82, 87, 91, 94, 97, 98, 99]);
/** nSin_ @0x84f10 / nCos_ @0x84f84: (deg % 360) / 5 into the table. */
function trigIdx(deg) {
  const m = s16(deg - Math.imul(360, idiv(deg, 360)));
  return idiv(m, 5);
}
const nSin = (deg) => ROP3_SIN_TABLE[trigIdx(deg)] ?? 0;
const nCos = (deg) => ROP3_COS_TABLE[trigIdx(deg)] ?? 0;

/* ------------------------------------------------------------ byte cells */
const rd16 = (b, o) => b[o] | (b[o + 1] << 8);
const rd32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) | 0;
const wr16 = (b, o, v) => { b[o] = v & 0xff; b[o + 1] = (v >>> 8) & 0xff; };
const wr32 = (b, o, v) => { for (let i = 0; i < 4; i += 1) b[o + i] = (v >>> (8 * i)) & 0xff; };
const rd64 = (b, o) => (BigInt.asUintN(32, BigInt(rd32(b, o))) | (BigInt(rd32(b, o + 4)) << 32n));
const wr64 = (b, o, v) => { const x = BigInt.asIntN(64, BigInt(v)); wr32(b, o, Number(x & 0xffffffffn) | 0); wr32(b, o + 4, Number((x >> 32n) & 0xffffffffn) | 0); };

/* ------------------------------------------------------------ open */

/** ParticleOpen @0x86080(res): null for a type byte > 3. */
export function particleOpen(res) {
  const type = res[0];
  if (type > 3) return null;
  const set = { hdr: new Uint8Array(0x40), em: [null, null, null], parts: null };
  set.hdr[0] = type;
  const n = { 0: 1, 1: 2, 2: 3, 3: 2 }[s8(type)];
  for (let i = 0; i < n; i += 1) set.em[i] = new Uint8Array(0x48);
  const i16 = (o) => s16(res[o] | (res[o + 1] << 8));
  const i32 = (o) => (res[o] | (res[o + 1] << 8) | (res[o + 2] << 16) | (s8(res[o + 3]) << 24)) | 0;
  for (let e = 0, r = 1; e < n; e += 1, r += 0x34) {
    const m = set.em[e];
    wr16(m, 0, i16(r)); wr16(m, 2, i16(r + 2));
    wr32(m, 0x14, i32(r + 4)); wr32(m, 0x18, i32(r + 8));
    wr16(m, 0x10, i16(r + 0xc)); wr16(m, 0x28, i16(r + 0xe)); wr16(m, 0x2a, i16(r + 0x10));
    m[0x3c] = res[r + 0x12]; m[0x3d] = res[r + 0x13]; m[0x40] = res[r + 0x14];
    m[0x3e] = res[r + 0x15]; m[0x3f] = res[r + 0x16]; m[0x41] = res[r + 0x17]; m[0x22] = res[r + 0x18];
    wr16(m, 0x24, i16(r + 0x19)); wr16(m, 0x26, i16(r + 0x1b));
    m[0x1c] = res[r + 0x1d];
    wr16(m, 0x1e, i16(r + 0x1e)); wr16(m, 0x20, i16(r + 0x20));
    m[0x42] = res[r + 0x22];
    wr16(m, 0x2c, i16(r + 0x23)); wr16(m, 0x2e, i16(r + 0x25)); wr16(m, 0x30, i16(r + 0x27)); wr16(m, 0x32, i16(r + 0x29));
    m[0x43] = res[r + 0x2b];
    wr16(m, 0x34, i16(r + 0x2c)); wr16(m, 0x36, i16(r + 0x2e)); wr16(m, 0x38, i16(r + 0x30)); wr16(m, 0x3a, i16(r + 0x32));
  }
  const sum = (m) => s16(rd16(m, 0)) + s16(rd16(m, 2));
  let cap = 0;
  switch (s8(type)) {
    case 0: cap = sum(set.em[0]) * 2; break;
    case 1: { const a = sum(set.em[0]) + 1; cap = sum(set.em[1]) * a + a; break; }
    case 2: { const a = s16(rd16(set.em[1], 2)) + s16(rd16(set.em[1], 0)) + 1; const r2 = sum(set.em[0]) * a + a; const r3 = sum(set.em[2]) * a + a; cap = r3 >= r2 ? r3 : r2; break; }
    case 3: cap = (sum(set.em[0]) + sum(set.em[1])) * 2; break;
    default: break;
  }
  wr32(set.hdr, 0x24, cap);
  wr32(set.hdr, 0x20, 0);
  set.parts = new Uint8Array(Math.max(0, cap) * 0x28);
  return set;
}

/* ------------------------------------------------------------ positions */

function edgeStart(env, a, b, c, d) { // @0x85598
  const q = env.rand(0, 3) & 0xff;
  if (q === 0) return [u16(env.rand(a, c)), u16(b)];
  if (q === 1) return [u16(env.rand(a, c)), u16(d)];
  if (q === 2) { const y = u16(env.rand(b, d)); return [u16(a), y]; }
  if (q === 3) { const y = u16(env.rand(b, d)); return [u16(c), y]; }
  return null;
}

/** internal_ParticleGetStartPosition @0x8547c -> [x16, y16]. */
function startPos(env, type, a, b, c, d, prev) {
  switch (type) {
    case 0: return [u16(a), u16(b)];
    case 1: {
      if (a === c) env.rand(b, d); else env.rand(a, c); // drawn then discarded (@0x85574 / @0x856b0)
      return edgeStart(env, a, b, c, d) ?? prev;
    }
    case 2: case 4: {
      const ang = s16(env.rand(0, 0x167));
      let rad;
      if (type === 2) {
        env.rand(0, c); // discarded (@0x854d4)
        const r0 = env.rand(c, d);
        rad = ((r0 + (r0 >>> 31)) << 15) >> 16;
      } else {
        const r0 = env.rand(c, d);
        rad = s16(env.rand(0, (r0 + (r0 >>> 31)) >> 1));
      }
      const x = u16(div100(Math.imul(rad, nSin(ang))) + a);
      const y = u16(div100(Math.imul(nCos(ang), rad)) + b);
      return [x, y];
    }
    case 3: { const x = u16(env.rand(a, c)); const y = u16(env.rand(b, d)); return [x, y]; }
    case 5: return edgeStart(env, a, b, c, d) ?? prev;
    default: return prev;
  }
}

function edgeEnd(env, c, d, e, f) { // @0x85208
  const q = env.rand(0, 3) & 0xff;
  if (q === 0) return [u16(env.rand(c, e)), u16(d)];
  if (q === 1) return [u16(env.rand(c, e)), u16(f)];
  if (q === 2) { const y = u16(env.rand(d, f)); return [u16(c), y]; }
  if (q === 3) { const y = u16(env.rand(d, f)); return [u16(e), y]; }
  return null;
}

/** internal_ParticleGetEndPosition @0x8516c -> [x16, y16]. */
function endPos(env, type, x, y, c, d, e, f, prev) {
  switch (type) {
    case 0: return [u16(c), u16(d)];
    case 1: {
      if (c === e) env.rand(d, f); else env.rand(c, e);
      return edgeEnd(env, c, d, e, f) ?? prev;
    }
    case 2: {
      const ang = s16(env.rand(0, 0x167));
      const r0 = env.rand(e, f);
      const rad = ((r0 + (r0 >>> 31)) << 15) >> 16;
      return [u16(div100(Math.imul(rad, nSin(ang))) + c), u16(div100(Math.imul(nCos(ang), rad)) + d)];
    }
    case 3: { const xx = u16(env.rand(c, e)); const yy = u16(env.rand(d, f)); return [xx, yy]; }
    case 4: {
      const ang = s16(env.rand(0, 0x167));
      const r0 = env.rand(e, f);
      const fp = s16(env.rand(0, (r0 + (r0 >>> 31)) >> 1));
      const r4 = env.rand(e, f);
      const sx = div100(Math.imul(nSin(ang), r4 - fp));
      const r6 = env.rand(e, f);
      const sy = div100(Math.imul(nCos(ang), r6 - fp));
      return [u16(c + x + sx), u16(d + y + sy)];
    }
    case 5: return edgeEnd(env, c, d, e, f) ?? prev;
    default: return prev;
  }
}

/* ------------------------------------------------------------ generate */

/** internal_ParticleGenerate @0x856f4(set, emitter, x, y, count, spread):
 *  count < 0 = the emitter's own count (+0); a type-3 set spawns emitter 1
 *  right after emitter 0 (@0x859e8). */
function internalGenerate(env, set, emIdx, x, y, count, spread) {
  const h = set.hdr;
  const sl = u16(x); const sb = u16(y);
  let em = emIdx;
  for (;;) {
    const m = set.em[em];
    if (!m) return;
    if (count < 0) count = s16(rd16(m, 0));
    if (rd16(m, 0x2a) === 0) return;
    if (rd32(m, 0x18) <= 0) return;
    const n0 = rd32(h, 0x20);
    const room = rd32(h, 0x24) - n0;
    if (count >= room) count = room;
    const end = count + n0;
    let pos = [0, 0];
    let epos = [0, 0];
    for (let idx = s16(n0); idx < end; idx += 1) {
      const p = set.parts.subarray(idx * 0x28, idx * 0x28 + 0x28);
      p[0x22] = h[0]; p[0x23] = em & 0xff;
      const vel = (lo, hi, out) => {
        if (s16(rd16(m, hi)) === s16(rd16(m, lo))) { wr16(p, out, rd16(m, lo)); return; }
        const v = u16(env.rand(Math.abs(s16(rd16(m, lo))), Math.abs(s16(rd16(m, hi)))));
        wr16(p, out, s16(rd16(m, hi)) < 0 ? -v : v);
      };
      vel(0x1e, 0x20, 0x10);
      vel(0x24, 0x26, 0x12);
      pos = startPos(env, s8(m[0x42]), s16(rd16(m, 0x2c)), s16(rd16(m, 0x2e)), s16(rd16(m, 0x30)), s16(rd16(m, 0x32)), pos);
      wr16(p, 0x14, sl + pos[0]); wr16(p, 0x18, sl + pos[0]);
      wr16(p, 0x1a, sb + pos[1]); wr16(p, 0x1e, sb + pos[1]);
      epos = endPos(env, s8(m[0x43]), x, y, s16(rd16(m, 0x34)), s16(rd16(m, 0x36)), s16(rd16(m, 0x38)), s16(rd16(m, 0x3a)), epos);
      wr16(p, 0x16, sl + epos[0]);
      wr16(p, 0x1c, sb + epos[1]);
      p[0x24] = m[0x3c];
      const l0 = rd32(m, 0x14); const l1 = rd32(m, 0x18);
      wr32(p, 0, l0 === l1 ? l0 : env.rand(l0, l1));
      const d0 = rd16(m, 0x28); const d1 = rd16(m, 0x2a);
      const dur = d0 === d1 ? d0 : env.rand(d0, d1);
      wr32(p, 4, dur);
      if (dur < rd32(p, 0)) wr32(p, 0, dur);
      wr32(p, 8, 0);
      wr32(p, 0xc, spread > 0 ? idiv(Math.imul(idx - rd32(h, 0x20), spread), count) : 0);
      wr16(p, 0x20, 0);
    }
    wr32(h, 0x20, end);
    if (em === 0 && s8(h[0]) === 3) {
      wr32(h, 8, 1);
      em = 1;
      count = -1;
      spread = -1;
      continue;
    }
    return;
  }
}

/** ParticleGenerate @0x85a14(set, x, y, callback, arg): arms emitter 0 at
 *  (x, y), resets the clock, bursts emitter 0 (and 1 for a type-3 set). */
export function particleGenerate(env, set, x, y, arg = 0) {
  if (!set) return;
  const h = set.hdr;
  wr32(h, 0x30, 1); // the callback slot (Cursor_drawParticle) is live
  wr32(h, 4, 1);
  wr32(h, 0x34, arg);
  wr32(h, 0x2c, y);
  wr64(h, 0x38, 0);
  wr32(h, 0x28, x);
  wr32(h, 8, 0);
  wr32(h, 0xc, 0);
  internalGenerate(env, set, 0, x, y, -1, -1);
}

/** internal_RemoveParticle @0x850b0: the last record moves into the hole
 *  (every field but the 3 pad bytes), count - 1. */
function removeParticle(set, idx) {
  const h = set.hdr;
  const n = rd32(h, 0x20);
  const last = n - 1;
  if (idx !== last) {
    const dst = set.parts.subarray(idx * 0x28, idx * 0x28 + 0x28);
    const src = set.parts.subarray(last * 0x28, last * 0x28 + 0x28);
    for (let i = 0; i < 0x25; i += 1) dst[i] = src[i];
  }
  wr32(h, 0x20, n - 1);
}

/** internalParticlePaint @0x84ff8: the callback for every particle whose
 *  delay ran out, in index order. */
function paint(env, set) {
  const h = set.hdr;
  for (let i = 0; i < rd32(h, 0x20); i += 1) {
    const p = set.parts.subarray(i * 0x28, i * 0x28 + 0x28);
    if (rd32(p, 0xc) > 0) continue;
    if (rd32(h, 0x30) === 0) continue;
    env.draw(p[0x23], s16(rd16(p, 0x18)), s16(rd16(p, 0x1e)), p[0x24], rd32(h, 0x34));
  }
}

/** The clamped MC_knlCurrentTime delta for ParticleOnIdle @0x85a78 (ms, 64-bit
 *  signed): a zero stamp means no sample yet (dt 0); otherwise now - prev. */
function clampParticleDelta(now, prev, policy) {
  if (prev === 0n) return 0n;
  let dt = BigInt.asIntN(64, BigInt(now) - prev);
  if (dt < 0n && applyRoP3Patch(policy, 'ROP3-B24', 'particleOnIdle:monotonicDt', { dt: Number(dt) })) dt = 0n;
  return dt;
}

/** ParticleOnIdle @0x85a78(set): the emitter clocks, then every particle's
 *  move / fade / delay / age / death (+ the type-1/2 chain bursts), then the
 *  paint. Returns the live count (-1 for no set). */
export function particleOnIdle(env, set) {
  if (!set) return -1;
  const h = set.hdr;
  const dt = clampParticleDelta(BigInt(env.now()), rd64(h, 0x38), env?.policy ?? null);
  wr64(h, 0x38, BigInt(env.now()));
  const dtLo = Number(BigInt.asIntN(32, dt));
  for (let e = 0; e < 3; e += 1) {
    if (rd32(h, 4 + 4 * e) === 0) continue;
    const m = set.em[e];
    if (!m) continue;
    const I = BigInt(rd32(m, 0x18));
    const A = BigInt.asIntN(64, rd64(m, 8));
    const step = () => {
      let acc = BigInt.asIntN(64, rd64(m, 8) + dt);
      if (acc > BigInt(rd32(m, 0x18))) acc -= BigInt(rd32(m, 0x18));
      wr64(m, 8, acc);
    };
    let fire;
    if (A === 0n) fire = true;
    else if (A < I) fire = BigInt.asIntN(64, dt + A) > I;
    else fire = false;
    if (fire && s16(rd16(m, 2)) > 0) {
      const cnt = s16(rd16(m, 2));
      const sp = env.rand(rd32(m, 0x14), rd32(m, 0x18));
      internalGenerate(env, set, e, s16(rd16(h, 0x28)), s16(rd16(h, 0x2c)), cnt, sp);
    }
    step();
  }
  let count = rd32(h, 0x20);
  for (let i = 0; i < count; i += 1) {
    const p = set.parts.subarray(i * 0x28, i * 0x28 + 0x28);
    const age = rd32(p, 8);
    const x1 = s16(rd16(p, 0x16));
    const life = rd32(p, 4);
    const m = set.em[p[0x23]];
    const rem = life - age;
    let x = u16(idiv(Math.imul(rem, s16(rd16(p, 0x14))) + Math.imul(age, x1), life));
    wr16(p, 0x18, x);
    const y1 = s16(rd16(p, 0x1c));
    let y = idiv(Math.imul(rem, s16(rd16(p, 0x1a))) + Math.imul(age, y1), life);
    const age2 = Math.imul(age, age);
    y = u16(y + div1e6(Math.imul(s16(rd16(p, 0x10)), age2)));
    wr16(p, 0x1e, y);
    const p12 = rd16(p, 0x12);
    if (p12 !== 0 && m) {
      const term = div1e6(Math.imul(age2, s16(div10(s16(p12)))));
      switch (m[0x22]) {
        case 0: wr16(p, 0x1e, y - term); break;
        case 1: wr16(p, 0x18, x + term); break;
        case 2: wr16(p, 0x1e, y + term); break;
        case 3: wr16(p, 0x18, x - term); break;
        default: break;
      }
    }
    let f = u16(rd16(p, 0x20) + 1);
    wr16(p, 0x20, f);
    if (m && m[0x44] < s16(f)) wr16(p, 0x20, 0);
    // the fade byte +0x24 (@0x85d00-@0x85e70): arrived -> +0x3f; else by the
    // age percent of +0: > 100 - +0x41 -> +0x3e, > +0x40 -> +0x3d
    x = s16(rd16(p, 0x18));
    if (x === x1 && s16(rd16(p, 0x1e)) === y1) {
      if (m) p[0x24] = m[0x3f];
    } else if (m) {
      const pct = s16(idiv(Math.imul(age, 100), rd32(p, 0)));
      if (pct > 100 - m[0x41]) p[0x24] = m[0x3e];
      else if (pct > m[0x40]) p[0x24] = m[0x3d];
    }
    // the start delay +0xc burns down by dt; a live delay skips the age test
    const dly = rd32(p, 0xc);
    if (dly > 0) {
      const d2 = (dly - dtLo) | 0;
      wr32(p, 0xc, d2 < 0 ? 0 : d2);
      if (d2 > 0) continue;
    }
    // @0x85e80: the age / death test
    const plife = rd32(p, 0);
    let dead = false;
    if (age < plife) {
      const hi = Number(dt >> 32n);
      if (hi > 0 || (hi === 0 && dtLo !== 0)) {
        const nage = (age + dtLo) | 0;
        wr32(p, 8, nage);
        if (nage >= plife) {
          const t = rd16(p, 0x22);
          if (t === 1) {
            wr32(h, 8, 1);
            internalGenerate(env, set, 1, s16(rd16(p, 0x18)), s16(rd16(p, 0x1e)), -1, -1);
          } else if (t === 2) {
            wr32(h, 8, 1);
            wr32(h, 0xc, 1);
            internalGenerate(env, set, 1, s16(rd16(p, 0x18)), s16(rd16(p, 0x1e)), -1, -1);
            internalGenerate(env, set, 2, s16(rd16(p, 0x18)), s16(rd16(p, 0x1e)), -1, -1);
          }
          wr32(p, 8, rd32(p, 0));
          dead = true;
        }
      }
    } else dead = true;
    if (dead) {
      removeParticle(set, i);
      i -= 1;
      count -= 1;
    }
  }
  paint(env, set);
  return rd32(h, 0x20);
}

/* ------------------------------------------------- [P3-C10] cond-18 map pars */

/** Objects_makeParObj @0x840c8(x, y, po, spr), its particle half for one par
 *  record: x/y (strh into _cParObj, read back s16), the set
 *  ParticleOpen(UM_LoadRes "po/PAR_PO_%02d") @0x84150 (`res` null = no config
 *  staged: no set, the kind-5 arm never draws it), the _cSprPar cell's frame
 *  byte (+0x40, zeroed by SP_loadSprite @0x8ba4c when the cell loads) and the
 *  first burst ParticleGenerate(set, x, y, Objects_drawParticle, 0) @0x84178
 *  (UM_Rand draws: 30 for PAR_PO_00 at (140,140) under the test LCG). */
export function parObjMake(env, res, x, y) {
  const set = res ? particleOpen(res) : null;
  const rec = { x: s16(x), y: s16(y), set, frame: 0 };
  if (set) particleGenerate(env, set, rec.x, rec.y, 0);
  return rec;
}

/** Objects_drawObject's kind-5 arm @0x83e18-@0x83ec8 for ONE par whose
 *  option[5] (@0x83e20) and show [rec+0xa] (@0x83e3c) gates the caller
 *  passed. No set -> nothing (@0x83e74-@0x83e88). ParticleOnIdle @0x83e8c
 *  draws every live emitter-0 particle through Objects_drawParticle @0x83f9c
 *  (`subs r5,r1,#0; bne` @0x83fa8: emitters 1/2 never draw) =
 *  SP_drawSpriteEffSimple(_cSprPar[idx], motion 0, dir 0, &frame, px + ox,
 *  py + oy, 0x12, effect, alpha) @0x84030: the frame clamped by
 *  SP_drawSpriteEff (> maxFrame or < 0 -> 0) and written back @0x8af4c, then
 *  +1 @0x84040-@0x84044 (one counter per par, shared by its particles). A 0
 *  return (no live particle) regenerates the burst at the record's x/y
 *  (`subs ip,r0,#0; bne` @0x83e90, `b ParticleGenerate` @0x83ec8). `push`
 *  receives { frame, x, y, alpha, effect } per draw. Returns 1 when it
 *  regenerated. Unicorn-pinned: tests/rop3-parity-room-particles.test.js. */
export function parObjDraw(env, rec, { ox = 0, oy = 0, effect = -1, maxFrame = 0, hold = false } = {}, push = null) {
  if (!rec || !rec.set) return 0;
  const penv = {
    rand: env.rand,
    now: env.now,
    policy: env?.policy ?? null,
    draw: (e, px, py, alpha) => {
      if (e !== 0) return;
      const f = s8(rec.frame);
      const drawn = f > s8(maxFrame) || f < 0 ? 0 : f;
      if (push) push({ frame: drawn, x: px + ox, y: py + oy, alpha: alpha & 0xff, effect });
      rec.frame = (drawn + 1) & 0xff;
    },
  };
  if (hold) { paint(penv, rec.set); return 0; }
  if (particleOnIdle(penv, rec.set) !== 0) return 0;
  particleGenerate(penv, rec.set, rec.x, rec.y, 0);
  return 1;
}

/** ParticleTimeReset @0x850a0 (`strd 0,0 -> [set+0x38]` @0x850a8): the next
 *  ParticleOnIdle sees dt 0. Objects_makeParTimeReset @0x84068 runs it on
 *  every par set on GameFrame_Process's first-draw frame (@0x51f00). */
export function particleTimeReset(set) {
  if (set) wr64(set.hdr, 0x38, 0);
}
