/** RoP5 UI per-form handler wiring: registration index -> engine handler.
 *
 * Wiring lives in each form's `OnConstruct` CODE (`SetEventHandler`
 * calls), not in the record bytes. This module pins the Intro table
 * decoded from `cBaseFormIntro::OnConstruct` @0x105319 (F-ui.md §5) and
 * resolves the vtable targets from `cGameMainMenuIntro` @0x2a9780
 * (F-ui.md §6). Forms without a decoded table get an empty wiring (the
 * engine then bubbles: null handler @0x19ba52) — never invented entries.
 * @module ui/rop5/wiring
 */
import { rop5UiError } from '../core/errors.js';

export const ROP5_EVENT_KEYPRESS = 1; // -> [panel+0x58] @0x19dbba
export const ROP5_EVENT_DRAW = 3; // -> [el+0x10] @0x19db9a

// regIdx -> {event, panel, handler, thunk, slot, target}. Slots are
// vptr-relative (`vptr = _ZTV+8`); thunks @0x10524d+12k; targets from the
// game vtable @0x2a9780 (F-ui.md §§5-6).
const INTRO_WIRING_ROWS = [
  [0, 3, 'pnlBGLayer', 'OnDraw/pnlBGLayer', 0x10524d, 0x128, 0x157e45],
  [4, 3, 'pnlCharcterFace', 'OnDraw/pnlCharcterFace', 0x105259, 0x12c, 0x157dc5],
  [5, 3, 'pnlChapterTitle', 'OnDraw/pnlChapterTitle', 0x105265, 0x130, 0x158365],
  [9, 3, 'pnlSummaryText_MainEP', 'OnDraw/pnlSummaryText_MainEP', 0x105271, 0x134, 0x15a5af],
  [13, 3, 'pnlSummaryText_SubEP', 'OnDraw/pnlSummaryText_SubEP', 0x10527d, 0x138, 0x15a5a1],
  [21, 3, 'pnlPartNumber', 'OnDraw/pnlPartNumber', 0x105289, 0x13c, 0x1582d1],
  [25, 3, 'pnlChapterNumber', 'OnDraw/pnlChapterNumber', 0x105295, 0x140, 0x158319],
  [38, 3, 'pnlComlateRateText', 'OnDraw/pnlComlateRateText', 0x1052a1, 0x144, 0x157d45],
  [77, 3, 'pnlTutorial', 'OnDraw/pnlTutorial', 0x1052ad, 0x148, 0x157cf5],
  [93, 3, 'pnlFilmChargeTime', 'OnDraw/pnlFilmChargeTime', 0x1052b9, 0x14c, 0x1584fd],
  [94, 3, 'pnlTutorial2', 'OnDraw/pnlTutorial2', 0x1052c5, 0x150, 0x1581cd],
  [95, 3, 'pnlFadeOut', 'OnDraw/pnlFadeOut', 0x1052d1, 0x154, 0x157d11],
  [97, 1, 'pnlTouch_CancelBtn', 'OnKeypress/CancelBtn', 0x1052dd, 0x158, 0x159505],
  [98, 1, 'pnlTouch_RightBottomBtn1', 'OnKeypress/RightBottomBtn1', 0x1052e9, 0x15c, 0x15ade5],
  [99, 1, 'pnlTouch_RightBottomBtn2', 'OnKeypress/RightBottomBtn2', 0x1052f5, 0x160, 0x15ac6d],
  [102, 1, 'pnlTouch_VoiceBuyBtn', 'OnKeypress/VoiceBuyBtn', 0x105301, 0x164, 0x158d91],
  [103, 1, 'pnlTouch_VoiceDownloadBtn', 'OnKeypress/VoiceDownloadBtn', 0x10530d, 0x168, 0x158cdd],
];

export const ROP5_FORM_INTRO = 44; // `cBaseFormIntro::ID` @0x2b6084
export const ROP5_FORM_TITLE_B = 53; // `cBaseFormTitle_B::ID` @0x2b6060
export const ROP5_FORM_TITLE_S = 54; // `cBaseFormTitle_S::ID` @0x2b605c

