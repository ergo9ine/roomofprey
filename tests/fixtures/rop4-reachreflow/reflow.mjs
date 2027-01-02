/**
 * RoP4 reachability REFLOW: recompute every reachability number with the
 * QTE-verdict dispatch edge class included, from the committed producers.
 *
 * Owned by tests/rop4-reachreflow.test.js. Reads only: src/game/rop4/*,
 * tests/fixtures/rop4-{scenario,graph,routeselect,reach2,verdicts,drain,endings,entry-edges}/.
 * No browser. No src/ writes. No VM diff. No image access.
 *
 * Native mechanism under test (audit-settled, same addresses the verdict
 * model already cites in tests/fixtures/rop4-verdicts/verdict-map.mjs):
 *   op38 qteInit @0x8b6e4 stacks the {da,db} pair;
 *   EventMgr::Process samples getProcEvtNum @0xc49d0, FreeQTE @0x8482c,
 *   then dispatches CheckAndDoEvent @0x88eb8 @0x8ad98
 *   -> Interpreter::DoEvent @0xa0010 -> getToken(cond bank +0x18) @0x9fa74
 *   -> doEvent @0x9fc94 (the resolveEvtIdx rule in src/game/rop4/events4.js).
 * A verdict id IS a cond-bank row, exactly like an op35/op41/op34 event.
 *
 * Closures computed (all at the sibling static-candidate bar: guards ignored):
 *   A base      : placement + entry + C-chain op80 scan only.
 *   B static    : A + op35 goto + op41 route answers + op34 {t2,t3} dispatch.
 *   C verdict   : B + every op38 site's {da,db} union through resolveEvtIdx.
 *   D win-only  : B + op38 da only.   E lose-only: B + op38 db only.
 *   G flagchain : C + intra-scene flag chaining scoped to verdict-fired funcs
 *                 (verdict-dispatched func's op112[flag] -> same-host cond-3
 *                 readers -> their funcs' op80 targets), to fixpoint.
 *   F free      : G minus the scene-0 buy arms (0 -> 48 entry edges dropped).
 *
 * Run: node tests/fixtures/rop4-reachreflow/reflow.mjs  (writes reflow.json)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/domain/opcode.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/domain/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../../../src/packs/rop4/domain/events.js';
import { findOp80Targets } from '../../../src/packs/rop4/domain/map-file.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/domain/cond.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const J = (p) => JSON.parse(read(p));

const scenario = loadRoP4Scenario(J('tests/fixtures/rop4-scenario/scenario.json'));
const graph = J('tests/fixtures/rop4-graph/graph.json');
const reachNote = J('tests/fixtures/rop4-graph/reachability.json');
const route = J('tests/fixtures/rop4-routeselect/route-table.json');
const dispFx = J('tests/fixtures/rop4-routeselect/dispatch-edges.json');
const drain = J('tests/fixtures/rop4-drain/drain.json');
const endingsDoc = J('tests/fixtures/rop4-endings/endings.json');
const entryClosure = J('tests/fixtures/rop4-entry-edges/closure.json');
const routeClosure = J('tests/fixtures/rop4-routeselect/closure.json');

const W = FUNCTION_WIDTHS_ROP4;
const routeById = new Map(route.rows.map((r) => [r.id, r]));
const IMPL = new Set(drain.implementedOps);

function funcOps(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    const list = [];
    while (i < b.length) {
      const o = b[i++];
      const n = W[o];
      if (n === undefined) break;
      const p = [...b.subarray(i, i + n)];
      i += n;
      list.push([o, p]);
    }
    list.forEach(([o, p]) => { if (o === want) out.push({ unit: rec.id, chunk: c.id, ops: p }); });
  }
  return out;
}

function op80Of(rec, condId) {
  let refs;
  try { refs = condFuncRefs(rec, condId); } catch { return []; }
  const fb = new Map(rec.functions.chunks.map((c) => [c.id, c]));
  const out = [];
  for (const r of refs) {
    const f = fb.get(r.func);
    if (f && f.hex) for (const t of findOp80Targets(f.hex)) out.push(t.target);
  }
  return out;
}

function s16(lo, hi) { let v = lo | (hi << 8); if (v > 32767) v -= 65536; return v; }
const isSceneT = (t) => t >= 0 && t <= 171;
const isBankV = (v) => v >= 172 && v <= 310;
const assetOf = (v) => v + 172;

const p34byHost = new Map();
for (const p of dispFx.op34.pairs) {
  const k = (p.sys ? 'b' : 's') + p.scene;
  if (!p34byHost.has(k)) p34byHost.set(k, []);
  p34byHost.get(k).push(p);
}

/** Dispatch events per host under a verdict mode: 'none'|'union'|'win'|'lose'. */
function hostEvts(rec, isSys, mode) {
  const evts = [];
  for (const s of funcOps(rec, 35)) evts.push(s.ops[0]);
  for (const s of funcOps(rec, 41)) {
    const row = routeById.get(s.ops[0]);
    if (row) for (const d of row.dst) evts.push(d);
  }
  for (const p of (p34byHost.get((isSys ? 'b' : 's') + rec.id) || [])) evts.push(p.t2, p.t3);
  if (mode === 'union' || mode === 'win') for (const s of funcOps(rec, 38)) evts.push(s.ops[4]);
  if (mode === 'union' || mode === 'lose') for (const s of funcOps(rec, 38)) evts.push(s.ops[5]);
  return evts;
}

