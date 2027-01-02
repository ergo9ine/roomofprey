// @ts-check
import { LINE_HEIGHT } from '../../../../../platform/classic/font.js';

/** Active input phase (EventMgr_setSelect stores 9 at byte+0x1e). */
export const CHOICE_PHASE_ACTIVE = 9;

/** Confirm moves the phase to 8; paints then tick 8..1; 0 closes. */
export const CHOICE_PHASE_CONFIRMED = 8;

/** Original logical framebuffer default. */
export const CHOICE_DEFAULT_W = 240;

export const CHOICE_DEFAULT_H = 400;

/** Native row width when W > 239 (EventMgr_setSelect branch). */
export const CHOICE_WIDE_B = 176;

/** Text inset: native font at x+7 with width B-14. */
export const CHOICE_TEXT_DX = 7;

export const CHOICE_TEXT_DY = 5;

export const CHOICE_TEXT_WIDTH_SUB = 14;

/** Row height 15*lineCount+5; next row y += height+7 (gap is inert). */
export const CHOICE_LINE_STEP = LINE_HEIGHT;

export const CHOICE_ROW_PAD = 5;

export const CHOICE_ROW_GAP = 7;

/** Native bar colors. */
export const CHOICE_COLOR_SELECTED = 150;

export const CHOICE_COLOR_UNSELECTED = 0;

export const CHOICE_TEXT_SELECTED = 255;

export const CHOICE_TEXT_UNSELECTED = 57;

/** Cursor source: p/RMGM child 1 at (x, y), anchor 9 (drawCursor 0x4ae1c). */
export const CHOICE_CURSOR_GROUP = 'p/RMGM';

export const CHOICE_CURSOR_CHILD = 1;

export const CHOICE_CURSOR_ANCHOR = 9;

/** Opcodes: 50 => three-way, 51 => two-way. */
export const CHOICE_OPCODE_THREE = 50;

export const CHOICE_OPCODE_TWO = 51;
