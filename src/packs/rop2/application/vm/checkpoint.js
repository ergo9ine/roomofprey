// @ts-check
/** Pack 2 VM session profile, checkpoint export/import and snapshot. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { PROFILE_VERSION, getSwitchEnd } from '../../../../platform/classic/profile.js';
import { createGameState } from '../../../../platform/classic/state.js';
import { mapNpcSwitchSlot, NPC_ROWS_PER_MAP } from '../../domain/saves.js';
import { extendRoP2State, ROP2_ITEM_SLOT_COUNT, setSwitchNpcRow, npcSwitchBank, NPC_SWITCH_BYTES } from '../../domain/state.js';
import { createRoP2Options } from '../../domain/options.js';
import { RUN_SAVE_TRANSIENT_FIELDS, mapBackImgIdxOf } from './shared.js';
import { PackError } from '../../../../platform/primitives/errors.js';

/*
 * G2 — pack-aware persistent-profile API. The RoP1 base validates through
 * `profile.js` with the 3-byte default layout and THROWS on RoP2's 4-byte
 * bank; every profile entry point here passes `this.endingLayout`
 * (registry game-2 `endings` = { bankBytes: 4, maxId: 29 }). RoP1's
 * profile.js itself stays byte-identical.
 *
 * Options ride SEPARATELY from the shared profile object: the live vector
 * is `this.rop2Options` (the 8-byte `_iOptionSel` mirror above) and the
 * export carries the SEVEN persisted bytes (`cmp r3,#7 @0x466b0`) plus the
 * 4-byte `_switchEnd` bank — exactly what `encodeOptionSave`
 * (src/game/rop2/saves.js) requires. The shared `exportProfile`
 * validator is deliberately NOT used: its `requireOptions` demands
 * RoP1's 5-option shape.
 */
/** @this {any} */
export function exportProfileImpl() {
  const endings = this.profile.endings;
  if (!Array.isArray(endings) || endings.length !== this.endingLayout.bankBytes) {
    throw new RangeError(`RoP2 exportProfile: ${this.endingLayout.bankBytes}-byte ending bank required, got ${Array.isArray(endings) ? endings.length : typeof endings}`);
  }
  for (let i = 0; i < endings.length; i += 1) {
    if (!Number.isInteger(endings[i]) || endings[i] < 0 || endings[i] > 255) {
      throw new RangeError(`RoP2 exportProfile: endings[${i}] must be a u8, got ${String(endings[i])}`);
    }
  }
  const options = this.rop2Options.slice(0, 7);
  if (options.length !== 7) {
    throw new RangeError(`RoP2 exportProfile: SEVEN persisted option bytes required (OptMenu_saveFile @0x466b0 cmp r3,#7), got ${options.length}`);
  }
  for (let i = 0; i < options.length; i += 1) {
    if (!Number.isInteger(options[i]) || options[i] < 0 || options[i] > 255) {
      throw new RangeError(`RoP2 exportProfile: options[${i}] must be a u8, got ${String(options[i])}`);
    }
  }
  return {
    version: PROFILE_VERSION,
    endings: [...endings],
    options,
    smsAgreeCount: (this.profile.didAgreeSmsCnt | 0) & 0xff,
    didAgreeSmsCnt: (this.profile.didAgreeSmsCnt | 0) & 0xff,
  };
}

/* Live `_iDidAgreeSmsCnt @0xa33cb` (OptMenu_saveFile byte 11). */
/** @this {any} */
export function getRoP2SmsAgreeCountImpl() {
  return this.profile.didAgreeSmsCnt;
}

/* NetMenu_KeyPressed state-23 OK @0x6d118-0x6d128 increments the byte
 *  (strb wraps at 255); the following OptMenu_saveFile @0x466ec persists
 *  it at sob byte 11. */
/** @param {any} value @returns {any}
 * @this {any}
 */
export function setRoP2SmsAgreeCountImpl(value) {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`RoP2 setRoP2SmsAgreeCount: u8 required, got ${String(value)}`);
  }
  this.profile.didAgreeSmsCnt = value;
  return value;
}

/** Live option RAM read (a copy of the 8-byte `_iOptionSel` mirror).
 * @this {any}
 */
