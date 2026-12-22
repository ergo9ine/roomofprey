// @ts-check
/**
 * First entry Form 36 guides for the six entry lanes.
 * Lane order is mainmenu then ingame then collection.
 * Episode then mission then costume follow in that order.
 * The mainmenu lane reads SET_08 row 40 directly.
 * Only tutorial switch state 2 means the guide was already seen.
 * States 0 and 1 and 3 show the guide.
 * The first page starts no earlier than its delay ticks after the first paint.
 * Completion reports through the net leg once after the final page fade ends.
 */

import { rop6EntryTutorialFrame } from '../core/tutorial-clock.js';
import { roP6TutorialRow } from '../core/timer.js';
import {
  createRop6ModalTutorial,
  warmModalSprite,
} from './modal-tutorial.js';

/**
 * @typedef {{lane: string, rowId: number, switchId: number, steps: number[], delayTicks: number}} Rop6EntryLane
 * @typedef {ReturnType<typeof createRop6ModalTutorial>} Rop6EntryGuide
 */

const EXPECTED_FORM_ID = 36;
const TAG_SET = 478;

/** @type {ReadonlyArray<Rop6EntryLane>} */
const LANES = Object.freeze([
  Object.freeze({
    lane: 'mainmenu', rowId: 40, switchId: 0,
    steps: [479, 1, 608, 1], delayTicks: 8,
  }),
  Object.freeze({
    lane: 'ingame', rowId: 1, switchId: 1,
    steps: [481, 1, 483, 1], delayTicks: 8,
  }),
  Object.freeze({
    lane: 'collection', rowId: 27, switchId: 25,
    steps: [508, 1], delayTicks: 9,
  }),
  Object.freeze({
    lane: 'episode', rowId: 24, switchId: 23,
    steps: [504, 1], delayTicks: 8,
  }),
  Object.freeze({
    lane: 'mission', rowId: 26, switchId: 24,
    steps: [506, 1, 507, 3], delayTicks: 9,
  }),
  Object.freeze({
    lane: 'costume', rowId: 28, switchId: 26,
    steps: [509, 1], delayTicks: 9,
  }),
]);

/**
 * Read and verify the shipped SET_08 row behind one entry lane.
 * @param {any} tables
 * @param {Rop6EntryLane} spec
 * @returns {any}
 */
function entryGuideRow(tables, spec) {
  let row = null;
  try {
    row = roP6TutorialRow(tables, spec.rowId);
  } catch { /* expected. Malformed SET_08 bytes refuse the row. */
    return null;
  }
  if (!row || row.id !== spec.rowId || row.formId !== EXPECTED_FORM_ID) return null;
  if (row.switchId !== spec.switchId) return null;
  if (!Array.isArray(row.steps) || row.steps.length !== spec.steps.length) return null;
  if (row.steps.some((step, index) => step !== spec.steps[index])) return null;
  return { ...row, steps: [...row.steps] };
}

/**
 * Read the tutorial switch and verify the shipped row for one lane.
 * Returns null for a throwing or invalid switch reader.
 * Returns null when the switch state is not 0 or 1 or 3.
 * @param {any} tables
 * @param {any} play
 * @param {Rop6EntryLane} spec
 * @returns {any}
 */
function validatedEntryGuideRow(tables, play, spec) {
  let state = null;
  try {
    state = play?.gameSwitch?.()?.getSwitchTutorial?.(spec.switchId);
  } catch { /* expected. A missing or throwing switch reader refuses the entry guide. */
    return null;
  }
  if (state !== 0 && state !== 1 && state !== 3) return null;
  return entryGuideRow(tables, spec);
}

/**
 * Build drawn page sprite sets from validated sheet steps in sheet order.
 * @param {any} row
 * @returns {number[]}
 */
function entryDrawPages(row) {
  const pages = [];
  for (let index = 0; index < row.steps.length; index += 2) {
    pages.push(row.steps[index]);
  }
  return pages;
}

/**
 * Build one single page descriptor per drawn page.
 * Each descriptor carries only its page sprite and its verified tag index.
 * @param {any} row
 * @param {number[]} pages
 * @returns {any[]}
 */
function entryDescriptors(row, pages) {
  return pages.map((setNo, index) => ({
    id: row.id,
    formId: EXPECTED_FORM_ID,
    switchId: row.switchId,
    source: 'entry-guide',
    shown: true,
    step: 0,
    steps: [setNo, row.steps[index * 2 + 1]],
  }));
}

