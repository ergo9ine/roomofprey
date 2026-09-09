/** RoP4 greedy-head: op45 (ins-timer TimerTimePlus), op119 (event costume),
 * op48 (item get). Owns: this file + tests/fixtures/rop4-greedyhead/.
 * Reads (never writes): src/game/rop4/*, every other fixture. No browser.
 * No src/ writes. Skip qa-static.
 *
 * Native ground (all `libroomofprey4.arm32`, Capstone 5.0.7 re-decode):
 * - op45 `TimerTimePlus` @0x8b5f0 (width 3): s16 amount x (t2==0 ? 0xff : 1)
 *   s8-wrapped delta into `GameData::TimerTimePlus @0x920a0`; return&0xff to
 *   `[evmgr+#0xea]`; CONTINUE iff return == 0xff else YIELD. TickMovie case
 *   45 @0x870a0 holds while s8(+0xea) != -1; TickEvent latch-0x2d @0x89554
 *   dispatches the expiry (event = gd+0x189c normalised by @0x91500, or fixed
 *   3 when the return was 1) via CheckAndDoEvent @0x88eb8 and clears +0xea
 *   to -1 — a dispatch-consumed latch (NEITHER op97's countdown NOR op81's
 *   cell hold). READER: TickMovie @0x870a0 + TickEvent @0x89554.
 * - op119 `ChangeEventCostume` @0x8b12c (width 2): guard charId <= 59
 *   (@0x9362c) else no-write; bit set/clear at gd+0x36e (@0x8ff2c,
 *   LSB-first) by (u8(t1)==1); second bit at gd+0x376 via @0x93578 with the
 *   @0xa70d8 host byte (guard <= 0xb3); UI tail @0x93e1c; unconditional
 *   YIELD, TickMovie-119 is out of range (> 0x75) so DEFAULT @0x86d30
 *   releases in one frame. No script/cond reader of the costume bits found
 *   (banked anyway: persistent gd state, exact layout, future image-fn
 *   readers) — the @0x93e1c UI bytes are effect-class.
 * - op48 `SetItemScript 0x30` @0x8b084 (width 1): @0x835f4 -> @0xa3b74
 *   writes the u8 item id into the first -1 of the 16 halfword slots at
 *   [0xb8obj+0x2e] (@0xa3b14 allocator); @0x95d6c appends the get-list entry
 *   + raises the popup; YIELD the skip flag, TickMovie case 48 @0x871d0
 *   holds while @0x7e904([g+0x8c]+0x16) != 0 (host/UI-dismissed park,
 *   skip releases via MovieSkip @0x86a30, release via @0x86df0). READER:
 *   cond 6 haveItem @0x8bcb8 -> @0xa3d00 -> @0xa3c6c reads the +0x2e slots.
 *   (Sibling op47 @0x8b09c CONTINUES; op48 YIELDS — the asymmetry is native.)
 *
 * Drain (measured live here, level DRAIN): today 45:+84, 119:+15, 48:+0
 * (ZERO — the op36 lesson); post-pending 45:+90, 119:+63, 48:+52; union
 * pending 1986 (greedy steps +90/+63/+54). Fixtures carry the numbers.
 *
 * RED-BY-DESIGN: the five `greedyhead VM:` tests drive the three ops on
 * today's VM and MUST fail (fail-closed halt naming the case address) until
 * the spec-scene/greedyhead.md VM diff lands. They assert behaviour, not
 * internals, so they pass unchanged once the diff lands.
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

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-greedyhead', 'fingerprints.json'), 'utf8'));
const DRAIN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-greedyhead', 'drain.json'), 'utf8'));
const DRAINJSON = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'), 'utf8'));
const COV = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));
const reach2 = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));

const W = [...FUNCTION_WIDTHS_ROP4];
const impl = new Set(COV.implementedOps);
// The ten queued diffs all landed: they are a subset of the merged set, so
// haveP == impl and the pending columns equal the today columns (absorbed).
const PENDING = [6, 36, 41, 50, 51, 52, 54, 68, 81, 103];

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

/** Queue synthetic chunk 0 of map `id` and pump (throws GameHaltError on halt).
 * NOTE: enterMap already pumps the entry chunk (C0 -> F0), so the op runs
 * exactly once inside enterMap — no manual queue (that would run it twice). */
