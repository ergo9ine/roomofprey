// Consolidated unit suite (split p3 of 4): tests/unit/rop6/rop6-solve-p3.test.js
// Split verbatim from tests/unit/rop6/rop6-solve.test.js (CI-01); see that partition list in the git history.
import { describeStart } from '../../../scripts/lib/rop6-solve/plan.mjs';
import { makeRoot } from '../../../scripts/lib/rop6-solve/search.mjs';
import { nameWall, solveForward } from '../../../scripts/lib/rop6-solve/story.mjs';
import { executePlan, getSolveEnv, loadStoryFacts, planSegment, solveMap, startFromBlock, startFromMap, startFromRow } from '../../../scripts/rop6-solve.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const env = await getSolveEnv();

const PLAYER_KINDS = new Set(['tap', 'pan', 'use', 'merge', 'advance', 'choice', 'minigame', 'qte', 'menu', 'disarm', 'talent', 'talent-swipe', 'talent-skip', 'pass']);
const STORY_FACTS = loadStoryFacts(env);

test('solve: a stuck result\'s FRONTIER is a plan from the START — it executes step by step to the named refusal (SV4: a mid-session resume at block 8398 refuses rop6-talent-no-form on its FIRST op; the frontier is empty, the SV3 root-dead branch)', async () => {
  const start = startFromBlock(env, 8398); // inside the map-8 session, no op142 in the walk (H-TL7: resume never re-opens the form)
  const r = await solveMap({ env, startState: start, budget: { ms: 120000, evals: 300 } }); // an evals cap: load-independent
  assert.equal(r.solved, false);
  assert.equal(r.stuck.reason, 'exhausted');
  assert.equal(r.stats.evals, 0, 'the root offers no candidate (dead on arrival)');
  const f = r.stuck.frontier;
  assert.equal(f.why, 'refused:rop6-talent-no-form');
  assert.equal(f.block, 8398);
  assert.deepEqual(f.start, describeStart(start));
  assert.equal(f.prelude, 0);
  assert.deepEqual(f.steps, [], 'nothing plays before the refusal: 8398 opens on the talent op itself');
  assert.deepEqual(r.stuck.walls.map((w) => [w.why, w.map, w.block, w.path.length]), [['refused:rop6-talent-no-form', 8, 8398, 0]], 'SV3\'s root-dead branch carries the empty path');
  const w = nameWall(STORY_FACTS, r);
  assert.deepEqual([w.why, w.talent], ['refused:rop6-talent-no-form', { band: 8, op142: 8351 }]);
  const ex = executePlan(env, start, { steps: f.steps }, { stopAtFirstFailure: false });
  assert.equal(ex.failures.length, 0);
  assert.equal(ex.sim.loop.block, 8398);
  assert.equal(ex.sim.loop.tick().refusal.name, 'rop6-talent-no-form', 'playing the frontier leaves the session parked AT the named refusal');
});

test('solve: rows 136 / 119 / 188 ENTER the op142 98351 / 68351 / 218351 belts — the start settles at the first talent question (SV4: no more fresh-hold; SV3 pinned these as dead starts)', async () => {
  for (const [row, block, evals] of [[136, 98000, 52], [119, 68021, 53], [188, 218000, 51]]) {
    const start = startFromRow(env, row);
    const root = makeRoot(env, start)();
    assert.deepEqual([root.settle({}).end, root.loop.block, root.steps.length], ['talent', block, 0], `row ${row}: the start settles at the belt's first question`);
    const r = await solveMap({ env, startState: start, budget: { ms: 600000, evals: 50 } });
    assert.deepEqual([r.solved, r.stuck.end.end, r.stats.evals], [false, 'talent', evals], `row ${row}: 50 evals only scratch the answer space (capped, no wall)`);
    assert.equal(r.stuck.reason, 'evals');
    assert.deepEqual(r.stuck.walls, [], `row ${row}: no hard refusal met`);
  }
});

