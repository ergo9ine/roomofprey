// @ts-check
/* RoP2 host submenu chrome composer — the NATIVE layers the plan painters
 *  audit-but-skip, painted by the host that owns the frame.
 *
 *  Every native submenu Render (StartMenu @0x73f68, NewGame @0x75650,
 *  Collection @0x744c0, EndMenu @0x73944, CharMenu @0x2fd0c, KeywordDsc
 *  @0x5980c, EndDsc @0x733dc, OptMenu @0x49110) opens with GameMenu_drawBack
 *  @0x47fd4 + GameMenu_drawSubMenuTitle @0x46e28 and closes with
 *  GameMenu_drawCancel @0x4738c. The title/collection/secondary plan
 *  painters carry those layers as MARKER ops ('menu-backdrop', 'leaf-head',
 *  'cancel-band') they never paint — without this composer every submenu
 *  depth paints over the previous surface (show-through) and loses its
 *  subtitle strip and cancel band.
 *
 *  REUSED, never re-derived: the backdrop/cancel ops are the proven
 *  ROP2_MENU_GEOMETRY ops (the exact objects describeRoP2MenuDraw emits),
 *  painted through paintRoP2Menu; the subtitle strip goes through
 *  paintRoP2TitlePlan as a one-sprite plan.
 *
 *  Degrade policy: blend/scanlines/cancel-band are pure fills and ALWAYS
 *  paint (no art needed — a missing raster must never blank the backdrop).
 *  The art blits (covers, cancel label, subtitle strip) paint only when
 *  their art is present; the returned note names anything skipped so the
 *  audit stays honest. Nothing here throws for missing art.
 */
import { ROP2_MENU_GEOMETRY, ROP2_DRAW_BACK, rop2DrawBackDraws, paintRoP2Menu } from '../../presentation/render/menu.js';
import { ROP2_SUBTITLE, paintRoP2TitlePlan, validateRoP2TitleAssets } from '../../presentation/render/title.js';

/**
 * @typedef {any} RoP2BackdropCtx
 * @typedef {any} RoP2BackdropAssets
 * @typedef {any} RoP2BackdropBack
 * @typedef {{ cell: number }} RoP2BackdropSubtitleState
 */

/* The exact backdrop ops describeRoP2MenuDraw emits — the full
 *  GameMenu_drawBack @0x47fd4 set (blend, both scanline passes, the
 *  _iSlowLineY sweep bands, the _iLineFrm wave lines, covers) read from the
 *  shared drawBack globals. The BASE under them (MenuFrame_drawBack for the
 *  title side, Map_drawMap in game) is the owning host's, painted first.
 *  Native GameMenu_drawBack @0x48034 checks _bInGame: in-game Map_drawMap
 *  uses 0x3b5e41 (@0x483dc); title / no-game uses 0x555f57 (@0x483f8). */
/**
 * @param {RoP2BackdropBack} [back]
 * @param {boolean} [inGame]
 * @param {number | null} [frameCount]
 * @returns {any}
 */
export function rop2HostBackdropDraws(back = ROP2_DRAW_BACK, inGame = false, frameCount = null) {
  return rop2DrawBackDraws(back, frameCount, inGame);
}

/* The exact cancel ops describeRoP2MenuDraw emits (menu.js:909-910). */
/**
 * @returns {any}
 */
export function rop2HostCancelDraws() {
  const g = ROP2_MENU_GEOMETRY;
  return [
    { kind: 'cancel-band', ...g.cancel.band },
    { kind: 'cancel-label', bank: 'CMENU', ...g.cancel.label },
  ];
}

/* One-sprite M_SUB subtitle plan (mirrors the title painter's sprite case). */
/**
 * @param {number} action
 * @param {number} [cell]
 * @returns {any}
 */
export function rop2HostSubTitleDraws(action, cell = 0) {
  return [{
    kind: 'sprite', sprite: 'M_SUB', action, dir: 0, cell,
    x: ROP2_SUBTITLE.origin.x, y: ROP2_SUBTITLE.origin.y, flags: ROP2_SUBTITLE.flags,
  }];
}