function buildEdges(mode) {
  const dSS = new Map(); const dSB = new Map(); const dBS = new Map(); const dBB = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  for (const rec of scenario.byScene.values()) {
    for (const evt of hostEvts(rec, false, mode)) {
      let r; try { r = resolveEvtIdx(rec, evt); } catch { continue; }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (isSceneT(t)) add(dSS, rec.id, t);
        else if (isBankV(t)) add(dSB, rec.id, assetOf(t));
      }
    }
  }
  for (const rec of scenario.bySystem.values()) {
    for (const evt of hostEvts(rec, true, mode)) {
      let r; try { r = resolveEvtIdx(rec, evt); } catch { continue; }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (isSceneT(t)) add(dBS, rec.id, t);
        else if (isBankV(t)) add(dBB, rec.id, assetOf(t));
      }
    }
  }
  return { dSS, dSB, dBS, dBB };
}

/**
 * Intra-scene flag chaining scoped to verdict-fired funcs (the map-1 exit
 * shape generalized): verdict evt -> cond funcs -> op112[flag] writes ->
 * same-host cond-3 readers -> their funcs' op80 targets. Returns extra
 * cross-scene edges {xSS: Map, xSB: Map} plus the cited per-edge evidence.
 */
function verdictFlagEdges() {
  const xSS = new Map(); const xSB = new Map();
  const evidence = [];
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  for (const rec of scenario.byScene.values()) {
    // flag -> cond ids reading it via cond code 3 (defaultSwTriple: ops[0] = event).
    const readers = new Map();
    for (const c of rec.conditions.chunks) {
      if (!c.hex) continue;
      let nodes;
      try {
        nodes = parseRoP4ConditionChunk(Buffer.from(c.hex, 'hex'), rec.functions.chunks.length, {});
      } catch { continue; }
      const walk = (list) => {
        for (const n of list) {
          if (n.kind === 'cond' && n.code === 3 && n.operands && n.operands.length > 0) {
            const f = n.operands[0];
            if (!readers.has(f)) readers.set(f, new Set());
            readers.get(f).add(c.id);
          } else if (n.kind === 'branch') {
            for (const arm of n.branches) walk(arm);
          }
        }
      };
      walk(nodes);
    }
    if (readers.size === 0) continue;
    for (const s of funcOps(rec, 38)) {
      for (const [tag, evt] of [['win', s.ops[4]], ['lose', s.ops[5]]]) {
        let r; try { r = resolveEvtIdx(rec, evt); } catch { continue; }
        if (r.status !== 'chunk') continue;
        let refs; try { refs = condFuncRefs(rec, evt); } catch { continue; }
        const fb = new Map(rec.functions.chunks.map((c) => [c.id, c]));
        for (const ref of refs) {
          const f = fb.get(ref.func);
          if (!f || !f.hex) continue;
          for (const w of funcOps({ id: rec.id, functions: { chunks: [f] } }, 112)) {
            const flag = w.ops[0];
            const conds = readers.get(flag);
            if (!conds) continue;
            for (const cid of conds) {
              for (const t of op80Of(rec, cid)) {
                if (isSceneT(t) && !(buildEdgesCache.dSS.get(rec.id) || new Set()).has(t)) {
                  add(xSS, rec.id, t);
                  evidence.push({
                    from: rec.id, verdict: `${tag} F${s.chunk} -> C${evt}`,
                    writer: `F${ref.func} op112[${flag}]`, reader: `C${cid}`,
                    to: t, kind: 'scene',
                  });
                } else if (isBankV(t)) {
                  add(xSB, rec.id, assetOf(t));
                  evidence.push({
                    from: rec.id, verdict: `${tag} F${s.chunk} -> C${evt}`,
                    writer: `F${ref.func} op112[${flag}]`, reader: `C${cid}`,
                    to: assetOf(t), kind: 'bank',
                  });
                }
              }
            }
          }
        }
      }
    }
  }
  return { xSS, xSB, evidence };
}

