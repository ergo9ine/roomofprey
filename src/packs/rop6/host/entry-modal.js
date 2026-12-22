// @ts-check
/**
 * Live host wrapper for the first entry Form 36 guides.
 * One active guide per host state lives in one private WeakMap store.
 */

import { syncRop6FormStack } from './state.js';
import { createRop6EntryGuide } from './entry-guide.js';
const LANES = Object.freeze([
  'mainmenu', 'ingame', 'collection', 'episode', 'mission', 'costume',
]);
const STACK_KEY = 'entry-guide';
const STACK_SPEC = Object.freeze({ formId: 36, modal: true, blocksBack: false });
const STATUSES = new Set(['pending', 'entering', 'shown', 'closing', 'done', 'unavailable']);
const POINTER_TYPES = new Set([
  'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture',
]);

/** @type {WeakMap<object, any>} */
const STORES = new WeakMap();
/** Test whether a value can own a visit in a WeakMap. @param {any} v @returns {boolean} */
function isObjectLike(v) {
  return v !== null && (typeof v === 'object' || typeof v === 'function');
}

/** Read or create the store for one host state. @param {any} state @param {boolean} [create] @returns {any} */
function storeFor(state, create = false) {
  if (!isObjectLike(state)) return null;
  let store = STORES.get(state);
  if (!store && create) {
    store = { active: null, attempted: new WeakMap(), gestures: new Map() };
    STORES.set(state, store);
  }
  return store ?? null;
}

/** Publish the guide marker only when it changes. @param {any} canvas @param {string} value @returns {void} */
function publishMarker(canvas, value) {
  if (!canvas || typeof canvas !== 'object') return;
  try {
    if (!canvas.dataset || typeof canvas.dataset !== 'object') canvas.dataset = {};
    if (canvas.dataset.rop6EntryGuide !== value) canvas.dataset.rop6EntryGuide = value;
  } catch { /* expected: a refused marker never blocks the guide. */ }
}

/**
 * Remove the guide stack entry and restore entries registered above it.
 * @param {any} state @returns {void}
 */
function removeGuideStack(state) {
  const stack = state?.formStack;
  if (!stack?.entries || !stack.closeFrom || typeof stack.push !== 'function') return;
  try {
    const entries = stack.entries();
    const index = entries.map((entry) => entry.key).lastIndexOf(STACK_KEY);
    if (index < 0) return;
    const above = entries.slice(index + 1).map((entry) => ({
      key: entry.key, formId: entry.formId, modal: entry.modal,
      blocksBack: entry.blocksBack, focusTrap: entry.focusTrap, payload: { ...entry.payload },
    }));
    stack.closeFrom((entry) => entry.key === STACK_KEY);
    for (const spec of above) stack.push(spec);
  } catch { /* expected: a dead stack never blocks guide teardown. */ }
}

/**
 * Discard the active record and its marker, leaving plain gesture records.
 * @param {any} store @param {any} state @param {any} canvas @returns {boolean}
 */
function discardActive(store, state, canvas) {
  const record = store.active;
  if (!record) { publishMarker(canvas, ''); return false; }
  store.active = null;
  publishMarker(canvas ?? record.canvas, '');
  if (record.stackPushed) removeGuideStack(state);
  return true;
}

/** Read the current one based page. @param {any} record @returns {number} */
function currentPage(record) {
  let page = record.page;
  try {
    const value = record.controller?.page?.();
    if (Number.isInteger(value) && value >= 0) page = value + 1;
  } catch { /* expected: the last painted page stays current. */ }
  record.page = page;
  return page;
}

/**
 * Test a screen slot owner against the exact slot for the mode.
 * @param {any} state @param {any} record @param {any} mode @returns {boolean}
 */
function screenOwnerCurrent(state, record, mode) {
  if (mode === 'mainmenu') return state?.hub?.screen === record.owner;
  if (mode === 'play') return state?.ingame?.menuMode === record.owner;
  return state?.hub?.screen === record.owner || state?.ingame?.menuMode === record.owner;
}

/**
 * Test the ingame owner against open menus and the HUD token.
 * @param {any} state @param {any} record @returns {boolean}
 */
function ingameOwnerCurrent(state, record) {
  const ingame = state?.ingame;
  if (ingame?.menu || ingame?.menuMode || ingame?.inven) return false;
  const token = ingame?.entryGuideToken ?? null;
  return token === record.owner || token === record.ingameTokenAtOpen;
}

/**
 * Test owner currency without touching canvas or stack.
 * @param {any} state @param {any} record @param {any} [mode] @returns {boolean}
 */
