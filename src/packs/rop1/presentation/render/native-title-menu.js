// @ts-check
/** Native title/main/new/confirmation/ending render plans + canvas paint.
 *
 * Contracts: `.analysis/opencode/native-title-main-menu-contract.md`
 * and `.analysis/opencode/native-menu-secondary-contract.md`
 * (read-only APK audits; coordinates are original 240x400 logical px).
 * Plans are pure data over a menu snapshot; painting reuses the current
 * Renderer APIs (`drawSpriteParts`, `drawAnchored`, recovered bitmap
 * font), original PNG/color-key decoding, and original sprite parts
 * via `directionParts`. No CSS/system-font imitation, no guessed
 * fallback rectangles, and no swallowed missing required asset errors:
 * absent images/parts/font throw.
 *
 * Text with a native width paints through the real bitmap/markup
 * layout (`layoutText` + `drawLaidOutPage`): control sequences never
 * appear as user text, lines wrap by native occupied extents at 15px
 * spacing, and multi-page overflow throws instead of truncating.
 * Single-run labels without a native width keep exact centered/right
 * bitmap runs.
 *
 * Paint validity binds to the opaque owner identity plus revision
 * captured in the plan: `paintMenuPlanGuarded` and
 * `prepareAndPaintMenu` recheck the live owner after any async
 * preparation and paint nothing when stale. Only a 'painted' result
 * authorizes `controller.commitPaint(plan)`, which advances the label
 * counter exactly once.
 *
 * Provenance (contract sections 2, 5, 6 + secondary section 3):
 * - Selected rows: s/RCM direction1 frames 0..12; ALL static rows use
 *   direction2 FRAME0 (row-index frames would hide nonzero static
 *   rows). Preserve each part's original signed offsets, order, and
 *   image child index.
 * - MenuFrame_drawBack clears black, draws i/RTBP at (120,255)
 *   anchor 0x12 with alpha 150/255 when the stored counter is 11 or
 *   13, else full alpha. NewGame/confirmation reuse this background;
 *   the confirmation renderer never advances the label counter.
 * - NewGame heading: s/RCM seq3 direction2 frame0 at (150,134) with
 *   alpha 130/255; cancel glyph c/RPT1[9] 20x20 at (240,400)
 *   anchor 0x24 (hit target (188,368,50,30) lives in the ui module).
 * - Confirmation notebook s/RCNO seq2 direction1 frame0 at (120,200);
 *   heading p/RMMT child0/1 at (182,125) anchor 0x21; description at
 *   (120,201) width140 centered.
 * - Ending notebook s/RCNO seq2 direction1 frame0 at (120,166);
 *   heading p/RMMT[2] at (182,91) anchor 0x21; grid origin (65,120),
 *   22px/20px pitch with inclusive 12x14 hit extents; footer box
 *   (1,323,238,57) black alpha150 with gray RGB170 outline.
 * - Ending detail is a single upper overlay: frame (10,10,220,304)
 *   black alpha150/RGB170 border, body at (29,29) width177 white,
 *   over the preserved grid; any-touch/OK/back returns to the same
 *   grid selection with no paging state and no read-flag writes.
 *
 * Integration seams (explicit, not silent invention):
 * - Ending icons are proved (native-ending-icon-render-contract.md:
 *   `KeywordMenu_drawIcon` 0x4c2e4): base `p/RMKW[2 locked, 0 unlocked
 *   unselected, 1 unlocked selected]` at `(x,y)` anchor 9, then the
 *   selected `p/RMGM[1]` marker at the same `(x,y)` anchor 0x12, no
 *   NEW badge. `endingGridOps` matches all four vectors.
 * - Description/option strings resolve through the host-supplied
 *   `loadText(id)` (t/_T_L bank) and RTCM snapshot; this module only
 *   records which ids are required for each case.
 */

import { directionParts } from '../../../../resources/sprites.js';
import { drawLaidOutPage, layoutText, tokenizeRawText } from '../../../../platform/classic/text.js';
import { paintNativeAlphaRect } from '../../../../platform/classic/native-alpha.js';
import { getRtcm } from '../../../../resources/native-menu-text.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import {
  CONTINUE_TOUCH,
  ENDING_GRID,
  FRESH_TOUCH_RECTS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAIN_ROW_SEQS,
  NEW_ROW_SEQS,
  endingCellOrigin,
} from '../ui/native-title-menu.js';

export const MENU_BACKDROP = Object.freeze({ x: 120, y: 255, anchor: 0x12 });
export const SELECTED_ALPHA = 1;
export const DIM_ALPHA = 60 / 255;
export const BACKDROP_DIM_ALPHA = 150 / 255;
export const NEW_HEADING_ALPHA = 130 / 255;

export const MAIN_ROW_ORIGIN = Object.freeze({ x: 120, y0: 127, pitch: 37 });
export const NEW_ROW_ORIGIN = Object.freeze({ x: 120, y0: 164, pitch: 37 });
export const NEW_HEADING = Object.freeze({ seq: 3, direction: 2, frame: 0, x: 150, y: 134 });
export const CANCEL_GLYPH = Object.freeze({ group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 });

export const NOTEBOOK_CONFIRM = Object.freeze({ seq: 2, direction: 1, frame: 0, x: 120, y: 200 });
export const NOTEBOOK_ENDING = Object.freeze({ seq: 2, direction: 1, frame: 0, x: 120, y: 166 });
export const HEADING_CONFIRM = Object.freeze({ x: 182, y: 125, anchor: 0x21 });
export const HEADING_ENDING = Object.freeze({ child: 2, x: 182, y: 91, anchor: 0x21 });

