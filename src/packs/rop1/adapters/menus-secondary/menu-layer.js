// @ts-check
/**
 * Positioned accessible notebook menu layer.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  listInventory,
} from '../../application/player-actions.js';
import {
  NATIVE_MENU,
  mountNativeMenuLayer,
  slotPos,
} from '../../presentation/ui/native-menu.js';
import {
  commonNoticeFrame,
} from '../../presentation/render/native-common-notice.js';
import {
  docOf,
  sessionOf,
  menuBucket,
  secondaryBucket,
  packIdOf,
  requestOf,
  acquireBucket,
  nativeMenuOf,
  eventLogicalPointLane,
  stateOf,
  syncChromeLane,
  requestMenuPaintLane,
  lastSnapOf,
  catalogsOf,
  notifyLane,
  menusSecondaryInternal,
} from './shared.js';
import {
  menuRecipients,
  menuTransferDisabled,
} from './snapshot.js';
import {
  secondaryTouchAt,
} from './secondary-routing.js';
import {
  overviewMenuOwnsPoint,
  queueOverviewMenuPoint,
  itemMenuOwnsPoint,
  queueItemMenuPoint,
  charSelOwnsPoint,
  queueCharSelPoint,
} from './menu-points.js';
import {
  handleNativeMenuPointer,
} from './menu-pointer.js';

// ---------------------------------------------------------------------------
// Positioned accessible menu layer
// ---------------------------------------------------------------------------

/**
 * @param {any} layer
 * @param {any} menuSnap
 * @returns {void}
 */
