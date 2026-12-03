/** RoP3 host ADAPTER — KeywordMenu list (KeywordMenu_OnMsgOpen @0x6c94c).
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
import { keywordIdsByStateTier, getKeywordDsc } from '../resources/catalogs.js';
import { ROP3_TEXT_BANK_RECORDS } from '../resources/texts.js';
import { makePublisher, callSeam, clientPointer, jsonCap } from '../../../platform/shell/surface-contract.js';

function bankTextReader(content) {
  const banks = content?.banks ?? content?.textBanks;
  if (!banks || typeof banks !== 'object') return null;
  return (bank, id) => {
    const rec = ROP3_TEXT_BANK_RECORDS[bank];
    const entry = rec ? banks[rec]?.entries?.[id] : null;
    if (typeof entry === 'string') return entry;
    return typeof entry?.text === 'string' ? entry.text : null;
  };
}

/** stuSetPage ids the KeywordDsc touch arms swap between (base page and the
 *  close-up page; @0x6ac38 mov #0xc / @0x6aba8 mov #0xb / @0x6ac60 #0xa). */
export const ROP3_KEYWORD_DSC_PAGES = Object.freeze({
  inGame: Object.freeze({ base: 0xa, closeUp: 0xb }),
  outGame: Object.freeze({ base: 0xb, closeUp: 0xc }),
});

/** KeywordDscMenu_checkTouchPoint @0x6ab08 — both jump tables applied with the
 *  PC+8 rule (in-game table @0x6ab50 `addls @0x6ab48`, default @0x6ab4c;
 *  out-of-game table @0x6abd0 `addls @0x6abc8`, default @0x6abcc). The
 *  default slot is the MainFrame_initTouchPoint TAIL — an unlisted act does
 *  NOT close the detail. Keys: -16 back, -3/-4 left/right (DscLeftRight
 *  @0x6ae8c -> selectKeyword re-opens => READ marks again on sw==2),
 *  -1/-2 MenuFrame_keyPageText @0x77fec, 0x30 close-up image toggle. */
