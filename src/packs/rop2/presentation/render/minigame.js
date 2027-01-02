// @ts-check
/* RoP2 (game pack 2) MINIGAME painter — the pure draw-plan mirroring
 *  `MiniGame_Render @0x68620`. No DOM, no host, no VM: it turns a slot-module
 *  state into an ordered plan, validates art fail-closed, and replays the plan
 *  through a canvas 2D context. Same shape as the proven
 *  `src/render/rop2/menu.js`: frozen geometry tables + validator + painter.
 *
 *  Native frame order (contract §RENDER_ORDER, cited to 0x6867c..0x687f0):
 *   1 FillRectRGB(0,0,_lcdG+0x4c,_lcdG+0x4e, black)                0x6867c..0x68690
 *   2 DM_DrawImage(room mt backdrop ctx+0x20 @ (ox,oy), flag 0x12) 0x68694..0x686c4
 *   3 FillRectAlphaRGB(0,0,lcdW,lcdH, alpha 0x50)                   0x686c8..0x686ec
 *   4 GameFrame_drawUI (black letterbox bars + i/IMG_SPACE icon pair) 0x686f0
 *   5 if backImgIdx != −1: DrawImage(imb ctx+0x10 @ (ox,oy))       0x68708..0x68734
 *   6 per-slot renderer (slot module render ops, origin-relative)  0x68744..0x68774
 *   7 ctx[+4] == play → GameFrame_drawTimer(1) else DrawPopUp      0x6877c..0x687f0
 *  The black fill and the wash read the LIVE display words ([r6,#0x4c]/
 *  [r6,#0x4e] @0x6867c..0x68680 / 0x686c8..0x686cc): the plan takes them from
 *  `env.lcdW`/`env.lcdH` and only falls back to the contract.MINIGAME_SCREEN
 *  reference words (audit painters-bake-240x400, F3).
 *  (spec-minigames README's "240×80 band at alpha 0x12" is refuted: the wash is
 *  full-screen at 0x50 — 0x686e0 `mov ip,#0x50` — and 0x12 is the DrawImage
 *  flag at 0x68678.)
 *
 *  (ox,oy) is the constant contract.MINIGAME_ORIGIN (120,200) for EVERY slot
 *  (_resolved-unknowns.md §minigame-ctx-geometry: DM_Initialize @0x37e6c/0x37e64
 *  is the only writer of _lcdG+0x48/+0x4a; ElementPointXY @0x5bec8 does NOT
 *  publish an origin; the ctx+0/+2 "centring" @0x67a18 is a dead store). Both
 *  backdrops blit CENTRE-ANCHORED at that origin via flag 0x12, so the imb's
 *  (33,97) top-left falls out of the anchor, not a per-slot origin.
 */
import {
  renderMiniGame,
  previewMiniGameFrame,
  describeSlot } from '../../application/minigames/index.js';
import {
  POPUP,
  WASH_ALPHA_PCT,
  DRAW_FLAG_0x12,
  ART_CHILD_SIZES,
  MINIGAME_ORIGIN,
  MINIGAME_SCREEN,
  imbRecord,
  roomBackRecord,
  displaySeconds,
  setPopup,
  } from '../../domain/minigames/contract.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js'; // RoP2 GM_CalcAnchor is byte-identical to RoP1 (§popup-gbm-anchors)
import { drawSpriteCell,
  resolveDrawnCell } from './sprite.js';
import { paintWidePartOp,
  effectBlendTableValue } from './effects.js';
import { assertAlphaPct,
  alphaFraction,
} from '../../../../platform/primitives/alpha-domains.js';
import { roP2TimerReadout, planTimerHud } from './room.js';
import { rop2HudSpaceAlpha255 } from '../../../../platform/classic/native-hud.js'; // the shared _iSpaceFrm alpha (-40*frm-1)&0xff
import { rope2TextWidth, rope2LineCount } from './text.js';
import { paintRoP2PopupFrameStyle1 } from './title.js';
import { dmFillRectRGB, dmFillRectAlphaRGB, dmFillRectBlendingRGB, dmFillRoundRectRGB, dmDrawRectRGB, rop2Fb565 } from './prim565.js';
import { blitRop2Image, blitRop2SpritePart } from './rop2-draw.js';
import { fbClipBounds565 } from '../../../../platform/primitives/rgb565.js';

/**
 * @typedef {Record<string, any>} MiniDrawOp
 * @typedef {Record<string, any>} MiniPlan
 * @typedef {Record<string, any>} MiniAssets
 * @typedef {Record<string, any>} MiniEnv
 * @typedef {Record<string, any>} MiniRun
 *
 * @typedef {object} EffectBlitSpec
 * @property {number} sx
 * @property {number} sy
 * @property {number} w
 * @property {number} h
 * @property {number} left
 * @property {number} top
 * @property {number} blend
 * @property {number} alpha255
 * @property {number} mirror
 * @property {number} rot
 *
 * @typedef {object} EffectBlitOptions
 * @property {number} [sx]
 * @property {number} [sy]
 * @property {number} [w]
 * @property {number} [h]
 * @property {number} left
 * @property {number} top
 * @property {number} [blend]
 * @property {number} [alpha255]
 * @property {number} [mirror]
 * @property {number} [rot]
 */

/* MiniGame_Render 0x686e0 `mov ip,#0x50` → DM_FillRectAlphaRGB @0x33d14 is a
 *  PERCENT slot (inlined ×255/100 divide 0x33d64..0x33de0, no clamp —
 *  _alpha-scales.md): the wash is 80% black. The value and its domain live in
 *  ONE place: contract.WASH_ALPHA_PCT (= 0x50, percent); the canvas fraction is
 *  always resolved through alphaFraction(op) from the FIELD NAME. */

/** The ONE alpha reader in this painter: returns the canvas fraction from the
 *  op's `*Pct`/`*255` field via the shared guard, or 1 when the op carries no
 *  alpha field (the native primitive has no alpha slot: DM_FillRectRGB
 *  0x36abc, DM_DrawImageClip, Gbm_DrawGbmImg). A bare legacy `alpha` field
 *  hits no name match and silently defaults — the tests pin that such fields
 *  are GONE from every emitted op.
 * @param {MiniDrawOp} d
 * @returns {number} */
function alphaOf(d) {
  return Object.keys(d).some((k) => (k.endsWith('Pct') || k.endsWith('255')) && d[k] != null)
    ? alphaFraction(d, `rop2 minigame op ${d.op}`)
    : 1;
}

/** @type {(color: any) => string} */
const rgbHex = (color) => {
  const n = Number.isInteger(color) ? color : 0xffffff;
  return `#${((n >> 16) & 255).toString(16).padStart(2, '0')}${((n >> 8) & 255).toString(16).padStart(2, '0')}${(n & 255).toString(16).padStart(2, '0')}`;
};

/* MiniGame_DrawPopUp @0x6573c frozen card geometry.
 *  Frame: MenuFrame_drawPopupFrame_XYWH(0, y, lcdW, h, mode 1, alpha% 0x50)
 *  (0x65818 `str r6(=1),[sp]` / 0x65810 `str ip(=0x50),[sp,#4]`) — the shared
 *  style-1 band frame (title.js paintRoP2PopupFrameStyle1).
 *  intro (popup 0): y = oy−0x5c (0x657c8), h 0xb9 (0x657b8);
 *  result (1|2):    y = oy−0x24 (0x65a44), h 0x3d (0x65a34).
 *  For BOTH, title y = y+0x11 and divider y = y+0x1e (0x657d0 `add ip,r1,
 *  #0x110000` / 0x657d4 `add r0,ip,#0xd0000`) — intro oy−0x4b / oy−0x3e,
 *  result oy−0x13 / oy−6 (the old result pair −0x1e/−0x18 was not derived
 *  from these instructions).
 *  Title: HF_SetColor(0xb67f4f) + HF_DrawTextAnchorH(ox, titleY, mode 1).
 *  Divider (0x65880..0x658d8, colour 0x343434): FillRect(ox−0x32, dY, 1, 3),
 *  FillRect(ox−0x31, dY+1, 0x61, 1), FillRect(ox+0x30, dY, 1, 3).
 *  intro body: HF_SetColor(0xab9576) + HF_DrawTextAnchorH2(ox, dY+0x14, wrap
 *  0x8c, mode 1) of text base+1 (0x658f0..0x65960), then white
 *  HF_DrawTextAnchorH2(ox, dY+0x14+10+lines·(HEIGHT_HAN+5), 0x8c) of base+2
 *  (lines = HF_GetLineCount(base+1, 0x8c) @0x65988; 0x659a4..0x659b0) and
 *  EventMgr_drawDnArrow(lcdW−0x14, oy+0x4d) (0x65adc..0x65ae8).
 *  result body: white HF_DrawTextAnchorH(ox, dY+6, mode 1) of base+3 (win) /
 *  base+4 (loss) (0x65a4c..0x65b90), arrow at (lcdW−0x14, oy+0xb). */
