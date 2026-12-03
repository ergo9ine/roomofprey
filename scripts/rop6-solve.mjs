/**
 * rop6-solve — a headless puzzle-map SOLVER for pack 6 (회색도시 2).
 *
 * It drives ONLY the public `play` facade verbs of `src/game/rop6/boot.js`
 * (field screen taps + pans, inventory use / merge / merge-pop close, choice,
 * text advance, quick-time presses, minigame hands, talent presses) — the same
 * verbs the production touch layer drives — searches over the player actions
 * with a state key, and emits a plan in the action DSL v1 (+ the v1.1
 * additions documented in `lib/rop6-solve/plan.mjs` and the SV1 record).
 * Nothing here ever resolves a verdict by itself (trap 4): a quick-time or
 * minigame is released only by input the committed models judge.
 *
 * API
 *   solveMap({ env?, startState, goal?, budget?, strategy?, ... })  -> result
 *   solveStory({ env?, startState, maxMaps?, budget? })             -> per-map chain
 *   startFromRow(env, row) / startFromMap(env, map, opts) / startFromBlock(env, block, map?)
 *   startFromSave(env, path, { map, block })
 *   buildPlan / executePlan (the DSL reference executor)
 *
 * CLI
 *   node scripts/rop6-solve.mjs --row N   [--story] [--out plan.json]   episode ladder row N (a mission-row tap)
 *   node scripts/rop6-solve.mjs --block B [--map M]                      start at block B on map M
 *   node scripts/rop6-solve.mjs --map M   [--from-save path]             start at map M's hub (optionally on a save)
 *   node scripts/rop6-solve.mjs --sweep LO-HI|M1,M2,.. [--ladder] [--rows] [--workers N] [--ms N] [--evals N] [--out sweep.json]   cold-hub solve of records LO..HI (or a list); --ladder: the mission rows LO..HI, each story-chained from a fresh store; --rows: the episode-menu abandon as last resort in sweeps too
 *     (--ms is a wall-clock cap per solve and so moves with machine load; --evals N caps the VM evaluations per solve instead —
 *      deterministic: `--evals 10000 --ms 600000` gives the same status rows on any machine, only `seconds` differs)
 *   common: --ms N --nodes N --evals N --strategy auto|iw1|iw2|iw3|bfs --story --max-maps N --no-losses --rows --fast --avoid-visited --compact --describe --quiet
 *   node scripts/rop6-solve.mjs --plan [--from-serial S] [--to-serial S] [--segments N] [--max-maps N] [--evals N] [--fast] [--census MC1.json] [--out story.json]
 *     THE STORY PLANNER (SV2): New Game (ladder serial 0) map by map with the kit carried; after a named wall the next
 *     serial on the carried store (positional). --evals caps each solve attempt (deterministic).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import { installRoP6Save } from '../src/packs/rop6/core/save.js';
import { createSolveEnv } from './lib/rop6-solve/env.mjs';
import { solveSearch, makeRoot } from './lib/rop6-solve/search.mjs';
import { buildPlan, executePlan, describeStart, narrate, DSL_VERSION } from './lib/rop6-solve/plan.mjs';
import { explainStuck } from './lib/rop6-solve/explain.mjs';
import { RecipeBook } from './lib/rop6-solve/candidates.mjs';
import { ScriptIndex } from './lib/rop6-solve/script-index.mjs';
import { StoryFacts, extractStoryFacts, passChecksFrom, planStory as planStoryLib, planSegment as planSegmentLib, encodeStore, decodeStore, rowStartOnStore } from './lib/rop6-solve/story.mjs';

export { createSolveEnv, buildPlan, executePlan, narrate, DSL_VERSION, StoryFacts, extractStoryFacts };

const SOLVE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The pinned census extract the story planner reads (regen: tests/fixtures/rop6-solve/regen-facts.mjs). */
export const STORY_FACTS_FIXTURE = path.join(SOLVE_ROOT, 'tests', 'fixtures', 'rop6-solve', 'story-facts.json');
/** The census extract with op208's pass char read from the shipped bytes (SV3: the census records it as a flag). */
export function censusFacts(env, census) {
  if (!env._solveCache) env._solveCache = { recipes: new RecipeBook(env.tables), index: new ScriptIndex(env.chunks) };
  return extractStoryFacts(census, { passChecksAt: passChecksFrom(env._solveCache.index) });
}
export function loadStoryFacts(env, { census = null, file = STORY_FACTS_FIXTURE } = {}) {
  const extract = census ? censusFacts(env, JSON.parse(fs.readFileSync(census, 'utf8'))) : JSON.parse(fs.readFileSync(file, 'utf8'));
  return new StoryFacts(env, extract);
}

let sharedEnv = null;
export async function getSolveEnv() {
  if (!sharedEnv) sharedEnv = await createSolveEnv();
  return sharedEnv;
}

