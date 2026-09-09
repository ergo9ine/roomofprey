/** Pack-1 static reachability: are any of the 8 advisory endings DEAD?
 *
 * Pack 1 is 12 of 18 certifiable; the remaining eight (4, 6, 7, 9, 10, 11,
 * 12, 13) are advisory, previously movable only by 929-2,400 s browser
 * chains. Pack 3's static deriver found four of ITS endings DEAD (E1, E2,
 * E3, E6: verb-time gates on zero-source items). This test asks the same
 * question of pack 1 with the minimal static deriver in
 * `tests/fixtures/rop1-routes/` (modelled on pack 3's, fingerprinted for
 * pack 1: op25 transitions, trigger 1, timer chunk 11 / bit 110, cond-0
 * edge writer, op54 terminals, quest-writing choices, op23/op24 + mix /
 * disasm item closure).
 *
 * Method per ending: take the FIRST gate on the ladder (the dominating
 * preds of the op54 func reference) and test it for satisfiability — does
 * the gate's predicate have ANY producer (item granter, starter-inventory
 * entry, reachable switch writer, select answer, catalog mix/disasm
 * source, minigame latch)?
 *
 * Verdicts used here (pack-3 convention):
 *   DEAD            — a writable first-gate need with zero producers across
 *                     every mechanism. Carries the chain that kills it.
 *   STILL-UNPROVEN  — every writable need has >= 1 producer. Writer-present
 *                     is NOT gate-satisfiable, so this is never "reachable".
 * A future move of this pin means exactly one of: a new frozen/cold-replay
 * route for a gap, or a gap re-proven DEAD with a zero-source chain at the
 * pack-3 bar (sole writer + sole gate pred + raw byte scan + starter
 * inventory + guard semantics + FULL item-closure including mix/disasm).
 * Anything else is drift.
 *
 * Result pinned here: 0 DEAD, 8 STILL-UNPROVEN, 0 reachable. The pack-3
 * death pattern does not reproduce: every demanded event/under/quest has
 * script writers, every demanded item has an op23/op24/mix/disasm source,
 * and the only sourceless items (4, 55) are demanded by NO gate.
 *
 * Static only: chunk offsets, op sites, writer lists, catalog rows. No
 * derivation runs, no browser, no src/ writes. Note: creating
 * `tests/fixtures/rop1-routes/` trips the absence assertion in
 * `tests/rop1-contentaudit.test.js` ("no rop1 step-route fixture exists") —
 * that assertion predates this static (non-step-route) corpus and needs a
 * wording update by its owner; see `.analysis/rop1/static-reach.md` §7.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeFunctionChunk, parseConditionChunk } from '../src/game/script.js';
import {
  loadWorld, endingSites, needsOfFunc, producersOf, refsToFunc,
  dispatchOptions, itemGranters, starterInventory,
  GATE_CODES, MINIGAME_SUCCESS_FLAGS, TIMER_EVENT_BIT,
} from './fixtures/rop1-routes/lib.mjs';
import { guardHolds } from './fixtures/rop1-routes/guards.mjs';

const world = loadWorld();
const SITES = endingSites(world);
const ADVISORY = [4, 6, 7, 9, 10, 11, 12, 13];

const site1 = (id) => {
  const s = SITES.get(id);
  assert.ok(s && s.length === 1, `ending ${id}: exactly one op54 site expected`);
  return s[0];
};

/** Writable bank kinds: only these can kill a ladder when producer-less.
 *  cursor arming, item arming, clearCount (second cycle), trigger type and
 *  useData character are player-state, satisfiable by play, never by writers. */
const WRITABLE = new Set(['event', 'under', 'quest', 'char', 'keyword', 'item', 'timer']);

const verdictOf = (id) => {
  const site = site1(id);
  const needs = needsOfFunc(world, site.scene, site.funcChunk);
  const starved = needs.filter((n) => WRITABLE.has(n.kind) && producersOf(world, n).length === 0);
  return { site, needs, starved, verdict: starved.length ? 'DEAD' : 'STILL-UNPROVEN' };
};

test('sites: all eight advisory endings have exactly one op54 terminal', () => {
  assert.deepEqual(
    ADVISORY.map((id) => [id, site1(id).scene, site1(id).funcChunk, site1(id).byteOffset]),
    [
      [4, 102, 7, 68],
      [6, 112, 0, 73],
      [7, 114, 0, 170],
      [9, 115, 0, 60],
      [10, 109, 3, 167],
      [11, 108, 1, 155],
      [12, 26, 0, 102],
      [13, 31, 15, 114],
    ],
  );
});