export function keywordDscTapOutcome(act, { inGame = false, isKeyImgShow = false, page = null } = {}) {
  const arm = inGame ? ROP3_KEYWORD_DSC_ACTS.inGame : ROP3_KEYWORD_DSC_ACTS.outGame;
  const entry = arm[act];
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

/** Runtime list build (KeywordMenu_init @0x6c564): out-of-game ALL ids of the
 *  tab ascending; in-game the three accumulating state-tier passes 1,2,3
 *  (keywordIdsByStateTier — the committed @0x4f634 order). getSwitch is the
 *  pack-3 switch access (2-bit MSB-first); content keywords carry category. */
export function buildKeywordList({ content, category = 0, inGame = false, getSwitch } = {}) {
  if (typeof getSwitch !== 'function') {
    throw new RangeError('rop3 keyword: getSwitch(id)->0..3 required (effect follows the switch bank)');
  }
  const rows = Array.isArray(content?.keywords) ? content.keywords : [];
  const tabIds = rows.filter((k) => k.category === category).map((k) => k.id).sort((a, b) => a - b);
  if (!inGame) return Object.freeze(tabIds);
  return Object.freeze(keywordIdsByStateTier({ keywords: rows }, category, getSwitch));
}

/** Cell resolution (checkTouchPoint @0x6c740): idx = act-base + pageStart;
 *  out-of-range -> 'none' (initTouchPoint tail); off-cursor -> 'move';
 *  on-cursor -> 'confirm' (-5). */
export function keywordTapOutcome(act, base, start, total, cursor) {
  if (!Number.isInteger(act) || !Number.isInteger(base)) return 'none';
  const idx = act - base + start;
  if (idx < 0 || idx >= total) return 'none';
  return idx === cursor ? ROP3_KEYWORD.twoTap.confirm : ROP3_KEYWORD.twoTap.move;
}

/** UDLR over the 7x3 grid: NoLoop-CLAMPED on all four axes
 *  (keyUpDownRowNoLoop @0x777fc clamps, no wrap; left/right step +-1,
 *  up/down step +-cols, clamped into [0, total-1]). */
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

function liveValue(source) {
  if (typeof source === 'function') return source();
  return source ?? null;
}

export function createRoP3KeywordAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = { mounted: false, lastTap: null, cursor: 0, mode: null, dsc: null };

  function kwState() {
    const s = callSeam(ctx.session, 'keywordState');
    return s && Array.isArray(s.ids) ? s : null;
  }

  function deviceHalves() {
    const v = liveValue(ctx.deviceSize);
    if (!v || !Number.isInteger(v.CX) || !Number.isInteger(v.CY)) return null;
    return { CX: v.CX, CY: v.CY };
  }

  /** Fail-closed plan build over live CX/CY + the session list. */
  function planFor(kw) {
    const halves = deviceHalves();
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
      const failure = `plan:${String(error?.message ?? error)}`;
      publish('rop3KeywordError', `rop3 keyword: ${failure}`);
      return { failure };
    }
  }

  function actsFor(kw) {
    // ROP3_KEYWORD_ACTS (secondary.js): in-game tab strip 15000..15003, grid
    // [15010,15030], header tabs 15005..15007, cancel 15004, arrows 15008/15009;
    // out-of-game grid [15006,15026], header tabs 15001..15003, cancel 15000,
    // arrows 15004/15005. Every range is checked BEFORE the grid so an arrow
    // or tab act can never resolve as a grid cell (idx = act-base+start would
    // otherwise misroute, e.g. OOG 15004 at page start 21 -> 'move' to 19).
    return kw.inGame ? ROP3_KEYWORD_ACTS.inGame : ROP3_KEYWORD_ACTS.outGame;
  }

  /** The READ mark is a STATE WRITE ON OPEN (KeywordDscMenu_selectKeyword
   *  @0x6ad4c, gate sw==2 -> bl GameData_setSwitchKeywordRead @0x6ae6c):
   *  one helper, called ONLY when a detail actually opens (confirm / OK /
   *  dscOpen paging) — never on close, never on a bare detail tap. */
  function markReadOnOpen(kw, id) {
    try {
      if (kw && typeof kw.getSwitch === 'function' && kw.getSwitch(id) === 2) {
        callSeam(ctx.session, 'keywordMarkRead', id);
      }
    } catch { /* read-mark is best-effort; the detail STATE still lands */ }
  }

  /** Detail-open arm: records the open state and runs the OPEN side effect
   *  (sw==2 -> READ=3, bl @0x6ae6c). Re-entry via dscOpen on -3/-4 paging. */
  function openDsc(id, inGame, kw) {
    state.dsc = {
      id, inGame,
      isKeyImgShow: false,
      page: inGame ? ROP3_KEYWORD_DSC_PAGES.inGame.base : ROP3_KEYWORD_DSC_PAGES.outGame.base,
      getSwitch: kw?.getSwitch ?? null,
    };
    markReadOnOpen(kw, id);
    publish('rop3KeywordDsc', `open:${id}`);
    return state.dsc;
  }

  function handlePointer(act) {
    if (!state.mounted) return null;
    if (!Number.isInteger(act)) return null;
    const kw = kwState();
    if (!kw) return null;
    const acts = actsFor(kw);
    if (act === acts.cancel) {
      state.lastTap = 'back';
      publish('rop3KeywordTap', 'back');
      callSeam(ctx.session, 'keywordBack');
      return 'back';
    }
    // In-game the tab strip (15000..15003) answers FIRST (@0x6c6d0..0x6c6e4):
    // 15000 -> GameMenu_select(0), 15001..15003 -> select(act-14999) = tabs
    // 2,3,4 after isMovableSelect. The strip belongs to the menu, so this leg
    // only publishes + forwards through the keywordMenuTab seam.
    if (kw.inGame && act >= 15000 && act <= 15003) {
      const tab = act === 15000 ? 0 : act - 14999;
      state.lastTap = `menutab:${tab}`;
      publish('rop3KeywordTap', state.lastTap);
      callSeam(ctx.session, 'keywordMenuTab', tab);
      return `menutab:${tab}`;
    }
    // Header category tabs: OOG 15001..15003 (@0x6c810), IG 15005..15007 —
    // _keyWordType = act-header0 + init rebuild (the host rebuilds the list
    // and resets the cursor behind the keywordCategory seam).
    if (act >= acts.header0 && act <= acts.header0 + 2) {
      const type = act - acts.header0;
      state.lastTap = `tab:${type}`;
      publish('rop3KeywordTap', state.lastTap);
      callSeam(ctx.session, 'keywordCategory', type);
      return `tab:${type}`;
    }
    // Arrows: UP (arrows[0]) / DOWN (arrows[1]) move one grid row
    // (keyUpDownRowNoLoop @0x777fc: +-cols, CLAMPED, no wrap).
    if (act === acts.arrows[0] || act === acts.arrows[1]) {
      const cursor = kw.cursor ?? 0;
      const next = keywordKeyOutcome(act === acts.arrows[0] ? 'up' : 'down', cursor, kw.ids.length);
      state.lastTap = `${act}:arrow:${next}`;
      publish('rop3KeywordTap', state.lastTap);
      if (next !== cursor) callSeam(ctx.session, 'keywordMove', next);
      return next === cursor ? 'arrow-hold' : 'move';
    }
    const start = Math.floor((kw.cursor ?? 0) / ROP3_KEYWORD.perPage) * ROP3_KEYWORD.perPage;
    const verdict = keywordTapOutcome(act, acts.cell0, start, kw.ids.length, kw.cursor ?? 0);
    state.lastTap = `${act}:${verdict}`;
    publish('rop3KeywordTap', state.lastTap);
    if (verdict === 'move') {
      const idx = act - acts.cell0 + start;
      callSeam(ctx.session, 'keywordMove', idx);
      return 'move';
    }
    if (verdict === 'confirm') {
      const idx = act - acts.cell0 + start;
      const id = kw.ids[idx];
      callSeam(ctx.session, 'keywordConfirm', idx, id);
      // The confirm IS the open: selectKeyword runs (marks sw==2 READ =3
      // @0x6ae6c) and the detail arms. READ-at-OPEN, not READ-at-close.
      openDsc(id, !!kw.inGame, kw);
      return 'confirm';
    }
    return 'none';
  }

  function handleKey(key) {
    if (!state.mounted) return null;
    const kw = kwState();
    if (!kw) return null;
    // KeyClear (@0x6b7c0): out-of-game -> CollMain_OnMsgOpen, in-game ->
    // DetailMenu_Close — both behind the host-owned keywordBack seam.
    if (key === 'CLR' || key === 'Escape' || key === 'Backspace' || key === -16) {
      callSeam(ctx.session, 'keywordBack');
      return 'back';
    }
    // Confirm (KeyProc -5/0x35 arm @0x6cf84, total > 0): the detail opens and
    // selectKeyword marks sw==2 READ (@0x6ae6c).
    if (key === 'OK' || key === 'Enter' || key === -5 || key === 0x35) {
      const ids = Array.isArray(kw.ids) ? kw.ids : [];
      if (ids.length === 0) return 'none';
      const idx = kw.cursor ?? 0;
      const id = ids[idx];
      callSeam(ctx.session, 'keywordConfirm', idx, id);
      openDsc(id, !!kw.inGame, kw); // READ-at-OPEN (selectKeyword @0x6ae6c)
      return 'confirm';
    }
    // Cursor keys: pressUDLRKey = keyUpDownRowNoLoop @0x777fc (CLAMPS, no
    // wrap) + keyLeftRight @0x77378. Both the host names and the native
    // numeric codes route here (tab-mode _keyWordTab!=0 is a key-driven-device
    // path and is NOT modeled — touch phones keep grid mode).
    if (key === 'up' || key === 'down' || key === 'left' || key === 'right'
      || key === -1 || key === -2 || key === -3 || key === -4
      || key === 0x32 || key === 0x34 || key === 0x36 || key === 0x38) {
      const next = keywordKeyOutcome(key, kw.cursor ?? 0, kw.ids.length);
      if (next !== (kw.cursor ?? 0)) callSeam(ctx.session, 'keywordMove', next);
      return `move:${next}`;
    }
    return null;
  }

  return Object.freeze({
    surface: 'keyword',
    mount(options = {}) {
      state.mounted = true;
      if (Number.isInteger(options.cursor)) state.cursor = options.cursor;
      if (options.mode) state.mode = options.mode;
      publish('rop3Keyword', kwState() ? 'open' : 'closed');
      return true;
    },
    tick() { return 0; }, // no timers on the list surface
    paint() {
      if (!state.mounted) return null;
      const kw = kwState();
      publish('rop3Keyword', kw ? 'open' : 'closed');
      if (!kw) { publish('rop3KeywordSel', ''); return null; }
      publish('rop3KeywordSel', String(kw.cursor ?? 0));
      publish('rop3KeywordTab', String(kw.category ?? 0));
      const built = planFor(kw);
      if (built.plan) {
        const win = built.plan.window;
        publish('rop3KeywordPaint', jsonCap({
          kind: 'rop3-keyword', page: win.page, pages: win.pages, start: win.start,
          cells: win.cells.map((c) => ({ global: c.global, id: c.id })),
        }, 2000));
      } else {
        publish('rop3KeywordPaint', '');
      }
      return null;
    },
    handlePointer,
    handleClientPointer: clientPointer(ctx, (lx, ly) => {
      // Client points resolve through the same live geometry the plan uses:
      // derive the page-relative cell under (lx,ly), then answer as an act.
      const kw = kwState();
      if (!kw) return null;
      const halves = deviceHalves();
      if (!halves) return 'no-device-size';
      const acts = actsFor(kw);
      const cursor = kw.cursor ?? 0;
      const start = Math.floor(cursor / ROP3_KEYWORD.perPage) * ROP3_KEYWORD.perPage;
      const { x0, y0 } = keywordGridOrigin(halves.CX, halves.CY, { inGame: !!kw.inGame });
      const g = ROP3_KEYWORD.grid;
      for (let cellIdx = 0; cellIdx < ROP3_KEYWORD.perPage; cellIdx += 1) {
        const global = start + cellIdx;
        if (global >= kw.ids.length) break;
        const pos = keywordCellXY(halves.CX, halves.CY, {
          inGame: !!kw.inGame, cellIdx, jx: kw.jx ?? null, jy: kw.jy ?? null,
        });
        void x0; void y0;
        // Hit zone: one pitch box per cell (origin +27/+30 strides).
        if (lx >= pos.x && lx < pos.x + g.xPitch && ly >= pos.y && ly < pos.y + g.yPitch) {
          return handlePointer(acts.cell0 + cellIdx);
        }
      }
      return 'none';
    }),
    handleKey,
    /* ---------------- KeywordDscMenu detail arms (@0x6ab08) ---------------- */
    /** OPEN (or re-open on -3/-4 paging): selectKeyword side effect — the
     *  sw==2 READ mark happens HERE, never on tap/close (bl @0x6ae6c). */
    dscOpen(id) {
      if (!state.mounted || !Number.isInteger(id)) return null;
      const kw = kwState();
      const inGame = state.dsc ? state.dsc.inGame : !!(kw && kw.inGame);
      return { ...openDsc(id, inGame, kw ?? {}), getSwitch: undefined };
    },
    dscState() {
      if (!state.dsc) return null;
      const { id, inGame, isKeyImgShow, page } = state.dsc;
      return { id, inGame, isKeyImgShow, page };
    },
    /** act -> table result; unlisted acts are the DEFAULT jump slot
     *  (initTouchPoint tail) — they do NOT close the detail. */
    dscHandlePointer(act) {
      if (!state.mounted || !state.dsc) return null;
      if (!Number.isInteger(act)) return null;
      const d = state.dsc;
      const out = keywordDscTapOutcome(act, { inGame: d.inGame, isKeyImgShow: d.isKeyImgShow, page: d.page });
      publish('rop3KeywordDsc', `tap:${act}:${out.kind}${out.key === undefined ? '' : `:${out.key}`}`);
      if (out.kind === 'none' || out.kind === 'ignored') return out.kind;
      if (out.key === -16) {
        // Genuine porting bug (all modes): KeywordDscMenu_KeyPressed(-16)
        // @0x6cac0-@0x6caf4 first closes ONLY the close-up overlay
        // (@0x6aba8 stuSetPage(base)); a second -16 returns to the list.
        if (d.isKeyImgShow) {
          d.isKeyImgShow = false;
          const pages = d.inGame ? ROP3_KEYWORD_DSC_PAGES.inGame : ROP3_KEYWORD_DSC_PAGES.outGame;
          d.page = pages.base;
          callSeam(ctx.session, 'keywordDscImage', d.id);
          return 'image';
        }
        state.dsc = null;
        publish('rop3KeywordDsc', `closed:${d.id}`);
        callSeam(ctx.session, 'keywordBack'); // -16 -> KeywordMenu_OnMsgOpen @0x6cbac
        return 'back';
      }
      if (out.key === 0x30) {
        // KeyProc toggles _isKeyImgShow first; the page swap only follows it.
        d.isKeyImgShow = !d.isKeyImgShow;
        const pages = d.inGame ? ROP3_KEYWORD_DSC_PAGES.inGame : ROP3_KEYWORD_DSC_PAGES.outGame;
        d.page = d.isKeyImgShow ? pages.closeUp : pages.base;
        callSeam(ctx.session, 'keywordDscImage', d.id);
        return 'image';
      }
      if (out.setPage !== null && out.setPage !== undefined) d.page = out.setPage;
      callSeam(ctx.session, 'keywordDscKey', out.key, d.id);
      return `key:${out.key}`;
    },
    /** Detail draw plan over the live device halves + the open state. */
    dscDrawPlan(extra = {}) {
      if (!state.dsc) return null;
      const halves = deviceHalves();
      if (!halves) {
        publish('rop3KeywordError', 'rop3 keyword: no-device-size (ctx.deviceSize() must supply live {CX,CY} at paint time)');
        return null;
      }
      const kw = kwState();
      const texts = kw?.texts
        ?? (typeof ctx.texts === 'function' ? ctx.texts : null)
        ?? (typeof ctx.session?.texts === 'function' ? (...args) => ctx.session.texts(...args) : null)
        ?? bankTextReader(ctx.content);
      const dscFn = kw?.dscOf
        ?? (typeof ctx.getKeywordDsc === 'function' ? ctx.getKeywordDsc : null)
        ?? (typeof ctx.session?.keywordDsc === 'function' ? (id) => ctx.session.keywordDsc(id) : null)
        ?? (ctx.catalogs ? (id) => getKeywordDsc(ctx.catalogs, id) : null);
      return describeKeywordDscDraw({
        CX: halves.CX, CY: halves.CY,
        inGame: state.dsc.inGame, keywordId: state.dsc.id,
        isKeyImgShow: state.dsc.isKeyImgShow,
        getSwitchKeyword: kw?.getSwitch ?? null, texts, getKeywordSubject: kw?.subjectOf ?? null,
        getKeywordDsc: dscFn,
        ...extra,
      });
    },
    dismiss() { // KeyClear semantics: out -> CollMain_OnMsgOpen, in -> DetailMenu_Close
      if (!state.mounted || (!kwState() && !state.dsc)) return false;
      const wasDsc = !!state.dsc;
      state.dsc = null;
      callSeam(ctx.session, 'keywordBack');
      publish('rop3KeywordTap', wasDsc ? 'dismiss-detail' : 'dismiss');
      return true;
    },
    unmount() { state.mounted = false; state.dsc = null; publish('rop3Keyword', 'closed'); return true; },
    status() {
      const kw = kwState();
      return {
        mounted: state.mounted,
        open: !!kw,
        total: kw ? kw.ids.length : 0,
        cursor: kw?.cursor ?? null,
        category: kw?.category ?? null,
        mode: state.mode ?? (kw?.inGame ? 'in-game' : 'out-of-game'),
        lastTap: state.lastTap,
        dsc: state.dsc ? { id: state.dsc.id, inGame: state.dsc.inGame, isKeyImgShow: state.dsc.isKeyImgShow, page: state.dsc.page } : null,
      };
    },
    // Pure-state mirrors for the headless harness:
    list() {
      const kw = kwState();
      return kw ? keywordWindow(kw.ids, kw.cursor ?? 0) : null;
    },
    drawPlan() { const kw = kwState(); return kw ? planFor(kw) : null; },
    paintMarkers(sink) {
      const kw = kwState();
      if (!kw) return null;
      const built = planFor(kw);
      if (!built.plan) return built;
      return { audit: paintKeywordPlan(sink, built.plan) };
    },
  });
}

export { ROP3_KEYWORD, ROP3_KEYWORD_ACTS, ROP3_KEYWORD_DSC_ACTS };
