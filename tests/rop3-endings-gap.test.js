/** RoP3 endings gap: the ten endings with no frozen route, named + classified.
 *
 * Confirms the 20/30 figure against tests/rop3-routes.test.js's own frozen
 * set (never the synthesis), then pins one structural evidence chain per
 * missing ending so the four-way verdict (dead / missing-dispatch /
 * missing-surface / derivation-not-attempted) is data, not a count.
 *
 * Verdicts (see .analysis/packs23/rop3-endings.md for the full story):
 *   DEAD (genuinely unreachable: gate item has zero grant sources):
 *     E1 (item 33), E2 (item 36), E3 (item 63), E6 (item 64)
 *   DERIVATION GAP (writers / producers exist; the width-48 / depth-14 /
 *   60s beam never assembled the walk/clock chain — writer-present is NOT
 *   gate-satisfiable, so these stay UNPROVEN, never "reachable"):
 *     E7, E8, E9, E18, E21
 *   missing-dispatch: none. missing-surface: none.
 *
 *   E1 RECLASSIFIED 2026-09-17 (was: derivation gap): event120 <- 119 <-
 *   118 <- select112/113 <- 16/F13 <- cond-12 item 33, and item 33 has zero
 *   op37/op38 granters and is not starter inventory — the E2/E3/E6 bar.
 *   Confirmed live (enter 16, sprite 6: select112/113 and ev118/119/120 all
 *   stay 0). Pin moves 21/3/6 -> 21/4/5 on this alone.
 *   E9 CORRECTION 2026-09-17: the event104 writer (12/F31/c21) waits on
 *   select **64** (pred operands [16,0] -> idx 64), NOT select16 as the old
 *   narrative said; select64's writer is 12/F18/c14 (sprite14), gated on
 *   event102 + item21-armed — both have producers, so E9 stays unproven.
 *
 *   CORRECTION: these six were called "reachable in principle" on the strength
 *   of every WRITER being present. Writer-present is NOT gate-satisfiable, and
 *   that conflation is the same mistake E3 was mis-filed under before it was
 *   proven dead. A hand-traced lineage showed E7's 282 rung is DEAD at the
 *   E2/E3/E6 bar: 282's sole setter is 23/F14, whose cond-12 gate needs item 64,
 *   and item 64 has zero op37/38 granters — confirmed live (enter 23, sprite 5:
 *   282 stays 0, no minigame wait opens). The lineage dies at the rung's FIRST
 *   step on a verb-time gate, which is why the beam showed zero enter-gate
 *   rejects: the vetoes audit loader hops and this path never assembles one.
 *   So "reachable in principle" is unproven for all six, not established.
 *   E7 as a whole is not yet dead — event 62 has other requesters, but the only
 *   free one latches then wipes 62 in a single drain, leaving 7/F8 and 22/F21
 *   as its last unprobed carries.
 *
 * A future move of this pin means exactly one of: a new ending-N.json frozen
 * (gap derived, cold-replayed, veto-clean), or a gap re-proven DEAD with a
 * zero-source chain at the E2/E3/E6 bar (sole writer + sole gate pred +
 * raw byte scan + starter inventory + guard semantics). Anything else is drift.
 *
 * Static only: chunk offsets, op sites, writer counts, minigame tables.
 * No derivation runs, no browser, no src/ writes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadWorld, newSession, bankView, drain, producersOf, refsToFunc,
  dispatchOptions, sceneFunctions, endingSites, needsOfFunc, GATE_CODES,
  toS8, toS16,
} from './fixtures/rop3-routes/lib.mjs';
import { guardHolds } from './fixtures/rop3-routes/guards.mjs';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const R3FIX = path.join(ROOT, 'fixtures', 'rop3-routes');
const world = loadWorld();
const SITES = endingSites(world);
const derived = JSON.parse(fs.readFileSync(path.join(R3FIX, 'derived.json'), 'utf8'));

const frozenIds = () => {
  const out = [];
  for (let id = 0; id < 30; id += 1) {
    if (fs.existsSync(path.join(R3FIX, `ending-${id}.json`))) out.push(id);
  }
  return out;
};

const site1 = (id) => {
  const s = SITES.get(id);
  assert.ok(s && s.length === 1, `ending ${id}: exactly one op18/op95 site expected`);
  return s[0];
};

/** All op37/op38 acquisition writers of an item id across the scenario bytes. */
const itemGranters = (id) => {
  const out = [];
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        if (i.opcode === 37 && (i.operands[0] & 0xff) === id) out.push(`sc${sceneId}/F${fid}/op37`);
        if (i.opcode === 38 && toS8(i.operands[0]) === id) out.push(`sc${sceneId}/F${fid}/op38`);
      }
    }
  }
  return out;
};