/**
 * No-game notebook ops for the title-phase options/help leaves
 * (HelpMenu_Render 0x49d84 / OptionMenu call GMenuFrame_drawNote(4|3),
 * whose drawNoteBg 0x3ae88-0x3aed8 no-game path draws SS_DrawSprite
 * _sprNote seq2 dir1 at (120,200) plus MI_DrawImage p/RMMT[arg] at
 * (182,125) anchor 0x21; p/RMMT children 3='option', 4='help' per
 * .analysis/native-menu-reference/README.md). Reuses NOTEBOOK_CONFIRM /
 * HEADING_CONFIRM verbatim. The host paints these over the retained
 * main-menu frame with the label counter FROZEN (MenuFrame_Render
 * 0x5208c — the only label-counter advancer, 0x52170-0x52178 — is not
 * called while the leaf owns the element), then the secondary plan and
 * cancel glyph. Returns frozen `[noteSprite, headingIcon]` ops.
 * @param {any} rcnoEntry
 * @param {any} headingChild
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 */
export function nogameNotebookOps(rcnoEntry, headingChild, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  const rcno = requireSpriteEntry(rcnoEntry, 's/RCNO');
  if (headingChild !== 3 && headingChild !== 4) {
    throw new RangeError(`native-title-render: no-game heading child must be 3 (option) or 4 (help), got ${String(headingChild)}`);
  }
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  return Object.freeze([
    Object.freeze({
      op: 'sprite',
      group: 'rmno',
      seq: NOTEBOOK_CONFIRM.seq,
      direction: NOTEBOOK_CONFIRM.direction,
      frame: NOTEBOOK_CONFIRM.frame,
      parts: directionParts(rcno, NOTEBOOK_CONFIRM.seq, NOTEBOOK_CONFIRM.frame, NOTEBOOK_CONFIRM.direction),
      x: cx,
      y: cy,
      alpha: 1,
    }),
    Object.freeze({
      op: 'icon', group: 'rmmt', child: headingChild,
      x: cx + 62, y: cy - 75, anchor: HEADING_CONFIRM.anchor,
    }),
  ]);
}

export const COLORS = Object.freeze({
  description: '#484a45',
  footerOutline: '#aaaaaa',
  routeStar: '#f7b477',
  endingTitle: '#ffcc00',
  white: '#ffffff',
  black: '#000000',
});

export const CONFIRM_TEXT = Object.freeze({
  description: Object.freeze({ x: 120, y: 201, width: 140 }),
  noData: Object.freeze({ x: 120, y: 159 }),
  previewTitle: Object.freeze({ x: 120, y: 156 }),
  previewTime: Object.freeze({ x: 174, y: 167 }),
  previewStar: Object.freeze({ x: 115, y: 167 }),
  freshOptions: Object.freeze([{ x: 90, y: 252 }, { x: 150, y: 252 }]),
  freshUnderlineY: 265,
  continueSingle: Object.freeze({ x: 120, y: 236 }),
  continueSingleUnderline: Object.freeze({ x: 120, y: 249 }),
  continueDual: Object.freeze([{ x: 120, y: 237 }, { x: 120, y: 256 }]),
  continueDualUnderlineY: Object.freeze({ x: 120, y0: 250, pitch: 19 }),
  underlineChild: 3,
});

export const ENDING_FOOTER = Object.freeze({
  box: Object.freeze({ x: 1, y: 323, w: 238, h: 57 }),
  title: Object.freeze({ x: 120, y: 339 }),
  outline: Object.freeze({ x: 120, y: 354 }),
  iconLockedChild: 2,
  iconUnlockedChild: 0,
  iconUnlockedSelectedChild: 1,
  markerChild: 1,
});

/** Ending detail overlay: single upper frame + body text geometry. */
export const ENDING_DETAIL = Object.freeze({
  frame: Object.freeze({ x: 10, y: 10, w: 220, h: 304 }),
  body: Object.freeze({ x: 29, y: 29, width: 177 }),
});

/**
 * Stored-counter value that draws frame 0 via the native reset rule.
 * @param {any} stored
 * @returns {number}
 */
export function drawFrameForCounter(stored) {
  if (!Number.isInteger(stored) || stored < 0 || stored > 13) {
    throw new RangeError(`native-title-render: anim counter 0..13 required, got ${String(stored)}`);
  }
  return stored > 12 ? 0 : stored;
}

/**
 * Backdrop alpha for a stored counter (150/255 at 11 or 13).
 * @param {any} stored
 * @returns {number}
 */
export function backdropAlphaForCounter(stored) {
  if (!Number.isInteger(stored) || stored < 0 || stored > 13) {
    throw new RangeError(`native-title-render: anim counter 0..13 required, got ${String(stored)}`);
  }
  return stored === 11 || stored === 13 ? BACKDROP_DIM_ALPHA : 1;
}

/**
 * @param {any} entry
 * @param {any} name
 * @returns {any}
 */
function requireSpriteEntry(entry, name) {
  if (!entry || typeof entry !== 'object' || !entry.parsed) {
    throw new TypeError(`native-title-render: sprite entry ${name} required`);
  }
  return entry;
}

/**
 * @param {any} state
 * @param {any} adapters
 * @returns {any}
 */
function titlePolicy(state, adapters) {
  return adapters?.patchPolicy ?? state?.patchPolicy ?? getActivePatchPolicy();
}

/**
 * ROP1-B238: NewGameSub_Render 0x59910 computes the no-save first-option id 2
 * ('OK'), but the APK's one-option branch 0x59c98 hard-codes id 6
 * ('이어하기'). The pack-1 port draws the computed id; strict-original keeps
 * the native hard-coded 6.
 * @param {any} state
 * @param {any} hasFile
 * @param {any} policy
 * @returns {number}
 */
