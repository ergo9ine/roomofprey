/** RoP2 G6 fast model-consistency data lock (no browser).
 *
 * Validates tests/headless/rop2-fast-routes-data.mjs standalone: the walked-
 * prefix savepoint/checkpoint geometry is internally consistent, the pack
 * room checkpoint embeds the savepoint banks, and (when the analysis sources
 * exist) every embed is deep-equal to its frozen VERIFIED-MODEL route. Also
 * locks the evidence-lane rule: EVERY RoP2 id (0..29) that is reachable
 * through the audited input model claims its ending on the pack-2 native
 * ending-bank lane (roomofprey2.profile, 4-byte bank,
 * store.encoding='native-ending-bank') — the old id <= 17 empty-coverage
 * workaround must stay gone; a route may return empty coverage.endings ONLY
 * through a named `unreachable:` driver exclusion (never silently).
 *
 * HONESTY-PASS additions (door verbs, text oracles, staged-pack policy):
 *   - the Node scene model audit (tests/headless/rop2-scene-model.mjs) is
 *     locked per route: EVERY re-frozen route is audit-clean — its door verbs
 *     all stand on real door/zone/sprite hotspots, no {door:13} survives
 *     anywhere (the expiry chunk is boot.js's scene-blind plan ban; the
 *     re-frozen hub beats are recorded as their native dispatch(2,13)
 *     equivalent), and the five TIME-GAMEOVER routes (3/4/6/22/27) end in
 *     the first-class {waitTimer:'expire'} clock step with the native
 *     consequence frozen in the bank (event bit 44) and in the step's
 *     expiry proof;
 *   - the embedded plans NEVER carry the banned {door:13} verb (the page's
 *     assertRoP2PlanStep would throw on submission);
 *   - the frozen per-step textbox textId oracle
 *     (tests/headless/rop2-fast-text-oracle.mjs) must equal the freshly
 *     recomputed mirror sequence, every frozen textId must decode to a
 *     NON-EMPTY scenario string, and the mirror tail runs must never raise
 *     a textMissing effect (the empty-textbox decode regression signal).
 *     The acquisition-popup stop points (the corrected VM stops every
 *     op62/op72 popup — ending 2's tail alone passes dozens) are counted
 *     per route and pinned.
 *   - MISSING PACK POLICY: when the environment declares the pack should
 *     exist (the .analysis/rop2 source corpus is present), an unstaged
 *     public/assets2 makes these audits FAIL with the stage instruction —
 *     CI can never silently skip them. A genuinely unstaged dev checkout
 *     (no source corpus either) stays a legitimate skip.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROP2_FAST_ROUTES, ROP2_FAST_ENDINGS } from './headless/rop2-fast-routes-data.mjs';
import { cases } from './headless/cases.mjs';
import { ROP2_FAST_TEXT_IDS } from './headless/rop2-fast-text-oracle.mjs';
import { roP2PackState, loadRoP2StagedModel, auditFastRoute, mirrorString } from './headless/rop2-scene-model.mjs';
import { auditPlainRoute } from './headless/rop2-scene-model.mjs';
import { ROP2_ENDING_ROUTES } from './headless/rop2-ending-routes-data.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROUTES_DIR = path.join(ROOT, '.analysis', 'rop2', 'routes');
const HAS_ROUTES = fs.existsSync(path.join(ROUTES_DIR, 'freeze.mjs'));

const packState = roP2PackState();

/** Fail (not skip) when this environment should have the pack staged. */
function requirePack(t) {
  if (packState.staged) return true;
  if (packState.sourcePresent) {
    t.diagnostic(`pack policy: source corpus at .analysis/rop2/assets but public/assets2 is not staged (${packState.hint})`);
    return false;
  }
  return null; // genuinely unstaged dev checkout: legitimate skip
}

/** True => staged; false => declared-but-missing (caller must fail);
 *  null => legitimate skip. */
function packDecision(t) {
  const decision = requirePack(t);
  if (decision === null) t.skip('RoP2 pack not staged and no source corpus present (dev checkout)');
  return decision;
}

const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };

// The five TIME-GAMEOVER endings that end in the honest {waitTimer:'expire'}
// clock step (3/4/6/22/27).
const TIMER_ROUTES = [3, 4, 6, 22, 27];

