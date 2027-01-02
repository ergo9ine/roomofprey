// @ts-check
/**
 * Platform patch-overlay provider contract (inverted Pack 1 overlay layer).
 *
 * Packs register a `PackOverlayProvider` per pack id on module load; platform
 * and shared consumers call the safe delegating lookups below without importing
 * any pack module. When a pack provider is registered every lookup delegates
 * verbatim to it; until then each lookup returns the verbatim fallback
 * (raw text / empty frozen array / `false` / `null`) cleanly.
 *
 * Lookup signatures mirror Pack 1 `src/packs/rop1/domain/patches/index.js` and
 * `src/packs/rop1/domain/patches/script-overlay.js` exactly, so the Pack 1
 * provider functions are drop-in delegates.
 *
 * Pure ES2022, browser-safe, zero imports (no DOM / Node / pack dependencies).
 */

/**
 * @typedef {object} DialogueOverlayOptions
 * @property {number} [packId]
 * @property {number | null} [mapId]
 * @property {number | null} [textId]
 * @property {unknown} [policy]
 */

/**
 * @typedef {object} CatalogOverlayOptions
 * @property {number | string} [group]
 * @property {string} [field]
 * @property {number} [id]
 * @property {unknown} [policy]
 */

/**
 * @typedef {object} HelpOverlayOptions
 * @property {number} [id]
 * @property {unknown} [policy]
 */

/**
 * @typedef {object} StudioRomanisedOptions
 * @property {number} [packId]
 * @property {number | null} [mapId]
 * @property {number | null} [textId]
 * @property {number} [mode]
 * @property {number | undefined} [profileId]
 * @property {unknown} [face]
 * @property {unknown} [closeup]
 * @property {unknown} [policy]
 */

/**
 * @typedef {object} PackOverlayProvider
 * @property {(rawText: string, opts?: HelpOverlayOptions) => string} [lookupHelpOverlay]
 * @property {(rawText: string, opts?: CatalogOverlayOptions) => string} [lookupCatalogOverlay]
 * @property {(rawText: string, opts?: DialogueOverlayOptions) => string} [lookupTutorialIconOverlay]
 * @property {(rawText: string, opts?: DialogueOverlayOptions) => string} [lookupOpeningDialogueOverlay]
 * @property {(rawText: string, opts?: DialogueOverlayOptions) => string} [lookupDialogueOverlay]
 * @property {(opts?: StudioRomanisedOptions) => boolean} [isStudioRomanisedDialogue]
 * @property {(rawText: string, opts?: DialogueOverlayOptions) => boolean} [isB164MenuIconDialogue]
 * @property {(mapId: number, funcId: number, policy?: unknown) => string | null} [syntheticFunctionHex]
 * @property {(nodes: unknown[], mapId: number, chunkId: number, bytes: Uint8Array, policy?: unknown) => boolean} [applyPack1ConditionCorrections]
 * @property {(mapId: number, chunkId: number, policy?: unknown) => readonly unknown[]} [getCorrectedInstructionSites]
 * @property {(mapId: number, chunkId: number, policy?: unknown) => readonly unknown[]} [getApprovedSideEffects]
 * @property {(rawText: string, opts?: DialogueOverlayOptions) => string} [lookupChoiceLabelOverlay]
 * @property {number} [SYNTHETIC_WRONG_ITEM_TEXT_ID]
 * @property {string} [SYNTHETIC_WRONG_ITEM_TEXT]
 * @property {ReadonlySet<number>} [SYNTHETIC_WRONG_ITEM_MAPS]
 * @property {Readonly<Record<string, string>>} [PACK1_FUNCTION_CORRECTION_HEX]
 * @property {readonly unknown[]} [APPROVED_CORRECTED_INSTRUCTION_SITES]
 * @property {readonly unknown[]} [APPROVED_SIDE_EFFECTS]
 * @property {readonly unknown[]} [APPROVED_CHOICE_LABEL_CORRECTIONS]
 * @property {number} [STUDIO_ROMANISED_MAP_ID]
 * @property {readonly number[]} [STUDIO_ROMANISED_TEXT_IDS]
 */

