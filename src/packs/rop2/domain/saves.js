// @ts-check
/** RoP2 NATIVE SAVE RECORDS — pure serialize/deserialize codec (game pack 2).
 *
 * Single source of truth for the THREE persistent records the native binary
 * owns (`.analysis/rop2/spec-port/saveload.md`, field-by-field from
 * `GameData_SaveGame 0x41750`, cross-checked against the two readers
 * `GameData_LoadGame 0x42298` / `GameData_LoadForMainMenu 0x40df4`):
 *
 *   "at"  0x859b8   0x1FC = 508 B   the run save (one slot; NO slot list exists)
 *   "ia"  0x86080   0x19  = 25 B    the 12×s16 item bag (u8 item types,
 *                                    0x00TT; -1 empty) + _switchColl
 *   "sob" 0x86088   0x0C  = 12 B    7 option bytes + 4-byte _switchEnd + _iDidAgreeSmsCnt
 *
 * This module is PURE (browser-safe, no DOM/storage/fs — same shape as
 * `minigames/contract.js`): it turns the plain run-state object ↔ the exact
 * native byte layout and implements BOTH native load modes via `applyLoad`.
 * The session (`Rop2GameSession`), the storage wiring and the UI are owned by
 * other jobs and simply call this API; nothing here reads or writes storage.
 *
 * DES NOTE (explicit): on the device every record is DES-blobbed IN PLACE
 * before `MX_sdSaveData` and after `MX_sdLoadData` (`MX_desEncrypt 0x248e0`
 * / `MX_desDecrypt 0x2483c` — GameData_SaveGame 0x41a10, LoadGame
 * 0x42384-adjacent reads). That is a DEVICE-TRANSPORT detail, not part of
 * the record FORMAT: the browser port owns its own storage (localStorage), so
 * this codec serialises the PLAINTEXT layout and never encrypts.
 *
 * Field-naming convention: `name` (and the encode/decode state key) is the
 * session state field this record byte-range maps to on the port; `cite`
 * anchors the native store/reader addresses proving the offset. Banks are
 * carried RAW (already-packed u8 arrays exactly as the native memcpy moves
 * them); the port's bit/2-bit accessors in `state.js`/`state2.js` produce
 * byte-identical packing, so the codec never repacks bits.
  */

export { RECORD_NAMES, RUN_SAVE_BYTES, ITEM_SAVE_BYTES, OPTION_SAVE_BYTES, PLAYTIME_CLAMP_MS, RESTART_CARRYOVER_FIELDS, FIELDS_CURRENT_CHECKPOINT_OMITS, RUN_SAVE_NOT_PERSISTED } from './saves/shared.js';
export { RUN_SAVE_FIELDS, RUN_SAVE_FIELD_BY_NAME } from './saves/run-fields.js';
export { ITEM_SAVE_FIELDS, OPTION_SAVE_FIELDS } from './saves/item-option-fields.js';
export { NPC_ROWS_PER_MAP, mapNpcSwitchSlot, packNpcSwitchBank } from './saves/npc-bank.js';
export { hasValidRunSaveData } from './saves/codec.js';
export { encodeRunSave, decodeRunSave, initForRestart, initSwitch, applyLoad } from './saves/run-codec.js';
export { ITEM_RECORD_MAX_TYPE, COLL_ITEM_MIN, COLL_ITEM_MAX, normalizePendingBagPickups, encodeItemSave, decodeItemSave, applyItemLoad } from './saves/item-codec.js';
export { encodeOptionSave, decodeOptionSave, defaultOptionSave } from './saves/option-codec.js';
