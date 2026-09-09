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
import { RoP5UiError } from './errors.js';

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

function rowsToMap(rows) {
  const map = new Map();
  for (const [regIndex, event, panel, handler, thunk, slot, target] of rows) {
    map.set(regIndex, { regIndex, event, panel, handler, thunk, slot, target });
  }
  return map;
}

/** Decoded wiring tables by form id. Only Intro is decoded this round. */
export const ROP5_WIRING_TABLES = new Map([[ROP5_FORM_INTRO, rowsToMap(INTRO_WIRING_ROWS)]]);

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
      throw new RoP5UiError(
        'wiring-overrun',
        `form ${form.formId}: wired reg ${regIndex} (${entry.handler}) past ${form.regOrder.length} registered`,
      );
    }
    if (entry.event === ROP5_EVENT_KEYPRESS && control.kind !== 8 && control.kind !== 9) {
      throw new RoP5UiError(
        'wiring-kind',
        `form ${form.formId} @${control.offset}: keypress '${entry.handler}' on kind ${control.kind} (${control.kindName})`,
      );
    }
    wiring.set(control, entry);
  }
  return { wiring, registryIndex };
}