function rowsToMap(rows) {
  const map = new Map();
  for (const [regIndex, event, panel, handler, thunk, slot, target] of rows) {
    map.set(regIndex, { regIndex, event, panel, handler, thunk, slot, target });
  }
  return map;
}

/**
 * Native `cFormTitle_B::ChangeMotSpr @0x177b3a` sprite groups shared by
 * Forms 53 (`1_52.bin`, `cFormTitle_B`) and 54 (`1_53.bin`,
 * `cFormTitle_S`): registration indices in (idle, appear, disappear[, pressed])
 * order.
 */
export const ROP5_TITLE_SPRITE_GROUPS = Object.freeze({
  G0: Object.freeze({ id: 'G0', role: 'bg', regs: Object.freeze([0, 1, 2]), idle: 0, appear: 1, disappear: 2 }),
  G1: Object.freeze({ id: 'G1', role: 'crimson-glow', regs: Object.freeze([3, 4, 5]), idle: 3, appear: 4, disappear: 5 }),
  G2: Object.freeze({ id: 'G2', role: 'copyright', regs: Object.freeze([6, 7, 8]), idle: 6, appear: 7, disappear: 8 }),
  G3: Object.freeze({ id: 'G3', role: 'logo', regs: Object.freeze([9, 10, 11]), idle: 9, appear: 10, disappear: 11 }),
  G4: Object.freeze({
    id: 'G4',
    role: 'kakao',
    touchReg: 28,
    regs: Object.freeze([13, 14, 15, 16]),
    idle: 13,
    appear: 14,
    disappear: 15,
    pressed: 16,
  }),
  G5: Object.freeze({
    id: 'G5',
    role: 'guest',
    touchReg: 29,
    regs: Object.freeze([18, 19, 20, 21]),
    idle: 18,
    appear: 19,
    disappear: 20,
    pressed: 21,
  }),
  G6: Object.freeze({ id: 'G6', role: '4:33-badge', regs: Object.freeze([24, 25, 26]), idle: 24, appear: 25, disappear: 26 }),
});

/**
 * Per-form sprite data indices (setNo 776) for the two touch button groups:
 *   Form 53: Kakao 776:3/4/5/6, Guest 776:7/8/9/10
 *   Form 54: Kakao 776:15/16/17/18, Guest 776:19/20/21/22
 */
const TITLE_BUTTON_DATA = Object.freeze({
  [ROP5_FORM_TITLE_B]: Object.freeze({
    kakao: Object.freeze([3, 4, 5, 6]),
    guest: Object.freeze([7, 8, 9, 10]),
  }),
  [ROP5_FORM_TITLE_S]: Object.freeze({
    kakao: Object.freeze([15, 16, 17, 18]),
    guest: Object.freeze([19, 20, 21, 22]),
  }),
});

/** Button-group metadata (idle/appear/disappear/pressed) per title form. */
export const ROP5_TITLE_BUTTON_GROUPS = Object.freeze({
  [ROP5_FORM_TITLE_B]: Object.freeze({
    kakao: Object.freeze({ ...ROP5_TITLE_SPRITE_GROUPS.G4, setNo: 776, dataIdxs: TITLE_BUTTON_DATA[ROP5_FORM_TITLE_B].kakao }),
    guest: Object.freeze({ ...ROP5_TITLE_SPRITE_GROUPS.G5, setNo: 776, dataIdxs: TITLE_BUTTON_DATA[ROP5_FORM_TITLE_B].guest }),
  }),
  [ROP5_FORM_TITLE_S]: Object.freeze({
    kakao: Object.freeze({ ...ROP5_TITLE_SPRITE_GROUPS.G4, setNo: 776, dataIdxs: TITLE_BUTTON_DATA[ROP5_FORM_TITLE_S].kakao }),
    guest: Object.freeze({ ...ROP5_TITLE_SPRITE_GROUPS.G5, setNo: 776, dataIdxs: TITLE_BUTTON_DATA[ROP5_FORM_TITLE_S].guest }),
  }),
});

/**
 * Build one canonical pre-title button wiring entry from its native
 * `ChangeMotSpr` group (four regs: idle, appear, disappear, pressed).
 */
