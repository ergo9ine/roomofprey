// @ts-check
/** RoP5 retained FormTree painter + per-form tree cache.
 *
 * `createRop5TreePainter` keeps one `FormTree` per parsed form object and
 * only resizes / re-applies hydration per frame; it never re-walks the parsed
 * record tree to rebuild layout. Sprite ops are still produced in the same
 * order/visibility as `form-paint.js`'s former per-frame walk.
 */

import { createRop5FormTree } from '../ui/form-tree.js';
import { paintRoP5Scene } from './scene.js';

/**
 * @typedef {{ width: number, height: number }} TreeSurface
 * @typedef {import('../ui/form-tree.js').FormTree} FormTree
 */

const TREE_CONTAINER_KINDS = new Set([8, 9, 14, 17]);
const MAX_TILE_DRAWS = 4096;

/**
 * @param {any} surface
 * @returns {TreeSurface}
 */
function normalizeSurface(surface) {
  const width = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const height = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  return { width, height };
}

/** @param {any} form @returns {string} */
function formKeyOf(form) {
  const id = form?.formId ?? form?.formIndex;
  return id === undefined || id === null ? 'form' : String(id);
}

/** @param {any} node @returns {boolean} */
function isPaintContainer(node) {
  if (!node) return false;
  if (TREE_CONTAINER_KINDS.has(node.kind)) return true;
  return Array.isArray(node.children) && node.children.length > 0;
}

/** @param {any} ctx2d @returns {boolean} */
function ctxCanClip(ctx2d) {
  const methods = ['save', 'restore', 'beginPath', 'rect', 'clip'];
  for (const method of methods) {
    if (typeof ctx2d?.[method] !== 'function') return false;
  }
  return true;
}

/**
 * @param {any} source
 * @param {any} node
 * @returns {((...args: any[]) => any) | null}
 */
function hookFromSource(source, node) {
  if (!source) return null;
  if (typeof source === 'function') return source;
  if (typeof source !== 'object') return null;
  const keys = [node.regIndex, node.id, node.name];
  for (const key of keys) {
    if (key === null || key === undefined) continue;
    let found = null;
    if (typeof source.get === 'function') found = source.get(key);
    else if (Object.prototype.hasOwnProperty.call(source, key)) found = source[key];
    if (typeof found === 'function') return found;
  }
  return null;
}

/**
 * Resolve an Event-3 OnDraw hook by node regIndex, id, or name.
 * @param {any} options
 * @param {any} node
 * @returns {((...args: any[]) => any) | null}
 */
function resolveNodeHook(options, node) {
  const fromHooks = hookFromSource(options?.hooks, node);
  if (fromHooks) return fromHooks;
  return hookFromSource(options?.onDraw, node);
}

/**
 * @param {any} ctx2d
 * @param {any} tree
 * @param {any} assets
 * @param {any} node
 * @param {any} options
 * @returns {any}
 */
function helperCtxOf(ctx2d, tree, assets, node, options) {
  const call = (/** @type {string} */ name, /** @type {any[]} */ ...args) => (
    typeof tree?.[name] === 'function' ? tree[name](...args) : false
  );
  return {
    ctx: ctx2d,
    tree,
    assets,
    node,
    rect: node.rect,
    viewW: options.viewW,
    viewH: options.viewH,
    setRegVisible: (/** @type {number} */ reg, /** @type {boolean} */ visible) => (
      call('setRegVisible', reg, visible) || call('setVisible', reg, visible)
    ),
    setRegAction: (/** @type {number} */ reg, /** @type {any} */ dataIdx, /** @type {boolean} */ resetCut) => (
      call('setRegAction', reg, dataIdx, resetCut)
    ),
    setRegSprite: (/** @type {number} */ reg, /** @type {any} */ spec) => call('setRegSprite', reg, spec),
    setVisible: (/** @type {number} */ reg, /** @type {boolean} */ visible) => call('setVisible', reg, visible),
    setSprite: (/** @type {number} */ reg, /** @type {any} */ setNo, /** @type {any} */ dataIdx, /** @type {any} */ cutIdx) => (
      call('setSprite', reg, setNo, dataIdx, cutIdx)
    ),
  };
}

/**
 * @param {any} ctx2d
 * @param {any} tree
 * @param {any} node
 * @param {any} assets
 * @param {any} options
 * @returns {number}
 */
