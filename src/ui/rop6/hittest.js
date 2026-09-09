/** RoP6 UI hit-testing: the engine's own rect and z rules.
 *
 * Faithful port, re-derived from the pack-6 guest (all cites in
 * `.analysis/rop6/audit/J-ui.md`), of:
 *  - `cflUiElement::BeenHit(int,int,uint)` @0x1bd52d — bit15/bit16 skip,
 *    rect [X,X+W) x [Y,Y+H) signed (comparisons @0x1bd556-0x1bd570);
 *  - `cflUiElement::IsAreaInner(int,int,uint)` @0x1bd4e8 — same rect and
 *    same ancestor shift, WITHOUT the bit15/bit16 gates;
 *  - `cflUiContainer::FindLogPos` @0x1bd2e0 — subtract every ancestor's
 *    runtime X/Y walking [el+8] up to the root (@0x1bd2f2-0x1bd2f6 loop);
 *  - `cflUiContainer::ChildHitTest` @0x1bd131 — LAST child first, first
 *    `HitTest` hit wins (reverse construction z; count [el+0x3c] @0x1bd136,
 *    child array [el+0x40] @0x1bd14a);
 *  - `cflUiContainer::HitTest` @0x1bd241, `cflUiElement::HitTest` @0x1b8389
 *    (leaf bit14 gate @0x1b838e), `cflUiSplitContainer::HitTest` @0x1bd175
 *    (SplitCell kind 0x12 @0x1bd1a8-0x1bd1ac), `cflUiDrawPanel::HitTest`
 *    @0x1bd1cc (bit22 = test only children[[el+0x3d]] @0x1bd1f4-0x1bd20e);
 *  - `cflUiForm::HitTest` @0x1b8e65 (mode [form+0x5c] arms 1..3 are MDI
 *    client dispatch — refused by name), `cflUiForm::HitTestImpl` @0x1bd295
 *    (modal gate 0x1800000 @0x1bd29a; walk up [el+8] to first `Touchable`
 *    @0x1bd2ae-0x1bd2b8);
 *  - `cflUiElement::Touchable` @0x10f2f5 — `(id & 0x1c000) == 0x4000`.
 *
 * Pure: no canvas, no DOM. Coordinates entering `formHitAt` are raw
 * surface pixels (touch events are u16-clamped and posted untransformed,
 * `cGfMain::HandleTouchPress` @0x10eff5).
 * @module ui/rop6/hittest
 */
import { RoP6UiError } from './errors.js';
import {
  ROP6_ID_HIDDEN,
  ROP6_ID_MODAL_MASK,
  ROP6_ID_SELF_HIT,
  ROP6_ID_SWALLOW,
  ROP6_ID_DRAWPAGE,
} from './forms.js';

const KIND_SPLIT_CONTAINER = 10; // cflUiSplitContainer (pack-6 numbering)
const KIND_SPLIT_CELL = 18; // cflUiSplitCell: compared against #0x12 @0x1bd1aa
const KIND_DRAW_PANEL = 15;
const KIND_PANEL = 9;

function idWordOf(control, opts) {
  if (opts && typeof opts.idWordOf === 'function') return opts.idWordOf(control) >>> 0;
  return control.idWord >>> 0;
}

function rectOf(control) {
  // Engine compares [el+0x1c]/[+0x20]/[+0x24]/[+0x28] — the RUNTIME values
  // written by Element::Construct (zoom-scaled), not the authored bytes.
  return {
    x: control.runtimeX ?? control.x,
    y: control.runtimeY ?? control.y,
    w: control.runtimeW ?? control.w,
    h: control.runtimeH ?? control.h,
  };
}

function findLogPos(rect, ancestors) {
  // FindLogPos @0x1bd2e0: x -= [p+0x1c]; y -= [p+0x20]; p = [p+8] to root.
  let px = rect.x;
  let py = rect.y;
  for (const ancestor of ancestors) {
    px -= ancestor.runtimeX ?? ancestor.x;
    py -= ancestor.runtimeY ?? ancestor.y;
  }
  return { px, py };
}

/** `IsAreaInner(x,y,j)` @0x1bd4e8 — rect test, optional ancestor shift,
 *  no visibility gates. Rect is `[X, X+W) x [Y, Y+H)`, signed (`cmp`+`bgt`
 *  /`bge` @0x1bd504-0x1bd50c, and @0x1bd556-0x1bd570 in BeenHit). */
export function isAreaInner(control, x, y, ancestors, opts = {}) {
  let px = x;
  let py = y;
  if (ancestors && ancestors.length > 0) {
    ({ px, py } = findLogPos({ x, y }, ancestors));
  }
  const r = rectOf(control);
  if (px < r.x || px >= r.x + r.w) return false;
  if (py < r.y || py >= r.y + r.h) return false;
  return true;
}

