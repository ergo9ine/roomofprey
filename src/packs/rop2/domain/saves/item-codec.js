// @ts-check
/** Item-bag record codec and pending-pickup queue. */
import { ITEM_SAVE_BYTES } from './shared.js';
import { asRecordBytes, requireU8, sign16, clearPendingBagPickupsIfPresent } from './codec.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

/**
 * NATIVE ITEM-TYPE RECORD CONVENTION (settled from the binary): the bag slots
 * in the "ia" record are the item type as a ZERO-EXTENDED u8 — value `0x00TT`
 * with `TT = type & 0xff` — and -1 (0xFFFF) marks an empty tail slot.
 * Proof: `Item_insertItem 0x56eb4` does `and r4, r4, #0xff` BEFORE the
 * `strh` (0x56ee0/0x56eec), so every non-empty RAM slot holds 0..255;
 * `Item_getSaveData 0x5787c` copies the RAM bag verbatim (`ldrsh` +
 * UM_Int16ToByte) and `Item_setSaveData 0x57828` restores it verbatim
 * (UM_ByteToInt16 + `strh`), so the record carries exactly those 0..255
 * values. `EventMgr_increaseItem 0x3afec` guards `cmp #0xc7` (packed > 199
 * is ignored); merge, disassemble, NetMenu_buySuc 0x6ab48 and
 * Collection_Proc 0x749b4 are bounded by the catalog (ids <= 136); op32
 * 0x3f040 is not bounded at all. The record therefore NEVER stores the
 * sign-extended s16 (0xFF82) that a naive s8 dump would produce: collection
 * item 130 is `0x0082` on disk, and the restart test
 * `Item_removeAllExceptCollItem 0x57074` — `ldrh; sub #0x82; lsl #0x10;
 * cmp #0x20000; bls` i.e. `(u16)(type - 0x82) <= 2` — keeps exactly u8
 * types 130/131/132 (키워드/프로필/엔딩 열쇠) and drops everything else.
 *
 * [round-2 item 8] The LIVE bag now holds that same u8 value (vm-rop2.js
 * insertItemRoP2 stores `type & 0xff`, exactly the guest RAM), so the codec
 * no longer converts: the record IS the bag. Encode still folds a legacy s8
 * value (-128..-2, a pre-round-2 bank) with `& 0xff`; decode returns u8.
 * The op31/op30 guard is `cmp #0xc7` (EventMgr_increaseItem 0x3afec); op32
 * (`ldrsb` 0x3f040 → `Item_insertItem`) has no code guard, but the shipped
 * scripts' op32 operands top out at 117, so the record domain stays
 * 0..ITEM_RECORD_MAX_TYPE and anything above is treated as corrupt.
 */
export const ITEM_RECORD_MAX_TYPE = 0xc7; // 199 (EventMgr_increaseItem @0x3afec `cmp #0xc7`)
/** Catalog item ID ceiling for the web-only ROP2-B18 delayed-pickup queue:
 *  `public/assets2/content.json` and `i/IMG_I` define 137 items (0..136;
 *  `src/packs/rop2/domain/data/catalogs.js`), and `rop2AcquisitionText` throws
 *  `item <id> has no name` above 136. Native "at"/"ia" records stay bounded by
 *  `ITEM_RECORD_MAX_TYPE` (199); only the web JSON queue drops impossible
 *  out-of-catalog IDs > 136 while retaining collection keys 130/131/132. */
const PENDING_PICKUP_MAX_ITEM_ID = 136;
/** The collection-reward types kept across a Restart: 130/131/132 (u8 domain). */
export const COLL_ITEM_MIN = 0x82;
export const COLL_ITEM_MAX = 0x84;

/** The native keep-test of Item_removeAllExceptCollItem 0x57074 (u8 bag;
 *  `& 0xff` also folds a legacy s8 value). */
/**
 * @param {number} type live bag item type
 * @returns {boolean} true for collection-reward types 130/131/132
 */
const isCollItem = (type) => ((((type & 0xff) - COLL_ITEM_MIN) & 0xffff) >>> 0) <= (COLL_ITEM_MAX - COLL_ITEM_MIN);

