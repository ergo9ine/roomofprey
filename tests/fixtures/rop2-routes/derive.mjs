/** Derive + freeze RoP2 model routes (analysis-only; writes ending-N.json for
 *  every ending the current VM can drive exit-0, plus derived.json statuses).
 *  Run: node tests/fixtures/rop2-routes/derive.mjs (full beam search - slow; npm run rop2:regen is the fast embed path)
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadWorld, newSession, cloneSession, loadRecipes, loadContentCatalog, mergeDisasmActions, sceneAffordances, navGraph, distanceToScene, liveHotspotIds, advanceClockToExpiry, assertTimerExpiryStep } from './lib.mjs';
import { parseRoP2ConditionChunk } from '../../../src/packs/rop2/domain/cond.js';
import { ROP2_GEOMETRY, CONDITION_NAMES_ROP2 } from '../../../src/packs/rop2/domain/opcode.js';
import { decodeRoP2Function } from '../../../src/packs/rop2/domain/scenario.js';
import { SUC_SWITCH, FAIL_SWITCH } from '../../../src/packs/rop2/application/minigames/index.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { GUARD_SEMANTICS, guardHolds } from './guards.mjs';
import { WALK_CACHE_FILE } from './chain-paths.mjs';

const HERE = new URL('.', import.meta.url);
// Tracked chain: vendored trimmed spec metadata (see endings-meta.json).
const ENDINGS = JSON.parse(fs.readFileSync(new URL('endings-meta.json', HERE), 'utf8')).endings;
const w = loadWorld();

const toS16 = (lo, hi) => { const u = lo | (hi << 8); return u > 32767 ? u - 65536 : u; };
const toS8 = (b) => (b >= 0x80 ? b - 256 : b);

/* ------------------------------------------------- derive wall-clock guard --
 * A full re-derive once spent 1h49m of CPU inside one replayPath/beam run and
 * never returned: the `drainBudget`/`budget` knobs bound VM drain COUNTS and
 * NODE COUNTS, never wall clock — thousands of individually-cheap expansions
 * can still sum to hours. `ROP2_DERIVE_TIMEOUT_MS` (default 600000 = 10 min,
 * measured from this module's import) is the HARD process-wide cap: every
 * search loop and every facade drain calls `deriveDeadline()` OUTSIDE the
 * swallowing expansion catches, and past the cap it throws the named
 * `RoP2DeriveTimeoutError` — a bounded search that ran out of time, which is
 * NEVER an exhaustion verdict (a swallow-turned `fail` would freeze a
 * plausible-but-wrong route; the timeout aborts the run and derive writes
 * nothing). A search that has not converged in the budget is a bug in the
 * search. Proven by tests/rop2-derive-guard.test.js.
 */
export const ROP2_DERIVE_TIMEOUT_DEFAULT_MS = 600000;
export class RoP2DeriveTimeoutError extends Error {
  constructor(elapsedMs, budgetMs, where) {
    super(`rop2-derive-timeout: ${where} ran ${elapsedMs}ms > ROP2_DERIVE_TIMEOUT_MS=${budgetMs}ms — the bounded search did not converge; treat as a search bug, no derived.json was written`);
    this.name = 'RoP2DeriveTimeoutError';
    this.elapsedMs = elapsedMs;
    this.budgetMs = budgetMs;
  }
}
let DERIVE_T0 = Date.now();
/** (Re-)arm the wall-clock deadline; the derive CLI run arms once at import,
 *  the guard test re-arms to exercise the throw deterministically. */
export function armDeriveDeadline(t0 = Date.now()) { DERIVE_T0 = t0; }
export function deriveBudgetMs() {
  const raw = process.env.ROP2_DERIVE_TIMEOUT_MS;
  if (raw === undefined || raw === '') return ROP2_DERIVE_TIMEOUT_DEFAULT_MS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    throw new RangeError(`ROP2_DERIVE_TIMEOUT_MS must be a positive number of ms, got ${JSON.stringify(raw)}`);
  }
  return n;
}
export function deriveDeadline(where = 'search') {
  const elapsed = Date.now() - DERIVE_T0;
  if (elapsed > deriveBudgetMs()) throw new RoP2DeriveTimeoutError(elapsed, deriveBudgetMs(), where);
}
const isDeriveTimeout = (e) => e instanceof RoP2DeriveTimeoutError;

// ---- static corpus write index + gate reader (miner guidance) ----

const WRITES = {
  events: new Map(), // event id -> [{scene, f}]  (op71 [id,1])
  items: new Map(),  // item type (s8) -> [{scene, f}] (op31/op32; RoP2 raw s8 convention)
  sels: new Map(),   // select id -> [{scene, f}] (op64/65 trailing ids, op76 [id,1])
  satus: new Map(),  // situ id -> [{scene, f}] (op77 [id,1])
  mg: new Map(),     // event id -> [{scene, f, slot, kind}] (op20 slot verdict bits, SUC/FAIL @0x8642c/0x86438)
};
const SCENE_FN = new Map(); // sceneId -> Map(funcId -> instructions|{error})
for (const scene of w.scenario.byScene.values()) {
  const fn = new Map();
  for (const chunk of scene.functions.chunks) {
    try { fn.set(chunk.id, decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id })); }
    catch { fn.set(chunk.id, { error: true }); }
  }
  SCENE_FN.set(scene.sceneId, fn);
  for (const [fid, ins] of fn) {
    if (ins.error) continue;
    for (const i of ins) {
      const add = (map, key) => {
        if (!map.has(key)) map.set(key, []);
        if (!map.get(key).some((x) => x.scene === scene.sceneId && x.f === fid)) map.get(key).push({ scene: scene.sceneId, f: fid });
      };
      if (i.opcode === 71 && toS8(i.operands[2]) === 1) add(WRITES.events, toS16(i.operands[0], i.operands[1]));
      if (i.opcode === 31 && i.operands[0] <= 199) add(WRITES.items, toS8(i.operands[0]));
      if (i.opcode === 32) add(WRITES.items, toS8(i.operands[0]));
      if (i.opcode === 76 && toS8(i.operands[1]) === 1) add(WRITES.sels, i.operands[0]);
      if (i.opcode === 77 && toS8(i.operands[1]) === 1) add(WRITES.satus, i.operands[0]);
      if (i.opcode === 64 || i.opcode === 65) {
        const n = i.opcode === 64 ? 3 : 2;
        for (const id of i.operands.slice(2 + n)) add(WRITES.sels, id);
      }
      if (i.opcode === 20) {
        const slot = i.operands[0];
        const pushMg = (bit, kind) => {
          if (bit === undefined || bit === 0xFF) return;
          if (!WRITES.mg.has(bit)) WRITES.mg.set(bit, []);
          if (!WRITES.mg.get(bit).some((x) => x.scene === scene.sceneId && x.f === fid && x.kind === kind)) {
            WRITES.mg.get(bit).push({ scene: scene.sceneId, f: fid, slot, kind });
          }
        };
        pushMg(SUC_SWITCH[slot], 'success');
        pushMg(FAIL_SWITCH[slot], 'failure');
      }
    }
  }
}
const REFS_CACHE = new Map(); // sceneId -> Map(funcId -> refs[])
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
function refsOf(sceneId) {
  if (!REFS_CACHE.has(sceneId)) {
    const sc = w.scenario.byScene.get(sceneId);
    const fc = sc.functions.chunks.length;
    const map = new Map();
    for (const chunk of sc.conditions.chunks) {
      let nodes;
      try { nodes = parseRoP2ConditionChunk(hex(chunk.hex), fc, { mapId: sceneId, chunkId: chunk.id }, ROP2_GEOMETRY); }
      catch { continue; }
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            if (!map.has(n.id)) map.set(n.id, []);
            map.get(n.id).push({ condChunk: chunk.id, offset: n.offset, preds: preds.slice() });
          } else if (n.kind === 'cond') {
            if (n.code <= 11) preds.push({ name: CONDITION_NAMES_ROP2[n.code], code: n.code, operands: Array.from(n.operands) });
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
    }
    REFS_CACHE.set(sceneId, map);
  }
  return REFS_CACHE.get(sceneId);
}
function predsOf(sceneId, funcId) {
  const out = [];
  for (const r of refsOf(sceneId).get(funcId) ?? []) out.push(...r.preds);
  return out;
}

/**
 * TERMINAL-REACHING RULE: a loader `enter` (`loadMap`) may never be the step
 * that reaches the ending unless a static condition ref into the terminal
 * func is fully satisfied by the final step's two banks. This is the EXACT
 * assertion tests/rop2-ending-invariants.test.js makes ("terminal gate: no
 * static cond ref into F${chunk} is satisfied by the final banks") — a bare
 * `{enter:N}` whose gameover fires in the target scene's entry, with no
 * satisfied dominating gate, is the VM-accepts-but-wrong class a prior
 * derivation shipped. A genuinely non-navigable MID-route hop is unaffected
 * (only the last step is audited).
 *
 * The refs admitted here are DIRECT cond-chunk refs into the terminal func
 * PLUS op21 PARK-AND-DISPATCH chains, byte-for-byte the model
 * tests/fixtures/rop2-routes/extract-invariants.mjs uses (chainRefs there):
 * since `559f788`, op21[N] parks the interpreter and dispatches condition
 * chunk N (`EventMgr_tickEvent @0x3fa04`, `cmp r3,#0x15` →
 * `checkAndDoEvent(-1, operand)`), a func->cond edge. A chain
 * `C0 -> F -op21[N]-> CN -> terminal` carries the snapshot-checkable guard
 * `head preds + every post-head pred MINUS the self-supplied selects`:
 * a post-head selectSwitchEq(S) is satisfiable mid-drain — hence invisible
 * in both snapshot banks — iff S is OFFERED by an op64/65 popup in a chain
 * func strictly upstream of the gate at an offset BEFORE that func's
 * outgoing op21 park (anything after the park is discarded with the parked
 * tail, so it can never fire) AND CLEARED by an op76 (value != 1) in a
 * chain func or the terminal func. Depth is capped at MAX_OP21_HOPS parks
 * (2): the scene-2 event-18 double-consume needs two, and anything deeper
 * is NOT admitted (fail-closed — a deeper genuine chain fails the gate
 * loudly via beam exhaustion instead of being silently widened in).
 */
const MAX_OP21_HOPS = 2;
/** func -> [{offset, chunk}] op21 park-and-dispatch edges, decoded from the
 *  func BYTES (SCENE_FN, same decoder the beam audits against). */
const PARKS_CACHE = new Map();
function parksOf(sceneId) {
  if (!PARKS_CACHE.has(sceneId)) {
    const map = new Map();
    for (const [fid, ins] of SCENE_FN.get(sceneId) ?? []) {
      if (!ins || ins.error) continue;
      for (const i of ins) {
        if (i.opcode !== 21) continue;
        if (!map.has(fid)) map.set(fid, []);
        map.get(fid).push({ offset: i.offset, chunk: i.operands[0] & 0xff });
      }
    }
    PARKS_CACHE.set(sceneId, map);
  }
  return PARKS_CACHE.get(sceneId);
}
/** func -> [{offset, ids}] op64/65 select popups offered, from the BYTES
 *  (n = 3 for op64, 2 for op65; trailing ids are the select-switch menu). */
const POPUPS_CACHE = new Map();
function popupsOf(sceneId) {
  if (!POPUPS_CACHE.has(sceneId)) {
    const map = new Map();
    for (const [fid, ins] of SCENE_FN.get(sceneId) ?? []) {
      if (!ins || ins.error) continue;
      for (const i of ins) {
        if (i.opcode !== 64 && i.opcode !== 65) continue;
        const n = i.opcode === 64 ? 3 : 2;
        const ids = Array.from(i.operands ?? []).slice(2 + n);
        if (!ids.length) continue;
        if (!map.has(fid)) map.set(fid, []);
        map.get(fid).push({ offset: i.offset, ids });
      }
    }
    POPUPS_CACHE.set(sceneId, map);
  }
  return POPUPS_CACHE.get(sceneId);
}
/** func -> [selectId] bits cleared by op76 with value != 1, from the BYTES. */
const CLEARS_CACHE = new Map();
function clearsOf(sceneId) {
  if (!CLEARS_CACHE.has(sceneId)) {
    const map = new Map();
    for (const [fid, ins] of SCENE_FN.get(sceneId) ?? []) {
      if (!ins || ins.error) continue;
      for (const i of ins) {
        if (i.opcode !== 76 || toS8(i.operands[1]) === 1) continue;
        if (!map.has(fid)) map.set(fid, []);
        if (!map.get(fid).includes(i.operands[0])) map.get(fid).push(i.operands[0]);
      }
    }
    CLEARS_CACHE.set(sceneId, map);
  }
  return CLEARS_CACHE.get(sceneId);
}
/** Snapshot-checkable guards of every op21 chain into `funcChunk` within
 *  `sceneId` (extractor-identical: head preds + post-head preds minus the
 *  byte-proven self-supplied selects). Returns [{preds:[{code,operands}]}]. */
function chainGateRefs(sceneId, funcChunk) {
  const byChunk = new Map();
  for (const [fid, list] of refsOf(sceneId)) {
    for (const r of list) {
      if (!byChunk.has(r.condChunk)) byChunk.set(r.condChunk, []);
      byChunk.get(r.condChunk).push({ func: fid, offset: r.offset, preds: r.preds });
    }
  }
  const parks = parksOf(sceneId);
  const popups = popupsOf(sceneId);
  const clears = clearsOf(sceneId);
  const offeredBefore = (func, off) => (popups.get(func) ?? [])
    .filter((p) => p.offset < off)
    .flatMap((p) => p.ids);
  const fromChunk = (N, hopsLeft) => {
    const res = [];
    for (const r of byChunk.get(N) ?? []) {
      if (r.func === funcChunk) res.push({ hops: [], mids: [], inner: r });
      if (hopsLeft > 0) {
        for (const hop of parks.get(r.func) ?? []) {
          for (const sub of fromChunk(hop.chunk, hopsLeft - 1)) {
            res.push({
              hops: [{ func: r.func, op21Offset: hop.offset }, ...sub.hops],
              mids: [r, ...sub.mids],
              inner: sub.inner,
            });
          }
        }
      }
    }
    return res;
  };
  const out = [];
  const seen = new Set();
  for (const head of [...byChunk.values()].flat()) {
    for (const hop of parks.get(head.func) ?? []) {
      for (const sub of fromChunk(hop.chunk, MAX_OP21_HOPS - 1)) {
        const hops = [{ func: head.func, op21Offset: hop.offset }, ...sub.hops];
        const key = JSON.stringify([head.condChunk, head.func, hops.map((h) => h.func), sub.inner.condChunk, sub.inner.func, sub.inner.offset]);
        if (seen.has(key)) continue;
        seen.add(key);
        const offered = new Set();
        for (const [k, f] of [head.func, ...sub.mids.map((m) => m.func)].entries()) {
          for (const id of offeredBefore(f, hops[k].op21Offset)) offered.add(id);
        }
        const cleared = new Set([...[head.func, ...sub.mids.map((m) => m.func)].flatMap((f) => clears.get(f) ?? []), ...(clears.get(funcChunk) ?? [])]);
        const gated = [...sub.mids.flatMap((m) => m.preds), ...sub.inner.preds];
        const supplied = new Set(gated
          .filter((p) => p.code === 7 && offered.has(p.operands[0]) && cleared.has(p.operands[0]))
          .map((p) => p.operands[0]));
        out.push({
          preds: [
            ...head.preds,
            ...gated.filter((p) => !(p.code === 7 && supplied.has(p.operands[0]))),
          ].map((p) => ({ code: p.code, operands: p.operands })),
        });
      }
    }
  }
  return out;
}
function terminalGateOk(sceneId, funcChunk, banks) {
  const holds = (preds, bank) => preds.every((p) => guardHolds(
    { check: GUARD_SEMANTICS[p.code]?.check ?? null, operands: p.operands }, bank) !== false);
  if ((refsOf(sceneId).get(funcChunk) ?? []).some((r) => holds(r.preds, banks[0]) || holds(r.preds, banks[1]))) return true;
  return chainGateRefs(sceneId, funcChunk).some((c) => holds(c.preds, banks[0]) || holds(c.preds, banks[1]));
}

