// @ts-check
/**
 * Pack-4 `GameData` readers the collection frames call (CharMenu, ProfileBase, Keyword, ColEnd, Mission, CollectDetail,
 * Timeline, MiniMap, the costume pages): the `host.game` seam of src/ui/rop4/frames/*.js, ported from the shipped routines
 * (libroomofprey4.arm32) and replayed against them under Unicorn (tools/rop-audit/rop4-notebook-cpu.py, the
 * `tests/rop4-parity-notebook*.test.js` scenarios drive the frames; tests/rop4-parity-notebook-game.test.js pins the readers).
 *
 * State (`createCollectGame`): the Common record lanes (src/game/rop4/common4.js: endings gd+0x100, mission bits gd+0x167a,
 * collect-character bank gd+0x50, profile bank gd+0x2ce, keyword bank gd+0x10b, minimap bank gd+0x16ae) plus the GameData
 * cells the frames write and read back: the character list gd+0x1848 (GetCountEnableChar 0x9027c), the profile id list
 * gd+0x2e6 (GetCountEnableProfile 0x908f0), the equip bank gd+0x2c (SetUserCostume 0x91020, 9 chars x 4 parts), the event
 * costume bank gd+8 and the in-game character banks gd+2 / gd+5.
 */

import { getCostume4, changeEventCostume4, ROP4_COSTUME_SWITCH } from '../domain/costume.js';
import { get2Bit4, getBit4, emptyCommonLanes4, setMissionSwitch4, setBit4, set2Bit4, ROP4_MINIMAP_GATING } from '../domain/common-record.js';
import { applyRoP4Patch } from '../domain/patches/policy.js';

/**
 * @param {any} v
 * @returns {any}
 */
const s8 = (v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);

export const ROP4_CHAR_COUNT = 9;
/** The CSV row counts GameData keeps after CSVData::LoadCsvData(4..7) (gd+0x193e keywords, gd+0x1936 endings; Unicorn-read). */
export const ROP4_CSV_KEYWORDS = 200;
export const ROP4_CSV_ENDINGS = 40;

/**
 * @param {any} st
 * @returns {any}
 */
function linkCollectGdCells(st) {
  const { gd, vmState } = st;
  /** @type {any} */
  const own = {
equip: gd.equip, eventCostume: gd.eventCostume, eventCostumeFlag: gd.eventCostumeFlag, have: gd.have, eventBits: gd.eventBits,
charSwitch: gd.charSwitch, passChar: gd.passChar,
  };
  // the in-game character banks gd+2 (op110 writer) / gd+5 (op37 writer) are the VM's `charBytes4` / `passCharBytes4` lanes
  for (const [key, vmKey] of Object.entries({
equip: 'costumeEquip4', eventCostume: 'eventCostume4', eventCostumeFlag: 'eventCostumeMode4', have: 'costumeHave4', eventBits: 'eventBytes',
charSwitch: 'charBytes4', passChar: 'passCharBytes4',
  })) {
Object.defineProperty(gd, key, { get: () => vmState()?.[vmKey] ?? own[key], set: (v) => { own[key] = v; }, enumerable: true });
  }
  // the hero cell gd[0] (SetHeroChar 0x901d8) is the VM's heroChar while a game runs
  let ownHero = gd.hero;
  Object.defineProperty(gd, 'hero', {
get: () => { const h = vmState()?.heroChar; return Number.isInteger(h) ? h & 0xff : ownHero; },
/**
 * @param {any} v
 * @returns {any}
 */
set: (v) => { ownHero = v; },
enumerable: true,
  });
}

/**
 * @returns {any}
 */
