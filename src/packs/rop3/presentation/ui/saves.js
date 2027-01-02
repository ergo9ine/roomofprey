// @ts-check
/* RoP3 host ADAPTER — SAVE STORAGE (the ONLY localStorage touchpoint for
 *  game pack 3).
 *
 * Transport over the pure native codec src/game/rop3/saves3.js: the 1099-byte
 * "dg_u" run record + the 32-byte "it_e" item bag + the 202-byte "kg_h"
 * persistent meta bank (all three inside ONE run envelope), keyed under the
 * PACK-3 storage namespace frozen in src/game/registry.js
 * (`ROP3_PACK.storage` — never the RoP1/RoP2 keys). Byte records are stored as
 * hex so a corrupt write can never masquerade as a valid record; the codec
 * stays the single layout authority (never re-typed here).
 *
 * The native trio is ONE unit: `GameData_isLoadGDExist @0x4d53c` calls
 * MX_sdGetSize on kg_h, dg_u AND it_e and only reports a save when ALL THREE
 * exist — so the probe AND the loader here refuse any envelope missing a
 * record half (that is exactly the empty-bag defect RoP2 shipped: "at" saved
 * and restored while "ia" was decoded-then-thrown-away; see
 * tests/rop3-saves.test.js apply-loads EVERY decoded record).
 *
 * ctx fields: storage ({getItem/setItem/removeItem} — default: lazy
 * globalThis.localStorage), storageKeys (default: ROP3_PACK.storage).
 * ctx.session SEAM (all optional, guarded, same shape as the RoP2 adapter):
 *  saveGameState() -> { game, profile, item } objects shaped for the codecs:
 *    game = the dg_u projection, item = { itemSlots }, profile = the kg_h
 *    projection built by projectProfileSave (codec field names with LIVE
 *    bank values — never the {version,endings,options} profile object, which
 *    shares no codec key and encodes as 202 zero bytes; see the seam fix
 *    note in .analysis/packs23/rop3-save-fix.md).
 *  installRunSave(decoded, { full })  — after applyLoad AND applyItemLoad ran
 *      on the live state (the "kg_h"/"dg_u" banks and the "it_e" bag all land
 *      there, before any handoff), the host performs the map-load handoff
 *      here (entry rebuilds the RUN_SAVE_NOT_PERSISTED containers).
 *
 * Dataset keys: rop3SaveHasRun ('1'/'0'), rop3SaveStored, rop3SaveLoaded,
 * rop3SaveError, rop3SaveProfile (endings CSV from the profile envelope).
 */
import {
  encodeProfileSave, decodeProfileSave, encodeRunSave, decodeRunSave, applyLoad,
  encodeItemSave, decodeItemSave, applyItemLoad, defaultProfileSave, isCollItemRop3,
  PROFILE_SAVE_BYTES, PROFILE_SAVE_FIELD_BY_NAME, setMissionSwitchRoP3,
  RUN_SAVE_BYTES, ITEM_SAVE_BYTES, RECORD_NAMES,
  ROP3_SAVED_LANES, OPT_RECORD_NAME, OPT_SAVE_BYTES, OPT_FIRST_CELLS, encodeOptSave, decodeOptSave, migrateLegacyOptionLane,
} from '../../domain/saves.js';
import { ROP3_PACK } from '../../../../game/packs/rop3-pack.js';
import { safeBrowserStorage } from '../../../../storage/safe-storage.js';
import { createRoP3SaveStorage } from './save-storage.js';
import { computeRoP3CompPercent } from '../../domain/checkpoint.js';
import { makePublisher, callSeam as callSeamBase, jsonCap } from '../../../../platform/shell/surface-contract.js';
import {
  createRoP3QuickSaveMachine, SAVE_STEP, SAVE_STATE,
  QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE,
} from './quick-save.js';

/** @type {any} */
const callSeam = callSeamBase;

const NATIVE_RUN_FORMAT = 'roomofprey3-native-save-v1';
const SV_ANSWER_COUNT = 10;
const DEFAULT_SV_ANSWER = 7;

/**
 * @param {any} raw
 * @param {any} fallback
 * @returns {any}
 */
function normalizeSvAnswers(raw, fallback = DEFAULT_SV_ANSWER) {
  const out = new Array(SV_ANSWER_COUNT).fill(fallback);
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < Math.min(raw.length, SV_ANSWER_COUNT); i += 1) {
    const v = raw[i];
    out[i] = Number.isInteger(v) ? ((v << 24) >> 24) : fallback;
  }
  return out;
}

/**
 * @param {any} values
 * @param {any} size
 * @returns {any}
 */
function numericBank(values, size) {
  return Array.isArray(values) && values.length === size && values.every(Number.isInteger);
}

/**
 * @param {any} env
 * @returns {any}
 */
function validCashRecord(env) {
  return env && !env.corrupt && env.format === 'rop3-c_d'
    && numericBank(env.cash, 5) && numericBank(env.collItem, 4)
    && (env.svAnswers === undefined || numericBank(env.svAnswers, SV_ANSWER_COUNT));
}

/**
 * @param {any} prev
 * @param {any} _
 * @returns {any}
 */
function cashRecord(prev, { cash, collItem, svAnswers }) {
  if (prev && !validCashRecord(prev)) throw new Error('rop3 saves: cannot update unreadable c_d');
  const next = {
    format: 'rop3-c_d',
    version: 1,
    cash: (cash ?? prev?.cash ?? [0, 0, 0, 0, 0]).slice(0, 5),
    collItem: (collItem ?? prev?.collItem ?? [0, 0, 0, 0]).slice(0, 4),
    svAnswers: normalizeSvAnswers(svAnswers ?? prev?.svAnswers),
  };
  if (!validCashRecord(next)) throw new Error('rop3 saves: invalid c_d');
  return next;
}

/**
 * @param {any} readEnvelope
 * @param {any} cashKey
 * @returns {any}
 */
function readCashRecord(readEnvelope, cashKey) {
  const env = readEnvelope(cashKey);
  const ok = validCashRecord(env);
  return {
    ...(env && !ok ? { readFailed: true } : {}),
    cash: ok ? env.cash.slice(0, 5) : [0, 0, 0, 0, 0],
    collItem: ok ? env.collItem.slice(0, 4) : [0, 0, 0, 0],
    svAnswers: normalizeSvAnswers(ok && Array.isArray(env.svAnswers) ? env.svAnswers : null),
  };
}

/**
 * @param {any} endings
 * @returns {any}
 */
function validEndings(endings) {
  return numericBank(endings, 4) && endings.every((/** @type {any} */ n) => n >= 0 && n <= 255);
}

/**
 * @param {any} env
 * @param {any} format
 * @returns {any}
 */