function titleButtonEntry({ regIndex, panel, handler, label, group, setNo, dataIdxs }) {
  const regs = group.regs;
  const pressedSprites = Object.freeze(regs.map((reg, i) => Object.freeze({
    regIndex: reg,
    reg,
    set: setNo,
    data: dataIdxs[i],
  })));
  const frozenIdxs = Object.freeze(dataIdxs.slice());
  const pressed = Object.freeze({
    regs,
    sprites: pressedSprites,
    setNo,
    dataIdxs: frozenIdxs,
    idle: group.idle,
    appear: group.appear,
    disappear: group.disappear,
    pressed: group.pressed,
  });
  return Object.freeze({
    regIndex,
    event: ROP5_EVENT_KEYPRESS,
    panel,
    handler,
    label,
    thunk: null,
    slot: null,
    target: null,
    group,
    regs,
    idleReg: group.idle,
    appearReg: group.appear,
    disappearReg: group.disappear,
    pressedReg: group.pressed,
    pressedDataIdx: frozenIdxs[frozenIdxs.length - 1],
    pressedRegs: regs,
    highlightRegs: regs,
    pressedSprites,
    highlightSprites: pressedSprites,
    setNo,
    spriteSetNo: setNo,
    pressedDataIdxs: frozenIdxs,
    pressed,
  });
}

function titleWiringRows(formId, setNo) {
  const data = TITLE_BUTTON_DATA[formId];
  const kakao = titleButtonEntry({
    regIndex: ROP5_TITLE_SPRITE_GROUPS.G4.touchReg,
    panel: 'KakaoLogin',
    handler: 'OnKeypress/KakaoLogin',
    label: 'Kakao Login',
    group: ROP5_TITLE_SPRITE_GROUPS.G4,
    setNo,
    dataIdxs: data.kakao,
  });
  const guest = titleButtonEntry({
    regIndex: ROP5_TITLE_SPRITE_GROUPS.G5.touchReg,
    panel: 'GuestStart',
    handler: 'OnKeypress/GuestStart',
    label: 'Guest Start',
    group: ROP5_TITLE_SPRITE_GROUPS.G5,
    setNo,
    dataIdxs: data.guest,
  });
  return new Map([[kakao.regIndex, kakao], [guest.regIndex, guest]]);
}

const TITLE_B_WIRING = titleWiringRows(ROP5_FORM_TITLE_B, 776);
const TITLE_S_WIRING = titleWiringRows(ROP5_FORM_TITLE_S, 776);

/** Decoded/canonical wiring tables by form id (Intro + pre-title 53/54). */
export const ROP5_WIRING_TABLES = new Map([
  [ROP5_FORM_INTRO, rowsToMap(INTRO_WIRING_ROWS)],
  [ROP5_FORM_TITLE_B, TITLE_B_WIRING],
  [ROP5_FORM_TITLE_S, TITLE_S_WIRING],
]);

/**
 * Build the runtime wiring for a parsed form: control -> entry.
 * Keypress entries on a non-Panel/non-SplitContainer control throw
 * (the engine's `SetEventHandler(1)` only sticks there: base ignores
 * event 1 @0x19db8d, `SplitContainer` takes it @0x19dbd0).
 */
export function wiringForForm(form) {
  const table = ROP5_WIRING_TABLES.get(form.formId);
  const wiring = new Map();
  const registryIndex = new Map();
  form.regOrder.forEach((control, index) => registryIndex.set(control, index));
  if (!table) return { wiring, registryIndex };
  for (const [regIndex, entry] of table) {
    const control = form.regOrder[regIndex];
    if (!control) {
      throw rop5UiError(
        'wiring-overrun',
        `form ${form.formId}: wired reg ${regIndex} (${entry.handler}) past ${form.regOrder.length} registered`,
      );
    }
    if (entry.event === ROP5_EVENT_KEYPRESS && control.kind !== 8 && control.kind !== 9) {
      throw rop5UiError(
        'wiring-kind',
        `form ${form.formId} @${control.offset}: keypress '${entry.handler}' on kind ${control.kind} (${control.kindName})`,
      );
    }
    wiring.set(control, entry);
  }
  return { wiring, registryIndex };
}
