// @ts-check
/**
 * Isolated native secondary-menu components: character / keyword /
 * options / help pure state models + accessible mounts + host adapter.
 *
 * Bounded independent package (native-menu-secondary-contract.md). This
 * module creates NO live VM writes and NO persistence on mere preview:
 * - keyword read-state changes via the explicit detail-OPEN intent
 *   (`open-keyword-detail` with `markRead:true`, native
 *   `setSwitchKeywordRead@0x3b7dc` at entry `0x4bdd4..0x4bde4`),
 *   dispatched by the host through the existing keyword owner; every
 *   dismissal (OK/cancel/any-touch) emits `close-keyword-detail` with
 *   the snapshot and selection unchanged;
 * - options apply immediately through host intents, commit on OK and (Pack 1)
 *   on the cancel-icon touch (the APK touch UI has no OK control:
 *   OptionMenu_checkTouchPoint 0x5a814 -> MainFrame_checkPointCancel
 *   0x4dc94 sends key -16 -> 0x5b31c OptionMenu_SaveFile with the live
 *   values), and revert to `before` (`_iOptBefSel`) and save on the
 *   cancel KEYS only (Approved ROP1-B104, S15-01); the 5 option values
 *   + 3 ending bytes travel as
 *   complete save snapshots via `optionChangeIntents`,
 *   `optionsSaveIntent`, and `options-commit` — production persistence
 *   must use exactly those, never the `options:null` compatibility
 *   shape from bare `optionApplyIntents`; SMS/padding bytes stay with
 *   the existing profile owner (this package constructs no second
 *   store);
 * - every other transition is a pure state copy over an immutable
 *   source snapshot.
 *
 * Integration API (host-owned, root delegates later):
 * - Source snapshot: `{ charStates[25], keywordStates[80], options[5],
 *   endings[3], catalogs, rtcmTexts, helpTexts?, revision }`.
 *   `catalogs` is a frozen `loadCatalogs` handle; `rtcmTexts` is the
 *   injected exact common RTCM array (15 entries, never fabricated here);
 *   `helpTexts` defaults to the exact bank3 extraction in
 *   `src/resources/native-help-text.js`.
 * - Each `create*` copies inputs; each `*Key/*Touch` returns
 *   `{ state, effect }` where effect is null or a host intent such as
 *   `{ type: 'open-character-detail', row }`,
 *   `{ type: 'open-keyword-detail', id, markRead }`,
 *   `{ type: 'close-keyword-detail', id }`,
 *   `{ type: 'options-apply', intents }`, `{ type: 'options-commit', ... }`,
 *   `{ type: 'close', reason }`. The model never calls audio/VM/storage.
 * - Ownership: every state carries `ownerRevision` plus `ownerId`
 *   (null for legacy callers). Hosts must allocate one active owner per
 *   menu opening via `createMenuOwner()` and pass it to `create*`/`mount*`
 *   and `paintPlan`; detached owners suppress deferred callbacks and
 *   stale paints. The host must additionally `advanceOwner(owner)` per
 *   selection/content transition and `restampState(state, owner)` the
 *   result — components preserve revisions, they never auto-invalidate
 *   same-owner plans. Legacy numeric revisions still work only for
 *   ownerless states/plans and must not be the production
 *   cross-opening route.
 *
 * Outer-owner routing contract: the outer notebook owner owns tab
 * switching, back routing, and key exclusivity (timer/playtime pause
 * included). Mounts only emit intents for their own native zones;
 * detail mounts expose an exclusive full-screen any-touch dismiss
 * surface while open, and must be unmounted (see the returned
 * `{ unmount }` handle) before the outer owner routes elsewhere.
 *
 * Native geometry below is logical 240x400. MainFrame_isPointInZone
 * 0x4db3c accepts both rectangle edges, but Approved ROP1-B136 (S08-01)
 * makes the Pack-1 menu zones end one pixel earlier on the right/bottom
 * so they match their drawn art (`start <= p < start + length`). Touch is
 * select-then-confirm:
 * touching a different row/cell selects, touching the already-selected
 * one confirms. Keyboard Enter/Space map to a single native OK (-5).
 *
 * Browser-safe pure models; DOM work stays inside mount* (safe to import
 * in Node tests with a stub document).
 */
import {
  getCharacterDsc,
  getCharacterProfile,
  getEndingDsc,
  getKeywordCategory,
  getKeywordDsc,
  getKeywordSubject,
  getProfileHeight,
  getProfileJob,
  getProfileName,
  getProfileSex,
  getProfileSkill,
  getProfileWeight,
  getUiText,
} from '../../../../resources/catalogs.js';
import { getHelpBody, getHelpTitle } from '../../../../resources/native-help-text.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { applyLogicalRect, styleLogicalStage, logicalPointForEvent } from './native-overlay-scale.js';
import { createNativeMenuPress } from './native-menu-press.js';

export const LOGICAL_WIDTH = 240;
export const LOGICAL_HEIGHT = 400;

/** Resolve an explicit policy or the process-wide Pack 1 policy. */
function resolvePatchPolicy(/** @type {any} */ policy = null) {
  return policy ?? getActivePatchPolicy();
}

