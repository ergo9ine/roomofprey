// @ts-check
/** RoP5 `cfl-ui` manager: form stack composition + touch state machine.
 *
 * Z-order / modal / back dispatch compose the shared platform form stack;
 * open forms live in a per-manager `Map` (replacement by form id, or
 * duplicates only when explicitly allowed). Touch handling mirrors
 * `cflUi::ProcessInputEvent_Touch 0x199c05` with honest miss reporting.
 * @module ui/rop5/cfl-ui/manager
 */

import { createFormStack } from '../../../../platform/ui-stack/form-stack.js';
import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from './control.js';

const DRAG_HIDDEN_BITS = 0x18000; // bit15 hidden | bit16 swallow (move/release gates)

/** @param {any} surface @returns {{ width: number, height: number }} */
function normalizeSurface(surface) {
  const width = surface?.width ?? surface?.w;
  const height = surface?.height ?? surface?.h;
  return {
    width: Number.isFinite(width) && width > 0 ? Math.trunc(width) : 960,
    height: Number.isFinite(height) && height > 0 ? Math.trunc(height) : 640,
  };
}

/** @param {any} id @returns {any} numeric strings normalize to numbers. */
function normalizeFormId(id) {
  if (typeof id === 'string' && /^-?\d+$/.test(id.trim())) return Number(id);
  return id ?? null;
}

