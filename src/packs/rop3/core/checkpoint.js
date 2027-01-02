// @ts-check
/* GAME-PACK 3 (RoP3) VM CHECKPOINT — the pack-aware export/import pair (D9).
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
} from './saves.js';
import {
  ROP3_SAVE_BANK_WIDTHS,
  ROP3_SAVE_BANK_FILL,
} from './state.js';

/* Live-bag slot cap: the `it_e` lane width (`Item_getSaveData @0x6a160`
 *  `cmp r4,#0x20` loop — the same 16 `ROP3_ITEM_SLOT_COUNT` in vm-rop3.js,
 *  read from the codec table so the two never drift). */
const BAG_SLOTS = ITEM_SAVE_FIELDS[0].slots;

/* ------------------- CollMain_checkCompPercent @0x8dd94 ------------------- */
/* The four open-count readers summed by `CollMain_checkCompPercent` and their
 *  native loop bounds. Each is a live switch bank, never a stored count:
 *   - `_switchProfile` 26 B, 2-bit MSB-first, ids 0..99   (cnt @0x4cbd4)
 *   - `_switchKeyword` 53 B, 2-bit MSB-first, ids 0..209  (cnt @0x4cdc4)
 *   - `_switchEnd`      4 B, 1-bit LSB-first, ids 0..29   (getOpenEndCnt @0x4ce50)
 *   - `_switchMission`  3 B, 1-bit LSB-first, ids 0..19   (cnt @0x4d000)
 *  The four bounds sum to the 360 denominator pinned @0x8ddac. */
export const ROP3_COMP_PERCENT_DENOMINATOR = 360;

/** 2-bit MSB-first "slot != 0" count over the first `limit` ids.  @param {any} bank @param {any} limit*/
function countOpenBits2(bank, limit) {
  if (!Array.isArray(bank) && !(bank instanceof Uint8Array)) return 0;
  let n = 0;
  for (let id = 0; id < limit; id += 1) {
    const byte = bank[id >> 2] ?? 0;
    if ((((byte >>> ((3 - (id & 3)) * 2)) & 3)) !== 0) n += 1;
  }
  return n;
}

/** 1-bit LSB-first "bit == 1" count over the first `limit` ids.  @param {any} bank @param {any} limit*/
function countOpenBits1(bank, limit) {
  if (!Array.isArray(bank) && !(bank instanceof Uint8Array)) return 0;
  let n = 0;
  for (let id = 0; id < limit; id += 1) {
    const byte = bank[id >> 3] ?? 0;
    if ((((byte >>> (id & 7)) & 1)) !== 0) n += 1;
  }
  return n;
}

/*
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
/**
 * @param {any} game
 * @param {any} profile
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

/**
 * @param {any} v
 */
const isU8 = (v) => Number.isInteger(v) && v >= 0 && v <= 255;

/** Native-init value per lane for the unsourced path (see module doc).  @param {any} lane*/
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
 
 * @param {any} source
 * @param {any} lane
 */