const mgLatch = (id) => {
  const s = [];
  ROP3_PACK.minigames.successSwitches.forEach((v, i) => { if (v === id) s.push(`S${i}`); });
  ROP3_PACK.minigames.failureSwitches.forEach((v, i) => { if (v === id) s.push(`F${i}`); });
  return s;
};

test('20/30 confirmed against the frozen set (not the synthesis)', () => {
  // [SB-17 U-Z1] ending 11 was re-frozen UNREACHED: scene 60 F0 hides zone 8
  // (43(4,1,0) -> Objects_setShow _cEvtZone +0xa @0x8368c, read by
  // Cursor_checkObject), and its re-show (F6) is gated by event 416 whose sole
  // writer (60/F5) needs cond-12 item 101 — the old route tapped a hidden zone.
  const frozen = frozenIds();
  assert.equal(frozen.length, 20, `frozen ending-N.json count is ${frozen.length}, not 20`);
  const missing = [...Array(30).keys()].filter((id) => !frozen.includes(id));
  assert.deepEqual(missing, [1, 2, 3, 6, 7, 8, 9, 11, 18, 21], 'the ten unfrozen endings');
  assert.equal(derived.total, 30);
  assert.equal(derived.reached, 20);
  const reached = Object.entries(derived.endings)
    .filter(([, r]) => r.status === 'REACHED').map(([id]) => Number(id)).sort((a, b) => a - b);
  assert.deepEqual(reached, frozen, 'derived REACHED == frozen on disk (no orphan / no silent drop)');
  for (const id of missing) assert.equal(derived.endings[id].status, 'UNREACHED');
});

test('pack 2 control: 30/30 frozen next door', () => {
  const dir = path.join(ROOT, 'fixtures', 'rop2-routes');
  let n = 0;
  for (let id = 0; id < 30; id += 1) if (fs.existsSync(path.join(dir, `ending-${id}.json`))) n += 1;
  assert.equal(n, 30, 'pack 2 keeps every ending frozen while pack 3 is missing ten');
});

test('E2 is DEAD: gate item 36 has zero grant sources', () => {
  const site = site1(2);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [31, 41, 301, 18]);
  assert.deepEqual(needsOfFunc(world, 31, 41), [{ kind: 'select', idx: 85, condChunk: 25 }]);
  const selW = producersOf(world, { kind: 'select', idx: 85 });
  assert.equal(selW.length, 1, 'select85 has exactly one writer');
  assert.deepEqual([selW[0].scene, selW[0].funcChunk, selW[0].condChunk], [31, 10, 5]);
  assert.deepEqual(selW[0].dispatch, [{ kind: 'door', ev: 5 }]);
  const refs10 = refsToFunc(world).get(31)?.get(10) ?? [];
  assert.ok(refs10.some((r) => r.condChunk === 5
    && r.preds.some((p) => p.code === 2)), 'F10 needs event144');
  const evW = producersOf(world, { kind: 'event', id: 144 });
  assert.equal(evW.length, 1, 'event144 has exactly one writer');
  assert.deepEqual([evW[0].scene, evW[0].funcChunk, evW[0].condChunk], [31, 9, 5]);
  const refs9 = refsToFunc(world).get(31)?.get(9) ?? [];
  const gate9 = refs9.find((r) => r.condChunk === 5);
  assert.ok(gate9.preds.some((p) => p.code === 2
    && toS16(p.operands[0], p.operands[1]) === 138), 'F9 needs event138 (ungated writer sc31/F4 exists)');
  assert.ok(producersOf(world, { kind: 'event', id: 138 }).length > 0);
  const itemPred = gate9.preds.find((p) => p.code === 12);
  assert.ok(itemPred && (itemPred.operands[0] & 0xff) === 36, 'F9 also gates on cond-12 item 36');
  assert.deepEqual(itemGranters(36), [], 'zero op37/op38 granters of item 36 in the scenario bytes');
  assert.deepEqual(mgLatch(36), [], 'no minigame latches item-adjacent event 36 either');
  const s = newSession(world);
  s.loadMap(0);
  drain(s);
  assert.ok(!bankView(s).inventory.includes(36), 'item 36 is not starter inventory');
  assert.equal(guardHolds({ code: 12, operands: [36] }, bankView(s)), false,
    'cond-12(36) can only hold with item 36 armed, which is unobtainable');
});

