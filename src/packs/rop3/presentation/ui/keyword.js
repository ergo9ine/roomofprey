// @ts-check
/* RoP3 host ADAPTER — KeywordMenu list (KeywordMenu_OnMsgOpen @0x6c94c).
 *
 *  Shape mirrors src/ui/rop3/select.js (the pack-3 sibling): pure list build
 *  + geometry over live inputs, a tap branch answering through the session
 *  seam, key routing, and paint() publishing open/state only (the canvas
 *  markers live in src/render/rop3/keyword.js paintKeywordPlan).
 *
 *  Native order (KeywordMenu_init @0x6c564 + checkTouchPoint @0x6c60c +
 *  KeyProc @0x6cdfc + KeyClear @0x6b7c0):
 *   1. init builds _enAbledKeywordIdx @0xb2d84 at runtime: out-of-game ALL
 *      ids of the tab (getCountAllKeywordType @0x4f4ec), in-game enabled-only
 *      ids in state tiers 1,2,3 ascending (getCountEnableKeywordType @0x4f634)
 *      — then setMenu(_keyWordMenu, rows 3, cols 7, total) + setPage(21).
 *   2. Cell resolution (@0x6c740): idx = act-base + pageStart; idx >= total
 *      -> tail (initTouchPoint); idx != curSel -> move cursor
 *      (menu[0] = idx + changeCMCursorEff(1,6)); idx == curSel ->
 *      MainFrame_KeyPressed(-5) (CONFIRM).
 *   3. Confirm (KeyProc table, PC+8 base 0x6ce48): -5/0x35 (with
 *      _keyWordTab==0, total>0) -> KeywordDscMenu_OnMsgOpen(curSel) — the
 *      DETAIL. No voice call anywhere in the 320 B selectKeyword path, and
 *      the detail marks state-2 notes READ on open (setSwitchKeywordRead =
 *      setSwitch(...,3) @0x6ae68, the ONLY caller of @0x4cda0).
 *   4. Cursor keys: pressUDLRKey = keyUpDownRowNoLoop @0x777fc (CLAMPS, no
 *      wrap) + keyLeftRight @0x77378; first-row UP guard curSel <= 6 consumes
 *      on key-driven devices. Exit (KeyClear @0x6b7c0): out-of-game ->
 *      CollMain_OnMsgOpen @0x8e05c; in-game -> DetailMenu_Close @0x59224.
 *
 *  ctx.session SEAM (all optional, guarded via callSeam):
 *   keywordState() -> null | { category, inGame, cursor, ids:[...],
 *                              getSwitch(id)->0..3, subjectOf(id)->string }
 *   keywordMove(globalIdx)   move cursor (menu[0] = idx + cursor eff)
 *   keywordConfirm(globalIdx, id)  two-tap confirm -> KeywordDscMenu detail
 *   keywordBack()            KeyClear exit (host-owned close) — for the DETAIL
 *                            arm this is the -16 return to the LIST
 *                            (KeywordMenu_OnMsgOpen @0x6cbac branch target).
 *   keywordCategory(type)    header tab 0..2 (OOG 15001..15003 @0x6c810, IG
 *                            15005..15007): _keyWordType = type + init rebuild
 *                            (host rebuilds the list, resets the cursor).
 *   keywordMenuTab(tab)      in-game tab-strip taps 15000..15003 (@0x6c6d0):
 *                            GameMenu_select(tab) with tab 0/2/3/4.
 *   keywordMarkRead(id)      setSwitchKeywordRead(id) = setSwitch(...,3)
 *                            (GameData_setSwitchKeywordRead @0x4cda0, bl
 *                            @0x6ae6c) — written ON OPEN, inside selectKeyword
 *                            @0x6ad4c, whenever the switch is 2: on the
 *                            confirm that opens the detail and on every -3/-4
 *                            re-open. NEVER on close, never on a bare tap.
 *   keywordDscKey(key, id)   detail paging keys -3/-4 (DscLeftRight @0x6ae8c)
 *                            and -1/-2 (MenuFrame_keyPageText @0x77fec)
 *   keywordDscImage(id)      key 0x30 — KeywordDscMenu_loadKeywordImg
 *                            @0x6acd8 / releaseKeywordImg @0x6aca0 toggle
 *
 *  KeywordDscMenu touch (@0x6ab08, two ARM jump tables, PC+8 rule — table at
 *  addls+8, the addls+4 slot is the DEFAULT = initTouchPoint tail, never a
 *  close): in-game @0x6ab50 acts 15000..15010 (15001..15003 ignored),
 *  out-of-game @0x6abd0 acts 15000..15005. keywordDscTapOutcome below is the
 *  table; ROP3_KEYWORD_DSC_ACTS (render/rop3/secondary.js) is the data.
 *
 *  LIVE-AT-TAP inputs (never baked — CX/CY are DEVICE-DERIVED halves):
 *   ctx.deviceSize()   -> { CX, CY } (REQUIRED, read fresh on EVERY tap AND
 *                         every plan build; absent => 'no-device-size',
 *                         fail closed).
 *
 *  Dataset keys: rop3Keyword (open/closed), rop3KeywordSel, rop3KeywordTab,
 *  rop3KeywordTap, rop3KeywordError, rop3KeywordPaint (cell audit JSON),
 *  rop3KeywordDsc (detail open/close JSON-ish label).
 */