function validGallery(env, format) {
  return env && !env.corrupt && env.format === format && Array.isArray(env.options) && validEndings(env.endings);
}

/**
 * @param {any} readEnvelope
 * @param {any} profileKey
 * @param {any} profileFormat
 * @returns {any}
 */
function readProfileRecord(readEnvelope, profileKey, profileFormat) {
  const env = readEnvelope(profileKey);
  if (validGallery(env, profileFormat)) {
    return { options: [...env.options], endings: [...env.endings], via: 'profile' };
  }
  const d = defaultProfileSave();
  return { options: [5, 1, 1, 4, 0, 1, 0], endings: [...d.endSwitchBytes], via: 'default' };
}

/**
 * @param {any} record
 * @param {any} size
 * @returns {any}
 */
function validHex(record, size) {
  return typeof record === 'string' && record.length === size * 2 && !/[^0-9a-f]/i.test(record);
}

// A collection or cash write can legitimately precede the first full save.
// Keep every existing lane intact and refuse to treat an unreadable one as absent.
/**
 * @param {any} env
 * @returns {any}
 */
function runForUpdate(env) {
  if (env && (env.corrupt || env.format !== NATIVE_RUN_FORMAT
    || ('kg_h' in env && !validHex(env.kg_h, PROFILE_SAVE_BYTES))
    || ('dg_u' in env && !validHex(env.dg_u, RUN_SAVE_BYTES))
    || ('it_e' in env && !validHex(env.it_e, ITEM_SAVE_BYTES)))) {
    throw new Error('rop3 saves: cannot update unreadable run');
  }
  return { ...env, format: NATIVE_RUN_FORMAT, savedAtMs: Date.now() };
}

/**
 * @param {any} readEnvelope
 * @param {any} runKey
 * @returns {any}
 */
function hasValidRunEnvelope(readEnvelope, runKey) {
  const env = readEnvelope(runKey);
  // Native GameData_isLoadGDExist @0x4d53c: all THREE of kg_h/dg_u/it_e must
  // exist (each size >= 0) before a continue is offered. A run envelope
  // missing any half can never be continued honestly.
  return !!env && !env.corrupt && env.format === NATIVE_RUN_FORMAT
    && validHex(env.kg_h, PROFILE_SAVE_BYTES)
    && validHex(env.dg_u, RUN_SAVE_BYTES)
    && validHex(env.it_e, ITEM_SAVE_BYTES);
}

/**
 * @param {any} _
 * @returns {any}
 */
function buildSavesStatus({ mounted, hasRun, runKey, profileKey, quickSave }) {
  return {
    mounted,
    hasRun,
    keys: { runKey, profileKey },
    sizes: { kg_h: PROFILE_SAVE_BYTES, dg_u: RUN_SAVE_BYTES, it_e: ITEM_SAVE_BYTES },
    saveStep: quickSave ? quickSave.saveStep : 0,
    quickSaveState: quickSave ? quickSave.quickSaveState : 0,
    quickSavePopup: !!quickSave?.popup,
  };
}

/**
 * @param {any} storage
 * @param {any} publish
 * @param {any} keysToDelete
 * @returns {any}
 */
function clearAdapterStorage(storage, publish, keysToDelete) {
  if (!storage) return false;
  try {
    for (const k of keysToDelete) storage.removeItem(k);
  } catch { return false; }
  publish('rop3SaveHasRun', '0');
  publish('rop3SaveProfile', '');
  return true;
}

/**
 * @param {any} ctx
 * @param {any} adapter
 * @param {any} publish
 * @returns {any}
 */
function makeRoP3QuickSave(ctx, adapter, publish) {
  return createRoP3QuickSaveMachine({
    saves: {
      saveRun: () => adapter.saveRun(),
      flushCollectionSave: () => adapter.flushCollectionSave(),
    },
    session: ctx.session,
    publish,
    textFor: (/** @type {any} */ id) => rop3SysNoticeText(ctx, id),
    doneWidth: () => {
      if (typeof ctx.lcdWidth === 'function') return ctx.lcdWidth();
      const w = ctx.canvas?.width;
      return Number.isFinite(w) ? w : null;
    },
    onDispatchKey: typeof ctx.onSysDispatchKey === 'function' ? ctx.onSysDispatchKey : (ctx.onDispatchKey ?? null),
    currentRow: typeof ctx.getCurrentSysRow === 'function' ? ctx.getCurrentSysRow : (ctx.currentRow ?? 1),
    policy: ctx.policy ?? null,
  });
}

/**
 * @param {any} bytes
 * @returns {any}
 */
const toHex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');
/**
 * @param {any} hex
 * @returns {any}
 */
function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new RangeError(`rop3 saves: not a hex record (${String(hex).slice(0, 16)}…)`);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** One record half: exact hex width check (never a silent truncation). */
/**
 * @param {any} value
 * @param {any} bytes
 * @param {any} label
 * @returns {any}
 */
function expectHex(value, bytes, label) {
  if (typeof value !== 'string' || value.length !== bytes * 2) {
    throw new RangeError(`rop3 saves: run envelope carries no ${bytes}-byte "${label}" record — refusing a load that would silently install half a run`);
  }
  return value;
}

/* ------------------------- kg_h seam projection (WRITE side) --------------- */
/*
 * Build the codec-shaped `kg_h` source object from the LIVE session banks.
 * This is the write half of the pack-3 save seam fix (field map:
 * `.analysis/packs23/rop3-save-fix.md`): the codec (`saves3.js`) is
 * byte-exact against `GameData_saveKGameData @0x4e714` and reads the 18
 * `PROFILE_SAVE_FIELDS` names, so the seam must hand it those names with
 * live values — never the `{version, endings, options}` profile object
 * (which shares no key and encoded as 202 zero bytes).
 *
 * Live sources (every one verified against the VM read path):
 *  clearCnt <- game.clearCount (`_unlockEnding` section-2 cascade);
 *  endSwitchBytes <- profile.endings (cond `switchEnd` reads it);
 *  missionSwitchBytes <- game.swMissionBytes (MissionMenu shell reads it);
 *  profileSwitchBytes <- game.swProfileBytes (op102/103 guard reads it);
 *  selectSwitchBytes <- game.swSelectBytes (cond `selectSwitchEq` reads it);
 *  keywordSwitchBytes <- game.swKeywordBytes (cond `keywordSwitchEq` reads it);
 *  compPercent <- RECOMPUTED from the live collection banks
 *    (`computeRoP3CompPercent`: CollMain_checkCompPercent @0x8dd94, native
 *    right before every saveKGameData write) — the carried game.compPercent
 *    cell is never the save value (D2);
 *  saveCnt/invenCnt/timeLCnt/rankFlag <- game.* (save-lanes build D6:
 *    carried cells; the VM does not recompute them — no incSaveCnt wiring,
 *    no rank clock — but it OWNS and persists them);
 *  rankFrameTimeMs/playTimeMs/rankTimeMs <- game.* (D6/D8: carried i64 cells;
 *    `session.gameTimeMs` accrues only on select waits so it is NOT
 *    `_lPlayTime` and is never read here);
 *  listUpCharBytes/showCharBytes/miniMapBytes <- game.* (D7: carried banks).
 * padC9 is native pad (always 0). Widths and the lane list come from the codec
 * (`PROFILE_SAVE_FIELD_BY_NAME` + `ROP3_SAVED_LANES` — read, never re-typed
 * here); a projection that drops a lane throws instead of encoding a half.
 * Returns a FRESH object on every call (the adapter's applyLoad mutates its
 * bundle, which must never be live state).
 */
