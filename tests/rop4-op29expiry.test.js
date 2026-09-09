/** RoP4 op29 wall-clock expiry dispatch — CLOSED 2026-09-17.
 *
 * Owns: this file + tests/fixtures/rop4-op29expiry/. Reads (never writes):
 * src/game/rop4/*, every other fixture. No browser. No src/ writes. No sweep,
 * lane or browser walk — this file runs individually, by name.
 *
 * Standing UNKNOWN this closes: "op29's wall-clock expiry dispatch — banked,
 * never fired (no Draw tick)". Every native address below was re-verified
 * today from `.analysis/rop4/native/libroomofprey4.arm32` (Capstone 5.0.7,
 * file offset == vaddr; whole-binary `bl`-target sweep for the caller table),
 * not copied from notes. Corpus facts are re-measured live from
 * tests/fixtures/rop4-scenario/scenario.json against
 * tests/fixtures/rop4-op29expiry/expiry.json.
 *
 * Chain (address per step): op29 = SetParam1 0x1d arm @0x887c8 via case
 * @0x8b594 (slot 0x8ae88, width 3, epilogue mov r5,#1 @0x8b5a4 CONTINUE):
 * value = s16 LE (UM_ByteToInt16 @0x887d0), `ble @0x887e0` -> InsTimerOff
 * @0x91564 tail (@0x88874-888), else `smulbb x0x3e8 @0x887ec`, s8 event
 * (`ldrsb @0x887f4`), `bl InsTimerOn @0x91bd8 @0x88804` (limit strd @0x91be8,
 * runFlag := 1 @0x91bf4, wall clock @0x97f68, base @0x91c08/@0x91c28, event
 * strb @0x91c2c, tail InsTimerPause @0x91b28). Expiry: ProcInsTimer @0x91e4c
 * (runFlag gate @0x91e54-70, pause gate @0x91e78-88, 64-bit limit compare
 * @0x91e94-eb4) calls CheckAndDoEvent(-1, s16(event)) @0x88eb8 @0x91edc ->
 * DoEvent @0xa0010 (scene-local COND bank +0x18 @0xa003c) -> TickEvent
 * @0x8935c, then InsTimerOff @0x91564 @0x91ee4 (the one-shot: runFlag := 0
 * @0x91580, event := 0xff @0x91584-88). Sole caller @0x9672c (whole-binary
 * sweep: exactly one `bl` to @0x91e4c) sits in `GameFrame::PreRender`
 * @0x965d0 behind the `[gd+0x1929] != 0` gate @0x96720-28, EVERY frame.
 * H1 `op29-expiry-never-fires` CLOSED: the port pumps it per tick through
 * `RoP4GameSession.tickInsTimerB4` (clock-injected like `tickTimer4`; a
 * no-clock session stays frozen), dispatches the expiry through the shared
 * deferred tail, and the checkpoint carries the DGame remaining-u64 +
 * event-byte lanes. TickMovie-29 -> DEFAULT @0x86d30 (slot
 * 0x86afc+29*4 = 0x86b70, verified): no park on any contract.
 *
 * Reachability: the corpus expiry event is 3; cond-3 of scene 102 is the bare
 * ref F5 (dialogue/motions/bit-829 write, no ending-gate 39/42/118). F5's bit
 * write is the ONLY writer of event bit 829, which diverts scene-102 conds
 * 1/6/7/8/17/29 to earlier funcs — every one of which already drains
 * statically (zero fail-closed ops). NO count moves (36/40 purchased, 22/40
 * free, closure 153/107/32 stand).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import {
  ROP4_FUNCTION_ROUTES,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';
import { setSwitchEvent } from '../src/game/state.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const FIX = read('tests/fixtures/rop4-op29expiry/expiry.json');
const FP = read('tests/fixtures/rop4-greedyhead/fingerprints.json');
const reach2 = read('tests/fixtures/rop4-reach2/reach2.json');
const closure = read('tests/fixtures/rop4-entry-edges/closure.json');
const scenario = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));

const W = [...FUNCTION_WIDTHS_ROP4];
const s16 = (lo, hi) => {
  const w = (lo & 0xff) | ((hi & 0xff) << 8);
  return w > 32767 ? w - 65536 : w;
};

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function decodeFuncChunk(hex) {
  const b = Buffer.from(hex, 'hex');
  const out = [];
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    const ob = [...b.subarray(i, i + W[op])];
    i += W[op];
    out.push([op, ob]);
  }
  return out;
}

function decodeCorpusSites(op) {
  const out = [];
  const recs = scenario.scenes.map((r) => ['scene', r.id, r.functions.chunks])
    .concat(scenario.systemBanks.map((r) => ['bank', r.assetId, r.functions.chunks]));
  for (const [kind, id, chunks] of recs) {
    for (const c of chunks) {
      const ops = decodeFuncChunk(c.hex);
      ops.forEach(([o, ob], k) => {
        if (o === op) out.push({ kind, id, chunk: c.id, ops: ob, last: k === ops.length - 1 });
      });
    }
  }
  return out;
}

/** Harness: real scene-102 cond bank, stub funcs; marks run op65(n) (delay park). */
function scene102Harness(marks) {
  const s102 = scenario.scenes.find((r) => r.id === 102);
  const chunks = [];
  for (let id = 0; id < s102.functions.chunks.length; id += 1) {
    chunks.push({ id, hex: marks?.[id] ?? '4100' }); // op65(0): store + continue
  }
  return freshSession([{
    id: 900,
    imageId: 0,
    doors: [],
    functions: { count: chunks.length, chunks },
    conditions: s102.conditions,
    strings: { count: 0, entries: [] },
  }]);
}