/** Display-aware cancel zone (native words: W - 52, H - 32, 50, 30). */
export function cancelZoneOf(/** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return Object.freeze({ x: lcdW - 52, y: lcdH - 32, w: 50, h: 30 });
}

/** Display-aware cancel glyph (native words: c/RPT1[9] at (W, H) anchor 0x24). */
export function cancelGlyphOf(/** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return Object.freeze({ x: lcdW, y: lcdH, anchor: 0x24, image: 'c/RPT1', child: 9 });
}

/** Common native cancel zone + glyph (c/RPT1[9] at (240,400) anchor 0x24). */
export const CANCEL_ZONE = cancelZoneOf(LOGICAL_WIDTH, LOGICAL_HEIGHT);
export const CANCEL_GLYPH = cancelGlyphOf(LOGICAL_WIDTH, LOGICAL_HEIGHT);

/** Lower description frame shared by character/keyword leaves. */
export const DSCR_FRAME = Object.freeze({ x: 1, y: 323, w: 238, h: 57 });
export const DSCR_TEXT = Object.freeze({ x: 11, y: 332, w: 218 });

/** Shared keyword/ending detail overlay geometry (title grid reuses it). */
export const DETAIL_FRAME = Object.freeze({ x: 10, y: 10, w: 220, h: 304 });
export const DETAIL_BODY = Object.freeze({ x: 29, y: 29, w: 177 });

export const COLOR_CHAR_NORMAL = Object.freeze({ r: 65, g: 65, b: 65 });
export const COLOR_CHAR_STATE2 = Object.freeze({ r: 206, g: 52, b: 33 });
export const COLOR_SELECTED_VALUE = Object.freeze({ r: 214, g: 49, b: 25 });
export const COLOR_UNSELECTED = Object.freeze({ r: 74, g: 74, b: 74 });
export const COLOR_CATEGORY_RED = Object.freeze({ r: 255, g: 0, b: 0 });
export const COLOR_CATEGORY_DIM = Object.freeze({ r: 100, g: 100, b: 100 });
export const COLOR_FOOTER_HINT = Object.freeze({ r: 255, g: 77, b: 56 });
export const COLOR_SCROLLBAR_TRACK = Object.freeze({ r: 255, g: 255, b: 255 });
export const COLOR_SCROLLBAR_THUMB = Object.freeze({ r: 80, g: 80, b: 80 });
export const COLOR_ARROW_DIM = Object.freeze({ r: 75, g: 75, b: 75 });
export const COLOR_HELP_BODY = Object.freeze({ r: 75, g: 75, b: 75 });
export const COLOR_HELP_GREEN_BODY = Object.freeze({ r: 247, g: 244, b: 206 });

// ---------------------------------------------------------------------------
// Shared point + arrow/scrollbar primitives (section 6)
// ---------------------------------------------------------------------------

/**
 * Native MainFrame_isPointInZone 0x4db3c accepts start <= p <= start+length.
 * Approved ROP1-B136 (S08-01): the port uses strict upper bounds
 * (start <= p < start + length) so menu zones match their drawn art.
 */
export function pointInRect(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rect) {
  if (!rect || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

/** True when (x,y) hits the common native cancel zone. */
export function isCancelTouch(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return pointInRect(x, y, cancelZoneOf(lcdW, lcdH));
}

/**
 * Native drawArrow 0x3a978 inclusive line set. Fork k=0..2, j=0..2.
 * Returns 9 frozen {x1,y1,x2,y2} segments for directions 1..4.
 */
export function arrowLines(/** @type {any} */ direction, /** @type {any} */ x, /** @type {any} */ y) {
  if (![1, 2, 3, 4].includes(direction)) throw new RangeError(`secondary-menu: bad arrow ${String(direction)}`);
  if (!Number.isInteger(x) || !Number.isInteger(y)) throw new TypeError('secondary-menu: arrow x/y must be integers');
  const out = [];
  for (let k = 0; k <= 2; k++) {
    for (let j = 0; j <= 2; j++) {
      if (direction === 1) out.push(Object.freeze({ x1: x - k, y1: y + 2 * k + j, x2: x + k, y2: y + 2 * k + j }));
      else if (direction === 2) out.push(Object.freeze({ x1: x - k, y1: y - 2 * k + j, x2: x + k, y2: y - 2 * k + j }));
      else if (direction === 3) out.push(Object.freeze({ x1: x + 2 * k + j, y1: y - k, x2: x + 2 * k + j, y2: y + k }));
      else out.push(Object.freeze({ x1: x - 2 * k + j, y1: y - k, x2: x - 2 * k + j, y2: y + k }));
    }
  }
  return Object.freeze(out);
}

/**
 * Native drawScrollBar 0x3aab8 plan (one-based currentPage).
 * step = floor(length/totalPages); track white 3xlength at (x+1,y+7);
 * thumb RGB80 at (x+1,y+7+step*(page-1)) size 3xstep; arrows RGB75
 * up (1,x+2,y-3), down (2,x+2,y+15+length).
 */
export function scrollBarPlan(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ totalPages, /** @type {any} */ currentPage, /** @type {any} */ length) {
  if (![x, y, totalPages, currentPage, length].every(Number.isInteger)) {
    throw new TypeError('secondary-menu: scrollbar args must be integers');
  }
  if (totalPages < 1 || currentPage < 1 || currentPage > totalPages || length < 1) {
    throw new RangeError('secondary-menu: bad scrollbar page/length');
  }
  const step = Math.floor(length / totalPages);
  return Object.freeze({
    x, y, totalPages, currentPage, length, step,
    track: Object.freeze({ x: x + 1, y: y + 7, w: 3, h: length }),
    thumb: Object.freeze({ x: x + 1, y: y + 7 + step * (currentPage - 1), w: 3, h: step }),
    upArrow: Object.freeze({ direction: 1, x: x + 2, y: y - 3 }),
    downArrow: Object.freeze({ direction: 2, x: x + 2, y: y + 15 + length }),
  });
}

/**
 * Native MainFrame_checkScrollBar 0x4de3c halves: half=trunc(length/2);
 * top (x-10,y-10,35,half+10) -> 'up'; bottom (x-10,y+half,35,half+10)
 * -> 'down'. Approved ROP1-B136 (S08-01): strict upper bounds make the
 * shared boundary belong to the bottom half. Null otherwise.
 *
 * Approved ROP1-B210 (S05-T03): the APK's bottom half ends at y+half+half+10
 * but drawScrollBar 0x3aab8 paints its direction-2 arrow with drawArrow
 * 0x3aa30 as a 5x7 box from (x+2-2, drawY+length+11) to (x+2+2,
 * drawY+length+17); every painted pixel of the down arrow was inert. The
 * port extends the lower half down to that last painted row (the union of
 * the native half and the drawn arrow; the 35px width and the upper half are
 * unchanged). Help passes its hit origin one pixel above the drawing origin,
 * so drawY carries the drawn scrollbar y.
 */
export function scrollBarHit(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ length, /** @type {any} */ px, /** @type {any} */ ...rest) {
  const py = rest[0];
  const drawY = rest[1] === undefined ? null : rest[1];
  if (![x, y, length, px, py].every(Number.isFinite)) throw new TypeError('secondary-menu: scrollbar hit needs numbers');
  if (drawY !== null && !Number.isFinite(drawY)) throw new TypeError('secondary-menu: scrollbar draw origin needs a number');
  const half = Math.trunc(length / 2);
  if (pointInRect(px, py, { x: x - 10, y: y - 10, w: 35, h: half + 10 })) return 'up';
  // Approved ROP1-B210 (S05-T03) is Pack 1 only: a non-null drawY asks for the
  // drawn-arrow union; null keeps the native (x-10,y+half,35,half+10) half.
  const bottom = drawY === null ? y + half + (half + 10) : Math.max(y + half + (half + 10), drawY + length + 18);
  if (pointInRect(px, py, { x: x - 10, y: y + half, w: 35, h: bottom - (y + half) })) return 'down';
  return null;
}

// ---------------------------------------------------------------------------
// Revision tokens (outer menu owner exclusivity)
// ---------------------------------------------------------------------------

/** Attach the owner revision to a state (immutable copy). Ownerless legacy default. */
export function withRevision(/** @type {any} */ state, /** @type {any} */ revision) {
  if (state === null || typeof state !== 'object') throw new TypeError('secondary-menu: state required');
  if (!Number.isInteger(revision)) throw new TypeError('secondary-menu: revision must be an integer');
  return Object.freeze({ ...state, ownerId: state.ownerId ?? null, ownerRevision: revision });
}

class MenuOwnerSequence {
  #seq = 0;

  /** @returns {string} */
  nextId() {
    this.#seq += 1;
    return `smo-${this.#seq}`;
  }
}

const MENU_OWNER_SEQUENCE = new MenuOwnerSequence();

/**
 * Allocate one opaque single-active owner token per menu opening. The
 * host keeps exactly one live owner; close/reopen/session replacement
 * must `detach()` the old token (or allocate a fresh one) so retained
 * callbacks and late paints from the previous opening go stale. Local
 * revision numbers alone may collide across reopened default owners,
 * so ownerless states must never be shared across openings.
 *
 * Same-owner revision contract (explicit, no automatic invalidation):
 * state transitions (`helpSetTopic`, selection moves, value changes)
 * preserve `ownerRevision` as-is. The OUTER host must call
 * `advanceOwner(owner)` on every selection/content transition and
 * `restampState(state, owner)` the resulting state, then pass the live
 * token to post-await paint checks. Components do not bump revisions
 * by themselves; an unstamped old plan under the same owner id AND the
 * same revision still passes `isLiveFor` — that staleness is the
 * host's to prevent by stamping. `withOwner`/`withRevision` alone are
 * construction helpers, not invalidation.
 */
export function createMenuOwner(/** @type {any} */ label = 'menu') {
  if (typeof label !== 'string') throw new TypeError('secondary-menu: owner label must be a string');
  const token = {
    id: MENU_OWNER_SEQUENCE.nextId(),
    label,
    revision: 0,
    alive: true,
    isLive() { return token.alive; },
    detach() { token.alive = false; },
    advance() {
      if (!token.alive) throw new Error('secondary-menu: detached owner cannot advance');
      token.revision += 1;
      return token.revision;
    },
  };
  return token;
}

/**
 * Advance the owner's revision by one (host calls this per
 * selection/content transition) and return the new revision.
 */
export function advanceOwner(/** @type {any} */ owner) {
  if (!owner || typeof owner.advance !== 'function') throw new TypeError('secondary-menu: owner token required');
  return owner.advance();
}

/**
 * Stamp an existing state with the owner's CURRENT revision (host calls
 * this on the post-transition state before painting/mounting). Returns
 * an immutable copy; the input is untouched.
 */
export function restampState(/** @type {any} */ state, /** @type {any} */ owner) {
  if (state === null || typeof state !== 'object') throw new TypeError('secondary-menu: state required');
  if (!owner || typeof owner.id !== 'string' || !Number.isInteger(owner.revision)) {
    throw new TypeError('secondary-menu: owner token required');
  }
  return Object.freeze({ ...state, ownerId: owner.id, ownerRevision: owner.revision });
}

/** Attach an explicit owner token snapshot to a state (immutable copy). */
export function withOwner(/** @type {any} */ state, /** @type {any} */ owner, /** @type {any} */ revision = 0) {
  if (state === null || typeof state !== 'object') throw new TypeError('secondary-menu: state required');
  if (!owner || typeof owner.id !== 'string') throw new TypeError('secondary-menu: owner token required');
  if (!Number.isInteger(revision)) throw new TypeError('secondary-menu: revision must be an integer');
  return Object.freeze({ ...state, ownerId: owner.id, ownerRevision: revision });
}

/**
 * True when the plan/state is live for `live`, which is either a
 * legacy revision number (only valid for ownerless plans) or an owner
 * token/`{ id, revision }` snapshot. Ownerless plans never match a
 * token and token plans never match a bare number.
 */
export function isLiveFor(/** @type {any} */ stateOrPlan, /** @type {any} */ live) {
  if (!stateOrPlan || typeof stateOrPlan !== 'object') return false;
  if (typeof live === 'number') {
    return (stateOrPlan.ownerId ?? null) === null && stateOrPlan.ownerRevision === live;
  }
  if (live && typeof live === 'object' && typeof live.id === 'string' && Number.isInteger(live.revision)) {
    if (typeof live.isLive === 'function' && !live.isLive()) return false;
    return stateOrPlan.ownerId === live.id && stateOrPlan.ownerRevision === live.revision;
  }
  return false;
}

/** True when the plan/state revision still matches the live owner. */
export function isCurrentRevision(/** @type {any} */ stateOrPlan, /** @type {any} */ liveRevision) {
  if (!stateOrPlan || typeof stateOrPlan !== 'object') return false;
  if (typeof liveRevision === 'object' && liveRevision !== null) return isLiveFor(stateOrPlan, liveRevision);
  return isLiveFor(stateOrPlan, liveRevision);
}

// ---------------------------------------------------------------------------
// 1. Normal character list + profile detail
// ---------------------------------------------------------------------------

export const CHAR_PAGE_SIZE = 5;
export function charRowOriginOf(/** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return Object.freeze({ x: 68, y: (lcdH >> 1) - 80 });
}
export const CHAR_ROW_ORIGIN = charRowOriginOf(LOGICAL_HEIGHT);
export const CHAR_ROW_PITCH = 21;
export const CHAR_ROW_ZONE = Object.freeze({ w: 92, h: 11 });
export const CHAR_SCROLLBAR = Object.freeze({ x: 175, y: 117, length: 88 });

function requireCharStates(/** @type {any} */ charStates) {
  if (!Array.isArray(charStates) || charStates.length !== 25) {
    throw new TypeError('secondary-menu: charStates must hold 25 rows');
  }
  charStates.forEach((/** @type {any} */ v, /** @type {any} */ i) => {
    if (!Number.isInteger(v) || v < 0 || v > 3) throw new RangeError(`secondary-menu: charStates[${i}] must be 0..3`);
  });
  return charStates;
}

/**
 * Normal list rows (CharMenu_init mode1): states 1 OR 2, ascending rows
 * 0..24. Each entry keeps its catalog row identity plus profile text.
 * Transfer filtering (mode0, state1 only) belongs to the first slice and
 * is never applied here.
 */
export function buildCharacterRows(/** @type {any} */ charStates, /** @type {any} */ catalogs) {
  requireCharStates(charStates);
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const rows = [];
  for (let row = 0; row < 25; row++) {
    const state = charStates[row];
    if (state !== 1 && state !== 2) continue;
    const profile = getCharacterProfile(catalogs, row);
    rows.push(Object.freeze({
      row,
      profile,
      state,
      name: getProfileName(catalogs, profile),
      skill: getProfileSkill(catalogs, profile),
      job: getProfileJob(catalogs, profile),
      sex: getProfileSex(catalogs, profile),
      dsc: getCharacterDsc(catalogs, row),
    }));
  }
  return Object.freeze(rows);
}

/** Row origin for visible page row r (0..4). */
export function characterRowOrigin(/** @type {any} */ r, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (!Number.isInteger(r) || r < 0 || r >= CHAR_PAGE_SIZE) throw new RangeError('secondary-menu: bad char page row');
  const origin = charRowOriginOf(lcdH);
  return Object.freeze({ x: origin.x, y: origin.y + CHAR_ROW_PITCH * r });
}

/**
 * Touch zone for visible page row r.
 * Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): CharMenu_drawChar
 * 0x2f6f4..0x2f704 paints the p/RMGC sex symbol 5x9 at (108,rowY+5) anchor
 * 0x24 (x103..107, rowY-4..rowY+4), CharMenu_drawBg 0x2f8b0..0x2f8c8 paints
 * the selected p/RMGM[3] 36x6 underline at (86,rowY+10) anchor 0x11
 * (x68..103, rowY+10..rowY+15) and the job label (ItemData_DrawText at
 * x128) inks four-syllable jobs to x170. The native CharMenu_OnMsgOpen
 * 0x2f96c row is 92x11 at (68,rowY). Pack 1 takes the union rectangle of
 * the row and those drawn parts: x68..170 (103) by rowY-4..rowY+15 (20),
 * ahead of the scrollbar halves (V01). Packs 2-6 keep the native 92x11.
 */
export function characterRowZone(/** @type {any} */ r, /** @type {any} */ lcdH = LOGICAL_HEIGHT, /** @type {any} */ packId = null) {
  const o = characterRowOrigin(r, lcdH);
  if (packId === 1) return Object.freeze({ x: o.x, y: o.y - 4, w: 103, h: 20 });
  return Object.freeze({ x: o.x, y: o.y, w: CHAR_ROW_ZONE.w, h: CHAR_ROW_ZONE.h });
}

export function characterPageCount(/** @type {any} */ rows) {
  if (!Array.isArray(rows)) throw new TypeError('secondary-menu: rows required');
  return Math.max(1, Math.ceil(rows.length / CHAR_PAGE_SIZE));
}

/**
 * Normal character list state. `selectedIndex` is the index into the
 * full ascending row list; the page follows it. Frozen.
 */
export function createCharacterList(/** @type {any} */ { rows, selectedIndex = 0, revision = 0, owner = null } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) throw new RangeError('secondary-menu: character list needs rows');
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= rows.length) {
    throw new RangeError('secondary-menu: bad character selection');
  }
  const base = Object.freeze({
    kind: 'char-list',
    rows,
    selectedIndex,
    page: Math.floor(selectedIndex / CHAR_PAGE_SIZE),
    pageCount: characterPageCount(rows),
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/**
 * Visible page entries with their page-row geometry.
 * Approved ROP1-B215 (S05-T08): CharMenu_drawBg 0x2f754..0x2f760 derives
 * rowY from the supplied display half-height minus 80 (_lcdG+0x50 holds
 * height>>1, DM_Initialize 0x34c30), so the row target follows the same
 * lcdH as the row text: at 240x480 the Pack-1 union starts at y156, not 116.
 */
export function characterVisibleRows(/** @type {any} */ state, /** @type {any} */ packId = null, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (!state || state.kind !== 'char-list') throw new TypeError('secondary-menu: char-list required');
  const start = state.page * CHAR_PAGE_SIZE;
  return Object.freeze(state.rows.slice(start, start + CHAR_PAGE_SIZE).map((/** @type {any} */ entry, /** @type {any} */ r) => Object.freeze({
    ...entry,
    pageRow: r,
    origin: characterRowOrigin(r, lcdH),
    zone: characterRowZone(r, lcdH, packId),
    listIndex: start + r,
    selected: start + r === state.selectedIndex,
  })));
}

function moveCharacterSelection(/** @type {any} */ state, /** @type {any} */ delta) {
  const n = state.rows.length;
  const selectedIndex = (state.selectedIndex + delta + n) % n;
  return withRevision(Object.freeze({
    ...state,
    selectedIndex,
    page: Math.floor(selectedIndex / CHAR_PAGE_SIZE),
  }), state.ownerRevision ?? 0);
}

/**
 * Character list keys. Native codes: up -1 / ASCII 2, down -2 / ASCII 8,
 * left native -3 / ASCII 4 (CharMenu_KeyPressed 0x2fa70), OK -5 / ASCII 5,
 * cancel -16. Returns { state, effect }.
 */
export function characterListKey(/** @type {any} */ state, /** @type {any} */ key) {
  if (!state || state.kind !== 'char-list') throw new TypeError('secondary-menu: char-list required');
  if (key === -1 || key === 2) return { state: moveCharacterSelection(state, -1), effect: null };
  if (key === -2 || key === 8) return { state: moveCharacterSelection(state, 1), effect: null };
  if (key === -3 || key === 4 || key === -16) {
    return { state, effect: Object.freeze({ type: 'close', reason: key === -16 ? 'cancel' : 'notebook-overview' }) };
  }
  if (key === -5 || key === 5) {
    const entry = state.rows[state.selectedIndex];
    return { state, effect: Object.freeze({ type: 'open-character-detail', row: entry.row, listIndex: state.selectedIndex }) };
  }
  return { state, effect: null };
}

/**
 * Character list touch (first-rectangle priority, strict upper bounds
 * per Approved ROP1-B136): cancel first, then row zones. Different row
 * selects; already-selected row confirms (native Menu_ProcessTouchListPage).
 */
export function characterListTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'char-list') throw new TypeError('secondary-menu: char-list required');
  const lcdW = context?.lcdW ?? context?.w ?? LOGICAL_WIDTH;
  const lcdH = context?.lcdH ?? context?.h ?? LOGICAL_HEIGHT;
  if (isCancelTouch(x, y, lcdW, lcdH)) {
    return { state, effect: Object.freeze({ type: 'close', reason: 'cancel' }) };
  }
  const visible = characterVisibleRows(state, context?.packId ?? null, lcdH);
  for (const entry of visible) {
    if (pointInRect(x, y, entry.zone)) {
      if (entry.listIndex === state.selectedIndex) {
        return { state, effect: Object.freeze({ type: 'open-character-detail', row: entry.row, listIndex: entry.listIndex }) };
      }
      const next = withRevision(Object.freeze({
        ...state, selectedIndex: entry.listIndex, page: Math.floor(entry.listIndex / CHAR_PAGE_SIZE),
      }), state.ownerRevision ?? 0);
      return { state: next, effect: null };
    }
  }
  const barTouch = characterScrollBarTouch(state, x, y, context);
  if (barTouch) return barTouch;
  return { state, effect: null };
}

function characterScrollBarTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context) {
  // Approved ROP1-B105 (S12-V01, round 9): the APK dispatches CharMenu scrollbar touch halves even when pageCount <= 1; the port requires pageCount > 1.
  if ((state.pageCount ?? characterPageCount(state.rows)) <= 1) return null;
  // Approved ROP1-B210 (S05-T03): Pack 1 extends the lower half over the
  // drawn arrow; packs 2-6 keep the native half.
  const half = scrollBarHit(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y, CHAR_SCROLLBAR.length, x, y,
    context?.packId === 1 ? CHAR_SCROLLBAR.y : null);
  if (half === 'up' || half === 'down') {
    return { state: moveCharacterSelection(state, half === 'up' ? -1 : 1), effect: null };
  }
  return null;
}

/**
 * Profile detail (CharInfoMenu): stores the selected catalog row,
 * resolves profile via RDI5, loads portrait p/RMPF[profileId-1].
 * Detail preserves the list selection/page for the return trip and
 * performs no read mutation. Unavailable portraits stay explicit:
 * `portraitAvailable` is false when profileId-1 has no portrait child
 * (APK has 8 portraits for 11 profiles) — never fabricated artwork.
 */
export function createCharacterDetail(/** @type {any} */ { row, listIndex = 0, page = 0, catalogs, portraitCount = 8, revision = 0, owner = null }) {
  if (!Number.isInteger(row) || row < 0 || row >= 25) throw new RangeError('secondary-menu: bad character row');
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const profile = getCharacterProfile(catalogs, row);
  const portraitIndex = profile - 1;
  const base = Object.freeze({
    kind: 'char-detail',
    row,
    listIndex,
    page,
    profile,
    portraitIndex,
    portraitAvailable: Number.isInteger(portraitIndex) && portraitIndex >= 0 && portraitIndex < portraitCount,
    name: getProfileName(catalogs, profile),
    job: getProfileJob(catalogs, profile),
    skill: getProfileSkill(catalogs, profile),
    sex: getProfileSex(catalogs, profile),
    sexText: getUiText(catalogs, 21 + getProfileSex(catalogs, profile)),
    weight: getProfileWeight(catalogs, profile),
    height: getProfileHeight(catalogs, profile),
    dsc: getCharacterDsc(catalogs, row),
    dscLengthPrefix: catalogs.groups['5'].rows[row].size - 2,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/** Detail field geometry (width-240 branch, baseY = centerY - 67). */
export const CHAR_DETAIL_GEOMETRY = Object.freeze({
  portrait: Object.freeze({ x: 98, y: 153, anchor: 0x12, w: 52, h: 60 }),
  name: Object.freeze({ x: 168, y: 133, align: 'right' }),
  sex: Object.freeze({ x: 168, y: 152, align: 'right' }),
  weight: Object.freeze({ x: 168, y: 170, align: 'right', format: '%u kg' }),
  height: Object.freeze({ x: 168, y: 188, align: 'right', format: '%u cm' }),
  job: Object.freeze({ x: 168, y: 207, align: 'right' }),
  dsc: DSCR_TEXT,
});

/**
 * Detail input: ANY screen touch, OK, or cancel returns to the same
 * list selection (CharMenu_OnMsgOpen(0)); other keys are ignored.
 */
export function characterDetailKey(/** @type {any} */ detail, /** @type {any} */ key) {
  if (!detail || detail.kind !== 'char-detail') throw new TypeError('secondary-menu: char-detail required');
  if (key === -5 || key === 5 || key === -16) {
    return { state: detail, effect: Object.freeze({ type: 'close-character-detail', row: detail.row, listIndex: detail.listIndex }) };
  }
  return { state: detail, effect: null };
}

export function characterDetailTouch(/** @type {any} */ detail) {
  if (!detail || detail.kind !== 'char-detail') throw new TypeError('secondary-menu: char-detail required');
  return { state: detail, effect: Object.freeze({ type: 'close-character-detail', row: detail.row, listIndex: detail.listIndex }) };
}

// ---------------------------------------------------------------------------
// 2. Keyword categories / ordered list / detail (+ read-only ending mode)
// ---------------------------------------------------------------------------

export const KEYWORD_CATEGORY_COUNT = 3;
export const KEYWORD_GRID_COLS = 5;
export const KEYWORD_GRID_ROWS = 5;
export const KEYWORD_PER_PAGE = 25;
export const KEYWORD_GRID_ORIGIN = Object.freeze({ x: 66, y: 138 });
export const KEYWORD_GRID_PITCH = Object.freeze({ x: 22, y: 20 });
export const KEYWORD_TAB_ORIGIN = Object.freeze({ x: 98, y: 116 });
export const KEYWORD_SCROLLBAR = Object.freeze({ x: 175, y: 138, length: 42 });

/**
 * Approved ROP1-B214 (S05-T07): the painted keyword page-bar rectangles.
 * KeywordMenu_drawBg 0x4ccd8..0x4cd08 calls drawScrollBar(175,138,pages,
 * page,42). drawScrollBar 0x3aab8 paints drawArrow 0x3a978 direction 1 at
 * (177,135): direction 1's triangle spans x175..179 y135..141; the 3-wide
 * track starts at (176,145) and is 42 rows high; direction 2 at (177,195)
 * spans x175..179 y191..197. The APK tests none of them
 * (KeywordMenu_checkTouchPoint 0x4c0f4 has no MainFrame_checkScrollBar
 * call), so the approved Pack-1 correction wires exactly these painted
 * rectangles and invents no padding. Half-open.
 */
export const KEYWORD_PAGE_BAR = Object.freeze({
  up: Object.freeze({ x: 175, y: 135, w: 5, h: 7 }),
  track: Object.freeze({ x: 176, y: 145, w: 3, h: 42 }),
  down: Object.freeze({ x: 175, y: 191, w: 5, h: 7 }),
});

/**
 * Approved ROP1-B214 (S05-T07): which page one painted keyword bar pixel
 * asks for: -1 up, +1 down, 0 outside the painted art. The two arrows lie
 * wholly inside their MainFrame_checkScrollBar 0x4de3c half; the track
 * crosses the half boundary at y+trunc(length/2) (159), so its upper rows
 * page up and its lower rows page down.
 */
export function keywordPageBarDirection(/** @type {any} */ x, /** @type {any} */ y) {
  if (pointInRect(x, y, KEYWORD_PAGE_BAR.up)) return -1;
  if (pointInRect(x, y, KEYWORD_PAGE_BAR.down)) return 1;
  if (pointInRect(x, y, KEYWORD_PAGE_BAR.track)) {
    return y < KEYWORD_SCROLLBAR.y + Math.trunc(KEYWORD_SCROLLBAR.length / 2) ? -1 : 1;
  }
  return 0;
}

/** Pack-1 painted keyword page-bar touch (Approved ROP1-B214, S05-T07). */
function keywordPageBarTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context) {
  const active = resolvePatchPolicy(context.patchPolicy);
  if (context.packId !== 1 || !active.isEnabled('ROP1-B214') || state.pageCount <= 1) return null;
  const direction = keywordPageBarDirection(x, y);
  if (direction === 0) return null;
  active.patchFired({
    id: 'ROP1-B214',
    site: 'secondary-menu.keywordTouch.pageBar',
    detail: { x, y, direction, page: state.page },
  });
  const page = Math.min(state.pageCount - 1, Math.max(0, state.page + direction));
  if (page === state.page) return { state, effect: null };
  const within = state.selectedIndex - state.page * KEYWORD_PER_PAGE;
  const selectedIndex = Math.min(state.enabledIds.length - 1, page * KEYWORD_PER_PAGE + within);
  return {
    state: withRevision(Object.freeze({ ...state, selectedIndex, page }), state.ownerRevision ?? 0),
    effect: null,
  };
}
export const ENDING_GRID_ORIGIN = Object.freeze({ x: 65, y: 120 });
export const ENDING_GRID_PITCH = Object.freeze({ x: 22, y: 20 });
export const ENDING_IDS = Object.freeze(Array.from({ length: 18 }, (/** @type {any} */ _, /** @type {any} */ i) => i));

function requireKeywordStates(/** @type {any} */ keywordStates) {
  if (!Array.isArray(keywordStates) || (keywordStates.length !== 80 && keywordStates.length !== 81)) {
    throw new TypeError('secondary-menu: keywordStates must hold 80 or 81 ids');
  }
  keywordStates.forEach((/** @type {any} */ v, /** @type {any} */ i) => {
    if (!Number.isInteger(v) || v < 0 || v > 3) throw new RangeError(`secondary-menu: keywordStates[${i}] must be 0..3`);
  });
  return keywordStates;
}

/**
 * Enabled-ID snapshot (getCountEnableKeywordType): passes for states
 * 1, then 2, then 3; each pass scans IDs descending (keywordStates.length - 1..0) and keeps
 * rows of the requested category. Frozen; rebuilt only on category /
 * reinitialization — never re-sorted on read.
 */
export function buildKeywordEnabledIds(/** @type {any} */ keywordStates, /** @type {any} */ category, /** @type {any} */ catalogs) {
  requireKeywordStates(keywordStates);
  if (!Number.isInteger(category) || category < 0 || category > 2) throw new RangeError('secondary-menu: bad category');
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const out = [];
  for (const want of [1, 2, 3]) {
    for (let id = keywordStates.length - 1; id >= 0; id--) {
      if (keywordStates[id] !== want) continue;
      if (getKeywordCategory(catalogs, id) !== category) continue;
      out.push(id);
    }
  }
  return Object.freeze(out);
}

/** Grid cell origin for page-cell index (col = i % 5). */
export function keywordCellOrigin(/** @type {any} */ cellIndex) {
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= KEYWORD_PER_PAGE) {
    throw new RangeError('secondary-menu: bad keyword cell');
  }
  const col = cellIndex % KEYWORD_GRID_COLS;
  const row = Math.floor(cellIndex / KEYWORD_GRID_COLS);
  return Object.freeze({
    x: KEYWORD_GRID_ORIGIN.x + KEYWORD_GRID_PITCH.x * col,
    y: KEYWORD_GRID_ORIGIN.y + KEYWORD_GRID_PITCH.y * row,
    col, row,
  });
}

/** Native 12x14 grid hit zone at a page-cell origin. */
export function keywordCellZone(/** @type {any} */ cellIndex) {
  const o = keywordCellOrigin(cellIndex);
  return Object.freeze({ x: o.x, y: o.y, w: 12, h: 14 });
}

/**
 * Approved ROP1-B212 (S05-T05) and ROP1-B219 (S05-T12): the state-aware
 * Pack-1 cell target. The native 12x14 cell ignores the NEW badge drawn by
 * KeywordMenu_drawIcon 0x4c390..0x4c3b0 (p/RMGC 17x7 at cellX-2,cellY+8)
 * and the selected cursor mark drawn at 0x4c368..0x4c38c (p/RMGM[1] 9x9 at
 * the cell origin, anchor 0x12 -> cellsX-4..+4 / cellY-4..+4). The approved
 * port unions those drawn parts into the cell target without shrinking the
 * native 12x14 zone. The mark only exists while grid focus is active
 * (KeywordMenu_drawIcon paints it only then); the badge paints in both
 * focuses for a state-2 cell. Same union for the selected ending cell.
 */
export function keywordCellTouchZone(/** @type {any} */ state, /** @type {any} */ cellIndex, /** @type {any} */ keywordStates = null, /** @type {any} */ policy = null) {
  const base = keywordCellZone(cellIndex);
  const active = resolvePatchPolicy(policy);
  const flags = keywordCellExtensionFlags(state, cellIndex, keywordStates);
  const mark = flags.mark && active.isEnabled('ROP1-B219');
  const badge = flags.badge && active.isEnabled('ROP1-B212');
  if (!mark && !badge) return base;
  return keywordCellUnionZone(base, mark, badge);
}

/** The 9x9 selected mark / 17x15 badge extensions that apply to one cell. */
function keywordCellExtensionFlags(/** @type {any} */ state, /** @type {any} */ cellIndex, /** @type {any} */ keywordStates) {
  const pageStart = (state?.page ?? 0) * KEYWORD_PER_PAGE;
  const listIndex = pageStart + cellIndex;
  const mark = Boolean(state && listIndex === state.selectedIndex && state.focus === 'grid');
  const id = state?.enabledIds?.[listIndex];
  const badge = Boolean(keywordStates && keywordStates[id] === 2);
  return { mark, badge };
}

/** Union the native cell with the selected-mark and NEW-badge drawn parts. */
function keywordCellUnionZone(/** @type {any} */ base, /** @type {any} */ mark, /** @type {any} */ badge) {
  let left = base.x;
  let top = base.y;
  let right = base.x + base.w;
  let bottom = base.y + base.h;
  if (mark) {
    left = Math.min(left, base.x - 4);
    top = Math.min(top, base.y - 4);
    right = Math.max(right, base.x + 5);
    bottom = Math.max(bottom, base.y + 5);
  }
  if (badge) {
    left = Math.min(left, base.x - 2);
    right = Math.max(right, base.x + 15);
    bottom = Math.max(bottom, base.y + 15);
  }
  return Object.freeze({ x: left, y: top, w: right - left, h: bottom - top });
}

/** Native category rectangle for category i. */
export function keywordCategoryZone(/** @type {any} */ i) {
  if (!Number.isInteger(i) || i < 0 || i > 2) throw new RangeError('secondary-menu: bad category');
  return Object.freeze({ x: KEYWORD_TAB_ORIGIN.x + 20 * i, y: KEYWORD_TAB_ORIGIN.y, w: 13, h: 13 });
}

/**
 * Keyword menu state. `focus` is 'category' | 'grid'. The enabled-ID
 * array is a snapshot: read transitions never reorder it in place.
 */
export function createKeywordMenu(/** @type {any} */ {
  keywordStates, catalogs, category = 0, focus = 'category',
  selectedIndex = 0, enabledIds = null, enabledSlots = null, revision = 0, owner = null,
  pendingCategory,
} = {}) {
  requireKeywordStates(keywordStates);
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  if (!Number.isInteger(category) || category < 0 || category > 2) throw new RangeError('secondary-menu: bad category');
  if (focus !== 'category' && focus !== 'grid') throw new RangeError('secondary-menu: bad focus');
  const ids = enabledIds ?? buildKeywordEnabledIds(keywordStates, category, catalogs);
  if (!Array.isArray(ids)) throw new TypeError('secondary-menu: enabledIds must be an array');
  const clamped = ids.length === 0 ? 0 : Math.min(Math.max(0, selectedIndex), ids.length - 1);
  // Approved ROP1-B41 (S12-R4-V01): the APK left raw category 0 unnormalized resetting selection on first drawBg; the port initializes normalized pendingCategory null.
  const resolvedPending = pendingCategory !== undefined ? pendingCategory : null;
  const base = Object.freeze({
    kind: 'keyword-menu',
    category,
    pendingCategory: resolvedPending,
    focus,
    selectedIndex: clamped,
    enabledIds: Object.freeze([...ids]),
    enabledSlots: Object.freeze(Array.from({ length: 81 }, (/** @type {any} */ _, /** @type {any} */ i) => ids[i] ?? enabledSlots?.[i] ?? 0)),
    pageCount: Math.max(1, Math.ceil(ids.length / KEYWORD_PER_PAGE)),
    page: ids.length === 0 ? 0 : Math.floor(clamped / KEYWORD_PER_PAGE),
    count: ids.length,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

export function keywordPageCount(/** @type {any} */ enabledIds) {
  if (!Array.isArray(enabledIds)) throw new TypeError('secondary-menu: enabledIds required');
  return Math.max(1, Math.ceil(enabledIds.length / KEYWORD_PER_PAGE));
}

/** KeywordMenu_drawBg 0x4cb0c -> 0x4cdc4..0x4cdd0 rebuilds a raw category. */
export function keywordRenderState(/** @type {any} */ state, /** @type {any} */ context) {
  if (context.packId !== 1 || state.pendingCategory == null) return state;
  const enabledIds = buildKeywordEnabledIds(context.keywordStates, state.pendingCategory, context.catalogs);
  return withRevision(Object.freeze({
    ...state, category: state.pendingCategory, pendingCategory: null, enabledIds,
    enabledSlots: Object.freeze((state.enabledSlots ?? Array(81).fill(0)).map((/** @type {any} */ id, /** @type {any} */ i) => enabledIds[i] ?? id)),
    selectedIndex: 0, page: 0, pageCount: keywordPageCount(enabledIds), count: enabledIds.length,
  }), state.ownerRevision ?? 0);
}

/**
 * Native grid step (shiftRow@0x51850 via key_UpDownRow@0x51910).
 * Columns C=5, rows R=ceil(N/C). Horizontal +/-1 wraps modulo N.
 * Vertical down: s+C while s<N-C, else t=s-C*(R-1), selecting N-1
 * when t<0 (partial last row maps back into content, never out of
 * range). Vertical up: s-C normally; the whole-list first row
 * (indices 0..4) instead enters category focus (handled by the caller),
 * and a wrapped s+C*(R-1) clamps to N-1.
 */
export function keywordGridStep(/** @type {any} */ n, /** @type {any} */ selectedIndex, /** @type {any} */ delta) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('secondary-menu: bad keyword count');
  if (n === 0) return 0;
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0) {
    throw new RangeError('secondary-menu: bad keyword selection');
  }
  const C = KEYWORD_GRID_COLS;
  const R = Math.ceil(n / C);
  if (delta === -1 || delta === 1) return (selectedIndex + delta + n) % n;
  if (delta === -C || delta === C) {
    return keywordGridStepVertical({ selectedIndex, delta, n, C, R });
  }
  throw new RangeError('secondary-menu: bad keyword grid delta');
}

/** Vertical native grid step (shiftRow via key_UpDownRow). */
function keywordGridStepVertical(/** @type {any} */ ctx) {
  const { selectedIndex, delta, n, C, R } = ctx;
  if (R <= 1) return selectedIndex;
  if (delta > 0) {
    if (selectedIndex < n - C) return selectedIndex + C;
    const t = selectedIndex - C * (R - 1);
    return t < 0 ? n - 1 : t;
  }
  if (selectedIndex >= C) return selectedIndex - C;
  const t = selectedIndex + C * (R - 1);
  return t >= n ? n - 1 : t;
}

function keywordMoveGrid(/** @type {any} */ state, /** @type {any} */ delta, /** @type {any} */ packId = null, /** @type {any} */ policy = null) {
  const n = state.enabledIds.length;
  // Approved ROP1-B39 (S12-R7-01): the APK moved selection in empty category by remainder of divide-by-zero; the port keeps state unchanged.
  if (n === 0) return keywordEmptyGridMove(state, delta, packId, policy);
  const selectedIndex = keywordGridStep(n, state.selectedIndex, delta);
  return withRevision(Object.freeze({
    ...state, selectedIndex, page: Math.floor(selectedIndex / KEYWORD_PER_PAGE),
  }), state.ownerRevision ?? 0);
}

/**
 * Native empty-category grid step (ROP1-B39): shiftCurSel 0x51570 divides by
 * the zero count through __divsi3 0x6a30c (quotient 0), so the idivmod
 * remainder at 0x6a3e8 is `(sel + delta) - 0 * 0` = `sel + delta`.
 */
function keywordEmptyGridMove(/** @type {any} */ state, /** @type {any} */ delta, /** @type {any} */ packId, /** @type {any} */ policy) {
  const active = resolvePatchPolicy(policy);
  if (packId !== 1) return state;
  if (active.isEnabled('ROP1-B39')) {
    active.patchFired({
      id: 'ROP1-B39',
      site: 'secondary-menu.keywordMoveGrid.emptyCategory',
      detail: { delta, selectedIndex: state.selectedIndex },
    });
    return state;
  }
  const selectedIndex = state.selectedIndex + delta;
  return withRevision(Object.freeze({
    ...state, selectedIndex, page: Math.trunc(selectedIndex / KEYWORD_PER_PAGE),
  }), state.ownerRevision ?? 0);
}

/**
 * Pack-1 keyboard category switch (Approved ROP1-B125, S12-01 round 14).
 * Patched rebuilds enabledIds/count/pageCount/selection/page immediately;
 * strict-original records the raw category and lets the next drawBg rebuild,
 * exactly like KeyPressedInTab 0x4c820..0x4c8a4.
 */
function keywordCategoryKeyState(/** @type {any} */ state, /** @type {any} */ category, /** @type {any} */ context) {
  const active = resolvePatchPolicy(context.patchPolicy);
  if (!active.isEnabled('ROP1-B125')) {
    return {
      state: withRevision(Object.freeze({
        ...state, category, pendingCategory: category,
      }), state.ownerRevision ?? 0),
      effect: null,
    };
  }
  const keywordStates = context.keywordStates ?? null;
  const enabledIds = (keywordStates && context.catalogs)
    ? buildKeywordEnabledIds(keywordStates, category, context.catalogs)
    : state.enabledIds;
  active.patchFired({
    id: 'ROP1-B125',
    site: 'secondary-menu.keywordKey.categoryChange',
    detail: { category, count: enabledIds.length },
  });
  return {
    state: withRevision(Object.freeze({
      ...state,
      category,
      pendingCategory: null,
      enabledIds,
      enabledSlots: Object.freeze((state.enabledSlots ?? Array(81).fill(0)).map((/** @type {any} */ id, /** @type {any} */ i) => enabledIds[i] ?? id)),
      selectedIndex: 0,
      page: 0,
      pageCount: keywordPageCount(enabledIds),
      count: enabledIds.length,
    }), state.ownerRevision ?? 0),
    effect: null,
  };
}

/**
 * Keyword keys. Category focus: left/right/4/6 cycle mod 3; OK/5 or
 * down/8 enters grid only if count > 0; up ignored; cancel -> overview.
 * Grid focus: arrows navigate; up from whole-list indices 0..4 enters
 * category focus; cancel enters category focus; OK opens detail
 * (including state1 placeholders).
 */
export function keywordKey(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'keyword-menu') throw new TypeError('secondary-menu: keyword-menu required');
  if (state.focus === 'category') return keywordCategoryKey(state, key, context);
  return keywordGridKey(state, key, context);
}

function keywordCategoryKey(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ context) {
  if (key === -3 || key === 4 || key === -4 || key === 6) return keywordCategoryCycleKey(state, key, context);
  if (key === -5 || key === 5 || key === -2 || key === 8) return keywordCategoryEnterKey(state);
  if (key === -16) return { state, effect: Object.freeze({ type: 'close', reason: 'notebook-overview' }) };
  return { state, effect: null };
}

function keywordCategoryEnterKey(/** @type {any} */ state) {
  if (state.enabledIds.length === 0) return { state, effect: null };
  return {
    state: withRevision(Object.freeze({ ...state, focus: 'grid' }), state.ownerRevision ?? 0),
    effect: null,
  };
}

function keywordCategoryCycleKey(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ context) {
  const delta = (key === -3 || key === 4) ? -1 : 1;
  const category = (state.category + delta + 3) % 3;
  const keywordStates = context.keywordStates ?? null;
  if (context.packId === 1) {
    // Approved ROP1-B125 (S12-01, round 14): the APK KeyPressedInTab 0x4c820..0x4c8a4 left count and selection intact until drawBg; the port rebuilds category enabledIds, count and selection immediately.
    return keywordCategoryKeyState(state, category, context);
  }
  if (keywordStates && context.catalogs) {
    const enabledIds = buildKeywordEnabledIds(keywordStates, category, context.catalogs);
    return {
      state: withRevision(Object.freeze({
        ...state, category, enabledIds, selectedIndex: 0, page: 0,
        enabledSlots: Object.freeze((state.enabledSlots ?? Array(81).fill(0)).map((/** @type {any} */ id, /** @type {any} */ i) => enabledIds[i] ?? id)),
        pageCount: keywordPageCount(enabledIds), count: enabledIds.length,
      }), state.ownerRevision ?? 0),
      effect: null,
    };
  }
  return {
    state: withRevision(Object.freeze({ ...state, category }), state.ownerRevision ?? 0),
    effect: Object.freeze({ type: 'keyword-category', category }),
  };
}

function keywordGridKey(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ context) {
  if (key === -1 || key === 2) return keywordGridUpKey(state, context);
  if (key === -2 || key === 8) return keywordGridMove(state, KEYWORD_GRID_COLS, context);
  if (key === -3 || key === 4) return keywordGridMove(state, -1, context);
  if (key === -4 || key === 6) return keywordGridMove(state, 1, context);
  if (key === -16) {
    return { state: withRevision(Object.freeze({ ...state, focus: 'category' }), state.ownerRevision ?? 0), effect: null };
  }
  if (key === -5 || key === 5) return keywordGridOkKey(state, context);
  return { state, effect: null };
}

function keywordGridMove(/** @type {any} */ state, /** @type {any} */ delta, /** @type {any} */ context) {
  return { state: keywordMoveGrid(state, delta, context.packId, context.patchPolicy), effect: null };
}

function keywordGridUpKey(/** @type {any} */ state, /** @type {any} */ context) {
  // Native KeywordMenu_KeyPressed 0x4c970..0x4c988: ldrsb r3, [r3, #3]; cmp r3, #4; bgt.
  // Signed byte comparison: values <= 4 (including negative values) switch to category focus.
  const toCategory = context.packId === 1
    ? ((state.selectedIndex << 24) >> 24) <= 4
    : (state.selectedIndex >= 0 && state.selectedIndex <= 4);
  if (toCategory) {
    return { state: withRevision(Object.freeze({ ...state, focus: 'category' }), state.ownerRevision ?? 0), effect: null };
  }
  return { state: keywordMoveGrid(state, -KEYWORD_GRID_COLS, context.packId, context.patchPolicy), effect: null };
}

function keywordGridOkKey(/** @type {any} */ state, /** @type {any} */ context) {
  // Approved ROP1-B98 (S12-V01, round 8): the APK indexed _enAbledKeywordIdx[sel & 0xff] out of bounds on OK; the port ignores out-of-range selections.
  if (!Number.isInteger(state.selectedIndex) || state.selectedIndex < 0 || state.selectedIndex >= state.enabledIds.length) {
    return { state, effect: null };
  }
  const id = state.enabledIds[state.selectedIndex];
  if (id === undefined) return { state, effect: null };
  return { state, effect: openKeywordDetailEffect(state, id, state.selectedIndex, context) };
}

/**
 * Detail-open intent. Native entry (`0x4bdd4..0x4bde4`) calls
 * `setSwitchKeywordRead@0x3b7dc` when OPENING a state2 detail (2->3);
 * state1 stays missing and state3 needs no mutation. The host applies
 * the read through the existing keyword owner synchronously on open;
 * dismissal always closes with snapshot/selection unchanged. Pure:
 * no live VM write happens here.
 */
export function openKeywordDetailEffect(/** @type {any} */ state, /** @type {any} */ id, /** @type {any} */ listIndex, /** @type {any} */ context = {}) {
  if (!Number.isInteger(id) || id < 0 || id > 80) throw new RangeError('secondary-menu: bad keyword id');
  const keywordStates = context.keywordStates ?? null;
  const markRead = keywordStates ? keywordStates[id] === 2 : null;
  return Object.freeze({ type: 'open-keyword-detail', id, listIndex, markRead });
}

/**
 * Approved ROP1-B211 (S05-T04): the two painted category arrows.
 * KeywordMenu_drawTab 0x4c29c..0x4c2c0 draws drawArrow(3, 83, 121) and
 * drawArrow(4, 161, 121); drawArrow 0x3a978 paints a 7x5 box from
 * (cx-2, cy-3) to (cx+2, cy+3) for directions 3/4. The APK's
 * KeywordMenu_checkTouchPoint 0x4c0f4 never tests them; the Pack-1 port
 * accepts the complete painted arrow (union; nothing shrinks) and routes it
 * to the same category rebuild as the three category icons.
 */
export const KEYWORD_CATEGORY_ARROW_ZONES = Object.freeze([
  Object.freeze({ x: 83, y: 119, w: 7, h: 5, delta: -1 }),
  Object.freeze({ x: 157, y: 119, w: 7, h: 5, delta: 1 }),
]);

/**
 * Pack-1 painted category-arrow hit (Approved ROP1-B211, S05-T04).
 * `null` when no arrow was hit or the policy restores the native inert bar.
 */
function keywordArrowCategoryAt(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ state, /** @type {any} */ policy = null) {
  const active = resolvePatchPolicy(policy);
  if (!active.isEnabled('ROP1-B211')) return null;
  for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
    if (!pointInRect(x, y, arrow)) continue;
    active.patchFired({
      id: 'ROP1-B211',
      site: 'secondary-menu.keywordTouch.categoryArrow',
      detail: { x, y, delta: arrow.delta },
    });
    return (state.category + arrow.delta + 3) % 3;
  }
  return null;
}

function keywordCategoryTouchState(/** @type {any} */ state, /** @type {any} */ category, /** @type {any} */ context) {
  // Every native category touch records the raw tab (0x4c1bc..0x4c1d4).
  // The next draw rebuilds through init(0) (0x4cdc4..0x4cdd0), even
  // for the current category: apply live read states and reset the
  // page/selection. Context-free callers delegate that rebuild.
  if (context.packId === 1) {
    return { state: withRevision(Object.freeze({
      ...state, category, pendingCategory: category, focus: 'category',
    }), state.ownerRevision ?? 0), effect: null };
  }
  if (context.keywordStates && context.catalogs) {
    const enabledIds = buildKeywordEnabledIds(context.keywordStates, category, context.catalogs);
    return {
      state: withRevision(Object.freeze({
        ...state, category, focus: 'category', enabledIds,
        enabledSlots: Object.freeze((state.enabledSlots ?? Array(81).fill(0)).map((/** @type {any} */ id, /** @type {any} */ index) => enabledIds[index] ?? id)),
        selectedIndex: 0, page: 0,
        pageCount: keywordPageCount(enabledIds), count: enabledIds.length,
      }), state.ownerRevision ?? 0),
      effect: null,
    };
  }
  return {
    state: withRevision(Object.freeze({
      ...state, category, focus: 'category', selectedIndex: 0, page: 0,
    }), state.ownerRevision ?? 0),
    effect: Object.freeze({ type: 'keyword-category', category }),
  };
}

/**
 * Number of live grid cells on this page (ROP1-B34). Native accepts the
 * whole final row (all 5 cells); the patched port stops at the enabled
 * item count. Packs 2-6 keep the existing page count unchanged.
 */
function keywordTouchCellsFor(/** @type {any} */ state, /** @type {any} */ context) {
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const cellsOnPage = Math.max(0, Math.min(KEYWORD_PER_PAGE, state.enabledIds.length - pageStart));
  if (context.packId !== 1) return cellsOnPage;
  // Approved ROP1-B34 (S12-01): the APK accepted all 5 cells on the final row; the port limits touch cells to enabled items on page.
  const nativeCells = Math.min(KEYWORD_PER_PAGE, Math.ceil(cellsOnPage / KEYWORD_GRID_COLS) * KEYWORD_GRID_COLS);
  const active = resolvePatchPolicy(context.patchPolicy);
  if (!active.isEnabled('ROP1-B34')) return nativeCells;
  if (nativeCells !== cellsOnPage) {
    active.patchFired({
      id: 'ROP1-B34',
      site: 'secondary-menu.keywordTouch.touchCells',
      detail: { cellsOnPage, nativeCells },
    });
  }
  return cellsOnPage;
}

/** Selected cell first, then the remaining page cells in draw order. */
function keywordCellOrder(/** @type {any} */ touchCells, /** @type {any} */ selCell) {
  const order = [];
  if (selCell >= 0 && selCell < touchCells) order.push(selCell);
  for (let cell = 0; cell < touchCells; cell++) if (cell !== selCell) order.push(cell);
  return order;
}

/** Pack-1 state-aware cell zone or the native 12x14 zone. */
function keywordCellZoneForTouch(/** @type {any} */ state, /** @type {any} */ cell, /** @type {any} */ context) {
  if (context.packId !== 1) return keywordCellZone(cell);
  return keywordCellTouchZone(state, cell, context.keywordStates ?? null, context.patchPolicy);
}

/** Patched selection index (listIndex) or the native page-local cell index. */
function keywordTouchSelectionIndex(/** @type {any} */ cell, /** @type {any} */ listIndex, /** @type {any} */ context) {
  if (context.packId !== 1) return listIndex;
  const active = resolvePatchPolicy(context.patchPolicy);
      // Approved ROP1-B35 (S12-03): the APK stored the page-local cell index jumping to page 1; the port uses listIndex to select the item on page.
  if (!active.isEnabled('ROP1-B35')) return cell;
  if (listIndex !== cell) {
    active.patchFired({
      id: 'ROP1-B35',
      site: 'secondary-menu.keywordTouch.pageLocalCell',
      detail: { cell, listIndex },
    });
  }
  return listIndex;
}

function keywordSelectionState(/** @type {any} */ state, /** @type {any} */ selectedIndex) {
  return withRevision(Object.freeze({
    ...state, selectedIndex, page: Math.floor(selectedIndex / KEYWORD_PER_PAGE),
  }), state.ownerRevision ?? 0);
}

/** Emit the union telemetry only when the hit needed an extended cell area. */
function keywordCellExtensionTelemetry(/** @type {any} */ state, /** @type {any} */ cell, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context) {
  if (context.packId !== 1 || pointInRect(x, y, keywordCellZone(cell))) return;
  const active = resolvePatchPolicy(context.patchPolicy);
  const flags = keywordCellExtensionFlags(state, cell, context.keywordStates ?? null);
  if (flags.mark && active.isEnabled('ROP1-B219')) {
    active.patchFired({
      id: 'ROP1-B219',
      site: 'secondary-menu.keywordTouch.selectedMark',
      detail: { cell, x, y },
    });
  }
  if (flags.badge && active.isEnabled('ROP1-B212')) {
    active.patchFired({
      id: 'ROP1-B212',
      site: 'secondary-menu.keywordTouch.newBadge',
      detail: { cell, x, y },
    });
  }
}

/** One grid touch: select, enter grid focus, or open the detail. */
function keywordGridCellHit(/** @type {any} */ state, /** @type {any} */ cell, /** @type {any} */ pageStart, /** @type {any} */ context) {
  const listIndex = pageStart + cell;
  const touchSelectionIndex = keywordTouchSelectionIndex(cell, listIndex, context);
  if (touchSelectionIndex !== state.selectedIndex) {
    return { state: keywordSelectionState(state, touchSelectionIndex), effect: null };
  }
  if (state.focus === 'category') {
    return { state: withRevision(Object.freeze({ ...state, focus: 'grid' }), state.ownerRevision ?? 0), effect: null };
  }
      // Approved ROP1-B98 (S12-V01, round 8): the APK indexed _enAbledKeywordIdx[sel & 0xff] without bounds; the port confirms only in-range enabledIds.
  if (keywordConfirmOutOfRange(state, context)) return { state, effect: null };
  const id = state.enabledIds[state.selectedIndex];
  if (context.packId === 1 && id === undefined) return { state, effect: null };
  return { state, effect: openKeywordDetailEffect(state, id, state.selectedIndex, context) };
}

/** Pack-1 B98 confirm guard: signed/unsigned out-of-range selections are ignored. */
function keywordConfirmOutOfRange(/** @type {any} */ state, /** @type {any} */ context) {
  if (context.packId !== 1) return false;
  return !Number.isInteger(state.selectedIndex)
    || state.selectedIndex < 0
    || state.selectedIndex >= state.enabledIds.length;
}

/** Grid-cell sweep after the category zones. */
function keywordGridTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context) {
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const touchCells = keywordTouchCellsFor(state, context);
  // Approved ROP1-B212 (S05-T05) / ROP1-B219 (S05-T12): Pack 1 uses the
  // state-aware target (NEW badge and selected cursor mark) and tests the
  // selected cell before its neighbours.
  const selCell = state.selectedIndex - pageStart;
  for (const cell of keywordCellOrder(touchCells, selCell)) {
    const zone = keywordCellZoneForTouch(state, cell, context);
    if (!pointInRect(x, y, zone)) continue;
    keywordCellExtensionTelemetry(state, cell, x, y, context);
    return keywordGridCellHit(state, cell, pageStart, context);
  }
  return null;
}

/** Mounted Pack-1 grid buttons: native final-row cells or enabled items only. */
function keywordMountCellCount(/** @type {any} */ state, /** @type {any} */ actions, /** @type {any} */ policy) {
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const cellsOnPage = Math.max(0, Math.min(KEYWORD_PER_PAGE, state.enabledIds.length - pageStart));
  if (actions.packId !== 1 || policy.isEnabled('ROP1-B34')) return cellsOnPage;
  return Math.min(KEYWORD_PER_PAGE, Math.ceil(cellsOnPage / KEYWORD_GRID_COLS) * KEYWORD_GRID_COLS);
}

/** Patched mount telemetry for the NEW badge / selected-mark unions. */
function emitKeywordCellMountTelemetry(/** @type {any} */ state, /** @type {any} */ actions, /** @type {any} */ policy) {
  if (actions.packId !== 1) return;
  const counts = keywordMountExtensionCounts(state, actions, keywordMountCellCount(state, actions, policy));
  if (counts.badges > 0 && policy.isEnabled('ROP1-B212')) {
    policy.patchFired({
      id: 'ROP1-B212',
      site: 'native-secondary-menu.mountKeywordMenu.newBadge',
      detail: { cells: counts.badges },
    });
  }
  if (counts.marks > 0 && policy.isEnabled('ROP1-B219')) {
    policy.patchFired({
      id: 'ROP1-B219',
      site: 'native-secondary-menu.mountKeywordMenu.selectedMark',
      detail: { cells: counts.marks },
    });
  }
}

function keywordMountExtensionCounts(/** @type {any} */ state, /** @type {any} */ actions, /** @type {any} */ cells) {
  let badges = 0;
  let marks = 0;
  for (let cell = 0; cell < cells; cell++) {
    const flags = keywordCellExtensionFlags(state, cell, actions.keywordStates ?? null);
    if (flags.badge) badges += 1;
    if (flags.mark) marks += 1;
  }
  return { badges, marks };
}

/** Keyword-touch cancel arm: grid focus falls back to category, else close. */
function keywordTouchCancel(/** @type {any} */ ctx) {
  const { state, x, y, lcdW, lcdH } = ctx;
  if (!isCancelTouch(x, y, lcdW, lcdH)) return null;
  if (state.focus === 'grid') {
    return { state: withRevision(Object.freeze({ ...state, focus: 'category' }), state.ownerRevision ?? 0), effect: null };
  }
  return { state, effect: Object.freeze({ type: 'close', reason: 'notebook-overview' }) };
}

/** Keyword-touch painted category arrows (Pack 1) and category tabs. */
function keywordTouchArrows(/** @type {any} */ ctx) {
  const { state, x, y, context } = ctx;
  // Approved ROP1-B211 (S05-T04): Pack 1 tests the painted category arrows
  // before the category/grid loops; packs 2-6 keep the APK's inert glyphs.
  if (context.packId === 1) {
    const arrowCategory = keywordArrowCategoryAt(x, y, state, context.patchPolicy);
    if (arrowCategory !== null) {
      return keywordCategoryTouchState(state, arrowCategory, context);
    }
  }
  for (let i = 0; i < 3; i++) {
    if (pointInRect(x, y, keywordCategoryZone(i))) {
      return keywordCategoryTouchState(state, i, context);
    }
  }
  return null;
}

/**
 * Keyword touch (native `KeywordMenu_checkTouchPoint@0x4c0f4` /
 * `Menu_ProcessTouchTable@0x51d30`): cancel + notebook tabs first
 * (tab routing itself is caller/outer-owner owned), then category
 * rectangles, then 12x14 grid cells (22x20 pitch, dimensions exact).
 * At category focus a touch on a DIFFERENT cell only selects it and
 * stays in category focus; touching the already-selected cell sends OK
 * which enters grid focus; a further confirmation from grid focus
 * opens the detail. In grid focus different cell selects, same cell
 * confirms. The patched Pack 1 uses the list index for every grid touch, in
 * either focus; strict-original stores the native page-local cell index.
 * Category focus uses a same-cell touch to enter the grid. Other packs keep
 * the global index. The normal owner never calls the scrollbar helper — the
 * rendered scrollbar is display-only with no dragging.
 */
export function keywordTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'keyword-menu') throw new TypeError('secondary-menu: keyword-menu required');
  const lcdW = context?.lcdW ?? context?.w ?? LOGICAL_WIDTH;
  const lcdH = context?.lcdH ?? context?.h ?? LOGICAL_HEIGHT;
  const cancelTouch = keywordTouchCancel({ state, x, y, lcdW, lcdH });
  if (cancelTouch) return cancelTouch;
  const arrowTouch = keywordTouchArrows({ state, x, y, context });
  if (arrowTouch) return arrowTouch;
  const gridHit = keywordGridTouch(state, x, y, context);
  if (gridHit) return gridHit;
  // Approved ROP1-B214 (S05-T07): KeywordMenu_checkTouchPoint 0x4c0f4 has no
  // MainFrame_checkScrollBar call although KeywordMenu_drawBg 0x4ccd8..0x4cd08
  // paints drawScrollBar(175,138,totalPages,currentPage,42), so the whole
  // painted page bar was inert (up arrow x175..179 y135..141, track
  // 176,145,3,42, down arrow y191..197). Pack 1 wires exactly those painted
  // parts to one page per direction; the grid keeps its own pixels (tested
  // first), blank pixels around the art stay inert, and packs 2-6 keep the
  // native inert bar.
  const pageBar = keywordPageBarTouch(state, x, y, context);
  if (pageBar) return pageBar;
  return { state, effect: null };
}

