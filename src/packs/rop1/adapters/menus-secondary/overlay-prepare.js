// @ts-check
/**
 * Secondary overlay art resolution, adapter and paint.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  paintNativeAlphaRect,
} from '../../../../platform/classic/native-alpha.js';
import {
  drawLaidOutPage,
  layoutText,
} from '../../../../platform/classic/text.js';
import {
  isLiveFor,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  paintPlan,
} from '../../presentation/render/native-secondary-menu.js';
import {
  packIdOf,
  secondaryBucket,
  stateOf,
} from './shared.js';
import {
  loadMenuImagesBounded,
} from './pure-decisions.js';
import {
  childItemsOf,
} from './snapshot.js';
import {
  notifyPreflightFailure,
} from './leaf-lifecycle.js';
import {
  secondaryRenderPoint,
  buildSecondaryPlan,
} from './render-point.js';

/**
 * Resolve original art groups for secondary plans (sparse is fatal).
 * @param {any} c
 * @param {any} plan
 * @returns {Promise<any>}
 */
async function resolveSecondaryArt(c, plan) {
  /**
   * @param {string} name
   * @returns {Promise<Array<any>>}
   */
  const loadGroup = async (name) => {
    let items = null;
    try {
      items = childItemsOf(c, name);
    } catch {
      throw new Error(`native secondary art unavailable: ${name}`);
    }
    const out = await loadMenuImagesBounded(items ?? [], item => c.renderer.loadImage(item.url, item.format), undefined, c?.sessionSignal ?? null);
    return out ?? [];
  };
  // S07-01: MenuFrame_select 0x51f54 row 1 (0x51f98 bl OptionMenu_init 0x5b4ac,
  // 0x51fa4 b OptionMenu_OnMsgOpen 0x5a908) and row 2 (0x51fac b
  // HelpMenu_OnMsgOpen 0x49b6c) call no loader; loadCommon 0x5bf24 never
  // loads p/RMPF; CharInfoMenu_init 0x2f4ec (0x2f520 bl CharInfo_getImgIdx
  // 0x4a5c4, 0x2f534 add r1,#"p/RMPF" 0x6e360, 0x2f540 b MI_LoadImage
  // 0x522ec) is the sole reader of p/RMPF. A leaf waits only for the
  // banks its own plan draws. Packs 2-6 keep resolving all five groups
  // unchanged; Pack 1 resolves only banks referenced by plan.ops.
  const isPack1 = packIdOf(c) === 1;
  if (!isPack1 || !plan || !Array.isArray(plan.ops)) {
    const [rmgc, rmgm, rmkw, rmpf, rpt1] = await Promise.all([
      loadGroup('p/RMGC'), loadGroup('p/RMGM'), loadGroup('p/RMKW'), loadGroup('p/RMPF'), loadGroup('c/RPT1'),
    ]);
    return { 'p/RMGC': rmgc, 'p/RMGM': rmgm, 'p/RMKW': rmkw, 'p/RMPF': rmpf, 'c/RPT1': rpt1, rpt1 };
  }
  const needed = new Set();
  for (const op of plan.ops) {
    if (!op || typeof op !== 'object') continue;
    if (op.op === 'image' && op.art) needed.add(op.art);
    else if (op.op === 'body-lines') needed.add('c/RPT1');
    else if (op.op === 'text' && op.width != null) needed.add('c/RPT1');
  }
  const loadIfNeeded = /** @param {any} name @returns {any} */ (name) => (needed.has(name) ? loadGroup(name) : Promise.resolve([]));
  const [rmgc, rmgm, rmkw, rmpf, rpt1] = await Promise.all([
    loadIfNeeded('p/RMGC'), loadIfNeeded('p/RMGM'), loadIfNeeded('p/RMKW'), loadIfNeeded('p/RMPF'), loadIfNeeded('c/RPT1'),
  ]);
  return { 'p/RMGC': rmgc, 'p/RMGM': rmgm, 'p/RMKW': rmkw, 'p/RMPF': rmpf, 'c/RPT1': rpt1, rpt1 };
}

/**
 * @param {any} groups
 * @param {any} op
 * @returns {void}
 */
