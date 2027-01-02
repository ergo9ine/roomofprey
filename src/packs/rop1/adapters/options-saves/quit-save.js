// @ts-check
/**
 * Quit-tab deferred save owner.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  canSaveAt,
  QUICK_SLOT,
  saveGame,
} from '../../application/saves.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1WallNow,
} from '../state.js';
import {
  logStorageError,
} from '../storage-diagnostics.js';
import {
  SAVE_COMMIT_TIMEOUT_MS,
  SAVE_COMMIT_INTERVAL_MS,
  hostState,
  nativeMenuOf,
  notifyVia,
  showFrameErrorVia,
  callLane,
  menuTextVia,
  SAVE_TEXT_DONE_ID,
  QUICKSAVE_WIDTH,
  PLAYTIME_SAVE_CAP_MS,
  storageOf,
  SAVE_TEXT_SAVING_ID,
  sessionSignalOf,
} from './shared.js';
import {
  mapTitleText,
} from './profile-text.js';
import {
  timerRemainingMs,
  pauseTimer,
} from './timers.js';

// ===== Quit-tab and quick-save owners (app.js L5844-6350) =====

/**
 * Deferred-save generation: repeat clicks and owner replacement invalidate.
 * Resolves after `ms`, or promptly when `signal` aborts (timer cleared and
 * the abort listener removed, so no timer outlives its wait).
 * @param {number} ms
 * @param {any} [signal]
 */
export const sleepMs = (ms, signal = null) => /** @type {Promise<void>} */ (new Promise((done) => {
  if (signal?.aborted) {
    done(undefined);
    return;
  }
  /**
   * @returns {void}
   */
  function detach() {
    try {
      signal?.removeEventListener?.('abort', onAbort);
    } catch {
      /* expected: stub signals may reject listener removal */
    }
  }
  /**
   * @returns {void}
   */
  function onAbort() {
    clearTimeout(timer);
    detach();
    done(undefined);
  }
  const timer = setTimeout(() => {
    detach();
    done(undefined);
  }, ms);
  try {
    signal?.addEventListener?.('abort', onAbort, { once: true });
  } catch {
    /* expected: stub signals may reject listener registration */
  }
}));

/**
 * @param {any} options
 * @param {number} epoch
 * @param {number} rev
 * @param {number} startSeq
 * @returns {boolean}
 */
function hasSavingCommit(options, epoch, rev, startSeq) {
  const state = options.state?.menu ? options.state : hostState(options.host);
  const id = state?.menu?.menuPaintIdentity;
  return Boolean(
    id && id.epoch === epoch && id.rev === rev && id.seq > startSeq
      && nativeMenuOf(options.host)?.snapshot?.().noticeKind === 'save-saving',
  );
}

/**
 * Wait (bounded) for the ACTUAL composed saving-frame commit.
 * @param {() => boolean} isValid
 * @param {number} epoch
 * @param {number} rev
 * @param {number} startSeq
 * @param {{ timeoutMs?: number, intervalMs?: number, host?: any, state?: any, signal?: any }} [options]
 * @returns {Promise<boolean>}
 */
async function ensureSavingCommit(isValid, epoch, rev, startSeq, options = {}) {
  const timeoutMs = options.timeoutMs ?? SAVE_COMMIT_TIMEOUT_MS;
  const intervalMs = options.intervalMs ?? SAVE_COMMIT_INTERVAL_MS;
  const signal = options.signal ?? sessionSignalOf(options.host);
  const commitWallNow = () => rop1WallNow(options.host);
  const waitStep = typeof options.host?.api?.sleepMs === 'function' ? options.host.api.sleepMs
    : typeof options.host?.sleepMs === 'function' ? options.host.sleepMs : sleepMs;
  const deadline = commitWallNow() + timeoutMs;
  for (;;) {
    if (signal?.aborted || !isValid()) return false;
    if (hasSavingCommit(options, epoch, rev, startSeq)) return true;
    if (commitWallNow() >= deadline) return false;
    await waitStep(intervalMs, signal);
  }
}