function createCollectGd() {
  return {
    hero: 0, // gd[0]
    newChars: 0, // gd[1]
    charSwitch: new Array(3).fill(0), // gd+2: in-game character switches (GetSwitchChar 0x90244)
    passChar: new Array(3).fill(0), // gd+5: GetSwitchPassChar 0x90034
    eventBits: new Array(0xa3).fill(0), // gd+0x5d: GetSwitchEvent 0x90428 (bit bank)
    charList: new Array(ROP4_CHAR_COUNT + 3).fill(0), // gd+0x1848
    profileList: new Array(10).fill(0), // gd+0x2e6 (s16 each)
    equip: new Array(36).fill(0), // gd+0x2c
    eventCostume: new Array(36).fill(0), // gd+8
    eventCostumeFlag: new Array(ROP4_CHAR_COUNT).fill(0), // gd+0x187f + c (GetCostume 0x91144)
    have: new Array(35).fill(0), // gd+0x1802: the unlocked costume bits (GetHaveCostume 0x9136c, LSB first)
    missionList: new Array(24).fill(0), // gd+0x167e: s16 mission ids listed by the last GetCountEnableMissionLevel
    saveByte4: 0, // gd+0x187e (op113; the MiniMap goal row, PostRender 0xb4468)
    timeLine: new Array(165).fill(-1), // gd+0x16b8: 33 rows x 5 columns of Set_TimeLine row ids (GetTimeLineData 0x90f70; -1 locked)
    timeSwitches: new Array(5).fill(0), // gd+0x58 + tab (GetSwitchTimeCharOn 0x901fc)
    timelineSel: { row: 0, col: 0 }, // gd+0x187d / gd+0x187c (SetTimeLineSelect 0x90f8c)
  };
}

// ---- raw bank readers (Get2BitSwitch 0x8fe70 MSB-first, GetBitSwitch 0x8fefc LSB-first) --------------------------------
/** GameData::GetSwitchCollectChar(c) 0x90260: bank gd+0x50. */
/**
 * @param {any} st
 * @param {any} c
 * @returns {any}
 */
function collectGetSwitchCollectChar(st, c) {
  const { lanes } = st;
  return s8(get2Bit4(lanes.charMirror, c));
}

/** GameData::GetSwitchChar(c) 0x90244: bank gd+2. */
/**
 * @param {any} st
 * @param {any} c
 * @returns {any}
 */
function collectGetSwitchChar(st, c) {
  const { gd } = st;
  return s8(get2Bit4(gd.charSwitch, c));
}

/** GameData::GetSwitchPassChar(c) 0x90034: bank gd+5. */
/**
 * @param {any} st
 * @param {any} c
 * @returns {any}
 */
function collectGetSwitchPassChar(st, c) {
  const { gd } = st;
  return s8(get2Bit4(gd.passChar, c));
}

/** GameData::GetSwitchProfile(id) 0x908d0: bank gd+0x2ce. */
/**
 * @param {any} st
 * @param {any} id
 * @returns {any}
 */
function collectGetSwitchProfile(st, id) {
  const { lanes } = st;
  return s8(get2Bit4(lanes.profile, id));
}

/**
 * @param {any} st
 * @param {any} id
 * @returns {any}
 */
function collectGetSwitchEvent(st, id) {
  const { gd } = st;
  return getBit4(gd.eventBits, id);
}

/**
* GameData::GetCountEnableChar(b) 0x9027c: rebuilds the character list gd+0x1848 and returns the count (s8).
 * b = 0: the pass characters (not the hero); b = 1: the collected characters (switch 1 = new -> gd[1]++, 2 = seen), from
 * the collect bank in the menu (cGVar[0xa] == 0) and from the in-game bank gd+2 inside a game.
 */
/**
 * @param {any} st
 * @param {any} b
 * @returns {any}
 */
function collectCountEnableChar(st, b) {
  const { gd, inGame, game } = st;
  gd.newChars = 0; // strb 0,[gd+1] 0x90298
  let n = 0;
  for (let i = 0; i < ROP4_CHAR_COUNT; i += 1) {
    if (!b) {
      if (i !== (gd.hero & 0xff) && game.getSwitchPassChar(i) !== 0) { gd.charList[n] = i; n = (n + 1) & 0xff; }
      continue;
    }
    const sw = inGame() ? game.getSwitchChar(i) : game.getSwitchCollectChar(i);
    if (sw === 1) { gd.newChars = (gd.newChars + 1) & 0xff; gd.charList[n] = i; n = (n + 1) & 0xff; } else if (sw === 2) { gd.charList[n] = i; n = (n + 1) & 0xff; }
  }
  return s8(n);
}

/** The list byte gd+0x1848+i (CM_SetCharIndex 0x50228). */
/**
 * @param {any} st
 * @param {any} i
 * @returns {any}
 */
function collectCharListAt(st, i) {
  const { gd } = st;
  return gd.charList[i] ?? 0;
}

