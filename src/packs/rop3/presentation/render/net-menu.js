// @ts-check
/* GAME-PACK 3 (RoP3) NetMenu — the 44-state network menu element + the
 *  deterministic offline connect/error/timeout/denied machine.
 *
 *  Pure (no DOM, no I/O, no timers): every function below is a hand-decoded
 *  decision table over guest3.arm32 (= v6 APK assets/guest/libroomofprey3.arm32).
 *  The host (SB-19 wiring) owns the guest globals; this module mutates the
 *  passed state object in place (optmenu.js style) and returns a frozen outcome
 *  descriptor the host executes. Call traces use the native callee names.
 *
 *  Native framing (all re-read this batch, jump tables PC+8):
 *  - NetMenu_changeNetState @0x825f4 (r0=init flag, r1=state): prologue paper
 *    0x12 (state 1) / 0x11 (else) + menuB[0]=0 @0x82628; state 1 additionally
 *    zeroes MainFrame_Get()+[0xB20] @0x82700; first dispatch `cmp r5,#0x2b /
 *    addls` @0x8262c; page states share the CMEff(0,1)+menuA[0]=1 prologue
 *    @0x827bc and the second dispatch `cmp r5,#0x25` @0x827d8; every arm ends
 *    at the store+SetElementFunc tail @0x82718 (out-of-range states store too).
 *  - NetMenu_init @0x82574 (r0!=0 arm): Text_loadText(8,'t/T_NET' @0xa0810),
 *    (10,'t/T_CASH' @0xa0298), (6,'t/T_SKL' @0xa02e0); menuA[0]=1;
 *    GM_LoadImage(.,'i/IMG_WON' @0xa0818).
 *  - NetMenu_KeyPressed @0x82e1c: `cmp r3,#0x2b / addls` @0x82e40; 31 acting
 *    states, 13 pop-pc ignores (1,15,17,18,19,25-29,34,36,39 — see table).
 *  - NetMenu_Render @0x81808: drawDefaultBg always; paper-mot gate
 *    `(mot-0x11)<=1` @0x81828 (mots 17/18 pass); connType dispatch @0x81848
 *    (6->surveyTitle, 3/7->gbm title-skip, else mainTitle + 0..5 header texts);
 *    44-state draw dispatch @0x81900.
 *  - NetMenu_checkTouchPoint @0x80aa4: u16 act codes; 44-state dispatch
 *    @0x80acc; act window 0x3a98..0x3a9e; ignore tail = MainFrame_initTouchPoint.
 *  - NetMenu_KeyClear @0x82d00: dispatch on STATE (cmp #0x18): 0/2/16 ->
 *    connType sub-dispatch (cmp #8 @0x82da4); 24 -> keyClearDenied; every other
 *    state (incl. 32/38/40-43) -> ignore.
 *  - NetMenu_keyClearDenied @0x82500: freeRes ALWAYS, then deniedBack routing
 *    0->StartMenu(0) 1->CommMenu(0) 2->MainMenu(0) exactly-3->OptMainMenu(0),
 *    anything else (incl. >3) falls to @0x82524 = ignore.
 *  - Offline machine: Network_Connect @0x7fe1c tolerates MX returns
 *    {0,-7,-10,-0x13} else Close; Network_netConnectCB @0x7f970 (entry r0!=0 ->
 *    Error; MX_netSocketConnect ret >=0/-7/-0x13 -> ok else Error);
 *    Network_Error @0x7f740 (serverType low-byte==4 -> state 23 else 2, then
 *    MyTimer_setFrameRateMenu + Close); Network_checkConnTime @0x7fca0 (idle
 *    sentinel lo==hi==0xFFFFFFFF -> none; elapsed>50000ms -> state==1 ? Error
 *    : DSP_Close + state 43); Network_Close @0x7f6c8 (MX_netClose + timer=-1 +
 *    flag=0); NetMenu_HideNotify @0x80ccc (connType 4/5 -> none, flag==0 ->
 *    none, else Error).
 *  - CollMain_drawEvtAllertCash @0x8d244 has exactly ONE caller: the state-12
 *    render sub-dispatch @0x82150, taken when s8(getSelIdx()) is 0 or 4
 *    (verified `xref` = 1 this batch).
 *
 *  Two KeyPressed arms compare r2 against what look like magic words, but
 *  the prologue overwrites r2 first (`ldrb r2,[state]; lsl r2,#24` @0x82e34,
 *  so r2 = state<<24 at every arm): `cmp r2,#0x17000000` @0x831e8 means
 *  state==23 (the SMS counter bump), and `cmp r2,#0x21000000` @0x83250 means
 *  state==33 (the DSP-busy input gate; state 31 never matches). No caller
 *  value is involved — both tests derive from the state byte alone.
 */

import { ROP3_KEYS } from '../ui/frames.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';
import { rop3NetErrorOutcome } from '../../domain/net-errors.js';

/* ============================== constants =============================== */

/* NetMenu state domain: 0..43 (`cmp r5,#0x2b` @0x8262c). */
export const ROP3_NET_STATE_COUNT = 44;
export const ROP3_NET_STATE_MAX = 0x2b;

/* Text banks NetMenu_init @0x82574 loads (bank -> record @0x8f49c). */
export const ROP3_NET_TEXT_BANKS = Object.freeze({ 8: 't/T_NET', 10: 't/T_CASH', 6: 't/T_SKL' });
/** t/T_NET record identity (VFS manifest idx 1401, 342 B, 12 entries). */
export const ROP3_NET_T_NET = Object.freeze({
  record: 't/T_NET',
  bank: 8,
  recordIndex: 1401,
  size: 342,
  sha256: 'f5c75ae986a90a2242ae2b332f4604589f0888871b5629a8044702b4483a6747',
  count: 12,
});
/* Image NetMenu_init loads (GM_LoadImage @0x5c6ec, name @0xa0818). */
export const ROP3_NET_IMAGE = 'i/IMG_WON';

/* The 10 stuSetPage @0x90154 sites: state -> td page (20 takes page 0). */
export const ROP3_NET_PAGE_BY_STATE = Object.freeze({
  0: 0x1e, 5: 0x26, 6: 0x29, 7: 0x2a, 9: 0x21, 10: 0x22, 11: 0x23,
  20: 0, 30: 0x2d, 31: 0x2e, 33: 0x2e, 37: 0x2e,
});

/* Offline machine states + the 50 s timeout (0xc300+0x50 @0x7fd14). */
export const ROP3_NET_DENIED_STATE = 24;
export const ROP3_NET_TIMEOUT_STATE = 43;
export const ROP3_NET_TIMEOUT_MS = 50000;
/* checkConnTime idle sentinel: the 64-bit start word is -1/-1 (Close writes
 *  it via `strd r0=-1,r1=-1` @0x7f6ec; the reader tests `cmn #1` @0x7fcb8). */
export const ROP3_NET_TIMER_IDLE = 0xffffffff;

/* State-gated KeyPressed sub-tests (r2 = state<<24 @0x82e34; see header):
 *  the 21/22/23 arm bumps the SMS counter only in state 23 (@0x831e8), and
 *  the 31/33 arm applies the dspFlag busy gate only in state 33 (@0x83250). */
export const ROP3_NET_SMS_COUNTER_STATE = 23;
export const ROP3_NET_DSP_BUSY_STATE = 33;

