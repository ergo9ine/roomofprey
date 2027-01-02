// @ts-check
/* Rop2 title adapter — shared module (split from title.js; the title.js facade is the public entrypoint). */
import { ROP2_CONFIRM_POPUP, ROP2_SUBTITLE, ROP2_TITLE_LCD } from '../../../presentation/render/title.js';
import { callSeam, bankText } from '../../../../../platform/shell/surface-contract.js';
import { ROP2_SAVE_POPUP } from '../../../presentation/render/secondary.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';

/**
 * @typedef {any} Rop2TitleCtx
 * @typedef {any} Rop2TitleState
 * @typedef {{ color: string }} Rop2HfPen
 * @typedef {{ cell: number }} Rop2SubTitlePhase
 * @typedef {(key: string, value: any) => void} Rop2TitlePublish
 */

/**
 * Text-bank lookup accepting the numeric entry ids used by the native
 * catalogs; the shared helper's typed signature takes string ids, while
 * the runtime entries are keyed by id either way.
 * @param {any} content
 * @param {string} bankName
 * @param {any} id
 * @returns {string | null}
 */
export function titleBankText(content, bankName, id) {
  return bankText(content, bankName, /** @type {any} */ (id));
}

/**
 * Guarded session-seam invocation forwarded to the shared helper; the
 * shared helper's typed rest signature is narrowed in its declaration,
 * so it is widened here -- the runtime forwarding is unchanged.
 * @param {any} session
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
export function titleCallSeam(session, name, ...args) {
  return (/** @type {(session: any, name: string, ...args: any[]) => any} */ (callSeam))(session, name, ...args);
}

export const CONFIRM_SUBTITLE = Object.freeze({
  newGame: ROP2_SUBTITLE.labels.indexOf('new-game'),
  continue: ROP2_SUBTITLE.labels.indexOf('continue'),
  restart: ROP2_SUBTITLE.labels.indexOf('new-game'), // the native NewGame frame serves restart
});

export const TITLE_MOT_KEYS = Object.freeze(['intro', 'idle', 'exit', 'backdrop']);

/* The title-side GameMenu frames: each Render opens with GameMenu_drawBack
 *  @0x47fd4 (StartMenu @0x73f68, NewGame @0x75650, HelpMenu @0x485d8, NetMenu
 *  @0x6b9e0, the state-35 cash arm @0x6bd84, QuitApp @0x636c0). */
export const SUB_MENU_PHASES = Object.freeze(new Set(['start', 'confirm', 'resreq', 'help', 'net', 'cash', 'quit']));

export const EMPTY_LCD_OPT = Object.freeze({});
// ROP2-B19: patched storage refusals paint this one-line notice on canvas
// (the DOM status line is clipped and dataset keys are audit-only). It is
// non-blocking: navigation/retry clears it, a fresh refusal re-sets it.

export const TITLE_NOTICE_SAVE_FAILED = ROP2_SAVE_POPUP.failTexts.normal; // '저장 실패'

export const TITLE_NOTICE_READ_FAILED = '불러오기 실패';

export const TITLE_NOTICE_BAG_FULL = '가방이 가득 찼습니다';

export const TITLE_NOTICE_FRAME_H = 19; // rop2PopupMsgFrame 1-line height (11+4+4)

export const TITLE_NOTICE_CASH_GAP = 3; // clear px above cash-shop dsc box

/**
 * @param {any} ctx
 * @returns {any}
 */
export function titlePolicy(ctx) {
  return resolveRoP2PatchPolicy(ctx?.policy);
}

/**
 * @param {any} result
 * @returns {boolean}
 */
export function isSeamFailureResult(result) {
  return result === false || (Boolean(result) && typeof result === 'object' && result.ok === false);
}

/**
 * @param {any} result
 * @param {any} [error]
 * @returns {string}
 */
export function formatSeamFailureDetail(result, error) {
  if (error !== undefined) return ` — ${String((/** @type {any} */ (error))?.message ?? error)}`;
  if (result && typeof result === 'object' && (result.message || result.reason)) {
    return ` (${result.message ?? result.reason})`;
  }
  return '';
}

