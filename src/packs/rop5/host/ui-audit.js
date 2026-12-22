// @ts-check
/** RoP5 inspect-only UI audit snapshot: read-only geometry over live forms.
 *
 * `snapshotRoP5Ui(state)` returns a detached, JSON-safe snapshot of the
 * controls that are actually live: `state.cflUi.visibleForms()` trees
 * (draw flags, effective visibility, inherited clip, single-active-child
 * pages, identity, and numeric asset ids) in `nodes` (`source: 'live'`).
 * Router button rectangles (`router.rowsOf(screen)`) for form/reg pairs the
 * live trees do not cover go to the separate `targets` array
 * (`source: 'router-rows'`), never into `nodes`, so authored-inventory
 * tallies over `nodes` stay clean. Play runtime fields come only from the
 * whitelisted published canvas dataset keys (phase/block/waits/patchMode/
 * frames); raw control/play text is never copied. Unobserved fields are
 * omitted rather than invented.
 *
 * This module never ticks, hit-tests, or mutates the inspected state:
 * no `processTick`, no `hitTest`, no `show`/`setVisible`, no play status.
 * The only calls into the host are the query APIs named above
 * (`visibleForms`, `stackOf`, `rowsOf`, `surfaceOf`, plus the extra/
 * collection effective-form queries) and flag reads (`idWord` bits
 * preferred; pure flag methods only as a fallback).
 * @module host/rop5/ui-audit
 */

import {
  ROP5_ID_HIDDEN,
  ROP5_ID_SELF_HIT,
  ROP5_ID_SINGLE_CHILD,
  ROP5_ID_SKIP_DRAW,
  ROP5_ID_SWALLOW,
  ROP5_ID_TOUCHABLE_MASK,
} from '../ui/forms.js';

const MAX_DEPTH = 64;
const MAX_NODES = 10000;
const MAX_INPUTS = 200;
const MAX_DRAWS = 500;

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} RoP5UiRect
 * @typedef {{ code: string, key: string, formId?: number, regIndex?: number | null }} RoP5UiIssue
 * @typedef {{ key: string, formId: number, screen: string }} RoP5UiStackEntry
 */

/** @param {any} value @returns {boolean} */
function isObj(value) {
  return Boolean(value) && typeof value === 'object';
}

/** @param {any} value @returns {number | null} finite number or null. */
function finiteNum(value) {
  return Number.isFinite(value) ? Number(value) : null;
}

/** @param {any} value @returns {number | null} trunc int (numeric strings ok). */
function intLike(value) {
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value);
  return Number.isFinite(value) ? Math.trunc(value) : null;
}

/** @param {any} value @returns {string | null} short code-like string or null. */
function codeString(value) {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  return /^[A-Za-z0-9_-]{1,32}$/.test(s) ? s : null;
}

/**
 * Finite `{x,y,w,h}` from a rect object, a 4-tuple, or an object carrying
 * x/y/w/h itself. Returns null when any component is missing/non-finite
 * (unobserved geometry is null, never a guessed zero rect here).
 * @param {any} value @returns {RoP5UiRect | null}
 */
function rectOf(value) {
  if (Array.isArray(value)) {
    if (value.length < 4) return null;
    const [x, y, w, h] = value;
    if (![x, y, w, h].every((n) => Number.isFinite(n))) return null;
    return { x, y, w, h };
  }
  if (!isObj(value)) return null;
  const { x, y, w, h } = value;
  if (![x, y, w, h].every((n) => Number.isFinite(n))) return null;
  return { x, y, w, h };
}

/**
 * Explicit clip carried by a control/row: `.clip` as a rect or tuple.
 * @param {any} value @returns {RoP5UiRect | null}
 */
function explicitClipOf(value) {
  if (!isObj(value) && !Array.isArray(value)) return null;
  const direct = rectOf(value);
  if (direct) return direct;
  if (isObj(value)) return rectOf(value.clip);
  return null;
}

/** @param {RoP5UiRect} a @param {RoP5UiRect} b @returns {RoP5UiRect} */
function intersectRect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
}

/** @param {any} value @returns {{ width: number, height: number } | null} */
function surfaceCandidate(value) {
  if (!isObj(value)) return null;
  const width = intLike(value.width ?? value.w);
  const height = intLike(value.height ?? value.h);
  if (width === null && height === null) return null;
  return {
    width: width !== null && width > 0 ? width : 960,
    height: height !== null && height > 0 ? height : 640,
  };
}

/** @param {any} fn @param {any[]} args @returns {any} fn result or null on throw. */
function callSafe(fn, args) {
  try {
    return fn(...args);
  } catch {
    return null; // expected: a foreign query stub may refuse; treat as unobserved
  }
}

/**
 * Flag read preferring the raw `idWord` bits (no method call on live
 * controls); falls back to the pure flag method / boolean prop of plain
 * duck-typed controls when no integer idWord is present.
 * @param {any} src @param {number} bit @param {string} method @param {string} prop
 * @param {boolean} fallback
 * @returns {boolean}
 */