/* Touch act window (checkTouchPoint @0x80aa4 arms). */
export const ROP3_NET_ACT = Object.freeze({ cancel: 0x3a98, row0: 0x3a99, rowLast: 0x3a9e });

/* KeyPressed ignore states (pop-pc @0x82f04; every other state acts). */
export const ROP3_NET_KEY_IGNORE = Object.freeze([1, 15, 17, 18, 19, 25, 26, 27, 28, 29, 34, 36, 39]);
/* Touch ignore states (initTouchPoint tail @0x80bd0). */
export const ROP3_NET_TOUCH_IGNORE = Object.freeze([1, 15, 17, 18, 19, 25, 26, 27, 28, 29, 34, 36, 39]);
/* Touch states that synthesize OK (-5) on ANY tap (@0x80c00). */
export const ROP3_NET_TOUCH_OK = Object.freeze([2, 8, 12, 13, 14, 16, 21, 22, 23, 24, 32, 35, 38, 40, 41, 42, 43]);
/* Touch states with the menu toggle/OK mirror (@0x80c68 + @0x80ba8/@0x80ca4). */
export const ROP3_NET_TOUCH_MENU = Object.freeze([0, 6, 7, 9, 10, 11, 31, 33, 37]);

const s8 = (/** @type {any} */ v) => ((v << 24) >> 24);
const u8 = (/** @type {any} */ v) => (v & 0xff);
const u16 = (/** @type {any} */ v) => (v & 0xffff);
const isOk = (/** @type {any} */ key) => key === ROP3_KEYS.OK || key === ROP3_KEYS.OK_ALT; // -5 / 0x35
const isCancel = (/** @type {any} */ key) => key === ROP3_KEYS.CANCEL; // -16

/* ================================ state ================================= */

/** The NetMenu-relevant guest globals. menuSel/dspFlag/surveyRow/surveyAnswer/
 *  smsCounter are the menu bytes the key/touch arms read; deniedBack routes
 *  keyClearDenied; loadFlag is goMainMenu's [0xC40] deferral byte. */
export function createNetMenu(/** @type {any} */ {
  state = 0, connType = 0, menuSel = 0, dspFlag = 0,
  surveyAnswer = 0, surveyRow = 0, smsCounter = 0, deniedBack = 0, loadFlag = 0,
} = {}) {
  return {
    state: s8(state), connType: s8(connType),
    menuSel: u8(menuSel), dspFlag: u8(dspFlag),
    surveyAnswer: s8(surveyAnswer), surveyRow: (surveyRow << 16) >> 16,
    smsCounter: u8(smsCounter), deniedBack: s8(deniedBack), loadFlag: u8(loadFlag),
  };
}

/* ============================ changeNetState ============================= */

const PAGE_ARM = new Set([0, 6, 7, 9, 10, 11, 31, 33, 37]); // -> @0x827bc
const POINT_ARM = new Set([3, 4, 32, 35, 38, 40, 41, 42, 43]); // -> @0x8272c

/* The state arms of rop3NetChangeState as flat early returns (the arms are
 *  mutually exclusive, so no else-if ladder is needed); returns the page. */
function netStateArm(/** @type {any} */ st, /** @type {any} */ state, /** @type {any} */ calls) {
  if (state === 1) { // @0x82700: MainFrame_Get word-zero + [0xB20]=0
    calls.push(['MainFrame_GetZero'], ['NetMenu_ClearConnWord']);
    return null;
  }
  if (state === 5) { // @0x8273c
    calls.push(['MenuFrame_changeCMCursorEff', 0, 0x0f], ['MenuFrame_changeCMCursorEff', 1, 0x11]);
    return 0x26;
  }
  if (state === 20) { // @0x82760
    calls.push(['GameMenu_setPaperClrState', 1], ['GameMenu_changePaperState', 0x0f],
      ['MenuFrame_changeCMCursorEff', 0, 1]);
    st.menuSel = 1; // strb r2=1,[[0xB30]] @0x8278c
    return 0;
  }
  if (state === 30) return 0x2d; // @0x82798
  if (state === 36) { // @0x827a4
    calls.push(['GameMenu_changePaperState', 0x0f], ['DSP_setType', 1], ['DSP_Connect']);
    return null;
  }
  if (PAGE_ARM.has(state)) { // @0x827bc + second dispatch @0x827d8
    calls.push(['MenuFrame_changeCMCursorEff', 0, 1]);
    st.menuSel = 1; // strb r2=1,[[0xB30]] @0x827d4
    return (/** @type {any} */ (ROP3_NET_PAGE_BY_STATE))[state];
  }
  if (POINT_ARM.has(state)) { // @0x8272c
    calls.push(['MainFrame_ElementPointXY']);
  }
  return null;
}

/* NetMenu_changeNetState @0x825f4 as a host call trace. Mutates `st.state`
 *  (strb @0x82720) plus the documented menu bytes; returns the frozen
 *  `{ page|null, calls }` descriptor. `init` = the r0!=0 NetMenu_init arm. */
export function rop3NetChangeState(/** @type {any} */ st, /** @type {any} */ to, /** @type {any} */ { init = false } = {}) {
  /** @type {any[]} */ const calls = [];
  const state = s8(to);
  if (init) {
    calls.push(['Text_loadText', 8, 't/T_NET'], ['Text_loadText', 10, 't/T_CASH'],
      ['Text_loadText', 6, 't/T_SKL'], ['GM_LoadImage', ROP3_NET_IMAGE]);
    st.menuSel = 1; // strb r2=1,[menuA] @0x825cc
  }
  // Prologue: paper 0x12 for state 1, 0x11 otherwise; menuB[0]=0 always.
  calls.push(['GameMenu_changePaperState', state === 1 ? 0x12 : 0x11]);
  st.dspFlag = 0; // strb r2=0,[[0x96C]] @0x82628/@0x826fc
  const page = netStateArm(st, state, calls);
  if (page !== null) calls.push(['stuSetPage', page]);
  st.state = state; // strb r5 @0x82720 (also for out-of-range states)
  calls.push(['NetMenu_SetElementFunc']); // b @0x80d10 via the @0x82728 tail
  return Object.freeze({ page, calls: Object.freeze(calls.map((/** @type {any} */ c) => Object.freeze(c))) });
}

/* ============================ KeyYesNo gate ============================== */

/* MainMenu_KeyYesNoLR @0x6f4a0 verbatim: -4/-3/0x34/0x36 toggle menu[0]
 *  (0->1, anything else->0) + changeCMCursorEff(0,0) and consume (return 1);
 *  every other key returns 0. Mutates `st.menuSel` when consumed. */
export function rop3NetKeyYesNoLR(/** @type {any} */ st, /** @type {any} */ key) {
  const lr = key === -4 || key === -3 || key === 0x34 || key === 0x36;
  if (!lr) return Object.freeze({ consumed: false, menuSel: st.menuSel, calls: Object.freeze([]) });
  st.menuSel = st.menuSel === 0 ? 1 : 0; // ldrb/cmp/movne/moveq/strb @0x6f4d0
  const calls = Object.freeze([Object.freeze(['MenuFrame_changeCMCursorEff', 0, 0])]);
  return Object.freeze({ consumed: true, menuSel: st.menuSel, calls });
}

/* ============================ KeyPressed ================================= */