/**
 * @param {any} game
 * @param {any} profile
 * @returns {any}
 */
export function projectProfileSave(game, profile) {
  const g = (game !== null && typeof game === 'object') ? game : {};
  const p = (profile !== null && typeof profile === 'object') ? profile : {};
    /**
   * @param {any} name
   * @returns {any}
   */
  const widthOf = (name) => PROFILE_SAVE_FIELD_BY_NAME[name].width;
    /**
   * @param {any} value
   * @param {any} width
   * @returns {any}
   */
  const bankOf = (value, width) => {
    const out = new Array(width).fill(0);
    if (Array.isArray(value)) {
      for (let i = 0; i < Math.min(value.length, width); i += 1) {
        const b = value[i];
        out[i] = (Number.isInteger(b) && b >= 0 && b <= 255) ? b : 0;
      }
    } else if (value instanceof Uint8Array) {
      for (let i = 0; i < Math.min(value.length, width); i += 1) out[i] = value[i];
    }
    return out;
  };
  const clearCnt = (Number.isInteger(g.clearCount) && g.clearCount >= 0 && g.clearCount <= 255)
    ? g.clearCount : 0;
    /**
   * @param {any} value
   * @returns {any}
   */
  const u8Of = (value) => (Number.isInteger(value) && value >= 0 && value <= 255 ? value : 0);
    /**
   * @param {any} value
   * @returns {any}
   */
  const i64Of = (value) => {
    if (typeof value === 'bigint') {
      return (value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= -BigInt(Number.MAX_SAFE_INTEGER))
        ? Number(value) : 0;
    }
    return Number.isSafeInteger(value) ? value : 0;
  };
  const out = {
    clearCnt,
    saveCnt: u8Of(g.saveCnt),
    invenCnt: u8Of(g.invenCnt),
    timeLCnt: u8Of(g.timeLCnt),
    // D2: the native recomputes _iCompPercent from the live collection banks
    // immediately before every save (GameData_saveKGameData @0x4e774 ->
    // CollMain_checkCompPercent @0x8dd94: floor(100*sum/360) over
    // profile/keyword/end/mission). The carried g.compPercent cell is NEVER
    // the save value (a freshly earned ending would save as the stale 0).
    compPercent: computeRoP3CompPercent(g, p),
    rankFlag: u8Of(g.rankFlag),
    rankFrameTimeMs: i64Of(g.rankFrameTimeMs),
    endSwitchBytes: bankOf(p.endings, widthOf('endSwitchBytes')),
    missionSwitchBytes: bankOf(g.swMissionBytes, widthOf('missionSwitchBytes')),
    listUpCharBytes: bankOf(g.listUpCharBytes, widthOf('listUpCharBytes')),
    profileSwitchBytes: bankOf(g.swProfileBytes, widthOf('profileSwitchBytes')),
    selectSwitchBytes: bankOf(g.swSelectBytes, widthOf('selectSwitchBytes')),
    keywordSwitchBytes: bankOf(g.swKeywordBytes, widthOf('keywordSwitchBytes')),
    showCharBytes: bankOf(g.showCharBytes, widthOf('showCharBytes')),
    miniMapBytes: bankOf(g.miniMapBytes, widthOf('miniMapBytes')),
    playTimeMs: i64Of(g.playTimeMs),
    rankTimeMs: i64Of(g.rankTimeMs),
    padC9: 0, // native pad
  };
  // The seam-key contract: the projection covers every kg_h lane the codec
  // owns (a future lane added to ROP3_SAVED_LANES without a source here fails
  // loudly instead of encoding a dropped field).
  for (const lane of ROP3_SAVED_LANES) {
    if (lane.record !== RECORD_NAMES.kg) continue;
    if (!(lane.name in out)) {
      throw new Error(`rop3 saves: projection dropped kg_h lane ${lane.name} (seam-key drift)`);
    }
  }
  return out;
}

/* ------------------------- kg_h seam landing (READ side) ------------------- */
/*
 * Land a decoded `kg_h` record onto the keys gameplay actually reads (the
 * read half of the seam fix). The codec's `applyLoad` writes codec names
 * onto `profile.*SwitchBytes` keys the VM never consults; this lands on:
 *  profile.endings <- OR-merge of endSwitchBytes (bits only ever turn on:
 *    the profile envelope is the port's endings owner, so a wholesale memcpy
 *    would relock post-save unlocks and the next envelope write would persist
 *    the damage — the merge matches the codebase's own mergeProfileEndings
 *    policy; native memcpys because native has a single store);
 *  game.swMissionBytes / swProfileBytes / swSelectBytes / swKeywordBytes <-
 *    wholesale copies (their ONLY persistence is this record);
 *  game.clearCount <- clearCnt (the `_iClearCnt` analog);
 *  game.saveCnt/invenCnt/timeLCnt/compPercent/rankFlag <- u8 counters (D6),
 *  game.rankFrameTimeMs/playTimeMs/rankTimeMs <- i64 cells (D6/D8), and
 *  game.listUpCharBytes/showCharBytes/miniMapBytes <- carried banks (D7),
 *  all wholesale (their ONLY persistence is this record, same rationale as
 *  the sw* banks). padC9 is native pad and is never landed.
 * Runs in BOTH load modes: native `loadKGameData @0x4dcb8` restores kg_h on
 * continue AND on restart-keep-meta.
 * Mutates and returns { game, profile }. Throws on a malformed record
 * (fail closed; the app landing wraps this in try/catch).
 */
/**
 * @param {any} game
 * @param {any} profile
 * @param {any} decoded
 * @param {any} _
 * @returns {any}
 */