import {
  ROP3_KEYWORD, keywordWindow, keywordCellXY, keywordGridOrigin,
  describeKeywordDraw, paintKeywordPlan,
} from '../render/keyword.js';
import { ROP3_KEYWORD_ACTS, ROP3_KEYWORD_DSC_ACTS } from '../render/secondary.js';
import { describeKeywordDscDraw } from '../render/details.js';
import { keywordIdsByStateTier, getKeywordDsc } from '../../domain/data/catalogs.js';
import { ROP3_TEXT_BANK_RECORDS } from '../../domain/data/texts.js';
import { makePublisher, callSeam as callSeamBase, clientPointer, jsonCap } from '../../../../platform/shell/surface-contract.js';

/** @type {any} */
const callSeam = callSeamBase;

/**
 * @param {any} content
 * @returns {any}
 */
function bankTextReader(content) {
  const banks = content?.banks ?? content?.textBanks;
  if (!banks || typeof banks !== 'object') return null;
  return (/** @type {any} */ bank, /** @type {any} */ id) => {
    const rec = /** @type {any} */ (ROP3_TEXT_BANK_RECORDS)[bank];
    const entry = rec ? banks[rec]?.entries?.[id] : null;
    if (typeof entry === 'string') return entry;
    return typeof entry?.text === 'string' ? entry.text : null;
  };
}

/* stuSetPage ids the KeywordDsc touch arms swap between (base page and the
 *  close-up page; @0x6ac38 mov #0xc / @0x6aba8 mov #0xb / @0x6ac60 #0xa). */
export const ROP3_KEYWORD_DSC_PAGES = Object.freeze({
  inGame: Object.freeze({ base: 0xa, closeUp: 0xb }),
  outGame: Object.freeze({ base: 0xb, closeUp: 0xc }),
});

/* KeywordDscMenu_checkTouchPoint @0x6ab08 — both jump tables applied with the
 *  PC+8 rule (in-game table @0x6ab50 `addls @0x6ab48`, default @0x6ab4c;
 *  out-of-game table @0x6abd0 `addls @0x6abc8`, default @0x6abcc). The
 *  default slot is the MainFrame_initTouchPoint TAIL — an unlisted act does
 *  NOT close the detail. Keys: -16 back, -3/-4 left/right (DscLeftRight
 *  @0x6ae8c -> selectKeyword re-opens => READ marks again on sw==2),
 *  -1/-2 MenuFrame_keyPageText @0x77fec, 0x30 close-up image toggle. */
/**
 * @param {any} act
 * @param {any} _
 * @returns {any}
 */
