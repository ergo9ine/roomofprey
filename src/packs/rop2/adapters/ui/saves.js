// @ts-check
/* RoP2 host ADAPTER — SAVE STORAGE (the ONLY localStorage touchpoint for
 *  game pack 2).
 *
 * Transport over the pure native codec src/game/rop2/saves.js: the 508-byte
 * "at" run save + the 25-byte "ia" item bag ("at" envelope) and the 12-byte
 * "sob" option record (profile envelope), all keyed under the PACK-2 storage
 * namespace frozen in src/game/registry.js (`ROP2_PACK.storage` — never the
 * RoP1 keys). Byte records are stored as hex inside JSON envelopes so a
 * corrupt write can never masquerade as a valid record; the codec stays the
 * single layout authority (never re-typed here).
 *
 * ctx fields: storage ({getItem/setItem/removeItem} — default: lazy
 * globalThis.localStorage), storageKeys (default: ROP2_PACK.storage).
 *  ctx.session SEAM (all optional, guarded):
 *  saveRunRecord() -> codec-shaped run-record object (projectRoP2RunRecord;
 *      preferred by saveRun; falls back to saveGameState for stub sessions)
 *  saveGameState() -> the live game (load target for applyLoad/applyItemLoad)
 *  saveItemState() -> { itemSlots, collSwitch, pendingBagPickups? } (the
 *      web-only ROP2-B18 queue; the adapter falls back to the live game's
 *      queue when the seam does not carry it)
 *  saveProfileState() -> { options[7], endings[4], smsAgreeCount }
 *  installRunSave(decoded, { full })  — after applyLoad AND applyItemLoad ran
 *      on the live game state (mutating — the "at" banks and the "ia" bag +
 *      collSwitch both land here, before any handoff), the host performs the
 *      map-load handoff here (enterMap rebuilds RUN_SAVE_NOT_PERSISTED from
 *      the restored banks).
 *
 * Dataset keys: rop2SaveHasRun ('1'/'0'), rop2SaveStored (bytes summary),
 * rop2SaveLoaded, rop2SaveError, rop2SaveProfile (endings CSV).
 */
import {
  encodeRunSave, decodeRunSave, applyLoad, encodeItemSave, decodeItemSave, applyItemLoad,
  initForRestart, initSwitch, hasValidRunSaveData,
  encodeOptionSave, decodeOptionSave, defaultOptionSave,
  normalizePendingBagPickups,
  RUN_SAVE_BYTES, ITEM_SAVE_BYTES, OPTION_SAVE_BYTES, RECORD_NAMES, PLAYTIME_CLAMP_MS,
} from '../../domain/saves.js';
import { npcSwitchBank } from '../../domain/state.js';
import { computeCompPercent, countCollections } from '../../application/collection.js';
import { ROP2_PACK } from '../../../../game/packs/rop2-pack.js';
import { safeBrowserStorage } from '../../../../storage/safe-storage.js';
import { makePublisher, callSeam, jsonCap } from '../../../../platform/shell/surface-contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {any} RoP2SavesCtx
 * @typedef {any} RoP2SavesDeps
 * @typedef {any} RoP2SavesState
 */

const NATIVE_RUN_FORMAT = 'roomofprey2-native-save-v1';
const NATIVE_OPTION_FORMAT = 'roomofprey2-native-sob-v1';

/* ROP2-B18 (S11-R7-01): the delayed-pickup queue for a full 12-slot bag is
 *  web-only state — the native 508-byte "at" and 25-byte "ia" records have
 *  no lane for it (their byte contracts are unchanged). Patched runs carry
 *  it as ONE extra field inside the existing run envelope (no new storage
 *  key); strict-original runs never write it and never restore it, and a
 *  legacy envelope without it reads as an empty queue. Entries are
 *  validated per-entry by the codec's `normalizePendingBagPickups`, so a
 *  corrupt entry can never fabricate a delivery. Presence is gated on the
 *  B18 patch being enabled for the EFFECTIVE policy (quietly, via
 *  `isEnabled` — the VM already fires the B18 telemetry at queue/deliver
 *  time; persistence is the same patch's continuation, not a new site). */
const PENDING_BAG_PICKUPS_FIELD = 'pendingBagPickups';

/**
 * @param {any} policy
 * @returns {boolean}
 */
function b18Enabled(policy) {
  const p = resolveRoP2PatchPolicy(policy);
  return typeof p?.isEnabled === 'function' && p.isEnabled('ROP2-B18') === true;
}

/**
 * @param {any} raw
 * @param {any} policy
 * @returns {any[]}
 */
function validatedPendingBagPickups(raw, policy) {
  return b18Enabled(policy) ? normalizePendingBagPickups(raw) : [];
}

/* The envelope fragment carrying a validated queue (omitted when empty, so
 *  a successful rewrite also clears any stale field from a prior envelope). */
/**
 * @param {any} raw
 * @param {any} policy
 * @returns {any}
 */
function pendingBagPickupsField(raw, policy) {
  const queue = validatedPendingBagPickups(raw, policy);
  return queue.length > 0 ? { [PENDING_BAG_PICKUPS_FIELD]: queue } : {};
}

/* ROP2-B19 storage-read gate (quiet, like `b18Enabled`): a getItem that
 *  THREW (P2-10) is a transient refusal, never proof of absence — patched
 *  read/modify/write paths must fail closed instead of overwriting the
 *  unread record, while strict-original keeps the native load-failure arm. */
/**
 * @param {any} policy
 * @returns {boolean}
 */
function b19Enabled(policy) {
  const p = resolveRoP2PatchPolicy(policy);
  return typeof p?.isEnabled === 'function' && p.isEnabled('ROP2-B19') === true;
}

/* `_lRankTime @0x97fa8` after GameData_extern_init: 99:59:59.000, the "no
 *  rank yet" worst-time default (Unicorn probe: the forced S=4 on the
 *  missing-"at" title writes 359999000; initSwitch never touches the
 *  lane). A live run always overwrites it (New Game zeroes it @0x42888,
 *  Continue/Restart restore the record), so only the title mirror below
 *  installs it. */
const NATIVE_INIT_RANK_TIME_MS = 359999000;

/* ---------------------------------- run-record projection (the save seam) -- */

/* The raw `_switchNPC @0xa1360` bank for the record (+0x90, 251 B memcpy
 *  @0x418b4). [round-2 item 3] The live store IS that bank (`game.npcBytes`,
 *  rows keyed by the ROOM's backdrop slot exactly as `GameData_setSwitchNpc
 *  @0x4046c` keys them — every scene drawn on a room shares its rows), so the
 *  projection is the bank at full width; nothing is folded or dropped. */
/**
 * @param {any} session
 * @returns {any}
 */
export function npcBankFromContainer(session) {
  return npcSwitchBank(session?.game);
}

/* The load-side inverse: `GameData_LoadGame @0x42514` restores all 251 RAM
 *  bytes verbatim (the entry replay `GameData_setNpcObjectIdx @0x41d30` then
 *  reads them — vm-rop2 _applyLoaderReplays). Returns the live-store bank. */
/**
 * @param {any} bank
 * @returns {any}
 */
export function containerFromNpcBank(bank) {
  return npcSwitchBank(/** @type {any} */ ({ npcBytes: Array.from(bank ?? []) }));
}

/*
 * Project a live RoP2 session onto the codec-shaped 27-field run-record object
 * (`RUN_SAVE_FIELDS`, `src/game/rop2/saves.js` — read, never edited here).
 * Pure read of the session (never mutates): a FRESH object per call, so the
 * adapter's `applyLoad` can never scribble dead keys onto live state through it.
 *
 * All 27 fields are SOURCED (the six former zeros — D1-D6 of
 * `.analysis/rop2/save-seam-faithful.md` — landed as lanes; see
 * `.analysis/rop2/sweep-gameover-saves.md` §1 for each native word):
 * - npcBytes: the live raw `_switchNPC` bank (`game.npcBytes`, written by the
 *   op33 motion tail @0x3afc8 at the room's backdrop-slot rows).
 * - keywordAccessStatus: `_iKeywordAccessStatus @0xa2c90` is a 4-BYTE status
 *   array; its NEW-RUN value is PROVEN `{0,0,0,2}` (`GameData_initSwitch
 *   @0x4094c-0x40964`: [3]:=2, [1]:=[2]:=[0]:=0 — and `GameData_LoadGame
 *   @0x426b4` runs initSwitch BEFORE the new/restart auto-save @0x42698, so
 *   EVERY native record carries it). Its only runtime writer is op17:
 *   EventMgr_onFunctions @0x3ed48 → `KeywordMenu_changeListStaus @0x58cec`
 *   (`strb r1,[_iKeywordAccessStatus, r0]`), ported as vm-rop2 case 17 —
 *   the lane round-trips that live bank. (`KeywordMenu_KeyPressedInTab
 *   @0x5ac04` writes `_keyWordTab`, the notebook focus byte, not this bank.)
 * - eachMapSituBytes: per-map situ mirror written INSIDE
 *   `GameData_setSwitchSitu @0x41b8c` tails @0x41bdc/@0x41c08; the op77 arm
 *   ports the global bank only — the mirror is fail closed BY NAME. Native
 *   init zeros (`GameData_extern_init @0x41388` memset), so zeros are faithful
 *   while unmodelled; a restored bank survives a save→continue→save cycle.
 * - showHero: `_switchShowHero @0xa1350` u16 (byte0=char0, byte1=char4);
 *   writer `setSwitchPassChar @0x40b90` tail `bl setSwitchShowHeroOn @0x40bdc`
 *   (id 0/4, value 1, never clears), reader `CharInfoMenu_drawBg @0x2f3fc` via
 *   `getSwitchShowHero @0x40be8`. Not ported (the op22 tail) — fail closed BY
 *   NAME; the restored live value round-trips.
 * - playTimeMs/rankTimeMs: `_lPlayTime @0x97fa8` folds EVERY world frame
 *   (`GameFrame_Process @0x45940` via `PlaytimePause @0x42f98`, popup/notify/
 *   quicksave pause edges); the port models NO world clock
 *   (`session.gameTimeMs` accrues ONLY while `wait==='select'` —
 *   `vm-rop2.js:1961-1988/1576`) — fail closed BY NAME; `g.playTimeMs/
 *   g.rankTimeMs` restored by `applyLoad` round-trip byte-exact (a continue no
 *   longer re-saves a zeroed playtime). The codec replicates the native
 *   clamp (@0x42ad0) and the clearCount==1 rank copy (@0x419b8/@0x41a50).
 * - mapTitleIdx: `_iMapTitleIdx @0xa2d20` = sceneInfo byte 3, re-stamped EVERY
 *   entry by `Map_eventSceneInfo @0x5de70` (@0x5de9c, ← Map_loadMap @0x60fe4) —
 *   the port models the SAME byte as `scene.header.scene`
 *   (`vm-rop2.js:337-344` tracks it as `rop2RoomId`; maps2.py:99/120 proves the
 *   header byte map). LIVE, derived at save time — exactly what native RAM
 *   holds between the stamp and the next save.
 * - miniMapIdx: `_iMiniMapIdx @0xa2d16` = sceneInfo byte 7 (@0x5dedc/@0x5def0 —
 *   byte 4 is the BGM byte @0xa2d15, NOT this one) = the port's `header.b7` ✓.
 *
 * Field map (unchanged for the first 19): the 12 `game.*` banks the live state
 * carries, plus mapId from `session.mapId` (never `game.mapId`), teamIdx (`?? 0`:
 * op27 is the only writer), compPercent RECOMPUTED pure via
 * `computeCompPercent(countCollections(...))` (native
 * `Collection_checkCompPercent @0x740ec` runs immediately before the write;
 * `applyCollectionRewards` is REFUSED — it inserts items, so calling it at save
 * time would grant inventory as a side effect of saving), doorBytes from
 * `game.doorSwitchBytes` (a naming miss, not a missing bank),
 * timerRemainingMs from `game.timer2` (`limitMs - elapsedMs`, 0 = no timer),
 * timerTickTime/EvtNum from `timer2.tickAlarmMinutes/EventId` (s8, -1 disarmed
 * = native 0xFF).
 */
/**
 * @param {any} session
 * @param {any} g
 * @param {any} u8
 * @returns {any}
 */
