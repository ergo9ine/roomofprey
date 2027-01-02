// @ts-check
/* GAME-PACK 3 (RoP3) local offline server answers (user decision D1,
 *  2026-10-13; documented in docs/DEVELOPMENT.md as a user-approved
 *  deviation — the original has no offline answer).
 *
 *  The original reaches its ranking boards, cash purchases, SMS consent
 *  and survey through a live server (Network_netLibCB @0x7fa98). This
 *  browser port has no such server, so — exactly like Pack 4's
 *  src/ui/rop4/offline-service.js — every server result is produced
 *  LOCALLY with success semantics and then fed through the original's
 *  own receive path (src/render/rop3/netpackets.js):
 *
 *  - Ranking (serverType 0): one entry per board: this browser's
 *    latest submission carrying played evidence (the handset is the
 *    only player the browser has). Nothing is invented: a fresh
 *    browser shows an empty board, just as the guest's zeroed record
 *    array does before any response.
 *  - Cash purchase (serverType 1): succeeds immediately with the one
 *    result MTX_Result_CB @0x7f9d4 treats as completion (0; -9 is the
 *    other), and the grant persists through the original's own save
 *    path (setCashSwitch(sel,1) -> saveType(1), see saves.js
 *    saveCashPurchase). It never grants more than that chain grants.
 *  - SMS consent (serverType 4): the accepted answer byte the native
 *    parser accepts (2; 3 is also accepted by the guest) — the 21/22
 *    state is then decided by the player's own smsAccept byte, exactly
 *    as Network_Common_onReceiveData @0x7f77c decides it.
 *  - Survey (serverType 5): the browser's current year/month as the
 *    GET_SERVER_DATE answer (a well-formed success packet: no 0x80
 *    bit, two big-endian s32 fields). The native setOpenSurvey
 *    mapping turns any date outside 2010.6-2011.9 into answer 5 —
 *    its no-open-survey value — and state 5. No survey question or
 *    answer is invented.
 *
 *  Delivery mirrors the guest's deferred callback (and Pack 4): the
 *  answer is scheduled, never applied synchronously inside `request`.
 */

import { safeBrowserStorage } from '../../../../storage/safe-storage.js';

export const ROP3_OFFLINE_NATIVE = Object.freeze({
  netLibCB: 0x7fa98,
  commonOnReceiveData: 0x7f77c,
  mtxResultCB: 0x7f9d4,
});

/* serverType -> local answer kind (Network_Connect @0x7fe1c types). */
export const ROP3_OFFLINE_POLICY = Object.freeze({
  0: Object.freeze({ kind: 'local-records', label: 'Ranking board (local records only)' }),
  1: Object.freeze({ kind: 'success', label: 'Cash purchase (immediate success)' }),
  4: Object.freeze({ kind: 'success', label: 'SMS consent (accepted)' }),
  5: Object.freeze({ kind: 'local-survey', label: 'Survey (local server date)' }),
});

export const ROP3_RANKING_STORAGE_KEY = 'rop3:offline:rankings:v1';

/**
 * @param {any} rec
 * @param {any} source
 * @returns {any}
 */
function rankRecordShape(rec, source) {
  if (!rec || typeof rec !== 'object') {
    throw new TypeError(`rop3 ranking record from ${source} must be an object`);
  }
    /**
   * @param {any} v
   * @param {any} name
   * @returns {any}
   */
  const num = (v, name) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) {
      throw new RangeError(`rop3 ranking record field "${name}" from ${source} must be a finite number >= 0`);
    }
    return Math.trunc(n);
  };
  return Object.freeze({
    rankNum: num(rec.rankNum, 'rankNum'),
    playTime: num(rec.playTime, 'playTime'),
    percent: num(rec.percent, 'percent'),
    clearCnt: num(rec.clearCnt, 'clearCnt'),
    phone: String(rec.phone ?? ''),
    timer: num(rec.timer, 'timer'),
  });
}

/** Played-only ranking store: records enter ONLY through `record()`
 *  (the host calls it for a board entry the player actually produced);
 *  reads are scoped by rankType board (0 pt / 1 rt / 2 survey). */
/**
 * @param {any} storage
 * @returns {any}
 */