export function applyProfileSave(game, profile, decoded, { full } = {}) {
  void full; // kg_h lands in both modes (native loadKGameData in both)
  if (game === null || typeof game !== 'object') throw new TypeError('applyProfileSave: game state object required');
  if (profile === null || typeof profile !== 'object') throw new TypeError('applyProfileSave: profile object required');
  if (decoded === null || typeof decoded !== 'object') throw new TypeError('applyProfileSave: decoded kg_h object required');
    /**
   * @param {any} name
   * @returns {any}
   */
  const widthOf = (name) => PROFILE_SAVE_FIELD_BY_NAME[name].width;
    /**
   * @param {any} name
   * @returns {any}
   */
  const requireBank = (name) => {
    const value = decoded[name];
    if (!Array.isArray(value) || value.length !== widthOf(name)) {
      throw new TypeError(`applyProfileSave: decoded ${name} must be exactly ${widthOf(name)} bytes`);
    }
    for (const b of value) {
      if (!Number.isInteger(b) || b < 0 || b > 255) {
        throw new TypeError(`applyProfileSave: decoded ${name} must hold u8 bytes`);
      }
    }
    return [...value];
  };
  // Endings: OR-merge onto the live bank (never clear a live bit).
  const rec = requireBank('endSwitchBytes');
  if (!Array.isArray(profile.endings) || profile.endings.length !== widthOf('endSwitchBytes')) {
    profile.endings = new Array(widthOf('endSwitchBytes')).fill(0);
  }
  for (let i = 0; i < rec.length; i += 1) {
    profile.endings[i] = ((profile.endings[i] | 0) | rec[i]) & 0xff;
  }
  game.swMissionBytes = requireBank('missionSwitchBytes');
  game.swProfileBytes = requireBank('profileSwitchBytes');
  game.swSelectBytes = requireBank('selectSwitchBytes');
  game.swKeywordBytes = requireBank('keywordSwitchBytes');
    /**
   * @param {any} name
   * @returns {any}
   */
  const requireU8 = (name) => {
    const value = decoded[name];
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new TypeError(`applyProfileSave: decoded ${name} must be a u8`);
    }
    return value;
  };
    /**
   * @param {any} name
   * @returns {any}
   */
  const requireI64 = (name) => {
    const value = decoded[name];
    if (!Number.isSafeInteger(value)) {
      throw new TypeError(`applyProfileSave: decoded ${name} must be a safe-integer ms count`);
    }
    return value;
  };
  game.clearCount = requireU8('clearCnt');
  game.saveCnt = requireU8('saveCnt');
  game.invenCnt = requireU8('invenCnt');
  game.timeLCnt = requireU8('timeLCnt');
  game.compPercent = requireU8('compPercent');
  game.rankFlag = requireU8('rankFlag');
  game.rankFrameTimeMs = requireI64('rankFrameTimeMs');
  game.playTimeMs = requireI64('playTimeMs');
  game.rankTimeMs = requireI64('rankTimeMs');
  game.listUpCharBytes = requireBank('listUpCharBytes');
  game.showCharBytes = requireBank('showCharBytes');
  game.miniMapBytes = requireBank('miniMapBytes');
  return { game, profile };
}

/* MenuFrame_setPopupMsg @0x7750c prints word `id` of t/T_SYS (bank 0): the v6 bank
 *  reads 0x10 저장중, 0x11 저장완료, 0x12 컬렉션 저장중, 0x13 컬렉션 저장완료,
 *  0x14 특전 루트에서는 저장 불가. A host without staged content keeps a blank word. */
/**
 * @param {any} ctx
 * @param {any} id
 * @returns {any}
 */
function rop3SysNoticeText(ctx, id) {
  const content = typeof ctx.content === 'function' ? ctx.content() : null;
  const bank = content?.textBanks?.['t/T_SYS'];
  const v = (bank?.entries ?? bank)?.[id];
  return typeof v === 'string' ? v : '';
}

// op95 may have persisted the gallery just before the save popup was closed.
// Recover only real ending IDs and the rewards that follow unconditionally
// from DI_05. Patch the bytes in place so play/rank time and padding survive.
/**
 * @param {any} kgHex
 * @param {any} gallery
 * @param {any} sections
 * @returns {any}
 */
function repairCollection(kgHex, gallery, sections) {
  const bytes = kgHex ? fromHex(kgHex) : new Uint8Array(PROFILE_SAVE_BYTES);
  const kg = /** @type {any} */ (decodeProfileSave(bytes));
  const endings = [...kg.endSwitchBytes];
  const bank = {
    swMissionBytes: kg.missionSwitchBytes,
    swKeywordBytes: kg.keywordSwitchBytes,
    swProfileBytes: kg.profileSwitchBytes,
  };
  let changed = false;
  for (let id = 0; id < 30; id += 1) {
    const slot = id >> 3;
    const bit = 1 << (id & 7);
    const other = gallery?.endings[slot] ?? 0;
    if (!((endings[slot] | other) & bit)) continue;
    if ((endings[slot] ^ other) & bit) changed = true;
    endings[slot] |= bit;
    const section = sections[id];
    const mission = [4, 5, 14][section];
    if (mission !== undefined && setMissionSwitchRoP3(bank, mission, 1)) changed = true;
    if (section === 2 && kg.clearCnt === 0) {
      bytes[PROFILE_SAVE_FIELD_BY_NAME.clearCnt.offset] = 1;
      changed = true;
    }
  }
  if (!changed) return null;
  bytes.set(endings, PROFILE_SAVE_FIELD_BY_NAME.endSwitchBytes.offset);
  bytes.set(kg.missionSwitchBytes, PROFILE_SAVE_FIELD_BY_NAME.missionSwitchBytes.offset);
  bytes[PROFILE_SAVE_FIELD_BY_NAME.compPercent.offset] = computeRoP3CompPercent(bank, { endings });
  return toHex(bytes);
}

/**
 * @param {any} ctx
 * @param {any} keys
 * @param {any} io
 * @param {any} publish
 * @returns {any}
 */
