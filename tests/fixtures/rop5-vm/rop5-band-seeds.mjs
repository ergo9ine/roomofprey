// rop5-band-seeds.mjs — [p5-EA] the defOffset a playthrough carries into each
// branch-def-gated block, derived BYTE-FROM-DATA (never a guess).
//
// Why these blocks stop: their select tails (op104 argv1 / op102 argv3) fire a
// small LOCAL id; the engine's RunEventScript @0x150f0e adds cGameInGameState
// +0x20 (defOffset) to it (@0x150f0e `ldr r3,[r4,#0x20]; adds r5,r5,r3`, gated
// only by this+0x4b and the caller's arg4 — NOT the +0x24 defLock, which
// @0x14f0fa proves gates only the SetDefScriptOffset WRITE). Walked standalone
// the census carries defOffset=0, so local+0 is an unknown block.
//
// The offset is armed by op76/op78 (SetDefScriptOffset). Each arm operand is a
// real u32 in the shipped scripts. A block X belongs to band O iff every one of
// X's select tails resolves to a loadable block whose id is within +/-1000 of X
// (its own band) AND X itself is within +/-1000 of O. When exactly one armed O
// satisfies this, that is the offset a playthrough carries into X: seed it.
// When none does, X's offset comes from the LoadField map-record leg (@0x14f145,
// [mapRec+0x58]) — the world-map node->scene edge, not present in the script
// closure — so it stays an honest route-leg seam (never a guessed number).
//
// Usage: node tests/fixtures/rop5-vm/rop5-band-seeds.mjs  (prints a table)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');

export const loadScriptBlocks = (function () {
  let cache = null;
  return function loadScriptBlocksCached() {
    if (!cache) cache = buildScriptBlocks();
    return cache;
  };
})();

function buildScriptBlocks() {
  const smeta = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8'));
  const sbin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
  const realChunk = (i) => { const e = smeta[i]; return { bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB }; };
  const c1 = realChunk(1);
  const u32e = (o) => c1.bytes.readUInt32LE(c1.bank + o);
  const count = c1.bytes.readUInt16LE(c1.bank + 6);
  const ranges = [];
  for (let i = 0; i < count; i += 1) { const o = 8 + i * 12; ranges.push({ file: u32e(o), lo: u32e(o + 4) | 0, hi: u32e(o + 8) | 0 }); }
  const stagedMaxFile = smeta.length - 2;
  const mapFile = (id) => {
    const sid = id | 0;
    if (sid < 1000) return 0;
    for (const e of ranges) {
      const loSign = e.lo < 0 ? -1 : 0; const hiSign = e.hi < 0 ? -1 : 0; const s = sid < 0 ? -1 : 0;
      if (loSign > s) continue; if (loSign === s && e.lo > sid) continue;
      if (s > hiSign) continue; if (s === hiSign && sid > e.hi) continue; return e.file;
    }
    return -1;
  };
  const byChunk = new Map();
  for (let i = 1; i < smeta.length; i += 1) {
    const raw = realChunk(i);
    const { blocks } = parseRoP5Script(raw.bytes, { bank: raw.bank, count: raw.count, chunkIndex: i });
    const m = new Map();
    for (const b of blocks) if (!m.has(b.id)) m.set(b.id, b.commands);
    byChunk.set(i, m);
  }
  const loadCmds = (id) => {
    const file = mapFile(id);
    if (file < 0 || file > stagedMaxFile) return null;
    const m = byChunk.get(file + 1);
    return m && m.has(id) ? m.get(id) : null;
  };
  const all = new Map();
  for (const m of byChunk.values()) for (const [id, cmds] of m) if (!all.has(id)) all.set(id, cmds);
  return { loadCmds, all };
}

const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const argW = (a) => (a.w === 'u32' ? (a.raw | 0) : s16(a.raw));
const selectTails = (cmds) => {
  const t = [];
  for (const cmd of cmds) {
    if (cmd.op === 104) { const a = cmd.args?.argv?.[1]; if (a && !a.indirect) t.push(argW(a)); }
    else if (cmd.op === 102) { const a = cmd.args?.argv?.[3]; if (a && !a.indirect) { const v = argW(a); if (v >= 0) t.push(v); } }
  }
  return t;
};
const armedOffsets = (all) => {
  const set = new Set();
  for (const cmds of all.values()) {
    for (const cmd of cmds) {
      if (cmd.op === 76) { const a = cmd.args?.argv?.[1]; if (a && !a.indirect) set.add(argW(a)); }
      else if (cmd.op === 78) { const a = cmd.args?.argv?.[0]; if (a && !a.indirect) set.add(argW(a)); }
    }
  }
  return [...set];
};

/** Map blockId -> the defOffset a playthrough carries into it (unique in-band
 *  armed op76/78 operand that resolves every one of the block's local tails). */
export function computeBandSeeds() {
  const { loadCmds, all } = loadScriptBlocks();
  const offsets = armedOffsets(all);
  const seeds = new Map();
  for (const [id, cmds] of all) {
    const tails = selectTails(cmds);
    if (!tails.length) continue;
    const failing = tails.filter((L) => !loadCmds(L)); // unknown at offset 0
    if (!failing.length) continue; // resolves standalone -> do NOT arm (would misfire)
    const near = (a, b) => Math.abs(a - b) <= 1000;
    const cands = offsets.filter((O) => tails.every((L) => {
      const T = L + O;
      return loadCmds(T) && near(T, id) && near(O, id);
    }));
    if (cands.length === 1) seeds.set(id, { offset: cands[0], locked: false });
    // 0 (route-leg) or >1 (ambiguous) -> left unseeded, an honest named seam.
  }
  return seeds;
}

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('rop5-band-seeds.mjs')) {
  const seeds = computeBandSeeds();
  const rows = [...seeds.entries()].sort((a, b) => a[0] - b[0]);
  console.log(`band seeds for ${rows.length} blocks:`);
  for (const [id, s] of rows) console.log(`  ${id} -> defOffset ${s.offset}`);
}