/**
 * PER-ENTER LOADER-HOP GATE (the terminalGateOk extension: EVERY `enter` in a
 * route, not just a terminal one, must justify itself).
 *
 * A loader `enter` (the legal `loadMap` facade) is legitimate iff ALL THREE
 * hold — evaluated per enter, in order, from the route's own frozen steps:
 *
 *  R1 WALK-FIRST: at least one in-engine op46 transition (a mapId change with
 *     no `enter` action) precedes the FIRST enter. A route that hops straight
 *     out of the opening ({0} demonstrated, nothing walked) is a teleport by
 *     construction: a loader hop is an exception to walking, and a route that
 *     never walks has no walking to except from.
 *  R2 NO-CHAIN: between any two enters there is at least one in-engine
 *     transition. Teleport landings do not extend the demonstrated component,
 *     so back-to-back hops collapse into one teleport chain, never a walk.
 *  R3 NO-SATISFIED-DOOR/EDGE: no scripted DOOR/SPRITE/EDGE hop (op46 @0x3f084
 *     attributed to a door-container / placed-sprite / cond-13 edge dispatch —
 *     the player-walkable verbs; raw `event`-via cond chunks are console verbs
 *     no cursor can click) from the DEMONSTRATED component reaches the enter
 *     target with its gate satisfied by the PRE-hop bank (the state the hop
 *     decision is taken in — post-hop entry effects must not license the hop
 *     that caused them). The demonstrated component is {0} plus every scene
 *     reached via an in-engine transition earlier in the route, plus the hop's
 *     own source scene (standing there with the gate satisfied is already a
 *     shortcut, however the route arrived). Gate variants are OR-ed across the
 *     cond chunks that reference each op46 func (the component reaches T if it
 *     reaches T through ANY door), byte-for-byte the refsOf/SCENE_FN model the
 *     beam audits against. Satisfiability uses guardHolds, the same convention
 *     as the nav-gate audit (check:null families count as met, `!== false`).
 *
 * Returns per-enter verdicts [{step, from, to, verdict:'LEGITIMATE'|
 * 'ILLEGITIMATE', reason}] — the reason STATES WHY the hop was allowed or
 * rejected (nearest static hops, gate values, transition counts). verifyRoute
 * rejects the whole route on the first ILLEGITIMATE enter.
 */
function walkHopGateVariants(fromScene, target) {
  // Static gate variants of every scripted door/sprite/edge hop fromScene ->
  // target: [{via, ev, preds:[{code,operands}]}]. Pure scenario bytes.
  const out = [];
  const edges = (NAVG.byScene.get(fromScene) ?? []).filter((e) => e.target === target
    && (e.via === 'door' || e.via === 'sprite' || e.via === 'edge'));
  if (!edges.length) return out;
  const evs = new Set(edges.map((e) => e.via === 'edge' ? null : e.ev));
  const vios = new Map(); // condChunk ev -> via ('door'|'sprite'); null key = edge hops
  for (const e of edges) vios.set(e.via === 'edge' ? null : e.ev, e.via);
  for (const [fid, refs] of refsOf(fromScene)) {
    const ins = SCENE_FN.get(fromScene)?.get(fid);
    if (!ins || ins.error) continue;
    if (!ins.some((i) => i.opcode === 46 && i.operands[0] === target)) continue;
    for (const r of refs) {
      if (!evs.has(r.condChunk) && !evs.has(null)) continue;
      out.push({
        via: vios.get(r.condChunk) ?? vios.get(null) ?? edges[0].via,
        ev: r.condChunk,
        func: fid,
        preds: r.preds.map((p) => ({ code: p.code, operands: p.operands })),
      });
    }
  }
  return out;
}
function enterHopVerdicts(seq, steps) {
  // steps: replayPath steps (step 0 = opening). Transitions mirror the
  // `transitions` metric: a bank.mapId change with no `enter` action.
  const verdicts = [];
  const isTrans = (k) => k > 0 && steps[k].bank.mapId !== steps[k - 1].bank.mapId
    && steps[k].action.enter === undefined;
  const transBefore = (k) => { let n = 0; for (let j = 1; j < k; j++) if (isTrans(j)) n += 1; return n; };
  const demonstratedBefore = (k) => {
    const set = new Set([0]);
    for (let j = 1; j < k; j++) if (isTrans(j)) set.add(steps[j].bank.mapId);
    return set;
  };
  const holds = (preds, bank) => preds.every((p) => guardHolds(
    { check: GUARD_SEMANTICS[p.code]?.check ?? null, operands: p.operands }, bank) !== false);
  const fmtPreds = (ps) => ps.map((p) => `${GUARD_SEMANTICS[p.code] ? `cond${p.code}` : `cond${p.code}`}(${p.operands})`).join('&') || 'ungated';
  let prevEnter = -1;
  for (let k = 1; k < steps.length; k++) {
    const a = steps[k].action;
    if (!a || a.enter === undefined) continue;
    const S = steps[k - 1].bank.mapId;
    const T = a.enter;
    const nPrev = transBefore(k);
    const comp = demonstratedBefore(k);
    comp.add(S);
    // Nearest static hops for the reason string (gate-blind, any via).
    const nearest = (NAVG.byScene.get(S) ?? []).filter((e) => e.target === T)
      .map((e) => `${e.via}${e.via === 'edge' ? `:slot${e.slot}` : `:ev${e.ev}`}`).join(',') || 'none';
    if (prevEnter === -1 && nPrev < 1) {
      verdicts.push({ step: k, from: S, to: T, verdict: 'ILLEGITIMATE', reason: `R1 walk-first violated: enter ${S}->${T} is the route's first locomotion with ${nPrev} prior in-engine transitions (teleport out of the opening)` });
      prevEnter = k;
      continue;
    }
    if (prevEnter !== -1) {
      let between = 0;
      for (let j = prevEnter + 1; j < k; j++) if (isTrans(j)) between += 1;
      if (between < 1) {
        verdicts.push({ step: k, from: S, to: T, verdict: 'ILLEGITIMATE', reason: `R2 no-chain violated: enters at steps ${prevEnter} and ${k} with ${between} in-engine transitions between (teleport chain)` });
        prevEnter = k;
        continue;
      }
    }
    const preBank = steps[k - 1].bank;
    const satisfied = [];
    for (const from of comp) {
      for (const v of walkHopGateVariants(from, T)) {
        if (holds(v.preds, preBank)) satisfied.push(`${from}-${v.via}${v.ev !== undefined && v.ev !== null ? v.ev : ''}/F${v.func}[${fmtPreds(v.preds)}]`);
      }
    }
    if (satisfied.length) {
      verdicts.push({ step: k, from: S, to: T, verdict: 'ILLEGITIMATE', reason: `R3 satisfied-door/edge violated: walkable component {${[...comp].sort((x, y) => x - y)}} reaches scene ${T} in the pre-hop bank via ${satisfied.join('; ')} (loader hop is a shortcut)` });
      prevEnter = k;
      continue;
    }
    const statics = [];
    for (const from of comp) {
      for (const e of (NAVG.byScene.get(from) ?? []).filter((e2) => e2.target === T)) statics.push(`${from}-${e.via}${e.ev !== undefined ? e.ev : ''}`);
    }
    verdicts.push({
      step: k, from: S, to: T, verdict: 'LEGITIMATE',
      reason: `walked ${nPrev} transition(s) before hopping; no satisfied-gate door/sprite/edge hop from component {${[...comp].sort((x, y) => x - y)}} reaches ${T} in the pre-hop bank (static hops from component: ${statics.join(',') || 'none'}; hop out of ${S}: ${nearest})`,
    });
    prevEnter = k;
  }
  return verdicts;
}

/**
 * G7 cond-6 determination: native `EventMgr_onConditions @0x3f1c0` case 6
 * (@0x3f360) compares the item-use ACTOR byte `_useData+3` (VM
 * `game.useDataChar`) against the operand, NOT any room/map id (the old
 * `curMapEq(rop2RoomId)` model was a GOT-anchor mislabel — see
 * spec-blocked/cond6-determination.md). The actor is settable by the player
 * via `CharSelMenu_KeyPressed @0x2ffdc → GameData_setUseChar @0x400c0`
 (roster = `getCountEnableChar @0x40a20` over `_switchPassCharIdx` written by
 * op22 @0x3ec30) and by `GameData_setHeroChar @0x400e0` (op16, tail
 * initUseChar). `charMenuOperands` lists, per scene, the actor ids its cond-6
 * gates demand — the `{charMenu:c}` beam actions worth offering there.
 */
const SCENE_CHAR6 = new Map(); // sceneId -> Set(u8 actor ids gated here)
for (const scene of w.scenario.byScene.values()) {
  const set = new Set();
  for (const refs of refsOf(scene.sceneId).values()) {
    for (const r of refs) for (const p of r.preds) if (p.code === 6 && p.operands[0] <= 8) set.add(p.operands[0]);
  }
  if (set.size) SCENE_CHAR6.set(scene.sceneId, set);
}

/**
 * G5 producers of a merged-only item/cursor type: the DI_3 recipe rows
 * (result0/result1) and the DI_4 disasm rows whose OUTPUTS contain it.
 * The recipes' inputs / disasm parents are the materials a legal route must
 * gather (their script writers name the prefix scenes).
 */
function producersOf(t) {
  const out = [];
  for (const r of RECIPES) {
    if (r.result0 === t || r.result1 === t) {
      const row = CATALOG.recipes.find((x) => x.id === r.id) ?? r;
      if (row.reachable === false) continue; // menu-dead (no mix byte lists it)
      out.push({ kind: 'merge', in0: row.in0, in1: row.in1 });
    }
  }
  for (const row of CATALOG.disasm.values()) {
    if ((row.outputs ?? []).includes(t)) out.push({ kind: 'disasm', parent: row.parentItem });
  }
  return out;
}

/**
 * G5 material leaf-sets for a merged-only cursor type t: every WAY to produce
 * t bottoms out in SCRIPT-GIVABLE materials (op31/op32 writers). Returns an
 * array of leaf sets (each a Set of raw item types a legal gather bank must
 * contain) — e.g. cursor 134 (orange reader) => {114,115,117} (all four chips
 * come from 101/F0 on scene entry). A route only needs to satisfy ONE set.
 * Bounded to a few products deep; cyclic/dead producers yield no leaf set.
 */
const LEAF_CACHE = new Map();
function materialLeavesOf(t) {
  if (!LEAF_CACHE.has(t)) LEAF_CACHE.set(t, materialLeafSets(t));
  return LEAF_CACHE.get(t);
}

function materialLeafSets(t, { cap = 12, depth = 0, seen = new Set() } = {}) {
  if (depth > 6 || seen.has(t)) return [];
  if ((WRITES.items.get(t) ?? []).length) return [new Set([t])]; // directly givable
  seen = new Set(seen); seen.add(t);
  const sets = [];
  for (const prod of producersOf(t)) {
    const mats = prod.kind === 'merge' ? [prod.in0, prod.in1] : [prod.parent];
    let combos = [new Set()];
    let overflow = false;
    for (const m of mats) {
      const sub = materialLeafSets(m, { cap, depth: depth + 1, seen });
      if (!sub.length) { combos = []; break; }
      const next = [];
      for (const base of combos) for (const add of sub) {
        const u = new Set(base); for (const x of add) u.add(x); next.push(u);
        if (next.length > cap) { overflow = true; break; }
      }
      combos = overflow ? combos : next;
      if (overflow) break;
    }
    sets.push(...combos);
    if (sets.length > cap) break;
  }
  return sets;
}

/**
 * Transitive static need closure for a death/unlock site: walk the gate
 * predicates, and for every unsatisfied value find its writer functions
 * (scripts, selects, item inserts, minigame verdicts) and recurse through
 * THEIR gates. Produces the sets the score ranks on + the prefix scenes the
 * action set must include. Depth-capped and memoized; pure static analysis.
 */
function collectNeeds(siteScene, siteFunc, maxHops = 8) {
  const needs = { site: siteScene, events: new Set(), cursors: new Set(), modes: new Set(), merged: new Set(), sels: new Set(), satus: new Set(), itemTypes: new Set(), mg: new Map(), prefixes: new Set(), doors: new Map() };
  // Cond chunks that dominate a NEEDED writer func: the exact door/object
  // dispatches a route must be able to fire (used to guide the hybrid beam's
  // action set instead of firing every chunk of every scene).
  const addDoors = (scene, f) => {
    const refs = refsOf(scene).get(f) ?? [];
    if (!refs.length) return;
    if (!needs.doors.has(scene)) needs.doors.set(scene, new Set());
    for (const r of refs) needs.doors.get(scene).add(r.condChunk);
  };
  addDoors(siteScene, siteFunc);
  const seen = new Set([`${siteScene}:${siteFunc}`]);
  const queue = [{ scene: siteScene, f: siteFunc, hops: 0 }];
  while (queue.length) {
    const { scene, f, hops } = queue.shift();
    if (hops >= maxHops) continue;
    for (const p of predsOf(scene, f)) {
      // Prefer writers inside the SITE scene; only when a value has no
      // site-scene writer at all does its external writer scene become a
      // legal cross-scene prefix (twin rooms otherwise explode the budget).
      const addWriter = (list) => {
        for (const wr of list ?? []) {
          const key2 = `${wr.scene}:${wr.f}`;
          if (!seen.has(key2)) { seen.add(key2); queue.push({ scene: wr.scene, f: wr.f, hops: hops + 1 }); }
          addDoors(wr.scene, wr.f);
        }
        const inSite = (list ?? []).some((wr) => wr.scene === siteScene);
        if (!inSite) for (const wr of list ?? []) needs.prefixes.add(wr.scene);
      };
      if (p.name === 'defaultSwTriple') {
        for (let k = 0; k < 6; k += 2) {
          const id = toS16(p.operands[k], p.operands[k + 1]);
          if (id >= 0) {
            needs.events.add(id);
            const mg = WRITES.mg.get(id);
            if (mg && !mg.some((x) => x.scene === siteScene)) { needs.mg.set(id, mg); addWriter(mg); } else addWriter(mg?.length ? mg : WRITES.events.get(id));
          }
        }
      } else if (p.name === 'cursorTypeEq') {
        // cond 1 (case 1 @0x3f290): the cursor MODE byte domain {0 inspect,
        // 1 item-use, 2 give} — corpus gate values are exactly {1} (an item
        // is armed; the WRONG item walks the refusal arm, so passing a cond-1
        // gate is an arm-state need, never an item-type need). The old code
        // conflated it with cond 11 and filed the gate value into the item
        // catalogue — meaningless once the alias is corrected.
        needs.modes.add(p.operands[0] & 0xff);
      } else if (p.name === 'useItemEq') {
        // cond 11 (case 11 @0x3f428) "the player is USING item N": the cursor
        // is armed AND useData[0]'s u8 low byte equals the operand — a raw
        // item-catalogue value (0..136). This is the real item-cursor need.
        const t = p.operands[0];
        needs.cursors.add(t);
        needs.itemTypes.add(t);
        addWriter(WRITES.items.get(t));
        // G5: an armed type with NO script writer is a merged/disassembled
        // code — pull its producers' materials into the closure so the
        // material scenes become legal prefixes (e.g. 134 <- r28(119+114),
        // 11 <- disasm r0(10); 27/28/114/115/117 are op31/op32-given).
        if (!(WRITES.items.get(t) ?? []).length) {
          needs.merged.add(t);
          const seenT = new Set([t]);
          let frontier = producersOf(t);
          for (let hop = 0; hop < 3 && frontier.length; hop += 1) {
            const next = [];
            for (const prod of frontier) {
              const mats = prod.kind === 'merge' ? [prod.in0, prod.in1] : [prod.parent];
              for (const m of mats) {
                if (!Number.isInteger(m) || seenT.has(m)) continue;
                seenT.add(m);
                needs.itemTypes.add(m);
                const wr = WRITES.items.get(m) ?? [];
                if (wr.length) { addWriter(wr); } else { next.push(...producersOf(m)); }
              }
            }
            frontier = next;
          }
        }
      } else if (p.name === 'selectSwitchEq') {
        needs.sels.add(p.operands[0]);
        addWriter(WRITES.sels.get(p.operands[0]));
      } else if (p.name === 'situSwitchEq') {
        needs.satus.add(p.operands[0]);
        addWriter(WRITES.satus.get(p.operands[0]));
      }
    }
  }
  return needs;
}


