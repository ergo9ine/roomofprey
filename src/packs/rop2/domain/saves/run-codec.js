// @ts-check
/** Run-save encode/decode and load-mode application. */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';
import { RUN_SAVE_BYTES, RESTART_CARRYOVER_FIELDS } from './shared.js';
import { RUN_SAVE_FIELDS } from './run-fields.js';
import { asRecordBytes, requireU8, clampClockWord, clampPlaytime, clearPendingBagPickupsIfPresent, writeField, readField } from './codec.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

/* -------------------------------------------------------------- "at" codec -- */

/**
 * Serialise the plaintext 508-byte "at" record (GameData_SaveGame 0x41750).
 * Two native write-side side effects are replicated FAITHFULLY here:
 *  - playTimeMs is clamped to PLAYTIME_CLAMP_MS (0x42ad0; the native ALSO
 *    folds the clamp back into live _lPlayTime — the VM owner mirrors that);
 *  - when clearCount === 1 the native stores playTime INTO _lRankTime first
 *    (0x419b8/0x41a50), so the rank slot gets the clamped playTime.
 * Values the state omits encode as 0/zeros (the native memset base).
 * @param {Record<string, any>} state plain run-state object
 * @param {{ policy?: Rop2Policy | null } | null} [opts] optional patch policy
 * @returns {Uint8Array} the 508-byte "at" record
 */
export function encodeRunSave(state, opts = null) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('encodeRunSave: run-state object required');
  }
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  const bytes = new Uint8Array(RUN_SAVE_BYTES);
  for (const field of RUN_SAVE_FIELDS) {
    let value = state[field.name];
    if (field.name === 'rankTimeMs' && requireU8(state.clearCount, 'clearCount') === 1) {
      value = clampPlaytime(state.playTimeMs, policy); // @0x419b0 strd back, then @0x41a50 ldrd -> _lRankTime
    }
    writeField(bytes, field, value, policy);
  }
  return bytes;
}

/**
 * Deserialize the 508-byte "at" record into the plain run-state field set
 * (round-trip inverse of encodeRunSave; banks come back at full fixed width,
 * so decode(encode(state)) re-encodes byte-identically).
 * @param {Rop2RecordBytes} bytes the 508-byte "at" record
 * @param {{ policy?: Rop2Policy | null } | null} [opts] optional patch policy
 * @returns {Record<string, any>} plain run-state field set
 */
export function decodeRunSave(bytes, opts = null) {
  const src = asRecordBytes(bytes, RUN_SAVE_BYTES, 'decodeRunSave');
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  /** @type {Record<string, any>} */
  const out = {};
  for (const field of RUN_SAVE_FIELDS) out[field.name] = readField(src, field);
  out.playTimeMs = clampClockWord('playTimeMs', out.playTimeMs, policy, 'GameData_LoadGame:clamp-decoded-playTimeMs');
  out.rankTimeMs = clampClockWord('rankTimeMs', out.rankTimeMs, policy, 'GameData_LoadGame:clamp-decoded-rankTimeMs');
  return out;
}

/**
 * [p2-F1] p2c-restart-no-reset — the port of GameData_initForRestart 0x42098,
 * the reset Restart (_iNewMenuState == 2, LoadGame r0 == 0) runs BEFORE it
 * restores the six carry-over fields. The native zeroes the run banks (event
 * 51B / npc 251B / door 63B via the 0x42140/0x42160/0x42180 `cmp` loops),
 * re-inits select/situ all-off (GameData_setSelectSituAllOff 0x40768), stamps
 * the keyword-access restart default {0,0,0,2} (0x42234), disarms the tick
 * alarms (timerTick*=-1, 0x42214) and runs GameFrame_TimerInit 0x431fc (the
 * verifier's correction: the 0x431fc callee is TIMER INIT, NOT GameData_initSwitch,
 * which lives 0x407bc on a different LoadGame arm). It mutates the LIVE run
 * state so the abandoned run's switches can never leak into the new one.
 *
 * The prologue 0x420a0-0x420ec ALSO zeroes `_mapToLoad`/`_curMapNum`
 * (strh #0), `_iMapTitleIdx`/`_iMiniMapIdx`, `_iCurPlayerIdx 0x97fa4` (the
 * port's heroChar, strb 0x420e4) and `_iCurTeamIdx 0x97fa5` (teamIdx, strb
 * 0x420ec): the hero/team reset is ported here; the map id stays with the
 * host handoff (Restart/New Game land on map 0 — the zeroed `_mapToLoad`).
 *
 * It deliberately does NOT touch _switchColl, the live item bag, or the six
 * collection carry-overs: those are owned by the following
 * applyLoad({full:false}) (the six) or applyItemLoad({full:false}) =
 * Item_removeAllExceptCollItem 0x57074 (the bag). `initForRestart` then
 * `applyLoad` then `applyItemLoad` reproduces the native LoadGame(r0==0) order
 * exactly.
 *
 * @param {Record<string, any>} state live session.game (mutated in place; identity kept)
 * @returns {Record<string, any>} state
 */