/**
 * QuitMenu_Render owns ProcessSave: never write from a key or timer callback.
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
export function processNativeQuitSaveRender(c, token) {
  const state = c.state;
  const owner = state.quicksave.pendingNativeQuitSave;
  if (!owner) return true;
  if (token !== state.session.request || !c?.gate?.isCurrent?.(token)) return false;
  if (token !== owner.token || !owner.isCurrent()) {
    state.quicksave.pendingNativeQuitSave = null;
    return true;
  }
  if (owner.phase === 3) {
    owner.phase = 2;
    return true; // first Render presents SAVING only
  }
  if (owner.phase !== 2) return true;
  const painted = state.menu.menuPaintIdentity;
  if (painted.epoch !== owner.epoch || painted.rev !== owner.rev || painted.seq <= owner.startSeq) return true;
  // Consume before I/O, including a failed write; no reentrant or later retry.
  owner.phase = 1;
  owner.commit();
  return true;
}

/**
 * Build the deferred Quit-tab save receipt.
 * @param {any} c
 * @param {any} session
 * @param {number} token
 * @param {any} quitOwner
 * @param {number} gen
 * @param {any} slot
 * @returns {any}
 */
function createQuitSaveContext(c, session, token, quitOwner, gen, slot) {
  const state = c.state;
  const saveMenu = nativeMenuOf(c)?.snapshot?.() ?? {};
  const nativePack1 = session?.gamePack?.id === 1;
  const ctx = (/** @type {any} */ ({
    session,
    token,
    quitOwner,
    gen,
    slot,
    epoch: saveMenu.epoch,
    rev: saveMenu.rev,
    seq: state.menu.menuPaintIdentity.seq,
    nativePack1,
    saveTimer: nativePack1 ? state.timers.timerRun : null,
    mapId: session.snapshot().mapId,
    owner: null,
    savingValid: null,
    retireNative: null,
    commit: null,
  }));
  ctx.savingValid = () => quitSavingValid(c, ctx);
  ctx.retireNative = () => {
    if (ctx.owner && state.quicksave.pendingNativeQuitSave === ctx.owner) {
      state.quicksave.pendingNativeQuitSave = null;
    }
  };
  ctx.commit = () => commitQuitSave(c, ctx);
  return ctx;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {boolean}
 */
function quitSavingValid(c, ctx) {
  const state = c.state;
  if (!c?.gate?.isCurrent?.(ctx.token)) return false;
  if (state.session.session !== ctx.session || state.session.halt) return false;
  if (!nativeMenuOf(c)?.isOpen?.()) return false;
  if (state.secondary.secondary === null) return false;
  if (state.secondary.secondary.kind !== 'quit') return false;
  if (state.secondary.secondary.owner !== ctx.quitOwner) return false;
  if (ctx.gen !== state.quicksave.quitSaveGen) return false;
  if (ctx.nativePack1) {
    if (state.quicksave.pendingNativeQuitSave !== ctx.owner) return false;
    if (state.screen.screen !== 'game' || state.session.paused || state.minigame.mg) return false;
    if (state.timers.timerRun !== ctx.saveTimer) return false;
    if (ctx.session.snapshot().mapId !== ctx.mapId) return false;
  }
  const live = nativeMenuOf(c)?.snapshot?.() ?? {};
  return live.epoch === ctx.epoch && live.rev === ctx.rev;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} error
 * @returns {void}
 */
function failQuitSave(c, ctx, error) {
  const state = c.state;
  if (!quitSavingValid(c, ctx)) return;
  ctx.retireNative();
  try {
    nativeMenuOf(c)?.ackNotice?.();
  } catch {
    /* expected: the quit owner survives regardless */
  }
  logStorageError(c, error);
  // Approved ROP1-B08: the APK shows "저장완료" regardless of save write outcome; the port reports failure and displays completion only after success.
  // S15-04: this Quit-tab caller now reports the same failed write visibly, like failQuickSave, instead of leaving it in the clipped #status line.
  if (ctx.nativePack1 && !rop1PatchEnabled(c, 'ROP1-B08')) {
    // strict-original: APK shows 저장완료 and never inspects the write result.
    finishQuitSave(c, ctx);
    return;
  }
  if (ctx.nativePack1) rop1FirePatch(c, 'ROP1-B08', 'QuitMenu_ProcessSave:write-failure');
  // S24-04 (pack 1 only): the panel shows a fixed Korean sentence; the raw exception
  // goes to the console only (the native popup is closed with OK).
  notifyVia(c, ctx.nativePack1 ? '저장을 실패했습니다.' : `저장 실패: ${error.message}`);
  // S15-04 is the Pack-1 Approved ROP1-B08 path; packs 2-6 keep the previous status-line-only failure.
  if (ctx.nativePack1) showFrameErrorVia(c, '저장을 실패했습니다.', { retryAction: 'resave-quit', showContinue: true });
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function finishQuitSave(c, ctx) {
  const state = c.state;
  ctx.retireNative();
  // Approved ROP1-B381 (S08-02): the APK shows RTGM30 '저장완료' verbatim; the port serves '저장 완료' via getUiText and here in the fallback.
  nativeMenuOf(c)?.showNotice?.(menuTextVia(c, SAVE_TEXT_DONE_ID, '저장 완료'), 'leaf', 'save-done', QUICKSAVE_WIDTH);
  // S15-V01 (round 28): the APK shows only the RTGM30 '저장완료' popup (QuitMenu_ProcessSave 0x5b8d4 -> setPopupMsg(0, 0x1e, 0x50) at 0x5b910..0x5b91c); pack 1 announces exactly that text in #status, no slot key. Packs 2-6 keep the slot suffix.
  if (ctx.nativePack1) notifyVia(c, menuTextVia(c, SAVE_TEXT_DONE_ID, '저장 완료'), 'notebook');
  else notifyVia(c, `${menuTextVia(c, SAVE_TEXT_DONE_ID, '저장 완료')} (${ctx.slot})`);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  callLane(c, 'requestMenuPaint', state.session.request);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function commitQuitSave(c, ctx) {
  const state = c.state;
  if (!quitSavingValid(c, ctx)) return;
  try {
    // GameData_SaveGame caps live RAM before serializing, even if I/O fails.
    // At 0x3bfb4 UM_FileWrite runs and at 0x3bfc4 _isMustRead=1 is set unconditionally.
    if (ctx.nativePack1) state.timers.playtimeMs = Math.min(state.timers.playtimeMs, PLAYTIME_SAVE_CAP_MS);
    try {
      saveGame(storageOf(c), ctx.slot, ctx.session, (/** @type {any} */ ({
        fingerprint: state.assets.fingerprint,
        timerRemainingMs: timerRemainingMs(c),
        playtimeMs: state.timers.playtimeMs,
        mapTitle: (/** @type {any} */ (mapTitleText(c, ctx.session.snapshot().mapId))),
      })));
    } finally {
      invalidateTitlePreview(c);
    }
  } catch (error) {
    failQuitSave(c, ctx, error);
    return;
  }
  if (!quitSavingValid(c, ctx)) return;
  finishQuitSave(c, ctx);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function invalidateTitlePreview(c) {
  const title = hostState(c)?.title;
  if (!title) return;
  if (typeof title.titlePreviewCacheDirty !== 'undefined') title.titlePreviewCacheDirty = true;
  if (typeof title.titlePreviewCache !== 'undefined') title.titlePreviewCache = null;
}

/**
 * True when the live gas limit is expired (B73 save refusal).
 * @param {any} c
 * @returns {boolean}
 */
export function gasTimerExpired(c) {
  const run = hostState(c).timers.timerRun;
  if (!(hostState(c).session.session?.gamePack?.id === 1)) return false;
  if (!(run.minutes > 0)) return false;
  return timerRemainingMs(c, true) <= 0;
}

/**
 * Refuse a Quit-tab save while the gas timer is expired.
 * @param {any} c
 * @param {string} site
 * @returns {boolean}
 */
function refuseExpiredQuitSave(c, site) {
  if (!gasTimerExpired(c)) return false;
  // Approved ROP1-B73 (S18-V02): APK saved negative remaining gas in QuitMenu after expiry, permanently disabling the timer on Continue; port refuses saving when the gas timer is expired.
  // S15-01: the refusal is reported in the game frame (dismiss-only, no retry or re-save) instead of the clipped #status line alone.
  if (!rop1PatchEnabled(c, 'ROP1-B73')) {
    // strict-original: the APK persists the signed expired remainder; the
    // browser checkpoint schema rejects negative ms, so the existing clamped
    // zero checkpoint is retained (hardware/format guard).
    return false;
  }
  rop1FirePatch(c, 'ROP1-B73', site);
  const message = '지금은 저장할 수 없습니다: 제한 시간이 만료되었습니다.';
  notifyVia(c, message);
  showFrameErrorVia(c, message, { retryAction: 'dismiss', showContinue: true });
  return true;
}

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
export async function quitMenuSave(c) {
  const state = c.state;
  const secondary = state.secondary.secondary;
  if (!secondary || secondary.kind !== 'quit' || !state.session.session || state.session.halt) return;
  const slot = QUICK_SLOT;
  const eligibility = canSaveAt(state.session.session.snapshot());
  if (!eligibility.ok) {
    notifyVia(c, `지금은 저장할 수 없습니다: ${eligibility.reason}`);
    return;
  }
  if (refuseExpiredQuitSave(c, 'QuitMenu_ProcessSave:expired-gas')) return;
  if (nativeMenuOf(c)?.snapshot?.().noticeKind === 'save-saving') return;
  const saveSession = state.session.session;
  const saveToken = state.session.request;
  const saveQuitOwner = secondary.owner;
  state.quicksave.quitSaveGen += 1;
  const saveGen = state.quicksave.quitSaveGen;
  pauseTimer(c);
  // Approved ROP1-B381 (S08-02): the APK shows RTGM29 '저장중' verbatim; the port serves '저장 중' via getUiText and here in the fallback.
  nativeMenuOf(c)?.showNotice?.(menuTextVia(c, SAVE_TEXT_SAVING_ID, '저장 중'), 'leaf', 'save-saving', QUICKSAVE_WIDTH);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  callLane(c, 'requestMenuPaint', state.session.request);
  const ctx = createQuitSaveContext(c, saveSession, saveToken, saveQuitOwner, saveGen, slot);
  if (ctx.nativePack1) {
    ctx.owner = {
      token: saveToken, epoch: ctx.epoch, rev: ctx.rev, startSeq: ctx.seq,
      phase: 3, isCurrent: ctx.savingValid, commit: ctx.commit,
    };
    state.quicksave.pendingNativeQuitSave = ctx.owner;
    return; // QuitMenu_ProcessSave 0x5b8d4 advances only when Render runs.
  }
  if (!(await waitForQuitSaveCommit(c, ctx))) {
    if (!quitSavingValid(c, ctx)) return;
    ctx.retireNative();
    try {
      nativeMenuOf(c)?.ackNotice?.();
    } catch {
      /* expected: the quit owner survives regardless */
    }
    notifyVia(c, '지금은 저장할 수 없습니다: 저장 화면을 표시하지 못했습니다.');
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
    return;
  }
  ctx.commit();
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
async function waitForQuitSaveCommit(c, ctx) {
  const options = { timeoutMs: SAVE_COMMIT_TIMEOUT_MS, intervalMs: SAVE_COMMIT_INTERVAL_MS, host: c, state: c.state };
  return ensureSavingCommit(ctx.savingValid, ctx.epoch, ctx.rev, ctx.seq, options);
}