function flagOf(src, bit, method, prop, fallback) {
  if (!isObj(src)) return fallback;
  if (Number.isFinite(src.idWord)) return (Math.trunc(src.idWord) & bit) !== 0;
  if (typeof src[method] === 'function') {
    const out = callSafe(src[method].bind(src), []);
    if (typeof out === 'boolean') return out;
  }
  return typeof src[prop] === 'boolean' ? src[prop] : fallback;
}

/** @param {any} ctrl @returns {boolean} */
function isHiddenFlag(ctrl) {
  return flagOf(ctrl, ROP5_ID_HIDDEN, 'isHidden', 'hidden', false);
}

/** @param {any} ctrl @returns {boolean} */
function isSkipDrawFlag(ctrl) {
  return flagOf(ctrl, ROP5_ID_SKIP_DRAW, 'isSkipDraw', 'skipDraw', false);
}

/** @param {any} ctrl @returns {boolean} */
function swallowsFlag(ctrl) {
  return flagOf(ctrl, ROP5_ID_SWALLOW, 'swallowsTouch', 'swallowsTouch', false);
}

/** @param {any} ctrl @returns {boolean} */
function singleChildFlag(ctrl) {
  return flagOf(ctrl, ROP5_ID_SINGLE_CHILD, 'isSingleActiveChild', 'singleChild', false);
}

/** Touchable raw flag: `(idWord & mask) === SELF_HIT`, engine parity. */
function touchableFlag(ctrl) {
  if (!isObj(ctrl)) return false;
  if (Number.isFinite(ctrl.idWord)) {
    return (Math.trunc(ctrl.idWord) & ROP5_ID_TOUCHABLE_MASK) === ROP5_ID_SELF_HIT;
  }
  if (typeof ctrl.isTouchable === 'function') {
    const out = callSafe(ctrl.isTouchable.bind(ctrl), []);
    if (typeof out === 'boolean') return out;
  }
  return ctrl.touchable === true;
}

/** @param {any} form @returns {boolean} */
function formVisibleFlag(form) {
  if (!isObj(form)) return false;
  if (Number.isFinite(form.idWord)) return (Math.trunc(form.idWord) & ROP5_ID_HIDDEN) === 0;
  if (typeof form.isVisible === 'function') {
    const out = callSafe(form.isVisible.bind(form), []);
    if (typeof out === 'boolean') return out;
  }
  return typeof form.visible === 'boolean' ? form.visible : true;
}

/** @param {any} ctrl @param {number} kind @returns {string} */
function nameOf(ctrl, kind) {
  if (isObj(ctrl)) {
    if (typeof ctrl.kindName === 'string' && ctrl.kindName.trim() !== '') return ctrl.kindName;
    if (typeof ctrl.panel === 'string' && ctrl.panel.trim() !== '') return ctrl.panel;
    if (typeof ctrl.name === 'string' && ctrl.name.trim() !== '') return ctrl.name;
  }
  return kind >= 0 ? `Kind${kind}` : 'Unknown';
}

/**
 * Clip diagnostic for one rect against its effective clip: outside when
 * there is no overlap, partially-clipped when only part fits.
 * @param {any[]} issues
 * @param {{ key: string, formId: number, regIndex: number | null }} base
 * @param {RoP5UiRect} rect
 * @param {RoP5UiRect} clip
 * @returns {void}
 */
function clipGeometryIssue(issues, base, rect, clip) {
  const insideClip = rect.x >= clip.x && rect.y >= clip.y && rect.x + rect.w <= clip.x + clip.w && rect.y + rect.h <= clip.y + clip.h;
  if (insideClip) return;
  const ix = Math.max(rect.x, clip.x);
  const iy = Math.max(rect.y, clip.y);
  const iw = Math.min(rect.x + rect.w, clip.x + clip.w) - ix;
  const ih = Math.min(rect.y + rect.h, clip.y + clip.h) - iy;
  if (iw <= 0 || ih <= 0) {
    issues.push({ code: 'outside-clip', ...base, rect: { ...rect }, clip: { ...clip } });
  } else {
    issues.push({ code: 'partially-clipped', ...base, rect: { ...rect }, clip: { ...clip } });
  }
}

/**
 * Conservative geometry diagnostics for one emitted node. Only actionable
 * geometry is flagged: touching zero-size rects, rects leaving the surface
 * or an explicit clip chain, and invalid sizes. Non-touchable spacers and
 * ordinary overlaps (backdrop overlays are legitimate engine patterns) are
 * deliberately not flagged.
 * @param {any[]} issues
 * @param {{ key: string, formId: number, regIndex: number | null, rect: RoP5UiRect | null,
 *   missingRect: boolean, surface: RoP5UiRect, effectiveClip: RoP5UiRect,
 *   hasExplicitClip: boolean, visible: boolean, touchable: boolean }} info
 * @returns {void}
 */
