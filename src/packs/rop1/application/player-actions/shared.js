// @ts-check
/** Shared Pack 1 player-action helpers: policies, constants, session guards and edge eligibility. */
import { INVENTORY_MAX_SLOTS, initUseData } from '../../../../platform/classic/state.js';
import { cursorCollisionRect, ITEM_ICON_SIZES } from '../../domain/cursor-geometry.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { PackError } from '../../../../platform/primitives/errors.js';

/** Native compact inventory capacity (shared core store). */
export const INVENTORY_CAPACITY = INVENTORY_MAX_SLOTS;

/** Armed item-popup tuples by session (Approved ROP1-B148 rollback snapshots). */
export const popupArmedTuples = new WeakMap();

/**
 * Resolve an explicit Pack 1 policy, then a session-owned policy, then the
 * process-wide active policy. Session helpers (`GameSession.effectivePatchPolicy`)
 * already return strict-original for non-Pack-1 controls.
 * @param {any} session
 * @param {any} policy
 */
export function effectivePolicyFor(session = null, policy = null) {
  if (policy !== null && policy !== undefined) return policy;
  if (typeof session?.effectivePatchPolicy === 'function') return session.effectivePatchPolicy();
  return session?.patchPolicy ?? getActivePatchPolicy();
}

/**
 * Resolve a NativeCursorInput's policy without branching at each call site.
 * @param {any} input
 */
export function inputPolicy(input, policy = null) {
  if (typeof input?.resolvePolicy === 'function') return input.resolvePolicy(policy);
  return effectivePolicyFor(null, policy);
}

/**
 * First supplied policy; callers may spell the option `policy` or `patchPolicy`.
 * @param {any} policy
 * @param {any} patchPolicy
 */
export function firstPolicy(policy, patchPolicy) {
  return policy ?? patchPolicy;
}

/**
 * Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand
 * box while painting the icon at (x,y); the port measures the painted icon
 * rect for the same snapshot. Review S05-03: hitTest uses the legacy 14x14
 * box when the icon index is invalid (no-icon state), exactly as the
 * pre-change code. Strict-original keeps that legacy box for every item.
  * @param {any} world
  * @param {any} snapshot
  * @param {any} effectivePolicy
 */
export function hitTestCursorRect(world, snapshot, effectivePolicy) {
  const iconIndex = Array.isArray(snapshot?.useData) ? snapshot.useData[0] : -1;
  const hasIcon = Number.isInteger(iconIndex) && iconIndex >= 0 && iconIndex < ITEM_ICON_SIZES.length;
  const isItem = effectivePolicy.isEnabled('ROP1-B342') && snapshot?.cursor?.type === 1 && hasIcon;
  if (!isItem) return cursorCollisionRect({ x: world.x, y: world.y });
  effectivePolicy.patchFired({
    id: 'ROP1-B342',
    site: 'player-actions.hitTest',
    detail: Object.freeze({ iconIndex }),
  });
  return cursorCollisionRect({ x: world.x, y: world.y }, { mode: 'item', iconIndex, policy: effectivePolicy });
}

/**
 * Provisional sprite hit radius in world px. Native sprite collision
 * comes from the `os/_SPR_ANI_*` collision rects of the CURRENT motion
 * sequence (calloc-zeroed arrays; 0x7f absent stays 0; checkCollision
 * rejects W/H 0, so an explicitly empty sequence is non-interactive).
 * The radius applies ONLY when collision metadata is truly unavailable
 * (no definition, or no usable sequence frame/directions there) — never
 * as a substitute for a known-empty current sequence. Zones and doors
 * use exact native rects.
 */
export const SPRITE_HIT_RADIUS = 12;

/** Popup type ids (EventMgr_setEvtPopup). */
export const POPUP_ITEM = 0;
export const POPUP_CHAR = 1;
export const POPUP_KEYWORD = 2;

/**
 * Room idle: interactive input state (never game completion).
 * @param {any} snapshot
 */
export function isRoomIdle(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  return snapshot.error === null
    && snapshot.wait === null
    && Array.isArray(snapshot.queue) && snapshot.queue.length === 0;
}

/**
 * Raw GameFrame key for a queued cursor command. Explicit nativeKey wins.
 * @param {any} key
 */
export function nativeCursorRawKey(key) {
  if (!key || typeof key !== 'object') return null;
  if (Number.isInteger(key.nativeKey)) return key.nativeKey;
  if (key.kind === 'direction') {
    if (key.dy < 0) return -1;
    if (key.dy > 0) return -2;
    if (key.dx < 0) return -3;
    return -4;
  }
  if (key.kind === 'reset') return 49;
  if (key.kind === 'cycle') return 51;
  if (key.kind === 'hash') return 35;
  if (key.kind === 'quicksave') return 48;
  return -5;
}

