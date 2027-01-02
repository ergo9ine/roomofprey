// @ts-check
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
import { createCollectGame } from '../../application/collection.js';
import { installNotebookA } from '../../domain/notebook-data.js';
import { createCsvRows, createCsvRowsA } from '../../domain/csv-rows.js';
import { encodeCommon4, emptyCommonLanes4, setSwitchEnd4 } from '../../domain/common-record.js';
import { createCostumeRows } from '../../domain/costume-rows.js';
import { loadRoP4Costume, loadRoP4Cash, loadRoP4CashHave, peekRoP4Slot, saveRoP4CollectionRead } from '../../application/save.js';
import { applyRoP4Patch } from '../../domain/patches/policy.js';
import { getBuyItem4, setBuyItem4 } from '../../domain/bonus.js';

function collectInGame(/** @type {any} */ S) {
  return !!S.host && S.host.cGVar.f0a !== 0;
}

function collectSession(/** @type {any} */ S) {
  return S.resident()?.session ?? null;
}

function collectCur(/** @type {any} */ S) {
  return S.live ?? (collectSession(S) ? liveLanes(collectSession(S)) : S.device.lanes);
}

function collectLiveSession(/** @type {any} */ S) {
  // a running game whose lanes are the session's own cells: the mission / minimap / ending writers then go through the session so the
  // GameFrame::SetCollectPopup cards (@0x95d6c, called by SetMissionSwitch @0x92a48 when cGVar[0xa] != 0) reach `collectPopups4`
  return collectInGame(S) && S.live === null ? collectSession(S) : null;
}

function collectRd(/** @type {any} */ fn, /** @type {any} */ fallback = null) {
  try { return fn(); } catch { return fallback; }
}

function collectionLog(/** @type {any} */ S, /** @type {any[]} */ ...entry) {
  S.host?.request(...entry);
}

function createCollectGameFacade(/** @type {any} */ S) {
  const collect = S.collect;
  const device = S.device;
  return {
    ...device.game,
    ...collect,
    // Only detail views commit read markers. Other SetSwitch callers include
    // the GameStart delete-data loop, which must never write a profile here.
    /** @this {any} */ persistCollectionRead(/** @type {any} */ lane, /** @type {any} */ id) {
      if (!applyRoP4Patch(S.host?.patchPolicy, 'ROP4-B35', 'collectDetail.read', { lane, id })) return false;
      return collectRd(() => saveRoP4CollectionRead(S.storage(), lane, id), false);
    },
    /** @this {any} */ setMissionSwitch(/** @type {any} */ id, /** @type {any} */ v) {
      const s = collectLiveSession(S);
      if (!s) return collect.setMissionSwitch(id, v);
      collectionLog(S, 'SetMissionSwitch', id, v);
      s.setMissionSwitch4(id, v);
    },
    /** @this {any} */ setMiniMapSwitch(/** @type {any} */ id, /** @type {any} */ v) {
      const s = collectLiveSession(S);
      if (!s) return collect.setMiniMapSwitch(id, v);
      collectionLog(S, 'SetMiniMapSwitch', id, v);
      s.setMiniMapSwitch4(id, v);
    },
    /** @this {any} */ setSwitchEnd(/** @type {any} */ id, /** @type {any} */ v) {
      const s = collectLiveSession(S);
      if (!s) return collect.setSwitchEnd(id, v);
      collectionLog(S, 'SetSwitchEnd', id, v);
      const out = setSwitchEnd4(s.profile.endings, s.game.missionBytes4, id, v, { inGame: true });
      for (const [kind, ident] of out.popups) s.queueCollect4(kind, ident);
    },
    /** GameData::SetBuyItem(type, n, v) 0x91388 over the resident Cash bytes (gd+0x1845..7) the Cash record saves. */
    /** @this {any} */ setBuyItem(/** @type {any} */ type, /** @type {any} */ n, /** @type {any} */ v) {
      const s = collectSession(S);
      collectionLog(S, 'SetBuyItem', type, n, v);
      if (!s) return device.game.setBuyItem(type, n, v);
      const cash = s.cashBytes4();
      setBuyItem4(cash, type, n, v);
      s.installCash4(cash);
    },
    /** GetBuyItem 0x91404 uses the same resident Cash at the title and during a playing session. */
    /** @this {any} */ getBuyItem(/** @type {any} */ type, /** @type {any} */ n) {
      const s = collectSession(S);
      return s ? getBuyItem4(s.cashBytes4(), type, n) : device.game.getBuyItem(type, n);
    },
    /** GameData::CheckCollectBonus 0x92b24 over the resident session (missions 20..23 + the buy flags; the cards queue only inside a game). */
    /** @this {any} */ checkCollectBonus() {
      const s = collectSession(S);
      if (!s || S.live !== null) return collect.checkCollectBonus();
      const prev = s.inGame4;
      s.inGame4 = collectInGame(S);
      try { return s.checkCollectBonus4().bits; } finally { s.inGame4 = prev; }
    },
    /** Item::HaveItem(itemMgr, id) 0xa3d00: the bag FS_LoadDGameData loaded, else the resident session's. */
    /** @this {any} */ haveItem(/** @type {any} */ id) {
      const bag = !collectInGame(S) && S.menuBag !== null ? S.menuBag : (collectSession(S)?.game?.itemSlots ?? []);
      return bag.includes(id);
    },
    /** GameStart::SetCompPercent 0x9a138: gd+0x192a, then the Common record is rewritten (resident lanes first). */
    /** @this {any} */ storeCompletion(/** @type {any} */ pct) { S.lanes.compPercent = pct & 0xff; S.fs.saveCommonDGameData(); },
  };
}

