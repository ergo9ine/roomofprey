#!/usr/bin/env node
/* rop4-vm-cases.mjs - deterministic case lists for the pack-4 VM audit.
 *
 *   node tools/rop-audit/rop4-vm-cases.mjs <out-dir>
 *
 * Writes (from tests/fixtures/rop4-scenario/scenario.json, 172 scenes + 139
 * system banks, via the port's own decoders):
 *   corpus-ops.json   every unique (opcode, operands) function instruction of
 *                     the corpus with its site count and first location
 *                     [bankId, chunkId, byteOffset];
 *   cond-cases.json   per bank: its condition chunk ids and K=6 seeded random
 *                     game states built from the predicates the bank refers to
 *                     (events / keywords / params / select / situ / endings /
 *                     held items / cursor type / use item / context byte)
 *                     (+2 ending-alias states for a bank whose cond 3 reads
 *                     past the event bank: banks 467/469);
 *   event-cases.json  per bank: function-chunk prefixes (cut after the first
 *                     op that waits for the player or the host) used for the
 *                     frame-by-frame event timelines.
 * tools/rop-audit/rop4-vm-cpu.py consumes these, drives the REAL guest and
 * writes tests/fixtures/rop4-parity-vm/*.json; tests/rop4-parity-vm.test.js
 * regenerates the same lists with this module and replays them through the
 * port.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRoP4Scenario, decodeRoP4Function, decodeRoP4Condition } from '../../src/packs/rop4/domain/scenario.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../src/packs/rop4/domain/opcode.js';
import { ROP4_EVENT_SWITCH_GUARD, ROP4_EVENT_BANK_BYTES, ROP4_ENDING_LAYOUT } from '../../src/packs/rop4/domain/state.js';

/** cond 3 reads `GetBitSwitch(gd+0x5d, id)` unguarded (OnCondDefaultSw @0x88d4c -> GetSwitchEvent @0x90428): ids past
 *  the 0xa3-byte event bank read the ending bank gd+0x100 raw, which only `SetSwitchEnd @0x92f7c` writes. */
const ENDING_ALIAS_FIRST = ROP4_EVENT_BANK_BYTES * 8; // 1304
const ENDING_ALIAS_END = ENDING_ALIAS_FIRST + ROP4_ENDING_LAYOUT.bankBytes * 8; // 1392 (exclusive)

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Ops after which the script waits for the player / host (the frame count past
 *  them is UI-owned, so the event timelines stop there). */
export const STALL_OPS = new Set([
  25, 26, 34, 38, 41, 43, 48, 55, 56, 57, 58, 60, 61, 62, 63, 64, 66, 67, 69, 70, 71, 72, 73, 74, 78,
  81, 104, 105, 106, 107,
]);

/** Popup-capable item ops: the port parks them on the host-owned `itemPopup` wait
 *  (EvtPopup::IsEvtPopup is UI state the native harness stubs), so an event
 *  prefix ends at them like at a STALL op. */
export function isStallIns(op, operands) {
  if (STALL_OPS.has(op) || op === 80) return true;
  // op22 = the EP purchase popup (EventMgr::SetEpBuyPop family @0x89224, state byte
  // [evmgr+0x7ba]): a retired online store, collapsed offline by design.
  if (op === 22 || op === 48 || op === 117) return true;
  if (op === 114) return operands[0] === 1 && operands[operands.length - 1] === 1;
  if (op === 110) return operands[0] === 1;
  return false;
}

export function loadScenario() {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const sc = loadRoP4Scenario(raw);
  return [...sc.byScene.values(), ...sc.bySystem.values()];
}

