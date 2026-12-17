/**
 * rop6-solve / search — the planner.
 *
 * The VM is a closure with no clone verb, so the search FORKS BY REPLAY: a
 * node is the list of macro actions that leads to it from the root, and a
 * fresh `Sim` re-plays it (0.2 ms per sim, ~0.15 ms per action — the whole
 * 4000-wall solution replays in a couple of milliseconds). Every plan the
 * search returns is a replayed plan, and `solveMap` re-executes it on the exact
 * session with the DSL reference executor: soundness comes from the replay,
 * not from the pruning. (`fork: 'checkpoint'` — opt-in `--fast` — restores a
 * node's carried store instead: ~2-4x cheaper, verified the same way.)
 *
 * STATE KEY (sim.key): shown field, armed script offset + lock, hands (ordered
 * slots) + armed item, the event-bit table hash, the op196 headSeq word, the
 * mission rows fired, the VM global variables when the facade exposes them,
 * and the decision the VM is parked on. Actions that change none of it are
 * NO-OPS and are pruned. The camera is not part of it (every tap macro pans).
 *
 * PRUNING BY NOVELTY (width-based search, IW(k), Lipovetzky & Geffner): a
 * generated state survives only when it makes true a k-tuple of ATOMS (an
 * event bit set, an item held, an item held twice, the field shown, the armed
 * offset, a parked decision, a nonzero VM variable) that no state kept so far
 * made true. Independent "first visit" bits then cost O(#atoms) states
 * instead of 2^#bits, and a puzzle that needs a conjunction (item A in hand
 * AND bit B set) is reached at k = 2.
 *
 * PHASES (run in order until one solves): (1) IW(1), IW(2), IW(3), exhaustive
 * BFS with `use(item, uid)` pruned to the items the dispatch's op3/4/5 closure
 * can test (static, from the script bytes); (2) IW(2), IW(3), BFS with every
 * item offered (the complete fallback); (3) only with `rows: true`, IW(1..3)
 * that also offers the mission rows the device lists now plus the episode-hub
 * entries (the FALSE arm that lists an episode's first row).
 *
 * GOAL: the shown field at a quiet / decision point differs from the field the
 * solve started in (a ChangeMap that really showed another map and stayed —
 * an excursion that comes back within the same drain is not an exit), or a
 * caller predicate.
 */
import { Sim } from './sim.mjs';
import { genCandidates, RecipeBook } from './candidates.mjs';
import { ScriptIndex } from './script-index.mjs';

// ---- novelty ---------------------------------------------------------------
class Novelty {
  constructor(width) {
    this.width = width;
    this.ids = new Map();
    this.seen1 = new Set();
    this.seen2 = new Set();
    this.seen3 = new Set();
  }
  id(a) {
    let v = this.ids.get(a);
    if (v === undefined) { v = this.ids.size + 1; this.ids.set(a, v); }
    return v;
  }
  checkAndAdd(atoms) {
    const n = atoms.length;
    const ids = new Int32Array(n);
    for (let i = 0; i < n; i += 1) ids[i] = this.id(atoms[i]);
    ids.sort();
    const w = this.width;
    const s1 = this.seen1;
    const s2 = this.seen2;
    const s3 = this.seen3;
    let novel = false;
    for (let i = 0; i < n; i += 1) {
      const a = ids[i];
      if (!s1.has(a)) { s1.add(a); novel = true; }
      if (w >= 2) {
        const a1 = a * 131071;
        for (let j = i + 1; j < n; j += 1) {
          const k2 = a1 + ids[j];
          if (!s2.has(k2)) { s2.add(k2); novel = true; }
          if (w >= 3) {
            const k2m = k2 * 131071;
            for (let k = j + 1; k < n; k += 1) {
              const k3 = k2m + ids[k];
              if (!s3.has(k3)) { s3.add(k3); novel = true; }
            }
          }
        }
      }
    }
    return novel;
  }
}

// ---- goal ------------------------------------------------------------------
export function goalReached(sim, goal) {
  if (typeof goal === 'function') return !!goal(sim);
  if (goal.map !== undefined) return sim.fieldNo() === goal.map;
  if (goal.block !== undefined) return sim.loop.block === goal.block || sim.loop.executedBlocks().includes(goal.block);
  if (goal.event !== undefined) return sim.gs.getSwitchEvent(goal.event) === 1;
  if (goal.clear) return sim.cleared > 0;
  const f = sim.fieldNo();
  if (goal.avoid && goal.avoid.has(f)) return false; // a map the story already visited is not progress
  return f !== null && sim.home !== null && f !== sim.home; // leaveMap (default)
}