function geometryIssues(issues, info) {
  const base = { key: info.key, formId: info.formId, regIndex: info.regIndex };
  if (info.missingRect || !info.rect) {
    issues.push({ code: 'missing-rect', ...base });
    return;
  }
  const r = info.rect;
  if (r.w < 0 || r.h < 0) {
    issues.push({ code: 'invalid-rect', ...base, rect: { ...r } });
    return;
  }
  if (!info.visible && !info.touchable) return;
  if (info.touchable && (r.w === 0 || r.h === 0)) {
    issues.push({ code: 'zero-size', ...base, rect: { ...r } });
    return;
  }
  if (r.w === 0 || r.h === 0) return;
  const s = info.surface;
  const fullyOut = r.x + r.w <= s.x || r.y + r.h <= s.y || r.x >= s.x + s.w || r.y >= s.y + s.h;
  const partiallyOut = r.x < s.x || r.y < s.y || r.x + r.w > s.x + s.w || r.y + r.h > s.y + s.h;
  if (fullyOut) issues.push({ code: 'off-surface', ...base, rect: { ...r } });
  else if (partiallyOut) issues.push({ code: 'partially-off-surface', ...base, rect: { ...r } });
  if (!info.hasExplicitClip) return;
  clipGeometryIssue(issues, base, r, info.effectiveClip);
}

/**
 * Numeric asset ids actually present on a live control. Omitted (not
 * zero-filled) when unobserved; raw text/label fields are never copied.
 * @param {any} ctrl @param {any} node @returns {void}
 */
function attachAssetInfo(ctrl, node) {
  if (!isObj(ctrl)) return;
  const fields = ['spriteSetId', 'spriteIndex', 'imageSetId', 'imageIndex', 'baseImg', 'buttonMode'];
  for (const field of fields) {
    const v = intLike(ctrl[field]);
    if (v !== null) node[field] = v;
  }
  const cutIdx = isObj(ctrl.anim) ? intLike(ctrl.anim.cutIdx) : null;
  if (cutIdx !== null) node.animCut = cutIdx;
}

/**
 * Actual Extra page form id for a stack entry: the nominal id (48) is the
 * hub, while `formStackOf()` frames carry the mounted page in
 * `payload.frame.vmView.formId` (same-index entry first, then the topmost
 * extra frame, mirroring the visual-parity probe).
 * @param {any} router @param {number} index @returns {number | null}
 */
function extraFormIdOf(router, index) {
  if (!isObj(router) || typeof router.formStackOf !== 'function') return null;
  const entries = callSafe(router.formStackOf.bind(router), [])?.entries;
  if (!Array.isArray(entries)) return null;
  const atFrame = entries[index]?.payload?.frame;
  const atIndex = intLike(atFrame?.vmView?.formId);
  if (atIndex !== null && (atFrame?.screen === 'extra' || atFrame?.screen == null)) return atIndex;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const frame = entries[i]?.payload?.frame;
    if (frame?.screen !== 'extra') continue;
    const formId = intLike(frame.vmView?.formId);
    if (formId !== null) return formId;
  }
  return null;
}

/**
 * Actual Collection sub-form id from `collectionViewOf()` (55/56/57);
 * the caller preserves the detail reader (15) instead of applying it.
 * @param {any} router @returns {number | null}
 */
function collectionFormIdOf(router) {
  if (!isObj(router) || typeof router.collectionViewOf !== 'function') return null;
  return intLike(callSafe(router.collectionViewOf.bind(router), [])?.formId);
}

/**
 * Router button rectangles for one screen, via `rowsOf(screen)` only.
 * @param {any} router @param {string} screen @returns {any[] | null}
 */
function routerRowsOf(router, screen) {
  if (!isObj(router) || typeof router.rowsOf !== 'function') return null;
  const rows = callSafe(router.rowsOf.bind(router), [screen]);
  return Array.isArray(rows) ? rows : null;
}

/**
 * Sanitized pointer history from an observed state array, if present.
 * Only finite coords and short code-like phase/type strings survive.
 * @param {any} state @returns {any[]}
 */
function sanitizedInputs(state) {
  const source = [state.inputs, state.inputHistory, state.pointerHistory, state.auditInputs]
    .find((v) => Array.isArray(v));
  if (!Array.isArray(source)) return [];
  const out = [];
  for (const entry of source.slice(-MAX_INPUTS)) {
    if (!isObj(entry)) continue;
    const x = finiteNum(entry.x);
    const y = finiteNum(entry.y);
    if (x === null || y === null) continue;
    const item = { x, y };
    const type = codeString(entry.type ?? entry.phase ?? entry.kind);
    if (type) item.type = type;
    const t = finiteNum(entry.t ?? entry.time);
    if (t !== null) item.t = t;
    out.push(item);
  }
  return out;
}

/**
 * Sanitized draw-trace geometry from an observed state array, if present.
 * @param {any} state @returns {any[] | null} null when no source observed.
 */
function sanitizedDraws(state) {
  const source = [state.draws, state.drawHistory].find((v) => Array.isArray(v));
  if (!Array.isArray(source)) return null;
  const out = [];
  for (const entry of source.slice(-MAX_DRAWS)) {
    if (!isObj(entry)) continue;
    const rect = rectOf(entry) ?? rectOf(entry.box) ?? rectOf(entry.rect);
    if (!rect) continue;
    /** @type {{x:number,y:number,w:number,h:number,kind?:string,formId?:number}} */
    const item = { ...rect };
    const kind = codeString(entry.kind);
    if (kind) item.kind = kind;
    const formId = intLike(entry.formId);
    if (formId !== null) item.formId = formId;
    out.push(item);
  }
  return out;
}

