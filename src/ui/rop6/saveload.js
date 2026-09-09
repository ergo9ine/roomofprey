/** Pack-6 (grey-city 2) in-game Save / Load (gap G2): form-17 twins, task 0x24,
 * the load confirm, state-6 resume.
 *
 * NATIVE GROUND (main binary libmyst2.original.4a6c17d3.arm32, THUMB; full
 * cites in `.analysis/rop6/audit/CG-saveload.md`):
 * - Twins: m_sgSaveBtn [+0xe8] @1352 / m_sgLoadBtn [+0xec] @1436 (sprites,
 *   idWord 0x400001 — bit14 CLEAR) and m_pnlTouch_SaveBtn [+0x12c] @2708 /
 *   m_pnlTouch_LoadBtn [+0x130] @2740 (panels, idWord 0x4001). Member names
 *   via OnConstruct literals (0x7aaf48/0x7aaf54/0x7ab0e4/0x7ab0f8).
 * - Show rule (`InGameMenu::__Init @0x178c64`): sprites `Show([0x1bc]^1)`
 *   (@0x178c6a-@0x178c98) — painted iff Create-arg [0x1bc]==0; twins
 *   `Show(0)` (@0x178c9a/@0x178ca6) with NO shower anywhere in the binary
 *   (whole-image `ldr #0x12c/#0x130` census — only Init + vtable slots).
 * - [0x1bc] = Create r1 (`strb @0x17900e`): EventSelect::SelectMenu passes 1
 *   (@0x162d92 — choice-menu: HIDDEN); LoadIngameState state 4 passes
 *   [GameUtilSave+0x36] (@0x1776e2 — the save-lock byte: visible iff idle);
 *   InvenGame::_sgOption passes [InvenGame+0x4b8]^1 (@0x158462/@0x15846a —
 *   the inven-type byte, `SetInvenType @0x15872c` from LoadIngameState 2/3:
 *   visible iff type==1).
 * - THE TOUCH PATH IS DEAD ON THE DEVICE (record §2 — corrects BD G2's
 *   "fires via twins"): sprites fail the leaf bit14 gate
 *   (`cflUiElement::HitTest ands #0x4000 @0x1b838e`); hidden twins fail the
 *   BeenHit bit15 gate (`ands #0x8000 @0x1bd546`). `tapRoP6SaveLoad` proves
 *   it through the real runtime view (`rop6FindTapPointFor` finds no point
 *   for @1352/@1436) and refuses by name instead of inventing a tap.
 * - The Cancel cascade is ALSO dead (record §3): Cancel's handler
 *   ChangeStates visible save/load sprites to 2 (@0x178502-@0x17850c), but
 *   the state-2 tick leg HIDES the sprite (`ChangeState(-1)` + `Show(0)` +
 *   NULL `[sg+0x80]` skip @0x1bc650-66) — the OnAction fire leg @0x1bc66e
 *   sits under state==5 (@0x1bc610), which nothing arms here. Net effect of
 *   Cancel on the corner: the 10-cut state-2 anim plays, then the sprites
 *   hide. `noteRoP6SaveLoadCancel` models exactly that (no loop intent).
 * - Save fire (if the handler ran): `m_sgSaveBtn__OnAction @0x178514`
 *   `StartNetwork(0x24, this, SaveNetCB, ...) @0x1979ac` (callback slot
 *   0x93d51c → SaveNetCB @0x178884). `SaveNetCB`: r2!=0 → OnlyText row 185
 *   ONLY (no write); r2==0 → `Save(save,0,[GS+6],-1) @0x19c838` + OnlyText
 *   row 184. Save case 0 @0x19c89a = SaveDFile(11,epi) + SaveAData(3=K,
 *   4=LastD, 6=Tutorial) — IDENTICAL args to op114 autosave
 *   (`Save(save,0,epi,-1) @0x14ab6e`): manual Save writes exactly the
 *   autosave payload. Save no-ops under +0x36 lock (@0x19c83e-4a) but the
 *   OK popup still shows (device false-OK — modelled, flagged).
 * - Load fire: `m_sgLoadBtn__OnAction @0x178438` → OnlyText(row 186, short
 *   1 YESNO, owner, `PopupCB_LoadSelect @0x178808`) `@0x18f980`. No → return
 *   (nothing). Yes → `Load(save,1,-1,-1) @0x19c920` (≡ op115, which ships 0
 *   commands) = InitNonSaveGameData(0) + LoadAData(3) + LoadDFile(11,epi),
 *   then `SetIngameState(GetInstance(),6)`; state 6 = ShowField(0) @0x177a94
 *   + Item::InitCursorValue @0x14d9d4 (LoadIngameState case 5/6 @0x177638 —
 *   NOT the state-5 SmallGoalManager ctor). Missing file: LoadDFile/
 *   LoadAData NULL-guard and return (@0x19c21a/@0x19c22a legs); state 6
 *   still arms (no check in PopupCB_LoadSelect).
 * - Texts: SET_07 rows 184/185/186 (stride 4; `[Xls+0x18]` = SET_07 rows via
 *   enum 7 → field 0x18; `+0x2e0/+0x2e4/+0x2e8` @0x178898/@0x1788d4/
 *   @0x17844a; pool 212712/212752/212820). All three popups: title NULL,
 *   bool 0 (X SHOWN), shorts 0/0/1; save popups carry no callback.
 * - Slots: ONE continue slot per episode — no slot picker exists on this
 *   path (single Save button, single Load button; the per-episode continue
 *   file `IsExistContinueFile(epi) @0x19bb8c`). The "11" is the D-file lane
 *   id, A lanes {3,4,6}.
 *
 * Shape: the module mounts form 17 in the P6-AZ runtime view (twins hidden),
 * reports device-exact taps (save/load never fire by tap — named refusal),
 * and exposes `pressRoP6Save` / `pressRoP6Load` for what the handlers do when
 * they run (the loop/host hunk wires these; on-device nothing calls them).
 * Confirm/result dialogs go through P6-CA `showRoP6Popup` (imported, the
 * wave-1 gate). The loop verbs `saveManual` / `loadManual` are a HUNK for
 * P6-AS (record §HANDOFFS) — this file only emits the commit intents.
 *
 * Owned by P6-CG. Imports siblings, edits none. Browser-safe (no fs).
 */