// ---- start states ----------------------------------------------------------
/** The mission-row tap (StartGame(1,1,epi,row) -> map 0 -> RunMapFirstScript): the ladder row N. */
export function startFromRow(env, row) {
  const s16 = env.tables.sheets.SET_16;
  if (!s16 || !Number.isInteger(row) || row < 0 || row >= s16.count) throw new Error(`row ${row} outside SET_16 (0..${(s16?.count ?? 1) - 1})`);
  const dv = new DataView(s16.rows.buffer, s16.rows.byteOffset + row * s16.stride, s16.stride);
  if (dv.getInt8(4) !== 0) throw new Error(`row ${row} is a type-1 (small goal) row: only the 94 type-0 ladder rows fire a block`);
  const epiNum = dv.getInt32(12, true);
  return { setup: [{ startEpisode: { epiNum, goalIdx: row } }, { loadField: 0 }, { mapFirst: true }], label: `row ${row}` };
}
/** A POSITIONAL story segment's start, rebuilt from a `--plan` output file: the ladder row N on a copy of the
 *  segment's carried store (`segments[i].store`, encodeStore form). With no store it is the plain row start. */
export function startFromRowOnStore(env, row, storeJson = null) {
  return storeJson ? rowStartOnStore(env, startFromRow(env, row), decodeStore(storeJson)) : startFromRow(env, row);
}
export function startFromMap(env, map, { seed = [] } = {}) {
  return { setup: [{ loadField: map }, { mapFirst: true }, ...seed], label: `map ${map}` };
}
/** All maps whose record arms script band `band` (record u32@+0x20). */
export function mapsOfBand(env, band) {
  const out = [];
  for (let m = 0; m <= 542; m += 1) if (env.recordBand(m) === band) out.push(m);
  return out;
}
export function startFromBlock(env, block, map = null) {
  let m = map;
  if (m === null) {
    const cands = mapsOfBand(env, Math.floor(block / 1000) * 1000);
    if (!cands.length) throw new Error(`no map record arms band ${Math.floor(block / 1000) * 1000}: pass --map`);
    m = cands[0];
  }
  return { setup: [{ loadField: m }, { startBlock: block }], label: `block ${block} on map ${m}` };
}
export function startFromSave(env, file, { map, block = null } = {}) {
  const env2 = JSON.parse(fs.readFileSync(file, 'utf8'));
  const probe = installRoP6Save(env2);
  let pos = null;
  try { pos = probe.vm && probe.vm.length ? JSON.parse(new TextDecoder('utf-8').decode(probe.vm)) : null; } catch { pos = null; }
  const blk = block ?? pos?.block ?? null;
  const setup = [{ loadField: map }];
  if (blk !== null) setup.push({ startBlock: blk }); else setup.push({ mapFirst: true });
  return {
    gs: () => installRoP6Save(env2).gs,
    inv: probe.inv,
    setup,
    label: `save ${path.basename(file)} on map ${map}${blk !== null ? ` block ${blk}` : ''}`,
  };
}

// ---- solving ---------------------------------------------------------------
const HARD_DEAD = /^(refused:|seam:|minigame-refused|minigame-inert|minigame-unjudged|minigame-cancel-inert|qte-inert|qte-unjudged|tick-budget|choice-no-rows|verdict-seam|talent:)/;

function unreachableObjects(env, mapNo) {
  const info = env.fieldInfo(mapNo);
  if (!info || info.error) return [];
  return [...info.tap.values()].filter((t) => !t.points.length).map((t) => ({ uid: t.uid, scriptNo: t.scriptNo, kind: t.kind }));
}

/**
 * Solve one map. `startState` is a value from the start* helpers (or a
 * hand-built `{setup}` / `{checkpoint}` / `{prev}`); `goal` defaults to "the
 * shown field changes". Returns a result that always carries `stats` and, on
 * success, the DSL `plan` (+ `arrival` steps, `next` start for chaining).
 */
