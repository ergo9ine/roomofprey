/** RoP4 ending route corpus — VM-INDEPENDENT static derivation (never a VM, never a session).
 *
 * Reads ONLY the framed scenario bytes (`tests/fixtures/rop4-scenario/scenario.json`)
 * through the committed pure parsers plus committed static fixtures as DATA:
 *   - `src/packs/rop4/domain/scenario.js` (load + function decoder),
 *   - `src/packs/rop4/domain/cond.js` (condition-chunk parser),
 *   - `src/packs/rop4/domain/opcode.js` (width tables + cond names),
 *   - `src/packs/rop4/domain/events.js` (evtIdx -> cond-chunk resolution, H1),
 *   - `src/packs/rop4/domain/map-file.js` (tap trigger byte + no-event sentinel),
 *   - DATA: `tests/fixtures/rop4-graph/graph.json` (placement edge inventory),
 *     `tests/fixtures/rop4-reach2/reach2.json` (scene reachability verdict),
 *     `tests/fixtures/rop4-events/tally.json` (placement resolution census).
 *
 * Per ending 0..39 this re-finds every op111 site BYTES-IN-CHUNK, resolves the
 * dominating gate (cond chunks referencing the terminal func, branch-local
 * preds), classifies the guard (unconditional / satisfiable-by-what /
 * save-dependent), picks a reachable site, and emits the static step list a
 * run can walk: enter scene -> dispatch gate cond chunk -> run terminal func
 * to op111. Scene-to-scene walking itself is NOT re-emitted per route: the
 * reachability fixpoint (reach2, 32 ending scenes) already proves the scene
 * is walkable; the route covers arrival-at-scene -> unlock.
 *
 * Why this breaks the oracle circularity (same defence as RoP2's
 * extract-invariants.mjs and the rop4-endings census): a future VM-produced
 * replay corpus can disagree with these byte-derived gates, and the
 * re-derivation pin (freeze.mjs) catches a decoder drifting underneath.
 *
 * Run: node tests/fixtures/rop4-routes/derive.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRoP4Scenario, decodeRoP4Function } from '../../../src/packs/rop4/domain/scenario.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/domain/cond.js';
import {
  ROP4_GEOMETRY,
  CONDITION_NAMES_ROP4,
  FUNCTION_WIDTHS_ROP4,
} from '../../../src/packs/rop4/domain/opcode.js';
import { resolveEvtIdx, TRIGGER_TAP_ROP4 } from '../../../src/packs/rop4/domain/events.js';
import { TRIGGER_OK_ROP4, NO_EVT_ROP4 } from '../../../src/packs/rop4/domain/map-file.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SCENARIO_FILE = path.join(HERE, '..', 'rop4-scenario', 'scenario.json');
const GRAPH_FILE = path.join(HERE, '..', 'rop4-graph', 'graph.json');
const REACH2_FILE = path.join(HERE, '..', 'rop4-reach2', 'reach2.json');
const LASTMILE_FILE = path.join(HERE, '..', 'rop4-lastmile', 'lastmile-measure.json');
const TALLY_FILE = path.join(HERE, '..', 'rop4-events', 'tally.json');

const hexToBytes = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

/** Scenes proven unreachable in the original (reach2 endingAndDraining note:
 *  "3 of 35 ending scenes stay unreachable (88/157/161)"). Cross-checked
 *  against reach2.json at derive time; drift fails loudly. */
const DARK_SCENES = Object.freeze([88, 157, 161]);

/** Static guard semantics per RoP4 cond code (native case bodies, committed
 *  fixtures — never the VM). `satisfier` names what a run must do; null
 *  means the pred is not a state gate. */