/** @param {any} value @returns {any} detached JSON-safe clone. */
function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Live forms from `cflUi.visibleForms()` only; anything else is unobserved.
 * @param {any} cflUi @returns {any[]}
 */
function liveFormsOf(cflUi) {
  if (!cflUi || typeof cflUi.visibleForms !== 'function') return [];
  const out = callSafe(cflUi.visibleForms.bind(cflUi), []);
  return Array.isArray(out) ? out.filter((f) => isObj(f)) : [];
}

/**
 * Surface resolution: designSurface wins (design coordinates), then the
 * manager surface, router surface, first live form's surface, else 960x640.
 * @param {any} s @param {any} cflUi @param {any} router @param {any[]} liveForms
 * @returns {{ surface: { width: number, height: number }, surfaceSource: string, surfaceRect: RoP5UiRect }}
 */
function resolveSurface(s, cflUi, router, liveForms) {
  let surface = null;
  let surfaceSource = 'default-960x640';
  const surfaceHints = [
    ['designSurface', s.designSurface],
    ['cflUi.surface', cflUi?.surface],
  ];
  for (const [label, hint] of surfaceHints) {
    surface = surfaceCandidate(hint);
    if (surface) { surfaceSource = label; break; }
  }
  if (!surface && router && typeof router.surfaceOf === 'function') {
    surface = surfaceCandidate(callSafe(router.surfaceOf.bind(router), []));
    if (surface) surfaceSource = 'router.surfaceOf';
  }
  if (!surface && liveForms.length > 0) {
    surface = surfaceCandidate(liveForms[0].surface);
    if (surface) surfaceSource = 'form.surface';
  }
  if (!surface) surface = { width: 960, height: 640 };
  return {
    surface,
    surfaceSource,
    surfaceRect: { x: 0, y: 0, w: surface.width, h: surface.height },
  };
}

/**
 * Router stack (bottom to top) with effective form ids: Extra pages
 * resolve through the form-stack frame, Collection through its view
 * (detail form 15 preserved).
 * @param {any} router @returns {any[]}
 */
function mappedRouterStack(router) {
  if (!router || typeof router.stackOf !== 'function') return [];
  const out = callSafe(router.stackOf.bind(router), []);
  if (!Array.isArray(out)) return [];
  return out.filter((e) => isObj(e)).map((e, index) => {
    const nominalFormId = intLike(e.formId) ?? 0;
    const entryScreen = typeof e.screen === 'string' ? e.screen : '';
    let formId = nominalFormId;
    if (entryScreen === 'extra') formId = extraFormIdOf(router, index) ?? nominalFormId;
    else if (entryScreen === 'collection' && nominalFormId !== 15) {
      formId = collectionFormIdOf(router) ?? nominalFormId;
    }
    return { formId, screen: entryScreen, nominalFormId };
  });
}

/**
 * Title-lane fallback stack: an empty router stack (forms 53/54 live
 * outside the router) is filled from the live forms. With no router
 * frame, form 44 is the intro screen and form 1 is the HUD.
 * @param {any} dataset @param {any[]} liveForms @returns {any[]}
 */
function fallbackStack(dataset, liveForms) {
  const rop5State = codeString(dataset?.rop5State);
  return liveForms.map((form) => {
    const formId = intLike(form.formId) ?? 0;
    const isTitleForm = formId === 53 || formId === 54;
    let entryScreen = '';
    if (isTitleForm && (rop5State === 'title' || rop5State === null)) entryScreen = 'title';
    else if (formId === 44) entryScreen = 'intro';
    else if (formId === 1) entryScreen = 'hud';
    return { formId, screen: entryScreen, nominalFormId: formId };
  });
}

/**
 * Screen of the actual form: effective id, nominal id, and the mounted
 * family forms (Extra 48..52, Collection 12/15/55..58) all track it.
 * @param {any[]} stack @returns {Map<number, string>}
 */
function screenByFormIdOf(stack) {
  /** @type {Map<number, string>} */
  const screenByFormId = new Map();
  for (const entry of stack) {
    if (!entry.screen) continue;
    screenByFormId.set(entry.formId, entry.screen);
    if (entry.nominalFormId !== entry.formId) screenByFormId.set(entry.nominalFormId, entry.screen);
    const family = entry.screen === 'extra' ? [48, 49, 50, 51, 52]
      : entry.screen === 'collection' ? [12, 15, 55, 56, 57, 58]
        : [];
    for (const id of family) screenByFormId.set(id, entry.screen);
  }
  return screenByFormId;
}

/**
 * Full router stack plus top screen and per-form screen lookup.
 * @param {any} router @param {any} dataset @param {any[]} liveForms
 * @returns {{ stack: any[], screen: string, screenByFormId: Map<number, string> }}
 */