export function keywordDscTapOutcome(act, { inGame = false, isKeyImgShow = false, page = null } = {}) {
  const arm = inGame ? ROP3_KEYWORD_DSC_ACTS.inGame : ROP3_KEYWORD_DSC_ACTS.outGame;
  const entry = /** @type {any} */ (arm)[act];
  const pages = inGame ? ROP3_KEYWORD_DSC_PAGES.inGame : ROP3_KEYWORD_DSC_PAGES.outGame;
  if (!entry) {
    return Object.freeze({
      kind: 'none',
      cite: inGame ? 'IG default slot @0x6ab4c -> initTouchPoint tail (not a close)' : 'OOG default slot @0x6abcc -> initTouchPoint tail (not a close)',
    });
  }
  if (entry.ignored) return Object.freeze({ kind: 'ignored', cite: 'b @0x6abac (act ignored on the IG table)' });
  let setPage = null;
  // The page swap follows ONLY the entries that carry one: IG 15000 swaps to
  // 0xa when !isKeyImgShow (@0x6ac60) but IG 15004 is a bare -16 (@0x6ac68 —
  // no stuSetPage); the 0x30 arms swap to the close-up page when isKeyImgShow.
  if (entry.pageEffect && !isKeyImgShow && entry.key === -16) {
    if (!inGame) { if (page === 0xc) setPage = pages.base; } // @0x6aba8
    else setPage = pages.base; // @0x6ac60 stuSetPage(0xa)
  } else if (entry.pageEffect && entry.key === 0x30 && isKeyImgShow) {
    setPage = inGame ? 0xb : 0xc; // @0x6aba8 / @0x6ac38
  }
  return Object.freeze({
    kind: 'key', key: entry.key, setPage,
    pageEffect: entry.pageEffect ?? null,
    cite: `KeywordDscMenu_checkTouchPoint @0x6ab08 (${inGame ? 'IG table @0x6ab50' : 'OOG table @0x6abd0'}, PC+8)`,
  });
}

/* Runtime list build (KeywordMenu_init @0x6c564): out-of-game ALL ids of the
 *  tab ascending; in-game the three accumulating state-tier passes 1,2,3
 *  (keywordIdsByStateTier — the committed @0x4f634 order). getSwitch is the
 *  pack-3 switch access (2-bit MSB-first); content keywords carry category. */
/**
 * @param {any} _
 * @returns {any}
 */
export function buildKeywordList({ content, category = 0, inGame = false, getSwitch } = {}) {
  if (typeof getSwitch !== 'function') {
    throw new RangeError('rop3 keyword: getSwitch(id)->0..3 required (effect follows the switch bank)');
  }
  const rows = Array.isArray(content?.keywords) ? content.keywords : [];
  const tabIds = rows.filter((/** @type {any} */ k) => k.category === category).map((/** @type {any} */ k) => k.id).sort((/** @type {any} */ a, /** @type {any} */ b) => a - b);
  if (!inGame) return Object.freeze(tabIds);
  return Object.freeze(keywordIdsByStateTier({ keywords: rows }, category, getSwitch));
}

/* Cell resolution (checkTouchPoint @0x6c740): idx = act-base + pageStart;
 *  out-of-range -> 'none' (initTouchPoint tail); off-cursor -> 'move';
 *  on-cursor -> 'confirm' (-5). */
/**
 * @param {any} act
 * @param {any} base
 * @param {any} start
 * @param {any} total
 * @param {any} cursor
 * @returns {any}
 */
export function keywordTapOutcome(act, base, start, total, cursor) {
  if (!Number.isInteger(act) || !Number.isInteger(base)) return 'none';
  const idx = act - base + start;
  if (idx < 0 || idx >= total) return 'none';
  return idx === cursor ? ROP3_KEYWORD.twoTap.confirm : ROP3_KEYWORD.twoTap.move;
}

/* UDLR over the 7x3 grid: NoLoop-CLAMPED on all four axes
 *  (keyUpDownRowNoLoop @0x777fc clamps, no wrap; left/right step +-1,
 *  up/down step +-cols, clamped into [0, total-1]). */
/**
 * @param {any} key
 * @param {any} cursor
 * @param {any} total
 * @returns {any}
 */
