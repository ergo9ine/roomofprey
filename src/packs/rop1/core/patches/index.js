// @ts-check
/**
 * Pack 1 declarative patch/overlay loader and O(1) Map lookup API (E2 G3 / E4 S5 / E14 PERF-11).
 *
 * Indexes:
 * - Dialogue tutorial icon overlays (2 entries): O(1) by `mapId:textId` and first-match by `source`.
 * - Dialogue text overlays (579 entries): O(1) by `mapId:textId` (579/579 unique) and
 *   first-match by `source` (569 unique; strictly preserves array-order precedence for all
 *   10 duplicate source strings).
 * - Catalog overlays (groups 0, 1, 5, 6, `rtgm`): O(1) by `group:field:id`.
 * - Help overlays (`t/RTH_TOUCH`, 6 entries): O(1) by `id`.
 *
 * Every lookup accepts an explicit `policy` (defaulting to the active policy, which starts
 * as `defaultPatchPolicy` = `'patched'`). In `'strict-original'` mode lookups return the
 * verbatim native string and emit 0 `patchFired` events; in `'patched'` mode they emit
 * structured `patchFired({ id, site, detail, channels, paths })` events for `tools/diff-harness/`.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / I/O dependencies.
 */

import {
  PATCH_MODES,
  createPatchPolicy,
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
  parseApprovedIds,
  getActivePatchPolicy,
  setActivePatchPolicy,
} from './policy.js';
import {
  STUDIO_ROMANISED_MAP_ID,
  STUDIO_ROMANISED_TEXT_IDS,
  STUDIO_ROMANISED_APPROVED_ID,
  DIALOGUE_TUTORIAL_ICON_OVERLAYS,
  DIALOGUE_TEXT_OVERLAYS,
} from './dialogue-overlay.js';
import { CATALOG_OVERLAYS } from './catalog-overlay.js';
import { HELP_OVERLAYS } from './help-overlay.js';
import {
  SYNTHETIC_WRONG_ITEM_FUNC_ID,
  SYNTHETIC_WRONG_ITEM_TEXT_ID,
  SYNTHETIC_WRONG_ITEM_TEXT,
  SYNTHETIC_WRONG_ITEM_HEX,
  SYNTHETIC_WRONG_ITEM_MAPS,
  SYNTHETIC_ZONE_HIDE_FUNC_ID,
  SYNTHETIC_ZONE_HIDE_HEX,
  SYNTHETIC_CABINET_FUNC_ID,
  SYNTHETIC_CABINET_HEX,
  PACK1_CONDITION_HEX,
  PACK1_FUNCTION_CORRECTION_HEX,
  APPROVED_CORRECTED_INSTRUCTION_SITES,
  APPROVED_SIDE_EFFECTS,
  PACK1_CONDITION_PATCHES,
  APPROVED_CHOICE_LABEL_CORRECTIONS,
  isSyntheticWrongItem,
  isSyntheticZoneHide,
  isSyntheticCabinet,
  syntheticFunctionHex,
  applyPack1ConditionCorrections,
  getCorrectedInstructionSites,
  getApprovedSideEffects,
  lookupChoiceLabelOverlay,
} from './script-overlay.js';
import { registerPackOverlayProvider } from '../../../../platform/contracts/patch-overlays.js';
import {
  ROP1_B_PATCH_RE,
  ROP1_PATCH_STATE_CHANNELS,
  ROP1_PATCH_STATE_PATHS,
  ROP1_PATCH_VISUAL_CHANNELS,
  ROP1_PATCH_VISUAL_PATHS,
  ROP1_PATCH_DOMAINS,
  ROP1_PATCH_CATALOG,
  resolveRop1Policy,
  isRop1PatchEnabled,
  fireRop1Patch,
  createRop1PatchAdapter,
  evaluateRop1PatchDomain,
} from './host-policy.js';

/**
 * @typedef {object} DialogueLookupOptions
 * @property {number} [packId]
 * @property {number | null} [mapId]
 * @property {number | null} [textId]
 * @property {unknown} [policy]
 */