const freezeCalls = (/** @type {any} */ calls) => Object.freeze(calls.map((/** @type {any} */ c) => Object.freeze(c)));
const BGM_RELOAD = [['SM_getPlayBgIdx'], ['SM_loadBgSoundClip'], ['SM_PlayBg', 1]];
const ignore = () => Object.freeze({ kind: 'ignore', calls: Object.freeze([]) });

function gotoOutcome(/** @type {any} */ target, /** @type {any} */ arg, /** @type {any} */ calls) {
  return Object.freeze({ kind: 'goto', target, arg, calls: freezeCalls(calls) });
}
function stateOutcome(/** @type {any} */ to, /** @type {any} */ calls) {
  return Object.freeze({ kind: 'state', to, calls: freezeCalls(calls) });
}

/* Shared goMainMenu(r0) @0x824a4: loadFlag!=0 -> setLoadWhat(5), else
 *  freeRes + MainMenu_OnMsgOpen(r0). */
function goMainMenu(/** @type {any} */ st, /** @type {any} */ arg) {
  if (st.loadFlag !== 0) return gotoOutcome('LoadFrame_setLoadWhat', 5, []);
  return gotoOutcome('MainMenu', arg, [['NetMenu_freeRes']]);
}
const goCashMenu = () => gotoOutcome('CashMain', 0, [['NetMenu_freeRes']]); // @0x82490
const goCommMenu = () => gotoOutcome('CommMenu', 0, [['NetMenu_freeRes']]); // @0x824ec
const dspClear = (/** @type {any} */ st, /** @type {any} */ policy = null) => {
  if (applyRoP3Patch(policy, 'ROP3-B25', 'netmenu:dspClearBgmReload', { state: st.state })) {
    return gotoOutcome('OptMainMenu', 0, [...BGM_RELOAD, ['NetMenu_freeRes']]); // @0x82468
  }
  return gotoOutcome('OptMainMenu', 0, [['NetMenu_freeRes']]); // @0x82468
};

/* NetMenu_KeyClear @0x82d00: dispatch on STATE. Mutates nothing; the
 *  state-24 arm delegates to keyClearDenied (which frees). */
export function rop3NetKeyClear(/** @type {any} */ st) {
  const state = s8(st.state);
  if (state === 24) return rop3NetKeyClearDenied(st);
  if (state === 0 || state === 2 || state === 16) {
    const ct = s8(st.connType);
    if (ct === 0 || ct === 1) return gotoOutcome('RankMain', 0, [['NetMenu_freeRes']]); // @0x82e00
    if (ct === 3) return goMainMenu(st, 1); // @0x82df4
    if (ct === 4 || ct === 5) return goCommMenu(); // @0x82dec
    if (ct === 6) return goMainMenu(st, 0); // @0x82de0
    if (ct === 8) return stateOutcome(5, [['NetMenu_changeNetState', 0, 5]]); // @0x82dd0
    return ignore(); // ct 2, 7, >8, <0 -> @0x82d88
  }
  return ignore(); // every other state (incl. 32/38/40-43) falls to @0x82d20
}

/* NetMenu_keyClearDenied @0x82500: freeRes ALWAYS, then the deniedBack
 *  table (exactly-3 -> OptMain; anything else incl. >3 -> ignore). */
export function rop3NetKeyClearDenied(/** @type {any} */ st) {
  const calls = [['NetMenu_freeRes']]; // bl @0x82434, before the dispatch
  const v = s8(st.deniedBack);
  if (v === 0) return gotoOutcome('StartMenu', 0, calls);
  if (v === 1) return gotoOutcome('CommMenu', 0, calls);
  if (v === 2) return gotoOutcome('MainMenu', 0, calls);
  if (v === 3) return gotoOutcome('OptMainMenu', 0, calls);
  return Object.freeze({ kind: 'ignore', calls: freezeCalls(calls) }); // @0x82524
}

/** NetMenu_KeyPressed state groups dispatched by rop3NetKey below: each
 *  helper owns one compact contiguous-by-set group (switch cases verbatim). */
const ROP3_NET_EARLY_KEY_STATES = new Set([0, 2, 3, 4, 16]);
const ROP3_NET_SURVEY_KEY_STATES = new Set([5, 6, 7, 8]);
const ROP3_NET_RESULT_KEY_STATES = new Set([9, 10, 11, 12, 13, 14]);
const ROP3_NET_SMS_KEY_STATES = new Set([20, 21, 22, 23, 24]);
const ROP3_NET_SHOP_KEY_STATES = new Set([30, 31, 33]);

function rop3NetKeyEarlyStates(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ state) {
  const out = (/** @type {any} */ kind, /** @type {any} */ extra = {}) => Object.freeze({ kind, ...extra });
  switch (state) {
    case 0: { // @0x82f14
      const g = rop3NetKeyYesNoLR(st, key);
      if (g.consumed) return out('yesno', { menuSel: st.menuSel, calls: g.calls });
      if (!isOk(key)) {
        if (!isCancel(key)) return ignore();
        return rop3NetKeyClear(st); // cancel -> @0x83224 tail
      }
      if (st.menuSel === 0) return rop3NetKeyClear(st); // @0x82f40
      const ct = s8(st.connType);
      if (ct === 0) {
        return out('connect', {
          serverType: 0,
          calls: freezeCalls([['Network_setRankType', 0], ['Network_Connect', 0]]),
        });
      }
      if (ct === 1) {
        return out('connect', {
          serverType: 0,
          calls: freezeCalls([['Network_setRankType', 1], ['Network_Connect', 0]]),
        }); // @0x833e0 (r7==0: Connect(0))
      }
      return ignore();
    }
    case 2: // @0x82fc8 (shared with 16)
    case 16: {
      if (!isOk(key)) return ignore(); // no cancel arm
      const ct = u8(st.connType);
      if (ct > 8) return ignore(); // u8 cmp @0x82fe0
      // (1<<ct) & ~0xb4 & 0x1ff: ct 0/1/3/6/8 -> KeyClear; ct 2 -> Cash; else ignore.
      const bit = 1 << ct;
      if ((bit & ~0xb4 & 0x1ff) !== 0) return rop3NetKeyClear(st);
      if ((bit & 4) !== 0) return goCashMenu();
      return ignore();
    }
    case 3: // @0x82efc (shared with 4)
    case 4: {
      if (!isCancel(key)) return ignore();
      return gotoOutcome('RankMain', 0, [['NetMenu_freeRes']]); // @0x83348
    }
    default:
      return ignore();
  }
}

