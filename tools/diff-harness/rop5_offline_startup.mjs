// @ts-check
/** RoP5 offline startup-preview initializer (review-only; no wiring/timers/network).
 *
 * Provenance: coordinator-verified native ShowForm vs base Construct over
 * 46 ticks; no traces are read or replayed here. Mutates only the retained
 * form passed in. Text painting for forms 24/68 uses the shared
 * `paintRop5TextBlock` glyph-advance path with active FreeType metrics
 * rather than browser text measurement.
 * @module tools/diff-harness/rop5_offline_startup
 */

import { CFL_UI_EVENT } from '../../src/packs/rop5/ui/cfl-ui/control.js';
import { getRoP5Text } from '../../src/packs/rop5/core/tables.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  resolveRop5MetricsSlot,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../src/packs/rop5/render/typography.js';

/** Forms whose native setup changes nothing during the startup window. */
const NO_SETUP_FORMS = new Set([60, 63, 64, 66, 67, 69, 71]);

/** Controls hidden on open, by form id. */
const HIDE_ON_OPEN = {
  61: [229],
  62: [139, 140, 141],
  65: [12],
};

/** Full-screen dim alpha byte by form id (204 = 80% black, 230 = 90%). */
const SCRIM_ALPHA = {
  61: 204,
  65: 204,
  68: 204,
  73: 230,
  74: 230,
  75: 230,
  76: 204,
};

/** Opening sprite regs; `afterReg2` panels appear when reg 2 ends. */
const OPENING_SPRITES = {
  68: { sprites: [2], afterReg2: [4, 5, 6, 7, 14, 15] },
  74: { sprites: [2, 5, 36], afterReg2: [38] },
  75: { sprites: [2, 5, 9, 12, 16, 19, 23], afterReg2: [25, 26, 27] },
  76: { sprites: [2], afterReg2: [10, 11, 12, 13] },
};

const OUTLINE = '#000000';

/** @param {any} value @returns {number[] | null} truncated `[x, y, w, h]` or null. */
function rectTupleOf(value) {
  if (Array.isArray(value)) {
    if (value.length < 4) return null;
    const nums = value.slice(0, 4);
    if (!nums.every((n) => Number.isFinite(n))) return null;
    return nums.map((n) => Math.trunc(n));
  }
  if (!value || typeof value !== 'object') return null;
  const { x, y, w, h } = value;
  if (![x, y, w, h].every((n) => Number.isFinite(n))) return null;
  return [Math.trunc(x), Math.trunc(y), Math.trunc(w), Math.trunc(h)];
}

/** @param {any} arg @param {boolean} allowClip @returns {number[]} sender box. */
function senderBox(arg, allowClip) {
  let box = rectTupleOf(arg?.sender?.rect);
  if (!box && allowClip) box = rectTupleOf(arg?.sender?.clip) ?? rectTupleOf(arg?.clip);
  if (!box) throw new TypeError('configureStartupPreview: DRAW sender rect required');
  return box;
}

/** @param {any} arg @param {number[]} fallback @returns {number[]} clip tuple. */
function clipOf(arg, fallback) {
  const direct = rectTupleOf(arg?.clip)
    ?? rectTupleOf(arg?.clip?.clip)
    ?? rectTupleOf(arg?.sender?.clip);
  if (direct) return direct;
  const surf = arg?.form?.surface;
  const w = Number(surf?.width ?? surf?.w);
  const h = Number(surf?.height ?? surf?.h);
  if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
    return [0, 0, Math.trunc(w), Math.trunc(h)];
  }
  return [...fallback];
}

/**
 * Resolve and cache a required control for one configure call.
 * @param {any} form @param {number} reg @param {Map<number, any>} cache
 * @param {boolean} needHandler
 * @returns {any}
 */
function requiredControl(form, reg, cache, needHandler) {
  if (cache.has(reg)) return cache.get(reg);
  const ctrl = form.controlByReg(reg);
  const missing = !ctrl
    || typeof ctrl !== 'object'
    || typeof ctrl.setVisible !== 'function'
    || (needHandler && typeof ctrl.setEventHandler !== 'function');
  if (missing) {
    throw new TypeError(
      `configureStartupPreview: form ${form.formId} reg ${reg}: missing required control`,
    );
  }
  for (const [otherReg, other] of cache) {
    if (other === ctrl) {
      throw new TypeError(
        `configureStartupPreview: duplicate control for regs ${otherReg} and ${reg}`,
      );
    }
  }
  cache.set(reg, ctrl);
  return ctrl;
}

