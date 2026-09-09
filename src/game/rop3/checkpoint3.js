/** GAME-PACK 3 (RoP3) VM CHECKPOINT — the pack-aware export/import pair (D9).
 *
 * The native persistent unit is the record TRIO (`GameData_loadDataType
 * @0x4e920`: mode 1 Continue `@0x4e96c` restores `kg_h` 202 B + `dg_u` 1099 B
 * + `it_e` 32 B wholesale; mode 2 Restart `@0x4e950` carries `kg_h` in full
 * and re-inits `dg_u`). The checkpoint carries exactly those lanes
 * (`ROP3_SAVED_LANES` in `saves3.js`: 18 + 30 + 1, the pack-4 `ROP4_SAVED_LANES`
 * model) — and, like the pack-2 D8 fix, NONE of the transient containers
 * (`RUN_SAVE_NOT_PERSISTED`: the entry chunk rebuilds them from the restored
 * banks; `ContinueMenu_KeyPressed @0x8f25c` installs banks FIRST, then
 * `LoadFrame_Process` case 3 `@0x6d964` runs `GameFrame_loadRes @0x50df4`).
 *
 * Two shapes, one implementation (D9 allows either; both exist so the twin
 * tests and the VM read path agree): the functions
 * `exportRoP3Checkpoint(session)` / `importRoP3Checkpoint(session, checkpoint)`
 * here, and the thin `RoP3GameSession` methods of the same names in
 * `vm-rop3.js` that delegate to them. `diffRoP3Checkpoint` is the twin-test
 * comparator (the pack-4 `diffRoP4Checkpoint` model).
 *
 * FAIL CLOSED BY NAME: a lane whose live cell is absent or malformed at
 * export time is exported at its NATIVE INIT value (zeros; `timelineBytes`
 * 0xFF; `-1` for the disarmed/new-game sentinels `tickTime`/`tickEvtNum`/
 * `goalIdx`) AND named in `checkpoint.unsourced` as `{ lane: reason }` —
 * never a silent 0. The import validates VALUES (a named-init value imports
 * honestly) and ignores the reasons. The bag is the one strict lane: a
 * missing bag throws (`RoP2 importCheckpoint: state missing inventory`
 * precedent) and a malformed slot throws (the `it_e` codec fail-closed rule).
 */

import {
  ROP3_SAVED_LANES,
  ROP3_SAVED_LANE_BY_NAME,
  ROP3_CHECKPOINT_KIND,
  ROP3_CHECKPOINT_VERSION,
  PROFILE_SAVE_FIELD_BY_NAME,
  RUN_SAVE_FIELD_BY_NAME,
  ITEM_SAVE_FIELDS,
} from './saves3.js';
import {
  ROP3_SAVE_BANK_WIDTHS,
  ROP3_SAVE_BANK_FILL,
} from './state3.js';

/** Live-bag slot cap: the `it_e` lane width (`Item_getSaveData @0x6a160`
 *  `cmp r4,#0x20` loop — the same 16 `ROP3_ITEM_SLOT_COUNT` in vm-rop3.js,
 *  read from the codec table so the two never drift). */
const BAG_SLOTS = ITEM_SAVE_FIELDS[0].slots;

/* ------------------- CollMain_checkCompPercent @0x8dd94 ------------------- */
/** The four open-count readers summed by `CollMain_checkCompPercent` and their
 *  native loop bounds. Each is a live switch bank, never a stored count:
 *   - `_switchProfile` 26 B, 2-bit MSB-first, ids 0..99   (cnt @0x4cbd4)
 *   - `_switchKeyword` 53 B, 2-bit MSB-first, ids 0..209  (cnt @0x4cdc4)
 *   - `_switchEnd`      4 B, 1-bit LSB-first, ids 0..29   (getOpenEndCnt @0x4ce50)
 *   - `_switchMission`  3 B, 1-bit LSB-first, ids 0..19   (cnt @0x4d000)
 *  The four bounds sum to the 360 denominator pinned @0x8ddac. */
export const ROP3_COMP_PERCENT_DENOMINATOR = 360;

/** 2-bit MSB-first "slot != 0" count over the first `limit` ids. */
function countOpenBits2(bank, limit) {
  if (!Array.isArray(bank) && !(bank instanceof Uint8Array)) return 0;
  let n = 0;
  for (let id = 0; id < limit; id += 1) {
    const byte = bank[id >> 2] ?? 0;
    if ((((byte >>> ((3 - (id & 3)) * 2)) & 3)) !== 0) n += 1;
  }
  return n;
}

