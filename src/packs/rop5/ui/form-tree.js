// @ts-check
/** RoP5 retained UI form tree (`FormTree`) over the parsed `gameui` records.
 *
 * A retained, renderer-agnostic mirror of one `parseRoP5Form` tree: absolute
 * anchored rects (`roP5AnchoredLayout`), hydration/visibility state and dirty
 * tracking. The painter (`render/tree-painter.js`) rebuilds nothing per frame;
 * it resizes/applies hydration and walks this tree for sprite ops.
 *
 * Visibility/order semantics are byte-compatible with the previous
 * `render/form-paint.js` walk (`collectVisibleFormSprites`): hidden subtrees
 * (`ROP5_ID_HIDDEN`) stay hidden unless a hydration bank forces a native leaf,
 * and `hideSets` suppress blank sprite sets (set 30 ovals) unless a live
 * unread badge keeps them.
 */

import {
  ROP5_ID_HIDDEN,
  ROP5_ID_MODAL_MASK,
  ROP5_ID_SELF_HIT,
  ROP5_ID_SWALLOW,
  ROP5_ID_TOUCHABLE_MASK,
} from './forms.js';
import { roP5AnchoredLayout } from '../core/coords.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import { rop5FormById } from './form-map.js';

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} TreeRect
 * @typedef {{ width: number, height: number }} TreeSurface
 * @typedef {object} FormTreeNode
 * @property {any} control Original parsed control.
 * @property {number | null} regIndex Registration index (form.regOrder).
 * @property {number} idWord
 * @property {number} kind
 * @property {boolean} ownHidden
 * @property {TreeRect} rect
 * @property {number | null} spriteSetId
 * @property {number | null} spriteIndex
 * @property {any} anim
 * @property {number} cutIdx
 * @property {number} cutTick
 * @property {number | null} imageSetId
 * @property {number | null} imageIndex
 * @property {boolean} tiling
 * @property {number | boolean | null} selectBit
 * @property {any} color
 * @property {number} alpha
 * @property {any} id
 * @property {string | null} name
 * @property {boolean} clip
 * @property {boolean | null} loop
 * @property {string | null} text
 * @property {boolean} hydrated
 * @property {string | null} hydratedPanel
 * @property {string} role
 * @property {boolean} spriteOverridden
 * @property {boolean | null} visibleOverride
 * @property {boolean} hidden
 * @property {boolean} effectiveVisible
 * @property {boolean} dirty
 * @property {FormTreeNode[]} children
 */

/**
 * @typedef {object} FormTree
 * @property {number | null} formId
 * @property {any} formMeta
 * @property {TreeSurface} surface
 * @property {number} version
 * @property {boolean} dirty
 * @property {readonly number[]} hideSets
 * @property {(surfW: number, surfH: number) => boolean} resize
 * @property {(hydration: any, unreadCount?: number, activeRegs?: Set<number> | number[] | null) => boolean} applyHydration
 * @property {(spriteLookup: any, cutDataLookup?: any, onSpriteEnd?: ((node: FormTreeNode, repeatMode: number) => void) | null) => boolean} stepAnimations
 * @property {(regIndex: number, visible: boolean) => boolean} setVisible
 * @property {(regIndex: number, setNo: number | null, dataIdx: number | null, cutIdx?: number) => boolean} setSprite
 * @property {(regIndex: number, visible: boolean) => boolean} setRegVisible
 * @property {(regIndex: number, dataIdx: number | null, resetCut?: boolean) => boolean} setRegAction
 * @property {(regIndex: number, spec: { setNo?: number | null, dataIdx?: number | null, cutIdx?: number, resetCut?: boolean }) => boolean} setRegSprite
 * @property {(regIndex: number, text: string | null) => boolean} setText
 * @property {() => number[]} requiredSpriteSets
 * @property {() => any[]} collectVisibleSprites
 * @property {(node: FormTreeNode) => any | null} opForNode
 * @property {(x: number, y: number) => FormTreeNode | null} hitTest
 * @property {(regIndex: number) => FormTreeNode | null} nodeByReg
 * @property {FormTreeNode[]} roots
 * @property {FormTreeNode[]} nodes
 * @property {() => void} markClean
 * @property {() => any} snapshot
 */

/** @param {any} surface @returns {TreeSurface} */
function normalizeSurface(surface) {
  const width = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const height = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  return { width, height };
}

/** @param {number | null} unreadCount @returns {number} */
function normalizeUnread(unreadCount) {
  return Number.isFinite(unreadCount) ? Math.max(0, Math.trunc(Number(unreadCount))) : 0;
}

/** @param {any} form @returns {any} */
function metaOf(form) {
  const formId = Number.isInteger(form?.formId) ? form.formId : null;
  if (formId === null || formId < 1 || formId > 76) return null;
  try {
    return rop5FormById(formId);
  } catch {
    /* expected: synthetic form ids outside the shipped 1..76 map stay meta-less */
    return null;
  }
}

/** @param {any} control @param {Map<any, TreeRect>} layout @returns {TreeRect} */
function rectOf(control, layout) {
  const rect = layout.get(control);
  if (rect) return { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
  return { x: control.x ?? 0, y: control.y ?? 0, w: control.w ?? 0, h: control.h ?? 0 };
}

/** @param {any} form @returns {Map<any, number>} */
function regIndexMapOf(form) {
  const map = new Map();
  const order = Array.isArray(form?.regOrder) ? form.regOrder : [];
  for (let i = 0; i < order.length; i += 1) map.set(order[i], i);
  return map;
}

/** @param {any} value @returns {number | null} */
function optionalInt(value) {
  return Number.isInteger(value) ? value : null;
}

/** @param {number} kind @returns {boolean} */
function isContainerKind(kind) {
  return kind === 8 || kind === 9 || kind === 14 || kind === 17;
}

/**
 * @param {number} kind
 * @param {any} tail
 * @returns {{ setNo: number | null, dataIdx: number | null }}
 */
function spriteArtOf(kind, tail) {
  let setNo = optionalInt(tail?.spriteSetId);
  let dataIdx = optionalInt(tail?.spriteIndex);
  if (kind === 4) {
    if (setNo === null) setNo = optionalInt(tail?.buttonSpriteSetId ?? tail?.buttonSetId);
    if (dataIdx === null) dataIdx = optionalInt(tail?.buttonSpriteIndex ?? tail?.buttonIndex);
  }
  return { setNo, dataIdx };
}

/**
 * @param {any[]} sources
 * @param {string[]} keys
 * @returns {any}
 */
function firstFieldOf(sources, keys) {
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    for (const key of keys) {
      const value = source[key];
      if (value !== undefined && value !== null) return value;
    }
  }
  return undefined;
}

