// Consolidated unit suite (split p2 of 4): tests/unit/rop6/rop6-solve-p2.test.js
// Split verbatim from tests/unit/rop6/rop6-solve.test.js (CI-01); see that partition list in the git history.
import { makeRoot, solveSearch } from '../../../scripts/lib/rop6-solve/search.mjs';
import { Sim } from '../../../scripts/lib/rop6-solve/sim.mjs';
import { buildPlan, chainPlan, DSL_VERSION, executePlan, getSolveEnv, solveMap, solveStory, startFromMap, startFromRow, startFromSave } from '../../../scripts/rop6-solve.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const TRUTH = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop6-solve', 'truth.json'), 'utf8'));
const STORY = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop6-solve', 'story.json'), 'utf8'));
const env = await getSolveEnv();

let storyResult = null; // the New-Game chain, solved once by the story test and reused by the rows test
const bitsOf = (sim, ids) => ids.map((b) => sim.gs.getSwitchEvent(b));

test('solve story: from ladder row 0 (serial 1 — New Game is serial 0, below) the solver walks the story to map 8 alone, the joined plan executes end to end, map 8 is SOLVED through the played talent belt (SV4: the fresh-hold wall is gone)', async () => {
  const start = startFromRow(env, 0);
  const story = await solveStory({ env, startState: start, maxMaps: 6, budget: { ms: 120000 } });
  storyResult = story;
  assert.equal(story.stopped, 'maxMaps');
  assert.deepEqual(story.maps.map((m) => [m.map, m.toMap, m.solved, m.verified, m.joinedVerified]), [[1, 16, true, true, true], [16, 4, true, true, true], [4, 5, true, true, true], [5, 6, true, true, true], [6, 7, true, true, true], [7, 8, true, true, true]]);
  // the deterministic numbers are pinned by tests/fixtures/rop6-solve/story.json (regen.mjs --check): a solver change shows as a diff
  assert.deepEqual(story.maps.map((m) => ({ map: m.map, toMap: m.toMap, actions: m.macro.length, steps: m.plan.steps.length, arrival: m.plan.arrival.length, strategy: m.strategy, expanded: m.stats.expanded, evals: m.stats.evals, macro: m.macro })),
    STORY.maps.map(({ map, toMap, actions, steps, arrival, strategy, expanded, evals, macro }) => ({ map, toMap, actions, steps, arrival, strategy, expanded, evals, macro })), 'the story table matches story.json');
  // the hub of map 1: the earned tab quick-time, the trigger, the op196-armed menu close (the only entry to the epi-0 chapter)
  assert.deepEqual(story.maps[0].macro, [{ k: 'qte', outcome: 'win' }, { k: 'tap', uid: 2 }, { k: 'menu', mode: 2 }]);
  // SV2: a plan ends at the LAST departure from its home map — the 159 excursion (2100, back on map 1 at 2101) is crossed
  // INSIDE map 1's plan, and the tap + menu close belong to the plan (SV1 cut at the excursion: end map 159, both in `arrival`)
  const m1 = story.maps[0];
  assert.ok(m1.plan.steps.some((s) => s.a === 'tap' && s.uid === 2) && m1.plan.steps.some((s) => s.a === 'menu' && s.mode === 2));
  assert.ok(m1.plan.steps.some((s) => s.expect?.map === 159), 'the excursion is inside the plan');
  assert.deepEqual([m1.plan.end.map, m1.plan.arrival.every((s) => s.a === 'advance')], [16, true], 'the exit is map 16 (2014 -> 2 -> 3 -> 16); arrival = the new hub\'s text taps');
  // the map-5 ladder of PP r12: items 2, 3 then the release/rush/timing/slide gauntlet, two select rows
  const m5 = story.maps[3];
  assert.ok(m5.plan.steps.some((s) => s.a === 'choice') && m5.plan.steps.some((s) => s.a === 'qte' && s.kind === 'timing') && m5.plan.steps.some((s) => s.a === 'qte' && s.kind === 'slide'));
  // the joined plan, played continuously from the row-0 start on ONE session, must match every carried-store expect
  const joined = chainPlan(story.maps);
  const ex = executePlan(env, start, joined, { stopAtFirstFailure: false });
  assert.equal(ex.ok, true, JSON.stringify(ex.failures.slice(0, 3)));
  assert.equal(ex.sim.fieldNo(), 8);
  assert.deepEqual(ex.sim.slots(), [5], 'the hammer of map 6 survives to map 8');
  // the solver independently reproduces the PP-decoded ladders of maps 5 and 6 (PP-production-path.md r12 'The map-5 ladder', step c):
  const path = ex.sim.loop.crossState().path;
  for (const f of ['field-tap:3:5030', 'field-tap:5:5050', 'field-tap:2:5020', 'field-tap:6:5060', 'field-tap:5:6050', 'field-tap:7:6070', 'field-tap:2:6020']) assert.ok(path.includes(f), `${f} in the joined cross log`);
  assert.deepEqual(bitsOf(ex.sim, [516, 517, 519, 812, 16, 12]), [1, 1, 1, 1, 1, 1], '5031 sets 516+812, 5034 sets 517, 5026 sets 519, 6054 sets 16, 6026 sets 12');
  assert.ok(path.filter((p) => p.startsWith('verdict:qte:')).length >= 6, 'release@5028, rush@5012, release@5016, timing@5017, slide, rush@6024, release@4037 — each earned by a gesture');
  // map 8 (SV4): the belt PLAYS — nine searched answers win the interrogation and the map exits to 9
  const m8 = await solveMap({ env, startState: story.maps[5].next, strategy: 'iw2', budget: { ms: 60000 } });
  assert.equal(m8.solved, true, JSON.stringify(m8.stuck?.walls?.map((w) => w.why) ?? m8.stuck?.reason));
  assert.equal(m8.strategy, 'iw2');
  assert.equal(m8.verified, true, 'the winning plan replays exactly');
  assert.deepEqual(m8.plan.end, { map: 9, block: 9000 }, 'the won belt exits to map 9');
  const answers = m8.macro.filter((a) => a.k === 'talent').map((a) => a.answer);
  assert.deepEqual(answers, [0, 0, 0, 1, 1, 1, 0, 1, 1], 'the search derives TL1 S4\u2019s walkthrough key (T,T,T,L,L,L,T,L,L) by itself');
  assert.deepEqual(m8.macro.slice(0, 10).map((a) => a.k), ['use', 'qte', 'tap', 'minigame', 'tap', 'qte', 'qte', 'qte', 'qte', 'qte'], 'use 5@uid4, rush, uid2, the 3195 roll, uid8, then the five gauntlet quick-times');
  assert.deepEqual({ solved: m8.solved, strategy: m8.strategy, macro: m8.macro, end: m8.plan.end, expanded: m8.stats.expanded, evals: m8.stats.evals },
    { solved: STORY.map8.solved, strategy: STORY.map8.strategy, macro: STORY.map8.macro, end: STORY.map8.end, expanded: STORY.map8.expanded, evals: STORY.map8.evals }, 'the win of map 8 is pinned');
  assert.ok(m8.plan.steps.some((s) => s.a === 'minigame' && s.kind === 'roll' && JSON.stringify(s.input) === '[3,1,9,5]'), 'the 8021 RollNumber win is the player key 3195 (MG1)');
  assert.ok(!m8.plan.steps.some((s) => s.a === 'talent' && s.answer === 2), 'no countdown leg on the win path (all nine are presses)');
});

