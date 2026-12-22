// @ts-check
/**
 * Pack 6 review aggregation and validation.
 *
 * Importing this module defines constants and functions only.
 * No file is read or written at import time.
 * The exported builder reads one review directory and returns the
 * rop6-review-v1 data object without launching any child process.
 * The command line form writes summary.json and report.html into
 * the same directory and returns a nonzero code when validation
 * fails for any reason.
 *
 * The builder cross checks the two form audits and the full set
 * of 56 form identities.
 * It cross checks the 34 static and 8 event scenarios against the
 * actual native and web trace files and against both strict diff
 * reports.
 * It validates trace image records and files plus the 16 visual
 * screens with gates only for the six named screens.
 * Optional dismissed guide captures for the cashshop and the
 * mainmenu_rest and collection_main menus are validated when present.
 * Live form coverage comes only from live snapshot stack entries.
 * Isolated form images are retained as diagnostic evidence only.
 *
 * Usage runs with a review directory argument named by --dir.
 * @module rop6_review
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

import {
  loadPopupDiagnostics as loadPopupDiagnosticRows,
  loadWarmDiagnostics as loadWarmDiagnosticRows,
} from './rop6_review_diagnostics.mjs';
import { CANONICAL_SCENARIOS, EVENT_SCENARIO_NAMES } from './rop6_ui_diff.mjs';

export const ROP6_REVIEW_FORMAT = 'rop6-review-v1';
export const ROP6_REVIEW_USAGE = [
  'Pack 6 review aggregation and validation',
  'Usage',
  '  node tools/diff-harness/rop6_review.mjs --dir <dir> [--with-diagnostics]',
  '  node tools/diff-harness/rop6_review.mjs --help',
  'Options',
  '  --dir <dir>  Review directory holding every input artifact',
  '  --with-diagnostics  Require warm diagnostics rows and popup review in the summary',
  '  --help, -h   Show this help',
].join('\n');

const FORM_AUDIT_FORMAT = 'rop6-form-audit-v1';
const TRACE_FORMAT = 'rop6-draw-trace-v1';
const DIFF_REPORT_FORMAT = 'rop6-ui-diff-report-v1';
const TRACE_IMAGES_FORMAT = 'rop6-trace-images-v1';
const VISUAL_REPORT_FORMAT = 'rop6-visual-parity-v1';
const LIVE_AUDIT_FORMAT = 'rop6-live-audit-v1';
const SOURCE_FORMAT = 'rop6-source-audit-v1';
const ISOLATED_FORMAT = 'rop6-isolated-images-v1';
const REPLAY_FORMAT = 'rop6-form-replay-v1';
const ISOLATED_WEB_FORMAT = 'rop6-isolated-web-v1';
const ISOLATED_MAX_PIXELS = 983040;
const PNG_MAX_BYTES = 8 * 1024 * 1024;
const POSTBOX_REGION = Object.freeze([121, 119, 1018, 516]);
const SURFACE_WIDTH = 1280;
const SURFACE_HEIGHT = 768;
const FORM_COUNT = 56;
const GATED_SSIM = 0.92;

const STATIC_SCENARIOS = CANONICAL_SCENARIOS;

const EVENT_SCENARIOS = EVENT_SCENARIO_NAMES;

const ALL_SCENARIOS = Object.freeze([...STATIC_SCENARIOS, ...EVENT_SCENARIOS]);
const STATIC_SET = new Set(STATIC_SCENARIOS);
const EVENT_SET = new Set(EVENT_SCENARIOS);
const ALL_SET = new Set(ALL_SCENARIOS);

const GATED_VISUAL_IDS = Object.freeze([
  'screenrate_default',
  'theater_story_default',
  'theater_scene_default',
  'theater_storage_default',
  'theater_board_default',
  'postbox_default',
]);

const DIAGNOSTIC_VISUAL_IDS = Object.freeze([
  'title_idle',
  'mainmenu_rest',
  'episode_menu_default',
  'options_default',
  'shop_default',
  'cashshop_default',
  'costume_character_default',
  'collection_main',
  'summary_default',
  'ingame_hud',
]);

const EXPECTED_VISUAL_IDS = Object.freeze([...GATED_VISUAL_IDS, ...DIAGNOSTIC_VISUAL_IDS]);
const GATED_SET = new Set(GATED_VISUAL_IDS);
const EXPECTED_VISUAL_SET = new Set(EXPECTED_VISUAL_IDS);
const DISMISSED_MENU_GUIDE_IDS = Object.freeze(['mainmenu_rest', 'collection_main']);

const AUDIT_COUNT_FIELDS = Object.freeze([
  'controls',
  'registered',
  'probes',
  'layoutMismatches',
  'hitMismatches',
  'treeMismatches',
  'spriteParts',
  'spriteMismatches',
]);

const AUDIT_MISMATCH_FIELDS = Object.freeze([
  'layoutMismatches',
  'hitMismatches',
  'treeMismatches',
  'spriteMismatches',
]);

const DIFF_SUMMARY_FIELDS = Object.freeze([
  'scenariosTotal',
  'scenariosOk',
  'scenariosFailed',
  'scenariosBlocked',
  'totalDiagnostics',
  'matchedOps',
  'fieldMismatches',
  'missingNativeOps',
  'extraWebOps',
  'zOrderSwaps',
  'missedInputsNative',
  'missedInputsWeb',
  'missedInputs',
]);

const SCENARIO_SUMMARY_FIELDS = Object.freeze([
  'framesNative',
  'framesWeb',
  'opsNative',
  'opsWeb',
  'matchedOps',
  'totalDiagnostics',
  'missedInputsNative',
  'missedInputsWeb',
  'missedInputs',
]);

const TRACE_IMAGE_INT_FIELDS = Object.freeze([
  'rawDiffPixels',
  'nativeSkipped',
  'webSkipped',
  'nativeOps',
  'webOps',
  'nativePixels',
  'webPixels',
]);

const LAYOUT_NUMERIC_FIELDS = Object.freeze([
  'depth',
  'kind',
  'id16',
  'idWord',
  'x',
  'y',
  'w',
  'h',
  'childCount',
  'offset',
]);

/**
 * @typedef {object} ReviewContext
 * @property {string[]} errors collected validation messages.
 */

/**
 * @param {unknown} value value to test.
 * @returns {boolean} true for a plain non array object.
 */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value value to test.
 * @returns {boolean} true for a nonnegative integer.
 */
function isNonnegInt(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * @param {unknown} value value to test.
 * @returns {boolean} true for a finite number.
 */
function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * @param {string} parent resolved parent directory.
 * @param {string} child resolved child path.
 * @returns {boolean} true when the child stays inside the parent.
 */
function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/**
 * @param {ReviewContext} ctx review context.
 * @param {string} message fixed validation message.
 * @returns {void}
 */
function pushError(ctx, message) {
  ctx.errors.push(message);
}

/**
 * Resolve the review directory or throw on caller misuse.
 * @param {string} dir review directory supplied by the caller.
 * @returns {string} resolved real directory path.
 */
/** @typedef {Error & {reviewInputError: boolean}} ReviewInputError */

/**
 * @param {string} message fixed input error message.
 * @returns {ReviewInputError} tagged input error.
 */
function reviewInputError(message) {
  return Object.assign(new Error(message), { reviewInputError: true });
}

function resolveReviewDir(dir) {
  if (typeof dir !== 'string' || dir.trim() === '') {
    throw Object.assign(new TypeError('review directory must be a non-empty string'), { reviewInputError: true });
  }
  let real = null;
  try {
    real = fs.realpathSync(path.resolve(dir));
  } catch {
    throw reviewInputError('review directory is missing or unreadable');
  }
  let stat = null;
  try {
    stat = fs.statSync(real);
  } catch {
    throw reviewInputError('review directory is missing or unreadable');
  }
  if (!stat.isDirectory()) throw reviewInputError('review directory is not a folder');
  return real;
}

/**
 * Read one JSON file confined inside the review directory.
 * @param {string} base resolved review directory.
 * @param {string} rel relative path built from fixed or whitelisted parts.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @returns {any} parsed JSON value or undefined on failure.
 */
function readConfinedJson(base, rel, label, ctx) {
  const abs = path.join(base, rel);
  let real = null;
  try {
    real = fs.realpathSync(abs);
  } catch {
    pushError(ctx, `${label} is missing`);
    return undefined;
  }
  if (!isInside(base, real)) {
    pushError(ctx, `${label} resolves outside the review directory`);
    return undefined;
  }
  try {
    if (!fs.statSync(real).isFile()) throw new Error('not a file');
    return JSON.parse(fs.readFileSync(real, 'utf8'));
  } catch {
    pushError(ctx, `${label} is malformed`);
    return undefined;
  }
}

/**
 * Require one regular file confined inside the review directory.
 * @param {string} base resolved review directory.
 * @param {string} rel relative path built from fixed or whitelisted parts.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @returns {string | null} resolved real path or null when missing or outside.
 */
function confinedRealPath(base, rel, label, ctx) {
  let real = null;
  try {
    real = fs.realpathSync(path.join(base, rel));
  } catch {
    pushError(ctx, `${label} is missing`);
    return null;
  }
  if (!isInside(base, real)) {
    pushError(ctx, `${label} resolves outside the review directory`);
    return null;
  }
  return real;
}

/**
 * Validate png chunk structure, CRC values, and expected dimensions.
 * @param {Buffer} buffer complete png file bytes.
 * @param {{width: number, height: number}} expectedSize expected dimensions.
 * @returns {boolean} true for a structurally valid png.
 */
function isValidPng(buffer, expectedSize) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (buffer.length < 8 || signature.some((byte, index) => buffer[index] !== byte)) return false;
  let offset = 8;
  let seenIdat = false;
  let seenIend = false;
  let chunkIndex = 0;
  while (!seenIend) {
    if (offset + 12 > buffer.length) return false;
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataEnd = offset + 8 + length;
    if (!/^[A-Za-z]{4}$/.test(type) || dataEnd + 4 > buffer.length) return false;
    if ((crc32(buffer.subarray(offset + 4, dataEnd)) >>> 0) !== buffer.readUInt32BE(dataEnd)) return false;
    if (chunkIndex === 0) {
      if (type !== 'IHDR' || length !== 13) return false;
      if (buffer.readUInt32BE(offset + 8) !== expectedSize.width) return false;
      if (buffer.readUInt32BE(offset + 12) !== expectedSize.height) return false;
    } else if (type === 'IHDR') {
      return false;
    }
    if (type === 'IDAT' && length > 0) seenIdat = true;
    if (type === 'IEND') {
      if (length !== 0) return false;
      seenIend = true;
    }
    offset = dataEnd + 4;
    chunkIndex += 1;
  }
  return seenIdat && offset === buffer.length;
}

/**
 * Read one bounded png file confined inside the review directory.
 * @param {string} base resolved review directory.
 * @param {string} rel relative path.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @param {{width: number, height: number}} [expectedSize] expected png size.
 * @returns {Buffer | null} file bytes or null on failure.
 */
function readBoundedPng(base, rel, label, ctx, expectedSize = { width: SURFACE_WIDTH, height: SURFACE_HEIGHT }) {
  const real = confinedRealPath(base, rel, label, ctx);
  if (real === null) return null;
  try {
    const stat = fs.statSync(real);
    if (!stat.isFile() || stat.size > PNG_MAX_BYTES) throw new Error('invalid png');
    const buffer = fs.readFileSync(real);
    if (buffer.length > PNG_MAX_BYTES || !isValidPng(buffer, expectedSize)) throw new Error('invalid png');
    return buffer;
  } catch {
    pushError(ctx, `${label} is not a valid png at its expected size`);
    return null;
  }
}

/**
 * Require a png file at an expected size inside the review directory.
 * The complete bounded file is structurally validated.
 * @param {string} base resolved review directory.
 * @param {string} rel relative path.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @param {{width: number, height: number}} [expectedSize] expected png size.
 * @returns {boolean} true for a valid png header.
 */
function requirePngFile(base, rel, label, ctx, expectedSize = { width: SURFACE_WIDTH, height: SURFACE_HEIGHT }) {
  return readBoundedPng(base, rel, label, ctx, expectedSize) !== null;
}

/**
 * List one directory confined inside the review directory.
 * @param {string} base resolved review directory.
 * @param {string} rel relative directory path.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @returns {string[] | null} entry names or null on failure.
 */
function listConfinedDir(base, rel, label, ctx) {
  const abs = path.join(base, rel);
  let real = null;
  try {
    real = fs.realpathSync(abs);
  } catch {
    pushError(ctx, `${label} is missing`);
    return null;
  }
  if (!isInside(base, real)) {
    pushError(ctx, `${label} resolves outside the review directory`);
    return null;
  }
  try {
    if (!fs.statSync(real).isDirectory()) throw new Error('not a folder');
    return fs.readdirSync(real);
  } catch {
    pushError(ctx, `${label} is malformed`);
    return null;
  }
}

