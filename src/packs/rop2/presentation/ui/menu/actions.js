// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { netManageKey } from '../net-manage.js';
import { menuShiftCurSel, menuShiftRow, rop2HelpPageLines } from '../../render/menu.js';
import { helpBodyTouchAt, helpKeyOutcome, helpTabAt, helpTabOutcome, quitConfirmTapOutcome, saveFlowGate, saveFlowTick } from '../secondary.js';
import { confirmCharSubOrLeaf, confirmKeywordSubOrLeaf, confirmOptOrSysLeaf } from './confirm.js';
import { inSubtitle } from './hit-tests.js';
import { applyMenuCharInfoUpDownBug, moveMenuCharDscSub, moveMenuKeywordDscSub, moveMenuKeywordTab, moveMenuSysTab } from './moves.js';
import { menuPolicy, resetMenuBoundaryPen, resolveLeafTabKeyLive } from './shared.js';
/**
 * @typedef {any} RoP2MenuHost
 * @typedef {any} RoP2MenuState
 * @typedef {any} RoP2MenuOwner
 * @typedef {Record<string, any>} RoP2MenuIntent
 * @typedef {Record<string, any>} RoP2MenuActionPlan
 * @typedef {any} RoP2MenuCtx
 * @typedef {any} RoP2MenuOpts
 * @typedef {{ x?: number, x0?: number, y: number, w: number, h: number }} RoP2MenuZone
 * @typedef {{ x0: number, y0: number, pitchX: number, pitchY: number, cellW: number, cellH: number }} RoP2MenuTouchZone
 */

/* Move the leaf cursor with native shiftCurSel3/shiftRow wrap rules. */
/**
 * @param {RoP2MenuOwner} m
 * @param {string} dir
 * @param {RoP2MenuOpts} [opts]
 * @returns {number}
 */
export function menuMove(m, dir, opts = null) {
  const { state, host, bump, itemLeafActive, itemKey, profileElem, elemForTab } = m;
  const upDown = dir === 'up' || dir === 'down';
  const leftRight = dir === 'left' || dir === 'right';
  if (itemLeafActive()) {
    itemKey(dir, opts);
    return state.itemState === 1 ? state.popupSel : state.sel;
  }
  if (state.sub === 'char-dsc') return moveMenuCharDscSub(m, dir, leftRight, upDown);
  if (state.sub === 'char-info') {
    const elem = profileElem();
    elem.sel = state.subSel;
    if (leftRight) menuShiftCurSel(elem, dir);
    else menuShiftRow(elem, dir);
    state.subSel = elem.sel;
    applyMenuCharInfoUpDownBug(m, upDown, elem.total, opts);
    bump();
    host.onChange?.();
    return state.subSel;
  }
  if (state.sub === 'keyword-dsc') return moveMenuKeywordDscSub(m, dir, leftRight, upDown);
  if (state.installed === 1) {
    const elem = elemForTab();
    if (elem.total <= 1 || leftRight) return state.sel;
    elem.sel = Math.min(state.sel, elem.total - 1);
    menuShiftRow(elem, dir);
    state.sel = elem.sel;
    bump();
    host.onChange?.();
    return state.sel;
  }
  if (state.installed === 2) return moveMenuKeywordTab(m, dir, leftRight);
  if (state.installed === 5) return moveMenuSysTab(m, dir, leftRight);
  return state.sel;
}

/* OK key / second tap on a selected target. Returns a host intent or null. */
/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} [opts]
 * @returns {any}
 */