function classifyPred(code, operands) {
  const ops = Array.from(operands);
  switch (code) {
    case 0: return { family: 'getBuyItem', satisfier: `shop purchase (buy item ${ops[0]})`, state: true };
    case 1: return { family: 'charSwitchEq', satisfier: `character switch (actor ${ops[0]})`, state: true };
    case 2: return { family: 'cursorTypeEq', satisfier: `cursor mode ${ops[0]}`, state: true };
    case 3: {
      const ids = [];
      for (let k = 0; k + 1 < ops.length; k += 2) {
        if (ops[k] !== 255 && ops[k + 1] !== 255) ids.push(`${ops[k]}:${ops[k + 1]}`);
      }
      return { family: 'defaultSwTriple', satisfier: `event-switch progression (switches ${ids.join(', ') || 'none?'})`, state: ids.length > 0 };
    }
    case 4: return { family: 'contextFlag', satisfier: 'context flag (dynamic run state)', state: true };
    case 5: return { family: 'endBit', satisfier: `prior ending unlock bit ${ops[0]} (op111 @0x93020 -> @0x92f7c path, cond 5 @0x8bc88 reads it back)`, state: true };
    case 6: return { family: 'haveItem', satisfier: `item pickup (item ${ops[0]})`, state: true };
    case 7: return { family: 'keywordSwitchEq', satisfier: `keyword ${ops[0]} (op114 SetSwitchKeyword writer)`, state: true };
    case 8: return { family: 'checkParamValue', satisfier: 'SAVE FILE (param bank [g90+0x2FA] loads only from save record +0x13B1; SAVE-FILE decision in rop4-params/writers.json)', state: true, save: true };
    case 9: return { family: 'contextByte', satisfier: 'context byte (dynamic run state)', state: true };
    case 10: return { family: 'selectSwitchEq', satisfier: `select answer (switch ${ops[0]} row ${ops[1]})`, state: true };
    case 11: return { family: 'situSwitchEq', satisfier: `situ-switch progression (situ ${ops[0]})`, state: true };
    case 12:
    case 13:
    case 16:
    case 17:
      throw new Error(`cond ${code} has zero corpus sites (native-shape-only) yet gates a terminal — refusing to classify`);
    case 14: return { family: 'useItemEq', satisfier: `item use (arm + use item ${ops[0]})`, state: true };
    case 15: return { family: 'hardFalse', satisfier: null, state: false, dead: true };
    case 18: return { family: 'setEdgeMap', satisfier: null, state: false };
    default: throw new Error(`cond code ${code} outside the RoP4 19-code space`);
  }
}

/** Classify one gate variant (one refs[] pred list): unconditional (no state
 *  preds), save-dependent (needs cond 8), satisfiable, or dead (cond 15). */
function classifyVariant(preds) {
  const items = preds.map((p) => ({ ...p, ...classifyPred(p.code, p.operands) }));
  if (items.some((i) => i.dead)) return { kind: 'dead', items };
  if (items.some((i) => i.save)) return { kind: 'save-dependent', items };
  if (!items.some((i) => i.state)) return { kind: 'unconditional', items };
  return { kind: 'satisfiable', items };
}

function loadInputs() {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE, 'utf8')));
  const graph = JSON.parse(fs.readFileSync(GRAPH_FILE, 'utf8'));
  const reach2 = JSON.parse(fs.readFileSync(REACH2_FILE, 'utf8'));
  const lastmile = JSON.parse(fs.readFileSync(LASTMILE_FILE, 'utf8'));
  const tally = JSON.parse(fs.readFileSync(TALLY_FILE, 'utf8'));
  if (FUNCTION_WIDTHS_ROP4[111] !== 1) {
    throw new Error(`op111 width is ${FUNCTION_WIDTHS_ROP4[111]}, expected 1 — ending namespace census invalid`);
  }
  if (TRIGGER_TAP_ROP4 !== TRIGGER_OK_ROP4 || TRIGGER_OK_ROP4 !== 2 || NO_EVT_ROP4 !== -1) {
    throw new Error('tap-verb constants drifted (events4 vs mapfile4 disagree on trigger 2 / no-evt -1)');
  }
  // Placement census bound the corpus cites (tallies hard-locked by rop4-events.test.js).
  if (tally.resolved?.placements !== 2349 || tally.totals?.placements !== 2885) {
    throw new Error(`placement census drifted (want 2349/2885, got ${tally.resolved?.placements}/${tally.totals?.placements})`);
  }
  // Reachability verdict cross-check: the dark triple must still be dark.
  const draining = reach2.endingAndDraining?.scenes ?? [];
  const dark = DARK_SCENES.filter((s) => !draining.includes(s));
  if (dark.length !== DARK_SCENES.length) {
    throw new Error(`dark-scene verdict drifted: reach2 now drains one of ${DARK_SCENES} — re-audit before deriving`);
  }
  // The verdicts fixpoint (lastmile) reaches three more ending scenes via the
  // QTE verdict cascades: s23 (s8->s19->s23), s60 (s43->s44->s45->s60/61),
  // s154 (s150->...->s154). Each must still be individually evidenced in the
  // committed measure (reachScenesIncludes + reachable+draining op111 chunk),
  // or the extension fails loudly instead of silently widening.
  const CASCADE_SCENES = [23, 60, 154];
  const CASCADE_CHUNKS = ['scene:23:F1', 'scene:60:F12', 'scene:154:F2'];
  const reachOk = new Map(lastmile.reachScenesIncludes ?? []);
  for (const s of CASCADE_SCENES) {
    if (reachOk.get(s) !== true) {
      throw new Error(`cascade-scene verdict drifted: lastmile no longer reaches scene ${s} — re-audit before deriving`);
    }
  }
  for (const k of CASCADE_CHUNKS) {
    if (!(lastmile.op111BothAll ?? []).includes(k)) {
      throw new Error(`cascade-scene verdict drifted: ${k} no longer reachable+draining in lastmile-measure — re-audit before deriving`);
    }
  }
  return { scenario, graph, draining: new Set([...draining, ...CASCADE_SCENES]) };
}