import { mountRoP6Screen, rop6FindTapPointFor } from './screens.js';
import { ROP6_ID_HIDDEN } from './forms.js';
import {
  showRoP6Popup,
  tapRoP6Popup,
  backRoP6Popup,
  stepRoP6Popup,
  closeRoP6Popup,
} from './popup.js';
import { getRoP6Cell, getRoP6Text } from '../../game/rop6/tables.js';

export const ROP6_SAVELOAD_FORM_ID = 17;

/** SET_07 text rows (stride 4; `[Xls+0x18]` row base; offsets +0x2e0/0x2e4/
 *  0x2e8 @0x1788d4/@0x178898/@0x17844a). Pool offsets pinned by test. */
export const ROP6_SAVELOAD_TEXT_ROWS = Object.freeze({
  saveOk: 184, // "게임 저장이 완료되었습니다." (success leg @0x1788d4)
  saveFail: 185, // "게임 저장에 실패했습니다.\n다시 시도해 주십시오." (@0x178898)
  loadConfirm: 186, // "최근 저장된 시점으로 돌아갑니다.\n돌아가시겠습니까?" (@0x17844a)
});

/** OnlyText shorts on this path (r2 at the three call sites). */
export const ROP6_SAVELOAD_SHORTS = Object.freeze({ saveOk: 0, saveFail: 0, loadConfirm: 1 });

/** The four corner members + the Cancel twin (blob offsets, id16, id words,
 *  member slots, sprite sets). Rects are PARENT-relative as authored; `abs`
 *  is the form-frame rect (`rop6AbsoluteRects`). */
