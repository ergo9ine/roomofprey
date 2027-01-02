// @ts-check
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { CHOICE_PHASE_ACTIVE, CHOICE_PHASE_CONFIRMED, CHOICE_DEFAULT_W, CHOICE_DEFAULT_H, CHOICE_OPCODE_THREE, CHOICE_OPCODE_TWO } from './shared.js';
import { assertLabel, computeChoiceLayout, pointInRowInclusive } from './text-layout.js';

// Host convention: PC numpad 789/456/123 (user 2026-09-20); native phone
// keypad had 2 = up. Native internal codes -1 (up) and -2 (down) are
// preserved; keyCode 50 ('2') is down, 56 ('8') is up. Ambiguous small
// ints 2/8 removed earlier; raw 5/7/9 are NOT native key codes either
// (GameFrame_IsOkKey 0x3c47c accepts only -5/0x35; GMenuFrame_
// OpenShortMenu 0x3b26c re-tests 0x37/0x39), so only the ASCII codes and
// the signed native codes normalize.
/** @type {ReadonlyMap<number, string>} */
const NUMERIC_KEY_KINDS = new Map([
  [-1, 'up'], [56, 'up'],
  [-2, 'down'], [50, 'down'],
  [-5, 'ok'], [53, 'ok'],
  [-16, 'cancel'],
  [55, 'char'],
  [57, 'keyword'],
]);

/** @type {ReadonlyMap<string, string>} */
const STRING_KEY_KINDS = new Map([
  ['up', 'up'], ['ArrowUp', 'up'], ['Up', 'up'], ['8', 'up'], ['-1', 'up'],
  ['down', 'down'], ['ArrowDown', 'down'], ['Down', 'down'], ['2', 'down'], ['-2', 'down'],
  ['ok', 'ok'], ['confirm', 'ok'], ['Enter', 'ok'], [' ', 'ok'], ['Space', 'ok'], ['Spacebar', 'ok'], ['5', 'ok'], ['-5', 'ok'],
  ['cancel', 'cancel'], ['back', 'cancel'], ['Escape', 'cancel'], ['Esc', 'cancel'], ['-16', 'cancel'],
  ['char', 'char'], ['7', 'char'],
  ['keyword', 'keyword'], ['9', 'keyword'],
]);

/**
 * @param {any} key
 * @returns {string}
 */

function normalizeKey(key) {
  if (typeof key === 'number' && Number.isFinite(key)) return NUMERIC_KEY_KINDS.get(key) ?? 'unknown';
  if (typeof key !== 'string') return 'unknown';
  return STRING_KEY_KINDS.get(key) ?? 'unknown';
}
/**
 * Exclusive choice owner. State is presentation + phase only; the host
 * performs quest writes and resume on the returned intents.
 *
 * - phase starts 9, selection starts 0.
 * - OK in phase 9 emits exactly one `{ effect: 'confirm', id, index, ... }`
 *   and moves phase to 8; later input is ignored (phase <= 8 rule).
 * - cancel/7/9 in phase 9 emit typed notebook intents and preserve the
 *   pending selection (NOT a choice cancellation).
 * - onPaintSuccess() advances only after a successful paint: phase 9 stays,
 *   8..1 draw-then-decrement, 0 emits close exactly once.
 */
/**
 * @param {any} labels
 * @param {any} opcode
 * @returns {any}
 */

function assertChoiceLabels(labels, opcode) {
  if (!Array.isArray(labels) || (labels.length !== 2 && labels.length !== 3)) {
    throw new RangeError('native-choice: labels must be 2 or 3 ordered original strings');
  }
  for (const label of labels) assertLabel(label);
  if (opcode !== null && opcode !== CHOICE_OPCODE_TWO && opcode !== CHOICE_OPCODE_THREE) {
    throw new RangeError('native-choice: opcode must be 50 (3 rows) or 51 (2 rows)');
  }
  if (opcode === CHOICE_OPCODE_TWO && labels.length !== 2) throw new RangeError('native-choice: opcode 51 needs 2 labels');
  if (opcode === CHOICE_OPCODE_THREE && labels.length !== 3) throw new RangeError('native-choice: opcode 50 needs 3 labels');
}