export {
  PATCH_MODES,
  createPatchPolicy,
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
  parseApprovedIds,
  getActivePatchPolicy,
  setActivePatchPolicy,
  STUDIO_ROMANISED_MAP_ID,
  STUDIO_ROMANISED_TEXT_IDS,
  STUDIO_ROMANISED_APPROVED_ID,
  DIALOGUE_TUTORIAL_ICON_OVERLAYS,
  DIALOGUE_TEXT_OVERLAYS,
  CATALOG_OVERLAYS,
  HELP_OVERLAYS,
  SYNTHETIC_WRONG_ITEM_FUNC_ID,
  SYNTHETIC_WRONG_ITEM_TEXT_ID,
  SYNTHETIC_WRONG_ITEM_TEXT,
  SYNTHETIC_WRONG_ITEM_HEX,
  SYNTHETIC_WRONG_ITEM_MAPS,
  SYNTHETIC_ZONE_HIDE_FUNC_ID,
  SYNTHETIC_ZONE_HIDE_HEX,
  SYNTHETIC_CABINET_FUNC_ID,
  SYNTHETIC_CABINET_HEX,
  PACK1_CONDITION_HEX,
  PACK1_FUNCTION_CORRECTION_HEX,
  APPROVED_CORRECTED_INSTRUCTION_SITES,
  APPROVED_SIDE_EFFECTS,
  PACK1_CONDITION_PATCHES,
  APPROVED_CHOICE_LABEL_CORRECTIONS,
  isSyntheticWrongItem,
  isSyntheticZoneHide,
  isSyntheticCabinet,
  syntheticFunctionHex,
  applyPack1ConditionCorrections,
  getCorrectedInstructionSites,
  getApprovedSideEffects,
  lookupChoiceLabelOverlay,
  ROP1_B_PATCH_RE,
  ROP1_PATCH_STATE_CHANNELS,
  ROP1_PATCH_STATE_PATHS,
  ROP1_PATCH_VISUAL_CHANNELS,
  ROP1_PATCH_VISUAL_PATHS,
  ROP1_PATCH_DOMAINS,
  ROP1_PATCH_CATALOG,
  resolveRop1Policy,
  isRop1PatchEnabled,
  fireRop1Patch,
  createRop1PatchAdapter,
  evaluateRop1PatchDomain,
};

export const defaultPatchPolicy = DEFAULT_PATCH_POLICY;

const VISUAL_CHANNELS = Object.freeze(['visual']);
const VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);

/**
 * @param {unknown} policy
 * @returns {ReturnType<typeof createPatchPolicy>}
 */
function resolvePolicy(policy) {
  return /** @type {ReturnType<typeof createPatchPolicy>} */ (policy ?? getActivePatchPolicy());
}

// --- Pre-built O(1) indices (preserving exact first-match precedence on duplicate sources) ---

const TUTORIAL_BY_MAP_TEXT = new Map();
const TUTORIAL_BY_SOURCE = new Map();
for (const entry of DIALOGUE_TUTORIAL_ICON_OVERLAYS) {
  const key = `${entry.mapId}:${entry.textId}`;
  if (!TUTORIAL_BY_MAP_TEXT.has(key)) TUTORIAL_BY_MAP_TEXT.set(key, entry);
  if (!TUTORIAL_BY_SOURCE.has(entry.source)) TUTORIAL_BY_SOURCE.set(entry.source, entry);
}

const DIALOGUE_BY_MAP_TEXT = new Map();
const DIALOGUE_BY_SOURCE = new Map();
for (const entry of DIALOGUE_TEXT_OVERLAYS) {
  const key = `${entry.mapId}:${entry.textId}`;
  if (!DIALOGUE_BY_MAP_TEXT.has(key)) DIALOGUE_BY_MAP_TEXT.set(key, entry);
  // PERF-11 invariant: first-match guard preserves array-order winner for the 10 duplicate sources.
  if (!DIALOGUE_BY_SOURCE.has(entry.source)) DIALOGUE_BY_SOURCE.set(entry.source, entry);
}

const CATALOG_BY_KEY = new Map();
for (const entry of CATALOG_OVERLAYS) {
  CATALOG_BY_KEY.set(`${entry.group}:${entry.field}:${entry.id}`, entry);
}

const HELP_BY_ID = new Map();
for (const entry of HELP_OVERLAYS) {
  HELP_BY_ID.set(entry.id, entry);
}

/**
 * @template {{ source: string }} T
 * @param {Map<string, T>} byMapText
 * @param {Map<string, T>} bySource
 * @param {string} rawText
 * @param {number | null} mapId
 * @param {number | null} textId
 * @returns {T | null}
 */
function findIndexedDialogueEntry(byMapText, bySource, rawText, mapId, textId) {
  if (mapId === null && textId === null) {
    return bySource.get(rawText) ?? null;
  }
  if (mapId === null || textId === null) {
    return null;
  }
  const entry = byMapText.get(`${mapId}:${textId}`);
  return entry && entry.source === rawText ? entry : null;
}

