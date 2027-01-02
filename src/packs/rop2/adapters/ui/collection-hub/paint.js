// @ts-check
/* Rop2 collection-hub adapter — paint module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { collectionPortraitAction, describeRoP2CollectionDraw, paintRoP2CollectionPlan } from '../../../presentation/render/collection.js';
import { ROP2_MENU_GEOMETRY, ROP2_DRAW_BACK } from '../../../presentation/render/menu.js';
import { jsonCap } from '../../../../../platform/shell/surface-contract.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from '.././backdrop.js';
import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { dmFillRectAlphaRGB, dmFillRectRGB } from '../../../presentation/render/prim565.js';
import { blitRop2Image } from '../../../presentation/render/index.js';
import { resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { hubBankText, syncKeywordRenderFocus, applyHubRenderBoundaryPen, HUB_SUBTITLE, FALLBACK, liveCounts } from './shared.js';

/**
 * @typedef {any} Rop2CollectionHubRuntime
 */

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {any} counts
 * @returns {any}
 */
export function buildHubPaintLeaf(hub, counts) {
  const { state, ctx, hfPen, mainHeading, mainLabels, headerText, endCells, headerOpen, syncDatasets, keywordSwitch, keywordAccess, charRoster, profileSwitch, showHero, liveMainFrame, currentDetail, detailTotal, detailPages, content } = hub;
  if (state.view === 'main') {
    const percent = Math.floor((100 * (counts.endOpen + counts.profileOpen + counts.keywordOpen)) / 285);
    return describeRoP2CollectionDraw({
      view: 'main', heading: mainHeading(), rows: mainLabels(), sel: state.cursor,
      percent, popup: state.popup, popupState: state.stateByte,
      reward: state.reward, popupText: state.popupText, tick: liveMainFrame(),
    });
  }
  if (state.view === 'endmenu') {
    return describeRoP2CollectionDraw({
      view: 'endmenu', heading: headerText(), cells: endCells(), sel: state.sel,
      openTotal: headerOpen(), lockedLabel: hubBankText(content(), 't/T_MAINM', 20) ?? FALLBACK.endLocked,
    });
  }
  if (state.view === 'keyword') {
    // ORIGINAL-BUG P2-S12-01: KeywordMenu_Render @0x5a84c-0x5a858 unconditionally clears _keyWordTab before rendering, forcing grid focus.
    syncKeywordRenderFocus(state, resolveRoP2PatchPolicy(ctx.policy));
    syncDatasets();
    return describeRoP2CollectionDraw({
      view: 'keyword', heading: headerText(), openTotal: headerOpen(), cat: state.cat, sel: state.sel,
      gridFocus: state.gridFocus, content: content(), kwSwitch: /** @param {number} id */ (id) => keywordSwitch(id),
      kwAccess: /** @param {number} catId */ (catId) => keywordAccess(catId), mapIndex: -1, policy: ctx.policy,
    });
  }
  if (state.view === 'char') {
    const roster = charRoster();
    return describeRoP2CollectionDraw({
      view: 'char', heading: headerText(), openTotal: headerOpen(),
      cells: roster.map(/** @param {any} r */ (r) => ({ name: String(r.name ?? ''), job: String(r.job ?? '') })),
      sel: Math.min(state.sel, Math.max(0, roster.length - 1)),
    });
  }
  if (state.view === 'profile') {
    const roster = charRoster();
    const charId = roster[state.charSel]?.id ?? 0;
    return describeRoP2CollectionDraw({
      view: 'profile', charId, sel: state.sel, content: content(),
      profileSwitch: /** @param {number} id */ (id) => profileSwitch(id),
      charAction: collectionPortraitAction(charId, { showHero: showHero(charId) }), tick: liveMainFrame(),
    });
  }
  if (state.view === 'detail') {
    const d = currentDetail();
    if (!d) throw new Error('detail opened with no entry (fail closed)');
    const locked = (state.detailKind === 'end' && d.sw === 0) || (state.detailKind === 'keyword' && d.sw < 2);
    const pages = locked ? 1 : detailPages();
    const tgm = ROP2_MENU_GEOMETRY.tgm;
    return describeRoP2CollectionDraw({
      view: 'detail', dscKind: state.detailKind, listTotal: detailTotal(),
      detail: { number: d.number, title: d.title, subject: d.subject, body: d.body, sw: d.sw },
      page: state.detailPage, pages,
      // ORIGINAL-BUG P2-S07-R4-V02: CharDscMenu_drawText @0x2e90c calls KeywordMenu_drawTitle @0x2e960 before HF_SetColor(0xffffff) @0x2e968
      headingColor: (state.detailKind === 'profile' && ctx.hfPen && typeof ctx.hfPen === 'object') ? ctx.hfPen.color : null,
      lockedLabel: state.detailKind === 'end' ? (hubBankText(content(), 't/T_MAINM', 20) ?? FALLBACK.endLocked) : (hubBankText(content(), 't/T_MAINM', 19) ?? FALLBACK.kwLocked),
      labels: {
        locked: hubBankText(content(), 't/T_MAINM', 19) ?? FALLBACK.kwLocked,
        kwHeardTitle: hubBankText(content(), 't/T_GM', tgm.lockedKeyword) ?? FALLBACK.kwLocked,
        kwHeardLine: hubBankText(content(), 't/T_GM', 29) ?? FALLBACK.kwLocked,
      },
      activePen: hfPen.color, policy: ctx.policy,
    });
  }
  return null;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {number}
 */
export function hubSubtitleAction(hub) {
  const { state } = hub;
  if (state.view === 'detail') {
    if (state.detailKind === 'keyword') return 8;
    return state.detailKind === 'profile' ? 7 : 9;
  }
  return (/** @type {any} */ (HUB_SUBTITLE))[state.view] ?? 6;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {any} leaf
 * @param {any} assets
 * @param {number} subAction
 * @param {number} subCell
 * @returns {any}
 */
export function paintHubLeafLayers(hub, leaf, assets, subAction, subCell) {
  const { ctx, state } = hub;
  if (state.view === 'profile') {
    // S07-15: CharInfoMenu_Render @0x2f438 draws CharInfoMenu_drawBg @0x2f440
    // (including SP_drawSprite portrait @0x2ef94) before GameMenu_drawSubMenuTitle
    // @0x2f444 so M_SUB covers tall CH_01/05/07/08 top pixels.
    const audit = paintRoP2CollectionPlan(ctx.ctx, leaf, assets);
    const subtitle = paintRoP2HostSubTitle(ctx.ctx, assets, subAction, subCell);
    return { subtitle, audit };
  }
  const subtitle = paintRoP2HostSubTitle(ctx.ctx, assets, subAction, subCell);
  const audit = paintRoP2CollectionPlan(ctx.ctx, leaf, assets);
  return { subtitle, audit };
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {any} [opts]
 * @returns {any}
 */
export function paintCollectionHub(hub, { scheduled = true } = {}) {
  const { state, ctx, publish, hfPen, subtitleState, liveMainFrame, paintKwImage, paintKwImageHint } = hub;
  if (!state.mounted || !ctx.ctx) return null;
  try {
    const counts = liveCounts(ctx.session);
    // Read-only proof/observation mirror (no gameplay input): the native
    // hub header counts; used to prove the 90-profile reward gate before
    // Collection_Proc inserts 131. Dataset-only: no gameplay, save, grant
    // or condition path reads rop2CollectionCounts.
    publish('rop2CollectionCounts', jsonCap({
      endOpen: counts.endOpen, profileOpen: counts.profileOpen, keywordOpen: counts.keywordOpen,
      endings: [...counts.endings],
    }, 500));
    const assets = ctx.assets?.() ?? {};
    const backdrop = paintRoP2HostBackdrop(ctx.ctx, assets, ROP2_DRAW_BACK, false, liveMainFrame());
    const leaf = buildHubPaintLeaf(hub, counts);
    if (!leaf) return null;
    // Native hub frames repaint drawBack + subtitle + rows + cancel EVERY
    // frame (Collection_Render @0x744c0 family) so no depth ghosts: the
    // collection plan carries those layers as markers only.
    const subAction = hubSubtitleAction(hub);
    const subCell = subtitleState.cell | 0;
    state.subCell = subCell;
    subtitleState.cell = (subCell + 1) % 16;
    const { subtitle, audit } = paintHubLeafLayers(hub, leaf, assets, subAction, subCell);
    if (typeof audit?.pen === 'string') {
      // ORIGINAL-BUG P2-S07-R4-02: Collection_Render @0x7467c leaves unselected row 2 grey (0x4c4c4c) in process HF pen for unrendered ResReQ Saved body
      // ORIGINAL-BUG P2-S12-R4-02: Collection_Render @0x744c0 and children write process-wide _fontColor, inherited across unpainted transitions
      applyHubRenderBoundaryPen(hfPen, audit.pen, resolveRoP2PatchPolicy(ctx.policy));
    }
    const kwImg = state.view === 'detail' && state.detailKind === 'keyword' ? paintKwImage() : null;
    const cancel = paintRoP2HostCancel(ctx.ctx, assets);
    if (kwImg) paintKwImageHint(assets, kwImg.shown);
    const composed = { ...audit, backdrop, subtitle, cancel, saveRequested: state.saveRequested, pen: hfPen.color };
    publish('rop2CollectionPaint', jsonCap(composed, 4000));
    publish('rop2CollectionError', '');
    return composed;
  } catch (error) {
    publish('rop2CollectionError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  } finally {
    // The rendered frame consumes the pending point (EndMenu_Render draws,
    // then checkTouchPoint, then MainFrame_initTouchPoint @0x5be94).
    if (scheduled) {
      state.pendingTouchX = -1; // MainFrame_initTouchPoint @0x5be94
      state.pendingTouchY = -1;
    }
  }
}

/* Back cascade (mirrors the CLR key): detail/profile → parent list,
 *  children → hub, main → close. */
/* KeywordDscMenu_Render @0x59984: PERCENT-80 black wash, the image at
 *  (CX-w/2, CY-h/2), a 3px 0x262e21 0x77 frame at -3. */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any}
 */
export function paintHubKwImage(hub) {
  const { kwImgIdx, state, keywordIds, keywordSwitch, ctx, isThenable } = hub;
  const img = kwImgIdx();
  const id = keywordIds(state.cat)[state.sel];
  if (state.kwImg === null || state.kwImgPending !== null) {
    return img !== -1 && ((keywordSwitch(id) | 0) & 0xff) ? { shown: false } : null;
  }
  const rawPic = ctx.kwImage?.(state.kwImg) ?? null;
  const pic = isThenable(rawPic) ? null : rawPic;
  dmFillRectAlphaRGB(ctx.ctx, 0, 0, 240, 400, 0x50, 0);
  if (pic) {
    const x = 120 - (pic.width >> 1);
    const y = 200 - (pic.height >> 1);
    blitRop2Image(ctx.ctx, pic, x, y);
    for (const [rx, ry, rw, rh] of [[x - 3, y - 3, 0x77, 3], [x - 3, y - 3, 3, 0x77], [x - 3 + 0x74, y - 3, 3, 0x77], [x - 3, y - 3 + 0x74, 0x77, 3]]) dmFillRectRGB(ctx.ctx, rx, ry, rw, rh, 0x262e21);
  }
  return { shown: true };
}

/* After drawCancel (@0x5985c/@0x59904): CMENU 11 (17,H-2), 12|13 (0,H-2),
 *  11 again, anchor 0xc. */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {any} assets
 * @param {boolean} shown
 * @returns {void}
 */
export function paintHubKwImageHint(hub, assets, shown) {
  const { ctx } = hub;
  const bank = assets?.banks?.CMENU ?? null;
  if (!bank) return;
  for (const [child, x] of [[11, 17], [shown ? 13 : 12, 0], [11, 17]]) {
    const im = bank[child];
    if (!im) continue;
    const [ax, ay] = applyAnchor(x, 398, im.width, im.height, 0xc);
    blitRop2Image(ctx.ctx, im, ax, ay);
  }
}
