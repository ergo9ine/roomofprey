// @ts-check
/**
 * Pack 4 local reply policy (`ROP4-D01`, docs/rop4-original-bug-fixes.md).
 * NATIVE facts describe the APK guest, never a server promise. PORT_POLICY is
 * the user's 2026-10-13 host deviation: v6 sends no reply offline (BS-008).
 * Only the native result adapters grant/persist purchases.
 * Controlled declaratively by `src/packs/rop4/domain/patches/policy.js`.
 */
import { getActiveRoP4PatchPolicy } from '../../domain/patches/policy.js';

export const ROP4_NETWORK_NATIVE = Object.freeze({
  connect: 0xb8448, mtxResult: 0xb8698, nativeResultMTX: 0xdfc80,
  buyComp: 0xb7fd0, setBuyComp: 0xb7e60, setSwitchBuyComp: 0x917cc,
  successRedeem: 0xb7a34, episodePatchResult: 0x4bec4,
  saveEpisodeVersion: 0x8df3c, error: 0xb8468, checkConnTime: 0xb8ea8,
  mtxGate: 'pending && (error === -9 || result === 0)',
  setters: Object.freeze({ serverType: 0xb4a50, smsAccept: 0xb4a60, myData: 0xb4a70, miniData: 0xb4ab4,
    cashItem: 0xb4ac0, redeemCode: 0xb4ac8, myPhoneNum: 0xb7958 }),
});

const row = (/** @type {any} */ name, /** @type {any} */ entry, /** @type {any} */ address, /** @type {any} */ gate, /** @type {any} */ policy) => Object.freeze({
  name, native: Object.freeze({ entry, address, gate }), policy,
});

/** Raw Network_Connect argument, before kind 2 remaps to internal server 3. */
export const ROP4_OFFLINE_POLICY = Object.freeze({
  0: row('total-ranking', 'Network_Rank_onReceiveData', 0xb8e20, 'first byte === 0x53', 'local-records'),
  1: row('minigame-ranking', 'Network_MiniRank_onReceiveData', 0xb8d80, 'first byte === 0x53', 'local-records'),
  2: row('purchase', 'MTX_Result_CB', 0xb8698, ROP4_NETWORK_NATIVE.mtxGate, 'success'),
  4: row('title-acceptance', 'Network_Common_onReceiveData', 0xb86dc, 'first byte === 2 || first byte === 3', 'success'),
  5: row('episode-version', 'Patch_Result', 0xb5d40, '50 latest; 0 completion; 51 space error', 'already-latest'),
  6: row('coupon', 'Network_Common_onReceiveData', 0xb86dc, '-37 invalid; 28 success dispatches reward short', 'invalid-code'),
  20: row('title-common', 'Network_Common_onReceiveData', 0xb86dc, 'no success gate; connects 21', 'success'),
  21: row('common-followup', 'Network_Common_onReceiveData', 0xb86dc, '(first byte & 0x80) === 0', 'success'),
});

export function rop4RequestPolicy(/** @type {any} */ kind) {
  const policy = Number.isInteger(kind) ? (/** @type {any} */ (ROP4_OFFLINE_POLICY))[kind] : null;
  if (!policy) throw new RangeError(`rop4 offline service: unknown Network_Connect kind ${String(kind)}`);
  return policy;
}

/** Local rankings contain only records actually recorded in this browser. */
export function createRoP4RankingStore(/** @type {any} */ storage = null) {
  const key = 'rop4:offline:rankings:v1';
  /** @type {any} */ let memory = { total: [], mini: [] };
  let writeFailed = false;
  const boardOf = (/** @type {any} */ board) => {
    if (board !== 'total' && board !== 'mini') throw new RangeError(`rop4 local ranking: unknown board ${board}`);
    return board;
  };
  const readAll = () => {
    if (!storage) return memory;
    let saved;
    try {
      saved = storage.getItem(key);
    } catch {
      return memory;
    }
    if (saved === null || saved === undefined) {
      if (!writeFailed) memory = { total: [], mini: [] };
      return memory;
    }
    memory = { total: [], mini: [] };
    try {
      const parsed = JSON.parse(saved);
      if (parsed?.version === 1 && Array.isArray(parsed.total) && Array.isArray(parsed.mini)) memory = parsed;
    } catch { /* expected: corrupt local records do not create scores */ }
    return memory;
  };
  const copy = (/** @type {any} */ r) => JSON.parse(JSON.stringify(r));
  return Object.freeze({
    /** @this {any} */ read(/** @type {any} */ board) { return copy(readAll()[boardOf(board)]); },
    /** @this {any} */ record(/** @type {any} */ board, /** @type {any} */ record) {
      boardOf(board);
      const fields = board === 'mini' ? ['round', 'timeMs'] : ['completion', 'playTimeMs', 'endings', 'allClear'];
      if (!record || !fields.some((/** @type {any} */ f) => Number.isFinite(record[f])) || fields.some((/** @type {any} */ f) => record[f] !== undefined && (!Number.isFinite(record[f]) || record[f] < 0))) {
        throw new TypeError(`rop4 local ranking: invalid ${board} record`);
      }
      const value = Object.fromEntries(fields.filter((/** @type {any} */ f) => record[f] !== undefined).map((/** @type {any} */ f) => [f, record[f]]));
      if (typeof record.name === 'string') value.name = record.name;
      const data = readAll();
      if (!data[board].some((/** @type {any} */ r) => JSON.stringify(r) === JSON.stringify(value))) data[board].push(value);
      memory = { version: 1, total: data.total, mini: data.mini };
      if (storage) {
        try {
          storage.setItem(key, JSON.stringify(memory));
          writeFailed = false;
        } catch {
          writeFailed = true;
        }
      }
      return copy(value);
    },
  });
}