/** 1-bit LSB-first "bit == 1" count over the first `limit` ids. */
function countOpenBits1(bank, limit) {
  if (!Array.isArray(bank) && !(bank instanceof Uint8Array)) return 0;
  let n = 0;
  for (let id = 0; id < limit; id += 1) {
    const byte = bank[id >> 3] ?? 0;
    if ((((byte >>> (id & 7)) & 1)) !== 0) n += 1;
  }
  return n;
}

/**
 * `CollMain_checkCompPercent @0x8dd94` — the kg_h+0x04 `_iCompPercent` byte,
 * RECOMPUTED immediately before every `GameData_saveKGameData` write
 * (`@0x4e774`) and never restored from a stored cell:
 *
 *   sum     = profile(100) + keyword(210) + ending(30) + mission(20)
 *   percent = floor(100 * sum / 360)
 *
 * Reads the four LIVE banks the readers own: `game.swProfileBytes` (kg_h
 * `profileSwitchBytes`), `game.swKeywordBytes` (`keywordSwitchBytes`),
 * `profile.endings` (`endSwitchBytes`) and `game.swMissionBytes`
 * (`missionSwitchBytes`). A short/absent bank contributes 0 (native loops
 * clamp at the bound; a fresh port run has empty banks) — a stored
 * `game.compPercent` is NEVER consulted. Returns a u8 0..100.
 */
export function computeRoP3CompPercent(game, profile) {
  const g = (game !== null && typeof game === 'object') ? game : {};
  const p = (profile !== null && typeof profile === 'object') ? profile : {};
  const sum = countOpenBits2(g.swProfileBytes, 100)
    + countOpenBits2(g.swKeywordBytes, 210)
    + countOpenBits1(p.endings, 30)
    + countOpenBits1(g.swMissionBytes, 20);
  return Math.floor((100 * sum) / ROP3_COMP_PERCENT_DENOMINATOR);
}

/**
 * Lanes the checkpoint NEVER carries (the native records have no field for
 * them — a port that saved them would resume into states the original could
 * not reach). `RUN_SAVE_NOT_PERSISTED` in `saves3.js` is the record-side
 * authority; the five port-side transient shapes beside it are the containers
 * a naive whole-`game` clone (the RoP2 pre-D8 defect) would wrongly smuggle.
 */
export const ROP3_CHECKPOINT_EXCLUDED = Object.freeze([
  'digitKey0',      // not-in-format (RoP3 dg_u has no digit-key range)
  'collSwitch',     // not-in-format (RoP3 it_e has no coll tail byte)
  'doors',          // entry-chunk rebuild from doorBytes/doorExistBytes
  'zones',          // entry-chunk rebuild from zoneObjBytes
  'edgeMap',        // init-not-save (GameData_initNotSaveSwitch @0x4d80c)
  'useData',        // loader-owned (initUseData on the map-load frame)
  'bgmId',          // loader-owned (scripts re-issue via op91)
  'parObjs',        // entry-chunk rebuild (cond 18 side effect)
  'battle',         // transient (op46/47 Gbm presence)
  'screenEffects',  // transient (ops 63..86)
  'timeline',       // port-side op106 {charIdx,evtIdx,data} records (the record holds the 132-byte bank)
  'topObjMot',      // port-side op39 sparse s8 array (the record holds the 138-byte bank)
  'useDataChar',    // loader-owned (mirrors heroChar via initUseData)
  'cursorType',     // loader-owned cursor state
  'eventKind',      // dispatch state (_eventManager+0 trigger kind)
]);

/* --------------------------------------------------------------- export --- */

const isU8 = (v) => Number.isInteger(v) && v >= 0 && v <= 255;

/** Native-init value per lane for the unsourced path (see module doc). */
function nativeInitFor(lane) {
  if (lane.kind === 'bytes') {
    return new Array(lane.width).fill(ROP3_SAVE_BANK_FILL[lane.name] ?? 0);
  }
  if (lane.name === 'tickTime' || lane.name === 'tickEvtNum' || lane.name === 'goalIdx') return -1;
  if (lane.name === 'itemSlots') return [];
  return 0;
}

/**
 * Read one bank lane from its live cell. Returns `{ value }` when the cell is
 * a usable u8 array (short banks pad with the NATIVE fill — 0xFF for
 * `timelineBytes`, 0x00 elsewhere — the port's own banks are always
 * exact-width so this only triggers on foreign state), else `{ value, reason }`
 * with the native-init value and the fail-closed reason.
 */
function exportBankLane(source, lane) {
  const init = nativeInitFor(lane);
  if (!Array.isArray(source) && !(source instanceof Uint8Array)) {
    return { value: init, reason: `no live ${lane.name} bank on the session (native ${lane.record}+0x${lane.offset.toString(16)} init)` };
  }
  const arr = Array.isArray(source) ? source : [...source];
  if (arr.length > lane.width) {
    return { value: init, reason: `${lane.name} holds ${arr.length} bytes, past the ${lane.width}-byte record width` };
  }
  const out = [...init];
  for (let i = 0; i < arr.length; i += 1) {
    if (!isU8(arr[i])) {
      return { value: init, reason: `${lane.name}[${i}] is not a u8 byte (got ${String(arr[i])})` };
    }
    out[i] = arr[i];
  }
  return { value: out };
}