/**
 * Keyword detail overlay. State1 substitutes RTGM24 exactly and never
 * acquires; state2/3 use the RDI6 description. `marksRead` records that
 * the host already applied `setSwitchKeywordRead` (2->3) at OPEN time
 * (see `openKeywordDetailEffect`); it is provenance, not a pending
 * write. Every dismissal — OK, cancel, or any-touch — returns the same
 * `close-keyword-detail` effect (`KeywordMenu_OnMsgOpen(0)`), preserving
 * category/selection and the enabled-ID snapshot. Other keys do nothing.
 */
export function createKeywordDetail(/** @type {any} */ { id, keywordState, catalogs, category = 0, listIndex = 0, revision = 0, owner = null }) {
  if (!Number.isInteger(id) || id < 0 || id > 80) throw new RangeError('secondary-menu: bad keyword id');
  if (![1, 2, 3].includes(keywordState)) {
    throw new RangeError('secondary-menu: keyword detail needs an acquired state');
  }
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const missing = keywordState === 1;
  const base = Object.freeze({
    kind: 'keyword-detail',
    id,
    keywordState,
    missing,
    category,
    listIndex,
    subject: missing ? getUiText(catalogs, 20) : getKeywordSubject(catalogs, id),
    text: missing ? getUiText(catalogs, 24) : getKeywordDsc(catalogs, id),
    frame: DETAIL_FRAME,
    body: DETAIL_BODY,
    marksRead: keywordState === 2,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/** Detail dismissal: OK / cancel / any-touch always closes; other keys do nothing. */
export function keywordDetailKey(/** @type {any} */ detail, /** @type {any} */ key) {
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('secondary-menu: keyword-detail required');
  if (key === -5 || key === 5 || key === -16) {
    return {
      state: detail,
      effect: Object.freeze({ type: 'close-keyword-detail', id: detail.id, listIndex: detail.listIndex }),
    };
  }
  return { state: detail, effect: null };
}

export function keywordDetailTouch(/** @type {any} */ detail) {
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('secondary-menu: keyword-detail required');
  return {
    state: detail,
    effect: Object.freeze({ type: 'close-keyword-detail', id: detail.id, listIndex: detail.listIndex }),
  };
}

// --- Shared ending-list seam (renderer owned by the title task) ---

/** LSB-first packed ending test over the 3-byte native bank. */
export function isEndingUnlocked(/** @type {any} */ endingsBytes, /** @type {any} */ id) {
  if (!Array.isArray(endingsBytes) || endingsBytes.length !== 3) throw new TypeError('secondary-menu: endings must be 3 bytes');
  if (!Number.isInteger(id) || id < 0 || id > 17) throw new RangeError('secondary-menu: ending id 0..17 required');
  return ((endingsBytes[id >> 3] >>> (id & 7)) & 1) === 1;
}

/**
 * Explicit read-only ending detail mode: takes the 18-ID packed profile
 * permission, uses EndData_getDsc, never writes keyword read state.
 * Locked ids must not leak title/outline (caller shows RTCM10).
 */
export function createEndingDetail(/** @type {any} */ { id, endingsBytes, catalogs, revision = 0, owner = null }) {
  if (!Number.isInteger(id) || id < 0 || id > 17) throw new RangeError('secondary-menu: ending id 0..17 required');
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const unlocked = isEndingUnlocked(endingsBytes, id);
  const base = Object.freeze({
    kind: 'ending-detail',
    id,
    unlocked,
    title: unlocked ? catalogs.groups['1'].rows[id].title : null,
    // Approved ROP1-B264 (S11-V02): the APK EndData_getDsc 0x4a804 serves i/RDI1 verbatim, so the detail bypassed getEndingDsc and showed the shipped typos on endings 14, 15; the port reads the corrected text through getEndingDsc.
    text: unlocked ? getEndingDsc(catalogs, id) : null,
    frame: DETAIL_FRAME,
    body: DETAIL_BODY,
    marksRead: false,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

export function endingDetailKey(/** @type {any} */ detail, /** @type {any} */ key) {
  if (!detail || detail.kind !== 'ending-detail') throw new TypeError('secondary-menu: ending-detail required');
  if (key === -5 || key === 5 || key === -16) {
    return { state: detail, effect: Object.freeze({ type: 'close-ending-detail', id: detail.id }) };
  }
  return { state: detail, effect: null };
}

export function endingDetailTouch(/** @type {any} */ detail) {
  if (!detail || detail.kind !== 'ending-detail') throw new TypeError('secondary-menu: ending-detail required');
  return { state: detail, effect: Object.freeze({ type: 'close-ending-detail', id: detail.id }) };
}

// ---------------------------------------------------------------------------
// 3. Options: five rows, immediate apply, commit-on-back
// ---------------------------------------------------------------------------

export const OPTION_FPS = Object.freeze([6, 10, 14, 18, 22]);
export const OPTION_DEFAULTS = Object.freeze([5, 0, 0, 3, 0]);
export const OPTION_MAX = Object.freeze([6, 2, 2, 5, 2]);
/** RTCM label ids per rendered row (row 4 vibrates label exists but is not rendered). */
export const OPTION_LABEL_RTCM = Object.freeze([0, 1, 2, 3, 5]);
export const OPTION_ROW_COUNT = 5;

/**
 * Display-aware options geometry (native words OptionMenu_drawBg at 0x5abec):
 * CX = lcdW >> 1, CY = lcdH >> 1
 * ingame: labelX = 67, baseY = CY - 80, separatorX = 137, barStartX = 122, markerX = 87
 * nogame: labelX = CX - 50, baseY = CY - 46, separatorX = CX + 20, barStartX = CX + 5, markerX = CX - 30
 * row pitch = 24, markerY = rowY + 10, marker anchor = 0x11, child 3
 */
export function optionGeometryOf(/** @type {any} */ phase, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (phase !== 'ingame' && phase !== 'nogame') throw new RangeError('secondary-menu: bad option phase');
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  if (phase === 'ingame') {
    return Object.freeze({
      labelX: 67,
      baseY: cy - 80,
      separatorX: 137,
      barStartX: 122,
      markerX: 87,
      lcdW,
      lcdH,
    });
  }
  return Object.freeze({
    labelX: cx - 50,
    baseY: cy - 46,
    separatorX: cx + 20,
    barStartX: cx + 5,
    markerX: cx - 30,
    lcdW,
    lcdH,
  });
}

export const OPTION_GEOMETRY = Object.freeze({
  ingame: optionGeometryOf('ingame', LOGICAL_WIDTH, LOGICAL_HEIGHT),
  nogame: optionGeometryOf('nogame', LOGICAL_WIDTH, LOGICAL_HEIGHT),
});

function requireOptions(/** @type {any} */ options) {
  if (!Array.isArray(options) || options.length !== 5) throw new TypeError('secondary-menu: options must hold 5 values');
  options.forEach((/** @type {any} */ v, /** @type {any} */ i) => {
    if (!Number.isInteger(v)) throw new TypeError(`secondary-menu: options[${i}] must be an integer`);
  });
  return options;
}

function requireEndings(/** @type {any} */ endings) {
  if (!Array.isArray(endings) || endings.length !== 3) throw new TypeError('secondary-menu: endings must be 3 bytes');
  endings.forEach((/** @type {any} */ v) => {
    if (!Number.isInteger(v) || v < 0 || v > 255) throw new RangeError('secondary-menu: ending bytes must be u8');
  });
  return endings;
}

function requireRtcm(/** @type {any} */ rtcmTexts) {
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 15) {
    throw new TypeError('secondary-menu: rtcmTexts must hold 15 exact RTCM entries');
  }
  return rtcmTexts;
}

export function optionRowY(/** @type {any} */ phase, /** @type {any} */ index, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (phase !== 'ingame' && phase !== 'nogame') throw new RangeError('secondary-menu: bad option phase');
  if (!Number.isInteger(index) || index < 0 || index >= 5) throw new RangeError('secondary-menu: bad option row');
  const g = optionGeometryOf(phase, lcdW, lcdH);
  return g.baseY + 24 * index;
}

export function optionRowZone(/** @type {any} */ phase, /** @type {any} */ index, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT, /** @type {any} */ packId = null) {
  const g = optionGeometryOf(phase, lcdW, lcdH);
  if (!Number.isInteger(index) || index < 0 || index >= 5) throw new RangeError('secondary-menu: bad option row');
  // Approved ROP1-B220 (S05-T13): OptionMenu_checkTouchPoint 0x5a854..0x5a87c
  // tests (labelX, rowY-2, 110, 15) while OptionMenu_drawBg 0x5aeb0..0x5aecc
  // paints the selected p/RMGM[3] 36x6 underline at (labelX+20, rowY+10),
  // ending at rowY+15. The port keeps the placeholders' geometry and extends
  // the row down over the complete underline (18 rows); packs 2-6 keep 15.
  return Object.freeze({ x: g.labelX, y: g.baseY - 2 + 24 * index, w: 110, h: packId === 1 ? 18 : 15 });
}

/** Row value range: row0 is the explicit 0<->5 override, else 0..max-1. */
export function optionRowRange(/** @type {any} */ index) {
  if (!Number.isInteger(index) || index < 0 || index >= 5) throw new RangeError('secondary-menu: bad option row');
  if (index === 0) return Object.freeze({ values: Object.freeze([0, 5]) });
  return Object.freeze({ min: 0, max: OPTION_MAX[index] - 1 });
}

/** Cycle one step right (modulo range; row0 toggles 0<->5 either direction). */
export function optionStepRight(/** @type {any} */ index, /** @type {any} */ value) {
  if (index === 0) return value === 0 ? 5 : 0;
  const { min, max } = /** @type {any} */ (optionRowRange(index));
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError('secondary-menu: option value out of range');
  return value >= max ? min : value + 1;
}

/** Cycle one step left (row0 same toggle; others modulo). */
export function optionStepLeft(/** @type {any} */ index, /** @type {any} */ value) {
  if (index === 0) return value === 0 ? 5 : 0;
  const { min, max } = /** @type {any} */ (optionRowRange(index));
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError('secondary-menu: option value out of range');
  return value <= min ? max : value - 1;
}

/**
 * Native `HF_GetWidth` equivalent over the verified bitmap metrics
 * (ASCII advance 7, Korean 11; see `src/platform/classic/font.js`). Original
 * `OptionMenu_drawLRSelect` 0x5a9a8 calls `HF_GetWidth` 0x4716c at
 * 0x5a9f8/0x5aa58/0x5aab8, whose tail `HF_GetWidth2` starts its
 * nonempty plain width accumulator at 1: `ON` is 15px, `기본` is
 * 23px, `/` is 8px (see native-option-lrselect-width-disassembly.txt,
 * native-option-hfwidth-disassembly.txt and
 * native-common-notice-contract.md initial 1). Empty strings stay 0;
 * no empty/control-string semantics beyond this evidence.
 */
export function nativeTextWidth(/** @type {any} */ text) {
  if (typeof text !== 'string') throw new TypeError('secondary-menu: text required');
  if (text.length === 0) return 0;
  let width = 1;
  for (const ch of text) {
    const cp = /** @type {any} */ (ch.codePointAt(0));
    width += cp <= 126 ? 7 : 11;
  }
  return width;
}

/**
 * CP949 byte length of one Unicode character for this corpus
 * (ASCII 1 byte, Hangul/symbols 2 bytes). Verified: reproduces all 16
 * `t/RTH_TOUCH` entry spans exactly (span = nextOffset - offset - NUL).
 */
export function cp949ByteLengthOf(/** @type {any} */ ch) {
  if (typeof ch !== 'string' || [...ch].length !== 1) throw new TypeError('secondary-menu: single character required');
  return /** @type {any} */ (ch.codePointAt(0)) <= 0x7F ? 1 : 2;
}

/**
 * Fixed native label pair per row (`OptionMenu_drawBg`/`drawLRSelect`):
 * the LEFT string is always ON (rows 0-2) or 기본 (row 4); the RIGHT
 * string is always OFF or 단어. Only the SELECTED side moves with the
 * value — strings are never rearranged.
 */
export function optionLabelPair(/** @type {any} */ index, /** @type {any} */ rtcmTexts) {
  requireRtcm(rtcmTexts);
  if (!Number.isInteger(index) || index < 0 || index > 4 || index === 3) {
    throw new RangeError('secondary-menu: label pair only for rows 0,1,2,4');
  }
  if (index === 4) return Object.freeze({ left: rtcmTexts[8], right: rtcmTexts[9] });
  return Object.freeze({ left: rtcmTexts[6], right: rtcmTexts[7] });
}

/**
 * Selected side per value (native selected text): volume selected-left
 * iff value!=0; BGM/SFX selected-left iff value==0; text selected-left
 * iff value==0 (기본).
 */
export function optionSelectedLeft(/** @type {any} */ index, /** @type {any} */ value) {
  if (!Number.isInteger(index) || index < 0 || index > 4 || index === 3) {
    throw new RangeError('secondary-menu: selected side only for rows 0,1,2,4');
  }
  if (index === 0) {
    return value !== 0;
  }
  if (index === 1 || index === 2) {
    if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: BGM/SFX must be 0/1');
    return value === 0;
  }
  if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: text mode must be 0/1');
  return value === 0;
}

/** Native display semantics: 0=OFF/nonzero=ON for row0; 0=ON/1=OFF for rows1-2. */
export function optionOnOffText(/** @type {any} */ index, /** @type {any} */ value, /** @type {any} */ rtcmTexts) {
  requireRtcm(rtcmTexts);
  if (index === 0) return value === 0 ? rtcmTexts[7] : rtcmTexts[6];
  if (index === 1 || index === 2) return value === 0 ? rtcmTexts[6] : rtcmTexts[7];
  throw new RangeError('secondary-menu: on/off text only for rows 0..2');
}

export function optionTextModeText(/** @type {any} */ value, /** @type {any} */ rtcmTexts) {
  requireRtcm(rtcmTexts);
  if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: text mode must be 0/1');
  return value === 0 ? rtcmTexts[8] : rtcmTexts[9];
}

/**
 * Options state. `before` is the _iOptBefSel snapshot taken on open;
 * Approved ROP1-B104 (S15-01, round 9) restores and saves it on the
 * cancel KEYS (CLR -16 / Escape) while OK and the Pack 1 cancel-icon
 * touch (0x4dc94 -> key -16 -> 0x5b31c) commit the edited `values`.
 * Packs 2-6 keep their pre-existing cancel-touch restore. `endings` is
 * the packed 3-byte bank, always preserved verbatim by save intents.
 */
export function createOptionsMenu(/** @type {any} */ {
  options, endings, phase = 'ingame', selectedRow = 0, revision = 0, owner = null,
  lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT,
} = {}) {
  requireOptions(options);
  requireEndings(endings);
  if (phase !== 'ingame' && phase !== 'nogame') throw new RangeError('secondary-menu: bad option phase');
  if (!Number.isInteger(selectedRow) || selectedRow < 0 || selectedRow > 4) throw new RangeError('secondary-menu: bad option row');
  const base = Object.freeze({
    kind: 'options-menu',
    values: Object.freeze([...options]),
    before: Object.freeze([...options]),
    endings: Object.freeze([...endings]),
    phase,
    selectedRow,
    lcdW,
    lcdH,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/**
 * Complete save snapshot intent: all five option values plus the three
 * packed ending bytes, preserved verbatim. The legacy SMS-consent byte
 * and padding of the 10-byte `ot` record stay with the existing profile
 * owner; this package constructs no second store.
 */
export function optionsSaveIntent(/** @type {any} */ options, /** @type {any} */ endings) {
  requireOptions(options);
  requireEndings(endings);
  return Object.freeze({
    type: 'options-save',
    options: Object.freeze([...options]),
    endings: Object.freeze([...endings]),
  });
}

/**
 * Host intents for one applied row value (existing audio/tick/text
 * owners implement; this model emits intents only). Native
 * `OptionMenu_SetValue`: row0 `SM_SetVolume(value*20)` + `SM_PlayMenu`;
 * row1 `SM_SetPlayBGM(value==0)` then `SM_PlayMenu(0)` (= EFF04, never a
 * music restart) on ON / `SM_StopSound` (BGM only) on OFF; row2
 * `SM_SetPlayEff` + `SM_PlayMenu(0)`; row3 default-FPS table; row4
 * basic/word reveal mode. Up/down navigation emits `options-preview-stop`
 * (= `SM_StopSound` -> BGM only, never EFF04/SFX) plus a save-only
 * `options-save` with no reapply. See
 * `.analysis/opencode/native-option-preview-stop-contract.md`.
 */
/** Option-apply intents for audio rows 0 (volume) and 1 (BGM). */
function optionApplyAudioIntents(/** @type {any} */ ctx) {
  const { index, value, out } = ctx;
  if (index === 0) {
    out.push(Object.freeze({ type: 'audio-volume', value: value * 20, row: 0 }));
    out.push(Object.freeze({ type: 'audio-preview-menu', row: 0 }));
  }
  if (index === 1) {
    if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: BGM must be 0/1');
    out.push(Object.freeze({ type: 'audio-bgm-enabled', on: value === 0, row: 1 }));
    out.push(value === 0
      ? Object.freeze({ type: 'audio-preview-menu', row: 1 })
      : Object.freeze({ type: 'audio-stop-bgm', row: 1 }));
  }
}

/** Option-apply intents for rows 2 (SFX), 3 (speed) and 4 (text mode). */
function optionApplyModeIntents(/** @type {any} */ ctx) {
  const { index, value, out } = ctx;
  if (index === 2) {
    if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: SFX must be 0/1');
    out.push(Object.freeze({ type: 'audio-sfx-enabled', on: value === 0, row: 2 }));
    out.push(Object.freeze({ type: 'audio-preview-menu', row: 2 }));
  }
  if (index === 3) {
    if (value < 0 || value > 4) throw new RangeError('secondary-menu: speed index 0..4 required');
    out.push(Object.freeze({ type: 'timer-default-fps', fps: OPTION_FPS[value], row: 3 }));
  }
  if (index === 4) {
    if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: text mode must be 0/1');
    out.push(Object.freeze({ type: 'text-mode', mode: value === 0 ? 'basic' : 'word', row: 4 }));
  }
}

export function optionApplyIntents(/** @type {any} */ index, /** @type {any} */ value, /** @type {any} */ endings) {
  if (!Number.isInteger(index) || index < 0 || index > 4) throw new RangeError('secondary-menu: bad option row');
  /** @type {any[]} */ const out = [];
  optionApplyAudioIntents({ index, value, out });
  optionApplyModeIntents({ index, value, out });
  if (endings !== undefined) {
    requireEndings(endings);
    // COMPATIBILITY shape only: `options:null` is NOT persistable.
    // Production persistence must consume `optionChangeIntents`,
    // `optionsSaveIntent`, or `options-commit` (full five values +
    // three ending bytes). Ordinary optionsKey/optionsTouch change and
    // commit paths already do; never persist this bare-endings intent.
    out.push(Object.freeze({ type: 'options-save', options: null, endings: Object.freeze([...endings]) }));
  }
  return Object.freeze(out);
}

/**
 * Full live + save intents for one applied row value: native audio /
 * timer / text effects plus the complete five-option save snapshot.
 * Left/right callers must use this (never a null-options save for
 * persistence).
 */
export function optionChangeIntents(/** @type {any} */ state, /** @type {any} */ index, /** @type {any} */ value) {
  if (!state || state.kind !== 'options-menu') throw new TypeError('secondary-menu: options-menu required');
  const values = [...state.values];
  values[index] = value;
  const live = /** @type {any} */ ([...optionApplyIntents(index, value, undefined)]);
  live.push(optionsSaveIntent(values, [...state.endings]));
  return Object.freeze(live);
}

function withOptionValue(/** @type {any} */ state, /** @type {any} */ index, /** @type {any} */ value) {
  const values = [...state.values];
  values[index] = value;
  return withRevision(Object.freeze({ ...state, values: Object.freeze(values) }), state.ownerRevision ?? 0);
}

function withRestoredOptions(/** @type {any} */ state) {
  let changed = false;
  for (let i = 0; i < 5; i++) {
    if (state.values[i] !== state.before[i]) {
      changed = true;
      break;
    }
  }
  if (!changed) return state;
  return withRevision(Object.freeze({ ...state, values: Object.freeze([...state.before]) }), state.ownerRevision ?? 0);
}

function optionsCommitEffect(/** @type {any} */ state, /** @type {any} */ reason) {
  const options = reason === 'cancel-commit' ? state.before : state.values;
  return Object.freeze({
    type: 'options-commit',
    reason,
    options: Object.freeze([...options]),
    endings: Object.freeze([...state.endings]),
    before: Object.freeze([...state.before]),
  });
}

/**
 * Native `OptionMenu_KeyPressed@0x5b160` saves after up/down,
 * left/right, OK and cancel. Up/down stops the preview sound and moves
 * selection (values untouched); the save snapshot is part of the same
 * navigate effect. Left/right changes go through `OptionMenu_SetValue`
 * immediately with the full live + save intents.
 */
/** Options up/down navigation (preview stop + save snapshot). */
function optionsNavigateKey(/** @type {any} */ ctx) {
  const { state, key } = ctx;
  const selectedRow = key === -1 || key === 2
    ? (state.selectedRow + 4) % 5
    : (state.selectedRow + 1) % 5;
  return {
    state: withRevision(Object.freeze({ ...state, selectedRow }), state.ownerRevision ?? 0),
    effect: Object.freeze({
      type: 'options-navigate',
      selectedRow,
      intents: Object.freeze([
        Object.freeze({ type: 'options-preview-stop' }),
        optionsSaveIntent([...state.values], [...state.endings]),
      ]),
    }),
  };
}

/** Options left/right value change (immediate apply + save snapshot). */
function optionsChangeKey(/** @type {any} */ ctx) {
  const { state, key } = ctx;
  const right = key === -4 || key === 6;
  const value = right
    ? optionStepRight(state.selectedRow, state.values[state.selectedRow])
    : optionStepLeft(state.selectedRow, state.values[state.selectedRow]);
  const next = withOptionValue(state, state.selectedRow, value);
  return {
    state: next,
    effect: Object.freeze({
      type: 'options-apply',
      row: state.selectedRow,
      value,
      intents: optionChangeIntents(state, state.selectedRow, value),
    }),
  };
}

export function optionsKey(/** @type {any} */ state, /** @type {any} */ key) {
  if (!state || state.kind !== 'options-menu') throw new TypeError('secondary-menu: options-menu required');
  if (key === -1 || key === 2 || key === -2 || key === 8) {
    return optionsNavigateKey({ state, key });
  }
  if (key === -3 || key === 4 || key === -4 || key === 6) {
    return optionsChangeKey({ state, key });
  }
  if (key === -5 || key === 5) {
    return { state, effect: optionsCommitEffect(state, 'ok-commit') };
  }
  if (key === -16) {
    // Approved ROP1-B104 (S15-01, round 9): the APK saves _iOptBefSel on open (0x5a7bc) without reading it so CLR (-16) commits _iOptionSel (0x5b31c); the port restores state.before on the cancel key and saves.
    return { state: withRestoredOptions(state), effect: optionsCommitEffect(state, 'cancel-commit') };
  }
  return { state, effect: null };
}

/**
 * Options touch: cancel first; different row selects ONLY (no value
 * change); selected-row touch cycles right (single step + apply).
 */
export function optionsTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'options-menu') throw new TypeError('secondary-menu: options-menu required');
  const lcdW = state.lcdW ?? LOGICAL_WIDTH;
  const lcdH = state.lcdH ?? LOGICAL_HEIGHT;
  // S24-V01: the Pack 1 APK has no OK touch control; the cancel icon is the
  // only touch exit (OptionMenu_checkTouchPoint 0x5a814 ->
  // MainFrame_checkPointCancel 0x4dc94 sends key -16 -> 0x5b31c
  // OptionMenu_SaveFile), so the touch commits the edited values exactly like
  // the OK key. Approved ROP1-B104 stays on the cancel keys only, and packs
  // 2-6 keep their pre-existing cancel-touch restore.
  if (isCancelTouch(x, y, lcdW, lcdH)) {
    if (context.packId === 1) return { state, effect: optionsCommitEffect(state, 'ok-commit') };
    return { state: withRestoredOptions(state), effect: optionsCommitEffect(state, 'cancel-commit') };
  }
  for (let row = 0; row < 5; row++) {
    if (pointInRect(x, y, optionRowZone(state.phase, row, lcdW, lcdH, context.packId ?? null))) {
      if (row !== state.selectedRow) {
        return {
          state: withRevision(Object.freeze({ ...state, selectedRow: row }), state.ownerRevision ?? 0),
          effect: null,
        };
      }
      const value = optionStepRight(row, state.values[row]);
      const next = withOptionValue(state, row, value);
      return {
        state: next,
        effect: Object.freeze({
          type: 'options-apply',
          row,
          value,
          intents: optionChangeIntents(state, row, value),
        }),
      };
    }
  }
  return { state, effect: null };
}

// ---------------------------------------------------------------------------
// 4. Help: eight topics, six-line source-span pages
// ---------------------------------------------------------------------------

export const HELP_WIDTH = 96;
export const HELP_MAX_LINES = 6;
export const HELP_LINE_HEIGHT = 15;

export function helpGeometryOf(/** @type {any} */ phase, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  if (phase === 'nogame') {
    const titleY = cy - 0x33;
    const titleX = cx;
    const scrollbarX = cx + 0x37;
    const bodyX = cx - 0x30;
    const bodyY = titleY + 0x1d;
    return Object.freeze({
      title: Object.freeze({ x: titleX, y: titleY }),
      body: Object.freeze({ x: bodyX, y: bodyY, w: 96 }),
      scrollbar: Object.freeze({ x: scrollbarX, y: bodyY, length: 72 }),
      scrollbarHit: Object.freeze({ x: scrollbarX, y: bodyY - 1, length: 72 }),
    });
  }
  const titleY = cy - 0x55;
  const titleX = 0x76;
  const scrollbarX = 0xb4;
  const scrollbarHitX = 0xb7;
  const bodyX = 0x46;
  const bodyY = titleY + 0x1d;
  return Object.freeze({
    title: Object.freeze({ x: titleX, y: titleY }),
    body: Object.freeze({ x: bodyX, y: bodyY, w: 96 }),
    scrollbar: Object.freeze({ x: scrollbarX, y: bodyY, length: 72 }),
    scrollbarHit: Object.freeze({ x: scrollbarHitX, y: bodyY - 1, length: 72 }),
  });
}

export const HELP_GEOMETRY = Object.freeze({
  ingame: helpGeometryOf('ingame', LOGICAL_WIDTH, LOGICAL_HEIGHT),
  nogame: helpGeometryOf('nogame', LOGICAL_WIDTH, LOGICAL_HEIGHT),
});

export function helpTitleBar(/** @type {any} */ titleX, /** @type {any} */ baseY) {
  if (!Number.isInteger(titleX) || !Number.isInteger(baseY)) throw new TypeError('secondary-menu: title bar needs integers');
  const barX = titleX - 36;
  const barY = baseY + 17;
  return Object.freeze({
    barX, barY,
    track: Object.freeze({ x: barX, y: barY - 1, w: 73, h: 5 }),
    segments: Object.freeze(Array.from({ length: 8 }, (/** @type {any} */ _, /** @type {any} */ i) => Object.freeze({ x: barX + 1 + 9 * i, y: barY - 1, w: 8, h: 5, topic: i }))),
    leftArrow: Object.freeze({ direction: 3, x: barX - 12, y: barY + 1 }),
    rightArrow: Object.freeze({ direction: 4, x: barX + 83, y: barY + 1 }),
    leftZone: Object.freeze({ x: barX - 16, y: barY - 10, w: 15, h: 15 }),
    rightZone: Object.freeze({ x: barX + 74, y: barY - 10, w: 15, h: 15 }),
  });
}

/**
 * Only topic 1 (`기본 조작`) routes to `HF_DrawTextIncludeImage`; all
 * other topics use ordinary `HF_DrawText3` (`HelpMenu_setText@0x499c8`
 * context). Inline `a..i` help-icon parsing applies to topic 1 only —
 * ordinary topics keep those ASCII letters as plain glyphs (topic 5's
 * `www.eamobile` / `.co.kr` / email text must never become icons).
 */
export const HELP_ICON_TOPIC = 1;

/** Default body ink per topic: RGB75, except the green panel (topic 6). */
export function helpDefaultColor(/** @type {any} */ topic) {
  if (!Number.isInteger(topic) || topic < 0 || topic > 7) throw new RangeError('secondary-menu: bad help topic');
  return topic === 6 ? '#f7f4ce' : '#4b4b4b';
}

const HELP_COLORS = Object.freeze({
  '&': '#ffffff',
  '|': '#e39c54',
  '{': '#ddc566',
  '}': '#d6b082',
  $: '#4b4b4b',
  '\\': '#0d00ce',
});

const HELP_ICON_LETTERS = 'abcdefghi';

/**
 * Tokenize one help body preserving every raw UTF-16 index and the
 * original CP949 byte offset/length of each source character
 * (corpus-verified: ASCII 1 byte, all other corpus characters 2 bytes;
 * reproduces all 16 `t/RTH_TOUCH` entry spans exactly).
 */
export function tokenizeHelpBody(/** @type {any} */ bodyText, /** @type {any} */ iconsEnabled = false) {
  if (typeof bodyText !== 'string') throw new TypeError('secondary-menu: help body must be a string');
  const tokens = [];
  let i = 0;
  let byte = 0;
  for (const ch of bodyText) {
    const byteLength = cp949ByteLengthOf(ch);
    if (ch === ';') tokens.push({ type: 'newline', char: ch, rawIndex: i, byteOffset: byte, byteLength });
    else if (ch === '&' || ch === '|' || ch === '{' || ch === '}' || ch === '$' || ch === '\\') {
      tokens.push({ type: 'color', color: HELP_COLORS[ch], char: ch, rawIndex: i, byteOffset: byte, byteLength });
    } else if (iconsEnabled && HELP_ICON_LETTERS.includes(ch)) {
      tokens.push({ type: 'icon', iconIndex: HELP_ICON_LETTERS.indexOf(ch), letter: ch, rawIndex: i, byteOffset: byte, byteLength });
    } else {
      const cp = /** @type {any} */ (ch.codePointAt(0));
      tokens.push({ type: 'glyph', char: ch, rawIndex: i, byteOffset: byte, byteLength, ascii: cp >= 32 && cp <= 126 });
    }
    i += ch.length;
    byte += byteLength;
  }
  return Object.freeze(tokens.map((/** @type {any} */ t) => Object.freeze(t)));
}

function helpPrintableAdvance(/** @type {any} */ token) {
  // Native `HF_GetByteLenPrintable`: icons count as ordinary ASCII.
  if (token.type === 'icon') return 7;
  return token.ascii ? 7 : 11;
}

function helpDrawAdvance(/** @type {any} */ token, /** @type {any} */ iconDrawWidth) {
  if (token.type === 'icon') return iconDrawWidth;
  return token.ascii ? 7 : 11;
}

function helpExtent(/** @type {any} */ token) {
  // Native inclusive wrap rule: ASCII/icons pen+6, Korean pen+10.
  if (token.type === 'icon') return 6;
  return token.ascii ? 6 : 10;
}

/**
 * Native printable line walk (`HF_GetLineCount` / `HF_GetByteLenPrintable`
 * domain): explicit `;` forces a line, wraps use the inclusive occupied
 * extent, colors are zero-width. Returns frozen line token ranges
 * `[{ start, end }]` over the token array.
 *
 * Span rule (original-byte oracle, `HF_GetByteLenPrintable@0x4732c`):
 * after an explicit newline, following spaces attach to the PREVIOUS
 * span (consumed before the cut); after an implicit wrap, the unlaid
 * leading space attaches to the NEXT span (topic4 page2 is [99,112):
 * byte99 is that space). The draw pass (`reflowHelpPage`) still skips
 * leading spaces, so visible layout is unchanged — only span metadata
 * keeps the byte. Line ranges stay contiguous: each page span is
 * `[first.startByte, last.endByte)`.
 */
/** Commit one printable line span into the walk state. */
function commitHelpPrintableLine(/** @type {any} */ state, /** @type {any} */ end) {
  if (end > state.start) state.lines.push(Object.freeze({ start: state.start, end }));
  state.start = end;
  state.pen = 0;
  state.hasDrawable = false;
}

/** Advance `state.t` past following glyph spaces (span-attach rule inputs). */
function skipHelpPrintableSpaces(/** @type {any} */ ctx) {
  const { tokens, state, bound } = ctx;
  while (state.t < bound && tokens[state.t].type === 'glyph' && tokens[state.t].char === ' ') state.t += 1;
}

/** One step of the printable line walk over the mutable walk state. */
function helpPrintableStep(/** @type {any} */ ctx) {
  const { tokens, width, state } = ctx;
  const tok = tokens[state.t];
  if (tok.type === 'color') { state.t += 1; return; }
  if (tok.type === 'newline') {
    state.t += 1;
    skipHelpPrintableSpaces({ tokens, state, bound: tokens.length });
    commitHelpPrintableLine(state, state.t);
    return;
  }
  if (!state.hasDrawable && tok.type === 'glyph' && tok.char === ' ') { state.t += 1; return; }
  if (state.pen + helpExtent(tok) > width && state.hasDrawable) {
    commitHelpPrintableLine(state, state.t);
    skipHelpPrintableSpaces({ tokens, state, bound: tokens.length });
    return;
  }
  state.pen += helpPrintableAdvance(tok);
  state.hasDrawable = true;
  state.t += 1;
}

export function helpPrintableLines(/** @type {any} */ tokens, /** @type {any} */ width = HELP_WIDTH) {
  if (!Array.isArray(tokens)) throw new TypeError('secondary-menu: help tokens required');
  if (!Number.isInteger(width) || width < 1) throw new RangeError('secondary-menu: bad help width');
  const state = /** @type {any} */ ({ lines: [], start: 0, pen: 0, hasDrawable: false, t: 0 });
  while (state.t < tokens.length) {
    helpPrintableStep({ tokens, width, state });
  }
  commitHelpPrintableLine(state, state.t);
  return Object.freeze(state.lines);
}

/**
 * Reflow one printable page token range at page-local y0
 * (`HelpMenu_Render` draws the selected raw byte span afresh; implicit
 * printable wraps never leak fabricated breaks into the draw domain).
 * Returns frozen lines of drawable items with page-local y
 * (0, 15, ...), logical + pixel pens, and per-item ink (entry default
 * plus inline controls). Icon items (topic 1 only) use the real image
 * width with the native -3 pixel offset.
 */
/** Commit one reflowed line into the walk state. */
function commitReflowLine(/** @type {any} */ state) {
  state.lines.push(Object.freeze({ items: Object.freeze(state.items), width: state.L }));
  state.items = [];
  state.L = 0;
  state.P = 0;
}

/** Append one icon/glyph draw item and advance the logical/pixel pens. */
function reflowPushItem(/** @type {any} */ ctx) {
  const { state, tok, drawAdv } = ctx;
  if (tok.type === 'icon') {
    const drawX = state.P - 3;
    state.items.push(Object.freeze({
      kind: 'icon', iconIndex: tok.iconIndex, letter: tok.letter,
      x: state.L, drawX, advance: drawAdv, y: 0, color: state.color, rawIndex: tok.rawIndex, byteOffset: tok.byteOffset,
    }));
    state.L += drawAdv;
    state.P = drawX + drawAdv;
  } else {
    state.items.push(Object.freeze({
      kind: 'glyph', char: tok.char, x: state.L, drawX: state.P, advance: drawAdv,
      y: 0, color: state.color, rawIndex: tok.rawIndex, byteOffset: tok.byteOffset,
    }));
    state.L += drawAdv;
    state.P += drawAdv;
  }
}

/** One step of the reflow walk over the mutable walk state. */
function reflowHelpStep(/** @type {any} */ ctx) {
  const { tokens, end, width, iconDrawWidth, state } = ctx;
  const tok = tokens[state.t];
  if (tok.type === 'color') { state.color = tok.color; state.t += 1; return; }
  if (tok.type === 'newline') {
    commitReflowLine(state);
    state.t += 1;
    while (state.t < end && tokens[state.t].type === 'glyph' && tokens[state.t].char === ' ') state.t += 1;
    return;
  }
  if (tok.type === 'glyph' && tok.char === ' ' && state.items.length === 0) { state.t += 1; return; }
  const drawAdv = helpDrawAdvance(tok, iconDrawWidth);
  if (state.L + helpExtent(tok) > width && state.items.length > 0) {
    commitReflowLine(state);
    if (tok.type === 'glyph' && tok.char === ' ') { state.t += 1; return; }
  }
  reflowPushItem({ state, tok, drawAdv });
  state.t += 1;
}

export function reflowHelpPage(/** @type {any} */ tokens, /** @type {any} */ start, /** @type {any} */ end, /** @type {any} */ { defaultColor = '#4b4b4b', width = HELP_WIDTH, iconDrawWidth = 11 } = {}) {
  if (!Array.isArray(tokens)) throw new TypeError('secondary-menu: help tokens required');
  let color = defaultColor;
  for (let k = 0; k < start; k++) {
    if (tokens[k].type === 'color') color = tokens[k].color;
  }
  const state = /** @type {any} */ ({ color, lines: [], items: [], L: 0, P: 0, t: start });
  while (state.t < end) {
    reflowHelpStep({ tokens, end, width, iconDrawWidth, state });
  }
  if (state.items.length > 0) commitReflowLine(state);
  const lines = state.lines;
  if (lines.length === 0) lines.push(Object.freeze({ items: Object.freeze([]), width: 0 }));
  return Object.freeze(lines.map((/** @type {any} */ line, /** @type {any} */ li) => Object.freeze({
    items: Object.freeze(line.items.map((/** @type {any} */ it) => Object.freeze({ ...it, y: li * HELP_LINE_HEIGHT }))),
    width: line.width,
    lineIndex: li,
  })));
}

/**
 * Paginate one help body exactly like native `HelpMenu_setText`:
 * `HF_GetLineCount`, page count `floor((lineCount-1)/6)+1`, and each
 * page's raw CP949 span derived by repeated
 * `HF_GetByteLenPrintable(width96, maxLines6)`. Every page is reflowed
 * at y0. Returns frozen pages
 * `[{ pageIndex, lines, span: { startByte, byteLength, startRaw, endRaw } }]`.
 */
export function paginateHelpBody(/** @type {any} */ bodyText, /** @type {any} */ { iconsEnabled = false, width = HELP_WIDTH, defaultColor = '#4b4b4b', iconDrawWidth = 11 } = {}) {
  const tokens = tokenizeHelpBody(bodyText, iconsEnabled);
  const lineRanges = helpPrintableLines(tokens, width);
  const count = Math.max(1, Math.floor((lineRanges.length - 1) / HELP_MAX_LINES) + 1);
  const pages = [];
  for (let p = 0; p < count; p++) {
    const chunk = lineRanges.slice(p * HELP_MAX_LINES, p * HELP_MAX_LINES + HELP_MAX_LINES);
    const start = chunk[0].start;
    const end = chunk[chunk.length - 1].end;
    const firstToken = tokens[start];
    const lastToken = tokens[end - 1];
    const lines = reflowHelpPage(tokens, start, end, { defaultColor, width, iconDrawWidth });
    pages.push(Object.freeze({
      pageIndex: p,
      lines,
      span: Object.freeze({
        startByte: firstToken.byteOffset,
        byteLength: (lastToken.byteOffset + lastToken.byteLength) - firstToken.byteOffset,
        startRaw: firstToken.rawIndex,
        endRaw: lastToken.rawIndex + (lastToken.char ?? lastToken.letter).length,
      }),
    }));
  }
  return Object.freeze(pages);
}

/**
 * Flat laid-out lines for a body (page-local y, each line carrying its
 * pageIndex). Prefer `paginateHelpBody` for span metadata.
 */
export function layoutHelpBody(/** @type {any} */ bodyText, /** @type {any} */ { iconsEnabled = false, width = HELP_WIDTH, defaultColor = '#4b4b4b' } = {}) {
  if (typeof bodyText !== 'string') throw new TypeError('secondary-menu: help body must be a string');
  const pages = paginateHelpBody(bodyText, { iconsEnabled, width, defaultColor });
  const flat = [];
  for (const page of pages) {
    for (const line of page.lines) flat.push(Object.freeze({ ...line, pageIndex: page.pageIndex }));
  }
  return Object.freeze(flat);
}

/** Page count: floor((lineCount-1)/6)+1 over the native line count. */
export function helpPageCount(/** @type {any} */ bodyText, /** @type {any} */ optsOrLayoutFn = null) {
  if (typeof optsOrLayoutFn === 'function') {
    const lines = optsOrLayoutFn(bodyText);
    const n = lines.length;
    if (n < 1) return 1;
    return Math.floor((n - 1) / HELP_MAX_LINES) + 1;
  }
  const opts = optsOrLayoutFn ?? {};
  return paginateHelpBody(bodyText, opts).length;
}

/** Six-line page slice (0-based pageIndex) reflowed at y0. */
export function helpPageLines(/** @type {any} */ bodyText, /** @type {any} */ pageIndex, /** @type {any} */ optsOrLayoutFn = null) {
  if (typeof optsOrLayoutFn === 'function') {
    const lines = optsOrLayoutFn(bodyText);
    const count = helpPageCount(bodyText, () => lines);
    if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= count) {
      throw new RangeError('secondary-menu: bad help page');
    }
    return Object.freeze(lines.slice(pageIndex * HELP_MAX_LINES, pageIndex * HELP_MAX_LINES + HELP_MAX_LINES));
  }
  const opts = optsOrLayoutFn ?? {};
  const pages = paginateHelpBody(bodyText, opts);
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pages.length) {
    throw new RangeError('secondary-menu: bad help page');
  }
  return pages[pageIndex].lines;
}

function helpOptsForTopic(/** @type {any} */ topic) {
  return { iconsEnabled: topic === HELP_ICON_TOPIC, defaultColor: helpDefaultColor(topic) };
}

// Approved ROP1-B287 (S08-01): the APK leaves HelpMenu_setText's talk state armed after Help closes; the port does not
export function createHelpMenu(/** @type {any} */ {
  topic = 0, page = 1, phase = 'ingame', revision = 0, owner = null, renderCached = false,
} = {}) {
  if (!Number.isInteger(topic) || topic < 0 || topic > 7) throw new RangeError('secondary-menu: bad help topic');
  if (phase !== 'ingame' && phase !== 'nogame') throw new RangeError('secondary-menu: bad help phase');
  const bodyText = getHelpBody(topic);
  const count = paginateHelpBody(bodyText, helpOptsForTopic(topic)).length;
  if (!Number.isInteger(page) || page < 1 || page > count) throw new RangeError('secondary-menu: bad help page');
  const base = Object.freeze({
    kind: 'help-menu',
    topic,
    page,
    pageCount: count,
    phase,
    title: getHelpTitle(topic),
    bodyText,
    ...(renderCached ? { renderCached: true, cachedTopic: topic } : {}),
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/** Cached Help changes topic now and resolves its text/page state in Render. */
export function helpSetTopic(/** @type {any} */ state, /** @type {any} */ topic) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  if (!Number.isInteger(topic) || topic < 0 || topic > 7) throw new RangeError('secondary-menu: bad help topic');
  if (state.renderCached === true) {
    if (state.topic === topic) return state;
    return withRevision(Object.freeze({ ...state, topic }), state.ownerRevision ?? 0);
  }
  const bodyText = getHelpBody(topic);
  return withRevision(Object.freeze({
    ...state, topic, page: 1, pageCount: paginateHelpBody(bodyText, helpOptsForTopic(topic)).length,
    title: getHelpTitle(topic), bodyText,
  }), state.ownerRevision ?? 0);
}

/**
 * Resolve Help_setText after Render's touch handling. A topic roundtrip
 * within one Render preserves the page because the cached topic matches.
 */
export function helpRenderCached(/** @type {any} */ state) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  if (state.renderCached !== true || state.cachedTopic === state.topic) return state;
  const bodyText = getHelpBody(state.topic);
  return withRevision(Object.freeze({
    ...state, cachedTopic: state.topic, page: 1,
    pageCount: paginateHelpBody(bodyText, helpOptsForTopic(state.topic)).length,
    title: getHelpTitle(state.topic), bodyText,
  }), state.ownerRevision ?? 0);
}

/**
 * Help keys: left/right/4/6 cycle topic (cached mode resets on Render); up/2 wraps
 * 1->last else -1; down/8 wraps last->1 else +1; OK/5 or cancel closes
 * (in-game back is QuitMenu, title back is main — host maps `close`).
 */
/** Help left/right topic cycle. */
function helpTopicKey(/** @type {any} */ ctx) {
  const { state, key } = ctx;
  const delta = (key === -3 || key === 4) ? -1 : 1;
  return { state: helpSetTopic(state, (state.topic + delta + 8) % 8), effect: null };
}

/** Help up/down page step with wrap. */
function helpPageKey(/** @type {any} */ ctx) {
  const { state, key } = ctx;
  const page = (key === -1 || key === 2)
    ? (state.page <= 1 ? state.pageCount : state.page - 1)
    : (state.page >= state.pageCount ? 1 : state.page + 1);
  return { state: withRevision(Object.freeze({ ...state, page }), state.ownerRevision ?? 0), effect: null };
}

export function helpKey(/** @type {any} */ state, /** @type {any} */ key) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  if (key === -3 || key === 4 || key === -4 || key === 6) {
    return helpTopicKey({ state, key });
  }
  if (key === -1 || key === 2 || key === -2 || key === 8) {
    return helpPageKey({ state, key });
  }
  if (key === -5 || key === 5 || key === -16) {
    return { state, effect: Object.freeze({ type: 'close', reason: state.phase === 'ingame' ? 'quit-menu' : 'title-main' }) };
  }
  return { state, effect: null };
}

/**
 * Help touch: cancel first; topic-arrow zones send left/right;
 * scrollbar halves send one up/down page. No wheel/drag.
 */
export function helpTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  const lcdW = context?.lcdW ?? context?.w ?? LOGICAL_WIDTH;
  const lcdH = context?.lcdH ?? context?.h ?? LOGICAL_HEIGHT;
  if (isCancelTouch(x, y, lcdW, lcdH)) {
    return { state, effect: Object.freeze({ type: 'close', reason: state.phase === 'ingame' ? 'quit-menu' : 'title-main' }) };
  }
  const geo = helpGeometryOf(state.phase, lcdW, lcdH);
  const bar = helpTitleBar(geo.title.x, geo.title.y);
  if (pointInRect(x, y, bar.leftZone)) return { state: helpSetTopic(state, (state.topic + 7) % 8), effect: null };
  if (pointInRect(x, y, bar.rightZone)) return { state: helpSetTopic(state, (state.topic + 1) % 8), effect: null };
  if (state.pageCount > 1) {
    // Approved ROP1-B210 (S05-T03): the drawn bar sits one pixel below the
    // native hit origin; pass it so the lower half covers the painted arrow.
    const half = scrollBarHit(geo.scrollbarHit.x, geo.scrollbarHit.y, geo.scrollbarHit.length, x, y,
      context?.packId === 1 ? geo.scrollbar.y : null);
    if (half === 'up') return helpKey(state, -1);
    if (half === 'down') return helpKey(state, -2);
  }
  return { state, effect: null };
}

/** True only for the green product panel (topic 6). */
export function isHelpGreenTopic(/** @type {any} */ topic) {
  return topic === 6;
}

// ---------------------------------------------------------------------------
// 5. QuitMenu: the fifth notebook tab's four native rows
// ---------------------------------------------------------------------------
//
// RTGM0 게임복귀 / RTGM1 저장하기 / RTGM2 도움말 / RTGM3 게임종료 at
// x67, y120+20i; the selected row carries the p/RMGM[3] underline at
// (67, rowY+10) anchor 9; touch zones are 50x18 at the same pitch.
// Row effects are host-executed: 0 returns to the game (ordinary
// close, timer/playtime resume), 1 saves + RTGM29/30 acknowledgment,
// 2 opens help (which returns to QuitMenu selection 0), 3 leaves for
// the title without an implicit save. Cancel returns to the notebook
// overview with the timer still paused (QuitMenu_KeyPressed 0x5bc00 ->
// GMenuFrame_isBackGameMenuTab 0x3afbc -> GMenuFrame_SetElementFunc
// 0x3af28); only row 0 confirm (QuitMenu_Select(0) 0x5b9c8 ->
// GMenuFrame_Finalize 0x3b140) returns to the game.

export const QUIT_ROW_COUNT = 4;
export function quitRowOriginOf(/** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return Object.freeze({ x: 67, y: (lcdH >> 1) - 80 });
}
export const QUIT_ROW_ORIGIN = quitRowOriginOf(LOGICAL_HEIGHT);
export const QUIT_ROW_PITCH = 20;
export const QUIT_ROW_ZONE = Object.freeze({ w: 50, h: 18 });
export const QUIT_TEXT_IDS = Object.freeze([0, 1, 2, 3]);
export const QUIT_UNDERLINE = Object.freeze({ child: 3, dx: 0, dy: 10, anchor: 9 });

/** Row origin for quit row i (0..3). */
export function quitRowOrigin(/** @type {any} */ i, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (!Number.isInteger(i) || i < 0 || i >= QUIT_ROW_COUNT) throw new RangeError('secondary-menu: bad quit row');
  const origin = quitRowOriginOf(lcdH);
  return Object.freeze({ x: origin.x, y: origin.y + QUIT_ROW_PITCH * i });
}

/** Touch zone for quit row i. */
export function quitRowZone(/** @type {any} */ i, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  const o = quitRowOrigin(i, lcdH);
  return Object.freeze({ x: o.x, y: o.y, w: QUIT_ROW_ZONE.w, h: QUIT_ROW_ZONE.h });
}

/**
 * QuitMenu leaf state. `selectedIndex` is the row; the page never
 * scrolls. Frozen.
 */
export function createQuitMenu(/** @type {any} */ { selectedIndex = 0, revision = 0, owner = null } = {}) {
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= QUIT_ROW_COUNT) {
    throw new RangeError('secondary-menu: bad quit selection');
  }
  if (!Number.isInteger(revision)) throw new TypeError('secondary-menu: revision must be an integer');
  const base = Object.freeze({
    kind: 'quit-menu',
    selectedIndex,
    rows: Object.freeze(QUIT_TEXT_IDS.map((/** @type {any} */ textId, /** @type {any} */ index) => Object.freeze({
      index, textId, origin: quitRowOrigin(index), zone: quitRowZone(index),
    }))),
    ownerId: owner?.id ?? null,
    ownerRevision: owner ? (owner.revision ?? revision) : revision,
  });
  return base;
}

function quitAction(/** @type {any} */ index) {
  return Object.freeze({ type: 'quit-action', index });
}

/**
 * QuitMenu keys: up/down wrap the four rows, OK runs the selected
 * row's host action, cancel returns to the notebook overview with the
 * timer still paused (QuitMenu_KeyPressed 0x5bc00 ->
 * GMenuFrame_isBackGameMenuTab 0x3afbc re-installs the overview owner;
 * only QuitMenu_Select(0) 0x5b9c8 calls GMenuFrame_Finalize 0x3b140).
 */
export function quitKey(/** @type {any} */ state, /** @type {any} */ key) {
  if (!state || state.kind !== 'quit-menu') throw new TypeError('secondary-menu: quit-menu required');
  if (key === -1 || key === 2) {
    const selectedIndex = (state.selectedIndex + QUIT_ROW_COUNT - 1) % QUIT_ROW_COUNT;
    return { state: withRevision(Object.freeze({ ...state, selectedIndex }), state.ownerRevision ?? 0), effect: null };
  }
  if (key === -2 || key === 8) {
    const selectedIndex = (state.selectedIndex + 1) % QUIT_ROW_COUNT;
    return { state: withRevision(Object.freeze({ ...state, selectedIndex }), state.ownerRevision ?? 0), effect: null };
  }
  if (key === -5 || key === 5) return { state, effect: quitAction(state.selectedIndex) };
  if (key === -16) return { state, effect: Object.freeze({ type: 'close', reason: 'notebook-overview' }) };
  return { state, effect: null };
}

/**
 * QuitMenu touch: cancel first (notebook overview, timer still paused);
 * different row selects ONLY; selected-row touch runs the row action.
 * (QuitMenu_checkTouchPoint 0x5ba68 -> MainFrame_checkPointCancel
 * dispatches -16 to the same QuitMenu_KeyPressed 0x5bc00 cancel path.)
 */
export function quitTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'quit-menu') throw new TypeError('secondary-menu: quit-menu required');
  const lcdW = context?.lcdW ?? context?.w ?? LOGICAL_WIDTH;
  const lcdH = context?.lcdH ?? context?.h ?? LOGICAL_HEIGHT;
  if (isCancelTouch(x, y, lcdW, lcdH)) return { state, effect: Object.freeze({ type: 'close', reason: 'notebook-overview' }) };
  for (let i = 0; i < QUIT_ROW_COUNT; i++) {
    if (pointInRect(x, y, quitRowZone(i, lcdH))) {
      if (i !== state.selectedIndex) {
        return { state: withRevision(Object.freeze({ ...state, selectedIndex: i }), state.ownerRevision ?? 0), effect: null };
      }
      return { state, effect: quitAction(i) };
    }
  }
  return { state, effect: null };
}

// ---------------------------------------------------------------------------
// Host adapter: immutable snapshot in, explicit actions out
// ---------------------------------------------------------------------------

/**
 * Build a frozen immutable source snapshot for one menu opening.
 * The model copies every array so later VM mutation cannot move a menu.
 */
export function createSourceSnapshot(/** @type {any} */ { charStates, keywordStates, options, endings, catalogs, rtcmTexts, revision = 0, owner = null }) {
  requireCharStates(charStates);
  requireKeywordStates(keywordStates);
  requireOptions(options ?? [...OPTION_DEFAULTS]);
  requireEndings(endings ?? [0, 0, 0]);
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  requireRtcm(rtcmTexts);
  if (!Number.isInteger(revision)) throw new TypeError('secondary-menu: revision must be an integer');
  const base = Object.freeze({
    charStates: Object.freeze([...charStates]),
    keywordStates: Object.freeze([...keywordStates]),
    options: Object.freeze([...(options ?? [...OPTION_DEFAULTS])]),
    endings: Object.freeze([...(endings ?? [0, 0, 0])]),
    catalogs,
    rtcmTexts: Object.freeze([...rtcmTexts]),
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

// ---------------------------------------------------------------------------
// Accessible native-positioned control mounting (injected document only)
// ---------------------------------------------------------------------------
//
// The canvas owns the visible native artwork; mounts are transparent
// hit-only controls positioned at the exact native zones inside a
// 240x400 relative layer. Buttons carry accessible names but render no
// visible text, so no browser-font duplicate ever covers native art.
// Focused native Enter/Space activates once via the click event.
//
// Owner + detach guards: every mount takes an optional owner token
// (see createMenuOwner). Callbacks fire only while the mount is live
// AND the owner (when given) is live; each mount returns `{ unmount }`
// which detaches listeners and clears the container. The outer
// notebook owner keeps tab switching, back routing, and key
// exclusivity; mounts emit intents only for their own native zones.

export function clearEl(/** @type {any} */ el) {
  if (!el) throw new TypeError('secondary-menu: element required');
  if (typeof el.replaceChildren === 'function') { el.replaceChildren(); return; }
  while (el.firstChild) el.removeChild(el.firstChild);
}

function stylePositioned(/** @type {any} */ el, /** @type {any} */ rect) {
  // Shared logical 240x400 projection (percentage placement): exact
  // native extents/gaps preserved while tracking the displayed canvas.
  applyLogicalRect(el, rect);
  return el;
}

function styleHitOnly(/** @type {any} */ el) {
  if (el && el.style && typeof el.style === 'object') {
    el.style.background = 'transparent';
    el.style.border = '0';
    el.style.padding = '0';
    el.style.color = 'transparent';
    el.style.fontSize = '0';
    el.style.lineHeight = '0';
    el.style.overflow = 'hidden';
  }
  // Visually-hidden but screen-reader readable label content.
  if (el && typeof el.setAttribute === 'function') {
    el.setAttribute('aria-hidden', 'false');
  }
  return el;
}

function styleLayer(/** @type {any} */ el) {
  // Fill the stretched secondary layer (100%) so all leaf controls
  // track resize/fullscreen/mobile via the shared projection.
  styleLogicalStage(el);
  return el;
}

function styleSrOnly(/** @type {any} */ el) {
  if (el && el.style && typeof el.style === 'object') {
    el.style.position = 'absolute';
    el.style.width = '1px';
    el.style.height = '1px';
    el.style.overflow = 'hidden';
    el.style.color = 'transparent';
    el.style.background = 'transparent';
  }
  return el;
}

/**
 * Begin a guarded mount session. Returns `{ live, guard, track, done }`:
 * `guard(fn)` wraps a callback so it fires only while mounted and the
 * owner (when given) is live; `track(el, type, fn)` registers a
 * listener for later removal; `done(wrap)` appends and returns the
 * `{ unmount }` handle.
 */
function beginMount(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ owner) {
  if (!doc) throw new TypeError('secondary-menu: doc required');
  if (owner !== null && owner !== undefined && typeof owner.isLive !== 'function') {
    throw new TypeError('secondary-menu: owner token required');
  }
  clearEl(el);
  const session = /** @type {any} */ ({ live: true, tracked: [] });
  const guard = (/** @type {any} */ fn) => (/** @type {any} */ ...args) => {
    if (!session.live) return;
    if (owner && !owner.isLive()) return;
    if (typeof fn === 'function') fn(...args);
  };
  const track = (/** @type {any} */ target, /** @type {any} */ type, /** @type {any} */ fn) => {
    const wrapped = guard(fn);
    if (typeof target.addEventListener === 'function') target.addEventListener(type, wrapped);
    session.tracked.push({ target, type, wrapped });
    return wrapped;
  };
  const done = (/** @type {any} */ wrap) => {
    el.append(wrap);
    return {
      unmount() {
        session.live = false;
        for (const { target, type, wrapped } of session.tracked) {
          if (target && typeof target.removeEventListener === 'function') {
            try { target.removeEventListener(type, wrapped); } catch { /* expected: stub DOM listeners are best-effort */ }
          }
        }
        session.tracked.length = 0;
        clearEl(el);
      },
    };
  };
  return { guard, track, done };
}

function hitButton(/** @type {any} */ doc, /** @type {any} */ track, /** @type {any} */ { rect, label, action, attrs = {}, onFire, press = null }) {
  const b = doc.createElement('button');
  if (typeof b.textContent !== 'undefined') b.textContent = '';
  b.setAttribute('type', 'button');
  b.setAttribute('data-action', action);
  b.setAttribute('aria-label', label);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    b.setAttribute(k, String(v));
  }
  stylePositioned(b, rect);
  styleHitOnly(b);
  if (press) track(b, 'pointerdown', press.down);
  track(b, 'click', (/** @type {any} */ event) => {
    if (press?.swallowClick(event)) return;
    onFire?.(event);
  });
  return b;
}

function srStatus(/** @type {any} */ doc, /** @type {any} */ text) {
  const p = doc.createElement('p');
  p.textContent = text;
  if (typeof p.setAttribute === 'function') p.setAttribute('role', 'status');
  styleSrOnly(p);
  return p;
}
// S08-02: pack-1 accessible names use the drawn Korean text (OptionMenu_Render 0x5af0c, HelpMenu_Render 0x49d1c, QuitMenu_Render 0x5bbe0); packs 2-6 keep the prior English developer labels.
const OPTION_ACCESSIBLE_LABELS = Object.freeze(['사운드', '배경음', '효과음', '속도', '텍스트']);
function optionAccessibleLabel(/** @type {any} */ row, /** @type {any} */ value) {
  if (!Number.isInteger(row) || row < 0 || row > 4) throw new RangeError('secondary-menu: bad option row');
  if (row === 0) return `사운드 ${value === 0 ? 'OFF' : 'ON'}`;
  if (row === 1 || row === 2) return `${OPTION_ACCESSIBLE_LABELS[row]} ${value === 0 ? 'ON' : 'OFF'}`;
  // S08-02 review: drawn speed step (OptionMenu_drawBg 0x5ae98 ldrb ip,[r3,#3]; 0x5aea0 add ip,ip,#1 -> value+1; OptionMenu_drawStep 0x5ab28 paints 1..5 filled bars) — never the internal OPTION_FPS table at 0x77f08 (MyTimer_setDefaultFPS 0x56720).
  if (row === 3) {
    if (!Number.isInteger(value) || value < 0 || value > 4) throw new RangeError('secondary-menu: speed index 0..4 required');
    return `속도 ${value + 1}`;
  }
  return `텍스트 ${value === 0 ? '기본' : '단어'}`;
}
// Approved ROP1-B381 (S08-02): the APK draws RTGM 0 '게임복귀' / 3 '게임종료' verbatim (QuitMenu_drawBg 0x5bb48..0x5bb6c); pack 1 serves the spaced '게임 복귀' / '게임 종료' via getUiText and here in the fallback.
const QUIT_ACCESSIBLE_FALLBACK = Object.freeze(['게임 복귀', '저장하기', '도움말', '게임 종료']);
const QUIT_ACCESSIBLE_FALLBACK_NATIVE = Object.freeze(['게임복귀', '저장하기', '도움말', '게임종료']);
const KEYWORD_CATEGORY_HINTS = Object.freeze(['탈출을 위한 힌트', '범인 추리의 단서', '기능 및 시스템 정보']);

/** Scrollbar half-hit rectangles for `scrollBarHit(x, y, length, ...)`.
 * Approved ROP1-B210 (S05-T03): the lower half also covers the drawn down
 * arrow down to drawY+length+17 (drawScrollBar 0x3aab8 / drawArrow 0x3aa30).
 */
export function scrollBarHalfRects(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ length, /** @type {any} */ drawY = null) {
  const half = Math.trunc(length / 2);
  // Approved ROP1-B210 (S05-T03): drawY non-null = the Pack-1 drawn-arrow union.
  const bottom = drawY === null ? y + half + (half + 10) : Math.max(y + half + (half + 10), drawY + length + 18);
  return Object.freeze({
    up: Object.freeze({ x: x - 10, y: y - 10, w: 35, h: half + 10 }),
    down: Object.freeze({ x: x - 10, y: y + half, w: 35, h: bottom - (y + half) }),
  });
}

/**
 * Character list layer: row buttons at the native 92x11 zones
 * (select-then-confirm), character scrollbar halves when pageCount > 1
 * (Approved ROP1-B105), and the common cancel zone.
 */
/** Mount the visible character rows for mountCharacterList. */
function mountCharacterRows(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, packId } = ctx;
  for (const entry of characterVisibleRows(state, packId)) {
    wrap.append(hitButton(doc, track, {
      press,
      rect: entry.zone,
      // S08-02: pack 1 names the row with the drawn character name; packs 2-6 keep the English developer label.
      label: packId === 1 ? entry.name : `character row ${entry.row} ${entry.name}`,
      action: entry.selected ? 'char-confirm' : 'char-select',
      attrs: { 'data-row': entry.row, 'data-list-index': entry.listIndex },
      onFire: () => actions.onTouch?.(entry.zone.x + 1, entry.zone.y + 1),
    }));
  }
}

/** Mount the character-list scrollbar halves when there is more than one page. */
function mountCharacterScrollBar(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, packId } = ctx;
  // Approved ROP1-B105 (S12-V01, round 9): the APK dispatches CharMenu scrollbar touch halves even when pageCount <= 1; the port mounts them only when pageCount > 1.
  if ((state.pageCount ?? characterPageCount(state.rows)) <= 1) return;
  const halves = scrollBarHalfRects(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y, CHAR_SCROLLBAR.length,
    packId === 1 ? CHAR_SCROLLBAR.y : null);
  // MainFrame_checkScrollBar 0x4de90 checks the upper half first; Approved
  // ROP1-B136 (S08-01) makes the shared y161 edge belong to the lower half.
  wrap.append(hitButton(doc, track, {
    press, rect: halves.up, label: packId === 1 ? '이전 항목' : 'character list scroll up', action: 'char-scroll-up',
    onFire: () => actions.onTouch?.(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y - 7),
  }));
  wrap.append(hitButton(doc, track, {
    press, rect: halves.down, label: packId === 1 ? '다음 항목' : 'character list scroll down', action: 'char-scroll-down',
    onFire: () => actions.onTouch?.(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y + CHAR_SCROLLBAR.length + 7),
  }));
}

export function mountCharacterList(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!state || state.kind !== 'char-list') throw new TypeError('secondary-menu: char-list required');
  const { track, done } = beginMount(doc, el, owner);
  // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): Pack 1 mounts the
  // same composite row geometry as characterListTouch/characterListPlan.
  const packId = actions.packId ?? null;
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-character-list');
  // S08-02 round 3: pack 1 writes no role=status; expose the selection as non-announced data-* for tests.
  // S08-02 round 4: the pack-1 empty short-menu leaf has rows=[]/selectedIndex=-1;
  // write the selected-row hook only when a selected entry exists so the mount does not throw.
  if (packId === 1) {
    wrap.setAttribute('data-selected-index', state.selectedIndex);
    if (state.rows[state.selectedIndex]) wrap.setAttribute('data-selected-row', state.rows[state.selectedIndex].row);
    wrap.setAttribute('data-total', state.rows.length);
    wrap.setAttribute('data-page', state.page);
    wrap.setAttribute('data-page-count', state.pageCount ?? characterPageCount(state.rows));
  }
  styleLayer(wrap);
  // CharMenu_OnMsgOpen 0x2f9b4 installs PointXY; Render consumes DOWN.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  mountCharacterRows({ doc, track, wrap, state, actions, press, packId });
  mountCharacterScrollBar({ doc, track, wrap, state, actions, press, packId });
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 cancel icon is named '취소'; packs 2-6 keep 'cancel'.
    press, rect: CANCEL_ZONE, label: packId === 1 ? '취소' : 'cancel', action: 'cancel',
    onFire: () => actions.onCancel?.(),
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (packId !== 1) wrap.append(srStatus(doc, `character list ${state.selectedIndex + 1} of ${state.rows.length}`));
  return done(wrap);
}

