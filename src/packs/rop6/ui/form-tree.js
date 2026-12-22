// @ts-check
/** RoP6 retained UI form tree (`FormTree`) over one parsed `gameui` record.
 *
 * A retained, renderer-agnostic mirror of `parseRoP6Form`: anchored runtime
 * rects (the same `rop6AdjustFormTree` cascade the device writes back on
 * resize), decoded Sprite/SpriteGroup/Custom leaf tails, and dirty/version
 * tracking. `render/tree-painter.js` reuses one tree per parsed form and walks
 * it for sprite ops instead of rebuilding geometry per frame.
 *
 * Visibility/order semantics follow the engine hit/paint rules re-derived in
 * `hittest.js`: `ROP6_ID_HIDDEN` hides a subtree, `ROP6_ID_SWALLOW` kills a
 * hit subtree, `ROP6_ID_DRAWPAGE` tests only the selected page child, child
 * z-order is reverse construction order, and `HitTestImpl` walks up to the
 * nearest Touchable ancestor.
 */

import {
  ROP6_CONTAINER_KINDS,
  ROP6_ID_DRAWPAGE,
  ROP6_ID_HIDDEN,
  ROP6_ID_MODAL_MASK,
  ROP6_ID_SELF_HIT,
  ROP6_ID_SWALLOW,
  rop6RuntimeSpriteIdWord,
  rop6UiStringAt,
} from './forms.js';
import { rop6AdjustFormTree } from './summary.js';
import { rop6UiFormElements } from './binder.js';
import { isTouchable } from './hittest.js';

/** `ChangeState` tbb (0x1bc430): state -> slot index. */
export const ROP6_SPRITEGROUP_STATE_TO_SLOT = Object.freeze({ 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 3 });

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} TreeRect
 * @typedef {{ width: number, height: number }} TreeSurface
 * @typedef {{ set: number, data: number }} TreeSlot
 * @typedef {object} FormTreeNode
 * @property {number} offset
 * @property {number} kind
 * @property {string} kindName
 * @property {number} idWord
 * @property {string | null} name
 * @property {number | null} regIndex
 * @property {TreeRect} rect
 * @property {boolean} ownHidden
 * @property {boolean | null} visibleOverride
 * @property {boolean} effectiveVisible
 * @property {number} drawPage
 * @property {number} spriteSetId
 * @property {number} spriteIndex
 * @property {TreeSlot[] | null} slots
 * @property {number} parentLinkOffset
 * @property {number} soundNameOffset
 * @property {string | null} soundName
 * @property {number} state
 * @property {number} cutIdx
 * @property {number} tick
 * @property {string | null} text
 * @property {boolean} dirty
 * @property {FormTreeNode[]} children
 * @typedef {{ offset: number, name: string | null, kind: number, rect: TreeRect, clip: TreeRect, set: number, data: number, cutIdx: number, tick: number, state: number }} SpriteOp
 * @typedef {{ stateOverride?: number | null, drawPageOf?: ((node: FormTreeNode) => number) | null }} HitOpts
 */

/** @param {any} surface @returns {TreeSurface} */
function normalizeSurface(surface) {
  const width = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 1280;
  const height = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 768;
  return { width, height };
}

/** @param {any} form @returns {number | null} */
function formIdOf(form) {
  return Number.isInteger(form?.formId) ? form.formId : null;
}

/** @param {any} form @returns {Map<any, number>} */
function regIndexMapOf(form) {
  const map = new Map();
  const order = Array.isArray(form?.regOrder) ? form.regOrder : [];
  for (let i = 0; i < order.length; i += 1) map.set(order[i], i);
  return map;
}

/**
 * @param {any} control
 * @param {Uint8Array | null} infoBytes
 * @returns {string | null}
 */
function soundNameOf(control, infoBytes) {
  if (!infoBytes || control?.kind !== 4) return null;
  const off = Number.isInteger(control?.tail?.soundNameOffset) ? control.tail.soundNameOffset : -1;
  if (off < 0) return null;
  try {
    return rop6UiStringAt(infoBytes, off);
  } catch {
    /* expected: an unreadable pool offset leaves the sound name unnamed */
    return null;
  }
}

/**
 * @param {any} control
 * @param {number} kind
 * @param {number | null} defaultState
 * @returns {number}
 */
function initialStateOf(control, kind, defaultState) {
  if (kind !== 4) return 0;
  if (Number.isInteger(defaultState)) return /** @type {number} */ (defaultState);
  const slot0 = control?.tail?.slots?.[0];
  if (slot0 && slot0.set >= 0 && slot0.data >= 0) return 0;
  return 1; // Construct @0x1bc84e-0x1bc86c falls back to ChangeState(1)
}