test('solve state key: a skipped talk-stop and its question are distinct states — the :ts/:tq markers split the same block (row 136: the skip result never dupes its parent)', () => {
  const s = makeRoot(env, startFromRow(env, 136))();
  assert.equal(s.settle({}).end, 'talent');
  const walked = s.applyPath([{ k: 'talent', answer: 1 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 1 }]);
  assert.equal(walked.ok, true, walked.why);
  assert.deepEqual([s.end.end, s.loop.block], ['talent-stop', 98375], 'four answers arm the first stop window');
  assert.ok(s.key().includes(':ts'), 'the armed window marks the key');
  const parent = s.key();
  const sk = s.act({ k: 'talent-skip' });
  assert.equal(sk.ok, true, sk.why);
  assert.deepEqual([s.end.end, s.loop.block], ['talent', 98375], 'the skip lets the line play: the same block, now a question');
  assert.ok(s.key().includes(':tq'), 'the question marks the key');
  assert.notEqual(s.key(), parent, 'the skip result never dupes its parent (without the split the search stalls past every skipped stop)');
});

let row136Result = null;
const solveRow136 = () => {
  if (!row136Result) row136Result = solveMap({ env, startState: startFromRow(env, 136), budget: { ms: 1800000, evals: 10000 } });
  return row136Result;
};
test('solve DSL: the reference executor refuses a talk-stop swipe under the device 99px rule BY NAME (row 136 win, corrupted copy)', async () => {
  const start = startFromRow(env, 136);
  const r = await solveRow136();
  assert.equal(r.solved, true, 'the pristine plan exists (belt win, below)');
  assert.equal(executePlan(env, start, r.plan).ok, true, 'the pristine plan replays');
  const bad = JSON.parse(JSON.stringify(r.plan));
  const sw = bad.steps.find((s) => s.a === 'talent-swipe');
  assert.ok(sw, 'the win swipes a stop');
  sw.dx = 10; sw.dy = 10;
  const ex = executePlan(env, start, bad, { stopAtFirstFailure: false });
  assert.equal(ex.ok, false);
  assert.ok(ex.failures.some((f) => f.why === 'talent-swipe:under-99px:10,10'), JSON.stringify(ex.failures.map((f) => f.why)));
});

test('solve: row 136 WINS the op142 98351 belt — fourteen presses, a stop swipe, and a stop SKIP the search finds past the :ts/:tq split, then the quick-time gauntlet out (SV4: SV3 pinned this a dead start)', async () => {
  const r = await solveRow136();
  assert.deepEqual([r.solved, r.strategy, r.stats.evals], [true, 'iw1', 144]);
  assert.deepEqual(r.macro, [
    { k: 'talent', answer: 1 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 1 },
    { k: 'talent-swipe' },
    { k: 'talent', answer: 0 }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 0 },
    { k: 'talent', answer: 1 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 1 },
    { k: 'talent', answer: 1 },
    { k: 'talent-skip' },
    { k: 'talent', answer: 0 },
    { k: 'qte', outcome: 'win' }, { k: 'qte', outcome: 'win' }, { k: 'qte', outcome: 'win' },
  ]);
  assert.deepEqual(r.plan.end, { map: 99, block: 99000 });
  assert.equal(r.verified, true);
});

test('solve: row 119 WINS the op142 68351 belt — the key mixes presses, a SKIP, and two stop swipes, then out to map 157 (SV4: SV3 pinned this a dead start)', async () => {
  const r = await solveMap({ env, startState: startFromRow(env, 119), budget: { ms: 1800000, evals: 10000 } });
  assert.deepEqual([r.solved, r.strategy, r.stats.evals], [true, 'iw1', 129]);
  assert.deepEqual(r.macro, [
    { k: 'talent', answer: 0 }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 1 },
    { k: 'talent-skip' },
    { k: 'talent', answer: 0 },
    { k: 'talent-swipe' }, { k: 'talent-swipe' },
    { k: 'talent', answer: 1 }, { k: 'talent', answer: 0 },
  ]);
  assert.deepEqual(r.plan.end, { map: 157, block: 68012 });
  assert.equal(r.verified, true);
});

test('solve: row 188 WINS the op142 218351 belt — the key OPENS with the countdown leg (answer 2: the silent question answers itself), then presses, swipes, and a skip out to map 222 (SV4: SV3 pinned this a dead start)', async () => {
  const r = await solveMap({ env, startState: startFromRow(env, 188), budget: { ms: 1800000, evals: 10000 } });
  assert.deepEqual([r.solved, r.strategy, r.stats.evals], [true, 'iw2', 876]);
  assert.deepEqual(r.macro, [
    { k: 'talent', answer: 2 }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 0 },
    { k: 'talent', answer: 0 },
    { k: 'talent-swipe' },
    { k: 'talent', answer: 1 },
    { k: 'talent-skip' },
    { k: 'talent', answer: 0 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 0 }, { k: 'talent', answer: 0 },
    { k: 'talent-swipe' },
    { k: 'talent', answer: 1 }, { k: 'talent', answer: 1 },
  ]);
  assert.deepEqual(r.plan.end, { map: 222, block: 222000 });
  assert.equal(r.verified, true);
});