test('fast embeds exist for every frozen VERIFIED-MODEL route and are internally consistent', (t) => {
  // The honest ending census is the frozen corpus fixtures' OWN status, not
  // a literal: ids 9 and 16 are NOT-DERIVED (the corpus search finds no
  // route the R2 rules keep), so the embed must cover exactly the
  // VERIFIED-MODEL ids (28) — the old hardcoded 30 counted two endings that
  // were never derived.
  if (HAS_ROUTES) {
    const derived = [];
    const unreachable = [];
    for (let id = 0; id <= 29; id += 1) {
      const file = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, `ending-${id}.json`), 'utf8'));
      if ((file.status ?? 'VERIFIED-MODEL') === 'VERIFIED-MODEL') derived.push(id);
      else unreachable.push(`${id}:${file.status}`);
    }
    t.diagnostic(`fixture census: ${derived.length} VERIFIED-MODEL ids, unreachable ${JSON.stringify(unreachable)}`);
    assert.deepEqual(ROP2_FAST_ENDINGS, derived, 'fast embeds cover exactly the fixture VERIFIED-MODEL ids (no literal census)');
  } else {
    t.skip('no frozen corpus fixtures to derive the honest census from (dev checkout)');
  }
  for (const id of ROP2_FAST_ENDINGS) {
    const r = ROP2_FAST_ROUTES[id];
    assert.equal(r.ending, id);
    assert.equal(r.status ?? 'VERIFIED-MODEL', 'VERIFIED-MODEL');
    assert.equal(r.steps[0].action.opening, true, `ending ${id}: step 0 is the opening`);
    assert.ok(Number.isInteger(r.savepointStep) && r.savepointStep >= 0 && r.savepointStep < r.steps.length, `ending ${id}: savepoint index`);
    assert.deepEqual(r.savepointBank, r.steps[r.savepointStep].bank, `ending ${id}: savepoint bank = walked-prefix end oracle`);
    const tail = r.steps.slice(r.savepointStep + 1);
    assert.equal(r.plan.steps.length, tail.length, `ending ${id}: plan covers the whole divergent tail`);
    assert.equal(r.plan.fast.skip, true, `ending ${id}: fast plan is skip-driven`);
    // G6/G7: the savepoint sits at the end of the replayed prefix, right
    // before the tail begins. Three genuinely-legal shapes:
    //  (a) the walked prefix stops at a scene boundary and the tail's first
    //      action is a loader enter (classic 28-ending shape);
    //  (b) the route is FULLY navigated in-engine (G7 corrected cond-6 model:
    //      zero loader enters, the whole tail is walked by door/edge/mix/use/
    //      disasm/charMenu), so the checkpoint is the post-opening room and
    //      the tail starts at an in-engine navigation verb;
    //  (c) a TIME-GAMEOVER route (3/4/6/22/27): the checkpoint is taken at
    //      the first room-idle point where the chapter clock is ARMED, so it
    //      carries `timerRemainingMs > 0` (native loadTimer re-arm through
    //      importCheckpoint) and the tail ENDS in the {waitTimer:'expire'}
    //      clock step that runs that armed timer to zero.
    const nextStep = r.steps[r.savepointStep + 1];
    const hasLoaderEnter = r.steps.some((s) => s.action.enter !== undefined);
    const isTimerRoute = TIMER_ROUTES.includes(id);
    if (isTimerRoute) {
      const tailLast = r.steps[r.steps.length - 1];
      assert.equal(tailLast.action.waitTimer, 'expire', `ending ${id}: TIME route must end in the clock-expiry step`);
      assert.ok(r.envelope.checkpoint.timerRemainingMs > 0,
        `ending ${id}: TIME checkpoint must carry an armed chapter clock (timerRemainingMs > 0, got ${r.envelope.checkpoint.timerRemainingMs})`);
      assert.ok(r.plan.steps.some((a) => a.waitTimer === 'expire'), `ending ${id}: fast plan carries the waitTimer verb`);
      // boot.js's scene-blind plan ban: the expiry chunk may never ride a
      // door verb into a submitted plan (the replay records dispatch(2,13)
      // for the hub 13-zone beats instead).
      assert.ok(!r.plan.steps.some((a) => a.door === 13), `ending ${id}: plan carries a banned {door:13} verb`);
      assert.ok(!r.steps.some((s) => s.action.door === 13), `ending ${id}: frozen route carries a banned {door:13} step`);
      // A TIME route's checkpoint is deliberately NOT bound by the walked-prefix
      // rule below: gen-fast-data moves it FORWARD to the first room-idle stop
      // whose chapter clock is already armed (an op28 minute store ran), which
      // can legitimately sit at or past a loader enter — ending 27 checkpoints
      // on its own {enter:126} step for exactly that reason. The contract that
      // does bind is the clock itself, and it was only enforced generator-side
      // (tryResumable's `timerRemainingMs > 0`). Pin it here too, so a
      // checkpoint taken before the clock is armed fails loudly instead of
      // producing a tail whose {waitTimer:'expire'} has nothing to expire.
      const cp = r.envelope?.checkpoint;
      assert.ok(cp && cp.timerRemainingMs > 0,
        `ending ${id}: TIME route checkpoint must carry an armed chapter clock (got ${String(cp?.timerRemainingMs)})`);
      assert.ok(cp.rop2?.state?.timer2?.limitMs > 0,
        `ending ${id}: TIME route checkpoint must carry the armed timer2 limit (got ${String(cp.rop2?.state?.timer2?.limitMs)})`);
    } else if (hasLoaderEnter) {
      // The old form demanded the savepoint sit IMMEDIATELY before the enter
      // (`nextStep.action.enter !== undefined`), which was incidental rather
      // than the property the message names. tryResumable moves the savepoint
      // back to the nearest stop that survives an export -> import -> export
      // round trip — ending 26 now checkpoints at 43 with its first enter at
      // 45 — so "immediately before" broke while "before" stayed true.
      // Assert what the message actually claims, and assert it directly.
      const firstEnter = r.steps.findIndex((s, i) => i > 0 && s.action.enter !== undefined);
      assert.ok(firstEnter > 0, `ending ${id}: flagged as carrying a loader enter but none found`);
      assert.ok(r.savepointStep < firstEnter,
        `ending ${id}: savepoint (${r.savepointStep}) sits before the first enter (${firstEnter})`);
      assert.equal(r.steps.slice(1, r.savepointStep + 1).filter((s) => s.action.enter !== undefined).length, 0,
        `ending ${id}: the prefix up to the checkpoint must be walked, with no loader enter in it`);
    } else {
      assert.equal(r.navigation?.facadeEnters, 0, `ending ${id}: zero-enter route must be flagged fully-navigated`);
      // This used to demand savepointStep === 0 — "right after the opening" —
      // which was true before the engine was corrected. It is not now: scene
      // 0's entry runs the prologue quiz select, so a map-0 checkpoint parks on
      // an interactive wait and importCheckpoint REFUSES it (that guard exists
      // because resuming into a select produces an envelope that cannot round
      // trip). gen-fast-data's tryResumable therefore walks the savepoint to
      // the nearest prefix end that survives an export -> import -> export
      // round trip, which for ending 1 is step 8.
      //
      // So the honest rule is not "step 0" but "the earliest RESUMABLE stop,
      // and the route still walks from there" — asserted below. Pinning 0
      // would only be satisfiable by relaxing importCheckpoint's guard.
      assert.ok(Number.isInteger(r.savepointStep) && r.savepointStep >= 0
        && r.savepointStep < r.steps.length - 1,
        `ending ${id}: fully-navigated checkpoint is a real resumable stop inside the walk (got ${r.savepointStep} of ${r.steps.length})`);
      assert.equal(r.steps.slice(1, r.savepointStep + 1).filter((s) => s.action.enter !== undefined).length, 0,
        `ending ${id}: nothing before the checkpoint may be a loader enter — the prefix must be walked`);
      // `dispatch` covers the native OK-key equivalence dispatch(2,13) the
      // hub C13 beats are recorded as (the {door:13} verb is banned from
      // every plan by boot.js assertRoP2PlanStep).
      assert.ok(nextStep !== undefined && (nextStep.action.door !== undefined
        || nextStep.action.edge !== undefined || nextStep.action.mix !== undefined
        || nextStep.action.use !== undefined || nextStep.action.disasm !== undefined
        || nextStep.action.charMenu !== undefined || nextStep.action.dispatch !== undefined), `ending ${id}: fully-navigated tail must start at an in-engine verb`);
    }
    // checkpoint envelope: the pack room checkpoint must carry the savepoint banks.
    const env = r.envelope;
    assert.equal(env.format, 'roomofprey2-checkpoint-v1', `ending ${id}: pack envelope`);
    assert.equal(env.version, 1);
    const cp = env.checkpoint;
    assert.equal(cp.pack, 'roomofprey2', `ending ${id}: pack-tagged room checkpoint`);
    assert.equal(cp.route, 0, `ending ${id}: first-cycle checkpoint`);
    assert.equal(cp.mapId, r.savepointBank.mapId, `ending ${id}: checkpoint scene = savepoint scene`);
    const state = cp.rop2.state;
    assert.deepEqual(trim(state.eventBytes), r.savepointBank.events, `ending ${id}: checkpoint events`);
    assert.deepEqual(trim(state.selectBytes), r.savepointBank.select, `ending ${id}: checkpoint select bank`);
    assert.deepEqual(trim(state.situBytes), r.savepointBank.situ, `ending ${id}: checkpoint situ bank`);
    assert.deepEqual(state.itemSlots, r.savepointBank.inventory, `ending ${id}: checkpoint inventory`);
    assert.equal(state.heroChar ?? -1, r.savepointBank.heroChar, `ending ${id}: checkpoint hero`);
    assert.equal(cp.rop2.roomId, r.savepointBank.room, `ending ${id}: checkpoint room key`);
    // fresh-profile: the tail's terminal bit must start UNSET in the envelope
    assert.ok(cp.rop2.profileEndings.every((b) => b === 0), `ending ${id}: checkpoint profile is the fresh (unset) bank`);
  }
});