/**
 * Character detail layer: exclusive full-screen any-touch dismiss
 * surface (native `MainFrame_ElementAnyPointOK`) plus the cancel zone.
 * Unmount before the outer owner routes touches elsewhere.
 */
export function mountCharacterDetail(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ detail, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!detail || detail.kind !== 'char-detail') throw new TypeError('secondary-menu: char-detail required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-character-detail');
  styleLayer(wrap);
  // CharInfoMenu_OnMsgOpen 0x2f5a4 installs immediate AnyPointOK on DOWN.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  const detailPack1 = actions.packId === 1;
  wrap.append(hitButton(doc, track, {
    press,
    rect: { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT },
    // S08-02: pack 1 dismiss surface is named '닫기'; packs 2-6 keep the English label.
    label: detailPack1 ? '닫기' : `close character detail ${detail.name}`,
    action: 'detail-any-touch',
    attrs: { 'data-row': detail.row },
    onFire: () => actions.onClose?.(),
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (!detailPack1) wrap.append(srStatus(doc, `${detail.name} ${detail.job}`));
  return done(wrap);
}

/** Mount the three keyword category tabs for mountKeywordMenu. */
function mountKeywordCategories(/** @type {any} */ ctx) {
  const { doc, track, wrap, actions, press, keywordPack1 } = ctx;
  for (let i = 0; i < 3; i++) {
    const zone = keywordCategoryZone(i);
    wrap.append(hitButton(doc, track, {
      // S08-02: pack 1 names the category tab with the drawn footer hint; packs 2-6 keep the English label.
      press, rect: zone, label: keywordPack1 ? KEYWORD_CATEGORY_HINTS[i] : `keyword category ${i}`, action: 'keyword-category',
      attrs: { 'data-category': i },
      onFire: () => actions.onTouch?.(zone.x + 1, zone.y + 1),
    }));
  }
}

/** Mount the two painted keyword category arrows (Pack 1, B211). */
function mountKeywordArrows(/** @type {any} */ ctx) {
  const { doc, track, wrap, actions, press, keywordPolicy } = ctx;
  // Approved ROP1-B211 (S05-T04): Pack 1 mounts the two painted category
  // arrows (drawArrow 0x3a978 7x5 at 83,119 / 157,119) over the exact art.
  if (actions.packId !== 1 || !keywordPolicy.isEnabled('ROP1-B211')) return;
  for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
    wrap.append(hitButton(doc, track, {
      press, rect: arrow,
      // S08-02: pack 1 category arrows are '이전 항목'/'다음 항목'; packs 2-6 keep the English labels.
      label: arrow.delta < 0 ? '이전 항목' : '다음 항목',
      action: arrow.delta < 0 ? 'keyword-category-prev' : 'keyword-category-next',
      onFire: () => actions.onTouch?.(arrow.x + 1, arrow.y + 1),
    }));
  }
  keywordPolicy.patchFired({
    id: 'ROP1-B211',
    site: 'native-secondary-menu.mountKeywordMenu.categoryArrows',
    detail: { zones: KEYWORD_CATEGORY_ARROW_ZONES.length },
  });
}

/** Mount the visible keyword grid cells for mountKeywordMenu. */
function mountKeywordCells(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, keywordPack1, keywordPolicy } = ctx;
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const mountCells = keywordMountCellCount(state, actions, keywordPolicy);
  emitKeywordCellMountTelemetry(state, actions, keywordPolicy);
  const keywordStates = actions.keywordStates ?? null;
  for (let cell = 0; cell < mountCells; cell++) {
    // Approved ROP1-B212 (S05-T05) / ROP1-B219 (S05-T12): the mounted Pack-1
    // button shares the state-aware union used by keywordTouch.
    const zone = actions.packId === 1
      ? keywordCellTouchZone(state, cell, keywordStates, actions.patchPolicy)
      : keywordCellZone(cell);
    const listIndex = pageStart + cell;
    wrap.append(hitButton(doc, track, {
      press,
      rect: zone,
      // S08-02: pack 1 names the cell with the drawn position in Korean; packs 2-6 keep the raw id label.
      label: keywordPack1 ? `키워드 ${listIndex + 1}` : `keyword ${state.enabledIds[listIndex] ?? ''}`,
      action: listIndex === state.selectedIndex ? 'keyword-confirm' : 'keyword-select',
      attrs: { 'data-id': state.enabledIds[listIndex], 'data-list-index': listIndex },
      onFire: () => actions.onTouch?.(zone.x + 1, zone.y + 1),
    }));
  }
}