function resolveStack(router, dataset, liveForms) {
  let stack = mappedRouterStack(router);
  if (stack.length === 0 && liveForms.length > 0) stack = fallbackStack(dataset, liveForms);
  return {
    stack,
    screen: stack.length > 0 ? stack[stack.length - 1].screen : '',
    screenByFormId: screenByFormIdOf(stack),
  };
}

/**
 * Shared mutable walk state threaded through the live-tree walk and the
 * router-target pass (node/issue accumulation, z counter, truncation).
 * @typedef {{ nodes: any[], issues: any[], liveRegKeys: Set<string>,
 *   surfaceRect: RoP5UiRect, screenByFormId: Map<number, string>,
 *   z: number, truncated: boolean }} RoP5WalkState
 */

/**
 * Walk entry guards (cycle, depth, node cap). Returns true when the walk
 * must stop at `ctrl`; issues are recorded on `state` exactly as before.
 * @param {RoP5WalkState} state @param {any} ctrl @param {any} ctx @returns {boolean}
 */
function shouldStopWalk(state, ctrl, ctx) {
  if (!isObj(ctrl)) return true;
  if (ctx.pathSet.has(ctrl)) {
    state.issues.push({ code: 'cycle', key: ctx.parentKey ?? `f${ctx.formId}`, formId: ctx.formId, regIndex: intLike(ctrl.regIndex) });
    return true;
  }
  if (ctx.depth > MAX_DEPTH) {
    state.issues.push({ code: 'too-deep', key: ctx.parentKey ?? `f${ctx.formId}`, formId: ctx.formId, regIndex: intLike(ctrl.regIndex) });
    return true;
  }
  if (state.nodes.length >= MAX_NODES) {
    if (!state.truncated) {
      state.truncated = true;
      state.issues.push({ code: 'truncated', key: 'snapshot', formId: ctx.formId });
    }
    return true;
  }
  return false;
}

/**
 * Explicit clip chain for a live control: own clip intersected with the
 * ancestor chain (or the surface), or null when no explicit clip exists.
 * @param {RoP5WalkState} state @param {any} ctrl @param {any} ctx
 * @returns {{ clipChain: RoP5UiRect | null, effectiveClip: RoP5UiRect }}
 */
function liveClipOf(state, ctrl, ctx) {
  const ownClip = explicitClipOf(ctrl.clip);
  const clipChain = ownClip
    ? (ctx.clipChain ? intersectRect(ctx.clipChain, ownClip) : intersectRect(state.surfaceRect, ownClip))
    : ctx.clipChain;
  return {
    clipChain,
    effectiveClip: clipChain ? { ...clipChain } : { ...state.surfaceRect },
  };
}

/**
 * Flag/visibility resolution for one live control. `visible` is effective
 * drawn visibility; `touchable` is the raw flag gated by the form/hidden/
 * swallow chains (draw and hit paths diverge, exactly like the engine).
 * @param {any} ctrl @param {any} ctx
 * @returns {{ hidden: boolean, skipDraw: boolean, swallow: boolean,
 *   single: boolean, visible: boolean, touchable: boolean }}
 */
function visibilityOf(ctrl, ctx) {
  const hidden = isHiddenFlag(ctrl);
  const skipDraw = isSkipDrawFlag(ctrl);
  const swallow = swallowsFlag(ctrl);
  const single = singleChildFlag(ctrl);
  return {
    hidden,
    skipDraw,
    swallow,
    single,
    visible: ctx.formVisible && !ctx.drawBlocked && !hidden && !skipDraw,
    touchable: touchableFlag(ctrl) && ctx.formVisible && !ctx.touchBlocked && !hidden && !swallow,
  };
}

/**
 * Register `regIndex` for this form instance; returns true when it was
 * already seen in the instance (duplicate-reg issue recorded).
 * @param {RoP5WalkState} state @param {any} ctx @param {number | null} regIndex
 * @returns {boolean}
 */
function registerRegOf(state, ctx, regIndex) {
  if (regIndex === null) return false;
  const duplicateReg = ctx.seenRegs.has(regIndex);
  if (duplicateReg) {
    state.issues.push({ code: 'duplicate-reg', key: ctx.keyPrefix, formId: ctx.formId, regIndex });
  }
  ctx.seenRegs.add(regIndex);
  state.liveRegKeys.add(`${ctx.formId}:${regIndex}`);
  return duplicateReg;
}

/**
 * Node key: registration identity when first seen in the instance, else
 * the structural path (keeps repeated regs unique within one form).
 * @param {any} ctx @param {number | null} regIndex @param {boolean} duplicateReg
 * @returns {string}
 */
function liveKeyOf(ctx, regIndex, duplicateReg) {
  const suffix = regIndex !== null && !duplicateReg ? `r${regIndex}` : `p${ctx.path}`;
  return `${ctx.keyPrefix}/${suffix}`;
}

/**
 * Options for `childWalkContext`.
 * @typedef {{ clipChain: RoP5UiRect | null, childDrawBlocked: boolean,
 *   childTouchBlocked: boolean, single: boolean, index: number,
 *   parentKey: string, activeChildIndex: number }} RoP5ChildWalkOptions
 */

/**
 * Context for a child control of the current control under
 * single-active-child paging.
 * @param {any} ctx @param {RoP5ChildWalkOptions} options @returns {any}
 */