/**
 * @param {number} kind
 * @param {any} tail
 * @param {any} control
 * @returns {{ imageSetId: number | null, imageIndex: number | null, tiling: boolean }}
 */
function imageArtOf(kind, tail, control) {
  if (kind !== 0 && kind !== 5 && kind !== 12) {
    return { imageSetId: null, imageIndex: null, tiling: false };
  }
  const sources = [tail, control];
  const imageSetId = optionalInt(firstFieldOf(sources, ['imageSetId', 'imageSet', 'setNo']));
  const rawIdx = firstFieldOf(sources, ['imageIndex', 'imageNo', 'imgNo']);
  const imageIndex = imageSetId === null ? null : (optionalInt(rawIdx) ?? 0);
  const tiling = Boolean(firstFieldOf(sources, ['tiling', 'tile']));
  return { imageSetId, imageIndex, tiling };
}

/**
 * @param {any} control
 * @param {number} idWord
 * @returns {number | boolean}
 */
function selectBitOf(control, idWord) {
  const explicit = control?.tail?.selectBit ?? control?.selectBit;
  if (explicit !== undefined && explicit !== null) return explicit;
  return (idWord >>> 27) & 0xf;
}

/**
 * @param {any} control
 * @param {any} tail
 * @returns {any}
 */
function colorOf(control, tail) {
  return tail?.color ?? tail?.fill ?? tail?.fillStyle
    ?? control?.color ?? control?.fill ?? control?.fillStyle ?? null;
}

/**
 * @param {any} control
 * @param {any} tail
 * @returns {number}
 */
function alphaOf(control, tail) {
  if (Number.isFinite(tail?.alpha)) return Math.max(0, Math.min(1, tail.alpha));
  if (Number.isFinite(control?.alpha)) return Math.max(0, Math.min(1, control.alpha));
  return 1;
}