export function menuConfirm(m, opts = null) {
  const { state, bump, itemLeafActive, itemKey, selectTab } = m;
  bump();
  if (state.notice) {
    state.notice = null;
    m.pendingTouch = null;
    return { type: 'ack-notice' };
  }
  if (itemLeafActive()) return itemKey(-5, opts).intent;
  if (state.sub === 'char-dsc' || state.sub === 'char-info') return confirmCharSubOrLeaf(m);
  if (state.sub === 'keyword-dsc') return confirmKeywordSubOrLeaf(m, opts);
  if (state.overview) return { type: 'enter-tab', tab: selectTab(state.tab, opts) };
  if (state.installed === 1) return confirmCharSubOrLeaf(m);
  if (state.installed === 2) return confirmKeywordSubOrLeaf(m, opts);
  if (state.installed === 4 || state.installed === 5) return confirmOptOrSysLeaf(m, opts);
  return null;
}

/* Cancel/CLR chain (leaf sub-pages pop first: KeywordMenu_KeyClear-style,
 *  ItemPop -16 0x58a18 → setState(0); leaf → overview → close; GameMenu_Close
 *  0x49940). */
/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} [opts]
 * @returns {any}
 */
export function menuCancel(m, opts = null) {
  const { state, host, bump, clearTouchPoint, exitSub, itemLeafActive, itemKey, close, applyNetManageResult, hfPen } = m;
  bump();
  // SysMenu_KeyPressForSave @0x49a28 runs first: the save popup is modal.
  const gate = saveFlowGate(state.saveStep);
  if (gate.swallow) {
    if (gate.ack) { state.saveStep = 0; clearTouchPoint(); bump(); return { type: 'save-ack' }; }
    return null;
  }
  if (state.notice) { state.notice = null; m.pendingTouch = null; return { type: 'ack-notice' }; }
  if (state.quitV !== null) { state.quitV = null; clearTouchPoint(); bump(); return { type: 'quit-answer', answer: 'no' }; } // CLR == OK-with-아니오
  if (state.help) { state.help = null; clearTouchPoint(); bump(); return { type: 'close-sub', sub: 'help' }; } // CLR: freeRes + leave -> sys
  if (state.netmanage) return applyNetManageResult(netManageKey(state.netmanage, 'CLR', { inGame: state.inGame !== false, policy: opts?.policy ?? host.policy }));
  if (state.sub === 'char-dsc') {
    state.sub = 'char-info'; clearTouchPoint(); state.dscIdx = null; state.dscSel = 0; // CharDsc CLR → CharInfoMenu_OnMsgOpen(0) @0x2f648
    return { type: 'close-sub', sub: 'char-dsc' };
  }
  if (state.sub) {
    const from = state.sub;
    exitSub();
    return { type: 'close-sub', sub: from };
  }
  if (itemLeafActive()) {
    // ItemMenu_KeyPressed(-16): browse → GameMenu_isBackGameMenuTab
    // @0x47414 (root), ItemPop → setState(0) @0x58a18, merge pick →
    // ItemPop_close @0x5818c (cursor back on the held slot), bands close,
    // the notify ignores it; the picker returns to the item leaf @0x2ffbc.
    const r = itemKey(-16, opts);
    return r.intent ?? { type: 'item-cancel', verdict: r.verdict };
  }
  // The keyword strip focus has no CLR arm of its own: KeywordMenu_
  // KeyPressedInTab -16 (@0x5a9cc → @0x5ab40) is KeywordMenu_KeyClear, the
  // same leaf exit the grid takes (@0x5adc8).
  // A short-menu leaf (_isQuickIn) closes the whole menu on CLR:
  // KeywordMenu_KeyClear @0x594bc / CharMenu_KeyPressed -16 @0x2fcd8 →
  // GameMenu_Close (@0x49940).
  if (!state.overview && state.quick && state.inGame === true && (state.installed === 1 || state.installed === 2)) {
    close(opts);
    return { type: 'closed' };
  }
  // Leaf CLR re-installs the root element (GameMenu_SetElementFunc — the
  // native SysMenu/ItemMenu -16 path); elem[0] is NOT reset, so the leaf
  // cursor stands. Root CLR closes (GameMenu_Close 0x49940).
  if (!state.overview) {
    state.overview = true;
    clearTouchPoint();
    resetMenuBoundaryPen(hfPen, state, menuPolicy(host, opts), 'GameMenu_Clear:reset-font-pen');
    bump();
    host.onChange?.();
    return { type: 'to-overview' };
  }
  close(opts);
  return { type: 'closed' };
}