function projectRunSceneMeta(session, g, u8) {
  let compPercent = u8(g.compPercent);
  try {
    const percent = computeCompPercent(countCollections(g, /** @type {any} */ ({ endings: session.profile?.endings ?? [] })));
    if (Number.isInteger(percent) && percent >= 0 && percent <= 255) compPercent = percent;
  } catch { /* expected: catalog lookup can fail on stub sessions; keep the live percent */ }
  const sceneRec = session.mapsById?.get?.(session.mapId) ?? null;
  const fallbackRoomId = Number.isInteger(session.rop2RoomId) ? u8(session.rop2RoomId) : u8(g.mapTitleIdx);
  const mapTitleIdx = Number.isInteger(sceneRec?.header?.scene) ? u8(sceneRec.header.scene) : fallbackRoomId;
  const miniMapIdx = Number.isInteger(sceneRec?.header?.b7) ? u8(sceneRec.header.b7) : u8(g.miniMapIdx);
  return { compPercent, mapTitleIdx, miniMapIdx };
}

/**
 * @param {any} session
 * @param {any} g
 * @param {any} opts
 * @returns {any}
 */
function projectRunClocks(session, g, opts) {
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? session.patchPolicy ?? session.policy);
  const t = g.timer2 ?? { limitMs: 0, elapsedMs: 0, tickAlarmMinutes: -1, tickAlarmEventId: -1 };
  const remaining = t.limitMs > 0
    ? Math.max(0, t.limitMs - (Number.isFinite(t.elapsedMs) ? t.elapsedMs : 0))
    : 0;
  const rawPlayTimeMs = Number.isFinite(g.playTimeMs) ? Math.trunc(g.playTimeMs) : 0;
  const rawRankTimeMs = Number.isFinite(g.rankTimeMs) ? Math.trunc(g.rankTimeMs) : 0;
  return {
    timerRemainingMs: remaining,
    playTimeMs: clampNonNegativeClock('playTimeMs', rawPlayTimeMs, policy, 'GameData_SaveGame:clamp-projected-playTimeMs'),
    rankTimeMs: clampNonNegativeClock('rankTimeMs', rawRankTimeMs, policy, 'GameData_SaveGame:clamp-projected-rankTimeMs'),
    tickAlarmMinutes: t.tickAlarmMinutes,
    tickAlarmEventId: t.tickAlarmEventId,
  };
}

/**
 * @param {any} session
 * @param {any} [opts]
 * @returns {any}
 */
export function projectRoP2RunRecord(session, opts = null) {
  if (!session || typeof session !== 'object') {
    throw new TypeError('projectRoP2RunRecord: live RoP2 session required');
  }
  const g = session.game;
  if (!g || typeof g !== 'object') {
    throw new TypeError('projectRoP2RunRecord: session.game required');
  }
  const u8 = /** @type {(v: any, dflt?: number) => number} */ ((v, dflt = 0) => (Number.isInteger(v) && v >= 0 && v <= 255 ? v : dflt));
  const s8 = /** @type {(v: any, dflt?: number) => number} */ ((v, dflt = -1) => (Number.isInteger(v) && v >= -128 && v <= 127 ? v : dflt));
  const slice = /** @type {(v: any, n: number) => any[]} */ ((v, n) => (Array.isArray(v) ? v.slice(0, n) : new Array(n).fill(0)));
  const { compPercent, mapTitleIdx, miniMapIdx } = projectRunSceneMeta(session, g, u8);
  const clocks = projectRunClocks(session, g, opts);
  return {
    digitKey0: slice(g.digitKey0, 3),
    analogKey0: slice(g.analogKey0, 4),
    mapId: u8(session.mapId),
    mapTitleIdx, // D6a LANDED (was a documented zero): live scene header byte 3
    miniMapIdx, // D6b LANDED (was a documented zero): live scene header byte 7
    heroChar: u8(g.heroChar),
    teamIdx: u8(g.teamIdx), // absent until op27 runs → native-init 0
    clearCount: u8(g.clearCount),
    compPercent,
    charBytes: slice(g.charBytes, 3),
    keywordBytes: slice(g.keywordBytes, 42),
    profileSwitchBytes: slice(g.profileSwitchBytes, 23),
    selectBytes: slice(g.selectBytes, 11),
    eventBytes: slice(g.eventBytes, 51),
    npcBytes: npcBankFromContainer(session), // D1: the live raw 251 B bank (@0x418b4 memcpy)
    doorBytes: slice(g.doorSwitchBytes, 63), // live name is doorSwitchBytes
    passCharBytes: slice(g.passCharBytes, 3),
    situBytes: slice(g.situBytes, 5),
    eachMapSituBytes: slice(g.eachMapSituBytes, 7), // D3 lane; op77 mirror writer fail closed BY NAME
    // D2 LANDED: the native run/restart seed is {0,0,0,2} (@0x4094c-0x40964,
    // @0x4222c-0x42238) — a live restored bank wins; the unported KeywordMenu
    // legs (@0x58ce8 no callers / @0x5ac04 clear) cannot move it in the port.
    keywordAccessStatus: (Array.isArray(g.keywordAccessStatus) && g.keywordAccessStatus.length === 4)
      ? g.keywordAccessStatus.map(/** @param {any} v */ (v) => u8(v))
      : [0, 0, 0, 2],
    listUpCharBytes: slice(g.listUpCharBytes, 3),
    showHero: (Number.isInteger(g.showHero) && g.showHero >= 0 && g.showHero <= 0xffff) ? g.showHero : 0, // D4 lane; op22 tail writer fail closed BY NAME
    timerRemainingMs: clocks.timerRemainingMs,
    // ORIGINAL-BUG P2-S18-R4-01: GameData_SaveGame serialises the signed ForRank word (negatives kept, @0x42ad0/@0x42af4) at record+0x1ea (@0x419b0 strd-back/@0x419b4), so a negative playtime is projected, never zeroed
    playTimeMs: clocks.playTimeMs, // D5 lane; world-clock fold fail closed BY NAME (codec clamps @0x42ad0)
    rankTimeMs: clocks.rankTimeMs, // D5 lane; clearCount==1 copy lives in the codec (@0x419b8/@0x41a50)
    timerTickTime: s8(clocks.tickAlarmMinutes),
    timerTickEvtNum: s8(clocks.tickAlarmEventId),
  };
}

/*
 * Land a decoded run record onto the keys gameplay actually reads (effect is
 * decided by the READER — verified against the VM accessors, never by mirroring
 * the writer). Full mode only: native Restart (`@0x42798`) restores no
 * timer/ticks/banks — its six-field carry-over is already owned by `applyLoad`,
 * so `full !== true` is a deliberate no-op here.
 *  - doorBytes → `game.doorSwitchBytes` (the entry replay reads it via
 *    `getSwitchDoor`, `vm-rop2.js:361-364`; `applyLoad`'s `game.doorBytes` is dead).
 *  - timerRemainingMs → `game.timer2` re-armed as a fresh PAUSED limit
 *    (`GameFrame_loadTimer @0x431cc`; mirrors `importCheckpoint`, which
 *    re-arms BEFORE `enterMap` — the D7 native order); 0 leaves the timer off.
 *    A positive remaining also banks the TimerOn→TimerPause interval
 *    (`timerLoadMs`: the timer-image install span, @0x4318c→@0x43104) into
 *    `elapsedMs` — the restored countdown is already that much shorter.
 *  - timerTickTime/EvtNum → `timer2.tickAlarmMinutes/EventId` (the record
 *    bytes are installed before the map handoff, and the Map_loadMap that the
 *    handoff runs disarms them again — EventMgr_initValue @0x3e6f0/@0x3e700;
 *    only an entry-chunk op29 re-arms).
 * The D-lanes land through `applyLoad`'s field-key install (eachMapSituBytes,
 * keywordAccessStatus, showHero, playTimeMs, rankTimeMs arrive on the live game
 * under their record names and the projection reads exactly those — a
 * save→continue→re-save cycle no longer rewrites them to zeros). npcBytes lands
 * as the live raw bank (native restores all 251 RAM bytes @0x42514 and the
 * ENTRY REPLAY @0x41d30 reads them — vm-rop2 _applyLoaderReplays — BEFORE the
 * landing's `enterScene` runs the entry chunk).
 * mapTitleIdx/miniMapIdx are deliberately NOT landed: `Map_eventSceneInfo
 * @0x5de70` re-stamps both on the very map load that follows the restore — the
 * record value is an archive for the title screen (NewGame_Render
 * @0x756cc/@0x7571c), not live state. The map itself is NOT set here: the
 * landing owns it via `enterScene`.
 */
/**
 * @param {any} session
 * @param {any} decoded
 * @param {{full?: boolean, timerLoadMs?: number}} [options]
 * @returns {any}
 */
export function importRoP2RunRecord(session, decoded, { full, timerLoadMs = 0 } = {}) {
  if (!session || typeof session !== 'object' || !session.game || typeof session.game !== 'object') {
    throw new TypeError('importRoP2RunRecord: live RoP2 session with game required');
  }
  if (typeof full !== 'boolean') {
    throw new TypeError('importRoP2RunRecord: options.full must be an explicit boolean (native GameData_LoadGame r0)');
  }
  if (full !== true) return session; // Restart: no timer/ticks/banks (@0x42798)
  const rec = decoded?.run;
  if (!rec) return session;
  const g = session.game;
  if (Array.isArray(rec.doorBytes)) g.doorSwitchBytes = [...rec.doorBytes];
  if (Array.isArray(rec.npcBytes) && rec.npcBytes.length === 251) {
    g.npcBytes = containerFromNpcBank(rec.npcBytes); // WHOLESALE (native memcpy of the RAM bank)
  }
  const t = g.timer2;
  if (t) {
    const remaining = Number.isFinite(rec.timerRemainingMs) ? Math.max(0, Math.trunc(rec.timerRemainingMs)) : 0;
    t.limitMs = 0;
    t.elapsedMs = 0;
    t.paused = false;
    t.loaded = false;
    if (remaining > 0) {
      // GameFrame_loadTimer @0x431cc -> GameFrame_TimerOn @0x43174 samples the
      // clock at 0x4318c AFTER arming the saved limit, loads i/IMG_TIMER at
      // 0x431c0, then TimerPause(1) @0x430c0 samples again at 0x43104 and
      // banks `now2 - start` at 0x43108-0x4311c. The restored countdown is
      // therefore already shortened by the timer-image load interval.
      const loadInterval = Number.isFinite(timerLoadMs) ? Math.trunc(timerLoadMs) : 0;
      t.limitMs = remaining;
      t.elapsedMs = loadInterval;
      t.paused = true;
      t.loaded = true;
    }
    if (Number.isInteger(rec.timerTickTime)) t.tickAlarmMinutes = rec.timerTickTime;
    if (Number.isInteger(rec.timerTickEvtNum)) t.tickAlarmEventId = rec.timerTickEvtNum;
  }
  return session;
}

/**
 * @param {string} fieldName
 * @param {number} value
 * @param {any} policy
 * @param {string} site
 * @returns {number}
 */
function clampNonNegativeClock(fieldName, value, policy, site) {
  if (value < 0 && applyRoP2Patch(policy, 'ROP2-B24', site, { field: fieldName, value })) {
    return 0;
  }
  return value;
}

/* `GameFrame_PlaytimeForRank @0x42ad0` on the live `_lPlayTime` word. */
/**
 * @param {any} value
 * @param {any} policy
 * @returns {number}
 */
function clampLivePlaytime(value, policy = null) {
  // ORIGINAL-BUG P2-S18-R4-01: ForRank clamps only above 359999000 (the negative-high-word arm @0x42af4 keeps the value), so the @0x419b0/@0x41600 strd-back keeps a negative live word
  const n = clampNonNegativeClock(
    'playTimeMs',
    Number.isFinite(value) ? Math.trunc(value) : 0,
    policy,
    'GameFrame_PlaytimeForRank:clamp-negative-playtime',
  );
  return n > PLAYTIME_CLAMP_MS ? PLAYTIME_CLAMP_MS : n;
}