const TIMER_ENDINGS = new Set([3, 4, 6, 22, 27]); // TIME-GAMEOVER: the honest tail is {waitTimer:'expire'}
// Scenes whose scripts contain an ARMING op28 (EventMgr_setParam1 case 0x1C
// @0x3b124, minutes s8 > 0 -> GameFrame_TimerOn @0x43174): the chapter clock
// a TIME-GAMEOVER route must carry into its C13 expiry dispatch is armed
// exactly here (24/F0 arms 10 min, 31 arms 15/20, 109/115/126 arm 2/3). The
// list is pure static corpus analysis — it only guides WHERE the beam may
// loader-hop; every route is re-verified on the live VM.
const TIMER_ARM_SCENES = new Set();
for (const scene of w.scenario.byScene.values()) {
  for (const chunk of scene.functions.chunks) {
    const ins = SCENE_FN.get(scene.sceneId)?.get(chunk.id);
    if (!ins || ins.error) continue;
    if (ins.some((i) => i.opcode === 28 && i.operands[0] > 0 && i.operands[0] <= 0x7f)) { TIMER_ARM_SCENES.add(scene.sceneId); break; }
  }
}
const endingBitByte = (id) => id >> 3;
const endingBitBit = (id) => id & 7;

/** Compact oracle of the legal session state (banks are trimmed of trailing 0s). */
export function bankView(session) {
  const g = session.game;
  const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };
  return {
    mapId: session.mapId,
    room: session.rop2RoomId,
    wait: session.error ? 'blocked' : session.wait,
    events: trim(g.eventBytes), under: trim(g.underBytes), char: trim(g.charBytes),
    pass: trim(g.passCharBytes), listUp: trim(g.listUpCharBytes),
    keywords: trim(g.keywordBytes), select: trim(g.selectBytes), situ: trim(g.situBytes),
    inventory: [...g.itemSlots],
    heroChar: g.heroChar ?? 0,
    useDataChar: g.useDataChar ?? 0,
    roster: session.charMenuRoster ? session.charMenuRoster() : [],
    cursorType: g.cursorType,
    // The item-use cursor tuple `_useData` = {type, slot, char} (cond 11
    // useItemEq compares the u8 low byte of useData[0]; boot.js routeMix
    // picks the merge-held slot from useData[1] when the mode is 1).
    useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1, -1],
    bgImageId: g.bgImageId ?? null,
    clearCount: g.clearCount,
    profileEndings: [...session.profile.endings],
  };
}

/** Corrected-model predicate: the armed item cursor holds type t
 *  (`Cursor_getCursorType() === 1 && (t & 0xff) === (useData[0] & 0xff)`). */
const armedIs = (bank, t) => bank.cursorType === 1 && ((((bank.useData ?? [-1])[0]) & 0xff)) === (t & 0xff);
/** Inventory carries the raw-s8 type of a u8 cond-11 operand. */
const holdsType = (bank, t) => (bank.inventory ?? []).includes(toS8(t & 0xff));
/** Merge-candidate guidance needs the bank, not just the cursor byte. */
const mergeUse = (bank) => ({ cursorType: bank.cursorType ?? 0, useData: bank.useData ?? [-1, -1, -1] });

/** Fresh legal player: new game -> opening -> drained to first-room idle.
 *  The corrected engine reaches the prologue QUIZ SELECT on the opening drain
 *  (the native host answers selects with row 0, boot.js drainOpening), so the
 *  opening pick is part of the route's picks FIFO — the FIRST element, exactly
 *  like the frozen-route replayer (`_replay.mjs` drains the opening through
 *  `route.picks[0]`). `picksLeft` is the unanswered remainder handed to the
 *  caller so a seed's own selects keep their alignment. */
export function newPlayer(picks = [0]) {
  const session = newSession(w);
  session.loadMap(0);
  const p = { session, facade: [] };
  const pickQueue = [...picks];
  const r = drainFacade(p, pickQueue);
  if (r.blocked) throw new Error(`opening blocked: ${r.blocked}`);
  if (!r.idle) throw new Error(`opening is not idle: ${r.needsPick ? `unanswered select (${r.needsPick.options} options)` : r.needsMinigame ? 'unanswered minigame' : 'terminal'}`);
  p.picksLeft = pickQueue;
  return p;
}

/** Drain through the facade; `picks` is consumed FIFO for blocking waits:
 *  a NUMBER answers a select (respondSelect index) and `{mg:'success'|
 *  'failure'}` answers a minigame handoff (resolveMinigame outcome — the
 *  verdict sets the SUC/FAIL event bit, native MiniGame_ExitMiniGame @0x67ee8
 *  with byte-verified MINIGAME_SUC_SWITCH @0x8642c / FAIL @0x86438). */
export function drainFacade(p, picks = []) {
  const s = p.session;
  for (;;) {
    deriveDeadline('drainFacade');
    if (s.error) return { blocked: s.error.message };
    if (s.wait === 'dialogue') { s.advanceDialogue(); p.facade.push('advanceDialogue'); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); p.facade.push('dismissPopup'); continue; }
    if (s.wait === 'select') {
      if (picks.length === 0 || typeof picks[0] !== 'number') return { needsPick: { options: s.select.options.length, mapId: s.mapId } };
      const i = picks.shift();
      s.respondSelect(i);
      p.facade.push(`respondSelect(${i})`);
      continue;
    }
    if (s.wait === 'minigame') {
      const head = picks[0];
      if (head && typeof head === 'object' && (head.mg === 'success' || head.mg === 'failure')) {
        picks.shift();
        s.resolveMinigame({ id: s.pendingRequest.slot, outcome: head.mg });
        p.facade.push(`resolveMinigame(${head.mg})`);
        continue;
      }
      return { needsMinigame: { slot: s.pendingRequest.slot, mapId: s.mapId } };
    }
    // Staff-roll park: deterministic legal release (the replayer's resolveCredits
    // verb). Without it every gallery tail stalls the drain and the search can
    // never reach an op70 unlock.
    if (s.wait === 'credits') { s.resolveCredits(); p.facade.push('resolveCredits()'); continue; }
    if (s.wait === 'gameover') {
      const head = s.funcQueue[0];
      const ins = head && head.instructions[head.pc - 1];
      return { terminal: 'gameover', id: s.pendingRequest.id, mapId: s.mapId, funcId: head?.id ?? null, opOffset: ins?.offset ?? null };
    }
    if (s.wait === null && s.funcQueue.length === 0) return { idle: true };
    s.tick();
  }
}

/** Replay a frozen path from a fresh player; returns steps + terminal. */
export function replayPath(seq, picks) {
  let p;
  try { p = newPlayer(picks); } catch (e) { if (isDeriveTimeout(e)) throw e; return { blocked: `opening: ${e.message}` }; }
  const steps = [{ n: 0, action: { opening: true }, bank: bankView(p.session) }];
  const pickQueue = p.picksLeft ?? [];
  const clockPump = () => {
    const r = drainFacade(p, pickQueue);
    if (r.blocked) throw new Error(r.blocked);
  };
  for (const a of seq) {
    const before = bankView(p.session);
    let act = a;
    try {
      if (a.enter !== undefined) { p.facade.push(`loadMap(${a.enter})`); p.session.loadMap(a.enter); }
      else if (a.use !== undefined) { p.facade.push(`selectUseSlot(${a.use})`); p.session.selectUseSlot(a.use); }
      else if (a.door !== undefined) {
        const hot = liveHotspotIds(p.session);
        // Door verbs are recorded as {door} ONLY where the room can actually
        // hit-test the id (live door/zone/sprite hotspot = the
        // OnEventMsgOkKey @0x3f9e8 latch). Anything else is the raw native
        // EventMgr_checkAndDoEvent console verb - inspect(N) is LITERALLY
        // dispatchEvent(2, N), the identical VM call - and the frozen step
        // says so ({dispatch:N, trigger:2}): the verb endings-meta already
        // documents for rescan-dispatched script chunks ("no door/sprite
        // record - dispatched by the zone/select/handler path"). The five
        // TIME-GAMEOVER endings additionally forbid this verb class for the
        // expiry chunk at their site scene (verifyRoute), so chunk 13 can
        // kill them ONLY through the {waitTimer:'expire'} clock step.
        if (a.door === ROP2_PACK.timer.expiryChunk) {
          // boot.js's PLAN BAN on {door:13} is scene-blind (the expiry chunk
          // is GameFrame_drawTimer's, never a cursor OK-key click), so EVERY
          // chunk-13 beat is recorded as the native checkAndDoEvent(2, 13)
          // console verb (the exact call inspect makes) to keep every plan
          // submittable. TIME-GAMEOVER death at a site scene is out of reach
          // for this verb there (verifyRoute bans it; only the {waitTimer:
          // 'expire'} clock step kills them, with the bit-44 consequence).
          act = { do: a.door, t: 2 };
          p.facade.push(`checkAndDoEvent(2,${a.door})`);
          p.session.dispatchEvent(2, a.door);
        } else if (hot.has(a.door)) { p.facade.push(`inspect(${a.door})`); p.session.inspect(a.door); }
        else {
          act = { do: a.door, t: 2 };
          p.facade.push(`checkAndDoEvent(2,${a.door})`);
          p.session.dispatchEvent(2, a.door);
        }
      }
      else if (a.edge !== undefined) { p.facade.push(`moveEdge(${a.edge})`); p.session.moveEdge(a.edge); }
      else if (a.mix !== undefined) { p.facade.push(`combineSlots(${a.mix.slots})`); p.session.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe); }
      else if (a.disasm !== undefined) { p.facade.push(`disassembleSlot(${a.disasm.slot})`); p.session.disassembleSlot(a.disasm.slot, a.disasm.row); }
      else if (a.charMenu !== undefined) { p.facade.push(`charMenuSelect(${a.charMenu})`); p.session.charMenuSelect(a.charMenu); }
      else if (a.waitTimer !== undefined) {
        if (a.waitTimer !== 'expire') return { blocked: `waitTimer only supports 'expire', got ${JSON.stringify(a.waitTimer)}` };
        p.facade.push('advanceGameClock->expiry');
        assertTimerExpiryStep(p.session, clockPump);
      }
      else { p.facade.push(`dispatchEvent(${a.t ?? 1},${a.do})`); p.session.dispatchEvent(a.t ?? 1, a.do); }
    } catch (e) { if (isDeriveTimeout(e)) throw e; return { blocked: `${JSON.stringify(a)}: ${e.message}` }; }
    let r;
    try { r = drainFacade(p, pickQueue); } catch (e) { if (isDeriveTimeout(e)) throw e; return { blocked: `${JSON.stringify(a)}: ${e.message}` }; }
    if (r.blocked) return { blocked: `${JSON.stringify(a)}: ${r.blocked}` };
    if (r.needsPick) return { needsPick: r.needsPick };
    if (r.needsMinigame) return { needsMinigame: r.needsMinigame };
    steps.push({ action: act, bank: bankView(p.session), beforeMap: before.mapId });
    if (r.terminal) return { ...r, steps };
  }
  return { idle: true, steps };
}

/**
 * Best-first route mining. Nodes are ranked by how many of the site's
 * TRANSITIVE gate values (events, select/situ bits, item/cursor types —
 * collectNeeds) the bank already satisfies; on a flat score it degrades to
 * FIFO BFS over [enter(site), dispatch(each chunk incl. C0), equip(each
 * occupied slot)] — all legal facades; chunk 0 is a legal checkAndDoEvent
 * re-scan (the 41/F36 death sits in C0 behind the minigame FAIL bit).
 * Cross-scene prefixes are admitted only when the closure names the scene
 * (its scripts write a needed value) — keeping the branching honest.
 */
const RECIPES = loadRecipes();
const CATALOG = loadContentCatalog();
const MERGED_TYPES = new Set(RECIPES.map((r) => r.result0).filter((t) => Number.isInteger(t) && t >= 0));
for (const row of CATALOG.disasm.values()) {
  for (const o of row.outputs ?? []) if (Number.isInteger(o) && o >= 0) MERGED_TYPES.add(o);
}
const NAVG = navGraph(w);
const DIST_CACHE = new Map();
function distTo(sceneId) {
  if (!DIST_CACHE.has(sceneId)) DIST_CACHE.set(sceneId, distanceToScene(NAVG, sceneId));
  return DIST_CACHE.get(sceneId);
}

/**
 * G1: the PLAYER action set of the scene the bank is standing in —
 * {door:n} cursor OK-key dispatch of a condition chunk the cursor can ACTUALLY
 * reach in THIS scene: `n` must be a LIVE hotspot id (door container / enabled
 * event zone / placed sprite — the `Cursor_checkObject @0x306fc` latch ->
 * `OnEventMsgOkKey @0x3f9e8`, trigger 2). The old candidate set was EVERY
 * declared cond chunk (`inspect(n)` hit-tests nothing), which is exactly the
 * door loophole the gate job audits away: a non-hotspot door verb never
 * survives the audit, so the beam must not plan one either. {edge:k}
 * map-edge walk (`moveEdge` -> `canMoveMap @0x398e8` gate, `_idxEdgeMap`
 * table from cond-13 `setEdgeMap @0x3f484` — NATIVE DIRECTION CODE,
 * moveEdge = dir+1), {use:slot} equip and {mix} combine (`combineSlots`,
 * QuickMenu merge @0x6f6f0 -> `Cursor_setItemCursor @0x30280`). Scene changes
 * come only from the VM's op46 `_mapToLoad` store (@0x3f084) — never a
 * loader-frame `enter`. `session` (the live node state) supplies the hotspot
 * verdict; without it door candidates are NOT offered (fail-closed).
 * G7-honest timer endings: {waitTimer:'expire'} stands in when the chapter
 * clock is ARMED (op28 ran) — the beam reaches C13 only through the native
 * expiry (bit 44 + TimerOff + trigger 255), never a door/dispatch of 13.
 */
function navActionsFor(mapId, bank, needs = null, session = null, timerEnding = false) {
  const scene = w.scenario.byScene.get(mapId);
  if (!scene) return [];
  const out = [];
  const aff = sceneAffordances(scene);
  // G5 guidance (hybrid path only): away from the site, only dispatch the
  // cond chunks whose function the need-closure proved WRITES a needed value;
  // at the site every chunk stays legal (the precise equip->dispatch chain
  // lives there). The strict full-nav beam (needs.guide unset) keeps ALL
  // HOTSPOT-REACHABLE doors — pure transition (op46) doors must never be
  // pruned (a transition door that is not a hotspot is not a door at all).
  const gate = needs && needs.guide && mapId !== needs.site ? needs.doors.get(mapId) : null;
  const hot = session ? liveHotspotIds(session) : null;
  for (const c of aff.chunks) {
    if (gate && !gate.has(c)) continue;
    // TIME-GAMEOVER at its site scene: chunk 13 is off-limits for every verb
    // EXCEPT the clock step (verifyRoute enforces; the beam never wastes an
    // expansion on the dispatch facade there).
    if (timerEnding && c === ROP2_PACK.timer.expiryChunk && mapId === needs?.site) continue;
    if (!hot) continue; // fail-closed: no live session, no dispatch verbs
    if (hot.has(c)) out.push({ door: c });
    else out.push({ do: c, t: ROP2_PACK.triggers.ok }); // the checkAndDoEvent console verb (what a non-hotspot chunk truly is)
  }
  const slotsSeen = new Set();
  for (const [slot] of aff.edges) if (!slotsSeen.has(slot)) { slotsSeen.add(slot); out.push({ edge: slot }); }
  const inv = bank.inventory ?? [];
  for (let sl = 0; sl < inv.length; sl++) out.push({ use: sl });
  out.push(...mergeDisasmActions(CATALOG, inv, mergeUse(bank)));
  // G7 cond-6: the item-use ACTOR is a player-settable run state (char menu
  // `setUseChar @0x400c0`, roster from op22 pass bank). Offer an actor switch
  // for every cond-6 id THIS scene gates on (the only ones that can matter).
  for (const c of SCENE_CHAR6.get(mapId) ?? []) out.push({ charMenu: c });
  // Honest timer-expiry step: only while the VM's OWN clock is armed.
  if (session && timerEnding && session.game.timer2?.limitMs > 0) {
    out.push({ waitTimer: 'expire' });
  }
  return out;
}

