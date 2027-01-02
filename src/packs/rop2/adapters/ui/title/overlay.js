// @ts-check
/* Rop2 title adapter — overlay module (split from title.js; the title.js facade is the public entrypoint). */
import { titleHelpPageAt } from '../../../presentation/render/title.js';
import { DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../../../platform/primitives/frame-clock.js';
import { secondaryCancelZoneAt, secondarySubtitleAt, helpTabAt, helpTabOutcome } from '../../../presentation/ui/secondary.js';
import { clearTitleNotice, resetConfirmState, transitionBackToStartPhase, selMirror, computeInputDrawToken } from './shared.js';
import { clearStagedFrameState, clearPendingTouchPoint, invalidateDraw, liveLcdPolicyOpt, raiseTitleEvent } from './runtime.js';
import { backToTitleMenu, getHelpMaxPage } from './transitions.js';

/**
 * @typedef {any} Rop2TitleRuntime
 */

/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function consumeTitlePendingTouch(t) {
  if (!t.pendingTouch) return null;
  const { x: lx, y: ly } = t.pendingTouch;
  t.pendingTouch = null;
  if (t.state.phase !== 'help') return null;
  if (secondaryCancelZoneAt(lx, ly) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  const pg = titleHelpPageAt(lx, ly, liveLcdPolicyOpt(t));
  if (pg !== -1) {
    const max = getHelpMaxPage(t);
    const cur = t.state.help.page;
    t.state.help.page = pg === 'up' ? (cur <= 0 ? max : cur - 1) : (cur >= max ? 0 : cur + 1);
    raiseTitleEvent(t, `help-page:${t.state.help.page}`);
    return 'help-page';
  }
  if (secondarySubtitleAt(lx, ly)) { dismissTitleOverlay(t); return 'dismiss'; }
  const tab = helpTabAt(lx, ly);
  const verdict = helpTabOutcome(tab, t.state.help.section);
  if (verdict.action === 'switch') {
    t.state.help.section = verdict.tab;
    t.state.help.page = 0;
    raiseTitleEvent(t, `help-section:${verdict.tab}`);
    return 'help-section';
  }
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {boolean}
 */
export function dismissTitleOverlayInner(t) {
  if (!t.state.mounted) return false;
  // The delete notice eats CLR: NewGame_KeyPressed @0x754a8 acts on -5/'5'
  // only while _isFileDelete stands.
  if (t.state.phase === 'confirm' && t.state.deleteNotice) return false;
  if (t.state.phase === 'confirm') {
    clearPendingTouchPoint(t);
    resetConfirmState(t.state);
    transitionBackToStartPhase(t.state, t.ctx, t.publish);
    raiseTitleEvent(t, 'dismiss-confirm');
    return true;
  }
  if (t.state.phase === 'resreq') {
    // State 0 CLR -> StartMenu_OnMsgOpen(0) (@0x753a0); t.state 1 ignores it.
    if (t.state.resreq.resState !== 0) return false;
    clearPendingTouchPoint(t);
    transitionBackToStartPhase(t.state, t.ctx, t.publish);
    raiseTitleEvent(t, 'dismiss-resreq');
    return true;
  }
  if (t.state.phase === 'start') {
    // StartMenu_KeyPressed CLR -> MenuFrame_OnMsgOpen(0): cursor kept AND
    // the motion walk re-runs (same as every other sub-surface close).
    backToTitleMenu(t);
    raiseTitleEvent(t, 'dismiss-start');
    return true;
  }
  if (t.state.phase === 'net' && t.state.net.netState === 2) return false; // t.state 2 swallows CLR (key arm @0x6cd78 ignores every code)
  if (t.state.phase === 'cash' && (t.state.cash.screen === 'pending' || t.state.cash.screen === 'success' || t.state.cash.pendingSuccess?.touchOrigin)) return false; // states 2/37/38 ignore CLR
  if (t.state.phase === 'cash' && t.state.cash.screen !== 'shop') {
    // States 31-35 CLR -> ChangeNetState(30) (@0x6d14c), staying in the NetMenu.
    t.state.cash.screen = 'shop';
    raiseTitleEvent(t, 'dismiss-cash-confirm');
    return true;
  }
  if (t.state.phase === 'help' || t.state.phase === 'net' || t.state.phase === 'cash' || t.state.phase === 'quit') {
    // Native CLR on every title sub-surface -> MenuFrame_OnMsgOpen(0):
    // help (_bInGame==0 arm @0x464e4), net states 0/1 (ChangeMainMenuFrame
    // @0x6c694), quit (@0x63d08). Cash t.state 30 CLR closes to the menu;
    // states 31-35 were handled just above and return to t.state 30.
    if (t.state.phase === 'net') {
      t.frames.tickMs = ROP2_HOST_TICK_MS;
      t.networkCadence(false);
    }
    const from = t.state.phase;
    backToTitleMenu(t);
    raiseTitleEvent(t, `dismiss-${from}`);
    return true;
  }
  if (t.state.phase === 'menu') { return false; } // MenuFrame_KeyPressed @0x63980 swallows CLR (only -1/-2/-5/'2'/'5'/'8' act)
  if (t.state.phase === 'title') { return false; } // title keys (CLR included) advance via handleKey — nothing to dismiss
  return false;
}

/* ROP2-B19 notice lifetime: the line survives inert input, but any input
 *  that visibly navigates/retries (draw token moves) dismisses it — the
 *  tap/key itself is never swallowed, so it cannot activate the row under
 *  a dismiss tap beyond the native two-tap rule. A refusal raised BY that
 *  input replaced the notice value, which this leaves in place. */
/**
 * @param {Rop2TitleRuntime} t
 * @param {any} beforeNotice
 * @param {string} beforeToken
 * @returns {void}
 */
export function settleTitleNoticeAfterInput(t, beforeNotice, beforeToken) {
  if (!beforeNotice || t.state.titleNotice !== beforeNotice) return;
  if (computeInputDrawToken(t.state) !== beforeToken) clearTitleNotice(t.state);
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {boolean}
 */
export function dismissTitleOverlay(t) {
  const before = computeInputDrawToken(t.state);
  const beforeNotice = t.state.titleNotice;
  const verdict = dismissTitleOverlayInner(t);
  settleTitleNoticeAfterInput(t, beforeNotice, before);
  if (computeInputDrawToken(t.state) !== before) {
    clearStagedFrameState(t);
    invalidateDraw(t);
    if (t.state.mounted) t.publish('rop2TitleSel', selMirror(t.state));
  }
  return verdict;
}