test('solve: mission rows are an opt-in last resort — the default never abandons a map through the episode menu; with rows on, only a row the menu LISTS fires', async () => {
  const s = makeRoot(env, { checkpoint: null, ...startFromRow(env, 0) })();
  assert.equal(s.fieldNo(), 1);
  assert.equal(s.loop.getClearGoalState(1), 0, 'row 1 is not listed yet on map 1 (no op220/223 armed it)');
  assert.equal(s.act({ k: 'row', row: 1 }).ok, false, 'an unlisted row is refused by name, never fired');
  assert.match(s.act({ k: 'row', row: 1 }).why, /row:not-listed:1/);
  assert.equal(s.act({ k: 'row', row: 6 }).why, 'row:not-on-the-ladder:6', 'type-1 rows are not on the ladder');
  // map 8 after the story: rows 1.. are listed (2009/4002 armed them); the row pass is the only way the search leaves the wall
  const story = storyResult ?? await solveStory({ env, startState: startFromRow(env, 0), maxMaps: 6, budget: { ms: 120000 } });
  const off = await solveMap({ env, startState: story.maps[5].next, strategy: 'iw1', budget: { ms: 30000 } });
  assert.equal(off.solved, false, 'without rows the wall holds');
  const on = await solveMap({ env, startState: story.maps[5].next, strategy: 'iw1', rows: true, budget: { ms: 120000 } });
  assert.equal(on.solved, true);
  assert.deepEqual(on.macro, [{ k: 'row', row: 1 }], 'the listed mission row 1 re-enters map 4 (abandoning map 8: a liberty, reported as the last resort)');
  assert.deepEqual(on.plan.steps.find((x) => x.a === 'menu'), { a: 'menu', row: 1, expect: on.plan.steps.find((x) => x.a === 'menu').expect });
  assert.equal(on.verified, true, 'and the DSL executor agrees');
});

