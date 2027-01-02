// @ts-check
/** Pack-4 page services shared by the phase-2 page bodies. No DOM and no network I/O.
 * Native facts: MiniGamePage::Init 0xb3e4c calls MiniGame_Initialize(5) 0xb3e88;
 * FS_SaveMiniGame 0x8de30 / FS_LoadMiniGame 0x8f16c carry a distinct 31-byte record.
 * Contact::OpenTermsURL 0x57a40 / OpenPrivacyURL 0x57a6c use the strings 0xe4ab0 / 0xe4ad8.
 * Browser policy: retain this browser's own minigame record and open the native URL as an HTTPS link.
 */
import { createMinigamePresenter } from './minigame.js';
import { createUiStrings } from './ui-text.js';
import { POPUP_CONTAINERS, POPUP_DEFS } from './big-popup.js';
import { Mem } from '../../domain/minigames/memory.js';
import { GBM_RES } from '../../application/minigames/core.js';
import { NO_RECORD } from '../../domain/minigames/synchro.js';

export const ROP4_MINI_RECORD_KEY = 'roomofprey4.save.mini';
export const ROP4_MINI_RECORD_FORMAT = 'roomofprey4-mini-v1';
export const ROP4_CONTACT_LINKS = Object.freeze({
  terms: 'https://tos.ea.com/legalapp/WEBTERMS/US/ko/PC/',
  privacy: 'https://tos.ea.com/legalapp/WEBPRIVACY/US/ko/PC/',
});
/** CSVData::LoadCsvData(i) 0x4f8bc: staged catalogue key for df(1582+i)_0. */
export const ROP4_PAGE_CATALOGS = Object.freeze([
  'items', 'recipes', 'disassembly', 'chars', 'profiles', 'keywords', 'endings',
  'missions', 'timeline', 'rooms', 'goals', 'routeSelect', 'costumes',
]);

const catalogName = (/** @type {any} */ id) => {
  const name = typeof id === 'number' ? ROP4_PAGE_CATALOGS[id] : id;
  if (!ROP4_PAGE_CATALOGS.includes(name)) throw new RangeError(`rop4 page hooks: unknown CSV ${String(id)}`);
  return name;
};
const isMiniRecord = (/** @type {any} */ r) => Array.isArray(r) && r.length === 31 && r.every((/** @type {any} */ v) => Number.isInteger(v) && v >= 0 && v <= 255);

/** FS_InitMiniGame 0x8f0e8: fresh profile rounds are 1, both times use the original no-record sentinel. */
export function createMiniGamePageData() {
  const gd = new Mem(0x2000);
  gd.w8(0x1865, 1); gd.w8(0x1866, 1);
  gd.w64(0x1868, NO_RECORD); gd.w64(0x1870, NO_RECORD);
  return gd;
}

/** Exact FS_SaveMiniGame layout: flag, opaque name12, last/best rounds, last/best uint64 LE milliseconds. */
export function miniGameRecordBytes(/** @type {any} */ gd) {
  return [gd.u8(0x1858), ...gd.b.slice(0x1859, 0x1865), gd.u8(0x1865), gd.u8(0x1866),
    ...gd.b.slice(0x1868, 0x1870), ...gd.b.slice(0x1870, 0x1878)];
}

export function installMiniGameRecord(/** @type {any} */ gd, /** @type {any} */ record) {
  if (!isMiniRecord(record)) throw new TypeError('rop4 page hooks: minigame record must be 31 u8');
  gd.w8(0x1858, record[0]); gd.copy(0x1859, record.slice(1, 13));
  gd.w8(0x1865, record[13]); gd.w8(0x1866, record[14]);
  gd.copy(0x1868, record.slice(15, 23)); gd.copy(0x1870, record.slice(23, 31));
  return gd;
}

export function readMiniGameRecord(/** @type {any} */ gd) {
  const time = (/** @type {any} */ offset) => {
    const v = gd.s64(offset);
    return v === BigInt(NO_RECORD) ? null : Number(v);
  };
  return {
    played: gd.u8(0x1858) !== 0,
    lastRound: gd.u8(0x1865), bestRound: gd.u8(0x1866),
    lastTimeMs: time(0x1868), bestTimeMs: time(0x1870),
  };
}

/**
 * Root supplies storage, the current resident GameData, the local ranking recorder and browser-link hook.
 * attach(host) shares the existing asset and text bank. ready() preloads catalogue/string metadata;
 * async loaders are for page initialization, csv()/text() are synchronous native draw-time readers.
 */
