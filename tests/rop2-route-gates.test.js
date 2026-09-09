/** Pack-2 route-gate pin (no browser) — the gates pack 3 asserts at test time,
 *  ported beside the green 30/30 replay (`tests/rop2-g5-routes.test.js`,
 *  untouched). Nothing here re-derives or weakens anything: every frozen
 *  `tests/fixtures/rop2-routes/ending-N.json` is read, never written, and the
 *  deriver-side `enterHopVerdicts` / `terminalGateOk` from
 *  `tests/fixtures/rop2-routes/derive.mjs` are imported, not copied.
 *
 * Ported from `tests/rop3-routes.test.js` (read, not paraphrased):
 *  1. NEGATIVE fabricated-door probes — `{door:9999}` refused with
 *     /not a live hotspot/ at the opening; the timer-expiry chunk (13) never
 *     taken as a door verb in any frozen route (TIME tails use the honest
 *     `{waitTimer:'expire'}`). DIVERGENCE PINNED: pack 3 asserts chunk 3 is
 *     never a hotspot; pack 2 CANNOT assert that for 13 — event id 13 is a
 *     genuine scene-0 hotspot (door ids and cond-chunk numbers share a
 *     namespace), so the portable core is refusal-of-fabrication + no-door-13
 *     in the corpus, asserted below.
 *  2. PER-ENTER loader-hop gate with LIVE opening-bank re-derivation — the
 *     step-0 bank is rebuilt here through the replay path (`openingBankOf`,
 *     never the recorded field) and must equal the frozen step-0 bank; then
 *     every `enter` in every route must be LEGITIMATE (R1 walk-first, R2
 *     no-chain, R3 no-satisfied-door/edge).
 *  3. TERMINAL gate — a terminal `{enter:N}` stands only when a static cond
 *     ref into the terminal func is satisfied by the final two banks; walk
 *     terminals (door/edge/waitTimer) are not audited.
 *
 * Plus the bite proof: a forged `{enter:5}` teleport with VM-true
 * (self-consistent) banks PASSES the replay's step checks yet is REJECTED by
 * both loader-hop gates — the exact forgery the replay alone would accept.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorld, newSession, liveHotspotIds, bankView, openingBankOf, applyDoorGate, replayStepsAccept, drainToIdle, EXPIRY_CHUNK } from './fixtures/rop2-route-gates/gates.mjs';
import { enterHopVerdicts, terminalGateOk } from './fixtures/rop2-routes/derive.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROUTES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
const routeFile = (id) => path.join(ROUTES_DIR, `ending-${id}.json`);
const routeIds = [...Array(30).keys()].filter((id) => fs.existsSync(routeFile(id)));
assert.ok(routeIds.length === 30, `expected all 30 frozen routes, found ${routeIds.length}`);
const load = (id) => JSON.parse(fs.readFileSync(routeFile(id), 'utf8'));
const world = loadWorld();

test('NEGATIVE: a non-hotspot {door:N} target is REFUSED (no fabricated door)', () => {
  const session = newSession(world);
  session.loadMap(0);
  drainToIdle(session, [0]); // the opening select answered 0 (probe-local, never compared to frozen banks)
  const hot = liveHotspotIds(session);
  assert.ok(hot.size > 0, 'the opening scene must expose real hotspots for the rule to be meaningful');
  const bogus = 9999;
  assert.ok(!hot.has(bogus));
  assert.throws(() => applyDoorGate(session, bogus, 0),
    /not a live hotspot/, 'a fabricated door target must be refused');
});

test('NEGATIVE: the timer-expiry chunk is never taken as a door verb (honest clock only)', () => {
  assert.equal(EXPIRY_CHUNK, 13, 'pack 2 timer-expiry dispatch chunk');
  // DIVERGENCE from pack 3, pinned not hidden: pack 3 asserts chunk 3 is never
  // a hotspot. Pack 2 cannot — event id 13 IS a genuine scene-0 hotspot (door
  // event ids and cond-chunk numbers share a namespace), so a blanket
  // "{door:13} always refused" probe would false-positive on honest play.
  const session = newSession(world);
  session.loadMap(0);
  drainToIdle(session, [0]); // probe-local answer, never compared to frozen banks
  assert.ok(liveHotspotIds(session).has(13), 'scene-0 hotspot 13 exists: the chunk-3 probe does not transfer byte-for-byte');
  // The portable core that DOES transfer: no frozen route takes the expiry
  // chunk as a door verb anywhere, and every TIME-GAMEOVER tail (3/4/6/22/27)
  // ends in the honest {waitTimer:'expire'} clock step.
  for (const id of routeIds) {
    const route = load(id);
    for (const step of route.steps) {
      assert.notEqual(step.action.door, EXPIRY_CHUNK,
        `ending ${id} step ${step.n}: {door:13} is the timer-expiry facade — use {waitTimer:'expire'}`);
    }
  }
  for (const id of [3, 4, 6, 22, 27]) {
    const route = load(id);
    const last = route.steps.at(-1);
    assert.equal(last.action.waitTimer, 'expire', `ending ${id}: TIME tail ends with the honest clock step`);
  }
});

test('PER-ENTER GATE: opening bank re-derives live and every loader enter is LEGITIMATE', () => {
  for (const id of routeIds) {
    const route = load(id);
    // Live opening-bank re-derivation (pack 3 shape): rebuilt through the
    // replay path here, never trusted from the recorded field.
    const { bank: liveOpening } = openingBankOf(route, world);
    assert.deepEqual(liveOpening, route.steps[0].bank, `ending ${id}: frozen step-0 bank drifts from the live opening`);
    const verdicts = enterHopVerdicts(null, route.steps);
    const nEnters = route.steps.filter((s) => s.action && s.action.enter !== undefined).length;
    assert.equal(verdicts.length, nEnters, `ending ${id}: one verdict per enter`);
    for (const v of verdicts) {
      assert.equal(v.verdict, 'LEGITIMATE', `ending ${id} step ${v.step}: enter ${v.from}->${v.to} is a teleport — ${v.reason}`);
    }
  }
});

test('TERMINAL GATE: no frozen route reaches its ending by an unjustified loader enter', () => {
  let audited = 0;
  for (const id of routeIds) {
    const route = load(id);
    const last = route.steps[route.steps.length - 1];
    if (last.action.enter === undefined) continue; // walk terminals not audited here
    audited += 1;
    const prev = route.steps[route.steps.length - 2].bank;
    assert.ok(terminalGateOk(route.site.scene, route.site.funcChunk, [prev, last.bank]),
      `ending ${id}: terminal step is {enter:${last.action.enter}} but no static cond ref into scene ${route.site.scene} F${route.site.funcChunk} is satisfied by the final banks — a bare teleport`);
  }
  assert.equal(audited, 12, 'exactly the 12 enter-terminal routes are audited (11,12,14,15,20,21,23,24,25,26,28,29)');
});

test('NEGATIVE BITE: a forged {enter:5} teleport with VM-true banks passes the replay steps but BOTH gates REJECT it', () => {
  // The forgery: opening + a single hand-edited loader hop straight to scene
  // 5 (ending 0's site), with banks recorded FROM THE LIVE VM — self-consistent
  // by construction, exactly what a hand-edited teleport would carry. The
  // forged picks [0,...] answer the opening select the way the frozen routes do.
  const forgedPicks = [0, 0, 0, 0];
  const opener = openingBankOf({ picks: [...forgedPicks] }, world);
  const forger = newSession(world);
  forger.loadMap(0);
  drainToIdle(forger, [...forgedPicks]);
  forger.loadMap(5);
  const endState = drainToIdle(forger, [...forgedPicks]);
  assert.equal(endState, 'idle', 'the forged hop drains cleanly in-engine (nothing refuses loadMap)');
  const forged = [
    { action: { opening: true }, bank: opener.bank },
    { action: { enter: 5 }, bank: bankView(forger), beforeMap: 0 },
  ];
  // 1. The current replay's step checks ACCEPT the forgery (the hole).
  const live = replayStepsAccept(forged, world, [...forgedPicks]);
  assert.notEqual(live.wait, 'gameover', 'the forgery reaches no ending — yet every step check accepts it');
  assert.equal((live.profile.endings[0 >> 3] >>> (0 & 7)) & 1, 0, 'ending-0 profile bit unset: fabrication, not play');
  // 2. The per-enter gate REJECTS it (R1: first locomotion, zero prior transitions).
  const verdicts = enterHopVerdicts(null, forged);
  assert.equal(verdicts.length, 1, 'one verdict for the one forged enter');
  assert.equal(verdicts[0].verdict, 'ILLEGITIMATE', 'the per-enter gate must reject the forged teleport');
  assert.match(verdicts[0].reason, /R1 walk-first violated/, 'rejected for the walk-first reason');
  // 3. The terminal gate REJECTS it too (no static cond ref into 5/F3 holds
  // under the opening banks — the real route needs 58 setup steps first).
  assert.equal(terminalGateOk(5, 3, [forged[0].bank, forged[1].bank]), false,
    'the terminal gate must reject a bare {enter:5} under opening banks');
});