/**
 * G5 HYBRID BEAM: new game -> REAL door/edge/mix/disasm navigation; the beam
 * MAY still take loader `enter` hops (the legal `loadMap` facade) when no
 * scripted connection reaches the site, but every enter is charged:
 *   rank: (enter hops, seq length, -score) — fewest facade hops wins, then
 *   shortest, then richest bank; `budget` = expansions per class.
 * The full-nav pass (zero enters) runs FIRST with the given budget; a 1-enter
 * (then 2-enter) pass only runs when the strict beam fails, so the G1
 * zero-enter contract is never downgraded silently — `facadeHops` records it.
 * G1 INCREMENTAL NAV BEAM core (fork a live session per player action, clone
 * = one per expansion; selects/minigames branch into option-forks that append
 * to `picks` in visit order, so the frozen replay reproduces the exact walk):
 * every frontier node is an IDLE run state; a map change without an enter
 * step must carry the in-engine op46 transition effect.
 */
/**
 * The CORRECTED scene-0 prologue (tests/rop2-nav.test.js, the authority):
 * opening quiz select -> search 1 coin / 2 small key -> ARM THE COIN through
 * the native menu (`selectUseSlot`, the step the pre-fix seeds lacked — cond
 * 13 is `useItemEq(0)`, which needs `cursorType===1` AND `useData[0]===0`) ->
 * the gumball (door 13) consumes it -> owner select -> op21[17] hands over the
 * box -> merge small key + box -> copper key 3. Every gather seed is prefixed
 * with it so the material chain is legal play from new game (the loader enter
 * into the material scene is then a genuine mid-route hop). Picks:
 * [opening-quiz 0, C15-branch 1, owner-select 1].
 */
const PROLOGUE_SEQ = [
  { door: 1 }, { door: 2 }, { use: 0 }, { door: 13 }, { door: 14 },
  { mix: { slots: [0, 1], recipe: { ...RECIPES.find((r) => r.id === 0), heldMix: [0, -1, -1] } } },
];
const PROLOGUE_PICKS = [0, 1, 1];

/**
 * G5 gather seeds (spec-blocked measured material chains; only a HINT for
 * where a beam starts — every step is replayed on the live VM and re-verified):
 *  16: four chips granted by 101/F0 on entry.
 *  19: scene 89's mg-9 launcher C3 + givers F12/F20/F17 hand over 104/103/102.
 *   9: relative to the cached scene-23 walk (resolveSeed expands it, and that
 *      walk already carries the prologue). 23/F23 hands the driver item 36
 *      UNGATED via 23/C17 and the corridor scene-6 op22[7] latch persists
 *      (roster 7); the chapter rim (23->24 needs event 101 + cursor 30) has no
 *      door, so the ONE documented loader hop goes straight into the site.
 *   8: the off-site material gather the site-bonus beam otherwise prunes
 *      (the true tail leaves the site to fetch 46/47/48 and dies at depth 4
 *      of 24 against greedy re-enter nodes — measured, not theorized).
 *      enter 45 -> C7 dispatch (2,1) rides 45->40 -> doors 9/10/12 grant
 *      46/47/48; the beam finds the at-site kill chain itself from there.
 *
 * Walk-first shape (R1): the 16/19 fragments ride the cached scene-23 walk
 * (extendsWalk, prologue carried by the base — never repeated) so the seed's
 * loader hop into the material scene is preceded by ~100 in-engine
 * transitions. The old fragments opened prologue -> enter-material with zero
 * prior transitions, which the per-enter gate vetoes as teleport-first (R1)
 * no matter what the tail finds afterwards — the recorded enterGateRejects
 * for both are exactly that shape, both carrying otherwise-complete solutions
 * (16: the full r20->r29 ladder; 19: mg-success + r16 + site verbs). Guidance
 * only: every step replays on the live VM and verifyRoute re-audits R1/R2/R3.
 */
const GATHER_SEEDS = {
  16: { extendsWalk: true, fromScene: 23, seq: [{ enter: 101 }], picks: [] },
  19: { extendsWalk: true, fromScene: 23, seq: [{ enter: 89 }, { do: 3 }, { do: 8 }, { do: 15 }, { do: 13 }], picks: [{ mg: 'success' }] },
  9: { extendsWalk: true, fromScene: 23, seq: [{ door: 17 }], picks: [] },
  8: { extendsWalk: true, fromScene: 23, seq: [{ enter: 45 }, { do: 1, t: 2 }, { door: 9 }, { door: 10 }, { door: 12 }], picks: [] },
};

/** The self-contained (seq, picks) a gather seed stands for: a plain seed as
 *  written, or an `extendsWalk` seed expanded over its cached base walk
 *  (`fromScene`) so every pass — not just PASS A0 — starts from a legal
 *  new-game state instead of replaying a bare fragment from the opening. */
let SEED_WALK_CACHE = null;
function resolveSeed(endingId) {
  const seed = GATHER_SEEDS[endingId];
  if (!seed) return null;
  if (!seed.extendsWalk) return { seq: seed.seq, picks: seed.picks ?? [] };
  if (SEED_WALK_CACHE === null) {
    try { SEED_WALK_CACHE = JSON.parse(fs.readFileSync(WALK_CACHE_FILE, 'utf8')); } catch { SEED_WALK_CACHE = { ok: {} }; }
  }
  const base = SEED_WALK_CACHE?.ok?.[String(seed.fromScene ?? 3)];
  if (!base) return null;
  return { seq: [...(base.seq ?? []), ...(seed.seq ?? [])], picks: [...(base.picks ?? []), ...(seed.picks ?? [])] };
}

/** Replay a prefix through the facade and return the live player (session). */
export function playerAt(seq, picks) {
  let p;
  try { p = newPlayer(picks); } catch { return null; }
  const pickQueue = p.picksLeft ?? [];
  const clockPump = () => {
    const r = drainFacade(p, pickQueue);
    if (r.blocked) throw new Error(r.blocked);
  };
  for (const a of seq) {
    try {
      if (a.enter !== undefined) { p.facade.push(`loadMap(${a.enter})`); p.session.loadMap(a.enter); }
      else if (a.use !== undefined) p.session.selectUseSlot(a.use);
      else if (a.door !== undefined) {
        // Same rule as replayPath: hotspot door verbs are cursor clicks,
        // non-hotspot cond chunks replay as the raw checkAndDoEvent(2, N)
        // console verb they are.
        const hot = liveHotspotIds(p.session);
        if (hot.has(a.door)) p.session.inspect(a.door);
        else p.session.dispatchEvent(2, a.door);
      }
      else if (a.edge !== undefined) p.session.moveEdge(a.edge);
      else if (a.mix !== undefined) p.session.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
      else if (a.disasm !== undefined) p.session.disassembleSlot(a.disasm.slot, a.disasm.row);
      else if (a.charMenu !== undefined) p.session.charMenuSelect(a.charMenu);
      else if (a.waitTimer !== undefined) {
        if (a.waitTimer !== 'expire') return null;
        assertTimerExpiryStep(p.session, clockPump);
      }
      else p.session.dispatchEvent(a.t ?? 1, a.do);
    } catch { return null; }
    const r = drainFacade(p, pickQueue);
    if (!r.idle) return null;
  }
  p.picksLeft = pickQueue; // G6 fast-QA: the picks a prefix replay left unconsumed
  return p;
}