// ---- roots -----------------------------------------------------------------
/**
 * A start state is one of:
 *   { setup: [ {loadField}|{mapFirst}|{startBlock}|{startEpisode}|{drain}|{choice} ... ] }
 *   { checkpoint }   a Sim.checkpoint() (quiescent carried store)
 *   { gs, inv, setup }  a prebuilt flag store (a loaded save)
 *   { prev: {startState, path} }  the state at the end of a previous solve (replayed)
 * The first settle after setup is RECORDED: a player taps those texts. They
 * are the plan's PRELUDE (`mk.prelude`); every sim `mk()` returns starts AFTER
 * it. When the prelude ends quiet the post-prelude state is carried as a
 * checkpoint (flag store + hands + field + offset — what a save carries), so a
 * 300-text hub cascade is paid once, not once per evaluation; the solve is then
 * VERIFIED by the reference executor from the real start (`solveMap`), and a
 * plan that only holds for the carried store (a cross-map VM variable) falls
 * back to the exact root (`exact: true` -> replay the prelude every time).
 */
export const EXACT_TICKS = 700; // a prelude cheaper than this is simply replayed (exact), never carried

/** The Sim a setup start runs on: the caller's store (a loaded save) or a FRESH one that must be clean — every
 *  solve starts from its own store, never from bits / a Talk code another loop left behind (MC1 harness caution). */
export function freshStartSim(env, startState) {
  const sim = new Sim(env, { gs: startState.gs ? startState.gs() : null, inv: startState.inv ?? null });
  if (!startState.gs && !Sim.storeIsClean(sim.gs)) throw new Error('solve start: the fresh store is not clean (event bits or a Talk code leaked into it)');
  return sim;
}

export function makeRoot(env, startState, { exact = 'auto' } = {}) {
  const build = () => {
    let sim;
    if (startState.checkpoint) {
      sim = Sim.fromCheckpoint(env, startState.checkpoint);
    } else if (startState.prev) {
      // a chained start that is not quiescent (a decision is pending): replay the previous solve
      sim = makeRoot(env, startState.prev.startState, { exact: true })();
      const r = startState.prev.path.length ? sim.applyPath(startState.prev.path) : { ok: true };
      if (!r.ok) throw new Error(`chained start: previous path no longer replays (${r.why})`);
      sim.home = sim.fieldNo();
      sim.rebase();
    } else {
      sim = freshStartSim(env, startState);
      if (startState.setup?.length) sim.setup(startState.setup);
      sim.settle({});
      sim.home = sim.fieldNo();
    }
    return sim;
  };
  const first = build();
  const prelude = first.planSteps();
  let mk;
  const carried = exact === false || (exact === 'auto' && first.ticks > EXACT_TICKS);
  if (carried && first.end?.end === 'quiet' && first.checkpointable() && !startState.checkpoint && !startState.prev) {
    const cp = first.checkpoint();
    const home = first.home;
    mk = () => { const s = Sim.fromCheckpoint(env, cp); s.home = home; return s; };
    mk.exact = false;
  } else if (startState.checkpoint) {
    mk = build;
    mk.exact = false; // the start itself IS a carried store
  } else {
    mk = () => { const s = build(); s.rebase(); return s; };
    mk.exact = true;
  }
  mk.prelude = prelude;
  mk.first = first;
  return mk;
}

/**
 * The sim a plan's DSL steps start from: host `setup` verbs only (the plan
 * itself carries the prelude taps), a carried store, or — for a chained start —
 * the previous solve replayed exactly and rebased (its steps are not this plan's).
 */
export function startSimForExecution(env, startState) {
  if (startState.checkpoint) return Sim.fromCheckpoint(env, startState.checkpoint);
  if (startState.prev) {
    const sim = makeRoot(env, startState.prev.startState, { exact: true })();
    const r = startState.prev.path.length ? sim.applyPath(startState.prev.path) : { ok: true };
    if (!r.ok) throw new Error(`chained start: previous path no longer replays (${r.why})`);
    sim.home = sim.fieldNo();
    sim.rebase();
    return sim;
  }
  const sim = freshStartSim(env, startState);
  if (startState.setup?.length) sim.setup(startState.setup);
  return sim;
}

