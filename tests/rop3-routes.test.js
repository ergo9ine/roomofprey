/** RoP3 route-corpus replay + freshness lock (no browser).
 *
 * Three loud gates, all FAIL (never skip) when the chain is broken:
 *  1. the TRACKED generator chain + frozen routes exist;
 *  2. the vm-hash stamp: sha256 over src/game/vm.js + every .js under
 *     src/game/rop3 recorded in vm-stamp.json must equal the CURRENT sources —
 *     a VM-semantics edit without `npm run rop3:regen` fails here;
 *  3. every frozen ending-N.json COLD-REPLAYS exit-0 against the live RoP3 VM
 *     through the legal facade only, with NO exclusion list.
 *
 * Plus the NEGATIVE case (the second RoP2 lesson): a `{door:N}` route step
 * whose N is not a live hotspot of the current scene is REFUSED — reaching an
 * ending through a fabricated door must be impossible. Chunk 3 (the RoP3
 * chapter-timer expiry dispatch) is never a hotspot, so timer endings use the
 * honest `{waitTimer}` clock verb instead.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorld, newSession, bankView, drain, liveHotspotIds } from './fixtures/rop3-routes/lib.mjs';
import { terminalGateOk, enterHopVerdicts } from './fixtures/rop3-routes/derive.mjs';
import { replayEnding, applyRouteAction, openingBankOf } from './fixtures/rop3-routes/_replay.mjs';
import { vmHash, vmSourceFiles } from './fixtures/rop3-routes/vm-hash.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop3-routes');
const read = (p) => fs.readFileSync(p, 'utf8');
const routeFile = (id) => path.join(FIX, `ending-${id}.json`);
const frozenIds = () => [...Array(30).keys()].filter((id) => fs.existsSync(routeFile(id)));

test('tracked route chain exists (fixtures FAIL, never skip, when missing)', () => {
  for (const f of ['derive.mjs', 'lib.mjs', 'freeze.mjs', '_replay.mjs', 'extract-invariants.mjs',
    'regen.mjs', 'vm-hash.mjs', 'chain-paths.mjs', 'endings-meta.json', 'invariants.json',
    'vm-stamp.json', 'derived.json', 'README.md']) {
    assert.ok(fs.existsSync(path.join(FIX, f)), `tests/fixtures/rop3-routes/${f} missing — restore from git`);
  }
  assert.ok(frozenIds().length > 0, 'at least one frozen ending-N.json must exist');
});

test('vm-hash stamp matches the CURRENT VM sources (stale = FAIL)', () => {
  const stamp = JSON.parse(read(path.join(FIX, 'vm-stamp.json')));
  const current = vmHash();
  assert.deepEqual(stamp.files, vmSourceFiles(),
    'the VM source file set changed (file added/removed) — regenerate the chain: npm run rop3:regen');
  assert.equal(stamp.hash, current,
    'VM sources changed without regeneration — run npm run rop3:regen and review its diff');
});

test('the frozen routes equal the derivation statuses (no orphan / no silent drop)', () => {
  const derived = JSON.parse(read(path.join(FIX, 'derived.json'))).endings;
  const frozen = frozenIds();
  for (const id of frozen) {
    assert.equal(derived[id]?.status, 'REACHED', `ending ${id} frozen but derived.json says ${derived[id]?.status}`);
  }
  for (const [id, r] of Object.entries(derived)) {
    if (r.status === 'REACHED') assert.ok(frozen.includes(Number(id)), `ending ${id} derived REACHED but not frozen`);
  }
  // UNREACHED is a FINDING, not a silent gap: it must carry its transitive needs.
  for (const [id, r] of Object.entries(derived)) {
    if (r.status === 'UNREACHED') assert.ok(Array.isArray(r.needs), `unreached ending ${id} must record the gate needs that block it`);
  }
});

test('every frozen route replays exit-0 against the live VM (no exclusion list)', () => {
  const world = loadWorld();
  const ids = frozenIds();
  assert.ok(ids.length > 0);
  for (const id of ids) {
    const summary = replayEnding(id, { world, quiet: true });
    assert.equal(summary.status, 'VERIFIED-MODEL', `ending ${id} did not verify`);
    assert.equal(summary.ending, id);
    const route = JSON.parse(read(routeFile(id)));
    assert.ok(route.terminal.profileEndings.length === 4, `ending ${id}: 4-byte profile bank`);
    assert.equal((route.terminal.profileEndings[id >> 3] >>> (id & 7)) & 1, 1, `ending ${id}: bank bit set in terminal`);
  }
});

test('NEGATIVE: a non-hotspot {door:N} target is REFUSED (no fabricated door)', () => {
  const world = loadWorld();
  const session = newSession(world);
  session.loadMap(0);
  drain(session);
  const hot = liveHotspotIds(session, world);
  assert.ok(hot.size > 0, 'the opening scene must expose real hotspots for the rule to be meaningful');
  const bogus = 9999;
  assert.ok(!hot.has(bogus));
  assert.throws(() => applyRouteAction(session, { door: bogus }, world, 0, []),
    /not a live hotspot/, 'a fabricated door target must be refused');
});

test('NEGATIVE: chunk 3 (timer-expiry dispatch) is not a hotspot and is refused as a door', () => {
  const world = loadWorld();
  const session = newSession(world);
  session.loadMap(0);
  drain(session);
  assert.ok(!liveHotspotIds(session, world).has(3), 'chunk 3 must never be a scene hotspot');
  assert.throws(() => applyRouteAction(session, { door: 3 }, world, 0, []), /not a live hotspot/);
  for (const id of frozenIds()) {
    const route = JSON.parse(read(routeFile(id)));
    for (const step of route.steps) {
      assert.notEqual(step.action.door, 3, `ending ${id} step ${step.n}: {door:3} is the timer-expiry facade`);
    }
  }
});

test('PER-ENTER GATE: every loader enter is a documented genuinely-unreachable hop', () => {
  // The RoP2 per-enter loader-hop guard ported to pack 3 (see
  // enterHopVerdicts in fixtures/rop3-routes/derive.mjs): EVERY enter in a
  // route — not just a terminal one — must satisfy walk-first (R1), no-chain
  // (R2) and no-satisfied-door/sprite/edge (R3) against the PRE-hop banks.
  // The step-0 pre-hop bank is the live opening bank rebuilt here (never the
  // recorded field — this test re-derives it through the replay path).
  const world = loadWorld();
  for (const id of frozenIds()) {
    const route = JSON.parse(read(routeFile(id)));
    assert.ok(route.openingBank, `ending ${id}: no recorded openingBank`);
    const { bank: liveOpening } = openingBankOf(route, world);
    assert.deepEqual(liveOpening, route.openingBank, `ending ${id}: recorded openingBank drifts`);
    const verdicts = enterHopVerdicts(route.steps, liveOpening);
    assert.ok(verdicts.length > 0 || !route.steps.some((s) => s.action.enter !== undefined),
      `ending ${id}: route has enters but no verdicts`);
    for (const v of verdicts) {
      assert.equal(v.verdict, 'LEGITIMATE', `ending ${id} step ${v.step}: enter ${v.from}->${v.to} is a teleport — ${v.reason}`);
    }
  }
});

test('TERMINAL GATE: no frozen route reaches its ending by an unjustified loader enter', () => {
  // The RoP2 shape, adapted to RoP3 opcodes (see terminalGateOk in
  // fixtures/rop3-routes/derive.mjs): a terminal step that is a loader
  // `enter` is a teleport, and it stands only when a static cond ref into
  // the terminal func is fully satisfied by the final step's two banks
  // (pre-step bank, or the opening bank for a 1-step route, and the final
  // bank). Walk terminals (door/edge/waitTimer) are not audited here.
  const world = loadWorld();
  const opening = newSession(world);
  opening.loadMap(0);
  drain(opening);
  const openingBank = bankView(opening);
  for (const id of frozenIds()) {
    const route = JSON.parse(read(routeFile(id)));
    const last = route.steps[route.steps.length - 1];
    if (last.action.enter === undefined) continue;
    const prev = route.steps.length > 1 ? route.steps[route.steps.length - 2].bank : openingBank;
    assert.ok(terminalGateOk(route.site.scene, route.site.funcChunk, [prev, last.bank]),
      `ending ${id}: terminal step is {enter:${last.action.enter}} but no static cond ref into scene ${route.site.scene} F${route.site.funcChunk} is satisfied by the final banks — a bare teleport`);
  }
});