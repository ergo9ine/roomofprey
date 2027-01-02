// @ts-check
/* RoP2 host ADAPTER — AUDIO executor (the ONLY Web Audio / HTMLAudioElement
 *  touchpoint for game pack 2).
 *
 * Executes the intents of the pure policy reducer src/game/rop2/audio.js
 * (`{play:'bgm',id,loop:0|1}` / `{stop:'bgm'}` / `{play:'sfx',id}`) against
 * served paths from src/resources/rop2/audio-manifest.js. The reducer state
 * lives INSIDE this adapter; the wiring job only feeds events (map/opcode/
 * title/menu/cue/minigame/gameover) and never re-derives policy. Autoplay
 * blocks are tracked (`noteGesture` retries the blocked BGM); SFX overlap and
 * self-release on 'ended'. Tests inject `ctx.createPlayer` — nothing else in
 *  the app may create audio objects for RoP2. Volume: the policy's
 *  _iVolumeLevel (init 0x28, options row-0 slider*20) is applied as
 *  el.volume on EVERY BGM/SFX play (native SetBgmVolume @0x715a4 /
 *  SetEffectVolume @0x7152c; instant sets, never fades) through the APK's
 *  device scale min(level*20, 100)/100 (see applyVolume).
 *
 * ctx fields: createPlayer(src) -> { src, loop, play(), pause(), volume?,
 * onended, onerror } (default: lazy `new Audio(src)`), audioContext? (resumed
 * on noteGesture). No session seam, no painting, no pointer input.
 *
 * Dataset keys: rop2AudioBgm ('bgm:<id>' | 'silent'), rop2AudioSfx (live
 * count), rop2AudioIntents (JSON of the last executed batch), rop2AudioState,
 * rop2AudioBlocked ('1'/'0'), rop2AudioError.
 */
import {
  advanceAudio, initialAudioState, withBgmEnabled, withSfxEnabled, validateAudioIntent,
} from '../../core/audio.js';
import { applyRoP2Patch } from '../../core/patches/policy.js';
import { bgmSrc, sfxSrc } from '../../resources/audio-manifest.js';
import { makePublisher, jsonCap } from '../../../../platform/shell/surface-contract.js';

export const ROP2_SHOW_NOTIFY_RESTART_OWNERS = Object.freeze(new Set([
  'EventMgr', 'GameMenu', 'GameFrame', 'MiniGame', 'QuickMenu', 'CharMenu',
]));

export const ROP2_SHOW_NOTIFY_UNGATED_OWNERS = Object.freeze(new Set([
  'GameFrame', 'MiniGame', 'CharMenu',
]));

export const ROP2_SHOW_NOTIFY_NOOP_OWNERS = Object.freeze(new Set([
  'OptMenu', 'options',
]));

export const ROP2_SHOW_NOTIFY_DEFERRED_BGM_OWNERS = Object.freeze(new Set([
  'Title', 'MenuFrame', 'Collection', 'LoadFrame',
]));

/**
 * @typedef {any} RoP2AudioCtx
 * @typedef {any} RoP2AudioLive
 * @typedef {any} RoP2AudioRuntime
 * @typedef {any} RoP2AudioPlayer
 * @typedef {any} RoP2AudioIntent
 * @typedef {any} RoP2AudioEvent
 * @typedef {(key: string, value: any) => void} RoP2AudioPublish
 */

/**
 * @param {any} opts
 * @param {RoP2AudioCtx} ctx
 * @returns {any}
 */
function resolveResumeShowNotifyMeta(opts, ctx) {
  const optOwner = opts?.owner ?? opts?.elementOwner;
  const owner = optOwner ?? (typeof ctx.elementOwner === 'function' ? ctx.elementOwner() : null);
  const hasOptInGame = opts?.inGame !== undefined;
  const hasCtxInGame = typeof ctx.inGame === 'function';
  const inGame = hasOptInGame ? Boolean(opts.inGame) : (hasCtxInGame ? Boolean(ctx.inGame()) : false);
  const isNoOp = ROP2_SHOW_NOTIFY_NOOP_OWNERS.has(owner);
  const isRestart = ROP2_SHOW_NOTIFY_RESTART_OWNERS.has(owner);
  const isUngated = ROP2_SHOW_NOTIFY_UNGATED_OWNERS.has(owner);
  const hasInGame = hasOptInGame || hasCtxInGame;
  const effectiveInGame = isUngated || (hasInGame ? inGame : owner !== null);
  const shouldRestart = (owner !== null ? (isUngated || (isRestart && effectiveInGame)) : inGame) && !isNoOp;
  return { owner, inGame, isNoOp, hasInGame, shouldRestart };
}