function createGalleryAccess(ctx, keys, io, publish) {
  const { readEnvelope, writeEnvelope, writePair } = io;
  const { profileKey, runKey } = keys;
    /**
   * @returns {any}
   */
  function readGallery() {
    const prev = readEnvelope(profileKey);
    if (prev && !validGallery(prev, keys.profileFormat)) throw new Error('rop3 saves: cannot update unreadable gallery');
    return prev;
  }

  // A queued op95 effect can follow a transient read failure. Keep the bits on
  // disk even if this session did not import them. Only a fresh run may clear.
    /**
   * @param {any} profile
   * @returns {any}
   */
  function saveProfile(profile) {
    try {
      const p = profile ?? callSeam(ctx.session, 'saveProfileState');
      if (!validEndings(p?.endings)) throw new Error('rop3 saves: profile object with endings[] required');
      const prev = readGallery();
      const endings = p.endings.map((/** @type {any} */ byte, /** @type {any} */ i) => byte | (prev?.endings[i] ?? 0));
      endings[3] &= 0x3f;
      const ok = writeEnvelope(profileKey, {
        format: keys.profileFormat, version: 1, options: [...(p.options ?? prev?.options ?? [])], endings,
      });
      if (ok) publish('rop3SaveProfile', endings.join(','));
      return ok;
    } catch (error) {
      publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
      return false;
    }
  }

    /**
   * @param {any} run
   * @param {any} profile
   * @param {any} _
   * @returns {any}
   */
  function writeGallery(run, profile, { reset = false } = {}) {
    const prev = readGallery();
    if (prev && !reset) run.kg_h = repairCollection(run.kg_h, prev, ctx.endSections ?? []) ?? run.kg_h;
    const gallery = {
      format: keys.profileFormat, version: 1,
      options: profile?.options ?? prev?.options ?? [5, 1, 1, 4, 0, 1, 0],
      endings: /** @type {any} */ (decodeProfileSave(fromHex(run.kg_h))).endSwitchBytes,
    };
    gallery.endings[3] &= 0x3f;
    // On a clean device there is no second record to reset.
    if (!prev && !profile && !gallery.endings.some(Boolean)) return writeEnvelope(runKey, run);
    writePair(run, profileKey, gallery);
    publish('rop3SaveProfile', gallery.endings.join(','));
    return true;
  }

    /**
   * @returns {any}
   */
  function storedRun() {
    const env = readEnvelope(runKey);
    const gallery = readEnvelope(profileKey);
    if (!gallery && !ctx.endSections) return env;
    if (gallery && !validGallery(gallery, keys.profileFormat)) return env;
    let result = env;
    try {
      const run = runForUpdate(env);
      const repair = repairCollection(run.kg_h, gallery, ctx.endSections ?? []);
      if (!repair) return env;
      result = { ...run, kg_h: repair };
      writeGallery(result, gallery);
    } catch (error) {
      publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
    }
    return result;
  }
  return { readGallery, saveProfile, writeGallery, storedRun };
}

/**
 * @param {any} storageKeys
 * @returns {any}
 */
function saveKeys(storageKeys) {
  const { savePrefix, profileKey, profileFormat } = { ...ROP3_PACK.storage, ...storageKeys };
  return {
    profileKey, profileFormat, runKey: savePrefix + 'run', optKey: savePrefix + OPT_RECORD_NAME,
    cashKey: savePrefix + 'c_d', pendingKey: savePrefix + 'pending',
  };
}

/**
 * @param {any} _
 * @returns {any}
 */
function createProgressSaves({ ctx, io, keys, gallery, publish, hasRunSave }) {
  const { readEnvelope, writeEnvelope } = io;
  const { writeGallery } = gallery;
  const { runKey } = keys;
  return {
    /* Native GameData_saveType(0) @0x4f144: saveKGameData + saveDGameData +
     *  saveItemData — the whole trio in ONE envelope.
     *  [p3-G3] The arm @0x4f180 RUNS GameData_incSaveCnt @0x4f0fc FIRST (the
     *  counter then rides this save's kg_h — cap 0x1D, mission 6 at exactly
     *  30), so the manual write goes through the session's incSaveCnt seam
     *  BEFORE the state projection; a host without the seam fails loudly,
     *  never silently skips the counter. */
        /**
     */
    saveRun() {
      if (typeof ctx.session?.incSaveCnt !== 'function') {
        publish('rop3SaveError', 'rop3 saves: session seam incSaveCnt MISSING (GameData_incSaveCnt @0x4f0fc must run inside saveType(0) @0x4f180)');
        return false;
      }
      try { ctx.session.incSaveCnt(); } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return false;
      }
      // saveKGameData @0x4e874/@0x4e8d8: the PlaytimeForRank clamp (and the
      // clearCnt==1 rank copy) fold back into the LIVE clocks.
      callSeam(ctx.session, 'foldPlaytimeForSave');
      const bundle = callSeam(ctx.session, 'saveGameState');
      if (!bundle || !bundle.game) {
        publish('rop3SaveError', 'rop3 saves: saveGameState seam missing');
        return false;
      }
      try {
        const kg = encodeProfileSave(bundle.profile ?? {});
        const dg = encodeRunSave(bundle.game);
        const it = encodeItemSave(bundle.item ?? bundle.game);
        const ok = writeEnvelope(runKey, {
          format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(),
          kg_h: toHex(kg), dg_u: toHex(dg), it_e: toHex(it),
        });
        if (ok) {
          publish('rop3SaveStored',
            `${PROFILE_SAVE_BYTES}+${RUN_SAVE_BYTES}+${ITEM_SAVE_BYTES}B@${runKey}`);
        }
        publish('rop3SaveHasRun', ok || hasRunSave() ? '1' : '0');
        return ok;
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return false;
      }
    },
    /* Native COLLECTION save — `QuickSave_OnMsgOpen(1)` -> `SysMenu_ProcessSave`
     *  step 2 -> `GameData_saveType(3) @0x4f170` -> `GameData_saveKGameData`
     *  @0x4e714: the 202-byte `kg_h` meta bank ONLY. The dead run's `dg_u`/`it_e`
     *  checkpoint is deliberately NOT clobbered (a gameover must not turn the
     *  death state into a continue target). `kg_h` lands from the live seam with
     *  `compPercent` recomputed by `computeRoP3CompPercent` (native @0x4e774).
     *  The port's `{endings,options}` profile envelope is the pack-3 owner of
     *  the gallery bits, so it is flushed here too (RoP1/RoP2 mirror policy). */
        /**
     * @param {any} profile
     */
    flushCollectionSave(profile) {
      callSeam(ctx.session, 'foldPlaytimeForSave', { pause: false }); // saveKGameData @0x4e874/@0x4e8d8
      const bundle = callSeam(ctx.session, 'saveGameState');
      if (!bundle || !bundle.game) {
        publish('rop3SaveError', 'rop3 saves: saveGameState seam missing');
        return false;
      }
      try {
        const kg = encodeProfileSave(bundle.profile ?? {});
        const out = runForUpdate(readEnvelope(runKey));
        out.kg_h = toHex(kg);
        if (!writeGallery(out, profile ?? callSeam(ctx.session, 'saveProfileState'))) return false;
        publish('rop3SaveStored', `${PROFILE_SAVE_BYTES}B@${runKey} (collection kg_h)`);
        publish('rop3SaveHasRun', hasRunSave() ? '1' : '0');
        return true;
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return false;
      }
    },
    hasRunSave,
        /**
     */
    canStartWithoutSave() {
      const env = readEnvelope(runKey);
      if (!env) return true;
      try { return !runForUpdate(env).dg_u; } catch { return false; }
    },
  };
}

/**
 * @param {any} _
 * @returns {any}
 */
