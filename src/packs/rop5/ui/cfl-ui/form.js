// @ts-check
/** RoP5 `cfl-ui` form: a fresh per-instance control tree per call.
 *
 * Builds retained controls from `parseRoP5Form` output, assigns anchored
 * rects (`roP5AnchoredLayout`) and the exact pre-order registration order.
 * Two forms built from one parsed blob share nothing mutable.
 * @module ui/rop5/cfl-ui/form
 */

import {
  ROP5_ID_HIDDEN,
  ROP5_ID_MODAL_MASK,
  ROP5_ID_REGISTER,
  ROP5_ID_SELF_HIT,
  ROP5_ID_SINGLE_CHILD,
} from '../forms.js';
import { roP5AnchoredLayout } from '../../core/coords.js';
import { createCflUiControl } from './control.js';

/** @param {any} surface @returns {{ width: number, height: number }} */
function normalizeSurface(surface) {
  const width = surface?.width ?? surface?.w;
  const height = surface?.height ?? surface?.h;
  return {
    width: Number.isFinite(width) && width > 0 ? Math.trunc(width) : 960,
    height: Number.isFinite(height) && height > 0 ? Math.trunc(height) : 640,
  };
}

/** @param {any} parsedForm @param {any} opts @returns {number | null} */
function resolveFormId(parsedForm, opts) {
  if (Number.isInteger(opts?.formId)) return opts.formId;
  if (Number.isInteger(parsedForm?.formId)) return parsedForm.formId;
  if (Number.isInteger(parsedForm?.formIndex)) return parsedForm.formIndex + 1;
  return null;
}

/** @param {any} parsed @param {any} parent @param {any} form @param {Map<any, any>} layout @param {Map<any, any>} byParsed @returns {any} */
function buildControl(parsed, parent, form, layout, byParsed) {
  const ctrl = createCflUiControl(parsed, parent, form);
  const rect = layout.get(parsed);
  if (rect) ctrl.rect = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
  byParsed.set(parsed, ctrl);
  const children = Array.isArray(parsed?.children) ? parsed.children : [];
  for (const childParsed of children) {
    ctrl.children.push(buildControl(childParsed, ctrl, form, layout, byParsed));
  }
  return ctrl;
}

/** Pre-order DFS over retained controls. */
function walkControls(roots, visit) {
  for (const root of roots) walkControl(root, visit);
}

/** @param {any} ctrl @param {(c: any) => void} visit */
function walkControl(ctrl, visit) {
  visit(ctrl);
  for (const child of ctrl.children ?? []) walkControl(child, visit);
}

/** Tick-time hidden check: bit15 read at dispatch (`isHidden` mirrors it). */
function tickHidden(ctrl) {
  return typeof ctrl?.isHidden === 'function'
    ? ctrl.isHidden()
    : ((ctrl?.idWord ?? 0) & ROP5_ID_HIDDEN) !== 0;
}

/** Kind-8 Panel with bit22 set: single-active-child tick (`0x19cb22`). */
function isSinglePanel(ctrl) {
  if (ctrl?.kind !== 8) return false;
  return typeof ctrl.isSingleActiveChild === 'function'
    ? ctrl.isSingleActiveChild()
    : ((ctrl.idWord ?? 0) & ROP5_ID_SINGLE_CHILD) !== 0;
}

/**
 * Native tick traversal: `cflUiContainer::ProcessTick (0x19b98a)` forward,
 * skipping a hidden child with its subtree; `cflUiPanel::ProcessTick (0x19cb22)` single-child
 * dispatches only the active slot (no parent hidden check; the child's
 * own tick still skips itself when hidden). Visibility is re-read per
 * child, so earlier callbacks affect later siblings. Skip-draw never
 * gates ticks.
 */
function tickControl(ctrl, spriteLookup) {
  let advanced = false;
  if (typeof ctrl.processTick === 'function' && ctrl.processTick(spriteLookup)) advanced = true;
  const children = Array.isArray(ctrl.children) ? ctrl.children : [];
  if (isSinglePanel(ctrl)) {
    const active = children[ctrl.activeChildIndex ?? 0];
    if (active && tickControl(active, spriteLookup)) advanced = true;
    return advanced;
  }
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    if (!child || tickHidden(child)) continue;
    if (tickControl(child, spriteLookup)) advanced = true;
  }
  return advanced;
}

/** Fill `regOrder` + `regIndex` from the parsed registration order. */
function collectRegOrder(form, roots, parsedForm, byParsed) {
  const parsedReg = Array.isArray(parsedForm?.regOrder) ? parsedForm.regOrder : null;
  if (parsedReg) {
    for (const parsed of parsedReg) {
      const ctrl = byParsed.get(parsed);
      if (!ctrl) continue;
      ctrl.regIndex = form.regOrder.length;
      form.regOrder.push(ctrl);
    }
    if (form.regOrder.length > 0) return;
    form.regOrder.length = 0;
  }
  const visit = (ctrl) => {
    if ((ctrl.idWord & ROP5_ID_REGISTER) === 0) return;
    ctrl.regIndex = form.regOrder.length;
    form.regOrder.push(ctrl);
  };
  walkControls(roots, visit);
}

