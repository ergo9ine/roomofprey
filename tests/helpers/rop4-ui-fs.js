/** In-memory models of the FileSystem facade (`host.fs`) and the GameData accessors (`host.game`) the frames call. They
 *  replay the state of the oracle's constructed native device (tools/rop-audit/rop4-ui-frames-cpu.py `build_profile`
 *  / `game_snapshot`, carried in a scenario's `meta`) and log every mutation through `host.request`, in the oracle's
 *  entry format, so a test compares them with the native calls. */

/** The VFS state of a FRESH device, as the oracle's Unicorn VFS starts (no files). */
const hexBytes = (h) => Uint8Array.from((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));

export function freshFs() {
  return makeDevice({ cg: false, slots: [false, false, false] }).fs;
}

/**
 * @param {{ cg: boolean, slots: boolean[], cash?: boolean }} fsSpec
 * @param {object} [gameSpec] `game_snapshot` output
 * @returns {{ fs: object, game: object, csv: object, attach: (host: object) => void }}
 */
export function makeDevice(fsSpec, gameSpec = null, csvSpec = null) {
  let host = null;
  const log = (...entry) => { if (host) host.request(...entry); };
  const st = { cg: !!fsSpec.cg, slots: [...(fsSpec.slots ?? [false, false, false])], cash: !!fsSpec.cash };
  const fs = {
    isExistCGData: () => st.cg,
    loadCommonDGameData: () => {},
    isExistCashData: () => st.cash,
    loadCashData: () => {},
    isExistDGData: (slot) => !!st.slots[slot],
    loadSlotData: (slot) => hexBytes(fsSpec.dd?.[String(slot)] ?? ''),
    loadSlotKData: (slot) => hexBytes(fsSpec.kd?.[String(slot)] ?? ''),
    loadDataType(mode, slot) { log('FS_LoadDataType', mode, slot); },
    initKGameData() { log('FS_InitKGameData'); },
    initCommonDGameData() { log('FS_InitCommonDGameData'); },
    removeAllDFile() { log('FS_RemoveAllDFile'); st.slots = st.slots.map(() => false); },
    removeAllKFile() { log('FS_RemoveAllKFile'); },
    removeCommonDGameData() { log('FS_RemoveCommonDGameData'); st.cg = false; },
    state: st,
  };
  const g = gameSpec ? structuredClone(gameSpec) : null;
  const need = () => { if (!g) throw new Error('rop4 test device: this scenario carries no GameData snapshot'); return g; };
  const game = {
    countEnableKeywordType: () => need().kwCount,
    keywordId: (i) => need().kwIds[i],
    getSwitchKeyword: (id) => need().swKw[String(id)] ?? 0,
    setSwitchKeyword(id, v) { log('SetSwitchKeyword', id, v); need().swKw[String(id)] = v; },
    getSwitchEnd: (k) => need().swEnd[k],
    setSwitchEnd(k, v) { log('SetSwitchEnd', k, v); need().swEnd[k] = v; },
    countEnableMissionLevel: () => need().mlCount,
    missionId: (i) => need().mlIds[i],
    getMissionSwitch: (id) => need().mSw[String(id)] ?? 0,
    setMissionSwitch(id, v) { log('SetMissionSwitch', id, v); need().mSw[String(id)] = v; },
    getBuyItem: (type, n) => (type === 0 ? need().buy[n] ?? 0 : 0),
    insertBonusItemInInventory() { log('InsertBonusItemInInventory'); },
    countEnableChar: () => need().char1,
    countOpenKeywordType: () => need().openKw,
    storeCompletion(pct) { log('FS_SaveCommonDGameData', pct); },
    state: g,
  };
  const csv = {
    roomName: (i) => hexBytes(csvSpec?.room?.[String(i)] ?? ''),
    charName: (i) => hexBytes(csvSpec?.chr?.[String(i)] ?? ''),
  };
  return { fs, game, csv, attach(h) { host = h; } };
}
