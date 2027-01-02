/** RoP4 ending-site census — VM-INDEPENDENT static map (never a VM, never a session).
 *
 * Reads ONLY the framed scenario bytes (`tests/fixtures/rop4-scenario/scenario.json`)
 * through the committed pure parsers (`src/packs/rop4/domain/scenario.js` decoder +
 * `src/packs/rop4/domain/cond.js` condition-chunk parser + `src/packs/rop4/domain/opcode.js`
 * constant tables) plus the served Ending catalog (`public/assets4/content.json`,
 * read as DATA, never executed), and derives per ending 0..39:
 *
 *   - every op111 site: bank (scene idx / asset id / system asset), func chunk,
 *     byte offset, operand (the ending id), and the raw instruction hex
 *     re-found BYTES IN THE CHUNK;
 *   - the gate: every condition chunk in the same bank that references a
 *     terminal func, with the dominating predicates (code/name/operands) split
 *     at the walk — branch-local preds do not leak across branches;
 *   - the catalog cross-check: whether the Ending catalog's `scene` agrees
 *     with the site under a scene-idx or an asset-id reading, or disagrees.
 *
 * Why this breaks the oracle circularity (same defence as RoP2's
 * extract-invariants.mjs): future route corpora will be produced BY a VM, but
 * this map is produced from the native scenario BYTES. A VM-semantics bug
 * cannot bake itself into both sides.
 *
 * DISPATCH VERDICT (RoP4 op21-analogue, read from `libroomofprey4.arm32`,
 * never from a VM): pack 4 HAS a park-and-dispatch opcode, op35 (latch 0x23).
 * Native path, all ARM32 VAs:
 * - stash: every `GetFuncByteToken @0x874a4` fetch echoes the byte to
 *   `[evmgr+0xd6+N] (@0x874d0 strb, pointer-walk)`, so when op35 (case
 *   @0x8b7fc, width 1, body reads exactly one byte then `mov r5,#0` yield)
 *   is the latched op, s8[0xd6] IS op35's operand;
 * - tick: the frame pump `@0x8935c` samples the latch BEFORE TickMovie
 *   (`sub r3,#0x22 @0x89388` + `cmp r3,#0xb` + `addls @0x89390`, cases
 *   0x22..0x2d, DEFAULT @0x89394 -> TickMovie @0x86ac8). Latch 0x23 runs
 *   `@0x8939c -> @0x893f0 -> @0x894cc` and calls `checkAndDoEvent-analogue
 *   @0x88eb8` with `mvn r1,#0 @0x89430` (trigger -1/0xff, stored to the
 *   trigger-kind byte `[evmgr+0xc0] @0x88ebc`) and id = s8[0xd6];
 * - dispatch: `@0x88eb8 -> @0xa0010 -> @0x9fc94`, and `@0x9fc94` IS the
 *   condition-stream walker (sign-extends each byte `@0x9fd10`, `bmi` into
 *   the signed-ff branch test `cmn r6,#1 @0x9fdac`, func-ref bounds
 *   `cmp r6,[funcCount] @0x9fd1c`, virtual predicate calls via
 *   `ldr pc,[r3,#0x10/0x14]` — the exact grammar `cond.js` parses).
 *   Out-of-range ids are a native no-op (bounds `0<=id<count @0xa00c8`),
 *   so static edges follow only `0 <= s8(operand) < condCount`.
 * RULED OUT (same pump table, dynamic targets — never static edges):
 * - op41 routeSelect (latch 0x29, case @0x8b6bc): dispatches id=[0x2cb]
 *   gated on [0x2cb]!=0xff, but [0x2cb] is written by route/map UI code
 *   (@0x82154 table copy, @0x82c10 stores -1, bulk inits @0x8c0d8/@0x8c5b4)
 *   — never by op41's own bytes. Target not derivable statically.
 * - op45 (latch 0x2d, case @0x8b5f0, width 3): dispatches CONSTANT chunk 3
 *   iff computed `[0xea]==1` (its body stores a callee verdict via @0x920a0
 *   to `[0xea] @0x8b648`, the arm consumes it `strb -1 @0x89578`); fires on
 *   dynamic state, so fail-closed: recorded, never a gate.
 * - op34 minigameLaunch (latch 0x22, case @0x8b814): its arm (@0x893c8)
 *   reads s8[0xf4] and runs the minigame-setup block (@0x894d8) — no
 *   `@0x88eb8` call, hence no cond edge at all.
 * - TickMovie `@0x86ac8` itself keys ONLY on the latched opcode
 *   (`cmp #0x75 @0x86af0`) plus busy flags; its only chunk-id-shaped reads
 *   are the latch for the `@0x8010c` release notifier and the
 *   `{0x42,0x43,0x49}` text-busy arm — no stashed-operand dispatch.
 * HOP CAP: 4. Measured from the bytes, not a round number: the corpus
 * exercises park depths 1 (86 chains), 2 (19), 3 (6: scene 88 endings
 * 23/24/25, scene 112 ending 27) and 4 (3: same scenes) into terminals,
 * while depth 5+ finds zero — so 4 covers every simple park path the bytes
 * contain (cycle-guarded dedupe bounds the walk; all 311 op35 sites sit
 * exactly one-per-func). Multi-hop is engine-plausible, not just static:
 * `@0x88eb8` re-enters the pump (`bl @0x8935c @0x88ee4`), whose re-entry
 * first pumps the Interpreter queue (`bl @0x9fb24 @0x89368`) — the
 * dispatched chunk's funcs run (overwriting latch/[0xd6]) before the next
 * latch sample, so a dispatched chunk's own op35 parks afresh. One honest
 * UNKNOWN: `@0xa0010` refuses dispatch while `[evmgr+0x3c]` is nonzero, so
 * a re-entrancy lock may serialize nested dispatches; the fixture records
 * static reachability, route work must confirm mid-leg fireability.
 * The fixture records each chain's depth; this corpus exercises 1..4.
 *
 * Run: node tests/fixtures/rop4-endings/extract-endings.mjs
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

const HERE = fileURLToPath(new URL('.', import.meta.url));
export const SCENARIO_FILE = path.join(HERE, '..', 'rop4-scenario', 'scenario.json');
export const CONTENT_FILE = path.join(HERE, '..', '..', '..', 'public', 'assets4', 'content.json');

const hexToBytes = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

/** The park-and-dispatch opcode (latch value, case body, operand width). */
const DISPATCH_OP_ROP4 = 35;
const DISPATCH_WIDTH_ROP4 = 1;
/**
 * Max dispatch hops followed per chain. Bytes-measured (see header): the
 * corpus exercises park depths 1 (86 chains), 2 (19), 3 (6) and 4 (3) into
 * terminals — e.g. scene 88 `C0->F0-op35[4]->C4->F6-op35[5]->C5->F1-op35[6]
 * ->C6` and scene 112's three-park paths — while depth 5+ finds zero, so 4
 * covers every simple park path the bytes contain. Each recorded chain
 * carries its depth for audit. Runtime fireability of mid-legs (their preds
 * plus intra-func order) is NOT modelled: static reachability only, same
 * over-approximation caveat as RoP2's chainRefs.
 */
