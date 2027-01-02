// @ts-check
/**
 * Pack-2 host menus — Menu intent execution: item effects/slots, net-manage handoff and session facades.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { initUseData } from '../../../../platform/classic/state.js';
import { installRoP2DefaultFrameRate } from '../../domain/cadence.js';
import { markKeywordReadOpen, markProfileReadOpen } from '../../application/collection.js';
import { ifChangeThenSave } from '../../domain/options.js';
import { applyRoP2Patch, getActiveRoP2PatchPolicy } from '../../domain/patches/policy.js';
import { mixCandidates, disassemblyOutputs } from '../../domain/data/catalogs.js';
import { rop2MenuText } from '../../presentation/render/menu.js';
import { ROP2_SAVE_POPUP } from '../../presentation/render/secondary.js';
import { resolveRoP2MenuAction } from '../../presentation/ui/menu.js';
import { ensureRop2KeywordImage } from './menu-art.js';
import { resyncRop2MenuOptSnapshot } from './opt-leaf.js';
import { readRop2MenuPolicy } from './shared.js';
import { rop2GetSmsCount } from './sms-profile.js';

/**
 * The item leaf's native side effects (src/ui/rop2/itemmenu.js).
 * @param {any} c
 * @param {any} intent
 * @returns {void}
 */
export function applyRoP2MenuItemEffects(c, intent) {
  const g = c.rop2.session.game;
  if (intent.initUseData && intent.type !== 'use') {
    // GameData_initUseData @ 0x41fe4-@ 0x41ff8: only an armed _useData (>= 0)
    // takes the Cursor_setItemCursor(-1,-1) @ 0x30280 arm.
    const armedUse = Array.isArray(g.useData) && g.useData[0] >= 0;
    initUseData(g);
    if (armedUse) {
      c.rop2.session.cursorItem = -1;
      // GameData_initUseData @ 0x41fd0 tails Cursor_setItemCursor(-1,-1):
      // the disarm also clears the live cursor mode byte (type 1 -> 0).
      c.rop2.setRoomCursorType?.(0);
    }
    g.useDataChar = Number.isInteger(g.heroChar) ? g.heroChar : 0;
  }
  if (intent.type === 'enter-transfer-char' && Number.isInteger(intent.itemType)) {
    g.useData = [intent.itemType, intent.slot, -1];
  }
  for (let i = 0; i < (intent.sfx | 0); i += 1) {
    try { c.state.session.host.audio.handle({ type: 'cue', cue: 'eventPopup' }); } catch { /* expected: reducer */ }
  }
}

/** processItemMerge / processItemDisAsm mode 0 (the GAME MENU path,
 * at 0x58008 / @ 0x57ec0): Item_removeItem by SLOT, Item_insertItem into the
 *  first hole, and NO QuickMenu_MergeDisasmSuc. */
/**
 * @param {any} c
 * @param {any} intent
 * @returns {void}
 */
export function writeRop2MenuBag(c, intent) {
  const s = c.rop2.session;
  s.game.itemSlots = intent.bag.filter(/** @param {any} t */ (t) => Number.isInteger(t) && t !== -1).map(/** @param {any} t */ (t) => t & 0xff);
  s.effects.push(intent.type === 'combine'
    ? { type: 'combine', mapId: s.mapId, consumed: [intent.heldType, intent.partnerType], result: intent.results?.[0] ?? -1, via: 'menu' }
    : { type: 'disassemble', mapId: s.mapId, disasmId: intent.row, consumed: intent.itemType, outputs: [...(intent.outputs ?? [])], via: 'menu' });
}

/**
 * ORIGINAL-BUG P2-S08-R5-01: NetMenu exit-root skips OptMenu_ifChangeThenSave
 * unless state-23 OK (@ 0x6ce44) ran OptMenu_saveFile.
 * @param {any} c
 * @returns {boolean} true when a pending or dirty option write was refused
 */
