/** RoP4 op45 return semantics — the last unmapped mechanism. Owns: this file +
  * tests/fixtures/rop4-op45/. Reads (never writes): src/game/rop4/*, every
  * other fixture. No browser. No src/ writes.
  *
  * Native ground: every address below was re-verified today from
  * `.analysis/rop4/native/libroomofprey4.arm32` (Capstone 5.0.7, file offset
  * == vaddr), not copied from notes. The porch (@0x8b5f0..@0x8b658) additionally
  * matches `native/disasm-onevent.txt:521-547` verbatim.
  *
  * op45 = ins-timer add/consume. Porch @0x8b5f0 (width 3, `[s16lo, s16hi, scale]`):
  * amount = s16 LE (@0x8b604-614 via UM_ByteToInt16 @0xd2818); k = (u8(scale)==0
  * ? 0xff : 1) (@0x8b618-62c); delta = s8(amount*k) (@0x8b630-63c lsl24/asr24
  * wrap); ret = TimerTimePlus(gd, delta) @0x920a0 (@0x8b640); [+0xea] := ret&0xff
  * (@0x8b648); r5 = (ret==0xff ? 1 : 0) (@0x8b64c-654) — CONTINUE iff 0xff.
  *
  * TimerTimePlus @0x920a0 returns: 0xff = still running or idle (add path
  * @0x920cc result > 0 -> @0x9216c; idle hi<0 or lo==0 -> @0x92168/6c/7c);
  * 1 = consumed to zero with s16[gd+0x189a]==-1 (@0x921c0: @0x92044 stop, mov #1);
  * 0 = consumed to zero with a programmed duration (@0x92134: @0x91cd8(gd,1) +
  * presentation call r1=-5, mov #0). Entry gates on the CURRENT acc (@0x920a8-6c:
  * hi>0, or hi==0 and lo!=0 -> add; else 0xff — so an add on an idle timer adds
  * NOTHING and still continues).
  *
  * READERS (both live in-guest, both verified by disassembly today):
  * - TickMovie case 45 @0x870a0: `ldrsb r3,[r4,#0xea]; cmn r3,#1; bne HOLD @0x86e10;
  *   b RELEASE @0x86d30` — holds while s8(+0xea) != -1, releases at -1.
  * - TickEvent latch-0x2d @0x89554: `ldrb r6,[r4,#0xea]`; 0 -> programmed path
  *   @0x8959c (`@0x91500` normaliser + writeback, then u8(gd+0x189c)); 1 -> fixed
  *   event 3 (@0x89560-68); else 0xff; clears +0xea := -1 (@0x89578: mvn r3,#0 +
  *   strb — the ONE-SHOT consume); CheckAndDoEvent(-1, event).
  * Writers of +0xea: op45 @0x8b648, TickEvent clear @0x89578, scene-init
  * `mvn r3,#0; strb [r4,#0xea]` @0x8bfd4/@0x8c4b0 (both verified).
  * Acc-bank readers (op45/op46 cell block): cond-12 @0x8bde0 (hi-word gate
  * @0x8be04 + @0x91c44 — verified), ProcInsTimer @0x91EDC / DrawTimer @0x92314 /
  * InsTimerTimePlus @0x91FD4 (trigger table, routeselect.md).
  *
  * VERDICT under the reader rule: STATE. The return latch is consumed by named
  * in-guest readers (a dispatch-consumed one-shot, neither op97's countdown nor
  * op81's open-ended hold); the acc/dur/expiry cells have cond-12 + Draw-side
  * readers. The @0x92148 (-5) presentation call and the @0x92044 stop UI
  * teardown are effect-class tails. The port banks the cells (insTimer4,
  * timerLatch4) and defers the expiry dispatch through the shared dynamic
  * helper — already running, so this closes the item and moves NO number.
  *
  * ANTI-CLONE (op45 is NOT op29/op44): op29 (SetParam1 0x1d arm @0x887c8) calls
  * InsTimerOn @0x91bd8 on the gd+0x1900 block and ALWAYS continues (TickMovie-29
  * -> DEFAULT, reader ProcInsTimer @0x91e4c is Draw-side wall-clock, never fires
  * in-port); op44 (0x2c arm) programs accMs/show and ALWAYS continues (latch never
  * armed). op45 is the ONLY one of the three whose return value parks the script
  * (yield + latch dispatch). Different callee, different cell block, different
  * park — pinned behaviourally below.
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
const SITES = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-op45', 'sites.json'), 'utf8'));
const FP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-greedyhead', 'fingerprints.json'), 'utf8'));
const reach2 = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));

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

/** enterMap pumps the entry chunk (C0 -> F0); the op runs exactly once inside. */
function runChunk(session, id) {
  session.enterMap(id);
  return session.snapshot();
}

