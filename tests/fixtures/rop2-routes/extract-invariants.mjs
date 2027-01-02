/** VM-INDEPENDENT ending invariants (STATIC scenario analysis; never a replay).
 *
 * Reads ONLY the extracted scenario corpus (maps.json) through the pure
 * parsers (`src/game/rop2/scenario.js` decoder + `src/game/rop2/cond.js`
 * condition-chunk parser + `src/game/rop2/opcode.js` constant tables — no
 * `vm.js`, no `vm-rop2.js`, no session is ever constructed) plus the frozen
 * endings spec metadata (`endings-meta.json`), and derives per ending:
 *
 *   - the terminal site: scene / room / func chunk / byte offset / opcode
 *     (15=gameover, 70=gallery unlock) / arg, re-found BYTES IN THE CHUNK;
 *   - the ending id and its profile-bank bit (byte=id>>3, bit=id&7);
 *   - every condition-chunk dispatch (guard site) that dominates the terminal
 *     func, with the dominating gate predicates (code/name/operands) split
 *     into bank-CHECKABLE and dynamic (timer) families;
 *   - the item ids, select ids, situ ids, event bits and actor/cursor ids the
 *     gate demands — all static numbers.
 *
 * Why this breaks the oracle circularity: the route banks were produced BY
 * the VM, but these invariants are produced from the native scenario BYTES.
 * A VM-semantics bug (e.g. the 381b5fb cond-6 `curMapEq` mislabel: the wrong
 * model opened actor-gated doors when the CURRENT ROOM matched instead) makes
 * the replayed bank disagree with a static guard (useDataChar != operand) and
 * `tests/rop2-ending-invariants.test.js` fails even though every replay and
 * browser gate is green. Run: node tests/fixtures/rop2-routes/extract-invariants.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRoP2Scenario, decodeRoP2Function } from '../../../src/packs/rop2/domain/scenario.js';
import { parseRoP2ConditionChunk } from '../../../src/packs/rop2/domain/cond.js';
import { ROP2_GEOMETRY, CONDITION_NAMES_ROP2 } from '../../../src/packs/rop2/domain/opcode.js';
import { MAPS_FILE, ENDINGS_META_FILE } from './chain-paths.mjs';
import { GUARD_SEMANTICS, toS8 } from './guards.mjs';
import { vmHash } from '../lib/vm-hash.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
export const s16 = (lo, hi) => { const u = lo | (hi << 8); return u > 32767 ? u - 65536 : u; };
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8')));
const META = JSON.parse(fs.readFileSync(ENDINGS_META_FILE, 'utf8')).endings;

/**
 * Bank-checkable semantics per condition code live in guards.mjs (shared with
 * the test). Dynamic (timer) and setup (edge/zone/fgi) families are recorded
 * but not checkable.
 */
export { GUARD_SEMANTICS, guardHolds } from './guards.mjs';

/** Dominating gate predicates of every reference to `funcId` inside `scene`,
 *  direct (cond chunk refs the func) plus single-hop op21 chains (cond chunk
 *  refs a func that parks-and-dispatches into the chunk referencing funcId).
 *  Chain refs carry snapshot-checkable `preds` with the byte shape under
 *  `chain`, exactly like the scene index. */
function guardRefs(scene, funcId) {
  const fc = scene.functions.chunks.length;
  const out = [];
  const allDirect = []; // {condChunk, func, preds:{code,operands}} (pKeep-filtered)
  for (const chunk of scene.conditions.chunks) {
    let nodes;
    try {
      nodes = parseRoP2ConditionChunk(hex(chunk.hex), fc, { mapId: scene.sceneId, chunkId: chunk.id }, ROP2_GEOMETRY);
    } catch { continue; }
    const refs = [];
    const walk = (list, preds) => {
      for (const n of list) {
        if (n.kind === 'func') {
          allDirect.push({ condChunk: chunk.id, func: n.id, offset: n.offset, preds: preds.map((p) => ({ code: p.code, operands: Array.from(p.operands) })) });
          if (n.id === funcId) {
            refs.push({
              offset: n.offset,
              preds: preds.map((p) => ({
                code: p.code,
                name: CONDITION_NAMES_ROP2[p.code],
                operands: Array.from(p.operands),
                check: GUARD_SEMANTICS[p.code]?.check ?? null,
              })),
            });
          }
        } else if (n.kind === 'cond') {
          if (pKeep(n)) preds.push({ code: n.code, operands: Array.from(n.operands) });
        } else if (n.kind === 'branch') {
          for (const b of n.branches) walk(b, preds.slice());
        }
      }
    };
    const pKeep = (n) => n.code <= 11;
    walk(nodes, []);
    if (refs.length) out.push({ condChunk: chunk.id, refs });
  }
  for (const c of chainRefs(sceneIndex(scene.sceneId), allDirect, funcId)) {
    let group = out.find((g) => g.condChunk === c.condChunk);
    if (!group) { group = { condChunk: c.condChunk, refs: [] }; out.push(group); }
    group.refs.push({ offset: c.chain.innerOffset, preds: c.preds, chain: c.chain });
  }
  return out;
}

