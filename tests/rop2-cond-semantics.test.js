/** RoP2 condition-semantics lock — the cond-1/10/11/12 determination + the
 *  cursorType-aliasing removal (op30 disarm, merge/disasm arming, guards).
 *
 *  Every predicate here is pinned to the binary (`.analysis/rop2/native/
 *  onconditions-rop2.txt`, the corrected `dispatch-conditions-rop2.txt`) AND
 *  to the corpus: the DOMAIN FINGERPRINT test walks ALL 1912 condition chunks
 *  and pins each code's observed operand-value set, so any future mislabel
 *  (e.g. swapping `cursorTypeEq` and `useItemEq` again) shows up as a domain
 *  mismatch in one run: code 1's operands live in the 3-value cursor-MODE
 *  domain {0,1,2} (and are in fact the constant 1 — "an item is armed" — in
 *  all 852 sites), while code 11's operands span the 95-value item catalogue
 *  0..136 (the cursor-type enum cannot host them), and code 10 has ZERO corpus
 *  sites (fidelity-only trigger-kind compare, cf. the task-2 proven 0 sites).
 *
 *  Live consequences locked here (the shipped build had none of them):
 *   - cond 1 (852 sites) was permanently FALSE under the `cursorType :=
 *     useData[0]` aliasing; the refusal arm fires now.
 *   - cond 11 lacked the armed gate: `0/C13@7 cond11(0)` returned TRUE at the
 *     opening with nothing equipped (the step-1 divergence on the frozen
 *     routes). It is FALSE now, and TRUE only while item 0 is armed.
 *   - op30 kept the cursor armed (sticky-[cursor+0x18] misread): consumed
 *     items kept firing "using item N" (observed on `0/C4@14`, `2/C5@42`,
 *     `93/C14@20` with `useData0=-1`). Native `Cursor_setItemCursor(-1,0)`
 *     @0x3b078 clears the mode byte; op30 disarms now.
 *   - merge/disassemble arming used `!== 0` where native's guard is
 *     `cmn r0,#1` = `!== -1`, so item type 0 could never be armed (item 0 is
 *     real: cond 4 `haveItem(0)` fires in the opening, and 0 ∈ cond 11's
 *     operand set). The cursor MODE byte now receives the constant 1 and the
 *     TYPE goes to `_useData[0]` exactly like `GameData_changeUseItem
 *     @0x4202c` (`strh r4,[r2]`).
 *
 *  cond 2 decision (settled): `EventMgr_onCondDefaultSw @0x3b170` gates on
 *  `cmp r0,#0` (NON-ZERO passes). The change to `getSwitchEvent(id) !== 0` was
 *  applied for native fidelity; it is COSMETIC in the current port because the
 *  event bank is 1-bit (`state.js readBit1`). Probe: instrumented case-2 reads
 *  across a full replay of all 30 frozen routes (all VERIFIED-MODEL, 0
 *  failures) observed return values exactly {0,1} — no out-of-domain value.
 *
 *  No browser, no fixtures touched: predicates are driven through the real
 *  `RoP2GameSession.evaluateCondition` / `execute` / facade on REAL corpus
 *  data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { CONDITION_NAMES_ROP2, CONDITION_WIDTHS_ROP2, ROP2_GEOMETRY } from '../src/game/rop2/opcode.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { parseRoP2ConditionChunk } from '../src/game/rop2/cond.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { getSwitchEvent } from '../src/game/state.js';

const root = new URL('..', import.meta.url);
const primary = fileURLToPath(new URL('public/assets2/maps.json', root));
const fallback = fileURLToPath(new URL('.analysis/rop2/assets/maps.json', root));
const mapsFile = [primary, fallback].find((p) => fs.existsSync(p));

function loadCorpus() {
  if (!mapsFile) return null;
  return JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
}

const hexToBytes = (h) => Uint8Array.from(Buffer.from(h, 'hex'));
const cond = (code, operand) => ({ code, operands: Uint8Array.from(operand), offset: 0 });

function freshSession(maps) {
  return new RoP2GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
}

/** Walk every condition chunk of every scene, collecting cond-node sites. */
function corpusSites(scenario) {
  const sites = new Map();
  for (let code = 0; code <= 15; code += 1) {
    sites.set(code, { count: 0, scenes: new Set(), vals: new Set(), chunks: 0 });
  }
  let chunksParsed = 0;
  const walkNodes = (nodes, sceneId) => {
    for (const n of nodes) {
      if (n.kind === 'cond') {
        const s = sites.get(n.code);
        s.count += 1;
        s.scenes.add(sceneId);
        s.vals.add(n.operands[0]);
      } else if (n.kind === 'branch') {
        for (const b of n.branches) walkNodes(b, sceneId);
      }
    }
  };
  for (const scene of scenario.byScene.values()) {
    const functionCount = scene.functions.chunks.length;
    for (const c of scene.conditions.chunks) {
      const nodes = parseRoP2ConditionChunk(
        hexToBytes(c.hex), functionCount,
        { mapId: scene.sceneId, chunkId: c.id }, ROP2_GEOMETRY,
      );
      chunksParsed += 1;
      walkNodes(nodes, scene.sceneId);
    }
  }
  return { sites, chunksParsed };
}

