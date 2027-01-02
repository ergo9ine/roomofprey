// @ts-check
/** Pack 2 VM shared leaf helpers. */
import { createPack2NativeRandom } from '../../domain/native-random.js';
import { RUN_SAVE_NOT_PERSISTED } from '../../domain/saves.js';
import { ROP2_ITEM_SLOT_COUNT } from '../../domain/state.js';

/** @param {any} v @returns {any} */
export const toSigned8 = /** @param {any} v @returns {any} */ (v) => (v > 127 ? v - 256 : v);
/** @param {any} lo @param {any} hi @returns {any} */
export const toSigned16 = /** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => {
  const u = (lo & 0xff) | ((hi & 0xff) << 8);
  return u > 32767 ? u - 65536 : u;
};
/**
 * __aeabi_idiv: signed truncation-toward-zero. A zero divisor returns 0 by
 * PORT CONVENTION — no corpus site divides by zero (op54 n ∈ {2,5,10,20},
 * op57 b ∈ {5,10,20,30}, op59 d ∈ {1,2,5,10,20,30,50}, scanned), so the
 * native zero-divisor result is unobserved; and the frozen packs23-opcodes
 * census drives every opcode with ZERO-FILLED operands and forbids any throw
 * outside the `unsupported function opcode` halt. All three use sites are
 * counter-bounded, so step 0 always terminates.
 */
/** @param {any} a @param {any} b @returns {any} */
export function nativeIdiv(a, b) {
  if (b === 0) return 0;
  return Math.trunc(a / b);
}
/* UM_ByteToInt32(ptr, 1) @0x75da0: u8[1] | u8[2]<<8 | u8[3]<<16 | s8[4]<<24. */
/** @param {any} operands @returns {any} */
export function operandWord32(operands) {
  return (operands[1] | (operands[2] << 8) | (operands[3] << 16) | (toSigned8(operands[4]) << 24)) >>> 0;
}

/* TRIGGER_ENTRY: the native -1 printDir byte (@0x3f950 `strb r0,[r2]` = 0xFF). */
export const ROP2_TRIGGER_ENTRY = 255;

/* D8 (`.analysis/rop2/save-seam-faithful.md`): the 32 transient containers the
 *  508-byte native record persists NONE of (`RUN_SAVE_NOT_PERSISTED`, cited
 *  field-by-field to `GameData_SaveGame @0x41750`). A checkpoint must not bake
 *  them (a mid-shake save would resume mid-shake); the loader frame + entry
 *  chunk REBUILD them from the restored banks, exactly like
 *  `GameFrame_changeLoadRes @0x44c2c` + `Map_loadMap @0x60fe4/0x61050`.
 *  `npcSwitches` is on that list too: what persists natively is the RAW
 *  `_switchNPC` bank (`memcpy record+0x90,0xfb @0x418b4`), so the envelope
 *  carries `npcBytes` — and since round 2 that raw bank IS the live store
 *  (the entry replay `_applyLoaderReplays` reads it the way
 *  `GameData_setNpcObjectIdx @0x41d30` does; the container stays empty). */
export const RUN_SAVE_TRANSIENT_FIELDS = new Set(RUN_SAVE_NOT_PERSISTED.map(/** @param {any} e @returns {any} */ (e) => e.field));

/* DGI-001: the default generator is the native UM_Random ring
 *  (./native-random.js: 31-word .data table @0x8d4e4, `*front+=*rear`,
 *  out `sum>>>1`, UM_Rand range mapping — inclusive both bounds), so
 *  switch-50 answers, camera shake, mosaic and the Timing/Balance draws
 *  come out in native order; the host may still inject its own via
 *  `new Rop2GameSession({rng})`. */
export function defaultRop2Rng() {
  return createPack2NativeRandom();
}

/* MiniGame_Ana_CreateNumber @0x64b34 (persisted store, event bit 50 tail). */
/** @param {any} rand @returns {any} */
export function generateAnaAnswerRoP2(rand) {
  const b0 = rand(0, 1);
  const b1 = b0 === 1 ? rand(0, 2) : rand(1, 9);
  return [b0, b1, rand(0, 5), rand(0, 9)];
}

/* MiniGame_Digi_CreateNumber @0x64ca4 -> MiniGame_CreateRanNum @0x64bb8:
 *  three rand(1,9) digits, each RE-ROLLED while it equals any earlier digit
 *  (a rejection sampler, not a pool splice). */
/** @param {any} rand @returns {any} */
export function generateDigiAnswerRoP2(rand) {
  /** @type {any[]} */ const digits = [];
  for (let i = 0; i < 3; i += 1) {
    let d = rand(1, 9);
    while (digits.includes(d)) d = rand(1, 9);
    digits.push(d);
  }
  return digits;
}

/*
 * `EventMgr_setTextScript @0x3e3fc` case table (0x25-based jump @0x3e428):
 * which operand byte carries the text id per opcode, the native box mode
 * (`EventMgr_setTextBox @0x3c5a4` r1), the NAME byte slot stored at
 * `_eventManager+0xac` (255 = no name box, @0x3ca04), op39's FACE WORD
 * (op[0]: face = s8%10, name id = the byte, motion = op[1] —
 * `EventMgr_setTextBoxWithFace @0x3e0a8` args from @0x3e520-0x3e584), and the
 * SCROLL byte slot (`+0x78`/`+0x74`, @0x3e4c8/@0x3e5ac). `+5` marks op42
 * whose mode is `s8(operands[0]) + 5` (@0x3e590-0x3e5a4). `closeupSlot`
 * marks op38 whose op[0] is the close-up image id (`ldrb r0,[r4,#0xe]
 * @0x3e4f4` + `mov r1,#1 @0x3e4f0` → loadImage names `ic/IMG_CU_%02d`
 * into em+0x374).
 */