function singleOptionId(state, hasFile, policy) {
  if ((state.packId ?? 1) !== 1 || hasFile || !policy.isEnabled('ROP1-B238')) return 6;
  policy.patchFired({
    id: 'ROP1-B238',
    site: 'titleMenu.confirm.singleOption',
    detail: { packId: 1, hasFile: false, singleId: 2 },
  });
  return 2;
}

/**
 * @param {any} rcmEntry
 * @param {any} seq
 * @param {any} direction
 * @param {any} frame
 * @returns {any}
 */
function rowParts(rcmEntry, seq, direction, frame) {
  return directionParts(requireSpriteEntry(rcmEntry, 's/RCM'), seq, frame, direction);
}

/**
 * @param {any} i
 * @returns {number}
 */
function mainRowY(i) {
  return MAIN_ROW_ORIGIN.y0 + MAIN_ROW_ORIGIN.pitch * i;
}

/**
 * @param {any} i
 * @returns {number}
 */
function newRowY(i) {
  return NEW_ROW_ORIGIN.y0 + NEW_ROW_ORIGIN.pitch * i;
}

/**
 * @param {any} sel
 * @returns {number}
 */
function freshUnderlineX(sel) {
  return 90 + 60 * sel;
}

/**
 * Shared plan header: black clear + i/RTBP backdrop + opaque owner
 * identity and revision tags. The host commits the animation advance
 * only after the actual current-owner paint
 * (`controller.commitPaint(plan)`).
 * @param {any} state
 * @returns {any}
 */
function planHeader(state) {
  if (!state || typeof state !== 'object' || !state.owner || typeof state.owner !== 'object') {
    throw new TypeError('native-title-render: plans require a state with an opaque owner identity');
  }
  if (!Number.isInteger(state.revision) || !Number.isInteger(state.generation)) {
    throw new TypeError('native-title-render: plans require integer revision/generation');
  }
  return {
    owner: state.owner,
    revision: state.revision,
    generation: state.generation,
    ops: [{ op: 'fill' }, { op: 'image', group: 'background', ...MENU_BACKDROP, alpha: null }],
  };
}

/**
 * Pure main-menu plan for a `main` snapshot.
 * @param {any} state
 * @param {any} sprites
 * @returns {any}
 */
export function mainMenuPlan(state, sprites) {
  if (!state || state.view !== 'main') throw new TypeError('native-title-render: mainMenuPlan needs a main state');
  const rcm = requireSpriteEntry(sprites?.rcm, 's/RCM');
  const frame = drawFrameForCounter(state.anim);
  const base = planHeader(state);
  base.ops[1].alpha = backdropAlphaForCounter(state.anim);
  MAIN_ROW_SEQS.forEach((seq, i) => {
    const selected = state.mainSelected === i;
    base.ops.push({
      op: 'sprite',
      group: 'rmm',
      seq,
      direction: selected ? 1 : 2,
      frame: selected ? frame : 0,
      parts: rowParts(rcm, seq, selected ? 1 : 2, selected ? frame : 0),
      x: MAIN_ROW_ORIGIN.x,
      y: mainRowY(i),
      alpha: selected ? SELECTED_ALPHA : DIM_ALPHA,
    });
  });
  return Object.freeze({ view: 'main', ...base, ops: Object.freeze(base.ops) });
}

/**
 * Pure new/load-menu plan for a `new` snapshot.
 * @param {any} state
 * @param {any} sprites
 * @returns {any}
 */
export function newGamePlan(state, sprites) {
  if (!state || state.view !== 'new') throw new TypeError('native-title-render: newGamePlan needs a new state');
  const rcm = requireSpriteEntry(sprites?.rcm, 's/RCM');
  const frame = drawFrameForCounter(state.anim);
  const base = planHeader(state);
  base.ops[1].alpha = backdropAlphaForCounter(state.anim);
  NEW_ROW_SEQS.forEach((seq, i) => {
    const selected = state.newSelected === i;
    base.ops.push({
      op: 'sprite',
      group: 'rmm',
      seq,
      direction: selected ? 1 : 2,
      frame: selected ? frame : 0,
      parts: rowParts(rcm, seq, selected ? 1 : 2, selected ? frame : 0),
      x: NEW_ROW_ORIGIN.x,
      y: newRowY(i),
      alpha: selected ? SELECTED_ALPHA : DIM_ALPHA,
    });
  });
  base.ops.push({
    op: 'sprite',
    group: 'rmm',
    seq: NEW_HEADING.seq,
    direction: NEW_HEADING.direction,
    frame: NEW_HEADING.frame,
    parts: rowParts(rcm, NEW_HEADING.seq, NEW_HEADING.direction, NEW_HEADING.frame),
    x: NEW_HEADING.x,
    y: NEW_HEADING.y,
    alpha: NEW_HEADING_ALPHA,
  });
  base.ops.push({ op: 'icon', ...CANCEL_GLYPH });
  return Object.freeze({ view: 'new', ...base, ops: Object.freeze(base.ops) });
}

/**
 * Confirmation notebook sprite + heading icon ops.
 * @param {any} ops
 * @param {any} rcno
 * @param {any} isNew
 * @returns {void}
 */
function pushConfirmNotebookOps(ops, rcno, isNew) {
  ops.push({
    op: 'sprite',
    group: 'rmno',
    seq: NOTEBOOK_CONFIRM.seq,
    direction: NOTEBOOK_CONFIRM.direction,
    frame: NOTEBOOK_CONFIRM.frame,
    parts: directionParts(rcno, NOTEBOOK_CONFIRM.seq, NOTEBOOK_CONFIRM.frame, NOTEBOOK_CONFIRM.direction),
    x: NOTEBOOK_CONFIRM.x,
    y: NOTEBOOK_CONFIRM.y,
    alpha: 1,
  });
  ops.push({ op: 'icon', group: 'rmmt', child: isNew ? 0 : 1, x: HEADING_CONFIRM.x, y: HEADING_CONFIRM.y, anchor: HEADING_CONFIRM.anchor });
}

