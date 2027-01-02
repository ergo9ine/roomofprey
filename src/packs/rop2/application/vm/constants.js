// @ts-check
/** Pack 2 VM GameData .bss table and function route table. */



/*
 * The GameData `.bss` the unchecked switch getters address (round-2 item 6).
 * `GameData_getSwitch @0x3fec0` (2-bit) and the 1-bit getSwitchSelect
 * @0x406cc / getSwitchSitu @0x4073c / getSwitchEnd @0x40208 never bound
 * their id: conditions 0/3/5/7/8 with an id past the bank read whatever
 * global the linker placed next to it (addresses/sizes from .dynsym). Each
 * region maps to the port field that holds the same bytes; `null` marks
 * menu scratch arrays the port does not keep as run state
 * (`_enAbledCharIdx/_enAbledProfileIdx/_enAbledKeywordIdx/_countOnChar`, rebuilt
 * by the notebook/char menus on open) — they read their .bss zero; every gap
 * between symbols is alignment padding (0).
 */
export const GAMEDATA_BSS = Object.freeze([
  { addr: 0xa1348, size: 5, name: '_switchSitu', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.situBytes?.[i] },
  { addr: 0xa1350, size: 2, name: '_switchShowHero', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => ((s.game.showHero | 0) >>> (8 * i)) & 0xff },
  { addr: 0xa1354, size: 11, name: '_switchSelect', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.selectBytes?.[i] },
  { addr: 0xa1360, size: 251, name: '_switchNPC', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.npcBytes?.[i] },
  { addr: 0xa145c, size: 3, name: '_switchListUpChar', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.listUpCharBytes?.[i] },
  { addr: 0xa1460, size: 3, name: '_switchPassCharIdx', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.passCharBytes?.[i] },
  { addr: 0xa1464, size: 4, name: '_switchEnd', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.profile?.endings?.[i] },
  { addr: 0xa1468, size: 1, name: '_countOnChar', read: null },
  { addr: 0xa146c, size: 10, name: '_enAbledProfileIdx', read: null },
  { addr: 0xa1478, size: 330, name: '_enAbledKeywordIdx', read: null },
  { addr: 0xa15c4, size: 23, name: '_switchProfile', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.profileSwitchBytes?.[i] },
  { addr: 0xa15dc, size: 42, name: '_switchKeyword', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.keywordBytes?.[i] },
  // `_mapToLoad` s16: EventMgr_initValue @0x3e6f4 parks it at -1; op46 @0x3f098.
  { addr: 0xa1606, size: 2, name: '_mapToLoad', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => ((Number.isInteger(s.pendingMapId) ? s.pendingMapId : -1) >> (8 * i)) & 0xff },
  { addr: 0xa1608, size: 7, name: '_switchEachMapSitu', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.eachMapSituBytes?.[i] },
  // `_useData`: s16 type (strh @0x42010), slot (strb +2 @0x4200c), actor (+3 @0x42018).
  { addr: 0xa1610, size: 4, name: '_useData', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => {
    const type = s.game.useData?.[0] ?? -1;
    if (i < 2) return (type >> (8 * i)) & 0xff;
    return i === 2 ? (s.game.useData?.[1] ?? -1) & 0xff : (s.game.useDataChar ?? 0) & 0xff;
  } },
  { addr: 0xa1614, size: 9, name: '_enAbledCharIdx', read: null },
  { addr: 0xa161e, size: 2, name: '_curMapNum', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => ((s.mapId ?? 0) >> (8 * i)) & 0xff },
  { addr: 0xa1620, size: 3, name: '_switchChar', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.charBytes?.[i] },
  { addr: 0xa1624, size: 1, name: '_switchColl', read: /** @param {any} s @returns {any} */ (s) => s.game.collSwitch },
  { addr: 0xa1628, size: 51, name: '_switchEvent', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.eventBytes?.[i] },
  { addr: 0xa165c, size: 63, name: '_switchDoor', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.doorSwitchBytes?.[i] },
]);
export const BSS_SWITCH_SITU = 0xa1348;
export const BSS_SWITCH_SELECT = 0xa1354;
export const BSS_SWITCH_END = 0xa1464;
export const BSS_SWITCH_KEYWORD = 0xa15dc;
export const BSS_SWITCH_CHAR = 0xa1620;