/**
 * @param {unknown} value value to test.
 * @returns {boolean} true for a 64 character hex digest.
 */
function isSha256(value) {
  return typeof value === 'string' && /^[0-9a-fA-F]{64}$/.test(value);
}

/**
 * @param {unknown} value value to test.
 * @returns {boolean} true for a lowercase 64 character hex digest.
 */
function isLowerSha256(value) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

const SOURCE_HASH_FIELDS = Object.freeze([
  'gameuiContainerSha256',
  'spriteContainerSha256',
  'gameuiInfoSha256',
  'formsSha256',
  'spriteInfoSha256',
  'spriteSetsSha256',
  'referencedSpriteSetsSha256',
  'fontSha256',
  'offlinePackSha256',
  'localOfflinePackSha256',
]);

/**
 * Build the output source object without any input paths.
 * Only validated scalar counts and digests are retained.
 * @param {Record<string, any>} source parsed source document.
 * @param {Record<string, any> | null} counts source counts object.
 * @param {Record<string, any> | null} hashes source hashes object.
 * @returns {Record<string, any>} sanitized source object.
 */
function sanitizedSource(source, counts, hashes) {
  const out = {};
  for (const field of ['format', 'ok', 'formCount', 'spriteCount', 'controlCount']) {
    if (field in source) out[field] = source[field];
  }
  for (const field of ['referencedSpriteCount', 'spriteReferenceCount']) {
    if (isNonnegInt(source[field])) out[field] = source[field];
  }
  if (counts !== null) {
    out.counts = {};
    for (const [key, value] of Object.entries(counts)) {
      if (isNonnegInt(value)) out.counts[key] = value;
    }
  }
  if (hashes !== null) {
    out.hashes = {};
    for (const field of SOURCE_HASH_FIELDS) {
      if (isSha256(hashes[field])) out.hashes[field] = hashes[field];
    }
  }
  if (isPlainObject(source.coverage)) {
    out.coverage = {};
    for (const [key, value] of Object.entries(source.coverage)) {
      if (typeof value === 'string') out.coverage[key] = value;
    }
  }
  return out;
}

/**
 * Validate the source provenance document against the form audits.
 * @param {any} source parsed source.json value.
 * @param {ReviewContext} ctx review context.
 * @param {any[]} variantTotals totals objects from the two audits.
 * @returns {any} sanitized source object or null.
 */
function validateSource(source, ctx, variantTotals) {
  if (source === undefined) return null;
  if (!isPlainObject(source)) {
    pushError(ctx, 'source.json must be an object');
    return null;
  }
  if (source.format !== SOURCE_FORMAT) {
    pushError(ctx, `source.json format is not ${SOURCE_FORMAT}`);
  }
  if (source.ok !== true) {
    pushError(ctx, 'source.json ok flag is not true');
  }
  if (source.formCount !== FORM_COUNT) {
    pushError(ctx, `source.json formCount must be ${FORM_COUNT}`);
  }
  const counts = isPlainObject(source.counts) ? source.counts : null;
  if (counts === null) {
    pushError(ctx, 'source.json counts must be an object');
  } else {
    if (counts.forms !== FORM_COUNT) {
      pushError(ctx, `source.json counts forms must be ${FORM_COUNT}`);
    }
    if (!isNonnegInt(counts.controls)) {
      pushError(ctx, 'source.json counts controls must be a nonnegative integer');
    }
    if (!isNonnegInt(counts.spriteSetsVerified)) {
      pushError(ctx, 'source.json counts spriteSetsVerified must be a nonnegative integer');
    }
    if ('spriteArchiveSets' in counts && counts.spriteArchiveSets !== counts.spriteSetsVerified) {
      pushError(ctx, 'source.json sprite archive sets disagree with verified sets');
    }
  }
  if (!isNonnegInt(source.spriteCount)) {
    pushError(ctx, 'source.json spriteCount must be a nonnegative integer');
  } else if (counts !== null && counts.spriteSetsVerified !== source.spriteCount) {
    pushError(ctx, 'source.json spriteCount disagrees with counts spriteSetsVerified');
  }
  if (!isNonnegInt(source.controlCount)) {
    pushError(ctx, 'source.json controlCount must be a nonnegative integer');
  } else {
    if (counts !== null && counts.controls !== source.controlCount) {
      pushError(ctx, 'source.json counts controls disagrees with controlCount');
    }
    for (const totals of variantTotals) {
      if (isPlainObject(totals) && isNonnegInt(totals.controls) && totals.controls !== source.controlCount) {
        pushError(ctx, 'source.json controlCount disagrees with a form audit totals controls');
      }
    }
  }
  for (const field of ['referencedSpriteCount', 'spriteReferenceCount']) {
    if (field in source && !isNonnegInt(source[field])) {
      pushError(ctx, `source.json field ${field} must be a nonnegative integer`);
    }
  }
  const hashes = isPlainObject(source.hashes) ? source.hashes : null;
  if (hashes === null) {
    pushError(ctx, 'source.json hashes must be an object');
  } else {
    for (const field of ['formsSha256', 'spriteSetsSha256']) {
      if (!isSha256(hashes[field])) {
        pushError(ctx, `source.json hashes ${field} must be a sha256 hex digest`);
      }
    }
  }
  return sanitizedSource(source, counts, hashes);
}

/**
 * Check typed fields that may be present on one layout row.
 * @param {Record<string, any>} row layout row.
 * @returns {boolean} true when every present field has a valid type.
 */
function layoutRowTypesValid(row) {
  for (const field of LAYOUT_NUMERIC_FIELDS) {
    if (field in row && !isFiniteNumber(row[field])) return false;
  }
  if ('regIndex' in row && row.regIndex !== null && !Number.isInteger(row.regIndex)) return false;
  if ('name' in row && row.name !== null && typeof row.name !== 'string') return false;
  if ('visible' in row && row.visible !== null && typeof row.visible !== 'boolean') return false;
  if ('touchable' in row && row.touchable !== null && typeof row.touchable !== 'boolean') return false;
  return true;
}

/**
 * Validate one form audit document and index its rows by form id.
 * @param {any} doc parsed audit document.
 * @param {string} expectedVariant expected variant name.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @returns {{ok: boolean, totals: any, rowsById: Map<number, any>}} variant result.
 */
function validateAudit(doc, expectedVariant, label, ctx) {
  const rowsById = new Map();
  const fallbackTotals = isPlainObject(doc) && isPlainObject(doc.totals) ? doc.totals : null;
  if (doc === undefined) return { ok: false, totals: null, rowsById };
  if (!isPlainObject(doc)) {
    pushError(ctx, `${label} must be an object`);
    return { ok: false, totals: null, rowsById };
  }
  let valid = true;
  const fail = (message) => {
    valid = false;
    pushError(ctx, message);
  };
  if (doc.format !== FORM_AUDIT_FORMAT) fail(`${label} format is not ${FORM_AUDIT_FORMAT}`);
  if (doc.variant !== expectedVariant) fail(`${label} variant does not match its file`);
  if (!isPlainObject(doc.surface) || doc.surface.width !== SURFACE_WIDTH
    || doc.surface.height !== SURFACE_HEIGHT) {
    fail(`${label} surface must be ${SURFACE_WIDTH} by ${SURFACE_HEIGHT}`);
  }
  if (typeof doc.ok !== 'boolean') fail(`${label} ok flag must be a boolean`);

  /** @type {Record<string, number> | null} */
  let totals = null;
  if (!isPlainObject(doc.totals)) {
    fail(`${label} totals must be an object`);
  } else {
    totals = {};
    for (const field of ['forms', ...AUDIT_COUNT_FIELDS]) {
      if (!isNonnegInt(doc.totals[field])) fail(`${label} totals field ${field} must be a nonnegative integer`);
      else totals[field] = doc.totals[field];
    }
    if (Object.keys(totals).length !== AUDIT_COUNT_FIELDS.length + 1) {
      totals = null;
    } else if (totals.forms !== FORM_COUNT) {
      fail(`${label} totals forms must be ${FORM_COUNT}`);
    }
  }

  if (!Array.isArray(doc.forms)) {
    fail(`${label} forms must be an array`);
    return { ok: false, totals: totals ?? fallbackTotals, rowsById };
  }

  const sums = Object.fromEntries(AUDIT_COUNT_FIELDS.map((field) => [field, 0]));
  let sumsComplete = true;
  for (let index = 0; index < doc.forms.length; index += 1) {
    const row = doc.forms[index];
    if (!isPlainObject(row)) {
      fail(`${label} form row ${index} must be an object`);
      sumsComplete = false;
      continue;
    }
    const formId = row.formId;
    if (!Number.isInteger(formId) || formId < 1 || formId > FORM_COUNT) {
      fail(`${label} form row ${index} has an invalid form id`);
      sumsComplete = false;
      continue;
    }
    if (rowsById.has(formId)) {
      fail(`${label} repeats form ${formId}`);
      continue;
    }
    rowsById.set(formId, row);
    if ('driver' in row && row.driver !== null && typeof row.driver !== 'string') {
      fail(`${expectedVariant} form ${formId} driver is malformed`);
    }
    if ('verdict' in row && typeof row.verdict !== 'string') {
      fail(`${expectedVariant} form ${formId} verdict is malformed`);
    }
    for (const field of AUDIT_COUNT_FIELDS) {
      if (!isNonnegInt(row[field])) {
        fail(`${expectedVariant} form ${formId} field ${field} must be a nonnegative integer`);
        sumsComplete = false;
      } else {
        sums[field] += row[field];
      }
    }
    if (isNonnegInt(row.controls) && isNonnegInt(row.registered) && row.registered > row.controls) {
      fail(`${expectedVariant} form ${formId} registered exceeds controls`);
    }
    if (!Array.isArray(row.layout)) {
      fail(`${expectedVariant} form ${formId} layout must be an array`);
    } else {
      if (isNonnegInt(row.controls) && row.layout.length !== row.controls) {
        fail(`${expectedVariant} form ${formId} layout length disagrees with controls`);
      }
      for (let rowIndex = 0; rowIndex < row.layout.length; rowIndex += 1) {
        const layoutRow = row.layout[rowIndex];
        if (!isPlainObject(layoutRow) || !layoutRowTypesValid(layoutRow)) {
          fail(`${expectedVariant} form ${formId} layout row ${rowIndex} is malformed`);
        }
      }
    }
    if (!Array.isArray(row.mismatches) || row.mismatches.some((entry) => !isPlainObject(entry))) {
      fail(`${expectedVariant} form ${formId} mismatches must be an array of objects`);
    }
    if (Array.isArray(row.mismatches) && row.mismatches.length > 0
      && (doc.ok === true || AUDIT_MISMATCH_FIELDS.every((field) => row[field] === 0))) {
      fail(`${expectedVariant} form ${formId} has non-empty mismatches despite claiming no mismatches`);
    }
  }
  if (rowsById.size !== FORM_COUNT) {
    fail(`${label} must carry forms 1 to 56 exactly once`);
  }
  if (totals !== null && sumsComplete) {
    for (const field of AUDIT_COUNT_FIELDS) {
      if (totals[field] !== sums[field]) fail(`${label} totals field ${field} disagrees with form rows`);
    }
  }

  const countedMismatches = totals !== null
    && AUDIT_MISMATCH_FIELDS.some((field) => typeof totals[field] === 'number' && totals[field] > 0);
  if (doc.ok === true && countedMismatches) {
    fail(`${expectedVariant} form audit claims ok with counted mismatches`);
  }
  if (doc.ok === false && totals !== null && !countedMismatches && valid) {
    fail(`${expectedVariant} form audit ok flag disagrees with zero mismatch totals`);
  }
  if (countedMismatches) {
    pushError(ctx, `${expectedVariant} form audit counted mismatches`);
  }
  const rowsClean = [...rowsById.values()].every((row) => AUDIT_MISMATCH_FIELDS
    .every((field) => row[field] === 0));
  const ok = valid && doc.ok === true && totals !== null && !countedMismatches && rowsClean
    && rowsById.size === FORM_COUNT;
  return { ok, totals: totals ?? fallbackTotals, rowsById };
}

/**
 * Validate one trace document and summarize only counts and forms.
 * Operation records are counted here and never retained in the result.
 * @param {any} doc parsed trace document.
 * @param {string} side side name of native or web.
 * @param {string} scenario whitelisted scenario name.
 * @param {string} group group name of static or events.
 * @param {ReviewContext} ctx review context.
 * @returns {any} trace summary info or null.
 */