/** @param {any} ctrl @param {number} x @param {number} y @returns {boolean} */
function beenHit(ctrl, x, y) {
  if (typeof ctrl?.beenHit === 'function') return ctrl.beenHit(x, y);
  const r = ctrl?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** Reverse-Z descend: last child first, first hit wins. */
function descendChildren(ctrl, x, y) {
  const children = ctrl.children ?? [];
  for (let i = children.length - 1; i >= 0; i -= 1) {
    const hit = childHitTest(children[i], x, y);
    // An empty overlay or a decorative sprite with no touchable parent
    // must not mask an actionable sibling underneath it.
    if (hit && resolveTouchable(hit)) return hit;
  }
  return null;
}

/** SplitContainer (kind 9) / SplitCell (kind 17) rule `0x19f492`. */
function splitHitResult(container, childHit) {
  const selfHit = (container.idWord & ROP5_ID_SELF_HIT) !== 0;
  if (!childHit) return selfHit ? container : null;
  if (childHit.kind !== 17) return childHit;
  return selfHit ? container : childHit;
}

/** Deepest candidate under `ctrl`, or null (hidden/swallow prune). */
function childHitTest(ctrl, x, y) {
  if (!ctrl) return null;
  if (typeof ctrl.isHidden === 'function' && ctrl.isHidden()) return null;
  if (typeof ctrl.swallowsTouch === 'function' && ctrl.swallowsTouch()) return null;
  if (!beenHit(ctrl, x, y)) return null;
  if (!ctrl.children || ctrl.children.length === 0) return ctrl;
  const childHit = descendChildren(ctrl, x, y);
  if (ctrl.kind === 9) return splitHitResult(ctrl, childHit);
  return childHit ?? ctrl;
}

/** Walk parents from a candidate to the first touchable ancestor. */
function resolveTouchable(hit) {
  let cur = hit;
  while (cur) {
    if (typeof cur.isTouchable === 'function' && cur.isTouchable()) return cur;
    if (typeof cur.swallowsTouch === 'function' && cur.swallowsTouch()) return null;
    cur = cur.parent ?? null;
  }
  return null;
}

/**
 * Create one retained form (fresh tree; never a shared singleton).
 * @param {any} parsedForm output of `parseRoP5Form`
 * @param {{ surface?: any, formId?: number }} [opts]
 * @returns {any}
 */
export function createCflUiForm(parsedForm, { surface, formId } = {}) {
  if (!parsedForm || typeof parsedForm !== 'object') {
    throw new TypeError('createCflUiForm: parsedForm object required');
  }
  const surf = normalizeSurface(surface);
  const header = parsedForm.header && typeof parsedForm.header === 'object' ? parsedForm.header : {};
  const roots = [];
  const regOrder = [];
  const byParsed = new Map();
  const childrenParsed = Array.isArray(parsedForm.children) ? parsedForm.children : [];

  /** @type {any} */
  const form = {
    formId: resolveFormId(parsedForm, { formId }),
    parsedForm,
    header,
    surface: surf,
    idWord: (Number.isFinite(header.idWord) ? Math.trunc(header.idWord) : 0) >>> 0,
    formMode: Number.isFinite(header.formMode) ? Math.trunc(header.formMode) : 0,
    roots,
    regOrder,
    get modal() {
      return (form.idWord & ROP5_ID_MODAL_MASK) !== 0;
    },
    controlByReg(i) {
      return Number.isInteger(i) && i >= 0 && i < regOrder.length ? regOrder[i] : null;
    },
    isVisible() {
      return (form.idWord & ROP5_ID_HIDDEN) === 0;
    },
    show(visible) {
      form.idWord = (visible
        ? form.idWord & ~ROP5_ID_HIDDEN
        : form.idWord | ROP5_ID_HIDDEN) >>> 0;
      return form;
    },
    resize(w, h) {
      const next = normalizeSurface({ width: w, height: h });
      if (next.width === surf.width && next.height === surf.height) return false;
      // Reject non-finite / non-positive sizes through the normalizer:
      // they fall back to defaults, which only differs when surf was custom.
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return false;
      surf.width = next.width;
      surf.height = next.height;
      if (childrenParsed.length === 0) return true;
      const layout = roP5AnchoredLayout(parsedForm, surf.width, surf.height);
      for (const [parsed, ctrl] of byParsed) {
        const rect = layout.get(parsed);
        if (rect) ctrl.rect = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
      }
      return true;
    },
    setEventHandler(regOrCtrl, eventId, fn) {
      const target = typeof regOrCtrl === 'number' ? form.controlByReg(regOrCtrl) : regOrCtrl;
      if (!target || typeof target !== 'object') return null;
      if (typeof target.setEventHandler === 'function') target.setEventHandler(eventId, fn);
      else if (target.handlers instanceof Map && typeof fn === 'function') target.handlers.set(eventId, fn);
      return target;
    },
    processTick(spriteLookup) {
      // cflUiForm::ProcessTick @0x19bbcc: hidden|modal gates all children.
      if ((form.idWord & (ROP5_ID_HIDDEN | ROP5_ID_MODAL_MASK)) !== 0) return false;
      let advanced = false;
      for (let i = 0; i < roots.length; i += 1) {
        const root = roots[i];
        if (!root || tickHidden(root)) continue;
        if (tickControl(root, spriteLookup)) advanced = true;
      }
      return advanced;
    },
    hitTest(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      if ((form.idWord & ROP5_ID_HIDDEN) !== 0) return null;
      if ((form.idWord & ROP5_ID_MODAL_MASK) !== 0) return null;
      for (let i = roots.length - 1; i >= 0; i -= 1) {
        const hit = childHitTest(roots[i], x, y);
        const target = resolveTouchable(hit);
        if (target) return target;
      }
      return null;
    },
  };

  if (childrenParsed.length > 0) {
    const layout = roP5AnchoredLayout(parsedForm, surf.width, surf.height);
    for (const parsed of childrenParsed) {
      roots.push(buildControl(parsed, null, form, layout, byParsed));
    }
  }
  collectRegOrder(form, roots, parsedForm, byParsed);
  return form;
}