function exportU8Lane(source, lane) {
  if (isU8(source)) return { value: source };
  return { value: 0, reason: `no live u8 ${lane.name} on the session (got ${String(source)})` };
}

/** s8 lanes accept the port's unsigned byte form (op34 writes u8) and fold it
 *  to canonical s8 exactly like the item codec's `toSigned8` (byte-preserving,
 *  not invented: live 200 and wire -56 are both byte 0xC8). */
function exportS8Lane(source, lane) {
  if (Number.isInteger(source) && source >= -128 && source <= 255) {
    return { value: source > 127 ? source - 256 : source };
  }
  return { value: -1, reason: `no live s8 ${lane.name} on the session (got ${String(source)})` };
}

function exportS16Lane(source, lane) {
  if (Number.isInteger(source) && source >= -32768 && source <= 32767) return { value: source };
  return { value: -1, reason: `no live s16 ${lane.name} on the session (got ${String(source)})` };
}

function exportI64Lane(source, lane) {
  if (typeof source === 'bigint') {
    if (source > BigInt(Number.MAX_SAFE_INTEGER) || source < -BigInt(Number.MAX_SAFE_INTEGER)) {
      return { value: 0, reason: `${lane.name} exceeds the safe Number range` };
    }
    return { value: Number(source) };
  }
  if (Number.isInteger(source)) {
    if (!Number.isSafeInteger(source)) {
      return { value: 0, reason: `${lane.name} exceeds the safe Number range` };
    }
    return { value: source };
  }
  return { value: 0, reason: `no live i64 ${lane.name} on the session (got ${String(source)})` };
}

/**
 * Pack-aware room checkpoint (D9). Idle/no-pending rules are the RoP2/RoP4
 * precedent (a checkpoint only ever lands on a true room-idle stop). Every
 * lane reads the live cell the native load reader restores (see
 * `.analysis/rop3/save-lanes-build.md` step 1); derived lanes
 * (`timerVisible`/`rTimerVisible`/`chapterTimerOn`) use the production seam's
 * derivation (app.js `projectRoP3RunRecord`); `padC9` is native pad (always
 * 0); absent/malformed cells fail closed BY NAME in `unsourced`.
 */