/**
* GameData::GetCountEnableProfile(c) 0x908f0: the profile ids c*10 .. c*10+9 whose 2-bit switch is > 0 are listed in
 * gd+0x2e6 (s16 ids); returns the count (s8). The loop variables are signed bytes (ids stay < 0x5a for c < 9).
 */
/**
 * @param {any} st
 * @param {any} c
 * @returns {any}
 */
function collectCountEnableProfile(st, c) {
  const { gd, game } = st;
  const base = s8((c * 10) & 0xff);
  const end = s8((c * 10 + 10) & 0xff);
  let n = 0;
  if (end <= base) return 0;
  let id = base;
  for (let i = 0; end > id; i += 1) {
    const sw = game.getSwitchProfile(id);
    id = s8((id + 1) & 0xff);
    if (sw > 0) { gd.profileList[n] = i + base; n = (n + 1) & 0xff; }
  }
  return s8(n);
}

// ---- minimap (agent B: MiniMap frame) -------------------------------------------------------------------------------
/** GameData::GetMiniMapSwitch(id) 0x90f60: bit bank gd+0x16ae (LSB first, GetBitSwitch 0x8fefc). */
/**
 * @param {any} st
 * @param {any} id
 * @returns {any}
 */
function collectGetMiniMapSwitch(st, id) {
  const { lanes } = st;
  return getBit4(lanes.miniMap, id);
}

/**
* GameData::SetMiniMapSwitch(id, v) 0x92dfc: ids above 0x4a (signed compare) are dropped, the bit takes (v == 1) (SetBitSwitch
 * 0x8ff2c), then the four loops over the 33 gating rooms (0x92e28-0x92ed8) arm SetMissionSwitch(0x13, 1) 0x92ef4.
 */
/**
 * @param {any} st
 * @param {any} id
 * @param {any} v
 * @returns {any}
 */
function collectSetMiniMapSwitch(st, id, v) {
  const { lanes, log, game } = st;
  log('SetMiniMapSwitch', id, v);
  if (id > 0x4a) return;
  setBit4(lanes.miniMap, id, v);
  if (ROP4_MINIMAP_GATING.every((r) => getBit4(lanes.miniMap, r) !== 0)) game.setMissionSwitch(0x13, 1);
}

// ---- endings (agent B: ColEnd frame) --------------------------------------------------------------------------------
/** GameData::GetSwitchEnd(id) 0x90458: the 2-bit field (MSB first, Get2BitSwitch 0x8fe70) of bank gd+0x100, as a signed byte. */
/**
 * @param {any} st
 * @param {any} id
 * @returns {any}
 */
function collectGetSwitchEnd(st, id) {
  const { lanes } = st;
  return s8(get2Bit4(lanes.endings, id));
}

/**
* GameData::SetSwitchEnd(id, v) 0x92f7c: ids above 39 are dropped; the field takes v & 3 unconditionally; when every one of the
 * 40 fields is non-zero SetMissionSwitch(22, 1) follows (0x93010). (The all-clear byte gd+0x192e of id 36 is not read here.)
 */
/**
 * @param {any} st
 * @param {any} id
 * @param {any} v
 * @returns {any}
 */
function collectSetSwitchEnd(st, id, v) {
  const { lanes, log, game } = st;
  log('SetSwitchEnd', id, v);
  if (id < 0 || id > 39) return;
  set2Bit4(lanes.endings, id, v & 0xff);
  for (let i = 0; i < 40; i += 1) if (get2Bit4(lanes.endings, i) <= 0) return;
  game.setMissionSwitch(22, 1);
}

// ---- mission list (agent B: Mission frame) --------------------------------------------------------------------------
/** The s16 id at gd+0x167e + 2 * k (the list the Mission / ColEnd pages index: `ldrsh [gd, (k + 0xb3c) * 2 + 6]` 0x5153c). */
/**
 * @param {any} st
 * @param {any} k
 * @returns {any}
 */
function collectMissionListAt(st, k) {
  const { gd } = st;
  return gd.missionList[k] ?? 0;
}

/**
* GameData::GetCountEnableMissionLevel(level) 0x90f0c: level > 2 lists the 24 mission ids in order; level 0..2 calls
 * GetMissionType(0, level) 0x90e70, which lists the ids of the Set_Mission rows whose s8 group (row + 8) equals `level`
 * (`groupOf(i)` = that byte). Returns the count (s16).
 */