// ---- domain fingerprints (whole-corpus, exact) --------------------------------

// The 95 distinct code-11 operand values (sorted): the ITEM catalogue the
// scenario reaches — 92 inserted types + 130/131/132, the merge/disasm-only
// results cond 4 (`haveItem`) also lists. A cursor-type enum has three values;
// this table is what pins the useItemEq label.
const CODE11_OPERANDS = Object.freeze([
  0, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 16, 18, 19, 20, 21, 22, 23, 24,
  25, 26, 27, 28, 29, 30, 31, 32, 34, 36, 37, 40, 41, 42, 44, 45, 46, 47, 48, 49,
  50, 51, 52, 53, 54, 56, 60, 64, 65, 67, 70, 71, 72, 73, 76, 77, 78, 79, 80, 81,
  82, 85, 86, 88, 89, 90, 91, 94, 95, 96, 97, 98, 99, 101, 103, 104, 107, 108,
  110, 112, 113, 114, 118, 122, 123, 125, 126, 128, 130, 131, 132, 133, 134,
  135, 136,
]);

/**
 * Per-code observed operand-0 fingerprint over the WHOLE corpus:
 * sites / scenes / exact sorted distinct op0 values (or an explicit
 * full-range description where the set is the contiguous range).
 * `why` documents which mislabel a change of the set would reveal.
 */
const DOMAIN_FINGERPRINT = Object.freeze({
  0: { sites: 0, scenes: 0, vals: [] },
  1: { sites: 852, scenes: 96, vals: [1],
    why: 'cursorTypeEq: EVERY site is the cursor-mode armed gate — domain {0,1,2}, never an item type' },
  2: { sites: 960, scenes: 103, range: [0, 255, 255], missing: [208],
    why: 'defaultSwTriple low slot byte; s16 event ids cover the byte bar 0xD0' },
  3: { sites: 2, scenes: 1, vals: [25, 26] },
  4: { sites: 27, scenes: 17, vals: [0, 16, 36, 56, 60, 130, 131, 132],
    why: 'haveItem: item types incl. 0 (opening item) and the merge/disasm-only 130/131/132' },
  5: { sites: 0, scenes: 0, vals: [] },
  6: { sites: 51, scenes: 25, vals: [1, 2, 4, 5, 6, 7, 8] },
  7: { sites: 102, scenes: 24, range: [0, 78, 79], missing: [] },
  8: { sites: 5, scenes: 3, vals: [0, 1, 2, 3, 18] },
  9: { sites: 50, scenes: 19, vals: [1, 3, 5, 8] },
  10: { sites: 0, scenes: 0, vals: [],
    why: 'triggerKindEq: ZERO corpus sites — fidelity-only (0xFF/2 are the observed RUNTIME kind bytes, not operands)' },
  11: { sites: 297, scenes: 62, vals: CODE11_OPERANDS,
    why: 'useItemEq: 95 item-catalogue operands 0..136 — a cursor-type enum (3 values) cannot generate this set' },
  12: { sites: 9, scenes: 9, vals: [2, 4, 7],
    why: 'setFgiRgbType: operand values are map image ids (r channel), never comparison gates' },
  13: { sites: 78, scenes: 78, vals: [0, 1] },
  14: { sites: 206, scenes: 112, vals: [0, 1, 2, 3, 4] },
  15: { sites: 787, scenes: 107, range: [0, 255, 178],
    missing: [12, 18, 31, 32, 34, 35, 36, 37, 38, 43, 44, 48, 49, 52, 53, 54, 58, 63, 67, 71, 76, 79, 81, 87, 88, 90, 97, 107, 121, 125, 126, 127, 130, 138, 144, 145, 146, 147, 149, 151, 152, 154, 156, 160, 165, 166, 171, 173, 174, 176, 184, 187, 190, 192, 204, 208, 212, 214, 218, 219, 222, 227, 230, 233, 236, 237, 238, 239, 240, 241, 242, 243, 247, 248, 249, 250, 252, 254] },
});