/**
 * Confirmation preview/no-data text ops.
 * @param {any} ops
 * @param {any} bag
 * @returns {void}
 */
function pushConfirmPreviewOps(ops, bag) {
  const { preview, loadText, hasFile } = bag;
  if (hasFile) {
    ops.push({
      op: 'text', textId: 'preview:title', text: preview.mapTitle,
      x: CONFIRM_TEXT.previewTitle.x, y: CONFIRM_TEXT.previewTitle.y, color: COLORS.black, align: 'center',
    });
    // Approved ROP1-B50 (S15-06): The APK draws an empty white buffer; the port paints saved time in black so it reads on the notebook.
    // Approved ROP1-B78 (S19-V01): the APK left saved playtime blank in replacement confirm; the port draws preview.playtime.
    // NewGameSub_Render 0x59b38..0x59b88 is white at (174,167), anchor 2. Star ink from 0x59d00 occupies x=116..119.
    // Approved ROP1-B299 (S09-01): the APK's HF_GetLineWidth (0x47490) scans past the play-time NUL up to 1000 bytes, while the port measures only the bounded string.
    ops.push({
      op: 'text', textId: 'preview:time', text: preview.playtime ?? '',
      x: CONFIRM_TEXT.previewTime.x, y: CONFIRM_TEXT.previewTime.y, color: COLORS.black, align: 'right',
    });
    if (preview.route === 1) {
      ops.push({
        op: 'text', textId: 'preview:route-star', text: '*',
        x: CONFIRM_TEXT.previewStar.x, y: CONFIRM_TEXT.previewStar.y, color: COLORS.routeStar, align: 'center', nativeAlign: 'left',
      });
    }
    return;
  }
  ops.push({
    op: 'text', textId: 'load:4', text: loadText(4),
    x: CONFIRM_TEXT.noData.x, y: CONFIRM_TEXT.noData.y, color: COLORS.black, align: 'center',
  });
}

/**
 * Fresh-confirmation yes/no option text + underline ops.
 * @param {any} ops
 * @param {any} confirm
 * @returns {void}
 */
function pushConfirmFreshOps(ops, confirm) {
  ops.push({
    op: 'text', textId: 'rtcm:11', text: getRtcm(11),
    x: CONFIRM_TEXT.freshOptions[0].x, y: CONFIRM_TEXT.freshOptions[0].y,
    width: 124, color: COLORS.description, align: 'center',
  });
  ops.push({
    op: 'text', textId: 'rtcm:12', text: getRtcm(12),
    x: CONFIRM_TEXT.freshOptions[1].x, y: CONFIRM_TEXT.freshOptions[1].y,
    width: 124, color: COLORS.description, align: 'center',
  });
  ops.push({
    op: 'icon', group: 'rmgm', child: CONFIRM_TEXT.underlineChild,
    x: freshUnderlineX(confirm.sel), y: CONFIRM_TEXT.freshUnderlineY, anchor: 0x11,
  });
}

/**
 * Single-option continuation text + underline ops.
 * @param {any} ops
 * @param {any} bag
 * @returns {void}
 */
function pushConfirmSingleOps(ops, bag) {
  // Approved ROP1-B238 (S15-05): NewGameSub_Render 0x59910 computes the no-save first-option id 2 ('OK'), but the APK's one-option branch 0x59c98 hard-codes id 6 ('이어하기'); the pack-1 port draws the computed id (2 without a save, 6 with one), like the dual layout below. Packs 2-6 keep the previous id 6.
  const singleId = singleOptionId(bag.state, bag.hasFile, bag.policy);
  ops.push({
    op: 'text', textId: `load:${singleId}`, text: bag.loadText(singleId),
    x: CONFIRM_TEXT.continueSingle.x, y: CONFIRM_TEXT.continueSingle.y, color: COLORS.description, align: 'center',
  });
  ops.push({
    op: 'icon', group: 'rmgm', child: CONFIRM_TEXT.underlineChild,
    x: CONFIRM_TEXT.continueSingleUnderline.x, y: CONFIRM_TEXT.continueSingleUnderline.y, anchor: 0x11,
  });
}

/**
 * Dual-option continuation text + underline ops.
 * @param {any} ops
 * @param {any} bag
 * @returns {void}
 */
function pushConfirmDualOps(ops, bag) {
  const firstId = bag.hasFile ? 6 : 2;
  ops.push({
    op: 'text', textId: `load:${firstId}`, text: bag.loadText(firstId),
    x: CONFIRM_TEXT.continueDual[0].x, y: CONFIRM_TEXT.continueDual[0].y, color: COLORS.description, align: 'center',
  });
  ops.push({
    op: 'text', textId: 'load:7', text: bag.loadText(7),
    x: CONFIRM_TEXT.continueDual[1].x, y: CONFIRM_TEXT.continueDual[1].y, color: COLORS.description, align: 'center',
  });
  ops.push({
    op: 'icon', group: 'rmgm', child: CONFIRM_TEXT.underlineChild,
    x: CONFIRM_TEXT.continueDualUnderlineY.x,
    y: CONFIRM_TEXT.continueDualUnderlineY.y0 + CONFIRM_TEXT.continueDualUnderlineY.pitch * bag.confirm.sel,
    anchor: 0x11,
  });
}