/**
 * @param {any} st
 * @param {any} level
 * @param {any} groupOf
 * @returns {any}
 */
function collectGetCountEnableMissionLevel(st, level, groupOf) {
  const { gd } = st;
  let n = 0;
  if (level > 2) { for (let i = 0; i < 24; i += 1) gd.missionList[i] = i; return 24; }
  for (let i = 0; i < 24; i += 1) if (s8(groupOf(i)) === level) { gd.missionList[n] = i; n += 1; }
  return n;
}

// ---- timeline (agent B: Timeline frame) -----------------------------------------------------------------------------
/** The s16 at gd+0x16b8 + 2 * slot (`ldrsh [gd, (slot + 0xb5c) * 2]` 0xcb388); a slot outside the 165 words reads 0 (adjacent GameData). */
/**
 * @param {any} st
 * @param {any} slot
 * @returns {any}
 */
function collectGetTimeLineWord(st, slot) {
  const { gd, vmState } = st;
 const g = vmState(); return g ? (g.passChar4?.[slot] ?? 0) : (gd.timeLine[slot] ?? 0); 
}

/** GameData::GetSwitchTimeCharOn(tab) 0x901fc: the byte gd+0x58+tab, 0 for a tab above 4. */
/**
 * @param {any} st
 * @param {any} tab
 * @returns {any}
 */
function collectGetSwitchTimeCharOn(st, tab) {
  const { gd, vmState } = st;
 const g = vmState(); return (tab & 0xff) <= 4 ? ((g ? g.timeSwitches4?.[tab & 0xff] : gd.timeSwitches[tab & 0xff]) ?? 0) & 0xff : 0; 
}

/** The select latch the frame reads at its sheet-open end: Timeline::UI_OnSpriteEndFrame `ldrb [gd+0x187d]` = ROW 0xcb478,
 *  `ldrb [gd+0x187c]` = COLUMN 0xcb47c, cursor = 5 * row + column 0xcb484-0xcb48c. The live VM keeps the two bytes in DGame
 *  order, timelineSel4 = [gd+0x187c, gd+0x187d] (SetTimeLineSelect 0x90f9c / 0x90f98, the save lane), so row = [1], col = [0]. */
/**
 * @param {any} st
 * @returns {any}
 */
function collectGetTimeLineSelect(st) {
  const { gd, vmState } = st;
 const g = vmState(); const sel = g ? { row: g.timelineSel4?.[1] ?? 0, col: g.timelineSel4?.[0] ?? 0 } : gd.timelineSel; return { row: sel.row & 0xff, col: sel.col & 0xff }; 
}

/** gd+0x187e as a signed byte (`ldrsb [gd, #0x187e]` 0xb4468). */
/**
 * @param {any} st
 * @returns {any}
 */
function collectGetSaveByte4(st) {
  const { gd, vmState } = st;
 const g = vmState(); return s8(g ? (g.saveByte4 ?? 0) : gd.saveByte4); 
}

/** GameData::SetBuyItem(type, n, v) 0x91388 (purchase flags; only logged: the stores are retired). */
/**
 * @param {any} st
 * @param {any} type
 * @param {any} n
 * @param {any} v
 * @returns {any}
 */
function collectSetBuyItem(st, type, n, v) {
  const { log } = st;
 log('SetBuyItem', type, n, v); 
}

/**
 * @param {any} st
 * @param {any} id
 * @param {any} v
 * @returns {any}
 */
function collectSetMissionSwitch(st, id, v) {
  const { lanes, inGame, log } = st;
 log('SetMissionSwitch', id, v); setMissionSwitch4(lanes.mission, id, v, { inGame: inGame() }); 
}

/**
 * @param {any} st
 * @param {any} id
 * @returns {any}
 */
function collectGetMissionSwitch(st, id) {
  const { lanes } = st;
  return getBit4(lanes.mission, id);
}

/**
* GameData::CheckCollectBonus 0x92b24: the four collection rewards, returned as a bit set (0x80 profiles, 0x40 keywords,
 * 0x20 endings, 0x10 missions - the last needs the first three of this call and all of missions 0..22).
 */
/**
 * @param {any} st
 * @param {any} opts
 * @returns {any}
 */
