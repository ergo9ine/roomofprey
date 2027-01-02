// @ts-check
/* Rop2 saves adapter — shared module (split from saves.js; the saves.js facade is the public entrypoint). */
import { normalizePendingBagPickups } from '../../../domain/saves.js';
import { resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';

export const NATIVE_RUN_FORMAT = 'roomofprey2-native-save-v1';

export const NATIVE_OPTION_FORMAT = 'roomofprey2-native-sob-v1';

/* ROP2-B18 (S11-R7-01): the delayed-pickup queue for a full 12-slot bag is
 *  web-only state — the native 508-byte "at" and 25-byte "ia" records have
 *  no lane for it (their byte contracts are unchanged). Patched runs carry
 *  it as ONE extra field inside the existing run envelope (no new storage
 *  key); strict-original runs never write it and never restore it, and a
 *  legacy envelope without it reads as an empty queue. Entries are
 *  validated per-entry by the codec's `normalizePendingBagPickups`, so a
 *  corrupt entry can never fabricate a delivery. Presence is gated on the
 *  B18 patch being enabled for the EFFECTIVE policy (quietly, via
 *  `isEnabled` — the VM already fires the B18 telemetry at queue/deliver
 *  time; persistence is the same patch's continuation, not a new site). */
export const PENDING_BAG_PICKUPS_FIELD = 'pendingBagPickups';

/**
 * @param {any} policy
 * @returns {boolean}
 */
export function b18Enabled(policy) {
  const p = resolveRoP2PatchPolicy(policy);
  return typeof p?.isEnabled === 'function' && p.isEnabled('ROP2-B18') === true;
}

/**
 * @param {any} raw
 * @param {any} policy
 * @returns {any[]}
 */
export function validatedPendingBagPickups(raw, policy) {
  return b18Enabled(policy) ? normalizePendingBagPickups(raw) : [];
}

/* The envelope fragment carrying a validated queue (omitted when empty, so
 *  a successful rewrite also clears any stale field from a prior envelope). */
/**
 * @param {any} raw
 * @param {any} policy
 * @returns {any}
 */
export function pendingBagPickupsField(raw, policy) {
  const queue = validatedPendingBagPickups(raw, policy);
  return queue.length > 0 ? { [PENDING_BAG_PICKUPS_FIELD]: queue } : {};
}

/* ROP2-B19 storage-read gate (quiet, like `b18Enabled`): a getItem that
 *  THREW (P2-10) is a transient refusal, never proof of absence — patched
 *  read/modify/write paths must fail closed instead of overwriting the
 *  unread record, while strict-original keeps the native load-failure arm. */
/**
 * @param {any} policy
 * @returns {boolean}
 */
export function b19Enabled(policy) {
  const p = resolveRoP2PatchPolicy(policy);
  return typeof p?.isEnabled === 'function' && p.isEnabled('ROP2-B19') === true;
}

/* `_lRankTime @0x97fa8` after GameData_extern_init: 99:59:59.000, the "no
 *  rank yet" worst-time default (Unicorn probe: the forced S=4 on the
 *  missing-"at" title writes 359999000; initSwitch never touches the
 *  lane). A live run always overwrites it (New Game zeroes it @0x42888,
 *  Continue/Restart restore the record), so only the title mirror below
 *  installs it. */
export const NATIVE_INIT_RANK_TIME_MS = 359999000;

/* `_isSndVolOnOffMode` is stored 1 unconditionally by MainFrame_Initialize
 *  @0x5c114/0x5c12c before any save can run, so the "sob"-absent branch of
 *  GameData_SaveEndSwitch (@0x416cc-0x416dc) always seeds option 0 with 1. */
export const RUNTIME_SND_ON_OFF_MODE = true;

/* The record stamps of the loader auto-save (GameData_LoadGame @0x42698 →
 *  GameData_SaveGame): initForRestart @0x420b4-0x420cc already zeroed
 *  `_curMapNum` (record+0x07), `_iMapTitleIdx` (+0x08) and `_iMiniMapIdx`
 *  (+0x09) and the map-0 load that re-stamps them runs only afterwards. */
export const LOADER_AUTOSAVE_STAMPS = Object.freeze({ mapId: 0, mapTitleIdx: 0, miniMapIdx: 0 });

export const toHex = /** @type {(bytes: any) => string} */ ((bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join(''));

/**
 * @param {string} hex
 * @returns {Uint8Array}
 */
export function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new RangeError(`rop2 saves: not a hex record (${String(hex).slice(0, 16)}…)`);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/* Install a validated queue on the live game (patched) or clear it
 *  (strict-original / legacy / corrupt input — never a fabrication). */
/**
 * @param {any} game
 * @param {any} raw
 * @param {any} policy
 * @returns {void}
 */
export function installPendingBagPickups(game, raw, policy) {
  if (game && typeof game === 'object') {
    game.pendingBagPickups = validatedPendingBagPickups(raw, policy);
  }
}