export function getRoP2OptionsImpl() {
  return [...this.rop2Options];
}

/*
 * Install the full 8-byte option RAM vector (validated through the
 * options.js domain: 8 values, per-row OPTION_MAX @0x8d324 tops).
 * Requires room idle like any other live-state write.
 */
/** @param {any} values @param {any} [opts] @returns {any}
 * @this {any}
 */
export function setRoP2OptionsImpl(values, opts = {}) {
  this.throwIfBlocked();
  const allowBusy = opts?.allowBusy === true;
  if (!allowBusy && (this.wait !== null || this.funcQueue.length > 0)) {
    throw new PackError('ROP2_VM', `setRoP2Options: room busy (wait=${this.wait})`);
  }
  const checked = createRoP2Options(Array.from(values)); // throws on length/domain
  this.rop2Options = Array.from(checked.values);
  return this.snapshot();
}

/*
 * Install a persisted profile (the saves-adapter `loadProfile` shape:
 * `{ options[7], endings[4], via }`) onto this session — the CONTINUE
 * half of the save round trip. Options overwrite wholesale
 * (OptMenu_ReadFile @0x468c4 applies bytes 0..6 via OptMenu_setValue;
 * byte 7 is never read, so the RAM-only row keeps standing);
 * out-of-domain option bytes THROW (fail closed, like decodeSob —
 * the caller falls back to OptMenu_setFirst defaults). [round-2 item 7]
 * The ending bank is REPLACED, not merged: OptMenu_ReadFile's
 * `memcpy(_switchEnd, buf+7, 4)` (@0x46928-0x46938) overwrites all four
 * bytes, so a bit set in RAM but absent from the record is cleared.
 * Returns `{ options[7], endingsAdded[], endingsRemoved[] }`.
 */
/** @param {any} data @returns {any}
 * @this {any}
 */
export function importRoP2ProfileImpl(data) {
  if (data === null || typeof data !== 'object') {
    throw new TypeError('importRoP2Profile: profile object required');
  }
  const { options, endings } = data;
  if (!Array.isArray(options) || options.length !== 7) {
    throw new RangeError(`importRoP2Profile: SEVEN persisted option bytes required (OptMenu_saveFile @0x466b0 cmp r3,#7), got ${Array.isArray(options) ? options.length : typeof options}`);
  }
  if (!Array.isArray(endings) || endings.length !== this.endingLayout.bankBytes) {
    throw new RangeError(`importRoP2Profile: ${this.endingLayout.bankBytes}-byte ending bank required, got ${Array.isArray(endings) ? endings.length : typeof endings}`);
  }
  for (const byte of endings) {
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
      throw new RangeError(`importRoP2Profile: endings must hold u8 bytes, got ${String(byte)}`);
    }
  }
  // Validate the 7 persisted rows through the options.js domain (row 7
  // keeps its live RAM value — native never reads it back).
  const next = [...this.rop2Options];
  for (let i = 0; i < 7; i += 1) next[i] = options[i];
  const checked = createRoP2Options(next); // throws on out-of-domain
  this.rop2Options = Array.from(checked.values);
  const before = [...this.profile.endings];
  const endingsAdded = [];
  const endingsRemoved = [];
  for (let id = 0; id < 8 * endings.length; id += 1) {
    const was = (before[id >> 3] >>> (id & 7)) & 1;
    const now = (endings[id >> 3] >>> (id & 7)) & 1;
    if (now && !was) endingsAdded.push(id);
    if (was && !now) endingsRemoved.push(id);
  }
  this.profile.endings = endings.map(/** @param {any} b @returns {any} */ (b) => b & 0xff); // memcpy 4 @0x46938
  if (data.smsAgreeCount !== undefined || data.didAgreeSmsCnt !== undefined) {
    this.profile.didAgreeSmsCnt = ((data.smsAgreeCount ?? data.didAgreeSmsCnt) | 0) & 0xff;
  }
  return { options: this.rop2Options.slice(0, 7), endingsAdded, endingsRemoved };
}

/* Host/harness query over the 30 real ending ids (fails closed outside
 *  0..29). The SCRIPT read (cond 3) goes through `GameData_getSwitchEnd
 *  @0x40208`'s raw byte view instead, see evaluateCondition case 3. */
