/** RoP5 HUD form 1 (`cFormInGame`, gameui set 0, `blobs/gameui.png/1_0.bin`).
 *
 * Full native-anchored Form-1 HUD layout and sprite painter:
 * - Anchors every Form-1 control through `roP5AnchoredLayout` / `fnUiAdjustAreaByAnchor`
 *   (@0x199e24) matching `cFormInGame::OnConstruct` @0x14be44 and `SetFormPos` @0x19accc.
 * - Controls from `1_0.bin` (800x640 authored header, 91 registered controls):
 *   - Pass/Item top-left frame: regs 44..48 (set 3, dataIdx 0..4, 249x123 @ (0,0), anc 0x00)
 *     + item slots regs 0..19 (set 3, big dataIdx 5 / small dataIdx 21 via `IsUseSmallUi` @0x18135a)
 *   - MenuBut top-right: regs 49..53 (set 231, dataIdx 0/1/2/4/3, 109x110, anc 0x80 -> x=W-109, y=0)
 *     + touch `_pnlMenuBut` reg 86 (idWord 0x4001, 100x100, anc 0x80 -> x=W-100, y=0)
 *   - Unread badge top-right: regs 54..56 (set 30, dataIdx 0..2, anc 0x80)
 *   - BackButton bottom-center: regs 57..61 (set 6, dataIdx 0..3, 113x55, anc 0x78) + touch reg 87
 *   - Observe button bottom-left: regs 62..69 (set 919, dataIdx 0..7, anc 0x08) + touch regs 88..89
 *   - Talk/Action button bottom-right: regs 72..75 (set 8, dataIdx 0..3, anc 0x88) + touch reg 90
 * @module ui/rop5/hud
 */
