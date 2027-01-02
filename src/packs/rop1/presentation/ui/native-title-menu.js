// @ts-check
/** Isolated native title/main/new/confirmation/ending menu components.
 *
 * Contract: `.analysis/opencode/native-title-main-menu-contract.md`
 * (read-only APK audit; coordinates are original 240x400 logical px).
 * This module adds ONLY new state/input/presentation surface state for
 * the title handoff -> main 5 rows -> new 3 rows -> fresh/continue/
 * new-cycle confirmation -> ending 18-cell grid flow. It never edits
 * app.js, existing helpers/routes, sibling native-menu modules, or
 * storage: preview/select/cancel never mutate a live VM, save,
 * checkpoint, or profile. Game start/load/profile/save cross the host
 * boundary exclusively as callback intents (mapToLoad -1/-2/-4); the
 * host owns loaders, storage validators, and web-save selection.
 *
 * Provenance notes (contract sections):
 * - Main rows use s/RCM seq [3,4,5,6,8] at (120,127+37i); new rows use
 *   seq [0,1,2] at (120,164+37i); static rows draw direction2 frame0,
 *   the selected row direction1 frames 0..12 (contract section 2).
 * - Touch rectangles use strict upper bounds per Approved ROP1-B136 (S08-01);
 *   a touch on another row selects it, a touch on the already selected row
 *   dispatches OK, so the initially selected row activates on its first touch (3, 5).
 * - Native cancel touch (188,368,50,30) is checked before row/cell
 *   rectangles even though the c/RPT1[9] glyph is 20x20 (3).
 * - Main CLR/back has no branch; new CLR/back returns to main with the
 *   retained main selection; NewGame_SetElementFunc(-1) defaults to row
 *   1 when a valid native checkpoint exists, else row 0 (1, 3).
 * - Keyboard up/down wraps selection and resets the shared label
 *   animation counter to 0; the APK keeps it on touch selection, but pack 1
 *   corrects touch to reset it too (Approved ROP1-B243, S07-02) (2).
 * - Fresh confirmation defaults to 아니오 when a checkpoint exists;
 *   only explicit 예 issues the start intent (4).
 * - New-cycle requires exactly ending bit 1; unrelated ending bits
 *   never open the second continue choice (progress-save contract).
 * - Ending grid shows all 18 ids 0..17 in stable order, never leaks a
 *   locked title/outline/details, and only opens unlocked detail (6).
 * - Native OS exit (MC_knlExit) and legacy ranking/network are emitted
 *   as explicit host adapter intents; this module never calls services
 *   or fakes native OS closure (1, 7, 8).
 *
 * Browser-safe pure state machine; DOM work stays inside mount*.
 */

import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { getRtcm } from '../../../../resources/native-menu-text.js';
import { applyLogicalRect, styleLogicalStage, logicalPointForEvent } from './native-overlay-scale.js';
import { createNativeMenuPress } from './native-menu-press.js';
import { isPhoneKeyEvent } from './native-phone-keys.js';

export const LOGICAL_WIDTH = 240;
export const LOGICAL_HEIGHT = 400;

/** Native s/RCM sequences of the five visible main rows. */
export const MAIN_ROW_SEQS = Object.freeze([3, 4, 5, 6, 8]);
/** Native s/RCM sequences of the three new/load rows. */
export const NEW_ROW_SEQS = Object.freeze([0, 1, 2]);

/** Original art labels of the menu sprite sequences (contract section 2
 * table; used for accessible names, never drawn as system text on the
 * native canvas path). */
export const MENU_ART_LABELS = Object.freeze({
  0: '처음부터',
  1: '불러오기',
  2: '엔딩리스트',
  3: '게임시작',
  4: '환경설정',
  5: '도움말',
  6: '순위보기',
  7: '커뮤니티',
  8: '게임종료',
});

/** Stable ending content ids (native records show 0..17, never 18+). */
export const ENDING_IDS = Object.freeze(Array.from({ length: 18 }, (/** @type {any} */ _, /** @type {any} */ id) => id));
/** Ending bit that alone gates the explicit new-cycle choice. */
export const NEW_CYCLE_ENDING_ID = 1;

/** loader6 run meanings carried by start intents (never executed here). */
export const MAP_TO_LOAD_FRESH = -1;
export const MAP_TO_LOAD_CONTINUE = -2;
export const MAP_TO_LOAD_NEW_CYCLE = -4;

// Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db3c includes both upper edges; the port uses strict upper bounds (x < rx + w, y < ry + h), so FRESH_TOUCH_RECTS's shared x=120 edge belongs to option 1.
/** Native touch rectangles as [x, y, w, h] (strict upper bounds per Approved ROP1-B136). */
export const MAIN_TOUCH_RECTS = Object.freeze(
  MAIN_ROW_SEQS.map((/** @type {any} */ _, /** @type {any} */ i) => Object.freeze([0, 99 + 37 * i, 240, 30])),
);
export const NEW_TOUCH_RECTS = Object.freeze(
  NEW_ROW_SEQS.map((/** @type {any} */ _, /** @type {any} */ i) => Object.freeze([0, 136 + 37 * i, 240, 30])),
);
/**
 * Approved ROP1-B213 (S05-T06): the selected row paints the animated label
 * sprite s/RCM direction 1 frames 0..12 at (120, 127+37i) (MenuFrame_Render
 * 0x5218c..0x52198) / (120, 164+37i) (NewGame_Render 0x5a504..0x5a510).
 * Shipped frame 12 reaches main rows y134/171/205/239/281 and new rows
 * y173/210/246, below the fixed 30px bands; the port extends the SELECTED
 * row's band to that last art row (the union with the native row, which is
 * never shrunk) and tests the selected row first. Unselected rows keep the
 * native Menu_ProcessTouchMenuList 0x51c64 rectangles.
 */
export const MAIN_SELECTED_TOUCH_RECTS = Object.freeze([
  Object.freeze([0, 99, 240, 36]),
  Object.freeze([0, 136, 240, 36]),
  Object.freeze([0, 173, 240, 33]),
  Object.freeze([0, 210, 240, 30]),
  Object.freeze([0, 247, 240, 35]),
]);
export const NEW_SELECTED_TOUCH_RECTS = Object.freeze([
  Object.freeze([0, 136, 240, 38]),
  Object.freeze([0, 173, 240, 38]),
  Object.freeze([0, 210, 240, 37]),
]);
/** Row rectangle pairs: selected label union vs native fixed band (B213). */
const MAIN_ROW_TOUCH_SETS = Object.freeze({ selected: MAIN_SELECTED_TOUCH_RECTS, native: MAIN_TOUCH_RECTS });
const NEW_ROW_TOUCH_SETS = Object.freeze({ selected: NEW_SELECTED_TOUCH_RECTS, native: NEW_TOUCH_RECTS });
/** Common cancel hit target, checked before row/cell rectangles. */
export const CANCEL_TOUCH_RECT = Object.freeze([188, 368, 50, 30]);
/** Fresh-confirmation option touch rectangles (option 0 tested first). */
export const FRESH_TOUCH_RECTS = Object.freeze([
  Object.freeze([65, 252, 55, 25]),
  Object.freeze([120, 252, 55, 25]),
]);
/** Continue-confirmation touch geometry (x95, width50, height15). */
export const CONTINUE_TOUCH = Object.freeze({ x: 95, width: 50, height: 15, y0: 233, y1: 252 });

/**
 * Approved ROP1-B218 (S05-T11): NewGameSub_checkTouchPoint 0x597d0 uses
 * MainFrame_checkPointSelectList(95, 233, 50, 15, 19, 2) (single row at
 * 0x59890) but NewGameSub_Render paints the selected p/RMGM[3] 36x6
 * underline at (120, 250+19*sel) (0x59aa8..0x59acc) and at (120, 249)
 * (0x59cdc..0x59cf8), so the selected underline (y249..254 / y250..255 /
 * y269..274) lies below the hit band. The second-cycle label inks x85..152
 * (HF_DrawTextAnchorH2 0x48570). The approved Pack-1 port unions the
 * selected row with its underline, widens the second-cycle row to its label
 * ink, keeps the native 50x15 target for the other row, and tests the
 * selected row first (row 0's underline overlaps row 1's native top).
 * Returns [{ index, rect }] in hit-priority order.
 */
export function continueTouchRects(/** @type {any} */ confirm, /** @type {any} */ packId = 1, /** @type {any} */ policy = null) {
  const active = resolveTitlePolicy(policy);
  if (packId !== 1 || !active.isEnabled('ROP1-B218')) {
    // Native NewGameSub_checkTouchPoint 0x597d0 / 0x59890 rectangles.
    const rows = confirm?.maxSel === 2 ? [0, 1] : [0];
    return Object.freeze(rows.map((/** @type {any} */ index) => Object.freeze({
      index, rect: Object.freeze([CONTINUE_TOUCH.x, index === 0 ? CONTINUE_TOUCH.y0 : CONTINUE_TOUCH.y1,
        CONTINUE_TOUCH.width, CONTINUE_TOUCH.height]),
    })));
  }
  const dual = confirm?.maxSel === 2;
  const sel = confirm?.sel ?? 0;
  active.patchFired({
    id: 'ROP1-B218',
    site: 'titleMenu.continueTouchRects',
    detail: { maxSel: dual ? 2 : 1, sel },
  });
  const first = Object.freeze({
    index: 0,
    rect: Object.freeze([CONTINUE_TOUCH.x, CONTINUE_TOUCH.y0, CONTINUE_TOUCH.width, sel === 0 ? (dual ? 23 : 22) : 15]),
  });
  if (!dual) return Object.freeze([first]);
  const second = Object.freeze({
    index: 1,
    rect: Object.freeze([85, CONTINUE_TOUCH.y1, 68, sel === 1 ? 23 : 15]),
  });
  return sel === 0 ? Object.freeze([first, second]) : Object.freeze([second, first]);
}

/**
 * Native delete-popup touch surface: the whole 240x400 game frame
 * (`NewGameSub_checkTouchPoint` calls `NewGameSub_keyPressDelete`
 * before any coordinate test, so the next delivered game-frame touch
 * anywhere acknowledges). Page margins outside the canvas are not part
 * of this surface.
 */
export const DELETE_NOTICE_SURFACE = Object.freeze([0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT]);

/** Ending grid geometry (contract section 6 + supplementary proof:
 * origins keep the 22x20 pitch, and each cell's hit extent
 * is 12x14 from `KeywordMenu_OnMsgOpen` 0x4cee4..0x4cef4 (strict upper
 * bounds per Approved ROP1-B136 (S08-01)), shared by
 * ending and normal keyword modes. Gaps never select or confirm. */
export const ENDING_GRID = Object.freeze({
  originX: 65,
  originY: 120,
  pitchX: 22,
  pitchY: 20,
  cellW: 12,
  cellH: 14,
  columns: 5,
  count: 18,
});

/** Canonical menu keys (the host maps physical/native codes to these).
 * 'any' is the title-view wildcard: TitleFrame_KeyPressed 0x5e1e8 never
 * compares the key code, so after the counter gate every key advances.
 * pressKey treats 'any' as 'ok' ONLY in view 'title' (changed:false
 * elsewhere), so other views keep their exact mappings. */
const VALID_KEYS = Object.freeze(['up', 'down', 'left', 'right', 'ok', 'back', 'any']);

/**
 * Title input gate: HandsOnFrame_Finalize 0x490a0-0x490ac zeroes the
 * MainFrame counter right after installing the TitleFrame, and
 * TitleFrame_KeyPressed 0x5e1f0-0x5e204 returns with no effect while it
 * is <= 9 (about ten 50ms menu-timer ticks, ~0.5s; touch reaches the
 * same gate via MainFrame_PressAnyPointOK 0x4daf0). The port mirrors
 * this with a wall-clock gate from handoff (controller creation).
 */
export const TITLE_INPUT_GATE_MS = 10 * 50;

function assertKey(/** @type {any} */ key) {
  if (!VALID_KEYS.includes(key)) throw new RangeError(`native-title-menu: unknown key ${String(key)}`);
  return key;
}

// Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db3c includes x=rx+w and y=ry+h; the port uses strict upper bounds (x < rx + w, y < ry + h).
export function pointInRect(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rect) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const [rx, ry, w, h] = rect;
  return x >= rx && x < rx + w && y >= ry && y < ry + h;
}

/** Ending cell origin for a content id (stable id order, 5 columns). */
export function endingCellOrigin(/** @type {any} */ id) {
  if (!Number.isInteger(id) || id < 0 || id >= ENDING_GRID.count) {
    throw new RangeError(`native-title-menu: ending id 0..17 required, got ${String(id)}`);
  }
  return {
    x: ENDING_GRID.originX + ENDING_GRID.pitchX * (id % ENDING_GRID.columns),
    y: ENDING_GRID.originY + ENDING_GRID.pitchY * Math.floor(id / ENDING_GRID.columns),
  };
}

/** Ending cell hit rectangle `[x, y, 12, 14]` (strict upper bounds per Approved ROP1-B136 (S08-01)). */
export function endingCellRect(/** @type {any} */ id) {
  const origin = endingCellOrigin(id);
  return Object.freeze([origin.x, origin.y, ENDING_GRID.cellW, ENDING_GRID.cellH]);
}

