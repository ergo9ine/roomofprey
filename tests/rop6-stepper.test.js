/** RoP6 (회색도시 2) fixed guest clock proofs ([p6-TK]): the stepper that sits
 *  between requestAnimationFrame and the host tick, the ms clock the play loop
 *  reads, and the THEATER-blob bytes the 30 fps / 33 ms contract is cut from.
 *
 *  Guest cites: libmyst2.theater.5579f076.arm32 (PT_LOAD-mapped reads below);
 *  record `.analysis/rop6/audit/TK1-clock.md`. Bridge cites (classes.dex class
 *  #64 RetailFramePacer, .so `guestSetFps=30->33ms` @0x12c565) live in the
 *  record — the bridge files are not in the repo, so they are cited, not tested.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_GUEST_FPS,
  ROP6_FRAME_PERIOD_MS,
  ROP6_MAX_CATCH_UP,
  ROP6_NOMINAL_TICKS_PER_SECOND,
  createRoP6Stepper,
  createRoP6TickClock,
} from '../src/game/rop6/stepper.js';
import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');

// ---------------------------------------------------------------------------
// the contract constants and the guest bytes they are cut from
// ---------------------------------------------------------------------------

const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const TDV = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
// PT_LOAD map: [vaddr, memsz, fileoff, filesz, flags]
const TSEGS = (() => {
  const phoff = TDV.getUint32(0x1c, true);
  const phentsize = TDV.getUint16(0x2a, true);
  const phnum = TDV.getUint16(0x2c, true);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phentsize;
    if (TDV.getUint32(o, true) !== 1) continue;
    segs.push({ va: TDV.getUint32(o + 0x8, true), off: TDV.getUint32(o + 0x4, true), filesz: TDV.getUint32(o + 0x10, true), flags: TDV.getUint32(o + 0x18, true) });
  }
  return segs;
})();
const Tat = (va, n) => {
  for (const s of TSEGS) {
    if (va >= s.va && va + n <= s.va + s.filesz) return Buffer.from(TBIN.subarray(s.off + (va - s.va), s.off + (va - s.va) + n));
  }
  throw new Error(`T VA ${va.toString(16)}+${n} unmapped`);
};
const hex = (b) => b.toString('hex');
const u32at = (va) => Tat(va, 4).readUInt32LE(0);

const SET_GAME_FPS = 0x18f6ac;
const INIT_INSTANCE_CALL = 0x1923c8;

/** THUMB-2 32-bit branch target (BL / BLX imm / B.W T4), or null. */
function thumbBranchTarget(pc, w1, w2) {
  if ((w1 & 0xf800) !== 0xf000) return null;
  const isBl = (w2 & 0xd000) === 0xd000;
  const isBlx = (w2 & 0xd001) === 0xc000;
  const isBw = (w2 & 0xd000) === 0x9000;
  if (!isBl && !isBlx && !isBw) return null;
  const S = (w1 >> 10) & 1;
  const imm10 = w1 & 0x3ff;
  const J1 = (w2 >> 13) & 1;
  const J2 = (w2 >> 11) & 1;
  const imm11 = w2 & 0x7ff;
  const I1 = ~(J1 ^ S) & 1;
  const I2 = ~(J2 ^ S) & 1;
  let imm = (S << 24) | (I1 << 23) | (I2 << 22) | (imm10 << 12) | (imm11 << 1);
  if (S) imm -= 1 << 25;
  const base = isBlx ? ((pc + 4) & ~3) : pc + 4;
  return (base + imm) >>> 0;
}

test('stepper: the contract constants are the guest constants (30 fps, 1000/30 = 33 ms, catch-up 2)', () => {
  assert.equal(ROP6_GUEST_FPS, 30);
  assert.equal(ROP6_FRAME_PERIOD_MS, 33);
  assert.equal(ROP6_FRAME_PERIOD_MS, Math.trunc(1000 / ROP6_GUEST_FPS), 'cNixSystem::SetFps is an INTEGER division (__aeabi_idiv)');
  assert.equal(ROP6_MAX_CATCH_UP, 2);
  assert.ok(Math.abs(ROP6_NOMINAL_TICKS_PER_SECOND - 30.30303) < 1e-4);
});