function replay(mk, path) {
  const s = mk();
  const r = path.length ? s.applyPath(path) : { ok: true };
  return { sim: s, ok: r.ok, r };
}

// ---- ordering --------------------------------------------------------------
function orderCandidates(sim, cands, ctx) {
  if (cands.length < 2) return cands;
  const off = sim.loop.defOffsetState().defOffset;
  const fs = sim.loop.fieldState();
  const scriptOf = new Map(fs.objects.map((o) => [o.uid, o.scriptNo]));
  const rank = (c) => {
    if (c.k === 'merge') return 1;
    if (c.k === 'tap' || (c.k === 'use' && c.uid !== undefined)) {
      const sn = scriptOf.get(c.uid);
      const exits = sn !== undefined && ctx.index ? ctx.index.exits(sn + off, 5).filter((m) => m.map !== sim.home) : [];
      const base = exits.length ? 0 : 2;
      return c.k === 'tap' ? base : base + 0.5;
    }
    return 3;
  };
  return cands.map((c, i) => ({ c, i, r: rank(c) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.c);
}

// ---- subgoals (the story planner's guidance) ----------------------------------
/**
 * How many SUBGOAL atoms a state makes true. Atoms: `b<id>` an event bit set, `i<id>` an item held,
 * `p<char>` a pass char a shown PASS slot holds (SV3: op208's CheckPassChar argument, op194 stores it),
 * `talk` the op196 Talk code armed ([GS+0x330] != -1), or a predicate `(sim) => bool`. They never decide
 * anything: they only ORDER the search (see runPass) — the goal test and the VM stay the judges.
 */
export function subgoalCount(sim, subgoals) {
  let n = 0;
  let slots = null;
  let shown = null;
  for (const a of subgoals) {
    if (typeof a === 'function') { if (a(sim)) n += 1; continue; }
    if (a === 'talk') { if ((sim.gs.headSeq | 0) !== -1) n += 1; continue; }
    const id = Number(a.slice(1));
    if (a[0] === 'b') { if (sim.gs.getSwitchEvent(id) === 1) n += 1; } else if (a[0] === 'i') {
      if (!slots) slots = sim.slots();
      if (slots.includes(id)) n += 1;
    } else if (a[0] === 'p') {
      if (!shown) { const p = sim.loop.itemState().pass; shown = p.chars.slice(0, Math.min(2, p.count)); }
      if (shown.includes(id)) n += 1;
    }
  }
  return n;
}

/**
 * The open list. Without subgoals it is the plain FIFO the passes always used (breadth-first; the pinned
 * story numbers depend on that order). With subgoals it is bucketed by the number of subgoal atoms a node
 * makes true, the fullest bucket first (FIFO inside a bucket) — greedy best-first on the goal count, the
 * BFWS(f) idea: a conjunction of flags (map 23: bits 126+129+131 behind the Talk code) is not pruned away
 * by states that saw each flag separately, because novelty is also counted per bucket (runPass).
 */
function makeFrontier(bucketed) {
  if (!bucketed) {
    const q = [];
    let qi = 0;
    return { push: (n) => q.push(n), pop: () => q[qi++], size: () => q.length - qi, get total() { return q.length; } };
  }
  const buckets = new Map(); // g -> { q, qi }
  let total = 0;
  let size = 0;
  return {
    push: (n) => { let b = buckets.get(n.g); if (!b) { b = { q: [], qi: 0 }; buckets.set(n.g, b); } b.q.push(n); total += 1; size += 1; },
    pop: () => {
      let best = null;
      for (const [g, b] of buckets) if (b.qi < b.q.length && (best === null || g > best)) best = g;
      if (best === null) return undefined;
      const b = buckets.get(best);
      size -= 1;
      return b.q[b.qi++];
    },
    size: () => size,
    get total() { return total; },
  };
}

function crossedCutMap(sim, startIdx, cutMaps) {
  const ev = sim.mapEvents;
  for (let i = startIdx; i < ev.length; i += 1) {
    if (cutMaps.has(ev[i])) return true;
  }
  return false;
}

/** Non-target map finished by one action: 'cutscene-hop' when a spine (cut) map was crossed mid-drain
 *  en route to a later map, 'other-map' (dead end noted) for any other non-target map, else null. */
function nonTargetMapExit(sim, goal, homeMap, startIdx, noteDead) {
  if (!goal || typeof goal !== 'function' || !goal.cutMaps) return null;
  const shown = sim.fieldNo();
  if (shown === homeMap || goal.cutMaps.has(shown)) return null;
  if (crossedCutMap(sim, startIdx, goal.cutMaps)) return 'cutscene-hop';
  noteDead(`other-map:${shown}`);
  return 'other-map';
}

/** A no-op candidate may still move the state on the Nth press (a hidden counter the facade cannot
 *  read): repeat it `probeRepeats` times. Returns how the caller must proceed for this candidate. */
function probeRepeatNoop({ sim, cand, node, path, key, ctx, goal, stats }) {
  stats.noop += 1;
  if (!(ctx.probeRepeats > 0) || (cand.k !== 'tap' && cand.k !== 'use')) return { kind: 'continue' };
  let moved = false;
  let curPath = path;
  let curKey = key;
  for (let rep = 0; rep < ctx.probeRepeats; rep += 1) {
    const rr = sim.act(cand);
    stats.evals += 1;
    if (!rr.ok || rr.end === 'dead') break;
    curPath = [...curPath, cand];
    if (goalReached(sim, goal)) return { kind: 'solved', path: curPath };
    curKey = sim.key();
    if (curKey !== node.key) { moved = true; break; }
  }
  if (!moved) return { kind: 'continue' };
  stats.repeats += 1;
  return { kind: 'proceed', path: curPath, key: curKey };
}

// ---- one search pass -------------------------------------------------------
function makeNoveltyFor(pass) {
  const novs = new Map(); // novelty table per subgoal count (one table when no subgoals are given)
  return (g) => {
    if (pass.kind !== 'iw') return null;
    let n = novs.get(g);
    if (!n) { n = new Novelty(pass.width); novs.set(g, n); }
    return n;
  };
}

function makePassFork(env, mk, fast, homeMap) {
  // FORK: replay the macro path from the root (exact, the default) or restore the node's carried
  // store (fast: ~4x cheaper at depth 6, but the VM-local variables do not survive a fork — the
  // solved path is re-verified by the reference executor and falls back to replay forking).
  const forkAt = (node) => {
    if (fast && node.cp) {
      const sim = Sim.fromCheckpoint(env, node.cp);
      sim.home = homeMap;
      return { sim, ok: true };
    }
    return replay(mk, node.path);
  };
  const carry = (s) => (fast && s.end?.end === 'quiet' && s.checkpointable() ? s.checkpoint() : null); // an armed Back word forks by replay
  return { forkAt, carry };
}

/** Act one candidate on its forked sim and classify the outcome for the pass loop:
 *  'solved' (goal reached on this action), 'cutscene-hop' (a spine map crossed mid-drain),
 *  'nodes' (the node budget was just exceeded), or 'continue' (pruned / dead / queued). */
function advanceCandidate({ s, cand, node, ctx, goal, homeMap, mapEvStart, stats, queue, limits, visited, novFor, gOf, carry, noteDead }) {
  const r = s.act(cand);
  stats.evals += 1;
  if (!r.ok) { noteDead(r.why ?? 'act', [...node.path, cand]); return { kind: 'continue' }; }
  if (r.end === 'dead') { noteDead(r.why ?? 'dead', [...node.path, cand]); return { kind: 'continue' }; }
  if (goalReached(s, goal)) return { kind: 'solved', path: [...node.path, cand], sim: s };
  const hop = nonTargetMapExit(s, goal, homeMap, mapEvStart, noteDead);
  if (hop === 'cutscene-hop') return { kind: 'cutscene-hop' };
  if (hop) return { kind: 'continue' };
  let key = s.key();
  let path = [...node.path, cand];
  if (key === node.key) {
    const probe = probeRepeatNoop({ sim: s, cand, node, path, key, ctx, goal, stats });
    if (probe.kind === 'solved') return { kind: 'solved', path: probe.path, sim: s };
    if (probe.kind === 'continue') return { kind: 'continue' };
    path = probe.path;
    key = probe.key;
  }
  if (visited.has(key)) { stats.dup += 1; return { kind: 'continue' }; }
  const atoms = s.atoms();
  const g = gOf(s);
  const nov = novFor(g);
  if (nov && !nov.checkAndAdd(atoms)) { stats.pruned += 1; return { kind: 'continue' }; }
  visited.add(key);
  queue.push({ path, key, atoms, end: s.end, cp: carry(s), g });
  stats.nodes += 1;
  if (queue.total > limits.nodes) return { kind: 'nodes' };
  return { kind: 'queued' };
}

function runPass({ env, mk, ctx, goal, pass, limits, stats, deadline, log }) {
  const rootSim = mk();
  const homeMap = rootSim.home;
  const fast = ctx.fork === 'checkpoint';
  const sg = Array.isArray(ctx.subgoals) && ctx.subgoals.length ? ctx.subgoals : null;
  const gOf = sg ? (s) => subgoalCount(s, sg) : () => 0;
  const novFor = makeNoveltyFor(pass);
  const { forkAt, carry } = makePassFork(env, mk, fast, homeMap);
  const root = { path: [], key: rootSim.key(), atoms: rootSim.atoms(), end: rootSim.end, cp: carry(rootSim), g: gOf(rootSim) };
  if (goalReached(rootSim, goal)) return { solved: true, path: [], sim: rootSim };
  const visited = new Set([root.key]);
  const nov0 = novFor(root.g);
  if (nov0) nov0.checkAndAdd(root.atoms);
  const queue = makeFrontier(!!sg);
  queue.push(root);
  let popped = 0;
  const deadEnds = new Map();
  const examples = new Map(); // reason -> the LONGEST action path that dies there (diagnosis)
  const noteDead = (why, at = null) => {
    deadEnds.set(why, (deadEnds.get(why) ?? 0) + 1);
    if (at && (!examples.has(why) || examples.get(why).length < at.length)) examples.set(why, at);
  };
  let first = rootSim;
  while (queue.size() > 0) {
    if (Date.now() > deadline) return { solved: false, reason: 'time', deadEnds, examples, queued: queue.total };
    if (stats.evals > limits.evals) return { solved: false, reason: 'evals', deadEnds, examples, queued: queue.total };
    const node = queue.pop();
    popped += 1;
    stats.expanded += 1;
    let base;
    if (popped === 1) base = first;
    else {
      const rp = forkAt(node);
      if (!rp.ok) { noteDead(`replay:${rp.r.why}`); continue; }
      base = rp.sim;
    }
    let cands = genCandidates(base, ctx);
    if (ctx.filter) cands = cands.filter((c) => ctx.filter(c, node.path));
    cands = orderCandidates(base, cands, ctx);
    for (let ci = 0; ci < cands.length; ci += 1) {
      const cand = cands[ci];
      let s;
      if (ci === 0) s = base;
      else {
        const rp = forkAt(node);
        if (!rp.ok) { noteDead(`replay:${rp.r.why}`); continue; }
        s = rp.sim;
      }
      const out = advanceCandidate({ s, cand, node, ctx, goal, homeMap, mapEvStart: s.mapEvents.length, stats, queue, limits, visited, novFor, gOf, carry, noteDead });
      if (out.kind === 'solved') return { solved: true, path: out.path, sim: out.sim, deadEnds };
      if (out.kind === 'cutscene-hop') return { solved: false, reason: 'cutscene-hop', deadEnds, examples, queued: queue.total };
      if (out.kind === 'nodes') return { solved: false, reason: 'nodes', deadEnds, examples, queued: queue.total };
    }
    first = null;
    if (log && stats.expanded % 50 === 0) log(`  ... expanded ${stats.expanded} evals ${stats.evals} queue ${queue.size()}`);
  }
  return { solved: false, reason: 'exhausted', deadEnds, examples, queued: 0 };
}

// ---- minimisation ----------------------------------------------------------
/** Greedy single-action removal: drop every action whose absence still reaches the goal. */
export function minimizePath(mk, path, goal, { maxRounds = 6 } = {}) {
  let cur = path.slice();
  for (let round = 0; round < maxRounds; round += 1) {
    let changed = false;
    for (let i = cur.length - 1; i >= 0; i -= 1) {
      const trial = cur.slice(0, i).concat(cur.slice(i + 1));
      const { sim, ok } = replay(mk, trial);
      if (ok && goalReached(sim, goal)) { cur = trial; changed = true; }
    }
    if (!changed) break;
  }
  return cur;
}

// ---- public API ------------------------------------------------------------
const IW = (w) => ({ kind: 'iw', width: w });
const BFS = { kind: 'bfs' };
/** Phases run in order until one solves: pruned `use` candidates first, then every item, then (last
 *  resort) the mission rows the device lists — leaving a map by the episode menu abandons it. */
const PHASES = [
  { useAll: false, rows: false, passes: [IW(1), IW(2), IW(3), BFS] },
  { useAll: true, rows: false, passes: [IW(2), IW(3), BFS] },
  { useAll: false, rows: true, passes: [IW(1), IW(2), IW(3)] },
];

function makeCtx(env, opts) {
  if (!env._solveCache) env._solveCache = { recipes: new RecipeBook(env.tables), index: new ScriptIndex(env.chunks) };
  return {
    recipes: env._solveCache.recipes,
    index: env._solveCache.index,
    filter: opts.filter ?? null,
    useAll: false,
    rows: false,
    fork: opts.fork ?? 'replay',
    losses: opts.losses !== false,
    menu: opts.menu !== false,
    probeRepeats: opts.probeRepeats ?? 0,
    closureDepth: opts.closureDepth ?? 4,
    subgoals: Array.isArray(opts.subgoals) && opts.subgoals.length ? opts.subgoals : null,
  };
}

function wantedPass(strategy, p) {
  return strategy === 'auto' || (strategy === 'bfs' ? p.kind === 'bfs' : (p.kind === 'iw' && strategy === `iw${p.width}`));
}

function selectPhases(strategy, rows) {
  return PHASES
    .filter((ph) => (ph.rows ? rows === true : true))
    .map((ph) => ({ ...ph, passes: ph.passes.filter((p) => wantedPass(strategy, p)) }))
    .filter((ph) => ph.passes.length);
}

function passLabel(pass, ph) {
  return (pass.kind === 'iw' ? `iw${pass.width}` : 'bfs') + (ph.useAll ? '+all' : '') + (ph.rows ? '+rows' : '');
}

function recordPass(stats, before, r, pass, ph, t0) {
  stats.passes.push({
    pass: pass.kind === 'iw' ? `iw${pass.width}` : 'bfs',
    useAll: ph.useAll,
    rows: ph.rows,
    solved: r.solved,
    reason: r.reason ?? null,
    expanded: stats.expanded - before.expanded,
    evals: stats.evals - before.evals,
    ms: Date.now() - t0,
  });
}

function buildStuck(last) {
  return {
    reason: last?.reason ?? 'no-pass',
    deadEnds: last?.deadEnds ? Object.fromEntries([...last.deadEnds].sort((a, b) => b[1] - a[1]).slice(0, 12)) : {},
    examples: last?.examples ? Object.fromEntries([...last.examples]) : {},
  };
}

/**
 * Solve one map: find macro actions that make the shown field change.
 * @returns {{solved, path, macro, sim, stats, strategy, stuck}}
 */
export function solveSearch({ env, startState, goal = { leaveMap: true }, budget = {}, strategy = 'auto', losses, menu, probeRepeats, filter, rows = false, exact = 'auto', fork = 'replay', subgoals = null, log = null }) {
  const t0 = Date.now();
  const deadline = t0 + (budget.ms ?? 180000);
  const mk = makeRoot(env, startState, { exact });
  const base = makeCtx(env, { losses, menu, probeRepeats, filter, fork, subgoals });
  const stats = { expanded: 0, evals: 0, nodes: 0, noop: 0, dup: 0, pruned: 0, repeats: 0, passes: [] };
  const limits = { nodes: budget.nodes ?? 200000, evals: budget.evals ?? 3000000 };
  const phases = selectPhases(strategy, rows);
  let last = null;
  outer:
  for (const ph of phases) {
    for (const pass of ph.passes) {
      const ctx = { ...base, useAll: ph.useAll, rows: ph.rows };
      const before = { ...stats };
      const r = runPass({ env, mk, ctx, goal, pass, limits, stats, deadline, log });
      const tag = passLabel(pass, ph);
      recordPass(stats, before, r, pass, ph, t0);
      last = r;
      if (r.solved) {
        const minimal = minimizePath(mk, r.path, goal);
        const final = replay(mk, minimal);
        stats.ms = Date.now() - t0;
        return { solved: true, path: minimal, rawPath: r.path, sim: final.sim, mk, exactRoot: mk.exact, stats, strategy: tag, ctx };
      }
      if (r.reason === 'time' || r.reason === 'evals' || r.reason === 'cutscene-hop') break outer; // the budget is shared by every pass: nothing is left for the next
    }
  }
  stats.ms = Date.now() - t0;
  return { solved: false, stats, stuck: buildStuck(last), ctx: base };
}