test('E6 is DEAD: gate item 64 has zero grant sources', () => {
  const site = site1(6);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [23, 30, 96, 18]);
  assert.deepEqual(needsOfFunc(world, 23, 30), [{ kind: 'select', idx: 200, condChunk: 11 }]);
  const selW = producersOf(world, { kind: 'select', idx: 200 });
  assert.equal(selW.length, 1, 'select200 has exactly one writer');
  assert.deepEqual([selW[0].scene, selW[0].funcChunk, selW[0].condChunk], [23, 23, 9]);
  assert.deepEqual(selW[0].dispatch, [{ kind: 'sprite', ev: 9 }]);
  const refs23 = refsToFunc(world).get(23)?.get(23) ?? [];
  const gate = refs23.find((r) => r.condChunk === 9);
  assert.equal(gate.preds.length, 1, 'F23 has a single gate predicate');
  assert.equal(gate.preds[0].code, 12, 'that predicate is cond-12');
  assert.equal(gate.preds[0].operands[0] & 0xff, 64, 'on item 64');
  assert.deepEqual(itemGranters(64), [], 'zero op37/op38 granters of item 64 in the scenario bytes');
  const s = newSession(world);
  s.loadMap(0);
  drain(s);
  assert.ok(!bankView(s).inventory.includes(64), 'item 64 is not starter inventory');
});