/**
 * @typedef {object} Pack1ScriptOverlayConstants
 * @property {number} SYNTHETIC_WRONG_ITEM_TEXT_ID
 * @property {string} SYNTHETIC_WRONG_ITEM_TEXT
 * @property {ReadonlySet<number>} SYNTHETIC_WRONG_ITEM_MAPS
 * @property {Readonly<Record<string, string>>} PACK1_FUNCTION_CORRECTION_HEX
 * @property {readonly unknown[]} APPROVED_CORRECTED_INSTRUCTION_SITES
 * @property {readonly unknown[]} APPROVED_SIDE_EFFECTS
 * @property {readonly unknown[]} APPROVED_CHOICE_LABEL_CORRECTIONS
 * @property {number} STUDIO_ROMANISED_MAP_ID
 * @property {readonly number[]} STUDIO_ROMANISED_TEXT_IDS
 */

/** Approved ROP1-B119 studio-romanised map (canonical contract constant). */
export const STUDIO_ROMANISED_MAP_ID = 51;

/** Approved ROP1-B119 studio-romanised text ids (canonical contract constant). */
export const STUDIO_ROMANISED_TEXT_IDS = Object.freeze([196, 197, 200, 201]);

/** @type {readonly unknown[]} */
const EMPTY_FROZEN_ARRAY = Object.freeze([]);

/** @type {Readonly<Record<string, string>>} */
const EMPTY_HEX_TABLE = Object.freeze({});

/** @type {Pack1ScriptOverlayConstants} */
const EMPTY_PACK1_CONSTANTS = Object.freeze({
  SYNTHETIC_WRONG_ITEM_TEXT_ID: 0,
  SYNTHETIC_WRONG_ITEM_TEXT: '',
  SYNTHETIC_WRONG_ITEM_MAPS: /** @type {Set<number>} */ (new Set()),
  PACK1_FUNCTION_CORRECTION_HEX: EMPTY_HEX_TABLE,
  APPROVED_CORRECTED_INSTRUCTION_SITES: EMPTY_FROZEN_ARRAY,
  APPROVED_SIDE_EFFECTS: EMPTY_FROZEN_ARRAY,
  APPROVED_CHOICE_LABEL_CORRECTIONS: EMPTY_FROZEN_ARRAY,
  STUDIO_ROMANISED_MAP_ID,
  STUDIO_ROMANISED_TEXT_IDS,
});

/** @type {Map<number, PackOverlayProvider>} */
const OVERLAY_PROVIDERS = new Map();

/**
 * Register the overlay provider for a pack. Packs call this once on module
 * load with their real lookup functions and declarative constants.
 *
 * @param {number} packId
 * @param {PackOverlayProvider} provider
 * @returns {PackOverlayProvider}
 */
export function registerPackOverlayProvider(packId, provider) {
  if (!Number.isInteger(packId) || packId < 1) {
    throw new RangeError(`PatchOverlays: invalid pack id '${String(packId)}'`);
  }
  if (provider === null || typeof provider !== 'object') {
    throw new TypeError('PatchOverlays: provider must be an object');
  }
  OVERLAY_PROVIDERS.set(packId, provider);
  return provider;
}

/**
 * Registered overlay provider for `packId`, or `null` when none is registered.
 *
 * @param {number} packId
 * @returns {PackOverlayProvider | null}
 */
export function getPackOverlayProvider(packId) {
  return OVERLAY_PROVIDERS.get(packId) ?? null;
}

/**
 * Whether an overlay provider is registered for `packId`.
 *
 * @param {number} packId
 * @returns {boolean}
 */
export function hasPackOverlayProvider(packId) {
  return OVERLAY_PROVIDERS.has(packId);
}

/**
 * @returns {PackOverlayProvider | null}
 */
function pack1Provider() {
  return OVERLAY_PROVIDERS.get(1) ?? null;
}

/**
 * Pack 1 help-bank text overlay (`t/RTH_TOUCH`): delegates to the registered
 * Pack 1 provider, else returns `rawText` verbatim.
 *
 * @param {string} rawText
 * @param {HelpOverlayOptions} [opts]
 * @returns {string}
 */
export function lookupHelpOverlay(rawText, opts = {}) {
  const provider = pack1Provider();
  if (provider && typeof provider.lookupHelpOverlay === 'function') {
    return provider.lookupHelpOverlay(rawText, opts);
  }
  return rawText;
}

