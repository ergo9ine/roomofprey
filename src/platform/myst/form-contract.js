// @ts-check
/**
 * Myst (Packs 5-6) form contract skeleton.
 *
 * Wraps the shared anchor arithmetic (`../primitives/anchors.js`) and the
 * renderer-agnostic form stack (`../ui-stack/form-stack.js`) behind the
 * Myst 2-engine-family contract. Pure, browser-global-free.
 */

import { ANCHOR_TOP_LEFT, applyAnchor } from '../primitives/anchors.js';
import { createFormStack } from '../ui-stack/form-stack.js';

export const MYST_FORM_CONTRACT_VERSION = 'myst-form-contract/1';

/**
 * @typedef {object} MystFormContractOptions
 * @property {((snapshot: unknown) => void) | null} [onChange]
 */

/**
 * Read one required integer extent (`width`/`w` or `height`/`h`) from a box.
 * @param {unknown} box
 * @param {string} primary
 * @param {string} fallback
 * @param {string} label
 * @returns {number}
 */
function extent(box, primary, fallback, label) {
  const source = box !== null && typeof box === 'object'
    ? /** @type {Record<string, unknown>} */ (box)
    : {};
  const value = source[primary] !== undefined ? source[primary] : source[fallback];
  if (!Number.isInteger(value)) {
    throw new TypeError(`${label}: must be an integer, got ${String(value)}`);
  }
  return Number(value);
}

/**
 * Read one optional integer field (`width`/`w`, `height`/`h`, or a bare key).
 * @param {Record<string, unknown>} source
 * @param {string} primary
 * @param {string} fallback
 * @param {string} label
 * @returns {number | undefined}
 */
function optionalInt(source, primary, fallback, label) {
  const value = source[primary] !== undefined ? source[primary] : source[fallback];
  if (value === undefined) return undefined;
  if (!Number.isInteger(value)) {
    throw new TypeError(`${label}: must be an integer, got ${String(value)}`);
  }
  return Number(value);
}

/**
 * Resolve a Myst anchored rect inside `parent`.
 *
 * `m1`/`m2` are the anchor-point coordinates (px from the parent's top-left
 * origin). The native anchor bitmask (`applyAnchor`) then converts the
 * anchor point plus the rect size into the top-left `{x, y}` placement.
 * `parent` and `rect` accept `{width, height}` or `{w, h}` extents.
 * @param {import('../../../types/platform-core.d.ts').MystParentSize} parent
 * @param {import('../../../types/platform-core.d.ts').MystRectSize} rect
 * @param {number} anchor
 * @param {number} m1
 * @param {number} m2
 * @returns {import('../../../types/platform-core.d.ts').MystAnchoredRect}
 */
export function resolveMystAnchoredRect(parent, rect, anchor, m1, m2) {
  const parentW = extent(parent, 'width', 'w', 'resolveMystAnchoredRect: parent width');
  const parentH = extent(parent, 'height', 'h', 'resolveMystAnchoredRect: parent height');
  const rectW = extent(rect, 'width', 'w', 'resolveMystAnchoredRect: rect width');
  const rectH = extent(rect, 'height', 'h', 'resolveMystAnchoredRect: rect height');
  if (parentW <= 0 || parentH <= 0) {
    throw new RangeError(`resolveMystAnchoredRect: parent ${parentW}x${parentH} must be positive`);
  }
  if (rectW < 0 || rectH < 0) {
    throw new RangeError(`resolveMystAnchoredRect: rect ${rectW}x${rectH} must be non-negative`);
  }
  if (!Number.isInteger(anchor)) {
    throw new TypeError(`resolveMystAnchoredRect: anchor must be an integer, got ${String(anchor)}`);
  }
  if (!Number.isInteger(m1) || !Number.isInteger(m2)) {
    throw new TypeError('resolveMystAnchoredRect: anchor point m1/m2 must be integers');
  }
  if (m1 < 0 || m1 > parentW || m2 < 0 || m2 > parentH) {
    throw new RangeError(`resolveMystAnchoredRect: anchor point (${m1}, ${m2}) outside parent ${parentW}x${parentH}`);
  }
  const [x, y] = applyAnchor(m1, m2, rectW, rectH, anchor);
  return Object.freeze({ x, y, width: rectW, height: rectH, anchor });
}