test('E1 is DEAD: gate item 33 has zero grant sources (same shape as E2/E3/E6)', () => {
  const site = site1(1);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [16, 17, 112, 18]);
  const gates = needsOfFunc(world, 16, 17);
  assert.ok(gates.some((n) => n.kind === 'event' && n.id === 120), 'site gates on event120');
  assert.ok(gates.some((n) => n.kind === 'charhp' && n.id === 0), 'site gates on char0 HP');
  const w120 = producersOf(world, { kind: 'event', id: 120 });
  assert.equal(w120.length, 1);
  assert.deepEqual([w120[0].scene, w120[0].funcChunk, w120[0].condChunk], [16, 5, 3]);
  assert.deepEqual(dispatchOptions(world, 16, 3), [], 'chunk 3 is the timer-expiry dispatch (no static verb)');
  const refs5 = refsToFunc(world).get(16)?.get(5) ?? [];
  assert.ok(refs5.some((r) => r.condChunk === 3
    && r.preds.some((p) => p.code === 2 && toS16(p.operands[0], p.operands[1]) === 119)),
  'the event120 writer waits on event119');
  const w119 = producersOf(world, { kind: 'event', id: 119 });
  assert.equal(w119.length, 1, 'event119 has a writer');
  assert.deepEqual([w119[0].scene, w119[0].funcChunk, w119[0].condChunk], [16, 4, 3]);
  // event118's ONLY writers (F36/F37, chunk 19) each carry a SINGLE gate
  // pred: select112 / select113. Both selects' SOLE writer is 16/F13 (c6,
  // sprite6-dispatchable) whose SOLE gate pred is cond-12 item 33.
  const w118 = producersOf(world, { kind: 'event', id: 118 });
  assert.equal(w118.length, 2, 'event118 has exactly two writers');
  assert.ok(w118.every((p) => p.scene === 16 && p.condChunk === 19));
  const refs36 = refsToFunc(world).get(16)?.get(36) ?? [];
  const refs37 = refsToFunc(world).get(16)?.get(37) ?? [];
  assert.equal(refs36.length, 1);
  assert.equal(refs37.length, 1);
  assert.equal(refs36[0].preds.length, 1, 'F36 has a single gate predicate');
  assert.equal(refs37[0].preds.length, 1, 'F37 has a single gate predicate');
  const w112 = producersOf(world, { kind: 'select', idx: 112 });
  const w113 = producersOf(world, { kind: 'select', idx: 113 });
  assert.equal(w112.length, 1, 'select112 has exactly one writer');
  assert.equal(w113.length, 1, 'select113 has exactly one writer');
  assert.deepEqual([w112[0].scene, w112[0].funcChunk, w112[0].condChunk], [16, 13, 6]);
  assert.deepEqual([w113[0].scene, w113[0].funcChunk, w113[0].condChunk], [16, 13, 6]);
  assert.deepEqual(dispatchOptions(world, 16, 6), [{ kind: 'sprite', ev: 6 }]);
  const refs13 = refsToFunc(world).get(16)?.get(13) ?? [];
  assert.equal(refs13.length, 1);
  assert.equal(refs13[0].preds.length, 1, 'F13 has a single gate predicate');
  assert.equal(refs13[0].preds[0].code, 12, 'that predicate is cond-12');
  assert.equal(refs13[0].preds[0].operands[0] & 0xff, 33, 'on item 33');
  assert.deepEqual(itemGranters(33), [], 'zero op37/op38 granters of item 33 in the scenario bytes');
  const s = newSession(world);
  s.loadMap(0);
  drain(s);
  assert.ok(!bankView(s).inventory.includes(33), 'item 33 is not starter inventory');
  assert.equal(guardHolds({ code: 12, operands: [33] }, bankView(s)), false,
    'cond-12(33) can only hold with item 33 armed, which is unobtainable');
  // Live: enter 16, fire the sprite-6 verb; the gate fails so select112/113
  // never set and the whole 118 -> 119 -> 120 ladder stays 0.
  const live = newSession(world);
  live.loadMap(16);
  drain(live);
  live.inspect(6);
  drain(live);
  const b = bankView(live);
  const bits2 = (arr, id) => (((arr ?? [])[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;
  const bit1 = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
  assert.equal(bits2(b.select, 112), 0, 'live: sprite6 leaves select112 unset');
  assert.equal(bits2(b.select, 113), 0, 'live: sprite6 leaves select113 unset');
  assert.equal(bit1(b.events, 118), 0, 'live: event118 stays 0');
  assert.equal(bit1(b.events, 119), 0, 'live: event119 stays 0');
  assert.equal(bit1(b.events, 120), 0, 'live: event120 stays 0');
});

test('E3 is DEAD: gate item 63 has zero grant sources (same shape as E2/E6)', () => {
  const site = site1(3);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [32, 44, 123, 18]);
  assert.deepEqual(needsOfFunc(world, 32, 44), [{ kind: 'select', idx: 88, condChunk: 15 }]);
  const selW = producersOf(world, { kind: 'select', idx: 88 });
  assert.equal(selW.length, 1, 'select88 has exactly one writer');
  assert.deepEqual([selW[0].scene, selW[0].funcChunk, selW[0].condChunk], [32, 8, 3]);
  const w156 = producersOf(world, { kind: 'event', id: 156 });
  assert.equal(w156.length, 1, 'event156 has exactly one writer');
  assert.deepEqual([w156[0].scene, w156[0].funcChunk, w156[0].condChunk], [32, 12, 5]);
  assert.deepEqual(w156[0].dispatch, [{ kind: 'door', ev: 5 }], 'and it is statically dispatchable');
  assert.deepEqual(mgLatch(156), [], 'no minigame latches event156 either');
  // The event156 writer's gate demands item 40 armed (cond-12), and item 40
  // has exactly one granter whose SOLE gate pred is cond-12 item 63.
  const refs12 = refsToFunc(world).get(32)?.get(12) ?? [];
  const gate12 = refs12.find((r) => r.condChunk === 5);
  const itemPred = gate12.preds.find((p) => p.code === 12);
  assert.ok(itemPred && (itemPred.operands[0] & 0xff) === 40, 'F12 gates on cond-12 item 40');
  const w40 = producersOf(world, { kind: 'item', id: 40 });
  assert.equal(w40.length, 1, 'item 40 has exactly one granter');
  assert.deepEqual([w40[0].scene, w40[0].funcChunk, w40[0].condChunk], [32, 40, 14]);
  const refs40 = refsToFunc(world).get(32)?.get(40) ?? [];
  const gate40 = refs40.find((r) => r.condChunk === 14);
  assert.equal(gate40.preds.length, 1, 'F40 has a single gate predicate');
  assert.equal(gate40.preds[0].code, 12, 'that predicate is cond-12');
  assert.equal(gate40.preds[0].operands[0] & 0xff, 63, 'on item 63');
  assert.deepEqual(itemGranters(63), [], 'zero op37/op38 granters of item 63 in the scenario bytes');
  const s = newSession(world);
  s.loadMap(0);
  drain(s);
  const opening = bankView(s);
  assert.ok(!opening.inventory.includes(63), 'item 63 is not starter inventory');
  assert.equal(guardHolds({ code: 12, operands: [63] }, opening), false,
    'cond-12(63) does not hold at the opening');
  // The minigame F8 latch on EVENT 63 is a different namespace and cannot
  // satisfy the ITEM gate: only an armed item 63 holds it, and merely
  // holding it is not enough either.
  assert.deepEqual(mgLatch(63), ['F8'], 'slot-8 failure latches event 63 (not item 63)');
  assert.equal(guardHolds({ code: 12, operands: [63] },
    { ...opening, inventory: [63] }), false, 'holding item 63 unarmed still fails cond-12');
  assert.equal(guardHolds({ code: 12, operands: [63] },
    { ...opening, inventory: [63], cursorType: 1, useData: [63, -1] }), true,
    'only an ARMED item 63 holds cond-12 — unobtainable with zero granters');
  const f8 = sceneFunctions(world).get(32)?.get(8);
  assert.ok(f8.some((i) => i.opcode === 24 && (i.operands[0] & 0xff) === 15),
    'F8 ends in op24(15): the expiry drain cascades straight into the terminal chunk');
});

test('E7 is a derivation gap: timer terminal whose entry writer waits on a minigame bit', () => {
  const site = site1(7);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [21, 5, 55, 18]);
  const refs = refsToFunc(world).get(21)?.get(5) ?? [];
  assert.ok(refs.length > 0 && refs.every((r) => r.condChunk === 3), 'every ref into the terminal is chunk 3: a clock-expiry ending');
  const w263 = producersOf(world, { kind: 'event', id: 263 });
  assert.equal(w263.length, 1, 'event263 has exactly one writer');
  assert.deepEqual([w263[0].scene, w263[0].funcChunk, w263[0].condChunk], [23, 3, 0]);
  const refs3 = refsToFunc(world).get(23)?.get(3) ?? [];
  const gate3 = refs3.find((r) => r.condChunk === 0);
  const gateEvents = gate3.preds
    .filter((p) => GATE_CODES.includes(p.code) && p.code === 2)
    .map((p) => toS16(p.operands[0], p.operands[1]));
  assert.ok(gateEvents.includes(62), 'the entry writer waits on event62');
  assert.ok(gate3.preds.filter((p) => GATE_CODES.includes(p.code))
    .every((p) => p.code !== 2 || gateEvents.includes(toS16(p.operands[0], p.operands[1]))),
  'every gate-code pred is accounted for');
  assert.deepEqual(mgLatch(62), ['S8'], 'event62 is latched by minigame slot-8 success');
  assert.ok(producersOf(world, { kind: 'event', id: 62 }).length === 0, 'with no script writer');
});

