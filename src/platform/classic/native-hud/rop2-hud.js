// @ts-check
/** Pack-2 HUD band/situ/badge/drawUI plans and live zones. */
import { applyAnchor } from '../../primitives/anchors.js';
import { ROP2_HUD_ACTOR_BADGE, ROP2_HUD_BAND_FILL, ROP2_HUD_IDLE_ZONES, ROP2_HUD_QUICK_ROW, ROP2_HUD_SITU, ROP2_HUD_SPACE_STRIP } from './rop2-constants.js';

/** The LIVE band words (GameFrame_drawUIBack kind2 @ 0x4446c-0x444a0):
 *  fill (0, lcdH-9, lcdW, 9) alpha 0x50 rgb 0x0e110c.
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudBandFill(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 9) {
    throw new RangeError(`rop2 hud: live integer lcd words required (lcdH>9 for the band), got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({ x: 0, y: lcdH - 9, w: lcdW, h: 9, alpha: ROP2_HUD_BAND_FILL.alpha, rgb: ROP2_HUD_BAND_FILL.rgb, rgb256: ROP2_HUD_BAND_FILL.rgb256 });
}

/**
 * MENU label position from the live words: (W-2, H-8) anchor 0x21.
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudMenuLabelAt(lcdW, lcdH) {
  const band = rop2HudBandFill(lcdW, lcdH);
  return Object.freeze({ child: 12, x: lcdW - 2, y: band.y + 1, anchor: 0x21 });
}

/**
 * The LIVE quick-row origin: x0 = (lcdW>>1)-0x44, y = lcdH-0x1c.
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudQuickRow(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 28) {
    throw new RangeError(`rop2 hud: live integer lcd words required (lcdH>28 for the quick row), got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({
    ...ROP2_HUD_QUICK_ROW,
    x0: (lcdW >> 1) - 0x44,
    y: lcdH - 0x1c,
  });
}

/**
 * Letterbox bars from the live words (full-width 50px at y=0 and y=H-50).
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudLetterboxBands(lcdW, lcdH) {
  const b1 = rop2HudBandFill(lcdW, lcdH); // validates the words
  if (lcdH <= 50) throw new RangeError(`rop2 hud: live lcdH must exceed 50 for the letterbox bars, got ${String(lcdH)} (never bake the display)`);
  return Object.freeze([
    Object.freeze({ x: 0, y: 0, w: b1.w, h: 50 }),
    Object.freeze({ x: 0, y: lcdH - 50, w: b1.w, h: 50 }),
  ]);
}

/** The strip alpha byte from _iSpaceFrm: (-40*frm - 1) & 0xff (mul by
 *  `mvn r2,#0x27` = -40, `sub r3,r3,#1`, `and #0xff`). frm 0 -> 255.
 * @param {any} spaceFrm
 * @returns {number}
 */
export function rop2HudSpaceAlpha255(spaceFrm) {
  const frm = Number.isInteger(spaceFrm) ? spaceFrm & 0xff : 0;
  return ((-40 * frm) - 1) & 0xff;
}

export function createRoP2SituState() {
  return { mode: 0, slide: 0, dots: 0, on: 0 };
}

/**
 * GameFrame_setSituDraw @ 0x43298. Mutates and returns `s`.
 * @param {any} s
 * @param {any} v
 * @returns {any}
 */
export function rop2SituSetDraw(s, v) {
  s.on = v !== 0 ? 1 : 0;
  if (v === 0) { s.mode = 0; s.slide = ROP2_HUD_SITU.slideFrames; return s; }
  if (s.mode !== 0) s.slide = ROP2_HUD_SITU.slideFrames;
  s.mode = 1;
  return s;
}

/** GameFrame_checkSitu @ 0x4356c for one GameFrame_Process frame;
 *  `mainCounter` = the MainFrame frame counter AFTER this frame's ++.
 * @param {any} s
 * @param {number} mainCounter
 * @returns {any}
 */
export function rop2SituCheck(s, mainCounter) {
  if (s.mode === 1) {
    if (s.slide === 0) { s.mode = 2; s.dots = 0; return s; }
    s.slide = (s.slide - 1) & 0xff;
    if (s.slide === 0) s.mode = 2;
    s.dots = 0;
  } else if (s.mode === 2 && (mainCounter & ROP2_HUD_SITU.dotPeriodMask) === 0) {
    s.dots = (s.dots + 1) & 0xff;
  }
  return s;
}

/**
 * drawGameSituation as ordered draws on the LIVE words (null = hidden).
 * @param {any} s
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2SituDrawPlan(s, lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH)) {
    throw new RangeError(`rop2 hud: the situ badge needs the LIVE integer lcd words, got ${String(lcdW)}x${String(lcdH)}`);
  }
  if (!s || s.mode === 0) return null;
  const k = ROP2_HUD_SITU;
  const x = (-3 * s.slide) | 0; // rsb r0,r0,#0 of [8]*3 @ 0x44b88-0x44b8c
  const y = lcdH + k.dy;
  const dotCount = s.on !== 0 ? (s.dots & 3) : 0;
  return Object.freeze({
    back: Object.freeze({ x, y: y + k.back.dy, w: k.back.w, h: k.back.h, alphaPct: (90 - 10 * s.slide) & 0xff, rgb: k.back.rgb }),
    icon: Object.freeze({ child: k.child, x: x + k.icon.dx, y, anchor: k.icon.anchor }),
    dots: Object.freeze(Array.from({ length: dotCount }, (unused, i) => Object.freeze({
      x: x + k.dot.dx + k.dot.pitch * i, y: y + k.dot.dy, w: k.dot.size, h: k.dot.size, rgb: k.dot.rgb,
    }))),
  });
}

/**
 * @param {any} game
 */