/** Per-scene static index: condChunk -> func refs with dominating preds and
 *  the func's op46 transition targets; plus the cond-13 edge event table.
 *
 *  op21 PARK-AND-DISPATCH edges (func -> cond chunk, decoded from the func
 *  BYTES — `case 21 @0x3ec78` stashes the u8 operand and postDrain runs
 *  checkAndDoEvent(-1, operand), vm-rop2.js): a func F containing op21[N]
 *  continues evaluation at condition chunk N IN THE SAME STEP'S drain. The
 *  index records, per func, the op21 targets, the op64/65 select popups it
 *  offers (trailing select-switch ids) and the select bits it clears
 *  (op76 with value != 1), so chainRefs() can resolve single-hop
 *  C0 -> F -op21[N]-> CN -> ... dispatch chains with their byte-derived
 *  self-supplied (popup-offered then cleared) select consumption.
 *  Depth is capped at MAX_OP21_HOPS parks (2): the scene-2 event-18
 *  double-consume needs two, and anything deeper fails LOUDLY (never
 *  silently).
 *
 *  Edge slots are the NATIVE direction codes 0..3 (case 13 @0x3f484 stores
 *  edgeMap[slot] directly; moveEdge(edge) reads edgeMap[edge-1], so the
 *  frozen {edge:N} verb maps to scenario slot N-1).
 */
