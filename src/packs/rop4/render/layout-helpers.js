// @ts-check
/*
 * Shared pure Pack-4 layout, live-display, and pixel-compositing leaf helpers
 * (`E5` Cycle 3 resolution + `E10` §2.3 `DUP-14`).
 *
 * Zero local imports, zero DOM. Eliminates:
 * - Pack 4 4-node Tarjan SCC (`achievement.js -> itempopup.js -> effect-sprites.js -> battle.js -> achievement.js`)
 * - 10 duplicated `blobRect` definitions across `src/render/rop4/*.js`
 * - 7 duplicated `requireDisplay` guards across `src/render/rop4/*.js`
 */

/**
 * @param {any} area
 * @param {any} msg
 */
function fail(area, msg) {
  throw new RangeError(`rop4 ${area}: ${msg}`);
}

/**
 * @param {any} v
 * @param {any} what
 */
function needInt(v, what) {
  if (!Number.isInteger(v)) fail('live-word', `${what} must be an integer, got ${String(v)}`);
  return v;
}

/*
 * Validate a live device-derived `{ w, h }` display pair (never baked).
 * Accepts either `(w, h, scope)` or `(displayObj, scope)`.
 */
/**
 * @param {any} wOrDisplay
 * @param {any} hOrScope
 * @param {any} scopeArg
 */
export function requireDisplay(wOrDisplay, hOrScope, scopeArg) {
  if (wOrDisplay && typeof wOrDisplay === 'object') {
    const scope = typeof hOrScope === 'string' ? hOrScope : 'layout';
    if (!Number.isInteger(wOrDisplay.w) || !Number.isInteger(wOrDisplay.h)
      || wOrDisplay.w <= 0 || wOrDisplay.h <= 0) {
      throw new Error(`rop4 ${scope}: live display {w,h} required — DEVICE-DERIVED halves, never baked`);
    }
    return wOrDisplay;
  }
  const scope = typeof scopeArg === 'string' ? scopeArg : 'layout';
  if (!Number.isInteger(wOrDisplay) || !Number.isInteger(hOrScope) || wOrDisplay <= 0 || hOrScope <= 0) {
    throw new Error(`rop4 ${scope}: live display {w,h} required — DEVICE-DERIVED halves, never baked`);
  }
  return { w: wOrDisplay, h: hOrScope };
}

/*
 * Resolve a UI-scene blob cell rect with provenance metadata (`blobAt`, `art`).
 * Matches `costume`, `detailframe`, `keyword`, `minimap`, `mission`, `profile`.
 */
/**
 * @param {any} cell
 * @param {any} display
 */
export function blobRect(cell, display) {
  const f = cell?.frame ?? { dx: 0, dy: 0, w: 0, h: 0 };
  return Object.freeze({
    x: cell.x + f.dx + Math.trunc((cell.wp * display.w) / 100),
    y: cell.y + f.dy + Math.trunc((cell.hp * display.h) / 100),
    w: f.w,
    h: f.h,
    blobAt: cell.at,
    art: cell.art,
  });
}

/*
 * Resolve a UI-scene blob cell rect including state index (`gallery`, `timeline`).
 */
/**
 * @param {any} cell
 * @param {any} display
 * @param {any} stateIndex
 */
export function blobStateRect(cell, display, stateIndex = 0) {
  const f = cell?.frame ?? { dx: 0, dy: 0, w: 0, h: 0 };
  return Object.freeze({
    x: cell.x + f.dx + Math.trunc((cell.wp * display.w) / 100),
    y: cell.y + f.dy + Math.trunc((cell.hp * display.h) / 100),
    w: f.w,
    h: f.h,
    blobAt: cell.at,
    art: cell.art,
    state: stateIndex,
  });
}

/*
 * Resolve a bare `{ x, y, w, h }` blob rect (`help`, `savemenu`, `systemmenu`).
 */
/**
 * @param {any} cell
 * @param {any} display
 * @param {any} frame
 */
export function blobBoxRect(cell, display, frame = cell?.frame) {
  const f = frame ?? null;
  return Object.freeze({
    x: cell.x + (f ? f.dx : 0) + Math.trunc((cell.wp * display.w) / 100),
    y: cell.y + (f ? f.dy : 0) + Math.trunc((cell.hp * display.h) / 100),
    w: f ? f.w : 0,
    h: f ? f.h : 0,
  });
}

/*
 * Read the live display size (`nativeInitDisplay 0xdbf34`, `getGraphics 0x97c1c`).
 * Precedence: explicit paint arg -> live canvas -> registry logical fallback.
 */