function childWalkContext(ctx, options) {
  const { clipChain, childDrawBlocked, childTouchBlocked, single, index, parentKey, activeChildIndex } = options;
  return {
    formId: ctx.formId,
    keyPrefix: ctx.keyPrefix,
    seenRegs: ctx.seenRegs,
    formVisible: ctx.formVisible,
    drawBlocked: childDrawBlocked || (single && index !== activeChildIndex),
    touchBlocked: childTouchBlocked,
    clipChain,
    parentKey,
    path: `${ctx.path}.${index}`,
    depth: ctx.depth + 1,
    childIndex: index,
    parentSingle: single,
    parentActiveIndex: activeChildIndex,
    pathSet: ctx.pathSet,
  };
}

/**
 * Recursive live-tree walk. `blocked` (draw) and `touchBlocked` are kept
 * separate: skip-draw/single-child affect drawing, hidden/swallow affect
 * touching, exactly like the draw and hit-test paths diverge.
 * @param {RoP5WalkState} state @param {any} form @param {any} ctrl @param {any} ctx
 * @returns {void}
 */
function walkLiveCtrl(state, form, ctrl, ctx) {
  if (shouldStopWalk(state, ctrl, ctx)) return;
  const rect = rectOf(ctrl.rect) ?? rectOf(ctrl);
  const { clipChain, effectiveClip } = liveClipOf(state, ctrl, ctx);
  const { hidden, skipDraw, swallow, single, visible, touchable } = visibilityOf(ctrl, ctx);
  const regIndex = intLike(ctrl.regIndex);
  const duplicateReg = registerRegOf(state, ctx, regIndex);
  const kind = intLike(ctrl.kind) ?? -1;
  const key = liveKeyOf(ctx, regIndex, duplicateReg);
  /** @type {any} */
  const node = {
    key,
    formId: ctx.formId,
    regIndex,
    kind,
    name: nameOf(ctrl, kind),
    rect: rect ? { ...rect } : { x: 0, y: 0, w: 0, h: 0 },
    clip: clipChain ? { ...clipChain } : null,
    effectiveClip,
    visible,
    touchable,
    source: 'live',
    z: state.z,
    screen: state.screenByFormId.get(ctx.formId) ?? '',
    depth: ctx.depth,
    parentKey: ctx.parentKey,
    path: ctx.path,
    childIndex: ctx.childIndex,
    hidden,
    skipDraw,
    swallowsTouch: swallow,
    singleChild: single,
    activeChild: ctx.parentSingle ? ctx.childIndex === ctx.parentActiveIndex : true,
  };
  state.z += 1;
  if (Number.isFinite(ctrl.idWord)) node.idWord = Math.trunc(ctrl.idWord) >>> 0;
  if (Number.isFinite(ctrl.alpha)) node.alpha = ctrl.alpha;
  const children = Array.isArray(ctrl.children) ? ctrl.children : [];
  const activeChildIndex = intLike(ctrl.activeChildIndex) ?? 0;
  if (children.length > 0) {
    node.activeChildIndex = activeChildIndex;
    node.childCount = children.length;
  }
  attachAssetInfo(ctrl, node);
  state.nodes.push(node);
  geometryIssues(state.issues, {
    key, formId: ctx.formId, regIndex, rect, missingRect: rect === null,
    surface: state.surfaceRect, effectiveClip, hasExplicitClip: clipChain !== null,
    visible, touchable,
  });
  ctx.pathSet.add(ctrl);
  try {
    const childDrawBlocked = ctx.drawBlocked || hidden || skipDraw;
    const childTouchBlocked = ctx.touchBlocked || hidden || swallow;
    children.forEach((child, i) => {
      walkLiveCtrl(state, form, child, childWalkContext(ctx, {
        clipChain,
        childDrawBlocked,
        childTouchBlocked,
        single,
        index: i,
        parentKey: key,
        activeChildIndex,
      }));
    });
  } finally {
    ctx.pathSet.delete(ctrl);
  }
}

/**
 * Walk every live form tree in draw order (later forms on top).
 * @param {RoP5WalkState} state @param {any[]} liveForms @returns {void}
 */
function walkLiveForms(state, liveForms) {
  const instanceCount = new Map();
  for (const form of liveForms) {
    const formId = intLike(form.formId) ?? 0;
    const instance = instanceCount.get(formId) ?? 0;
    instanceCount.set(formId, instance + 1);
    let roots = [];
    if (Array.isArray(form.roots) && form.roots.length > 0) roots = form.roots;
    else if (Array.isArray(form.children)) roots = form.children;
    else if (Array.isArray(form.regOrder)) roots = form.regOrder;
    const baseCtx = {
      formId,
      keyPrefix: `f${formId}#${instance}`,
      seenRegs: new Set(),
      formVisible: formVisibleFlag(form),
      drawBlocked: false,
      touchBlocked: false,
      clipChain: null,
      parentKey: null,
      parentSingle: false,
      parentActiveIndex: 0,
      pathSet: new Set(),
    };
    roots.forEach((root, i) => {
      walkLiveCtrl(state, form, root, { ...baseCtx, path: `${i}`, depth: 0, childIndex: i });
    });
  }
}