/** Paint + emit the dim-background rect once per stage-0 draw (children kept). */
function emitScrim(arg, alphaByte) {
  const box = senderBox(arg, true);
  const ctx = arg?.ctx;
  if (ctx && typeof ctx.fillRect === 'function') {
    const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    const prevAlpha = ctx.globalAlpha;
    if (canSave) ctx.save();
    try {
      ctx.globalAlpha = alphaByte / 255;
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(box[0], box[1], box[2], box[3]);
    } finally {
      ctx.globalAlpha = prevAlpha === undefined ? 1 : prevAlpha;
      if (canSave) ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? null,
    role: 'scrim',
    panel: 'ScrimFill',
    box: [...box],
    color: OUTLINE,
    alpha: alphaByte,
    blend: 'source-over',
    flip: false,
    clip: clipOf(arg, box),
  });
}

/**
 * Paint wrapped startup text for forms 24/68 via the shared text block.
 *
 * Browsers measure the debug header far narrower than the game font, so
 * painting uses `glyphAdvances: true` (per-code-point FreeType advances).
 * The sender rect is clipped here first, so the shared painter is called
 * with `clip: false`. Throws if no FreeType metrics resolve for the font.
 * @param {any} ctx canvas context @param {any} spec text spec
 * @param {number[]} box sender rect `[x, y, w, h]`
 * @param {string[]} lines wrapped lines (same lines as traced)
 */
function paintStartupText(ctx, spec, box, lines) {
  const font = spec.font;
  if (!resolveRop5MetricsSlot(font)) {
    throw new TypeError(
      'configureStartupPreview: active RoP5 FreeType metrics required to paint startup text '
      + `(font slot ${font.id}, size ${font.size})`,
    );
  }
  const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  const canClip = typeof ctx.beginPath === 'function'
    && typeof ctx.rect === 'function'
    && typeof ctx.clip === 'function';
  if (canSave) ctx.save();
  try {
    if (canClip) {
      ctx.beginPath();
      ctx.rect(box[0], box[1], box[2], box[3]);
      ctx.clip();
    }
    ctx.textAlign = 'left';
    paintRop5TextBlock(ctx, {
      x: box[0],
      y: box[1],
      w: box[2],
      h: box[3],
      font,
      text: lines.join('\n'),
      clip: false,
      wrap: false,
      glyphAdvances: true,
      align: spec.align,
      fill: spec.fill,
      outline: typeof ctx.strokeText === 'function' ? OUTLINE : null,
    });
  } finally {
    if (canSave) ctx.restore();
  }
}

/** Paint one stage-1 text spec into the sender's actual rect and emit its op. */
function paintTextSpec(arg, spec) {
  const font = spec.font;
  const box = senderBox(arg, false);
  let wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, box[2], font);
  while (wrappedLines.length > 1 && wrappedLines[0] === '') {
    wrappedLines = wrappedLines.slice(1);
  }
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintStartupText(arg.ctx, spec, box, wrappedLines);
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box: [...box],
    rect: { x: box[0], y: box[1], w: box[2], h: box[3] },
    x: box[0],
    y: box[1],
    w: box[2],
    h: box[3],
    anchorX: spec.align === 'center' ? box[0] + box[2] / 2 : box[0],
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    fill: spec.fill,
    outlineColor: OUTLINE,
    alpha: 255,
    blend: 'source-over',
    flip: false,
    clip: clipOf(arg, box),
    wrappedLines,
  });
}

/** @param {any} form @returns {string} form 24 debug label at the initial surface center. */
function debugLabel(form) {
  const surf = form?.surface ?? {};
  const w = Number(surf.width ?? surf.w);
  const h = Number(surf.height ?? surf.h);
  const cx = Number.isFinite(w) && w > 0 ? Math.trunc(w / 2) : 480;
  const cy = Number.isFinite(h) && h > 0 ? Math.trunc(h / 2) : 320;
  // cFormSpriteTest template, with the pivot at the initial surface center.
  return `Set [0], Motion [0], pivotXY [${cx}, ${cy}]`;
}

