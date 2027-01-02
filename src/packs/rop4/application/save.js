// @ts-check
/** GAME-PACK 4 (RoP4) host save transport — the persistence seam.
 *
 * The VM seam is sibling-owned and committed (`exportRoP4Checkpoint` /
 * `importRoP4Checkpoint`, `exportRoP4Profile` / `importRoP4Profile` on
 * `RoP4GameSession`; see `src/game/rop4/vm-rop4.js`). This module is the
 * host side: it writes the checkpoint the VM exports into browser storage
 * and reads it back, following the storage mechanism packs 2 and 3 use
 * (`src/ui/rop2/host/saves.js`, `src/ui/rop3/saves.js`) rather than
 * inventing a second one:
 * - injected localStorage-like storage (`getItem`/`setItem`/`removeItem`),
 *   never a direct `localStorage` reference (Node-testable, browser-safe);
 * - pack-namespaced keys from `ROP4_PACK.storage` (`roomofprey4.save.slot0`
 *   ..`slot2` — the native three-slot trio `isSaveAbleSlot 0xc84d8`, with
 *   the original single `roomofprey4.save.run` key migrated as slot 0 — and
 *   `roomofprey4.profile`; never the RoP1/RoP2/RoP3 keys);
 * - one JSON envelope per key with the pack `checkpointFormat` /
 *   `profileFormat` tag plus `savedAtMs`, so a corrupt write can never
 *   masquerade as a valid record;
 * - the VM seam stays the single layout authority (lanes are never
 *   re-typed here — the envelope carries the exported checkpoint verbatim);
 * - corrupt/foreign envelopes fail closed: the live session is never
 *   touched and the error is published on the optional `publish` callback
 *   (`rop4SaveError`, mirroring the `rop2SaveError` / `rop3SaveError`
 *   dataset keys).
 *
 * Native exclusion contract (save reversal `tests/fixtures/rop4-save/`):
 * the SlotEvent/DGame/Common records carry NO select lane (gd+0x309 is
 * run-only), NO buy flags and NO context bytes — and the live `route` /
 * `rop4PendingGoto` are dispatch state, not record state (`serialize()`
 * drops them). The VM seam already excludes all six; this transport
 * asserts the exclusion on the way out (a checkpoint carrying an excluded
 * lane is rejected rather than stored) instead of saving everything — a
 * port that saves more than the original would resume into states the
 * original could not reach.
 *
 * Bit order is per-bank and is owned by the seam/state layers, never here:
 * select and char are 2-bit MSB, situ and event are 1-bit LSB, keyword,
 * profile and endings are 2-bit MSB (`ROP4_ENDING_LAYOUT`: 11 bytes, maxId
 * 39, `Get2BitSwitch 0x8fe70` family); params are s8 cells and passChar4
 * is a plain s16 block (`strh` fill `0x90fc0` — no bit packing at all).
 *
 * DES NOTE (pack-4-only, no behaviour): on the device every record is
 * DES-blobbed IN PLACE before the file write and after the file read
 * (`0x3edb8` encrypt saving `0x8eb00`/`0x8e244`, `0x3ed00` decrypt
 * loading `0x8d988`/`0x8d67c` — MX_desEncryptPKCS7/MX_desDecryptPKCS7
 * disposition, same as packs 2 and 3). There is NO checksum field, NO
 * verify gate (both returns are ignored at all 29 call sites), and loads
 * gate only on the file read itself — so this transport carries PLAINTEXT
 * checkpoints exactly like the RoP2/RoP3 seams and never encrypts.
 *
 * Browser-safe: no DOM, Audio, Buffer, process, or fs.
 */

import { ROP4_PACK } from '../../../game/packs/rop4-pack.js';
import { ROP4_ENDING_LAYOUT } from '../domain/state.js';
import { get2Bit4, isCommonRecord4, ROP4_COMMON_LAYOUT, set2Bit4 } from '../domain/common-record.js';

/** Envelope tag for the pack-4 run slot (mirrors the registry entry). */
export const ROP4_RUN_FORMAT = ROP4_PACK.storage.checkpointFormat;
/** Envelope tag for the pack-4 profile slot (mirrors the registry entry). */
export const ROP4_PROFILE_FORMAT = ROP4_PACK.storage.profileFormat;
/** VM checkpoint identity this transport stores (never re-typed here). */
export const ROP4_CHECKPOINT_KIND = 'room-checkpoint-rop4';
export const ROP4_CHECKPOINT_VERSION = 1;

/**
 * Lanes the native record has no field for: never stored, never restored.
 * `route` / `rop4PendingGoto` are live dispatch state (`serialize()` drops
 * them); select/buy/context are run-only or FS-side (`SlotEventData` and
 * `DGameData` copy no lane for gd+0x309, the buy flags, or the context
 * bytes — `tests/rop4-save.test.js`: "select bank is run-only").
 */
export const ROP4_EXCLUDED_LANES = Object.freeze([
  'selectBytes4',
  'buyItems',
  'contextFlag',
  'contextByte',
  'route',
  'rop4PendingGoto',
]);

/**
 * Lanes the checkpoint carries (the VM seam's contract, listed here so the
 * round-trip test can pin byte-identity per lane without re-typing them).
 * `profileBytes4` (op117 bank, gd+0x2ce: Common +0x13, save 0x8e308 /
 * load 0x8d580) and `passChar4` (op40 block, gd+0x16B8: DGame +0x140A,
 * SlotEvent +VAR, save 0x8ea64 / load 0x8d81c) are native-persisted and
 * seam-carried — omitting either would lose player state on Continue.
 */
export const ROP4_SAVED_LANES = Object.freeze([
  'mapId',
  'eventBytes',
  'itemSlots',
  // The 16 x s16 Item record (`Item::SaveData @0xa4528` loop `cmp r4,#0x20`,
  // copy `FS_SaveItemData @0x8e7f0` called for real at `bl @0x8e7f0 @0x8efdc`;
  // reinstalled by `FS_LoadItemData @0x8f6a0 -> @0xa44e0` at load step 4
  // `@0x8fdb8`). The H1 blocker: without it, save -> Continue emptied the
  // bag and cond 6 haveItem (75 sites) failed behind gated doors.
  'heroChar',
  // DGame +0x02 (gd+0 hero byte: save `ldrb ip,[gd] @0x8ebb8` +
  // `strb ip,[rec,#2] @0x8ebc4`, load `strb r2,[gd] @0x8d9bc` — op28's
  // 22 sites survive Continue natively).
  'epBuyPart4',
  // DGame +0xb (cGVar+6 episode part: `RunEpBuyEvent @0x88f3c` writes it,
  // `FS_SaveDGameData @0x8ebb0..8ebc8` stores it, `FS_LoadDGameData
  // @0x8d9c0..8d9c4` restores it — the scene-48 EP2/EP3 choice survives
  // Continue per slot, at checkpoint version 1 like every lane here).
  'passCharBytes4',
  // DGame +0x58 len 3 (gd+0x05..07, save `@0x8ece8-ff`, load `@0x8db08-1c`):
  // the op37 2-bit pass-char bank (119 sites) that op13's enable-char scan
  // (@0x9027c) reads.
  'situBytes4',
  // Wire key is situBBytes (emit vm-rop4.js:1374, read :1458) — the trailing 4
  // here was a typo. Not live today: the envelope carries the checkpoint export
  // verbatim with no table-indexed copy, so nothing read the wrong name. A
  // generic checkpoint[lane] loop would have silently dropped op119's situ-B
  // flags on Continue.
  'situBBytes',
  'charBytes4',
  'charMirrorBytes4',
  'keywordBytes4',
  'profileBytes4',
  'paramBytes4',
  'endings',
  'menuBytes',
  'saveByte4',
  'showTitleBusy4',
  'insTimer4',
  'insTimerB4',
  // op29's second ins-timer (the DGame remaining-u64 + event byte, save
  // `@0x8ec88-0x8ecb8`, load `@0x8daa8-0x8dab4` + `InsTimerOn` re-arm
  // `@0x8d8ec/@0x8ddc0`): the saved u64 is the REMAINING time, so Continue
  // keeps the countdown (H1 `op29-expiry-never-fires`).
  'timerLatch4',
  'objSwitch4',
  'objMotion4',
  'passChar4',
  // DGame gd+0x58..0x5c (the Timeline tab switches, op28's SetSwitchTimeCharOn tail) and gd+0x187c / 0x187d (the
  // SetTimeLineSelect latch the Timeline cursor starts on): Unicorn survival map, tests/rop4-parity-saves-lanes.test.js.
  'timeSwitches4',
  'timelineSel4',
  'eventCostume4',
  'opaqueDGameBytes',
  'opaqueCommonBytes',
  // [p4-H10] V2-D1/V2-A2: the KGame record (gd+0x1890 play-time u64 + gd+0x192E
  // id-36 all-clear byte). `FS_LoadKGameData @0x8f820` (restore) + its inverse
  // `FS_SaveSGameData @0x8ef00` (save; flush `bl @0x8ef00 @0x8efe8` in
  // FS_SaveGameData / `b @0x8ef00 @0x8f0a0` in FS_SaveDataType 4) — the same
  // 'SP'/'_a' 9-byte per-slot record both directions (GOT `@0xe6b94`/`@0xe6bcc`).
  // The V2 audit called this save side UNKNOWN; re-derived and landed.
  'kgame4',
]);

