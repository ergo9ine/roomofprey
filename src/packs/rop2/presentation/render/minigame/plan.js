// @ts-check
/** minigame plan — split module (see facade for the full native-source header). */
import { renderMiniGame, previewMiniGameFrame, describeSlot } from '../../../application/minigames/index.js';
import { POPUP, WASH_ALPHA_PCT, DRAW_FLAG_0x12, ART_CHILD_SIZES, MINIGAME_ORIGIN, MINIGAME_SCREEN, imbRecord, roomBackRecord } from '../../../domain/minigames/contract.js';
import { rop2TimerReadout, planTimerHud } from '../room.js';
import { rop2HudSpaceAlpha255 } from '../../../../../platform/classic/native-hud.js';
import { rope2LineCount } from '../text.js';
import { ROP2_MINI_POPUP, DIGI_FLAG_FLASH, SPRITE_ATLAS, ROP2_MINI_HUD } from './shared.js';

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
        ? planTimerHud({ readout: rop2TimerReadout(rt.remainMs), showY: rt.showY, lcdW })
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
export function describeMiniPopup(popup, meta, origin, lcdW, entries, frameCount) {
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
