// @ts-check
/**
 * Pack-1 (`검은방`) host audio lane.
 *
 * Wave 4 Option A Stage 4B-1 extraction of the bounded audio owner and the
 * host audio decisions that used to live in `src/app.js` (L870-2069,
 * L8579-8994, L10225-10252, L18957-19128):
 * - `createAudioOwner`: one current BGM, coalesced same-track pending
 *   requests, intent-identity settlement, independent SFX ownership
 *   (legacy keyed handles, or Pack-1 preloaded samples plus eight streams),
 *   released stopped/replaced/ended/failed players, real media-element
 *   error handlers, exactly one failure settlement per attempt, freshness-
 *   guarded failure notices, gesture retry after a genuine autoplay block,
 *   and the native synchronous-clip preparation seam.
 * - Host seams: `ensureTrack`, `serviceNativeMapBgm`, `playEffectSound`,
 *   `preloadNativeEffectSounds`, `preloadNativeTitleBgm`,
 *   `desiredTrackKey`, `syncTitleDestinationMusic`, `nativeMapBgmKey`,
 *   `unlockAudio`, `installFirstGestureHooks`, `queueNativeBgmPrepare`,
 *   `releaseNativeInputHold`.
 *
 * Every audio `ROP1-B*` patch assigned to this lane is gated through the
 * Pack-1 `PatchPolicy` at extraction time:
 * - B23 (double volume scaling), B51 (SFX option gate), B58/B75/B245
 *   (same-index room continuity), B59 (selected track while BGM is off),
 *   B60 (volume on every stream), B94/B109 (live BG08 on title dismissal),
 *   B95 (hide hold/resume), B96 (live clip across Options),
 *   B110 (inherited room clip on minigame entry), B146 (Options keep),
 *   B159 (release every replaced clip), B246 (minigame live clip).
 * `'patched'` (default) reproduces `src/app.js` exactly; under
 * `'strict-original'` the native ARM32 behavior runs instead and zero
 * `patchFired` events are emitted.
 *
 * Standalone factories (`createAudioOwner`, `createAudioGuard`,
 * `trackKeyFor`, `titleTrackKeyForView`, `isAutoplayBlockError`,
 * `releaseAudioElement`, `mediaErrorOf`) never require a mounted host; the
 * optional `policy`/`c` seam resolves `getActivePatchPolicy()` when omitted.
 */

import { getActiveGamePack } from '../../../game/active-pack.js';
import { bgmAudio } from '../../../resources/assets.js';
import {
  ActiveLaneRegistry,
  NATIVE_EFFECT_HANDLES,
  SFX_GATED_BY_SFX_OPTION,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
} from './state.js';

/** SoundPool's documented simultaneous-stream limit (`AudioBridge`). */
const NATIVE_SFX_STREAMS = 8;
/** Native SM volume row 0..5 (SM_SetVolume level*20). */
const NATIVE_VOLUME_STEPS = 5;
/** Load-barrier owner of a title/loader4 callback without a live session. */
const NATIVE_TITLE_FRAME_LOAD_OWNER = Object.freeze({ title: true });
/** Last installed lane registry. The app owns one host; gesture hooks are global. */
/** @type {ActiveLaneRegistry<any>} */
const AUDIO_LANES = new ActiveLaneRegistry();

/** Autoplay-block classification for a play() rejection: only genuine
 *  user-gesture blocks are retryable through the next gesture. Every other
 *  async failure (decode/network) is surfaced distinctly and never
  * @param {any} error
 *  mislabelled as an autoplay hint. Pure. */
export function isAutoplayBlockError(error) {
  if (!error) return false;
  if (String(error?.name ?? '') === 'NotAllowedError') return true;
  const message = String(error?.message ?? error ?? '');
  return /autoplay|user gesture|not allowed|allowed by the user/i.test(message);
}

/** Release one media player so its Chromium WebMediaPlayer slot is freed:
 *  pause, drop the source, then load() the emptied element. Best-effort
 *  (test fakes omit methods); never throws. Owner onended/onerror handlers
 *  are deliberately left attached: their identity guards settle any late
 *  event explicitly stale (never notifying) instead of going silently
  * @param {any} el
 *  handler-less. */
export function releaseAudioElement(el) {
  if (!el) return;
  try { el.pause(); } catch { /* expected: release is best-effort */ }
  try {
    if (typeof el.removeAttribute === 'function') el.removeAttribute('src');
    else if (el && 'src' in Object(el)) el.src = '';
  } catch { /* expected: release is best-effort */ }
  try { if (typeof el.load === 'function') el.load(); } catch { /* expected: release is best-effort */ }
}

/** Error for a media-element 'error' event (decode/network failure after
 *  play() resolved, which promise handlers alone never see). Carries the
 *  native MediaError code (1 aborted, 2 network, 3 decode, 4 unsupported)
  * @param {any} el
 *  when present; never shaped like an autoplay block. Pure. */
export function mediaErrorOf(el) {
  const code = el && el.error && el.error.code;
  const detail = Number.isInteger(code) ? ` (code ${code})` : '';
  return new Error(`media load failed${detail}`);
}

/** Audio request identity: a late play settlement from a superseded track
 *  must never overwrite the current track state. Invalidated on
 *  mute/stop/new track; checked alongside the gate and the track key.
 * @returns {any}
 */
export function createAudioGuard() {
  let seq = 0;
  let current = 0;
  return {
    begin() {
      seq += 1;
      current = seq;
      return seq;
    },
    invalidate() {
      seq += 1;
      current = 0;
      return seq;
    },
    /** @param {any} id */
    isCurrent: (id) => id === current,
  };
}

/** Audio-track key for a GameSession snapshot ({id,enabled,selected}).
 * @param {any} snap
 */
export function trackKeyFor(snap) {
  const bgm = snap?.bgm;
  if (!bgm) return null;
  if (bgm.enabled === 0 || bgm.stopped) return 'stop';
  if (bgm.id === null || bgm.id === undefined) return null;
  return `bgm:${bgm.id}`;
}

/**
 * Title music by actual destination (native TitleFrame + MenuFrame
 * evidence): TitleFrame_SetElementFunc 0x5dd90-0x5dd94 loads clip 8
 * (`mov r0,#8; bl SM_loadBgSoundClip`, sounding snd/_S_BG_08.ogg via
 * LoadBGMSound 0x5c8f4 over the GOT literal 0x6e918
 * 'snd/_S_BG_%02d.ogg') and TitleFrame_Render 0x5e124-0x5e130 plays it
 * (`mov r0,#1; bl SM_PlayBg` with loop=1 over the loaded _iBgIdx).
 * No native path ever loads clip 1 for a title view (exhaustive caller
 * scan of SM_loadBgSoundClip over all 1786 exported functions). Other
 * title views keep the current track (no evidence to change them here).
 * Respects sound-disabled and user mute downstream in ensureTrack.
 * @param {any} view
 * @param {any} [context] optional host context (pack seam)
 * @returns {string | null}
 */
export function titleTrackKeyForView(view, context = null) {
  // Pack 1: every title view is BGM-owning. MenuFrame_SetElementFunc
  // 0x51f24-0x51f30 loads and plays BG08 on install, and no title owner
  // stops or frees it. NewGame_SetElementFunc 0x59ed4 and
  // NewGameSub_SetElementFunc 0x59554 install MainFrame_Null (no sound
  // call); KeywordMenu_OnMsgOpen 0x4cec4 (ending list) and
  // KeywordDscMenu_OnMsgOpen 0x4bd44 (ending detail) reach no SM_*
  // function either. NetMenu_OnMsgOpen 0x58708 (ranking) and the exit
  // overlay still return 'stop' in desiredTrackKey; the title Options
  // page frees the clip and is held by isOptionsAudioHeld. The shell
  // mute/unmute (S16-01) therefore always restarts BG08 here.
  if (packIdOf(context) === 1) return 'bgm:8';
  if (view === 'title') return 'bgm:8';
  if (view === 'main') return 'bgm:8';
  return null;
}

/* ------------------------------------------------------------------------- *
 * Host seams: pack/state accessors, policy gating, and lane wiring.
 * ------------------------------------------------------------------------- */

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function hostBucket(c, name) {
  const host = c?.state;
  if (!host || typeof host !== 'object') return {};
  const current = host[name];
  if (current && typeof current === 'object') return current;
  const created = {};
  try { host[name] = created; } catch { /* expected: a frozen test state may reject lazy buckets */ }
  return created;
}

/**
 * Resolve a boot-owned singleton the way the sibling lane modules do:
 * runtime -> ports -> api -> host context.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function hostHandle(c, name) {
  if (!c || typeof c !== 'object') return null;
  if (c.runtime && c.runtime[name] !== undefined) return c.runtime[name];
  if (c.ports && c.ports[name] !== undefined) return c.ports[name];
  if (c.api && c.api[name] !== undefined) return c.api[name];
  return c[name] ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function gamePackOf(c) {
  const injected = hostHandle(c, 'gamePack');
  if (injected && Number.isInteger(injected.id)) return injected;
  try {
    return getActiveGamePack();
  } catch {
    /* expected: a detached harness may omit the pack registry */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {number}
 */
function packIdOf(c) {
  return gamePackOf(c)?.id ?? 1;
}

/**
 * @param {any} c
 * @returns {any}
 */
function audioConfigOf(c) {
  return gamePackOf(c)?.audio ?? null;
}

/**
 * @param {any} c
 * @param {string} id
 * @returns {boolean}
 */
function audioPatchEnabledCtx(c, id) {
  return rop1PatchEnabled(c, id);
}

/**
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
function audioPatchFiredCtx(c, id, site, detail = null) {
  return rop1FirePatch(c, id, site, detail);
}

/**
 * @param {any} o
 * @param {string} id
 * @returns {boolean}
 */
function audioPatchEnabled(o, id) {
  return rop1PatchEnabled(o.gateCtx, id);
}

/**
 * @param {any} o
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
function audioPatchFired(o, id, site, detail = null) {
  return rop1FirePatch(o.gateCtx, id, site, detail);
}

/**
 * Resolve the policy context for the standalone owner contract:
 * `opts.policy ?? c.policy`, else the host context itself (which resolves
 * the session/active policy inside `rop1PolicyOf`).
 * @param {any} c
 * @param {any} policy
 * @returns {any}
 */
