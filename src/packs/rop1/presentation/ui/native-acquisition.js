// @ts-check
/**
 * Original acquisition event popups (EventMgr_drawEvtPopup types 0/1/2).
 *
 * Pure presentation model + positioned accessible control for the
 * 117x51 frame at (61,131) on the 240x400 logical screen. All three
 * types share the frame (black alpha 140, inclusive RGB100 border
 * x61..177/y131..181), the gold (232,173,74) subject at (92,143), the
 * white common RTGM[type+26] text at (91,161), and the continue arrow
 * (p/RMGC child 4, anchor 9). No type draws an item description. One
 * OK acknowledges one output in original order; cancel and all other
 * menu keys never close the menu-owned queue.
 *
 * Per-type originals (EventMgr_drawEvtPopup 0x362e4):
 * - type 0 item: icon p/RMI[itemType] at (79,148) anchor 0x12, subject
 *   ItemData_getName, common RTGM26.
 * - type 1 character: generic person icon p/_IMG_G_UI child 0 at
 *   (73,143) anchor 9 (10x12, never a portrait), subject
 *   CharListInfo_getProfile(row) then CharInfo_getName (never the row
 *   used directly as a profile), common RTGM27.
 * - type 2 keyword: icon p/RMKW child 0 at (73,143) anchor 9 (10x12,
 *   no NEW badge/selection outline), subject KeywordData_getSubject,
 *   common RTGM28.
 *
 * The same pure presentation feeds the genuine session popups
 * (wait=popup types 0/1/2) and the menu-owned output queue; the two
 * owners keep distinct acknowledgment callbacks (host wiring owns
 * them). Ordinary story popups additionally accept native -2 (host
 * ArrowDown) and ASCII35 '#' per EventMgr_KeyPressed; the menu-owned
 * queue stays OK-only (ItemMenu_KeyPressed).
 */

import { phoneDigitOf } from './native-phone-keys.js';

/** Native frame geometry (inclusive border x61..177, y131..181). */
export const ACQUIRE_FRAME = Object.freeze({ x: 61, y: 131, w: 117, h: 51 });/** Item icon anchor point (x+18, y+17, anchor 0x12). */
export const ACQUIRE_ICON = Object.freeze({ x: 79, y: 148, anchor: 0x12 });
/** Type1/2 icon anchor point (x+12, y+12, anchor 9, 10x12). */
export const ACQUIRE_SUB_ICON = Object.freeze({ x: 73, y: 143, anchor: 9 });
/** Item name origin (x+31, y+12), color (232,173,74). */
export const ACQUIRE_NAME = Object.freeze({ x: 92, y: 143, color: Object.freeze([232, 173, 74]) });
/** Common text origin (x+30, y+30), white, left anchored. */
export const ACQUIRE_COMMON = Object.freeze({ x: 91, y: 161, color: Object.freeze([255, 255, 255]) });
/** Continue arrow (x+105, y+43, p/RMGC child 4, anchor 9). */
export const ACQUIRE_ARROW = Object.freeze({ x: 166, y: 174, anchor: 9, child: 4 });
/** Frame fill: black alpha 140; border RGB 100. */
export const ACQUIRE_FILL_ALPHA = 140 / 255;
export const ACQUIRE_BORDER = Object.freeze([100, 100, 100]);
/** Continue-arrow frame phase: y-1 when MainFrame%6==1. */
export const ACQUIRE_ARROW_PHASE_MOD = 6;

/** OK touch rectangle: the frame itself. */
export const ACQUIRE_OK_RECT = Object.freeze([
  ACQUIRE_FRAME.x, ACQUIRE_FRAME.y, ACQUIRE_FRAME.w, ACQUIRE_FRAME.h,
]);

/**
 * True for finite points inside the frame (browser touch support).
 * @param {any} x
 * @param {any} y
 * @returns {boolean}
 */
export function acquireOkAt(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const [rx, ry, rw, rh] = ACQUIRE_OK_RECT;
  return x >= rx && x < rx + rw && y >= ry && y < ry + rh;
}

/**
 * Pure draw plan for one acquisition output. `common` is the exact
 * RTGM[type+26] text owned by the caller (type 0 uses RTGM26, type 1
 * RTGM27, type 2 RTGM28); `name` is the exact catalog subject
 * (item name / CharListInfo_getProfile(row)+CharInfo_getName /
 * KeywordData_getSubject). Returns a frozen ops object, or null for a
 * non-acquisition input. Never draws a description.
 *
 * Type0 calls keep the original `{ type: 0, itemId, name, common }`
 * shape; type 1 takes `{ type: 1, characterRow, ... }`, type 2 takes
 * `{ type: 2, keywordId, ... }`. `iconSource` names the original art
 * group for the icon (`rmi` = p/RMI, `gameUi` = p/_IMG_G_UI,
 * `rmkw` = p/RMKW) with its child index in `iconChild`.
 */
/**
 * @param {any} [options]
 * @returns {any}
 */