export function keywordKeyOutcome(key, cursor, total) {
  if (!Number.isInteger(cursor) || !Number.isInteger(total) || total <= 0) return cursor;
  const cols = ROP3_KEYWORD.cols;
  let next = cursor;
  if (key === 'left' || key === -3 || key === 0x34) next = cursor - 1;
  else if (key === 'right' || key === -4 || key === 0x36) next = cursor + 1;
  else if (key === 'up' || key === -1 || key === 0x32) next = cursor - cols;
  else if (key === 'down' || key === -2 || key === 0x38) next = cursor + cols;
  else return cursor;
  return Math.max(0, Math.min(total - 1, next));
}

/**
 * @param {any} source
 * @returns {any}
 */
function liveValue(source) {
  if (typeof source === 'function') return source();
  return source ?? null;
}

/** @type {ReadonlySet<any>} */
const KW_CLEAR_KEYS = new Set(['CLR', 'Escape', 'Backspace', -16]);
/** @type {ReadonlySet<any>} */
const KW_CONFIRM_KEYS = new Set(['OK', 'Enter', -5, 0x35]);
/** @type {ReadonlySet<any>} */
const KW_CURSOR_KEYS = new Set([
  'up', 'down', 'left', 'right', -1, -2, -3, -4, 0x32, 0x34, 0x36, 0x38,
]);

/** @param {any} ctx */
function kwStateOf(ctx) {
  const s = callSeam(ctx.session, 'keywordState');
  return s && Array.isArray(s.ids) ? s : null;
}

/** @param {any} ctx */
function kwDeviceHalves(ctx) {
  const v = liveValue(ctx.deviceSize);
  if (!v || !Number.isInteger(v.CX) || !Number.isInteger(v.CY)) return null;
  return { CX: v.CX, CY: v.CY };
}

/** @param {any} kw */
function kwActsFor(kw) {
  return kw.inGame ? ROP3_KEYWORD_ACTS.inGame : ROP3_KEYWORD_ACTS.outGame;
}

/** @param {any} ctx @param {any} state @param {any} publish @param {any} kw */
function kwPlanFor(ctx, state, publish, kw) {
  const halves = kwDeviceHalves(ctx);
  if (!halves) {
    const failure = 'no-device-size';
    publish('rop3KeywordError', `rop3 keyword: ${failure} (ctx.deviceSize() must supply live {CX,CY} at tap time)`);
    return { failure };
  }
  try {
    const plan = describeKeywordDraw({
      CX: halves.CX, CY: halves.CY,
      inGame: !!kw.inGame, ids: kw.ids, cursor: kw.cursor ?? state.cursor,
      getSwitch: kw.getSwitch, subjectOf: kw.subjectOf ?? null,
      jx: kw.jx ?? null, jy: kw.jy ?? null,
    });
    publish('rop3KeywordError', '');
    return { plan };
  } catch (error) {
    const failure = `plan:${String(/** @type {any} */ (error)?.message ?? error)}`;
    publish('rop3KeywordError', `rop3 keyword: ${failure}`);
    return { failure };
  }
}

/** @param {any} ctx @param {any} kw @param {any} id */
function kwMarkReadOnOpen(ctx, kw, id) {
  try {
    if (kw && typeof kw.getSwitch === 'function' && kw.getSwitch(id) === 2) {
      callSeam(ctx.session, 'keywordMarkRead', id);
    }
  } catch { /* expected: read-mark is best-effort; the detail STATE still lands */ }
}

/** @param {any} k @param {any} id @param {any} inGame @param {any} kw */
function kwOpenDsc(k, id, inGame, kw) {
  k.state.dsc = {
    id, inGame,
    isKeyImgShow: false,
    page: inGame ? ROP3_KEYWORD_DSC_PAGES.inGame.base : ROP3_KEYWORD_DSC_PAGES.outGame.base,
    getSwitch: kw?.getSwitch ?? null,
  };
  kwMarkReadOnOpen(k.ctx, kw, id);
  k.publish('rop3KeywordDsc', `open:${id}`);
  return k.state.dsc;
}

