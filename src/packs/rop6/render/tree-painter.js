// @ts-check
/** RoP6 retained `FormTree` painter + per-form tree cache.
 *
 * `createRop6TreePainter` keeps one retained `FormTree` per parsed form object,
 * keyed by the identity of the form blob/info bytes, and exposes the sprite ops
 * the renderer blits through `planRoP6Frame`/`paintRoP6FramePlanned`. It never
 * rebuilds anchored geometry per frame and never re-walks the parsed record
 * tree to produce draw ops.
 */

import { createRop6FormTree } from '../ui/form-tree.js';
import { planRoP6Frame, paintRoP6FramePlanned } from './frame.js';

/**
 * @typedef {{ width: number, height: number }} TreeSurface
 * @typedef {import('../ui/form-tree.js').FormTree} FormTree
 * @typedef {{ formBytes: Uint8Array | null, infoBytes: Uint8Array | null, tree: FormTree }} TreeEntry
 * @typedef {{
 *   formBytes?: Uint8Array | null,
 *   infoBytes?: Uint8Array | null,
 *   surface?: TreeSurface,
 *   defaultState?: number | null,
 *   stateOverride?: number | null,
 *   sets?: Map<number, any> | null,
 *   dims?: ((setNo: number, image: number) => { w: number, h: number } | null) | null,
 *   image?: ((setNo: number, image: number) => { w: number, h: number, rgba?: any } | null) | null,
 * }} TreeOpts
 */

/** @param {any} surface @returns {TreeSurface} */
function normalizeSurface(surface) {
  const width = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 1280;
  const height = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 768;
  return { width, height };
}

/** @param {any} form @returns {string} */
function formKeyOf(form) {
  return String(form?.formId ?? 'unknown');
}

/**
 * @param {TreeEntry | undefined} entry
 * @param {Uint8Array | null} formBytes
 * @param {Uint8Array | null} infoBytes
 * @param {TreeSurface} surface
 * @returns {boolean}
 */
function entryMatches(entry, formBytes, infoBytes, surface) {
  if (!entry) return false;
  if (entry.formBytes !== formBytes || entry.infoBytes !== infoBytes) return false;
  return entry.tree.surface.width === surface.width && entry.tree.surface.height === surface.height;
}

/**
 * Sprite sets a tree needs: every `requiredSpriteSets` entry plus every set
 * carried by a visible sprite op. Collecting ops (Kind-3 `Sprite` leaves as
 * well as Kind-4 `SpriteGroup` slots) keeps a Kind-3-only set from being
 * dropped by a required-set list that only walked groups.
 * @param {FormTree} tree
 * @returns {string[]}
 */
function prefetchSetsOf(tree) {
  /** @type {Set<string>} */
  const sets = new Set();
  if (typeof tree.requiredSpriteSets === 'function') {
    for (const setNo of tree.requiredSpriteSets()) {
      if (Number.isInteger(setNo) && setNo >= 0) sets.add(String(setNo));
    }
  }
  if (typeof tree.collectVisibleSprites === 'function') {
    for (const op of tree.collectVisibleSprites()) {
      if (op && Number.isInteger(op.set) && op.set >= 0) sets.add(String(op.set));
    }
  }
  return [...sets];
}

/** @param {any} value @returns {any} */
function parsedOf(value) {
  return value && value.parsed ? value.parsed : value;
}

/**
 * @param {any} host
 * @param {Map<number, any> | null} sets
 * @param {number} setNo
 * @returns {any}
 */
function resolveParsed(host, sets, setNo) {
  if (host && typeof host.ensureSprite === 'function') {
    const rec = host.ensureSprite(setNo);
    return rec && rec.st === 'ready' ? parsedOf(rec) : null;
  }
  return sets ? parsedOf(sets.get(setNo)) : null;
}

/**
 * @param {any} host
 * @param {TreeOpts} opts
 * @param {any} parsed
 * @param {number} setNo
 * @returns {(setNo: number, image: number) => { w: number, h: number } | null}
 */
function dimsFor(host, opts, parsed, setNo) {
  if (typeof opts.dims === 'function') return opts.dims;
  if (!host || typeof host.ensureImage !== 'function') return () => null;
  const imageSet = parsed?.header?.imageSetNo ?? setNo;
  return (set, image) => {
    const rec = host.ensureImage(imageSet, image);
    return rec && rec.st === 'ready' && rec.im ? { w: rec.im.w, h: rec.im.h } : null;
  };
}

/**
 * @param {any} host
 * @param {TreeOpts} opts
 * @param {any} parsed
 * @param {number} setNo
 * @returns {(setNo: number, image: number) => { w: number, h: number, rgba?: any } | null}
 */
function imageFor(host, opts, parsed, setNo) {
  if (typeof opts.image === 'function') return opts.image;
  if (!host || typeof host.ensureImage !== 'function') return () => null;
  const imageSet = parsed?.header?.imageSetNo ?? setNo;
  return (set, image) => {
    const rec = host.ensureImage(imageSet, image);
    if (!rec || rec.st !== 'ready' || !rec.im) return null;
    return { w: rec.im.w, h: rec.im.h, rgba: rec.im.rgba };
  };
}

const ROP6_TREE_CLIP_KINDS = new Set([8, 9, 15]);

/**
 * Per-offset device panel clips (container Draw intersection): the
 * intersection of every panel ancestor (kinds 8/9/15) with the node's own
 * anchored rect.
 * @param {any} tree retained FormTree.
 * @returns {Map<number, any>}
 */