function collectCheckCollectBonus(st, opts = {}) {
  const { lanes, game } = st;
  const hadM23 = game.getMissionSwitch(0x17) !== 0;
  let r5 = 0;
  let all = true;
  for (let i = 0; i < 0x50; i += 1) if (get2Bit4(lanes.profile, i) === 0) { all = false; break; }
  if (game.getMissionSwitch(0x14) === 0 && all) { game.setMissionSwitch(0x14, 1); game.setBuyItem(1, 0, 1); r5 = 0x80; }
  all = true;
  for (let i = 0; i < ROP4_CSV_KEYWORDS; i += 1) if (get2Bit4(lanes.keyword, i) === 0) { all = false; break; }
  if (game.getMissionSwitch(0x15) === 0 && all) { game.setMissionSwitch(0x15, 1); game.setBuyItem(1, 1, 1); r5 |= 0x40; }
  all = true;
  for (let i = 0; i < ROP4_CSV_ENDINGS; i += 1) if (get2Bit4(lanes.endings, i) === 0) { all = false; break; }
  if (game.getMissionSwitch(0x16) === 0 && all) { game.setMissionSwitch(0x16, 1); r5 |= 0x20; }
  all = true;
  for (let i = 0; i < 0x17; i += 1) if (getBit4(lanes.mission, i) === 0) { all = false; break; }
  const nativeM23 = game.getMissionSwitch(0x17) === 0 && (r5 & 0x80) !== 0 && (r5 & 0x60) === 0x60 && all;
  if (nativeM23 || (!hadM23 && all && applyRoP4Patch(opts?.patchPolicy, 'ROP4-B15', 'collection.checkCollectBonusM23', { r5, hadM23 }))) {
    game.setMissionSwitch(0x17, 1);
    r5 |= 0x10;
  }
  return s8(r5);
}

// ---- costumes (GetCostume 0x9110c, GetUserCostume 0x91030, GetEventCostume 0x91010, SetUserCostume 0x91020) ------------
/**
 * @param {any} st
 * @param {any} c
 * @param {any} k
 * @returns {any}
 */
function collectGetUserCostume(st, c, k) {
  const { gd } = st;
  return s8(gd.equip[c * 4 + k] ?? 0);
}

/**
 * @param {any} st
 * @param {any} c
 * @param {any} k
 * @param {any} v
 * @returns {any}
 */
function collectSetUserCostume(st, c, k, v) {
  const { gd } = st;
 gd.equip[c * 4 + k] = v & 0xff; 
}

/**
 * @param {any} st
 * @param {any} c
 * @param {any} k
 * @returns {any}
 */
function collectGetEventCostume(st, c, k) {
  const { gd } = st;
  return s8(gd.eventCostume[c * 4 + k] ?? 0);
}

/** GameData::GetHaveCostume(c, set, part) 0x9136c: bit c * 30 + set * 6 + part of the bank gd+0x1802 (GetBitSwitch 0x8fefc). */
/**
 * @param {any} st
 * @param {any} c
 * @param {any} set
 * @param {any} part
 * @returns {any}
 */
function collectGetHaveCostume(st, c, set, part) {
  const { gd } = st;
  return getBit4(gd.have, c * 30 + set * 6 + part);
}

/**
* GameData::SetHaveCostume(c, set, part, v) 0x912c4: 1 bit (part, the value is the byte `v`); with part == 4 the five bits part 0..4 of
 * the set (r10 = 5 0x9131c, bit start `moveq r3,#0` 0x91300).
 */
/**
 * @param {any} st
 * @param {any} c
 * @param {any} set
 * @param {any} part
 * @param {any} v
 * @returns {any}
 */
function collectSetHaveCostume(st, c, set, part, v) {
  const { gd } = st;
  const n = part === 4 ? 5 : 1;
  let bit = c * 30 + set * 6 + (part === 4 ? 0 : part);
  for (let i = 0; i < n; i += 1, bit += 1) setBit4(gd.have, bit, v);
}

/**
* GameData::ChangeEventCostume(c, mode, a, b, d) 0x91040 (op24): the mode byte gd+0x187f+c, then the event triple parts 1..3 =
 * (d, b, a) (0x91084-0x910cc: r6 = d -> part 1, r10 = b -> part 2, r9 = a -> part 3); mode 1 first replaces the triple by the
 * equipped values (GetUserCostume parts 1..3, 0x910d0-0x91108). Parts outside {0, 1, 2} store the operands as they are.
 */