function validateTrace(doc, side, scenario, group, ctx) {
  const label = `${side} trace ${scenario}`;
  if (doc === undefined) return null;
  if (!isPlainObject(doc)) {
    pushError(ctx, `${label} must be an object`);
    return null;
  }
  if (doc.format !== TRACE_FORMAT) pushError(ctx, `${label} format is not ${TRACE_FORMAT}`);
  if (doc.scenario !== scenario) pushError(ctx, `${label} scenario identity mismatch`);
  if (side === 'native') {
    if (doc.source !== 'native-unicorn') pushError(ctx, `${label} source is not native-unicorn`);
  } else if (typeof doc.source !== 'string' || doc.source === '') {
    pushError(ctx, `${label} source is missing`);
  }
  if (doc.status !== 'ok') pushError(ctx, `${label} status is not ok`);
  if (!Array.isArray(doc.viewport) || doc.viewport.length !== 2
    || doc.viewport[0] !== SURFACE_WIDTH || doc.viewport[1] !== SURFACE_HEIGHT) {
    pushError(ctx, `${label} viewport must be ${SURFACE_WIDTH} by ${SURFACE_HEIGHT}`);
  }
  const expectedMode = group === 'events' ? 'event-timeline' : 'form-probe';
  if ('mode' in doc && doc.mode !== expectedMode) pushError(ctx, `${label} mode mismatch`);
  if (!Array.isArray(doc.frames) || doc.frames.length === 0) {
    pushError(ctx, `${label} frames must be a non-empty array`);
    return { framesCount: 0, opsPerFrame: [], formsPerFrame: [], webFormsPresent: false };
  }
  const opsPerFrame = [];
  const formsPerFrame = [];
  let webFormsPresent = true;
  doc.frames.forEach((frame, frameIndex) => {
    if (!isPlainObject(frame)) {
      pushError(ctx, `${label} frame ${frameIndex} must be an object`);
      opsPerFrame.push(-1);
      formsPerFrame.push([]);
      return;
    }
    if (!Array.isArray(frame.ops)) {
      pushError(ctx, `${label} frame ${frameIndex} ops must be an array`);
      opsPerFrame.push(-1);
    } else {
      opsPerFrame.push(frame.ops.length);
    }
    if ('viewport' in frame && (!Array.isArray(frame.viewport) || frame.viewport.length !== 2
      || frame.viewport[0] !== SURFACE_WIDTH || frame.viewport[1] !== SURFACE_HEIGHT)) {
      pushError(ctx, `${label} frame ${frameIndex} viewport mismatch`);
    }
    const formsOmitted = side === 'web' && !('forms' in frame);
    if (formsOmitted) webFormsPresent = false;
    if (!formsOmitted && !Array.isArray(frame.forms)) {
      pushError(ctx, `${label} frame ${frameIndex} forms must be an array`);
      formsPerFrame.push([]);
      return;
    }
    const forms = formsOmitted ? [] : frame.forms;
    let formsValid = true;
    for (const formId of forms) {
      if (!Number.isInteger(formId)) formsValid = false;
      else if (formId > FORM_COUNT) formsValid = false;
    }
    if (!formsValid) pushError(ctx, `${label} frame ${frameIndex} forms are malformed`);
    formsPerFrame.push(forms.slice());
  });
  return { framesCount: doc.frames.length, opsPerFrame, formsPerFrame, webFormsPresent };
}

/**
 * Check that one trace folder holds exactly the expected scenario files.
 * @param {string[]} entries directory entry names.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @returns {void}
 */
function checkScenarioFiles(entries, label, ctx) {
  const names = entries.filter((name) => name.endsWith('.json')).sort();
  const expected = ALL_SCENARIOS.map((name) => `${name}.json`).sort();
  const matches = names.length === expected.length && names.every((name, index) => name === expected[index]);
  if (!matches) pushError(ctx, `${label} folder must contain exactly the expected scenario files`);
}

/**
 * Load and cross check every native and web trace pair.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {{nativeInfo: Map<string, any>, webInfo: Map<string, any>}} trace info maps.
 */
function loadTraces(base, ctx) {
  const nativeEntries = listConfinedDir(base, 'native', 'native trace folder', ctx);
  if (nativeEntries !== null) checkScenarioFiles(nativeEntries, 'native trace', ctx);
  const webEntries = listConfinedDir(base, 'web', 'web trace folder', ctx);
  if (webEntries !== null) checkScenarioFiles(webEntries, 'web trace', ctx);

  const nativeInfo = new Map();
  const webInfo = new Map();
  for (const scenario of ALL_SCENARIOS) {
    const group = EVENT_SET.has(scenario) ? 'events' : 'static';
    const nativeDoc = readConfinedJson(base, `native/${scenario}.json`, `native trace ${scenario}`, ctx);
    const webDoc = readConfinedJson(base, `web/${scenario}.json`, `web trace ${scenario}`, ctx);
    const native = validateTrace(nativeDoc, 'native', scenario, group, ctx);
    const web = validateTrace(webDoc, 'web', scenario, group, ctx);
    if (native !== null) nativeInfo.set(scenario, native);
    if (web !== null) webInfo.set(scenario, web);
    if (native === null || web === null) continue;
    if (native.framesCount !== web.framesCount) {
      pushError(ctx, `trace ${scenario} frame counts differ between native and web`);
      continue;
    }
    if (web.webFormsPresent) {
      for (let frameIndex = 0; frameIndex < native.framesCount; frameIndex += 1) {
        const nativeForms = native.formsPerFrame[frameIndex] ?? [];
        const webForms = web.formsPerFrame[frameIndex] ?? [];
        const same = nativeForms.length === webForms.length
          && nativeForms.every((formId, index) => formId === webForms[index]);
        if (!same) pushError(ctx, `trace ${scenario} frame ${frameIndex} forms differ between native and web`);
      }
    }
  }
  return { nativeInfo, webInfo };
}

/**
 * Collect scenario names per form from native frame forms.
 * Only positive form ids contribute and duplicate ids collapse.
 * @param {Map<string, any>} nativeInfo native trace info by scenario.
 * @param {readonly string[]} scenarios canonical scenario order.
 * @returns {Map<number, string[]>} scenario names by form id.
 */
function collectFormScenarios(nativeInfo, scenarios) {
  const byForm = new Map();
  for (let formId = 1; formId <= FORM_COUNT; formId += 1) byForm.set(formId, []);
  for (const scenario of scenarios) {
    const info = nativeInfo.get(scenario);
    if (!info) continue;
    const present = new Set();
    for (const forms of info.formsPerFrame) {
      for (const formId of forms) {
        if (Number.isInteger(formId) && formId >= 1 && formId <= FORM_COUNT) present.add(formId);
      }
    }
    for (const formId of present) byForm.get(formId).push(scenario);
  }
  return byForm;
}

/**
 * Validate one strict diff report against the actual trace files.
 * @param {any} doc parsed diff report.
 * @param {string} group group name of static or events.
 * @param {Map<string, any>} nativeInfo native trace info by scenario.
 * @param {Map<string, any>} webInfo web trace info by scenario.
 * @param {ReviewContext} ctx review context.
 * @returns {any} report summary object or null.
 */
function validateDiffReport(doc, group, nativeInfo, webInfo, ctx) {
  const label = group === 'events' ? 'events diff report' : 'static diff report';
  const expectedNames = group === 'events' ? EVENT_SCENARIOS : STATIC_SCENARIOS;
  const expectedSet = group === 'events' ? EVENT_SET : STATIC_SET;
  if (doc === undefined) return null;
  if (!isPlainObject(doc)) {
    pushError(ctx, `${label} must be an object`);
    return null;
  }
  if (doc.format !== DIFF_REPORT_FORMAT) pushError(ctx, `${label} format is not ${DIFF_REPORT_FORMAT}`);
  if (doc.traceFormat !== TRACE_FORMAT) pushError(ctx, `${label} trace format is not ${TRACE_FORMAT}`);
  if (doc.strict !== true) pushError(ctx, `${label} strict flag is not true`);
  if (doc.coordTol !== 0) pushError(ctx, `${label} coordinate tolerance is not exact`);
  if (doc.effectiveAlphaTol !== 0 || ('alphaTol' in doc && doc.alphaTol !== 0)) pushError(ctx, `${label} alpha tolerance is not exact`);
  if (doc.rejectMissedInputs !== true) pushError(ctx, `${label} missed inputs are not rejected`);
  if (doc.reportOnly !== false) pushError(ctx, `${label} report only flag is not false`);
  const expectedAllEvents = group === 'events';
  if (doc.allEvents !== expectedAllEvents) pushError(ctx, `${label} all events flag mismatch`);
  if (doc.requireEvents !== expectedAllEvents) pushError(ctx, `${label} require events flag mismatch`);

  let summary = null;
  if (!isPlainObject(doc.summary)) {
    pushError(ctx, `${label} summary must be an object`);
  } else {
    summary = doc.summary;
    for (const field of DIFF_SUMMARY_FIELDS) {
      if (!isNonnegInt(summary[field])) pushError(ctx, `${label} summary field ${field} must be a nonnegative integer`);
    }
    if (isNonnegInt(summary.scenariosTotal) && summary.scenariosTotal !== expectedNames.length) {
      pushError(ctx, `${label} summary scenario total must be ${expectedNames.length}`);
    }
    if (isNonnegInt(summary.scenariosOk) && summary.scenariosOk !== expectedNames.length) {
      pushError(ctx, `${label} summary scenarios ok must be ${expectedNames.length}`);
    }
    if (summary.scenariosFailed !== 0 || summary.scenariosBlocked !== 0) {
      pushError(ctx, `${label} summary has failed or blocked scenarios`);
    }
    if (summary.totalDiagnostics !== 0) pushError(ctx, `${label} summary has diagnostics`);
    if (summary.matchedOps === 0) pushError(ctx, `${label} summary matched ops must be positive`);
    for (const field of ['fieldMismatches', 'missingNativeOps', 'extraWebOps', 'zOrderSwaps', 'missedInputsNative', 'missedInputsWeb', 'missedInputs']) {
      if (isNonnegInt(summary[field]) && summary[field] > 0) {
        pushError(ctx, `${label} summary field ${field} must be zero`);
      }
    }
    if (!isPlainObject(summary.byCategory)) {
      pushError(ctx, `${label} summary byCategory must be an object`);
    } else {
      let categorySum = 0;
      let categoriesValid = true;
      for (const value of Object.values(summary.byCategory)) {
        if (!isNonnegInt(value)) categoriesValid = false;
        else categorySum += value;
      }
      if (!categoriesValid) pushError(ctx, `${label} summary byCategory counts must be nonnegative integers`);
      else if (categorySum !== summary.totalDiagnostics) pushError(ctx, `${label} summary byCategory total disagrees with diagnostics`);
      else if (categorySum > 0) pushError(ctx, `${label} summary byCategory has nonzero counts`);
    }
  }

  const matchedByScenario = new Map();
  if (!Array.isArray(doc.scenarios)) {
    pushError(ctx, `${label} scenarios must be an array`);
  } else {
    if (doc.scenarios.length !== expectedNames.length) {
      pushError(ctx, `${label} scenarios must list ${expectedNames.length} entries`);
    }
    const seen = new Set();
    let matchedSum = 0;
    let matchedSumComplete = true;
    doc.scenarios.forEach((entry, index) => {
      if (!isPlainObject(entry)) {
        pushError(ctx, `${label} scenario entry ${index} must be an object`);
        matchedSumComplete = false;
        return;
      }
      const scenario = entry.scenario;
      if (typeof scenario !== 'string' || !expectedSet.has(scenario)) {
        pushError(ctx, `${label} scenario entry ${index} has an unexpected scenario`);
        matchedSumComplete = false;
        return;
      }
      if (seen.has(scenario)) {
        pushError(ctx, `${label} repeats scenario ${scenario}`);
        return;
      }
      seen.add(scenario);
      if (entry.ok !== true) pushError(ctx, `${label} scenario ${scenario} is not ok`);
      if ('blocked' in entry && typeof entry.blocked !== 'boolean') {
        pushError(ctx, `${label} scenario ${scenario} blocked flag is malformed`);
      } else if (entry.blocked === true) {
        pushError(ctx, `${label} scenario ${scenario} is blocked`);
      }
      if (!isPlainObject(entry.summary)) {
        pushError(ctx, `${label} scenario ${scenario} summary must be an object`);
        matchedSumComplete = false;
        return;
      }
      const entrySummary = entry.summary;
      for (const field of SCENARIO_SUMMARY_FIELDS) {
        if (field in entrySummary && !isNonnegInt(entrySummary[field])) {
          pushError(ctx, `${label} scenario ${scenario} summary field ${field} must be a nonnegative integer`);
        }
      }
      if (isNonnegInt(entrySummary.matchedOps)) {
        matchedSum += entrySummary.matchedOps;
        matchedByScenario.set(scenario, entrySummary.matchedOps);
        if ('matchedOps' in entry && entry.matchedOps !== entrySummary.matchedOps) {
          pushError(ctx, `${label} scenario ${scenario} matched ops disagree within the entry`);
        }
      } else {
        matchedSumComplete = false;
      }
      if (isNonnegInt(entrySummary.totalDiagnostics) && entrySummary.totalDiagnostics > 0) {
        pushError(ctx, `${label} scenario ${scenario} has diagnostics`);
      }
      if (['missedInputs', 'missedInputsNative', 'missedInputsWeb']
        .some((field) => isNonnegInt(entrySummary[field]) && entrySummary[field] > 0)) {
        pushError(ctx, `${label} scenario ${scenario} has missed inputs`);
      }
      const native = nativeInfo.get(scenario);
      const web = webInfo.get(scenario);
      if (native && isNonnegInt(entrySummary.framesNative) && entrySummary.framesNative !== native.framesCount) {
        pushError(ctx, `${label} scenario ${scenario} native frame count disagrees with its trace file`);
      }
      if (web && isNonnegInt(entrySummary.framesWeb) && entrySummary.framesWeb !== web.framesCount) {
        pushError(ctx, `${label} scenario ${scenario} web frame count disagrees with its trace file`);
      }
      if (native && isNonnegInt(entrySummary.opsNative)) {
        const actual = native.opsPerFrame.reduce((sum, count) => sum + (count > 0 ? count : 0), 0);
        if (native.opsPerFrame.every((count) => count >= 0) && entrySummary.opsNative !== actual) {
          pushError(ctx, `${label} scenario ${scenario} native op count disagrees with its trace file`);
        }
      }
      if (web && isNonnegInt(entrySummary.opsWeb)) {
        const actual = web.opsPerFrame.reduce((sum, count) => sum + (count > 0 ? count : 0), 0);
        if (web.opsPerFrame.every((count) => count >= 0) && entrySummary.opsWeb !== actual) {
          pushError(ctx, `${label} scenario ${scenario} web op count disagrees with its trace file`);
        }
      }
    });
    if (seen.size !== expectedNames.length) {
      pushError(ctx, `${label} scenarios must list every expected scenario exactly once`);
    }
    if (summary !== null && matchedSumComplete && isNonnegInt(summary.matchedOps)
      && matchedSum !== summary.matchedOps) {
      pushError(ctx, `${label} summary matched ops disagree with scenario entries`);
    }
  }

  if ('summaryTable' in doc) {
    if (!Array.isArray(doc.summaryTable)) {
      pushError(ctx, `${label} summary table must be an array`);
    } else {
      if (doc.summaryTable.length !== expectedNames.length) {
        pushError(ctx, `${label} summary table must list ${expectedNames.length} entries`);
      }
      const tableSeen = new Set();
      doc.summaryTable.forEach((entry, index) => {
        if (!isPlainObject(entry) || typeof entry.scenario !== 'string' || !expectedSet.has(entry.scenario)) {
          pushError(ctx, `${label} summary table entry ${index} is malformed`);
          return;
        }
        if (tableSeen.has(entry.scenario)) pushError(ctx, `${label} summary table repeats scenario ${entry.scenario}`);
        tableSeen.add(entry.scenario);
        if (entry.ok !== true || entry.blocked === true) {
          pushError(ctx, `${label} summary table scenario ${entry.scenario} is not clean`);
        }
        const expectedMatched = matchedByScenario.get(entry.scenario);
        if (expectedMatched !== undefined && entry.matchedOps !== expectedMatched) {
          pushError(ctx, `${label} summary table scenario ${entry.scenario} matched ops disagree`);
        }
      });
    }
  }
  return summary;
}