function runChunk(session, id) {
  session.enterMap(id);
  return session.snapshot();
}

function decodeCorpusSites(op) {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const out = [];
  const recs = scenario.scenes.map((r) => [r.id, r.functions.chunks])
    .concat(scenario.systemBanks.map((r) => [`bank:${r.assetId}`, r.functions.chunks]));
  for (const [rid, chunks] of recs) {
    for (const c of chunks) {
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const ops = [...b.subarray(i, i + W[o])];
        i += W[o];
        if (o === op) out.push({ id: rid, chunk: c.id, ops });
      }
    }
  }
  return out;
}

// ---------- green: geometry + fingerprints ----------

test('rop4 greedyhead: native case addresses + widths for 45/46/47/48/49/119', () => {
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(45), 0x8b5f0); // TimerTimePlus porch, width 3
  assert.equal(at(46), 0x8b0e0); // ins-timer programmer (future op, not claimed here)
  assert.equal(at(47), 0x8b09c); // SetItemScript 0x2f, CONTINUE sibling
  assert.equal(at(48), 0x8b084); // SetItemScript 0x30, skip-flag yield
  assert.equal(at(49), 0x8b0b4); // item-bank direct write (future op, not claimed here)
  assert.equal(at(119), 0x8b12c); // ChangeEventCostume, unconditional yield
  assert.deepEqual([W[45], W[46], W[47], W[48], W[49], W[119]], [3, 3, 1, 1, 1, 2]);
  for (const op of [45, 48, 119]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op ${op} runs after the diff lands`);
  }
});

test('rop4 greedyhead: op45/op119/op48 operand fingerprints reproduce live', () => {
  for (const [op, key, bytes] of [[45, 'op45', 3], [119, 'op119', 2], [48, 'op48', 1]]) {
    const live = decodeCorpusSites(op);
    assert.equal(live.length, FP[key].sites, `op ${op} site count`);
    assert.ok(live.every((s) => s.ops.length === bytes), `op ${op} width ${bytes}`);
  }
  const live45 = decodeCorpusSites(45);
  const dom = (s, b) => {
    const m = new Map();
    for (const x of s) m.set(x.ops[b], (m.get(x.ops[b]) ?? 0) + 1);
    return Object.fromEntries([...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => [String(k), v]));
  };
  assert.deepEqual(dom(live45, 0), FP.op45.byte0);
  assert.deepEqual(dom(live45, 1), { 0: 161 });
  assert.deepEqual(dom(live45, 2), FP.op45.byte2);
  const live119 = decodeCorpusSites(119);
  assert.deepEqual(dom(live119, 1), FP.op119.flag);
  // Native guard @0x9362c admits charId <= 59 only; the corpus never touches it.
  assert.ok(live119.every((s) => s.ops[0] <= 59), 'all corpus op119 charIds pass the native guard');
  assert.ok(Math.max(...live119.map((s) => s.ops[0])) <= 47, 'corpus op119 charId max is 47');
  const live48 = decodeCorpusSites(48);
  assert.ok(live48.every((s) => s.ops[0] >= 1 && s.ops[0] <= 180), 'op48 item domain 1..180');
});

test('rop4 greedyhead: op45 scale-1 (add) sites are exactly the 5 fingerprinted', () => {
  const live = decodeCorpusSites(45).filter((s) => s.ops[2] === 1);
  assert.deepEqual(
    live.map((s) => [s.id, s.chunk, s.ops]),
    FP.op45.scale1_sites.map((s) => [s.id, s.chunk, s.ops]),
  );
});

// ---------- green: drain ----------

function buildBlockers() {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const chunks = new Map();
  const decode = (hex) => {
    const b = Buffer.from(hex, 'hex');
    const ops = [];
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      ops.push(op);
      i += W[op];
    }
    return ops;
  };
  for (const rec of scenario.scenes) {
    if (!reachS.has(rec.id)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decode(c.hex);
      chunks.set(`scene:${rec.id}:F${c.id}`, [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b));
    }
  }
  for (const rec of scenario.systemBanks) {
    if (!reachB.has(rec.assetId)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decode(c.hex);
      chunks.set(`bank:${rec.assetId}:F${c.id}`, [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b));
    }
  }
  return chunks;
}

const drainsUnder = (chunks, have) => {
  let n = 0;
  for (const bl of chunks.values()) if (bl.every((o) => have.has(o))) n += 1;
  return n;
};

const marginal = (chunks, have, op) => {
  let n = 0;
  for (const bl of chunks.values()) {
    if (bl.every((x) => have.has(x))) continue;
    if (bl.every((x) => have.has(x) || x === op)) n += 1;
  }
  return n;
};

test('rop4 greedyhead: marginal + union drain reproduces live on both baselines', () => {
  const chunks = buildBlockers();
  assert.equal(chunks.size, 4596);
  assert.equal(drainsUnder(chunks, impl), DRAIN.baseline_today);
  const haveP = new Set([...impl, ...PENDING]);
  assert.equal(drainsUnder(chunks, haveP), DRAIN.baseline_pending);
  assert.equal(drainsUnder(chunks, haveP), DRAINJSON.pending.drain);
  for (const op of [45, 119, 48]) {
    assert.equal(marginal(chunks, impl, op), DRAIN.marginal_today[String(op)], `op ${op} marginal today`);
    assert.equal(marginal(chunks, haveP, op), DRAIN.marginal_pending[String(op)], `op ${op} marginal pending`);
  }
  // All three ops are absorbed post-landing: nothing is blocked solely by
  // an implemented op, so every marginal is 0 and every union is the
  // baseline (pre-landing: +84/+15/+0 today, +90/+63/+52 pending).
  assert.deepEqual([DRAIN.marginal_today['45'], DRAIN.marginal_today['119'], DRAIN.marginal_today['48']], [0, 0, 0]);
  assert.equal(drainsUnder(chunks, new Set([...impl, 45])), DRAIN.union_today['45']);
  assert.equal(drainsUnder(chunks, new Set([...impl, 45, 119])), DRAIN.union_today['45+119']);
  assert.equal(drainsUnder(chunks, new Set([...impl, 45, 119, 48])), DRAIN.union_today['45+119+48']);
  assert.equal(drainsUnder(chunks, new Set([...haveP, 45])), DRAIN.union_pending['45']);
  assert.equal(drainsUnder(chunks, new Set([...haveP, 45, 119])), DRAIN.union_pending['45+119']);
  assert.equal(drainsUnder(chunks, new Set([...haveP, 45, 119, 48])), DRAIN.union_pending['45+119+48']);
});

// ---------- RED-BY-DESIGN: fail until the greedyhead.md VM diff lands ----------

test('greedyhead VM: op45 consume on an idle timer continues without halt (RED-BY-DESIGN)', () => {
  // `2d 03 00 00` = op45 amount 3, scale 0. Fresh ins-timer acc is 0, so
  // TimerTimePlus @0x920a0 takes the idle arm (returns 0xff) and the case
  // @0x8b5f0 CONTINUES (mov r5,#1 path). Today: fail-closed halt @0x8b5f0.
  const session = freshSession([synthMap(900, '2d030000')]);
  assert.doesNotThrow(() => runChunk(session, 900), 'op45 must not halt');
  const fx = session.effects.find((e) => e.opcode === 45);
  assert.ok(fx, 'op45 records its timer effect');
  assert.equal(session.snapshot().wait, null, 'idle-timer op45 continues (no wait)');
});

test('greedyhead VM: op45 expiry parks one frame and chains the timer event (RED-BY-DESIGN)', () => {
  // Pre-armed acc 3000ms, consume 3s (`2d 03 00 00` -> delta s8(3*0xff) = -3):
  // acc hits 0 -> return-0 arm -> +0xea := 0 -> YIELD; TickMovie-45 @0x870a0
  // holds one frame, TickEvent latch-0x2d @0x89554 dispatches (dur 0 -> the
  // @0x91500 normaliser clears the programmed event to 0xff = none) and the
  // next TickMovie releases. Port: wait 'yield' + timerExpiry effect.
  const session = freshSession([synthMap(901, '2d030000')]);
  assert.doesNotThrow(() => {
    // Arm BEFORE enterMap: enterMap pumps the entry chunk (C0 -> F0) itself.
    session.game.insTimer4.accMs = 3000;
    session.enterMap(901);
  }, 'op45 expiry must not halt');
  assert.equal(session.snapshot().wait, 'yield', 'expiry op45 yields one frame');
  const fx = session.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.ok(fx, 'op45 records the expiry');
  // [rop4-parity-saves] TickEvent @0x8959c reads u8[gd+0x189c] BEFORE `InitTimerTick @0x91500`
  // (`ldrb r6,[r2,r3] @0x895b4`, `bl @0x895b8`): the dispatched event is the cell AS PROGRAMMED
  // (this hand-armed bank holds 0), not the normalised 0xff the old port dispatched.
  assert.equal(fx.event, 0, 'hand-armed expiry dispatches the pre-normalisation event cell (0)');
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickEvent consumes the latch; TickMovie-45 releases');
});

test('greedyhead VM: op119 sets the costume bit and yields one frame (RED-BY-DESIGN)', () => {
  // `77 2e 01` = op119 charId 46, set. Native: gd+0x36e bit 46 := 1
  // (@0x8ff2c), unconditional yield, TickMovie-119 DEFAULT releases next tick.
  const session = freshSession([synthMap(902, '772e01')]);
  assert.doesNotThrow(() => runChunk(session, 902), 'op119 must not halt');
  assert.equal(session.snapshot().wait, 'yield', 'op119 yields exactly one frame');
  const fx = session.effects.find((e) => e.opcode === 119);
  assert.ok(fx, 'op119 records its costume effect');
  assert.deepEqual([fx.charId, fx.set], [46, true]);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie DEFAULT releases op119');
});

test('greedyhead VM: op48 banks the item (cond-6 readable) and queues the collect card (one yielded frame)', () => {
  // `30 01` = op48 item 1. Native @0x835f4 -> @0xa3b74 stores u8(1) in the
  // first -1 of the 16 +0x2e slots (@0xa3b14); the port mirrors it to the
  // shared itemSlots seam so cond 6 haveItem @0x8bcb8 reads it back, then
  // queues SetCollectPopup(0, id) (@0x886fc) and yields one frame ([rop4-parity-ui]: TickMovie-48 @0x871d0 releases on its first
  // tick, the pre-audit "host-dismissed itemPopup park" was non-native).
  const session = freshSession([synthMap(903, '3001')]);
  assert.doesNotThrow(() => runChunk(session, 903), 'op48 must not halt');
  assert.equal(session.snapshot().wait, 'yield', 'op48 yields one frame');
  assert.deepEqual(session.collectPopups4, [{ kind: 0, id: 1 }], 'the item card is queued');
  const fx = session.effects.find((e) => e.opcode === 48);
  assert.ok(fx, 'op48 records its item-get effect');
  assert.deepEqual([fx.item, fx.banked], [1, true]);
  // READER check: cond 6 haveItem(1) reads the banked cell back.
  assert.equal(session.evaluateCondition({ code: 6, operands: [1], offset: 0 }, 0), true);
});

test('greedyhead VM: op48 clears the skip byte (StopSkip) and yields even while skipping', () => {
  // [rop4-parity-ui] IncreaseItem @0x835f4 ends in StopSkip @0x7e72c; the op returns [+0x7c5] read afterwards (@0x8b094) = 0.
  const session = freshSession([synthMap(904, '3001')]);
  session.skipping = true;
  assert.doesNotThrow(() => runChunk(session, 904), 'op48 must not halt');
  assert.equal(session.skipping, false, 'StopSkip cleared the skip byte');
  assert.equal(session.snapshot().wait, 'yield');
  assert.equal(session.tick().wait, null);
});