/**
 * One router-row target (kept out of `nodes`). Consumes one z slot.
 * @param {RoP5WalkState} state @param {any} entry @param {any} row
 * @param {number} rowIndex @param {number | null} reg @returns {any}
 */
function routerTargetOf(state, entry, row, rowIndex, reg) {
  const rect = rectOf(row.rect) ?? rectOf(row.hitRect) ?? rectOf(row);
  const ownClip = explicitClipOf(row.clip);
  const clipChain = ownClip ? intersectRect(state.surfaceRect, ownClip) : null;
  const kind = intLike(row.kind) ?? -1;
  /** @type {any} */
  const target = {
    key: `f${entry.formId}/router:${reg !== null ? `r${reg}` : `p${rowIndex}`}`,
    formId: entry.formId,
    regIndex: reg,
    kind,
    name: nameOf(row, kind),
    rect: rect ? { ...rect } : { x: 0, y: 0, w: 0, h: 0 },
    clip: clipChain ? { ...clipChain } : null,
    effectiveClip: clipChain ? { ...clipChain } : { ...state.surfaceRect },
    visible: row.visible !== false,
    touchable: !(row.clickable === false || row.disabled === true || row.nodeKind === 0),
    source: 'router-rows',
    z: state.z,
    screen: entry.screen,
    depth: 0,
    parentKey: null,
  };
  state.z += 1;
  const hitRect = rectOf(row.hitRect);
  if (hitRect) target.hitRect = { ...hitRect };
  return target;
}

/**
 * Router targets: button rectangles for form/reg pairs no live tree
 * covered. Kept out of `nodes` (and out of geometry issues) so
 * authored-inventory tallies over live controls stay clean.
 * @param {RoP5WalkState} state @param {any} router @param {any[]} stack
 * @returns {any[]}
 */
function collectRouterTargets(state, router, stack) {
  /** @type {any[]} */
  const targets = [];
  const routerSeen = new Set();
  for (const entry of stack) {
    if (!entry.screen || !router) continue;
    const rows = routerRowsOf(router, entry.screen);
    if (!rows) continue;
    for (const [rowIndex, row] of rows.entries()) {
      if (!isObj(row)) continue;
      const reg = intLike(row.reg ?? row.regIndex);
      const dedupKey = reg !== null ? `${entry.formId}:${reg}` : null;
      if (dedupKey && (state.liveRegKeys.has(dedupKey) || routerSeen.has(dedupKey))) continue;
      if (dedupKey) routerSeen.add(dedupKey);
      if (state.nodes.length + targets.length >= MAX_NODES) {
        if (!state.truncated) {
          state.truncated = true;
          state.issues.push({ code: 'truncated', key: 'snapshot', formId: entry.formId });
        }
        break;
      }
      targets.push(routerTargetOf(state, entry, row, rowIndex, reg));
    }
  }
  return targets;
}

/**
 * Whitelisted `rop5PlayWaits` dataset value as short code strings.
 * @param {any} value @returns {string[] | null} null when not a string.
 */
function parsedWaitsOf(value) {
  if (typeof value !== 'string') return null;
  /** @type {string[]} */
  const waits = [];
  for (const part of value.split(',')) {
    const wait = codeString(part);
    if (wait) waits.push(wait);
  }
  return waits;
}

/**
 * Options for `runtimeSnapshotOf`.
 * @typedef {{ s: any, cflUi: any, router: any, dataset: any,
 *   liveForms: any[], stack: any[], surfaceSource: string }} RoP5RuntimeOptions
 */

/**
 * Safe runtime status only: presence flags, counts, and the whitelisted
 * published canvas dataset fields. Play text, saves, and save slots are
 * never read, and no play status/query is invoked.
 * @param {RoP5RuntimeOptions} options @returns {any}
 */
function runtimeSnapshotOf(options) {
  const { s, cflUi, router, dataset, liveForms, stack, surfaceSource } = options;
  /** @type {any} */
  const runtime = {
    hasCflUi: Boolean(cflUi),
    hasRouter: Boolean(router),
    liveForms: liveForms.length,
    routerDepth: stack.length,
    surfaceSource,
  };
  if (typeof s.disposed === 'boolean') runtime.disposed = s.disposed;
  if (typeof s.hidden === 'boolean') runtime.hidden = s.hidden;
  if (dataset) {
    const phase = codeString(dataset.rop5PlayPhase);
    if (phase) runtime.phase = phase;
    const block = intLike(dataset.rop5PlayBlock) ?? codeString(dataset.rop5PlayBlock);
    if (block !== null) runtime.block = block;
    const waits = parsedWaitsOf(dataset.rop5PlayWaits);
    if (waits !== null) runtime.waits = waits;
    const patchMode = codeString(dataset.rop5PatchMode);
    if (patchMode) runtime.patchMode = patchMode;
    const frames = intLike(dataset.rop5PlayFrames);
    if (frames !== null) runtime.frames = frames;
  }
  return runtime;
}