function writeMenuLayerReadback(layer, menuSnap) {
  try {
    if (menuSnap.open) {
      layer.setAttribute('data-menu-epoch', String(menuSnap.epoch));
      layer.setAttribute('data-menu-rev', String(menuSnap.rev));
    } else {
      layer.removeAttribute('data-menu-epoch');
      layer.removeAttribute('data-menu-rev');
    }
  } catch {
    /* expected: readback stamping is best-effort */
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function frameErrorOwnsInert(c) {
  const doc = docOf(c);
  const el = doc?.getElementById?.('frame-error') ?? null;
  if (!el || el.hidden !== false) return false;
  return Boolean(el.querySelector?.('[data-frame-error-retry]'));
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @returns {boolean}
 */
function pack1MenuOpen(c, menuSnap) {
  // Approved ROP1-B165 (S10-03): the shared notebook mount keeps the APK's
  // leaf tab strip outside Pack 1; Pack 1 uses its ordinary overview zones.
  return sessionOf(c)?.gamePack?.id === 1 && menuSnap.open === true;
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @param {boolean} secondaryHolds
 * @returns {any}
 */
function menuLayerMountFlags(c, menuSnap, secondaryHolds) {
  const open = pack1MenuOpen(c, menuSnap);
  const transferOpen = menuBucket(c).transferDraft !== null;
  return {
    mountedOverview: open && !menuSnap.leaf && !secondaryHolds,
    mountedItemMenu: open && menuSnap.tab === 0 && menuSnap.leaf && !secondaryHolds && !transferOpen,
    mountedCharSel: open && menuSnap.tab === 0 && menuSnap.leaf && !secondaryHolds && transferOpen,
    mountedTransfer: menuBucket(c).transferDraft,
  };
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @returns {any}
 */
function menuLayerFlags(c, menuSnap) {
  // A live secondary leaf owns the visible affordances: the overview
  // layer hides while it is open (identity readback above is kept) —
  // EXCEPT while a common notice owns input.
  const secondaryHolds = secondaryBucket(c).secondary !== null;
  const noticeHolds = menuSnap.open && menuSnap.notice != null;
  const mountedSecondary = secondaryBucket(c).secondary;
  const pack1 = packIdOf(c) === 1;
  const mounted = menuLayerMountFlags(c, menuSnap, secondaryHolds);
  return {
    secondaryHolds,
    noticeHolds,
    mountedSession: sessionOf(c),
    mountedRequest: requestOf(c),
    mountedEpoch: menuSnap.epoch,
    mountedSecondary,
    pack1MenuHost: pack1,
    coveredBySecondary: Boolean(pack1 && menuSnap.open && secondaryHolds && !noticeHolds),
    coveredByAcquisition: pack1 && menuSnap.open && acquireBucket(c).menuAcquireQueue.length > 0,
    errorOwnsLayerInert: frameErrorOwnsInert(c),
    ...mounted,
    mountedQuitNotice: Boolean(pack1MenuOpen(c, menuSnap)
      && secondaryHolds && mountedSecondary?.kind === 'quit' && noticeHolds),
  };
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedOverviewPoint(c, flags, point) {
  const menu = nativeMenuOf(c);
  if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
    || menu.snapshot().epoch !== flags.mountedEpoch || !overviewMenuOwnsPoint(c)) return true;
  return queueOverviewMenuPoint(c, point);
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedItemPoint(c, flags, point) {
  // A detached control from another owner never queues into this menu.
  const menu = nativeMenuOf(c);
  if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
    || menu.snapshot().epoch !== flags.mountedEpoch || !itemMenuOwnsPoint(c)) return true;
  return queueItemMenuPoint(c, point);
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedCharSelPoint(c, flags, point) {
  const menu = nativeMenuOf(c);
  if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
    || menu.snapshot().epoch !== flags.mountedEpoch || flags.mountedTransfer !== menuBucket(c).transferDraft
    || !charSelOwnsPoint(c)) return true;
  return queueCharSelPoint(c, point);
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedQuitPoint(c, flags, point) {
  const menu = nativeMenuOf(c);
  if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
    || flags.mountedSecondary !== secondaryBucket(c).secondary
    || !secondaryBucket(c).secondary?.owner?.isLive() || menu.snapshot().epoch !== flags.mountedEpoch) return true;
  secondaryTouchAt(c, point.x, point.y);
  return true;
}

/**
 * @param {any} c
 * @param {any} flags
 * @param {any} point
 * @returns {boolean}
 */
function queueMountedMenuPoint(c, flags, point) {
  if (flags.mountedOverview) return queueMountedOverviewPoint(c, flags, point);
  if (flags.mountedItemMenu) return queueMountedItemPoint(c, flags, point);
  if (flags.mountedCharSel) return queueMountedCharSelPoint(c, flags, point);
  if (flags.mountedQuitNotice) return queueMountedQuitPoint(c, flags, point);
  return false;
}

/**
 * @param {any} c
 * @param {any} flags
 * @returns {boolean}
 */
function ackModalTouch(c, flags) {
  // Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01 round 3): this detached-control fallback only closes the combine instruction; the queued canvas tap continues to tab/other-cell routing.
  if (acquireBucket(c).menuAcquireQueue.length > 0) {
    c?.api?.ackMenuAcquire?.();
    return true;
  }
  const kind = nativeMenuOf(c).snapshot().noticeKind;
  if (kind == null) return false;
  if (kind === 'save-saving') return true; // consume; saving never acknowledges
  if (kind !== 'save-done' && kind !== 'general' && kind !== 'combine-instruction') return false;
  if (flags.mountedQuitNotice) {
    if (flags.mountedSecondary && flags.mountedSecondary.owner?.isLive()) secondaryTouchAt(c, 120, 200);
    return true;
  }
  menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).confirm());
  return true;
}

/**
 * @param {any} rect
 * @returns {{ x: number, y: number }}
 */
function zoneCenter(rect) {
  return { x: rect.x + Math.floor(rect.w / 2), y: rect.y + Math.floor(rect.h / 2) };
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @param {any} flags
 * @returns {any}
 */
function buildMenuLayerHandlers(c, menuSnap, flags) {
  return {
    // Approved ROP1-B165 (S10-03): the shared notebook mount keeps the APK's
    // leaf tab strip outside Pack 1; Pack 1 uses its ordinary overview zones.
    pack1: () => packIdOf(c) === 1,
    ...(flags.coveredBySecondary
      ? { covered: true, autoFocus: false }
      : (flags.coveredByAcquisition || (flags.pack1MenuHost && flags.errorOwnsLayerInert)
        ? { autoFocus: false }
        : {})),
    // GMenuFrame/ItemMenu/CharSel install ElementPointXY (0x3af98/0x4b398/0x2fb4c):
    // latch on press, then consume once in the scheduled menu Render.
    onPointDown: flags.mountedOverview || flags.mountedItemMenu || flags.mountedCharSel || flags.mountedQuitNotice
      ? /** @param {any} point @returns {any} */ (point) => queueMountedMenuPoint(c, flags, point)
      : undefined,
    pressOnPointerDown: flags.mountedOverview || flags.mountedCharSel || flags.mountedQuitNotice,
    pointForEvent: flags.mountedOverview || flags.mountedItemMenu || flags.mountedCharSel || flags.mountedQuitNotice
      ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    // Keyboard/assistive button activation delivers a key to the current
    // owner; it must not manufacture a touch point from the DOM row.
    onKey: /** @param {any} action @returns {any} */ (action) => {
      if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
        || flags.mountedSecondary !== secondaryBucket(c).secondary
        || menuSnap.epoch !== nativeMenuOf(c).snapshot().epoch
        || (flags.mountedCharSel && flags.mountedTransfer !== menuBucket(c).transferDraft)) return;
      if (action === 'up' || action === 'down') {
        nativeMenuOf(c).move(action);
        stateOf(c).chrome.lastPanelSig = null;
        syncChromeLane(c);
        requestMenuPaintLane(c, requestOf(c));
      } else if (action === 'confirm') menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).confirm());
      else if (action === 'cancel') menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).cancel());
    },
    // Preserve native inclusive first-match priority instead of replacing
    // a physical boundary click with the receiving DOM button's center.
    onPoint: flags.mountedSession?.gamePack?.id === 1 ? /** @param {any} point @returns {any} */ (point) => {
      if (flags.mountedSession !== sessionOf(c) || flags.mountedRequest !== requestOf(c)
        || flags.mountedSecondary !== secondaryBucket(c).secondary
        || menuSnap.epoch !== nativeMenuOf(c).snapshot().epoch) return true;
      if (queueMountedMenuPoint(c, flags, point)) return true;
      if (flags.coveredBySecondary || (secondaryBucket(c).secondary !== null && nativeMenuOf(c).snapshot().notice == null)) return true;
      handleNativeMenuPointer(c, point);
      return true;
    } : undefined,
    isTransfer: () => menuBucket(c).transferDraft !== null,
    listSlots: () => menuListSlots(c),
    listRecipients: () => menuRecipients(c),
    transferDisabled: () => menuTransferDisabled(c),
    onTab: /** @param {any} tab @returns {any} */ (tab) => {
      if (flags.coveredBySecondary && nativeMenuOf(c).snapshot().notice == null) return;
      const overviewZone = NATIVE_MENU.overviewTabTouch;
      if (queueMountedMenuPoint(c, flags, zoneCenter({ ...overviewZone, y: overviewZone.y0 + overviewZone.step * tab }))) return;
      // Approved ROP1-B209 (S05-T01): the mounted leaf strip uses the same
      // grown Keywords/Options geometry as the canvas hit test.
      const leafPack1 = packIdOf(c) === 1;
      const point = zoneCenter(leafPack1 && tab === 2 ? { x: 13, y: 138, w: 15, h: 16 }
        : leafPack1 && tab === 3 ? { x: 12, y: 161, w: 16, h: 15 }
          : { x: 13, y: 95 + 22 * tab, w: 15, h: 15 });
      if (queueMountedMenuPoint(c, flags, point)) return;
      if (!ackModalTouch(c, flags)) menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).touchTab(tab));
    },
    onConfirm: () => {
      if (flags.coveredBySecondary && nativeMenuOf(c).snapshot().notice == null) return;
      // Approved ROP1-B216 (S05-T09): Pack 1 uses the preview composite
      // target; packs 2-6 keep the native 130x130 note rectangle.
      const overviewZone = packIdOf(c) === 1
        ? (NATIVE_MENU.overviewContentRects?.[menuSnap.tab] ?? NATIVE_MENU.overviewContent)
        : NATIVE_MENU.overviewContent;
      if (queueMountedMenuPoint(c, flags, zoneCenter(overviewZone))) return;
      if (!ackModalTouch(c, flags)) menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).confirm());
    },
    // DOM cancel mirrors the canvas cancel zone under the modal: the
    // native forced OK acknowledges it (never a second owner action).
    // Under a combine instruction the same click then cancels the merge.
    onCancel: () => {
      if (queueMountedMenuPoint(c, flags, zoneCenter(NATIVE_MENU.cancelTouch))) return;
      const point = zoneCenter(NATIVE_MENU.cancelTouch);
      if (queueMountedMenuPoint(c, flags, point)) return;
      if (acquireBucket(c).menuAcquireQueue.length > 0) {
        c?.api?.ackMenuAcquire?.();
        return;
      }
      const kind = nativeMenuOf(c).snapshot().noticeKind;
      if (kind == null) {
        menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).cancel());
        return;
      }
      if (kind === 'save-saving') return;
      menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).confirm());
    },
    // Genuine topmost notice control: acknowledges only while a
    // notice is pending; a stale detached click after the notice
    // cleared stays inert instead of confirming the new selection.
    onNoticeOk: () => {
      if (acquireBucket(c).menuAcquireQueue.length === 0 && nativeMenuOf(c).snapshot().notice != null) {
        const frame = commonNoticeFrame(nativeMenuOf(c).snapshot().noticeWidth);
        if (queueMountedMenuPoint(c, flags, zoneCenter(frame))) return;
        menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).confirm());
      }
    },
    onSlot: /** @param {any} slot @returns {any} */ (slot) => {
      if (queueMountedMenuPoint(c, flags, zoneCenter({ ...slotPos(slot), w: NATIVE_MENU.bag.touch, h: NATIVE_MENU.bag.touch }))) return;
      if (!ackModalTouch(c, flags)) menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).touchSlot(slot));
    },
    onPopup: /** @param {any} index @returns {any} */ (index) => {
      if (queueMountedMenuPoint(c, flags, zoneCenter(NATIVE_MENU.popupLabels[index].rect))) return;
      if (!ackModalTouch(c, flags)) menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).touchPopup(index));
    },
    onTransferRow: /** @param {any} abs @param {any} logicalPoint @returns {any} */ (abs, logicalPoint) => {
      // The mounted row and scrollbar supply their own positioned zones.
      // Deriving a row from abs would turn a scrollbar into a row-confirm.
      if (logicalPoint && queueMountedMenuPoint(c, flags, logicalPoint)) return;
      if (!ackModalTouch(c, flags)) menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c).touchTransfer(abs));
    },
  };
}