/**
 * Pack 1 catalog text overlay: delegates to the registered Pack 1 provider,
 * else returns `rawText` verbatim.
 *
 * @param {string} rawText
 * @param {CatalogOverlayOptions} [opts]
 * @returns {string}
 */
export function lookupCatalogOverlay(rawText, opts = {}) {
  const provider = pack1Provider();
  if (provider && typeof provider.lookupCatalogOverlay === 'function') {
    return provider.lookupCatalogOverlay(rawText, opts);
  }
  return rawText;
}

/**
 * Pack 1 tutorial icon-letter overlay: delegates to the registered Pack 1
 * provider, else returns `rawText` verbatim.
 *
 * @param {string} rawText
 * @param {DialogueOverlayOptions} [opts]
 * @returns {string}
 */
export function lookupTutorialIconOverlay(rawText, opts = {}) {
  const provider = pack1Provider();
  if (provider && typeof provider.lookupTutorialIconOverlay === 'function') {
    return provider.lookupTutorialIconOverlay(rawText, opts);
  }
  return rawText;
}

/**
 * Pack 1 opening/dialogue text overlay: delegates to the registered Pack 1
 * provider, else returns `rawText` verbatim.
 *
 * @param {string} rawText
 * @param {DialogueOverlayOptions} [opts]
 * @returns {string}
 */
export function lookupOpeningDialogueOverlay(rawText, opts = {}) {
  const provider = pack1Provider();
  if (provider && typeof provider.lookupOpeningDialogueOverlay === 'function') {
    return provider.lookupOpeningDialogueOverlay(rawText, opts);
  }
  return rawText;
}

/**
 * Full Pack 1 served dialogue overlay (tutorial icon, then opening text):
 * delegates to the registered Pack 1 provider, else returns `rawText` verbatim.
 *
 * @param {string} rawText
 * @param {DialogueOverlayOptions} [opts]
 * @returns {string}
 */
export function lookupDialogueOverlay(rawText, opts = {}) {
  const provider = pack1Provider();
  if (provider && typeof provider.lookupDialogueOverlay === 'function') {
    return provider.lookupDialogueOverlay(rawText, opts);
  }
  return rawText;
}

/**
 * Pack 1 studio-romanised dialogue check (ROP1-B119): delegates to the
 * registered Pack 1 provider, else `false`.
 *
 * @param {StudioRomanisedOptions} [opts]
 * @returns {boolean}
 */
export function isStudioRomanisedDialogue(opts = {}) {
  const provider = pack1Provider();
  if (provider && typeof provider.isStudioRomanisedDialogue === 'function') {
    return provider.isStudioRomanisedDialogue(opts);
  }
  return false;
}

/**
 * Pack 1 B164 menu-icon dialogue check: delegates to the registered Pack 1
 * provider, else `false`.
 *
 * @param {string} rawText
 * @param {DialogueOverlayOptions} [opts]
 * @returns {boolean}
 */
export function isB164MenuIconDialogue(rawText, opts = {}) {
  const provider = pack1Provider();
  if (provider && typeof provider.isB164MenuIconDialogue === 'function') {
    return provider.isB164MenuIconDialogue(rawText, opts);
  }
  return false;
}

/**
 * Pack 1 synthetic function hex: delegates to the registered Pack 1 provider,
 * else `null`.
 *
 * @param {number} mapId
 * @param {number} funcId
 * @param {unknown} [policy]
 * @returns {string | null}
 */
export function syntheticFunctionHex(mapId, funcId, policy = null) {
  const provider = pack1Provider();
  if (provider && typeof provider.syntheticFunctionHex === 'function') {
    return provider.syntheticFunctionHex(mapId, funcId, policy);
  }
  return null;
}

/**
 * Pack 1 condition-table AST corrections: delegates to the registered Pack 1
 * provider, else `false` (no-op).
 *
 * @param {unknown[]} nodes
 * @param {number} mapId
 * @param {number} chunkId
 * @param {Uint8Array} bytes
 * @param {unknown} [policy]
 * @returns {boolean}
 */
export function applyPack1ConditionCorrections(nodes, mapId, chunkId, bytes, policy = null) {
  const provider = pack1Provider();
  if (provider && typeof provider.applyPack1ConditionCorrections === 'function') {
    return provider.applyPack1ConditionCorrections(nodes, mapId, chunkId, bytes, policy);
  }
  return false;
}