/**
 * Validate/normalize the web-only ROP2-B18 delayed-pickup queue
 * (`game.pendingBagPickups`, pushed by vm.js op31/op32 when the 12-slot bag
 * is full). The native 508/25-byte records have no lane for it, so it rides
 * the web save ENVELOPE only (patched runs; the host adapter owns that
 * field). Fail closed per entry: only `{ itemId: 0..136, via: 'op31'|'op32',
 * mapId: 0..255 }` survives — order preserved, unknown keys stripped — so a
 * corrupt or foreign envelope can never fabricate a delivery. Non-array
 * input (a legacy envelope with no queue field) normalizes to `[]`.
 * @param {any} value candidate pending-pickup queue
 * @returns {Array<{ itemId: number, via: string, mapId: number }>} validated queue entries
 */
export function normalizePendingBagPickups(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const { itemId, via, mapId } = entry;
    if (!Number.isInteger(itemId) || itemId < 0 || itemId > PENDING_PICKUP_MAX_ITEM_ID) continue;
    if (via !== 'op31' && via !== 'op32') continue;
    if (!Number.isInteger(mapId) || mapId < 0 || mapId > 255) continue;
    out.push({ itemId, via, mapId });
  }
  return out;
}

/**
 * Serialise the 25-byte "ia" record (Item_getSaveData 0x5787c +
 * GameData_SaveItemData 0x40cfc): twelve little-endian s16 bag slots holding
 * the native u8 item types (0x00TT), -1 (0xFFFF) marks the empty tail (the
 * port's inventory is dense — removal compacts toward the front), then
 * _switchColl at byte 0x18. RoP2's native cap is 12 slots
 * (Item_findBlankSlot 0x56e40 rejects index > 0xB) — NOT RoP1's 15.
 * Accepts the live u8 types (0..199) and legacy s8 ids (-128..-57, folded
 * with `& 0xff`: a pre-round-2 -126 stores as native 130).
 * @param {Record<string, any>} state item state ({ itemSlots, collSwitch })
 * @returns {Uint8Array} the 25-byte "ia" record
 */
export function encodeItemSave(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('encodeItemSave: item-state object required');
  }
  const slots = state.itemSlots ?? [];
  if (!Array.isArray(slots)) throw new TypeError('encodeItemSave: itemSlots must be an array');
  if (slots.length > 12) {
    throw new RangeError(`encodeItemSave: native RoP2 bag is 12 slots (Item_findBlankSlot @0x56e40), got ${slots.length}`);
  }
  const bytes = new Uint8Array(ITEM_SAVE_BYTES);
  for (let i = 0; i < 12; i += 1) {
    let u;
    if (i < slots.length) {
      const v = slots[i];
      if (!Number.isInteger(v) || v < -128 || v > 255) {
        throw new RangeError(`encodeItemSave: itemSlots[${i}] must be a u8 item type (or a legacy s8), got ${String(v)}`);
      }
      if (v === -1) throw new RangeError(`encodeItemSave: itemSlots[${i}] is the -1 empty marker inside the dense list`);
      u = v & 0xff; // native convention: Item_insertItem @0x56eb4 `and r4,r4,#0xff` before the strh
      if (u > ITEM_RECORD_MAX_TYPE) {
        throw new RangeError(`encodeItemSave: itemSlots[${i}] = ${String(v)} (u8 ${u}) is outside the item domain 0..${ITEM_RECORD_MAX_TYPE}`);
      }
    } else {
      u = -1; // native empty tail (Item_getSaveData @0x5787c stores the bag verbatim)
    }
    const w = u < 0 ? u + 65536 : u;
    bytes[i * 2] = w & 0xff;
    bytes[i * 2 + 1] = (w >>> 8) & 0xff;
  }
  bytes[0x18] = requireU8(state.collSwitch, 'collSwitch');
  return bytes;
}