function policyContextOf(c, policy) {
  if (policy) return { state: { policy: { value: policy } } };
  return c ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function laneOwner(c) {
  const apiOwner = c?.api?.audioOwner;
  if (apiOwner && typeof apiOwner === 'object') return apiOwner;
  const mounted = hostHandle(c, 'audioOwner');
  if (mounted && typeof mounted === 'object') return mounted;
  const active = AUDIO_LANES.get(c) ?? AUDIO_LANES.current();
  return active && active.c === c ? active.owner : null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function frameLoopOf(c) {
  return hostHandle(c, 'frameLoop');
}

/**
 * @param {any} c
 * @param {string} message
 * @returns {void}
 */
function notifyHost(c, message) {
  c?.api?.notify?.(message);
}

/* ------------------------------------------------------------------------- *
 * Bounded audio owner.
 * ------------------------------------------------------------------------- */

/**
 * @param {any} config
 * @returns {any}
 */
function createAudioOwnerState(config) {
  return {
    createPlayer: config.createPlayer,
    say: config.say,
    seqOf: config.seqOf,
    isBlocked: config.isBlocked,
    createAudioContext: config.createAudioContext,
    nativeSoundPool: config.nativeSoundPool === true,
    gateCtx: config.gateCtx,
    frameLoopOf: config.frameLoopOf,
    bgmGuard: createAudioGuard(),
    sfxEpoch: 0,
    muted: false,
    bgmKey: null,
    bgmEl: null,
    bgmOk: false,
    bgmPendingId: 0,
    bgmBlocked: false,
    bgmSuspendedPendingId: 0,
    bgmHoldPosition: false,
    bgmResumeAttempt: null,
    nativeRenderIntent: null,
    roomTransitionArmed: false,
    nativeLoadedBgmKey: null,
    // Approved ROP1-B59 (S16-07): APK starts with stale BG00; retain the latest scene request even while BGM is off.
    nativeLoadedBgmSrc: null,
    nativeRetainedBgm: null,
    nativeRoomBgm: null,
    nativePreparedBgm: null,
    nativeBgmPrepare: null,
    nativeBgmPrepareLogical: null,
    nativeBgmPrepareRetired: [],
    created: 0,
    volumeLevel: 5,
    liveSfxByKey: new Map(),
    sfxSamples: new Map(),
    latestSfxKeyBySample: new Map(),
    sfxStreamSerial: 0,
    audioCtx: null,
    gainByEl: typeof WeakMap === 'function' ? new WeakMap() : null,
    fallbackGains: [],
  };
}

/**
 * @param {any} o
 * @returns {any}
 */
function contextOf(o) {
  if (o.audioCtx) return o.audioCtx;
  try {
    const factory = typeof o.createAudioContext === 'function' ? o.createAudioContext : null;
    if (factory) {
      o.audioCtx = factory() || null;
      return o.audioCtx;
    }
    const scope = typeof globalThis !== 'undefined' ? globalThis : null;
    const AC = scope && (scope.AudioContext || scope.webkitAudioContext);
    if (typeof AC !== 'function') return null;
    o.audioCtx = new AC();
    return o.audioCtx;
  } catch {
    /* expected: a headless harness may reject AudioContext construction */
    return null;
  }
}

/**
 * Native volume row 0..5 -> gain ratio. Approved ROP1-B23 maps the port
 * linearly; the native double scaling saturates any non-zero level at
 * 100% (the original 1..5 row effectively became an on/off switch).
 * @param {any} o
 * @returns {number}
 */
function volumeRatio(o) {
  if (audioPatchEnabled(o, 'ROP1-B23')) return o.volumeLevel / NATIVE_VOLUME_STEPS;
  return o.volumeLevel > 0 ? 1 : 0;
}

/**
 * @param {any} o
 * @param {any} el
 * @returns {any}
 */
function gainFor(o, el) {
  if (!el) return null;
  try {
    if (o.gainByEl) {
      const known = o.gainByEl.get(el);
      if (known) return known;
    } else {
      const known = o.fallbackGains.find(/** @type {(entry: any) => any} */ ((entry) => entry.el === el));
      if (known) return known.gain;
    }
  } catch { /* expected: cache read is best-effort */ }
  let ctx = null;
  try {
    ctx = contextOf(o);
    if (!ctx || typeof ctx.createMediaElementSource !== 'function') return null;
  } catch {
    /* expected: a test AudioContext may omit media-element sources */
    return null;
  }
  try {
    const source = ctx.createMediaElementSource(el);
    // Approved ROP1-B23 (S08-13): OptionMenu_SetValue 0x5afb0 and SetEffectVolume 0x5c4c4 scale the level twice so 1..5 saturate; the port's GainNode starts at volumeLevel/5, the same steps applyVolume writes.
    const gain = ctx.createGain();
    gain.gain.value = volumeRatio(o);
    source.connect(gain);
    gain.connect(ctx.destination);
    try {
      if (o.gainByEl) o.gainByEl.set(el, gain);
      else o.fallbackGains.push({ el, gain });
    } catch { /* expected: cache write is best-effort */ }
    audioPatchFired(o, 'ROP1-B23', 'audio:gain-stage', { level: o.volumeLevel });
    return gain;
  } catch {
    // Already sourced elsewhere or CORS-tainted: caller falls back to element.volume below.
    return null;
  }
}

/** Resume a suspended graph inside a user gesture (autoplay policy).
 *  Ensures the lazy context first: the very first gesture retry may run
  * @param {any} o
 *  before any player (and its gain stage) ever existed. */
function resumeAudioGraph(o) {
  try {
    const ctx = contextOf(o);
    if (ctx && typeof ctx.resume === 'function' && ctx.state === 'suspended') {
      const done = ctx.resume();
      if (done && typeof done.catch === 'function') done.catch(() => {});
    }
  } catch { /* expected: graph resume is best-effort */ }
}

/**
 * @param {any} o
 * @param {number} seenNotice
 * @returns {boolean}
 */
function freshEnough(o, seenNotice) {
  return o.seqOf() === seenNotice;
}

/**
 * @param {any} o
 * @param {any} el
 * @returns {void}
 */
function applyVolume(o, el) {
  if (!el) return;
  // Approved ROP1-B23 (S08-13): OptionMenu_SetValue 0x5afb0 and SetBgmVolume 0x5c4fc scale volume twice so 1..5 saturate at 100%; the port maps levels 0..5 linearly to 0%, 20%, 40%, 60%, 80%, 100%.
  const level = volumeRatio(o);
  const gain = gainFor(o, el);
  if (gain) {
    try {
      gain.gain.value = level;
    } catch { /* expected: gain hint only */ }
    return;
  }
  try {
    el.volume = level;
  } catch { /* expected: player hint only */ }
}

/** Native volume level 0..5 (SM_SetVolume level*20).
 * @param {any} o
 * @param {any} level
 */
function setVolume(o, level) {
  if (!Number.isInteger(level) || level < 0 || level > 5) {
    throw new RangeError(`audio owner: volume level 0..5 required, got ${String(level)}`);
  }
  o.volumeLevel = level;
  // Approved ROP1-B96 (S16-03): SM_SetVolume 0x5c4dc only updated effects because OptionMenu_OnMsgOpen 0x5a930 freed BGM; pack 1 keeps the live clip across Options and applies the stored level (SetBgmVolume 0x5c4e0) immediately.
  if (audioPatchEnabled(o, 'ROP1-B96') && o.bgmEl) {
    applyVolume(o, o.bgmEl);
    audioPatchFired(o, 'ROP1-B96', 'audio:volume-bgm', { level });
  }
  if (o.nativeSoundPool && !audioPatchEnabled(o, 'ROP1-B60')) {
    // Native APK updates only each sample's latest stream, not every stream.
    for (const streamKey of o.latestSfxKeyBySample.values()) {
      applyVolume(o, o.liveSfxByKey.get(streamKey));
    }
  } else {
    // Approved ROP1-B60 (S16-R3-01): APK updates only each sample's latest stream; update every playing effect.
    for (const el of o.liveSfxByKey.values()) applyVolume(o, el);
    if (o.liveSfxByKey.size > 0) {
      audioPatchFired(o, 'ROP1-B60', 'audio:volume-effects', { streams: o.liveSfxByKey.size });
    }
  }
  return o.volumeLevel;
}

/**
 * @param {any} o
 * @param {any} error
 * @param {any} el
 * @param {number} id
 * @param {string} key
 * @param {number} seenNotice
 * @returns {string}
 */
function settleBgmFailure(o, error, el, id, key, seenNotice) {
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
function carriesLiveBgm(o, key) {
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
function preserveLiveNativeRoom(o, optionsFree) {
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
function sameIndexPreserved(o, key, inherit, preserveLive, optionsFree) {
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
function sameIndexNativeDeferred(o, key, inherit, preserveLive, optionsFree) {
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
function inheritedRoomRecord(o, key, inherit, optionsFree, deferSameIndex = false) {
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
function markRoomTransition(o, options = {}) {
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
function markNativeRoomReturn(o) {
  if (o.nativeRoomBgm) o.nativeRoomBgm.firstRoomProcess = true;
}

/**
 * @param {any} o
 * @param {string} key
 * @param {any} src
 * @returns {void}
 */
function rememberNativeBgm(o, key, src) {
  o.nativeLoadedBgmKey = key;
  o.nativeLoadedBgmSrc = src;
}

/**
 * @param {any} o
 * @returns {boolean}
 */
function reserveNativeBgm(o) {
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

/**
 * @param {any} o
 * @param {any} options
 * @returns {string}
 */
function serviceNativeBgm(o, options = {}) {
  const roomProcess = options.roomProcess === true;
  const state = o.nativeRoomBgm;
  if (!state || o.muted) return 'inactive';
  // CheckAndPlayBGM runs before GameFrame's first-draw SM_PlayBg.
  // A missing clip's intent first reloads, then a later owner call plays.
  if (state.phase === 'requested' && state.src) {
    const el = o.createPlayer(state.src);
    o.nativePreparedBgm = { key: state.key, el };
    o.nativeLoadedBgmKey = state.key;
    o.nativeLoadedBgmSrc = state.src;
    o.created += 1;
    state.phase = 'loaded';
    // Approved ROP1-B146 (S16-01): CheckAndPlayBGM 0x5c9f0 reloaded the
    // clip the Options page freed, so the Options silence is over.
    delete state.optionsFreed;
  } else if (state.phase === 'requested') {
    // The retained index never loaded a clip source (a same-index entry
    // chained before its clip loaded): do not strand the room silent.
    // Return to `released` and restore the first-room-Process mark so a
    // later genuine room Process reserves again once an ensureTrack has
    // supplied the source (roomBgmGuard records it while play stays held).
    state.phase = 'released';
    state.firstRoomProcess = true;
  } else if (state.phase === 'loaded') {
    state.phase = 'ready';
    startBgm(o, state.key, state.src, { nativeRoom: true });
  }
  if (roomProcess && state === o.nativeRoomBgm && state.firstRoomProcess) {
    state.firstRoomProcess = false;
    if (state.phase === 'released' && (o.nativeLoadedBgmKey !== null || state.src)) {
      if (!reserveNativeBgm(o)) state.firstRoomProcess = true;
    } else if (state.phase === 'released') {
      // No loaded key or clip source yet: keep the mark so the next room
      // Process retries instead of leaving the room permanently silent.
      state.firstRoomProcess = true;
    } else if (state.phase === 'loaded') {
      // GameFrame_SetElementFunc reserves firstDraw on menu return.
      // Its next Process checks/reloads BGM (@0x3dd94), then calls
      // SM_PlayBg (@0x3ddb0) in that SAME Process. Ordinary reloads
      // without this firstDraw still keep the load-only owner call.
      state.phase = 'ready';
      startBgm(o, state.key, state.src, { nativeRoom: true });
    }
  }
  return state.phase;
}

/**
 * @param {any} o
 * @param {any} settlement
 * @returns {any}
 */
function publishNativeBgmPrepareLogical(o, settlement) {
  if (o.nativeBgmPrepareLogical) {
    o.nativeBgmPrepareLogical.retired = true;
    o.nativeBgmPrepareRetired.push(o.nativeBgmPrepareLogical.resolve);
    o.nativeBgmPrepareLogical = null;
  }
  if (!settlement || typeof settlement.then !== 'function') return null;
  /** @type {any} */
  let resolveLogical;
  /** @type {any} */
  let rejectLogical;
  const logical = new Promise((resolve, reject) => {
    resolveLogical = resolve;
    rejectLogical = reject;
  });
  const contrib = {
    task: logical, retired: false, resolve: resolveLogical, reject: rejectLogical,
  };
  o.nativeBgmPrepareLogical = contrib;
  Promise.resolve(settlement).then(
    (value) => { if (!contrib.retired) resolveLogical(value); },
    (error) => { if (!contrib.retired) rejectLogical(error); },
  );
  const settleRetired = () => {
    const pending = o.nativeBgmPrepareRetired;
    o.nativeBgmPrepareRetired = [];
    for (const resolve of pending) resolve();
  };
  logical.then(settleRetired, settleRetired);
  Promise.resolve(settlement).then(
    () => { if (o.nativeBgmPrepareLogical === contrib && !contrib.retired) o.nativeBgmPrepareLogical = null; },
    () => { if (o.nativeBgmPrepareLogical === contrib && !contrib.retired) o.nativeBgmPrepareLogical = null; },
  );
  return logical;
}

/**
 * @param {any} o
 * @param {any} attempt
 * @returns {string}
 */
function completeBgmStart(o, attempt) {
  const { el, id } = attempt;
  // Approved ROP1-B95 (S21-02): a prepare that settles while marked
  // suspended across Hide stays silent (MainFrame_HideNotify 0x4e294
  // Stop) instead of playing while hidden.
  const wasSuspended = o.bgmSuspendedPendingId === id;
  o.bgmPendingId = 0;
  if (wasSuspended) {
    o.bgmSuspendedPendingId = 0;
    if (o.bgmResumeAttempt?.id === id) o.bgmResumeAttempt = null;
    try { el.pause(); } catch { /* expected: pause is best-effort */ }
    o.bgmHoldPosition = true;
    o.bgmOk = false;
    o.bgmBlocked = false;
    if (o.nativeRoomBgm) o.nativeRoomBgm.phase = 'loaded';
    return 'ok';
  }
  if (o.bgmSuspendedPendingId === id) o.bgmSuspendedPendingId = 0;
  if (o.bgmResumeAttempt?.id === id) o.bgmResumeAttempt = null;
  o.bgmOk = true;
  o.bgmBlocked = false;
  return 'ok';
}

/**
 * @param {any} o
 * @param {any} attempt
 * @param {any} played
 * @returns {any}
 */
function trackBgmSettlement(o, attempt, played) {
  const { el, id, key, seenNotice } = attempt;
  /** @type {any} */
  let settlement = null;
  const settle = () => { if (o.nativeBgmPrepare === settlement) o.nativeBgmPrepare = null; };
  settlement = Promise.resolve(played).then(
    () => {
      settle();
      if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id) || o.bgmKey !== key) return 'stale';
      attempt.done = true;
      attempt.started = true;
      return completeBgmStart(o, attempt);
    },
    (error) => {
      settle();
      if (attempt.done) return 'duplicate';
      attempt.done = true;
      return settleBgmFailure(o, error, el, id, key, seenNotice);
    },
  );
  return settlement;
}

/**
 * @param {any} o
 * @param {any} attempt
 * @returns {void}
 */
function attachBgmHandlers(o, attempt) {
  const { el, id, key, seenNotice, startOffset, defer } = attempt;
  // Exactly one failure settlement per attempt, plus at most one late
  // settlement after a successful start: an 'error' event and a play()
  // rejection for the same failed attempt must not double-notify, while
  // a media error arriving after playback started is a new failure.
  if (defer && typeof el.addEventListener === 'function') {
    try {
      el.addEventListener('loadedmetadata', () => {
        if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id) || attempt.started) return;
        try { el.currentTime = startOffset; } catch { /* expected: start offset hint only */ }
      }, { once: true });
    } catch { /* expected: start offset hint only */ }
  }
  try { el.loop = true; } catch { /* expected: player hint only */ }
  try {
    el.onended = () => {
      if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id)) return;
      releaseAudioElement(el);
      if (o.bgmEl === el) o.bgmEl = null;
      o.bgmPendingId = 0;
      if (o.bgmSuspendedPendingId === id) o.bgmSuspendedPendingId = 0;
      if (o.bgmResumeAttempt?.id === id) o.bgmResumeAttempt = null;
      o.bgmOk = false;
    };
  } catch { /* expected: player hint only */ }
  try {
    el.onerror = () => {
      if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id) || o.bgmKey !== key) return 'stale';
      if (attempt.done && !attempt.started) return 'duplicate';
      attempt.done = true;
      attempt.started = false;
      return settleBgmFailure(o, mediaErrorOf(el), el, id, key, seenNotice);
    };
  } catch { /* expected: player hint only */ }
}

/**
 * @param {any} o
 * @param {string} key
 * @param {any} src
 * @param {any} options
 * @param {number | null} replaceResumeTime
 * @returns {string}
 */
function beginBgmAttempt(o, key, src, options, replaceResumeTime) {
  const retried = options.retry === true;
  const prepared = o.nativePreparedBgm?.key === key ? o.nativePreparedBgm : null;
  // Approved ROP1-B159 (S16-V01): MenuFrame_SetElementFunc 0x51f28 / LoadBGMSound 0x5c950 overwrite _pBgmClip without freeing the old clip; the port's audio owner releases every replaced element instead.
  if (o.nativePreparedBgm && !prepared && audioPatchEnabled(o, 'ROP1-B159')) {
    releaseAudioElement(o.nativePreparedBgm.el);
    audioPatchFired(o, 'ROP1-B159', 'audio:release-replaced-prepared', { key });
  }
  o.nativePreparedBgm = null;
  const el = prepared ? prepared.el : o.createPlayer(src);
  o.nativeLoadedBgmKey = key;
  o.nativeLoadedBgmSrc = src;
  o.nativeRetainedBgm = { key, src };
  if (options.nativeRoom && o.nativeRoomBgm) {
    o.nativeRoomBgm.phase = 'playing';
    delete o.nativeRoomBgm.optionsFreed;
  }
  const startOffset = replaceResumeTime !== null ? replaceResumeTime : 0;
  let deferStartOffsetToMetadata = false;
  // Fresh/rebuilt clips start at 0; S16-V01 restores the held B95 offset
  // when replacing a Hide-suspended resume attempt.
  try {
    el.currentTime = startOffset;
    if (startOffset > 0 && el.readyState === 0 && Number(el.currentTime) !== startOffset) {
      deferStartOffsetToMetadata = true;
    }
  } catch {
    deferStartOffsetToMetadata = startOffset > 0;
  }
  applyVolume(o, el);
  if (!prepared) o.created += 1;
  o.bgmEl = el;
  const id = o.bgmGuard.begin();
  o.bgmPendingId = id;
  if (replaceResumeTime !== null) {
    o.bgmResumeAttempt = { id, time: replaceResumeTime };
  }
  o.nativeBgmPrepare = null;
  const attempt = {
    id,
    key,
    el,
    seenNotice: o.seqOf(),
    startOffset,
    defer: deferStartOffsetToMetadata,
    done: false,
    started: false,
  };
  attachBgmHandlers(o, attempt);
  let played;
  try {
    played = el.play();
  } catch (error) {
    attempt.done = true;
    // The new-player branch failed before any browser preparation existed.
    // Publish a settled attempt so replacing a suspended play() retires it.
    o.nativeBgmPrepare = Promise.resolve('failed-sync');
    publishNativeBgmPrepareLogical(o, o.nativeBgmPrepare);
    settleBgmFailure(o, error, el, id, key, attempt.seenNotice);
    return 'failed-sync';
  }
  o.nativeBgmPrepare = trackBgmSettlement(o, attempt, played);
  publishNativeBgmPrepareLogical(o, o.nativeBgmPrepare);
  return retried ? 'retried' : 'pending';
}

/**
 * @param {any} o
 * @param {string} key
 * @param {any} options
 * @returns {string}
 */
function resumeHeldBgm(o, key, options) {
  if (!audioPatchEnabled(o, 'ROP1-B95')) {
    // Native StopBgmSound 0x5c5e4 released the player on hide; there is no
    // in-place resume to perform.
    return 'coalesced-held';
  }
  if (!(options.retry === true || options.nativeShow === true || options.nativeRoom === true)) {
    return 'coalesced-held';
  }
  o.bgmHoldPosition = false;
  if (options.retry === true) resumeAudioGraph(o);
  const el = o.bgmEl;
  const heldTime = Number.isFinite(el.currentTime) && el.currentTime > 0 ? el.currentTime : 0;
  applyVolume(o, el);
  const id = o.bgmGuard.begin();
  o.bgmPendingId = id;
  o.bgmResumeAttempt = { id, time: heldTime };
  o.bgmBlocked = false;
  o.bgmOk = false;
  o.nativeBgmPrepare = null;
  if (options.nativeRoom && o.nativeRoomBgm) {
    o.nativeRoomBgm.phase = 'playing';
    delete o.nativeRoomBgm.optionsFreed;
  }
  const attempt = {
    id,
    key,
    el,
    seenNotice: o.seqOf(),
    startOffset: 0,
    defer: false,
    done: false,
    started: false,
  };
  attachBgmHandlers(o, attempt);
  // Approved ROP1-B95 (S16-02): HideNotify 0x4e2e0 Stop-releases the player; pack 1 resumes this element without seeking to 0.
  let played;
  try {
    played = el.play();
  } catch (error) {
    // The retry completed synchronously. Expose a settled attempt so a
    // held input callback (and any earlier barrier subscriber) retires
    // the replaced play() instead of waiting for it forever.
    o.nativeBgmPrepare = Promise.resolve('failed-sync');
    publishNativeBgmPrepareLogical(o, o.nativeBgmPrepare);
    settleBgmFailure(o, error, el, id, key, attempt.seenNotice);
    return 'failed-sync';
  }
  o.nativeBgmPrepare = trackBgmSettlement(o, attempt, played);
  publishNativeBgmPrepareLogical(o, o.nativeBgmPrepare);
  // Approved ROP1-B95 (S21-02): a resume that settles while marked
  // suspended across Hide stays silent (MainFrame_HideNotify 0x4e294
  // Stop) instead of playing while hidden.
  audioPatchFired(o, 'ROP1-B95', 'audio:resume-held', { key });
  return 'resumed';
}

/**
 * @param {any} o
 * @param {any} options
 * @returns {any}
 */
function resolveSuspendedBgmAttempt(o, options) {
  const suspended = audioPatchEnabled(o, 'ROP1-B95')
    && o.bgmSuspendedPendingId !== 0 && o.bgmSuspendedPendingId === o.bgmPendingId;
  // S21-01: only an attempt suspended across Hide may be replaced.
  // Ordinary pending attempts coalesce, with or without a host frame.
  if (!suspended || options.retry !== true) return { outcome: 'coalesced-pending', replaceResumeTime: null };
  let replaceResumeTime = null;
  if (o.bgmResumeAttempt && o.bgmResumeAttempt.id === o.bgmPendingId) {
    const liveTime = o.bgmEl && Number.isFinite(o.bgmEl.currentTime) && o.bgmEl.currentTime >= o.bgmResumeAttempt.time
      ? o.bgmEl.currentTime
      : o.bgmResumeAttempt.time;
    replaceResumeTime = liveTime;
  }
  o.bgmResumeAttempt = null;
  // Consume the suspension: one replacement per suspended attempt, so
  // a second gesture in the same activation coalesces onto the retry.
  o.bgmSuspendedPendingId = 0;
  try {
    const frameLoop = o.frameLoopOf();
    if (typeof frameLoop === 'function' && frameLoop?.nativeInputHold) {
      frameLoop.nativeInputHold.suspended = false;
    }
  } catch { /* expected: suspension mirror is best-effort */ }
  return { outcome: null, replaceResumeTime };
}

/**
 * Native room owner guard: an already-owned room selection refuses a
 * different key / pending phase exactly like the app-level owner did.
 * @param {any} o
 * @param {string} key
 * @param {any} src
 * @param {any} options
 * @returns {string | null} refusal outcome, or null to continue
 */
function roomBgmGuard(o, key, src, options) {
  if (options.nativeRoom && o.nativeRoomBgm) {
    if (key !== o.nativeRoomBgm.key) return 'held-native-selection';
    // Record a resolved source even while the play itself stays held (the
    // deferred same-index reload recovers from it), but never let a
    // source-less request erase a retained clip source.
    if (src) o.nativeRoomBgm.src = src;
    if (options.nativeShow && o.nativeRoomBgm.phase === 'loaded') o.nativeRoomBgm.phase = 'ready';
    if (!((options.nativeMapLoad || options.retry) && o.nativeRoomBgm.phase === 'selected')
      && o.nativeRoomBgm.phase !== 'ready' && o.nativeRoomBgm.phase !== 'playing') return 'held-native-map';
    return null;
  }
  if (o.nativeRoomBgm) {
    if (o.nativePreparedBgm) releaseAudioElement(o.nativePreparedBgm.el);
    o.nativePreparedBgm = null;
    o.nativeRoomBgm = null;
  }
  return null;
}

/**
 * Same-track coalescing + the B95 held-resume dispatch.
 * @param {any} o
 * @param {string} key
 * @param {any} options
 * @returns {{ outcome: string | null, replaceResumeTime: number | null }}
 */
function coalesceBgmRequest(o, key, options) {
  if (key !== o.bgmKey || o.roomTransitionArmed) return { outcome: null, replaceResumeTime: null };
  if (o.bgmOk) return { outcome: 'coalesced-playing', replaceResumeTime: null };
  let replaceResumeTime = null;
  if (o.bgmPendingId !== 0) {
    const pending = resolveSuspendedBgmAttempt(o, options);
    if (pending.outcome) return { outcome: pending.outcome, replaceResumeTime: null };
    replaceResumeTime = pending.replaceResumeTime;
  }
  if (o.bgmHoldPosition && o.bgmEl) {
    // Approved ROP1-B95 (S16-02): HideNotify 0x4e2e0 Stop-releases the player; pack 1 resumes this element without seeking to 0.
    return { outcome: resumeHeldBgm(o, key, options), replaceResumeTime: null };
  }
  if (options.retry !== true && !(options.nativeRoom && o.nativePreparedBgm?.key === key)) {
    return { outcome: 'coalesced-blocked', replaceResumeTime: null };
  }
  // Explicit gesture retry of a settled-failed track: recreate below.
  return { outcome: null, replaceResumeTime };
}

/**
 * @param {any} o
 * @param {string} key
 * @param {any} src
 * @param {any} options
 * @returns {string}
 */
function startBgm(o, key, src, options = {}) {
  if (o.muted) return 'muted';
  if (o.nativeRenderIntent) return 'held-native-render';
  const roomOutcome = roomBgmGuard(o, key, src, options);
  if (roomOutcome) return roomOutcome;
  if (key === null || key === undefined || key === 'stop') {
    stopBgm(o);
    return 'stopped';
  }
  const request = coalesceBgmRequest(o, key, options);
  if (request.outcome) return request.outcome;
  // Consume the one-shot restart (transition or plain replace alike).
  o.roomTransitionArmed = false;
  o.bgmHoldPosition = false;
  o.bgmResumeAttempt = null;
  if (options.retry === true) resumeAudioGraph(o);
  // Replace: release the old player first so its late settlement stays
  // stale (element identity + intent identity both reject it) and its
  // WebMediaPlayer slot is freed instead of leaking.
  if (o.bgmEl && audioPatchEnabled(o, 'ROP1-B159')) {
    releaseAudioElement(o.bgmEl);
    audioPatchFired(o, 'ROP1-B159', 'audio:release-replaced-live', { key });
  }
  o.bgmGuard.invalidate();
  o.bgmEl = null;
  o.bgmKey = key;
  o.bgmOk = false;
  o.bgmBlocked = false;
  o.bgmPendingId = 0;
  if (!src) {
    o.nativeRetainedBgm = null;
    o.bgmOk = true; // nothing to play (caller reports the missing asset)
    return 'no-src';
  }
  return beginBgmAttempt(o, key, src, options, request.replaceResumeTime);
}

/**
 * @param {any} o
 * @param {any} options
 * @returns {string}
 */
function stopBgm(o, options = {}) {
  const preserveNativeMap = options.preserveNativeMap === true;
  const preserveNativeClip = options.preserveNativeClip === true;
  o.nativeRenderIntent = null;
  o.bgmGuard.invalidate();
  o.nativeBgmPrepare = null;
  o.bgmSuspendedPendingId = 0;
  o.bgmResumeAttempt = null;
  o.bgmHoldPosition = false;
  if (o.bgmEl) releaseAudioElement(o.bgmEl);
  o.bgmEl = null;
  o.bgmKey = 'stop';
  o.bgmOk = true;
  o.bgmPendingId = 0;
  o.bgmBlocked = false;
  o.roomTransitionArmed = false;
  const hadPrepared = o.nativePreparedBgm !== null;
  if (o.nativePreparedBgm) releaseAudioElement(o.nativePreparedBgm.el);
  o.nativePreparedBgm = null;
  // StopBgmSound 0x5c5e4 releases the MediaPlayer (AudioBridge.stopMusic 0x3bf1c)
  // and clears _bBgmPlaying without calling FreeBGMSound 0x5c568, so _pBgmClip
  // survives for CheckAndPlayBGM 0x5c9f0 unless res_freeBGMSound 0x5c62c runs.
  if (!preserveNativeClip) o.nativeRetainedBgm = null;
  if (!preserveNativeMap) o.nativeRoomBgm = null;
  else if (o.nativeRoomBgm?.phase === 'playing') o.nativeRoomBgm.phase = 'loaded';
  else if (o.nativeRoomBgm?.phase === 'loaded' && hadPrepared) o.nativeRoomBgm.phase = 'requested';
  return 'stopped';
}

/** Background pause (R17): GameFrame_HideNotify 0x3d768 SM_StopSound +
 *  MainFrame_HideNotify 0x4e294 Stop. Pauses the live element in place
 *  (position/key remembered) and settles the slot so only an explicit
 *  retry recreates it; the visible/pageshow path restarts it through the
 *  gesture-safe ensureTrack {retry:true} (GameFrame_ShowNotify 0x3d748
  * @param {any} o
  * @param {any} [options]
 *  SM_PlayBg(1)). Never notifies: hiding is silent natively. */
function pauseBgm(o, options = {}) {
  const holdPosition = options.holdPosition === true;
  o.nativeRenderIntent = null;
  o.bgmGuard.invalidate();
  o.nativeBgmPrepare = null;
  o.bgmSuspendedPendingId = 0;
  o.bgmResumeAttempt = null;
  o.bgmPendingId = 0;
  if (holdPosition && audioPatchEnabled(o, 'ROP1-B95') && o.bgmEl && o.bgmKey && o.bgmKey !== 'stop') {
    // Approved ROP1-B95 (S16-02): the APK Stop-releases on hide (MainFrame_HideNotify 0x4e2e0 -> StopBgmSound 0x5c5e4); pack 1 pauses this element and resumes it at the same position.
    try { o.bgmEl.pause(); } catch { /* expected: pause is best-effort */ }
    o.bgmHoldPosition = true;
    o.bgmOk = false;
    o.bgmBlocked = false;
    if (o.nativeRoomBgm?.phase === 'playing') {
      // CheckAndPlayBGM 0x5c9f0 starts a loaded clip on the next timer tail.
      // Keep this element; do not hand it to the seek-to-zero prepare path.
      o.nativeRoomBgm.phase = 'loaded';
    }
    audioPatchFired(o, 'ROP1-B95', 'audio:pause-held', { key: o.bgmKey });
    return 'paused-held';
  }
  o.bgmHoldPosition = false;
  if (o.bgmEl) {
    try { o.bgmEl.pause(); } catch { /* expected: pause is best-effort */ }
    if (o.nativeRoomBgm?.phase === 'playing') {
      // StopBgmSound 0x5c5e4 stops without freeing the loaded clip.
      // Null Show owners leave its replay to CheckAndPlayBGM.
      o.nativePreparedBgm = { key: o.nativeRoomBgm.key, el: o.bgmEl };
      o.bgmEl = null;
      o.nativeRoomBgm.phase = 'loaded';
    }
  }
  o.bgmOk = false;
  o.bgmBlocked = true;
  return 'paused';
}

/**
 * @param {any} o
 * @returns {any}
 */
function deferBgmToRender(o) {
  o.nativeRenderIntent = {};
  return o.nativeRenderIntent;
}

/**
 * @param {any} o
 * @param {any} intent
 * @returns {boolean}
 */
function finishBgmRender(o, intent) {
  if (!intent || o.nativeRenderIntent !== intent) return false;
  o.nativeRenderIntent = null;
  return true;
}

/** In-flight clip preparation of the current BGM attempt, or null when no
 *  new clip is preparing (PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c ->
 *  clipPlayMusic 0x65ef4 -> AudioBridge.playMusic 0x3bbd4 prepare/start).
 *  The guest callback is synchronous, so the owning pack-1 frame waits for
  * @param {any} o
 *  this in-flight preparation instead of releasing its Render/timer. */
function nativeBgmPrepareProgress(o) {
  return o.nativeBgmPrepare;
}

/** S21-01: replacement-aware logical BGM completion for an already-waiting
 *  Show. Follows the active attempt across visibility retries; a stale raw
  * @param {any} o
 *  settlement is ignored. Null when no attempt is preparing. */
function nativeBgmPrepareLogicalProgress(o) {
  return o.nativeBgmPrepareLogical ? o.nativeBgmPrepareLogical.task : null;
}

/** S21-01: mark the current pending attempt as suspended across Hide.
 *  Only this attempt may be replaced by a retry; the mark is consumed
  * @param {any} o
 *  when the replacement starts. Returns true when an attempt was marked. */
function suspendNativeBgmPrepare(o) {
  if (!audioPatchEnabled(o, 'ROP1-B95')) return false;
  if (o.bgmPendingId === 0 || o.bgmKey === null || o.bgmKey === 'stop') return false;
  o.bgmSuspendedPendingId = o.bgmPendingId;
  return true;
}

/** S21-01: true when the current pending attempt is the suspended one.
 * @param {any} o
 */
function nativeBgmPrepareSuspended(o) {
  return o.bgmSuspendedPendingId !== 0 && o.bgmSuspendedPendingId === o.bgmPendingId;
}

/**
 * @param {any} sample
 * @returns {void}
 */
function releaseSfxLoader(sample) {
  const el = sample.el;
  sample.el = null;
  releaseAudioElement(el);
}

/**
 * @param {any} o
 * @param {string} src
 * @param {any} sample
 * @param {any} error
 * @returns {void}
 */
function failSfxSample(o, src, sample, error) {
  if (o.sfxSamples.get(src) !== sample || sample.ready || sample.error) return;
  sample.error = error;
  const pending = sample.pending;
  sample.pending = null;
  releaseSfxLoader(sample);
  if (pending && pending.epoch === o.sfxEpoch && !o.muted && freshEnough(o, pending.notice)) {
    o.say(`소리 재생에 실패했습니다: ${String(error?.message ?? error).slice(0, 120)}`);
  }
}

/**
 * @param {any} o
 * @param {string} src
 * @param {any} sample
 * @returns {void}
 */
function readySfxSample(o, src, sample) {
  if (o.sfxSamples.get(src) !== sample || sample.ready || sample.error) return;
  sample.ready = true;
  const pending = sample.pending;
  sample.pending = null;
  releaseSfxLoader(sample);
  if (pending && pending.epoch === o.sfxEpoch && !o.muted) startSfx(o, src, pending.notice);
}

/**
 * @param {any} o
 * @param {string} src
 * @returns {any}
 */
function prepareSfxSample(o, src) {
  const known = o.sfxSamples.get(src);
  if (known) return known;
  const sample = { ready: false, error: null, pending: null, el: null };
  o.sfxSamples.set(src, sample);
  /**
   * @param {any} error
   * @returns {any}
   */
  const failed = (error) => failSfxSample(o, src, sample, error);
  const ready = () => readySfxSample(o, src, sample);
  try {
    const el = o.createPlayer(src);
    o.created += 1;
    sample.el = el;
    el.preload = 'auto';
    // Decode/readiness is independent of play()'s autoplay promise.
    // A loader never plays; cached ready samples create separate streams.
    el.oncanplaythrough = ready;
    el.onerror = () => failed(mediaErrorOf(el));
    if (typeof el.load === 'function') el.load();
    if (el.readyState >= 4) ready();
  } catch (error) { failed(error); }
  return sample;
}

/**
 * @param {any} o
 * @param {Iterable<any>} sources
 * @returns {void}
 */
function preloadSfx(o, sources) {
  if (!o.nativeSoundPool || o.muted) return;
  for (const src of sources) if (src) prepareSfxSample(o, src);
}

// S07-02: buffer one BGM clip as a paused loader element (never plays) so
// the later startBgm reuses the already-fetching element instead of
// starting the network transfer at handoff. Failures are silent: the
// handoff still starts the clip on demand.
/**
 * @param {any} o
 * @param {any} key
 * @param {any} src
 * @returns {any}
 */
function preloadBgm(o, key, src) {
  if (!key || !src || o.muted) return false;
  if (o.bgmKey === key && (o.bgmOk || o.bgmPendingId !== 0)) return true;
  if (o.nativePreparedBgm) {
    if (o.nativePreparedBgm.key === key) return true;
    return false; // never clobber a prepared room clip
  }
  let el = null;
  try {
    el = o.createPlayer(src);
    o.created += 1;
    try { el.preload = 'auto'; } catch { /* expected: player hint only */ }
    if (typeof el.load === 'function') el.load();
  } catch {
    if (el) releaseAudioElement(el);
    return false;
  }
  o.nativePreparedBgm = { key, el };
  return true;
}

/**
 * @param {any} o
 * @param {any} options
 * @returns {void}
 */
function cancelPendingSfxSamples(o, options = {}) {
  const releaseLoading = options.releaseLoading !== false;
  for (const [src, sample] of o.sfxSamples) {
    sample.pending = null;
    // SM's global sample bank (including an in-flight load) survives a
    // session swap. Mute additionally releases in-flight loader media.
    if (releaseLoading && sample.el) {
      o.sfxSamples.delete(src);
      const el = sample.el;
      sample.el = null;
      releaseAudioElement(el);
    }
  }
}

/**
 * @param {any} o
 * @param {string} src
 * @returns {string}
 */
function playSfx(o, src) {
  if (o.muted) return 'muted';
  if (!src) return 'missing';
  if (o.nativeSoundPool) {
    const sample = prepareSfxSample(o, src);
    if (sample.error) {
      o.say(`소리 재생에 실패했습니다: ${String(sample.error?.message ?? sample.error).slice(0, 120)}`);
      return 'failed-sync';
    }
    if (!sample.ready) {
      const pending = sample.pending !== null;
      sample.pending = { epoch: o.sfxEpoch, notice: o.seqOf() };
      return pending ? 'coalesced-loading' : 'pending-load';
    }
  }
  return startSfx(o, src);
}

/**
 * @param {any} o
 * @returns {boolean}
 */
function evictSfxStreams(o) {
  // Defensive only: distinct live effects can never exceed the native
  // handle count with the 11 real assets (unknown ids resolve to
  // 'missing' before reaching here). If it ever happens, release the
  // oldest live handle first so the live set stays bounded.
  let evicted = false;
  // AudioBridge plays every effect at priority 1. SoundPool's documented
  // equal-priority overflow policy stops the oldest stream first.
  while (o.liveSfxByKey.size >= (o.nativeSoundPool ? NATIVE_SFX_STREAMS : NATIVE_EFFECT_HANDLES)) {
    const oldestKey = o.liveSfxByKey.keys().next().value;
    const oldest = o.liveSfxByKey.get(oldestKey);
    o.liveSfxByKey.delete(oldestKey);
    releaseAudioElement(oldest);
    evicted = true;
  }
  return evicted;
}

/**
 * @param {any} o
 * @param {string | number} key
 * @param {any} el
 * @returns {void}
 */
function releaseSfxHandle(o, key, el) {
  // Identity-checked: a stale late settlement for an evicted handle
  // releases its own element but never drops a newer same-key handle.
  if (o.liveSfxByKey.get(key) === el) o.liveSfxByKey.delete(key);
  releaseAudioElement(el);
}

/**
 * @param {any} o
 * @param {any} attempt
 * @param {any} error
 * @returns {string}
 */
function settleSfxFailure(o, attempt, error) {
  const { key, el, epoch, seenNotice } = attempt;
  const live = o.liveSfxByKey.get(key) === el;
  releaseSfxHandle(o, key, el);
  if (epoch !== o.sfxEpoch || !live) return 'stale';
  if (o.isBlocked(error)) {
    if (!freshEnough(o, seenNotice)) return 'superseded-notice';
    o.say('소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.');
    return 'blocked';
  }
  if (!freshEnough(o, seenNotice)) return 'superseded-notice';
  o.say(`소리 재생에 실패했습니다: ${String(error?.message ?? error ?? '알 수 없음').slice(0, 120)}`);
  return 'failed';
}

/**
 * @param {any} o
 * @param {any} attempt
 * @returns {void}
 */
function attachSfxHandlers(o, attempt) {
  const { key, el, epoch } = attempt;
  const settleLate = () => {
    const live = o.liveSfxByKey.get(key) === el;
    if (epoch !== o.sfxEpoch || !live) return 'stale';
    if (attempt.done && !attempt.started) return 'duplicate';
    attempt.done = true;
    attempt.started = false;
    return settleSfxFailure(o, attempt, mediaErrorOf(el));
  };
  try {
    el.onended = () => { releaseSfxHandle(o, key, el); };
  } catch { /* expected: player hint only */ }
  try {
    el.onerror = () => settleLate();
  } catch { /* expected: player hint only */ }
}

/**
 * @param {any} o
 * @param {string} src
 * @param {any} [seenNotice]
 * @returns {string}
 */
function startSfx(o, src, seenNotice = o.seqOf()) {
  // Independent lifecycle: the SFX handle map never touches the
  // BGM guard/element, so SFX traffic can neither invalidate nor clear
  // BGM completion. Pack1 bounds streams, not distinct sample ids.
  if (o.muted) return 'muted';
  if (!src) return 'missing';
  // Keep legacy packs' keyed replay behavior. Pack1's JNI SoundPool
  // branch allocates a new stream, never seeks the old stream.
  let key = src;
  if (o.nativeSoundPool) {
    o.sfxStreamSerial += 1;
    key = o.sfxStreamSerial;
  }
  const existing = o.nativeSoundPool ? undefined : o.liveSfxByKey.get(key);
  if (existing !== undefined) {
    try { existing.currentTime = 0; } catch { /* expected: start offset hint */ }
    try {
      const played = existing.play();
      Promise.resolve(played).catch(() => {});
    } catch { /* expected: play is best-effort */ }
    return 'retriggered';
  }
  const evicted = evictSfxStreams(o);
  const el = o.createPlayer(src);
  applyVolume(o, el);
  o.created += 1;
  o.liveSfxByKey.set(key, el);
  if (o.nativeSoundPool) o.latestSfxKeyBySample.set(src, key);
  const attempt = {
    key,
    el,
    epoch: o.sfxEpoch,
    seenNotice,
    done: false,
    started: false,
  };
  attachSfxHandlers(o, attempt);
  let played;
  try {
    played = el.play();
  } catch (error) {
    attempt.done = true;
    const outcome = settleSfxFailure(o, attempt, error);
    return outcome === 'failed' ? 'failed-sync' : outcome;
  }
  Promise.resolve(played).then(
    // A resolved one-shot keeps playing until onended releases it; a
    // concurrent later SFX never cuts it short.
    () => {
      attempt.done = true;
      attempt.started = true;
      return 'ok';
    },
    (error) => {
      if (attempt.done) return 'duplicate';
      attempt.done = true;
      return settleSfxFailure(o, attempt, error);
    },
  );
  return evicted ? 'pending-evicted' : 'pending';
}

/**
 * @param {any} o
 * @param {boolean} next
 * @returns {boolean}
 */
function setMuted(o, next) {
  o.muted = next === true;
  if (o.muted) {
    // A pending play from a muted player must settle stale.
    o.bgmGuard.invalidate();
    o.nativeBgmPrepare = null;
    o.bgmSuspendedPendingId = 0;
    o.bgmResumeAttempt = null;
    o.bgmHoldPosition = false;
    o.sfxEpoch += 1;
    cancelPendingSfxSamples(o);
    if (o.bgmEl) releaseAudioElement(o.bgmEl);
    o.bgmEl = null;
    for (const el of o.liveSfxByKey.values()) releaseAudioElement(el);
    o.liveSfxByKey.clear();
    o.latestSfxKeyBySample.clear();
    o.bgmKey = null;
    o.bgmOk = true;
    o.bgmPendingId = 0;
    o.bgmBlocked = false;
    o.roomTransitionArmed = false;
    if (o.nativePreparedBgm) releaseAudioElement(o.nativePreparedBgm.el);
    o.nativePreparedBgm = null;
    o.nativeRetainedBgm = null;
    if (o.nativeRoomBgm?.phase === 'loaded') o.nativeRoomBgm.phase = 'requested';
  }
  return o.muted;
}

/** BGM resets on every swap; Pack1's global effects can outlive a session.
 * @param {any} o
 * @param {any} [options]
 */
function resetSession(o, options = {}) {
  const preserveSfx = options.preserveSfx === true;
  o.nativeRenderIntent = null;
  o.bgmGuard.invalidate();
  o.nativeBgmPrepare = null;
  o.bgmSuspendedPendingId = 0;
  o.bgmResumeAttempt = null;
  o.bgmHoldPosition = false;
  if (!preserveSfx) {
    o.sfxEpoch += 1;
    cancelPendingSfxSamples(o, { releaseLoading: false });
    for (const el of o.liveSfxByKey.values()) releaseAudioElement(el);
    o.liveSfxByKey.clear();
    o.latestSfxKeyBySample.clear();
  }
  if (o.bgmEl) releaseAudioElement(o.bgmEl);
  o.bgmEl = null;
  o.bgmKey = null;
  o.bgmOk = true;
  o.bgmPendingId = 0;
  o.bgmBlocked = false;
  o.roomTransitionArmed = false;
  if (o.nativePreparedBgm) releaseAudioElement(o.nativePreparedBgm.el);
  o.nativePreparedBgm = null;
  o.nativeRetainedBgm = null;
  o.nativeRoomBgm = null;
}

/**
 * @param {any} o
 * @returns {any}
 */
function snapshot(o) {
  return {
    bgmKey: o.bgmKey, ok: o.bgmOk, pending: o.bgmPendingId !== 0, blocked: o.bgmBlocked,
    ...(o.bgmHoldPosition && o.bgmEl ? { held: true } : {}),
    ...(o.nativeRetainedBgm && o.bgmKey === 'stop' ? { nativeRetainedKey: o.nativeRetainedBgm.key } : {}),
    liveSfx: o.liveSfxByKey.size, created: o.created, muted: o.muted, volume: o.volumeLevel,
    ...(o.nativeRoomBgm ? { nativeRoomKey: o.nativeRoomBgm.key, nativeRoomPhase: o.nativeRoomBgm.phase } : {}),
    ...(o.nativeRoomBgm?.optionsFreed ? { nativeRoomOptionsFreed: true } : {}),
    ...(o.nativeRenderIntent ? { nativeRenderIntent: o.nativeRenderIntent } : {}),
  };
}

/**
 * Bounded audio ownership factory. Pure over injected deps
 * (`createPlayer(src)`, `notify(message)`, `noticeSeqOf()`); the app wires
 * the real Audio/status element, tests inject fakes. `policy` (or a host
 * `c`) selects the PatchPolicy; omitted -> `getActivePatchPolicy()`.
 * @param {any} [options]
 * @returns {any}
 */
export function createAudioOwner(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const { createPlayer, notify, noticeSeqOf, isBlocked = isAutoplayBlockError, createAudioContext, nativeSoundPool = false } = opts;
  if (typeof createPlayer !== 'function') throw new TypeError('audio owner: createPlayer required');
  const owner = createAudioOwnerState({
    createPlayer,
    say: typeof notify === 'function' ? notify : () => {},
    seqOf: typeof noticeSeqOf === 'function' ? noticeSeqOf : () => 0,
    isBlocked,
    createAudioContext,
    nativeSoundPool,
    gateCtx: policyContextOf(opts.c ?? null, opts.policy ?? opts.c?.policy ?? null),
    frameLoopOf: typeof opts.frameLoopOf === 'function' ? opts.frameLoopOf : () => null,
  });
  const api = {
    /** @param {any} key @param {any} src @param {any} callOptions */
    startBgm: (key, src, callOptions) => startBgm(owner, key, src, callOptions),
    /** @param {any} callOptions */
    stopBgm: (callOptions) => stopBgm(owner, callOptions),
    /** @param {any} callOptions */
    pauseBgm: (callOptions) => pauseBgm(owner, callOptions),
    /** @param {any} callOptions */
    markRoomTransition: (callOptions) => markRoomTransition(owner, callOptions),
    markNativeRoomReturn: () => markNativeRoomReturn(owner),
    /** @param {any} key @param {any} src */
    rememberNativeBgm: (key, src) => rememberNativeBgm(owner, key, src),
    reserveNativeBgm: () => reserveNativeBgm(owner),
    /** @param {any} callOptions */
    serviceNativeBgm: (callOptions) => serviceNativeBgm(owner, callOptions),
    /** @param {any} src */
    playSfx: (src) => playSfx(owner, src),
    /** @param {any} sources */
    preloadSfx: (sources) => preloadSfx(owner, sources),
    /** @param {any} key @param {any} src */
    preloadBgm: (key, src) => preloadBgm(owner, key, src),
    /** @param {any} key */
    carriesLiveBgm: (key) => carriesLiveBgm(owner, key),
    deferBgmToRender: () => deferBgmToRender(owner),
    /** @param {any} intent */
    finishBgmRender: (intent) => finishBgmRender(owner, intent),
    nativeBgmPrepareProgress: () => nativeBgmPrepareProgress(owner),
    nativeBgmPrepareLogicalProgress: () => nativeBgmPrepareLogicalProgress(owner),
    suspendNativeBgmPrepare: () => suspendNativeBgmPrepare(owner),
    nativeBgmPrepareSuspended: () => nativeBgmPrepareSuspended(owner),
    /** @param {any} next */
    setMuted: (next) => setMuted(owner, next),
    /** @param {any} level */
    setVolume: (level) => setVolume(owner, level),
    /** @param {any} callOptions */
    resetSession: (callOptions) => resetSession(owner, callOptions),
    resumeAudio: () => { resumeAudioGraph(owner); return true; },
    snapshot: () => snapshot(owner),
  };
  // First-gesture shell hooks (fullscreen unlock + activation-triggered
  // audio retry) register once per owner from here, so the module call
  // site below needs no change and tests keep injecting fakes.
  try {
    installFirstGestureHooks(api, opts.c ?? null);
  } catch { /* expected: hooks are best-effort */ }
  return api;
}

/* ------------------------------------------------------------------------- *
 * Host audio functions (registered on `c.api` by the lane installer).
 * ------------------------------------------------------------------------- */

/**
 * @param {any} c
 * @param {string} key
 * @returns {void}
 */
function rememberSelectionFromManifest(c, key) {
  const owner = laneOwner(c);
  const manifest = c?.state?.assets?.manifest ?? null;
  const entry = manifest ? bgmAudio(manifest, Number(key.slice(4)), audioConfigOf(c)) : null;
  owner?.rememberNativeBgm?.(key, entry?.src ?? null);
}

/**
 * @param {any} owner
 * @param {any} mg
 * @returns {string | null}
 */
function minigameRoomKeyFor(owner, mg) {
  if (!Number.isInteger(mg?.id) || !owner) return null;
  return owner.snapshot().nativeRoomKey ?? null;
}

/**
 * Approved ROP1-B246 keeps a live minigame selection as a room owner;
 * native behavior only inherits IDs 0/2.
 * @param {any} c
 * @param {any} owner
 * @param {any} mg
 * @returns {boolean}
 */
function minigameKeepsLiveRoom(c, owner, mg) {
  if (mg?.id === 0 || mg?.id === 2) return true;
  const miniRoomKey = minigameRoomKeyFor(owner, mg);
  if (!audioPatchEnabledCtx(c, 'ROP1-B246') || miniRoomKey === null) return false;
  if (owner?.carriesLiveBgm?.(miniRoomKey) !== true) return false;
  audioPatchFiredCtx(c, 'ROP1-B246', 'audio:minigame-keep-live', { key: miniRoomKey });
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function nativeRoomFor(c) {
  if (packIdOf(c) !== 1 || c?.state?.screen?.screen !== 'game') return false;
  const session = c?.state?.session?.session ?? null;
  if (!session) return false;
  if (session.wait !== 'minigame') return session.wait !== 'credits';
  return minigameKeepsLiveRoom(c, laneOwner(c), c?.state?.minigame?.mg ?? null);
}

/**
 * @param {any} c
 * @param {any} key
 * @param {any} token
 * @param {any} session
 * @returns {boolean}
 */
function reserveMinigameRoom(c, key, token, session) {
  const owner = laneOwner(c);
  if (!owner || session?.wait !== 'minigame' || c?.state?.options?.bgmEnabled !== true
    || owner.snapshot().nativeRoomPhase !== 'released') return false;
  // MiniGame_ShowNotify 0x53b1c..0x53b3c returns for IDs 0/2.
  // Their retained clip still replays at the next global checker.
  // SM_PlayBg 0x56274..0x56278 keeps the load/play intent for inherited IDs 0/2;
  // unmute restores the released reservation and CheckAndPlayBGM 0x5c9f0 reloads/plays it.
  const selectedKey = (typeof key === 'string' && key.startsWith('bgm:'))
    ? key
    : owner.snapshot().nativeRoomKey;
  if (typeof selectedKey === 'string' && selectedKey.startsWith('bgm:')) {
    const manifest = c?.state?.assets?.manifest ?? null;
    if (manifest) {
      const entry = bgmAudio(manifest, Number(selectedKey.slice(4)), audioConfigOf(c));
      if (entry?.src) owner.rememberNativeBgm?.(selectedKey, entry.src);
    }
  }
  owner.reserveNativeBgm();
  return true;
}

/**
 * S16-01 muted map-entry selection record (LoadBGMSound 0x5c9ac keeps the
 * native _iBgIdx even when output is muted).
 * @param {any} c
 * @param {any} audio
 * @param {any} key
 * @param {any} token
 * @param {any} options
 * @returns {void}
 */
function recordMutedMapSelection(c, audio, key, token, options) {
  const session = c?.state?.session?.session ?? null;
  if (!audio.muted || packIdOf(c) !== 1 || c?.state?.screen?.screen !== 'game' || !session) return;
  if (options.nativeMapLoad !== true || typeof key !== 'string' || !key.startsWith('bgm:')) return;
  if (!c.gate?.isCurrent?.(token)) return;
  // S16-01: host mute is output-only; a muted map entry still records the
  // native _iBgIdx selection (LoadBGMSound 0x5c9ac) and its source, so an
  // Options free + room return replays the room track, not stale title BG08.
  rememberSelectionFromManifest(c, key);
}

/**
 * EventMgr installs MainFrame_ShowNotifySM (0x3781c); its PlayBg(1)
 * at 0x4e228 reserves a null clip without waiting for room firstDraw.
 * @param {any} c
 * @param {any} key
 * @param {any} token
 * @param {any} options
 * @param {boolean} nativeRoom
 * @param {any} session
 * @returns {void}
 */
function reserveNativeRoomForShow(c, key, token, options, nativeRoom, session) {
  if (nativeRoom && !['minigame', 'gameover'].includes(session.wait) && options.nativeShow === true
    && c?.state?.options?.bgmEnabled === true) laneOwner(c)?.reserveNativeBgm();
  reserveMinigameRoom(c, key, token, session);
}

/**
 * Resolve the destination clip and dispatch it to the owner.
 * @param {any} c
 * @param {string} key
 * @param {any} token
 * @param {any} options
 * @param {boolean} nativeRoom
 * @returns {any}
 */
function startResolvedTrack(c, key, token, options, nativeRoom) {
  const audio = hostBucket(c, 'audio');
  const owner = laneOwner(c);
  if (!owner) return undefined;
  const packId = packIdOf(c);
  const musicId = Number(key.slice(4));
  const manifest = c?.state?.assets?.manifest ?? null;
  const entry = manifest ? bgmAudio(manifest, musicId, audioConfigOf(c)) : null;
  if (!entry) {
    audio.playingBgmKey = key;
    audio.bgmPlayOk = true;
    notifyHost(c, `배경음악 ${musicId}번 자료가 없습니다.`);
    return undefined;
  }
  if (packId === 1 && options.nativeClipLoad === true) owner.stopBgm();
  // PlayBgmSound starts a new clip inside this callback: remember the
  // preparation that already belonged to an earlier owner, so the new one is
  // held to settlement (a live-handle replay is not prepared again).
  const prepareBefore = packId === 1
    && typeof owner.nativeBgmPrepareProgress === 'function'
    ? owner.nativeBgmPrepareProgress() : null;
  owner.startBgm(key, entry.src, {
    retry: Boolean(options.retry),
    nativeRoom: Boolean(nativeRoom),
    nativeMapLoad: options.nativeMapLoad === true,
    nativeShow: options.nativeShow === true,
  });
  // PlayBgmSound 0x5c6c4 blocks the calling guest callback through
  // MC_mdaPlay 0x62b5c -> clipPlayMusic 0x65ef4 -> AudioBridge.playMusic
  // (classes.dex 0x3bbd4), whose new-clip branch prepares and starts the
  // MediaPlayer at 0x3bc84/0x3bc8a before returning. Every pack-1 caller
  // (map entry EventMgr_onMsgMapEvent 0x39814, MenuFrame_SetElementFunc
  // 0x51f28/0x51f30, GameFrame_Process 0x3dd94) is therefore still inside
  // its callback when the clip starts. The browser clip prepares
  // asynchronously, so the current attempt joins the owning frame's load
  // barrier; a refused autoplay is a settled failure, not a stall.
  const frameLoop = frameLoopOf(c);
  const guestInput = options.nativeGuestInput === true
    || options.nativeKeyCallback === true
    || (typeof frameLoop === 'function' && frameLoop.nativeKeyCallback === true);
  // The caller stays inside the guest callback until prepare returns.
  const bgmPrepare = queueNativeBgmPrepare(c, token, prepareBefore, guestInput);
  const snap = owner.snapshot();
  audio.playingBgmKey = snap.bgmKey;
  audio.bgmPlayOk = snap.ok;
  return bgmPrepare;
}

/**
 * Approved ROP1-B59: remember a disabled LoadBGMSound request so the next
 * enable replays the current scene track instead of stale BG00.
 * @param {any} c
 * @param {any} key
 * @returns {boolean}
 */
function rememberDisabledSelection(c, key) {
  if (packIdOf(c) !== 1 || c?.state?.options?.bgmEnabled === true) return false;
  if (typeof key !== 'string' || !key.startsWith('bgm:')) return false;
  if (!audioPatchEnabledCtx(c, 'ROP1-B59')) return false;
  // Approved ROP1-B59 (S16-07): APK drops disabled LoadBGMSound requests; remember their key and source for the next enable.
  rememberSelectionFromManifest(c, key);
  audioPatchFiredCtx(c, 'ROP1-B59', 'audio:remember-disabled-room', { key });
  return true;
}

/**
 * NetMenu_OnMsgOpen 0x58708 frees BGM until MenuFrame is reinstalled; a
 * validated return receipt installs clip8 before its old overlay flush.
 * @param {any} c
 * @param {any} key
 * @param {any} options
 * @returns {any}
 */
function rankingTrackGuard(c, key, options) {
  if (packIdOf(c) !== 1 || !c?.state?.terminal?.rankingOverlay) return key;
  if (key === 'bgm:8' && options.nativeTitleReturn === true) return key;
  return 'stop';
}

/**
 * MainFrame_ShowNotify tail-calls ResumeSound for every owner; only an
 * unheld / actually released player waits for the post-paint reload.
 * @param {boolean} nativeRoom
 * @param {any} session
 * @param {any} options
 * @param {any} owner
 * @returns {boolean}
 */
function heldShowBlocked(nativeRoom, session, options, owner) {
  if (!nativeRoom || !['minigame', 'gameover'].includes(session.wait) || options.nativeShow !== true) {
    return false;
  }
  return owner.snapshot().held !== true;
}

/**
 * @param {any} owner
 * @param {boolean} nativeRoom
 * @param {any} options
 * @param {any} key
 * @returns {any}
 */
function resolveNativeRoomKey(owner, nativeRoom, options, key) {
  if (!nativeRoom || options.nativeMapLoad) return key;
  const nativeKey = owner.snapshot().nativeRoomKey;
  return nativeKey === undefined ? key : nativeKey;
}

/**
 * Native BGM row (0=ON): while off, every track request stops instead of
 * starting; the user mute override keeps working independently.
 * @param {any} c
 * @param {any} audio
 * @param {any} owner
 * @param {any} key
 * @param {boolean} nativeRoom
 * @returns {boolean}
 */
function stopTrackRequest(c, audio, owner, key, nativeRoom) {
  if (!(key === 'stop' || c?.state?.options?.bgmEnabled !== true)) return false;
  // Stopped players are released (slot freed); a pending play from the
  // released element settles stale instead of flipping the stopped state.
  owner.stopBgm({ preserveNativeMap: Boolean(nativeRoom && key !== 'stop') });
  audio.playingBgmKey = 'stop';
  audio.bgmPlayOk = true;
  return true;
}

/**
 * True between a valid native Pack-1 title-dismissal reservation and the
 * MenuFrame install that owns the single strict BG08 restart. With
 * Approved ROP1-B109 disabled, the reservation stops/frees the live clip
 * (TitleFrame_KeyPressed 0x5e208) and only MenuFrame_SetElementFunc
 * (0x51f24) reloads it, so a pointerup unlock retry arriving in between
 * must not revive BG08 early (the install then stops/restarts it again).
 * Ownership is the title lane's canonical seam (screen/pack/menu/token/
 * gate; absent seam means no live owner — a reservation can only be
 * created by that same lane), and the hold ends once install begins
 * (`pending.loading`).
 * @param {any} c
 * @returns {boolean}
 */
function titleDismissInstallPending(c) {
  if (audioPatchEnabledCtx(c, 'ROP1-B109')) return false;
  if (c?.state?.title?.pendingNativeTitleDismiss?.loading === true) return false;
  return c?.api?.nativeTitleDismissOwnsInput?.() === true;
}

/**
 * Audio track control: app-owned, generation-guarded dispatch, bounded
 * ownership underneath. Same-track pending/blocked requests coalesce onto
 * the one current player (no per-tick WebMediaPlayer leak); only an
 * explicit user gesture ({ retry: true } via unlockAudio) recreates a
 * settled-blocked track. Async settlements resolve by audio intent
 * identity + notice freshness inside the owner, never by the unrelated
 * gameplay token, so a late rejection can neither clear a playing track
 * nor overwrite a newer action notice with a bogus blocked hint.
  * @param {any} c
  * @param {any} key
  * @param {any} token
  * @param {any} opts
 */
function ensureTrack(c, key, token, opts) {
  const audio = hostBucket(c, 'audio');
  const options = opts ?? {};
  const owner = laneOwner(c);
  if (!owner) return undefined;
  const session = c?.state?.session?.session ?? null;
  recordMutedMapSelection(c, audio, key, token, options);
  if (audio.muted || !c.gate?.isCurrent?.(token)) return undefined;
  // Approved ROP1-B58 / Approved ROP1-B75 (corrected by Approved ROP1-B245): an equal index with
  // a live clip continues, an equal index with a freed clip reloads at entry,
  // a different index reloads at entry.
  // Opcode18/loader9 (0x39600/0x3dee4) retains the sound-manager owner;
  // GameOver_load 0x3e644 and its Null callbacks make no music request.
  key = rankingTrackGuard(c, key, options);
  // Approved ROP1-B246 (S16-04): IDs 1 and 3..6 load their own clip
  // (0x5643c/0x564a0/0x5626c) and every ID reaches SM_PlayBg(1) 0x56274/0x56278.
  // IDs 1 and 3..6 become native room owners too whenever that selection is
  // the live kept clip; IDs 0/2 stay on the B110 inherited path and a released
  // clip keeps the old non-native reload.
  const nativeRoom = nativeRoomFor(c);
  rememberDisabledSelection(c, key);
  reserveNativeRoomForShow(c, key, token, options, nativeRoom, session);
  // MainFrame_ShowNotify 0x4e280 tail-calls ResumeSound 0x5c3c8 for every owner.
  // Under Approved ROP1-B95, a held player resumes in-place inside Show.
  // Only an unheld / actually released player waits for post-paint reload.
  if (heldShowBlocked(nativeRoom, session, options, owner)) return undefined;
  key = resolveNativeRoomKey(owner, nativeRoom, options, key);
  if (key === null || key === undefined) return undefined;
  // Strict title dismissal: hold activation retries until MenuFrame
  // install owns the single BG08 restart (non-retry install requests and
  // post-install retries are unaffected).
  if (options.retry === true && key === 'bgm:8' && titleDismissInstallPending(c)) return undefined;
  if (stopTrackRequest(c, audio, owner, key, nativeRoom)) return undefined;
  return startResolvedTrack(c, key, token, options, nativeRoom);
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} session
 * @param {boolean} roomProcess
 * @returns {boolean}
 */
function nativeMapBgmAllowed(c, token, session, roomProcess) {
  const audio = hostBucket(c, 'audio');
  const options = hostBucket(c, 'options');
  if (packIdOf(c) !== 1 || !c.gate?.isCurrent?.(token) || audio.muted || options.bgmEnabled !== true) {
    return false;
  }
  if (c?.state?.screen?.screen !== 'game' || !session || !laneOwner(c)) return false;
  if (!roomProcess && typeof c?.api?.isOptionsAudioHeld === 'function' && c.api.isOptionsAudioHeld()) {
    return false;
  }
  return true;
}

/**
 * S21-02: a Hide already queued behind a busy frame is backed by an early
 * hold-pause, so the frame tail must not restart the held clip.
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function hideQueuedBehindHold(c, owner) {
  return hostHandle(c, 'pack1FrameDelivery')?.pauseRequested === true && owner?.snapshot?.()?.held === true;
}

/**
 * CharSel OK installs GameFrame before the resumed timer can paint the
 * notebook (0x2fc04 -> 0x4b76c). Its Process checks BGM at0x3dd94, then
 * firstDraw plays at0x3ddb0, before Render; no menu receipt follows.
 * @param {any} c
 * @param {any} owner
 * @param {any} session
 * @param {any} token
 * @param {boolean} roomProcess
 * @returns {any}
 */
function takeNativeBgmResume(c, owner, session, token, roomProcess) {
  const frameLoop = frameLoopOf(c);
  if (!roomProcess || typeof frameLoop !== 'function') return undefined;
  const resumeBgm = frameLoop.nativeBgmResume;
  if (!resumeBgm || resumeBgm.session !== session || resumeBgm.request !== token) return undefined;
  if (c?.state?.chrome?.appHidden === true) return undefined;
  frameLoop.nativeBgmResume = null;
  return owner.finishBgmRender(resumeBgm.intent) ? resumeBgm.key : undefined;
}

/**
 * @param {any} c
 * @param {any} token
 * @param {boolean} [roomProcess]
 * @returns {void}
 */
function serviceNativeMapBgm(c, token, roomProcess = false) {
  const session = c?.state?.session?.session ?? null;
  if (!nativeMapBgmAllowed(c, token, session, roomProcess)) return;
  const owner = laneOwner(c);
  // S21-02: a Hide already queued behind a busy frame (pauseRequested) is
  // backed by an early hold-pause (held). The frame tail must not restart
  // the held clip while Hide is pending (native CheckPlayBGM 0x568c8 sees
  // the playing clip in the pre-Hide frame and does nothing; Stop at
  // HideNotify then silences). Delivered Show still resumes through
  // heldAtShow -> ensureTrack (Approved ROP1-B95).
  if (hideQueuedBehindHold(c, owner)) return;
  const resumeKey = takeNativeBgmResume(c, owner, session, token, roomProcess);
  // Internal loaded->ready starts bypass ensureTrack; CheckAndPlayBGM
  // 0x5c9f0 still enters PlayBgmSound 0x5c6c4 synchronously, so their
  // preparation also belongs to this Process/timer callback.
  const prepareBefore = typeof owner.nativeBgmPrepareProgress === 'function'
    ? owner.nativeBgmPrepareProgress() : null;
  owner.serviceNativeBgm({ roomProcess });
  if (resumeKey !== undefined) ensureTrack(c, resumeKey, token, { retry: true });
  queueNativeBgmPrepare(c, token, prepareBefore);
  const snap = owner.snapshot();
  const audio = hostBucket(c, 'audio');
  audio.playingBgmKey = snap.bgmKey;
  audio.bgmPlayOk = snap.ok;
}

/**
 * @param {any} c
 * @param {number} soundId
 * @returns {any}
 */
function sfxEntry(c, soundId) {
  const manifest = c?.state?.assets?.manifest ?? null;
  if (!manifest || !Number.isInteger(soundId)) return null;
  const audio = audioConfigOf(c) ?? { sfxPrefix: 'snd/_S_EFF_', pad: 2, extension: '.ogg' };
  return manifest.audioByName.get(
    `${audio.sfxPrefix}${String(soundId).padStart(audio.pad ?? 2, '0')}${audio.extension ?? '.ogg'}`,
  ) || null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function preloadNativeEffectSounds(c) {
  if (packIdOf(c) !== 1) return;
  const owner = laneOwner(c);
  if (!owner) return;
  // SM_soundMgrInit -> LoadEffectSound creates/loads ids 0..10 before
  // title interaction. Start URL-backed loads once the manifest exists;
  // do not block splash/title on browser audio readiness.
  owner.preloadSfx(Array.from({ length: NATIVE_EFFECT_HANDLES }, (_, id) => sfxEntry(c, id)?.src));
}

/** S07-02: TitleFrame_SetElementFunc 0x5dd90-0x5dd94 loads clip 8 from the
 *  local VFS (SM_loadBgSoundClip(8) -> LoadBGMSound 0x5c8f4), so the first
 *  title frame never waits on a fetch; the port's title music is an HTTP
 *  download, so its bytes start buffering during the splash (fire-and-
  * @param {any} c
 *  forget, like preloadNativeEffectSounds) and every failure is swallowed. */
function preloadNativeTitleBgm(c) {
  if (packIdOf(c) !== 1) return;
  // LoadBGMSound 0x5c8f4 returns early when _bBgmSound == 0 (0x5c924..0x5c92c);
  // a stored BGM OFF must not start the 801 KB title download.
  const hostOptions = hostBucket(c, 'options');
  if (typeof hostOptions.bgmEnabled !== 'undefined' && hostOptions.bgmEnabled !== true) return;
  const manifest = c?.state?.assets?.manifest ?? null;
  const entry = manifest ? bgmAudio(manifest, 8, audioConfigOf(c)) : null;
  if (!entry?.src) return;
  const owner = laneOwner(c);
  if (typeof owner?.preloadBgm !== 'function') return;
  try { owner.preloadBgm('bgm:8', entry.src); } catch { /* expected: prefetch is best-effort */ }
}

/** One-shot effect sound: verified snd names only, never invented. Runs
 *  on the independent capped SFX lifecycle: it shares neither the BGM
 *  guard nor the BGM element, so SFX traffic can never invalidate BGM
  * @param {any} c
  * @param {any} soundId
  * @param {any} token
 *  completion, and ended/failed players are released. */
function playEffectSound(c, soundId, token) {
  const audio = hostBucket(c, 'audio');
  const options = hostBucket(c, 'options');
  if (audio.muted || !c.gate?.isCurrent?.(token)) return;
  // Approved ROP1-B51 (S15-10): The APK ignores effect-off during playback; the port gates Pack1 menu and game effects.
  if (SFX_GATED_BY_SFX_OPTION && packIdOf(c) === 1 && audioPatchEnabledCtx(c, 'ROP1-B51')
    && options.sfxEnabled !== true) {
    audioPatchFiredCtx(c, 'ROP1-B51', 'audio:sfx-option-gate', { soundId });
    return;
  }
  const entry = sfxEntry(c, soundId);
  if (!entry) {
    notifyHost(c, `효과음 ${soundId}번 자료가 없습니다.`);
    return;
  }
  laneOwner(c)?.playSfx(entry.src);
}

/** MiniGame_LoadRes 0x56274/0x56278 reserves the retained index for 0/2;
  * @param {any} c
  * @param {any} id
 *  their missing clip is restored by CheckPlayBGM on later frame tails. */
function pack1MinigameTrackKey(c, id) {
  const owner = laneOwner(c);
  if (id === 0 || id === 2) return owner?.snapshot().nativeRoomKey ?? null;
  if (id === 1) return 'bgm:3';
  if (Number.isInteger(id) && id >= 3 && id <= 6) return 'bgm:2';
  return 'stop';
}

/**
 * @param {any} c
 * @returns {string | null}
 */
function titleTrackKeyAtHost(c) {
  // NetMenu_OnMsgOpen0x58708 frees the clip; exit also has no live player.
  if (packIdOf(c) === 1
    && (c?.state?.terminal?.rankingOverlay || c?.state?.terminal?.exitOverlay)) return 'stop';
  const titleMenu = c?.state?.title?.titleMenu ?? null;
  const key = titleMenu ? titleTrackKeyForView(titleMenu.state.view, c) : 'bgm:8';
  return key === null ? (c?.state?.audio?.playingBgmKey ?? null) : key;
}

/**
 * MiniGame_LoadRes 0x561d0 selects the minigame's own clip (ID1 ->
 * SM_loadBgSoundClip(3) at 0x56438/0x5643c; ID3 ->
 * SM_loadBgSoundClip(2) at 0x5649c/0x564a0; IDs 4..6 ->
 * SM_loadBgSoundClip(2) at 0x56268/0x5626c) and MiniGame_ShowNotify
 * 0x53b40/0x53b44 replays that retained index through SM_PlayBg(1).
 * No minigame callback selects the stale room/script track; IDs 0/2
 * keep the inherited room clip. A mute/unmute retry must not replace
 * the owned selection with lastSnap's script value.
 * loadResource 0x5062c selects the map header independently of C0's
 * script selection. Loader9 carries that native clip into GameOver.
 * @param {any} c
 * @param {any} lastSnap
 * @returns {string | null}
 */
function gameTrackKeyAtHost(c, lastSnap) {
  const mg = c?.state?.minigame?.mg ?? null;
  if (packIdOf(c) === 1 && mg
    && (mg.id === 1 || (Number.isInteger(mg.id) && mg.id >= 3 && mg.id <= 6))) {
    return pack1MinigameTrackKey(c, mg.id);
  }
  if (packIdOf(c) === 1) {
    const key = laneOwner(c)?.snapshot?.().nativeRoomKey;
    if (key !== undefined) return key;
  }
  return trackKeyFor(lastSnap);
}

/**
 * @param {any} c
 * @returns {string | null}
 */
function desiredTrackKey(c) {
  // Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and TitleFrame_Finalize 0x5e1dc stop and free BG08 before MenuFrame reloads it at 0x51f24; pack 1 keeps a live BG08 playing across title dismissal.
  const screen = c?.state?.screen?.screen ?? null;
  if (screen === 'title') return titleTrackKeyAtHost(c);
  if (screen === 'game') {
    const lastSnap = c?.state?.session?.lastSnap ?? null;
    if (lastSnap) return gameTrackKeyAtHost(c, lastSnap);
  }
  return null;
}

/**
 * @param {any} c
 * @returns {{ live: boolean, held: boolean }}
 */
function titleClip8Snapshot(c) {
  const snap = laneOwner(c)?.snapshot?.();
  return {
    live: snap?.bgmKey === 'bgm:8' && (snap.ok === true || snap.pending === true),
    held: snap?.bgmKey === 'bgm:8' && snap.held === true,
  };
}

/**
 * _iBgIdx==8 && _bBgmPlaying: skip SM_loadBgSoundClip 0x51f28 and
 * SM_PlayBg 0x51f30.
 * @param {any} c
 * @param {string} key
 * @param {boolean} nativeGuestInput
 * @returns {boolean}
 */
function keepTitleClip8(c, key, nativeGuestInput) {
  const keepClip = audioPatchEnabledCtx(c, 'ROP1-B94') && audioPatchEnabledCtx(c, 'ROP1-B109');
  if (!keepClip || packIdOf(c) !== 1) return false;
  let clip = { live: false, held: false };
  try {
    clip = titleClip8Snapshot(c);
  } catch { /* expected: a detached harness may omit the owner snapshot */ }
  if (clip.live) {
    audioPatchFiredCtx(c, 'ROP1-B94', 'audio:title-main-keep-live', { key });
    audioPatchFiredCtx(c, 'ROP1-B109', 'audio:title-dismiss-keep-live', { key });
    return true;
  }
  if (clip.held && audioPatchEnabledCtx(c, 'ROP1-B95')) {
    // Approved ROP1-B95 (S16-02): a clip held across hide/show inside Options resumes in place instead of reloading from 0:00.
    ensureTrack(c, key, c?.state?.session?.request, { retry: true, nativeShow: true, nativeGuestInput });
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @returns {void}
 */
function restartTitleClip8(c) {
  try {
    laneOwner(c)?.stopBgm();
    const audio = hostBucket(c, 'audio');
    audio.playingBgmKey = 'stop';
    audio.bgmPlayOk = true;
  } catch { /* expected: restart is best-effort */ }
}

/**
 * Request title music for a new destination view. The title->main
 * handoff RESTARTS clip 8 from offset 0: TitleFrame_KeyPressed 0x5e208
 * calls SM_StopSound before loader4, then MenuFrame_SetElementFunc
 * 0x51f24-0x51f30 reloads clip 8 and plays it. A plain
 * ensureTrack('bgm:8') would coalesce with the already-playing clip 8
 * (audio owner startBgm coalesces same-key players), so stop first.
 * Called only on actual view transitions, never per frame.
 * MenuFrame_SetElementFunc 0x51f24 would reload on every install; pack 1
 * keeps the clip when it is already playing (Approved ROP1-B94 / ROP1-B109).
 */
// Approved ROP1-B94 (S16-01): the APK reloads BG08 from 0:00 on every MenuFrame install; the port keeps a live playing clip 8.
// Approved ROP1-B159 (S16-V01): MenuFrame_SetElementFunc 0x51f28 / LoadBGMSound 0x5c950 overwrite _pBgmClip without freeing the old clip; the port's audio owner releases every replaced element instead.
/**
 * @param {any} c
 * @param {any} prevView
 * @param {any} nextView
 * @param {any} opts
 * @returns {any}
 */
function syncTitleDestinationMusic(c, prevView, nextView, opts) {
  if (prevView === nextView) return;
  if (c?.state?.screen?.screen !== 'title' || !c?.state?.title?.titleMenu) return;
  const key = titleTrackKeyForView(nextView, c);
  if (key === null) return;
  const options = opts ?? {};
  const nativeGuestInput = options.nativeGuestInput
    ?? (options.nativeKeyCallback === true
      ? true
      : !(c?.state?.title?.titlePaintBusy === true));
  if (nextView === 'main' && key === 'bgm:8') {
    if (keepTitleClip8(c, key, nativeGuestInput)) return;
    restartTitleClip8(c);
  }
  ensureTrack(c, key, c?.state?.session?.request, { ...options, nativeGuestInput });
}

/**
 * Native destination track for a mapEnter effect: the map header's musicId,
 * overridden by later C0 bgm effects before the next mapEnter.
 * @param {any} c
 * @param {any[]} effects
 * @param {any} entry
 * @returns {string | null}
 */
function nativeMapBgmKey(c, effects, entry) {
  const session = c?.state?.session?.session ?? null;
  const maps = c?.state?.assets?.maps ?? null;
  const map = session?.mapsById?.get(entry.mapId) ?? maps?.get(entry.mapId);
  let id = map?.musicId;
  // Native onMsgMapEvent evaluates destination C0 before testing _bgmIdx.
  // VM emits mapEnter before those C0 effects; never use the old map's stash.
  for (let i = effects.indexOf(entry) + 1; i < effects.length; i += 1) {
    const effect = effects[i];
    if (effect?.type === 'mapEnter') break;
    if (effect?.type === 'bgm' && effect.mapId === entry.mapId) {
      id = effect.enabled === 0 ? 255 : effect.bgmId;
    }
  }
  return Number.isInteger(id) && id >= 0 && id < 255 ? `bgm:${id}` : null;
}

/**
 * @param {any} c
 * @param {any} options
 * @param {any} unlockRef
 * @returns {void}
 */
function unlockAudioRequest(c, options, unlockRef) {
  const unmute = options?.unmute === true;
  // While the options owner holds playback, generic-gesture unlocks
  // restart nothing (native holds music across the option session; the
  // direct ack is EFF04). Music resumes on options close instead.
  // S16-02: host mute is output-only, but only the actual host unmute
  // (toggleSoundMuted) may restart a B96-kept clip here; an ordinary
  // trusted gesture never does — OptionMenu_OnMsgOpen 0x5a930 freed the
  // clip and Approved ROP1-B96 keeps it, so an ordinary Options gesture
  // is no fresh music request.
  // GATE-T01: a clip actually freed at the Options boundary clears
  // optionsKeptClip (stopBgmPlayback nativeFree / BGM OFF), so it stays
  // silent until close. A muted room entry leaves no Options free (its
  // owner bgmKey 'stop' comes from the entry release, not optionsKeptClip),
  // so its selected room key still restarts on unmute.
  if (typeof c?.api?.isOptionsAudioHeld === 'function' && c.api.isOptionsAudioHeld()) {
    const secondary = c?.state?.secondary?.secondary ?? null;
    const keptClip = secondary !== null && secondary.kind === 'options' && secondary.optionsKeptClip === true;
    const bgmOn = c?.state?.options?.bgmEnabled === true;
    if (!(unmute && keptClip && bgmOn)) return;
  }
  // A generic unlock gesture retries playback without clearing the guest
  // callback hold. The original guest hold remains active across replacement
  // attempts and releases only after the active preparation settles.
  // The existing user-gesture policy: only a real gesture retries a
  // settled-blocked track (background ticks merely coalesce onto it).
  ensureTrack(c, desiredTrackKey(c), c?.state?.session?.request, {
    retry: true,
    nativeGuestInput: unlockRef.nativeGuestInput === true,
  });
}

/* ------------------------------------------------------------------------- *
 * First-gesture shell hooks (R20 fullscreen + R60 audio unlock).
 * ------------------------------------------------------------------------- */

/** @type {WeakMap<object, { done: boolean, activate: any }>} */
const firstGestureStatesByContext = new WeakMap();
/** @type {WeakMap<object, { done: boolean, activate: any }>} */
const firstGestureStatesByOwner = new WeakMap();
const FIRST_GESTURE_FALLBACK_STATE = { done: false, activate: null };

/**
 * Resolve the per-context (or per-owner) first-gesture latch. Keeping this
 * state off the module-level installer function stops independent host
 * instances in one process from sharing a disposed owner's activation.
 * @param {any} owner
 * @param {any} [context]
 * @returns {{ done: boolean, activate: any }}
 */
function firstGestureStateFor(owner, context = null) {
  if (context && typeof context === 'object') {
    let state = firstGestureStatesByContext.get(context);
    if (!state) {
      state = { done: false, activate: null };
      firstGestureStatesByContext.set(context, state);
    }
    return state;
  }
  if (owner && typeof owner === 'object') {
    let state = firstGestureStatesByOwner.get(owner);
    if (!state) {
      state = { done: false, activate: null };
      firstGestureStatesByOwner.set(owner, state);
    }
    return state;
  }
  return FIRST_GESTURE_FALLBACK_STATE;
}

/**
 * Resolve the document a first-gesture hook binds, preferring the injected
 * host context over process globals that a restricted sandbox may omit.
 * @param {any} context
 * @returns {any}
 */
function resolveGestureDoc(context) {
  try {
    return context?.doc ?? context?.document ?? context?.runtime?.document
      ?? (typeof document !== 'undefined' ? document : null);
  } catch {
    /* expected: a restricted sandbox may reject global DOM reads */
    return null;
  }
}

/**
 * Resolve the window a first-gesture hook reads matchMedia from.
 * @param {any} context
 * @returns {any}
 */
function resolveGestureWin(context) {
  try {
    return context?.win ?? context?.window ?? context?.runtime?.window
      ?? (typeof window !== 'undefined' ? window : null);
  } catch {
    /* expected: a restricted sandbox may reject global DOM reads */
    return null;
  }
}

/**
 * @param {any} win
 * @returns {boolean} whether `win` advertises a coarse pointer
 */
function isCoarsePointerWin(win) {
  try {
    const media = win && typeof win.matchMedia === 'function'
      ? win.matchMedia('(pointer: coarse)')
      : null;
    return !!media && media.matches === true;
  } catch {
    /* expected: matchMedia is best-effort */
    return false;
  }
}

/**
 * Detach the first-gesture listeners installed for one host registration.
 * @param {any} doc
 * @param {{ onActivation: (event: any) => void, onKeydown: () => void, onFullscreenChange: () => void }} handlers
 * @returns {void}
 */
function removeGestureListeners(doc, handlers) {
  for (const [type, listener] of [
    ['pointerup', handlers.onActivation],
    ['click', handlers.onActivation],
    ['keydown', handlers.onKeydown],
    ['fullscreenchange', handlers.onFullscreenChange],
  ]) {
    try { doc.removeEventListener(type, listener); } catch { /* expected: listener teardown is best-effort */ }
  }
}

/**
 * Bind the first-gesture listeners on `doc` and publish the activation seam
 * on the host's own state. The host cleanup detaches this registration.
 * @param {any} doc
 * @param {{ done: boolean, activate: any }} state
 * @param {any} context
 * @param {{ onActivation: (event: any) => void, onKeydown: () => void, onFullscreenChange: () => void }} handlers
 * @returns {void}
 */
function registerGestureListeners(doc, state, context, handlers) {
  const { onActivation, onKeydown, onFullscreenChange } = handlers;
  state.activate = onActivation;
  try { doc.addEventListener('pointerup', onActivation); } catch { /* expected: best-effort */ }
  try { doc.addEventListener('click', onActivation); } catch { /* expected: best-effort */ }
  try { doc.addEventListener('keydown', onKeydown); } catch { /* expected: best-effort */ }
  try { doc.addEventListener('fullscreenchange', onFullscreenChange); } catch { /* expected: best-effort */ }
  try {
    context?.addCleanup?.(() => {
      removeGestureListeners(doc, handlers);
      state.done = false;
      state.activate = null;
    });
  } catch {
    /* expected: cleanup registration is best-effort */
  }
}

/**
 * First-gesture shell hooks (R20 fullscreen + R60 audio unlock).
 *
 * The original runs immersive sticky fullscreen with a HARD per-title
 * orientation lock (MainActivity.enterImmersiveMode / screenOrientation=1
 * for games 1..3, =0 landscape for game 4); browsers need a trusted
 * gesture for that. On a coarse-pointer device (matchMedia
 * ('(pointer: coarse)')) every trusted pointerup/click/keydown attempts
 * fullscreen + the PACK's orientation lock, and FACT 2 keeps the attempt
 * armed until it lands: the latch (isOrientationLockHeld) closes only on
 * a proven lock acceptance, and user gestures re-attempt it (S24-V02:
 * background events never request fullscreen; iOS has no
 * orientation.lock at all, so an unsupported/rejected lock must never
 * burn the retry). A fullscreen
 * REQUEST stays one-per-fullscreen-cycle (toggleFullscreen is a toggle;
 * a blind repeat would EXIT an active fullscreen), re-armed when
 * fullscreen is lost. Desktop keeps the F alias only. Never an in-frame
 * icon (native-frame-only-shell-boundary-review.md).
 *
 * Audio (R60): pointerup/click are activation-triggering events (a touch
 * pointerdown is not, per the HTML user-activation model), so every
 * trusted pointerup/click also runs unlockAudio() — overlay DOM button
 * activations (title rows, notebook, choice, acquisition) reach it through
 * the document-level click delegate. The existing pointerdown/keydown
 * paths are untouched. Registered once per host context from inside
 * createAudioOwner; no-ops without a DOM (unit sandboxes).
 *
 * @param {any} owner
 * @param {any} [context]
 * @returns {boolean}
 */
function installFirstGestureHooks(owner, context = null) {
  const gestureState = firstGestureStateFor(owner, context);
  if (gestureState.done === true) return false;
  const doc = resolveGestureDoc(context);
  if (!doc || typeof doc.addEventListener !== 'function') return false;
  const win = resolveGestureWin(context);
  const coarse = isCoarsePointerWin(win);
  // FACT 2 (retry design): the success latch is the MODULE-level
  // orientationLockHeld (set only on a proven lock acceptance), so a
  // rejection never burns the attempt. The fullscreen REQUEST stays
  // one-per-cycle (toggleFullscreen toggles: a repeat while active would
  // EXIT); it re-arms whenever fullscreen is lost. unlockAudio() above is
  // untouched and independent: every gesture unlocks audio even when the
  // immersive path is unsupported (iOS).
  let fullscreenRequested = false;
  // The success latch lives at module scope (orientationLockHeld, set only
  // inside lockScreenOrientation/toggleFullscreen on a proven acceptance).
  // Read it defensively so the extracted gesture-hook sandbox (which omits
  // the module symbols) never throws — there the immersive attempt just
  // runs once per fullscreen cycle, exactly as before.
  const lockLatched = () => {
    try {
      return context?.api?.isOrientationLockHeld?.() === true;
    } catch {
      /* expected: orientation latch is best-effort */
      return false;
    }
  };
  const fullscreenActive = () => {
    try {
      return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
    } catch {
      /* expected: fullscreen state is best-effort */
      return false;
    }
  };
  const attemptImmersive = () => {
    if (!coarse || lockLatched()) return;
    try {
      if (fullscreenActive()) {
        const held = context?.api?.lockActiveOrientation?.();
        if (held && typeof held.catch === 'function') held.catch(() => {});
        return;
      }
      if (fullscreenRequested) return;
      fullscreenRequested = true;
      // S24-V02 / BUG-15: all packs obey browser user-gesture rules — automatic
      // fullscreen attempts run only inside trusted user gestures, pass
      // { silent: true } so denials never clobber #status, and stay latched
      // once-per-cycle until fullscreen actually exits.
      const done = context?.api?.toggleFullscreen?.({ silent: true }); // locks the pack orientation on entry
      if (done && typeof done.then === 'function') {
        done.then(() => {}, () => {});
      }
    } catch { /* expected: best-effort: retries stay armed */ }
  };
  /**
   * @param {any} event
   * @returns {any}
   */
  const onActivation = (event) => {
    try {
      if (event && event.isTrusted === false) return;
    } catch { /* expected: trust check is best-effort */ }
    try {
      if (owner && typeof owner.resumeAudio === 'function') owner.resumeAudio();
    } catch { /* expected: graph resume is best-effort */ }
    try {
      const laneContext = context ?? AUDIO_LANES.current()?.c ?? null;
      const unlock = laneContext?.api?.unlockAudio;
      if (typeof unlock === 'function') unlock();
    } catch { /* expected: unlock is best-effort */ }
    attemptImmersive();
  };
  // Keyboard keeps its existing unlock paths; the hook only adds the
  // immersive attempt on coarse-pointer devices (armed until the
  // orientation lock actually lands — FACT 2).
  const onKeydown = () => {
    attemptImmersive();
  };
  // FACT 2 + S24-V02 + BUG-15: fullscreen is requested only inside a user
  // gesture (pointerup/click/keydown above) across all six packs.
  // visibilitychange / orientationchange never request fullscreen, and
  // fullscreenchange only re-arms the once-per-cycle request latch on exit
  // or re-asserts the orientation lock while fullscreen remains active.
  const onFullscreenChange = () => {
    try {
      if (!fullscreenActive()) fullscreenRequested = false;
      else {
        const held = context?.api?.lockActiveOrientation?.();
        if (held && typeof held.catch === 'function') held.catch(() => {});
      }
    } catch { /* expected: best-effort */ }
  };
  // A handled native Enter suppresses the browser click; reuse its
  // activation callback with the original event and trust check.
  registerGestureListeners(doc, gestureState, context, { onActivation, onKeydown, onFullscreenChange });
  gestureState.done = true;
  return true;
}

/* ------------------------------------------------------------------------- *
 * Native load-barrier audio seams.
 * ------------------------------------------------------------------------- */

/**
 * @param {any} c
 * @returns {any}
 */
function nativeFrameLoadOwnerOf(c) {
  if (packIdOf(c) !== 1) return null;
  const screen = c?.state?.screen?.screen ?? null;
  if (screen === 'game') return c?.state?.session?.session ?? null;
  if (screen === 'title') return NATIVE_TITLE_FRAME_LOAD_OWNER;
  return null;
}

/**
 * Open (or reuse) the native input hold for a guest callback that is about
 * to reach PlayBgmSound.
 * @param {any} c
 * @param {any} frameLoop
 * @param {boolean} guestInput
 * @param {boolean} timerBusy
 * @returns {{ hold: any, createdHold: boolean }}
 */
function openNativeInputHold(c, frameLoop, guestInput, timerBusy) {
  const frame = hostHandle(c, 'pack1FrameDelivery');
  const guestCallback = guestInput === true || frame?.delivering === 'key' || frame?.delivering === 'touch';
  let hold = timerBusy ? null : (frameLoop.nativeInputHold ?? null);
  if (hold && hold.frame !== frame) hold = null;
  if (timerBusy || hold) return { hold, createdHold: false };
  // No timer frame is open: only a native guest input callback
  // (nativeKeyHandleEvent 0x653d4 / nativeTouchHandleEvent 0x65378) holds
  // midas_mutex across PlayBgmSound. Host-only seams outside guest input
  // must not acquire pack1FrameDelivery.
  if (!guestCallback) return { hold: null, createdHold: false };
  if (!frame || frame.busy || frame.pauseRequested || frame.guestPaused) {
    return { hold: null, createdHold: false };
  }
  let holdOwner;
  try { holdOwner = frame.begin(); } catch { return { hold: null, createdHold: false }; }
  hold = { frame, owner: holdOwner, prepare: null };
  frameLoop.nativeInputHold = hold;
  return { hold, createdHold: true };
}

/**
 * Release the input hold when the active media preparation settles. A later
 * request in the same callback owns the release, so only the newest task
 * releases the frame.
 * @param {any} frameLoop
 * @param {any} hold
 * @param {any} mediaTask
 * @param {() => void} releaseHold
 * @returns {void}
 */
function attachNativeInputHoldRelease(frameLoop, hold, mediaTask, releaseHold) {
  hold.prepare = mediaTask;
  const done = () => {
    if (frameLoop.nativeInputHold !== hold || hold.prepare !== mediaTask) return;
    releaseHold();
  };
  Promise.resolve(mediaTask).then(done, done);
}

/**
 * Resolve the barrier seams a Pack-1 BGM preparation needs.
 * @param {any} c
 * @returns {{ frameLoop: any, queueLoad: any, owner: any, ownerRef: any } | null}
 */
function nativeBgmPrepareSeam(c) {
  if (packIdOf(c) !== 1) return null;
  const frameLoop = frameLoopOf(c);
  if (typeof frameLoop !== 'function') return null;
  const queueLoad = c?.api?.queueNativeFrameLoad;
  const owner = laneOwner(c);
  if (typeof queueLoad !== 'function' || !owner
    || typeof owner.nativeBgmPrepareProgress !== 'function') return null;
  const ownerRef = nativeFrameLoadOwnerOf(c);
  if (!ownerRef) return null;
  return { frameLoop, queueLoad, owner, ownerRef };
}

/** PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c music branch 0x62b9c ->
 *  clipPlayMusic 0x65ef4 -> AudioBridge.playMusic (classes.dex 0x3bbd4)
 *  builds a new MediaPlayer and runs prepare 0x3bc84/start 0x3bc8a inside the
 *  guest's JNI call, so the callback that requested a new clip cannot finish
 *  before the clip starts. The browser clip prepares asynchronously: add this
 *  attempt's settlement to the owning frame's load barrier. A refused autoplay
 *  settles as a failed attempt (never a stall).
 *
 *  pack1GuestInput (S16-V01): a key/touch callback reaches PlayBgmSound from
 *  its own guest entry (nativeKeyHandleEvent 0x653d4 takes midas_mutex at
 *  0x653f8, runs handleCletEvent 0x6540c, unlocks only at 0x65418), not from
 *  timerCB 0x56874. Outside the timer callback this function opens the same
 *  busy frame: later key-up/input stays queued and the next Process/Render
  * @param {any} c
  * @param {any} token
  * @param {any} [prepareAtStart]
  * @param {any} [guestInput]
 *  waits for the preparation, as the native mutex does. */
function queueNativeBgmPrepare(c, token, prepareAtStart = undefined, guestInput = false) {
  const seam = nativeBgmPrepareSeam(c);
  if (!seam) return null;
  const { frameLoop, queueLoad, owner, ownerRef } = seam;
  const timerBusy = frameLoop?.nativeTimer?.busy === true;
  const gate = openNativeInputHold(c, frameLoop, guestInput, timerBusy);
  const hold = gate.hold;
  if (!timerBusy && !hold) return null;
  const releaseHold = () => {
    if (!hold) return;
    if (frameLoop.nativeInputHold === hold) frameLoop.nativeInputHold = null;
    try { hold.frame.finish(hold.owner); } catch { /* expected: frame teardown */ }
  };
  const prepare = owner.nativeBgmPrepareProgress();
  // A clip that was already preparing when this callback started is replayed
  // by MC_mdaPlay 0x62b5c's live-handle branch, not prepared again.
  const before = prepareAtStart !== undefined
    ? prepareAtStart
    : (c?.state?.screen?.nativeFramePrepareAtStart ?? null);
  if (!prepare || prepare === before) {
    if (gate.createdHold) releaseHold();
    return null;
  }
  // S21-01: media is attempt-scoped. A retry retires the cancelled attempt
  // from the barrier; only the active preparation blocks the owning frame.
  // The logical media task follows the newest attempt, so an input hold
  // opened for a play() suspended across Hide releases when the replacement
  // settles (not when the abandoned promise eventually does, if ever).
  const task = queueLoad(ownerRef, token, prepare, { media: true });
  const nativeFrameLoad = c?.state?.screen?.nativeFrameLoad ?? null;
  const mediaTask = nativeFrameLoad?.activeMedia?.task ? nativeFrameLoad.activeMedia.task : prepare;
  if (hold) attachNativeInputHoldRelease(frameLoop, hold, mediaTask, releaseHold);
  return task;
}

/** Release an input callback's busy frame without a settlement. Browser
 *  suspension can leave a play() promise pending forever (the queued
 *  HideNotify cannot run behind the held frame); the native mutex has no
  * @param {any} c
 *  such state. Called only at a real app-hide boundary. */
function releaseNativeInputHold(c) {
  const frameLoop = frameLoopOf(c);
  if (typeof frameLoop !== 'function' || !frameLoop) return false;
  const hold = frameLoop.nativeInputHold;
  if (!hold) return false;
  frameLoop.nativeInputHold = null;
  try { hold.frame.finish(hold.owner); } catch { /* expected: frame teardown */ }
  return true;
}

/* ------------------------------------------------------------------------- *
 * Lane installer.
 * ------------------------------------------------------------------------- */

/**
 * @param {any} c
 * @returns {any}
 */
function resolveCreatePlayer(c) {
  const port = c?.ports?.createPlayer;
  if (typeof port === 'function') return /** @type {(src: any) => any} */ ((src) => port(src));
  return /** @type {(src: any) => any} */ ((src) => new Audio(src));
}

/**
 * Install the Pack-1 audio lane on host context `c`: builds the bounded
 * owner, registers the host seams on `c.api`, and returns the installed
 * API. The installer is idempotent per context (a second call replaces the
 * owner and the seams).
 * @param {any} c
 * @returns {any}
 */
export function installRop1AudioLane(c) {
  if (!c || typeof c !== 'object') return null;
  // Ensure the shared state buckets this lane mirrors are addressable.
  hostBucket(c, 'audio');
  hostBucket(c, 'chrome');
  hostBucket(c, 'options');
  hostBucket(c, 'screen');
  const owner = createAudioOwner({
    createPlayer: resolveCreatePlayer(c),
    /** @param {any} message */
    notify: (message) => notifyHost(c, message),
    noticeSeqOf: () => hostBucket(c, 'chrome').noticeSeq ?? 0,
    createAudioContext: typeof c?.ports?.createAudioContext === 'function'
      ? c.ports.createAudioContext : undefined,
    nativeSoundPool: packIdOf(c) === 1,
    frameLoopOf: () => frameLoopOf(c),
    c,
  });
  /**
   * @param {any} options
   * @returns {any}
   */
  const unlock = (options) => unlockAudioRequest(c, options ?? {}, unlock);
  unlock.nativeGuestInput = false;
  const api = {
    /** @param {any} key @param {any} token @param {any} opts */
    ensureTrack: (key, token, opts) => ensureTrack(c, key, token, opts),
    /** @param {any} token @param {any} roomProcess */
    serviceNativeMapBgm: (token, roomProcess) => serviceNativeMapBgm(c, token, roomProcess),
    /** @param {any} soundId @param {any} token */
    playEffectSound: (soundId, token) => playEffectSound(c, soundId, token),
    /** @param {any} soundId */
    sfxEntry: (soundId) => sfxEntry(c, soundId),
    preloadNativeEffectSounds: () => preloadNativeEffectSounds(c),
    preloadNativeTitleBgm: () => preloadNativeTitleBgm(c),
    desiredTrackKey: () => desiredTrackKey(c),
    trackKeyFor,
    titleTrackKeyForView,
    createAudioOwner,
    createAudioGuard,
    isAutoplayBlockError,
    releaseAudioElement,
    mediaErrorOf,
    /** @param {any} prevView @param {any} nextView @param {any} opts */
    syncTitleDestinationMusic: (prevView, nextView, opts) => syncTitleDestinationMusic(c, prevView, nextView, opts),
    /** @param {any} effects @param {any} entry */
    nativeMapBgmKey: (effects, entry) => nativeMapBgmKey(c, effects, entry),
    /** @param {any} id */
    pack1MinigameTrackKey: (id) => pack1MinigameTrackKey(c, id),
    unlockAudio: unlock,
    /** @param {any} gestureOwner */
    installFirstGestureHooks: (gestureOwner) => installFirstGestureHooks(gestureOwner, c),
    /** @param {any} event */
    activateFirstGesture: (event) => firstGestureStateFor(owner, c).activate?.(event),
    /** @param {any} token @param {any} prepareAtStart @param {any} guestInput */
    queueNativeBgmPrepare: (token, prepareAtStart, guestInput) => queueNativeBgmPrepare(c, token, prepareAtStart, guestInput),
    releaseNativeInputHold: () => releaseNativeInputHold(c),
    getAudioOwner: () => owner,
    audioOwnerMarkNativeRoomReturn: () => markNativeRoomReturn(owner),
  };
  registerRop1LaneApi(c, api);
  if (c.api && typeof c.api === 'object') c.api.audioOwner = owner;
  if (c.runtime && typeof c.runtime === 'object') c.runtime.audioOwner = owner;
  AUDIO_LANES.set(c, { c, owner, api });
  return api;
}