/** @param {any} value @returns {number} */
function normalizeCutIndex(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

/** @param {any} value @returns {number} */
function normalizeTick(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

/**
 * Reset one node's animation state in place (keeps the anim object identity).
 * @param {FormTreeNode} node
 * @param {number} [cutIdx]
 */
function resetNodeAnim(node, cutIdx = 0) {
  const next = freshRoP5Anim(typeof node.spriteIndex === 'number' && Number.isInteger(node.spriteIndex) ? node.spriteIndex : -1);
  next.cutIdx = normalizeCutIndex(cutIdx);
  Object.assign(next, { done: false });
  if (!node.anim || typeof node.anim !== 'object') node.anim = next;
  else Object.assign(node.anim, next);
}

/**
 * @param {any} control
 * @param {Map<any, TreeRect>} layout
 * @param {Map<any, number>} regIndex
 * @param {FormTreeNode[]} out
 * @returns {FormTreeNode}
 */
function buildNode(control, layout, regIndex, out) {
  const tail = control?.tail ?? null;
  const kind = Number.isInteger(control?.kind) ? control.kind : -1;
  const idWord = (control?.idWord ?? 0) >>> 0;
  const spriteArt = spriteArtOf(kind, tail);
  const imageArt = imageArtOf(kind, tail, control);
  const anim = freshRoP5Anim(spriteArt.dataIdx ?? -1);
  const explicitLoop = typeof tail?.loop === 'boolean' ? tail.loop
    : (typeof control?.loop === 'boolean' ? control.loop : null);
  /** @type {FormTreeNode} */
  const node = {
    control,
    regIndex: regIndex.get(control) ?? null,
    idWord,
    kind,
    ownHidden: (idWord & ROP5_ID_HIDDEN) !== 0,
    rect: rectOf(control, layout),
    spriteSetId: spriteArt.setNo,
    spriteIndex: spriteArt.dataIdx,
    anim,
    get cutIdx() { return this.anim?.cutIdx ?? 0; },
    set cutIdx(value) { if (this.anim) this.anim.cutIdx = normalizeCutIndex(value); },
    get cutTick() { return this.anim?.tick ?? 0; },
    set cutTick(value) { if (this.anim) this.anim.tick = normalizeTick(value); },
    imageSetId: imageArt.imageSetId,
    imageIndex: imageArt.imageIndex,
    tiling: imageArt.tiling,
    selectBit: selectBitOf(control, idWord),
    color: colorOf(control, tail),
    alpha: alphaOf(control, tail),
    id: control?.id ?? control?.offset ?? null,
    name: typeof control?.name === 'string' ? control.name : null,
    clip: control?.clip !== false && tail?.clip !== false,
    loop: explicitLoop,
    text: null,
    hydrated: false,
    hydratedPanel: null,
    role: 'form-sprite',
    spriteOverridden: false,
    visibleOverride: null,
    hidden: false,
    effectiveVisible: false,
    dirty: true,
    children: [],
  };
  out.push(node);
  const children = Array.isArray(control?.children) ? control.children : [];
  for (const child of children) node.children.push(buildNode(child, layout, regIndex, out));
  return node;
}

/**
 * @param {any} form
 * @param {TreeSurface} surface
 * @returns {{ roots: FormTreeNode[], nodes: FormTreeNode[] }}
 */
function buildNodes(form, surface) {
  const layout = roP5AnchoredLayout(form, surface.width, surface.height);
  const regIndex = regIndexMapOf(form);
  /** @type {FormTreeNode[]} */
  const nodes = [];
  /** @type {FormTreeNode[]} */
  const roots = [];
  const children = Array.isArray(form?.children) ? form.children : [];
  for (const child of children) roots.push(buildNode(child, layout, regIndex, nodes));
  return { roots, nodes };
}

/** @param {FormTreeNode} node @returns {boolean} */
function isButtonSpriteNode(node) {
  return node.kind === 4 && node.spriteSetId !== null && node.spriteIndex !== null;
}

/** @param {FormTreeNode} node @returns {boolean} */
function isSpriteNode(node) {
  return node.kind === 3 || node.spriteOverridden || isButtonSpriteNode(node);
}

/** @param {FormTreeNode} node @returns {boolean} */
function isImageNode(node) {
  return node.kind === 0 || node.kind === 5 || node.kind === 12;
}

/** @param {FormTreeNode} node @returns {boolean} */
function isRectNode(node) {
  return node.kind === 11;
}

/** @param {FormTreeNode} node @returns {boolean} */
function nodeSelfHidden(node) {
  if (node.visibleOverride === false) return true;
  if (node.visibleOverride === true) return false;
  return node.ownHidden;
}

/**
 * @param {FormTreeNode} node
 * @param {boolean} explicitHidden
 * @param {Set<number> | null} activeRegs
 * @returns {boolean}
 */
function effectiveVisibleOf(node, explicitHidden, activeRegs) {
  if (explicitHidden) return false;
  const base = !node.hidden || node.hydrated;
  if (activeRegs !== null && node.regIndex !== null) {
    return activeRegs.has(node.regIndex) || (!isSpriteNode(node) && base);
  }
  return base;
}

/**
 * Structural visibility (hidden subtree rule) plus hydration forcing.
 * Explicit runtime hiding (`visibleOverride === false`) hides the node and its
 * subtree unconditionally, even hydrated leaves; static `.bin` `0x8000`
 * container hiding still allows hydration to revive native leaf sprites.
 * When `activeRegs` is non-null, a registered node in the set becomes visible
 * and a registered sprite leaf outside the set stays hidden; `null` keeps the
 * pre-existing behaviour exactly.
 * @param {FormTreeNode[]} roots
 * @param {Set<number> | null} [activeRegs]
 */
function recomputeVisibility(roots, activeRegs = null) {
  /** @param {FormTreeNode} node @param {boolean} ancestorHidden @param {boolean} ancestorExplicitHidden */
  const visit = (node, ancestorHidden, ancestorExplicitHidden) => {
    const selfExplicitHidden = node.visibleOverride === false;
    const explicitHidden = ancestorExplicitHidden || selfExplicitHidden;
    const hidden = ancestorHidden || nodeSelfHidden(node);
    node.hidden = hidden;
    node.effectiveVisible = effectiveVisibleOf(node, explicitHidden, activeRegs);
    for (const child of node.children) visit(child, hidden, explicitHidden);
  };
  for (const root of roots) visit(root, false, false);
}

/**
 * @param {FormTreeNode[]} nodes
 * @param {any} hydration
 * @returns {boolean} changed
 */
function hydrateNodes(nodes, hydration) {
  const wanted = new Map();
  for (const sprite of hydration?.sprites ?? []) {
    wanted.set(`${sprite.set}:${sprite.data}`, sprite);
  }
  let changed = false;
  for (const node of nodes) {
    const want = node.spriteSetId === null || node.spriteIndex === null
      ? null
      : (wanted.get(`${node.spriteSetId}:${node.spriteIndex}`) ?? null);
    const hydrated = want !== null;
    const role = typeof want?.role === 'string' ? want.role : 'form-sprite';
    const panel = typeof want?.panel === 'string' ? want.panel : null;
    if (node.hydrated !== hydrated || node.role !== role || node.hydratedPanel !== panel) changed = true;
    node.hydrated = hydrated;
    node.role = role;
    node.hydratedPanel = panel;
  }
  return changed;
}

/**
 * @param {any} hydration
 * @param {number} unread
 * @returns {Set<number>}
 */
function hideSetsOf(hydration, unread) {
  const hideSets = new Set(hydration?.hideSets ?? []);
  if (unread > 0) hideSets.delete(30); // a live badge keeps its native oval
  return hideSets;
}

/**
 * @param {FormTreeNode} node
 * @param {boolean} hydrated
 * @returns {any}
 */
function spriteOpOf(node, hydrated) {
  /** @type {any} */
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: hydrated ? node.role : 'form-sprite',
    x: node.rect.x,
    y: node.rect.y,
  };
  if (hydrated && typeof node.hydratedPanel === 'string') op.panel = node.hydratedPanel;
  const cutIdx = normalizeCutIndex(node.anim?.cutIdx ?? node.cutIdx ?? 0);
  op.sprite = { setNo: node.spriteSetId, dataIdx: node.spriteIndex, cutIdx };
  return op;
}

/** @param {FormTreeNode} node @returns {boolean} */
function nodePaintable(node) {
  if (node.visibleOverride === false) return false;
  return node.effectiveVisible || node.spriteOverridden;
}

/**
 * @param {FormTreeNode} node
 * @param {Set<number>} hideSets
 * @returns {any | null}
 */
function visibleSpriteOp(node, hideSets) {
  if (!isSpriteNode(node)) return null;
  if (node.spriteSetId === null || node.spriteIndex === null) return null;
  if (node.spriteSetId < 0 || node.spriteIndex < 0) return null;
  if (hideSets.has(node.spriteSetId)) return null;
  if (!nodePaintable(node)) return null;
  return spriteOpOf(node, node.hydrated);
}

/**
 * @param {FormTreeNode} node
 * @returns {any | null}
 */
function visibleImageOp(node) {
  if (!isImageNode(node)) return null;
  if (node.imageSetId === null || node.imageIndex === null) return null;
  if (node.imageSetId < 0 || node.imageIndex < 0) return null;
  if (!nodePaintable(node)) return null;
  const rect = node.rect;
  const image = { setNo: node.imageSetId, imgNo: node.imageIndex };
  return {
    kind: 'image',
    stage: 'uiForm',
    role: node.hydrated ? node.role : 'form-sprite',
    controlKind: node.kind,
    regIndex: node.regIndex,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    image,
    sprite: { setNo: node.imageSetId, dataIdx: node.imageIndex, cutIdx: 0 },
    setNo: node.imageSetId,
    imgNo: node.imageIndex,
    tiling: node.tiling === true,
    selectBit: node.selectBit,
  };
}

/**
 * @param {FormTreeNode} node
 * @returns {any | null}
 */
function visibleRectOp(node) {
  if (!isRectNode(node) || !nodePaintable(node)) return null;
  const rect = node.rect;
  const box = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
  const color = node.color ?? 0xff000000;
  return {
    kind: 'rect',
    stage: 'uiForm',
    role: node.hydrated ? node.role : 'form-sprite',
    controlKind: node.kind,
    regIndex: node.regIndex,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    rect: box,
    box,
    el: { box, color, alpha: node.alpha },
    color,
    alpha: node.alpha,
  };
}

/**
 * @param {FormTreeNode} node
 * @param {Set<number>} hideSets
 * @returns {any | null}
 */
function visibleOpOfNode(node, hideSets) {
  if (isSpriteNode(node)) return visibleSpriteOp(node, hideSets);
  if (isImageNode(node)) return visibleImageOp(node);
  if (isRectNode(node)) return visibleRectOp(node);
  return null;
}

/**
 * @param {FormTreeNode[]} roots
 * @param {Set<number>} hideSets
 * @returns {any[]}
 */
function collectVisible(roots, hideSets) {
  /** @type {any[]} */
  const ops = [];
  /** @param {FormTreeNode} node */
  const walk = (node) => {
    const op = visibleOpOfNode(node, hideSets);
    if (op) {
      ops.push(op);
      if (!isContainerKind(node.kind) && node.children.length === 0) return;
    }
    for (const child of node.children) walk(child);
  };
  for (const root of roots) walk(root);
  return ops;
}

/** @param {TreeRect} rect @param {number} x @param {number} y @returns {boolean} */
function inside(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

/** @param {FormTreeNode} node @returns {number} */
function hitIdWord(node) {
  return node.hydrated ? (node.idWord & ~ROP5_ID_HIDDEN) >>> 0 : node.idWord;
}

/**
 * @param {FormTreeNode[]} nodes
 * @param {number} x
 * @param {number} y
 * @param {FormTreeNode[]} chain
 * @returns {FormTreeNode | null}
 */
function hitDescend(nodes, x, y, chain) {
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const hit = hitVisit(nodes[i], x, y, chain);
    if (hit) return hit;
  }
  return null;
}

/** @param {FormTreeNode} node @returns {boolean} */
function hasSelfHit(node) {
  return (hitIdWord(node) & ROP5_ID_SELF_HIT) !== 0;
}

/** @param {FormTreeNode} node @returns {boolean} */
function isHitContainerNode(node) {
  return node.children.length > 0 || isContainerKind(node.kind);
}

/**
 * `Container::HitTest` / `SplitContainer::HitTest` parity with hittest.js:
 * SplitContainer (kind 9) returns self when a SplitCell (kind 17) child hits
 * and its 0x4000 bit is set, else returns that cell.
 * @param {FormTreeNode} node
 * @param {number} x
 * @param {number} y
 * @param {FormTreeNode[]} chain
 * @returns {FormTreeNode | null}
 */
function hitContainer(node, x, y, chain) {
  const saved = chain.length;
  chain.push(node);
  const child = hitDescend(node.children, x, y, chain);
  if (node.kind === 9) {
    if (child) {
      if (child.kind !== 17) return child;
      if (hasSelfHit(node)) {
        chain.length = saved + 1;
        return node;
      }
      return child;
    }
    if (!hasSelfHit(node)) {
      chain.length = saved;
      return null;
    }
    return node;
  }
  if (child) return child;
  if (!hasSelfHit(node)) {
    chain.length = saved;
    return null;
  }
  return node;
}

/**
 * @param {FormTreeNode} node
 * @param {number} x
 * @param {number} y
 * @param {FormTreeNode[]} chain
 * @returns {FormTreeNode | null}
 */
function hitVisit(node, x, y, chain) {
  if (!node.effectiveVisible) return null;
  if ((node.idWord & ROP5_ID_SWALLOW) !== 0) return null; // swallow/no-hit subtree
  if (!inside(node.rect, x, y)) return null;
  const saved = chain.length;
  if (isHitContainerNode(node)) {
    const hit = hitContainer(node, x, y, chain);
    if (!hit) chain.length = saved;
    return hit;
  }
  if (!hasSelfHit(node)) return null;
  chain.push(node);
  return node;
}

/**
 * @param {FormTreeNode[]} roots
 * @param {number} x
 * @param {number} y
 * @returns {FormTreeNode | null}
 */
function findHit(roots, x, y) {
  /** @type {FormTreeNode[]} */
  const chain = [];
  const found = hitDescend(roots, x, y, chain);
  if (!found) return null;
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    if ((hitIdWord(chain[i]) & ROP5_ID_TOUCHABLE_MASK) === ROP5_ID_SELF_HIT) return chain[i];
  }
  return null;
}