export function exportRoP3Checkpoint(session) {
  if (!session || typeof session.throwIfBlocked !== 'function') {
    throw new TypeError('exportRoP3Checkpoint: RoP3GameSession required');
  }
  session.throwIfBlocked();
  if (session.wait !== null || session.funcQueue.length > 0) {
    throw new Error(`exportRoP3Checkpoint: room not idle (wait=${session.wait}, queued=${session.funcQueue.length})`);
  }
  if (session.pendingRequest !== null || session.pendingMapId !== null) {
    throw new Error('exportRoP3Checkpoint: pending handoff or transition in flight');
  }
  const g = session.game ?? {};
  const p = session.profile ?? {};
  const unsourced = {};
  const lane = {};
  const take = (name, result) => {
    lane[name] = result.value;
    if (result.reason) unsourced[name] = result.reason;
  };
  const bankLane = (name) => {
    const def = ROP3_SAVED_LANE_BY_NAME[name];
    if (name === 'endSwitchBytes') return exportBankLane(p.endings, def);
    const cell = name === 'missionSwitchBytes' ? g.swMissionBytes
      : name === 'profileSwitchBytes' ? g.swProfileBytes
      : name === 'selectSwitchBytes' ? g.swSelectBytes
      : name === 'keywordSwitchBytes' ? g.swKeywordBytes
      : name === 'switchCharBytes' ? g.swCharBytes
      : g[name];
    return exportBankLane(cell, def);
  };

  // ---- kg_h (reader: loadKGameData @0x4dcb8, both load modes) ----
  take('clearCnt', exportU8Lane(g.clearCount, ROP3_SAVED_LANE_BY_NAME.clearCnt));
  for (const name of ['saveCnt', 'invenCnt', 'timeLCnt', 'rankFlag']) {
    take(name, exportU8Lane(g[name], ROP3_SAVED_LANE_BY_NAME[name]));
  }
  // D2: native saveKGameData @0x4e774 recomputes _iCompPercent right before
  // the write (CollMain_checkCompPercent @0x8dd94); the checkpoint exports the
  // LIVE-bank value, never the carried `g.compPercent` cell.
  take('compPercent', { value: computeRoP3CompPercent(g, p) });
  take('rankFrameTimeMs', exportI64Lane(g.rankFrameTimeMs, ROP3_SAVED_LANE_BY_NAME.rankFrameTimeMs));
  for (const name of ['endSwitchBytes', 'missionSwitchBytes', 'listUpCharBytes', 'profileSwitchBytes',
    'selectSwitchBytes', 'keywordSwitchBytes', 'showCharBytes', 'miniMapBytes']) {
    take(name, bankLane(name));
  }
  take('playTimeMs', exportI64Lane(g.playTimeMs, ROP3_SAVED_LANE_BY_NAME.playTimeMs));
  take('rankTimeMs', exportI64Lane(g.rankTimeMs, ROP3_SAVED_LANE_BY_NAME.rankTimeMs));
  lane.padC9 = 0; // native pad (memset 0xca covers 0xC9; nothing stored there)

  // ---- dg_u (reader: loadDGameData @0x4dea0, mode 1 only) ----
  const chapter = g.timer2 ?? null;
  const rTimer = g.rTimer ?? null;
  // [rop3-parity-lifecycle] the native writer's words (saveDGameData
  // @0x4e3cc-@0x4e42c): +0x29 is the sticky TimerOn/RTimerOn byte
  // (game.timerFlag29), +0x58/+0x49 the R-timer on pair (RTimerOn
  // @0x4fe74/@0x4febc), and the limits are getTimerLimit/getRTimerLimit =
  // limit - accumulated elapsed (the REMAINING time).
  const rOn = g.rTimerOn === true && rTimer && rTimer.limitMs > 0 ? 1 : 0;
  take('timerVisible', chapter && Number.isFinite(chapter.limitMs)
    ? { value: g.timerFlag29 ? 1 : 0 }
    : { value: 0, reason: 'no live chapter timer (timer2) on the session' });
  take('rTimerVisible', rTimer && Number.isFinite(rTimer.limitMs)
    ? { value: rOn }
    : { value: 0, reason: 'no live R timer (rTimer) on the session' });
  take('chapterTimerOn', rTimer && Number.isFinite(rTimer.limitMs)
    ? { value: rOn }
    : { value: 0, reason: 'no live R timer (rTimer) on the session' });
  // getTimerLimit @0x50040 / getRTimerLimit @0x4fdb0 = limit - BANK: drop
  // the stored draw gap the port holds inside elapsedMs between polls (a
  // banked pause already zeroed it, so this only bites on an unpaused read).
  const bankOf = (t) => (Number.isFinite(t.elapsedMs) ? t.elapsedMs : 0)
    - (Number.isFinite(t._pollGapMs) ? t._pollGapMs : 0);
  const remaining = (t) => (t.limitMs !== 0 ? t.limitMs - bankOf(t) : 0);
  take('timerLimitMs', chapter ? exportI64Lane(remaining(chapter), ROP3_SAVED_LANE_BY_NAME.timerLimitMs)
    : { value: 0, reason: 'no live chapter timer (timer2) on the session' });
  take('rTimerLimitMs', rTimer ? exportI64Lane(remaining(rTimer), ROP3_SAVED_LANE_BY_NAME.rTimerLimitMs)
    : { value: 0, reason: 'no live R timer (rTimer) on the session' });
  for (const name of ['analogKey0', 'eachMapSituBytes', 'norObjBytes', 'doorBytes', 'doorExistBytes',
    'topObjBytes', 'topObjMotBytes', 'parObjBytes', 'zoneObjBytes', 'timelineBytes', 'timelineCharBytes']) {
    take(name, bankLane(name));
  }
  take('isMiniMapOn', exportU8Lane(g.isMiniMapOn, ROP3_SAVED_LANE_BY_NAME.isMiniMapOn));
  take('mapId', isU8(session.mapId) ? { value: session.mapId }
    : { value: 0, reason: `no live mapId on the session (got ${String(session.mapId)})` });
  // [P3-C31] _iMiniMapIdx @0xbe365, the RAW byte saveDGameData @0x4e464 `ldrb`s
  // into dg_u+0x19 (@0x4e4b8): 255 stays 255; never the minigame slot.
  take('miniMapIdx', exportU8Lane(g.miniMapIdx, ROP3_SAVED_LANE_BY_NAME.miniMapIdx));
  take('heroChar', exportU8Lane(g.heroChar, ROP3_SAVED_LANE_BY_NAME.heroChar));
  take('tickTime', exportS16Lane(g.tickTimeS, ROP3_SAVED_LANE_BY_NAME.tickTime));
  take('tickEvtNum', exportS8Lane(g.tickEvtNum, ROP3_SAVED_LANE_BY_NAME.tickEvtNum));
  take('timeCharCurIdx', exportU8Lane(g.timeCharCurIdx, ROP3_SAVED_LANE_BY_NAME.timeCharCurIdx));
  take('timeTimeCurIdx', exportU8Lane(g.timeTimeCurIdx, ROP3_SAVED_LANE_BY_NAME.timeTimeCurIdx));
  take('goalIdx', exportS8Lane(g.goalIdx, ROP3_SAVED_LANE_BY_NAME.goalIdx));
  for (const name of ['charHp', 'switchCharBytes', 'passCharBytes', 'swEventBytes', 'swSituBytes']) {
    take(name, bankLane(name));
  }

  // ---- it_e (reader: Item_setSaveData @0x6a10c via loadItemData @0x4dc50) ----
  // The one strict lane: a missing bag throws (RoP2 precedent), a malformed
  // slot throws (the it_e codec fail-closed rule — live -1 would decode onto
  // the port's own empty marker, and TT > 173 has no d/DI_02 row).
  if (!Array.isArray(g.itemSlots)) {
    throw new TypeError('exportRoP3Checkpoint: state missing inventory');
  }
  if (g.itemSlots.length > BAG_SLOTS) {
    throw new RangeError(`exportRoP3Checkpoint: inventory must hold at most ${BAG_SLOTS} slots (Item_getSaveData @0x6a160 loop cmp r4,#0x20)`);
  }
  lane.itemSlots = g.itemSlots.map((v, i) => {
    if (!Number.isInteger(v) || v < -128 || (v >= 0 && v > 173) || v === -1 || v > 255) {
      throw new RangeError(`exportRoP3Checkpoint: itemSlots[${i}] = ${String(v)} is outside the live bag domain (port s8 -128..-2 or u8 0..173)`);
    }
    return v;
  });

  return {
    kind: ROP3_CHECKPOINT_KIND,
    version: ROP3_CHECKPOINT_VERSION,
    ...lane,
    unsourced,
  };
}