/**
 * @param {any} c
 * @returns {Array<any>}
 */
function menuListSlots(c) {
  try {
    const snap = lastSnapOf(c);
    if (!snap || !catalogsOf(c)) return [];
    return listInventory(snap, catalogsOf(c)).map(entry => ({ slot: entry.slot, type: entry.type, name: entry.name }));
  } catch {
    /* expected: a halted snapshot rejects inventory reads */
    return [];
  }
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} flags
 * @returns {void}
 */
function applyMenuLayerCoverage(c, layer, flags) {
  // The mount manages hidden itself; a live secondary leaf owns the
  // visible affordances, so the overview layer hides beneath it —
  // unless a common notice is pending, whose OK must stay available.
  if (flags.secondaryHolds && !flags.noticeHolds) {
    try {
      layer.hidden = true;
      if (flags.coveredBySecondary) {
        coveredInertStore().add(layer);
        layer.inert = true;
      }
    } catch {
      /* expected: coverage is best-effort */
    }
    return;
  }
  if (coveredInertStore().delete(layer) && !flags.errorOwnsLayerInert) {
    try {
      if (layer.inert) layer.inert = false;
    } catch {
      /* expected: coverage is best-effort */
    }
  }
}

/**
 * WeakSet of layers made inert by a covering secondary leaf.
 * @returns {WeakSet<any>}
 */