/**
 * @param {any} quests
 * @param {any} labelCount
 * @returns {any}
 */

function freezeChoiceQuests(quests, labelCount) {
  if (quests === null || quests === undefined) return null;
  if (!Array.isArray(quests) || quests.length !== labelCount) {
    throw new RangeError('native-choice: quests must parallel labels');
  }
  return Object.freeze([...quests]);
}

/**
 * @param {any} request
 * @returns {any}
 */

function buildChoiceConfig(request) {
  const { id, owner = null, opcode = null, labels, body = '', quests = null, W = CHOICE_DEFAULT_W, H = CHOICE_DEFAULT_H, patchPolicy = getActivePatchPolicy() } = request;
  if (typeof id !== 'string' || id.length === 0) throw new TypeError('native-choice: immutable id string required');
  assertChoiceLabels(labels, opcode);
  if (typeof body !== 'string') throw new TypeError('native-choice: body must be a string');
  if (!Number.isInteger(W) || W < 1) throw new RangeError('native-choice: W must be a positive integer');
  if (!Number.isInteger(H) || H < 1) throw new RangeError('native-choice: H must be a positive integer');
  return {
    id,
    owner,
    opcode: opcode ?? (labels.length === 3 ? CHOICE_OPCODE_THREE : CHOICE_OPCODE_TWO),
    labels: Object.freeze([...labels]),
    body,
    quests: freezeChoiceQuests(quests, labels.length),
    W,
    H,
    patchPolicy,
  };
}

/**
 * @param {any} config
 * @param {any} layout
 * @returns {any}
 */

function createChoiceState(config, layout) {
  return {
    id: config.id,
    owner: config.owner,
    opcode: config.opcode,
    labels: config.labels,
    body: config.body,
    quests: config.quests,
    W: config.W,
    H: config.H,
    patchPolicy: config.patchPolicy,
    layout,
    phase: CHOICE_PHASE_ACTIVE,
    selection: 0,
    confirmed: false,
    closed: false,
    detached: false,
  };
}

/**
 * @param {any} state
 * @returns {any}
 */

function choiceSnapshot(state) {
  const { layout } = state;
  return Object.freeze({
    id: state.id,
    owner: state.owner,
    opcode: state.opcode,
    n: state.labels.length,
    labels: state.labels,
    body: state.body,
    quests: state.quests,
    W: state.W,
    H: state.H,
    B: layout.B,
    x: layout.x,
    y: layout.y,
    L: layout.L,
    textWidth: layout.textWidth,
    rows: layout.rows,
    phase: state.phase,
    selection: state.selection,
    confirmed: state.confirmed,
    closed: state.closed,
    detached: state.detached,
  });
}

/**
 * @param {any} state
 * @returns {any}
 */

function confirmChoiceNow(state) {
  state.confirmed = true;
  state.phase = CHOICE_PHASE_CONFIRMED;
  const index = state.selection;
  return Object.freeze({
    effect: 'confirm',
    id: state.id,
    owner: state.owner,
    index,
    label: state.labels[index],
    questId: state.quests ? state.quests[index] : null,
    ...choiceSnapshot(state),
  });
}

/**
 * @param {any} state
 * @param {any} key
 * @returns {any}
 */