function createRewardSaves({ ctx, io, keys, publish, hasRunSave }) {
  const { readEnvelope, writeEnvelope, writePair } = io;
  const { runKey, cashKey } = keys;
  return {
    /* `GameData_saveType(2)` — CollMain_Proc state 5 @0x8dae8 `mov r0,#2; bl @0x4f144`
     *  (state := 6 @0x8daf0). Table slot @0x4f15c -> case @0x4f168: saveCashData
     *  @0x4e2b0, saveItemData @0x4e34c, then the case-3 tail @0x4f170-@0x4f174 `pop;
     *  b GameData_saveKGameData @0x4e714` — cash + item + K and NO incSaveCnt (that is
     *  case 0 @0x4f180 alone; Unicorn: saveType(2) -> saveCashData, saveItemData,
     *  saveKGameData). The reward legs set the mission bit first (0x10/0x11/0x12), so
     *  the K leg is what persists it. The it_e bag and kg_h land in the run envelope
     *  with the stored dg_u kept (a lone it_e/kg_h never makes a continue target:
     *  isLoadGDExist @0x4d53c needs all three). kg_h comes from the LIVE seam like the
     *  scripted saveType(3) leg (flushCollectionSave): saveKGameData's clamp-fold
     *  (@0x4e868/@0x4e874), then the 18-lane projection with compPercent recomputed
     *  (@0x4e774). The cash record's _switchCash / _switchCollItem cells ride the
     *  pack-3 JSON lane (`<prefix>c_d`). Without the seam nothing is written. */
        /**
     * @param {any} _
     */
    saveCollectionReward({ itemSlots, cash, collItem, svAnswers }) {
      try {
        callSeam(ctx.session, 'foldPlaytimeForSave', { pause: false }); // saveKGameData @0x4e874/@0x4e8d8
        const bundle = callSeam(ctx.session, 'saveGameState');
        if (!bundle || !bundle.profile) {
          publish('rop3SaveError', 'rop3 saves: saveGameState seam missing (saveType(2) K leg @0x4f170)');
          return false;
        }
        const kgHex = toHex(encodeProfileSave(bundle.profile));
        const itHex = toHex(encodeItemSave({ itemSlots }));
        const out = runForUpdate(readEnvelope(runKey));
        out.it_e = itHex;
        out.kg_h = kgHex;
        writePair(out, cashKey, cashRecord(readEnvelope(cashKey), { cash, collItem, svAnswers }));
        publish('rop3SaveCollReward', `${itemSlots.length}:${[...collItem].join('')}`);
        publish('rop3SaveHasRun', hasRunSave() ? '1' : '0');
        return true;
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return false;
      }
    },
    /* `GameData_saveType(1) @0x4f194` — the purchase-completion save
     *  (MTX_Result_CB @0x7f9d4 / Network_buyComp @0x7f70c run
     *  setCashSwitch(sel,1) then saveType(1)): saveCashData @0x4e2b0 +
     *  saveItemData @0x4e34c, no kg_h and no incSaveCnt. Case 1 @0x4f194 has no K leg
     *  (Unicorn: saveType(1) -> saveCashData, saveItemData), unlike saveType(2). */
        /**
     * @param {any} _
     */
    saveCashPurchase({ itemSlots, cash, collItem, svAnswers }) {
      try {
        const out = runForUpdate(readEnvelope(runKey));
        // itemSlots === null means the caller has NO live inventory
        // snapshot: the stored it_e is preserved, never replaced with
        // an invented empty bag (native saveItemData writes live RAM).
        if (itemSlots != null) out.it_e = toHex(encodeItemSave({ itemSlots }));
        writePair(out, cashKey, cashRecord(readEnvelope(cashKey), { cash, collItem, svAnswers }));
        publish('rop3SavePurchase', `${itemSlots == null ? 'keep' : itemSlots.length}:${[...collItem].join('')}`);
        return true;
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return false;
      }
    },
    /* GameData_saveCashData @0x4e2b0: persist the c_d lane without writing it_e/run. */
        /**
     * @param {any} _
     */
    saveCashData({ cash, collItem, svAnswers } = {}) {
      try {
        return writeEnvelope(cashKey, cashRecord(readEnvelope(cashKey), { cash, collItem, svAnswers }));
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return false;
      }
    },
    /** GameData_loadCashData analog: the c_d lane (zeros on a fresh profile; svAnswers defaults to [7 x 10]). */
        /**
     */
    loadCashData() { return readCashRecord(readEnvelope, cashKey); },
  };
}

/**
 * @param {any} _
 * @returns {any}
 */