export async function solveMap({ env = null, startState, goal = {}, budget = {}, strategy = 'auto', losses, menu, probeRepeats, filter, rows, fast = false, subgoals = null, log = null } = {}) {
  const e = env ?? await getSolveEnv();
  const t0 = Date.now();
  let res = solveSearch({ env: e, startState, goal, budget, strategy, losses, menu, probeRepeats, filter, rows, subgoals, fork: fast ? 'checkpoint' : 'replay', log });
  let exactFallback = false;
  const out = { solved: res.solved, stats: { ...res.stats, seconds: (Date.now() - t0) / 1000 } };
  // an UNSOLVED search: where the start state stands, what the map wants (static), and every wall
  const stuckResult = (unsolved, detail = null) => {
    out.solved = false;
    out.stats = { ...unsolved.stats, seconds: (Date.now() - t0) / 1000 };
    // ONE root for the start state, like buildPlan: its prelude (the start's own text taps, recorded by the
    // first settle) + a replayed path's steps is a plan that executes from the REAL start
    const mk = makeRoot(e, startState);
    const root = mk();
    out.map = root.fieldNo();
    const { examples, ...stuck } = unsolved.stuck;
    out.stuck = {
      ...stuck,
      map: root.fieldNo(),
      block: root.loop.block,
      end: root.end,
      items: root.slots(),
      unreachableObjects: unreachableObjects(e, root.fieldNo()),
    };
    if (detail) out.stuck.detail = detail;
    try {
      if (!e._solveCache) e._solveCache = { recipes: new RecipeBook(e.tables), index: new ScriptIndex(e.chunks) };
      const x = explainStuck(e, root, e._solveCache.index, e._solveCache.recipes);
      out.stuck.needs = { band: x.band, exits: x.exits, exitsViaVerdicts: x.exitsViaVerdicts, viaItems: x.viaItems, viaPass: x.viaPass, viaHud: x.viaHud, pass: x.pass, viaMerges: x.viaMerges, missingItems: x.missingItems, unproducedBits: x.unproducedBits };
      out.stuck.objectsStatic = x.objects;
    } catch (err) { out.stuck.needs = { error: String(err?.message ?? err) }; }
    // the WALLS: every HARD refusal (a capability the facade / models lack) with the block it hit,
    // replayed from its shortest example path; the deepest one is the FRONTIER (its DSL steps let the
    // touch executor play up to the wall)
    const walls = [];
    for (const [why, p] of Object.entries(examples ?? {})) {
      if (!HARD_DEAD.test(why)) continue;
      const fs = mk();
      fs.applyPath(p);
      walls.push({ why, path: p, block: fs.loop.block, map: fs.fieldNo(), items: fs.slots(), refusal: fs.lastRefusal, sim: fs });
    }
    // a start that is itself DEAD on a hard refusal (rows 119 / 136 / 188 run straight into the op142 68351 / 98351 /
    // 218351 belts) offers no candidate, so the search records no dead end: name the root's own refusal (SV3 — SV1/SV2
    // reported these as "exhausted, 0 evaluations", and SV2's serial 52 as a PASS wall)
    if (root.end?.end === 'dead' && HARD_DEAD.test(root.end.why ?? '') && !walls.length) {
      walls.push({ why: root.end.why, path: [], block: root.loop.block, map: root.fieldNo(), items: root.slots(), refusal: root.lastRefusal, sim: root });
    }
    walls.sort((a, b) => b.path.length - a.path.length);
    out.stuck.walls = walls.map(({ sim, ...w }) => w);
    if (walls.length) {
      const { sim, ...top } = walls[0];
      // the frontier is a plan from the start state (prelude + path steps, as buildPlan joins them): an
      // executor plays it from `start` and stops on the named refusal at its last step
      out.stuck.frontier = { ...top, start: describeStart(startState), prelude: mk.prelude.length, steps: mk.prelude.concat(sim.planSteps()) };
    }
    return out;
  };
  if (!res.solved) return stuckResult(res);
  let bp = buildPlan(e, startState, res.path, goal, res.mk);
  if (!bp.ok && fast) {
    // a fast-mode path that does not replay exactly: search again with replay forking
    res = solveSearch({ env: e, startState, goal, budget, strategy, losses, menu, probeRepeats, filter, rows, subgoals, log });
    if (res.solved) bp = buildPlan(e, startState, res.path, goal, res.mk);
    else return stuckResult(res, 'fast-mode path did not replay; the replay search found nothing');
  }
  if (!bp.ok) { out.solved = false; out.stuck = { reason: 'plan-rebuild-failed', detail: bp.why }; return out; }
  out.map = bp.home;
  out.toMap = bp.plan.end.map;
  out.strategy = res.strategy;
  out.macro = res.path;
  out.plan = { ...bp.plan, arrival: bp.arrival };
  out.plan.stats = { macroActions: res.path.length, steps: bp.plan.steps.length, arrival: bp.arrival.length };
  // the verified plan: the reference executor plays ONLY the DSL steps from the REAL start
  let ex = executePlan(e, startState, bp.plan);
  if (!ex.ok) {
    // the carried-store root diverged from the exact session (a VM-local variable the store does not
    // carry — trap: the facade exposes no readVar): re-solve with the EXACT root (the prelude replayed
    // every time). A plan that only holds for the carried store is never reported as a solution.
    let exactRes = null;
    if ((!res.exactRoot || fast) && !startState.checkpoint) exactRes = solveSearch({ env: e, startState, goal, budget, strategy, losses, menu, probeRepeats, filter, rows, subgoals, exact: true, log });
    if (exactRes?.solved) {
      const bp2 = buildPlan(e, startState, exactRes.path, goal, exactRes.mk);
      const ex2 = bp2.ok ? executePlan(e, startState, bp2.plan) : { ok: false, failures: [] };
      if (ex2.ok) { res = exactRes; bp = bp2; ex = ex2; exactFallback = true; out.stats = { ...exactRes.stats, seconds: (Date.now() - t0) / 1000 }; }
    }
    if (!ex.ok) {
      out.solved = false;
      out.stats = { ...out.stats, seconds: (Date.now() - t0) / 1000 };
      out.stuck = {
        reason: startState.checkpoint ? 'carried-store-divergence' : (exactRes ? exactRes.stuck?.reason ?? 'exact-unsolved' : 'verify-failed'),
        detail: 'the plan found on the carried store does not replay on the exact session (a cross-block VM variable: no facade readVar) — ' + JSON.stringify(ex.failures.slice(0, 1).map((f) => ({ n: f.n, a: f.step.a, why: f.why }))),
        map: bp.home,
        unverifiedPlan: { macro: res.path, steps: bp.plan.steps.length },
        deadEnds: exactRes?.stuck?.deadEnds ?? {},
      };
      return out;
    }
  }
  out.verified = true;
  if (exactFallback) out.exactFallback = true;
  // the state the next solve starts from
  const endSim = bp.sim;
  // a quiet end is carried as a checkpoint — unless the HUD Back word is armed (no verb restores it: replay instead)
  if (endSim.end?.end === 'quiet' && endSim.checkpointable()) out.next = { checkpoint: endSim.checkpoint() };
  else out.next = { prev: { startState, path: res.path } };
  out.endDecision = endSim.end?.end ?? null;
  out.narrative = narrate(e, startState, res.path, res.mk);
  return out;
}