/**
 * Check one trace image metric number against an inclusive range.
 * @param {any} value metric value.
 * @param {number} min minimum allowed value.
 * @param {number} max maximum allowed value.
 * @returns {boolean} true when the metric is finite and in range.
 */
function metricInRange(value, min, max) {
  return isFiniteNumber(value) && value >= min && value <= max;
}

/**
 * Validate the trace image report against native frames and files.
 * @param {any} doc parsed trace-images.json value.
 * @param {string} base resolved review directory.
 * @param {Map<string, any>} nativeInfo native trace info by scenario.
 * @param {Map<string, any>} webInfo web trace info by scenario.
 * @param {ReviewContext} ctx review context.
 * @returns {any[]} frame records from the report or an empty array.
 */
function validateTraceImages(doc, base, nativeInfo, webInfo, ctx) {
  if (doc === undefined) return [];
  if (!isPlainObject(doc)) {
    pushError(ctx, 'trace-images.json must be an object');
    return [];
  }
  if (doc.format !== TRACE_IMAGES_FORMAT) pushError(ctx, `trace-images.json format is not ${TRACE_IMAGES_FORMAT}`);
  if (!Array.isArray(doc.frames)) {
    pushError(ctx, 'trace-images.json frames must be an array');
    return [];
  }
  const seen = new Set();
  doc.frames.forEach((record, index) => {
    if (!isPlainObject(record)) {
      pushError(ctx, `trace-images frame record ${index} must be an object`);
      return;
    }
    const scenario = record.scenario;
    if (typeof scenario !== 'string' || !ALL_SET.has(scenario)) {
      pushError(ctx, `trace-images frame record ${index} has an unexpected scenario`);
      return;
    }
    if (!isNonnegInt(record.frame)) {
      pushError(ctx, `trace-images scenario ${scenario} record ${index} frame must be a nonnegative integer`);
      return;
    }
    const frame = record.frame;
    const key = `${scenario}:${frame}`;
    if (seen.has(key)) {
      pushError(ctx, `trace-images scenario ${scenario} frame ${frame} is duplicated`);
      return;
    }
    seen.add(key);
    const native = nativeInfo.get(scenario);
    const web = webInfo.get(scenario);
    if (native && frame >= native.framesCount) {
      pushError(ctx, `trace-images scenario ${scenario} frame ${frame} exceeds its native trace`);
      return;
    }
    if (!Array.isArray(record.forms) || record.forms.some((formId) => !Number.isInteger(formId))) {
      pushError(ctx, `trace-images scenario ${scenario} frame ${frame} forms must be integers`);
    } else if (native) {
      const expectedForms = native.formsPerFrame[frame] ?? [];
      const same = record.forms.length === expectedForms.length
        && record.forms.every((formId, formIndex) => formId === expectedForms[formIndex]);
      if (!same) pushError(ctx, `trace-images scenario ${scenario} frame ${frame} forms disagree with its native trace`);
    }
    const stem = `${scenario}.${frame}`;
    const expectedPaths = {
      ref: `trace-images/${stem}.ref.png`,
      web: `trace-images/${stem}.web.png`,
      diff: `trace-images/${stem}.diff.png`,
    };
    let pathsExact = true;
    for (const kind of ['ref', 'web', 'diff']) {
      if (record[kind] !== expectedPaths[kind]) {
        pushError(ctx, `trace-images scenario ${scenario} frame ${frame} ${kind} path is not confined to its expected location`);
        pathsExact = false;
      }
    }
    if (!metricInRange(record.ssim, 0, 1 + 1e-9)) {
      pushError(ctx, `trace-images scenario ${scenario} frame ${frame} ssim is malformed`);
    }
    if (!metricInRange(record.mismatchPct, 0, 100)) {
      pushError(ctx, `trace-images scenario ${scenario} frame ${frame} mismatchPct is malformed`);
    }
    if (!metricInRange(record.rmse, 0, Number.MAX_VALUE)) {
      pushError(ctx, `trace-images scenario ${scenario} frame ${frame} rmse is malformed`);
    }
    for (const field of TRACE_IMAGE_INT_FIELDS) {
      if (!isNonnegInt(record[field])) {
        pushError(ctx, `trace-images scenario ${scenario} frame ${frame} field ${field} must be a nonnegative integer`);
      }
    }
    if (native && isNonnegInt(record.nativeOps) && native.opsPerFrame[frame] !== undefined
      && record.nativeOps !== native.opsPerFrame[frame]) {
      pushError(ctx, `trace-images scenario ${scenario} frame ${frame} native op count disagrees with its trace file`);
    }
    if (web && isNonnegInt(record.webOps) && web.opsPerFrame[frame] !== undefined
      && record.webOps !== web.opsPerFrame[frame]) {
      pushError(ctx, `trace-images scenario ${scenario} frame ${frame} web op count disagrees with its trace file`);
    }
    if (pathsExact) {
      for (const kind of ['ref', 'web', 'diff']) {
        requirePngFile(base, expectedPaths[kind], `trace image ${scenario} frame ${frame} ${kind}`, ctx);
      }
    }
  });

  let expectedComplete = true;
  const expectedFiles = new Set();
  for (const scenario of ALL_SCENARIOS) {
    const native = nativeInfo.get(scenario);
    if (!native) {
      expectedComplete = false;
      continue;
    }
    for (let frame = 0; frame < native.framesCount; frame += 1) {
      if (!seen.has(`${scenario}:${frame}`)) {
        pushError(ctx, `trace-images scenario ${scenario} frame ${frame} record is missing`);
      }
      for (const kind of ['ref', 'web', 'diff']) expectedFiles.add(`${scenario}.${frame}.${kind}.png`);
    }
  }
  if (expectedComplete) {
    checkPngSetExactly(base, 'trace-images', expectedFiles, 'trace-images folder', ctx);
  }
  return doc.frames;
}

/**
 * Validate one decoded episode tick sidecar against its png bytes.
 * @param {Buffer} png png file bytes.
 * @param {any} doc parsed sidecar value.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @returns {boolean} true for a valid sidecar.
 */
function episodeTickSidecarValid(png, doc, label, ctx) {
  if (!isPlainObject(doc)) {
    pushError(ctx, `${label} sidecar must be an object`);
    return false;
  }
  const expectedFields = ['capturedTick', 'entryTick', 'formId', 'format', 'height', 'id', 'sha256', 'tick', 'width'].sort();
  const actualFields = Object.keys(doc).sort();
  const fieldsMatch = actualFields.length === expectedFields.length
    && actualFields.every((field, index) => field === expectedFields[index]);
  if (!fieldsMatch) {
    pushError(ctx, `${label} sidecar fields are malformed`);
    return false;
  }
  let valid = true;
  const fail = (message) => {
    valid = false;
    pushError(ctx, message);
  };
  if (doc.format !== 'rop6-episode-tick-v1') fail(`${label} format is not rop6-episode-tick-v1`);
  if (doc.id !== 'episode_menu_default') fail(`${label} id is not episode_menu_default`);
  if (doc.formId !== 28) fail(`${label} formId must be 28`);
  if (doc.tick !== 45) fail(`${label} tick must be 45`);
  if (doc.width !== SURFACE_WIDTH) fail(`${label} width must be ${SURFACE_WIDTH}`);
  if (doc.height !== SURFACE_HEIGHT) fail(`${label} height must be ${SURFACE_HEIGHT}`);
  const entryOk = Number.isSafeInteger(doc.entryTick) && doc.entryTick >= 0;
  const capturedOk = Number.isSafeInteger(doc.capturedTick) && doc.capturedTick >= 0;
  if (!entryOk) fail(`${label} entryTick must be a nonnegative safe integer`);
  if (!capturedOk) fail(`${label} capturedTick must be a nonnegative safe integer`);
  if (entryOk && capturedOk && doc.capturedTick - doc.entryTick !== 45) {
    fail(`${label} capturedTick minus entryTick must be 45`);
  }
  if (!isLowerSha256(doc.sha256)) {
    fail(`${label} sha256 must be a lowercase hex digest`);
  } else if (createHash('sha256').update(png).digest('hex') !== doc.sha256) {
    fail(`${label} sha256 disagrees with its png`);
  }
  return valid;
}

/**
 * Validate the optional episode tick 45 png and sidecar pair.
 * Both files may be absent as the legacy default.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {boolean} true only for a complete valid pair.
 */
function validateEpisodeTickPair(base, ctx) {
  const label = 'episode tick 45';
  const entries = listConfinedDir(base, 'visual', 'visual folder', ctx);
  if (entries === null) return false;
  const pngName = 'episode_menu_default.tick45.png';
  const jsonName = 'episode_menu_default.tick45.json';
  if (!entries.includes(pngName) && !entries.includes(jsonName)) return false;
  const png = readBoundedPng(base, `visual/${pngName}`, label, ctx);
  const doc = readConfinedJson(base, `visual/${jsonName}`, label, ctx);
  if (png === null || doc === undefined) return false;
  return episodeTickSidecarValid(png, doc, label, ctx);
}

/**
 * Check whether the optional dismissed cash guide png is listed.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {boolean} true when the exact dismissed cash guide entry is present.
 */