/**
 * Approved ROP1-B219 (S05-T12): the selected ending cell also paints the
 * p/RMGM[1] cursor mark, 9x9 centred on the cell origin (EndMenu_Render
 * 0x4c4f4..0x4c528 -> KeywordMenu_drawIcon 0x4c368..0x4c38c, anchor 0x12),
 * i.e. cellX-4..cellX+4 / cellY-4..cellY+4. The port unions the mark with
 * the native 12x14 cell; other cells keep the native rectangle.
 */
export function endingCellHitRect(/** @type {any} */ id, /** @type {any} */ selectedId = null, /** @type {any} */ policy = null) {
  const base = endingCellRect(id);
  if (selectedId !== id) return base;
  if (!resolveTitlePolicy(policy).isEnabled('ROP1-B219')) return base;
  return Object.freeze([base[0] - 4, base[1] - 4, 16, 18]);
}

/**
 * Native table row navigation (`shiftRow` 0x51850, `getMaxLine`
 * 0x5182c, `key_UpDownRow` 0x51910 with `R=ceil(N/C)`). Up:
 * `s>=C ? s-C : min(N-1,s+C*(R-1))`. Down:
 * `s<N-C ? s+C : (s-C*(R-1)<0 ? N-1 : s-C*(R-1))`. Left/right use
 * ordinary one-entry modulo N (`shiftCurSel` 0x51570). For N18/C5:
 * up0..4 is 15,16,17,17,17 and down13..17 is 17,17,0,1,2.
 */
export function shiftTableUp(/** @type {any} */ selected, /** @type {any} */ count, /** @type {any} */ columns) {
  assertTableGeometry(selected, count, columns);
  if (selected >= columns) return selected - columns;
  const rows = Math.ceil(count / columns);
  return Math.min(count - 1, selected + columns * (rows - 1));
}

export function shiftTableDown(/** @type {any} */ selected, /** @type {any} */ count, /** @type {any} */ columns) {
  assertTableGeometry(selected, count, columns);
  if (selected < count - columns) return selected + columns;
  const rows = Math.ceil(count / columns);
  const wrapped = selected - columns * (rows - 1);
  return wrapped < 0 ? count - 1 : wrapped;
}

export function shiftTableHorizontal(/** @type {any} */ selected, /** @type {any} */ count, /** @type {any} */ delta) {
  if (!Number.isInteger(selected) || selected < 0 || selected >= count) {
    throw new RangeError(`native-title-menu: table selection 0..${count - 1} required, got ${String(selected)}`);
  }
  if (!Number.isInteger(count) || count < 1) throw new RangeError('native-title-menu: table count must be >= 1');
  if (delta !== -1 && delta !== 1) throw new RangeError(`native-title-menu: horizontal delta must be -1 or 1, got ${String(delta)}`);
  return (((selected + delta) % count) + count) % count;
}

function assertTableGeometry(/** @type {any} */ selected, /** @type {any} */ count, /** @type {any} */ columns) {
  if (!Number.isInteger(selected) || selected < 0 || selected >= count) {
    throw new RangeError(`native-title-menu: table selection 0..${count - 1} required, got ${String(selected)}`);
  }
  if (!Number.isInteger(count) || count < 1) throw new RangeError('native-title-menu: table count must be >= 1');
  if (!Number.isInteger(columns) || columns < 1) throw new RangeError('native-title-menu: table columns must be >= 1');
}

/** Effective Pack 1 policy for a title-menu surface (explicit policy wins). */
function resolveTitlePolicy(/** @type {any} */ policy) {
  return policy ?? getActivePatchPolicy();
}

/**
 * Approved ROP1-B213 (S05-T06): the patched arm tests the selected row's
 * painted label tail (union band) before the native rows. Strict-original
 * keeps the fixed native 30px row rectangles only.
 */
function selectedRowTouchIndex(/** @type {any} */ ctx) {
  const { x, y, selectedIndex, rectSets, packId, policy } = ctx;
  if (packId !== 1) return rectSets.native.findIndex((/** @type {any} */ rect) => pointInRect(x, y, rect));
  const active = resolveTitlePolicy(policy);
  if (!active.isEnabled('ROP1-B213') || !pointInRect(x, y, rectSets.selected[selectedIndex])) {
    return rectSets.native.findIndex((/** @type {any} */ rect) => pointInRect(x, y, rect));
  }
  const nativeIndex = rectSets.native.findIndex((/** @type {any} */ rect) => pointInRect(x, y, rect));
  if (nativeIndex !== selectedIndex) {
    active.patchFired({
      id: 'ROP1-B213',
      site: 'titleMenu.selectedRowTouchBand',
      detail: { row: selectedIndex, nativeRow: nativeIndex, x, y },
    });
  }
  return selectedIndex;
}

/** Mounted rect for a main/new row (B213 selected union or native band). */
function selectedRowControlRect(/** @type {any} */ ctx) {
  const { selectedRects, nativeRects, index, selectedIndex, packId, policy } = ctx;
  const patched = packId === 1 && index === selectedIndex
    && resolveTitlePolicy(policy).isEnabled('ROP1-B213');
  return patched ? selectedRects[index] : nativeRects[index];
}

/** Approved ROP1-B238 (S15-05): one-option load menu uses the computed label. */
function continueLabelForChoice(/** @type {any} */ index, /** @type {any} */ confirm, /** @type {any} */ packId, /** @type {any} */ policy) {
  if (index !== 0) return '2회차 재도전';
  const active = resolveTitlePolicy(policy);
  if (packId === 1 && !confirm.hasFile && active.isEnabled('ROP1-B238')) {
    active.patchFired({
      id: 'ROP1-B238',
      site: 'titleMenu.continueLabel',
      detail: { maxSel: confirm.maxSel },
    });
    return 'OK';
  }
  return '이어하기';
}

/**
 * Approved ROP1-B260 (S07-01): the patched frame keeps the entered layout;
 * strict-original collapses to the native one-option layout for that frame.
 */
function retainedCancelConfirm(/** @type {any} */ entered, /** @type {any} */ packId, /** @type {any} */ policy) {
  const active = resolveTitlePolicy(policy);
  if (packId === 1 && active.isEnabled('ROP1-B260')) {
    if (entered.confirm.maxSel !== 1) {
      active.patchFired({
        id: 'ROP1-B260',
        site: 'titleMenu.beginConfirmRender.cancelLayout',
        detail: { maxSel: entered.confirm.maxSel },
      });
    }
    return entered.confirm;
  }
  return Object.freeze({ ...entered.confirm, maxSel: 1 });
}

/** Approved ROP1-B243 (S07-02): patched touch row changes restart the label counter. */
function resetTouchRowAnim(/** @type {any} */ draft, /** @type {any} */ packId, /** @type {any} */ policy, /** @type {any} */ view, /** @type {any} */ row) {
  if (packId !== 1) return;
  const active = resolveTitlePolicy(policy);
  if (!active.isEnabled('ROP1-B243')) return;
  draft.anim = 0;
  active.patchFired({
    id: 'ROP1-B243',
    site: 'titleMenu.touchRowAnim',
    detail: { view, row },
  });
}

/** Projected paint state for a consumed touch row change (B243). */
function touchRowPaintState(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ row, /** @type {any} */ packId, /** @type {any} */ policy) {
  const next = { ...state, [key]: row };
  const active = resolveTitlePolicy(policy);
  if (packId === 1 && active.isEnabled('ROP1-B243')) {
    next.anim = 0;
    active.patchFired({
      id: 'ROP1-B243',
      site: 'titleMenu.paintState.projectedRow',
      detail: { view: key, row },
    });
  }
  return next;
}

/** Reserved blank ending bits (18/19) exist only in strict-original (B62). */
function reservedEndingUnlocked(/** @type {any} */ endings, /** @type {any} */ id) {
  try {
    return endings.isUnlocked(id) === true;
  } catch {
    return false;
  }
}

/**
 * Normalize + validate host checkpoint-preview metadata. Returns a frozen
 * `{ mapTitle, playtime, route }` or null when no valid checkpoint
 * exists. The host decides which of several web saves this preview
 * describes; malformed previews throw instead of entering the VM.
 */
export function normalizeCheckpointPreview(/** @type {any} */ input) {
  if (input === null || input === undefined) return null;
  if (typeof input !== 'object') throw new TypeError('native-title-menu: checkpoint preview must be an object or null');
  const { mapTitle, playtime, route } = input;
  if (typeof mapTitle !== 'string' || mapTitle.length === 0) {
    throw new TypeError('native-title-menu: checkpoint preview mapTitle must be a non-empty string');
  }
  // Native NewGameSub_Render 0x59b48-0x59b88 draws the `_chTime` buffer
  // (0x8f96c), which NewGameMenu_extern_init 0x5a57c-0x5a5a8 only
  // zero-fills and nothing ever writes: the original renders no playtime
  // text, so an empty playtime is the native-faithful value.
  if (typeof playtime !== 'string') {
    throw new TypeError('native-title-menu: checkpoint preview playtime must be a string');
  }
  if (route !== 0 && route !== 1) throw new RangeError('native-title-menu: checkpoint preview route must be 0 or 1');
  return Object.freeze({ mapTitle, playtime, route });
}

/**
 * Normalize the ending-unlock predicate input. Accepts a function
 * `(id) => boolean`, a profile-like `{ endings: [b0,b1,b2] }` using
 * native LSB-first packing, or an iterable of unlocked ids. Returns a
 * frozen `{ isUnlocked }` handle. Ids outside 0..17 throw on query.
 */
export function normalizeEndingSource(/** @type {any} */ source) {
  if (typeof source === 'function') {
    const fn = source;
    return Object.freeze({
      isUnlocked(/** @type {any} */ id) {
        assertEndingId(id, 24);
        return fn(id) === true;
      },
    });
  }
  if (source !== null && typeof source === 'object' && Array.isArray(source.endings)) {
    const bytes = source.endings;
    if (bytes.length !== 3) throw new TypeError('native-title-menu: profile endings must be 3 bytes');
    return Object.freeze({
      isUnlocked(/** @type {any} */ id) {
        assertEndingId(id, 24);
        const byte = bytes[id >> 3];
        if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
          throw new TypeError('native-title-menu: profile ending byte out of range');
        }
        return ((byte >>> (id & 7)) & 1) === 1;
      },
    });
  }
  if (source !== null && typeof source === 'object' && typeof source[Symbol.iterator] === 'function') {
    const unlocked = new Set();
    for (const id of source) {
      assertEndingId(id);
      unlocked.add(id);
    }
    return Object.freeze({ isUnlocked: (/** @type {any} */ id) => { assertEndingId(id, 24); return unlocked.has(id); } });
  }
  throw new TypeError('native-title-menu: ending source must be a predicate, profile-like, or id iterable');
}

function assertEndingId(/** @type {any} */ id, /** @type {any} */ count = ENDING_IDS.length) {
  if (!Number.isInteger(id) || id < 0 || id >= count) {
    throw new RangeError(`native-title-menu: ending id 0..${count - 1} required, got ${String(id)}`);
  }
}

/**
 * Create the isolated menu controller. Options:
 * - `hasCheckpoint`: host-validated checkpoint presence (native
 *   _isFileExist equivalent). The host owns web-save selection.
 * - `canNewCycle` is NOT an input: permission always derives from
 *   exactly ending bit 1 of the same immutable ending source
 *   (native `getSwitchEnd(1)`). Passing the option throws instead of
 *   bypassing (true without the bit) or relocking (false with it).
 * - `checkpointPreview`: normalized preview metadata or null.
 * - `endings`: ending-unlock source (predicate/profile-like/iterable).
 *
 * The controller is pure: dispatch() never touches storage, VM, or
 * profile objects. Every result is `{ next, intent, changed }` where
 * `next` is the frozen new state snapshot and `intent` is a frozen
 * host callback request or null.
 */
export function createNativeTitleMenu(/** @type {any} */ options = {}) {
  const ctx = createTitleMenuContext(options);
  return {
    get state() { return ctx.current; },
    get isConfirmRenderActive() { return ctx.confirmRenderInputs !== null; },
    get newCancelPending() { return titleNewCancelPending(ctx); },
    get paintState() { return paintTitleState(ctx); },
    get owner() { return ctx.owner; },
    get policy() { return ctx.policy; },
    get checkpointPreview() { return ctx.checkpointPreview; },
    get endings() { return ctx.endings; },
    get lastPaintedPlan() { return ctx.lastPaintedPlan; },
    consumeTitleBgmRequest: () => consumeTitleBgmRequest(ctx),
    pressKey: (/** @type {any} */ key) => pressTitleKey(ctx, key),
    touch: (/** @type {any} */ x, /** @type {any} */ y) => touchTitleMenu(ctx, x, y),
    beginConfirmRender: () => beginTitleConfirmRender(ctx),
    endConfirmRender: () => endTitleConfirmRender(ctx),
    commitPaint: (/** @type {any} */ plan) => commitTitlePaint(ctx, plan),
    consumePaintIntent: () => consumeTitlePaintIntent(ctx),
    isCurrentPlan: (/** @type {any} */ plan) => isCurrentTitlePlan(ctx, plan),
    paintIdentity: () => titlePaintIdentity(ctx),
    invalidate: () => invalidateTitleMenu(ctx),
    showDeleteNotice: (/** @type {any} */ text, /** @type {any} */ noticeOptions) => showTitleDeleteNotice(ctx, text, noticeOptions),
    armDeleteNotice: () => armTitleDeleteNotice(ctx),
    skipTitleGate: () => skipTitleGate(ctx),
    completeTitleDismiss: () => completeTitleDismiss(ctx),
    /**
     * Gate probe for the host/test drivers. Pack 1 latches open the
     * first time this read observes a Process counter above 9
     * (Approved ROP1-B21 / S07-02); a later wrap to 0..9 stays open.
     * Legacy callers without a counter use the elapsed-time gate.
     * skipTitleGate bypasses the gate. Input still flows only through
     * pressKey and touch.
     */
    isTitleInputOpen: () => titleInputOpen(ctx),
  };
}