export const ROP2_MINI_POPUP = Object.freeze({
  titleRgb: '#b67f4f', bodyRgb: '#ffffff', introBodyRgb: '#ab9576', dividerRgb: '#343434', wrapW: 0x8c,
  lineStep: 11 + 5, // HEIGHT_HAN (0xa18ec = 11, onStartApp 0x2e6c8) + 5 (0x659ac)
  intro: Object.freeze({ x: 0, yRel: -0x5c, w: 240, h: 0xb9, alphaPct: 0x50, titleYRel: -0x4b, dividerYRel: -0x3e, bodyDy: 0x14, body2Dy: 10, arrowYRel: 0x4d }), // alphaPct PERCENT — drawPopupFrame_XYWH 0x62520 slot is 0..100 (0x657fc mov ip,#0x50 = 80%)
  result: Object.freeze({ x: 0, yRel: -0x24, w: 240, h: 0x3d, alphaPct: 0x50, titleYRel: -0x13, dividerYRel: -0x06, bodyDy: 6, arrowYRel: 0x0b }),
  divider: Object.freeze([
    Object.freeze({ dx: -0x32, dy: 0, w: 1, h: 3 }),
    Object.freeze({ dx: -0x31, dy: 1, w: 0x61, h: 1 }),
    Object.freeze({ dx: 0x30, dy: 0, w: 1, h: 3 }),
  ]),
  /* EventMgr_drawDnArrow @0x39ec4: i/IMG_GUI (_cGUIImage) child 0xe at x+4
   *  then 0xd at x, anchor 9, only while MainFrame[0] % 10 ≤ 4 (0x39efc). */
  arrow: Object.freeze({ record: 'i/IMG_GUI', glowChild: 0x0e, glowDx: 4, baseChild: 0x0d, anchor: 0x09, xFromRight: 0x14, blinkMod: 10, blinkVisibleMax: 4 }),
});

/** Balance art: i/IMG_MINI_06 child 1 (204×12) is the 17-frame countdown
 *  GAUGE clip and child 0 the 7×7 cursor (balance.js emits both); the two
 *  40×24 arrow buttons ARE i/IMG_MINI_06_T (child 0/1). */

/** Digi Press(0x64)/Press(0x65) = the OK/CLR button flashes, RESOLVED
 *  (Digi_Render 0x67714..0x67750 → DIGI_PRESS_GEOMETRY.ok()/.clr()): child 5
 *  25×14 @ (ox+0x0a, oy+0x36) and child 4 20×11 @ (ox−0x0d, oy+0x38), anchor 9
 *  TOP-LEFT — coinciding exactly with their checkTouchPoint zones (0x64668/
 *  0x6469c). Fallback for bare-digit flash ops; the module's own ops carry the
 *  fields directly (single source of truth: digi.js DIGI_PRESS_GEOMETRY). */
export const DIGI_FLAG_FLASH = Object.freeze({
  0x64: Object.freeze({ src: 'i/IMG_MINI_02', child: 5, x: 0x0a, y: 0x36, anchor: 0x09, mirror: 0x10, rot: 0 }),
  0x65: Object.freeze({ src: 'i/IMG_MINI_02', child: 4, x: -0x0d, y: 0x38, anchor: 0x09, mirror: 0x10, rot: 0 }),
});

/** i/IMG_STIMER (1 child, 77×9) = eleven 7×9 cells (width/11, 0x669a8):
 *  the timed renderers emit the tens/ones/cell-10 clips themselves
 *  (contract stimerDigitOps). Sprite record → atlas bindings: */
const SPRITE_ATLAS = Object.freeze({
  's/SPR_MINI_00_0': 'i/IMG_MINI_00_0',
  's/SPR_MINI_04_0': 'i/IMG_MINI_04_0',
});

/* GameFrame_drawUI @0x42b0c (MiniGame_Render step 4 @0x686f0): early-returns
 *  while lcdH ≤ 300 (@0x42b2c `cmp r2,#0x12c0000 / ble`), then paints
 *  FillRectRGB bottom (0, lcdH−0x32, lcdW, 0x32, black) @0x42b34..0x42b60 and
 *  top (0, 0, lcdW, 0x32, black) @0x42b64..0x42b7c (live [r4,#0x4c]/#0x4e
 *  words), then the i/IMG_SPACE strip ONCE in the top bar (@0x42be8..0x42c10:
 *  x = [r4,#0x48] half-width, y = 0x32 − u16(GF+4) = the art's own height,
 *  anchor 0x11, effect-mirror byte 0x10) and ONCE V-mIRRORED in the bottom bar
 *  (@0x42c14..0x42c7c: y = [sp,#0x34] = lcdH−0x32, mirror byte 4 = vertical).
 *  The alpha slot is `(255 − 40·n) & 0xff` from the shared flash counter
 *  _iSpaceFrm (@0x42ba0..0x42bb8, decremented @0x42c80..0x42c90): the .bss
 *  starts 0 → the steady frame is fully opaque; the host feeds the live
 *  counter through env.spaceFrm (describeRoP2MinigameDraw) and steps it once
 *  per painted HUD frame. i/IMG_SPACE is host-owned art (GameFrame_loadRes
 *  @0x44ce8 loads it under the SAME H>300 guard): the painter DEGRADES
 *  silently when the bank is absent (like the font), because MiniGame_Render
 *  never fails the frame without it. */
export const ROP2_MINI_HUD = Object.freeze({
  cite: 'GameFrame_drawUI @0x42b0c, called by MiniGame_Render @0x686f0',
  minLcdH: 300, // @0x42b2c — drawUI paints NOTHING at or below this height
  bandH: 0x32, // the letterbox bars' height
  iconRecord: 'i/IMG_SPACE', // 240×24 (manifest record 91) — the strip is the icon
  iconAnchor: 0x11, // @0x42bc4/0x42c34 str ip — bit 0x10 centre-X, no vertical bit
  iconMirrorTop: 0x10, // @0x42bc8 identity
  iconMirrorBottom: 0x04, // @0x42c24 `mov r2,#4` — vertical flip (sprite.js mode table: 4=V, 8=H)
  iconAlpha255: 0xff, // the steady state (= the formula at frm 0; the live alpha rides the plan icons)
});

/**
 * Freeze the draw plan for one frame, from SLOT STATE ALONE (+ two art
 * indices the host resolved from op20/the origin room).
 * Origin is the constant MINIGAME_ORIGIN (120,200) for every slot (§ctx-geometry);
 * env.origin exists only for tests. Both backdrops are CENTRE-ANCHORED at that
 * origin via flag 0x12 (the (33,97) imb top-left falls out of the anchor, not
 * a per-slot origin).
 * state: live slot state (createMiniGame output)
 * env: { backImgIdx: signed byte, mapBackImgIdx: int|null,
 *                texts?: {entries: {tMiniBase+n: string}}, origin?: {ox,oy},
 *                lcdW?/lcdH?: the LIVE _lcdG display words (fallback = the
 *                MINIGAME_SCREEN reference — the reference device, never baked
 *                into the fills),
 *                roomTimer?: {remainMs, showY} | null — the host's chapter
 *                clock + Map showY EXACTLY when the native guards pass
 *                (timer byte 0x45124, i/IMG_TIMER loaded 0x45140,
 *                limit≠0 0x4514c); the countdown then rides the play-tail
 *                op (GameFrame_drawTimer(1) 0x6879c..0x687a8),
 *                spaceFrm?: the live shared _iSpaceFrm counter (an accepted
 *                hotspot OK arms 4 0x30e2c; drawUI steps it 0x42c8c) — both
 *                strip icons ride at (-40*frm-1)&0xff (default 0 = steady 255),
 *                gameFrameCount?: the live MainFrame[0] word for the popup
 *                arrow blink (EventMgr_drawDnArrow 0x39ec4 %10<=4); falls
 *                back to the state's seeded frameCount when absent }
 * @param {any} state live slot state (createMiniGame output)
 * @param {MiniEnv} [env]
 * @returns {MiniPlan}
 */