/** `BeenHit(x,y,j)` @0x1bd52d — IsAreaInner plus the id-word gates:
 *  bit15 @0x1bd546 and bit16 @0x1bd54c each force a miss. */
export function beenHit(control, x, y, ancestors, opts = {}) {
  const id = idWordOf(control, opts);
  if ((id & ROP6_ID_HIDDEN) !== 0) return false; // @0x1bd54a
  if ((id & ROP6_ID_SWALLOW) !== 0) return false; // @0x1bd550
  return isAreaInner(control, x, y, ancestors, opts);
}

/** `Touchable` @0x10f2f5: `(id & 0x1c000) == 0x4000`. */
export function isTouchable(control, opts) {
  return (idWordOf(control, opts) & 0x1c000) === ROP6_ID_SELF_HIT;
}

/** `cflUiElement::HitTest` @0x1b8389 (leaf): bit14 gate @0x1b838e, then
 *  BeenHit(x, y, j=0) through vtable+0x88 @0x1b83a0. */
function leafHit(control, x, y, opts) {
  const id = idWordOf(control, opts);
  if ((id & ROP6_ID_SELF_HIT) === 0) return false;
  return beenHit(control, x, y, null, opts);
}

/** `ChildHitTest` @0x1bd131: iterate `count-1 .. 0` (@0x1bd13e `subs r4,
 *  r3, #1` down through the child array), skip null slots (@0x1bd156-58),
 *  first `HitTest` result wins — LAST constructed = on top. */
function childHitTest(children, x, y, chain, opts) {
  for (let i = children.length - 1; i >= 0; i -= 1) {
    const hit = controlHitTest(children[i], x, y, chain, opts);
    if (hit) return hit;
  }
  return null;
}

/** `Container::HitTest` @0x1bd241: self gate `BeenHit(x,y,0)` @0x1bd254,
 *  descend translated by own X/Y (@0x1bd262-0x1bd26c), child hit wins
 *  @0x1bd272, else self iff bit14 (@0x1bd288-0x1bd28e). Coordinates in the
 *  returned chain remain in this container's parent frame (engine restores
 *  them at @0x1bd274-0x1bd282). */
function containerHitTest(control, x, y, chain, opts) {
  if (!beenHit(control, x, y, null, opts)) return null;
  const r = rectOf(control);
  const lx = x - r.x;
  const ly = y - r.y;
  const here = chain.concat([control]);
  const child = childHitTest(control.children, lx, ly, here, opts);
  if (child) return child;
  if ((idWordOf(control, opts) & ROP6_ID_SELF_HIT) === 0) return null;
  return { control, chain: here };
}

/** `SplitContainer::HitTest` @0x1bd175: same descent; a non-cell child hit
 *  returns the child (@0x1bd1a8: `cmp kind, #0x12; bne -> child`), while a
 *  SplitCell hit returns the CELL only when bit14 is clear, else the
 *  container itself (@0x1bd1c0-0x1bd1c8 `it ne; movne r0,r4` — read the
 *  remap, trap #1). */
function splitContainerHitTest(control, x, y, chain, opts) {
  if (!beenHit(control, x, y, null, opts)) return null;
  const r = rectOf(control);
  const lx = x - r.x;
  const ly = y - r.y;
  const here = chain.concat([control]);
  const child = childHitTest(control.children, lx, ly, here, opts);
  if (!child) {
    if ((idWordOf(control, opts) & ROP6_ID_SELF_HIT) === 0) return null;
    return { control, chain: here };
  }
  if (child.control.kind !== KIND_SPLIT_CELL) return child;
  if ((idWordOf(control, opts) & ROP6_ID_SELF_HIT) === 0) return child;
  return { control, chain: here };
}

/** `DrawPanel::HitTest` @0x1bd1cc: with id bit22 set the panel tests ONLY
 *  `children[[el+0x3d]]` (@0x1bd1f8-0x1bd20e); otherwise the full child
 *  walk (@0x1bd22a). Misses fall to the bit14 self rule (@0x1bd234). */
function drawPanelHitTest(control, x, y, chain, opts) {
  if (!beenHit(control, x, y, null, opts)) return null;
  const r = rectOf(control);
  const lx = x - r.x;
  const ly = y - r.y;
  const here = chain.concat([control]);
  const id = idWordOf(control, opts);
  let child = null;
  if ((id & ROP6_ID_DRAWPAGE) !== 0) {
    const idx = typeof opts.drawPageOf === 'function' ? opts.drawPageOf(control) : control.drawPage ?? 0;
    const page = control.children[idx];
    if (page) child = controlHitTest(page, lx, ly, here, opts);
  } else {
    child = childHitTest(control.children, lx, ly, here, opts);
  }
  if (child) return child;
  if ((id & ROP6_ID_SELF_HIT) === 0) return null;
  return { control, chain: here };
}