function decodeCorpusSites(op) {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const out = [];
  const recs = scenario.scenes.map((r) => ['scene', r.id, r.functions.chunks])
    .concat(scenario.systemBanks.map((r) => ['bank', r.assetId, r.functions.chunks]));
  for (const [kind, id, chunks] of recs) {
    for (const c of chunks) {
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      const ops = [];
      while (i < b.length) {
        const o = b[i++];
        const w = W[o];
        const ob = [...b.subarray(i, i + w)];
        i += w;
        ops.push([o, ob]);
      }
      ops.forEach(([o, ob], k) => {
        if (o === op) out.push({ kind, id, chunk: c.id, ops: ob, last: k === ops.length - 1, opsInChunk: ops.map(([x]) => x) });
      });
    }
  }
  return out;
}

// ---------- geometry ----------

test('rop4 op45: native case address + width + run route', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[45].addr, 0x8b5f0); // TimerTimePlus porch
  assert.equal(W[45], 3);
  assert.equal(ROP4_FUNCTION_ROUTES[45].route, 'run');
});

// ---------- corpus measurement (measure before theorising) ----------

test('rop4 op45: site census reproduces live (161 sites, 122 reachable)', () => {
  const live = decodeCorpusSites(45);
  assert.equal(live.length, SITES.sites);
  assert.equal(live.length, FP.op45.sites);
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const reach = live.filter((s) => (s.kind === 'scene' ? reachS.has(s.id) : reachB.has(s.id)));
  assert.equal(reach.length, SITES.reachable);
  const amt = {};
  const scale = {};
  for (const s of live) {
    const a = String(s16(s.ops[0], s.ops[1]));
    amt[a] = (amt[a] ?? 0) + 1;
    scale[String(s.ops[2])] = (scale[String(s.ops[2])] ?? 0) + 1;
  }
  assert.deepEqual(amt, SITES.amount);
  assert.deepEqual(scale, SITES.scale);
  assert.ok(live.every((s) => s.ops[1] === 0), 'byte1 always 0: the s16 amounts are small seconds');
  const scale1 = live.filter((s) => s.ops[2] === 1)
    .map((s) => ({ kind: s.kind, id: s.id, chunk: s.chunk, ops: s.ops }));
  assert.deepEqual(scale1, SITES.scale1Sites);
  assert.deepEqual(
    scale1.map((s) => [s.id, s.chunk, s.ops]),
    FP.op45.scale1_sites.map((s) => [s.id, s.chunk, s.ops]),
  );
});

