// @ts-check
/**
 * Session-actions host wrapper, state/lane accessors, handle resolution, and flashlight reset.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { isInspectMode, rop1FirePatch, rop1PatchEnabled } from '../state.js';

/** Manual save RAM cap (`GameData_SaveGame` 0x3bfb4). */
export const PACK1_PLAYTIME_SAVE_CAP_MS = 359999000;

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
export function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

/**
 * Lane instance: shared host context plus the exact inspect-mode bit the app
 * captured at boot (real browser location only).
 * @param {any} c
 * @returns {{ c: any, inspect: boolean }}
 */
export function createSessionActionsHost(c) {
  const onBrowser = typeof location !== 'undefined' && location !== null
    && typeof location.search === 'string';
  return { c, inspect: onBrowser ? isInspectMode(location.search) : false };
}

/** @param {any} h */
export function stateOf(h) {
  return h.c.state;
}

/** @param {any} h */
export function screenState(h) {
  return stateOf(h).screen;
}

/** @param {any} h */
export function menuState(h) {
  return stateOf(h).menu;
}

/** @param {any} h */
export function sessionState(h) {
  return stateOf(h).session;
}

/** @param {any} h */
export function sessionOf(h) {
  return sessionState(h).session;
}

/** @param {any} h */
export function lastSnapOf(h) {
  return sessionState(h).lastSnap;
}

/** @param {any} h */
export function requestOf(h) {
  return sessionState(h).request;
}

/** @param {any} h */
export function catalogsOf(h) {
  return stateOf(h).assets.catalogs;
}

/** @param {any} h */
export function inspectMode(h) {
  return h.inspect === true;
}

/**
 * Invoke an optional cross-lane seam by name (≤2 args; inert when absent).
 * @param {any} c
 * @param {string} name
 * @param {any} [argA]
 * @param {any} [argB]
 * @returns {any}
 */
export function callApi(c, name, argA, argB) {
  const fn = c?.api?.[name];
  if (typeof fn !== 'function') return undefined;
  return fn(argA, argB);
}

/**
 * True when the notebook or minimap modal owns input.
 * @param {any} c
 * @returns {boolean}
 */

/**
 * Canonical host status notice.
 * @param {any} h
 * @param {string} message
 * @returns {void}
 */
export function notifyLane(h, message) {
  const notify = h.c.api?.notify ?? h.c.api?.showNotice;
  if (typeof notify === 'function') notify.call(h.c.api, message);
}

/** @param {any} h */
export function syncChromeLane(h) {
  if (typeof h.c.api?.syncChrome === 'function') h.c.api.syncChrome();
}

/**
 * @param {any} h
 * @param {number} token
 */
export function renderGameLane(h, token) {
  if (typeof h.c.api?.renderGame === 'function') h.c.api.renderGame(token);
}

/** @param {any} h */
export function buildInspectorLane(h) {
  if (inspectMode(h) && typeof h.c.api?.buildInspector === 'function') h.c.api.buildInspector();
}

/**
 * @param {any} h
 * @param {number} token
 */
export function consumeEntryEffectsLane(h, token) {
  if (typeof h.c.api?.consumeEntryEffects === 'function') h.c.api.consumeEntryEffects(token);
}

/**
 * @param {any} h
 * @param {any} snap
 */
export function syncPlacedBankLane(h, snap) {
  if (typeof h.c.api?.syncPlacedBank === 'function') h.c.api.syncPlacedBank(snap);
}

/**
 * @param {any} h
 * @param {any} key
 * @param {number} token
 */
export function ensureTrackLane(h, key, token) {
  if (typeof h.c.api?.ensureTrack === 'function') h.c.api.ensureTrack(key, token);
}

/**
 * Resolve the paint owner (api accessor, runtime handle, or port).
 * @param {any} c
 * @returns {any}
 */
export function paintOwnerOf(c) {
  const raw = c?.api?.paintOwner ?? c?.paintOwner ?? c?.runtime?.paintOwner ?? c?.ports?.paintOwner ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/**
 * True while the paint gate serializes a visible frame.
 * @param {any} c
 * @returns {boolean}
 */
export function paintBusy(c) {
  return paintOwnerOf(c)?.busy?.() === true;
}

/**
 * Resolve a shared host handle from the lane API, runtime, or ports.
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
export function hostHandleOf(c, key) {
  const fromApi = c?.api?.[key];
  if (typeof fromApi === 'function') {
    try {
      return fromApi();
    } catch {
      /* expected: a detached owner accessor may reject before mount */
      return null;
    }
  }
  if (fromApi) return fromApi;
  const raw = c?.[key] ?? c?.runtime?.[key] ?? c?.ports?.[key] ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c */
export function minimapOf(c) {
  return hostHandleOf(c, 'minimapController');
}

/** @param {any} c */
export function audioOwnerOf(c) {
  const getter = c?.api?.getAudioOwner;
  if (typeof getter === 'function') return getter();
  const raw = c?.api?.audioOwner ?? c?.audioOwner ?? c?.runtime?.audioOwner ?? c?.ports?.audioOwner ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/**
 * Audio-track key for a GameSession snapshot ({id,enabled,selected}).
 * @param {any} snap
 * @returns {string | null}
 */
export function trackKeyForSnapshot(snap) {
  const bgm = snap?.bgm;
  if (!bgm) return null;
  if (bgm.enabled === 0 || bgm.stopped) return 'stop';
  if (bgm.id === null || bgm.id === undefined) return null;
  return `bgm:${bgm.id}`;
}

/**
 * Textbox identity for portrait resets (pure app.js copy).
 * @param {any} snap
 * @returns {string | null}
 */
export function dialogueKeyOfSnapshot(snap) {
  const dialogue = snap?.dialogue;
  if (!dialogue) return null;
  const face = dialogue.face;
  return `${snap.mapId}:${dialogue.mode}:${dialogue.profileId}:${dialogue.textId}:` +
    (face ? `${face.a}:${face.faceId}:${face.motion}` : 'noface');
}

/**
 * @param {any} h
 * @param {any} snap
 * @returns {any}
 */
export function dialogueKeyFor(h, snap) {
  const api = h.c.api?.dialogueKeyOf;
  return typeof api === 'function' ? api(snap) : dialogueKeyOfSnapshot(snap);
}

/**
 * @param {any} h
 * @param {any} snap
 * @returns {any}
 */
export function trackKeyForLane(h, snap) {
  const api = h.c.api?.trackKeyFor;
  return typeof api === 'function' ? api(snap) : trackKeyForSnapshot(snap);
}

/**
 * Approved ROP1-B234 (S18-V03): Pack 1 keeps a separate 0..3 flashlight phase
 * that resets with the global frame counter. Under `strict-original` the APK
 * derives the phase straight from the counter (zero after a reset), so no
 * telemetry is emitted.
 * @param {any} h
 * @param {string} site
 */
export function resetFlashlightPhase(h, site) {
  const screen = screenState(h);
  if (rop1PatchEnabled(h.c, 'ROP1-B234')) {
    if (typeof screen.flashlightPhase === 'number') screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
    rop1FirePatch(h.c, 'ROP1-B234', site, { frame: 0, phase: 0 });
    return;
  }
  // Native reset: the counter restarts at zero, so the derived phase is zero.
  if (typeof screen.gameFrame === 'number') screen.flashlightPhase = Math.abs(screen.gameFrame | 0) % 4;
}