/** @param {any} id @returns {any}
 * @this {any}
 */
export function hasEndingImpl(id) {
  return getSwitchEnd(this.profile, id, this.endingLayout) === 1;
}

/** @this {any} */
export function canStartNewCycleImpl() {
  return this.hasEnding(1);
}

// ---- G6 fast-QA: pack room checkpoint (the game's own save/load seam) ----

/* Pack-gated inventory cap (U8): native `Item_findBlankSlot @0x56e40`
 *  rejects index > 0xB (`cmp r0,#0xb @0x56e44`) = 12 slots. The shared 15
 *  (`INVENTORY_MAX_SLOTS`, pack 1's `cmp #0xe @0x4a34c`) never applies to
 *  pack 2 — the base check runs first, this tightens to 12. */
/** @this {any} */
export function validateRunBanksImpl() {
  this.core.validateRunBanks();
  if (this.game.itemSlots.length > ROP2_ITEM_SLOT_COUNT) {
    throw new RangeError('Rop2GameSession.deserialize: inventory must hold at most 12 slots (Item_findBlankSlot @0x56e40 cmp r0,#0xb)');
  }
}

/*
 * Pack-aware room checkpoint. The base `exportCheckpoint`
 * (GameData_SaveGame fields) validates stable room idle and serializes the
 * RoP1-shaped run state; RoP2 additionally owns the select/situ banks, the
 * raw-s8 inventory, heroChar, the timer2 struct, the title-banner gate and
 * the lock keys. D8 (`.analysis/rop2/save-seam-faithful.md`): the envelope
 * is the PERSISTENT half of the live state ONLY — none of the 32 transient
 * containers in `RUN_SAVE_NOT_PERSISTED` ride anymore (native SaveGame
 * @0x41750 stores none of them; the loader frame + entry chunk rebuild them
 * from the banks on load), and `npcSwitches` crosses as the raw 251-byte
 * `_switchNPC` bank (`memcpy record+0x90,0xfb @0x418b4` geometry), exactly
 * what the device saves. Idle/no-pending rules are the base's (a checkpoint
 * only ever lands on a true room-idle stop — never mid-dialogue/select/
 * transition).
 */
/** @param {any} [opts] @returns {any}
 * @this {any}
 */
export function exportCheckpointImpl(opts = {}) {
  // Native record: remaining ms at +0x1E2 (getTimerLimit = limit - accum)
  // and the two alarm bytes at +0x1FA/+0x1FB — the timer AND its pending
  // alarm survive a quicksave. The base already owns the +0x1E2 analogue
  // (`timerRemainingMs`); the alarm bytes ride in rop2.state.timer2 too.
  const t = this.game.timer2;
  const remaining = t.limitMs > 0 ? Math.max(0, t.limitMs - t.elapsedMs) : 0;
  const base = this.core.exportCheckpoint({ timerRemainingMs: remaining, ...opts });
  return {
    ...base,
    pack: 'roomofprey2',
    rop2: {
      roomId: this.rop2RoomId,
      state: this._exportRunState(),
      profileEndings: [...this.profile.endings],
      // The SEVEN persisted option bytes (OptMenu_saveFile @0x466b0
      // `cmp r3,#7`); row 7 is RAM-only and never carried.
      profileOptions: this.rop2Options.slice(0, 7),
      timer: {
        remainingMs: remaining,
        tickAlarmMinutes: t.tickAlarmMinutes,
        tickAlarmEventId: t.tickAlarmEventId,
      },
    },
  };
}

/* A pre-round-2 envelope's per-SCENE `npcSwitches` container folded into
 *  the raw bank at the native row of each scene's room
 *  (getMapSwitchNpc(Map_getMapBackImgIdx) + index, @0x40448 / @0x3afac). */
/** @param {any} container @returns {any}
 * @this {any}
 */
export function _npcBankFromLegacyContainerImpl(container) {
  /** @type {any} */ const state = { npcBytes: [] };
  for (const [key, rows] of Object.entries(container ?? {})) {
    const m = mapBackImgIdxOf(this.mapsById.get(Number(key)));
    if (!Number.isInteger(m) || !rows || typeof rows !== 'object') continue;
    const base = mapNpcSwitchSlot(m & 0xff) * NPC_ROWS_PER_MAP;
    for (const [index, motion] of Object.entries(rows)) {
      const idx = Number(index);
      if (Number.isInteger(idx) && idx >= 0 && Number.isInteger(motion)) setSwitchNpcRow(state, base + idx, motion & 3);
    }
  }
  return npcSwitchBank(state);
}