/* The two RAM writes both native savers make BEFORE serialising the clock
 *  lanes: the clamped playtime is stored back into `_lPlayTime`
 *  (GameData_SaveGame @0x419b0 / GameData_SaveEndSwitch @0x41600 `strd`) and,
 *  when `GameData_getClearCnt` reads 1, `_lRankTime := _lPlayTime`
 *  (@0x41a50-0x41a5c / @0x41680-0x4168c). Returns the {play, rank} pair the
 *  record carries. A live game without a playtime word (stub seam) is left
 *  untouched. */
/**
 * @param {any} live
 * @param {any} policy
 * @returns {any}
 */
function foldLiveClock(live, policy = null) {
  if (!live || typeof live !== 'object') return null;
  if ('_op70Clock' in live) delete live._op70Clock;
  if (!Number.isFinite(live.playTimeMs)) return null;
  const play = clampLivePlaytime(live.playTimeMs, policy);
  live.playTimeMs = play;
  if (live.clearCount === 1) live.rankTimeMs = play;
  // ORIGINAL-BUG P2-S18-R4-01: the rank slot carries _lRankTime raw (only clearCount==1 copies play, @0x41a50), so a negative rank word is kept
  const rawRank = Number.isFinite(live.rankTimeMs) ? Math.trunc(live.rankTimeMs) : 0;
  const rank = clampNonNegativeClock('rankTimeMs', rawRank, policy, 'GameData_SaveGame:clamp-negative-ranktime');
  if (rank !== rawRank) live.rankTimeMs = rank;
  return { play, rank };
}

/**
 * @param {any} live
 * @param {any} op70Clock
 * @param {any} policy
 * @returns {any}
 */
function computeEndSwitchOp70Clock(live, op70Clock, policy) {
  const play = clampLivePlaytime(op70Clock.playTimeMs, policy);
  const unfolded = Number.isFinite(live.playTimeMs)
    ? Math.max(0, Math.trunc(live.playTimeMs) - Math.trunc(op70Clock.playTimeMs))
    : 0;
  live.playTimeMs = op70Clock.menuReturn ? play : clampLivePlaytime(play + unfolded, policy);
  if (live.clearCount === 1) live.rankTimeMs = play;
  const rawRank = Number.isFinite(live.rankTimeMs) ? Math.trunc(live.rankTimeMs) : 0;
  const rank = clampNonNegativeClock('rankTimeMs', rawRank, policy, 'GameData_SaveEndSwitch:clamp-negative-ranktime');
  if (rank !== rawRank) live.rankTimeMs = rank;
  return { play, rank };
}

/**
 * @param {any} rec
 * @param {any} live
 * @param {any} op70Clock
 * @param {any} endings
 * @param {any} policy
 * @returns {void}
 */
function applyEndSwitchLiveFields(rec, live, op70Clock, endings, policy) {
  const u8 = /** @type {(v: any, dflt: any) => any} */ ((v, dflt) => (Number.isInteger(v) && v >= 0 && v <= 255 ? v : dflt));
  const slice = /** @type {(v: any, n: number, keep: any) => any} */ ((v, n, keep) => (Array.isArray(v) ? v.slice(0, n) : keep));
  rec.clearCount = u8(live.clearCount, rec.clearCount); // @0x41578 strb (_iClearCnt)
  try {
    // @0x4157c bl Collection_checkCompPercent(0) — pure, no item grants
    const percent = computeCompPercent(countCollections(live, /** @type {any} */ ({ endings })));
    if (Number.isInteger(percent) && percent >= 0 && percent <= 255) rec.compPercent = percent; // @0x4159c
  } catch { /* expected: catalog lookup can fail on partial stub games; keep stored percent */ }
  rec.keywordBytes = slice(live.keywordBytes, 42, rec.keywordBytes); // @0x415a0 memcpy 0x2a
  rec.profileSwitchBytes = slice(live.profileSwitchBytes, 23, rec.profileSwitchBytes); // @0x415b4 memcpy 0x17
  rec.listUpCharBytes = slice(live.listUpCharBytes, 3, rec.listUpCharBytes); // @0x415c0-0x415ec
  const prevShowHero = Number.isInteger(rec.showHero) ? (rec.showHero & 0xffff) : 0;
  const liveShowHero = Number.isInteger(live.showHero) ? (live.showHero & 0xffff) : 0;
  const mergedShowHero = (prevShowHero | liveShowHero) & 0xffff;
  if (mergedShowHero !== prevShowHero
    && applyRoP2Patch(policy, 'ROP2-B19', 'GameData_SaveEndSwitch:persist-showHero', {
      prevShowHero, liveShowHero, mergedShowHero,
    })) {
    rec.showHero = mergedShowHero;
  }
  const clock = op70Clock && Number.isFinite(op70Clock.playTimeMs)
    ? computeEndSwitchOp70Clock(live, op70Clock, policy)
    : foldLiveClock(live, policy); // @0x415f0-0x41600 + @0x41680-0x4168c
  if (clock) {
    rec.playTimeMs = clock.play; // @0x41604 UM_Int64ToByte record+0x1ea
    rec.rankTimeMs = clock.rank; // @0x41630 (the codec repeats the clearCnt==1 copy)
  }
}

/**
 * @param {any} saved
 * @param {any} live
 * @param {any} op70Clock
 * @param {any} endings
 * @param {any} policy
 * @returns {any}
 */
function prepareEndSwitchRun(saved, live, op70Clock, endings, policy) {
  // (b) at — patch the stored record (or the zeroed buffer).
  const rec = saved.run ?? decodeRunSave(new Uint8Array(RUN_SAVE_BYTES), /** @type {any} */ ({ policy }));
  if (!saved.run) rec.rankTimeMs = NATIVE_INIT_RANK_TIME_MS;
  if (live) applyEndSwitchLiveFields(rec, live, op70Clock, endings, policy);
  // (c) ia — stored bag + validated stored queue (empty if no active "at").
  const item = saved.item ?? { itemSlots: [], collSwitch: 0 };
  const pending = validatedPendingBagPickups(saved.pendingBagPickups, policy);
  return {
    item,
    pending,
    runEnv: {
      format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(),
      at: toHex(encodeRunSave(rec, /** @type {any} */ ({ policy }))), ia: toHex(encodeItemSave(item)),
      ...pendingBagPickupsField(saved.pendingBagPickups, policy),
    },
  };
}

/**
 * @param {any} live
 * @param {any} item
 * @param {any} pending
 * @returns {void}
 */
function applyEndSwitchLiveBag(live, item, pending) {
  if (!live) return;
  live.itemSlots = [...item.itemSlots];
  live.collSwitch = item.collSwitch;
  // ROP2-B18: re-saves the stored checkpoint so live queue matches disk.
  live.pendingBagPickups = pending;
}

/**
 * @param {any} env
 * @param {any} policy
 * @returns {boolean}
 */
function checkExistKGDataEnv(env, policy) {
  if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT || typeof env.at !== 'string') {
    return false;
  }
  if (hasValidRunSaveData(env.at)) return true;
  return !applyRoP2Patch(policy, 'ROP2-B19', 'GameData_isExistKGData:require-valid-at-data', {
    atLength: env.at.length,
  });
}

/**
 * @param {any} game
 * @param {any} storedItem
 * @param {any} policy
 * @returns {void}
 */
function applyNewGameItemReset(game, storedItem, policy) {
  // `applyItemLoad(..., {full:false})` IS the native New Game arm
  // (`GameData_LoadGame(1)` @0x42350 -> `Item_removeAllExceptCollItem`
  // @0x57074): it keeps exactly the collection keys 130/131/132, drops every
  // other carried type, and restores `_switchColl` from ia[0x18]
  // UNCONDITIONALLY (0x4235c-0x4236c), even when the kept bag is empty.
  // ROP2-B19 must not turn that authored keep-test into an all-items reset
  // (the collection reward key is the intended post-game carry into the next
  // cycle), and it must not zero a claimed collection latch on the empty-bag
  // edge (E27-SRC-01). The patch event remains telemetry only: no second
  // filter and no empty-bag latch clear.
  applyItemLoad(game, encodeItemSave(storedItem ?? { itemSlots: [], collSwitch: 0 }), { full: false });
  const hasCarry = game.itemSlots.length > 0 || (Number.isInteger(game.collSwitch) && game.collSwitch !== 0);
  if (hasCarry) {
    applyRoP2Patch(policy, 'ROP2-B19', 'GameData_LoadGame:newgame-reset-ia', {
      prevSlots: [...game.itemSlots],
      prevCollSwitch: game.collSwitch | 0,
    });
  }
}

/* `_isSndVolOnOffMode` is stored 1 unconditionally by MainFrame_Initialize
 *  @0x5c114/0x5c12c before any save can run, so the "sob"-absent branch of
 *  GameData_SaveEndSwitch (@0x416cc-0x416dc) always seeds option 0 with 1. */
const RUNTIME_SND_ON_OFF_MODE = true;

/* The record stamps of the loader auto-save (GameData_LoadGame @0x42698 →
 *  GameData_SaveGame): initForRestart @0x420b4-0x420cc already zeroed
 *  `_curMapNum` (record+0x07), `_iMapTitleIdx` (+0x08) and `_iMiniMapIdx`
 *  (+0x09) and the map-0 load that re-stamps them runs only afterwards. */
const LOADER_AUTOSAVE_STAMPS = Object.freeze({ mapId: 0, mapTitleIdx: 0, miniMapIdx: 0 });