test('domain fingerprint: operand-0 value sets over the whole corpus (anti-mislabel lock)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(json);
  const { sites, chunksParsed } = corpusSites(scenario);
  assert.equal(chunksParsed, 1912, 'every RoP2 condition chunk walks to exact EOF');
  for (let code = 0; code <= 15; code += 1) {
    const want = DOMAIN_FINGERPRINT[code];
    const got = sites.get(code);
    assert.equal(got.count, want.sites, `code ${code} (${CONDITION_NAMES_ROP2[code]}) site count`);
    assert.equal(got.scenes.size, want.scenes, `code ${code} distinct scenes`);
    if (want.range) {
      const [lo, hi, count] = want.range;
      const vals = [...got.vals].sort((a, b) => a - b);
      assert.equal(vals.length, count, `code ${code} operand-0 distinct count`);
      assert.equal(vals[0], lo, `code ${code} operand-0 min`);
      assert.equal(vals[vals.length - 1], hi, `code ${code} operand-0 max`);
      const absent = [];
      const have = new Set(vals);
      for (let i = lo; i <= hi; i += 1) if (!have.has(i)) absent.push(i);
      assert.deepEqual(absent, want.missing || [], `code ${code} operand-0 holes — frozen (any shift = misparse/mislabel)`);
    } else {
      assert.deepEqual([...got.vals].sort((a, b) => a - b), want.vals,
        `code ${code} (${CONDITION_NAMES_ROP2[code]}) operand-0 set — ${want.why || 'frozen domain'}`);
    }
  }
  // The mislabel-specific separation, independent of the pinned tables:
  const c1 = [...sites.get(1).vals];
  const c11 = [...sites.get(11).vals];
  assert.ok(c1.every((v) => v >= 0 && v <= 2), 'cond 1 operands fit the 3-value cursor-MODE enum {0,1,2}');
  assert.ok(c11.some((v) => v > 2), 'cond 11 operands EXCEED the cursor enum — it is not cursorTypeEq');
  assert.equal(sites.get(11).vals.has(130) && sites.get(11).vals.has(131) && sites.get(11).vals.has(132), true,
    'the merge/disasm-only results 130/131/132 are cond-11 operands too');
  for (const v of [130, 131, 132]) {
    assert.ok(sites.get(4).vals.has(v), `cond 4 (haveItem) lists item ${v} — same catalogue, not a cursor enum`);
  }
  assert.equal(sites.get(10).count, 0, 'cond 10 has zero corpus sites (triggerKindEq is fidelity-only)');
});

test('corrected CONDITION_NAMES_ROP2 spell the four re-labelled codes', () => {
  assert.equal(CONDITION_NAMES_ROP2[1], 'cursorTypeEq');
  assert.equal(CONDITION_NAMES_ROP2[10], 'triggerKindEq');
  assert.equal(CONDITION_NAMES_ROP2[11], 'useItemEq');
  assert.equal(CONDITION_NAMES_ROP2[12], 'setFgiRgbType');
  assert.equal(CONDITION_WIDTHS_ROP2[1], 1, 'cursor mode byte');
  assert.equal(CONDITION_WIDTHS_ROP2[11], 1, 'item type byte');
});

// ---- predicate behaviour on the real VM --------------------------------------

function openingSession() {
  const json = loadCorpus();
  if (!json) return null;
  const scenario = loadRoP2Scenario(json);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const session = freshSession(maps);
  session.mapId = 0;
  return { session, scenario };
}

test('cond 1 cursorTypeEq: compares the cursor MODE byte, never the armed item type', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  assert.equal(session.game.cursorType, 0, 'fresh state: no cursor mode armed');
  assert.equal(session.evaluateCondition(cond(1, [0]), 0), true, 'cond1(0) = the INSPECT mode is active');
  assert.equal(session.evaluateCondition(cond(1, [1]), 0), false, 'cond1(1) (all 852 corpus sites) refuses: nothing armed');
  session.game.cursorType = 1;
  session.game.useData = [104, 0, -1];
  assert.equal(session.evaluateCondition(cond(1, [1]), 0), true,
    'the armed-but-wrong-item refusal arm FIRES once any item is armed (native [cursor+0x12]=1)');
  assert.equal(session.evaluateCondition(cond(1, [104]), 0), false,
    'the aliasing model is gone: an armed item type NEVER satisfies cond 1');
  assert.equal(session.evaluateCondition(cond(1, [2]), 0), false, 'give-mode not active');
  assert.equal(session.evaluateCondition(cond(1, [255]), 0), false, 'an s8-negative operand does not sign-widen (unsigned byte compare)');
});