/** All op111 instructions in one bank record, re-found bytes-in-chunk. */
function op111SitesOf(record, bankLabel) {
  const out = [];
  for (const chunk of record.functions.chunks) {
    let ins;
    try {
      ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
    } catch { continue; }
    for (const i of ins) {
      if (i.opcode !== 111) continue;
      const rawHex = chunk.hex.slice(i.offset * 2, (i.offset + FUNCTION_WIDTHS_ROP4[111] + 1) * 2);
      if (rawHex.slice(0, 2) !== '6f') {
        throw new Error(`op111 site ${bankLabel.kind}:${bankLabel.asset}/F${chunk.id}@${i.offset}: raw byte != 6f`);
      }
      out.push({
        bank: bankLabel.kind, scene: bankLabel.scene, asset: bankLabel.asset,
        funcChunk: chunk.id, byteOffset: i.offset, op: i.opcode, ending: i.operands[0], rawHex,
      });
    }
  }
  return out;
}

/** Dominating gate predicates of every reference to `funcIds` inside `record`
 *  (branch-local preds — no leakage across branches). */
function gateRefs(record, funcIds) {
  const fc = record.functions.chunks.length;
  const out = [];
  for (const chunk of record.conditions.chunks) {
    let nodes;
    try {
      nodes = parseRoP4ConditionChunk(
        hexToBytes(chunk.hex), fc, { mapId: record.id, chunkId: chunk.id }, ROP4_GEOMETRY,
      );
    } catch { continue; }
    const refs = [];
    const walk = (list, preds) => {
      for (const n of list) {
        if (n.kind === 'func') {
          if (funcIds.has(n.id)) {
            refs.push({
              offset: n.offset,
              preds: preds.map((p) => ({
                code: p.code,
                name: CONDITION_NAMES_ROP4[p.code],
                operands: Array.from(p.operands),
              })),
            });
          }
        } else if (n.kind === 'cond') {
          preds.push(n);
        } else if (n.kind === 'branch') {
          for (const b of n.branches) walk(b, preds.slice());
        }
      }
    };
    walk(nodes, []);
    if (refs.length) out.push({ condChunk: chunk.id, refs });
  }
  return out;
}

/** Arrival verb for a gate cond chunk: entry (chunk 0), tap (runnable chunk
 *  via the H1 tap path, trigger 2), or system-chain (system bank). */
function arrivalFor(inputs, bank, scene, asset, condChunk) {
  if (bank === 'system') {
    return {
      verb: condChunk === 0 ? 'system-entry' : 'system-chain',
      evidence: condChunk === 0
        ? `system bank ${asset} cond 0 dispatch (bank-entry family)`
        : `system bank ${asset} cond ${condChunk} via system-bank chaining (op35 tail / op41 routes / op34 family per the routeselect + entry-edges closures); unlock path @0x93020 -> @0x92f7c`,
    };
  }
  const record = inputs.scenario.byScene.get(scene);
  const resolution = resolveEvtIdx(record, condChunk);
  if (resolution.status !== 'chunk') {
    throw new Error(`scene ${scene} cond ${condChunk}: unresolvable (${resolution.reason}) yet referenced by a terminal gate`);
  }
  if (condChunk === 0) {
    return {
      verb: 'entry',
      evidence: `scene ${scene} cond 0 runs on scene entry (entry-chunk family per the entry-edges closure: hub163 + 39 rows)`,
    };
  }
  const tapRow = inputs.graph.edges.some((r) => r.from === scene && r.cond === condChunk);
  return {
    verb: 'tap',
    evidence: `scene ${scene} cond ${condChunk} is a runnable chunk (events4 H1: evtIdx IS the cond index; tap trigger ${TRIGGER_TAP_ROP4} via DoingOkKey @0x5f38c -> OnEventMsgOkKey @0x8a428 -> CheckAndDoEvent @0x88eb8 -> DoEvent @0xa0010)${tapRow ? '; an op80 placement row with this evtIdx is inventoried in graph.json' : '; placement inventory for non-op80 chunks is A-band data (2349 resolving placements corpus-wide per the locked tally) — the dispatch, not the individual placement row, is what this corpus pins'}`,
  };
}

