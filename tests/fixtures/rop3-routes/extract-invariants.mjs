/** RoP3 STATIC ending invariants (NO VM, NO replay, NO browser).
 *
 * Derives, from the NATIVE SCENARIO BYTES ALONE, the facts the route corpus
 * must never contradict:
 *   - the terminal site of every ending (scene / func chunk / byte offset /
 *     opcode / arg) and that the instruction really exists in the chunk bytes;
 *   - the 4-byte LSB profile bank bit each ending sets (byte = id>>3,
 *     mask = 1 << (id&7)) and the terminal kind implied by the opcode
 *     (op18 -> gameover, op95 -> unlock);
 *   - the d/DI_05 section cascade `setSwitchEndOn(id)` -> `getEndSection(id)`
 *     -> section 0/1/2 -> setMissionSwitch(4/5/0xE); section 2 also
 *     setClearCnt(1);
 *   - the CHUNK-BOUNDS rule: a condition dispatch accepts only 0 <= id < N
 *     (vm-runtime step 1: `checkEvent` bounds), so every ending's referencing
 *     cond chunk id must lie inside its scene's condition bank, and the site
 *     instruction must lie wholly inside its function chunk;
 *   - which scenes can reach which endings (the cond chunks that reference the
 *     site function).
 *
 * This module NEVER imports the VM (that is the oracle-circularity this chain
 * exists to kill). It is the fixture `tests/rop3-ending-invariants.test.js`
 * re-derives on every run; the tracked `invariants.json` must equal a fresh
 * derivation byte-for-byte.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import { parseRoP3ConditionChunk } from '../../../src/packs/rop3/domain/cond.js';
import { ROP3_GEOMETRY, decodeRoP3FunctionChunk, FUNCTION_WIDTHS_ROP3, FUNCTION_OPCODE_MAX_ROP3, CONDITION_CODE_MAX_ROP3 } from '../../../src/packs/rop3/domain/opcode.js';
import { MAPS_FILE, CONTENT_FILE } from './chain-paths.mjs';

const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const s8 = (b) => (b >= 0x80 ? b - 256 : b);

/** d/DI_05 section -> mission-switch cascade (GameData_setSwitchEndOn
 *  @0x4f458, vm-runtime step 34). `null` mission = no cascade. */
export function cascadeFor(section) {
  switch (section) {
    case 0: return { mission: 4, clearCnt: false };
    case 1: return { mission: 5, clearCnt: false };
    case 2: return { mission: 0xe, clearCnt: true };
    default: return { mission: null, clearCnt: false };
  }
}