const buildEdgesCache = buildEdges('union');

function bfs({ edges, extra = null, dropBuy = false }) {
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) if (isSceneT(e.target)) adj.get(e.from).add(e.target);
  const entryEdges = (graph.entry.edges || []).filter(
    (e) => !(dropBuy && e.from === 0 && e.target === 48),
  );
  for (const e of entryEdges) if (isSceneT(e.target)) adj.get(e.from).add(e.target);
  const sToB = new Map(); const bToS = new Map(); const bToB = new Map();
  for (const rec of scenario.byScene.values()) {
    const st = new Set();
    for (const x of funcOps(rec, 80)) { const v = s16(x.ops[0], x.ops[1]); if (isBankV(v)) st.add(assetOf(v)); }
    if (st.size > 0) sToB.set(rec.id, st);
  }
  for (const rec of scenario.bySystem.values()) {
    const vs = funcOps(rec, 80).map((x) => s16(x.ops[0], x.ops[1]));
    const ts = new Set(vs.filter(isSceneT));
    const tb = new Set(vs.filter(isBankV).map(assetOf));
    if (ts.size > 0) bToS.set(rec.id, ts);
    if (tb.size > 0) bToB.set(rec.id, tb);
  }
  const seenS = new Set([0]); const seenB = new Set(); const q = [['s', 0]];
  while (q.length > 0) {
    const [kind, id] = q.pop();
    const goS = (t) => { if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); } };
    const goB = (b) => { if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); } };
    if (kind === 's') {
      for (const t of (adj.get(id) || [])) goS(t);
      for (const b of (sToB.get(id) || [])) goB(b);
      for (const t of (edges.dSS.get(id) || [])) goS(t);
      for (const b of (edges.dSB.get(id) || [])) goB(b);
      if (extra) {
        for (const t of (extra.xSS.get(id) || [])) goS(t);
        for (const b of (extra.xSB.get(id) || [])) goB(b);
      }
    } else {
      for (const t of (bToS.get(id) || [])) goS(t);
      for (const b of (bToB.get(id) || [])) goB(b);
      for (const t of (edges.dBS.get(id) || [])) goS(t);
      for (const b of (edges.dBB.get(id) || [])) goB(b);
    }
  }
  return { seenS, seenB };
}

const edgesNone = buildEdges('none');
const edgesStatic = edgesNone; // op35/41/34 only == mode 'none' (no verdicts)
const edgesUnion = buildEdges('union');
const edgesWin = buildEdges('win');
const edgesLose = buildEdges('lose');
const flag = verdictFlagEdges();

const A = bfs({ edges: { dSS: new Map(), dSB: new Map(), dBS: new Map(), dBB: new Map() } });
const B = bfs({ edges: edgesStatic });
const C = bfs({ edges: edgesUnion });
const D = bfs({ edges: edgesWin });
const E = bfs({ edges: edgesLose });
const G = bfs({ edges: edgesUnion, extra: flag });
const F = bfs({ edges: edgesUnion, extra: flag, dropBuy: true });