export function describeAcquisitionDraw({ type = 0, itemId = null, characterRow = null, keywordId = null, name = '', common = '' } = {}) {
  const shared = {
    frame: { ...ACQUIRE_FRAME },
    namePos: { ...ACQUIRE_NAME, color: [...ACQUIRE_NAME.color] },
    commonPos: { ...ACQUIRE_COMMON, color: [...ACQUIRE_COMMON.color] },
    arrow: { ...ACQUIRE_ARROW },
  };
  if (type === 0) {
    if (!Number.isInteger(itemId) || itemId < 0) return null;
    return Object.freeze({
      kind: 'native-acquisition',
      type: 0,
      itemId,
      name: String(name),
      common: String(common),
      ...shared,
      icon: { ...ACQUIRE_ICON },
      iconSource: 'rmi',
      iconChild: itemId,
    });
  }
  if (type === 1) {
    if (!Number.isInteger(characterRow) || characterRow < 0) return null;
    return Object.freeze({
      kind: 'native-acquisition',
      type: 1,
      characterRow,
      name: String(name),
      common: String(common),
      ...shared,
      icon: { ...ACQUIRE_SUB_ICON },
      iconSource: 'gameUi',
      iconChild: 0,
    });
  }
  if (type === 2) {
    if (!Number.isInteger(keywordId) || keywordId < 0) return null;
    return Object.freeze({
      kind: 'native-acquisition',
      type: 2,
      keywordId,
      name: String(name),
      common: String(common),
      ...shared,
      icon: { ...ACQUIRE_SUB_ICON },
      iconSource: 'rmkw',
      iconChild: 0,
    });
  }
  return null;
}

/**
 * Genuine popup identity for acknowledgment guards: the exact
 * (type, id) triple the original carries, frozen, or null for a
 * non-acquisition popup. Works over live session popups and over draw
 * plans (both carry type + itemId/characterRow/keywordId). Unknown
 * types and negative/non-integer ids are rejected (null), never
 * invented.
 */
/**
 * @param {any} popup
 * @returns {any}
 */
export function acquisitionIdentityOf(popup) {
  if (!popup || !Number.isInteger(popup.type)) return null;
  if (popup.type === 0) {
    if (!Number.isInteger(popup.itemId) || popup.itemId < 0) return null;
    return Object.freeze({ type: 0, itemId: popup.itemId });
  }
  if (popup.type === 1) {
    if (!Number.isInteger(popup.characterRow) || popup.characterRow < 0) return null;
    return Object.freeze({ type: 1, characterRow: popup.characterRow });
  }
  if (popup.type === 2) {
    if (!Number.isInteger(popup.keywordId) || popup.keywordId < 0) return null;
    return Object.freeze({ type: 2, keywordId: popup.keywordId });
  }
  return null;
}

/**
 * True when two popup identities name the same genuine popup.
 * @param {any} a
 * @param {any} b
 * @returns {boolean}
 */
export function sameAcquisitionIdentity(a, b) {
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 0) return a.itemId === b.itemId;
  if (a.type === 1) return a.characterRow === b.characterRow;
  if (a.type === 2) return a.keywordId === b.keywordId;
  return false;
}

/**
 * Queued-execution guard for genuine popup acknowledgment: a captured
 * (stale) callback or a delayed paint-gate thunk may dismiss the live
 * popup only while BOTH the popup identity and the host popup sequence
 * still match. The sequence distinguishes a later equal-id popup
 * repeated from the same function (identical type/id), which identity
 * alone cannot. Pure over inputs.
 */
/**
 * @param {any} captured
 * @param {any} live
 * @param {any} capturedSeq
 * @param {any} liveSeq
 * @returns {boolean}
 */
export function popupAckStillValid(captured, live, capturedSeq, liveSeq) {
  if (capturedSeq !== liveSeq) return false;
  return sameAcquisitionIdentity(captured, live);
}

/**
 * Ordinary story-popup extra acknowledgment keys (pure over the event):
 * native -2 (host ArrowDown) and ASCII35 '#', exactly the non-OK keys
 * EventMgr_KeyPressed accepts for an ordinary acquisition popup. OK
 * keys (Enter/Space/5) keep the existing confirm path and are NOT
 * reported here; numeric 8, arrows-up, Escape and cancel never
 * acknowledge. Modified (ctrl/alt/meta), composing, editable-target
 * and repeat events never acknowledge, so typing or key-hold cannot
 * dismiss a popup. The menu-owned queue never uses this helper
 * (ItemMenu_KeyPressed is OK-only).
 */
/**
 * @param {any} event
 * @param {boolean} pack1CodeKeys
 * @returns {boolean}
 */
function hasBlockingModifier(event, pack1CodeKeys) {
  // S05-02: dispatchKeyEvent (0x3d574) never reads meta state, so in
  // pack 1 an AltGr/Option '#' is the phone # key; Ctrl-only or Meta
  // chords stay host-owned.
  const altChordHash = pack1CodeKeys === true && event.key === '#' && event.altKey === true && event.metaKey !== true;
  return Boolean((event.ctrlKey || event.altKey || event.metaKey) && !altChordHash);
}

/**
 * @param {any} event
 * @returns {boolean}
 */