/**
 * @param {any} owner
 * @param {boolean} inGame
 * @param {any} policy
 * @returns {boolean}
 */
function shouldSuppressPreGameCharMenuResume(owner, inGame, policy) {
  return owner === 'CharMenu'
    && !inGame
    && applyRoP2Patch(policy, 'ROP2-B14', 'CharMenu_ShowNotify:suppress-pregame-bgm', { owner });
}

/**
 * @returns {RoP2AudioLive}
 */
function createInitialAudioLive() {
  return {
    mounted: false,
    policy: initialAudioState(),
    loadedClipHandle: null, // _pBgmClip handle identity (null when _pBgmClip == NULL)
    loadedClipId: null, // track id bound to _pBgmClip (null when _pBgmClip == NULL)
    playingClipHandle: null, // AudioBridge.playingMusicHandle (null when musicPlayer == null)
    bgmEl: null,
    bgmId: null,
    bgmDeferredResume: false,
    bgmBlocked: null, // id whose play() rejected — retried on the next gesture
    bgmPendingReplay: false, // S07-11: deferred replay on next scheduled check/render when show callback does not call SM_PlayBg(1)
    sfx: new Set(),
    latestSfxById: new Map(),
    lastIntents: [],
    suspended: false, // [p2-F1] app hidden: BGM stopped / clocks frozen (HideNotify)
  };
}

/**
 * @param {RoP2AudioPlayer} el
 * @param {{ pause?: boolean }} [options]
 * @returns {void}
 */
function releaseAudioPlayer(el, { pause = true } = {}) {
  if (!el) return;
  if (pause) {
    try { el.pause(); } catch { /* expected: released player hint */ }
  }
  try { el.onended = null; el.onerror = null; } catch { /* expected: listener hint */ }
  try { el.src = ''; } catch { /* expected: src hint */ }
  try { if (typeof el.removeAttribute === 'function') el.removeAttribute('src'); } catch { /* expected: attr hint */ }
  try { if (typeof el.load === 'function') el.load(); } catch { /* expected: load hint */ }
}

/**
 * @param {RoP2AudioLive} live
 * @returns {void}
 */
function syncAudioLoadedFromPolicy(live) {
  live.loadedClipHandle = live.policy.bgmClipLoaded ? live.policy.bgmClipHandle : null;
  live.loadedClipId = live.policy.bgmClipLoaded ? live.policy.loadedBgmIdx : null;
}

/**
 * @param {RoP2AudioLive} live
 * @param {RoP2AudioPlayer} el
 * @returns {number}
 */
function applyAudioVolume(live, el) {
  // SetBgmVolume @0x71380 / SetEffectVolume @0x71338 hand the clip
  // `_iVolumeLevel * 0x14` (`mov r1,#0x14; mul r1,r0,r1` @0x7139c/@0x71360)
  // through MC_mdaClipSetVolume @0x7a3e0 to AndroidService
  // setMusicVolume/setSoundVolume; the APK's AudioBridge.volume([J)I clamps
  // that argument to 0..100 (Math.min(100, v) / Math.max(0, v)) and
  // outputGain(I)F returns v/100f (no AUDIO_ON_GAIN_PERCENT override in the
  // manifest). So every non-zero level (0x28 init, 20 = on/off "on") plays at
  // full gain and only 0 mutes. Instant set, never a fade; stub players
  // without a volume sink stay loud.
  const level = live.policy.volumeLevel;
  const gain = Math.max(0, Math.min(100, level * 0x14)) / 100;
  try { el.volume = gain; } catch { /* expected: volume is best-effort on stub players */ }
  return gain;
}

/**
 * @param {RoP2AudioRuntime} rt
 * @returns {void}
 */
function publishAudioState(rt) {
  rt.publish('rop2AudioState', jsonCap(rt.live.policy));
}

/**
 * @param {RoP2AudioRuntime} rt
 * @param {RoP2AudioPlayer} el
 * @param {any} syncError
 * @param {any} [promise]
 * @returns {void}
 */