test('guest bytes: InitInstance calls SetGameFps(this, 30, 1) — and it is the ONLY caller in the whole binary', () => {
  // InitInstance @0x192364: movs r3,#0x1e ; movs r2,#1 ; ... mov r1,r3 ; str r3,[r4,#0x20] ; bl SetGameFps
  assert.equal(hex(Tat(0x19237c, 2)), '1e23', 'movs r3,#0x1e @0x19237c');
  assert.equal(hex(Tat(0x19237e, 2)), '0122', 'movs r2,#1 @0x19237e (the permanent-set leg: no +0x24 save)');
  assert.equal(hex(Tat(0x192386, 2)), '1946', 'mov r1,r3 @0x192386');
  assert.equal(hex(Tat(0x1923c6, 2)), '2362', 'str r3,[r4,#0x20] @0x1923c6');
  const w1 = Tat(INIT_INSTANCE_CALL, 2).readUInt16LE(0);
  const w2 = Tat(INIT_INSTANCE_CALL + 2, 2).readUInt16LE(0);
  assert.equal(thumbBranchTarget(INIT_INSTANCE_CALL, w1, w2), SET_GAME_FPS, 'bl @0x1923c8 -> cGameManager::SetGameFps @0x18f6ac');
  // Whole-segment scan, both instruction sets: exactly ONE direct branch reaches SetGameFps,
  // so no menu / minigame / movie / title site ever retimes the game.
  const hits = [];
  for (const s of TSEGS) {
    if (!(s.flags & 1)) continue; // PF_X
    const seg = TBIN.subarray(s.off, s.off + s.filesz);
    const dv = new DataView(seg.buffer, seg.byteOffset, seg.byteLength);
    for (let i = 0; i + 4 <= seg.length; i += 2) {
      const pc = s.va + i;
      const t = thumbBranchTarget(pc, dv.getUint16(i, true), dv.getUint16(i + 2, true));
      if (t === SET_GAME_FPS) hits.push(`thumb:${pc.toString(16)}`);
    }
    for (let i = 0; i + 4 <= seg.length; i += 4) {
      const pc = s.va + i;
      const w = dv.getUint32(i, true);
      let imm = (w & 0xffffff) << 2;
      if (imm & (1 << 25)) imm -= 1 << 26;
      if (((w >>> 24) & 0x0e) === 0x0a && (w >>> 28) !== 0xf) { // ARM B/BL (cond != 1111)
        if (((pc + 8 + imm) >>> 0) === SET_GAME_FPS) hits.push(`arm:${pc.toString(16)}`);
      } else if ((w >>> 25) === 0x7d) { // BLX imm (cond 1111 101 H)
        if (((pc + 8 + imm + (((w >>> 24) & 1) << 1)) >>> 0) === SET_GAME_FPS) hits.push(`armblx:${pc.toString(16)}`);
      }
    }
  }
  assert.deepEqual(hits, [`thumb:${INIT_INSTANCE_CALL.toString(16)}`], 'SetGameFps has exactly one direct caller');
});