function ownerCurrent(state, record, mode = null) {
  if (record.lane === 'collection' || record.lane === 'costume'
    || record.lane === 'mission') return screenOwnerCurrent(state, record, mode);
  if (record.lane === 'episode') return state?.hub?.entryEpisodeOwner === record.owner;
  if (record.lane !== 'mainmenu') return ingameOwnerCurrent(state, record);
  const hub = state?.hub;
  if (hub?.screen != null) return false;
  const current = hub?.current;
  if (record.hubCurrentAtOpen == null && current != null) {
    record.hubCurrentAtOpen = current;
  }
  return current === record.owner || current === record.hubCurrentAtOpen
    || record.hubCurrentAtOpen == null;
}

/**
 * Send one release for the current paint tick unless pending or closing.
 * @param {any} record @param {number} tick @returns {boolean}
 */
function tryReleaseRecord(record, tick) {
  if (record.status === 'closing' || record.releasePending) return false;
  if (!Number.isInteger(tick) || tick < 0) return false;
  let accepted = false;
  try {
    accepted = record.controller.release(tick) === true;
  } catch { /* expected: a refused release stays unaccepted. */ }
  if (accepted) record.releasePending = true;
  return accepted;
}

/**
 * Consume a pointer event and optionally capture it.
 * @param {any} canvas @param {any} event @param {any} id
 * @param {boolean} capture @returns {void}
 */
function consumePointer(canvas, event, id, capture) {
  try { event?.preventDefault?.(); } catch { /* expected: consumption is best effort. */ }
  try { event?.stopImmediatePropagation?.(); } catch { /* expected: consumption is best effort. */ }
  if (!capture) return;
  try { canvas?.setPointerCapture?.(id); } catch { /* expected: capture is best effort. */ }
}

/**
 * Test whether the active record is the same visit as a new open request.
 * @param {any} state @param {any} active @param {string} lane
 * @param {object} owner @param {any} play @returns {boolean}
 */
function sameActiveVisit(state, active, lane, owner, play) {
  return Boolean(active && active.lane === lane && active.owner === owner
    && active.play === play && ownerCurrent(state, active));
}

/**
 * Build the active record for a newly created guide controller.
 * @param {any} state @param {any} canvas @param {any} play
 * @param {any} controller @param {any} request @returns {any}
 */
function entryRecord(state, canvas, play, controller, request) {
  const record = {
    controller, lane: request.lane, owner: request.owner, play,
    canvas: canvas ?? null, token: {},
    status: 'pending', page: 1, releasePending: false, stackPushed: false,
    hubCurrentAtOpen: state?.hub?.current ?? null,
    ingameTokenAtOpen: state?.ingame?.entryGuideToken ?? null,
  };
  record.page = currentPage(record);
  return record;
}

/**
 * Open one owner visit guide for a lane request.
 * Repeated opens for the active visit are no-ops.
 * @param {any} state @param {any} canvas @param {any} tables @param {any} play
 * @param {any} request @returns {boolean}
 */
function openEntryGuide(state, canvas, tables, play, request) {
  const { lane, owner } = request;
  if (!isObjectLike(state) || !isObjectLike(owner) || !LANES.includes(lane)) return false;
  const store = storeFor(state, true);
  if (!store) return false;
  const active = store.active;
  if (sameActiveVisit(state, active, lane, owner, play)) {
    if (canvas) active.canvas = canvas;
    publishMarker(active.canvas, `${active.lane}:${active.page}:${active.status}`);
    return true;
  }
  if (active) discardActive(store, state, canvas);
  const lanes = store.attempted.get(owner) ?? new Set();
  if (lanes.has(lane)) { publishMarker(canvas, ''); return false; }
  lanes.add(lane);
  store.attempted.set(owner, lanes);
  let controller = null;
  try {
    const costumeTab = request.costumeTab === true;
    controller = createRop6EntryGuide(tables, play, lane, { costumeTab });
  } catch { /* expected: a refused creation leaves the visit inactive. */ }
  if (!controller || typeof controller.paint !== 'function'
    || typeof controller.release !== 'function') {
    publishMarker(canvas, '');
    return false;
  }
  const record = entryRecord(state, canvas, play, controller, request);
  store.active = record;
  publishMarker(canvas, `${record.lane}:${record.page}:${record.status}`);
  return true;
}

/**
 * Open an ordinary first entry guide for one owner visit.
 * @param {any} state @param {any} canvas @param {any} tables @param {any} play
 * @param {string} lane @param {object} owner @returns {boolean}
 */
export function openRop6EntryModal(state, canvas, tables, play, lane, owner) {
  return openEntryGuide(state, canvas, tables, play, { lane, owner, costumeTab: false });
}

/**
 * Open the costume guide after a successful switch into the costume tab.
 * Returns false unless the tap result reports a changed tab to mode 1
 * and the owner is the exact current screen or menu mode instance.
 * @param {any} state @param {any} canvas @param {any} tables @param {any} play
 * @param {object} owner @param {any} tap @returns {boolean}
 */