/**
 * Pack-4 run-slot key. NATIVE has THREE slots (`isSaveAbleSlot 0xc84d8`:
 * 0 free 0xc84dc/0xc8528, 1..2 buy-gated 0xc84ec/0xc8510 CheckBuyItem
 * 0x91404, >2 rejected 0xc84f4) — the port's original single-key host
 * collapsed them into `roomofprey4.save.run`. The SelSaveSlotFrame (2,28)
 * build moved the storage to `roomofprey4.save.slot<N>` (N = 0..2, see
 * `rop4SlotKey`): this legacy key is slot 0's PRIOR ADDRESS — reads of slot 0
 * fall back to it (`peekRoP4Slot` via:'legacy-run') and the first slot-0 save
 * moves the record onto `roomofprey4.save.slot0` and drops this key (the
 * envelope travels verbatim, so the move is a rename, not a re-codec). The
 * title's Continue keeps working on slot 0 through this run API until the
 * title's slot UI exists.
 */
/** @param {any} storageKeys */
export function rop4RunKey(storageKeys = null) {
  const prefix = storageKeys?.savePrefix ?? ROP4_PACK.storage.savePrefix;
  return `${prefix}run`;
}

/** Native slot capacity: exactly 3 save slots 0..2 (`cmp r1,#2 0xc84ec`). */
export const ROP4_SAVE_SLOT_COUNT = 3;

/**
 * Pack-4 save-slot key `roomofprey4.save.slot<N>` (N = 0..2 — the native
 * slot trio; slot files on the device are `dg_o%02d`/`se_h%02d`/`it_c%02d`/
 * `kg_b%02d` per slot, save-record.md §1). Out-of-range throws (slots > 2
 * are REJECTED natively 0xc84f4, never silently clamped).
 */
/** @param {any} slot @param {any} storageKeys */
export function rop4SlotKey(slot, storageKeys = null) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROP4_SAVE_SLOT_COUNT) {
    throw new RangeError(
      `rop4 saves: slot ${String(slot)} outside the native trio 0..${ROP4_SAVE_SLOT_COUNT - 1} (isSaveAbleSlot @0xc84dc-@0xc84f4)`,
    );
  }
  const prefix = storageKeys?.savePrefix ?? ROP4_PACK.storage.savePrefix;
  return `${prefix}slot${slot}`;
}


/** Envelope tag of the per-slot SLOT-EVENT (chapter checkpoint) record. */
export const ROP4_SLOTEVENT_FORMAT = 'roomofprey4-slotevent-v1';

/**
 * Per-slot chapter-CHECKPOINT key `roomofprey4.save.slotEvent<N>` — the
 * analog of the native `se_h%02d` file (`FS_SaveSlotEventData 0x8e870`
 * writes it, `FS_LoadSlotEventData 0x8d600` reads it, `FS_isExistEventData
 * 0x8d0ac` probes it; sprintf fmt/arg GOT `0xffff5050`/`0xffff5058`).
 * The record is NOT part of the DGame checkpoint (`exportRoP4Checkpoint`):
 * Continue never reads it, only the retry path (op42 nonzero = QuickSave
 * mode 6) does.
 */
/** @param {any} slot @param {any} storageKeys */
export function rop4SlotEventKey(slot, storageKeys = null) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROP4_SAVE_SLOT_COUNT) {
    throw new RangeError(`rop4 saves: slot-event slot ${String(slot)} outside the native trio 0..${ROP4_SAVE_SLOT_COUNT - 1}`);
  }
  const prefix = storageKeys?.savePrefix ?? ROP4_PACK.storage.savePrefix;
  return `${prefix}slotEvent${slot}`;
}

/** Persist the checkpoint record under the playing slot (`op42(0)`, QuickSave mode 5). */
/** @param {any} storage @param {any} record @param {{slot?: any, storageKeys?: any, publish?: any}} arg2 */
export function saveRoP4SlotEvent(storage, record, { slot = 0, storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  if (!record || record.kind !== 'slot-event-rop4' || record.version !== 1) {
    throw new TypeError('rop4 saves: a slot-event record from exportRoP4SlotEvent is required');
  }
  const key = rop4SlotEventKey(slot, storageKeys);
  const say = typeof publish === 'function' ? publish : null;
  if (!writeEnvelope(storage, key, { format: ROP4_SLOTEVENT_FORMAT, savedAtMs: Date.now(), record }, say)) {
    throw new Error('rop4 saves: storage write failed, prior checkpoint kept');
  }
  if (say) say('rop4SlotEventStored', `${key}@${record.mapId}`);
  return { key };
}

/** Read the checkpoint of one slot (null when the file is absent or foreign). */
/** @param {any} storage @param {{slot?: any, storageKeys?: any, publish?: any}} arg1 */
export function loadRoP4SlotEvent(storage, { slot = 0, storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const key = rop4SlotEventKey(slot, storageKeys);
  const env = readEnvelope(storage, key, typeof publish === 'function' ? publish : null);
  if (!env || env.corrupt || env.format !== ROP4_SLOTEVENT_FORMAT) return null;
  const rec = env.record;
  if (!rec || rec.kind !== 'slot-event-rop4' || rec.version !== 1) return null;
  return JSON.parse(JSON.stringify(rec));
}

/**
 * `FS_SaveChangeSlotEventData 0x8e144` (the tail of `FS_SaveGameData
 * 0x8f024` when `r2 != 0`, `FS_GetNowPlaySlot 0x8f00c`): a save into ANOTHER
 * slot copies the playing slot's checkpoint file onto the target (`isExist
 * 0x8e168` first: an absent source is a silent no-op `0x8e204`).
 */
/** @param {any} storage @param {{from?: any, to?: any, storageKeys?: any}} arg1 */
export function copyRoP4SlotEvent(storage, { from, to, storageKeys = null } = {}) {
  requireStorage(storage);
  const src = rop4SlotEventKey(from, storageKeys);
  const dst = rop4SlotEventKey(to, storageKeys);
  let raw = null;
  try { raw = storage.getItem(src); } catch { return false; }
  if (raw === null || raw === undefined || raw === '') return false;
  try { storage.setItem(dst, raw); } catch { return false; }
  return true;
}

/** Envelope tag of the per-slot KGame record (play time + all-clear byte). */
export const ROP4_KGAME_FORMAT = 'roomofprey4-kgame-v1';

/**
 * Per-slot KGame key `roomofprey4.save.kgame<N>` — the analog of the native `kg_b%02d` file (9 bytes:
 * the play-time u64 + the all-clear byte, `FS_SaveSGameData 0x8ef00` writes it, `FS_LoadKGameData
 * 0x8f820` reads it; sprintf fmt/arg GOT `0xffff5050`/`0xffff5088`). It is a SEPARATE file from the
 * DGame record: a New Game on a slot loads it (`FS_LoadDataType 0x8fd3c`, mode 0 "carry-over") and
 * the endings' QuickSave mode 2 writes it without any DGame (`FS_SaveDataType(3) 0x8f090`).
 */
/** @param {any} slot @param {any} storageKeys */
export function rop4KGameKey(slot, storageKeys = null) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROP4_SAVE_SLOT_COUNT) {
    throw new RangeError(`rop4 saves: kgame slot ${String(slot)} outside the native trio 0..${ROP4_SAVE_SLOT_COUNT - 1}`);
  }
  const prefix = storageKeys?.savePrefix ?? ROP4_PACK.storage.savePrefix;
  return `${prefix}kgame${slot}`;
}