export function describeRoP2MinigameDraw(state, env = {}) {
  if (!state || !Number.isInteger(state.slot)) throw new TypeError('rop2 minigame painter: state with integer slot required');
  const meta = describeSlot(state.slot);
  const origin = env.origin || MINIGAME_ORIGIN;
  // MiniGame_Render 0x6867c..0x68680/0x686c8..0x686cc and drawUI 0x42b24 read
  // the LIVE _lcdG words (+0x4c/+0x4e, DM_Initialize @0x37de8): the host
  // passes the canvas display words; the reference values only model the
  // device they were measured on (audit painters-bake-240x400, F3).
  const lcdW = Number.isInteger(env.lcdW) ? env.lcdW : MINIGAME_SCREEN.W;
  const lcdH = Number.isInteger(env.lcdH) ? env.lcdH : MINIGAME_SCREEN.H;
  const draws = [];

  draws.push({ op: 'blackFill', x: 0, y: 0, w: lcdW, h: lcdH, rgb: '#000000' });
  if (Number.isInteger(env.mapBackImgIdx)) {
    draws.push({ op: 'roomBack', src: roomBackRecord(env.mapBackImgIdx), ax: origin.ox, ay: origin.oy, anchor: DRAW_FLAG_0x12 });
  }
  draws.push({ op: 'wash', x: 0, y: 0, w: lcdW, h: lcdH, alphaPct: WASH_ALPHA_PCT, rgb: '#000000' }); // PERCENT — 0x686e0 (0x50 = 80%)
  const hudSkipped = lcdH <= ROP2_MINI_HUD.minLcdH; // @0x42b2c — the whole of drawUI
  // MiniGame_Render @0x686f0 runs the SAME drawUI: both strips share the one
  // live alpha from the shared _iSpaceFrm (@0x42ba0-0x42bb8 / @0x42c18-0x42c2c).
  const hudAlpha255 = rop2HudSpaceAlpha255(env.spaceFrm);
  draws.push({
    op: 'hud', skipped: hudSkipped,
    bars: hudSkipped ? [] : [
      { x: 0, y: lcdH - ROP2_MINI_HUD.bandH, w: lcdW, h: ROP2_MINI_HUD.bandH, rgb: '#000000' }, // bottom first @0x42b60
      { x: 0, y: 0, w: lcdW, h: ROP2_MINI_HUD.bandH, rgb: '#000000' },                            // top second @0x42b7c
    ],
    icons: hudSkipped ? [] : [
      { src: ROP2_MINI_HUD.iconRecord, child: 0, x: Math.floor(lcdW / 2), y: ROP2_MINI_HUD.bandH, anchor: ROP2_MINI_HUD.iconAnchor, mirror: ROP2_MINI_HUD.iconMirrorTop, alpha255: hudAlpha255, top: true }, // y resolved to 0x32 − img.height by the painter (@0x42bf8 rsb)
      { src: ROP2_MINI_HUD.iconRecord, child: 0, x: Math.floor(lcdW / 2), y: lcdH - ROP2_MINI_HUD.bandH, anchor: ROP2_MINI_HUD.iconAnchor, mirror: ROP2_MINI_HUD.iconMirrorBottom, alpha255: hudAlpha255 }, // @0x42c74 [sp,#0x34]
    ],
  }); // GameFrame_drawUI — frame-order step 4 @0x686f0
  const backImgIdx = /** @type {number} */ (Number.isInteger(env.backImgIdx) ? env.backImgIdx : -1);
  if (backImgIdx !== -1) draws.push({ op: 'imb', src: imbRecord(backImgIdx), ax: origin.ox, ay: origin.oy, anchor: DRAW_FLAG_0x12 });

  // Step 6: the per-slot renderer. After a tick the state carries exactly what
  // that frame drew; after a key (no frame yet) the NEXT frame is previewed on
  // a copy, and its post-renderer popup is what step 7 tests (0x6877c).
  let frameState = state;
  let content;
  let popup = state.popup;
  if (typeof env.renderFamily === 'function') {
    // The host's timed family runs only after the background/HUD have
    // actually painted. Each emitted op returns before its next mutation.
    draws.push({ op: 'family' }, { op: 'familyTail' });
  } else {
  if (Array.isArray(state.frameOps)) content = renderMiniGame(state);
  else { const pv = previewMiniGameFrame(state); content = pv.ops; frameState = pv.state; }
  for (const c of content) draws.push({ ...c, ox: origin.ox, oy: origin.oy });

  popup = frameState.popup;
  if (popup === POPUP.PLAY) {
    const rt = env.roomTimer;
    draws.push({
      op: 'roomTimer', record: 'i/IMG_TIMER', // GameFrame_drawTimer(1) — alarms off, same 8 cells as the room HUD
      cells: rt && Number.isFinite(rt.showY) && Number.isFinite(rt.remainMs)
        ? planTimerHud({ readout: roP2TimerReadout(rt.remainMs), showY: rt.showY, lcdW })
        : [],
      showY: rt?.showY ?? 20,
    });
  } else {
    // ANA-01: EventMgr_drawDnArrow @0x39ec4 samples the LIVE MainFrame[0],
    // not a per-mount counter — the host feeds it through env.gameFrameCount
    // (the seeded local count is the fallback for unhosted plans).
    const blinkCount = Number.isInteger(env.gameFrameCount) ? env.gameFrameCount : (frameState.frameCount ?? 0);
    draws.push(describeMiniPopup(popup, meta, origin, lcdW, env.texts?.entries, blinkCount));
  }
  }
  return {
    kind: 'rop2-minigame',
    slot: state.slot,
    family: state.family,
    popup,
    origin,
    backImgIdx,
    draws,
    state: frameState,
    meta,
    lcdW,
    texts: env.texts,
    gameFrameCount: env.gameFrameCount,
    sampleNow: env.sampleNow,
    onPopup: env.onPopup,
    pauseTimer: env.pauseTimer,
    onSfx: env.onSfx,
    onPreRoomTimer: env.onPreRoomTimer,
    onPostFamilyResult: env.onPostFamilyResult,
    env,
  };
}

/** MiniGame_DrawPopUp 0x6573c as one plan op (see ROP2_MINI_POPUP).
 * @param {any} popup
 * @param {any} meta
 * @param {{ox:number, oy:number}} origin
 * @param {number} lcdW
 * @param {any} entries
 * @param {number} frameCount
 * @returns {MiniDrawOp} */
function describeMiniPopup(popup, meta, origin, lcdW, entries, frameCount) {
  const P = ROP2_MINI_POPUP;
  const intro = popup === POPUP.INTRO;
  const card = intro ? P.intro : P.result;
  const at = (/** @type {number} */ i) => (entries ? entries[meta.tMiniBase + i] : undefined);
  const dividerY = origin.oy + card.dividerYRel;
  const bodies = [];
  if (intro) {
    const y1 = dividerY + card.bodyDy;
    const t1 = at(1);
    bodies.push({ text: t1, x: origin.ox, y: y1, color: P.introBodyRgb, mode: 'H2', wrap: P.wrapW });
    const lines = typeof t1 === 'string' && t1.length ? rope2LineCount(t1, P.wrapW) : 0; // HF_GetLineCount @0x65988
    bodies.push({ text: at(2), x: origin.ox, y: y1 + (/** @type {{body2Dy:number}} */ (card)).body2Dy + lines * P.lineStep, color: P.bodyRgb, mode: 'H2', wrap: P.wrapW });
  } else {
    bodies.push({ text: at(popup === POPUP.SUCCESS ? 3 : 4), x: origin.ox, y: dividerY + card.bodyDy, color: P.bodyRgb, mode: 'H' });
  }
  const blink = ((frameCount % P.arrow.blinkMod) + P.arrow.blinkMod) % P.arrow.blinkMod;
  return {
    op: 'popup', kind: popup, tMiniBase: meta.tMiniBase,
    x: card.x, y: origin.oy + card.yRel, w: lcdW, h: card.h, alphaPct: card.alphaPct,
    titleY: origin.oy + card.titleYRel, dividerY,
    title: { text: at(0), x: origin.ox, y: origin.oy + card.titleYRel, color: P.titleRgb, mode: 'H' },
    divider: P.divider.map((r) => ({ x: origin.ox + r.dx, y: dividerY + r.dy, w: r.w, h: r.h, rgb: P.dividerRgb })),
    bodies,
    body: bodies.map((b) => b.text),
    arrow: { record: P.arrow.record, x: lcdW - P.arrow.xFromRight, y: origin.oy + card.arrowYRel, visible: blink <= P.arrow.blinkVisibleMax },
  };
}

/** Ops validated against a bank child record (the op's child, else 0). */
const BANK_CHECK_OPS = new Set(['image', 'imageClip', 'effectImage', 'effectClip', 'cursor', 'finger']);

/**
 * @param {MiniDrawOp} d
 * @param {(name: string, child: number) => void} check
 * @returns {void}
 */