/** @param {FormTreeNode} node @returns {any} */
function snapshotNode(node) {
  return {
    regIndex: node.regIndex,
    idWord: node.idWord,
    kind: node.kind,
    ownHidden: node.ownHidden,
    rect: { ...node.rect },
    spriteSetId: node.spriteSetId,
    spriteIndex: node.spriteIndex,
    cutIdx: node.cutIdx,
    cutTick: node.cutTick,
    anim: { cutIdx: node.cutIdx, tick: node.cutTick },
    imageSetId: node.imageSetId,
    imageIndex: node.imageIndex,
    id: node.id,
    name: node.name,
    text: node.text,
    hydrated: node.hydrated,
    hydratedPanel: node.hydratedPanel,
    role: node.role,
    effectiveVisible: node.effectiveVisible,
    dirty: node.dirty,
    children: node.children.map(snapshotNode),
  };
}

/**
 * @typedef {object} FormTreeState
 * @property {any} form
 * @property {number | null} formId
 * @property {any} formMeta
 * @property {TreeSurface} surf
 * @property {FormTreeNode[]} roots
 * @property {FormTreeNode[]} nodes
 * @property {Map<number, FormTreeNode>} byReg
 * @property {number} version
 * @property {boolean} dirty
 * @property {any} hydrationRef
 * @property {number | undefined} unreadValue
 * @property {Set<number> | null} activeRegs
 * @property {Set<number>} hideSets
 * @property {Map<FormTreeNode, number>} appearWaits
 */

/** @param {FormTreeState} state @param {any} value @returns {any} */
function bumpTree(state, value) {
  state.version += 1;
  state.dirty = true;
  return value;
}

/** @param {any} value @returns {Set<number> | null} */
function normalizeActiveRegs(value) {
  if (value === null || value === undefined) return null;
  if (!(value instanceof Set) && !Array.isArray(value)) return null;
  const out = new Set();
  for (const entry of value) {
    const num = Number(entry);
    if (Number.isFinite(num)) out.add(Math.trunc(num));
  }
  return out;
}

/**
 * @param {Set<number> | null} a
 * @param {Set<number> | null} b
 * @returns {boolean}
 */
function sameActiveRegs(a, b) {
  if (a === b) return true;
  if (!a || !b || a.size !== b.size) return false;
  for (const reg of a) {
    if (!b.has(reg)) return false;
  }
  return true;
}

/**
 * @param {FormTreeState} state
 * @param {any} nextHydration
 * @param {number} nextUnread
 * @param {Set<number> | number[] | null} [nextActiveRegs]
 * @returns {boolean}
 */
function applyTreeHydration(state, nextHydration = null, nextUnread = 0, nextActiveRegs = null) {
  const unread = normalizeUnread(nextUnread);
  const activeRegs = normalizeActiveRegs(nextActiveRegs);
  const sameInputs = state.hydrationRef === nextHydration
    && state.unreadValue === unread
    && sameActiveRegs(state.activeRegs, activeRegs);
  const changedNodes = hydrateNodes(state.nodes, nextHydration);
  state.hydrationRef = nextHydration;
  state.unreadValue = unread;
  state.activeRegs = activeRegs;
  state.hideSets = hideSetsOf(nextHydration, unread);
  recomputeVisibility(state.roots, state.activeRegs);
  if (!sameInputs || changedNodes) {
    for (const node of state.nodes) node.dirty = true;
    bumpTree(state, true);
  }
  return !sameInputs || changedNodes;
}

