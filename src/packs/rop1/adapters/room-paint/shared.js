// @ts-check
/**
 * Pack-1 (`검은방`) room-paint lane — lane registry, host seams, snapshot resolvers (native-use data, cursor, popup).
 *
 * Extracted from `../room-paint.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { groupChildren } from '../../../../resources/assets.js';
import { directionParts } from '../../../../resources/sprites.js';
import { minimapAddress } from '../../../../platform/classic/minimap.js';
import { describeCursor } from '../../presentation/render/native-cursor.js';
import { describePopup } from '../../presentation/ui/panels.js';
import {
  ActiveLaneRegistry,
  KEYWORD_HEADING,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1PolicyOf,
  rop1WallNow,
} from '../state.js';
import {
  createPaintOwner,
  createPlacedSpriteTracker,
  createPortraitTracker,
  keywordSubject,
} from '../dialogue-reveal.js';

/** Last installer context registry; exported standalone helpers fall back to it. */
/** @type {ActiveLaneRegistry<any>} */
export const ROOM_PAINT_LANES = new ActiveLaneRegistry();

/** Load-barrier owner of the current pack-1 guest callback (`src/app.js`). */
export const nativeTitleFrameLoadOwner = Object.freeze({ title: true });

// ---------------------------------------------------------------------------
// Lane plumbing
// ---------------------------------------------------------------------------

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` deps
 * bag, a host context or null all resolve through the canonical helpers.
 * @param {any} source
 * @returns {any}
 */
export function lanePolicyContext(source) {
  if (source && typeof source.isEnabled === 'function' && typeof source.patchFired === 'function') {
    return { state: { policy: { value: source } } };
  }
  const policy = source && typeof source === 'object' ? source.policy : null;
  if (policy && typeof policy.isEnabled === 'function') {
    return { state: { policy: { value: policy } } };
  }
  return source && typeof source === 'object' ? source : null;
}

/**
 * @param {any} source
 * @param {string} id
 * @returns {boolean}
 */
export function lanePatchEnabled(source, id) {
  return rop1PatchEnabled(lanePolicyContext(source), id);
}

/**
 * @param {any} source
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
export function laneFirePatch(source, id, site, detail = null, visual = false) {
  return rop1FirePatch(lanePolicyContext(source), id, site, detail, visual);
}

/** @param {any} source @returns {any} */
export function lanePolicyOf(source) {
  return rop1PolicyOf(lanePolicyContext(source));
}

/**
 * Resolve a host context for an exported helper: an explicit host wins, a bare
 * policy is overlaid on the active lane, and null falls back to that lane.
 * @param {any} source
 * @returns {any}
 */
export function sceneContext(source) {
  const active = ROOM_PAINT_LANES.current();
  if (!source) return active;
  if (source.state) return source;
  const policy = typeof source.isEnabled === 'function'
    ? source
    : (typeof source === 'object' ? source.policy : null);
  if (policy && active) {
    return { ...active, state: { ...active.state, policy: { value: policy } } };
  }
  return active;
}

/** @param {any} c @returns {any} */
export function hostState(c) {
  return c?.state ?? null;
}

/**
 * Pack descriptor (registry pack object or numeric id).
 * @param {any} c
 * @returns {any}
 */
export function packDescriptorOf(c) {
  const live = hostState(c)?.session?.session?.gamePack;
  return c?.pack ?? c?.runtime?.gamePack ?? live ?? null;
}

/** @param {any} c @returns {number} */
export function packIdOf(c) {
  const pack = packDescriptorOf(c);
  const id = typeof pack === 'number' ? pack : pack?.id;
  return Number.isInteger(id) ? id : 1;
}

/**
 * Read a boot-owned singleton the way the sibling lanes do: host context,
 * runtime, then ports.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function hostOwner(c, name) {
  return c?.[name] ?? c?.runtime?.[name] ?? c?.ports?.[name] ?? null;
}

/**
 * Resolve a cross-lane function across api, ports, runtime and host context.
 * @param {any} c
 * @param {string} name
 * @returns {Function | null}
 */
export function seamFn(c, name) {
  const candidates = [c?.api?.[name], c?.ports?.[name], c?.runtime?.[name], c?.[name]];
  for (const fn of candidates) {
    if (typeof fn === 'function') return fn;
  }
  return null;
}

/**
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
export function callLane(c, name, ...args) {
  const fn = c?.api?.[name];
  return typeof fn === 'function' ? fn(...args) : undefined;
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function domOf(c, name) {
  return c?.dom?.[name] ?? c?.state?.dom?.[name] ?? c?.runtime?.dom?.[name] ?? null;
}

/** @param {any} c @returns {boolean} */
export function inspectOn(c) {
  return c?.inspect === true || c?.runtime?.inspect === true;
}

/** @param {any} c @returns {any} */
export function assetsOf(c) {
  return hostState(c)?.assets ?? {};
}

/**
 * Diagnostics seam (the app's console.error path is host-owned).
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
export function logHostError(c, error) {
  try {
    c?.ports?.diag?.logError?.(error);
  } catch {
    /* expected: diagnostics are best-effort and never block a frame path */
  }
}

/**
 * @param {any} c
 * @param {string} message
 * @param {any} [owner]
 * @returns {void}
 */
export function notifyVia(c, message, owner = null) {
  callLane(c, 'notify', message, owner);
}

/**
 * @param {any} c
 * @param {any} error
 * @returns {string}
 */
export function boundaryMessageVia(c, error) {
  const fn = seamFn(c, 'boundaryMessage');
  return typeof fn === 'function' ? String(fn(error)) : '오류가 발생했습니다';
}

/**
 * Monotonic Pack-1 host clock supplied by the frame lane, when present.
 * @param {any} c
 * @returns {(() => number) | null}
 */
export function gameTouchClockOf(c) {
  const fn = c?.gameTouchClock ?? c?.runtime?.gameTouchClock ?? c?.api?.gameTouchClock;
  return typeof fn === 'function' ? fn : null;
}

/**
 * Playtime wall-clock sample (native performance.now on the host).
 * @param {any} c
 * @returns {number}
 */
export function playtimeWallNow(c) {
  const injected = c?.runtime?.perfNow ?? c?.ports?.perfNow ?? c?.performance?.now;
  const hasGlobalPerf = typeof performance !== 'undefined' && performance
    && typeof performance.now === 'function';
  if (typeof injected === 'function' || hasGlobalPerf) return Math.trunc(rop1PerfNow(c));
  const clock = gameTouchClockOf(c);
  return Math.trunc(clock ? clock() : rop1WallNow(c));
}

/**
 * @param {any} c
 * @returns {any}
 */
export function paintOwnerOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.paintOwner ??= c?.ports?.paintOwner ?? c?.paintOwner ?? createPaintOwner();
  return runtime.paintOwner;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function portraitsOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.portraits ??= createPortraitTracker({ nativePack1: packIdOf(c) === 1 });
  return runtime.portraits;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function placedSpritesOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.placedSprites ??= createPlacedSpriteTracker();
  return runtime.placedSprites;
}

/**
 * Resolve one image group into renderer `{ url, format }` entries.
 * @param {any} c
 * @param {string} recordName
 * @returns {{ url: string, format: any }[]}
 */
export function childItemsFor(c, recordName) {
  const manifest = assetsOf(c).manifest;
  if (!manifest) throw new Error(`자료를 불러오는 중입니다: ${recordName}`);
  return groupChildren(manifest, recordName).map((/** @type {any} */ image) => ({ url: image.src, format: image.format }));
}

/**
 * Pack-relative JSON fetch (native asset bootstrap seam).
 * @param {any} c
 * @param {string} path
 * @returns {Promise<any>}
 */
export async function fetchJsonFor(c, path) {
  const dataBase = packDescriptorOf(c)?.dataBase ?? '';
  const href = typeof location !== 'undefined' ? location.href : 'http://localhost/';
  const url = new URL(`${dataBase}${path}`, href);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`자료를 불러오지 못했습니다: ${path}`);
  return response.json();
}

/**
 * @param {any} c
 * @param {number} mapId
 * @param {{ roomBanner?: boolean }} [options]
 * @returns {string | null}
 */
export function mapTitleTextVia(c, mapId, options = {}) {
  const seam = seamFn(c, 'mapTitleText');
  if (seam) return seam(mapId, options);
  const map = mapId === null || mapId === undefined ? null : assetsOf(c).maps?.get?.(mapId);
  if (!map) return null;
  return options.roomBanner ? map.name : `${map.floor} ${map.name}`;
}

/**
 * @param {any} c
 * @param {number} mapId
 * @returns {number | null}
 */
export function roomFloorForMapVia(c, mapId) {
  const seam = seamFn(c, 'roomFloorForMap');
  if (seam) return seam(mapId);
  if (!Number.isInteger(mapId) || mapId < 0 || mapId > 99) return null;
  const address = minimapAddress(mapId);
  return address !== null ? address.floor : 0;
}

/**
 * @param {any} c
 * @param {boolean} forPaint
 * @returns {number}
 */
export function timerRemainingMsVia(c, forPaint) {
  const seam = seamFn(c, 'timerRemainingMs');
  if (seam) {
    const value = seam(forPaint);
    return Number.isFinite(value) ? value : 0;
  }
  const run = hostState(c)?.timers?.timerRun;
  return Number.isFinite(run?.remainingMs) ? run.remainingMs : 0;
}

// ---------------------------------------------------------------------------
// Exported resolvers (app.js L2484, L9654, L10183, L10203)
// ---------------------------------------------------------------------------

/**
 * Approved ROP1-B129 (S11-02, round 14): APK starts _useData at cold {0,0,0}; port starts from reset tuple {-1,-1,-1}.
 * Native `_useData` for the live pack-1 session (retained cold arm).
 * @param {any} [source]
 * @returns {number[] | undefined}
 */
export function nativeUseDataForSession(source = ROOM_PAINT_LANES.current()) {
  const c = sceneContext(source);
  if (!c || packIdOf(c) !== 1) return undefined;
  const state = hostState(c);
  const live = state.session.session;
  return [...(live?.snapshot?.().useData ?? state.session.retainedNativeUseData)];
}

/**
 * Original room-cursor descriptor for a session snapshot (canvas content in
 * the map layer, never a DOM overlay). A missing image GROUP throws the
 * diagnosed boundary; failed decodes abort inside the renderer's
 * resolve-before-paint phase. Never mutates the snapshot.
 * @param {any} snap
 * @param {any} sceneLayout
 * @param {any} [source]
 * @returns {any | null}
 */
export function cursorForSnapshot(snap, sceneLayout, source = ROOM_PAINT_LANES.current()) {
  if (!snap || !snap.cursor || snap.cursor.visible === false) return null;
  const c = sceneContext(source);
  const sprites = assetsOf(c).sprites;
  const plan = describeCursor(snap, { layout: sceneLayout, spriteDefs: sprites, policy: lanePolicyOf(c) });
  if (!plan || plan.mode === 'hidden') return null;
  if (plan.mode === 'item') {
    const items = childItemsFor(c, plan.iconGroup);
    const item = items[plan.iconIndex] ?? null;
    if (!item) return null;
    return {
      kind: 'icon',
      image: { url: item.url, format: item.format },
      x: plan.x,
      y: plan.y,
      anchor: plan.anchor,
    };
  }
  const confirmation = snap.nativeCursorInput?.confirmation;
  const bankFrames = snap.nativeCursorInput?.bankFrames;
  const rawFrame = bankFrames && plan.mode in bankFrames
    ? bankFrames[plan.mode]
    : confirmation?.frame;
  const cap = plan.mode === 'foot' ? 8 : (plan.mode === 'examine' ? 4 : 1);
  const frame = (rawFrame !== undefined && rawFrame >= 0 && rawFrame < cap) ? rawFrame : 0;
  const parts = confirmation && confirmation.motion !== 0
    ? directionParts(sprites.get(plan.sprite), 1, frame, 1)
    : plan.parts;
  if (!parts || parts.length === 0) return null;
  return {
    kind: 'sprite',
    mode: plan.mode,
    images: childItemsFor(c, plan.images),
    parts,
    x: plan.x,
    y: plan.y,
  };
}

/** Canvas popup notice for a session popup (exact catalog text). */
/**
 * @param {any} popup
 * @param {any} snap
 * @param {any} [source]
 * @returns {any}
 */
export function popupForSnapshot(popup, snap, source = ROOM_PAINT_LANES.current()) {
  const c = sceneContext(source);
  const catalogs = assetsOf(c).catalogs;
  if (catalogs && snap) {
    try {
      const model = describePopup(snap, catalogs);
      if (model) return { heading: model.heading, subject: model.subject };
    } catch {
      /* expected: unreadable catalog rows fall through to the label fallback */
    }
  }
  const keywordId = popup?.keywordId;
  return {
    keywordId,
    heading: KEYWORD_HEADING,
    subject: keywordSubject(keywordId),
  };
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function pack1InputLiveVia(c) {
  const fn = seamFn(c, 'pack1InputLive');
  return fn ? fn() === true : true;
}
