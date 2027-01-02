/** Derive + freeze the RoP3 model route corpus (analysis-only; writes
 *  ending-N.json for every ending the current VM can drive exit-0, plus
 *  derived.json statuses).
 *
 * Run: node tests/fixtures/rop3-routes/derive.mjs [--only=0,24] [--width=N] [--budget-ms=N]
 *
 * The search drives a FRESH RoP3GameSession through the legal facade only and
 * records a real verb sequence per ending. It is a goal-directed beam: each
 * state is scored by how many static scenario gate needs are still unmet, and
 * candidate verbs are the loader enters / live hotspot / edge / item / clock
 * verbs that can plausibly reach a producer for one of those needs. Nothing
 * here fabricates a verb the VM cannot honour; every step is VM-executed and
 * the replay re-runs it on a cold session.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadWorld, newSession, cloneSession, liveHotspotIds, openEdges, bankView, stateKey,
  endingSites, needsOfFunc, predToNeeds, needSatisfied, producersOf, dispatchOptions,
  refsToFunc, distanceToScene, sceneFunctions, assertTimerClockStep, GATE_CODES, bits2,
  navGraph, stepPlayerWait, answerSelect,
} from './lib.mjs';
import { guardHolds } from './guards.mjs';
import { ROP3_PACK } from '../../../src/game/registry.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const world = loadWorld();
export const SITES = endingSites(world);
const META = JSON.parse(fs.readFileSync(path.join(HERE, 'endings-meta.json'), 'utf8')).endings;

/**
 * Cond-7 actor ids gated per scene (the RoP2 SCENE_CHAR6 shape, adapted to
 * RoP3 code 7 = useCharEq reading _useData+3 @0xbcad3): the `{useChar:c}`
 * beam actions worth offering at each scene. The VM seam is fixed
 * (`RoP3GameSession.selectUseChar` writes `useDataChar`, the field cond-7
 * reads), so this verb is an honest player move — gated below on the armed
 * item + the passChar roster, never a free write.
 */
const SCENE_USECHAR = new Map(); // sceneId -> Set(u8 actor ids gated here)
for (const scene of world.scenario.byScene.values()) {
  const set = new Set();
  for (const refs of (refsToFunc(world).get(scene.sceneId) ?? new Map()).values()) {
    for (const r of refs) for (const p of r.preds) if (p.code === 7) set.add(p.operands[0] & 0xff);
  }
  if (set.size) SCENE_USECHAR.set(scene.sceneId, set);
}
const s8 = (b) => (b >= 0x80 ? b - 256 : b);
const needKey = (n) => `${n.kind}:${n.id ?? n.idx ?? n.value}:${n.value ?? ''}`;

// ---- chapter-clock arming scenes (op31/op33 writers, static corpus fact) ----
// The fallback pass offers loader hops into these when the first pass fails:
// a walk-then-expire route (E17) arms the clock somewhere no need references,
// so the first pass's pool (site + 8 nearest + producer scenes) can never
// emit the arming hop. The gate still vetoes misuse — this only widens verbs.
const TIMER_ARM_SCENES = (() => {
  const set = new Set();
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      if (ins.some((i) => i.opcode === 31 || i.opcode === 33)) { set.add(sceneId); break; }
    }
  }
  return [...set].sort((a, b) => a - b);
})();

// ---- minigame slot -> persisted event bit (registry success/failure tables) --
const MG_SUCCESS = ROP3_PACK.minigames.successSwitches;
const MG_FAILURE = ROP3_PACK.minigames.failureSwitches;
function minigameSlotsForEvent(id) {
  const out = [];
  for (let slot = 0; slot < MG_SUCCESS.length; slot += 1) {
    if (MG_SUCCESS[slot] === id) out.push({ slot, outcome: 'success' });
    if (MG_FAILURE[slot] === id) out.push({ slot, outcome: 'failure' });
  }
  return out;
}

const MG_REQ_CACHE = new Map(); // slot -> [{scene, funcChunk, condChunk, dispatch}]
function minigameRequesters(slot) {
  if (MG_REQ_CACHE.has(slot)) return MG_REQ_CACHE.get(slot);
  const out = [];
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      if (!ins.some((i) => i.opcode === 23 && s8(i.operands[0]) === slot)) continue;
      for (const r of (refsToFunc(world).get(sceneId)?.get(fid) ?? [])) {
        out.push({ scene: sceneId, funcChunk: fid, condChunk: r.condChunk, dispatch: dispatchOptions(world, sceneId, r.condChunk) });
      }
    }
  }
  MG_REQ_CACHE.set(slot, out);
  return out;
}

// ---- producers (script + minigame) ----

const PROD_CACHE = new Map();
/** Script producers of a need plus, for minigame-latched event bits, the op23
 *  requester funcs. */
function producersFor(need) {
  const k = needKey(need);
  if (PROD_CACHE.has(k)) return PROD_CACHE.get(k);
  const out = [...producersOf(world, need)];
  if (need.kind === 'event') {
    for (const { slot } of minigameSlotsForEvent(need.id)) {
      for (const r of minigameRequesters(slot)) out.push({ ...r, op: 23, operands: [slot] });
    }
  }
  PROD_CACHE.set(k, out);
  return out;
}

