// @ts-check
/** GAME-PACK 3 (RoP3) FROZEN condition-operand SOURCE TABLE (guard part A).
 *
 * Data only — no logic. One entry per condition code 0..18, filled verbatim
 * from `.analysis/rop3/spec-port/conditions.md` steps 4..22: the absolute
 * guest address each predicate actually reads (and the address each
 * side-effect pseudo-condition writes), with element size / signedness /
 * index range, so the runtime probe (`cond-probe.js`) can assert every
 * evaluation against it. This table exists because the project shipped the
 * same mislabel class twice (RoP2 cond-6 "roomId" → item-use ACTOR; RoP3 RE
 * pass found code 7 "curMap", code 11 "hero", code 12 "globalWord", code 15
 * "frameByteWr" all WRONG). The static GOT-anchor label is not proof; the
 * frozen address + the runtime read trace are.
 *
 * `conditional:true` reads are documented early-return gates (a declared read
 * that the native legitimately skips on some paths, e.g. code 12's _useData
 * read when the cursor-type gate fails, code 10's remaining-time read when
 * the timer limit is 0, and every port-guard-rejected out-of-range index).
 * Everything else MUST be observed on every evaluation that returns a value,
 * or `assertSources` throws `CondSourceMismatch`.
 */

/* Native dispatch evidence, frozen so a re-dump that regresses the PC+8
 *  table base fails loudly (conditions.md "Jump-table anchor test").
 *  EventMgr_onConditions @0x4b54c: `cmp r0,#0x12` @0x4b55c +
 *  `addls pc,pc,r0,lsl #2` @0x4b560 → table at 0x4B568 (19 words);
 *  0x4b564 is the out-of-range default (return FALSE). */
export const COND_JUMP_TABLE_BASE = 0x4b568;
export const COND_JUMP_TABLE = Object.freeze([
  0x4b5e4, 0x4b61c, 0x4b64c, 0x4b65c, 0x4b694, 0x4b6c4, 0x4b6ec, 0x4b72c,
  0x4b760, 0x4b7a0, 0x4b7d4, 0x4b870, 0x4b5b4, 0x4b89c, 0x4b8ec, 0x4b920,
  0x4b950, 0x4b9a4, 0x4b9b4,
]);

/** Native bank/record capacities (conditions.md "switch banks" + object
 *  records): the hard bounds `assertSources` check indexed accesses against. */
export const ROP3_CAPACITIES = Object.freeze({
  switchChar: 16,      // _switchChar @0xb2d10, 4 B, 2-bit MSB-first (setter guards row <= 0xb)
  switchKeyword: 212,  // _switchKeyword @0xb2d4c, 53 B, 2-bit MSB-first
  switchSelect: 284,   // _switchSelect @0xb2fa0, 71 B, 2-bit MSB-first
  switchSitu: 64,      // _switchSitu @0xb2f8c, 8 B, 1-bit LSB-first
  switchEnd: 32,       // _switchEnd @0xb2f28, 4 B, 1-bit LSB-first (setter guards id <= 0x1d)
  switchEvent: 752,    // _switchEvent @0xb2f2c, 94 B, 1-bit LSB-first (setter guards id <= 0x2ed)
  switchMission: 24,   // _switchMission 3 B (kg_h +0x12..0x14)
  profile: 104,        // _switchProfile 26 B (kg_h +0x19..0x32), 2-bit rows
  passChar: 16,        // _switchPassCharIdx 4 B (dg_u +0x2A..0x2D), 2-bit rows
  charHp: 5,           // _iCharHp @0xbcad4, 5 bytes, clamped [0,50] by op98
  bagSlots: 16,        // _bag @0xbe1b0, 32 B = 16 s16 item ids (findBlank cmp r0,#0xf @0x694a0)
  edgeMap: 4,          // _eventManager+0x418..0x41b (0xbc7f8), init 0xFF
  doorRecs: 10,        // _cDoorObj @0xbead4, 280 B / 0x1c
  zoneRecs: 22,        // _cEvtZone @0xbebf0, 616 B / 0x1c
  parRecs: 5,          // _cParObj @0xbea70, 100 B / 0x14
  endings: 30,         // d/DI_05 rows; setSwitchEndOn guard id <= 0x1d
});