test('fast embeds match the frozen analysis routes (steps/terminal/site byte-equal)', { skip: !HAS_ROUTES }, () => {
  for (const id of ROP2_FAST_ENDINGS) {
    const file = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, `ending-${id}.json`), 'utf8'));
    const r = ROP2_FAST_ROUTES[id];
    assert.deepEqual(r.steps, file.steps, `ending ${id}: steps embed drifted`);
    assert.deepEqual(r.terminal, file.terminal, `ending ${id}: terminal embed drifted`);
    assert.deepEqual(r.site, file.site, `ending ${id}: site embed drifted`);
    assert.deepEqual(r.picks, file.picks, `ending ${id}: picks embed drifted`);
    assert.deepEqual(r.navigation, file.navigation, `ending ${id}: navigation embed drifted`);
  }
});

// ---------------------------------------------------------------------------
// Door-verb hotspot audit lock (HONESTY pass; timer pass re-measured).
// Measured truth, pinned: EVERY re-frozen route is audit-clean — each
// {door:N} verb stands on a real door/zone/sprite hotspot of the scene it
// fires in (live door containers + live event zones + the staged scenario's
// placed-sprite event ids), no {door:13} exists anywhere (boot.js
// assertRoP2PlanStep bans the expiry chunk from EVERY plan — the hub C13
// beats are recorded as their exact native dispatch(2,13) equivalent), and
// the five TIME-GAMEOVER routes end in the first-class {waitTimer:'expire'}
// clock step with the native consequence frozen (event bit 44 in the step
// bank + the expiry proof). Any other result means the scenario/routes data
// OR the scene model changed — this test fails loudly either way.
// ---------------------------------------------------------------------------
test('fast door-verb audit: every re-frozen tail is hotspot-clean (zero door:13) and the five TIME tails end in the honest waitTimer expiry', (t) => {
  const staged = packDecision(t);
  if (staged === false) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present). ${packState.hint}`);
  }
  if (staged !== true) return;
  const model = loadRoP2StagedModel();
  assert.ok(model, 'staged scenario + content load through the genuine product readers');
  for (const id of ROP2_FAST_ENDINGS) {
    const r = ROP2_FAST_ROUTES[id];
    assert.ok(!r.plan.steps.some((a) => a.door === 13),
      `ending ${id}: the embedded plan carries {door:13} — the page's assertRoP2PlanStep would throw on submission`);
    assert.ok(!r.steps.some((s) => s.action.door === 13),
      `ending ${id}: a frozen step carries the banned {door:13} facade verb (record the hub beat as dispatch(2,13), the TIME tail as {waitTimer:'expire'})`);
    const audit = auditFastRoute(model, r);
    assert.equal(audit.reject, null, `ending ${id}: fast tail door audit (${JSON.stringify(audit.reject)})`);
    if (TIMER_ROUTES.includes(id)) {
      const last = r.steps[r.steps.length - 1];
      assert.equal(last.action.waitTimer, 'expire', `ending ${id}: the TIME tail must end in the honest clock-expiry step`);
      assert.deepEqual(last.expiry, { chunk: 13, trigger: 255, eventBit: 44 }, `ending ${id}: frozen expiry proof`);
      assert.equal((last.bank.events[5] >>> 4) & 1, 1, `ending ${id}: event bit 44 set in the final bank (native expiry consequence)`);
      assert.equal(last.bank.wait, 'gameover', `ending ${id}: the expiry dispatch carries the route to its gameover`);
      assert.equal(r.terminal.kind, 'gameover', `ending ${id}: TIME-GAMEOVER ending`);
      // Chunk 13 must reach the site scene ONLY through the clock step: no
      // door/dispatch verb of 13 may fire while standing at the site scene.
      const site = r.site.scene;
      const bad13 = r.steps.filter((s) => s.beforeMap === site
        && (s.action.door === 13 || s.action.dispatch === 13));
      assert.equal(bad13.length, 0, `ending ${id}: direct chunk-13 verb at the site scene ${site}: ${JSON.stringify(bad13.map((s) => s.n))}`);
      const effTypes = audit.stepEffects.at(-1).map((e) => e.type);
      assert.ok(effTypes.includes('timerExpiry'), `ending ${id}: mirror expiry effects ${JSON.stringify(effTypes)}`);
    }
  }
});