function createStartSaves({ ctx, io, keys, gallery, publish, hasRunSave }) {
  const { readEnvelope, writeEnvelope } = io;
  const { readGallery, writeGallery, storedRun } = gallery;
  const { runKey } = keys;
  return {
    /* [rop3-parity-lifecycle] Decode the stored trio WITHOUT installing it
     *  (StartMenu_initVal @0x8eed8 probes isExistDGData/isExistKGData and
     *  reads the records for the start-menu RAM). Returns { hasKg, hasDg,
     *  profile|null, run|null, item|null }; corrupt halves read as absent. */
        /**
     */
    peekStoredRun() {
      const env = storedRun();
      /** @type {any} */
      const out = { hasKg: false, hasDg: false, profile: null, run: null, item: null };
      if (!env) return out;
      try {
        runForUpdate(env);
        if (typeof env.kg_h === 'string' && env.kg_h.length === PROFILE_SAVE_BYTES * 2) {
          out.profile = decodeProfileSave(fromHex(env.kg_h)); out.hasKg = true;
        }
        if (typeof env.dg_u === 'string' && env.dg_u.length === RUN_SAVE_BYTES * 2) {
          out.run = decodeRunSave(fromHex(env.dg_u)); out.hasDg = true;
        }
        if (typeof env.it_e === 'string' && env.it_e.length === ITEM_SAVE_BYTES * 2) {
          out.item = decodeItemSave(fromHex(env.it_e));
        }
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return { ...out, readFailed: true };
      }
      return out;
    },
    /* GameData_loadDataType modes 0/3 @0x4e99c-@0x4e9a0 (and the mode-1 no-save
     *  fallback): loadItemData @0x4dc50 (MX_sdLoadData "it_e" -> the RAM bag), then
     *  initItemData @0x4d5a4 — record present -> Item_removeAllExceptCollItem @0x69680
     *  (166..169, order kept); absent -> Item_createItem @0x6943c (empty). Returns the
     *  bag the fresh run opens with, as u8 types. Reads ONLY the it_e half (native
     *  loads no other record here). Unicorn: stored [a6,05,a9,20,a7] -> [a6,a9,a7].
     *  Absent / foreign / corrupt -> [] (a corrupt half also publishes rop3SaveError;
     *  native would load the bytes and filter them — the port fails closed). Never
     *  writes. */
        /**
     * @param {any} _
     */
    freshRunBag({ requireReadable = false } = {}) {
      const env = readEnvelope(runKey);
      if (requireReadable) {
        runForUpdate(env);
        readGallery();
      }
      if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT) return [];
      if (typeof env.it_e !== 'string' || env.it_e.length !== ITEM_SAVE_BYTES * 2) return [];
      try {
        return decodeItemSave(fromHex(env.it_e)).itemSlots.filter((t) => isCollItemRop3(t));
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return [];
      }
    },
    /* [rop3-parity-lifecycle] The run-start writes of `GameData_loadDataType`:
     *  modes 0/3 (@0x4e9a4-@0x4e9b0) write dg_u + kg_h + it_e from the fresh
     *  RAM (`withKg: true`); mode 2 (@0x4e960/@0x4e968) writes it_e + dg_u
     *  only — kg_h stays exactly as stored (`withKg: false`). No incSaveCnt
     *  (that is saveType(0) @0x4f180 only). */
        /**
     * @param {any} _
     */
    writeFreshRun({ withKg } = {}) {
      if (typeof withKg !== 'boolean') throw new TypeError('writeFreshRun: options.withKg must be an explicit boolean');
      // GameData_loadDataType modes 0/3 @0x4e98c-@0x4e9a8 call PlaytimeInit
      // (bank := 0) and then saveKGameData DIRECTLY; neither pauses the play
      // clock, so the fresh record keeps the running latch (+0x68 untouched).
      if (withKg) callSeam(ctx.session, 'foldPlaytimeForSave', { pause: false });
      const bundle = callSeam(ctx.session, 'saveGameState');
      if (!bundle || !bundle.game) {
        publish('rop3SaveError', 'rop3 saves: saveGameState seam missing');
        return false;
      }
      try {
        let kgHex = null;
        if (withKg) {
          kgHex = toHex(encodeProfileSave(bundle.profile ?? {}));
        } else {
          const base = runForUpdate(readEnvelope(runKey));
          if (!base || typeof base.kg_h !== 'string' || base.kg_h.length !== PROFILE_SAVE_BYTES * 2) {
            publish('rop3SaveError', 'rop3 saves: mode-2 write needs the stored kg_h (refusing to fabricate one)');
            return false;
          }
          kgHex = base.kg_h;
        }
        const dg = encodeRunSave(bundle.game);
        const it = encodeItemSave(bundle.item ?? bundle.game);
        const run = {
          format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(),
          kg_h: kgHex, dg_u: toHex(dg), it_e: toHex(it),
        };
        const ok = withKg ? writeGallery(run, callSeam(ctx.session, 'saveProfileState'), { reset: true }) : writeEnvelope(runKey, run);
        if (ok) publish('rop3SaveStored', `${withKg ? 'kg+' : ''}dg+it fresh run@${runKey}`);
        publish('rop3SaveHasRun', hasRunSave() ? '1' : '0');
        return ok;
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return false;
      }
    },
  };
}

/**
 * @param {any} _
 * @returns {any}
 */
function createRunLoads({ ctx, io, keys, gallery, publish }) {
  const { open } = io;
  const { storedRun } = gallery;
  const { runKey } = keys;
  return {
    /* Native GameData_loadDataType branches (mode table @0x4e940): full
     *  (mode 1 Continue, @0x4e96c) vs restart-keeping-meta (mode 2, @0x4e950:
     *  kg_h restored, dg_u re-initialised, bag filtered to coll 166..169).
     *  Installs EVERY decoded record — applyLoad for kg_h+dg_u and
     *  applyItemLoad for it_e — BEFORE any handoff, and decodes ALL THREE
     *  hex halves before mutating anything: a corrupt record installs
     *  NOTHING (returns null with rop3SaveError published, live state
     *  untouched). */
        /**
     * @param {any} _
     */
    loadRun({ full = true, handoff = true } = {}) {
      const env = storedRun();
      if (!env) return null;
      if (env.corrupt || env.format !== NATIVE_RUN_FORMAT) {
        publish('rop3SaveError', 'rop3 saves: run envelope corrupt/foreign format');
        return null;
      }
      try {
        const kg = fromHex(expectHex(env.kg_h, PROFILE_SAVE_BYTES, RECORD_NAMES.kg));
        const dg = fromHex(expectHex(env.dg_u, RUN_SAVE_BYTES, RECORD_NAMES.dg));
        const it = fromHex(expectHex(env.it_e, ITEM_SAVE_BYTES, RECORD_NAMES.it));
        // Decode ALL THREE records BEFORE mutating anything: any malformed
        // half fails closed here, so the live state is never left with a
        // half-installed run or a silently empty bag.
        const decoded = {
          profile: decodeProfileSave(kg),
          run: decodeRunSave(dg),
          item: decodeItemSave(it),
        };
        const bundle = callSeam(ctx.session, 'saveGameState');
        if (bundle && bundle.game && bundle.profile) {
          applyLoad(bundle.game, bundle.profile, { profile: kg, run: full ? dg : undefined }, { full });
          applyItemLoad(bundle.game, it, { full });
        }
        publish('rop3SaveLoaded', `${full ? 'full' : 'restart'}:${RUN_SAVE_BYTES}B`);
        // [P3-S21-10] loadRun({ handoff:false }) restores the records only;
        // the driver then calls installRunSave explicitly so the LoadFrame lw3
        // map/Render handoff can be awaited on the next host frame.
        if (handoff !== false) callSeam(ctx.session, 'installRunSave', decoded, { full });
        return decoded;
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return null;
      }
    },
    /* [P3-S21-10] ContinueMenu_KeyPressed @0x8f258..@0x8f268 runs
     *  loadDataType(1) and LoadFrame_setLoadWhat(3); setLoadWhat @0x6d750 only
     *  stores the request and installs LoadFrame_Process/Render. The host's
     *  installRunSave stages the map handoff for the next timer frame
     *  (LoadFrame_Process @0x6d964 lw3) and returns its promise. */
        /**
     * @param {any} decoded
     * @param {any} options
     */
    installRunSave(decoded, options = { full: true }) {
      return callSeam(ctx.session, 'installRunSave', decoded, options);
    },
        /**
     */
    clearRun() {
      try { open().removeItem(runKey); } catch { return false; }
      publish('rop3SaveHasRun', '0');
      return true;
    },
  };
}

/**
 * @param {any} ctx
 * @returns {any}
 */
