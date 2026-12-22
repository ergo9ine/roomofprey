/** RoP5 HUD form 1 (`cFormInGame`, gameui set 0, `blobs/gameui.png/1_0.bin`).
 *
 * Full native-anchored Form-1 HUD layout and sprite painter:
 * - Anchors every Form-1 control through `roP5AnchoredLayout` / `fnUiAdjustAreaByAnchor`
 *   (@0x199e24) matching `cFormInGame::OnConstruct` @0x14be44 and `SetFormPos` @0x19accc.
 * - Controls from `1_0.bin` (800x640 authored header, 91 registered controls):
 *   - Pass/Item top-left frame: regs 44..48 (set 3, dataIdx 0..4, 249x123 @ (0,0), anc 0x00)
 *     + pass-character portrait slots (set 3): main `regs 0..19` frames
 *       `5/9/10/7`, `21/25/26/23`, `6/19/11/8`, `22/28/27/24`; sub/side
 *       `regs 23..41` frames `16/17/18/15`, `33/34/35/32`, `12/20/13/14`,
 *       `29/36/30/31`; pass header/toggle regs 42..48 + 83/84 (set 3:0..4)
 *     + item slot reg 19 / draw boxes regs 20..21 (set 3, big dataIdx 5 /
 *       small dataIdx 21 via `IsUseSmallUi` @0x18135a)
 *   - MenuBut top-right: regs 49..53 (set 231, dataIdx 0/1/2/4/3, 109x110, anc 0x80 -> x=W-109, y=0)
 *     + touch `_pnlMenuBut` reg 86 (idWord 0x4001, 100x100, anc 0x80 -> x=W-100, y=0)
 *   - Unread badge top-right: regs 54..56 (set 30, dataIdx 0..2, anc 0x80)
 *   - BackButton bottom-center: regs 57..61 (set 6, dataIdx 0..3, 113x55, anc 0x78) + touch reg 87
 *   - Observe button bottom-left: regs 62..69 (set 919, dataIdx 0..7, anc 0x08) + touch regs 88..89
 *   - Talk/Action button bottom-right: regs 72..75 (set 8, dataIdx 0..3, anc 0x88) + touch reg 90
 * @module ui/rop5/hud
 */
import { roP5AnchoredLayout, roP5AdjustAreaByAnchor } from '../core/coords.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import { ROP5_INVEN_FORM_ID } from './inven.js';

export const ROP5_HUD_FORM_ID = 1;

/** `_pnlMenuBut` reg 86 (gameui 1_0.bin @2924, idWord 0x4001, field [form+0x1dc], anchor 0x80)
 *  and its art twin regs 49..53 (sprite set 231 under anchor-0x80 parent panel @1400;
 *  `SetFormPos` @0x19accc keeps form 1 at origin; only `SetBackButtonPosition` @0x14aedc moves reg 87). */
export const ROP5_HUD_MENUBUT = Object.freeze({
  reg: 86,
  blobOffset: 2924,
  idWord: 0x4001,
  anchor: 0x80,
  rect: Object.freeze({ x: 0, y: 0, w: 100, h: 100 }), // BeenHit [x,x+w) @0x19f84c/@0x19f85c, anchored right via 0x80
  artSize: Object.freeze({ w: 109, h: 110 }), // regs 49..53 authored size under anchor-0x80 parent
  handler: 0x14b778, // cFormInGame::_pnlMenuBut__OnKeypress
  sound: 0x11, // PlayUISoundFx(0x11) @0x14b7cc-d4 -> SET_31[17]
  art: Object.freeze({ // ChangeMotSpr(form, 1, s) @0x14aff4 shows exactly one of these
    rest: Object.freeze({ reg: 49, field: 0x148, setNo: 231, dataIdx: 0 }),
    appear: Object.freeze({ reg: 50, field: 0x14c, setNo: 231, dataIdx: 1 }),
    closeOther: Object.freeze({ reg: 51, field: 0x150, setNo: 231, dataIdx: 2 }),
    closeMenu: Object.freeze({ reg: 52, field: 0x154, setNo: 231, dataIdx: 4 }),
    pressed: Object.freeze({ reg: 53, field: 0x158, setNo: 231, dataIdx: 3 }),
  }),
});

/** Staged Form-1 (`1_0.bin`) HUD control descriptors for native anchored painting and touch wiring. */
export const ROP5_HUD_CONTROLS = Object.freeze({
  passPanel: Object.freeze({
    reg: 44, setNo: 3, dataIdx: 0, anchor: 0x00,
    authored: Object.freeze({ x: 0, y: 0, w: 249, h: 123 }),
    art: Object.freeze({
      rest: Object.freeze({ reg: 44, setNo: 3, dataIdx: 0 }),
      appear: Object.freeze({ reg: 45, setNo: 3, dataIdx: 1 }),
      open: Object.freeze({ reg: 46, setNo: 3, dataIdx: 4 }),
      pressed: Object.freeze({ reg: 48, setNo: 3, dataIdx: 3 }),
      disappear: Object.freeze({ reg: 47, setNo: 3, dataIdx: 2 }),
    }),
  }),
  passToggle: Object.freeze({
    reg: 83, offReg: 83, onReg: 84, touchReg: 83, anchor: 0x00, sound: 0x10,
    authored: Object.freeze({ x: 0, y: 94, w: 112, h: 106 }),
    touchAuthored: Object.freeze({ x: 0, y: 94, w: 112, h: 106 }),
  }),
  itemSlot: Object.freeze({
    reg: 19, touchReg: 85, setNo: 3, bigDataIdx: 5, smallDataIdx: 21, anchor: 0x00, sound: 8,
    handler: 0x14b82c,
    authored: Object.freeze({ x: 0, y: 0, w: 144, h: 195 }),
    touchAuthored: Object.freeze({ x: 0, y: -5, w: 163, h: 94 }),
    drawBoxBig: Object.freeze({
      reg: 20, anchor: 0x00,
      authored: Object.freeze({ x: 1, y: 52, w: 108, h: 108 }),
    }),
    drawBoxSmall: Object.freeze({
      reg: 21, anchor: 0x00,
      authored: Object.freeze({ x: 18, y: 48, w: 60, h: 60 }),
    }),
  }),
  unreadBadge: Object.freeze({
    reg: 54, setNo: 30, dataIdx: 0, anchor: 0x80,
    authored: Object.freeze({ x: 24, y: 0, w: 46, h: 46 }),
    variants: Object.freeze({
      one: Object.freeze({ reg: 55, setNo: 30, dataIdx: 1, authored: Object.freeze({ x: 6, y: 0, w: 35, h: 34 }) }),
      two: Object.freeze({ reg: 54, setNo: 30, dataIdx: 0, authored: Object.freeze({ x: 0, y: 0, w: 46, h: 34 }) }),
      three: Object.freeze({ reg: 56, setNo: 30, dataIdx: 2, authored: Object.freeze({ x: 0, y: 0, w: 57, h: 34 }) }),
    }),
  }),
  backBtn: Object.freeze({
    reg: 57, touchReg: 87, setNo: 6, dataIdx: 0, anchor: 0x78,
    handler: 0x14b714,
    authored: Object.freeze({ x: 344, y: 0, w: 113, h: 55 }),
    touchAuthored: Object.freeze({ x: 348, y: 0, w: 105, h: 53 }),
    art: Object.freeze({
      rest: Object.freeze({ reg: 58, setNo: 6, dataIdx: 0 }),
      appear: Object.freeze({ reg: 59, setNo: 6, dataIdx: 1 }),
      pressed: Object.freeze({ reg: 61, setNo: 6, dataIdx: 3 }),
      disappear: Object.freeze({ reg: 60, setNo: 6, dataIdx: 2 }),
    }),
  }),
  observeBtn: Object.freeze({
    reg: 62, touchReg: 88, activatedTouchReg: 89, setNo: 919, dataIdx: 0, anchor: 0x08, sound: 0xa5,
    handler: 0x14b2d8, activatedHandler: 0x14b270,
    authored: Object.freeze({ x: -51, y: 46, w: 84, h: 85 }),
    touchAuthored: Object.freeze({ x: 0, y: 0, w: 79, h: 82 }),
    art: Object.freeze({
      rest: Object.freeze({ reg: 62, setNo: 919, dataIdx: 0 }),
      appear: Object.freeze({ reg: 63, setNo: 919, dataIdx: 1 }),
      pressed: Object.freeze({ reg: 65, setNo: 919, dataIdx: 3 }),
      disappear: Object.freeze({ reg: 64, setNo: 919, dataIdx: 2 }),
      activatedRest: Object.freeze({ reg: 66, setNo: 919, dataIdx: 4 }),
      activatedAppear: Object.freeze({ reg: 67, setNo: 919, dataIdx: 5 }),
      activatedPressed: Object.freeze({ reg: 69, setNo: 919, dataIdx: 7 }),
      activatedDisappear: Object.freeze({ reg: 68, setNo: 919, dataIdx: 6 }),
    }),
  }),
  talkBtn: Object.freeze({
    reg: 72, touchReg: 90, setNo: 8, dataIdx: 0, anchor: 0x88, sound: 3,
    handler: 0x14b3e8,
    authored: Object.freeze({ x: 112, y: 114, w: 99, h: 85 }),
    touchAuthored: Object.freeze({ x: 0, y: 0, w: 136, h: 115 }),
    art: Object.freeze({
      rest: Object.freeze({ reg: 72, setNo: 8, dataIdx: 0 }),
      appear: Object.freeze({ reg: 73, setNo: 8, dataIdx: 1 }),
      pressed: Object.freeze({ reg: 75, setNo: 8, dataIdx: 3 }),
      disappear: Object.freeze({ reg: 74, setNo: 8, dataIdx: 2 }),
    }),
  }),
});