function actionable(n) {
  if (n.kind === 'useitemArm') {
    // the item must first be acquired (a script producer), then armed by the
    // host item-menu verb; both halves are reachable.
    return producersFor(n).some((p) => p.dispatch && p.dispatch.length > 0)
      || producersFor({ kind: 'item', id: n.id }).some((p) => p.dispatch && p.dispatch.length > 0);
  }
  // ANY script/minigame writer counts — NOT just statically-dispatchable
  // ones. `dispatchOptions` only sees static doors/sprites/entry/cond-15, but
  // a scene's hotspots are routinely runtime-instantiated (entry scripts
  // populate game.doors/zones; scene 60's static `doors` is EMPTY yet its
  // runtime hotspot set is [5,6,7,8,9,10]). Requiring a static dispatch
  // scored E11's needs 418/419/421 (writers 60/F10,F12,F14 via chunks 8,10)
  // as inactionable, so the score saturated at 0 after `enter57 door5` set
  // the only counted need (420) and the remaining 7 walk steps died in the
  // width-capped FIFO lottery — no width/budget escalation can fix a
  // zero-gradient ranking. The verbs themselves were always offered live
  // (liveHotspotIds/openEdges); only the scorer was blind. Needs with NO
  // writer at all stay excluded (genuinely unreachable); the veto gates
  // (terminalGateOk, enterHopVerdicts) are unchanged and still audit hits.
  return producersFor(n).length > 0;
}

/** Recursive need collection: the site's own gates plus the gates of every
 *  producer cond chunk that could satisfy them, PLUS the gates of every
 *  in-engine op61 transition func that targets the site scene.
 *
 *  The transition-gate half is what makes walks derivable: scene 25 reaches
 *  scene 39 only through F15's op61(39), which cond chunk 5 gates behind
 *  event 292 (set by F14 behind the SAME chunk — knock twice). Without the
 *  transition gate in the need set, the beam never scores the knock-first
 *  state above its siblings and prunes the only walk (measured on ending 8:
 *  14 depths, thousands of states, best stuck at 23/35). The edges come purely
 *  from the scenario bytes (func-body op61 targets + cond-stream refs); every
 *  candidate step is still VM-executed and the terminal-enter gate still
 *  audits the last hop. */
export function collectNeeds(site, { maxDepth = 2 } = {}) {
  const seen = new Set();
  const needs = [];
  const queue = needsOfFunc(world, site.scene, site.funcChunk).map((n) => ({ ...n, depth: 0 }));
  const pushPreds = (sceneId, funcId, depth) => {
    for (const r of (refsToFunc(world).get(sceneId)?.get(funcId) ?? [])) {
      for (const p of r.preds) for (const n of predToNeeds({ code: p.code, operands: p.operands })) queue.push({ ...n, depth });
    }
  };
  // Transition gates: every in-engine op61 func targeting the site scene
  // contributes its dominating gate preds as depth-0 needs, so the beam
  // scores the knock-first states on a gated walk (scene 25 F15/op61(39)
  // needs event 292 from F14 behind the same chunk).
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      if (!ins.some((i) => i.opcode === 61 && i.operands[0] === site.scene)) continue;
      pushPreds(sceneId, fid, 0);
    }
  }
  while (queue.length) {
    const n = queue.shift();
    const key = needKey(n);
    if (seen.has(key)) continue;
    seen.add(key);
    needs.push(n);
    if (n.depth >= maxDepth) continue;
    for (const prod of producersFor(n)) pushPreds(prod.scene, prod.funcChunk, n.depth + 1);
  }
  return needs;
}

function unmet(needs, bank) { return needs.filter((n) => !needSatisfied(n, bank)); }
/** A need with a writer in the CURRENT scene whose gate already holds: one
 *  live verb can fire it now. Gates use the guardHolds convention shared
 *  with R3/terminalGate; verb liveness itself is proven by VM execution
 *  (a fizzling verb just yields no progress), never assumed here — this
 *  only ranks states. Entry-chunk writers are excluded (entry is not
 *  re-fireable in place). */
function fireableFrom(need, bank) {
  for (const prod of producersFor(need)) {
    if (prod.scene !== bank.mapId) continue;
    if (prod.condChunk === 0) continue;
    const refs = refsToFunc(world).get(prod.scene)?.get(prod.funcChunk) ?? [];
    const gate = refs.find((r) => r.condChunk === prod.condChunk);
    if ((gate ? gate.preds : []).every((p) => guardHolds({ code: p.code, operands: p.operands }, bank) !== false)) return true;
  }
  return false;
}
function scoreOf(needs, bank) {
  const miss = unmet(needs, bank).filter(actionable);
  // One-step reachability lookahead (E11): an unmet need that is fireable
  // from here does not count. Standing in scene 60 with 420 set can fire
  // door8/door10 now, while an enter60-first squatter missing 420 cannot
  // fire the 60->68 hop (F8 needs 420+421) no matter how many co-located
  // bits it collected — without this the prerequisite walk (57/56/58,
  // which holds no countable progress) is outranked at every depth until
  // the goal. Scores, pools, verbs and all veto gates are otherwise
  // untouched.
  return miss.filter((n) => !fireableFrom(n, bank)).length;
}