function hybridBeam(endingId, site, needs, { width = 48, maxDepth = 18, drainBudget = 90000, allowEnter = false, maxEnters = 0, seed = null, reach = false, holdScene = null, requireBank = null } = {}) {
  if (allowEnter) needs.guide = true;
  const timerEnding = TIMER_ENDINGS.has(endingId);
  const dist = distTo(site.scene);
  // SITE-RELEVANT items only: the needed cursor types + the raw material
  // leaf-sets that produce them via legal merges/disasm. Alternate-branch
  // closure noise (133's dead recipe 27, the 118..125 spare-reader chips)
  // must not let a hoarding node outrank actually reaching the site.
  const wanted = new Set(needs.cursors);
  for (const t of needs.merged) {
    for (const leaf of materialLeafSets(t)) for (const m of leaf) wanted.add(m);
  }
  // A merged-cursor site needs a PRECISE equip->dispatch->merge chain; event
  // bit / inventory richness is noise that lets a wrong branch outrank it, so
  // the hoard gradient is dropped and only the closure + site + carry-progress
  // matter. `carryTarget` = needed types the SITE cannot itself grant/merge.
  const mergedChain = needs.merged.size > 0;
  const carryTarget = [...wanted].filter((t) => {
    const siteGives = (WRITES.items.get(t) ?? []).some((x) => x.scene === site.scene)
      || materialLeavesOf(t).some((set) => [...set].every((m) => (WRITES.items.get(m) ?? []).some((x) => x.scene === site.scene)));
    return !siteGives && !(needs.merged.has(t) && !materialLeavesOf(t).length);
  });
  const idByte = (id) => id >> 3;
  const score = (bank) => {
    let s = 0;
    if (reach) {
      // WALK scoring: getting to the segment scene is the whole game. The
      // item/cursor hoard gradients are OFF (re-enterable giver rooms let a
      // duplicate-hoarder outrank actual walking — measured on 4->6) and the
      // gate bits are capped so a maze's many small bits never dominate the
      // distance gradient.
      if (bank.mapId === site.scene) s += 6;
      else if (dist.has(bank.mapId)) s += Math.max(0, 3.2 - 0.8 * (dist.get(bank.mapId) - 1));
      let bits = 0;
      for (const e of needs.events) if (((bank.events[idByte(e)] ?? 0) >> (e & 7) & 1) === 1) bits += 1;
      for (const q of needs.sels) if (((bank.select[idByte(q)] ?? 0) >> (q & 7) & 1) === 1) bits += 1;
      for (const q of needs.satus) if (((bank.situ[idByte(q)] ?? 0) >> (q & 7) & 1) === 1) bits += 1;
      s += 0.12 * Math.min(bits, 10);
      // G7 cond-6: an actor the segment's target scene gates on must be
      // ROSTER-ENABLED (op22 pass bank) before the walk can cross — carry a
      // gradient for it (this is what makes the beam answer the prologue
      // quiz the way that unlocks CharSelMenu rows). Both the current
      // holdScene's doors and the target scene's doors read `_useData+3`.
      for (const c of SCENE_CHAR6.get(site.scene) ?? []) if ((bank.roster ?? []).includes(c)) s += 0.5;
      if (holdScene !== null && holdScene !== site.scene) {
        for (const c of SCENE_CHAR6.get(holdScene) ?? []) if ((bank.roster ?? []).includes(c)) s += 0.5;
      }
      // Re-dispatched search chunks RE-GRANT items (scene 4 measured: 15
      // duplicate 15/17/18 chips). Duplicates and raw hoard size must
      // strictly hurt, or every fresh-grant bank outranks the door chain.
      const invR = bank.inventory ?? [];
      s -= 0.6 * (invR.length - new Set(invR).size) - 0.01 * invR.length;
      return s;
    }
    if (mergedChain) {
      const invM = bank.inventory ?? [];
      for (const t of carryTarget) if (holdsType(bank, t) || armedIs(bank, t)) s += 1.5;
      for (const t of needs.cursors) if (armedIs(bank, t)) s += 2;
      for (const m of needs.modes ?? []) if (bank.cursorType === m) s += 0.4;
      for (const e of needs.events) if (((bank.events[idByte(e)] ?? 0) >> (e & 7) & 1) === 1) s += 1;
      for (const q of needs.sels) if (((bank.select[idByte(q)] ?? 0) >> (q & 7) & 1) === 1) s += 1;
      for (const t of needs.merged) {
        const leaves = materialLeavesOf(t);
        if (leaves.some((set) => [...set].every((m) => holdsType(bank, m) || invM.includes(m)))) s += 2;
      }
      if (bank.mapId === site.scene) s += 4;
      else if (dist.has(bank.mapId)) s += Math.max(0, 1.6 - 0.25 * (dist.get(bank.mapId) - 1));
      return s;
    }
    for (const e of needs.events) if (((bank.events[idByte(e)] ?? 0) >> (e & 7) & 1) === 1) s += 1;
    for (const q of needs.sels) if (((bank.select[idByte(q)] ?? 0) >> (q & 7) & 1) === 1) s += 1;
    for (const q of needs.satus) if (((bank.situ[idByte(q)] ?? 0) >> (q & 7) & 1) === 1) s += 1;
    for (const t of needs.cursors) if (armedIs(bank, t)) s += 1;
    for (const m of needs.modes ?? []) if (bank.cursorType === m) s += 0.4;
    for (const t of wanted) if (holdsType(bank, t)) s += 1;
        if (bank.mapId === site.scene) s += 3;
    else if (dist.has(bank.mapId)) s += Math.max(0, 1.4 - 0.25 * (dist.get(bank.mapId) - 1));
    const inv = bank.inventory ?? [];
    s += 0.02 * Math.min(inv.length, 3);
    for (const t of inv) if (MERGED_TYPES.has(t)) s += 0.05;
    let bits = 0;
    for (const b of bank.events ?? []) bits += ((b & 0xff) >>> 0).toString(2).split('1').length - 1;
    s += 0.05 * Math.min(bits, 16);
    if (bank.cursorType !== 0) s += 0.05;
    return s;
  };
  const actions = (node) => {
    const base = navActionsFor(node.bank.mapId, node.bank, needs, node.s, timerEnding);
    if (!allowEnter) return base;
    // With a gather seed, the material prefix is DONE — the only loader hop
    // left is INTO the site. Offering other prefix scenes lets the beam
    // spend its enter budget on alternate-branch giver rooms (e.g. 92's
    // spare chips 123/125) and lock itself out of reaching the site.
    // G7: ROP2_A0_WIDE_POOL re-widens the pool to the named prefixes even
    // with a walk seed (used for the targeted ending-9 pass: driver 36 lives
    // only in the 23/35/36/38 chapter, which the walked component has no
    // door link to; the enter-hops ladder still charges + ranks enters).
    const pool = (seed && !process.env.ROP2_A0_WIDE_POOL) ? [site.scene] : [site.scene, ...needs.prefixes];
    // HONEST TIMER: a TIME-GAMEOVER site that does not arm the chapter clock
    // itself (scenes 16/17/27/94 carry no op28) must pass through an ARMING
    // scene (op28 minutes>0: 24/31/109/115/126) — the native carry semantics
    // (`GameFrame loadWhat=4`: TimerInit + loadTimer(remaining)) then bring
    // the countdown into the site, where {waitTimer:'expire'} finishes it.
    // The loader hop into an arming scene is a documented facade (charged by
    // `enters`); the arm scenes are pure static corpus facts, never a
    // fabricated gate.
    if (timerEnding) pool.push(...TIMER_ARM_SCENES);
    const enterPool = [...new Set(pool)].filter((p) => p !== node.bank.mapId);
    return [
      ...base,
      ...enterPool.map((p) => ({ enter: p })),
    ];
  };
  const isGallery = site.op === 70;
  const drainTo = (s) => {
    let steps = 0;
    for (;;) {
      deriveDeadline('beam-drain');
      if (steps++ > 9000) return { status: 'stall' };
      if (s.error) return { status: 'blocked' };
      if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
      if (s.wait === 'popup') { s.dismissPopup(); continue; }
      if (s.wait === 'select') return { status: 'select', options: s.select.options.length };
      if (s.wait === 'minigame') return { status: 'minigame', slot: s.pendingRequest.slot };
      if (s.wait === 'gameover') return { status: 'gameover' };
      // Staff-roll park: deterministic legal release (see drainFacade).
      if (s.wait === 'credits') { s.resolveCredits(); continue; }
      if (s.wait === null && s.funcQueue.length === 0) return { status: 'idle' };
      s.tick();
    }
  };
  const goInfo = (s) => {
    const head = s.funcQueue[0];
    const ins = head && head.instructions[head.pc - 1];
    return { id: s.pendingRequest?.id, mapId: s.mapId, funcId: head?.id ?? null, opOffset: ins?.offset ?? null };
  };
  let drains = 0;
  const settle = (s0, seq0, picks0, enters0, out, lastAction = null) => {
    const startMap = s0.mapId;
    const stack = [{ s: s0, seq: seq0, picks: picks0, enters: enters0, retry: 0 }];
    let guard = 0;
    while (stack.length && guard++ < 96) {
      const cur = stack.pop();
      drains += 1;
      const r = drainTo(cur.s);
      if (r.status === 'gameover') {
        const info = goInfo(cur.s);
        if (info.id === endingId && info.mapId === site.scene && info.funcId === site.funcChunk && info.opOffset === site.byteOffset) {
          out.hits.push({ seq: cur.seq, picks: cur.picks, enters: cur.enters, terminal: info });
        }
        continue;
      }
      if (r.status === 'select') {
        for (let i = 0; i < r.options; i++) {
          try {
            const c = cloneSession(cur.s);
            c.respondSelect(i);
            stack.push({ s: c, seq: cur.seq, picks: [...cur.picks, i], enters: cur.enters, retry: cur.retry });
          } catch { /* fork cost */ }
        }
        continue;
      }
      if (r.status === 'minigame') {
        for (const o of ['success', 'failure']) {
          try {
            const c = cloneSession(cur.s);
            c.resolveMinigame({ id: r.slot, outcome: o });
            stack.push({ s: c, seq: cur.seq, picks: [...cur.picks, { mg: o }], enters: cur.enters, retry: cur.retry });
          } catch { /* fork cost */ }
        }
        continue;
      }
      if (r.status !== 'idle') continue;
      if (reach) {
        // PASS A0 walk segment: standing in the target scene at room idle IS
        // the goal (the site beam continues from this arrival). G7:
        // `requireBank` (anchor beats) additionally demands the arrival bank
        // carry a latch (e.g. the hub's bit-28 quiz answer) before the
        // segment counts as arrived.
        if (cur.s.mapId === site.scene && (!requireBank || requireBank(bankView(cur.s)))) {
          out.hits.push({ seq: cur.seq, picks: cur.picks, enters: cur.enters, terminal: { reached: true, mapId: cur.s.mapId } });
          continue;
        }
        // Scene-LOCKED hop: a wander into any other scene is not progress on
        // THIS edge (the static path already lists the intermediate scenes as
        // separate waypoints) — prune so the frontier is only the current
        // room's unlock chain, never the 153-scene graph. G7: `holdScene` may
        // be a Set of allowed scenes (entry-transit hops: a door into a scene
        // whose ENTRY chunk auto-walks further can only be measured as
        // cur -> {transit room} -> landing).
        if (holdScene !== null) {
          const locked = holdScene instanceof Set ? !holdScene.has(cur.s.mapId) : cur.s.mapId !== holdScene;
          if (locked) continue;
        }
      } else {
        if (holdScene !== null) {
          const locked = holdScene instanceof Set ? !holdScene.has(cur.s.mapId) : cur.s.mapId !== holdScene;
          if (locked) continue;
        }
        if (isGallery) {
          const bankG = bankView(cur.s);
          if (((bankG.profileEndings[endingId >> 3] >>> (endingId & 7)) & 1) === 1) {
            out.hits.push({ seq: cur.seq, picks: cur.picks, enters: cur.enters, terminal: { unlock: true, mapId: bankG.mapId } });
            continue;
          }
        }
      }
      const bank = bankView(cur.s);
      const key = reach
        // WALK dedup: unique-item key, so the re-granting search chunks'
        // duplicate permutations collapse into one node (the best-ranked)
        // instead of flooding the beam width.
        ? JSON.stringify({ ...bank, inventory: [...new Set(bank.inventory ?? [])].sort((a, b) => a - b) })
        : JSON.stringify(bank);
      // TIMER guidance: a node that carries an ARMED chapter clock is the
      // only one that can ever finish a TIME-GAMEOVER honestly (the expiry
      // consequence — bit 44 — cannot be faked), so the beam prefers it.
      const armBonus = timerEnding && cur.s.game.timer2?.limitMs > 0 ? 1.5 : 0;
      out.idles.push({ s: cur.s, seq: cur.seq, picks: cur.picks, enters: cur.enters, bank, key, sc: score(bank) + armBonus });
      // A player standing at a door CLICKS AGAIN after the unlock beat:
      // extend the same affordance in-place so the armed->walked chain
      // survives one beam depth.
      if (lastAction && lastAction.door !== undefined && cur.s.mapId === startMap && (cur.retry ?? 0) < 3) {
        try {
          const c2 = cloneSession(cur.s);
          c2.inspect(lastAction.door);
          stack.push({ s: c2, seq: [...cur.seq, lastAction], picks: cur.picks, enters: cur.enters, retry: (cur.retry ?? 0) + 1 });
        } catch { /* busy/gated */ }
      }
    }
  };
  let frontier;
  {
    if (seed) {
      const p = playerAt(seed.seq, seed.picks);
      if (!p) return { fail: 'seed replay failed' };
      const bank = bankView(p.session);
      const enters = seed.seq.filter((a) => a.enter !== undefined).length;
      if (enters > maxEnters) return { fail: `seed uses ${enters} enters > maxEnters ${maxEnters}` };
      frontier = [{ s: p.session, seq: seed.seq, picks: seed.picks, enters, bank, key: JSON.stringify(bank), sc: score(bank) }];
    } else {
      const p = newPlayer();
      const bank = bankView(p.session);
      // The opening quiz answer is the implicit first pick of every route
      // (frozen-route replays answer it from `picks[0]`); record it so the
      // derived plan stays aligned with the frozen-route contract.
      frontier = [{ s: p.session, seq: [], picks: [0], enters: 0, bank, key: JSON.stringify(bank), sc: score(bank) }];
    }
  }
  const seen = new Map([[frontier[0].key, 1e9]]);
  for (let depth = 0; depth < maxDepth && frontier.length; depth++) {
    const next = { hits: [], idles: [] };
    for (const node of frontier) {
      if (drains > drainBudget) return { fail: `beam budget (drains=${drains}, depth=${depth})` };
      deriveDeadline('hybridBeam');
      for (const a of actions(node)) {
        let c;
        try {
          c = cloneSession(node.s);
          c.effects = [];
          if (a.door !== undefined) {
            if (!liveHotspotIds(c).has(a.door)) continue; // door facade — not a legal expansion
            c.inspect(a.door);
          }
          else if (a.edge !== undefined) c.moveEdge(a.edge);
          else if (a.use !== undefined) c.selectUseSlot(a.use);
          else if (a.mix !== undefined) c.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
          else if (a.disasm !== undefined) c.disassembleSlot(a.disasm.slot, a.disasm.row);
          else if (a.charMenu !== undefined) c.charMenuSelect(a.charMenu);
          else if (a.waitTimer !== undefined) {
            // Honest expiry on the fork: the VM clock accrues in 1 s slices
            // (advanceGameClock — the ONLY native accrual point) and the
            // expiry consequence is asserted (bit 44 + TimerOff + the single
            // trigger-255 dispatch of chunk 13).
            assertTimerExpiryStep(c, (s) => {
              const r = drainTo(s);
              if (r.status === 'select' || r.status === 'minigame') throw new Error(`interactive stop mid-expiry (${r.status})`);
              if (r.status === 'blocked' || r.status === 'stall') throw new Error(`drain ${r.status}`);
            });
          }
          else if (a.do !== undefined) c.dispatchEvent(a.t ?? 1, a.do);
          else if (a.enter !== undefined) c.loadMap(a.enter);
          else continue;
        } catch (e) { if (isDeriveTimeout(e)) throw e; continue; }
        const enters = node.enters + (a.enter !== undefined ? 1 : 0);
        if (enters > maxEnters) continue;
        settle(c, [...node.seq, a], [...node.picks], enters, next, a);
      }
    }
    if (process.env.ROP2_NAV_TRACE) console.log('depth', depth, 'frontier', frontier.length, 'maps', JSON.stringify([...new Set(frontier.map((n) => n.bank.mapId))].sort((a, b) => a - b)), 'cursors', JSON.stringify([...new Set(frontier.map((n) => n.bank.cursorType))]), 'maxInv', Math.max(...frontier.map((n) => (n.bank.inventory || []).length)), 'sc', Math.max(...frontier.map((n) => n.sc)).toFixed(2), 'enters', Math.min(...frontier.map((n) => n.enters)), 'drains', drains);
    if (process.env.ROP2_DEBUG && depth % 4 === 0) {
      const top = frontier[0];
      console.log(`  [beam id=${endingId} d=${depth}] top: map=${top.bank.mapId} enters=${top.enters} sc=${top.sc.toFixed(2)} inv=${JSON.stringify(top.bank.inventory)} cur=${top.bank.cursorType} ev=${JSON.stringify(top.bank.events)} sel=${JSON.stringify(top.bank.select)}`);
    }
    if (next.hits.length) {
      const best = next.hits.sort((x, y) => x.enters - y.enters || x.seq.length - y.seq.length)[0];
      return { ok: true, seq: best.seq, picks: best.picks, steps: [], terminal: { ...best.terminal, beam: true }, enters: best.enters };
    }
    const byKey = new Map();
    // Mild per-enter penalty (NOT lexicographic): an enter costs the beam the
    // richness it buys, so it is taken when it actually advances the needs
    // score; the hits ladder + `enters` sort keep the FOUND route minimal.
    const rank = (x) => x.sc - 0.6 * x.enters;
    for (const n of next.idles) {
      const prev = byKey.get(n.key);
      if (!prev || rank(n) > rank(prev) || (rank(n) === rank(prev) && n.seq.length < prev.seq.length)) byKey.set(n.key, n);
    }
    const fresh = [...byKey.values()].filter((n) => (seen.get(n.key) ?? -1) < rank(n) - 1e-9);
    for (const n of fresh) seen.set(n.key, Math.max(seen.get(n.key) ?? 0, rank(n)));
    frontier = fresh.sort((a, b) => rank(b) - rank(a) || a.seq.length - b.seq.length).slice(0, width);
  }
  return { fail: `beam exhausted (depth=${maxDepth}, drains=${drains}, maxEnters=${maxEnters})`, sample: (frontier ?? []).slice(0, 8).map((n) => ({ map: n.bank.mapId, enters: n.enters, sc: +n.sc.toFixed(2), inv: n.bank.inventory, cur: n.bank.cursorType })) };
}

/**
 * G5 PATH CLOSURE: fold the gate closures of the door functions along the
 * shortest static op46 walk (opening -> … -> site) into the site closure.
 * The maze bits that ARM those doors (the scene-1/2 situ/event/select chain
 * behind the item-11 hub door) then become scored needs, giving the strict
 * zero-enter beam a gradient through the walk instead of a flat 40-step
 * desert. Memoized per site; purely static (navGraph + condition parses).
 */
const PATH_CACHE = new Map();
function pathClosedNeeds(siteScene, siteFunc) {
  const key = `${siteScene}:${siteFunc}`;
  if (PATH_CACHE.has(key)) return PATH_CACHE.get(key);
  const needs = collectNeeds(siteScene, siteFunc);
  try {
    // forward BFS from the opening scene 0 over the static transition graph
    const prev = new Map([[0, null]]);
    const q = [0];
    while (q.length && !prev.has(siteScene)) {
      const cur = q.shift();
      for (const e of NAVG.byScene.get(cur) ?? []) {
        if (!prev.has(e.target)) { prev.set(e.target, cur); q.push(e.target); }
      }
    }
    if (prev.has(siteScene)) {
      const chain = [];
      for (let node = siteScene; node !== 0 && node != null; node = prev.get(node)) chain.push([prev.get(node), node]);
      for (const [from, to] of chain) {
        if (from == null) continue;
        const scene = w.scenario.byScene.get(from);
        if (!scene) continue;
        // door funcs of `from` whose chunks reach `to`
        for (const chunk of scene.functions.chunks) {
          const ins = SCENE_FN.get(from)?.get(chunk.id);
          if (!ins || ins.error) continue;
          if (!ins.some((i) => i.opcode === 46 && i.operands[0] === to)) continue;
          const sub = collectNeeds(from, chunk.id);
        for (const x of sub.events) needs.events.add(x);
        for (const x of sub.cursors) needs.cursors.add(x);
        for (const x of sub.modes ?? []) needs.modes.add(x);
          for (const x of sub.merged) needs.merged.add(x);
          for (const x of sub.sels) needs.sels.add(x);
          for (const x of sub.satus) needs.satus.add(x);
          for (const x of sub.itemTypes) needs.itemTypes.add(x);
          for (const [id, mg] of sub.mg) if (!needs.mg.has(id)) needs.mg.set(id, mg);
          for (const [s, set] of sub.doors) {
            if (!needs.doors.has(s)) needs.doors.set(s, new Set());
            for (const c of set) needs.doors.get(s).add(c);
          }
        }
      }
    }
  } catch { /* guidance only — never fatal */ }
  PATH_CACHE.set(key, needs);
  return needs;
}

/**
 * G1 INCREMENTAL NAV BEAM: the strict ZERO-ENTER beam over
 * {door,edge,use,mix,disasm} actions (the full-nav contract).
 */
export function navBeamSearch(endingId, site, { width = 48, maxDepth = 16, drainBudget = 90000 } = {}) {
  const needs = process.env.ROP2_PATH_CLOSE ? pathClosedNeeds(site.scene, site.funcChunk) : collectNeeds(site.scene, site.funcChunk);
  return hybridBeam(endingId, site, needs, { allowEnter: false, maxEnters: 0, width, maxDepth, drainBudget });
}

export { hybridBeam, collectNeeds, pathClosedNeeds, navActionsFor, distTo, GATHER_SEEDS, resolveSeed, w as WORLD, RECIPES, CATALOG };
export { enterHopVerdicts, terminalGateOk };

/**
 * G5 MINIMAL-FACADE BEAM: same incremental fork machinery but the beam may
 * take loader `enter` hops (the legal loadMap facade), charged and ranked so
 * the found route uses as few as possible (<= maxEnters). Used by the driver
 * only when the strict zero-enter beam fails, to (a) recover endings the
 * staged facade BFS cannot route at all (16/19: merged-only materials must
 * be carried across a walk) and (b) upgrade verified routes whose current
 * plan still opens with enter hops.
 */
export function hybridEnterBeam(endingId, site, maxEnters, { width = 48, maxDepth = 18, drainBudget = 90000, seed = null } = {}) {
  const needs = collectNeeds(site.scene, site.funcChunk);
  return hybridBeam(endingId, site, needs, { allowEnter: true, maxEnters, width, maxDepth, drainBudget, seed: seed ?? resolveSeed(endingId) });
}

/**
 * G5 focused tail search: from a GATHER_SEEDS material state, the moves left
 * are loader-hops into the site OR any need-closure prefix scene (the fetch
 * pool — the tail collects gate producers across chapters before the site
 * hop), plus the CURRENT-scene verbs wherever the tail stands (dispatch its
 * condition chunks, equip a held item, quick-menu merge / disasm, door/edge
 * walks). That alphabet stays tiny (a death chain is ~8 precise moves) so a
 * plain best-first over live session forks terminates fast — unlike the
 * generic stage-2 BFS which also re-dispatches every prefix-scene chunk.
 * Every found route is re-verified cold by the driver (`verifyRoute` ->
 * replayPath), so guidance here only picks the search's move set, never the
 * outcome; R1/R2/R3 still veto every dishonest hop.
 */