test('E8 is a derivation gap: minigame latch + self-clearing terminal needs a walk the beam never built', () => {
  const site = site1(8);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [39, 1, 68, 18]);
  assert.deepEqual(needsOfFunc(world, 39, 1).filter((n) => n.kind === 'event'),
    [{ kind: 'event', id: 61, condChunk: 0 }]);
  assert.equal(producersOf(world, { kind: 'event', id: 61 }).length, 0, 'no script writer sets event61');
  assert.deepEqual(mgLatch(61), ['F7'], 'event61 is latched only by minigame slot-7 failure');
  const f1 = sceneFunctions(world).get(39)?.get(1);
  const clear = f1.find((i) => i.opcode === 96 && toS16(i.operands[0], i.operands[1]) === 61
    && toS8(i.operands[2]) !== 1);
  const over = f1.find((i) => i.opcode === 18 && (i.operands[0] & 0xff) === 8);
  assert.ok(clear && over && clear.offset < over.offset,
    'the terminal clears event61 mid-drain before the gameover op: an enter-terminal only passes with the bit preset in the pre-hop bank');
});

test('E9 is a derivation gap: op24-cascade chain across scenes 1 -> 12 -> 94', () => {
  const site = site1(9);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [94, 1, 404, 18]);
  const gates = needsOfFunc(world, 94, 1);
  assert.ok(gates.some((n) => n.kind === 'event' && n.id === 104), 'site gates on event104');
  assert.ok(gates.some((n) => n.kind === 'charhp' && n.id === 4), 'site gates on char4 HP');
  const w104 = producersOf(world, { kind: 'event', id: 104 });
  assert.equal(w104.length, 1);
  assert.deepEqual([w104[0].scene, w104[0].funcChunk, w104[0].condChunk], [12, 31, 21]);
  assert.deepEqual(dispatchOptions(world, 12, 21), [], 'chunk 21 has no static verb dispatch');
  const f18 = sceneFunctions(world).get(12)?.get(18);
  assert.ok(f18.some((i) => i.opcode === 24 && (i.operands[0] & 0xff) === 21),
    'but scene12/F18 dispatches chunk 21 in-engine via op24');
  const refs31 = refsToFunc(world).get(12)?.get(31) ?? [];
  assert.ok(refs31.some((r) => r.condChunk === 21
    && r.preds.some((p) => p.code === 8)), 'the event104 writer waits on a select bit');
  // CORRECTION 2026-09-17: pred operands [16,0] map to select idx 64
  // (idx = o[1] + (o[0] << 2)), not select16. select64's writer is
  // scene12/F18/c14 (sprite14), gated on event102 + item21-armed — and both
  // have producers (12/F9/sprite7; item21 granters sc8/F28 + sc12/F10), so
  // the first gate is satisfiable and E9 stays UNPROVEN, not dead.
  assert.deepEqual(needsOfFunc(world, 12, 31).filter((n) => n.kind === 'select'),
    [{ kind: 'select', idx: 64, condChunk: 21 }], 'the waited bit is select64');
  const w64 = producersOf(world, { kind: 'select', idx: 64 });
  assert.equal(w64.length, 1, 'select64 has exactly one writer');
  assert.deepEqual([w64[0].scene, w64[0].funcChunk, w64[0].condChunk], [12, 18, 14]);
  const needs18 = needsOfFunc(world, 12, 18);
  assert.ok(needs18.some((n) => n.kind === 'event' && n.id === 102), 'F18 waits on event102');
  assert.ok(needs18.some((n) => n.kind === 'item' && n.id === 21), 'F18 waits on item21');
  assert.ok(producersOf(world, { kind: 'event', id: 102 }).length > 0, 'event102 has writers');
  assert.ok(itemGranters(21).length > 0, 'item21 has op37/op38 granters');
  const w16 = producersOf(world, { kind: 'select', idx: 16 });
  assert.equal(w16.length, 1, 'select16 has a writer');
  assert.deepEqual([w16[0].scene, w16[0].funcChunk], [1, 4]);
  assert.ok(producersOf(world, { kind: 'charhp', id: 4 }).length > 0, 'char4 HP has writers');
});