function rop3NetKeySurveyStates(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ state) {
  const out = (/** @type {any} */ kind, /** @type {any} */ extra = {}) => Object.freeze({ kind, ...extra });
  switch (state) {
    case 5: { // @0x83018: SurveyQ answer select
      if (isCancel(key)) {
        return out('rowtail', {
          calls: freezeCalls([...BGM_RELOAD, ['NetMenu_goMainMenu', 0]]),
          rowMenu: 'survey',
        }); // @0x833b8 + shared @0x83304 tail
      }
      if (isOk(key)) {
        if (st.surveyAnswer === 5) return out('rowtail', { calls: freezeCalls([]), rowMenu: 'survey' });
        if (st.surveyRow === st.surveyAnswer) {
          return out('rowtail', {
            calls: freezeCalls([['SurveyQ_OnMsgOpen', 1]]),
            rowMenu: 'survey',
          }); // @0x83054
        }
        return out('rowtail', { calls: freezeCalls([]), rowMenu: 'survey' });
      }
      // keyUpDownRow; nonzero -> swallow, else keyLeftRight (@0x83304).
      return out('rowmove', { menu: 'survey', key });
    }
    case 6: // @0x83060 (shared with 7)
    case 7: {
      const g = rop3NetKeyYesNoLR(st, key);
      if (g.consumed) return out('yesno', { menuSel: st.menuSel, calls: g.calls });
      if (!isOk(key)) {
        if (!isCancel(key)) return ignore();
        return stateOutcome(5, [...BGM_RELOAD, ['NetMenu_changeNetState', 0, 5]]); // @0x83358
      }
      if (st.menuSel === 0) {
        return stateOutcome(5, [...BGM_RELOAD, ['NetMenu_changeNetState', 0, 5]]); // @0x83420
      }
      // @0x83098 re-reads the STATE byte ([r4+r6], r6 = 0x6c8 slot): state 6
      // advances to 7, state 7 connects — independent of connType.
      if (state === 6) return stateOutcome(7, [['NetMenu_changeNetState', 0, 7]]); // @0x83414
      st.connType = 8;
      return out('connect', {
        serverType: 0,
        calls: freezeCalls([['NetMenu_setConnType', 8], ['Network_setRankType', 2], ['Network_Connect', 0]]),
      });
    }
    case 8: { // @0x830c4: BGM reload always, then goMainMenu(0)
      if (!isOk(key) && !isCancel(key)) return ignore();
      if (st.loadFlag !== 0) return gotoOutcome('LoadFrame_setLoadWhat', 5, [...BGM_RELOAD]);
      return gotoOutcome('MainMenu', 0, [...BGM_RELOAD, ['NetMenu_freeRes']]);
    }
    default:
      return ignore();
  }
}

function rop3NetKeyResultAndPromptStates(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ state, /** @type {any} */ selIdx) {
  const out = (/** @type {any} */ kind, /** @type {any} */ extra = {}) => Object.freeze({ kind, ...extra });
  switch (state) {
    case 9: // @0x830fc (shared with 10/11)
    case 10:
    case 11: {
      const g = rop3NetKeyYesNoLR(st, key);
      if (g.consumed) return out('yesno', { menuSel: st.menuSel, calls: g.calls });
      if (!isOk(key)) {
        if (!isCancel(key)) return ignore();
        return goCashMenu(); // @0x83388 -> @0x83010
      }
      if (st.menuSel === 0) return goCashMenu();
      if (state === 9) return stateOutcome(10, [['NetMenu_changeNetState', 0, 10]]); // @0x83454
      if (state === 10) return stateOutcome(11, [['NetMenu_changeNetState', 0, 11]]); // @0x83448
      return out('connect', { serverType: 1, calls: freezeCalls([['Network_Connect', 1]]) });
    }
    case 12: // @0x83150 (shared with 13/14)
    case 13:
    case 14: {
      if (!isOk(key) && !isCancel(key)) return ignore();
      const sel = u8(selIdx); // CashMain_getSelIdx & 0xff @0x83164
      if (state === 13) {
        return sel === 3 ? goCashMenu() // @0x833a0
          : stateOutcome(14, [['NetMenu_changeNetState', 0, 14]]);
      }
      if (state === 14) return goCashMenu();
      return sel <= 2 ? goCashMenu() // bls @0x83190
        : stateOutcome(13, [['NetMenu_changeNetState', 0, 13]]);
    }
    default:
      return ignore();
  }
}

function rop3NetKeySmsStates(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ state) {
  const out = (/** @type {any} */ kind, /** @type {any} */ extra = {}) => Object.freeze({ kind, ...extra });
  switch (state) {
    case 20: { // @0x831a4: SMS consent confirm (OK only — no cancel arm)
      const g = rop3NetKeyYesNoLR(st, key);
      if (g.consumed) return out('yesno', { menuSel: st.menuSel, calls: g.calls });
      if (!isOk(key)) return ignore(); // @0x831c4
      return out('connect', {
        serverType: 4,
        calls: freezeCalls([['Network_setSmsAccept', st.menuSel], ['Network_Connect', 4]]),
      });
    }
    case 21: // @0x831dc (shared with 22/23)
    case 22:
    case 23: {
      if (!isOk(key)) return ignore();
      // r2 = state<<24: only state 23 matches 0x17000000 (@0x831e8).
      if (state === ROP3_NET_SMS_COUNTER_STATE) st.smsCounter = u8(st.smsCounter + 1); // @0x831f0
      return gotoOutcome('MainMenu', 1, [['GameData_saveType', 4], ['NetMenu_goMainMenu', 1]]);
    }
    case 24: { // @0x83218
      if (!isOk(key) && !isCancel(key)) return ignore();
      return rop3NetKeyClear(st); // -> keyClearDenied
    }
    default:
      return ignore();
  }
}

function rop3NetKeyShopStates(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ state, /** @type {any} */ kgExists, /** @type {any} */ policy) {
  const out = (/** @type {any} */ kind, /** @type {any} */ extra = {}) => Object.freeze({ kind, ...extra });
  switch (state) {
    case 30: { // @0x83234: OK={-5,0x31} — 0x35 is NOT OK here
      if (key === ROP3_KEYS.OK || key === 0x31) {
        return kgExists // bl GameData_isExistKGData @0x8332c
          ? stateOutcome(31, [['NetMenu_changeNetState', 0, 31]])
          : stateOutcome(32, [['NetMenu_changeNetState', 0, 32]]);
      }
      if (!isCancel(key)) return ignore();
      return dspClear(st, policy); // @0x83248
    }
    case 31: // @0x83250 (shared with 33)
    case 33: {
      // r2 = state<<24: only state 33 matches 0x21000000, so only state 33
      // applies the dspFlag busy gate (@0x832e8); state 31 always continues.
      if (state === ROP3_NET_DSP_BUSY_STATE && st.dspFlag !== 0) return ignore();
      const g = rop3NetKeyYesNoLR(st, key);
      if (g.consumed) return out('yesno', { menuSel: st.menuSel, calls: g.calls });
      if (!isOk(key)) {
        if (!isCancel(key)) return ignore();
        return dspClear(st, policy); // @0x8327c -> @0x83240
      }
      if (st.menuSel === 0) return dspClear(st, policy); // @0x83288
      if (state === 31) return stateOutcome(33, [['NetMenu_changeNetState', 0, 33]]); // @0x83460
      if (st.dspFlag !== 0) return ignore(); // @0x832a8
      st.dspFlag = 1;
      return out('dsp-connect', {
        calls: freezeCalls([['NetMenu_changeNetState', 0, 34], ['DSP_setType', 0], ['DSP_Connect']]),
      });
    }
    default:
      return ignore();
  }
}

