// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — lane registry, standalone audio helpers and host-context seams.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { getActiveGamePack } from '../../../../game/active-pack.js';
import { ActiveLaneRegistry, rop1FirePatch, rop1PatchEnabled } from '../state.js';

/** SoundPool's documented simultaneous-stream limit (`AudioBridge`). */
export const NATIVE_SFX_STREAMS = 8;

/** Native SM volume row 0..5 (SM_SetVolume level*20). */
export const NATIVE_VOLUME_STEPS = 5;

/** Load-barrier owner of a title/loader4 callback without a live session. */
export const NATIVE_TITLE_FRAME_LOAD_OWNER = Object.freeze({ title: true });

/** Last installed lane registry. The app owns one host; gesture hooks are global. */
/** @type {ActiveLaneRegistry<any>} */
export const AUDIO_LANES = new ActiveLaneRegistry();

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
export function hostBucket(c, name) {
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
export function hostHandle(c, name) {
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
export function gamePackOf(c) {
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
export function packIdOf(c) {
  return gamePackOf(c)?.id ?? 1;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function audioConfigOf(c) {
  return gamePackOf(c)?.audio ?? null;
}

/**
 * @param {any} c
 * @param {string} id
 * @returns {boolean}
 */
export function audioPatchEnabledCtx(c, id) {
  return rop1PatchEnabled(c, id);
}

/**
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
export function audioPatchFiredCtx(c, id, site, detail = null) {
  return rop1FirePatch(c, id, site, detail);
}

/**
 * @param {any} o
 * @param {string} id
 * @returns {boolean}
 */
export function audioPatchEnabled(o, id) {
  return rop1PatchEnabled(o.gateCtx, id);
}

/**
 * @param {any} o
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
export function audioPatchFired(o, id, site, detail = null) {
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
export function policyContextOf(c, policy) {
  if (policy) return { state: { policy: { value: policy } } };
  return c ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function laneOwner(c) {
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
export function frameLoopOf(c) {
  return hostHandle(c, 'frameLoop');
}

/**
 * @param {any} c
 * @param {string} message
 * @returns {void}
 */
export function notifyHost(c, message) {
  c?.api?.notify?.(message);
}
