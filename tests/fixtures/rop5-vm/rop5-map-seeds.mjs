// rop5-map-seeds.mjs — [p5-GA] FB H2: the census's adaptive seed from the
// staged MAP EDGE (record DATA, not a guess). FB-mapedge.md §3's recipe,
// ported into the seam-census regenerator:
//
//   bandFor(X): walk X's op3 CALL closure (targets are absolute ids). The
//   first block C containing a select tail (op104 branch argv1 / op102
//   default argv3) that does NOT load at offset 0 seeds the edge band
//   mapEdge.bandOfBlock(C) — the value LoadField @0x14f144-46 arms from
//   `[mapRec+0x58]` (u32@0x1c of the staged slm record, Construct
//   @0x196962-64). A QTE-id leg (an op142/140/141/146 win/lose LOCAL id that
//   only the RUNEVENTSCRIPT add @0x150f0e resolves) uses the owner's floor
//   too — FB §3: 98 + 26000 = 26098 ships (block 1220).
//
//   No record for a floor -> null (bandOfBlock refuses the boot band <2000,
//   58xxx where no record names 58000, and any unstaged floor): the caller
//   keeps the honest named seam — never a guessed offset.
//
// Usage: node tests/fixtures/rop5-vm/rop5-map-seeds.mjs  (prints the map)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadScriptBlocks } from './rop5-band-seeds.mjs';

const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const argW = (a) => (a.w === 'u32' ? (a.raw | 0) : s16(a.raw));
const u32 = (a) => a.raw >>> 0;

/** op104 branch / op102 default DIRECT select tails of one block (absolute
 *  ids at defOffset 0; FB §3 `tailsCalls` shape). */
function selectTails(cmds) {
  const t = [];
  for (const cmd of cmds ?? []) {
    if (cmd.op === 104) { const a = cmd.args?.argv?.[1]; if (a && !a.indirect) t.push(argW(a)); }
    else if (cmd.op === 102) { const a = cmd.args?.argv?.[3]; if (a && !a.indirect) { const v = argW(a); if (v >= 0) t.push(v); } }
  }
  return t;
}

/** QTE win/lose script slots per op (vm.js QTE_ROLES; FA H-EB1): an op's
 *  terminal ids ride the same RunEventScript add, so they can be the leg
 *  that stops a walk standalone (EB §1, FB §3's qte-id legs). */
const QTE_ID_SLOTS = Object.freeze({ 140: [2, 3], 141: [2, 3], 142: [1, 2], 143: [2, 3], 145: [2, 3], 146: [3, 4] });

function qteIds(cmds) {
  const out = [];
  for (const cmd of cmds ?? []) {
    const slots = QTE_ID_SLOTS[cmd.op];
    if (!slots) continue;
    for (const p of slots) {
      const a = cmd.args?.argv?.[p];
      if (a && !a.indirect) { const v = argW(a); if (v >= 0) out.push(v); }
    }
  }
  return out;
}

/**
 * @param {object|null} mapEdge `createRoP5MapEdgeTable` result (null = no
 *   staged slm bytes -> every band null, census behaves pre-edge).
 * @returns {{bandFor:(id:number)=>number|null, resolve:(ids:number[])=>Map<number,{offset:number,locked:boolean}>}}
 */
export function createMapSeeds(mapEdge) {
  if (!mapEdge) return { bandFor: () => null, resolve: () => new Map() };
  const { loadCmds } = loadScriptBlocks();
  const cache = new Map();
  const bandFor = (X) => {
    if (cache.has(X)) return cache.get(X);
    cache.set(X, null); // cycle guard
    const seen = new Set();
    const q = [X];
    let band = mapEdge.bandOfBlock(X); // the block's OWN floor first
    outer: while (band === null && q.length) {
      const c = q.pop();
      if (seen.has(c)) continue;
      seen.add(c);
      const cmds = loadCmds(c);
      if (!cmds) continue;
      // FB §3: the owner of the first FAILING tail carries the record.
      // [p5-S05] P5-C02/C03/C04: an inquiry (op150), subs (op158) or insight
      // (op163) opener is the same class — its answer/verdict consequence
      // (@0x140c80 / @0x180962/@0x18043a / @0x140e94) is band-relative, and the
      // 12xx chapter-1 wrappers call the band blocks that own the investigation.
      if (selectTails(cmds).some((L) => !loadCmds(L)) || qteIds(cmds).some((id) => !loadCmds(id))
        || cmds.some((cmd) => cmd.op === 150 || cmd.op === 158 || cmd.op === 163)) {
        band = mapEdge.bandOfBlock(c);
        if (band !== null) break outer;
      }
      for (const cmd of cmds) {
        if (cmd.op !== 3) continue; // op3 CallBlock: direct u32 targets (FB §3)
        const a = cmd.args?.argv?.[0];
        if (a && !a.indirect) { const t = u32(a); if (t >= 0 && !seen.has(t)) q.push(t); }
      }
    }
    cache.set(X, band);
    return band;
  };
  const resolve = (ids) => {
    const out = new Map();
    for (const id of ids) {
      const band = bandFor(id);
      if (band !== null) out.set(id, { offset: band, locked: false });
    }
    return out;
  };
  return { bandFor, resolve };
}

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('rop5-map-seeds.mjs')) {
  const fs = await import('node:fs');
  const { createRequire } = await import('node:module');
  void createRequire;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(here, '../../..');
  const { createRoP5MapEdgeTable } = await import('../../../src/packs/rop5/render/field.js');
  const slm = (rel) => new Uint8Array(fs.default.readFileSync(path.join(root, 'public', 'assets5', 'blobs', 'slm.png', rel)));
  const edge = createRoP5MapEdgeTable({ index: slm('0.bin'), readRecord: (s) => slm(`1_${s}.bin`) });
  const { bandFor } = createMapSeeds(edge);
  const seams = JSON.parse(fs.default.readFileSync(path.join(here, 'seams.json'), 'utf8'));
  const gated = seams.records.filter((r) => r.seam === 'branch-def-gated').map((r) => r.block);
  for (const X of gated) console.log(`${X} -> ${bandFor(X)}`);
}
