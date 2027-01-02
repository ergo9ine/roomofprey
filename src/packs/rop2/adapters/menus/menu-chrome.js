// @ts-check
/**
 * Pack-2 host menus — Band/cursor audit, profile/minimap extras, pickup-on-close delivery and chrome sync.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { getSwitchProfile } from '../../domain/state.js';
import { ROP2_MENU_BAG_FULL, readRop2MenuPolicy } from './shared.js';

/**
 * [p2-F1] p2c-notify-toasts: read-only band/cursor mirror.
 * @param {any} c
 * @param {any} room
 * @returns {void}
 */
export function publishRop2BandAudit(c, room) {
  c.canvas.dataset.rop2Band = JSON.stringify(room?.hudBand ?? null);
  c.canvas.dataset.rop2Cursor = JSON.stringify(room?.cursor ?? null);
}

/**
 * @param {any} c
 * @param {number} id
 * @returns {number}
 */
export function rop2ProfileSwitchOf(c, id) {
  try { return getSwitchProfile(c.rop2.session.game, id) | 0; } catch { return 0; }
}

/**
 * The map page's globals: Map_eventSceneInfo @ 0x5de9c/@ 0x5def0 store the
 * scene header's room byte (_iMapTitleIdx) and byte 7 (_iMiniMapIdx).
 * @param {any} c
 * @param {any} art
 * @returns {any}
 */
export function rop2MiniMapExtras(c, art) {
  const sceneId = c.rop2.session?.mapId;
  const roomId = c.rop2.session?.rop2RoomId;
  const header = c.rop2.pack2?.scenario?.byScene?.get(sceneId)?.header ?? null;
  const base = {
    ...(Number.isInteger(sceneId) ? { sceneId } : {}),
    ...(Number.isInteger(roomId) ? { roomId } : (Number.isInteger(header?.scene) ? { roomId: header.scene } : {})),
    policy: readRop2MenuPolicy(c),
  };
  if (!header) return base;
  return {
    ...base,
    miniMapIdx: header.b7,
    titleMapIdx: header.scene,
    mapSprite: Boolean(art?.sprites?.MAP_0),
  };
}

/**
 * @param {any} s
 * @returns {boolean}
 */
export function rop2PickupSessionNotReady(s) {
  if (!s || s.wait !== null || s.error) return true;
  if ((s.funcQueue?.length ?? 0) > 0 || (s.queue?.length ?? 0) > 0) return true;
  if (!(s.game?.pendingBagPickups?.length > 0)) return true;
  return (s.game.itemSlots?.length ?? 0) >= ROP2_MENU_BAG_FULL;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function deliverRop2PickupOnMenuClose(c) {
  if (!c.state?.session?.gameStarted || c.state.session.host?.pendingLoadWhat5 || c.state.session.host?.pendingLoadWhat3 || c.state.menu?.optLeaf) return;
  const s = c.rop2?.session;
  if (rop2PickupSessionNotReady(s)) return;
  if (s.deliverPendingPickup?.() && s.wait !== null) c.rop2PublishWaitState(s.snapshot());
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
export function publishRop2NotebookMirror(c, snap) {
  if (!c.INSPECT) return;
  if (!snap.open) {
    c.canvas.dataset.rop2Notebook = 'closed';
    return;
  }
  const model = c.rop2.notebookModel();
  if (!model) return;
  c.canvas.dataset.rop2Notebook = 'open';
  // leaf tabs [item,char,keyword,map,opt,sys] (GameMenu_select @ 0x47438)
  c.canvas.dataset.rop2NotebookTab = snap.tab === 2 ? 'keywords' : (snap.tab === 1 ? 'chars' : 'items');
  c.canvas.dataset.rop2NotebookItems = String(model.itemCount);
  c.canvas.dataset.rop2NotebookKeywords = String(model.keywordCount);
  c.canvas.dataset.rop2NotebookChars = String(model.charCount);
  c.canvas.dataset.rop2NotebookRoom = model.roomTitle ?? '';
}

/**
 * @param {any} c
 * @returns {void}
 */
export function syncRop2MenuChrome(c) {
  const menu = c.state.menu.active;
  const snap = menu.snapshot();
  if (!snap.open && c.rop2?.menuLoading) {
    c.rop2.menuLoading = null;
    c.rop2FlushDeferredInputs?.();
  }
  if (c.state.menu.openLast && !snap.open) {
    c.state.world.firstDrawPending = true;
    c.state.menu.closedRepaintPending = true;
    deliverRop2PickupOnMenuClose(c);
    // Read-only live bank refresh: the normal menu-close path does not run
    // the idle-wait publish (review p2browser-...-menu-review).
    try { c.canvas.dataset.rop2LiveBank = JSON.stringify(c.rop2.bankView()); } catch { /* expected: observation only */ }
  }
  c.state.menu.openLast = snap.open;
  c.canvas.dataset.rop2Menu = snap.open ? 'open' : 'closed';
  c.canvas.dataset.rop2MenuTab = String(snap.tab);
  c.canvas.dataset.rop2MenuSel = String(snap.sel);
  c.canvas.dataset.rop2MenuPopup = snap.popupOpen ? 'open' : 'closed';
  publishRop2NotebookMirror(c, snap);
}