const SCENE_INDEX = new Map();
function sceneIndex(sceneId) {
  if (SCENE_INDEX.has(sceneId)) return SCENE_INDEX.get(sceneId);
  const sc = scenario.byScene.get(sceneId);
  const targets = new Map(); // funcId -> sorted op46 target list
  const writes = new Map(); // funcId -> {events:Set, sels:Set, satus:Set} (value==1 stores)
  const edges = new Map(); // slot -> [ev...] (every cond-13 write to that slot)
  const parks = new Map(); // funcId -> [{offset, chunk}] (op21 park-and-dispatch, u8 operand)
  const popups = new Map(); // funcId -> [{offset, ids}] (op64/65 select popups offered)
  const clears = new Map(); // funcId -> [selectId] (op76 with value != 1 clears)
  const refs = []; // {condChunk, func, preds}
  if (sc) {
    const fc = sc.functions.chunks.length;
    const s8 = (b) => (b >= 0x80 ? b - 256 : b);
    for (const chunk of sc.functions.chunks) {
      try {
        const fns = decodeRoP2Function(chunk.hex, { mapId: sceneId, chunkId: chunk.id });
        const t = new Set();
        const w = { events: new Set(), sels: new Set(), satus: new Set() };
        for (const i of fns) {
          const ops = Array.from(i.operands ?? []);
          if (i.opcode === 46) t.add(ops[0]);
          if (i.opcode === 71 && s8(ops[2]) === 1) w.events.add(ops[0] | (ops[1] << 8));
          if (i.opcode === 76 && s8(ops[1]) === 1) w.sels.add(ops[0]);
          if (i.opcode === 77 && s8(ops[1]) === 1) w.satus.add(ops[0]);
          if (i.opcode === 21) {
            if (!parks.has(chunk.id)) parks.set(chunk.id, []);
            parks.get(chunk.id).push({ offset: i.offset, chunk: ops[0] & 0xff });
          }
          if (i.opcode === 64 || i.opcode === 65) {
            const n = i.opcode === 64 ? 3 : 2;
            const ids = ops.slice(2 + n);
            if (ids.length) {
              if (!popups.has(chunk.id)) popups.set(chunk.id, []);
              popups.get(chunk.id).push({ offset: i.offset, ids });
            }
          }
          if (i.opcode === 76 && s8(ops[1]) !== 1) {
            if (!clears.has(chunk.id)) clears.set(chunk.id, []);
            if (!clears.get(chunk.id).includes(ops[0])) clears.get(chunk.id).push(ops[0]);
          }
        }
        if (t.size) targets.set(chunk.id, [...t].sort((a, b) => a - b));
        if (w.events.size || w.sels.size || w.satus.size) writes.set(chunk.id, w);
      } catch { /* defect chunk: never walk */ }
    }
    for (const chunk of sc.conditions.chunks) {
      let nodes;
      try {
        nodes = parseRoP2ConditionChunk(hex(chunk.hex), fc, { mapId: sceneId, chunkId: chunk.id }, ROP2_GEOMETRY);
      } catch { continue; }
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            // ALL func refs are recorded (chain heads such as a popup +
            // op21 func usually carry no op46 target or switch write of
            // their own — the transition/write lives in the INNER func).
            // Consumers filter on targets/writes, so target-less entries
            // only serve as chain heads, never as standalone candidates.
            refs.push({
              condChunk: chunk.id,
              func: n.id,
              offset: n.offset,
              targets: targets.has(n.id) ? targets.get(n.id) : [],
              writes: writes.has(n.id)
                ? { events: [...writes.get(n.id).events].sort((a, b) => a - b), sels: [...writes.get(n.id).sels].sort((a, b) => a - b), satus: [...writes.get(n.id).satus].sort((a, b) => a - b) }
                : null,
              preds: preds.map((p) => ({
                code: p.code,
                name: CONDITION_NAMES_ROP2[p.code],
                operands: Array.from(p.operands),
                check: GUARD_SEMANTICS[p.code]?.check ?? null,
              })),
            });
          } else if (n.kind === 'cond') {
            if (n.code <= 11) preds.push({ code: n.code, operands: Array.from(n.operands) });
            if (n.code === 13) {
              const slot = n.operands[0] >= 0x80 ? n.operands[0] - 256 : n.operands[0];
              if (slot >= 0 && slot <= 3) {
                if (!edges.has(slot)) edges.set(slot, []);
                if (!edges.get(slot).includes(n.operands[1])) edges.get(slot).push(n.operands[1]);
              }
            }
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
    }
  }
  const idx = { refs, edges, parks, popups, clears, targets, writes };
  SCENE_INDEX.set(sceneId, idx);
  // Materialize single-hop op21 chains for every func with static targets or
  // writes (byte-derived, route-independent, depth strictly 1: resolved from
  // the DIRECT refs snapshot so no chain-of-chain can sneak in). Chain
  // entries carry the inner func's targets/writes with the head chunk's
  // identity, so gateRefsOfScene/hopOut/writer-attribution consume them
  // exactly like direct refs; the `chain` field documents the hop.
  idx.chainsByFunc = new Map();
  {
    const direct = refs.slice();
    const chainedFuncs = new Set([...targets.keys(), ...writes.keys()]);
    for (const g of chainedFuncs) for (const c of chainRefs(idx, direct, g)) refs.push(c);
  }
  return idx;
}