test('guest bytes: SetGameFps stores the rate at +0x20 and virtual-calls slot 6 of the system singleton (cNixSystem::SetFps: period = 1000/fps)', () => {
  assert.equal(
    hex(Tat(SET_GAME_FPS, 26)),
    '08b50ab9036a4362044b01627b441b68186803689b69984708bd',
    'push {r3,lr} ; cbnz r2 ; ldr r3,[r0,#0x20] ; str r3,[r0,#0x24] ; ... str r1,[r0,#0x20] ; ... ldr r3,[r3,#0x18] ; blx r3 ; pop {r3,pc}',
  );
  // gp_TarSystem GOT slot (literal 0x85f794 + pc 0x18f6bc = 0x9eee50 -> 0xa06830)
  assert.equal(u32at(0x18f6c8), 0x85f794);
  assert.equal(u32at(0x85f794 + 0x18f6bc), 0xa06830);
  // vtable slot 6 (offset 0x18 from the address point = vtable+8): cflSystem::SetFps is `bx lr`, cNixSystem::SetFps is the real one
  assert.equal(u32at(0x9e9848 + 6 * 4), 0x285675, 'cflSystem vtable slot 6 = SetFps');
  assert.equal(hex(Tat(0x285674, 2)), '7047', 'cflSystem::SetFps is a bare bx lr');
  assert.equal(u32at(0x9ea858 + 6 * 4), 0x297a4d, 'cNixSystem vtable slot 6 = cNixSystem::SetFps');
  // cNixSystem::SetFps @0x297a4c: mov.w r0,#0x3e8 ; blx __aeabi_idiv ; ... str r0,[r4,#0x64]
  assert.equal(hex(Tat(0x297a56, 4)), '4ff47a70', 'mov.w r0,#0x3e8 @0x297a56');
  const b1 = Tat(0x297a5c, 2).readUInt16LE(0);
  const b2 = Tat(0x297a5e, 2).readUInt16LE(0);
  assert.equal(thumbBranchTarget(0x297a5c, b1, b2), 0x80cab8, 'blx @0x297a5c -> __aeabi_idiv @0x80cab8');
  assert.equal(hex(Tat(0x297a68, 2)), '6066', 'str r0,[r4,#0x64] @0x297a68 (the 33 ms period)');
  assert.equal(Math.trunc(1000 / 30), 33);
});

// ---------------------------------------------------------------------------
// the stepper
// ---------------------------------------------------------------------------

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** rAF timestamps: `seconds` of a `hz` display, optional +/- jitter (monotonic). */
function rafStream(hz, seconds, { t0 = 0, jitterMs = 0, seed = 7 } = {}) {
  const n = Math.round(hz * seconds);
  const rnd = lcg(seed);
  const out = [];
  let prev = -Infinity;
  for (let i = 0; i < n; i += 1) {
    let t = t0 + (i * 1000) / hz + (jitterMs ? (rnd() * 2 - 1) * jitterMs : 0);
    if (t <= prev) t = prev + 0.001;
    out.push(t);
    prev = t;
  }
  return out;
}

function drive(stepper, stamps) {
  const perFrame = [];
  for (const t of stamps) perFrame.push(stepper.step(t));
  return perFrame;
}

// With a display gap <= one period the debt never exceeds the cap, so the drift-free
// accumulator grants exactly one tick at t0 plus one per whole period since.
const expectedTicks = (stamps, period = ROP6_FRAME_PERIOD_MS) => 1 + Math.floor((stamps[stamps.length - 1] - stamps[0]) / period);

test('stepper: EXACT tick counts over 10 s at 30 / 60 / 90 / 120 / 144 / 240 Hz refresh (same clock whatever the display)', () => {
  const seen = {};
  for (const hz of [30, 60, 90, 120, 144, 240]) {
    const stamps = rafStream(hz, 10);
    const st = createRoP6Stepper();
    const perFrame = drive(st, stamps);
    const total = perFrame.reduce((a, b) => a + b, 0);
    assert.equal(st.ticks, total, `${hz} Hz: the counter is the sum of the grants`);
    assert.equal(total, expectedTicks(stamps), `${hz} Hz: drift-free count = 1 + floor(span / 33 ms)`);
    assert.ok(Math.max(...perFrame) <= ROP6_MAX_CATCH_UP, `${hz} Hz: never above the catch-up cap`);
    assert.ok(Math.min(...perFrame) >= 0, `${hz} Hz: never negative`);
    assert.equal(st.forgiven, 0, `${hz} Hz: a steady display never forgives a stall`);
    const spanS = (stamps[stamps.length - 1] - stamps[0]) / 1000;
    const rate = (total - 1) / spanS;
    assert.ok(Math.abs(rate - 30) <= 1, `${hz} Hz: ${rate.toFixed(2)} ticks/s is 30 +/- 1`);
    seen[hz] = total;
  }
  // The whole point: every refresh grants the SAME number of ticks for the same real time
  // (303 = 1 + floor(9.97 s / 33 ms) for the 30/60/90/120/144/240 Hz streams alike).
  assert.deepEqual(new Set(Object.values(seen)), new Set([303]), JSON.stringify(seen));
});