function hasDismissedCashGuide(base, ctx) {
  return listConfinedDir(base, 'visual', 'visual folder', ctx)
    ?.includes('cashshop_default.dismissed.png') === true;
}

/**
 * Validate a present dismissed cash guide png.
 * The file must be a bounded png distinct from the first visit png.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {void}
 */
function validateDismissedCashGuide(base, ctx) {
  const label = 'dismissed cash guide';
  const dismissed = readBoundedPng(base, 'visual/cashshop_default.dismissed.png', label, ctx);
  if (dismissed === null) return;
  const firstVisit = readBoundedPng(
    base,
    'visual/cashshop_default.web.png',
    `${label} first visit png`,
    ctx,
  );
  if (firstVisit === null) return;
  if (dismissed.equals(firstVisit)) {
    pushError(ctx, `${label} is byte-identical to the first visit cashshop web png`);
  }
}

/**
 * Check whether an exact dismissed menu guide png is listed.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @param {string} id trusted menu screen id.
 * @returns {boolean} true when the exact dismissed menu guide entry is present.
 */
function hasDismissedMenuGuide(base, ctx, id) {
  return listConfinedDir(base, 'visual', 'visual folder', ctx)
    ?.includes(`${id}.dismissed.png`) === true;
}

/**
 * Validate a present dismissed menu guide png.
 * The file must be a real bounded png distinct from the first visit png.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @param {string} id trusted menu screen id.
 * @returns {void}
 */
function validateDismissedMenuGuide(base, ctx, id) {
  const label = `dismissed ${id} guide`;
  const dismissedRel = `visual/${id}.dismissed.png`;
  let stat = null;
  try {
    stat = fs.lstatSync(path.join(base, dismissedRel));
  } catch {
    stat = null;
  }
  if (stat !== null && stat.isSymbolicLink()) {
    pushError(ctx, `${label} is a symlink`);
    return;
  }
  const dismissed = readBoundedPng(base, dismissedRel, label, ctx);
  if (dismissed === null) return;
  const firstVisit = readBoundedPng(
    base,
    `visual/${id}.web.png`,
    `${label} first visit png`,
    ctx,
  );
  if (firstVisit === null) return;
  if (dismissed.equals(firstVisit)) {
    pushError(ctx, `${label} is byte-identical to the first visit ${id} web png`);
  }
}

/**
 * Validate the visual parity report and its sixteen screen images.
 * @param {any} doc parsed visual report.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {any[]} screen records from the report or an empty array.
 */
function validateVisual(doc, base, ctx) {
  if (doc === undefined) return [];
  if (!isPlainObject(doc)) {
    pushError(ctx, 'visual report must be an object');
    return [];
  }
  if (doc.format !== VISUAL_REPORT_FORMAT) pushError(ctx, `visual report format is not ${VISUAL_REPORT_FORMAT}`);
  if (doc.minSsim !== GATED_SSIM) {
    pushError(ctx, `visual report minSsim must be ${GATED_SSIM}`);
  }
  if (!Array.isArray(doc.viewport) || doc.viewport.length !== 2
    || doc.viewport[0] !== SURFACE_WIDTH || doc.viewport[1] !== SURFACE_HEIGHT) {
    pushError(ctx, `visual report viewport must be ${SURFACE_WIDTH} by ${SURFACE_HEIGHT}`);
  }
  if (doc.deviceScaleFactor !== 1) {
    pushError(ctx, 'visual report deviceScaleFactor must be 1');
  }
  if (!isPlainObject(doc.fontsLoaded) || doc.fontsLoaded.RoP6NanumGothic !== true) {
    pushError(ctx, 'visual report fontsLoaded RoP6NanumGothic must be true');
  }
  if (!isPlainObject(doc.summary)) {
    pushError(ctx, 'visual report summary must be an object');
  } else {
    for (const field of ['total', 'compared', 'captured']) {
      if (doc.summary[field] !== EXPECTED_VISUAL_IDS.length) {
        pushError(ctx, `visual report summary ${field} must be ${EXPECTED_VISUAL_IDS.length}`);
      }
    }
    if (doc.summary.unreachable !== 0) {
      pushError(ctx, 'visual report summary unreachable must be 0');
    }
  }
  if (!Array.isArray(doc.screens)) {
    pushError(ctx, 'visual report screens must be an array');
    return [];
  }
  if (doc.screens.length !== EXPECTED_VISUAL_IDS.length) {
    pushError(ctx, `visual report must list ${EXPECTED_VISUAL_IDS.length} screens`);
  }
  // Keep only supported non-path fields so portable exports carry no machine paths
  const supportedVisualFields = new Set([
    'id',
    'compareRegion',
    'note',
    'status',
    'nonBlackPixels',
    'refNonBlackPixels',
    'ssim',
    'rmse',
    'mismatchPct',
    'diffBbox',
    'dismissedSha256',
    'navigationLog',
    'fontsLoaded',
    'error',
  ]);
  const sanitizedScreens = doc.screens.map((screen) => {
    if (!isPlainObject(screen)) return screen;
    const out = {};
    for (const [field, value] of Object.entries(screen)) {
      if (supportedVisualFields.has(field)) out[field] = value;
    }
    return out;
  });
  const seen = new Set();
  doc.screens.forEach((screen, index) => {
    if (!isPlainObject(screen)) {
      pushError(ctx, `visual screen entry ${index} must be an object`);
      return;
    }
    const id = screen.id;
    if (typeof id !== 'string' || !EXPECTED_VISUAL_SET.has(id)) {
      pushError(ctx, `visual screen entry ${index} has an unexpected id`);
      return;
    }
    if (seen.has(id)) {
      pushError(ctx, `visual screen ${id} is duplicated`);
      return;
    }
    seen.add(id);
    if (screen.status !== 'ok') pushError(ctx, `visual screen ${id} status is not ok`);
    if (!isNonnegInt(screen.nonBlackPixels) || screen.nonBlackPixels === 0) {
      pushError(ctx, `visual screen ${id} nonBlackPixels must be a positive integer`);
    }
    if (!metricInRange(screen.ssim, 0, 1 + 1e-9)) {
      pushError(ctx, `visual screen ${id} ssim is malformed`);
    } else if (GATED_SET.has(id) && screen.ssim < GATED_SSIM) {
      pushError(ctx, `visual gated screen ${id} ssim is below ${GATED_SSIM}`);
    }
    if ('rmse' in screen && screen.rmse !== null && !metricInRange(screen.rmse, 0, Number.MAX_VALUE)) {
      pushError(ctx, `visual screen ${id} rmse is malformed`);
    }
    if ('mismatchPct' in screen && screen.mismatchPct !== null && !metricInRange(screen.mismatchPct, 0, 100)) {
      pushError(ctx, `visual screen ${id} mismatchPct is malformed`);
    }
    if (id === 'episode_menu_default') {
      if (!isNonnegInt(screen.refNonBlackPixels)) {
        pushError(ctx, `visual screen ${id} refNonBlackPixels must be a nonnegative integer`);
      }
    } else if (!isNonnegInt(screen.refNonBlackPixels) || screen.refNonBlackPixels === 0) {
      pushError(ctx, `visual screen ${id} refNonBlackPixels must be a positive integer`);
    }
    const expectedRegion = id === 'postbox_default' ? POSTBOX_REGION : null;
    const regionMatches = expectedRegion === null
      ? screen.compareRegion === null
      : Array.isArray(screen.compareRegion) && screen.compareRegion.length === POSTBOX_REGION.length
        && screen.compareRegion.every((value, index) => value === expectedRegion[index]);
    if (!regionMatches) pushError(ctx, `visual screen ${id} compareRegion is malformed`);
    for (const kind of ['ref', 'web', 'diff']) {
      requirePngFile(base, `visual/${id}.${kind}.png`, `visual image ${id} ${kind}`, ctx);
    }
  });
  for (const id of EXPECTED_VISUAL_IDS) {
    if (!seen.has(id)) pushError(ctx, `visual screen ${id} record is missing`);
  }
  const expected = new Set(EXPECTED_VISUAL_IDS.flatMap((id) => ['ref', 'web', 'diff'].map((kind) => `${id}.${kind}.png`)));
  if (validateEpisodeTickPair(base, ctx)) expected.add('episode_menu_default.tick45.png');
  if (hasDismissedCashGuide(base, ctx)) {
    expected.add('cashshop_default.dismissed.png');
    validateDismissedCashGuide(base, ctx);
  }
  for (const id of DISMISSED_MENU_GUIDE_IDS) {
    if (!hasDismissedMenuGuide(base, ctx, id)) continue;
    expected.add(`${id}.dismissed.png`);
    validateDismissedMenuGuide(base, ctx, id);
  }
  checkPngSetExactly(base, 'visual', expected, 'visual folder', ctx);
  return sanitizedScreens;
}

const EXPECTED_LIVE_SCREENS = Object.freeze([
  Object.freeze({ name: 'title', formIds: Object.freeze([33]) }),
  Object.freeze({ name: 'screenrate', formIds: Object.freeze([31]) }),
  Object.freeze({ name: 'mainmenu', formIds: Object.freeze([25]) }),
  Object.freeze({ name: 'hub-episode', formIds: Object.freeze([28]) }),
]);
/** @type {Map<string, readonly number[]>} */
const EXPECTED_LIVE_BY_NAME = new Map(EXPECTED_LIVE_SCREENS.map((screen) => [screen.name, screen.formIds]));

const EXPECTED_MAINMENU_NODES = Object.freeze([
  Object.freeze({ name: 'm_pnlTouch_PostBoxBtn', rect: Object.freeze({ x: 0, y: 696, w: 212, h: 72 }) }),
  Object.freeze({ name: 'm_pnlTouch_PointBuyBtn', rect: Object.freeze({ x: 746, y: 696, w: 223, h: 72 }) }),
]);

/**
 * Validate the live audit document and collect stack coverage.
 * Coverage comes only from snapshot stack form ids.
 * @param {any} doc parsed live audit document.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {{byForm: Map<number, string[]>, screens: any[]}} live coverage and safe screen summary.
 */