test('first gates: single dominating pred per terminal (E13: two item-use variants)', () => {
  const gates = new Map(ADVISORY.map((id) => {
    const site = site1(id);
    return [id, needsOfFunc(world, site.scene, site.funcChunk)];
  }));
  assert.deepEqual(gates.get(4), [{ kind: 'quest', id: 15, value: 1, condChunk: 3 }]);
  assert.deepEqual(gates.get(6), [{ kind: 'quest', id: 19, value: 1, condChunk: 0 }]);
  assert.deepEqual(gates.get(7), [{ kind: 'quest', id: 21, value: 1, condChunk: 0 }]);
  assert.deepEqual(gates.get(9), [{ kind: 'quest', id: 24, value: 1, condChunk: 0 }]);
  assert.deepEqual(gates.get(10), [{ kind: 'quest', id: 30, value: 1, condChunk: 2 }]);
  assert.deepEqual(gates.get(11), [{ kind: 'quest', id: 32, value: 1, condChunk: 0 }]);
  assert.deepEqual(gates.get(12), [{ kind: 'quest', id: 33, value: 1, condChunk: 0 }]);
  // E13: two chunk-7 refs (OR): cursor==1 + events {1,2} + item-use 53 | item-use 52.
  const g13 = gates.get(13).map((n) => `${n.kind}:${n.id ?? n.value}`);
  assert.deepEqual(g13, ['cursor:1', 'event:1', 'event:2', 'item:53', 'useitemArm:53', 'item:52', 'useitemArm:52']);
  assert.ok(gates.get(13).every((n) => n.condChunk === 7));
});

test('E12 is STILL-UNPROVEN: quest33 <- M26/F5 opt2 <- event135 <- M109/F4 <- quest29', () => {
  const { site } = verdictOf(12);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset], [26, 0, 102]);
  // Rung 0: quest33==1 has exactly one producer: the M26/F5 choice, opt2.
  const q33 = producersOf(world, { kind: 'quest', id: 33, value: 1 });
  assert.equal(q33.length, 1, 'quest33 has exactly one writer');
  assert.deepEqual([q33[0].scene, q33[0].funcChunk, q33[0].opt, q33[0].mechanism], [26, 5, 2, 'select-answer']);
  assert.deepEqual(q33[0].dispatch, [{ kind: 'door', ev: 2 }], 'M26/F5 fires on the door-2 hotspot');
  // Rung 1: M26/F5 waits on event135 (chunk 2, single pred).
  assert.deepEqual(refsToFunc(world).get(26)?.get(5), [
    { condChunk: 2, offset: 19, preds: [{ code: 11, operands: [135, 255, 255] }] },
  ]);
  // Rung 2: event135 has exactly one writer: M109/F4 (op55).
  const e135 = producersOf(world, { kind: 'event', id: 135 });
  assert.equal(e135.length, 1, 'event135 has exactly one writer');
  assert.deepEqual([e135[0].scene, e135[0].funcChunk, e135[0].condChunk, e135[0].mechanism], [109, 4, 2, 'op55']);
  // Rung 3: M109/F4 waits on quest29, which has a select-answer producer.
  assert.deepEqual(needsOfFunc(world, 109, 4), [{ kind: 'quest', id: 29, value: 1, condChunk: 2 }]);
  const q29 = producersOf(world, { kind: 'quest', id: 29, value: 1 });
  assert.ok(q29.length > 0 && q29.every((p) => p.mechanism === 'select-answer'), 'quest29 has select-answer producers');
  // First gate has a producer, so the ladder is satisfiable at rung 0: unproven, not dead.
  assert.equal(verdictOf(12).verdict, 'STILL-UNPROVEN');
});

test('E11 is STILL-UNPROVEN: quest32 <- M26/F5 opt1 (same select, other option)', () => {
  const { site } = verdictOf(11);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset], [108, 1, 155]);
  // Rung 0: quest32==1 has exactly one producer: the SAME M26/F5 choice, opt1.
  const q32 = producersOf(world, { kind: 'quest', id: 32, value: 1 });
  assert.equal(q32.length, 1, 'quest32 has exactly one writer');
  assert.deepEqual([q32[0].scene, q32[0].funcChunk, q32[0].opt, q32[0].mechanism], [26, 5, 1, 'select-answer']);
  // Same rung-1 gate (event135) and rung-2 writer (M109/F4) as E12: one shared ladder, two options.
  assert.deepEqual(needsOfFunc(world, 26, 5), [{ kind: 'event', id: 135, condChunk: 2 }]);
  assert.equal(producersOf(world, { kind: 'event', id: 135 }).length, 1);
  // The two endings need different options of one 3-way choice: mutually
  // exclusive per play, each satisfiable in its own play. Unproven, not dead.
  assert.equal(verdictOf(11).verdict, 'STILL-UNPROVEN');
});