export function coveredInertStore() {
  if (!(/** @type {any} */ (syncNativeMenuLayer)).coveredInert) (/** @type {any} */ (syncNativeMenuLayer)).coveredInert = new WeakSet();
  return (/** @type {any} */ (syncNativeMenuLayer)).coveredInert;
}

/** Sync the positioned accessible layer over the rendered affordances.
 * @param {any} c
 * @returns {void}
 */
export function syncNativeMenuLayer(c) {
  const layer = c?.api?.ensureNativeMenuLayer?.();
  if (!layer) return;
  const doc = docOf(c);
  if (!doc) return;
  const menuSnap = nativeMenuOf(c).snapshot();
  writeMenuLayerReadback(layer, menuSnap);
  const flags = menuLayerFlags(c, menuSnap);
  const handlers = buildMenuLayerHandlers(c, menuSnap, flags);
  if (flags.pack1MenuHost && layer.inert && !flags.coveredByAcquisition && !flags.coveredBySecondary
    && !flags.errorOwnsLayerInert) {
    c?.api?.syncFrameErrorOwnership?.();
  }
  try {
    const noticeFrame = menuSnap.open && menuSnap.notice != null
      ? { ...commonNoticeFrame(menuSnap.noticeWidth) } : null;
    mountNativeMenuLayer(doc, layer, menuSnap.open ? {
      ...menuSnap,
      transferDisabled: menuTransferDisabled(c),
      noticeFrame,
    } : menuSnap, lastSnapOf(c), catalogsOf(c), handlers);
  } catch (error) {
    notifyLane(c, `수첩 메뉴를 표시할 수 없습니다: ${(/** @type {any} */ (error)).message}`);
  }
  applyMenuLayerCoverage(c, layer, flags);
  // A visible recovery error owns its hit areas above this layer.
  c?.api?.syncFrameErrorOwnership?.();
}
