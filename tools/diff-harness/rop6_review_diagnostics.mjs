// @ts-check
/**
 * Warm diagnostics validation for Pack 6 review reports.
 *
 * This module validates decoded evidence only.
 * Confined file access and error collection are supplied by the caller.
 * Importing this module defines constants and functions only.
 * @module rop6_review_diagnostics
 */
import { createHash } from 'node:crypto';

/**
 * @typedef {object} DiagnosticIo
 * @property {(rel: string, label: string) => any} readJson confined JSON reader returning undefined after reporting a read failure.
 * @property {(rel: string, label: string) => Buffer | null} readPng confined PNG reader returning null after reporting a read failure.
 * @property {boolean} [cashGuideDismissed] true when the dismissed cashshop capture exists in the confined visual inventory.
 * @property {boolean} [mainmenuGuideDismissed] true when the dismissed mainmenu_rest capture exists in the confined visual inventory.
 * @property {boolean} [collectionGuideDismissed] true when the dismissed collection_main capture exists in the confined visual inventory.
 * @property {(message: string) => void} error validation error collector.
 */

/**
 * Validation failure carrying a trusted fixed message.
 * The reported flag marks failures already sent through a confined reader.
 */
class DiagnosticValidationError extends Error {
  /**
   * @param {string} message fixed validation message.
   * @param {boolean} [reported] true when a confined reader already reported the failure.
   */
  constructor(message, reported = false) {
    super(message);
    this.name = 'DiagnosticValidationError';
    this.reported = reported;
  }
}

/**
 * Throw a validation error unless the condition holds.
 * @param {boolean} condition condition required to hold.
 * @param {string} message fixed validation message.
 * @returns {void}
 */
function check(condition, message) {
  if (!condition) throw new DiagnosticValidationError(message);
}

/**
 * Abort after a confined reader has already reported the failure.
 * @param {string} label fixed label for the unavailable evidence.
 * @returns {never}
 */
function throwReported(label) {
  throw new DiagnosticValidationError(`${label} is unavailable`, true);
}

/** @param {unknown} value value to test. @returns {boolean} true for a plain non array object. */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @param {unknown} value value to test. @returns {boolean} true for a lowercase 64 character hex digest. */
function isLowerSha256(value) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