import { roP5AnchoredLayout, roP5AdjustAreaByAnchor } from './coords.js';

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
      pressed: Object.freeze({ reg: 47, setNo: 3, dataIdx: 2 }),
      disappear: Object.freeze({ reg: 48, setNo: 3, dataIdx: 3 }),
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
      pressed: Object.freeze({ reg: 60, setNo: 6, dataIdx: 2 }),
      disappear: Object.freeze({ reg: 61, setNo: 6, dataIdx: 3 }),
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
      pressed: Object.freeze({ reg: 64, setNo: 919, dataIdx: 2 }),
      disappear: Object.freeze({ reg: 65, setNo: 919, dataIdx: 3 }),
      activatedRest: Object.freeze({ reg: 66, setNo: 919, dataIdx: 4 }),
      activatedAppear: Object.freeze({ reg: 67, setNo: 919, dataIdx: 5 }),
      activatedPressed: Object.freeze({ reg: 68, setNo: 919, dataIdx: 6 }),
      activatedDisappear: Object.freeze({ reg: 69, setNo: 919, dataIdx: 7 }),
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
      pressed: Object.freeze({ reg: 74, setNo: 8, dataIdx: 2 }),
      disappear: Object.freeze({ reg: 75, setNo: 8, dataIdx: 3 }),
    }),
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
    menuArt: formRect(anchored, form, ROP5_HUD_MENUBUT.art.rest.reg, menuArtDef),
    menuBut: formRect(anchored, form, ROP5_HUD_MENUBUT.reg, menuButDef),
    unreadBadge: formRect(anchored, form, C.unreadBadge.reg, adj(C.unreadBadge.authored, C.unreadBadge.anchor)),
    unreadOne: formRect(anchored, form, C.unreadBadge.variants.one.reg, adj(C.unreadBadge.variants.one.authored, C.unreadBadge.anchor)),
    unreadTwo: formRect(anchored, form, C.unreadBadge.variants.two.reg, adj(C.unreadBadge.variants.two.authored, C.unreadBadge.anchor)),
    unreadThree: formRect(anchored, form, C.unreadBadge.variants.three.reg, adj(C.unreadBadge.variants.three.authored, C.unreadBadge.anchor)),
    backBtn: formRect(anchored, form, C.backBtn.reg, adj(C.backBtn.authored, C.backBtn.anchor)),
    backTouch: formRect(anchored, form, C.backBtn.touchReg, adj(C.backBtn.touchAuthored, C.backBtn.anchor)),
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
  menuBut: (s) => roP5HudMenuButGate(s),
  itemBut: ({ tutoAvailable = 1, closeMode = -1, itemActive = false, passArt = 'rest' }) => {
    if (!tutoAvailable) return 'tutorial @0x14b842';
    if (!itemActive) return 'no-item @0x14b838';
    if (closeMode !== -1) return 'close-mode @0x14b84a';
    if (passArt === 'appear' || passArt === 'disappear') return `pass-busy:${passArt}`;
    return null;
  },
  backBtn: ({ closeMode = -1, backVisible = false, mapBackScp = -1, backArt = 'rest' }) => {
    if (!backVisible && !(Number.isInteger(mapBackScp) && mapBackScp >= 0)) return 'back-hidden @0x14aedc';
    if (closeMode !== -1) return 'close-mode @0x14b722';
    if (backArt === 'appear' || backArt === 'disappear') return `back-busy:${backArt}`;
    return null;
  },
  talkBtn: ({ closeMode = -1, talkVisible = false, talkEvent = -1, talkArt = 'rest' }) => {
    if (!talkVisible && !(Number.isInteger(talkEvent) && talkEvent >= 0)) return 'talk-hidden @0x14b3f4';
    if (closeMode !== -1) return 'close-mode @0x14b402';
    if (talkArt === 'appear' || talkArt === 'disappear') return `talk-busy:${talkArt}`;
    return null;
  },
  passToggle: ({ closeMode = -1 }) => {
    if (closeMode !== -1) return 'close-mode @0x14b8c0';
    return null;
  },
  observeBtn: ({ guestFlag = 0, closeMode = -1, observeVisible = false, observeArt = 'rest' }) => {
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
  itemBut: Object.freeze({ artKey: 'passArt', releaseArt: 'open', closeThisForm: 3, sound: ROP5_HUD_CONTROLS.itemSlot.sound }),
  backBtn: Object.freeze({ artKey: 'backArt', releaseArt: 'disappear', closeThisForm: 1, sound: null, op132: true }),
  talkBtn: Object.freeze({ artKey: 'talkArt', releaseArt: 'disappear', closeThisForm: null, sound: ROP5_HUD_CONTROLS.talkBtn.sound, runTalk: true }),
});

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
  return Object.freeze({
    type,
    art: active ? 'activatedRest' : 'rest',
    closeThisForm: null,
    sound: ROP5_HUD_CONTROLS.observeBtn.sound,
    refusal: 'rop5-offline-net:hud-observe-req-0x13',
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

/** Step Form-1 HUD touch capture/release uniformly across all 6 Form-1 buttons (`press`/`moved`/`release`). */
export function rop5HudTouchStep(state = {}, touchPhase, x, y, surface = null, form = null) {
  const captured = state.capturedControl ?? null;
  const control = captured ?? (touchPhase === 'press' ? rop5HudHitTest(x, y, surface, form, state) : null);
  if (!control) return null;
  const rect = rop5HudControlRect(control, surface, form);
  const inside = inRect(rect, x, y);
  const gate = rop5HudControlGate(control, state);
  if (gate !== null) {
    return Object.freeze({
      control,
      inside,
      gated: gate,
      verdict: null,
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
    nextCaptured: touchPhase === 'release' || touchPhase === 'cancelled' ? null : control,
  });
}

function hudUnreadBadgeRect(layout, unreadCount) {
  const rect = unreadCount < 10 ? layout.unreadOne
    : unreadCount < 100 ? layout.unreadTwo
      : layout.unreadThree;
  return rect ?? layout.unreadBadge;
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

/** Form-1 MenuBut sprite op (`uiOverlay` @0x114dd8), anchored from `1_0.bin` reg 49..53 (`x = W - 109, y = 0`). */
export function roP5HudMenuButFx(art, surface = null, form = null) {
  const a = ROP5_HUD_MENUBUT.art[art] ?? ROP5_HUD_MENUBUT.art.rest;
  const pos = roP5HudLayout(form, surface).menuArt;
  return hudSpriteOp('hud-menubut', pos, a.setNo, a.dataIdx, 0);
}

/** Real Form-1 (`cFormInGame`, `1_0.bin`) HUD paint ops on `uiOverlay` (@0x114dd8), using native anchored layout. */
export function roP5HudFormOps({
  form = null,
  surface = null,
  guestFlag = 0,
  menuArt = 'rest',
  passVisible = true,
  passArt = 'rest',
  smallUi = false,
  itemActive = false,
  unreadCount = 0,
  backVisible = false,
  backArt = 'rest',
  observeVisible = false,
  observeActive = false,
  observeArt = null,
  talkVisible = false,
  talkArt = 'rest',
} = {}) {
  const layout = roP5HudLayout(form, surface);
  const C = ROP5_HUD_CONTROLS;
  const a = ROP5_HUD_MENUBUT.art[menuArt] ?? ROP5_HUD_MENUBUT.art.rest;
  const passSpr = C.passPanel.art[passArt] ?? C.passPanel.art.rest;
  const ops = [];
  if (passVisible) {
    ops.push(hudSpriteOp('hud-pass', layout.passPanel, passSpr.setNo, passSpr.dataIdx, 0));
  }
  if (itemActive) {
    ops.push(hudSpriteOp(
      'hud-item',
      layout.itemSlot,
      C.itemSlot.setNo,
      smallUi ? C.itemSlot.smallDataIdx : C.itemSlot.bigDataIdx,
      0,
    ));
  }
  if (guestFlag === 0) {
    ops.push(hudSpriteOp('hud-menubut', layout.menuArt, a.setNo, a.dataIdx, 0));
  }
  const unreadVar = guestFlag === 0 ? rop5HudUnreadVariant(unreadCount) : null;
  if (unreadVar) {
    ops.push(hudSpriteOp('hud-unread', hudUnreadBadgeRect(layout, unreadCount), unreadVar.setNo, unreadVar.dataIdx, 0));
  }
  if (backVisible) {
    const backSpr = C.backBtn.art[backArt] ?? C.backBtn.art.rest;
    ops.push(hudSpriteOp('hud-back', layout.backBtn, backSpr.setNo, backSpr.dataIdx, 0));
  }
  if (observeVisible && guestFlag === 0) {
    const obsKey = observeArt ?? (observeActive ? 'activatedRest' : 'rest');
    const obsSpr = C.observeBtn.art[obsKey] ?? C.observeBtn.art.rest;
    ops.push(hudSpriteOp('hud-observe', layout.observeBtn, obsSpr.setNo, obsSpr.dataIdx, 0));
  }
  if (talkVisible) {
    const talkSpr = C.talkBtn.art[talkArt] ?? C.talkBtn.art.rest;
    ops.push(hudSpriteOp('hud-talk', layout.talkBtn, talkSpr.setNo, talkSpr.dataIdx, 0));
  }
  return Object.freeze(ops);
}
