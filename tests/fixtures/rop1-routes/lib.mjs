/** RoP1 static reachability corpus (ANALYSIS ONLY, no VM import).
 *
 * Minimal static deriver modelled on `tests/fixtures/rop3-routes/lib.mjs`,
 * fingerprinted for pack 1 (see `.analysis/rop1/routes-gap.md` and
 * `.analysis/rop1/static-reach.md`):
 *   - op25 deferred transitions (NOT op46/op61), trigger 1 inspect,
 *     timer chunk 11 / bit 110, cond-0 edge writer, NO merge/disasm/charMenu
 *     VM verbs (combine/disassemble/transfer are player-menu mechanics and
 *     enter the ITEM closure as recipe/disasm sources, not as opcodes);
 *   - terminals are op54 ending-bit unlocks (NOT op18 sites);
 *   - choices (op50 3-way / op51 2-way) write QUEST bits (pack 1 has no
 *     select bank: `beginSelectConfirm` does `setSwitchQuest(option.questId, 1)`);
 *   - item grants are op23 (packed; id = packed % 100, packed > 199 grants
 *     nothing) and op24 (clear-count-indexed triple); item closure adds the
 *     catalog mix (combine) results and disAsm outputs;
 *   - minigame success latches event bits [104,105,106,null,108,109,109]
 *     (`MINIGAME_SUCCESS_FLAGS` in `src/packs/rop1/application/vm.js`; id 3 never succeeds),
 *     timeout latches bit 110.
 *
 * Static only: chunk offsets, op sites, writer lists, catalog rows. Nothing
 * here executes the VM and nothing here asserts a gate PASSES — a producer
 * list is satisfiability evidence, never a reachability proof.
 */
import fs from 'node:fs';
import { decodeFunctionChunk, parseConditionChunk } from '../../../src/platform/classic/script.js';
import { createGameState } from '../../../src/platform/classic/state.js';
import { MAPS_FILE, CATALOGS_FILE } from './chain-paths.mjs';

export const toS8 = (b) => (b >= 0x80 ? b - 256 : b);

/** Genuine bank-gate predicate codes. 0..4 + 15 are commands (always true). */
export const GATE_CODES = Object.freeze([5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);

/** Pack-1 minigame success event-bit latch by slot (null = no bit). */
export const MINIGAME_SUCCESS_FLAGS = Object.freeze([104, 105, 106, null, 108, 109, 109]);
export const TIMER_EVENT_BIT = 110;
export const TIMER_EVENT_CHUNK = 11;

/** Load maps.json + catalogs.json into a decoded world. */
export function loadWorld() {
  const mapsJson = JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8'));
  const catalogs = JSON.parse(fs.readFileSync(CATALOGS_FILE, 'utf8'));
  const byScene = new Map();
  for (const m of mapsJson.maps) {
    byScene.set(m.id, {
      sceneId: m.id,
      conditions: m.conditions,
      functions: m.functions,
      doors: m.doors ?? [],
      sprites: m.sprites ?? [],
    });
  }
  const mix = new Map(); // result item -> [in0, in1]
  for (const r of catalogs.groups['2'].rows) mix.set(r.result, [r.in0, r.in1]);
  const disasm = new Map(); // parent item -> [out0, out1?] from RDI3 rows
  const disasmRows = catalogs.groups['3'].rows;
  for (const item of catalogs.groups['0'].rows) {
    if (item.disAsmIdx >= 0) {
      const row = disasmRows.find((x) => x.id === item.disAsmIdx);
      if (row) disasm.set(item.id, [row.slot0, row.slot1].filter((v) => v >= 0));
    }
  }
  return { byScene, mix, disasm };
}

/** Fresh-run starter inventory: the engine starts empty (no starter items). */
export function starterInventory() {
  return [...createGameState({ clearCount: 0 }).itemSlots];
}

const FN_CACHE = new WeakMap();
/** sceneId -> Map(funcId -> instructions | {error}). */
export function sceneFunctions(world) {
  if (FN_CACHE.has(world)) return FN_CACHE.get(world);
  const out = new Map();
  for (const scene of world.byScene.values()) {
    const m = new Map();
    for (const chunk of scene.functions.chunks) {
      try {
        m.set(chunk.id, decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: scene.sceneId, chunkId: chunk.id }));
      } catch (e) { m.set(chunk.id, { error: e.message }); }
    }
    out.set(scene.sceneId, m);
  }
  FN_CACHE.set(world, out);
  return out;
}

const REF_CACHE = new WeakMap();
/** sceneId -> Map(funcId -> [{condChunk, offset, preds}]). Preds are the
 *  GATE_CODES conds dominating the func reference in stream order (the
 *  rop2/rop3 `refsToFunc` shape; branches fork the pred list). */