export const ROP6_SAVELOAD_MEMBERS = Object.freeze([
  Object.freeze({
    key: 'saveSprite', name: 'm_sgSaveBtn', member: 0xe8, offset: 1352, id16: 18,
    idWord: 0x400001, kind: 'SpriteGroup', hittable: false,
    rect: Object.freeze({ x: 0, y: 0, w: 120, h: 120 }),
    abs: Object.freeze({ x: -3, y: 0, w: 120, h: 120 }),
    sprite: Object.freeze({ set: 81, rest: 0, restData: 1, restCuts: 9, hideData: 2, hideCuts: 10 }),
    cite: 'id-2 OnAction bind @0x11e1e8 (name 0x7aaf48); Show([0x1bc]^1) @0x178c6a-86; bit14 clear → leaf gate @0x1b838e fails',
  }),
  Object.freeze({
    key: 'loadSprite', name: 'm_sgLoadBtn', member: 0xec, offset: 1436, id16: 19,
    idWord: 0x400001, kind: 'SpriteGroup', hittable: false,
    rect: Object.freeze({ x: 0, y: 0, w: 120, h: 120 }),
    abs: Object.freeze({ x: 99, y: 0, w: 120, h: 120 }),
    sprite: Object.freeze({ set: 80, rest: 0, restData: 1, restCuts: 9, hideData: 2, hideCuts: 10 }),
    cite: 'id-2 OnAction bind @0x11e1fe (name 0x7aaf54); Show([0x1bc]^1) @0x178c88-98; bit14 clear → leaf gate @0x1b838e fails',
  }),
  Object.freeze({
    key: 'saveTwin', name: 'm_pnlTouch_SaveBtn', member: 0x12c, offset: 2708, id16: 35,
    idWord: 0x4001, kind: 'Panel', hittable: false,
    rect: Object.freeze({ x: -3, y: 0, w: 120, h: 120 }),
    abs: Object.freeze({ x: -3, y: 0, w: 120, h: 120 }),
    cite: 'member resolve @0x11e176 (name 0x7ab0e4); Show(0) @0x178c9a, no shower in-binary → BeenHit bit15 gate @0x1bd546 fails',
  }),
  Object.freeze({
    key: 'loadTwin', name: 'm_pnlTouch_LoadBtn', member: 0x130, offset: 2740, id16: 36,
    idWord: 0x4001, kind: 'Panel', hittable: false,
    rect: Object.freeze({ x: 99, y: 0, w: 120, h: 120 }),
    abs: Object.freeze({ x: 99, y: 0, w: 120, h: 120 }),
    cite: 'member resolve @0x11e19e (name 0x7ab0f8); Show(0) @0x178ca6, no shower in-binary → BeenHit bit15 gate @0x1bd546 fails',
  }),
  Object.freeze({
    key: 'cancelTwin', name: 'm_pnlTouch_CancelBtn', member: null, offset: 2516, id16: 29,
    idWord: 0x4001, kind: 'Panel', hittable: true,
    rect: Object.freeze({ x: -3, y: 0, w: 135, h: 106 }),
    abs: Object.freeze({ x: -3, y: 0, w: 135, h: 106 }),
    cite: 'visible + bit14 → the live cell under the dead twins (AZ tapClose-exact)',
  }),
]);

export class RoP6SaveLoadError extends Error {
  constructor(kind, message, info = {}) {
    super(`${kind}: ${message}`);
    this.name = 'RoP6SaveLoadError';
    this.kind = kind;
    Object.assign(this, info);
  }
}

const fail = (kind, msg, info) => {
  throw new RoP6SaveLoadError(kind, msg, info);
};

/**
 * The Create-arg byte [0x1bc] (`strb @0x17900e`) per menu entry point —
 * the single input of the sprite Show rule.
 * - 'choice': EventSelect::SelectMenu passes r1=1 (@0x162d92/@0x162da6).
 * - 'scene': LoadIngameState state 4 passes [GameUtilSave+0x36] (@0x1776e2).
 * - 'inven': InvenGame::_sgOption passes [InvenGame+0x4b8]^1 (@0x158462/6a).
 * `saveLocked` = [GameUtilSave+0x36] (nonzero = the Save dispatcher @0x19c83e
 * no-op lock); `invenType` = [InvenGame+0x4b8] (`SetInvenType @0x15872c`,
 * armed 1 by LoadIngameState state 2, 0 by state 3 @0x1776c2-6ca).
 */