/** Stage-1 text specs for forms 68/24 only; resolved before any mutation. */
function textSpecsFor(formId, form, tables) {
  if (formId === 68) {
    if (!tables?.pool || typeof tables.pool.indexOf !== 'function') {
      throw new TypeError('configureStartupPreview: tables with a pool required for form 68 text');
    }
    const base = { font: ROP5_FONT_SLOTS.slot1, fill: '#807b78', align: 'left', role: 'body' };
    return [
      { ...base, reg: 4, panel: 'reg4', text: getRoP5Text(tables, 'pool', 235233) },
      { ...base, reg: 6, panel: 'reg6', text: getRoP5Text(tables, 'pool', 235302) },
    ];
  }
  if (formId !== 24) return [];
  const base = { font: rop5FontSlot(0, false), fill: '#ff0000', role: 'debug' };
  return [
    { ...base, reg: 7, panel: 'reg7', text: debugLabel(form), align: 'left' },
    { ...base, reg: 8, panel: 'reg8', text: '20,1', align: 'center' },
  ];
}

/**
 * Apply verified offline startup state to a retained form.
 * No-op for forms 60, 63, 64, 66, 67, 69 and 71. All required controls
 * (and form 68 text) are resolved before anything is mutated.
 * @param {any} form retained form (`formId`, `controlByReg(i)`, `surface`)
 * @param {any} tables parsed RoP5 tables (only read for form 68 text)
 * @returns {any} the same form
 */
export function configureStartupPreview(form, tables) {
  if (!form || typeof form !== 'object' || !Number.isInteger(form.formId)) {
    throw new TypeError(
      `configureStartupPreview: form with integer formId required, got ${String(form?.formId)}`,
    );
  }
  const formId = form.formId;
  if (NO_SETUP_FORMS.has(formId)) return form;
  if (typeof form.controlByReg !== 'function') {
    throw new TypeError('configureStartupPreview: form with controlByReg(i) required');
  }
  const hideRegs = HIDE_ON_OPEN[formId] ?? [];
  const scrimAlpha = SCRIM_ALPHA[formId];
  const opening = OPENING_SPRITES[formId];
  const specs = textSpecsFor(formId, form, tables);
  const supported = hideRegs.length > 0
    || scrimAlpha !== undefined
    || opening !== undefined
    || specs.length > 0;
  if (!supported) {
    throw new TypeError(`configureStartupPreview: unsupported startup form ${formId}`);
  }
  const cache = new Map();
  const scrimReg = formId === 61 ? 1 : 0;
  for (const reg of hideRegs) requiredControl(form, reg, cache, false);
  if (scrimAlpha !== undefined) requiredControl(form, scrimReg, cache, true);
  if (opening) {
    for (const reg of opening.sprites) {
      requiredControl(form, reg, cache, true);
      requiredControl(form, reg - 1, cache, false);
    }
    for (const reg of opening.afterReg2) requiredControl(form, reg, cache, false);
  }
  for (const spec of specs) requiredControl(form, spec.reg, cache, true);
  for (const reg of hideRegs) cache.get(reg).setVisible(false);
  if (scrimAlpha !== undefined) {
    cache.get(scrimReg).setEventHandler(CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 0) emitScrim(arg, scrimAlpha);
      return false;
    });
  }
  if (opening) {
    for (const reg of opening.sprites) {
      const ctrl = cache.get(reg);
      const idle = cache.get(reg - 1);
      ctrl.setEventHandler(CFL_UI_EVENT.SPRITE_END, () => {
        ctrl.setVisible(false);
        idle.setVisible(true);
        if (reg === 2) {
          for (const panelReg of opening.afterReg2) cache.get(panelReg).setVisible(true);
        }
        return true;
      });
    }
    for (const reg of opening.sprites) cache.get(reg).setVisible(true);
  }
  for (const spec of specs) {
    cache.get(spec.reg).setEventHandler(CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) paintTextSpec(arg, spec);
      return false;
    });
  }
  return form;
}