/** Validated core options for the title-menu controller context. */
function createTitleMenuCore(/** @type {any} */ options) {
  const hasCheckpoint = options.hasCheckpoint === true;
  const effectivePolicy = options.patchPolicy ?? options.policy ?? getActivePatchPolicy();
  // Approved touch corrections for this surface are Pack 1 only (owner
  // decision 2026-10-28 / 2026-11-12); the component's default surface is
  // Pack 1, packs 2-6 pass their own id and keep the native rectangles.
  const packId = options.packId === undefined ? 1 : options.packId;
  if (packId !== null && !Number.isInteger(packId)) throw new TypeError('native-title-menu: packId must be an integer or null');
  const endings = normalizeEndingSource(options.endings ?? []);
  if (options.canNewCycle !== undefined) {
    throw new TypeError('native-title-menu: canNewCycle override removed; the gate always derives from ending bit 1');
  }
  const canNewCycle = endings.isUnlocked(NEW_CYCLE_ENDING_ID) === true;
  const checkpointPreview = hasCheckpoint
    ? normalizeCheckpointPreview(options.checkpointPreview ?? null)
    : null;
  if (hasCheckpoint && checkpointPreview === null) {
    throw new TypeError('native-title-menu: hasCheckpoint requires checkpointPreview metadata');
  }
  return { hasCheckpoint, effectivePolicy, packId, endings, canNewCycle, checkpointPreview };
}

/** Mutable controller context shared by the module-level dispatch helpers. */
function createTitleMenuContext(/** @type {any} */ options) {
  const { hasCheckpoint, effectivePolicy, packId, endings, canNewCycle, checkpointPreview } =
    createTitleMenuCore(options);
  // Pack1 reads the actual MainFrame Process counter, not elapsed time or
  // the independently advancing title sprite. Legacy standalone/other-pack
  // callers retain their elapsed-time gate when no counter reader is supplied.
  const getProcessFrame = typeof options.getProcessFrame === 'function' ? options.getProcessFrame : null;
  const createdAt = typeof options.createdAt === 'number' && Number.isFinite(options.createdAt)
    ? options.createdAt
    : performance.now();
  const nowFn = typeof options.now === 'function' ? options.now : () => performance.now();
  const ctx = /** @type {any} */ ({
    canNewCycle,
    checkpointPreview,
    createdAt,
    deferConfirmTouch: options.deferConfirmTouch === true,
    deferEndingMenuTouch: options.deferEndingMenuTouch === true,
    deferMainMenuTouch: options.deferMainMenuTouch === true,
    deferNewMenuTouch: options.deferNewMenuTouch === true,
    deferTitleDismiss: options.deferTitleDismiss === true,
    endings,
    getProcessFrame,
    hasCheckpoint,
    nowFn,
    owner: Object.freeze({ kind: 'native-title-menu-owner' }),
    packId,
    policy: effectivePolicy,
    // Loader-5 synthetic entries (backToTitle({ mainMenu: true })) bypass
    // the gate: native installs MenuFrame directly via LoadFrame_Finalize
    // 0x4d674-0x4d688, never through the gated TitleFrame_KeyPressed.
    titleGateOpen: false,
    titleBgmRequested: false,
    revision: 0,
    generation: 0,
    // A key-created notice arms after its initiating task. A Render-created
    // notice arms after present; queued inputs then see the active popup.
    // Arming must not invalidate the frame that created the popup.
    noticeArmed: false,
    noticeArmPending: false,
    // MainFrame_setTouchPoint latches the full point until NewGameSub_Render.
    pendingConfirmTouch: null,
    confirmRenderInputs: null,
    noticeConfirmation: null,
    pendingNewTouch: null,
    pendingMainTouch: null,
    pendingEndingTouch: null,
    paintIntent: null,
    // Approved ROP1-B289 (S08-03): the last actually painted main/new plan.
    // The Options/Help/ranking pages freeze the retained frame, so the host
    // correction reads this plan's own backdrop alpha (never the post-commit
    // stored counter, which MenuFrame_Render 0x52170 already advanced past
    // the dim draw at 11/13).
    lastPaintedPlan: null,
    current: null,
  });
  ctx.current = freezeTitleInitialState(ctx);
  return ctx;
}

function freezeTitleInitialState(/** @type {any} */ ctx) {
  return Object.freeze({
    owner: ctx.owner,
    packId: ctx.packId,
    view: 'title',
    mainSelected: 0,
    anim: 0,
    newSelected: ctx.hasCheckpoint ? 1 : 0,
    confirm: null,
    endingSelected: 0,
    endingDetail: null,
    hasCheckpoint: ctx.hasCheckpoint,
    canNewCycle: ctx.canNewCycle,
    revision: ctx.revision,
    generation: ctx.generation,
  });
}

function titleInputOpen(/** @type {any} */ ctx) {
  if (ctx.titleGateOpen) return true;
  if (!ctx.getProcessFrame) return ctx.nowFn() - ctx.createdAt >= TITLE_INPUT_GATE_MS;
  const frame = ctx.getProcessFrame();
  // Approved ROP1-B21 (S07-02): the APK recloses title input when gameFrame wraps past 1000 to 0..9; the port latches titleGateOpen once frame > 9.
  if (Number.isInteger(frame) && frame > 9) {
    ctx.titleGateOpen = true;
    return true;
  }
  return false;
}

function bumpTitleRevision(/** @type {any} */ ctx) {
  ctx.revision += 1;
  ctx.generation += 1;
}

function titleNoChange(/** @type {any} */ ctx) {
  return { next: ctx.current, intent: null, changed: false };
}

function snapshotTitleState(/** @type {any} */ ctx, /** @type {any} */ draft) {
  const next = Object.freeze({
    owner: ctx.owner,
    packId: ctx.packId,
    view: draft.view,
    mainSelected: draft.mainSelected,
    anim: draft.anim,
    newSelected: draft.newSelected,
    confirm: draft.confirm === null ? null : Object.freeze({ ...draft.confirm }),
    endingSelected: draft.endingSelected,
    endingDetail: draft.endingDetail === null ? null : Object.freeze({ ...draft.endingDetail }),
    hasCheckpoint: draft.hasCheckpoint,
    canNewCycle: draft.canNewCycle,
    revision: draft.revision,
    generation: draft.generation,
  });
  ctx.current = next;
  return next;
}

function editTitleState(/** @type {any} */ ctx, /** @type {any} */ mutate) {
  const entered = ctx.current;
  const draft = {
    view: entered.view,
    mainSelected: entered.mainSelected,
    anim: entered.anim,
    newSelected: entered.newSelected,
    confirm: entered.confirm,
    endingSelected: entered.endingSelected,
    endingDetail: entered.endingDetail,
    hasCheckpoint: entered.hasCheckpoint,
    canNewCycle: entered.canNewCycle,
    revision: ctx.revision,
    generation: ctx.generation,
  };
  mutate(draft);
  // A key that opens the popup retains MainFrame's point. PointXY on
  // NewGame (or any other owner) clears it instead (0x595c0/0x59f6c).
  if (draft.view !== 'confirm' && draft.view !== 'delete-notice') ctx.pendingConfirmTouch = null;
  if (draft.view !== 'new') ctx.pendingNewTouch = null;
  if (draft.view !== 'main') ctx.pendingMainTouch = null;
  // Opening detail installs AnyPointOK without clearing the grid's point.
  // Returning to the grid installs PointXY and clears it instead.
  if ((draft.view !== 'endings' && draft.view !== 'ending-detail')
    || (entered.view === 'ending-detail' && draft.view !== 'ending-detail')) {
    ctx.pendingEndingTouch = null;
  }
  draft.revision = ctx.revision;
  draft.generation = ctx.generation;
  return snapshotTitleState(ctx, draft);
}

/** Fresh confirmation always offers exactly two options. */
function openFreshTitleConfirm(/** @type {any} */ ctx) {
  // NewGameSub_SetElementFunc: initial 아니오(1) only when a
  // checkpoint exists AND this is fresh confirmation, else 예(0).
  const sel = ctx.hasCheckpoint ? 1 : 0;
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'confirm';
    draft.confirm = { kind: 'fresh', maxSel: 1, sel, hasFile: ctx.hasCheckpoint };
  });
  return { next, intent: null, changed: true };
}

function openContinueTitleConfirm(/** @type {any} */ ctx) {
  const maxSel = ctx.canNewCycle ? 2 : 1;
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'confirm';
    draft.confirm = { kind: 'continue', maxSel, sel: 0, hasFile: ctx.hasCheckpoint };
  });
  return { next, intent: null, changed: true };
}

/**
 * Enter the title-owned deletion-acknowledgement notice
 * (`setPopupMsg(1,14,80)` stores linked RTCM14; `NewGameSub_Render`
 * draws the retained fresh confirmation, then the small popup last).
 * The notice starts UNARMED so the confirming input already in flight
 * can never acknowledge it; the host arms it via `armDeleteNotice()`
 * after the notice is mounted, painted, and focused. The next armed
 * key of any kind or game-frame touch acknowledges (native
 * `NewGameSub_keyPressDelete` semantics); there is no cancel path.
 */
function showTitleDeleteNotice(/** @type {any} */ ctx, /** @type {any} */ text, /** @type {any} */ { deferArmUntilPaint = false } = {}) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new TypeError('native-title-menu: delete notice text must be a non-empty string');
  }
  ctx.noticeArmed = false;
  ctx.noticeArmPending = deferArmUntilPaint;
  ctx.noticeConfirmation = ctx.current.view === 'confirm' ? ctx.current.confirm
    : { kind: 'fresh', maxSel: 1, sel: 0, hasFile: true };
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'delete-notice';
    draft.confirm = { kind: 'delete-notice', text };
  });
  return { next, intent: null, changed: true };
}

/** Arm the mounted deletion notice for explicit acknowledgement. */
function armTitleDeleteNotice(/** @type {any} */ ctx) {
  ctx.noticeArmed = true;
  ctx.noticeArmPending = false;
  return ctx.current;
}

/**
 * Bypass the title input gate for a synthetic loader-5 entry.
 * LoadFrame_Finalize 0x4d674-0x4d688 installs MenuFrame_SetElementFunc
 * directly (never through TitleFrame_KeyPressed 0x5e1e8), so the
 * host's backToTitle({ mainMenu: true }) synthetic dismissal is not
 * player input and must not be gated. No state change and no revision
 * bump: in-flight paints stay valid, the counter stays frozen.
 */
function skipTitleGate(/** @type {any} */ ctx) {
  ctx.titleGateOpen = true;
  return ctx.current;
}

function backToTitleNew(/** @type {any} */ ctx, /** @type {any} */ row) {
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'new';
    draft.confirm = null;
    draft.newSelected = row;
  });
  return { next, intent: null, changed: true };
}

function pressTitleMainOk(/** @type {any} */ ctx) {
  // ElementPointXY clears the stored point when the selected owner opens.
  ctx.pendingMainTouch = null;
  const row = ctx.current.mainSelected;
  if (row === 0) {
    bumpTitleRevision(ctx);
    const next = editTitleState(ctx, (/** @type {any} */ draft) => {
      draft.view = 'new';
      draft.confirm = null;
      draft.newSelected = ctx.hasCheckpoint ? 1 : 0;
    });
    return { next, intent: null, changed: true };
  }
  if (row === 1) return { next: ctx.current, intent: Object.freeze({ type: 'open-options' }), changed: false };
  if (row === 2) return { next: ctx.current, intent: Object.freeze({ type: 'open-help' }), changed: false };
  if (row === 3) return { next: ctx.current, intent: Object.freeze({ type: 'open-ranking' }), changed: false };
  return { next: ctx.current, intent: Object.freeze({ type: 'exit-request' }), changed: false };
}

function pressTitleNewOk(/** @type {any} */ ctx) {
  const row = ctx.current.newSelected;
  if (row === 0) return openFreshTitleConfirm(ctx);
  if (row === 1) return openContinueTitleConfirm(ctx);
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'endings';
    draft.endingDetail = null;
    draft.endingSelected = 0;
  });
  return { next, intent: null, changed: true };
}