/** Pure answer functions: no cash mutation and no page methods. */
export const ROP4_OFFLINE_ANSWERS = Object.freeze({
  0: (/** @type {any} */ _payload, /** @type {any} */ { records }) => ({ rows: records.read('total'), board: 'total', header: 0x53, result: 0 }),
  1: (/** @type {any} */ _payload, /** @type {any} */ { records }) => ({ rows: records.read('mini'), board: 'mini', header: 0x53, result: 0 }),
  2: (/** @type {any} */ payload) => ({ item: payload.cashItem, result: 0, error: 0 }),
  4: () => ({ header: 2, result: 0 }),
  5: (/** @type {any} */ payload) => ({ episode: payload.episode ?? payload.patch ?? 0, status: 50, message: null, alreadyLatest: true }),
  6: () => ({ status: -37, reward: null }),
  20: () => ({ result: 0 }),
  21: () => ({ header: 0, result: 0, text: '' }),
});

export function answerRoP4Request(/** @type {any} */ kind, /** @type {any} */ payload = {}, /** @type {any} */ { records = createRoP4RankingStore(), policy = null } = {}) {
  const rule = rop4RequestPolicy(kind);
  const active = policy ?? getActiveRoP4PatchPolicy();
  if (!active.isEnabled('ROP4-D01')) return null;
  active.patchFired({ id: 'ROP4-D01', site: 'offline-service.answer', detail: { kind, name: rule.name } });
  return { kind, entry: rule.native.entry, ...(/** @type {any} */ (ROP4_OFFLINE_ANSWERS))[kind](payload, { records }) };
}

/** Every delivery runs after the request stack on a later event-loop tick. */
export function createRoP4OfflineService(/** @type {any} */ { storage = null, defer = (/** @type {any} */ fn) => setTimeout(fn, 0), policy = null } = {}) {
  const records = createRoP4RankingStore(storage);
  const resolvePolicy = () => policy ?? getActiveRoP4PatchPolicy();
  const versionKey = (/** @type {any} */ episode) => {
    if (episode !== 1 && episode !== 2) throw new RangeError(`rop4 episode version: unknown episode ${episode}`);
    return `roomofprey4.save.episode-version.${episode}`;
  };
  const versions = Object.freeze({
    /** @this {any} */ read(/** @type {any} */ episode) {
      const key = versionKey(episode);
      try {
        const saved = JSON.parse(storage?.getItem(key) ?? 'null');
        return saved?.format === 'roomofprey4-episode-version-v1' && Array.isArray(saved.record) && saved.record.length === 36
          && saved.record.every((/** @type {any} */ v) => Number.isInteger(v) && v >= 0 && v <= 255) ? [...saved.record] : null;
      } catch { return null; }
    },
    /** @this {any} */ save(/** @type {any} */ episode, /** @type {any} */ record) {
      const key = versionKey(episode);
      const bytes = Array.from(record ?? []);
      if (bytes.length !== 36 || !bytes.every((/** @type {any} */ v) => Number.isInteger(v) && v >= 0 && v <= 255)) throw new TypeError('rop4 episode version: expected 36 u8');
      if (!storage) return false;
      try {
        storage.setItem(key, JSON.stringify({ format: 'roomofprey4-episode-version-v1', record: bytes }));
        return true;
      } catch {
        return false;
      }
    },
  });
  return Object.freeze({
    records, versions, // Latest replies never write a downloaded version record.
    answer: (/** @type {any} */ kind, /** @type {any} */ payload = {}) => answerRoP4Request(kind, payload, { records, policy: resolvePolicy() }),
    /** @this {any} */ request(/** @type {any} */ kind, /** @type {any} */ payload = {}, /** @type {any} */ deliver = () => {}) {
      rop4RequestPolicy(kind); // unknown requests fail by name at the request boundary
      const active = resolvePolicy();
      if (!active.isEnabled('ROP4-D01')) return Promise.resolve(null); // strict-original: v6 sends no reply offline
      const snapshot = JSON.parse(JSON.stringify(payload));
      return new Promise((/** @type {any} */ resolve, /** @type {any} */ reject) => {
        defer(() => {
          try {
            let answer;
            try {
              answer = answerRoP4Request(kind, snapshot, { records, policy: active });
            } catch {
              const rule = rop4RequestPolicy(kind);
              answer = kind === 0 || kind === 1
                ? { kind, entry: rule.native.entry, rows: [], board: kind === 0 ? 'total' : 'mini', header: 0x53, result: 0 }
                : { kind, entry: rule.native.entry, result: -1 };
            }
            if (answer !== null) deliver(answer);
            resolve(answer);
          } catch (error) { reject(error); }
        });
      });
    },
  });
}