test('acquisition-popup stop points: the corrected VM stops the tail drain at every acquisition popup (op62/op72 -> wait=popup)', (t) => {
  const staged = packDecision(t);
  if (staged === false) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present). ${packState.hint}`);
  }
  if (staged !== true) return;
  const model = loadRoP2StagedModel();
  const seen = {};
  for (const id of ROP2_FAST_ENDINGS) {
    const r = ROP2_FAST_ROUTES[id];
    const audit = auditFastRoute(model, r);
    const popups = audit.stepEffects.reduce((n, effs) => n + effs.filter((e) => e.type === 'popup').length, 0);
    if (popups) seen[id] = popups;
  }
  t.diagnostic(`popup stop points per fast tail: ${JSON.stringify(seen)}`);
  // Ending 2 alone passes ~44 acquisition popups (the job's measurement floor
  // for the heaviest route); the corrected VM must keep counting them.
  assert.ok((seen[2] ?? 0) >= 40, `ending 2 acquisition-popup flood (measured ${JSON.stringify(seen)})`);
  const total = Object.values(seen).reduce((a, b) => a + b, 0);
  assert.ok(total >= 45, `the corrected VM stops at dozens of acquisition popups across the fleet (measured ${JSON.stringify(seen)})`);
});

test('plain lanes carry the same door-verb audit: batch-1 routes are hotspot-clean end to end (no facade door verb left to exclude)', (t) => {
  const staged = packDecision(t);
  if (staged === false) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present). ${packState.hint}`);
  }
  if (staged !== true) return;
  const model = loadRoP2StagedModel();
  for (const id of Object.keys(ROP2_ENDING_ROUTES)) {
    const route = ROP2_ENDING_ROUTES[id];
    const audit = auditPlainRoute(model, route);
    assert.equal(audit.reject, null, `plain route ${id}: the walked prefix still plays a facade door verb (${JSON.stringify(audit.reject)}) — the plain lane may only claim what the audit passes`);
    assert.ok(audit.stepsRun >= 1, `plain route ${id}: the mirror replayed the walked prefix`);
  }
});