test('solve: the episode-hub entry (FALSE arm) is a player verb — StartGame(epi,-1) loads the hub and its prologue lists the episode first row; a hub that ships no record refuses by name', () => {
  // epi 1 (J3): FALSE arm -> hub map 31 (SET_15 s16@+0x14, the boot.js epiHubMap read) -> 31002 ChangeMap(32) ->
  // 32002 op220 SetGoalState(120,1) -> row 120 listed (no epi-0 play ever lists it: 32002/32008 are band-32 blocks)
  const hub = new Sim(env);
  const se = hub.loop.startEpisode({ epiNum: 1, goalIdx: -1 });
  assert.deepEqual([se.refusal, se.hubMap], [null, 31]);
  const bytes = env.slmBytes(31);
  env.ensureSprites(bytes);
  hub.loop.loadFieldBytes(bytes, 31);
  hub.loop.mapFirstScript();
  assert.equal(hub.settle({}).end, 'choice');
  assert.equal(hub.fieldNo(), 32);
  assert.equal(hub.loop.getClearGoalState(120), 1, 'the hub prologue lists row 120');
  // the Sim verb does the same journey and records DSL v1.1 {a:menu, episode}
  const s = makeRoot(env, startFromMap(env, 1))();
  const r = s.act({ k: 'episode', epi: 1 });
  assert.equal(r.ok, true, r.why);
  assert.equal(s.fieldNo(), 32);
  assert.deepEqual(s.planSteps().filter((x) => x.a === 'menu'), [{ a: 'menu', episode: 1, expect: s.planSteps().find((x) => x.a === 'menu').expect }]);
  // an episode outside SET_15 refuses BY NAME (never fires)
  const bad = makeRoot(env, startFromMap(env, 1))();
  assert.match(bad.act({ k: 'episode', epi: 99 }).why, /episode:rop6-epihub-idx-99/);
});

test('solve: a solved map hands the next solve a carried store (checkpoint) — and the chained solve starts on the new map\'s own hub state', async () => {
  const r4 = await solveMap({ env, startState: TRUTH.map4.start, budget: { ms: 60000 } });
  assert.ok(r4.next.checkpoint);
  const sim = Sim.fromCheckpoint(env, r4.next.checkpoint);
  assert.equal(sim.fieldNo(), 5);
  assert.deepEqual(sim.slots(), [2]);
  assert.equal(sim.loop.fieldState().band, 5000, 'map 5\'s record band armed, hub already played');
});