test('stepper: a 60 Hz display ticks every other frame, a 30 Hz display every frame, 144 Hz about every 5th (never rounded up)', () => {
  const at60 = drive(createRoP6Stepper(), rafStream(60, 2));
  assert.equal(at60[0], 1, 'the first display frame starts the clock with one tick');
  const runs60 = at60.slice(1, 61).join('');
  assert.ok(/^(?:01|10|11|00)+$/.test(runs60), runs60);
  assert.ok(at60.slice(1, 121).filter((n) => n === 1).length >= 58, 'about one tick per two frames at 60 Hz');
  const at30 = drive(createRoP6Stepper(), rafStream(30, 10));
  assert.ok(at30.slice(1).every((n) => n === 1 || n === 2), 'a 30 Hz display (33.3 ms) always has a tick due');
  assert.equal(at30.filter((n) => n === 2).length, 3, '...and three frames in 10 s carry the owed 0.3 ms drift as a 2-tick frame');
  const at144 = drive(createRoP6Stepper(), rafStream(144, 2));
  const gaps = [];
  let since = 0;
  for (const n of at144.slice(1)) { since += 1; if (n) { gaps.push(since); since = 0; } }
  assert.ok(gaps.every((g) => g === 4 || g === 5), `144 Hz ticks every 4-5 display frames: ${[...new Set(gaps)].join(',')}`);
});

test('stepper: jitter does not change the count — the anchor is drift-free (+/-4 ms at 60 Hz, +/-2.5 ms at 144 Hz, seeded)', () => {
  for (const [hz, jitterMs] of [[60, 4], [144, 2.5], [90, 3], [120, 2]]) {
    for (const seed of [1, 2, 3]) {
      const stamps = rafStream(hz, 10, { jitterMs, seed });
      const st = createRoP6Stepper();
      const perFrame = drive(st, stamps);
      assert.equal(st.ticks, expectedTicks(stamps), `${hz} Hz jitter ${jitterMs} seed ${seed}`);
      assert.ok(Math.max(...perFrame) <= ROP6_MAX_CATCH_UP);
    }
  }
});

test('stepper: a stall is clamped to 2 ticks and the rest is FORGIVEN — no catch-up burst, the rate resumes at once', () => {
  const st = createRoP6Stepper();
  const before = rafStream(60, 2); // frames 0..1983 ms
  drive(st, before);
  const ticksBefore = st.ticks;
  assert.equal(ticksBefore, expectedTicks(before));
  const stallEnd = 2500; // a 517 ms hole in the rAF stream
  assert.equal(st.step(stallEnd), ROP6_MAX_CATCH_UP, 'the first frame after the stall grants exactly the cap');
  assert.equal(st.forgiven, 1, 'the ~13 owed periods beyond the cap were forgiven');
  assert.ok(stallEnd - st.anchor < ROP6_FRAME_PERIOD_MS && stallEnd - st.anchor >= 0, 'the anchor snaps to the last period boundary (next tick due within one period)');
  const after = rafStream(60, 1, { t0: stallEnd + 16.6667 });
  const perFrame = drive(st, after);
  assert.ok(Math.max(...perFrame) <= 1, 'no burst after the clamp: one tick per grant');
  const gained = perFrame.reduce((a, b) => a + b, 0);
  assert.ok(gained >= 29 && gained <= 31, `the rate resumes at once (${gained} ticks in the next second)`);
  assert.equal(st.ticks, ticksBefore + ROP6_MAX_CATCH_UP + gained);
  // a 60 s stall is the same: still 2 ticks, never 1,818
  const st2 = createRoP6Stepper();
  st2.step(0);
  assert.equal(st2.step(60000), ROP6_MAX_CATCH_UP);
  assert.equal(st2.ticks, 1 + ROP6_MAX_CATCH_UP);
});

