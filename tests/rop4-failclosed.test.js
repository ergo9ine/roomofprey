/** RoP4 fail-closed breakdown pin: the "15" with ids behind it.
 *
 * Pack 4 publishes "106 of 121 run, 15 fail-closed" everywhere while packs 2
 * and 3 publish zero with explicit zero-site lists. This test pins pack 4's
 * equivalent: the 15 fail-closed opcodes BY NUMBER (derived from
 * ROP4_FUNCTION_ROUTES, never quoted from headlines.json), each with its
 * native case address, width, staged-corpus site count (0/0 for all 15) and
 * classification. A future corpus that stages a site for any listed op turns
 * this red by design: the correct response is a live-gap hunt, not a silent
 * fixture edit.
 *
 * Verdict (see .analysis/rop4/spec-content/failclosed.md): count IS 15; all
 * 15 FAITHFUL ABSENCE (zero-site); zero LIVE GAP; zero REACHABLE-UNPROVEN.
 *
 * Owns: this file + tests/fixtures/rop4-failclosed/. Reads (never writes):
 * src/game/rop4/*, tests/fixtures/rop4-scenario/scenario.json,
 * public/assets4/images/manifest.json. No browser, no sweeps, no images
 * (dims/byte-lengths/counts only, never pixels).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-failclosed', 'failclosed.json'), 'utf8'));
const FAIL15 = FIX.failClosed.map((r) => r.op);
const byOp = new Map(FIX.failClosed.map((r) => [r.op, r]));

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession() {
  const s = new RoP4GameSession({
    maps: [synthMap(990)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  s.mapId = 990;
  return s;
}

test('rop4 failclosed: route table yields exactly the pinned 15 (106 run / 121 defined)', () => {
  assert.equal(ROP4_FUNCTION_ROUTES.length, 121);
  assert.equal(FIX.opcodes.defined, 121);
  const run = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run');
  const closed = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed');
  assert.equal(run.length, 106);
  assert.equal(closed.length, 15);
  assert.deepEqual(closed.map((r) => r.op), FAIL15, 'fail-closed ids in op order');
  assert.deepEqual(FAIL15, FIX.opcodes.failClosedIds);
  for (const r of FIX.failClosed) {
    const route = ROP4_FUNCTION_ROUTES[r.op];
    assert.equal(route.route, 'fail-closed', `op${r.op} routed fail-closed`);
    assert.equal(`0x${route.addr.toString(16)}`, r.addr, `op${r.op} native case`);
    assert.equal(FUNCTION_WIDTHS_ROP4[r.op], r.width, `op${r.op} width`);
  }
});

test('rop4 failclosed: live byte-scan gives every one of the 15 exactly zero sites', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  assert.equal(scenario.byScene.size, 172);
  assert.equal(scenario.bySystem.size, 139);
  const W = [...FUNCTION_WIDTHS_ROP4];
  const live = new Array(121).fill(0);
  let chunks = 0;
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      chunks += 1;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        assert.ok(op <= 120, `op byte ${op} in bank ${rec.id} F${c.id}`);
        live[op] += 1;
        i += W[op];
      }
      assert.equal(i, b.length, `bank ${rec.id} F${c.id} exact EOF`);
    }
  }
  assert.equal(chunks, FIX.corpus.chunks, 'corpus chunk count');
  assert.equal(live.reduce((a, b) => a + b, 0), FIX.corpus.funcSites, 'corpus site total');
  for (const r of FIX.failClosed) {
    assert.equal(live[r.op], 0, `op${r.op} sites`);
    assert.equal(r.sites, 0, `op${r.op} fixture sites`);
  }
  const zeros = live.map((n, op) => (n === 0 ? op : null)).filter((x) => x !== null);
  assert.deepEqual(zeros, FIX.zeroSites, 'pack-4 zeroSites list (packs 2/3 style)');
  assert.deepEqual(
    zeros.filter((op) => ROP4_FUNCTION_ROUTES[op].route === 'run'),
    FIX.implementedZeroSites,
    'implemented-but-zero-site ops stay {9,11,14,53}',
  );
});

test('rop4 failclosed: each of the 15 halts naming opcode + case; no reachable op is unimplemented', () => {
  for (const r of FIX.failClosed) {
    const s = freshSession();
    assert.throws(
      () => s.execute(
        { id: 0, pc: 0, instructions: [] },
        { opcode: r.op, operands: Uint8Array.from(new Array(r.width).fill(0)), offset: 0 },
      ),
      new RegExp(`unsupported function opcode ${r.op}.*${r.addr.replace('0x', '')}`),
      `op${r.op} fails closed with its case address`,
    );
    assert.match(s.error.message, /unsupported function opcode/, `op${r.op} latched halt`);
  }
  // Reachable-but-not-implemented is empty (packs 2/3 third-test shape): the
  // previous test proves every corpus site decodes inside 0..120 with zero
  // failures, and every non-zero-site op below has a run arm — so no staged
  // site can hit the fail-closed halt. Re-derived here from the live scan so
  // this verdict never silently depends on another test.
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const W = [...FUNCTION_WIDTHS_ROP4];
  const seen = new Set();
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        assert.ok(op >= 0 && op <= 120, `op byte ${op} inside the defined space`);
        seen.add(op);
        i += W[op];
      }
      assert.equal(i, b.length, `bank ${rec.id} F${c.id} exact EOF`);
    }
  }
  const unimplSeen = [...seen].filter((op) => ROP4_FUNCTION_ROUTES[op].route !== 'run');
  assert.deepEqual(unimplSeen, [], 'no staged site routes to the fail-closed halt');
});

test('rop4 failclosed: classification pin — 15 faithful absences, 0 live gaps, 0 reachable-unproven', () => {
  assert.deepEqual(FIX.verdict.liveGap, [], 'no LIVE GAP: nothing to shout, no red test, no diff');
  assert.deepEqual(FIX.verdict.reachableUnproven, [], 'no REACHABLE-UNPROVEN among the 15');
  assert.equal(FIX.failClosed.length, 15);
  for (const r of FIX.failClosed) {
    assert.equal(r.class, 'faithful-absence', `op${r.op} class`);
    assert.ok(r.why.length > 0, `op${r.op} carries its reason`);
  }
});

test('rop4 failclosed (secondary): staged census serves 1407 children — headlines agrees', () => {
  // The CG staging added 8 records / 32 children on top of 490/1210, the
  // draw arms 4/28 on top of that, the argrole-23 staging 23/106 on top
  // of that, gauges 2/2, df2120 1/1, minimap 8/8 (reaching 536/1387).
  // Then H2/system-menu added +1 help illustration df2131_0 (+1 child: 537/1388),
  // and H6 added +3 cursor images df1876..df1878 (+19 children: 540/1407).
  // Move BACK to 537 means the H6 cursor staging was reverted; move back to
  // 536 means the H2 help illustration staging was reverted.
  const m = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'public', 'assets4', 'images', 'manifest.json'), 'utf8'));
  assert.equal(m.coverage.servedRecords, 540, 'served records 540 = 536 baseline + 1 H2/help df2131_0 + 3 H6 cursor images');
  assert.equal(m.coverage.servedChildren, 1407, 'served children 1407 = 1387 baseline + 1 H2/help child + 19 H6 cursor children');
  assert.equal(m.coverage.unreferenced.length, 370, 'unreferenced 370 = 374 baseline - 1 H2/help - 3 H6 cursor');
  assert.equal(m.coverage.unreferencedChildren, 1474, 'unreferenced children 1474 = 1494 baseline - 1 H2/help child - 19 H6 cursor children');
  assert.equal(m.coverage.total, '2881/2881');
});