const toHex = /** @type {(bytes: any) => string} */ ((bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join(''));
/**
 * @param {string} hex
 * @returns {Uint8Array}
 */
function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new RangeError(`rop2 saves: not a hex record (${String(hex).slice(0, 16)}…)`);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/**
 * @param {any} env
 * @param {string} profileFormat
 * @returns {any}
 */
function parseValidProfileEnvelope(env, profileFormat) {
  if (!env || env.corrupt || env.format !== profileFormat) return null;
  if (!Array.isArray(env.options) || env.options.length !== 7) return null;
  if (!Array.isArray(env.endings) || env.endings.length !== 4) return null;
  for (let i = 0; i < 7; i += 1) {
    if (!Number.isInteger(env.options[i]) || env.options[i] < 0 || env.options[i] > 255) return null;
  }
  for (let i = 0; i < 4; i += 1) {
    if (!Number.isInteger(env.endings[i]) || env.endings[i] < 0 || env.endings[i] > 255) return null;
  }
  const rawSms = env.smsAgreeCount ?? env.didAgreeSmsCnt;
  const hasSms = Number.isInteger(rawSms);
  return {
    options: [...env.options],
    endings: [...env.endings],
    smsAgreeCount: hasSms ? ((rawSms | 0) & 0xff) : null,
    hasSms,
  };
}

/**
 * @param {any} options
 * @param {any} endings
 * @param {number} smsAgreeCount
 * @param {string} profileFormat
 * @returns {any}
 */
function buildProfileEnvelopes(options, endings, smsAgreeCount, profileFormat) {
  const sms = (smsAgreeCount | 0) & 0xff;
  const sob = encodeOptionSave({ options, endings, smsAgreeCount: sms });
  return {
    sobEnv: { format: NATIVE_OPTION_FORMAT, sob: toHex(sob) },
    profileEnv: {
      format: profileFormat, version: 1,
      options: [...options], endings: [...endings],
      smsAgreeCount: sms, didAgreeSmsCnt: sms,
    },
  };
}

/**
 * @param {any} decoded
 * @returns {any}
 */
function formatLoadedSob(decoded) {
  const smsAgreeCount = (decoded.smsAgreeCount | 0) & 0xff;
  return {
    ...decoded,
    options: [...decoded.options],
    endings: [...decoded.endings],
    smsAgreeCount,
    didAgreeSmsCnt: smsAgreeCount,
    via: 'sob',
  };
}

/**
 * @param {any} profileState
 * @param {any} fallbackOptions
 * @returns {any[]}
 */
function resolveStoredOptions(profileState, fallbackOptions) {
  if (profileState.sob) return [...profileState.sob.options];
  if (profileState.profile) return [...profileState.profile.options];
  return fallbackOptions;
}

/**
 * @param {any} profileState
 * @param {any} profile
 * @returns {any[]}
 */
function resolveStoredEndings(profileState, profile) {
  if (profileState.sob) return [...profileState.sob.endings];
  if (profileState.profile) return [...profileState.profile.endings];
  if (Array.isArray(profile?.endings)) return [...profile.endings];
  return [0, 0, 0, 0];
}

/* Install a validated queue on the live game (patched) or clear it
 *  (strict-original / legacy / corrupt input — never a fabrication). */
/**
 * @param {any} game
 * @param {any} raw
 * @param {any} policy
 * @returns {void}
 */
function installPendingBagPickups(game, raw, policy) {
  if (game && typeof game === 'object') {
    game.pendingBagPickups = validatedPendingBagPickups(raw, policy);
  }
}

/**
 * @param {any} live
 * @returns {any}
 */
function snapshotLiveClock(live) {
  if (!live) return null;
  return {
    hasOp70: '_op70Clock' in live, op70Clock: live._op70Clock,
    hasPlay: 'playTimeMs' in live, playTimeMs: live.playTimeMs,
    hasRank: 'rankTimeMs' in live, rankTimeMs: live.rankTimeMs,
  };
}

/**
 * @param {any} live
 * @param {any} clockSnap
 * @returns {void}
 */
function restoreLiveClockSnap(live, clockSnap) {
  if (!live || !clockSnap) return;
  if (clockSnap.hasOp70) live._op70Clock = clockSnap.op70Clock;
  else delete live._op70Clock;
  if (clockSnap.hasPlay) live.playTimeMs = clockSnap.playTimeMs;
  else delete live.playTimeMs;
  if (clockSnap.hasRank) live.rankTimeMs = clockSnap.rankTimeMs;
  else delete live.rankTimeMs;
}

/**
 * @param {any} profileState
 * @param {any} profile
 * @param {any} liveProfile
 * @returns {number}
 */
function endSwitchSmsAgreeCount(profileState, profile, liveProfile) {
  const fallbackSms = profile?.smsAgreeCount ?? profile?.didAgreeSmsCnt
    ?? liveProfile?.smsAgreeCount ?? liveProfile?.didAgreeSmsCnt ?? 0;
  if (profileState.sob) return profileState.sob.smsAgreeCount & 0xff;
  if (profileState.profile?.hasSms) return profileState.profile.smsAgreeCount;
  return (fallbackSms | 0) & 0xff;
}

/**
 * @param {any} profileState
 * @returns {number}
 */
function storedSmsOrZero(profileState) {
  if (profileState.sob) return profileState.sob.smsAgreeCount;
  if (profileState.profile?.hasSms) return profileState.profile.smsAgreeCount;
  return 0;
}

/**
 * @param {any} live
 * @param {any} itemBytes
 * @returns {void}
 */
function installStoredItemBytes(live, itemBytes) {
  if (itemBytes) {
    applyItemLoad(live, itemBytes, { full: true });
  } else {
    live.itemSlots = []; // Item_createItem @0x40dcc
    live.collSwitch = 0; // @0x40de0
  }
}

/**
 * @param {any} env
 * @returns {any}
 */
function decodeTitleItemBytes(env) {
  if (env.ia === undefined || env.ia === null) return null;
  const ia = fromHex(env.ia);
  decodeItemSave(ia);
  return ia;
}

/**
 * @param {any} env
 * @param {any} policy
 * @returns {any}
 */
function decodeTitleRunImage(env, policy) {
  const at = fromHex(env.at);
  const decodedRun = decodeRunSave(at, /** @type {any} */ ({ policy }));
  // GameData_LoadItemData @0x41134: a missing "ia" installs the empty
  // bag + zero _switchColl (Item_createItem @0x40dcc) — never an
  // error on the title path.
  let ia = null;
  if (typeof env.ia === 'string' && env.ia.length === ITEM_SAVE_BYTES * 2) ia = fromHex(env.ia);
  const decodedItem = ia ? decodeItemSave(ia) : { itemSlots: [], collSwitch: 0 };
  return { at, ia, decodedRun, decodedItem };
}

/**
 * @param {any} live
 * @param {any} session
 * @param {any} policy
 * @param {any} itemBytes
 * @returns {void}
 */
function installTitleNoRunMirror(live, session, policy, itemBytes) {
  initSwitch(live, session.profile ?? null, /** @type {any} */ ({ policy }));
  installStoredItemBytes(live, itemBytes);
  // ROP2-B18: no stored run — no stored queue survives (incl. the
  // "at"-removed arm, whose envelope queue field dies with the run).
  live.pendingBagPickups = [];
  live.rankTimeMs = NATIVE_INIT_RANK_TIME_MS;
  if (live.timer2 && typeof live.timer2 === 'object') {
    live.timer2.tickAlarmMinutes = 0;
    live.timer2.tickAlarmEventId = 0;
  }
}

/**
 * @param {any} state
 * @param {any} game
 * @param {any} stored
 * @param {any} policy
 * @returns {boolean}
 */
function applyLoadForMainMenu(state, game, stored, policy) {
  state.isFileExist = Boolean(stored.run);
  game.itemSlots = stored.item ? [...stored.item.itemSlots] : []; // Item_setSaveData @0x40da8 / Item_createItem @0x40dcc
  game.collSwitch = stored.item ? stored.item.collSwitch : 0; // @0x40dc0 / @0x40de0
  // ROP2-B18: the stored bag lands wholesale, so the stored queue lands
  // with it (an unsaved live queue never leaks through the title mirror;
  // the Restart/New Game loaders that follow clear it again).
  installPendingBagPickups(game, stored.pendingBagPickups, policy);
  if (!stored.run) return false;
  const unset = /** @type {(v: any) => number} */ ((v) => (v === 0xff ? -1 : v)); // .bss 0xFF answer cells = the port's -1
  game.clearCount = stored.run.clearCount; // @0x40f6c strb _iClearCnt
  game.listUpCharBytes = [...stored.run.listUpCharBytes]; // @0x41098-0x410b4
  game.digitKey0 = stored.run.digitKey0.map(unset); // @0x40f08/@0x40f44/@0x40f48
  game.analogKey0 = stored.run.analogKey0.map(unset); // @0x40f18/@0x40f54-0x40f5c
  return true;
}

/* GameData_LoadForMainMenu @0x40df4 — what the start-menu New Game /
 *  Continue / Restart OnMsgOpen (@0x75040 / @0x74f4c / @0x74e60) run while
 *  `_isMustRead` is set (init 1 in .data @0x8d2d8; re-armed by every
 *  GameData_SaveGame @0x41a3c, SaveEndSwitch @0x41674 and QuitGame, so a
 *  return to the menu from a run always reloads): the stored "at" is
 *  deserialised into RAM (@0x40e70-0x41130) and LoadItemData @0x41134
 *  installs the stored "ia" bag + `_switchColl` (absent: Item_createItem's
 *  empty bag + 0). The port lands the record lanes the loaders that follow
 *  can leave standing (the bag, `_switchColl`, `_iClearCnt`,
 *  `_switchListUpChar`, the Ana/Digi answer stores); everything else is
 *  re-derived by the LoadGame reset/restore that always follows. Without a
 *  stored "at" the native runs initSwitch @0x41178 instead — New Game's own
 *  wipe covers that arm. Returns true when a run record was installed. */
/**
 * @param {RoP2SavesDeps} deps
 * @returns {any}
 */
function loadForMainMenu(deps) {
  const { ctx, state } = deps;
  const game = callSeam(ctx.session, 'saveGameState');
  if (!game || typeof game !== 'object') return false;
  const stored = readStoredRun(deps);
  // P2-10: a refused read (patched) leaves the live bag/latch untouched
  // instead of installing the absent-record empty bag; retry replays.
  // The tagged refusal lets confirm/new-game callers refuse before acting
  // on RAM lanes the stored record never installed.
  if (stored.readStatus === 'error' && b19Enabled(ctx.policy)) return { ok: false, reason: 'storage-read-failed' };
  return applyLoadForMainMenu(state, game, stored, ctx.policy);
}

/* Re-arm `_isMustRead` (QuitGame's 예 @0x45bd8; the savers re-arm it
 *  from inside): the next StartMenu entry reloads the stored run. */
/**
 * @param {RoP2SavesDeps} deps
 * @returns {boolean}
 */
function markMustRead(deps) {
  const { state } = deps;
  state.isMustRead = true;
  return true;
}

/**
 * @param {RoP2SavesDeps} deps
 * @param {any} live
 * @param {any} session
 * @returns {boolean}
 */
function reloadTitleNoRunMirrorArm(deps, live, session) {
  const { state } = deps;
  state.isFileExist = false;
  installTitleNoRunMirror(live, session, deps.ctx.policy, null);
  return false;
}

/**
 * @param {RoP2SavesDeps} deps
 * @param {any} live
 * @param {any} session
 * @param {any} env
 * @returns {boolean}
 */
function reloadTitleMissingAtArm(deps, live, session, env) {
  const { state, publish } = deps;
  try {
    const ia = decodeTitleItemBytes(env);
    state.isFileExist = false;
    installTitleNoRunMirror(live, session, deps.ctx.policy, ia);
    return false;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/**
 * @param {RoP2SavesDeps} deps
 * @param {any} live
 * @param {any} session
 * @param {any} env
 * @returns {boolean}
 */
function reloadTitlePresentArm(deps, live, session, env) {
  const { state, publish } = deps;
  try {
    const { at, ia, decodedRun, decodedItem } = decodeTitleRunImage(env, deps.ctx.policy);
    applyLoad(live, at, /** @type {any} */ ({ full: true, policy: deps.ctx.policy }));
    installStoredItemBytes(live, ia);
    // ROP2-B18: the title mirror discards unsaved live changes wholesale,
    // queue included — install the stored validated queue (patched), or
    // clear it (legacy/strict/corrupt field) instead of leaking the old.
    installPendingBagPickups(live, env[PENDING_BAG_PICKUPS_FIELD], deps.ctx.policy);
    const decoded = { run: decodedRun, item: decodedItem };
    state.isFileExist = true;
    importRoP2RunRecord(session, decoded, { full: true });
    session.mapId = decodedRun.mapId; // the _curMapNum RAM archive
    session.rop2RoomId = decodedRun.mapTitleIdx; // the _iMapTitleIdx RAM archive
    return true;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* GameData_LoadForMainMenu @0x40df4 — the FULL title mirror (what
 *  StartMenu_OnMsgOpen @0x751b8 runs while `_isMustRead` is set; the
 *  host calls this on the Pack-2 StartMenu entry and the flag clears
 *  exactly like the native, on BOTH arms). Unlike loadForMainMenu() —
 *  the partial carry the Continue/Restart/New-Game loaders complete —
 *  this installs the WHOLE stored run + item image, because on the
 *  title path no loader follows: Collection_Proc S=4 serialises
 *  exactly these bytes. Present "at": the stored lanes wholesale
 *  (applyLoad/applyItemLoad full + importRoP2RunRecord's VM-read
 *  install + the session `_curMapNum`/`_iMapTitleIdx` archive),
 *  discarding unsaved live changes. Missing "at": the initSwitch
 *  @0x41178 arm (live collection banks + live profile endings cleared
 *  in place, the empty bag + zero `_switchColl` of Item_createItem
 *  @0x40dcc, the native-init rank time and 0/0 tick alarms) — normal
 *  Collection completion is then unreachable, exactly like native.
 *  `session` is the LIVE RoP2 session (game + profile + map lanes).
 *  Returns true (native 1) / false (native 0; or corrupt: the live
 *  state is left untouched); null when the flag is clear (nothing to
 *  do) or the session is unusable (the flag is KEPT, so the next
 *  entry retries). Never publishes rop2SaveLoaded: the native
 *  preload is silent. */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} session
 * @returns {boolean | null}
 */
function reloadTitleRun(deps, session) {
  const { ctx, state, publish, runKey, readEnvelopeResult } = deps;
  if (!state.isMustRead) return null;
  const live = session && typeof session === 'object' && session.game ? session.game : null;
  if (!live || typeof live !== 'object') return null;
  state.isMustRead = false;
  const read = readEnvelopeResult(runKey);
  // P2-10: a refused read (patched) is not the absent-record arm — keep the
  // live title mirror untouched and re-arm the reload for the next entry.
  if (read.status === 'error' && b19Enabled(ctx.policy)) {
    state.isMustRead = true;
    return false;
  }
  const env = read.env;
  if (!env) {
    // MX_sdLoadData < 0 arm: @0x41198 writes GOT+0x1c8 (0x97fa7 _isFileExist) = 0,
    // NOT _iClearCnt, then runs initSwitch + LoadItemData-absent bag.
    return reloadTitleNoRunMirrorArm(deps, live, session);
  }
  if (env.corrupt || env.format !== NATIVE_RUN_FORMAT) {
    publish('rop2SaveError', 'rop2 saves: run envelope corrupt/foreign format');
    return false;
  }
  if (env.at === undefined || env.at === null || env.at === '') {
    // S15-V01: "at" removed (NewGame_selectNewGame @0x75400 MX_sdRemove("at"))
    // while "ia" remains in the envelope — GameData_LoadForMainMenu @0x40e60
    // branches to @0x41178 (GameData_initSwitch + _isFileExist=0 @0x41198, NOT _iClearCnt=0) and falls
    // through to GameData_LoadItemData @0x41134 to restore the stored "ia" bag +
    // _switchColl (or empty bag + 0 if "ia" is absent), returning 0.
    return reloadTitleMissingAtArm(deps, live, session, env);
  }
  return reloadTitlePresentArm(deps, live, session, env);
}
/**
 * @param {any} game
 * @param {any} storedItem
 * @param {any} ramProfile
 * @param {any} policy
 * @returns {void}
 */
function applyNewGameRunReset(game, storedItem, ramProfile, policy) {
  // 3b. ia: applyItemLoad(full:false) keeps 130/131/132 and restores _switchColl.
  applyNewGameItemReset(game, storedItem, policy);
  // 3c. at absent: initForRestart + zero clocks + initSwitch.
  initForRestart(game);
  game.playTimeMs = 0;
  game.rankTimeMs = 0;
  // ORIGINAL-BUG P2-S15-05: New game retains the old collection character roster
  initSwitch(game, ramProfile, /** @type {any} */ ({ policy }));
  // Approved ROP2-B15 (S07-02 3차): clear _iClearCnt BEFORE initial auto-save.
  if (game.clearCount !== 0
    && applyRoP2Patch(policy, 'ROP2-B15', 'GameData_LoadGame:newgame-reset-clearCount', { prevClearCount: game.clearCount })) {
    game.clearCount = 0;
  }
}

/**
 * @param {RoP2SavesDeps} deps
 * @param {any} options
 * @param {any} zero
 * @param {number} smsAgreeCount
 * @returns {void}
 */
function writeNewGameStrictProfile(deps, options, zero, smsAgreeCount) {
  const { publish, sobKey, keys, writeEnvelope } = deps;
  try {
    const { sobEnv, profileEnv } = buildProfileEnvelopes(options, zero, smsAgreeCount, keys.profileFormat);
    writeEnvelope(sobKey, sobEnv);
    writeEnvelope(keys.profileKey, profileEnv);
    publish('rop2SaveProfile', zero.join(','));
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
  }
}

/**
 * @param {RoP2SavesDeps} deps
 * @param {any} options
 * @param {any} zero
 * @param {number} smsAgreeCount
 * @param {any} policy
 * @returns {any}
 */
function buildNewGamePatchedEnvelopes(deps, options, zero, smsAgreeCount, policy) {
  const { publish, keys } = deps;
  try {
    const runEnv = buildRunSaveEnvelope(deps, LOADER_AUTOSAVE_STAMPS, { policy });
    if (!runEnv) return null;
    const { sobEnv, profileEnv } = buildProfileEnvelopes(options, zero, smsAgreeCount, keys.profileFormat);
    return { runEnv, sobEnv, profileEnv };
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  }
}

/* NEW GAME — the native sequence from the start-menu 처음부터 confirm to
 *  the first map load, on storage AND the live state:
 *   1. GameData_LoadForMainMenu (above): the lanes the resets below never
 *      touch survive into the new run — `_iClearCnt`, `_switchListUpChar`,
 *      the answer stores — and the stored bag is the one filtered below.
 *   2. NewGame_selectNewGame @0x75400: MX_sdRemove("at").
 *   3. GameData_LoadGame(1) with `_iNewMenuState == 0`: the "sob" record's
 *      ending bytes are ZEROED and rewritten (@0x422f0-0x42318, options/SMS
 *      kept; an absent sob takes OptMenu_setFirst @0x4270c = defaults +
 *      InitEndSwitch + saveFile); "ia": Item_removeAllExceptCollItem
 *      @0x42358 + `_switchColl` from byte 0x18 (@0x4236c; absent → empty
 *      bag + 0 @0x42734-0x42764); "at" absent → initForRestart @0x42884,
 *      `_lPlayTime = _lRankTime = 0` (@0x42888-0x428a4), initSwitch
 *      @0x426b4 (keyword/profile/ending collection wiped — T_MAINM[4]
 *      "저장 데이터와 컬렉션을 모두 초기화"), `_mapToLoad = 0`.
 *   4. GameData_SaveGame @0x42698 — the fresh run's auto-save at map 0,
 *      which sets `_isFileExist = 1` (@0x41a30..0x41a3c).
 *   5. LoadFrame_Process @0x5b7c0..0x5b7c8 tests `_isFileExist` after
 *      GameData_LoadGame returns; because step 4 already set it to 1,
 *      GameFrame_newGame @0x45954 (`GameData_setClearCnt(0)` @0x4597c) is
 *      skipped and the carried live `_iClearCnt` survives.
 *  `profile` is the LIVE session profile (its ending bank is zeroed in place
 *  exactly like `_switchEnd`). Returns the auto-save result. */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
function beginNewGame(deps, profile, opts = null) {
  const {
    ctx, state, publish, runKey, sobKey, keys, storageOf,
    writeEnvelopesWithRollback,
  } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  const game = callSeam(ctx.session, 'saveGameState');
  if (!game || typeof game !== 'object') {
    publish('rop2SaveError', 'rop2 saves: beginNewGame needs the live game (saveGameState seam)');
    return false;
  }
  const stored = readStoredRun(deps, policy);
  const profileState = readStoredProfileState(deps, policy);
  // P2-10: a refused run/profile/sob read (patched) aborts before
  // LoadForMainMenu mutates the live game or any key is rewritten.
  if (patched && (stored.readStatus === 'error' || profileState.readError)) {
    return false;
  }
  if (patched) {
    applyLoadForMainMenu(state, game, stored, policy);
    state.isFileExist = false; // NewGame_selectNewGame @0x7542c strb #0, [_isFileExist]
    applyRoP2Patch(policy, 'ROP2-B19', 'GameData_LoadGame:newgame-preserve-ia', {
      hasStoredItem: stored.item !== null,
      hasStoredRun: stored.run !== null,
    });
  } else {
    loadForMainMenu(deps);
    state.isFileExist = false; // NewGame_selectNewGame @0x7542c strb #0, [_isFileExist]
    try { storageOf()?.removeItem(runKey); } catch { /* expected: strict-only removeItem refusal is ignored; the auto-save below rewrites it */ }
  }
  const options = resolveStoredOptions(
    profileState,
    defaultOptionSave(ctx.isSndVolOnOffMode ?? RUNTIME_SND_ON_OFF_MODE).options,
  );
  const zero = [0, 0, 0, 0];
  const smsAgreeCount = storedSmsOrZero(profileState);
  if (!patched) {
    writeNewGameStrictProfile(deps, options, zero, smsAgreeCount);
    applyNewGameRunReset(game, stored.item, profile, policy);
    const saved = saveRun(deps, LOADER_AUTOSAVE_STAMPS, { policy });
    // ORIGINAL-BUG P2-S07-R3-02: GameData_LoadGame @0x42698 runs GameData_SaveGame @0x41750 (setting _isFileExist=1 @0x41a3c) before LoadFrame_Process @0x5b7c0..0x5b7c8 tests _isFileExist, skipping GameFrame_newGame @0x45954 and retaining _iClearCnt.
    if (!state.isFileExist) game.clearCount = 0;
    return saved;
  }
  applyNewGameRunReset(game, stored.item, null, policy);
  const built = buildNewGamePatchedEnvelopes(deps, options, zero, smsAgreeCount, policy);
  if (!built) {
    state.isFileExist = Boolean(stored.run);
    state.isMustRead = true;
    return false;
  }
  const { runEnv, sobEnv, profileEnv } = built;
  const ok = writeEnvelopesWithRollback([
    [runKey, runEnv, stored.raw],
    [sobKey, sobEnv, profileState.sobRead.raw],
    [keys.profileKey, profileEnv, profileState.profileRead.raw],
  ]);
  if (!ok) {
    state.isFileExist = Boolean(stored.run);
    state.isMustRead = true;
    return false;
  }
  foldLiveClock(game, policy);
  if (profile && Array.isArray(profile.endings)) profile.endings.fill(0);
  state.isFileExist = true;
  state.isMustRead = true;
  publish('rop2SaveProfile', zero.join(','));
  publish('rop2SaveStored', `${RUN_SAVE_BYTES}+${ITEM_SAVE_BYTES}B@${runKey}`);
  publish('rop2SaveHasRun', '1');
  return true;
}

/* Native GameData_LoadGame r0 branch: full (Continue) vs carry-over
 *  (Restart). Installs BOTH record halves onto the live game state —
 *  applyLoad for "at", applyItemLoad for "ia" (bag + collSwitch land
 *  before the map handoff) — then returns the decoded record; null (with
 *  rop2SaveError published) on any corrupt/foreign envelope, having
 *  mutated nothing. `handoff: false` runs the LoadGame body only (no
 *  installRunSave map load): ResReQ's second 예 calls GameData_LoadGame(0)
 *  @0x75374 — the Restart reset + its map-0 auto-save — while the run
 *  itself starts only on the '저장했습니다.' OK (LoadFrame lw3, which
 *  runs LoadGame(0) a second time @0x5b7ec).
 *  `deferLoaderAutosave: true` (title-confirmation ROP2-B19 arm only)
 *  still runs the @0x426f8 initForRestart reset but skips the @0x42698
 *  save; the caller then performs that ONE stamped save itself so a
 *  denied write can refuse the confirm without a second, unstamped
 *  write clobbering it. Every other caller keeps the default: the
 *  loader owns its stamped auto-save exactly as before. */
/**
 * @param {RoP2SavesDeps} deps
 * @param {{full?: boolean, handoff?: boolean, policy?: any, deferLoaderAutosave?: boolean}} [options]
 * @returns {any}
 */
function loadStoredRun(deps, { full = true, handoff = true, policy = null, deferLoaderAutosave = false } = {}) {
  const { ctx, publish, runKey, readEnvelope } = deps;
  const env = readEnvelope(runKey);
  if (!env) return null;
  if (env.corrupt || env.format !== NATIVE_RUN_FORMAT) {
    publish('rop2SaveError', 'rop2 saves: run envelope corrupt/foreign format');
    return null;
  }
  try {
    const activePolicy = resolveRoP2PatchPolicy(policy ?? ctx.policy);
    const at = fromHex(env.at);
    if (typeof env.ia !== 'string' || env.ia.length !== ITEM_SAVE_BYTES * 2) {
      throw new RangeError(`rop2 saves: run envelope carries no ${ITEM_SAVE_BYTES}-byte "ia" bag record — refusing a load that would silently empty the inventory`);
    }
    const ia = fromHex(env.ia);
    // Decode BOTH records BEFORE mutating anything: a malformed "ia" (or
    // "at") fails closed here, so the live state is never left with a
    // half-installed run / silently empty bag.
    const decoded = { run: decodeRunSave(at, /** @type {any} */ ({ policy: activePolicy })), item: decodeItemSave(ia) };
    const game = callSeam(ctx.session, 'saveGameState');
    if (game) {
      // [p2-F1] p2c-restart-no-reset: Restart (full === false) runs the
      // GameData_initForRestart @0x42098 bank reset FIRST, then overlays the
      // six carry-over fields — otherwise the abandoned run's switches/items
      // (session.game is still live after quit-to-menu) leak into the new
      // run. Continue (full === true) restores everything and must NOT reset.
      if (!full) initForRestart(game);
      applyLoad(game, at, /** @type {any} */ ({ full, policy: activePolicy })); // "at" onto live state (codec-owned)
      applyItemLoad(game, ia, { full });     // "ia" beside it: full = Item_setSaveData @0x57828, restart = Item_removeAllExceptCollItem @0x57074
      // ROP2-B18: Continue (full) installs the STORED validated queue
      // (patched runs only) — an unsaved live queue from another run
      // never leaks in, and a legacy envelope clears it. Restart
      // (non-full) abandons the run: the queue dies with it, so the
      // slots freed by the coll-item filter deliver nothing.
      game.pendingBagPickups = full
        ? validatedPendingBagPickups(env[PENDING_BAG_PICKUPS_FIELD], activePolicy)
        : [];
      if (!full) {
        // _iNewMenuState == 2 takes @0x42834-0x4287c: `_lPlayTime` and
        // `_lRankTime` come back from record+0x1ea/+0x1f2 (only New Game,
        // state 0, zeroes them @0x4260c).
        game.playTimeMs = decoded.run.playTimeMs;
        game.rankTimeMs = decoded.run.rankTimeMs;
      }
    }
    publish('rop2SaveLoaded', `${full ? 'full' : 'restart'}:${RUN_SAVE_BYTES}B`);
    if (!full && game) {
      // @0x426f8 initForRestart again, then @0x42698 GameData_SaveGame:
      // "다시하기로 게임을 시작하면 첫 맵이 자동 저장됩니다" (T_MAINM[7]) —
      // the record lands on the zeroed `_curMapNum`, before map 0 loads.
      // The title-confirmation B19 arm defers that write to its own
      // single stamped saveRun (see the doc comment above); the reset
      // still runs here so the deferred projection is identical.
      initForRestart(game);
      if (!deferLoaderAutosave) saveRun(deps, LOADER_AUTOSAVE_STAMPS, { policy: activePolicy });
    }
    if (handoff !== false) callSeam(ctx.session, 'installRunSave', /** @type {any} */ (decoded), /** @type {any} */ ({ full }));
    return decoded;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  }
}

/**
 * @param {any} storageOf
 * @param {any} publish
 * @returns {any}
 */
function createEnvelopeIO(storageOf, publish) {
  /* Shared storage-read semantics (P2-10): distinguishes a getItem that
   *  THREW ('error' — transient refusal; the record may still exist) from a
   *  truly absent key ('absent'), unparseable bytes ('corrupt') and a parsed
   *  envelope ('ok'). No storage resolves as 'absent' exactly as before:
   *  writes then fail through writeEnvelope as before. The throw publishes
   *  the same rop2SaveError the old readEnvelope did, exactly once. */
  /**
   * @param {string} key
   * @returns {any}
   */
  function readEnvelopeResult(key) {
    const storage = storageOf();
    if (!storage) return { status: 'absent', env: null, raw: null };
    let raw = null;
    // P2-10: ask the storage port to RETHROW a refused read (opt-in flag;
    // raw/native stores either throw themselves or ignore the extra arg) —
    // the local port otherwise degrades every failure to null, which would
    // masquerade as absence here. Default callers keep the null degrade.
    try { raw = storage.getItem(key, { throwOnError: true }); }
    catch (error) {
      publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
      return { status: 'error', env: null, raw: null, error };
    }
    if (!raw) return { status: 'absent', env: null, raw: null };
    try { return { status: 'ok', env: JSON.parse(raw), raw }; }
    catch { return { status: 'corrupt', env: { corrupt: true }, raw }; }
  }

  /**
   * @param {string} key
   * @returns {any}
   */
  function readEnvelope(key) {
    return readEnvelopeResult(key).env;
  }

  /**
   * @param {string} key
   * @param {any} envelope
   * @returns {boolean}
   */
  function writeEnvelope(key, envelope) {
    const storage = storageOf();
    if (!storage) { publish('rop2SaveError', 'rop2 saves: no storage available'); return false; }
    try {
      const wrote = storage.setItem(key, JSON.stringify(envelope));
      if (wrote === false) {
        publish('rop2SaveError', `rop2 saves: storage write refused (${key})`);
        return false;
      }
      return true;
    } catch (error) {
      publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
      return false;
    }
  }

  /* Best-effort reverse rollback of raw snapshots for keys already written
   *  during a multi-key patched operation. */
  /**
   * @param {any} written
   * @returns {void}
   */
  function rollbackWrittenRaw(written) {
    const storage = storageOf();
    if (!storage) return;
    for (let i = written.length - 1; i >= 0; i -= 1) {
      const [key, prevRaw] = written[i];
      try {
        if (typeof prevRaw === 'string') {
          if (storage.setItem(key, prevRaw) === false) {
            publish('rop2SaveError', `rop2 saves: rollback write refused (${key})`);
          }
        } else {
          storage.removeItem(key);
        }
      } catch (error) {
        publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
      }
    }
  }

  /* Write `[key, envelope, prevRaw]` entries sequentially; stop on the first
   *  refused write and roll back only keys already written, in reverse order. */
  /**
   * @param {any} entries
   * @returns {boolean}
   */
  function writeEnvelopesWithRollback(entries) {
    const written = [];
    for (const [key, envelope, prevRaw] of entries) {
      if (!writeEnvelope(key, envelope)) {
        rollbackWrittenRaw(written);
        return false;
      }
      written.push([key, prevRaw]);
    }
    return true;
  }

  return { readEnvelopeResult, readEnvelope, writeEnvelope, writeEnvelopesWithRollback };
}

/**
 * @param {any} env
 * @returns {boolean}
 */
function isValidRunEnvelope(env) {
  return !!env && env.format === NATIVE_RUN_FORMAT
    && typeof env.at === 'string' && env.at.length === RUN_SAVE_BYTES * 2
    // Native GameData_LoadForMainMenu @0x40df4 reads sob+ia+at as ONE unit;
    // a run envelope without its 25-byte "ia" bag can never be continued
    // honestly (that is the empty-bag defect), so the probe refuses it too.
    && typeof env.ia === 'string' && env.ia.length === ITEM_SAVE_BYTES * 2;
}

/* The live ROP2-B18 queue as a validated snapshot: the item seam's copy
 *  when it carries one, else the live game's queue (stub sessions). */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} itemState
 * @param {any} policy
 * @returns {any[]}
 */
function livePendingBagPickups(deps, itemState, policy) {
  const { ctx } = deps;
  const carried = itemState && typeof itemState === 'object' && 'pendingBagPickups' in itemState
    ? itemState.pendingBagPickups
    : undefined;
  const raw = carried !== undefined ? carried : callSeam(ctx.session, 'saveGameState')?.pendingBagPickups;
  return validatedPendingBagPickups(raw, policy);
}

/**
 * @param {RoP2SavesDeps} deps
 * @param {any} opts
 * @returns {boolean | null}
 */
function hasRunSave(deps, opts = null) {
  const { ctx, runKey, readEnvelopeResult } = deps;
  const read = readEnvelopeResult(runKey);
  if (read.status === 'error') {
    const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
    if (opts?.reportReadFailure === true && b19Enabled(policy)) return null;
    return false;
  }
  return isValidRunEnvelope(read.env);
}

// ORIGINAL-BUG P2-S07-R4-V01: GameData_isExistKGData @0x40cd0 tests MX_sdGetSize("at") >= 0; interrupted new-game deletion leaves zero-length header
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} opts
 * @returns {boolean}
 */
function isExistKGData(deps, opts = null) {
  const { ctx, runKey, readEnvelope } = deps;
  return checkExistKGDataEnv(readEnvelope(runKey), resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy));
}

/**
 * @param {RoP2SavesDeps} deps
 * @returns {any}
 */
function savesAdapterStatus(deps) {
  const { state, runKey, sobKey, keys } = deps;
  return {
    mounted: state.mounted,
    hasRun: hasRunSave(deps),
    keys: { runKey, sobKey, profileKey: keys.profileKey },
    sizes: { at: RUN_SAVE_BYTES, ia: ITEM_SAVE_BYTES, sob: OPTION_SAVE_BYTES },
  };
}

/* The stored "sob" option bytes + SMS byte with its read status, or a
 *  null sob when the record is absent/corrupt/unreadable. `raw` is the raw
 *  storage string (the rollback snapshot — one shared read). */
/**
 * @param {RoP2SavesDeps} deps
 * @returns {any}
 */
function readStoredSobResult(deps) {
  const { sobKey, readEnvelopeResult } = deps;
  const read = readEnvelopeResult(sobKey);
  if (read.status !== 'ok') return { sob: null, status: read.status, env: read.env, raw: read.raw, decodeError: null };
  const env = read.env;
  if (!env || env.corrupt || env.format !== NATIVE_OPTION_FORMAT) {
    return { sob: null, status: 'corrupt', env, raw: read.raw, decodeError: null };
  }
  try { return { sob: decodeOptionSave(fromHex(env.sob)), status: 'ok', env, raw: read.raw, decodeError: null }; }
  catch (decodeError) { return { sob: null, status: 'corrupt', env, raw: read.raw, decodeError }; }
}

/* Shared stored profile+SOB read: under patched (`b19Enabled`), always reads
 *  both `profileKey` and `sobKey` so a transient throw on either store is
 *  never misclassified as absent. */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} policy
 * @returns {any}
 */