// ---------- geometry ----------

test('rop4 op29expiry: native case address + width + run route', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[29].addr, 0x8b594); // SetParam1 twin word
  assert.equal(0x8ae14 + 29 * 4, 0x8ae88); // jump-table slot -> @0x8b594
  assert.equal(W[29], 3);
  assert.equal(ROP4_FUNCTION_ROUTES[29].route, 'run');
});

// ---------- corpus measurement (measure before theorising) ----------

test('rop4 op29expiry: single corpus site reproduces live (scene 102 F14)', () => {
  const live = decodeCorpusSites(29);
  assert.equal(live.length, 1);
  assert.deepEqual(
    live.map((s) => [s.kind, s.id, s.chunk, s.ops]),
    [['scene', 102, 14, [20, 0, 3]]],
  );
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const inScope = live.filter((s) => (s.kind === 'scene' ? reachS.has(s.id) : reachB.has(s.id)));
  assert.equal(inScope.length, 1, 'the arming site is reachable');
  assert.equal(FP.op29?.sites ?? 1, 1);
});

// ---------- arm semantics ----------

test('rop4 op29expiry: arm programs the 0x1900 block and continues', () => {
  const session = freshSession([synthMap(920, '1d140003')]);
  assert.equal(session.loadMap(920).wait, null); // mov r5,#1 @0x8b5a4
  // `InsTimerOn @0x91bd8` also stamps the wall base [gd+0x1918] (`bl
  // currentTime @0x91bfc`, `str @0x91c08`) and zeroes the rebase acc
  // [gd+0x1920] (`strd @0x91c28`) — the port stamps lazily on the first
  // tick with a live clock (stampMs null until then).
  // [rop4-parity-saves] InsTimerOn @0x91bd8 ends with InsTimerPause(0) @0x91c30 + tail
  // InsTimerPause(1) @0x91c40: the timer is ARMED PAUSED (`paused: 1`); state 3 runs it.
  assert.deepEqual(session.game.insTimerB4, { limitMs: 20000, eventId: 3, runFlag: 1, accMs: 0, stampMs: null, paused: 1 });
  assert.deepEqual(
    session.effects.find((e) => e.type === 'timerProgram' && e.opcode === 29),
    {
      type: 'timerProgram', mapId: 920, opcode: 29, operands: [20, 0, 3],
      value: 20, event: 3, limitMs: 20000, via: 'op29program',
    },
  );
  assert.equal(session.game.timerLatch4, -1, 'op29 never stores the +0xea latch');
  assert.deepEqual(
    [session.game.insTimer4.accMs, session.game.insTimer4.runFlag,
      session.game.insTimer4.durSs, session.game.insTimer4.expiryEvt],
    [0, 0, 0, 0],
    'op29 never touches the op44/45/46 cell block (bank separation)',
  );
});