export function seedTailSearch(endingId, site, needs, { width = 24, maxDepth = 12, drainBudget = 60000 } = {}) {
  const seed = resolveSeed(endingId);
  if (!seed) return { fail: 'no seed' };
  const p0 = playerAt(seed.seq, seed.picks);
  if (!p0) return { fail: 'seed replay failed' };
  const timerTail = TIMER_ENDINGS.has(endingId);
  const dist = distTo(site.scene);
  const score = (bank) => {
    let s = 0;
    const inv = bank.inventory ?? [];
    for (const t of needs.cursors) if (armedIs(bank, t)) s += 3;
    for (const m of needs.modes ?? []) if (bank.cursorType === m) s += 1;
    for (const t of needs.merged) {
      const leaves = materialLeavesOf(t);
      if (leaves.some((set) => [...set].every((m) => holdsType(bank, m) || inv.includes(m)))) s += 1.5;
    }
    // Maze-bit hoard note (do NOT cap: insertion order is BFS-from-site but
    // the ladder rungs a tail still needs can sit anywhere in it — capping
    // devalues the climber with the hoarder): squatter pressure is handled by
    // the fireability lookahead above + per-scene niching below, which keep
    // every scene's best ladder-climber alive on score order.
    for (const e of needs.events) if ((((bank.events ?? [])[e >> 3] ?? 0) >> (e & 7) & 1) === 1) s += 1;
    for (const q of needs.sels) if (((bank.select[q >> 3] ?? 0) >> (q & 7) & 1) === 1) s += 1;
    if (bank.mapId === site.scene) s += 4;
    else if (dist.has(bank.mapId)) s += Math.max(0, 3.2 - 0.8 * (dist.get(bank.mapId) - 1));
    // ONE-STEP FIREABILITY LOOKAHEAD (the RoP3 E11 fix, same shape): an unmet
    // need whose writer sits in the CURRENT scene behind an already-satisfied
    // gate is one live verb away — rank it almost as met. Without this, an
    // enter-first squatter that collected many co-located bits but can never
    // fire its gate outranks the precise ladder-climber holding the one bit
    // that unlocks the next rung (e9: the 171-bank that can fire C9/F29 now
    // vs 41-campers that will never earn 176). Minigame-verdict bits count
    // through their op20 launcher funcs (the settle fork plays both outcomes
    // on drain, so a satisfied launcher gate is one step away). A held but
    // unarmed cursor is one {use} away. Scores, pools, verbs and all veto
    // gates are untouched.
    s += fireableBonus(bank);
    return s;
  };
  // Writers of value-ids the bank has not met yet, fireable from THIS bank:
  // event/situ writers are op71/op76 funcs in-scene whose dominating gate
  // already holds (a writer with no static ref cannot be dispatched and never
  // counts); minigame verdicts go through their op20 launcher funcs.
  const holdsPreds = (bank, preds) => preds.every((p) => guardHolds(
    { check: GUARD_SEMANTICS[p.code]?.check ?? null, operands: p.operands }, bank) !== false);
  const writerFireable = (bank, writers) => {
    for (const wr of writers ?? []) {
      if (wr.scene !== bank.mapId) continue;
      const refs = refsOf(bank.mapId).get(wr.f) ?? [];
      if (!refs.length) continue;
      if (refs.some((r) => holdsPreds(bank, r.preds))) return true;
    }
    return false;
  };
  const fireableBonus = (bank) => {
    let b = 0;
    for (const e of needs.events) {
      if ((((bank.events ?? [])[e >> 3] ?? 0) >> (e & 7) & 1) === 1) continue;
      if (writerFireable(bank, WRITES.events.get(e)) || writerFireable(bank, WRITES.mg.get(e))) b += 1;
    }
    for (const q of needs.sels) {
      if ((((bank.select ?? [])[q >> 3] ?? 0) >> (q & 7) & 1) === 1) continue;
      if (writerFireable(bank, WRITES.sels.get(q))) b += 1;
    }
    for (const t of needs.cursors) {
      if (armedIs(bank, t)) continue;
      if (holdsType(bank, t)) b += 1.5;
    }
    return b;
  };
  const tailActions = (node) => {
    const out = [];
    const atSite = node.bank.mapId === site.scene;
    // Gather+walk verbs of the CURRENT scene (not just the site scene): the
    // per-enter guard (R1 walk-first / R2 no-chain / R3 no-satisfied-door)
    // vetoes teleport chains into sites that HAVE a satisfied inbound door
    // (41 <- 35-door4, 93 <- 92-door2, 90 <- 89-door3), so the tail must be
    // able to merge materials elsewhere and WALK the last hop through the
    // real door.
    //
    // Fetch pool: loader hops are offered into the SITE scene AND every
    // need-closure prefix scene (the static writers of the gates' producers),
    // never the site alone. The old site-only pool could never fetch a
    // chapter prefix (e9's ev176/ev178 chain), so the tail could only
    // teleport onto the site and die on R1/R2. The guard — not this list —
    // decides which hops are honest: a fetch hop still needs walk-first (R1,
    // carried by the walk-anchored seed), a walked gap to the next hop (R2),
    // and no satisfied walkable door into its target (R3). Self-hops excluded.
    for (const p of [site.scene, ...(needs.prefixes ?? [])]) {
      if (p !== node.bank.mapId && !out.some((a) => a.enter === p)) out.push({ enter: p });
    }
    const cur = w.scenario.byScene.get(node.bank.mapId);
    if (cur) {
      const aff = sceneAffordances(cur);
      const hot = liveHotspotIds(node.s);
      for (const c of aff.chunks) {
        if (timerTail && c === ROP2_PACK.timer.expiryChunk && node.bank.mapId === site.scene) continue;
        if (hot.has(c)) out.push({ door: c });
        else out.push({ do: c, t: ROP2_PACK.triggers.ok });
      }
      const slotsSeen = new Set();
      for (const [slot] of aff.edges) if (!slotsSeen.has(slot)) { slotsSeen.add(slot); out.push({ edge: slot }); }
      for (const c of SCENE_CHAR6.get(node.bank.mapId) ?? []) out.push({ charMenu: c });
    }
    const inv = node.bank.inventory ?? [];
    for (let sl = 0; sl < inv.length; sl++) out.push({ use: sl });
    out.push(...mergeDisasmActions(CATALOG, inv, mergeUse(node.bank)));
    if (TIMER_ENDINGS.has(endingId) && node.s.game.timer2?.limitMs > 0) out.push({ waitTimer: 'expire' });
    return out;
  };
  const mk = (s, seq, picks, steps = null, enters = 0, doomed = false) => { const bank = bankView(s); return { s, seq, picks, bank, key: JSON.stringify(bank), sc: score(bank), steps, enters, doomed }; };
  // WITHIN-SITE RUNG NICHE (e9 rung-crowding fix): per-scene niching below
  // still crowds WITHIN the site scene — campers holding many co-located
  // need bits outrank the ladder-climber holding the one rung bit that
  // unlocks the next gate (measured: 41-campers 33+ vs the 171-bank 30.5,
  // globally AND inside the niched scene list). What distinguishes a climber
  // is exactly which SITE-written need values it holds: each ladder rung is
  // an observable bank change (e9: 171, 178, 176, 177, 179, ...). So at the
  // site scene the niche key is refined to (site, rung-signature = held
  // site-written need events + armed cursor type) and round-robined over
  // that: every distinct rung combination's best state survives regardless of
  // squatter scores. Scores, pools, verbs and all veto gates are untouched;
  // non-site scenes keep plain per-scene niching. Generic over `needs`, not
  // hard-coded to any ending's rung ids.
  const siteWritten = new Set([...needs.events].filter((e) =>
    (WRITES.events.get(e) ?? []).some((x) => x.scene === site.scene)
    || (WRITES.mg.get(e) ?? []).some((x) => x.scene === site.scene)));
  const rungOf = (bank) => {
    let k = '';
    for (const e of siteWritten) if ((((bank.events ?? [])[e >> 3] ?? 0) >> (e & 7) & 1) === 1) k += `${e},`;
    k += `a${bank.cursorType === 1 ? (((bank.useData ?? [-1])[0]) & 0xff) : -1}`;
    return k;
  };
  // Frozen-step vocabulary for the prefix audit below (mirrors freeze.mjs;
  // enterHopVerdicts only reads .enter presence, bank.mapId and the banks).
  const frozenOf = (a) => {
    if (a.enter !== undefined) return { enter: a.enter };
    if (a.door !== undefined) return { door: a.door };
    if (a.edge !== undefined) return { edge: a.edge };
    if (a.use !== undefined) return { use: a.use };
    if (a.mix !== undefined) return { mix: a.mix };
    if (a.disasm !== undefined) return { disasm: a.disasm };
    if (a.charMenu !== undefined) return { charMenu: a.charMenu };
    if (a.waitTimer !== undefined) return { waitTimer: a.waitTimer };
    return { dispatch: a.do, trigger: a.t ?? 1 };
  };
  // DOOMED-LINEAGE PRUNE (the RoP3 E11 fix, same shape): a path already holding
  // an ILLEGITIMATE enter can never grow a legitimate route — every per-enter
  // verdict (R1 prior transitions, R2 intervening transitions, R3 pre-hop bank
  // + demonstrated component) is fixed at hop time from the path prefix, so
  // later steps cannot repair it. The audit reuses the UNCHANGED
  // enterHopVerdicts the verifier runs, so a prune verdict can never disagree
  // with a verify verdict. This is load-bearing beyond width hygiene: the
  // bank-keyed dedup below cannot tell a loader teleport from an in-engine
  // walk (banks don't record history — loadMap preserves the event/item banks,
  // so the R2-doomed twin lands on the key the honest walk needs), and without
  // the prune the doomed twin arrives first, claims the key, and the honest
  // arrival dies on the strict-improvement filter. Dropping doomed states loses
  // no legitimate route and vetoed terminal hits are still recorded by the
  // verify-and-continue loop for the UNREACHED findings.
  const auditEnter = (steps) => enterHopVerdicts(null, steps).some((v) => v.verdict !== 'LEGITIMATE');
  let frontier = [mk(p0.session, seed.seq, seed.picks)];
  {
    const rs = replayPath(seed.seq, seed.picks);
    if (!rs.idle) return { fail: 'seed replay failed' };
    frontier[0].steps = rs.steps;
    frontier[0].enters = seed.seq.filter((a) => a.enter !== undefined).length;
    frontier[0].doomed = auditEnter(rs.steps);
    if (frontier[0].doomed) return { fail: `seed path is itself gate-doomed: ${(enterHopVerdicts(null, rs.steps).find((v) => v.verdict !== 'LEGITIMATE') || {}).reason}` };
  }
  const seen = new Map();
  let drains = 0;
  const isGallery = site.op === 70;
  const drainTo = (s) => {
    let steps = 0;
    for (;;) {
      deriveDeadline('beam-drain');
      if (steps++ > 9000) return { status: 'stall' };
      if (s.error) return { status: 'blocked' };
      if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
      if (s.wait === 'popup') { s.dismissPopup(); continue; }
      if (s.wait === 'select') return { status: 'select', options: s.select.options.length };
      if (s.wait === 'minigame') return { status: 'minigame', slot: s.pendingRequest.slot };
      if (s.wait === 'gameover') return { status: 'gameover' };
      // Staff-roll park: deterministic legal release (see drainFacade).
      if (s.wait === 'credits') { s.resolveCredits(); continue; }
      if (s.wait === null && s.funcQueue.length === 0) return { status: 'idle' };
      s.tick();
    }
  };
  const goInfo = (s) => {
    const head = s.funcQueue[0];
    const ins = head && head.instructions[head.pc - 1];
    return { id: s.pendingRequest?.id, mapId: s.mapId, funcId: head?.id ?? null, opOffset: ins?.offset ?? null };
  };
  const settle = (s0, seq0, picks0, out, tag = null) => {
    const stack = [{ s: s0, seq: seq0, picks: picks0 }];
    let guard = 0;
    while (stack.length && guard++ < 48) {
      const cur = stack.pop();
      drains += 1;
      const r = drainTo(cur.s);
      if (r.status === 'gameover') {
        const info = goInfo(cur.s);
        if (info.id === endingId && info.mapId === site.scene && info.funcId === site.funcChunk && info.opOffset === site.byteOffset)
          out.hits.push({ seq: cur.seq, picks: cur.picks, terminal: info });
        continue;
      }
      if (r.status === 'select') { for (let i = 0; i < r.options; i++) { try { const c = cloneSession(cur.s); c.respondSelect(i); stack.push({ s: c, seq: cur.seq, picks: [...cur.picks, i] }); } catch {} } continue; }
      if (r.status === 'minigame') { for (const o of ['success', 'failure']) { try { const c = cloneSession(cur.s); c.resolveMinigame({ id: r.slot, outcome: o }); stack.push({ s: c, seq: cur.seq, picks: [...cur.picks, { mg: o }] }); } catch {} } continue; }
      if (r.status !== 'idle') continue;
      if (isGallery) { const bank = bankView(cur.s); if (((bank.profileEndings[endingId >> 3] >>> (endingId & 7)) & 1) === 1) { out.hits.push({ seq: cur.seq, picks: cur.picks, terminal: { unlock: true, mapId: bank.mapId } }); continue; } }
      const bank = bankView(cur.s);
      out.idles.push({ s: cur.s, seq: cur.seq, picks: cur.picks, bank, key: JSON.stringify(bank), sc: score(bank), tag });
    }
  };
  for (let depth = 0; depth < maxDepth && frontier.length; depth++) {
    const next = { hits: [], idles: [] };
    for (const node of frontier) {
      if (node.doomed) continue; // belt-and-braces: doomed states are never pushed
      if (drains > drainBudget) return { fail: `tail budget (drains=${drains}, depth=${depth})` };
      deriveDeadline('seedTailSearch');
      for (const a of tailActions(node)) {
        let c;
        try {
          c = cloneSession(node.s); c.effects = [];
          if (a.door !== undefined) {
            if (!liveHotspotIds(c).has(a.door)) continue;
            c.inspect(a.door);
          }
          else if (a.use !== undefined) c.selectUseSlot(a.use);
          else if (a.mix !== undefined) c.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
          else if (a.disasm !== undefined) c.disassembleSlot(a.disasm.slot, a.disasm.row);
          else if (a.charMenu !== undefined) c.charMenuSelect(a.charMenu);
          else if (a.do !== undefined) c.dispatchEvent(a.t ?? 1, a.do);
          else if (a.waitTimer !== undefined) {
            assertTimerExpiryStep(c, (s) => {
              const r = drainTo(s);
              if (r.status === 'select' || r.status === 'minigame') throw new Error(`interactive stop mid-expiry (${r.status})`);
              if (r.status === 'blocked' || r.status === 'stall') throw new Error(`drain ${r.status}`);
            });
          }
          else if (a.enter !== undefined) c.loadMap(a.enter);
          else continue;
        } catch (e) { if (isDeriveTimeout(e)) throw e; continue; }
        settle(c, [...node.seq, a], [...node.picks], next, { steps: node.steps, enters: node.enters, action: a, beforeMap: node.bank.mapId });
      }
    }
    // Finalize idles: attach frozen steps + enter count, prune doomed lineages
    // BEFORE any dedup key is claimed (visited is registered only for states
    // actually pushed — a dropped teleport twin must not poison its bank-key
    // against the honest walk arriving later).
    const live = [];
    for (const n of next.idles) {
      const step = { action: frozenOf(n.tag.action), bank: n.bank, beforeMap: n.tag.beforeMap };
      const steps = [...n.tag.steps, step];
      const enters = n.tag.enters + (n.tag.action.enter !== undefined ? 1 : 0);
      let doomed = false;
      if (n.tag.action.enter !== undefined) doomed = auditEnter(steps);
      if (doomed) continue;
      live.push({ s: n.s, seq: n.seq, picks: n.picks, bank: n.bank, key: n.key, sc: n.sc, steps, enters });
    }
    if (next.hits.length) {
      // Verify-and-continue: the shortest hit is usually a guard-vetoed
      // teleport (the beam optimizes for SHORTEST, the gate demands HONEST —
      // e.g. 16's enter101->enter93->...->enter92->enter93 chain, R2-doomed at
      // every hop). Each hit is audited by the UNCHANGED verifyRoute
      // (R1/R2/R3 + terminal gate; vetoes land in ENTER_GATE_REJECTS for the
      // record); a vetted hit returns, a vetoed one is skipped and the beam
      // keeps searching for an honest walk instead of handing the driver a
      // route it must refuse. Capped per depth to bound verify cost.
      const sorted = next.hits.sort((x, y) => x.seq.length - y.seq.length);
      for (const h of sorted.slice(0, 8)) {
        const v = verifyRoute(endingId, site, isGallery, { seq: h.seq, picks: h.picks });
        if (v) return { ok: true, seq: h.seq, picks: h.picks, steps: [], terminal: { ...h.terminal, beam: true }, navigated: false };
      }
    }
    const byKey = new Map();
    // Fewer enters wins ties: a teleport twin and an honest walk that reach
    // the same bank-key with equal score must not let the twin hold it (the
    // twin is usually pruned as doomed before this point; the tiebreak is
    // the backstop for equal-score legit arrivals).
    const better = (n, p) => n.sc > p.sc
      || (n.sc === p.sc && (n.enters < p.enters
        || (n.enters === p.enters && n.seq.length < p.seq.length)));
    for (const n of live) { const prev = byKey.get(n.key); if (!prev || better(n, prev)) byKey.set(n.key, n); }
    const fresh = [...byKey.values()].filter((n) => (seen.get(n.key) ?? -1) < n.sc - 1e-9);
    for (const n of fresh) seen.set(n.key, Math.max(seen.get(n.key) ?? 0, n.sc));
    // NICHE the frontier by scene (round-robin over per-scene score order —
    // the RoP3 E11 fix, same shape): the score counts need-closure values, so
    // a prerequisite walk through scenes holding no countable progress is
    // globally outranked by enter-first squatters collecting co-located needs
    // cheaply while never becoming able to fire their gate. Round-robin keeps
    // every reached scene's best lineage alive while the globally-best states
    // are still taken first (per-scene lists stay score-ordered); scores,
    // pools, verbs and all veto gates are untouched. At the SITE scene the
    // niche is refined per rung-signature (see rungOf above) so within-scene
    // campers cannot crowd out the ladder-climber.
    {
      const ordered = fresh.sort((a, b) => b.sc - a.sc || a.enters - b.enters || a.seq.length - b.seq.length);
      const perScene = new Map();
      for (const n of ordered) {
        const k = n.bank.mapId === site.scene ? `site|${rungOf(n.bank)}` : `s${n.bank.mapId}`;
        if (!perScene.has(k)) perScene.set(k, []);
        perScene.get(k).push(n);
      }
      const lists = [...perScene.values()];
      frontier = [];
      for (let round = 0; frontier.length < width && lists.some((l) => l.length); round += 1) {
        if (round > width) break;
        for (const l of lists) if (l.length && frontier.length < width) frontier.push(l.shift());
      }
    }
    if (process.env.ROP2_DEBUG) {
      console.log(`[C0 id=${endingId} d=${depth}] idles=${next.idles.length} live=${live.length} hits=${next.hits.length} vetoes=${(ENTER_GATE_REJECTS.get(endingId) ?? []).length} drains=${drains} scenes=${JSON.stringify([...new Set(frontier.map((n) => n.bank.mapId))].sort((a, b) => a - b))} top=${frontier.slice(0, 4).map((n) => `${n.bank.mapId}:${n.sc.toFixed(1)}/e${n.enters}`).join(',')}`);
      const atSite = frontier.filter((n) => n.bank.mapId === site.scene).sort((a, b) => b.sc - a.sc).slice(0, 2);
      for (const n of atSite) console.log(`[C0 id=${endingId} d=${depth}] site-bank sc=${n.sc.toFixed(1)} e=${n.enters} tail=${JSON.stringify(n.seq.slice(-4))} ev=${JSON.stringify(n.bank.events)} sel=${JSON.stringify(n.bank.select)} cur=${n.bank.cursorType} use=${JSON.stringify(n.bank.useData)} inv=${JSON.stringify(n.bank.inventory)} roster=${JSON.stringify(n.bank.roster)}`);
      for (const scn of [91, 92]) {
        const top = frontier.filter((n) => n.bank.mapId === scn).sort((a, b) => b.sc - a.sc)[0];
        if (top) console.log(`[C0 id=${endingId} d=${depth}] bank${scn} sc=${top.sc.toFixed(1)} e=${top.enters} tail=${JSON.stringify(top.seq.slice(-5))} ev=${JSON.stringify(top.bank.events)} sel=${JSON.stringify(top.bank.select)} inv=${JSON.stringify(top.bank.inventory)} picks=${JSON.stringify(top.picks.slice(-3))}`);
      }
    }
  }
  return { fail: `tail exhausted (depth=${maxDepth}, drains=${drains})` };
}