function pressTitleConfirmOk(/** @type {any} */ ctx) {
  const confirm = ctx.current.confirm;
  if (confirm.kind === 'fresh') {
    if (confirm.sel === 0) {
      const intent = Object.freeze({
        type: 'start-fresh',
        mapToLoad: MAP_TO_LOAD_FRESH,
        replacesCheckpoint: confirm.hasFile,
        deleteNotice: confirm.hasFile ? getRtcm(14) : null,
      });
      return { next: ctx.current, intent, changed: false };
    }
    return backToTitleNew(ctx, 0);
  }
  if (confirm.maxSel === 1) {
    const intent = Object.freeze({ type: 'start-continue', mapToLoad: MAP_TO_LOAD_CONTINUE });
    return { next: ctx.current, intent, changed: false };
  }
  if (confirm.sel === 0) {
    const intent = Object.freeze({ type: 'start-continue', mapToLoad: MAP_TO_LOAD_CONTINUE });
    return { next: ctx.current, intent, changed: false };
  }
  const intent = Object.freeze({ type: 'start-newcycle', mapToLoad: MAP_TO_LOAD_NEW_CYCLE });
  return { next: ctx.current, intent, changed: false };
}

function pressTitleConfirmBack(/** @type {any} */ ctx) {
  return backToTitleNew(ctx, ctx.current.confirm.kind === 'fresh' ? 0 : 1);
}

/** Deletion-notice acknowledgement: exactly one intent per armed input. */
function pressTitleDeleteNoticeOk(/** @type {any} */ ctx) {
  if (!ctx.noticeArmed) return titleNoChange(ctx);
  const intent = Object.freeze({ type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH });
  return { next: ctx.current, intent, changed: false };
}

function pressTitleEndingOk(/** @type {any} */ ctx) {
  const id = ctx.current.endingSelected;
  const unlocked = id >= ENDING_IDS.length
    ? reservedEndingUnlocked(ctx.endings, id)
    : ctx.endings.isUnlocked(id) === true;
  if (!unlocked) return titleNoChange(ctx);
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'ending-detail';
    draft.endingDetail = { id };
  });
  return { next, intent: Object.freeze({ type: 'open-ending-detail', id }), changed: true };
}

function moveTitleEnding(/** @type {any} */ ctx, /** @type {any} */ key) {
  // Exact native table navigation (shiftRow/getMaxLine/key_UpDownRow
  // with R=ceil(18/5)): vertical partial-row wrap, horizontal modulo.
  const count = ENDING_IDS.length;
  const columns = ENDING_GRID.columns;
  const selected = ctx.current.endingSelected;
  let next;
  // Touch can select blank18/19. shiftRow still uses N18/C5, while
  // shiftCurSel reduces (selection+N-1) or (selection+1) modulo18.
  if (selected >= count) {
    if (key === 'up') next = selected - columns;
    else if (key === 'down') next = selected - columns * (Math.ceil(count / columns) - 1);
    else next = (selected + (key === 'left' ? count - 1 : 1)) % count;
  } else if (key === 'up') {
    next = shiftTableUp(selected, count, columns);
  } else if (key === 'down') {
    next = shiftTableDown(selected, count, columns);
  } else {
    next = shiftTableHorizontal(selected, count, key === 'left' ? -1 : 1);
  }
  if (next === selected) return titleNoChange(ctx);
  bumpTitleRevision(ctx);
  return { next: editTitleState(ctx, (/** @type {any} */ draft) => { draft.endingSelected = next; }), intent: null, changed: true };
}

// Loader4 installs MenuFrame in its next Process; the host can retain
// TitleFrame's picture/controls while that null-input owner is pending.
function completeTitleDismiss(/** @type {any} */ ctx) {
  if (ctx.current.view !== 'title') return titleNoChange(ctx);
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.view = 'main'; draft.mainSelected = 0; draft.anim = 0; });
  return { next, intent: null, changed: true };
}

function dismissTitle(/** @type {any} */ ctx) {
  const result = ctx.deferTitleDismiss === true
    ? { next: ctx.current, changed: false }
    : completeTitleDismiss(ctx);
  return { ...result, intent: Object.freeze({ type: 'title-dismissed' }) };
}

/** Main/new/confirm/delete-notice key dispatch for pressTitleKey. */
function pressTitleBranchKey(/** @type {any} */ ctx, /** @type {any} */ action, /** @type {any} */ view) {
  if (view === 'main') return pressTitleMainViewKey(ctx, action);
  if (view === 'new') return pressTitleNewViewKey(ctx, action);
  if (view === 'confirm') return pressTitleConfirmViewKey(ctx, action);
  if (view === 'delete-notice') {
    // Native delete-popup acknowledgement (`NewGameSub_keyPressDelete`
    // runs before key inspection): the NEXT delivered key of any kind —
    // ok, back, arrows — acknowledges and schedules loader6. Only the
    // armed notice answers; the confirming input already in flight
    // never does.
    return pressTitleDeleteNoticeOk(ctx);
  }
  return null;
}

/** Endings-grid key dispatch for pressTitleKey. */
function pressTitleEndingsKey(/** @type {any} */ ctx, /** @type {any} */ action) {
  if (action === 'up' || action === 'down' || action === 'left' || action === 'right') return moveTitleEnding(ctx, action);
  if (action === 'ok') return pressTitleEndingOk(ctx);
  if (action === 'back') return backToTitleNew(ctx, 2);
  return titleNoChange(ctx);
}

/** Ending-detail key dispatch for pressTitleKey. */
function pressTitleEndingDetailKey(/** @type {any} */ ctx, /** @type {any} */ action) {
  if (action === 'ok' || action === 'back') {
    bumpTitleRevision(ctx);
    const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.view = 'endings'; draft.endingDetail = null; });
    return { next, intent: null, changed: true };
  }
  return titleNoChange(ctx);
}

function pressTitleKey(/** @type {any} */ ctx, /** @type {any} */ key) {
  const action = (typeof key === 'string' || typeof key === 'number') && Object.hasOwn(KEY_TO_ACTION, key) ? /** @type {any} */ (KEY_TO_ACTION)[key] : key;
  assertKey(action);
  if (ctx.confirmRenderInputs) {
    ctx.confirmRenderInputs.push({ key: action });
    return titleNoChange(ctx);
  }
  const view = ctx.current.view;
  if (view === 'delete-notice' && ctx.deferConfirmTouch === true) return pressTitleDeleteNoticeOk(ctx);
  if (action === 'any' || view === 'title') return pressTitleTitleKey(ctx, action, view);
  const branch = pressTitleBranchKey(ctx, action, view);
  if (branch) return branch;
  if (view === 'endings') return pressTitleEndingsKey(ctx, action);
  if (view === 'ending-detail') return pressTitleEndingDetailKey(ctx, action);
  return titleNoChange(ctx);
}

function pressTitleTitleKey(/** @type {any} */ ctx, /** @type {any} */ action, /** @type {any} */ view) {
  // TitleFrame_KeyPressed 0x5e1e8 ignores the key value and advances
  // on any key after the counter gate (0x5e1f0-0x5e204, 0x5e208-0x5e230);
  // every other view keeps its exact mapping (changed:false).
  if (action === 'any' && view !== 'title') return titleNoChange(ctx);
  // Gated dismissal (TitleFrame_KeyPressed 0x5e1f0-0x5e204 returns
  // while the handoff-zeroed counter is <= 9): early keys/taps are
  // inert, never queued or coalesced.
  if (!titleInputOpen(ctx)) return titleNoChange(ctx);
  return dismissTitle(ctx);
}

function pressTitleMainViewKey(/** @type {any} */ ctx, /** @type {any} */ action) {
  if (action === 'up' || action === 'down') {
    const delta = action === 'up' ? -1 : 1;
    bumpTitleRevision(ctx);
    const next = editTitleState(ctx, (/** @type {any} */ draft) => {
      draft.mainSelected = (((draft.mainSelected + delta) % 5) + 5) % 5;
      draft.anim = 0;
    });
    return { next, intent: null, changed: true };
  }
  if (action === 'ok') return pressTitleMainOk(ctx);
  // Main CLR/back has no native branch; left/right ignored.
  return titleNoChange(ctx);
}

function pressTitleNewViewKey(/** @type {any} */ ctx, /** @type {any} */ action) {
  if (action === 'up' || action === 'down') {
    const delta = action === 'up' ? -1 : 1;
    bumpTitleRevision(ctx);
    const next = editTitleState(ctx, (/** @type {any} */ draft) => {
      draft.newSelected = (((draft.newSelected + delta) % 3) + 3) % 3;
      draft.anim = 0;
    });
    return { next, intent: null, changed: true };
  }
  if (action === 'ok') return pressTitleNewOk(ctx);
  if (action === 'back') {
    bumpTitleRevision(ctx);
    const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.view = 'main'; draft.confirm = null; });
    return { next, intent: null, changed: true };
  }
  return titleNoChange(ctx);
}

function toggleTitleConfirmSel(/** @type {any} */ ctx) {
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.confirm = { ...draft.confirm, sel: draft.confirm.sel === 0 ? 1 : 0 };
  });
  return { next, intent: null, changed: true };
}

function pressTitleConfirmViewKey(/** @type {any} */ ctx, /** @type {any} */ action) {
  const confirm = ctx.current.confirm;
  if (confirm.kind === 'fresh') {
    if (action === 'left' || action === 'right') return toggleTitleConfirmSel(ctx);
    if (action === 'ok') return pressTitleConfirmOk(ctx);
    if (action === 'back') return pressTitleConfirmBack(ctx);
    return titleNoChange(ctx);
  }
  if (confirm.maxSel === 2 && (action === 'up' || action === 'down')) return toggleTitleConfirmSel(ctx);
  if (action === 'ok') return pressTitleConfirmOk(ctx);
  if (action === 'back') return pressTitleConfirmBack(ctx);
  return titleNoChange(ctx);
}

function selectOrConfirm(/** @type {any} */ isSelected, /** @type {any} */ select, /** @type {any} */ confirm) {
  return isSelected ? confirm() : select();
}

function selectTitleConfirmOption(/** @type {any} */ ctx, /** @type {any} */ index) {
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.confirm = { ...draft.confirm, sel: index }; });
  return { next, intent: null, changed: true };
}

// Approved ROP1-B136 (S08-01): strict upper bounds on MenuFrame/NewGame row zones.
// Approved ROP1-B213 (S05-T06): the selected row's painted label tail is
// tested first with the union band; the other rows stay native.
function titleNewTouchRow(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  return selectedRowTouchIndex({
    x, y, selectedIndex: ctx.current.newSelected, rectSets: NEW_ROW_TOUCH_SETS, packId: ctx.packId, policy: ctx.policy,
  });
}

function titleMainTouchRow(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  return selectedRowTouchIndex({
    x, y, selectedIndex: ctx.current.mainSelected, rectSets: MAIN_ROW_TOUCH_SETS, packId: ctx.packId, policy: ctx.policy,
  });
}

function applyTitleMainTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  const row = titleMainTouchRow(ctx, x, y);
  if (row < 0) return titleNoChange(ctx);
  if (ctx.current.mainSelected === row) return pressTitleMainOk(ctx);
  bumpTitleRevision(ctx);
  // Approved ROP1-B243 (S07-02): the APK's touch row change keeps _mainSprite+0xc (Menu_ProcessTouchMenuList 0x51cf8), so the new row starts mid-cycle; pack 1 restarts it to 0 like the key path.
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.mainSelected = row;
    resetTouchRowAnim(draft, ctx.packId, ctx.policy, 'main', row);
  });
  return { next, intent: null, changed: true };
}

function applyTitleNewTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  if (pointInRect(x, y, CANCEL_TOUCH_RECT)) {
    bumpTitleRevision(ctx);
    const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.view = 'main'; draft.confirm = null; });
    return { next, intent: null, changed: true };
  }
  const row = titleNewTouchRow(ctx, x, y);
  if (row < 0) return titleNoChange(ctx);
  if (ctx.current.newSelected === row) return pressTitleNewOk(ctx);
  bumpTitleRevision(ctx);
  // Approved ROP1-B243 (S07-02): the APK's touch row change keeps _mainSprite+0xc (Menu_ProcessTouchMenuList 0x51cf8), so the new row starts mid-cycle; pack 1 restarts it to 0 like the key path.
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.newSelected = row;
    resetTouchRowAnim(draft, ctx.packId, ctx.policy, 'new', row);
  });
  return { next, intent: null, changed: true };
}

function applyTitleEndingTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  if (pointInRect(x, y, CANCEL_TOUCH_RECT)) return pressTitleKey(ctx, 'back');
  const id = endingIdAtPoint(x, y, ctx.current.endingSelected, ctx.packId, ctx.policy);
  if (id === null) return titleNoChange(ctx);
  if (ctx.current.endingSelected === id) return pressTitleKey(ctx, 'ok');
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.endingSelected = id; });
  return { next, intent: null, changed: true };
}

function applyTitleConfirmTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  if (ctx.current.view === 'delete-notice') return pressTitleDeleteNoticeOk(ctx);
  // Approved ROP1-B136 (S08-01): strict upper bounds on cancel and fresh/continue confirmation zones.
  if (pointInRect(x, y, CANCEL_TOUCH_RECT)) return pressTitleConfirmBack(ctx);
  const confirm = ctx.current.confirm;
  const rects = confirm.kind === 'fresh'
    ? FRESH_TOUCH_RECTS.map((/** @type {any} */ rect, /** @type {any} */ index) => ({ index, rect }))
    : continueTouchRects(confirm, ctx.packId, ctx.policy);
  const hit = rects.find((/** @type {any} */ entry) => pointInRect(x, y, entry.rect));
  if (!hit) return titleNoChange(ctx);
  if (confirm.sel === hit.index || (confirm.kind === 'continue' && confirm.maxSel === 1)) return pressTitleConfirmOk(ctx);
  return selectTitleConfirmOption(ctx, hit.index);
}