/**
 * @param {any} control
 * @param {Map<number, any> | null} adj
 * @param {number} parentX
 * @param {number} parentY
 * @returns {TreeRect}
 */
function rectOf(control, adj, parentX, parentY) {
  const adjusted = adj ? adj.get(control?.offset) : null;
  if (adjusted) return { x: adjusted.x, y: adjusted.y, w: adjusted.w, h: adjusted.h };
  const x = parentX + (control?.runtimeX ?? control?.x ?? 0);
  const y = parentY + (control?.runtimeY ?? control?.y ?? 0);
  return {
    x,
    y,
    w: control?.runtimeW ?? control?.w ?? 0,
    h: control?.runtimeH ?? control?.h ?? 0,
  };
}

/** @param {any} value @param {number} fallback @returns {number} */
function intOf(value, fallback) {
  return Number.isInteger(value) ? value : fallback;
}

/**
 * @param {any} control
 * @param {number} kind
 * @returns {TreeSlot[] | null}
 */
function slotsOf(control, kind) {
  if (kind !== 4) return null;
  const slots = control?.tail?.slots;
  if (!Array.isArray(slots)) return null;
  return slots.map((/** @type {TreeSlot} */ slot) => ({ set: slot.set, data: slot.data }));
}

/**
 * @param {any} control
 * @param {number} kind
 * @param {string} field
 * @param {number} fallback
 * @returns {number}
 */
function tailFieldOf(control, kind, field, fallback) {
  if (kind !== 3 && kind !== 4) return fallback;
  return intOf(control?.tail?.[field], fallback);
}

/**
 * @typedef {{ regIndex: Map<any, number>, elements: Map<number, any> | null, infoBytes: Uint8Array | null, adj: Map<number, any> | null, defaultState: number | null }} BuildCtx
 */

/**
 * @param {any} control
 * @param {number | null} regIndex
 * @param {BuildCtx} ctx
 * @param {TreeRect} rect
 * @returns {FormTreeNode}
 */
function baseNode(control, regIndex, ctx, rect) {
  const kind = intOf(control?.kind, -1);
  const idWord = rop6RuntimeSpriteIdWord(kind, control?.idWord ?? 0);
  return {
    offset: intOf(control?.offset, -1),
    kind,
    kindName: typeof control?.kindName === 'string' ? control.kindName : 'Unknown',
    idWord,
    name: ctx.elements?.get(control?.offset)?.name ?? null,
    regIndex,
    rect,
    ownHidden: (idWord & ROP6_ID_HIDDEN) !== 0,
    visibleOverride: null,
    effectiveVisible: false,
    drawPage: 0,
    spriteSetId: tailFieldOf(control, kind, 'spriteSetId', -1),
    spriteIndex: tailFieldOf(control, kind, 'spriteIndex', -1),
    slots: slotsOf(control, kind),
    parentLinkOffset: kind === 4 ? intOf(control?.tail?.parentLinkOffset, -1) : -1,
    soundNameOffset: kind === 4 ? intOf(control?.tail?.soundNameOffset, -1) : -1,
    soundName: soundNameOf(control, ctx.infoBytes),
    state: initialStateOf(control, kind, ctx.defaultState),
    cutIdx: 0,
    tick: 0,
    text: null,
    dirty: true,
    children: [],
  };
}

/**
 * @param {FormTreeNode} node
 * @param {any} control
 * @param {BuildCtx} ctx
 */
function fillChildren(node, control, ctx) {
  const children = Array.isArray(control?.children) ? control.children : [];
  for (const child of children) {
    const rect = rectOf(child, ctx.adj, node.rect.x, node.rect.y);
    const childNode = baseNode(child, ctx.regIndex.get(child) ?? null, ctx, rect);
    fillChildren(childNode, child, ctx);
    node.children.push(childNode);
  }
}

/**
 * @param {any[]} elements
 * @returns {Map<number, any>}
 */
function elementMapOf(elements) {
  const map = new Map();
  for (const el of elements) {
    if (Number.isInteger(el?.offset)) map.set(el.offset, el);
  }
  return map;
}