/** @param {any} k @param {any} act */
function kwHandlePointer(k, act) {
  if (!k.state.mounted || !Number.isInteger(act)) return null;
  const kw = kwStateOf(k.ctx);
  if (!kw) return null;
  const acts = kwActsFor(kw);
  if (act === acts.cancel) {
    k.state.lastTap = 'back';
    k.publish('rop3KeywordTap', 'back');
    callSeam(k.ctx.session, 'keywordBack');
    return 'back';
  }
  if (kw.inGame && act >= 15000 && act <= 15003) {
    const tab = act === 15000 ? 0 : act - 14999;
    k.state.lastTap = `menutab:${tab}`;
    k.publish('rop3KeywordTap', k.state.lastTap);
    callSeam(k.ctx.session, 'keywordMenuTab', tab);
    return `menutab:${tab}`;
  }
  if (act >= acts.header0 && act <= acts.header0 + 2) {
    const type = act - acts.header0;
    k.state.lastTap = `tab:${type}`;
    k.publish('rop3KeywordTap', k.state.lastTap);
    callSeam(k.ctx.session, 'keywordCategory', type);
    return `tab:${type}`;
  }
  if (act === acts.arrows[0] || act === acts.arrows[1]) {
    const cursor = kw.cursor ?? 0;
    const next = keywordKeyOutcome(act === acts.arrows[0] ? 'up' : 'down', cursor, kw.ids.length);
    k.state.lastTap = `${act}:arrow:${next}`;
    k.publish('rop3KeywordTap', k.state.lastTap);
    if (next !== cursor) callSeam(k.ctx.session, 'keywordMove', next);
    return next === cursor ? 'arrow-hold' : 'move';
  }
  const start = Math.floor((kw.cursor ?? 0) / ROP3_KEYWORD.perPage) * ROP3_KEYWORD.perPage;
  const verdict = keywordTapOutcome(act, acts.cell0, start, kw.ids.length, kw.cursor ?? 0);
  k.state.lastTap = `${act}:${verdict}`;
  k.publish('rop3KeywordTap', k.state.lastTap);
  if (verdict === 'move') {
    callSeam(k.ctx.session, 'keywordMove', act - acts.cell0 + start);
    return 'move';
  }
  if (verdict === 'confirm') {
    const idx = act - acts.cell0 + start;
    const id = kw.ids[idx];
    callSeam(k.ctx.session, 'keywordConfirm', idx, id);
    kwOpenDsc(k, id, !!kw.inGame, kw);
    return 'confirm';
  }
  return 'none';
}

/** @param {any} k @param {any} key */
function kwHandleKey(k, key) {
  if (!k.state.mounted) return null;
  const kw = kwStateOf(k.ctx);
  if (!kw) return null;
  if (KW_CLEAR_KEYS.has(key)) {
    callSeam(k.ctx.session, 'keywordBack');
    return 'back';
  }
  if (KW_CONFIRM_KEYS.has(key)) {
    const ids = Array.isArray(kw.ids) ? kw.ids : [];
    if (ids.length === 0) return 'none';
    const idx = kw.cursor ?? 0;
    const id = ids[idx];
    callSeam(k.ctx.session, 'keywordConfirm', idx, id);
    kwOpenDsc(k, id, !!kw.inGame, kw);
    return 'confirm';
  }
  if (KW_CURSOR_KEYS.has(key)) {
    const cursor = kw.cursor ?? 0;
    const next = keywordKeyOutcome(key, cursor, kw.ids.length);
    if (next !== cursor) callSeam(k.ctx.session, 'keywordMove', next);
    return `move:${next}`;
  }
  return null;
}

/** @param {any} k */
function kwPaint(k) {
  if (!k.state.mounted) return null;
  const kw = kwStateOf(k.ctx);
  k.publish('rop3Keyword', kw ? 'open' : 'closed');
  if (!kw) { k.publish('rop3KeywordSel', ''); return null; }
  k.publish('rop3KeywordSel', String(kw.cursor ?? 0));
  k.publish('rop3KeywordTab', String(kw.category ?? 0));
  const built = kwPlanFor(k.ctx, k.state, k.publish, kw);
  if (built.plan) {
    const win = built.plan.window;
    k.publish('rop3KeywordPaint', jsonCap({
      kind: 'rop3-keyword', page: win.page, pages: win.pages, start: win.start,
      cells: win.cells.map((/** @type {any} */ c) => ({ global: c.global, id: c.id })),
    }, 2000));
  } else {
    k.publish('rop3KeywordPaint', '');
  }
  return null;
}

