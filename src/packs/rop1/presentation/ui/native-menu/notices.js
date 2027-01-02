// @ts-check
import { NATIVE_MENU } from './shared.js';

/** Valid common-notice acknowledgment kinds (see showNotice). */
export const NOTICE_KINDS = Object.freeze(['general', 'save-saving', 'save-done', 'combine-instruction']);

export function assertNoticeKind(/** @type {any} */ kind) {
  if (!NOTICE_KINDS.includes(kind)) throw new RangeError(`native-menu: bad notice kind ${String(kind)}`);
}
/**
 * Proven caller widths for a notice (bank/id/kind intent, never guessed
 * from text): save/delete family 80, combine instruction 116. Bank0/id14
 * (combine instruction, 116) and bank1/id14 (fresh-delete notice, 80)
 * collide by id alone, so the width rides the kind intent explicitly.
 */

export const NOTICE_WIDTHS = Object.freeze([80, 116]);

export function assertNoticeWidth(/** @type {any} */ width) {
  if (width !== 80 && width !== 116) {
    throw new RangeError(`native-menu: proven notice width 80/116 required, got ${String(width)}`);
  }
}

/**
 * Pure adapter planner: maps one owner intent to the exact facade call,
 * tuple clears, notice IDs and merge exits the host must execute.
 *
 * Source basis (functional review, native ARM):
 * - Every confirmed action first clears the whole tuple
 *   (`ItemPopupList_select` 0x4b784 -> `GameData_initUseData` 0x3c298).
 * - Combine arm enters merge with the RTGM14 instruction; failure shows
 *   RTGM16 and exits merge (`onMsgFailMerge` 0x4b494, `closeItemPopupList`
 *   0x4b48c); cancel shows RTGM15 and exits merge (0x4b620..634).
 * - Disassemble clears before AND after processing, including failure;
 *   failure shows RTGM17.
 * - Transfer open stores type/slot with actor -1
 *   (`ItemPopupList_setUseItem` 0x4b3bc); cancel retains [type,slot,-1].
 *
 * Returns a descriptor; the host executor performs the calls. Pure and
 * fully unit-testable without a session.
 */

function menuActionCombineConfirm(/** @type {any} */ result, /** @type {any} */ ctx) {
  const T = NATIVE_MENU.textIds;
  const first = ctx.combineFirst ?? null;
  if (first === null || first === undefined) return { op: 'none' };
  return {
    op: 'facade', facade: 'combineItems', args: [first, result.secondSlot],
    clearAfter: true, exitMerge: true, selectLast: true,
    okHeadingId: T.combineOk, failNoticeId: T.combineImpossible,
  };
}

/** @type {any} */
const MENU_ACTION_HANDLERS = {
  use: (/** @type {any} */ result) => ({ op: 'facade', facade: 'pickUseSlot', args: [result.slot], closeMenu: true }),
  'combine-arm': (/** @type {any} */ result) => ({
    op: 'facade', facade: 'armCombineSlot', args: [result.slot],
    mergeFirst: result.slot, selectSlot: 0, noticeId: NATIVE_MENU.textIds.combinePick,
  }),
  'combine-confirm': menuActionCombineConfirm,
  'combine-cancel': () => ({ op: 'notice-exit-merge', noticeId: NATIVE_MENU.textIds.combineCancel }),
  disassemble: (/** @type {any} */ result) => ({
    op: 'facade', facade: 'disassembleItem', args: [result.slot],
    clearBefore: true, clearAfter: true, selectLast: true,
    okHeadingId: NATIVE_MENU.textIds.disasmOk, failNoticeId: NATIVE_MENU.textIds.disasmImpossible, queueOutputs: true,
  }),
  'transfer-open': (/** @type {any} */ result) => ({ op: 'facade', facade: 'openTransferSlot', args: [result.slot], draftSlot: result.slot }),
  'transfer-cancel': () => {
    // CharSelMenu cancel path (0x2fbb8..d4): the APK adds no initUseData
    // and keeps the [type,slot,-1] tuple from transfer-open. Approved
    // ROP1-B166 (S12-02) restores the pre-전달 tuple instead.
    return { op: 'retain' };
  },
  'transfer-confirm': (/** @type {any} */ result) => ({ op: 'facade', facade: 'transferItemTo', useDraftSlot: true, row: result.row, closeMenu: true }),
  'transfer-disabled': () => ({ op: 'notify-transfer-empty' }),
  'open-chars-fallback': () => ({ op: 'fallback-panel', panel: 'chars' }),
  'open-keywords-fallback': () => ({ op: 'fallback-panel', panel: 'keywords' }),
  'open-saves-fallback': () => ({ op: 'fallback-panel', panel: 'saves' }),
  'tab-option-info': () => ({ op: 'option-info' }),
};

export function resolveMenuAction(/** @type {any} */ result, /** @type {any} */ ctx = {}) {
  if (!result || typeof result.effect !== 'string') return { op: 'none' };
  const handler = Object.hasOwn(MENU_ACTION_HANDLERS, result.effect) ? MENU_ACTION_HANDLERS[result.effect] : null;
  // enter-bag/open-popup/close-popup/to-overview/close-menu/select-*
  // /dismiss-notice/none: the owner already mutated; host just syncs.
  if (typeof handler !== 'function') return { op: 'sync' };
  return handler(result, ctx);
}

/**
 * Queued menu-intent ownership gate (same-session close/reopen and
 * selection races). Entries captured {session, epoch, rev} at confirm
 * time commit only while the session identity, menu epoch AND revision
 * are unchanged: a close/reopen cycle, a selection move or a cancel
 * invalidates the stale intent so it can neither mutate nor close a new
 * menu owner, while an unchanged current action commits exactly once.
 * Non-menu entries always pass. Pure.
 */

export function menuQueueEntryValid(/** @type {any} */ entry, /** @type {any} */ session, /** @type {any} */ epoch, /** @type {any} */ rev) {
  if (!entry || !entry.menuOwned) return true;
  if (entry.session !== session) return false;
  if (entry.epoch !== epoch) return false;
  return entry.rev === rev;
}