test('rop4 op29expiry: stop arms clear runFlag and event (InsTimerOff @0x91564)', () => {
  for (const [id, hex] of [[921, '1d000003'], [922, '1dffff00']]) {
    const session = freshSession([synthMap(id, hex)]);
    assert.equal(session.loadMap(id).wait, null);
    // The full `InsTimerInit @0x91528` zero of the block (incl. acc + stamp).
    assert.deepEqual(session.game.insTimerB4, { limitMs: 0, eventId: -1, runFlag: 0, accMs: 0, stampMs: null, paused: 0 });
  }
  // (InsTimerInit @0x91528 zeroes the pause byte too: `paused: 0` after every stop)
});

// ---------- the pump: H1 `op29-expiry-never-fires` closed ----------

test('rop4 op29expiry: no clock stays frozen; a clock fires the expiry once through the tail', () => {
  // No clock injected: the wall pump NEVER guesses time (tick() without
  // nowMs leaves the block armed and silent).
  const frozen = freshSession([synthMap(923, '1d140003')]);
  frozen.loadMap(923);
  const before = frozen.effects.length;
  for (let i = 0; i < 50; i += 1) frozen.tick();
  assert.deepEqual(frozen.game.insTimerB4, { limitMs: 20000, eventId: 3, runFlag: 1, accMs: 0, stampMs: null, paused: 1 });
  assert.equal(frozen.effects.length, before, 'no expiry effect over 50 clockless ticks');
  assert.ok(!frozen.effects.some((e) => e.expired === true), 'no timerExpiry');
  assert.equal(frozen.snapshot().wait, null);
  // With a clock: PreRender pumps ProcInsTimer @0x91e4c EVERY frame (gate
  // @0x96720-28); the first tick stamps [gd+0x1918] (`currentTime @0x97f68`
  // lazy analog), elapsed walks wall-clock, and expiry fires at
  // `limit <= elapsed` (@0x91e94-0x91f44): CheckAndDoEvent(-1, s8[gd+0x190c])
  // @0x88eb8 @0x91edc deferred one frame (the tickTimer4/op45 idiom) +
  // InsTimerOff @0x91564 @0x91ee4 consumed at fire. The cond bank is EMPTY
  // here, so the dispatch is the native silent miss (scene 102's real target
  // is the bare ref F5 — proved live in the next test).
  // The entry C0 (bare ref F0) arms the timer; the bank holds no chunk id 3,
  // so the expiry dispatch is the native silent miss (scene 102's real
  // target is the bare ref F5 — proved live further down).
  const live = freshSession([synthMap(930, '1d140003')]);
  live.loadMap(930);
  live.tick(0); // stamp: elapsed 0
  assert.deepEqual([live.game.insTimerB4.stampMs, live.game.insTimerB4.runFlag], [0, 1]);
  live.tick(19999); // @0x91f44 bgt: limit > elapsed -> return arm
  assert.equal(live.effects.some((e) => e.type === 'insTimerExpiry'), false);
  assert.equal(live.game.insTimerB4.runFlag, 1);
  live.tick(20000); // limit <= elapsed: fire
  const fx = live.effects.find((e) => e.type === 'insTimerExpiry');
  assert.equal(fx.event, 3, 'the third operand is the expiry event id (@0x91c2c)');
  assert.equal(fx.via, 'procInsTimer');
  assert.deepEqual(live.game.insTimerB4, { limitMs: 0, eventId: -1, runFlag: 0, accMs: 0, stampMs: null, paused: 0 },
    'InsTimerOff @0x91564 consumed ONCE at fire (hit or miss — @0x91ee4 runs regardless)');
  assert.equal(live.rop4PendingGoto, 3);
  live.tick(20001); // the deferred tail dispatches (empty bank = silent miss)
  assert.equal(live.rop4PendingGoto, null);
  for (let i = 0; i < 10; i += 1) live.tick(30000 + i);
  assert.equal(live.effects.filter((e) => e.type === 'insTimerExpiry').length, 1,
    'one-shot: the consumed block never re-fires');
});