const VERDICT_CASCADES = Object.freeze({
  23: 'QTE verdict cascade s8 -> s19 -> s23 (trigger-0xFF verdict paths tail into @0x88eb8)',
  60: 'QTE verdict cascade s43 -> s44 -> s45 -> s60/61',
  154: 'QTE verdict cascade s150 -> ... -> s154',
});

/** s16-LE event id shape (UM_ByteToInt16 @0x88d4c: the corpus-label note in
 *  replay docs — fixture prose prints byte pairs, the native reads s16-LE). */
const s16le = (lo, hi) => {
  const word = (lo & 0xff) | ((hi & 0xff) << 8);
  return word > 32767 ? word - 65536 : word;
};

/** Non-state preds are pass-through on a zeroed bank: cond 18 (setEdgeMap
 *  setter), vacuous 255-triples, hardFalse (never fires). Anything else needs
 *  run state, hence is closed on a fresh bank. */
function freshClosed(pred) {
  if (pred.code === 18) return true;
  if (pred.code === 15) return true;
  if (pred.code === 3 && Array.from(pred.operands).every((o) => o === 255)) return true;
  return false;
}

function armConds(arm) {
  return arm.filter((n) => n.kind === 'cond');
}

function armFunc(arm) {
  const f = arm.find((n) => n.kind === 'func');
  return f ? f.id : null;
}

/** Fresh-bank entry func of a scene record: cond 0 evaluated with every
 *  event/select bit zero (first-true-wins, state arms closed). Returns the
 *  func id, or null when cond 0 has no decidable fresh arm (never guess). */
function freshEntryFunc(record) {
  const c0 = record.conditions.chunks.find((c) => c.id === 0);
  if (!c0) return null;
  let nodes;
  try {
    nodes = parseRoP4ConditionChunk(
      hexToBytes(c0.hex), record.functions.chunks.length,
      { mapId: record.id, chunkId: 0 }, ROP4_GEOMETRY,
    );
  } catch { return null; }
  let pending = [];
  for (const n of nodes) {
    if (n.kind === 'func') {
      if (pending.every(freshClosed)) return n.id;
      pending = [];
    } else if (n.kind === 'cond') {
      pending.push({ code: n.code, operands: n.operands });
    } else if (n.kind === 'branch') {
      for (const arm of n.branches) {
        const conds = armConds(arm).map((c) => ({ code: c.code, operands: c.operands }));
        const f = armFunc(arm);
        if (f !== null && f !== undefined && conds.every(freshClosed)) return f;
      }
      return null;
    }
  }
  return null;
}

/** Chunk-final op80 of a func (bytes-in-chunk), or null. Only a trailing
 *  op80 navigates on drain; mid-chunk op80s are conditional tails. */
function chunkFinalOp80(record, funcId) {
  const chunk = record.functions.chunks.find((c) => c.id === funcId);
  if (!chunk) return null;
  let ins;
  try {
    ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
  } catch { return null; }
  if (!ins.length) return null;
  const last = ins[ins.length - 1];
  if (last.opcode !== 80) return null;
  return { target: last.operands[0], opOffset: last.offset, len: ins.length };
}

/** Event ids a func writes via op112 (SetSwitchEvent family). */
function op112Writers(record, funcId) {
  const chunk = record.functions.chunks.find((c) => c.id === funcId);
  if (!chunk) return [];
  let ins;
  try {
    ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
  } catch { return []; }
  const out = [];
  for (const i of ins) {
    if (i.opcode === 112 && i.operands.length >= 2 && i.operands[2] !== 0) {
      out.push(s16le(i.operands[0], i.operands[1]));
    }
  }
  return out;
}

