/**
 * Pack 4 local reply policy. NATIVE facts describe the APK guest, never a server
 * promise. PORT_POLICY is the user's 2026-10-13 host deviation: v6 sends no reply
 * offline (BS-008). Only the native result adapters grant/persist purchases.
 * See scratch/p4-online/network-inventory.md for every caller and result gate.
 */

export const ROP4_NETWORK_NATIVE = Object.freeze({
  connect: 0xb8448, mtxResult: 0xb8698, nativeResultMTX: 0xdfc80,
  buyComp: 0xb7fd0, setBuyComp: 0xb7e60, setSwitchBuyComp: 0x917cc,
  successRedeem: 0xb7a34, episodePatchResult: 0x4bec4,
  saveEpisodeVersion: 0x8df3c, error: 0xb8468, checkConnTime: 0xb8ea8,
  mtxGate: 'pending && (error === -9 || result === 0)',
  setters: Object.freeze({ serverType: 0xb4a50, smsAccept: 0xb4a60, myData: 0xb4a70, miniData: 0xb4ab4,
    cashItem: 0xb4ac0, redeemCode: 0xb4ac8, myPhoneNum: 0xb7958 }),
});

const row = (name, entry, address, gate, policy) => Object.freeze({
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

export function rop4RequestPolicy(kind) {
  const policy = Number.isInteger(kind) ? ROP4_OFFLINE_POLICY[kind] : null;
  if (!policy) throw new RangeError(`rop4 offline service: unknown Network_Connect kind ${String(kind)}`);
  return policy;
}

/** Local rankings contain only records actually recorded in this browser. */
export function createRoP4RankingStore(storage = null) {
  const key = 'rop4:offline:rankings:v1';
  let memory = { total: [], mini: [] };
  const boardOf = board => {
    if (board !== 'total' && board !== 'mini') throw new RangeError(`rop4 local ranking: unknown board ${board}`);
    return board;
  };
  const readAll = () => {
    if (!storage) return memory;
    const saved = storage?.getItem(key);
    memory = { total: [], mini: [] };
    if (saved !== null && saved !== undefined) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.version === 1 && Array.isArray(parsed.total) && Array.isArray(parsed.mini)) memory = parsed;
      } catch { /* corrupt local records do not create scores */ }
    }
    return memory;
  };
  const copy = r => JSON.parse(JSON.stringify(r));
  return Object.freeze({
    read(board) { return copy(readAll()[boardOf(board)]); },
    record(board, record) {
      boardOf(board);
      const fields = board === 'mini' ? ['round', 'timeMs'] : ['completion', 'playTimeMs', 'endings', 'allClear'];
      if (!record || !fields.some(f => Number.isFinite(record[f])) || fields.some(f => record[f] !== undefined && (!Number.isFinite(record[f]) || record[f] < 0))) {
        throw new TypeError(`rop4 local ranking: invalid ${board} record`);
      }
      const value = Object.fromEntries(fields.filter(f => record[f] !== undefined).map(f => [f, record[f]]));
      if (typeof record.name === 'string') value.name = record.name;
      const data = readAll();
      if (!data[board].some(r => JSON.stringify(r) === JSON.stringify(value))) data[board].push(value);
      memory = { version: 1, total: data.total, mini: data.mini };
      storage?.setItem(key, JSON.stringify(memory));
      return copy(value);
    },
  });
}

/** Pure answer functions: no cash mutation and no page methods. */
export const ROP4_OFFLINE_ANSWERS = Object.freeze({
  0: (_payload, { records }) => ({ rows: records.read('total'), board: 'total', header: 0x53, result: 0 }),
  1: (_payload, { records }) => ({ rows: records.read('mini'), board: 'mini', header: 0x53, result: 0 }),
  2: payload => ({ item: payload.cashItem, result: 0, error: 0 }),
  4: () => ({ header: 2, result: 0 }),
  5: payload => ({ episode: payload.episode ?? payload.patch ?? 0, status: 50, message: null, alreadyLatest: true }),
  6: () => ({ status: -37, reward: null }),
  20: () => ({ result: 0 }),
  21: () => ({ header: 0, result: 0, text: '' }),
});

export function answerRoP4Request(kind, payload = {}, { records = createRoP4RankingStore() } = {}) {
  const policy = rop4RequestPolicy(kind);
  return { kind, entry: policy.native.entry, ...ROP4_OFFLINE_ANSWERS[kind](payload, { records }) };
}

/** Every delivery runs after the request stack on a later event-loop tick. */
export function createRoP4OfflineService({ storage = null, defer = fn => setTimeout(fn, 0) } = {}) {
  const records = createRoP4RankingStore(storage);
  const versionKey = episode => {
    if (episode !== 1 && episode !== 2) throw new RangeError(`rop4 episode version: unknown episode ${episode}`);
    return `roomofprey4.save.episode-version.${episode}`;
  };
  const versions = Object.freeze({
    read(episode) {
      const key = versionKey(episode);
      try {
        const saved = JSON.parse(storage?.getItem(key) ?? 'null');
        return saved?.format === 'roomofprey4-episode-version-v1' && Array.isArray(saved.record) && saved.record.length === 36
          && saved.record.every(v => Number.isInteger(v) && v >= 0 && v <= 255) ? [...saved.record] : null;
      } catch { return null; }
    },
    save(episode, record) {
      const key = versionKey(episode);
      const bytes = Array.from(record ?? []);
      if (bytes.length !== 36 || !bytes.every(v => Number.isInteger(v) && v >= 0 && v <= 255)) throw new TypeError('rop4 episode version: expected 36 u8');
      if (!storage) return false;
      storage.setItem(key, JSON.stringify({ format: 'roomofprey4-episode-version-v1', record: bytes }));
      return true;
    },
  });
  return Object.freeze({
    records, versions, // Latest replies never write a downloaded version record.
    answer: (kind, payload = {}) => answerRoP4Request(kind, payload, { records }),
    request(kind, payload = {}, deliver = () => {}) {
      rop4RequestPolicy(kind); // unknown requests fail by name at the request boundary
      const snapshot = JSON.parse(JSON.stringify(payload));
      return new Promise((resolve, reject) => {
        defer(() => {
          try {
            const answer = answerRoP4Request(kind, snapshot, { records });
            deliver(answer);
            resolve(answer);
          } catch (error) { reject(error); }
        });
      });
    },
  });
}