export function initForRestart(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('initForRestart: session state object required');
  }
  if ('_op70Clock' in state) delete state._op70Clock;
  // @0x420c8-0x420ec: title/minimap stamps, hero (_iCurPlayerIdx) and team
  // (_iCurTeamIdx) all strb #0.
  state.mapTitleIdx = 0;
  state.miniMapIdx = 0;
  state.heroChar = 0;
  state.teamIdx = 0;
  // Zero the run banks (@0x42140/0x42160/0x42180 memset loops + setSelectSituAllOff @0x40768).
  state.eventBytes = [];
  state.charBytes = [];
  state.passCharBytes = [];
  state.selectBytes = [];
  state.situBytes = [];
  state.eachMapSituBytes = [0, 0, 0, 0, 0, 0, 0];
  state.doorBytes = [];
  state.npcBytes = [];
  // Derived switch containers the entry replay rebuilds from the zeroed banks.
  state.doorSwitchBytes = [];
  state.npcSwitches = Object.create(null);
  // Keyword-access restart default (@0x42234).
  state.keywordAccessStatus = [0, 0, 0, 2];
  // GameFrame_TimerInit @0x431fc + the disarmed tick alarms (@0x42214).
  state.timer2 = { limitMs: 0, elapsedMs: 0, paused: false, loaded: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 };
  state.timer = { minutes: 0, running: false };
  state.timerRemainingMs = 0;
  state.timerTickTime = -1;
  state.timerTickEvtNum = -1;
  // ROP2-B18: the web-only delayed-pickup queue belongs to the abandoned run;
  // a Restart must never deliver its pickups into the filtered carry-over bag.
  clearPendingBagPickupsIfPresent(state);
  return state;
}

/**
 * `GameData_initSwitch 0x407bc` — the NEW GAME wipe. Native reaches it from
 * `GameData_LoadGame 0x426b4` whenever no "at" record exists, which New Game
 * guarantees (`NewGame_selectNewGame 0x75400` MX_sdRemove("at") on the
 * confirm, T_MAINM[4] "저장 데이터와 컬렉션을 모두 초기화하고 새로 시작합니다").
 * Unlike initForRestart it ALSO clears the collection: `_switchKeyword` (0x2a
 * loop 0x407ec), `_switchProfile` (0x17 loop 0x4080c) and the 4-byte ending
 * bank `_switchEnd` (0x408d0-0x408dc) — passed here as `profile` (the port's
 * persistent profile owns the ending bank) — plus `_switchShowHero`
 * (0x40904/0x4090c) and the keyword-access default {0,0,0,2} (0x4094c).
 * The run banks it clears (char/select/event/npc/door/passChar + situ/each-map
 * situ via setSelectSituAllOff 0x40768) match initForRestart's. It never
 * touches `_iClearCnt`, `_switchListUpChar`, `_switchColl` or the bag.
 *
 * @param {Record<string, any>} state live session.game (mutated in place)
 * @param {Record<string, any> | null} [profile] session profile whose `endings` bank is zeroed in place
 * @param {{ policy?: Rop2Policy | null } | null} [opts] optional patch policy
 * @returns {Record<string, any>} state
 */