test('remaining first gates all have producers (still-unproven, never reachable)', () => {
  // E4: quest15 <- M102/F5 opt0 (gated Q13) | M116/F25 opt0 (gated Q14, timer chunk 11).
  const q15 = producersOf(world, { kind: 'quest', id: 15, value: 1 });
  assert.deepEqual(q15.map((p) => [p.scene, p.funcChunk, p.mechanism]).sort(), [[102, 5, 'select-answer'], [116, 25, 'select-answer']]);
  // E6: quest19 <- M50/F0 opt1 | M50/F4 opt1 | M112/F1 opt2 (same-scene, entry).
  const q19 = producersOf(world, { kind: 'quest', id: 19, value: 1 });
  assert.equal(q19.length, 3);
  assert.ok(q19.some((p) => p.scene === 112 && p.funcChunk === 1 && p.opt === 2));
  // E7: quest21 <- M50/F7 opt0 | M113/F0 opt1 (entry).
  const q21 = producersOf(world, { kind: 'quest', id: 21, value: 1 });
  assert.equal(q21.length, 2);
  // E9: quest24 <- M17/F4 opt0 alone (entry, gated event125 + clear>=1).
  const q24 = producersOf(world, { kind: 'quest', id: 24, value: 1 });
  assert.equal(q24.length, 1);
  assert.deepEqual([q24[0].scene, q24[0].funcChunk, q24[0].opt], [17, 4, 0]);
  assert.deepEqual(needsOfFunc(world, 17, 4).map((n) => `${n.kind}:${n.id ?? n.value}`), ['event:125', 'clear:1']);
  // E10: quest30 <- M109/F0 opt1 alone (same scene as the terminal, clear>=1).
  const q30 = producersOf(world, { kind: 'quest', id: 30, value: 1 });
  assert.equal(q30.length, 1);
  assert.deepEqual([q30[0].scene, q30[0].funcChunk, q30[0].opt], [109, 0, 1]);
  // E13: item52 granted twice (M29/F9, M31/F14); item53 via combine(48+52)
  // with 48 <- disassemble(47 <- M27/F22); events 1/2 have op55 writers.
  assert.deepEqual(itemGranters(world, 53), [], 'item 53 has zero op23/op24 granters');
  const i53 = producersOf(world, { kind: 'item', id: 53 });
  assert.deepEqual(i53.map((p) => p.mechanism), ['combine(48+52)'], 'item 53 comes only from the combine menu');
  assert.deepEqual(itemGranters(world, 48), [], 'item 48 has zero op23/op24 granters');
  const i48 = producersOf(world, { kind: 'item', id: 48 });
  assert.deepEqual(i48.map((p) => p.mechanism), ['disassemble(47)', 'disassemble(53)']);
  assert.ok(itemGranters(world, 47).length > 0, 'item 47 (disassembled into 48) is granted');
  assert.ok(producersOf(world, { kind: 'event', id: 1 }).length > 0);
  assert.ok(producersOf(world, { kind: 'event', id: 2 }).length > 0);
  for (const id of [4, 6, 7, 9, 10, 13]) assert.equal(verdictOf(id).verdict, 'STILL-UNPROVEN');
});