function isEditableEventTarget(event) {
  const target = event.target;
  if (!target) return false;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable === true;
}

/**
 * @param {any} event
 * @param {string} key
 * @param {string} code
 * @returns {boolean}
 */
function ackByPack1CodeKeys(event, key, code) {
  // MainActivity.toWipiKey 0x3d634 forwards the physical key code, so a
  // numpad digit that the browser reports as ArrowDown/Left/Right/Up
  // because NumLock is off is its phone digit, never the D-pad. Pack 1
  // also has the single KEYCODE_POUND -> ASCII35 for NumpadSubtract.
  // S22-K01 rule (1): the literal '#' character is the phone # key on
  // key-down (Shift+3); the plain Digit3 keeps its digit identity.
  if (key === '#' || code === 'NumpadSubtract') return true;
  const digit = phoneDigitOf(event);
  // Approved ROP1-B198 (S22-K05): the APK accepts only OK, raw DPAD_DOWN
  // (-2) and '#' here and ignores the keypad digit that is DOWN on every
  // menu ('8' = 0x38 next to -2 in key_UpDown 0x515f0). The port also lets
  // the keypad DOWN digit acknowledge: browser 2 = down under the approved
  // PC numpad map, so Digit2/Numpad2 in both NumLock forms act like
  // ArrowDown.
  if (digit !== null) return digit === '2';
  return key === 'ArrowDown' || code === 'ArrowDown';
}

/**
 * @param {any} event
 * @param {boolean} [allowRepeat]
 * @param {boolean} [pack1CodeKeys]
 * @returns {boolean}
 */
export function isOrdinaryPopupAckEvent(event, allowRepeat = false, pack1CodeKeys = false) {
  if (!event) return false;
  if (event.isComposing) return false;
  if (hasBlockingModifier(event, pack1CodeKeys)) return false;
  if (isEditableEventTarget(event)) return false;
  if (event.repeat && !allowRepeat) return false;
  const key = event.key ?? '';
  const code = event.code ?? '';
  if (pack1CodeKeys === true) return ackByPack1CodeKeys(event, key, code);
  if (key === 'ArrowDown' || code === 'ArrowDown') return true;
  if (key === '#') return true;
  return false;
}

/**
 * Mount the single OK acknowledgment control over the frame. The
 * button is transparent (canvas owns the visuals) with the visible
 * original subject in its accessible name, positioned at the exact
 * logical frame rectangle via the shared 240x400 projection. Returns
 * { unmount }. Exactly one control; no cancel, no description.
 */
import { applyLogicalRect, logicalPointForEvent } from './native-overlay-scale.js';
import { menuPressClickGuard } from './native-menu.js';

/**
 * @param {any} doc
 * @param {any} container
 * @param {any} model
 * @param {any} [actions]
 * @returns {any}
 */
export function mountNativeAcquisitionLayer(doc, container, model, actions = {}) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-acquisition: document required');
  if (!container) throw new TypeError('native-acquisition: container required');
  if (!model || model.kind !== 'native-acquisition') throw new TypeError('native-acquisition: model required');
  const { onAck = null, onPointDown = null, pointForEvent = null } = actions;
  const clearNode = (/** @type {any} */ node) => {
    if (typeof node.replaceChildren === 'function') { node.replaceChildren(); return; }
    while (node.firstChild) node.removeChild(node.firstChild);
  };
  clearNode(container);
  const button = doc.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('data-menu-action', 'acquire-ok');
  button.setAttribute('aria-label', `${model.name} ${model.common} 확인`);
  if (typeof button.textContent === 'string' || 'textContent' in button) button.textContent = '';
  if (button.style) {
    // Shared projection: percentage placement keeps the exact 117x51
    // frame aligned with the displayed canvas on any viewport.
    applyLogicalRect(button, model.frame);
    button.style.padding = '0';
    button.style.margin = '0';
    button.style.border = '0';
    button.style.minWidth = '0';
    button.style.minHeight = '0';
    button.style.boxSizing = 'border-box';
    button.style.overflow = 'hidden';
  }
  let live = true;
  const pressClick = typeof onPointDown === 'function' ? menuPressClickGuard(doc) : null;
  if (pressClick) button.addEventListener('pointerdown', (/** @type {any} */ event) => {
    if (!live || event.button > 0) return;
    // EventMgr_Render 0x39744 / ItemMenu_drawBg 0x4b0a4 consume the
    // PointXY DOWN; release and a subsequent browser click are inert.
    const point = pointForEvent ? pointForEvent(event) : logicalPointForEvent(event, container);
    if (!point) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    pressClick.armed = true;
    pressClick.pointerId = event.pointerId;
    onPointDown(point, event);
  });
  button.addEventListener('click', (/** @type {any} */ event) => {
    if (!live) return;
    if (pressClick && (event?.detail > 0 || event?.pointerType)) {
      event.preventDefault?.();
      event.stopPropagation?.();
      return;
    }
    if (typeof onAck === 'function') onAck();
  });
  container.append(button);
  return {
    unmount() {
      live = false;
      clearNode(container);
    },
  };
}