function rop3NetKeyDspNoteStates(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ state) {
  const out = (/** @type {any} */ kind, /** @type {any} */ extra = {}) => Object.freeze({ kind, ...extra });
  switch (state) {
    case 32: // @0x832d0 (shared with 38/41/42/43)
    case 38:
    case 41:
    case 42:
    case 43: {
      if (!isOk(key) && !isCancel(key)) return ignore();
      return goMainMenu(st, 1); // @0x8320c
    }
    case 35: // @0x82f08 (shared with 40): ANY key exits
    case 40: {
      return out('exit', { code: 0x1b, calls: freezeCalls([['MC_knlExit', 0x1b]]) }); // b @0x969e0
    }
    case 37: { // @0x82f68
      if (st.dspFlag !== 0) return ignore();
      const g = rop3NetKeyYesNoLR(st, key);
      if (g.consumed) return out('yesno', { menuSel: st.menuSel, calls: g.calls });
      if (!isOk(key)) {
        if (!isCancel(key)) return ignore();
        return gotoOutcome('MainMenu', 1, [['DSP_Close'], ['NetMenu_goMainMenu', 1]]); // @0x833fc
      }
      if (st.menuSel === 0) {
        return gotoOutcome('MainMenu', 1, [['DSP_Close'], ['NetMenu_goMainMenu', 1]]); // @0x83404
      }
      if (st.dspFlag !== 0) return ignore();
      st.dspFlag = 1;
      return out('dsp-download', { calls: freezeCalls([['DSP_Download']]) }); // @0x82fc4
    }
    default:
      return ignore();
  }
}

/* NetMenu_KeyPressed @0x82e1c. `selIdx`/`kgExists` feed the
 *  purchase/state-30 arms. Mutates dspFlag/smsCounter/connType/menuSel exactly
 *  where the native arms store. Returns a frozen outcome descriptor. */
export function rop3NetKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { selIdx = 0, kgExists = false, policy = null } = {}) {
  const state = s8(st.state);
  if (ROP3_NET_KEY_IGNORE.includes(state)) return ignore();
  if (ROP3_NET_EARLY_KEY_STATES.has(state)) return rop3NetKeyEarlyStates(st, key, state);
  if (ROP3_NET_SURVEY_KEY_STATES.has(state)) return rop3NetKeySurveyStates(st, key, state);
  if (ROP3_NET_RESULT_KEY_STATES.has(state)) return rop3NetKeyResultAndPromptStates(st, key, state, selIdx);
  if (ROP3_NET_SMS_KEY_STATES.has(state)) return rop3NetKeySmsStates(st, key, state);
  if (ROP3_NET_SHOP_KEY_STATES.has(state)) return rop3NetKeyShopStates(st, key, state, kgExists, policy);
  return rop3NetKeyDspNoteStates(st, key, state);
}

/* ============================ checkTouchPoint ============================ */

// The mirrored Yes/No tap pair (@0x80ba8 vs @0x80ca4): the 0x3a99-side OKs on
// menuSel==0, the 0x3a98-side toggles on menuSel==0 (and OKs on >=1).
function toggleOrOk(/** @type {any} */ st, /** @type {any} */ primaryIsOk) {
  if (primaryIsOk) {
    if (st.menuSel === 0) return Object.freeze({ kind: 'key', key: ROP3_KEYS.OK });
  } else if (st.menuSel !== 0) {
    return Object.freeze({ kind: 'key', key: ROP3_KEYS.OK });
  }
  const g = rop3NetKeyYesNoLR(st, -3); // mvn r0,#2 @0x80bc8
  return Object.freeze({ kind: 'yesno', menuSel: st.menuSel, calls: g.calls });
}

/* NetMenu_checkTouchPoint @0x80aa4. `act` is the u16 stuGetActCode value.
 *  Returns `{kind:'key',key}` for synthesized keys (-5/-16, dispatched via
 *  MainFrame_KeyPressed), `{kind:'yesno'}` for the toggle (menuSel mutated),
 *  `{kind:'touch-init'}` for the MainFrame_initTouchPoint tail. */
export function rop3NetTouch(/** @type {any} */ st, /** @type {any} */ act) {
  const state = s8(st.state);
  const code = u16(act);
  const touchInit = () => Object.freeze({ kind: 'touch-init', calls: freezeCalls([['MainFrame_initTouchPoint']]) });
  if (ROP3_NET_TOUCH_IGNORE.includes(state)) return touchInit();
  if (ROP3_NET_TOUCH_OK.includes(state)) return Object.freeze({ kind: 'key', key: ROP3_KEYS.OK }); // @0x80c00
  if (state === 3 || state === 4) return Object.freeze({ kind: 'key', key: ROP3_KEYS.CANCEL }); // @0x80c1c
  if (state === 5) { // @0x80c28: rows 0x3a99..0x3a9e select, re-tap confirms
    if (code >= ROP3_NET_ACT.row0 && code <= ROP3_NET_ACT.rowLast) {
      const row = code - ROP3_NET_ACT.row0; // (act+0x67)&0xff @0x80c40
      if (st.surveyRow === row) return Object.freeze({ kind: 'key', key: ROP3_KEYS.OK });
      st.surveyRow = row; // strh @0x80c5c
      return touchInit();
    }
    if (code === ROP3_NET_ACT.cancel) return Object.freeze({ kind: 'key', key: ROP3_KEYS.CANCEL }); // @0x80c0c
    return touchInit();
  }
  if (state === 20) { // @0x80b84
    if (code !== ROP3_NET_ACT.cancel && code !== ROP3_NET_ACT.row0) return touchInit();
    return toggleOrOk(st, code === ROP3_NET_ACT.row0);
  }
  if (state === 30) { // @0x80bd8
    if (code === ROP3_NET_ACT.cancel) return Object.freeze({ kind: 'key', key: ROP3_KEYS.CANCEL });
    if (code === ROP3_NET_ACT.row0) return Object.freeze({ kind: 'key', key: ROP3_KEYS.OK });
    return touchInit();
  }
  if (ROP3_NET_TOUCH_MENU.includes(state)) { // @0x80c68
    if (code === ROP3_NET_ACT.cancel) return Object.freeze({ kind: 'key', key: ROP3_KEYS.CANCEL });
    if (code === ROP3_NET_ACT.row0) return toggleOrOk(st, false); // @0x80ca4 path
    if (code === ROP3_NET_ACT.row0 + 1) return toggleOrOk(st, true); // @0x80ba8 path
    return touchInit();
  }
  return touchInit();
}

/* ================================ Render ================================ */

/* ConnType header texts (bank,id) drawn after MainMenu_drawTitle in the
 *  non-3/6/7 path (@0x819c4/@0x819dc/@0x819d0/@0x819b8/@0x818c0). */
export const ROP3_NET_CONN_HEADER_TEXT = Object.freeze({
  0: Object.freeze([5, 0x19]), // T_MAINM[25]
  1: Object.freeze([5, 0x1a]), // T_MAINM[26]
  2: Object.freeze([6, 1]), // T_SKL[1]
  4: Object.freeze([6, 2]), // T_SKL[2]
  5: Object.freeze([6, 3]), // T_SKL[3]
});

/* Static native strings the render arms draw (decoded CP949, verbatim).
 *  0xA07D0 feeds state 16's OkPop main text (@0x81dd0); 0x9F3E8 is state 11's
 *  sprintf format (@0x81ea0). */
export const ROP3_NET_STR_SHORTAGE = Object.freeze({
  addr: 0xa07d0,
  text: '정보료 상한알 또는 선불 잔액이 부족하여 구매하실 수 없습니다.', // exact CP949 @0xa07d0 (typo 상한알 and 8 spaces are the original's)
});
// state 11's sprintf format (literal @0x822cc = 0xffff8a48 + GOT 0xa6900)
export const ROP3_NET_STR_CASH_FMT = Object.freeze({ addr: 0x9f348, text: '%s' });