/** @param {FormTreeNode[]} roots */
function recomputeVisibility(roots) {
  /**
   * @param {FormTreeNode} node
   * @param {boolean} ancestorHidden
   */
  const visit = (node, ancestorHidden) => {
    const overridden = node.visibleOverride;
    let selfHidden = node.ownHidden;
    if (overridden === false) selfHidden = true;
    else if (overridden === true) selfHidden = false;
    const hidden = ancestorHidden || selfHidden;
    node.effectiveVisible = !hidden;
    for (const child of node.children) visit(child, hidden);
  };
  for (const root of roots) visit(root, false);
}

/** @param {number} state @returns {number | null} */
function slotIndexForState(state) {
  return Object.prototype.hasOwnProperty.call(ROP6_SPRITEGROUP_STATE_TO_SLOT, state)
    ? ROP6_SPRITEGROUP_STATE_TO_SLOT[/** @type {0 | 1 | 2 | 3 | 4 | 5} */ (state)]
    : null;
}

/** @param {TreeRect} rect @param {number} x @param {number} y @returns {boolean} */
function inside(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

/** @param {number} kind @returns {boolean} */
function isContainerKind(kind) {
  return Object.prototype.hasOwnProperty.call(ROP6_CONTAINER_KINDS, kind);
}

/**
 * Native container draw pushes the inherited clip at original 0x1ba240 and theater 0x244a78.
 * @param {TreeRect} a
 * @param {TreeRect} b
 * @returns {TreeRect}
 */
function intersectRect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
}

/**
 * Draw clip for one control from its inherited ancestor clip.
 * Container controls intersect the inherited clip with their own rect.
 * Sprite controls inherit the clip without their own rect.
 * Other controls keep the direct own rect intersection used by cached rows.
 * @param {number} kind
 * @param {TreeRect} rect
 * @param {TreeRect} inherited
 * @returns {TreeRect}
 */
export function rop6FormDrawClip(kind, rect, inherited) {
  if (kind === 3 || kind === 4) return { ...inherited };
  return intersectRect(inherited, rect);
}

/**
 * @param {FormTreeNode} node
 * @param {SpriteOp[]} ops
 * @param {number | null} stateValue
 * @param {TreeRect} clip
 */
function pushGroupOp(node, ops, stateValue, clip) {
  const state = stateValue === null ? node.state : stateValue;
  const idx = slotIndexForState(state);
  if (idx === null) return;
  const slot = node.slots ? node.slots[idx] : null;
  if (!slot || slot.set < 0 || slot.data < 0) return;
  ops.push({
    offset: node.offset,
    name: node.name,
    kind: node.kind,
    rect: { ...node.rect },
    clip: { ...clip },
    set: slot.set,
    data: slot.data,
    cutIdx: node.cutIdx,
    tick: node.tick,
    state,
  });
}

/**
 * @param {FormTreeNode} node
 * @param {SpriteOp[]} ops
 * @param {TreeRect} clip
 */
function pushSpriteOp(node, ops, clip) {
  if (node.spriteSetId < 0 || node.spriteIndex < 0) return;
  ops.push({
    offset: node.offset,
    name: node.name,
    kind: node.kind,
    rect: { ...node.rect },
    clip: { ...clip },
    set: node.spriteSetId,
    data: node.spriteIndex,
    cutIdx: node.cutIdx,
    tick: node.tick,
    state: node.state,
  });
}

/**
 * @param {FormTreeNode[]} roots
 * @param {number | null} stateOverride
 * @param {TreeSurface} surface
 * @returns {SpriteOp[]}
 */
function collectSprites(roots, stateOverride, surface) {
  /** @type {SpriteOp[]} */
  const ops = [];
  /**
   * @param {FormTreeNode} node
   * @param {TreeRect} clip
   */
  const visit = (node, clip) => {
    if (!node.effectiveVisible) return;
    const drawClip = rop6FormDrawClip(node.kind, node.rect, clip);
    if (node.kind === 3) pushSpriteOp(node, ops, drawClip);
    if (node.kind === 4) pushGroupOp(node, ops, stateOverride, drawClip);
    const childClip = isContainerKind(node.kind) ? drawClip : clip;
    if ((node.idWord & ROP6_ID_DRAWPAGE) !== 0) {
      const page = node.children[node.drawPage];
      if (page) visit(page, childClip);
      return;
    }
    for (const child of node.children) visit(child, childClip);
  };
  const surfaceClip = { x: 0, y: 0, w: surface.width, h: surface.height };
  for (const root of roots) visit(root, surfaceClip);
  return ops;
}

/**
 * @param {FormTreeNode} node
 * @param {number} x
 * @param {number} y
 * @param {HitOpts} opts
 * @param {FormTreeNode[]} chain
 * @returns {FormTreeNode | null}
 */
