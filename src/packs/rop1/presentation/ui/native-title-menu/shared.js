// @ts-check
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';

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
export const MAIN_ROW_TOUCH_SETS = Object.freeze({ selected: MAIN_SELECTED_TOUCH_RECTS, native: MAIN_TOUCH_RECTS });

export const NEW_ROW_TOUCH_SETS = Object.freeze({ selected: NEW_SELECTED_TOUCH_RECTS, native: NEW_TOUCH_RECTS });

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

export function assertKey(/** @type {any} */ key) {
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
export function resolveTitlePolicy(/** @type {any} */ policy) {
  return policy ?? getActivePatchPolicy();
}

/**
 * Approved ROP1-B213 (S05-T06): the patched arm tests the selected row's
 * painted label tail (union band) before the native rows. Strict-original
 * keeps the fixed native 30px row rectangles only.
 */

export function selectedRowTouchIndex(/** @type {any} */ ctx) {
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
export function selectedRowControlRect(/** @type {any} */ ctx) {
  const { selectedRects, nativeRects, index, selectedIndex, packId, policy } = ctx;
  const patched = packId === 1 && index === selectedIndex
    && resolveTitlePolicy(policy).isEnabled('ROP1-B213');
  return patched ? selectedRects[index] : nativeRects[index];
}

/** Approved ROP1-B238 (S15-05): one-option load menu uses the computed label. */
export function continueLabelForChoice(/** @type {any} */ index, /** @type {any} */ confirm, /** @type {any} */ packId, /** @type {any} */ policy) {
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

export function retainedCancelConfirm(/** @type {any} */ entered, /** @type {any} */ packId, /** @type {any} */ policy) {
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
export function resetTouchRowAnim(/** @type {any} */ draft, /** @type {any} */ packId, /** @type {any} */ policy, /** @type {any} */ view, /** @type {any} */ row) {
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
export function touchRowPaintState(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ row, /** @type {any} */ packId, /** @type {any} */ policy) {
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
export function reservedEndingUnlocked(/** @type {any} */ endings, /** @type {any} */ id) {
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

export function assertEndingId(/** @type {any} */ id, /** @type {any} */ count = ENDING_IDS.length) {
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

/** Table selection at a logical point, or null. Strict 12x14 cells
 * (Approved ROP1-B136 (S08-01)) at pitch22x20 are restricted to the actual ending count.
 * Approved ROP1-B219 (S05-T12): the selected cell is tested first with its
 * painted cursor mark union. */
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