const cy = (/** @type {any} */ off) => Object.freeze({ cy: off });
const cx = (/** @type {any} */ off) => Object.freeze({ cx: off });
const okPop = (/** @type {any} */ y1, /** @type {any} */ main, /** @type {any} */ sub = [0, 0x19]) => Object.freeze({
  call: 'MainMenu_drawOkPop', y1: cy(y1), y2: cy(0x54),
  main: Object.freeze(main), sub: Object.freeze(sub),
});
const yesNoPop = (/** @type {any} */ y1, /** @type {any} */ main) => Object.freeze({
  call: 'MainMenu_drawYesNoPop', y1: cy(y1), y2: cy(0x54), opt: 0x29,
  main: Object.freeze(main), yes: Object.freeze([0, 0]), no: Object.freeze([0, 1]), sel: 'menuSel',
});

/* 44-state draw dispatch @0x81900: state -> drawable descriptor. `addr` is
 *  the arm address; `texts` lists the (bank,id) pairs the arm provably loads
 *  (in order); `draw` is the leaf draw call with center-relative geometry
 *  (`{cx:n}`/`{cy:n}` = LCD-center + n); `pre` names an exact sub-draw the
 *  module resolves from `selIdx`/`curSel`; `tail` names the default-arm
 *  repaint decision (inputs `actPending`/`touchState`). */
export const ROP3_NET_DRAW_BY_STATE = Object.freeze({
  0: Object.freeze({ addr: 0x81a94, tag: 'rank-confirm', texts: Object.freeze([[5, 0x28], [0, 0], [0, 1]]), draw: yesNoPop(-8, [5, 0x28]) }),
  1: Object.freeze({
    addr: 0x81b78, tag: 'connecting', checkConnTime: true,
    gbm: Object.freeze({ call: 'Gbm_DrawGbmImg', imgSlot: 0x908, size: 1, x: cx(0), y: cy(-8), style: 0x11 }),
    segs: Object.freeze({ call: 'DM_FillRectRGB', n: 7, x0: cx(-0x25), dx: 0xb, y: cy(0x17), on: 0x39332a, off: 0x706c65 }),
    counter: Object.freeze({ max: 7, reset: 'MainFrame&1' }),
  }),
  2: Object.freeze({ addr: 0x81b28, tag: 'error', texts: Object.freeze([[8, 0], [0, 0x19]]), draw: okPop(9, [8, 0]) }),
  3: Object.freeze({ addr: 0x81b1c, tag: 'rank-list', calls: Object.freeze(['NetMenu_drawRankCommon', 'NetMenu_drawRankDetail']) }),
  4: Object.freeze({ addr: 0x81b1c, tag: 'rank-list', calls: Object.freeze(['NetMenu_drawRankCommon', 'NetMenu_drawRankDetail']) }),
  5: Object.freeze({ addr: 0x81b14, tag: 'survey-answers', calls: Object.freeze(['NetMenu_drawSurveyMenu']) }),
  6: Object.freeze({ addr: 0x81b0c, tag: 'rank-type-confirm', texts: Object.freeze([[5, 0x27], [0, 0], [0, 1]]), draw: yesNoPop(-8, [5, 0x27]) }),
  7: Object.freeze({ addr: 0x81a94, tag: 'rank-confirm', texts: Object.freeze([[5, 0x28], [0, 0], [0, 1]]), draw: yesNoPop(-8, [5, 0x28]) }),
  8: Object.freeze({ addr: 0x81fec, tag: 'mainm-note', texts: Object.freeze([[5, 0x29], [0, 0x19]]), draw: okPop(9, [5, 0x29]) }),
  9: Object.freeze({
    addr: 0x81f88, tag: 'cash-query', texts: Object.freeze([[10, 'curSel'], [0, 0], [0, 1]]),
    flagSlot: 0xc8c, selCall: 'CashMain_getCurSel',
    mainRule: 'flag!=0 && curSel==0 ? (10,31) : (10, s8(curSel)+0x1a)',
    draw: yesNoPop(-0xf, [10, 'curSel']),
  }),
  10: Object.freeze({
    addr: 0x81ff8, tag: 'cash-confirm', texts: Object.freeze([[10, 12], [0, 0], [0, 1]]),
    sprintf: Object.freeze({ fmt: Object.freeze([10, 12]), arg: 's16[cashValue+selIdx*2]' }),
    draw: yesNoPop(-0xf, Object.freeze({ sprintf: true })),
  }),
  11: Object.freeze({
    addr: 0x81e88, tag: 'cash-commit', texts: Object.freeze([[0, 0], [10, 13], [0, 1]]),
    effect: Object.freeze({ call: 'GM_DrawEffect' }),
    sprintf: Object.freeze({ fmt: '%s', arg: Object.freeze([0, 0]) }),
    draw: Object.freeze({
      call: 'MainMenu_drawSKTYesNoPop', y1: cy(-8), y2: cy(0x54), opt: 0x29,
      main: Object.freeze([10, 13]), buf: 'sprintf', no: Object.freeze([0, 1]), sel: 'menuSel',
    }),
  }),
  12: Object.freeze({ addr: 0x81df4, tag: 'purchase-result', pre: 'selidx12', draw: okPop(0x2d, [10, 15]) }),
  13: Object.freeze({ addr: 0x81df4, tag: 'purchase-result', pre: 'selidx13', draw: okPop(0x2d, [10, 15]) }),
  14: Object.freeze({ addr: 0x81df4, tag: 'purchase-result', pre: 'selidx14', draw: okPop(0x2d, [10, 15]) }),
  15: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  16: Object.freeze({ addr: 0x81db0, tag: 'prepaid-shortage', texts: Object.freeze([[0, 0x19]]), draw: okPop(9, Object.freeze({ static: 0xa07d0 })) }),
  17: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  18: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  19: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  20: Object.freeze({ addr: 0x81da4, tag: 'sms-consent', texts: Object.freeze([[8, 1], [0, 0], [0, 1]]), draw: yesNoPop(-8, [8, 1]) }),
  21: Object.freeze({ addr: 0x81d68, tag: 'sms-done', texts: Object.freeze([[8, 2], [0, 0x19]]), draw: okPop(9, [8, 2]) }),
  22: Object.freeze({ addr: 0x81d68, tag: 'sms-refused', texts: Object.freeze([[8, 3], [0, 0x19]]), draw: okPop(9, [8, 3]) }),
  23: Object.freeze({ addr: 0x81d68, tag: 'sms-error', texts: Object.freeze([[8, 4], [0, 0x19]]), draw: okPop(9, [8, 4]) }),
  24: Object.freeze({ addr: 0x820e8, tag: 'denied', texts: Object.freeze([[8, 11], [0, 0x19]]), draw: okPop(9, [8, 11]) }),
  25: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  26: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  27: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  28: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  29: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  30: Object.freeze({
    addr: 0x81d1c, tag: 'dsp-query', texts: Object.freeze([[6, 5]]),
    color: 0xffffff,
    draw: Object.freeze({ call: 'HF_DrawTextOutline', pos: Object.freeze({ x: cx(0), y: cy(0x14) }), text: Object.freeze([6, 5]), args: Object.freeze([0x494949, 1]) }),
  }),
  31: Object.freeze({ addr: 0x81c98, tag: 'dsp-confirm', texts: Object.freeze([[6, 6], [0, 0], [0, 1]]), draw: yesNoPop(-25, [6, 6]) }),
  32: Object.freeze({ addr: 0x819e8, tag: 'dsp-note', texts: Object.freeze([[6, 7], [0, 0x19]]), draw: okPop(9, [6, 7]) }),
  33: Object.freeze({ addr: 0x81c98, tag: 'dsp-progress-confirm', texts: Object.freeze([[6, 8], [0, 0], [0, 1]]), draw: yesNoPop(-8, [6, 8]) }),
  34: Object.freeze({
    addr: 0x81b78, tag: 'connecting', checkConnTime: true,
    gbm: Object.freeze({ call: 'Gbm_DrawGbmImg', imgSlot: 0x908, size: 1, x: cx(0), y: cy(-8), style: 0x11 }),
    segs: Object.freeze({ call: 'DM_FillRectRGB', n: 7, x0: cx(-0x25), dx: 0xb, y: cy(0x17), on: 0x39332a, off: 0x706c65 }),
    counter: Object.freeze({ max: 7, reset: 'MainFrame&1' }),
  }),
  35: Object.freeze({ addr: 0x819e8, tag: 'dsp-note-ok', texts: Object.freeze([[6, 10], [0, 0x19]]), draw: okPop(-25, [6, 10]) }),
  36: Object.freeze({
    addr: 0x81c64, tag: 'dsp-setup', checkConnTime: true, texts: Object.freeze([[6, 11]]),
    draw: Object.freeze({ call: 'MainMenu_drawPopStr', y: cy(0xf), text: Object.freeze([6, 11]) }),
  }),
  37: Object.freeze({ addr: 0x82084, tag: 'dsp-download-confirm', texts: Object.freeze([[6, 12], [0, 0], [0, 1]]), draw: yesNoPop(-8, [6, 12]) }),
  38: Object.freeze({ addr: 0x819e8, tag: 'dsp-note', texts: Object.freeze([[6, 13], [0, 0x19]]), draw: okPop(9, [6, 13]) }),
  39: Object.freeze({ addr: 0x81a6c, tag: 'default', tail: 'act-or-touch-repaint' }),
  40: Object.freeze({ addr: 0x819e8, tag: 'dsp-note', texts: Object.freeze([[6, 15], [0, 0x19]]), draw: okPop(9, [6, 15]) }),
  41: Object.freeze({ addr: 0x819e8, tag: 'dsp-note', texts: Object.freeze([[6, 16], [0, 0x19]]), draw: okPop(9, [6, 16]) }),
  42: Object.freeze({ addr: 0x819e8, tag: 'dsp-note', texts: Object.freeze([[6, 16], [0, 0x19]]), draw: okPop(9, [6, 16]) }),
  43: Object.freeze({ addr: 0x819e8, tag: 'dsp-note', texts: Object.freeze([[6, 16], [0, 0x19]]), draw: okPop(9, [6, 16]) }),
});