/** NewGameSub_Render 0x599cc/0x59c58 consumes XY before drawing options.
 * Keep its entered confirmation picture even when that point swaps owners.
 * The host presents this frame before executing any returned loader intent. */
function beginTitleConfirmRender(/** @type {any} */ ctx) {
  if (ctx.deferConfirmTouch !== true || !ctx.pendingConfirmTouch || ctx.pendingConfirmTouch.x < 0
    || (ctx.current.view !== 'confirm' && ctx.current.view !== 'delete-notice')) return null;
  const entered = ctx.current;
  const point = ctx.pendingConfirmTouch;
  ctx.pendingConfirmTouch = null;
  ctx.confirmRenderInputs = [];
  const result = applyTitleConfirmTouch(ctx, point.x, point.y);
  let state = ctx.current;
  if (entered.view === 'delete-notice' && result.intent) {
    // 0x59750..0x59768 closes the popup before the same Render's option draw.
    state = Object.freeze({ ...ctx.current, view: 'confirm', confirm: ctx.noticeConfirmation, afterDeleteNotice: true });
  } else if (ctx.current.view !== entered.view) {
    // Approved ROP1-B260 (S07-01): NewGame_SetElementFunc 0x59f28..0x59f30 stores _iMaxSel=1
    // during the cancel and the still-running NewGameSub_Render re-reads it at 0x59c60, so the
    // APK's retiring cancel frame collapses to the one-option layout 0x59c94..0x59cf8; the
    // pack-1 port keeps the entered confirmation layout for that frame and the submenu follows.
    const retiredConfirm = retainedCancelConfirm(entered, ctx.packId, ctx.policy);
    state = Object.freeze({ ...entered, ...titlePaintIdentity(ctx), generation: ctx.generation, confirm: retiredConfirm });
  }
  return { state, intent: result.intent };
}

function endTitleConfirmRender(/** @type {any} */ ctx) {
  const inputs = ctx.confirmRenderInputs ?? [];
  ctx.confirmRenderInputs = null;
  return inputs;
}

function assertTitleTouch(/** @type {any} */ x, /** @type {any} */ y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError('native-title-menu: touch coordinates must be finite');
  }
}

function deferTitleTouch(/** @type {any} */ ctx, /** @type {any} */ key, /** @type {any} */ x, /** @type {any} */ y) {
  // MainFrame_setTouchPoint 0x4df1c..0x4df34 keeps a stored point only while X>0.
  // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
  if (ctx[key]?.x >= 0) return titleNoChange(ctx);
  ctx[key] = { x, y };
  bumpTitleRevision(ctx);
  return { next: editTitleState(ctx, () => {}), intent: null, changed: false };
}

function captureTitleDeferredTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  const view = ctx.current.view;
  if ((view === 'confirm' || view === 'delete-notice') && ctx.deferConfirmTouch === true) {
    // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
    return deferTitleTouch(ctx, 'pendingConfirmTouch', x, y);
  }
  if (view === 'endings' && ctx.deferEndingMenuTouch === true) {
    // EndMenu_Render consumes the stored point after any intervening keys.
    // A locked-cell OK leaves it pending; detail inherits the grid point.
    // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
    return deferTitleTouch(ctx, 'pendingEndingTouch', x, y);
  }
  if (view === 'main' && ctx.deferMainMenuTouch === true) {
    // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
    return deferTitleTouch(ctx, 'pendingMainTouch', x, y);
  }
  if (view === 'new' && ctx.deferNewMenuTouch === true) {
    // The stored point changes the next NewGame_Render. Retire any plan
    // made before that receipt.
    // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
    return deferTitleTouch(ctx, 'pendingNewTouch', x, y);
  }
  return null;
}

function touchTitleConfirmView(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  const confirm = ctx.current.confirm;
  // Approved ROP1-B136 (S08-01): strict upper bounds on cancel and fresh/continue confirmation zones.
  if (pointInRect(x, y, CANCEL_TOUCH_RECT)) return pressTitleConfirmBack(ctx);
  if (confirm.kind === 'fresh') {
    for (let i = 0; i < FRESH_TOUCH_RECTS.length; i++) {
      if (pointInRect(x, y, FRESH_TOUCH_RECTS[i])) {
        return selectOrConfirm(
          confirm.sel === i,
          () => selectTitleConfirmOption(ctx, i),
          () => pressTitleConfirmOk(ctx),
        );
      }
    }
    return titleNoChange(ctx);
  }
  for (const entry of continueTouchRects(confirm, ctx.packId, ctx.policy)) {
    if (!pointInRect(x, y, entry.rect)) continue;
    if (confirm.maxSel !== 2) return pressTitleConfirmOk(ctx);
    return selectOrConfirm(
      confirm.sel === entry.index,
      () => selectTitleConfirmOption(ctx, entry.index),
      () => pressTitleConfirmOk(ctx),
    );
  }
  return titleNoChange(ctx);
}

function touchTitleDeleteNotice(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  // Native delete-popup acknowledgement (`NewGameSub_checkTouchPoint`
  // calls `NewGameSub_keyPressDelete` before any coordinate test):
  // the next delivered game-frame touch anywhere acknowledges.
  // Points outside the canvas (page margins) are not native surface.
  const [sx, sy, sw, sh] = DELETE_NOTICE_SURFACE;
  if (x >= sx && x <= sx + sw && y >= sy && y <= sy + sh) return pressTitleDeleteNoticeOk(ctx);
  return titleNoChange(ctx);
}

function touchTitleEndingDetail(/** @type {any} */ ctx) {
  // Any-point touch acts as detail OK in native ending detail.
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.view = 'endings'; draft.endingDetail = null; });
  return { next, intent: null, changed: true };
}

function touchTitleMenu(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  assertTitleTouch(x, y);
  if (ctx.confirmRenderInputs) {
    ctx.confirmRenderInputs.push({ x, y });
    return titleNoChange(ctx);
  }
  const deferred = captureTitleDeferredTouch(ctx, x, y);
  if (deferred) return deferred;
  const view = ctx.current.view;
  if (view === 'title') {
    // Same handoff gate as keys (MainFrame_PressAnyPointOK 0x4daf0
    // reaches the TitleFrame_KeyPressed counter gate 0x5e1f0-0x5e204).
    if (!titleInputOpen(ctx)) return titleNoChange(ctx);
    return dismissTitle(ctx);
  }
  if (view === 'main') return applyTitleMainTouch(ctx, x, y);
  if (view === 'new') return applyTitleNewTouch(ctx, x, y);
  if (view === 'confirm') return touchTitleConfirmView(ctx, x, y);
  if (view === 'delete-notice') return touchTitleDeleteNotice(ctx, x, y);
  if (view === 'endings') return applyTitleEndingTouch(ctx, x, y);
  if (view === 'ending-detail') return touchTitleEndingDetail(ctx);
  return titleNoChange(ctx);
}

/** Consume deferred paint touches for the committed plan's view. */
function consumeTitlePaintTouches(/** @type {any} */ ctx, /** @type {any} */ plan) {
  if ((plan.view === 'endings' || plan.view === 'ending-detail') && ctx.pendingEndingTouch) {
    const point = ctx.pendingEndingTouch;
    ctx.pendingEndingTouch = null;
    ctx.paintIntent = applyTitleEndingTouch(ctx, point.x, point.y).intent;
    // Detail also calls EndMenu_Render before drawing its own fixed text ID.
  }
  if (plan.view === 'main' && ctx.pendingMainTouch) {
    const point = ctx.pendingMainTouch;
    ctx.pendingMainTouch = null;
    ctx.paintIntent = applyTitleMainTouch(ctx, point.x, point.y).intent;
    // MenuFrame_Render finishes drawing its rows and advancing the label
    // even when the point installs a different owner.
  }
  if (plan.view === 'new' && ctx.pendingNewTouch) {
    const point = ctx.pendingNewTouch;
    ctx.pendingNewTouch = null;
    applyTitleNewTouch(ctx, point.x, point.y);
    // The entered NewGame_Render still draws and advances its label
    // counter even when this point installs Main or a confirmation.
  }
}

/**
 * Commit one animation advance AFTER the actual current-owner paint.
 * `plan` is the painted plan `{ owner, revision, view }`. Only
 * original main/new label views advance the shared counter (the
 * native confirmation renderer never advances it, and neither do
 * ending/detail/title paints); all other current views preserve it.
 * Pack1 confirmation points are handled by beginConfirmRender before
 * building this frame; their loader intents run after its presentation.
 * Stale plans (newer revision, or a replaced owner) never advance.
 */
function commitTitlePaint(/** @type {any} */ ctx, /** @type {any} */ plan) {
  if (!plan || plan.owner !== ctx.owner || plan.revision !== ctx.revision) return ctx.current;
  // Approved ROP1-B289 (S08-03): record the frame that is actually being
  // retained, for the Options/Help/ranking full-alpha correction. Only
  // real main/new plans (with ops) describe a retained frame; stale or
  // op-less plans never overwrite it.
  if ((plan.view === 'main' || plan.view === 'new') && plan.ops && plan.ops[1]) ctx.lastPaintedPlan = plan;
  // Retain a Render-created notice's pending arm across failed/stale web
  // preflights. Only its first successfully presented current plan arms it.
  if (plan.view === 'delete-notice' && ctx.noticeArmPending) armTitleDeleteNotice(ctx);
  consumeTitlePaintTouches(ctx, plan);
  if (plan.view !== 'main' && plan.view !== 'new') return ctx.current;
  bumpTitleRevision(ctx);
  return editTitleState(ctx, (/** @type {any} */ draft) => { draft.anim = nextAnimValue(draft.anim); });
}

/** True while `plan` is the current owner's current revision. */
function isCurrentTitlePlan(/** @type {any} */ ctx, /** @type {any} */ plan) {
  return Boolean(plan) && plan.owner === ctx.owner && plan.revision === ctx.revision;
}

/** Current paint identity for guarded paints: opaque owner + revision. */
function titlePaintIdentity(/** @type {any} */ ctx) {
  return { owner: ctx.owner, revision: ctx.revision };
}

/** Invalidate pending paints (close/reopen ownership change). */
function invalidateTitleMenu(/** @type {any} */ ctx) {
  // Approved ROP1-B289 (S08-03): the previous owner's retained frame is
  // not a frame this owner drew; the next main/new commit re-records it.
  ctx.lastPaintedPlan = null;
  bumpTitleRevision(ctx);
  return editTitleState(ctx, () => {});
}

function paintTitleState(/** @type {any} */ ctx) {
  const current = ctx.current;
  if ((current.view === 'endings' || current.view === 'ending-detail') && ctx.pendingEndingTouch) {
    const id = endingIdAtPoint(ctx.pendingEndingTouch.x, ctx.pendingEndingTouch.y, current.endingSelected, ctx.packId, ctx.policy);
    if (id !== null && id !== current.endingSelected) {
      return Object.freeze({ ...current, endingSelected: id });
    }
  }
  if (current.view === 'main' && ctx.pendingMainTouch) {
    const row = titleMainTouchRow(ctx, ctx.pendingMainTouch.x, ctx.pendingMainTouch.y);
    if (row >= 0 && row !== current.mainSelected) {
      // Approved ROP1-B243 (S07-02): pack 1 restarts the label counter on a touch row change,
      // so the consuming paint already draws the new row at frame 0 over the full-alpha backdrop.
      return Object.freeze(touchRowPaintState(current, 'mainSelected', row, ctx.packId, ctx.policy));
    }
  }
  if (current.view === 'new' && ctx.pendingNewTouch) {
    // NewGame_Render consumes the point before drawing its own rows.
    // Project the changed selection, retaining the entered render view;
    // the corresponding owner transition commits with that exact paint.
    const row = titleNewTouchRow(ctx, ctx.pendingNewTouch.x, ctx.pendingNewTouch.y);
    if (row >= 0 && row !== current.newSelected) {
      // Approved ROP1-B243 (S07-02): pack 1 restarts the label counter on a touch row change,
      // so the consuming paint already draws the new row at frame 0 over the full-alpha backdrop.
      return Object.freeze(touchRowPaintState(current, 'newSelected', row, ctx.packId, ctx.policy));
    }
  }
  return current;
}

function titleNewCancelPending(/** @type {any} */ ctx) {
  return ctx.current.view === 'new' && ctx.pendingNewTouch !== null
    && pointInRect(ctx.pendingNewTouch.x, ctx.pendingNewTouch.y, CANCEL_TOUCH_RECT);
}

function consumeTitleBgmRequest(/** @type {any} */ ctx) {
  if (ctx.current.view !== 'title' || ctx.titleBgmRequested) return false;
  ctx.titleBgmRequested = true;
  return true;
}

function consumeTitlePaintIntent(/** @type {any} */ ctx) {
  const intent = ctx.paintIntent;
  ctx.paintIntent = null;
  return intent;
}

/** Native stored-counter step: drawn frames 0..12 then 0; the stored
 * counter can read 13 immediately before the wrap. */
export function nextAnimValue(/** @type {any} */ stored) {
  if (!Number.isInteger(stored) || stored < 0 || stored > 13) {
    throw new RangeError(`native-title-menu: anim counter 0..13 required, got ${String(stored)}`);
  }
  const drawn = stored > 12 ? 0 : stored;
  return drawn + 1;
}