function settleAudioBgm(rt, el, syncError, promise) {
  const live = rt.live;
  const fail = /** @param {any} error */ (error) => {
    if (live.bgmEl !== el) return;
    live.bgmBlocked = live.bgmId;
    rt.publish('rop2AudioBlocked', '1');
    rt.publish('rop2AudioError', String(error?.name === 'NotAllowedError' ? 'autoplay-blocked' : (error?.message ?? error)));
  };
  if (syncError) { fail(syncError); return; }
  if (promise && typeof promise.then === 'function') {
    promise.then(
      () => { if (live.bgmEl === el) { live.bgmBlocked = null; rt.publish('rop2AudioBlocked', '0'); } },
      (/** @param {any} error */ (error) => fail(error)),
    );
  }
}

/**
 * @param {RoP2AudioRuntime} rt
 * @param {number} id
 * @param {number} [loop]
 * @param {any} [targetHandle]
 * @returns {void}
 */
function playAudioBgm(rt, id, loop = 1, targetHandle = rt.live.loadedClipHandle) {
  const live = rt.live;
  live.bgmDeferredResume = false;
  live.bgmPendingReplay = false;
  const src = bgmSrc(id, rt.ctx.siteBase);
  const resolvedHandle = targetHandle ?? rt.nextDirectHandle--;
  if (live.bgmEl && live.playingClipHandle === resolvedHandle && live.bgmId === id) {
    try { live.bgmEl.loop = loop !== 0; } catch { /* expected: loop hint */ }
    return; // reducer coalesced; DEX AudioBridge.playMusic @0x3bc0e-0x3bc3a keeps matching handle
  }
  releaseAudioPlayer(live.bgmEl); // DEX AudioBridge.playMusic @0x3bc3c releases any prior handle
  live.bgmEl = null;
  live.playingClipHandle = null;
  const el = rt.createPlayer(src);
  if (!el) { rt.publish('rop2AudioError', `audio adapter: no player factory (id ${id})`); return; }
  live.bgmEl = el;
  live.playingClipHandle = resolvedHandle;
  live.bgmId = id;
  if (
    live.policy.bgmClipLoaded
    && live.policy.bgmClipHandle === resolvedHandle
    && live.policy.playingMusicHandle !== resolvedHandle
  ) {
    live.policy = Object.freeze({
      ...live.policy,
      playingMusicHandle: resolvedHandle,
      playingBgmIdx: id,
      bgmClipPlaying: true,
    });
  }
  applyAudioVolume(live, el);
  try { el.loop = loop !== 0; } catch { /* expected: loop hint */ }
  el.onended = () => {
    if (live.bgmEl === el) {
      live.bgmEl = null;
      live.playingClipHandle = null;
      live.bgmId = null;
    }
    releaseAudioPlayer(el, { pause: false });
  };
  el.onerror = () => {
    if (live.bgmEl === el) rt.publish('rop2AudioError', `bgm ${id} media error`);
    releaseAudioPlayer(el);
  };
  let played;
  try { played = el.play(); } catch (error) { settleAudioBgm(rt, el, error); return; }
  settleAudioBgm(rt, el, null, played);
  rt.publish('rop2AudioBgm', `bgm:${id}`);
}

/**
 * @param {RoP2AudioRuntime} rt
 * @returns {void}
 */
function stopAudioBgm(rt) {
  const live = rt.live;
  live.bgmDeferredResume = false;
  releaseAudioPlayer(live.bgmEl);
  live.bgmEl = null;
  live.playingClipHandle = null;
  live.bgmId = null;
  live.bgmBlocked = null;
  live.bgmPendingReplay = false;
  rt.publish('rop2AudioBgm', 'silent');
  rt.publish('rop2AudioBlocked', '0');
}

/**
 * @param {RoP2AudioLive} live
 * @param {RoP2AudioPlayer} el
 * @param {any} [id]
 * @returns {void}
 */
function dropAudioSfx(live, el, id) {
  live.sfx.delete(el);
  if (id !== undefined) {
    if (live.latestSfxById.get(id) === el) live.latestSfxById.delete(id);
  } else {
    for (const [k, v] of live.latestSfxById) {
      if (v === el) live.latestSfxById.delete(k);
    }
  }
}

/**
 * @param {RoP2AudioRuntime} rt
 * @param {number} id
 * @returns {void}
 */
