// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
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

/* CharInfoMenu_drawBg @0x2ee84 portrait action (the host computes it and
 *  passes extra.charAction; the painter defaults to 22 without one): 23 iff
 *  in-game and `getSwitchChar(charId) == 2` (@0x2eec4-0x2eecc), else 22
 *  (@0x2eed4); chars 0/4 with `getSwitchShowHero(charId) == 0` overwrite 24
 *  (@0x2eee8-0x2eeec → @0x2f3fc-0x2f404, so 24 wins over 23). `showHero` is
 *  the resolved getSwitchShowHero byte for the char (bank[id==4] @0x40c14);
 *  chars outside 0/4 never take the 24 arm. The hub is always 22 except the
 *  24 arm (no _bInGame gate on that path). */
/**
 * @param {{ inGame?: boolean, charId?: number, switchChar?: number, showHero?: number }} [action]
 * @returns {number}
 */
export function rop2ProfilePortraitAction({ inGame = false, charId = 0, switchChar = 0, showHero = 0 } = {}) {
  let action = 22;
  if (inGame === true && switchChar === 2) action = 23;
  if ((charId === 0 || charId === 4) && showHero === 0) action = 24;
  return action;
}

const ROP2_MENU_SYNC_ACTION_TYPES = new Set([
  'ack-notice', 'close-popup', 'close-sub', 'cancel-combine',
  'cancel-transfer', 'kw-focus-grid', 'to-overview', 'enter-tab',
]);

/**
 * @param {any} intent
 * @returns {any}
 */
function resolveRoP2MenuActionFacade(intent) {
  switch (intent.type) {
    case 'use':
      // ItemPop_select case 0 0x5896c tails GameMenu_Close 0x49940.
      return { op: 'facade', facade: 'selectUseSlot', args: [intent.slot], closeMenu: true };
    case 'combine':
      // ItemPop_setMergedItem @0x57300 emits NO notify tail (the VM matches:
      // no popup/sound on merge) — so the menu layer carries no merge
      // notice either (the old noticeText is dropped to complete U9).
      return { op: 'facade', facade: 'combineSlots', args: [intent.held, intent.partner] };
    case 'disassemble':
      return { op: 'facade', facade: 'disassembleSlot', args: [intent.slot] };
    case 'opt-cycle':
      // In-game OptMenu L/R + cursor-row tap (OptMenu_keyLR @0x46970): the
      // host runs cycleOption + setRoP2Options + the setValue reader
      // dispatch, then repaints (same reducer as the title overlay).
      return { op: 'facade', facade: 'cycleOption', args: [intent.row, intent.direction] };
    case 'transfer-char':
      // native GameData_initUseData 0x41fd0 arms _useData for the picked
      // slot before CharSelMenu; the host replays it as selectUseSlot +
      // charMenuSelect (useData actor divert), then closes the menu.
      return { op: 'facade', facade: 'transferItem', args: [intent.slot ?? null, intent.charId ?? null], closeMenu: true };
    case 'exit-root':
      // S06-26: NetMenu state 6 CLR / state 23 OK (NetMenu_clearKey @0x6c900-0x6c918
      // / NetMenu_KeyPressed @0x6ce48-0x6ce54) calls FreeRes + MenuFrame_OnMsgOpen(1),
      // returning from in-game GameFrame to the main menu without QuitGame side-effects.
      return { op: 'facade', facade: 'netmanageHandoff' };
    case 'netmanage-handoff':
      // NetMenu_select @0x6cac4: state 6 OK with SMS count <= 2 calls
      // MenuFrame_Initialize(1) -> sets _bInGame = 0, then NetMenu_OnStateMsgOpen(1, 20)
      // mounting state 20 on the main menu without QuitGame side-effects.
      return { op: 'facade', facade: 'netmanageHandoff', targetNetState: intent.targetState ?? 20 };
    case 'keyword-view':
      return { op: 'facade', facade: 'keywordView', args: [intent.cat, intent.index] };
    default:
      return null;
  }
}

/**
 * @param {any} intent
 * @returns {any}
 */
function resolveRoP2MenuActionSync(intent) {
  switch (intent.type) {
    case 'open-char-info':
      // The profile leaf is owned by the menu renderer (no facade verb); the
      // host only needs to repaint.
      return { op: 'sync' };
    case 'open-char-dsc':
      // CharDscMenu_selectInfo @0x2e848: setSwitchProfileRead (2 → 3).
      return { op: 'sync', markProfileRead: intent.profileId };
    case 'open-keyword-dsc':
      // Detail page renders from the catalog; the read-mark (switch 2 -> 3,
      // KeywordDscMenu_selectKeyword 0x58fa4) is a host hook via this intent.
      return { op: 'sync', markKeywordRead: intent.kwId };
    case 'transfer-blocked':
      return { op: 'sync' };
    case 'save-ack':
      // The 저장완료 popup acknowledged (SysMenu select(1) = close).
      return { op: 'sync' };
    default:
      return null;
  }
}

/**
 * @param {any} intent
 * @param {RoP2MenuCtx} ctx
 * @returns {any}
 */
function resolveRoP2MenuActionSpecial(intent, ctx) {
  switch (intent.type) {
    case 'combine-arm':
      return { op: 'notify', text: ctx.pickCombineText ?? null, mergeFirst: intent.slot };
    case 'enter-transfer-char':
      return { op: 'retain' };
    case 'opt-row':
      // SysMenu_select @0x49990: row 0 closes (resume), row 1 runs the
      // two-phase 저장중 popup (the host drives advanceSave frames), row 2
      // opens the HelpMenu surface (menu-owned), row 3 asks 예/아니오
      // (menu-owned confirm, default 아니오).
      if (intent.row === 'save') return { op: 'facade', facade: 'saveProfile' };
      if (intent.row === 'help') return { op: 'facade', facade: 'help' };
      if (intent.row === 'quit') return { op: 'facade', facade: 'quit' };
      return { op: 'facade', facade: 'resume', closeMenu: true };
    case 'quit-answer':
      // QuitGame OK: 아니오 stays on the sys leaf; 예 raises the MAIN MENU
      // handoff (_isMustRead + SM_ReleaseBgSnd + LoadFrame_setLoadWhat(5)
      // @0x46354 — the host executes it as quitToMenu).
      if (intent.answer === 'yes') return { op: 'facade', facade: 'quitToMenu', loadWhat: 5 };
      return { op: 'sync' };
    default:
      return null;
  }
}

/* Host intent → facade plan (pure; mirrors RoP1 resolveMenuAction). */
/**
 * @param {any} intent
 * @param {RoP2MenuCtx} [ctx]
 * @returns {RoP2MenuActionPlan}
 */
export function resolveRoP2MenuAction(intent, ctx = {}) {
  if (!intent) return { op: 'none' };
  const special = resolveRoP2MenuActionSpecial(intent, ctx);
  if (special) return special;
  const facade = resolveRoP2MenuActionFacade(intent);
  if (facade) return facade;
  const sync = resolveRoP2MenuActionSync(intent);
  if (sync) return sync;
  if (ROP2_MENU_SYNC_ACTION_TYPES.has(intent.type)) return { op: 'sync' };
  return { op: 'none' };
}