/** Mount the painted keyword page bar (Pack 1, B214). */
function mountKeywordPageBar(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, keywordPolicy } = ctx;
  // Approved ROP1-B214 (S05-T07): Pack 1 mounts only the painted keyword page
  // bar parts (drawArrow 0x3a978/drawScrollBar 0x3aab8 at 175,138,42); the
  // 35px-wide native halves are not part of the approved correction, so no
  // blank pixel around the art is live. The track direction follows the
  // MainFrame_checkScrollBar 0x4de3c half split at y159; a real pointer press
  // is routed with its own point by `press`, the fixed fallback only serves
  // keyboard/programmatic clicks.
  if (actions.packId !== 1 || state.pageCount <= 1 || !keywordPolicy.isEnabled('ROP1-B214')) return;
  const bar = KEYWORD_PAGE_BAR;
  wrap.append(hitButton(doc, track, {
    press, rect: bar.up, label: '이전 쪽', action: 'keyword-page-up',
    onFire: () => actions.onTouch?.(bar.up.x + Math.floor(bar.up.w / 2), bar.up.y + Math.floor(bar.up.h / 2)),
  }));
  wrap.append(hitButton(doc, track, {
    press, rect: bar.track, label: '쪽 이동', action: 'keyword-page-track',
    onFire: (/** @type {any} */ event) => {
      const point = actions.pointForEvent?.(event);
      const x = Number.isFinite(point?.x) ? point.x : bar.track.x + Math.floor(bar.track.w / 2);
      const y = Number.isFinite(point?.y) ? point.y : bar.track.y + Math.floor(bar.track.h / 2);
      actions.onTouch?.(x, y);
    },
  }));
  wrap.append(hitButton(doc, track, {
    press, rect: bar.down, label: '다음 쪽', action: 'keyword-page-down',
    onFire: () => actions.onTouch?.(bar.down.x + Math.floor(bar.down.w / 2), bar.down.y + Math.floor(bar.down.h / 2)),
  }));
  keywordPolicy.patchFired({
    id: 'ROP1-B214',
    site: 'native-secondary-menu.mountKeywordMenu.pageBar',
    detail: { parts: ['up', 'track', 'down'] },
  });
}