function searchEnding(endingId, site, { maxDepth = 8, nodeBudget = 2200, navOnly = false } = {}) {
  const needs = collectNeeds(site.scene, site.funcChunk);
  const bitOf = (arr, id) => ((arr[id >> 3] ?? 0) >> (id & 7)) & 1;
  const chunkIdsOf = (s) => w.scenario.byScene.get(s).conditions.chunks.map((c) => c.id);
  // TIME-GAMEOVER: chunk 13 is the native EXPIRY dispatch (bit 44 + TimerOff
  // + trigger 255 from GameFrame_drawTimer @0x457f4) — it may never be
  // reached by a raw checkAndDoEvent either; the honest move is the
  // {waitTimer:'expire'} clock step, offered everywhere the beam stands.
  const timerEnding = TIMER_ENDINGS.has(endingId);
  const chunkActions = (ids) => ids
    .filter((id) => !(timerEnding && id === ROP2_PACK.timer.expiryChunk))
    .sort((a, b) => a - b)
    .map((id) => ({ do: id }));
  const timerClockAction = timerEnding ? [{ waitTimer: 'expire' }] : [];
  const dist = distTo(site.scene);
  const mkScore = (scenes) => (bank) => {
    let s = 0;
    for (const e of needs.events) if (bitOf(bank.events, e)) s += 1;
    for (const q of needs.sels) if (bitOf(bank.select, q)) s += 1;
    for (const q of needs.satus) if (bitOf(bank.situ, q)) s += 1;
    for (const t of needs.cursors) if (armedIs(bank, t)) s += 1;
    for (const m of needs.modes ?? []) if (bank.cursorType === m) s += 0.4;
    for (const t of needs.itemTypes) if (holdsType(bank, t)) s += 1;
    if (bank.mapId === site.scene) s += 0.5;
    else if (dist.has(bank.mapId)) s += Math.max(0, 0.45 - 0.09 * (dist.get(bank.mapId) - 1));
    void scenes;
    return s;
  };
  const runBfs = (actions, score, { base = [], basePicks = [], maxDepth: md, budget, require = null, nav = false }) => {
    const memo = new Set();
    // basePicks defaults to the opening quiz answer (the implicit picks[0] of
    // every route) so a base-less best-first still replays the corrected
    // opening select instead of stalling on it.
    const open = [{ seq: base, picks: basePicks.length ? basePicks : [0], depth: base.length, s: 0 }];
    let nodes = 0;
    const isGallery = site.op === 70;
    const found = [];
    while (open.length && nodes++ < budget) {
      deriveDeadline('searchEnding/bfs');
      let best = 0;
      for (let i = 1; i < open.length; i++) if (open[i].s > open[best].s) best = i; // stable max → FIFO on ties
      const node = open.splice(best, 1)[0];
      const r = replayPath(node.seq, node.picks);
      if (r.terminal === 'gameover') {
        if (r.id === endingId && r.mapId === site.scene && r.funcId === site.funcChunk && r.opOffset === site.byteOffset) {
          return { ok: true, seq: node.seq, picks: node.picks, steps: r.steps, terminal: r };
        }
        if (r.id === endingId) return { fail: `GO${endingId} fired at wrong site ${r.mapId}/F${r.funcId}@${r.opOffset}` };
        continue; // some OTHER gameover: dead branch
      }
      if (r.idle && isGallery) {
        const bit = r.steps[r.steps.length - 1].bank.profileEndings[endingId >> 3];
        if (((bit >>> (endingId & 7)) & 1) === 1) return { ok: true, seq: node.seq, picks: node.picks, steps: r.steps, terminal: { unlock: true, mapId: r.steps[r.steps.length - 1].bank.mapId } };
      }
      if (r.needsPick) { for (let i = 0; i < r.needsPick.options; i++) open.push({ ...node, picks: [...node.picks, i] }); continue; }
      if (r.needsMinigame) { for (const o of ['success', 'failure']) open.push({ ...node, picks: [...node.picks, { mg: o }] }); continue; }
      if (r.blocked || !r.idle) continue;
      const bank = r.steps[r.steps.length - 1].bank;
      const key = JSON.stringify(bank);
      if (memo.has(key)) continue;
      memo.add(key);
      if (require && require(bank)) { found.push({ key, seq: node.seq, picks: node.picks, s: require.bonus ?? 0, len: node.seq.length }); if (found.length >= 6) break; }
      if (node.depth >= md) continue;
      const sc = score(bank);
      const inv = bank.inventory ?? [];
      const extra = nav
        ? navActionsFor(bank.mapId, bank)
        : [...inv.map((type, slot) => ({ use: slot })), ...mergeDisasmActions(CATALOG, inv, mergeUse(bank))];
      for (const a of [...actions, ...extra]) open.push({ seq: [...node.seq, a], picks: [...node.picks], depth: node.depth + 1, s: sc });
    }
    if (require) return { producers: found };
    return { fail: `no legal route within budget (nodes=${nodes}, depth=${md})` };
  };

  const score = mkScore();
  if (navOnly) {
    // G1 FULL-NAV PASS: no loader-frame `enter` at all — every scene change
    // must come from an op46 transition triggered by a real door/edge/mix/
    // equip action inside the current scene (incremental session-fork beam).
    const r = navBeamSearch(endingId, site, { drainBudget: Math.max(nodeBudget * 8, 26000) });
    return r.ok ? { ...r, navigated: true } : { fail: `nav: ${r.fail}` };
  }
  if (needs.prefixes.size) {
    // Stage 1: minimal legal producers of the cross-scene values (items in
    // inventory / prefix-written events) — actions restricted to those scenes.
    const preScenes = [...needs.prefixes].filter((p) => p !== site.scene).slice(0, 5);
    // G5: for merged-material endings, fire only the chunks the need-closure
    // proved WRITE needed values (writers + gate launches, e.g. 89's mg-9
    // launcher C3 + giver chunks C8/C13/C15) — full-chunk expansion stalls
    // best-first on no-progress hoarders.
    const gatherDoors = (s) => {
      const all = chunkIdsOf(s);
      if (!needs.merged.size) return all;
      const gate = needs.doors.get(s);
      return gate && gate.size ? all.filter((c) => gate.has(c)) : all;
    };
    const preActions = [...preScenes.flatMap((s) => [{ enter: s }, ...chunkActions(gatherDoors(s))]), ...timerClockAction];
    const preEvents = new Set([...needs.events].filter((e) => (WRITES.events.get(e) ?? []).some((x) => preScenes.includes(x.scene))));
    // Stage 1 targets = the SCRIPT-GIVABLE materials (G5 merged-only cursor
    // types are produced by the merges themselves, so they cannot be
    // required in a stage-1 bank — instead each merged cursor's LEGAL
    // material leaf-set (see materialLeafSets) must be present for at least
    // one of its production ways; merged-only cursors with no legal
    // producer at all (native dead data, e.g. recipe 27's item 133) are
    // never required).
    // Stage 1 (G5-aware): the gather bank must carry, into the site, every
    // needed item/cursor type that the SITE scene itself cannot grant or
    // merge (e.g. 103/104 for ending 19 come only from scene 89). Types the
    // site can supply on entry (102/106 from 90/F34) or that are merged at
    // the site (101) need not be pre-held. Dead merged codes (107/133) are
    // never required.
    const siteGives = (t) => (WRITES.items.get(t) ?? []).some((x) => x.scene === site.scene)
      || materialLeavesOf(t).some((set) => [...set].every((m) => (WRITES.items.get(m) ?? []).some((x) => x.scene === site.scene)));
    const mustCarry = [...needs.cursors].filter((t) => !siteGives(t)
      && !(needs.merged.has(t) && !materialLeavesOf(t).length)); // dead merged codes: never carry-able
    const cursorReady = (bank) => {
      const inv = bank.inventory ?? [];
      return mustCarry.every((t) => holdsType(bank, t) || armedIs(bank, t)
        || (needs.merged.has(t) && materialLeavesOf(t).some((set) => [...set].every((m) => inv.includes(m) || holdsType(bank, m)))));
    };
    const requireBank = needs.merged.size
      ? (bank) => cursorReady(bank)
      : (bank) => {
        const directItems = [...needs.itemTypes].filter((x) => (WRITES.items.get(x) ?? []).length);
        return (directItems.length ? directItems.every((x) => holdsType(bank, x)) : false)
          || [...preEvents].some((e) => bitOf(bank.events, e));
      };
    const stage1 = runBfs(preActions, (b) => {
      let s = 0;
      if (needs.merged.size) {
        // Score stage 1 on ITS OWN requirement: carry-progress for the
        // must-carry types, plus gate events earned (minigame bits like 89's
        // 63 gate the material givers) — flat item-count scoring lets
        // wrong-branch hoarders outrank the precise gather chain.
        for (const t of mustCarry) if (holdsType(b, t) || armedIs(b, t)) s += 2;
        for (const e of needs.events) if (bitOf(b.events, e)) s += 0.3;
      } else {
        for (const t of needs.itemTypes) if (holdsType(b, t)) s += 1;
        for (const e of preEvents) if (bitOf(b.events, e)) s += 1;
      }
      return s;
    }, { maxDepth: needs.merged.size ? 8 : 4, budget: needs.merged.size ? 4000 : 900, require: requireBank });
    const producers0 = (stage1.producers ?? []).sort((a, b) => a.len - b.len).slice(0, 6);
    // G5 guidance fallback: the STATIC closure names every writer it can
    // reach (alternate wrong-color reader branches included), which can make
    // the gather requirement unsatisfiable-in-practice even though the death
    // line IS producible (ending-16/19 spec-blocked chains). Then seed the
    // staged search with the MEASURED material chain (GATHER_SEEDS). The seed
    // is replayed on the LIVE VM and every later step re-verified — guidance
    // only chooses where the search starts, it never fabricates state.
    const producers = producers0.length || !GATHER_SEEDS[endingId]
      ? producers0
      : (() => {
        const seed = resolveSeed(endingId) ?? GATHER_SEEDS[endingId];
        const v = replayPath(seed.seq, seed.picks);
        if (!v.idle) return producers0;
        const inv = v.steps[v.steps.length - 1].bank.inventory;
        console.log(`  [gather-seed id=${endingId}] ${JSON.stringify(seed.seq)} -> inv ${JSON.stringify(inv)}`);
        return [{ seq: seed.seq, picks: seed.picks, len: seed.seq.length }];
      })();
    if (process.env.ROP2_DEBUG) console.log(`[stage1 id=${endingId}] prefixes=${JSON.stringify(preScenes)} cursors=${JSON.stringify([...needs.cursors])} merged=${JSON.stringify([...needs.merged])} producers=${JSON.stringify(producers.map((p) => p.seq))}`);
    let firstFail = null;
    for (const prod of producers) {
      const allScenes = [site.scene, ...preScenes];
      const chunkSet = new Set();
      for (const s of allScenes) for (const id of chunkIdsOf(s)) chunkSet.add(id);
      const actions = [...allScenes.map((s) => ({ enter: s })), ...chunkActions([...chunkSet]), ...timerClockAction];
      const r = runBfs(actions, score, { base: prod.seq, basePicks: prod.picks, maxDepth: needs.merged.size ? 16 : 8, budget: needs.merged.size ? Math.max(60000, nodeBudget) : Math.max(1200, nodeBudget / 2) });
      if (r.ok) return r;
      if (r.fail && !firstFail) firstFail = r.fail;
    }
    // Fallback: the closure may over-name prefixes (deep transitive hints);
    // retry site-only best-first before declaring the ending blocked.
    const siteChunks = new Set(chunkIdsOf(site.scene));
    const r = runBfs([{ enter: site.scene }, ...chunkActions([...siteChunks]), ...timerClockAction], score,
      { maxDepth, budget: Math.max(nodeBudget, 3800) });
    if (r.ok) return r;
    return { fail: `no producer route (prefixes=${JSON.stringify(preScenes)}, producers=${producers.length}${firstFail ? `, ${firstFail}` : ''}; site-only fallback: ${r.fail ?? 'no-route'})` };
  }
  const chunkSet = new Set(chunkIdsOf(site.scene));
  const baseActions = [{ enter: site.scene }, ...chunkActions([...chunkSet]), ...timerClockAction];
  return runBfs(baseActions, score, { maxDepth, budget: Math.max(nodeBudget, 3800) });
}

