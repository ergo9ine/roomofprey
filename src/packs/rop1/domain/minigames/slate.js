// @ts-check
/**
 * Bounded native ID3 slate visual model (pure, browser-safe, no DOM).
 *
 * Native contract (minigame1-native-visual-disassembly.txt):
 * - MiniGame_Render ID3 path 0x55574..0x55724: Gbm_DrawGbmImg image2 at
 *   (60,127); loop i=0..2 draws image 3+2i at (60+x[i],127+y[i]) only
 *   when i != selected (0x555b8..0x5562c), then draws the selected layer
 *   with image 4+2*sel LAST (0x55630..0x5565c); then three 7x7 selector
 *   boxes image0 (unselected) at (62+9i, 262) and image1 at the selected
 *   slot (0x55660..0x5571c); then GMenuFrame_drawCancel (c/RPT1[9] 20x20
 *   at (220,380)) (0x55720).
 * - Touch (MiniGame_checkTouchPoint 0x5317c..0x531f4, 0x5349c..0x534e0,
 *   0x5354c..0x53594): boxes at (baseX+2/11/20, baseY+135, 7x7) select
 *   layers; any other touch inside the picture sets the selected layer's
 *   x=(touchX-baseX-w/2), y=(touchY-baseY-h/2) clamped to [0,limit]
 *   (0x5364c..0x53758); cancel zone -> KeyPressed(-16) -> ExitMiniGame(0)
 *   (0x533f0..0x53414, KeyProc 0x54c20).
 * - Direction held >500ms moves 3 units (MiniGame_Sla_Move 0x52df8).
 *
 * Rules (positions, limits, selection) stay in session.js.
 */

import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

/** Logical picture base (native 120x146 GBM image2 at (60,127)). */
export const SLATE_BASE_X = 60;
export const SLATE_BASE_Y = 127;
export const SLATE_BASE_W = 120;
export const SLATE_BASE_H = 146;

/** Selector box geometry: 7x7 at (62+9i, 262) = (baseX+2+9i, baseY+135). */
export const SLATE_BOX_W = 7;
export const SLATE_BOX_H = 7;
export const SLATE_BOX_Y = 262;
export const SLATE_BOX_X0 = 62;
export const SLATE_BOX_DX = 9;

/** Cancel art (c/RPT1 child 9, 20x20) at (220,380). */
export const SLATE_CANCEL_ART = Object.freeze({ asset: 'c/RPT1', child: 9, x: 220, y: 380 });

/** Cancel touch zone (native cancel path 0x533f0..0x53414). */
export const SLATE_CANCEL_ZONE = Object.freeze({ x: 188, y: 368, w: 50, h: 30 });

export const SLATE_RECORD = 'i/_IMG_M_3';
export const SLATE_BASE_CHILD = 2;
export const SLATE_BOX_OFF_CHILD = 0;
export const SLATE_BOX_ON_CHILD = 1;

/** Layer image index for layer i when unselected (3+2i) / selected (4+2i). @param {number} layer @param {number} selected */
export function slateLayerChild(layer, selected) {
  if (!Number.isInteger(layer) || layer < 0 || layer > 2) {
    throw new RangeError(`slate visual: layer must be 0..2, got ${layer}`);
  }
  return layer === selected ? 4 + 2 * layer : 3 + 2 * layer;
}

/** Selector-box rect for layer i. @param {number} layer */
export function slateBoxRect(layer) {
  if (!Number.isInteger(layer) || layer < 0 || layer > 2) {
    throw new RangeError(`slate visual: layer must be 0..2, got ${layer}`);
  }
  return {
    x: SLATE_BOX_X0 + SLATE_BOX_DX * layer,
    y: SLATE_BOX_Y,
    w: SLATE_BOX_W,
    h: SLATE_BOX_H,
  };
}

