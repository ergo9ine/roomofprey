// @ts-check
/* GAME-PACK 2 (RoP2) VM interpreter — pack-scoped, reuses the shared engine.
 *
 * `Rop2GameSession extends GameSession`: it keeps every pack-neutral mechanic
 * (the FIFO pump, the tick/wait machine, camera/cursor/focus/animation, the
 * dialogue/popup/select host APIs, map release/entry, the deferred map, the
 * status latch, inventory, the persistent profile) and replaces ONLY the two
 * places RoP2 diverges from RoP1:
 *
 *   1. the condition stream — `evaluateAndQueue` parses with the RoP2 `ff`
 *      func-ref/skip + signed-branch model (`cond.js`) and `evaluateCondition`
 *      implements the reindexed 16 predicate codes (operand widths from the
 *      corrected `CONDITION_WIDTHS_ROP2`);
 *   2. the function stream — `execute` is the 78-opcode `EventMgr_onFunctions
 *      @0x3e9c0` route table. RoP2 renumbered the space, so each op is bound to
 *      its native callee (`dispatch-bodies.txt`); where that callee matches a
 *      RoP1 handler the shared body/behaviour is reused, the divergent ops are
 *      implemented from the RoP2 disasm with the function address cited.
 *
 * The class is honest about phase scope (`.analysis/rop2/PORT_PLAN.md` §5): the
 * opening DRAIN and first-room investigation run faithfully through the VM (the
 * two things this phase proves); the rest of the table is COMPLETE (every one of
 * the 78 opcodes is routed; bytes outside 0..77 take the native default arm —
 * a zero-width one-frame yield, or the `ff xx yy` skip marker) but its
 * per-op wait/visual nuance for text, camera, effect, sprite and minigame ops
 * is refined in the rendering/content phases (P2/P3/P4). The dialogue/popup/
 * select/minigame/gameover waits block on a host response; op21 is NOT one of
 * them (it is a park-and-dispatch of a condition chunk, resumed by `postDrain`,
 * not by the player).
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs. Composes the pure pack-neutral
 * `createEventVmCore()` (`src/platform/event-vm/vm-core.js`) directly.
 */
import { getSwitchChar, getSwitchEvent, getSwitchKeyword, setEdgeMap } from '../../../../platform/classic/state.js';
import { getSwitchSelect, getSwitchSitu, doorIndexMod100, nativeGetSwitch1, nativeGetSwitch2, SELECT_BANK_CAPACITY, SITU_BANK_CAPACITY } from '../../domain/state.js';
import { rop2Change255Alpha } from '../../domain/effect-math.js';
import { toSigned8, toSigned16, bagHasType } from './shared.js';
import { BSS_SWITCH_SITU, BSS_SWITCH_SELECT, BSS_SWITCH_END, BSS_SWITCH_KEYWORD, BSS_SWITCH_CHAR, rop2GameDataByte } from './constants.js';
/** Condition-code handlers for evaluateCondition (code = 254 - byte, 0..15):
 *  module-private dispatch keyed by predicate code; codes outside the
 *  table take the default arm in evaluateCondition (false, never a halt). */