function choiceHandleKey(state, key) {
  if (state.detached) return Object.freeze({ effect: 'detached', ...choiceSnapshot(state) });
  if (state.closed) return Object.freeze({ effect: 'ignored', ...choiceSnapshot(state) });
  // Original KeyPressed ignores all choice input once phase <= 8.
  if (state.phase !== CHOICE_PHASE_ACTIVE) return Object.freeze({ effect: 'ignored', ...choiceSnapshot(state) });
  const kind = normalizeKey(key);
  const n = state.labels.length;
  switch (kind) {
    case 'up':
      state.selection = (((state.selection - 1) % n) + n) % n;
      return Object.freeze({ effect: 'select', id: state.id, owner: state.owner, index: state.selection, ...choiceSnapshot(state) });
    case 'down':
      state.selection = (state.selection + 1) % n;
      return Object.freeze({ effect: 'select', id: state.id, owner: state.owner, index: state.selection, ...choiceSnapshot(state) });
    case 'ok':
      return confirmChoiceNow(state);
    case 'cancel':
      return Object.freeze({ effect: 'notebook', id: state.id, owner: state.owner, target: 'menu', index: state.selection, ...choiceSnapshot(state) });
    case 'char':
      return Object.freeze({ effect: 'notebook', id: state.id, owner: state.owner, target: 'character', index: state.selection, ...choiceSnapshot(state) });
    case 'keyword':
      return Object.freeze({ effect: 'notebook', id: state.id, owner: state.owner, target: 'keyword', index: state.selection, ...choiceSnapshot(state) });
    default:
      return Object.freeze({ effect: 'none', ...choiceSnapshot(state) });
  }
}

/**
 * @param {any} state
 * @param {any} px
 * @param {any} py
 * @returns {any}
 */

function choiceHandleTap(state, px, py) {
  if (state.detached) return Object.freeze({ effect: 'detached', ...choiceSnapshot(state) });
  if (state.closed) return Object.freeze({ effect: 'ignored', ...choiceSnapshot(state) });
  if (state.phase !== CHOICE_PHASE_ACTIVE) return Object.freeze({ effect: 'ignored', ...choiceSnapshot(state) });
  if (!Number.isFinite(px) || !Number.isFinite(py)) throw new TypeError('native-choice: tap coordinates must be finite');
  let hit = -1;
  for (const row of state.layout.rows) {
    if (pointInRowInclusive(px, py, row, state.patchPolicy)) {
      hit = row.index;
      break;
    }
  }
  // Margin/gap does nothing.
  if (hit < 0) return Object.freeze({ effect: 'none', ...choiceSnapshot(state) });
  if (hit !== state.selection) {
    state.selection = hit;
    return Object.freeze({ effect: 'select', id: state.id, owner: state.owner, index: hit, ...choiceSnapshot(state) });
  }
  return confirmChoiceNow(state);
}

/**
 * Advance the phase clock. Call ONLY after a successful paint of the
 * current phase: phase 9 paints without ticking, 8..1 draw-then-decrement,
 * 0 emits close exactly once. Failed/stale paints must not call this.
 */
/**
 * @param {any} state
 * @returns {any}
 */

function choiceOnPaintSuccess(state) {
  if (state.detached) return Object.freeze({ effect: 'detached', ...choiceSnapshot(state) });
  if (state.closed) return Object.freeze({ effect: 'none', ...choiceSnapshot(state) });
  if (state.phase === CHOICE_PHASE_ACTIVE) {
    return Object.freeze({ effect: 'painted', drawn: CHOICE_PHASE_ACTIVE, ...choiceSnapshot(state) });
  }
  if (state.phase >= 1 && state.phase <= 8) {
    const drawn = state.phase;
    state.phase -= 1;
    return Object.freeze({ effect: 'painted', drawn, ...choiceSnapshot(state) });
  }
  if (state.phase === 0) {
    state.closed = true;
    return Object.freeze({ effect: 'close', id: state.id, owner: state.owner, ...choiceSnapshot(state) });
  }
  return Object.freeze({ effect: 'none', ...choiceSnapshot(state) });
}

/**
 * @param {any} request
 * @returns {any}
 */

export function createNativeChoice(request = {}) {
  const config = buildChoiceConfig(request);
  const state = createChoiceState(config, computeChoiceLayout(config.W, config.H, config.labels));
  return {
    snapshot: () => choiceSnapshot(state),
    handleKey: (/** @type {any} */ key) => choiceHandleKey(state, key),
    handleTap: (/** @type {any} */ px, /** @type {any} */ py) => choiceHandleTap(state, px, py),
    onPaintSuccess: () => choiceOnPaintSuccess(state),
    teardown: () => {
      state.detached = true;
      return choiceSnapshot(state);
    },
    isDetached: () => state.detached,
  };
}