/**
 * Follow the ChangeMap edges: solve the map the start state shows, then the
 * map it reached, and so on, until a map is stuck, repeats, or `maxMaps`.
 */
export async function solveStory({ env = null, startState, maxMaps = 12, goal = {}, budget = {}, strategy = 'auto', losses, menu, probeRepeats, rows, avoidVisited = false, log = null, onMap = null } = {}) {
  const e = env ?? await getSolveEnv();
  const maps = [];
  let start = startState;
  let exactMode = false; // once a carried store diverged, the rest of the chain replays exactly
  const fullMacro = [];
  const seen = new Set();
  const visited = new Set(); // with avoidVisited: a hub back-door to a map the story already played is not an exit
  let stopped = 'maxMaps';
  for (let i = 0; i < maxMaps; i += 1) {
    const goalNow = avoidVisited ? { ...goal, leaveMap: true, avoid: new Set(visited) } : goal;
    let r = await solveMap({ env: e, startState: start, goal: goalNow, budget, strategy, losses, menu, probeRepeats, rows, log });
    if (r.solved && !exactMode) {
      // the joined plan, played continuously on ONE exact session from the ORIGINAL start
      const tentative = chainPlan([...maps, r]);
      const ex = executePlan(e, startState, tentative);
      r.joinedVerified = ex.ok;
      if (!ex.ok) {
        exactMode = true;
        const exactStart = { prev: { startState, path: fullMacro } };
        r = await solveMap({ env: e, startState: exactStart, goal: goalNow, budget, strategy, losses, menu, probeRepeats, rows, log });
        r.exactChain = true;
      }
    }
    maps.push(r);
    if (onMap) onMap(r, i);
    if (!r.solved) { stopped = 'stuck'; break; }
    visited.add(r.map);
    fullMacro.push(...r.macro);
    const sig = `${r.map}>${r.toMap}|${r.next.checkpoint ? Array.from(r.next.checkpoint.gs.events).join('') : fullMacro.length}`;
    if (seen.has(sig)) { stopped = 'cycle'; break; }
    seen.add(sig);
    start = exactMode ? { prev: { startState, path: fullMacro.slice() } } : r.next;
  }
  return { maps, stopped };
}

/**
 * THE STORY PLANNER (lib/rop6-solve/story.mjs): New Game (ladder serial 0) map after map with the kit carried,
 * spine targets, census subgoals and provenance backtracking; after a named wall the next ladder serial on the
 * carried store (positional, labelled). Options: fromSerial, toSerial, maxSegments, maxMaps, budget, facts.
 */
export async function planStory(opts = {}) {
  const env = opts.env ?? await getSolveEnv();
  const facts = opts.facts ?? loadStoryFacts(env);
  return planStoryLib({ ...opts, env, facts, solveMap, chainPlan, startFromRow });
}
/** One planner segment from `startState` (see planStory). */
export async function planSegment(opts = {}) {
  const env = opts.env ?? await getSolveEnv();
  const facts = opts.facts ?? loadStoryFacts(env);
  return planSegmentLib({ ...opts, env, facts, solveMap, chainPlan });
}

