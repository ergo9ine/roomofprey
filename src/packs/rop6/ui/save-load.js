/** Pack-6 (grey-city 2) in-game Save / Load (gap G2): form-17 twins, task 0x24,
 * the load confirm, state-6 resume.
 *
 * NATIVE GROUND (`libmyst2.theater.5579f076.arm32` & `.original.4a6c17d3`):
 * - Twins: m_sgSaveBtn [+0xe8] @1352 / m_sgLoadBtn [+0xec] @1436 (sprites,
 *   idWord 0x400001 — bit22 set so linked twins follow SpriteGroup state),
 *   m_pnlTouch_SaveBtn [+0x12c] @2708 / m_pnlTouch_LoadBtn [+0x130] @2740
 *   (panels, idWord 0x4001), m_pnlTouch_CancelBtn @2516 (idWord 0x4001).
 * - Show rule (`InGameMenu::__Init`): sprites `Show([0x1bc]^1)` (`arg === 0`),
 *   twins `Show(0)` at __Init, then `cflUiSpriteGroup::ChangeState @T 0x246d1c-30`
 *   re-shows Save/Load twins at appear end (pump 9) when `createArg === 0`.
 * - Cancel cascade (`m_sgCancelBtn__OnAction @T 0x1c9a64 -> 0x1c9f8c`): pressing
 *   Cancel (state 3->5, 1 pump) runs OnAction, ChangeStates bg/cancelArt and
 *   shown save/load sprites to state 2 (10-pump hide anim -> state -1, hidden),
 *   and closes at `OnSpriteEnd_CloseCheck @T 0x1c9f8c`.
 * - Save fire (`SaveNetCB`), Load confirms (`PopupCB_LoadSelect`), and SET_07
 *   rows 184/185/186 match disassembly verbatim.
 */
import { mountRoP6Screen } from './screens.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { ROP6_ID_HIDDEN } from './forms.js';
import { rop6AdjustFormTree, rop6AnchorAdjustPanel, rop6CloneFormAdjusted, rop6ZoomScale100 } from './summary.js';
import {
  showRoP6Popup,
  tapRoP6Popup,
  backRoP6Popup,
  stepRoP6Popup,
  closeRoP6Popup,
} from './popup.js';
import { getRoP6Cell, getRoP6Text } from '../core/tables.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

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
 *  is the anchored form-17 design rect (`rop6AdjustFormTree`: top-right
 *  Save (1164,0), Load (1061,0); resting state 1 = data 0 with SAVE/LOAD icons). */
