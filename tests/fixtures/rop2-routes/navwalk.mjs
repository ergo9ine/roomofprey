/** RoP2 guided full-nav walk solver (analysis-only).
 *
 * Decomposes the ~40-action new-game -> hub -> site walk (BLOCKERS.md G5:
 * "the walk is UNLOCKED, the auto-beam still opens shallow routes"):
 *
 *  1. hubPrefix() — the PROVEN hub-open.json chain as frozen route steps
 *     (tests/rop2-nav.test.js `G5 hub door opens IN-ENGINE` + browser
 *     `fresh-chain-rop2-hubopen`): new game -> search -> copper-key merge ->
 *     scene 1 pipe maze -> item 10 -> DISASSEMBLE -> item 11 -> bit 19 ->
 *     hub door op46[3] -> scene 3. Zero loader enters after new game.
 *  2. walkToSite() — hop-by-hop reach-segments: each segment is the
 *     incremental session-fork beam (derive.mjs hybridBeam in `reach` mode,
 *     player verbs {door,edge,use,mix,disasm} only, select/minigame forks
 *     appended to picks) aimed at the NEXT scene on the static op46/edge
 *     path (navGraph over the mf function/cond corpus), scored with the
 *     path-closed need closure of the final site so door-arming maze bits
 *     give the beam a gradient. Escalating budget tiers, then a single
 *     direct reach beam to the site.
 *  3. The driver concatenates hubPrefix + walk + the existing site beam
 *     (hybridBeam zero-enter) and verifyRoute re-verifies the WHOLE plan
 *     cold — a facadeEnters=0 route is only ever recorded if every byte is
 *     re-derived from the live VM (no oracle weakened).
 */
import fs from 'node:fs';
import { navGraph } from './lib.mjs';
import { playerAt, hybridBeam, collectNeeds, pathClosedNeeds, bankView, WORLD, RECIPES, CATALOG } from './derive.mjs';

const HERE = new URL('.', import.meta.url);
const NAVG = navGraph(WORLD);
const bitOf = (arr, id) => ((arr[id >> 3] ?? 0) >> (id & 7)) & 1;

/**
 * The hub prefix (new game -> scene 3, ZERO loader enters). G7 rewrote this
 * as a BEAM-SOLVED walk: the legacy hub-open.json fixture predates the
 * cond-6 correction (native cond 6 = `_useData+3` actor, not the entry room
 * link) and silently relied on scene 2's `curMapEq(2)` latch being true from
 * the room id; the corrected VM demands the legal CharSelMenu beat
 * (`charMenuSelect(2)`, roster from prologue op22). The beam explores the
 * whole {door,edge,use,mix,disasm,charMenu} alphabet, so the prefix is re-
 * derived from the live engine and cached (hub-walk.json) after a cold
 * verification.
 */