/**
 * @param {any} src
 */
export function readRoP4DisplayLive(src = {}) {
  const pick = /** @param {any} v */ (v) => (Number.isInteger(v) && v > 0 ? v : null);
  const w = pick(src.displayW) ?? pick(src.canvasW) ?? pick(src.fallbackW);
  const h = pick(src.displayH) ?? pick(src.canvasH) ?? pick(src.fallbackH);
  if (w === null || h === null) {
    fail(
      'effect-sprites',
      `display-live no live view size (arg ${String(src.displayW)}x${String(src.displayH)}, `
        + `canvas ${String(src.canvasW)}x${String(src.canvasH)}, `
        + `fallback ${String(src.fallbackW)}x${String(src.fallbackH)} — read display W/H live per paint, getGraphics @0x97c1c, never bake)`,
    );
  }
  return Object.freeze({ w, h });
}

/* Display halves `{ d2, d4, d6, d8 }` for Pack 4 position formulas. */
/**
 * @param {any} live
 * @param {any} originX
 * @param {any} originY
 */
export function displayHalves(live, originX = 0, originY = 0) {
  if (!live || !Number.isInteger(live.w) || !Number.isInteger(live.h)) {
    fail('effect-sprites', 'display-live live view size {w,h} required (readRoP4DisplayLive first)');
  }
  needInt(originX, 'display origin x');
  needInt(originY, 'display origin y');
  return Object.freeze({ d2: originX, d4: originY, d6: live.w, d8: live.h });
}

/*
 * Disciplined painted-pixel count: pixels with `alpha > 127` AND `r + g + b > 30`.
 */
/**
 * @param {any} rgba
 * @param {any} count
 */
export function countRop4PaintedPixels(rgba, count) {
  if (!(rgba instanceof Uint8ClampedArray) && !(rgba instanceof Uint8Array)) {
    fail('itempopup', 'paint-count rgba bytes required');
  }
  if (!Number.isInteger(count) || count < 0 || count * 4 > rgba.length) {
    fail('itempopup', `paint-count count ${String(count)} outside the buffer`);
  }
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    const base = i * 4;
    if (rgba[base + 3] > 127 && (rgba[base] + rgba[base + 1] + rgba[base + 2]) > 30) {
      n += 1;
    }
  }
  return n;
}

/*
 * Composite an expanded Pack-4 RGBA sprite/icon onto an ImageData-like target
 * (`{ data, width, height }`) using key-only alpha (`alpha === 0` skipped,
 * black `0x0000` stays opaque) clipped to target bounds.
 */
/**
 * @param {any} target
 * @param {any} icon
 * @param {any} x
 */
export function compositePopupIcon(target, icon, { x, y } = {}) {
  if (!target || (!(target.data instanceof Uint8ClampedArray) && !(target.data instanceof Uint8Array))) {
    fail('itempopup', 'icon-composite target with a byte buffer required');
  }
  if (!Number.isInteger(target.width) || !Number.isInteger(target.height)) {
    fail('itempopup', 'icon-composite target with integer width/height required');
  }
  if (!icon || (!(icon.rgba instanceof Uint8ClampedArray) && !(icon.rgba instanceof Uint8Array))) {
    fail('itempopup', 'icon-composite resolved icon with rgba bytes required');
  }
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    fail('itempopup', 'icon-composite integer x/y required (derived from native struct S, @0x9544c; replaced host-fallback)');
  }
  const clipped = { left: 0, top: 0, right: 0, bottom: 0 };
  let painted = 0;
  for (let sy = 0; sy < icon.h; sy += 1) {
    const dy = y + sy;
    if (dy < 0 || dy >= target.height) {
      if (dy < 0) clipped.top += 1; else clipped.bottom += 1;
      continue;
    }
    for (let sx = 0; sx < icon.w; sx += 1) {
      const dx = x + sx;
      if (dx < 0 || dx >= target.width) {
        if (dx < 0) clipped.left += 1; else clipped.right += 1;
        continue;
      }
      const s = (sy * icon.w + sx) * 4;
      if (icon.rgba[s + 3] === 0) continue;
      const d = (dy * target.width + dx) * 4;
      target.data[d] = icon.rgba[s];
      target.data[d + 1] = icon.rgba[s + 1];
      target.data[d + 2] = icon.rgba[s + 2];
      target.data[d + 3] = 255;
      painted += 1;
    }
  }
  return Object.freeze({
    painted,
    placedAt: Object.freeze({ x, y }),
    clipped: Object.freeze({ ...clipped }),
  });
}