function createCollectFs(/** @type {any} */ S) {
  const device = S.device;
  const collect = S.collect;
  return {
    ...device.fs,
    /** FS_LoadCashData 0x8e6c4 reloads the complete resident Cash record; a cold title uses the device's Cash cells. */
    /** @this {any} */ loadCashData() {
      const b = S.resident();
      if (!b) return device.fs.loadCashData();
      return collectRd(() => b.applyStoredCash(S.storage()), false);
    },
    /** @this {any} */ saveCashData() {
      const b = S.resident();
      return b ? collectRd(() => b.saveCash(S.storage()), false) : device.fs.saveCashData();
    },
    /** FS_LoadDGameData(slot, 1) 0x8d90c (CharMenu::CM_CheckCollectBonus): the slot's whole GameData incl. the item bag (the Common lanes are the
     *  Common record's own); only the bag is observable by the collection frames. */
    /** @this {any} */ loadDGameData(/** @type {any} */ slot) {
      const st = S.storage();
      const peeked = st ? collectRd(() => peekRoP4Slot(st, { slot })) : null;
      S.menuBag = peeked?.ok ? Array.from(peeked.envelope.checkpoint.itemSlots ?? []) : null;
    },
    /** FS_LoadCommonDGameData 0x8d4a4 (GameStart::Init): the stored Common record overwrites the resident lanes. */
    /** @this {any} */ loadCommonDGameData() {
      device.fs.loadCommonDGameData();
      const b = S.resident();
      if (b) collectRd(() => b.applyStoredCommon(S.storage()));
    },
    /** FS_InitCommonDGameData 0x8ced0 (NewLoad with no slot file, Delete data): every Common lane back to zero. */
    /** @this {any} */ initCommonDGameData() {
      device.fs.initCommonDGameData();
      collectRd(() => collectSession(S)?.initRoP4Common());
    },
    /** @this {any} */ removeCommonDGameData() {
      device.fs.removeCommonDGameData();
      collectRd(() => collectSession(S)?.initRoP4Common());
    },
    /** FileSystem::FS_SaveCommonDGameData 0x8e26c: the whole Common record is rewritten from the resident lanes. */
    /** @this {any} */ saveCommonDGameData() {
      const b = S.resident();
      if (b) { collectRd(() => b.saveProfile(S.storage())); return; }
      device.game.storeCompletion(device.lanes.compPercent);
    },
    /** FS_SaveDataType(t) 0x8f028: 1 / 2 = the Cash record (buy bytes + costume unlock bytes), 6 = the equip bank (FS_SaveCostumeData 0x8e0c0). */
    /** @this {any} */ saveDataType(/** @type {any} */ t) {
      const b = S.resident();
      if (t === 1 || t === 2) return S.fs.saveCashData();
      if (!b) return;
      if (t === 6) {
        // @0x8f068: FS_SaveCostumeData @0x8e0c0, then FS_SaveCommonDGameData @0x8e26c when cGVar[0xa] == 0 (not in a game)
        collectRd(() => b.saveCostume(S.storage()));
        if (!collectInGame(S)) S.fs.saveCommonDGameData();
      }
    },
    /** FS_LoadCostumeData 0x8d3e0 (CharMenu::Init / CostumePage Init in the menu): the stored equip bank, or zero. */
    /** @this {any} */ loadCostumeData() {
      const b = S.resident();
      if (b) { collectRd(() => b.applyStoredCostume(S.storage())); return; }
      // no resident session yet (a cold title): the standalone banks of the collection seam take the stored record
      const st = S.storage();
      const eq = collectRd(() => (st ? loadRoP4Costume(st) : null));
      for (let i = 0; i < 36; i += 1) collect.gd.equip[i] = Array.isArray(eq) ? (eq[i] ?? 0) & 0xff : 0;
      const cash = collectRd(() => (st ? loadRoP4Cash(st) : null));
      const have = cash !== null ? collectRd(() => loadRoP4CashHave(st)) : null;
      for (let i = 0; i < 35; i += 1) collect.gd.have[i] = Array.isArray(have) ? (have[i] ?? 0) & 0xff : 0;
    },
  };
}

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
 *   s8 entry byte Map::LoadSceneInfo 0xab48c stores, [cGVar+6] = 0 except after RunEpBuyEvent 0x88f3c)
 */