/** Re-verify a found route on a cold replay; returns the frozen record or null. */
const ENTER_GATE_REJECTS = new Map(); // endingId -> [{seq, reason}] teleport vetoes (surfaced in derived.json)
function verifyRoute(id, site, isGallery, r) {
  // HONEST TIMER ENDINGS (the {door:13} era is over): a TIME-GAMEOVER route
  // may only reach chunk 13 through the VM's own clock — the seq must carry
  // the {waitTimer:'expire'} step, must NEVER raw-dispatch the expiry chunk,
  // and the terminal bank must show the native consequence (event bit 44).
  // A door/dispatch of 13 sets no bit 44, so it can no longer produce this
  // oracle; the replayPath door gate rejects non-hotspot doors outright.
  const timerEnding = TIMER_ENDINGS.has(id);
  if (timerEnding) {
    if (!r.seq.some((a) => a.waitTimer === 'expire')) return null;
  }
  const re = replayPath(r.seq, r.picks);
  if (timerEnding && re.steps) {
    const EXPIRY = ROP2_PACK.timer.expiryChunk;
    // The site-scene C13 beat may ONLY come from the VM clock: no door/dispatch
    // verb of chunk 13 may fire while standing at the site scene (hub-scene
    // hotspot beats are unrelated and recorded as dispatch(2,13)).
    if (re.steps.some((st) => st.beforeMap === site.scene
      && (st.action.door === EXPIRY || st.action.do === EXPIRY || st.action.dispatch === EXPIRY))) return null;
    const lastAct = re.steps[re.steps.length - 1]?.action ?? {};
    if (lastAct.waitTimer !== 'expire') return null;
  }
  const bitSet = (bank) => ((bank[endingBitByte(id)] >>> endingBitBit(id)) & 1) === 1;
  const pass = isGallery
    ? (re.idle && re.steps.length && bitSet(re.steps[re.steps.length - 1].bank.profileEndings))
    : (re.terminal && re.id === id && re.mapId === site.scene && re.funcId === site.funcChunk && re.opOffset === site.byteOffset);
  if (!pass) return null;
  // TERMINAL-REACHING RULE (see terminalGateOk): reject a route whose ending
  // was reached BY a loader `enter` unless a static cond ref into the terminal
  // func is satisfied by the final banks — the VM-accepts-but-invariants-wrong
  // class a prior run shipped as eight bare `{"enter":N}` terminal hops.
  {
    const lastStep = re.steps[re.steps.length - 1];
    if (lastStep?.action?.enter !== undefined) {
      const prior = re.steps[re.steps.length - 2];
      if (!terminalGateOk(site.scene, site.funcChunk, [prior?.bank, lastStep.bank])) return null;
    }
  }
  // PER-ENTER LOADER-HOP GATE (terminalGateOk extended to every enter): each
  // `enter` must be a documented genuinely-unreachable hop (walk-first,
  // no-chain, no satisfied-gate door/edge from the demonstrated component).
  // A route with an early/Chained/shortcut hop is a teleport, however the VM
  // replays it — reject so the beam keeps searching for an honest walk.
  {
    const verdicts = enterHopVerdicts(r.seq, re.steps);
    const bad = verdicts.find((v) => v.verdict !== 'LEGITIMATE');
    if (bad) {
      if (process.env.ROP2_DEBUG) console.log(`[enter-gate id=${id}] REJECT ${JSON.stringify(r.seq)} :: ${bad.reason}`);
      r.enterGateReject = bad.reason;
      if (!ENTER_GATE_REJECTS.has(id)) ENTER_GATE_REJECTS.set(id, []);
      ENTER_GATE_REJECTS.get(id).push({ seq: r.seq, reason: bad.reason });
      return null;
    }
    r.enterReasons = verdicts.map((v) => `step ${v.step} enter ${v.from}->${v.to}: ${v.reason}`);
  }
  if (timerEnding) {
    const last = re.steps[re.steps.length - 1].bank;
    if ((((last.events[ROP2_PACK.timer.expiryEventBit >> 3] ?? 0) >>> (ROP2_PACK.timer.expiryEventBit & 7)) & 1) !== 1) return null;
  }
  const term = isGallery
    ? { unlock: true, mapId: re.steps[re.steps.length - 1].bank.mapId }
    : { terminal: 'gameover', id: re.id, mapId: re.mapId, funcId: re.funcId, opOffset: re.opOffset };
  const navigated = !r.seq.some((a) => a.enter !== undefined);
  // IN-ENGINE hops only: a mapId change caused by a door/edge/mix/disasm
  // step (op46 postDrain), never a loader-frame `enter`.
  const transitions = re.steps.filter((st, k) => k > 0 && st.bank.mapId !== re.steps[k - 1].bank.mapId && st.action.enter === undefined).length;
  return { ...r, steps: re.steps, terminal: term, site, verified: true, navigated, transitions, facadeEnters: r.seq.filter((a) => a.enter !== undefined).length };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url).replace(/\\/g, '/').endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (!isMain) { /* library-only import: skip the driver */ }
else {
// Optional `--only a,b,c` restricts the sweep and MERGES into derived.json
// (targeted re-searches; a full run regenerates every entry).
const onlyIdx = process.argv.indexOf('--only');
const only = onlyIdx > 0 ? new Set(process.argv[onlyIdx + 1].split(',').map((x) => Number(x))) : null;
const results = only ? JSON.parse(fs.readFileSync(new URL('derived.json', HERE), 'utf8')) : {};
// Guard baseline for the --only count check before the write below: the
// merged index must never shrink (cf. the rop3 freeze.mjs --only truncation,
// repaired by hand twice before the merge+guard fix).
const prevDerivedCount = only ? Object.keys(results).length : 0;
const navBudget = Number(process.env.ROP2_NAV_BUDGET || 120000);
// ---- G6: the guided walk cache (walk-explore.mjs) ----
// Zero-enter walks grown from the PROVEN hub-open prefix (new game -> scene
// 3, tests/rop2-nav.test.js + browser fresh-chain-rop2-hubopen). PASS A0
// seeds the site beams with the cached walk that comes closest to the site,
// so a derived route NAVIGATES the whole prefix in-engine and the loader
// `enter` survives only at the documented cond-6 (`curMapEq`) boundary the
// walk can never cross (BLOCKERS.md "cond-6 ROOM-STATE").
let WALK = { ok: {}, dead: {} };
try { WALK = JSON.parse(fs.readFileSync(WALK_CACHE_FILE, 'utf8')); } catch { /* no cache: A0 no-ops */ }
const NAVG_W = navGraph(w);
// forward BFS hop count from scene `from` to scene `to` over the static
// op46/edge graph (null when disconnected).
const walkDist = (from, to) => {
  if (from === to) return 0;
  const prev = new Map([[from, null]]);
  const q = [from];
  while (q.length) {
    const cur = q.shift();
    for (const e of NAVG_W.byScene.get(cur) ?? []) {
      if (prev.has(e.target)) continue;
      prev.set(e.target, cur);
      if (e.target === to) {
        let hops = 1;
        for (let n = cur; n !== from; n = prev.get(n)) hops += 1;
        return hops;
      }
      q.push(e.target);
    }
  }
  return null;
};
function bestCachedWalk(siteScene) {
  let best = null;
  for (const key of Object.keys(WALK.ok)) {
    const s = Number(key);
    if (s === siteScene) continue; // walking INTO the site with zero enter is PASS A/A0-tail's job
    const entry = WALK.ok[key];
    const d = walkDist(s, siteScene);
    const rank = d === null ? 999 : d;
    if (!best || rank < best.rank || (rank === best.rank && entry.seq.length > best.entry.seq.length)) {
      best = { scene: s, rank, entry };
    }
  }
  return best?.entry ?? null;
}
for (let id = 0; id < 30; id++) {
  deriveDeadline('derive-driver');
  if (only && !only.has(id)) continue;
  const e = ENDINGS[id];
  const isGallery = !(e.gameoverSites && e.gameoverSites.length);
  const sites = (isGallery ? e.unlockSite : e.gameoverSites).map((s2) => ({ ...s2, op: isGallery ? 70 : 15 }));
  let out = null;
  // PASS A0 (G6 guided best-first walk): seed the beam with the proven
  // hub-open prefix + the deepest cached in-engine walk toward the site
  // (walk-explore.mjs component), then let the beam reach the site. Strict
  // zero-enter FIRST; if the site is behind a cond-6 `curMapEq` door the
  // beam cannot satisfy (BLOCKERS.md), fall back to exactly ONE documented
  // loader enter at that boundary. Either way the route NAVIGATES the whole
  // prefix in-engine (facadeEnters is the minimum genuinely required).
  // G7 knobs: ROP2_A0_DEPTH/1/2 raise the tail depths, ROP2_A0_W/1/2 the
  // widths (drainBudget scales with ROP2_NAV_BUDGET).
  const A0D = (k, d) => Number(process.env[k] || d);
  if (!process.env.ROP2_SKIP_NAV && Object.keys(WALK.ok).length) {
    for (const site of sites) {
      let prefix = bestCachedWalk(site.scene) ?? WALK.ok['3'] ?? null;
      if (GATHER_SEEDS[id]?.extendsWalk) {
        // The measured seed names its base walk (fromScene) explicitly.
        const baseWalk = WALK.ok[String(GATHER_SEEDS[id].fromScene ?? 3)] ?? prefix;
        if (baseWalk && GATHER_SEEDS[id].seq) {
          prefix = {
            seq: [...baseWalk.seq, ...GATHER_SEEDS[id].seq],
            picks: [...(baseWalk.picks ?? []), ...(GATHER_SEEDS[id].picks ?? [])],
          };
        }
      }
      if (!prefix) continue;
      // A0.1 strict zero-enter from the walk prefix:
      let r = hybridBeam(id, site, pathClosedNeeds(site.scene, site.funcChunk), {
        allowEnter: false, maxEnters: 0, seed: prefix, width: A0D('ROP2_A0_W', 64), maxDepth: A0D('ROP2_A0_DEPTH', 18),
        drainBudget: Math.max(navBudget, 120000),
      });
      // A0.2 the walk dead-ends at a cond-6/one-way trap the beam cannot
      // satisfy -> allow ONE loader enter at that boundary:
      if (!r.ok) {
        r = hybridBeam(id, site, pathClosedNeeds(site.scene, site.funcChunk), {
          allowEnter: true, maxEnters: 1, seed: prefix, width: A0D('ROP2_A0_W1', 96), maxDepth: A0D('ROP2_A0_DEPTH1', 22),
          drainBudget: Math.max(navBudget, 160000),
        });
      }
      // A0.3 the plan genuinely needs TWO loader enters (material room +
      // site): still walk the whole prefix, keep enters at the documented min.
      if (!r.ok) {
        const r2 = hybridBeam(id, site, pathClosedNeeds(site.scene, site.funcChunk), {
          allowEnter: true, maxEnters: 2, seed: prefix, width: A0D('ROP2_A0_W2', 96), maxDepth: A0D('ROP2_A0_DEPTH2', 24),
          drainBudget: Math.max(navBudget, 200000),
        });
        if (r2.ok) r = r2;
      }
      if (r.ok) {
        const v = verifyRoute(id, site, isGallery, r);
        if (v) { out = v; break; }
      } else if (!out) out = { fail: `walkA0: ${r.fail}`, site };
    }
  }
  // PASS A (G1): FULL-NAV beam — zero loader enters; every scene change is
  // an in-engine op46 transition fired by a real door/edge/use/mix/DISASM
  // action (G5 verbs included now that item 11 is obtainable).
  if (!out || !out.ok) {
    if (!process.env.ROP2_SKIP_NAV) {
      for (const site of sites) {
        const r = navBeamSearch(id, site, { drainBudget: navBudget, maxDepth: 18 });
        if (r.ok) {
          const v = verifyRoute(id, site, isGallery, r);
          if (v) { out = v; break; }
        } else if (!out) out = { fail: `nav: ${r.fail}`, site };
      }
    }
  }
  // PASS B (legacy): staged facade search (enter hops allowed; the
  // producer-staged BFS that verified the original 26 routes).
  if (!out || !out.ok) {
    for (const site of sites) {
      const r = searchEnding(id, site, {});
      if (r.ok) {
        const v = verifyRoute(id, site, isGallery, r);
        if (v) { out = v; break; }
      } else if (r.fail) {
        if (!out) out = { ...r, site };
        else if (!out.ok && out.fail !== r.fail) out = { ...out, fail: `${out.fail} | facade: ${r.fail}`, site };
      }
    }
  }
  // PASS C (G5): minimal-facade hybrid beam — admit at most N loader enters
  // (ranked fewest-first) when the strict beams fail: recovers merged-only
  // material routes (16/19) and can upgrade a legacy plan to fewer hops.
  if (!out || !out.ok || !out.navigated) {
    // C0: seed tail (gathered materials + fetch pool + current-scene verbs) for endings
    // whose static closure over-names prefixes (alternate-branch readers).
    if (GATHER_SEEDS[id]) {
      for (const site of sites) {
        const r = seedTailSearch(id, site, pathClosedNeeds(site.scene, site.funcChunk), { width: Number(process.env.ROP2_C0_W || 128), maxDepth: Number(process.env.ROP2_C0_DEPTH || 32), drainBudget: Math.max(navBudget, 120000) });
        if (process.env.ROP2_DEBUG) console.log(`[C0 tail id=${id}] ${r.ok ? JSON.stringify(r.seq) : r.fail}`);
        if (r.ok) {
          const v = verifyRoute(id, site, isGallery, r);
          if (v) { out = v; break; }
        }
      }
    }
  }
  if (!out || !out.ok || !out.navigated) {
    const current = out && out.ok ? out.facadeEnters ?? 99 : null;
    const ladder = current === null ? [1, 2, 3] : [Math.max(1, current - 1)];
    for (const maxEnters of ladder) {
      if (current !== null && maxEnters >= current) break;
      let hit = null;
      for (const site of sites) {
        const r = hybridEnterBeam(id, site, maxEnters, { drainBudget: Math.max(navBudget, 120000), maxDepth: 22, width: 96 });
        if (r.ok) {
          const v = verifyRoute(id, site, isGallery, r);
          if (v) { hit = v; break; }
        }
      }
      if (hit) { out = hit; break; }
      if (current === null && !out?.hybrid) out = { ...out, hybrid: `enter-beam(<=${maxEnters}) exhausted` };
    }
  }
  results[id] = out || { fail: 'no site reachable' };
  if (!results[id].ok && ENTER_GATE_REJECTS.has(id)) {
    results[id].enterGateRejects = ENTER_GATE_REJECTS.get(id).slice(-3);
  }
  const line = results[id].ok
    ? `OK${results[id].navigated ? ' NAVIGATED' : ` enters=${results[id].facadeEnters ?? '?'}`} transitions=${results[id].transitions ?? 0} route=${JSON.stringify(results[id].seq)} picks=${JSON.stringify(results[id].picks)}`
    : `FAIL ${results[id].fail}`;
  console.log(`ending ${id}: ${line}`);
}
// Guard: an --only run merges into the existing index, so the record count
// must never shrink. Fail loudly WITHOUT writing, so a future refactor that
// drops the merge above cannot silently truncate the corpus.
if (only && Object.keys(results).length < prevDerivedCount) {
  console.error(`derive --only ABORTED: merged record count ${Object.keys(results).length} < previous ${prevDerivedCount} — derived.json NOT written`);
  process.exit(1);
}
fs.writeFileSync(new URL('derived.json', HERE), JSON.stringify(results, null, 1));
console.log('\nwrote derived.json');
}
