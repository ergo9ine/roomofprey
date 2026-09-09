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

import { getRtcm } from '../resources/native-menu-text.js';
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
export const ENDING_IDS = Object.freeze(Array.from({ length: 18 }, (_, id) => id));
/** Ending bit that alone gates the explicit new-cycle choice. */
export const NEW_CYCLE_ENDING_ID = 1;

/** loader6 run meanings carried by start intents (never executed here). */
export const MAP_TO_LOAD_FRESH = -1;
export const MAP_TO_LOAD_CONTINUE = -2;
export const MAP_TO_LOAD_NEW_CYCLE = -4;

// Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db3c includes both upper edges; the port uses strict upper bounds (x < rx + w, y < ry + h), so FRESH_TOUCH_RECTS's shared x=120 edge belongs to option 1.
/** Native touch rectangles as [x, y, w, h] (strict upper bounds per Approved ROP1-B136). */
export const MAIN_TOUCH_RECTS = Object.freeze(
  MAIN_ROW_SEQS.map((_, i) => Object.freeze([0, 99 + 37 * i, 240, 30])),
);
export const NEW_TOUCH_RECTS = Object.freeze(
  NEW_ROW_SEQS.map((_, i) => Object.freeze([0, 136 + 37 * i, 240, 30])),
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
export function continueTouchRects(confirm, packId = 1) {
  if (packId !== 1) {
    // Native NewGameSub_checkTouchPoint 0x597d0 / 0x59890 rectangles.
    const rows = confirm?.maxSel === 2 ? [0, 1] : [0];
    return Object.freeze(rows.map((index) => Object.freeze({
      index, rect: Object.freeze([CONTINUE_TOUCH.x, index === 0 ? CONTINUE_TOUCH.y0 : CONTINUE_TOUCH.y1,
        CONTINUE_TOUCH.width, CONTINUE_TOUCH.height]),
    })));
  }
  const dual = confirm?.maxSel === 2;
  const sel = confirm?.sel ?? 0;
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

function assertKey(key) {
  if (!VALID_KEYS.includes(key)) throw new RangeError(`native-title-menu: unknown key ${String(key)}`);
  return key;
}

// Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db3c includes x=rx+w and y=ry+h; the port uses strict upper bounds (x < rx + w, y < ry + h).
export function pointInRect(x, y, rect) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const [rx, ry, w, h] = rect;
  return x >= rx && x < rx + w && y >= ry && y < ry + h;
}

/** Ending cell origin for a content id (stable id order, 5 columns). */
export function endingCellOrigin(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ENDING_GRID.count) {
    throw new RangeError(`native-title-menu: ending id 0..17 required, got ${String(id)}`);
  }
  return {
    x: ENDING_GRID.originX + ENDING_GRID.pitchX * (id % ENDING_GRID.columns),
    y: ENDING_GRID.originY + ENDING_GRID.pitchY * Math.floor(id / ENDING_GRID.columns),
  };
}