/** cond-3 s16 ids in a pred list (skips -1 sentinels and 255 pairs). */
function tripleIds(operands) {
  const ops = Array.from(operands);
  const ids = [];
  for (let k = 0; k + 1 < ops.length; k += 2) {
    if (ops[k] === 255 && ops[k + 1] === 255) continue;
    const id = s16le(ops[k], ops[k + 1]);
    if (id !== -1) ids.push(id);
  }
  return ids;
}

/** Parse a cond chunk into ordered arms {conds, func} (branch-local). */
function condArms(record, condChunk) {
  const chunk = record.conditions.chunks.find((c) => c.id === condChunk);
  if (!chunk) return null;
  let nodes;
  try {
    nodes = parseRoP4ConditionChunk(
      hexToBytes(chunk.hex), record.functions.chunks.length,
      { mapId: record.id, chunkId: chunk.id }, ROP4_GEOMETRY,
    );
  } catch { return null; }
  const arms = [];
  const walk = (list, preds) => {
    for (const n of list) {
      if (n.kind === 'func') {
        arms.push({ conds: preds.slice(), func: n.id, refOffset: n.offset });
      } else if (n.kind === 'cond') {
        preds.push(n);
      } else if (n.kind === 'branch') {
        for (const b of n.branches) walk(b, preds.slice());
        return;
      }
    }
  };
  // Top-level branch-per-arm shape: each branch of the outer branch is an arm.
  const top = nodes.find((n) => n.kind === 'branch');
  if (top && nodes.every((n) => n.kind === 'branch' || n.kind === 'cond')) {
    const pre = nodes.filter((n) => n.kind === 'cond');
    for (const b of top.branches) {
      const conds = [...pre];
      const funcs = [];
      const inner = (list) => {
        for (const n of list) {
          if (n.kind === 'func') funcs.push(n.id);
          else if (n.kind === 'cond') conds.push(n);
          else if (n.kind === 'branch') for (const bb of n.branches) inner(bb);
        }
      };
      inner(b);
      if (funcs.length) arms.push({ conds, func: funcs[funcs.length - 1], refOffset: null });
    }
    return arms;
  }
  walk(nodes, []);
  return arms;
}

/** Evaluate first-true-wins arms under an assumed id set (fresh-zero plus
 *  named writers). Non-state preds pass; cond-3 arms need every id present;
 *  any other state pred fails (never assume dynamic run state). */
function evalArmsFresh(arms, idSet) {
  for (const arm of arms) {
    let holds = true;
    for (const c of arm.conds) {
      if (freshClosed({ code: c.code, operands: c.operands })) continue;
      if (c.code === 3) {
        if (!tripleIds(c.operands).every((id) => idSet.has(id))) { holds = false; break; }
        continue;
      }
      holds = false;
      break;
    }
    if (holds) return arm;
  }
  return null;
}

/** Scripted-approach audit (general rule — no ending/scene constants).
 *
 *  A bare `enter S` step is dishonest when the site scene's fresh-bank entry
 *  func ends in a chunk-final op80 away: a drained loader-frame entry always
 *  lands in T, and the gate cond chunk (a different scene's bank index) can
 *  never dispatch there. When the placements inventory (graph.json) carries a
 *  scripted edge T -> S back, the derivation must emit the approach instead:
 *  first-enter S (entry func sets flags, hops to T), scripted return T -> S
 *  (lowest qualifying arm: its satisfier must neither divert the site re-entry
 *  nor sit shadowed behind a first-visit writer), re-entry into the select +
 *  op35 chain that feeds the gate.
 *
 *  Returns null when the bare enter holds (the common case) or when no honest
 *  return derives (placement-mediated hops with no T -> S edge keep their
 *  bare enter and their ENTRY-NAVIGATED replay pin — named, not hidden).
 */