function readStoredProfileState(deps, policy = deps.ctx.policy) {
  const { keys, readEnvelopeResult } = deps;
  const patched = b19Enabled(policy);
  const profileRead = patched ? readEnvelopeResult(keys.profileKey) : { status: 'absent', env: null, raw: null };
  const sobRead = readStoredSobResult(deps);
  const profile = patched ? parseValidProfileEnvelope(profileRead.env, keys.profileFormat) : null;
  const readError = sobRead.status === 'error' || (patched && profileRead.status === 'error');
  return {
    profileRead,
    profile,
    sobRead,
    sob: sobRead.sob,
    readError,
  };
}

/* The stored run envelope decoded — `{run, item}` halves each null when
 *  absent/unreadable (separate native files "at" / "ia"). */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} policy
 * @returns {any}
 */
function readStoredRun(deps, policy = deps.ctx.policy) {
  const { runKey, readEnvelopeResult } = deps;
  const read = readEnvelopeResult(runKey);
  /** @type {any} */ const out = { run: null, item: null, pendingBagPickups: [], readStatus: read.status, env: read.env, raw: read.raw };
  if (read.status !== 'ok') return out;
  const env = read.env;
  if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT) { out.readStatus = 'corrupt'; out.env = null; return out; }
  const activePolicy = resolveRoP2PatchPolicy(policy);
  try { if (typeof env.at === 'string' && env.at.length === RUN_SAVE_BYTES * 2) out.run = decodeRunSave(fromHex(env.at), /** @type {any} */ ({ policy: activePolicy })); } catch { out.run = null; }
  try { if (typeof env.ia === 'string' && env.ia.length === ITEM_SAVE_BYTES * 2) out.item = decodeItemSave(fromHex(env.ia)); } catch { out.item = null; }
  // ROP2-B18: web-only pending pickups only belong to a real active "at" run.
  out.pendingBagPickups = out.run ? validatedPendingBagPickups(env[PENDING_BAG_PICKUPS_FIELD], activePolicy) : [];
  return out;
}