test("solve: a chained start replays the previous solve exactly ({prev}) — the plan carries only the NEW map's steps", async () => {
  const r4 = await solveMap({ env, startState: TRUTH.map4.start, budget: { ms: 60000 } });
  const prevStart = { prev: { startState: TRUTH.map4.start, path: r4.macro } };
  const r5 = await solveMap({ env, startState: prevStart, budget: { ms: 60000 } });
  assert.equal(r5.solved, true);
  assert.equal(r5.verified, true);
  assert.equal([r5.map, r5.toMap].join('>'), '5>6');
  const viaCheckpoint = await solveMap({ env, startState: r4.next, budget: { ms: 60000 } });
  assert.deepEqual(r5.macro, viaCheckpoint.macro, 'the exact replayed root and the carried-store root agree on map 5');
  assert.equal(r5.plan.steps.length, viaCheckpoint.plan.steps.length, "the prelude of map 4 is not part of map 5's plan");
});

test('solve: H1 carries the VM variable, so the carried plan replays exactly and map 70 solves (SV4: the divergence this test guarded is closed)', async () => {
  const start = startFromMap(env, 70);
  // the carried-store root finds the plan AND carries the VM variable with it (checkpoint `vars` + writeVar restore)
  const carried = solveSearch({ env, startState: start, budget: { ms: 20000 }, exact: false });
  assert.equal(carried.solved, true, 'the carried root believes tap uid8 is the first visit of a leg');
  const bp = buildPlan(env, start, carried.path, {}, carried.mk);
  assert.equal(bp.ok, true);
  assert.equal(executePlan(env, start, bp.plan).ok, true, 'the carried plan replays on the exact session: no divergence (H1)');
  // ... so the default solve reports the truth: map 70 is left for 71 by player verbs, verified
  const r = await solveMap({ env, startState: start, strategy: 'iw2', budget: { ms: 60000 } });
  assert.equal(r.solved, true, JSON.stringify(r.stuck?.reason));
  assert.equal(r.verified, true);
  assert.deepEqual(r.plan.end, { map: 71, block: 71000 });
  assert.deepEqual(r.macro.map((a) => a.k), ['tap', 'tap', 'use', 'tap', 'tap', 'tap']);
  // --fast forks from carried stores (vars carried), finds the same solution, replays it: no fail-safe trip
  const f = await solveMap({ env, startState: start, strategy: 'iw2', fast: true, budget: { ms: 60000 } });
  assert.equal(f.solved, true);
  assert.equal(f.verified, true);
  assert.deepEqual(f.plan.end, { map: 71, block: 71000 });
});