function assertBodyLinesArt(groups, op) {
  for (const line of op.lines ?? []) {
    for (const item of line.items ?? []) {
      if (item.kind === 'icon' && (groups.rpt1?.[item.iconIndex] === null || groups.rpt1?.[item.iconIndex] === undefined)) {
        throw new Error(`native secondary art unavailable: c/RPT1[${String(item.iconIndex)}]`);
      }
    }
  }
}

/**
 * Required-art preflight over a fresh secondary plan (no canvas).
 * @param {any} c
 * @param {any} plan
 * @param {any} groups
 * @returns {void}
 */
export function assertSecondaryArtReady(c, plan, groups) {
  const needFont = plan.ops.some(/** @param {any} op @returns {any} */ (op) => op.op === 'text' || op.op === 'lr-select' || op.op === 'body-lines');
  if (needFont && (!c.renderer?.font || typeof c.renderer.font.drawGlyph !== 'function')) {
    throw new Error('native secondary art unavailable: recovered bitmap font');
  }
  for (const op of plan.ops) {
    if (op.op === 'image') {
      const group = groups[op.art];
      if (!Array.isArray(group) || group[op.child] === null || group[op.child] === undefined) {
        throw new Error(`native secondary art unavailable: ${op.art}[${op.child}]`);
      }
    } else if (op.op === 'missing-portrait') {
      throw new Error(`native secondary art unavailable: ${op.art ?? 'p/RMPF'}[${op.child ?? '?'}]`);
    } else if (op.op === 'body-lines') {
      assertBodyLinesArt(groups, op);
    }
  }
}

/**
 * Canvas adapter from secondary plans to the single renderer.
 * @param {any} c
 * @param {any} groups
 * @param {{ nativeInclusiveLines?: boolean, nativePens565?: boolean, nativeAlphaRects?: boolean }} [options]
 * @returns {any}
 */