/**
 * Approved Pack 1 tutorial icon-letter overlay (ROP1-B163, ROP1-B164 + ROP1-B296).
 * O(1) lookup by `(mapId, textId)` or exact `source` when ids are omitted.
 * @param {string} rawText
 * @param {DialogueLookupOptions} [options]
 * @returns {string}
 */
export function lookupTutorialIconOverlay(rawText, {
  packId = 1,
  mapId = null,
  textId = null,
  policy = null,
} = {}) {
  if (packId !== 1 || typeof rawText !== 'string') return rawText;
  const active = resolvePolicy(policy);
  if (active.isStrictOriginal) return rawText;
  const entry = findIndexedDialogueEntry(TUTORIAL_BY_MAP_TEXT, TUTORIAL_BY_SOURCE, rawText, mapId, textId);
  if (!entry || !active.isEnabled(entry.approvedId)) return rawText;
  const out = rawText.replace(entry.from, entry.to);
  if (out !== rawText) {
    active.patchFired({
      id: entry.approvedId,
      site: 'dialogue.tutorialIcon',
      detail: Object.freeze({ mapId: entry.mapId, textId: entry.textId }),
      channels: VISUAL_CHANNELS,
      paths: VISUAL_PATHS,
    });
  }
  return out;
}

/**
 * Approved Pack 1 opening/dialogue spelling & spacing overlay (579 records).
 * O(1) lookup preserving exact first-match precedence for the 10 duplicate sources.
 * @param {string} rawText
 * @param {DialogueLookupOptions} [options]
 * @returns {string}
 */
export function lookupOpeningDialogueOverlay(rawText, {
  packId = 1,
  mapId = null,
  textId = null,
  policy = null,
} = {}) {
  if (packId !== 1 || typeof rawText !== 'string') return rawText;
  const active = resolvePolicy(policy);
  if (active.isStrictOriginal) return rawText;
  const entry = findIndexedDialogueEntry(DIALOGUE_BY_MAP_TEXT, DIALOGUE_BY_SOURCE, rawText, mapId, textId);
  if (!entry || !active.isEnabled(entry.approvedId)) return rawText;
  let out = rawText;
  for (const [from, to] of entry.fixes) {
    out = out.replace(from, to);
  }
  if (out !== rawText) {
    active.patchFired({
      id: entry.approvedId,
      site: 'dialogue.text',
      detail: Object.freeze({ mapId: entry.mapId, textId: entry.textId }),
      channels: VISUAL_CHANNELS,
      paths: VISUAL_PATHS,
    });
  }
  return out;
}

/**
 * Full served dialogue overlay: tutorial icon corrections first, then
 * opening/dialogue text corrections (matching native `servedDialogueText` order).
 * @param {string} rawText
 * @param {DialogueLookupOptions} [opts]
 * @returns {string}
 */
export function lookupDialogueOverlay(rawText, opts = {}) {
  const step1 = lookupTutorialIconOverlay(rawText, opts);
  return lookupOpeningDialogueOverlay(step1, opts);
}

/**
 * Approved ROP1-B119 (S09-V01): map-51 op37 studio lines 196/197/200/201 draw
 * `a..i` as Latin glyphs instead of embedded help icons. Returns `false` in
 * `'strict-original'` mode (native APK keeps icon mapping active).
 * @param {{ packId?: number, mapId?: number | null, textId?: number | null, mode?: number, profileId?: number | undefined, face?: unknown, closeup?: unknown, policy?: unknown }} [options]
 * @returns {boolean}
 */
export function isStudioRomanisedDialogue({
  packId = 1,
  mapId = null,
  textId = null,
  mode = 0,
  profileId = undefined,
  face = null,
  closeup = null,
  policy = null,
} = {}) {
  const matched = packId === 1
    && mapId === STUDIO_ROMANISED_MAP_ID
    && mode === 0
    && !face
    && !closeup
    && (profileId === undefined || Number.isInteger(profileId))
    && STUDIO_ROMANISED_TEXT_IDS.includes(/** @type {number} */ (textId));
  if (!matched) return false;
  const active = resolvePolicy(policy);
  if (active.isStrictOriginal || !active.isEnabled(STUDIO_ROMANISED_APPROVED_ID)) {
    return false;
  }
  active.patchFired({
    id: STUDIO_ROMANISED_APPROVED_ID,
    site: 'dialogue.studioRomanised',
    detail: Object.freeze({ mapId, textId }),
    channels: VISUAL_CHANNELS,
    paths: VISUAL_PATHS,
  });
  return true;
}