test('solve state key: flavor taps are no-ops, first-visit bits / armed items / hands / hidden var writes change the key, a camera pan does not (map 7 root)', () => {
  const mk = makeRoot(env, TRUTH.map7.start, { exact: true });
  const root = mk();
  const k0 = root.key();
  const after = (a) => { const t = mk(); const r = t.act(a); assert.equal(r.ok, true, r.why); return t; };
  for (const uid of [11, 12, 13, 14]) assert.equal(after({ k: 'tap', uid }).key(), k0, `tap uid${uid}: a sw0-gated flavor leg changes nothing (pruned)`);
  for (const uid of [6, 20]) {
    const t = after({ k: 'tap', uid });
    assert.equal(t.varsSig(), '0=1', `tap uid${uid}: the leg writes hidden var0 (H1 makes it visible)`);
    assert.notEqual(t.key(), k0, `tap uid${uid}: no longer pruned — the var write is state`);
    assert.ok(t.atoms().includes('v0=1') && !root.atoms().includes('v0=1'), 'and the var is a novelty atom');
  }
  for (const [uid, bit] of [[9, 36], [8, 32], [21, 42]]) {
    const t = after({ k: 'tap', uid });
    assert.notEqual(t.key(), k0, `tap uid${uid}: the first-visit leg sets bit ${bit}`);
    assert.equal(t.gs.getSwitchEvent(bit), 1);
    assert.ok(t.atoms().includes(`b${bit}`) && !root.atoms().includes(`b${bit}`), 'and the bit is a novelty atom');
  }
  assert.notEqual(after({ k: 'use', item: 5, uid: 6 }).key(), k0, 'the hammer on the window (7065: sw31) changes the state');
  const pan = mk();
  pan.loop.fieldPan(100, 0);
  assert.equal(pan.key(), k0, 'the camera is not part of the game state: every tap macro pans for itself');
  const armed = mk();
  armed.loop.invenUse(0, -1);
  assert.notEqual(armed.key(), k0, 'an armed item IS state (the cursor changes what the next tap does)');
  assert.ok(root.atoms().includes('i5') && root.atoms().includes('m7') && root.atoms().includes('o7000'), 'atoms: the hammer, the shown field, the armed band offset');
});

test('solve story: a hub back-door is a cycle by default and "not progress" with avoidVisited (ladder row 167: 177 <-> 178)', async () => {
  const start = startFromRow(env, 167);
  const loose = await solveStory({ env, startState: start, maxMaps: 4, strategy: 'iw1', budget: { ms: 8000 } });
  assert.equal(loose.stopped, 'cycle', 'the goal "the shown field changes" is satisfied by walking back');
  assert.deepEqual(loose.maps.map((m) => [m.map, m.toMap]).slice(0, 2), [[177, 178], [178, 177]]);
  const strict = await solveStory({ env, startState: start, maxMaps: 4, strategy: 'iw1', budget: { ms: 8000 }, avoidVisited: true });
  assert.equal(strict.stopped, 'stuck', 'with the visited map excluded there is no new map to reach from 178');
  assert.deepEqual(strict.maps.map((m) => [m.map, m.solved]), [[177, true], [178, false]]);
  assert.equal(strict.maps[0].verified, true);
});

test('solve CLI: --block/--map solves the 4000 wall and writes a DSL plan; --row names a ladder row', () => {
  const out = path.join(os.tmpdir(), `rop6-solve-${process.pid}.json`);
  try {
    const stdout = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'rop6-solve.mjs'), '--block', '4000', '--map', '4', '--quiet', '--out', out], { encoding: 'utf8' });
    assert.match(stdout, /map 4 -> 5: SOLVED 7 actions/);
    assert.match(stdout, /verified true/);
    const j = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.equal(j.solved, true);
    assert.equal(j.plan.dsl, DSL_VERSION);
    assert.equal(j.plan.end.map, 5);
    assert.equal(executePlan(env, j.plan.start, j.plan).ok, true, 'the written plan re-executes from its own start block');
    const compact = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'rop6-solve.mjs'), '--block', '4000', '--map', '4', '--quiet', '--compact', '--out', out], { encoding: 'utf8' });
    assert.match(compact, /SOLVED/);
    assert.ok(JSON.parse(fs.readFileSync(out, 'utf8')).plan.steps.some((s) => s.n > 1), '--compact folds advance runs (v1.1 n)');
  } finally {
    fs.rmSync(out, { force: true });
  }
  assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'rop6-solve.mjs'), '--row', '6'], { encoding: 'utf8', stdio: 'pipe' }), /type-1/);
});

