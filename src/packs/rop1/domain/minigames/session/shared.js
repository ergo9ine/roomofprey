// @ts-check
/** Shared minigame session helpers: cell/region/clock guards, dispatch table and slate-move delta. */
import { PUZ_GOAL, SLATE_LIMITS_FALLBACK, SLATE_HOLD_MS } from '../constants.js';

export { SESSION_VERSION, SUCCESS_FLAGS } from '../constants.js';

/** @param {any} v @returns {boolean} */
export const isInt = (v) => Number.isInteger(v);

/** @param {number} cell */
export function checkCell(cell) {
  if (!isInt(cell) || cell < 0 || cell > 8) {
    throw new RangeError(`minigame: cell must be 0..8, got ${cell}`);
  }
}

/** @param {number} index */
export function checkRegion(index) {
  if (!isInt(index) || index < 0 || index > 5) {
    throw new RangeError(`minigame: region must be 0..5, got ${index}`);
  }
}

/** @param {number} a @param {number} b */
export function adjacent(a, b) {
  const ar = (a / 3) | 0;
  const ac = a % 3;
  const br = (b / 3) | 0;
  const bc = b % 3;
  return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
}

/** @param {number} nowMs @param {string} what @param {boolean} [signed] */
export function checkClock(nowMs, what, signed = false) {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs) || (!signed && nowMs < 0)) {
    throw new TypeError(`minigame: ${what} requires a non-negative ms clock, got ${nowMs}`);
  }
  return nowMs;
}

/** @type {Readonly<Record<string, string>>} */
export const DISPATCH_HANDLERS = Object.freeze(Object.assign(Object.create(null), {
  confirm: 'onConfirm',
  exit: 'onExit',
  timeout: 'onTimeout',
  select: 'onSelectRegion',
  hit: 'onHit',
  press: 'onPress',
  release: 'onRelease',
  cancelPress: 'onCancelPress',
  move: 'onMove',
  selectLayer: 'onSelectLayer',
  slateMove: 'onSlateMove',
  selectDigit: 'onSelectDigit',
  digit: 'onDigit',
  setDigits: 'onSetDigits',
}));

/** @param {any} action @returns {{ dx: number, dy: number }} */
export function slateMoveDelta(action) {
  if (typeof action.direction === 'string') {
    const held = action.heldMs !== undefined ? action.heldMs : 0;
    if (typeof held !== 'number' || held < 0) throw new TypeError('minigame: heldMs must be >= 0');
    const step = held > SLATE_HOLD_MS ? 3 : 1;
    if (action.direction === 'up') return { dx: 0, dy: -step };
    if (action.direction === 'down') return { dx: 0, dy: step };
    if (action.direction === 'left') return { dx: -step, dy: 0 };
    if (action.direction === 'right') return { dx: step, dy: 0 };
    throw new RangeError(`minigame: direction must be up/down/left/right, got ${action.direction}`);
  }
  const dx = action.dx ?? 0;
  const dy = action.dy ?? 0;
  if (!isInt(dx) || !isInt(dy)) throw new TypeError('minigame: slateMove dx/dy must be integers');
  return { dx, dy };
}

/** @param {number[]} board @returns {boolean} */
export function isSolved(board) {
  for (let i = 0; i < board.length - 1; i += 1) {
    if (!(board[i] < board[i + 1])) return false;
  }
  for (let i = 0; i < 9; i += 1) {
    if (board[i] !== PUZ_GOAL[i]) return false;
  }
  return true;
}

/** @param {any} slateLimits */
export function normalizeSlateLimits(slateLimits) {
  if (slateLimits === undefined) return SLATE_LIMITS_FALLBACK.map((l) => ({ ...l }));
  if (!Array.isArray(slateLimits) || slateLimits.length !== 3) {
    throw new TypeError('minigame: slateLimits must be 3x {x,y}');
  }
  return slateLimits.map((l, i) => {
    if (!isInt(l?.x) || l.x < 0 || !isInt(l?.y) || l.y < 0) {
      throw new TypeError(`minigame: slateLimits[${i}] must be non-negative integer {x,y}`);
    }
    return { x: l.x, y: l.y };
  });
}