function treeClipByOffset(tree) {
  const map = new Map();
  const roots = Array.isArray(tree?.roots) ? tree.roots : (typeof tree?.roots === 'function' ? tree.roots() : []);
  const intersect = (a, b) => {
    if (!a) return { ...b };
    if (!b) return { ...a };
    const x = Math.max(a.x, b.x);
    const y = Math.max(a.y, b.y);
    const r = Math.min(a.x + a.w, b.x + b.w);
    const bot = Math.min(a.y + a.h, b.y + b.h);
    return { x, y, w: Math.max(0, r - x), h: Math.max(0, bot - y) };
  };
  const walk = (node, ancestorClip) => {
    if (!node || typeof node !== 'object') return;
    const rect = { x: node.rect.x, y: node.rect.y, w: node.rect.w, h: node.rect.h };
    const clipRect = intersect(ancestorClip, rect);
    if (Number.isInteger(node.offset)) map.set(node.offset, clipRect);
    const childClip = ROP6_TREE_CLIP_KINDS.has(node.kind) ? clipRect : ancestorClip;
    for (const child of node.children ?? []) walk(child, childClip);
  };
  for (const root of roots) {
    const node = typeof tree.nodeByOffset === 'function' && Number.isInteger(root?.offset)
      ? tree.nodeByOffset(root.offset) ?? root
      : root;
    walk(node, null);
  }
  return map;
}

/**
 * Paint one visible op through the shared frame planner.
 * @param {any} ctx
 * @param {import('../ui/form-tree.js').SpriteOp} op
 * @param {any} host
 * @param {TreeOpts} opts
 * @param {Map<number, any> | null} [clipByOff]
 * @returns {number}
 */
function paintOp(ctx, op, host, opts, clipByOff = null) {
  const sets = opts.sets instanceof Map ? opts.sets : null;
  const parsed = resolveParsed(host, sets, op.set);
  if (!parsed) return 0;
  const oneSet = new Map([[op.set, parsed]]);
  const plan = planRoP6Frame({
    slots: [{ set: op.set, data: op.data }],
    state: 0,
    cutIdx: op.cutIdx,
    sets: oneSet,
    dims: dimsFor(host, opts, parsed, op.set),
    x: op.rect.x,
    y: op.rect.y,
  });
  if (!plan) return 0;
  // Device container clip: panel-ancestor intersection for this control.
  const clip = clipByOff?.get(op.offset) ?? op.rect;
  return paintRoP6FramePlanned(ctx, plan, { image: imageFor(host, opts, parsed, op.set), clip });
}

/**
 * Walk a retained tree's visible sprite ops and blit them.
 * @param {any} ctx
 * @param {FormTree} tree
 * @param {any} host
 * @param {TreeOpts} [opts]
 * @returns {number}
 */
export function paintRop6FormTree(ctx, tree, host, opts = {}) {
  if (!tree || typeof tree.collectVisibleSprites !== 'function') return 0;
  const ops = tree.collectVisibleSprites({
    stateOverride: Number.isInteger(opts.stateOverride) ? /** @type {number} */ (opts.stateOverride) : null,
  });
  let painted = 0;
  const clipByOff = treeClipByOffset(tree);
  for (const op of ops) painted += paintOp(ctx, op, host, opts, clipByOff);
  tree.markClean();
  return painted;
}

/**
 * Retained per-form tree cache + optional async sprite-set prefetch.
 * @param {{ prefetchGate?: any }} [options]
 */
export function createRop6TreePainter({ prefetchGate = null } = {}) {
  /** @type {WeakMap<object, TreeEntry>} */
  const entries = new WeakMap();

  /**
   * @param {any} form
   * @param {TreeOpts} [opts]
   * @returns {FormTree | null}
   */
  function ensureTree(form, opts = {}) {
    if (!form || typeof form !== 'object') return null;
    const surface = normalizeSurface(opts.surface);
    const formBytes = opts.formBytes ?? null;
    const infoBytes = opts.infoBytes ?? null;
    const cached = entries.get(form);
    if (cached && entryMatches(cached, formBytes, infoBytes, surface)) return cached.tree;
    const tree = createRop6FormTree(form, {
      formBytes,
      infoBytes,
      surface,
      defaultState: opts.defaultState ?? null,
    });
    entries.set(form, { formBytes, infoBytes, tree });
    return tree;
  }

  /**
   * @param {any} form
   * @param {TreeOpts} [opts]
   * @returns {Promise<{ formKey: string, ready: boolean, loaded: string[], failed: string[] }>}
   */
  function prefetchForm(form, opts = {}) {
    const formKey = formKeyOf(form);
    const fallback = { formKey, ready: true, loaded: [], failed: [] };
    const tree = ensureTree(form, opts);
    if (!tree || !prefetchGate || typeof prefetchGate.prefetchForm !== 'function') {
      return Promise.resolve(fallback);
    }
    return Promise.resolve(prefetchGate.prefetchForm(formKey, prefetchSetsOf(tree)));
  }

  /**
   * @param {any} form
   * @param {TreeOpts} [opts]
   * @returns {any[]}
   */
  function collectSpriteOps(form, opts = {}) {
    const tree = ensureTree(form, opts);
    if (!tree) return [];
    return tree.collectVisibleSprites({
      stateOverride: Number.isInteger(opts.stateOverride) ? /** @type {number} */ (opts.stateOverride) : null,
    });
  }

  /**
   * @param {any} form
   * @returns {boolean}
   */
  function invalidate(form) {
    if (!form || typeof form !== 'object') return false;
    return entries.delete(form);
  }

  return {
    ensureTree,
    prefetchForm,
    collectSpriteOps,
    invalidate,
  };
}