export function createRoP3SavesAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const keys = saveKeys(ctx.storageKeys);
  const { runKey, profileKey, optKey, cashKey, pendingKey } = keys;
    /**
   * @returns {any}
   */
  const storageOf = () => safeBrowserStorage(ctx.storage);
  const state = { mounted: false };

  const io = createRoP3SaveStorage(storageOf, publish, keys);
  const { readEnvelope, writeEnvelope } = io;
  const gallery = createGalleryAccess(ctx, keys, io, publish);

    /**
   * @returns {any}
   */
  const hasRunSave = () => hasValidRunEnvelope(readEnvelope, runKey);
  const records = { ctx, io, keys, gallery, publish, hasRunSave };

  /** @type {any} */
  let quickSave = null;

    /**
   * @returns {any}
   */
  const status = () => buildSavesStatus({ mounted: state.mounted, hasRun: hasRunSave(), runKey, profileKey, quickSave });

  const adapter = Object.freeze({
    surface: 'saves',
        /**
     */
    mount() {
      state.mounted = true;
      publish('rop3SaveHasRun', hasRunSave() ? '1' : '0');
      return true;
    },
    ...createProgressSaves(records),
    ...createRewardSaves(records),
    ...createStartSaves(records),
    ...createRunLoads(records),
    saveProfile: gallery.saveProfile,
    /* GameData_saveOptData @0x4e228 (GameData_saveType(4) @0x4f17c): the
     *  11-byte "o_g" record (ten _iOptionSel cells + _iDidAgreeSmsCnt). */
        /**
     * @param {any} opt
     */
    saveOptData(opt) {
      try {
        const bytes = encodeOptSave(opt);
        const ok = writeEnvelope(optKey, { format: 'rop3-o_g', version: 1, o_g: toHex(bytes) });
        if (ok) publish('rop3SaveOpt', [...bytes].join(','));
        return ok;
      } catch (error) {
        publish('rop3SaveError', String(/** @type {any} */ (error)?.message ?? error));
        return false;
      }
    },
    /* GameData_loadOptData @0x4dbac: the "o_g" bytes, else (first boot) the
     *  migrated pre-native profile lane — written back as "o_g" once — else
     *  GameData_initOptData @0x4d4e0 (setFirst cells, written as native does
     *  through GameData_saveType(4) @0x53dfc). */
        /**
     */
    loadOptData() {
      const env = readEnvelope(optKey);
      if (env && !env.corrupt && env.format === 'rop3-o_g' && typeof env.o_g === 'string' && env.o_g.length === OPT_SAVE_BYTES * 2) {
        try {
          const bytes = fromHex(env.o_g);
          return { ...decodeOptSave(bytes), via: 'o_g' };
        } catch { /* expected: corrupt opt record falls through to initOptData */ }
      }
      const prof = readEnvelope(profileKey);
      const legacy = prof && !prof.corrupt && prof.format === keys.profileFormat && Array.isArray(prof.options) ? prof.options : null;
      const sel = legacy ? migrateLegacyOptionLane(legacy) : [...OPT_FIRST_CELLS];
      const out = { sel, didAgreeSmsCnt: 0, via: legacy ? 'migrated' : 'default' };
      if (!env?.readFailed && !prof?.readFailed) this.saveOptData(out);
      return out;
    },
        /**
     */
    loadProfile() { return readProfileRecord(readEnvelope, profileKey, keys.profileFormat); },
        /**
     */
    clearAll() { return clearAdapterStorage(storageOf(), publish, [pendingKey, runKey, profileKey, optKey, cashKey]); },
        /**
     * @param {any} effect
     */
    requestQuickSave(effect) { return quickSave.requestQuickSave(effect); },
    // SysMenu_OnMsgOpen @0x555e8-@0x555f4: both save words are zeroed on
    // every entry, cancelling a notice parked by the CLR bypass.
        /**
     */
    sysMenuOpen() { return quickSave.sysMenuOpen(); },
        /**
     */
    processSave() { return quickSave.processSave(); },
    /* [S15-07] A canvas tap on the notice: manual saves latch the touch until
     *  the render that reaches step 1 (SysMenu_checkTouchPoint @0x55cf8 runs
     *  after SysMenu_ProcessSave); scripted saves keep the immediate
     *  QuickSave_checkTouchPoint @0x52444 swallow. */
        /**
     * @param {any} lx
     * @param {any} ly
     * @param {any} act
     */
    tap(lx, ly, act) { return quickSave.tap(lx, ly, act); },
        /** @returns {any} */
    get saveStep() { return quickSave.saveStep; },
        /** @returns {any} */
    get quickSaveState() { return quickSave.quickSaveState; },
        /** @returns {any} */
    get quickSavePopup() { return quickSave.popup; },
        /** @returns {any} */
    get quickSave() { return quickSave; },
        /** @returns {any} */
    get pendingTouch() { return quickSave.pendingTouch; },
        /** @returns {any} */
    get pendingPoint() { return quickSave.pendingPoint; },
        /**
     */
    advanceSave() { return quickSave.advanceSave(); },
        /**
     * @param {any} fn
     */
    consumePendingTouch(fn) { return quickSave.consumePendingTouch(fn); },
    /* [S08-V01-STALE-ACT] A popup-closed press superseded the retained
     *  manual-save point (stuOnEvent @0x8fc5c overwrites the live act on every
     *  press): void the older snapshot so the render consumes the touch once. */
        /**
     */
    supersedePendingTouch() { return quickSave.supersedePendingTouch(); },
        /**
     * @param {any} dtMs
     */
    tick(dtMs) { return quickSave.tick(dtMs); },
        /**
     */
    paint() { return null; },
        /**
     */
    handlePointer() { return null; },
        /**
     */
    handleClientPointer() { return null; },
        /**
     * @param {any} key
     */
    handleKey(key) {
      if (quickSave.popup) return quickSave.handleKey(key);
      return null;
    },
        /**
     */
    resetQuickSave() {
      quickSave.reset();
      return true;
    },
        /**
     */
    dismiss() {
      if (quickSave.popup) return quickSave.dismiss();
      return false;
    },
        /**
     */
    unmount() { state.mounted = false; return true; },
    status,
    // Pure codec mirror for the harness:
    envelopeKeys: Object.freeze({ runKey, profileKey }),
        /**
     */
    json() { return jsonCap(status()); },
  });

  // [p3-G3] The machine gets BOTH native writers: saveRun = saveType(0)
  // (incSaveCnt + trio) and flushCollectionSave = saveType(3) @0x4f170
  // (kg_h ONLY) for the scripted arm, plus the live lcdW supplier for the
  // done-popup width (@0x53264 `ldrsh r2,[r3,#0x4c]`) and the t/T_SYS word supplier.
  quickSave = makeRoP3QuickSave(ctx, adapter, publish);

  return adapter;
}

export {
  createRoP3QuickSaveMachine, requestRoP3QuickSave,
  SAVE_STEP, SAVE_STATE,
  QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE,
} from './quick-save.js';