/**
 * @param {RoP2SavesDeps} deps
 * @param {any} profileState
 * @param {any} sobEnv
 * @param {any} profileEnv
 * @param {boolean} patched
 * @returns {boolean}
 */
function commitProfilePair(deps, profileState, sobEnv, profileEnv, patched) {
  const { sobKey, keys, writeEnvelopesWithRollback, writeEnvelope } = deps;
  if (patched) {
    return writeEnvelopesWithRollback([
      [sobKey, sobEnv, profileState.sobRead.raw],
      [keys.profileKey, profileEnv, profileState.profileRead.raw],
    ]);
  }
  return writeEnvelope(sobKey, sobEnv) && writeEnvelope(keys.profileKey, profileEnv);
}

/* Native GameData_SaveEndSwitch @0x414d4 — the collection save QuikSave(1)
 *  runs at SysMenu_ProcessSave step 2 (gameover modal frame, op70 unlock). */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
function saveEndSwitch(deps, profile, opts = null) {
  const { ctx, state, publish, keys, runKey, sobKey, writeEnvelope, writeEnvelopesWithRollback } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  const game = callSeam(ctx.session, 'saveGameState');
  const live = game && typeof game === 'object' ? game : null;
  const op70Clock = live && typeof live._op70Clock === 'object' ? live._op70Clock : null;
  const endings = [...profile.endings];
  // P2-10: read profile+sob and run records before modifying any key.
  const profileState = readStoredProfileState(deps, policy);
  const saved = readStoredRun(deps, policy);
  if (patched && (profileState.readError || saved.readStatus === 'error')) {
    state.isMustRead = true;
    return false;
  }
  const options = resolveStoredOptions(
    profileState,
    defaultOptionSave(ctx.isSndVolOnOffMode ?? RUNTIME_SND_ON_OFF_MODE).options,
  );
  const liveProfile = patched ? callSeam(ctx.session, 'saveProfileState') : null;
  const smsAgreeCount = endSwitchSmsAgreeCount(profileState, profile, liveProfile);
  const { sobEnv, profileEnv } = buildProfileEnvelopes(options, endings, smsAgreeCount, keys.profileFormat);
  if (!patched) {
    if (live && '_op70Clock' in live) delete live._op70Clock;
    const sobOk = commitProfilePair(deps, profileState, sobEnv, profileEnv, false);
    publish('rop2SaveProfile', endings.join(','));
    const { item, pending, runEnv } = prepareEndSwitchRun(saved, live, op70Clock, endings, policy);
    applyEndSwitchLiveBag(live, item, pending);
    const ok = writeEnvelope(runKey, runEnv);
    state.isFileExist = true; // GameData_SaveEndSwitch @0x4166c sets _isFileExist = 1
    state.isMustRead = true; // GameData_SaveEndSwitch @0x41674 re-arms _isMustRead
    return sobOk && ok;
  }
  const clockSnap = snapshotLiveClock(live);
  let prepared;
  try {
    prepared = prepareEndSwitchRun(saved, live, op70Clock, endings, policy);
  } catch (error) {
    restoreLiveClockSnap(live, clockSnap);
    state.isMustRead = true;
    throw error;
  }
  const ok = writeEnvelopesWithRollback([
    [sobKey, sobEnv, profileState.sobRead.raw],
    [keys.profileKey, profileEnv, profileState.profileRead.raw],
    [runKey, prepared.runEnv, saved.raw],
  ]);
  if (!ok) {
    restoreLiveClockSnap(live, clockSnap);
    state.isMustRead = true;
    return false;
  }
  applyEndSwitchLiveBag(live, prepared.item, prepared.pending);
  publish('rop2SaveProfile', endings.join(','));
  state.isFileExist = true;
  state.isMustRead = true;
  return true;
}