/* D8 export half: deep clone of the live state MINUS the transient
 *  containers; `npcBytes` is the live raw `_switchNPC` bank at its full
 *  251-byte width (record +0x90, memcpy 0xfb @0x418b4). */
/** @this {any} */
export function _exportRunStateImpl() {
  const clone = JSON.parse(JSON.stringify(this.game));
  clone.npcBytes = npcSwitchBank(this.game);
  for (const field of RUN_SAVE_TRANSIENT_FIELDS) delete clone[field];
  return clone;
}

/* D7/D8 import half: validate fully BEFORE mutating (a rejecting envelope
 *  leaves the live session untouched), overlay the persistent clone onto a
 *  FRESH `createGameState` skeleton (transient keys inside an older,
 *  pre-D8 envelope are IGNORED — the entry rebuild owns them), install
 *  the raw npc bank (the live store) and re-arm timer2 from the saved
 *  remaining BEFORE `enterMap` — the native `LoadFrame_Process @0x5b77c`
 *  order is `GameData_LoadGame(1) @0x5b798` (banks + `loadTimer @0x425f8`)
 *  FIRST, `GameFrame_loadRes` (entry chunk) second. */
/** @param {any} saved @returns {any}
 * @this {any}
 */
export function _importRunStateImpl(saved) {
  const cloned = JSON.parse(JSON.stringify(saved));
  if (!Array.isArray(cloned.itemSlots)) {
    throw new TypeError('RoP2 importCheckpoint: state missing inventory');
  }
  if (cloned.itemSlots.length > ROP2_ITEM_SLOT_COUNT) {
    throw new RangeError('RoP2 importCheckpoint: inventory must hold at most 12 slots (Item_findBlankSlot @0x56e40 cmp r0,#0xb)');
  }
  /** @type {any} */ const state = createGameState({ clearCount: cloned.clearCount ?? 0 });
  extendRoP2State(state);
  for (const [key, value] of Object.entries(cloned)) {
    if (RUN_SAVE_TRANSIENT_FIELDS.has(key)) continue; // entry rebuild owns these
    state[key] = value;
  }
  if (Array.isArray(cloned.npcBytes) && cloned.npcBytes.length === NPC_SWITCH_BYTES) {
    state.npcBytes = cloned.npcBytes.map(/** @param {any} b @returns {any} */ (b) => b & 0xff); // memcpy-shaped restore @0x42514
  } else if (cloned.npcSwitches && typeof cloned.npcSwitches === 'object') {
    // Legacy pre-D8 envelope: fold its per-scene container into the bank.
    state.npcBytes = this._npcBankFromLegacyContainer(cloned.npcSwitches);
  } else {
    state.npcBytes = [];
  }
  // [round-2 item 8] a pre-round-2 envelope carries the s8 bag: the live
  // bag holds the native u8 type (Item_insertItem @0x56ee0 `and #0xff`).
  state.itemSlots = state.itemSlots.map(/** @param {any} t @returns {any} */ (t) => (Number.isInteger(t) ? t & 0xff : t));
  return state;
}

/** Renderer view: the base snapshot plus the RoP2-owned fields the host
 *  painter/HUD needs and that the RoP1 snapshot block cannot carry — the
 *  chapter timer (native GameFrame struct shape + remaining), the map-title
  * @this {any}
 *  banner gate, and the select countdown state on the `select` block. */