/** Frame actually drawn for a stored counter (out-of-range draws 0). */
export function animDrawFrame(/** @type {any} */ stored) {
  if (!Number.isInteger(stored) || stored < 0 || stored > 13) {
    throw new RangeError(`native-title-menu: anim counter 0..13 required, got ${String(stored)}`);
  }
  return stored > 12 ? 0 : stored;
}

/** Table selection at a logical point, or null. Strict 12x14 cells
 * (Approved ROP1-B136 (S08-01)) at pitch22x20 are restricted to the actual ending count.
 * Approved ROP1-B219 (S05-T12): the selected cell is tested first with its
 * painted cursor mark union. */
/** Selected-cell cursor-mark hit (B219), or null when the mark does not hit. */
function endingSelectedMarkId(/** @type {any} */ ctx) {
  const { x, y, selectedId, packId, active } = ctx;
  if (packId !== 1 || !Number.isInteger(selectedId) || selectedId < 0 || selectedId >= ENDING_GRID.count
    || !active.isEnabled('ROP1-B219')
    || !pointInRect(x, y, endingCellHitRect(selectedId, selectedId, active))) {
    return null;
  }
  if (!pointInRect(x, y, endingCellRect(selectedId))) {
    active.patchFired({
      id: 'ROP1-B219',
      site: 'titleMenu.endingSelectedMark',
      detail: { id: selectedId, x, y },
    });
  }
  return selectedId;
}

/** Blank-cell (18/19) outcome after a grid hit (B62 gate). */
function endingBlankCellId(/** @type {any} */ ctx) {
  const { id, x, y, active } = ctx;
  if (id < ENDING_GRID.count) return id;
  if (active.isEnabled('ROP1-B62')) {
    active.patchFired({
      id: 'ROP1-B62',
      site: 'titleMenu.endingBlankCell',
      detail: { id, x, y },
    });
    return null;
  }
  return id;
}

export function endingIdAtPoint(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ selectedId = null, /** @type {any} */ packId = 1, /** @type {any} */ policy = null) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const active = resolveTitlePolicy(policy);
  const markedId = endingSelectedMarkId({ x, y, selectedId, packId, active });
  if (markedId !== null) return markedId;
  const dx = x - ENDING_GRID.originX;
  const dy = y - ENDING_GRID.originY;
  if (dx < 0 || dy < 0) return null;
  const col = Math.floor(dx / ENDING_GRID.pitchX);
  const row = Math.floor(dy / ENDING_GRID.pitchY);
  if (col < 0 || col >= ENDING_GRID.columns || row >= Math.ceil(ENDING_GRID.count / ENDING_GRID.columns)) return null;
  const id = row * ENDING_GRID.columns + col;
  // Approved ROP1-B136 (S08-01): EndMenu_checkTouchPoint 0x4c07c / Menu_ProcessTouchTable 0x51d30 is inclusive in the APK; the port uses strict upper bounds.
  const rect = [ENDING_GRID.originX + col * ENDING_GRID.pitchX,
    ENDING_GRID.originY + row * ENDING_GRID.pitchY, ENDING_GRID.cellW, ENDING_GRID.cellH];
  if (!pointInRect(x, y, rect)) return null;
  // Approved ROP1-B62 (S17-05): APK selects empty cells18/19; accept only the eighteen actual endings.
  return endingBlankCellId({ id, x, y, active });
}

/**
 * Pure ending-grid model over immutable inputs. `catalogReader` is an
 * optional `{ title(id), outline(id) }` pair; locked ids are NEVER
 * passed to it, so locked title/outline/details cannot leak through
 * this model. Navigation follows the exact native table rules
 * (`shiftTableUp/Down/Horizontal`); there is no detail pagination in
 * these handlers.
 */
export function describeEndingGrid(/** @type {any} */ state, /** @type {any} */ endings, /** @type {any} */ catalogReader = null) {
  if (!state || (state.view !== 'endings' && state.view !== 'ending-detail')) {
    throw new TypeError('native-title-menu: ending grid requires an endings state');
  }
  const cells = ENDING_IDS.map((/** @type {any} */ id) => {
    const unlocked = endings.isUnlocked(id) === true;
    const origin = endingCellOrigin(id);
    if (unlocked && catalogReader) {
      return {
        id, unlocked, ...origin,
        selected: state.endingSelected === id,
        title: catalogReader.title(id),
        outline: catalogReader.outline(id),
      };
    }
    return { id, unlocked, ...origin, selected: state.endingSelected === id, title: null, outline: null };
  });
  const selected = cells[state.endingSelected]
    ?? { id: state.endingSelected, unlocked: reservedEndingUnlocked(endings, state.endingSelected) };
  const footer = selected.unlocked && catalogReader
    ? { kind: 'unlocked', title: catalogReader.title(selected.id), outline: catalogReader.outline(selected.id) }
    : { kind: 'locked', title: getRtcm(10), outline: null };
  return Object.freeze({
    cells: Object.freeze(cells),
    selectedId: state.endingSelected,
    footer: Object.freeze(footer),
  });
}

/**
 * Pure unlocked-ending detail model. Throws for locked ids; the caller
 * must only request ids the grid already proved unlocked. The detail
 * is a single upper overlay (frame (10,10,220,304), body at (29,29)
 * width177); there is no separate detail pagination/scroll state and
 * opening it never changes a switch/read/unlock bit.
 */
export function describeEndingDetail(/** @type {any} */ id, /** @type {any} */ endings, /** @type {any} */ catalogReader) {
  assertEndingId(id);
  if (endings.isUnlocked(id) !== true) {
    throw new RangeError(`native-title-menu: ending ${id} is locked; detail refused`);
  }
  if (!catalogReader || typeof catalogReader.title !== 'function'
    || typeof catalogReader.outline !== 'function' || typeof catalogReader.dsc !== 'function') {
    throw new TypeError('native-title-menu: ending detail requires a title/outline/dsc catalog reader');
  }
  return Object.freeze({
    id,
    title: catalogReader.title(id),
    outline: catalogReader.outline(id),
    dsc: catalogReader.dsc(id),
  });
}

/** Selection/view signature: changes exactly on menu navigation. */
export function selectionSignature(/** @type {any} */ state) {
  if (!state || typeof state.view !== 'string') throw new TypeError('native-title-menu: state required');
  return JSON.stringify({
    view: state.view,
    main: state.mainSelected,
    fresh: state.newSelected,
    confirm: state.confirm,
    ending: state.endingSelected,
    detail: state.endingDetail ? state.endingDetail.id : null,
  });
}

/** Control id of the current selection for focus transfer on rebuild. */
export function selectedControlId(/** @type {any} */ state) {
  if (!state || typeof state.view !== 'string') throw new TypeError('native-title-menu: state required');
  if (state.view === 'title') return 'title-any';
  if (state.view === 'main') return `main-${state.mainSelected}`;
  if (state.view === 'new') return `new-${state.newSelected}`;
  if (state.view === 'confirm') {
    const confirm = state.confirm;
    if (confirm.kind === 'fresh') return `fresh-${confirm.sel}`;
    return `continue-${confirm.maxSel === 1 ? 0 : confirm.sel}`;
  }
  if (state.view === 'endings') return `ending-${state.endingSelected}`;
  if (state.view === 'ending-detail') return 'ending-detail-ok';
  if (state.view === 'delete-notice') return 'fresh-delete-ok';
  throw new RangeError(`native-title-menu: unknown view ${state.view}`);
}

/** Accessible name for one ending cell (S15-02): what the footer shows for
 * it when selected — the shipped ending title for an unlocked ending
 * (EndData_getTitle 0x4a82c, footer 0x4c5b4), RTCM10 '미확인 엔딩' for a
 * locked one. Falls back to the raw id name when no ending source or
 * catalog reader is bound (describeEndingGrid parity). */
function endingCellLabel(/** @type {any} */ id, /** @type {any} */ endings, /** @type {any} */ catalogReader) {
  if (endings && endings.isUnlocked(id) === true) {
    if (catalogReader && typeof catalogReader.title === 'function') {
      try {
        const title = catalogReader.title(id);
        if (typeof title === 'string' && title.length > 0) return title;
      } catch { /* expected: catalog title may be unavailable */ }
    }
    return `엔딩 ${id}번`;
  }
  if (endings) return getRtcm(10);
  return `엔딩 ${id}번`;
}

/** Accessible control descriptors for the current view. Each entry is
 * `{ id, label, rect, role }`; `rect` is the exact logical hit area
 * the control activates via controller.touch(cx, cy). `endings` and
 * `catalogReader` (when bound) name the ending cells from the footer
 * text; packs 2-6 pass neither and keep the raw id names. `policy`
 * gates the Pack 1 geometry/label corrections. */
export function describeControls(/** @type {any} */ state, /** @type {any} */ endings = null, /** @type {any} */ catalogReader = null, /** @type {any} */ policy = null) {
  if (!state || typeof state.view !== 'string') throw new TypeError('native-title-menu: state required');
  const activePolicy = resolveTitlePolicy(policy);
  if (state.view === 'title') return describeTitleControls(state);
  if (state.view === 'main') return describeMainControls(state, activePolicy);
  if (state.view === 'new') return describeNewControls(state, activePolicy);
  if (state.view === 'confirm') return describeConfirmControls(state, activePolicy);
  if (state.view === 'endings') return describeEndingControls(state, endings, catalogReader, activePolicy);
  if (state.view === 'ending-detail') return describeEndingDetailControls(state);
  if (state.view === 'delete-notice') return describeDeleteNoticeControls(state);
  return Object.freeze([]);
}

function describeTitleControls(/** @type {any} */ state) {
  return Object.freeze([{
    id: 'title-any',
    // S07-01: pack-1 names the dismiss with the drawn TitleFrame prompt (TITLE_PROMPT in src/render/title.js); packs 2-6 keep the old sentence.
    label: (state.packId ?? 1) === 1 ? '계속 하시려면 화면을 터치해주세요!' : '타이틀: 계속하려면 활성화',
    rect: [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT],
    role: 'button',
  }]);
}

function describeMainControls(/** @type {any} */ state, /** @type {any} */ activePolicy) {
  /** @type {any[]} */ const controls = [];
  MAIN_ROW_SEQS.forEach((/** @type {any} */ seq, /** @type {any} */ i) => {
    controls.push({
      id: `main-${i}`,
      label: /** @type {any} */ (MENU_ART_LABELS)[seq],
      // Approved ROP1-B213 (S05-T06): the selected row shares the union band
      // with mainTouchRow.
      rect: selectedRowControlRect({
        selectedRects: MAIN_SELECTED_TOUCH_RECTS, nativeRects: MAIN_TOUCH_RECTS,
        index: i, selectedIndex: state.mainSelected, packId: state.packId ?? 1, policy: activePolicy,
      }),
      role: 'button',
    });
  });
  return Object.freeze(controls);
}

function describeNewControls(/** @type {any} */ state, /** @type {any} */ activePolicy) {
  /** @type {any[]} */ const controls = [];
  NEW_ROW_SEQS.forEach((/** @type {any} */ seq, /** @type {any} */ i) => {
    controls.push({
      id: `new-${i}`,
      label: /** @type {any} */ (MENU_ART_LABELS)[seq],
      // Approved ROP1-B213 (S05-T06): selected-row union band.
      rect: selectedRowControlRect({
        selectedRects: NEW_SELECTED_TOUCH_RECTS, nativeRects: NEW_TOUCH_RECTS,
        index: i, selectedIndex: state.newSelected, packId: state.packId ?? 1, policy: activePolicy,
      }),
      role: 'button',
    });
  });
  controls.push({ id: 'cancel', label: '취소', rect: CANCEL_TOUCH_RECT, role: 'button' });
  return Object.freeze(controls);
}

function describeConfirmControls(/** @type {any} */ state, /** @type {any} */ activePolicy) {
  const confirm = state.confirm;
  /** @type {any[]} */ const controls = [];
  if (confirm.kind === 'fresh') {
    [0, 1].forEach((/** @type {any} */ i) => {
      controls.push({
        id: `fresh-${i}`,
        label: i === 0 ? getRtcm(11) : getRtcm(12),
        rect: FRESH_TOUCH_RECTS[i],
        role: 'button',
      });
    });
  } else {
    // Approved ROP1-B218 (S05-T11): mounted continue controls share the
    // underline/label union used by continueTouchRects.
    // Approved ROP1-B238 (S15-05): the pack-1 no-save single choice draws load id 2 ('OK'); the accessible name follows the drawn label. Packs 2-6 keep '이어하기'.
    const labels = [
      continueLabelForChoice(0, confirm, state.packId ?? 1, activePolicy),
      continueLabelForChoice(1, confirm, state.packId ?? 1, activePolicy),
    ];
    for (const entry of continueTouchRects(confirm, state.packId ?? 1, activePolicy).slice().sort((/** @type {any} */ a, /** @type {any} */ b) => a.index - b.index)) {
      controls.push({ id: `continue-${entry.index}`, label: labels[entry.index], rect: entry.rect, role: 'button' });
    }
  }
  controls.push({ id: 'cancel', label: '취소', rect: CANCEL_TOUCH_RECT, role: 'button' });
  return Object.freeze(controls);
}