/** @param {unknown} value value to test. @returns {boolean} true for a nonnegative safe integer. */
function isNonnegativeSafeInteger(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

const SURFACE_WIDTH = 1280;
const SURFACE_HEIGHT = 768;
const DIAGNOSTIC_ELF_SHA256 = Object.freeze({
  theater: '5579f07661438243aa19ca02af8fd28e68f5b6d34eedcb39774edef542ac72a6',
  original: '4a6c17d30ed8ebfd4829195be01f3cae22d259d8664eff9e790a21026aa595d9',
});
const DIAGNOSTIC_VARIANTS = Object.freeze(['theater', 'original']);
const DIAGNOSTIC_WHOLE_REGION = Object.freeze([0, 0, SURFACE_WIDTH, SURFACE_HEIGHT]);
const DIAGNOSTIC_CARD_REGION = Object.freeze([131, 213, 998, 300]);
const DIAGNOSTIC_MODAL_REGION = Object.freeze([121, 119, 1018, 516]);
const DIAGNOSTIC_SHOP_REGION = Object.freeze([866, 94, 198, 198]);
const DIAGNOSTIC_EPISODE_REGIONS = Object.freeze({
  bottom: Object.freeze([0, 531, 1280, 152]),
  percentage: Object.freeze([1196, 4, 74, 30]),
  voice: Object.freeze([0, 687, 820, 81]),
});
const DIAGNOSTIC_MENU_SCREENS = Object.freeze([
  Object.freeze({ id: 'collection_main', formId: 21 }),
  Object.freeze({ id: 'summary_default', formId: 19 }),
  Object.freeze({ id: 'mainmenu_rest', formId: 25 }),
  Object.freeze({ id: 'title_idle', formId: 33 }),
  Object.freeze({ id: 'options_default', formId: 22 }),
]);
/** @type {Map<string, {id: string, formId: number}>} */
const DIAGNOSTIC_MENU_BY_ID = new Map(DIAGNOSTIC_MENU_SCREENS.map((screen) => [screen.id, screen]));
const POPUP_TICKS = Object.freeze([1, 5, 8, 9, 10, 12, 16, 30, 45, 46, 50, 53, 54]);
const POPUP_CASES = Object.freeze([
  Object.freeze({ id: 'ok', nativeOps: 76 }),
  Object.freeze({ id: 'yn', nativeOps: 82 }),
  Object.freeze({ id: 'bronze', nativeOps: 123 }),
  Object.freeze({ id: 'silver', nativeOps: 123 }),
  Object.freeze({ id: 'gold', nativeOps: 123 }),
  Object.freeze({ id: 'points', nativeOps: 164 }),
  Object.freeze({ id: 'cap', nativeOps: 182 }),
  Object.freeze({ id: 'negative', nativeOps: 137 }),
]);
const POPUP_TOTAL_NATIVE_OPS = 1010;

/**
 * @param {any} value value to test.
 * @param {readonly number[]} expected expected region values.
 * @returns {boolean} true for an exact region match.
 */
function diagnosticRegionMatches(value, expected) {
  return Array.isArray(value) && value.length === expected.length
    && value.every((entry, index) => entry === expected[index]);
}

/**
 * Validate the shared header fields of one warm diagnostics document.
 * @param {any} doc parsed diagnostics document.
 * @param {string} expectedFormat expected format value.
 * @param {string} label fixed label for messages.
 * @returns {void}
 */
function checkDiagnosticHeader(doc, expectedFormat, label) {
  check(doc.format === expectedFormat, `${label} format is not ${expectedFormat}`);
  check(doc.status === 'diagnostic-only', `${label} status is not diagnostic-only`);
  check(doc.reference === 'offline guest raster', `${label} reference is malformed`);
  check(diagnosticRegionMatches(doc.viewport, [SURFACE_WIDTH, SURFACE_HEIGHT]), `${label} viewport must be ${SURFACE_WIDTH} by ${SURFACE_HEIGHT}`);
}

/**
 * Verify one declared png image through its canonical confined path.
 * The declared file string is checked but never used for resolution.
 * @param {DiagnosticIo} io confined readers.
 * @param {string} rel canonical relative png path.
 * @param {any} declared declared image value.
 * @param {string} expectedFile expected declared file string.
 * @param {string} label fixed label for messages.
 * @param {boolean} [requireSize] true when declared size fields are required.
 * @returns {any} the validated declared image object.
 */
function checkDeclaredPng(io, rel, declared, expectedFile, label, requireSize = false) {
  check(isPlainObject(declared), `${label} image declaration is malformed`);
  check(declared.file === expectedFile, `${label} image file is malformed`);
  check(isLowerSha256(declared.sha256), `${label} image sha256 is malformed`);
  if (requireSize || 'width' in declared) check(declared.width === SURFACE_WIDTH, `${label} image width is malformed`);
  if (requireSize || 'height' in declared) check(declared.height === SURFACE_HEIGHT, `${label} image height is malformed`);
  const png = io.readPng(rel, label);
  if (png === null || png === undefined) throwReported(label);
  check(createHash('sha256').update(png).digest('hex') === declared.sha256, `${label} image sha256 disagrees with its png`);
  return declared;
}

/**
 * Validate one whole or regional comparison metric.
 * @param {any} metric parsed comparison metric.
 * @param {readonly number[]} expectedRegion expected region values.
 * @param {string} label fixed label for messages.
 * @returns {number} finite ssim value.
 */
function diagnosticSsim(metric, expectedRegion, label) {
  check(isPlainObject(metric), `${label} comparison is malformed`);
  check(metric.width === SURFACE_WIDTH, `${label} comparison width is malformed`);
  check(metric.height === SURFACE_HEIGHT, `${label} comparison height is malformed`);
  check(diagnosticRegionMatches(metric.region, expectedRegion), `${label} comparison region is malformed`);
  check(Number.isFinite(metric.ssim) && metric.ssim >= -1 && metric.ssim <= 1, `${label} comparison ssim is malformed`);
  return metric.ssim;
}

/**
 * Index the two expected variant records by name.
 * @param {any} variants parsed variants value.
 * @param {string} label fixed label for messages.
 * @returns {Map<string, any>} variant map.
 */
function diagnosticVariantMap(variants, label) {
  check(Array.isArray(variants) && variants.length === 2, `${label} variants are malformed`);
  const byName = new Map();
  for (const variant of variants) {
    check(isPlainObject(variant), `${label} variant is malformed`);
    check(variant.name === 'theater' || variant.name === 'original', `${label} variant name is malformed`);
    check(!byName.has(variant.name), `${label} variant ${variant.name} is duplicated`);
    byName.set(variant.name, variant);
    check(variant.elfSha256 === DIAGNOSTIC_ELF_SHA256[variant.name], `${label} variant ${variant.name} elfSha256 is malformed`);
  }
  check(byName.size === 2, `${label} variants are malformed`);
  return byName;
}

/**
 * Build a comparable signature from one diagnostics frame record.
 * @param {any} frame parsed frame record.
 * @param {string} label fixed label for messages.
 * @returns {string} frame signature.
 */
function diagnosticFrameSignature(frame, label) {
  check(isPlainObject(frame), `${label} frame is malformed`);
  check(isNonnegativeSafeInteger(frame.tick), `${label} frame tick is malformed`);
  check(isLowerSha256(frame.opsSha256), `${label} frame opsSha256 is malformed`);
  check(isLowerSha256(frame.pixelsSha256), `${label} frame pixelsSha256 is malformed`);
  for (const field of ['ops', 'rendered', 'skipped', 'nonblackPixels']) {
    check(isNonnegativeSafeInteger(frame[field]), `${label} frame field ${field} is malformed`);
  }
  return JSON.stringify([
    frame.tick, frame.opsSha256, frame.pixelsSha256,
    frame.ops, frame.rendered, frame.skipped, frame.nonblackPixels,
  ]);
}

/**
 * Build frame signatures for one variant and require a final tick of 45.
 * @param {any} variant parsed variant record.
 * @param {string} label fixed label for messages.
 * @returns {string[]} frame signatures.
 */
function diagnosticVariantSignatures(variant, label) {
  check(Array.isArray(variant.frames) && variant.frames.length > 0, `${label} frames are malformed`);
  const signatures = variant.frames.map((frame) => diagnosticFrameSignature(frame, label));
  check(variant.frames[variant.frames.length - 1].tick === 45, `${label} final frame tick must be 45`);
  return signatures;
}

/**
 * Require the theater and original frame signatures of one record to agree.
 * @param {Map<string, any>} byName variant records by name.
 * @param {string} label fixed label for messages.
 * @returns {void}
 */
function checkAgreeingVariants(byName, label) {
  const signatures = DIAGNOSTIC_VARIANTS.map((name) => diagnosticVariantSignatures(byName.get(name), `${label} variant ${name}`));
  check(JSON.stringify(signatures[0]) === JSON.stringify(signatures[1]), `${label} variants disagree`);
}

/**
 * Require divergent variant frames and native images for one cash section.
 * @param {DiagnosticIo} io confined readers.
 * @param {Map<string, any>} byName variant records by name.
 * @param {(name: string) => string} relForVariant canonical native path builder.
 * @param {string} label fixed label for messages.
 * @returns {void}
 */
function checkDivergentVariants(io, byName, relForVariant, label) {
  const signatures = DIAGNOSTIC_VARIANTS.map((name) => diagnosticVariantSignatures(byName.get(name), `${label} variant ${name}`));
  check(JSON.stringify(signatures[0]) !== JSON.stringify(signatures[1]), `${label} variants are not divergent`);
  const declared = DIAGNOSTIC_VARIANTS.map((name) => {
    const rel = relForVariant(name);
    const expectedFile = rel.slice(rel.lastIndexOf('/') + 1);
    return checkDeclaredPng(io, rel, byName.get(name).native, expectedFile, `${label} variant ${name} native`);
  });
  check(declared[0].sha256 !== declared[1].sha256, `${label} native images are not divergent`);
}

/**
 * Build one diagnostic output row from validated values.
 * @param {string} id trusted screen id.
 * @param {number} formId trusted form id.
 * @param {string} variant trusted variant name.
 * @param {boolean} aligned trusted alignment flag.
 * @param {number} ssim validated whole screen ssim.
 * @param {string} nativePath canonical native path.
 * @param {string} webPath canonical web path.
 * @param {Record<string, number>} [extra] extra numeric scores for cashshop rows.
 * @returns {any} diagnostic row.
 */
function diagnosticRow(id, formId, variant, aligned, ssim, nativePath, webPath, extra) {
  return { id, formId, variant, aligned, ssim, native: nativePath, web: webPath, ...extra };
}

/**
 * Validate shared tick records when a menu screen carries them.
 * @param {any} screen parsed menu screen record.
 * @param {string} label fixed label for messages.
 * @returns {void}
 */
function checkSharedTicks(screen, label) {
  if (!('sharedTicks' in screen)) return;
  check(Array.isArray(screen.sharedTicks) && screen.sharedTicks.length > 0, `${label} shared ticks are malformed`);
  for (const entry of screen.sharedTicks) {
    check(isPlainObject(entry), `${label} shared tick is malformed`);
    check(entry.source === 'web trace frame through the shared rasterizer', `${label} shared tick source is malformed`);
    check(isNonnegativeSafeInteger(entry.tick), `${label} shared tick time is malformed`);
    for (const field of ['nativeOps', 'sharedOps', 'sharedRendered', 'sharedSkipped']) {
      check(isNonnegativeSafeInteger(entry[field]), `${label} shared tick field ${field} is malformed`);
    }
    check(entry.sharedSkipped === 0, `${label} shared tick has skips`);
    check(entry.differingPixels === 0 && entry.maxChannelDelta === 0, `${label} shared tick differs from its native frame`);
  }
  check(screen.sharedTicks[screen.sharedTicks.length - 1].tick === 45, `${label} shared tick final time must be 45`);
}

/**
 * Require exact shared card agreement for both variants.
 * @param {any} sharedRaster parsed shared raster record.
 * @param {string} label fixed label for messages.
 * @returns {void}
 */
function checkSharedCards(sharedRaster, label) {
  check(isPlainObject(sharedRaster.cardsByVariant), `${label} shared raster cards are malformed`);
  for (const name of DIAGNOSTIC_VARIANTS) {
    const cards = sharedRaster.cardsByVariant[name];
    check(isPlainObject(cards) && diagnosticRegionMatches(cards.region, DIAGNOSTIC_CARD_REGION)
      && cards.differingPixels === 0 && cards.maxChannelDelta === 0, `${label} shared raster cards ${name} are malformed`);
  }
}

/**
 * Validate the canonical episode tick sidecar against its png bytes.
 * @param {any} doc parsed sidecar value.
 * @param {Buffer} png png file bytes.
 * @param {string} label fixed label for messages.
 * @returns {void}
 */
function checkEpisodeTickSidecar(doc, png, label) {
  check(isPlainObject(doc), `${label} sidecar must be an object`);
  const expectedFields = ['capturedTick', 'entryTick', 'formId', 'format', 'height', 'id', 'sha256', 'tick', 'width'].sort();
  check(JSON.stringify(Object.keys(doc).sort()) === JSON.stringify(expectedFields), `${label} sidecar fields are malformed`);
  const fixedFields = [
    ['format', 'rop6-episode-tick-v1'],
    ['id', 'episode_menu_default'],
    ['formId', 28],
    ['tick', 45],
    ['width', SURFACE_WIDTH],
    ['height', SURFACE_HEIGHT],
  ];
  for (const [field, expected] of fixedFields) check(doc[field] === expected, `${label} ${field} is malformed`);
  check(isNonnegativeSafeInteger(doc.entryTick), `${label} entryTick must be a nonnegative safe integer`);
  check(isNonnegativeSafeInteger(doc.capturedTick), `${label} capturedTick must be a nonnegative safe integer`);
  check(doc.capturedTick - doc.entryTick === 45, `${label} capturedTick minus entryTick must be 45`);
  check(isLowerSha256(doc.sha256), `${label} sha256 must be a lowercase hex digest`);
  check(createHash('sha256').update(png).digest('hex') === doc.sha256, `${label} sha256 disagrees with its png`);
}

/**
 * Read and validate the canonical episode tick pair.
 * @param {DiagnosticIo} io confined readers.
 * @returns {any} validated sidecar object.
 */
function loadEpisodeTickSidecar(io) {
  const label = 'episode tick 45';
  const png = io.readPng('visual/episode_menu_default.tick45.png', label);
  const doc = io.readJson('visual/episode_menu_default.tick45.json', label);
  if (png === null || png === undefined || doc === undefined) throwReported(label);
  checkEpisodeTickSidecar(doc, png, label);
  return doc;
}

/**
 * Validate the episode diagnostics document and build its two rows.
 * @param {DiagnosticIo} io confined readers.
 * @param {any} doc parsed episode diagnostics value.
 * @returns {any[]} diagnostic rows.
 */
function validateEpisodeDiagnostics(io, doc) {
  const label = 'episode diagnostics';
  check(isPlainObject(doc), `${label} must be an object`);
  checkDiagnosticHeader(doc, 'rop6-episode-review-v1', label);
  check(doc.formId === 28, `${label} formId must be 28`);
  check(doc.tick === 45, `${label} tick must be 45`);
  check(isPlainObject(doc.seed) && doc.seed.processTickCalls === 45, `${label} seed processTickCalls must be 45`);
  const byName = diagnosticVariantMap(doc.variants, label);
  check(doc.variantsAgree === true, `${label} variants do not agree`);
  const signatures = DIAGNOSTIC_VARIANTS.map((name) => {
    const variant = byName.get(name);
    return diagnosticFrameSignature({
      tick: doc.tick,
      opsSha256: variant.opsSha256,
      pixelsSha256: variant.pixelsSha256,
      ops: variant.ops,
      rendered: variant.rendered,
      skipped: variant.skipped,
      nonblackPixels: variant.nonblackPixels,
    }, `${label} variant ${name}`);
  });
  check(signatures[0] === signatures[1], `${label} variants disagree`);
  check(isPlainObject(doc.sharedRaster), `${label} shared raster is malformed`);
  check(doc.sharedRaster.source === 'web trace frame through the shared rasterizer', `${label} shared raster source is malformed`);
  for (const field of ['nativeOps', 'sharedOps', 'sharedRendered', 'sharedSkipped']) {
    check(isNonnegativeSafeInteger(doc.sharedRaster[field]), `${label} shared raster field ${field} is malformed`);
  }
  check(doc.sharedRaster.sharedSkipped === 0, `${label} shared raster has skips`);
  check(doc.sharedRaster.differingPixels === 0 && doc.sharedRaster.pixelsOver4 === 0
    && doc.sharedRaster.maxChannelDelta === 0, `${label} shared raster differs from its native frame`);
  checkDeclaredPng(io, 'episode/shared.png', doc.sharedRaster, 'shared.png', `${label} shared`);
  checkDeclaredPng(io, 'episode/native.png', doc.native, 'native.png', `${label} native`);
  checkDeclaredPng(io, 'episode/diff.png', doc.diff, 'diff.png', `${label} diff`);
  checkDeclaredPng(io, 'visual/episode_menu_default.web.png', doc.web, '../visual/episode_menu_default.web.png', `${label} web`, true);
  check(isPlainObject(doc.comparison), `${label} comparison is malformed`);
  const wholeSsim = diagnosticSsim(doc.comparison.whole, DIAGNOSTIC_WHOLE_REGION, `${label} whole`);
  for (const [name, region] of Object.entries(DIAGNOSTIC_EPISODE_REGIONS)) {
    diagnosticSsim(doc.comparison[name], region, `${label} ${name}`);
  }
  check(isPlainObject(doc.alignedBrowser), `${label} aligned browser is malformed`);
  const aligned = doc.alignedBrowser;
  const alignedLabel = `${label} aligned browser`;
  check(aligned.tick === 45, `${alignedLabel} tick must be 45`);
  checkDeclaredPng(io, 'visual/episode_menu_default.tick45.png', aligned, '../visual/episode_menu_default.tick45.png', alignedLabel, true);
  const sidecar = loadEpisodeTickSidecar(io);
  check(aligned.entryTick === sidecar.entryTick && aligned.capturedTick === sidecar.capturedTick, `${alignedLabel} ticks disagree with the tick sidecar`);
  check(aligned.sha256 === sidecar.sha256, `${alignedLabel} sha256 disagrees with the tick sidecar`);
  check(isPlainObject(aligned.comparison), `${alignedLabel} comparison is malformed`);
  const alignedSsim = diagnosticSsim(aligned.comparison.whole, DIAGNOSTIC_WHOLE_REGION, `${alignedLabel} whole`);
  for (const [name, region] of Object.entries(DIAGNOSTIC_EPISODE_REGIONS)) {
    diagnosticSsim(aligned.comparison[name], region, `${alignedLabel} ${name}`);
  }
  return [
    diagnosticRow('episode_menu_default', 28, 'both', false, wholeSsim, 'episode/native.png', 'visual/episode_menu_default.web.png'),
    diagnosticRow('episode_menu_default', 28, 'both', true, alignedSsim, 'episode/native.png', 'visual/episode_menu_default.tick45.png'),
  ];
}

/**
 * Resolve the canonical web path for one diagnostic menu screen.
 * The dismissed guide capture is used for mainmenu_rest and
 * collection_main when the matching guide capture was detected.
 * @param {DiagnosticIo} io confined readers and detection flags.
 * @param {string} id trusted menu screen id.
 * @returns {string} canonical relative web png path.
 */
function menuWebPath(io, id) {
  if (id === 'mainmenu_rest' && io.mainmenuGuideDismissed) {
    return 'visual/mainmenu_rest.dismissed.png';
  }
  if (id === 'collection_main' && io.collectionGuideDismissed) {
    return 'visual/collection_main.dismissed.png';
  }
  return `visual/${id}.web.png`;
}

/**
 * Validate the menus diagnostics document and build its five rows.
 * The web capture for mainmenu_rest and collection_main is the
 * dismissed guide capture when detected and otherwise the first
 * visit web capture.
 * @param {DiagnosticIo} io confined readers.
 * @param {any} doc parsed menus diagnostics value.
 * @returns {any[]} diagnostic rows.
 */
function validateMenuDiagnostics(io, doc) {
  const label = 'menus diagnostics';
  check(isPlainObject(doc), `${label} must be an object`);
  checkDiagnosticHeader(doc, 'rop6-menu-review-v1', label);
  check(Array.isArray(doc.screens) && doc.screens.length === DIAGNOSTIC_MENU_SCREENS.length, `${label} screens are malformed`);
  const seen = new Set();
  const ssimById = new Map();
  for (let index = 0; index < doc.screens.length; index += 1) {
    const screen = doc.screens[index];
    check(isPlainObject(screen), `${label} screen entry ${index} must be an object`);
    const expected = DIAGNOSTIC_MENU_BY_ID.get(screen.id);
    check(expected !== undefined, `${label} screen entry ${index} has an unexpected id`);
    check(!seen.has(screen.id), `${label} screen ${screen.id} is duplicated`);
    seen.add(screen.id);
    const screenLabel = `${label} screen ${screen.id}`;
    check(screen.formId === expected.formId, `${screenLabel} formId is malformed`);
    check(screen.tick === 45, `${screenLabel} tick must be 45`);
    const byName = diagnosticVariantMap(screen.variants, screenLabel);
    check(screen.variantsAgree === true, `${screenLabel} variants do not agree`);
    checkAgreeingVariants(byName, screenLabel);
    checkSharedTicks(screen, screenLabel);
    checkDeclaredPng(io, `menus/${screen.id}.native.png`, screen.native, `${screen.id}.native.png`, `${screenLabel} native`);
    const webPath = menuWebPath(io, screen.id);
    checkDeclaredPng(io, webPath, screen.web, `../${webPath}`, `${screenLabel} web`, true);
    ssimById.set(screen.id, diagnosticSsim(screen.comparison, DIAGNOSTIC_WHOLE_REGION, screenLabel));
  }
  check(seen.size === DIAGNOSTIC_MENU_SCREENS.length, `${label} screens are malformed`);
  return DIAGNOSTIC_MENU_SCREENS.map((expected) => diagnosticRow(
    expected.id,
    expected.formId,
    'both',
    false,
    ssimById.get(expected.id),
    `menus/${expected.id}.native.png`,
    menuWebPath(io, expected.id),
  ));
}

/**
 * Read the cashshop whole and cards and modal scores for one variant.
 * @param {any} doc parsed cashshop diagnostics document.
 * @param {string} variant trusted variant name.
 * @param {string} label fixed label for messages.
 * @returns {{ssim: number, cardsSsim: number, modalSsim: number}} validated scores.
 */
function cashComparisonScores(doc, variant, label) {
  const comparison = isPlainObject(doc.comparison) ? doc.comparison[variant] : undefined;
  return {
    ssim: diagnosticSsim(comparison?.whole, DIAGNOSTIC_WHOLE_REGION, `${label} whole`),
    cardsSsim: diagnosticSsim(comparison?.cards, DIAGNOSTIC_CARD_REGION, `${label} cards`),
    modalSsim: diagnosticSsim(comparison?.modal, DIAGNOSTIC_MODAL_REGION, `${label} modal`),
  };
}

/**
 * Validate the cashshop diagnostics document and build its four rows.
 * @param {DiagnosticIo} io confined readers.
 * @param {any} doc parsed cashshop diagnostics value.
 * @returns {any[]} diagnostic rows.
 */
function validateCashDiagnostics(io, doc) {
  const label = 'cashshop diagnostics';
  check(isPlainObject(doc), `${label} must be an object`);
  checkDiagnosticHeader(doc, 'rop6-cashshop-review-v1', label);
  check(doc.screen === 'cashshop_default', `${label} screen is malformed`);
  check(doc.formId === 26, `${label} formId must be 26`);
  check(doc.tick === 45, `${label} tick must be 45`);
  check(isPlainObject(doc.regions), `${label} regions are malformed`);
  check(diagnosticRegionMatches(doc.regions.cards, DIAGNOSTIC_CARD_REGION), `${label} cards region is malformed`);
  check(diagnosticRegionMatches(doc.regions.modal, DIAGNOSTIC_MODAL_REGION), `${label} modal region is malformed`);
  check(doc.regions.footerLineY === 626, `${label} footer line is malformed`);
  const byName = diagnosticVariantMap(doc.variants, label);
  checkDivergentVariants(io, byName, (name) => `cashshop/${name}.native.png`, label);
  check(isPlainObject(doc.variantAgreement), `${label} variant agreement is malformed`);
  const agreement = doc.variantAgreement;
  check(agreement.footerLineY === 626, `${label} variant agreement footer line is malformed`);
  check(agreement.equalThroughY625 === true, `${label} variants differ at or above the footer line`);
  check(agreement.fullyEqual === false, `${label} variants are not divergent`);
  check(Number.isSafeInteger(agreement.differingPixels) && agreement.differingPixels > 0, `${label} variant agreement differing pixels are malformed`);
  check(agreement.differingAtOrAboveFooterLine === 0 && agreement.differingBeforeFooter === 0, `${label} variants differ at or above the footer line`);
  check(agreement.differingBelowFooterLine === agreement.differingPixels
    && agreement.differingFromFooter === agreement.differingPixels, `${label} variant agreement differing pixels are malformed`);
  check(isPlainObject(doc.sharedRaster), `${label} shared raster is malformed`);
  check(doc.sharedRaster.source === 'web trace frame through the shared rasterizer', `${label} shared raster source is malformed`);
  check(doc.sharedRaster.skipped === 0, `${label} shared raster has skips`);
  checkDeclaredPng(io, 'cashshop/shared.png', doc.sharedRaster, 'shared.png', `${label} shared`);
  checkSharedCards(doc.sharedRaster, label);
  const webPath = io.cashGuideDismissed ? 'visual/cashshop_default.dismissed.png' : 'visual/cashshop_default.web.png';
  checkDeclaredPng(io, webPath, doc.web, '../' + webPath, `${label} web`, true);
  const cashRows = DIAGNOSTIC_VARIANTS.map((name) => {
    const scores = cashComparisonScores(doc, name, `${label} variant ${name}`);
    return diagnosticRow(
      'cashshop_default',
      26,
      name,
      false,
      scores.ssim,
      `cashshop/${name}.native.png`,
      webPath,
      { cardsSsim: scores.cardsSsim, modalSsim: scores.modalSsim },
    );
  });
  const shopLabel = `${label} shop`;
  check(isPlainObject(doc.shop), `${shopLabel} is malformed`);
  const shop = doc.shop;
  check(shop.id === 'shop_default', `${shopLabel} id is malformed`);
  check(shop.formId === 30, `${shopLabel} formId must be 30`);
  check(shop.tick === 45, `${shopLabel} tick must be 45`);
  const shopByName = diagnosticVariantMap(shop.variants, shopLabel);
  checkDivergentVariants(io, shopByName, (name) => `cashshop/shop.${name}.native.png`, shopLabel);
  check(isPlainObject(shop.variantAgreement), `${shopLabel} variant agreement is malformed`);
  const shopAgreement = shop.variantAgreement;
  check(diagnosticRegionMatches(shopAgreement.region, DIAGNOSTIC_SHOP_REGION), `${shopLabel} variant agreement region is malformed`);
  check(shopAgreement.fullyEqual === false, `${shopLabel} variants are not divergent`);
  check(Number.isSafeInteger(shopAgreement.differingPixels) && shopAgreement.differingPixels > 0, `${shopLabel} variant agreement differing pixels are malformed`);
  check(shopAgreement.differingInsideRegion === shopAgreement.differingPixels, `${shopLabel} variant agreement differing pixels are malformed`);
  check(shopAgreement.differingOutsideRegion === 0, `${shopLabel} variants differ outside the agreement region`);
  checkDeclaredPng(io, 'visual/shop_default.web.png', shop.web, '../visual/shop_default.web.png', `${shopLabel} web`, true);
  const shopRows = DIAGNOSTIC_VARIANTS.map((name) => {
    const comparison = isPlainObject(shop.comparison) ? shop.comparison[name] : undefined;
    const ssim = diagnosticSsim(comparison, DIAGNOSTIC_WHOLE_REGION, `${shopLabel} variant ${name} whole`);
    return diagnosticRow('shop_default', 30, name, false, ssim, `cashshop/shop.${name}.native.png`, 'visual/shop_default.web.png');
  });
  return [...cashRows, ...shopRows];
}

/**
 * Validate one decoded document and report a validation failure once.
 * A missing or unreadable document was already reported by the reader.
 * @param {DiagnosticIo} io confined readers and error collector.
 * @param {any} doc decoded document value.
 * @param {(io: DiagnosticIo, doc: any) => any[]} validate document validator.
 * @returns {any[]} diagnostic rows or an empty array on validation failure.
 */
function rowsForDocument(io, doc, validate) {
  if (doc === undefined) return [];
  try {
    return validate(io, doc);
  } catch (err) {
    if (!(err instanceof DiagnosticValidationError)) throw err;
    if (!err.reported) io.error(err.message);
    return [];
  }
}

/**
 * Load and validate the canonical warm diagnostics trio.
 * Every document is attempted so failures stay separate by document.
 * @param {DiagnosticIo} io confined readers and error collector.
 * @returns {any[]} eleven diagnostic rows or an empty array on failure.
 */
export function loadWarmDiagnostics(io) {
  const episodeDoc = io.readJson('episode/episode.json', 'episode diagnostics');
  const menusDoc = io.readJson('menus/menus.json', 'menus diagnostics');
  const cashDoc = io.readJson('cashshop/cashshop.json', 'cashshop diagnostics');
  const episodeRows = rowsForDocument(io, episodeDoc, validateEpisodeDiagnostics);
  const menuRows = rowsForDocument(io, menusDoc, validateMenuDiagnostics);
  const cashRows = rowsForDocument(io, cashDoc, validateCashDiagnostics);
  if (episodeRows.length !== 2 || menuRows.length !== 5 || cashRows.length !== 4) return [];
  return [...episodeRows, ...menuRows, ...cashRows];
}

/**
 * Validate the shared popup header fields and variant totals.
 * @param {any} doc parsed popup diagnostics document.
 * @param {string} label fixed label for messages.
 * @returns {void}
 */
function checkPopupHeader(doc, label) {
  check(doc.format === 'rop6-popup-review-v1', `${label} format is malformed`);
  check(doc.ok === true, `${label} ok flag is not true`);
  check(diagnosticRegionMatches(doc.ticks, POPUP_TICKS), `${label} ticks are malformed`);
  check(isPlainObject(doc.elfSha256) && Object.keys(doc.elfSha256).length === DIAGNOSTIC_VARIANTS.length,
    `${label} elfSha256 is malformed`);
  for (const name of DIAGNOSTIC_VARIANTS) {
    check(doc.elfSha256[name] === DIAGNOSTIC_ELF_SHA256[name], `${label} elfSha256 ${name} is malformed`);
  }
  check(doc.caseCount === POPUP_CASES.length, `${label} caseCount is malformed`);
  check(doc.frameCount === POPUP_CASES.length * POPUP_TICKS.length, `${label} frameCount is malformed`);
  check(doc.totalRawDiffPixels === 0, `${label} totalRawDiffPixels is malformed`);
  check(isPlainObject(doc.nativeOpsByVariant) && Object.keys(doc.nativeOpsByVariant).length === DIAGNOSTIC_VARIANTS.length,
    `${label} nativeOpsByVariant is malformed`);
  for (const name of DIAGNOSTIC_VARIANTS) {
    check(doc.nativeOpsByVariant[name] === POPUP_TOTAL_NATIVE_OPS, `${label} nativeOpsByVariant ${name} is malformed`);
  }
}

/**
 * Validate popup frames in canonical tick order and sum native ops.
 * @param {any} frames parsed popup frame records.
 * @param {string} label fixed label for messages.
 * @returns {number} total native ops across the frames.
 */
function popupFrameOps(frames, label) {
  check(Array.isArray(frames) && frames.length === POPUP_TICKS.length, `${label} frames are malformed`);
  let total = 0;
  frames.forEach((frame, index) => {
    check(isPlainObject(frame), `${label} frame ${index} is malformed`);
    check(frame.tick === POPUP_TICKS[index], `${label} frame ${index} tick is malformed`);
    check(isNonnegativeSafeInteger(frame.nativeOps) && frame.nativeOps > 0, `${label} frame ${index} nativeOps is malformed`);
    check(frame.webOps === frame.nativeOps, `${label} frame ${index} webOps disagrees with nativeOps`);
    check(frame.rawDiffPixels === 0, `${label} frame ${index} rawDiffPixels is malformed`);
    total += frame.nativeOps;
  });
  return total;
}

/**
 * Validate one popup case through its canonical png paths.
 * Paths come from the trusted case id and never from the document.
 * @param {DiagnosticIo} io confined readers.
 * @param {any} record parsed popup case record.
 * @param {{id: string, nativeOps: number}} expected trusted case expectation.
 * @returns {{row: any, nativeSha256: string}} sanitized case row and native png hash.
 */
function checkPopupCase(io, record, expected) {
  const label = `popup diagnostics case ${expected.id}`;
  check(isPlainObject(record), `${label} is malformed`);
  check(record.id === expected.id, `${label} id is malformed`);
  check(record.rawDiffPixels === 0, `${label} rawDiffPixels is malformed`);
  const nativeOps = popupFrameOps(record.frames, label);
  check(nativeOps === expected.nativeOps, `${label} nativeOps total is malformed`);
  const native = checkDeclaredPng(io, `popup/${expected.id}.native.png`,
    { file: record.nativeFile, sha256: record.nativePngSha256 }, `${expected.id}.native.png`, `${label} native`);
  const web = checkDeclaredPng(io, `popup/${expected.id}.web.png`,
    { file: record.webFile, sha256: record.webPngSha256 }, `${expected.id}.web.png`, `${label} web`);
  check(native.sha256 === web.sha256, `${label} native and web png hashes differ`);
  return {
    row: {
      id: expected.id,
      frameCount: POPUP_TICKS.length,
      nativeOps,
      rawDiffPixels: 0,
      native: `popup/${expected.id}.native.png`,
      web: `popup/${expected.id}.web.png`,
    },
    nativeSha256: native.sha256,
  };
}

/**
 * Validate the popup diagnostics document and build its summary.
 * @param {DiagnosticIo} io confined readers.
 * @param {any} doc parsed popup diagnostics document.
 * @returns {any} popup summary object.
 */
function validatePopupDiagnostics(io, doc) {
  const label = 'popup diagnostics';
  check(isPlainObject(doc), `${label} must be an object`);
  checkPopupHeader(doc, label);
  check(Array.isArray(doc.cases) && doc.cases.length === POPUP_CASES.length, `${label} cases are malformed`);
  const checked = POPUP_CASES.map((expected, index) => checkPopupCase(io, doc.cases[index], expected));
  check(new Set(checked.map((entry) => entry.nativeSha256)).size === POPUP_CASES.length,
    `${label} native png hashes are not unique`);
  const nativeOps = checked.reduce((sum, entry) => sum + entry.row.nativeOps, 0);
  check(nativeOps === POPUP_TOTAL_NATIVE_OPS, `${label} nativeOps total is malformed`);
  return {
    caseCount: POPUP_CASES.length,
    frameCount: POPUP_CASES.length * POPUP_TICKS.length,
    nativeOps,
    rawDiffPixels: 0,
    cases: checked.map((entry) => entry.row),
  };
}

/**
 * Load and validate the canonical popup diagnostics document.
 * @param {DiagnosticIo} io confined readers and error collector.
 * @returns {any} popup summary object or null on failure after reporting errors.
 */
export function loadPopupDiagnostics(io) {
  const label = 'popup diagnostics';
  const doc = io.readJson('popup/popup.json', label);
  if (doc === undefined) return null;
  try {
    return validatePopupDiagnostics(io, doc);
  } catch (err) {
    if (!(err instanceof DiagnosticValidationError)) throw err;
    if (!err.reported) io.error(err.message);
    return null;
  }
}