/**
 * op21 dispatch chains into `targetFunc` within one scene's static index:
 * every C0 -> F0 -op21[N0]-> CN0 -> ... -> targetFunc path through the BYTES,
 * up to MAX_OP21_HOPS parks. Depth 2 is REQUIRED by the frozen corpus (the
 * scene-2 event-18 double-consume: popup [0,1] -> op21[14] -> select-1 gate
 * -> popup [16,17] -> op21[15] -> select-16/17 gate -> write + clears, all in
 * one drain); anything deeper fails LOUDLY (never silently).
 *
 * Each chain carries the snapshot-checkable guard (`preds` = the head ref's
 * dominating preds + every post-head pred MINUS the self-supplied selects)
 * plus the full byte shape (`chain`: the hop path, head/mid/inner FULL
 * preds, the supplied select ids) for review.
 *
 * SELF-SUPPLIED (consume pattern), all from bytes: a post-head
 * selectSwitchEq(S) pred is satisfiable mid-drain — hence invisible in both
 * snapshot banks — iff S is OFFERED by an op64/65 popup in a chain func
 * strictly upstream of the gate at an offset BEFORE that func's outgoing
 * op21 park (anything after the park is discarded with the parked tail, so
 * it can never fire) AND CLEARED by an op76 (value != 1) in a chain func or
 * the target func. The prototype: 1/F14's op65[10,11] popup answered
 * mid-drain, op21[13] into C13's select gate, 1/F29/F30 write event 7 then
 * clear the select — both frozen banks show select [] while the VM
 * legitimately set-then-cleared the bit inside one drain.
 */
const MAX_OP21_HOPS = 2;
function chainRefs(idx, directRefs, targetFunc) {
  if (idx.chainsByFunc.has(targetFunc)) return idx.chainsByFunc.get(targetFunc);
  const out = [];
  const seen = new Set();
  const byChunk = new Map();
  for (const r of directRefs) {
    if (!byChunk.has(r.condChunk)) byChunk.set(r.condChunk, []);
    byChunk.get(r.condChunk).push(r);
  }
  const fmt = (ps) => ps.map((p) => ({
    code: p.code,
    name: CONDITION_NAMES_ROP2[p.code],
    operands: Array.from(p.operands),
    check: GUARD_SEMANTICS[p.code]?.check ?? null,
  }));
  const offeredBefore = (func, off) => (idx.popups.get(func) ?? [])
    .filter((p) => p.offset < off)
    .flatMap((p) => p.ids);
  // Sub-chains whose evaluation starts at chunk N (just dispatched by a
  // park): the funcs chunk N can run that reach targetFunc within hopsLeft
  // further parks. Returns [{hops, mids, inner}].
  const fromChunk = (N, hopsLeft) => {
    const res = [];
    for (const r of byChunk.get(N) ?? []) {
      if (r.func === targetFunc) res.push({ hops: [], mids: [], inner: r });
      if (hopsLeft > 0) {
        for (const hop of idx.parks.get(r.func) ?? []) {
          for (const sub of fromChunk(hop.chunk, hopsLeft - 1)) {
            res.push({
              hops: [{ func: r.func, op21: hop.chunk, op21Offset: hop.offset, chunk: hop.chunk }, ...sub.hops],
              mids: [r, ...sub.mids],
              inner: sub.inner,
            });
          }
        }
      }
    }
    return res;
  };
  for (const head of directRefs) {
    for (const hop of idx.parks.get(head.func) ?? []) {
      for (const sub of fromChunk(hop.chunk, MAX_OP21_HOPS - 1)) {
        const hops = [{ func: head.func, op21: hop.chunk, op21Offset: hop.offset, chunk: hop.chunk }, ...sub.hops];
        const key = JSON.stringify([head.condChunk, head.func, hops.map((h) => [h.func, h.chunk]), sub.inner.condChunk, sub.inner.func, sub.inner.offset]);
        if (seen.has(key)) continue;
        seen.add(key);
        // Popup ids offered upstream of each gate: the head func's popups
        // before its park, plus each mid func's popups before its own
        // outgoing park. The target func's popups fire after the inner gate
        // and can never supply it.
        const offered = new Set();
        for (const [k, f] of [head.func, ...sub.mids.map((m) => m.func)].entries()) {
          for (const id of offeredBefore(f, hops[k].op21Offset)) offered.add(id);
        }
        const cleared = new Set([...[head.func, ...sub.mids.map((m) => m.func)].flatMap((f) => idx.clears.get(f) ?? []), ...(idx.clears.get(targetFunc) ?? [])]);
        const gated = [...sub.mids.flatMap((m) => m.preds), ...sub.inner.preds];
        const supplied = gated
          .filter((p) => p.code === 7 && offered.has(p.operands[0]) && cleared.has(p.operands[0]))
          .map((p) => p.operands[0]);
        const snap = [
          ...head.preds,
          ...gated.filter((p) => !(p.code === 7 && supplied.includes(p.operands[0]))),
        ];
        out.push({
          condChunk: head.condChunk,
          func: head.func,
          offset: head.offset,
          targets: idx.targets.has(targetFunc) ? [...idx.targets.get(targetFunc)] : [],
          writes: idx.writes.has(targetFunc)
            ? {
              events: [...idx.writes.get(targetFunc).events].sort((a, b) => a - b),
              sels: [...idx.writes.get(targetFunc).sels].sort((a, b) => a - b),
              satus: [...idx.writes.get(targetFunc).satus].sort((a, b) => a - b),
            }
            : null,
          preds: fmt(snap),
          chain: {
            hops,
            headPreds: fmt(head.preds),
            midPreds: sub.mids.map((m) => ({ condChunk: m.condChunk, func: m.func, preds: fmt(m.preds) })),
            innerPreds: fmt(sub.inner.preds),
            innerOffset: sub.inner.offset,
            supplied,
          },
        });
      }
    }
  }
  idx.chainsByFunc.set(targetFunc, out);
  return out;
}