/**
 * @param {RoP2SavesDeps} deps
 * @param {any} overrides
 * @param {any} opts
 * @returns {any}
 */
function buildRunSaveEnvelope(deps, overrides = null, opts = null) {
  const { ctx, publish } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  // The codec-shaped projection (mapId, recomputed compPercent, renamed
  // door bank, timer2 remaining + s8 tick alarms); the live game is the
  // fallback so stub sessions without the seam keep their old behaviour.
  const projected = callSeam(ctx.session, 'saveRunRecord') ?? callSeam(ctx.session, 'saveGameState');
  if (!projected) { publish('rop2SaveError', 'rop2 saves: saveGameState seam missing'); return null; }
  const game = overrides && typeof overrides === 'object' ? { ...projected, ...overrides } : projected;
  const item = callSeam(ctx.session, 'saveItemState') ?? { itemSlots: game.itemSlots ?? [], collSwitch: game.collSwitch ?? 0 };
  // ROP2-B18: the validated live queue rides THIS envelope only on a
  // successful write below (one setItem of the whole envelope, so a
  // refused write retains the prior disk contents byte-for-byte, queue
  // included). Loader auto-saves reach here after initForRestart/
  // initSwitch already cleared the queue, so they write no field.
  const pending = livePendingBagPickups(deps, item, policy);
  const at = encodeRunSave(game, /** @type {any} */ ({ policy }));
  const ia = encodeItemSave(item);
  return {
    format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(),
    at: toHex(at), ia: toHex(ia),
    ...pendingBagPickupsField(pending, policy),
  };
}

/* Native GameData_SaveGame + GameData_SaveItemData: "at" + "ia".
 *  `overrides` replaces projected record lanes for the loader auto-saves
 *  (GameData_LoadGame @0x42698 runs SaveGame right after
 *  initForRestart/initSwitch zeroed `_curMapNum`/`_iMapTitleIdx`/
 *  `_iMiniMapIdx`, before the map-0 load stamps anything). */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} overrides
 * @param {any} opts
 * @returns {boolean}
 */