/**
 * @param {FormTreeState} state
 * @param {number} surfW
 * @param {number} surfH
 * @returns {boolean}
 */
function resizeTree(state, surfW, surfH) {
  const next = normalizeSurface({ width: surfW, height: surfH });
  if (next.width === state.surf.width && next.height === state.surf.height) return false;
  state.surf = next;
  if (!state.form || !Array.isArray(state.form.children)) return bumpTree(state, true);
  const layout = roP5AnchoredLayout(state.form, next.width, next.height);
  for (const node of state.nodes) {
    node.rect = rectOf(node.control, layout);
    node.dirty = true;
  }
  return bumpTree(state, true);
}

/**
 * @param {FormTreeState} state
 * @param {number} regIndex
 * @param {boolean} visible
 * @returns {boolean}
 */
function setTreeVisible(state, regIndex, visible) {
  const node = state.byReg.get(regIndex) ?? null;
  if (!node) return false;
  node.visibleOverride = Boolean(visible);
  recomputeVisibility(state.roots, state.activeRegs);
  node.dirty = true;
  return bumpTree(state, true);
}

/**
 * @param {FormTreeState} state
 * @param {number} regIndex
 * @param {number | null} setNo
 * @param {number | null} dataIdx
 * @param {number} [cutIdx]
 * @returns {boolean}
 */
function setTreeSprite(state, regIndex, setNo, dataIdx, cutIdx = 0) {
  const node = state.byReg.get(regIndex) ?? null;
  if (!node) return false;
  node.spriteSetId = Number.isInteger(setNo) ? setNo : null;
  node.spriteIndex = Number.isInteger(dataIdx) ? dataIdx : null;
  state.appearWaits?.delete(node);
  resetNodeAnim(node, Number.isInteger(cutIdx) ? cutIdx : 0);
  node.spriteOverridden = true;
  node.dirty = true;
  return bumpTree(state, true);
}

/**
 * Per-reg action swap: only mutates this node's sprite data index (never a
 * global `set:data` table), optionally resetting the cut/tick state.
 * @param {FormTreeState} state
 * @param {number} regIndex
 * @param {number | null} dataIdx
 * @param {boolean} [resetCut]
 * @returns {boolean}
 */
function setTreeAction(state, regIndex, dataIdx, resetCut = true) {
  const node = state.byReg.get(regIndex) ?? null;
  if (!node) return false;
  if (dataIdx === null || dataIdx === undefined) node.spriteIndex = null;
  else if (Number.isInteger(dataIdx)) node.spriteIndex = dataIdx;
  else return false;
  state.appearWaits?.delete(node);
  if (isImageNode(node)) node.imageIndex = node.spriteIndex;
  if (resetCut !== false) resetNodeAnim(node, 0);
  else if (node.anim) node.anim.dataIdx = node.spriteIndex ?? -1;
  node.dirty = true;
  return bumpTree(state, true);
}

/**
 * Per-reg full sprite swap `{ setNo, dataIdx, cutIdx, resetCut }`; partial
 * objects leave unspecified fields intact.
 * @param {FormTreeState} state
 * @param {number} regIndex
 * @param {any} spec
 * @returns {boolean}
 */
function setTreeRegSprite(state, regIndex, spec) {
  const node = state.byReg.get(regIndex) ?? null;
  if (!node) return false;
  const options = spec && typeof spec === 'object' ? spec : {};
  if (Object.prototype.hasOwnProperty.call(options, 'setNo')) {
    node.spriteSetId = Number.isInteger(options.setNo) ? options.setNo : null;
    if (isImageNode(node)) node.imageSetId = node.spriteSetId;
  }
  if (Object.prototype.hasOwnProperty.call(options, 'dataIdx')) {
    node.spriteIndex = Number.isInteger(options.dataIdx) ? options.dataIdx : null;
    if (isImageNode(node)) node.imageIndex = node.spriteIndex;
  }
  state.appearWaits?.delete(node);
  if (Number.isInteger(options.cutIdx)) resetNodeAnim(node, options.cutIdx);
  else if (options.resetCut !== false) resetNodeAnim(node, 0);
  else if (node.anim) node.anim.dataIdx = node.spriteIndex ?? -1;
  node.spriteOverridden = true;
  node.dirty = true;
  return bumpTree(state, true);
}

/**
 * @param {FormTreeState} state
 * @param {number} regIndex
 * @param {string | null} text
 * @returns {boolean}
 */
function setTreeText(state, regIndex, text) {
  const node = state.byReg.get(regIndex) ?? null;
  if (!node) return false;
  node.text = text === null || text === undefined ? null : String(text);
  node.dirty = true;
  return bumpTree(state, true);
}

/**
 * Resolve one parsed sprite set from a function, Map, plain record, or an
 * assets adapter carrying `get`/`spriteSet`.
 * @param {any} spriteLookup
 * @param {number | null} setId
 * @param {number | null} [dataIdx]
 * @returns {any}
 */
function lookupSpriteSet(spriteLookup, setId, dataIdx = null) {
  if (setId === null || !spriteLookup) return null;
  if (typeof spriteLookup === 'function') return spriteLookup(setId, dataIdx) ?? null;
  if (typeof spriteLookup.get === 'function') return spriteLookup.get(setId) ?? null;
  if (typeof spriteLookup.spriteSet === 'function') return spriteLookup.spriteSet(setId) ?? null;
  if (typeof spriteLookup === 'object') return spriteLookup[setId] ?? null;
  return null;
}

/**
 * @param {any} parsed
 * @param {number | null} dataIdx
 * @returns {any}
 */
function spriteDataOf(parsed, dataIdx) {
  if (!parsed || dataIdx === null) return null;
  if (Array.isArray(parsed.cuts)) return parsed;
  return parsed.spriteDatas?.[dataIdx] ?? parsed.datas?.[dataIdx] ?? null;
}

/**
 * Resolve the optional per-node `cutDataLookup(setNo, dataIdx)` / mount
 * `cutData` adapter.
 * @param {any} source
 * @returns {((setNo: number, dataIdx: number) => any) | null}
 */
function cutDataAdapterFnOf(source) {
  if (!source) return null;
  if (typeof source.cutData === 'function') {
    return (setNo, dataIdx) => source.cutData(setNo, dataIdx);
  }
  if (typeof source.cutDataLookup === 'function') return source.cutDataLookup;
  return null;
}

/**
 * @param {any} source
 * @returns {((setNo: number, dataIdx: number) => any) | null}
 */
