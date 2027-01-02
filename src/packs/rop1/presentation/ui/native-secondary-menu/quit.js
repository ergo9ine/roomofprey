// @ts-check
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, pointInRect, isCancelTouch } from './shared.js';
import { withRevision } from './owner.js';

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