export function secondaryCanvasAdapter(c, groups, { nativeInclusiveLines = false, nativePens565 = false, nativeAlphaRects = false } = {}) {
  const ctx = c.renderer.ctx;
  /**
   * @param {any} colorIn
   * @returns {string}
   */
  const css = (colorIn) => {
    let color = colorIn;
    if (nativePens565) {
      // HF_SetColor packs Help pens into RGB565 before drawing. Both the
      // heading's RGB object and the body's inline hex colors use that pen.
      if (typeof color === 'string') {
        const hex = /^#([0-9a-f]{6})$/i.exec(color);
        if (hex) {
          const value = Number.parseInt(hex[1], 16);
          color = { r: value >>> 16, g: (value >>> 8) & 255, b: value & 255 };
        }
      }
      if (color && [color.r, color.g, color.b].every(Number.isFinite)) {
        return `rgb(${Math.round((color.r >> 3) * 255 / 31)},${Math.round((color.g >> 2) * 255 / 63)},${Math.round((color.b >> 3) * 255 / 31)})`;
      }
    }
    if (typeof color === 'string') return color;
    if (color && Number.isFinite(color.r)) return `rgb(${color.r},${color.g},${color.b})`;
    return '#000';
  };
  return {
    /**
     * @param {string} art
     * @param {number} child
     * @param {number} x
     * @param {number} y
     * @param {any} anchor
     * @returns {boolean}
     */
    image(art, child, x, y, anchor) {
      const group = groups ? groups[art] : undefined;
      const img = Array.isArray(group) ? group[child] : undefined;
      if (!img) return false;
      c.renderer.drawAnchored(img, x, y, anchor, 1);
      return true;
    },
    /**
     * @param {any} op
     * @returns {never}
     */
    missingPortrait(op) {
      throw new Error(`native secondary art unavailable: ${op?.art ?? 'p/RMPF'}[${op?.child ?? '?'}]`);
    },
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {any} color
     * @param {number} [alpha]
     * @returns {void}
     */
    fill(x, y, w, h, color, alpha) {
      if (nativeAlphaRects && typeof alpha === 'number' && alpha < 1
        && color?.r === 0 && color?.g === 0 && color?.b === 0) {
        // GMenuFrame_drawDscBoxFrame darkens truncated RGB565 with /256.
        paintNativeAlphaRect(ctx, { x, y, w, h }, Math.round(alpha * 255));
        return;
      }
      ctx.globalAlpha = alpha ?? 1;
      ctx.fillStyle = css(color);
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
    },
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {any} color
     * @returns {void}
     */
    border(x, y, w, h, color) {
      ctx.strokeStyle = css(color);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    },
    /**
     * @param {string} text
     * @param {number} x
     * @param {number} y
     * @param {any} color
     * @param {any} align
     * @param {number} [width]
     * @returns {void}
     */
    text(text, x, y, color, align, width) {
      const ink = css(color);
      if (width === undefined || width === null) {
        c.renderer.drawRunText(String(text), x, y, ink, align || 'left');
        return;
      }
      if (!c.renderer.font || typeof c.renderer.font.drawGlyph !== 'function') {
        throw new Error('native secondary render: recovered bitmap font required');
      }
      const icons = Array.isArray(groups?.rpt1) ? groups.rpt1 : [];
      const laid = layoutText(String(text), {
        font: c.renderer.font,
        width,
        maxLines: 32,
        align: align || 'left',
        defaultColor: packIdOf(c) === 1 ? ink : undefined,
        // HF_DrawTextAnchorH3 0x484b8..0x484e8 advances by Gbm_getWidth.
        iconDrawWidths: packIdOf(c) === 1 ? icons.map(/** @param {any} art @returns {any} */ (art) => art.width) : undefined,
      });
      if (laid.pages.length !== 1) throw new Error('native secondary render: text overflows its frame');
      drawLaidOutPage(ctx, c.renderer.font, laid.pages[0], x, y, {
        /**
         * @param {any} iconCtx
         * @param {number} index
         * @param {number} ix
         * @param {number} iy
         * @returns {void}
         */
        drawIcon(iconCtx, index, ix, iy) {
          const art = icons[index];
          if (art) iconCtx.drawImage(art, Math.round(ix), Math.round(iy));
        },
      });
    },
    /**
     * @param {any} segments
     * @param {any} color
     * @returns {void}
     */
    lines(segments, color) {
      // Segments arrive as native {x1,y1,x2,y2} pens (array forms also
      // accepted); anything else fails loudly instead of guessing.
      const list = segments ?? [];
      if (!Array.isArray(list)) throw new TypeError('native secondary render: line segments required');
      ctx.strokeStyle = css(color);
      ctx.lineWidth = 1;
      for (const seg of list) {
        const [x0, y0, x1, y1] = Array.isArray(seg) ? seg : [seg?.x1, seg?.y1, seg?.x2, seg?.y2];
        if (![x0, y0, x1, y1].every(Number.isFinite)) {
          throw new TypeError('native secondary render: line segment coordinates required');
        }
        if (nativeInclusiveLines && (x0 === x1 || y0 === y1)) {
          // Native menu arrows include both integer endpoints, even a point.
          ctx.fillStyle = css(color);
          ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1);
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(x0 + 0.5, y0 + 0.5);
        ctx.lineTo(x1 + 0.5, y1 + 0.5);
        ctx.stroke();
      }
    },
    /**
     * @param {number} x1
     * @param {number} y1
     * @param {number} x2
     * @param {number} y2
     * @param {any} color
     * @returns {void}
     */
    line(x1, y1, x2, y2, color) {
      ctx.strokeStyle = css(color);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1 + 0.5, y1 + 0.5);
      ctx.lineTo(x2 + 0.5, y2 + 0.5);
      ctx.stroke();
    },
    /**
     * @param {number} index
     * @param {number} x
     * @param {number} y
     * @returns {void}
     */
    drawIcon(index, x, y) {
      const icons = Array.isArray(groups?.rpt1) ? groups.rpt1 : [];
      const art = icons[index];
      if (!art) throw new Error(`native secondary art unavailable: c/RPT1[${String(index)}]`);
      ctx.drawImage(art, Math.round(x), Math.round(y));
    },
  };
}

/**
 * Omitted banks referenced by a fresh Pack-1 secondary plan.
 * @param {any} plan
 * @param {any} groups
 * @returns {Array<string>}
 */
function omittedSecondaryArt(plan, groups) {
  if (!Array.isArray(plan?.ops)) return [];
  const freshNeeded = new Set();
  for (const op of plan.ops) {
    if (!op || typeof op !== 'object') continue;
    if (op.op === 'image' && op.art) freshNeeded.add(op.art);
    else if (op.op === 'body-lines') freshNeeded.add('c/RPT1');
    else if (op.op === 'text' && op.width != null) freshNeeded.add('c/RPT1');
  }
  return [...freshNeeded].filter((name) => {
    const group = groups[name];
    return !Array.isArray(group) || group.length === 0;
  });
}