/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond0(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // charSwitchEq(row s8, value s8) — case 0 @0x3f258:
  // `ldrsb r0,[+9]; bl GameData_getSwitchChar @0x3ff28` (getSwitch
  // @0x3fec0 over _switchChar, NO bound) then `ldrsb r3,[+0xa]; cmp`.
  // [round-2 item 6] A row past the 12-row bank reads the next globals
  // (_switchColl, _switchEvent…); a negative row reads the bytes BELOW
  // it (_curMapNum, _useData, _switchEachMapSitu, _switchKeyword…) at
  // the guest's C-division address — never a hard false.
  const row = toSigned8(op[0]);
  const v = row >= 0 && row < 12 ? getSwitchChar(g, row)
    : nativeGetSwitch2(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_CHAR + b), row);
  return v === toSigned8(op[1]);
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond1(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // cursorTypeEq(u8) — case 1 @0x3f290: Token_getByte then
  // `bl Cursor_getCursorType @0x303b0` + byte compare (@0x3f2ac-0x3f2b0).
  // The cursor TYPE byte domain is {0,1,2}; the corpus gate values are
  // exactly the modes the native setters write. The old `frameFieldEq`
  // name (and the item-type aliasing below it compensated for) came from
  // the OFF-BY-ONE `dispatch-conditions-rop2.txt` (`op 2` = case 1).
  // S05-15: reads liveCursorType (0=inspect, 1=item, 2=foot) published by cursor visual.
  return (s.game.liveCursorType ?? g.cursorType) === (op[0] & 0xff);
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond2(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // defaultSwTriple: three s16 event slots, -1 ignored, else bit must be 1
  const a = toSigned16(op[0], op[1]);
  const b = toSigned16(op[2], op[3]);
  const c = toSigned16(op[4], op[5]);
  for (const id of [a, b, c]) {
    // `EventMgr_onCondDefaultSw @0x3b170`, reached from condition 2 at
    // `@0x3f2c0`, fails on zero and accepts nonzero for each non-sentinel id.
    // The byte load at `0x405dc` in `GameData_getSwitchEvent @0x405b8`
    // reads the bank at index `id >> 3`, shifts at `0x405ec`, and masks with 1
    // at `0x405f0`, so native event switches return one bit.
    // `src/platform/classic/state.js` `getSwitchEvent` via `readBit1` also returns one bit.
    // This differs from the separate 2-bit `GameData_getSwitch @0x3fec0` helper.
    if (id !== -1 && getSwitchEvent(g, id) === 0) return false;
  }
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond3(s, ctx) {
  const {op} = ctx;
  // endBit(id u8) — case 3 @0x3f2cc: `ldrb r0,[+9]; bl
  // GameData_getSwitchEnd @0x40208` (`ldrb [_switchEnd, id lsr #3]`,
  // no bound): ids 30/31 are the 4-byte bank's top bits and ids 32..255
  // read the globals after it (round-2 item 6), never a hard false.
  return nativeGetSwitch1(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_END + b), op[0] & 0xff) === 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond4(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // haveItem(u8) — case 4 @0x3f2fc: `ldrb r0,[+9]; b Item_haveItem
  // @0x57178` → Item_isSameTypeItem @0x570e0 `ldrsh slot; cmp r0` — the
  // bag holds the u8 type (Item_insertItem @0x56ee0 `and #0xff`).
  return bagHasType(g, op[0] & 0xff);
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond5(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // keywordSwitchEq(id s8, value s8) — case 5 @0x3f320: `ldrsb
  // r0,[+9]` → GameData_getSwitchKeyword @0x40120 (getSwitch, no bound)
  // `== ldrsb [+0xa]`. ids 0..127 all sit inside the 42-byte bank; a
  // negative id reads below it (_switchProfile…) — never a hard false.
  const id = toSigned8(op[0]);
  const v = id >= 0 ? getSwitchKeyword(g, id)
    : nativeGetSwitch2(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_KEYWORD + b), id);
  return v === toSigned8(op[1]);
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond6(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // useCharEq(u8 actor) — G7 correction (cond6-determination §1):
  // `EventMgr_onConditions @0x3f1c0` case 6 @0x3f360 reads the item-use
  // ACTOR byte `_useData+3 @0xa1613` (`ldrb r4,[r2,#3]; cmp r0,r4` —
  // unsigned byte compare against the operand), NOT any room/map id;
  // the old `0xa2d1f` room-link was a GOT-anchor mislabel. The actor is
  // player-settable via `GameData_setUseChar @0x400c0` (CharSelMenu OK
  // @0x2ffdc, equip @0x5897c, pass @0x6f8f0) and re-mirrors the hero
  // `_iCurPlayerIdx @0x97fa4` at load (initUseData @0x42018) / op16
  // (setHeroChar @0x400e0 tails initUseChar @0x40090).
  return (g.useDataChar ?? 0) === op[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond7(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // selectSwitchEq(id u8) → 1 — case 7 @0x3f394: Token_getByte
  // → GameData_getSwitchSelect @0x406cc (`ldrb [bank, id lsr #3]`, no
  // bound): ids 88..255 read _switchNPC (round-2 item 6).
  const id = op[0] & 0xff;
  if (id < SELECT_BANK_CAPACITY) return getSwitchSelect(g, id) === 1;
  return nativeGetSwitch1(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_SELECT + b), id) === 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond8(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // situSwitchEq(id u8) → 1 — case 8 @0x3f3c8 → getSwitchSitu
  // @0x4073c (no bound): ids 40..255 read _switchShowHero,
  // _switchSelect and _switchNPC (round-2 item 6).
  const id = op[0] & 0xff;
  if (id < SITU_BANK_CAPACITY) return getSwitchSitu(g, id) === 1;
  return nativeGetSwitch1(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_SITU + b), id) === 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond9(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // timerRemain — EventMgr_onConditions case 9 @0x3f218/@0x3f528:
  // TWO independent signed operand bytes, NOT one s16: minutes at
  // _eventManager+9, MODE at +0xa. Timer off (raw limit == 0, the
  // 0x3f234-0x3f250 guard) returns FALSE unconditionally — remaining is
  // never even read, so the old `remaining >= minutes` on a constant 0
  // was both inverted AND missing its off-guard.
  // MODE 0 (the only value in all 50 corpus sites): remain < minutes*60s.
  // MODE != 0 (dead in RoP2, kept for fidelity): remain >= minutes*60s.
  // remainMs is NOT clamped at 0 (native lets it go negative between
  // expiry-detection frames).
  const minutes = toSigned8(op[0]);
  const mode = toSigned8(op[1]);
  const t = g.timer2;
  if (!t || t.limitMs === 0) return false;
  const thresholdMs = minutes * 60000;
  const remainMs = t.limitMs - t.elapsedMs;
  return mode === 0 ? remainMs < thresholdMs : remainMs >= thresholdMs;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond10(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // triggerKindEq(u8) — case 10 @0x3f3fc: Token_getByte then
  // `ldrb r4,[r3]` @0x3f410 with r3 = `_eventManager+0`, the event
  // TRIGGER-KIND byte: sole writer `EventMgr_checkAndDoEvent @0x3f938`
  // (`strb r0,[r2]` @0x3f950 = arg0; observed kinds {0xFF entry, 2 item
  // use}), sole reader this case. The base VM already carries it as
  // `game.triggerType` (dispatchEvent; vm-rop2.js ROP2_TRIGGER_ENTRY =
  // 255 mirrors the @0x3f950 store). Unsigned compare, no operand sign
  // widening. The old `heroCharEq` name came from the OFF-BY-ONE
  // dispatch dump (its `op 10` line is case 9's `GameFrame_Get`).
  return g.triggerType === op[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond11(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // useItemEq(u8) — case 11 @0x3f428:
  // `bl Cursor_getCursorType @0x303b0; lsl #0x18; cmp r0,#0x1000000`
  // (@0x3f444) gates "an item cursor is armed" (type byte == 1), and the
  // `beq 0x3f570` arm compares `(u8)operand` against `(s16)_useData+0`
  // (`ldrb r0,[r5,#9]; ldrsh r3,[r3]; cmp r0,r3`) — "the player is using
  // item N". Corpus: 297 sites / 62 scenes / operands 0..136 = the item
  // catalogue, not a 3-value cursor enum. The old port aliased
  // cursorType := useData[0] (and case 11 dropped the armed gate); both
  // are removed here — the gate reads the TYPE byte domain {0,1,2}, the
  // compare reads `useData[0]`. S05-15: reads liveCursorType (0=inspect, 1=item, 2=foot).
  if ((s.game.liveCursorType ?? g.cursorType) !== 1) return false;
  return (g.useData[0] & 0xff) === op[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond12(s, ctx) {
  const {op, chunkId} = ctx;
  // setFgiRgbType — case 12 @0x3f454: Token_get(2) then
  // `Map_setFgiRgbType(0,(s8)op0,(s8)op1)` @0x3f478 and `mov r0,#1`:
  // a pure side-effect setter, ALWAYS true (renamed from the misleading
  // `fgiRgbTypeEq`; behaviour was already right). [map+0x25] = the s8
  // byte, [map+0x26] = DM_change255Alpha(s8) (@0x5dcdc/@0x5dce4).
  s.fgiRgb = { blend: op[0] & 0xff, alpha: rop2Change255Alpha(op[1]) };
  s.effects.push({ type: 'fgi', mapId: s.mapId, chunkId, r: op[0], g: op[1] });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond13(s, ctx) {
  const {op, chunkId} = ctx;
  const g = s.game;
  // setEdgeMap — EventMgr_onConditions case 13 @0x3f484:
  // Token_get(2); strb r3,[r5,#0x36c] — `_eventManager[0x36c + slot] =
  // eventId` with slot = s8(op[0]) the NATIVE DIRECTION CODE used
  // DIRECTLY (0=UP, 1=DOWN, 2=LEFT, 3=RIGHT; NO ±1 shift — the old
  // `slot-1` store filed the corpus's universal (1,1) declaration under
  // the TOP band). The VM table is edge-keyed edgeMap[edge-1] ↔ native
  // 0x36c+dir, so the store is edgeMap[slot] and the world test calls
  // edgeEventFor/moveEdge with edge = dir+1 (UP=1, DOWN=2, LEFT=3,
  // RIGHT=4). Read by `canMoveMap @0x398e8` (s8 > 0 gate), consumed by
  // `onMsgMoveEdge @0x3f994` (checkAndDoEvent(255, byte@0x36c+dir)).
  // [round-2 item 6] The store is `add r5,r5,s8 slot; strb [r5,#0x36c]`
  // (@0x3f4a8/@0x3f4ac) with NO bound: slots outside 0..3 write the
  // event struct byte 0x36c + slot. The op18 map draw-effect latch the
  // port keeps lives in that window — [+0x3b1] on (slot 69), [+0x3b2]
  // s16 param (slots 70/71), [+0x3b4] s8 kind (slot 72); the other
  // bytes (the +0x370 banner counter included) are interpreter cells
  // the port does not hold as bytes and are journalled only.
  const slot = toSigned8(op[0]);
  const eventId = op[1] & 0xff;
  let written = true;
  if (slot >= 0 && slot <= 3) setEdgeMap(g, slot, eventId);
  else if (slot >= 69 && slot <= 72) s._writeDrawEffectByte(0x36c + slot, eventId);
  else written = false;
  s.effects.push({ type: 'edgeMap', mapId: s.mapId, chunkId, slot, eventId, ...(written ? {} : { unmodelled: 0x36c + slot }) });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond14(s, ctx) {
  const {op, node, chunkId} = ctx;
  // doorWH — @0x3f4b4: 3 INDEPENDENT signed bytes
  // (`Token_get(3)` into +9..+0xb), NOT an s16 + u8:
  //   op[0] = door index, s8, effective %100 with C-truncation (@0x3f4e4
  //   magic); op[1] = W → record +0x16; op[2] = H → record +0x18
  //   (`Objects_setDoorWH @0x6d3a4` — store order is H-then-W, the
  //   ARGUMENT order is (idx, W, H); the old port read w=op[2] and never
  //   set h, so every door hotspot was missing (zero-h doors can never
  //   pass Cursor_checkCollision). Always returns true (pure setter).
  //   W/H widen SIGNED here (unlike cond 15's unsigned zone w/h).
  const index = doorIndexMod100(toSigned8(op[0]));
  const w = toSigned8(op[1]);
  const h = toSigned8(op[2]);
  if (index >= 0) {
    const door = s.doorSlot(index, { chunkId, offset: node.offset, opcode: 14 });
    door.w = w;
    door.h = h;
  }
  s.effects.push({ type: 'doorWH', mapId: s.mapId, chunkId, index, w, h });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond15(s, ctx) {
  const {op, chunkId} = ctx;
  const g = s.game;
  // event zone — EventMgr_setEventZone @0x3b398: x i16LE(op0,1),
  // y i16LE(op2,3), and w/h widen UNSIGNED (`cmp r2,#0 / addlt r2,r2,#0x100`
  // @0x3b3f0 → 0..255), eventId reads SIGNED (ldrsb @0x3b41c). The old
  // port signed w/h and unsigned the id — inverted vs the native.
  const zoneIdx = g.zones.length;
  const show = s.objShow.get(`4:${zoneIdx}`);
  g.zones.push({
    x: toSigned16(op[0], op[1]), y: toSigned16(op[2], op[3]),
    w: op[4] & 0xff, h: op[5] & 0xff, eventId: toSigned8(op[6]),
    enabled: show !== undefined ? show === 1 : true,
  });
  s.effects.push({ type: 'zone', mapId: s.mapId, chunkId, eventId: toSigned8(op[6]) });
  return true;
}

export const COND_HANDLERS = [
  rop2Cond0,
  rop2Cond1,
  rop2Cond2,
  rop2Cond3,
  rop2Cond4,
  rop2Cond5,
  rop2Cond6,
  rop2Cond7,
  rop2Cond8,
  rop2Cond9,
  rop2Cond10,
  rop2Cond11,
  rop2Cond12,
  rop2Cond13,
  rop2Cond14,
  rop2Cond15,
];