const HUB_WALK_FILE = new URL('hub-walk.json', HERE);
const HUB_NEEDS = {
  site: 3, events: new Set(), cursors: new Set(), merged: new Set(), sels: new Set(),
  satus: new Set(), itemTypes: new Set(), doors: new Map(), prefixes: new Set(), guide: false,
};
// Fixed, cond-6-free scene-0 prologue (new game -> search 1..19 -> copper-key
// merge -> the prologue door op46[1] into scene 1). LEGACY: kept for the
// cond-6-free reference; the corrected hub solve must NOT fix the prologue
// picks, because the actor-1 roster hides behind the scene-0 quiz (C15
// dispatches F25/F26 `op22[1]` only under select switches 2/3), so
// solveHubPrefix walks 0 -> 3 with the beam from the cold new-player.
function prologueToScene1() {
  const seq = [{ door: 2 }, { door: 1 }];
  for (let ev = 3; ev <= 19; ev += 1) seq.push({ door: ev });
  const r0 = RECIPES.find((r) => r.id === 0);
  const keyItem = CATALOG.items.get(r0.in0);
  seq.push({
    mix: {
      slots: [0, 1],
      recipe: { id: r0.id, in0: r0.in0, in1: r0.in1, result0: r0.result0, result1: r0.result1 ?? null, heldMix: keyItem?.mix ?? null },
    },
  });
  seq.push({ door: 4 }, { door: 4 });
  return { seq, picks: [0, 0, 0] };
}
function solveHubPrefix() {
  const tiers = [
    { width: 48, maxDepth: 10, drainBudget: 45000 },
    { width: 96, maxDepth: 18, drainBudget: 160000 },
    { width: 160, maxDepth: 28, drainBudget: 400000 },
    { width: 224, maxDepth: 40, drainBudget: 800000 },
  ];
  const w = walkBetween(-1, 0, 3, HUB_NEEDS, { seq: [], picks: [] }, tiers);
  if (!w) return null;
  const bitOf = (b, id) => (((b.events[id >> 3] ?? 0) >> (id & 7)) & 1) === 1;
  const verify = (seq, picks) => {
    const p = playerAt(seq, picks);
    if (!p || bankView(p.session).mapId !== 3) return null;
    if (seq.some((a) => a.enter !== undefined)) return null;
    return p;
  };
  const baseOk = verify(w.seq, w.picks);
  if (!baseOk) return null;
  // G7 corridor-order anchor at the hub (scene 3): the quiz C15 window
  // `selectSwitchEq[13] -> 3/F37 (op71[28])` latches event 28 (the corridor
  // door 6/C2 F4 `triple(87,28) && useCharEq(5) && cursorTypeEq(19) -> 45 ->
  // F5 op46[7]` needs it; 28 has no other writer) WITHOUT the sibling
  // window 12 -> 3/F36 (op71[27], the only writer of 27): 6/C2's else-window
  // F2 (the only writer of 87) requires bit 27 CLEAR, so 27 and 87 are
  // mutually exclusive — the corridor spine only lives on the 28-and-not-27
  // route (leaving the hub through 3/C1 via the 81-beat chain, not the F36
  // walk). One scene-locked anchor beam at 3 demands that arrival bank.
  const anchor = hybridBeam(-1, reachSite(3), { ...HUB_NEEDS, guide: false }, {
    allowEnter: false, maxEnters: 0, reach: true, holdScene: 3, seed: { seq: w.seq, picks: w.picks },
    width: 96, maxDepth: 16, drainBudget: 200000,
    requireBank: (b) => bitOf(b, 28) && !bitOf(b, 27),
  });
  if (!anchor.ok) return null;
  const latched = verify(anchor.seq, anchor.picks);
  if (!latched) return null;
  const lb = bankView(latched.session);
  if (!bitOf(lb, 28) || bitOf(lb, 27)) return null;
  return { seq: anchor.seq, picks: anchor.picks, base: { seq: w.seq, picks: w.picks } };
}
export function hubPrefix() {
  try {
    const c = JSON.parse(fs.readFileSync(HUB_WALK_FILE, 'utf8'));
    const p = playerAt(c.seq, c.picks);
    if (p && bankView(p.session).mapId === 3) return c;
  } catch { /* solve below */ }
  const solved = solveHubPrefix();
  if (!solved) return null;
  fs.writeFileSync(HUB_WALK_FILE, JSON.stringify(solved, null, 1));
  return solved;
}

let hubCacheSentinel = null;
/** Live player at the hub exit (scene 3) + its arrival bank (memoized). */
export function hubArrival() {
  if (hubCacheSentinel) return hubCacheSentinel;
  const hub = hubPrefix();
  if (!hub) return null;
  const p = playerAt(hub.seq, hub.picks);
  if (!p) return null;
  hubCacheSentinel = { player: p, seq: hub.seq, picks: hub.picks, bank: bankView(p.session) };
  return hubCacheSentinel;
}

/** Static shortest hop list [edge…] from scene `from` to `to` over the op46
 *  transition graph (each edge carries the cond chunk / edge slot a door hit
 *  must dispatch). `banned` (from>target keys) marks hops already proven
 *  unwalkable by the beam. Null when the graph cannot connect them. */
export function walkPath(from, to, banned = null) {
  if (from === to) return [];
  const prev = new Map([[from, null]]);
  const q = [from];
  while (q.length) {
    const cur = q.shift();
    for (const e of NAVG.byScene.get(cur) ?? []) {
      if (prev.has(e.target)) continue;
      if (banned && banned.has(`${cur}>${e.target}`)) continue;
      prev.set(e.target, { from: cur, e });
      if (e.target === to) {
        const out = [];
        for (let n = to; n !== from && n != null;) { const p2 = prev.get(n); out.unshift(p2.e); n = p2.from; }
        return out;
      }
      q.push(e.target);
    }
  }
  return null;
}

const reachSite = (scene) => ({ scene, funcChunk: 0, byteOffset: 0, op: 0, room: 0, arg: 0 });

/**
 * One reach segment: SCENE-LOCKED zero-enter beam from (seq,picks)'s live
 * state at `holdScene` — only that room's door/edge/use/mix/disasm unlock
 * chain (selects/minigames forked) — until the bank lands idle in `scene`.
 * Wander into any other room is pruned (the static path lists intermediate
 * scenes as separate waypoints), which keeps the branching local and fast.
 * `needs` scores the segment (path-closed site needs); the shallow copy with
 * guide=false keeps the FULL door alphabet (a prior enter-beam may have
 * memoized the shared closure with guidance on).
 */
function reachSegment(endingId, scene, holdScene, needs, seed, { width, maxDepth, drainBudget }, requireBank = null) {
  const r = hybridBeam(endingId, reachSite(scene), { ...needs, guide: false }, {
    allowEnter: false, maxEnters: 0, reach: true, holdScene, seed, width, maxDepth, drainBudget, requireBank,
  });
  return r.ok ? r : null;
}