function playAudioSfx(rt, id) {
  const live = rt.live;
  const src = sfxSrc(id, rt.ctx.siteBase);
  const el = rt.createPlayer(src);
  if (!el) { rt.publish('rop2AudioError', `audio adapter: no player factory (sfx ${id})`); return; }
  while (live.sfx.size >= 8) {
    // AudioBridge.init DEX @0x3c38c SoundPool.Builder.setMaxStreams(8):
    // equal-priority play (priority 1 @0x3c4b4) stops/evicts the oldest stream.
    const oldest = live.sfx.values().next().value;
    releaseAudioPlayer(oldest);
    dropAudioSfx(live, oldest);
  }
  // ORIGINAL-BUG P2-S16-11: AudioBridge overwrites SoundClip.streamId on repeat plays; older overlapping streams retain volume and are not updated on mute
  live.sfx.add(el);
  live.latestSfxById.set(id, el);
  applyAudioVolume(live, el);
  el.onended = () => { dropAudioSfx(live, el, id); releaseAudioPlayer(el, { pause: false }); rt.publish('rop2AudioSfx', String(live.sfx.size)); };
  el.onerror = () => { dropAudioSfx(live, el, id); releaseAudioPlayer(el); rt.publish('rop2AudioSfx', String(live.sfx.size)); };
  let played;
  try { played = el.play(); } catch { /* expected: SFX never blocks the BGM lane */ }
  if (played && typeof played.catch === 'function') {
    played.catch(() => { dropAudioSfx(live, el, id); releaseAudioPlayer(el); rt.publish('rop2AudioSfx', String(live.sfx.size)); });
  }
  rt.publish('rop2AudioSfx', String(live.sfx.size));
}

/**
 * @param {RoP2AudioRuntime} rt
 * @param {RoP2AudioIntent} intent
 * @returns {void}
 */
function executeAudioIntent(rt, intent) {
  validateAudioIntent(intent); // fail loud on a foreign shape
  if (intent.play === 'bgm') playAudioBgm(rt, intent.id, intent.loop);
  else if (intent.stop === 'bgm') stopAudioBgm(rt);
  else if (intent.play === 'sfx') playAudioSfx(rt, intent.id);
}

/* [p2-F1] GameFrame_HideNotify @0x43158 leg `bl SM_StopSound @0x714f4`
 *  (word e4 b8 00 eb): SM_StopSound tails through Stop @0x714f0 to
 *  StopBgmSound @0x71484, which runs MC_mdaStop @0x7a4c4 on the single
 *  _pBgmClip + timeBgmInit + _currentBgmClipIdx := -1 — and touches NO
 *  effect state (plain `ldr r0,[r3]`, never StopEffectSound's indexed
 *  load @0x71454). So the looping BGM element is STOPPED+RELEASED while
 *  its id stays in live.bgmId (_iBgIdx @0xa3b11 survives the stop; the
 *  show leg replays it), and every live SFX one-shot is left alone to
 *  finish its tail (it self-releases on 'ended'). The reducer state is
 *  untouched, so the F1 world-freeze policy stands. */
/**
 * @param {RoP2AudioRuntime} rt
 * @returns {boolean}
 */
function suspendAudioAdapter(rt) {
  const live = rt.live;
  if (live.suspended) return false;
  live.suspended = true;
  live.bgmDeferredResume = false;
  live.bgmPendingReplay = false;
  // ORIGINAL-BUG P2-S16-01: MainFrame_HideNotify @0x5c0f4 -> StopBgmSound @0x71498-@0x714a4 stops only _pBgmClip; DEX AudioBridge.stopMusic @0x3bf34-@0x3bf40 ignores mismatches with playingMusicHandle, leaving an older superseded player audible while hidden
  const handleMatch = live.loadedClipHandle !== null && live.playingClipHandle === live.loadedClipHandle;
  const stopOrphan = !handleMatch && live.bgmEl
    && applyRoP2Patch(rt.ctx.policy, 'ROP2-B14', 'AudioBridge_stopMusic:suspend-orphan-bgm');
  if (live.bgmEl && (handleMatch || stopOrphan)) {
    live.bgmBlocked = null;
    releaseAudioPlayer(live.bgmEl); // the MC_mdaStop leg: halt the matching voice, drop the element
    live.bgmEl = null; // ... but RETAIN live.bgmId for the show replay
    live.playingClipHandle = null;
  }
  rt.publish('rop2AudioSuspended', '1');
  return true;
}