/**
 * Pure confirmation plan. `adapters` is `{ loadText(id), preview }`
 * where `loadText` reads the t/_T_L bank (ids recorded verbatim per
 * case) and `preview` is the normalized checkpoint metadata or null.
 * @param {any} state
 * @param {any} sprites
 * @param {any} adapters
 * @returns {any}
 */
export function confirmationPlan(state, sprites, adapters = {}) {
  if (!state || state.view !== 'confirm' || !state.confirm) {
    throw new TypeError('native-title-render: confirmationPlan needs a confirm state');
  }
  const rcno = requireSpriteEntry(sprites?.rcno, 's/RCNO');
  const { loadText = null, preview = null } = adapters;
  if (typeof loadText !== 'function') throw new TypeError('native-title-render: confirmationPlan needs loadText(id)');
  const effectivePolicy = titlePolicy(state, adapters);
  const confirm = state.confirm;
  const hasFile = confirm.hasFile === true;
  if (hasFile && (preview === null || preview === undefined)) {
    throw new TypeError('native-title-render: confirmation with file needs preview metadata');
  }
  const isNew = confirm.kind === 'fresh';
  const base = planHeader(state);
  // Approved ROP1-B134 (S19-01, round 14): the APK reuses the frozen title-list animation counter (alpha 150 at 11/13); the port draws the confirmation backdrop at alpha 255 (1).
  base.ops[1].alpha = 1;
  pushConfirmNotebookOps(base.ops, rcno, isNew);

  const headerId = !hasFile ? 0 : (isNew ? 5 : 1);
  base.ops.push({
    op: 'text', textId: `load:${headerId}`, text: loadText(headerId),
    x: CONFIRM_TEXT.description.x, y: CONFIRM_TEXT.description.y,
    width: CONFIRM_TEXT.description.width, color: COLORS.description, align: 'center',
  });
  pushConfirmPreviewOps(base.ops, { preview, loadText, hasFile });

  if (isNew) {
    pushConfirmFreshOps(base.ops, confirm);
  } else if (confirm.maxSel === 1) {
    pushConfirmSingleOps(base.ops, { state, hasFile, loadText, policy: effectivePolicy });
  } else {
    pushConfirmDualOps(base.ops, { confirm, hasFile, loadText });
  }
  base.ops.push({ op: 'icon', ...CANCEL_GLYPH });
  return Object.freeze({ view: 'confirm', ...base, ops: Object.freeze(base.ops) });
}

/**
 * Exact native delete-popup geometry (`setFramePopupList` with width80
 * and one row: height 1*19+8=27, centered on 240x400). Fill is opaque
 * nominal RGB(221,223,218) with an inclusive black border and one extra
 * black bottom line. Text draws at center-x 120, y frameY+8, black
 * original bitmap, horizontal-center anchor, maximum text width1000.
 */
export const DELETE_POPUP_FRAME = Object.freeze({ x: 80, y: 186, w: 80, h: 27 });
export const DELETE_POPUP_FILL = Object.freeze([221, 223, 218]);
export const DELETE_POPUP_TEXT = Object.freeze({ x: 120, y: 194, width: 1000 });

/**
 * Title-owned common-notice frame painter (`drawPopupFrame` 0x51a08).
 * Title-local helper: root owns the generic/acquisition notice
 * rendering and may consolidate this with its common notice helper
 * during final merge. Uses the renderer's 2d context directly, in the
 * same pixel conventions as the `box` op in `paintMenuPlan` below.
 * @param {any} renderer
 * @param {any} op
 * @returns {string}
 */
export function paintTitleDeletePopup(renderer, op) {
  if (!renderer || !renderer.ctx || typeof renderer.ctx.fillRect !== 'function') {
    throw new TypeError('native-title-render: title-delete-popup needs a renderer with a 2d context');
  }
  const frame = op && typeof op === 'object'
    ? { x: op.x, y: op.y, w: op.w, h: op.h }
    : { ...DELETE_POPUP_FRAME };
  for (const [key, value] of Object.entries(frame)) {
    if (!Number.isFinite(value)) {
      throw new TypeError(`native-title-render: title-delete-popup frame ${key} must be finite`);
    }
  }
  const ctx = renderer.ctx;
  const [r, g, b] = DELETE_POPUP_FILL;
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.strokeRect(frame.x + 0.5, frame.y + 0.5, frame.w - 1, frame.h - 1);
  // Extra black bottom line (x+1,y+h)..(x+w-2,y+h).
  ctx.fillStyle = '#000';
  ctx.fillRect(frame.x + 1, frame.y + frame.h, frame.w - 2, 1);
  return 'painted';
}

/**
 * Pure deletion-acknowledgement plan. Renders the RETAINED fresh
 * confirmation background/content first (the existing `NewGameSub`
 * surface, including its frozen preview of the just-deleted record),
 * then the small native popup last (`drawPopupMsg` order): the exact
 * 80x27 frame plus the RTCM14 bitmap message. No invented visible
 * 확인 row, underline, replacement notebook heading, or separate modal
 * screen: acknowledgement is any next key or game-frame touch.
 * `adapters` is `{ loadText(id), preview }` with the retained frozen
 * preview of the deleted record.
 * @param {any} state
 * @param {any} sprites
 * @param {any} adapters
 * @returns {any}
 */