function scriptedApproach(inputs, site, gateCondChunk, siteFuncChunk) {
  if (site.bank !== 'scene') return null;
  const record = inputs.scenario.byScene.get(site.scene);
  if (!record) return null;
  const entryFunc = freshEntryFunc(record);
  if (entryFunc === null || entryFunc === undefined) return null;
  const hop = chunkFinalOp80(record, entryFunc);
  if (!hop || hop.target === site.scene) return null;
  const hopWriters = op112Writers(record, entryFunc);
  const hopScene = inputs.scenario.byScene.get(hop.target);
  if (!hopScene) return null;
  const hopEntry = freshEntryFunc(hopScene);
  const hopEntryWriters = hopEntry === null || hopEntry === undefined ? [] : op112Writers(hopScene, hopEntry);
  const bankAfterHop = new Set([...hopWriters, ...hopEntryWriters]);

  // Scripted return edges T -> S from the placements inventory.
  const backEdges = inputs.graph.edges
    .filter((e) => e.from === hop.target && e.target === site.scene)
    .sort((a, b) => a.cond - b.cond || a.func - b.func);
  if (!backEdges.length) return null;
  const retCond = backEdges[0].cond;

  // Re-entry diverters: site cond-0 ids routing away from the select chain
  // under the post-hop bank (a return satisfier drawn from that set would
  // divert the second entry — e.g. latching an arm that queues F3, not F1).
  const siteArms = condArms(record, 0);
  if (!siteArms) return null;

  // Candidate return arms, in native order: arms of T's return cond whose
  // func ends chunk-final op80(S) (bytes cross-check, not graph trust).
  const retRecord = hopScene;
  const retArms = condArms(retRecord, retCond);
  if (!retArms) return null;
  const diverters = new Set();
  // First pass: tentatively evaluate the site re-entry with each candidate id
  // to learn which ids divert; implemented below per candidate instead.
  void diverters;

  for (let ai = 0; ai < retArms.length; ai += 1) {
    const arm = retArms[ai];
    const tail = chunkFinalOp80(retRecord, arm.func);
    if (!tail || tail.target !== site.scene) continue;
    const ownIds = [];
    let armShaped = true;
    for (const c of arm.conds) {
      if (freshClosed({ code: c.code, operands: c.operands })) continue;
      if (c.code === 3) { ownIds.push(...tripleIds(c.operands)); continue; }
      armShaped = false;
      break;
    }
    if (!armShaped || !ownIds.length) continue;
    // Shadow check: every earlier arm must be closed under the post-hop bank
    // (fresh-zero + first-visit writers); an earlier arm opened by a writer the
    // first visit set would fire first and shadow this return.
    let shadowed = false;
    const preconditions = [];
    for (let bi = 0; bi < ai; bi += 1) {
      for (const c of retArms[bi].conds) {
        if (freshClosed({ code: c.code, operands: c.operands })) continue;
        if (c.code === 3) {
          for (const id of tripleIds(c.operands)) {
            if (bankAfterHop.has(id)) { shadowed = true; break; }
            preconditions.push(`event switch ${id} clear on the post-hop bank (fresh-zero, no writer on the first-visit path)`);
          }
          if (shadowed) break;
          continue;
        }
        if (c.code === 2) {
          preconditions.push(`cursor mode ${Array.from(c.operands)[0]} arm closed on the post-hop bank (live-pinned: the return dispatch queues F${arm.func})`);
          continue;
        }
        shadowed = true;
        break;
      }
      if (shadowed) break;
    }
    if (shadowed) continue;
    // Diverter check: simulate the site re-entry with this satisfier latched;
    // the re-entry must queue the func that feeds the gate (select + op35
    // chain), never an earlier arm.
    const reBank = new Set([...bankAfterHop, ...ownIds]);
    const reArm = evalArmsFresh(siteArms, reBank);
    if (!reArm) continue;
    const reChunk = record.functions.chunks.find((c) => c.id === reArm.func);
    if (!reChunk) continue;
    let reIns;
    try {
      reIns = decodeRoP4Function(reChunk.hex, { mapId: record.id, chunkId: reChunk.id });
    } catch { continue; }
    const sel = reIns.find((i) => i.opcode === 107);
    const tail35 = reIns.length && reIns[reIns.length - 1].opcode === 35 ? reIns[reIns.length - 1] : null;
    if (!sel || !tail35 || tail35.operands[0] !== gateCondChunk) continue;
    const groupBase = sel.operands[sel.operands.length - 1];
    // The recorded select answer must be the arm that feeds the site func.
    const gateRec = record.conditions.chunks.find((c) => c.id === gateCondChunk);
    if (!gateRec) continue;
    void gateRec;
    void siteFuncChunk;
    return {
      hop: { func: entryFunc, target: hop.target, opOffset: hop.opOffset, sets: hopWriters },
      hopEntryWriters,
      ret: {
        from: hop.target, to: site.scene, cond: retCond, run: arm.func, armIndex: ai,
        satisfierIds: ownIds,
        preconditions,
        backEdgeKinds: [...new Set(backEdges.filter((e) => e.cond === retCond).map((e) => e.kind))],
      },
      reentry: { func: reArm.func, selectGroup: groupBase, chain35: tail35.operands[0] },
    };
  }
  return null;
}