export function corpusOps(banks = loadScenario()) {
  const uniq = new Map();
  for (const b of banks) {
    for (const ch of b.functions.chunks) {
      for (const ins of decodeRoP4Function(ch.hex, { mapId: b.id, chunkId: ch.id })) {
        const operands = Array.from(ins.operands);
        const key = `${ins.opcode}:${operands.join(',')}`;
        const e = uniq.get(key) ?? { op: ins.opcode, operands, n: 0, at: [b.id, ch.id, ins.offset] };
        e.n += 1;
        uniq.set(key, e);
      }
    }
  }
  return [...uniq.values()];
}

/** The 19 opcodes 0..120 that no shipped chunk carries (zero corpus sites): the native arm is still
 *  compared, on synthetic operand sets (all-zero / all-one / ascending / all-0xff / a mixed set). */
export const NON_CORPUS_OPS = Object.freeze([8, 9, 11, 14, 30, 31, 32, 53, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);

export function extraOps() {
  const out = [];
  for (const op of NON_CORPUS_OPS) {
    const w = FUNCTION_WIDTHS_ROP4[op];
    const sets = [new Array(w).fill(0), new Array(w).fill(1), Array.from({ length: w }, (_, i) => i + 1),
      Array.from({ length: w }, (_, i) => (i * 37 + 5) & 0xff), new Array(w).fill(0xff), Array.from({ length: w }, (_, i) => (i ? 2 : 1))];
    const seen = new Set();
    for (const operands of sets) {
      const k = operands.join(',');
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ op, operands, n: 0, at: [0, 0, 0] });
    }
  }
  return out;
}

/** Scripted cursor-move scenarios (ops 9..12, `Cursor::MoveDirectX/Y` / `SetNextMove` + `ProcEvtCursor`):
 *  the corpus sites (op10 scene 102, op12 scenes 113 x3 / 116 / 117) plus synthetic operand sets on a few
 *  scenes with different room sizes. Each chunk is `op(operands) 17 17` so the release frame shows. */
export function cursCases() {
  const out = [];
  const s16 = (v) => [v & 0xff, (v >> 8) & 0xff];
  const scenes = [0, 5, 20, 102, 113, 116, 117, 130];
  const add = (bank, op, operands) => out.push({ bank, hex: Buffer.from([op, ...operands, 17, 17]).toString('hex'), op, operands });
  add(102, 10, [3, 21]);
  for (const [b, o] of [[113, [3, 21, 5]], [113, [3, 23, 5]], [113, [1, 11, 5]], [116, [1, 9, 1]], [117, [1, 14, 5]]]) add(b, 12, o);
  for (const b of scenes) {
    for (const dur of [0, 1, 2, 5, 10, 40, 200]) {
      for (const [k, e] of [[3, 21], [1, 11], [1, 9]]) add(b, 12, [k, e, dur]);
    }
    add(b, 10, [3, 21]); add(b, 10, [1, 14]);
    for (const [x, y] of [[100, 100], [0, 0], [-999, 50], [50, -999], [7, 11], [8, 12], [300, 200], [1000, 1000], [-5, -5], [30000, 30000], [164, 121]]) {
      add(b, 9, [...s16(x), ...s16(y)]);
      for (const dur of [0, 1, 3, 5, 20]) add(b, 11, [...s16(x), ...s16(y), dur]);
    }
  }
  return out;
}

/** Camera ops without a corpus site (op8 SetFlashLightZoom, op84 SetCircleOnOff, op87 ChangeToneAlpha): synthetic operands. */
export function camExtraCases() {
  const out = [];
  const add = (op, operands) => out.push({ op, operands, n: 0, at: [0, 0, 0] });
  for (const o of [[0, 0], [1, 1], [1, 5], [0, 10], [1, 20], [5, 2], [1, 0], [255, 255]]) add(8, o);
  for (const o of [[0, 0], [1, 0], [1, 5], [0, 5], [2, 1], [1, 255]]) add(84, o);
  for (const o of [[0, 10, 5], [10, 0, 5], [50, 100, 10], [251, 5, 3], [0, 0, 0], [100, 156, 20], [5, 5, 1], [1, 2, 3]]) add(87, o);
  return out;
}