/**
 * @param {any} st
 * @param {any} c
 * @param {any} mode
 * @param {any} a
 * @param {any} b
 * @param {any} d
 * @returns {any}
 */
function collectChangeEventCostume(st, c, mode, a, b, d) {
  const { gd } = st;
  changeEventCostume4({ equip: gd.equip, event: gd.eventCostume, mode: gd.eventCostumeFlag }, c, mode, a, b, d);
}

/** GameData::GetCostume(b, c, k) 0x9110c (the shared reader of costume4.js; 20800 seeded native calls in the notebook-costume-game test). */
/**
 * @param {any} st
 * @param {any} b
 * @param {any} c
 * @param {any} k
 * @returns {any}
 */
function collectGetCostume(st, b, c, k) {
  const { gd, game } = st;
  return getCostume4({ equip: gd.equip, event: gd.eventCostume, mode: gd.eventCostumeFlag }, b, c, k, game.getSwitchEvent(ROP4_COSTUME_SWITCH) !== 0);
}

/** Frozen dispatch of the collection-game facade methods (state-bag first argument). */
const COLLECT_METHODS = Object.freeze({
  getSwitchCollectChar: collectGetSwitchCollectChar,
  getSwitchChar: collectGetSwitchChar,
  getSwitchPassChar: collectGetSwitchPassChar,
  getSwitchProfile: collectGetSwitchProfile,
  getSwitchEvent: collectGetSwitchEvent,
  countEnableChar: collectCountEnableChar,
  charListAt: collectCharListAt,
  countEnableProfile: collectCountEnableProfile,
  getMiniMapSwitch: collectGetMiniMapSwitch,
  setMiniMapSwitch: collectSetMiniMapSwitch,
  getSwitchEnd: collectGetSwitchEnd,
  setSwitchEnd: collectSetSwitchEnd,
  missionListAt: collectMissionListAt,
  getCountEnableMissionLevel: collectGetCountEnableMissionLevel,
  getTimeLineWord: collectGetTimeLineWord,
  getSwitchTimeCharOn: collectGetSwitchTimeCharOn,
  getTimeLineSelect: collectGetTimeLineSelect,
  getSaveByte4: collectGetSaveByte4,
  setBuyItem: collectSetBuyItem,
  setMissionSwitch: collectSetMissionSwitch,
  getMissionSwitch: collectGetMissionSwitch,
  checkCollectBonus: collectCheckCollectBonus,
  getUserCostume: collectGetUserCostume,
  setUserCostume: collectSetUserCostume,
  getEventCostume: collectGetEventCostume,
  getHaveCostume: collectGetHaveCostume,
  setHaveCostume: collectSetHaveCostume,
  changeEventCostume: collectChangeEventCostume,
  getCostume: collectGetCostume,
});

/**
 * @param {any} st
 * @returns {any}
 */
function buildCollectFacade(st) {
  /** @type {any} */
  const game = { lanes: st.lanes, gd: st.gd, inGame: st.inGame };
  st.game = game;
  for (const [name, fn] of Object.entries(COLLECT_METHODS)) {
    game[name] = (/** @type {any[]} */ ...args) => /** @type {any} */ (fn)(st, ...args);
  }
  return game;
}

/**
 * @param {any} o
 * the Common record lanes (emptyCommonLanes4 shape; mutated by the setters like the in-memory gd)
 * cGVar[0xa] (a GameFrame is alive)
 * the running pack-4 VM state (vm-rop4.js `g`): when it returns an object the in-game DGame cells the
 *   Timeline / MiniMap frames read come from it (passChar4 = gd+0x16b8 words, timeSwitches4 = gd+0x58.., timelineSel4 = the raw latch
 *   bytes [gd+0x187c (column), gd+0x187d (row)], saveByte4 = gd+0x187e) instead of the standalone `gd` cells
 */
export function createCollectGame({ lanes = emptyCommonLanes4(), inGame = () => false, log = () => {}, vm = null } = {}) {
  const vmState = () => (typeof vm === 'function' ? vm() : null);
  const gd = createCollectGd();
  const st = { lanes, gd, inGame, log, vmState, game: null };
  linkCollectGdCells(st);
  return buildCollectFacade(st);
}