function validateLive(doc, base, ctx) {
  const byForm = new Map();
  for (let formId = 1; formId <= FORM_COUNT; formId += 1) byForm.set(formId, []);
  const summaryScreens = [];
  if (doc === undefined) return { byForm, screens: summaryScreens };
  if (!isPlainObject(doc)) {
    pushError(ctx, 'live audit must be an object');
    return { byForm, screens: summaryScreens };
  }
  if (doc.format !== LIVE_AUDIT_FORMAT) pushError(ctx, `live audit format is not ${LIVE_AUDIT_FORMAT}`);
  if (doc.ok !== true) pushError(ctx, 'live audit ok flag is not true');
  if ('failures' in doc && (!Array.isArray(doc.failures) || doc.failures.length > 0)) {
    pushError(ctx, 'live audit failures must be an empty array');
  }
  validateLivePanelExtras(doc, ctx);
  if (!Array.isArray(doc.screens)) {
    pushError(ctx, 'live audit screens must be an array');
    return { byForm, screens: summaryScreens };
  }
  if (doc.screens.length !== EXPECTED_LIVE_SCREENS.length) {
    pushError(ctx, `live audit must list ${EXPECTED_LIVE_SCREENS.length} screens`);
  }
  const seenNames = new Set();
  doc.screens.forEach((screen, screenIndex) => {
    if (!isPlainObject(screen)) {
      pushError(ctx, `live screen entry ${screenIndex} must be an object`);
      return;
    }
    const name = screen.name;
    if (typeof name !== 'string' || name === '') {
      pushError(ctx, `live screen entry ${screenIndex} name is malformed`);
      return;
    }
    if (seenNames.has(name)) {
      pushError(ctx, `live screen entry ${screenIndex} repeats a screen name`);
      return;
    }
    seenNames.add(name);
    const expectedFormIds = EXPECTED_LIVE_BY_NAME.get(name);
    if (expectedFormIds === undefined) {
      pushError(ctx, `live screen entry ${screenIndex} has an unexpected name`);
      return;
    }
    if (!isPlainObject(screen.snapshot)) {
      pushError(ctx, `live screen entry ${screenIndex} snapshot must be an object`);
      return;
    }
    if ('format' in screen.snapshot && screen.snapshot.format !== 'rop6-ui-audit-v1') {
      pushError(ctx, `live screen entry ${screenIndex} snapshot format is not recognized`);
    }
    const stack = screen.snapshot.stack;
    if (!Array.isArray(stack)) {
      pushError(ctx, `live screen entry ${screenIndex} snapshot stack must be an array`);
      return;
    }
    if (stack.length === 0) {
      pushError(ctx, `live screen entry ${screenIndex} snapshot stack is empty`);
      return;
    }
    if (!Array.isArray(screen.snapshot.targets) || screen.snapshot.targets.length === 0) {
      pushError(ctx, `live screen ${name} snapshot targets must be non-empty`);
    }
    if (!Array.isArray(screen.snapshot.draws) || screen.snapshot.draws.length === 0) {
      pushError(ctx, `live screen ${name} snapshot draws must be non-empty`);
    }
    const pickKey = screen.pickKey;
    const pickMatches = typeof pickKey === 'string' && pickKey !== ''
      && Array.isArray(screen.snapshot.targets)
      && screen.snapshot.targets.some((target) => isPlainObject(target)
        && target.key === pickKey && target.source === 'router'
        && target.visible === true && target.touchable === true);
    if (!pickMatches) {
      pushError(ctx, `live screen ${name} pickKey does not match a visible touchable router target`);
    }
    if (name === 'mainmenu') {
      for (const expectedNode of EXPECTED_MAINMENU_NODES) {
        const rect = expectedNode.rect;
        const nodeMatches = Array.isArray(screen.snapshot.targets)
          && screen.snapshot.targets.some((target) => isPlainObject(target)
            && target.name === expectedNode.name && target.source === 'router'
            && target.visible === true && target.touchable === true
            && isPlainObject(target.rect)
            && target.rect.x === rect.x && target.rect.y === rect.y
            && target.rect.w === rect.w && target.rect.h === rect.h);
        if (!nodeMatches) {
          pushError(ctx, `live screen mainmenu target ${expectedNode.name} is missing or malformed`);
        }
      }
    }
    const present = [];
    const presentSet = new Set();
    const derivedFormIds = [];
    stack.forEach((entry, entryIndex) => {
      if (!isPlainObject(entry)) {
        pushError(ctx, `live screen entry ${screenIndex} stack entry ${entryIndex} must be an object`);
        return;
      }
      const formId = entry.formId;
      if (!Number.isInteger(formId) || formId < 1 || formId > FORM_COUNT) {
        pushError(ctx, `live screen entry ${screenIndex} stack entry ${entryIndex} form id is malformed`);
        return;
      }
      if (typeof entry.source !== 'string' || entry.source === '') {
        pushError(ctx, `live screen entry ${screenIndex} stack entry ${entryIndex} source is malformed`);
      }
      derivedFormIds.push(formId);
      if (!presentSet.has(formId)) {
        presentSet.add(formId);
        present.push(formId);
      }
    });
    const stackMatches = derivedFormIds.length === expectedFormIds.length
      && derivedFormIds.every((formId, index) => formId === expectedFormIds[index]);
    if (!stackMatches) {
      pushError(ctx, `live screen ${name} stack form ids do not match its expected form`);
    }
    if ('stackFormIds' in screen) {
      const published = screen.stackFormIds;
      const publishedMatches = Array.isArray(published) && published.length === derivedFormIds.length
        && published.every((formId, index) => formId === derivedFormIds[index]);
      if (!publishedMatches) {
        pushError(ctx, `live screen ${name} published stackFormIds disagree with its snapshot stack`);
      }
    }
    const pngWidthValid = isNonnegInt(screen.pngWidth)
      && screen.pngWidth >= 1 && screen.pngWidth <= SURFACE_WIDTH;
    const pngHeightValid = isNonnegInt(screen.pngHeight)
      && screen.pngHeight >= 1 && screen.pngHeight <= SURFACE_HEIGHT;
    if (!pngWidthValid) pushError(ctx, `live screen ${name} pngWidth is malformed`);
    if (!pngHeightValid) pushError(ctx, `live screen ${name} pngHeight is malformed`);
    if (screen.png !== `${name}.png`) {
      pushError(ctx, `live screen ${name} png must be its expected file name`);
    } else if (pngWidthValid && pngHeightValid) {
      requirePngFile(base, `live/${screen.png}`, `live screen ${name} image`, ctx, {
        width: screen.pngWidth,
        height: screen.pngHeight,
      });
    }
    summaryScreens.push({
      name,
      png: screen.png === `${name}.png` ? screen.png : null,
      pngWidth: pngWidthValid ? screen.pngWidth : null,
      pngHeight: pngHeightValid ? screen.pngHeight : null,
    });
    for (const formId of present) byForm.get(formId).push(name);
  });
  for (const expectedScreen of EXPECTED_LIVE_SCREENS) {
    if (!seenNames.has(expectedScreen.name)) {
      pushError(ctx, `live screen ${expectedScreen.name} record is missing`);
    }
  }
  return { byForm, screens: summaryScreens };
}

/**
 * Require a folder to hold exactly a set of png file names.
 * @param {string} base resolved review directory.
 * @param {string} relDir relative folder path.
 * @param {Set<string>} expected expected png file names.
 * @param {string} label fixed label for messages.
 * @param {ReviewContext} ctx review context.
 * @returns {void}
 */
function checkPngSetExactly(base, relDir, expected, label, ctx) {
  const entries = listConfinedDir(base, relDir, label, ctx);
  if (entries === null) return;
  const actual = entries.filter((name) => name.endsWith('.png')).sort();
  const expectedSorted = [...expected].sort();
  const matches = actual.length === expectedSorted.length
    && actual.every((name, index) => name === expectedSorted[index]);
  if (!matches) pushError(ctx, `${label} must contain exactly the expected images`);
}

/**
 * Validate live panel and plain plus mobile extras evidence.
 * @param {Record<string, any>} doc parsed live audit document.
 * @param {ReviewContext} ctx review context.
 * @returns {void}
 */
function validateLivePanelExtras(doc, ctx) {
  const panel = doc.panel;
  if (!isPlainObject(panel)) {
    pushError(ctx, 'live panel evidence is missing or malformed');
  } else {
    for (const field of ['toggle', 'overlayPointerEventsNone', 'noInterference', 'exportValid', 'disposal']) {
      if (panel[field] !== true) pushError(ctx, `live panel field ${field} must be true`);
    }
    if (!isNonnegInt(panel.overlayRects) || panel.overlayRects === 0) {
      pushError(ctx, 'live panel overlayRects must be a positive integer');
    }
    if (panel.exportFile !== 'rop6-ui-audit.json') {
      pushError(ctx, 'live panel exportFile is malformed');
    }
  }
  const theaterTabs = isPlainObject(doc.extras) ? doc.extras.theaterTabs : null;
  const expectedTabForms = [43, 44, 45, 46, 43, 47, 43];
  const tabFormsMatch = isPlainObject(theaterTabs) && Array.isArray(theaterTabs.forms)
    && theaterTabs.forms.length === expectedTabForms.length
    && theaterTabs.forms.every((formId, index) => formId === expectedTabForms[index]);
  if (!tabFormsMatch) {
    pushError(ctx, 'live extras theaterTabs forms must be [43,44,45,46,43,47,43]');
  }
  const expectedTabPicks = [
    'm_pnlBottomBar_Touch_SceneBtn',
    'm_pnlBottomBar_Touch_StorageBtn',
    'm_pnlBottomBar_Touch_BoardBtn',
    'm_pnlBottomBar_Touch_StartBtn',
    'm_pnlBottomBar_Touch_OtherBtn',
    'm_pnlBottomBar_Touch_StartBtn',
  ];
  const tabPicksMatch = isPlainObject(theaterTabs) && Array.isArray(theaterTabs.picks)
    && theaterTabs.picks.length === expectedTabPicks.length
    && theaterTabs.picks.every((pick, index) => pick === expectedTabPicks[index]);
  if (!tabPicksMatch) {
    pushError(ctx, 'live extras theaterTabs picks are malformed');
  }
  const extras = isPlainObject(doc.extras) ? doc.extras.plainAndMobile : null;
  if (!isPlainObject(extras)) {
    pushError(ctx, 'live extras plainAndMobile evidence is missing or malformed');
    return;
  }
  const plain = extras.plain;
  if (!isPlainObject(plain)) {
    pushError(ctx, 'live plain evidence is missing or malformed');
  } else {
    if (plain.inspectFlag !== '0') pushError(ctx, 'live plain inspectFlag must be 0');
    for (const field of ['hasAudit', 'hasToggle', 'hasPanel']) {
      if (plain[field] !== false) pushError(ctx, `live plain field ${field} must be false`);
    }
    if (!Array.isArray(plain.requestFailures) || plain.requestFailures.length > 0) {
      pushError(ctx, 'live plain requestFailures must be an empty array');
    }
  }
  const mobile = extras.mobile;
  if (!isPlainObject(mobile)) {
    pushError(ctx, 'live mobile evidence is missing or malformed');
    return;
  }
  if (!isPlainObject(mobile.surface) || mobile.surface.width !== SURFACE_WIDTH
    || mobile.surface.height !== SURFACE_HEIGHT) {
    pushError(ctx, 'live mobile surface must be the design size');
  }
  if (!isNonnegInt(mobile.inputsAfterTap) || mobile.inputsAfterTap === 0) {
    pushError(ctx, 'live mobile inputsAfterTap must be a positive integer');
  }
  for (const field of ['auditPresent', 'panelOpened', 'overlayAligned', 'noOcclusion', 'svgRemovedOnClose']) {
    if (mobile[field] !== true) pushError(ctx, `live mobile field ${field} must be true`);
  }
  if (mobile.overlayDelta !== 0) pushError(ctx, 'live mobile overlayDelta must be 0');
  if (!Array.isArray(mobile.requestFailures) || mobile.requestFailures.length > 0) {
    pushError(ctx, 'live mobile requestFailures must be an empty array');
  }
}

/**
 * @param {unknown} value value to test.
 * @returns {boolean} true for null or four nonnegative integer bounds.
 */
function isValidDiffBbox(value) {
  return value === null || (Array.isArray(value) && value.length === 4 && value.every((entry) => isNonnegInt(entry)));
}

/**
 * Build one sanitized isolated row with expected relative paths.
 * @param {Record<string, any>} entry isolated record.
 * @param {number} formId form id.
 * @returns {Record<string, any>} sanitized diagnostic row.
 */
function sanitizedIsolatedRow(entry, formId) {
  return {
    formId,
    diagnosticOnly: true,
    painted: isNonnegInt(entry.painted) ? entry.painted : null,
    visibleSprites: isNonnegInt(entry.visibleSprites) ? entry.visibleSprites : null,
    ops: isNonnegInt(entry.ops) ? entry.ops : null,
    skipped: isNonnegInt(entry.skipped) ? entry.skipped : null,
    nativePixels: isNonnegInt(entry.nativePixels) ? entry.nativePixels : null,
    webPixels: isNonnegInt(entry.webPixels) ? entry.webPixels : null,
    ...(isNonnegInt(entry.rawDiffPixels) && entry.rawDiffPixels <= ISOLATED_MAX_PIXELS
      ? { rawDiffPixels: entry.rawDiffPixels }
      : {}),
    ssim: isFiniteNumber(entry.ssim) ? entry.ssim : null,
    mismatchPct: isFiniteNumber(entry.mismatchPct) ? entry.mismatchPct : null,
    rmse: isFiniteNumber(entry.rmse) ? entry.rmse : null,
    diffBbox: isValidDiffBbox(entry.diffBbox) ? entry.diffBbox : null,
    ref: `isolated/${formId}.ref.png`,
    web: `isolated/${formId}.web.png`,
    diff: `isolated/${formId}.diff.png`,
  };
}

/**
 * Validate isolated web paint evidence against the image records.
 * @param {string} base resolved review directory.
 * @param {Map<number, any>} imagesById sanitized isolated rows by form id.
 * @param {ReviewContext} ctx review context.
 * @returns {void}
 */