function exportBankLane(source, lane) {
  const init = /** @type {any[]} */ (nativeInitFor(lane));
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

/**
 * @param {any} source
 * @param {any} lane
 */
function exportU8Lane(source, lane) {
  if (isU8(source)) return { value: source };
  return { value: 0, reason: `no live u8 ${lane.name} on the session (got ${String(source)})` };
}

/** s8 lanes accept the port's unsigned byte form (op34 writes u8) and fold it
 *  to canonical s8 exactly like the item codec's `toSigned8` (byte-preserving,
 *  not invented: live 200 and wire -56 are both byte 0xC8). 
 * @param {any} source
 * @param {any} lane
 */
function exportS8Lane(source, lane) {
  if (Number.isInteger(source) && source >= -128 && source <= 255) {
    return { value: source > 127 ? source - 256 : source };
  }
  return { value: -1, reason: `no live s8 ${lane.name} on the session (got ${String(source)})` };
}

/**
 * @param {any} source
 * @param {any} lane
 */
function exportS16Lane(source, lane) {
  if (Number.isInteger(source) && source >= -32768 && source <= 32767) return { value: source };
  return { value: -1, reason: `no live s16 ${lane.name} on the session (got ${String(source)})` };
}

/**
 * @param {any} source
 * @param {any} lane
 */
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

/** Live-cell pick per bank lane name (export `bankLane`): the lane name is
 *  the checkpoint key; these names read a differently-shaped session cell. */
/** @type {Record<string, any>} */
const EXPORT_BANK_CELLS = Object.freeze({
  /**
   * @param {any} g
   * @param {any} p
   */
  endSwitchBytes: (g, p) => p.endings,
  /**
   * @param {any} g
   */
  missionSwitchBytes: (g) => g.swMissionBytes,
  /**
   * @param {any} g
   */
  profileSwitchBytes: (g) => g.swProfileBytes,
  /**
   * @param {any} g
   */
  selectSwitchBytes: (g) => g.swSelectBytes,
  /**
   * @param {any} g
   */
  keywordSwitchBytes: (g) => g.swKeywordBytes,
  /**
   * @param {any} g
   */
  switchCharBytes: (g) => g.swCharBytes,
});

/** @param {any} g @param {any} p @param {string} name */
function exportBankLaneByName(g, p, name) {
  const pick = EXPORT_BANK_CELLS[name];
  const cell = pick ? pick(g, p) : g[name];
  return exportBankLane(cell, ROP3_SAVED_LANE_BY_NAME[name]);
}

/** getTimerLimit bank: elapsed minus the stored poll gap (see export doc). @param {any} t */
function exportTimerBankMs(t) {
  const elapsed = Number.isFinite(t.elapsedMs) ? t.elapsedMs : 0;
  const gap = Number.isFinite(t._pollGapMs) ? t._pollGapMs : 0;
  return elapsed - gap;
}

/** Remaining timer limit for export (0 limit stays 0). @param {any} t */
function exportTimerRemainingMs(t) {
  return t.limitMs !== 0 ? t.limitMs - exportTimerBankMs(t) : 0;
}

/** @param {any} session */
function assertExportIdle(session) {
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
}

/** Lane collector: records values and fail-closed reasons side by side. */
function makeExportCollector() {
  /** @type {Record<string, unknown>} */
  const lane = {};
  /** @type {Record<string, string>} */
  const unsourced = {};
  /**
   * @param {string} name
   * @param {{ value: unknown, reason?: string }} result
   */
  const take = (name, result) => {
    lane[name] = result.value;
    if (result.reason) unsourced[name] = result.reason;
  };
  return { lane, unsourced, take };
}

/** @param {any} env kg_h lanes (reader: loadKGameData 0x4dcb8, both modes). */
function exportKgLanes(env) {
  const { g, p, take, bankLane } = env;
  take('clearCnt', exportU8Lane(g.clearCount, ROP3_SAVED_LANE_BY_NAME.clearCnt));
  for (const name of ['saveCnt', 'invenCnt', 'timeLCnt', 'rankFlag']) {
    take(name, exportU8Lane(g[name], ROP3_SAVED_LANE_BY_NAME[name]));
  }
  // D2: recompute _iCompPercent from the LIVE banks, never g.compPercent.
  take('compPercent', { value: computeRoP3CompPercent(g, p) });
  take('rankFrameTimeMs', exportI64Lane(g.rankFrameTimeMs, ROP3_SAVED_LANE_BY_NAME.rankFrameTimeMs));
  for (const name of ['endSwitchBytes', 'missionSwitchBytes', 'listUpCharBytes', 'profileSwitchBytes',
    'selectSwitchBytes', 'keywordSwitchBytes', 'showCharBytes', 'miniMapBytes']) {
    take(name, bankLane(name));
  }
  take('playTimeMs', exportI64Lane(g.playTimeMs, ROP3_SAVED_LANE_BY_NAME.playTimeMs));
  take('rankTimeMs', exportI64Lane(g.rankTimeMs, ROP3_SAVED_LANE_BY_NAME.rankTimeMs));
  env.lane.padC9 = 0; // native pad (memset 0xca covers 0xC9; nothing stored there)
}

/** @param {any} timer @param {boolean} present @param {string} label */
function exportTimerVisibleLane(timer, present, label) {
  if (present) return { value: timer };
  return { value: 0, reason: `no live ${label} on the session` };
}

/** @param {any} env dg_u timer lanes (see the parity notes inline). */
function exportTimerLanes(env) {
  const { g, take } = env;
  const chapter = g.timer2 ?? null;
  const rTimer = g.rTimer ?? null;
  const rOn = g.rTimerOn === true && rTimer && rTimer.limitMs > 0 ? 1 : 0;
  const chapterReason = 'chapter timer (timer2)';
  const rReason = 'R timer (rTimer)';
  take('timerVisible', exportTimerVisibleLane(
    chapter && Number.isFinite(chapter.limitMs) ? (g.timerFlag29 ? 1 : 0) : 0,
    Boolean(chapter && Number.isFinite(chapter.limitMs)), chapterReason,
  ));
  take('rTimerVisible', exportTimerVisibleLane(
    rTimer && Number.isFinite(rTimer.limitMs) ? rOn : 0,
    Boolean(rTimer && Number.isFinite(rTimer.limitMs)), rReason,
  ));
  take('chapterTimerOn', exportTimerVisibleLane(
    rTimer && Number.isFinite(rTimer.limitMs) ? rOn : 0,
    Boolean(rTimer && Number.isFinite(rTimer.limitMs)), rReason,
  ));
  take('timerLimitMs', chapter
    ? exportI64Lane(exportTimerRemainingMs(chapter), ROP3_SAVED_LANE_BY_NAME.timerLimitMs)
    : { value: 0, reason: `no live ${chapterReason} on the session` });
  take('rTimerLimitMs', rTimer
    ? exportI64Lane(exportTimerRemainingMs(rTimer), ROP3_SAVED_LANE_BY_NAME.rTimerLimitMs)
    : { value: 0, reason: `no live ${rReason} on the session` });
}

/** @param {any} env remaining dg_u lanes (banks + scalar cells). */
function exportDgLanes(env) {
  const { g, session, take, bankLane } = env;
  for (const name of ['analogKey0', 'eachMapSituBytes', 'norObjBytes', 'doorBytes', 'doorExistBytes',
    'topObjBytes', 'topObjMotBytes', 'parObjBytes', 'zoneObjBytes', 'timelineBytes', 'timelineCharBytes']) {
    take(name, bankLane(name));
  }
  take('isMiniMapOn', exportU8Lane(g.isMiniMapOn, ROP3_SAVED_LANE_BY_NAME.isMiniMapOn));
  take('mapId', isU8(session.mapId) ? { value: session.mapId }
    : { value: 0, reason: `no live mapId on the session (got ${String(session.mapId)})` });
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
}

/**
 * The one strict export lane: a missing bag throws (RoP2 precedent), a
 * malformed slot throws (the it_e codec fail-closed rule).
 * @param {any} g
 * @returns {unknown[]}
 */
function exportItemSlotsLane(g) {
  if (!Array.isArray(g.itemSlots)) {
    throw new TypeError('exportRoP3Checkpoint: state missing inventory');
  }
  if (g.itemSlots.length > BAG_SLOTS) {
    throw new RangeError(`exportRoP3Checkpoint: inventory must hold at most ${BAG_SLOTS} slots (Item_getSaveData @0x6a160 loop cmp r4,#0x20)`);
  }
  return g.itemSlots.map(/** @param {any} v @param {any} i */ (v, i) => {
    if (!Number.isInteger(v) || v < -128 || (v >= 0 && v > 173) || v === -1 || v > 255) {
      throw new RangeError(`exportRoP3Checkpoint: itemSlots[${i}] = ${String(v)} is outside the live bag domain (port s8 -128..-2 or u8 0..173)`);
    }
    return v;
  });
}

/**
 * Pack-aware room checkpoint (D9). Idle/no-pending rules are the RoP2/RoP4
 * precedent (a checkpoint only ever lands on a true room-idle stop). Every
 * lane reads the live cell the native load reader restores (see
 * `.analysis/rop3/save-lanes-build.md` step 1); derived lanes
 * (`timerVisible`/`rTimerVisible`/`chapterTimerOn`) use the production seam's
 * derivation (app.js `projectRoP3RunRecord`); `padC9` is native pad (always
 * 0); absent/malformed cells fail closed BY NAME in `unsourced`.
 * @param {any} session
 */
export function exportRoP3Checkpoint(session) {
  assertExportIdle(session);
  const g = session.game ?? {};
  const p = session.profile ?? {};
  const collector = makeExportCollector();
  /** @param {string} name */
  const bankLane = (name) => exportBankLaneByName(g, p, name);
  const env = { g, p, session, lane: collector.lane, take: collector.take, bankLane };
  exportKgLanes(env);
  exportTimerLanes(env);
  exportDgLanes(env);
  collector.lane.itemSlots = exportItemSlotsLane(g);
  return {
    kind: ROP3_CHECKPOINT_KIND,
    version: ROP3_CHECKPOINT_VERSION,
    ...collector.lane,
    unsourced: collector.unsourced,
  };
}

/* --------------------------------------------------------------- import --- */

/** @param {any} v @param {string} label */
function importU8Lane(v, label) {
  if (!isU8(v)) throw new RangeError(`importRoP3Checkpoint: ${label} must be a u8, got ${String(v)}`);
  return v;
}

/** @param {any} v @param {string} label */
function importS8Lane(v, label) {
  if (!Number.isInteger(v) || v < -128 || v > 127) throw new RangeError(`importRoP3Checkpoint: ${label} must be a canonical s8, got ${String(v)}`);
  return v;
}

/** @param {any} v @param {string} label */
function importS16Lane(v, label) {
  if (!Number.isInteger(v) || v < -32768 || v > 32767) throw new RangeError(`importRoP3Checkpoint: ${label} must be an s16, got ${String(v)}`);
  return v;
}

/** @param {any} v @param {string} label */
function importI64Lane(v, label) {
  if (!Number.isInteger(v) || !Number.isSafeInteger(v)) throw new RangeError(`importRoP3Checkpoint: ${label} must be a safe-integer ms count, got ${String(v)}`);
  return v;
}

/** @param {any} v @param {string} label */
function importFlagLane(v, label) {
  if (v !== 0 && v !== 1) throw new RangeError(`importRoP3Checkpoint: derived lane ${label} must be 0/1, got ${String(v)}`);
  return v;
}

/**
 * @param {any} v
 * @param {string} label
 * @param {number} width
 * @param {number} [fill]
 * @returns {number[]}
 
 * @param {any} fill
 */
function importBankLane(v, label, width, fill = 0) {
  if (!Array.isArray(v)) throw new TypeError(`importRoP3Checkpoint: ${label} must be a byte array`);
  if (v.length > width) throw new RangeError(`importRoP3Checkpoint: ${label} holds ${v.length} bytes, past the ${width}-byte record width`);
  const out = new Array(width).fill(fill);
  for (let i = 0; i < v.length; i += 1) out[i] = importU8Lane(v[i], `${label}[${i}]`);
  return out;
}

/** @param {string} name */
function importBankWidth(name) {
  return ROP3_SAVE_BANK_WIDTHS[name]
    ?? PROFILE_SAVE_FIELD_BY_NAME[name]?.width
    ?? RUN_SAVE_FIELD_BY_NAME[name]?.width;
}

/** Bank lanes staged with their native fill, in original validation order. */
const IMPORT_BANK_LANES_A = Object.freeze([
  ['endSwitchBytes', 0], ['missionSwitchBytes', 0], ['listUpCharBytes', 0],
  ['profileSwitchBytes', 0], ['selectSwitchBytes', 0], ['keywordSwitchBytes', 0],
  ['showCharBytes', 0], ['miniMapBytes', 0],
]);
const IMPORT_BANK_LANES_B = Object.freeze([['analogKey0', 0]]);
const IMPORT_BANK_LANES_C = Object.freeze([
  ['charHp', 0], ['switchCharBytes', 0], ['passCharBytes', 0],
  ['swEventBytes', 0], ['swSituBytes', 0],
  ['eachMapSituBytes', 0], ['norObjBytes', 0], ['doorBytes', 0],
  ['doorExistBytes', ROP3_SAVE_BANK_FILL.doorExistBytes],
  ['topObjBytes', ROP3_SAVE_BANK_FILL.topObjBytes],
  ['topObjMotBytes', 0], ['parObjBytes', ROP3_SAVE_BANK_FILL.parObjBytes],
  ['zoneObjBytes', ROP3_SAVE_BANK_FILL.zoneObjBytes],
  ['timelineBytes', ROP3_SAVE_BANK_FILL.timelineBytes],
  ['timelineCharBytes', 0],
]);

/**
 * Stage one bank group into `staged` (validation order = group order).
 * @param {any} staged @param {any} data @param {any} lanes
 */
function stageImportBankGroup(staged, data, lanes) {
  for (const [name, fill] of lanes) {
    staged[name] = importBankLane(data[name], name, importBankWidth(name), fill);
  }
}

/** @param {any} data  @param {any} session*/
function assertImportSession(session, data) {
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
}

/** @param {any} data @param {any} staged scalar group A (pre-bank-A order). */
function stageCheckpointScalarsA(data, staged) {
  staged.clearCnt = importU8Lane(data.clearCnt, 'clearCnt');
  staged.saveCnt = importU8Lane(data.saveCnt, 'saveCnt');
  staged.invenCnt = importU8Lane(data.invenCnt, 'invenCnt');
  staged.timeLCnt = importU8Lane(data.timeLCnt, 'timeLCnt');
  staged.compPercent = importU8Lane(data.compPercent, 'compPercent');
  staged.rankFlag = importU8Lane(data.rankFlag, 'rankFlag');
  staged.rankFrameTimeMs = importI64Lane(data.rankFrameTimeMs, 'rankFrameTimeMs');
}

/** @param {any} data @param {any} staged scalar group B (post-bank-A order). */
function stageCheckpointScalarsB(data, staged) {
  staged.playTimeMs = importI64Lane(data.playTimeMs, 'playTimeMs');
  staged.rankTimeMs = importI64Lane(data.rankTimeMs, 'rankTimeMs');
  staged.padC9 = importU8Lane(data.padC9, 'padC9');
  staged.timerVisible = importFlagLane(data.timerVisible, 'timerVisible');
  staged.rTimerVisible = importFlagLane(data.rTimerVisible, 'rTimerVisible');
  staged.chapterTimerOn = importFlagLane(data.chapterTimerOn, 'chapterTimerOn');
  staged.timerLimitMs = importI64Lane(data.timerLimitMs, 'timerLimitMs');
  staged.rTimerLimitMs = importI64Lane(data.rTimerLimitMs, 'rTimerLimitMs');
}

/** @param {any} data @param {any} staged scalar group C (post-analog order). */
function stageCheckpointScalarsC(data, staged) {
  staged.isMiniMapOn = importU8Lane(data.isMiniMapOn, 'isMiniMapOn');
  staged.mapId = data.mapId;
  staged.miniMapIdx = importU8Lane(data.miniMapIdx, 'miniMapIdx');
  staged.heroChar = importU8Lane(data.heroChar, 'heroChar');
  staged.tickTime = importS16Lane(data.tickTime, 'tickTime');
  staged.tickEvtNum = importS8Lane(data.tickEvtNum, 'tickEvtNum');
  staged.timeCharCurIdx = importU8Lane(data.timeCharCurIdx, 'timeCharCurIdx');
  staged.timeTimeCurIdx = importU8Lane(data.timeTimeCurIdx, 'timeTimeCurIdx');
  staged.goalIdx = importS8Lane(data.goalIdx, 'goalIdx');
}

/** @param {any} data */
function stageCheckpointItemSlots(data) {
  if (!Array.isArray(data.itemSlots)) throw new TypeError('importRoP3Checkpoint: itemSlots must be an array');
  if (data.itemSlots.length > BAG_SLOTS) {
    throw new RangeError(`importRoP3Checkpoint: inventory must hold at most ${BAG_SLOTS} slots (Item_getSaveData @0x6a160 loop cmp r4,#0x20)`);
  }
  return data.itemSlots.map(/** @param {any} v @param {any} i */ (v, i) => {
    if (!Number.isInteger(v) || v < -128 || (v >= 0 && v > 173) || v === -1 || v > 255) {
      throw new RangeError(`importRoP3Checkpoint: itemSlots[${i}] = ${String(v)} is outside the live bag domain (port s8 -128..-2 or u8 0..173)`);
    }
    return v;
  });
}

/**
 * Validate every lane BEFORE mutating (a rejecting checkpoint leaves the
 * live session untouched).
 * @param {any} data
 * @returns {any}
 */
function stageRoP3Checkpoint(data) {
  /** @type {any} */
  const staged = {};
  stageCheckpointScalarsA(data, staged);
  stageImportBankGroup(staged, data, IMPORT_BANK_LANES_A);
  stageCheckpointScalarsB(data, staged);
  stageImportBankGroup(staged, data, IMPORT_BANK_LANES_B);
  stageCheckpointScalarsC(data, staged);
  stageImportBankGroup(staged, data, IMPORT_BANK_LANES_C);
  staged.itemSlots = stageCheckpointItemSlots(data);
  void staged.padC9;
  return staged;
}

/** [gKey, stagedKey] installs for the plain lanes, in install order. */
const IMPORT_INSTALL_LANES = Object.freeze([
  ['clearCount', 'clearCnt'], ['saveCnt', 'saveCnt'], ['invenCnt', 'invenCnt'],
  ['timeLCnt', 'timeLCnt'], ['compPercent', 'compPercent'], ['rankFlag', 'rankFlag'],
  ['rankFrameTimeMs', 'rankFrameTimeMs'], ['playTimeMs', 'playTimeMs'], ['rankTimeMs', 'rankTimeMs'],
  ['listUpCharBytes', 'listUpCharBytes'], ['showCharBytes', 'showCharBytes'], ['miniMapBytes', 'miniMapBytes'],
  ['swMissionBytes', 'missionSwitchBytes'], ['swProfileBytes', 'profileSwitchBytes'],
  ['swSelectBytes', 'selectSwitchBytes'], ['swKeywordBytes', 'keywordSwitchBytes'],
  ['swCharBytes', 'switchCharBytes'], ['passCharBytes', 'passCharBytes'], ['charHp', 'charHp'],
  ['swEventBytes', 'swEventBytes'], ['swSituBytes', 'swSituBytes'], ['analogKey0', 'analogKey0'],
  ['eachMapSituBytes', 'eachMapSituBytes'], ['norObjBytes', 'norObjBytes'], ['doorBytes', 'doorBytes'],
  ['doorExistBytes', 'doorExistBytes'], ['topObjBytes', 'topObjBytes'], ['topObjMotBytes', 'topObjMotBytes'],
  ['parObjBytes', 'parObjBytes'], ['zoneObjBytes', 'zoneObjBytes'], ['timelineBytes', 'timelineBytes'],
  ['timelineCharBytes', 'timelineCharBytes'], ['timeCharCurIdx', 'timeCharCurIdx'],
  ['timeTimeCurIdx', 'timeTimeCurIdx'], ['isMiniMapOn', 'isMiniMapOn'], ['miniMapIdx', 'miniMapIdx'],
  ['heroChar', 'heroChar'],
]);

/**
 * Re-arm one countdown clock PAUSED from its saved remaining limit.
 * @param {any} g
 * @param {string} key
 * @param {number} saved
 */
function rearmImportTimer(g, key, saved) {
  const t = g[key] ?? { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  t.limitMs = 0; t.elapsedMs = 0; t._pollGapMs = 0; t.paused = true; t.loaded = false;
  if (saved > 0) {
    t.limitMs = saved; t.paused = true; t.loaded = true;
    if (key === 'timer2') t.style = g.timerFlag29;
  }
  g[key] = t;
}

/** Endings merge bits-on-only (a continue never relocks). @param {any} session @param {any} staged */
function mergeImportEndings(session, staged) {
  if (!Array.isArray(session.profile.endings) || session.profile.endings.length !== staged.endSwitchBytes.length) {
    session.profile.endings = new Array(staged.endSwitchBytes.length).fill(0);
  }
  for (let i = 0; i < staged.endSwitchBytes.length; i += 1) {
    session.profile.endings[i] = ((session.profile.endings[i] | 0) | staged.endSwitchBytes[i]) & 0xff;
  }
}

/**
 * Install every bank BEFORE the map enter (D7 lesson from pack 2); the
 * saved limits re-arm PAUSED (first room-idle tick resumes them).
 * @param {any} session
 * @param {any} staged
 */
function installRoP3Checkpoint(session, staged) {
  const g = session.game;
  for (const [gKey, stagedKey] of IMPORT_INSTALL_LANES) g[gKey] = staged[stagedKey];
  g.useDataChar = staged.heroChar; // initUseData re-homes the actor on the hero at entry
  g.tickTimeS = staged.tickTime;
  g.tickEvtNum = staged.tickEvtNum;
  g.goalIdx = staged.goalIdx;
  g.itemSlots = staged.itemSlots;
  g.timerFlag29 = staged.timerVisible === 1 ? 1 : 0;
  rearmImportTimer(g, 'timer2', staged.timerLimitMs);
  rearmImportTimer(g, 'rTimer', staged.chapterTimerOn === 1 ? staged.rTimerLimitMs : 0);
  g.rTimerOn = staged.rTimerVisible === 1;
  if (g.rTimer.loaded === true) g.timerFlag29 = 1;
  mergeImportEndings(session, staged);
  if (typeof session._rebuildSrc === 'function') session._rebuildSrc();
  session.effects = [];
  session.enterMap(staged.mapId);
}

/** Settle the entry through the facade until room idle. @param {any} session @param {any} staged */
function settleRoP3CheckpointEntry(session, staged) {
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
}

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
 * @param {any} session
 * @param {any} data
 */
export function importRoP3Checkpoint(session, data) {
  assertImportSession(session, data);
  const staged = stageRoP3Checkpoint(data);
  installRoP3Checkpoint(session, staged);
  settleRoP3CheckpointEntry(session, staged);
  session.effects = [];
  session.effects.push({ type: 'checkpointLoad', mapId: staged.mapId, pack: 'roomofprey3' });
  return session.snapshot();
}

/* ----------------------------------------------------------------- diff --- */

/**
 * @param {any} a
 * @param {any} b
 */
const eqBytes = (a, b) => Array.isArray(a) && Array.isArray(b)
  && a.length === b.length && a.every(/** @param {any} v @param {any} i */ (v, i) => v === b[i]);

/**
 * Lane-by-lane drift between two checkpoints (or two live exports). Returns
 * the list of lane names that differ — empty means identical in every bank
 * that matters (the pack-4 `diffRoP4Checkpoint` contract). `unsourced` maps
 * compare as a lane too (same values from different provenance still differ);
 * `kind`/`version` are the envelope identity and are NOT compared.
 
 * @param {any} a
 * @param {any} b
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

/** Verbatim-stable drift report line for logs and oracles.  @param {any} a @param {any} b*/
export function driftLineForRoP3(a, b) {
  const drift = diffRoP3Checkpoint(a, b);
  return drift.length === 0 ? 'drift: none' : `drift: ${drift.join(',')}`;
}