function cutDataFnOf(source) {
  if (!source) return null;
  if (typeof source === 'function') return source;
  return cutDataAdapterFnOf(source);
}

/**
 * @param {{ spriteSetId: number | null, spriteIndex: number | null }} node
 * @param {any} spriteLookup
 * @param {((setNo: number | null, dataIdx: number | null) => any) | null} cutFn
 * @returns {any}
 */
function nodeCutDataOf(node, spriteLookup, cutFn) {
  if (cutFn) {
    try {
      const direct = cutFn(node.spriteSetId, node.spriteIndex);
      if (direct) return direct;
    } catch {
      /* expected: a partial mount lookup fails soft and falls back to the set */
    }
  }
  return spriteDataOf(
    lookupSpriteSet(spriteLookup, node.spriteSetId, node.spriteIndex),
    node.spriteIndex,
  );
}

/**
 * @param {any} data
 * @returns {{ cuts: any[], cutCount: number } | null}
 */
function normalizedCutData(data) {
  const cuts = data?.cuts;
  if (!Array.isArray(cuts) || cuts.length === 0) return null;
  const declared = Number.isInteger(data.cutCount) && data.cutCount > 0
    ? data.cutCount
    : cuts.length;
  return { cuts, cutCount: Math.min(declared, cuts.length) };
}

/**
 * Ensure the node's animation state carries the full `NextCut` field set and
 * stays synced with its data index.
 * @param {FormTreeNode} node
 * @returns {any}
 */
function ensureNodeAnim(node) {
  const dataIdx = typeof node.spriteIndex === 'number' && Number.isInteger(node.spriteIndex) ? node.spriteIndex : -1;
  if (!node.anim || typeof node.anim !== 'object') node.anim = freshRoP5Anim(dataIdx);
  const anim = node.anim;
  const fresh = /** @type {Record<string, any>} */ (freshRoP5Anim(dataIdx));
  for (const key of Object.keys(fresh)) {
    if (anim[key] === undefined) anim[key] = fresh[key];
  }
  anim.dataIdx = dataIdx;
  return anim;
}

/**
 * @param {any} spriteLookup
 * @param {FormTreeNode} node
 * @returns {boolean}
 */
function directCutLookupMatches(spriteLookup, node) {
  if (typeof spriteLookup !== 'function') return false;
  try {
    const direct = spriteLookup(node.spriteSetId, node.spriteIndex);
    return Array.isArray(direct?.cuts);
  } catch {
    /* expected: a partial lookup function fails soft and is treated as legacy */
    return false;
  }
}

/**
 * Native `cflUiSprite::Construct 0x19ec3e` / `ProcessTick 0x19cdb0..0x19ce40`
 * end-mode bits: 0 = loop, 1 = one-shot hide, 2 = one-shot hold last cut.
 * @param {number} idWord
 * @returns {number}
 */
function repeatModeOf(idWord) {
  return (idWord >>> 24) & 3;
}

/**
 * Legacy bit-23 non-looping flag is honoured only for repeat-mode 0 nodes
 * without an explicit `node.loop`, and only when no explicit cut source exists.
 * @param {FormTreeNode} node
 * @param {number} repeatMode
 * @returns {boolean}
 */
function legacyBit23Of(node, repeatMode) {
  return repeatMode === 0 && node.loop === null && (node.idWord & 0x800000) !== 0;
}

/**
 * @param {FormTreeNode} node
 * @param {number} repeatMode
 * @returns {number} 0 loop, 1 hide on end, 2 hold last cut
 */
function loopEndModeOf(node, repeatMode) {
  if (repeatMode !== 0) return repeatMode === 1 ? 1 : 2;
  if (node.loop === false || legacyBit23Of(node, repeatMode)) return 2;
  return 0;
}

/**
 * Native appear-first legs for looping rest sprites, grouped by the
 * form stage that plays the appear data (mirrors `gamemenu-paint.js`):
 * Stage-1 legs start at tick 0; Stage-2 legs start only when their
 * Stage-1 trigger wraps on `OnSpriteEnd` — Form 4 `4:16` (11 cuts,
 * Stage 2 ticks on the wrap tick) and Form 13 `17:24` (9 cuts,
 * Stage 2 starts the tick after the wrap). There is no post-appear
 * freeze delay: the rest sprite idles as soon as its appear leg ends.
 */
/** @type {Readonly<Record<string, Readonly<{ appear: number, stage2?: 'form4' | 'form13' }>>>} */
const FORM_TREE_APPEAR_LEGS = Object.freeze({
  '4:0': Object.freeze({ appear: 1 }),
  '263:0': Object.freeze({ appear: 1 }),
  '10:0': Object.freeze({ appear: 1, stage2: 'form4' }),
  '10:3': Object.freeze({ appear: 4, stage2: 'form4' }),
  '17:23': Object.freeze({ appear: 24 }),
  '21:0': Object.freeze({ appear: 1, stage2: 'form13' }),
  '21:3': Object.freeze({ appear: 4, stage2: 'form13' }),
  '18:0': Object.freeze({ appear: 1, stage2: 'form13' }),
  '18:3': Object.freeze({ appear: 4, stage2: 'form13' }),
  '18:16': Object.freeze({ appear: 17, stage2: 'form13' }),
  '18:20': Object.freeze({ appear: 21, stage2: 'form13' }),
  '18:23': Object.freeze({ appear: 24, stage2: 'form13' }),
  '18:26': Object.freeze({ appear: 27, stage2: 'form13' }),
  '18:30': Object.freeze({ appear: 31, stage2: 'form13' }),
  '18:33': Object.freeze({ appear: 34, stage2: 'form13' }),
  '18:36': Object.freeze({ appear: 37, stage2: 'form13' }),
  '18:40': Object.freeze({ appear: 41, stage2: 'form13' }),
  '18:43': Object.freeze({ appear: 44, stage2: 'form13' }),
});

/** Shipped Stage-1 trigger totals (`sum(duration+1)`) when unmounted. */
/** @type {Readonly<Record<string, number>>} */
const FORM_TREE_STAGE1_FALLBACK = Object.freeze({ form4: 11, form13: 9 });

/**
 * Ticks a Stage-2 leg waits before its first step: Form 4 Stage 2
 * ticks on the `4:16` wrap tick (`total - 1` holds), Form 13 Stage 2
 * starts the tick after the `17:24` wrap (`total` holds).
 * @param {string} stage
 * @param {any} spriteLookup
 * @param {((setNo: number | null, dataIdx: number | null) => any) | null} cutFn
 * @returns {number}
 */