/** Ending cell hit rectangle `[x, y, 12, 14]` (strict upper bounds per Approved ROP1-B136 (S08-01)). */
export function endingCellRect(id) {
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
export function endingCellHitRect(id, selectedId = null) {
  const base = endingCellRect(id);
  if (selectedId !== id) return base;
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
export function shiftTableUp(selected, count, columns) {
  assertTableGeometry(selected, count, columns);
  if (selected >= columns) return selected - columns;
  const rows = Math.ceil(count / columns);
  return Math.min(count - 1, selected + columns * (rows - 1));
}

export function shiftTableDown(selected, count, columns) {
  assertTableGeometry(selected, count, columns);
  if (selected < count - columns) return selected + columns;
  const rows = Math.ceil(count / columns);
  const wrapped = selected - columns * (rows - 1);
  return wrapped < 0 ? count - 1 : wrapped;
}

export function shiftTableHorizontal(selected, count, delta) {
  if (!Number.isInteger(selected) || selected < 0 || selected >= count) {
    throw new RangeError(`native-title-menu: table selection 0..${count - 1} required, got ${String(selected)}`);
  }
  if (!Number.isInteger(count) || count < 1) throw new RangeError('native-title-menu: table count must be >= 1');
  if (delta !== -1 && delta !== 1) throw new RangeError(`native-title-menu: horizontal delta must be -1 or 1, got ${String(delta)}`);
  return (((selected + delta) % count) + count) % count;
}

function assertTableGeometry(selected, count, columns) {
  if (!Number.isInteger(selected) || selected < 0 || selected >= count) {
    throw new RangeError(`native-title-menu: table selection 0..${count - 1} required, got ${String(selected)}`);
  }
  if (!Number.isInteger(count) || count < 1) throw new RangeError('native-title-menu: table count must be >= 1');
  if (!Number.isInteger(columns) || columns < 1) throw new RangeError('native-title-menu: table columns must be >= 1');
}

/**
 * Normalize + validate host checkpoint-preview metadata. Returns a frozen
 * `{ mapTitle, playtime, route }` or null when no valid checkpoint
 * exists. The host decides which of several web saves this preview
 * describes; malformed previews throw instead of entering the VM.
 */
export function normalizeCheckpointPreview(input) {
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
export function normalizeEndingSource(source) {
  if (typeof source === 'function') {
    const fn = source;
    return Object.freeze({
      isUnlocked(id) {
        assertEndingId(id, 24);
        return fn(id) === true;
      },
    });
  }
  if (source !== null && typeof source === 'object' && Array.isArray(source.endings)) {
    const bytes = source.endings;
    if (bytes.length !== 3) throw new TypeError('native-title-menu: profile endings must be 3 bytes');
    return Object.freeze({
      isUnlocked(id) {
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
    return Object.freeze({ isUnlocked: (id) => { assertEndingId(id, 24); return unlocked.has(id); } });
  }
  throw new TypeError('native-title-menu: ending source must be a predicate, profile-like, or id iterable');
}

function assertEndingId(id, count = ENDING_IDS.length) {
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
export function createNativeTitleMenu(options = {}) {
  const hasCheckpoint = options.hasCheckpoint === true;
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
  // Pack1 reads the actual MainFrame Process counter, not elapsed time or
  // the independently advancing title sprite. Legacy standalone/other-pack
  // callers retain their elapsed-time gate when no counter reader is supplied.
  const getProcessFrame = typeof options.getProcessFrame === 'function' ? options.getProcessFrame : null;
  const createdAt = typeof options.createdAt === 'number' && Number.isFinite(options.createdAt)
    ? options.createdAt
    : performance.now();
  const nowFn = typeof options.now === 'function' ? options.now : () => performance.now();
  // Loader-5 synthetic entries (backToTitle({ mainMenu: true })) bypass
  // the gate: native installs MenuFrame directly via LoadFrame_Finalize
  // 0x4d674-0x4d688, never through the gated TitleFrame_KeyPressed.
  let titleGateOpen = false;
  let titleBgmRequested = false;
  const titleInputOpen = () => {
    if (titleGateOpen) return true;
    if (!getProcessFrame) return nowFn() - createdAt >= TITLE_INPUT_GATE_MS;
    const frame = getProcessFrame();
    // Approved ROP1-B21 (S07-02): the APK recloses title input when gameFrame wraps past 1000 to 0..9; the port latches titleGateOpen once frame > 9.
    if (Number.isInteger(frame) && frame > 9) {
      titleGateOpen = true;
      return true;
    }
    return false;
  };

  // Opaque per-instance owner identity. Paint validity binds to this
  // reference plus the current revision, never to a serialized integer
  // alone: a replacement controller restarts its own revision count,
  // so integer equality across owners must not validate stale plans.
  const owner = Object.freeze({ kind: 'native-title-menu-owner' });

  let revision = 0;
  let generation = 0;
  const bump = () => { revision += 1; generation += 1; };

  // A key-created notice arms after its initiating task. A Render-created
  // notice arms after present; queued inputs then see the active popup.
  // Arming must not invalidate the frame that created the popup.
  let noticeArmed = false;
  let noticeArmPending = false;
  // MainFrame_setTouchPoint latches the full point until NewGameSub_Render.
  let pendingConfirmTouch = null;
  let confirmRenderInputs = null;
  let noticeConfirmation = null;
  let pendingNewTouch = null;
  let pendingMainTouch = null;
  let pendingEndingTouch = null;
  let paintIntent = null;
  // Approved ROP1-B289 (S08-03): the last actually painted main/new plan.
  // The Options/Help/ranking pages freeze the retained frame, so the host
  // correction reads this plan's own backdrop alpha (never the post-commit
  // stored counter, which MenuFrame_Render 0x52170 already advanced past
  // the dim draw at 11/13).
  let lastPaintedPlan = null;

  const initial = Object.freeze({
    owner,
    packId,
    view: 'title',
    mainSelected: 0,
    anim: 0,
    newSelected: hasCheckpoint ? 1 : 0,
    confirm: null,
    endingSelected: 0,
    endingDetail: null,
    hasCheckpoint,
    canNewCycle,
    revision,
    generation,
  });

  let current = initial;

  const snapshot = (draft) => {
    const next = Object.freeze({
      owner,
      packId,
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
    current = next;
    return next;
  };

  const edit = (mutate) => {
    const draft = {
      view: current.view,
      mainSelected: current.mainSelected,
      anim: current.anim,
      newSelected: current.newSelected,
      confirm: current.confirm,
      endingSelected: current.endingSelected,
      endingDetail: current.endingDetail,
      hasCheckpoint: current.hasCheckpoint,
      canNewCycle: current.canNewCycle,
      revision,
      generation,
    };
    mutate(draft);
    // A key that opens the popup retains MainFrame's point. PointXY on
    // NewGame (or any other owner) clears it instead (0x595c0/0x59f6c).
    if (draft.view !== 'confirm' && draft.view !== 'delete-notice') pendingConfirmTouch = null;
    if (draft.view !== 'new') pendingNewTouch = null;
    if (draft.view !== 'main') pendingMainTouch = null;
    // Opening detail installs AnyPointOK without clearing the grid's point.
    // Returning to the grid installs PointXY and clears it instead.
    if ((draft.view !== 'endings' && draft.view !== 'ending-detail')
      || (current.view === 'ending-detail' && draft.view !== 'ending-detail')) {
      pendingEndingTouch = null;
    }
    draft.revision = revision;
    draft.generation = generation;
    return snapshot(draft);
  };

  /** Fresh confirmation always offers exactly two options. */
  const openFreshConfirm = () => {
    // NewGameSub_SetElementFunc: initial 아니오(1) only when a
    // checkpoint exists AND this is fresh confirmation, else 예(0).
    const sel = hasCheckpoint ? 1 : 0;
    bump();
    const next = edit((draft) => {
      draft.view = 'confirm';
      draft.confirm = { kind: 'fresh', maxSel: 1, sel, hasFile: hasCheckpoint };
    });
    return { next, intent: null, changed: true };
  };

  const openContinueConfirm = () => {
    const maxSel = canNewCycle ? 2 : 1;
    bump();
    const next = edit((draft) => {
      draft.view = 'confirm';
      draft.confirm = { kind: 'continue', maxSel, sel: 0, hasFile: hasCheckpoint };
    });
    return { next, intent: null, changed: true };
  };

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
  const showDeleteNotice = (text, { deferArmUntilPaint = false } = {}) => {
    if (typeof text !== 'string' || text.length === 0) {
      throw new TypeError('native-title-menu: delete notice text must be a non-empty string');
    }
    noticeArmed = false;
    noticeArmPending = deferArmUntilPaint;
    noticeConfirmation = current.view === 'confirm' ? current.confirm
      : { kind: 'fresh', maxSel: 1, sel: 0, hasFile: true };
    bump();
    const next = edit((draft) => {
      draft.view = 'delete-notice';
      draft.confirm = { kind: 'delete-notice', text };
    });
    return { next, intent: null, changed: true };
  };

  /** Arm the mounted deletion notice for explicit acknowledgement. */
  const armDeleteNotice = () => {
    noticeArmed = true;
    noticeArmPending = false;
    return current;
  };

  /**
   * Bypass the title input gate for a synthetic loader-5 entry.
   * LoadFrame_Finalize 0x4d674-0x4d688 installs MenuFrame_SetElementFunc
   * directly (never through TitleFrame_KeyPressed 0x5e1e8), so the
   * host's backToTitle({ mainMenu: true }) synthetic dismissal is not
   * player input and must not be gated. No state change and no revision
   * bump: in-flight paints stay valid, the counter stays frozen.
   */
  const skipTitleGate = () => {
    titleGateOpen = true;
    return current;
  };

  const backToNew = (row) => {
    bump();
    const next = edit((draft) => {
      draft.view = 'new';
      draft.confirm = null;
      draft.newSelected = row;
    });
    return { next, intent: null, changed: true };
  };

  const pressMainOk = () => {
    // ElementPointXY clears the stored point when the selected owner opens.
    pendingMainTouch = null;
    const row = current.mainSelected;
    if (row === 0) {
      bump();
      const next = edit((draft) => {
        draft.view = 'new';
        draft.confirm = null;
        draft.newSelected = hasCheckpoint ? 1 : 0;
      });
      return { next, intent: null, changed: true };
    }
    if (row === 1) return { next: current, intent: Object.freeze({ type: 'open-options' }), changed: false };
    if (row === 2) return { next: current, intent: Object.freeze({ type: 'open-help' }), changed: false };
    if (row === 3) return { next: current, intent: Object.freeze({ type: 'open-ranking' }), changed: false };
    return { next: current, intent: Object.freeze({ type: 'exit-request' }), changed: false };
  };

  const pressNewOk = () => {
    const row = current.newSelected;
    if (row === 0) return openFreshConfirm();
    if (row === 1) return openContinueConfirm();
    bump();
    const next = edit((draft) => {
      draft.view = 'endings';
      draft.endingDetail = null;
      draft.endingSelected = 0;
    });
    return { next, intent: null, changed: true };
  };

  const pressConfirmOk = () => {
    const confirm = current.confirm;
    if (confirm.kind === 'fresh') {
      if (confirm.sel === 0) {
        const intent = Object.freeze({
          type: 'start-fresh',
          mapToLoad: MAP_TO_LOAD_FRESH,
          replacesCheckpoint: confirm.hasFile,
          deleteNotice: confirm.hasFile ? getRtcm(14) : null,
        });
        return { next: current, intent, changed: false };
      }
      return backToNew(0);
    }
    if (confirm.maxSel === 1) {
      const intent = Object.freeze({ type: 'start-continue', mapToLoad: MAP_TO_LOAD_CONTINUE });
      return { next: current, intent, changed: false };
    }
    if (confirm.sel === 0) {
      const intent = Object.freeze({ type: 'start-continue', mapToLoad: MAP_TO_LOAD_CONTINUE });
      return { next: current, intent, changed: false };
    }
    const intent = Object.freeze({ type: 'start-newcycle', mapToLoad: MAP_TO_LOAD_NEW_CYCLE });
    return { next: current, intent, changed: false };
  };

  const pressConfirmBack = () => backToNew(current.confirm.kind === 'fresh' ? 0 : 1);

  /** Deletion-notice acknowledgement: exactly one intent per armed input. */
  const pressDeleteNoticeOk = () => {
    if (!noticeArmed) return { next: current, intent: null, changed: false };
    const intent = Object.freeze({ type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH });
    return { next: current, intent, changed: false };
  };

  const pressEndingOk = () => {
    const id = current.endingSelected;
    if (endings.isUnlocked(id) !== true) return { next: current, intent: null, changed: false };
    bump();
    const next = edit((draft) => {
      draft.view = 'ending-detail';
      draft.endingDetail = { id };
    });
    return { next, intent: Object.freeze({ type: 'open-ending-detail', id }), changed: true };
  };

  const moveEnding = (key) => {
    // Exact native table navigation (shiftRow/getMaxLine/key_UpDownRow
    // with R=ceil(18/5)): vertical partial-row wrap, horizontal modulo.
    const count = ENDING_IDS.length;
    const columns = ENDING_GRID.columns;
    const selected = current.endingSelected;
    // Touch can select blank18/19. shiftRow still uses N18/C5, while
    // shiftCurSel reduces (selection+N-1) or (selection+1) modulo18.
    if (selected >= count) {
      const next = key === 'up' ? selected - columns
        : key === 'down' ? selected - columns * (Math.ceil(count / columns) - 1)
          : (selected + (key === 'left' ? count - 1 : 1)) % count;
      bump();
      return { next: edit((draft) => { draft.endingSelected = next; }), intent: null, changed: true };
    }
    const next = key === 'up'
      ? shiftTableUp(current.endingSelected, count, columns)
      : key === 'down'
        ? shiftTableDown(current.endingSelected, count, columns)
        : shiftTableHorizontal(current.endingSelected, count, key === 'left' ? -1 : 1);
    if (next === current.endingSelected) return { next: current, intent: null, changed: false };
    bump();
    return { next: edit((draft) => { draft.endingSelected = next; }), intent: null, changed: true };
  };

  // Loader4 installs MenuFrame in its next Process; the host can retain
  // TitleFrame's picture/controls while that null-input owner is pending.
  const completeTitleDismiss = () => {
    if (current.view !== 'title') return { next: current, intent: null, changed: false };
    bump();
    const next = edit((draft) => { draft.view = 'main'; draft.mainSelected = 0; draft.anim = 0; });
    return { next, intent: null, changed: true };
  };
  const dismissTitle = () => {
    const result = options.deferTitleDismiss === true
      ? { next: current, changed: false }
      : completeTitleDismiss();
    return { ...result, intent: Object.freeze({ type: 'title-dismissed' }) };
  };

  const pressKey = (key) => {
    const action = (typeof key === 'string' || typeof key === 'number') && Object.hasOwn(KEY_TO_ACTION, key) ? KEY_TO_ACTION[key] : key;
    assertKey(action);
    if (confirmRenderInputs) {
      confirmRenderInputs.push({ key: action });
      return { next: current, intent: null, changed: false };
    }
    const view = current.view;
    if (view === 'delete-notice' && options.deferConfirmTouch === true) return pressDeleteNoticeOk();
    if (action === 'any') {
      // TitleFrame_KeyPressed 0x5e1e8 ignores the key value and advances
      // on any key after the counter gate (0x5e1f0-0x5e204, 0x5e208-0x5e230);
      // every other view keeps its exact mapping (changed:false).
      if (view !== 'title') return { next: current, intent: null, changed: false };
      if (!titleInputOpen()) return { next: current, intent: null, changed: false };
      return dismissTitle();
    }
    if (view === 'title') {
      // Gated dismissal (TitleFrame_KeyPressed 0x5e1f0-0x5e204 returns
      // while the handoff-zeroed counter is <= 9): early keys/taps are
      // inert, never queued or coalesced.
      if (!titleInputOpen()) return { next: current, intent: null, changed: false };
      return dismissTitle();
    }
    if (view === 'main') {
      if (action === 'up' || action === 'down') {
        const delta = action === 'up' ? -1 : 1;
        bump();
        const next = edit((draft) => {
          draft.mainSelected = (((draft.mainSelected + delta) % 5) + 5) % 5;
          draft.anim = 0;
        });
        return { next, intent: null, changed: true };
      }
      if (action === 'ok') return pressMainOk();
      // Main CLR/back has no native branch; left/right ignored.
      return { next: current, intent: null, changed: false };
    }
    if (view === 'new') {
      if (action === 'up' || action === 'down') {
        const delta = action === 'up' ? -1 : 1;
        bump();
        const next = edit((draft) => {
          draft.newSelected = (((draft.newSelected + delta) % 3) + 3) % 3;
          draft.anim = 0;
        });
        return { next, intent: null, changed: true };
      }
      if (action === 'ok') return pressNewOk();
      if (action === 'back') {
        bump();
        const next = edit((draft) => { draft.view = 'main'; draft.confirm = null; });
        return { next, intent: null, changed: true };
      }
      return { next: current, intent: null, changed: false };
    }
    if (view === 'confirm') {
      const confirm = current.confirm;
      if (confirm.kind === 'fresh') {
        if (action === 'left' || action === 'right') {
          bump();
          const next = edit((draft) => { draft.confirm = { ...draft.confirm, sel: draft.confirm.sel === 0 ? 1 : 0 }; });
          return { next, intent: null, changed: true };
        }
        if (action === 'ok') return pressConfirmOk();
        if (action === 'back') return pressConfirmBack();
        return { next: current, intent: null, changed: false };
      }
      if (confirm.maxSel === 2 && (action === 'up' || action === 'down')) {
        bump();
        const next = edit((draft) => { draft.confirm = { ...draft.confirm, sel: draft.confirm.sel === 0 ? 1 : 0 }; });
        return { next, intent: null, changed: true };
      }
      if (action === 'ok') return pressConfirmOk();
      if (action === 'back') return pressConfirmBack();
      return { next: current, intent: null, changed: false };
    }
    if (view === 'delete-notice') {
      // Native delete-popup acknowledgement (`NewGameSub_keyPressDelete`
      // runs before key inspection): the NEXT delivered key of any kind —
      // ok, back, arrows — acknowledges and schedules loader6. Only the
      // armed notice answers; the confirming input already in flight
      // never does.
      return pressDeleteNoticeOk();
    }
    if (view === 'endings') {
      if (action === 'up' || action === 'down' || action === 'left' || action === 'right') return moveEnding(action);
      if (action === 'ok') return pressEndingOk();
      if (action === 'back') return backToNew(2);
      return { next: current, intent: null, changed: false };
    }
    if (view === 'ending-detail') {
      if (action === 'ok' || action === 'back') {
        bump();
        const next = edit((draft) => { draft.view = 'endings'; draft.endingDetail = null; });
        return { next, intent: null, changed: true };
      }
      return { next: current, intent: null, changed: false };
    }
    return { next: current, intent: null, changed: false };
  };

  const selectOrConfirm = (isSelected, select, confirm) => (isSelected ? confirm() : select());

  // Approved ROP1-B136 (S08-01): strict upper bounds on MenuFrame/NewGame row zones.
  // Approved ROP1-B213 (S05-T06): the selected row's painted label tail is
  // tested first with the union band; the other rows stay native.
  const newTouchRow = (x, y) => {
    if (packId === 1 && pointInRect(x, y, NEW_SELECTED_TOUCH_RECTS[current.newSelected])) return current.newSelected;
    return NEW_TOUCH_RECTS.findIndex((rect) => pointInRect(x, y, rect));
  };
  const mainTouchRow = (x, y) => {
    if (packId === 1 && pointInRect(x, y, MAIN_SELECTED_TOUCH_RECTS[current.mainSelected])) return current.mainSelected;
    return MAIN_TOUCH_RECTS.findIndex((rect) => pointInRect(x, y, rect));
  };

  const applyMainTouch = (x, y) => {
    const row = mainTouchRow(x, y);
    if (row < 0) return { next: current, intent: null, changed: false };
    if (current.mainSelected === row) return pressMainOk();
    bump();
    // Approved ROP1-B243 (S07-02): the APK's touch row change keeps _mainSprite+0xc (Menu_ProcessTouchMenuList 0x51cf8), so the new row starts mid-cycle; pack 1 restarts it to 0 like the key path.
    const next = edit((draft) => { draft.mainSelected = row; if (packId === 1) draft.anim = 0; });
    return { next, intent: null, changed: true };
  };

  const applyNewTouch = (x, y) => {
    if (pointInRect(x, y, CANCEL_TOUCH_RECT)) {
      bump();
      const next = edit((draft) => { draft.view = 'main'; draft.confirm = null; });
      return { next, intent: null, changed: true };
    }
    const row = newTouchRow(x, y);
    if (row < 0) return { next: current, intent: null, changed: false };
    if (current.newSelected === row) return pressNewOk();
    bump();
    // Approved ROP1-B243 (S07-02): the APK's touch row change keeps _mainSprite+0xc (Menu_ProcessTouchMenuList 0x51cf8), so the new row starts mid-cycle; pack 1 restarts it to 0 like the key path.
    const next = edit((draft) => { draft.newSelected = row; if (packId === 1) draft.anim = 0; });
    return { next, intent: null, changed: true };
  };

  const applyEndingTouch = (x, y) => {
    if (pointInRect(x, y, CANCEL_TOUCH_RECT)) return pressKey('back');
    const id = endingIdAtPoint(x, y, current.endingSelected, packId);
    if (id === null) return { next: current, intent: null, changed: false };
    if (current.endingSelected === id) return pressKey('ok');
    bump();
    const next = edit((draft) => { draft.endingSelected = id; });
    return { next, intent: null, changed: true };
  };

  const applyConfirmTouch = (x, y) => {
    if (current.view === 'delete-notice') return pressDeleteNoticeOk();
    // Approved ROP1-B136 (S08-01): strict upper bounds on cancel and fresh/continue confirmation zones.
    if (pointInRect(x, y, CANCEL_TOUCH_RECT)) return pressConfirmBack();
    const confirm = current.confirm;
    const rects = confirm.kind === 'fresh'
      ? FRESH_TOUCH_RECTS.map((rect, index) => ({ index, rect }))
      : continueTouchRects(confirm, packId);
    const hit = rects.find(entry => pointInRect(x, y, entry.rect));
    if (!hit) return { next: current, intent: null, changed: false };
    if (confirm.sel === hit.index || (confirm.kind === 'continue' && confirm.maxSel === 1)) return pressConfirmOk();
    bump();
    return { next: edit(draft => { draft.confirm = { ...draft.confirm, sel: hit.index }; }), intent: null, changed: true };
  };

  /** NewGameSub_Render 0x599cc/0x59c58 consumes XY before drawing options.
   * Keep its entered confirmation picture even when that point swaps owners.
   * The host presents this frame before executing any returned loader intent. */
  const beginConfirmRender = () => {
    if (options.deferConfirmTouch !== true || !pendingConfirmTouch || pendingConfirmTouch.x < 0
      || (current.view !== 'confirm' && current.view !== 'delete-notice')) return null;
    const entered = current, point = pendingConfirmTouch;
    pendingConfirmTouch = null;
    confirmRenderInputs = [];
    const result = applyConfirmTouch(point.x, point.y);
    let state = current;
    if (entered.view === 'delete-notice' && result.intent) {
      // 0x59750..0x59768 closes the popup before the same Render's option draw.
      state = Object.freeze({ ...current, view: 'confirm', confirm: noticeConfirmation, afterDeleteNotice: true });
    } else if (current.view !== entered.view) {
      // Approved ROP1-B260 (S07-01): NewGame_SetElementFunc 0x59f28..0x59f30 stores _iMaxSel=1
      // during the cancel and the still-running NewGameSub_Render re-reads it at 0x59c60, so the
      // APK's retiring cancel frame collapses to the one-option layout 0x59c94..0x59cf8; the
      // pack-1 port keeps the entered confirmation layout for that frame and the submenu follows.
      const retiredConfirm = packId === 1
        ? entered.confirm
        : Object.freeze({ ...entered.confirm, maxSel: 1 });
      state = Object.freeze({ ...entered, ...paintIdentity(), generation, confirm: retiredConfirm });
    }
    return { state, intent: result.intent };
  };

  const endConfirmRender = () => {
    const inputs = confirmRenderInputs ?? [];
    confirmRenderInputs = null;
    return inputs;
  };

  const touch = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new TypeError('native-title-menu: touch coordinates must be finite');
    }
    if (confirmRenderInputs) {
      confirmRenderInputs.push({ x, y });
      return { next: current, intent: null, changed: false };
    }
    const view = current.view;
    if ((view === 'confirm' || view === 'delete-notice') && options.deferConfirmTouch === true) {
      // MainFrame_setTouchPoint 0x4df1c..0x4df34 keeps a stored point only while X>0.
      // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
      if (pendingConfirmTouch?.x >= 0) return { next: current, intent: null, changed: false };
      pendingConfirmTouch = { x, y };
      bump();
      return { next: edit(() => {}), intent: null, changed: false };
    }
    if (view === 'endings' && options.deferEndingMenuTouch === true) {
      // EndMenu_Render consumes the stored point after any intervening keys.
      // A locked-cell OK leaves it pending; detail inherits the grid point.
      // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
      if (pendingEndingTouch?.x >= 0) return { next: current, intent: null, changed: false };
      pendingEndingTouch = { x, y };
      bump();
      return { next: edit(() => {}), intent: null, changed: false };
    }
    if (view === 'main' && options.deferMainMenuTouch === true) {
      // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
      if (pendingMainTouch?.x >= 0) return { next: current, intent: null, changed: false };
      pendingMainTouch = { x, y };
      bump();
      return { next: edit(() => {}), intent: null, changed: false };
    }
    if (view === 'new' && options.deferNewMenuTouch === true) {
      // Approved ROP1-B20 (S06-07): the APK replaces pending X=0; the port keeps the first X>=0 point.
      if (pendingNewTouch?.x >= 0) return { next: current, intent: null, changed: false };
      pendingNewTouch = { x, y };
      // The stored point changes the next NewGame_Render. Retire any plan
      // made before that receipt.
      bump();
      return { next: edit(() => {}), intent: null, changed: false };
    }
    if (view === 'title') {
      // Same handoff gate as keys (MainFrame_PressAnyPointOK 0x4daf0
      // reaches the TitleFrame_KeyPressed counter gate 0x5e1f0-0x5e204).
      if (!titleInputOpen()) return { next: current, intent: null, changed: false };
      return dismissTitle();
    }
    if (view === 'main') {
      return applyMainTouch(x, y);
    }
    if (view === 'new') return applyNewTouch(x, y);
    if (view === 'confirm') {
      const confirm = current.confirm;
      // Approved ROP1-B136 (S08-01): strict upper bounds on cancel and fresh/continue confirmation zones.
      if (pointInRect(x, y, CANCEL_TOUCH_RECT)) {
        return pressConfirmBack();
      }
      if (confirm.kind === 'fresh') {
        for (let i = 0; i < FRESH_TOUCH_RECTS.length; i++) {
          if (pointInRect(x, y, FRESH_TOUCH_RECTS[i])) {
            return selectOrConfirm(
              confirm.sel === i,
              () => {
                bump();
                const next = edit((draft) => { draft.confirm = { ...draft.confirm, sel: i }; });
                return { next, intent: null, changed: true };
              },
              () => pressConfirmOk(),
            );
          }
        }
        return { next: current, intent: null, changed: false };
      }
      for (const entry of continueTouchRects(confirm, packId)) {
        if (!pointInRect(x, y, entry.rect)) continue;
        if (confirm.maxSel !== 2) return pressConfirmOk();
        return selectOrConfirm(
          confirm.sel === entry.index,
          () => {
            bump();
            const next = edit((draft) => { draft.confirm = { ...draft.confirm, sel: entry.index }; });
            return { next, intent: null, changed: true };
          },
          () => pressConfirmOk(),
        );
      }
      return { next: current, intent: null, changed: false };
    }
    if (view === 'delete-notice') {
      // Native delete-popup acknowledgement (`NewGameSub_checkTouchPoint`
      // calls `NewGameSub_keyPressDelete` before any coordinate test):
      // the next delivered game-frame touch anywhere acknowledges.
      // Points outside the canvas (page margins) are not native surface.
      const [sx, sy, sw, sh] = DELETE_NOTICE_SURFACE;
      if (x >= sx && x <= sx + sw && y >= sy && y <= sy + sh) return pressDeleteNoticeOk();
      return { next: current, intent: null, changed: false };
    }
    if (view === 'endings') return applyEndingTouch(x, y);
    if (view === 'ending-detail') {
      // Any-point touch acts as detail OK in native ending detail.
      bump();
      const next = edit((draft) => { draft.view = 'endings'; draft.endingDetail = null; });
      return { next, intent: null, changed: true };
    }
    return { next: current, intent: null, changed: false };
  };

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
  const commitPaint = (plan) => {
    if (!plan || plan.owner !== owner || plan.revision !== revision) return current;
    // Approved ROP1-B289 (S08-03): record the frame that is actually being
    // retained, for the Options/Help/ranking full-alpha correction. Only
    // real main/new plans (with ops) describe a retained frame; stale or
    // op-less plans never overwrite it.
    if ((plan.view === 'main' || plan.view === 'new') && plan.ops && plan.ops[1]) lastPaintedPlan = plan;
    // Retain a Render-created notice's pending arm across failed/stale web
    // preflights. Only its first successfully presented current plan arms it.
    if (plan.view === 'delete-notice' && noticeArmPending) armDeleteNotice();
    if ((plan.view === 'endings' || plan.view === 'ending-detail') && pendingEndingTouch) {
      const point = pendingEndingTouch;
      pendingEndingTouch = null;
      paintIntent = applyEndingTouch(point.x, point.y).intent;
      // Detail also calls EndMenu_Render before drawing its own fixed text ID.
    }
    if (plan.view === 'main' && pendingMainTouch) {
      const point = pendingMainTouch;
      pendingMainTouch = null;
      paintIntent = applyMainTouch(point.x, point.y).intent;
      // MenuFrame_Render finishes drawing its rows and advancing the label
      // even when the point installs a different owner.
    }
    if (plan.view === 'new' && pendingNewTouch) {
      const point = pendingNewTouch;
      pendingNewTouch = null;
      applyNewTouch(point.x, point.y);
      // The entered NewGame_Render still draws and advances its label
      // counter even when this point installs Main or a confirmation.
    }
    if (plan.view !== 'main' && plan.view !== 'new') return current;
    bump();
    return edit((draft) => { draft.anim = nextAnimValue(draft.anim); });
  };

  /** True while `plan` is the current owner's current revision. */
  const isCurrentPlan = (plan) => Boolean(plan) && plan.owner === owner && plan.revision === revision;

  /** Current paint identity for guarded paints: opaque owner + revision. */
  const paintIdentity = () => ({ owner, revision });

  /** Invalidate pending paints (close/reopen ownership change). */
  const invalidate = () => {
    // Approved ROP1-B289 (S08-03): the previous owner's retained frame is
    // not a frame this owner drew; the next main/new commit re-records it.
    lastPaintedPlan = null;
    bump();
    return edit(() => {});
  };

  return {
    get state() { return current; },
    get isConfirmRenderActive() { return confirmRenderInputs !== null; },
    get newCancelPending() {
      return current.view === 'new' && pendingNewTouch !== null
        && pointInRect(pendingNewTouch.x, pendingNewTouch.y, CANCEL_TOUCH_RECT);
    },
    get paintState() {
      if ((current.view === 'endings' || current.view === 'ending-detail') && pendingEndingTouch) {
        const id = endingIdAtPoint(pendingEndingTouch.x, pendingEndingTouch.y, current.endingSelected, packId);
        if (id !== null && id !== current.endingSelected) {
          return Object.freeze({ ...current, endingSelected: id });
        }
      }
      if (current.view === 'main' && pendingMainTouch) {
        const row = mainTouchRow(pendingMainTouch.x, pendingMainTouch.y);
        if (row >= 0 && row !== current.mainSelected) {
          // Approved ROP1-B243 (S07-02): pack 1 restarts the label counter on a touch row change,
          // so the consuming paint already draws the new row at frame 0 over the full-alpha backdrop.
          if (packId === 1) return Object.freeze({ ...current, mainSelected: row, anim: 0 });
          return Object.freeze({ ...current, mainSelected: row });
        }
      }
      if (current.view === 'new' && pendingNewTouch) {
        // NewGame_Render consumes the point before drawing its own rows.
        // Project the changed selection, retaining the entered render view;
        // the corresponding owner transition commits with that exact paint.
        const row = newTouchRow(pendingNewTouch.x, pendingNewTouch.y);
        if (row >= 0 && row !== current.newSelected) {
          // Approved ROP1-B243 (S07-02): pack 1 restarts the label counter on a touch row change,
          // so the consuming paint already draws the new row at frame 0 over the full-alpha backdrop.
          if (packId === 1) return Object.freeze({ ...current, newSelected: row, anim: 0 });
          return Object.freeze({ ...current, newSelected: row });
        }
      }
      return current;
    },
    get owner() { return owner; },
    get checkpointPreview() { return checkpointPreview; },
    get endings() { return endings; },
    get lastPaintedPlan() { return lastPaintedPlan; },
    consumeTitleBgmRequest() {
      if (current.view !== 'title' || titleBgmRequested) return false;
      titleBgmRequested = true;
      return true;
    },
    pressKey,
    touch,
    beginConfirmRender,
    endConfirmRender,
    commitPaint,
    consumePaintIntent() {
      const intent = paintIntent;
      paintIntent = null;
      return intent;
    },
    isCurrentPlan,
    paintIdentity,
    invalidate,
    showDeleteNotice,
    armDeleteNotice,
    skipTitleGate,
    completeTitleDismiss,
    /**
     * Gate probe for the host/test drivers. Pack 1 latches open the
     * first time this read observes a Process counter above 9
     * (Approved ROP1-B21 / S07-02); a later wrap to 0..9 stays open.
     * Legacy callers without a counter use the elapsed-time gate.
     * skipTitleGate bypasses the gate. Input still flows only through
     * pressKey and touch.
     */
    isTitleInputOpen: () => titleInputOpen(),
  };
}

/** Native stored-counter step: drawn frames 0..12 then 0; the stored
 * counter can read 13 immediately before the wrap. */
export function nextAnimValue(stored) {
  if (!Number.isInteger(stored) || stored < 0 || stored > 13) {
    throw new RangeError(`native-title-menu: anim counter 0..13 required, got ${String(stored)}`);
  }
  const drawn = stored > 12 ? 0 : stored;
  return drawn + 1;
}

/** Frame actually drawn for a stored counter (out-of-range draws 0). */
export function animDrawFrame(stored) {
  if (!Number.isInteger(stored) || stored < 0 || stored > 13) {
    throw new RangeError(`native-title-menu: anim counter 0..13 required, got ${String(stored)}`);
  }
  return stored > 12 ? 0 : stored;
}

/** Table selection at a logical point, or null. Strict 12x14 cells
 * (Approved ROP1-B136 (S08-01)) at pitch22x20 are restricted to the actual ending count.
 * Approved ROP1-B219 (S05-T12): the selected cell is tested first with its
 * painted cursor mark union. */
export function endingIdAtPoint(x, y, selectedId = null, packId = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (packId === 1 && Number.isInteger(selectedId) && selectedId >= 0 && selectedId < ENDING_GRID.count
    && pointInRect(x, y, endingCellHitRect(selectedId, selectedId))) {
    return selectedId;
  }
  const dx = x - ENDING_GRID.originX;
  const dy = y - ENDING_GRID.originY;
  if (dx < 0 || dy < 0) return null;
  const col = Math.floor(dx / ENDING_GRID.pitchX);
  const row = Math.floor(dy / ENDING_GRID.pitchY);
  if (col < 0 || col >= ENDING_GRID.columns || row >= Math.ceil(ENDING_GRID.count / ENDING_GRID.columns)) return null;
  const id = row * ENDING_GRID.columns + col;
  // Approved ROP1-B62 (S17-05): APK selects empty cells18/19; accept only the eighteen actual endings.
  if (id >= ENDING_GRID.count) return null;
  // Approved ROP1-B136 (S08-01): EndMenu_checkTouchPoint 0x4c07c / Menu_ProcessTouchTable 0x51d30 is inclusive in the APK; the port uses strict upper bounds.
  const rect = [ENDING_GRID.originX + col * ENDING_GRID.pitchX,
    ENDING_GRID.originY + row * ENDING_GRID.pitchY, ENDING_GRID.cellW, ENDING_GRID.cellH];
  return pointInRect(x, y, rect) ? id : null;
}

/**
 * Pure ending-grid model over immutable inputs. `catalogReader` is an
 * optional `{ title(id), outline(id) }` pair; locked ids are NEVER
 * passed to it, so locked title/outline/details cannot leak through
 * this model. Navigation follows the exact native table rules
 * (`shiftTableUp/Down/Horizontal`); there is no detail pagination in
 * these handlers.
 */
export function describeEndingGrid(state, endings, catalogReader = null) {
  if (!state || (state.view !== 'endings' && state.view !== 'ending-detail')) {
    throw new TypeError('native-title-menu: ending grid requires an endings state');
  }
  const cells = ENDING_IDS.map((id) => {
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
    ?? { id: state.endingSelected, unlocked: endings.isUnlocked(state.endingSelected) === true };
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
export function describeEndingDetail(id, endings, catalogReader) {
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
export function selectionSignature(state) {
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
export function selectedControlId(state) {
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
function endingCellLabel(id, endings, catalogReader) {
  if (endings && endings.isUnlocked(id) === true) {
    if (catalogReader && typeof catalogReader.title === 'function') {
      try {
        const title = catalogReader.title(id);
        if (typeof title === 'string' && title.length > 0) return title;
      } catch { /* fall through to the raw id name */ }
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
 * text; packs 2-6 pass neither and keep the raw id names. */
export function describeControls(state, endings = null, catalogReader = null) {
  if (!state || typeof state.view !== 'string') throw new TypeError('native-title-menu: state required');
  const controls = [];
  if (state.view === 'title') {
    controls.push({
      id: 'title-any',
      // S07-01: pack-1 names the dismiss with the drawn TitleFrame prompt (TITLE_PROMPT in src/render/title.js); packs 2-6 keep the old sentence.
      label: (state.packId ?? 1) === 1 ? '계속 하시려면 화면을 터치해주세요!' : '타이틀: 계속하려면 활성화',
      rect: [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT],
      role: 'button',
    });
    return Object.freeze(controls);
  }
  if (state.view === 'main') {
    MAIN_ROW_SEQS.forEach((seq, i) => {
      controls.push({
        id: `main-${i}`,
        label: MENU_ART_LABELS[seq],
        // Approved ROP1-B213 (S05-T06): the selected row shares the union band
        // with mainTouchRow.
        rect: (state.packId ?? 1) === 1 && i === state.mainSelected
          ? MAIN_SELECTED_TOUCH_RECTS[i] : MAIN_TOUCH_RECTS[i],
        role: 'button',
      });
    });
    return Object.freeze(controls);
  }
  if (state.view === 'new') {
    NEW_ROW_SEQS.forEach((seq, i) => {
      controls.push({
        id: `new-${i}`,
        label: MENU_ART_LABELS[seq],
        // Approved ROP1-B213 (S05-T06): selected-row union band.
        rect: (state.packId ?? 1) === 1 && i === state.newSelected
          ? NEW_SELECTED_TOUCH_RECTS[i] : NEW_TOUCH_RECTS[i],
        role: 'button',
      });
    });
    controls.push({ id: 'cancel', label: '취소', rect: CANCEL_TOUCH_RECT, role: 'button' });
    return Object.freeze(controls);
  }
  if (state.view === 'confirm') {
    const confirm = state.confirm;
    if (confirm.kind === 'fresh') {
      [0, 1].forEach((i) => {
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
      const labels = [confirm.hasFile || (state.packId ?? 1) !== 1 ? '이어하기' : 'OK', '2회차 재도전'];
      for (const entry of continueTouchRects(confirm, state.packId ?? 1).slice().sort((a, b) => a.index - b.index)) {
        controls.push({ id: `continue-${entry.index}`, label: labels[entry.index], rect: entry.rect, role: 'button' });
      }
    }
    controls.push({ id: 'cancel', label: '취소', rect: CANCEL_TOUCH_RECT, role: 'button' });
    return Object.freeze(controls);
  }
  if (state.view === 'endings') {
    for (const id of ENDING_IDS) {
      // Approved ROP1-B219 (S05-T12): the mounted selected ending cell shares
      // the mark union used by endingIdAtPoint.
      const rect = (state.packId ?? 1) === 1
        ? endingCellHitRect(id, state.endingSelected)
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
  if (state.view === 'ending-detail') {
    controls.push({
      id: 'ending-detail-ok',
      // S07-01: pack-1 uses the sibling dismiss convention '닫기' (native-secondary-menu.js detail mounts); packs 2-6 keep the old sentence.
      label: (state.packId ?? 1) === 1 ? '닫기' : '확인: 엔딩 목록으로',
      rect: [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT],
      role: 'button',
    });
    return Object.freeze(controls);
  }
  if (state.view === 'delete-notice') {
    // One transparent acknowledgement control over the whole game frame
    // (the canvas owns the visible popup art). No cancel and no option
    // rows: the next delivered game-frame input acknowledges.
    controls.push({
      id: 'fresh-delete-ok',
      label: state.confirm?.text ?? getRtcm(14),
      rect: [...DELETE_NOTICE_SURFACE],
      role: 'button',
    });
    return Object.freeze(controls);
  }
  return Object.freeze(controls);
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
export function keyForEvent(event, pack1CodeKeys = false) {
  if (!event) return null;
  const rawKey = typeof event === 'string' ? event
    : typeof event === 'number' ? String(event)
      : event.key;
  if (pack1CodeKeys === true && typeof event === 'object' && rawKey !== '*' && rawKey !== '#') {
    // S22-K01 rule (1): literal '*'/'#' are the phone's * and # keys on
    // key-down (Shift+8/Shift+3); every other shifted digit is its digit.
    const code = typeof event.code === 'string' ? event.code : '';
    const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
    if (digit && Object.hasOwn(KEY_TO_ACTION, digit[1])) return KEY_TO_ACTION[digit[1]];
  }
  if (rawKey !== undefined && Object.hasOwn(KEY_TO_ACTION, rawKey)) return KEY_TO_ACTION[rawKey];
  if (typeof rawKey !== 'string' || rawKey.length === 0) return null;
  if (rawKey === 'Shift' || rawKey === 'Control' || rawKey === 'Alt' || rawKey === 'Meta') return null;
  return 'any';
}

/**
 * Native DOM keys that reach the delete-popup adapter before ordinary
 * title routing. Pack 1 opts into every key accepted by keyForEvent; this
 * base set remains for Packs 2-6. Callers keep their input guards.
 */
export function isNativeDeleteNoticeKey(event) {
  const key = event?.key;
  return key === '1' || key === '3' || key === '7' || key === '9' || key === '0' || key === '*' || key === '#';
}

/**
 * True when a keydown target natively activates on Enter/Space
 * (focused button/link). Such events must keep native activation and
 * must not ALSO route the owner's selected-row action.
 */
export function isNativeActivatableTarget(target) {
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
export function isEditingTarget(target) {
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
export function mountNativeTitleMenu(doc, container, controller, hooks = {}) {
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
  // S15-02: the ending cells are named from the footer text (the
  // controller's own ending source plus the host catalog reader).
  const controlsFor = (state) => describeControls(
    state, controller.endings ?? null, endingCatalogReader ?? null,
  );
  const suspended = () => (typeof isSuspended === 'function' ? isSuspended() === true : false);

  const stage = doc.createElement('div');
  stage.setAttribute('data-native-title-menu', 'stage');
  // S07-01: pack-1 exposes no menu role/label sentence (native frames draw no such heading); packs 2-6 keep role=menu aria-label='타이틀 메뉴'.
  if ((controller.state?.packId ?? 1) !== 1) {
    stage.setAttribute('role', 'menu');
    stage.setAttribute('aria-label', '타이틀 메뉴');
  }
  if (stage.style) {
    // Shared logical 240x400 projection: the stage fills the stretched
    // layer (100%) so children track the displayed canvas on
    // resize/fullscreen/mobile. Native art coordinates are untouched.
    styleLogicalStage(stage);
    if (nativePointerCoordinates) stage.style.pointerEvents = 'auto';
  }
  container.append(stage);

  /**
   * Observable gate flag for the host/test drivers
   * (`data-title-gate="open|closed"` on the stage). The wall-clock
   * gate is read from the controller. Pack1's host refreshes this hint
   * after each Process without rebuilding controls; the one-shot timer
   * retains legacy elapsed-time observation for other callers. It never
   * opens a Process-gated controller merely because time elapsed. The
   * controller still drops early title input; drivers wait on this
   * flag with a bounded poll instead of tapping blindly. No shortcut,
   * no oracle change.
   */
  const syncTitleGateAttr = () => {
    let open = true;
    try {
      open = typeof controller.isTitleInputOpen === 'function'
        ? controller.isTitleInputOpen() === true
        : true;
    } catch {
      open = true;
    }
    try {
      stage.setAttribute('data-title-gate', open ? 'open' : 'closed');
    } catch { /* attribute hint is best-effort */ }
  };
  syncTitleGateAttr();
  let titleGateTimer = null;
  try {
    titleGateTimer = setTimeout(syncTitleGateAttr, TITLE_INPUT_GATE_MS);
  } catch {
    titleGateTimer = null;
  }

  let lastView = controller.state.view;
  const emit = (result, fromKey = false) => {
    const previousView = lastView;
    if (result.intent && typeof onIntent === 'function') onIntent(result.intent);
    if (result.changed && typeof onChange === 'function') onChange(result.next, previousView, fromKey);
    refresh();
  };

  // Selection signature at the last rebuild; drives selection-aware
  // focus in refresh().
  let lastSignature = selectionSignature(controller.state);

  const press = nativePointerPress ? createNativeMenuPress(stage,
    (x, y) => emit(controller.touch(x, y)), {
      isSuspended: suspended, onActivate: onNativePointerPress,
      // Approved ROP1-B85 (S12-R3-04): the APK keeps a float touch margin above a truncated ending grid; the port draws and hits that grid from the same float margin.
      pointForEvent,
    }) : null;

  const activateRect = (rect, event = null) => {
    if (press?.swallowClick(event)) return;
    if (suspended()) return; // inert leaf ownership: no background action
    // Approved ROP1-B136 (S08-01): strict upper bounds give shared x=120 to option 1 (No).
    const point = nativePointerCoordinates ? logicalPointForEvent(event, stage) : null;
    const cx = point?.x ?? rect[0] + rect[2] / 2;
    const cy = point?.y ?? rect[1] + rect[3] / 2;
    emit(controller.touch(cx, cy));
  };

  const onStageClick = (event) => {
    if (press?.swallowClick(event)) return;
    if (!nativePointerCoordinates || suspended() || event.target !== stage) return;
    // Approved ROP1-B136 (S08-01): strict upper bounds reject each row's bottom edge.
    const point = logicalPointForEvent(event, stage);
    if (point) emit(controller.touch(point.x, point.y));
  };

  const onKeyDown = (event) => {
    // Suspended (a nogame secondary leaf owns input): the underlying
    // title controls handle nothing and stop nothing, so the host
    // routes the key to the topmost secondary exactly once. Consuming
    // here first would both move the background selection AND fire the
    // leaf action for the same key.
    if (suspended()) return;
    if (!event || event.defaultPrevented === true) return;
    if (event.isComposing === true) return;
    if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return;
    if (isEditingTarget(event.target)) return;
    const action = keyForEvent(event, pack1CodeKeys);
    if (action === null) return; // modifiers only; chords/editing/composition guarded above
    if (nativeOkKey === true && action === 'ok') {
      // NewGame_KeyPressed 0x5a300..0x5a360 installs the confirmation in
      // this key event. Focus, Space and repeats must not turn OK into touch.
      event.preventDefault?.();
      event.stopPropagation?.();
      onNativeMainEnter?.(event);
      emit(controller.pressKey('ok'), true);
      return;
    }
    if (controller.isConfirmRenderActive) {
      // MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..
      // 0x3d5b4) queues only a key whose toWipiKey 0x3d634 result is
      // nonzero. A browser-only key resolves to the 'any' wildcard; it must
      // not enter the confirm-render FIFO, because that FIFO replays after
      // NewGameSub_Render and the freshly painted delete notice consumes the
      // next delivered key (NewGameSub_keyPressDelete 0x596fc, no key test).
      if (pack1DeleteNoticeAnyKey === true && action === 'any'
        && !isPhoneKeyEvent(event)) return;
      event.preventDefault?.();
      event.stopPropagation?.();
      emit(controller.pressKey(action), true);
      return;
    }
    // Pack 1's native delete helper runs before the key switch, so every
    // forwarded phone key acknowledges the armed notice. MainActivity
    // dispatchKeyEvent 0x3d574 queues only keys whose toWipiKey 0x3d634 is
    // nonzero; an unmapped browser key never reaches this owner.
    if (controller.state.view === 'delete-notice') {
      if (pack1DeleteNoticeAnyKey === true) {
        if (!isPhoneKeyEvent(event)) return;
        if (event.repeat === true) return;
        if ((event.key === 'Enter' || event.key === ' ') && isNativeActivatableTarget(event.target)) return;
      } else if (!isNativeDeleteNoticeKey(event)) return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (typeof event.stopPropagation === 'function') event.stopPropagation();
      emit(controller.pressKey('ok'), true);
      return;
    }
    // Title wildcard: only the title view consumes 'any' (any-key
    // dismiss per TitleFrame_KeyPressed 0x5e1e8). Everywhere else the
    // key stays untouched (no prevent, no routing), exactly like the
    // old null drop. Pack 1 still drops browser-only aliases: toWipiKey
    // 0x3d634 never forwards them, so they must not dismiss the splash.
    // Phone keys that map to 'any' (0/1/3/7/9/*/#) still do. Packs 2-6
    // keep the wildcard (pack1DeleteNoticeAnyKey stays false).
    if (action === 'any' && controller.state.view !== 'title') return;
    if (pack1DeleteNoticeAnyKey === true && action === 'any' && !isPhoneKeyEvent(event)) return;
    const isEnterSpace = event.key === 'Enter' || event.key === ' ';
    if (action === 'ok' && isEnterSpace && isNativeActivatableTarget(event.target)) {
      const focusedId = nativeMainEnter === true ? focusedControlId() : null;
      if (nativeMainEnter === true && event.key === 'Enter' && event.repeat !== true
        && controller.state.view === 'main' && event.target === doc.activeElement
        && event.target.disabled !== true && event.target.isConnected !== false
        && Array.from(stage.children ?? []).includes(event.target)
        && focusedId === selectedControlId(controller.state)
        && controlsFor(controller.state).some((control) => control.id === focusedId)) {
        // MenuFrame_KeyPressed installs the selected owner before Render.
        // Its focused Enter must not become a stored MainFrame point.
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        if (typeof onNativeMainEnter === 'function') onNativeMainEnter(event);
        emit(controller.pressKey('ok'), true);
        return;
      }
      // Focused real control: keep native activation exactly once. The
      // browser fires click, which routes through the control's own
      // select/confirm handler below. Routing here as well would both
      // suppress the focused control AND fire the unrelated selected
      // row a second time.
      return;
    }
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
    emit(controller.pressKey(action), true);
  };

  const clearNode = (node) => {
    if (typeof node.replaceChildren === 'function') { node.replaceChildren(); return; }
    while (node.firstChild) node.removeChild(node.firstChild);
  };

  const refresh = () => {
    // Inert while suspended: background title controls can neither take
    // focus nor natively activate (Enter/Space on a retained focused
    // main button must not fire the underlying row while the leaf owns
    // input). The retained main selection stays intact underneath.
    try {
      if (suspended()) stage.setAttribute('inert', '');
      else stage.removeAttribute('inert');
    } catch { /* inert hint is best-effort */ }
    syncTitleGateAttr();
    const state = controller.state;
    lastView = state.view;
    // Selection-aware focus: menu navigation that changes the
    // selection/view moves stage-owned focus to the newly selected
    // control; an unchanged selection/view (animation refresh, or a
    // user merely tabbing to a different control) preserves focus.
    const signature = selectionSignature(state);
    const selectionChanged = signature !== lastSignature;
    lastSignature = signature;
    const focusedId = focusedControlId();
    const stageHadFocus = focusedId !== null || doc.activeElement === stage;
    clearNode(stage);
    const byId = new Map();
    for (const control of controlsFor(state)) {
      const button = doc.createElement('button');
      button.setAttribute('type', 'button');
      button.setAttribute('data-control', control.id);
      button.setAttribute('aria-label', control.label);
      if (typeof button.textContent === 'string' || 'textContent' in button) button.textContent = control.label;
      if (button.style) {
        // Normalized box with the shared logical projection: percentage
        // placement over 240x400 keeps the exact native hit extents and
        // gaps while tracking the displayed canvas scale. Focus stays
        // visible through outline only.
        applyLogicalRect(button, control.rect);
        button.style.padding = '0';
        button.style.margin = '0';
        button.style.border = '0';
        button.style.minWidth = '0';
        button.style.minHeight = '0';
        button.style.boxSizing = 'border-box';
        button.style.overflow = 'hidden';
      }
      const rect = control.rect;
      button.addEventListener('click', event => activateRect(rect, event));
      stage.append(button);
      byId.set(control.id, button);
    }
    // Preserve keyboard ownership across the rebuild. Navigation
    // that changed the selection focuses the newly selected control;
    // otherwise the previously focused control keeps focus. Focus
    // outside the stage is untouched.
    if (stageHadFocus) {
      const targetId = selectionChanged ? selectedControlId(state) : focusedId;
      const restore = (targetId !== null && byId.get(targetId)) || byId.get(selectedControlId(state));
      if (restore && typeof restore.focus === 'function') {
        try { restore.focus(); } catch { /* focus is best-effort */ }
      }
    }
  };

  const focusedControlId = () => {
    const active = doc.activeElement;
    if (!active || typeof active !== 'object') return null;
    // Accept a data-control id only when ancestry reaches THIS stage:
    // an outside control carrying the same id is never stage-owned.
    let node = active;
    let found = null;
    while (node) {
      if (node === stage) return found;
      if (found === null && typeof node.getAttribute === 'function') {
        try {
          const id = node.getAttribute('data-control');
          if (typeof id === 'string' && id.length > 0) found = id;
        } catch { return null; }
      }
      node = node.parent ?? node.parentNode ?? null;
    }
    return null;
  };

  const activateControl = (id) => {
    const control = controlsFor(controller.state).find((entry) => entry.id === id);
    if (!control) throw new RangeError(`native-title-menu: no control ${String(id)}`);
    activateRect(control.rect);
  };

  if (typeof stage.addEventListener === 'function') stage.addEventListener('keydown', onKeyDown);
  if (typeof stage.addEventListener === 'function') stage.addEventListener('click', onStageClick);
  if (press) stage.addEventListener('pointerdown', press.down);
  refresh();

  const unmount = () => {
    if (typeof stage.removeEventListener === 'function') stage.removeEventListener('keydown', onKeyDown);
    if (typeof stage.removeEventListener === 'function') stage.removeEventListener('click', onStageClick);
    if (press) stage.removeEventListener('pointerdown', press.down);
    if (titleGateTimer !== null) {
      try { clearTimeout(titleGateTimer); } catch { /* teardown */ }
      titleGateTimer = null;
    }
    clearNode(stage);
    // Closing the menu invalidates its paint identity: plans captured
    // before this point are stale even if a replacement controller
    // restarts the same numeric revision.
    controller.invalidate();
    if (stage.parent === container || (typeof container.contains === 'function' && container.contains(stage))) {
      container.removeChild(stage);
    } else if (stage.parentNode === container) {
      container.removeChild(stage);
    } else {
      try { container.removeChild(stage); } catch { /* already detached */ }
    }
  };

  return { element: stage, refresh, refreshGate: syncTitleGateAttr, unmount, activateControl };
}