/** The per-map story table of a planStory result (plain JSON). */
export function storyTable(result) {
  return result.segments.map((s) => ({
    serial: s.serial,
    row: s.row,
    positional: s.positional,
    carried: !!s.carried,
    start: s.startLabel,
    stopped: s.stopped,
    backtracks: s.backtracks,
    maps: s.chain.map((c) => ({
      map: c.map,
      toMap: c.res.toMap,
      attempt: c.attempt,
      actions: c.res.macro.length,
      steps: c.res.plan.steps.length,
      arrival: c.res.plan.arrival.length,
      evals: c.res.stats.evals,
      verified: !!c.res.verified,
      joinedVerified: c.res.joinedVerified ?? null,
      hands: c.res.plan.steps.at(-1)?.expect?.item ?? null,
      kit: c.kit,
      tried: c.tried.map((t) => `${t.attempt}:${t.solved ? 'ok' : t.reason}:${t.evals}`),
      backtrack: c.backtrack ?? null,
    })),
    end: s.last ? {
      spineNext: s.last.spineNext ?? null,
      hop: !!s.last.hop,
      map: s.last.map,
      status: s.wall ? 'wall' : 'stuck',
      wall: s.wall ? { why: s.wall.why, map: s.wall.map, block: s.wall.block, depth: s.wall.depth ?? null, talent: s.wall.talent ?? null, detail: s.wall.detail ?? null, frontierSteps: s.wall.frontier?.steps?.length ?? null } : null,
      reason: s.last.res?.stuck?.reason ?? null,
      items: s.last.res?.stuck?.items ?? null,
      needs: s.last.res?.stuck?.needs && !s.last.res.stuck.needs.error ? { missingItems: s.last.res.stuck.needs.missingItems, unproducedBits: s.last.res.stuck.needs.unproducedBits, exits: (s.last.res.stuck.needs.exits ?? []).map((e) => `${e.block}:${e.op}>${e.map}`), viaPass: (s.last.res.stuck.needs.viaPass ?? []).filter((v) => v.held || v.producible).map((v) => `${v.item}:${v.block}>${v.exits.join('/')}`), pass: s.last.res.stuck.needs.pass } : null,
      tried: s.last.tried.map((t) => `${t.attempt}:${t.solved ? 'ok' : t.reason}:${t.evals}`),
    } : null,
  }));
}

/** Join the DSL steps of a chain of solved maps into one continuous plan. */
export function chainPlan(results) {
  const solved = results.filter((r) => r.solved);
  const steps = [];
  for (const r of solved) { steps.push(...r.plan.steps, ...r.plan.arrival); }
  return { dsl: DSL_VERSION, start: solved[0]?.plan.start ?? null, steps, end: solved.length ? solved[solved.length - 1].plan.end : null };
}

// ---- compact form (v1.1: runs of advance folded into {a:'advance', n}) ----
export function compactSteps(steps) {
  const out = [];
  for (const s of steps) {
    const prev = out[out.length - 1];
    if (s.a === 'advance' && !s.wait && prev && prev.a === 'advance' && !prev.wait) {
      prev.n = (prev.n ?? 1) + 1;
      prev.expect = s.expect;
    } else out.push({ ...s });
  }
  return out;
}

// ---- corpus sweep ------------------------------------------------------------
/** One cold-hub row: the map's hub with a FRESH store (no hands, no bits). */
async function sweepRow(env, m, ms, fast = false, evals = 0, rows = false) {
  const info = env.fieldInfo(m);
  if (!info || info.error) return { map: m, status: 'no-record', error: info?.error ?? null };
  const t0 = Date.now();
  try {
    const r = await solveMap({ env, startState: startFromMap(env, m), budget: evals > 0 ? { ms, evals } : { ms }, fast, rows });
    const row = {
      map: m,
      objects: info.objects.length,
      tappable: [...info.tap.values()].filter((t) => t.points.length).length,
      status: r.solved ? 'solved' : 'stuck',
      home: r.map ?? null,
      seconds: +((Date.now() - t0) / 1000).toFixed(2),
      evals: r.stats.evals,
      expanded: r.stats.expanded,
    };
    if (r.solved) {
      Object.assign(row, { toMap: r.toMap, actions: r.macro.length, steps: r.plan.steps.length, strategy: r.strategy, verified: !!r.verified, exactFallback: !!r.exactFallback });
      if (!r.verified) row.verifyFailures = r.verifyFailures;
    } else {
      row.reason = r.stuck?.reason ?? null;
      row.walls = (r.stuck?.walls ?? []).map((w) => ({ why: w.why, block: w.block, depth: w.path.length }));
      row.items = r.stuck?.items ?? [];
      if (r.stuck?.needs && !r.stuck.needs.error) row.needs = { missingItems: r.stuck.needs.missingItems.slice(0, 12), missingCount: r.stuck.needs.missingItems.length, unproducedBits: r.stuck.needs.unproducedBits.slice(0, 12), exits: r.stuck.needs.exits.map((e) => `${e.block}:${e.op}>${e.map}`).slice(0, 6), viaItemExits: (r.stuck.needs.viaItems ?? []).length, viaMergeExits: (r.stuck.needs.viaMerges ?? []).length, viaVerdictExits: (r.stuck.needs.exitsViaVerdicts ?? []).map((e) => `${e.via.block}:${e.via.kind}:${e.via.leg}>${e.block}:${e.op}>${e.map}`).slice(0, 4) };
      if (r.stuck?.detail) row.detail = String(r.stuck.detail).slice(0, 200);
    }
    return row;
  } catch (err) {
    return { map: m, status: 'exception', error: String(err?.stack ?? err).slice(0, 600) };
  }
}

