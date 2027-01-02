// @ts-check
/**
 * Pack-1 (`검은방`) host room paint, scene-model and frame-render lane.
 *
 * Wave 4 Option A Stage 4B-2a lifts `src/app.js` slices L2436-2504,
 * L8555-8579, L9654-10174, L10183-10224, L10253-10800 and L17152-17999 into a
 * single installer lane: the paint owner, the native load barrier and its
 * preflights, the room scene builder (`buildSceneState`), the cursor/popup
 * resolvers, the drain-effects host (`processEffects`) and the serialized
 * frame renderer (`renderGame`).
 *
 * Mutable host fields keep their original app.js names under `c.state`
 * (`screen`, `session`, `quicksave`, `timers`, `menu`, `choice`, ...); the
 * former module-level const trackers live in `c.runtime` (`portraits`,
 * `placedSprites`, `paintOwner`). Cross-lane work is reached through
 * `c.api.<fn>(...)` (with `c.ports`/`c.runtime` fallbacks) and never through a
 * module-level app singleton.
 *
 * PatchPolicy is gated at this extraction boundary: `'patched'` reproduces the
 * shipped app.js behaviour exactly, while `'strict-original'` follows the APK
 * arms recorded by the `ROP1-Bxx` catalog (`nativeBehavior`) and emits no
 * `patchFired` telemetry. Approved ROP1-B* comments are preserved verbatim at
 * their extraction sites.
 */

import { groupChildren, singleImage } from '../../../resources/assets.js';
import { getProfileName } from '../../../resources/catalogs.js';
import { resolveInitialBg } from '../../../resources/maps.js';
import { directionParts } from '../../../resources/sprites.js';
import { minimapAddress } from '../../../platform/classic/minimap.js';
import { isRoomIdle, resolveSceneLayout } from '../application/player-actions.js';
import { GameHaltError } from '../application/vm.js';
import { loadProfile, mergeProfile, storeProfile } from '../../../storage/profile.js';
import { invertCountForSnapshot } from '../../../platform/classic/background.js';
import {
  STANDARD_BORDER,
  STANDARD_FILL_ALPHA,
  dialogueLayout,
  effectImagePlacement,
  overlayForSnapshot,
  portraitPlacement,
} from '../../../platform/classic/scene.js';
import { viewportGeometry } from '../../../platform/classic/viewport.js';
import { describeCursor } from '../presentation/render/native-cursor.js';
import { ROP1_HUD_DESCRIPTOR, planHudForSnapshot } from '../../../platform/classic/native-hud.js';
import { buildNativeChoicePlan, paintNativeChoice, validateNativeChoiceAssets } from '../presentation/render/native-choice.js';
import { describeCommonNoticeDraw, paintCommonNotice } from '../presentation/render/native-common-notice.js';
import {
  acquisitionFramePhase,
  paintAcquisition,
  validateAcquisitionAssets,
} from '../presentation/render/native-acquisition.js';
import {
  acquisitionToDrawList,
  choicePlanToDrawList,
  commonNoticeToDrawList,
  flashlightRadiusFor,
} from '../presentation/render/index.js';
import { acquisitionIdentityOf, popupAckStillValid } from '../presentation/ui/native-acquisition.js';
import { describePopup } from '../presentation/ui/panels.js';
import {
  QUICKSAVE_DONE_TEXT_ID,
  QUICKSAVE_NOTICE_WIDTH,
  QUICKSAVE_PHASE_DONE,
  QUICKSAVE_SAVING_TEXT_ID,
} from '../presentation/ui/native-quick-save.js';
import {
  ActiveLaneRegistry,
  KEYWORD_HEADING,
  createRop1HostState,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1PolicyOf,
  rop1WallNow,
} from './state.js';
import { logStorageError } from './storage-diagnostics.js';
import {
  bgRecordName,
  createPaintOwner,
  createPlacedSpriteTracker,
  createPortraitTracker,
  dialogueKeyOf,
  flatPageItems,
  keywordSubject,
  placedDrawsForScene,
} from './dialogue-reveal.js';

/** Last installer context registry; exported standalone helpers fall back to it. */
/** @type {ActiveLaneRegistry<any>} */
const ROOM_PAINT_LANES = new ActiveLaneRegistry();

/** Load-barrier owner of the current pack-1 guest callback (`src/app.js`). */
const nativeTitleFrameLoadOwner = Object.freeze({ title: true });