/* Sys-leaf overlay taps (native modal order: save gate first, then the
 *  subTitle band, then the help tabs / quit zones; every other tap on the
 *  overlay is consumed — the sys rows underneath are unreachable). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @returns {Record<string, any>}
 */
export function menuTouchSysOverlay(m, x, y) {
  const { state, host, bump, clearTouchPoint } = m;
  const gate = saveFlowGate(state.saveStep);
  if (gate.swallow) {
    if (gate.ack) { state.saveStep = 0; bump(); host.onChange?.(); return { verdict: 'save-ack' }; }
    return { verdict: 'save-busy' };
  }
  if (inSubtitle(x, y)) {
    // QuitGame owns the subTitle band (QuitApp @0x63138 does not); both it
    // and the HelpMenu CLR route back to the sys leaf.
    state.quitV = null;
    state.help = null;
    clearTouchPoint();
    bump();
    host.onChange?.();
    return { verdict: 'overlay-back' };
  }
  if (state.help) {
    // HelpMenu_checkTouchPoint @0x45fc4 past cancel: the 8 tab zones
    // (74+12i,180,9,14) switch sections IMMEDIATELY (no confirm), then
    // MenuFrame_touchPageText @0x61e60 runs SECOND (after selectClear,
    // before the subtitle band): a tap inside the body rect
    // (initPageText (24,212,190,62) @0x45f60/0x45f64) sends key '8' = next
    // page (@0x61e6c pageCount guard), the scroll column TOP zone
    // (([0x28]-4, [0x2a]-9, 10, 20) = (218,213,10,20)) sends '2' = prev
    // (@0x61f74) and the BOTTOM zone ([0x2a]+[0x2c]-11 -> (218,291,10,20))
    // sends '8' again (sweep-menu-leaves S7).
    const tab = helpTabAt(x, y);
    const out = helpTabOutcome(tab, state.help.section);
    if (out.action === 'switch') {
      state.help = { section: out.tab, page: 0 };
      bump();
      host.onChange?.();
      return { verdict: 'help-tab', tab: out.tab };
    }
    const content = host.getContent?.() ?? null;
    const { maxPage } = rop2HelpPageLines(content, state.help.section, state.help.page);
    const turn = (/** @type {number} */ code) => {
      const next = helpKeyOutcome(code, state.help.section, state.help.page, maxPage);
      if (next.action === 'page') state.help = { section: state.help.section, page: next.page };
      bump();
      host.onChange?.();
      return { verdict: 'help-page', page: state.help.page };
    };
    if (x >= 218 && x <= 228 && y >= 213 && y <= 233) return turn(-1); // prev
    if (x >= 218 && x <= 228 && y >= 291 && y <= 311) return turn(-2); // next
    // ORIGINAL-BUG P2-S08-R2-05: HelpMenu_setText @0x45f9c..0x45fb0 stores the body
    // touch rect (24,212,190,62) while MenuFrame_drawPageText draws six 16px lines
    // (the sixth at y 292..302), so a tap on the visible last line is not a page turn.
    if (helpBodyTouchAt(x, y, { policy: menuPolicy(host) })) return turn(-2); // body = next
    return { verdict: 'consume' };
  }
  if (state.quitV !== null) {
    // QuitGame_checkTouchPoint @0x45dd0: 예 (40,251,66,16) / 아니오
    // (134,251,66,16) — a tap on the far side only selects; a tap on the
    // held side confirms (key -5).
    const out = quitConfirmTapOutcome(x, y, state.quitV);
    if (out.action === 'select') {
      state.quitV = out.v;
      bump();
      host.onChange?.();
      return { verdict: 'quit-select', v: out.v };
    }
    if (out.action === 'confirm') {
      const yes = state.quitV === 1;
      state.quitV = null;
      clearTouchPoint();
      bump();
      return { verdict: 'quit-answer', intent: { type: 'quit-answer', answer: yes ? 'yes' : 'no' } };
    }
    return { verdict: 'consume' };
  }
  return { verdict: 'consume' };
}