/**
 * Re-resolve banks for a fresh plan whose first groups omitted a draw.
 * @param {any} c
 * @param {any} live
 * @param {any} fresh
 * @returns {Promise<any>}
 */
async function recheckSecondaryArt(c, live, fresh) {
  const freshGroups = await resolveSecondaryArt(c, fresh);
  const recheck = secondaryBucket(c).secondary;
  if (!recheck || recheck.owner !== live || !live.isLive() || !isLiveFor(fresh, live)) {
    return { status: 'stale' };
  }
  const rePoint = secondaryRenderPoint(c);
  const reFresh = buildSecondaryPlan(c, rePoint);
  if (!reFresh || !isLiveFor(reFresh, live)) return { status: 'stale' };
  // Required-art preflight over the re-checked fresh plan.
  assertSecondaryArtReady(c, reFresh, freshGroups);
  stateOf(c).assets.lastPreflightFailure = null;
  return { status: 'ready', live, plan: reFresh, groups: freshGroups, point: rePoint };
}

/**
 * Prepare the live secondary leaf WITHOUT touching the canvas.
 * @param {any} c
 * @returns {Promise<any>}
 */
export async function prepareSecondaryOverlay(c) {
  const sec = secondaryBucket(c).secondary;
  if (!sec) return { status: 'skipped' };
  const live = sec.owner;
  if (!live.isLive()) return { status: 'stale' };
  let plan = null;
  try {
    plan = buildSecondaryPlan(c);
  } catch (error) {
    notifyPreflightFailure(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
  if (!plan) return { status: 'skipped' };
  if (!isLiveFor(plan, live)) return { status: 'stale' };
  try {
    const groups = await resolveSecondaryArt(c, plan);
    const current = secondaryBucket(c).secondary;
    if (!current || current.owner !== live || !live.isLive()) return { status: 'stale' };
    const point = secondaryRenderPoint(c);
    const fresh = buildSecondaryPlan(c, point);
    if (!fresh || !isLiveFor(fresh, live)) return { status: 'stale' };
    if (packIdOf(c) === 1 && omittedSecondaryArt(fresh, groups).length > 0) {
      return await recheckSecondaryArt(c, live, fresh);
    }
    // Required-art preflight over the fresh plan (missing children
    // fail BEFORE the adapter touches the canvas, so the committed
    // base frame is retained instead of a partial overlay).
    assertSecondaryArtReady(c, fresh, groups);
    stateOf(c).assets.lastPreflightFailure = null;
    return { status: 'ready', live, plan: fresh, groups, point };
  } catch (error) {
    notifyPreflightFailure(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}

/**
 * Synchronous commit of a prepared secondary leaf (zero awaits).
 * @param {any} c
 * @param {any} prepared
 * @returns {any}
 */
export function commitSecondaryOverlay(c, prepared) {
  const pack1 = packIdOf(c) === 1;
  return paintPlan(secondaryCanvasAdapter(c, prepared.groups, {
    nativeInclusiveLines: pack1,
    nativePens565: pack1 && prepared.plan.kind === 'help-menu',
    nativeAlphaRects: pack1,
  }), prepared.plan, prepared.live);
}

/**
 * Prepare and synchronously paint the live secondary leaf (zero awaits
 * between the prepared art and the adapter writes).
 * @param {any} c
 * @returns {Promise<any>}
 */
export async function paintSecondaryOverlay(c) {
  const pre = await prepareSecondaryOverlay(c);
  if (pre.status !== 'ready') return { status: pre.status };
  if (!secondaryBucket(c).secondary || secondaryBucket(c).secondary.owner !== pre.live || !pre.live.isLive()) {
    return { status: 'stale' };
  }
  try {
    const out = commitSecondaryOverlay(c, pre);
    stateOf(c).assets.lastPreflightFailure = null;
    return { status: out, point: pre.point };
  } catch (error) {
    notifyPreflightFailure(c, `보조 화면 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return { status: 'failed' };
  }
}