export function roP6SaveLoadCreateArg({ openedFrom, saveLocked = 0, invenType = 0 } = {}) {
  if (openedFrom === 'choice') return 1;
  if (openedFrom === 'scene') return saveLocked ? 1 : 0;
  if (openedFrom === 'inven') return invenType ? 0 : 1;
  fail('bad-entry', `openedFrom must be choice|scene|inven, got ${String(openedFrom)}`, { openedFrom });
  return 1;
}

/** Sprites painted iff [0x1bc]==0 (`eor #1` @0x178c7e/@0x178c92). */
export function roP6SaveLoadShown(args = {}) {
  return roP6SaveLoadCreateArg(args) === 0;
}

/**
 * The task-0x24 leg (pure, shared by the module and the loop hunk):
 * `SaveNetCB @0x178884` branches on r2 (`cbz @0x17888e`).
 * `netOk=true` = the r2==0 success leg: local write + row 184.
 * `netOk=false` = the r2!=0 error leg: row 185 ONLY, no write.
 */
export function roP6SaveLeg({ netOk } = {}) {
  if (netOk === true) {
    return {
      commit: true, row: ROP6_SAVELOAD_TEXT_ROWS.saveOk, short: ROP6_SAVELOAD_SHORTS.saveOk,
      cite: 'SaveNetCB r2==0: Save(save,0,[GS+6],-1) @0x1788c8 + OnlyText(row 184) @0x1788e6',
    };
  }
  if (netOk === false) {
    return {
      commit: false, row: ROP6_SAVELOAD_TEXT_ROWS.saveFail, short: ROP6_SAVELOAD_SHORTS.saveFail,
      cite: 'SaveNetCB r2!=0: OnlyText(row 185) @0x1788aa, no write',
    };
  }
  fail('bad-leg', `netOk must be a bool, got ${String(netOk)}`, { netOk });
  return null;
}

/**
 * The load-confirm leg (pure): `PopupCB_LoadSelect @0x178808`
 * (`cbnz r1 @0x17880a`). confirm=true → Load + state 6; false → nothing.
 */
export function roP6LoadLeg({ confirm } = {}) {
  if (confirm === true) {
    return {
      load: true, state: 6,
      cite: 'PopupCB yes: Load(save,1,-1,-1) @0x17881e + SetIngameState(GetInstance(),6) @0x178822-2c',
    };
  }
  return {
    load: false, state: null,
    cite: 'PopupCB no: cbnz falls @0x17880a, return, nothing',
  };
}

/**
 * Mount the save/load corner over parsed form 17: the P6-AZ runtime view
 * (twins bit15-hidden — the device's `Show(0)`), the four member cells, and
 * the dialog lane (`popupMount` = `mountRoP6Popup(form3...)`, `tables` =
 * `parseRoP6Tables(xlsx)`, or an injected `resolveText(row)`).
 */
export function mountRoP6SaveLoad({
  form, tables = null, popupMount = null, resolveText = null,
  openedFrom = 'scene', saveLocked = 0, invenType = 0,
} = {}) {
  if (!form || form.formId !== ROP6_SAVELOAD_FORM_ID) {
    fail('bad-form', `saveload mount needs form 17, got ${form ? form.formId : String(form)}`, {});
  }
  const createArg = roP6SaveLoadCreateArg({ openedFrom, saveLocked, invenType });
  const screen = mountRoP6Screen(form, {
    showHidden: false,
    idWordOf: (control) => ((control.id16 === 35 || control.id16 === 36)
      ? ((control.idWord >>> 0) | ROP6_ID_HIDDEN) >>> 0
      : (control.idWord >>> 0)),
  });
  const cells = {};
  for (const m of ROP6_SAVELOAD_MEMBERS) cells[m.key] = { ...m.rect, ...{ offset: m.offset, id16: m.id16 } };
  return {
    formId: ROP6_SAVELOAD_FORM_ID,
    screen,
    cells,
    openedFrom,
    createArg,
    shown: createArg === 0,
    hiddenByCancel: false,
    popup: null,
    popupRole: null,
    tables,
    popupMount,
    resolveText,
  };
}

