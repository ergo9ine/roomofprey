/** RoP5 UI hit-testing: the engine's own rect and z rules.
 *
 * Faithful port of `cflUiElement::BeenHit` @0x19f823,
 * `cflUiContainer::ChildHitTest` @0x19f45c, `Container::HitTest` @0x19f55a,
 * `SplitContainer::HitTest` @0x19f492, `cflUiElement::HitTest` @0x19b1fb,
 * `cflUiForm::HitTest` @0x19bbf9 / `HitTestImpl` @0x19f5ad and
 * `Touchable` @0x19b0fd. Pure: no canvas, no DOM.
 *
 * Record: `.analysis/rop5/audit/F-ui.md` §8.
 * @module ui/rop5/hittest
 */
import { rop5UiError } from '../core/errors.js';
import { ROP5_ID_HIDDEN, ROP5_ID_MODAL_MASK, ROP5_ID_SELF_HIT, ROP5_ID_SWALLOW } from './forms.js';

const KIND_SPLIT_CONTAINER = 9;
const KIND_SPLIT_CELL = 17;

function idWordOf(control, opts) {
  if (opts && typeof opts.idWordOf === 'function') return opts.idWordOf(control) >>> 0;
  return control.idWord >>> 0;
}

/**
 * `BeenHit(x,y,j)` @0x19f823. Coordinates must already be in the
 * element's parent frame; pass `adjust` to apply `FindLogPos` @0x19f5f2
 * (subtract every ancestor X/Y) when j!=0. Rect: [X,X+W) x [Y,Y+H).
 */
export function beenHit(control, x, y, ancestors, opts = {}) {
  let px = x;
  let py = y;
  const layout = opts.layout instanceof Map ? opts.layout : null;
  const anchored = layout ? layout.get(control) : null;
  if (opts.adjust && ancestors && ancestors.length > 0) {
    for (const ancestor of ancestors) {
      if (anchored && layout.has(ancestor)) continue;
      px -= ancestor.x;
      py -= ancestor.y;
    }
  }
  const id = idWordOf(control, opts);
  if ((id & ROP5_ID_HIDDEN) !== 0) return false; // @0x19f83c
  if ((id & ROP5_ID_SWALLOW) !== 0) return false; // @0x19f842
  const rect = anchored ?? control;
  if (px < rect.x || px >= rect.x + rect.w) return false; // @0x19f84c
  if (py < rect.y || py >= rect.y + rect.h) return false; // @0x19f85c
  return true;
}

/** `Touchable` @0x19b0fd: `(id&0x1c000)==0x4000`. */
export function isTouchable(control, opts) {
  return (idWordOf(control, opts) & 0x1c000) === ROP5_ID_SELF_HIT;
}

/** `cflUiElement::HitTest` @0x19b1fb (leaf path): bit14 gate, then BeenHit j=0. */
function leafHit(control, x, y, opts) {
  const id = idWordOf(control, opts);
  if ((id & ROP5_ID_SELF_HIT) === 0) return false; // @0x19b200
  return beenHit(control, x, y, null, opts);
}

/**
 * `ChildHitTest` @0x19f45c: LAST child first, first `HitTest` hit wins.
 * Returns `{ control, chain }` (`chain` = ancestors outermost-first) or null.
 */
function childHitTest(children, x, y, chain, opts) {
  for (let i = children.length - 1; i >= 0; i -= 1) {
    const hit = controlHitTest(children[i], x, y, chain, opts);
    if (hit) return hit;
  }
  return null;
}

/**
 * `Container::HitTest` @0x19f55a / `SplitContainer::HitTest` @0x19f492.
 * `(x,y)` are in the container's parent frame.
 */