/** @param {number} x @param {number} y @param {any} r @param {boolean} inclusive */
function slateInRect(x, y, r, inclusive) {
  // Approved ROP1-B131 (S14-02, round 14): the APK uses inclusive upper bounds zx+w/zy+h (MainFrame_isPointInZone 0x4db3c); the port compares with strict upper bounds (x < r.x + r.w, y < r.y + r.h) so zones match their drawn art.
  if (inclusive) return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** @param {number} x @param {number} y @param {boolean} inclusive */
function slateInPicture(x, y, inclusive) {
  // Approved ROP1-B131 (S14-02, round 14): the APK uses inclusive upper bounds (MiniGame_checkTouchRegion 0x52cb4..0x52cf4); the port compares with strict upper bounds (x < SLATE_BASE_X + SLATE_BASE_W, y < SLATE_BASE_Y + SLATE_BASE_H).
  if (inclusive) {
    return x >= SLATE_BASE_X && x <= SLATE_BASE_X + SLATE_BASE_W
      && y >= SLATE_BASE_Y && y <= SLATE_BASE_Y + SLATE_BASE_H;
  }
  return x >= SLATE_BASE_X && x < SLATE_BASE_X + SLATE_BASE_W
    && y >= SLATE_BASE_Y && y < SLATE_BASE_Y + SLATE_BASE_H;
}

/** @param {number} x @param {number} y @param {boolean} inclusive */
function computeSlateHit(x, y, inclusive) {
  if (slateInRect(x, y, SLATE_CANCEL_ZONE, inclusive)) return { kind: 'cancel' };
  for (let i = 0; i < 3; i += 1) {
    if (slateInRect(x, y, slateBoxRect(i), inclusive)) return { kind: 'select', layer: i };
  }
  if (slateInPicture(x, y, inclusive)) return { kind: 'move' };
  return null;
}

/** @param {any} hit */
function slateHitKey(hit) {
  if (hit === null) return '';
  return [hit.kind, hit.layer ?? ''].join(':');
}

/**
 * Map one logical-screen point to a slate action (native touch zones):
 * cancel zone -> { kind:'cancel' }; selector boxes -> { kind:'select',
 * layer }; any other touch inside the picture -> { kind:'move' };
 * otherwise null. Optional PatchPolicy replays the native inclusive bounds
 * when ROP1-B131 is disabled.
 */
/** @param {number} x @param {number} y @param {any} [policy] */
export function slateHitFromPoint(x, y, policy = null) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  const strict = effectivePolicy.isEnabled('ROP1-B131');
  const hit = computeSlateHit(x, y, !strict);
  if (strict && slateHitKey(computeSlateHit(x, y, true)) !== slateHitKey(hit)) {
    effectivePolicy.patchFired({ id: 'ROP1-B131', site: 'minigames.slate.hitBounds', detail: { x, y, hit } });
  }
  return hit;
}

/**
 * Absolute center positioning (native 0x5364c..0x53758): the selected
 * layer's top-left becomes (touchX-baseX-w/2, touchY-baseY-h/2),
 * clamped independently to [0,limit]. All integers; halves round down.
 */
/** @param {any} args */
export function slateAbsolutePos({ touchX, touchY, layerW, layerH, limit }) {
  for (const [k, v] of [['touchX', touchX], ['touchY', touchY], ['layerW', layerW], ['layerH', layerH]]) {
    if (!Number.isFinite(v)) throw new TypeError(`slate visual: ${k} must be finite`);
  }
  if (!limit || !Number.isInteger(limit.x) || !Number.isInteger(limit.y)) {
    throw new TypeError('slate visual: limit {x,y} integers required');
  }
  const rawX = Math.floor(touchX - SLATE_BASE_X) - Math.floor(layerW / 2);
  const rawY = Math.floor(touchY - SLATE_BASE_Y) - Math.floor(layerH / 2);
  return {
    x: Math.min(limit.x, Math.max(0, rawX)),
    y: Math.min(limit.y, Math.max(0, rawY)),
  };
}

/**
 * Ordered pure draw list for one ID3 frame (native 0x55574..0x55724):
 * base image2, unselected layers 3+2i at (60+x,127+y), the selected
 * layer 4+2*sel LAST, selector boxes image0/image1 at (62+9i,262),
 * and the cancel art c/RPT1[9] at (220,380). `positions` are the
 * session [{x,y}] layer origins; art is the caller's decoded child
 * images (index = child id) used only for sizes, never mutated.
 */
/** @param {any} args */
export function buildSlateDrawList({ positions, selectedLayer }) {
  if (!Array.isArray(positions) || positions.length !== 3
    || !positions.every((p) => p && Number.isInteger(p.x) && Number.isInteger(p.y))) {
    throw new TypeError('slate visual: positions must be 3x integer {x,y}');
  }
  if (!Number.isInteger(selectedLayer) || selectedLayer < 0 || selectedLayer > 2) {
    throw new RangeError(`slate visual: selectedLayer must be 0..2, got ${selectedLayer}`);
  }
  const layers = [];
  for (let i = 0; i < 3; i += 1) {
    if (i === selectedLayer) continue;
    layers.push({
      layer: i,
      asset: SLATE_RECORD,
      child: 3 + 2 * i,
      x: SLATE_BASE_X + positions[i].x,
      y: SLATE_BASE_Y + positions[i].y,
      selected: false,
    });
  }
  layers.push({
    layer: selectedLayer,
    asset: SLATE_RECORD,
    child: 4 + 2 * selectedLayer,
    x: SLATE_BASE_X + positions[selectedLayer].x,
    y: SLATE_BASE_Y + positions[selectedLayer].y,
    selected: true,
  });
  const boxes = [0, 1, 2].map((i) => ({
    layer: i,
    asset: SLATE_RECORD,
    child: i === selectedLayer ? SLATE_BOX_ON_CHILD : SLATE_BOX_OFF_CHILD,
    x: SLATE_BOX_X0 + SLATE_BOX_DX * i,
    y: SLATE_BOX_Y,
  }));
  return {
    base: { asset: SLATE_RECORD, child: SLATE_BASE_CHILD, x: SLATE_BASE_X, y: SLATE_BASE_Y },
    layers,
    boxes,
    cancel: { ...SLATE_CANCEL_ART },
  };
}