/** @param {any} k @param {any} lx @param {any} ly */
function kwClientHit(k, lx, ly) {
  const kw = kwStateOf(k.ctx);
  if (!kw) return null;
  const halves = kwDeviceHalves(k.ctx);
  if (!halves) return 'no-device-size';
  const acts = kwActsFor(kw);
  const start = Math.floor((kw.cursor ?? 0) / ROP3_KEYWORD.perPage) * ROP3_KEYWORD.perPage;
  keywordGridOrigin(halves.CX, halves.CY, { inGame: !!kw.inGame });
  const g = ROP3_KEYWORD.grid;
  for (let cellIdx = 0; cellIdx < ROP3_KEYWORD.perPage; cellIdx += 1) {
    if (start + cellIdx >= kw.ids.length) break;
    const pos = keywordCellXY(halves.CX, halves.CY, { inGame: !!kw.inGame, cellIdx, jx: kw.jx ?? null, jy: kw.jy ?? null });
    if (lx >= pos.x && lx < pos.x + g.xPitch && ly >= pos.y && ly < pos.y + g.yPitch) {
      return kwHandlePointer(k, acts.cell0 + cellIdx);
    }
  }
  return 'none';
}

/** @param {any} k @param {any} act */
function kwDscHandlePointer(k, act) {
  if (!k.state.mounted || !k.state.dsc || !Number.isInteger(act)) return null;
  const d = k.state.dsc;
  const out = keywordDscTapOutcome(act, { inGame: d.inGame, isKeyImgShow: d.isKeyImgShow, page: d.page });
  k.publish('rop3KeywordDsc', `tap:${act}:${out.kind}${out.key === undefined ? '' : `:${out.key}`}`);
  if (out.kind === 'none' || out.kind === 'ignored') return out.kind;
  const pages = d.inGame ? ROP3_KEYWORD_DSC_PAGES.inGame : ROP3_KEYWORD_DSC_PAGES.outGame;
  if (out.key === -16) {
    if (d.isKeyImgShow) {
      d.isKeyImgShow = false;
      d.page = pages.base;
      callSeam(k.ctx.session, 'keywordDscImage', d.id);
      return 'image';
    }
    k.state.dsc = null;
    k.publish('rop3KeywordDsc', `closed:${d.id}`);
    callSeam(k.ctx.session, 'keywordBack');
    return 'back';
  }
  if (out.key === 0x30) {
    d.isKeyImgShow = !d.isKeyImgShow;
    d.page = d.isKeyImgShow ? pages.closeUp : pages.base;
    callSeam(k.ctx.session, 'keywordDscImage', d.id);
    return 'image';
  }
  if (out.setPage !== null && out.setPage !== undefined) d.page = out.setPage;
  callSeam(k.ctx.session, 'keywordDscKey', out.key, d.id);
  return `key:${out.key}`;
}

/** @param {any} k @param {any} extra */
function kwDscDrawPlan(k, extra = {}) {
  if (!k.state.dsc) return null;
  const halves = kwDeviceHalves(k.ctx);
  if (!halves) {
    k.publish('rop3KeywordError', 'rop3 keyword: no-device-size (ctx.deviceSize() must supply live {CX,CY} at paint time)');
    return null;
  }
  const kw = kwStateOf(k.ctx);
  const texts = kw?.texts
    ?? (typeof k.ctx.texts === 'function' ? k.ctx.texts : null)
    ?? (typeof k.ctx.session?.texts === 'function' ? (/** @type {any} */ ...args) => k.ctx.session.texts(...args) : null)
    ?? bankTextReader(k.ctx.content);
  const dscFn = kw?.dscOf
    ?? (typeof k.ctx.getKeywordDsc === 'function' ? k.ctx.getKeywordDsc : null)
    ?? (typeof k.ctx.session?.keywordDsc === 'function' ? (/** @type {any} */ id) => k.ctx.session.keywordDsc(id) : null)
    ?? (k.ctx.catalogs ? (/** @type {any} */ id) => getKeywordDsc(k.ctx.catalogs, id) : null);
  return describeKeywordDscDraw({
    CX: halves.CX, CY: halves.CY,
    inGame: k.state.dsc.inGame, keywordId: k.state.dsc.id,
    isKeyImgShow: k.state.dsc.isKeyImgShow,
    getSwitchKeyword: kw?.getSwitch ?? null, texts, getKeywordSubject: kw?.subjectOf ?? null,
    getKeywordDsc: dscFn,
    ...extra,
  });
}

