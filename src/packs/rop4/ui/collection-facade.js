/**
 * Pack-4 device seams of the collection / notebook frames (CharMenu 4, ProfileBase 5, CollectDetail 6, Keyword 7, ColEnd 8, Mission 9, Timeline 14,
 * MiniMap 15, the costume pages): `host.fs`, `host.game`, `host.csv` and `host.services.csvRows` as the live page needs them, layered over the
 * front-end device of device.js (the Common record `lanes`, the slot / profile store).
 *
 *  - `game` = the front-end device's GameData facade overlaid with the collection readers of collect4.js (`createCollectGame`) and
 *    notebook-a4.js (`installNotebookA`: keyword / profile lists and bank writers). They read and write the SAME Common lanes the device
 *    persists (`device.lanes`; a Proxy forwards every access, so `FS_LoadCommonDGameData` / `FS_InitCommonDGameData` swapping the lane set
 *    is seen at once). The in-game banks (cGVar[0xa] != 0) have no live source in the VM yet: `useLanes()` is the seam a GameFrame host feeds
 *    them through; until then inside a game the lanes are the Common record's.
 *  - `fs` = the front-end device's FileSystem facade plus the calls the frames make: `FS_SaveCommonDGameData` (the whole Common record is
 *    rewritten: `storeCompletion` persists the lanes), `FS_SaveDataType`, `FS_LoadCostumeData` (the costume banks are GameData cells: no file).
 *  - `csvRows` = the CSV rows of csvrows4.js / csvrows4-a.js over the served content bundle.
 *
 * `attach(host)` binds the frame host (the in-game flag cGVar[0xa]); createFrontEnd calls it once the host exists.
 */
import { createCollectGame } from '../core/collection.js';
import { installNotebookA } from '../core/notebook-data.js';
import { createCsvRows, createCsvRowsA } from '../core/csv-rows.js';
import { encodeCommon4, emptyCommonLanes4, setSwitchEnd4 } from '../core/common-record.js';
import { createCostumeRows } from '../core/costume-rows.js';
import { loadRoP4Costume, loadRoP4Cash, loadRoP4CashHave, peekRoP4Slot, saveRoP4CollectionRead } from '../core/save.js';
import { applyRoP4Patch } from '../core/patches/policy.js';
import { getBuyItem4, setBuyItem4 } from '../core/bonus.js';

/**
 * @param {object} o
 * @param {{ fs: object, game: object, csv: object, lanes: object }} o.device createRoP4Device() result
 * @param {object} o.content the served content bundle (public/assets4/content.json)
 * @param {() => (object|null)} [o.resident] the resident GameData of the page: the pack-4 boot object (createRoP4Boot) whose VM session
 *   holds the Common lanes, the in-game banks, the equip / unlock / cash bytes. Native has ONE GameData the title, the game and the
 *   collection all share (the Common record loaded at GameStart::Init stays in memory when the game quits to the title); the page hands
 *   its running (or last) boot here. null until a boot exists: the collection then runs on the device's lanes.
 * @param {() => (object|null)} [o.storage] the localStorage-like store (FS_*Data files)
 * @param {() => ({ room: number, flagB?: number }|null)} [o.room] the current scene header cells while a game runs ([cGVar+4] = the
 *   s8 entry byte Map::LoadSceneInfo @0xab48c stores, [cGVar+6] = 0 except after RunEpBuyEvent @0x88f3c)
 */
