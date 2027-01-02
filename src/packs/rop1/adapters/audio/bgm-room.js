// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — BGM room-continuity records (same-index preserve/defer, inherited room clip).
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { releaseAudioElement, audioPatchEnabled, audioPatchFired } from './shared.js';
import { freshEnough, stopBgm } from './owner-core.js';

/**
 * @param {any} o
 * @param {any} error
 * @param {any} el
 * @param {number} id
 * @param {string} key
 * @param {number} seenNotice
 * @returns {string}
 */
export function settleBgmFailure(o, error, el, id, key, seenNotice) {
  if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id) || o.bgmKey !== key) return 'stale';
  o.bgmPendingId = 0;
  if (o.bgmSuspendedPendingId === id) o.bgmSuspendedPendingId = 0;
  if (o.bgmResumeAttempt?.id === id) o.bgmResumeAttempt = null;
  o.bgmOk = false;
  // Terminal failures release their player (decode/network AND autoplay
  // blocks: the slot is freed, and an explicit gesture retry recreates a
  // fresh player when needed). The track key is kept so background ticks
  // keep coalescing instead of spinning replacements.
  releaseAudioElement(el);
  if (o.bgmEl === el) o.bgmEl = null;
  if (o.isBlocked(error)) {
    o.bgmBlocked = true;
    if (!freshEnough(o, seenNotice)) return 'superseded-notice';
    o.say('소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.');
    return 'blocked';
  }
  // Genuine decode/network failure: surfaced distinctly, never hidden
  // behind the autoplay hint, still freshness-guarded.
  if (!freshEnough(o, seenNotice)) return 'superseded-notice';
  const detail = String(error?.message ?? error ?? '알 수 없음').slice(0, 120);
  o.say(`소리 재생에 실패했습니다: ${detail}`);
  return 'failed';
}

/** Approved ROP1-B245 (S16-03) / Approved ROP1-B246 (S16-04): the APK frees
 *  the room clip first (releaseMap 0x50bdc, MiniGame_LoadRes 0x561d8), so
 *  SM_CheckReloadBg 0x5c2e0 / the minigame tail 0x56274 keep no equal
 *  index there. The port keeps the element that carries the selected key
 *  instead: playing, play in flight, a B95 hold-pause, or a prepared
  * @param {any} o
  * @param {any} key
 *  (loaded) clip the sound manager already owns. */
export function carriesLiveBgm(o, key) {
  if (o.muted || typeof key !== 'string' || key === 'stop') return false;
  if (o.bgmKey !== key) return false;
  if (o.bgmEl) return o.bgmOk === true || o.bgmPendingId !== 0 || o.bgmHoldPosition === true;
  return o.nativePreparedBgm !== null && o.nativePreparedBgm.key === key
    && o.nativeRoomBgm?.key === key && o.nativeRoomBgm?.phase === 'loaded';
}

/** Keep the live native-room clip across a same-index releaseMap / minigame
  * @param {any} o
  * @param {any} optionsFree
 *  load (Approved ROP1-B245 / Approved ROP1-B246). Returns true when a clip was kept. */
export function preserveLiveNativeRoom(o, optionsFree) {
  const keptOptions = optionsFree === true && audioPatchEnabled(o, 'ROP1-B146');
  if (o.bgmEl && o.bgmKey && o.bgmKey !== 'stop') {
    const liveSrc = o.nativeLoadedBgmSrc ?? o.bgmEl.src ?? null;
    o.nativeLoadedBgmKey = o.bgmKey;
    o.nativeLoadedBgmSrc = liveSrc;
    o.roomTransitionArmed = false;
    o.nativeRoomBgm = {
      key: o.bgmKey,
      src: liveSrc,
      phase: o.bgmHoldPosition ? 'loaded' : 'playing',
      firstRoomProcess: false,
      ...(keptOptions ? { optionsFreed: true } : {}),
    };
    if (keptOptions) {
      audioPatchFired(o, 'ROP1-B146', 'audio:options-keep-live', { key: o.bgmKey });
    }
    return true;
  }
  if (o.nativePreparedBgm && o.nativeRoomBgm?.phase === 'loaded') {
    o.nativeRoomBgm = {
      key: o.nativeRoomBgm.key,
      src: o.nativeRoomBgm.src ?? o.nativeLoadedBgmSrc,
      phase: 'loaded',
      firstRoomProcess: false,
      ...(keptOptions ? { optionsFreed: true } : {}),
    };
    if (keptOptions) {
      audioPatchFired(o, 'ROP1-B146', 'audio:options-keep-prepared', { key: o.nativeRoomBgm.key });
    }
    return true;
  }
  return false;
}