function checkPressFlashArt(d, check) {
  if (Number.isInteger(d.child)) check(d.src, d.child);
  else if ((/** @type {Record<string, any>} */ (DIGI_FLAG_FLASH))[d.digit]) { const f = (/** @type {Record<string, any>} */ (DIGI_FLAG_FLASH))[d.digit]; check(f.src, f.child); }
}

/**
 * @param {MiniDrawOp} d
 * @param {MiniAssets} assets
 * @param {string[]} missing
 * @returns {void}
 */
function checkSpriteArt(d, assets, missing) {
  if (!assets?.sprites?.[d.src]) missing.push(`sprite ${d.src}`);
  const atlas = (/** @type {Record<string, any>} */ (SPRITE_ATLAS))[d.src];
  if (atlas && !Array.isArray(assets?.spriteImages?.[atlas])) missing.push(`sprite images ${atlas}`);
}

/** Fail closed if ANY raster the plan paints is missing or the wrong numeric
 *  size (never fake art — RoP1 minigameAssets() discipline). `assets` =
 *  { banks/images: {record: [child...]}, sprites: {name: parsedRecord},
 *    spriteImages: {atlasName: [child...]}, texts: {'t/T_MINI': true} }.
 *  Sizes are checked against contract.ART_CHILD_SIZES (manifest numbers).
 * @param {MiniPlan} plan
 * @param {MiniAssets} assets
 * @returns {boolean}
 */
export function validateRoP2MinigameArt(plan, assets) {
  if (!plan || plan.kind !== 'rop2-minigame') throw new TypeError('rop2 minigame painter: plan required');
  const missing = [];
  const banks = assets?.images || assets?.banks || {};
  /** @type {(name: string, child: number, opts?: {require?: boolean}) => void} */
  const check = (name, child, { require = true } = {}) => {
    const sizes = /** @type {Record<string, any>} */ (ART_CHILD_SIZES)[name];
    const bank = banks[name];
    if (!Array.isArray(bank) || bank.length === 0) { if (sizes || require) missing.push(`bank ${name}`); return; }
    const img = bank[child];
    if (!img) { missing.push(`${name}[${child}]`); return; }
    if (sizes && sizes[child] && (img.width !== sizes[child][0] || img.height !== sizes[child][1])) {
      missing.push(`${name}[${child}] ${img.width}x${img.height} != ${sizes[child][0]}x${sizes[child][1]}`);
    }
  };
  for (const d of plan.draws) {
    if (BANK_CHECK_OPS.has(d.op)) check(d.src, Number.isInteger(d.child) ? d.child : 0);
    if (d.op === 'roomBack' || d.op === 'imb') check(d.src, 0); // host art: existence required, sizes vary per map
    if (d.op === 'pressFlash') checkPressFlashArt(d, check);
    if (d.op === 'sprite') checkSpriteArt(d, assets, missing);
    if (d.op === 'popup' && !assets?.texts?.['t/T_MINI']) missing.push('text t/T_MINI');
  }
  if (missing.length) throw new Error(`rop2 minigame art unavailable: ${missing.join(', ')}`);
  return true;
}

/**
 * @param {any} ctx
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function blit(ctx, image, x, y) {
  if (!image) return false;
  return blitRop2Image(ctx, image, x, y);
}

/* ------------------------------------------------ native 565 blend paths -- */

/** @type {(v: number) => number} */
const upscale5 = (v) => (v << 3) | (v >> 2);
/** @type {(v: number) => number} */
const upscale6 = (v) => (v << 2) | (v >> 4);

/** Device rect for a `ctx.fb.words` fast path: the requested rect clipped
 *  to the frame and `fb.clip`. Null when the fb is not word-addressable.
 * @param {any} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {Record<string, any>|null} */
function wordsRect(fb, x, y, w, h) {
  if (!(fb?.words instanceof Uint16Array)) return null;
  const width = Number.isInteger(fb.width) && fb.width > 0 ? fb.width : 0;
  const height = Number.isInteger(fb.height) && fb.height > 0 ? fb.height : 0;
  if (!width || !height) return null;
  const [cx0, cy0, cx1, cy1] = fbClipBounds565(fb);
  return {
    words: fb.words,
    width,
    x0: Math.max(0, Math.trunc(x), cx0),
    y0: Math.max(0, Math.trunc(y), cy0),
    x1: Math.min(width, Math.trunc(x + w), cx1),
    y1: Math.min(height, Math.trunc(y + h), cy1),
  };
}

/**
 * @param {number} w
 * @param {number} h
 * @returns {{canvas:HTMLCanvasElement, ctx:any}|null}
 */
function defaultTemp(w, h) {
  const doc = typeof document === 'undefined' ? null : document;
  if (!doc) return null;
  const canvas = doc.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
}

/** @type {(ctx: any) => boolean} */
const canReadPixels = (ctx) => typeof ctx?.getImageData === 'function' && typeof ctx?.putImageData === 'function';

/** A (sx,sy,w,h) sub-image as its own raster for the exact rasterizer: the
 *  decoded `.px` fast path (tests / node) or a temp canvas (browser). Cached
 *  per source image so the rasterizer's decoded-pixel cache keeps hitting. */
/** @type {WeakMap<object, Map<string, any>>} */
const subImageCache = new WeakMap();
/**
 * @param {any} img
 * @param {number} sx
 * @param {number} sy
 * @param {number} w
 * @param {number} h
 * @param {any} makeTemp
 * @returns {any}
 */
function subImage(img, sx, sy, w, h, makeTemp) {
  if (sx === 0 && sy === 0 && w === img.width && h === img.height) return img;
  let perImage = subImageCache.get(img);
  if (!perImage) { perImage = new Map(); subImageCache.set(img, perImage); }
  const k = `${sx},${sy},${w},${h}`;
  if (!perImage.has(k)) perImage.set(k, cutSubImage(img, sx, sy, w, h, makeTemp));
  return perImage.get(k);
}
/**
 * @param {any} img
 * @param {number} sx
 * @param {number} sy
 * @param {number} w
 * @param {number} h
 * @param {any} makeTemp
 * @returns {any}
 */
function cutSubImage(img, sx, sy, w, h, makeTemp) {
  // Image565 source: crop straight from the words (replicate expansion +
  // per-pixel alpha) - zero temp DOM canvas.
  if (img?.words instanceof Uint16Array && img?.alpha instanceof Uint8Array) {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const si = (sy + y) * img.width + (sx + x);
        const word = img.words[si] & 0xffff;
        const di = (y * w + x) * 4;
        px[di] = upscale5(word >> 11);
        px[di + 1] = upscale6((word >> 5) & 0x3f);
        px[di + 2] = upscale5(word & 0x1f);
        px[di + 3] = img.alpha[si];
      }
    }
    return { width: w, height: h, px };
  }
  if (img.px) {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const si = ((sy + y) * img.width + (sx + x)) * 4;
        const di = (y * w + x) * 4;
        px[di] = img.px[si]; px[di + 1] = img.px[si + 1]; px[di + 2] = img.px[si + 2]; px[di + 3] = img.px[si + 3];
      }
    }
    return { width: w, height: h, px };
  }
  const t = makeTemp(w, h);
  if (!t) return null;
  t.ctx.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  return t.canvas;
}

/** True when the plain drawImage lane applies: blend 0 at full alpha always,
 *  otherwise only when neither exact lane exists — readable Canvas2D pixels
 *  nor a word framebuffer (the wide rasterizer then runs on `fb.words` with
 *  zero readback).
 * @param {any} ctx
 * @param {number} blend
 * @param {number} alpha255
 * @returns {boolean} */
function isPlainEffectBlit(ctx, blend, alpha255) {
  return (blend === 0 && alpha255 === 0xff)
    || (!canReadPixels(ctx) && !(ctx?.fb?.words instanceof Uint16Array));
}

/** Rotated / H-mirrored sub-branch of the plain lane (ctx already saved,
 *  globalAlpha already set): centre-anchored translate/rotate/scale, then
 *  the source sub-rect drawn centred.
 * @param {any} ctx
 * @param {any} img
 * @param {EffectBlitSpec} o
 * @returns {void} */
function effectBlitPlainTransformed(ctx, img, o) {
  const transpose = o.rot === 90 || o.rot === 270;
  const bw = transpose ? o.h : o.w;
  const bh = transpose ? o.w : o.h;
  ctx.translate(o.left + bw / 2, o.top + bh / 2);
  if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
  if (o.mirror === 0x08) ctx.scale(-1, 1);
  ctx.drawImage(img, o.sx, o.sy, o.w, o.h, -o.w / 2, -o.h / 2, o.w, o.h);
}