/**
 * @param {any} ctx
 * @returns {any}
 */
export function createRoP3KeywordAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  /** @type {any} */
  const state = { mounted: false, lastTap: null, cursor: 0, mode: null, dsc: null };
  const k = { ctx, state, publish };
  return Object.freeze({
    surface: 'keyword',
    /** @param {any} options */
    mount(options = {}) {
      state.mounted = true;
      if (Number.isInteger(options.cursor)) state.cursor = options.cursor;
      if (options.mode) state.mode = options.mode;
      publish('rop3Keyword', kwStateOf(ctx) ? 'open' : 'closed');
      return true;
    },
    tick() { return 0; },
    paint() { return kwPaint(k); },
    handlePointer: (/** @type {any} */ act) => kwHandlePointer(k, act),
    handleClientPointer: clientPointer(ctx, (lx, ly) => kwClientHit(k, lx, ly)),
    handleKey: (/** @type {any} */ key) => kwHandleKey(k, key),
    /** @param {any} id */
    dscOpen(id) {
      if (!state.mounted || !Number.isInteger(id)) return null;
      const kw = kwStateOf(ctx);
      const inGame = state.dsc ? state.dsc.inGame : !!(kw && kw.inGame);
      return { ...kwOpenDsc(k, id, inGame, kw ?? {}), getSwitch: undefined };
    },
    dscState() {
      if (!state.dsc) return null;
      const { id, inGame, isKeyImgShow, page } = state.dsc;
      return { id, inGame, isKeyImgShow, page };
    },
    dscHandlePointer: (/** @type {any} */ act) => kwDscHandlePointer(k, act),
    dscDrawPlan: (/** @type {any} */ extra = {}) => kwDscDrawPlan(k, extra),
    dismiss() {
      if (!state.mounted || (!kwStateOf(ctx) && !state.dsc)) return false;
      const wasDsc = !!state.dsc;
      state.dsc = null;
      callSeam(ctx.session, 'keywordBack');
      publish('rop3KeywordTap', wasDsc ? 'dismiss-detail' : 'dismiss');
      return true;
    },
    unmount() { state.mounted = false; state.dsc = null; publish('rop3Keyword', 'closed'); return true; },
    status() {
      const kw = kwStateOf(ctx);
      return {
        mounted: state.mounted, open: !!kw, total: kw ? kw.ids.length : 0,
        cursor: kw?.cursor ?? null, category: kw?.category ?? null,
        mode: state.mode ?? (kw?.inGame ? 'in-game' : 'out-of-game'),
        lastTap: state.lastTap,
        dsc: state.dsc ? { id: state.dsc.id, inGame: state.dsc.inGame, isKeyImgShow: state.dsc.isKeyImgShow, page: state.dsc.page } : null,
      };
    },
    list() { const kw = kwStateOf(ctx); return kw ? keywordWindow(kw.ids, kw.cursor ?? 0) : null; },
    drawPlan() { const kw = kwStateOf(ctx); return kw ? kwPlanFor(ctx, state, publish, kw) : null; },
    /** @param {any} sink */
    paintMarkers(sink) {
      const kw = kwStateOf(ctx);
      if (!kw) return null;
      const built = kwPlanFor(ctx, state, publish, kw);
      return built.plan ? { audit: paintKeywordPlan(sink, built.plan) } : built;
    },
  });
}

export { ROP3_KEYWORD, ROP3_KEYWORD_ACTS, ROP3_KEYWORD_DSC_ACTS };