/**
 * Create a first entry guide controller for one lane.
 * Returns null for an unknown lane or an invalid sheet row.
 * Returns null when the game switch reader is missing or throwing or invalid.
 * Returns null when the lane switch state is the seen state 2.
 * The costumeTab option applies only to the costume lane.
 * That case starts at once because tab switching runs the guide immediately.
 * @param {any} tables
 * @param {any} play
 * @param {any} lane
 * @param {any} [options]
 * @returns {Rop6EntryGuide|null}
 */
export function createRop6EntryGuide(tables, play, lane, options = {}) {
  const spec = LANES.find((entry) => entry.lane === lane);
  if (!spec) return null;
  const row = validatedEntryGuideRow(tables, play, spec);
  if (!row) return null;
  const pages = entryDrawPages(row);
  if (pages.length === 0) return null;
  if (pages.some((setNo) => rop6EntryTutorialFrame(setNo, 0, null) === null)) return null;
  const switchToCostume = spec.lane === 'costume' && options?.costumeTab === true;
  return createRop6ModalTutorial({
    descriptors: entryDescriptors(row, pages),
    delayTicks: switchToCostume ? 0 : spec.delayTicks,
    warmSprites: [...pages, TAG_SET],
    onDone: () => { play?.net?.tutorialDone?.(spec.switchId); },
  });
}

/**
 * Collect the drawn pages for one eligible entry lane.
 * Returns null for an unknown lane or an ineligible lane.
 * @param {any} tables
 * @param {any} play
 * @param {string} lane
 * @returns {number[]|null}
 */
function eligibleEntryGuidePages(tables, play, lane) {
  const spec = LANES.find((entry) => entry.lane === lane);
  if (!spec) return null;
  const row = validatedEntryGuideRow(tables, play, spec);
  return row ? entryDrawPages(row) : null;
}

/**
 * List sprite sets to warm for an eligible ingame entry guide.
 * Returns an empty list unless the lane row and switch state verify.
 * @param {any} tables
 * @param {any} play
 * @returns {number[]}
 */
export function rop6IngameGuideWarmSets(tables, play) {
  const pages = eligibleEntryGuidePages(tables, play, 'ingame');
  return pages ? [...pages, TAG_SET] : [];
}

/**
 * List sprite sets to warm for eligible hub entry guides.
 * Episode pages come first and collection pages follow.
 * The shared tag set follows once when any lane is eligible.
 * Returns an empty list when neither lane verifies.
 * @param {any} tables
 * @param {any} play
 * @returns {number[]}
 */
export function rop6HubGuideWarmSets(tables, play) {
  const sets = [];
  for (const lane of ['episode', 'collection']) {
    const pages = eligibleEntryGuidePages(tables, play, lane);
    if (pages) sets.push(...pages);
  }
  if (sets.length) sets.push(TAG_SET);
  return sets;
}

/**
 * Name the upcoming guide lane for a relevant surface.
 * Returns null away from those surfaces.
 * @param {any} mode
 * @param {any} state
 * @returns {string|null}
 */
function upcomingGuideLane(mode, state) {
  if (mode === 'screenrate') return 'mainmenu';
  if (mode === 'mainmenu'
    && state?.hub?.screen?.kind === 'character'
    && state?.hub?.screen?.screen?.mode === 0) return 'costume';
  if (mode === 'play'
    && state?.ingame?.menuMode?.driver === 'CharacterMenu'
    && state?.ingame?.menuMode?.screen?.mode === 0) return 'costume';
  return null;
}

/**
 * Warm the first body and tag for an upcoming guide on a relevant surface.
 * ScreenRate prepares the mainmenu guide.
 * The character surface at mode 0 prepares the costume guide.
 * Returns without resolving the art host away from those surfaces.
 * A missing or throwing host or tables reader only skips the warm-up.
 * @param {any} mode
 * @param {any} state
 * @param {any} play
 * @param {any} getArtHost
 * @returns {void}
 */
export function warmRop6UpcomingEntryGuide(mode, state, play, getArtHost) {
  const lane = upcomingGuideLane(mode, state);
  if (!lane || typeof getArtHost !== 'function') return;
  const spec = LANES.find((entry) => entry.lane === lane);
  if (!spec) return;
  try {
    const artHost = getArtHost();
    if (!artHost) return;
    const tables = typeof artHost.tables === 'function'
      ? artHost.tables() : artHost.tables;
    const row = validatedEntryGuideRow(tables, play, spec);
    if (!row) return;
    const firstBody = entryDrawPages(row)[0];
    if (!Number.isInteger(firstBody) || firstBody < 0) return;
    warmModalSprite(artHost, firstBody);
    warmModalSprite(artHost, TAG_SET);
  } catch { /* expected: a refused warm-up only skips the prefetch */ }
}
