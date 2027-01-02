/** RoP4 drain builder — marginal-drain ranking + greedy cover (READ-ONLY sources).
 *
 * Reads (never writes): src/game/rop4/{opcode,vm-rop4}.js (widths + live
 * implemented set), tests/fixtures/rop4-{scenario,reach2,coverage,endings}/.
 * Writes: tests/fixtures/rop4-drain/drain.json (this directory only).
 * No browser. No src/ writes.
 *
 * Model: every function chunk in the dispatch-fixpoint candidate set
 * (reach2.json restated: 134 scenes / 95 banks) decodes to an op list
 * (frozen FUNCTION_WIDTHS_ROP4 byte-walk); its BLOCKER SET is the set of
 * unimplemented function ops it contains. A chunk DRAINS iff its blocker
 * set is empty. Marginal drain of op X = chunks whose blocker set is
 * exactly {X}. Greedy cover: repeatedly land the op that drains the most
 * still-blocked chunks (ties -> lower op number).
 *
 * Run: node tests/fixtures/rop4-drain/build-drain.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const { FUNCTION_WIDTHS_ROP4 } = await import('../../../src/packs/rop4/domain/opcode.js');
const { ROP4_FUNCTION_ROUTES } = await import('../../../src/packs/rop4/application/vm.js');

const W = [...FUNCTION_WIDTHS_ROP4];
const scenario = JSON.parse(read('tests/fixtures/rop4-scenario/scenario.json'));
const closure = JSON.parse(read('tests/fixtures/rop4-entry-edges/closure.json'));
const reach2 = JSON.parse(read('tests/fixtures/rop4-reach2/reach2.json'));
const cov = JSON.parse(read('tests/fixtures/rop4-coverage/coverage.json'));
const endingsDoc = JSON.parse(read('tests/fixtures/rop4-endings/endings.json'));

const liveRun = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
const impl = new Set(cov.implementedOps);
if (JSON.stringify([...impl].sort((a, b) => a - b)) !== JSON.stringify([...liveRun].sort((a, b) => a - b))) {
  throw new Error('live VM implemented set drifted from coverage.json census');
}
const unimpl = cov.ops.filter((o) => !o.impl).map((o) => o.op);
const byOp = new Map(cov.ops.map((o) => [o.op, o]));

const reachScenes = new Set(reach2.restated.scenes);
const reachBanks = new Set(closure.banks);

function decodeOps(hex) {
  const b = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    if (op > 120) throw new Error(`op byte ${op} out of range`);
    ops.push(op);
    i += W[op];
  }
  return ops;
}

// key -> { ops:[], bl:[] }
const chunks = new Map();
for (const rec of scenario.scenes) {
  if (!reachScenes.has(rec.id)) continue;
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const ops = decodeOps(c.hex);
    chunks.set(`scene:${rec.id}:F${c.id}`, {
      ops,
      bl: [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b),
    });
  }
}
for (const rec of scenario.systemBanks) {
  if (!reachBanks.has(rec.assetId)) continue;
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const ops = decodeOps(c.hex);
    chunks.set(`bank:${rec.assetId}:F${c.id}`, {
      ops,
      bl: [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b),
    });
  }
}

const drainsUnder = (have) => {
  let n = 0;
  for (const v of chunks.values()) if (v.bl.every((o) => have.has(o))) n += 1;
  return n;
};

const baseline = drainsUnder(impl);

// Marginal drain from a given state: chunks blocked ONLY by op o (o not yet had).
function marginalFrom(have) {
  return unimpl
    .filter((o) => !have.has(o))
    .map((o) => {
      let n = 0;
      for (const v of chunks.values()) {
        if (v.bl.every((x) => have.has(x))) continue; // already drains
        if (v.bl.every((x) => have.has(x) || x === o)) n += 1;
      }
      return { op: o, drain: n, appear: byOp.get(o).reachChunks };
    })
    .sort((a, b) => b.drain - a.drain || a.op - b.op);
}

const marginal = marginalFrom(impl);
const zeroDrain = marginal.filter((m) => m.drain === 0).map((m) => m.op);

function greedy(have0) {
  const have = new Set(have0);
  const order = [];
  const curve = [{ n: 0, total: drainsUnder(have), gain: 0, op: null }];
  const rem = unimpl.filter((o) => !have.has(o)); // ascending op order = tie-break
  const pool = new Set(rem);
  const gainOf = (base, o) => {
    let n = 0;
    for (const v of chunks.values()) {
      if (v.bl.every((x) => base.has(x))) continue;
      if (v.bl.every((x) => base.has(x) || x === o)) n += 1;
    }
    return n;
  };
  while (pool.size > 0) {
    const base = new Set([...have, ...order]);
    let best = null;
    let bestGain = -1;
    for (const o of rem) {
      if (!pool.has(o)) continue;
      const n = gainOf(base, o);
      if (n > bestGain) {
        bestGain = n;
        best = o;
      }
    }
    if (bestGain <= 0) {
      // Single ops stall: remaining chunks need coordinated pairs. Take the
      // best pair as one step (recorded as op:[a,b]), then continue.
      const list = rem.filter((o) => pool.has(o));
      let pBest = null;
      let pGain = -1;
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          let n = 0;
          for (const v of chunks.values()) {
            if (v.bl.every((x) => base.has(x))) continue;
            if (v.bl.every((x) => base.has(x) || x === list[i] || x === list[j])) n += 1;
          }
          if (n > pGain) {
            pGain = n;
            pBest = [list[i], list[j]];
          }
        }
      }
      if (pGain <= 0) break; // nothing left drains (should not happen)
      order.push(...pBest);
      pool.delete(pBest[0]);
      pool.delete(pBest[1]);
      curve.push({ n: order.length, total: drainsUnder(new Set([...have, ...order])), gain: pGain, op: pBest });
      continue;
    }
    order.push(best);
    pool.delete(best);
    curve.push({ n: order.length, total: drainsUnder(new Set([...have, ...order])), gain: bestGain, op: best });
  }
  return { order, curve };
}

const greedyBase = greedy(impl);

// The five queued diffs (op35 already in the live 51; conds 7/8 are cond-space,
// outside the function-chunk drain model — counted as pending context only).
const PENDING_OPS = [41, 50, 51, 52, 54, 81, 6, 68, 103, 36].sort((a, b) => a - b);
const PENDING_CONDS = [7, 8];
const havePending = new Set([...impl, ...PENDING_OPS]);
const pendingDrain = drainsUnder(havePending);
const marginalPending = marginalFrom(havePending);
const greedyPending = greedy(havePending);

// op80 (scene transition, implemented) and op111 (ending unlock, implemented).
const op80Scene = [...chunks.entries()].filter(([k, v]) => k.startsWith('scene:') && v.ops.includes(80));
const op80Drained = op80Scene.filter(([, v]) => v.bl.length === 0).map(([k]) => k).sort();
const op80Blocked = op80Scene
  .filter(([, v]) => v.bl.length > 0)
  .map(([k, v]) => ({ chunk: k, blockers: v.bl }))
  .sort((a, b) => a.blockers.length - b.blockers.length || (a.chunk < b.chunk ? -1 : 1));

const op111Scene = [...chunks.entries()].filter(([k, v]) => k.startsWith('scene:') && v.ops.includes(111));
const op111Bank = [...chunks.entries()].filter(([k, v]) => k.startsWith('bank:') && v.ops.includes(111));

// ending id per chunk: re-walk bytes to read the operand after each op111.
function endingIdsFor(key) {
  const [kind, rest] = key.split(':');
  const id = Number(rest);
  const rec = kind === 'scene'
    ? scenario.scenes.find((r) => r.id === id)
    : scenario.systemBanks.find((r) => r.assetId === id);
  const chunkId = Number(key.slice(key.lastIndexOf('F') + 1));
  const ch = rec.functions.chunks.find((c) => c.id === chunkId);
  const bytes = Buffer.from(ch.hex, 'hex');
  const ids = [];
  let i = 0;
  while (i < bytes.length) {
    const op = bytes[i++];
    if (op === 111) ids.push(bytes[i]);
    i += W[op];
  }
  return ids;
}

const op111All = [...op111Scene, ...op111Bank].map(([k, v]) => ({
  chunk: k,
  blockers: v.bl,
  endings: endingIdsFor(k),
}));
op111All.sort((a, b) => a.blockers.length - b.blockers.length || (a.chunk < b.chunk ? -1 : 1));

// Per-ending-scene table (29 fixpoint ending scenes).
const perEnding = reach2.restated.endingsHit.map((s) => {
  const local = op111Scene
    .filter(([k]) => k.startsWith(`scene:${s}:`))
    .map(([k, v]) => ({ chunk: k, blockers: v.bl, endings: endingIdsFor(k) }))
    .sort((a, b) => a.blockers.length - b.blockers.length || (a.chunk < b.chunk ? -1 : 1));
  // endings.json cross-ref: which ending ids claim this scene.
  const claimed = [];
  for (const id of Object.keys(endingsDoc.endings)) {
    for (const st of endingsDoc.endings[id].sites) {
      if (st.bank === 'scene' && st.scene === s) {
        claimed.push(Number(id));
        break;
      }
    }
  }
  const best = local[0] || null;
  const remaining = best ? best.blockers.filter((o) => !havePending.has(o)) : null;
  return {
    scene: s,
    endingIds: claimed.sort((a, b) => a - b),
    sceneChunks: local,
    minBlockers: best ? best.blockers : null,
    minChunk: best ? best.chunk : null,
    pendingRemaining: remaining,
  };
});
perEnding.sort((a, b) => a.scene - b.scene);

// Census cross-check: recompute appearance (reachable chunks containing op,
// implemented or not) and compare against coverage.json reachChunks.
const appearLive = new Map();
for (const [, v] of chunks) {
  for (const o of new Set(v.ops)) appearLive.set(o, (appearLive.get(o) || 0) + 1);
}
const appearanceMismatches = [];
for (const o of cov.ops) {
  const live = appearLive.get(o.op) || 0;
  if (live !== o.reachChunks) appearanceMismatches.push({ op: o.op, census: o.reachChunks, live });
}

const out = {
  note: 'RoP4 marginal-drain ranking + greedy cover. Level: DRAIN (chunks that stop halting), not appearances, not sites. Sources: scenario.json + reach2.json (134-scene fixpoint) + closure.json (95 banks) + coverage.json + endings.json.',
  implementedOps: [...impl].sort((a, b) => a - b),
  unimplementedOps: [...unimpl].sort((a, b) => a - b),
  reachable: { scenes: reach2.restated.sceneCount, banks: closure.bankCount, chunks: chunks.size },
  baseline,
  tier2check: drainsUnder(new Set([...impl, 68, 103, 36])),
  marginal,
  zeroDrain,
  greedyBase,
  pending: {
    ops: PENDING_OPS,
    conds: PENDING_CONDS,
    condNote: 'conds 7/8 gate dynamic dispatch (cond chunks), not function-chunk drain; no static reachable edge is cond-7/8-gated per census.',
    drain: pendingDrain,
    gainOverBaseline: pendingDrain - baseline,
    marginalFromPending: marginalPending,
    zeroFromPending: marginalPending.filter((m) => m.drain === 0).map((m) => m.op),
    greedy: greedyPending,
  },
  op80: {
    sceneChunks: op80Scene.length,
    alreadyDraining: op80Drained.length,
    alreadyExamples: op80Drained.slice(0, 8),
    minBlocked: op80Blocked.slice(0, 6),
  },
  op111: {
    sceneChunks: op111Scene.length,
    bankChunks: op111Bank.length,
    minOverall: op111All.slice(0, 6),
    minSceneLocal: op111Scene
      .map(([k, v]) => ({ chunk: k, blockers: v.bl, endings: endingIdsFor(k) }))
      .sort((a, b) => a.blockers.length - b.blockers.length || (a.chunk < b.chunk ? -1 : 1))[0],
  },
  perEnding,
  censusCheck: {
    appearanceMismatches,
    proseNote: 'COVERAGE.md section 2 was regenerated from the fixture post-landing (drain-ranked over the fixpoint); the appearance table it replaced is superseded, not preserved.',
  },
};

fs.writeFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'),
  JSON.stringify(out, null, 1) + '\n',
);
console.log(`chunks=${chunks.size} baseline=${baseline} pending=${pendingDrain} zeros=${zeroDrain.length}`);
console.log(`greedyBase head: ${greedyBase.order.slice(0, 8).join(',')}`);
console.log(`greedyPending head: ${greedyPending.order.slice(0, 8).join(',')}`);