function hitChildren(node, x, y, opts, chain) {
  if ((node.idWord & ROP6_ID_DRAWPAGE) !== 0) {
    const requested = typeof opts.drawPageOf === 'function' ? opts.drawPageOf(node) : null;
    const pageIdx = Number.isInteger(requested) ? /** @type {number} */ (requested) : node.drawPage;
    const page = node.children[pageIdx];
    return page ? hitVisit(page, x, y, opts, chain) : null;
  }
  for (let i = node.children.length - 1; i >= 0; i -= 1) {
    const hit = hitVisit(node.children[i], x, y, opts, chain);
    if (hit) return hit;
  }
  return null;
}

/**
 * @param {FormTreeNode} node
 * @param {number} x
 * @param {number} y
 * @param {HitOpts} opts
 * @param {FormTreeNode[]} chain
 * @returns {FormTreeNode | null}
 */
function hitVisit(node, x, y, opts, chain) {
  if (!node.effectiveVisible) return null;
  if ((node.idWord & ROP6_ID_SWALLOW) !== 0) return null;
  if (!inside(node.rect, x, y)) return null;
  if (node.kind !== 3 && node.kind !== 4 && node.children.length > 0) {
    chain.push(node);
    const child = hitChildren(node, x, y, opts, chain);
    if (child) return child;
    chain.pop();
    if ((node.idWord & ROP6_ID_SELF_HIT) === 0) return null;
    chain.push(node);
    return node;
  }
  if ((node.idWord & ROP6_ID_SELF_HIT) === 0) return null;
  chain.push(node);
  return node;
}

/**
 * @param {FormTreeNode[]} roots
 * @param {number} x
 * @param {number} y
 * @param {HitOpts} opts
 * @returns {FormTreeNode | null}
 */
function findHit(roots, x, y, opts) {
  /** @type {FormTreeNode[]} */
  const chain = [];
  for (let i = roots.length - 1; i >= 0; i -= 1) {
    if (hitVisit(roots[i], x, y, opts, chain)) break;
    chain.length = 0;
  }
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    if (isTouchable(chain[i])) return chain[i];
  }
  return null;
}

/** @param {FormTreeNode} node @returns {any} */
function snapshotNode(node) {
  return {
    offset: node.offset,
    kind: node.kind,
    kindName: node.kindName,
    idWord: node.idWord,
    name: node.name,
    regIndex: node.regIndex,
    rect: { ...node.rect },
    ownHidden: node.ownHidden,
    visibleOverride: node.visibleOverride,
    effectiveVisible: node.effectiveVisible,
    drawPage: node.drawPage,
    spriteSetId: node.spriteSetId,
    spriteIndex: node.spriteIndex,
    slots: node.slots ? node.slots.map((slot) => ({ ...slot })) : null,
    parentLinkOffset: node.parentLinkOffset,
    soundNameOffset: node.soundNameOffset,
    soundName: node.soundName,
    state: node.state,
    cutIdx: node.cutIdx,
    tick: node.tick,
    text: node.text,
    dirty: node.dirty,
    children: node.children.map(snapshotNode),
  };
}

/**
 * @typedef {object} FormTree
 * @property {number | null} formId
 * @property {any} header
 * @property {TreeSurface} surface
 * @property {number} version
 * @property {boolean} dirty
 * @property {(target: number | string, visible: boolean) => boolean} setVisible
 * @property {(target: number | string, state: number) => boolean} setState
 * @property {(target: number | string, setNo: number, dataIdx: number, cutIdx?: number) => boolean} setSprite
 * @property {(target: number | string, text: string | null) => boolean} setText
 * @property {(target: number | string, tick: number) => boolean} setTick
 * @property {(target: number | string, pageIndex: number) => boolean} setDrawPage
 * @property {() => void} markClean
 * @property {(offset: number) => FormTreeNode | null} nodeByOffset
 * @property {(name: string) => FormTreeNode | null} nodeByName
 * @property {(regIndex: number) => FormTreeNode | null} nodeByReg
 * @property {() => number[]} requiredSpriteSets
 * @property {(opts?: { stateOverride?: number | null }) => SpriteOp[]} collectVisibleSprites
 * @property {(x: number, y: number, opts?: HitOpts) => FormTreeNode | null} hitTest
 * @property {() => any} snapshot
 * @typedef {object} TreeState
 * @property {any} form
 * @property {number | null} formId
 * @property {TreeSurface} surface
 * @property {FormTreeNode[]} roots
 * @property {FormTreeNode[]} nodes
 * @property {Map<number, FormTreeNode>} byOffset
 * @property {Map<string, FormTreeNode>} byName
 * @property {Map<number, FormTreeNode>} byReg
 * @property {number} version
 * @property {boolean} dirty
 */