/**
 * Keyword menu layer: three category zones, grid cell zones at the
 * native 12x14 hit areas, and cancel. No scrollbar control: the normal
 * keyword scrollbar is display-only by native construction.
 */
export function mountKeywordMenu(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!state || state.kind !== 'keyword-menu') throw new TypeError('secondary-menu: keyword-menu required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-keyword-menu');
  styleLayer(wrap);
  // KeywordMenu_OnMsgOpen 0x4cf4c installs PointXY; Render consumes DOWN.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  const keywordPack1 = actions.packId === 1;
  const keywordPolicy = resolvePatchPolicy(actions.patchPolicy);
  // S08-02 round 3: pack 1 writes no role=status; expose the selection as non-announced data-* for tests.
  if (keywordPack1) {
    wrap.setAttribute('data-category', state.category);
    wrap.setAttribute('data-selected-index', state.selectedIndex);
    wrap.setAttribute('data-count', state.enabledIds.length);
    wrap.setAttribute('data-page', state.page);
    wrap.setAttribute('data-page-count', state.pageCount);
  }
  mountKeywordCategories({ doc, track, wrap, actions, press, keywordPack1 });
  mountKeywordArrows({ doc, track, wrap, actions, press, keywordPolicy });
  mountKeywordCells({ doc, track, wrap, state, actions, press, keywordPack1, keywordPolicy });
  mountKeywordPageBar({ doc, track, wrap, state, actions, press, keywordPolicy });
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 cancel icon is named '취소'; packs 2-6 keep 'cancel'.
    press, rect: CANCEL_ZONE, label: keywordPack1 ? '취소' : 'cancel', action: 'cancel',
    onFire: () => actions.onCancel?.(),
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (!keywordPack1) wrap.append(srStatus(doc, `keyword category ${state.category} item ${state.selectedIndex + 1} of ${state.enabledIds.length}`));
  return done(wrap);
}

