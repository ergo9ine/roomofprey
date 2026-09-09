// rop5-route-verify — the ANCHOR that keeps the fast ending verifier honest.
//
// `scripts/rop5-route-verify.mjs` walks a whole route through the real play
// loop in-process, with no browser and no frame pacing, so a route costs
// ~1.5 s instead of the ~95 s the browser case spends. That speed is only
// worth having if the fast path cannot disagree with the real page.
//
// This suite is the guard. It asserts the in-process walk reproduces the
// outcome `tests/headless/rop5-ending.mjs` proved live: the route clears
// essentially every node and the run ends on op83's chapter-clear for the
// last node. If the loop ever changes so the two diverge, this goes red
// BEFORE anyone trusts a sweep.
//
// Deliberately NOT pinned to exact tap/frame counts: those move whenever a
// sibling lane mounts another surface, and pinning them would make this a
// change-detector instead of an agreement check. What is pinned is the shape
// of the outcome and the route table itself.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP5_ROUTE, buildDeps, walkRoute, enumeratePolicies, classifyRefusal,
} from '../scripts/rop5-route-verify.mjs';

// One boot shared by the whole suite: decoding script000 dominates the cost.
let deps = null;
const depsOnce = async () => { if (!deps) deps = await buildDeps(); return deps; };

test('the route table is the sixteen corpus-proven node heads', () => {
  assert.equal(ROP5_ROUTE.length, 16);
  assert.deepEqual(ROP5_ROUTE.map((r) => r.node), Array.from({ length: 16 }, (_, i) => i));
  // The heads are the SUBCHAPTER mains op83 clears each node from (Q-progress
  // §1). A move here means the route data changed, not the walker.
  assert.deepEqual(ROP5_ROUTE.map((r) => r.head), [
    3015, 8002, 11114, 16005, 16301, 30006, 60350, 72002,
    79053, 91002, 105002, 116002, 125002, 141002, 153056, 72007,
  ]);
});

test('classifyRefusal speaks the same language as the seam census', () => {
  assert.equal(classifyRefusal('rop5-play-wait-unported:subs'), 'wait:subs');
  assert.equal(classifyRefusal('rop5-play-netcb-unknown-req:0x4c'), 'netcb:0x4c');
  assert.equal(classifyRefusal('rop5-play-script:rop5-vm: unknown-opcode:241:x'), 'opcode:241');
  assert.equal(classifyRefusal(null), null);
});

test('enumeratePolicies covers every branch of the first N choice points', () => {
  assert.deepEqual(enumeratePolicies(0), [[]]);
  assert.equal(enumeratePolicies(2, 3).length, 9);
  assert.equal(enumeratePolicies(3, 2).length, 8);
  // Every policy is distinct — a duplicate would silently halve a sweep.
  const seen = new Set(enumeratePolicies(3, 3).map((p) => p.join(',')));
  assert.equal(seen.size, 27);
});

test('ANCHOR: the in-process walk reaches the same ending the browser case proved', async (t) => {
  t.diagnostic('walks all 16 route nodes through the real play loop, no browser');
  const r = walkRoute(await depsOnce(), {});

  // The browser case (rop5-ending.mjs) cleared nodes 2..15 and published
  // op83 chapter-clear:15. The in-process walk must reach the same ending.
  assert.equal(r.endingSignal, 'chapter-clear:15',
    `ending signal, got ${JSON.stringify(r.netTail)}`);

  // Node count is a FLOOR, not an equality — raise it as lanes land, never
  // lower it. It was 13 when this suite was introduced; the netcb:0x4c row
  // (P5-FA) and the map-edge table (P5-FB) took it to 15. The live browser run
  // now clears all 16; this walker reaches 15 because it answers a couple of
  // waits more strictly. The ENDING asserted above is the agreement that
  // matters; this only catches a walk that collapses.
  assert.ok(r.clearedCount >= 15,
    `cleared ${r.clearedCount}/16: ${JSON.stringify(r.nodes.filter((n) => !n.cleared))}`);
  assert.ok(r.clearedChapters.includes(15), 'the last route node clears');

  // The walk visits real script blocks and answers real text waits with taps.
  assert.ok(r.blocks >= 14, `visited ${r.blocks} blocks`);
  assert.ok(r.counts.text > 300, `${r.counts.text} text taps (live run: 390)`);

  // No node may end on an undeclared throw: every stop is `done`, a NAMED
  // seam, or a named enter refusal. This is the invariant that makes a sweep
  // meaningful — an unnamed failure would be counted as "just didn't finish".
  for (const n of r.nodes) {
    assert.ok(['done', 'seam', 'cap', 'enter-refused'].includes(n.stop),
      `node ${n.node} stop kind: ${n.stop}`);
    if (n.stop === 'seam') {
      assert.ok(n.seam && /^(wait|opcode|query|netcb|vm|branch-def-gated|play|select-timeout):?/.test(n.seam),
        `node ${n.node} seam is named: ${n.seam}`);
    }
  }
});

test('[p5-S12] P5-C15: the native entry is the SET_32 +0x18 start map band, never the clear-tail head', async () => {
  const deps = await depsOnce();
  const { rop5RouteNodes } = await import('../src/game/rop5/boot.js');
  const rows = rop5RouteNodes(deps.boot.tables);
  const startOf = (n) => rows.find((r) => r.index === n && r.kind !== 0).chapterArg;
  assert.deepEqual(ROP5_ROUTE.map((r) => startOf(r.node)), [126, 17, 9, 18, 13, 23, 35, 62, 73, 82, 92, 107, 117, 128, 143, 154]);
  assert.deepEqual(ROP5_ROUTE.map((r) => deps.mapEdge.bandOfSlot(startOf(r.node))),
    [126000, 17000, 9000, 18000, 13000, 23000, 35000, 62000, 73000, 82000, 92000, 107000, 117000, 128000, 143000, 154000]);
  for (const r of ROP5_ROUTE) {
    assert.notEqual(deps.mapEdge.bandOfBlock(r.head), deps.mapEdge.bandOfSlot(startOf(r.node)), `node ${r.node}: head ${r.head} is a clear tail`);
  }
  assert.equal(startOf(22), 173);
  assert.equal(deps.mapEdge.bandOfSlot(173), 173000);
});

test('ANCHOR: a different first choice still walks without an unnamed failure', async () => {
  // The cheap proof that branching is real: answer the first choice point on
  // its second row instead of its first. The walk must still be well-formed.
  // (Whether the ENDING differs is a finding for the sweep to report, not
  // something to assert here — the corpus decides that, not this test.)
  const r = walkRoute(await depsOnce(), { choicePolicy: (i) => (i === 0 ? 1 : 0) });
  assert.ok(r.clearedCount >= 15, `cleared ${r.clearedCount}/16`);
  for (const n of r.nodes) {
    assert.ok(['done', 'seam', 'cap', 'enter-refused'].includes(n.stop), `node ${n.node}: ${n.stop}`);
  }
});