/** @type {any} */
export const TEXT_PREP_ROP2 = Object.freeze({
  37: { idSlot: 0, boxMode: 2, scrollSlot: 1 }, // +0x78 = s8(op[1]) @0x3e4d8
  38: { idSlot: 2, boxMode: 0, nameSlot: 1, closeupSlot: 0 }, // +0xac = u8(op[1]) @0x3e504
  39: { idSlot: 2, boxMode: 0, faceWord: 0, motionSlot: 1 }, // @0x3e520 (face = s8(op0)%10)
  41: { idSlot: 0, boxMode: 2, scrollSlot: 1 },
  42: { idSlot: 1, boxMode: '+5', scrollSlot: 2 }, // +0x78 = s8(op[2]) @0x3e5b4
  43: { idSlot: 1, boxMode: 0, nameSlot: 0 }, // +0xac = u8(op[0]) @0x3e5d8
  44: { idSlot: 0, boxMode: 4 },
  45: { idSlot: 0, boxMode: 1 },
});

/*
 * RoP2 item convention (pack-scoped; RoP1's `packed % 100` rule does NOT
 * apply): `EventMgr_onFunctions op32 @0x3f040` loads the token as s8 and
 * calls `Item_insertItem @0x56eb4` (u8 type stored verbatim);
 * `EventMgr_increaseItem @0x3afec` guards `cmp #0xc7` (packed > 199 ignored)
 * and inserts the s8 type; `EventMgr_removeItem @0x3afd8` guards the same
 * and removes every slot of that s8 type. The corpus really uses types
 * outside RoP1's 0..99 (op31 inserts 104 at 89/F12, 26/27/44/49 elsewhere)
 * — they double as cursor-type codes once equipped (Cursor_setItemCursor).
 *
 * [round-2 item 8] The bag holds the UNSIGNED type, as the guest's RAM does:
 * `Item_insertItem @0x56eb4` stores `and r4,r4,#0xff` with `strh`
 * (@0x56ee0/@0x56eec), `Item_isSameTypeItem @0x570e0` reads the slot back
 * with `ldrsh` (0..255) and `Item_removeItemIndex @0x57110` masks its
 * argument to u8 (@0x57118 `and r6,r6,#0xff0000`). Types 128..199 (카드키,
 * 사원용 카드키, the three collection keys, the four 리더기) are +128..+199
 * slots, never the s8 negatives the old port kept (which every `type >= 0`
 * reader — the ItemMenu grid, the catalog lookups — took for an empty slot).
 * `& 0xff` on the read side keeps a legacy s8 bank equivalent.
 */
/** @param {any} g @param {any} packedU8 @returns {any} */
export function insertItemRoP2(g, packedU8) {
  const type = packedU8 & 0xff;
  if (g.itemSlots.length >= ROP2_ITEM_SLOT_COUNT) return false;
  g.itemSlots.push(type);
  return true;
}

/** @param {any} g @returns {any} */
export function ensurePendingBagPickups(g) {
  if (!Array.isArray(g.pendingBagPickups)) g.pendingBagPickups = [];
  return g.pendingBagPickups;
}

/** @param {any} id @returns {any} */
export const isRoP2TimeResetItem = /** @param {any} id @returns {any} */ (id) => Number.isInteger(id) && (id & 0xff) >= 16 && (id & 0xff) <= 51;
/** @param {any} g @param {any} itemId @returns {any} */
export const hasPendingBagItem = /** @param {any} g @param {any} itemId @returns {any} */ (g, itemId) => Array.isArray(g?.pendingBagPickups)
  && g.pendingBagPickups.some(/** @param {any} e @returns {any} */ (e) => Number.isInteger(e?.itemId) && (e.itemId & 0xff) === (itemId & 0xff));

/** @param {any} g @param {any} packedU8 @returns {any} */
export function removeItemRoP2(g, packedU8) {
  const type = packedU8 & 0xff;
  const before = g.itemSlots.length;
  g.itemSlots = g.itemSlots.filter(/** @param {any} slot @returns {any} */ (slot) => (slot & 0xff) !== type);
  return g.itemSlots.length !== before;
}

/* `Item_haveItem @0x57178` over the u8 bag. */
/** @param {any} g @param {any} typeU8 @returns {any} */
export function bagHasType(g, typeU8) {
  return (g.itemSlots ?? []).some(/** @param {any} slot @returns {any} */ (slot) => Number.isInteger(slot) && (slot & 0xff) === typeU8);
}

/* The loaded map's back image index: `Map_getMapBackImgIdx
 *  @0x5d2a0` = s8 [map+4], which `Map_loadMap` stores (@0x60fe8) from
 *  `Map_eventSceneInfo @0x5de70` = SCR_M header byte 3 — the room id, which
 *  also names FILE_M_%02d (@0x61004) and the backdrop IMG_M_%02d
 *  (Map_loadMapImage @0x61040; op47's Map_changeMapImage swaps the image but
 *  never [map+4]). FILE_M's byte 1 (the catalog `imageId`, a pack-1/3 layout
 *  field no RoP2 routine reads) differs for rooms 39..46 (39 → 0, 40..46 →
 *  39..45): it must never key the door/NPC banks, the load-time view or the
 *  minigame backdrop. Test maps without a header fall back to imageId. */
/** @param {any} scene @returns {any} */
export function mapBackImgIdxOf(scene) {
  if (!scene) return null;
  const v = Number.isInteger(scene.header?.scene) ? scene.header.scene
    : Number.isInteger(scene.roomId) ? scene.roomId : scene.imageId;
  return Number.isInteger(v) ? toSigned8(v & 0xff) : null;
}