test('cond 11 useItemEq: armed gate AND _useData item-type match — real 0/C13@7 site', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session, scenario } = ctx;
  const scene = scenario.byScene.get(0);
  const c13 = scene.conditions.chunks.find((c) => c.id === 13);
  assert.ok(c13, 'scene 0 condition chunk 13 exists');
  const nodes = parseRoP2ConditionChunk(
    hexToBytes(c13.hex), scene.functions.chunks.length,
    { mapId: 0, chunkId: 13 }, ROP2_GEOMETRY,
  );
  const flat = [];
  const walk = (ns) => { for (const n of ns) { if (n.kind === 'cond') flat.push(n); else if (n.kind === 'branch') n.branches.forEach(walk); } };
  walk(nodes);
  const armed11 = flat.find((n) => n.code === 11 && n.operands[0] === 0 && n.byteOffset === 7);
  assert.ok(armed11, '0/C13@7 really is cond 11 with operand 0');
  // Opening, nothing equipped: the OLD port returned TRUE here — the step-1
  // divergence of the frozen routes. Native returns FALSE (gate fails).
  assert.equal(session.game.cursorType, 0);
  assert.equal(session.evaluateCondition(armed11, 13), false,
    'cond11(0) is FALSE at the opening — nothing is armed (no cursorType alias, gate present)');
  // Arm item type 0 (a real catalogue item: cond 4 haveItem(0) is in the same chunk):
  session.game.cursorType = 1;
  session.game.useData = [0, 0, -1];
  assert.equal(session.evaluateCondition(armed11, 13), true,
    'cond11(0) TRUE only while the armed _useData type is 0');
  session.game.useData = [11, 2, -1];
  assert.equal(session.evaluateCondition(armed11, 13), false,
    'a different armed item type does not open the item-0 arm');
  const cond1 = flat.find((n) => n.code === 1 && n.byteOffset === 10);
  assert.ok(cond1, '0/C13@10 is cond 1 (armed-mode companion of the item-use gate)');
  assert.equal(session.evaluateCondition(cond1, 13), true, 'item 11 armed -> cond1(1) refusal arm is the TRUE branch');
});

test('op30 disarms: Cursor_setItemCursor(-1,0) @0x3b078 clears the mode byte (not sticky)', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  session.mapId = 2;
  session.game.itemSlots = [104];
  session.selectUseSlot(0);
  assert.equal(session.game.cursorType, 1, 'equipped: armed');
  const remove = { opcode: 30, operands: Uint8Array.from([104]), offset: 0 };
  session.execute({ id: 0, pc: 0, instructions: [remove] }, remove);
  assert.deepEqual(session.game.itemSlots, [], 'removeItem(104)');
  assert.equal(session.game.cursorType, 0, 'the cursor DISARMS (old port kept the item type sticky here)');
  assert.deepEqual([...session.game.useData], [-1, -1, -1], 'GameData_initUseData re-inits the tuple');
  assert.equal(session.evaluateCondition(cond(11, [104]), 0), false,
    'the consumed item can no longer fire "using item N" (the 0/C4@14, 2/C5@42, 93/C14@20 class)');
  // Disarm is unconditional: op30 on an empty hand still runs the full clear.
  session.game.cursorType = 1;
  session.execute({ id: 0, pc: 0, instructions: [remove] }, remove);
  assert.equal(session.game.cursorType, 0, 'op30 always re-issues Cursor_setItemCursor(-1,0)');
});