/* SysMenu_ProcessSave @0x46514 one frame step. The host calls this once
 *  per rendered frame while the save popup stands: pending -> saving (one
 *  frame with 저장중 visible, NO save yet), saving -> done + save effect
 *  + 저장완료 popup. Returns {step, effect, popup}. */
/**
 * @param {RoP2MenuOwner} m
 * @param {boolean} [collection]
 * @returns {any}
 */
export function menuAdvanceSave(m, collection = false) {
  const { state, host, bump } = m;
  const out = saveFlowTick(state.saveStep, collection);
  state.saveStep = out.step;
  if (out.effect) state.saveFailed = false; // a fresh write starts; the host marks the result
  bump();
  host.onChange?.();
  return out;
}

/* Approved ROP2-B02: SysMenu_ProcessSave @0x46514 installs the 완료 word
 *  unconditionally; the owner approved showing the failure notice instead
 *  when the write returns false. The step/ack flow is untouched. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
export function menuMarkSaveFailed(m) {
  const { state, host, bump } = m;
  state.saveFailed = true;
  bump();
  host.onChange?.();
}

/* Does the installed element's key table route '1'/'3' to
 *  GameMenu_LeftRight? (see key()). ItemPop / popup messages / the
 *  CharSelMenu transfer list / QuitGame / HelpMenu own the keys with
 *  tables that have no such row. The SysMenu save popup is handled by
 *  selectTab's own KeyPressForSave gate. */
/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} [opts]
 * @returns {boolean}
 */
export function menuLeafTabKeyLive(m, opts = null) {
  const { state, host } = m;
  return resolveLeafTabKeyLive(state, menuPolicy(host, opts));
}

/* Tab-change keys from the leaf input tables ('1' LEFT tab, '3' RIGHT tab). */
/**
 * @param {RoP2MenuOwner} m
 * @param {string} dir
 * @returns {number}
 */
export function menuTabStep(m, dir) {
  const { state, selectTab } = m;
  selectTab(state.tab + (dir === 'left' ? -1 : 1));
  return state.tab;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} text
 * @param {Record<string, any>} [meta]
 * @returns {void}
 */
export function menuShowNotice(m, text, meta = {}) {
  const { state, host, bump } = m;
  state.notice = { text, ...meta };
  m.pendingTouch = null;
  bump();
  host.onChange?.();
}

/**
 * @param {RoP2MenuOwner} m
 * @param {{ transferDisabled?: boolean, inGame?: boolean, kwAccess?: any[] }} [options]
 * @returns {void}
 */
export function menuSyncExternal(m, { transferDisabled, inGame, kwAccess } = {}) {
  const { state, bump } = m;
  if (transferDisabled !== undefined) state.transferDisabled = Boolean(transferDisabled);
  if (inGame !== undefined && state.inGame !== Boolean(inGame)) {
    state.inGame = Boolean(inGame);
    state.kwList = null;
  }
  if (Array.isArray(kwAccess)) state.kwAccess = kwAccess.slice();
  bump();
}

