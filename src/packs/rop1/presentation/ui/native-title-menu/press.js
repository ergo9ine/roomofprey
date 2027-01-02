// @ts-check
import { getRtcm } from '../../../../../resources/native-menu-text.js';
import { ENDING_IDS, MAP_TO_LOAD_FRESH, MAP_TO_LOAD_CONTINUE, MAP_TO_LOAD_NEW_CYCLE, ENDING_GRID, assertKey, shiftTableUp, shiftTableDown, shiftTableHorizontal, reservedEndingUnlocked } from './shared.js';
import { titleInputOpen, bumpTitleRevision, titleNoChange, editTitleState, openFreshTitleConfirm, openContinueTitleConfirm, backToTitleNew } from './state.js';
import { KEY_TO_ACTION } from './event-keys.js';

export function pressTitleMainOk(/** @type {any} */ ctx) {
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

export function pressTitleNewOk(/** @type {any} */ ctx) {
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

export function pressTitleConfirmOk(/** @type {any} */ ctx) {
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

export function pressTitleConfirmBack(/** @type {any} */ ctx) {
  return backToTitleNew(ctx, ctx.current.confirm.kind === 'fresh' ? 0 : 1);
}

/** Deletion-notice acknowledgement: exactly one intent per armed input. */
export function pressTitleDeleteNoticeOk(/** @type {any} */ ctx) {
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
export function completeTitleDismiss(/** @type {any} */ ctx) {
  if (ctx.current.view !== 'title') return titleNoChange(ctx);
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.view = 'main'; draft.mainSelected = 0; draft.anim = 0; });
  return { next, intent: null, changed: true };
}

export function dismissTitle(/** @type {any} */ ctx) {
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

export function pressTitleKey(/** @type {any} */ ctx, /** @type {any} */ key) {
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

export function selectOrConfirm(/** @type {any} */ isSelected, /** @type {any} */ select, /** @type {any} */ confirm) {
  return isSelected ? confirm() : select();
}

export function selectTitleConfirmOption(/** @type {any} */ ctx, /** @type {any} */ index) {
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => { draft.confirm = { ...draft.confirm, sel: index }; });
  return { next, intent: null, changed: true };
}