export function createCollectServices({ device, content, resident = () => null, storage = () => null, room = () => null }) {
  let host = null;
  let live = null; // an explicit lane set (see useLanes), null: the resident session's lanes, else the device's Common lanes
  const inGame = () => !!host && host.cGVar.f0a !== 0;
  const log = (...entry) => host?.request(...entry);
  const session = () => resident()?.session ?? null;
  const cur = () => live ?? (session() ? liveLanes(session()) : device.lanes);
  const lanes = new Proxy({}, {
    get: (_, k) => cur()[k],
    set: (_, k, v) => { cur()[k] = v; return true; },
    has: (_, k) => k in cur(),
    ownKeys: () => Reflect.ownKeys(cur()),
    getOwnPropertyDescriptor: (_, k) => Reflect.getOwnPropertyDescriptor(cur(), k),
  });
  const csvRows = { ...createCsvRows(content), ...createCsvRowsA(content) };
  const collect = createCollectGame({ lanes, inGame, log, vm: () => session()?.game ?? { costumeHave4: device.cashHave } });
  installNotebookA(collect, { rows: csvRows, log, inGame });
  // The resident bag the menu reads (Item::HaveItem @0xa3d00 over the itemMgr [cGVar+0xb8]): FS_LoadDGameData(first slot, 1) of
  // CharMenu::CM_CheckCollectBonus replaces it with the slot's bag; null = the resident session's own bag
  let menuBag = null;
  // a running game whose lanes are the session's own cells: the mission / minimap / ending writers then go through the session so the
  // GameFrame::SetCollectPopup cards (@0x95d6c, called by SetMissionSwitch @0x92a48 when cGVar[0xa] != 0) reach `collectPopups4`
  const liveSession = () => (inGame() && live === null ? session() : null);
  const game = {
    ...device.game,
    ...collect,
    // Only detail views commit read markers. Other SetSwitch callers include
    // the GameStart delete-data loop, which must never write a profile here.
    persistCollectionRead(lane, id) {
      if (!applyRoP4Patch(host?.patchPolicy, 'ROP4-B35', 'collectDetail.read', { lane, id })) return false;
      return rd(() => saveRoP4CollectionRead(storage(), lane, id), false);
    },
    setMissionSwitch(id, v) {
      const s = liveSession();
      if (!s) return collect.setMissionSwitch(id, v);
      log('SetMissionSwitch', id, v);
      s.setMissionSwitch4(id, v);
    },
    setMiniMapSwitch(id, v) {
      const s = liveSession();
      if (!s) return collect.setMiniMapSwitch(id, v);
      log('SetMiniMapSwitch', id, v);
      s.setMiniMapSwitch4(id, v);
    },
    setSwitchEnd(id, v) {
      const s = liveSession();
      if (!s) return collect.setSwitchEnd(id, v);
      log('SetSwitchEnd', id, v);
      const out = setSwitchEnd4(s.profile.endings, s.game.missionBytes4, id, v, { inGame: true });
      for (const [kind, ident] of out.popups) s.queueCollect4(kind, ident);
    },
    /** GameData::SetBuyItem(type, n, v) @0x91388 over the resident Cash bytes (gd+0x1845..7) the Cash record saves. */
    setBuyItem(type, n, v) {
      const s = session();
      log('SetBuyItem', type, n, v);
      if (!s) return device.game.setBuyItem(type, n, v);
      const cash = s.cashBytes4();
      setBuyItem4(cash, type, n, v);
      s.installCash4(cash);
    },
    /** GetBuyItem @0x91404 uses the same resident Cash at the title and during a playing session. */
    getBuyItem(type, n) {
      const s = session();
      return s ? getBuyItem4(s.cashBytes4(), type, n) : device.game.getBuyItem(type, n);
    },
    /** GameData::CheckCollectBonus @0x92b24 over the resident session (missions 20..23 + the buy flags; the cards queue only inside a game). */
    checkCollectBonus() {
      const s = session();
      if (!s || live !== null) return collect.checkCollectBonus();
      const prev = s.inGame4;
      s.inGame4 = inGame();
      try { return s.checkCollectBonus4().bits; } finally { s.inGame4 = prev; }
    },
    /** Item::HaveItem(itemMgr, id) @0xa3d00: the bag FS_LoadDGameData loaded, else the resident session's. */
    haveItem(id) {
      const bag = !inGame() && menuBag !== null ? menuBag : (session()?.game?.itemSlots ?? []);
      return bag.includes(id);
    },
    /** GameStart::SetCompPercent @0x9a138: gd+0x192a, then the Common record is rewritten (resident lanes first). */
    storeCompletion(pct) { lanes.compPercent = pct & 0xff; fs.saveCommonDGameData(); },
  };
  // CheckCollectBonus calls the collection object's own writer, so its cold-title awards must share the same Cash cells too.
  collect.setBuyItem = game.setBuyItem;
  const rd = (fn, fallback = null) => { try { return fn(); } catch { return fallback; } };
  const fs = {
    ...device.fs,
    /** FS_LoadCashData @0x8e6c4 reloads the complete resident Cash record; a cold title uses the device's Cash cells. */
    loadCashData() {
      const b = resident();
      if (!b) return device.fs.loadCashData();
      return rd(() => b.applyStoredCash(storage()), false);
    },
    saveCashData() {
      const b = resident();
      return b ? rd(() => b.saveCash(storage()), false) : device.fs.saveCashData();
    },
    /** FS_LoadDGameData(slot, 1) @0x8d90c (CharMenu::CM_CheckCollectBonus): the slot's whole GameData incl. the item bag (the Common lanes are the
     *  Common record's own); only the bag is observable by the collection frames. */
    loadDGameData(slot) {
      const st = storage();
      const peeked = st ? rd(() => peekRoP4Slot(st, { slot })) : null;
      menuBag = peeked?.ok ? Array.from(peeked.envelope.checkpoint.itemSlots ?? []) : null;
    },
    /** FS_LoadCommonDGameData @0x8d4a4 (GameStart::Init): the stored Common record overwrites the resident lanes. */
    loadCommonDGameData() {
      device.fs.loadCommonDGameData();
      const b = resident();
      if (b) rd(() => b.applyStoredCommon(storage()));
    },
    /** FS_InitCommonDGameData @0x8ced0 (NewLoad with no slot file, Delete data): every Common lane back to zero. */
    initCommonDGameData() {
      device.fs.initCommonDGameData();
      rd(() => session()?.initRoP4Common());
    },
    removeCommonDGameData() {
      device.fs.removeCommonDGameData();
      rd(() => session()?.initRoP4Common());
    },
    /** FileSystem::FS_SaveCommonDGameData @0x8e26c: the whole Common record is rewritten from the resident lanes. */
    saveCommonDGameData() {
      const b = resident();
      if (b) { rd(() => b.saveProfile(storage())); return; }
      device.game.storeCompletion(device.lanes.compPercent);
    },
    /** FS_SaveDataType(t) @0x8f028: 1 / 2 = the Cash record (buy bytes + costume unlock bytes), 6 = the equip bank (FS_SaveCostumeData @0x8e0c0). */
    saveDataType(t) {
      const b = resident();
      if (t === 1 || t === 2) return fs.saveCashData();
      if (!b) return;
      if (t === 6) {
        // @0x8f068: FS_SaveCostumeData @0x8e0c0, then FS_SaveCommonDGameData @0x8e26c when cGVar[0xa] == 0 (not in a game)
        rd(() => b.saveCostume(storage()));
        if (!inGame()) fs.saveCommonDGameData();
      }
    },
    /** FS_LoadCostumeData @0x8d3e0 (CharMenu::Init / CostumePage Init in the menu): the stored equip bank, or zero. */
    loadCostumeData() {
      const b = resident();
      if (b) { rd(() => b.applyStoredCostume(storage())); return; }
      // no resident session yet (a cold title): the standalone banks of the collection seam take the stored record
      const st = storage();
      const eq = rd(() => (st ? loadRoP4Costume(st) : null));
      for (let i = 0; i < 36; i += 1) collect.gd.equip[i] = Array.isArray(eq) ? (eq[i] ?? 0) & 0xff : 0;
      const cash = rd(() => (st ? loadRoP4Cash(st) : null));
      const have = cash !== null ? rd(() => loadRoP4CashHave(st)) : null;
      for (let i = 0; i < 35; i += 1) collect.gd.have[i] = Array.isArray(have) ? (have[i] ?? 0) & 0xff : 0;
    },
  };
  return {
    fs, game, csv: device.csv, csvRows, content,
    /** `services.costumeRows` (the Set_Costume table the costume pages read: costume-rows4.js). */
    costumeRows: createCostumeRows(content),
    /** The Common record image of the resident lanes (the ending replay's session installs it). */
    commonRecord: () => encodeCommon4({ ...emptyCommonLanes4(), ...Object.fromEntries(Object.keys(emptyCommonLanes4()).map((k) => [k, cur()[k]])) }),
    attach(h) {
      host = h;
      // [cGVar+4] / [cGVar+6]: the current room cells of the running game (MiniMap / Keyword read them)
      for (const [key, cell] of [['f4', 'room'], ['f6', 'flagB']]) {
        Object.defineProperty(h.cGVar, key, { get: () => room()?.[cell] ?? 0, set() {}, enumerable: true, configurable: true });
      }
    },
    /** The collection game seam (collect4.js + notebook-a4.js): the in-game GameData cells (`collect.gd`: hero, in-game character bank, equip banks, ...). */
    collect: game,
    /** Inside a game the collection frames read the RUNNING game's banks (gd+0x10b keywords, gd+0x2ce profiles, gd+0x100 endings, ...): the host that
     *  pushes them over the GameFrame hands the lane set here (same shape as `emptyCommonLanes4()`), and `null` after they close. */
    useLanes(l) { live = l; },
  };
}