export function refsToFunc(world) {
  if (REF_CACHE.has(world)) return REF_CACHE.get(world);
  const out = new Map();
  for (const scene of world.byScene.values()) {
    const fc = scene.functions.chunks.length;
    const m = new Map();
    for (const chunk of scene.conditions.chunks) {
      if (!chunk.hex) continue;
      let nodes;
      try {
        nodes = parseConditionChunk(Buffer.from(chunk.hex, 'hex'), fc, { mapId: scene.sceneId, chunkId: chunk.id });
      } catch { continue; }
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            if (!m.has(n.id)) m.set(n.id, []);
            m.get(n.id).push({ condChunk: chunk.id, offset: n.offset, preds: preds.slice() });
          } else if (n.kind === 'cond') {
            if (GATE_CODES.includes(n.code)) preds.push({ code: n.code, operands: Array.from(n.operands) });
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
    }
    out.set(scene.sceneId, m);
  }
  REF_CACHE.set(world, out);
  return out;
}

/** Convert one gate predicate into bank needs. */
export function predToNeeds(p) {
  const o = p.operands;
  switch (p.code) {
    case 5: return [{ kind: 'char', id: toS8(o[0]), value: o[1] & 3 }];
    case 6: return [{ kind: 'cursor', value: o[0] & 0xff }];
    case 7: return [{ kind: 'clear', value: o[0] & 0xff }];
    case 8: return [{ kind: 'item', id: toS8(o[0]) }];
    case 9: return [{ kind: 'usechar', value: o[0] & 0xff }];
    case 10: return [{ kind: 'quest', id: o[0] & 0xff, value: o[1] & 3 }];
    case 11: return o.filter((v) => v !== 255).map((v) => ({ kind: 'event', id: v }));
    case 12: return o.filter((v) => v !== 255).map((v) => ({ kind: 'under', id: v }));
    case 13: return [{ kind: 'trigger', value: o[0] & 0xff }];
    case 14: return [
      { kind: 'cursor', value: 1 },
      { kind: 'item', id: o[0] & 0xff },
      { kind: 'useitemArm', id: o[0] & 0xff },
    ];
    default: return [];
  }
}

const needKey = (n) => `${n.kind}:${n.id ?? n.value ?? ''}:${n.value ?? ''}`;