export function snapshotImpl() {
  const snap = this.core.snapshot();
  snap.gameFrameCount = this.gameFrameCount | 0;
  // U7 — native `_useData+3` is a SINGLE actor store. The port splits it:
  // `game.useData[2]` is frozen -1 in all 3043 route banks (never written),
  // while the live actor `useDataChar` is what cond 6 reads. The renderer
  // view presents the unified native byte.
  if (Array.isArray(snap.useData) && snap.useData.length === 3) {
    snap.useData[2] = this.game.useDataChar;
  }
  const t = this.game.timer2;
  snap.timer2 = {
    ...t,
    remainingMs: t.limitMs - t.elapsedMs,
  };
  snap.titleBannerStep = this.game.titleBannerStep;
  snap.gameTimeMs = this.gameTimeMs;
  // F4 renderer view of the camera effect block (op49..62) + the op18
  // map draw-effect latch — session-side interpreter struct, never
  // checkpointed; the room painter (boot.js renderRoom, wiring = F4 record
  // hunk) consumes camFx.{state,covered,reverse,count,progress,step,
  // flashMode,coverSpeed,circleRadius,tone,shakeX,shakeY} for the
  // src/render/rop2/effects.js painters.
  snap.camFx = this._camFxView();
  snap.mapDrawEffect = this.game.mapDrawEffect
    ? { ...this.game.mapDrawEffect }
    : { on: false, kind: 0, param: -1 };
  // The live funcQueue ids (`_eventManager` script-owner view): the host
  // publishes 'idle' ONLY on wait===null AND an empty queue, and admits a
  // world tap to the EventMgr owner when the queue is busy (F1/RP7,
  // sweep-room-play DIFFs 1/2 — EventMgr_tickEvent @0x3fa3c keeps the
  // owner BUSY over the finish frame).
  snap.queue = this.funcQueue.map(/** @param {any} entry @returns {any} */ (entry) => entry?.id ?? null);
  snap.op21HandoffFrame = this.op21HandoffFrame === true;
  snap.selectRetiredThisFrame = this.selectRetiredThisFrame === true;
  snap.pendingMinigame = this.pendingMinigame ? { ...this.pendingMinigame } : null;
  if (snap.select !== null && this.select !== null) {
    snap.select = {
      ...snap.select,
      selectIds: [...(this.select.selectIds ?? [])],
      timerTotalSec: this.select.timerTotalSec ?? 0,
      timerLimitMs: this.select.timerLimitMs ?? -1000,
      timerElapsedMs: this.select.timerElapsedMs ?? 0,
      timerPaused: this.select.timerPaused === true,
      displaySeconds: this.select.displaySeconds ?? -1,
      closePhase: this.select.closePhase ?? 0,
      // the phase this frame DRAWS: the expiry frame is still open (@0x3dc38)
      paintPhase: this.select.timeoutFrame === true ? 0 : (this.select.closePhase ?? 0),
    };
  }
  return snap;
}

/*
 * Resume a pack checkpoint IN THIS SESSION (the load side of the QA
 * quicksave; mirrors the base importCheckpoint but keeps the RoP2 class
 * and its extended state). D7 fix (`.analysis/rop2/save-seam-faithful.md`):
 * the saved run state is installed FIRST, then the saved room is RE-ENTERED
 * exactly like the native loader order — `LoadFrame_Process @0x5b77c` runs
 * `GameData_LoadGame(1) @0x5b798` (all banks + `GameFrame_loadTimer
 * @0x425f8`, PAUSED) into RAM BEFORE `GameFrame_loadRes` runs the entry
 * chunk, so the entry chunk and the `setDoorObjectIdx/setNpcObjectIdx`
 * replays (`Map_loadMap @0x61050/@0x61054`) rebuild the transient
 * containers FROM THE RESTORED BANKS, never from stale serialized objects.
 * The settle loop consumes waits through the facade until room idle. A
 * checkpoint can therefore only be taken AND resumed at an idle stop; the
 * tail that continues from it replays identically to the walked prefix it
 * replaces (the QA harness re-asserts the saved bank as its first oracle).
 *
 * OWNERSHIP CONTRACT: the envelope is READ, never taken. `data.rop2.state`
 * is deep-cloned on the way in (in `_importRunState`, which also runs the
 * 12-slot U8 check BEFORE any live mutation), so the caller may reuse or
 * free the parsed envelope afterwards — importing one envelope into two
 * sessions (or a retry-after-gameover from the same in-memory save) never
 * aliases: each session owns an independent copy down to `timer2` and the
 * switch banks.
 */
/** @param {any} state @param {any} timerLoadMs @returns {any}
 * @this {any}
 */