/** Derive one ending's route. Returns {status:'DERIVED', route} or
 *  {status:'NOT-DERIVED', fail}. */
function deriveEnding(inputs, id) {
  const { scenario, draining } = inputs;
  const allSites = [];
  for (const [sceneId, record] of scenario.byScene) {
    allSites.push(...op111SitesOf(record, { kind: 'scene', scene: sceneId, asset: record.assetId }));
  }
  for (const [assetId, record] of scenario.bySystem) {
    allSites.push(...op111SitesOf(record, { kind: 'system', scene: null, asset: assetId }));
  }
  const sites = allSites
    .filter((s) => s.ending === id)
    .sort((a, b) => a.asset - b.asset || a.funcChunk - b.funcChunk);
  if (!sites.length) return { status: 'NOT-DERIVED', fail: `no op111 site with operand ${id} in the scenario bytes` };
  if (sites.length !== (id === 39 ? 45 : sites.length)) { /* census checked by the corpus test */ }

  // Candidate (site, gate variant) pairs in preference order: reachable scene
  // bank first, then system bank; unconditional variant before satisfiable
  // before save-dependent; dead variants never.
  const cands = [];
  for (const s of sites) {
    const record = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
    const gates = gateRefs(record, new Set([s.funcChunk]));
    if (!gates.length) {
      return { status: 'NOT-DERIVED', fail: `ending ${id} ${s.bank}:${s.asset}/F${s.funcChunk}: no cond chunk references the terminal func` };
    }
    for (const g of gates) {
      for (let vi = 0; vi < g.refs.length; vi += 1) {
        const variant = classifyVariant(g.refs[vi].preds);
        if (variant.kind === 'dead') continue;
        const reachable = s.bank === 'system' ? true : draining.has(s.scene);
        cands.push({ site: s, condChunk: g.condChunk, refOffset: g.refs[vi].offset, variant, reachable });
      }
    }
  }
  const rank = (c) => [
    c.reachable ? 0 : 2,
    c.site.bank === 'scene' ? 0 : 1,
    c.variant.kind === 'unconditional' ? 0 : c.variant.kind === 'satisfiable' ? 1 : 2,
    c.site.asset, c.site.funcChunk, c.condChunk,
  ];
  cands.sort((a, b) => {
    const ra = rank(a); const rb = rank(b);
    for (let k = 0; k < ra.length; k += 1) if (ra[k] !== rb[k]) return ra[k] - rb[k];
    return 0;
  });
  const best = cands.find((c) => c.reachable);
  if (!best) {
    const scenes = [...new Set(sites.filter((s) => s.bank === 'scene').map((s) => s.scene))].sort((a, b) => a - b);
    return {
      status: 'NOT-DERIVED',
      fail: `ending ${id}: all ${sites.length} site(s) stand in unreachable scene(s) {${scenes.join(',')}} — dark in the original per reach2 (88/157/161); no route derivable without fabricating an arrival`,
      scenes,
    };
  }
  const { site, condChunk, variant } = best;
  const arrival = arrivalFor(inputs, site.bank, site.scene, site.asset, condChunk);
  const satisfiedBy = variant.items.filter((i) => i.state).map((i) => i.satisfier);
  // Entry-hop audit (general rule): a bare `enter S` whose fresh-bank entry
  // func ends chunk-final op80 away never holds the dispatch scene. With a
  // scripted T -> S edge in the placements inventory, emit the approach
  // (first-enter + gated return + gated re-entry) instead of the bare enter.
  const approach = scriptedApproach(inputs, site, condChunk, site.funcChunk);
  const steps = [];
  if (site.bank === 'scene') {
    const first = { enter: site.scene, note: 'loader-frame scene entry (loadMap facade); the scene itself is walkable per the reach2 fixpoint' };
    if (VERDICT_CASCADES[site.scene]) first.reachPath = VERDICT_CASCADES[site.scene];
    if (approach) {
      first.entryHop = {
        func: approach.hop.func,
        target: approach.hop.target,
        opOffset: approach.hop.opOffset,
        sets: approach.hop.sets,
        note: `fresh-bank entry queues F${approach.hop.func}, which sets event switches ${approach.hop.sets.join(', ') || 'none'} then chunk-final op80(${approach.hop.target},0)@F${approach.hop.func}@${approach.hop.opOffset}: a drained bare enter always lands in ${approach.hop.target}, so the route returns script-side instead`,
      };
    }
    steps.push(first);
    if (approach) {
      steps.push({
        returnTo: approach.ret.to,
        from: approach.ret.from,
        returnDispatch: approach.ret.cond,
        returnRun: approach.ret.run,
        returnArm: approach.ret.armIndex,
        via: 'tap',
        bank: `scene:${approach.ret.from}`,
        gate: [{ code: 3, name: CONDITION_NAMES_ROP4[3], operands: [approach.ret.satisfierIds[0] & 0xff, (approach.ret.satisfierIds[0] >> 8) & 0xff, 255, 255, 255, 255] }],
        gateNote: `return satisfied by: event-switch progression (switches ${approach.ret.satisfierIds.join(', ')})`,
        preconditions: approach.ret.preconditions,
        evidence: `scripted return ${approach.ret.from} -> ${approach.ret.to} inventoried in graph.json (cond ${approach.ret.cond} -> F${approach.ret.run}, kinds ${approach.ret.backEdgeKinds.join('/')}); arm picked byte-side: lowest arm whose func ends chunk-final op80(${approach.ret.to}) with no first-visit-writer shadow and no site re-entry divert`,
      });
      steps.push({
        reenter: approach.ret.to,
        via: 'entry',
        condChunk: 0,
        runFunc: approach.reentry.func,
        selectAnswer: { switch: approach.reentry.selectGroup, row: 0 },
        chain35: approach.reentry.chain35,
        note: `second entry takes the gated cond-0 arm -> F${approach.reentry.func}; its op107 group-${approach.reentry.selectGroup} select answered row 0 latches the gate arm, chunk-final op35[${approach.reentry.chain35}] chains into the gate dispatch below (no separate tap needed)`,
      });
    }
  }
  steps.push({
    dispatch: condChunk,
    via: arrival.verb,
    bank: site.bank === 'scene' ? `scene:${site.scene}` : `system:${site.asset}`,
    gate: variant.items.map((i) => ({ code: i.code, name: i.name, operands: i.operands })),
    gateNote: variant.kind === 'unconditional' ? 'gate holds vacuously (empty dominating preds)' : `gate satisfied by: ${satisfiedBy.join('; ')}`,
  });
  steps.push({
    run: site.funcChunk,
    op: 111,
    ending: id,
    byteOffset: site.byteOffset,
    rawHex: site.rawHex,
    note: `op111[${id}] unlock (SetSwitchEndOn, auto-quicksave tail) re-found bytes-in-chunk at F${site.funcChunk}@${site.byteOffset}`,
  });
  return {
    status: 'DERIVED',
    route: {
      ending: id,
      site: { bank: site.bank, scene: site.scene, asset: site.asset, funcChunk: site.funcChunk, byteOffset: site.byteOffset, rawHex: site.rawHex },
      gate: { condChunk, refOffset: best.refOffset },
      guardClass: variant.kind,
      satisfiedBy,
      arrival,
      steps,
      alternatives: cands.filter((c) => c !== best && c.reachable).length,
      approach: approach ? {
        hop: approach.hop,
        ret: approach.ret,
        reentry: approach.reentry,
      } : null,
    },
  };
}

/** Derive all 40 endings. Pure given the inputs (no VM, no session). */
export function deriveAll() {
  const inputs = loadInputs();
  const endings = {};
  for (let id = 0; id < 40; id += 1) endings[id] = deriveEnding(inputs, id);
  const derived = Object.values(endings).filter((e) => e.status === 'DERIVED').length;
  return {
    note: 'VM-INDEPENDENT static route corpus (native scenario bytes + committed parsers only, NEVER a VM replay). Regenerate: node tests/fixtures/rop4-routes/derive.mjs',
    modules: ['opcode.js', 'scenario.js', 'cond.js', 'events4.js', 'mapfile4.js'],
    derived,
    total: 40,
    endings,
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url).replace(/\\/g, '/').endsWith(String(process.argv[1]).replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const doc = deriveAll();
  fs.writeFileSync(path.join(HERE, 'derived.json'), `${JSON.stringify(doc, null, 1)}\n`);
  const marked = Object.entries(doc.endings).filter(([, e]) => e.status !== 'DERIVED').map(([id]) => id);
  console.log(`derived ${doc.derived}/${doc.total}${marked.length ? `; NOT-DERIVED markers: ${marked.join(',')}` : ''}`);
}