test('E18 is a derivation gap: entry writer + op24 cascade, preset carried from scene 82', () => {
  const site = site1(18);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [74, 27, 469, 18]);
  assert.deepEqual(needsOfFunc(world, 74, 27).filter((n) => n.kind === 'select'),
    [{ kind: 'select', idx: 214, condChunk: 21 }]);
  const selW = producersOf(world, { kind: 'select', idx: 214 });
  assert.equal(selW.length, 1);
  assert.deepEqual([selW[0].scene, selW[0].funcChunk, selW[0].condChunk], [74, 2, 0]);
  const refs2 = refsToFunc(world).get(74)?.get(2) ?? [];
  assert.ok(refs2.some((r) => r.condChunk === 0
    && r.preds.some((p) => p.code === 2 && toS16(p.operands[0], p.operands[1]) === 499)),
  'the entry writer waits on event499');
  const w499 = producersOf(world, { kind: 'event', id: 499 });
  assert.ok(w499.length > 0 && w499.every((p) => p.scene === 82 && p.condChunk === 0),
    'event499 is set by scene-82 entry funcs: the bit must be carried into 74');
  const f2 = sceneFunctions(world).get(74)?.get(2);
  assert.ok(f2.some((i) => i.opcode === 24 && (i.operands[0] & 0xff) === 21),
    'F2 dispatches chunk 21 in-engine: arrival with the preset fires the terminal in one drain');
});