export const ROP6_SAVELOAD_MEMBERS = Object.freeze([
  Object.freeze({
    key: 'saveSprite', name: 'm_sgSaveBtn', member: 0xe8, offset: 1352, id16: 18,
    idWord: 0x400001, kind: 'SpriteGroup', hittable: false,
    rect: Object.freeze({ x: 0, y: 0, w: 120, h: 120 }),
    abs: Object.freeze({ x: 1164, y: 0, w: 120, h: 120 }),
    sprite: Object.freeze({ set: 81, rest: 1, restData: 0, restCuts: 1, hideData: 2, hideCuts: 10 }),
    cite: 'id-2 OnAction bind @0x11e1e8 (name 0x7aaf48); Show([0x1bc]^1) @0x178c6a-86; bit14 clear → leaf gate @0x1b838e fails',
  }),
  Object.freeze({
    key: 'loadSprite', name: 'm_sgLoadBtn', member: 0xec, offset: 1436, id16: 19,
    idWord: 0x400001, kind: 'SpriteGroup', hittable: false,
    rect: Object.freeze({ x: 0, y: 0, w: 120, h: 120 }),
    abs: Object.freeze({ x: 1061, y: 0, w: 120, h: 120 }),
    sprite: Object.freeze({ set: 80, rest: 1, restData: 0, restCuts: 1, hideData: 2, hideCuts: 10 }),
    cite: 'id-2 OnAction bind @0x11e1fe (name 0x7aaf54); Show([0x1bc]^1) @0x178c88-98; bit14 clear → leaf gate @0x1b838e fails',
  }),
  Object.freeze({
    key: 'saveTwin', name: 'm_pnlTouch_SaveBtn', member: 0x12c, offset: 2708, id16: 35,
    idWord: 0x4001, kind: 'Panel', hittable: true,
    rect: Object.freeze({ x: -3, y: 0, w: 120, h: 120 }),
    abs: Object.freeze({ x: 1164, y: 0, w: 120, h: 120 }),
    cite: 'Init Show(0) @T 0x1ca294 -> activated at m_sgSaveBtn appear end (state 0->1, pump 9) via bit22 link @T 0x246d1c-30',
  }),
  Object.freeze({
    key: 'loadTwin', name: 'm_pnlTouch_LoadBtn', member: 0x130, offset: 2740, id16: 36,
    idWord: 0x4001, kind: 'Panel', hittable: true,
    rect: Object.freeze({ x: 99, y: 0, w: 120, h: 120 }),
    abs: Object.freeze({ x: 1061, y: 0, w: 120, h: 120 }),
    cite: 'Init Show(0) @T 0x1ca2a0 -> activated at m_sgLoadBtn appear end (state 0->1, pump 9) via bit22 link @T 0x246d1c-30',
  }),
  Object.freeze({
    key: 'cancelTwin', name: 'm_pnlTouch_CancelBtn', member: null, offset: 2516, id16: 29,
    idWord: 0x4001, kind: 'Panel', hittable: true,
    rect: Object.freeze({ x: -3, y: 0, w: 135, h: 106 }),
    abs: Object.freeze({ x: -4, y: 0, w: 135, h: 106 }),
    cite: 'linked to m_sgCancelBtn (state 1/3 shown, 0/2/5/-1 hidden) -> Cancel cascade @T 0x1c9a64 -> 0x1c9f8c',
  }),
]);