// ---------- timerLatch4 still has zero in-port readers ----------

test('rop4 op29expiry: timerLatch4 still has zero in-port readers', () => {
  // Behavioural, not textual: corrupt the banked latch to every return-class
  // value and show ticks + the cond-3 dispatch are bit-identical. (The native
  // clears +0xea := -1 @0x89578 on the op45 TickEvent path; the port's banked
  // value rides stale — unobservable, so no diff is proposed.)
  const run = (latch) => {
    const session = scene102Harness({ 5: '4101' });
    session.loadMap(900);
    session.game.timerLatch4 = latch;
    for (let i = 0; i < 5; i += 1) session.tick();
    const afterTicks = JSON.stringify([session.effects, session.snapshot().wait]);
    session.dispatchEvent(255, 3); // the op29 expiry edge, driven live
    return `${afterTicks}|${session.snapshot().wait}|${session.delayTicks}`;
  };
  const base = run(-1);
  for (const latch of [0, 1, 42]) assert.equal(run(latch), base, `latch ${latch} unobservable`);
});

// ---------- what the expiry dispatches and reaches ----------

test('rop4 op29expiry: expiry dispatches scene-local cond 3, which is the bare ref F5', () => {
  const s102 = scenario.scenes.find((r) => r.id === 102);
  const cond3 = s102.conditions.chunks.find((c) => c.id === 3);
  assert.equal(cond3.hex, '05'); // single byte < 0x80: func-ref, 5 < 69 valid
  // Driven live through the shared dynamic helper's exact callee
  // (dispatchEvent: DoEvent over the scene-local bank, miss = silent no-op).
  // F5 is marked op65(1): a delay park proves F5 — and only F5 — enqueued.
  const session = scene102Harness({ 5: '4101' });
  assert.equal(session.loadMap(900).wait, null);
  session.dispatchEvent(255, 3);
  assert.equal(session.snapshot().wait, 'delay');
  assert.equal(session.delayTicks, 1, 'cond 3 enqueued F5');
  session.tick();
  assert.equal(session.snapshot().wait, null);
  // Control: cond 4 is the bare ref F67 (stub op65(0)) — continues.
  const control = scene102Harness({ 5: '4101' });
  control.loadMap(900);
  control.dispatchEvent(255, 4);
  assert.equal(control.snapshot().wait, null, 'harness discriminates: F67 continues');
});

test('rop4 op29expiry: bit 829 diverts cond 1 from F4 to F3 (live diversion)', () => {
  // F14 (the arming chunk) writes bit 833 live; F5 (the expiry target) is the
  // ONLY writer of bit 829. Cond 1 = [829? F3] / [833? F4] / else F3: setting
  // 829 suppresses the F4 arm. Marks: F3 parks 1 tick, F4 parks 2.
  const run = (bits) => {
    const session = scene102Harness({ 3: '4101', 4: '4102' });
    session.loadMap(900);
    for (const b of bits) setSwitchEvent(session.game, b, 1);
    session.dispatchEvent(255, 1);
    return [session.snapshot().wait, session.delayTicks];
  };
  assert.deepEqual(run([]), ['delay', 1], 'neither bit: fall-through F3');
  assert.deepEqual(run([833]), ['delay', 2], 'live state (F14 wrote 833): F4');
  assert.deepEqual(run([829, 833]), ['delay', 1], 'expiry state: 829 diverts F4 -> F3');
});