/** @param {any} ctrl @param {number} x @param {number} y @returns {boolean} */
function beenHitCtrl(ctrl, x, y) {
  if (typeof ctrl?.beenHit === 'function') return ctrl.beenHit(x, y);
  const r = ctrl?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** @param {any} ctrl @returns {any[]} child controls (duck-typed forms). */
function childrenOf(ctrl) {
  return Array.isArray(ctrl?.children) ? ctrl.children : [];
}

/** Clear every handler under a form's roots (destroy path). */
function clearFormHandlers(form) {
  const visit = (ctrl) => {
    if (ctrl?.handlers instanceof Map) ctrl.handlers.clear();
    for (const child of childrenOf(ctrl)) visit(child);
  };
  const roots = Array.isArray(form?.roots) ? form.roots : childrenOf(form);
  for (const root of roots) visit(root);
}

/**
 * Create a UI manager for one surface.
 * @param {{ surface?: any, clock?: any, onReq?: ((req: any) => any) | null }} [opts]
 * @returns {any}
 */
export function createCflUiManager({ surface, clock = null, onReq = null } = {}) {
  const surf = normalizeSurface(surface);
  const stack = createFormStack();
  /** @type {Map<any, any>} */
  const formsById = new Map();
  /** @type {Map<number, any>} stack entry id -> form object */
  const entryForm = new Map();
  let captured = null;
  let capturedForm = null;
  let hover = null;
  let hoverForm = null;

  const clearCapture = () => {
    captured = null;
    capturedForm = null;
    hover = null;
    hoverForm = null;
  };

  /** @param {any} formOrId @returns {any} */
  const getForm = (formOrId) => {
    const direct = formsById.get(formOrId) ?? null;
    if (direct) return direct;
    const normalized = normalizeFormId(formOrId);
    return normalized === null ? null : (formsById.get(normalized) ?? null);
  };

  /** @param {any} formOrId @returns {any} */
  const resolveForm = (formOrId) => {
    if (formOrId && typeof formOrId === 'object') return formOrId;
    return getForm(formOrId);
  };

  /** Forms on the stack, bottom to top (duplicates kept when allowed). */
  const stackForms = () => stack.entries()
    .map((entry) => entryForm.get(entry.id) ?? null)
    .filter((form) => form !== null);

  /** Visible forms, bottom to top. */
  const visibleFormList = () => stackForms()
    .filter((form) => typeof form.isVisible !== 'function' || form.isVisible());

  /** Remove matching stack entries, preserving the order of the rest. */
  const removeEntries = (matches) => {
    const removed = [];
    const keep = [];
    for (const entry of stack.entries()) {
      const form = entryForm.get(entry.id) ?? null;
      if (form && matches(form, entry)) removed.push(form);
      else keep.push({ entry, form });
    }
    if (removed.length === 0) return removed;
    stack.clear();
    entryForm.clear();
    for (const { entry, form } of keep) {
      if (!form) continue;
      const pushed = stack.push({
        key: entry.key,
        formId: entry.formId,
        modal: entry.modal,
        blocksBack: entry.blocksBack,
        focusTrap: entry.focusTrap,
        payload: { form },
      });
      entryForm.set(pushed.id, form);
    }
    for (const form of removed) {
      const fid = normalizeFormId(form.formId);
      if (fid === null) continue;
      const remaining = stackForms().filter((f) => normalizeFormId(f.formId) === fid);
      if (remaining.length > 0) formsById.set(fid, remaining[remaining.length - 1]);
      else formsById.delete(fid);
    }
    return removed;
  };

  /** @param {any} form @returns {boolean} */
  const isCapturedForm = (form) => capturedForm !== null && capturedForm === form;

  /** Top-down hit-test across visible forms; a visible modal stops the scan. */
  const hitTestTopDown = (x, y) => {
    const entries = stack.entries();
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const form = entryForm.get(entries[i].id) ?? null;
      if (!form || typeof form.hitTest !== 'function') continue;
      if (typeof form.isVisible === 'function' && !form.isVisible()) continue;
      const hit = form.hitTest(x, y);
      if (hit) return { form, ctrl: hit };
      if (entries[i].modal) break;
    }
    return null;
  };

  /** Fire the KEYPRESS handler (event 1) for a touch phase; honest result. */
  const fireKeypress = (ctrl, form, touchType, x, y, moving = false) => {
    const payload = {
      sender: ctrl,
      form,
      eventId: CFL_UI_EVENT.KEYPRESS,
      touchType,
      moving,
      x,
      y,
      regIndex: ctrl?.regIndex ?? null,
    };
    if (typeof ctrl?.fireEvent === 'function') return Boolean(ctrl.fireEvent(CFL_UI_EVENT.KEYPRESS, payload));
    const handler = ctrl?.handlers instanceof Map ? ctrl.handlers.get(CFL_UI_EVENT.KEYPRESS) : null;
    return typeof handler === 'function' ? Boolean(handler(payload)) : false;
  };

  const missResult = () => ({
    hitTested: false, handled: false, formId: null, regIndex: null, touchType: 0, sender: null,
  });

  /** @type {any} */
  const manager = {
    surface: surf,
    clock,
    stack,
    formsById,
    get captured() { return captured; },
    get capturedForm() { return capturedForm; },
    get hover() { return hover; },
    get hoverForm() { return hoverForm; },
    showForm(form, opts = {}) {
      if (!form || typeof form !== 'object') return null;
      const o = /** @type {any} */ (opts && typeof opts === 'object' ? opts : {});
      const fid = normalizeFormId(o.formId ?? form.formId ?? null);
      if (typeof form.show === 'function') form.show(true);
      if (fid !== null && o.allowDuplicate !== true) {
        const removed = removeEntries((f) => normalizeFormId(f.formId) === fid);
        if (removed.length > 0 && capturedForm && removed.includes(capturedForm)) clearCapture();
      }
      const modal = Boolean(o.modal ?? form.modal ?? false);
      const entry = stack.push({
        key: o.key ?? String(fid ?? ''),
        formId: fid,
        modal,
        blocksBack: o.blocksBack ?? modal,
        focusTrap: o.focusTrap ?? modal,
        payload: { form },
      });
      entryForm.set(entry.id, form);
      if (fid !== null) formsById.set(fid, form);
      return form;
    },
    hideForm(formOrId) {
      const form = resolveForm(formOrId);
      if (!form) return false;
      if (typeof form.show === 'function') form.show(false);
      if (isCapturedForm(form)) clearCapture();
      return true;
    },
    closeForm(formOrId) {
      const byId = typeof formOrId === 'number' || typeof formOrId === 'string';
      const id = byId ? normalizeFormId(formOrId) : null;
      const removed = byId
        ? removeEntries((f, entry) => normalizeFormId(entry.formId) === id || normalizeFormId(f.formId) === id)
        : removeEntries((f) => f === formOrId);
      if (removed.length === 0) return false;
      for (const form of new Set(removed)) {
        if (typeof form.show === 'function') form.show(false);
        if (isCapturedForm(form)) clearCapture();
      }
      return true;
    },
    destroyForm(formOrId) {
      const form = resolveForm(formOrId);
      if (!form) return false;
      const wasCaptured = isCapturedForm(form);
      manager.closeForm(form);
      clearFormHandlers(form);
      if (typeof form.show === 'function') form.show(false);
      if (wasCaptured) clearCapture();
      const fid = normalizeFormId(form.formId);
      if (fid !== null && formsById.get(fid) === form) formsById.delete(fid);
      return true;
    },
    topForm() {
      const entry = stack.top();
      return entry ? (entryForm.get(entry.id) ?? null) : null;
    },
    visibleForms() {
      return visibleFormList();
    },
    getForm,
    resize(w, h) {
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return false;
      const changed = surf.width !== Math.trunc(w) || surf.height !== Math.trunc(h);
      surf.width = Math.trunc(w);
      surf.height = Math.trunc(h);
      for (const form of new Set(stackForms())) {
        if (typeof form.resize === 'function') form.resize(surf.width, surf.height);
      }
      return changed;
    },
    tick(spriteLookup) {
      let advanced = false;
      for (const form of new Set(stackForms())) {
        if (typeof form.processTick === 'function' && form.processTick(spriteLookup, true)) advanced = true;
      }
      return advanced;
    },
    emitReq(req) {
      if (typeof onReq === 'function') onReq(req);
      return req;
    },
    dispatchBack(handlers = {}) {
      const topEntry = stack.top();
      const topFormObj = topEntry ? (entryForm.get(topEntry.id) ?? null) : null;
      const result = stack.dispatchBack(handlers);
      if (result.handled && result.action === 'popped') {
        entryForm.delete(topEntry.id);
        const fid = normalizeFormId(result.entry.formId);
        if (fid !== null) {
          const remaining = stackForms().filter((f) => normalizeFormId(f.formId) === fid);
          if (remaining.length > 0) formsById.set(fid, remaining[remaining.length - 1]);
          else formsById.delete(fid);
        }
        if (topFormObj && typeof topFormObj.show === 'function') topFormObj.show(false);
        if (topFormObj && isCapturedForm(topFormObj)) clearCapture();
      }
      return result;
    },
    press(x, y) {
      if (captured) return { hitTested: false, handled: false, reason: 'captured' };
      const hit = hitTestTopDown(x, y);
      if (!hit) {
        hover = null;
        hoverForm = null;
        return missResult();
      }
      captured = hit.ctrl;
      capturedForm = hit.form;
      hover = hit.ctrl;
      hoverForm = hit.form;
      const consumed = fireKeypress(hit.ctrl, hit.form, CFL_UI_TOUCH_TYPE.PRESS, x, y);
      return {
        hitTested: true,
        handled: Boolean(consumed),
        formId: hit.form.formId ?? null,
        regIndex: hit.ctrl.regIndex ?? null,
        touchType: CFL_UI_TOUCH_TYPE.PRESS,
        sender: hit.ctrl,
      };
    },
    move(x, y) {
      if (!captured) return missResult();
      if ((captured.idWord & DRAG_HIDDEN_BITS) !== 0) {
        clearCapture();
        return { hitTested: false, handled: false };
      }
      const sender = captured;
      const form = capturedForm;
      if (beenHitCtrl(sender, x, y)) {
        hover = sender;
        hoverForm = form;
        const consumed = fireKeypress(sender, form, CFL_UI_TOUCH_TYPE.PRESS, x, y, true);
        return {
          hitTested: true,
          handled: Boolean(consumed),
          formId: form?.formId ?? null,
          regIndex: sender.regIndex ?? null,
          touchType: CFL_UI_TOUCH_TYPE.PRESS,
          sender,
        };
      }
      const hoverHit = hitTestTopDown(x, y);
      hover = hoverHit ? hoverHit.ctrl : null;
      hoverForm = hoverHit ? hoverHit.form : null;
      return {
        hitTested: false,
        handled: false,
        formId: form?.formId ?? null,
        regIndex: sender.regIndex ?? null,
        touchType: CFL_UI_TOUCH_TYPE.MOVE_OUT,
        sender,
      };
    },
    release(x, y) {
      if (!captured) return missResult();
      const sender = captured;
      const form = capturedForm;
      const hit = beenHitCtrl(sender, x, y);
      const dragBits = (sender.idWord & DRAG_HIDDEN_BITS) !== 0;
      captured = null;
      capturedForm = null;
      hover = hit && !dragBits ? sender : null;
      hoverForm = hit && !dragBits ? form : null;
      const base = {
        formId: form?.formId ?? null,
        regIndex: sender.regIndex ?? null,
        sender,
      };
      if (hit && dragBits) {
        return { hitTested: true, handled: true, ...base, touchType: CFL_UI_TOUCH_TYPE.RELEASE_IN };
      }
      if (hit) {
        const consumed = fireKeypress(sender, form, CFL_UI_TOUCH_TYPE.RELEASE_IN, x, y);
        return { hitTested: true, handled: Boolean(consumed), ...base, touchType: CFL_UI_TOUCH_TYPE.RELEASE_IN };
      }
      const consumed = fireKeypress(sender, form, CFL_UI_TOUCH_TYPE.RELEASE_OUT, x, y);
      return { hitTested: false, handled: Boolean(consumed), ...base, touchType: CFL_UI_TOUCH_TYPE.RELEASE_OUT };
    },
    cancel() {
      clearCapture();
      return missResult();
    },
  };
  return manager;
}