/** @param {TreeState} state @returns {any} */
function bumpTree(state) {
  state.version += 1;
  state.dirty = true;
}

/**
 * @param {TreeState} state
 * @param {number | string} target
 * @returns {FormTreeNode | null}
 */
function nodeOf(state, target) {
  if (typeof target === 'string') return state.byName.get(target) ?? null;
  return Number.isInteger(target) ? (state.byOffset.get(target) ?? null) : null;
}

/**
 * @param {TreeState} state
 * @param {number | string} target
 * @param {boolean} visible
 * @returns {boolean}
 */
function setTreeVisible(state, target, visible) {
  const node = nodeOf(state, target);
  if (!node) return false;
  node.visibleOverride = Boolean(visible);
  node.dirty = true;
  recomputeVisibility(state.roots);
  bumpTree(state);
  return true;
}

/**
 * @param {TreeState} state
 * @param {number | string} target
 * @param {number} value
 * @returns {boolean}
 */
function setTreeState(state, target, value) {
  const node = nodeOf(state, target);
  if (!node || node.kind !== 4) return false;
  if (!Number.isInteger(value) || value < -1 || value > 5) return false;
  node.state = value;
  node.dirty = true;
  bumpTree(state);
  return true;
}

/**
 * @param {TreeState} state
 * @param {number | string} target
 * @param {number} setNo
 * @param {number} dataIdx
 * @param {number} [cutIdx]
 * @returns {boolean}
 */
function setTreeSprite(state, target, setNo, dataIdx, cutIdx = 0) {
  const node = nodeOf(state, target);
  if (!node || !Number.isInteger(setNo) || !Number.isInteger(dataIdx)) return false;
  if (node.kind === 4) {
    const idx = slotIndexForState(node.state);
    if (idx === null) return false;
    node.slots = node.slots ?? [];
    node.slots[idx] = { set: setNo, data: dataIdx };
  } else if (node.kind === 3) {
    node.spriteSetId = setNo;
    node.spriteIndex = dataIdx;
  } else {
    return false;
  }
  node.cutIdx = Number.isInteger(cutIdx) ? cutIdx : 0;
  node.dirty = true;
  bumpTree(state);
  return true;
}

/**
 * @param {TreeState} state
 * @param {number | string} target
 * @param {string | null} text
 * @returns {boolean}
 */
function setTreeText(state, target, text) {
  const node = nodeOf(state, target);
  if (!node) return false;
  node.text = text === null || text === undefined ? null : String(text);
  node.dirty = true;
  bumpTree(state);
  return true;
}

/**
 * @param {TreeState} state
 * @param {number | string} target
 * @param {number} tick
 * @returns {boolean}
 */
function setTreeTick(state, target, tick) {
  const node = nodeOf(state, target);
  if (!node || !Number.isInteger(tick) || tick < 0) return false;
  node.tick = tick;
  node.dirty = true;
  bumpTree(state);
  return true;
}

/**
 * @param {TreeState} state
 * @param {number | string} target
 * @param {number} pageIndex
 * @returns {boolean}
 */
function setTreeDrawPage(state, target, pageIndex) {
  const node = nodeOf(state, target);
  if (!node || !Number.isInteger(pageIndex) || pageIndex < 0) return false;
  node.drawPage = pageIndex;
  node.dirty = true;
  bumpTree(state);
  return true;
}

/**
 * Active slot plus every available slot of a visible SpriteGroup node.
 * @param {FormTreeNode} node
 * @param {Set<number>} out
 */
function addGroupSets(node, out) {
  const idx = slotIndexForState(node.state);
  const active = idx === null || !node.slots ? null : node.slots[idx];
  if (active && active.set >= 0 && active.data >= 0) out.add(active.set);
  for (const slot of node.slots ?? []) {
    if (slot.set >= 0 && slot.data >= 0) out.add(slot.set);
  }
}

