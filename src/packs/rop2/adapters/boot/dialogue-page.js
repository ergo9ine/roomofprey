// @ts-check
import {
  LINE_HEIGHT as ROP2_LINE_PITCH, layoutRoP2Text, rope2DialoguePage, rop2TextBoxWrapWidth,
} from '../../presentation/render/text.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import { driveRoP2MovieSkip } from '../ui/skip.js';

/**
 * RoP2 dialogue page budget — the NATIVE textbox page unit, settled from the
 * binary (the audit left it UNPROVEN; this is the finding).
 *
 * The native page unit is NOT a box-height formula: `EventMgr_keyPressedInTextBox
 * 0x3d1f8` advances the text byte cursor `_eventManager+0x80` by the current
 * page's byte span `+0x8c` (0x3d23c–0x3d258: `add r3,r1,r3` /
 * `str r3,[r4,#0x80]`, closing via `EventMgr_initTextBox @ 0x3a3b8` only when
 * `+0x80 >= +0x84`, the string end) and that span is `HF_GetByteLenPrintable
 * 0x526f0`'s return for a `maxLinePage` line budget: `EventMgr_setCurLineLength
 * 0x3d140` reads `ldr ip,[r4,#0xa8]` (0x3d158), passes it as the 5th argument
 * (0x3d16c `str ip,[sp]`) and stores the returned byte length at `+0x8c`
 * (0x3d178). So the per-page LINE budget is `_eventManager+0xa8`
 * (`maxLinePage`), authored per text op by `EventMgr_setTextScript @ 0x3e3fc`:
 *   - op37/41 (standard `;` box, 0x3e4b8): 5  (`mov r2,#5` @ 0x3e4cc,
 *     `str r2,[r4,#0xa8]` @ 0x3e4d0);
 *   - op42 (popup @ 0x3e588): 3               (@ 0x3e590/@ 0x3e594);
 *   - op44 (fullscreen-385 @ 0x3e458): 2      (@ 0x3e468/@ 0x3e46c);
 *   - op45 (fullscreen-399 @ 0x3e474): `(lcdG.height - 19) / (rowStride + 7)`
 *     (@ 0x3e48c–@ 0x3e4b0). The row-stride byte also fixes the line advance
 *     `rowStride + 5` (`HF_DrawTextAnchorH2 @ 0x55348–0x55364`), which is this
 *     port's RoP2 line pitch 16 (`LINE_HEIGHT` in src/render/rop2/text.js —
 *     HEIGHT_HAN 11 + 5 @ 0x2e6cc, F2; the 15 belongs to RoP1) → stride 11 →
 *     divisor 18 → 21 lines @ 400, 25 @ 480 (F9);
 *   - op38/39/43 carry NO `+0xa8` writer, so they inherit the
 *     `EventMgr_initTextBox @ 0x3a3b8` default 3 (`mov r3,#3` @ 0x3a418,
 *     `str r3,[r4,#0xa8]` @ 0x3a420) — the budget for the DOMINANT text ops in
 *     the corpus (op39+op43 = 9240 of the 10172 sites).
 *
 * So no single native number exists (5 / 3 / 2 / computed) — the arms above
 * are kept SEPARATE. The box that carries them is the DSC sheet
 * (`ROP2_TEXTBOX_SHEET` in src/render/rop2/text.js, F5), NOT the RoP1
 * `STANDARD_FRAME` black card: the scene.js STANDARD_* values stay the
 * pack-1 words and are no longer the RoP2 textbox source. Callers that know
 * the opcode pass `{ op, mode, lcdW }` to `rop2DialoguePageView`; the live
 * host path threads `dialogue.opcode` through (sweep-dialogue-select D1/D3).
 */
export const ROP2_DIALOGUE_LINES_PER_PAGE = 3;

/**
 * Native per-op page budgets (`maxLinePage` at `_eventManager+0xa8`,
 * authored by `EventMgr_setTextScript @ 0x3e3fc`). Kept as SEPARATE arms —
 * never collapsed into one number (pack 3's port flattened a four-arm wrap
 * ladder and that is a separate open defect):
 *   - op37/41 (standard `;` box, 0x3e4b8): 5  (`mov r2,#5` @ 0x3e4cc,
 *     `str r2,[r4,#0xa8]` @ 0x3e4d0);
 *   - op42 (popup @ 0x3e588): 3               (`mov r3,#3` @ 0x3e58c);
 *   - op44 (fullscreen-385 @ 0x3e458): 2      (`mov r3,#2` @ 0x3e468);
 *   - op45 (fullscreen-399 @ 0x3e474): `(lcdH - 19) / (rowStride + 7)`
 *     (`sub r3,r3,#0x13 @ 0x3e48c`, `add r1,r1,#7 @ 0x3e4a8`, `bl idiv
 *     0x3e4ac`; rowStride = lineHeight - 5 via the `rowStride + 5` line
 *     advance `HF_DrawTextAnchorH2 @ 0x55360`, so the 16px RoP2 rows give
 *     381/18 = 21 @ 400 and 461/18 = 25 @ 480 — F2/F9: the divisor feed moved
 *     with the pitch, never a hand-set 17/22);
 *   - everything else (dominant op38/39/43): the `EventMgr_initTextBox
 *     0x3a3b8` default 3 (`mov r3,#3` @ 0x3a418).
 */
export const ROP2_DIALOGUE_LINES_PER_OP = Object.freeze({ 37: 5, 41: 5, 42: 3, 44: 2 });

export const ROP2_OP45_HEIGHT_SUB = 19; // #0x13 @0x3e48c

export const ROP2_OP45_STRIDE_ADD = 7; // #7 @0x3e4a8