/** One ladder-row story: the mission row from a FRESH store, followed through its ChangeMap edges. */
async function sweepLadderRow(env, row, ms, maxMaps, evals = 0, rows = false) {
  const t0 = Date.now();
  try {
    const story = await solveStory({ env, startState: startFromRow(env, row), maxMaps, budget: evals > 0 ? { ms, evals } : { ms }, rows });
    const last = story.maps[story.maps.length - 1];
    return {
      row,
      status: story.stopped === 'stuck' ? 'stuck' : 'chained',
      maps: story.maps.map((m) => ({ map: m.map, toMap: m.toMap ?? null, solved: m.solved, actions: m.macro?.length ?? null, steps: m.plan?.steps.length ?? null, seconds: +m.stats.seconds.toFixed(2) })),
      solvedMaps: story.maps.filter((m) => m.solved).length,
      stopped: story.stopped,
      reason: last && !last.solved ? (last.stuck?.reason ?? null) : null,
      walls: last && !last.solved ? (last.stuck?.walls ?? []).map((w) => ({ why: w.why, block: w.block })) : [],
      needs: last && !last.solved && last.stuck?.needs && !last.stuck.needs.error ? { missingItems: last.stuck.needs.missingItems, unproducedBits: last.stuck.needs.unproducedBits.slice(0, 8) } : null,
      seconds: +((Date.now() - t0) / 1000).toFixed(2),
    };
  } catch (err) {
    return { row, status: 'exception', error: String(err?.stack ?? err).slice(0, 600) };
  }
}

if (!isMainThread && workerData?.kind === 'rop6-solve-sweep') {
  const env = await createSolveEnv();
  parentPort.on('message', async (msg) => {
    if (!msg || msg.type === 'stop') {
      parentPort.close();
      return;
    }
    if (msg.type === 'task') {
      try {
        const row = workerData.ladder
          ? await sweepLadderRow(env, msg.item, workerData.ms, workerData.maxMaps ?? 6, workerData.evals ?? 0, !!workerData.rows)
          : await sweepRow(env, msg.item, workerData.ms, !!workerData.fast, workerData.evals ?? 0, !!workerData.rows);
        parentPort.postMessage({ type: 'result', row });
      } catch (err) {
        parentPort.postMessage({ type: 'error', message: String(err?.stack ?? err) });
      }
    }
  });
  parentPort.postMessage({ type: 'ready' });
}

/** Dynamic work-stealing worker pool with `'exit'` fail-fast detection and
 *  full sibling worker termination on error/completion (PR-04 / WK-03). */
export async function runWorkStealingPool({ items, workers = 1, createWorker, onResult = null }) {
  const count = Math.min(Math.max(1, workers | 0), items.length);
  if (items.length === 0) return { workers: 0, results: [] };
  let nextIndex = 0;
  const results = [];
  const live = new Set();
  const stopping = new Set();
  let failed = false;

  const terminateAll = () => {
    for (const w of [...live]) {
      stopping.add(w);
      try {
        const p = w.terminate?.();
        if (p && typeof p.catch === 'function') p.catch(() => { /* expected: worker already terminated */ });
      } catch {
        /* expected: termination call on already-exited worker */
      }
    }
    live.clear();
  };

  return new Promise((resolvePool, rejectPool) => {
    let finishedWorkers = 0;
    const fail = (err) => {
      if (failed) return;
      failed = true;
      terminateAll();
      rejectPool(err);
    };

    const dispatchNext = (w) => {
      if (failed) return;
      if (nextIndex < items.length) {
        const item = items[nextIndex];
        nextIndex += 1;
        w.postMessage({ type: 'task', item });
      } else {
        stopping.add(w);
        w.postMessage({ type: 'stop' });
      }
    };

    for (let i = 0; i < count; i += 1) {
      const w = createWorker(i);
      live.add(w);
      w.on('message', (msg) => {
        if (failed) return;
        if (msg?.type === 'ready') {
          dispatchNext(w);
        } else if (msg?.type === 'result') {
          results.push(msg.row);
          if (onResult) onResult(msg.row);
          dispatchNext(w);
        } else if (msg?.type === 'error') {
          fail(new Error(msg.message || 'rop6-solve worker failed'));
        }
      });
      w.on('error', (err) => fail(err));
      w.on('exit', (code) => {
        live.delete(w);
        if (failed) return;
        if (!stopping.has(w)) {
          fail(new Error(`rop6-solve worker exited unexpectedly (code ${code})`));
          return;
        }
        if (code !== 0) {
          fail(new Error(`rop6-solve worker exited with code ${code}`));
          return;
        }
        finishedWorkers += 1;
        if (finishedWorkers === count) {
          resolvePool({ workers: count, results });
        }
      });
    }
  });
}