export function _clampLoadedRunTimersImpl(state, timerLoadMs) {
  // Approved ROP2-B24 (S18-01 4차): floor negative loaded playtime/rank/timer words to >= 0.
  let loadElapsed = Number.isFinite(timerLoadMs) ? Math.trunc(timerLoadMs) : 0;
  const hasNeg = (Number.isFinite(state.playTimeMs) && state.playTimeMs < 0)
    || (Number.isFinite(state.rankTimeMs) && state.rankTimeMs < 0)
    || loadElapsed < 0;
  if (hasNeg && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameData_LoadGame:floor-negative-timers', {
    playTimeMs: state.playTimeMs ?? 0,
    rankTimeMs: state.rankTimeMs ?? 0,
    timerLoadMs: loadElapsed,
  })) {
    if (Number.isFinite(state.playTimeMs) && state.playTimeMs < 0) state.playTimeMs = 0;
    if (Number.isFinite(state.rankTimeMs) && state.rankTimeMs < 0) state.rankTimeMs = 0;
    if (loadElapsed < 0) loadElapsed = 0;
  }
  return loadElapsed;
}

/** @param {any} data @param {any} [opts] @returns {any}
 * @this {any}
 */
export function importCheckpointImpl(data, { timerLoadMs = 0 } = {}) {
  const mapId = this._importCheckpointValidate(data);
  const saved = data.rop2.state;
  const state = this._importRunState(saved);
  this._armLoadedCheckpointTimer(state, data, timerLoadMs);
  this.game = state;
  this.effects = [];
  this.playTimePaused = false; // LoadFrame_Process @0x5b77c -> GameFrame_PlaytimeStart @0x43008 clears G[0x38]
  this._timerExpiryPaint = null; // ME-3: the load frame is not a render frame
  this._roomTimerPaintRemainMs = null;
  this._roomTimerRenderPrechargedMs = 0;
  this._playtimeMidFrameOffsetMs = 0;
  this._selectMidFrameOffsetMs = 0;
  this._selectRenderPrechargedMs = 0;
  this._chapterMidFrameOffsetMs = 0;
  this._playtimePausedByModal = false;
  this.enterMap(mapId);
  this._settleImportedEntry(mapId);
  this._finishImportedCheckpoint(data, mapId);
  return this.snapshot();
}

/** @param {any} data @returns {any}
 * @this {any}
 */