/**
 * TERMINAL-REACHING RULE (the RoP2 shape, adapted to RoP3 opcodes): a loader
 * `enter` (`loadMap`) may never be the step that reaches the ending unless a
 * static condition ref into the terminal func is fully satisfied by the final
 * step's two banks (before/after). A bare `{enter:N}` whose terminal fires in
 * the target scene's entry, with no satisfied dominating gate, is the
 * VM-accepts-but-wrong class this corpus previously shipped (every one of its
 * 1-step fixtures). A genuinely non-navigable MID-route hop is unaffected
 * (only the last step is audited).
 *
 * RoP3 terminals are op18 gameover sites (op95 gallery unlocks end idle with
 * the profile bit set); `derived.json` records scene/funcChunk/byteOffset per
 * ending. Gate predicates are the bank-carried codes (GATE_CODES from lib.mjs;
 * codes 10/11/13+ evaluate to null and never fail, exactly as the static
 * audit's guardHolds defines them). An unconditional entry ref (empty gate
 * list) passes vacuously — the single documented loader hop into an
 * entry-only scene is the only arrival the bytes allow.
 *
 * KNOWN BLIND SPOT (documented, not widened): a terminal func that CLEARS its
 * own gate bit mid-drain (scene 39 F1 clears event 61 after the slot-7
 * minigame failure latches it; scene 15 F32 clears select 74) leaves NEITHER
 * snapshot bank satisfying the gate. The gate therefore rejects such an
 * enter-terminal even when the mid-drain play was genuine gameplay (ending 8:
 * enter 39 + fail the minigame + die). That rejection is CORRECT for a loader
 * hop — a teleport plus a self-clearing gate is indistinguishable from a
 * fabrication at snapshot level — and the remedy is a real walk (reach the
 * scene through an in-engine op61 transition first), never a gate relaxation.
 */
export function terminalGateOk(sceneId, funcChunk, banks) {
  const refs = refsToFunc(world).get(sceneId)?.get(funcChunk) ?? [];
  return refs.some((r) => {
    const gates = r.preds.filter((p) => GATE_CODES.includes(p.code));
    return banks.some((b) => gates.every((p) => guardHolds({ code: p.code, operands: p.operands }, b) !== false));
  });
}

/**
 * PER-ENTER LOADER-HOP GATE (the RoP2 `enterHopVerdicts` shape, ported to
 * pack 3 — NOT copied blind; three adaptations, all load-bearing):
 *
 *  1. IN-ENGINE TRANSITION = op61, not op46. RoP3's deferred scene change is
 *     `op61 DEFERRED MAP: strh (u8 operand) -> _mapToLoad`
 *     (`src/packs/rop3/application/vm.js` case 61, `DEFERRED MAP _mapToLoad @0x4af40`,
 *     the note there says it reuses RoP2's op46 machinery verbatim): the func
 *     stores the pending map, emits `{type:'transition', via:'op61'}`, and
 *     `postDrain` enters it. A step whose bank.mapId changes with no `enter`
 *     action is therefore an op61 transition, exactly as an op46 one was.
 *  2. OPENING BASELINE. A fresh RoP3 game does not idle at scene 0:
 *     `loadMap(0)` + drain walks 0 -> 1 through an in-engine op61 transition
 *     (the drain emits `transition 0->1 via op61`), so every frozen route
 *     starts BEHIND one demonstrated transition with component {0, 1}. The
 *     verdicts below take the opening bank explicitly and credit that transit;
 *     without it R1 would veto all 21 frozen routes (each opens with an
 *     enter), and with it R1 is satisfied-but-live (a future opening that
 *     strands the game at 0 re-arms it).
 *  3. WALKABLE VIAS = door/sprite/edge per pack 3's `navGraph` (lib.mjs):
 *     `entry` (cond chunk 0, the loader itself) and raw `event`-via chunks
 *     (console verbs no cursor can click — e.g. scene 76 chunk 25, which has
 *     no `dispatchOptions` entry at all) never count, byte-for-byte the RoP2
 *     exclusion of raw `event`-via cond chunks.
 *
 * Rules (per enter, in order, from the route's own frozen steps):
 *  R1 WALK-FIRST: >= 1 in-engine op61 transition (opening transit included)
 *     precedes the FIRST enter. Hopping straight out of an unwalked opening
 *     is a teleport by construction.
 *  R2 NO-CHAIN: >= 1 in-engine transition between any two enters. A teleport
 *     landing does not extend the demonstrated walkable component.
 *  R3 NO-SATISFIED-DOOR/SPRITE/EDGE: no scripted door/sprite/edge op61 hop
 *     from the DEMONSTRATED component ({0, opening end} + every scene reached
 *     via an in-engine transition earlier in the route + the hop's own source
 *     scene) reaches the enter target with its gate satisfied by the PRE-HOP
 *     bank (step k-1's bank, or the opening bank for a step-0 enter —
 *     post-hop entry effects must not license the hop that caused them).
 *     Gate variants are OR-ed across the cond chunks that reference each op61
 *     func (the component reaches T if it reaches T through ANY door).
 *     Satisfiability uses guardHolds (`!== false`: codes 10/11/13+ evaluate
 *     to null and never fail, exactly as terminalGateOk treats them).
 *
 * `steps` are frozen-style [{action:{enter?}, bank, beforeMap}]; `openingBank`
 * is the bankView right after the opening drain. Returns per-enter verdicts
 * [{step, from, to, verdict:'LEGITIMATE'|'ILLEGITIMATE', reason}] — the reason
 * STATES WHY (transition counts, component set, static hops, gate values).
 */