/** Cond-refs in `sceneId` that can carry the player to `target`, optionally
 *  restricted to the dispatched cond chunk `ev` (null = any chunk). */
function gateRefsOfScene(sceneId, ev, target) {
  return sceneIndex(sceneId).refs
    .filter((r) => (ev === null || r.condChunk === ev) && r.targets.includes(target))
    .map((r) => ({ condChunk: r.condChunk, func: r.func, preds: r.preds, ...(r.chain ? { chain: r.chain } : {}) }));
}

/** Derive-mode hop: one dispatched chunk of `sceneId` with a static op46 out. */
function hopOut(sceneId, ev) {
  return sceneIndex(sceneId).refs
    .filter((r) => (ev === null || r.condChunk === ev))
    .flatMap((r) => r.targets.map((t) => ({ condChunk: r.condChunk, func: r.func, target: t, preds: r.preds, ...(r.chain ? { chain: r.chain } : {}) })));
}

/**
 * Two-hop TRANSIT justification for a map change with no direct op46: the
 * door lands in `mid` (first hop, player-gated — the audited one) whose
 * ENTRY dispatch carries on to `to` (second hop, evaluated mid-drain where no
 * bank snapshot exists — recorded for review, never asserted).
 */
function transitBridges(sceneId, ev, to) {
  const out = [];
  for (const h1 of hopOut(sceneId, ev)) {
    for (const h2 of hopOut(h1.target, 0)) {
      if (h2.target === to) {
        out.push({
          firstHop: { condChunk: h1.condChunk, func: h1.func, target: h1.target, preds: h1.preds },
          secondHop: { scene: h1.target, condChunk: h2.condChunk, func: h2.func, preds: h2.preds },
        });
      }
    }
  }
  return out;
}

function edgeEventsFor(sceneId, slot) {
  return sceneIndex(sceneId).edges.get(slot) ?? [];
}