/** The plain lane: whole-image fast path, else save/alpha + transformed or
 *  straight sub-rect draw under save/restore. Returns 'plain' only for
 *  blend 0 at full alpha, else 'fallback'.
 * @param {any} ctx
 * @param {any} img
 * @param {EffectBlitSpec} o
 * @returns {string} */
function effectBlitPlain(ctx, img, o) {
  const whole = o.sx === 0 && o.sy === 0 && o.w === img.width && o.h === img.height;
  if (whole && !o.rot && o.mirror !== 0x08 && o.alpha255 === 0xff) {
    ctx.drawImage(img, o.left, o.top);
    return o.blend === 0 ? 'plain' : 'fallback';
  }
  ctx.save();
  if (o.alpha255 !== 0xff) ctx.globalAlpha = o.alpha255 / 255;
  if (o.rot || o.mirror === 0x08) effectBlitPlainTransformed(ctx, img, o);
  else ctx.drawImage(img, o.sx, o.sy, o.w, o.h, o.left, o.top, o.w, o.h);
  ctx.restore();
  return o.blend === 0 && o.alpha255 === 0xff ? 'plain' : 'fallback';
}

/** The exact lane: the sub-image through the wide 565 rasterizer, falling
 *  back to a straight drawImage when no sub-image can be cut.
 * @param {any} ctx
 * @param {any} img
 * @param {EffectBlitSpec} o
 * @param {any} makeTemp
 * @returns {string} */
function effectBlitWide(ctx, img, o, makeTemp) {
  const src = subImage(img, o.sx, o.sy, o.w, o.h, makeTemp);
  if (!src) { ctx.drawImage(img, o.sx, o.sy, o.w, o.h, o.left, o.top, o.w, o.h); return 'fallback'; }
  const transpose = o.rot === 90 || o.rot === 270;
  paintWidePartOp(ctx, {
    left: o.left, top: o.top, boxW: transpose ? o.h : o.w, boxH: transpose ? o.w : o.h,
    scale: o.blend, alpha255: o.alpha255, angle: o.rot, mode: o.mirror, effectParams: {}, child: 0,
  }, src, makeTemp, 'minigame');
  return 'exact';
}

/** GM_DrawEffect/GM_DrawEffectClip 0x4bee8/0x4bcc0 with a NONZERO blend byte
 *  (or alpha < 255) take GM_DrawImageBlendingRotateClip → the 565 blending
 *  leaf (DM table mode·1024+src5·32+dst5, alpha lerp, colour-0 skip) — the
 *  same leaf the room's wide sprite parts use, so this reuses that exact
 *  rasterizer (effects.js paintWidePartOp). blend 0 + alpha 255 is the plain
 *  GM_DrawImageRotateClip copy (a drawImage). `box` is the anchored top-left.
 *  Returns 'exact' | 'plain' | 'fallback'.
 * @param {any} ctx
 * @param {any} img
 * @param {EffectBlitOptions} o
 * @param {any} [makeTemp]
 * @returns {string} */
function effectBlit(ctx, img, { sx = 0, sy = 0, w = img.width, h = img.height, left, top, blend = 0, alpha255 = 0xff, mirror = 0x10, rot = 0 }, makeTemp = defaultTemp) {
  const o = { sx, sy, w, h, left, top, blend, alpha255, mirror, rot };
  if (isPlainEffectBlit(ctx, blend, alpha255)) return effectBlitPlain(ctx, img, o);
  return effectBlitWide(ctx, img, o, makeTemp);
}

/* DM_FillRectBlendingRGB @0x33a68 (565 arm 0x33c48..0x33d04): per pixel,
 *  T = DM table[mode·1024 + src5·32 + dst5] for R, B and the TOP five green
 *  bits (`and r5,r1,#0x7e0 / lsr #6`), stored R<<11 | (T_G<<6)&0x7e0 | T_B —
 *  opaque, no alpha slot. Clipped to the canvas like the native. */
/** `fillRectBlend` straight on `fb.words`: identical table math to the
 *  Canvas2D loop below (the dst fields are the exact inverse of its expanded
 *  byte reads), clipped to the frame and `fb.clip`. False when the fb is not
 *  word-addressable (the caller keeps its other lanes).
 * @param {any} fb
 * @param {{x:number, y:number, w:number, h:number}} rect
 * @param {number} mode
 * @param {number} rgb
 * @returns {boolean} */
function fillRectBlendWords(fb, rect, mode, rgb) {
  const r = wordsRect(fb, rect.x, rect.y, rect.w, rect.h);
  if (!r) return false;
  const sR = ((rgb >> 16) & 0xff) >> 3; const sG = ((rgb >> 8) & 0xff) >> 3; const sB = (rgb & 0xff) >> 3;
  for (let yy = r.y0; yy < r.y1; yy += 1) {
    let p = yy * r.width + r.x0;
    for (let xx = r.x0; xx < r.x1; xx += 1, p += 1) {
      const word = r.words[p];
      const tR = /** @type {number} */ (effectBlendTableValue(mode, sR, word >> 11));
      const tG = /** @type {number} */ (effectBlendTableValue(mode, sG, ((word >> 5) & 0x3f) >> 1));
      const tB = /** @type {number} */ (effectBlendTableValue(mode, sB, word & 0x1f));
      const g6 = ((tG << 6) & 0x7e0) >> 5;
      r.words[p] = (((tR & 0x1f) << 11) | (g6 << 5) | (tB & 0x1f)) & 0xffff;
    }
  }
  return true;
}

/**
 * @param {any} ctx
 * @param {{x:number, y:number, w:number, h:number}} rect
 * @param {number} mode
 * @param {number} rgb
 * @returns {string}
 */
function fillRectBlend(ctx, rect, mode, rgb) {
  const { x, y, w, h } = rect;
  if (ctx?.fb?.words instanceof Uint16Array && mode >= 0 && mode <= 17
    && fillRectBlendWords(ctx.fb, rect, mode, rgb)) {
    return 'exact';
  }
  if (canReadPixels(ctx) && rop2Fb565(ctx).exact && mode >= 0 && mode <= 17) {
    dmFillRectBlendingRGB(ctx, x, y, w, h, mode, rgb >>> 0); // prim565: pinned to the Unicorn vectors
    return 'exact';
  }
  if (!canReadPixels(ctx)) {
    ctx.save();
    ctx.globalCompositeOperation = mode === 3 ? 'multiply' : mode === 4 ? 'screen' : 'source-over';
    ctx.fillStyle = rgbHex(rgb); ctx.fillRect(x, y, w, h);
    ctx.restore();
    return 'fallback';
  }
  const cw = ctx.canvas?.width ?? Infinity; const ch = ctx.canvas?.height ?? Infinity;
  const x0 = Math.max(0, x); const y0 = Math.max(0, y);
  const x1 = Math.min(cw, x + w); const y1 = Math.min(ch, y + h);
  if (x1 <= x0 || y1 <= y0) return 'exact';
  const sR = ((rgb >> 16) & 0xff) >> 3; const sG = ((rgb >> 8) & 0xff) >> 3; const sB = (rgb & 0xff) >> 3;
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const tR = /** @type {number} */ (effectBlendTableValue(mode, sR, d[i] >> 3));
    const tG = /** @type {number} */ (effectBlendTableValue(mode, sG, d[i + 1] >> 3));
    const tB = /** @type {number} */ (effectBlendTableValue(mode, sB, d[i + 2] >> 3));
    d[i] = upscale5(tR & 0x1f);
    d[i + 1] = upscale6(((tG << 6) & 0x7e0) >> 5);
    d[i + 2] = upscale5(tB & 0x1f);
    d[i + 3] = 255;
  }
  ctx.putImageData(img, x0, y0);
  return 'exact';
}

/** DM_DrawRectRGB 0x36a1c → MC_grpDrawRect(x, y, w−1, h−1) 0x787a0: four
 *  1-px Bresenham lines covering exactly the w×h box border (prim565).
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} rgb
 * @returns {void} */
function strokeRectNative(ctx, x, y, w, h, rgb) {
  dmDrawRectRGB(ctx, x, y, w, h, rgb >>> 0);
}

/** @type {(assets: any, src: string, child: number) => any} */
const imgOf = (assets, src, child) => assets?.images?.[src]?.[child] ?? assets?.banks?.[src]?.[child] ?? null;

