// Regen tests/fixtures/rop5-vm/chapter1.json — the opcode closure reachable
// from the New-Game entry chain (chapter 1). Seeds, in player order: block 1
// (boot entry, boot.json) then the whole chapter-1 band the game fires scene
// ids from: file 1 = chunk 2 = block ids 1000..1499 (range table entry
// {file 1, lo 1000, hi 1499}; staged blocks 1001..1451 = 186 blocks, 3013
// cmds). The band's only map op is block 1255 op75 -> map 111 (the chapter
// boundary); no op76/78 def-offset writer ships inside the band, so external
// scene fires cannot escape it. Seed + closure = the honest static
// chapter-1 reachable set (never sampling).
// Edges = call + branch graph only:
//   op3  CallBlock        -> argv0 u32 target (AutoBranch @0x1d7ee0)
//   op4/5 JumpBlock       -> argv0 u32 target (AutoJump @0x1d7ddc; absent)
//   op102 SetSelectStart  -> argv3 s16 default branch ([0xfc], RunEventScript)
//   op104 SetSelectA      -> argv1 u32 branch ([0x114+i*4], RunEventScript)
//   op224 CheckCursorAny  -> constant fire of block 10 (@0x113254)
// Unresolvable edges (indirect target, or a file with no staged chunk) are
// counted, not guessed. Targets resolve through the shipped range table
// exactly like MapScriptToFile @0x1d7bb1 (miss => Load 0x100 => dead).
// Usage: node tests/fixtures/rop5-vm/regen-reachable.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const smeta = JSON.parse(fs.readFileSync(
  path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8',
));
const sbin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));

const realChunk = (i) => {
  const e = smeta[i];
  return {
    bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen),
    bank: e.bank,
    count: e.hdrB,
  };
};

// ---- range table (chunk 1 databank head, J-vm §2) ----
const c1 = realChunk(1);
const u32e = (o) => c1.bytes.readUInt32LE(c1.bank + o);
const count = c1.bytes.readUInt16LE(c1.bank + 6);
const ranges = [];
for (let i = 0; i < count; i++) {
  const o = 8 + i * 12;
  ranges.push({ file: u32e(o), lo: u32e(o + 4) | 0, hi: u32e(o + 8) | 0 });
}
const stagedMaxFile = smeta.length - 2; // chunk idx f+1 staged up to smeta.length-1

const mapFile = (id) => {
  const sid = id | 0;
  if (sid < 1000) return 0; // sign==0 && id<1000 => file 0 (control 1)
  for (const e of ranges) {
    const loSign = e.lo < 0 ? -1 : 0;
    const hiSign = e.hi < 0 ? -1 : 0;
    const s = sid < 0 ? -1 : 0;
    if (loSign > s) continue;
    if (loSign === s && e.lo > sid) continue;
    if (s > hiSign) continue;
    if (s === hiSign && sid > e.hi) continue;
    return e.file;
  }
  return -1;
};

// ---- parse every staged chunk, index blocks by chunk AND globally ----
const byChunk = new Map(); // chunk idx -> Map<id, cmds>
for (let i = 1; i < smeta.length; i++) {
  const raw = realChunk(i);
  const { blocks } = parseRoP5Script(raw.bytes, {
    bank: raw.bank, count: raw.count, chunkIndex: i,
  });
  const map = new Map();
  for (const b of blocks) if (!map.has(b.id)) map.set(b.id, b.commands);
  byChunk.set(i, map);
}
// VM-faithful load (@0x1d7bb1 + SearchScriptNo + ensure): range table picks
// the chunk; a block elsewhere (shadow/absent file) does NOT count.
const loadCmds = (id) => {
  const file = mapFile(id);
  if (file < 0 || file > stagedMaxFile) return null;
  const m = byChunk.get(file + 1);
  return m && m.has(id) ? m.get(id) : null;
};
const loadable = (id) => loadCmds(id) !== null;

const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

// ---- player-order BFS over the call/branch graph ----
const attribution = new Map(); // block id -> { seed, depth }
const opHist = new Map(); // op -> { count, first: [seed,depth], sampleBlocks }
const edgeMiss = []; // { from, via, id, reason }
const edgeIndirect = []; // { from, via }
const seeds = [1, ...[...(byChunk.get(2)?.keys() ?? [])]
  .filter((id) => id >= 1000 && id <= 1499).sort((a, b) => a - b)];

