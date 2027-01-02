// @ts-check
import { MAIN_ROW_TOUCH_SETS, NEW_ROW_TOUCH_SETS, CANCEL_TOUCH_RECT, FRESH_TOUCH_RECTS, continueTouchRects, DELETE_NOTICE_SURFACE, pointInRect, selectedRowTouchIndex, resetTouchRowAnim, endingIdAtPoint } from './shared.js';
import { titleInputOpen, bumpTitleRevision, titleNoChange, editTitleState } from './state.js';
import { pressTitleMainOk, pressTitleNewOk, pressTitleConfirmOk, pressTitleConfirmBack, pressTitleDeleteNoticeOk, dismissTitle, pressTitleKey, selectOrConfirm, selectTitleConfirmOption } from './press.js';

// Approved ROP1-B136 (S08-01): strict upper bounds on MenuFrame/NewGame row zones.
// Approved ROP1-B213 (S05-T06): the selected row's painted label tail is
// tested first with the union band; the other rows stay native.
export function titleNewTouchRow(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  return selectedRowTouchIndex({
    x, y, selectedIndex: ctx.current.newSelected, rectSets: NEW_ROW_TOUCH_SETS, packId: ctx.packId, policy: ctx.policy,
  });
}

export function titleMainTouchRow(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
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

export function applyTitleConfirmTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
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

export function touchTitleMenu(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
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
export function consumeTitlePaintTouches(/** @type {any} */ ctx, /** @type {any} */ plan) {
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