/**
 * The 19 frozen entries. `operandDomain` is the parse-time domain guard
 * (guard part D): per operand slot a pure-data predicate descriptor —
 *  {kind:'u8range',max}            — u8(op) in [0,max]
 *  {kind:'u8lt',value}             — u8(op) < value
 *  {kind:'s8le',value}             — s8(op) <= value
 *  {kind:'s8range',min,max}        — min <= s8(op) <= max
 *  {kind:'enum',values}            — u8(op) in values
 *  {kind:'doorIdx'}                — s8(op) reduced by C-truncating %100 in 0..9
 *  {kind:'itemCatalog'}            — u8(op) < ctx.itemCount (host-supplied; skipped without it)
 *  {kind:'poCatalog'}              — u8(op) < ctx.poCount  (host-supplied; skipped without it)
 * null = unconstrained slot.
 */
export const COND_SOURCES = Object.freeze([
  Object.freeze({ // 0 — charSwitchEq (conditions.md step 4; @0x4b5e4)
    code: 0, name: 'charSwitchEq', width: 2, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'switchChar', addr: 0xb2d10, elemSize: 1, signed: false, indexed: true, range: [0, 15], conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([null, null]),
  }),
  Object.freeze({ // 1 — cursorTypeEq (step 5; @0x4b61c)
    code: 1, name: 'cursorTypeEq', width: 1, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'cursorType', addr: '*(0xb2ce0)+0x12', elemSize: 1, signed: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([null]),
  }),
  Object.freeze({ // 2 — defaultSwTriple (step 6; @0x4b64c -> EventMgr_onCondDefaultSw @0x45c80)
    code: 2, name: 'defaultSwTriple', width: 6, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'switchEvent', addr: 0xb2f2c, elemSize: 1, signed: false, indexed: true, range: [0, 751], conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([null, null, null, null, null, null]),
  }),
  Object.freeze({ // 3 — endBit (step 7; @0x4b65c)
    code: 3, name: 'endBit', width: 1, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'switchEnd', addr: 0xb2f28, elemSize: 1, signed: false, indexed: true, range: [0, 31], conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([Object.freeze({ kind: 's8le', value: 29 })]),
  }),
  Object.freeze({ // 4 — charHp (step 8; @0x4b694 -> GameData_checkCharHp @0x4c598) NEW
    code: 4, name: 'charHp', width: 3, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'charHp', addr: 0xbcad4, elemSize: 1, signed: false, indexed: true, range: [0, 4], conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([
      Object.freeze({ kind: 'u8range', max: 4 }), null,
      Object.freeze({ kind: 'enum', values: [0, 1] }),
    ]),
  }),
  Object.freeze({ // 5 — haveItem (step 9; @0x4b6c4 -> Item_haveItem @0x6979c). Operand UNSIGNED.
    code: 5, name: 'haveItem', width: 1, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'bag', addr: 0xbe1b0, elemSize: 2, signed: true, indexed: true, range: [0, 15], conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([Object.freeze({ kind: 'itemCatalog' })]),
  }),
  Object.freeze({ // 6 — keywordSwitchEq (step 10; @0x4b6ec -> getSwitchKeyword GOT 0xa7228 -> 0xb2d4c)
    code: 6, name: 'keywordSwitchEq', width: 2, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'switchKeyword', addr: 0xb2d4c, elemSize: 1, signed: false, indexed: true, range: [0, 211], conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([null, null]),
  }),
  Object.freeze({ // 7 — useCharEq (step 11; @0x4b72c `ldrb r3,[r3,#3]` on GOT 0xa7284 -> _useData).
    // RELABEL from the fact sheet's WRONG "curMap1": reads the item-use ACTOR
    // character byte _useData+3 @0xbcad3, exactly RoP2's corrected cond 6.
    code: 7, name: 'useCharEq', width: 1, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'useChar', addr: 0xbcad3, elemSize: 1, signed: false }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([Object.freeze({ kind: 'u8range', max: 11 })]),
  }),
  Object.freeze({ // 8 — selectSwitchEq (step 12; @0x4b760). CHANGED vs RoP2: index = (op1 + (op0<<2)) & 0xff.
    code: 8, name: 'selectSwitchEq', width: 2, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'switchSelect', addr: 0xb2fa0, elemSize: 1, signed: false, indexed: true, range: [0, 283] }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([null, Object.freeze({ kind: 'u8lt', value: 4 })]),
  }),
  Object.freeze({ // 9 — situSwitchEq (step 13; @0x4b7a0)
    code: 9, name: 'situSwitchEq', width: 1, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'switchSitu', addr: 0xb2f8c, elemSize: 1, signed: false, indexed: true, range: [0, 63], conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([Object.freeze({ kind: 'u8lt', value: 64 })]),
  }),
  Object.freeze({ // 10 — timerRemain (step 14; @0x4b7d4). CHANGED: *1000 (SECONDS) and a
    // frame+0x58 selector between the chapter timer (limit frame+0x10) and the R-timer (+0x30).
    code: 10, name: 'timerRemain', width: 2, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'rTimerOn', addr: 'frame+0x58', elemSize: 1, signed: false }),
      Object.freeze({ sym: 'timerLimit', addr: 'frame+0x10', elemSize: 8, signed: true, conditional: true }),
      Object.freeze({ sym: 'rTimerLimit', addr: 'frame+0x30', elemSize: 8, signed: true, conditional: true }),
      Object.freeze({ sym: 'timerRemaining', addr: 'frame+0x10', elemSize: 8, signed: true, conditional: true }),
      Object.freeze({ sym: 'rTimerRemaining', addr: 'frame+0x30', elemSize: 8, signed: true, conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([null, null]),
  }),
  Object.freeze({ // 11 — eventKindEq (step 15; @0x4b870 `ldrb r2,[r3]` on _eventManager @0xbc3e0).
    // RELABEL from the fact sheet's WRONG "hero1": the event TRIGGER-KIND byte,
    // sole writer EventMgr_checkAndDoEvent @0x4be10 (0xFF generic / 2 OK-key).
    code: 11, name: 'eventKindEq', width: 1, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'eventKind', addr: 0xbc3e0, elemSize: 1, signed: false }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([null]),
  }),
  Object.freeze({ // 12 — useItemIdEq (step 16; @0x4b5b4 + tail @0x4ba3c). RELABEL from the fact
    // sheet's WRONG "globalWord1": cursorType == 1 AND _useData+0 s16 item id == operand.
    code: 12, name: 'useItemIdEq', width: 1, alwaysTrue: false,
    reads: Object.freeze([
      Object.freeze({ sym: 'cursorType', addr: '*(0xb2ce0)+0x12', elemSize: 1, signed: true }),
      Object.freeze({ sym: 'useItemId', addr: 0xbcad0, elemSize: 2, signed: true, conditional: true }),
    ]),
    writes: Object.freeze([]),
    operandDomain: Object.freeze([Object.freeze({ kind: 'itemCatalog' })]),
  }),
  Object.freeze({ // 13 — setBgiType (step 17; @0x4b89c -> Map_setBgiType @0x73704) NEW, side effect.
    code: 13, name: 'setBgiType', width: 6, alwaysTrue: true,
    reads: Object.freeze([]),
    writes: Object.freeze([
      Object.freeze({ sym: 'mapObj', addr: '*(0xbe368)', elemSize: 1 }),
    ]),
    operandDomain: Object.freeze([null, Object.freeze({ kind: 'enum', values: [0, 1, 3, 4] }), null, null, null, null]),
  }),
  Object.freeze({ // 14 — setFgiRgbType (step 18; @0x4b8ec -> Map_setFgiRgbType @0x74134). REWRITE vs
    // RoP2 (4 independent signed bytes, last through *255/100 alpha). ZERO corpus sites.
    code: 14, name: 'setFgiRgbType', width: 4, alwaysTrue: true,
    reads: Object.freeze([]),
    writes: Object.freeze([
      Object.freeze({ sym: 'mapObj', addr: '*(0xbe368)', elemSize: 1 }),
    ]),
    operandDomain: Object.freeze([null, null, null, null]),
  }),
  Object.freeze({ // 15 — setEdgeMap (step 19; @0x4b920). RELABEL from the fact sheet's WRONG
    // "frameByteWr2": _eventManager[0x418 + s8 slot] = u8 eventId (the 4-direction edge map,
    // consumed by EventMgr_canMoveMap @0x41bc0 / EventMgr_onMsgMoveEdge @0x4be64). Always true.
    code: 15, name: 'setEdgeMap', width: 2, alwaysTrue: true,
    reads: Object.freeze([]),
    writes: Object.freeze([
      Object.freeze({ sym: 'edgeMap', addr: 0xbc7f8, elemSize: 1, signed: false, indexed: true, range: [0, 3] }),
    ]),
    operandDomain: Object.freeze([Object.freeze({ kind: 's8range', min: 0, max: 3 }), null]),
  }),
  Object.freeze({ // 16 — doorWH (step 20; @0x4b950 -> Objects_setDoorWH @0x83784). W/H UNSIGNED
    // (RoP2 read them signed). Always true.
    code: 16, name: 'doorWH', width: 3, alwaysTrue: true,
    reads: Object.freeze([]),
    writes: Object.freeze([
      Object.freeze({ sym: 'doorRec', addr: 0xbead4, elemSize: 2, indexed: true, range: [0, 9] }),
    ]),
    operandDomain: Object.freeze([Object.freeze({ kind: 'doorIdx' }), null, null]),
  }),
  Object.freeze({ // 17 — makeEventZone (step 21; @0x4b9a4 -> EventMgr_setEventZone @0x46048).
    // x/y s16 LE, w/h unsigned-widened, eventId SIGNED. Byte-identical RoP2 cond 15. Always true.
    code: 17, name: 'makeEventZone', width: 7, alwaysTrue: true,
    reads: Object.freeze([]),
    writes: Object.freeze([
      Object.freeze({ sym: 'zoneRec', addr: 0xbebf0, elemSize: 1, indexed: true, range: [0, 21] }),
    ]),
    operandDomain: Object.freeze([null, null, null, null,
      Object.freeze({ kind: 'u8range', max: 255 }), Object.freeze({ kind: 'u8range', max: 255 }), null]),
  }),
  Object.freeze({ // 18 — makeParObj (step 22; @0x4b9b4 -> Objects_makeParObj @0x840c8) NEW. Always true.
    code: 18, name: 'makeParObj', width: 6, alwaysTrue: true,
    reads: Object.freeze([]),
    writes: Object.freeze([
      Object.freeze({ sym: 'parRec', addr: 0xbea70, elemSize: 1, indexed: true, range: [0, 4] }),
    ]),
    operandDomain: Object.freeze([
      Object.freeze({ kind: 'poCatalog' }), Object.freeze({ kind: 'poCatalog' }), null, null, null, null,
    ]),
  }),
]);