/** HF text runs of the popup, with RoP2's own bitmap font:
 *   'H'  = HF_DrawTextAnchorH mode 1 0x55f00: x −= width/2 (0x55f84), no wrap;
 *   'H2' = HF_DrawTextAnchorH2 mode 1 0x55188: wrap at `wrap`, each line
 *          centred in the wrap box on x (x − wrap/2 + (wrap − lineW)/2);
 *  row advance HEIGHT_HAN+5 = 16 (0x55360). Degrades silently without the
 *  font (host-owned art).
 * @param {any} assets
 * @param {any} ctx
 * @param {any} t
 * @returns {number} */
function drawHfText(assets, ctx, t) {
  const font = assets?.font?.font;
  const layout = assets?.font?.layout;
  const drawPage = assets?.font?.drawPage;
  if (!t || !font || !layout || !drawPage || typeof t.text !== 'string' || !t.text) return 0;
  const step = ROP2_MINI_POPUP.lineStep;
  if (t.mode === 'H2') {
    const laid = layout(t.text, { font, width: t.wrap, maxLines: 999, lineHeight: step, defaultColor: t.color });
    const lines = laid?.pages?.[0]?.lines ?? [];
    const originX = t.x - (t.wrap >> 1);
    lines.forEach((/** @type {any} */ line, /** @type {number} */ li) => {
      const off = line.width >= t.wrap ? 0 : ((t.wrap - line.width) >> 1);
      drawPage(ctx, font, { lines: [{ ...line, lineIndex: 0 }] }, originX + off, t.y + li * step, { lineHeight: step });
    });
    return lines.length;
  }
  const laid = layout(t.text, { font, width: 1000, maxLines: 999, lineHeight: step, defaultColor: t.color });
  const page = laid?.pages?.[0];
  if (!page) return 0;
  // HF_GetWidth2 @0x523fc starts the width accumulator at 1 for non-empty text;
  // HF_DrawTextAnchorH @0x55f78..0x55f8c subtracts (width >> 1).
  const rawW = rope2TextWidth(t.text);
  const hfWidth = rawW > 0 ? rawW + 1 : 0;
  drawPage(ctx, font, page, t.x - (hfWidth >> 1), t.y, { lineHeight: step });
  return page.lines.length;
}

/**
 * @param {any} ctx
 * @param {MiniDrawOp} d
 * @param {MiniAssets} assets
 * @param {any} audit
 * @returns {void}
 */
function paintPopupOp(ctx, d, assets, audit) {
  paintRoP2PopupFrameStyle1(ctx, { x: d.x, y: d.y, w: d.w, h: d.h, alphaPct: d.alphaPct });
  drawHfText(assets, ctx, d.title);
  for (const r of d.divider ?? []) dmFillRectRGB(ctx, r.x, r.y, r.w, r.h, r.rgb);
  for (const b of d.bodies ?? []) drawHfText(assets, ctx, b);
  if (d.arrow?.visible) {
    const P = ROP2_MINI_POPUP.arrow;
    for (const [child, dx] of [[P.glowChild, P.glowDx], [P.baseChild, 0]]) {
      const img = imgOf(assets, d.arrow.record, child);
      if (!img) continue;
      const [x, y] = applyAnchor(d.arrow.x + dx, d.arrow.y, img.width, img.height, P.anchor);
      ctx.drawImage(img, x, y);
    }
  }
  audit.text.push({ kind: 'popup', popup: d.kind, titleY: d.titleY, dividerY: d.dividerY, bodies: (d.bodies ?? []).map((/** @type {any} */ b) => b.y), arrow: !!d.arrow?.visible });
}

/*
 * Replay a frozen plan onto a canvas context. `ctx` is any 2D context over the
 * RoP2 display (plan fills cover env.lcdW×env.lcdH — the live `_lcdG` words).
 * The `hud` (GameFrame_drawUI) and play-tail `roomTimer` (GameFrame_drawTimer(1))
 * ops are painted from the plan too; their host-owned rasters (i/IMG_SPACE,
 * i/IMG_TIMER) DEGRADE silently when absent (native @0x45140 null-image return).
 * Returns an audit of what was painted.
 */
/**
 * @param {MiniPlan} plan
 * @param {string} key
 * @returns {any}
 */
function planCallback(plan, key) {
  if (typeof plan[key] === 'function') return plan[key];
  return typeof plan.env?.[key] === 'function' ? plan.env[key] : undefined;
}

/**
 * @param {MiniPlan} plan
 * @param {any} audit
 * @returns {void}
 */