export function openRop6CostumeTabGuide(state, canvas, tables, play, owner, tap) {
  if (tap?.economy?.action !== 'tab' || tap?.economy?.changed !== true
    || tap?.economy?.mode !== 1) return false;
  if (owner !== state?.hub?.screen && owner !== state?.ingame?.menuMode) return false;
  const request = { lane: 'costume', owner, costumeTab: true };
  return openEntryGuide(state, canvas, tables, play, request);
}

/**
 * Test mode and play and owner before painting.
 * @param {any} state @param {any} record @param {any} mode @param {any} play @returns {boolean}
 */
function paintMatches(state, record, mode, play) {
  const expected = record.lane === 'mainmenu' || record.lane === 'episode'
    ? record.lane : record.lane === 'ingame' || record.lane === 'mission' ? 'play' : null;
  const modeOk = expected ? mode === expected : mode === 'mainmenu' || mode === 'play';
  return modeOk && play === record.play && ownerCurrent(state, record, mode);
}

/**
 * Paint the active guide after mode and play and owner checks.
 * Stack entry pushes at the first nonterminal paint so parents land below it.
 * @param {any} state @param {any} canvas @param {any} artHost @param {number} tick
 * @param {any} mode @param {any} play @returns {{ink: number, status: string}}
 */
export function paintRop6EntryModal(state, canvas, artHost, tick, mode, play) {
  const store = storeFor(state);
  const record = store?.active;
  if (!store || !record) return { ink: 0, status: 'unavailable' };
  if (!paintMatches(state, record, mode, play)) {
    discardActive(store, state, canvas ?? record.canvas);
    return { ink: 0, status: 'unavailable' };
  }
  let painted = null;
  try {
    painted = record.controller.paint(artHost, tick);
  } catch { /* expected: a refused paint takes the unavailable path. */ }
  const status = STATUSES.has(painted?.status) ? painted.status : 'unavailable';
  const ink = Number.isFinite(painted?.ink) && painted.ink > 0 ? painted.ink : 0;
  record.status = status;
  record.page = currentPage(record);
  record.releasePending = false;
  if (status === 'done' || status === 'unavailable') {
    discardActive(store, state, canvas ?? record.canvas);
    return { ink, status };
  }
  if (!record.stackPushed) {
    record.stackPushed = true;
    try {
      if (state?.formStack) syncRop6FormStack(state.formStack, STACK_KEY, true, STACK_SPEC);
    } catch { /* expected: a dead stack never locks the guide open. */ }
  }
  publishMarker(canvas ?? record.canvas, `${record.lane}:${record.page}:${status}`);
  return { ink, status };
}

/** Test for an active record. This query never mutates canvas or stack. @param {any} state @returns {boolean} */
export function hasRop6EntryModal(state) {
  return storeFor(state)?.active != null;
}

/** Consume one release for the active guide. @param {any} state @param {number} tick @returns {boolean} */
export function releaseRop6EntryModal(state, tick) {
  const store = storeFor(state);
  const record = store?.active;
  if (!store || !record) return false;
  if (!ownerCurrent(state, record)) {
    discardActive(store, state, record.canvas);
    return false;
  }
  return tryReleaseRecord(record, tick);
}

/** Clear the active guide and its marker. @param {any} state @param {any} canvas @returns {void} */
export function clearRop6EntryModal(state, canvas) {
  const store = storeFor(state);
  if (!store) publishMarker(canvas, '');
  else discardActive(store, state, canvas);
}
/**
 * Capture a pointer event. All relevant events are consumed during a valid guide.
 * Only a matching own down on the current page dismisses on up.
 * @param {any} state @param {any} canvas @param {any} event @param {number} tick @returns {boolean}
 */
export function captureRop6EntryPointer(state, canvas, event, tick) {
  const store = storeFor(state);
  if (!store || !POINTER_TYPES.has(event?.type)) return false;
  const type = event.type;
  const pointerId = event.pointerId ?? 0;
  let record = store.active;
  const target = canvas ?? record?.canvas;
  if (record && !ownerCurrent(state, record)) {
    discardActive(store, state, target);
    record = null;
  }
  const gesture = store.gestures.get(pointerId);
  if (type === 'pointerdown') {
    if (!record) {
      store.gestures.delete(pointerId);
      return false;
    }
    store.gestures.set(pointerId, { token: record.token, page: currentPage(record) });
    consumePointer(target, event, pointerId, true);
    return true;
  }
  if (type !== 'pointermove') store.gestures.delete(pointerId);
  if (!record && !gesture) return false;
  consumePointer(target, event, pointerId, false);
  if (record && type === 'pointerup' && gesture?.token === record.token
    && gesture.page === currentPage(record)) {
    tryReleaseRecord(record, tick);
  }
  return true;
}
