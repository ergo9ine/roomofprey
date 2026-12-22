// @ts-check
/**
 * Temporary CashShop help modal driven by SET_08 row 38.
 * The hub owns one controller per open and clears it on a terminal status.
 */

import { roP6TutorialRow } from '../core/timer.js';
import { createRop6ModalTutorial } from './modal-tutorial.js';

/**
 * @typedef {'pending'|'entering'|'shown'|'closing'|'done'|'unavailable'} Rop6CashHelpStatus
 * @typedef {{ink: number, status: Rop6CashHelpStatus}} Rop6CashHelpPaint
 * @typedef {{release: (tick: number) => boolean, paint: (host: any, tick: number) => Rop6CashHelpPaint}} Rop6CashHelp
 */

const ROW_ID = 38;
const EXPECTED_FORM_ID = 36;
const EXPECTED_SWITCH_ID = 33;
const EXPECTED_SPRITE = 562;
const EXPECTED_TAG = 3;
const EXPECTED_TAG_SET = 478;
const FIRST_OPEN_DELAY_TICKS = 9;

/**
 * Read and verify the shipped SET_08 row 38.
 * @param {any} tables
 * @returns {any}
 */
function cashHelpRow(tables) {
  let row = null;
  try {
    row = roP6TutorialRow(tables, ROW_ID);
  } catch { /* expected. Malformed SET_08 bytes refuse the row. */
    return null;
  }
  if (!row || row.id !== ROW_ID || row.formId !== EXPECTED_FORM_ID || row.switchId !== EXPECTED_SWITCH_ID) return null;
  if (!Array.isArray(row.steps) || row.steps.length !== 2) return null;
  if (row.steps[0] !== EXPECTED_SPRITE || row.steps[1] !== EXPECTED_TAG) return null;
  return { ...row, steps: [...row.steps] };
}

/**
 * Read the first-open tutorial switch state.
 * Returns null when the reader is missing or throwing or the state is not 0 or 1 or 3.
 * @param {any} play
 * @returns {number|null}
 */
function firstCashHelpState(play) {
  let state = null;
  try {
    state = play?.gameSwitch?.()?.getSwitchTutorial?.(EXPECTED_SWITCH_ID);
  } catch { /* expected. A missing or throwing switch reader refuses the first guide. */
    return null;
  }
  return state === 0 || state === 1 || state === 3 ? state : null;
}

/**
 * Build a CashShop help controller for SET_08 row 38.
 * A missing or malformed row returns null so the hub can keep its fallback path.
 * A first-open play facade delays the presenter and reports completion at done.
 * The presenter uses absolute ticks so a repeated paint draws the same frame again.
 * @param {any} tables
 * @param {any} [firstPlay=null]
 * @returns {Rop6CashHelp|null}
 */
function buildCashHelp(tables, firstPlay = null) {
  const row = cashHelpRow(tables);
  if (!row) return null;
  const descriptor = { ...row, source: 'cashshop-help', shown: true };
  const controller = createRop6ModalTutorial({
    descriptors: [descriptor],
    delayTicks: firstPlay ? FIRST_OPEN_DELAY_TICKS : 0,
    warmSprites: [EXPECTED_SPRITE],
    onDone: firstPlay ? () => { firstPlay?.net?.tutorialDone?.(EXPECTED_SWITCH_ID); } : null,
  });
  return { release: controller.release, paint: controller.paint };
}

/**
 * Create a fresh manual CashShop help controller for SET_08 row 38.
 * @param {any} tables
 * @returns {Rop6CashHelp|null}
 */
export function createRop6CashHelp(tables) {
  return buildCashHelp(tables);
}

/**
 * Create the first-open CashShop guide controller for SET_08 row 38.
 * States 0, 1 and 3 run the automatic guide and state 2 skips it.
 * @param {any} tables
 * @param {any} play
 * @returns {Rop6CashHelp|null}
 */
export function createRop6FirstCashHelp(tables, play) {
  return firstCashHelpState(play) === null ? null : buildCashHelp(tables, play);
}

/**
 * List sprite sets to warm for an eligible first CashShop help.
 * Returns a fresh [562, 478] only when the row and switch state verify.
 * @param {any} tables
 * @param {any} play
 * @returns {number[]}
 */
export function rop6FirstCashHelpWarmSets(tables, play) {
  if (firstCashHelpState(play) === null) return [];
  if (!cashHelpRow(tables)) return [];
  return [EXPECTED_SPRITE, EXPECTED_TAG_SET];
}