export function createPageHooks(/** @type {any} */ {
  fetchJson, root = 'assets4', font = null, now = () => performance.now(), storage = null,
  content = null, getGameData = () => null, saveMiniGame = () => {}, recordMiniGame = () => {},
  openUrl = () => {}, patchPolicy = null,
}) {
  /** @type {any} */ let host = null;
  let contentDoc = content;
  let contentPending = null;
  /** @type {any} */ let stringsDoc = null;
  let stringsPending = null;
  /** @type {any} */ let strings = null;
  const gd = createMiniGamePageData();
  try {
    const saved = JSON.parse(storage?.getItem(ROP4_MINI_RECORD_KEY) ?? 'null');
    if (saved?.format === ROP4_MINI_RECORD_FORMAT && isMiniRecord(saved.record)) installMiniGameRecord(gd, saved.record);
  } catch { /* expected: missing/corrupt satellite follows FS_LoadMiniGame default initialization */ }

  const loadContent = () => {
    if (contentDoc) return Promise.resolve(contentDoc);
    contentPending ??= fetchJson(`${root}/content.json`)
      .then((/** @type {any} */ doc) => { contentDoc = doc; return doc; })
      .catch((/** @type {any} */ err) => { contentPending = null; throw err; });
    return contentPending;
  };
  const loadStrings = () => {
    if (stringsDoc) return Promise.resolve(stringsDoc);
    stringsPending ??= fetchJson(`${root}/ui/strings.json`)
      .then((/** @type {any} */ doc) => {
        stringsDoc = doc; strings = createUiStrings(doc); return doc;
      })
      .catch((/** @type {any} */ err) => { stringsPending = null; throw err; });
    return stringsPending;
  };
  const recordSaved = (/** @type {any} */ data) => {
    const bytes = miniGameRecordBytes(data);
    let stored = false;
    if (storage) {
      try {
        storage.setItem(ROP4_MINI_RECORD_KEY, JSON.stringify({ format: ROP4_MINI_RECORD_FORMAT, savedAtMs: Date.now(), record: bytes }));
        stored = true;
      } catch { /* expected: a write failure never turns into a persisted record */ }
    }
    // GameData has no native Mem image in the port; publish its explicitly named mini satellite only.
    const resident = getGameData();
    if (resident) resident.miniGameRecord4 = bytes.slice();
    const record = readMiniGameRecord(data);
    saveMiniGame(data, record, stored);
    if (record.played) {
      /** @type {any} */ const own = { round: record.lastRound };
      if (record.lastTimeMs !== null) own.timeMs = record.lastTimeMs;
      recordMiniGame(own);
    }
    return record;
  };

  const pages = {
    /** @this {any} */ attach(/** @type {any} */ h) { host = h; return pages; },
    /** @this {any} */ async ready() { await Promise.all([loadContent(), loadStrings()]); return pages; },
    loadContent,
    /** @this {any} */ async loadCsv(/** @type {any} */ id) { return (await loadContent())[catalogName(id)] ?? []; },
    /** @this {any} */ csv(/** @type {any} */ id) { return contentDoc?.[catalogName(id)] ?? null; },
    /** @this {any} */ freeCsv() {}, // Staged immutable catalogues stay cached, like the existing asset bank.
    /** @this {any} */ async loadTextChunk(/** @type {any} */ id) {
      const doc = await loadStrings();
      if (!Number.isInteger(id) || id < 0 || id >= doc.chunks.length) throw new RangeError(`rop4 page hooks: unknown text chunk ${String(id)}`);
      const start = doc.chunks.slice(0, id).reduce((/** @type {any} */ n, /** @type {any} */ count) => n + count, 0);
      return Array.from({ length: doc.chunks[id] }, (/** @type {any} */ _, /** @type {any} */ i) => strings.get(start + i));
    },
    /** @this {any} */ freeTextChunk() {},
    /** @this {any} */ text(/** @type {any} */ id) {
      const bank = host?.strings ?? strings;
      if (!bank) throw new Error('rop4 page hooks: ready() before text()');
      return bank.get(id);
    },
    /** @this {any} */ get textChunks() { return stringsDoc?.chunks ?? null; },
    /** @this {any} */ async preloadAssets(/** @type {any} */ { containers = [], defs = [] } = {}) {
      if (!host?.images) throw new Error('rop4 page hooks: attach(host) before preloadAssets()');
      await host.images.preloadDefs(defs);
      await host.images.preloadContainers(containers);
      return host.images;
    },
    /** @this {any} */ miniGameData() { return gd; },
    /** @this {any} */ readMiniGameRecord() { return readMiniGameRecord(gd); },
    /** @this {any} */ saveMiniGameRecord() { return recordSaved(gd); },
    /** Native family 5 in page mode. Attach to the page, then call touchProc/process/render from its native lifecycle. */
    /** @this {any} */ async launchMiniGame(/** @type {any} */ { onState = () => {}, onRecord = () => {}, sound = null } = {}) {
      // An attached engine emits ops into the front-end painter. That painter must
      // own the same GBM and popup resources as the presenter's private asset bank.
      if (host?.images) await pages.preloadAssets({ containers: [`df${GBM_RES[5]}_0`, ...POPUP_CONTAINERS], defs: POPUP_DEFS });
      const presenter = await createMinigamePresenter({ fetchJson, root, font, clock: now, lcd: host?.screen ?? { w: 400, h: 240 }, patchPolicy });
      await presenter.begin({ gameIdx: 5, inGame: 0, gameData: gd, sinks: {
        sound: sound ?? ((/** @type {any[]} */ ...args) => host?.playSound(...args)),
        pageState: onState,
        save: (/** @type {any} */ data) => onRecord(recordSaved(data)),
      } });
      return presenter;
    },
    /** @this {any} */ openTerms() { return openUrl(ROP4_CONTACT_LINKS.terms, 'terms'); },
    /** @this {any} */ openPrivacy() { return openUrl(ROP4_CONTACT_LINKS.privacy, 'privacy'); },
  };
  return pages;
}