/** @param {number | null} [op] @param {{ lcdH?: number, lineHeight?: number }} [opts] @returns {number} */
export function rop2DialogueLinesPerPage(op = null, { lcdH = LOGICAL_HEIGHT, lineHeight = ROP2_LINE_PITCH } = {}) {
  if (op === 45) {
    if (!Number.isInteger(lcdH) || lcdH <= ROP2_OP45_HEIGHT_SUB) {
      throw new RangeError(`rop2 dialogue: live lcdH ${String(lcdH)} cannot carry the op45 H-19 numerator (read the device height, never bake)`);
    }
    return Math.trunc((lcdH - ROP2_OP45_HEIGHT_SUB) / ((lineHeight - 5) + ROP2_OP45_STRIDE_ADD));
  }
  if (op === 37 || op === 41) return ROP2_DIALOGUE_LINES_PER_OP[37];
  if (op === 42) return ROP2_DIALOGUE_LINES_PER_OP[42];
  if (op === 44) return ROP2_DIALOGUE_LINES_PER_OP[44];
  return ROP2_DIALOGUE_LINES_PER_PAGE;
}

/**
 * One dialogue page plus whether more remain, resolved through the committed
 * render-layer paging API (src/render/rop2/text.js owns tokenizing/wrap/split;
 * this never re-implements line breaking). `pageIndex` is clamped by
 * `rope2DialoguePage`; a null result means the caller paints its textMissing
 * diagnostic rather than an empty box.
 *
 * F1/F9 feed: `op` + `mode` select BOTH native arms — the `+0xa0` wrap width
 * (`rop2TextBoxWrapWidth` three-arm ladder, `lcdW` LIVE) and the `+0xa8`
 * per-op line budget (`rop2DialogueLinesPerPage`, `lcdH` LIVE for op45) —
 * exactly what `EventMgr_setTextBox @ 0x3c5a4` / `EventMgr_setTextScript
 * 0x3e3fc` author per opcode. An explicit `width`/`linesPerPage` overrides.
 * @param {string} rawText
 * @param {number} [pageIndex]
 * @param {{ op?: number | null, mode?: number | null, linesPerPage?: number | null, width?: number | null, lcdW?: number, lcdH?: number }} [opts]
 * @returns {any}
 */
export function rop2DialoguePageView(rawText, pageIndex = 0, { op = null, mode = null, linesPerPage = null, width = null, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT } = {}) {
  if (typeof rawText !== 'string' || rawText.length === 0) return null;
  const budget = linesPerPage ?? rop2DialogueLinesPerPage(op, { lcdH });
  const w = width ?? rop2TextBoxWrapWidth(op, { mode, lcdW });
  const layout = layoutRoP2Text(rawText, { width: w, maxLines: budget });
  return rope2DialoguePage(layout, pageIndex);
}

/** Native EventMgr_drawText origin/frame arms needed by the opening path.
 *  mode 2 centres the CURRENT page's (at most five) 16px rows around CY;
 *  mode 4 owns a 50px style-1 popup at CY-48 and centres its ink at CY-35.
 *  All values derive from the live LCD words.
 *  @param {number} mode
 *  @param {any} page
 *  @param {number} [lcdW]
 *  @param {number} [lcdH]
 *  @returns {Readonly<Record<string, any>>} */
export function rop2DialoguePaintGeometry(mode, page, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 0) {
    throw new RangeError(`rop2 dialogue paint: live LCD required, got ${String(lcdW)}x${String(lcdH)}`);
  }
  const CX = lcdW >> 1;
  const CY = lcdH >> 1;
  if (mode === 2) {
    const lines = Math.max(1, Math.min(5, Array.isArray(page?.lines) ? page.lines.length : 1));
    return Object.freeze({
      mode, align: 'center', x: CX,
      y: CY - Math.floor((ROP2_LINE_PITCH * lines - 5) / 2) + 9,
      lines, frame: null,
    });
  }
  if (mode === 4) {
    return Object.freeze({
      mode, align: 'center', x: CX, y: CY - 35,
      lines: Math.max(1, Array.isArray(page?.lines) ? page.lines.length : 1),
      frame: Object.freeze({ x: 0, y: CY - 48, w: lcdW, h: 50, alphaPct: 60 }),
    });
  }
  return Object.freeze({
    mode, align: 'left', x: 10, y: lcdH - 65,
    lines: Math.max(1, Array.isArray(page?.lines) ? page.lines.length : 1), frame: null,
  });
}

/** What one OK tap does over a live dialogue page: turn the page while one
 *  remains, else close the box (`EventMgr_keyPressedInTextBox @ 0x3d1f8`
 *  closes only at the whole string). The host tap path and the tests share
 *  this so a tap can never skip to the end or close early.
 *  @param {any} view
 *  @returns {'page' | 'close'} */
export function rop2DialogueAdvance(view) {
  return view && view.hasMore ? 'page' : 'close';
}

/**
 * Pure native movieSkip drive over a live VM (no canvas). Arms the game's own
 * skip flag and ticks until the event terminus or an interactive stop,
 * mirroring `EventMgr_movieSkip @ 0x37a5c`: dialogue waits are discarded in the
 * same tick (base `tickSkipping` @ 0x37be8) while selects/popups stop it. A
 * multi-page dialogue is one VM wait, so the skip fast-forwards the WHOLE
 * string at once and can never strand the VM mid-page. Returns the step count
 * and terminal wait for the caller to render.
 * @param {any} session
 * @param {number} [limit]
 * @returns {any}
 */
export function drainSkipDrive(session, limit = 300) {
  if (session.wait !== 'dialogue') throw new Error(`rop2 skip: opening dialogue does not own input (wait=${String(session.wait)})`);
  return driveRoP2MovieSkip(session, { limit, stopOnPace: false });
}