export function _importCheckpointValidateImpl(data) {
  this.throwIfBlocked();
  if (this.wait !== null || this.funcQueue.length > 0) {
    throw new PackError('ROP2_VM', `importCheckpoint: room busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
  }
  if (!data || data.pack !== 'roomofprey2' || !data.rop2 || !data.rop2.state) {
    throw new TypeError('RoP2 importCheckpoint: not a roomofprey2 checkpoint');
  }
  if (data.route !== 0 && data.route !== 1) {
    throw new RangeError(`RoP2 importCheckpoint: route must be 0 or 1, got ${data.route}`);
  }
  const mapId = Number(data.mapId);
  if (!Number.isInteger(mapId) || !this.mapsById.has(mapId)) {
    throw new RangeError(`RoP2 importCheckpoint: unknown map ${data.mapId}`);
  }
  const saved = data.rop2.state;
  if (!Array.isArray(saved.eventBytes) || !Array.isArray(saved.itemSlots)) {
    throw new TypeError('RoP2 importCheckpoint: state missing run banks / inventory');
  }
  return mapId;
}

/** @param {any} state @param {any} data @param {any} timerLoadMs @returns {any}
 * @this {any}
 */
export function _armLoadedCheckpointTimerImpl(state, data, timerLoadMs) {
  // `GameData_LoadGame @0x42640` + `GameFrame_loadTimer @0x431cc` (part of
  // LoadGame, i.e. BEFORE loadRes): the saved REMAINING re-arms the clock as
  // a fresh limit and arrives PAUSED (the first room-idle tick resumes it);
  // 0 leaves it off even when the serialised struct still carried the old
  // countdown. The alarm bytes land from the record (+0x1FA/1FB) as part of
  // that state, but the Map_loadMap that the entry below runs is
  // EventMgr_initValue @0x3e6f0/@0x3e700: it writes 0xFF to both, exactly
  // as it does on every scene change, so only an entry-chunk op29 re-arms
  // them natively (GameData_LoadGame restores, loadRes disarms).
  const installed = state.timer2;
  let savedRemaining = 0;
  if (Number.isInteger(data.rop2?.timer?.remainingMs)) {
    savedRemaining = data.rop2.timer.remainingMs;
  } else if (Number.isInteger(data.timerRemainingMs)) {
    savedRemaining = data.timerRemainingMs;
  } else if (installed.limitMs > 0) {
    savedRemaining = Math.max(0, installed.limitMs - installed.elapsedMs);
  }
  installed.limitMs = 0;
  installed.elapsedMs = 0;
  installed.paused = false;
  installed.loaded = false;
  const clampedLoadMs = this._clampLoadedRunTimers(state, timerLoadMs);
  if (savedRemaining > 0) {
    // S18-V01: GameFrame_loadTimer @0x431cc arms the saved remaining, runs
    // TimerOn's image load and banks `pauseSample - onSample` in TimerPause(1)
    // (@0x43108-0x4311c) before the paused clock reaches the next owner.
    installed.limitMs = savedRemaining;
    installed.elapsedMs = clampedLoadMs;
    installed.paused = true;
    installed.loaded = true;
    state.timer = { minutes: Math.floor(savedRemaining / 60000), running: true };
  } else {
    state.timer = { minutes: 0, running: false };
  }
}

/** @param {any} mapId @returns {any}
 * @this {any}
 */
export function _settleImportedEntryImpl(mapId) {
  let guard = 0;
  // The entry drive below IS the native load frame (LoadFrame_Process
  // @0x5b77c: GameData_LoadGame(1) -> GameFrame_loadRes): the restored
  // _lPlayTime is the saved word and must not accrue across it, so the D5
  // world-clock fold in tick() is suppressed for the settle (it resumes on
  // the first live tick after the load — the same rule as timer2's paused
  // re-arm). Without this the checkpoint cannot be a round-trip fixed point
  // (gen-fast-data / #rop2-qs-save both require export->import->export).
  this.entrySettle = true;
  try {
    for (;;) {
      if (guard++ > 9000) throw new PackError('ROP2_VM', `importCheckpoint: entry did not settle at map ${mapId}`);
      if (this.error) {
        const message = this.error.message;
        this.error = null;
        this.wait = null;
        throw new PackError('ROP2_VM', `importCheckpoint: entry halt: ${message}`);
      }
      if (this.wait === 'dialogue') { this.advanceDialogue(); continue; }
      if (this.wait === 'popup') { this.dismissPopup(); continue; }
      if (this.wait === 'select' || this.wait === 'minigame') {
        throw new PackError('ROP2_VM', `importCheckpoint: entry is interactive (wait=${this.wait})`);
      }
      if (this.wait === 'gameover') throw new PackError('ROP2_VM', 'importCheckpoint: entry reached a gameover');
      if (this.wait === null && this.funcQueue.length === 0) break;
      this.tick();
    }
  } finally {
    this.entrySettle = false;
  }
}

/** @param {any} data @param {any} mapId @returns {any}
 * @this {any}
 */
export function _finishImportedCheckpointImpl(data, mapId) {
  // The entry chunk rebuilt the transient containers from the installed
  // banks (changeLoadRes caveat: cursor/useData are loader-owned, armed
  // inside enterMap).
  this.rop2RoomId = data.rop2.roomId ?? this.mapsById.get(mapId)?.roomId ?? mapId;
  this._rop2Text = null;
  this.skipping = false;
  this.effects = [];
  if (Array.isArray(data.rop2.profileEndings) && data.rop2.profileEndings.length === this.profile.endings.length) {
    this.profile.endings = [...data.rop2.profileEndings];
  }
  if (Array.isArray(data.rop2.profileOptions) && data.rop2.profileOptions.length === 7) {
    const next = [...this.rop2Options];
    for (let i = 0; i < 7; i += 1) next[i] = data.rop2.profileOptions[i];
    this.rop2Options = Array.from(createRoP2Options(next).values); // domain-checked (@0x8d324)
  }
  this.effects.push({ type: 'checkpointLoad', mapId, route: data.route, pack: 'roomofprey2' });
}


// ---- Pack 2 native wait acknowledgement (dialogue / popup types 0..3) ----