function dispatchNodeHook(ctx2d, tree, node, assets, options) {
  const hook = resolveNodeHook(options, node);
  if (!hook) return 0;
  const helper = helperCtxOf(ctx2d, tree, assets, node, options);
  const ret = hook(ctx2d, node, node.rect, helper);
  if (typeof ret === 'number' && Number.isFinite(ret)) return ret;
  return ret === false ? 0 : 1;
}

/**
 * @param {any} assets
 * @param {number} setNo
 * @param {number} imgNo
 * @returns {{ drawable: any, w: number, h: number } | null}
 */
function imageEntryOf(assets, setNo, imgNo) {
  const entry = assets?.imageAt?.(setNo, imgNo);
  if (!entry) return null;
  if (typeof entry === 'object' && 'drawable' in entry) {
    if (!entry.drawable) return null;
    const w = Number(entry.w) || Number(entry.drawable.w ?? entry.drawable.width) || 0;
    const h = Number(entry.h) || Number(entry.drawable.h ?? entry.drawable.height) || 0;
    return { drawable: entry.drawable, w, h };
  }
  const w = Number(entry.w ?? entry.width) || 0;
  const h = Number(entry.h ?? entry.height) || 0;
  return { drawable: entry, w, h };
}

/**
 * @param {any} ctx2d
 * @param {any} op
 * @param {any} assets
 * @returns {number}
 */
function paintTreeImageOp(ctx2d, op, assets) {
  if (typeof ctx2d?.drawImage !== 'function') return 0;
  const setNo = op.image?.setNo ?? op.setNo;
  const imgNo = op.image?.imgNo ?? op.imgNo;
  if (!Number.isInteger(setNo) || !Number.isInteger(imgNo)) return 0;
  const image = imageEntryOf(assets, setNo, imgNo);
  if (!image) return 0;
  if (op.tiling !== true) {
    ctx2d.drawImage(image.drawable, op.x, op.y);
    return 1;
  }
  const tileW = image.w > 0 ? image.w : op.w;
  const tileH = image.h > 0 ? image.h : op.h;
  if (!(tileW > 0) || !(tileH > 0)) return 0;
  let painted = 0;
  for (let y = op.y; y < op.y + op.h && painted < MAX_TILE_DRAWS; y += tileH) {
    for (let x = op.x; x < op.x + op.w && painted < MAX_TILE_DRAWS; x += tileW) {
      ctx2d.drawImage(image.drawable, x, y, tileW, tileH);
      painted += 1;
    }
  }
  return painted;
}

/** @param {any} color @returns {string | null} */
function cssColorOf(color) {
  if (typeof color === 'string' && color.length > 0) return color;
  if (!Number.isFinite(color)) return null;
  const c = /** @type {number} */ (color) >>> 0;
  const r = (c >>> 16) & 0xff;
  const g = (c >>> 8) & 0xff;
  const b = c & 0xff;
  const a = ((c >>> 24) & 0xff) / 255;
  return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
}

/**
 * @param {any} ctx2d
 * @param {any} op
 * @returns {number}
 */
function paintTreeRectOp(ctx2d, op) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const color = cssColorOf(op.color ?? op.el?.color);
  if (color === null) return 0;
  const alpha = Number.isFinite(op.alpha) ? Math.max(0, Math.min(1, op.alpha)) : 1;
  if (alpha <= 0) return 0;
  const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  if (canSave) ctx2d.save();
  try {
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = color;
    ctx2d.fillRect(op.x, op.y, op.w, op.h);
  } finally {
    if (canSave) ctx2d.restore();
    else if (typeof ctx2d === 'object') ctx2d.globalAlpha = 1;
  }
  return 1;
}

/**
 * @param {any} ctx2d
 * @param {any} op
 * @param {any} assets
 * @param {any} options
 * @returns {number}
 */
function paintTreeOp(ctx2d, op, assets, options) {
  if (!op) return 0;
  if (op.kind === 'sprite') {
    return paintRoP5Scene(ctx2d, { ops: [op], viewW: options.viewW, viewH: options.viewH }, assets);
  }
  if (op.kind === 'image') return paintTreeImageOp(ctx2d, op, assets);
  if (op.kind === 'rect') return paintTreeRectOp(ctx2d, op);
  return 0;
}

/**
 * Forms 18/19 (`Select2`/`Select3`) carry two talkbox sprite groups in
 * the bin: the big box container (regs 18-21, every variant authored
 * hidden) and the small box container (regs 22-25, authored-visible
 * variant `5:4`). The native select Draw never paints the small box —
 * the question talkbox is the big `5:0` box painted by the choice
 * chrome — so the authored-visible small-box sprite is suppressed on
 * these two forms.
 * @param {any} tree
 * @param {any} node
 * @returns {boolean}
 */