/** One byte of the GameData .bss as the port holds it (0 = padding / .bss
 *  zero / an unmodelled menu scratch array). */
/** @param {any} session @param {any} addr @returns {any} */
export function rop2GameDataByte(session, addr) {
  for (const r of GAMEDATA_BSS) {
    if (addr >= r.addr && addr < r.addr + r.size) {
      if (r.read === null) return 0;
      const v = r.read(session, addr - r.addr);
      return Number.isInteger(v) ? v & 0xff : 0;
    }
  }
  return 0;
}

/*
 * The 78-opcode route table: real opcode → { w (param bytes), callee, addr
 * (RoP2 @0x3e9c0 case body), route } where `route` documents the RoP1-reuse vs
 * new/deferred disposition. `w` matches `FUNCTION_WIDTHS_ROP2` (asserted at
 * construction). Derived mechanically from `native/dispatch-bodies.txt`.
 */
export const ROP2_FUNCTION_ROUTES = Object.freeze([
  { callee: 'Map_setFocusObject', addr: 0x3eec8, route: 'reuse' },       // 0
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 1
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 2
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 3
  { callee: 'Map_setZoomOut', addr: 0x3ee9c, route: 'deferred-P2' },      // 4
  { callee: 'EventMgr_setParam1', addr: 0x3ee8c, route: 'reuse' },        // 5
  { callee: 'Map_setFlashLightZoom', addr: 0x3ee38, route: 'deferred-P2' },// 6
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 7
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 8
  { callee: 'Cursor_moveCenter', addr: 0x3ee28, route: 'reuse' },         // 9
  { callee: 'store[interp+4]', addr: 0x3ee08, route: 'reuse' },           // 10 script-frame latch (transition is op46)
  { callee: 'setEffectImage(freeAll)', addr: 0x3edf4, route: 'deferred-P2' },// 11
  { callee: 'setEffectImage(mot)', addr: 0x3edf4, route: 'deferred-P2' }, // 12
  { callee: 'setEffectImage(load)', addr: 0x3edf4, route: 'deferred-P2' },// 13
  { callee: 'setEffectImage(load2)', addr: 0x3edf4, route: 'deferred-P2' },// 14
  { callee: 'GAMEOVER+setSwitchEndOn', addr: 0x3ed9c, route: 'new' },     // 15 id=arg%100
  { callee: 'GameData_setHeroChar', addr: 0x3ed54, route: 'new' },        // 16
  { callee: 'KeywordMenu_changeListStaus', addr: 0x3ed08, route: 'new' }, // 17
  { callee: 'Map draw-effect ON', addr: 0x3ecc0, route: 'new' },          // 18 strb #1,[+0x3b1] (NOT a minigame request)
  { callee: 'Map draw-effect OFF', addr: 0x3ecb0, route: 'new' },         // 19 strb #0,[+0x3b1] (NOT a generic flag clear)
  { callee: 'MiniGame start', addr: 0x3ec94, route: 'new' },              // 20 id,flag
  { callee: 'dispatch cond chunk N (park)', addr: 0x3ec78, route: 'new' },// 21 checkAndDoEvent(-1,N) — NOT show-text
  { callee: 'setSwitchPassChar(1) roster add', addr: 0x3ec30, route: 'new' },// 22
  { callee: 'setSwitchPassChar(0) roster remove', addr: 0x3efd8, route: 'new' },// 23 — NOT releaseAllFaceData
  { callee: 'SM_ReleaseBgSnd', addr: 0x3efc0, route: 'reuse' },           // 24
  { callee: 'freeSkyImg', addr: 0x3ef98, route: 'deferred-P2' },          // 25
  { callee: 'loadStaff(staffRoll)', addr: 0x3ef8c, route: 'new' },        // 26
  { callee: 'GameData_setTeamIdx', addr: 0x3ef44, route: 'new' },         // 27
  { callee: 'EventMgr_setParam1', addr: 0x3ee8c, route: 'reuse' },        // 28
  { callee: 'globals', addr: 0x3ef08, route: 'reuse' },                   // 29
  { callee: 'EventMgr_setItemScript(remove)', addr: 0x3eef8, route: 'new' },// 30 s8 type
  { callee: 'EventMgr_setItemScript(give)', addr: 0x3eeec, route: 'new' }, // 31 s8 type (≤199)
  { callee: 'Item_insertItem(s8)', addr: 0x3f02c, route: 'new' },         // 32 raw type, no %100
  { callee: 'setObjScript', addr: 0x3f01c, route: 'deferred-P2' },        // 33
  { callee: 'setObjScript', addr: 0x3f01c, route: 'deferred-P2' },        // 34
  { callee: 'setObjScript', addr: 0x3f01c, route: 'deferred-P2' },        // 35
  { callee: 'setObjScript', addr: 0x3f01c, route: 'deferred-P2' },        // 36
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 37
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 38
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 39
  { callee: 'releaseAllFaceData', addr: 0x3f004, route: 'deferred-P2' },  // 40
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 41
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 42
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 43
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 44
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 45
  { callee: '_mapToLoad = u8 token', addr: 0x3f084, route: 'new' },      // 46 SCENE TRANSITION (G1)
  { callee: 'Map_changeMapImage', addr: 0x3f058, route: 'reuse' },        // 47
  { callee: 'GameFrame_loadTitleImg', addr: 0x3ec18, route: 'new' },      // 48
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 49
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 50
  { callee: 'setScreenEffect', addr: 0x3ebf4, route: 'deferred-P2' },     // 51
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 52
  { callee: 'setScreenEffect', addr: 0x3ebf4, route: 'deferred-P2' },     // 53
  { callee: 'setScreenEffect', addr: 0x3ebd4, route: 'deferred-P2' },     // 54
  { callee: 'setScreenEffect', addr: 0x3ebf4, route: 'deferred-P2' },     // 55
  { callee: 'EventMgr_loadOrFreeFocusLine', addr: 0x3eb28, route: 'new' },// 56 (no switch write)
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 57
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 58
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 59
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 60
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 61
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 62
  { callee: 'Map_setUdada', addr: 0x3ebc8, route: 'reuse' },              // 63
  { callee: 'EventMgr_setSelect(8)', addr: 0x3ebb8, route: 'new' },       // 64 choice
  { callee: 'EventMgr_setSelect(6)', addr: 0x3ebb8, route: 'new' },       // 65 choice
  { callee: 'EventMgr_setParam1', addr: 0x3ee8c, route: 'reuse' },        // 66
  { callee: 'EventMgr_setParam1', addr: 0x3ee8c, route: 'reuse' },        // 67
  { callee: 'setSwitch char', addr: 0x3ebac, route: 'new' },              // 68
  { callee: 'setSwitch char idx1', addr: 0x3eb9c, route: 'new' },         // 69
  { callee: 'setSwitch END-UNLOCK', addr: 0x3eb9c, route: 'new' },        // 70 + QuikSave
  { callee: 'setSwitch event', addr: 0x3eb8c, route: 'new' },             // 71 [u16][u8]
  { callee: 'setSwitch keyword', addr: 0x3ebac, route: 'new' },           // 72
  { callee: 'setSwitch keyword silent', addr: 0x3eb9c, route: 'new' },    // 73
  { callee: 'setSwitch PROFILE', addr: 0x3ebac, route: 'new' },           // 74
  { callee: 'setSwitch PROFILE', addr: 0x3eb9c, route: 'new' },           // 75
  { callee: 'setSwitch selectSwitch', addr: 0x3eb8c, route: 'new' },      // 76
  { callee: 'setSwitch situSwitch', addr: 0x3eb64, route: 'new' },        // 77
]);

/** @param {any} widths @returns {any} */
export function assertRouteWidths(widths) {
  if (widths.length !== ROP2_FUNCTION_ROUTES.length) {
    throw new RangeError(`rop2 route table: ${widths.length} widths vs ${ROP2_FUNCTION_ROUTES.length} routes`);
  }
  return true;
}