export async function sweep({ lo = 0, hi = 542, maps: list = null, ms = 10000, evals = 0, ladder = false, maxMaps = 6, fast = false, rows = false, workers = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 3))), onRows = null } = {}) {
  const maps = list ? [...list] : [];
  if (!list) for (let m = lo; m <= hi; m += 1) maps.push(m);
  if (ladder) { // the 94 type-0 ladder rows inside [lo, hi] (or the listed goal indexes)
    const rowsOk = new Set((await getSolveEnv()).ladder().map((r) => r.goalIdx));
    for (let i = maps.length - 1; i >= 0; i -= 1) if (!rowsOk.has(maps[i])) maps.splice(i, 1);
  }
  const t0 = Date.now();
  const workerScript = fileURLToPath(import.meta.url);
  const { workers: usedWorkers, results } = await runWorkStealingPool({
    items: maps,
    workers,
    createWorker: () => new Worker(workerScript, {
      workerData: { kind: 'rop6-solve-sweep', ms, evals, ladder, maxMaps, fast, rows },
    }),
    onResult: onRows ? (row) => onRows([row]) : null,
  });
  const found = results.sort((a, b) => (a.map ?? a.row) - (b.map ?? b.row));
  return { wallSeconds: (Date.now() - t0) / 1000, workers: usedWorkers, rows: found };
}

// ---- CLI -------------------------------------------------------------------
function fmtStuck(r) {
  const st = r.stuck ?? {};
  return `STUCK (${st.reason}) on map ${st.map} block ${st.block} hands ${JSON.stringify(st.items)} dead-ends ${JSON.stringify(st.deadEnds ?? {})}${st.unreachableObjects?.length ? ` untappable ${JSON.stringify(st.unreachableObjects)}` : ''}`;
}