/* GameFrame_ReleaseRes @0x44c70/@0x44c80 (LoadFrame lw5 @0x5b740) ->
 *  GameMenu_ReleaseRes @0x4a0e4, then GameFrame_loadRes @0x44cfc (lw3 @0x5b7e0
 *  -> GameFrame_changeLoadRes @0x44c2c) -> GameMenu_LoadRes @0x4a17c reloads
 *  s/SPR_GM_T through SP_loadSpResS @0x72a34 -> SP_loadSprite @0x72440, whose
 *  0x72a18-0x72a20 stores zero to the sprite frame byte (sprite+0x38 =
 *  _cSprGMenu+0x40). The in-game subtitle counter therefore restarts at frame
 *  0 when a run's resources load (new/continue); ordinary menu open/close and
 *  tab changes inside the same run never touch the loaded sprite (S11-04,
 *  S08-06). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
export function menuResetAnim(m) {
  const { state, bump } = m;
  state.anim = 0;
  bump();
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [resolvedCell]
 * @returns {void}
 */
export function menuStepAnim(m, resolvedCell) {
  const { state } = m;
  if (resolvedCell !== undefined && resolvedCell !== null) {
    state.anim = (resolvedCell + 1) & 0xff;
  } else {
    // Native GameMenu_drawTitleIcon 0x47b18 / drawSubMenuTitle 0x46eac:
    // SP_drawSprite clamps request > maxFrame (15 for GM_T) to 0, caller stores return + 1.
    const resolved = (state.anim < 0 || state.anim > 15) ? 0 : state.anim;
    state.anim = (resolved + 1) & 0xff;
  }
}

/* The element Render prologue, run before every menu frame is drawn:
 *  KeywordMenu_Render @0x5a84c-0x5a858 (`ldrb; cmp #0; movne #0; strbne`)
 *  clears _keyWordTab before drawBg reads it — the strip focus a grid UP
 *  sets (@0x5ae34) never survives to a drawn frame.
 *  GameMenu_drawSubMenuTitle @0x46e28: sprite cell advances on each rendered frame. */
/**
 * @param {RoP2MenuOwner} m
 * @param {{ scheduled?: boolean }} [options]
 * @param {any} [opts]
 * @returns {void}
 */
export function menuBeginRender(m, { scheduled = true } = {}, opts = null) {
  const { state, host, hfPen } = m;
  // ORIGINAL-BUG P2-S10-11: KeywordMenu_Render @0x5a84c clears _keyWordTab on every render, limiting category focus to the window between frames
  // ORIGINAL-BUG P2-S12-R2-02: KeywordMenu_Render @0x5a84c-0x5a858 unconditionally clears _keyWordTab before KeywordMenu_drawBg @0x5a87c on every render
  if (
    state.open && !state.overview && state.installed === 2 && !state.sub && state.kwTab
    && !applyRoP2Patch(menuPolicy(host, opts), 'ROP2-B20', 'KeywordMenu_Render:preserve-tab-focus', { tab: state.tab })
  ) {
    state.kwTab = 0;
  }
  if (state.open && !state.overview && state.installed === 4 && !state.netmanage && scheduled) {
    state.renderedSel = state.sel;
    const pen = state.sel === 7 ? '#ffffff' : '#4c4c4c';
    hfPen.color = pen;
    state.livePen = pen;
  }
}

/* MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be30 returns without
 *  overwriting any pending point whose X is positive. */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function menuSetTouchPoint(m, x, y) {
  if (m.pendingTouch && m.pendingTouch.x > 0) return false;
  m.pendingTouch = { x: Math.round(x), y: Math.round(y) };
  return true;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
export function menuGetTouchPoint(m) {
  return m.pendingTouch;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
export function menuConsumeTouchPoint(m) {
  const pt = m.pendingTouch;
  m.pendingTouch = null;
  return pt;
}

/* Render tail input phase (e.g. HelpMenu_Render @0x485d8: 0x4876c-0x48788
 *  tests pending touch and calls HelpMenu_checkTouchPoint after drawing). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
export function menuEndRender(m) {
  const { state, consumeTouchPoint, touch } = m;
  if (!state.open) return null;
  const pt = consumeTouchPoint();
  if (!pt) return null;
  return touch(pt.x, pt.y);
}