export function condCases(banks = loadScenario(), K = 6) {
  let seed = 20260901;
  const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 8) % n; };
  const out = [];
  for (const b of banks) {
    const ref = {
      event: new Set(), keyword: new Map(), param: new Map(), select: new Set(), situ: new Set(),
      end: new Set(), items: new Set(), cursor: new Set(), useItem: new Set(), ctxByte: new Set(),
      alias: new Set(),
    };
    const fc = b.functions.chunks.length;
    const chunks = [];
    const walk = (nodes) => {
      for (const n of nodes) {
        if (n.kind === 'branch') { n.branches.forEach(walk); continue; }
        if (n.kind !== 'cond') continue;
        const o = Array.from(n.operands);
        switch (n.code) {
          case 3:
            for (let i = 0; i < 6; i += 2) {
              const v = o[i] | (o[i + 1] << 8); const s = v > 32767 ? v - 65536 : v;
              if (s === -1) continue;
              ref.event.add(s);
              if (s >= ENDING_ALIAS_FIRST && s < ENDING_ALIAS_END) ref.alias.add(s);
            }
            break;
          case 7: ref.keyword.set(o[0], o[1]); break;
          case 8: ref.param.set(o[0] > 127 ? o[0] - 256 : o[0], [o[1], o[2]]); break;
          case 10: ref.select.add(o[1] + (o[0] << 2)); break;
          case 11: ref.situ.add(o[0]); break;
          case 5: ref.end.add(o[0]); break;
          case 6: ref.items.add(o[0]); break;
          case 2: ref.cursor.add(o[0]); break;
          case 14: ref.useItem.add(o[0]); break;
          case 9: ref.ctxByte.add(o[0]); break;
          default: break;
        }
      }
    };
    for (const ch of b.conditions.chunks) { chunks.push(ch.id); walk(decodeRoP4Condition(ch.hex, fc, {})); }
    const states = [];
    for (let k = 0; k < K; k += 1) {
      const st = {
        event: [], keyword: [], param: [], select: [], situ: [], end: [], items: [],
        cursorType: 0, useItem: -1, contextByte: 0, contextFlag: 0,
      };
      const p = k === 0 ? 0 : [0, 0.5, 0.5, 0.25, 0.75, 0.9][k];
      // ids above the writer guard (SetSwitchEvent @0x90434 `bxgt lr`, > 0x513) are not seeded: the guest drops them
      for (const id of ref.event) if (rnd(1000) / 1000 < p && id <= ROP4_EVENT_SWITCH_GUARD) st.event.push([id, 1]);
      for (const [id] of ref.keyword) st.keyword.push([id, rnd(4)]);
      for (const [id, [thr]] of ref.param) st.param.push([id, k === 0 ? 0 : ((thr + rnd(3) - 1) | 0)]);
      for (const id of ref.select) st.select.push([id, k === 0 ? 0 : rnd(3)]);
      for (const id of ref.situ) if (rnd(1000) / 1000 < p) st.situ.push([id, 1]);
      for (const id of ref.end) st.end.push([id, k === 0 ? 0 : rnd(2)]);
      for (const id of ref.items) if (rnd(1000) / 1000 < p) st.items.push(id);
      const cur = [...ref.cursor];
      st.cursorType = cur.length && rnd(2) ? cur[rnd(cur.length)] : (k === 0 ? 0 : rnd(3));
      const ui = [...ref.useItem];
      if (k > 0 && ui.length && rnd(2)) { st.useItem = ui[rnd(ui.length)]; st.cursorType = 1; }
      const cb = [...ref.ctxByte];
      st.contextByte = k === 0 ? 0 : (cb.length && rnd(2) ? cb[rnd(cb.length)] : rnd(4));
      st.contextFlag = k === 0 ? 0 : rnd(2);
      states.push(st);
    }
    if (ref.alias.size > 0) {
      // Two extra states for a bank whose cond 3 reads the ending bank (banks 467/469: id 1310 = ending 0's low
      // field bit): state 0 plus the aliased bits set through the writer (ending 0 := 1, the op111 value), then
      // state 0 plus ONLY the other bit of the same fields (ending 0 := 2, what ColEnd / CollectDetail write).
      const masks = new Map(); // ending id -> aliased bits of its field (2 = high bit, 1 = low bit)
      for (const id of ref.alias) {
        const bit = id - ENDING_ALIAS_FIRST;
        const ending = (bit >> 3) * 4 + (3 - ((bit & 7) >> 1)); // Get2BitSwitch @0x8fe70: MSB-first 2-bit fields
        masks.set(ending, (masks.get(ending) ?? 0) | ((bit & 1) ? 2 : 1));
      }
      for (const pick of [(m) => m, (m) => 3 & ~m]) {
        const st = structuredClone(states[0]);
        for (const [ending, m] of masks) {
          if (ending <= ROP4_ENDING_LAYOUT.maxId && pick(m) !== 0) st.end.push([ending, pick(m)]);
        }
        states.push(st);
      }
    }
    out.push({ bank: b.id, chunks, states });
  }
  return out;
}