test('rop4 op45: chunk-finality + zero in-chunk op44/op46 co-occurrence (reachable)', () => {
  const live = decodeCorpusSites(45);
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const reach = live.filter((s) => (s.kind === 'scene' ? reachS.has(s.id) : reachB.has(s.id)));
  assert.equal(reach.filter((s) => s.last).length + reach.filter((s) => !s.last).length, reach.length);
  const finals = live.filter((s) => s.last).length;
  const mids = live.filter((s) => !s.last).length;
  assert.equal(finals, SITES.chunkFinal);
  assert.equal(mids, SITES.midChunk);
  // No reachable chunk programs the timer (op44) or the duration (op46) in the
  // same chunk as an op45 site: programmed-dur expiry never co-occurs in-chunk,
  // so live expiry chains are cross-chunk (op44 arms accMs, a later op45 drains).
  assert.ok(reach.every((s) => !s.opsInChunk.includes(44)), 'no reachable op45 chunk carries op44');
  assert.ok(reach.every((s) => !s.opsInChunk.includes(46)), 'no reachable op45 chunk carries op46');
});

// ---------- return contract: CONTINUE iff ret == 0xff ----------

test('rop4 op45: idle-timer consume continues, banks nothing, latch stays cleared', () => {
  // `2d 03 00 00`: amount 3, scale 0 -> delta s8(3*0xff) = -3. Fresh acc is 0,
  // so TimerTimePlus takes the idle arm (@0x92168/@0x9217c/@0x9216c -> 0xff) and
  // the porch CONTINUES (mov r5,#1 path @0x8b654).
  const session = freshSession([synthMap(910, '2d030000')]);
  runChunk(session, 910);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.insTimer4.accMs, 0);
  assert.equal(session.game.timerLatch4, -1); // strb 0xff; s8 view = cleared
  const fx = session.effects.find((e) => e.opcode === 45);
  assert.ok(fx && fx.delta === -3, 'consume delta recorded');
  assert.ok(!session.effects.some((e) => e.expired === true), 'no expiry on idle');
});

test('rop4 op45: running-timer consume continues with the acc debited', () => {
  const session = freshSession([synthMap(911, '2d030000')]);
  session.game.insTimer4.accMs = 30000;
  session.enterMap(911);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.insTimer4.accMs, 27000); // add path @0x920cc, result > 0 -> 0xff
  assert.equal(session.game.timerLatch4, -1);
});

test('rop4 op45: add on an idle timer is a no-op continue (native entry gate)', () => {
  // The @0x920a8-6c entry gates on the CURRENT acc: idle (hi==0, lo==0) takes
  // the 0xff arm WITHOUT adding — scale-1 does not arm a dead timer.
  const session = freshSession([synthMap(912, '2d0a0001')]);
  runChunk(session, 912);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.insTimer4.accMs, 0);
});

test('rop4 op45: add on a running timer tops up and continues', () => {
  const session = freshSession([synthMap(913, '2d0a0001')]);
  session.game.insTimer4.accMs = 30000;
  session.enterMap(913);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.insTimer4.accMs, 40000);
});

// ---------- return contract: expiry arms (ret 0 / ret 1) ----------

test('rop4 op45: unprogrammed expiry yields one frame, then dispatches the evt byte read BEFORE the normaliser (0)', () => {
  // acc 3000ms, consume 3s -> acc hits 0 -> @0x92120 region; dur default 0 is
  // not -1, so the @0x92134 arm returns 0; the @0x91500 normaliser then clears
  // the programmed event to 0xff. Porch YIELDs (movne r5,#0).
  // [rop4-parity-saves] The dispatched id is NOT 0xff: `TickEvent` latch-0x2d reads the event byte
  // `ldrb r6,[gd+0x189c] @0x895b4` BEFORE `bl GameData::InitTimerTick @0x895b8` normalises it, and `r6`
  // feeds `CheckAndDoEvent` afterwards (`b @0x8956c`) — so a never-programmed timer (expiryEvt 0)
  // dispatches event 0; the old pin (0xff) read the cell AFTER the normaliser.
  const session = freshSession([synthMap(914, '2d030000')]);
  session.game.insTimer4.accMs = 3000;
  session.enterMap(914);
  assert.equal(session.snapshot().wait, 'yield'); // TickMovie-45 @0x870a0 HOLD shape
  assert.equal(session.game.timerLatch4, 0); // strb ret&0xff @0x8b648
  const fx = session.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.ok(fx, 'expiry recorded');
  assert.equal(fx.event, 0);
  session.tick(); // TickEvent latch-0x2d @0x89554: dispatch (miss = no-op) + clear
  assert.equal(session.snapshot().wait, null);
  const n = session.effects.filter((e) => e.opcode === 45 && e.expired === true).length;
  session.tick();
  assert.equal(
    session.effects.filter((e) => e.opcode === 45 && e.expired === true).length, n,
    'ONE-SHOT: the consumed latch never re-dispatches (native clear @0x89578)',
  );
});