test('E21 is a derivation gap: same self-clearing minigame shape as E8', () => {
  const site = site1(21);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [61, 22, 91, 18]);
  assert.deepEqual(needsOfFunc(world, 61, 22).filter((n) => n.kind === 'event'),
    [{ kind: 'event', id: 65, condChunk: 0 }]);
  assert.equal(producersOf(world, { kind: 'event', id: 65 }).length, 0, 'no script writer sets event65');
  assert.deepEqual(mgLatch(65), ['F9'], 'event65 is latched only by minigame slot-9 failure');
  const f22 = sceneFunctions(world).get(61)?.get(22);
  const clear = f22.find((i) => i.opcode === 96 && toS16(i.operands[0], i.operands[1]) === 65
    && toS8(i.operands[2]) !== 1);
  const over = f22.find((i) => i.opcode === 18 && (i.operands[0] & 0xff) === 21);
  assert.ok(clear && over && clear.offset < over.offset,
    'the terminal clears event65 mid-drain before the gameover op: same preset-carry shape as E8');
});

test('honest tally: 20 derived of 30, 4 dead, 6 derivable gaps, nothing else', () => {
  const dead = [1, 2, 3, 6];
  const gaps = [7, 8, 9, 11, 18, 21]; // [SB-17 U-Z1] E11 joined the gaps (UNREACHED with needs, not DEAD)
  assert.deepEqual([...dead, ...gaps].sort((a, b) => a - b), [1, 2, 3, 6, 7, 8, 9, 11, 18, 21]);
  assert.equal(20 + dead.length + gaps.length, 30);
});