/**
 * S09-V02 / ROP1-B164: detect map 106 text 36 (substituted 30px MENU icon)
 * so draw wrap uses its real advance in `'patched'` mode and native 6px extent
 * in `'strict-original'` mode.
 * @param {string} rawText
 * @param {DialogueLookupOptions} [options]
 * @returns {boolean}
 */
export function isB164MenuIconDialogue(rawText, {
  packId = 1,
  mapId = null,
  textId = null,
  policy = null,
} = {}) {
  if (packId !== 1) return false;
  const matched = (mapId === 106 && textId === 36)
    || (mapId === null && textId === null && rawText === DIALOGUE_TUTORIAL_ICON_OVERLAYS[1].source);
  if (!matched) return false;
  const active = resolvePolicy(policy);
  return !active.isStrictOriginal && active.isEnabled('ROP1-B164');
}

/**
 * O(1) catalog text overlay lookup for Pack 1 (`i/RDI0,1,5,6` and `t/RTGM`).
 * @param {string} rawText
 * @param {{ group?: number | string, field?: string, id?: number, policy?: unknown }} [options]
 * @returns {string}
 */
export function lookupCatalogOverlay(rawText, {
  group,
  field,
  id,
  policy = null,
} = {}) {
  if (typeof rawText !== 'string') return rawText;
  const active = resolvePolicy(policy);
  if (active.isStrictOriginal) return rawText;
  const rule = CATALOG_BY_KEY.get(`${group}:${field}:${id}`);
  if (!rule) return rawText;

  if (rule.exact && rawText === rule.exact.source && active.isEnabled(rule.exact.approvedId)) {
    if (rule.exact.target !== rawText) {
      active.patchFired({
        id: rule.exact.approvedId,
        site: `catalog.${group}.${field}`,
        detail: Object.freeze({ group, field, id }),
        channels: VISUAL_CHANNELS,
        paths: VISUAL_PATHS,
      });
    }
    return rule.exact.target;
  }

  if (!rule.replacements) return rawText;
  let out = rawText;
  /** @type {string[]} */
  const firedIds = [];
  for (const rep of rule.replacements) {
    if (!active.isEnabled(rep.approvedId)) continue;
    const next = out.replaceAll(rep.from, rep.to);
    if (next !== out) {
      out = next;
      firedIds.push(rep.approvedId);
    }
  }
  if (firedIds.length > 0) {
    active.patchFired({
      id: /** @type {any} */ (firedIds),
      site: `catalog.${group}.${field}`,
      detail: Object.freeze({ group, field, id }),
      channels: VISUAL_CHANNELS,
      paths: VISUAL_PATHS,
    });
  }
  return out;
}

/**
 * O(1) help-bank text overlay lookup for Pack 1 (`t/RTH_TOUCH` entry 0..15).
 * @param {string} rawText
 * @param {{ id?: number, policy?: unknown }} [options]
 * @returns {string}
 */
export function lookupHelpOverlay(rawText, {
  id,
  policy = null,
} = {}) {
  if (typeof rawText !== 'string') return rawText;
  const active = resolvePolicy(policy);
  if (active.isStrictOriginal) return rawText;
  const entry = HELP_BY_ID.get(id);
  if (!entry || rawText !== entry.source || !active.isEnabled(entry.approvedId)) {
    return rawText;
  }
  if (entry.target !== rawText) {
    active.patchFired({
      id: entry.approvedId,
      site: 'help.text',
      detail: Object.freeze({ id }),
      channels: VISUAL_CHANNELS,
      paths: VISUAL_PATHS,
    });
  }
  return entry.target;
}

registerPackOverlayProvider(1, {
  lookupHelpOverlay,
  lookupCatalogOverlay,
  lookupTutorialIconOverlay,
  lookupOpeningDialogueOverlay,
  lookupDialogueOverlay,
  isStudioRomanisedDialogue,
  isB164MenuIconDialogue,
  syntheticFunctionHex,
  applyPack1ConditionCorrections,
  getCorrectedInstructionSites,
  getApprovedSideEffects,
  lookupChoiceLabelOverlay,
  SYNTHETIC_WRONG_ITEM_TEXT_ID,
  SYNTHETIC_WRONG_ITEM_TEXT,
  SYNTHETIC_WRONG_ITEM_MAPS,
  PACK1_FUNCTION_CORRECTION_HEX,
  APPROVED_CORRECTED_INSTRUCTION_SITES,
  APPROVED_SIDE_EFFECTS,
  APPROVED_CHOICE_LABEL_CORRECTIONS,
  STUDIO_ROMANISED_MAP_ID,
  STUDIO_ROMANISED_TEXT_IDS,
});
