// @ts-check
/**
 * Dialogue-reveal lane installer.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { createRop1HostState, registerRop1LaneApi } from '../state.js';
import { portraitsTrackerOf, placedTrackerOf } from './shared.js';
import { keywordSubject, advanceRevealOnce, advanceRevealWord, advanceRevealStep, flatPageItems, slicePageForReveal, showOriginFor } from './reveal-steps.js';
import { createPaintOwner, createPortraitTracker, normalizePlacedFrame, createPlacedSpriteTracker } from './trackers.js';
import { endingStatusText, mapSpriteDraws, placedDrawsForScene } from './placed-draws.js';
import { syncPlacedBankFor, dialogueKeyOf, pagesForDialogueFor, laidOutPageText, bgRecordName } from './pages.js';
import { tickDialogueRevealFor } from './typewriter.js';

// ------------------------------ installer --------------------------------

/**
 * Install the Pack-1 dialogue/typewriter lane on `c`. Registers the six
 * stateful host seams plus the pure helpers that other lanes call through
 * `c.api` (policy-bound so an explicit `c.state.policy.value` is honored).
 * @param {any} c
 * @returns {any}
 */
export function installRop1DialogueRevealLane(c) {
  if (!c || typeof c !== 'object') return c;
  if (!c.state) c.state = createRop1HostState();
  portraitsTrackerOf(c);
  placedTrackerOf(c);
  registerRop1LaneApi(c, {
    syncPlacedBank: /** @param {any} snap */ (snap) => syncPlacedBankFor(c, snap),
    dialogueKeyOf,
    pagesForDialogue: /** @param {any} snap @param {any} layout */ (snap, layout) => pagesForDialogueFor(c, snap, layout),
    tickDialogueReveal: /** @param {any} snap @param {any} dialogueAtTickStart @param {any} [ordinaryProceed] */ (snap, dialogueAtTickStart, ordinaryProceed = null) => (
      tickDialogueRevealFor(c, snap, dialogueAtTickStart, ordinaryProceed)
    ),
    laidOutPageText,
    bgRecordName,
    keywordSubject,
    advanceRevealOnce,
    advanceRevealWord,
    advanceRevealStep: /** @param {any} items @param {any} revealed */ (items, revealed) => advanceRevealStep(items, revealed, c),
    flatPageItems,
    slicePageForReveal: /** @param {any} page @param {any} revealed @param {any} [layout] */ (page, revealed, layout = null) => (
      slicePageForReveal(page, revealed, layout, c)
    ),
    showOriginFor,
    createPaintOwner,
    createPortraitTracker,
    normalizePlacedFrame,
    createPlacedSpriteTracker,
    mapSpriteDraws: /** @param {any} layout @param {any} skipped @param {any} tracker @param {any} advanceLog @param {any} clipContext */ (layout, skipped, tracker = null, advanceLog = null, clipContext = null) => (
      mapSpriteDraws(layout, skipped, tracker, advanceLog, c, clipContext)
    ),
    endingStatusText,
    placedDrawsForScene: /** @param {any} skipMap @param {any} sceneLayout @param {any} skipped @param {any} tracker @param {any} clipContext */ (skipMap, sceneLayout, skipped, tracker, clipContext = null) => (
      placedDrawsForScene(skipMap, sceneLayout, skipped, tracker, c, clipContext)
    ),
  });
  return c;
}