async function main(argv) {
  const flag = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const has = (n) => argv.includes(n);
  if (flag('--sweep')) {
    const spec = String(flag('--sweep'));
    const list = spec.includes(',') ? spec.split(',').map(Number) : null;
    const [lo, hi] = list ? [0, 0] : spec.split('-').map(Number);
    const res = await sweep({ lo, hi, maps: list, ms: Number(flag('--ms', 10000)), evals: Number(flag('--evals', 0)) || 0, ladder: has('--ladder'), maxMaps: Number(flag('--max-maps', 6)), fast: has('--fast'), rows: has('--rows'), workers: Number(flag('--workers', 0)) || undefined });
    const tally = {};
    for (const r of res.rows) tally[r.status] = (tally[r.status] ?? 0) + 1;
    console.log(`sweep${has('--ladder') ? ' (ladder rows)' : ''} ${spec}: ${res.rows.length} records in ${res.wallSeconds.toFixed(0)}s on ${res.workers} workers ${JSON.stringify(tally)}`);
    if (flag('--out')) fs.writeFileSync(flag('--out'), `${JSON.stringify(res, null, 1)}
`);
    return res;
  }
  if (has('--plan')) {
    const env = await getSolveEnv();
    const facts = loadStoryFacts(env, { census: flag('--census') });
    const budget = { ms: Number(flag('--ms', 900000)), evals: Number(flag('--evals', 10000)) };
    const t0 = Date.now();
    const done = [];
    // the output is written after EVERY segment (`partial: true` until the run ends), so a cut-short run keeps its rows
    const write = (final) => {
      if (!flag('--out')) return;
      const segs = done.map((s) => ({ serial: s.serial, row: s.row, positional: s.positional, start: s.startLabel, store: s.startStore ? encodeStore(s.startStore) : null, plan: s.plan ? { ...s.plan, steps: has('--compact') ? compactSteps(s.plan.steps) : s.plan.steps } : null, frontier: s.wall?.frontier ? { why: s.wall.why, start: s.wall.frontier.start, steps: s.wall.frontier.steps } : null }));
      fs.writeFileSync(flag('--out'), `${JSON.stringify({ partial: !final, seconds: (Date.now() - t0) / 1000, table: storyTable({ segments: done }), segments: segs }, null, 1)}\n`);
    };
    const res = await planStory({
      env,
      facts,
      fromSerial: Number(flag('--from-serial', 0)),
      toSerial: Number(flag('--to-serial', 93)),
      maxSegments: Number(flag('--segments', 99)),
      maxMaps: Number(flag('--max-maps', 14)),
      budget,
      fast: has('--fast'), // checkpoint forks (verified like every plan; a path that does not replay is re-searched with replay forks)
      log: has('--verbose') ? (m) => process.stderr.write(`${m}\n`) : null,
      onMap: (c) => console.log(`    map ${c.map} -> ${c.res.toMap}: ${c.attempt} ${c.res.macro.length} actions / ${c.res.plan.steps.length} steps, evals ${c.res.stats.evals}${c.backtrack ? ` (backtracked for ${JSON.stringify(c.backtrack)})` : ''} hands ${JSON.stringify(c.res.plan.steps.at(-1)?.expect?.item ?? [])}`),
      onSegment: (s) => {
        console.log(`[serial ${s.serial} row ${s.row}${s.positional ? ` POSITIONAL${s.carried ? ' (carried store)' : ' (fresh store)'}` : ' NEW GAME'}] ${s.chain.length} maps, ${s.stopped}${s.wall ? ` — WALL ${s.wall.why} on map ${s.wall.map} block ${s.wall.block}` : s.last ? ` — stuck on map ${s.last.map} (${s.last.res?.stuck?.reason})` : ''} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
        done.push(s);
        write(false);
      },
    });
    write(true);
    return res;
  }
  const env = await getSolveEnv();
  let startState;
  if (flag('--from-save')) {
    const map = Number(flag('--map'));
    if (!Number.isInteger(map)) throw new Error('--from-save needs --map M (the save does not record the shown field)');
    startState = startFromSave(env, flag('--from-save'), { map, block: flag('--block') !== null ? Number(flag('--block')) : null });
  } else if (flag('--row') !== null) startState = startFromRow(env, Number(flag('--row')));
  else if (flag('--block') !== null) startState = startFromBlock(env, Number(flag('--block')), flag('--map') !== null ? Number(flag('--map')) : null);
  else if (flag('--map') !== null) startState = startFromMap(env, Number(flag('--map')));
  else throw new Error('usage: rop6-solve.mjs --row N | --block B [--map M] | --map M [--from-save path]  [--out plan.json] [--story] [--ms N]');
  const budget = { ms: Number(flag('--ms', 180000)), nodes: Number(flag('--nodes', 200000)), evals: Number(flag('--evals', 3000000)) };
  const strategy = flag('--strategy', 'auto');
  const losses = !has('--no-losses');
  const fast = has('--fast');
  const avoidVisited = has('--avoid-visited');
  const rows = has('--rows') ? true : undefined; // mission rows: an opt-in last resort (leaving a map by the menu abandons it)
  const quiet = has('--quiet');
  const log = quiet ? null : (m) => process.stderr.write(`${m}\n`);
  const out = flag('--out');
  const compact = has('--compact');
  const show = (r, i) => {
    if (r.solved && has('--describe')) {
      for (const n of r.narrative) console.log(`    ${String(n.i).padStart(2)}. ${JSON.stringify(n.action).padEnd(46)} fired ${JSON.stringify(n.fired)} hands ${JSON.stringify(n.items)} +bits ${JSON.stringify(n.newBits)} map ${n.map}`);
    }
    if (r.solved) {
      console.log(`[${i}] map ${r.map} -> ${r.toMap}: SOLVED ${r.plan.stats.macroActions} actions / ${r.plan.steps.length} steps (+${r.plan.arrival.length} arrival) strategy ${r.strategy} states ${r.stats.expanded} evals ${r.stats.evals} ${r.stats.seconds.toFixed(2)}s verified ${r.verified}`);
    } else console.log(`[${i}] ${fmtStuck(r)} (${r.stats.seconds.toFixed(1)}s, evals ${r.stats.evals})`);
  };
  let result;
  if (has('--story')) {
    result = await solveStory({ env, startState, maxMaps: Number(flag('--max-maps', 12)), budget, strategy, losses, rows, avoidVisited, log, onMap: show });
    const plan = chainPlan(result.maps);
    if (compact) plan.steps = compactSteps(plan.steps);
    if (out) fs.writeFileSync(out, `${JSON.stringify({ plan, maps: result.maps.map(summ), stopped: result.stopped }, null, 1)}\n`);
  } else {
    const r = await solveMap({ env, startState, budget, strategy, losses, rows, fast, log });
    show(r, 0);
    if (out) {
      const plan = r.plan ? { ...r.plan, steps: compact ? compactSteps(r.plan.steps) : r.plan.steps } : null;
      fs.writeFileSync(out, `${JSON.stringify({ solved: r.solved, plan, stats: r.stats, stuck: r.stuck ?? null }, null, 1)}\n`);
    }
    result = { maps: [r] };
  }
  return result;
}

function summ(r) {
  return { solved: r.solved, map: r.map, toMap: r.toMap ?? null, macroActions: r.macro?.length ?? null, steps: r.plan?.steps.length ?? null, stats: r.stats, stuck: r.stuck ?? null, verified: r.verified ?? null };
}

if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(() => process.exit(0)).catch((err) => { console.error(String(err?.stack ?? err)); process.exit(1); });
}