/** All gate needs guarding a func reference (deduped, with condChunk). */
export function needsOfFunc(world, sceneId, funcId) {
  const seen = new Set();
  const out = [];
  for (const r of (refsToFunc(world).get(sceneId)?.get(funcId) ?? [])) {
    for (const p of r.preds) {
      for (const n of predToNeeds(p)) {
        const k = `${needKey(n)}@${r.condChunk}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ ...n, condChunk: r.condChunk });
      }
    }
  }
  return out;
}

/** How a cond chunk can be dispatched in-engine: entry (0), door/sprite
 *  hotspot event ids, or cond-0 edge slots targeting it. [] = reachable only
 *  through a non-hotspot cascade (op20 event replacement, timer chunk 11). */
export function dispatchOptions(world, sceneId, condChunk) {
  const scene = world.byScene.get(sceneId);
  const out = [];
  if (condChunk === 0) out.push({ kind: 'entry' });
  for (const d of scene?.doors ?? []) if (d.eventId === condChunk) out.push({ kind: 'door', ev: condChunk });
  for (const s of scene?.sprites ?? []) if (s.eventId === condChunk) out.push({ kind: 'sprite', ev: condChunk });
  for (const chunk of scene?.conditions?.chunks ?? []) {
    if (!chunk.hex) continue;
    let nodes;
    try {
      nodes = parseConditionChunk(Buffer.from(chunk.hex, 'hex'), scene.functions.chunks.length, { mapId: sceneId, chunkId: chunk.id });
    } catch { continue; }
    const walk = (list) => {
      for (const n of list) {
        if (n.kind === 'cond' && n.code === 0 && (n.operands[1] & 0xff) === condChunk) {
          const slot = toS8(n.operands[0]);
          if (slot >= 0 && slot <= 3) out.push({ kind: 'edge', slot: slot + 1 });
        } else if (n.kind === 'branch') for (const b of n.branches) walk(b);
      }
    };
    walk(nodes);
  }
  return out;
}

function questOptionWriters(world, questId) {
  const out = [];
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        if (i.opcode !== 50 && i.opcode !== 51) continue;
        const n = i.opcode === 50 ? 3 : 2;
        const quests = Array.from(i.operands).slice(1 + n, 1 + 2 * n);
        quests.forEach((q, idx) => {
          if (q !== questId) return;
          for (const r of (refsToFunc(world).get(sceneId)?.get(fid) ?? [])) {
            out.push({ scene: sceneId, funcChunk: fid, condChunk: r.condChunk, dispatch: dispatchOptions(world, sceneId, r.condChunk), op: i.opcode, operands: Array.from(i.operands), opt: idx, mechanism: 'select-answer' });
          }
        });
      }
    }
  }
  return out;
}

/** Every func that directly writes the bank value a need asks for.
 *  Item needs include catalog mix (combine) results and disAsm outputs as
 *  mechanisms alongside op23/op24. `mechanism` names the source so the pin
 *  can tell script grants from menu mechanics. */
export function producersOf(world, need) {
  const out = [];
  const push = (sceneId, fid, ins, mechanism) => {
    for (const r of (refsToFunc(world).get(sceneId)?.get(fid) ?? [])) {
      out.push({ scene: sceneId, funcChunk: fid, condChunk: r.condChunk, dispatch: dispatchOptions(world, sceneId, r.condChunk), op: ins.opcode, operands: Array.from(ins.operands), mechanism });
    }
  };
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        const o = Array.from(i.operands);
        if (need.kind === 'event' && i.opcode === 55 && o[0] === need.id && toS8(o[1]) === 1) push(sceneId, fid, i, 'op55');
        if (need.kind === 'under' && i.opcode === 59 && o[0] === need.id && toS8(o[1]) === 1) push(sceneId, fid, i, 'op59');
        if (need.kind === 'quest' && i.opcode === 58 && o[0] === need.id && (toS8(o[1]) & 3) === (need.value & 3)) push(sceneId, fid, i, 'op58');
        if (need.kind === 'char' && i.opcode === 53 && toS8(o[0]) === need.id && (toS8(o[1]) & 3) === (need.value & 3)) push(sceneId, fid, i, 'op53');
        if (need.kind === 'keyword' && i.opcode === 56 && toS8(o[0]) === need.id && toS8(o[1]) === need.value) push(sceneId, fid, i, 'op56');
        if (need.kind === 'item' && i.opcode === 23 && o[0] <= 199 && (o[0] % 100) === need.id) push(sceneId, fid, i, 'op23');
        if (need.kind === 'item' && i.opcode === 24 && o.some((p) => p <= 199 && (p % 100) === need.id)) push(sceneId, fid, i, 'op24');
        if (need.kind === 'timer' && i.opcode === 22 && o[0] !== 0) push(sceneId, fid, i, 'op22');
      }
    }
  }
  if (need.kind === 'quest' && need.value === 1) out.push(...questOptionWriters(world, need.id));
  if (need.kind === 'event' && MINIGAME_SUCCESS_FLAGS.includes(need.id)) {
    out.push(...MINIGAME_SUCCESS_FLAGS.flatMap((f, slot) => (f === need.id ? [{ scene: null, funcChunk: null, condChunk: null, dispatch: [], op: 'minigame', operands: [slot], mechanism: `minigame-slot${slot}-success` }] : [])));
  }
  if (need.kind === 'event' && need.id === TIMER_EVENT_BIT) {
    out.push({ scene: null, funcChunk: null, condChunk: TIMER_EVENT_CHUNK, dispatch: [], op: 'timeout', operands: [], mechanism: 'minigame-timeout+timer-expiry' });
  }
  if (need.kind === 'item') {
    if (world.mix.has(need.id)) {
      out.push({ scene: null, funcChunk: null, condChunk: null, dispatch: [], op: 'mix', operands: world.mix.get(need.id), mechanism: `combine(${world.mix.get(need.id).join('+')})` });
    }
    for (const [parent, outs] of world.disasm) {
      if (outs.includes(need.id)) out.push({ scene: null, funcChunk: null, condChunk: null, dispatch: [], op: 'disasm', operands: [parent], mechanism: `disassemble(${parent})` });
    }
  }
  return out;
}

/** Raw op23/op24 grant sites of an item id (the pack-3 `itemGranters` bar). */
export function itemGranters(world, id) {
  const out = [];
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        const o = Array.from(i.operands);
        if (i.opcode === 23 && o[0] <= 199 && (o[0] % 100) === id) out.push(`sc${sceneId}/F${fid}/op23@${i.offset}`);
        if (i.opcode === 24 && o.some((p) => p <= 199 && (p % 100) === id)) out.push(`sc${sceneId}/F${fid}/op24@${i.offset}`);
      }
    }
  }
  return out;
}

/** All ending sites: endingId -> [{scene, funcChunk, byteOffset}]. Pack-1
 *  terminals are op54 ending-bit unlocks (NOT op18 gameover sites). */
export function endingSites(world) {
  const out = new Map();
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        if (i.opcode !== 54) continue;
        const id = i.operands[0];
        if (!out.has(id)) out.set(id, []);
        out.get(id).push({ scene: sceneId, funcChunk: fid, byteOffset: i.offset });
      }
    }
  }
  return out;
}