const endingScenes = reachNote.endingScenes;
const hit = (seenS) => endingScenes.filter((s) => seenS.has(s));
const srt = (set) => [...set].sort((a, b) => a - b);

// Per-ending (0..39) host reachability + drain under a closure.
function opsOfHex(hex) {
  const b = Buffer.from(hex, 'hex'); const out = []; let i = 0;
  while (i < b.length) { const o = b[i++]; const n = W[o]; if (n === undefined) return null; i += n; out.push(o); }
  return out;
}
function endingTable(seenS, seenB) {
  const rows = [];
  for (let id = 0; id < 40; id += 1) {
    const e = endingsDoc.endings[id];
    let reachSites = 0; let drainSites = 0; const hosts = new Set();
    for (const s of e.sites) {
      const reached = s.bank === 'scene' ? seenS.has(s.scene) : seenB.has(s.asset);
      if (!reached) continue;
      reachSites += 1;
      hosts.add(s.bank === 'scene' ? `s${s.scene}` : `b${s.asset}`);
      const rec = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
      const chunk = rec?.functions.chunks.find((c) => c.id === s.funcChunk);
      const ops = chunk?.hex ? opsOfHex(chunk.hex) : null;
      if (ops && ops.every((o) => IMPL.has(o))) drainSites += 1;
    }
    rows.push({ ending: id, siteCount: e.siteCount, reachSites, drainSites, hosts: [...hosts].sort() });
  }
  return rows;
}
const tG = endingTable(G.seenS, G.seenB);
const tF = endingTable(F.seenS, F.seenB);

// Drain-reachable chunk recounts under G (to name moved drain tallies).
function drainRecount(seenS, seenB) {
  const drains = (hex) => { const ops = opsOfHex(hex); return ops && ops.every((o) => IMPL.has(o)); };
  let op80reach = 0; let op80both = 0; let s111 = 0; let s111d = 0; let b111 = 0; let b111d = 0;
  for (const rec of scenario.byScene.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = opsOfHex(c.hex); if (!ops) continue;
      if (ops.includes(80) && seenS.has(rec.id)) { op80reach += 1; if (drains(c.hex)) op80both += 1; }
      if (ops.includes(111)) { s111 += 1; if (drains(c.hex)) s111d += 1; }
    }
  }
  for (const rec of scenario.bySystem.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = opsOfHex(c.hex); if (!ops) continue;
      if (ops.includes(111)) { b111 += 1; if (drains(c.hex)) b111d += 1; }
    }
  }
  let b111reach = 0; let b111reachD = 0;
  for (const rec of scenario.bySystem.values()) {
    if (!seenB.has(rec.id)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = opsOfHex(c.hex); if (!ops || !ops.includes(111)) continue;
      b111reach += 1; if (drains(c.hex)) b111reachD += 1;
    }
  }
  return { op80reach, op80both, s111, s111d, b111, b111d, b111reach, b111reachD };
}
const drainG = drainRecount(G.seenS, G.seenB);

// In-edge diagnostics for unreachable-ending hosts.
function inEdges(scene) {
  const place = graph.edges.filter((e) => e.target === scene).map((e) => e.from);
  const entry = (graph.entry.edges || []).filter((e) => e.target === scene).map((e) => e.from);
  return { place: [...new Set(place)].sort((a, b) => a - b), entry: [...new Set(entry)].sort((a, b) => a - b) };
}