export function rop2ActorBadgePlan(game) {
  if (!game || typeof game !== 'object') return null;
  const s8 = (/** @type {any} */ v) => (((Number(v) | 0) & 0xff) << 24) >> 24;
  const actor = s8(game.useDataChar);
  if (actor === s8(game.heroChar)) return null; // getCurUserIsHero -> drawUIBack returns @ 0x444d8
  const b = ROP2_HUD_ACTOR_BADGE;
  return Object.freeze({
    actor,
    icon: Object.freeze({ child: b.child, x: b.x + b.icon.dx, y: b.y + b.icon.dy, anchor: b.icon.anchor }),
    name: Object.freeze({ x: b.x + b.name.dx, y: b.y + b.name.dy, color: b.name.color }),
  });
}

/** GameFrame_drawUI @ 0x42b0c as ordered draws from the LIVE words: the
 *  bottom bar (0, H-0x32, W, 0x32) @ 0x42b60, the top bar (0, 0, W, 0x32)
 *  at 0x42b7c (both black DM_FillRectRGB), then the top strip and the
 *  vertically mirrored bottom strip. At or below H = 300 the whole call is a
 *  no-op (@ 0x42b2c). `strip` = the decoded i/IMG_SPACE child box.
 * @param {number} lcdW
 * @param {number} lcdH
 * @param {any} [opts]
 */
export function rop2HudDrawUIPlan(lcdW, lcdH, opts = {}) {
  const { spaceFrm = 0, strip = { w: ROP2_HUD_SPACE_STRIP.w, h: ROP2_HUD_SPACE_STRIP.h } } = opts;
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 0) {
    throw new RangeError(`rop2 hud: drawUI needs the LIVE integer lcd words, got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  const s = ROP2_HUD_SPACE_STRIP;
  if (lcdH <= s.minLcdH) return Object.freeze({ skipped: true, bars: Object.freeze([]), strips: Object.freeze([]) });
  const cx = lcdW >> 1; // _lcdG[0x48]
  const alpha255 = rop2HudSpaceAlpha255(spaceFrm);
  const [tx, ty] = applyAnchor(cx, s.barH - strip.h, strip.w, strip.h, s.anchor);
  const [bx, by] = applyAnchor(cx, lcdH - s.barH, strip.w, strip.h, s.anchor);
  return Object.freeze({
    skipped: false,
    bars: Object.freeze([
      Object.freeze({ x: 0, y: lcdH - s.barH, w: lcdW, h: s.barH, rgb: '#000000' }),
      Object.freeze({ x: 0, y: 0, w: lcdW, h: s.barH, rgb: '#000000' }),
    ]),
    strips: Object.freeze([
      Object.freeze({ x: tx, y: ty, w: strip.w, h: strip.h, vflip: false, alpha255 }),
      Object.freeze({ x: bx, y: by, w: strip.w, h: strip.h, vflip: true, alpha255 }),
    ]),
  });
}

/** Live RoP2 idle bottom hit zones (GameFrame_selectQuickMenu @ 0x42cbc &
 *  GameFrame_checkTouchPoint @ 0x42e5c), returning ROP2_HUD_IDLE_ZONES at 240x400.
 * @param {number} [lcdW]
 * @param {number} [lcdH]
 */
export function rop2HudIdleZones(lcdW = 240, lcdH = 400) {
  const w = lcdW | 0;
  const h = lcdH | 0;
  if (w === 240 && h === 400) return ROP2_HUD_IDLE_ZONES;
  const cx = w >> 1;
  const qx0 = cx - 0x4b; // (CX - 0x44) - 7
  const qy0 = h - 35; // (H - 0x1c) - 7
  const qy1 = h - 5;
  const quickKeys = [
    { key: '1', action: 'cursor-reset' },
    { key: '3', action: 'item-menu' },
    { key: '7', action: 'short-menu' },
    { key: '9', action: 'short-menu' },
    { key: '0', action: 'quicksave' },
  ];
  return Object.freeze([
    ...quickKeys.map((entry, i) => ({
      x0: qx0 + i * 30, x1: qx0 + (i + 1) * 30, y0: qy0, y1: qy1, ...entry,
    })),
    { x0: 0, x1: 27, y0: h - 16, y1: h, key: '*', action: 'situ-event', situGated: true },
    { x0: w - 40, x1: w, y0: h - 16, y1: h, key: 'CLR', action: 'notebook' },
  ]);
}

/** Event-owner softkey zones (EventMgr_checkTouchPoint 0x39b04 →
 *  MainFrame_checkPointSoftKey 0x5bb2c, @ 0x5baa0-0x5babc): the rects are
 *  _lcdG-DERIVED — SoftKey2 x0=W-42, y0=H-17, w=40, h=15 (numerically
 *  RoP1-identical); pass the LIVE device words (sweep-dialogue-select D4).
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudEventZones(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH)) {
    throw new RangeError(`rop2 hud: event zones need the LIVE integer lcd words, got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({
    right: Object.freeze({ x0: lcdW - 42, x1: lcdW - 2, y0: lcdH - 17, y1: lcdH - 2 }),
    left: Object.freeze({ x0: 0, x1: 40, y0: lcdH - 17, y1: lcdH - 2 }),
  });
}