/** @param {TreeState} state @returns {number[]} */
function requiredTreeSpriteSets(state) {
  const out = new Set();
  for (const node of state.nodes) {
    if (!node.effectiveVisible) continue;
    if (node.kind === 3 && node.spriteSetId >= 0 && node.spriteIndex >= 0) out.add(node.spriteSetId);
    if (node.kind === 4) addGroupSets(node, out);
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * @param {TreeState} state
 * @param {number} x
 * @param {number} y
 * @param {HitOpts} opts
 * @returns {FormTreeNode | null}
 */
function treeHitTest(state, x, y, opts) {
  if ((((state.form?.header?.idWord ?? 0) >>> 0) & ROP6_ID_MODAL_MASK) !== 0) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return findHit(state.roots, x, y, opts);
}

/** @param {TreeState} state @returns {any} */
function snapshotTree(state) {
  return {
    formId: state.formId,
    surface: { ...state.surface },
    version: state.version,
    dirty: state.dirty,
    nodes: state.roots.map(snapshotNode),
  };
}

/**
 * @param {TreeState} state
 * @returns {FormTree}
 */
function buildTreeApi(state) {
  return /** @type {FormTree} */ ({
    formId: state.formId,
    header: state.form?.header ?? null,
    get surface() { return { ...state.surface }; },
    get version() { return state.version; },
    get dirty() { return state.dirty; },
    setVisible: (target, visible) => setTreeVisible(state, target, visible),
    setState: (target, value) => setTreeState(state, target, value),
    setSprite: (target, setNo, dataIdx, cutIdx) => setTreeSprite(state, target, setNo, dataIdx, cutIdx),
    setText: (target, text) => setTreeText(state, target, text),
    setTick: (target, tick) => setTreeTick(state, target, tick),
    setDrawPage: (target, pageIndex) => setTreeDrawPage(state, target, pageIndex),
    markClean() {
      for (const node of state.nodes) node.dirty = false;
      state.dirty = false;
    },
    nodeByOffset: (offset) => state.byOffset.get(offset) ?? null,
    nodeByName: (name) => state.byName.get(name) ?? null,
    nodeByReg: (regIndex) => state.byReg.get(regIndex) ?? null,
    requiredSpriteSets: () => requiredTreeSpriteSets(state),
    collectVisibleSprites: (opts = {}) => collectSprites(
      state.roots,
      Number.isInteger(opts.stateOverride) ? /** @type {number} */ (opts.stateOverride) : null,
      state.surface,
    ),
    hitTest: (x, y, opts = {}) => treeHitTest(state, x, y, opts),
    snapshot: () => snapshotTree(state),
  });
}

/**
 * Build the retained tree for one parsed form.
 * @param {any} form
 * @param {{ formBytes?: Uint8Array | null, infoBytes?: Uint8Array | null, surface?: TreeSurface, defaultState?: number | null }} [options]
 * @returns {FormTree}
 */
export function createRop6FormTree(form, {
  formBytes = null,
  infoBytes = null,
  surface = { width: 1280, height: 768 },
  defaultState = null,
} = {}) {
  const surf = normalizeSurface(surface);
  /** @type {Map<number, any> | null} */
  let adj = null;
  if (formBytes) adj = rop6AdjustFormTree(form, formBytes);
  /** @type {Map<number, any> | null} */
  let elements = null;
  if (formBytes && infoBytes) {
    elements = elementMapOf(rop6UiFormElements(formBytes, infoBytes, form));
  }
  const regIndex = regIndexMapOf(form);
  /** @type {BuildCtx} */
  const ctx = { regIndex, elements, infoBytes, adj, defaultState };
  /** @type {FormTreeNode[]} */
  const roots = [];
  /** @type {FormTreeNode[]} */
  const nodes = [];
  const children = Array.isArray(form?.children) ? form.children : [];
  for (const control of children) {
    const rect = rectOf(control, adj, 0, 0);
    const node = baseNode(control, regIndex.get(control) ?? null, ctx, rect);
    fillChildren(node, control, ctx);
    roots.push(node);
  }
  /** @param {FormTreeNode} node */
  const index = (node) => {
    nodes.push(node);
    for (const child of node.children) index(child);
  };
  for (const root of roots) index(root);
  /** @type {TreeState} */
  const state = {
    form,
    formId: formIdOf(form),
    surface: surf,
    roots,
    nodes,
    byOffset: new Map(),
    byName: new Map(),
    byReg: new Map(),
    version: 0,
    dirty: true,
  };
  for (const node of nodes) {
    if (node.offset >= 0) state.byOffset.set(node.offset, node);
    if (node.name) state.byName.set(node.name, node);
    if (node.regIndex !== null) state.byReg.set(node.regIndex, node);
  }
  recomputeVisibility(roots);
  return buildTreeApi(state);
}