test('rop4 op45: programmed expiry dispatches the gd+0x189c event (ret-0 arm)', () => {
  // dur 30 (> 0, so @0x91500 passes it through) + expiryEvt 7: acc 3000 - 3000
  // -> 0 -> ret 0 (@0x92134-60) -> TickEvent @0x8959c dispatches event 7.
  const session = freshSession([synthMap(915, '2d030000')]);
  session.game.insTimer4.accMs = 3000;
  session.game.insTimer4.durSs = 30;
  session.game.insTimer4.expiryEvt = 7;
  session.enterMap(915);
  assert.equal(session.snapshot().wait, 'yield');
  const fx = session.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.equal(fx.event, 7);
  session.tick();
  assert.equal(session.snapshot().wait, null);
});

test('rop4 op45: dur -1 expiry dispatches fixed event 3 (ret-1 arm @0x921c0)', () => {
  // s16[gd+0x189a]==-1 takes @0x921c0 (@0x92044 stop + return 1); TickEvent
  // @0x89560-68 maps latch 1 -> fixed event 3.
  const session = freshSession([synthMap(916, '2d030000')]);
  session.game.insTimer4.accMs = 3000;
  session.game.insTimer4.durSs = -1;
  session.enterMap(916);
  assert.equal(session.snapshot().wait, 'yield');
  assert.equal(session.game.timerLatch4, 1);
  const fx = session.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.equal(fx.event, 3);
  session.tick();
  assert.equal(session.snapshot().wait, null);
});

// ---------- anti-clone: op45 is not op29/op44 ----------

test('rop4 op45: op29 and op44 always continue — only op45 parks on a return value', () => {
  // op29's corpus site shape `29(20,0,3)`: value 20s, expiry event 3. InsTimerOn
  // @0x91bd8 on the gd+0x1900 block; case epilogue mov r5,#1 CONTINUE.
  const s29 = freshSession([synthMap(917, '1d140003')]);
  runChunk(s29, 917);
  assert.equal(s29.snapshot().wait, null, 'op29 programs and continues (no latch, no yield)');
  assert.equal(s29.game.insTimerB4.limitMs, 20000);
  assert.equal(s29.game.insTimerB4.eventId, 3);
  assert.equal(s29.game.insTimer4.accMs, 0, 'op29 never touches the op44/45/46 cell block');
  // op44 program `44(20,0,show=1)`: accMs := 20000, CONTINUE, latch never armed.
  const s44 = freshSession([synthMap(918, '2c140001')]);
  runChunk(s44, 918);
  assert.equal(s44.snapshot().wait, null, 'op44 programs and continues (no latch, no yield)');
  assert.equal(s44.game.insTimer4.accMs, 20000);
  assert.equal(s44.game.timerLatch4, -1, 'op44 never stores the +0xea latch');
  // op45 on that programmed timer drains it and parks: the return-value park
  // neither sibling has.
  const s45 = freshSession([synthMap(919, '2d140000')]);
  s45.game.insTimer4.accMs = 20000;
  s45.enterMap(919);
  assert.equal(s45.snapshot().wait, 'yield', 'op45 expiry yields where op29/op44 continue');
  assert.equal(s45.game.insTimerB4.limitMs, 0, 'op45 never touches the op29 cell block');
});
