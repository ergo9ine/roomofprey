// @ts-check

/** Shared title-menu geometry constants and plan helpers. */

import { directionParts } from '../../../../../resources/sprites.js';
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../../ui/native-title-menu.js';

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
export function requireSpriteEntry(entry, name) {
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
export function titlePolicy(state, adapters) {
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
export function singleOptionId(state, hasFile, policy) {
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
export function rowParts(rcmEntry, seq, direction, frame) {
  return directionParts(requireSpriteEntry(rcmEntry, 's/RCM'), seq, frame, direction);
}

/**
 * @param {any} i
 * @returns {number}
 */
export function mainRowY(i) {
  return MAIN_ROW_ORIGIN.y0 + MAIN_ROW_ORIGIN.pitch * i;
}

/**
 * @param {any} i
 * @returns {number}
 */
export function newRowY(i) {
  return NEW_ROW_ORIGIN.y0 + NEW_ROW_ORIGIN.pitch * i;
}

/**
 * @param {any} sel
 * @returns {number}
 */
export function freshUnderlineX(sel) {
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
export function planHeader(state) {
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
 * Exact native delete-popup geometry (`setFramePopupList` with width80
 * and one row: height 1*19+8=27, centered on 240x400). Fill is opaque
 * nominal RGB(221,223,218) with an inclusive black border and one extra
 * black bottom line. Text draws at center-x 120, y frameY+8, black
 * original bitmap, horizontal-center anchor, maximum text width1000.
 */
export const DELETE_POPUP_FRAME = Object.freeze({ x: 80, y: 186, w: 80, h: 27 });
export const DELETE_POPUP_FILL = Object.freeze([221, 223, 218]);
export const DELETE_POPUP_TEXT = Object.freeze({ x: 120, y: 194, width: 1000 });