/**
 * @param {Rop2TitleState} state
 * @param {any} text
 * @returns {void}
 */
export function showTitleNotice(state, text) { state.titleNotice = text; }

/**
 * @param {Rop2TitleState} state
 * @returns {void}
 */
export function clearTitleNotice(state) { state.titleNotice = null; }

/**
 * @param {Rop2HfPen} hfPen
 * @param {any} policy
 * @returns {string}
 */
export function resolveTitleResReqInitPen(hfPen, policy) {
  if (applyRoP2Patch(policy, 'ROP2-B21', 'ResReQ_OnMsgOpen:init-font-pen', { prevPen: hfPen.color })) {
    hfPen.color = '#ffffff';
    return '#ffffff';
  }
  return hfPen.color;
}

/**
 * @param {Rop2TitleState} state
 * @param {Rop2HfPen} hfPen
 * @param {any} policy
 * @returns {string}
 */
export function resolveTitleResReqDonePen(state, hfPen, policy) {
  const prev = state.resreq.penColor ?? hfPen.color;
  if (applyRoP2Patch(policy, 'ROP2-B21', 'ResReQ_Render:init-font-pen', { prevPen: prev })) {
    hfPen.color = '#ffffff';
    return '#ffffff';
  }
  return prev;
}

/**
 * @param {Rop2HfPen} hfPen
 * @param {any} policy
 * @param {string} site
 * @returns {void}
 */
export function resetTitleBoundaryPen(hfPen, policy, site) {
  if (hfPen.color === '#ffffff') return;
  if (applyRoP2Patch(policy, 'ROP2-B21', site, { prevPen: hfPen.color })) {
    hfPen.color = '#ffffff';
  }
}

/**
 * @param {Rop2TitleCtx} ctx
 * @returns {any}
 */
export function resolveTitleAdapterLcd(ctx) {
  const cw = (ctx.canvas && ctx.canvas.width) || (ctx.ctx && ctx.ctx.canvas && ctx.ctx.canvas.width);
  const ch = (ctx.canvas && ctx.canvas.height) || (ctx.ctx && ctx.ctx.canvas && ctx.ctx.canvas.height);
  if (!Number.isInteger(cw) || !Number.isInteger(ch) || cw <= 0 || ch <= 0) return null;
  if (cw === ROP2_TITLE_LCD.W && ch === ROP2_TITLE_LCD.H) return null;
  return { lcdW: cw, lcdH: ch };
}

/**
 * @param {Rop2TitleState} state
 * @returns {void}
 */
export function resetConfirmState(state) {
  state.confirmKind = null;
  state.confirmSel = null;
  state.deleteNotice = false;
}

/**
 * @param {Rop2TitleState} state
 * @param {Rop2TitleCtx} ctx
 * @param {Rop2TitlePublish} publish
 * @returns {void}
 */
export function transitionBackToStartPhase(state, ctx, publish) {
  state.phase = 'start';
  titleCallSeam(ctx.session, 'titleOnPhase', 'start');
  publish('rop2TitlePhase', 'start');
}

/* P2-10: only the saves adapter's tagged storage-read refusal blocks shop
 *  entry — a missing seam (null), a generic false, or a strict-original
 *  result never classifies as a storage failure here. */
/**
 * @param {any} result
 * @returns {boolean}
 */
export function isCashLoadStorageRefusal(result) {
  return Boolean(result) && typeof result === 'object' && result.ok === false && result.reason === 'storage-read-failed';
}

/* NetMenu_OnStateMsgOpen(1,30) @0x6c934: reload the stored item data and
 *  select the first UNOWNED row (0, or 1 when only row 0 is owned); with
 *  both owned store -1 (0x6c9ec `mvnne`). */
/**
 * @param {boolean[]} owned
 * @returns {number}
 */
export function cashSelectUnowned(owned) {
  if (owned[0] && owned[1]) return -1;
  return owned[0] ? 1 : 0;
}

/**
 * @param {any} cash
 * @returns {number}
 */
