/** RoP3 host ADAPTER — SAVE STORAGE (the ONLY localStorage touchpoint for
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
  PROFILE_SAVE_BYTES, PROFILE_SAVE_FIELD_BY_NAME,
  RUN_SAVE_BYTES, ITEM_SAVE_BYTES, RECORD_NAMES,
  ROP3_SAVED_LANES, OPT_RECORD_NAME, OPT_SAVE_BYTES, OPT_FIRST_CELLS, encodeOptSave, decodeOptSave, migrateLegacyOptionLane,
} from '../core/saves.js';
import { ROP3_PACK } from '../../../game/registry.js';
import { safeBrowserStorage } from '../../../storage/safe-storage.js';
import { computeRoP3CompPercent } from '../core/checkpoint.js';
import { makePublisher, callSeam, jsonCap } from '../../../platform/shell/surface-contract.js';
import {
  createRoP3QuickSaveMachine, SAVE_STEP, SAVE_STATE,
  QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE,
} from './quicksave.js';

const NATIVE_RUN_FORMAT = 'roomofprey3-native-save-v1';
const SV_ANSWER_COUNT = 10;
const DEFAULT_SV_ANSWER = 7;

function normalizeSvAnswers(raw, fallback = DEFAULT_SV_ANSWER) {
  const out = new Array(SV_ANSWER_COUNT).fill(fallback);
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < Math.min(raw.length, SV_ANSWER_COUNT); i += 1) {
    const v = raw[i];
    out[i] = Number.isInteger(v) ? ((v << 24) >> 24) : fallback;
  }
  return out;
}

function persistCashRecord(readEnvelope, writeEnvelope, cashKey, { cash, collItem, svAnswers }) {
  let resolvedSv;
  if (Array.isArray(svAnswers)) {
    resolvedSv = normalizeSvAnswers(svAnswers);
  } else {
    const prev = readEnvelope(cashKey);
    resolvedSv = normalizeSvAnswers(prev && !prev.corrupt ? prev.svAnswers : null);
  }
  return writeEnvelope(cashKey, {
    format: 'rop3-c_d',
    version: 1,
    cash: [...cash],
    collItem: [...collItem],
    svAnswers: resolvedSv,
  });
}

function readCashRecord(readEnvelope, cashKey) {
  const env = readEnvelope(cashKey);
  const ok = env && !env.corrupt && Array.isArray(env.cash) && Array.isArray(env.collItem);
  return {
    cash: ok ? env.cash.slice(0, 5) : [0, 0, 0, 0, 0],
    collItem: ok ? env.collItem.slice(0, 4) : [0, 0, 0, 0],
    svAnswers: normalizeSvAnswers(ok && Array.isArray(env.svAnswers) ? env.svAnswers : null),
  };
}

function readProfileRecord(readEnvelope, profileKey, profileFormat) {
  const env = readEnvelope(profileKey);
  if (env && !env.corrupt && env.format === profileFormat
    && Array.isArray(env.options) && Array.isArray(env.endings)) {
    return { options: [...env.options], endings: [...env.endings], via: 'profile' };
  }
  const d = defaultProfileSave();
  return { options: [5, 1, 1, 4, 0, 1, 0], endings: [...d.endSwitchBytes], via: 'default' };
}

function hasValidRunEnvelope(readEnvelope, runKey) {
  const env = readEnvelope(runKey);
  // Native GameData_isLoadGDExist @0x4d53c: all THREE of kg_h/dg_u/it_e must
  // exist (each size >= 0) before a continue is offered. A run envelope
  // missing any half can never be continued honestly.
  return !!env && !env.corrupt && env.format === NATIVE_RUN_FORMAT
    && typeof env.kg_h === 'string' && env.kg_h.length === PROFILE_SAVE_BYTES * 2
    && typeof env.dg_u === 'string' && env.dg_u.length === RUN_SAVE_BYTES * 2
    && typeof env.it_e === 'string' && env.it_e.length === ITEM_SAVE_BYTES * 2;
}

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

function clearAdapterStorage(storage, publish, keysToDelete) {
  if (!storage) return false;
  try {
    for (const k of keysToDelete) storage.removeItem(k);
  } catch { return false; }
  publish('rop3SaveHasRun', '0');
  publish('rop3SaveProfile', '');
  return true;
}

function makeRoP3QuickSave(ctx, adapter, publish) {
  return createRoP3QuickSaveMachine({
    saves: {
      saveRun: () => adapter.saveRun(),
      flushCollectionSave: () => adapter.flushCollectionSave(),
    },
    session: ctx.session,
    publish,
    textFor: (id) => rop3SysNoticeText(ctx, id),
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

const toHex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');
function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new RangeError(`rop3 saves: not a hex record (${String(hex).slice(0, 16)}…)`);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** One record half: exact hex width check (never a silent truncation). */
function expectHex(value, bytes, label) {
  if (typeof value !== 'string' || value.length !== bytes * 2) {
    throw new RangeError(`rop3 saves: run envelope carries no ${bytes}-byte "${label}" record — refusing a load that would silently install half a run`);
  }
  return value;
}