export function walkHopGateVariants(fromScene, target) {
  // Static gate variants of every scripted door/sprite/edge op61 hop
  // fromScene -> target: [{via, ev, func, preds:[{code,operands}]}]. Pure
  // scenario bytes (navGraph classification + refsToFunc gates).
  const out = [];
  const graph = navGraph(world);
  const edges = (graph.byScene.get(fromScene) ?? []).filter((e) => e.target === target
    && (e.via === 'door' || e.via === 'sprite' || e.via === 'edge'));
  if (!edges.length) return out;
  const evs = new Set(edges.map((e) => (e.via === 'edge' ? null : e.ev)));
  const vios = new Map(); // condChunk ev -> via ('door'|'sprite'); null key = edge hops
  for (const e of edges) vios.set(e.via === 'edge' ? null : e.ev, e.via);
  for (const [fid, refs] of (refsToFunc(world).get(fromScene) ?? new Map())) {
    const ins = sceneFunctions(world).get(fromScene)?.get(fid);
    if (!Array.isArray(ins)) continue;
    if (!ins.some((i) => i.opcode === 61 && i.operands[0] === target)) continue;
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
export function enterHopVerdicts(steps, openingBank) {
  // Transitions mirror the replay lock: a bank.mapId change with no `enter`
  // action is an in-engine op61 transition (see _replay.mjs). The opening
  // 0 -> 1 transit is credited from the opening bank (adaptation 2 above).
  const verdicts = [];
  const baseTrans = openingBank && openingBank.mapId !== 0 ? 1 : 0;
  const baseComp = new Set([0]);
  if (openingBank) baseComp.add(openingBank.mapId);
  const isTrans = (k) => k > 0 && steps[k].bank.mapId !== steps[k - 1].bank.mapId
    && steps[k].action.enter === undefined;
  const transBefore = (k) => { let n = baseTrans; for (let j = 1; j < k; j++) if (isTrans(j)) n += 1; return n; };
  const demonstratedBefore = (k) => {
    const set = new Set(baseComp);
    for (let j = 1; j < k; j++) if (isTrans(j)) set.add(steps[j].bank.mapId);
    return set;
  };
  const holds = (preds, bank) => preds.every((p) => guardHolds({ code: p.code, operands: p.operands }, bank) !== false);
  const fmtPreds = (ps) => ps.map((p) => `cond${p.code}(${p.operands})`).join('&') || 'ungated';
  let prevEnter = -1;
  for (let k = 0; k < steps.length; k++) {
    const a = steps[k].action;
    if (!a || a.enter === undefined) continue;
    const S = steps[k].beforeMap;
    const T = a.enter;
    const nPrev = transBefore(k);
    const comp = demonstratedBefore(k);
    comp.add(S);
    // Nearest static hops for the reason string (gate-blind, any via).
    const graph = navGraph(world);
    const nearest = (graph.byScene.get(S) ?? []).filter((e) => e.target === T)
      .map((e) => `${e.via}${e.via === 'edge' ? `:slot${e.slot}` : `:ev${e.ev}`}`).join(',') || 'none';
    if (prevEnter === -1 && nPrev < 1) {
      verdicts.push({ step: k, from: S, to: T, verdict: 'ILLEGITIMATE', reason: `R1 walk-first violated: enter ${S}->${T} is the route's first locomotion with ${nPrev} prior in-engine op61 transitions (teleport out of the opening)` });
      prevEnter = k;
      continue;
    }
    if (prevEnter !== -1) {
      let between = 0;
      for (let j = prevEnter + 1; j < k; j++) if (isTrans(j)) between += 1;
      if (between < 1) {
        verdicts.push({ step: k, from: S, to: T, verdict: 'ILLEGITIMATE', reason: `R2 no-chain violated: enters at steps ${prevEnter} and ${k} with ${between} in-engine op61 transitions between (teleport chain)` });
        prevEnter = k;
        continue;
      }
    }
    const preBank = k === 0 ? openingBank : steps[k - 1].bank;
    const satisfied = [];
    for (const from of comp) {
      for (const v of walkHopGateVariants(from, T)) {
        if (holds(v.preds, preBank)) satisfied.push(`${from}-${v.via}${v.ev !== undefined && v.ev !== null ? v.ev : ''}/F${v.func}[${fmtPreds(v.preds)}]`);
      }
    }
    if (satisfied.length) {
      verdicts.push({ step: k, from: S, to: T, verdict: 'ILLEGITIMATE', reason: `R3 satisfied-door/sprite/edge violated: walkable component {${[...comp].sort((x, y) => x - y)}} reaches scene ${T} in the pre-hop bank via ${satisfied.join('; ')} (loader hop is a shortcut)` });
      prevEnter = k;
      continue;
    }
    const statics = [];
    for (const from of comp) {
      for (const e of (graph.byScene.get(from) ?? []).filter((e2) => e2.target === T)) statics.push(`${from}-${e.via}${e.ev !== undefined ? e.ev : ''}`);
    }
    verdicts.push({
      step: k, from: S, to: T, verdict: 'LEGITIMATE',
      reason: `walked ${nPrev} op61 transition(s) before hopping; no satisfied-gate door/sprite/edge hop from component {${[...comp].sort((x, y) => x - y)}} reaches ${T} in the pre-hop bank (static hops from component: ${statics.join(',') || 'none'}; hop out of ${S}: ${nearest})`,
    });
    prevEnter = k;
  }
  return verdicts;
}
/** Teleport-hit vetoes per ending (surfaced in derived.json, RoP2 shape). */
export const ENTER_GATE_REJECTS = new Map(); // endingId -> [{path, reason}]

/** Search-verb -> frozen-route action (the shape enterHopVerdicts audits). */
function verbToAction(verb) {
  switch (verb.kind) {
    case 'enter': return { enter: verb.scene };
    case 'door': return { door: verb.ev };
    case 'edge': return { edge: verb.slot };
    case 'useItem': return { useItem: verb.slot };
    case 'useChar': return { useChar: verb.char };
    case 'waitTimer': return { waitTimer: 'expire' };
    default: throw new Error(`verbToAction: ${JSON.stringify(verb)}`);
  }
}

// ---- legal facade ----

function applyVerb(session, verb) {
  switch (verb.kind) {
    case 'enter': session.loadMap(verb.scene); return;
    case 'door': session.inspect(verb.ev); return;
    case 'edge': session.moveEdge(verb.slot); return;
    case 'waitTimer': session.fireTimerExpiry(); return;
    case 'useItem': session.selectUseSlot(verb.slot); return;
    case 'useChar': session.selectUseChar(verb.char); return;
    default: throw new Error(`unknown verb ${JSON.stringify(verb)}`);
  }
}

/** Resolve non-branching waits to idle/terminal, choosing SELECT indices that
 *  satisfy unmet needs and minigame outcomes that latch a needed event bit. */
export function settle(session, needs, picks) {
  let steps = 0;
  for (;;) {
    if (session.error) throw new Error(`settle halt: ${session.error.message}`);
    if (steps++ > 6000) throw new Error(`settle stall: wait=${session.wait} map=${session.mapId}`);
    // dialogue (OK / counted-box frames), close-up, popup, engine waits and
    // queued frames: the shared player frame loop (lib.stepPlayerWait).
    if (stepPlayerWait(session)) continue;
    switch (session.wait) {
      case 'select': {
        const sel = session.select;
        let choice = 0;
        for (const n of needs) {
          if (n.kind === 'select' && sel.switchBase === (n.idx >> 2) && (n.idx & 3) < sel.options.length) { choice = n.idx & 3; break; }
        }
        picks.push(choice);
        answerSelect(session, choice);
        break;
      }
      case 'minigame': {
        const slot = session.pendingRequest.slot;
        let outcome = 'success';
        for (const n of needs) {
          if (n.kind !== 'event') continue;
          const hit = minigameSlotsForEvent(n.id).find((x) => x.slot === slot);
          if (hit) { outcome = hit.outcome; break; }
        }
        picks.push({ mg: outcome, slot });
        session.resolveMinigame({ id: slot, outcome });
        break;
      }
      case 'gameover': return { boundary: 'terminal', terminal: session.wait };
      case 'credits':
        // op30 staff-roll park (commit 044ee38): the interpreter holds
        // wait='credits' mid-chunk and ONLY the host seam resolveCredits()
        // (the staff-roll OK button, EventMgr_freeStaff @0x46120) resumes the
        // SAME chunk tail — every gallery op95 unlock sits behind one. A
        // credits park is therefore a non-branching wait like dialogue/popup,
        // never a terminal: resolve and keep draining.
        session.resolveCredits();
        break;
      default: return { boundary: 'idle' };
    }
  }
}

function freshStart() {
  const s = newSession(world);
  s.loadMap(0);
  const picks = [];
  settle(s, [], picks);
  return { session: s, picks };
}

export function goalCheck(session, target) {
  const eff = session.effects;
  for (let i = eff.length - 1; i >= 0; i -= 1) {
    const e = eff[i];
    if (e.type === 'gameover' && e.gameOverId === target) return { kind: 'gameover', gameoverId: target, effectIndex: i };
    if (e.type === 'ending' && e.endingId === target) return { kind: 'unlock', endingId: target, effectIndex: i };
  }
  return null;
}

// ---- search ----

export function searchEnding(target, opts = {}) {
  // NAV-FIRST pass (pack 2's edge: navBeamSearch runs a full-nav zero-enter
  // beam FIRST with maxDepth 16-18 and drainBudget 90000, ranking shortest
  // then richest). Pack 3 led every pass with loader enters, so teleport
  // lineages ate the width until the R1/R2/R3 vetoes killed them. This pass
  // spends zero loader hops (allowEnter:false) at maxDepth 16 / 30000 states
  // before the existing three enter-led passes run byte-identical below.
  // Veto gates (terminalGateOk, enterHopVerdicts, doomed-prune) are untouched.
  const nav = searchPass(target, {
    ...opts,
    maxDepth: Math.max(opts.maxDepth ?? 14, 16),
    budget: Math.max(opts.budget ?? 12000, 30000),
  }, { allowEnter: false, shortRich: true });
  if (nav) return nav;
  const first = searchPass(target, opts, {});
  if (first) return first;
  // Fallback passes for the E11/E17 shape (NOT the RoP2 C0
  // verify-and-continue defect — veto-and-continue below is present and
  // records rejects; the search continues past them). Two narrowings, both
  // in the SEARCH:
  // E11: static-actionability blindness (fixed at the root in actionable():
  // needs 418/419/421 have writers only via runtime-instantiated hotspots in
  // scene 60, so the old static-dispatch filter scored them inactionable and
  // the score saturated at 0 after `enter57 door5`). The doomed-prune
  // fallback below is retained as defense in depth: an R1/R2/R3 verdict is
  // fixed at hop time, so a state whose history already holds an
  // ILLEGITIMATE enter can never grow a legitimate route. No guard is
  // weakened — the same enterHopVerdicts that vetoes goal-hits only runs
  // earlier.
  // E17: walk-then-expire drowned by teleport chains. The arming hop IS in
  // the first-pass pool while the clock is disarmed (synthetic timer need ->
  // 37 op31/op33 producer scenes, d1 already offers 43 verbs), but the
  // score-flat walk lineage loses the width to chains the gate then vetoes
  // (378 R2 rejects in a single run). Pruning doomed lineages lets the walk
  // surface; the last fallback additionally keeps the static arming scenes
  // in the pool unconditionally (once the clock arms mid-search the
  // synthetic need is met and its producers drop out of the pool).
  // The first pass is byte-identical to the old search.
  const walk = searchPass(target, opts, { walkBias: true, pruneDoomed: true });
  if (walk) return walk;
  return searchPass(target, opts, { walkBias: true, pruneDoomed: true, extraEnters: TIMER_ARM_SCENES });
}

function searchPass(target, { width = 48, maxDepth = 14, budget = 12000, budgetMs = 60000, needsDepth = 2, log = false } = {}, { extraEnters = [], walkBias = false, pruneDoomed = false, allowEnter = true, shortRich = false } = {}) {
  const t0 = Date.now();
  const site = SITES.get(target)[0];
  const needs = collectNeeds(site, { maxDepth: needsDepth });
  // TIMER endings: every static ref into the site func is condition-chunk 3
  // (ROP3_CHUNKS.TIMER_GAME_OVER) — the only honest way to dispatch chunk 3 is
  // the chapter clock reaching zero (GameFrame_TimerGameOver @0x502e8). Require
  // an ARMED chapter clock so the beam seeks an op31/op33 producer and then the
  // `waitTimer` verb. (GameFrame_drawTimer dispatches the CURRENT scene's
  // chunk 3, so the search must also be standing in the site scene.)
  const siteRefs = refsToFunc(world).get(site.scene)?.get(site.funcChunk) ?? [];
  const timerEnding = siteRefs.length > 0 && siteRefs.every((r) => r.condChunk === 3);
  if (timerEnding && !needs.some((n) => n.kind === 'timer')) needs.push({ kind: 'timer', synthetic: true });
  const dist = distanceToScene(world, site.scene);
  const nearScenes = [...dist.entries()].sort((a, b) => a[1] - b[1]).slice(0, 8).map((x) => x[0]);
  const start = freshStart();
  const openingBank = bankView(start.session);
  if (goalCheck(start.session, target)) return { site, needs, steps: [], picks: start.picks, session: start.session, openingBank };

  const visited = new Map([[stateKey(start.session), 0]]);
  let frontier = [{ session: start.session, steps: [], picks: start.picks, score: scoreOf(needs, bankView(start.session)), enters: 0 }];

  for (let depth = 0; depth < maxDepth; depth += 1) {
    if (Date.now() - t0 > budgetMs) break;
    const next = [];
    for (const st of frontier) {
      const bank = bankView(st.session);
      const miss = unmet(needs, bank);
      const scenes = new Set([site.scene, ...nearScenes, ...extraEnters]);
      for (const n of miss) for (const prod of producersFor(n)) scenes.add(prod.scene);
      // NAV-FIRST: with allowEnter:false no loader hop is ever offered — the
      // beam walks doors/edges/clock verbs only (pack 2's zero-enter pass).
      const verbs = allowEnter ? [...scenes].map((sc) => ({ kind: 'enter', scene: sc })) : [];
      for (const h of liveHotspotIds(st.session, world)) verbs.push({ kind: 'door', ev: h });
      for (const e of openEdges(st.session)) verbs.push({ kind: 'edge', slot: e });
      if (st.session.game.timer2.limitMs > 0) verbs.push({ kind: 'waitTimer' });
      for (const n of miss) {
        if (n.kind === 'useitemArm') {
          for (let slot = 0; slot < st.session.game.itemSlots.length; slot += 1) {
            if (st.session.game.itemSlots[slot] === n.id) verbs.push({ kind: 'useItem', slot });
          }
        }
      }
      // Actor selection (QuickMenu_PassKey @0x89364 -> GameData_setUseChar
      // @0x4cb18): honest only as an item transfer — an armed item
      // (useData[0] >= 0) plus a roster-admitted actor (passChar bank
      // non-zero, the op26/27 counterpart of RoP2's op22 bank read by
      // getCountEnableChar mode 0; RoP3's own roster is getCountEnableChar
      // @0x4c98c over chars 0..9). Offered only for actor ids the CURRENT
      // scene's cond-7 gates demand, and never the already-active actor.
      if (Number.isInteger(st.session.game.useData?.[0]) && st.session.game.useData[0] >= 0) {
        for (const c of SCENE_USECHAR.get(st.session.mapId) ?? []) {
          if (c < 0 || c > 15) continue;
          if (bits2(bank.passChar, c) === 0) continue;
          if (bank.useDataChar === c) continue;
          verbs.push({ kind: 'useChar', char: c });
        }
      }

for (const verb of verbs) {
        let session; const picks = [];
        try {
          session = cloneSession(st.session);
          if (verb.kind === 'waitTimer') {
            assertTimerClockStep(session, (s) => { settle(s, needs, picks); });
          } else {
            applyVerb(session, verb);
          }
          settle(session, needs, picks);
        } catch (e) { if (log && verb.kind === 'waitTimer') console.log('   waitTimer rejected at map', st.session.mapId, e.message); continue; }
        const allPicks = [...st.picks, ...picks];
        const post = bankView(session);
        const key = stateKey(session);
        const steps = [...st.steps, { verb, bank: post, beforeMap: bank.mapId, picks: allPicks.slice(st.picks.length) }];
        const hit = goalCheck(session, target);
        if (hit) {
          if (verb.kind === 'enter' && !terminalGateOk(site.scene, site.funcChunk, [bankView(st.session), post])) {
            continue;
          }
          // PER-ENTER LOADER-HOP GATE (see enterHopVerdicts): a hit reached
          // through an early/chained/shortcut loader hop is a teleport,
          // however the VM replays it — veto so the beam keeps searching for
          // an honest walk. Vetoes are recorded in ENTER_GATE_REJECTS and
          // surfaced in derived.json (freeze.mjs).
          {
            const routeSteps = [...st.steps, { verb, bank: post, beforeMap: bank.mapId, picks: [] }]
              .map((s) => ({ action: verbToAction(s.verb), bank: s.bank, beforeMap: s.beforeMap }));
            const bad = enterHopVerdicts(routeSteps, openingBank).find((v) => v.verdict !== 'LEGITIMATE');
            if (bad) {
              if (!ENTER_GATE_REJECTS.has(target)) ENTER_GATE_REJECTS.set(target, []);
              ENTER_GATE_REJECTS.get(target).push({ path: routeSteps.map((s) => JSON.stringify(s.action)).join(' '), reason: bad.reason });
              continue;
            }
          }
          return { site, needs, steps, picks: allPicks, session, openingBank };
        }
        if (visited.has(key) && visited.get(key) <= depth + 1) continue;
        const enters = st.enters + (verb.kind === 'enter' ? 1 : 0);
        // DOOMED-LINEAGE PRUNE (always on, all passes): a path already
        // holding an ILLEGITIMATE enter can never grow a legitimate route —
        // every per-enter verdict (R1 prior transitions, R2 intervening
        // transitions, R3 pre-hop bank + demonstrated component) is fixed at
        // hop time from the path prefix, so later steps cannot repair it
        // (the terminal-enter audit is separate and only ever rejects).
        // This is load-bearing beyond width hygiene: the visited-dedup is
        // keyed by BANK, and a loader teleport lands on the identical bank
        // as an in-engine walk (banks don't record history — entering scene
        // 56 preserves the 420 set by door5 in 57, exactly like walking
        // edge2 there). In E11 the R2-doomed twin [enter57,door5,enter56]
        // is generated BEFORE the honest [enter57,door5,edge2] (enters sort
        // before walk verbs) and its bank-key shadows the walk arrival, so
        // the honest prefix never reaches depth 3 — measured, not theorized.
        // Dropping doomed states loses no legitimate route (freeze.mjs still
        // re-audits every frozen route) and vetoed hits are still recorded
        // above for the UNREACHED findings.
        {
          let doomed = st.doomed === true;
          if (!doomed && verb.kind === 'enter') {
            const routeSteps = [...st.steps, { verb, bank: post, beforeMap: bank.mapId, picks: [] }]
              .map((s) => ({ action: verbToAction(s.verb), bank: s.bank, beforeMap: s.beforeMap }));
            doomed = enterHopVerdicts(routeSteps, openingBank).some((v) => v.verdict !== 'LEGITIMATE');
          }
          if (doomed) continue;
        }
        // Register visited ONLY for pushed states: a dropped (doomed) path
        // must not poison its bank-key against an honest arrival (E11: the
        // doomed [enter57,door5,enter56] twin registered the (56,420) bank
        // before the honest [enter57,door5,edge2] was even generated).
        visited.set(key, depth + 1);
        next.push({ session, steps, picks: allPicks, score: scoreOf(needs, post), enters });
        if (visited.size > budget) break;
      }
      if (visited.size > budget) break;
    }
    if (!next.length) break;
    // "Shortest then richest" (pack 2's hit ranking, applied here as a
    // frontier tiebreak): among equal unmet-need scores the shorter lineage
    // wins, then the richer bank (more latched bits + carried items). Scores,
    // pools, verbs and all veto gates are untouched.
    const richnessOf = (st) => {
      const bank = st.steps.length ? st.steps[st.steps.length - 1].bank : null;
      if (!bank) return 0;
      let bits = 0;
      for (const arr of [bank.events, bank.select, bank.situ, bank.mission]) {
        for (const b of arr ?? []) { let x = b & 0xff; while (x) { bits += x & 1; x >>>= 1; } }
      }
      return bits + (bank.inventory?.length ?? 0);
    };
    next.sort((a, b) => a.score - b.score || (walkBias ? a.enters - b.enters : 0)
      || (shortRich ? (a.steps.length - b.steps.length || richnessOf(b) - richnessOf(a)) : 0));
    // NICHE the frontier by scene (round-robin over per-scene score order)
    // instead of a global top-W cut. The score counts terminal-gate needs,
    // so a prerequisite walk through scenes that hold no countable progress
    // is globally outranked by teleport squatters collecting co-located
    // needs cheaply — E11: the enter57/door5/edge2/door7 prefix (420 gates
    // the 60->68 sprite hop F8 alongside 421) vs enter60-first squatters
    // that reach score 1 by depth 3 but can never leave scene 60 (door6
    // fizzles without 420, and the enter57 they then need is R2-doomed).
    // Round-robin keeps every reached scene's best lineage alive while the
    // globally-best states are still taken first; scores, pools, verbs and
    // all veto gates are untouched.
    {
      const perScene = new Map();
      for (const n of next) {
        const k = n.session.mapId;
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
    if (log) console.log(`  E${target} d${depth + 1}: ${next.length} states, best ${frontier[0].score}/${needs.length}, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  return null;
}

// ---- CLI ----

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name, dflt) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : dflt; };
  const only = String(arg('only', 'all')) === 'all' ? [...Array(30).keys()] : String(arg('only')).split(',').map(Number);
  const width = Number(arg('width', 48));
  const budgetMs = Number(arg('budget-ms', 60000));
  const budget = Number(arg('budget', 12000));
  const needsDepth = Number(arg('needs-depth', 2));
  const maxDepth = Number(arg('max-depth', 14));
  const out = {};
  let reached = 0;
  for (const id of only) {
    if (!SITES.has(id)) { console.log(`E${id}: NO SITE`); out[id] = { status: 'NO-SITE' }; continue; }
    const t0 = Date.now();
    let r;
    try { r = searchEnding(id, { width, budget: budget, budgetMs, needsDepth, maxDepth, log: process.env.ROP3_VERBOSE === '1' }); }
    catch (e) { console.log(`E${id}: ERROR ${e.message}`); out[id] = { status: 'ERROR', message: e.message }; continue; }
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    if (!r) { console.log(`E${id}: UNREACHED (${secs}s, ${collectNeeds(SITES.get(id)[0]).length} needs)`); out[id] = { status: 'UNREACHED' }; continue; }
    reached += 1;
    const pathStr = r.steps.map((s) => (s.verb.kind === 'enter' ? `enter${s.verb.scene}` : s.verb.kind === 'door' ? `door${s.verb.ev}` : s.verb.kind === 'edge' ? `edge${s.verb.slot}` : s.verb.kind === 'useItem' ? `useItem${s.verb.slot}` : s.verb.kind === 'useChar' ? `useChar${s.verb.char}` : s.verb.kind)).join(' ');
    console.log(`E${id}: REACHED ${r.steps.length} steps (${secs}s) scene${r.site.scene} ${pathStr}`);
    out[id] = { status: 'REACHED', steps: r.steps.length, site: r.site };
  }
  console.log(`reached ${reached}/${only.length}`);
  fs.writeFileSync(path.join(HERE, 'derived-probe.json'), JSON.stringify(out, null, 1) + '\n');
}