test('rop4 op29expiry: every expiry-reachable func already drains — no count moves', () => {
  // Reachable set: F5 direct + the six 829-diverted funcs (conds 1/6/7/8/17/29;
  // cond 29 duplicates cond 8's windows). Each must hold zero fail-closed ops
  // (else firing would add a static edge the drain lacks) and no ending-gate
  // 39/42/118 (F50's op93s are implemented — route run — so they drain too).
  const s102 = scenario.scenes.find((r) => r.id === 102);
  const funcHex = (id) => s102.functions.chunks.find((c) => c.id === id).hex;
  const run = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  const fixtureOps = { 3: null, 5: FIX.expiryTarget.funcOps };
  for (const id of [3, 5, 8, 16, 20, 21, 22, 50]) {
    const ops = decodeFuncChunk(funcHex(id)).map(([o]) => o);
    if (fixtureOps[id]) {
      assert.deepEqual(
        decodeFuncChunk(funcHex(id)), fixtureOps[id].map(([o, ob]) => [o, ob]),
        `F${id} matches the fixture decode`,
      );
    }
    assert.ok(ops.every((o) => run.has(o)), `F${id} holds zero fail-closed ops`);
    assert.ok(ops.every((o) => o !== 39 && o !== 42 && o !== 118), `F${id} holds no ending-gate 39/42/118`);
  }
  // 36/40 purchased, 22/40 free, closure 153/107/32: nothing moves — since
  // H1 the port CAN fire (with a host clock), and every target drains.
});

// ---------- siblings, not clones ----------

test('rop4 op29expiry: op44 and op45 differ in cell block, return contract and park', () => {
  // op44 programs accMs/show on the 0x189a block and continues, latch untouched.
  const s44 = freshSession([synthMap(924, '2c140001')]);
  assert.equal(s44.loadMap(924).wait, null);
  assert.equal(s44.game.insTimer4.accMs, 20000);
  assert.equal(s44.game.timerLatch4, -1);
  assert.deepEqual(s44.game.insTimerB4, { limitMs: 0, eventId: 0, runFlag: 0, accMs: 0, stampMs: null });
  // op45 on an idle timer continues with the latch cleared (no-op consume).
  const s45 = freshSession([synthMap(925, '2d030000')]);
  assert.equal(s45.loadMap(925).wait, null);
  assert.equal(s45.game.timerLatch4, -1);
  assert.deepEqual(s45.game.insTimerB4, { limitMs: 0, eventId: 0, runFlag: 0, accMs: 0, stampMs: null });
  // op45 expiry is the ONLY timer that parks: acc 3000ms drained by 3s.
  const exp = freshSession([synthMap(926, '2d030000')]);
  exp.game.insTimer4.accMs = 3000;
  assert.equal(exp.loadMap(926).wait, 'yield');
  assert.equal(exp.game.timerLatch4, 0);
  // op30 (the 0x1900-block adjuster, zero corpus sites) fails closed at its
  // porch — it is not a second reader of op29's block in-port.
  const s30 = freshSession([synthMap(927, '1e000000')]);
  assert.throws(() => s30.loadMap(927), /unsupported function opcode 30.*8b900/);
});

// ---------- one-shot: native consumes on dispatch; H1 ports the consume ----------

test('rop4 op29expiry: one-shot — nothing re-arms, and the clockless port still holds', () => {
  // Native consumes on dispatch (CheckAndDoEvent @0x91edc then InsTimerOff
  // @0x91564 @0x91ee4: runFlag := 0, event := 0xff). H1 ports that consume
  // (`tickInsTimerB4` zeroes the block at fire); WITHOUT a clock the shape
  // to pin stays persistence — the arming effect is recorded exactly once
  // and the bank never moves across clockless ticks.
  const session = freshSession([synthMap(928, '1d140003')]);
  session.loadMap(928);
  const arming = session.effects.filter((e) => e.opcode === 29).length;
  assert.equal(arming, 1);
  for (let i = 0; i < 10; i += 1) {
    session.tick();
    assert.equal(
      session.effects.filter((e) => e.opcode === 29).length, arming,
      'no second transition: nothing re-arms, nothing expires while clockless',
    );
  }
  assert.deepEqual(session.game.insTimerB4, { limitMs: 20000, eventId: 3, runFlag: 1, accMs: 0, stampMs: null, paused: 1 });
});