/**
 * @param {RoP2BackdropAssets} assets
 * @param {string} bank
 * @param {number} child
 * @returns {any}
 */
function bankChild(assets, bank, child) {
  const list = assets?.banks?.[bank];
  const img = Array.isArray(list) ? list[child] : null;
  return img && img.width > 0 && img.height > 0 ? img : null;
}

/* Paint GameMenu_drawBack under the plan. Returns {painted, covers, audit}. */
/**
 * @param {RoP2BackdropCtx} ctx
 * @param {RoP2BackdropAssets} [assets]
 * @param {RoP2BackdropBack} [back]
 * @param {boolean} [inGame]
 * @param {number | null} [frameCount]
 * @returns {any}
 */
export function paintRoP2HostBackdrop(ctx, assets = {}, back = ROP2_DRAW_BACK, inGame = false, frameCount = null) {
  const draws = rop2HostBackdropDraws(back, inGame, frameCount);
  const audit = paintRoP2Menu(ctx, { kind: 'rop2-host-backdrop', draws }, assets);
  const covers = [0, 1].map((child) => bankChild(assets, 'CMENU', child) !== null);
  return {
    painted: true,
    covers: covers.every(Boolean) ? 'ok' : `unavailable:CMENU[${covers.map((ok, i) => (ok ? null : i)).filter((v) => v !== null).join(',')}]`,
    sweepY: back.sweepY, // _iSlowLineY as painted (the headless lane watches it move)
    lineFrm: back.lineFrm,
    audit,
  };
}

/* Paint GameMenu_drawCancel under/over the plan tail. Returns {painted, label, audit}. */
/**
 * @param {RoP2BackdropCtx} ctx
 * @param {RoP2BackdropAssets} [assets]
 * @returns {any}
 */
export function paintRoP2HostCancel(ctx, assets = {}) {
  // The menu painter's cancel-label case assumes validated art (direct bank
  // read); the composer runs unvalidated, so the label op is only emitted
  // when its raster is present — the band fill always paints.
  const labelOk = bankChild(assets, 'CMENU', ROP2_MENU_GEOMETRY.cancel.label.child) !== null;
  const draws = labelOk ? rop2HostCancelDraws() : rop2HostCancelDraws().slice(0, 1);
  const audit = paintRoP2Menu(ctx, { kind: 'rop2-host-cancel', draws }, assets);
  return {
    painted: true,
    label: labelOk ? 'ok' : `unavailable:CMENU[${ROP2_MENU_GEOMETRY.cancel.label.child}]`,
    audit,
  };
}

/* Paint the M_SUB subtitle strip. Returns {painted, reason?, audit?}. */
/** @type {RoP2BackdropSubtitleState} */
export const ROP2_SUBTITLE_STATE = { cell: 0 };

/**
 * @param {any} [ctx]
 * @returns {RoP2BackdropSubtitleState}
 */
export function getSubtitleState(ctx = {}) {
  if (ctx && typeof ctx === 'object') {
    // S23-20: the app injects ONE shared _cSprMSubTitle frame object
    // (subTitlePhase); fall back to the per-adapter mirror.
    if (ctx.subTitlePhase && typeof ctx.subTitlePhase === 'object') return ctx.subTitlePhase;
    if (!ctx.subtitleState) ctx.subtitleState = { cell: 0 };
    return ctx.subtitleState;
  }
  return ROP2_SUBTITLE_STATE;
}

/**
 * @param {RoP2BackdropCtx} ctx
 * @param {RoP2BackdropAssets} [assets]
 * @param {number} [action]
 * @param {number} [cell]
 * @returns {any}
 */
export function paintRoP2HostSubTitle(ctx, assets = {}, action = 0, cell = 0) {
  const draws = rop2HostSubTitleDraws(action, cell);
  try {
    validateRoP2TitleAssets({ kind: 'rop2-host-subtitle', draws }, assets);
  } catch (error) {
    return { painted: false, action, cell, reason: String((/** @type {any} */ (error))?.message ?? error) };
  }
  const audit = paintRoP2TitlePlan(ctx, { kind: 'rop2-host-subtitle', draws }, assets);
  return { painted: true, action, cell, audit };
}
