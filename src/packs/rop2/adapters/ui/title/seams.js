// @ts-check
/* Rop2 title adapter — seams module (split from title.js; the title.js facade is the public entrypoint). */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { titleCallSeam, TITLE_NOTICE_SAVE_FAILED, TITLE_NOTICE_READ_FAILED, TITLE_NOTICE_BAG_FULL, titlePolicy, isSeamFailureResult, formatSeamFailureDetail, showTitleNotice, clearTitleNotice, isCashLoadStorageRefusal } from './shared.js';

/**
 * @typedef {any} Rop2TitleCtx
 * @typedef {any} Rop2TitleState
 * @typedef {any} Rop2TitleRuntime
 * @typedef {(key: string, value: any) => void} Rop2TitlePublish
 * @typedef {(target: string, row: number) => boolean} Rop2TitleSeamConfirm
 */

/**
 * @param {any} options
 * @returns {any}
 */
export function runNamedTitleSeam({ session, method, target, state, publish, policy, site, args = [] }) {
  if (typeof session?.[method] !== 'function') return { present: false, ok: true };
  try {
    const result = session[method](...args);
    if (isSeamFailureResult(result) && applyRoP2Patch(policy, 'ROP2-B19', site, { target, reason: result?.reason ?? 'failed' })) {
      state.seamBlocked = true;
      showTitleNotice(state, TITLE_NOTICE_SAVE_FAILED);
      publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}"${formatSeamFailureDetail(result)}`);
      return { present: true, ok: false };
    }
    return { present: true, ok: true };
  } catch (error) {
    state.seamBlocked = true;
    publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}"${formatSeamFailureDetail(null, error)}`);
    return { present: true, ok: false };
  }
}

/**
 * @param {Rop2TitleCtx} ctx
 * @param {Rop2TitleState} state
 * @param {Rop2TitlePublish} publish
 * @param {Rop2TitleSeamConfirm} seamConfirm
 * @returns {boolean}
 */
export function runTitleDeleteSeam(ctx, state, publish, seamConfirm) {
  const session = ctx.session;
  const policy = titlePolicy(ctx);
  if (typeof session?.titleActivate === 'function') {
    if (!seamConfirm('confirm:newGame:delete', 0)) return false;
    const extra = runNamedTitleSeam({
      session, method: 'titleDeleteSave', target: 'confirm:newGame:delete',
      state, publish, policy, site: 'NewGame_selectNewGame:delete-save-failure',
    });
    if (!extra.ok) return false;
    state.seamBlocked = false;
    clearTitleNotice(state);
    publish('rop2TitleError', '');
    return true;
  }
  const fallback = runNamedTitleSeam({
    session, method: 'titleDeleteSave', target: 'confirm:newGame:delete',
    state, publish, policy, site: 'NewGame_selectNewGame:delete-save-failure',
  });
  if (fallback.present) {
    if (fallback.ok) { state.seamBlocked = false; clearTitleNotice(state); publish('rop2TitleError', ''); }
    return fallback.ok;
  }
  return seamConfirm('confirm:newGame:delete', 0);
}

/**
 * @param {Rop2TitleCtx} ctx
 * @param {Rop2TitleState} state
 * @param {Rop2TitlePublish} publish
 * @param {Rop2TitleSeamConfirm} seamConfirm
 * @returns {boolean}
 */
export function runResReqAutoSaveSeam(ctx, state, publish, seamConfirm) {
  const session = ctx.session;
  const policy = titlePolicy(ctx);
  const hasRestartMethod = typeof session?.resreqSave === 'function' || typeof session?.titleRestartSave === 'function';
  let ok = true;
  if (typeof session?.titleActivate === 'function' || !hasRestartMethod) {
    ok = seamConfirm('confirm:restart:save', 0);
  }
  if (ok && typeof session?.resreqSave === 'function') {
    ok = runNamedTitleSeam({
      session, method: 'resreqSave', target: 'confirm:restart:save',
      state, publish, policy, site: 'ResReQ_KeyPressed:restart-save-failure',
    }).ok;
  }
  if (ok && typeof session?.titleRestartSave === 'function') {
    ok = runNamedTitleSeam({
      session, method: 'titleRestartSave', target: 'confirm:restart:save',
      state, publish, policy, site: 'ResReQ_KeyPressed:restart-save-failure',
    }).ok;
  }
  if (!ok && applyRoP2Patch(policy, 'ROP2-B19', 'ResReQ_KeyPressed:restart-save-failure', { target: 'confirm:restart:save' })) {
    return false;
  }
  if (ok) { state.seamBlocked = false; clearTitleNotice(state); publish('rop2TitleError', ''); }
  return true;
}