test('stepper: hidden -> visible — paused while hidden, re-anchored on return, NO catch-up burst', () => {
  const st = createRoP6Stepper();
  drive(st, rafStream(60, 1)); // 1 s visible
  const ticksVisible = st.ticks;
  st.suspend();
  assert.equal(st.suspended, true);
  assert.equal(st.suspends, 1);
  // the page is hidden for 5 s while rAF keeps firing (headless / throttled) — nothing ticks
  const hidden = rafStream(60, 5, { t0: 1000 });
  assert.ok(drive(st, hidden).every((n) => n === 0), 'no ticks while hidden');
  assert.equal(st.ticks, ticksVisible);
  st.suspend(); // a second suspend is a no-op (visibilitychange + per-frame poll both call it)
  assert.equal(st.suspends, 1);
  st.resume();
  const back = rafStream(60, 1, { t0: 6000 });
  const perFrame = drive(st, back);
  assert.equal(perFrame[0], 1, 'the first visible frame grants ONE tick (a fresh anchor), never the 150 owed');
  assert.ok(Math.max(...perFrame) <= 1, 'no burst at any point after the return');
  const gained = perFrame.reduce((a, b) => a + b, 0);
  assert.ok(gained >= 30 && gained <= 31, `${gained} ticks in the first visible second`);
  assert.equal(st.forgiven, 0, 'a hidden pause is not a stall: nothing was forgiven');
  // rAF that STOPS entirely while hidden (the normal browser case) gives the same result
  const st2 = createRoP6Stepper();
  drive(st2, rafStream(60, 1));
  st2.suspend();
  st2.resume();
  assert.equal(st2.step(600000), 1, 'ten minutes later: one tick');
});

test('stepper: a clock that runs backwards re-anchors (one tick, no debt); non-finite timestamps are ignored', () => {
  const st = createRoP6Stepper();
  assert.equal(st.step(1000), 1);
  assert.equal(st.step(1033), 1);
  assert.equal(st.step(900), 1, 'time went backwards: re-anchor, never a negative debt');
  assert.equal(st.anchor, 900);
  assert.equal(st.step(Number.NaN), 0);
  assert.equal(st.step(undefined), 0);
  assert.equal(st.step(Infinity), 0);
  assert.equal(st.anchor, 900, 'ignored input leaves the state untouched');
  assert.equal(st.step(932), 0);
  assert.equal(st.step(933), 1);
});

test('stepper: a slow display (15 Hz = 66.7 ms) still reaches ~30 ticks/s with 2 per frame; 10 Hz is clamped to 20/s by name', () => {
  const at15 = createRoP6Stepper();
  const s15 = rafStream(15, 10);
  const p15 = drive(at15, s15);
  assert.equal(Math.max(...p15), ROP6_MAX_CATCH_UP);
  const rate15 = (at15.ticks - 1) / ((s15[s15.length - 1] - s15[0]) / 1000);
  assert.ok(rate15 >= 29 && rate15 <= 30.4, `${rate15.toFixed(2)} ticks/s`);
  const at10 = createRoP6Stepper();
  const s10 = rafStream(10, 10);
  const p10 = drive(at10, s10);
  assert.equal(p10[0], 1);
  assert.ok(p10.slice(1).every((n) => n === 2), 'a 100 ms display frame owes 3 periods: 2 granted, 1 forgiven');
  assert.equal(at10.ticks, 1 + 2 * (s10.length - 1), 'the game runs slow (20 ticks/s) rather than bursting');
  assert.equal(at10.forgiven, s10.length - 1);
});