function stage2OffsetOf(stage, spriteLookup, cutFn) {
  const trigger = stage === 'form4'
    ? { spriteSetId: 4, spriteIndex: 16 }
    : { spriteSetId: 17, spriteIndex: 24 };
  const data = normalizedCutData(nodeCutDataOf(trigger, spriteLookup, cutFn));
  let total = FORM_TREE_STAGE1_FALLBACK[stage] ?? 0;
  if (data) {
    total = 0;
    for (let index = 0; index < data.cutCount; index += 1) {
      const duration = data.cuts[index]?.duration;
      total += (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
    }
    if (!(total > 0)) total = FORM_TREE_STAGE1_FALLBACK[stage] ?? 0;
  }
  return stage === 'form4' ? Math.max(0, total - 1) : total;
}

/**
 * Total ticks a rest sprite waits out its appear leg: the Stage-2
 * offset (0 for Stage-1 legs) plus `sum(duration+1)` of the appear
 * data, or null when the appear data is not mounted yet.
 * @param {FormTreeNode} node
 * @param {any} spriteLookup
 * @param {((setNo: number | null, dataIdx: number | null) => any) | null} cutFn
 * @returns {number | null}
 */
function appearLegTotalOf(node, spriteLookup, cutFn) {
  const leg = FORM_TREE_APPEAR_LEGS[`${node.spriteSetId}:${node.spriteIndex}`] ?? null;
  if (!leg) return 0;
  const appearNode = { spriteSetId: node.spriteSetId, spriteIndex: leg.appear };
  const data = normalizedCutData(nodeCutDataOf(appearNode, spriteLookup, cutFn));
  if (!data) return null;
  let total = leg.stage2 ? stage2OffsetOf(leg.stage2, spriteLookup, cutFn) : 0;
  for (let index = 0; index < data.cutCount; index += 1) {
    const duration = data.cuts[index]?.duration;
    total += (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
  }
  return total;
}

/**
 * Consume one tick of a looping rest node's appear-leg wait. Returns
 * true while the appear leg is still playing (the rest node holds).
 * @param {{ state: FormTreeState }} ctx
 * @param {FormTreeNode} node
 * @param {any} spriteLookup
 * @param {((setNo: number | null, dataIdx: number | null) => any) | null} cutFn
 * @returns {boolean}
 */
function consumeAppearWait(ctx, node, spriteLookup, cutFn) {
  const waits = ctx.state.appearWaits ?? (ctx.state.appearWaits = new Map());
  let left = waits.get(node);
  if (left === undefined) {
    const total = appearLegTotalOf(node, spriteLookup, cutFn);
    if (total === null) return false;
    left = total;
    waits.set(node, left);
  }
  if (!(left > 0)) return false;
  waits.set(node, left - 1);
  return true;
}

/**
 * @param {FormTreeNode} node
 * @param {number} repeatMode
 * @param {boolean} explicitCutSource
 * @param {boolean} directCuts
 * @returns {boolean}
 */
function legacyBit23Blocked(node, repeatMode, explicitCutSource, directCuts) {
  return legacyBit23Of(node, repeatMode) && !explicitCutSource && !directCuts;
}

/**
 * @param {FormTreeNode} node
 * @param {any} anim
 * @param {any} result
 * @returns {boolean}
 */
function applyLoopStep(node, anim, result) {
  Object.assign(anim, result.state);
  if (!result.advanced) return false;
  node.dirty = true;
  return true;
}

/**
 * @param {{ state: FormTreeState, onSpriteEnd: ((node: FormTreeNode, repeatMode: number) => void) | null }} ctx
 * @param {FormTreeNode} node
 * @param {any} anim
 * @param {{ cuts: any[] }} data
 * @param {any} result
 * @param {number} repeatMode
 */
function finishOneShotAnimation(ctx, node, anim, data, result, repeatMode) {
  const next = result.state;
  next.cutIdx = data.cuts.length - 1;
  next.tick = 0;
  next.endFlag = 1;
  Object.assign(anim, next);
  anim.done = true;
  anim.endFlag = 1;
  node.dirty = true;
  if (repeatMode === 1) {
    node.visibleOverride = false;
    recomputeVisibility(ctx.state.roots, ctx.state.activeRegs);
    ctx.state.dirty = true;
  }
  if (typeof ctx.onSpriteEnd === 'function') ctx.onSpriteEnd(node, repeatMode);
}

/**
 * @param {{ state: FormTreeState, onSpriteEnd: ((node: FormTreeNode, repeatMode: number) => void) | null }} ctx
 * @param {FormTreeNode} node
 * @param {any} anim
 * @param {{ cuts: any[] }} data
 * @param {any} result
 * @param {number} repeatMode
 * @returns {boolean}
 */
function applyOneShotStep(ctx, node, anim, data, result, repeatMode) {
  if (!result.wrapped) {
    const beforeCut = anim.cutIdx;
    Object.assign(anim, result.state);
    if (anim.cutIdx === beforeCut) return false;
    node.dirty = true;
    return true;
  }
  finishOneShotAnimation(ctx, node, anim, data, result, repeatMode);
  return true;
}

/**
 * @param {FormTreeNode} node
 * @param {any} spriteLookup
 * @param {((setNo: number | null, dataIdx: number | null) => any) | null} cutFn
 * @param {boolean} explicitCutSource
 * @param {{ state: FormTreeState, onSpriteEnd: ((node: FormTreeNode, repeatMode: number) => void) | null }} ctx
 * @returns {boolean}
 */
function stepNodeAnimation(node, spriteLookup, cutFn, explicitCutSource, ctx) {
  if (node.kind !== 3 || !node.effectiveVisible) return false;
  if (node.spriteSetId === null || node.spriteIndex === null) return false;
  const repeatMode = repeatModeOf(node.idWord);
  const directCuts = !explicitCutSource && directCutLookupMatches(spriteLookup, node);
  if (legacyBit23Blocked(node, repeatMode, explicitCutSource, directCuts)) return false;
  const anim = ensureNodeAnim(node);
  const endMode = loopEndModeOf(node, repeatMode);
  if (endMode !== 0 && anim.done === true) return false;
  // Looping rest sprites play their appear leg first: hold the rest
  // anim through the Stage-2 offset and appear ticks, so stepping
  // Form 4/13/14 trees lands on the native idle cuts off-by-one free.
  if (endMode === 0 && consumeAppearWait(ctx, node, spriteLookup, cutFn)) return false;
  const data = normalizedCutData(nodeCutDataOf(node, spriteLookup, cutFn));
  if (!data) return false;
  if (anim.cutIdx < 0 || anim.cutIdx >= data.cuts.length) {
    anim.cutIdx = 0;
    anim.tick = 0;
  }
  const result = describeRoP5NextCut(data, anim);
  if (!result || !result.state) return false;
  if (endMode === 0) return applyLoopStep(node, anim, result);
  return applyOneShotStep(ctx, node, anim, data, result, repeatMode);
}

/**
 * @param {any} cutDataLookup
 * @param {any} onSpriteEnd
 * @returns {((node: FormTreeNode, repeatMode: number) => void) | null}
 */
function resolveOnSpriteEnd(cutDataLookup, onSpriteEnd) {
  if (typeof onSpriteEnd === 'function') return onSpriteEnd;
  if (typeof cutDataLookup?.onSpriteEnd === 'function') return cutDataLookup.onSpriteEnd;
  return null;
}

/**
 * Advance sprite cuts one tick with `describeRoP5NextCut`. Repeat-mode 0
 * sprites loop (unless `node.loop === false` or legacy bit 23 applies);
 * repeat-mode 1 hides on end; repeat-mode 2 holds the last cut.
 * @param {FormTreeState} state
 * @param {any} spriteLookup function | Map | assets-like sprite-set lookup
 * @param {any} [cutDataLookup] optional `(setNo, dataIdx) => data` / mount /
 *   options object (`{ cutData, onSpriteEnd }`)
 * @param {((node: FormTreeNode, repeatMode: number) => void) | null} [onSpriteEnd]
 * @returns {boolean} true when any visible node advanced its cut
 */
function stepTreeAnimations(state, spriteLookup, cutDataLookup, onSpriteEnd = null) {
  const fromLookup = cutDataFnOf(cutDataLookup);
  const fromSprite = cutDataAdapterFnOf(spriteLookup);
  const cutFn = /** @type {((setNo: number | null, dataIdx: number | null) => any) | null} */ (fromLookup ?? fromSprite);
  const explicitCutSource = cutFn !== null;
  const ctx = { state, onSpriteEnd: resolveOnSpriteEnd(cutDataLookup, onSpriteEnd) };
  let advanced = false;
  for (const node of state.nodes) {
    if (stepNodeAnimation(node, spriteLookup, cutFn, explicitCutSource, ctx)) advanced = true;
  }
  if (advanced) state.dirty = true;
  return advanced;
}

/** @param {FormTreeState} state @returns {number[]} */
function requiredTreeSpriteSets(state) {
  const out = new Set();
  for (const node of state.nodes) {
    if (!isSpriteNode(node) || !node.effectiveVisible) continue;
    if (node.spriteSetId === null || node.spriteSetId <= 0) continue;
    if (node.spriteIndex === null) continue;
    if (state.hideSets.has(node.spriteSetId)) continue;
    out.add(node.spriteSetId);
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * @param {FormTreeState} state
 * @param {number} x
 * @param {number} y
 * @returns {FormTreeNode | null}
 */
function treeHitTest(state, x, y) {
  if ((((state.form?.header?.idWord ?? 0) >>> 0) & ROP5_ID_MODAL_MASK) !== 0) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return findHit(state.roots, x, y);
}

/** @param {FormTreeState} state @returns {any} */
function snapshotTree(state) {
  return {
    formId: state.formId,
    formMeta: state.formMeta,
    surface: { ...state.surf },
    version: state.version,
    dirty: state.dirty,
    hideSets: [...state.hideSets],
    activeRegs: state.activeRegs ? [...state.activeRegs] : null,
    nodes: state.roots.map(snapshotNode),
  };
}

/** @param {FormTreeState} state @returns {FormTree} */
function buildTreeApi(state) {
  return /** @type {FormTree} */ ({
    formId: state.formId,
    formMeta: state.formMeta,
    get surface() { return { ...state.surf }; },
    get version() { return state.version; },
    get dirty() { return state.dirty; },
    get hideSets() { return [...state.hideSets]; },
    get roots() { return state.roots; },
    get nodes() { return state.nodes; },
    resize: (surfW, surfH) => resizeTree(state, surfW, surfH),
    applyHydration: (hydration, unreadCount = 0, activeRegs = null) => applyTreeHydration(state, hydration, unreadCount, activeRegs),
    stepAnimations: (spriteLookup, cutDataLookup, onSpriteEnd) => stepTreeAnimations(state, spriteLookup, cutDataLookup, onSpriteEnd),
    setVisible: (regIndex, visible) => setTreeVisible(state, regIndex, visible),
    setSprite: (regIndex, setNo, dataIdx, cutIdx) => setTreeSprite(state, regIndex, setNo, dataIdx, cutIdx),
    setRegVisible: (regIndex, visible) => setTreeVisible(state, regIndex, visible),
    setRegAction: (regIndex, dataIdx, resetCut) => setTreeAction(state, regIndex, dataIdx, resetCut),
    setRegSprite: (regIndex, spec) => setTreeRegSprite(state, regIndex, spec),
    setText: (regIndex, text) => setTreeText(state, regIndex, text),
    requiredSpriteSets: () => requiredTreeSpriteSets(state),
    collectVisibleSprites: () => collectVisible(state.roots, state.hideSets),
    opForNode: (node) => (node ? visibleOpOfNode(node, state.hideSets) : null),
    hitTest: (x, y) => treeHitTest(state, x, y),
    nodeByReg: (regIndex) => state.byReg.get(regIndex) ?? null,
    markClean() {
      for (const node of state.nodes) node.dirty = false;
      state.dirty = false;
    },
    snapshot: () => snapshotTree(state),
  });
}

/**
 * Build the retained tree for one parsed form.
 * @param {any} form
 * @param {{ surface?: TreeSurface, hydration?: any, unreadCount?: number, activeRegs?: Set<number> | number[] | null }} [options]
 * @returns {FormTree}
 */
export function createRop5FormTree(form, {
  surface = { width: 960, height: 640 },
  hydration = null,
  unreadCount = 0,
  activeRegs = null,
} = {}) {
  /** @type {FormTreeState} */
  const state = {
    form,
    formId: Number.isInteger(form?.formId) ? form.formId : null,
    formMeta: metaOf(form),
    surf: normalizeSurface(surface),
    roots: [],
    nodes: [],
    byReg: new Map(),
    version: 0,
    dirty: true,
    hydrationRef: /** @type {any} */ (undefined),
    unreadValue: /** @type {number | undefined} */ (undefined),
    activeRegs: null,
    hideSets: new Set(),
    appearWaits: new Map(),
  };
  if (form && Array.isArray(form.children)) {
    const built = buildNodes(form, state.surf);
    state.roots = built.roots;
    state.nodes = built.nodes;
  }
  for (const node of state.nodes) {
    if (node.regIndex !== null) state.byReg.set(node.regIndex, node);
  }
  applyTreeHydration(state, hydration, unreadCount, activeRegs);
  return buildTreeApi(state);
}
