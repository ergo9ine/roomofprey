// @ts-check
/**
 * Pack-1 dialogue layout and typewriter-reveal lane (facade).
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

export { keywordSubject, advanceRevealOnce, flatPageItems, advanceRevealWord, advanceRevealStep, slicePageForReveal, showOriginFor } from './dialogue-reveal/reveal-steps.js';
export { createPaintOwner, createPortraitTracker, normalizePlacedFrame, createPlacedSpriteTracker } from './dialogue-reveal/trackers.js';
export { endingStatusText, mapSpriteDraws, placedDrawsForScene } from './dialogue-reveal/placed-draws.js';
export { dialogueKeyOf, laidOutPageText, bgRecordName } from './dialogue-reveal/pages.js';
export { installRop1DialogueRevealLane } from './dialogue-reveal/installer.js';