function checkIsolatedWeb(base, imagesById, ctx) {
  const doc = readConfinedJson(base, 'isolated/web.json', 'isolated web report', ctx);
  if (doc === undefined) return;
  if (!isPlainObject(doc)) {
    pushError(ctx, 'isolated web report must be an object');
    return;
  }
  if (doc.format !== ISOLATED_WEB_FORMAT) {
    pushError(ctx, `isolated web report format is not ${ISOLATED_WEB_FORMAT}`);
  }
  if (!Array.isArray(doc.forms)) {
    pushError(ctx, 'isolated web report forms must be an array');
    return;
  }
  if (doc.forms.length !== FORM_COUNT) {
    pushError(ctx, `isolated web report must list ${FORM_COUNT} forms`);
  }
  const intFields = [
    'painted', 'visibleSprites', 'ops', 'width', 'height',
    'nonBlackPixels', 'nonBlack', 'imagesLoaded', 'imagesRequested', 'drawableSkips',
  ];
  const seen = new Set();
  doc.forms.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      pushError(ctx, `isolated web form record ${index} must be an object`);
      return;
    }
    const formId = entry.formId;
    if (!Number.isInteger(formId) || formId < 1 || formId > FORM_COUNT) {
      pushError(ctx, `isolated web form record ${index} has an invalid form id`);
      return;
    }
    if (seen.has(formId)) {
      pushError(ctx, `isolated web form ${formId} is duplicated`);
      return;
    }
    seen.add(formId);
    const prefix = `isolated web form ${formId}`;
    for (const field of intFields) {
      if (!isNonnegInt(entry[field])) {
        pushError(ctx, `${prefix} field ${field} must be a nonnegative integer`);
      }
    }
    if (isNonnegInt(entry.width) && entry.width !== SURFACE_WIDTH) {
      pushError(ctx, `${prefix} width must be ${SURFACE_WIDTH}`);
    }
    if (isNonnegInt(entry.height) && entry.height !== SURFACE_HEIGHT) {
      pushError(ctx, `${prefix} height must be ${SURFACE_HEIGHT}`);
    }
    for (const field of ['sets', 'spriteSets']) {
      if (!Array.isArray(entry[field]) || entry[field].some((value) => !isNonnegInt(value))) {
        pushError(ctx, `${prefix} field ${field} must be an array of nonnegative integers`);
      }
    }
    if (!Array.isArray(entry.missing) || entry.missing.length > 0) {
      pushError(ctx, `${prefix} missing must be an empty array`);
    }
    if (!Array.isArray(entry.setErrors) || entry.setErrors.length > 0) {
      pushError(ctx, `${prefix} setErrors must be an empty array`);
    }
    if (entry.error) pushError(ctx, `${prefix} has a paint error`);
    if (entry.web !== `isolated/${formId}.web.png`) {
      pushError(ctx, `${prefix} web path is not its expected relative path`);
    }
    const image = imagesById.get(formId);
    if (!image) return;
    for (const field of ['painted', 'visibleSprites']) {
      if (isNonnegInt(image[field]) && entry[field] !== image[field]) {
        pushError(ctx, `${prefix} ${field} count disagrees with its isolated image record`);
      }
    }
    if (isNonnegInt(entry.nonBlackPixels) && isNonnegInt(image.webPixels)
      && entry.nonBlackPixels !== image.webPixels) {
      pushError(ctx, `${prefix} nonBlackPixels disagrees with its isolated image record`);
    }
  });
  for (let formId = 1; formId <= FORM_COUNT; formId += 1) {
    if (!seen.has(formId)) pushError(ctx, `isolated web form ${formId} record is missing`);
  }
}

/**
 * Validate the isolated diagnostic image report for all 56 forms.
 * Metric values are checked for validity only and never gated.
 * @param {any} doc parsed isolated images report.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {Map<number, any>} sanitized isolated rows by form id.
 */
function validateIsolated(doc, base, ctx) {
  const byId = new Map();
  if (doc === undefined) return byId;
  if (!isPlainObject(doc)) {
    pushError(ctx, 'isolated images report must be an object');
    return byId;
  }
  if (doc.format !== ISOLATED_FORMAT) {
    pushError(ctx, `isolated images report format is not ${ISOLATED_FORMAT}`);
  }
  if (!Array.isArray(doc.forms)) {
    pushError(ctx, 'isolated images report forms must be an array');
    return byId;
  }
  if (doc.forms.length !== FORM_COUNT) {
    pushError(ctx, `isolated images report must list ${FORM_COUNT} forms`);
  }
  doc.forms.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      pushError(ctx, `isolated form record ${index} must be an object`);
      return;
    }
    const formId = entry.formId;
    if (!Number.isInteger(formId) || formId < 1 || formId > FORM_COUNT) {
      pushError(ctx, `isolated form record ${index} has an invalid form id`);
      return;
    }
    if (byId.has(formId)) {
      pushError(ctx, `isolated form ${formId} is duplicated`);
      return;
    }
    const prefix = `isolated diagnostic form ${formId}`;
    for (const field of ['painted', 'visibleSprites', 'ops', 'skipped', 'nativePixels', 'webPixels']) {
      if (!isNonnegInt(entry[field])) {
        pushError(ctx, `${prefix} field ${field} must be a nonnegative integer`);
      }
    }
    if ('rawDiffPixels' in entry
      && (!isNonnegInt(entry.rawDiffPixels) || entry.rawDiffPixels > ISOLATED_MAX_PIXELS)) {
      pushError(ctx, `${prefix} rawDiffPixels is malformed`);
    }
    if (!metricInRange(entry.ssim, -1 - 1e-9, 1 + 1e-9)) {
      pushError(ctx, `${prefix} ssim is malformed`);
    }
    if (!metricInRange(entry.mismatchPct, 0, 100)) {
      pushError(ctx, `${prefix} mismatchPct is malformed`);
    }
    if (!metricInRange(entry.rmse, 0, Number.MAX_VALUE)) {
      pushError(ctx, `${prefix} rmse is malformed`);
    }
    if (!isValidDiffBbox(entry.diffBbox)) pushError(ctx, `${prefix} diffBbox is malformed`);
    let pathsExact = true;
    for (const kind of ['ref', 'web', 'diff']) {
      if (entry[kind] !== `isolated/${formId}.${kind}.png`) {
        pushError(ctx, `${prefix} ${kind} path is not its expected relative path`);
        pathsExact = false;
      }
    }
    if (pathsExact) {
      for (const kind of ['ref', 'web', 'diff']) {
        requirePngFile(base, `isolated/${formId}.${kind}.png`, `isolated image form ${formId} ${kind}`, ctx);
      }
    }
    byId.set(formId, sanitizedIsolatedRow(entry, formId));
  });
  checkIsolatedWeb(base, byId, ctx);
  for (let formId = 1; formId <= FORM_COUNT; formId += 1) {
    if (!byId.has(formId)) pushError(ctx, `isolated diagnostic form ${formId} record is missing`);
  }
  const expectedFiles = new Set();
  for (let formId = 1; formId <= FORM_COUNT; formId += 1) {
    for (const kind of ['ref', 'web', 'diff', 'arm', 'armdiff']) expectedFiles.add(`${formId}.${kind}.png`);
  }
  checkPngSetExactly(base, 'isolated', expectedFiles, 'isolated folder', ctx);
  return byId;
}

/**
 * Validate the exact isolated replay proof for all 56 forms.
 * Nonzero raw channel differences fail closed for every form.
 * @param {any} doc parsed isolated replay report.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {Map<number, any>} sanitized replay rows by form id.
 */
function validateReplay(doc, base, ctx) {
  const byId = new Map();
  if (doc === undefined) return byId;
  if (!isPlainObject(doc)) {
    pushError(ctx, 'isolated replay report must be an object');
    return byId;
  }
  if (doc.format !== REPLAY_FORMAT) {
    pushError(ctx, `isolated replay report format is not ${REPLAY_FORMAT}`);
  }
  if (doc.ok !== true) pushError(ctx, 'isolated replay report ok flag is not true');
  if (!Array.isArray(doc.variants) || doc.variants.length !== 2
    || doc.variants[0] !== 'original' || doc.variants[1] !== 'theater') {
    pushError(ctx, 'isolated replay report variants must be original then theater');
  }
  if (!Array.isArray(doc.forms)) {
    pushError(ctx, 'isolated replay report forms must be an array');
    return byId;
  }
  if (doc.forms.length !== FORM_COUNT) {
    pushError(ctx, `isolated replay report must list ${FORM_COUNT} forms`);
  }
  doc.forms.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      pushError(ctx, `isolated replay form record ${index} must be an object`);
      return;
    }
    const formId = entry.formId;
    if (!Number.isInteger(formId) || formId < 1 || formId > FORM_COUNT) {
      pushError(ctx, `isolated replay form record ${index} has an invalid form id`);
      return;
    }
    if (byId.has(formId)) {
      pushError(ctx, `isolated replay form ${formId} is duplicated`);
      return;
    }
    const prefix = `isolated replay form ${formId}`;
    for (const field of ['ops', 'scaled', 'rotated', 'rawDiffPixels', 'maxChannelDiff']) {
      if (!isNonnegInt(entry[field])) {
        pushError(ctx, `${prefix} field ${field} must be a nonnegative integer`);
      }
    }
    if (isNonnegInt(entry.ops) && isNonnegInt(entry.scaled) && entry.scaled > entry.ops) {
      pushError(ctx, `${prefix} scaled exceeds ops`);
    }
    if (isNonnegInt(entry.ops) && isNonnegInt(entry.rotated) && entry.rotated > entry.ops) {
      pushError(ctx, `${prefix} rotated exceeds ops`);
    }
    if (isNonnegInt(entry.rawDiffPixels) && entry.rawDiffPixels > ISOLATED_MAX_PIXELS) {
      pushError(ctx, `${prefix} rawDiffPixels exceeds the full frame pixel count`);
    }
    if (isNonnegInt(entry.maxChannelDiff) && entry.maxChannelDiff > 255) {
      pushError(ctx, `${prefix} maxChannelDiff exceeds the channel range`);
    }
    if (isNonnegInt(entry.rawDiffPixels) && isNonnegInt(entry.maxChannelDiff)
      && (entry.rawDiffPixels > 0 || entry.maxChannelDiff > 0)) {
      pushError(ctx, `${prefix} raw diff is nonzero`);
    }
    for (const kind of ['arm', 'armdiff']) {
      if (entry[kind] !== `isolated/${formId}.${kind}.png`) {
        pushError(ctx, `${prefix} ${kind} path is not its expected relative path`);
      }
    }
    const buffers = {};
    for (const kind of ['arm', 'armdiff', 'web']) {
      buffers[kind] = readBoundedPng(
        base,
        `isolated/${formId}.${kind}.png`,
        `isolated replay image form ${formId} ${kind}`,
        ctx,
      );
    }
    if (!isPlainObject(entry.sha256)) {
      pushError(ctx, `${prefix} sha256 must be an object`);
    } else {
      for (const kind of ['arm', 'armdiff', 'web']) {
        const claimed = entry.sha256[kind];
        if (!isLowerSha256(claimed)) {
          pushError(ctx, `${prefix} sha256 ${kind} must be a lowercase hex digest`);
        } else if (buffers[kind] !== null
          && createHash('sha256').update(buffers[kind]).digest('hex') !== claimed) {
          pushError(ctx, `${prefix} sha256 ${kind} disagrees with its published png`);
        }
      }
    }
    byId.set(formId, {
      formId,
      ops: isNonnegInt(entry.ops) ? entry.ops : null,
      scaled: isNonnegInt(entry.scaled) ? entry.scaled : null,
      rotated: isNonnegInt(entry.rotated) ? entry.rotated : null,
      rawDiffPixels: isNonnegInt(entry.rawDiffPixels) ? entry.rawDiffPixels : null,
      maxChannelDiff: isNonnegInt(entry.maxChannelDiff) ? entry.maxChannelDiff : null,
      sha256: {
        arm: isLowerSha256(entry.sha256?.arm) ? entry.sha256.arm : null,
        armdiff: isLowerSha256(entry.sha256?.armdiff) ? entry.sha256.armdiff : null,
        web: isLowerSha256(entry.sha256?.web) ? entry.sha256.web : null,
      },
      arm: `isolated/${formId}.arm.png`,
      armdiff: `isolated/${formId}.armdiff.png`,
    });
  });
  for (let formId = 1; formId <= FORM_COUNT; formId += 1) {
    if (!byId.has(formId)) pushError(ctx, `isolated replay form ${formId} record is missing`);
  }
  return byId;
}

/**
 * Cross check sprite part counts across audits and isolated records.
 * @param {Map<number, any>} theaterRows theater rows by form id.
 * @param {Map<number, any>} originalRows original rows by form id.
 * @param {Map<number, any>} isolatedByForm isolated rows by form id.
 * @param {Map<number, any>} replayByForm replay rows by form id.
 * @param {ReviewContext} ctx review context.
 * @returns {void}
 */
function checkSpriteParts(theaterRows, originalRows, isolatedByForm, replayByForm, ctx) {
  for (let formId = 1; formId <= FORM_COUNT; formId += 1) {
    const theater = theaterRows.get(formId);
    const original = originalRows.get(formId);
    const isolated = isolatedByForm.get(formId);
    const replay = replayByForm.get(formId);
    if (isNonnegInt(theater?.spriteParts) && isNonnegInt(original?.spriteParts)
      && theater.spriteParts !== original.spriteParts) {
      pushError(ctx, `form ${formId} spriteParts disagree between theater and original audits`);
    }
    if (isNonnegInt(theater?.spriteParts) && isNonnegInt(isolated?.ops)
      && theater.spriteParts !== isolated.ops) {
      pushError(ctx, `form ${formId} spriteParts disagree with isolated ops`);
    }
    if (isNonnegInt(original?.spriteParts) && isNonnegInt(isolated?.ops)
      && original.spriteParts !== isolated.ops) {
      pushError(ctx, `form ${formId} original spriteParts disagree with isolated ops`);
    }
    if (isNonnegInt(theater?.spriteParts) && isNonnegInt(replay?.ops)
      && theater.spriteParts !== replay.ops) {
      pushError(ctx, `form ${formId} spriteParts disagree with replay ops`);
    }
    if (isNonnegInt(original?.spriteParts) && isNonnegInt(replay?.ops)
      && original.spriteParts !== replay.ops) {
      pushError(ctx, `form ${formId} original spriteParts disagree with replay ops`);
    }
  }
}

