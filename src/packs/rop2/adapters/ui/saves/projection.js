// @ts-check
/* Rop2 saves adapter — projection module (split from saves.js; the saves.js facade is the public entrypoint). */
import { encodeItemSave, applyItemLoad } from '../../../domain/saves.js';
import { npcSwitchBank } from '../../../domain/state.js';
import { computeCompPercent, countCollections } from '../../../application/collection.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { clampNonNegativeClock } from './clock.js';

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
 * Project a live Rop2 session onto the codec-shaped 27-field run-record object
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
export function projectRunSceneMeta(session, g, u8) {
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
export function projectRunClocks(session, g, opts) {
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
    throw new TypeError('projectRoP2RunRecord: live Rop2 session required');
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
    throw new TypeError('importRoP2RunRecord: live Rop2 session with game required');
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
 * @param {any} game
 * @param {any} storedItem
 * @param {any} policy
 * @returns {void}
 */
export function applyNewGameItemReset(game, storedItem, policy) {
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