/**
 * One rule (Approved ROP1-B58 / B75 / B245): an equal index with a live clip
 * continues; an equal index with a freed clip reloads at entry; a different
 * index reloads at entry.
 * @param {any} o
 * @param {any} key
 * @param {boolean} inherit
 * @param {boolean} preserveLive
 * @param {boolean} optionsFree
 * @returns {boolean}
 */
export function sameIndexPreserved(o, key, inherit, preserveLive, optionsFree) {
  if (!audioPatchEnabled(o, 'ROP1-B58') || !audioPatchEnabled(o, 'ROP1-B75')
    || !audioPatchEnabled(o, 'ROP1-B245')) return false;
  if (inherit || !preserveLive || !carriesLiveBgm(o, key)) return false;
  return preserveLiveNativeRoom(o, optionsFree);
}

/**
 * Native equal-index entry (SM_CheckReloadBg 0x5c2e0): releaseMap frees the
 * clip first, and an equal _iBgIdx reloads neither at entry nor on the
 * timer tails while the event-owned fade/cutscene still owns the frame.
 * The freed index is retained as `released` so the first genuine room
 * Process reserves it (reserveNativeBgm), a later owner call loads it, and
 * the following tail plays it. Approved ROP1-B245 is the only semantics
 * that keeps the live element instead; a different index (or a patched
 * freed clip, which never reaches this gate) still reloads at entry.
 * Host mute is output-only: an equal-index entry while muted still runs
 * this release/defer lifecycle, so a later unmute cannot replay through an
 * event-owned map (`selected` remains for different indexes, inherit,
 * Options free, and non-deferred records).
 * @param {any} o
 * @param {any} key
 * @param {boolean} inherit
 * @param {boolean} preserveLive
 * @param {boolean} optionsFree
 * @returns {boolean}
 */
export function sameIndexNativeDeferred(o, key, inherit, preserveLive, optionsFree) {
  if (inherit || optionsFree || !preserveLive) return false;
  if (typeof key !== 'string' || key === 'stop') return false;
  if (audioPatchEnabled(o, 'ROP1-B245')) return false;
  const previousKey = o.nativeRoomBgm?.key ?? o.nativeLoadedBgmKey;
  return previousKey === key;
}

/**
 * S16-01: an actual Options free (res_freeBGMSound 0x5c62c) releases the clip
 * but keeps _iBgIdx, so the selected room key/source survive it.
 * @param {any} o
 * @param {any} key
 * @param {boolean} inherit
 * @param {boolean} optionsFree
 * @param {boolean} [deferSameIndex]
 * @returns {boolean}
 */
export function inheritedRoomRecord(o, key, inherit, optionsFree, deferSameIndex = false) {
  const inheritSelection = inherit || optionsFree;
  const inheritedKey = inheritSelection ? (o.nativeRoomBgm?.key ?? o.nativeLoadedBgmKey) : key;
  const reload = key !== null;
  // Retained clip source: an inherited selection (minigame / Options free)
  // keeps the freed room clip's source, and a deferred strict equal-index
  // entry keeps it too so the later reserve/load tail can reload it. A
  // fresh entry selection resolves its source at dispatch instead. In
  // both retained cases the retained key is the inherited key (for a
  // deferred entry !inheritSelection, so inheritedKey === key).
  let inheritedSrc = null;
  if (inheritSelection || deferSameIndex) {
    inheritedSrc = o.nativeRoomBgm?.src
      ?? (o.nativeLoadedBgmKey === inheritedKey ? o.nativeLoadedBgmSrc : null);
  }
  // Only a fresh selection with a destination key dispatches at entry
  // (`selected`); inherited, key-less, and deferred equal-index records
  // stay `released` until their genuine room Process.
  let phase = 'released';
  if (!deferSameIndex && !inheritSelection && reload) phase = 'selected';
  const optionsFreed = audioPatchEnabled(o, 'ROP1-B146') && optionsFree;
  stopBgm(o);
  o.nativeRoomBgm = {
    key: inheritedKey,
    src: inheritedSrc,
    phase, firstRoomProcess: !inherit,
    // Approved ROP1-B146 (S16-01): OptionMenu_OnMsgOpen 0x5a930 freed the
    // clip; keep the Options silence distinguishable from a plain
    // no-BGM release until CheckAndPlayBGM 0x5c9f0 reloads the track.
    ...(optionsFreed ? { optionsFreed: true } : {}),
  };
  if (optionsFreed) audioPatchFired(o, 'ROP1-B146', 'audio:options-release-marker', { key: inheritedKey });
  return reload;
}