function triggerNonFamilyTimingExpiry(plan, audit) {
  const sampleFn = planCallback(plan, 'sampleNow') ?? (() => Date.now());
  plan.state.nowMs = sampleFn();
  const pauseTimer = planCallback(plan, 'pauseTimer');
  const onPopup = planCallback(plan, 'onPopup')
    ?? (pauseTimer ? (/** @type {any} */ st, /** @type {any} */ name) => pauseTimer(true, st, name) : undefined);
  const onSfx = planCallback(plan, 'onSfx');
  const hadFrameCtx = Boolean(plan.state._frameContext);
  if (!hadFrameCtx && (onPopup || pauseTimer || onSfx)) {
    plan.state._frameContext = { onPopup, pauseTimer, onSfx };
  }
  try {
    setPopup(plan.state, 'failure');
  } finally {
    if (!hadFrameCtx) delete plan.state._frameContext;
  }
  plan.popup = 'failure';
  audit.popup = 'failure';
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFamilyOp(run, d) {
  /** @type {MiniDrawOp[]} */
  const emitted = [];
  run.plan.state = run.plan.env.renderFamily((/** @type {any} */ op) => {
    const draw = { ...op, ox: run.plan.origin.ox, oy: run.plan.origin.oy };
    emitted.push(draw);
    run.paintDraws([draw]);
  });
  run.renderedDraws.set(d, emitted);
  run.plan.popup = run.plan.state.popup;
  run.audit.popup = run.plan.popup;
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFamilyTailOp(run, d) {
  let tail;
  if (run.plan.popup === POPUP.PLAY) {
    tail = { op: 'roomTimer', record: 'i/IMG_TIMER', cells: [], showY: run.plan.env.roomTimer?.showY ?? 20 };
  } else {
    tail = describeMiniPopup(run.plan.popup, run.plan.meta, run.plan.origin, run.plan.lcdW,
      run.plan.texts?.entries, run.plan.gameFrameCount ?? run.plan.state.frameCount);
  }
  run.paintDraws([tail]);
  run.renderedDraws.set(d, [tail]);
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFillRectOp(run, d) {
  dmFillRectRGB(run.ctx, d.x, d.y, d.w, d.h, d.rgb || rgbHex(d.color)); // MiniGame_Render 0x68690 DM_FillRectRGB
  run.audit.painted += 1;
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintRectOp(run, d) {
  // Balance/Timing rects are the opaque DM_FillRectRGB (@0x672ac..,
  // @0x64e20/0x64e6c); an alpha-carrying rect is DM_FillRectAlphaRGB.
  alphaOf(d);
  if (d.alphaPct !== undefined && d.alphaPct !== null) dmFillRectAlphaRGB(run.ctx, d.ox + d.x, d.oy + d.y, d.w, d.h, d.alphaPct, d.rgb || rgbHex(d.color));
  else dmFillRectRGB(run.ctx, d.ox + d.x, d.oy + d.y, d.w, d.h, d.rgb || rgbHex(d.color));
  run.audit.painted += 1;
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintStrokeRectOp(run, d) { // DM_DrawRectRGB @0x36a1c
  strokeRectNative(run.ctx, d.ox + d.x, d.oy + d.y, d.w, d.h, d.color);
  run.audit.painted += 1;
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFillBlendOp(run, d) { // DM_FillRectBlendingRGB @0x33a68
  const how = fillRectBlend(run.ctx, { x: d.ox + d.x, y: d.oy + d.y, w: d.w, h: d.h }, d.mode, d.rgb);
  run.audit.painted += 1;
  if (how !== 'exact') run.audit.placeholders.push(`fillBlend-${d.mode}-${how}`);
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @param {number} i
 * @returns {void}
 */
function paintRoundRectOp(run, d, i) {
  const x = (d.ox ?? d.x0 ?? 0) + d.x, y = (d.oy ?? d.y0 ?? 0) + d.y;
  alphaOf(d);
  // DM_FillRoundRectRGB @0x36fb8 (Balance @0x6726c/0x6741c, Timing @0x65da0)
  dmFillRoundRectRGB(run.ctx, x, y, d.w, d.h, d.r ?? 4, d.alphaPct ?? 100, d.rgb || rgbHex(d.color));
  run.audit.painted += 1;
  sampleTimingAfterRoundRect(run, d, i);
}

/**
 * @param {MiniPlan} plan
 * @param {MiniDrawOp} d
 * @returns {boolean}
 */
function isTimingSamplingRoundRect(plan, d) {
  return !plan.env?.renderFamily && (plan.family === 'Timing' || plan.family === 'timing') && plan.popup === 'play' && d.w === 22 && d.h === 17;
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @param {number} i
 * @returns {void}
 */
function sampleTimingAfterRoundRect(run, d, i) {
  // S13-V02: MiniGame_Timing_drawTimer @0x65d2c paints the timer box at 0x65da0,
  // then takes two samples of MC_knlCurrentTime at 0x660b8 (remaining) and 0x660dc
  // (elapsed). If second-read elapsed >= duration, seconds are forced to 0; otherwise
  // derived from first-read remaining. All three clips are drawn, and only afterwards
  // SetPop(2) @0x660a0 takes a fresh sample at 0x64d18 to pause.
  const { plan } = run;
  if (!isTimingSamplingRoundRect(plan, d)) return;
  const sampleFn = planCallback(plan, 'sampleNow') ?? (() => Date.now());
  const read1 = sampleFn();
  const read2 = sampleFn();
  if (!Number.isFinite(read1) || !Number.isFinite(read2) || !plan.state?.timer) return;
  const timer = plan.state.timer;
  const elapsed2 = timer.accumMs + (timer.paused ? 0 : read2 - timer.startMs);
  if (timer.durationMs <= elapsed2) {
    run.timingSampledSecs = 0;
  } else {
    run.timingSampledSecs = displaySeconds(timer, read1);
  }
  run.timingDigitsRemaining = 3;
  const w = 7; // STIMER_CELL.w
  const tens = Math.trunc(run.timingSampledSecs / 10);
  const ones = run.timingSampledSecs - tens * 10;
  const clipXs = [w * tens, w * ones, 70];
  let clipIdx = 0;
  for (let j = i + 1; j < plan.draws.length && clipIdx < 3; j += 1) {
    const nextOp = plan.draws[j];
    if (nextOp.op === 'effectClip' && nextOp.src === 'i/IMG_STIMER') {
      nextOp.clipX = clipXs[clipIdx];
      nextOp.secs = run.timingSampledSecs;
      clipIdx += 1;
    }
  }
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintWashOp(run, d) {
  assertAlphaPct(d.alphaPct, 'MiniGame_Render 0x686e0 wash');
  dmFillRectAlphaRGB(run.ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb || '#000000'); // DM_FillRectAlphaRGB @0x686ec, 565-exact
  run.audit.painted += 1;
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintBackdropOp(run, d) {
  // Centre-anchored backdrop (GM_DrawImage flag 0x12 = HCENTER|VCENTER,
  // GM_CalcAnchor @0x4ad64; §ctx-geometry): (ox,oy) is the image CENTRE,
  // top-left falls out of the image's own w/h — imb 174×206 → (33,97).
  const img = imgOf(run.assets, d.src, 0);
  if (img) {
    const [x, y] = applyAnchor(d.ax, d.ay, img.width, img.height, d.anchor ?? DRAW_FLAG_0x12);
    if (blit(run.ctx, img, x, y)) run.audit.images.push({ src: d.src, role: d.op, x, y });
  }
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintImageOp(run, d) {
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  const [x, y] = img ? applyAnchor(d.ox + d.x, d.oy + d.y, img.width, img.height, d.anchor ?? 0x09) : [0, 0];
  if (blit(run.ctx, img, x, y)) run.audit.images.push({ src: d.src, child: d.child ?? 0, x, y });
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintClipOp(run, d) {
  // DM_DrawImageClip / GM_DrawEffectClip: the clip box (w×h) is anchored
  // (all minigame clips are anchor 9 top-left), blend byte honoured.
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  if (img && d.w > 0 && d.h > 0) {
    const [left, top] = applyAnchor(d.ox + d.x, d.oy + d.y, d.w, d.h, d.anchor ?? 0x09);
    const how = effectBlit(run.ctx, img, { sx: d.clipX ?? 0, sy: d.clipY ?? 0, w: d.w, h: d.h, left, top, blend: d.blendMode ?? 0, alpha255: d.alpha255 ?? 0xff, mirror: d.mirror ?? 0x10, rot: d.rot ?? 0 });
    run.audit.images.push({ src: d.src, child: d.child ?? 0, clipX: d.clipX, x: left, y: top, blend: d.blendMode ?? 0, how });
  }
  if (run.timingDigitsRemaining > 0 && d.src === 'i/IMG_STIMER') {
    run.timingDigitsRemaining -= 1;
    if (run.timingDigitsRemaining === 0 && run.timingSampledSecs === 0) {
      run.timingExpired = true;
      triggerNonFamilyTimingExpiry(run.plan, run.audit);
    }
  }
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintEffectImageOp(run, d) {
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  if (img) {
    const [left, top] = applyAnchor(d.ox + d.x, d.oy + d.y, img.width, img.height, d.anchor ?? 0x09);
    const how = effectBlit(run.ctx, img, { left, top, blend: d.blendMode ?? 0, alpha255: d.alpha255 ?? 0xff, mirror: d.mirror ?? 0x10, rot: d.rot ?? 0 });
    run.audit.images.push({ src: d.src, child: d.child ?? 0, effect: true, x: left, y: top, blend: d.blendMode ?? 0, how });
  }
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintSpriteOp(run, d) {
  const rec = run.assets?.sprites?.[d.src];
  const images = run.assets?.spriteImages?.[(/** @type {Record<string, any>} */ (SPRITE_ATLAS))[d.src]];
  if (!rec || !Array.isArray(rec.actions) || !images) return;
  const cell = Number.isInteger(d.cell) ? d.cell : resolveDrawnCell(rec, d.action, 0, 0).drawnCell;
  const containers = [{ children: images.map((/** @type {any} */ c) => ({ width: c?.width ?? null, height: c?.height ?? null })) }];
  // firstFrame:false — SP_drawSprite draws the clamped cell it is given
  // (0x7202c..0x72058), never a substituted "first non-empty" one.
  const frame = drawSpriteCell(rec, containers, { action: d.action, dir: 0, cell, x: d.ox + d.x, y: d.oy + d.y, firstFrame: false });
  // part.left/top is the NATIVE draw box (room-paint §1.3 — SP_drawSpriteEff/
  // SP_drawSprite marshal the one DM_DrawEffect @0x3662c); blitRop2SpritePart
  // routes drawEffect/drawImageMirror/plain parts to the shared lanes.
  for (const part of frame?.parts ?? []) {
    const surface = images[part.child];
    if (!surface) continue;
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) continue; // box unresolved
    blitRop2SpritePart(run.ctx, part, surface, { paintWidePartOp, tag: 'minigame' });
  }
  run.audit.sprites += 1;
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintCursorOp(run, d) {
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  // balance cursor = GM_DrawEffect in drawTimer @0x66d78 (blend 0, alpha
  // byte 0xff, opaque); the op carries alpha255 so the domain stays explicit.
  if (img) { const [x, y] = applyAnchor(d.ox + d.x, d.oy + d.y, img.width, img.height, d.anchor ?? 0x09); run.ctx.globalAlpha = alphaOf(d); blit(run.ctx, img, x, y); run.ctx.globalAlpha = 1; run.audit.images.push({ src: d.src, child: d.child ?? 0, cursor: true, x, y }); }
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintPressFlashOp(run, d) {
  // Resolved DIGI_PRESS_GEOMETRY: the module carries child/anchor/mirror/rot
  // and the blend byte 4 (Digi_Press `mov r1,#4 / str r1,[sp,#0x1c]`
  // @0x651cc/0x65268/0x652cc → screen through the 565 blending leaf).
  const f = Number.isInteger(d.child) ? d : (/** @type {Record<string, any>} */ (DIGI_FLAG_FLASH))[d.digit];
  if (f && f.src) {
    const img = imgOf(run.assets, f.src, f.child ?? 0);
    if (img) {
      const ax = d.ox + (Number.isInteger(d.child) ? d.x : f.x);
      const ay = d.oy + (Number.isInteger(d.child) ? d.y : f.y);
      const [left, top] = applyAnchor(ax, ay, img.width, img.height, d.anchor ?? f.anchor);
      const how = effectBlit(run.ctx, img, { left, top, blend: d.blendMode ?? 4, alpha255: d.alpha255 ?? 0xff, mirror: d.mirror ?? f.mirror, rot: d.rot ?? f.rot });
      run.audit.images.push({ src: f.src, flash: d.digit ?? 'cell', x: left, y: top, blend: d.blendMode ?? 4, how });
    }
  }
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFingerOp(run, d) {
  // Resolved DIGI_FINGER_GEOMETRY: child = d%3, CENTER anchor, per-row
  // mirror/rot — row 1 mirrored, row 2 rotated 90°; blend 0xb
  // (Digi_Finger `mov r1,#0xb / str r1,[sp,#0x1c]` @0x6540c).
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  if (img) {
    const [left, top] = applyAnchor(d.ox + d.x, d.oy + d.y, img.width, img.height, d.anchor ?? 0x12);
    const how = effectBlit(run.ctx, img, { left, top, blend: d.blendMode ?? 0x0b, alpha255: d.alpha255 ?? 0xff, mirror: d.mirror ?? 0x10, rot: d.rot === 0x5a ? 90 : (d.rot ?? 0) });
    run.audit.images.push({ src: d.src, child: d.child ?? 0, hint: true, x: left, y: top, blend: d.blendMode ?? 0x0b, how });
  }
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintPopupPlanOp(run, d) {
  const postFn = typeof run.plan.onPostFamilyResult === 'function' ? run.plan.onPostFamilyResult : run.plan.env?.onPostFamilyResult;
  if (typeof postFn === 'function') postFn();
  paintPopupOp(run.ctx, d, run.assets, run.audit);
}

/**
 * @param {MiniRun} run
 * @param {any} icon
 * @returns {void}
 */
function paintHudIcon(run, icon) {
  const img = imgOf(run.assets, icon.src, icon.child ?? 0);
  if (!img) return; // host bank not loaded — degrades like the font
  // @0x42bf8: top icon y = 0x32 − the art's own height (rsb of the
  // u16 height word the loader stored at GF+4 @0x44ce8/0x4bfd8).
  const iy = icon.top ? ROP2_MINI_HUD.bandH - img.height : icon.y;
  const [x, y] = applyAnchor(icon.x, iy, img.width, img.height, icon.anchor);
  const alpha255 = icon.alpha255 ?? 0xff;
  if (alpha255 !== 0xff && canReadPixels(run.ctx)) {
    // The shared drawUI's fading blits: blend slot 0 + byte alpha
    // through the 565 blending leaf (@0x4bd48 bne) — the same exact
    // rasterizer as every other effect blit (effectBlit).
    effectBlit(run.ctx, img, { left: x, top: y, blend: 0, alpha255, mirror: icon.mirror ?? ROP2_MINI_HUD.iconMirrorTop, rot: 0 });
  } else {
    // alpha 255 is the native plain copy leaf (@0x4bd4c b #0x4afb4),
    // a drawImage; without pixel access the same blit is the audited
    // fallback (P2-MINI-HUD-FADE pins this lane). alphaFraction still
    // validates the icon's alpha field (invalid values throw).
    blitRop2Image(run.ctx, img, x, y, { flipV: icon.mirror === ROP2_MINI_HUD.iconMirrorBottom, alpha255: Math.round(alphaFraction(icon, 'rop2 minigame hud icon') * 255) });
  }
  run.ctx.globalAlpha = 1;
  run.audit.images.push({ src: icon.src, child: icon.child ?? 0, hud: true, x, y });
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintHudOp(run, d) {
  // GameFrame_drawUI @0x42b0c (MiniGame_Render step 4 @0x686f0).
  if (d.skipped) return; // lcdH ≤ 300 @0x42b2c — drawUI paints nothing
  for (const bar of d.bars) {
    dmFillRectRGB(run.ctx, bar.x, bar.y, bar.w, bar.h, bar.rgb); // drawUI 0x42b60/0x42b7c DM_FillRectRGB
    run.audit.painted += 1;
  }
  for (const icon of d.icons) paintHudIcon(run, icon);
}

/**
 * @param {MiniRun} run
 * @returns {void}
 */
function paintTimingFailurePopup(run) {
  const popupOp = describeMiniPopup(
    'failure',
    run.plan.meta || describeSlot(run.plan.slot),
    run.plan.origin,
    run.plan.lcdW || MINIGAME_SCREEN.W,
    run.plan.texts?.entries || run.plan.env?.texts?.entries,
    Number.isInteger(run.plan.gameFrameCount) ? run.plan.gameFrameCount : (run.plan.state?.frameCount ?? 0)
  );
  paintPopupOp(run.ctx, popupOp, run.assets, run.audit);
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintRoomTimerOp(run, d) {
  const preFn = typeof run.plan.onPreRoomTimer === 'function' ? run.plan.onPreRoomTimer : run.plan.env?.onPreRoomTimer;
  if (typeof preFn === 'function') {
    const freshRemainMs = preFn(d);
    if (Number.isFinite(freshRemainMs)) {
      d.cells = planTimerHud({
        readout: roP2TimerReadout(freshRemainMs),
        showY: d.showY ?? 20,
        lcdW: run.plan.lcdW ?? MINIGAME_SCREEN.W,
      });
    }
  }
  if (run.timingExpired) {
    paintTimingFailurePopup(run);
    run.failurePopupPainted = true;
    return;
  }
  // GameFrame_drawTimer(1) @0x45108 via MiniGame_Render @0x6879c..0x687a8:
  // the SAME eight i/IMG_TIMER cells the room HUD blits (planTimerHud).
  const strip = imgOf(run.assets, d.record, 0);
  for (const c of strip ? d.cells : []) {
    blitRop2Image(run.ctx, strip, Math.round(c.x), Math.round(c.y), { sx: c.srcX, sy: 0, sw: c.w, sh: c.h });
    run.audit.painted += 1;
  }
  if (d.cells.length) run.audit.text.push({ kind: 'roomTimer', cells: d.cells.length });
  // The expiry comparison 0x457c0/0x45824 uses the saved pre-digit
  // sample only after all eight GameFrame_drawTimer clips.
  run.plan.env?.onPostRoomTimer?.();
}

/**
 * @param {MiniRun} run
 * @param {MiniDrawOp[]} draws
 * @returns {void}
 */
function paintMinigameDraws(run, draws) {
  for (let i = 0; i < draws.length; i += 1) {
    const d = draws[i];
    if (Object.hasOwn(MINIGAME_OP_HANDLERS, d.op)) (/** @type {Record<string, any>} */ (MINIGAME_OP_HANDLERS))[d.op](run, d, i);
  }
}

/** Per-op painters for `paintRoP2Minigame`, dispatched by `d.op` (unknown
 *  ops fall through as no-ops, as the old switch's `default` did). */
const MINIGAME_OP_HANDLERS = Object.freeze({
  family: paintFamilyOp,
  familyTail: paintFamilyTailOp,
  blackFill: paintFillRectOp,
  fillRect: paintFillRectOp,
  rect: paintRectOp,
  strokeRect: paintStrokeRectOp,
  fillBlend: paintFillBlendOp,
  roundRect: paintRoundRectOp,
  wash: paintWashOp,
  roomBack: paintBackdropOp,
  imb: paintBackdropOp,
  image: paintImageOp,
  imageClip: paintClipOp,
  effectClip: paintClipOp,
  effectImage: paintEffectImageOp,
  sprite: paintSpriteOp,
  cursor: paintCursorOp,
  pressFlash: paintPressFlashOp,
  finger: paintFingerOp,
  popup: paintPopupPlanOp,
  hud: paintHudOp,
  roomTimer: paintRoomTimerOp,
});

/**
 * @param {any} ctx
 * @param {MiniPlan} plan
 * @param {MiniAssets} assets
 * @returns {Record<string, any>}
 */
export function paintRoP2Minigame(ctx, plan, assets) {
  const audit = { slot: plan.slot, family: plan.family, popup: plan.popup, origin: plan.origin, painted: 0, images: [], sprites: 0, text: [], placeholders: [] };
  ctx.save();
  ctx.globalAlpha = 1;
  /** @type {MiniRun} */
  const run = {
    ctx, plan, assets, audit,
    renderedDraws: new Map(),
    timingExpired: false,
    failurePopupPainted: false,
    timingSampledSecs: null,
    timingDigitsRemaining: 0,
    paintDraws: null,
  };
  run.paintDraws = (/** @type {any} */ draws) => paintMinigameDraws(run, draws);
  paintMinigameDraws(run, plan.draws);
  // Retain the actual emitted operations for inspection/replay after painting.
  // Replace deferred nodes only after iteration, so no operation paints twice.
  if (run.renderedDraws.size) plan.draws = plan.draws.flatMap((/** @type {any} */ draw) => run.renderedDraws.get(draw) ?? [draw]);
  if (run.timingExpired && !run.failurePopupPainted) paintTimingFailurePopup(run);
  const postFn = typeof plan.onPostFamilyResult === 'function' ? plan.onPostFamilyResult : plan.env?.onPostFamilyResult;
  if (typeof postFn === 'function') postFn();
  ctx.restore();
  return audit;
}
