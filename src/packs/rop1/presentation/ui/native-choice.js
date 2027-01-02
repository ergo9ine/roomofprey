// @ts-check
/**
 * Isolated original blocking choice menu (opcodes 50/51) — pure UI/controller.
 *
 * Scope: finite component package only. No host/app/VM integration, no writes
 * to room state, profile, or quest switches here. The host applies the
 * returned confirm intent (immediate quest bit) and the later close intent
 * (delayed resume) separately so the immediate-quest / delayed-resume seam
 * stays explicit for the next integration.
 *
 * Source basis (see task): EventMgr_setSelect 0x36c74 (opcode 50 => 3 rows,
 * 51 => 2; phase byte+0x1e starts 9; selection starts 0), EventMgr_drawSelect
 * 0x35b30 / drawSelectBar 0x358d0 (geometry, emphasis, alpha), key_UpDown
 * 0x515f0 / isOkKey 0x51628 (up -1/ASCII2, down -2/ASCII8, OK -5/ASCII5),
 * EventMgr_KeyPressed 0x378fc (phase 9 input; cancel/shortcut notebook
 * intents; ignore once phase <= 8), EventMgr_checkTouchSelect 0x35670
 * (inclusive select-then-confirm), drawCursor 0x4ae1c (p/RMGM child 1,
 * anchor 9).
 *
 * Browser-safe: no DOM at import time; DOM work stays in
 * mountNativeChoiceLayer with an injected document. No `.analysis` imports.
 * Wrap metrics mirror `src/platform/classic/font.js` (ASCII advance 7 / extent 6,
 * Korean advance 11 / extent 10, line spacing 15).
 */

export { CHOICE_PHASE_ACTIVE, CHOICE_PHASE_CONFIRMED, CHOICE_DEFAULT_W, CHOICE_DEFAULT_H, CHOICE_WIDE_B, CHOICE_TEXT_DX, CHOICE_TEXT_DY, CHOICE_TEXT_WIDTH_SUB, CHOICE_LINE_STEP, CHOICE_ROW_PAD, CHOICE_ROW_GAP, CHOICE_COLOR_SELECTED, CHOICE_COLOR_UNSELECTED, CHOICE_TEXT_SELECTED, CHOICE_TEXT_UNSELECTED, CHOICE_CURSOR_GROUP, CHOICE_CURSOR_CHILD, CHOICE_CURSOR_ANCHOR, CHOICE_OPCODE_THREE, CHOICE_OPCODE_TWO } from './native-choice/shared.js';
export { hfChoiceLineCount, wrapChoiceLabel, choiceMenuWidth, computeChoiceLayout, pointInRowInclusive } from './native-choice/text-layout.js';
export { createNativeChoice } from './native-choice/state.js';
export { mountNativeChoiceLayer } from './native-choice/mount.js';