const MAX_DISPATCH_HOPS_ROP4 = 4;
/** Latch arms that dispatch but are dynamic-only (never static edges). */
const DYNAMIC_DISPATCH_OPS_ROP4 = Object.freeze([34, 41, 45]);

const toSigned8 = (b) => (b > 127 ? b - 256 : b);

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE, 'utf8')));
}

function loadCatalogScenes() {
  const content = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'));
  return new Map(content.endings.map((e) => [e.id, e.scene]));
}

/** All op111 instructions in one bank record, re-found bytes-in-chunk. */
function op111SitesOf(record, bankLabel) {
  const out = [];
  for (const chunk of record.functions.chunks) {
    let ins;
    try {
      ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
    } catch {
      continue; // defect chunk: never walks (corpus has none; fail loud below via census)
    }
    for (const i of ins) {
      if (i.opcode !== 111) continue;
      const operand = i.operands[0];
      const rawHex = chunk.hex.slice(i.offset * 2, (i.offset + FUNCTION_WIDTHS_ROP4[111] + 1) * 2);
      if (rawHex.slice(0, 2) !== '6f') {
        throw new Error(`op111 site ${bankLabel}/F${chunk.id}@${i.offset}: raw byte ${rawHex.slice(0, 2)} != 6f`);
      }
      out.push({
        bank: bankLabel.kind,
        scene: bankLabel.scene,
        asset: bankLabel.asset,
        funcChunk: chunk.id,
        byteOffset: i.offset,
        op: i.opcode,
        ending: operand,
        rawHex,
      });
    }
  }
  return out;
}

