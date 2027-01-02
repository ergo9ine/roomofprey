// @ts-check
/**
 * Pack-1 title checkpoint preview (pure) and deletion-notice host key decisions.
 */

import {
  rop1FirePatch,
  rop1PatchEnabled,
} from '../state.js';
import {
  isEditingTarget,
  isNativeActivatableTarget,
  isNativeDeleteNoticeKey,
} from '../../presentation/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../../presentation/ui/native-phone-keys.js';
import {
  RUN_SLOT,
  migrateLegacyRunSlots,
  peekSave,
  slotKey,
} from '../../application/saves.js';
import {
  TITLE_PACK_ID,
  titlePolicyContext,
} from './shared.js';

// ---------------------------------------------------------------------------
// Checkpoint preview (pure helpers + standalone exports)
// ---------------------------------------------------------------------------

/** Pack 1 checkpoint playtime, short enough to clear the route star.
 *
 * Approved ROP1-B50 (S15-06) / ROP1-B78 (S19-V01): NewGameSub_Render
 * 0x59b38..0x59b88 draws an empty white _chTime buffer, right-anchored at
 * x=174 (HF_DrawTextAnchorH2 anchor 2, 0x59b70). The route star at 0x59d00
 * inks columns 116..119. HF_GetWidth2's 1+7*glyphs width leaves at most 7
 * ASCII glyphs (left edge 124). Under 10 hours the hour is unpadded (H:MM:SS).
 * From 10 hours the seconds are dropped (H…:MM). At 10000 hours the hour count
 * alone still fits; longer counts keep their first 7 digits.
 * @param {number} ms
 * @returns {string}
 */
export function formatPlaytime(ms) {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h < 10) return `${h}:${mm}:${ss}`;
  if (h < 10000) return `${h}:${mm}`;
  const hours = String(h);
  return hours.length <= 7 ? hours : hours.slice(0, 7);
}

/**
 * Map_drawMapTitle(1, x, y, 0) selects name (+0x10), not save-title
 * floor+name; the floor is the separately loaded p/RMFL image. Mirrors the
 * `src/app.js` `mapTitleText` room-banner-false form until the maps lane
 * exposes it through `c.api`.
 * @param {any} mapsById
 * @param {any} mapId
 * @returns {string | null}
 */
function titleMapTitleText(mapsById, mapId) {
  const map = mapId === null || mapId === undefined ? null : mapsById?.get?.(mapId);
  if (!map) return null;
  return `${map.floor} ${map.name}`;
}

/**
 * @param {any} options
 * @param {any} envelope
 * @returns {string}
 */
function resolveTitleMapTitle(options, envelope) {
  let mapTitle = null;
  if (typeof envelope.mapTitle === 'string' && envelope.mapTitle.length > 0) mapTitle = envelope.mapTitle;
  else {
    try {
      mapTitle = titleMapTitleText(options?.maps, envelope?.checkpoint?.mapId);
    } catch {
      /* expected: an unmapped checkpoint id keeps the fallback label */
      mapTitle = null;
    }
  }
  if (!mapTitle) mapTitle = `맵 ${String(envelope?.checkpoint?.mapId ?? '?')}`;
  return mapTitle;
}

/**
 * @param {any} policyHost
 * @returns {boolean}
 */
function titlePlaytimePreviewEnabled(policyHost) {
  return rop1PatchEnabled(policyHost, 'ROP1-B50') && rop1PatchEnabled(policyHost, 'ROP1-B78');
}

/**
 * @param {any} policyHost
 * @param {number} savedRoute
 * @param {any} requestedLiveRoute
 * @returns {number}
 */
function titlePreviewRoute(policyHost, savedRoute, requestedLiveRoute) {
  // Approved ROP1-B54 (S15-R4-01): The APK reads the live route byte; the port freezes the checkpoint's saved route.
  if (rop1PatchEnabled(policyHost, 'ROP1-B54')) {
    rop1FirePatch(policyHost, 'ROP1-B54', 'title-front:checkpoint-route', { route: savedRoute });
    return savedRoute;
  }
  return requestedLiveRoute === 1 ? 1 : 0;
}

/**
 * Native single-checkpoint choice: exactly one `xk` record exists
 * (GameData_SaveGame 0x3be64 sole caller QuitMenu_ProcessSave 0x5b8d4),
 * so this reads the canonical slot only (no newest-by-savedAt). Legacy
 * multi-slot records adopt once into the canonical slot (newest valid
 * wins) before the read. The exact preview, slot AND serialized bytes
 * freeze until confirm; storage changes revalidate at confirm
 * byte-for-byte, so a same-timestamp payload rewrite still mismatches.
 *
 * Options: `fingerprint`, `maps` (live maps table), `packId`, `liveRoute`
 * and `policy`/`policyHost` (standalone PatchPolicy seam).
 * @param {any} storage
 * @param {any} [options]
 * @returns {any}
 */