function isSuppressedSelectSmallTalkBox(tree, node) {
  const formId = tree?.formId;
  if (formId !== 18 && formId !== 19) return false;
  return node?.spriteSetId === 5 && node?.spriteIndex === 4;
}

/**
 * @param {any} ctx2d
 * @param {any} tree
 * @param {any} node
 * @param {any} assets
 * @param {any} options
 * @returns {number}
 */
function paintNodeSelf(ctx2d, tree, node, assets, options) {
  let painted = dispatchNodeHook(ctx2d, tree, node, assets, options);
  if (isSuppressedSelectSmallTalkBox(tree, node)) return painted;
  const op = typeof tree.opForNode === 'function' ? tree.opForNode(node) : null;
  if (op) painted += paintTreeOp(ctx2d, op, assets, options);
  return painted;
}

/**
 * @param {any} ctx2d
 * @param {any} tree
 * @param {any[]} children
 * @param {any} assets
 * @param {any} options
 * @returns {number}
 */
function walkPaintChildren(ctx2d, tree, children, assets, options) {
  let painted = 0;
  for (const child of children) {
    painted += walkPaintNode(ctx2d, tree, child, assets, options);
  }
  return painted;
}

/**
 * @param {any} ctx2d
 * @param {any} tree
 * @param {any} node
 * @param {any} assets
 * @param {any} options
 * @returns {number}
 */
function walkPaintContainer(ctx2d, tree, node, assets, options) {
  const paintAll = () => (
    paintNodeSelf(ctx2d, tree, node, assets, options)
    + walkPaintChildren(ctx2d, tree, node.children ?? [], assets, options)
  );
  const rect = node.rect;
  const wantsClip = node.clip !== false && rect && rect.w > 0 && rect.h > 0;
  if (!wantsClip || !ctxCanClip(ctx2d)) return paintAll();
  ctx2d.save();
  ctx2d.beginPath();
  ctx2d.rect(rect.x, rect.y, rect.w, rect.h);
  ctx2d.clip();
  try {
    return paintAll();
  } finally {
    ctx2d.restore();
  }
}

/**
 * Walk the retained tree in draw order; containers push their clip scope
 * (flClipBoxPush parity) around their own OnDraw hook and their children.
 * @param {any} ctx2d
 * @param {any} tree
 * @param {any} node
 * @param {any} assets
 * @param {any} options
 * @returns {number}
 */
function walkPaintNode(ctx2d, tree, node, assets, options) {
  if (!node) return 0;
  if (!node.effectiveVisible && !node.spriteOverridden) return 0;
  if (isPaintContainer(node)) return walkPaintContainer(ctx2d, tree, node, assets, options);
  return paintNodeSelf(ctx2d, tree, node, assets, options);
}

/**
 * Paint one retained tree's visible sprite ops through the scene painter.
 * Optional `onDraw` / `hooks` entries (`regIndex` / `id` / `name` keyed) are
 * dispatched as Event-3 callbacks inside each visible container's clip scope.
 * @param {any} ctx2d
 * @param {FormTree} tree
 * @param {any} assets
 * @param {{ viewW?: number, viewH?: number, onDraw?: any, hooks?: any }} [options]
 * @returns {number}
 */
export function paintRop5FormTree(ctx2d, tree, assets, { viewW = 960, viewH = 640, onDraw = null, hooks = null } = {}) {
  if (!tree || typeof tree.collectVisibleSprites !== 'function') return 0;
  const options = { viewW, viewH, onDraw, hooks };
  let painted = 0;
  if (Array.isArray(tree.roots) && typeof tree.opForNode === 'function') {
    for (const root of tree.roots) painted += walkPaintNode(ctx2d, tree, root, assets, options);
  } else {
    painted = paintRoP5Scene(ctx2d, { ops: tree.collectVisibleSprites(), viewW, viewH }, assets);
  }
  tree.markClean?.();
  return painted;
}

/**
 * Retained per-form tree cache + optional async sprite-set prefetch.
 * @param {{ prefetchGate?: any, onDraw?: any, hooks?: any }} [options]
 */