const out = {
  note: 'RoP4 reachability REFLOW with QTE-verdict dispatch folded in (guards-ignored bar).',
  closures: {
    A_base: { scenes: A.seenS.size, banks: A.seenB.size, endingsHit: hit(A.seenS).length },
    B_static: { scenes: B.seenS.size, banks: B.seenB.size, endingsHit: hit(B.seenS).length },
    C_verdictUnion: { scenes: C.seenS.size, banks: C.seenB.size, endingsHit: hit(C.seenS).length },
    D_winOnly: { scenes: D.seenS.size, banks: D.seenB.size, endingsHit: hit(D.seenS).length },
    E_loseOnly: { scenes: E.seenS.size, banks: E.seenB.size, endingsHit: hit(E.seenS).length },
    G_flagchain: { scenes: G.seenS.size, banks: G.seenB.size, endingsHit: hit(G.seenS).length },
    F_free: { scenes: F.seenS.size, banks: F.seenB.size, endingsHit: hit(F.seenS).length },
  },
  sets: {
    C_scenes: srt(C.seenS), C_banks: srt(C.seenB), C_hit: hit(C.seenS), C_missed: endingScenes.filter((s) => !C.seenS.has(s)),
    G_scenes: srt(G.seenS), G_banks: srt(G.seenB), G_hit: hit(G.seenS), G_missed: endingScenes.filter((s) => !G.seenS.has(s)),
    G_minus_C_scenes: srt(G.seenS).filter((s) => !C.seenS.has(s)),
    G_minus_C_banks: srt(G.seenB).filter((b) => !C.seenB.has(b)),
    C_minus_B_scenes: srt(C.seenS).filter((s) => !B.seenS.has(s)),
    F_scenes: srt(F.seenS), F_banks: srt(F.seenB), F_hit: hit(F.seenS),
    G_minus_F_scenes: srt(G.seenS).filter((s) => !F.seenS.has(s)),
  },
  discrepancy: {
    routeRestated: { scenes: routeClosure.restated.sceneCount, banks: routeClosure.restated.bankCount, endings: routeClosure.restated.endingsHitCount },
    entryBase: { scenes: entryClosure.sceneCount, banks: entryClosure.bankCount, endings: entryClosure.endingHitCount },
    restatedSubsetOfFixpoint: routeClosure.restated.scenes.every((s) => B.seenS.has(s)),
    restatedMissing: routeClosure.restated.scenes.filter((s) => !B.seenS.has(s)),
    newBanksAreVTargets: routeClosure.restated.newBanks,
    newBankAssetsInBase: routeClosure.restated.newBanks.map((v) => v + 172).filter((a) => new Set(entryClosure.banks).has(a)),
  },
  flagEdges: { count: flag.evidence.length, evidence: flag.evidence },
  s1map1exit: {
    f44pair: funcOps(scenario.byScene.get(1), 38).filter((s) => s.chunk === 44).map((s) => s.ops),
    c27hex: scenario.byScene.get(1).conditions.chunks.find((c) => c.id === 27)?.hex ?? null,
    c27refs: (() => { try { return condFuncRefs(scenario.byScene.get(1), 27).map((r) => r.func); } catch { return null; } })(),
    f45ops: funcOps(scenario.byScene.get(1), 112).filter((s) => s.chunk === 45),
    inC: C.seenS.has(22), inB: B.seenS.has(22),
  },
  endingsPurchased: tG,
  endingsFree: tF,
  drainUnderG: drainG,
  inEdgeDiag: (() => {
    const d = {};
    for (const s of G.seenS.has(88) ? [] : [88, 157, 161]) d[s] = inEdges(s);
    return d;
  })(),
  tallies: {
    op38sites: [...scenario.byScene.values(), ...scenario.bySystem.values()].reduce((a, r) => a + funcOps(r, 38).length, 0),
    op35sites: [...scenario.byScene.values(), ...scenario.bySystem.values()].reduce((a, r) => a + funcOps(r, 35).length, 0),
    op111sites: endingsDoc.siteTotal,
    censusImages: null,
  },
};

fs.writeFileSync(path.join(HERE, 'reflow.json'), JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify({
  closures: out.closures,
  GminusC: { scenes: out.sets.G_minus_C_scenes, banks: out.sets.G_minus_C_banks },
  CminusB: out.sets.C_minus_B_scenes,
  flagEdges: out.flagEdges.count,
  drainUnderG: out.drainUnderG,
  endingsReachableHost: tG.filter((r) => r.reachSites > 0).length,
  endingsReachableDraining: tG.filter((r) => r.drainSites > 0).length,
  endingsUnreachable: tG.filter((r) => r.reachSites === 0).map((r) => r.ending),
  freeReachableHost: tF.filter((r) => r.reachSites > 0).length,
}, null, 1));