/* --------------------------------------------------------------- import --- */

/**
 * Resume a pack-3 checkpoint IN THIS SESSION (D9; the pack-2 D7 lesson quoted
 * in the module doc: the saved banks are installed FIRST, then the saved room
 * is RE-ENTERED — `GameData_loadDataType(1)` into RAM BEFORE
 * `GameFrame_loadRes` runs the entry chunk, so the entry chunk and the
 * door/zone/par replays rebuild the transient containers FROM THE RESTORED
 * BANKS). Validates every lane BEFORE mutating (a rejecting checkpoint leaves
 * the live session untouched); installs in place (RoP3's OperandSource binds
 * the live game object, so unlike RoP2 there is no skeleton replace —
 * `_rebuildSrc` re-tags the accessor afterwards); timers re-arm PAUSED from
 * the saved limits (RoP2 `loadTimer` precedent); endings merge bits-on-only
 * (a continue never relocks — the `applyProfileSave` policy); the settle loop
 * consumes dialogue/popup waits through the facade until room idle.
 */
export function importRoP3Checkpoint(session, data) {
  if (!session || typeof session.throwIfBlocked !== 'function') {
    throw new TypeError('importRoP3Checkpoint: RoP3GameSession required');
  }
  session.throwIfBlocked();
  if (data === null || typeof data !== 'object' || data.kind !== ROP3_CHECKPOINT_KIND || data.version !== ROP3_CHECKPOINT_VERSION) {
    throw new TypeError(`importRoP3Checkpoint: unsupported checkpoint ${data?.kind ?? 'missing'} v${data?.version ?? 'missing'}`);
  }
  if (session.wait !== null || session.funcQueue.length > 0) {
    throw new Error(`importRoP3Checkpoint: room busy (wait=${session.wait}, queued=${session.funcQueue.length})`);
  }
  if (session.pendingRequest !== null || session.pendingMapId !== null) {
    throw new Error('importRoP3Checkpoint: pending handoff or transition in flight');
  }
  if (!Number.isInteger(data.mapId) || !session.mapsById.has(data.mapId)) {
    throw new RangeError(`importRoP3Checkpoint: unknown map ${String(data.mapId)}`);
  }

  // ---- validate every lane BEFORE mutating ----
  const u8 = (v, label) => {
    if (!isU8(v)) throw new RangeError(`importRoP3Checkpoint: ${label} must be a u8, got ${String(v)}`);
    return v;
  };
  const s8 = (v, label) => {
    if (!Number.isInteger(v) || v < -128 || v > 127) throw new RangeError(`importRoP3Checkpoint: ${label} must be a canonical s8, got ${String(v)}`);
    return v;
  };
  const s16 = (v, label) => {
    if (!Number.isInteger(v) || v < -32768 || v > 32767) throw new RangeError(`importRoP3Checkpoint: ${label} must be an s16, got ${String(v)}`);
    return v;
  };
  const i64 = (v, label) => {
    if (!Number.isInteger(v) || !Number.isSafeInteger(v)) throw new RangeError(`importRoP3Checkpoint: ${label} must be a safe-integer ms count, got ${String(v)}`);
    return v;
  };
  const flag = (v, label) => {
    if (v !== 0 && v !== 1) throw new RangeError(`importRoP3Checkpoint: derived lane ${label} must be 0/1, got ${String(v)}`);
    return v;
  };
  const bank = (v, label, width, fill = 0) => {
    if (!Array.isArray(v)) throw new TypeError(`importRoP3Checkpoint: ${label} must be a byte array`);
    if (v.length > width) throw new RangeError(`importRoP3Checkpoint: ${label} holds ${v.length} bytes, past the ${width}-byte record width`);
    const out = new Array(width).fill(fill);
    for (let i = 0; i < v.length; i += 1) out[i] = u8(v[i], `${label}[${i}]`);
    return out;
  };
  const widthOf = (name) => ROP3_SAVE_BANK_WIDTHS[name]
    ?? PROFILE_SAVE_FIELD_BY_NAME[name]?.width
    ?? RUN_SAVE_FIELD_BY_NAME[name]?.width;

  const staged = {
    clearCnt: u8(data.clearCnt, 'clearCnt'),
    saveCnt: u8(data.saveCnt, 'saveCnt'),
    invenCnt: u8(data.invenCnt, 'invenCnt'),
    timeLCnt: u8(data.timeLCnt, 'timeLCnt'),
    compPercent: u8(data.compPercent, 'compPercent'),
    rankFlag: u8(data.rankFlag, 'rankFlag'),
    rankFrameTimeMs: i64(data.rankFrameTimeMs, 'rankFrameTimeMs'),
    endSwitchBytes: bank(data.endSwitchBytes, 'endSwitchBytes', widthOf('endSwitchBytes')),
    missionSwitchBytes: bank(data.missionSwitchBytes, 'missionSwitchBytes', widthOf('missionSwitchBytes')),
    listUpCharBytes: bank(data.listUpCharBytes, 'listUpCharBytes', widthOf('listUpCharBytes')),
    profileSwitchBytes: bank(data.profileSwitchBytes, 'profileSwitchBytes', widthOf('profileSwitchBytes')),
    selectSwitchBytes: bank(data.selectSwitchBytes, 'selectSwitchBytes', widthOf('selectSwitchBytes')),
    keywordSwitchBytes: bank(data.keywordSwitchBytes, 'keywordSwitchBytes', widthOf('keywordSwitchBytes')),
    showCharBytes: bank(data.showCharBytes, 'showCharBytes', widthOf('showCharBytes')),
    miniMapBytes: bank(data.miniMapBytes, 'miniMapBytes', widthOf('miniMapBytes')),
    playTimeMs: i64(data.playTimeMs, 'playTimeMs'),
    rankTimeMs: i64(data.rankTimeMs, 'rankTimeMs'),
    padC9: u8(data.padC9, 'padC9'),
    timerVisible: flag(data.timerVisible, 'timerVisible'),
    rTimerVisible: flag(data.rTimerVisible, 'rTimerVisible'),
    chapterTimerOn: flag(data.chapterTimerOn, 'chapterTimerOn'),
    timerLimitMs: i64(data.timerLimitMs, 'timerLimitMs'),
    rTimerLimitMs: i64(data.rTimerLimitMs, 'rTimerLimitMs'),
    analogKey0: bank(data.analogKey0, 'analogKey0', widthOf('analogKey0')),
    isMiniMapOn: u8(data.isMiniMapOn, 'isMiniMapOn'),
    mapId: data.mapId,
    miniMapIdx: u8(data.miniMapIdx, 'miniMapIdx'),
    heroChar: u8(data.heroChar, 'heroChar'),
    tickTime: s16(data.tickTime, 'tickTime'),
    tickEvtNum: s8(data.tickEvtNum, 'tickEvtNum'),
    timeCharCurIdx: u8(data.timeCharCurIdx, 'timeCharCurIdx'),
    timeTimeCurIdx: u8(data.timeTimeCurIdx, 'timeTimeCurIdx'),
    goalIdx: s8(data.goalIdx, 'goalIdx'),
    charHp: bank(data.charHp, 'charHp', widthOf('charHp')),
    switchCharBytes: bank(data.switchCharBytes, 'switchCharBytes', widthOf('switchCharBytes')),
    passCharBytes: bank(data.passCharBytes, 'passCharBytes', widthOf('passCharBytes')),
    swEventBytes: bank(data.swEventBytes, 'swEventBytes', widthOf('swEventBytes')),
    swSituBytes: bank(data.swSituBytes, 'swSituBytes', widthOf('swSituBytes')),
    eachMapSituBytes: bank(data.eachMapSituBytes, 'eachMapSituBytes', widthOf('eachMapSituBytes')),
    norObjBytes: bank(data.norObjBytes, 'norObjBytes', widthOf('norObjBytes')),
    doorBytes: bank(data.doorBytes, 'doorBytes', widthOf('doorBytes')),
    // [p3-G1] Short-bank padding uses the NATIVE init fill (initDGameData
    // 0xFF memsets @0x4d9f0/@0x4da04/@0x4da2c/@0x4da40: exist/show banks
    // start all-1, "every door exists / every object shown").
    doorExistBytes: bank(data.doorExistBytes, 'doorExistBytes', widthOf('doorExistBytes'), ROP3_SAVE_BANK_FILL.doorExistBytes),
    topObjBytes: bank(data.topObjBytes, 'topObjBytes', widthOf('topObjBytes'), ROP3_SAVE_BANK_FILL.topObjBytes),
    topObjMotBytes: bank(data.topObjMotBytes, 'topObjMotBytes', widthOf('topObjMotBytes')),
    parObjBytes: bank(data.parObjBytes, 'parObjBytes', widthOf('parObjBytes'), ROP3_SAVE_BANK_FILL.parObjBytes),
    zoneObjBytes: bank(data.zoneObjBytes, 'zoneObjBytes', widthOf('zoneObjBytes'), ROP3_SAVE_BANK_FILL.zoneObjBytes),
    timelineBytes: bank(data.timelineBytes, 'timelineBytes', widthOf('timelineBytes'), ROP3_SAVE_BANK_FILL.timelineBytes),
    timelineCharBytes: bank(data.timelineCharBytes, 'timelineCharBytes', widthOf('timelineCharBytes')),
  };
  if (!Array.isArray(data.itemSlots)) throw new TypeError('importRoP3Checkpoint: itemSlots must be an array');
  if (data.itemSlots.length > BAG_SLOTS) {
    throw new RangeError(`importRoP3Checkpoint: inventory must hold at most ${BAG_SLOTS} slots (Item_getSaveData @0x6a160 loop cmp r4,#0x20)`);
  }
  staged.itemSlots = data.itemSlots.map((v, i) => {
    if (!Number.isInteger(v) || v < -128 || (v >= 0 && v > 173) || v === -1 || v > 255) {
      throw new RangeError(`importRoP3Checkpoint: itemSlots[${i}] = ${String(v)} is outside the live bag domain (port s8 -128..-2 or u8 0..173)`);
    }
    return v;
  });
  void staged.padC9;

  // ---- install every bank BEFORE the map enter (D7 lesson from pack 2) ----
  const g = session.game;
  g.clearCount = staged.clearCnt;
  g.saveCnt = staged.saveCnt;
  g.invenCnt = staged.invenCnt;
  g.timeLCnt = staged.timeLCnt;
  g.compPercent = staged.compPercent;
  g.rankFlag = staged.rankFlag;
  g.rankFrameTimeMs = staged.rankFrameTimeMs;
  g.playTimeMs = staged.playTimeMs;
  g.rankTimeMs = staged.rankTimeMs;
  g.listUpCharBytes = staged.listUpCharBytes;
  g.showCharBytes = staged.showCharBytes;
  g.miniMapBytes = staged.miniMapBytes;
  g.swMissionBytes = staged.missionSwitchBytes;
  g.swProfileBytes = staged.profileSwitchBytes;
  g.swSelectBytes = staged.selectSwitchBytes;
  g.swKeywordBytes = staged.keywordSwitchBytes;
  g.swCharBytes = staged.switchCharBytes;
  g.passCharBytes = staged.passCharBytes;
  g.charHp = staged.charHp;
  g.swEventBytes = staged.swEventBytes;
  g.swSituBytes = staged.swSituBytes;
  g.analogKey0 = staged.analogKey0;
  g.eachMapSituBytes = staged.eachMapSituBytes;
  g.norObjBytes = staged.norObjBytes;
  g.doorBytes = staged.doorBytes;
  g.doorExistBytes = staged.doorExistBytes;
  g.topObjBytes = staged.topObjBytes;
  g.topObjMotBytes = staged.topObjMotBytes;
  g.parObjBytes = staged.parObjBytes;
  g.zoneObjBytes = staged.zoneObjBytes;
  g.timelineBytes = staged.timelineBytes;
  g.timelineCharBytes = staged.timelineCharBytes;
  g.timeCharCurIdx = staged.timeCharCurIdx;
  g.timeTimeCurIdx = staged.timeTimeCurIdx;
  g.isMiniMapOn = staged.isMiniMapOn;
  g.miniMapIdx = staged.miniMapIdx; // loadDGameData @0x4dfac; the enterMap below re-stamps SCR[5] (Map_loadMap @0x77140)
  g.heroChar = staged.heroChar;
  g.useDataChar = staged.heroChar; // initUseData re-homes the actor on the hero at entry
  g.tickTimeS = staged.tickTime;
  g.tickEvtNum = staged.tickEvtNum;
  g.goalIdx = staged.goalIdx;
  g.itemSlots = staged.itemSlots;
  // The saved limits re-arm the clocks as fresh limits and arrive PAUSED (the
  // first room-idle tick resumes them); 0 leaves the clock off. Native
  // `loadDGameData` + `GameFrame_loadTimer` order: clocks arm BEFORE loadRes.
  // loadDGameData(1) @0x4df00 restores +0x29; GameFrame_loadTimer @0x5024c
  // re-arms the chapter clock PAUSED on the remaining limit; loadRTimer
  // @0x4ff0c needs +0x49 (the chapterTimerOn lane) as well.
  g.timerFlag29 = staged.timerVisible === 1 ? 1 : 0;
  for (const [key, saved] of [['timer2', staged.timerLimitMs], ['rTimer', staged.chapterTimerOn === 1 ? staged.rTimerLimitMs : 0]]) {
    const t = g[key] ?? { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
    t.limitMs = 0; t.elapsedMs = 0; t._pollGapMs = 0; t.paused = true; t.loaded = false;
    if (saved > 0) { t.limitMs = saved; t.paused = true; t.loaded = true; if (key === 'timer2') t.style = g.timerFlag29; }
    g[key] = t;
  }
  g.rTimerOn = staged.rTimerVisible === 1 && g.rTimer.loaded === true;
  if (g.rTimer.loaded === true) g.timerFlag29 = 1;
  // Endings merge bits-on-only (a continue never relocks — port policy shared
  // with applyProfileSave; native memcpys because native has a single store).
  if (!Array.isArray(session.profile.endings) || session.profile.endings.length !== staged.endSwitchBytes.length) {
    session.profile.endings = new Array(staged.endSwitchBytes.length).fill(0);
  }
  for (let i = 0; i < staged.endSwitchBytes.length; i += 1) {
    session.profile.endings[i] = ((session.profile.endings[i] | 0) | staged.endSwitchBytes[i]) & 0xff;
  }
  if (typeof session._rebuildSrc === 'function') session._rebuildSrc();
  session.effects = [];
  session.enterMap(staged.mapId);

  // Settle the entry through the facade until room idle (RoP2 precedent).
  let guard = 0;
  for (;;) {
    if (guard++ > 9000) throw new Error(`importRoP3Checkpoint: entry did not settle at map ${staged.mapId}`);
    if (session.error) {
      const message = session.error.message;
      session.error = null;
      session.wait = null;
      throw new Error(`importRoP3Checkpoint: entry halt: ${message}`);
    }
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select' || session.wait === 'minigame') {
      throw new Error(`importRoP3Checkpoint: entry is interactive (wait=${session.wait})`);
    }
    if (session.wait === 'gameover') throw new Error('importRoP3Checkpoint: entry reached a gameover');
    if (session.wait === null && session.funcQueue.length === 0) break;
    session.tick();
  }
  session.effects = [];
  session.effects.push({ type: 'checkpointLoad', mapId: staged.mapId, pack: 'roomofprey3' });
  return session.snapshot();
}