/**
 * Read-only snapshot of the live Pack-5 UI tree.
 *
 * Node `clip` is the explicit clip chain (surface ∩ ancestor/own explicit
 * clips) or null when no explicit clip exists in the chain; `effectiveClip`
 * always carries the concrete surface-intersected clip used by picking.
 * `visible` is effective drawn visibility (form + ancestors, hidden and
 * skip-draw flags, single-active-child paging); `touchable` is the raw
 * touchable flag gated by form/hidden/swallow chains. `z` increases in
 * draw order (later forms and later siblings on top).
 * @param {any} state session state (or a duck-typed equivalent); null-safe.
 * Router rows go to `targets` (never `nodes`); each target carries its
 * `hitRect` when the router publishes one distinct from `rect`.
 * @returns {any} detached JSON `{ version: 1, surface, screen, stack,
 *   runtime, nodes, targets, issues, inputs, draws? }`.
 */
export function snapshotRoP5Ui(state) {
  const s = isObj(state) ? state : {};
  const cflUi = isObj(s.cflUi) ? s.cflUi : null;
  const router = isObj(s.router) ? s.router : null;
  const dataset = isObj(s.canvas?.dataset) ? s.canvas.dataset : null;
  const liveForms = liveFormsOf(cflUi);
  const { surface, surfaceSource, surfaceRect } = resolveSurface(s, cflUi, router, liveForms);
  const { stack, screen, screenByFormId } = resolveStack(router, dataset, liveForms);
  /** @type {RoP5WalkState} */
  const walkState = {
    nodes: [],
    issues: [],
    liveRegKeys: new Set(),
    surfaceRect,
    screenByFormId,
    z: 0,
    truncated: false,
  };
  walkLiveForms(walkState, liveForms);
  const targets = collectRouterTargets(walkState, router, stack);
  const runtime = runtimeSnapshotOf({ s, cflUi, router, dataset, liveForms, stack, surfaceSource });
  const draws = sanitizedDraws(s);
  return {
    version: 1,
    surface: { ...surface },
    screen,
    stack: stack.map((e) => ({ formId: e.formId, screen: e.screen })),
    runtime,
    nodes: walkState.nodes,
    targets,
    issues: walkState.issues,
    inputs: sanitizedInputs(s),
    ...(draws !== null ? { draws } : {}),
  };
}

/**
 * Half-open point-in-rect test (`[x, x+w) x [y, y+h)`), design coordinates.
 * @param {RoP5UiRect} rect @param {number} x @param {number} y @returns {boolean}
 */
function pointInRect(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

/**
 * Topmost visible, touchable node whose rect (and effective clip) contains
 * the design-space point (`[rect.x, rect.x+w) x [rect.y, rect.y+h)`).
 * Router `targets` are evaluated alongside live nodes by the same z order,
 * using `hitRect` when present (and only when the target is visible with
 * valid geometry). Geometry only: no host probes, no mutation; returns a
 * detached copy.
 * @param {any} snapshot a snapshot previously returned by `snapshotRoP5Ui`.
 * @param {number} x design x.
 * @param {number} y design y.
 * @returns {any | null} the picked node/target (detached), or null on a miss.
 */
export function pickRoP5Ui(snapshot, x, y) {
  if (!isObj(snapshot)) return null;
  const nodeList = Array.isArray(snapshot.nodes) ? snapshot.nodes : [];
  const targetList = Array.isArray(snapshot.targets) ? snapshot.targets : [];
  if (nodeList.length === 0 && targetList.length === 0) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const surfRect = (() => {
    const r = rectOf(snapshot.surface);
    if (r) return r;
    const s = surfaceCandidate(snapshot.surface);
    return s ? { x: 0, y: 0, w: s.width, h: s.height } : null;
  })();
  let best = null;
  let bestZ = -Infinity;
  let bestIndex = -1;
  /**
   * @param {any} item @param {number} index @param {boolean} isTarget
   * @returns {void}
   */
  const consider = (item, index, isTarget) => {
    if (!isObj(item)) return;
    // Generated targets always carry both flags; a bare handmade target
    // defaults to visible/touchable unless explicitly false.
    const visible = isTarget ? item.visible !== false : item.visible === true;
    const touchable = isTarget ? item.touchable !== false : item.touchable === true;
    if (!visible || !touchable) return;
    const rect = isTarget ? (rectOf(item.hitRect) ?? rectOf(item.rect)) : rectOf(item.rect);
    if (!rect || !(rect.w > 0) || !(rect.h > 0)) return;
    if (!pointInRect(rect, x, y)) return;
    const clip = rectOf(item.effectiveClip) ?? rectOf(item.clip) ?? surfRect;
    if (clip && !pointInRect(clip, x, y)) return;
    const z = Number.isFinite(item.z) ? item.z : index;
    if (best === null || z > bestZ || (z === bestZ && index > bestIndex)) {
      best = item;
      bestZ = z;
      bestIndex = index;
    }
  };
  nodeList.forEach((node, index) => consider(node, index, false));
  targetList.forEach((target, index) => consider(target, nodeList.length + index, true));
  return best ? cloneJson(best) : null;
}
