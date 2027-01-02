// @ts-check

/** Script-overlay lookup/apply logic over the pure tables and patch chunks. */

import { getActivePatchPolicy } from '../policy.js';
import {
  SCRIPT_STATE_CHANNELS,
  SCRIPT_STATE_PATHS,
  SCRIPT_VISUAL_CHANNELS,
  SCRIPT_VISUAL_PATHS,
  SCRIPT_STATE_VISUAL_CHANNELS,
  SCRIPT_STATE_VISUAL_PATHS,
  conditionSignature,
  bytesToHex,
} from './shared.js';
import {
  SYNTHETIC_WRONG_ITEM_FUNC_ID,
  SYNTHETIC_WRONG_ITEM_HEX,
  SYNTHETIC_WRONG_ITEM_MAPS,
  SYNTHETIC_ZONE_HIDE_FUNC_ID,
  SYNTHETIC_ZONE_HIDE_HEX,
  SYNTHETIC_CABINET_FUNC_ID,
  SYNTHETIC_CABINET_HEX,
  PACK1_CONDITION_HEX,
  APPROVED_CORRECTED_INSTRUCTION_SITES,
  APPROVED_SIDE_EFFECTS,
  APPROVED_CHOICE_LABEL_CORRECTIONS,
} from './table.js';
import { CONDITION_PATCHES_1 } from './patches-1.js';
import { CONDITION_PATCHES_2 } from './patches-2.js';
import { CONDITION_PATCHES_3 } from './patches-3.js';

/**
 * @typedef {object} Pack1ConditionPatch
 * @property {number} mapId
 * @property {number} chunkId
 * @property {string} approvedId
 * @property {(nodes: any[]) => void} apply
 */

/**
 * @param {number} mapId
 * @param {number} funcId
 * @returns {boolean}
 */
export function isSyntheticWrongItem(mapId, funcId) {
  return SYNTHETIC_WRONG_ITEM_MAPS.has(mapId) && funcId === SYNTHETIC_WRONG_ITEM_FUNC_ID;
}

/**
 * @param {number} mapId
 * @param {number} funcId
 * @returns {boolean}
 */
export function isSyntheticZoneHide(mapId, funcId) {
  return mapId === 3 && funcId === SYNTHETIC_ZONE_HIDE_FUNC_ID;
}

/**
 * @param {number} mapId
 * @param {number} funcId
 * @returns {boolean}
 */
export function isSyntheticCabinet(mapId, funcId) {
  return mapId === 1 && funcId === SYNTHETIC_CABINET_FUNC_ID;
}

/**
 * @param {number} mapId
 * @param {number} funcId
 * @param {unknown} [policy]
 * @returns {string | null}
 */
export function syntheticFunctionHex(mapId, funcId, policy = null) {
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return null;
  if (isSyntheticWrongItem(mapId, funcId) && active.isEnabled('ROP1-B272')) {
    active.patchFired({
      id: 'ROP1-B272',
      site: 'script.syntheticFunction',
      detail: Object.freeze({ mapId, funcId, kind: 'wrong-item' }),
      channels: SCRIPT_STATE_VISUAL_CHANNELS,
      paths: SCRIPT_STATE_VISUAL_PATHS,
    });
    return SYNTHETIC_WRONG_ITEM_HEX;
  }
  if (isSyntheticZoneHide(mapId, funcId) && active.isEnabled('ROP1-B270')) {
    active.patchFired({
      id: 'ROP1-B270',
      site: 'script.syntheticFunction',
      detail: Object.freeze({ mapId, funcId, kind: 'zone-hide' }),
      channels: SCRIPT_STATE_CHANNELS,
      paths: SCRIPT_STATE_PATHS,
    });
    return SYNTHETIC_ZONE_HIDE_HEX;
  }
  if (isSyntheticCabinet(mapId, funcId) && active.isEnabled('ROP1-B277')) {
    active.patchFired({
      id: 'ROP1-B277',
      site: 'script.syntheticFunction',
      detail: Object.freeze({ mapId, funcId, kind: 'cabinet-camera' }),
      channels: SCRIPT_STATE_VISUAL_CHANNELS,
      paths: SCRIPT_STATE_VISUAL_PATHS,
    });
    return SYNTHETIC_CABINET_HEX;
  }
  return null;
}

export const PACK1_CONDITION_PATCHES = /** @type {readonly Pack1ConditionPatch[]} */ (Object.freeze([...CONDITION_PATCHES_1, ...CONDITION_PATCHES_2, ...CONDITION_PATCHES_3]));

const CONDITION_PATCHES_BY_KEY = new Map();
for (const patch of PACK1_CONDITION_PATCHES) {
  const key = `${patch.mapId}:${patch.chunkId}`;
  if (!CONDITION_PATCHES_BY_KEY.has(key)) CONDITION_PATCHES_BY_KEY.set(key, []);
  CONDITION_PATCHES_BY_KEY.get(key).push(patch);
}
for (const [key, list] of CONDITION_PATCHES_BY_KEY) {
  CONDITION_PATCHES_BY_KEY.set(key, Object.freeze(list));
}