/** Form-1 (`1_0.bin`) pass-character slot + toggle art (`SET_3`).
 *  Portrait frame rows follow the native main (`regs 0..19`) and sub/side
 *  (`regs 23..41`) control sets; toggle state uses regs 83 (off) / 84 (on)
 *  with the pass header frames (`0` closed, `4` open) at `passToggle`. */
export const ROP5_HUD_PASS = Object.freeze({
  setNo: 3,
  slotCount: 4,
  mainFrames: Object.freeze([
    Object.freeze([5, 9, 10, 7]),
    Object.freeze([21, 25, 26, 23]),
    Object.freeze([6, 19, 11, 8]),
    Object.freeze([22, 28, 27, 24]),
  ]),
  sideFrames: Object.freeze([
    Object.freeze([16, 17, 18, 15]),
    Object.freeze([33, 34, 35, 32]),
    Object.freeze([12, 20, 13, 14]),
    Object.freeze([29, 36, 30, 31]),
  ]),
  toggle: Object.freeze({
    setNo: 3, offReg: 83, onReg: 84,
    offDataIdx: 8, onDataIdx: 7, pressedDataIdx: 10,
    offSmallDataIdx: 24, onSmallDataIdx: 23, pressedSmallDataIdx: 26,
    collapsedRect: Object.freeze({ x: 109, y: 52, w: 55, h: 108 }),
    openRect: Object.freeze({ x: 0, y: 52, w: 164, h: 56 }),
  }),
});

function normSurface(surface) {
  const w = Number.isInteger(surface?.width) && surface.width > 0 ? surface.width : 960;
  const h = Number.isInteger(surface?.height) && surface.height > 0 ? surface.height : 640;
  return { w, h };
}

function formRect(anchored, form, reg, fallback) {
  const ctrl = anchored && form?.regOrder ? form.regOrder[reg] : null;
  const rect = ctrl ? anchored.get(ctrl) : null;
  return Object.freeze(rect ? { ...rect } : { ...fallback });
}

function shiftedRect(rect, dx, dy) {
  return Object.freeze({ x: rect.x + dx, y: rect.y + dy, w: rect.w, h: rect.h });
}

/**
 * Native bottom-button origins on 960x640 (`ingame_hud_dialogue`):
 * the anchored containers sit at back (424,585), observe (-51,509) and
 * talk (749,441). `SetBackButtonPosition` @0x14aedc shifts only the back
 * art to (264,585). The `1_919.bin` / `1_8.bin` sprite frame parts already
 * carry observe (+50,+46) and talk (+101,+106) internally, so the painted
 * art lands at observe (-1,555) and talk (850,547) with NO extra offset
 * here — adding either offset again double-shifts the rendered sprite.
 * The web hit target follows the shifted back art. Keeping reg 87 at its
 * authored anchor would make the arrow inert and steal a field tap 160px away.
 */
const HUD_BACK_SHIFT_X = -160;

/** Resolve all Form-1 HUD control rects on `surface` via `fnUiAdjustAreaByAnchor` @0x199e24. */
export function roP5HudLayout(form = null, surface = null) {
  const parent = normSurface(surface);
  const anchored = form && Array.isArray(form.regOrder)
    ? roP5AnchoredLayout(form, parent.w, parent.h)
    : null;
  const adj = (rect, anc) => roP5AdjustAreaByAnchor(parent, rect, anc, 0, 0);
  const C = ROP5_HUD_CONTROLS;
  const menuArtDef = adj({ x: 0, y: 0, w: ROP5_HUD_MENUBUT.artSize.w, h: ROP5_HUD_MENUBUT.artSize.h }, ROP5_HUD_MENUBUT.anchor);
  const menuButDef = adj(ROP5_HUD_MENUBUT.rect, ROP5_HUD_MENUBUT.anchor);
  return Object.freeze({
    surface: Object.freeze({ width: parent.w, height: parent.h }),
    passPanel: formRect(anchored, form, C.passPanel.reg, adj(C.passPanel.authored, C.passPanel.anchor)),
    passToggle: formRect(anchored, form, C.passToggle.touchReg, adj(C.passToggle.touchAuthored, C.passToggle.anchor)),
    itemSlot: formRect(anchored, form, C.itemSlot.reg, adj(C.itemSlot.authored, C.itemSlot.anchor)),
    itemTouch: formRect(anchored, form, C.itemSlot.touchReg, adj(C.itemSlot.touchAuthored, C.itemSlot.anchor)),
    itemDrawBoxBig: formRect(anchored, form, C.itemSlot.drawBoxBig.reg, adj(C.itemSlot.drawBoxBig.authored, C.itemSlot.drawBoxBig.anchor)),
    itemDrawBoxSmall: formRect(anchored, form, C.itemSlot.drawBoxSmall.reg, adj(C.itemSlot.drawBoxSmall.authored, C.itemSlot.drawBoxSmall.anchor)),
    passFace: formRect(anchored, form, 42, adj({ x: -10, y: -22, w: 250, h: 160 }, 0x00)),
    passName: formRect(anchored, form, 43, adj({ x: 74, y: -8, w: 64, h: 210 }, 0x00)),
    observeCountSingle: formRect(anchored, form, 70, adj({ x: 7, y: 53, w: 20, h: 27 }, 0x08)),
    observeCountDouble: formRect(anchored, form, 71, adj({ x: 7, y: 53, w: 60, h: 27 }, 0x08)),
    passTabCollapsed: Object.freeze({ x: 109, y: 52, w: 55, h: 108 }),
    passTabOpen: Object.freeze({ x: 0, y: 52, w: 164, h: 56 }),
    menuArt: formRect(anchored, form, ROP5_HUD_MENUBUT.art.rest.reg, menuArtDef),
    menuBut: formRect(anchored, form, ROP5_HUD_MENUBUT.reg, menuButDef),
    unreadBadge: formRect(anchored, form, C.unreadBadge.reg, adj(C.unreadBadge.authored, C.unreadBadge.anchor)),
    unreadOne: formRect(anchored, form, C.unreadBadge.variants.one.reg, adj(C.unreadBadge.variants.one.authored, C.unreadBadge.anchor)),
    unreadTwo: formRect(anchored, form, C.unreadBadge.variants.two.reg, adj(C.unreadBadge.variants.two.authored, C.unreadBadge.anchor)),
    unreadThree: formRect(anchored, form, C.unreadBadge.variants.three.reg, adj(C.unreadBadge.variants.three.authored, C.unreadBadge.anchor)),
    backBtn: shiftedRect(formRect(anchored, form, C.backBtn.reg, adj(C.backBtn.authored, C.backBtn.anchor)), HUD_BACK_SHIFT_X, 0),
    backTouch: shiftedRect(formRect(anchored, form, C.backBtn.touchReg, adj(C.backBtn.touchAuthored, C.backBtn.anchor)), HUD_BACK_SHIFT_X, 0),
    observeBtn: formRect(anchored, form, C.observeBtn.reg, adj(C.observeBtn.authored, C.observeBtn.anchor)),
    observeTouch: formRect(anchored, form, C.observeBtn.touchReg, adj(C.observeBtn.touchAuthored, C.observeBtn.anchor)),
    talkBtn: formRect(anchored, form, C.talkBtn.reg, adj(C.talkBtn.authored, C.talkBtn.anchor)),
    talkTouch: formRect(anchored, form, C.talkBtn.touchReg, adj(C.talkBtn.touchAuthored, C.talkBtn.anchor)),
  });
}

/** Native anchored touch rect of `_pnlMenuBut` (reg 86, anchor 0x80 -> x = W - 100, y = 0). */
export function roP5HudMenuButRect(surface = null, form = null) {
  return roP5HudLayout(form, surface).menuBut;
}

/** Gap between the `도구 >` item touch panel and the F26 MapName ribbon. */
export const ROP5_HUD_MAPNAME_GAP = 6;

/** Native F26 MapName ribbon/text metrics (`SET_70` banner + centred pool text). */
export const ROP5_HUD_MAPNAME = Object.freeze({
  setNo: 70,
  ribbon: Object.freeze({ w: 355, h: 43 }),
  text: Object.freeze({ dx: 22, dy: 21, w: 355, h: 30 }),
});

