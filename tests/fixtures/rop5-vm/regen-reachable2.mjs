// Regen tests/fixtures/rop5-vm/chapter2.json — the opcode closure the game walks
// as the story CONTINUES past chapter 1, computed the same honest way round 4
// computed chapter1.json (a graph walk of the real staged corpus, never a sample;
// Q-progress §1/§2). Edges = call(op3/4/5) + branch(op102-def/op104-branch) +
// op224-fire10, resolved through the shipped range table (MapScriptToFile
// @0x1d7bb1); a target with no staged chunk is counted, not guessed.
// SEEDS: the near episode bands the continuation crosses into. Each is grounded
// by data: the op83 clear blocks are the chapter-clear nodes 0..15 (each operand
// = the SUBCHAPTER main node it marks cleared, Q-progress §1b), and the episode
// controllers 3000/8000/11000/16000/17000/… plus their op3-called scene blocks
// (the dialogue the player reads). The chapter-1 prologue band is NOT re-seeded.
// Usage: node tests/fixtures/rop5-vm/regen-reachable2.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const smeta = JSON.parse(fs.readFileSync(
  path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8'));
const sbin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
const realChunk = (i) => {
  const e = smeta[i];
  return { bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
};

const c1 = realChunk(1);
const u32e = (o) => c1.bytes.readUInt32LE(c1.bank + o);
const count = c1.bytes.readUInt16LE(c1.bank + 6);
const ranges = [];
for (let i = 0; i < count; i++) {
  const o = 8 + i * 12;
  ranges.push({ file: u32e(o), lo: u32e(o + 4) | 0, hi: u32e(o + 8) | 0 });
}
const stagedMaxFile = smeta.length - 2;
const mapFile = (id) => {
  const sid = id | 0;
  if (sid < 1000) return 0;
  for (const e of ranges) {
    const loSign = e.lo < 0 ? -1 : 0, hiSign = e.hi < 0 ? -1 : 0, s = sid < 0 ? -1 : 0;
    if (loSign > s) continue;
    if (loSign === s && e.lo > sid) continue;
    if (s > hiSign) continue;
    if (s === hiSign && sid > e.hi) continue;
    return e.file;
  }
  return -1;
};
const byChunk = new Map();
for (let i = 1; i < smeta.length; i++) {
  const raw = realChunk(i);
  const { blocks } = parseRoP5Script(raw.bytes, { bank: raw.bank, count: raw.count, chunkIndex: i });
  const map = new Map();
  for (const b of blocks) if (!map.has(b.id)) map.set(b.id, b.commands);
  byChunk.set(i, map);
}
const loadCmds = (id) => {
  const file = mapFile(id);
  if (file < 0 || file > stagedMaxFile) return null;
  const m = byChunk.get(file + 1);
  return m && m.has(id) ? m.get(id) : null;
};
const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

// controllers = the X000 episode entries; their op3 targets are the scenes the
// player reads; the op83 clear blocks are seeded too (they sit inside the
// controllers' map-event flow and reach the transition's tail).
const controllers = [];
const clears = [];
for (const [, m] of byChunk) {
  for (const [id, cmds] of m) {
    if (id % 1000 === 0 && id >= 3000) {
      const calls = cmds.filter((c) => c.op === 3).map((c) => (c.args.argv[0] || {}).raw).filter(Number.isInteger);
      controllers.push({ id, calls: [...new Set(calls)].sort((a, b) => a - b) });
    }
    for (const cmd of cmds) {
      if (cmd.op === 83) { const a = cmd.args.argv[0] || {}; if (!a.indirect) clears.push({ block: id, node: a.raw }); }
    }
  }
}
controllers.sort((a, b) => a.id - b.id);
clears.sort((a, b) => a.node - b.node);

const targetsOf = (cmd) => {
  const { op } = cmd;
  let idx = -1, via = null;
  if (op === 3 || op === 4 || op === 5) { idx = 0; via = `op${op}`; }
  else if (op === 102) { idx = 3; via = 'op102-def'; }
  else if (op === 104) { idx = 1; via = 'op104-branch'; }
  else if (op === 224) return [{ id: 10, via: 'op224-fire10' }];
  if (idx < 0) return [];
  const a = cmd.args.argv[idx];
  if (!a) return [{ miss: 'no-arg', via }];
  if (a.indirect) return [{ indirect: true, via }];
  return [{ id: a.w === 'u32' ? (a.raw | 0) : s16(a.raw), via }];
};

// seed = controllers' scene targets + the clear blocks + the near-episode bands
// (17000/16000) the continuation enters (the controller for node 3+), and the
// first scene of each controller's own band when the target is inside it.
const seeds = new Set([
  ...clears.map((c) => c.block),
  ...controllers.map((c) => c.id),
  ...controllers.flatMap((c) => c.calls),
]);
// keep only seeds that load (a real staged block)
const loadableSeeds = [...seeds].filter((id) => loadCmds(id) !== null).sort((a, b) => a - b);

const attribution = new Map();
const opHist = new Map();
const edgeMiss = [];
const edgeIndirect = [];
const runSeed = (seed) => {
  const queue = [seed];
  if (!attribution.has(seed)) attribution.set(seed, 0);
  while (queue.length) {
    const id = queue.shift();
    const depth = attribution.get(id);
    const cmds = loadCmds(id);
    if (!cmds) continue;
    for (const cmd of cmds) {
      const { op } = cmd;
      let e = opHist.get(op);
      if (!e) { e = { count: 0, blocks: new Set() }; opHist.set(op, e); }
      e.count += 1;
      if (e.blocks.size < 6) e.blocks.add(id);
      for (const t of targetsOf(cmd)) {
        if (t.indirect) { edgeIndirect.push({ from: id, via: t.via }); continue; }
        if (t.miss) continue;
        const bid = t.id;
        if (bid <= 0) continue;
        const file = mapFile(bid);
        if (file < 0 || file > stagedMaxFile || loadCmds(bid) === null) {
          edgeMiss.push({ from: id, via: t.via, id: bid });
          continue;
        }
        if (!attribution.has(bid)) { attribution.set(bid, depth + 1); queue.push(bid); }
      }
    }
  }
};
loadableSeeds.forEach(runSeed);

const cov = JSON.parse(fs.readFileSync(path.join(here, 'coverage.json'), 'utf8'));
const rank = [...opHist.entries()].sort((a, b) => a[0] - b[0]).map(([op, e]) => ({
  op, count: e.count, sampleBlocks: [...e.blocks], status: cov.ops[op].status,
}));
const out = {
  meta: {
    entry: 'story continuation past chapter 1: episode controllers + their op3 scene bands + every op83 clear block (nodes 0..15), each cited by block id',
    walk: 'call(op3/4/5) + branch(op102-def/op104-branch) + op224-fire10; cross-file via the range table @0x1d7bb1',
    seeds: loadableSeeds.length,
    blocksReached: attribution.size,
    totalCmds: [...opHist.values()].reduce((n, e) => n + e.count, 0),
    edgesMiss: edgeMiss.length,
    edgesIndirect: edgeIndirect.length,
    clearBlocks: clears,
  },
  rank,
  blocks: [...attribution.keys()].sort((a, b) => a - b),
  refusedReachable: rank.filter((r) => r.status === 'refused').map((r) => r.op),
};
fs.writeFileSync(path.join(here, 'chapter2.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(`seeds ${out.meta.seeds}, blocks ${out.meta.blocksReached}, cmds ${out.meta.totalCmds}`);
console.log(`reachable ops ${rank.length}, refused among them: [${out.refusedReachable.join(',')}]`);
console.log(`edge misses ${edgeMiss.length}, indirect ${edgeIndirect.length}`);
for (const r of rank.filter((x) => x.status === 'refused')) {
  console.log(`  refused op ${String(r.op).padStart(3)} n=${r.count} blocks=${r.sampleBlocks.slice(0, 4).join(',')}`);
}