function containerHitTest(control, x, y, chain, opts) {
  if (!beenHit(control, x, y, null, opts)) return null; // self gate, j=0
  const layout = opts.layout instanceof Map ? opts.layout : null;
  const lx = layout ? x : x - control.x; // @0x19f57a to local frame (anchored rects are form-absolute)
  const ly = layout ? y : y - control.y;
  const here = chain.concat([control]);
  const child = childHitTest(control.children, lx, ly, here, opts);
  if (control.kind === KIND_SPLIT_CONTAINER) {
    // @0x19f4c4: non-cell child hits win; a SplitCell hit (or a miss)
    // falls through to the 0x4000 self rule (miss + clear flag = null).
    if (child && child.control.kind !== KIND_SPLIT_CELL) return child;
    if (child && (idWordOf(control, opts) & ROP5_ID_SELF_HIT) === 0) return child;
    if (!child && (idWordOf(control, opts) & ROP5_ID_SELF_HIT) === 0) return null;
    if (!child) return { control, chain: here };
    return { control, chain: here };
  }
  if (child) return child; // @0x19f58c
  if ((idWordOf(control, opts) & ROP5_ID_SELF_HIT) === 0) return null; // @0x19f58e
  return { control, chain: here };
}

function controlHitTest(control, x, y, chain, opts) {
  if (control.children.length > 0 || isContainerKind(control.kind)) {
    return containerHitTest(control, x, y, chain, opts);
  }
  if (!leafHit(control, x, y, opts)) return null;
  return { control, chain: chain.concat([control]) };
}

function isContainerKind(kind) {
  return kind === 8 || kind === 9 || kind === 14 || kind === 17;
}

/**
 * Hit-test a form at surface pixels.
 *
 * Replicates `Form::HitTest` @0x19bbf9 for mode-0 forms (all 76 shipped
 * forms; nonzero modes are MDI multi-form and throw): modal gate, the
 * container descent from the form rect, then the walk-up to the first
 * `Touchable` ancestor (`HitTestImpl` @0x19f5ad).
 *
 * @param {object} form `parseRoP5Form` result.
 * @param {number} sx surface x pixels (raw touch space, `uxth` @0x100f9a).
 * @param {number} sy surface y pixels.
 * @param {{originX?: number, originY?: number, formMode?: number,
 *   formIdWord?: number, idWordOf?: (control)=>number}} [opts]
 *   `originX/Y` = runtime form position (`SetFormPos` @0x19accc; defaults
 *   to the authored header x/y, i.e. pre-`ShowForm` state).
 *   `idWordOf` overrides effective id words (runtime Show/flag state).
 * @returns {{control, chain}|{form}|null} hit control (+ancestor chain),
 *   the form itself (empty-area self hit), or null.
 */
export function formHitAt(form, sx, sy, opts = {}) {
  const formMode = opts.formMode ?? form.header.UNKNOWN_FORM_S8 ?? 0;
  if (formMode !== 0) {
    throw rop5UiError(
      'unsupported-form-mode',
      `form ${form.formIndex}: mode ${formMode} is MDI multi-form (@0x19bc04), needs sibling state`,
    );
  }
  const formIdWord = (opts.formIdWord ?? form.header.idWord) >>> 0;
  if ((formIdWord & ROP5_ID_MODAL_MASK) !== 0) return null; // @0x19f5b2
  const ox = opts.originX ?? form.header.x;
  const oy = opts.originY ?? form.header.y;
  // Form-level `Container::HitTest` with the form rect at its runtime origin.
  const formRect = {
    idWord: formIdWord,
    x: ox,
    y: oy,
    w: opts.surface?.width ?? form.header.w,
    h: opts.surface?.height ?? form.header.h,
  };
  if (!beenHit(formRect, sx, sy, null, opts)) return null;
  const lx = sx - ox;
  const ly = sy - oy;
  const formNode = { control: null, form, chain: [] };
  const child = childHitTest(form.children, lx, ly, [], opts);
  let found;
  let chain;
  if (child) {
    found = child.control;
    chain = child.chain;
  } else {
    if ((formIdWord & ROP5_ID_SELF_HIT) === 0) return null;
    found = null; // the form itself
    chain = [];
  }
  // Walk-up to the first Touchable (`HitTestImpl` @0x19f5c0).
  if (found === null) {
    if ((formIdWord & 0x1c000) === ROP5_ID_SELF_HIT) return { ...formNode };
    return null;
  }
  const nodes = chain.concat([]);
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    if (isTouchable(nodes[i], opts)) {
      return { control: nodes[i], chain: nodes.slice(0, i) };
    }
  }
  // Nothing touchable up the chain (the engine would test the form next;
  // the form is not an element, so mirror it explicitly).
  if ((formIdWord & 0x1c000) === ROP5_ID_SELF_HIT) return { ...formNode };
  return null;
}