export function chooseTitleCheckpoint(storage, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const fp = opts.fingerprint;
  const packId = Number.isInteger(opts.packId) ? opts.packId : TITLE_PACK_ID;
  const policyHost = opts.policyHost ?? titlePolicyContext(opts.policy ?? null);
  try {
    migrateLegacyRunSlots(storage, { fingerprint: fp });
  } catch {
    /* expected: adoption is best-effort; the canonical read below still decides */
  }
  const slot = RUN_SLOT;
  let raw = null;
  let peeked = null;
  try {
    raw = storage.getItem(slotKey(slot));
    if (raw === null || raw === undefined) return null;
    peeked = peekSave(storage, slot, { fingerprint: fp });
  } catch {
    return null;
  }
  if (!peeked || !peeked.envelope) return null;
  const envelope = peeked.envelope;
  const route = envelope?.checkpoint?.route;
  if (route !== 0 && route !== 1) return null;
  // GameData_LoadGame 0x3be08..0x3be14 restores signed playtime unchanged.
  if (!Number.isFinite(envelope.playtimeMs)
    || (envelope.playtimeMs < 0 && packId !== 1)) return null;
  const mapTitle = resolveTitleMapTitle(opts, envelope);
  // Approved ROP1-B50 (S15-06) / ROP1-B78 (S19-V01): The APK draws the zeroed _chTime buffer; the port formats saved time, shortened so the run starts at x>=123 (Packs 2-6 keep their blank preview).
  const playtimeEnabled = packId === 1 && titlePlaytimePreviewEnabled(policyHost);
  if (playtimeEnabled) {
    rop1FirePatch(policyHost, 'ROP1-B50', 'title-front:preview-playtime', { savedMs: envelope.playtimeMs }, true);
    rop1FirePatch(policyHost, 'ROP1-B78', 'title-front:preview-playtime', { playtime: formatPlaytime(envelope.playtimeMs) }, true);
  }
  const playtime = playtimeEnabled ? formatPlaytime(envelope.playtimeMs) : '';
  // Approved ROP1-B54 (S15-R4-01): The APK reads the live route byte; the port freezes the checkpoint's saved route.
  const preview = { mapTitle, playtime, route: titlePreviewRoute(policyHost, route, opts.liveRoute) };
  const savedAt = String(envelope.savedAt ?? '');
  return Object.freeze({ slot, savedAt, raw, preview: Object.freeze({ ...preview }) });
}

// ---------------------------------------------------------------------------
// Deletion-notice host decisions (pure standalone exports)
// ---------------------------------------------------------------------------

/**
 * Deletion-notice host key decision (BODY/canvas-focus gate). Pack 1 opts
 * into every key the Android host forwards to the guest; other packs
 * retain their existing key set. MainActivity.dispatchKeyEvent
 * (code_off 0x3d574) queues only keys whose toWipiKey (0x3d634) is
 * nonzero, so a browser key with no phone equivalent never reaches
 * NewGameSub_KeyPressed 0x59fac (its first call,
 * NewGameSub_keyPressDelete 0x596fc, consumes without looking at the
 * key). Callers enforce editing/modifier/composition/repeat and native
 * activation guards.
 * @param {string} view
 * @param {any} event
 * @param {boolean} [pack1DeleteNoticeAnyKey]
 * @returns {'ack' | null}
 */
export function deleteNoticeHostKeyAction(view, event, pack1DeleteNoticeAnyKey = false) {
  if (view !== 'delete-notice') return null;
  if (pack1DeleteNoticeAnyKey === true) {
    if (!isPhoneKeyEvent(event)) return null;
  } else if (!isNativeDeleteNoticeKey(event)) return null;
  return 'ack';
}

/**
 * Guarded BODY/canvas-focus route for the active title deletion notice
 * (Stage2 residual gate). Eligible mapped and unmapped keys route here
 * before normal title/game key dispatch. Preserves the mapped path's guards:
 * editable/composition/modifier/
 * defaultPrevented/browser-shortcut events stay untouched, focused
 * Enter/Space keeps single native activation, and repeats never
 * re-fire (the ack intent itself is consume-before-publish, so one
 * acknowledgement installs exactly one staged run). Pure decision;
 * the adapter performs the single `dispatchTitleKey('ok')`.
 * @param {any} event
 * @param {string} view
 * @param {boolean} [pack1DeleteNoticeAnyKey]
 * @returns {'ack' | null}
 */
export function deleteNoticeBodyKeyRoute(event, view, pack1DeleteNoticeAnyKey = false) {
  if (view !== 'delete-notice') return null;
  if (deleteNoticeHostKeyAction(view, event, pack1DeleteNoticeAnyKey) !== 'ack') return null;
  if (!event || typeof event !== 'object') return null;
  if (event.defaultPrevented) return null;
  if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) return null;
  if (event.isComposing) return null;
  if ((event.key === 'Enter' || event.key === ' ') && isNativeActivatableTarget(event.target)) return null;
  if (isEditingTarget(event.target)) return null;
  if (event.repeat) return null;
  return 'ack';
}