/** Dominating gate predicates of every reference to `funcIds` inside `record`. */
function gateRefs(record, funcIds) {
  const fc = record.functions.chunks.length;
  const out = [];
  for (const chunk of record.conditions.chunks) {
    let nodes;
    try {
      nodes = parseRoP4ConditionChunk(
        hexToBytes(chunk.hex), fc, { mapId: record.id, chunkId: chunk.id }, ROP4_GEOMETRY,
      );
    } catch {
      continue; // defect chunk: never walks
    }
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

/**
 * op35 park-and-dispatch edges of one bank record: funcId -> [{offset, chunk}].
 * Each op35[N] site stashes s8(N) to [evmgr+0xd6] (case @0x8b7fc width 1) and
 * the pump dispatches same-bank cond chunk s8(N) pre-TickMovie; ids outside
 * `0 <= N < condCount` are a native no-op (bounds @0xa00c8) and are returned
 * separately as `oor` so the fixture can show they were considered, not
 * missed. Operands are chunk ids (cond namespace), never ending/event ids.
 */
function dispatchParksOf(record) {
  const cc = record.conditions.chunks.length;
  const parks = new Map();
  const oor = [];
  for (const chunk of record.functions.chunks) {
    let ins;
    try {
      ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
    } catch {
      continue; // defect chunk: never walks
    }
    for (const i of ins) {
      if (i.opcode !== DISPATCH_OP_ROP4) continue;
      const target = toSigned8(i.operands[0]);
      if (target < 0 || target >= cc) {
        oor.push({ func: chunk.id, offset: i.offset, operand: i.operands[0], target });
        continue;
      }
      if (!parks.has(chunk.id)) parks.set(chunk.id, []);
      parks.get(chunk.id).push({ offset: i.offset, chunk: target });
    }
  }
  return { parks, oor };
}

/**
 * Chain-reachable gates into `funcIds` within one bank record: every
 * `C0 -> F -op35[N]-> CN -> ... -> T` path through the bytes, up to
 * MAX_DISPATCH_HOPS_ROP4 parks, deduped by full path key. Each chain carries
 * the snapshot-checkable guard (head preds + every inner pred along the
 * path; op35 parks offer no selects, so unlike RoP2 nothing is subtractable
 * as self-supplied) plus the byte shape (`hops`, per-level preds, depth).
 */
function chainGateRefs(record, funcIds, parks) {
  const fc = record.functions.chunks.length;
  const directByChunk = new Map(); // condChunk -> [{func, offset, chunk, preds(raw nodes)}]
  for (const chunk of record.conditions.chunks) {
    let nodes;
    try {
      nodes = parseRoP4ConditionChunk(
        hexToBytes(chunk.hex), fc, { mapId: record.id, chunkId: chunk.id }, ROP4_GEOMETRY,
      );
    } catch {
      continue; // defect chunk: never walks
    }
    const walk = (list, preds) => {
      for (const n of list) {
        if (n.kind === 'func') {
          if (!directByChunk.has(chunk.id)) directByChunk.set(chunk.id, []);
          directByChunk.get(chunk.id).push({ func: n.id, offset: n.offset, chunk: chunk.id, preds: preds.slice() });
        } else if (n.kind === 'cond') {
          preds.push(n);
        } else if (n.kind === 'branch') {
          for (const b of n.branches) walk(b, preds.slice());
        }
      }
    };
    walk(nodes, []);
  }
  const out = [];
  const seen = new Set();
  const fmt = (ps) => ps.map((p) => ({
    code: p.code,
    name: CONDITION_NAMES_ROP4[p.code],
    operands: Array.from(p.operands),
  }));
  const innerAt = (chunkId, funcId) => (directByChunk.get(chunkId) ?? []).filter((r) => r.func === funcId);
  // Sub-chains starting evaluation at chunk N: funcs N runs that reach a
  // target within hopsLeft further parks. Returns [{hops, mids, inner}].
  const fromChunk = (N, hopsLeft, trail) => {
    const res = [];
    for (const r of directByChunk.get(N) ?? []) {
      if (funcIds.has(r.func)) res.push({ hops: [], mids: [], inner: r });
      if (hopsLeft > 0) {
        for (const hop of parks.get(r.func) ?? []) {
          const step = `${r.func}->${hop.chunk}`;
          if (trail.includes(step)) continue;
          for (const sub of fromChunk(hop.chunk, hopsLeft - 1, [...trail, step])) {
            res.push({
              hops: [{ func: r.func, op35Offset: hop.offset, chunk: hop.chunk }, ...sub.hops],
              mids: [r, ...sub.mids],
              inner: sub.inner,
            });
          }
        }
      }
    }
    return res;
  };
  for (const [headChunk, refs] of directByChunk) {
    for (const head of refs) {
      for (const hop of parks.get(head.func) ?? []) {
        for (const sub of fromChunk(hop.chunk, MAX_DISPATCH_HOPS_ROP4 - 1, [`${head.func}->${hop.chunk}`])) {
          if (!funcIds.has(sub.inner.func)) continue;
          const hops = [{ func: head.func, op35Offset: hop.offset, chunk: hop.chunk }, ...sub.hops];
          const key = JSON.stringify([headChunk, head.func, head.offset,
            hops.map((h) => [h.func, h.chunk, h.op35Offset]),
            sub.inner.chunk, sub.inner.func, sub.inner.offset]);
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({
            headCondChunk: headChunk,
            headFunc: head.func,
            headOffset: head.offset,
            headPreds: fmt(head.preds),
            hops,
            depth: hops.length,
            innerCondChunk: sub.inner.chunk,
            innerOffset: sub.inner.offset,
            preds: [...fmt(head.preds),
              ...sub.mids.flatMap((m) => fmt(m.preds)),
              ...fmt(sub.inner.preds)],
          });
        }
      }
    }
  }
  return out;
}

export function buildDoc() {
  if (FUNCTION_WIDTHS_ROP4[111] !== 1) {
    throw new Error(`op111 width is ${FUNCTION_WIDTHS_ROP4[111]}, expected 1 — namespace census invalid`);
  }
  if (FUNCTION_WIDTHS_ROP4[DISPATCH_OP_ROP4] !== DISPATCH_WIDTH_ROP4) {
    throw new Error(`op${DISPATCH_OP_ROP4} width is ${FUNCTION_WIDTHS_ROP4[DISPATCH_OP_ROP4]}, expected ${DISPATCH_WIDTH_ROP4} — the park operand is no longer a bare chunk id`);
  }
  const scenario = loadScenario();
  const catalogScenes = loadCatalogScenes();
  const allSites = [];
  for (const [id, record] of scenario.byScene) {
    allSites.push(...op111SitesOf(record, { kind: 'scene', scene: id, asset: record.assetId }));
  }
  for (const [id, record] of scenario.bySystem) {
    allSites.push(...op111SitesOf(record, { kind: 'system', scene: null, asset: id }));
  }
  const byEnding = new Map();
  for (const s of allSites) {
    if (!Number.isInteger(s.ending) || s.ending < 0 || s.ending > 39) {
      throw new Error(`op111 operand ${s.ending} at asset ${s.asset}/F${s.funcChunk}@${s.byteOffset} is outside the ending namespace 0..39`);
    }
    if (!byEnding.has(s.ending)) byEnding.set(s.ending, []);
    byEnding.get(s.ending).push(s);
  }
  const endings = {};
  for (let id = 0; id < 40; id += 1) {
    const sites = (byEnding.get(id) ?? []).sort((a, b) => a.asset - b.asset || a.funcChunk - b.funcChunk);
    // Gates regrouped per bank that holds a site.
    const banks = new Map();
    for (const s of sites) {
      const key = `${s.bank}:${s.asset}`;
      if (!banks.has(key)) {
        const record = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
        const funcIds = new Set(sites.filter((x) => x.bank === s.bank && x.asset === s.asset).map((x) => x.funcChunk));
        const { parks, oor } = dispatchParksOf(record);
        banks.set(key, {
          bank: s.bank, scene: s.scene, asset: s.asset, funcs: [...funcIds].sort((a, b) => a - b),
          gates: gateRefs(record, funcIds),
          chains: chainGateRefs(record, funcIds, parks),
          oorParks: oor,
        });
      }
    }
    const catalogScene = catalogScenes.get(id);
    let catalogAgreement = 'no-claim';
    if (catalogScene !== -1) {
      if (sites.some((s) => s.scene === catalogScene)) catalogAgreement = 'agree-scene-idx';
      else if (sites.some((s) => s.asset === catalogScene)) catalogAgreement = 'agree-asset-id';
      else catalogAgreement = 'disagree';
    }
    endings[id] = { ending: id, siteCount: sites.length, sites, gates: [...banks.values()], catalogScene, catalogAgreement,
      chainGates: [...banks.values()].reduce((n, b) => n + b.chains.length, 0) };
  }
  const chainEndingIds = [...Array(40).keys()].filter((id) => endings[id].chainGates > 0);
  const oorSites = [];
  {
    const seenBank = new Set();
    for (let id = 0; id < 40; id += 1) {
      for (const b of endings[id].gates) {
        const key = `${b.bank}:${b.asset}`;
        if (seenBank.has(key)) continue;
        seenBank.add(key);
        for (const o of b.oorParks) oorSites.push({ bank: b.bank, scene: b.scene, asset: b.asset, ...o });
      }
    }
    oorSites.sort((a, b) => a.asset - b.asset || a.func - b.func);
  }
  return {
    note: 'VM-INDEPENDENT static ending map (native scenario bytes + parsers only, NEVER a VM replay). Regenerate: node tests/fixtures/rop4-endings/extract-endings.mjs',
    op: 111,
    opHex: '6f',
    siteTotal: allSites.length,
    endings,
    dispatch: {
      note: 'op35 park-and-dispatch verdict (RoP4 op21-analogue): op35[N] stashes s8(N) and the pump dispatches same-bank cond chunk N. Latch-only dynamic arms (op34/op41/op45) are recorded, never followed.',
      op: DISPATCH_OP_ROP4,
      latch: 0x23,
      hopCap: MAX_DISPATCH_HOPS_ROP4,
      chainEndingIds,
      oorSites,
      dynamicOps: [...DYNAMIC_DISPATCH_OPS_ROP4],
    },
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url).replace(/\\/g, '/').endsWith(String(process.argv[1]).replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const doc = buildDoc();
  fs.writeFileSync(path.join(HERE, 'endings.json'), `${JSON.stringify(doc, null, 1)}\n`);
  const missing = [...Array(40).keys()].filter((id) => doc.endings[id].siteCount === 0);
  console.log(`wrote endings.json: ${doc.siteTotal} op111 sites, missing endings: ${missing.length ? missing.join(',') : 'none'}`);
  console.log(`op35 chains: ${doc.dispatch.chainEndingIds.length} endings gain a chain-reachable gate [${doc.dispatch.chainEndingIds.join(',')}], oor parks skipped: ${doc.dispatch.oorSites.length}`);
}