export function createCollectServices(/** @type {any} */ { device, content, resident = () => null, storage = () => null, room = () => null }) {
  /** @type {any} */ const S = {
    device, content, resident, storage, room,
    host: null,
    live: null, // an explicit lane set (see useLanes), null: the resident session's lanes, else the device's Common lanes
    // The resident bag the menu reads (Item::HaveItem @0xa3d00 over the itemMgr [cGVar+0xb8]): FS_LoadDGameData(first slot, 1) of
    // CharMenu::CM_CheckCollectBonus replaces it with the slot's bag; null = the resident session's own bag
    menuBag: null,
    lanes: null, collect: null, game: null, fs: null,
  };
  S.lanes = new Proxy({}, {
    get: (/** @type {any} */ _, /** @type {any} */ k) => collectCur(S)[k],
    set: (/** @type {any} */ _, /** @type {any} */ k, /** @type {any} */ v) => { collectCur(S)[k] = v; return true; },
    has: (/** @type {any} */ _, /** @type {any} */ k) => k in collectCur(S),
    ownKeys: () => Reflect.ownKeys(collectCur(S)),
    getOwnPropertyDescriptor: (/** @type {any} */ _, /** @type {any} */ k) => Reflect.getOwnPropertyDescriptor(collectCur(S), k),
  });
  const csvRows = { ...createCsvRows(content), ...createCsvRowsA(content) };
  S.collect = createCollectGame({ lanes: S.lanes, inGame: () => collectInGame(S), log: (/** @type {any[]} */ ...entry) => collectionLog(S, ...entry), vm: () => collectSession(S)?.game ?? { costumeHave4: device.cashHave } });
  installNotebookA(S.collect, { rows: csvRows, log: (/** @type {any[]} */ ...entry) => collectionLog(S, ...entry), inGame: () => collectInGame(S) });
  S.game = createCollectGameFacade(S);
  // CheckCollectBonus calls the collection object's own writer, so its cold-title awards must share the same Cash cells too.
  S.collect.setBuyItem = S.game.setBuyItem;
  S.fs = createCollectFs(S);
  return {
    fs: S.fs, game: S.game, csv: device.csv, csvRows, content,
    /** `services.costumeRows` (the Set_Costume table the costume pages read: costume-rows4.js). */
    costumeRows: createCostumeRows(content),
    /** The Common record image of the resident lanes (the ending replay's session installs it). */
    commonRecord: () => encodeCommon4({ ...emptyCommonLanes4(), ...Object.fromEntries(Object.keys(emptyCommonLanes4()).map((/** @type {any} */ k) => [k, collectCur(S)[k]])) }),
    /** @this {any} */ attach(/** @type {any} */ h) {
      S.host = h;
      // [cGVar+4] / [cGVar+6]: the current room cells of the running game (MiniMap / Keyword read them)
      for (const [key, cell] of [['f4', 'room'], ['f6', 'flagB']]) {
        Object.defineProperty(h.cGVar, key, { get: () => room()?.[cell] ?? 0, /** @this {any} */ set() {}, enumerable: true, configurable: true });
      }
    },
    /** The collection game seam (collect4.js + notebook-a4.js): the in-game GameData cells (`collect.gd`: hero, in-game character bank, equip banks, ...). */
    collect: S.game,
    /** Inside a game the collection frames read the RUNNING game's banks (gd+0x10b keywords, gd+0x2ce profiles, gd+0x100 endings, ...): the host that
     *  pushes them over the GameFrame hands the lane set here (same shape as `emptyCommonLanes4()`), and `null` after they close. */
    /** @this {any} */ useLanes(/** @type {any} */ l) { S.live = l; },
  };
}

/**
 * The Common lanes of a running session as the `emptyCommonLanes4()` shape: every key is a live accessor onto the session's cell
 * (the VM replaces whole arrays on FS_LoadCommonDGameData / checkpoint imports, so a reader must never cache them).
 */
export function liveLanes(/** @type {any} */ session) {
  const g = () => session.game;
  const lane = (/** @type {any} */ get, /** @type {any} */ set) => ({ get, set, enumerable: true });
  return Object.defineProperties({}, {
    compPercent: lane(() => g().compPercent4 ?? 0, (/** @type {any} */ v) => { g().compPercent4 = v & 0xff; }),
    endings: lane(() => session.profile.endings, (/** @type {any} */ v) => { session.profile.endings.splice(0, session.profile.endings.length, ...v); }),
    mission: lane(() => g().missionBytes4, (/** @type {any} */ v) => { g().missionBytes4 = v; }),
    charMirror: lane(() => g().charMirrorBytes4, (/** @type {any} */ v) => { g().charMirrorBytes4 = v; }),
    profile: lane(() => g().profileBytes4, (/** @type {any} */ v) => { g().profileBytes4 = v; }),
    keyword: lane(() => g().keywordBytes4, (/** @type {any} */ v) => { g().keywordBytes4 = v; }),
    miniMap: lane(() => g().miniMapBytes4, (/** @type {any} */ v) => { g().miniMapBytes4 = v; }),
    counters: lane(() => g().counterBytes4, (/** @type {any} */ v) => { g().counterBytes4 = v; }),
  });
}