test('story planner: NEW GAME (serial 0 = row 111) map by map — 21 > 1 > 16 > 4 > 5 > 6 > 7 > 8 > 9 > 17 by player verbs only (SV4: map 8 is SOLVED through the played talent belt — the fresh-hold wall is gone); the joined plan executes on ONE session', async () => {
  const facts = STORY_FACTS;
  const start = startFromRow(env, 111);
  const seg = await planSegment({ env, facts, startState: start, startCursor: facts.spineCursorOfRow(111, 21), budget: { ms: 1800000, evals: 10000 }, maxMaps: 9 });
  assert.deepEqual(seg.chain.map((c) => [c.map, c.res.toMap, c.attempt, c.res.verified, c.res.joinedVerified]),
    [[21, 1, 'forward', true, true], [1, 16, 'forward+subgoals', true, true], [16, 4, 'forward', true, true], [4, 5, 'forward+subgoals', true, true], [5, 6, 'forward+subgoals', true, true], [6, 7, 'forward+subgoals', true, true], [7, 8, 'forward+subgoals', true, true], [8, 9, 'forward+subgoals', true, true], [9, 17, 'forward+subgoals', true, true]],
    '21 -> (133) -> 1, 1 -> (159 and back, 2, 3) -> 16, then the ladder maps, then 8 through the belt and 9 on the spine');
  // the product plan: a New Game start (host staging verbs only), player steps only, nothing seeded
  assert.deepEqual(seg.plan.start, { episodeRow: 111, setup: [{ startEpisode: { epiNum: 0, goalIdx: 111 } }, { loadField: 0 }, { mapFirst: true }] });
  for (const s of seg.plan.steps) assert.ok(PLAYER_KINDS.has(s.a), `player step kind ${s.a}`);
  const ex = executePlan(env, start, seg.plan);
  assert.equal(ex.ok, true, JSON.stringify(ex.failures.slice(0, 2)));
  assert.equal(ex.sim.fieldNo(), 17, 'the joined plan executes on ONE session from the row-111 start to map 17');
  // map 8 (SV4): the belt PLAYS — the macro answers the interrogation (TRUE/LIE presses through the form clock),
  // and the plan's cross log fires the belt's verdict legs (no fresh-hold, no frontier, no wall)
  const m8 = seg.chain[7].res;
  assert.deepEqual(m8.plan.end.map, 9);
  assert.equal(m8.verified, true);
  const answers = m8.macro.filter((a) => a.k === 'talent').map((a) => a.answer);
  assert.ok(answers.length >= 8, `the belt is answered by presses, not a shortcut: ${JSON.stringify(answers)}`);
  assert.ok(m8.plan.steps.some((s) => s.a === 'minigame' && s.kind === 'roll' && JSON.stringify(s.input) === '[3,1,9,5]'), 'the 8021 roll is still played on the way in');
});

test('story planner: cold map 36 is left by the DEVICE lockpick route — forward+subgoals finds the tap/minigame/merge/PASS/USE chain to map 37 (the in-chain 36 stop is search space from carried story bits, not a missing verb)', async () => {
  const facts = STORY_FACTS;
  const out = await solveForward({ env, facts, solveMap, start: startFromMap(env, 36), visited: new Set(), cursor: -1, budget: { ms: 1800000, evals: 10000 } });
  assert.equal(out.attempt, 'forward+subgoals');
  assert.deepEqual([out.res.solved, out.res.toMap, out.res.verified], [true, 37, true]);
  assert.deepEqual(out.res.macro, [
    { k: 'tap', uid: 2 }, { k: 'minigame', outcome: 'win' }, { k: 'tap', uid: 5 }, { k: 'tap', uid: 6 },
    { k: 'merge', x: 35, y: 36 }, { k: 'pass', item: 37, char: 0, uid: 7 }, { k: 'use', item: 38, uid: 3 },
    { k: 'pass', item: 38, char: 0, uid: 3 }, { k: 'tap', uid: 4 },
  ], 'tap, the lockpick win, merges and the PASS/USE-armed taps — found by the search, never hand-fed');
});