test('stepper: options are validated; a custom period / cap works; reanchor() drops the anchor without counting a suspend', () => {
  assert.throws(() => createRoP6Stepper({ periodMs: 0 }), RangeError);
  assert.throws(() => createRoP6Stepper({ periodMs: -5 }), RangeError);
  assert.throws(() => createRoP6Stepper({ periodMs: Number.NaN }), RangeError);
  assert.throws(() => createRoP6Stepper({ maxCatchUp: 0 }), RangeError);
  assert.equal(createRoP6Stepper({ maxCatchUp: 0.4 }).maxCatchUp, 1, 'a fractional cap still grants one tick');
  const st = createRoP6Stepper({ periodMs: 50, maxCatchUp: 3 });
  assert.equal(st.periodMs, 50);
  assert.equal(st.maxCatchUp, 3);
  assert.equal(st.step(0), 1);
  assert.equal(st.step(200), 3, 'cap 3');
  st.reanchor();
  assert.equal(st.anchor, null);
  assert.equal(st.suspends, 0);
  assert.equal(st.step(10000), 1);
});

// ---------------------------------------------------------------------------
// the ms clock the play loop reads (VM delays run in guest time)
// ---------------------------------------------------------------------------

test('tick clock: +33 ms per read, never two equal reads (the loop discards a pinned constant), monotonic', () => {
  const c = createRoP6TickClock();
  const a = c.now();
  const b = c.now();
  assert.equal(b - a, ROP6_FRAME_PERIOD_MS);
  assert.notEqual(a, b);
  assert.equal(c.ms, b);
  const d = createRoP6TickClock({ startMs: 5, periodMs: 10 });
  assert.deepEqual([d.now(), d.now(), d.now()], [15, 25, 35]);
  assert.throws(() => createRoP6TickClock({ periodMs: 0 }), RangeError);
  // detached use (createRoP6PlayLoop stores `now` and calls it bare)
  const { now } = createRoP6TickClock({ startMs: 0 });
  assert.equal(now(), 33);
  assert.equal(now(), 66);
});

test('tick clock: the REAL play loop keeps the host clock (not its own default) and reads it exactly once per tick', async () => {
  const ASSETS6 = path.join(ROOT, 'public', 'assets6');
  const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
  const surface = { width: 1280, height: 768 };
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface });
  const clock = createRoP6TickClock({ startMs: 1000 });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface, now: clock.now });
  assert.equal(clock.ms, 1000 + 2 * ROP6_FRAME_PERIOD_MS, 'construction probes the clock twice (pinned-constant check) and KEEPS ours');
  loop.startBlock(2009);
  const N = 40;
  for (let i = 0; i < N; i += 1) loop.tick();
  assert.equal(clock.ms, 1000 + (2 + N) * ROP6_FRAME_PERIOD_MS, `${N} ticks advanced the clock by ${N} guest frames — one read per tick`);
  // a frozen constant would be replaced by the default (+33 ms per tick since [p6-VD]; it was +16 ms):
  // prove the contrast. Same rate as the host clock now, so the proof is WHICH clock is read (clock.ms
  // advances only when the loop reads ours), not the rate.
  let pinned = 5000;
  const loop2 = createRoP6PlayLoop({ boot, tables: boot.tables, surface, now: () => pinned });
  loop2.startBlock(2009);
  loop2.tick();
  loop2.tick();
  assert.equal(pinned, 5000, 'the pinned clock is never advanced by the loop (it is discarded for the default)');
});