export function initSwitch(state, profile = null, opts = null) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('initSwitch: session state object required');
  }
  if ('_op70Clock' in state) delete state._op70Clock;
  // ORIGINAL-BUG P2-S15-05: New game retains the old collection character roster
  if (applyRoP2Patch(opts?.policy, 'ROP2-B15', 'GameData_initSwitch:clear-listUpChar')) {
    state.listUpCharBytes = [];
  }
  state.charBytes = [];
  state.keywordBytes = [];
  state.profileSwitchBytes = [];
  state.selectBytes = [];
  state.eventBytes = [];
  state.npcBytes = [];
  state.doorBytes = [];
  state.passCharBytes = [];
  state.situBytes = [];
  state.eachMapSituBytes = [0, 0, 0, 0, 0, 0, 0];
  state.doorSwitchBytes = [];
  state.npcSwitches = Object.create(null);
  state.showHero = 0;
  state.keywordAccessStatus = [0, 0, 0, 2];
  clearPendingBagPickupsIfPresent(state); // ROP2-B18: the new-run wipe kills the old run's web-only queue
  if (profile && Array.isArray(profile.endings)) profile.endings.fill(0); // @0x408d0-0x408dc
  return state;
}

/**
 * Apply a run record to a live session state, implementing BOTH native
 * GameData_LoadGame modes (r0 branch 0x4239c):
 *   applyLoad(state, record, { full: true })   — Continue/New-game probe:
 *     restore every field of the table (the native full path also arms
 *     GameFrame_loadTimer 0x431cc PAUSED and the VM owner performs the
 *     enter-map handoff AFTER installing, so the entry chunk rebuilds the
 *     RUN_SAVE_NOT_PERSISTED containers from the restored banks).
 *   applyLoad(state, record, { full: false })  — Restart (_iNewMenuState==2):
 *     the VM owner has run the initForRestart 0x42098 reset; ONLY the
 *     RESTART_CARRYOVER_FIELDS six (clearCount, compPercent, _switchKeyword,
 *     _switchProfile, _switchListUpChar, _switchShowHero) are restored — no
 *     map, no timer, no tick alarm, no run banks (0x42798 body).
 * Mutates and returns `state`. Pure w.r.t. storage; never reads "ia"/"sob".
 * @param {Record<string, any>} state live session state (mutated)
 * @param {Rop2RecordBytes} record the 508-byte "at" record
 * @param {object} opts load options
 * @param {boolean} [opts.full] true = full restore, false = Restart carry-over
 * @param {Rop2Policy | null} [opts.policy] patch policy
 * @returns {Record<string, any>} the same state object
 */
export function applyLoad(state, record, { full, policy = null } = {}) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('applyLoad: session state object required');
  }
  if (typeof full !== 'boolean') {
    throw new TypeError('applyLoad: options.full must be an explicit boolean (native GameData_LoadGame r0: 1 = full restore, 0 = Restart carry-over)');
  }
  const loaded = decodeRunSave(record, { policy });
  if ('_op70Clock' in state) delete state._op70Clock;
  const keep = full ? null : new Set(RESTART_CARRYOVER_FIELDS);
  for (const field of RUN_SAVE_FIELDS) {
    if (keep !== null && !keep.has(field.name)) continue;
    // [round-2 item 7] The answer stores keep the port's -1 "unset" cell
    // (the native 0xFF .bss cell, minigames/contract.js "Unset = −1") —
    // exactly what GameData_LoadForMainMenu's install does
    // (host saves.loadForMainMenu) — never the raw 255 byte.
    state[field.name] = field.allowMinusOne
      ? loaded[field.name].map((/** @type {number} */ b) => (b === 0xff ? -1 : b))
      : loaded[field.name];
  }
  // ROP2-B18: a non-full (Restart) load abandons the live run, so its web-only
  // delayed-pickup queue must not leak into the carry-over run. A full load
  // leaves the queue to the envelope layer, which installs the stored queue.
  if (!full) clearPendingBagPickupsIfPresent(state);
  return state;
}