/**
 * Pack 1 approved corrected instruction sites: delegates to the registered
 * Pack 1 provider, else a frozen empty array.
 *
 * @param {number} mapId
 * @param {number} chunkId
 * @param {unknown} [policy]
 * @returns {readonly unknown[]}
 */
export function getCorrectedInstructionSites(mapId, chunkId, policy = null) {
  const provider = pack1Provider();
  if (provider && typeof provider.getCorrectedInstructionSites === 'function') {
    return provider.getCorrectedInstructionSites(mapId, chunkId, policy);
  }
  return EMPTY_FROZEN_ARRAY;
}

/**
 * Pack 1 approved side effects: delegates to the registered Pack 1 provider,
 * else a frozen empty array.
 *
 * @param {number} mapId
 * @param {number} chunkId
 * @param {unknown} [policy]
 * @returns {readonly unknown[]}
 */
export function getApprovedSideEffects(mapId, chunkId, policy = null) {
  const provider = pack1Provider();
  if (provider && typeof provider.getApprovedSideEffects === 'function') {
    return provider.getApprovedSideEffects(mapId, chunkId, policy);
  }
  return EMPTY_FROZEN_ARRAY;
}

/**
 * Pack 1 serve-time choice-label overlay: delegates to the registered Pack 1
 * provider, else returns `rawText` verbatim.
 *
 * @param {string} rawText
 * @param {DialogueOverlayOptions} [opts]
 * @returns {string}
 */
export function lookupChoiceLabelOverlay(rawText, opts = {}) {
  const provider = pack1Provider();
  if (provider && typeof provider.lookupChoiceLabelOverlay === 'function') {
    return provider.lookupChoiceLabelOverlay(rawText, opts);
  }
  return rawText;
}

/**
 * Pack 1 script-overlay constants from the registered provider (field-wise
 * frozen empty defaults, canonical studio constants when unregistered).
 *
 * @returns {Readonly<Pack1ScriptOverlayConstants>}
 */
export function getPack1ScriptOverlayConstants() {
  const provider = pack1Provider();
  if (!provider) return EMPTY_PACK1_CONSTANTS;
  return Object.freeze({
    SYNTHETIC_WRONG_ITEM_TEXT_ID: provider.SYNTHETIC_WRONG_ITEM_TEXT_ID ?? EMPTY_PACK1_CONSTANTS.SYNTHETIC_WRONG_ITEM_TEXT_ID,
    SYNTHETIC_WRONG_ITEM_TEXT: provider.SYNTHETIC_WRONG_ITEM_TEXT ?? EMPTY_PACK1_CONSTANTS.SYNTHETIC_WRONG_ITEM_TEXT,
    SYNTHETIC_WRONG_ITEM_MAPS: provider.SYNTHETIC_WRONG_ITEM_MAPS ?? EMPTY_PACK1_CONSTANTS.SYNTHETIC_WRONG_ITEM_MAPS,
    PACK1_FUNCTION_CORRECTION_HEX: provider.PACK1_FUNCTION_CORRECTION_HEX ?? EMPTY_PACK1_CONSTANTS.PACK1_FUNCTION_CORRECTION_HEX,
    APPROVED_CORRECTED_INSTRUCTION_SITES: provider.APPROVED_CORRECTED_INSTRUCTION_SITES ?? EMPTY_PACK1_CONSTANTS.APPROVED_CORRECTED_INSTRUCTION_SITES,
    APPROVED_SIDE_EFFECTS: provider.APPROVED_SIDE_EFFECTS ?? EMPTY_PACK1_CONSTANTS.APPROVED_SIDE_EFFECTS,
    APPROVED_CHOICE_LABEL_CORRECTIONS: provider.APPROVED_CHOICE_LABEL_CORRECTIONS ?? EMPTY_PACK1_CONSTANTS.APPROVED_CHOICE_LABEL_CORRECTIONS,
    STUDIO_ROMANISED_MAP_ID: provider.STUDIO_ROMANISED_MAP_ID ?? EMPTY_PACK1_CONSTANTS.STUDIO_ROMANISED_MAP_ID,
    STUDIO_ROMANISED_TEXT_IDS: provider.STUDIO_ROMANISED_TEXT_IDS ?? EMPTY_PACK1_CONSTANTS.STUDIO_ROMANISED_TEXT_IDS,
  });
}