export function cashScreenStateCode(cash) {
  switch (cash.screen) {
    case 'shop': return 30;
    case 'detail': return 31 + cash.shopSel;
    case 'confirmA': return 33;
    case 'confirmB': return 34;
    case 'pending': return 2;
    case 'success': return 37 + (cash.successItem | 0);
    default: return 35;
  }
}

/* Headless-readable cursor mirror, published on every paint next to the
 *  audit (`rop2TitleSel`): the phase plus the cursor the native -5 would
 *  resolve right now. An optional snapshot (see selStateSnapshot) mirrors
 *  the exact frame a staged plan painted instead of the live state, which
 *  the frame-head / Render-tail input dispatch may already have moved on;
 *  fields the snapshot omits fall back to the live state. */
export const SEL_MIRROR_FORMATTERS = Object.freeze({
  menu: (/** @type {any} */ field) => `menu:${field('cursor')}`,
  start: (/** @type {any} */ field) => `start:${field('startSel')}`,
  confirm: (/** @type {any} */ field) => `confirm:${field('confirmSel') ?? (/** @type {any} */ (ROP2_CONFIRM_POPUP.defaultCursor))[field('confirmKind')] ?? 0}`,
  help: (/** @type {any} */ field) => {
    const help = field('help') ?? {};
    return `help:${help.section},${help.page}`;
  },
  net: (/** @type {any} */ field) => {
    const net = field('net') ?? {};
    return `net:${net.netState},${net.askConn}`;
  },
  cash: (/** @type {any} */ field) => {
    const cash = field('cash') ?? {};
    const st = cashScreenStateCode(cash);
    return `cash:${st},${cash.screen === 'shop' ? cash.shopSel : cash.cashBuy}`;
  },
  quit: (/** @type {any} */ field) => `quit:${field('quit')?.quitV}`,
  resreq: (/** @type {any} */ field) => {
    const resreq = field('resreq') ?? {};
    return `resreq:${resreq.resState},${resreq.isRestart}`;
  },
});

/**
 * @param {Rop2TitleState} state
 * @param {any} [snapshot]
 * @returns {string}
 */
export function selMirror(state, snapshot = null) {
  const field = (/** @type {any} */ name) => (snapshot && name in snapshot ? snapshot[name] : state[name]);
  const phase = field('phase');
  const formatter = (/** @type {any} */ (SEL_MIRROR_FORMATTERS))[phase];
  return formatter ? formatter(field) : `${phase}:-`;
}

/* Materialized copy of every field selMirror reads, optionally with
 *  fields overridden (a staged phase/cursor, the drawn paintPhase). The
 *  nested owner objects are copied so a later in-place dispatch cannot
 *  drift a snapshot taken for the frame that is about to paint. */
/**
 * @param {Rop2TitleState} state
 * @param {any} [override]
 * @returns {any}
 */
export function selStateSnapshot(state, override = null) {
  const pick = (/** @type {any} */ name) => (override && name in override ? override[name] : state[name]);
  return {
    phase: pick('phase'),
    cursor: pick('cursor'),
    startSel: pick('startSel'),
    confirmSel: pick('confirmSel'),
    confirmKind: pick('confirmKind'),
    help: { ...pick('help') },
    net: { ...pick('net') },
    cash: { ...pick('cash') },
    quit: { ...pick('quit') },
    resreq: { ...pick('resreq') },
  };
}

/* Input-visible state the draw snapshot represents. MenuFrame_KeyPressed
 *  @0x63980 returns immediately for an inert code ('#' 0x23) and Title's
 *  point handler only stores a point, so an input that changes no state
 *  must not drop the draw-before-advance snapshot (mid-pulse cell 5 would
 *  otherwise be replaced by the next Process state one slice early). */
/**
 * @param {Rop2TitleState} state
 * @returns {string}
 */
export function computeInputDrawToken(state) {
  return JSON.stringify({
    phase: state.phase,
    cursor: state.cursor,
    startSel: state.startSel,
    confirmSel: state.confirmSel,
    confirmKind: state.confirmKind,
    deleteNotice: state.deleteNotice,
    help: state.help,
    net: state.net,
    cash: state.cash,
    quit: state.quit,
    resreq: state.resreq,
    title: state.title,
  });
}