/** Maximum Myst form-tree nesting depth accepted by `validateMystFormTree`. */
const MYST_FORM_TREE_MAX_DEPTH = 32;

/**
 * Validate and normalize one Myst form-tree node (recursive).
 * @param {unknown} node
 * @param {Set<string>} seen
 * @param {number} depth
 * @param {string} label
 * @returns {import('../../../types/platform-core.d.ts').MystFormTreeContract}
 */
function validateNode(node, seen, depth, label) {
  if (depth > MYST_FORM_TREE_MAX_DEPTH) {
    throw new RangeError(`${label}: form tree deeper than ${MYST_FORM_TREE_MAX_DEPTH}`);
  }
  if (node === null || typeof node !== 'object' || Array.isArray(node)) {
    throw new TypeError(`${label}: form tree node must be an object`);
  }
  const source = /** @type {Record<string, unknown>} */ (node);
  /** @type {string | undefined} */
  let id;
  if (source.id !== undefined) {
    if (typeof source.id !== 'string' || source.id.length === 0) {
      throw new TypeError(`${label}: id must be a non-empty string`);
    }
    if (seen.has(source.id)) {
      throw new TypeError(`${label}: duplicate form node id '${source.id}'`);
    }
    seen.add(source.id);
    id = source.id;
  }
  /** @type {string | undefined} */
  let key;
  if (source.key !== undefined) {
    if (typeof source.key !== 'string') {
      throw new TypeError(`${label}: key must be a string`);
    }
    key = source.key;
  }
  const x = optionalInt(source, 'x', 'x', `${label}: x`);
  const y = optionalInt(source, 'y', 'y', `${label}: y`);
  const width = optionalInt(source, 'width', 'w', `${label}: width`);
  const height = optionalInt(source, 'height', 'h', `${label}: height`);
  const anchorValue = optionalInt(source, 'anchor', 'anchor', `${label}: anchor`);
  /** @type {import('../../../types/platform-core.d.ts').MystFormTreeContract[]} */
  const children = [];
  if (source.children !== undefined) {
    if (!Array.isArray(source.children)) {
      throw new TypeError(`${label}: children must be an array`);
    }
    for (let i = 0; i < source.children.length; i += 1) {
      children.push(validateNode(source.children[i], seen, depth + 1, `${label}.children[${i}]`));
    }
  }
  return Object.freeze({
    id,
    key,
    x,
    y,
    width,
    height,
    anchor: anchorValue === undefined ? ANCHOR_TOP_LEFT : anchorValue,
    children: Object.freeze(children),
  });
}

/**
 * Validate a Myst form tree and return a frozen normalized copy. Node ids
 * (when present) must be unique across the whole tree; missing anchors
 * default to the native top-left anchor. Caller input is never mutated.
 * @param {unknown} tree
 * @returns {import('../../../types/platform-core.d.ts').MystFormTreeContract}
 */
export function validateMystFormTree(tree) {
  return validateNode(tree, new Set(), 0, 'validateMystFormTree: tree');
}

/**
 * Create the Myst form contract: a shared form stack plus the anchored-rect
 * resolver and form-tree validator of this module.
 * @param {MystFormContractOptions} [options]
 * @returns {import('../../../types/platform-core.d.ts').MystFormContract}
 */
export function createMystFormContract(options = {}) {
  const opts = options ?? {};
  const stack = createFormStack({ onChange: opts.onChange ?? null });
  return Object.freeze({
    version: MYST_FORM_CONTRACT_VERSION,
    stack,
    validateTree: validateMystFormTree,
    resolveAnchoredRect: resolveMystAnchoredRect,
  });
}
