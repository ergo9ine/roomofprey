// @ts-check

/** Adapter-pen painter for secondary-menu plans plus recording adapter. */

import { isLiveFor } from '../../ui/native-secondary-menu.js';

// ---------------------------------------------------------------------------
// Painter: adapter-owned pens, stale-revision guard, no silent fallbacks
// ---------------------------------------------------------------------------

/**
 * @param {any} adapter
 * @returns {void}
 */
function requireSecondaryText(adapter) {
  if (typeof adapter.text !== 'function') throw new TypeError('native-secondary-render: adapter.text required');
}

/**
 * @param {any} adapter
 * @returns {void}
 */
function requireSecondaryFill(adapter) {
  if (typeof adapter.fill !== 'function') throw new TypeError('native-secondary-render: adapter.fill required');
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryImageOp(adapter, op) {
  if (typeof adapter.image !== 'function') throw new TypeError('native-secondary-render: adapter.image required');
  const ok = adapter.image(op.art, op.child, op.x, op.y, op.anchor);
  if (ok === false) throw new Error(`native-secondary-render: missing art ${op.art}[${op.child}]`);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryMissingPortraitOp(adapter, op) {
  if (typeof adapter.missingPortrait !== 'function') {
    throw new Error(`native-secondary-render: unsupported portrait ${op.art}[${op.child}]`);
  }
  adapter.missingPortrait(op);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryFillOp(adapter, op) {
  requireSecondaryFill(adapter);
  adapter.fill(op.x, op.y, op.w, op.h, op.color, op.alpha);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryBorderOp(adapter, op) {
  if (typeof adapter.border !== 'function') throw new TypeError('native-secondary-render: adapter.border required');
  adapter.border(op.x, op.y, op.w, op.h, op.color);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryTextOp(adapter, op) {
  requireSecondaryText(adapter);
  adapter.text(op.text, op.x, op.y, op.color, op.align, op.width);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryLinesOp(adapter, op) {
  if (typeof adapter.lines !== 'function') throw new TypeError('native-secondary-render: adapter.lines required');
  adapter.lines(op.segments, op.color);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryLineOp(adapter, op) {
  if (typeof adapter.line !== 'function') throw new TypeError('native-secondary-render: adapter.line required');
  adapter.line(op.x1, op.y1, op.x2, op.y2, op.color);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryLrSelectOp(adapter, op) {
  // Fixed native labels with per-side selected coloring.
  requireSecondaryText(adapter);
  adapter.text(op.left.text, op.left.x, op.y,
    op.left.selected ? op.selectedColor : op.dimColor, 'left');
  adapter.text(op.slash.text, op.slash.x, op.y, op.dimColor, 'left');
  adapter.text(op.right.text, op.right.x, op.y,
    op.right.selected ? op.selectedColor : op.dimColor, 'left');
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryStepBarsOp(adapter, op) {
  requireSecondaryFill(adapter);
  for (const bar of op.bars) {
    adapter.fill(bar.x, bar.y, bar.w, bar.h,
      bar.filled ? op.selectedColor ?? { r: 214, g: 49, b: 25 } : op.dimColor ?? { r: 74, g: 74, b: 74 }, 1);
  }
}

/**
 * @param {any} adapter
 * @param {any} op
 * @param {any} it
 * @returns {number}
 */
function paintSecondaryBodyItem(adapter, op, it) {
  if (it.kind === 'icon') {
    if (typeof adapter.drawIcon !== 'function') {
      throw new TypeError('native-secondary-render: adapter.drawIcon required for icon items');
    }
    adapter.drawIcon(it.iconIndex, op.x + (it.drawX ?? it.x), op.y + (it.y ?? 0), it.color);
    return 1;
  }
  if (it.kind === 'glyph') {
    adapter.text(it.char, op.x + (it.drawX ?? it.x), op.y + (it.y ?? 0), it.color ?? op.color, 'left');
    return 1;
  }
  throw new Error(`native-secondary-render: unknown body item ${String(it.kind)}`);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryBodyLinesOp(adapter, op) {
  if (!Array.isArray(op.lines) || op.lines.length === 0) {
    throw new Error('native-secondary-render: body-lines without drawable items');
  }
  requireSecondaryText(adapter);
  let drawn = 0;
  for (const line of op.lines) {
    for (const it of line.items ?? []) {
      drawn += paintSecondaryBodyItem(adapter, op, it);
    }
  }
  if (drawn === 0) throw new Error('native-secondary-render: body-lines without drawable items');
}

/**
 * Non-drawing metadata: geometry already painted (scrollbar) or owned
 * by the input mounts (touch zones). Never a paint.
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintSecondaryMetadataOp(adapter, op) {
  void adapter;
  void op;
}

/** Secondary-menu op dispatch (unknown ops throw in the painter). */
const SECONDARY_PAINT_OPS = Object.freeze({
  image: paintSecondaryImageOp,
  'missing-portrait': paintSecondaryMissingPortraitOp,
  fill: paintSecondaryFillOp,
  border: paintSecondaryBorderOp,
  text: paintSecondaryTextOp,
  lines: paintSecondaryLinesOp,
  line: paintSecondaryLineOp,
  'lr-select': paintSecondaryLrSelectOp,
  'step-bars': paintSecondaryStepBarsOp,
  'body-lines': paintSecondaryBodyLinesOp,
  scrollbar: paintSecondaryMetadataOp,
  'scrollbar-display-only': paintSecondaryMetadataOp,
  'touch-zone': paintSecondaryMetadataOp,
});

/**
 * Paint one frozen plan through `adapter`:
 * `{ image(art, child, x, y, anchor), fill(x,y,w,h,color,alpha),
 *    border(x,y,w,h,color), text(text,x,y,color,align,width),
 *    lines(segments,color), line(x1,y1,x2,y2,color),
 *    drawIcon(index,x,y,color) }`.
 * `live` is the live owner token/`{ id, revision }` snapshot, or a
 * legacy revision number valid only for ownerless plans. Returns
 * 'painted' or 'stale' (stale never touches the adapter). Structured
 * ops always expand to required pens: `lr-select` draws its three
 * labels, `step-bars` fills its bars, `body-lines` draws every page
 * item. Missing pens, missing art, or a body without drawable items
 * throws — a missing body is never a successful paint. Portraits
 * surface only via the explicit `missing-portrait` op (never
 * fabricated). Non-drawing metadata (`touch-zone`, `scrollbar`,
 * `scrollbar-display-only`) is intentionally skipped.
 * @param {any} adapter
 * @param {any} plan
 * @param {any} live
 * @returns {string}
 */
export function paintPlan(adapter, plan, live) {
  if (!plan || typeof plan !== 'object' || !Array.isArray(plan.ops)) {
    throw new TypeError('native-secondary-render: plan required');
  }
  if (!adapter || typeof adapter !== 'object') throw new TypeError('native-secondary-render: adapter required');
  if (!isLiveFor(plan, live)) return 'stale';
  for (const op of plan.ops) {
    const handler = /** @type {any} */ (SECONDARY_PAINT_OPS)[op.op];
    if (!handler) throw new Error(`native-secondary-render: unknown op ${String(op.op)}`);
    handler(adapter, op);
  }
  return 'painted';
}

/**
 * Recording adapter for tests (captures every pen call).
 * @param {any} input
 * @returns {any}
 */
export function createRecordingAdapter({ hasArt = null } = {}) {
  /** @type {any[]} */
  const calls = [];
  const has = typeof hasArt === 'function' ? hasArt : () => true;
  /** @type {any} */
  const adapter = {
    calls,
    /**
     * @param {any} art
     * @param {any} child
     * @param {any} x
     * @param {any} y
     * @param {any} anchor
     * @returns {boolean}
     */
    image(art, child, x, y, anchor) {
      calls.push({ pen: 'image', art, child, x, y, anchor });
      return has(art, child) ? true : false;
    },
    /**
     * @param {any} op
     * @returns {void}
     */
    missingPortrait(op) {
      calls.push({ pen: 'missing-portrait', ...op });
    },
    /**
     * @param {...any} args
     * @returns {void}
     */
    fill(...args) {
      const [x, y, w, h, color, alpha] = args;
      calls.push({ pen: 'fill', x, y, w, h, color, alpha });
    },
    /**
     * @param {any} x
     * @param {any} y
     * @param {any} w
     * @param {any} h
     * @param {any} color
     * @returns {void}
     */
    border(x, y, w, h, color) {
      calls.push({ pen: 'border', x, y, w, h, color });
    },
    /**
     * @param {...any} args
     * @returns {void}
     */
    text(...args) {
      const [text, x, y, color, align, width] = args;
      calls.push({ pen: 'text', text, x, y, color, align, width });
    },
    /**
     * @param {any} index
     * @param {any} x
     * @param {any} y
     * @param {any} color
     * @returns {void}
     */
    drawIcon(index, x, y, color) {
      calls.push({ pen: 'drawIcon', index, x, y, color });
    },
    /**
     * @param {any} segments
     * @param {any} color
     * @returns {void}
     */
    lines(segments, color) {
      calls.push({ pen: 'lines', segments, color });
    },
    /**
     * @param {any} x1
     * @param {any} y1
     * @param {any} x2
     * @param {any} y2
     * @param {any} color
     * @returns {void}
     */
    line(x1, y1, x2, y2, color) {
      calls.push({ pen: 'line', x1, y1, x2, y2, color });
    },
  };
  return adapter;
}