/* CollMain_drawEvtAllertCash @0x8d244 drawing data (its only caller is the
 *  state-12 render sub-dispatch @0x82150): popup frame at CY-h, a filled bg
 *  rect, and two TextSize-measured centered outlined lines — T_CASH[0] in
 *  white then T_CASH[38] in 0xC6BEAF. */
export const ROP3_NET_ALLERT_CASH = Object.freeze({
  frame: Object.freeze({ call: 'MenuFrame_DrawPopupY', y: Object.freeze({ cy: '-h' }) }),
  h: Object.freeze({ call: 'Gbm_getHeight', gbm: 0x16 }),
  bg: Object.freeze({ call: 'DM_FillRectRGB', color: 0x3b352c, x: cx(-0x42), y: Object.freeze({ expr: '(CY-h)+0x1e' }), w: 0x86, h: 1 }),
  lines: Object.freeze([
    Object.freeze({ text: Object.freeze([10, 0]), color: 0xffffff }),
    Object.freeze({ text: Object.freeze([10, 0x26]), color: 0xc6beaf }),
  ]),
  draw: 'HF_DrawItemTextOutlineH2',
  measure: 'Text_getTextSize',
});

/* Purchase pre-draws (@0x81df4 arm + sub-dispatches), resolved from selIdx:
 *  - state 12: selIdx 0/4 -> AllertCash @0x82150; selIdx {1,3} -> drawPopup
 *    0xa6, selIdx 2 -> drawPopup 0xa7 (@0x82138); else nothing.
 *  - state 13: selIdx 3 -> drawPopup 0xa7, selIdx 4 -> drawPopup 0xa6,
 *    else drawPopup -1 (u16 table @0xa077c = {0xa7, 0xa6} indexed by
 *    sel-3 @0x82288; the else arm yields -1 directly @0x821a8).
 *  - state 14: selIdx 4 -> drawPopup 0xa7 (@0x8227c); else nothing.
 *  Every arm then falls into the shared OkPop tail @0x81e54. */
function rop3NetPurchasePre(/** @type {any} */ state, /** @type {any} */ selIdx) {
  const sel = s8(selIdx);
  if (state === 12) {
    if (sel === 0 || sel === 4) return Object.freeze({ alert: true, alertDraw: ROP3_NET_ALLERT_CASH });
    if (sel === 1 || sel === 3) return Object.freeze({ popup: 0xa6 });
    if (sel === 2) return Object.freeze({ popup: 0xa7 });
    return null;
  }
  if (state === 13) return Object.freeze({ popup: sel === 3 ? 0xa7 : sel === 4 ? 0xa6 : -1 }); // u16 table @0xa077c = {0xa7, 0xa6} indexed by sel-3 @0x82288; other sel -> -1 (@0x821a8)
  if (state === 14) return sel === 4 ? Object.freeze({ popup: 0xa7 }) : null;
  return null;
}

/* NetMenu_Render @0x81808 as a draw descriptor. `paperMot` feeds the
 *  (mot-0x11)<=1 gate; `selIdx` feeds the purchase pre-draws (incl. the
 *  state-12 AllertCash @0x8d244, whose only caller this is); `curSel` +
 *  `cashFlag` feed state 9's main-text rule; `actPending`/`touchState` feed
 *  the default arm's repaint tail. */
