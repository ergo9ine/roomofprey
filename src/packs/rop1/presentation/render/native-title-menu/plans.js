// @ts-check

/** Main, new-game, and confirmation title plans. */

import { directionParts } from '../../../../../resources/sprites.js';
import { getRtcm } from '../../../../../resources/native-menu-text.js';
import { MAIN_ROW_SEQS, NEW_ROW_SEQS } from '../../ui/native-title-menu.js';
import {
  SELECTED_ALPHA,
  DIM_ALPHA,
  NEW_HEADING_ALPHA,
  MAIN_ROW_ORIGIN,
  NEW_ROW_ORIGIN,
  NEW_HEADING,
  CANCEL_GLYPH,
  NOTEBOOK_CONFIRM,
  HEADING_CONFIRM,
  COLORS,
  CONFIRM_TEXT,
  requireSpriteEntry,
  titlePolicy,
  singleOptionId,
  rowParts,
  mainRowY,
  newRowY,
  freshUnderlineX,
  planHeader,
  drawFrameForCounter,
  backdropAlphaForCounter,
} from './shared.js';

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