function hudMapNameLower(kind) {
  if (typeof kind === 'string') {
    const k = kind.toLowerCase();
    return k === 'lower' || k === 'd' || k === 'dtext' || k === 'sub';
  }
  if (kind && typeof kind === 'object') {
    if (typeof kind.kind === 'string') return hudMapNameLower(kind.kind);
    if (kind.isLower !== undefined) return Boolean(kind.isLower);
    if (kind.lower !== undefined) return Boolean(kind.lower);
    if (kind.ribbon !== undefined && typeof kind.ribbon === 'string') return hudMapNameLower(kind.ribbon);
    if (kind.smallUi !== undefined) return !kind.smallUi;
    return false;
  }
  // Legacy second argument `smallUi`: true selected upper 0..2, false lower 3..5.
  if (typeof kind === 'boolean') return !kind;
  return false;
}

/**
 * Native MapName banner sprite for a fade state (`0` appear, `1` idle, `2` close).
 * Upper title ribbon (`uText`) uses `SET_70:0..2`; lower sub-ribbon (`dText`)
 * uses `SET_70:3..5`. `kind` accepts `'upper'` (default) / `'lower'`,
 * `{ kind }` / `{ isLower }`, or the legacy `smallUi` boolean.
 */
export function rop5HudMapNameSprite(state = 1, kind = 'upper') {
  const s = Number.isInteger(state) ? Math.max(0, Math.min(2, state)) : 1;
  const dataIdx = (hudMapNameLower(kind) ? 3 : 0) + s;
  return Object.freeze({ setNo: ROP5_HUD_MAPNAME.setNo, dataIdx, cutIdx: 0, ribbon: true });
}

/**
 * Safe F26 MapName placement (`P5-UI-19`): the ribbon/text is anchored strictly
 * BELOW the full `itemBut` touch rect (`0,-5,163,94` on 960x640), so `'도구 >'`
 * can never cover the `'폐'` of `'폐쇄된 공사장'`. The returned rects are
 * absolute design-space coordinates and never intersect `itemBut`.
 */
export function rop5HudMapNameRect(surface = null, form = null) {
  const layout = roP5HudLayout(form, surface);
  const item = layout.itemTouch;
  const x = Math.max(24, item.x);
  const y = Math.max(24, item.y + item.h + ROP5_HUD_MAPNAME_GAP);
  const ribbon = Object.freeze({ x, y, w: ROP5_HUD_MAPNAME.ribbon.w, h: ROP5_HUD_MAPNAME.ribbon.h });
  const text = Object.freeze({
    x: x + ROP5_HUD_MAPNAME.text.dx,
    y: y + ROP5_HUD_MAPNAME.text.dy,
    w: ROP5_HUD_MAPNAME.text.w,
    h: ROP5_HUD_MAPNAME.text.h,
  });
  return Object.freeze({
    setNo: ROP5_HUD_MAPNAME.setNo,
    itemBut: Object.freeze({ ...item }),
    ribbon,
    text,
    clearOfItemBut: ribbon.y >= item.y + item.h,
  });
}