export function createRop5TreePainter({ prefetchGate = null, onDraw = null, hooks = null } = {}) {
  /** @type {WeakMap<object, FormTree>} */
  const trees = new WeakMap();

  /**
   * @param {any} form
   * @param {{ surface?: TreeSurface, hydration?: any, unreadCount?: number, activeRegs?: Set<number> | number[] | null }} [opts]
   * @returns {FormTree | null}
   */
  function ensureTree(form, opts = {}) {
    if (!form || typeof form !== 'object') return null;
    const surface = normalizeSurface(opts.surface);
    const hydration = opts.hydration ?? null;
    const existing = trees.get(form);
    if (existing) {
      existing.resize(surface.width, surface.height);
      existing.applyHydration(hydration, opts.unreadCount, opts.activeRegs ?? null);
      return existing;
    }
    const tree = createRop5FormTree(form, {
      surface,
      hydration,
      unreadCount: opts.unreadCount,
      activeRegs: opts.activeRegs ?? null,
    });
    trees.set(form, tree);
    return tree;
  }

  /**
   * Advance the retained tree's sprite cuts one frame.
   * @param {any} form
   * @param {{ surface?: TreeSurface, hydration?: any, unreadCount?: number, activeRegs?: Set<number> | number[] | null, cutDataLookup?: any, cutData?: any, onSpriteEnd?: ((node: any, repeatMode: number) => void) | null }} [opts]
   * @param {any} spriteLookup function | Map | assets-like sprite-set lookup
   * @param {any} [cutDataLookup] optional `(setNo, dataIdx) => data` / mount
   * @returns {boolean} true when any visible node advanced its cut
   */
  function stepFormAnimations(form, opts = {}, spriteLookup = null, cutDataLookup = null) {
    const tree = ensureTree(form, opts);
    if (!tree || typeof tree.stepAnimations !== 'function') return false;
    const cutSource = cutDataLookup ?? opts.cutDataLookup ?? opts.cutData ?? null;
    return tree.stepAnimations(spriteLookup, cutSource, opts.onSpriteEnd ?? null);
  }

  /**
   * Prefetch every visible sprite set of `form` through the gate.
   * @param {any} form
   * @param {{ surface?: TreeSurface, hydration?: any, unreadCount?: number }} [opts]
   * @returns {Promise<{ formKey: string, ready: boolean, loaded: string[], failed: string[] }>}
   */
  function prefetchForm(form, opts = {}) {
    const formKey = formKeyOf(form);
    const tree = ensureTree(form, opts);
    const fallback = { formKey, ready: true, loaded: [], failed: [] };
    if (!tree) return Promise.resolve(fallback);
    const setNos = tree.requiredSpriteSets();
    if (!prefetchGate || typeof prefetchGate.prefetchForm !== 'function') return Promise.resolve(fallback);
    return Promise.resolve(prefetchGate.prefetchForm(formKey, setNos));
  }

  /**
   * @param {any} form
   * @param {{ surface?: TreeSurface, hydration?: any, unreadCount?: number }} [opts]
   * @returns {any[]}
   */
  function collectSpriteOps(form, opts = {}) {
    const tree = ensureTree(form, opts);
    return tree ? tree.collectVisibleSprites() : [];
  }

  /**
   * @param {any} ctx2d
   * @param {any} form
   * @param {any} assets
   * @param {{ surface?: TreeSurface, hydration?: any, unreadCount?: number, viewW?: number, viewH?: number, onDraw?: any, hooks?: any }} [opts]
   * @returns {number}
   */
  function paintTreeSprites(ctx2d, form, assets, opts = {}) {
    const tree = ensureTree(form, opts);
    if (!tree) return 0;
    const surface = normalizeSurface(opts.surface);
    const requestedW = Number(opts.viewW);
    const requestedH = Number(opts.viewH);
    const viewW = Number.isFinite(requestedW) && requestedW > 0 ? requestedW : surface.width;
    const viewH = Number.isFinite(requestedH) && requestedH > 0 ? requestedH : surface.height;
    return paintRop5FormTree(ctx2d, tree, assets, {
      viewW,
      viewH,
      onDraw: opts.onDraw ?? onDraw,
      hooks: opts.hooks ?? hooks,
    });
  }

  /**
   * Drop the retained tree for one parsed form object.
   * @param {any} form
   * @returns {boolean}
   */
  function invalidate(form) {
    if (!form || typeof form !== 'object') return false;
    return trees.delete(form);
  }

  return {
    ensureTree,
    stepFormAnimations,
    prefetchForm,
    collectSpriteOps,
    paintTreeSprites,
    invalidate,
  };
}