export function extractOne(id) {
  const route = JSON.parse(fs.readFileSync(path.join(HERE, `ending-${id}.json`), 'utf8'));
  const site = route.site;
  const scene = scenario.byScene.get(site.scene);
  if (!scene) throw new Error(`ending ${id}: scene ${site.scene} absent from maps.json`);
  if (scene.roomId !== site.room) throw new Error(`ending ${id}: scene ${site.scene} has roomId ${scene.roomId}, route says ${site.room}`);
  const fchunk = scene.functions.chunks.find((c) => c.id === site.funcChunk);
  if (!fchunk) throw new Error(`ending ${id}: scene ${site.scene} has no F${site.funcChunk}`);
  const ins = decodeRoP2Function(fchunk.hex, { mapId: site.scene, chunkId: site.funcChunk });
  const hit = ins.find((i) => i.offset === site.byteOffset && i.opcode === site.op && i.operands[0] === site.arg);
  if (!hit) throw new Error(`ending ${id}: op${site.op}[${site.arg}] not at ${site.scene}/F${site.funcChunk}@${site.byteOffset}`);
  if (site.op !== 15 && site.op !== 70) throw new Error(`ending ${id}: site op ${site.op} is neither gameover(15) nor unlock(70)`);
  if (site.arg !== id) throw new Error(`ending ${id}: site arg ${site.arg} != ending id`);

  // item ids the terminal chunk statically touches: haveItem guards + the
  // chunk's own item ops (30 remove / 31 give+equip mirror / 32 insert).
  const itemIds = new Set();
  for (const i of ins) if (i.opcode === 30 || i.opcode === 31 || i.opcode === 32) itemIds.add(toS8(i.operands[0]));

  // select ids the chunk reads to build menus (op64/65 trailing switch ids).
  const selectIds = new Set();
  for (const i of ins) if (i.opcode === 64 || i.opcode === 65) {
    const n = i.opcode === 64 ? 3 : 2;
    for (const id of i.operands.slice(2 + n)) selectIds.add(id);
  }

  const guards = guardRefs(scene, site.funcChunk);
  for (const g of guards) for (const r of g.refs) {
    for (const p of r.preds) {
      if (p.code === 4) itemIds.add(toS8(p.operands[0]));
      if (p.code === 7) selectIds.add(p.operands[0]);
    }
    // Chain-supplied selects are still real route needs (the popup must be
    // answered mid-drain) even though no snapshot bank can show them.
    if (r.chain) for (const p of r.chain.innerPreds) {
      if (p.code === 4) itemIds.add(toS8(p.operands[0]));
      if (p.code === 7) selectIds.add(p.operands[0]);
    }
  }

  // NAVIGATION GATES: every in-engine scene change the route crosses is
  // audited against the static cond-15/7/11/4/6 guards dominating an op46
  // toward the step's landing scene. This is where the 381b5fb cond-6 actor
  // mislabel lives: a wrong VM walks a door whose useCharEq(actor) guard the
  // recorded banks do not satisfy, and ONLY this static audit catches it.
  const navGates = [];
  for (let i = 1; i < route.steps.length; i += 1) {
    const step = route.steps[i];
    const to = step.bank.mapId;
    const from = step.beforeMap;
    if (to === from) continue;
    const a = step.action;
    if (a.enter !== undefined) { navGates.push({ step: i, via: 'enter', from, to }); continue; }
    if (a.door !== undefined || a.dispatch !== undefined) {
      const ev = a.door ?? a.dispatch;
      const via = a.door !== undefined ? 'door' : `dispatch${a.trigger === 13 ? '-C13' : ''}`;
      const candidates = gateRefsOfScene(from, ev, to);
      navGates.push({ step: i, via, ev, from, to, candidates,
        ...(candidates.length ? {} : { bridges: transitBridges(from, ev, to) }) });
    } else if (a.edge !== undefined) {
      // The frozen {edge:N} verb is 1-keyed (UP=1..RIGHT=4) while the
      // scenario's setEdgeMap slots are the native 0..3 direction codes
      // (edgeMap[edge-1]; case 13 @0x3f484, vm-rop2.js).
      const evs = edgeEventsFor(from, a.edge - 1);
      const candidates = evs.flatMap((ev) => gateRefsOfScene(from, ev, to));
      navGates.push({ step: i, via: 'edge', slot: a.edge, evs, from, to, candidates,
        ...(candidates.length ? {} : { bridges: evs.flatMap((ev) => transitBridges(from, ev, to)) }) });
    } else {
      const via = a.use !== undefined ? 'use' : a.mix !== undefined ? 'mix' : 'disasm';
      const candidates = gateRefsOfScene(from, null, to);
      navGates.push({ step: i, via, from, to, candidates,
        ...(candidates.length ? {} : { bridges: transitBridges(from, null, to) }) });
    }
  }

  // EVENT-WRITER GATE ATTRIBUTION (the cond-6 audit): every event bit that
  // flips 0->1 on a step must have a static writer (op71[id,1]) in one of
  // the scenes that step touches, and that writer's dominating bank-
  // checkable guards (useCharEq actor, cursorTypeEq, haveItem, select/situ
  // bits ...) must hold in one of the step's two banks. Under the 381b5fb
  // wrong model the actor-gated unlock bits were set with useDataChar !=
  // operand — this table makes that state impossible to freeze green.
  const bankBits = (arr) => {
    const out = [];
    for (let b = 0; b < (arr?.length ?? 0); b += 1) for (let k = 0; k < 8; k += 1) if ((arr[b] >>> k) & 1) out.push(b * 8 + k);
    return out;
  };
  const eventWrites = [];
  for (let i = 1; i < route.steps.length; i += 1) {
    const before = new Set(bankBits(route.steps[i - 1].bank.events));
    const fresh = bankBits(route.steps[i].bank.events).filter((E) => !before.has(E));
    if (!fresh.length) continue;
    const scenes = [...new Set([route.steps[i].beforeMap, route.steps[i].bank.mapId])];
    for (const E of fresh) {
      const writers = scenes.flatMap((S) => sceneIndex(S).refs
        .filter((r) => r.writes?.events.includes(E))
        .map((r) => ({ scene: S, condChunk: r.condChunk, func: r.func, preds: r.preds, ...(r.chain ? { chain: r.chain } : {}) })));
      if (writers.length) eventWrites.push({ step: i, ev: E, writers });
    }
  }

  const meta = META[id];
  const rawSites = meta.gameoverSites?.length ? meta.gameoverSites
    : Array.isArray(meta.unlockSite) ? meta.unlockSite : [meta.unlockSite].filter(Boolean);
  const specSites = rawSites
    .map((s) => ({ scene: s.scene, funcChunk: s.funcChunk ?? s.func, byteOffset: s.byteOffset ?? s.offset, op: meta.gameoverSites?.length ? 15 : 70 }));

  return {
    ending: id,
    site,
    terminalKind: site.op === 70 ? 'unlock' : 'gameover',
    bankBit: { bankBytes: 4, lsbFirst: true, byte: id >> 3, bit: id & 7, mask: 1 << (id & 7), addressing: 'byte=id>>3 bit=id&7 (GameData_setSwitchEndOn/getSwitchEnd)' },
    guards,
    navGates,
    eventWrites,
    itemIds: [...itemIds].sort((a, b) => a - b),
    selectIds: [...selectIds].sort((a, b) => a - b),
    specSites,
  };
}