/**
 * @param {any} session
 * @param {number} item
 * @returns {any}
 */
export function executeCashPurchaseSeam(session, item) {
  try {
    const res = titleCallSeam(session, 'titlePurchaseItem', item);
    return { refused: isSeamFailureResult(res), res };
  } catch (error) {
    return { refused: true, error };
  }
}

/**
 * @param {any} opts
 * @returns {boolean}
 */
export function applyCashPurchaseRefusal(opts) {
  const { state, cashOwned, cashSelectUnowned: selectUnowned, publish, raise, policy, item, res, error } = opts;
  const reason = res?.reason ?? (error ? String((/** @type {any} */ (error))?.message ?? error) : 'save-failed');
  if (!applyRoP2Patch(policy, 'ROP2-B19', 'NetMenu_buySuc:bag-full-refusal', { item, reason })) {
    return false;
  }
  const owned = cashOwned();
  state.seamBlocked = true;
  const notice = reason === 'bag-full'
    ? TITLE_NOTICE_BAG_FULL
    : (reason === 'storage-read-failed' ? TITLE_NOTICE_READ_FAILED : TITLE_NOTICE_SAVE_FAILED);
  showTitleNotice(state, notice);
  const msg = reason === 'bag-full'
    ? 'rop2 host title: cash purchase REFUSED "bag-full" — 가방이 가득 찼습니다.'
    : `rop2 host title: cash purchase REFUSED "${reason}"`;
  publish('rop2TitleError', msg);
  state.cash.pendingSuccess = null;
  state.cash.screen = 'shop';
  state.cash.shopSel = (item === 0 || item === 1) && !owned[item] ? item : selectUnowned(owned);
  state.cash.owned = owned;
  state.cash.cashBuy = 1;
  delete state.cash.successItem;
  raise(reason === 'bag-full' ? 'cash-bag-full' : 'cash-refused');
  return true;
}

/* NetMenu_OnStateMsgOpen(1,30) load-refusal surface (P2-10): the saves
 *  adapter already published rop2SaveError and (patched) kept the live bag
 *  intact; latch the title error beside the preserved bag instead of
 *  silently proceeding on a wiped bag. The storage-read classification is
 *  what BLOCKS shop entry in the callers (the shop does not open on
 *  unreadable data); other failures keep the preexisting open behaviour. */
/**
 * @param {Rop2TitleRuntime} t
 * @param {any} result
 * @returns {void}
 */
export function surfaceCashLoadFailure(t, result) {
  if (!isSeamFailureResult(result)) { clearTitleNotice(t.state); return; }
  t.state.seamBlocked = true;
  if (isCashLoadStorageRefusal(result)) showTitleNotice(t.state, TITLE_NOTICE_READ_FAILED);
  t.publish('rop2TitleError', `rop2 host title: seam REFUSED "titleLoadItemData"${formatSeamFailureDetail(result)}`);
}

/* The ONLY way a confirm answer reaches the host — an unservable seam is
 *  published on rop2TitleError ('seam REFUSED'), never swallowed silently. */
/**
 * @param {Rop2TitleRuntime} t
 * @param {string} target
 * @param {number} row
 * @returns {boolean}
 */
export function runTitleConfirmSeam(t, target, row) {
  const session = t.ctx.session;
  if (typeof session?.titleActivate !== 'function') {
    t.state.seamBlocked = true;
    t.publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}" — session.titleActivate is missing`);
    return false;
  }
  let result;
  try {
    result = session.titleActivate(target, row);
  } catch (error) {
    t.state.seamBlocked = true;
    t.publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}" — ${String((/** @type {any} */ (error))?.message ?? error)}`);
    return false;
  }
  if (isSeamFailureResult(result) && applyRoP2Patch(titlePolicy(t.ctx), 'ROP2-B19', 'NewGame:seam-write-failure', { target, reason: result?.reason ?? 'failed' })) {
    t.state.seamBlocked = true;
    showTitleNotice(t.state, TITLE_NOTICE_SAVE_FAILED);
    t.publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}"${formatSeamFailureDetail(result)}`);
    return false;
  }
  t.state.seamBlocked = false;
  clearTitleNotice(t.state);
  t.publish('rop2TitleError', '');
  return true;
}