/**
 * Keyword detail layer: exclusive full-screen any-touch dismiss
 * surface (native any-touch return), mirroring the character detail.
 */
export function mountKeywordDetail(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ detail, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('secondary-menu: keyword-detail required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-keyword-detail');
  styleLayer(wrap);
  // KeywordDscMenu_OnMsgOpen 0x4bdac installs immediate AnyPointOK on DOWN.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  const keywordDetailPack1 = actions.packId === 1;
  wrap.append(hitButton(doc, track, {
    press,
    rect: { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT },
    // S08-02: pack 1 dismiss surface is named '닫기'; packs 2-6 keep the English label.
    label: keywordDetailPack1 ? '닫기' : `close keyword detail ${detail.id}`,
    action: 'detail-any-touch',
    attrs: { 'data-id': detail.id },
    onFire: () => actions.onClose?.(),
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (!keywordDetailPack1) wrap.append(srStatus(doc, detail.subject));
  return done(wrap);
}

/** Mount the five option rows for mountOptionsMenu. */
function mountOptionsRows(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, w, h, optionsPack1 } = ctx;
  for (let row = 0; row < 5; row++) {
    // Approved ROP1-B220 (S05-T13): Pack 1 mounts the 18-row underline union.
    const zone = optionRowZone(state.phase, row, w, h, actions.packId ?? null);
    wrap.append(hitButton(doc, track, {
      // S08-02: pack 1 names the row with the drawn Korean label plus drawn value; packs 2-6 keep the English label.
      rect: zone, label: optionsPack1 ? optionAccessibleLabel(row, state.values[row]) : `option row ${row} value ${state.values[row]}`,
      action: row === state.selectedRow ? 'option-cycle' : 'option-select',
      attrs: { 'data-row': row, 'data-value': state.values[row] },
      onFire: (/** @type {any} */ event) => {
        if (press?.swallowClick(event)) return;
        actions.onTouch?.(zone.x + 1, zone.y + 1);
      },
    }));
  }
}

/** Options layer: five row zones (select vs cycle-right) + cancel. */
export function mountOptionsMenu(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ ...rest) {
  const owner = rest[0] === undefined ? null : rest[0];
  const { lcdW = null, lcdH = null } = rest[1] === undefined ? {} : rest[1];
  if (!state || state.kind !== 'options-menu') throw new TypeError('secondary-menu: options-menu required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-options-menu');
  styleLayer(wrap);
  // OptionMenu_OnMsgOpen 0x5a984 tails into MainFrame_ElementPointXY
  // 0x4df7c: a genuine DOWN is latched for the next Render, release is
  // NullPoint, and the compatibility click must not deliver it again.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  if (press) {
    wrap.style.pointerEvents = 'auto';
    track(wrap, 'pointerdown', press.down);
  }
  const w = lcdW ?? state.lcdW ?? LOGICAL_WIDTH;
  const h = lcdH ?? state.lcdH ?? LOGICAL_HEIGHT;
  const optionsPack1 = actions.packId === 1;
  mountOptionsRows({ doc, track, wrap, state, actions, press, w, h, optionsPack1 });
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 cancel icon is named '취소'; packs 2-6 keep 'options back and commit'.
    rect: cancelZoneOf(w, h), label: optionsPack1 ? '취소' : 'options back and commit', action: 'options-back',
    onFire: (/** @type {any} */ event) => {
      if (press?.swallowClick(event)) return;
      actions.onBack?.();
    },
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (!optionsPack1) wrap.append(srStatus(doc, `options row ${state.selectedRow}`));
  return done(wrap);
}

/**
 * Help layer: exactly the two native topic-arrow zones, the scrollbar
 * halves (one page per half-hit, no drag), and cancel. No per-topic
 * buttons and no actionable legacy links: the old contact/product
 * strings are inert canvas text only.
 */
export function mountHelpMenu(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  const { track, done } = beginMount(doc, el, owner);
  const geo = /** @type {any} */ (HELP_GEOMETRY)[state.phase];
  if (!geo) throw new RangeError('secondary-menu: bad help phase');
  const bar = helpTitleBar(geo.title.x, geo.title.y);
  const fire = (/** @type {any} */ rect, /** @type {any} */ fallback, /** @type {any} */ event) => {
    if (press?.swallowClick(event)) return;
    if (state.renderCached === true && typeof actions.onTouch === 'function') {
      // MainFrame_checkScrollBar 0x4de90 tests the upper half first; Approved
      // ROP1-B136 (S08-01) gives the shared edge to the lower half.
      const point = logicalPointForEvent(event, wrap);
      return actions.onTouch(point?.x ?? rect.x + 1, point?.y ?? rect.y + 1);
    }
    return fallback?.();
  };
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-help-menu');
  styleLayer(wrap);
  // HelpMenu_OnMsgOpen 0x49bec tails into MainFrame_ElementPointXY
  // 0x4df7c in both phases: DOWN is latched for the next Render.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  if (press) {
    wrap.style.pointerEvents = 'auto';
    track(wrap, 'pointerdown', press.down);
    track(wrap, 'click', (/** @type {any} */ event) => {
      if (press.swallowClick(event) || event.target !== wrap) return;
      const point = logicalPointForEvent(event, wrap);
      if (point) actions.onTouch?.(point.x, point.y);
    });
  }
  const helpPack1 = actions.packId === 1;
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 icon-only topic arrows are '이전 항목'/'다음 항목'; packs 2-6 keep the English labels.
    rect: bar.leftZone, label: helpPack1 ? '이전 항목' : 'previous help topic', action: 'help-topic-left',
    onFire: (/** @type {any} */ event) => fire(bar.leftZone, actions.onTopicLeft, event),
  }));
  wrap.append(hitButton(doc, track, {
    rect: bar.rightZone, label: helpPack1 ? '다음 항목' : 'next help topic', action: 'help-topic-right',
    onFire: (/** @type {any} */ event) => fire(bar.rightZone, actions.onTopicRight, event),
  }));
  if (state.pageCount > 1) {
    // Approved ROP1-B210 (S05-T03): the mounted halves share the canvas geometry.
    const halves = scrollBarHalfRects(geo.scrollbarHit.x, geo.scrollbarHit.y, geo.scrollbarHit.length,
      actions.packId === 1 ? geo.scrollbar.y : null);
    wrap.append(hitButton(doc, track, {
      // S08-02: pack 1 page halves are '이전 쪽'/'다음 쪽'; packs 2-6 keep the English labels.
      rect: halves.up, label: helpPack1 ? '이전 쪽' : 'previous help page', action: 'help-page-up',
      onFire: (/** @type {any} */ event) => fire(halves.up, actions.onPrevPage, event),
    }));
    wrap.append(hitButton(doc, track, {
      rect: halves.down, label: helpPack1 ? '다음 쪽' : 'next help page', action: 'help-page-down',
      onFire: (/** @type {any} */ event) => fire(halves.down, actions.onNextPage, event),
    }));
  }
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 close icon is '닫기'; packs 2-6 keep 'close help'.
    rect: CANCEL_ZONE, label: helpPack1 ? '닫기' : 'close help', action: 'help-close',
    onFire: (/** @type {any} */ event) => fire(CANCEL_ZONE, actions.onClose, event),
  }));
  // S08-02: pack 1 puts nothing in a role=status region (HelpMenu_Render draws topic title/body only); packs 2-6 keep the sentence.
  if (!helpPack1) wrap.append(srStatus(doc, `${state.title} page ${state.page} of ${state.pageCount}`));
  return done(wrap);
}