export function deleteNoticePlan(state, sprites, adapters = {}) {
  if (!state || state.view !== 'delete-notice' || !state.confirm || state.confirm.kind !== 'delete-notice') {
    throw new TypeError('native-title-render: deleteNoticePlan needs a delete-notice state');
  }
  const text = state.confirm.text;
  if (typeof text !== 'string' || text.length === 0) {
    throw new TypeError('native-title-render: delete-notice text must be a non-empty string');
  }
  requireSpriteEntry(sprites?.rcno, 's/RCNO');
  const { loadText = null, preview = null } = adapters;
  const retained = {
    ...state,
    view: 'confirm',
    confirm: { kind: 'fresh', maxSel: 1, sel: 0, hasFile: true },
  };
  const base = confirmationPlan(retained, sprites, {
    loadText, preview, patchPolicy: titlePolicy(state, adapters),
  });
  const ops = [
    ...base.ops,
    { op: 'title-delete-popup', ...DELETE_POPUP_FRAME },
    {
      op: 'text', textId: 'rtcm:14', text,
      x: DELETE_POPUP_TEXT.x, y: DELETE_POPUP_TEXT.y,
      width: DELETE_POPUP_TEXT.width, color: COLORS.black, align: 'center',
    },
  ];
  return Object.freeze({
    view: 'delete-notice',
    owner: base.owner,
    revision: base.revision,
    generation: base.generation,
    ops: Object.freeze(ops),
  });
}

/**
 * Pure ending-grid plan. `grid` is a `describeEndingGrid` model;
 * locked cells never carry title/outline/details in the plan.
 * @param {any} state
 * @param {any} sprites
 * @param {any} grid
 * @returns {any}
 */
export function endingGridPlan(state, sprites, grid) {
  if (!state || state.view !== 'endings') throw new TypeError('native-title-render: endingGridPlan needs an endings state');
  const header = planHeader(state);
  const ops = endingGridOps(sprites, grid);
  return Object.freeze({ view: 'endings', ...header, ops: Object.freeze(ops) });
}

/**
 * Pure ending-detail plan: the preserved grid beneath plus the single
 * upper overlay (frame (10,10,220,304), body at (29,29) width177).
 * `detail` is a `describeEndingDetail` model carrying the exact RDI1
 * description; opening it never writes a switch/read/unlock bit and
 * any-touch/OK/back returns to the same grid selection.
 * @param {any} state
 * @param {any} sprites
 * @param {any} grid
 * @param {any} detail
 * @returns {any}
 */
export function endingDetailPlan(state, sprites, grid, detail) {
  if (!state || state.view !== 'ending-detail') {
    throw new TypeError('native-title-render: endingDetailPlan needs an ending-detail state');
  }
  if (!detail || typeof detail.dsc !== 'string' || detail.dsc.length === 0) {
    throw new TypeError('native-title-render: endingDetailPlan needs exact detail description text');
  }
  const header = planHeader(state);
  const ops = endingGridOps(sprites, grid);
  ops.push({
    op: 'box', x: ENDING_DETAIL.frame.x, y: ENDING_DETAIL.frame.y,
    w: ENDING_DETAIL.frame.w, h: ENDING_DETAIL.frame.h,
    fillAlpha: BACKDROP_DIM_ALPHA, border: COLORS.footerOutline,
  });
  ops.push({
    op: 'text', textId: `ending:dsc:${detail.id}`, text: detail.dsc,
    x: ENDING_DETAIL.body.x, y: ENDING_DETAIL.body.y,
    width: ENDING_DETAIL.body.width, maxLines: 32, color: COLORS.white, align: 'left',
  });
  return Object.freeze({ view: 'ending-detail', ...header, ops: Object.freeze(ops) });
}

/**
 * @param {any} sprites
 * @param {any} grid
 * @returns {any[]}
 */
function endingGridOps(sprites, grid) {
  const rcno = requireSpriteEntry(sprites?.rcno, 's/RCNO');
  if (!grid || !Array.isArray(grid.cells) || grid.cells.length !== ENDING_GRID.count) {
    throw new TypeError('native-title-render: ending grid ops need a describeEndingGrid model');
  }
  /** @type {any[]} */
  const ops = [
    { op: 'fill' },
    {
      op: 'sprite', group: 'rmno', seq: NOTEBOOK_ENDING.seq, direction: NOTEBOOK_ENDING.direction,
      frame: NOTEBOOK_ENDING.frame,
      parts: directionParts(rcno, NOTEBOOK_ENDING.seq, NOTEBOOK_ENDING.frame, NOTEBOOK_ENDING.direction),
      x: NOTEBOOK_ENDING.x, y: NOTEBOOK_ENDING.y, alpha: 1,
    },
    { op: 'icon', group: 'rmmt', child: HEADING_ENDING.child, x: HEADING_ENDING.x, y: HEADING_ENDING.y, anchor: HEADING_ENDING.anchor },
  ];
  for (const cell of grid.cells) {
    const origin = endingCellOrigin(cell.id);
    const iconChild = !cell.unlocked
      ? ENDING_FOOTER.iconLockedChild
      : (cell.selected ? ENDING_FOOTER.iconUnlockedSelectedChild : ENDING_FOOTER.iconUnlockedChild);
    ops.push({ op: 'icon', group: 'rmkw', child: iconChild, x: origin.x, y: origin.y, anchor: 9 });
    if (cell.selected) {
      ops.push({ op: 'icon', group: 'rmgm', child: ENDING_FOOTER.markerChild, x: origin.x, y: origin.y, anchor: 0x12 });
    }
  }
  ops.push({
    op: 'box', x: ENDING_FOOTER.box.x, y: ENDING_FOOTER.box.y,
    w: ENDING_FOOTER.box.w, h: ENDING_FOOTER.box.h,
    fillAlpha: BACKDROP_DIM_ALPHA, border: COLORS.footerOutline,
  });
  if (grid.footer.kind === 'unlocked') {
    if (typeof grid.footer.title !== 'string' || typeof grid.footer.outline !== 'string') {
      throw new TypeError('native-title-render: unlocked footer needs title/outline strings');
    }
    ops.push({
      op: 'text', textId: `ending:title:${grid.selectedId}`, text: grid.footer.title,
      x: ENDING_FOOTER.title.x, y: ENDING_FOOTER.title.y, color: COLORS.endingTitle, align: 'center',
    });
    ops.push({
      op: 'text', textId: `ending:outline:${grid.selectedId}`, text: grid.footer.outline,
      x: ENDING_FOOTER.outline.x, y: ENDING_FOOTER.outline.y, color: COLORS.white, align: 'center',
    });
  } else if (grid.footer.kind === 'locked') {
    if (grid.footer.title !== getRtcm(10)) {
      throw new Error('native-title-render: locked footer must be exactly RTCM10');
    }
    ops.push({
      op: 'text', textId: 'rtcm:10', text: grid.footer.title,
      x: ENDING_FOOTER.title.x, y: ENDING_FOOTER.title.y, color: COLORS.white, align: 'center',
    });
  } else {
    throw new TypeError('native-title-render: ending footer kind must be locked or unlocked');
  }
  ops.push({ op: 'icon', ...CANCEL_GLYPH });
  return ops;
}