// ---------------------------------------------------------------------------
// Frozen per-step textbox textId oracle + textMissing guard (HONESTY pass).
// A scenario-string decode regression produces 'textMissing' effects and
// empty textboxes; neither may ever pass green.
// ---------------------------------------------------------------------------
test('frozen fast-tail textId oracle equals the mirror recomputation, with zero textMissing and no empty strings', (t) => {
  const staged = packDecision(t);
  if (staged === false) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present). ${packState.hint}`);
  }
  if (staged !== true) return;
  const model = loadRoP2StagedModel();
  let totalIds = 0;
  for (const id of ROP2_FAST_ENDINGS) {
    const r = ROP2_FAST_ROUTES[id];
    const audit = auditFastRoute(model, r);
    assert.equal(audit.textMissing, 0, `ending ${id}: mirror tail raised textMissing (empty textbox decode regression)`);
    const frozen = ROP2_FAST_TEXT_IDS[id];
    assert.ok(Array.isArray(frozen), `ending ${id}: frozen textId oracle present`);
    assert.equal(frozen.length, audit.textIds.length, `ending ${id}: oracle covers every executed tail step`);
    for (let i = 0; i < frozen.length; i += 1) {
      assert.deepEqual(frozen[i], audit.textIds[i], `ending ${id}: step ${frozen[i]?.n} textId sequence drifted`);
      // Each textId is checked against the scene whose bank the VM actually
      // decoded it from — the firing textbox effect's mapId — NOT the step's
      // end scene. A step may cross a map transition mid-drain (ending 4 step
      // n=111 fires textId 63 at scene 27, whose entry 63 is the real line
      // "물이 점점 더 차올랐다", BEFORE the mapEnter 28; scene 28's bank
      // holds only ids 0..62, so the old step-scene check read an empty
      // string for a line the player genuinely saw). Pairing by firing order
      // keeps the sequence lock AND the every-shown-line-non-empty rule.
      const fired = audit.stepEffects[i]
        .filter((e) => e.type === 'textbox' && Number.isInteger(e.textId))
        .map((e) => ({ textId: e.textId, scene: e.mapId }));
      assert.deepEqual(fired.map((f) => f.textId), audit.textIds[i].textIds,
        `ending ${id}: step ${frozen[i]?.n} firing order matches the textId sequence`);
      for (const f of fired) {
        const text = mirrorString(model, f.scene, f.textId);
        assert.ok(text && text.trim().length > 0,
          `ending ${id}: textId ${f.textId} fired at scene ${f.scene} decodes to an EMPTY string`);
        totalIds += 1;
      }
    }
  }
  assert.ok(totalIds >= 17, `the oracle carries the frozen per-step textbox sequence (${totalIds} ids)`);
});

test('fast cases are registered browser-live and every RoP2 id claims its ending on the pack-2 native lane unless excluded by name', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  assert.match(casesSrc, /runFreshRoP2FastEnding\(ctx, n\)/, 'the fast-case factory claims every ending (no id <= 17 gating)');
  assert.doesNotMatch(casesSrc, /claimEnding:\s*n\s*>\s*17/, 'the old id <= 17 claim gate is gone from cases.mjs');
  const driverSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop2-fast-driver.mjs'), 'utf8');
  assert.doesNotMatch(driverSrc, /claimEnding|pack2-lane-only/, 'the fast driver has no empty-coverage workaround branch');
  // An empty coverage.endings may appear ONLY inside the named-exclusion
  // return (never as a silent workaround): the one occurrence sits after the
  // audit rejection is stamped unreachable:...
  const emptyClaim = driverSrc.indexOf('endings: []');
  assert.notEqual(emptyClaim, -1, 'the driver carries the exclusion return');
  assert.ok(driverSrc.slice(0, emptyClaim).includes('reject.tag'),
    'the empty-endings return is gated behind the named door-verb audit (never silent)');
  const evidenceSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop2-ending-driver.mjs'), 'utf8');
  assert.match(evidenceSrc, /encoding:\s*'native-ending-bank'/, 'the shared evidence claims the native ending-bank lane');
  assert.match(evidenceSrc, /key:\s*ROP2_PROFILE_KEY/, 'claimed on roomofprey2.profile');
  assert.match(evidenceSrc, /inputLayer:\s*'console-verbs'/, 'both ending drivers tag the console-verbs input layer (item 5)');
  for (const id of ROP2_FAST_ENDINGS) {
    const c = cases.find((x) => x.id === `fresh-chain-rop2-fast-ending${id}`);
    assert.ok(c, `case fresh-chain-rop2-fast-ending${id} registered`);
    assert.equal(c.layer, 'browser-live');
    assert.equal(c.timeoutMs, 600_000);
    assert.ok(c.tags.includes('rop2') && c.tags.includes('fast'), `tags: ${c.tags.join(',')}`);
    assert.ok(id >= 0 && id <= 29, `ending ${id}: fast lanes claim ids 0..29 (pack-2 bank max 29)`);
  }
});