/* ------------------------- kg_h seam projection (WRITE side) --------------- */
/**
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
export function projectProfileSave(game, profile) {
  const g = (game !== null && typeof game === 'object') ? game : {};
  const p = (profile !== null && typeof profile === 'object') ? profile : {};
  const widthOf = (name) => PROFILE_SAVE_FIELD_BY_NAME[name].width;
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
  const u8Of = (value) => (Number.isInteger(value) && value >= 0 && value <= 255 ? value : 0);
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
/**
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
export function applyProfileSave(game, profile, decoded, { full } = {}) {
  void full; // kg_h lands in both modes (native loadKGameData in both)
  if (game === null || typeof game !== 'object') throw new TypeError('applyProfileSave: game state object required');
  if (profile === null || typeof profile !== 'object') throw new TypeError('applyProfileSave: profile object required');
  if (decoded === null || typeof decoded !== 'object') throw new TypeError('applyProfileSave: decoded kg_h object required');
  const widthOf = (name) => PROFILE_SAVE_FIELD_BY_NAME[name].width;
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
  const requireU8 = (name) => {
    const value = decoded[name];
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new TypeError(`applyProfileSave: decoded ${name} must be a u8`);
    }
    return value;
  };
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

/** MenuFrame_setPopupMsg @0x7750c prints word `id` of t/T_SYS (bank 0): the v6 bank
 *  reads 0x10 저장중, 0x11 저장완료, 0x12 컬렉션 저장중, 0x13 컬렉션 저장완료,
 *  0x14 특전 루트에서는 저장 불가. A host without staged content keeps a blank word. */
function rop3SysNoticeText(ctx, id) {
  const content = typeof ctx.content === 'function' ? ctx.content() : null;
  const bank = content?.textBanks?.['t/T_SYS'];
  const v = (bank?.entries ?? bank)?.[id];
  return typeof v === 'string' ? v : '';
}

function readStorageEnvelope(storageOf, publish, key) {
  const storage = storageOf();
  if (!storage) return null;
  let raw = null;
  try { raw = storage.getItem(key); } catch (error) { publish('rop3SaveError', String(error?.message ?? error)); return null; }
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return { corrupt: true }; }
}

function writeStorageEnvelope(storageOf, publish, key, envelope) {
  const storage = storageOf();
  if (!storage) { publish('rop3SaveError', 'rop3 saves: no storage available'); return false; }
  try {
    storage.setItem(key, JSON.stringify(envelope)); // ORIGINAL-BUG P3-S15-V02: a rejected write reports false here, but SysMenu_ProcessSave ignores every saveType return (MX_sdSaveData -1101 @0x2f470-0x2f47c) and still shows 저장완료.
    return true;
  } catch (error) {
    publish('rop3SaveError', String(error?.message ?? error));
    return false;
  }
}

