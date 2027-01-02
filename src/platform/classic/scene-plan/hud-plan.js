// @ts-check
/** HUD outer/full-bottom/text-right draw-list planning. */
import { HUD_CENTER_CLIP_H, HUD_CENTER_CLIP_Y, HUD_CENTER_CLIPS, HUD_CHILD_DECO, HUD_CHILD_LEFT_MAP, HUD_CHILD_RIGHT_MENU, HUD_CHILD_RULE, HUD_CHILD_SKIP, HUD_DECO_COUNT, HUD_DECO_DX, HUD_DECO_X0, HUD_DECO_Y, HUD_LEFT_LABEL, HUD_OUTER_BANDS, HUD_OUTER_LINE_RGB, HUD_OUTER_LINES, HUD_RIGHT_LABEL, HUD_RULE_POS, HUD_SKIP_LABEL, ROP1_HUD_DESCRIPTOR, centerBackingRows, leftBackingRows, rightBackingRows } from '../native-hud.js';
import { minimapAddress } from '../minimap.js';
import { anchoredImageOps, makeList, opBlitScreenClip, opFillAlphaRect, opFillRect } from './ops.js';

/**
 * @param {any} rows
 * @returns {any}
 */
export function backingOps(rows) {
  return (rows ?? []).map((/** @type {any} */ row) => opFillAlphaRect(row.x, row.y, row.w, row.h, 150, [0, 0, 0]));
}

/** Null-safe property read (keeps descriptor fallbacks branch-light). */
/**
 * @param {any} source
 * @param {any} key
 * @returns {any}
 */
export function pick(source, key) {
  if (source === null || source === undefined) return undefined;
  return source[key];
}

/**
 * @param {...any} values
 * @returns {any}
 */
export function firstDefined(...values) {
  for (const value of values) {
    if (value !== null && value !== undefined) return value;
  }
  return null;
}

/**
 * @param {any} hud
 * @param {any} key
 * @param {any} fallback
 * @returns {any}
 */
export function hudValue(hud, key, fallback) {
  const value = pick(hud, key);
  return value === null || value === undefined ? fallback : value;
}

/** Outer bands + decorations (GameFrame_drawGameOutUI 0x3c4fc). */
/**
 * @param {any} ui
 * @param {any} hud
 * @returns {any}
 */
export function planHudOuterDrawList(ui, hud = ROP1_HUD_DESCRIPTOR) {
  if (pick(hud, 'id') === 2) return makeList('rop1', 'planHudOuterDrawList', []);
  const bands = hudValue(hud, 'outerBands', HUD_OUTER_BANDS);
  const lines = hudValue(hud, 'outerLines', HUD_OUTER_LINES);
  const lineRgb = hudValue(hud, 'outerLineRgb', HUD_OUTER_LINE_RGB);
  const ops = [];
  for (const band of bands) ops.push(opFillRect(band.x, band.y, band.w, band.h, '#000'));
  const gray = `rgb(${lineRgb},${lineRgb},${lineRgb})`;
  for (const line of lines) ops.push(opFillRect(line.x, line.y, line.w, line.h, gray));
  const deco = pick(ui, hudValue(hud, 'childDeco', HUD_CHILD_DECO));
  const decoCount = hudValue(hud, 'decoCount', HUD_DECO_COUNT);
  const decoX0 = hudValue(hud, 'decoX0', HUD_DECO_X0);
  const decoDx = hudValue(hud, 'decoDx', HUD_DECO_DX);
  const decoY = hudValue(hud, 'decoY', HUD_DECO_Y);
  for (let k = 0; k < decoCount; k += 1) {
    const x = decoX0 + decoDx * k;
    for (const y of decoY) ops.push(...anchoredImageOps(deco, x, y, 9));
  }
  const rule = pick(ui, hudValue(hud, 'childRule', HUD_CHILD_RULE));
  for (const pos of hudValue(hud, 'rulePos', HUD_RULE_POS)) {
    ops.push(...anchoredImageOps(rule, pos.x, pos.y, 9));
  }
  return makeList('rop1', 'planHudOuterDrawList', ops);
}