const targetsOf = (cmd) => {
  const { op } = cmd;
  let idx = -1;
  let via = null;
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

const runSeed = (seed, seedRank) => {
  const queue = [seed];
  if (!attribution.has(seed)) attribution.set(seed, { seed: seedRank, depth: 0 });
  while (queue.length) {
    const id = queue.shift();
    const { depth } = attribution.get(id);
    const cmds = loadCmds(id);
    if (!cmds) continue;
    for (const cmd of cmds) {
      const { op } = cmd;
      const mine = attribution.get(id);
      let e = opHist.get(op);
      if (!e) { e = { count: 0, first: [mine.seed, mine.depth], sampleBlocks: [] }; opHist.set(op, e); }
      e.count += 1;
      if (mine.seed < e.first[0]
        || (mine.seed === e.first[0] && mine.depth < e.first[1])) {
        e.first = [mine.seed, mine.depth];
      }
      if (e.sampleBlocks.length < 3 && !e.sampleBlocks.includes(id)) e.sampleBlocks.push(id);
      for (const t of targetsOf(cmd)) {
        if (t.indirect) { edgeIndirect.push({ from: id, via: t.via }); continue; }
        if (t.miss) { edgeMiss.push({ from: id, via: t.via, id: null, reason: t.miss }); continue; }
        const bid = t.id;
        if (bid <= 0) continue; // -1 default = none; 0 is not a block
        const file = mapFile(bid);
        if (file < 0 || file > stagedMaxFile || !loadable(bid)) {
          // faithful: Load @0x1d7d95 returns 0x100 (dead target: op3-miss
          // stays silent+stale in the engine, fires refuse unknown-block).
          edgeMiss.push({
            from: id, via: t.via, id: bid,
            reason: file < 0 ? 'no-range'
              : file > stagedMaxFile ? 'file-not-staged' : 'table-chunk-miss',
          });
          continue;
        }
        if (!attribution.has(bid)) {
          attribution.set(bid, { seed: seedRank, depth: depth + 1 });
          queue.push(bid);
        }
      }
    }
  }
};
seeds.forEach((s, rank) => runSeed(s, rank));

// ---- report ----
const cov = JSON.parse(fs.readFileSync(path.join(here, 'coverage.json'), 'utf8'));
const rank = [...opHist.entries()]
  .sort((a, b) => (a[1].first[0] - b[1].first[0])
    || (a[1].first[1] - b[1].first[1])
    || (a[0] - b[0]))
  .map(([op, e]) => ({
    op,
    count: e.count,
    firstSeed: seeds[e.first[0]],
    firstDepth: e.first[1],
    sampleBlocks: e.sampleBlocks,
    status: cov.ops[op].status,
  }));
const out = {
  meta: {
    entry: 'New Game -> fireBlock(1); chapter-1 band file1=chunk2 ids 1000..1499 (seeded in id order)',
    walk: 'call(op3/4/5) + branch(op102-def/op104-branch) + op224-fire10, per-seed BFS',
    seeds: seeds.length,
    blocksReached: attribution.size,
    totalCmds: [...opHist.values()].reduce((n, e) => n + e.count, 0),
    edgesMiss: edgeMiss.length,
    edgesIndirect: edgeIndirect.length,
  },
  rank,
  blocks: [...attribution.keys()].sort((a, b) => a - b),
  refusedReachable: rank.filter((r) => r.status === 'refused').map((r) => r.op),
  edgeMiss,
  edgeIndirect: edgeIndirect.slice(0, 60),
};
fs.writeFileSync(
  path.join(here, 'chapter1.json'),
  `${JSON.stringify(out, null, 1)}\n`,
);
console.log(`seeds ${out.meta.seeds}, blocks reached ${out.meta.blocksReached}, cmds ${out.meta.totalCmds}`);
console.log(`reachable ops: ${rank.length}, refused among them: [${out.refusedReachable.join(',')}]`);
console.log(`edge misses: ${edgeMiss.length}, indirect edges: ${edgeIndirect.length}`);
for (const r of rank.filter((x) => x.status === 'refused')) {
  console.log(`  op ${String(r.op).padStart(3)} n=${r.count} first=${r.firstSeed}/d${r.firstDepth} blocks=${r.sampleBlocks.join(',')}`);
}
const missSeen = new Map();
for (const m of edgeMiss) {
  const k = `${m.via}:${m.reason}`;
  missSeen.set(k, (missSeen.get(k) ?? 0) + 1);
}
console.log('miss reasons:', JSON.stringify(Object.fromEntries(missSeen)));