test('merge arms through QuickMenu_MergeDisasmSuc -> GameData_changeUseItem: useData[0]/[1] + mode 1, guard !== -1 (type 0 arms)', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  session.game.itemSlots = [26, 27];
  const snap = session.combineSlots(0, 1, { id: 9001, in0: 26, in1: 27, result0: 0 });
  void snap;
  assert.equal(session.game.cursorType, 1, 'the MODE byte receives the constant 1, not the result type (old port wrote 0 and skipped arming entirely)');
  assert.equal(session.game.useData[0], 0, '_useData[0] = merged type 0 (strh r4,[r2] @0x42054)');
  assert.equal(session.game.useData[1], session.game.itemSlots.indexOf(0), '_useData[1] = the result slot (Item_getItemSlotNum @0x571d8)');
  assert.equal(session.evaluateCondition(cond(11, [0]), 0), true,
    'type 0 is representable as armed and fires cond11(0) — the inverted `!== 0` guard made this impossible');
  assert.equal(session.evaluateCondition(cond(1, [1]), 0), true, 'and the cond-1 armed gate is open');
  // Real merge shapes keep arming too. Re-decoded 2026-09-19 (sweep):
  // getMixedResultIdx reads CSV col r1+4 with the +2 framing base — [6]=result0
  // is the FIRST insert (0x5807c) and [12]=result1 the second (0x5809c), and
  // @0x580bc `cmp r7,#0 / moveq r6,r8` PREFERS result1 for the arm (r6 = the
  // [12] column, r8 only when result1 is the -1 sentinel).
  session.game.itemSlots = [20, 21, 5];
  session.combineSlots(0, 1, { id: 3, in0: 20, in1: 21, result0: 25, result1: 30 });
  assert.ok(session.game.itemSlots.indexOf(25) < session.game.itemSlots.indexOf(30), 'result0 is inserted before result1 (0x5807c then 0x5809c; the port bag is a dense array — the ORDER of the pair is the native fact)');
  assert.deepEqual(session.game.useData.slice(0, 2), [30, session.game.itemSlots.indexOf(30)],
    'move back means result0 25 arming (the old swapped decode): result1 30 arms, result0 is the first insert (@0x580bc moveq r6,r8 prefers [12])');
  assert.equal(session.game.cursorType, 1);
});

test('disassemble arms the LAST output (@0x57f34 r5) with the same !== -1 guard', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  session.game.itemSlots = [10];
  session.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.equal(session.game.cursorType, 1, 'DI_4 row 0 (item 10 -> 11, the scene-2 hub key) arms via @0x6f6f0');
  assert.deepEqual(session.game.useData.slice(0, 2), [11, session.game.itemSlots.indexOf(11)]);
  assert.equal(session.evaluateCondition(cond(11, [11]), 0), true, 'cond11(11) opens for the disassembled key');
  // Type-0 output arms too (guard is !== -1, not !== 0).
  session.game.itemSlots = [10];
  session.disassembleSlot(0, { id: 1, parentItem: 10, outputs: [11, 0], itemDisAsm: 1 });
  assert.deepEqual(session.game.useData.slice(0, 2), [0, session.game.itemSlots.indexOf(0)],
    'the LAST output (0) arms the use-data');
  assert.equal(session.game.cursorType, 1);
});

test('cond 10 triggerKindEq: the _eventManager+0 trigger byte, not the hero', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  session.game.heroChar = 4;
  assert.equal(session.game.triggerType, 255, 'createGameState default = 0xFF entry kind (@0x3f950 model)');
  assert.equal(session.evaluateCondition(cond(10, [255]), 0), true, 'cond10(0xFF) matches the entry kind');
  assert.equal(session.evaluateCondition(cond(10, [4]), 0), false,
    'the heroCharEq subject is GONE: hero 4 does not satisfy cond 10 (0 corpus sites — fidelity only)');
  session.game.triggerType = 2;
  assert.equal(session.evaluateCondition(cond(10, [2]), 0), true, 'item-use dispatch (kind 2) opens the cond10(2) arm');
  assert.equal(session.evaluateCondition(cond(10, [255]), 0), false, 'and closes the entry arm');
});

test('cond 2 defaultSwTriple passes on NON-ZERO (onCondDefaultSw cmp r0,#0) — {0,1}-only bank probed', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  const set = (id) => ({ opcode: 71, operands: Uint8Array.from([id & 0xff, (id >> 8) & 0xff, 1]), offset: 0 });
  const triple = (id) => {
    const lo = id & 0xff;
    const hi = (id >> 8) & 0xff;
    return cond(2, [lo, hi, 255, 255, 255, 255]);
  };
  assert.equal(session.evaluateCondition(triple(7), 0), false, 'unset event bit 7 fails the arm');
  session.execute({ id: 0, pc: 0, instructions: [set(7)] }, set(7));
  assert.equal(session.evaluateCondition(triple(7), 0), true, 'set bit 7 passes');
  assert.ok([0, 1].includes(getSwitchEvent(session.game, 7)),
    'the port bank is 1-bit: getSwitchEvent domain {0,1} — the !==0 change is cosmetic (probe over all 30 frozen routes: only {0,1} ever observed)');
});
