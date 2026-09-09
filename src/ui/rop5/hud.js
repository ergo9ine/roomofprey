/** RoP5 HUD form 1 (`cFormInGame`, gameui set 0). [p5-S12] seam `hud-menubut`: the MenuBut ONLY.
 *  S19 (P5-C45, the full form-1 group) absorbs this module. Native record: S12 design §1.8.
 *  @module ui/rop5/hud */

export const ROP5_HUD_FORM_ID = 1;

/** `_pnlMenuBut` reg 86 (gameui 1_0.bin @2924, idWord 0x4001, field [form+0x1dc]) and its art twin regs 49..53
 *  (sprite set 231 under the unregistered panel @1400). The rect is the authored ancestor sum (0,0): SetFormPos
 *  @0x19accc keeps form 1 at the origin and no code moves reg 86 (only SetBackButtonPosition @0x14aedc moves reg 87). */
export const ROP5_HUD_MENUBUT = Object.freeze({
  reg: 86,
  blobOffset: 2924,
  idWord: 0x4001,
  rect: Object.freeze({ x: 0, y: 0, w: 100, h: 100 }), // BeenHit [x,x+w) @0x19f84c/@0x19f85c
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

/** [p5-S12] PAINT STUB: the visible MenuBut art as one form-stack op (uiOverlay @0x114dd8), cut 0 (no art clock).
 *  The ancestor sum of every art sprite is (0,0). */
export function roP5HudMenuButFx(art) {
  const a = ROP5_HUD_MENUBUT.art[art] ?? ROP5_HUD_MENUBUT.art.rest;
  return Object.freeze({
    kind: 'sprite', stage: 'uiOverlay', role: 'hud-menubut', x: 0, y: 0,
    sprite: Object.freeze({ setNo: a.setNo, dataIdx: a.dataIdx, cutIdx: 0 }),
  });
}