export function persistRop2NetManageOptionsOnExit(c) {
  const ov = c.state.menu.optLeaf;
  if (!ov) return Boolean(c.rop2?.pendingProfileSave) && c.persistRoP2Profile?.() === false;
  const saveOnState6Exit = c.patchPolicy?.isEnabled('ROP2-B11');
  if (!saveOnState6Exit || ov.smsAck) {
    ov.skipSaveOnExit = true;
    // S08-R7-01 / ROP2-B19: retry a pending refused write at this exit too.
    return Boolean(ov.smsAck || c.rop2?.pendingProfileSave) && c.persistRoP2Profile?.() === false;
  }
  c.patchPolicy.patchFired({ id: 'ROP2-B11', site: 'NetMenu_clearKey:ingame-state6-persist-options' });
  ov.skipSaveOnExit = false;
  try {
    const checked = /** @type {any} */ (ifChangeThenSave)(ov.state);
    return Boolean(checked.changed || c.rop2?.pendingProfileSave) && c.persistRoP2Profile?.() === false;
  } catch { return c.persistRoP2Profile?.() === false; }
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resetRop2NetManageHandoffPen(c) {
  const pen = c.state.session.hfPen;
  const pol = c.patchPolicy;
  if (!pen || pen.color === '#ffffff' || !pol) return;
  const patched = applyRoP2Patch(pol, 'ROP2-B21', 'NetMenu_handoff:reset-global-pen-boundary', { prevPen: pen.color });
  if (patched) pen.color = '#ffffff';
}

/**
 * @param {any} c
 * @param {any} rop2Host
 * @returns {void}
 */
export function teardownRop2NetManageHandoff(c, rop2Host) {
  rop2Host.pendingLoadWhat3 = null;
  rop2Host.pendingLoadWhat5 = false;
  c.state.session.fx.lastMap = undefined;
  c.state.session.gameStarted = false;
  c.state.menu.optLeaf = null;
  c.state.menu.active.close();
  c.state.menu.active.syncExternal?.({ inGame: false });
  if (c.state.qm.active) c.state.qm.active.open = false;
  c.rop2?.session?.pausePlayTime?.(false);
  if (c.rop2.session?.wait === 'select') {
    try { c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, false); } catch { /* expected: answered selects do not resume */ }
  }
  c.canvas.dataset.rop2State = 'title';
}

/**
 * @param {any} rop2Host
 * @param {any} failNotice
 * @returns {void}
 */
export function mountRop2NetManageHandoffTitle(rop2Host, failNotice) {
  let dismissed = false;
  rop2Host.title.mount(failNotice ? { titleNotice: failNotice } : undefined);
  for (let guard = 0; guard < 2; guard += 1) {
    const phase = rop2Host.title.status().phase;
    if (phase !== 'confirm' && phase !== 'start') break;
    dismissed = true;
    rop2Host.title.dismiss();
  }
  if (failNotice && dismissed) rop2Host.title.mount({ titleNotice: failNotice, skipPhaseAudio: true });
}

/**
 * NetMenu_select @ 0x6cac4 / NetMenu_KeyPressed @ 0x6ce54: hand off from the
 * in-game GameFrame to MenuFrame (main menu) without QuitGame side-effects.
 * @param {any} c
 * @param {any} handoffPlan
 * @returns {Promise<void>}
 */
export async function runRop2NetManageHandoff(c, handoffPlan) {
  const rop2Host = c.state.session.host;
  resetRop2NetManageHandoffPen(c);
  const handoffFontColor = c.state.session.hfPen?.color ?? null;
  const saveRefused = persistRop2NetManageOptionsOnExit(c)
    && Boolean(readRop2MenuPolicy(c).isEnabled?.('ROP2-B19'));
  teardownRop2NetManageHandoff(c, rop2Host);
  const failNotice = saveRefused && handoffPlan.targetNetState === undefined ? ROP2_SAVE_POPUP.failTexts.normal : null;
  mountRop2NetManageHandoffTitle(rop2Host, failNotice);
  if (handoffPlan.targetNetState === undefined) return;
  const hasRunSave = typeof rop2Host?.saves?.isExistKGData === 'function'
    ? rop2Host.saves.isExistKGData()
    : Boolean(rop2Host?.saves?.hasRunSave?.());
  const smsAgreeCount = typeof rop2Host?.saves?.readSmsAgreeCount === 'function'
    ? rop2Host.saves.readSmsAgreeCount()
    : rop2GetSmsCount(c);
  await c.openRoP2TitleOptions(handoffPlan.targetNetState, {
    cursor: 0,
    ...(handoffFontColor ? { fontColor: handoffFontColor } : {}),
    hasRunSave,
    smsAgreeCount,
  });
}

/**
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {void}
 */
export function applyRop2MenuSelectUseSlot(c, intent, plan) {
  const session = c.rop2.session;
  session.selectUseSlot(plan.args[0]);
  c.rop2.setRoomCursorType?.(1);
  const nav = c.state.world.nav;
  if (nav?.cursor) {
    nav.cursor = { ...nav.cursor, type: 1, itemType: session.game.useData?.[0] ?? -1, itemSlot: plan.args[0] };
  }
  if (plan.closeMenu) c.state.menu.active.close();
  void intent;
}

/**
 * U1 (ItemPop_setMergedItem @ 0x57300): the candidate table is read
 * single-sided from the HELD mix bytes.
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {void}
 */