/**
 * Walk between two scenes over the static op46/edge graph, every hop solved
 * by a SCENE-LOCKED zero-enter reach beam (the room's own door/edge/use/mix/
 * disasm alphabet + select/minigame forks). Hops the beam proves unwalkable
 * (cond-6 curMapEq gates, unproducible cursors) are banned and the route
 * re-plans around them. Returns { seq, picks } = seed + walk (steps appended
 * in play order); null when no walk exists at the given tiers.
 */
export function walkBetween(endingId, from, to, needs, seed, tiers = null, requireBank = null) {
  const budgetTiers = tiers ?? [
    { width: 64, maxDepth: 10, drainBudget: 45000 },
    { width: 96, maxDepth: 16, drainBudget: 120000 },
    { width: 128, maxDepth: 26, drainBudget: 280000 },
  ];
  let seq = [...seed.seq];
  let picks = [...seed.picks];
  let cur = from;
  const banned = new Set(); // `${from}>${to}` hops the beam proved unwalkable
  for (let legs = 0; legs < 80; legs += 1) {
    if (cur === to) return { seq, picks };
    const path = walkPath(cur, to, banned);
    if (path === null) {
      // No unbanned route left. Final gamble: one scene-locked reach beam
      // aiming DIRECTLY at the target (a long-distance op46 chain the
      // per-hop path never offered; fails fast because the lock prunes
      // every wander).
      for (const t of budgetTiers.slice(1)) {
        const hit = reachSegment(endingId, to, cur, needs, { seq, picks }, { ...t, maxDepth: t.maxDepth + 8 }, requireBank);
        if (!hit) continue;
        const pf = playerAt(hit.seq, hit.picks);
        if (pf && bankView(pf.session).mapId === to) return { seq: hit.seq, picks: hit.picks };
      }
      return null;
    }
    const want = path[0].target;
    let hit = null;
    // Hop at escalating budgets; a door that only fires after a local chain
    // (search/maze/select beats) is exactly what the segment beam explores.
    for (const t of budgetTiers) {
      hit = reachSegment(endingId, want, cur, needs, { seq, picks }, t, requireBank);
      if (hit) break;
    }
    if (hit) {
      seq = hit.seq;
      picks = hit.picks;
      // The beam may have crossed extra transitions toward the target;
      // resync from where the walk actually stands.
      const p = playerAt(seq, picks);
      if (!p) return null;
      cur = bankView(p.session).mapId;
      continue;
    }
    // The direct hop cur->want is unwalkable in-engine (a cond-6 curMapEq
    // gate the walk can never satisfy, an unproducible cursor, ...). Ban it
    // and reroute around it; if the graph cannot reconnect, the gamble above
    // runs and then the caller falls back to the lighter passes.
    if (process.env.ROP2_NAVWALK_TRACE) console.log(`  [walk id=${endingId}] ban ${cur}->${want}`);
    banned.add(`${cur}>${want}`);
  }
  return null;
}

/**
 * G7 ENTRY-TRANSIT hop: a door into a scene whose ENTRY chunk (C0) itself
 * carries a conditional op46 auto-walks the player further on arrival (scene
 * 12's C0 -> op46[15]: the 10->12 corridor can only be MEASURED as a
 * 10->12->15 pass-through). The segment is a reach beam aimed at the LANDING
 * scene with the lock widened to the Set {from, through}: the frontier may
 * stand in the transit room (mid-entry pump) but nowhere else.
 */
export function transitHop(fromScene, throughScene, landScene, needs, seed, tiers) {
  let seq = [...seed.seq];
  let picks = [...(seed.picks ?? [])];
  for (const t of tiers) {
    const r = hybridBeam(-1, { scene: landScene, funcChunk: 0, byteOffset: 0, op: 0, room: 0, arg: 0 },
      { ...needs, guide: false }, {
        allowEnter: false, maxEnters: 0, reach: true,
        holdScene: new Set([fromScene, throughScene, landScene]),
        seed: { seq, picks }, width: t.width, maxDepth: t.maxDepth, drainBudget: t.drainBudget,
      });
    if (r.ok) {
      const p = playerAt(r.seq, r.picks);
      if (p && bankView(p.session).mapId === landScene) return { seq: r.seq, picks: r.picks };
    }
  }
  return null;
}

/**
 * Hub -> site walk (walkBetween seeded by the proven hub prefix).
 */
export function walkToSite(endingId, siteScene, siteNeeds) {
  const hub = hubArrival();
  if (!hub) return null;
  if (siteScene === 3) {
    const p = playerAt(hub.seq, hub.picks);
    return p ? { seq: [...hub.seq], picks: [...hub.picks], bank: bankView(p.session) } : null;
  }
  const w = walkBetween(endingId, 3, siteScene, siteNeeds, { seq: hub.seq, picks: hub.picks });
  if (!w) return null;
  const p = playerAt(w.seq, w.picks);
  if (!p) return null;
  const bank = bankView(p.session);
  if (bank.mapId !== siteScene) return null;
  return { seq: w.seq, picks: w.picks, bank };
}

void bitOf;
void collectNeeds;