/** `FS_SaveSGameData(slot)`: persist `{ playTimeMs, allClear192E }` (the session's `kgame4Record()`). */
/** @param {any} storage @param {any} record @param {{slot?: any, storageKeys?: any, publish?: any}} arg2 */
export function saveRoP4KGame(storage, record, { slot = 0, storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  if (!record || !Number.isFinite(record.playTimeMs) || record.playTimeMs < 0
    || !Number.isInteger(record.allClear192E) || record.allClear192E < 0 || record.allClear192E > 255) {
    throw new TypeError('rop4 saves: a kgame record { playTimeMs >= 0, allClear192E u8 } is required');
  }
  const key = rop4KGameKey(slot, storageKeys);
  const say = typeof publish === 'function' ? publish : null;
  const ok = writeEnvelope(storage, key, {
    format: ROP4_KGAME_FORMAT, savedAtMs: Date.now(),
    record: { playTimeMs: record.playTimeMs, allClear192E: record.allClear192E },
  }, say);
  if (ok && say) say('rop4KGameStored', `${key}@${record.playTimeMs}`);
  return ok;
}

/** `FS_LoadKGameData(slot)`: the stored record, or null (missing file = `FS_InitKGameData` zero install). */
/** @param {any} storage @param {{slot?: any, storageKeys?: any, publish?: any}} arg1 */
export function loadRoP4KGame(storage, { slot = 0, storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const env = readEnvelope(storage, rop4KGameKey(slot, storageKeys), typeof publish === 'function' ? publish : null);
  if (!env || env.corrupt || env.format !== ROP4_KGAME_FORMAT) return null;
  const rec = env.record;
  if (!rec || !Number.isFinite(rec.playTimeMs) || rec.playTimeMs < 0
    || !Number.isInteger(rec.allClear192E) || rec.allClear192E < 0 || rec.allClear192E > 255) return null;
  return { playTimeMs: rec.playTimeMs, allClear192E: rec.allClear192E };
}

/**
 * The FIRST-SAVE marker file (`FS_SaveFirstSave 0x8ddd8` writes one zero byte, `FS_isExistFirstSaveFile
 * 0x8d10c` = `UM_FileisEmpty` probes it): `QuickSave::ProcessSave` mode 1 creates it before the first
 * slot write when it is missing (`0xc5eec-0xc5f98`), `FS_SaveDataType(0)` does the same
 * (`0x8f0ac-0x8f0bc`); `TitleFrame::SetNextState 0xcd88c-0xcd8ac` routes the title to state 2 while it
 * is absent. It is NOT in the delete-data set (`FS_RemoveAllDFile/KFile/CommonDGameData`).
 */
/** @param {any} storageKeys */
export function rop4FirstSaveKey(storageKeys = null) {
  const prefix = storageKeys?.savePrefix ?? ROP4_PACK.storage.savePrefix;
  return `${prefix}first`;
}

/** `FS_isExistFirstSaveFile`. */
/** @param {any} storage @param {{storageKeys?: any}} arg1 */
export function hasRoP4FirstSave(storage, { storageKeys = null } = {}) {
  requireStorage(storage);
  try {
    const raw = storage.getItem(rop4FirstSaveKey(storageKeys));
    return raw !== null && raw !== undefined && raw !== '';
  } catch { return false; }
}

/** `FS_SaveFirstSave`: create the marker when it is missing (never rewritten). */
/** @param {any} storage @param {{storageKeys?: any}} arg1 */
export function markRoP4FirstSave(storage, { storageKeys = null } = {}) {
  requireStorage(storage);
  if (hasRoP4FirstSave(storage, { storageKeys })) return false;
  try {
    storage.setItem(rop4FirstSaveKey(storageKeys), '0');
    return true;
  } catch { return false; }
}

/** Envelope tag of the Cash satellite record (the native `c_g` file). */
export const ROP4_CASH_FORMAT = 'roomofprey4-cash-v1';

/**
 * Cash satellite key `roomofprey4.save.cash` — the analog of the native `c_g` file (`FS_SaveCashData
 * 0x8e5e4`, 0x26 bytes: the buy bytes `gd+0x1845` / `0x1846` / `0x1847` + the 0x23 byte pad). It is its OWN
 * file: the delete-data set (`FS_RemoveAllDFile / KFile / CommonDGameData`) never touches it, and a device
 * with no file installs the default (`FS_LoadCashData 0x8e7b4`: zero + `SetBuyItem(2, 0, 1)`).
 */
/** @param {any} storageKeys */
export function rop4CashKey(storageKeys = null) {
  const prefix = storageKeys?.savePrefix ?? ROP4_PACK.storage.savePrefix;
  return `${prefix}cash`;
}

/** The unlock bytes of the Cash record: gd+0x1802..0x1824, 35 bytes = the costume have bits (`GetHaveCostume 0x9136c`). */
export const ROP4_CASH_HAVE_BYTES = 35;

const isU8s = /** @param {any} arr @param {any} n */ (arr, n) => Array.isArray(arr) && arr.length === n && arr.every(/** @param {any} v */ (v) => Number.isInteger(v) && v >= 0 && v <= 255);

/**
 * `FS_SaveCashData 0x8e5e4`: persist the three buy bytes (each a u8) and the 35 costume unlock bytes. The native record is 0x26 bytes:
 * `[gd+0x1845, gd+0x1846, gd+0x1802 x 0x23, gd+0x1847]` (`0x8e658-0x8e694`; the port keeps the three buy bytes in `record` and the
 * unlock bytes in `have`). A caller that has no unlock bytes to give keeps the stored ones (a zero install otherwise).
 */
/** @param {any} storage @param {any} bytes @param {{storageKeys?: any, publish?: any, have?: any}} arg2 */
export function saveRoP4Cash(storage, bytes, { storageKeys = null, publish = null, have = null } = {}) {
  requireStorage(storage);
  if (!Array.isArray(bytes) || bytes.length !== 3 || bytes.some(/** @param {any} v */ (v) => !Number.isInteger(v) || v < 0 || v > 255)) {
    throw new TypeError('rop4 saves: a cash record is three u8 buy bytes');
  }
  if (have !== null && !isU8s(have, ROP4_CASH_HAVE_BYTES)) throw new TypeError('rop4 saves: the cash record unlock bytes are 35 u8');
  const say = typeof publish === 'function' ? publish : null;
  const keep = have ?? loadRoP4CashHave(storage, { storageKeys }) ?? new Array(ROP4_CASH_HAVE_BYTES).fill(0);
  const ok = writeEnvelope(storage, rop4CashKey(storageKeys), {
    format: ROP4_CASH_FORMAT, savedAtMs: Date.now(), record: [...bytes], have: [...keep],
  }, say);
  if (ok && say) say('rop4CashStored', bytes.join(','));
  return ok;
}

/** `FS_LoadCashData`: the stored three bytes, or null (a missing / foreign / corrupt file = the default install). */
/** @param {any} storage @param {{storageKeys?: any, publish?: any}} arg1 */
export function loadRoP4Cash(storage, { storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const env = readEnvelope(storage, rop4CashKey(storageKeys), typeof publish === 'function' ? publish : null);
  if (!env || env.corrupt || env.format !== ROP4_CASH_FORMAT) return null;
  const rec = env.record;
  if (!Array.isArray(rec) || rec.length !== 3 || rec.some(/** @param {any} v */ (v) => !Number.isInteger(v) || v < 0 || v > 255)) return null;
  return [...rec];
}

/** `FS_LoadCashData`: the 35 stored unlock bytes (`0x8e77c`), or null (no file / a record from before the lane = nothing unlocked). */
/** @param {any} storage @param {{storageKeys?: any}} arg1 */
export function loadRoP4CashHave(storage, { storageKeys = null } = {}) {
  requireStorage(storage);
  const env = readEnvelope(storage, rop4CashKey(storageKeys), null);
  if (!env || env.corrupt || env.format !== ROP4_CASH_FORMAT) return null;
  return isU8s(env.have, ROP4_CASH_HAVE_BYTES) ? [...env.have] : null;
}

/** Envelope tag of the Costume satellite record (the native `cos_c` file). */
export const ROP4_COSTUME_FORMAT = 'roomofprey4-costume-v1';
/** The equip bank gd+0x2c: 9 characters x 4 parts, 0x24 bytes (`FS_SaveCostumeData 0x8e0c0`, `mov r2,#0x24 0x8d43c`). */
export const ROP4_COSTUME_RECORD_BYTES = 36;

/** Costume satellite key `roomofprey4.save.costume`: its own file like the Cash record (never touched by the delete-data set). */
/** @param {any} storageKeys */
export function rop4CostumeKey(storageKeys = null) {
  const prefix = storageKeys?.savePrefix ?? ROP4_PACK.storage.savePrefix;
  return `${prefix}costume`;
}

/** `FS_SaveCostumeData 0x8e0c0`: persist the 36 equip bytes. */
/** @param {any} storage @param {any} bytes @param {{storageKeys?: any, publish?: any}} arg2 */
export function saveRoP4Costume(storage, bytes, { storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  if (!isU8s(bytes, ROP4_COSTUME_RECORD_BYTES)) throw new TypeError('rop4 saves: a costume record is 36 u8 equip bytes');
  const say = typeof publish === 'function' ? publish : null;
  const ok = writeEnvelope(storage, rop4CostumeKey(storageKeys), { format: ROP4_COSTUME_FORMAT, savedAtMs: Date.now(), record: [...bytes] }, say);
  if (ok && say) say('rop4CostumeStored', bytes.join(','));
  return ok;
}

/** `FS_LoadCostumeData 0x8d3e0`: the 36 stored equip bytes, or null (a missing / foreign / corrupt file = `FS_InitCostumeData`: all zero). */
/** @param {any} storage @param {{storageKeys?: any, publish?: any}} arg1 */
export function loadRoP4Costume(storage, { storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const env = readEnvelope(storage, rop4CostumeKey(storageKeys), typeof publish === 'function' ? publish : null);
  if (!env || env.corrupt || env.format !== ROP4_COSTUME_FORMAT) return null;
  return isU8s(env.record, ROP4_COSTUME_RECORD_BYTES) ? [...env.record] : null;
}

/** Pack-4 profile key (`roomofprey4.profile`). */
/** @param {any} storageKeys */
export function rop4ProfileKey(storageKeys = null) {
  return storageKeys?.profileKey ?? ROP4_PACK.storage.profileKey;
}

/**
 * Option satellite (REVERSED, applied): the native Option record (0xD)
 * carries all 11 bytes (`memcpy rec <- FS+0x12 len 0xB 0x8e404`,
 * persisted by `FS_SaveOptionData 0x8e398`, restored by
 * `FS_LoadOptionData 0x8e4f8`), including the two audio bytes at rec
 * `+0x01` (BGM, `FS+0x13`) / `+0x02` (SFX, `FS+0x14`). The record is its
 * OWN satellite file — the SlotEvent/DGame/Common run records carry no
 * option lane, so the run checkpoint carries none either (matching the
 * native's exclusion, not improving on it). The port's analog of the
 * option file is the profile slot (`roomofprey4.profile`, the ot analog):
 * it persists the 11-byte row verbatim, and the boot host applies it at
 * creation (the native `TitleFrame::LoadDataFile 0xccca4` ->
 * `FS_Option_All_Setting 0x8cdc4` path). Defaults are the
 * `FS_OptSetFirstValue 0x8e44c` installs (`0x8e48c`-`0x8e494`, boot
 * mirror `0x98ce0`-`0x98d08`); per-field cites live in
 * `src/game/rop4/titleflow.js` `ROP4_OPTION_BYTES`.
 */
export const ROP4_OPTION_COUNT = 11;
/** Option-record index of the BGM on/off byte (rec `+0x01` == `FS+0x13`). */
export const ROP4_OPTION_BGM_INDEX = 0x01;
/** Option-record index of the SFX on/off byte (rec `+0x02` == `FS+0x14`). */
export const ROP4_OPTION_SFX_INDEX = 0x02;
/** Native 11-byte option defaults in record order (see cites above). */
export const ROP4_OPTION_DEFAULTS = Object.freeze([2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1]);

/** Validate an 11-byte native-width option row (u8 record domain). */
/** @param {any} options */
export function sanitizeRoP4Options(options) {
  if (!Array.isArray(options) || options.length !== ROP4_OPTION_COUNT) {
    throw new RangeError(
      `rop4 options: native 11-byte row required, got ${Array.isArray(options) ? options.length : typeof options}`,
    );
  }
  for (const v of options) {
    if (!Number.isInteger(v) || v < 0 || v > 255) {
      throw new RangeError(`rop4 options: expected u8 bytes, got ${String(v)}`);
    }
  }
  return [...options];
}

/** Audio on/off bytes out of an 11-byte option row (indices 1/2). */
/** @param {any} options */
export function rop4AudioBytesFromOptions(options) {
  const row = sanitizeRoP4Options(options);
  return { bgm: row[ROP4_OPTION_BGM_INDEX], sfx: row[ROP4_OPTION_SFX_INDEX] };
}

/** @param {any} storage */
function requireStorage(storage) {
  if (!storage || typeof storage.getItem !== 'function'
    || typeof storage.setItem !== 'function' || typeof storage.removeItem !== 'function') {
    throw new TypeError('rop4 saves: injected storage with getItem/setItem/removeItem required');
  }
  return storage;
}

/** @param {any} storage @param {any} key @param {any} publish */
function readEnvelope(storage, key, publish) {
  let raw = null;
  try {
    raw = storage.getItem(key);
  } catch (error) {
    if (typeof publish === 'function') publish('rop4SaveError', String(/** @type {any} */ (error)?.message ?? error));
    return null;
  }
  if (raw === null || raw === undefined || raw === '') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return { corrupt: true };
  }
}

/**
 * A native save updates several files. Web Storage commits one key at a time.
 * Prepare all envelopes before the first write, and undo the completed writes
 * if a later one fails (e.g. quota). Never undo another tab's newer value.
 * This protects synchronous failures, not a browser crash during the writes.
 */
/** @param {any} storage @param {any} prepare */
export function writeRoP4SaveGroup(storage, prepare) {
  requireStorage(storage);
  const before = new Map();
  const pending = new Map();
  let readError = null;
  const read = /** @param {any} key */ (key) => {
    if (pending.has(key)) return pending.get(key);
    if (!before.has(key)) {
      try {
        before.set(key, storage.getItem(key) ?? null);
      } catch (error) {
        // Some of the individual native-style readers treat a read error as
        // a missing record. Never let that fallback authorize a replacement.
        readError = error;
        throw error;
      }
    }
    return before.get(key);
  };
  const staged = {
    getItem: read,
    /** @param {any} key @param {any} value */
    setItem(key, value) { read(key); pending.set(key, String(value)); },
    /** @param {any} key */
    removeItem(key) { read(key); pending.set(key, null); },
  };
  const result = prepare(staged);
  if (readError) throw readError;
  const applied = [];
  const write = /** @param {any} key @param {any} value */ (key, value) => {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
  };
  try {
    for (const [key, value] of pending) {
      if (value === before.get(key)) continue;
      if ((storage.getItem(key) ?? null) !== before.get(key)) throw new Error(`rop4 saves: changed during save: ${key}`);
      write(key, value);
      applied.push(key);
    }
  } catch (error) {
    const failed = [];
    for (const key of applied.reverse()) {
      try {
        if ((storage.getItem(key) ?? null) === pending.get(key)) write(key, before.get(key));
        else failed.push(key);
      } catch { failed.push(key); }
    }
    if (failed.length) throw new Error(`rop4 saves: rollback failed for ${failed.join(', ')}`, { cause: error });
    throw error;
  }
  return result;
}

/** @param {any} storage @param {any} key @param {any} envelope @param {any} publish */
function writeEnvelope(storage, key, envelope, publish) {
  try {
    storage.setItem(key, JSON.stringify(envelope));
    return true;
  } catch (error) {
    if (typeof publish === 'function') publish('rop4SaveError', String(/** @type {any} */ (error)?.message ?? error));
    return false;
  }
}

/** Reject a checkpoint that smuggles a natively-excluded lane. */
/** @param {any} checkpoint */
function findExcludedLane(checkpoint) {
  for (const lane of ROP4_EXCLUDED_LANES) {
    if (checkpoint !== null && typeof checkpoint === 'object' && checkpoint[lane] !== undefined) {
      return `rop4 saves: refusing a checkpoint that saves more than the native (${lane} is run-only)`;
    }
  }
  return null;
}

/**
 * Pure non-throwing checkpoint shape validator preserving exact error classes/messages.
 * @param {any} checkpoint
 * @returns {{ ok: true } | { ok: false, ctor: typeof Error | typeof TypeError | typeof RangeError, message: string }}
 */
function validateCheckpointShape(checkpoint) {
  if (checkpoint === null || typeof checkpoint !== 'object'
    || checkpoint.kind !== ROP4_CHECKPOINT_KIND || checkpoint.version !== ROP4_CHECKPOINT_VERSION) {
    return {
      ok: false,
      ctor: TypeError,
      message: `rop4 saves: unsupported checkpoint ${checkpoint?.kind ?? 'missing'} v${checkpoint?.version ?? 'missing'}`,
    };
  }
  const excludedMessage = findExcludedLane(checkpoint);
  if (excludedMessage !== null) {
    return { ok: false, ctor: Error, message: excludedMessage };
  }
  if (!Array.isArray(checkpoint.endings) || checkpoint.endings.length !== ROP4_ENDING_LAYOUT.bankBytes) {
    return {
      ok: false,
      ctor: RangeError,
      message: `rop4 saves: endings must hold the native ${ROP4_ENDING_LAYOUT.bankBytes}-byte 2-bit record, got ${Array.isArray(checkpoint.endings) ? checkpoint.endings.length : typeof checkpoint.endings}`,
    };
  }
  return { ok: true };
}

/** @param {any} checkpoint */
function assertCheckpointShape(checkpoint) {
  const res = /** @type {any} */ (validateCheckpointShape(checkpoint));
  if (!res.ok) throw new res.ctor(res.message);
}

/**
 * Read + validate ONE save slot without touching the live session.
 * Returns null when empty, `{ ok:false, reason }` when corrupt/foreign,
 * `{ ok:true, envelope, key, via }` when the checkpoint shape holds.
 * Slot 0 falls back to the legacy `roomofprey4.save.run` record
 * (`via:'legacy-run'`) — the single key migrated as slot 0, so old saves
 * read on slot 0 until the first slot-0 write moves them (`saveRoP4Slot`).
 */
/** @param {any} storage @param {{slot?: any, storageKeys?: any}} arg1 */
export function peekRoP4Slot(storage, { slot = 0, storageKeys = null } = {}) {
  requireStorage(storage);
  const key = rop4SlotKey(slot, storageKeys);
  let env = readEnvelope(storage, key, null);
  let srcKey = key;
  let via = 'slot';
  if (env === null && slot === 0) {
    srcKey = rop4RunKey(storageKeys);
    env = readEnvelope(storage, srcKey, null);
    via = 'legacy-run';
  }
  if (env === null) return null;
  if (env.corrupt || env.format !== ROP4_RUN_FORMAT) {
    return { ok: false, reason: 'run envelope corrupt/foreign format', key: srcKey, via, envelope: null };
  }
  const shape = /** @type {any} */ (validateCheckpointShape(env.checkpoint));
  if (!shape.ok) {
    return { ok: false, reason: shape.message, key: srcKey, via, envelope: null };
  }
  return { ok: true, reason: null, key: srcKey, via, envelope: env };
}

/**
 * All three slot rows for the SelSaveSlotFrame (2,28) list — one read per
 * native slot file trio (`dg_o%02d` etc., save-record.md §1): `{slot, key,
 * present, ok, via, envelope}`. `present` = a record exists (occupied —
 * overwrite popup branch 0xc864c SetWarnPop(true) 0xc8390); `ok` = the
 * envelope validates. Slots > 2 never appear (isSaveAbleSlot 0xc84f4).
 */
/** @param {any} storage @param {{storageKeys?: any}} arg1 */
export function listRoP4Slots(storage, { storageKeys = null } = {}) {
  const rows = [];
  for (let slot = 0; slot < ROP4_SAVE_SLOT_COUNT; slot += 1) {
    const peeked = peekRoP4Slot(storage, { slot, storageKeys });
    rows.push(Object.freeze({
      slot,
      key: peeked?.key ?? rop4SlotKey(slot, storageKeys),
      present: peeked !== null,
      ok: !!peeked && peeked.ok === true,
      via: peeked?.via ?? null,
      envelope: peeked && peeked.ok ? peeked.envelope : null,
    }));
  }
  return Object.freeze(rows);
}

/** Native `GameData_isLoadGDExist` analog per slot: a continuable record. */
/** @param {any} storage @param {any} opts */
export function hasRoP4SlotSave(storage, opts = {}) {
  const peeked = peekRoP4Slot(storage, opts);
  return !!peeked && peeked.ok === true;
}

/**
 * Read + validate the run slot (the slot-0 view) without touching the live
 * session. Returns null when empty, `{ ok:false, reason }` when
 * corrupt/foreign, `{ ok:true, envelope }` when the checkpoint shape holds.
 */
/** @param {any} storage @param {any} opts */
export function peekRoP4Run(storage, opts = {}) {
  return peekRoP4Slot(storage, { ...opts, slot: 0 });
}

/** Native `GameData_isLoadGDExist` analog: a continuable run exists (slot 0). */
/** @param {any} storage @param {any} opts */
export function hasRoP4RunSave(storage, opts = {}) {
  return hasRoP4SlotSave(storage, { ...opts, slot: 0 });
}

/** Adapter status for the host shell (mirrors the RoP2/RoP3 `status()`). */
/** @param {any} storage @param {any} opts */
export function rop4SavesStatus(storage, opts = {}) {
  return {
    mounted: true,
    hasRun: hasRoP4RunSave(storage, opts),
    keys: {
      runKey: rop4SlotKey(0, opts.storageKeys),
      legacyRunKey: rop4RunKey(opts.storageKeys),
      slotKeys: [0, 1, 2].map(/** @param {any} s */ (s) => rop4SlotKey(s, opts.storageKeys)),
      profileKey: rop4ProfileKey(opts.storageKeys),
    },
    format: ROP4_RUN_FORMAT,
  };
}

/**
 * Persist the live session's checkpoint into one slot. The VM captures and
 * gates the run data (`exportRoP4Checkpoint` throws outside room idle); this
 * transport only envelopes it. Returns `{ envelope, key }`. Slot 0 writes
 * COMPLETE THE MIGRATION: after the slot-0 write lands, the legacy
 * `roomofprey4.save.run` key is dropped (the record just moved onto the slot
 * key — one truth per slot, never two writers).
 */
/** @param {any} storage @param {any} session @param {{slot?: any, storageKeys?: any, publish?: any}} arg2 */
export function saveRoP4Slot(storage, session, { slot = 0, storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  if (!session || typeof session.exportRoP4Checkpoint !== 'function') {
    throw new TypeError('rop4 saves: RoP4GameSession with exportRoP4Checkpoint required');
  }
  const checkpoint = session.exportRoP4Checkpoint();
  assertCheckpointShape(checkpoint);
  const key = rop4SlotKey(slot, storageKeys);
  const envelope = { format: ROP4_RUN_FORMAT, savedAtMs: Date.now(), checkpoint };
  const say = typeof publish === 'function' ? publish : null;
  if (!writeEnvelope(storage, key, envelope, say)) {
    throw new Error('rop4 saves: storage write failed, prior checkpoint kept');
  }
  if (slot === 0) {
    try { storage.removeItem(rop4RunKey(storageKeys)); } catch { /* expected: legacy key left in place; it never wins over slot 0 */ }
  }
  if (say) say('rop4SaveStored', `checkpoint@${key}`);
  if (say) say('rop4SaveHasRun', '1');
  return { envelope, key };
}

/**
 * Persist the live session's checkpoint into slot 0 (the run view). The VM
 * captures and gates the run data (`exportRoP4Checkpoint` throws outside
 * room idle); this transport only envelopes it. Returns `{ envelope, key }`.
 */
/** @param {any} storage @param {any} session @param {any} opts */
export function saveRoP4Run(storage, session, opts = {}) {
  return saveRoP4Slot(storage, session, { ...opts, slot: 0 });
}

/**
 * Restore the stored checkpoint of one slot into the live session. Strict
 * envelope validation runs FIRST (malformed payloads return null and the
 * live session is untouched); the VM seam then validates per lane and runs
 * the saved map's entry flow. Returns the imported checkpoint's lane summary,
 * or null (with `rop4SaveError` published) on any corrupt/foreign record.
 * Pack 4 has no restart-keeping-meta branch in the reversal, so loads are
 * always full restores.
 */
/** @param {any} storage @param {any} session @param {{slot?: any, storageKeys?: any, publish?: any}} arg2 */
export function loadRoP4Slot(storage, session, { slot = 0, storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const say = typeof publish === 'function' ? publish : null;
  const peeked = peekRoP4Slot(storage, { slot, storageKeys });
  if (peeked === null) {
    if (say) say('rop4SaveError', slot === 0 ? 'rop4 saves: run slot is empty' : `rop4 saves: slot ${slot} is empty`);
    return null;
  }
  if (!peeked.ok) {
    if (say) say('rop4SaveError', `rop4 saves: ${peeked.reason}`);
    return null;
  }
  if (!session || typeof session.importRoP4Checkpoint !== 'function') {
    if (say) say('rop4SaveError', 'rop4 saves: RoP4GameSession with importRoP4Checkpoint required');
    return null;
  }
  try {
    // Structured clone so the stored envelope can never alias live banks.
    const checkpoint = JSON.parse(JSON.stringify(peeked.envelope.checkpoint));
    // Entry arrays (obj maps) survive the clone as arrays — the shape the
    // seam validates — while live Maps are rebuilt inside the seam.
    session.importRoP4Checkpoint(checkpoint);
  } catch (error) {
    if (say) say('rop4SaveError', String(/** @type {any} */ (error)?.message ?? error));
    return null;
  }
  if (say) say('rop4SaveLoaded', `full:${peeked.envelope.checkpoint.mapId}`);
  if (say) say('rop4SaveHasRun', '1');
  return peeked.envelope.checkpoint;
}

/**
 * Restore the stored slot-0 checkpoint into the live session (the run view;
 * strict validation first — see `loadRoP4Slot`).
 */
/** @param {any} storage @param {any} session @param {any} opts */
export function loadRoP4Run(storage, session, opts = {}) {
  return loadRoP4Slot(storage, session, { ...opts, slot: 0 });
}

/**
 * Delete one save slot (native delete-data: Continue shows 'no data').
 * Slot 0 also drops the legacy `roomofprey4.save.run` key (the pair is one
 * logical slot). The `rop4SaveHasRun` dataset publish rides slot 0 only —
 * Continue is the slot-0 affordance.
 */
/** @param {any} storage @param {{slot?: any, storageKeys?: any, publish?: any}} arg1 */
export function clearRoP4Slot(storage, { slot = 0, storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const key = rop4SlotKey(slot, storageKeys);
  try {
    storage.removeItem(key);
    if (slot === 0) storage.removeItem(rop4RunKey(storageKeys));
  } catch {
    return false;
  }
  if (slot === 0 && typeof publish === 'function') publish('rop4SaveHasRun', '0');
  return true;
}

/** Delete the run slot (the slot-0 view; native delete-data). */
/** @param {any} storage @param {any} opts */
export function clearRoP4Run(storage, opts = {}) {
  return clearRoP4Slot(storage, { ...opts, slot: 0 });
}

/**
 * [p4-H3] GameStart '데이터 삭제' OK arm — the native delete popup's wipe loop (`GameStart::
 * onReleasedComponent` comp 7 `0x99d58`: cancel is comp 8/6 `0x99cec` disarming `[GS+0x79]:=0`).
 * The native order is `FS_RemoveAllDFile 0x99e80` (the three `dg_o%02d` files + `FS_InitDGameData`),
 * `FS_RemoveAllKFile 0x99e88` (the `kg_b%02d` files + `FS_InitKGameData`) and `FS_RemoveCommonDGameData
 * 0x99e90` (`UM_FileDelete(cdg_h)` + `FS_InitCommonDGameData`, `0x8d044`): the slot records, their K
 * records and the GLOBAL Common record (endings, keyword / profile / mission / minimap banks, counters)
 * go. Everything else survives: the option file `o_c` is NOT in the delete set (the saved option row
 * stays), neither are the `se_h%02d` chapter checkpoints nor the Item / Costume / Cash files. The
 * port's slot key carries the DGame + Item lanes together, so the slot keys go as one.
 * Returns the removed keys so the host publishes the leg honestly.
 */
/** @param {any} storage @param {{storageKeys?: any, publish?: any}} arg1 */
export function wipeRoP4Data(storage, { storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const removed = [];
  for (let slot = 0; slot < ROP4_SAVE_SLOT_COUNT; slot += 1) {
    for (const key of [rop4SlotKey(slot, storageKeys), rop4KGameKey(slot, storageKeys)]) {
      try {
        storage.removeItem(key);
        removed.push(key);
      } catch { /* expected: one failed key never fakes the rest */ }
    }
  }
  try {
    const legacy = rop4RunKey(storageKeys);
    storage.removeItem(legacy);
    removed.push(legacy);
  } catch { /* expected: legacy key best-effort */ }
  try {
    if (wipeRoP4Common(storage, { storageKeys })) removed.push(rop4ProfileKey(storageKeys));
  } catch { /* expected: profile key best-effort */ }
  const say = typeof publish === 'function' ? publish : null;
  if (say) {
    say('rop4SaveHasRun', '0');
    say('rop4SaveWiped', removed.join(','));
  }
  return { removed, wiped: removed.length >= 1 };
}

/**
 * `FS_RemoveCommonDGameData 0x8d044` / `FS_InitCommonDGameData 0x8ced0`: the Common file is deleted
 * and every lane zero-installed. The option row lives in its own native file, so the profile
 * envelope keeps `options` and loses `common` (the legacy `endings` mirror reads all-zero). Returns
 * true when an envelope was rewritten.
 */
/** @param {any} storage @param {{storageKeys?: any}} arg1 */
export function wipeRoP4Common(storage, { storageKeys = null } = {}) {
  requireStorage(storage);
  const key = rop4ProfileKey(storageKeys);
  const env = readEnvelope(storage, key, null);
  if (!env || env.corrupt || env.format !== ROP4_PROFILE_FORMAT) return false;
  const next = {
    format: ROP4_PROFILE_FORMAT,
    version: 1,
    options: Array.isArray(env.options) ? [...env.options] : [],
    endings: new Array(ROP4_ENDING_LAYOUT.bankBytes).fill(0),
  };
  return writeEnvelope(storage, key, next, null);
}

/**
 * Resolve the Common record for a profile write: the caller's own record
 * when present (invalid when malformed), else the stored record with its
 * ending bytes patched from `raw.endings`, else null.
 * @param {any} storage
 * @param {any} key
 * @param {any} raw
 * @returns {any}
 */
function resolveProfileCommon(storage, key, raw) {
  if (raw.common !== undefined && raw.common !== null) {
    if (!isCommonRecord4(raw.common)) return { invalid: true, common: null };
    return { invalid: false, common: [...raw.common] };
  }
  let common = null;
  try {
    const prior = readEnvelope(storage, key, null);
    if (prior && !prior.corrupt && prior.format === ROP4_PROFILE_FORMAT && isCommonRecord4(prior.common)) {
      common = [...prior.common];
      const e = ROP4_COMMON_LAYOUT.endings;
      for (let i = 0; i < e.width; i += 1) common[e.off + i] = raw.endings[i] & 0xff;
    }
  } catch { /* expected: no readable prior record: nothing to keep */ }
  return { invalid: false, common };
}

/**
 * Persist the profile (option row + the GLOBAL Common record) under the pack profile key.
 * Accepts a live session or a raw profile object.
 *
 * The envelope carries `common`: the native 0x6a-byte `cdg_h` image (`FS_SaveCommonDGameData 0x8e26c`:
 * endings, keyword / profile / char-mirror / minimap / mission banks, completion percent, counters —
 * see src/game/rop4/common4.js) and mirrors its 11 ending bytes into `endings` (the legacy lane).
 * A raw profile WITHOUT `common` (the option screen's write) keeps the stored record: the native
 * option file (`o_c`, `FS_SaveOptionData 0x8e398`) and the Common file are separate, so an option
 * write can never wipe the collection; raw `endings` then patch the stored record's ending bytes.
 */
/** @param {any} storage @param {any} sessionOrProfile @param {{storageKeys?: any, publish?: any}} arg2 */
export function saveRoP4Profile(storage, sessionOrProfile, { storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const say = typeof publish === 'function' ? publish : null;
  const raw = sessionOrProfile && typeof sessionOrProfile.exportRoP4Profile === 'function'
    ? sessionOrProfile.exportRoP4Profile()
    : sessionOrProfile;
  if (!raw || !Array.isArray(raw.endings) || raw.endings.length !== ROP4_ENDING_LAYOUT.bankBytes) {
    if (say) say('rop4SaveError', 'rop4 saves: profile with 11-byte endings[] required');
    return false;
  }
  const key = rop4ProfileKey(storageKeys);
  const resolved = resolveProfileCommon(storage, key, raw);
  if (resolved.invalid) {
    if (say) say('rop4SaveError', 'rop4 saves: profile common record must be 106 u8 bytes');
    return false;
  }
  const common = resolved.common;
  const envelope = /** @type {any} */ ({
    format: ROP4_PROFILE_FORMAT,
    version: 1,
    options: Array.isArray(raw.options) ? [...raw.options] : [],
    endings: common !== null
      ? common.slice(ROP4_COMMON_LAYOUT.endings.off, ROP4_COMMON_LAYOUT.endings.off + ROP4_COMMON_LAYOUT.endings.width)
      : [...raw.endings],
  });
  if (common !== null) envelope.common = common;
  const ok = writeEnvelope(storage, key, envelope, say);
  if (ok && say) say('rop4SaveProfile', envelope.endings.join(','));
  return ok;
}

/**
 * Read the profile slot. Returns `{ options, endings, common, via }`: the stored
 * envelope first, pack defaults last (never a throw on a fresh device). `common` is the stored
 * 106-byte record (null when none was ever written); when present it is the truth for `endings`.
 */
/** @param {any} storage @param {{storageKeys?: any, publish?: any}} arg1 */
export function loadRoP4Profile(storage, { storageKeys = null, publish = null } = {}) {
  requireStorage(storage);
  const key = rop4ProfileKey(storageKeys);
  const env = readEnvelope(storage, key, typeof publish === 'function' ? publish : null);
  if (env && !env.corrupt && env.format === ROP4_PROFILE_FORMAT
    && Array.isArray(env.options) && Array.isArray(env.endings)
    && env.endings.length === ROP4_ENDING_LAYOUT.bankBytes) {
    const common = isCommonRecord4(env.common) ? [...env.common] : null;
    const endings = common !== null
      ? common.slice(ROP4_COMMON_LAYOUT.endings.off, ROP4_COMMON_LAYOUT.endings.off + ROP4_COMMON_LAYOUT.endings.width)
      : [...env.endings];
    return { options: [...env.options], endings, common, via: 'profile' };
  }
  if (env && env.corrupt && typeof publish === 'function') {
    publish('rop4SaveError', 'rop4 saves: profile envelope corrupt, using defaults');
  }
  // Fresh device: the native missing-file path installs `FS_OptSetFirstValue`
  // (`@0x8e44c`, boot mirror `@0x98ce0`) — the 11-byte native row, never the
  // shared RoP1 5-value shape.
  return { options: [...ROP4_OPTION_DEFAULTS], endings: new Array(ROP4_ENDING_LAYOUT.bankBytes).fill(0), common: null, via: 'default' };
}

const ROP4_COLLECTION_LANE_COUNTS = Object.freeze({ endings: 40, profile: 90, keyword: 200 });

/**
 * Record a detail view without autosaving the active run. In particular a
 * newly discovered, unsaved entry must stay locked on disk. Common is the
 * source of truth when present. Older profiles only have an ending bank.
 */
/** @param {any} storage @param {any} lane @param {any} id */
export function saveRoP4CollectionRead(storage, lane, id) {
  const count = Object.hasOwn(ROP4_COLLECTION_LANE_COUNTS, lane) ? /** @type {any} */ (ROP4_COLLECTION_LANE_COUNTS)[lane] : 0;
  if (!Number.isInteger(id) || id < 0 || id >= count) return false;
  return writeRoP4SaveGroup(storage, /** @param {any} store */ (store) => {
    const p = loadRoP4Profile(store);
    if (p.via !== 'profile' || (!p.common && lane !== 'endings')) return false;
    const bank = p.common ?? p.endings;
    const field = p.common ? /** @type {any} */ (ROP4_COMMON_LAYOUT)[lane].off * 4 + id : id;
    if (get2Bit4(bank, field) !== 1) return false;
    set2Bit4(bank, field, 2);
    return saveRoP4Profile(store, p);
  });
}

const eqBytes = /** @param {any} a @param {any} b */ (a, b) => Array.isArray(a) && Array.isArray(b)
  && a.length === b.length && a.every(/** @param {any} v @param {any} i */ (v, i) => v === b[i]);
const eqJson = /** @param {any} a @param {any} b */ (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const eqEntries = /** @param {any} a @param {any} b */ (a, b) => {
  const norm = /** @param {any} v */ (v) => (v instanceof Map ? [...v.entries()] : v);
  return eqJson(norm(a), norm(b));
};
const eqPadded = /** @param {any} x @param {any} y */ (x, y) => {
  const xs = Array.isArray(x) ? x : [];
  const ys = Array.isArray(y) ? y : [];
  return xs.length === ys.length && xs.every(/** @param {any} v @param {any} i */ (v, i) => v === ys[i]);
};
// Frozen zero installs: still Arrays, so eqBytes treats them identically
// to the fresh literals they replace (read-only compare, never mutated).
const ZERO_TIME_SWITCHES = Object.freeze([0, 0, 0, 0, 0]);
const ZERO_EVENT_COSTUME = Object.freeze(new Array(36).fill(0));
const ZERO_TIMELINE_SEL = Object.freeze([0, 0]);
const sameStrict = /** @param {any} key */ (key) => /** @param {any} a @param {any} b */ (a, b) => a[key] === b[key];
const sameByteLane = /** @param {any} key */ (key) => /** @param {any} a @param {any} b */ (a, b) => eqBytes(a[key], b[key]);
const samePaddedLane = /** @param {any} key */ (key) => /** @param {any} a @param {any} b */ (a, b) => eqPadded(a[key], b[key]);
const sameJsonLane = /** @param {any} key */ (key) => /** @param {any} a @param {any} b */ (a, b) => eqJson(a[key], b[key]);
const sameEntriesLane = /** @param {any} key */ (key) => /** @param {any} a @param {any} b */ (a, b) => eqEntries(a[key], b[key]);
const sameOptionalBytes = /** @param {any} key @param {any} fallback */ (key, fallback) => /** @param {any} a @param {any} b */ (a, b) => (a[key] === undefined && b[key] === undefined) || eqBytes(a[key] ?? fallback, b[key] ?? fallback);
// Lane rules in original drift order. Notes: `itemSlots` is the 16 x s16
// Item record — exact equality over padded cells (-1 = free), absent on
// both sides is the same zero-filled install. A legacy record without
// `epBuyPart4` is the zero install (byte 0). `passChar4` holds signed s16
// cells (op40 bulk-clears to -1), so identity is exact element equality
// over the 165-cell block. `kgame4` [p4-H10] V2-D1 is object identity over
// the KGame record cells (play-time u64 + id-36 all-clear byte).
const CHECKPOINT_DIFF_RULES = /** @type {any} */ (Object.freeze([
  ['mapId', sameStrict('mapId')],
  ['eventBytes', sameByteLane('eventBytes')],
  ['itemSlots', samePaddedLane('itemSlots')],
  ['heroChar', sameStrict('heroChar')],
  ['epBuyPart4', /** @param {any} a @param {any} b */ (a, b) => (a.epBuyPart4 ?? 0) === (b.epBuyPart4 ?? 0)],
  ['passCharBytes4', samePaddedLane('passCharBytes4')],
  ['insTimerB4', sameJsonLane('insTimerB4')],
  ['situBytes4', sameByteLane('situBytes4')],
  ['situBBytes', /** @param {any} a @param {any} b */ (a, b) => eqBytes(a.situBBytes ?? a.situBBytes4, b.situBBytes ?? b.situBBytes4)],
  ['charBytes4', sameByteLane('charBytes4')],
  ['charMirrorBytes4', sameByteLane('charMirrorBytes4')],
  ['keywordBytes4', sameByteLane('keywordBytes4')],
  ['profileBytes4', sameByteLane('profileBytes4')],
  ['paramBytes4', sameByteLane('paramBytes4')],
  ['endings', sameByteLane('endings')],
  ['menuBytes', sameByteLane('menuBytes')],
  ['saveByte4', sameStrict('saveByte4')],
  ['showTitleBusy4', sameStrict('showTitleBusy4')],
  ['insTimer4', sameJsonLane('insTimer4')],
  ['timerLatch4', sameStrict('timerLatch4')],
  ['objSwitch4', sameEntriesLane('objSwitch4')],
  ['objMotion4', sameEntriesLane('objMotion4')],
  ['passChar4', sameByteLane('passChar4')],
  ['timeSwitches4', sameOptionalBytes('timeSwitches4', ZERO_TIME_SWITCHES)],
  ['eventCostume4', /** @param {any} a @param {any} b */ (a, b) => eqBytes(a.eventCostume4 ?? ZERO_EVENT_COSTUME, b.eventCostume4 ?? ZERO_EVENT_COSTUME)],
  ['timelineSel4', sameOptionalBytes('timelineSel4', ZERO_TIMELINE_SEL)],
  ['opaqueDGameBytes', sameByteLane('opaqueDGameBytes')],
  ['opaqueCommonBytes', sameByteLane('opaqueCommonBytes')],
  ['kgame4', sameJsonLane('kgame4')],
]));

/**
 * Lane-by-lane drift between two checkpoints (or two live exports).
 * Returns the list of lane names that differ — empty means byte-identical
 * in every bank that matters. Pure; used by the unit round-trip and the
 * headless `drift:` line (which must stay verbatim-stable).
 */
/** @param {any} a @param {any} b */
export function diffRoP4Checkpoint(a, b) {
  if (!a || !b) return ['missing-side'];
  const drift = [];
  for (const [name, same] of CHECKPOINT_DIFF_RULES) {
    if (!same(a, b)) drift.push(name);
  }
  return drift;
}

/** Verbatim-stable drift report line for logs and the headless oracle. */
/** @param {any} a @param {any} b */
export function driftLineFor(a, b) {
  const drift = diffRoP4Checkpoint(a, b);
  return drift.length === 0 ? 'drift: none' : `drift: ${drift.join(',')}`;
}
