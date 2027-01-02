// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — host track selection (`ensureTrack`, native map BGM) and the audio-owner factory.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { bgmAudio } from '../../../../resources/assets.js';
import {
  isAutoplayBlockError,
  hostBucket,
  hostHandle,
  packIdOf,
  audioConfigOf,
  audioPatchEnabledCtx,
  audioPatchFiredCtx,
  policyContextOf,
  laneOwner,
  frameLoopOf,
  notifyHost,
} from './shared.js';
import {
  createAudioOwnerState,
  resumeAudioGraph,
  setVolume,
  stopBgm,
  pauseBgm,
  deferBgmToRender,
  finishBgmRender,
  nativeBgmPrepareProgress,
  nativeBgmPrepareLogicalProgress,
  suspendNativeBgmPrepare,
  nativeBgmPrepareSuspended,
  preloadBgm,
  snapshot,
} from './owner-core.js';
import {
  carriesLiveBgm,
  markRoomTransition,
  markNativeRoomReturn,
  rememberNativeBgm,
  reserveNativeBgm,
} from './bgm-room.js';
import { serviceNativeBgm, startBgm } from './bgm-playback.js';
import { preloadSfx, playSfx, setMuted, resetSession } from './sfx.js';
import { installFirstGestureHooks } from './gestures.js';
import { queueNativeBgmPrepare } from './native-prepare.js';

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
export function rememberSelectionFromManifest(c, key) {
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
export function minigameRoomKeyFor(owner, mg) {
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
export function minigameKeepsLiveRoom(c, owner, mg) {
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
export function nativeRoomFor(c) {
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
export function reserveMinigameRoom(c, key, token, session) {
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
export function recordMutedMapSelection(c, audio, key, token, options) {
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
export function reserveNativeRoomForShow(c, key, token, options, nativeRoom, session) {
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
export function startResolvedTrack(c, key, token, options, nativeRoom) {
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
export function rememberDisabledSelection(c, key) {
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
export function rankingTrackGuard(c, key, options) {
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
export function heldShowBlocked(nativeRoom, session, options, owner) {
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
export function resolveNativeRoomKey(owner, nativeRoom, options, key) {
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
export function stopTrackRequest(c, audio, owner, key, nativeRoom) {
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
export function titleDismissInstallPending(c) {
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
export function ensureTrack(c, key, token, opts) {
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
export function nativeMapBgmAllowed(c, token, session, roomProcess) {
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
export function hideQueuedBehindHold(c, owner) {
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
export function takeNativeBgmResume(c, owner, session, token, roomProcess) {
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
export function serviceNativeMapBgm(c, token, roomProcess = false) {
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