/**
 * @param {any} session
 */
export function requireSession(session) {
  if (!session || typeof session.snapshot !== 'function' || !session.game) {
    throw new TypeError('player-actions: GameSession required');
  }
  return session;
}

/**
 * @param {any} session
 */
export function clearNativeUseData(session) {
  if (session.gamePack?.id === 1) session.clearUseData();
  else initUseData(session.game);
}

/**
 * @param {any} session
 */
export function confirmNativeUseCursor(session) {
  if (session.game.useData[0] < 0) return;
  if (session.gamePack?.id === 1) session.setUseCursorIndex(session.game.useData[0]);
  else session.setCursorType(1);
}

/**
 * @param {any} catalogs
 */
export function requireCatalogs(catalogs) {
  if (!catalogs || !catalogs.groups || !catalogs.rtgm) {
    throw new TypeError('player-actions: loaded catalogs required');
  }
  return catalogs;
}

/**
 * @param {any} session
 * @param {any} slot
 */
export function requireOccupiedSlot(session, slot) {
  const slots = session.game.itemSlots;
  if (!Number.isInteger(slot) || slot < 0 || slot >= slots.length) {
    throw new RangeError(`player-actions: slot ${String(slot)} out of range`);
  }
  const type = slots[slot];
  if (type === null || type === undefined) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `player-actions: slot ${slot} is empty`);
  }
  return type;
}

/**
 * Non-throwing occupancy probe for the merge-confirm silent arms
 * (keyPressed_SelectMerger at 0x4b5d8): native -1 sentinels count as
 * empty alongside host null holes and out-of-range slots.
  * @param {any} session
  * @param {any} slot
 */
export function isOccupiedSlot(session, slot) {
  const slots = session.game.itemSlots;
  if (!Number.isInteger(slot) || slot < 0 || slot >= slots.length) return false;
  const type = slots[slot];
  return type !== null && type !== undefined && type !== -1;
}

export const ROOM_EDGE_BAND = 15;

/**
 * Native edge-check priority: LEFT 3, RIGHT 4, UP 1, DOWN 2.
 * The first geometrically eligible + gate-enabled edge wins;
 * at ordinary corners the horizontal edge outranks the vertical one.
 */
export const ROOM_EDGE_PRIORITY = [3, 4, 1, 2];

/**
 * Native eligible edge for a snapshot (Cursor_CheckMapEdge 0x3089c
 * + EventMgr_canMoveMap 0x35474): current world cursor against the
 * canonical world dimensions with the signed positive edge gate.
 * Dimensions come from snapshot.viewport.dims (current map size, never
 * CSS size or the 240px screen width). Gate: the raw edgeMap byte is
 * read signed; only a value > 0 enables (0, -1 and 128..255 disable;
 * 127 enables). Returns the winning edge (3/4/1/2) or 0 when no branch
 * matches — never a far-side fallback. Pure; movement and confirmation
 * both read it, neither mutates through it.
  * @param {any} snapshot
 */
export function eligibleRoomEdge(snapshot) {
  const cursor = snapshot?.cursor;
  const dims = snapshot?.viewport?.dims;
  const edgeMap = snapshot?.edgeMap;
  if (!cursor || !dims || !Array.isArray(edgeMap)) return 0;
  const { x, y } = cursor;
  const { w, h } = dims;
  if (!Number.isFinite(x) || !Number.isFinite(y)
    || !Number.isFinite(w) || !Number.isFinite(h)) return 0;
  const inBand = /** @type {Record<number, boolean>} */ ({
    3: x <= ROOM_EDGE_BAND,
    4: x >= w - ROOM_EDGE_BAND,
    1: y <= ROOM_EDGE_BAND,
    2: y >= h - ROOM_EDGE_BAND,
  });
  for (const edge of ROOM_EDGE_PRIORITY) {
    const raw = edgeMap[edge - 1] ?? -1;
    const signed = raw > 127 ? raw - 256 : raw;
    if (signed > 0 && inBand[edge]) return edge;
  }
  return 0;
}

// Snapshots carry the raw switch banks; adapt them to the state-helper
// shape without copying the VM (read-only view, never mutated here).
/**
 * @param {any} snapshot
 */
export function snapshotToState(snapshot) {
  return {
    eventBytes: snapshot.switches.events,
    underBytes: snapshot.switches.under,
    charBytes: snapshot.switches.char,
    questBytes: snapshot.switches.quest,
    keywordBytes: snapshot.switches.keywords,
    minimapBytes: snapshot.switches.minimap,
  };
}