/** Full idle bottom (GameFrame LBack+RBack: labels + center strip). */
/**
 * @param {any} ui
 * @param {any} touch
 * @param {any} hud
 * @param {any} mapId
 * @returns {any}
 */
export function planHudFullBottomDrawList(ui, touch, hud = ROP1_HUD_DESCRIPTOR, mapId = null) {
  if (pick(hud, 'id') === 2) return makeList('rop1', 'planHudFullBottomDrawList', []);
  // Approved ROP1-B240 (S06-V01): the APK always paints child 1 '*MAP'
  // (GameFrame_drawGameLBack 0x3ccd8 MI_DrawImage at (2,398) anchor 0xc)
  // even though loadMiniMap 0x5bd34..0x5bd7c leaves _loadFloor=-1 for
  // maps >= 34, where MiniMap_OnMsgMiniMap 0x56518 returns at 0x56564.
  // Pack 1 hides the label while the current map has no minimap floor
  // (minimapAddress(mapId) === null); the bare strip background shows in
  // its place and every other bottom-HUD element is unchanged. Pack 1
  // maps 0..33, unknown ids and packs 2-6 keep the native label.
  const mapSoftkey = pick(hud, 'id') !== 1 || !Number.isInteger(mapId) || minimapAddress(mapId) !== null;
  const ops = [
    ...backingOps(leftBackingRows()),
    ...backingOps(centerBackingRows()),
    ...backingOps(rightBackingRows()),
  ];
  if (mapSoftkey) {
    const label = hudValue(hud, 'leftLabel', HUD_LEFT_LABEL);
    const leftChild = hudValue(hud, 'childLeftMap', HUD_CHILD_LEFT_MAP);
    ops.push(...anchoredImageOps(pick(ui, leftChild), label.x, label.y, label.anchor));
  }
  // Center strip clips (W<=240 branch): source (sx,0,w,12) of the
  // touch strip to (dx,398) anchor 0x0c (top = 398-12).
  const clipH = hudValue(hud, 'centerClipH', HUD_CENTER_CLIP_H);
  const clipTop = hudValue(hud, 'centerClipY', HUD_CENTER_CLIP_Y) - clipH;
  for (const clip of hudValue(hud, 'centerClips', HUD_CENTER_CLIPS)) {
    if (touch) {
      ops.push(opBlitScreenClip(touch, clip.dx, clipTop, { x: clip.sx, y: 0, w: clip.w, h: clipH }));
    }
  }
  const rightLabel = hudValue(hud, 'rightLabel', HUD_RIGHT_LABEL);
  const rightChild = hudValue(hud, 'childRightMenu', HUD_CHILD_RIGHT_MENU);
  ops.push(...anchoredImageOps(pick(ui, rightChild), rightLabel.x, rightLabel.y, rightLabel.anchor));
  return makeList('rop1', 'planHudFullBottomDrawList', ops);
}

/** EventMgr framed-text right label (EventMgr_drawTextFrame):
 *  'menu' reuses the right rounded backing + child2 MENU CLR
 *  (GameFrame_drawGameRBack), 'skip' the same backing + child5 SKIP
 *  (GameFrame_drawGameSkip). No left/center controls here. */
/**
 * @param {any} kind
 * @param {any} ui
 * @param {any} hud
 * @returns {any}
 */
export function planHudTextRightDrawList(kind, ui, hud = ROP1_HUD_DESCRIPTOR) {
  if (pick(hud, 'id') === 2) return makeList('rop1', 'planHudTextRightDrawList', []);
  const ops = [...backingOps(rightBackingRows())];
  const isMenu = kind === 'menu';
  const label = isMenu
    ? hudValue(hud, 'rightLabel', HUD_RIGHT_LABEL)
    : hudValue(hud, 'skipLabel', HUD_SKIP_LABEL);
  const child = isMenu
    ? hudValue(hud, 'childRightMenu', HUD_CHILD_RIGHT_MENU)
    : hudValue(hud, 'childSkip', HUD_CHILD_SKIP);
  ops.push(...anchoredImageOps(pick(ui, child), label.x, label.y, label.anchor));
  return makeList('rop1', 'planHudTextRightDrawList', ops);
}

/* ------------------------------------------------------------- title banner */