test('solve: a save envelope can be the start (--from-save): the carried hands and bits are what the search starts from', async () => {
  // write a save from the solved map-4 state, then solve map 5 from it
  const r4 = await solveMap({ env, startState: TRUTH.map4.start, budget: { ms: 60000 } });
  const sim = Sim.fromCheckpoint(env, r4.next.checkpoint);
  const { serializeRoP6Save } = await import("../../../src/packs/rop6/core/save.js");
  const inv = new Uint8Array(27);
  inv.fill(0xff);
  const dv = new DataView(inv.buffer);
  sim.slots().forEach((id, i) => { dv.setInt16(i * 3, id, true); inv[i * 3 + 2] = 0; });
  for (let i = sim.slots().length; i < 9; i += 1) { dv.setInt16(i * 3, -1, true); inv[i * 3 + 2] = 0; }
  const envelope = serializeRoP6Save(sim.gs, new globalThis.TextEncoder().encode(JSON.stringify({ block: 5000 })), 1700000000000, { inv });
  const file = path.join(os.tmpdir(), `rop6-solve-save-${process.pid}.json`);
  fs.writeFileSync(file, JSON.stringify(envelope));
  try {
    const start = startFromSave(env, file, { map: 5 });
    const probe = makeRoot(env, start)();
    assert.equal(probe.fieldNo(), 5);
    assert.deepEqual(probe.slots(), [2], 'the save\'s hands');
    assert.equal(probe.gs.getSwitchEvent(508), 1, 'the save\'s event bits');
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('solve sweep: a cold-hub solve never throws — every record from a small range returns a status row', async () => {
  const { sweep } = await import("../../../scripts/rop6-solve.mjs");
  const res = await sweep({ lo: 0, hi: 6, ms: 600000, evals: 3000, workers: 2 }); // an evals cap, not wall-clock: the test must not depend on machine load (SV4: map 4 needs 2,757 since H1 splits var-states)
  assert.equal(res.rows.length, 7);
  for (const row of res.rows) {
    assert.ok(['solved', 'stuck', 'no-record'].includes(row.status), `map ${row.map}: ${row.status} ${row.error ?? ''}`);
    if (row.status === 'solved') assert.equal(row.verified, true, `map ${row.map} plan verified`);
  }
  assert.equal(res.rows.find((r) => r.map === 4).toMap, 5);
});

test('solve sweep: an evaluation budget (--evals) is load-independent — the same rows on every run, only `seconds` differs; a capped solve is stuck on reason "evals"', async () => {
  const { sweep } = await import("../../../scripts/rop6-solve.mjs");
  const run = () => sweep({ maps: [4, 7, 25], ms: 600000, evals: 400, workers: 3 });
  const a = await run();
  const b = await run();
  const strip = (res) => res.rows.map(({ seconds, ...r }) => r);
  assert.deepEqual(strip(a), strip(b), 'the evals cap gives identical rows (no wall-clock in the result)');
  const by = Object.fromEntries(a.rows.map((r) => [r.map, r]));
  assert.equal(by[4].status, 'stuck', 'the 4000 wall needs 2,757 evals (SV4: H1 splits var-states) — 400 is not enough');
  assert.equal(by[4].reason, 'evals');
  assert.equal(by[7].reason, 'evals', 'map 7 needs 5,597 evals (SV4: H1)');
  assert.ok(by[4].evals <= 400 + 60, `the cap is checked per expansion (${by[4].evals})`);
  // SV3 on master (HT stores the hub's pass chars [1, 17]; the PASS goes to every shown slot): the cold map-25 hub is
  // SOLVED under the cap by the device route (two PASSes to slot 0 = char 1) — SV2's "exhausted, 146 evals" was the
  // unwired op194 of base fa02644d
  assert.deepEqual([by[25].status, by[25].toMap, by[25].verified], ['solved', 26, true], 'map 25 cold: left for 26 by the PASS route');
  const full = await sweep({ maps: [4], ms: 600000, evals: 5000, workers: 1 });
  assert.equal(full.rows[0].status, 'solved', 'the same hub solves inside a 5,000-eval budget');
  assert.equal(full.rows[0].toMap, 5);
});