/** Pack-1 quit fallback: native unspaced text or the approved spaced correction. */
function quitFallbackLabel(/** @type {any} */ textId, /** @type {any} */ patched) {
  return (patched ? QUIT_ACCESSIBLE_FALLBACK : QUIT_ACCESSIBLE_FALLBACK_NATIVE)[textId];
}

/**
 * QuitMenu layer: four row zones at the native 50x18 areas
 * (select-then-confirm) plus the common cancel zone (notebook overview,
 * timer still paused). The cancel control routes through the cancel-zone
 * touch path (QuitMenu_checkTouchPoint 0x5ba68 -> MainFrame_checkPointCancel
 * -> -16 -> QuitMenu_KeyPressed 0x5bc00 cancel), never through row 0.
 * Labels carry the exact RTGM text for the row when provided.
 */
/** Mount the four quit rows; returns whether the Pack-1 fallback text was used. */
function mountQuitRows(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, quitPack1, quitB381, labels } = ctx;
  let quitFallbackUsed = false;
  for (const entry of state.rows) {
    // S08-02: pack 1 fallback is the drawn Korean RTGM text; packs 2-6 keep the English fallback.
    const labelsEntry = Array.isArray(labels) ? labels[entry.textId] : null;
    const haveLabel = typeof labelsEntry === 'string';
    if (!haveLabel && quitPack1) quitFallbackUsed = true;
    const name = haveLabel
      ? labelsEntry
      : (quitPack1 ? quitFallbackLabel(entry.textId, quitB381) : `quit row ${entry.index}`);
    wrap.append(hitButton(doc, track, {
      rect: entry.zone,
      label: name,
      action: entry.index === state.selectedIndex ? 'quit-confirm' : 'quit-select',
      attrs: { 'data-row': entry.index },
      onFire: (/** @type {any} */ event) => {
        if (press?.swallowClick(event)) return;
        actions.onTouch?.(entry.zone.x + 1, entry.zone.y + 1);
      },
    }));
  }
  return quitFallbackUsed;
}

export function mountQuitMenu(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ ...rest) {
  const owner = rest[0] === undefined ? null : rest[0];
  const labels = rest[1] === undefined ? null : rest[1];
  if (!state || state.kind !== 'quit-menu') throw new TypeError('secondary-menu: quit-menu required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-quit-menu');
  styleLayer(wrap);
  // QuitMenu_OnMsgMenu 0x5b890 tails into MainFrame_ElementPointXY
  // 0x4df7c: a genuine DOWN is latched for the next Render, release is
  // NullPoint, and the compatibility click must not deliver it again.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  if (press) {
    wrap.style.pointerEvents = 'auto';
    track(wrap, 'pointerdown', press.down);
  }
  const quitPack1 = actions.packId === 1;
  const quitPolicy = resolvePatchPolicy(actions.patchPolicy);
  const quitB381 = quitPack1 && quitPolicy.isEnabled('ROP1-B381');
  const quitFallbackUsed = mountQuitRows({ doc, track, wrap, state, actions, press, quitPack1, quitB381, labels });
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 cancel icon is named '취소'; packs 2-6 keep 'cancel'.
    rect: CANCEL_ZONE, label: quitPack1 ? '취소' : 'cancel', action: 'cancel',
    onFire: (/** @type {any} */ event) => {
      if (press?.swallowClick(event)) return;
      // Native cancel path, not row 0: fall back to onCancel only when
      // the touch dispatcher is unavailable.
      if (typeof actions.onTouch === 'function') actions.onTouch(CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1);
      else actions.onCancel?.();
    },
  }));
  // S08-02: pack 1 puts nothing in a role=status region (QuitMenu_drawBg draws RTGM 0..3 only); packs 2-6 keep the sentence.
  if (!quitPack1) wrap.append(srStatus(doc, `quit menu row ${state.selectedIndex + 1} of ${QUIT_ROW_COUNT}`));
  if (quitFallbackUsed && quitB381) {
    quitPolicy.patchFired({
      id: 'ROP1-B381',
      site: 'native-secondary-menu.mountQuitMenu.quitFallback',
      detail: { rows: state.rows.length },
    });
  }
  return done(wrap);
}