const CORRECTED_SITES_BY_KEY = new Map();
for (const site of APPROVED_CORRECTED_INSTRUCTION_SITES) {
  const key = `${site.map}:${site.chunk}`;
  if (!CORRECTED_SITES_BY_KEY.has(key)) CORRECTED_SITES_BY_KEY.set(key, []);
  CORRECTED_SITES_BY_KEY.get(key).push(site);
}
for (const [key, list] of CORRECTED_SITES_BY_KEY) {
  CORRECTED_SITES_BY_KEY.set(key, Object.freeze(list));
}

const SIDE_EFFECTS_BY_KEY = new Map();
for (const eff of APPROVED_SIDE_EFFECTS) {
  const key = `${eff.map}:${eff.chunk}`;
  if (!SIDE_EFFECTS_BY_KEY.has(key)) SIDE_EFFECTS_BY_KEY.set(key, []);
  SIDE_EFFECTS_BY_KEY.get(key).push(eff);
}
for (const [key, list] of SIDE_EFFECTS_BY_KEY) {
  SIDE_EFFECTS_BY_KEY.set(key, Object.freeze(list));
}

/**
 * @param {any[]} nodes
 * @returns {string}
 */
function conditionNodesFingerprint(nodes) {
  return nodes.map((node) => {
    if (!node) return 'null';
    if (node.kind === 'branch') {
      return `B(${node.branches.map(conditionSignature).join('|')})`;
    }
    if (node.kind === 'func') return `f${node.id}`;
    if (node.kind === 'cond') return `c${node.code}[${Array.from(node.operands).join(',')}]`;
    return node.kind ?? '?';
  }).join(';');
}

/**
 * Apply Pack 1 condition-table AST corrections under `PatchPolicy`.
 * O(1) lookup by `mapId:chunkId`, guarded by exact shipped chunk bytes.
 * No-op (0 `patchFired`) in `'strict-original'` mode.
 */
/**
 * @param {unknown[]} nodes
 * @param {number} mapId
 * @param {number} chunkId
 * @param {Uint8Array} bytes
 * @param {unknown} [policy]
 * @returns {boolean}
 */
export function applyPack1ConditionCorrections(nodes, mapId, chunkId, bytes, policy = null) {
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return false;
  const key = `${mapId}:${chunkId}`;
  if (PACK1_CONDITION_HEX[key] !== bytesToHex(bytes)) return false;
  const patches = CONDITION_PATCHES_BY_KEY.get(key);
  if (!patches) return false;
  let applied = false;
  for (const patch of patches) {
    if (!active.isEnabled(patch.approvedId)) continue;
    const before = conditionNodesFingerprint(nodes);
    patch.apply(nodes);
    if (conditionNodesFingerprint(nodes) !== before) {
      applied = true;
      active.patchFired({
        id: patch.approvedId,
        site: 'script.condition',
        detail: Object.freeze({ mapId, chunkId }),
        channels: SCRIPT_STATE_CHANNELS,
        paths: SCRIPT_STATE_PATHS,
      });
    }
  }
  return applied;
}

/**
 * O(1) lookup of approved corrected instruction sites for `(mapId, chunkId)`.
 * @param {number} mapId
 * @param {number} chunkId
 * @param {unknown} [policy]
 * @returns {readonly unknown[]}
 */
export function getCorrectedInstructionSites(mapId, chunkId, policy = null) {
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return Object.freeze([]);
  const sites = CORRECTED_SITES_BY_KEY.get(`${mapId}:${chunkId}`);
  if (!sites) return Object.freeze([]);
  return Object.freeze(sites.filter((/** @type {{ approved: string }} */ site) => active.isEnabled(site.approved)));
}

/**
 * O(1) lookup of approved post-instruction side effects for `(mapId, chunkId)`.
 * @param {number} mapId
 * @param {number} chunkId
 * @param {unknown} [policy]
 * @returns {readonly unknown[]}
 */
export function getApprovedSideEffects(mapId, chunkId, policy = null) {
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return Object.freeze([]);
  const effects = SIDE_EFFECTS_BY_KEY.get(`${mapId}:${chunkId}`);
  if (!effects) return Object.freeze([]);
  return Object.freeze(effects.filter((/** @type {{ approved: string }} */ eff) => active.isEnabled(eff.approved)));
}

const CHOICE_LABELS_BY_KEY = new Map();
for (const entry of APPROVED_CHOICE_LABEL_CORRECTIONS) {
  CHOICE_LABELS_BY_KEY.set(`${entry.mapId}:${entry.textId}`, entry);
}

/**
 * O(1) Pack 1 serve-time choice-label overlay lookup under `PatchPolicy`.
 * @param {string} rawText
 * @param {{ packId?: number, mapId?: number | null, textId?: number | null, policy?: unknown }} [options]
 * @returns {string}
 */
export function lookupChoiceLabelOverlay(rawText, {
  packId = 1,
  mapId = null,
  textId = null,
  policy = null,
} = {}) {
  if (packId !== 1 || typeof rawText !== 'string') return rawText;
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return rawText;
  if (mapId === null || textId === null) return rawText;
  const entry = CHOICE_LABELS_BY_KEY.get(`${mapId}:${textId}`);
  if (!entry || rawText !== entry.shipped || !active.isEnabled(entry.approved)) return rawText;
  if (entry.served !== rawText) {
    active.patchFired({
      id: entry.approved,
      site: 'script.choiceLabel',
      detail: Object.freeze({ mapId, textId }),
      channels: SCRIPT_VISUAL_CHANNELS,
      paths: SCRIPT_VISUAL_PATHS,
    });
  }
  return entry.served;
}
