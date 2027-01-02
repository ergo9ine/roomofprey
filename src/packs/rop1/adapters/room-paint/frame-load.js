// @ts-check
/**
 * Pack-1 (`검은방`) room-paint lane — halt boundary and the native frame-load barrier/preflights.
 *
 * Extracted from `../room-paint.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { singleImage } from '../../../../resources/assets.js';
import { resolveInitialBg } from '../../../../resources/maps.js';
import { GameHaltError } from '../../application/vm.js';
import { bgRecordName } from '../dialogue-reveal.js';
import {
  ROOM_PAINT_LANES,
  nativeTitleFrameLoadOwner,
  sceneContext,
  hostState,
  packIdOf,
  hostOwner,
  callLane,
  inspectOn,
  assetsOf,
  boundaryMessageVia,
  roomFloorForMapVia,
} from './shared.js';

/**
 * Tear down terminal owners before a boundary frame is reported.
 * @param {any} c
 * @returns {void}
 */
export function teardownTerminalForBoundary(c) {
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
export function buildHaltRecord(error, detail, lastSnap) {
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
export function haltLocationText(halt) {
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
export function frameLoadOwnerMatches(owner, target) {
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
export function queueNativeFrameLoadFor(c, sessionRef, token, task, opts) {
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
export function nativeFrameLoadBarrierFor(c, sessionRef, token) {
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
export function queueNativeFrameLoadVia(c, sessionRef, token, task, opts) {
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
export function nativeFrameLoadBarrierVia(c, sessionRef, token) {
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
export function clearNativeFrameLoadFor(c, sessionRef, token) {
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
export function awaitNativeFrameLoadFor(c, sessionRef, token) {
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
export function dropStaleNativeFrameLoadFor(c, sessionRef, token) {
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
export function recordLoads(c, name, options) {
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
export function preflightNativeTimerStripFor(c) {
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
export function preflightNativeMapLoadFor(c, mapId) {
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
export function preflightNativeCursorLoadFor(c) {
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
export function nativeFrameLoadOwnerFor(c) {
  if (packIdOf(c) !== 1) return null;
  const screenName = hostState(c)?.screen?.screen ?? null;
  if (screenName === 'game') return hostState(c)?.session?.session ?? null;
  if (screenName === 'title') return nativeTitleFrameLoadOwner;
  return null;
}