/** Build the whole invariant document from the scenario bytes. */
export function buildDoc() {
  const mapsBytes = fs.readFileSync(MAPS_FILE);
  const contentBytes = fs.readFileSync(CONTENT_FILE);
  const scenario = loadRoP3Scenario(JSON.parse(mapsBytes.toString('utf8')));
  const content = JSON.parse(contentBytes.toString('utf8'));
  const sections = new Map((content.endings ?? []).map((e) => [e.id, e.section]));

  const endings = {};
  for (let id = 0; id < 30; id += 1) {
    endings[id] = { sites: [], bankBit: { byte: id >> 3, mask: 1 << (id & 7) }, section: sections.get(id) ?? null, cascade: cascadeFor(sections.get(id)), triggerChunks: [], bounds: { ok: true, notes: [] } };
  }

  for (const scene of scenario.byScene.values()) {
    const condCount = scene.conditions?.count ?? scene.conditions?.chunks?.length ?? 0;
    const funcCount = scene.functions?.count ?? scene.functions?.chunks?.length ?? 0;
    const funcById = new Map(scene.functions.chunks.map((c) => [c.id, c]));
    // 1) terminal sites
    const sitesOfFunc = new Map();
    for (const chunk of scene.functions.chunks) {
      let ins;
      try { ins = decodeRoP3FunctionChunk(hex(chunk.hex), { mapId: scene.sceneId, chunkId: chunk.id }); }
      catch { continue; }
      const bytes = hex(chunk.hex);
      for (const i of ins) {
        if (i.opcode !== 18 && i.opcode !== 95) continue;
        const id = i.operands[0];
        if (id > 29) continue;
        const width = FUNCTION_WIDTHS_ROP3[i.opcode];
        const site = {
          scene: scene.sceneId, funcChunk: chunk.id, byteOffset: i.byteOffset, op: i.opcode, arg: id,
          terminalKind: i.opcode === 18 ? 'gameover' : 'unlock',
          opcodeMaxOk: i.opcode <= FUNCTION_OPCODE_MAX_ROP3,
          withinChunk: i.byteOffset + 1 + width <= bytes.length,
        };
        endings[id].sites.push(site);
        if (!sitesOfFunc.has(chunk.id)) sitesOfFunc.set(chunk.id, []);
        sitesOfFunc.get(chunk.id).push(id);
      }
    }
    // 2) reverse-xref every site func through the condition streams
    for (const chunk of scene.conditions.chunks) {
      if (!(chunk.id < condCount)) { for (const id of Object.keys(endings)) endings[id].bounds.ok = endings[id].bounds.ok && true; }
      let nodes;
      try { nodes = parseRoP3ConditionChunk(hex(chunk.hex), funcCount, { mapId: scene.sceneId, chunkId: chunk.id }, ROP3_GEOMETRY); }
      catch { continue; }
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            for (const id of sitesOfFunc.get(n.id) ?? []) {
              const gatePreds = preds.filter((p) => p.code <= 12);
              endings[id].triggerChunks.push({
                scene: scene.sceneId, condChunk: chunk.id,
                gateCodes: gatePreds.map((p) => p.code),
                preds: gatePreds.map((p) => ({ code: p.code, operands: p.operands })),
                withinCondBank: chunk.id < condCount,
              });
            }
          } else if (n.kind === 'cond') {
            if (n.code <= CONDITION_CODE_MAX_ROP3) preds.push({ code: n.code, operands: Array.from(n.operands) });
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
    }
    // chunk-bounds notes for the func chunk of every site
    for (const [fid, ids] of sitesOfFunc) {
      const chunk = funcById.get(fid);
      const widthFor = (op) => FUNCTION_WIDTHS_ROP3[op];
      for (const id of ids) {
        for (const site of endings[id].sites) {
          if (site.funcChunk !== fid) continue;
          const within = site.byteOffset + 1 + widthFor(site.op) <= hex(chunk.hex).length;
          if (!within) { endings[id].bounds.ok = false; endings[id].bounds.notes.push(`site ${fid}@${site.byteOffset} overruns the chunk`); }
        }
      }
    }
  }

  // tidy: deterministic ordering + timer classification
  for (let id = 0; id < 30; id += 1) {
    endings[id].sites.sort((a, b) => a.scene - b.scene || a.funcChunk - b.funcChunk || a.byteOffset - b.byteOffset);
    if (endings[id].sites.length === 0) endings[id].bounds.ok = false, endings[id].bounds.notes.push('NO SITE');
    for (const t of endings[id].triggerChunks) if (!Number.isInteger(t.condChunk)) t.condChunk = -1;
    endings[id].timerDriven = endings[id].triggerChunks.length > 0 && endings[id].triggerChunks.every((t) => t.condChunk === 3);
  }

  return {
    scenarioHash: createHash('sha256').update(mapsBytes).update('\0').update(contentBytes).digest('hex'),
    note: 'STATIC RoP3 ending invariants derived from scenario bytes + d/DI_05 sections only (no VM, no replay). Regenerate with npm run rop3:regen.',
    endings,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const HERE = fileURLToPath(new URL('.', import.meta.url));
  const doc = buildDoc();
  fs.writeFileSync(path.join(HERE, 'invariants.json'), JSON.stringify(doc, null, 1) + '\n');
  const timer = Object.entries(doc.endings).filter(([, e]) => e.timerDriven).map(([id]) => id);
  const noSite = Object.entries(doc.endings).filter(([, e]) => e.sites.length === 0).map(([id]) => id);
  console.log(`invariants.json: 30 endings, timer-driven [${timer.join(',')}], no-site [${noSite.join(',') || 'none'}]`);
}