// ---------------------------------------------------------------------------
// Lane plumbing
// ---------------------------------------------------------------------------

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` deps
 * bag, a host context or null all resolve through the canonical helpers.
 * @param {any} source
 * @returns {any}
 */
function lanePolicyContext(source) {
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
function lanePatchEnabled(source, id) {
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
function laneFirePatch(source, id, site, detail = null, visual = false) {
  return rop1FirePatch(lanePolicyContext(source), id, site, detail, visual);
}

/** @param {any} source @returns {any} */
function lanePolicyOf(source) {
  return rop1PolicyOf(lanePolicyContext(source));
}

/**
 * Resolve a host context for an exported helper: an explicit host wins, a bare
 * policy is overlaid on the active lane, and null falls back to that lane.
 * @param {any} source
 * @returns {any}
 */
function sceneContext(source) {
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
function hostState(c) {
  return c?.state ?? null;
}

/**
 * Pack descriptor (registry pack object or numeric id).
 * @param {any} c
 * @returns {any}
 */
function packDescriptorOf(c) {
  const live = hostState(c)?.session?.session?.gamePack;
  return c?.pack ?? c?.runtime?.gamePack ?? live ?? null;
}

/** @param {any} c @returns {number} */
function packIdOf(c) {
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
function hostOwner(c, name) {
  return c?.[name] ?? c?.runtime?.[name] ?? c?.ports?.[name] ?? null;
}

/**
 * Resolve a cross-lane function across api, ports, runtime and host context.
 * @param {any} c
 * @param {string} name
 * @returns {Function | null}
 */
function seamFn(c, name) {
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
function callLane(c, name, ...args) {
  const fn = c?.api?.[name];
  return typeof fn === 'function' ? fn(...args) : undefined;
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function domOf(c, name) {
  return c?.dom?.[name] ?? c?.state?.dom?.[name] ?? c?.runtime?.dom?.[name] ?? null;
}

/** @param {any} c @returns {boolean} */
function inspectOn(c) {
  return c?.inspect === true || c?.runtime?.inspect === true;
}

/** @param {any} c @returns {any} */
function assetsOf(c) {
  return hostState(c)?.assets ?? {};
}

/**
 * Diagnostics seam (the app's console.error path is host-owned).
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
function logHostError(c, error) {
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
function notifyVia(c, message, owner = null) {
  callLane(c, 'notify', message, owner);
}

/**
 * @param {any} c
 * @param {any} error
 * @returns {string}
 */
function boundaryMessageVia(c, error) {
  const fn = seamFn(c, 'boundaryMessage');
  return typeof fn === 'function' ? String(fn(error)) : '오류가 발생했습니다';
}

/**
 * Monotonic Pack-1 host clock supplied by the frame lane, when present.
 * @param {any} c
 * @returns {(() => number) | null}
 */
function gameTouchClockOf(c) {
  const fn = c?.gameTouchClock ?? c?.runtime?.gameTouchClock ?? c?.api?.gameTouchClock;
  return typeof fn === 'function' ? fn : null;
}

/**
 * Playtime wall-clock sample (native performance.now on the host).
 * @param {any} c
 * @returns {number}
 */
function playtimeWallNow(c) {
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
function paintOwnerOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.paintOwner ??= c?.ports?.paintOwner ?? c?.paintOwner ?? createPaintOwner();
  return runtime.paintOwner;
}

/**
 * @param {any} c
 * @returns {any}
 */
function portraitsOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.portraits ??= createPortraitTracker({ nativePack1: packIdOf(c) === 1 });
  return runtime.portraits;
}

/**
 * @param {any} c
 * @returns {any}
 */
function placedSpritesOf(c) {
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
function childItemsFor(c, recordName) {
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
async function fetchJsonFor(c, path) {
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
function mapTitleTextVia(c, mapId, options = {}) {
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
function roomFloorForMapVia(c, mapId) {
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
function timerRemainingMsVia(c, forPaint) {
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
 * Tear down terminal owners before a boundary frame is reported.
 * @param {any} c
 * @returns {void}
 */
function teardownTerminalForBoundary(c) {
  const state = hostState(c);
  try { callLane(c, 'destroyTerminalPresentations', 'error'); } catch { /* expected: teardown is best-effort */ }
  try { state.terminal.terminalOccurrence += 1; } catch { /* expected: detached harnesses omit terminal state */ }
}

/**
 * @param {any} error
 * @param {any} detail
 * @param {any} lastSnap
 * @returns {any}
 */
function buildHaltRecord(error, detail, lastSnap) {
  return {
    boundary: detail !== null,
    message: String(error?.message ?? error),
    mapId: detail?.mapId ?? lastSnap?.mapId ?? null,
    chunkId: detail?.chunkId ?? lastSnap?.funcId ?? null,
    offset: detail?.offset ?? null,
    opcode: detail?.opcode ?? null,
  };
}

/**
 * @param {any} halt
 * @returns {string}
 */
function haltLocationText(halt) {
  if (halt.mapId === null) return '';
  const chunk = halt.chunkId !== null ? `, 함수 ${halt.chunkId}` : '';
  const opcode = halt.opcode !== null ? `, 명령 ${halt.opcode}` : '';
  return ` (맵 ${halt.mapId}${chunk}${opcode})`;
}

/**
 * Pause the engine on a halt/error boundary (never auto-complete). Only halt
 * errors are the explicit not-ported-yet boundary; every other runtime
 * exception is reported as a real error.
 * @param {any} error
 * @param {number} token
 * @param {any} [source]
 * @returns {void}
 */
export function pauseWithBoundary(error, token, source = ROOM_PAINT_LANES.current()) {
  const c = sceneContext(source);
  if (!c) return;
  const state = hostState(c);
  teardownTerminalForBoundary(c);
  const detail = (error?.isHaltBoundary === true || error instanceof GameHaltError) ? error : null;
  state.session.halt = buildHaltRecord(error, detail, state.session.lastSnap);
  if (c.gate?.isCurrent?.(token) !== true) return;
  const halt = state.session.halt;
  callLane(c, 'notifyHalt', `${boundaryMessageVia(c, error)}${haltLocationText(halt)}: ${halt.message}`);
  callLane(c, 'syncChrome');
  if (inspectOn(c)) callLane(c, 'buildInspector');
}

// ---------------------------------------------------------------------------
// Native synchronous-load barrier (app.js L10253-10507)
// ---------------------------------------------------------------------------

/**
 * Load-barrier owner identity: the same session object, or any lane's frozen
 * title callback owner (`{ title: true }`), which all title paths share.
 * @param {any} owner
 * @param {any} target
 * @returns {boolean}
 */
function frameLoadOwnerMatches(owner, target) {
  if (owner === target) return true;
  return Boolean(owner && target && owner.title === true && target.title === true);
}

/**
 * Reserve one synchronously-native load in the current pack-1 frame.
 * S21-01: media contributions are attempt-scoped; a suspended play() promise
 * never settles, so a newer attempt retires the cancelled one and the barrier
 * waits only for the active attempt. Media calls return the attempt's logical
 * task; other calls return the whole barrier.
 * @param {any} c
 * @param {any} sessionRef
 * @param {number} token
 * @param {any} task
 * @param {{ media?: boolean }} [opts]
 * @returns {Promise<any> | null}
 */
function queueNativeFrameLoadFor(c, sessionRef, token, task, opts) {
  if (!sessionRef || !task || typeof task.then !== 'function') return null;
  const state = hostState(c);
  const isMedia = opts?.media === true;
  const makeContribution = (/** @type {any} */ pending) => {
    const raw = Promise.resolve(pending);
    if (!isMedia) return { task: raw, media: false };
    /** @type {any} */
    let resolveLogical;
    /** @type {any} */
    let rejectLogical;
    const logical = new Promise((/** @type {any} */ resolve, /** @type {any} */ reject) => {
      resolveLogical = resolve;
      rejectLogical = reject;
    });
    const contrib = {
      task: logical,
      media: true,
      retired: false,
      resolve: resolveLogical,
      reject: rejectLogical,
    };
    raw.then(
      (/** @type {any} */ value) => { if (!contrib.retired) resolveLogical(value); },
      (/** @type {any} */ error) => { if (!contrib.retired) rejectLogical(error); },
    );
    return contrib;
  };
  const settleRetired = (/** @type {any} */ current) => {
    const pending = Array.isArray(current.retired) ? current.retired : [];
    current.retired = [];
    for (const resolve of pending) resolve();
  };
  const current = state.screen.nativeFrameLoad;
  if (current) {
    if (!Array.isArray(current.contribs)) {
      current.contribs = [{ task: current.task, media: false }];
    }
    if (isMedia) {
      for (const contrib of current.contribs) {
        if (contrib.media !== true) continue;
        contrib.retired = true;
        (current.retired ??= []).push(contrib.resolve);
      }
      current.contribs = current.contribs.filter((/** @type {any} */ contrib) => contrib.media !== true);
    }
    const contrib = makeContribution(task);
    current.contribs.push(contrib);
    current.task = Promise.all(current.contribs.map((/** @type {any} */ item) => item.task));
    if (isMedia) {
      current.activeMedia = contrib;
      contrib.task.then(() => settleRetired(current), () => settleRetired(current));
    }
    if (!current.owners.some((/** @type {any} */ o) => frameLoadOwnerMatches(o.session, sessionRef) && o.request === token)) {
      current.owners.push({ session: sessionRef, request: token });
    }
    current.session = sessionRef;
    current.request = token;
    return isMedia ? contrib.task : current.task;
  }
  const contrib = makeContribution(task);
  state.screen.nativeFrameLoad = {
    session: sessionRef,
    request: token,
    owners: [{ session: sessionRef, request: token }],
    task: Promise.all([contrib.task]),
    contribs: [contrib],
    retired: [],
    activeMedia: isMedia ? contrib : null,
  };
  if (isMedia) {
    const barrier = state.screen.nativeFrameLoad;
    contrib.task.then(() => settleRetired(barrier), () => settleRetired(barrier));
  }
  return isMedia ? contrib.task : state.screen.nativeFrameLoad.task;
}

/**
 * The load barrier owned by this session/request, or null.
 * @param {any} c
 * @param {any} [sessionRef]
 * @param {number} [token]
 * @returns {Promise<any> | null}
 */
function nativeFrameLoadBarrierFor(c, sessionRef, token) {
  const current = hostState(c)?.screen?.nativeFrameLoad ?? null;
  if (!current) return null;
  if (sessionRef === undefined && token === undefined) return current.task;
  const matches = current.owners.some((/** @type {any} */ o) =>
    (sessionRef === undefined || frameLoadOwnerMatches(o.session, sessionRef)) &&
    (token === undefined || o.request === token));
  return matches ? current.task : null;
}

/**
 * Queue a native frame load through the host seam when installed, so
 * overrides on `c.api.queueNativeFrameLoad` are honored; the lane installer
 * itself calls `queueNativeFrameLoadFor` directly to avoid recursion.
 * @param {any} c
 * @param {any} sessionRef
 * @param {number} token
 * @param {any} task
 * @param {{ media?: boolean }} [opts]
 * @returns {Promise<any> | null}
 */
function queueNativeFrameLoadVia(c, sessionRef, token, task, opts) {
  if (typeof c?.api?.queueNativeFrameLoad === 'function') {
    return c.api.queueNativeFrameLoad(sessionRef, token, task, opts);
  }
  return queueNativeFrameLoadFor(c, sessionRef, token, task, opts);
}

/**
 * Resolve the native frame-load barrier through the host seam when
 * installed; the lane installer calls `nativeFrameLoadBarrierFor` directly.
 * @param {any} c
 * @param {any} [sessionRef]
 * @param {number} [token]
 * @returns {Promise<any> | null}
 */
function nativeFrameLoadBarrierVia(c, sessionRef, token) {
  if (typeof c?.api?.nativeFrameLoadBarrier === 'function') {
    return c.api.nativeFrameLoadBarrier(sessionRef, token);
  }
  return nativeFrameLoadBarrierFor(c, sessionRef, token);
}

/**
 * @param {any} c
 * @param {any} [sessionRef]
 * @param {number} [token]
 * @returns {void}
 */
function clearNativeFrameLoadFor(c, sessionRef, token) {
  const state = hostState(c);
  const current = state.screen.nativeFrameLoad;
  if (!current) return;
  if (sessionRef === undefined && token === undefined) {
    state.screen.nativeFrameLoad = null;
    return;
  }
  const idx = current.owners.findIndex((/** @type {any} */ o) =>
    (sessionRef === undefined || frameLoadOwnerMatches(o.session, sessionRef)) &&
    (token === undefined || o.request === token));
  if (idx !== -1) {
    current.owners.splice(idx, 1);
    if (current.owners.length === 0) state.screen.nativeFrameLoad = null;
    else {
      const last = current.owners[current.owners.length - 1];
      current.session = last.session;
      current.request = last.request;
    }
  } else if (current.session === sessionRef && current.request === token) {
    state.screen.nativeFrameLoad = null;
  }
}

/**
 * A settled barrier for this owner/token, or null. Consuming it clears the slot
 * so the next Process starts unheld.
 * @param {any} c
 * @param {any} [sessionRef]
 * @param {number} [token]
 * @returns {Promise<any> | null}
 */
function awaitNativeFrameLoadFor(c, sessionRef, token) {
  const load = nativeFrameLoadBarrierVia(c, sessionRef, token);
  if (!load) return null;
  const done = () => clearNativeFrameLoadFor(c, sessionRef, token);
  return load.then(done, done);
}

/**
 * Drop a barrier left by a replaced session/request; a current one stays
 * queued for the next Render.
 * @param {any} c
 * @param {any} sessionRef
 * @param {number} token
 * @returns {void}
 */
function dropStaleNativeFrameLoadFor(c, sessionRef, token) {
  const frameLoop = hostOwner(c, 'frameLoop');
  if (frameLoop?.nativeTimer?.busy === true) return;
  const state = hostState(c);
  const current = state.screen.nativeFrameLoad;
  if (current && (!frameLoadOwnerMatches(current.session, sessionRef) || current.request !== token)) {
    state.screen.nativeFrameLoad = null;
  }
}

// ---------------------------------------------------------------------------
// Pack-1 load preflights (app.js L10414-10507)
// ---------------------------------------------------------------------------

/**
 * Load every image of a manifest record through the shared renderer cache.
 * @param {any} c
 * @param {string} name
 * @param {any} [options]
 * @returns {Promise<any>[]}
 */
function recordLoads(c, name, options) {
  /** @type {any[]} */
  const loads = [];
  const assets = assetsOf(c);
  let record = null;
  try { record = assets.manifest.recordByName.get(name); } catch { record = null; }
  if (!record) return loads;
  const renderer = c.renderer;
  if (!renderer || typeof renderer.loadImage !== 'function') return loads;
  for (const id of record.imageIds ?? []) {
    const image = assets.manifest.imageById.get(id);
    if (!image) continue;
    loads.push(options
      ? renderer.loadImage(image.src, image.format, options)
      : renderer.loadImage(image.src, image.format));
  }
  return loads;
}

/**
 * GameFrame_TimerOn 0x3d15c anchors the limit before 0x3d184 tail-calls
 * DM_LoadImage(0x34b70) for i/_IMG_TN.
 * @param {any} c
 * @returns {Promise<any> | null}
 */
function preflightNativeTimerStripFor(c) {
  if (packIdOf(c) !== 1) return null;
  try {
    const record = singleImage(assetsOf(c).manifest, 'i/_IMG_TN');
    return c.renderer.loadImage(record.src, record.format);
  } catch {
    /* expected: the ordinary render boundary reports missing timer art */
    return null;
  }
}

/**
 * onMsgLoadMap 0x50c20 -> Map_LoadResource 0x50b20 loads the initial
 * background and every object-sprite bank of the destination before the
 * loader finalizes.
 * @param {any} c
 * @param {number} mapId
 * @returns {Promise<any> | null}
 */
function preflightNativeMapLoadFor(c, mapId) {
  if (packIdOf(c) !== 1) return null;
  const maps = assetsOf(c).maps;
  const map = maps?.get?.(mapId) ?? hostState(c)?.session?.session?.mapsById?.get?.(mapId);
  if (!map) return null;
  const loads = [];
  loads.push(...recordLoads(c, bgRecordName(resolveInitialBg(map.imageId).raw)));
  // buildSceneState's pack-1 map sprites opt into native PNG gamma discard
  // (resolveSceneAssets passes discardGamma:true), so a preflight without
  // the same option would decode the banks twice.
  for (const id of Array.isArray(map.spriteResources) ? map.spriteResources : []) {
    loads.push(...recordLoads(c, `o/_IMG_ANI_${String(id).padStart(2, '0')}`, { discardGamma: true }));
  }
  if (Number.isInteger(mapId) && mapId >= 0) {
    const screen = hostState(c).screen;
    if (mapId > 99) {
      screen.nativeMinimapFloor = -1;
    } else if (mapId >= 34) {
      loads.push(...recordLoads(c, 'p/RMFL0'));
      screen.nativeMinimapFloor = -1;
    } else {
      const floor = roomFloorForMapVia(c, mapId);
      if (floor !== null && floor !== screen.nativeMinimapFloor) {
        loads.push(...recordLoads(c, `s/RMF${floor}`));
        loads.push(...recordLoads(c, `p/RMFL${floor}`));
        screen.nativeMinimapFloor = floor;
      }
    }
  }
  return loads.length > 0 ? Promise.all(loads) : null;
}

/**
 * S07-V01: loader-6 tick calls Cursor_loadCursor 0x31bec and loadGameEtc
 * 0x5bebc before onMsgLoadMap 0x50bfc.
 * @param {any} c
 * @returns {Promise<any> | null}
 */
function preflightNativeCursorLoadFor(c) {
  if (packIdOf(c) !== 1) return null;
  const renderer = c.renderer;
  if (!renderer || typeof renderer.loadImage !== 'function') return null;
  if (!assetsOf(c).manifest?.recordByName) return null;
  const loads = [];
  // S07-V01: exactly the Renderer.loadCursor keys (renderer.js:574/580:
  // {nativeRgb565: !presentation for pack1}); the png suffix must match.
  const cursorOpts = { nativeRgb565: !renderer.presentation };
  loads.push(...recordLoads(c, 'c/_IMG_C_0', cursorOpts));
  loads.push(...recordLoads(c, 'c/_IMG_C_1', cursorOpts));
  loads.push(...recordLoads(c, 'p/RMNI'));
  loads.push(...recordLoads(c, 'p/RMNT'));
  loads.push(...recordLoads(c, 'p/_IMG_G_UI'));
  loads.push(...recordLoads(c, 'c/RPT_Touch'));
  return loads.length > 0 ? Promise.all(loads) : null;
}

/**
 * `GameFrame` load-barrier owner for the current screen.
 * @param {any} c
 * @returns {any}
 */
function nativeFrameLoadOwnerFor(c) {
  if (packIdOf(c) !== 1) return null;
  const screenName = hostState(c)?.screen?.screen ?? null;
  if (screenName === 'game') return hostState(c)?.session?.session ?? null;
  if (screenName === 'title') return nativeTitleFrameLoadOwner;
  return null;
}

// ---------------------------------------------------------------------------
// Scene model (app.js L9654-10182)
// ---------------------------------------------------------------------------

/**
 * @param {any} snap
 * @param {boolean} menuOpen
 * @param {boolean} choiceRefUnderlay
 * @returns {any}
 */
function menuSuspendSnapshot(snap, menuOpen, choiceRefUnderlay) {
  if (!menuOpen) return snap;
  // GMenuFrame_drawMap 0x3b030..0x3b068 draws only drawMap + outer HUD before
  // its dimmer, without EventMgr text or title.
  return { ...snap, alpha: choiceRefUnderlay ? snap.alpha : -1,
    effectSprite: null, effectImage: null,
    dialogue: null, popup: null, titleCounter: null };
}

/**
 * Approved ROP1-B228 (S04-V01): GMenuFrame_drawMap 0x3afe0 ignores the held event screen, but the choice-reference underlay keeps it (alpha 0 colours only; 1..254 keep the overlay before the alpha-200 dimmer and notebook).
 * Strict-original keeps the menu owner's own underlay.
 * @param {any} c
 * @param {any} menu
 * @param {boolean} menuOpen
 * @param {any} snap
 * @returns {boolean}
 */
function menuChoiceRefUnderlay(c, menu, menuOpen, snap) {
  if (!menuOpen || menu?.snapshot?.()?.choiceRef !== true) return false;
  if (!lanePatchEnabled(c, 'ROP1-B228')) return false;
  laneFirePatch(c, 'ROP1-B228', 'GMenuFrame_drawMap:choice-reference-underlay', { mapId: snap?.mapId }, true);
  return true;
}

/**
 * Resolve map/background geometry; throws the diagnosed boundary when art is
 * missing (caller pauses with the previous complete frame preserved).
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
function resolveSceneBase(c, snap) {
  const assets = assetsOf(c);
  const map = assets.maps?.get?.(snap.mapId);
  if (!map) throw new Error(`맵 ${snap.mapId}번 자료가 없습니다 (자료 없음).`);
  // Background path: bgImageId === null identifies the INITIAL path
  // (initial-load table + transform, geometry from the map image id);
  // a numeric bgImageId is a raw condition-4/opcode-26 replacement.
  const initial = resolveInitialBg(map.imageId);
  const isInitialPath = snap.bgImageId === null || snap.bgImageId === undefined;
  const rawId = isInitialPath ? initial.raw : snap.bgImageId;
  const flipH = isInitialPath ? initial.flipH : false;
  const flipV = isInitialPath ? initial.flipV : false;
  const bgRecord = assets.manifest?.recordByName?.get?.(bgRecordName(rawId)) ?? null;
  if (!bgRecord) throw new Error(`배경 ${bgRecordName(rawId)} 자료가 없습니다 (자료 없음).`);
  const background = assets.manifest.imageById?.get?.(bgRecord.imageIds[0]) ?? null;
  if (!background) throw new Error(`배경 ${bgRecordName(rawId)} 그림이 없습니다 (자료 없음).`);
  const sceneLayout = resolveSceneLayout(map, snap);
  // Geometry always follows the map image id (initial resolution dims);
  // raw swaps never recalculate it.
  const dims = assets.imageDimensions?.[map.imageId] ?? null;
  if (!dims) throw new Error(`맵 ${snap.mapId}번 이미지 ${map.imageId} 치수가 없습니다 (자료 없음).`);
  const scroll = { x: snap.camera.x, y: snap.camera.y };
  const geometry = viewportGeometry(dims.w, dims.h, scroll.x, scroll.y);
  // Screen shake (Map_SetEffShake 0x4f560 + procCamera state 4) is added ONCE
  // to the draw origin for background tiles, sprites and cursor.
  const shakeDx = Number.isInteger(snap.shake?.dx) ? snap.shake.dx : 0;
  const shakeDy = Number.isInteger(snap.shake?.dy) ? snap.shake.dy : 0;
  geometry.originX += shakeDx;
  geometry.originY += shakeDy;
  // Screen-space UI is placed from the UNSHAKEN show box: native shake offsets
  // move only drawMap/cursor content, never EventMgr screen draws.
  const showStill = {
    x: geometry.originX - shakeDx + scroll.x,
    y: geometry.originY - shakeDy + scroll.y,
    w: geometry.displayedW,
  };
  return { map, background, flipH, flipV, sceneLayout, dims, scroll, geometry, showStill, shakeDx, shakeDy, shakeActive: Boolean(snap.shake) };
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {{ pendingChoiceTextbox: boolean, retiredChoiceTextbox: boolean }}
 */
function sceneTextboxFlags(c, snap) {
  const state = hostState(c);
  const session = state.session.session;
  const pack1 = packIdOf(c) === 1;
  // tickMovie's phase0 arm only retires the selection opcode. Opcode20 leaves
  // its textbox alive until the next tick's endEvent (0x395b8).
  const pendingChoiceTextbox = pack1 && Boolean(session) && snap.wait === 'yieldTo'
    && session.yieldTo?.op === 20 && snap.dialogue != null;
  const cache = state.screen.pagesCache;
  const choiceOwner = state.choice.choiceOwner;
  const retiredChoiceTextbox = pack1 && Boolean(session)
    && (pendingChoiceTextbox || (snap.wait === 'select'
      && choiceOwner?.session === session && choiceOwner.id === snap.select?.id))
    && cache.textbox === session.dialogue && cache.nativeTextboxRetired === true;
  return { pendingChoiceTextbox, retiredChoiceTextbox };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} nativeEventMap
 * @param {any} layout
 * @param {boolean} choiceRefUnderlay
 * @returns {boolean}
 */
function sceneSkipsMap(c, snap, nativeEventMap, layout, choiceRefUnderlay) {
  // Native EventMgr_drawMap (0x37884) does not call drawMap while alpha is zero.
  // Its sprite resource counters and cursor draw callback must also hold;
  // painting an invisible map below the overlay still advances both.
  // GameFrame, quicksave and direct minimap builds are separate native
  // drawMap owners and do not inherit this EventMgr-only gate; the
  // choice-reference notebook underlay does (Approved ROP1-B228).
  return Boolean(layout?.skipMap)
    || (packIdOf(c) === 1 && snap.alpha === 0 && (nativeEventMap || choiceRefUnderlay));
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {{ layout: any, flags: any, menuOpen: boolean, choiceRefUnderlay: boolean }} plan
 * @returns {any}
 */
function planSceneHud(c, snap, plan) {
  const state = hostState(c);
  const { layout, flags, menuOpen, choiceRefUnderlay } = plan;
  const hudSnap = flags.retiredChoiceTextbox ? { ...snap, dialogue: null }
    : flags.pendingChoiceTextbox ? { ...snap, wait: 'dialogue' } : snap;
  const hudPlan = planHudForSnapshot(hudSnap, {
    skipMap: Boolean(layout?.skipMap),
    menuOpen,
    minigameOpen: Boolean(state.minigame.mg),
    minimapOpen: hostOwner(c, 'minimapController')?.isOpen?.() === true,
  });
  // Approved ROP1-B228 (S04-V01): EventMgr_drawMap 0x3788c also gates the
  // outer HUD on _screenAlpha != 0; the choice-reference underlay follows
  // that scene rule for its held colour instead of the menu owner's outer.
  if (choiceRefUnderlay && snap.alpha === 0) hudPlan.outer = false;
  // EventMgr_drawTextFrame tests isSelectPopup (type3 AND phase > 0).
  const choiceOwner = state.choice.choiceOwner;
  if (packIdOf(c) === 1 && snap.wait === 'select' && hudPlan.textRight === 'menu'
    && choiceOwner?.session === state.session.session && choiceOwner.id === snap.select?.id) {
    const choicePhase = choiceOwner.controller.snapshot();
    if (choicePhase.phase === 0 && !choicePhase.detached && !choicePhase.closed) hudPlan.textRight = 'skip';
  }
  return hudPlan;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} hudPlan
 * @returns {any}
 */
function sceneHudPayload(c, snap, hudPlan) {
  if (!(hudPlan.outer || hudPlan.bottom !== null || hudPlan.textRight !== null)) return null;
  const hudDesc = packDescriptorOf(c)?.hud ?? ROP1_HUD_DESCRIPTOR;
  const pack1 = packIdOf(c) === 1;
  // Approved ROP1-B240 (S06-V01): the current map id drives the Pack-1 '*MAP' soft-key label visibility in paintHudFullBottom; packs 2-6 keep their band unchanged.
  const mapSoftkeyGated = pack1 && lanePatchEnabled(c, 'ROP1-B240');
  const hidesMapLabel = mapSoftkeyGated && Number.isInteger(snap.mapId) && minimapAddress(snap.mapId) === null;
  if (hidesMapLabel) laneFirePatch(c, 'ROP1-B240', 'paintHudFullBottom:map-softkey', { mapId: snap.mapId }, true);
  const hudMapId = pack1 && !mapSoftkeyGated ? null : snap.mapId;
  const touchRecord = hudPlan.bottom === 'full' && hudDesc.touchRecord
    ? singleImage(assetsOf(c).manifest, hudDesc.touchRecord) : null;
  return {
    ...hudPlan,
    descriptor: hudDesc,
    mapId: hudMapId,
    ui: childItemsFor(c, hudDesc.uiRecord),
    touch: touchRecord ? { url: touchRecord.src, format: touchRecord.format } : null,
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
function sceneEffectSprite(c, snap) {
  if (!snap.effectSprite) return null;
  const id = snap.effectSprite.id;
  const def = assetsOf(c).sprites.get(`s/RCES${id}`);
  if (!def) throw new Error(`이펙트 스프라이트 s/RCES${id} 정의가 없습니다 (자료 없음).`);
  const nativeGbm = Object.hasOwn(snap.effectSprite, 'imageBankId');
  const imageBankId = nativeGbm ? snap.effectSprite.imageBankId : id;
  return {
    // Native effect sequences and their GBM images have distinct lives.
    images: imageBankId === null ? [] : childItemsFor(c, `s/RMES${imageBankId}`),
    nativeGbm,
    parts: directionParts(def, snap.effectSprite.seq, snap.effectSprite.frame, 1),
    x: snap.effectSprite.x,
    y: snap.effectSprite.y,
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} showStill
 * @returns {any}
 */
function sceneEffectImage(c, snap, showStill) {
  if (!snap.effectImage) return null;
  const id = snap.effectImage.id;
  const record = singleImage(assetsOf(c).manifest, `u/RPE${id}`);
  // Native showX/showY are the viewport origin (geometry origin PLUS camera
  // scroll); EventMgr screen draws ignore map shake offsets.
  const placement = effectImagePlacement(
    snap.effectImage.mode, record.width, record.height, showStill,
  );
  return {
    image: { url: record.src, format: record.format },
    x: placement.x, y: placement.y, anchor: placement.anchor,
  };
}

/**
 * @param {any} layout
 * @returns {any}
 */
function sceneDialogueFrame(layout) {
  if (!layout.frame) return null;
  // Fullscreen width is unproven (native gives x/y/height only):
  // provisional 238 like the standard frame, flagged.
  const w = layout.kind === 'fullscreen' ? 238 : layout.frame.w;
  return {
    x: layout.frame.x, y: layout.frame.y, w,
    h: layout.frame.h, fillAlpha: STANDARD_FILL_ALPHA, border: STANDARD_BORDER,
  };
}

/**
 * Laid-out page + caption placement + revealed text prefix.
 * @param {any} c
 * @param {any} snap
 * @param {any} layout
 * @param {any} base
 * @returns {{ pageFullyRevealed: boolean, text: any }}
 */
function sceneDialoguePage(c, snap, layout, base) {
  const state = hostState(c);
  const session = state.session.session;
  const pages = callLane(c, 'pagesForDialogue', snap, layout);
  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error('대사 페이지를 준비할 수 없습니다 (대사 자료 없음).');
  }
  const page = pages[Math.min(state.screen.pageIndex, pages.length - 1)];
  const items = flatPageItems(page);
  if (state.screen.revealShown > items.length) state.screen.revealShown = items.length;
  const pageFullyRevealed = state.screen.revealShown >= items.length
    && (session?.gamePack?.id !== 1 || state.screen.pagesCache.nativeRawOffset >= page.rawEnd);
  // Caption placement (EventMgr_drawText 0x37240..0x3726c): y follows the
  // laid-out line count, right edge follows the live viewport show box.
  let textX = layout.origin.x;
  let textY = layout.origin.y;
  let alignLayout = layout;
  if (layout.kind === 'caption') {
    const show = base.showStill;
    const rightEdge = Math.min(240, show.x + show.w) - 10;
    const lineCount = Math.max(1, page.lines.length);
    textX = 0;
    textY = show.y + base.geometry.displayedH - 15 * lineCount - 15 + 9;
    alignLayout = { ...layout, rightEdge, nativeFullLineRight: session?.gamePack?.id === 1 };
  }
  // Typewriter: only the revealed prefix paints, re-anchored per line.
  const text = { page: callLane(c, 'slicePageForReveal', page, state.screen.revealShown, alignLayout), x: textX, y: textY };
  return { pageFullyRevealed, text };
}

/**
 * Dn-arrow (EventMgr_drawTextFrame 0x36f34..0x36f68): framed standard/
 * fullscreen pages show p/RMGC child 4 (9x7) once fully revealed.
 * @param {any} c
 * @param {any} layout
 * @param {any} frame
 * @param {boolean} pageFullyRevealed
 * @returns {any}
 */
function sceneDialogueArrow(c, layout, frame, pageFullyRevealed) {
  if (frame === null) return null;
  if (layout.kind !== 'standard' && layout.kind !== 'fullscreen') return null;
  const state = hostState(c);
  const session = state.session.session;
  // Approved ROP1-B140 (S09-01): suppress the original blank birth-frame arrow.
  // nativePagePending tracks the first frame before tickTextBox initializes
  // the page total. Later pages can have zero glyphs with a known total.
  const originalBirthArrow = session?.gamePack?.id === 1
    && state.screen.pagesCache.nativePagePending === true
    && session.patchEnabled?.('ROP1-B140') === false;
  if (!(pageFullyRevealed || originalBirthArrow)) return null;
  const rmgc = groupChildren(assetsOf(c).manifest, 'p/RMGC');
  const cell = Array.isArray(rmgc) ? rmgc[4] ?? null : null;
  if (!cell) throw new Error('p/RMGC 원본 자료가 없습니다 (자료 없음).');
  return {
    image: { url: cell.src, format: cell.format },
    x: frame.x + 218,
    y: frame.y + frame.h - 8,
    up: state.screen.gameFrame % 6 === 1,
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} layout
 * @param {any} base
 * @returns {any}
 */
function sceneDialogue(c, snap, layout, base) {
  const empty = { frame: null, name: null, text: null, arrow: null, pageFullyRevealed: true };
  if (!layout || !snap.dialogue) return empty;
  const session = hostState(c).session.session;
  const frame = sceneDialogueFrame(layout);
  // Speaker-name geometry stays scene-owned; the app never invents it.
  const name = layout.name ? { ...layout.name } : null;
  const page = sceneDialoguePage(c, snap, layout, base);
  if (snap.wait === 'select' && session?.gamePack?.id === 1) callLane(c, 'syncChoiceOwner');
  const arrow = sceneDialogueArrow(c, layout, frame, page.pageFullyRevealed);
  return { frame, name, text: page.text, arrow, pageFullyRevealed: page.pageFullyRevealed };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} retiredChoiceTextbox
 * @param {boolean} pageFullyRevealed
 * @returns {any}
 */
function sceneFace(c, snap, retiredChoiceTextbox, pageFullyRevealed) {
  const state = hostState(c);
  const faceInfo = retiredChoiceTextbox ? null : snap.dialogue?.face;
  if (!faceInfo || faceInfo.faceId === 0) return null;
  const assets = assetsOf(c);
  const def = assets.sprites.get(`s/RCC${faceInfo.faceId}`);
  if (!def) throw new Error(`초상 s/RCC${faceInfo.faceId} 정의가 없습니다.`);
  const rmcImages = groupChildren(assets.manifest, `s/RMC${faceInfo.faceId}`);
  if (!rmcImages.length) throw new Error(`초상 s/RMC${faceInfo.faceId} 그림이 없습니다.`);
  const side = snap.dialogue.side === 'right' ? 'right' : 'left';
  let exprSeq = pageFullyRevealed ? faceInfo.motion - 1 : faceInfo.motion;
  if (!Number.isInteger(exprSeq) || exprSeq < 0) exprSeq = faceInfo.motion;
  const seqFrames = def.parsed?.sequences?.[exprSeq]?.frameCount;
  let exprFrame;
  if (packIdOf(c) === 1) {
    const expression = portraitsOf(c).expressionFor(dialogueKeyOf(snap), faceInfo.faceId,
      faceInfo.motion, pageFullyRevealed, def.parsed?.sequences, state.screen.gameFrame);
    exprSeq = expression.seq;
    exprFrame = expression.frame;
  } else {
    exprFrame = portraitsOf(c).frameFor(dialogueKeyOf(snap), exprSeq, seqFrames);
  }
  return {
    images: childItemsFor(c, `s/RMC${faceInfo.faceId}`),
    partsBase: directionParts(def, 0, 0, 1),
    partsExpr: directionParts(def, exprSeq, exprFrame, 1),
    ...portraitPlacement(side, rmcImages[0].width),
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
function scenePopup(c, snap) {
  if (!snap.popup) return null;
  // Genuine acquisition popups are owned by the original 117x51 overlay;
  // anything the native model cannot resolve keeps the provisional paint.
  const native = callLane(c, 'acquireModelForPopup', snap.popup);
  if (native) return null;
  return popupForSnapshot(snap.popup, snap, c);
}

/**
 * @param {any} sceneLayout
 * @param {boolean} inspect
 * @returns {{ x: number, y: number }[]}
 */
function sceneMarkers(sceneLayout, inspect) {
  /** @type {{ x: number, y: number }[]} */
  const markers = [];
  if (!inspect) return markers;
  for (const zone of sceneLayout.zones) {
    if (zone.enabled === false) continue;
    markers.push({ x: zone.x + (zone.w >> 1), y: zone.y + (zone.h >> 1) });
  }
  for (const door of sceneLayout.doors) {
    if (!door || door.eventId === null || door.eventId === undefined) continue;
    markers.push({ x: door.x + ((door.w || 0) >> 1), y: door.y + ((door.h || 0) >> 1) });
  }
  for (const item of sceneLayout.sprites) {
    if (item.eventId === null || item.eventId === undefined) continue;
    if (!item.visible) continue;
    markers.push({ x: item.x, y: item.y });
  }
  return markers;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} retiredChoiceTextbox
 * @returns {any}
 */
function sceneCloseup(c, snap, retiredChoiceTextbox) {
  const closeupInfo = retiredChoiceTextbox ? null : snap.dialogue?.closeup;
  if (!closeupInfo) return null;
  const record = singleImage(assetsOf(c).manifest, closeupInfo.resource);
  return {
    image: { url: record.src, format: record.format },
    x: Math.floor((240 - record.width) / 2),
    y: 200 - Math.floor((record.height + 57) / 2),
  };
}

/**
 * Approved ROP1-B234 (S18-V03): drawMap 0x4fbec takes the flashlight radius
 * from this counter & 3 (60/59/58/59), so the 1002-frame wrap at
 * MainFrame_Process 0x4e408..0x4e424 restarts the ping-pong two frames early.
 * Keep a separate 0..3 light phase advanced with every frame and reset with
 * the counter (EventMgr_initTextBox 0x360b4, HandsOnFrame_Finalize 0x490ac).
 * @param {any} c
 * @param {any} snap
 * @param {any} cursor
 * @returns {any}
 */
function sceneFlashlight(c, snap, cursor) {
  if (snap.flashlight !== true || !cursor) return null;
  const state = hostState(c);
  // Approved ROP1-B234 (S18-V03): use the phase that survives the 1002-frame
  // counter wrap, so the ping-pong stays continuous (58, 59, 60, 59).
  const patched = packIdOf(c) === 1 && lanePatchEnabled(c, 'ROP1-B234');
  const frame = patched && typeof state.screen.flashlightPhase === 'number'
    ? state.screen.flashlightPhase : state.screen.gameFrame;
  return { x: cursor.x, y: cursor.y, radius: flashlightRadiusFor(frame) };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} deferTimerSample
 * @param {boolean} menuOpen
 * @returns {{ timer: any, timerStrip: any }}
 */
function sceneTimerParts(c, snap, deferTimerSample, menuOpen) {
  const state = hostState(c);
  const run = state.timers.timerRun;
  const minimapOpen = hostOwner(c, 'minimapController')?.isOpen?.() === true;
  const expiredPaused = packIdOf(c) === 1 && run.expiredWhilePaused === true;
  const eligible = isRoomIdle(snap) && !menuOpen && !minimapOpen && !state.minigame.mg
    && (run.running || run.remainingMs > 0 || expiredPaused);
  if (!eligible) return { timer: null, timerStrip: null };
  const timer = {
    remainingMs: deferTimerSample ? (run.paintRemainingMs ?? run.remainingMs) : timerRemainingMsVia(c, true),
    paused: !run.running,
  };
  const stripRecord = singleImage(assetsOf(c).manifest, 'i/_IMG_TN');
  return { timer, timerStrip: { url: stripRecord.src, format: stripRecord.format } };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} layout
 * @returns {any}
 */
function sceneBadge(c, snap, layout) {
  const state = hostState(c);
  const useData = Array.isArray(snap.useData) ? snap.useData : null;
  if (useData === null || useData[2] < 1 || snap.cursor?.type !== 1) return null;
  if (packIdOf(c) === 1 && snap.nativeCursorInput?.contact?.mode === 'foot') return null;
  if (useData[0] < 0 || layout?.skipMap) return null;
  const catalogs = state.assets.catalogs;
  let recipient = null;
  try {
    recipient = catalogs ? getProfileName(catalogs, useData[2]) : null;
  } catch {
    /* expected: unreadable catalog rows paint the frame without a badge */
    recipient = null;
  }
  if (typeof recipient !== 'string' || recipient.length === 0) return null;
  const gameUi = childItemsFor(c, 'p/_IMG_G_UI');
  const cell = Array.isArray(gameUi) ? gameUi[0] ?? null : null;
  if (!cell) throw new Error('p/_IMG_G_UI 원본 자료가 없습니다 (자료 없음).');
  return { image: { url: cell.url, format: cell.format }, name: recipient };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} base
 * @returns {any}
 */
function sceneTitle(c, snap, base) {
  if (!Number.isInteger(snap.titleCounter) || snap.titleCounter < 1) return null;
  const floor = roomFloorForMapVia(c, snap.mapId);
  let badgeImage = null;
  if (floor !== null) {
    try {
      const rmfl = singleImage(assetsOf(c).manifest, `p/RMFL${floor}`);
      badgeImage = { url: rmfl.src, format: rmfl.format };
    } catch {
      /* expected: missing badge art still paints the banner text */
      badgeImage = null;
    }
  }
  return {
    counter: snap.titleCounter,
    text: mapTitleTextVia(c, snap.mapId, { roomBanner: true }),
    nativeRgb565: true, // Pack1 buildSceneState; other pack hosts are separate.
    showW: base.geometry.displayedW,
    showBottom: base.showStill.y + base.geometry.displayedH,
    floor,
    badgeImage,
  };
}

/**
 * Approved ROP1-B410 (S04-R1-01): clip vertical shake blackout strips to uncovered rows behind PatchPolicy.
 * @param {any} c
 * @returns {{ approvedB410: boolean, patchPolicy: any }}
 */
function sceneShakePolicy(c) {
  if (packIdOf(c) !== 1) return { approvedB410: false, patchPolicy: null };
  const policy = lanePolicyOf(c);
  return { approvedB410: policy?.isEnabled?.('ROP1-B410') === true, patchPolicy: policy };
}

/** Placed-sprite clip receipt context for one snapshot. A live shake and a
 * cover wipe own their renderer receipts (ROP1-B347/B286), and a covered
 * frame returns before any sprite draw or clip in the renderer, so the host
 * ROP1-B380 receipt is rest-only; offsets alone never classify the frame.
 * @param {any} snap
 * @param {any} base
 */
function placedClipContextFor(snap, base) {
  return {
    shakeActive: base?.shakeActive === true,
    wiping: snap.mapEffect?.kind === 'coverIn' || snap.mapEffect?.kind === 'coverOut',
    covered: snap.covered === true,
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} base
 * @param {{ skipMap: boolean, markers: any[], draws: any, cursor: any, flashlight: any }} extras
 * @returns {any}
 */
function sceneMapPayload(c, snap, base, extras) {
  const pack1 = packIdOf(c) === 1;
  // Approved ROP1-B325 (S04-01): pack-1 shake strips black only the uncovered edge columns; packs 2-6 keep the native |dx| strip.
  const approvedB325 = pack1 && lanePatchEnabled(c, 'ROP1-B325');
  if (approvedB325 && base.shakeDx !== 0) {
    laneFirePatch(c, 'ROP1-B325', 'drawMap:shake-uncovered-columns', { dx: base.shakeDx }, true);
  }
  return {
    background: { url: base.background.src, format: base.background.format },
    bgTransform: { flipH: base.flipH, flipV: base.flipV },
    // Cumulative native opcode-27 inversion ops on the CURRENT background
    // only; sprites/text/UI are never inverted.
    invertCount: invertCountForSnapshot(snap),
    mapInverted: invertCountForSnapshot(snap) > 0,
    mapW: base.dims.w,
    mapH: base.dims.h,
    camera: base.scroll,
    nativeShake: { dx: base.shakeDx, dy: base.shakeDy, approvedB325 },
    nativeShakeActive: base.shakeActive === true,
    ...sceneShakePolicy(c),
    sprites: extras.draws,
    // Native PNG palette decoding does not apply gAMA; opt in here.
    nativePngGamma: true,
    markers: extras.markers,
    cursor: extras.cursor,
    flashlight: extras.flashlight,
    mapEffect: snap.mapEffect ?? null,
    covered: snap.covered === true,
    nativeFocusLcdClip: pack1,
    nativeCursorBoundary: pack1,
    focusSpot: snap.focus?.phase === 'spot' || snap.focus?.phase === 'hold' || snap.focus?.phase === 'cancel'
      ? { x: snap.focus.x, y: snap.focus.y, phase: snap.focus.phase, counter: snap.focus.counter }
      : null,
  };
}

/**
 * Standalone exported-helper host: a fresh state with no assets (the first
 * required record resolves as the usual diagnosed boundary).
 * @param {any} source
 * @returns {any}
 */
function buildSceneContext(source) {
  const c = sceneContext(source);
  if (c) return c;
  const policy = source && typeof source.isEnabled === 'function'
    ? source : (source && typeof source === 'object' ? source.policy ?? null : null);
  return {
    state: createRop1HostState(policy ? { patchPolicy: policy } : {}),
    dom: {},
    ports: {},
    runtime: {},
    api: {},
    gate: { isCurrent: () => true },
  };
}

/**
 * Build the renderer scene model for a session snapshot. Throws a diagnosed
 * boundary error when required art is missing (caller pauses).
 * @param {any} snap
 * @param {{ nativeEventMap?: boolean, deferTimerSample?: boolean }} [options]
 * @param {any} [source]
 * @returns {any}
 */
export function buildSceneState(snap, options = {}, source = ROOM_PAINT_LANES.current()) {
  const c = buildSceneContext(source);
  const state = hostState(c);
  const menu = hostOwner(c, 'nativeMenu');
  const menuOpenRaw = menu?.isOpen?.() === true;
  const menuOpen = packIdOf(c) === 1 && menuOpenRaw;
  const choiceRefUnderlay = menuChoiceRefUnderlay(c, menu, menuOpen, snap);
  const sceneSnap = menuSuspendSnapshot(snap, menuOpen, choiceRefUnderlay);
  const base = resolveSceneBase(c, sceneSnap);
  const flags = sceneTextboxFlags(c, sceneSnap);
  const layout = flags.retiredChoiceTextbox ? null : dialogueLayout(sceneSnap, sceneSnap.effectSprite !== null);
  const skipMap = sceneSkipsMap(c, sceneSnap, options.nativeEventMap === true, layout, choiceRefUnderlay);
  const hudPlan = planSceneHud(c, sceneSnap, { layout, flags, menuOpen: menuOpenRaw, choiceRefUnderlay });
  const hud = sceneHudPayload(c, sceneSnap, hudPlan);
  const placed = placedDrawsForScene(skipMap, base.sceneLayout, [], placedSpritesOf(c), c, /** @type {any} */ (placedClipContextFor(sceneSnap, base)));
  const dialogue = sceneDialogue(c, sceneSnap, layout, base);
  const cursor = sceneSnap.cursor ?? null;
  const roomCursor = cursorForSnapshot(sceneSnap, base.sceneLayout, c);
  const timerParts = sceneTimerParts(c, sceneSnap, options.deferTimerSample === true, menuOpenRaw);
  return {
    screen: 'scene',
    bgm: null,
    map: skipMap ? null : sceneMapPayload(c, sceneSnap, base, {
      skipMap,
      draws: placed.draws,
      markers: sceneMarkers(base.sceneLayout, inspectOn(c)),
      cursor: roomCursor,
      flashlight: sceneFlashlight(c, sceneSnap, cursor),
    }),
    overlay: overlayForSnapshot(sceneSnap, { nativeRgb565: true }),
    effectSprite: sceneEffectSprite(c, sceneSnap),
    effectImage: sceneEffectImage(c, sceneSnap, base.showStill),
    closeup: sceneCloseup(c, sceneSnap, flags.retiredChoiceTextbox),
    face: sceneFace(c, sceneSnap, flags.retiredChoiceTextbox, dialogue.pageFullyRevealed),
    frame: dialogue.frame,
    name: dialogue.name,
    text: dialogue.text,
    arrow: dialogue.arrow,
    title: sceneTitle(c, sceneSnap, base),
    badge: sceneBadge(c, sceneSnap, layout),
    timer: timerParts.timer,
    timerStrip: timerParts.timerStrip,
    popup: scenePopup(c, sceneSnap),
    icons: state.assets.iconItems,
    hud,
    // Native placed-sprite draw-phase plan; committed by renderGame ONLY after
    // an actual owned paint (the renderer ignores this field).
    placedAdvances: placed.placedAdvances,
  };
}

// ---------------------------------------------------------------------------
// Drain-effects host (app.js L10509-10800)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any[]} effects
 * @param {number} token
 * @param {any} effectsSession
 * @returns {any}
 */
function createEffectBatch(c, effects, token, effectsSession) {
  /** @type {any} */
  const batch = {
    c,
    effects,
    token,
    effectsSession,
    entryBgm: undefined,
    entryRecordLoadsArmed: false,
  };
  batch.finishEntryBgm = () => finishEntryBgmFor(batch);
  batch.queueEntryRecordLoad = (/** @type {any} */ name) => queueEntryRecordLoadFor(batch, name);
  return batch;
}

/**
 * @param {any} batch
 * @returns {void}
 */
function finishEntryBgmFor(batch) {
  batch.entryRecordLoadsArmed = false;
  if (batch.entryBgm === undefined) return;
  const key = batch.entryBgm;
  batch.entryBgm = undefined;
  const c = batch.c;
  const play = () => {
    const live = hostState(c).session.session;
    if (live === batch.effectsSession && c.gate?.isCurrent?.(batch.token) === true) {
      callLane(c, 'ensureTrack', key, batch.token, { nativeMapLoad: true });
    }
  };
  // LoadFrame_Finalize 0x4d750 dispatches the destination BGM only after
  // onMsgLoadMap's synchronous resource work returned.
  const nativeLoad = nativeFrameLoadBarrierVia(c, batch.effectsSession, batch.token);
  if (nativeLoad) nativeLoad.then(play, () => {});
  else play();
}

/**
 * @param {any} batch
 * @param {string} name
 * @returns {void}
 */
function queueEntryRecordLoadFor(batch, name) {
  if (!batch.entryRecordLoadsArmed) return;
  const c = batch.c;
  if (hostState(c).session.session?.gamePack?.id !== 1) return;
  const renderer = c.renderer;
  if (!renderer || typeof renderer.loadImage !== 'function') return;
  if (!assetsOf(c).manifest?.recordByName) return;
  const loads = recordLoads(c, name);
  if (loads.length > 0) queueNativeFrameLoadVia(c, batch.effectsSession, batch.token, Promise.all(loads));
}

/**
 * Approved ROP1-B361 (S03-01): the APK keeps the counter across a motion change (EventMgr_setObjScript opcode 30 0x385b4..0x385f0 calls AniObject_SetMotion + setSwitchNpc with no reset), while the port clears that sprite's resource counter here when the motion actually changed.
 * @param {any} c
 * @param {any} effect
 * @returns {void}
 */
function handleSpriteMotionEffect(c, effect) {
  if (hostState(c).session.session?.gamePack?.id !== 1) return;
  if (effect.phaseReset !== true || !Number.isInteger(effect.resourceId)) return;
  const placed = placedSpritesOf(c);
  if (typeof placed.resetResource === 'function') placed.resetResource(effect.resourceId);
}

/**
 * @param {any} c
 * @param {any} effect
 * @returns {void}
 */
function handleBgmEffect(c, effect) {
  if (hostState(c).session.session?.gamePack?.id === 1) return;
  // [audit-J2] script-bgm-applies-immediately: stash until next mapEnter.
  hostState(c).audio.pendingScriptBgm = effect.enabled === 0 ? 'stop' : `bgm:${effect.bgmId}`;
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
function handleSoundEffect(c, effect, batch) {
  const soundId = Number.isInteger(effect.soundId) ? effect.soundId : 0;
  callLane(c, 'playEffectSound', soundId, batch.token);
}

/**
 * Approved ROP1-B267 (S18-02, round 25): APK GameFrame_TimerOn 0x3d144 leaves the clock running through the instruction boxes; improved port arms it paused while the instruction dialogue owns the frame, so GameFrame_Process resumes it at the full limit.
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
function handleTimerEffect(c, effect, batch) {
  if (!effect.running) {
    callLane(c, 'stopTimer');
    return;
  }
  // GameFrame_TimerOn 0x3d15c anchors the running clock, then 0x3d184 loads
  // i/_IMG_TN before the guest callback can continue.
  callLane(c, 'startTimer', effect.minutes, batch.token);
  const session = batch.effectsSession;
  const armSnap = session?.gamePack?.id === 1 && typeof session.snapshot === 'function'
    ? session.snapshot() : null;
  // S18-R32-02: the kept-SKIP drain (Approved ROP1-B227) ends the event in the arming tick, so no dialogue owns the frame at the batch tail and the clock would run through the retiring frame(s); a tick that still holds _bSkipEvent owns the frame the same way. Arm it paused whenever the event owns the frame — dialogue, a held skip, or an event that retired this tick (an event-only textbox/quest effect in the batch at room idle) — and let the first room GameFrame_Process resume it at the full limit.
  const eventOwnsFrame = Boolean(armSnap) && (armSnap.wait === 'dialogue' || armSnap.skipping === true
    || (armSnap.wait === null && Array.isArray(armSnap.queue) && armSnap.queue.length === 0
      && batch.effects.some((/** @type {any} */ entry) => entry && (entry.type === 'textbox' || entry.type === 'quest'))));
  if (eventOwnsFrame && lanePatchEnabled(c, 'ROP1-B267')) {
    laneFirePatch(c, 'ROP1-B267', 'GameFrame_TimerOn:hold-intro', { minutes: effect.minutes });
    callLane(c, 'pauseTimer');
  }
  const strip = preflightNativeTimerStripFor(c);
  if (strip) queueNativeFrameLoadVia(c, session, batch.token, strip);
}

/** @param {any} c @returns {void} */
function handleTimerExpiryEffect(c) {
  hostState(c).timers.timerExpired = false;
}

/** @param {any} c @returns {void} */
function handleEdgeBlockedEffect(c) {
  // S06-sweep: Cursor_doingOkKey 0x309e4 edge branch shows no text for pack 1.
  if (hostState(c).session.session?.gamePack?.id !== 1) notifyVia(c, '그 쪽으로는 갈 수 없습니다.');
}

/** @param {any} c @returns {void} */
function handleProfileSaveEffect(c) {
  const state = hostState(c);
  const session = state.session.session;
  try {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    state.session.profile = mergeProfile(state.session.profile ?? loadProfile(storage), session.exportProfile());
    storeProfile(storage, state.session.profile);
  } catch (error) {
    // S15-V01 (round 28): the APK opcode-54 profile write ignores a failed
    // write silently; pack 1 keeps #status unchanged. Other packs keep it.
    if (session?.gamePack?.id === 1) logStorageError(c, error);
    else notifyVia(c, `프로필 저장 실패: ${/** @type {any} */ (error).message}`);
  }
  state.chrome.lastPanelSig = null;
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
function handlePack1MapEnterBgm(c, effect, batch) {
  const state = hostState(c);
  const session = state.session.session;
  const key = callLane(c, 'nativeMapBgmKey', batch.effects, effect);
  state.audio.pendingScriptBgm = null;
  // Approved ROP1-B245 (S16-03): SM_CheckReloadBg 0x5c2e0 keeps an
  // unchanged index, but releaseMap 0x50bdc frees the clip before
  // C0 runs; when the destination selects the clip that is live the
  // port keeps that element and its playhead instead of restarting
  // the same track at 0:00. Different or freed clips reload as before.
  const bgmOn = state.options.bgmEnabled !== false;
  const audioOwner = hostOwner(c, 'audioOwner');
  const carries = bgmOn && lanePatchEnabled(c, 'ROP1-B245')
    && audioOwner?.carriesLiveBgm?.(key) === true;
  // Approved ROP1-B245 (S16-03): a kept clip owns the BGM decision, but the
  // entry batch's synchronous C0 record loads still join the frame-load
  // barrier on every pack-1 mapEnter. This flag decouples that barrier
  // window from the BGM dispatch (entryBgm), which stays unset when the
  // destination selects the live clip.
  // Every pack-1 entry opens the record-load window, kept clip or not.
  batch.entryRecordLoadsArmed = true;
  const transition = audioOwner?.markRoomTransition?.({ nativePack1: true, key, preserveLive: bgmOn });
  // A live transition result (false = same-index preserved) is authoritative;
  // without an audio lane the B245 gate alone decides the kept clip.
  const keepLive = transition === undefined
    ? carries
    : (transition === false && key !== null && carries);
  // Native equal-index entry without Approved ROP1-B245: releaseMap freed
  // the clip and SM_CheckReloadBg keeps the equal index, so LoadFrame
  // dispatch must not replay it at entry. The retained `released` room
  // record reloads only from the first genuine room Process (the audio
  // owner's reserve/load/play tail); a different index stays `selected`
  // and still dispatches here.
  const roomSnap = typeof audioOwner?.snapshot === 'function' ? audioOwner.snapshot() : null;
  const deferredSameTrack = transition === true && key !== null
    && roomSnap?.nativeRoomKey === key && roomSnap?.nativeRoomPhase === 'released';
  // releaseMap 0x50c08 frees the old clip, then onMsgLoadMap 0x50c20
  // completes Map_LoadResource before LoadFrame_Finalize runs C0.
  const mapLoad = preflightNativeMapLoadFor(c, effect.mapId);
  if (mapLoad) queueNativeFrameLoadVia(c, session, batch.token, mapLoad);
  const cursorLoad = preflightNativeCursorLoadFor(c);
  if (cursorLoad) queueNativeFrameLoadVia(c, session, batch.token, cursorLoad);
  if (!keepLive && !deferredSameTrack) batch.entryBgm = key;
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
function handleMapEnterEffect(c, effect, batch) {
  const state = hostState(c);
  const session = state.session.session;
  if (session?.gamePack?.id === 1) {
    handlePack1MapEnterBgm(c, effect, batch);
  } else {
    hostOwner(c, 'audioOwner')?.markRoomTransition?.();
    if (state.audio.pendingScriptBgm !== null) {
      callLane(c, 'ensureTrack', state.audio.pendingScriptBgm, batch.token);
      state.audio.pendingScriptBgm = null;
    }
  }
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
  state.timers.timerExpired = false;
  // Native loadEvtObj installs a zeroed resource frame bank on every entry.
  placedSpritesOf(c).reset();
  state.screen.lastPlacedMapId = effect.mapId ?? state.screen.lastPlacedMapId;
}

/** @param {any} c @returns {void} */
function handleMapLoadEffect(c) {
  // S24-03: pack 1 has no map-load announcement.
  if (hostState(c).session.session?.gamePack?.id !== 1) notifyVia(c, '맵을 이동합니다…');
}

/** @param {any} effect @returns {boolean} */
function frameBoundarySkips(effect) {
  if (effect.kind === 10 && effect.reason === 'gameover-credits') return true;
  if (effect.kind === 5 && (effect.reason === 'gameover-menu' || effect.reason === 'credits-menu')) return true;
  if (effect.kind === 6 && effect.phase === 'retired' && effect.reason === 'gameover-nextcycle') return true;
  if (effect.kind === 7 && effect.phase === 'retired'
    && (effect.reason === 'minigame-exit' || effect.reason === 'gameover-retry')) return true;
  return false;
}

/**
 * Approved ROP1-B120 (S19-01, round 10): the APK leaves GameFrame+0x30 paused across LoadFrame_Process (0x4d774..0x4d884) and GameFrame_PlaytimeStart (0x3da74) so a restarted new game omits its opening time; the port clears the inherited pause state so every new game counts its opening.
 * @param {any} c
 * @returns {void}
 */
function handleNewGamePlaytimeBoundary(c) {
  const state = hostState(c);
  const wall = playtimeWallNow(c);
  state.timers.playtimeMs = 0;
  state.timers.lastPlaytimeTick = wall;
  state.timers.retainedNativePlaytimeAnchor = wall;
  if (!lanePatchEnabled(c, 'ROP1-B120')) return;
  laneFirePatch(c, 'ROP1-B120', 'LoadFrame_Process:clear-inherited-pause');
  state.timers.retainedNativePlaytimePaused = false;
  state.timers.pendingCheckpointPlaytimeResume = null;
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {boolean}
 */
function handleLoader8Boundary(c, effect, batch) {
  const state = hostState(c);
  const session = batch.effectsSession;
  const loader = session?.pendingLoader;
  if (c.gate?.isCurrent?.(batch.token) !== true || state.session.session !== session
    || session.wait !== 'loader' || loader?.kind !== 8 || loader.reason !== 'event-minigame'
    || loader.originMapId !== effect.originMapId || loader.miniId !== effect.miniId
    || effect.originMapId !== session.mapId) return false;
  state.minigame.miniLoaderOwner = {
    session, request: batch.token, mapId: session.mapId, miniId: loader.miniId, loader,
  };
  // Original MiniGame_LoadMiniGame pauses BEFORE reserving loader8.
  callLane(c, 'pauseTimer');
  return true;
}

/**
 * @param {any} c
 * @param {string} site
 * @returns {void}
 */
function resetRoomPaintCounters(c, site) {
  const state = hostState(c);
  state.screen.gameFrame = 0;
  if (typeof state.screen.flashlightPhase === 'number' && lanePatchEnabled(c, 'ROP1-B234')) {
    laneFirePatch(c, 'ROP1-B234', site, { phase: 0 });
    state.screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
  }
  state.screen.pageIndex = 0;
  state.screen.revealShown = 0;
  state.screen.lastDialogueKey = null;
  portraitsOf(c).reset();
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
function handleFrameBoundaryEffect(c, effect, batch) {
  if (hostState(c).session.session?.gamePack?.id !== 1 || effect.owner !== 'loader') return;
  if (effect.phase !== 'retired' && effect.phase !== 'initialized') return;
  if (frameBoundarySkips(effect)) return;
  if (effect.kind === 6 && effect.phase === 'initialized' && effect.reason === 'new-game') {
    handleNewGamePlaytimeBoundary(c);
  }
  if (effect.kind === 8) {
    if (effect.phase === 'initialized') return; // mini Initialize preserves the Process phase
    if (!handleLoader8Boundary(c, effect, batch)) return;
  }
  resetRoomPaintCounters(c, 'frameBoundary:reset-light-phase');
}

/** @param {any} c @returns {void} */
function handleCheckpointLoadEffect(c) {
  // S15-V01 (round 28): a successful pack-1 Continue shows no message.
  if (hostState(c).session.session?.gamePack?.id !== 1) notifyVia(c, '체크포인트를 불러옵니다…');
}

/**
 * @param {any} c
 * @param {any} effect
 * @returns {void}
 */
function handleGameoverResolveEffect(c, effect) {
  // GameOver1's next loader6 Process (-3) zeroes native _lPlayTime.
  callLane(c, 'handleGameoverResolveClock', effect);
}

/** @param {any} c @param {any} _effect @param {any} batch @returns {void} */
function handleCreditsEffect(c, _effect, batch) {
  // GameOver_StepLoad 0x3e250..0x3e260 loads a fresh clip even for BG07.
  callLane(c, 'ensureTrack', 'bgm:7', batch.token, { nativeClipLoad: true });
  if (hostState(c).session.session?.gamePack?.id !== 1) notifyVia(c, '엔딩 크레딧을 표시합니다.');
}

/** @param {any} c @returns {void} */
function handleUseClearEffect(c) {
  const state = hostState(c);
  state.menu.armedUseSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
}

/** @param {any} _c @returns {void} */
function handleShakeEffect(_c) {
  // Native Map_SetEffShake 0x4f560 vibrates 500ms when a shake starts.
  try {
    if (typeof navigator !== 'undefined') navigator.vibrate?.(500);
  } catch {
    /* expected: haptics are best-effort and never break the event */
  }
}

/**
 * @param {any} effect
 * @returns {string | null}
 */
function loadRecordNameFor(effect) {
  if (effect.type === 'bgImage' || effect.type === 'mapImage') {
    return effect.resource ?? bgRecordName(effect.imageId);
  }
  if (effect.type === 'loadSprite') {
    return Number.isInteger(effect.spriteId) && effect.spriteId >= 0 ? `s/RMES${effect.spriteId}` : null;
  }
  if (effect.type === 'portrait') {
    return Number.isInteger(effect.faceId) && effect.faceId > 0 ? `s/RMC${effect.faceId}` : null;
  }
  return effect.resource ?? null;
}

/**
 * @param {any} _c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
function handleLoadRecordEffect(_c, effect, batch) {
  const name = loadRecordNameFor(effect);
  if (name) batch.queueEntryRecordLoad(name);
}

/** @param {any} _c @param {any} _effect @returns {void} */
function handleNoopEffect(_c, _effect) {}

/** @type {Record<string, (c: any, effect: any, batch: any) => void>} */
const EFFECT_HANDLERS = Object.freeze({
  spriteMotion: handleSpriteMotionEffect,
  bgm: handleBgmEffect,
  sound: handleSoundEffect,
  timer: handleTimerEffect,
  timerExpiry: (c) => handleTimerExpiryEffect(c),
  edgeBlocked: (c) => handleEdgeBlockedEffect(c),
  ending: handleNoopEffect,
  profileSave: (c) => handleProfileSaveEffect(c),
  title: handleNoopEffect,
  mapEnter: handleMapEnterEffect,
  mapLoad: (c) => handleMapLoadEffect(c),
  frameBoundary: handleFrameBoundaryEffect,
  checkpointLoad: (c) => handleCheckpointLoadEffect(c),
  gameoverResolve: (c, effect) => handleGameoverResolveEffect(c, effect),
  credits: handleCreditsEffect,
  menu: handleNoopEffect,
  useClear: (c) => handleUseClearEffect(c),
  shakeStart: (c) => handleShakeEffect(c),
  bgImage: handleLoadRecordEffect,
  mapImage: handleLoadRecordEffect,
  loadSprite: handleLoadRecordEffect,
  loadImage: handleLoadRecordEffect,
  closeup: handleLoadRecordEffect,
  portrait: handleLoadRecordEffect,
});

/**
 * Drain-effects processing: BGM/SFX/timer/transition/ending requests are
 * honored, never discarded.
 * @param {any} c
 * @param {any[]} effects
 * @param {number} token
 * @returns {void}
 */
function processEffectsFor(c, effects, token) {
  if (c.gate?.isCurrent?.(token) !== true) return;
  const batch = createEffectBatch(c, effects, token, hostState(c).session.session);
  for (const effect of effects) {
    if (!effect) continue;
    if (effect.type === 'mapEnter') batch.finishEntryBgm();
    const handler = EFFECT_HANDLERS[effect.type];
    if (handler) handler(c, effect, batch);
  }
  batch.finishEntryBgm();
}

// ---------------------------------------------------------------------------
// renderGame state-machine (app.js L17152-17988)
// ---------------------------------------------------------------------------

/**
 * Await the pack-1 synchronous-load barrier before any continuation.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<boolean>}
 */
async function roomPaintBarrierReady(c, token) {
  if (packIdOf(c) !== 1) return true;
  const load = nativeFrameLoadBarrierVia(c, hostState(c).session.session, token);
  if (!load) return true;
  try { await load; } catch { /* expected: the scene preflight below reports the failure */ }
  return c.gate?.isCurrent?.(token) === true;
}

/**
 * Build this frame's scene snapshot (native menu drawMap reads live useData).
 * @param {any} c
 * @param {boolean} scheduledCursorRender
 * @param {boolean} nativeQuickSaveFrame
 * @returns {any}
 */
function buildSceneForPaint(c, scheduledCursorRender, nativeQuickSaveFrame) {
  const state = hostState(c);
  const session = state.session.session;
  const menuOpen = hostOwner(c, 'nativeMenu')?.isOpen?.() === true;
  const sceneSnap = packIdOf(c) === 1 && scheduledCursorRender && menuOpen
    ? session?.snapshot?.() : state.session.lastSnap;
  return buildSceneState(sceneSnap, {
    // The retiring EventMgr frame returns in gameStep before reaching this
    // paint; a live waiting event owns this remaining world draw.
    nativeEventMap: packIdOf(c) === 1 && sceneSnap?.status === 'waiting'
      && !menuOpen && !nativeQuickSaveFrame,
    deferTimerSample: packIdOf(c) === 1 && scheduledCursorRender,
  }, c);
}

/**
 * Menu-return ordering: KeyPressed changes menu state but does not call
 * native Render, so only a scheduled callback may paint it.
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} nativeMenu
 * @returns {{ proceed: boolean, menuReturnPaint: any }}
 */
function resolveMenuEntry(c, token, scheduledCursorRender, nativeMenu) {
  const state = hostState(c);
  if (packIdOf(c) !== 1) return { proceed: true, menuReturnPaint: null };
  const wanted = state.menu.menuRepaintWanted;
  const returned = wanted?.returnToRoom === true;
  const currentReturn = returned && wanted.session === state.session.session && wanted.request === state.session.request;
  if (returned && !currentReturn) state.menu.menuRepaintWanted = null;
  if (nativeMenu?.isOpen?.() !== true && !currentReturn) return { proceed: true, menuReturnPaint: null };
  if (!scheduledCursorRender || token !== state.session.request || c.gate?.isCurrent?.(token) !== true) {
    return { proceed: false, menuReturnPaint: null };
  }
  return { proceed: true, menuReturnPaint: currentReturn ? state.menu.menuRepaintWanted : null };
}

/**
 * A single-use birth/textbox paint receipt must still own the wait.
 * @param {any} c
 * @param {number} token
 * @param {any} session
 * @param {any} receipt
 * @returns {boolean}
 */
function textboxAckAllowsPaint(c, token, session, receipt) {
  const state = hostState(c);
  const ack = session.nativeWaitAck;
  const service = receipt?.service;
  const current = receipt?.session === session && receipt.request === token
    && state.session.request === token && c.gate?.isCurrent?.(token) === true
    && service === session.nativeDialoguePaintReceipt && Boolean(service) && !service.consumed;
  const matches = current && service.textbox === session.dialogue && service.ack === ack
    && service.sequence === session.nativeDialogueServiceCount
    && ack.kind === 'dialogue' && ack.service !== null && session.nativeWaitAckIsCurrent() === true;
  if (!matches) return false;
  service.consumed = true;
  return true;
}

/**
 * GameOver_OnMsgOpen only reserves loader9; prepare its async art now.
 * @param {any} c
 * @param {number} token
 * @param {any} lastSnap
 * @returns {void}
 */
function prepareTerminalEntry(c, token, lastSnap) {
  const state = hostState(c);
  if (packIdOf(c) !== 1 || lastSnap.wait !== 'gameover') return;
  if (token !== state.session.request || c.gate?.isCurrent?.(token) !== true) return;
  const previousOwner = state.terminal.terminalGo;
  const owner = callLane(c, 'ensureGameOverOwner', { loaderProcess: false });
  if (owner && owner !== previousOwner) owner.lastTick = state.timers.lastTick;
}

/**
 * QuikSave_Render owns its native frame before the ordinary room path.
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} menuReturnPaint
 * @returns {{ proceed: boolean, menuReturnPaint: any, nativeQuickSaveFrame: boolean }}
 */
function resolveQuickSaveEntry(c, token, scheduledCursorRender, menuReturnPaint) {
  const state = hostState(c);
  const nativeQuickSaveFrame = state.quicksave.quickSaveState?.nativePack1 === true;
  if (!nativeQuickSaveFrame) return { proceed: true, menuReturnPaint, nativeQuickSaveFrame };
  if (!scheduledCursorRender || paintOwnerOf(c).busy() || callLane(c, 'processQuickSaveRender', token) !== true) {
    return { proceed: false, menuReturnPaint, nativeQuickSaveFrame };
  }
  const nextReturn = state.quicksave.quickSaveState ? menuReturnPaint : state.menu.menuRepaintWanted;
  return { proceed: true, menuReturnPaint: nextReturn, nativeQuickSaveFrame };
}

/**
 * PointPressed does not move the cursor; only its next GameFrame_Render
 * consumes that raw coordinate. Incidental redraws never consume input.
 * @param {any} c
 * @param {any} session
 * @param {boolean} scheduledCursorRender
 * @param {boolean} nativeQuickSaveFrame
 * @returns {void}
 */
function consumeNativeWorldPointEntry(c, session, scheduledCursorRender, nativeQuickSaveFrame) {
  if (!scheduledCursorRender || nativeQuickSaveFrame || !session?.nativeCursorInput) return;
  if (callLane(c, 'quickSaveOwnsInput') === true || paintOwnerOf(c).busy()) return;
  seamFn(c, 'consumeNativeWorldPoint')?.();
}

/**
 * @param {any} c
 * @param {any} session
 * @param {boolean} scheduledCursorRender
 * @returns {void}
 */
function syncNativeCursorEntry(c, session, scheduledCursorRender) {
  if (!scheduledCursorRender || !session?.nativeCursorInput || paintOwnerOf(c).busy()) return;
  seamFn(c, 'syncNativeCursorMovementMode')?.();
  const state = hostState(c);
  state.session.lastSnap = { ...state.session.lastSnap, nativeCursorInput: session.nativeCursorInput.snapshot() };
}

/**
 * @param {any} c
 * @param {boolean} pack1
 * @param {any} minimap
 * @returns {boolean}
 */
function titleOrMinimapEntryBlocks(c, pack1, minimap) {
  if (callLane(c, 'nativeTitleReturnOwnsInput') === true) return true;
  return pack1 && minimap?.isOpen?.() === true;
}

/**
 * Incidental callbacks cannot repaint a logically closed acquisition or
 * queued final textbox before its owning scheduled event tick consumes it.
 * @param {any} c
 * @param {number} token
 * @param {any} session
 * @param {any} receipt
 * @param {boolean} pack1
 * @returns {boolean}
 */
function pendingTextboxEntryBlocks(c, token, session, receipt, pack1) {
  if (!pack1 || session?.hasPendingNativeWaitAck?.() !== true) return false;
  return !textboxAckAllowsPaint(c, token, session, receipt);
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} lastSnap
 * @returns {boolean}
 */
function terminalEntryBlocks(c, token, lastSnap) {
  if (!lastSnap || (lastSnap.wait !== 'gameover' && lastSnap.wait !== 'credits')) return false;
  prepareTerminalEntry(c, token, lastSnap);
  return true; // terminal owns canvas; preflight never paints
}

/**
 * @param {boolean} pack1
 * @param {any} lastSnap
 * @returns {boolean}
 */
function loaderOrSkipEntryBlocks(pack1, lastSnap) {
  if (pack1 && lastSnap?.wait === 'loader') return true;
  return lastSnap?.skipping === true;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} nativeMenu
 * @param {boolean} pack1
 * @returns {boolean}
 */
function quitSaveEntryBlocks(c, token, scheduledCursorRender, nativeMenu, pack1) {
  if (!pack1 || nativeMenu?.isOpen?.() !== true) return false;
  if (!scheduledCursorRender || paintOwnerOf(c).busy()) return true;
  return callLane(c, 'processNativeQuitSaveRender', token) !== true;
}

/**
 * Early frame ownership checks (title/minimap/menu/terminal/quicksave input).
 * @param {any} c
 * @param {number} token
 * @param {any} textboxServiceReceipt
 * @param {boolean} scheduledCursorRender
 * @returns {{ proceed: boolean, menuReturnPaint?: any, nativeQuickSaveFrame?: boolean }}
 */
function resolveRoomPaintEntry(c, token, textboxServiceReceipt, scheduledCursorRender) {
  const state = hostState(c);
  const nativeMenu = hostOwner(c, 'nativeMenu');
  const pack1 = packIdOf(c) === 1;
  if (titleOrMinimapEntryBlocks(c, pack1, hostOwner(c, 'minimapController'))) return { proceed: false };
  const menuEntry = resolveMenuEntry(c, token, scheduledCursorRender, nativeMenu);
  if (!menuEntry.proceed) return { proceed: false };
  const session = state.session.session;
  if (pendingTextboxEntryBlocks(c, token, session, textboxServiceReceipt, pack1)) return { proceed: false };
  const lastSnap = state.session.lastSnap;
  if (terminalEntryBlocks(c, token, lastSnap)) return { proceed: false };
  if (loaderOrSkipEntryBlocks(pack1, lastSnap)) return { proceed: false };
  const quick = resolveQuickSaveEntry(c, token, scheduledCursorRender, menuEntry.menuReturnPaint);
  if (!quick.proceed) return { proceed: false };
  if (quitSaveEntryBlocks(c, token, scheduledCursorRender, nativeMenu, pack1)) return { proceed: false };
  consumeNativeWorldPointEntry(c, session, scheduledCursorRender, quick.nativeQuickSaveFrame);
  syncNativeCursorEntry(c, session, scheduledCursorRender);
  return { proceed: true, menuReturnPaint: quick.menuReturnPaint, nativeQuickSaveFrame: quick.nativeQuickSaveFrame };
}

/**
 * @param {any} c
 * @param {any} options
 * @returns {any}
 */
function createRoomPaintContext(c, options) {
  return {
    c,
    token: options.token,
    scheduledCursorRender: options.scheduledCursorRender,
    menuHolds: options.menuHolds,
    menuReturnPaint: options.menuReturnPaint,
    nativeQuickSaveFrame: options.nativeQuickSaveFrame,
    paintedSession: options.paintedSession,
    sceneState: options.sceneState,
    roomTimerPaint: options.roomTimerPaint,
    quickHolds: options.quickHolds,
    quickAtPaint: options.quickAtPaint,
    cursorPaint: options.cursorPaint,
    paintedFace: options.paintedFace,
    paintedAdvances: options.paintedAdvances,
    paintedMapEffect: options.paintedMapEffect,
    cursorDispatchedInMap: false,
    cursorMenuCloseEpoch: null,
    cursorMenuDispatchedEvent: false,
    cursorDispatchedQuickSave: false,
    cursorHeldQuickSaveConfirm: false,
    acquireCommittedInCommit: false,
  };
}

/**
 * Install the scene's native cursor-paint receipt callback (map layer owns
 * Cursor_doingOkKey dispatch; the previous complete frame stands on a hold).
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function installCursorPaintCallback(c, ctx) {
  if (ctx.paintedSession?.gamePack?.id !== 1 || !ctx.cursorPaint || !ctx.sceneState.map) return;
  const state = hostState(c);
  const token = ctx.token;
  const paintOwner = paintOwnerOf(c);
  ctx.sceneState.map.nativeCursorPaint = () => {
    if (!paintOwner.isOwner(token) || c.gate?.isCurrent?.(token) !== true
      || token !== state.session.request || state.session.session !== ctx.paintedSession
      || ctx.cursorDispatchedInMap) return null;
    const holdCompletion = callLane(c, 'roomCompletionHold', {
      // Approved ROP1-B137 (S15-01): the APK lets an owner-replacing Cursor_doingOkKey preempt QuikSave_Render step 3 -> 2 before GameData_SaveGame runs; the port holds that completion (and any same-frame paused-zero timer tail) until the save write frame.
      // Approved ROP1-B273 (S21-V01): same hold for the notebook Quit-tab save (QuitMenu_ProcessSave 0x5b8d4): while pendingNativeQuitSave is in phase 3 or 2 the room completion is held until GameData_SaveGame writes.
      token,
      quickHolds: ctx.quickHolds,
      quickAtPaint: ctx.quickAtPaint,
      menuHolds: ctx.menuHolds,
    }) === true;
    const finish = seamFn(c, 'finishNativeCursorPaint');
    if (!finish || finish(ctx.cursorPaint, token, { deferMenuClose: ctx.menuHolds, holdCompletion }) !== true) {
      if (ctx.cursorPaint.held === true) {
        ctx.cursorDispatchedInMap = true;
        ctx.cursorHeldQuickSaveConfirm = true;
      }
      return null;
    }
    ctx.cursorDispatchedInMap = true;
    const live = ctx.paintedSession.snapshot();
    ctx.paintedMapEffect = live.mapEffect ?? null;
    const dispatched = ctx.cursorPaint.dispatched === true;
    if (ctx.menuHolds && dispatched) ctx.cursorMenuDispatchedEvent = true;
    // Cursor_doingOkKey may queue an empty event whose function installs
    // GameFrame_SetElementFunc in the same tick; close for any real dispatch.
    if (ctx.menuHolds && dispatched) ctx.cursorMenuCloseEpoch = hostOwner(c, 'nativeMenu').snapshot().epoch;
    if (ctx.quickHolds && dispatched) ctx.cursorDispatchedQuickSave = true;
    return { mapEffect: live.mapEffect ?? null,
      focusSpot: ['spot', 'hold', 'cancel'].includes(live.focus?.phase) ? { ...live.focus } : null };
  };
}

/**
 * Retire a quicksave owner through the save lane's canonical seam (B237/B255/
 * B261 gate + telemetry live there), then release this paint.
 * @param {any} c
 * @param {any} ctx
 * @param {boolean} [finishOwner]
 * @returns {void}
 */
function abortQuickSave(c, ctx, finishOwner = true) {
  // Approved ROP1-B237 (S15-02): the APK leaves the QuikSave popup record armed when an OK-animation event takes the frame (the bag and Quit tab draw it and the title's first key starts the load); the port retires the notice with its owner.
  // Approved ROP1-B255 (S08-Y04): the same retirement is approved for an interruption after the write (저장완료) as well as before it; it goes beyond ROP1-B137's save hold, which only guarantees the checkpoint write, and keeps the bag/Quit/title screens free of a stale popup.
  // Approved ROP1-B261 (S08-V01): the APK keeps GameFrame+0x30 paused
  // through a room event that pre-empts a quick save (PlaytimePause(1)
  // 0x3d6d8; only the room GameFrame_Process 0x3ddd8 resumes it); the
  // port resumes and re-anchors the running clock at this retire handoff
  // exactly like Approved ROP1-B253 for the notebook.
  callLane(c, 'retireQuickSaveOnCursorEvent', {
    token: ctx.token,
    paintedSession: ctx.paintedSession,
    quickAtPaint: ctx.quickAtPaint,
    cursorDispatched: ctx.cursorDispatchedQuickSave,
  });
  if (finishOwner) paintOwnerOf(c).finish(ctx.token);
}

/**
 * RTGM29/30 popup fallback text under Approved ROP1-B381: the spaced
 * correction while the patch is enabled, the native unspaced text otherwise.
 * @param {boolean} done
 * @param {boolean} patched
 * @returns {string}
 */
function quickSaveFallbackText(done, patched) {
  if (patched) return done ? '저장 완료' : '저장 중';
  return done ? '저장완료' : '저장중';
}

/**
 * @param {any} c
 * @param {any} quickAtPaint
 * @returns {any}
 */
function quickSaveNotice(c, quickAtPaint) {
  try {
    // Approved ROP1-B381 (S08-02): the APK shows RTGM29 '저장중' / RTGM30 '저장완료' verbatim; the pack-1 status mirror publishes exactly the popup text ('저장 중' / '저장 완료') via getUiText and here in the fallback.
    const menuText = seamFn(c, 'menuUiText');
    const done = quickAtPaint.phase === QUICKSAVE_PHASE_DONE;
    const patched = rop1PatchEnabled(c, 'ROP1-B381');
    const fallback = quickSaveFallbackText(done, patched);
    // The catalog delegate fires B381 on its own; only the seam-less fallback
    // reports here, and never under strict-original.
    if (!menuText && patched) rop1FirePatch(c, 'ROP1-B381', 'quickSaveNotice:text');
    const text = menuText
      ? menuText(done ? QUICKSAVE_DONE_TEXT_ID : QUICKSAVE_SAVING_TEXT_ID, fallback)
      : fallback;
    const notice = describeCommonNoticeDraw({ text, width: /** @type {any} */ (QUICKSAVE_NOTICE_WIDTH) });
    if (!c.renderer?.font) throw new Error('native common notice: recovered bitmap font required');
    return notice;
  } catch {
    /* expected: missing notice art retires the save owner below */
    return null;
  }
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<any | null>}
 */
async function prepareQuickSaveFrame(c, ctx) {
  const state = hostState(c);
  const token = ctx.token;
  const paintOwner = paintOwnerOf(c);
  let prepared = null;
  try {
    prepared = await c.renderer.prepareScene(ctx.sceneState);
  } catch {
    /* expected: a failed private composition keeps the previous frame */
    abortQuickSave(c, ctx);
    return null;
  }
  if (!paintOwner.isOwner(token)) {
    abortQuickSave(c, ctx, false);
    return null;
  }
  if (c.gate?.isCurrent?.(token) !== true || state.session.session !== ctx.paintedSession
    || !state.quicksave.quickSaveState || state.quicksave.quickSaveState.gen !== ctx.quickAtPaint.gen) {
    abortQuickSave(c, ctx);
    return null;
  }
  if (!prepared || prepared.status !== 'ready') {
    abortQuickSave(c, ctx);
    return null;
  }
  return prepared;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} notice
 * @returns {void}
 */
function publishQuickSaveNotice(c, ctx, notice) {
  const state = hostState(c);
  if (!ctx.quickAtPaint.nativePack1) return;
  let already = false;
  try {
    const statusEl = domOf(c, 'status');
    if (statusEl) already = statusEl.textContent === notice.text;
    else if (state.quicksave.quickSaveState) already = state.quicksave.quickSaveState.publishedText === notice.text;
  } catch {
    /* expected: a detached status mirror never blocks the save notice */
    already = false;
  }
  if (already) return;
  try { notifyVia(c, notice.text); } catch { /* expected: notice mirroring is best-effort */ }
  try {
    if (state.quicksave.quickSaveState) state.quicksave.quickSaveState.publishedText = notice.text;
  } catch {
    /* expected: readback mirrors are best-effort on stub owners */
  }
}

/**
 * Drawable-probe parity with `paintNativeChoice`: probe the cursor art on
 * the target context before any draw-list op exists, so broken/pending
 * art still aborts with the clear unavailable-art error.
 * @param {any} target
 * @param {any} choiceAssets
 * @returns {void}
 */
function probeChoiceCursorArt(target, choiceAssets) {
  const art = choiceAssets?.rmgm?.[1];
  if (art === null || art === undefined) return;
  const ctx = target?.ctx;
  if (!ctx || typeof ctx.createPattern !== 'function') {
    throw new Error('native choice art unavailable: p/RMGM[1] cannot be validated (target context has no drawable probe)');
  }
  let pattern = null;
  try {
    pattern = ctx.createPattern(art, 'no-repeat');
  } catch (err) {
    const name = /** @type {any} */ (err)?.name ?? 'Error';
    throw new Error(`native choice art unavailable: p/RMGM[1] not drawable on target context (${name})`, { cause: err });
  }
  if (pattern === null || pattern === undefined) {
    throw new Error('native choice art unavailable: p/RMGM[1] not drawable on target context (rejected source)');
  }
}

/**
 * Route one composed-scene choice callback: on fb565 targets return the
 * Draw-List IR envelope (executed once by `Rop1Renderer.paintComposedScene`
 * onto the stage framebuffer); elsewhere paint imperatively as before.
 * @param {any} target
 * @param {any} choicePlan
 * @param {any} choiceAssets
 * @returns {any}
 */
function commitChoiceOverlay(target, choicePlan, choiceAssets) {
  if (choicePlan?.close === true) return undefined;
  if (target?.fb?.kind !== 'rop1-fb565') return paintNativeChoice(target, choicePlan, choiceAssets);
  validateNativeChoiceAssets(choicePlan, choiceAssets);
  probeChoiceCursorArt(target, choiceAssets);
  return choicePlanToDrawList(choicePlan, choiceAssets, target.font);
}

/**
 * Route one composed-scene acquisition callback (see `commitChoiceOverlay`).
 * @param {any} target
 * @param {any} model
 * @param {any} assets
 * @param {boolean} framePhase
 * @returns {any}
 */
function commitAcquireOverlay(target, model, assets, framePhase) {
  if (target?.fb?.kind === 'rop1-fb565') return acquisitionToDrawList(model, assets, framePhase, target.font);
  return paintAcquisition(target, model, assets, framePhase);
}

/**
 * Route one composed-scene common-notice callback (see `commitChoiceOverlay`).
 * @param {any} target
 * @param {any} notice
 * @returns {any}
 */
function commitNoticeOverlay(target, notice) {
  if (target?.fb?.kind === 'rop1-fb565') return commonNoticeToDrawList(notice, target.font);
  return paintCommonNotice(target, notice);
}

/**
 * Commit the visible room+notice frame and publish its receipt.
 * @param {any} c
 * @param {any} ctx
 * @param {any} prepared
 * @param {any} notice
 * @returns {boolean}
 */
function commitQuickSaveFrame(c, ctx, prepared, notice) {
  const state = hostState(c);
  const token = ctx.token;
  let result = null;
  try {
    result = c.renderer.commitPreparedScene(prepared, {
      choice: (/** @type {any} */ target) => commitNoticeOverlay(target, notice),
    });
  } catch {
    /* expected: a failed notice stroke keeps the preceding complete frame */
    abortQuickSave(c, ctx);
    return false;
  }
  if (!result || result.status !== 'painted') {
    abortQuickSave(c, ctx);
    return false;
  }
  if (result.geometry) state.screen.lastGeometry = result.geometry;
  if (c.gate?.isCurrent?.(token) !== true || state.session.session !== ctx.paintedSession
    || !state.quicksave.quickSaveState || state.quicksave.quickSaveState.gen !== ctx.quickAtPaint.gen) {
    abortQuickSave(c, ctx);
    return false;
  }
  c.renderer.present();
  if (!ctx.cursorHeldQuickSaveConfirm && ctx.roomTimerPaint
    && (ctx.roomTimerPaint.expiryRemainingMs ?? ctx.roomTimerPaint.remainingMs) <= 0) {
    callLane(c, 'finishNativeRoomTimerPaint', ctx.roomTimerPaint);
  }
  callLane(c, 'commitQuickSavePaint', { gen: ctx.quickAtPaint.gen, phase: ctx.quickAtPaint.phase });
  publishQuickSaveNotice(c, ctx, notice);
  if (ctx.quickAtPaint.nativePack1 && ctx.scheduledCursorRender) {
    // QuikSave calls GameFrame_Render, including drawAniObj and cursor draw
    // counters. It does not call EventMgr/didRender advancement.
    commitPlacementAdvances(c, ctx);
    state.session.lastSnap = ctx.paintedSession.snapshot();
  }
  abortQuickSave(c, ctx);
  if (c.gate?.isCurrent?.(token) && state.session.session === ctx.paintedSession && !state.session.halt) {
    callLane(c, 'syncChrome');
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
async function paintQuickSaveRoomFrame(c, ctx) {
  // Exclusive QuikSave owner: touch -> shared ProcessSave -> GameFrame_Render
  // (room+HUD) -> drawPopupMsg LAST. The notice plan preflights before any
  // visible write, so the prior complete frame stands through pending/stale.
  const notice = quickSaveNotice(c, ctx.quickAtPaint);
  if (!notice) {
    abortQuickSave(c, ctx);
    return false;
  }
  if (c.gate?.isCurrent?.(ctx.token) !== true || hostState(c).session.session !== ctx.paintedSession
    || !hostState(c).quicksave.quickSaveState
    || hostState(c).quicksave.quickSaveState.gen !== ctx.quickAtPaint.gen) {
    abortQuickSave(c, ctx);
    return false;
  }
  const prepared = await prepareQuickSaveFrame(c, ctx);
  if (!prepared) return false;
  return commitQuickSaveFrame(c, ctx, prepared, notice);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function commitPlacementAdvances(c, ctx) {
  const placedSprites = placedSpritesOf(c);
  for (const advance of ctx.paintedAdvances) {
    placedSprites.commit(advance.resourceId, advance.rendered);
  }
  if (ctx.paintedMapEffect && ctx.sceneState.map && !ctx.sceneState.map.covered) {
    ctx.paintedSession.commitMapEffectDraw?.(ctx.paintedMapEffect);
  }
}

/**
 * Notebook frame render callback (room base under the complete composition).
 * @param {any} c
 * @param {any} ctx
 * @returns {(prepared: any) => Promise<boolean | 'halt'>}
 */
function menuRoomRenderCallback(c, ctx) {
  const state = hostState(c);
  const token = ctx.token;
  const paintOwner = paintOwnerOf(c);
  return async (prepared) => {
    if (callLane(c, 'nativeTitleReturnOwnsInput') === true) return false;
    if (callLane(c, 'beginOverviewMenuRender', prepared, token, ctx.scheduledCursorRender) !== true) return false;
    const result = await c.renderer.render(ctx.sceneState);
    if (!paintOwner.isOwner(token)) return false; // superseded: commit nothing
    if (c.gate?.isCurrent?.(token) !== true || state.session.session !== ctx.paintedSession) return false;
    if (!result || result.status !== 'painted') return false;
    if (result.geometry) state.screen.lastGeometry = result.geometry;
    state.session.lastSnap = ctx.paintedSession.snapshot();
    if (state.session.lastSnap.error || state.session.lastSnap.wait === 'blocked') return 'halt';
    callLane(c, 'syncChrome');
    if (inspectOn(c)) callLane(c, 'buildInspector');
    return true;
  };
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {number} token
 * @returns {Promise<string>}
 */
async function runMenuComposition(c, ctx, token) {
  const compose = seamFn(c, 'composeMenuFrame');
  if (!compose) return 'missing';
  // While the notebook owns the screen the ENTIRE menu composition runs
  // through the pending-first coordinator: preflight resolves every required
  // layer without touching visible pixels, then the synchronous commit lands
  // the full composition atomically.
  try {
    return await compose({
      preflight: () => callLane(c, 'preflightMenuComposition', token, hostOwner(c, 'nativeMenu')?.snapshot?.()),
      renderRoom: menuRoomRenderCallback(c, ctx),
      commit: (/** @type {any} */ prepared) => callLane(c, 'commitMenuComposition', prepared, token, ctx.scheduledCursorRender),
    });
  } catch (error) {
    /* expected: a rejected composition leaves the previous complete frame */
    logHostError(c, error);
    return 'stale';
  }
}

/**
 * GMenuFrame_drawMap 0x3b030 calls drawMap on every notebook paint;
 * drawAniObj 0x3a304..0x3a324 stores rendered+1 even for empty frames.
 * @param {any} c
 * @param {any} ctx
 * @param {number} token
 * @param {string} status
 * @returns {boolean}
 */
function menuPlacementVisible(c, ctx, token, status) {
  if (status !== 'painted') return false;
  if (ctx.paintedSession?.gamePack?.id !== 1) return false;
  if (paintOwnerOf(c).isOwner(token) !== true) return false;
  if (c.gate?.isCurrent?.(token) !== true) return false;
  if (hostState(c).session.session !== ctx.paintedSession) return false;
  return Boolean(ctx.sceneState.map && !ctx.sceneState.map.covered);
}

/**
 * GMenuFrame_Render continues note/tab/cancel after its drawMap callback
 * installs EventMgr. Approved ROP1-B253 (S08-Y02) cadence/playtime handoff is
 * owned by the save lane's canonical retire seam.
 * @param {any} c
 * @param {any} ctx
 * @param {number} token
 * @returns {void}
 */
function retireMenuOwnerAfterFrame(c, ctx, token) {
  if (ctx.cursorMenuCloseEpoch === null) return;
  // Approved ROP1-B253 (S08-Y02): Cursor_doingOkKey 0x309e4 dispatched an
  // event from this notebook draw (GMenuFrame_drawMap 0x3b030 ->
  // drawMap 0x4fb38 -> Cursor_drawCursor 0x30a98). The APK leaves the
  // notebook's 20 fps (GMenuFrame_Initialize 0x3b208 -> 0x56760) and
  // PlaytimePause(1) (0x3d900) in force through the event; the port
  // instead runs the same event exactly like the no-notebook control:
  // the selected room cadence and play time running (EventMgr_OnMsgEvent
  // 0x377f0 does not touch either; only GameFrame_SetElementFunc 0x3dbbc
  // -> MyTimer_setFrameRateDefault 0x56740 restores them at event end).
  callLane(c, 'retireNotebookDispatchOwner', {
    token,
    paintedSession: ctx.paintedSession,
    closeEpoch: ctx.cursorMenuCloseEpoch,
    dispatched: ctx.cursorMenuDispatchedEvent,
  });
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function finishMenuHalt(c, token) {
  const state = hostState(c);
  paintOwnerOf(c).finish(token);
  pauseWithBoundary(state.session.lastSnap.error
    ? callLane(c, 'wrapHalt', state.session.lastSnap.error)
    : new Error('세션이 차단되었습니다.'), token, c);
}

/**
 * Non-ready preflight and stale owners commit nothing. A moved owner schedules
 * its bounded latest-selection retry here, on release.
 * @param {any} c
 * @param {string} status
 * @param {number} token
 * @returns {void}
 */
function scheduleMenuRetry(c, status, token) {
  if (status !== 'stale' && status !== 'superseded') return;
  const nativeMenu = hostOwner(c, 'nativeMenu');
  if (nativeMenu?.isOpen?.() !== true || c.gate?.isCurrent?.(token) !== true) return;
  const live = nativeMenu.snapshot();
  hostState(c).menu.menuRepaintWanted = { epoch: live.epoch, rev: live.rev };
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
async function paintMenuRoomFrame(c, ctx) {
  const state = hostState(c);
  const token = ctx.token;
  const status = await runMenuComposition(c, ctx, token);
  if (status === 'missing') {
    paintOwnerOf(c).finish(token);
    return false;
  }
  if (menuPlacementVisible(c, ctx, token, status)) commitPlacementAdvances(c, ctx);
  retireMenuOwnerAfterFrame(c, ctx, token);
  if (status === 'halt') {
    finishMenuHalt(c, token);
    return false;
  }
  scheduleMenuRetry(c, status, token);
  paintOwnerOf(c).finish(token);
  if (c.gate?.isCurrent?.(token) === true && state.session.session === ctx.paintedSession && !state.session.halt) {
    callLane(c, 'syncChrome');
  }
  return true;
}

/**
 * @param {any} ctx
 * @param {string} prefix
 * @param {any} error
 * @returns {void}
 */
function abortChoicePaint(ctx, prefix, error) {
  const c = ctx.c;
  const state = hostState(c);
  paintOwnerOf(c).finish(ctx.token);
  if (c.gate?.isCurrent?.(ctx.token) === true && state.session.session === ctx.paintedSession) {
    notifyVia(c, `${prefix}: ${error.message}`);
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
  }
}

/**
 * @param {number} packId
 * @param {any} ctrlSnap
 * @returns {boolean}
 */
function isPaintableChoiceSnap(packId, ctrlSnap) {
  if (!ctrlSnap || ctrlSnap.detached === true || ctrlSnap.closed === true) return false;
  // Pack1 phase0 is serviced by the next gameStep before this paint.
  if (packId !== 1 && ctrlSnap.phase === 0) return true;
  return Number.isInteger(ctrlSnap.phase) && ctrlSnap.phase >= 1 && ctrlSnap.phase <= 9;
}

/**
 * @param {any} ctx
 * @param {any} maybeOwner
 * @param {any} ctrlSnap
 * @returns {boolean}
 */
function revalidateChoiceOwner(ctx, maybeOwner, ctrlSnap) {
  const c = ctx.c;
  const state = hostState(c);
  if (paintOwnerOf(c).isOwner(ctx.token) !== true || c.gate?.isCurrent?.(ctx.token) !== true
    || state.session.session !== ctx.paintedSession) return false;
  let fresh = null;
  try { fresh = state.session.session.snapshot(); } catch { fresh = null; }
  if (!fresh || fresh.wait !== 'select' || !fresh.select || fresh.select.id !== maybeOwner.id) return false;
  let freshCtrl = null;
  try { freshCtrl = maybeOwner.controller.snapshot(); } catch { freshCtrl = null; }
  return Boolean(freshCtrl && freshCtrl.id === maybeOwner.id && freshCtrl.phase === ctrlSnap.phase
    && freshCtrl.selection === ctrlSnap.selection && freshCtrl.detached !== true);
}

/**
 * @param {any} ctx
 * @returns {Promise<any>}
 */
async function preflightChoiceForRender(ctx) {
  const c = ctx.c;
  const maybeOwner = callLane(c, 'syncChoiceOwner');
  if (!maybeOwner || maybeOwner.session !== ctx.paintedSession) return { status: 'none' };
  let ctrlSnap = null;
  try { ctrlSnap = maybeOwner.controller.snapshot(); } catch { ctrlSnap = null; }
  if (!isPaintableChoiceSnap(ctx.paintedSession?.gamePack?.id, ctrlSnap)) return { status: 'none' };
  let plan = null;
  try {
    plan = buildNativeChoicePlan(ctrlSnap);
  } catch (error) {
    paintOwnerOf(c).finish(ctx.token);
    notifyVia(c, `선택지 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return { status: 'abort' };
  }
  let assets = null;
  if (/** @type {any} */ (plan)?.close === true) {
    // Close plans need no art (validate returns true without assets).
    try {
      validateNativeChoiceAssets(plan, undefined);
    } catch (error) {
      paintOwnerOf(c).finish(ctx.token);
      notifyVia(c, `선택지 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
      return { status: 'abort' };
    }
  } else {
    try {
      assets = await callLane(c, 'resolveChoiceArt');
    } catch (error) {
      abortChoicePaint(ctx, '선택지 자료가 부족합니다', error);
      return { status: 'abort' };
    }
  }
  if (!revalidateChoiceOwner(ctx, maybeOwner, ctrlSnap)) {
    paintOwnerOf(c).finish(ctx.token);
    return { status: 'abort' };
  }
  if (/** @type {any} */ (plan)?.close !== true) {
    try {
      validateNativeChoiceAssets(plan, assets);
    } catch (error) {
      abortChoicePaint(ctx, '선택지 자료가 부족합니다', error);
      return { status: 'abort' };
    }
  }
  return {
    status: 'ready',
    choicePlan: plan,
    choiceAssets: assets,
    choiceOwnerAtPaint: maybeOwner,
    choicePhaseAtPaint: ctrlSnap.phase,
    choiceSelectionAtPaint: ctrlSnap.selection,
  };
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function acquireSeamAvailable(c) {
  return typeof seamFn(c, 'sessionAcquireModel') === 'function'
    && typeof hostState(c).session.sessionPopupSeq === 'number';
}

/**
 * Resolve the two original acquisition art pieces (per-type icon + RMGC[4]).
 * @param {any} c
 * @param {any} model
 * @returns {Promise<any>}
 */
async function resolveAcquisitionArtFor(c, model) {
  if (!model || model.kind !== 'native-acquisition') {
    throw new Error('획득 알림 원본 자료가 없습니다: 모델이 없습니다.');
  }
  const need = model.type === 1
    ? { group: 'p/_IMG_G_UI', child: 0, label: 'p/_IMG_G_UI' }
    : model.type === 2
      ? { group: 'p/RMKW', child: 0, label: 'p/RMKW' }
      : { group: 'p/RMI', child: model.itemId, label: 'p/RMI' };
  let iconItems = null;
  let rmgcItems = null;
  try {
    iconItems = childItemsFor(c, need.group);
    rmgcItems = childItemsFor(c, 'p/RMGC');
  } catch {
    /* expected: a missing original group is reported below */
    iconItems = null;
    rmgcItems = null;
  }
  const iconItem = Array.isArray(iconItems) ? iconItems[need.child] ?? null : null;
  const arrowItem = Array.isArray(rmgcItems) ? rmgcItems[4] ?? null : null;
  if (!iconItem || !arrowItem) throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  const [icon, arrow] = await Promise.all([
    c.renderer.loadImage(iconItem.url, iconItem.format),
    c.renderer.loadImage(arrowItem.url, arrowItem.format),
  ]);
  if (icon === null || icon === undefined || arrow === null || arrow === undefined) {
    throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  }
  const rmgc = [];
  rmgc[4] = arrow;
  if (model.type === 1) {
    const gameUi = [];
    gameUi[0] = icon;
    return { gameUi, rmgc };
  }
  if (model.type === 2) {
    const rmkw = [];
    rmkw[0] = icon;
    return { rmkw, rmgc };
  }
  const rmi = [];
  rmi[model.itemId] = icon;
  return { rmi, rmgc };
}

/**
 * @param {any} ctx
 * @param {boolean} seamAvailable
 * @returns {Promise<any>}
 */
async function preflightAcquireForRender(ctx, seamAvailable) {
  const c = ctx.c;
  const state = hostState(c);
  if (ctx.paintedSession?.gamePack?.id !== 1 || !seamAvailable) return { status: 'ok', preflight: null };
  const model = callLane(c, 'sessionAcquireModel');
  if (!model) return { status: 'ok', preflight: null };
  const acquireSeq = state.session.sessionPopupSeq;
  const acquireIdentity = acquisitionIdentityOf(model);
  let preflight = null;
  try {
    const acquireAssets = await resolveAcquisitionArtFor(c, model);
    validateAcquisitionAssets(model, acquireAssets);
    if (paintOwnerOf(c).isOwner(ctx.token) && c.gate?.isCurrent?.(ctx.token)
      && state.session.session === ctx.paintedSession && acquireSeq === state.session.sessionPopupSeq) {
      const freshAcquire = callLane(c, 'sessionAcquireModel');
      if (freshAcquire && popupAckStillValid(acquireIdentity, acquisitionIdentityOf(freshAcquire),
        acquireSeq, state.session.sessionPopupSeq)) {
        preflight = { model, assets: acquireAssets, seq: acquireSeq, identity: acquireIdentity };
      }
    }
  } catch {
    /* expected: missing acquisition art keeps the legacy post-commit fallback */
    preflight = null;
  }
  if (paintOwnerOf(c).isOwner(ctx.token) !== true || c.gate?.isCurrent?.(ctx.token) !== true
    || state.session.session !== ctx.paintedSession) {
    paintOwnerOf(c).finish(ctx.token);
    return { status: 'abort', preflight: null };
  }
  return { status: 'ok', preflight };
}

/**
 * @param {any} c
 * @param {boolean} seamAvailable
 * @param {any} preflight
 * @returns {boolean}
 */
function acquireCommittable(c, seamAvailable, preflight) {
  if (!seamAvailable || !preflight) return false;
  const state = hostState(c);
  if (preflight.seq !== state.session.sessionPopupSeq) return false;
  const freshAcquire = callLane(c, 'sessionAcquireModel');
  return Boolean(freshAcquire) && popupAckStillValid(preflight.identity,
    acquisitionIdentityOf(freshAcquire), preflight.seq, state.session.sessionPopupSeq);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} preflight
 * @param {any} gate
 * @param {any} outcome
 * @returns {Promise<boolean>}
 */
async function paintChoiceCommittedFrame(c, ctx, preflight, gate, outcome) {
  const state = hostState(c);
  const choicePlan = preflight.choicePlan;
  // Final pre-commit target-context probe (non-visible brand check).
  if (choicePlan.close !== true) {
    try {
      callLane(c, 'probeChoiceDrawable', c.renderer, preflight.choiceAssets);
    } catch (error) {
      abortChoicePaint(ctx, '선택지 자료가 부족합니다', error);
      return false;
    }
  }
  if (callLane(c, 'choiceReceiptCurrent', preflight.choiceOwnerAtPaint, preflight.choicePhaseAtPaint,
    preflight.choiceSelectionAtPaint, ctx.token) !== true) {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  let prep = null;
  try {
    prep = await c.renderer.prepareScene(ctx.sceneState);
  } catch (error) {
    paintOwnerOf(c).finish(ctx.token);
    if (c.gate?.isCurrent?.(ctx.token) !== true) return false;
    pauseWithBoundary(error, ctx.token, c);
    return false;
  }
  if (callLane(c, 'choiceReceiptCurrent', preflight.choiceOwnerAtPaint, preflight.choicePhaseAtPaint,
    preflight.choiceSelectionAtPaint, ctx.token) !== true) {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  // Revalidate the preflighted popup immediately before commit: a moved owner
  // commits room+choice only, and the legacy overlay re-decides itself.
  const capturedAcquire = acquireCommittable(c, gate.seamAvailable, gate.preflight) ? gate.preflight : null;
  let commitResult = null;
  try {
    commitResult = c.renderer.commitPreparedScene(prep, {
      choice: (/** @type {any} */ target) => commitChoiceOverlay(target, choicePlan, preflight.choiceAssets),
      ...(capturedAcquire ? {
        acquire: (/** @type {any} */ target) => commitAcquireOverlay(target, capturedAcquire.model, capturedAcquire.assets,
          acquisitionFramePhase(state.screen.gameFrame)),
      } : {}),
    });
  } catch (error) {
    abortChoicePaint(ctx, '선택지 형성에 실패했습니다', error);
    return false;
  }
  if (!commitResult || commitResult.status !== 'painted') {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  if (commitResult.geometry) state.screen.lastGeometry = commitResult.geometry;
  outcome.choiceCommitted = true;
  if (capturedAcquire) outcome.acquireCommittedInCommit = true;
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} gate
 * @param {any} outcome
 * @returns {Promise<boolean>}
 */
async function paintAcquireCommittedFrame(c, ctx, gate, outcome) {
  const state = hostState(c);
  let prep = null;
  try {
    prep = await c.renderer.prepareScene(ctx.sceneState);
  } catch (error) {
    paintOwnerOf(c).finish(ctx.token);
    if (c.gate?.isCurrent?.(ctx.token) !== true) return false;
    pauseWithBoundary(error, ctx.token, c);
    return false;
  }
  if (paintOwnerOf(c).isOwner(ctx.token) !== true) return false;
  if (c.gate?.isCurrent?.(ctx.token) !== true || state.session.session !== ctx.paintedSession) {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  const capturedRoomAcquire = acquireCommittable(c, gate.seamAvailable, gate.preflight) ? gate.preflight : null;
  let result = null;
  try {
    result = c.renderer.commitPreparedScene(prep, capturedRoomAcquire ? {
      acquire: (/** @type {any} */ target) => commitAcquireOverlay(target, capturedRoomAcquire.model, capturedRoomAcquire.assets,
        acquisitionFramePhase(state.screen.gameFrame)),
    } : {});
  } catch (error) {
    abortChoicePaint(ctx, '획득 팝업 형성에 실패했습니다', error);
    return false;
  }
  if (!result || result.status !== 'painted') {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  if (result.geometry) state.screen.lastGeometry = result.geometry;
  if (capturedRoomAcquire) outcome.acquireCommittedInCommit = true;
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
async function paintPlainCommittedFrame(c, ctx) {
  const state = hostState(c);
  const result = await c.renderer.render(ctx.sceneState);
  if (paintOwnerOf(c).isOwner(ctx.token) !== true) return false;
  if (c.gate?.isCurrent?.(ctx.token) !== true || state.session.session !== ctx.paintedSession) {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  if (!result || result.status !== 'painted') {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  if (result.geometry) state.screen.lastGeometry = result.geometry;
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} preflight
 * @param {any} gate
 * @param {any} outcome
 * @returns {Promise<boolean>}
 */
async function paintRoomBaseFrame(c, ctx, preflight, gate, outcome) {
  if (preflight.choiceOwnerAtPaint && preflight.choicePlan) {
    return paintChoiceCommittedFrame(c, ctx, preflight, gate, outcome);
  }
  if (acquireCommittable(c, gate.seamAvailable, gate.preflight)) {
    return paintAcquireCommittedFrame(c, ctx, gate, outcome);
  }
  return paintPlainCommittedFrame(c, ctx);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} outcome
 * @param {any} preflight
 * @returns {number | null}
 */
function advanceChoicePaintPhase(c, ctx, outcome, preflight) {
  const state = hostState(c);
  const owner = preflight.choiceOwnerAtPaint;
  if (!owner || !outcome.choiceCommitted) return null;
  // Close plans report drawn 0 without painting rows.
  const drawn = preflight.choicePlan?.close === true ? 0 : preflight.choicePhaseAtPaint;
  const receipt = { id: owner.id, drawn, selection: preflight.choiceSelectionAtPaint };
  if (state.choice.choicePaintTracker.shouldAdvance(receipt) !== true) return null;
  let tick = null;
  try {
    const cur = owner.controller.snapshot();
    if (cur.id === owner.id && cur.phase === preflight.choicePhaseAtPaint
      && cur.selection === preflight.choiceSelectionAtPaint && cur.detached !== true && cur.closed !== true
      && owner.session === state.session.session && c.gate?.isCurrent?.(ctx.token)) {
      tick = owner.controller.onPaintSuccess();
    }
  } catch {
    /* expected: a detached controller cannot advance the paint clock */
    tick = null;
  }
  return callLane(c, 'choiceResumeDue', tick, preflight.choicePhaseAtPaint, owner.id,
    ctx.paintedSession?.gamePack?.id) === true ? tick.id : null;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} preflight
 * @param {any} outcome
 * @returns {boolean}
 */
function postPaintRoomCommit(c, ctx, preflight, outcome) {
  const state = hostState(c);
  try {
    // A touch-closing QuikSave_Render draws GameFrame, not EventMgr.
    if (!ctx.nativeQuickSaveFrame && !ctx.cursorDispatchedInMap) ctx.paintedSession.didRender();
  } catch (error) {
    paintOwnerOf(c).finish(ctx.token);
    pauseWithBoundary(error, ctx.token, c);
    return false;
  }
  // Native portrait sprite: draw current, then spr+0xc++ only when
  // MainFrame%3==1 — stepped after an actual paint, never for stale frames.
  if (!ctx.nativeQuickSaveFrame && ctx.paintedFace && state.screen.gameFrame % 3 === 1) {
    portraitsOf(c).step();
  }
  commitPlacementAdvances(c, ctx);
  state.session.lastSnap = state.session.session.snapshot();
  if (state.session.lastSnap.error || state.session.lastSnap.wait === 'blocked') {
    paintOwnerOf(c).finish(ctx.token);
    pauseWithBoundary(state.session.lastSnap.error
      ? callLane(c, 'wrapHalt', state.session.lastSnap.error)
      : new Error('세션이 차단되었습니다.'), ctx.token, c);
    return false;
  }
  // Matching actual sync painted result advances the phase clock once for
  // that exact phase/selection; the close pumps after ownership releases.
  outcome.choiceCloseId = advanceChoicePaintPhase(c, ctx, outcome, preflight);
  callLane(c, 'syncChrome');
  if (inspectOn(c)) callLane(c, 'buildInspector');
  return true;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} ctx
 * @param {any} outcome
 * @returns {Promise<void>}
 */
async function paintRoomAcquisitionOverlay(c, token, ctx, outcome) {
  const state = hostState(c);
  if (c.gate?.isCurrent?.(token) !== true || state.session.session !== ctx.paintedSession
    || state.session.halt || outcome.acquireCommittedInCommit) return;
  const overlay = seamFn(c, 'paintSessionAcquisitionOverlay');
  if (!overlay) return;
  try {
    await overlay(token);
  } catch (error) {
    logHostError(c, error);
  }
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function presentRoomFrame(c, ctx) {
  const state = hostState(c);
  if (paintOwnerOf(c).isOwner(ctx.token) && c.gate?.isCurrent?.(ctx.token) === true
    && state.session.session === ctx.paintedSession && !state.session.halt) {
    c.renderer.present();
  }
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {number | null} closeId
 * @returns {boolean}
 */
function finishChoiceClose(c, ctx, closeId) {
  const state = hostState(c);
  if (closeId === null) return false;
  if (c.gate?.isCurrent?.(ctx.token) !== true || state.session.session !== ctx.paintedSession || state.session.halt) {
    return false;
  }
  try {
    const live = state.session.session.snapshot();
    if (live && live.wait === 'select' && live.select && live.select.id === closeId
      && live.select.confirmed === true) {
      state.session.session.finishSelectResume(closeId);
      // S06-sweep: EventMgr_KeyPressed select branch shows no post-answer
      // text for pack 1; packs 2-6 keep it.
      callLane(c, 'afterResume', ctx.token,
        ctx.paintedSession?.gamePack?.id === 1 ? null : '선택이 반영되었습니다.', { choiceClosed: true });
    }
  } catch (error) {
    if (/** @type {any} */ (error)?.isHaltBoundary === true || error instanceof GameHaltError) {
      pauseWithBoundary(error, ctx.token, c);
      return true;
    }
    notifyVia(c, `선택 확정 실패: ${/** @type {any} */ (error).message}`);
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} outcome
 * @returns {boolean}
 */
function finishRoomPaint(c, ctx, outcome) {
  paintOwnerOf(c).finish(ctx.token);
  // Phase 0 finishes once, AFTER paint ownership releases; a halted close
  // stops the tail entirely.
  if (finishChoiceClose(c, ctx, outcome.choiceCloseId)) return false;
  if (ctx.roomTimerPaint && (ctx.roomTimerPaint.expiryRemainingMs ?? ctx.roomTimerPaint.remainingMs) <= 0) {
    callLane(c, 'finishNativeRoomTimerPaint', ctx.roomTimerPaint);
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
async function paintRoomComposition(c, ctx) {
  const state = hostState(c);
  // Native blocking-choice preflight BEFORE the visible room base.
  const choicePreflight = await preflightChoiceForRender(ctx);
  if (choicePreflight.status === 'abort') return false;
  const seamAvailable = acquireSeamAvailable(c);
  const acquireRes = await preflightAcquireForRender(ctx, seamAvailable);
  if (acquireRes.status === 'abort') return false;
  const gate = { seamAvailable, preflight: acquireRes.preflight };
  const outcome = { choiceCommitted: false, acquireCommittedInCommit: false, choiceCloseId: null };
  if (!(await paintRoomBaseFrame(c, ctx, choicePreflight, gate, outcome))) return false;
  if (ctx.menuReturnPaint && state.menu.menuRepaintWanted === ctx.menuReturnPaint) state.menu.menuRepaintWanted = null;
  if (!postPaintRoomCommit(c, ctx, choicePreflight, outcome)) return false;
  await paintRoomAcquisitionOverlay(c, ctx.token, ctx, outcome);
  presentRoomFrame(c, ctx);
  return finishRoomPaint(c, ctx, outcome);
}

/**
 * Run queued UI actions that arrived while the paint was in flight.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function drainPendingRoomActions(c, token) {
  const state = hostState(c);
  if (c.gate?.isCurrent?.(token) !== true || state.session.halt || state.input.pendingActions.length === 0) return;
  const queued = state.input.pendingActions;
  state.input.pendingActions = [];
  for (const action of queued) {
    if (c.gate?.isCurrent?.(token) !== true || state.session.halt) break;
    if (packIdOf(c) === 1 && pack1InputLiveVia(c) !== true) continue;
    const owned = callLane(c, 'takeOwnedAction', action);
    if (!owned) continue;
    try {
      owned.thunk(state.session.request);
    } catch (error) {
      if (/** @type {any} */ (error)?.isHaltBoundary === true || error instanceof GameHaltError) {
        pauseWithBoundary(error, state.session.request, c);
        break;
      }
      notifyVia(c, `${owned.label} 실패: ${/** @type {any} */ (error).message}`);
    }
  }
  state.chrome.lastPanelSig = null;
  if (c.gate?.isCurrent?.(token) && !state.session.halt) callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function pack1InputLiveVia(c) {
  const fn = seamFn(c, 'pack1InputLive');
  return fn ? fn() === true : true;
}

/**
 * Latest-selection barrier for non-pack1 menu paints dropped as busy.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function maybeRetryMenuPaint(c, token) {
  const state = hostState(c);
  if (packIdOf(c) === 1) return;
  if (c.gate?.isCurrent?.(token) !== true || state.session.halt || !state.menu.menuRepaintWanted) return;
  const nativeMenu = hostOwner(c, 'nativeMenu');
  if (nativeMenu?.isOpen?.() !== true || paintOwnerOf(c).busy()) return;
  const want = state.menu.menuRepaintWanted;
  state.menu.menuRepaintWanted = null;
  if (nativeMenu.snapshot().epoch === want.epoch) renderGameFor(c, state.session.request, null, false);
}

/**
 * A prior frame is busy: remember the newest wanted menu revision.
 * @param {any} c
 * @returns {void}
 */
function noteWantedMenuPaint(c) {
  const nativeMenu = hostOwner(c, 'nativeMenu');
  if (nativeMenu?.isOpen?.() !== true) return;
  const snap = nativeMenu.snapshot();
  hostState(c).menu.menuRepaintWanted = { epoch: snap.epoch, rev: snap.rev };
}

/**
 * Serialize paint with input: only one paint owns the flag, released solely
 * by its own owner generation.
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} menuReturnPaint
 * @returns {any | null}
 */
function beginOwnedRoomPaint(c, token, scheduledCursorRender, menuReturnPaint) {
  const paintOwner = paintOwnerOf(c);
  if (!paintOwner.begin(token)) {
    noteWantedMenuPaint(c);
    return null; // another paint owns the flag; queued input stays pending
  }
  if (packIdOf(c) === 1 && scheduledCursorRender && !menuReturnPaint) {
    hostState(c).menu.menuRepaintWanted = null;
  }
  return paintOwner;
}

/**
 * @param {any} c
 * @param {any} paintedSession
 * @param {any} sceneState
 * @param {boolean} scheduledCursorRender
 * @returns {any | null}
 */
function cursorPaintForFrame(c, paintedSession, sceneState, scheduledCursorRender) {
  if (!paintedSession?.nativeCursorInput) return null;
  const receipt = seamFn(c, 'nativeCursorPaintReceipt');
  return receipt ? receipt(sceneState, scheduledCursorRender) ?? null : null;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} entry
 * @param {any} sceneState
 * @param {boolean} menuHolds
 * @returns {any}
 */
function buildFramePaintContext(c, token, scheduledCursorRender, entry, sceneState, menuHolds) {
  const state = hostState(c);
  const paintedSession = state.session.session;
  const roomTimerPaint = callLane(c, 'beginRoomTimerPaint', {
    session: paintedSession,
    token,
    sceneState,
    scheduledCursorRender,
    lastSnap: state.session.lastSnap,
  }) ?? null;
  const quickHolds = callLane(c, 'quickSaveOwnsInput') === true;
  const quickAtPaint = quickHolds && state.quicksave.quickSaveState ? { ...state.quicksave.quickSaveState } : null;
  const covered = sceneState.map && !sceneState.map.covered;
  return createRoomPaintContext(c, {
    token,
    scheduledCursorRender,
    menuHolds,
    menuReturnPaint: entry.menuReturnPaint,
    nativeQuickSaveFrame: entry.nativeQuickSaveFrame === true,
    paintedSession,
    sceneState,
    roomTimerPaint,
    quickHolds,
    quickAtPaint,
    cursorPaint: cursorPaintForFrame(c, paintedSession, sceneState, scheduledCursorRender),
    paintedFace: sceneState.face !== null,
    paintedAdvances: Array.isArray(sceneState.placedAdvances) ? sceneState.placedAdvances : [],
    paintedMapEffect: covered ? (sceneState.map.mapEffect ?? null) : null,
  });
}

/**
 * Serialized frame renderer (native GameFrame_Render / EventMgr_Render /
 * GMenuFrame_Render / QuikSave_Render host side).
 * @param {any} c
 * @param {number} token
 * @param {any} [textboxServiceReceipt]
 * @param {boolean} [scheduledCursorRender]
 * @returns {Promise<void>}
 */
async function renderGameFor(c, token, textboxServiceReceipt = null, scheduledCursorRender = false) {
  if (!(await roomPaintBarrierReady(c, token))) return;
  const entry = resolveRoomPaintEntry(c, token, textboxServiceReceipt, scheduledCursorRender);
  if (!entry.proceed) return;
  let sceneState;
  try {
    sceneState = buildSceneForPaint(c, scheduledCursorRender, entry.nativeQuickSaveFrame === true);
  } catch (error) {
    pauseWithBoundary(error, token, c);
    return;
  }
  const paintOwner = beginOwnedRoomPaint(c, token, scheduledCursorRender, entry.menuReturnPaint);
  if (!paintOwner) return;
  const menuHolds = hostOwner(c, 'nativeMenu')?.isOpen?.() === true;
  if (menuHolds && callLane(c, 'nativeMenuArtAvailable') === false) {
    // Required original art must load or fail clearly: preserve the previous
    // frame and never claim an incomplete menu as painted.
    paintOwner.finish(token);
    pauseWithBoundary(new Error('원작 수첩 자료(p/RMGM·s/RCNO 등)가 없어 메뉴를 그릴 수 없습니다.'), token, c);
    return;
  }
  const ctx = buildFramePaintContext(c, token, scheduledCursorRender, entry, sceneState, menuHolds);
  installCursorPaintCallback(c, ctx);
  let tailAllowed = true;
  try {
    if (ctx.quickHolds && ctx.quickAtPaint) tailAllowed = await paintQuickSaveRoomFrame(c, ctx);
    else if (menuHolds) tailAllowed = await paintMenuRoomFrame(c, ctx);
    else tailAllowed = await paintRoomComposition(c, ctx);
  } catch (error) {
    paintOwner.finish(token);
    if (c.gate?.isCurrent?.(token) !== true) return;
    pauseWithBoundary(error, token, c);
    return;
  }
  if (!tailAllowed) return;
  drainPendingRoomActions(c, token);
  maybeRetryMenuPaint(c, token);
}

// ---------------------------------------------------------------------------
// Installer
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {any}
 */
function effectsHostFor(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.effectsHost ??= {
    playBg() {},
    playEffect() {},
    notify: (/** @type {any} */ message) => notifyVia(c, message),
  };
  return runtime.effectsHost;
}

/**
 * Install the room-paint lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function installRop1RoomPaintLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy ?? c.policy ?? null });
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.runtime || typeof c.runtime !== 'object') c.runtime = {};
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  ROOM_PAINT_LANES.set(c, c);
  const paintOwner = paintOwnerOf(c);
  portraitsOf(c);
  placedSpritesOf(c);
  const effectsHost = effectsHostFor(c);
  try { c.renderer?.setEffectsHost?.(effectsHost); } catch { /* expected: detached renderers may reject the host seam */ }
  registerRop1LaneApi(c, {
    paintOwner: () => paintOwner,
    paintOwnerBusy: () => paintOwner.busy(),
    isPaintBusy: () => paintOwner.busy(),
    paintOwnerIsOwner: (/** @type {any} */ owner) => paintOwner.isOwner(owner),
    nativeUseDataForSession: () => nativeUseDataForSession(c),
    fetchJson: (/** @type {any} */ path) => fetchJsonFor(c, path),
    childItems: (/** @type {any} */ recordName) => childItemsFor(c, recordName),
    nativeTitleFrameLoadOwner: () => nativeTitleFrameLoadOwner,
    nativeFrameLoadOwner: () => nativeFrameLoadOwnerFor(c),
    effectsHost: () => effectsHost,
    cursorForSnapshot: (/** @type {any} */ snap, /** @type {any} */ sceneLayout) => cursorForSnapshot(snap, sceneLayout, c),
    buildSceneState: (/** @type {any} */ snap, /** @type {any} */ options) => buildSceneState(snap, options, c),
    popupForSnapshot: (/** @type {any} */ popup, /** @type {any} */ snap) => popupForSnapshot(popup, snap, c),
    pauseWithBoundary: (/** @type {any} */ error, /** @type {any} */ token) => pauseWithBoundary(error, token, c),
    queueNativeFrameLoad: (/** @type {any} */ sessionRef, /** @type {any} */ token, /** @type {any} */ task, /** @type {any} */ opts) => queueNativeFrameLoadFor(c, sessionRef, token, task, opts),
    nativeFrameLoadBarrier: (/** @type {any} */ sessionRef, /** @type {any} */ token) => nativeFrameLoadBarrierFor(c, sessionRef, token),
    clearNativeFrameLoad: (/** @type {any} */ sessionRef, /** @type {any} */ token) => clearNativeFrameLoadFor(c, sessionRef, token),
    awaitNativeFrameLoad: (/** @type {any} */ sessionRef, /** @type {any} */ token) => awaitNativeFrameLoadFor(c, sessionRef, token),
    dropStaleNativeFrameLoad: (/** @type {any} */ sessionRef, /** @type {any} */ token) => dropStaleNativeFrameLoadFor(c, sessionRef, token),
    preflightNativeTimerStrip: () => preflightNativeTimerStripFor(c),
    preflightNativeMapLoad: (/** @type {any} */ mapId) => preflightNativeMapLoadFor(c, mapId),
    preflightNativeCursorLoad: () => preflightNativeCursorLoadFor(c),
    processEffects: (/** @type {any} */ effects, /** @type {any} */ token) => processEffectsFor(c, effects, token),
    renderGame: (/** @type {any} */ token, /** @type {any} */ receipt, /** @type {any} */ scheduled) => renderGameFor(c, token, receipt, scheduled),
  });
  c.ports.paintOwner = paintOwner;
  c.ports.paintOwnerBusy = () => paintOwner.busy();
  c.ports.isPaintBusy = () => paintOwner.busy();
  c.ports.paintOwnerIsOwner = (/** @type {any} */ owner) => paintOwner.isOwner(owner);
  c.runtime.paintOwner = paintOwner;
  return c;
}