/* [p2-F1] GameFrame_ShowNotify @0x43138 leg `mov r0,#1; bl SM_PlayBg
 *  @0x71618` (same shape in GameShowNotifySM @0x5bfe8 / ShowNotifySM
 *  @0x5c014): SM_PlayBg loads the preserved _iBgIdx and PlayBgmSound
 *  @0x71570 runs MC_mdaPlay @0x7a60c FRESH — the retained track restarts
 *  from offset 0 through a NEW looping element, never a mid-track
 *  unpause. Owners whose show callback does NOT call SM_PlayBg(1)
 *  (Title_ShowNotify @0x3808c clears MainFrame+0x58; MenuFrame_SetElementFunc
 *  @0x633c4 installs MainFrame_Null @0x5b884) replay nothing inside
 *  MainFrame_ShowNotify @0x5c048 and restart on the next scheduled
 *  Title_Render @0x387dc / MenuFrame_Render @0x63fac / CheckPlayBGM @0x68cb4.
 *  Silent stays silent (null clip leg). SFX are NOT replayed: ResumeSound
 *  @0x71268 (MainFrame_ShowNotify @0x5c094 tail) only arms the 126/127
 *  latch, outside valid SFX ids 0..27. */
/**
 * @param {RoP2AudioRuntime} rt
 * @param {any} [opts]
 * @returns {boolean}
 */
function resumeAudioAdapter(rt, opts = {}) {
  const live = rt.live;
  if (!live.suspended) return false;
  live.suspended = false;
  const { owner, inGame, isNoOp, hasInGame, shouldRestart } = resolveResumeShowNotifyMeta(opts, rt.ctx);
  // ORIGINAL-BUG P2-S16-R2-V01: CharMenu uses ungated MainFrame_ShowNotifySM @0x5c014 and arms _iBgIdx even when _bInGame == 0
  // ORIGINAL-BUG P2-S07-R2-13: CharMenu_OnMsgOpen @0x2fabc installs ungated MainFrame_ShowNotifySM @0x5c014, arming released title BGM 0 on pre-game resume
  // ORIGINAL-BUG P2-S16-01: ResumeSound @0x71268 -> AudioBridge.resumeMusic @0x3beb4-@0x3bec0 ignores _pBgmClip when it does not match playingMusicHandle, keeping the superseded player audible across ShowNotify until SM_PlayBg replaces it
  if (live.loadedClipId !== null) {
    const suppressPreGameCharMenu = shouldSuppressPreGameCharMenuResume(owner, inGame, opts?.policy ?? rt.ctx.policy);
    if (shouldRestart && !ROP2_SHOW_NOTIFY_DEFERRED_BGM_OWNERS.has(owner) && !suppressPreGameCharMenu) {
      live.bgmDeferredResume = false;
      live.bgmPendingReplay = false;
      if (live.policy.bgmEnabled) {
        playAudioBgm(rt, live.loadedClipId, 1, live.loadedClipHandle); // fresh-play the retained _pBgmClip from 0
      }
    } else if (!isNoOp && !suppressPreGameCharMenu) {
      // S16-03 / S07-11 / S16-R3-04: MainFrame_ShowNotify @0x5c048 does not call
      // SM_PlayBg(1) for Title / MenuFrame / Collection / LoadFrame
      // (LoadFrame_SetElementFunc @0x5b53c -> MainFrame_Null @0x5b884) or null
      // pre-game owners; replay happens on the next scheduled Title_Render
      // @0x387dc / MenuFrame_Render @0x63fac / destination loader / CheckPlayBGM @0x68cb4.
      live.bgmDeferredResume = true;
      live.bgmPendingReplay = true;
    }
  } else if (shouldRestart) {
    // ORIGINAL-BUG P2-S16-12: MainFrame_GameShowNotifySM @0x5bfe8 / GameFrame_ShowNotify @0x43138 call SM_PlayBg(1) whenever in-game (_bInGame != 0), even with a NULL clip
    const step = advanceAudio(
      live.policy,
      { type: 'showNotify', inGame: hasInGame ? inGame : true, owner: owner ?? 'GameFrame' },
      { policy: opts?.policy ?? rt.ctx.policy },
    );
    live.policy = step.state;
    syncAudioLoadedFromPolicy(live);
    for (const intent of step.intents) executeAudioIntent(rt, intent);
    publishAudioState(rt);
  }
  rt.publish('rop2AudioSuspended', '0');
  return true;
}