/**
 * The Common lanes of a running session as the `emptyCommonLanes4()` shape: every key is a live accessor onto the session's cell
 * (the VM replaces whole arrays on FS_LoadCommonDGameData / checkpoint imports, so a reader must never cache them).
 */
export function liveLanes(session) {
  const g = () => session.game;
  const lane = (get, set) => ({ get, set, enumerable: true });
  return Object.defineProperties({}, {
    compPercent: lane(() => g().compPercent4 ?? 0, (v) => { g().compPercent4 = v & 0xff; }),
    endings: lane(() => session.profile.endings, (v) => { session.profile.endings.splice(0, session.profile.endings.length, ...v); }),
    mission: lane(() => g().missionBytes4, (v) => { g().missionBytes4 = v; }),
    charMirror: lane(() => g().charMirrorBytes4, (v) => { g().charMirrorBytes4 = v; }),
    profile: lane(() => g().profileBytes4, (v) => { g().profileBytes4 = v; }),
    keyword: lane(() => g().keywordBytes4, (v) => { g().keywordBytes4 = v; }),
    miniMap: lane(() => g().miniMapBytes4, (v) => { g().miniMapBytes4 = v; }),
    counters: lane(() => g().counterBytes4, (v) => { g().counterBytes4 = v; }),
  });
}