/** Function-chunk prefixes (up to and including the first STALL op or op80). */
export function eventCases(banks = loadScenario(), { limit = 0 } = {}) {
  const seen = new Set();
  const out = [];
  for (const b of banks) {
    for (const ch of b.functions.chunks) {
      const ins = decodeRoP4Function(ch.hex, { mapId: b.id, chunkId: ch.id });
      let cut = ins.length;
      for (let i = 0; i < ins.length; i += 1) {
        if (isStallIns(ins[i].opcode, Array.from(ins[i].operands))) { cut = i + 1; break; }
      }
      const pre = ins.slice(0, cut);
      const hex = pre.map((i) => Buffer.from([i.opcode, ...i.operands]).toString('hex')).join('');
      if (hex.length === 0 || seen.has(hex)) continue;
      seen.add(hex);
      out.push({
        bank: b.id, chunk: ch.id, hex, nops: pre.length,
        stalls: isStallIns(pre[pre.length - 1].opcode, Array.from(pre[pre.length - 1].operands)),
        last: pre[pre.length - 1].opcode,
        // the bank's own text entries (NUL-terminated CP949, by id) + the text
        // bank length width: the text ops read them natively
        // (Interpreter::Strings::getString @0xa00c8) and in the port (mapString)
        sw: b.strings.lengthWidth,
        strings: b.strings.entries.map((e) => e.hex),
      });
    }
  }
  if (limit > 0 && out.length > limit) {
    const step = out.length / limit;
    const pick = [];
    for (let i = 0; i < limit; i += 1) pick.push(out[Math.floor(i * step)]);
    return pick;
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: rop4-vm-cases.mjs <out-dir>'); process.exit(2); }
  fs.mkdirSync(dir, { recursive: true });
  const banks = loadScenario();
  const ops = corpusOps(banks);
  const conds = condCases(banks);
  const events = eventCases(banks);
  fs.writeFileSync(path.join(dir, 'corpus-ops.json'), JSON.stringify(ops));
  fs.writeFileSync(path.join(dir, 'extra-ops.json'), JSON.stringify(extraOps()));
  fs.writeFileSync(path.join(dir, 'curs-cases.json'), JSON.stringify(cursCases()));
  fs.writeFileSync(path.join(dir, 'camx-cases.json'), JSON.stringify(camExtraCases()));
  fs.writeFileSync(path.join(dir, 'cond-cases.json'), JSON.stringify(conds));
  fs.writeFileSync(path.join(dir, 'event-cases.json'), JSON.stringify(events));
  console.log(`ops ${ops.length}, cond banks ${conds.length}, event prefixes ${events.length}`);
}