export function createRoP3RankingStore(storage) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new TypeError('rop3 ranking store requires storage with getItem/setItem');
  }
  // Each board owns one local score. A failed write for one board must
  // neither hide that score behind old storage nor replace a different board.
  const pending = new Map();
  const lastRead = new Map();
    /**
   * @returns {any}
   */
  const readAll = () => {
    try {
      const raw = storage.getItem(ROP3_RANKING_STORAGE_KEY);
      if (raw == null) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };
  return {
    /** Records for one board, in the order they were played (may be []). */
        /**
     * @param {any} rankType
     */
    read(rankType) {
      const key = String(rankType | 0);
      if (pending.has(key)) return [{ ...pending.get(key) }];
      const boards = readAll();
      if (boards) {
        const rows = Object.hasOwn(boards, key) ? boards[key] : [];
        if (!Array.isArray(rows)) throw new RangeError(`rop3 ranking board "${key}" must be an array`);
        lastRead.set(key, rows.map((r) => rankRecordShape(r, 'storage')));
      }
      return (lastRead.get(key) ?? []).map((/** @type {any} */ r) => ({ ...r }));
    },
    /** Append one actually-played record; returns the board afterwards. */
        /**
     * @param {any} rankType
     * @param {any} rec
     */
    record(rankType, rec) {
      const shaped = rankRecordShape(rec, 'record()');
      const key = String(rankType | 0);
      pending.set(key, shaped);
      lastRead.set(key, [shaped]);
      const boards = readAll();
      if (boards) {
        for (const [board, row] of pending) boards[board] = [row];
        try {
          if (storage.setItem(ROP3_RANKING_STORAGE_KEY, JSON.stringify(boards)) !== false) pending.clear();
        } catch { /* expected: quota or access denial leaves played scores pending for the next submission */ }
      }
      return [{ ...shaped }];
    },
  };
}

/**
 * @param {any} year
 * @param {any} month
 * @returns {any}
 */
function surveyAnswerPacket(year, month) {
  // Common type-5 success packet: byte0 clear of 0x80, then the two
  // UM_JavaByteToInt32 fields (surveyA=year, surveyB=month) the native
  // GET_SERVER_DATE success path reads (setOpenSurvey @0x82308).
    /**
   * @param {any} v
   * @returns {any}
   */
  const be32 = (v) => [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]; // UM_JavaByteToInt32 @0x8f598
  return new Uint8Array([0, ...be32(year | 0), ...be32(month | 0)]);
}

/**
 * Create the deferred local-answer service.
 *
 * @param {any} deps storage backs the
 *   ranking store (defaults to the global localStorage when present,
 *   else an in-memory map); `defer` schedules the answer callback
 *   (defaults to a zero-delay timer, like Pack 4).
 */
export function createRoP3OfflineService({ storage, defer, now } = {}) {
  const store = storage === null ? null : createRoP3RankingStore(
    safeBrowserStorage(/** @type {any} */ (storage)) ?? memoryStorage(),
  );
  const schedule = typeof defer === 'function' ? defer : (/** @type {any} */ fn) => setTimeout(fn, 0);
  const nowDate = typeof now === 'function' ? now : () => new Date();

  return {
    rankingStore: store,

    /**
     * Ask for one server result. `payload` by serverType:
     * 0 -> { rankType }, 1 -> { selIdx }, 4 -> {}, 5 -> {}.
     * `deliver(answer)` runs on a later tick, mirroring the guest's
     * asynchronous netLibCB delivery; answer shapes:
     * 0 -> { kind:'local-records', rankType, rows } (rows may be []),
     * 1 -> { kind:'success', result:0, selIdx } (MTX completion code),
     * 4 -> { kind:'success', packet:Uint8Array([2]) },
     * 5 -> { kind:'local-survey', packet:Uint8Array(9) }.
     */
        /**
     * @param {any} serverType
     * @param {any} payload
     * @param {any} deliver
     */
    request(serverType, payload, deliver) {
      const type = serverType | 0;
      const policy = /** @type {any} */ (ROP3_OFFLINE_POLICY)[type];
      if (!policy) {
        throw new RangeError(
          `rop3 offline service has no local answer for serverType "${type}" (known: ${Object.keys(ROP3_OFFLINE_POLICY).join(', ')})`,
        );
      }
      if (typeof deliver !== 'function') throw new TypeError('rop3 offline request requires a deliver callback');
      schedule(() => {
        if (type === 0) {
          const rankType = (payload && payload.rankType) | 0;
          let rows = [];
          try {
            rows = store ? store.read(rankType) : [];
          } catch {
            rows = [];
          }
          deliver(Object.freeze({
            kind: 'local-records', rankType,
            rows: Object.freeze(rows),
          }));
        } else if (type === 1) {
          deliver(Object.freeze({ kind: 'success', result: 0, selIdx: ((payload && payload.selIdx) | 0) }));
        } else if (type === 4) {
          deliver(Object.freeze({ kind: 'success', packet: new Uint8Array([2]) }));
        } else {
          let d;
          try {
            d = nowDate();
          } catch {
            d = new Date();
          }
          deliver(Object.freeze({ kind: 'local-survey', packet: surveyAnswerPacket(d.getFullYear(), d.getMonth() + 1) }));
        }
      });
    },
  };
}

/**
 * @returns {any}
 */
function memoryStorage() {
  const map = new Map();
  return {
    getItem: (/** @type {any} */ k) => (map.has(k) ? map.get(k) : null),
    setItem: (/** @type {any} */ k, /** @type {any} */ v) => { map.set(k, String(v)); },
    removeItem: (/** @type {any} */ k) => { map.delete(k); },
  };
}