export function applyRop2MenuCombineSlots(c, intent, plan) {
  if (Array.isArray(intent.bag)) { writeRop2MenuBag(c, intent); return; }
  const session = c.rop2.session;
  const [held, partner] = plan.args;
  const inv = session.snapshot().inventory ?? [];
  const typeHeld = inv[held];
  const typePartner = inv[partner];
  const cand = (mixCandidates(c.rop2.content, typeHeld) ?? []).find((option) => option.partner === typePartner);
  const recipe = cand ? c.rop2.content.recipeById.get(cand.recipeId) : null;
  if (!recipe) {
    c.state.menu.active.showNotice(rop2MenuText(c.rop2.content, 7)); // 조합에 실패하였습니다 — ItemMenu state 3 @ 0x58828
    return;
  }
  session.combineSlots(held, partner, { ...recipe, heldMix: c.rop2.content.itemById.get(typeHeld)?.mix ?? null });
  c.state.menu.active.showNotice(rop2MenuText(c.rop2.content, 6)); // 아이템이 조합되었습니다
  c.state.menu.active.syncExternal({});
}

/**
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {void}
 */
export function applyRop2MenuDisassembleSlot(c, intent, plan) {
  if (Array.isArray(intent.bag)) { writeRop2MenuBag(c, intent); return; }
  const session = c.rop2.session;
  const [slot] = plan.args;
  const type = (session.snapshot().inventory ?? [])[slot];
  const dis = disassemblyOutputs(c.rop2.content, type);
  if (!dis?.row) {
    c.state.menu.active.showNotice(rop2MenuText(c.rop2.content, 13)); // 분해가 불가능합니다
    return;
  }
  session.disassembleSlot(slot, dis.row);
  c.state.menu.active.showNotice(rop2MenuText(c.rop2.content, 5)); // 아이템이 분해되었습니다
}

/**
 * @param {any} c
 * @param {any} plan
 * @returns {void}
 */
export function applyRop2MenuCharMenuSelect(c, plan) {
  c.rop2.session.charMenuSelect(plan.args[0]);
  // ItemPop_setUseItemMode @ 0x588ac returns directly to GameFrame.
  installRoP2DefaultFrameRate();
  try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
}

/**
 * @param {any} c
 * @param {any} plan
 * @returns {void}
 */
export function applyRop2MenuTransferItem(c, plan) {
  const [slot, charId] = plan.args;
  if (Number.isInteger(slot) && Number.isInteger(charId)) {
    const session = c.rop2.session;
    session.selectUseSlot(slot); // GameData_initUseData 0x41fd0 arm
    c.rop2.setRoomCursorType?.(1);
    const nav = c.state.world.nav;
    if (nav?.cursor) {
      nav.cursor = { ...nav.cursor, type: 1, itemType: session.game.useData?.[0] ?? -1, itemSlot: slot };
    }
    session.charMenuSelect(charId); // CharSelMenu OK 0x2ffdc -> ItemPop_setUseItemMode
    installRoP2DefaultFrameRate();
    try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
  }
  if (plan.closeMenu) c.state.menu.active.close();
}

/**
 * @param {any} c
 * @param {any} plan
 * @returns {void}
 */
export function applyRop2MenuKeywordView(c, plan) {
  const [cat, index] = plan.args;
  const rows = (c.rop2.content?.keywords ?? []).filter(/** @param {any} k */ (k) => k.category === cat);
  const kw = rows[index];
  c.state.menu.active.showNotice(kw ? `${kw.subject}` : rop2MenuText(c.rop2.content, 32));
}

/**
 * QuitGame 예 -> _isMustRead=1 + SM_ReleaseBgSnd + LoadFrame_setLoadWhat(5)
 * at 0x46354 -> MAIN MENU (census lw5 -> NF 3).
 * @param {any} c
 * @returns {void}
 */
export function applyRop2MenuQuitToMenu(c) {
  const rop2Host = c.state.session.host;
  rop2Host.saves.markMustRead(); // QuitGame re-arms _isMustRead (no save here)
  c.rop2?.session?.pausePlayTime?.(false);
  // A select opened via the back zone keeps its countdown PAUSED; quitting
  // tears the run down, so resume it first.
  if (c.rop2.session.wait === 'select') {
    try { c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, false); } catch { /* expected: answered selects do not resume */ }
  }
  try { rop2Host.audio.handle({ type: 'title', phase: 'exit' }); } catch { /* expected: reducer */ }
  c.canvas.dataset.rop2MenuLoadWhat = '5'; // LoadFrame_setLoadWhat(5) @ 0x46354
  rop2Host.pendingLoadWhat3 = null;
  rop2Host.pendingLoadWhat5 = true;
  c.state.session.fx.lastMap = undefined;
  c.state.session.gameStarted = false;
  // S07-01: LoadFrame lw5 / MenuFrame_OnMsgOpen install no rate.
  c.canvas.dataset.rop2State = 'title';
  c.state.menu.active.close();
}