function rectsIntersect(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** True when a MapName ribbon/text placement would collide with the `도구 >` touch panel. */
export function rop5HudMapNameOverlaps(rects, surface = null, form = null) {
  if (!rects) return false;
  const item = roP5HudLayout(form, surface).itemTouch;
  const boxes = [rects.ribbon, rects.text, rects].filter(Boolean);
  return boxes.some((r) => rectsIntersect(item, r));
}

const HUD_LAYOUT_TOUCH_KEY = Object.freeze({
  menuBut: 'menuBut',
  itemBut: 'itemTouch',
  backBtn: 'backTouch',
  talkBtn: 'talkTouch',
  passToggle: 'passToggle',
  observeBtn: 'observeTouch',
});

/** Resolved Form-1 touch rect for any supported HUD control key (`menuBut`, `itemBut`, `backBtn`, `talkBtn`, `passToggle`, `observeBtn`). */
export function rop5HudControlRect(control, surface = null, form = null) {
  const layoutKey = HUD_LAYOUT_TOUCH_KEY[control];
  if (!layoutKey) return null;
  return roP5HudLayout(form, surface)[layoutKey] ?? null;
}

/** Unread badge sprite variant (`SET_30` dataIdx `1`: 1..9, `0`: 10..99, `2`: >99) matching `GameUtil_UIHandler_UpdateCount @0x18b944`. */
export function rop5HudUnreadVariant(unreadCount) {
  const n = Number(unreadCount);
  if (!Number.isFinite(n) || n <= 0) return null;
  const V = ROP5_HUD_CONTROLS.unreadBadge.variants;
  if (n <= 9) return V.one;
  if (n <= 99) return V.two;
  return V.three;
}

/**
 * Genuine unlocked-UNSEEN alert count for the Pause `||` badge (`P5-UI-20`).
 * The HUD must never draw the red dot just because collection entries are
 * unlocked: only entries the player has not inspected yet are alerts.
 * Accepts either explicit `{unseen}` or `{unlocked, seen}` counters and always
 * clamps to a non-negative integer.
 */
export function rop5HudNotificationCount(opts = {}) {
  const raw = opts.unseen !== undefined ? opts.unseen : Number(opts.unlocked ?? 0) - Number(opts.seen ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.trunc(raw);
}

/** Per-control `AvailableTouchForTuto(idx)` args from the native `cFormInGame` handlers. */
export const ROP5_HUD_TUTO_IDX = Object.freeze({
  menuBut: -1, // _pnlMenuBut__OnKeypress @0x14b78e
  itemBut: 0, // _pnlItemBut__OnKeypress @0x14b834
  backBtn: -1, // _pnlBackBut__OnKeypress @0x14b71c
  talkBtn: -1, // _pnlTalkBut__OnKeypress @0x14b3f0
  passToggle: -1, // _pnlToggleOnBut @0x14b478 / _pnlToggleOffBut @0x14b504
  observeBtn: 19, // _pnlTouch_ObserveBtn__OnKeypress @0x14b2e6 (0x13)
});

function hudControlTutoAllowed(control, state = {}) {
  if (typeof state?.tutoAvailableFor === 'function') {
    return Boolean(state.tutoAvailableFor(ROP5_HUD_TUTO_IDX[control] ?? -1));
  }
  return state?.tutoAvailable !== undefined ? Boolean(state.tutoAvailable) : true;
}

/**
 * `도구 >` press intent (`P5-UI-07`): when the pass slot is empty the control
 * must surface a disabled/empty state and CONSUME the touch, never let it fall
 * through to a scene hotspot (`hud.js` no-item guard). With an item present it
 * opens the Inven drawer.
 */
export function rop5HudItemIntent(state = {}) {
  const { itemActive = false, closeMode = -1 } = state;
  if (!hudControlTutoAllowed('itemBut', state)) return Object.freeze({ kind: 'locked', enabled: false, consumesTouch: true });
  if (closeMode !== -1) return Object.freeze({ kind: 'busy', enabled: false, consumesTouch: true });
  if (!itemActive) return Object.freeze({ kind: 'empty', enabled: false, consumesTouch: true });
  return Object.freeze({ kind: 'inven', enabled: true, consumesTouch: true });
}

/** cflUiDrawPanel::CheckAreaTouchTypeState @0x1a067e on the captured panel: press 1; move inside 1 / outside 2;
 *  release inside 3 / outside 4; anything else 0. */
export function roP5HudTouchType(phase, inside) {
  if (phase === 'press') return 1;
  if (phase === 'moved') return inside ? 1 : 2;
  if (phase === 'release') return inside ? 3 : 4;
  return 0;
}

/** The handler's gates @0x14b786-0x14b7be in native order; null = pass. `art` = the one visible art key. */
export function roP5HudMenuButGate({ guestFlag, tutoAvailable, closeMode, art }) {
  if (guestFlag !== 0) return 'guest-flag @0x14b786';
  if (!tutoAvailable) return 'tutorial @0x14b792';
  if (closeMode !== -1) return 'close-mode @0x14b79a';
  if (art === 'appear') return 'appear-shown @0x14b7a2'; // reg 50 [form+0x14c] must be hidden
  if (art === 'closeMenu') return 'close-menu-shown @0x14b7ac'; // reg 52 [form+0x154]
  if (art === 'closeOther') return 'close-other-shown @0x14b7b6'; // reg 51 [form+0x150]
  return null;
}

/** The handler's verdict per type (table @0x14b814); every gated event ends in [form+0x235]=1 @0x14b7f2 (`consumed`). */
export function roP5HudMenuButVerdict(type) {
  if (type === 3) return Object.freeze({ type, art: 'closeMenu', closeThisForm: 0, sound: ROP5_HUD_MENUBUT.sound, consumed: true });
  if (type === 1) return Object.freeze({ type, art: 'pressed', closeThisForm: null, sound: null, consumed: true });
  if (type === 2 || type === 4) return Object.freeze({ type, art: 'rest', closeThisForm: null, sound: null, consumed: true });
  return Object.freeze({ type, art: null, closeThisForm: null, sound: null, consumed: true });
}

const HUD_CONTROL_GATES = Object.freeze({
  menuBut: (s) => {
    if (s.tutorialActive === true) return 'tutorial-active @0x14c23e';
    return roP5HudMenuButGate({ ...s, tutoAvailable: hudControlTutoAllowed('menuBut', s) ? 1 : 0 });
  },
  itemBut: (s) => {
    const { closeMode = -1, itemActive = false, equippedItem = null, passArt = 'rest' } = s;
    if (!hudControlTutoAllowed('itemBut', s)) return 'tutorial @0x14b842';
    if (!itemActive && !hudEquippedValid(equippedItem)) return 'no-item @0x14b838';
    if (closeMode !== -1) return 'close-mode @0x14b84a';
    if (passArt === 'appear' || passArt === 'disappear') return `pass-busy:${passArt}`;
    return null;
  },
  backBtn: (s) => {
    const { closeMode = -1, backVisible = false, mapBackScp = -1, backArt = 'rest' } = s;
    if (!hudControlTutoAllowed('backBtn', s)) return 'tutorial @0x14b726';
    if (!backVisible && !(Number.isInteger(mapBackScp) && mapBackScp >= 0)) return 'back-hidden @0x14aedc';
    if (closeMode !== -1) return 'close-mode @0x14b722';
    if (backArt === 'appear' || backArt === 'disappear') return `back-busy:${backArt}`;
    return null;
  },
  talkBtn: (s) => {
    const { closeMode = -1, talkVisible = false, talkEvent = -1, talkArt = 'rest' } = s;
    if (!hudControlTutoAllowed('talkBtn', s)) return 'tutorial @0x14b3fa';
    if (!talkVisible && !(Number.isInteger(talkEvent) && talkEvent >= 0)) return 'talk-hidden @0x14b3f4';
    if (closeMode !== -1) return 'close-mode @0x14b402';
    if (talkArt === 'appear' || talkArt === 'disappear') return `talk-busy:${talkArt}`;
    return null;
  },
  passToggle: (s) => {
    const { closeMode = -1 } = s;
    if (!hudControlTutoAllowed('passToggle', s)) return 'tutorial @0x14b482';
    if (closeMode !== -1) return 'close-mode @0x14b8c0';
    return null;
  },
  observeBtn: (s) => {
    const { guestFlag = 0, closeMode = -1, observeVisible = false, observeArt = 'rest' } = s;
    if (s.tutorialActive === true) return 'tutorial-active @0x14c23e';
    if (!hudControlTutoAllowed('observeBtn', s)) return 'tutorial @0x14b2ec';
    if (guestFlag !== 0) return 'guest-flag @0x14b2e4';
    if (!observeVisible) return 'observe-hidden @0x14b2ec';
    if (closeMode !== -1) return 'close-mode @0x14b2f4';
    if (observeArt === 'appear' || observeArt === 'disappear'
      || observeArt === 'activatedAppear' || observeArt === 'activatedDisappear') {
      return `observe-busy:${observeArt}`;
    }
    return null;
  },
});

/** Uniform Form-1 control gate matching ARM32 `cFormInGame` handlers (`guestFlag` only blocks `menuBut` and `observeBtn`). */
export function rop5HudControlGate(control, state = {}) {
  const gate = HUD_CONTROL_GATES[control];
  if (!gate) return `unknown-control:${control}`;
  return gate(state);
}

const HUD_CONTROL_ACTIONS = Object.freeze({
  itemBut: Object.freeze({ artKey: 'passArt', releaseArt: 'open', closeThisForm: ROP5_INVEN_FORM_ID, sound: ROP5_HUD_CONTROLS.itemSlot.sound }),
  backBtn: Object.freeze({ artKey: 'backArt', releaseArt: 'disappear', closeThisForm: 1, sound: null, op132: true }),
  talkBtn: Object.freeze({ artKey: 'talkArt', releaseArt: 'disappear', closeThisForm: null, sound: ROP5_HUD_CONTROLS.talkBtn.sound, runTalk: true }),
});

/** An equipped item (`useMode` 1) badge is live only with a real icon set.
 *  The `SET_03` row-0 placeholder (item 0, `none`) and the `-1` empty
 *  sentinel are never equipped tools, however stale a cached badge is. */
function hudEquippedValid(equippedItem) {
  if (!equippedItem || typeof equippedItem !== 'object') return false;
  if (Number.isInteger(equippedItem.itemIdx) && equippedItem.itemIdx <= 0) return false;
  return Number.isInteger(equippedItem.imgSet) && equippedItem.imgSet >= 0;
}

function hudArtForType(type, pressedArt = 'pressed', restArt = 'rest') {
  if (type === 1) return pressedArt;
  if (type === 2 || type === 4) return restArt;
  return null;
}

function observeControlVerdict(type, active) {
  if (type !== 3) {
    const pressedArt = active ? 'activatedPressed' : 'pressed';
    const restArt = active ? 'activatedRest' : 'rest';
    return Object.freeze({
      type,
      art: hudArtForType(type, pressedArt, restArt),
      closeThisForm: null,
      sound: null,
      refusal: null,
      consumed: true,
    });
  }
  // [P5-G26] release-inside REQUESTS observe (NetCB_UseObserve req 0x13,
  // a consumable): the verdict carries observeOn and NO refusal — the boot
  // dispatch answers it through the offline grant policy (core/net.js) and
  // latches observeActive, instead of refusing unconditionally offline.
  return Object.freeze({
    type,
    art: 'activatedRest',
    closeThisForm: null,
    sound: ROP5_HUD_CONTROLS.observeBtn.sound,
    refusal: null,
    observeOn: true,
    consumed: true,
  });
}

/** Uniform touch verdict for any Form-1 HUD control (`type`: `1` press/move-in, `2/4` out, `3` release-inside). */
export function rop5HudControlVerdict(control, type, state = {}) {
  if (control === 'menuBut') return roP5HudMenuButVerdict(type);
  if (control === 'passToggle') {
    if (type !== 3) return Object.freeze({ type, art: null, closeThisForm: null, sound: null, togglePass: null, consumed: false });
    return Object.freeze({
      type,
      art: null,
      closeThisForm: null,
      sound: ROP5_HUD_CONTROLS.passToggle.sound,
      togglePass: state.passOpen !== true,
      consumed: true,
    });
  }
  if (control === 'observeBtn') return observeControlVerdict(type, state.observeActive === true);
  const spec = HUD_CONTROL_ACTIONS[control];
  if (!spec) return Object.freeze({ type, art: null, closeThisForm: null, sound: null, consumed: false });
  const art = type === 3 ? spec.releaseArt : hudArtForType(type);
  if (type !== 3) return Object.freeze({ type, art, closeThisForm: null, sound: null, consumed: true });
  return Object.freeze({
    type,
    art,
    closeThisForm: spec.closeThisForm,
    sound: spec.sound,
    ...(spec.op132 ? { mapBackScp: Number.isInteger(state.mapBackScp) ? state.mapBackScp : 0 } : {}),
    ...(spec.runTalk ? { talkEvent: Number.isInteger(state.talkEvent) ? state.talkEvent : 0 } : {}),
    // Equipped item (`useMode` 1): the `itemBut` hitbox is the unequip toggle.
    ...(control === 'itemBut' && hudEquippedValid(state.equippedItem)
      ? {
        unequip: true,
        equippedItem: Object.freeze({
          itemIdx: state.equippedItem.itemIdx ?? -1,
          imgSet: state.equippedItem.imgSet,
        }),
      }
      : {}),
    consumed: true,
  });
}

const HUD_HIT_ORDER = Object.freeze(['menuBut', 'passToggle', 'itemBut', 'backBtn', 'observeBtn', 'talkBtn']);

function inRect(r, x, y) {
  return Boolean(r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

/** Hit-test visible/enabled Form-1 HUD touch panels at `(x, y)` using `BeenHit` half-open `[x, x+w) x [y, y+h)`. */
export function rop5HudHitTest(x, y, surface = null, form = null, state = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const layout = roP5HudLayout(form, surface);
  for (const key of HUD_HIT_ORDER) {
    if (rop5HudControlGate(key, state) !== null) continue;
    const rect = layout[HUD_LAYOUT_TOUCH_KEY[key]];
    if (inRect(rect, x, y)) return key;
  }
  return null;
}

/** Gates that mean the control itself is absent (hidden sprite): a tap
 *  there belongs to the field behind, not to the HUD. Every other gate
 *  (tutorial, close-mode, busy art, guest, no-item) is a present panel
 *  whose handler consumed the touch natively ([form+0x235]=1). */
function hudGateConsumes(gate) {
  return !/-hidden\b/.test(String(gate ?? ''));
}

/** Step Form-1 HUD touch capture/release uniformly across all 6 Form-1 buttons (`press`/`moved`/`release`). */
export function rop5HudTouchStep(state = {}, touchPhase, x, y, surface = null, form = null) {
  const captured = state.capturedControl ?? null;
  let control = captured ?? (touchPhase === 'press' ? rop5HudHitTest(x, y, surface, form, state) : null);
  if (!control && touchPhase === 'press') {
    // P5-UI-07 + audit #08: a gated-but-present panel (`no-item` 도구,
    // tutorial-gated pause, ...) must still capture the press so it
    // never falls through to a scene hotspot behind the HUD. Absent
    // (pure *-hidden) controls keep the field tap.
    for (const key of HUD_HIT_ORDER) {
      if (!inRect(rop5HudControlRect(key, surface, form), x, y)) continue;
      const pressGate = rop5HudControlGate(key, state);
      if (pressGate === null || hudGateConsumes(pressGate)) { control = key; break; }
    }
  }
  if (!control) return null;
  const rect = rop5HudControlRect(control, surface, form);
  const inside = inRect(rect, x, y);
  const gate = rop5HudControlGate(control, state);
  if (gate !== null) {
    if (hudGateConsumes(gate)) {
      // The gated panel consumes BOTH the press and the release.
      // `verdict` is the inert type-0 row (with `gated: null`, the
      // established itemBut encoding) so the play loop's HUD dispatch
      // reports a handled touch without activating the control or
      // reaching a hotspot. `gate`/`refusal` keep the native reason.
      return Object.freeze({
        control,
        inside,
        gated: null,
        gate,
        refusal: gate,
        verdict: Object.freeze({ type: 0, art: null, closeThisForm: null, sound: null, consumed: true }),
        consumed: true,
        fallthrough: false,
        nextCaptured: touchPhase === 'release' || touchPhase === 'cancelled' ? null : control,
      });
    }
    return Object.freeze({
      control,
      inside,
      gated: gate,
      verdict: null,
      consumed: false,
      fallthrough: true,
      nextCaptured: touchPhase === 'release' || touchPhase === 'cancelled' ? null : control,
    });
  }
  const type = roP5HudTouchType(touchPhase, inside);
  const verdict = rop5HudControlVerdict(control, type, state);
  return Object.freeze({
    control,
    inside,
    gated: null,
    verdict,
    consumed: true,
    fallthrough: false,
    nextCaptured: touchPhase === 'release' || touchPhase === 'cancelled' ? null : control,
  });
}

function hudSpriteOp(role, rect, setNo, dataIdx, cutIdx = 0) {
  return Object.freeze({
    kind: 'sprite',
    stage: 'uiOverlay',
    role,
    x: rect.x,
    y: rect.y,
    sprite: Object.freeze({ setNo, dataIdx, cutIdx }),
  });
}

/** Frozen copy of a layout rect as a native panel clip, or `null` when absent. */
function hudClipOf(rect) {
  return rect ? Object.freeze({ x: rect.x, y: rect.y, w: rect.w, h: rect.h }) : null;
}

/**
 * Native parent-panel clips for the bottom corner sprites (`1_0.bin`
 * unregistered panels, 180x180 observe / 325x325 talk, anchored at the
 * sprite rect origin). The layout rects are the sprite rects
 * (`observeBtn` -51,509,84,85; `talkBtn` 749,441,99,85 on 960x640), so
 * the panel clip is that origin expanded to the panel size and
 * intersected with the surface: observe `[0, 509, 129, 131]`, talk
 * `[749, 441, 211, 199]` on 960x640 (the recorded native clips).
 */
const HUD_OBSERVE_PANEL_SIZE = Object.freeze({ w: 180, h: 180 });
const HUD_TALK_PANEL_SIZE = Object.freeze({ w: 325, h: 325 });

function hudPanelClipOf(layout, rect, panelSize) {
  if (!rect) return null;
  const x = Math.max(0, rect.x);
  const y = Math.max(0, rect.y);
  const right = Math.min(layout.surface.width, rect.x + panelSize.w);
  const bottom = Math.min(layout.surface.height, rect.y + panelSize.h);
  return hudClipOf({ x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) });
}

/**
 * MenuBut parent-panel clip (anchor-0x80 panel, `surface.width - 109, 0`,
 * 109x110): native `cFormInGame` clips every `231` leg to
 * `[851, 0, 109, 110]` on 960x640 in all states (`rest` as well as
 * `appear` / `closeOther`). The scene `sprite` wrapper forwards
 * `op.clip` to `paintSpriteOp`, which honours it uniformly.
 */
function hudMenuButClip(layout) {
  const { w, h } = ROP5_HUD_MENUBUT.artSize;
  return Object.freeze({ x: layout.surface.width - w, y: 0, w, h });
}

function hudMenuButSpriteOp(layout, entry, cutIdx = 0) {
  const base = hudSpriteOp('hud-menubut', layout.menuArt, entry.setNo, entry.dataIdx, cutIdx);
  return Object.freeze({ ...base, clip: hudMenuButClip(layout) });
}

function passPanelCharIds(passChars) {
  if (Array.isArray(passChars)) {
    const out = [];
    for (let i = 0; i < passChars.length; i += 1) {
      const entry = passChars[i];
      const raw = typeof entry === 'number' ? entry
        : (entry?.charId ?? entry?.id ?? entry?.char ?? entry?.index ?? i);
      if (Number.isInteger(raw) && raw >= 0) out.push(raw);
    }
    return out;
  }
  if (Number.isInteger(passChars) && passChars >= 0) return [passChars];
  if (passChars && Number.isInteger(passChars.mask)) {
    const out = [];
    for (let bit = 0; bit < 31; bit += 1) {
      if ((passChars.mask >>> bit) & 1) out.push(bit);
    }
    return out;
  }
  return [];
}

function passPanelSlotRect(layout, index, side) {
  const panel = layout.passPanel;
  const col = index % 4;
  const row = Math.floor(index / 4);
  const size = side ? 28 : 52;
  const x = panel.x + (side ? 8 + col * 36 : 4 + col * 60);
  const y = panel.y + (side ? 72 + row * 32 : 8 + row * 58);
  return Object.freeze({ x, y, w: size, h: size });
}

const HUD_PASS_MAIN_REGS = Object.freeze([1, 6, 11, 16]);

function pushPassPanelCharOps(ops, layout, passChars) {
  const chars = passPanelCharIds(passChars).slice(0, ROP5_HUD_PASS.slotCount);
  for (let i = 0; i < chars.length; i += 1) {
    const mainRow = ROP5_HUD_PASS.mainFrames[i] ?? ROP5_HUD_PASS.mainFrames[0];
    const slot = hudSpriteOp('hud-pass-slot', passPanelSlotRect(layout, i, false),
      ROP5_HUD_PASS.setNo, mainRow[0], 0);
    ops.push(Object.freeze({
      ...slot,
      slot: i,
      passIndex: i,
      charId: chars[i],
      reg: HUD_PASS_MAIN_REGS[i] ?? HUD_PASS_MAIN_REGS[0],
    }));
  }
}

function passPanelToggleOp(layout, passOpen, smallUi = false, cutIdx = 0) {
  const T = ROP5_HUD_PASS.toggle;
  const open = passOpen === true;
  const rect = open
    ? (layout.passTabOpen ?? { x: 0, y: 52, w: 164, h: 56 })
    : (layout.passTabCollapsed ?? { x: 109, y: 52, w: 55, h: 108 });
  const dataIdx = smallUi ? (open ? 23 : 24) : (open ? 7 : 8);
  const base = hudSpriteOp('hud-pass-toggle', rect, T.setNo, dataIdx, cutIdx);
  return Object.freeze({
    ...base,
    reg: open ? T.onReg : T.offReg,
    openReg: T.onReg,
    closedReg: T.offReg,
    passOpen: open,
  });
}

const HUD_ANIM_ALIASES = Object.freeze({
  menuBut: 'menuAnim',
  passPanel: 'passAnim',
  observeBtn: 'observeAnim',
  backBtn: 'backAnim',
  talkBtn: 'talkAnim',
});

const HUD_ANIM_SPECS = Object.freeze({
  menuBut: Object.freeze({
    artField: 'menuArt', setNo: 231, art: ROP5_HUD_MENUBUT.art,
    appear: Object.freeze(['appear']),
    close: Object.freeze(['closeMenu', 'closeOther', 'close']),
  }),
  passPanel: Object.freeze({
    artField: 'passArt', setNo: 3, art: ROP5_HUD_CONTROLS.passPanel.art,
    appear: Object.freeze(['appear']),
    close: Object.freeze(['disappear', 'close', 'closeMenu', 'open']),
  }),
  observeBtn: Object.freeze({
    artField: 'observeArt', setNo: 919, art: ROP5_HUD_CONTROLS.observeBtn.art,
    appear: Object.freeze(['appear', 'activatedAppear']),
    close: Object.freeze(['disappear', 'activatedDisappear', 'close']),
  }),
  backBtn: Object.freeze({
    artField: 'backArt', setNo: 6, art: ROP5_HUD_CONTROLS.backBtn.art,
    appear: Object.freeze(['appear']),
    close: Object.freeze(['disappear', 'close']),
  }),
  talkBtn: Object.freeze({
    artField: 'talkArt', setNo: 8, art: ROP5_HUD_CONTROLS.talkBtn.art,
    appear: Object.freeze(['appear']),
    close: Object.freeze(['disappear', 'close']),
  }),
});

const HUD_OBSERVE_ACTIVE_KEY = Object.freeze({
  rest: 'activatedRest',
  appear: 'activatedAppear',
  pressed: 'activatedPressed',
  disappear: 'activatedDisappear',
  activatedRest: 'activatedRest',
  activatedAppear: 'activatedAppear',
  activatedPressed: 'activatedPressed',
  activatedDisappear: 'activatedDisappear',
});

function hudObserveArtKey(hudState) {
  const active = hudState.observeActive === true;
  const raw = typeof hudState.observeArt === 'string' ? hudState.observeArt : null;
  if (active) {
    if (raw && HUD_CONTROLS_HAVE_OBSERVE(raw)) {
      const key = HUD_OBSERVE_ACTIVE_KEY[raw] ?? 'activatedRest';
      if (hudState.observeArt !== key) hudState.observeArt = key;
      return key;
    }
    if (hudState.observeArt !== 'activatedRest') hudState.observeArt = 'activatedRest';
    return 'activatedRest';
  }
  if (raw && Object.prototype.hasOwnProperty.call(ROP5_HUD_CONTROLS.observeBtn.art, raw)) {
    if (raw.startsWith('activated')) {
      const key = raw.slice('activated'.length).toLowerCase();
      const mapped = key.charAt(0).toLowerCase() + key.slice(1);
      const next = Object.prototype.hasOwnProperty.call(ROP5_HUD_CONTROLS.observeBtn.art, mapped) ? mapped : 'rest';
      hudState.observeArt = next;
      return next;
    }
    return raw;
  }
  return 'rest';
}

function HUD_CONTROLS_HAVE_OBSERVE(key) {
  return Object.prototype.hasOwnProperty.call(ROP5_HUD_CONTROLS.observeBtn.art, key);
}

function hudControlArt(hudState, key) {
  const spec = HUD_ANIM_SPECS[key];
  const artKey = key === 'observeBtn'
    ? hudObserveArtKey(hudState)
    : (HUD_ANIM_SPECS[key].art[hudState[spec.artField]] ? hudState[spec.artField] : 'rest');
  const entry = spec.art[artKey] ?? spec.art.rest;
  return { artKey, entry, setNo: entry.setNo ?? spec.setNo, dataIdx: entry.dataIdx };
}

function hudCutDataOf(cutData, setNo, dataIdx) {
  if (typeof cutData === 'function') {
    try {
      const direct = cutData(setNo, dataIdx);
      if (direct && Array.isArray(direct.cuts)) return direct;
    } catch {
      return null;
    }
    try {
      const byKey = cutData({ setNo, dataIdx });
      if (byKey && Array.isArray(byKey.cuts)) return byKey;
    } catch {
      return null;
    }
    return null;
  }
  if (!cutData || typeof cutData !== 'object') return null;
  const candidates = [
    cutData[`${setNo}:${dataIdx}`],
    cutData[`${setNo}/${dataIdx}`],
    cutData?.[setNo]?.[dataIdx],
    cutData?.[setNo]?.spriteDatas?.[dataIdx],
    cutData[dataIdx],
  ];
  if (cutData instanceof Map) {
    candidates.push(
      cutData.get(`${setNo}:${dataIdx}`),
      cutData.get(`${setNo}/${dataIdx}`),
      cutData.get(setNo)?.spriteDatas?.[dataIdx],
      cutData.get(dataIdx),
    );
  }
  for (const cand of candidates) {
    if (cand && Array.isArray(cand.cuts)) return cand;
  }
  if (typeof cutData.cutData === 'function') return cutData.cutData(setNo, dataIdx);
  if (typeof cutData.cut === 'function') return cutData.cut(setNo, dataIdx);
  return null;
}

function hudNormalizeCutData(data) {
  if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) return null;
  const declared = Number.isInteger(data.cutCount) && data.cutCount > 0
    ? data.cutCount : data.cuts.length;
  return { cuts: data.cuts, cutCount: Math.min(declared, data.cuts.length) };
}

function hudEnsureAnim(hudState, key, setNo, dataIdx) {
  if (!hudState.anims || typeof hudState.anims !== 'object') hudState.anims = {};
  const anims = hudState.anims;
  let anim = anims[key];
  const changed = !anim || typeof anim !== 'object' || anim.dataIdx !== dataIdx || anim.setNo !== setNo;
  if (changed) {
    anim = freshRoP5Anim(dataIdx);
    anim.setNo = setNo;
    anims[key] = anim;
  } else {
    const fresh = freshRoP5Anim(dataIdx);
    for (const field of Object.keys(fresh)) {
      if (anim[field] === undefined) anim[field] = fresh[field];
    }
  }
  const alias = HUD_ANIM_ALIASES[key];
  if (alias) hudState[alias] = anim;
  hudState[`${key}CutIdx`] = anim.cutIdx;
  return anim;
}

function hudResetControlToRest(hudState, key, spec) {
  const active = key === 'observeBtn' && hudState.observeActive === true;
  const restKey = active ? 'activatedRest' : 'rest';
  hudState[spec.artField] = restKey;
  const restEntry = spec.art[restKey] ?? spec.art.rest;
  const anim = hudEnsureAnim(hudState, key, restEntry.setNo ?? spec.setNo, restEntry.dataIdx);
  hudState[`${key}CutIdx`] = anim.cutIdx;
}

function hudStepOneControl(hudState, key, cutData) {
  const spec = HUD_ANIM_SPECS[key];
  const { artKey, setNo, dataIdx } = hudControlArt(hudState, key);
  const anim = hudEnsureAnim(hudState, key, setNo, dataIdx);
  const data = hudNormalizeCutData(hudCutDataOf(cutData, setNo, dataIdx));
  let ended = false;
  if (data) {
    const stepped = describeRoP5NextCut(data, anim);
    if (stepped?.state) Object.assign(anim, stepped.state);
    anim.setNo = setNo;
    ended = stepped?.ended === true || stepped?.wrapped === true;
  } else {
    ended = dataIdx !== undefined && (spec.close.includes(artKey) || spec.appear.includes(artKey));
  }
  hudState[`${key}CutIdx`] = anim.cutIdx;
  if (ended && (spec.close.includes(artKey) || spec.appear.includes(artKey))) {
    hudResetControlToRest(hudState, key, spec);
  }
}

/**
 * Advance every multi-cut Form-1 HUD sprite one frame (`cGameSprite::NextCut`
 * @0x192977 via `describeRoP5NextCut`). Mutates and returns `hudState`.
 * `cutData` may be a `(setNo, dataIdx) => spriteData` function, a mount-like
 * object, or a lookup map. One-shot appear/close states fall back to `rest`.
 */
export function stepRoP5HudAnims(hudState, cutData = null) {
  if (!hudState || typeof hudState !== 'object') return hudState;
  // First Process tick enters the form: before it, Form 1 draws nothing
  // (event staging f0 at t=0 carries no HUD ops at all).
  hudState.ticked = true;
  for (const key of Object.keys(HUD_ANIM_SPECS)) {
    hudStepOneControl(hudState, key, cutData);
  }
  return hudState;
}

/** Form-1 HUD badge digit metadata (`UpdateCount::OnDraw @0x18b8f0`):
 *  `SET_40` bitmap digits 11x16, align 9; columns at `SET_40 +0x60c/+0x60e`. */
export const ROP5_HUD_BADGE_DIGITS = Object.freeze({
  setNo: 32,
  dataIdx: 1,
  imgNo: 1,
  width: 11,
  height: 16,
  w: 11,
  h: 16,
  digitWidth: 11,
  digitHeight: 16,
  align: 9,
  bitmapDigits: true,
  digitCols: Object.freeze([0x60c, 0x60e]),
});

function hudSet40DigitArt(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  if (!rows) return null;
  let dv;
  if (rows instanceof ArrayBuffer) dv = new DataView(rows);
  else if (ArrayBuffer.isView(rows)) dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  else return null;
  if (dv.byteLength < 0x610) return null;
  return Object.freeze({ setNo: dv.getInt16(0x60c, true), imgNo: dv.getInt16(0x60e, true) });
}

function hudBadgeTextOp(role, box, text, fontSize, count, tables) {
  const art = hudSet40DigitArt(tables);
  return {
    kind: 'hud-badge-text',
    stage: 'uiOverlay',
    role,
    box,
    text,
    count,
    fontSize,
    ...ROP5_HUD_BADGE_DIGITS,
    digits: ROP5_HUD_BADGE_DIGITS,
    digitStrip: ROP5_HUD_BADGE_DIGITS,
    imageSetNo: ROP5_HUD_BADGE_DIGITS.setNo,
    imageIdx: ROP5_HUD_BADGE_DIGITS.imgNo,
    ...(art ? { setNo: art.setNo, imgNo: art.imgNo, dataIdx: art.imgNo } : {}),
  };
}

function hudObserveCountOp(box, count) {
  const plus = count > 99;
  const art = {
    setNo: 1184,
    imgNo: 3,
    width: 20,
    height: 27,
    w: 20,
    h: 27,
    digitWidth: 20,
    digitHeight: 27,
  };
  return Object.freeze({
    kind: 'hud-badge-text',
    stage: 'uiOverlay',
    role: 'hud-observe-count',
    box,
    text: String(count),
    count,
    fontSize: 27,
    imageSetNo: 1184,
    imageIdx: 3,
    dataIdx: 3,
    digitW: 20,
    digitH: 27,
    plusImageIdx: 24,
    plus,
    showPlus: plus,
    ...art,
    digits: Object.freeze(art),
    digitStrip: Object.freeze(art),
    plusArt: plus ? Object.freeze({ imageSetNo: 1184, imageIdx: 24, digitW: 20, digitH: 27 }) : null,
  });
}

function hudAnimCut(opts, key, fallback = 0) {
  const sources = [opts?.hudState?.anims, opts?.anims, opts?.hudState];
  for (const source of sources) {
    const entry = source?.[key];
    if (Number.isInteger(entry)) return entry;
    if (entry && Number.isInteger(entry.cutIdx)) return entry.cutIdx;
    if (entry && Number.isInteger(entry.anim?.cutIdx)) return entry.anim.cutIdx;
  }
  const alias = opts?.[HUD_ANIM_ALIASES[key]];
  if (alias && Number.isInteger(alias.cutIdx)) return alias.cutIdx;
  const direct = opts?.[`${key}CutIdx`] ?? opts?.cutIdx?.[key];
  return Number.isInteger(direct) ? direct : fallback;
}

/** Single-pass art for one Form-1 control (`cFormInGame`, `1_0.bin`). */
function hudDrawControlArt(ctx, key) {
  const C = ROP5_HUD_CONTROLS;
  if (key === 'menuBut') {
    const artKey = ROP5_HUD_MENUBUT.art[ctx.menuArt] ? ctx.menuArt : 'rest';
    const entry = ROP5_HUD_MENUBUT.art[artKey];
    return { artKey, entry, setNo: entry.setNo, dataIdx: entry.dataIdx, cutIdx: hudAnimCut(ctx.animOpts, 'menuBut', 0) };
  }
  if (key === 'backBtn') {
    const entry = C.backBtn.art[ctx.backArt] ?? C.backBtn.art.rest;
    return { artKey: ctx.backArt, entry, setNo: entry.setNo, dataIdx: entry.dataIdx, cutIdx: hudAnimCut(ctx.animOpts, 'backBtn', 0) };
  }
  if (key === 'observeBtn') {
    const entry = observeDrawArt(ctx.observeArt, ctx.observeActive === true);
    return { artKey: ctx.observeArt, entry, setNo: entry.setNo, dataIdx: entry.dataIdx, cutIdx: hudAnimCut(ctx.animOpts, 'observeBtn', 0) };
  }
  const entry = C.talkBtn.art[ctx.talkArt] ?? C.talkBtn.art.rest;
  return { artKey: ctx.talkArt, entry, setNo: entry.setNo, dataIdx: entry.dataIdx, cutIdx: hudAnimCut(ctx.animOpts, 'talkBtn', 0) };
}

const HUD_APPEAR_ART_KEYS = new Set(['appear', 'activatedAppear']);

function hudHasAnimEntries(source) {
  return Boolean(source && typeof source === 'object' && Object.keys(source).length > 0);
}

/**
 * Form-1 entered gate: a form that has never been Process-ticked (no
 * anims, `ticked` unset) while its controls still sit in
 * their appear art draws nothing — the native chain draw sampled
 * before the first Process round (event staging f0) carries no HUD
 * ops. Direct calls without a hudState keep the legacy behavior.
 */
function hudFormEntered(hudState, anims, artFields) {
  if (!hudState && !anims) return true;
  if (hudState?.ticked === true) return true;
  if (hudHasAnimEntries(anims) || hudHasAnimEntries(hudState?.anims)) return true;
  const fields = [
    ...artFields,
    hudState?.menuArt, hudState?.backArt, hudState?.observeArt, hudState?.talkArt, hudState?.passArt,
  ];
  return !fields.some((art) => HUD_APPEAR_ART_KEYS.has(art));
}

function hudUnreadGeometry(surfaceW, alerts) {
  const n = Number(alerts);
  if (n <= 9) {
    return Object.freeze({
      pill: Object.freeze({ x: surfaceW - 41, y: 0, w: 35, h: 34 }),
      digits: Object.freeze({ x: surfaceW - 30, y: 9, w: 11, h: 16 }),
      variant: ROP5_HUD_CONTROLS.unreadBadge.variants.one,
    });
  }
  if (n <= 99) {
    return Object.freeze({
      pill: Object.freeze({ x: surfaceW - 46, y: 0, w: 46, h: 34 }),
      digits: Object.freeze({ x: surfaceW - 35, y: 9, w: 22, h: 16 }),
      variant: ROP5_HUD_CONTROLS.unreadBadge.variants.two,
    });
  }
  return Object.freeze({
    pill: Object.freeze({ x: surfaceW - 57, y: 0, w: 57, h: 34 }),
    digits: Object.freeze({ x: surfaceW - 46, y: 9, w: 33, h: 16 }),
    variant: ROP5_HUD_CONTROLS.unreadBadge.variants.three,
  });
}

/** Form-1 MenuBut sprite op (`uiOverlay` @0x114dd8), anchored from `1_0.bin` reg 49..53 (`x = W - 109, y = 0`). */
export function roP5HudMenuButFx(art, surface = null, form = null) {
  const artKey = ROP5_HUD_MENUBUT.art[art] ? art : 'rest';
  return hudMenuButSpriteOp(roP5HudLayout(form, surface), ROP5_HUD_MENUBUT.art[artKey], 0);
}

const HUD_FORM_OPTION_DEFAULTS = Object.freeze({
  form: null,
  surface: null,
  guestFlag: 0,
  menuArt: 'rest',
  passVisible: true,
  passArt: 'rest',
  smallUi: false,
  itemActive: false,
  unreadCount: 0,
  backVisible: false,
  backArt: 'rest',
  observeVisible: false,
  observeActive: false,
  observeArt: null,
  observeCount: null,
  talkVisible: false,
  talkArt: 'rest',
  notificationCount: undefined,
  equippedItem: null,
  passChars: null,
  passOpen: undefined,
  passCharSetNo: null,
  passCharId: null,
  tutorialActive: false,
  tables: null,
  hudState: null,
  anims: null,
});
const HUD_FORM_OPTION_KEYS = Object.freeze(Object.keys(HUD_FORM_OPTION_DEFAULTS));
const HUD_FORM_OPTION_KEY_SET = new Set(HUD_FORM_OPTION_KEYS);

function resolveHudFormOptions(opts) {
  const source = opts && typeof opts === 'object' ? opts : {};
  const resolved = { restOpts: {} };
  for (const key of HUD_FORM_OPTION_KEYS) {
    resolved[key] = source[key] === undefined ? HUD_FORM_OPTION_DEFAULTS[key] : source[key];
  }
  for (const key of Object.keys(source)) {
    if (!HUD_FORM_OPTION_KEY_SET.has(key)) resolved.restOpts[key] = source[key];
  }
  return resolved;
}

/**
 * Real Form-1 (`cFormInGame`, `1_0.bin`) HUD paint ops on `uiOverlay` (@0x114dd8), using native anchored layout.
 *
 * Single canonical pass: the one native Form 1 draws each control once.
 * A hudState whose form was never Process-ticked while still in appear
 * art draws nothing (entered gate).
 */
export function roP5HudFormOps({
  ...input
} = {}) {
  const {
    form, surface, guestFlag, menuArt, passVisible, passArt, smallUi, itemActive,
    unreadCount, backVisible, backArt, observeVisible, observeActive, observeArt,
    observeCount, talkVisible, talkArt, notificationCount, equippedItem, passChars,
    passOpen, passCharSetNo, passCharId, tutorialActive, tables, hudState, anims,
    restOpts,
  } = resolveHudFormOptions(input);
  if (!hudFormEntered(hudState, anims, [menuArt, backArt, observeArt, talkArt, passArt])) {
    return Object.freeze([]);
  }
  const layout = roP5HudLayout(form, surface);
  const alerts = notificationCount === undefined ? unreadCount : notificationCount;
  const ops = [];
  const animOpts = { ...restOpts, hudState, anims };
  const effectiveSmall = smallUi === true
    || layout.surface.width < 960 || layout.surface.height < 640;
  pushPassPanelOps(ops, layout, {
    passVisible, passArt, itemActive, smallUi: effectiveSmall, equippedItem, passChars, passOpen,
    passCharSetNo, passCharId, tables, animOpts,
  });
  const ctx = { menuArt, backArt, observeArt, observeActive, talkArt, animOpts };
  const resolve = (key) => hudDrawControlArt(ctx, key);
  pushHudTopRightOps(ops, layout, {
    guestFlag, alerts, tables, tutorialActive, resolve,
  });
  pushHudBottomOps(ops, layout, {
    guestFlag, backVisible, observeVisible, observeActive, observeCount,
    talkVisible, tutorialActive, resolve,
  });
  return Object.freeze(ops);
}

/**
 * Equipped badge as a raw-image `blit` op (`cFormInGame::DrawItemDrawBox`
 * @0x14ae6c / @0x18135a, executed by `scene.js` `paintSceneBlitOp`): the
 * equipped `SET_03` image centred in the Form 1 draw box (reg 20 big /
 * reg 21 small), `align 0x12`, scale 90% big / 50% small.
 * @param {any} layout
 * @param {any} equipped
 * @param {boolean} smallUi
 * @returns {object}
 */
function hudEquippedBlitOp(layout, equipped, smallUi) {
  const drawBox = smallUi ? layout.itemDrawBoxSmall : layout.itemDrawBoxBig;
  const scalePct = smallUi ? 50 : 90;
  const imgNo = Number.isInteger(equipped.imgNo) && equipped.imgNo >= 0 ? equipped.imgNo : 0;
  const cx = drawBox.x + (drawBox.w >> 1);
  const cy = drawBox.y + (drawBox.h >> 1);
  return Object.freeze({
    kind: 'blit',
    stage: 'uiOverlay',
    role: 'hud-equipped',
    el: Object.freeze({
      setNo: equipped.imgSet,
      imgNo,
      box: Object.freeze({ x: cx, y: cy, w: drawBox.w, h: drawBox.h }),
      align: 0x12,
      fx: Object.freeze({ flags: 0x100, scaleX: scalePct, scaleY: scalePct, alpha: 100 }),
    }),
  });
}

function passPanelCharSetNoOf(opts) {
  if (Number.isInteger(opts?.passCharSetNo) && opts.passCharSetNo >= 0) return opts.passCharSetNo;
  const charId = opts?.passCharId;
  const sheet = opts?.tables?.sheets?.SET_06;
  if (!Number.isInteger(charId) || charId < 0 || !sheet?.rows) return null;
  if (charId >= sheet.count) return null;
  try {
    const at = sheet.rows.byteOffset + charId * sheet.stride + 0x26;
    if (at + 2 > sheet.rows.byteOffset + sheet.rows.byteLength) return null;
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const setNo = dv.getUint16(charId * sheet.stride + 0x26, true);
    return Number.isInteger(setNo) && setNo >= 0 ? setNo : null;
  } catch {
    return null;
  }
}

function pushPassPanelCharBoxOps(ops, layout, smallUi, passCharSetNo) {
  const frameA = smallUi ? 29 : 12;
  const frameB = smallUi ? 30 : 13;
  const origin = layout.passPanel;
  ops.push(hudSpriteOp('hud-passchar-frame', origin, 3, frameA, 0));
  ops.push(hudSpriteOp('hud-passchar-frame', origin, 3, frameB, 0));
  ops.push(hudSpriteOp('hud-passchar-face', layout.passFace, passCharSetNo, 0, 0));
  ops.push(hudSpriteOp('hud-passchar-name', layout.passName, passCharSetNo, 3, 0));
}

function pushPassPanelOps(ops, layout, opts) {
  const C = ROP5_HUD_CONTROLS;
  const {
    passVisible, passArt, itemActive, smallUi, equippedItem, passChars, passOpen,
    passCharSetNo, passCharId, tables, animOpts,
  } = opts;
  const equipped = hudEquippedValid(equippedItem) ? equippedItem : null;
  const chars = passPanelCharIds(passChars);
  const passCut = hudAnimCut(animOpts, 'passPanel', 0);
  if (passVisible) {
    const passSpr = C.passPanel.art[passArt] ?? C.passPanel.art.rest;
    ops.push(hudSpriteOp('hud-pass', layout.passPanel, passSpr.setNo, passSpr.dataIdx, passCut));
    if (passOpen !== undefined || chars.length > 0) {
      ops.push(passPanelToggleOp(layout, passOpen === true, smallUi,
        hudAnimCut(animOpts, 'passToggle', 0)));
    }
    if (chars.length > 0) pushPassPanelCharOps(ops, layout, passChars);
    const charSetNo = passPanelCharSetNoOf({
      passCharSetNo, passCharId, tables,
    });
    if (charSetNo !== null) pushPassPanelCharBoxOps(ops, layout, smallUi, charSetNo);
  }
  const drawBox = smallUi ? layout.itemDrawBoxSmall : layout.itemDrawBoxBig;
  if (itemActive || equipped) {
    ops.push(hudSpriteOp('hud-item', drawBox, C.itemSlot.setNo,
      smallUi ? C.itemSlot.smallDataIdx : C.itemSlot.bigDataIdx, 0));
    if (equipped) {
      ops.push(hudSpriteOp('hud-item-frame', drawBox, C.itemSlot.setNo,
        smallUi ? 22 : 6, 0));
    }
  }
  if (equipped) {
    // Active equipped item (`useMode` 1): raw `SET_03` image over the item
    // frame; the `itemBut` hitbox above it is the clear unequip affordance.
    ops.push(hudEquippedBlitOp(layout, equipped, smallUi));
  }
}

function pushHudTopRightOps(ops, layout, {
  guestFlag, alerts, tables, tutorialActive, resolve,
}) {
  if (guestFlag !== 0 || tutorialActive === true) return;
  const menu = resolve('menuBut');
  ops.push(hudMenuButSpriteOp(layout, menu.entry, menu.cutIdx));
  const unreadVar = rop5HudUnreadVariant(alerts);
  if (unreadVar) {
    const geom = hudUnreadGeometry(layout.surface.width, alerts);
    ops.push(hudSpriteOp('hud-unread', geom.pill, unreadVar.setNo, unreadVar.dataIdx, 0));
    // `UpdateCount::OnDraw @0x18b8f0`: the oval carries the real digit count
    // through `SET_40` bitmap digits (`0x60c/0x60e`, 11x16, align 9).
    ops.push(hudBadgeTextOp('hud-unread-count', geom.digits, String(alerts), 15,
      Number.isFinite(Number(alerts)) ? Math.trunc(Number(alerts)) : 0, tables));
  }
}

function observeDrawArt(observeArt, observeActive) {
  const C = ROP5_HUD_CONTROLS.observeBtn.art;
  if (observeActive) {
    const activeKey = observeArt && C[observeArt]
      ? (HUD_OBSERVE_ACTIVE_KEY[observeArt] ?? 'activatedRest')
      : 'activatedRest';
    return C[activeKey] ?? C.activatedRest;
  }
  const key = observeArt && C[observeArt] && !String(observeArt).startsWith('activated')
    ? observeArt : 'rest';
  return C[key] ?? C.rest;
}

function pushHudObserveCount(ops, layout, observeCount) {
  if (!Number.isInteger(observeCount) || observeCount < 0) return;
  const rect = observeCount > 9
    ? (layout.observeCountDouble ?? { x: 7, y: layout.surface.height - 80, w: 60, h: 27 })
    : (layout.observeCountSingle ?? { x: 7, y: layout.surface.height - 80, w: 20, h: 27 });
  ops.push(hudObserveCountOp(rect, observeCount));
}

function pushHudBottomOps(ops, layout, opts) {
  const {
    guestFlag, backVisible, observeVisible, observeActive,
    observeCount, talkVisible, tutorialActive, resolve,
  } = opts;
  if (backVisible) {
    const backSpr = resolve('backBtn');
    ops.push(Object.freeze({
      ...hudSpriteOp('hud-back', layout.backBtn, backSpr.setNo, backSpr.dataIdx, backSpr.cutIdx),
      clip: hudClipOf(layout.backBtn),
    }));
  }
  if (observeVisible && guestFlag === 0 && tutorialActive !== true) {
    const obsSpr = resolve('observeBtn');
    ops.push(Object.freeze({
      ...hudSpriteOp('hud-observe', layout.observeBtn, obsSpr.setNo, obsSpr.dataIdx, obsSpr.cutIdx),
      clip: hudPanelClipOf(layout, layout.observeBtn, HUD_OBSERVE_PANEL_SIZE),
    }));
    if (observeActive !== true) pushHudObserveCount(ops, layout, observeCount);
  }
  if (talkVisible) {
    const talkSpr = resolve('talkBtn');
    ops.push(Object.freeze({
      ...hudSpriteOp('hud-talk', layout.talkBtn, talkSpr.setNo, talkSpr.dataIdx, talkSpr.cutIdx),
      clip: hudPanelClipOf(layout, layout.talkBtn, HUD_TALK_PANEL_SIZE),
    }));
  }
}