function needPopupLane(state) {
  if (!state.popupMount) fail('no-popup-mount', 'this dialog needs mountRoP6Popup(form 3) cells', {});
  if (typeof state.resolveText !== 'function' && !state.tables) {
    fail('no-text', 'this dialog needs parsed xlsx tables or resolveText(row)', {});
  }
}

/**
 * Resolve a SET_07 row to its pool string: the device reads the u32 pool
 * offset at `row*4` (`GetXlsString @0x1922ac` adds it to `[Xls+0x20]`).
 * `resolveText(row)` overrides (hosts without the xlsx lane).
 */
export function roP6SaveLoadText(state, row) {
  if (typeof state.resolveText === 'function') return String(state.resolveText(row));
  if (!state.tables) fail('no-text', 'roP6SaveLoadText needs tables or resolveText(row)', { row });
  return getRoP6Text(state.tables, getRoP6Cell(state.tables, 7, row, 0));
}

/** The device-exact tap: run the real runtime hit-test and report. Save/load
 *  cells never resolve (sprites bit14-clear @0x1b838e, twins bit15-hidden
 *  @0x1bd546 — proven per-tap, not asserted): the intent stays null with
 *  the named refusal; Cancel/mode cells report through `tap` untouched. */
export function tapRoP6SaveLoad(state, x, y) {
  if (!state || !state.screen) fail('bad-state', 'tap needs mountRoP6SaveLoad() state', {});
  const tap = state.screen.tap(x, y);
  const hit = tap.hit ?? null;
  const member = ROP6_SAVELOAD_MEMBERS.find((m) => m.offset === hit) ?? null;
  if (member && (member.key === 'saveSprite' || member.key === 'loadSprite'
    || member.key === 'saveTwin' || member.key === 'loadTwin')) {
    return {
      ...tap, member: member.key,
      intent: null,
      refusal: 'rop6-saveload-touch-unreachable',
      why: `${member.name} @${member.offset} cannot fire by touch (${member.cite})`,
    };
  }
  return { ...tap, member: member ? member.key : null, intent: null };
}

/** Prove the dead band statically: no design point resolves to a save/load
 *  cell through the real hit-test (the `rop6FindTapPointFor` null pair). */
export function proveRoP6SaveLoadDead(state) {
  const out = {};
  for (const key of ['saveSprite', 'loadSprite', 'saveTwin', 'loadTwin']) {
    const m = ROP6_SAVELOAD_MEMBERS.find((r) => r.key === key);
    out[key] = rop6FindTapPointFor(state.screen, m.offset);
  }
  return out;
}

function openPopup(state, role, row, short) {
  needPopupLane(state);
  const text = roP6SaveLoadText(state, row);
  const popup = showRoP6Popup({
    mount: state.popupMount, kind: 'only', short, hideCancel: false, text,
  });
  state.popup = popup;
  state.popupRole = role;
  return popup;
}

/**
 * Run the Save handler's consequences (`m_sgSaveBtn__OnAction @0x178514`):
 * the task-0x24 leg + the result dialog. Returns `{ leg, popup }`; `leg`
 * carries `commit` for the loop hunk (`saveManual` writes iff true —
 * `writeRoP6Save`, the op114-identical payload D(11,epi)+A{3,4,6}).
 * PORT RULE (BD H-BD3, recorded): the device only writes after a server
 * success; offline the port passes netOk=true and writes anyway.
 */
export function pressRoP6Save(state, { netOk } = {}) {
  if (!state) fail('bad-state', 'pressRoP6Save needs mountRoP6SaveLoad() state', {});
  if (state.popup) fail('busy', 'a save/load dialog is already open', { role: state.popupRole });
  const leg = roP6SaveLeg({ netOk });
  const popup = openPopup(state, netOk ? 'save-ok' : 'save-fail', leg.row, leg.short);
  return { leg, popup };
}

/** Run the Load handler (`m_sgLoadBtn__OnAction @0x178438`): the row-186
 *  YESNO confirm (owner+cb = this/PopupCB_LoadSelect — modelled by the
 *  close mapping in `tapRoP6SaveLoadPopup`). */