/** Endings whose fixture is a RECORDED-NOT-DERIVED marker rather than a route.
 *  freeze.mjs rewrites such a fixture as `{status: 'NOT-DERIVED', fail}` with no
 *  `site`, so extractOne — which starts by dereferencing `route.site` — cannot
 *  consume it. Skip those ids here rather than make extractOne tolerate a
 *  shapeless record, and keep this in step with RECORDED_NOT_DERIVED in
 *  freeze.mjs and NOT_DERIVED in tests/rop2-ending-invariants.test.js.
 *
 *  The skip is NOT silent: if such a fixture ever grows a real route again, the
 *  throw below fires, because at that point the ending derives and its three
 *  not-derived records (here, the freeze set, the test) are all stale. */
const ids = fs.readdirSync(HERE)
  .map((n) => /^ending-(\d+)\.json$/.exec(n))
  .filter(Boolean)
  .map((m) => Number(m[1]))
  .filter((id) => {
    const doc = JSON.parse(fs.readFileSync(path.join(HERE, `ending-${id}.json`), 'utf8'));
    if (doc.status !== 'NOT-DERIVED') return true;
    if (Array.isArray(doc.steps) && doc.steps.length > 0) {
      throw new Error(`ending ${id}: fixture is marked NOT-DERIVED but carries ${doc.steps.length} steps — it derived after all. Delete its record from freeze.mjs RECORDED_NOT_DERIVED and from NOT_DERIVED in rop2-ending-invariants.test.js, then re-freeze.`);
    }
    return false;
  })
  .sort((a, b) => a - b);

export function buildDoc() {
  return {
    note: 'VM-INDEPENDENT static invariants per ending (native scenario bytes + parsers only, NEVER a VM replay). Regenerate: npm run rop2:regen',
    parserHash: vmHash('rop2'),
    endings: Object.fromEntries(ids.map((id) => [id, extractOne(id)])),
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url).replace(/\\/g, '/').endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const doc = buildDoc();
  fs.writeFileSync(path.join(HERE, 'invariants.json'), JSON.stringify(doc, null, 1) + '\n');
  console.log(`wrote invariants.json for ${ids.length} endings (static, VM-independent)`);
}