/* ----------------------------------------------------------------- diff --- */

const eqBytes = (a, b) => Array.isArray(a) && Array.isArray(b)
  && a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Lane-by-lane drift between two checkpoints (or two live exports). Returns
 * the list of lane names that differ — empty means identical in every bank
 * that matters (the pack-4 `diffRoP4Checkpoint` contract). `unsourced` maps
 * compare as a lane too (same values from different provenance still differ);
 * `kind`/`version` are the envelope identity and are NOT compared.
 */
export function diffRoP3Checkpoint(a, b) {
  if (!a || !b) return ['missing-side'];
  const drift = [];
  for (const lane of ROP3_SAVED_LANES) {
    const av = a[lane.name];
    const bv = b[lane.name];
    const same = lane.kind === 'bytes' || lane.kind === 's16bag' ? eqBytes(av, bv) : av === bv;
    if (!same) drift.push(lane.name);
  }
  if (JSON.stringify(a.unsourced ?? null) !== JSON.stringify(b.unsourced ?? null)) drift.push('unsourced');
  return drift;
}

/** Verbatim-stable drift report line for logs and oracles. */
export function driftLineForRoP3(a, b) {
  const drift = diffRoP3Checkpoint(a, b);
  return drift.length === 0 ? 'drift: none' : `drift: ${drift.join(',')}`;
}