test('corpus-wide: no pack-3-style zero-source death (and the two sourceless items are undemanded)', () => {
  // Every event bit demanded by any cond-11 gate has an op55 setter or a
  // minigame/timeout latch; every under bit an op59 setter.
  const demanded = { event: new Set(), under: new Set(), quest: new Map(), item: new Set() };
  // Raw census straight from the condition bytes (fingerprint, not via lib).
  const toS8 = (b) => (b >= 0x80 ? b - 256 : b);
  for (const scene of world.byScene.values()) {
    for (const chunk of scene.conditions.chunks) {
      if (!chunk.hex) continue;
      let nodes;
      try {
        nodes = parseConditionChunk(Buffer.from(chunk.hex, 'hex'), scene.functions.chunks.length, { mapId: scene.sceneId, chunkId: chunk.id });
      } catch { continue; }
      const walk = (list) => {
        for (const n of list) {
          if (n.kind === 'cond') {
            if (n.code === 11) for (const v of n.operands) if (v !== 255) demanded.event.add(v);
            if (n.code === 12) for (const v of n.operands) if (v !== 255) demanded.under.add(v);
            if (n.code === 10) demanded.quest.set(n.operands[0] & 0xff, n.operands[1] & 3);
            if (n.code === 8) demanded.item.add(toS8(n.operands[0]));
            if (n.code === 14) demanded.item.add(n.operands[0] & 0xff);
          } else if (n.kind === 'branch') for (const b of n.branches) walk(b);
        }
      };
      walk(nodes);
    }
  }
  const mgBits = new Set(MINIGAME_SUCCESS_FLAGS.filter((v) => v !== null));
  mgBits.add(TIMER_EVENT_BIT);
  for (const ev of demanded.event) {
    const has = producersOf(world, { kind: 'event', id: ev }).length > 0;
    assert.ok(has, `demanded event ${ev} has a producer`);
  }
  for (const un of demanded.under) {
    assert.ok(producersOf(world, { kind: 'under', id: un }).length > 0, `demanded under ${un} has a producer`);
  }
  for (const [q, v] of demanded.quest) {
    assert.ok(producersOf(world, { kind: 'quest', id: q, value: v }).length > 0, `demanded quest${q}==${v} has a producer`);
  }
  // Item closure: op23/op24 grants, mix results (inputs recursively
  // sourced), disasm outputs (parent sourced). Computed here, not via lib,
  // so the lib's closure is cross-checked, not self-compared.
  const direct = new Set();
  {
    for (const scene of world.byScene.values()) {
      for (const chunk of scene.functions.chunks) {
        if (!chunk.hex) continue;
        const ins = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), {});
        for (const i of ins) {
          if (i.opcode === 23 && i.operands[0] <= 199) direct.add(i.operands[0] % 100);
          if (i.opcode === 24) for (const p of i.operands) if (p <= 199) direct.add(p % 100);
        }
      }
    }
  }
  const mix = world.mix; // result -> [in0, in1]
  const disasmParents = new Map(); // out -> [parents]
  for (const [parent, outs] of world.disasm) for (const o of outs) {
    if (!disasmParents.has(o)) disasmParents.set(o, []);
    disasmParents.get(o).push(parent);
  }
  const sourced = (id, seen = new Set()) => {
    if (direct.has(id)) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    if (mix.has(id) && mix.get(id).every((x) => sourced(x, seen))) return true;
    if ((disasmParents.get(id) ?? []).some((p) => sourced(p, new Set(seen)))) return true;
    return false;
  };
  const unsourced = [...demanded.item].filter((id) => !sourced(id));
  assert.deepEqual(unsourced, [], `every demanded item has a closure source (demanded: ${[...demanded.item].sort((a, b) => a - b).join(',')})`);
  // Items 4 and 55 have no source anywhere, but no gate demands them either.
  assert.ok(!direct.has(4) && !mix.has(4) && ![...disasmParents.keys()].includes(4), 'item 4: zero sources');
  assert.ok(!direct.has(55) && !mix.has(55) && ![...disasmParents.keys()].includes(55), 'item 55: zero sources');
  assert.ok(!demanded.item.has(4) && !demanded.item.has(55), 'items 4/55 are demanded by no cond-8/14 gate: undemanded, not killing');
});

test('ground rules: empty starter, minigame latch table, armed-not-held guard', () => {
  assert.deepEqual(starterInventory(), [], 'starter inventory is empty (createGameState itemSlots: [])');
  assert.deepEqual([...MINIGAME_SUCCESS_FLAGS], [104, 105, 106, null, 108, 109, 109], 'success latch table (id 3 never succeeds)');
  assert.equal(TIMER_EVENT_BIT, 110, 'timeout/timer-expiry bit');
  assert.ok(GATE_CODES.includes(14) && !GATE_CODES.includes(0), 'cond-14 is a gate; cond-0 edge writer is not');
  // The pack-3 trap pin: holding an item is NOT arming it.
  const opening = { char: [], cursorType: 0, clearCount: 0, inventory: [52], useData: [52, 0, -1], quest: [], events: [], under: [], triggerType: 255 };
  assert.equal(guardHolds({ code: 8, operands: [52] }, opening), true, 'cond-8: possession holds');
  assert.equal(guardHolds({ code: 14, operands: [52] }, opening), false, 'cond-14: held-but-unarmed fails');
  assert.equal(
    guardHolds({ code: 14, operands: [52] }, { ...opening, cursorType: 1, useData: [52, 0, 0] }),
    true,
    'cond-14: only cursor==1 with useData[0]==id holds',
  );
});

test('honest tally: 0 dead, 8 still-unproven, 0 reachable', () => {
  const verdicts = ADVISORY.map((id) => verdictOf(id).verdict);
  assert.deepEqual(verdicts, Array(8).fill('STILL-UNPROVEN'));
  assert.ok(!verdicts.includes('DEAD'), 'nothing proven dead');
  assert.ok(!verdicts.includes('REACHABLE'), 'none classified reachable: writer-present is not gate-satisfiable');
});
