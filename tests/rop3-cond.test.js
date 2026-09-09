/** GAME-PACK 3 (RoP3) condition tests — the 19-code interpreter, the strict
 *  parser, and the RUNTIME OPERAND-SOURCE GUARD (the deliverable this wave
 *  exists for).
 *
 * Nothing is invented: the corpus is the real staged pack
 * (`public/assets3/maps.json` — 2923 condition chunks, 221 scenes) and every
 * operand-decode / truth-table test drives the VM's own `evaluateCondition`
 * over synthetic AND corpus state through the guarded accessor. The guard
 * assertions (frozen source table, per-evaluation read-address trace, the
 * operand domain fingerprint over the whole corpus) run HERE, before any
 * route can be derived: the RoP2 cond-6 mislabel and its RoP3 repeats (code
 * 7 "curMap", code 11 "hero", code 12 "globalWord", code 15 "frameByteWr")
 * are reproduced as deliberate mis-wires and MUST throw CondSourceMismatch.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { CONDITION_WIDTHS_ROP3, ROP3_GEOMETRY, FUNCTION_WIDTHS_ROP3 } from '../src/game/rop3/opcode.js';
import { parseRoP3ConditionChunk, flattenCondNodes } from '../src/game/rop3/cond.js';
import {
  COND_SOURCES, COND_JUMP_TABLE, COND_JUMP_TABLE_BASE, COND_FINGERPRINT_BASELINE,
  COND_DEAD_CODES, ROP3_CAPACITIES,
} from '../src/game/rop3/cond-sources.js';
import { CondSourceMismatch, assertSources, checkOperandDomain, computeCondFingerprints } from '../src/game/rop3/cond-probe.js';
import { RoP3GameSession, ROP3_ITEM_SLOT_COUNT } from '../src/game/rop3/vm-rop3.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { hexToBytes } from '../src/game/opening.js';
import { edgeEventFor } from '../src/game/state.js';
import {
  getSwitchCharRop3, setSwitchCharRop3, getSwitchSituRop3, setSwitchSituRop3,
  getSwitchSelectRop3, setSwitchSelectRop3, getSwitchEventRop3, setSwitchEventRop3,
  getEndBit, setEndBitOn, NATIVE_ADDR, extendRoP3State,
} from '../src/game/rop3/state3.js';

const root = new URL('..', import.meta.url);
const mapsFile = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const manifestFile = ['public/assets3/manifest.json', '.analysis/rop3/assets/manifest.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const contentFile = fileURLToPath(new URL('public/assets3/content.json', root));

function loadScenario() {
  if (!mapsFile) return null;
  return loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
}
function buildMaps(scenario) {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return maps;
}
function buildImageDimensions() {
  const dims = new Map();
  if (!manifestFile) { dims.set(0, { w: 275, h: 206 }); return dims; }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
function freshSession() {
  const scenario = loadScenario();
  assert.ok(scenario, 'staged RoP3 maps.json present');
  const endSections = fs.existsSync(contentFile)
    ? JSON.parse(fs.readFileSync(contentFile, 'utf8')).endings.map((r) => r.section)
    : null;
  return new RoP3GameSession({
    maps: buildMaps(scenario),
    sprites: [],
    imageDimensions: buildImageDimensions(),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections,
    domains: fs.existsSync(contentFile)
      ? { itemCount: JSON.parse(fs.readFileSync(contentFile, 'utf8')).items.length }
      : null,
  });
}
const condNode = (code, operands) => ({ kind: 'cond', code, operands: Uint8Array.from(operands), offset: 0 });

// ---------- frozen geometry / native jump-table anchors ----------

test('rop3 cond widths: the 19 frozen widths (conditions.md step 3)', () => {
  assert.deepEqual(Array.from(CONDITION_WIDTHS_ROP3), [2, 1, 6, 1, 3, 1, 2, 1, 2, 1, 2, 1, 1, 6, 4, 2, 3, 7, 6]);
  assert.equal(CONDITION_WIDTHS_ROP3.length, 19);
  assert.equal(ROP3_GEOMETRY.conditionCodeMax, 18);
  assert.equal(ROP3_GEOMETRY.functionOpcodeMax, 106);
  assert.equal(ROP3_GEOMETRY.branchCountSigned, true);
});

test('rop3 cond jump table: base 0x4B568 (PC+8), 19 frozen targets — a regressed 0x4b564 dump fails loudly', () => {
  assert.equal(COND_JUMP_TABLE_BASE, 0x4b568);
  assert.deepEqual(Array.from(COND_JUMP_TABLE), [
    0x4b5e4, 0x4b61c, 0x4b64c, 0x4b65c, 0x4b694, 0x4b6c4, 0x4b6ec, 0x4b72c,
    0x4b760, 0x4b7a0, 0x4b7d4, 0x4b870, 0x4b5b4, 0x4b89c, 0x4b8ec, 0x4b920,
    0x4b950, 0x4b9a4, 0x4b9b4,
  ]);
  assert.equal(COND_JUMP_TABLE.length, COND_SOURCES.length);
});

test('rop3 cond source table: 19 auditable entries, the four corrected addresses', () => {
  assert.equal(COND_SOURCES.length, 19);
  // THE FOUR RELABELS (the RoP2 cond-6 class):
  assert.equal(COND_SOURCES[7].reads[0].addr, 0xbcad3); // _useData+3 item-use ACTOR (not curMap)
  assert.equal(COND_SOURCES[11].reads[0].addr, 0xbc3e0); // _eventManager+0 trigger kind (not hero)
  assert.deepEqual(COND_SOURCES[12].reads.map((r) => r.addr), ['*(0xb2ce0)+0x12', 0xbcad0]); // cursor gate + s16 use-id
  assert.equal(COND_SOURCES[15].writes[0].addr, 0xbc7f8); // _eventManager[0x418+dir] edge map
  assert.equal(COND_SOURCES[7].name, 'useCharEq');
  assert.equal(COND_SOURCES[11].name, 'eventKindEq');
  assert.equal(COND_SOURCES[12].name, 'useItemIdEq');
  assert.equal(COND_SOURCES[15].name, 'setEdgeMap');
  // NATIVE_ADDR (state3) must agree with the frozen table entry-for-entry.
  for (const entry of COND_SOURCES) {
    for (const r of [...entry.reads, ...entry.writes]) {
      const key = Object.keys(NATIVE_ADDR).find((k) => NATIVE_ADDR[k] === r.addr && (k === r.sym || NATIVE_ADDR[r.sym] === undefined));
      assert.ok(r.addr === NATIVE_ADDR[r.sym], `source ${entry.code} sym ${r.sym} addr ${r.addr} disagrees with NATIVE_ADDR (${NATIVE_ADDR[r.sym]}) ${key ?? ''}`);
    }
  }
});

// ---------- corpus walk (STRICT model) + fingerprints ----------

test('rop3 cond corpus: 2923/2923 chunks parse exact-EOF under the STRICT byte model (zero filler leniency)', () => {
  const scenario = loadScenario();
  let total = 0; let exact = 0;
  const nodes = [];
  for (const scene of scenario.byScene.values()) {
    const fc = scene.functions.chunks.length;
    for (const chunk of scene.conditions.chunks) {
      total += 1;
      const bytes = hexToBytes(chunk.hex);
      const parsed = parseRoP3ConditionChunk(bytes, fc, { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY);
      exact += 1; // throws otherwise
      flattenCondNodes(parsed).forEach((n) => nodes.push(n));
    }
  }
  assert.equal(total, 2923);
  assert.equal(exact, 2923, 'strict model: no filler byte / fnref >= count survives anywhere');
  // committed per-code histogram (native/cond-hist3.json, relabelled names):
  const hist = {};
  for (const n of nodes) if (n.kind === 'cond') hist[n.code] = (hist[n.code] ?? 0) + 1;
  assert.deepEqual(hist, {
    1: 1448, 2: 1550, 3: 2, 4: 8, 5: 28, 7: 42, 8: 146, 9: 22, 10: 2, 12: 634,
    13: 13, 15: 210, 16: 344, 17: 1383, 18: 65,
  });
  for (const dead of COND_DEAD_CODES) assert.equal(hist[dead] ?? 0, 0, `code ${dead} must be corpus-dead`);
});

test('rop3 cond corpus: the parser NEVER accepts a filler byte (native false-and-stop)', () => {
  // 0x91 -> code 165-254... a byte in 0x80..0xEB names codes 19..126: FALSE
  // and STOP natively; zero corpus occurrences, so the strict parser throws.
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([0x91]), 1, {}, ROP3_GEOMETRY),
    (e) => /out-of-range code|not filler/.test(e.message),
  );
  // b in [functionCount..0x7f] is ALSO false-and-stop, not filler:
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([0x05]), 3, {}, ROP3_GEOMETRY),
    (e) => /false-and-stop/.test(e.message),
  );
  // but a legal function ref below the count parses fine:
  const nodes = parseRoP3ConditionChunk(Uint8Array.from([0x02]), 3, {}, ROP3_GEOMETRY);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'func');
  // out-of-range predicate bytes must have consumed the 0xfe code-0 operand:
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([0xfe, 0x00]), 3, {}, ROP3_GEOMETRY),
    (e) => /needs 2 bytes/.test(e.message),
  );
  // geometry guard: a RoP2-shaped geometry cannot be parsed by this walker
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([]), 0, {}, { functionOpcodeMax: 77, functionWidths: [], conditionCodeMax: 15, conditionWidths: [], branchCountSigned: true }),
    TypeError,
  );
});

test('rop3 cond guard D: the operand DOMAIN FINGERPRINT equals the frozen baseline (mislabel canary)', () => {
  const scenario = loadScenario();
  const nodes = [];
  for (const scene of scenario.byScene.values()) {
    const fc = scene.functions.chunks.length;
    for (const chunk of scene.conditions.chunks) {
      flattenCondNodes(parseRoP3ConditionChunk(hexToBytes(chunk.hex), fc, { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY))
        .forEach((n) => nodes.push(n));
    }
  }
  const fp = computeCondFingerprints(nodes);
  for (const code of Object.keys(COND_FINGERPRINT_BASELINE)) {
    const base = COND_FINGERPRINT_BASELINE[code];
    const got = fp[code] ?? { sites: 0, distinctTuples: 0 };
    assert.equal(got.sites, base.sites, `code ${code} site count drift`);
    assert.equal(got.distinctTuples, base.distinctTuples, `code ${code} operand-space drift (distinct tuples)`);
    if (base.key) {
      const slot = got.slots[base.key.slot];
      assert.ok(slot, `code ${code} slot ${base.key.slot}`);
      assert.equal(slot.min, base.key.min, `code ${code} slot ${base.key.slot} min`);
      assert.equal(slot.max, base.key.max, `code ${code} slot ${base.key.slot} max`);
      assert.equal(slot.distinct, base.key.distinct, `code ${code} slot ${base.key.slot} distinct`);
    }
  }
  // THE decisive reading: code 7 has 5 distinct small values in 0..7 over 42
  // sites — a character-index space, NOT 564 map ids (the exact signal the
  // spec says would have caught RoP2's cond-6 in one run).
  assert.equal(fp[7].distinctTuples, 5);
  assert.ok(fp[7].slots[0].max <= 7);
  // c18 resolves the spec's open "65/?": 39 distinct tuples.
  assert.equal(fp[18].distinctTuples, 39);
});

test('rop3 cond guard D: parse-time operand domains reject the wrong operand space', () => {
  const base = { mapId: 'x', chunkId: 0 };
  // code 7 (actor) with a map-id-shaped 250 -> domain violation
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xf7, 250]), 0, base, ROP3_GEOMETRY), /domain/);
  // code 15 with an out-of-band edge slot
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xef, 7, 1]), 0, base, ROP3_GEOMETRY), /domain/);
  // code 3 with an ending id past 0x1d
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xfb, 30]), 0, base, ROP3_GEOMETRY), /domain/);
  // code 8 with a >=4 choice
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xf6, 3, 4]), 0, base, ROP3_GEOMETRY), /domain/);
  // code 13 with an unimplemented scroll mode 2
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xf1, 2, 2, 0, 0, 0, 0]), 0, base, ROP3_GEOMETRY), /domain/);
  // the item-catalog kind only bites when the host supplies the count
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([0xf9, 240]), 0, base, ROP3_GEOMETRY, { domains: { itemCount: 174 } }),
    /domain/,
  );
  assert.doesNotThrow(() => parseRoP3ConditionChunk(Uint8Array.from([0xf9, 240]), 0, base, ROP3_GEOMETRY));
  // pure predicate check too (no stream framing involved)
  assert.equal(checkOperandDomain(7, Uint8Array.from([7]), null).length, 0);
  assert.equal(checkOperandDomain(7, Uint8Array.from([250]), null).length, 1);
  assert.equal(checkOperandDomain(18, Uint8Array.from([0, 0, 0, 0, 0, 0]), { poCount: 1 }).length, 0);
  assert.equal(checkOperandDomain(18, Uint8Array.from([1, 1, 0, 0, 0, 0]), { poCount: 1 }).length, 2);
});

// ---------- bank encodings (step 23: the asymmetry matters for parity) ----

test('rop3 banks: 2-bit MSB-first vs 1-bit LSB-first are NOT interchangeable', () => {
  const g = freshSession();
  const state = g.game;
  // _switchChar byte layout: i=0 is the TOP pair of byte 0
  state.swCharBytes[0] = 0b11_10_01_00;
  assert.equal(getSwitchCharRop3(state, 0), 3);
  assert.equal(getSwitchCharRop3(state, 1), 2);
  assert.equal(getSwitchCharRop3(state, 2), 1);
  assert.equal(getSwitchCharRop3(state, 3), 0);
  // _switchSitu byte layout: i=1 is bit 1 (LSB-first)
  state.swSituBytes[0] = 0b00000010;
  assert.equal(getSwitchSituRop3(state, 1), 1);
  assert.equal(getSwitchSituRop3(state, 0), 0);
  // applying the 2-bit reader to the 1-bit fixture gives a DIFFERENT answer
  assert.notEqual(getSwitchCharRop3({ swCharBytes: [0b00000010] }, 1), getSwitchSituRop3(state, 1));
  // round trips at the native capacities
  setSwitchSelectRop3(state, 283, 2);
  assert.equal(getSwitchSelectRop3(state, 283), 2);
  setSwitchEventRop3(state, 751, 1);
  assert.equal(getSwitchEventRop3(state, 751), 1);
  assert.throws(() => setSwitchSituRop3(state, 64, 1), RangeError);
  assert.throws(() => getSwitchSelectRop3(state, 284), RangeError);
  // ending bank: LSB-first, setter guard 0x1d, reader space 32
  assert.equal(setEndBitOn(g.profile, 26), true);
  assert.equal(getEndBit(g.profile, 26), 1);
  assert.equal(setEndBitOn(g.profile, 26), false, 'already set (native returns immediately)');
  assert.equal(setEndBitOn(g.profile, 30), false, 'id > 0x1d rejected');
  assert.equal(getEndBit(g.profile, 30), 0);
});

// ---------- per-code truth tables through the GUARDED interpreter ---------

test('rop3 cond 7 useCharEq (RELABELLED from "curMap"): reads the item-use ACTOR, not a room id', () => {
  const g = freshSession();
  g.game.heroChar = 0;
  g.game.useDataChar = 3; // GameData_setUseChar diverted the actor off the hero
  assert.equal(g.evaluateCondition(condNode(7, [3]), 0), true, 'operand matches the ACTOR');
  assert.equal(g.evaluateCondition(condNode(7, [0]), 0), false, 'does NOT match the hero/room — the RoP2 cond-6 regression shape');
});

test('rop3 cond 11 eventKindEq (RELABELLED from "hero"): the trigger-kind byte of the dispatched event', () => {
  const g = freshSession();
  g.game.heroChar = 2; // a decoy: a "hero" mislabel would read this
  g.game.eventKind = 2; // checkAndDoEvent(2, id) — OnEventMsgOkKey
  assert.equal(g.evaluateCondition(condNode(11, [2]), 0), true);
  assert.equal(g.evaluateCondition(condNode(11, [255]), 0), false);
  g.game.eventKind = 0;
  assert.equal(g.evaluateCondition(condNode(11, [0]), 0), true, 'pre-dispatch default 0');
});

test('rop3 cond 12 useItemIdEq (RELABELLED from "globalWord"): cursorType==1 AND _useData s16 == op', () => {
  const g = freshSession();
  g.game.cursorType = 1;
  g.game.useData = [60, -1];
  assert.equal(g.evaluateCondition(condNode(12, [60]), 0), true);
  assert.equal(g.evaluateCondition(condNode(12, [59]), 0), false);
  g.game.cursorType = 0; // item use in the bag but NO item cursor
  assert.equal(g.evaluateCondition(condNode(12, [60]), 0), false, 'FALSE whenever cursorType != 1 regardless of the operand');
});

test('rop3 cond 15 setEdgeMap (RELABELLED from "frameByteWr"): edge-map round trip + canMove gate', () => {
  const g = freshSession();
  g.mapId = 0;
  g.game.edgeMap = [-1, -1, -1, -1]; // initEdgeMap: 0xFF x4
  assert.equal(g.evaluateCondition(condNode(15, [1, 6]), 0), true, 'side-effect codes ALWAYS return true');
  assert.equal(g.game.edgeMap[1], 6);
  assert.equal(g.game.edgeMap[0], -1, 'slot 0 (UP) untouched — corpus never declares it, port still supports it');
  // canMoveMap(dir): (s8)edgeMap[0x418+dir] > 0 — edge key = dir+1 (RoP2 rule kept)
  assert.equal(edgeEventFor(g.game, 2), 6, 'DOWN (dir 1 -> edge 2) maps to event chunk 6');
  assert.equal(g.evaluateCondition(condNode(15, [1, 0]), 0), true);
  assert.equal(edgeEventFor(g.game, 2), -1, 'eventId 0 is CLOSED, not just 0xFF');
  assert.equal(g.evaluateCondition(condNode(15, [0, 9]), 0), true); // UP reachable via cond
  assert.equal(g.game.edgeMap[0], 9);
  // out-of-band slot: guard-reject, still true (native corrupts neighbours; the port refuses the write)
  assert.equal(g.evaluateCondition(condNode(15, [7, 1]), 0), true);
  assert.equal(g.game.edgeMap[3], -1, 'no neighbouring byte corruption');
});

test('rop3 cond 16 doorWH: UNSIGNED W/H (RoP2 read them SIGNED — silent door kill)', () => {
  const g = freshSession();
  g.mapId = 0;
  assert.equal(g.evaluateCondition(condNode(16, [2, 46, 123]), 0), true);
  const door = g.game.doors[2];
  assert.equal(door.w, 46);
  assert.equal(door.h, 123);
  assert.equal(g.evaluateCondition(condNode(16, [0, 200, 200]), 0), true);
  assert.equal(g.game.doors[0].w, 200, 'NOT -56: unsigned widening');
  assert.equal(g.game.doors[0].h, 200, 'NOT -56: unsigned widening');
  // the corpus's 51 (0,0,0) clears:
  assert.equal(g.evaluateCondition(condNode(16, [0, 0, 0]), 0), true);
  assert.equal(g.game.doors[0].h, 0);
});

test('rop3 cond 17 makeEventZone: x/y s16 LE, w/h UNSIGNED, eventId SIGNED', () => {
  const g = freshSession();
  g.mapId = 0;
  assert.equal(g.evaluateCondition(condNode(17, [69, 0, 20, 0, 29, 23, 8]), 0), true);
  const zone = g.game.zones[g.game.zones.length - 1];
  assert.deepEqual({ x: zone.x, y: zone.y, w: zone.w, h: zone.h, eventId: zone.eventId }, { x: 69, y: 20, w: 29, h: 23, eventId: 8 });
  assert.equal(g.evaluateCondition(condNode(17, [0, 0, 0, 0, 1, 1, 0xF0]), 0), true);
  assert.equal(g.game.zones[g.game.zones.length - 1].eventId, -16, 'signed event id');
});

test('rop3 cond 10 timerRemain: SECONDS (*1000, not RoP2 60000) + the two-timer frame+0x58 selector + off-guard', () => {
  const g = freshSession();
  g.mapId = 0;
  const t = g.game.timer2;
  t.limitMs = 60000; t.elapsedMs = 15000; // remaining 45 s
  assert.equal(g.evaluateCondition(condNode(10, [44, 1]), 0), true, '44 (44,1): >= 44 s left — the corpus operand');
  t.elapsedMs = 17000; // remaining 43 s
  assert.equal(g.evaluateCondition(condNode(10, [44, 1]), 0), false);
  assert.equal(g.evaluateCondition(condNode(10, [44, 0]), 0), true, 'mode 0: remaining < threshold');
  // OFF GUARD: limit 0 -> FALSE without reading remaining (both modes, both timers)
  t.limitMs = 0;
  assert.equal(g.evaluateCondition(condNode(10, [44, 0]), 0), false);
  assert.equal(g.evaluateCondition(condNode(10, [44, 1]), 0), false);
  // SELECTOR: rTimerOn picks the R-timer (a port hard-wired to the chapter
  // timer would read limit 0 here and return FALSE):
  const r = g.game.rTimer;
  r.limitMs = 60000; r.elapsedMs = 15000;
  g.game.rTimerOn = true;
  assert.equal(g.evaluateCondition(condNode(10, [44, 1]), 0), true);
});

test('rop3 cond 1/2/3/4/5/6/8/9/13/14/18 truth tables incl. the off/absent defaults', () => {
  const g = freshSession();
  g.mapId = 0;
  // 1: cursor gate, operand ALWAYS 1 in the corpus (1448 sites)
  g.game.cursorType = 1;
  assert.equal(g.evaluateCondition(condNode(1, [1]), 0), true);
  g.game.cursorType = 0;
  assert.equal(g.evaluateCondition(condNode(1, [1]), 0), false);
  // 2: all-(-1) triple is unconditionally TRUE on a virgin bank
  assert.equal(g.evaluateCondition(condNode(2, [255, 255, 255, 255, 255, 255]), 0), true);
  // corpus site (178,0,255,255,255,255) = ids 178,-1,-1 — bit unset -> FALSE
  assert.equal(g.evaluateCondition(condNode(2, [178, 0, 255, 255, 255, 255]), 0), false);
  setSwitchEventRop3(g.game, 178, 1);
  assert.equal(g.evaluateCondition(condNode(2, [178, 0, 255, 255, 255, 255]), 0), true);
  // 3: persistent end bits (profile), corpus ids 26/27
  assert.equal(g.evaluateCondition(condNode(3, [26]), 0), false, 'fresh profile => FALSE');
  setEndBitOn(g.profile, 26);
  assert.equal(g.evaluateCondition(condNode(3, [26]), 0), true);
  assert.equal(g.evaluateCondition(condNode(3, [27]), 0), false);
  // 4: charHp — hp starts ZEROED (feature-off default)
  assert.equal(g.evaluateCondition(condNode(4, [0, 1, 0]), 0), true, "(0,1,0): char0 hp < 1 => 'dead'");
  g.game.charHp[0] = 1;
  assert.equal(g.evaluateCondition(condNode(4, [0, 1, 0]), 0), false);
  assert.equal(g.evaluateCondition(condNode(4, [1, 6, 1]), 0), false, 'char1 hp 0 < 6');
  g.game.charHp[1] = 6;
  assert.equal(g.evaluateCondition(condNode(4, [1, 6, 1]), 0), true);
  // 5: UNSIGNED operand (RoP2 sign-extension was the latent bug): a bag
  // holding the s8 -56 of op38 must NOT match operand 200.
  g.game.itemSlots = [54];
  assert.equal(g.evaluateCondition(condNode(5, [54]), 0), true);
  assert.equal(g.evaluateCondition(condNode(5, [55]), 0), false);
  g.game.itemSlots.push(-56); // (s16)(s8)200 from op38
  assert.equal(g.evaluateCondition(condNode(5, [200]), 0), false, 'no phantom match against the signed store — the native compares u8 vs s16');
  // 6: keyword 2-bit rows
  assert.equal(g.evaluateCondition(condNode(6, [7, 0]), 0), true, 'absent => 0 => TRUE when op[1]==0');
  setSwitchCharRop3(g.game, 4, 2);
  assert.equal(g.evaluateCondition(condNode(6, [4, 2]), 0), false, 'char row 4 is NOT a keyword row');
  // 8: composed (group,choice) select index
  setSwitchSelectRop3(g.game, 3 * 4 + 2, 1);
  assert.equal(g.evaluateCondition(condNode(8, [3, 2]), 0), true);
  assert.equal(g.evaluateCondition(condNode(8, [3, 1]), 0), false);
  setSwitchSelectRop3(g.game, 0, 2);
  assert.equal(g.evaluateCondition(condNode(8, [0, 0]), 0), false, '2-bit value 2 is NOT 1');
  // 9: situ (corpus ids 0..48)
  setSwitchSituRop3(g.game, 22, 1);
  assert.equal(g.evaluateCondition(condNode(9, [22]), 0), true);
  assert.equal(g.evaluateCondition(condNode(9, [23]), 0), false);
  // 13: corpus example (2,3,235,231,211,0) -> idx 2, mode 3, tint 0xD3E7EB
  assert.equal(g.evaluateCondition(condNode(13, [2, 3, 235, 231, 211, 0]), 0), true);
  assert.equal(g.game.mapBgi.tint, 0x00d3e7eb);
  assert.equal(g.game.mapBgi.file, 'bgi/IMG_BGI_02');
  // 14: four signed bytes, last through *255/100
  assert.equal(g.evaluateCondition(condNode(14, [1, 6, 0, 40]), 0), true);
  assert.equal(g.game.mapFgi.alpha, Math.trunc((40 * 255) / 100));
  // 18: particle record capped at 5 per map (native _cParObj)
  for (let i = 0; i < 5; i += 1) assert.equal(g.evaluateCondition(condNode(18, [0, 1, 20, 0, 30, 0]), 0), true);
  assert.equal(g.game.parObjs.length, 5);
  assert.equal(g.evaluateCondition(condNode(18, [0, 1, 20, 0, 30, 0]), 0), true, 'over-cap is guard-rejected but still TRUE (native returns 1)');
  assert.equal(g.game.parObjs.length, 5);
});

test('rop3 cond 5 haveItem on a FULL native-legal 16-slot bag: absent -> false, slot-15-only -> true, no throw', () => {
  // _bag @0xbe1b0 is 32 B = 16 s16 (findBlank cmp r0,#0xf @0x694a0,
  // getCountAll cap @0x695b8); Item_haveItem @0x6979c scans 0..count-1 and
  // returns a bool, never traps. The frozen guard range must cover slot 15.
  assert.deepEqual(COND_SOURCES[5].reads[0].range, [0, 15]);
  assert.equal(ROP3_CAPACITIES.bagSlots, 16);
  assert.equal(ROP3_CAPACITIES.bagSlots, ROP3_ITEM_SLOT_COUNT);
  const g = freshSession();
  g.mapId = 0;
  g.game.itemSlots = [45, 49, 54, 59, 60, 61, 72, 74, 77, 99, 102, 110, 41, 42, 43, 44];
  assert.equal(g.game.itemSlots.length, 16);
  assert.equal(g.evaluateCondition(condNode(5, [200]), 0), false, 'absent on a full bag is FALSE, not a guard throw');
  assert.equal(g.evaluateCondition(condNode(5, [44]), 0), true, 'slot-15-only match is TRUE');
  assert.equal(g.evaluateCondition(condNode(5, [45]), 0), true, 'slot-0 match still TRUE');
});

// ---------- guard C: per-evaluation read-address assertion ----------------

test('rop3 guard C: read-address trace for the four CORRECTED codes (each cites its absolute global)', () => {
  const g = freshSession();
  g.mapId = 42;
  g.game.useDataChar = 1;
  g.game.eventKind = 255;
  g.game.cursorType = 1;
  g.game.useData = [59, -1];
  const trace = g.startCondTrace();
  g.evaluateCondition(condNode(7, [1]), 7);
  g.evaluateCondition(condNode(11, [255]), 7);
  g.evaluateCondition(condNode(12, [59]), 7);
  g.evaluateCondition(condNode(15, [2, 5]), 7);
  g.stopCondTrace();
  assert.equal(trace.length, 4);
  assert.deepEqual(trace[0].reads.map((r) => [r.sym, r.addr]), [['useChar', 0xbcad3]]);
  assert.equal(trace[0].operands[0], 1);
  assert.equal(trace[0].result, true);
  assert.deepEqual(trace[1].reads.map((r) => [r.sym, r.addr]), [['eventKind', 0xbc3e0]]);
  assert.deepEqual(trace[2].reads.map((r) => [r.sym, r.addr]), [['cursorType', '*(0xb2ce0)+0x12'], ['useItemId', 0xbcad0]]);
  assert.deepEqual(trace[3].writes.map((w) => [w.sym, w.addr, w.index, w.value]), [['edgeMap', 0xbc7f8, 2, 5]]);
  assert.equal(trace[3].result, true);
  // gate-failed path records ONLY the cursor read (the conditional _useData read must be absent):
  g.game.cursorType = 0;
  const t2 = g.startCondTrace();
  const r = g.evaluateCondition(condNode(12, [59]), 7);
  g.stopCondTrace();
  assert.equal(r, false);
  assert.deepEqual(t2[0].reads.map((x) => x.sym), ['cursorType']);
});

test('rop3 guard C: assertSources unit — undeclared symbol, elemSize, alwaysTrue, missing non-conditional read', () => {
  const ev = (code, reads, writes = [], guardRejects = []) => ({
    mapId: 't', chunkId: 0, byteOffset: 0, code, operands: [1],
    reads, writes, guardRejects,
  });
  assert.throws(
    () => assertSources(ev(7, [{ sym: 'curMapId', addr: 1, elemSize: 1, signed: false }]), true),
    CondSourceMismatch,
  );
  assert.throws(
    () => assertSources(ev(7, [{ sym: 'useChar', addr: 0xbcad3, elemSize: 2, signed: false }]), true),
    /elemSize|width/,
  );
  assert.throws(() => assertSources(ev(15, [], []), true), /WRITE/);
  assert.throws(() => assertSources(ev(13, [], [{ sym: 'mapObj', addr: '*(0xbe368)', elemSize: 1 }]), false), /alwaysTrue/);
  assert.throws(() => assertSources(ev(7, [], []), true), /never happened/);
  assert.doesNotThrow(() => assertSources(ev(7, [{ sym: 'useChar', addr: 0xbcad3, elemSize: 1, signed: false }]), true));
});

test('rop3 guard C: THE FOUR HISTORICAL MISLABELS, re-pointed at runtime, all throw CondSourceMismatch', () => {
  // 1) code 7 pointed at a ROOM id (the exact RoP2 cond-6 mislabel replay):
  const a = freshSession();
  a.mapId = 0;
  a.src.bindings.useChar = { addr: 0xa2d1f, read: () => 142, write: () => {} };
  assert.throws(() => a.evaluateCondition(condNode(7, [142]), 0), CondSourceMismatch);
  // 2) code 11 pointed at the HERO char (RoP2 vm-rop2 case 10 'heroCharEq'):
  const b = freshSession();
  b.mapId = 0;
  b.game.heroChar = 2;
  b.src.bindings.eventKind = { addr: 0xb2d04, read: () => b.game.heroChar, write: () => {} };
  assert.throws(() => b.evaluateCondition(condNode(11, [2]), 0), CondSourceMismatch);
  // 3) code 12 pointed at a bare CURSOR-TYPE compare (RoP2 vm-rop2 case 11):
  const c = freshSession();
  c.mapId = 0;
  c.game.cursorType = 1;
  c.src.bindings.useItemId = { addr: '*(0xb2ce0)+0x12', read: () => c.game.cursorType, write: () => {} };
  assert.throws(() => c.evaluateCondition(condNode(12, [1]), 0), CondSourceMismatch);
  // 4) code 15 writing an arbitrary _eventManager byte ('frameByteWr'):
  const d = freshSession();
  d.mapId = 0;
  d.src.bindings.edgeMap = { addr: 0xbc42c, read: () => 0, write: () => {} };
  assert.throws(() => d.evaluateCondition(condNode(15, [1, 6]), 0), CondSourceMismatch);
});

// ---------- bounds rule + corpus coverage gate -----------------------------

test('rop3 bounds rule: dispatch accepts exactly 0 <= id < N and NEVER clamps', () => {
  // Five condition chunks, five EMPTY function chunks; chunk 0 is the entry,
  // 4 is the legal max id. The native checkEvent bounds
  // (0x4bcb8: r5 = [Script+0xc]-1 = N; reject N.. / negative) never clamps.
  const mkCond = (id) => ({ id, position: 0, length: 1, hex: '00' }); // funcref 0
  const mkFunc = (id) => ({ id, position: 0, length: 0, hex: '' });     // empty function
  const maps = [{
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: 5, chunks: [0, 1, 2, 3, 4].map(mkCond) },
    functions: { count: 5, chunks: [0, 1, 2, 3, 4].map(mkFunc) },
    strings: { count: 0, entries: [] },
  }];
  const g = new RoP3GameSession({ maps, sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  g.enterMap(0);
  assert.equal(g.mapId, 0);
  assert.equal(g.dispatchEvent(255, 4), true, 'id N-1 IS valid (the last chunk) — no off-by-one');
  g.wait = null; g.funcQueue = []; g.error = null;
  assert.equal(g.dispatchEvent(255, 5), false, 'id N -> silent no-event');
  assert.equal(g.dispatchEvent(255, 55), false, 'far-out id -> silent no-event (never clamped to N-1)');
  assert.equal(g.dispatchEvent(255, -1), false, 'negative -> silent no-event');
  assert.equal(g.error, null, 'bounds rejections must never halt the session');
});

test('rop3 guard E: corpus COVERAGE gate — every live code is exercised and its observed read-set EQUALS the frozen source set', () => {
  const scenario = loadScenario();
  const g = freshSession();
  const trace = g.startCondTrace();
  const nodesTotal = { };
  for (const scene of scenario.byScene.values()) {
    g.mapId = scene.id;
    extendRoP3State(g.game);
    const fc = scene.functions.chunks.length;
    for (const chunk of scene.conditions.chunks) {
      const bytes = hexToBytes(chunk.hex);
      if (bytes.length === 0) continue;
      const flat = flattenCondNodes(parseRoP3ConditionChunk(bytes, fc, { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY, { domains: { itemCount: 174 } }));
      for (const n of flat) {
        if (n.kind !== 'cond') continue;
        nodesTotal[n.code] = (nodesTotal[n.code] ?? 0) + 1;
        g.evaluateCondition(n, chunk.id); // every assertSources runs; throws out of the test on any drift
      }
    }
  }
  g.stopCondTrace();
  const observed = new Map(); // code -> Set(symbols)
  const exercised = new Set();
  for (const line of trace) {
    exercised.add(line.code);
    const set = observed.get(line.code) ?? new Set();
    for (const r of line.reads) set.add(`R:${r.sym}`);
    for (const w of line.writes) set.add(`W:${w.sym}`);
    observed.set(line.code, set);
  }
  for (let code = 0; code <= 18; code += 1) {
    const dead = COND_DEAD_CODES.includes(code);
    const sites = nodesTotal[code] ?? 0;
    assert.equal(sites, COND_FINGERPRINT_BASELINE[code].sites);
    if (sites > 0) {
      assert.ok(exercised.has(code), `live code ${code} with ${sites} sites never exercised — the exact RoP2 shortcut failure mode`);
    }
    const declared = new Set([
      ...COND_SOURCES[code].reads.map((r) => `R:${r.sym}`),
      ...COND_SOURCES[code].writes.map((w) => `W:${w.sym}`),
    ]);
    const got = observed.get(code) ?? new Set();
    for (const sym of got) {
      assert.ok(declared.has(sym), `code ${code} observed ${sym} outside the frozen set`);
    }
    if (dead) assert.equal(got.size, 0, `corpus-dead code ${code} was evaluated`);
  }
});

// ---------- frozen geometry byte-parity (regression guard) ------------------

test('rop3 width-table freeze: the 107 native widths are byte-identical to opcodes.md step 1', () => {
  // A future 'improved solver' must not quietly reintroduce the 17 bad widths.
  const FROZEN = [
    2, 4, 5, 5, 5, 1, 1, 2, 4, 5,
    2, 0, 2, 1, 0, 3, 4, 8, 1, 1,
    1, 0, 1, 2, 1, 0, 1, 1, 0, 3,
    0, 3, 3, 2, 3, 4, 1, 1, 1, 4,
    2, 2, 6, 3, 8, 6, 0, 0, 2, 3,
    3, 0, 3, 2, 2, 3, 2, 2, 0, 1,
    1, 1, 0, 2, 1, 2, 3, 3, 3, 1,
    3, 5, 3, 2, 1, 2, 1, 2, 4, 0,
    8, 1, 5, 8, 1, 2, 8, 5, 4, 7,
    6, 1, 1, 2, 2, 1, 3, 1, 2, 2,
    2, 1, 1, 1, 3, 2, 3,
  ];
  assert.deepEqual(Array.from(FUNCTION_WIDTHS_ROP3), FROZEN);
});