/** Legacy room transitions arm a restart, including the same key.
 *  Pack1 releases immediately, but reload/play follow distinct native
  * @param {any} o
  * @param {any} [options]
 *  owner calls. Ordinary same-live-clip requests still coalesce. */
export function markRoomTransition(o, options = {}) {
  if (options.nativePack1 !== true) {
    o.roomTransitionArmed = true;
    return true;
  }
  const key = options.key ?? null;
  const inherit = options.inherit === true;
  const preserveLive = options.preserveLive === true;
  const optionsFree = options.optionsFree === true;
  // Approved ROP1-B110 (S16-04, round 9): MiniGame_LoadRes 0x561d8 frees room BGM and CheckAndPlayBGM 0x5c9f0 restarts it from 0:00 for IDs 0/2; preserve a live room clip.
  if (audioPatchEnabled(o, 'ROP1-B110') && inherit && preserveLive && !o.muted
    && preserveLiveNativeRoom(o, optionsFree)) {
    audioPatchFired(o, 'ROP1-B110', 'audio:preserve-inherited-room', { key });
    return false;
  }
  // releaseMap -> SM_ReleaseBgSnd always frees the old clip. C0 then
  // reloads only when SM_CheckReloadBg sees a different _iBgIdx.
  // Approved ROP1-B58 / Approved ROP1-B75 (corrected by Approved ROP1-B245): one rule — an
  // equal index with a live clip continues, an equal index with a freed
  // clip reloads at entry, and a different index reloads at entry.
  // Approved ROP1-B245 (S16-03): the destination selects the live clip
  // (SM_CheckReloadBg 0x5c2e0 returns 0), so releaseMap's free is undone
  // by keeping the element and its playhead instead of restarting 0:00.
  if (sameIndexPreserved(o, key, inherit, preserveLive, optionsFree)) {
    audioPatchFired(o, 'ROP1-B245', 'audio:preserve-live-room', { key });
    audioPatchFired(o, 'ROP1-B58', 'audio:same-index-continuity', { key });
    audioPatchFired(o, 'ROP1-B75', 'audio:same-index-playhead', { key });
    return false;
  }
  // Without Approved ROP1-B245 the native equal-index rule applies: the
  // record still releases the clip (stopBgm inside inheritedRoomRecord),
  // but the reload waits for the first genuine room Process instead of
  // dispatching at entry. The reload is still pending, so the entry
  // caller is told true; its nativeMapLoad dispatch is held by the room
  // guard until the reserve/load/play tail.
  const deferSameIndex = sameIndexNativeDeferred(o, key, inherit, preserveLive, optionsFree);
  return inheritedRoomRecord(o, key, inherit, optionsFree, deferSameIndex);
}

/**
 * @param {any} o
 * @returns {void}
 */
export function markNativeRoomReturn(o) {
  if (o.nativeRoomBgm) o.nativeRoomBgm.firstRoomProcess = true;
}

/**
 * @param {any} o
 * @param {string} key
 * @param {any} src
 * @returns {void}
 */
export function rememberNativeBgm(o, key, src) {
  o.nativeLoadedBgmKey = key;
  o.nativeLoadedBgmSrc = src;
}

/**
 * @param {any} o
 * @returns {boolean}
 */
export function reserveNativeBgm(o) {
  // PlayBgmSound 0x5c710..0x5c748 records index/loop even with no clip.
  // Room firstDraw and MiniGame_LoadRes use the same sound-manager state.
  const key = o.nativeRoomBgm?.key ?? o.nativeLoadedBgmKey;
  if (o.muted || !o.nativeRoomBgm || key === null) return false;
  if (o.nativeRoomBgm.phase !== 'released') return false;
  o.nativeRoomBgm.key = key;
  if (o.nativeLoadedBgmKey === key && o.nativeLoadedBgmSrc) {
    o.nativeRoomBgm.src = o.nativeLoadedBgmSrc;
  }
  o.nativeRoomBgm.phase = 'requested';
  return true;
}