/**
 * @param {RoP2AudioRuntime} rt
 * @param {RoP2AudioEvent} event
 * @param {any} [opts]
 * @returns {any}
 */
function handleAudioEvent(rt, event, opts = null) {
  const live = rt.live;
  const prevLevel = live.policy.volumeLevel;
  const stepPolicy = opts?.policy ?? rt.ctx.policy;
  const step = advanceAudio(live.policy, event, { policy: stepPolicy });
  live.policy = step.state;
  syncAudioLoadedFromPolicy(live);
  live.lastIntents = [...step.intents];
  // SetEffectVolume @0x71338 + AudioBridge.applySoundVolume: setting sound
  // volume updates active SoundPool voices immediately as well as future playback.
  if (live.policy.volumeLevel !== prevLevel) {
    // ORIGINAL-BUG P2-S16-R4-02: OptMenu_setValue / SetEffectVolume @0x71338 updates only SoundPool stream gains, leaving surviving orphan BGM playing at its previous gain
    // ORIGINAL-BUG P2-S16-R2-01: AudioBridge.applySoundVolume (@0x3c1d4) updates only the single remembered SoundClip.streamId per effect id (@0x3c4c0), leaving older overlapping voices at their previous gain
    const updateAll = applyRoP2Patch(stepPolicy, 'ROP2-B14', 'AudioBridge_applySoundVolume:update-all-live-voices', { sfxCount: live.sfx.size });
    const targets = updateAll ? live.sfx : live.latestSfxById.values();
    for (const sfxEl of targets) {
      applyAudioVolume(live, sfxEl);
    }
    if (updateAll && live.bgmEl) applyAudioVolume(live, live.bgmEl);
  }
  for (const intent of step.intents) executeAudioIntent(rt, intent);
  if ((live.bgmDeferredResume || live.bgmPendingReplay) && (
    event.type === 'bgmCheck'
    || (event.type === 'menu' && event.menu === 'main' && event.phase === 'render')
    || (event.type === 'title' && event.phase === 'render')
  )) {
    live.bgmDeferredResume = false;
    live.bgmPendingReplay = false;
    if (
      !live.suspended
      && live.loadedClipId !== null
      && live.playingClipHandle !== live.loadedClipHandle
      && live.policy.bgmEnabled
    ) {
      playAudioBgm(rt, live.loadedClipId, live.policy.currentEffClipIdx === 0 ? 0 : 1, live.loadedClipHandle);
    }
  }
  if (step.intents.length > 0) rt.publish('rop2AudioIntents', jsonCap(step.intents));
  publishAudioState(rt);
  return step.intents;
}

/**
 * @param {RoP2AudioRuntime} rt
 * @param {RoP2AudioIntent} intent
 * @returns {boolean}
 */
function playDirectAudioIntent(rt, intent) {
  const live = rt.live;
  validateAudioIntent(intent);
  if (intent.play === 'bgm') {
    if (live.loadedClipHandle === null || live.loadedClipId !== intent.id) {
      live.loadedClipHandle = rt.nextDirectHandle--;
      live.loadedClipId = intent.id;
    }
  } else if (intent.stop === 'bgm') {
    live.loadedClipHandle = null;
    live.loadedClipId = null;
  }
  executeAudioIntent(rt, intent);
  live.lastIntents = [intent];
  rt.publish('rop2AudioIntents', jsonCap([intent]));
  return true;
}

/**
 * @param {RoP2AudioRuntime} rt
 * @returns {boolean}
 */
function retryBlockedAudioOnGesture(rt) {
  const live = rt.live;
  try { rt.ctx.audioContext?.resume?.(); } catch { /* expected: best-effort */ }
  if (live.suspended || live.bgmPendingReplay || live.bgmBlocked === null) return false;
  const id = live.bgmBlocked;
  const retryHandle = live.playingClipHandle ?? live.loadedClipHandle;
  live.bgmBlocked = null;
  releaseAudioPlayer(live.bgmEl);
  live.bgmEl = null; live.bgmId = null; live.playingClipHandle = null;
  playAudioBgm(rt, id, live.policy.currentEffClipIdx === 0 ? 0 : 1, retryHandle);
  return true;
}

/**
 * @param {RoP2AudioRuntime} rt
 * @returns {boolean}
 */