// 2026-09-18 re-open (pack-1 overturn): first gates of the five gaps have LIVE
// producers. E8's terminal fires on a cold headless session while the
// deriver's own snapshot audit rejects the same play (found-then-vetoed);
// E21/E7-alternative latches witness live at resolve. No pin move: nothing
// frozen, nothing newly dead. No browser, no src/ writes.
test('RE-OPEN E8: enter39 + entry-drain slot7 failure fires gameover8 live, snapshot audit rejects it', async () => {
  const { terminalGateOk } = await import('./fixtures/rop3-routes/derive.mjs');
  const live = newSession(world);
  live.loadMap(0);
  drain(live);
  live.loadMap(39);
  const before = bankView(live);
  const bits2b = (arr, id) => (((arr ?? [])[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;
  const bit1b = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
  assert.equal(bit1b(before.events, 61), 0, 'pre-hop bank has no event61');
  let slot = null;
  let guard = 0;
  for (;;) {
    if (live.error) throw new Error(`halt: ${live.error.message}`);
    if (++guard > 6000) throw new Error('stall');
    if (live.wait === 'minigame') { slot = live.pendingRequest.slot; live.resolveMinigame({ id: slot, outcome: 'failure' }); continue; }
    if (live.wait === 'select') { live.respondSelect(0); continue; }
    if (live.wait === 'dialogue' && !((live.dialogue?.dwell ?? 0) > 0)) { live.advanceDialogue(); continue; } // counted boxes self-close (keyPressedInTextBox @0x48c28)
    if (live.wait === 'closeUp') { live.releaseCloseUp(); live.tick(); continue; }
    if (live.wait === 'popup') { if (live.popup !== null) live.dismissPopup(); else live.tick(50); continue; }
    if (live.wait === 'gameover' || live.wait === 'credits') break;
    if (live.wait === null && live.funcQueue.length === 0) break;
    live.tick(50);
  }
  assert.equal(slot, 7, 'the entry drain requests minigame slot 7');
  assert.equal(live.wait, 'gameover', 'live: terminal reached');
  const fx = live.effects.filter((e) => e.type === 'gameover');
  assert.equal(fx.length, 1, 'exactly one gameover effect');
  assert.equal(fx[0].gameOverId, 8, 'it is ending 8');
  const after = bankView(live);
  assert.equal(bit1b(after.events, 61), 0, 'the terminal clears 61 mid-drain (op96 before op18)');
  assert.equal(terminalGateOk(39, 1, [before, after]), false,
    'the deriver silently vetoes this exact play: neither snapshot bank holds the gate');
  assert.ok(bits2b(before.select, 0) !== undefined, 'bank shape sanity');
});

test('RE-OPEN E21: off-site latch live (103/door6 fail -> ev65=1 at resolve)', () => {
  const live = newSession(world);
  live.loadMap(0);
  drain(live);
  live.loadMap(103);
  drain(live);
  live.inspect(6);
  const bit1b = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
  let guard = 0;
  let atResolve = null;
  for (;;) {
    if (live.error) throw new Error(`halt: ${live.error.message}`);
    if (++guard > 6000) throw new Error('stall');
    if (live.wait === 'minigame') {
      const slot = live.pendingRequest.slot;
      live.resolveMinigame({ id: slot, outcome: 'failure' });
      atResolve = { slot, ev65: bit1b(bankView(live).events, 65) };
      break;
    }
    if (live.wait === 'select') { live.respondSelect(0); continue; }
    if (live.wait === 'dialogue' && !((live.dialogue?.dwell ?? 0) > 0)) { live.advanceDialogue(); continue; } // counted boxes self-close (keyPressedInTextBox @0x48c28)
    if (live.wait === 'closeUp') { live.releaseCloseUp(); live.tick(); continue; }
    if (live.wait === 'popup') { if (live.popup !== null) live.dismissPopup(); else live.tick(50); continue; }
    if (live.wait === 'gameover' || live.wait === 'credits') break;
    if (live.wait === null && live.funcQueue.length === 0) break;
    live.tick(50);
  }
  assert.deepEqual(atResolve, { slot: 9, ev65: 1 }, 'slot-9 failure latches event65 live');
});

test('RE-OPEN E7: off-site alternative latch live (8/sprite19 success -> ev62=1 at resolve)', () => {
  const live = newSession(world);
  live.loadMap(0);
  drain(live);
  live.loadMap(8);
  drain(live);
  live.inspect(19);
  const bit1b = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
  let guard = 0;
  let atResolve = null;
  for (;;) {
    if (live.error) throw new Error(`halt: ${live.error.message}`);
    if (++guard > 6000) throw new Error('stall');
    if (live.wait === 'minigame') {
      const slot = live.pendingRequest.slot;
      live.resolveMinigame({ id: slot, outcome: 'success' });
      atResolve = { slot, ev62: bit1b(bankView(live).events, 62) };
      break;
    }
    if (live.wait === 'select') { live.respondSelect(0); continue; }
    if (live.wait === 'dialogue' && !((live.dialogue?.dwell ?? 0) > 0)) { live.advanceDialogue(); continue; } // counted boxes self-close (keyPressedInTextBox @0x48c28)
    if (live.wait === 'closeUp') { live.releaseCloseUp(); live.tick(); continue; }
    if (live.wait === 'popup') { if (live.popup !== null) live.dismissPopup(); else live.tick(50); continue; }
    if (live.wait === 'gameover' || live.wait === 'credits') break;
    if (live.wait === null && live.funcQueue.length === 0) break;
    live.tick(50);
  }
  assert.deepEqual(atResolve, { slot: 8, ev62: 1 }, 'slot-8 success latches event62 live via the ungated 8/F19 requester');
});
