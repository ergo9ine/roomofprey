// @ts-check
/**
 * Combine/disassemble actions and menu paint-identity stamping.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { combineItems, disassembleItem } from '../../application/player-actions.js';
import { catalogsOf, menuState, notifyLane, paintBusy, renderGameLane, sessionOf, sessionState, stateOf, syncChromeLane, syncPlacedBankLane } from './shared.js';
import { nativeMenuIsOpen } from './native-menu.js';

/**
 * @param {any} h
 * @param {number} slot
 */
export function combineStepAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const menu = menuState(h);
  if (menu.armedCombineSlot === null || menu.armedCombineSlot === slot) {
    menu.armedCombineSlot = slot;
    menu.armedUseSlot = null;
    menu.transferDraft = null;
    menu.useCursorArmed = false;
    notifyLane(h, '조합할 다른 아이템을 선택하세요.');
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
    return;
  }
  const first = menu.armedCombineSlot;
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('combine', /** @param {any} token */ (token) => {
    const result = combineItems(session, catalogs, first, slot);
    // Native keyPressed_SelectMerger @0x4b61c: same/empty-slot confirm is
    // a silent no-op — the merge stays armed, no notice.
    if (result && result.noop === true) return;
    menu.armedCombineSlot = null;
    menu.armedUseSlot = null;
    menu.transferDraft = null;
    menu.useCursorArmed = false;
    sessionState(h).lastSnap = session.snapshot();
    syncPlacedBankLane(h, sessionState(h).lastSnap);
    notifyLane(h, `${result.heading}: ${result.resultName}`);
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
    if (!paintBusy(h.c)) renderGameLane(h, token);
  });
}

/**
 * @param {any} h
 * @param {number} slot
 */
export function disassembleSlotAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('disassemble', /** @param {any} token */ (token) => {
    const result = disassembleItem(session, catalogs, slot);
    menuState(h).armedUseSlot = null;
    menuState(h).armedCombineSlot = null;
    menuState(h).transferDraft = null;
    menuState(h).useCursorArmed = false;
    sessionState(h).lastSnap = session.snapshot();
    syncPlacedBankLane(h, sessionState(h).lastSnap);
    notifyLane(h, `${result.heading}: ${result.outputs.map((o) => o.name).join(', ')}`);
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
    if (!paintBusy(h.c)) renderGameLane(h, token);
  });
}

/* ===== Menu paint identity / acquisition overlay ===== */

/**
 * Stamp the last successfully committed notebook paint identity.
 * @param {any} h
 */
export function stampMenuPaintIdentityAction(h) {
  try {
    const layer = menuState(h).nativeMenuLayer;
    if (!layer) return;
    const identity = menuState(h).menuPaintIdentity;
    layer.setAttribute('data-paint-epoch', String(identity.epoch));
    layer.setAttribute('data-paint-rev', String(identity.rev));
    layer.setAttribute('data-paint-seq', String(identity.seq));
  } catch {
    /* expected: readback stamping is best-effort */
  }
}