/**
 * @param {any} c
 * @returns {void}
 */
export function applyRop2MenuResume(c) {
  c.state.menu.active.close();
  if (c.rop2.menuLoading) {
    c.rop2.menuLoading = null;
    c.rop2FlushDeferredInputs?.();
  }
  // A select opened via the back zone keeps its countdown PAUSED; closing the
  // menu resumes it (0x3dc54).
  if (c.rop2.session.wait === 'select') {
    try { c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, false); } catch { /* expected: answered selects do not resume */ }
  }
}

/**
 * SysMenu row 1 runs the two-phase 저장중 popup across scheduled game frames.
 * @param {any} c
 * @returns {void}
 */
export function applyRop2MenuSaveProfile(c) {
  c.state.menu.saveRunner = () => { c.rop2MenuSaveCommitFrame(); };
}

/**
 * The item/session facade verbs (switchCases <= 15).
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {void}
 */
export function applyRop2MenuItemFacade(c, intent, plan) {
  switch (plan.facade) {
    case 'selectUseSlot': applyRop2MenuSelectUseSlot(c, intent, plan); break;
    case 'combineSlots': applyRop2MenuCombineSlots(c, intent, plan); break;
    case 'disassembleSlot': applyRop2MenuDisassembleSlot(c, intent, plan); break;
    case 'cycleOption': c.cycleRoP2MenuOption(plan.args[0], plan.args[1]); break;
    case 'charMenuSelect': applyRop2MenuCharMenuSelect(c, plan); break;
    case 'transferItem': applyRop2MenuTransferItem(c, plan); break;
    case 'keywordView': applyRop2MenuKeywordView(c, plan); break;
    default: break;
  }
}

/**
 * The session/owner facade verbs (switchCases <= 15).
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {Promise<void>}
 */
export async function applyRop2MenuSessionFacade(c, intent, plan) {
  switch (plan.facade) {
    case 'saveProfile': applyRop2MenuSaveProfile(c); break;
    case 'help': break; // the HelpMenu surface is owned by the menu state machine
    case 'quit': break; // the QuitGame 예/아니오 confirm is owned by the menu state machine
    case 'quitToMenu': applyRop2MenuQuitToMenu(c); break;
    case 'netmanageHandoff': await runRop2NetManageHandoff(c, plan); break;
    case 'resume': applyRop2MenuResume(c); break;
    default: break;
  }
  void intent;
}

/**
 * @param {any} c
 * @param {any} intent
 * @returns {Promise<void>}
 */
export async function executeRoP2MenuIntent(c, intent) {
  if (!intent) return;
  if (intent.type === 'netmanage-options') {
    // ROP2-B03: patched keeps the original dirty snapshot so closing
    // Options persists the edit; strict-original re-synchs the snapshot
    // from the live values (OptMenu_synch @ 0x45a38), dropping the save.
    const patched = applyRoP2Patch(
      c.patchPolicy ?? getActiveRoP2PatchPolicy(),
      'ROP2-B03',
      'host.menus.keepOptionsSnapshot',
    );
    if (!patched) resyncRop2MenuOptSnapshot(c);
    return;
  }
  applyRoP2MenuItemEffects(c, intent);
  const plan = resolveRoP2MenuAction(intent, { charProfileText: null });
  // QuitGame 예 is the one facade the host applies synchronously: the caller's
  // scheduler installs the loadWhat-5 owner before returning to the key owner.
  if (plan.op === 'facade' && plan.facade === 'quitToMenu') {
    applyRop2MenuQuitToMenu(c);
    return;
  }
  // KeywordDscMenu_selectKeyword @ 0x58ebc marks an unread entry on open AND
  // on every entry step.
  if (Number.isInteger(plan.markKeywordRead)) {
    try { markKeywordReadOpen(c.rop2.session.game, plan.markKeywordRead); } catch { /* expected: bank not sized */ }
  }
  if (Number.isInteger(plan.markProfileRead)) {
    try { markProfileReadOpen(c.rop2.session.game, plan.markProfileRead); } catch { /* expected: bank not sized */ }
  }
  if (intent.type === 'kw-img' && Number.isInteger(intent.img)) await ensureRop2KeywordImage(c, intent.img);
  if (plan.op !== 'facade') return;
  await runRop2MenuFacade(c, intent, plan);
}

/**
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {Promise<void>}
 */
export async function runRop2MenuFacade(c, intent, plan) {
  try {
    await applyRop2MenuItemFacade(c, intent, plan);
    await applyRop2MenuSessionFacade(c, intent, plan);
    c.canvas.dataset.rop2MenuError = '';
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2MenuError = String(error?.message ?? error);
    c.rop2Status?.(`검은방 2 — 메뉴 동작 실패: ${String(error?.message ?? error)}`);
  }
}