export function pressRoP6Load(state) {
  if (!state) fail('bad-state', 'pressRoP6Load needs mountRoP6SaveLoad() state', {});
  if (state.popup) fail('busy', 'a save/load dialog is already open', { role: state.popupRole });
  const popup = openPopup(
    state, 'load-confirm',
    ROP6_SAVELOAD_TEXT_ROWS.loadConfirm, ROP6_SAVELOAD_SHORTS.loadConfirm,
  );
  return { popup };
}

function finishPopup(state, closeIntent) {
  const role = state.popupRole;
  state.popup = null;
  state.popupRole = null;
  if (role === 'load-confirm') {
    const leg = roP6LoadLeg({ confirm: closeIntent.confirm === true });
    return {
      intent: leg.load ? 'saveload-load-commit' : null,
      leg,
      cite: leg.cite,
      ...(leg.load ? {} : { refusal: 'rop6-saveload-load-declined' }),
    };
  }
  return {
    intent: 'saveload-notice-closed', role,
    cite: 'save result popups carry no callback (owner 0/cb 0 @0x1788a0-aa/@0x1788dc-e6) — close ends the flow',
  };
}

/** Tap the open dialog (device `PressButton @0x18ead8` via the popup lane):
 *  buttons close; the close maps through `PopupCB_LoadSelect` for the
 *  confirm (yes → `saveload-load-commit` for the loop's `loadManual`). */
export function tapRoP6SaveLoadPopup(state, x, y) {
  if (!state || !state.popup) fail('no-popup', 'no save/load dialog is open', {});
  const r = tapRoP6Popup(state.popup, x, y);
  if (!r.intent || r.intent.type !== 'rop6-popup') return { ...r, done: false };
  const closed = closeRoP6Popup(state.popup);
  return { ...r, ...finishPopup(state, closed.intent), done: true };
}

/** The device back key on the open dialog (`OnProc_BackButton @0x18e744`
 *  via the popup lane; X shown on all three dialogs so back = cancel). */
export function backRoP6SaveLoad(state) {
  if (!state || !state.popup) fail('no-popup', 'no save/load dialog is open', {});
  const r = backRoP6Popup(state.popup);
  if (!r.intent) return { ...r, done: false };
  const closed = closeRoP6Popup(state.popup);
  return { ...r, ...finishPopup(state, closed.intent), done: true };
}

/** Tick the open dialog's fade (`_cusAfterProc__OnProcess @0x18de34`). */
export function stepRoP6SaveLoad(state) {
  if (!state || !state.popup) return state;
  stepRoP6Popup(state.popup);
  return state;
}

/**
 * The Cancel side effect on the corner (`m_sgCancelBtn__OnAction @0x178474`):
 * visible save/load sprites are ChangeStated to 2 (@0x178502-@0x17850c);
 * the state-2 tick leg plays the 10-cut hide anim then HIDES the sprite
 * (`ChangeState(-1)` + `Show(0)` + NULL `[sg+0x80]` skip @0x1bc650-66) and
 * never fires OnAction (the fire leg @0x1bc66e sits under state==5
 * @0x1bc610 — unarmed here). Models the hide (paint reads it); emits NO
 * loop intent — tapClose keeps its exactness (menus.js untouched).
 */
export function noteRoP6SaveLoadCancel(state) {
  if (!state) fail('bad-state', 'noteRoP6SaveLoadCancel needs mountRoP6SaveLoad() state', {});
  if (!state.shown || state.hiddenByCancel) {
    return { animated: [], hiddenByCancel: state.hiddenByCancel, intent: null };
  }
  state.hiddenByCancel = true;
  return {
    animated: ['saveSprite', 'loadSprite'],
    cuts: 10,
    hiddenByCancel: true,
    intent: null,
    cite: 'ChangeState(2) @0x178502-0c → 10-cut data-2 anim (sets 81/80) → hide leg @0x1bc650-66; [sg+0x80] NULL (no id-4 bind: 3 binds all OnAction) so no fire',
  };
}

/** Corner visibility for paint: authored-shown AND not cancel-hidden. */
export function roP6SaveLoadCornerVisible(state) {
  return state.shown && !state.hiddenByCancel;
}