function unmountAudioAdapter(rt) {
  const live = rt.live;
  live.loadedClipHandle = null;
  live.loadedClipId = null;
  stopAudioBgm(rt);
  for (const el of live.sfx) releaseAudioPlayer(el);
  live.sfx.clear();
  live.latestSfxById.clear();
  live.mounted = false;
  live.suspended = false;
  rt.publish('rop2AudioSfx', '0');
  return true;
}

/**
 * @param {RoP2AudioRuntime} rt
 * @returns {any}
 */
function getAudioAdapterStatus(rt) {
  const live = rt.live;
  return {
    mounted: live.mounted,
    policy: live.policy,
    bgmId: live.bgmId,
    blocked: live.bgmBlocked,
    suspended: live.suspended,
    sfxLive: live.sfx.size,
    lastIntents: live.lastIntents.slice(),
  };
}

/**
 * @param {RoP2AudioCtx} [ctx]
 * @returns {any}
 */
export function createRoP2AudioAdapter(ctx = {}) {
  /** @type {RoP2AudioRuntime} */
  const rt = {
    ctx,
    publish: makePublisher(ctx),
    createPlayer: typeof ctx.createPlayer === 'function'
      ? ctx.createPlayer
      : (/** @param {string} src */ (src) => (typeof Audio === 'function' ? new Audio(src) : null)),
    nextDirectHandle: -1,
    live: createInitialAudioLive(),
  };
  return Object.freeze({
    surface: 'audio',
    /** @returns {boolean} */
    mount() {
      const live = rt.live;
      live.mounted = true;
      publishAudioState(rt);
      rt.publish('rop2AudioIntents', '[]');
      rt.publish('rop2AudioBgm', live.policy.playingBgmIdx === null ? 'silent' : `bgm:${live.policy.playingBgmIdx}`);
      return true;
    },
    /* Feed one policy event: runs the reducer and executes its intents. */
    /** @param {any} event @param {any} [opts] @returns {any} */
    handle(event, opts = null) { return handleAudioEvent(rt, event, opts); },
    handleAll: /** @type {(events: any[]) => any[]} */ ((events) => events.flatMap(/** @param {any} e */ (e) => [...handleAudioEvent(rt, e)])),
    /* Execute a hand-built intent (bypasses the reducer; still validated). */
    /** @param {any} intent @returns {boolean} */
    playIntent(intent) { return playDirectAudioIntent(rt, intent); },
    /** @param {boolean} on @returns {any} */
    setBgmEnabled(on) { rt.live.policy = withBgmEnabled(rt.live.policy, on); publishAudioState(rt); return rt.live.policy.bgmEnabled; },
    /** @param {boolean} on @returns {any} */
    setSfxEnabled(on) { rt.live.policy = withSfxEnabled(rt.live.policy, on); publishAudioState(rt); return rt.live.policy.sfxEnabled; },
    /* [p2-F1] lifecycle verbs (GameFrame_HideNotify/ShowNotify @0x43158/@0x43138
     *  SM_StopSound/SM_PlayBg legs): stop-and-retain the BGM on hide, replay it
     *  on show. Idempotent; return false when the requested state already holds. */
    /** @returns {boolean} */
    suspend() { return suspendAudioAdapter(rt); },
    /** @param {any} [opts] @returns {boolean} */
    resume(opts = {}) { return resumeAudioAdapter(rt, opts); },
    /* User gesture: resume the graph (if the host injected one) and retry a
     *  blocked BGM through the direct-play path. Releases the blocked element
     *  first so playBgm creates a fresh player (autoplay-policy-safe: the
     *  element that failed inside rAF cannot play inside a gesture). */
    /** @returns {boolean} */
    noteGesture() { return retryBlockedAudioOnGesture(rt); },
    /** @returns {number} */
    tick() { return 0; }, // audio is event-driven: no frame cadence to hold
    /** @returns {null} */
    paint() { return null; },
    /** @returns {null} */
    handlePointer() { return null; },
    /** @returns {null} */
    handleClientPointer() { return null; },
    /** @returns {null} */
    handleKey() { return null; },
    /** @returns {boolean} */
    dismiss() { return false; },
    /** @returns {boolean} */
    unmount() { return unmountAudioAdapter(rt); },
    /** @returns {any} */
    status() { return getAudioAdapterStatus(rt); },
  });
}