/**
 * GUARD part D baseline — the per-code operand DOMAIN FINGERPRINT over all
 * 2923 corpus condition chunks (conditions.md step 27 "Exact values" line,
 * independently re-measured by the wave-2 walk: every tuple reproduced,
 * including the c18 entry the spec left open as "65/?": 65 sites / 39
 * distinct operand tuples). A handful of small distinct values means a
 * character or kind index; a dense spread means a map or item id — the
 * single cheapest test that would have caught RoP2's cond-6 in one run
 * (42 sites / 5 distinct values in 0..7 is NOT a 564-entry map-id space).
 * Any code whose (sites, distinctTuples) drifts from this baseline fails.
 * `key` = per-slot u8 {min,max,distinct} of the operand slot(s) that carry
 * the identity the label claims (the mislabel canary fields).
 */
export const COND_FINGERPRINT_BASELINE = Object.freeze({
  0: Object.freeze({ sites: 0, distinctTuples: 0, dead: true }),
  1: Object.freeze({ sites: 1448, distinctTuples: 1, key: Object.freeze({ slot: 0, min: 1, max: 1, distinct: 1 }), note: 'cursor gate: operand ALWAYS 1' }),
  2: Object.freeze({ sites: 1550, distinctTuples: 746 }),
  3: Object.freeze({ sites: 2, distinctTuples: 2, key: Object.freeze({ slot: 0, min: 26, max: 27, distinct: 2 }), note: 'ending ids 26/27, both <= 0x1d' }),
  4: Object.freeze({ sites: 8, distinctTuples: 4, key: Object.freeze({ slot: 0, min: 0, max: 4, distinct: 3 }), note: 'charIdx in 0..4 => _iCharHp space, (0,1,0)x5 = "char0 is dead"' }),
  5: Object.freeze({ sites: 28, distinctTuples: 12, key: Object.freeze({ slot: 0, min: 45, max: 110, distinct: 12 }), note: 'item ids 45,49,54,59,60,61,72,74,77,99,102,110' }),
  6: Object.freeze({ sites: 0, distinctTuples: 0, dead: true }),
  7: Object.freeze({ sites: 42, distinctTuples: 5, key: Object.freeze({ slot: 0, min: 0, max: 7, distinct: 5 }), note: 'CORRECTED (was "curMap"): {0,1,3,5,7} is a 5-value character space over 8 chars, impossible for 564 map ids' }),
  8: Object.freeze({ sites: 146, distinctTuples: 133, key: Object.freeze({ slot: 1, min: 0, max: 2, distinct: 3 }), note: 'choice slot 0..2 => 4-slot-per-question (group<<2)+choice' }),
  9: Object.freeze({ sites: 22, distinctTuples: 20, key: Object.freeze({ slot: 0, min: 0, max: 48, distinct: 20 }) }),
  10: Object.freeze({ sites: 2, distinctTuples: 1, key: Object.freeze({ slot: 0, min: 44, max: 44, distinct: 1 }), note: '(44,1) x2 = "at least 44 SECONDS left" — not minutes' }),
  11: Object.freeze({ sites: 0, distinctTuples: 0, dead: true, note: 'CORRECTED (was "hero"): dead content-side, still modelled' }),
  12: Object.freeze({ sites: 634, distinctTuples: 130, key: Object.freeze({ slot: 0, min: 0, max: 173, distinct: 130 }), note: 'CORRECTED (was "globalWord"): values live in the SAME item-id space as code 5 (max 173 = the 174-row item catalog)' }),
  13: Object.freeze({ sites: 13, distinctTuples: 5, key: Object.freeze({ slot: 1, min: 0, max: 4, distinct: 4 }), note: 'scroll modes {0,1,3,4}, idx {0,1,2}' }),
  14: Object.freeze({ sites: 0, distinctTuples: 0, dead: true }),
  15: Object.freeze({ sites: 210, distinctTuples: 5, key: Object.freeze({ slot: 0, min: 1, max: 3, distinct: 3 }), note: 'CORRECTED (was "frameByteWr"): edge slots {1,2,3} only — UP never declared; eventId 1..6' }),
  16: Object.freeze({ sites: 344, distinctTuples: 56, key: Object.freeze({ slot: 0, min: 0, max: 6, distinct: 7 }), note: 'door idx 0..6 (< 10 records), plus (0,0,0) clears' }),
  17: Object.freeze({ sites: 1383, distinctTuples: 468, key: Object.freeze({ slot: 6, min: 0, max: 31, distinct: 28 }) }),
  18: Object.freeze({ sites: 65, distinctTuples: 39, key: Object.freeze({ slot: 0, min: 0, max: 13, distinct: 13 }), note: 'distinctTuples=39 resolves the spec\'s "65/?"' }),
});

/** Corpus site counts with ZERO occurrences (conditions.md step 27:
 *  codes 0, 6, 11, 14 are dead in RoP3 content — exempt from the trace
 *  COVERAGE half of the gate, never from the SOURCE half). */
export const COND_DEAD_CODES = Object.freeze([0, 6, 11, 14]);