function saveRun(deps, overrides = null, opts = null) {
  const { ctx, state, publish, runKey, writeEnvelope } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  try {
    const envelope = buildRunSaveEnvelope(deps, overrides, { policy });
    if (!envelope) return false;
    const live = callSeam(ctx.session, 'saveGameState');
    // @0x419b0 strd: the clamped playtime goes back into `_lPlayTime`;
    // @0x41a50-0x41a5c: clearCnt==1 copies it into `_lRankTime` (the
    // codec already wrote the same values into the record).
    if (!patched) foldLiveClock(live, policy);
    const ok = writeEnvelope(runKey, envelope);
    if (ok) {
      if (patched) foldLiveClock(live, policy);
      state.isFileExist = true; // GameData_SaveGame @0x41a30..0x41a3c sets _isFileExist = 1
      state.isMustRead = true; // GameData_SaveGame @0x41a3c..0x41a44 re-arms _isMustRead
      publish('rop2SaveStored', `${RUN_SAVE_BYTES}+${ITEM_SAVE_BYTES}B@${runKey}`);
      publish('rop2SaveHasRun', '1');
      return true;
    }
    if (!patched) {
      state.isFileExist = true;
      state.isMustRead = true;
    }
    const hasPrior = hasRunSave(deps, { policy, reportReadFailure: patched });
    if (hasPrior === true) publish('rop2SaveHasRun', '1');
    else if (hasPrior === false) publish('rop2SaveHasRun', '0');
    return false;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* GameData_SaveItemData @0x40cfc: write ONLY the 25-byte "ia" record from
 *  the live bag + `_switchColl`, leaving any stored "at" untouched (the
 *  purchase success path GameData_SaveItemData @0x40d4c). */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} opts
 * @returns {any}
 */
function saveItemRecord(deps, opts = null) {
  const { ctx, publish, runKey, readEnvelopeResult, writeEnvelope } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const item = callSeam(ctx.session, 'saveItemState');
  if (!item) { publish('rop2SaveError', 'rop2 saves: saveItemState seam missing'); return false; }
  try {
    const read = readEnvelopeResult(runKey);
    // P2-10: a refused read (patched) blocks the rewrite — proceeding would
    // drop the stored "at" (no-at envelope) and report a false purchase
    // success. Absence, ia-only and corrupt envelopes keep their existing
    // paths below; strict-original keeps the native overwrite.
    if (read.status === 'error' && b19Enabled(policy)) {
      return { ok: false, reason: 'storage-read-failed' };
    }
    const env = read.env;
    /** @type {any} */ const next = { format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(), ia: toHex(encodeItemSave(item)) };
    if (env && !env.corrupt && env.format === NATIVE_RUN_FORMAT && typeof env.at === 'string') next.at = env.at;
    // ROP2-B18: "ia" and the queue only coexist with a real active "at" run
    // (never persist stale queue entries onto ia-only or at:'' envelopes).
    if (hasValidRunSaveData(next.at)) {
      Object.assign(next, pendingBagPickupsField(livePendingBagPickups(deps, item, policy), policy));
    }
    const ok = writeEnvelope(runKey, next);
    if (ok) publish('rop2SaveItem', `${ITEM_SAVE_BYTES}B`);
    return ok;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* GameData_LoadItemData @0x40d64: read the stored 25-byte "ia" and install
 *  it on the live bag + `_switchColl` (Item_setSaveData @0x40da8); a missing
 *  record runs Item_createItem @0x40dcc (empty bag, collSwitch 0). NetMenu
 *  state 30 entry @0x6c988 calls this on every shop open. */
/**
 * @param {RoP2SavesDeps} deps
 * @returns {any}
 */
function loadItemRecord(deps) {
  const { ctx, publish } = deps;
  const game = callSeam(ctx.session, 'saveGameState');
  if (!game || typeof game !== 'object') return false;
  const stored = readStoredRun(deps);
  // P2-10: a refused read (patched) must not clear the live bag into the
  // empty-bag arm — the stored bag is unread, not absent; retry replays.
  // The tagged refusal lets the shop-entry caller block entry instead of
  // buying against a stale/empty live bag (a missing seam is not this).
  if (stored.readStatus === 'error' && b19Enabled(ctx.policy)) return { ok: false, reason: 'storage-read-failed' };
  try {
    if (stored.item) {
      applyItemLoad(game, encodeItemSave(stored.item), { full: true });
      // ROP2-B18: stored.pendingBagPickups is [] unless a real "at" exists.
      installPendingBagPickups(game, stored.pendingBagPickups, ctx.policy);
    } else {
      game.itemSlots = [];
      game.collSwitch = 0;
      installPendingBagPickups(game, [], ctx.policy);
    }
    return true;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* `_iDidAgreeSmsCnt @0xa33cb` as stored in "sob" byte 11
 *  (OptMenu_ReadFile @0x468c4 / OptMenu_saveFile @0x466ec). */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} opts
 * @returns {any}
 */
function readSmsAgreeCount(deps, opts = null) {
  const { ctx } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  const profileState = readStoredProfileState(deps, policy);
  if (profileState.sob) return profileState.sob.smsAgreeCount & 0xff;
  if (patched && profileState.profile && profileState.profile.hasSms) {
    return profileState.profile.smsAgreeCount & 0xff;
  }
  const p = callSeam(ctx.session, 'saveProfileState');
  const liveCount = p?.smsAgreeCount ?? (patched ? p?.didAgreeSmsCnt : undefined);
  if (Number.isInteger(liveCount)) return (liveCount | 0) & 0xff;
  if (patched && profileState.readError) return null;
  return 0;
}

/* OptMenu_saveFile @0x46690: rewrite "sob" preserving its 7 option bytes
 *  and 4 ending bytes, storing the acknowledged SMS count at offset 11. */
/**
 * @param {RoP2SavesDeps} deps
 * @param {number} count
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
function saveSmsAgreeCount(deps, count, profile = null, opts = null) {
  const { ctx, publish, sobKey, keys, writeEnvelope } = deps;
  if (!Number.isInteger(count) || count < 0 || count > 255) {
    publish('rop2SaveError', `rop2 saves: smsAgreeCount ${String(count)} outside u8`);
    return false;
  }
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  try {
    const profileState = readStoredProfileState(deps, policy);
    // P2-10: a refused "sob" or "profile" read (patched) aborts before rewrite.
    if (patched && profileState.readError) return false;
    const p = profile ?? callSeam(ctx.session, 'saveProfileState');
    const options = resolveStoredOptions(
      profileState,
      Array.isArray(p?.options) ? [...p.options] : defaultOptionSave(ctx.isSndVolOnOffMode ?? RUNTIME_SND_ON_OFF_MODE).options,
    );
    const endings = resolveStoredEndings(profileState, p);
    const { sobEnv, profileEnv } = buildProfileEnvelopes(options, endings, count, keys.profileFormat);
    return patched ? commitProfilePair(deps, profileState, sobEnv, profileEnv, true) : writeEnvelope(sobKey, sobEnv);
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* Native OptMenu_saveFile / GameData_SaveEndSwitch ("sob") PLUS the
 *  JSON profile envelope the harness mirrors (roomofprey2.profile). */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
function saveProfile(deps, profile, opts = null) {
  const { ctx, publish, keys } = deps;
  const p = profile ?? callSeam(ctx.session, 'saveProfileState');
  if (!p) { publish('rop2SaveError', 'rop2 saves: profile object required'); return false; }
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  try {
    // P2-10: ONE shared read feeds SMS fallback and rollback snapshots.
    const profileState = readStoredProfileState(deps, policy);
    if (patched && profileState.readError) return false;
    const rawSms = p.smsAgreeCount ?? p.didAgreeSmsCnt;
    const fallbackSms = patched
      ? (profileState.sob?.smsAgreeCount ?? profileState.profile?.smsAgreeCount ?? 0)
      : (profileState.sob?.smsAgreeCount ?? 0);
    const smsAgreeCount = Number.isInteger(rawSms) ? ((rawSms | 0) & 0xff) : fallbackSms;
    const { sobEnv, profileEnv } = buildProfileEnvelopes(p.options, p.endings, smsAgreeCount, keys.profileFormat);
    const ok = commitProfilePair(deps, profileState, sobEnv, profileEnv, patched);
    if (!ok && patched) {
      applyRoP2Patch(policy, 'ROP2-B19', 'OptMenu_saveFile:option-save-failure', {});
      return false;
    }
    publish('rop2SaveProfile', [...p.endings].join(','));
    return ok;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/**
 * @param {RoP2SavesDeps} deps
 * @returns {boolean}
 */
function clearRunRecord(deps) {
  const { state, publish, runKey, storageOf } = deps;
  const storage = storageOf();
  if (!storage) return false;
  try { storage.removeItem(runKey); } catch { return false; }
  state.isFileExist = false;
  publish('rop2SaveHasRun', '0');
  return true;
}

/* `MX_sdRemove("at")` — NewGame_selectNewGame @0x75400 on the 처음부터
 *  예, BEFORE the '삭제되었습니다.' notice (@0x7543c): the "at" file goes,
 *  the "ia" file stays on disk (New Game's LoadGame later filters it).
 *  The envelope keeps its `ia` half; hasRunSave() then reads false. */
// ORIGINAL-BUG P2-S07-R4-V01: GameData_isExistKGData @0x40cd0 tests MX_sdGetSize("at") >= 0; interrupted new-game deletion leaves zero-length header
/**
 * @param {RoP2SavesDeps} deps
 * @returns {boolean}
 */
function removeSavesRunRecord(deps) {
  const { ctx, state, publish, runKey, readEnvelope, writeEnvelope } = deps;
  const env = readEnvelope(runKey);
  if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT) return false;
  // ROP2-B18: the web-only queue field dies with the deleted "at" (not
  // copied into this ia-only envelope), exactly like the run record.
  /** @type {any} */ const next = { format: NATIVE_RUN_FORMAT, savedAtMs: env.savedAtMs, at: '' };
  if (typeof env.ia === 'string') next.ia = env.ia;
  const ok = writeEnvelope(runKey, next);
  if (ok) {
    const game = callSeam(ctx.session, 'saveGameState');
    if (game && typeof game === 'object' && 'pendingBagPickups' in game) {
      game.pendingBagPickups = [];
    }
    state.isFileExist = false; // NewGame_selectNewGame @0x7542c strb #0, [_isFileExist]
    state.isMustRead = true; // NewGame_selectNewGame @0x75434 strb #1, [_isMustRead]
    publish('rop2SaveHasRun', '0');
  }
  return ok;
}

/* Patched mode atomically rolls back/aborts collection flushes on any
 *  read/write refusal, so the host skips its legacy profile-only fallback. */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
function flushCollectionSave(deps, profile, opts = null) {
  const { ctx, state, publish } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const p = profile ?? callSeam(ctx.session, 'saveProfileState');
  if (!p || !Array.isArray(p.endings)) {
    if (b19Enabled(policy)) state.isMustRead = true;
    publish('rop2SaveError', 'rop2 saves: profile object required');
    return false;
  }
  try {
    return saveEndSwitch(deps, p, opts);
  } catch (error) {
    if (b19Enabled(policy)) state.isMustRead = true;
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* JSON envelope first, native "sob" mirror second, OptMenu_setFirst
 *  defaults last (never a throw on a fresh device). */
/**
 * @param {RoP2SavesDeps} deps
 * @param {any} opts
 * @returns {any}
 */
function loadProfile(deps, opts = null) {
  const { ctx, publish, keys, readEnvelope } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const defaultResult = () => ({
    ...defaultOptionSave(ctx.isSndVolOnOffMode === true),
    endings: [0, 0, 0, 0],
    smsAgreeCount: 0,
    didAgreeSmsCnt: 0,
    via: 'default',
  });
  if (b19Enabled(policy)) {
    const stored = readStoredProfileState(deps, policy);
    if (stored.readError) return { ...defaultResult(), via: 'error', readFailed: true };
    if (stored.profile) {
      const smsAgreeCount = stored.profile.hasSms
        ? stored.profile.smsAgreeCount
        : (stored.sob ? (stored.sob.smsAgreeCount & 0xff) : 0);
      return {
        options: [...stored.profile.options],
        endings: [...stored.profile.endings],
        smsAgreeCount,
        didAgreeSmsCnt: smsAgreeCount,
        via: 'profile',
      };
    }
    if (stored.sob) return formatLoadedSob(stored.sob);
    if (stored.sobRead.decodeError) {
      publish('rop2SaveError', `sob decode: ${String(stored.sobRead.decodeError?.message ?? stored.sobRead.decodeError)}`);
    }
    return defaultResult();
  }
  const env = readEnvelope(keys.profileKey);
  if (env && !env.corrupt && env.format === keys.profileFormat
    && Array.isArray(env.options) && Array.isArray(env.endings)) {
    const smsAgreeCount = ((env.smsAgreeCount ?? env.didAgreeSmsCnt ?? 0) | 0) & 0xff;
    return { options: [...env.options], endings: [...env.endings], smsAgreeCount, didAgreeSmsCnt: smsAgreeCount, via: 'profile' };
  }
  const sobRead = readStoredSobResult(deps);
  if (sobRead.sob) return formatLoadedSob(sobRead.sob);
  if (sobRead.decodeError) {
    publish('rop2SaveError', `sob decode: ${String(sobRead.decodeError?.message ?? sobRead.decodeError)}`);
  }
  return defaultResult();
}

/**
 * @param {RoP2SavesDeps} deps
 * @returns {boolean}
 */
function clearSavesAll(deps) {
  const { state, publish, runKey, sobKey, keys, storageOf } = deps;
  const storage = storageOf();
  if (!storage) return false;
  try {
    storage.removeItem(runKey);
    storage.removeItem(sobKey);
    storage.removeItem(keys.profileKey);
  } catch { return false; }
  state.isFileExist = false;
  publish('rop2SaveHasRun', '0');
  publish('rop2SaveProfile', '');
  return true;
}

/**
 * @param {RoP2SavesCtx} [ctx]
 * @returns {any}
 */
export function createRoP2SavesAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const keys = { ...ROP2_PACK.storage, ...(ctx.storageKeys ?? {}) };
  const runKey = `${keys.savePrefix}${RECORD_NAMES.at}`; // roomofprey2.save.at
  const sobKey = `${keys.savePrefix}${RECORD_NAMES.sob}`; // roomofprey2.save.sob
  const storageOf = () => safeBrowserStorage(ctx.storage);
  // `_isMustRead` mirror (.data @0x8d2d8, init 1): StartMenu_OnMsgOpen
  // @0x751b8 runs GameData_LoadForMainMenu only while set; every
  // GameData_SaveGame @0x41a3c, SaveEndSwitch @0x41674 and QuitGame
  // re-arms it.
  const state = { mounted: false, isMustRead: true, isFileExist: false };
  const { readEnvelopeResult, readEnvelope, writeEnvelope, writeEnvelopesWithRollback } =
    createEnvelopeIO(storageOf, publish);
  const savesDeps = {
    ctx, state, publish, keys, runKey, sobKey, storageOf,
    readEnvelope, readEnvelopeResult, writeEnvelope, writeEnvelopesWithRollback,
  };
  return Object.freeze({
    surface: 'saves',
    /** @returns {boolean} */
    mount() {
      state.mounted = true;
      publish('rop2SaveHasRun', hasRunSave(savesDeps) ? '1' : '0');
      return true;
    },
    /** @param {any} [overrides] @param {any} [opts] @returns {boolean} */
    saveRun: (overrides, opts) => saveRun(savesDeps, overrides, opts),
    /** @returns {any} */
    loadForMainMenu: () => loadForMainMenu(savesDeps),
    /** @param {any} session @returns {boolean | null} */
    reloadTitleRun(session) { return reloadTitleRun(savesDeps, session); },
    /** @returns {boolean} */
    markMustRead: () => markMustRead(savesDeps),
    /** @param {any} profile @param {any} [opts] @returns {boolean} */
    beginNewGame: (profile, opts) => beginNewGame(savesDeps, profile, opts),
    /** @param {any} [opts] @returns {boolean | null} */
    hasRunSave: (opts) => hasRunSave(savesDeps, opts),
    /** @param {any} [opts] @returns {boolean} */
    isExistKGData: (opts) => isExistKGData(savesDeps, opts),
    /* Read-only decode of the stored "at" record (null when absent or
     *  unreadable) — what GameData_LoadForMainMenu @0x40df4 leaves in the
     *  globals the start-menu popups print (NewGame_Render @0x756d8-0x757d8:
     *  _iMiniMapIdx / _iMapTitleIdx / _iCurTeamIdx / _lPlayTime). Never
     *  touches the live state. */
    /** @param {any} [opts] @returns {any} */
    peekRun: (opts) => readStoredRun(savesDeps, opts?.policy ?? ctx.policy).run,
    /** @param {any} [opts] @returns {any} */
    loadRun: /** @type {(opts?: any) => any} */ (({ full = true, handoff = true, policy = null, deferLoaderAutosave = false } = {}) => loadStoredRun(savesDeps, { full, handoff, policy, deferLoaderAutosave })),
    /** @returns {boolean} */
    clearRun: () => clearRunRecord(savesDeps),
    /** @returns {boolean} */
    removeRunRecord: () => removeSavesRunRecord(savesDeps),
    /** @param {any} profile @param {any} [opts] @returns {boolean} */
    saveProfile: (profile, opts) => saveProfile(savesDeps, profile, opts),
    /** @param {any} [opts] @returns {any} */
    saveItemRecord: (opts) => saveItemRecord(savesDeps, opts),
    /** @returns {any} */
    loadItemRecord: () => loadItemRecord(savesDeps),
    /** @param {any} [opts] @returns {any} */
    readSmsAgreeCount: (opts) => readSmsAgreeCount(savesDeps, opts),
    /** @param {number} count @param {any} [profile] @param {any} [opts] @returns {boolean} */
    saveSmsAgreeCount: (count, profile, opts) => saveSmsAgreeCount(savesDeps, count, profile, opts),
    /* Patched mode atomically rolls back/aborts collection flushes on any
     *  read/write refusal, so the host skips its legacy profile-only fallback. */
    /** @returns {boolean} */
    get handlesCollectionFailure() {
      return b19Enabled(ctx.policy);
    },
    /* The collection save QuikSave(1) runs (gameover modal @0x43c48, op70
     *  unlock tail @0x3a97c → ProcessSave step 2): the whole
     *  GameData_SaveEndSwitch @0x414d4 unit — sob (+profile JSON) with the
     *  stored options preserved, the `at` patch (always written) and the `ia`
     *  live-bag restore + re-save. Host seam 'gameoverFlushEndings' must call
     *  THIS, not saveProfile alone. */
    /** @param {any} profile @param {any} [opts] @returns {boolean} */
    flushCollectionSave: (profile, opts) => flushCollectionSave(savesDeps, profile, opts),
    /* JSON envelope first, native "sob" mirror second, OptMenu_setFirst
     *  defaults last (never a throw on a fresh device). */
    /** @param {any} [opts] @returns {any} */
    loadProfile: (opts) => loadProfile(savesDeps, opts),
    /** @returns {boolean} */
    clearAll: () => clearSavesAll(savesDeps),
    /** @returns {number} */
    tick() { return 0; },
    /** @returns {null} */
    paint() { return null; },
    /** @returns {null} */
    handlePointer() { return null; },
    /** @returns {null} */
    handleClientPointer() { return null; },
    /** @returns {null} */
    handleKey() { return null; },
    /** @returns {boolean} */
    dismiss() { return false; },
    /** @returns {boolean} */
    unmount() { state.mounted = false; return true; },
    /** @returns {any} */
    status: () => savesAdapterStatus(savesDeps),
    // Pure codec mirror for the harness:
    envelopeKeys: Object.freeze({ runKey, sobKey, profileKey: keys.profileKey }),
    /** @returns {any} */
    json() { return jsonCap(savesAdapterStatus(savesDeps)); },
  });
}