/**
 * Deserialize the 25-byte "ia" record → { itemSlots (dense, u8 types),
 * collSwitch }. A slot of 0xFFFF (-1) is the empty marker (skipped);
 * 0x0000..0x00C7 is the u8 type `Item_setSaveData 0x57828` restores
 * verbatim (native 130 decodes as 130 — the live bag's value since round 2);
 * anything else is corrupt and FAILS CLOSED — no insert path can store an
 * s16 outside 0..255 (Item_insertItem 0x56eb4 masks to u8) and no shipped
 * insert exceeds ITEM_RECORD_MAX_TYPE.
 * @param {Rop2RecordBytes} bytes the 25-byte "ia" record
 * @returns {Rop2ItemRecord} dense item slots plus collSwitch
 */
export function decodeItemSave(bytes) {
  const src = asRecordBytes(bytes, ITEM_SAVE_BYTES, 'decodeItemSave');
  const itemSlots = [];
  for (let i = 0; i < 12; i += 1) {
    const v = sign16(src[i * 2], src[i * 2 + 1]);
    if (v === -1) continue; // empty marker (Item_findBlankSlot @0x56e40 scan)
    if (v < 0 || v > ITEM_RECORD_MAX_TYPE) {
      throw new RangeError(`decodeItemSave: itemSlots[${i}] holds 0x${(v & 0xffff).toString(16)} — native records carry u8 item ids 0..${ITEM_RECORD_MAX_TYPE} (Item_insertItem @0x56eb4 and #0xff; EventMgr_increaseItem @0x3afec cmp #0xc7), corrupt record`);
    }
    itemSlots.push(v);
  }
  return { itemSlots, collSwitch: src[0x18] };
}

/**
 * Apply an "ia" item record to a live session state, implementing BOTH native
 * load branches of GameData_LoadGame (0x42350 `cmp r3,#1` on
 * _iNewMenuState: continue → 0x42788 Item_setSaveData, else 0x42358
 * Item_removeAllExceptCollItem; 0x4236c restores _switchColl in BOTH):
 *   applyItemLoad(state, record, { full: true })  — Continue:
 *     `Item_setSaveData 0x57828` (UM_ByteToInt16 → strh per slot) replaces
 *     the live bag WHOLESALE with the saved dense bag and restores
 *     _switchColl from byte 0x18.
 *   applyItemLoad(state, record, { full: false }) — Restart
 *     (_iNewMenuState == 2, GameData_initForRestart 0x4220c /
 *     LoadGame 0x42358): the saved bag is NOT restored at all — native
 *     filters the LIVE RAM bag with `Item_removeAllExceptCollItem 0x57074`
 *     (keep-test `(u16)(type - 0x82) <= 2`), which keeps exactly item types
 *     130/131/132 (the collection rewards) and drops everything else.
 *     _switchColl still carries over from byte 0x18.
 * Decodes through decodeItemSave, so a malformed record THROWS before the
 * live state is mutated (fail closed — a corrupt "ia" can never silently
 * yield an empty bag). Mutates and returns `state`.
 * @param {Record<string, any>} state live session state (mutated)
 * @param {Rop2RecordBytes} record the 25-byte "ia" record
 * @param {object} opts load options
 * @param {boolean} [opts.full] true = wholesale bag replace, false = coll-item keep-filter
 * @returns {Record<string, any>} the same state object
 */
export function applyItemLoad(state, record, { full } = {}) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('applyItemLoad: session state object required');
  }
  if (typeof full !== 'boolean') {
    throw new TypeError('applyItemLoad: options.full must be an explicit boolean (native GameData_LoadGame @0x42350: _iNewMenuState==1 → Item_setSaveData, else → Item_removeAllExceptCollItem)');
  }
  const loaded = decodeItemSave(record); // validate FIRST: throws before any mutation
  if (full) {
    state.itemSlots = [...loaded.itemSlots]; // Item_setSaveData @0x57828: wholesale replace
  } else {
    const live = Array.isArray(state.itemSlots) ? state.itemSlots : [];
    state.itemSlots = live.filter((t) => Number.isInteger(t) && isCollItem(t)); // @0x57074 keep-test, u8 domain
    // ROP2-B18: the non-full keep-filter starts a new run — the abandoned
    // run's web-only queue dies here instead of delivering into freed slots.
    clearPendingBagPickupsIfPresent(state);
  }
  state.collSwitch = loaded.collSwitch; // @0x4236c strb r2,[_switchColl] (ia[0x18]) — both branches
  return state;
}