/**
 * Assemble per form rows from the theater audit and coverage maps.
 * @param {Map<number, any>} theaterRows theater audit rows by form id.
 * @param {Map<number, any>} originalRows original audit rows by form id.
 * @param {any} coverage static and event and live and isolated maps.
 * @returns {any[]} assembled form rows in form id order.
 */
function buildFormRows(theaterRows, originalRows, coverage) {
  const forms = [];
  for (let formId = 1; formId <= FORM_COUNT; formId += 1) {
    const row = theaterRows.get(formId);
    if (!row) continue;
    const original = originalRows.get(formId);
    forms.push({
      ...row,
      static: [...(coverage.staticByForm.get(formId) ?? [])],
      events: [...(coverage.eventsByForm.get(formId) ?? [])],
      live: [...(coverage.liveByForm.get(formId) ?? [])],
      original: {
        layoutMismatches: Number.isInteger(original?.layoutMismatches) ? original.layoutMismatches : null,
        hitMismatches: Number.isInteger(original?.hitMismatches) ? original.hitMismatches : null,
        treeMismatches: Number.isInteger(original?.treeMismatches) ? original.treeMismatches : null,
        spriteParts: Number.isInteger(original?.spriteParts) ? original.spriteParts : null,
        spriteMismatches: Number.isInteger(original?.spriteMismatches) ? original.spriteMismatches : null,
      },
      isolated: coverage.isolatedByForm.get(formId) ?? null,
      replay: coverage.replayByForm.get(formId) ?? null,
    });
  }
  return forms;
}

/**
 * Build confined diagnostic readers for this review directory.
 * One reader set serves the warm rows and the popup review.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {any} confined diagnostic readers.
 */
function diagnosticIo(base, ctx) {
  return {
    readJson: (rel, label) => readConfinedJson(base, rel, label, ctx),
    readPng: (rel, label) => readBoundedPng(base, rel, label, ctx),
    error: (message) => pushError(ctx, message),
    cashGuideDismissed: hasDismissedCashGuide(base, ctx),
    mainmenuGuideDismissed: hasDismissedMenuGuide(base, ctx, 'mainmenu_rest'),
    collectionGuideDismissed: hasDismissedMenuGuide(base, ctx, 'collection_main'),
  };
}

/**
 * Load warm and popup diagnostics through one confined reader set.
 * Both loaders run so their validation errors stay independent.
 * @param {string} base resolved review directory.
 * @param {ReviewContext} ctx review context.
 * @returns {{diagnostics: any[], popup: any}} loaded diagnostic results.
 */
function loadDiagnostics(base, ctx) {
  const io = diagnosticIo(base, ctx);
  return {
    diagnostics: loadWarmDiagnosticRows(io),
    popup: loadPopupDiagnosticRows(io),
  };
}

/**
 * Build the internal review result for one directory.
 * @param {string} dir review directory.
 * @param {{withDiagnostics?: boolean}} [options] optional build flags.
 * @returns {{base: string, data: any}} resolved directory and review data.
 */
function buildInternal(dir, { withDiagnostics = false } = {}) {
  if (typeof withDiagnostics !== 'boolean') {
    throw Object.assign(new TypeError('withDiagnostics must be a boolean'), { reviewInputError: true });
  }
  const base = resolveReviewDir(dir);
  /** @type {ReviewContext} */
  const ctx = { errors: [] };

  const sourceDoc = readConfinedJson(base, 'source.json', 'source.json', ctx);

  const theater = validateAudit(
    readConfinedJson(base, 'forms-theater.json', 'theater form audit', ctx),
    'theater',
    'theater form audit',
    ctx,
  );
  const original = validateAudit(
    readConfinedJson(base, 'forms-original.json', 'original form audit', ctx),
    'original',
    'original form audit',
    ctx,
  );
  const source = validateSource(sourceDoc, ctx, [theater.totals, original.totals]);

  const { nativeInfo, webInfo } = loadTraces(base, ctx);
  const staticByForm = collectFormScenarios(nativeInfo, STATIC_SCENARIOS);
  const eventsByForm = collectFormScenarios(nativeInfo, EVENT_SCENARIOS);

  const staticSummary = validateDiffReport(
    readConfinedJson(base, 'static.json', 'static diff report', ctx),
    'static',
    nativeInfo,
    webInfo,
    ctx,
  );
  const eventsSummary = validateDiffReport(
    readConfinedJson(base, 'events.json', 'events diff report', ctx),
    'events',
    nativeInfo,
    webInfo,
    ctx,
  );

  const frames = validateTraceImages(
    readConfinedJson(base, 'trace-images.json', 'trace-images.json', ctx),
    base,
    nativeInfo,
    webInfo,
    ctx,
  );
  const visual = validateVisual(
    readConfinedJson(base, 'visual/report.json', 'visual report', ctx),
    base,
    ctx,
  );
  const loadedDiagnostics = withDiagnostics ? loadDiagnostics(base, ctx) : null;
  const liveResult = validateLive(
    readConfinedJson(base, 'live/live.json', 'live audit', ctx),
    base,
    ctx,
  );
  const liveByForm = liveResult.byForm;

  const isolatedByForm = validateIsolated(
    readConfinedJson(base, 'isolated/images.json', 'isolated images report', ctx),
    base,
    ctx,
  );
  const replayByForm = validateReplay(
    readConfinedJson(base, 'isolated/replay.json', 'isolated replay report', ctx),
    base,
    ctx,
  );
  checkSpriteParts(theater.rowsById, original.rowsById, isolatedByForm, replayByForm, ctx);
  const forms = buildFormRows(theater.rowsById, original.rowsById, {
    staticByForm,
    eventsByForm,
    liveByForm,
    isolatedByForm,
    replayByForm,
  });
  const data = {
    format: ROP6_REVIEW_FORMAT,
    ok: ctx.errors.length === 0,
    errors: ctx.errors,
    source,
    variants: [
      { variant: 'theater', ok: theater.ok, totals: theater.totals },
      { variant: 'original', ok: original.ok, totals: original.totals },
    ],
    forms,
    traces: { static: staticSummary, events: eventsSummary },
    frames,
    visual,
    live: liveResult.screens,
    ...(loadedDiagnostics ? { diagnostics: loadedDiagnostics.diagnostics, popup: loadedDiagnostics.popup } : {}),
  };
  return { base, data };
}

/**
 * Build and validate the Pack 6 review data for one directory.
 * This function is synchronous and launches no child process.
 * Evidence problems are collected in the returned errors list.
 * A missing or non folder review directory throws instead.
 * @param {string} dir review directory.
 * @param {{withDiagnostics?: boolean}} [options] optional build flags.
 * @returns {any} the rop6-review-v1 data object.
 */
export function buildRop6Review(dir, { withDiagnostics = false } = {}) {
  return buildInternal(dir, { withDiagnostics }).data;
}

/**
 * Derive the summary document by removing only the layout field.
 * @param {any} data review data.
 * @returns {any} summary document without form layouts.
 */
function summaryDocument(data) {
  return {
    ...data,
    forms: data.forms.map((row) => {
      const { layout, ...rest } = row;
      void layout;
      return rest;
    }),
  };
}

/**
 * Refuse an output path that already exists outside the review directory.
 * @param {string} base resolved review directory.
 * @param {string} fileName output file name.
 * @returns {string} output path.
 */
function safeOutputPath(base, fileName) {
  const target = path.join(base, fileName);
  let stat = null;
  try {
    stat = fs.lstatSync(target);
  } catch {
    return target;
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error('review output path is not a regular file inside the review directory');
  }
  const real = fs.realpathSync(target);
  if (!isInside(base, real)) {
    throw new Error('review output path resolves outside the review directory');
  }
  return target;
}

/**
 * Render the HTML report through the sibling renderer module.
 * @param {any} data review data.
 * @returns {Promise<string>} report HTML.
 */
async function renderReport(data) {
  const mod = await import('./rop6_review_report.mjs');
  if (typeof mod.renderRop6Review !== 'function') {
    throw new Error('sibling report renderer is unavailable');
  }
  const html = mod.renderRop6Review(data);
  if (typeof html !== 'string') throw new Error('sibling report renderer returned no HTML string');
  return html;
}

/**
 * @param {unknown} err caught error.
 * @param {string} dir caller supplied review directory.
 * @returns {string} concise diagnostic text without the directory path.
 */
function safeDiagnosticText(err, dir) {
  let text = err instanceof Error ? err.message : String(err);
  text = text.replaceAll('\n', ' ').trim();
  for (const needle of [dir, path.resolve(dir)]) {
    if (needle) text = text.split(needle).join('<dir>');
  }
  return text.slice(0, 240);
}

/**
 * Write a concise diagnostic for an unexpected failure.
 * @param {string} context fixed context words.
 * @param {unknown} err caught error.
 * @param {string} dir caller supplied review directory.
 * @returns {void}
 */
function reportUnexpectedError(context, err, dir) {
  const name = err instanceof Error && err.name ? err.name : 'Error';
  process.stderr.write(`rop6_review - ${context} - unexpected ${name} - ${safeDiagnosticText(err, dir)}\n`);
}

/**
 * Parse command line arguments for the review command.
 * @param {string[]} argv arguments after the script name.
 * @returns {{dir: string, help: boolean, withDiagnostics: boolean}} parsed options.
 */
function parseArgs(argv) {
  const opts = { dir: '', help: false, withDiagnostics: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--dir') {
      const value = argv[index + 1];
      if (value === undefined) throw new Error('--dir needs a directory value - see --help');
      if (opts.dir !== '') throw new Error('--dir was given twice');
      opts.dir = value;
      index += 1;
    } else if (arg === '--with-diagnostics') {
      if (opts.withDiagnostics) throw new Error('--with-diagnostics was given twice');
      opts.withDiagnostics = true;
    } else if (arg.startsWith('--dir=')) {
      const value = arg.slice('--dir='.length);
      if (value === '') throw new Error('--dir needs a directory value - see --help');
      if (opts.dir !== '') throw new Error('--dir was given twice');
      opts.dir = value;
    } else {
      throw new Error(`unknown argument ${arg} - see --help`);
    }
  }
  return opts;
}

/**
 * Run the review command line interface.
 * The summary and report are written whenever the build completes
 * and the sibling renderer is available.
 * @param {string[]} [argv] arguments after the script name.
 * @returns {Promise<number>} process style exit code.
 */
export async function main(argv = process.argv.slice(2)) {
  let opts = null;
  try {
    opts = parseArgs(argv);
    if (!opts.help && opts.dir === '') throw new Error('--dir is required - see --help');
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }
  if (opts.help) {
    process.stdout.write(`${ROP6_REVIEW_USAGE}\n`);
    return 0;
  }
  let built = null;
  try {
    built = buildInternal(opts.dir, { withDiagnostics: opts.withDiagnostics });
  } catch (err) {
    if (err instanceof Error && 'reviewInputError' in err && err.reviewInputError === true) {
      process.stderr.write(`rop6_review - ${err.message}\n`);
    } else {
      reportUnexpectedError('review build failed', err, opts.dir);
    }
    return 2;
  }
  try {
    const summaryPath = safeOutputPath(built.base, 'summary.json');
    const reportPath = safeOutputPath(built.base, 'report.html');
    fs.writeFileSync(summaryPath, `${JSON.stringify(summaryDocument(built.data), null, 2)}\n`, 'utf8');
    const html = await renderReport(built.data);
    fs.writeFileSync(reportPath, html, 'utf8');
  } catch (err) {
    reportUnexpectedError('could not write review outputs', err, opts.dir);
    return 2;
  }
  if (!built.data.ok) {
    const errors = built.data.errors;
    process.stderr.write(`rop6_review - review failed with ${errors.length} error(s)\n`);
    for (const message of errors.slice(0, 5)) {
      process.stderr.write(`rop6_review - ${message}\n`);
    }
    if (errors.length > 5) {
      process.stderr.write(`rop6_review - and ${errors.length - 5} more error(s) in summary.json\n`);
    }
    return 1;
  }
  return 0;
}

const isMainModule = Boolean(process.argv[1])
  && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMainModule) {
  process.exitCode = await main(process.argv.slice(2));
}