function controlHitTest(control, x, y, chain, opts) {
  if (control.kind === KIND_SPLIT_CONTAINER) return splitContainerHitTest(control, x, y, chain, opts);
  if (control.kind === KIND_DRAW_PANEL || control.kind === KIND_PANEL) {
    // `cflUiPanel` does NOT override HitTest: its vtable slot +0x90 holds
    // DrawPanel::HitTest (@0x934fe8 -> @0x1bd1cd, same word as DrawPanel's
    // @0x934f18), so panels share the bit22 page gate.
    return drawPanelHitTest(control, x, y, chain, opts);
  }
  if (control.kind === KIND_SPLIT_CELL || control.children.length > 0) {
    // SplitCell's slot +0x90 is plain `Container::HitTest` (@0x9350c8 ->
    // @0x1bd241).
    return containerHitTest(control, x, y, chain, opts);
  }
  if (!leafHit(control, x, y, opts)) return null;
  return { control, chain: chain.concat([control]) };
}

/**
 * Hit-test a form at raw surface pixels.
 *
 * Mirrors `cflUiForm::HitTest` @0x1b8e65 + `HitTestImpl` @0x1bd295 for
 * mode-0 forms. Modes 1/2/3 are the MDI client dispatch (@0x1b8e8e,
 * @0x1b8ebe, @0x1b8f1e — client fields [form+0x64/0x68/0x78]) and throw
 * `unsupported-form-mode`; no shipped pack-6 form was observed to use them
 * (asserted over all 56 blobs in `tests/rop6-ui.test.js`).
 *
 * @param {object} form `parseRoP6Form` result.
 * @param {number} sx raw surface x (u16-clamped before, @0x10eff8).
 * @param {number} sy raw surface y.
 * @param {{originX?: number, originY?: number, runtimeW?: number,
 *   runtimeH?: number, formIdWord?: number, idWordOf?: Function,
 *   drawPageOf?: Function}} [opts]
 *   Runtime form rect: after `ShowForm` -> `SetFormPos` (@0x1b4ae8) the
 *   engine has SetSize(viewBox) and centered, i.e. origin (0,0) at the
 *   default viewBox; pass the authored header as-is for the pre-Show state.
 * @returns {{control, chain}|{form}|null}
 */
export function formHitAt(form, sx, sy, opts = {}) {
  const mode = opts.formMode ?? form.header.mode ?? 0;
  if (mode !== 0) {
    throw new RoP6UiError(
      'unsupported-form-mode',
      `form ${form.formId}: mode ${mode} is MDI client dispatch (@0x1b8e65 arms), needs sibling state`,
    );
  }
  const formIdWord = (opts.formIdWord ?? form.header.idWord) >>> 0;
  if ((formIdWord & ROP6_ID_MODAL_MASK) !== 0) return null; // @0x1b8e90 (mode-0 arm uses the same gate at @0x1bd29a)
  const ox = opts.originX ?? 0;
  const oy = opts.originY ?? 0;
  const fw = opts.runtimeW ?? form.header.runtimeW ?? form.header.w;
  const fh = opts.runtimeH ?? form.header.runtimeH ?? form.header.h;
  const formRect = { x: ox, y: oy, w: fw, h: fh, runtimeX: ox, runtimeY: oy, runtimeW: fw, runtimeH: fh, idWord: formIdWord };
  if (!beenHit(formRect, sx, sy, null, opts)) return null;
  const lx = sx - ox;
  const ly = sy - oy;
  const formNode = { form, control: null, chain: [] };
  const child = childHitTest(form.children, lx, ly, [], opts);
  if (!child) {
    if ((formIdWord & ROP6_ID_SELF_HIT) === 0) return null;
    return { ...formNode };
  }
  // `HitTestImpl` walk-up @0x1bd2aa-0x1bd2b8: from the hit control up the
  // [el+8] chain, the first Touchable ancestor wins (the chain here is
  // outermost-first, so scan it backwards).
  const nodes = child.chain;
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    if (isTouchable(nodes[i], opts)) {
      return { control: nodes[i], chain: nodes.slice(0, i) };
    }
  }
  if ((formIdWord & 0x1c000) === ROP6_ID_SELF_HIT) return { ...formNode };
  return null;
}