export function createRoP3SavesAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const keys = { ...ROP3_PACK.storage, ...(ctx.storageKeys ?? {}) };
  const runKey = `${keys.savePrefix}run`; // roomofprey3.save.run — the native ONE-slot trio
  const profileKey = keys.profileKey;     // roomofprey3.profile
  const optKey = `${keys.savePrefix}${OPT_RECORD_NAME}`; // roomofprey3.save.o_g — the native options record
  const cashKey = `${keys.savePrefix}c_d`; // roomofprey3.save.c_d — native cash/collItem/svAnswers record
  const storageOf = () => safeBrowserStorage(ctx.storage);
  const state = { mounted: false };

  const readEnvelope = (key) => readStorageEnvelope(storageOf, publish, key);
  const writeEnvelope = (key, envelope) => writeStorageEnvelope(storageOf, publish, key, envelope);

  const hasRunSave = () => hasValidRunEnvelope(readEnvelope, runKey);

  let quickSave = null;

  const status = () => buildSavesStatus({ mounted: state.mounted, hasRun: hasRunSave(), runKey, profileKey, quickSave });

  const adapter = Object.freeze({
    surface: 'saves',
    mount() {
      state.mounted = true;
      publish('rop3SaveHasRun', hasRunSave() ? '1' : '0');
      return true;
    },
    /** Native GameData_saveType(0) @0x4f144: saveKGameData + saveDGameData +
     *  saveItemData — the whole trio in ONE envelope.
     *  [p3-G3] The arm @0x4f180 RUNS GameData_incSaveCnt @0x4f0fc FIRST (the
     *  counter then rides this save's kg_h — cap 0x1D, mission 6 at exactly
     *  30), so the manual write goes through the session's incSaveCnt seam
     *  BEFORE the state projection; a host without the seam fails loudly,
     *  never silently skips the counter. */
    saveRun() {
      if (typeof ctx.session?.incSaveCnt !== 'function') {
        publish('rop3SaveError', 'rop3 saves: session seam incSaveCnt MISSING (GameData_incSaveCnt @0x4f0fc must run inside saveType(0) @0x4f180)');
        return false;
      }
      try { ctx.session.incSaveCnt(); } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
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
        publish('rop3SaveHasRun', ok ? '1' : '0');
        return ok;
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return false;
      }
    },
    /** Native COLLECTION save — `QuickSave_OnMsgOpen(1)` -> `SysMenu_ProcessSave`
     *  step 2 -> `GameData_saveType(3) @0x4f170` -> `GameData_saveKGameData`
     *  @0x4e714: the 202-byte `kg_h` meta bank ONLY. The dead run's `dg_u`/`it_e`
     *  checkpoint is deliberately NOT clobbered (a gameover must not turn the
     *  death state into a continue target). `kg_h` lands from the live seam with
     *  `compPercent` recomputed by `computeRoP3CompPercent` (native @0x4e774).
     *  The port's `{endings,options}` profile envelope is the pack-3 owner of
     *  the gallery bits, so it is flushed here too (RoP1/RoP2 mirror policy). */
    flushCollectionSave(profile) {
      callSeam(ctx.session, 'foldPlaytimeForSave', { pause: false }); // saveKGameData @0x4e874/@0x4e8d8
      const bundle = callSeam(ctx.session, 'saveGameState');
      if (!bundle || !bundle.game) {
        publish('rop3SaveError', 'rop3 saves: saveGameState seam missing');
        return false;
      }
      let okKg = false;
      try {
        const kg = encodeProfileSave(bundle.profile ?? {});
        const env = readEnvelope(runKey);
        const base = (env && !env.corrupt && env.format === NATIVE_RUN_FORMAT) ? env : null;
        const out = { format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(), kg_h: toHex(kg) };
        // Preserve the live run half when it exists; never fabricate a
        // checkpoint (isLoadGDExist @0x4d53c still requires all three records).
        if (base && typeof base.dg_u === 'string' && typeof base.it_e === 'string') {
          out.dg_u = base.dg_u;
          out.it_e = base.it_e;
        }
        okKg = writeEnvelope(runKey, out);
        if (okKg) publish('rop3SaveStored', `${PROFILE_SAVE_BYTES}B@${runKey} (collection kg_h)`);
        publish('rop3SaveHasRun', hasRunSave() ? '1' : '0');
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return false;
      }
      const okProfile = this.saveProfile(profile ?? callSeam(ctx.session, 'saveProfileState'));
      return okKg && okProfile;
    },
    hasRunSave,
    /** `GameData_saveType(2)` — CollMain_Proc state 5 @0x8dae8 `mov r0,#2; bl @0x4f144`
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
        const env = readEnvelope(runKey);
        const base = (env && !env.corrupt && env.format === NATIVE_RUN_FORMAT) ? env : {};
        const out = { ...base, format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(), it_e: itHex, kg_h: kgHex };
        delete out.corrupt;
        const okRun = writeEnvelope(runKey, out);
        const okCash = persistCashRecord(readEnvelope, writeEnvelope, cashKey, { cash, collItem, svAnswers });
        publish('rop3SaveCollReward', `${itemSlots.length}:${[...collItem].join('')}`);
        publish('rop3SaveHasRun', hasRunSave() ? '1' : '0');
        return okRun && okCash;
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return false;
      }
    },
    /** `GameData_saveType(1) @0x4f194` — the purchase-completion save
     *  (MTX_Result_CB @0x7f9d4 / Network_buyComp @0x7f70c run
     *  setCashSwitch(sel,1) then saveType(1)): saveCashData @0x4e2b0 +
     *  saveItemData @0x4e34c, no kg_h and no incSaveCnt. Case 1 @0x4f194 has no K leg
     *  (Unicorn: saveType(1) -> saveCashData, saveItemData), unlike saveType(2). */
    saveCashPurchase({ itemSlots, cash, collItem, svAnswers }) {
      try {
        const env = readEnvelope(runKey);
        const base = (env && !env.corrupt && env.format === NATIVE_RUN_FORMAT) ? env : {};
        const out = { ...base, format: NATIVE_RUN_FORMAT, savedAtMs: Date.now() };
        // itemSlots === null means the caller has NO live inventory
        // snapshot: the stored it_e is preserved, never replaced with
        // an invented empty bag (native saveItemData writes live RAM).
        if (itemSlots != null) out.it_e = toHex(encodeItemSave({ itemSlots }));
        delete out.corrupt;
        const okIt = writeEnvelope(runKey, out);
        const okCash = persistCashRecord(readEnvelope, writeEnvelope, cashKey, { cash, collItem, svAnswers });
        publish('rop3SavePurchase', `${itemSlots == null ? 'keep' : itemSlots.length}:${[...collItem].join('')}`);
        return okIt && okCash;
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return false;
      }
    },
    /** GameData_saveCashData @0x4e2b0: persist the c_d lane without writing it_e/run. */
    saveCashData({ cash, collItem, svAnswers } = {}) {
      try {
        const prev = this.loadCashData();
        return persistCashRecord(readEnvelope, writeEnvelope, cashKey, {
          cash: Array.isArray(cash) ? cash.slice(0, 5) : prev.cash,
          collItem: Array.isArray(collItem) ? collItem.slice(0, 4) : prev.collItem,
          svAnswers,
        });
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return false;
      }
    },
    /** GameData_loadCashData analog: the c_d lane (zeros on a fresh profile; svAnswers defaults to [7 x 10]). */
    loadCashData() { return readCashRecord(readEnvelope, cashKey); },
    /** [rop3-parity-lifecycle] Decode the stored trio WITHOUT installing it
     *  (StartMenu_initVal @0x8eed8 probes isExistDGData/isExistKGData and
     *  reads the records for the start-menu RAM). Returns { hasKg, hasDg,
     *  profile|null, run|null, item|null }; corrupt halves read as absent. */
    peekStoredRun() {
      const env = readEnvelope(runKey);
      const out = { hasKg: false, hasDg: false, profile: null, run: null, item: null };
      if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT) return out;
      try {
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
        publish('rop3SaveError', String(error?.message ?? error));
      }
      return out;
    },
    /** GameData_loadDataType modes 0/3 @0x4e99c-@0x4e9a0 (and the mode-1 no-save
     *  fallback): loadItemData @0x4dc50 (MX_sdLoadData "it_e" -> the RAM bag), then
     *  initItemData @0x4d5a4 — record present -> Item_removeAllExceptCollItem @0x69680
     *  (166..169, order kept); absent -> Item_createItem @0x6943c (empty). Returns the
     *  bag the fresh run opens with, as u8 types. Reads ONLY the it_e half (native
     *  loads no other record here). Unicorn: stored [a6,05,a9,20,a7] -> [a6,a9,a7].
     *  Absent / foreign / corrupt -> [] (a corrupt half also publishes rop3SaveError;
     *  native would load the bytes and filter them — the port fails closed). Never
     *  writes. */
    freshRunBag() {
      const env = readEnvelope(runKey);
      if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT) return [];
      if (typeof env.it_e !== 'string' || env.it_e.length !== ITEM_SAVE_BYTES * 2) return [];
      try {
        return decodeItemSave(fromHex(env.it_e)).itemSlots.filter((t) => isCollItemRop3(t));
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return [];
      }
    },
    /** [rop3-parity-lifecycle] The run-start writes of `GameData_loadDataType`:
     *  modes 0/3 (@0x4e9a4-@0x4e9b0) write dg_u + kg_h + it_e from the fresh
     *  RAM (`withKg: true`); mode 2 (@0x4e960/@0x4e968) writes it_e + dg_u
     *  only — kg_h stays exactly as stored (`withKg: false`). No incSaveCnt
     *  (that is saveType(0) @0x4f180 only). */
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
          const env = readEnvelope(runKey);
          const base = (env && !env.corrupt && env.format === NATIVE_RUN_FORMAT) ? env : null;
          if (!base || typeof base.kg_h !== 'string' || base.kg_h.length !== PROFILE_SAVE_BYTES * 2) {
            publish('rop3SaveError', 'rop3 saves: mode-2 write needs the stored kg_h (refusing to fabricate one)');
            return false;
          }
          kgHex = base.kg_h;
        }
        const dg = encodeRunSave(bundle.game);
        const it = encodeItemSave(bundle.item ?? bundle.game);
        const ok = writeEnvelope(runKey, {
          format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(),
          kg_h: kgHex, dg_u: toHex(dg), it_e: toHex(it),
        });
        if (ok) publish('rop3SaveStored', `${withKg ? 'kg+' : ''}dg+it fresh run@${runKey}`);
        publish('rop3SaveHasRun', hasRunSave() ? '1' : '0');
        return ok;
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return false;
      }
    },
    /** Native GameData_loadDataType branches (mode table @0x4e940): full
     *  (mode 1 Continue, @0x4e96c) vs restart-keeping-meta (mode 2, @0x4e950:
     *  kg_h restored, dg_u re-initialised, bag filtered to coll 166..169).
     *  Installs EVERY decoded record — applyLoad for kg_h+dg_u and
     *  applyItemLoad for it_e — BEFORE any handoff, and decodes ALL THREE
     *  hex halves before mutating anything: a corrupt record installs
     *  NOTHING (returns null with rop3SaveError published, live state
     *  untouched). */
    loadRun({ full = true, handoff = true } = {}) {
      const env = readEnvelope(runKey);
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
        publish('rop3SaveError', String(error?.message ?? error));
        return null;
      }
    },
    /** [P3-S21-10] ContinueMenu_KeyPressed @0x8f258..@0x8f268 runs
     *  loadDataType(1) and LoadFrame_setLoadWhat(3); setLoadWhat @0x6d750 only
     *  stores the request and installs LoadFrame_Process/Render. The host's
     *  installRunSave stages the map handoff for the next timer frame
     *  (LoadFrame_Process @0x6d964 lw3) and returns its promise. */
    installRunSave(decoded, options = { full: true }) {
      return callSeam(ctx.session, 'installRunSave', decoded, options);
    },
    clearRun() {
      const storage = storageOf();
      if (!storage) return false;
      try { storage.removeItem(runKey); } catch { return false; }
      publish('rop3SaveHasRun', '0');
      return true;
    },
    /** The browser profile envelope (RoP1/RoP2 mirror; native "kg_h" meta and
     *  the option/"sob" analog are pack-3-owned JSON here — RoP3's native
     *  options record GameData_saveOptData @0x4e228 (11 B) and cash record
     *  GameData_saveCashData @0x4e2b0 are EXCLUDED by browser-local policy,
     *  vm-runtime.md Step 35). */
    saveProfile(profile) {
      const p = profile ?? callSeam(ctx.session, 'saveProfileState');
      if (!p || !Array.isArray(p.endings)) {
        publish('rop3SaveError', 'rop3 saves: profile object with endings[] required');
        return false;
      }
      try {
        const ok = writeEnvelope(profileKey, {
          format: keys.profileFormat, version: 1,
          options: [...(p.options ?? [])], endings: [...p.endings],
        });
        publish('rop3SaveProfile', [...p.endings].join(','));
        return ok;
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return false;
      }
    },
    /** GameData_saveOptData @0x4e228 (GameData_saveType(4) @0x4f17c): the
     *  11-byte "o_g" record (ten _iOptionSel cells + _iDidAgreeSmsCnt). */
    saveOptData(opt) {
      try {
        const bytes = encodeOptSave(opt);
        const ok = writeEnvelope(optKey, { format: 'rop3-o_g', version: 1, o_g: toHex(bytes) });
        publish('rop3SaveOpt', [...bytes].join(','));
        return ok;
      } catch (error) {
        publish('rop3SaveError', String(error?.message ?? error));
        return false;
      }
    },
    /** GameData_loadOptData @0x4dbac: the "o_g" bytes, else (first boot) the
     *  migrated pre-native profile lane — written back as "o_g" once — else
     *  GameData_initOptData @0x4d4e0 (setFirst cells, written as native does
     *  through GameData_saveType(4) @0x53dfc). */
    loadOptData() {
      const env = readEnvelope(optKey);
      if (env && !env.corrupt && env.format === 'rop3-o_g' && typeof env.o_g === 'string' && env.o_g.length === OPT_SAVE_BYTES * 2) {
        try {
          const bytes = fromHex(env.o_g);
          return { ...decodeOptSave(bytes), via: 'o_g' };
        } catch { /* corrupt -> initOptData */ }
      }
      const prof = readEnvelope(profileKey);
      const legacy = prof && !prof.corrupt && prof.format === keys.profileFormat && Array.isArray(prof.options) ? prof.options : null;
      const sel = legacy ? migrateLegacyOptionLane(legacy) : [...OPT_FIRST_CELLS];
      const out = { sel, didAgreeSmsCnt: 0, via: legacy ? 'migrated' : 'default' };
      this.saveOptData(out);
      return out;
    },
    loadProfile() { return readProfileRecord(readEnvelope, profileKey, keys.profileFormat); },
    clearAll() { return clearAdapterStorage(storageOf(), publish, [runKey, profileKey, optKey, cashKey]); },
    requestQuickSave(effect) { return quickSave.requestQuickSave(effect); },
    // SysMenu_OnMsgOpen @0x555e8-@0x555f4: both save words are zeroed on
    // every entry, cancelling a notice parked by the CLR bypass.
    sysMenuOpen() { return quickSave.sysMenuOpen(); },
    processSave() { return quickSave.processSave(); },
    /** [S15-07] A canvas tap on the notice: manual saves latch the touch until
     *  the render that reaches step 1 (SysMenu_checkTouchPoint @0x55cf8 runs
     *  after SysMenu_ProcessSave); scripted saves keep the immediate
     *  QuickSave_checkTouchPoint @0x52444 swallow. */
    tap(lx, ly, act) { return quickSave.tap(lx, ly, act); },
    get saveStep() { return quickSave.saveStep; },
    get quickSaveState() { return quickSave.quickSaveState; },
    get quickSavePopup() { return quickSave.popup; },
    get quickSave() { return quickSave; },
    get pendingTouch() { return quickSave.pendingTouch; },
    get pendingPoint() { return quickSave.pendingPoint; },
    advanceSave() { return quickSave.advanceSave(); },
    consumePendingTouch(fn) { return quickSave.consumePendingTouch(fn); },
    /** [S08-V01-STALE-ACT] A popup-closed press superseded the retained
     *  manual-save point (stuOnEvent @0x8fc5c overwrites the live act on every
     *  press): void the older snapshot so the render consumes the touch once. */
    supersedePendingTouch() { return quickSave.supersedePendingTouch(); },
    tick(dtMs) { return quickSave.tick(dtMs); },
    paint() { return null; },
    handlePointer() { return null; },
    handleClientPointer() { return null; },
    handleKey(key) {
      if (quickSave.popup) return quickSave.handleKey(key);
      return null;
    },
    resetQuickSave() {
      quickSave.reset();
      return true;
    },
    dismiss() {
      if (quickSave.popup) return quickSave.dismiss();
      return false;
    },
    unmount() { state.mounted = false; return true; },
    status,
    // Pure codec mirror for the harness:
    envelopeKeys: Object.freeze({ runKey, profileKey }),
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
} from './quicksave.js';