export function rop3NetRender(/** @type {any} */ st, /** @type {any} */ { paperMot = 0, selIdx = 0, curSel = 0, cashFlag = 0, actPending = false, touchState = false } = {}) {
  const bg = Object.freeze({ kind: 'default-bg', calls: freezeCalls([['GameMenu_drawDefaultBg']]) });
  if (!(((u8(paperMot) - 0x11) & 0xff) <= 1)) return Object.freeze({ bg, gated: true }); // @0x81828
  const ct = s8(st.connType);
  /** @type {any} */ let header;
  if (ct === 3 || ct === 7) {
    // @0x8188c: no mainTitle; draws the title GBM then rejoins @0x81860.
    header = Object.freeze({
      kind: 'gbm-title-skip', title: false,
      draw: Object.freeze({ call: 'Gbm_DrawGbmImg', imgSlot: 0x908, size: 0xb, x: cx(-0x6e), y: cy(-0x50), style: 9 }),
    });
  } else if (ct === 6) {
    header = Object.freeze({ kind: 'survey-title', title: true }); // @0x81a8c + rejoin
  } else {
    const text = (/** @type {any} */ (ROP3_NET_CONN_HEADER_TEXT))[ct] ?? null;
    header = Object.freeze({ kind: 'title', title: true, text });
  }
  const state = s8(st.state);
  const draw = (state >= 0 && state <= ROP3_NET_STATE_MAX) ? (/** @type {any} */ (ROP3_NET_DRAW_BY_STATE))[state]
    : ROP3_NET_DRAW_BY_STATE[15]; // >0x2b/<0 falls to @0x81904 = default arm
  /** @type {any} */ const out = { bg, gated: false, header, draw };
  if (state === 9) {
    // Main id: flag!=0 && curSel==0 -> 31, else s8(curSel)+0x1a (@0x81f88).
    out.mainId = (u8(cashFlag) !== 0 && s8(curSel) === 0) ? 31 : s8(curSel) + 0x1a;
  }
  if (state === 12 || state === 13 || state === 14) {
    out.pre = rop3NetPurchasePre(state, selIdx);
    out.allertCash = state === 12 && (s8(selIdx) === 0 || s8(selIdx) === 4); // @0x8211c
  } else {
    out.allertCash = false;
  }
  if (draw.tail === 'act-or-touch-repaint') {
    // @0x81a6c: act pending -> touch repaint; else touch-state -> repaint.
    out.repaint = Boolean(actPending) || Boolean(touchState);
  }
  return Object.freeze(out);
}

/* ============================ offline machine ============================ */

/* MX return codes Network_Connect @0x7fe1c tolerates (0/-10/-0x13/-7 @0x7febc;
 *  anything else tails into Network_Close). */
export const ROP3_NET_CONNECT_OK = Object.freeze([0, -7, -10, -0x13]);

/* The Connect return check @0x7febc as an outcome. */
export function rop3NetConnectOutcome(/** @type {any} */ mxRet) {
  if (ROP3_NET_CONNECT_OK.includes(mxRet)) return Object.freeze({ kind: 'connected', close: false });
  return Object.freeze({ kind: 'connected', close: true, calls: freezeCalls([['Network_Close']]) });
}

/* Network_netConnectCB @0x7f970: entry r0!=0 -> Error; else the
 *  MX_netSocketConnect return (>=0, or -7/-0x13 tolerated @0x7f9b0) decides.
 *  Both Error tails re-read the live server type, so the host passes it
 *  through (`serverType`, default 0). */
export function rop3NetConnectCB(/** @type {any} */ entryR0, /** @type {any} */ mxRet, /** @type {any} */ { serverType = 0 } = {}) {
  if (entryR0 !== 0) return rop3NetErrorOutcome(serverType, true); // bne @0x7f980
  if (mxRet >= 0 || mxRet === -7 || mxRet === -0x13) return Object.freeze({ kind: 'net-cb-ok' });
  return rop3NetErrorOutcome(serverType, true); // b Error @0x7f9c4
}

/* Network_checkConnTime @0x7fca0. `startHi/startLo` = the armed 64-bit start
 *  (u32 words; -1/-1 = idle @0x7fcb8); `elapsedMs` = now-start in ms (the
 *  host's u64 subtraction; negative = clock skew -> none @0x7fd10).
 *  The state-1 timeout tails into Error, which re-reads the live server
 *  type — the host passes it through (`serverType`, default 0). */
export function rop3NetCheckConnTime(/** @type {any} */ st, /** @type {any} */ { startHi = ROP3_NET_TIMER_IDLE, startLo = ROP3_NET_TIMER_IDLE, elapsedMs = 0, serverType = 0 } = {}) {
  if ((startLo >>> 0) === ROP3_NET_TIMER_IDLE && (startHi >>> 0) === ROP3_NET_TIMER_IDLE) {
    return Object.freeze({ kind: 'conn-time', armed: false }); // @0x7fd0c
  }
  if (!(elapsedMs > ROP3_NET_TIMEOUT_MS)) return Object.freeze({ kind: 'conn-time', armed: true, timeout: false });
  if (s8(st.state) === 1) return rop3NetErrorOutcome(serverType); // b Error @0x7fd28
  return Object.freeze({
    kind: 'conn-time', armed: true, timeout: true, to: ROP3_NET_TIMEOUT_STATE,
    calls: freezeCalls([['DSP_Close'], ['NetMenu_changeNetState', 0, ROP3_NET_TIMEOUT_STATE]]),
  });
}

/* Network_Close @0x7f6c8: MX_netClose + disarm the 64-bit timer + flag=0. */
export function rop3NetClose() {
  return Object.freeze({
    kind: 'close',
    calls: freezeCalls([['MX_netClose'], ['NetMenu_DisarmConnTimer'], ['NetMenu_ClearCloseFlag']]),
  });
}

/* NetMenu_HideNotify @0x80ccc: connType 4/5 -> none; notifyFlag==0 -> none;
 *  else Network_Error (which re-reads the live server type — passed through
 *  as `serverType`, default 0). */
export function rop3NetHideNotify(/** @type {any} */ st, /** @type {any} */ notifyFlag = 0, /** @type {any} */ { serverType = 0 } = {}) {
  const ct = s8(st.connType);
  if (ct === 4 || ct === 5) return Object.freeze({ kind: 'hide-notify', error: false }); // bxls @0x80ce8
  if (u8(notifyFlag) === 0) return Object.freeze({ kind: 'hide-notify', error: false }); // bxeq @0x80cfc
  return Object.freeze({ kind: 'hide-notify', error: true, errorOutcome: rop3NetErrorOutcome(serverType) });
}

/* Network_Connect entry @0x7fe1c (everything before the MX return check):
 *  setServerType(t); the type arm (0 -> setMyData @0x7fee8; 1 -> setCashValue
 *  of s16[cashTable+selIdx], resolved by the host from `selIdx`/`cashTable`);
 *  memset(phoneBuf,0,0x100); setMyPhoneNum; changeNetState(0,1) (r0=0: NO
 *  init @0x7fe5c); flag!=0 -> Close-first then re-arm (@0x7fee0); else arm
 *  the 64-bit timer (flag=1, start=now @0x7fe78). Mutates `st` through the
 *  changeNetState(0,1) step; the host arms its own timer from `armTimer`. */
export function rop3NetConnectBegin(/** @type {any} */ st, /** @type {any} */ serverType, /** @type {any} */ { flag = 0, selIdx = 0, cashTable = null } = {}) {
  const calls = [['Network_setServerType', serverType]];
  if (serverType === 0) calls.push(['Network_setMyData']);
  else if (serverType === 1) {
    const value = cashTable ? cashTable[u8(selIdx)] : null;
    calls.push(['CashMain_getSelIdx'], ['Network_setCashValue', Object.freeze(value ?? { selIdx: u8(selIdx) })]);
  }
  calls.push(['memset_phoneBuf', 0, 0x100], ['Network_setMyPhoneNum']);
  const cs = rop3NetChangeState(st, 1); // r0=0 arm @0x7fe5c (paper 0x12, no init)
  for (const c of cs.calls) calls.push([...c]);
  const closeFirst = u8(flag) !== 0;
  if (closeFirst) calls.push(['Network_Close']); // bne @0x7fe74 -> @0x7fee0
  calls.push(['NetMenu_ArmConnTimer']); // strd now + flag=1 @0x7fe78
  return Object.freeze({ kind: 'connect-begin', serverType, to: 1, closeFirst, armTimer: true, calls: freezeCalls(calls) });
}