function describeEndingControls(/** @type {any} */ state, /** @type {any} */ endings, /** @type {any} */ catalogReader, /** @type {any} */ activePolicy) {
  /** @type {any[]} */ const controls = [];
  for (const id of ENDING_IDS) {
    // Approved ROP1-B219 (S05-T12): the mounted selected ending cell shares
    // the mark union used by endingIdAtPoint.
    const rect = (state.packId ?? 1) === 1
      ? endingCellHitRect(id, state.endingSelected, activePolicy)
      : endingCellRect(id);
    controls.push({
      id: `ending-${id}`,
      label: endingCellLabel(id, endings, catalogReader),
      rect: [rect[0], rect[1], rect[2], rect[3]],
      role: 'button',
    });
  }
  controls.push({ id: 'cancel', label: '취소', rect: CANCEL_TOUCH_RECT, role: 'button' });
  return Object.freeze(controls);
}

function describeEndingDetailControls(/** @type {any} */ state) {
  return Object.freeze([{
    id: 'ending-detail-ok',
    // S07-01: pack-1 uses the sibling dismiss convention '닫기' (native-secondary-menu.js detail mounts); packs 2-6 keep the old sentence.
    label: (state.packId ?? 1) === 1 ? '닫기' : '확인: 엔딩 목록으로',
    rect: [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT],
    role: 'button',
  }]);
}

function describeDeleteNoticeControls(/** @type {any} */ state) {
  // One transparent acknowledgement control over the whole game frame
  // (the canvas owns the visible popup art). No cancel and no option
  // rows: the next delivered game-frame input acknowledges.
  return Object.freeze([{
    id: 'fresh-delete-ok',
    label: state.confirm?.text ?? getRtcm(14),
    rect: [...DELETE_NOTICE_SURFACE],
    role: 'button',
  }]);
}

// host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
const KEY_TO_ACTION = Object.freeze({
  up: 'up', ArrowUp: 'up', 8: 'up',
  down: 'down', ArrowDown: 'down', 2: 'down',
  left: 'left', ArrowLeft: 'left', 4: 'left',
  right: 'right', ArrowRight: 'right', 6: 'right',
  ok: 'ok', confirm: 'ok', Enter: 'ok', ' ': 'ok', 5: 'ok',
  back: 'back', cancel: 'back', Escape: 'back',
});

/** Map a DOM key/legacy numeric key to a canonical menu key, 'any', or null.
 *
 * TitleFrame_KeyPressed 0x5e1e8 never compares the key code, so after
 * the counter gate ANY key dismisses the splash. Unmapped non-modifier
 * keys therefore map to the 'any' wildcard here (pressKey treats 'any'
 * as 'ok' ONLY in view 'title', changed:false elsewhere, so every other
 * view keeps its exact mapping). Modifier keys stay null (the caller
 * guards chords/editing/composition before routing).
 *
 * Pack 1 (`pack1CodeKeys`, MainActivity.toWipiKey classes.dex code_item
 * 0x3d634) forwards KEYCODE_0..9 as the phone digits '0'..'9', KEYCODE_STAR
 * as '*' (0x2a) and KEYCODE_POUND as '#' (0x23). A numeric keypad digit with
 * NumLock off arrives as Clear/End/Home/PageUp/... (Numpad5 -> key 'Clear'),
 * so its physical code is normalized to the same canonical title key when
 * the typed key is not '*' or '#' (Shift+8 on Digit8 and Shift+3 on Digit3
 * keep their star/pound wildcard, matching keyActionFor):
 * MenuFrame_KeyPressed 0x51ff0 compares ASCII '5' (0x35) and confirms the
 * selected row. Packs 2-6 keep the event.key-only mapping.
 */
/** Pack-1 Shift+digit code-key mapping for keyForEvent, or null. */
function keyForEventPack1Code(/** @type {any} */ ctx) {
  const { event, rawKey } = ctx;
  if (typeof event !== 'object' || rawKey === '*' || rawKey === '#') return null;
  // S22-K01 rule (1): literal '*'/'#' are the phone's * and # keys on
  // key-down (Shift+8/Shift+3); every other shifted digit is its digit.
  const code = typeof event.code === 'string' ? event.code : '';
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  if (digit && Object.hasOwn(KEY_TO_ACTION, digit[1])) return /** @type {any} */ (KEY_TO_ACTION)[digit[1]];
  return null;
}

export function keyForEvent(/** @type {any} */ event, /** @type {any} */ pack1CodeKeys = false) {
  if (!event) return null;
  const rawKey = typeof event === 'string' ? event
    : typeof event === 'number' ? String(event)
      : event.key;
  if (pack1CodeKeys === true) {
    const codeKey = keyForEventPack1Code({ event, rawKey });
    if (codeKey !== null) return codeKey;
  }
  if (rawKey !== undefined && Object.hasOwn(KEY_TO_ACTION, rawKey)) return /** @type {any} */ (KEY_TO_ACTION)[rawKey];
  if (typeof rawKey !== 'string' || rawKey.length === 0) return null;
  if (rawKey === 'Shift' || rawKey === 'Control' || rawKey === 'Alt' || rawKey === 'Meta') return null;
  return 'any';
}

/**
 * Native DOM keys that reach the delete-popup adapter before ordinary
 * title routing. Pack 1 opts into every key accepted by keyForEvent; this
 * base set remains for Packs 2-6. Callers keep their input guards.
 */
export function isNativeDeleteNoticeKey(/** @type {any} */ event) {
  const key = event?.key;
  return key === '1' || key === '3' || key === '7' || key === '9' || key === '0' || key === '*' || key === '#';
}

/**
 * True when a keydown target natively activates on Enter/Space
 * (focused button/link). Such events must keep native activation and
 * must not ALSO route the owner's selected-row action.
 */
export function isNativeActivatableTarget(/** @type {any} */ target) {
  if (!target || typeof target !== 'object') return false;
  const rawName = typeof target.tagName === 'string'
    ? target.tagName
    : (typeof target.tag === 'string' ? target.tag : '');
  const name = String(rawName).toUpperCase();
  if (name === 'BUTTON' || name === 'A') return true;
  if (typeof target.closest === 'function') {
    try {
      return target.closest('button, a[href]') !== null && target.closest('button, a[href]') !== undefined;
    } catch {
      return false;
    }
  }
  return false;
}