const fail = (kind, msg, info = {}) => {
  throw new PackError('ROP6_SAVELOAD', `${kind}: ${msg}`, { pack: 'rop6', kind, detail: info, info, props: info });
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
  const opts = arguments[0] && typeof arguments[0] === 'object' ? arguments[0] : {};
  const saveOk = opts.saveOk ?? true;
  if (netOk === true) {
    if (!saveOk
        && applyRoP6Patch(policyOf(opts), 'ROP6-B08', 'ui/save-load.roP6SaveLeg', { netOk, saveOk })) {
      return {
        commit: false, row: ROP6_SAVELOAD_TEXT_ROWS.saveFail, short: ROP6_SAVELOAD_SHORTS.saveFail,
        cite: 'ROP6-B08: SaveNetCB r2==0 with failed/locked local Save -> OnlyText(row 185) instead of false-OK row 184',
      };
    }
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
const SAVELOAD_ANIM_TICKS = Object.freeze({
  bg: Object.freeze({ 0: 4, 2: 10 }),
  cancelArt: Object.freeze({ 0: 9, 2: 10, 5: 1 }),
  save: Object.freeze({ 0: 9, 2: 10, 5: 5 }),
  load: Object.freeze({ 0: 9, 2: 10, 5: 5 }),
});

const SAVELOAD_SPRITE_ORDER = Object.freeze(['bg', 'cancelArt', 'save', 'load']);

function buildSaveLoadAdjustMap(form) {
  const out = new Map();
  const walk = (nodes, parentAbs) => {
    for (const node of nodes) {
      const align = node.tail ? node.tail.UNKNOWN_HEAD_U8_15 : 0;
      const raw = {
        x: rop6ZoomScale100(node.x), y: rop6ZoomScale100(node.y),
        w: rop6ZoomScale100(node.w), h: rop6ZoomScale100(node.h),
      };
      const isPanel = node.kindName === 'Panel' || node.kindName === 'DrawPanel' || node.kind === 9 || node.kind === 15;
      const rel = isPanel ? rop6AnchorAdjustPanel(raw, parentAbs, align) : { ...raw };
      const abs = { x: parentAbs.x + rel.x, y: parentAbs.y + rel.y, w: rel.w, h: rel.h };
      out.set(node.offset, { ...abs, align, r8: 0, r7: 0 });
      if (node.children && node.children.length) walk(node.children, abs);
    }
  };
  walk(form.children, { x: 0, y: 0, w: 1280, h: 768 });
  return out;
}

function adjustSaveLoadForm(form, formBytes) {
  const adj = formBytes ? rop6AdjustFormTree(form, formBytes) : buildSaveLoadAdjustMap(form);
  const adjusted = rop6CloneFormAdjusted(form, adj);
  const byOff = new Map();
  const collect = (nodes) => {
    for (const n of nodes ?? []) {
      byOff.set(n.offset, n);
      if (n.children && n.children.length) collect(n.children);
    }
  };
  collect(adjusted.children);
  adjusted.regOrder = form.regOrder.map((c) => byOff.get(c.offset) ?? c);
  return adjusted;
}

function computeCloseVerdict(ingameState, closeCallback) {
  if (closeCallback) return Object.freeze({ via: 'SetDead', setDead: true, setIngameState: null, callback: true });
  if (ingameState === null || ingameState === undefined) {
    return Object.freeze({ via: 'SetDead', setDead: true, setIngameState: null, callback: false });
  }
  const signed = (ingameState << 24) >> 24;
  if (((signed - 2) >>> 0) <= 1) {
    return Object.freeze({ via: 'SetDead', setDead: true, setIngameState: null, callback: false });
  }
  return Object.freeze({ via: 'SetIngameState(0)', setDead: false, setIngameState: 0, callback: false });
}

function setSaveLoadSpriteState(state, key, st) {
  const s = state.chrome[key];
  if (s.state === st) return;
  s.state = st;
  s.age = 0;
  if (key === 'cancelArt' && st !== 4) state.touch.cancel = st === 1 || st === 3;
  if (key === 'save' && st !== 4) state.touch.save = s.shown && (st === 1 || st === 3);
  if (key === 'load' && st !== 4) state.touch.load = s.shown && (st === 1 || st === 3);
}

function triggerSaveLoadCancel(state) {
  setSaveLoadSpriteState(state, 'bg', 2);
  setSaveLoadSpriteState(state, 'cancelArt', 2);
  if (state.chrome.save.shown) setSaveLoadSpriteState(state, 'save', 2);
  if (state.chrome.load.shown) setSaveLoadSpriteState(state, 'load', 2);
  const repeat = state.phase === 'closing';
  state.phase = 'closing';
  return {
    consumed: true,
    repeat,
    animated: state.shown ? ['saveSprite', 'loadSprite'] : [],
    cuts: 10,
    phase: state.phase,
    cite: 'm_sgCancelBtn__OnAction @T 0x1c9a64 -> ChangeState(2) -> 10-pump hide -> OnSpriteEnd_CloseCheck @T 0x1c9f8c',
  };
}

function pumpSaveLoadCornerOnce(state) {
  const events = [];
  state.pumps += 1;
  for (const key of SAVELOAD_SPRITE_ORDER) {
    const s = state.chrome[key];
    if (!s.shown) continue;
    s.age += 1;
    const len = SAVELOAD_ANIM_TICKS[key][s.state] ?? null;
    if (len === null || s.age < len) continue;
    const ended = s.state;
    if (ended === 0 || ended === 5) setSaveLoadSpriteState(state, key, 1);
    else if (ended === 2) {
      setSaveLoadSpriteState(state, key, -1);
      s.shown = false;
      if (key === 'save' || key === 'load') state.hiddenByCancel = true;
    }
    if (key === 'bg' && ended === 2) {
      state.verdict = computeCloseVerdict(state.ingameState, state.closeCallback);
      state.phase = 'closed';
      if (state.shown) state.hiddenByCancel = true;
      events.push({ pump: state.pumps, type: 'close', verdict: state.verdict });
    } else if (ended === 5) {
      if (key === 'cancelArt') {
        const c = triggerSaveLoadCancel(state);
        events.push({ pump: state.pumps, type: 'cancel', via: 'touch', repeat: c.repeat });
      } else {
        events.push({ pump: state.pumps, type: key });
      }
    } else if (ended === 0 && (key === 'save' || key === 'load')) {
      events.push({ pump: state.pumps, type: 'touch-shown', member: key });
    }
    if (state.phase === 'closed') break;
  }
  return events;
}

function liveIdWordOf(control, touch) {
  const w = control.idWord >>> 0;
  let shown = null;
  if (control.offset === 2708) shown = touch.save;
  else if (control.offset === 2740) shown = touch.load;
  else if (control.offset === 2516) shown = touch.cancel;
  if (shown === null) return w;
  return shown ? (w & ~ROP6_ID_HIDDEN) >>> 0 : (w | ROP6_ID_HIDDEN) >>> 0;
}

/**
 * Mount form 17 aligned with `menus.js` `[P6-C26]`: twins start hidden at
 * `__Init` (`appearComplete = false`) and activate at appear-end (pump 9) via
 * `cflUiSpriteGroup::ChangeState @T 0x246d1c-30` when `createArg === 0`.
 */
export function mountRoP6SaveLoad({
  form, formBytes = null, tables = null, popupMount = null, resolveText = null,
  openedFrom = 'scene', saveLocked = 0, invenType = 0,
  ingameState = null, closeCallback = false, appearComplete = false,
  patchPolicy = null, patchMode, search,
} = {}) {
  if (!form || form.formId !== ROP6_SAVELOAD_FORM_ID) {
    fail('bad-form', `saveload mount needs form 17, got ${form ? form.formId : String(form)}`, {});
  }
  const resolvedPolicy = policyOf({ patchPolicy, patchMode, search });
  const createArg = roP6SaveLoadCreateArg({ openedFrom, saveLocked, invenType });
  const shown = createArg === 0;
  const adjustedForm = adjustSaveLoadForm(form, formBytes);
  const touch = {
    cancel: true,
    save: appearComplete && shown,
    load: appearComplete && shown,
  };
  const chrome = {
    bg: { shown: true, state: appearComplete ? 1 : 0, age: 0 },
    cancelArt: { shown: true, state: appearComplete ? 1 : 0, age: 0 },
    save: { shown, state: appearComplete ? 1 : 0, age: 0 },
    load: { shown, state: appearComplete ? 1 : 0, age: 0 },
  };
  const screen = mountRoP6Screen(adjustedForm, {
    showHidden: false,
    idWordOf: (control) => liveIdWordOf(control, touch),
    patchPolicy: resolvedPolicy,
  });
  const cells = {};
  for (const m of ROP6_SAVELOAD_MEMBERS) cells[m.key] = { ...m.abs, offset: m.offset, id16: m.id16 };
  const state = {
    formId: ROP6_SAVELOAD_FORM_ID,
    screen,
    cells,
    openedFrom,
    createArg,
    shown,
    touch,
    chrome,
    phase: 'open',
    verdict: null,
    pumps: appearComplete ? 9 : 0,
    ingameState,
    closeCallback,
    hiddenByCancel: false,
    popup: null,
    popupRole: null,
    tables,
    popupMount,
    resolveText,
    patchPolicy: resolvedPolicy,
    tick(n = 1) {
      const all = [];
      const k = Number.isInteger(n) && n > 0 ? n : 0;
      for (let i = 0; i < k && state.phase !== 'closed'; i += 1) all.push(...pumpSaveLoadCornerOnce(state));
      return all;
    },
    settle(max = 64) {
      const all = [];
      for (let i = 0; i < max && state.phase !== 'closed'; i += 1) {
        const busy = SAVELOAD_SPRITE_ORDER.some((k) => state.chrome[k].shown && SAVELOAD_ANIM_TICKS[k][state.chrome[k].state] !== undefined);
        if (!busy) break;
        all.push(...state.tick(1));
      }
      return all;
    },
    tapLive(x, y) { return tapRoP6SaveLoad(state, x, y); },
    cancel() { return rop6CancelSaveLoad(state); },
  };
  return state;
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

/**
 * Live hit-test aligned with `[P6-C26]` (`menus.js` `tapLive`): once appear
 * finishes (pump 9, `touch.save`/`touch.load` activated via `@T 0x246d1c-30`),
 * tapping Save/Load twins presses the linked SpriteGroup (`state 3 -> 5`,
 * 5 pumps to `OnAction`); tapping Cancel presses `m_sgCancelBtn` (`state 3 -> 5`,
 * 1 pump to `@T 0x1c9a64`).
 */
export function tapRoP6SaveLoad(state, x, y) {
  if (!state || !state.screen) fail('bad-state', 'tap needs mountRoP6SaveLoad() state', {});
  if (state.phase === 'closed') return { hit: null, activated: false, member: null, intent: null, dead: true };
  const tap = state.screen.tap(x, y);
  const hit = tap.hit ?? null;
  const member = ROP6_SAVELOAD_MEMBERS.find((m) => m.offset === hit) ?? null;
  const key = member ? member.key : null;
  const linkOf = { saveTwin: 'save', loadTwin: 'load', cancelTwin: 'cancelArt' };
  const spriteKey = linkOf[key] ?? null;
  if (!spriteKey) return { ...tap, member: key, intent: null };
  if (!tap.activated) return { ...tap, member: key, intent: null, press: null };
  const s = state.chrome[spriteKey];
  if (!s.shown || (s.state !== 1 && s.state !== 3)) {
    return { ...tap, member: key, intent: null, press: { pressed: false, blocked: 'sprite-state', state: s.state } };
  }
  setSaveLoadSpriteState(state, spriteKey, 3);
  setSaveLoadSpriteState(state, spriteKey, 5);
  const actionIn = SAVELOAD_ANIM_TICKS[spriteKey][5];
  const intentMap = { save: 'saveload-save', load: 'saveload-load', cancelArt: 'saveload-cancel' };
  return {
    ...tap,
    member: key,
    intent: intentMap[spriteKey],
    press: { pressed: true, actionIn },
  };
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
export function pressRoP6Save(state, { netOk, saveOk = true, patchPolicy = null, patchMode, search } = {}) {
  if (!state) fail('bad-state', 'pressRoP6Save needs mountRoP6SaveLoad() state', {});
  if (state.popup) fail('busy', 'a save/load dialog is already open', { role: state.popupRole });
  const policy = policyOf({ patchPolicy, patchMode, search }) ?? state.patchPolicy ?? null;
  const leg = roP6SaveLeg({ netOk, saveOk, patchPolicy: policy });
  const role = leg.row === ROP6_SAVELOAD_TEXT_ROWS.saveOk ? 'save-ok' : 'save-fail';
  const popup = openPopup(state, role, leg.row, leg.short);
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

/** Tick open popup fade and advance corner sprite animations by `n` pumps. */
export function stepRoP6SaveLoad(state, n = 1) {
  if (!state) return state;
  if (state.popup) stepRoP6Popup(state.popup);
  if (state.phase !== 'closed' && typeof state.tick === 'function') state.tick(n);
  return state;
}

/**
 * Trigger the Cancel cascade (`m_sgCancelBtn__OnAction @T 0x1c9a64`):
 * ChangeStates bg, cancelArt, and any shown Save/Load sprites to state 2
 * (10-pump hide animation), closing via `OnSpriteEnd_CloseCheck @T 0x1c9f8c`.
 * Pass `{ settle: true }` to advance the 10-pump hide immediately.
 */
export function rop6CancelSaveLoad(state, { settle = false } = {}) {
  if (!state || !state.chrome) fail('bad-state', 'rop6CancelSaveLoad needs mountRoP6SaveLoad() state', {});
  if (state.phase === 'closed') {
    return { consumed: false, animated: [], hiddenByCancel: state.hiddenByCancel, phase: state.phase };
  }
  const out = triggerSaveLoadCancel(state);
  if (settle && typeof state.settle === 'function') state.settle();
  return { ...out, phase: state.phase, hiddenByCancel: state.hiddenByCancel, verdict: state.verdict };
}

/** Corner visibility for paint: authored-shown and still visible on screen. */
export function roP6SaveLoadCornerVisible(state) {
  return Boolean(state && state.shown && !state.hiddenByCancel && (!state.chrome || state.chrome.save.shown));
}