/**
 * @param {any} assets
 * @param {any} name
 * @returns {any}
 */
function requireMenuGroup(assets, name) {
  if (name === 'background') {
    if (!assets.background) throw new Error('native-title-render: background asset missing');
    return assets.background;
  }
  const group = assets[name];
  if (!group) throw new Error(`native-title-render: image group ${name} missing`);
  return group;
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintMenuBoxOp(bag, op) {
  const ctx = bag.renderer.ctx;
  if (bag.nativeAlpha) {
    paintNativeAlphaRect(ctx, op, Math.round(op.fillAlpha * 255));
  } else {
    ctx.globalAlpha = op.fillAlpha;
    ctx.fillStyle = '#000';
    ctx.fillRect(op.x, op.y, op.w, op.h);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = op.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(op.x + 0.5, op.y + 0.5, op.w - 1, op.h - 1);
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintMenuTextOp(bag, op) {
  if (typeof op.text !== 'string') throw new TypeError('native-title-render: text op needs a string');
  if (op.width === undefined || op.width === null) {
    bag.renderer.drawRunText(op.text, op.x, op.y, op.color || '#fff', (bag.nativeAlpha && op.nativeAlign) || op.align || 'center');
    return;
  }
  paintWrappedText(bag.renderer, bag.assets, op, bag.nativeAlpha);
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
/** @type {Record<string, (bag: any, op: any) => void>} */
const MENU_OP_PAINTERS = Object.freeze({
  fill: (bag) => { bag.renderer.clear(); },
  image: (bag, op) => {
    bag.renderer.drawAnchored(requireMenuGroup(bag.assets, 'background'), op.x, op.y, op.anchor, op.alpha, bag.nativeAlpha);
  },
  sprite: (bag, op) => {
    const images = requireMenuGroup(bag.assets, op.group);
    bag.renderer.drawSpriteParts(images, op.parts, op.x, op.y, op.alpha, bag.nativeAlpha);
  },
  icon: (bag, op) => {
    const images = requireMenuGroup(bag.assets, op.group);
    const source = images[op.child];
    if (!source) throw new Error(`native-title-render: image ${op.group}[${op.child}] missing`);
    bag.renderer.drawAnchored(source, op.x, op.y, op.anchor, 1);
  },
  box: paintMenuBoxOp,
  'title-delete-popup': (bag, op) => { paintTitleDeletePopup(bag.renderer, op); },
  text: paintMenuTextOp,
});

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintMenuOp(bag, op) {
  const painter = MENU_OP_PAINTERS[op.op];
  if (!painter) throw new Error(`native-title-render: unknown plan op ${String(op.op)}`);
  painter(bag, op);
}

/**
 * Paint a plan with a Renderer. `assets` maps group names to image
 * arrays: `{ background, rmm, rmno, rmmt, rmgm, rmkw, rpt1 }`
 * (background is a single canvas). Every required asset must resolve;
 * missing groups/children/font throw instead of painting a guessed
 * frame. Text WITH a native width paints through the real
 * bitmap/markup layout (`layoutText` at 15px line spacing +
 * `drawLaidOutPage`); control sequences never surface as user text
 * and multi-page overflow throws rather than truncating. Text
 * without a width keeps an exact single bitmap run.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} input
 * @returns {string}
 */
export function paintMenuPlan(renderer, assets, plan, { nativeAlpha = false } = {}) {
  if (!renderer || typeof renderer.drawSpriteParts !== 'function') {
    throw new TypeError('native-title-render: renderer with sprite/anchor/text APIs required');
  }
  if (!assets || typeof assets !== 'object') throw new TypeError('native-title-render: assets required');
  if (!plan || !Array.isArray(plan.ops)) throw new TypeError('native-title-render: plan with ops required');
  const bag = { renderer, assets, nativeAlpha };
  for (const op of plan.ops) paintMenuOp(bag, op);
  return 'painted';
}

/**
 * @param {any} renderer
 * @param {any} op
 * @returns {any}
 */
function validatePaintWrappedText(renderer, op) {
  const font = renderer.font;
  if (!font || typeof font.drawGlyph !== 'function') {
    throw new Error('native-title-render: recovered bitmap font required for width-constrained text');
  }
  if (!Number.isInteger(op.width) || op.width < 1) {
    throw new RangeError(`native-title-render: text width must be >= 1, got ${String(op.width)}`);
  }
  const align = op.align || 'center';
  if (align !== 'left' && align !== 'center') {
    throw new RangeError(`native-title-render: wrapped text align must be left or center, got ${String(align)}`);
  }
  return { font, align };
}

/**
 * @param {any} assets
 * @returns {any}
 */
function makeWrappedDrawIcon(assets) {
  const icons = Array.isArray(assets.rpt1) ? assets.rpt1 : [];
  return /** @type {(ctx: any, index: any, x: any, y: any) => void} */ ((ctx, index, x, y) => {
    const art = icons[index];
    if (art) ctx.drawImage(art, Math.round(x), Math.round(y));
  });
}

/**
 * @param {any} text
 * @param {any} previousRawEnd
 * @param {any} firstRawIndex
 * @returns {number}
 */
function nativeH2RawStart(text, previousRawEnd, firstRawIndex) {
  const between = text.slice(previousRawEnd, firstRawIndex);
  const newline = between.lastIndexOf(';');
  return newline < 0 ? previousRawEnd : previousRawEnd + newline + 1;
}

/**
 * HF_GetWidth2 measured width from a raw start index (starts at 1).
 * @param {any} tokens
 * @param {any} rawStart
 * @param {any} width
 * @returns {number}
 */
function measureNativeH2Line(tokens, rawStart, width) {
  let measured = 1; // HF_GetWidth2 0x470f4, not the draw pen's zero.
  for (const token of tokens) {
    if (token.rawIndex < rawStart) continue;
    if (token.type === 'newline' || token.raw === '\0') break;
    if (token.type === 'color') continue;
    // Original ASCII/Korean advances, including the raw space.
    const next = measured + (token.raw.charCodeAt(0) < 0x80 ? 7 : 11);
    if (next > width) break;
    measured = next;
  }
  return measured === 1 ? 0 : measured;
}

/**
 * Pack1 HF_DrawTextAnchorH2 per-line paint (centers from the pending
 * raw index, unlike H3's centered box).
 * @param {any} bag
 * @returns {void}
 */
function paintNativeH2Lines(bag) {
  const { renderer, font, op, tokens, drawIcon, page } = bag;
  let previousRawEnd = 0;
  for (const line of page.lines) {
    if (line.items.length === 0) continue;
    const first = line.items[0];
    const last = line.items.at(-1);
    const rawStart = nativeH2RawStart(op.text, previousRawEnd, first.rawIndex);
    const measured = measureNativeH2Line(tokens, rawStart, op.width);
    const nativeX = op.x - (measured >> 1); // H2 0x4896c / 0x48a18.
    drawLaidOutPage(renderer.ctx, font, { lines: [line] }, nativeX, op.y, { drawIcon });
    previousRawEnd = last.rawIndex + (last.char?.length ?? 1);
  }
}

/**
 * Native width-constrained text: real bitmap/markup layout at the
 * plan's (x, y) anchor. Centered text centers each laid-out line
 * inside the width; left text starts at x. Requires the renderer's
 * recovered bitmap font: without it the paint throws instead of
 * substituting a system font.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} op
 * @param {any} nativeH2
 * @returns {void}
 */
function paintWrappedText(renderer, assets, op, nativeH2 = false) {
  const { font, align } = validatePaintWrappedText(renderer, op);
  const laid = layoutText(op.text, {
    font,
    width: op.width,
    maxLines: op.maxLines ?? 32,
    align: nativeH2 ? 'left' : align,
    defaultColor: op.color || '#fff',
  });
  if (laid.pages.length !== 1) {
    throw new Error(`native-title-render: text op ${String(op.textId)} overflows its frame; refusing to truncate`);
  }
  const originX = align === 'center' ? op.x - (op.width >> 1) : op.x;
  const drawIcon = makeWrappedDrawIcon(assets);
  if (!nativeH2 || align === 'left') {
    drawLaidOutPage(renderer.ctx, font, laid.pages[0], originX, op.y, { drawIcon });
    return;
  }
  const tokens = tokenizeRawText(op.text);
  paintNativeH2Lines({
    renderer, font, op, tokens, drawIcon, page: laid.pages[0],
  });
}

/**
 * Owner-guarded paint: a plan whose opaque owner or revision no
 * longer matches `current` returns 'stale' WITHOUT touching the
 * renderer, so a slow asset load can never overpaint a newer menu or
 * a replacement owner. Only a 'painted' result authorizes the host
 * to call `controller.commitPaint(plan)`.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} current
 * @param {any} options
 * @returns {string}
 */
export function paintMenuPlanGuarded(renderer, assets, plan, current, options) {
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintMenuPlan(renderer, assets, plan, options);
}

/**
 * @param {any} plan
 * @param {any} current
 * @returns {boolean}
 */
function isCurrentOwnerPlan(plan, current) {
  if (!plan || typeof plan.owner !== 'object' || !current) return false;
  return plan.owner === current.owner && plan.revision === current.revision;
}

/**
 * Async asset preparation with a post-await owner recheck: resolves
 * `resolveAssets()`, then validates the plan against the LIVE owner
 * (`getCurrent()` is called AFTER the await) before any canvas
 * write. Stale plans paint nothing and commit nothing.
 * @param {any} renderer
 * @param {any} resolveAssets
 * @param {any} plan
 * @param {any} getCurrent
 * @param {any} options
 * @returns {Promise<string>}
 */
export async function prepareAndPaintMenu(renderer, resolveAssets, plan, getCurrent, options) {
  if (typeof resolveAssets !== 'function') throw new TypeError('native-title-render: resolveAssets function required');
  if (typeof getCurrent !== 'function') throw new TypeError('native-title-render: getCurrent function required');
  const assets = await resolveAssets();
  const current = getCurrent();
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintMenuPlan(renderer, assets, plan, options);
}

export { CONTINUE_TOUCH, FRESH_TOUCH_RECTS };