/** True for text-editing targets where menu keys must not intrude. */
export function isEditingTarget(/** @type {any} */ target) {
  if (!target || typeof target !== 'object') return false;
  const rawName = typeof target.tagName === 'string'
    ? target.tagName
    : (typeof target.tag === 'string' ? target.tag : '');
  const name = String(rawName).toUpperCase();
  if (name === 'INPUT' || name === 'TEXTAREA' || name === 'SELECT') return true;
  if (target.isContentEditable === true) return true;
  if (typeof target.getAttribute === 'function') {
    try {
      if (target.getAttribute('contenteditable') === 'true') return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Mount real accessible positioned controls for the menu. `hooks` are
 * `{ onIntent(intent), onChange(state) }` (both optional). Returns
 * `{ element, refresh, unmount, activateControl }`. Controls are real
 * buttons positioned at their exact logical hit areas inside a
 * 240x400 stage. Enter/Space on a focused button/link keeps NATIVE
 * activation exactly once (the resulting click routes through the
 * control's own select/confirm handler). Pack1 may opt into keyboard
 * Enter on the current selected main control; numeric 5 and other menu
 * keys route the owner action once. Editing targets, modifier chords,
 * and compositions are never routed. Refresh rebuilds preserve keyboard
 * ownership selection-awarely: navigation that changes the selection
 * focuses the newly selected control, while an unchanged selection
 * keeps the existing focus; focus identity is accepted only for
 * elements inside this stage, so outside controls (even with a
 * matching id) never count as stage-owned and outside focus is never
 * stolen. Animation-only refresh never steals focus from outside the stage.
 * Button boxes are normalized (zero padding/border/margin/minimums,
 * border-box) so the measured border box equals the logical hit
 * rectangle; focus indication uses outline only and never widens hits.
 * Unmount invalidates the controller so pending stale paints can never
 * commit. No offscreen direct-start/test-only controls are created.
 */
export function mountNativeTitleMenu(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ controller, /** @type {any} */ hooks = {}) {
  const ctx = createTitleMountContext(doc, container, controller, hooks);
  return {
    element: ctx.stage,
    refresh: ctx.refresh,
    refreshGate: () => syncTitleGateAttr(ctx),
    unmount: () => unmountTitleMenu(ctx),
    activateControl: (/** @type {any} */ id) => activateTitleControl(ctx, id),
  };
}

function createTitleMountContext(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ controller, /** @type {any} */ hooks) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-title-menu: document required');
  if (!container) throw new TypeError('native-title-menu: container required');
  if (!controller || typeof controller.touch !== 'function') throw new TypeError('native-title-menu: controller required');
  const {
    onIntent = null,
    onChange = null,
    isSuspended = null,
    nativeMainEnter = false,
    nativeOkKey = false,
    onNativeMainEnter = null,
    pack1DeleteNoticeAnyKey = false,
    pack1CodeKeys = false,
    nativePointerCoordinates = false,
    nativePointerPress = false,
    onNativePointerPress = null,
    pointForEvent = null,
    endingCatalogReader = null,
  } = hooks;
  const ctx = /** @type {any} */ ({
    doc,
    container,
    controller,
    isSuspended,
    nativeMainEnter,
    nativeOkKey,
    onNativeMainEnter,
    pack1DeleteNoticeAnyKey,
    pack1CodeKeys,
    nativePointerCoordinates,
    nativePointerPress,
    onNativePointerPress,
    pointForEvent,
    // S15-02: the ending cells are named from the footer text (the
    // controller's own ending source plus the host catalog reader).
    endingCatalogReader,
    onIntent,
    onChange,
    stage: null,
    press: null,
    titleGateTimer: null,
    lastView: controller.state.view,
    // Selection signature at the last rebuild; drives selection-aware
    // focus in refresh().
    lastSignature: selectionSignature(controller.state),
    refresh: null,
    emit: null,
    onKeyDown: null,
    onStageClick: null,
  });
  ctx.stage = createTitleMountStage(ctx);
  container.append(ctx.stage);
  ctx.refresh = () => refreshTitleMount(ctx);
  ctx.emit = (/** @type {any} */ result, /** @type {any} */ fromKey = false) => emitTitleMountResult(ctx, result, fromKey);
  ctx.onKeyDown = (/** @type {any} */ event) => handleTitleKeyDown(ctx, event);
  ctx.onStageClick = (/** @type {any} */ event) => handleTitleStageClick(ctx, event);
  // Observable gate flag for the host/test drivers
  // (`data-title-gate="open|closed"` on the stage). The wall-clock
  // gate is read from the controller. Pack1's host refreshes this hint
  // after each Process without rebuilding controls; the one-shot timer
  // retains legacy elapsed-time observation for other callers. It never
  // opens a Process-gated controller merely because time elapsed. The
  // controller still drops early title input; drivers wait on this
  // flag with a bounded poll instead of tapping blindly. No shortcut,
  // no oracle change.
  syncTitleGateAttr(ctx);
  initializeTitleGateTimer(ctx);
  ctx.press = ctx.nativePointerPress ? createNativeMenuPress(ctx.stage,
    (/** @type {any} */ x, /** @type {any} */ y) => ctx.emit(controller.touch(x, y)), {
      isSuspended: () => isTitleMountSuspended(ctx), onActivate: ctx.onNativePointerPress,
      // Approved ROP1-B85 (S12-R3-04): the APK keeps a float touch margin above a truncated ending grid; the port draws and hits that grid from the same float margin.
      pointForEvent: ctx.pointForEvent,
    }) : null;
  if (typeof ctx.stage.addEventListener === 'function') {
    ctx.stage.addEventListener('keydown', ctx.onKeyDown);
    ctx.stage.addEventListener('click', ctx.onStageClick);
  }
  if (ctx.press) ctx.stage.addEventListener('pointerdown', ctx.press.down);
  ctx.refresh();
  return ctx;
}

function createTitleMountStage(/** @type {any} */ ctx) {
  const stage = ctx.doc.createElement('div');
  stage.setAttribute('data-native-title-menu', 'stage');
  // S07-01: pack-1 exposes no menu role/label sentence (native frames draw no such heading); packs 2-6 keep role=menu aria-label='타이틀 메뉴'.
  if ((ctx.controller.state?.packId ?? 1) !== 1) {
    stage.setAttribute('role', 'menu');
    stage.setAttribute('aria-label', '타이틀 메뉴');
  }
  if (stage.style) {
    // Shared logical 240x400 projection: the stage fills the stretched
    // layer (100%) so children track the displayed canvas on
    // resize/fullscreen/mobile. Native art coordinates are untouched.
    styleLogicalStage(stage);
    if (ctx.nativePointerCoordinates) stage.style.pointerEvents = 'auto';
  }
  return stage;
}

function initializeTitleGateTimer(/** @type {any} */ ctx) {
  try {
    ctx.titleGateTimer = setTimeout(() => syncTitleGateAttr(ctx), TITLE_INPUT_GATE_MS);
  } catch {
    /* expected: host may forbid timers on Node/test stubs */
    ctx.titleGateTimer = null;
  }
}

function syncTitleGateAttr(/** @type {any} */ ctx) {
  let open = true;
  try {
    open = typeof ctx.controller.isTitleInputOpen === 'function'
      ? ctx.controller.isTitleInputOpen() === true
      : true;
  } catch {
    open = true;
  }
  try {
    ctx.stage.setAttribute('data-title-gate', open ? 'open' : 'closed');
  } catch {
    /* expected: attribute hint is best-effort on stubs */
  }
}

function isTitleMountSuspended(/** @type {any} */ ctx) {
  return typeof ctx.isSuspended === 'function' ? ctx.isSuspended() === true : false;
}

function titleControlsFor(/** @type {any} */ ctx, /** @type {any} */ state) {
  return describeControls(
    state, ctx.controller.endings ?? null, ctx.endingCatalogReader ?? null, ctx.controller.policy ?? null,
  );
}

function emitTitleMountResult(/** @type {any} */ ctx, /** @type {any} */ result, /** @type {any} */ fromKey = false) {
  const previousView = ctx.lastView;
  if (result.intent && typeof ctx.onIntent === 'function') ctx.onIntent(result.intent);
  if (result.changed && typeof ctx.onChange === 'function') ctx.onChange(result.next, previousView, fromKey);
  ctx.refresh();
}

function activateTitleMountRect(/** @type {any} */ ctx, /** @type {any} */ rect, /** @type {any} */ event = null) {
  if (ctx.press?.swallowClick(event)) return;
  if (isTitleMountSuspended(ctx)) return; // inert leaf ownership: no background action
  // Approved ROP1-B136 (S08-01): strict upper bounds give shared x=120 to option 1 (No).
  const point = ctx.nativePointerCoordinates ? logicalPointForEvent(event, ctx.stage) : null;
  const cx = point?.x ?? rect[0] + rect[2] / 2;
  const cy = point?.y ?? rect[1] + rect[3] / 2;
  ctx.emit(ctx.controller.touch(cx, cy));
}

function handleTitleStageClick(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.press?.swallowClick(event)) return;
  if (!ctx.nativePointerCoordinates || isTitleMountSuspended(ctx) || event.target !== ctx.stage) return;
  // Approved ROP1-B136 (S08-01): strict upper bounds reject each row's bottom edge.
  const point = logicalPointForEvent(event, ctx.stage);
  if (point) ctx.emit(ctx.controller.touch(point.x, point.y));
}

/** True when a mounted title key event must be ignored entirely. */
function titleKeyDownBlocked(/** @type {any} */ ctx, /** @type {any} */ event) {
  // Suspended (a nogame secondary leaf owns input): the underlying
  // title controls handle nothing and stop nothing, so the host
  // routes the key to the topmost secondary exactly once. Consuming
  // here first would both move the background selection AND fire the
  // leaf action for the same key.
  if (isTitleMountSuspended(ctx)) return true;
  if (!event || event.defaultPrevented === true) return true;
  if (event.isComposing === true) return true;
  if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return true;
  if (isEditingTarget(event.target)) return true;
  return false;
}

function handleTitleKeyDown(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (titleKeyDownBlocked(ctx, event)) return;
  const action = keyForEvent(event, ctx.pack1CodeKeys);
  if (action === null) return; // modifiers only; chords/editing/composition guarded above
  if (ctx.nativeOkKey === true && action === 'ok') {
    handleTitleNativeOkKey(ctx, event);
    return;
  }
  if (ctx.controller.isConfirmRenderActive) {
    handleTitleConfirmRenderKey(ctx, event, action);
    return;
  }
  if (ctx.controller.state.view === 'delete-notice') {
    handleTitleDeleteNoticeMountKey(ctx, event);
    return;
  }
  // Title wildcard: only the title view consumes 'any' (any-key
  // dismiss per TitleFrame_KeyPressed 0x5e1e8). Everywhere else the
  // key stays untouched (no prevent, no routing), exactly like the
  // old null drop. Pack 1 still drops browser-only aliases: toWipiKey
  // 0x3d634 never forwards them, so they must not dismiss the splash.
  // Phone keys that map to 'any' (0/1/3/7/9/*/#) still do. Packs 2-6
  // keep the wildcard (pack1DeleteNoticeAnyKey stays false).
  if (action === 'any' && ctx.controller.state.view !== 'title') return;
  if (ctx.pack1DeleteNoticeAnyKey === true && action === 'any' && !isPhoneKeyEvent(event)) return;
  handleTitleMenuMountAction(ctx, event, action);
}

function handleTitleNativeOkKey(/** @type {any} */ ctx, /** @type {any} */ event) {
  // NewGame_KeyPressed 0x5a300..0x5a360 installs the confirmation in
  // this key event. Focus, Space and repeats must not turn OK into touch.
  event.preventDefault?.();
  event.stopPropagation?.();
  ctx.onNativeMainEnter?.(event);
  ctx.emit(ctx.controller.pressKey('ok'), true);
}

function handleTitleConfirmRenderKey(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ action) {
  // MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..
  // 0x3d5b4) queues only a key whose toWipiKey 0x3d634 result is
  // nonzero. A browser-only key resolves to the 'any' wildcard; it must
  // not enter the confirm-render FIFO, because that FIFO replays after
  // NewGameSub_Render and the freshly painted delete notice consumes the
  // next delivered key (NewGameSub_keyPressDelete 0x596fc, no key test).
  if (ctx.pack1DeleteNoticeAnyKey === true && action === 'any'
    && !isPhoneKeyEvent(event)) return;
  event.preventDefault?.();
  event.stopPropagation?.();
  ctx.emit(ctx.controller.pressKey(action), true);
}

function handleTitleDeleteNoticeMountKey(/** @type {any} */ ctx, /** @type {any} */ event) {
  // Pack 1's native delete helper runs before the key switch, so every
  // forwarded phone key acknowledges the armed notice. MainActivity
  // dispatchKeyEvent 0x3d574 queues only keys whose toWipiKey 0x3d634 is
  // nonzero; an unmapped browser key never reaches this owner.
  if (ctx.pack1DeleteNoticeAnyKey === true) {
    if (!isPhoneKeyEvent(event)) return;
    if (event.repeat === true) return;
    if ((event.key === 'Enter' || event.key === ' ') && isNativeActivatableTarget(event.target)) return;
  } else if (!isNativeDeleteNoticeKey(event)) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  ctx.emit(ctx.controller.pressKey('ok'), true);
}

function handleTitleMenuMountAction(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ action) {
  const isEnterSpace = event.key === 'Enter' || event.key === ' ';
  if (action === 'ok' && isEnterSpace && isNativeActivatableTarget(event.target)) {
    if (tryTitleFocusedMainEnter(ctx, event)) return;
    // Focused real control: keep native activation exactly once. The
    // browser fires click, which routes through the control's own
    // select/confirm handler below. Routing here as well would both
    // suppress the focused control AND fire the unrelated selected
    // row a second time.
    return;
  }
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  ctx.emit(ctx.controller.pressKey(action), true);
}

function tryTitleFocusedMainEnter(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.nativeMainEnter !== true) return false;
  const focusedId = focusedTitleControlId(ctx);
  const state = ctx.controller.state;
  const target = event.target;
  if (!(event.key === 'Enter' && event.repeat !== true
    && state.view === 'main' && target === ctx.doc.activeElement
    && target.disabled !== true && target.isConnected !== false
    && Array.from(ctx.stage.children ?? []).includes(target)
    && focusedId === selectedControlId(state)
    && titleControlsFor(ctx, state).some((/** @type {any} */ control) => control.id === focusedId))) return false;
  // MenuFrame_KeyPressed installs the selected owner before Render.
  // Its focused Enter must not become a stored MainFrame point.
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  if (typeof ctx.onNativeMainEnter === 'function') ctx.onNativeMainEnter(event);
  ctx.emit(ctx.controller.pressKey('ok'), true);
  return true;
}

function clearTitleNode(/** @type {any} */ node) {
  if (typeof node.replaceChildren === 'function') { node.replaceChildren(); return; }
  while (node.firstChild) node.removeChild(node.firstChild);
}

function styleTitleControlButton(/** @type {any} */ button, /** @type {any} */ rect) {
  // Normalized box with the shared logical projection: percentage
  // placement over 240x400 keeps the exact native hit extents and
  // gaps while tracking the displayed canvas scale. Focus stays
  // visible through outline only.
  applyLogicalRect(button, rect);
  button.style.padding = '0';
  button.style.margin = '0';
  button.style.border = '0';
  button.style.minWidth = '0';
  button.style.minHeight = '0';
  button.style.boxSizing = 'border-box';
  button.style.overflow = 'hidden';
}

function createTitleControlButton(/** @type {any} */ ctx, /** @type {any} */ control, /** @type {any} */ byId) {
  const button = ctx.doc.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('data-control', control.id);
  button.setAttribute('aria-label', control.label);
  if (typeof button.textContent === 'string' || 'textContent' in button) button.textContent = control.label;
  if (button.style) styleTitleControlButton(button, control.rect);
  const rect = control.rect;
  button.addEventListener('click', (/** @type {any} */ event) => activateTitleMountRect(ctx, rect, event));
  byId.set(control.id, button);
  return button;
}

function restoreTitleStageFocus(/** @type {any} */ ctx, /** @type {any} */ state, /** @type {any} */ byId, /** @type {any} */ focusedId, /** @type {any} */ selectionChanged) {
  // Preserve keyboard ownership across the rebuild. Navigation
  // that changed the selection focuses the newly selected control;
  // otherwise the previously focused control keeps focus. Focus
  // outside the stage is untouched.
  const targetId = selectionChanged ? selectedControlId(state) : focusedId;
  const restore = (targetId !== null && byId.get(targetId)) || byId.get(selectedControlId(state));
  if (restore && typeof restore.focus === 'function') {
    try {
      restore.focus();
    } catch {
      /* expected: focus is best-effort on detached or stubbed hosts */
    }
  }
}

function refreshTitleMount(/** @type {any} */ ctx) {
  // Inert while suspended: background title controls can neither take
  // focus nor natively activate (Enter/Space on a retained focused
  // main button must not fire the underlying row while the leaf owns
  // input). The retained main selection stays intact underneath.
  try {
    if (isTitleMountSuspended(ctx)) ctx.stage.setAttribute('inert', '');
    else ctx.stage.removeAttribute('inert');
  } catch {
    /* expected: inert hint is best-effort on stubs */
  }
  syncTitleGateAttr(ctx);
  const state = ctx.controller.state;
  ctx.lastView = state.view;
  // Selection-aware focus: menu navigation that changes the
  // selection/view moves stage-owned focus to the newly selected
  // control; an unchanged selection/view (animation refresh, or a
  // user merely tabbing to a different control) preserves focus.
  const signature = selectionSignature(state);
  const selectionChanged = signature !== ctx.lastSignature;
  ctx.lastSignature = signature;
  const focusedId = focusedTitleControlId(ctx);
  const stageHadFocus = focusedId !== null || ctx.doc.activeElement === ctx.stage;
  clearTitleNode(ctx.stage);
  const byId = new Map();
  for (const control of titleControlsFor(ctx, state)) {
    ctx.stage.append(createTitleControlButton(ctx, control, byId));
  }
  if (stageHadFocus) restoreTitleStageFocus(ctx, state, byId, focusedId, selectionChanged);
}

function focusedTitleControlId(/** @type {any} */ ctx) {
  const active = ctx.doc.activeElement;
  if (!active || typeof active !== 'object') return null;
  // Accept a data-control id only when ancestry reaches THIS stage:
  // an outside control carrying the same id is never stage-owned.
  let node = active;
  let found = null;
  while (node) {
    if (node === ctx.stage) return found;
    if (found === null && typeof node.getAttribute === 'function') {
      try {
        const id = node.getAttribute('data-control');
        if (typeof id === 'string' && id.length > 0) found = id;
      } catch {
        return null;
      }
    }
    node = node.parent ?? node.parentNode ?? null;
  }
  return null;
}

function activateTitleControl(/** @type {any} */ ctx, /** @type {any} */ id) {
  const control = titleControlsFor(ctx, ctx.controller.state).find((/** @type {any} */ entry) => entry.id === id);
  if (!control) throw new RangeError(`native-title-menu: no control ${String(id)}`);
  activateTitleMountRect(ctx, control.rect);
}

function unmountTitleMenu(/** @type {any} */ ctx) {
  const { stage } = ctx;
  if (typeof stage.removeEventListener === 'function') {
    stage.removeEventListener('keydown', ctx.onKeyDown);
    stage.removeEventListener('click', ctx.onStageClick);
  }
  if (ctx.press) stage.removeEventListener('pointerdown', ctx.press.down);
  if (ctx.titleGateTimer !== null) {
    try {
      clearTimeout(ctx.titleGateTimer);
    } catch {
      /* expected: timer teardown on a stubbed host clock */
    }
    ctx.titleGateTimer = null;
  }
  clearTitleNode(stage);
  // Closing the menu invalidates its paint identity: plans captured
  // before this point are stale even if a replacement controller
  // restarts the same numeric revision.
  ctx.controller.invalidate();
  if (stage.parent === ctx.container || (typeof ctx.container.contains === 'function' && ctx.container.contains(stage))) {
    ctx.container.removeChild(stage);
  } else if (stage.parentNode === ctx.container) {
    ctx.container.removeChild(stage);
  } else {
    try {
      ctx.container.removeChild(stage);
    } catch {
      /* expected: stage may already be detached from the host container */
    }
  }
}
