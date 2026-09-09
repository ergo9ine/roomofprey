/** GAME-PACK 3 (RoP3) NetMenu element + offline machine proofs (node only).
 *
 *  Every expectation below is hand-decoded from guest3.arm32 (= v6 APK
 *  assets/guest/libroomofprey3.arm32) this batch — jump tables PC+8, callees
 *  resolved. The module under test is pure (host wiring lands in SB-19; the
 *  shell exclusion stubs stay intact until then).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  createNetMenu, rop3NetChangeState, rop3NetKeyYesNoLR, rop3NetKey, rop3NetKeyClear,
  rop3NetKeyClearDenied, rop3NetTouch, rop3NetRender,
  rop3NetConnectOutcome, rop3NetConnectBegin, rop3NetConnectCB, rop3NetErrorOutcome,
  rop3NetCheckConnTime, rop3NetClose, rop3NetHideNotify,
  ROP3_NET_STATE_MAX, ROP3_NET_PAGE_BY_STATE, ROP3_NET_T_NET, ROP3_NET_TEXT_BANKS,
  ROP3_NET_TIMEOUT_MS, ROP3_NET_KEY_IGNORE, ROP3_NET_DRAW_BY_STATE,
  ROP3_NET_ALLERT_CASH, ROP3_NET_STR_SHORTAGE, ROP3_NET_STR_CASH_FMT,
} from '../src/render/rop3/netmenu.js';
import { ROP3_TEXT_BANKS } from '../src/resources/rop3/catalogs3.js';
import { describeRoP3NetMenuCalls } from '../src/render/rop3/netmenu-draw.js';
import { nbCmEffState, rop3NotebookText, rop3NotebookOps } from '../src/render/rop3/notebook.js';
import { decodeTextBank } from '../src/resources/rop3/texts.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const man3 = exists(R3MAN)
  ? new Map(JSON.parse(fs.readFileSync(R3MAN, 'utf8')).records.filter((r) => r.name).map((r) => [r.name, r]))
  : new Map();
function readRaw(name) {
  const r = man3.get(name);
  if (!r || !exists(R3REC)) return null;
  const f = fs.readdirSync(R3REC).find((x) => x.startsWith(`${String(r.index).padStart(4, '0')}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(R3REC, f))) : null;
}
const DEV_SKIP = !readRaw('t/T_NET');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const calls = (o) => (o.calls ?? []).map((c) => c.join(','));

/* ------------------- (a) t/T_NET decode + bank map ------------------- */

test('t/T_NET record: manifest identity + exact-EOF decode with 12 entries', { skip: DEV_SKIP }, () => {
  const rec = man3.get('t/T_NET');
  assert.equal(rec.index, 1401);
  assert.equal(rec.size, 342);
  assert.equal(rec.sha256, ROP3_NET_T_NET.sha256);
  const bytes = readRaw('t/T_NET');
  assert.equal(bytes.length, 342);
  assert.equal(sha(bytes), 'f5c75ae986a90a2242ae2b332f4604589f0888871b5629a8044702b4483a6747');
  const bank = decodeTextBank(bytes, { name: 't/T_NET' });
  assert.equal(bank.count, 12);
  assert.equal(bank.exactEof, true);
  // The error/timeout/denied states read these ids (render arms @0x81b28 etc).
  assert.match(bank.entries[0], /접속을 종료합니다/); // state-2 error
  assert.match(bank.entries[4], /접속에/); // state-23 SMS error
  assert.match(bank.entries[11], /사용이 불가능합니다/); // state-24 denied
  assert.match(bank.entries[1], /SMS수신에 동의/); // state-20 consent
});

test('Text bank map exposes the NetMenu_init banks 6/8/10', () => {
  assert.equal(ROP3_TEXT_BANKS[8], 't/T_NET'); // mov r0,#8 @0x82580
  assert.equal(ROP3_TEXT_BANKS[10], 't/T_CASH'); // mov r0,#0xa @0x82594
  assert.equal(ROP3_TEXT_BANKS[6], 't/T_SKL'); // mov r0,#6 @0x825a4
  assert.deepEqual(ROP3_NET_TEXT_BANKS, { 8: 't/T_NET', 10: 't/T_CASH', 6: 't/T_SKL' });
});

/* ------------------- (b) changeNetState table ------------------- */

test('changeNetState pages: all 10 stuSetPage sites incl. 20->page 0', () => {
  const want = {
    0: 0x1e, 5: 0x26, 6: 0x29, 7: 0x2a, 9: 0x21, 10: 0x22, 11: 0x23,
    20: 0, 30: 0x2d, 31: 0x2e, 33: 0x2e, 37: 0x2e,
  };
  assert.deepEqual({ ...ROP3_NET_PAGE_BY_STATE }, want);
  for (const [s, page] of Object.entries(want)) {
    const st = createNetMenu();
    const o = rop3NetChangeState(st, Number(s));
    assert.equal(o.page, page, `state ${s} page`);
    assert.equal(st.state, Number(s), `state ${s} stored`);
    assert.ok(calls(o).some((c) => c === `stuSetPage,${page}`), `state ${s} trace`);
    assert.ok(calls(o).at(-1) === 'NetMenu_SetElementFunc', `state ${s} tail @0x82718`);
  }
});

test('changeNetState prologue: paper 0x12 for state 1, 0x11 otherwise; dspFlag cleared', () => {
  const s1 = createNetMenu({ dspFlag: 1 });
  const o1 = rop3NetChangeState(s1, 1);
  assert.equal(o1.page, null);
  assert.ok(calls(o1).includes('GameMenu_changePaperState,18')); // 0x12 @0x826e8
  assert.ok(calls(o1).includes('MainFrame_GetZero')); // @0x82700
  assert.equal(s1.dspFlag, 0);
  const s2 = createNetMenu({ dspFlag: 1 });
  const o2 = rop3NetChangeState(s2, 2);
  assert.ok(calls(o2).includes('GameMenu_changePaperState,17')); // 0x11 @0x82614
  assert.equal(s2.dspFlag, 0);
  assert.equal(o2.page, null); // rest arm: store + SetElementFunc only
});

test('changeNetState arms: state 5/20/36 extras; init loads text+image', () => {
  const s5 = rop3NetChangeState(createNetMenu(), 5);
  assert.ok(calls(s5).includes('MenuFrame_changeCMCursorEff,0,15'));
  assert.ok(calls(s5).includes('MenuFrame_changeCMCursorEff,1,17'));
  const st20 = createNetMenu();
  const s20 = rop3NetChangeState(st20, 20);
  assert.ok(calls(s20).includes('GameMenu_setPaperClrState,1'));
  assert.ok(calls(s20).includes('MenuFrame_changeCMCursorEff,0,1'));
  assert.equal(st20.menuSel, 1);
  const s36 = rop3NetChangeState(createNetMenu(), 36);
  assert.ok(calls(s36).includes('DSP_setType,1'));
  assert.ok(calls(s36).includes('DSP_Connect'));
  assert.equal(s36.page, null);
  const sti = createNetMenu();
  const si = rop3NetChangeState(sti, 0, { init: true }); // r0!=0 @0x82734
  assert.ok(calls(si).includes('Text_loadText,8,t/T_NET'));
  assert.ok(calls(si).includes('Text_loadText,10,t/T_CASH'));
  assert.ok(calls(si).includes('Text_loadText,6,t/T_SKL'));
  assert.ok(calls(si).includes('GM_LoadImage,i/IMG_WON'));
  assert.equal(sti.menuSel, 1);
});

test('changeNetState: element-point arms + out-of-range store', () => {
  for (const s of [3, 4, 32, 35, 38, 40, 41, 42, 43]) {
    const o = rop3NetChangeState(createNetMenu(), s);
    assert.ok(calls(o).includes('MainFrame_ElementPointXY'), `state ${s} @0x8272c`);
    assert.equal(o.page, null);
  }
  const sto = createNetMenu(); // >0x2b falls to @0x82634 -> store tail
  const oo = rop3NetChangeState(sto, 44);
  assert.equal(oo.page, null);
  assert.equal(sto.state, 44);
  assert.ok(calls(oo).at(-1) === 'NetMenu_SetElementFunc');
});

/* ------------------- (c) KeyYesNo gate ------------------- */

test('KeyYesNoLR: -4/-3/0x34/0x36 toggle, everything else passes through', () => {
  for (const key of [-4, -3, 0x34, 0x36]) {
    const st = createNetMenu({ menuSel: 0 });
    const o = rop3NetKeyYesNoLR(st, key);
    assert.equal(o.consumed, true, `key ${key}`);
    assert.equal(st.menuSel, 1, `key ${key} toggles 0->1`);
    assert.deepEqual([...o.calls[0]], ['MenuFrame_changeCMCursorEff', 0, 0]);
    const st2 = createNetMenu({ menuSel: 1 });
    rop3NetKeyYesNoLR(st2, key);
    assert.equal(st2.menuSel, 0, `key ${key} toggles 1->0`);
  }
  const st3 = createNetMenu({ menuSel: 0 });
  assert.equal(rop3NetKeyYesNoLR(st3, -5).consumed, false);
  assert.equal(rop3NetKeyYesNoLR(st3, -16).consumed, false);
  assert.equal(st3.menuSel, 0);
});

/* ------------------- (d) KeyPressed: ignore set ------------------- */

test('KeyPressed: 13 ignore states swallow every key', () => {
  assert.equal(ROP3_NET_KEY_IGNORE.length, 13);
  assert.equal(ROP3_NET_STATE_MAX, 0x2b);
  for (const s of ROP3_NET_KEY_IGNORE) {
    for (const key of [-5, 0x35, -16, -1, 0x23]) {
      assert.equal(rop3NetKey(createNetMenu({ state: s }), key).kind, 'ignore', `s${s} k${key}`);
    }
  }
});

/* ------------------- (e) KeyPressed: acting arms ------------------- */

test('KeyPressed state 0: gate, menuSel==0->KeyClear, connType 0/1->Connect', () => {
  assert.equal(rop3NetKey(createNetMenu({ state: 0, menuSel: 1 }), -3).kind, 'yesno');
  // menuSel==0 + OK -> KeyClear -> connType 0 -> RankMain(0)
  const o = rop3NetKey(createNetMenu({ state: 0, menuSel: 0, connType: 0 }), -5);
  assert.deepEqual([o.kind, o.target, o.arg], ['goto', 'RankMain', 0]);
  // connType 0/1 + menuSel!=0 -> setRankType + Connect(0)
  const c0 = rop3NetKey(createNetMenu({ state: 0, menuSel: 1, connType: 0 }), 0x35);
  assert.deepEqual([c0.kind, c0.serverType], ['connect', 0]);
  assert.ok(calls(c0).includes('Network_setRankType,0'));
  const c1 = rop3NetKey(createNetMenu({ state: 0, menuSel: 1, connType: 1 }), -5);
  assert.ok(calls(c1).includes('Network_setRankType,1'));
  assert.ok(calls(c1).includes('Network_Connect,0'));
  // connType 2 -> ignore; cancel -> KeyClear; other -> ignore
  assert.equal(rop3NetKey(createNetMenu({ state: 0, menuSel: 1, connType: 2 }), -5).kind, 'ignore');
  assert.equal(rop3NetKey(createNetMenu({ state: 0, menuSel: 1, connType: 0 }), -16).target, 'RankMain');
  assert.equal(rop3NetKey(createNetMenu({ state: 0, menuSel: 1 }), -1).kind, 'ignore');
});

test('KeyPressed states 2/16: OK-only connType bit map', () => {
  for (const s of [2, 16]) {
    assert.equal(rop3NetKey(createNetMenu({ state: s, connType: 0 }), -16).kind, 'ignore');
    for (const ct of [0, 1, 3, 6, 8]) { // (1<<ct)&~0xb4 -> KeyClear @0x83004
      const o = rop3NetKey(createNetMenu({ state: s, connType: ct }), -5);
      assert.notEqual(o.kind, 'ignore', `s${s} ct${ct} acts`);
    }
    const cash = rop3NetKey(createNetMenu({ state: s, connType: 2 }), -5); // tst #4
    assert.deepEqual([cash.kind, cash.target], ['goto', 'CashMain']);
    for (const ct of [4, 5, 7, 9]) {
      assert.equal(rop3NetKey(createNetMenu({ state: s, connType: ct }), -5).kind, 'ignore');
    }
  }
});

test('KeyPressed states 3/4: cancel->RankMain, 5: survey select machine', () => {
  for (const s of [3, 4]) {
    const o = rop3NetKey(createNetMenu({ state: s }), -16);
    assert.deepEqual([o.kind, o.target, o.arg], ['goto', 'RankMain', 0]);
    assert.ok(calls(o).includes('NetMenu_freeRes'));
    assert.equal(rop3NetKey(createNetMenu({ state: s }), -5).kind, 'ignore');
  }
  const cancel = rop3NetKey(createNetMenu({ state: 5 }), -16); // @0x833b8
  assert.equal(cancel.kind, 'rowtail');
  assert.ok(calls(cancel).includes('SM_PlayBg,1'));
  assert.ok(calls(cancel).includes('NetMenu_goMainMenu,0'));
  const open = rop3NetKey(createNetMenu({ state: 5, surveyAnswer: 2, surveyRow: 2 }), -5);
  assert.ok(calls(open).includes('SurveyQ_OnMsgOpen,1'));
  assert.equal(rop3NetKey(createNetMenu({ state: 5, surveyAnswer: 5 }), -5).kind, 'rowtail');
  const mv = rop3NetKey(createNetMenu({ state: 5 }), -1);
  assert.deepEqual([mv.kind, mv.menu], ['rowmove', 'survey']);
});

test('KeyPressed states 6/7: cancel/menu0->state 5; state 6->7, state 7 connects', () => {
  for (const s of [6, 7]) {
    assert.equal(rop3NetKey(createNetMenu({ state: s, menuSel: 1 }), -4).kind, 'yesno');
    const c = rop3NetKey(createNetMenu({ state: s, menuSel: 1 }), -16);
    assert.deepEqual([c.kind, c.to], ['state', 5]);
    assert.ok(calls(c).includes('SM_PlayBg,1'));
    const z = rop3NetKey(createNetMenu({ state: s, menuSel: 0 }), -5);
    assert.deepEqual([z.kind, z.to], ['state', 5]);
  }
  // @0x83098 re-reads STATE (not connType): state 6 advances regardless of
  // connType, and state 7 connects even with connType still 6.
  for (const ct of [0, 6, 8]) {
    const adv = rop3NetKey(createNetMenu({ state: 6, menuSel: 1, connType: ct }), -5);
    assert.deepEqual([adv.kind, adv.to], ['state', 7], `state 6 ct${ct} advances @0x83414`);
  }
  const st = createNetMenu({ state: 7, menuSel: 1, connType: 6 });
  const cc = rop3NetKey(st, -5);
  assert.equal(cc.kind, 'connect');
  assert.equal(st.connType, 8); // setConnType(8) @0x830ac
  assert.ok(calls(cc).includes('Network_setRankType,2'));
  assert.ok(calls(cc).includes('Network_Connect,0'));
  // Composed survey path: 6 -> 7 (connType preserved) -> Connect.
  const path = createNetMenu({ state: 6, menuSel: 1, connType: 6 });
  const step1 = rop3NetKey(path, -5);
  assert.equal(step1.to, 7);
  path.state = step1.to;
  const step2 = rop3NetKey(path, -5);
  assert.equal(step2.kind, 'connect');
});

test('KeyPressed state 8: OK|cancel->MainMenu(0)+BGM; 9/10/11 purchase ladder', () => {
  const o8 = rop3NetKey(createNetMenu({ state: 8 }), -16);
  assert.deepEqual([o8.kind, o8.target, o8.arg], ['goto', 'MainMenu', 0]);
  assert.ok(calls(o8).includes('SM_PlayBg,1'));
  assert.ok(calls(o8).includes('NetMenu_freeRes'));
  assert.equal(rop3NetKey(createNetMenu({ state: 8 }), -1).kind, 'ignore');
  for (const s of [9, 10, 11]) {
    assert.equal(rop3NetKey(createNetMenu({ state: s, menuSel: 1 }), 0x36).kind, 'yesno');
    assert.equal(rop3NetKey(createNetMenu({ state: s, menuSel: 1 }), -16).target, 'CashMain');
    assert.equal(rop3NetKey(createNetMenu({ state: s, menuSel: 0 }), -5).target, 'CashMain');
  }
  assert.equal(rop3NetKey(createNetMenu({ state: 9, menuSel: 1 }), -5).to, 10);
  assert.equal(rop3NetKey(createNetMenu({ state: 10, menuSel: 1 }), -5).to, 11);
  const c11 = rop3NetKey(createNetMenu({ state: 11, menuSel: 1 }), -5);
  assert.deepEqual([c11.kind, c11.serverType], ['connect', 1]);
});

test('KeyPressed states 12/13/14: selIdx purchase fan-out (OK and cancel same)', () => {
  for (const key of [-5, -16]) {
    assert.equal(rop3NetKey(createNetMenu({ state: 13 }), key, { selIdx: 3 }).target, 'CashMain');
    assert.equal(rop3NetKey(createNetMenu({ state: 13 }), key, { selIdx: 1 }).to, 14);
    assert.equal(rop3NetKey(createNetMenu({ state: 14 }), key, { selIdx: 9 }).target, 'CashMain');
    assert.equal(rop3NetKey(createNetMenu({ state: 12 }), key, { selIdx: 2 }).target, 'CashMain');
    assert.equal(rop3NetKey(createNetMenu({ state: 12 }), key, { selIdx: 3 }).to, 13);
  }
  assert.equal(rop3NetKey(createNetMenu({ state: 12 }), -1, { selIdx: 0 }).kind, 'ignore');
});

test('KeyPressed state 20: OK-only SMS confirm; 21/22/23 bump only in 23', () => {
  const o20 = rop3NetKey(createNetMenu({ state: 20, menuSel: 1 }), -5);
  assert.deepEqual([o20.kind, o20.serverType], ['connect', 4]);
  assert.ok(calls(o20).includes('Network_setSmsAccept,1'));
  assert.equal(rop3NetKey(createNetMenu({ state: 20, menuSel: 1 }), -16).kind, 'ignore');
  for (const s of [21, 22, 23]) {
    assert.equal(rop3NetKey(createNetMenu({ state: s }), -16).kind, 'ignore');
    const st = createNetMenu({ state: s });
    const o = rop3NetKey(st, -5);
    assert.deepEqual([o.kind, o.arg], ['goto', 1]);
    assert.ok(calls(o).includes('GameData_saveType,4'));
    // r2 = state<<24: only state 23 matches 0x17000000 (@0x831e8).
    assert.equal(st.smsCounter, s === 23 ? 1 : 0, `state ${s} counter @0x831f0`);
  }
});

test('KeyPressed state 24 funnels to keyClearDenied; state 30 uses OK={-5,0x31}', () => {
  const o24 = rop3NetKey(createNetMenu({ state: 24, deniedBack: 2 }), -5);
  assert.deepEqual([o24.kind, o24.target], ['goto', 'MainMenu']);
  assert.equal(rop3NetKey(createNetMenu({ state: 24, deniedBack: 0 }), -1).kind, 'ignore');
  assert.equal(rop3NetKey(createNetMenu({ state: 30 }), -5, { kgExists: true }).to, 31);
  assert.equal(rop3NetKey(createNetMenu({ state: 30 }), 0x31, { kgExists: false }).to, 32);
  assert.equal(rop3NetKey(createNetMenu({ state: 30 }), 0x35, { kgExists: true }).kind, 'ignore');
  assert.equal(rop3NetKey(createNetMenu({ state: 30 }), -16).target, 'OptMainMenu');
});

test('KeyPressed states 31/33: DSP select; 32/38/41/42/43->MainMenu(1); 35/40 exit', () => {
  // r2 = state<<24: only state 33 matches 0x21000000, so only state 33 with
  // dspFlag set ignores every key (@0x832e8); state 31 proceeds normally.
  for (const key of [-5, 0x35, -16, -3, -4]) {
    const st33 = createNetMenu({ state: 33, menuSel: 0, dspFlag: 1 });
    assert.equal(rop3NetKey(st33, key).kind, 'ignore', `state 33 dsp=1 key ${key}`);
    assert.equal(st33.menuSel, 0, `state 33 dsp=1 key ${key} leaves menuSel`);
  }
  assert.equal(rop3NetKey(createNetMenu({ state: 31, menuSel: 1, dspFlag: 1 }), -16).target, 'OptMainMenu');
  assert.equal(rop3NetKey(createNetMenu({ state: 31, menuSel: 1 }), -16).target, 'OptMainMenu');
  assert.equal(rop3NetKey(createNetMenu({ state: 31, menuSel: 0 }), -5).target, 'OptMainMenu');
  assert.equal(rop3NetKey(createNetMenu({ state: 31, menuSel: 1 }), -5).to, 33);
  assert.equal(rop3NetKey(createNetMenu({ state: 33, menuSel: 1, dspFlag: 1 }), -5).kind, 'ignore');
  const st33 = createNetMenu({ state: 33, menuSel: 1, dspFlag: 0 });
  const d33 = rop3NetKey(st33, -5);
  assert.equal(d33.kind, 'dsp-connect');
  assert.equal(st33.dspFlag, 1);
  assert.ok(calls(d33).includes('DSP_setType,0'));
  assert.ok(calls(d33).includes('DSP_Connect'));
  for (const s of [32, 38, 41, 42, 43]) {
    assert.deepEqual([rop3NetKey(createNetMenu({ state: s }), -5).arg], [1]);
    assert.equal(rop3NetKey(createNetMenu({ state: s }), -1).kind, 'ignore');
  }
  for (const s of [35, 40]) {
    for (const key of [-5, -16, -1, 0x23]) {
      const o = rop3NetKey(createNetMenu({ state: s }), key);
      assert.deepEqual([o.kind, o.code], ['exit', 0x1b], `s${s} k${key}`); // b MC_knlExit @0x82f10
    }
  }
});

test('KeyPressed state 37: DSP download gate on dspFlag+menuSel', () => {
  assert.equal(rop3NetKey(createNetMenu({ state: 37, dspFlag: 1 }), -5).kind, 'ignore');
  const c = rop3NetKey(createNetMenu({ state: 37, dspFlag: 0, menuSel: 1 }), -16);
  assert.ok(calls(c).includes('DSP_Close'));
  assert.deepEqual([c.target, c.arg], ['MainMenu', 1]);
  const z = rop3NetKey(createNetMenu({ state: 37, dspFlag: 0, menuSel: 0 }), -5);
  assert.ok(calls(z).includes('DSP_Close'));
  const st = createNetMenu({ state: 37, dspFlag: 0, menuSel: 1 });
  const d = rop3NetKey(st, -5);
  assert.equal(d.kind, 'dsp-download');
  assert.equal(st.dspFlag, 1);
});

/* ------------------- (f) KeyClear + denied-back ------------------- */

test('KeyClear: states 0/2/16 connType table; 24->denied; rest ignore', () => {
  for (const s of [0, 2, 16]) {
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 0 })).target, 'RankMain');
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 1 })).target, 'RankMain');
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 2 })).kind, 'ignore');
    const m1 = rop3NetKeyClear(createNetMenu({ state: s, connType: 3 }));
    assert.deepEqual([m1.target, m1.arg], ['MainMenu', 1]);
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 4 })).target, 'CommMenu');
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 5 })).target, 'CommMenu');
    const m0 = rop3NetKeyClear(createNetMenu({ state: s, connType: 6 }));
    assert.deepEqual([m0.target, m0.arg], ['MainMenu', 0]);
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 7 })).kind, 'ignore');
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 8 })).to, 5);
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 9 })).kind, 'ignore');
  }
  for (const s of [32, 38, 40, 41, 42, 43]) { // >0x18 falls to @0x82d20
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 0 })).kind, 'ignore');
  }
});

test('keyClearDenied: freeRes always; exactly-3 routes, else ignore', () => {
  const want = { 0: 'StartMenu', 1: 'CommMenu', 2: 'MainMenu', 3: 'OptMainMenu' };
  for (const [v, target] of Object.entries(want)) {
    const o = rop3NetKeyClearDenied(createNetMenu({ deniedBack: Number(v) }));
    assert.deepEqual([o.kind, o.target, o.arg], ['goto', target, 0]);
    assert.ok(calls(o).includes('NetMenu_freeRes'));
  }
  for (const v of [4, 24, -1]) { // fallthrough @0x82524 (NOT OptMain)
    const o = rop3NetKeyClearDenied(createNetMenu({ deniedBack: v }));
    assert.equal(o.kind, 'ignore', `deniedBack ${v}`);
    assert.ok(calls(o).includes('NetMenu_freeRes'), `deniedBack ${v} still frees @0x82508`);
  }
});

/* ------------------- (g) Touch ------------------- */

test('Touch: ignore states init; OK-group synthesizes -5; 3/4 synthesize -16', () => {
  for (const s of [1, 15, 17, 18, 19, 25, 26, 27, 28, 29, 34, 36, 39]) {
    assert.equal(rop3NetTouch(createNetMenu({ state: s }), 0x3a98).kind, 'touch-init');
  }
  for (const s of [2, 8, 12, 13, 14, 16, 21, 22, 23, 24, 32, 35, 38, 40, 41, 42, 43]) {
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s }), 0), { kind: 'key', key: -5 });
  }
  for (const s of [3, 4]) {
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s }), 0), { kind: 'key', key: -16 });
  }
});

test('Touch state 5: answer rows select, re-tap confirms, 0x3a98 cancels', () => {
  const st = createNetMenu({ state: 5, surveyRow: 0 });
  assert.equal(rop3NetTouch(st, 0x3a9b).kind, 'touch-init'); // row 2 selected
  assert.equal(st.surveyRow, 2); // strh @0x80c5c
  assert.deepEqual(rop3NetTouch(st, 0x3a9b), { kind: 'key', key: -5 }); // re-tap
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 5 }), 0x3a98), { kind: 'key', key: -16 });
  assert.equal(rop3NetTouch(createNetMenu({ state: 5 }), 0x3a9f).kind, 'touch-init');
});

test('Touch state 20/30 + menu states mirror toggle/OK', () => {
  // state 20: 0x3a98 toggles on menu0 else OK; 0x3a99 OKs on menu0 else toggles
  assert.equal(rop3NetTouch(createNetMenu({ state: 20, menuSel: 0 }), 0x3a98).kind, 'yesno');
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 20, menuSel: 1 }), 0x3a98), { kind: 'key', key: -5 });
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 20, menuSel: 0 }), 0x3a99), { kind: 'key', key: -5 });
  assert.equal(rop3NetTouch(createNetMenu({ state: 20, menuSel: 1 }), 0x3a99).kind, 'yesno');
  assert.equal(rop3NetTouch(createNetMenu({ state: 20 }), 0x3a9a).kind, 'touch-init');
  // state 30: 0x3a98->-16, 0x3a99->-5
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 30 }), 0x3a98), { kind: 'key', key: -16 });
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 30 }), 0x3a99), { kind: 'key', key: -5 });
  assert.equal(rop3NetTouch(createNetMenu({ state: 30 }), 0x3a9a).kind, 'touch-init');
  // menu states: 0x3a98->-16; 0x3a99 toggles on menu0; 0x3a9a OKs on menu0
  for (const s of [0, 6, 7, 9, 10, 11, 31, 33, 37]) {
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s }), 0x3a98), { kind: 'key', key: -16 });
    assert.equal(rop3NetTouch(createNetMenu({ state: s, menuSel: 0 }), 0x3a99).kind, 'yesno');
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s, menuSel: 1 }), 0x3a99), { kind: 'key', key: -5 });
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s, menuSel: 0 }), 0x3a9a), { kind: 'key', key: -5 });
    assert.equal(rop3NetTouch(createNetMenu({ state: s, menuSel: 1 }), 0x3a9a).kind, 'yesno');
  }
});

/* ------------------- (h) Render ------------------- */

test('Render: bg always; paper-mot gate passes only 17/18', () => {
  for (const mot of [0, 9, 16, 19, 0x11 - 1]) {
    const o = rop3NetRender(createNetMenu({ state: 2 }), { paperMot: mot });
    assert.equal(o.gated, true, `mot ${mot} gated @0x81828`);
    assert.equal(o.bg.kind, 'default-bg'); // bl @0x56a3c runs first, always
  }
  for (const mot of [17, 18]) {
    const o = rop3NetRender(createNetMenu({ state: 2 }), { paperMot: mot });
    assert.equal(o.gated, false);
    assert.equal(o.draw.tag, 'error');
  }
});

test('Render: connType header dispatch (surveyTitle/skip/title+text)', () => {
  const h = (ct) => rop3NetRender(createNetMenu({ state: 2, connType: ct }), { paperMot: 17 }).header;
  assert.deepEqual(h(6), { kind: 'survey-title', title: true }); // @0x81a8c
  const gbm = { kind: 'gbm-title-skip', title: false, draw: { call: 'Gbm_DrawGbmImg', imgSlot: 0x908, size: 0xb, x: { cx: -0x6e }, y: { cy: -0x50 }, style: 9 } };
  assert.deepEqual(h(3), gbm); // @0x8188c draws the title GBM, skips mainTitle
  assert.deepEqual(h(7), gbm);
  assert.deepEqual(h(0), { kind: 'title', title: true, text: [5, 0x19] });
  assert.deepEqual(h(1), { kind: 'title', title: true, text: [5, 0x1a] });
  assert.deepEqual(h(2), { kind: 'title', title: true, text: [6, 1] });
  assert.deepEqual(h(4), { kind: 'title', title: true, text: [6, 2] });
  assert.deepEqual(h(5), { kind: 'title', title: true, text: [6, 3] });
  assert.deepEqual(h(8), { kind: 'title', title: true, text: null }); // fallthrough @0x81870
});

test('Render: the 44-state draw dispatch addresses', () => {
  const want = {
    0: 0x81a94, 1: 0x81b78, 2: 0x81b28, 3: 0x81b1c, 4: 0x81b1c, 5: 0x81b14,
    6: 0x81b0c, 7: 0x81a94, 8: 0x81fec, 9: 0x81f88, 10: 0x81ff8, 11: 0x81e88,
    12: 0x81df4, 13: 0x81df4, 14: 0x81df4, 15: 0x81a6c, 16: 0x81db0, 17: 0x81a6c,
    18: 0x81a6c, 19: 0x81a6c, 20: 0x81da4, 21: 0x81d68, 22: 0x81d68, 23: 0x81d68,
    24: 0x820e8, 25: 0x81a6c, 26: 0x81a6c, 27: 0x81a6c, 28: 0x81a6c, 29: 0x81a6c,
    30: 0x81d1c, 31: 0x81c98, 32: 0x819e8, 33: 0x81c98, 34: 0x81b78, 35: 0x819e8,
    36: 0x81c64, 37: 0x82084, 38: 0x819e8, 39: 0x81a6c, 40: 0x819e8, 41: 0x819e8,
    42: 0x819e8, 43: 0x819e8,
  };
  for (const [s, addr] of Object.entries(want)) {
    assert.equal(ROP3_NET_DRAW_BY_STATE[s].addr, addr, `draw state ${s} @0x81900 table`);
    const o = rop3NetRender(createNetMenu({ state: Number(s) }), { paperMot: 17 });
    assert.equal(o.draw.addr, addr, `render state ${s}`);
  }
  // Error/timeout/denied arms read the T_NET ids the decode test pins.
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[2].texts, [[8, 0], [0, 0x19]]);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[23].texts, [[8, 4], [0, 0x19]]);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[24].texts, [[8, 11], [0, 0x19]]);
});

test('Render: shared-arm states carry distinct draw descriptors', () => {
  // 31 vs 33: same arm @0x81c98, different text + popup Y (@0x82208/@0x82244).
  const d31 = ROP3_NET_DRAW_BY_STATE[31];
  const d33 = ROP3_NET_DRAW_BY_STATE[33];
  assert.notDeepEqual(d31, d33);
  assert.deepEqual(d31.draw, {
    call: 'MainMenu_drawYesNoPop', y1: { cy: -25 }, y2: { cy: 0x54 }, opt: 0x29,
    main: [6, 6], yes: [0, 0], no: [0, 1], sel: 'menuSel',
  });
  assert.deepEqual(d33.draw.main, [6, 8]);
  assert.deepEqual(d33.draw.y1, { cy: -8 });
  // 0/7 vs 6: same popup, main text 0x28 vs 0x27 (@0x81a94/@0x81b0c).
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[0].draw.main, [5, 0x28]);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[6].draw.main, [5, 0x27]);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[6].draw.y1, { cy: -8 });
  // 35: OkPop with its own text + raised Y (@0x82258 -> @0x81a38).
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[35].draw, {
    call: 'MainMenu_drawOkPop', y1: { cy: -25 }, y2: { cy: 0x54 }, main: [6, 10], sub: [0, 0x19],
  });
  // 1/34: connecting = checkConnTime + spinner GBM + 7 segments (@0x81b78).
  const d1 = ROP3_NET_DRAW_BY_STATE[1];
  assert.equal(d1.checkConnTime, true);
  assert.deepEqual(d1.gbm, { call: 'Gbm_DrawGbmImg', imgSlot: 0x908, size: 1, x: { cx: 0 }, y: { cy: -8 }, style: 0x11 });
  assert.deepEqual(d1.segs, { call: 'DM_FillRectRGB', n: 7, x0: { cx: -0x25 }, dx: 0xb, y: { cy: 0x17 }, on: 0x39332a, off: 0x706c65 });
  assert.deepEqual(d1.counter, { max: 7, reset: 'MainFrame&1' });
  // 3/4 rank helpers, 5 survey helper, 36 pop-string, 30 outlined text.
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[3].calls, ['NetMenu_drawRankCommon', 'NetMenu_drawRankDetail']);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[5].calls, ['NetMenu_drawSurveyMenu']);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[36].draw, { call: 'MainMenu_drawPopStr', y: { cy: 0xf }, text: [6, 11] });
  assert.equal(ROP3_NET_DRAW_BY_STATE[36].checkConnTime, true);
  assert.equal(ROP3_NET_DRAW_BY_STATE[30].color, 0xffffff);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[16].draw.main, { static: 0xa07d0 });
  assert.deepEqual(ROP3_NET_STR_SHORTAGE, {
    addr: 0xa07d0, text: '정보료 상한알 또는 선불 잔액이 부족하여 구매하실 수 없습니다.',
  });
  assert.deepEqual(ROP3_NET_STR_CASH_FMT, { addr: 0x9f348, text: '%s' });
});

test('Render: AllertCash fires only in state 12 with selIdx 0/4', () => {
  for (const sel of [0, 4]) {
    const o = rop3NetRender(createNetMenu({ state: 12 }), { paperMot: 17, selIdx: sel });
    assert.equal(o.allertCash, true, `selIdx ${sel} -> bl @0x8d244 @0x82150`);
    assert.deepEqual(o.pre, { alert: true, alertDraw: { ...ROP3_NET_ALLERT_CASH } });
  }
  for (const sel of [1, 2, 3, 5]) {
    assert.equal(rop3NetRender(createNetMenu({ state: 12 }), { paperMot: 17, selIdx: sel }).allertCash, false);
  }
  for (const s of [11, 13, 14]) {
    assert.equal(rop3NetRender(createNetMenu({ state: s }), { paperMot: 17, selIdx: 0 }).allertCash, false);
  }
  // AllertCash drawing data (@0x8d244: frame + bg rect + 2 centered lines).
  assert.equal(ROP3_NET_ALLERT_CASH.frame.call, 'MenuFrame_DrawPopupY');
  assert.deepEqual(ROP3_NET_ALLERT_CASH.h, { call: 'Gbm_getHeight', gbm: 0x16 });
  assert.deepEqual(ROP3_NET_ALLERT_CASH.lines, [{ text: [10, 0], color: 0xffffff }, { text: [10, 0x26], color: 0xc6beaf }]);
  assert.equal(ROP3_NET_ALLERT_CASH.bg.color, 0x3b352c);
  assert.equal(ROP3_NET_ALLERT_CASH.draw, 'HF_DrawItemTextOutlineH2');
});

test('Render: purchase pre-draws, state-9 main rule, default repaint tail', () => {
  const pre = (s, sel) => rop3NetRender(createNetMenu({ state: s }), { paperMot: 17, selIdx: sel }).pre;
  assert.deepEqual(pre(12, 1), { popup: 0xa6 }); // @0x82138: sel {1,3} -> 0xa6
  assert.deepEqual(pre(12, 3), { popup: 0xa6 });
  assert.deepEqual(pre(12, 2), { popup: 0xa7 }); // sel 2 -> 0xa7
  assert.equal(pre(12, 5), null);
  assert.deepEqual(pre(13, 4), { popup: 0xa6 }); // u16 table @0xa077c = {0xa7,0xa6} indexed by sel-3 @0x82288
  assert.deepEqual(pre(13, 3), { popup: 0xa7 });
  assert.deepEqual(pre(13, 0), { popup: -1 });
  assert.deepEqual(pre(14, 4), { popup: 0xa7 }); // @0x8227c
  assert.equal(pre(14, 3), null);
  // 12/13/14 share the OkPop tail @0x81e54 (main T_CASH[15], raised Y).
  for (const s of [12, 13, 14]) {
    assert.deepEqual(ROP3_NET_DRAW_BY_STATE[s].draw, {
      call: 'MainMenu_drawOkPop', y1: { cy: 0x2d }, y2: { cy: 0x54 }, main: [10, 15], sub: [0, 0x19],
    });
  }
  // State 9 main id: flag!=0 && curSel==0 -> 31 else s8(curSel)+0x1a.
  const mainId = (curSel, cashFlag) => rop3NetRender(createNetMenu({ state: 9 }), { paperMot: 17, curSel, cashFlag }).mainId;
  assert.equal(mainId(0, 1), 31);
  assert.equal(mainId(0, 0), 0x1a);
  assert.equal(mainId(2, 1), 0x1c);
  // Default arm: act pending or touch-state repaints through touch (@0x81a6c).
  const rep = (p) => rop3NetRender(createNetMenu({ state: 15 }), { paperMot: 17, ...p }).repaint;
  assert.equal(rep({}), false);
  assert.equal(rep({ actPending: true }), true);
  assert.equal(rep({ touchState: true }), true);
});

/* ------------------- (i) offline machine ------------------- */

test('Connect return check tolerates {0,-7,-10,-0x13}, else Close', () => {
  for (const r of [0, -7, -10, -0x13]) {
    assert.equal(rop3NetConnectOutcome(r).close, false, `mx ${r} @0x7febc`);
  }
  for (const r of [1, -1, -8, -0x14]) {
    const o = rop3NetConnectOutcome(r);
    assert.equal(o.close, true, `mx ${r}`);
    assert.ok(calls(o).includes('Network_Close'));
  }
});

test('netConnectCB: entry!=0->Error; MX ret >=0/-7/-0x13 ok else Error', () => {
  const e = rop3NetConnectCB(1, 0); // bne @0x7f980
  assert.equal(e.kind, 'error');
  assert.equal(rop3NetConnectCB(-7, 0).kind, 'error'); // entry -7 is NOT tolerated
  for (const r of [0, 5, -7, -0x13]) {
    assert.equal(rop3NetConnectCB(0, r).kind, 'net-cb-ok', `mx ${r}`);
  }
  for (const r of [-1, -8, -10, -0x14]) {
    assert.equal(rop3NetConnectCB(0, r).kind, 'error', `mx ${r}`); // -10 tolerated by Connect, NOT here
  }
  // Error tails re-read the live server type: SMS failures reach state 23.
  assert.equal(rop3NetConnectCB(1, 0, { serverType: 4 }).to, 23);
  assert.equal(rop3NetConnectCB(0, -1, { serverType: 4 }).to, 23);
  assert.equal(rop3NetConnectCB(0, -1, { serverType: 0 }).to, 2);
});

test('ConnectBegin: type arm, changeNetState(0,1), Close-first, timer arm', () => {
  const st0 = createNetMenu();
  const b0 = rop3NetConnectBegin(st0, 0);
  assert.deepEqual([b0.kind, b0.to, b0.closeFirst, b0.armTimer], ['connect-begin', 1, false, true]);
  assert.ok(calls(b0).includes('Network_setServerType,0'));
  assert.ok(calls(b0).includes('Network_setMyData'));
  assert.ok(calls(b0).includes('Network_setMyPhoneNum'));
  assert.ok(calls(b0).includes('GameMenu_changePaperState,18')); // state-1 paper via (0,1)
  assert.ok(!calls(b0).some((c) => c.startsWith('Text_loadText')), 'r0=0: no init @0x7fe5c');
  assert.equal(st0.state, 1);
  assert.ok(calls(b0).includes('NetMenu_ArmConnTimer'));
  const stF = createNetMenu();
  const bF = rop3NetConnectBegin(stF, 4, { flag: 1 }); // open flag -> Close-first @0x7fee0
  assert.equal(bF.closeFirst, true);
  assert.ok(calls(bF).includes('Network_Close'));
  assert.ok(calls(bF).includes('NetMenu_ArmConnTimer'));
  const st1 = createNetMenu();
  const b1 = rop3NetConnectBegin(st1, 1, { selIdx: 2, cashTable: [100, 200, 300] });
  assert.ok(calls(b1).includes('CashMain_getSelIdx'));
  assert.ok(calls(b1).includes('Network_setCashValue,300'));
});

test('Error: serverType low-byte==4->state 23 else 2, +framerate+Close', () => {
  const e4 = rop3NetErrorOutcome(4);
  assert.equal(e4.to, 23);
  for (const t of [0, 1, 2, 5, 6, null]) {
    assert.equal(rop3NetErrorOutcome(t).to, 2, `serverType ${t}`);
  }
  assert.ok(calls(e4).includes('MyTimer_setFrameRateMenu'));
  assert.ok(calls(e4).includes('Network_Close'));
  assert.ok(calls(e4).includes('NetMenu_changeNetState,0,23'));
});

test('checkConnTime: idle/sentinel, 50 s gate, state-1 Error vs 43+DSP_Close', () => {
  assert.equal(ROP3_NET_TIMEOUT_MS, 50000); // 0xc300+0x50 @0x7fd14
  const idle = rop3NetCheckConnTime(createNetMenu({ state: 1 }), {});
  assert.deepEqual([idle.armed], [false]);
  const armed = { startHi: 0, startLo: 1000 };
  assert.equal(rop3NetCheckConnTime(createNetMenu({ state: 1 }), { ...armed, elapsedMs: 50000 }).timeout, false);
  assert.equal(rop3NetCheckConnTime(createNetMenu({ state: 1 }), { ...armed, elapsedMs: -5 }).timeout, false);
  const e1 = rop3NetCheckConnTime(createNetMenu({ state: 1 }), { ...armed, elapsedMs: 50001 });
  assert.equal(e1.kind, 'error'); // b Error @0x7fd28
  assert.equal(e1.to, 2);
  const e14 = rop3NetCheckConnTime(createNetMenu({ state: 1 }), { ...armed, elapsedMs: 50001, serverType: 4 });
  assert.equal(e14.to, 23); // SMS timeout reaches the SMS error screen
  const t43 = rop3NetCheckConnTime(createNetMenu({ state: 0 }), { ...armed, elapsedMs: 60000 });
  assert.equal(t43.to, 43);
  assert.ok(calls(t43).includes('DSP_Close'));
  assert.ok(calls(t43).includes('NetMenu_changeNetState,0,43'));
});

test('Close disarms the timer; HideNotify gates Error on connType+flag', () => {
  const c = rop3NetClose();
  assert.ok(calls(c).includes('MX_netClose'));
  assert.ok(calls(c).includes('NetMenu_DisarmConnTimer'));
  for (const ct of [4, 5]) {
    assert.equal(rop3NetHideNotify(createNetMenu({ connType: ct }), 1).error, false);
  }
  assert.equal(rop3NetHideNotify(createNetMenu({ connType: 0 }), 0).error, false);
  const h = rop3NetHideNotify(createNetMenu({ connType: 0 }), 1);
  assert.equal(h.error, true);
  assert.equal(h.errorOutcome.kind, 'error');
  assert.equal(rop3NetHideNotify(createNetMenu({ connType: 0 }), 1, { serverType: 4 }).errorOutcome.to, 23);
});

test('[SB-19] staged content.json carries t/T_NET as Text bank 8 (12 entries; NetMenu error/rank texts)', () => {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/content.json'), 'utf8'));
  const b = c.textBanks['t/T_NET'];
  assert.equal(b.entries.length, 12);
  assert.equal(b.entries[8], '위');
  assert.equal(b.entries[10], '기록없음');
  assert.ok(b.entries[0].startsWith('\\문제가 발생해'));
  assert.equal(ROP3_TEXT_BANKS[8], 't/T_NET');
});

/** ===================== [SB-19 step 3] netmenu-draw call lists ===================== */
const DRAW_CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/content.json'), 'utf8'));
const drawTextOf = (tok) => rop3NotebookText(tok, { bankText: (b, id) => DRAW_CONTENT.textBanks?.[ROP3_TEXT_BANKS[b]]?.entries?.[id] ?? null });
const DRAW_LCD = { W: 240, H: 400, CX: 120, CY: 200 };
function drawCalls(stObj, dataOver = {}, fxOver = {}, envOver = {}) {
  const fx = { cm: nbCmEffState(), connRect: 0, ...fxOver };
  const calls = describeRoP3NetMenuCalls(
    createNetMenu(stObj),
    { records: [], rankCount: 0, rankFlag: 0, cashSel: 0, isTouchPhone: 1, year: 2026, month: 10, textOf: drawTextOf, ...dataOver },
    fx,
    { paperMot: 0x11, maxFrame: () => 3, lcd: DRAW_LCD, gui16: [120, 30], frameNo: 0, ...envOver },
  );
  return { calls, fx };
}
const findCall = (calls, name, ...prefix) => calls.find((c) => c[0] === name && prefix.every((v, i) => c[i + 1] === v));
const bodyCall = (calls) => calls.find((c) => c[0] === 'HF_DrawTextAnchorH2');

test('[SB-19 draw 1] paper gate (mot-0x11)<=1 @0x81828: 0x0f draws the backdrop only', () => {
  assert.deepEqual(drawCalls({ state: 0 }, {}, {}, { paperMot: 0x0f }).calls, [['GameMenu_drawDefaultBg']]);
  for (const mot of [0x11, 0x12]) {
    assert.equal(drawCalls({ state: 0 }, {}, {}, { paperMot: mot }).calls[1][0], 'MainMenu_drawTitle');
  }
});

test('[SB-19 draw 2] ct 0 state 0 menuSel 1: title/subtitle/body + 예 selected (@0x8185c/@0x818e4/@0x6f25c)', () => {
  const { calls } = drawCalls({ state: 0, connType: 0, menuSel: 1 });
  assert.deepEqual(calls[1], ['MainMenu_drawTitle']);
  assert.deepEqual(calls[2], ['MainMenu_drawSubTitle', 'T5:25', 73]);
  assert.deepEqual(bodyCall(calls), ['HF_DrawTextAnchorH2', 'BUF', 120, 192, 220, 'T5:40', 0, 0, 0, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 79, 284, 'T0:0', 2, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH'), ['HF_DrawTextAnchorH', 'BUF', 161, 284, 'T0:1', undefined, 1]);
  const sp = findCall(calls, 'sp');
  assert.deepEqual([sp[5], sp[6]], [44, 273]);
});

test('[SB-19 draw 3] menuSel 0: 아니오 selected with outline 6, CMEff x 126', () => {
  const { calls } = drawCalls({ state: 0, connType: 0, menuSel: 0 });
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 161, 284, 'T0:1', 6, 1]);
  assert.equal(findCall(calls, 'sp')[5], 126);
});

test('[SB-19 draw 4] ct 7 state 30: plate 0xb, no title/subtitle, outline text @0x81d60', () => {
  const { calls } = drawCalls({ state: 30, connType: 7 });
  assert.deepEqual(calls[1], ['Gbm_DrawGbmImg', '@_cMMImage', 0xb, 10, 120, 9]);
  assert.equal(findCall(calls, 'MainMenu_drawTitle'), undefined);
  assert.equal(findCall(calls, 'MainMenu_drawSubTitle'), undefined);
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 120, 220, 'T6:5', 0x494949, 1]);
});

test('[SB-19 draw 5] state 1 connecting bars + even-frame counter step (@0x81bdc-@0x81c5c)', () => {
  const { calls, fx } = drawCalls({ state: 1, connType: 0 }, {}, { connRect: 2 }, { frameNo: 4 });
  assert.deepEqual(findCall(calls, 'Gbm_DrawGbmImg', '@_cMMImage', 1), ['Gbm_DrawGbmImg', '@_cMMImage', 1, 120, 192, 0x11]);
  const bars = calls.filter((c) => c[0] === 'DM_FillRectRGB' && c[3] === 223);
  assert.equal(bars.length, 7);
  assert.deepEqual(bars.map((b) => b[2]), [83, 94, 105, 116, 127, 138, 149]);
  assert.deepEqual(bars.map((b) => [b[4], b[5]]), Array(7).fill([9, 5]));
  assert.equal(bars[2][6], 0x39332a);
  assert.ok(bars.every((b, i) => i === 2 || b[6] === 0x706c65));
  assert.equal(fx.connRect, 3);
  assert.equal(drawCalls({ state: 1 }, {}, { connRect: 2 }, { frameNo: 5 }).fx.connRect, 2);
  assert.equal(drawCalls({ state: 1 }, {}, { connRect: 7 }, { frameNo: 4 }).fx.connRect, 0);
});

test('[SB-19 draw 6] state 3 empty board: the native personal footer draws 0위 / 0% / 미해결 (@0x8139c/@0x810a8)', () => {
  const rec0 = { rankNum: 0, percent: 0, clearCnt: 0, playTime: 359999, phone: '', timer: 0 };
  const { calls } = drawCalls({ state: 3, connType: 0 }, { records: [rec0], rankCount: 0 });
  assert.deepEqual(findCall(calls, 'DM_DrawRectRGB'), ['DM_DrawRectRGB', 'BUF', 23, 264, 190, 48, 0x969087]);
  const fills = calls.filter((c) => c[0] === 'DM_FillRectBlendingRGB' && c[5] === 0x17);
  assert.deepEqual(fills.map((f) => f[3]), [155, 183, 211]);
  // NetMenu_drawRankDetail @0x8113c-@0x81178 formats _cRankData[0] with NO
  // zero-rank test: the empty board still draws the personal footer (0위).
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 137), ['DM_FillRectRGB', 'BUF', 137, 282, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'HF_DrawText', 'BUF', 35), ['HF_DrawText', 'BUF', 35, 283, 'S:0위']);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 124), ['HF_DrawTextAnchorH', 'BUF', 124, 283, 'S:0%', undefined, 2]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 174), ['HF_DrawTextAnchorH', 'BUF', 174, 283, 'T8:9', undefined, 1]);
  assert.equal(findCall(calls, 'HF_DrawTextOutline'), undefined, 'no 1st label on an empty board');
});

test('[SB-19 draw 7] state 3 one row: 1st label, separators, 55%, 99:59:59 (@0x80d80)', () => {
  const rec0 = { rankNum: 1, percent: 55, clearCnt: 3, playTime: 359999, phone: '', timer: 600 };
  const rec1 = { rankNum: 1, percent: 55, clearCnt: 3, playTime: 359999, phone: '', timer: 600 };
  const { calls } = drawCalls({ state: 3, connType: 0 }, { records: [rec0, rec1], rankCount: 1 });
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 37, 162, 'T8:5', 0x332f28, 0]);
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 103), ['DM_FillRectRGB', 'BUF', 103, 161, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 148), ['DM_FillRectRGB', 'BUF', 148, 161, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 136), ['HF_DrawTextAnchorH', 'BUF', 136, 162, 'S:55%', undefined, 2]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 181), ['HF_DrawTextAnchorH', 'BUF', 181, 162, 'S:99:59:59', undefined, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawText', 'BUF', 35), ['HF_DrawText', 'BUF', 35, 283, 'S:1위']);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 174), ['HF_DrawTextAnchorH', 'BUF', 174, 283, 'S:99:59:59', undefined, 1]);
});

test('[SB-19 draw 8] state 4: separator 124, 기록없음 at 168/142, rank anchored at 81', () => {
  const rec0 = { rankNum: 0, percent: 0, clearCnt: 0, playTime: 0, phone: '', timer: 600 };
  const rec1 = { rankNum: 1, percent: 0, clearCnt: 0, playTime: 0, phone: '', timer: 600 };
  const { calls } = drawCalls({ state: 4, connType: 1 }, { records: [rec0, rec1], rankCount: 1, rankFlag: 0 });
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 124), ['DM_FillRectRGB', 'BUF', 124, 161, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 168), ['HF_DrawTextAnchorH', 'BUF', 168, 162, 'T8:10', undefined, 1]);
  // NetMenu_drawRankDetail @0x811a4-@0x81240 draws the personal footer with no
  // zero-rank test: rankNum 0 still prints 0위 and the rankFlag-0 기록없음 cell.
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 142), ['HF_DrawTextAnchorH', 'BUF', 142, 283, 'T8:10', undefined, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 81), ['HF_DrawTextAnchorH', 'BUF', 81, 283, 'S:0위', undefined, 2]);
});

test('[SB-19 draw 9] state 5 survey grid + title/desc rules (@0x814b8)', () => {
  const { calls } = drawCalls({ state: 5, connType: 6, surveyAnswer: 5, surveyRow: 0 }, { year: 2026, month: 10 });
  const cells = calls.filter((c) => c[0] === 'DM_FillRectBlendingRGB' && c[4] === 0x22 && c[5] === 0x17);
  assert.equal(cells.length, 6);
  assert.deepEqual(cells.map((c) => [c[2], c[3]]), [[62, 177], [102, 177], [142, 177], [62, 205], [102, 205], [142, 205]]);
  const borders = calls.filter((c) => c[0] === 'Constant_drawBorderRect');
  assert.deepEqual(borders.map((c) => [c[1], c[2]]), [[62, 177]], 'cursor border only on cell 0');
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 120, 276, 'T5:30', 0x494949, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH2'), ['HF_DrawTextAnchorH2', 'BUF', 120, 296, 0xc4, 'T5:36', 0, 0, 0, 1]);
  const row5 = drawCalls({ state: 5, connType: 6, surveyAnswer: 5, surveyRow: 5 }, { year: 2026, month: 10 }).calls;
  assert.deepEqual(findCall(row5, 'HF_DrawTextOutline').slice(4, 5), ['S:-']);
  assert.equal(findCall(row5, 'HF_DrawTextAnchorH2')[5], 'T5:38');
  const row5zero = drawCalls({ state: 5, connType: 6, surveyAnswer: 5, surveyRow: 5 }, { year: 0, month: 0 }).calls;
  assert.equal(findCall(row5zero, 'HF_DrawTextAnchorH2')[5], 'T5:36');
});

test('[SB-19 draw 10] state 9 body token: touch phone + sel 0 -> T10:31, sel 1 -> T10:27 (@0x81f88)', () => {
  const c0 = drawCalls({ state: 9, connType: 2, menuSel: 1 }, { cashSel: 0 }).calls;
  assert.deepEqual([bodyCall(c0)[3], bodyCall(c0)[5]], [185, 'T10:31']);
  const c1 = drawCalls({ state: 9, connType: 2, menuSel: 1 }, { cashSel: 1 }).calls;
  assert.equal(bodyCall(c1)[5], 'T10:27');
});

test('[SB-19 draw 11] state 10 sprintf body: T_CASH 12 with price 700 (@0x8202c)', () => {
  const { calls } = drawCalls({ state: 10, connType: 2, menuSel: 1 }, { cashSel: 3 });
  const body = bodyCall(calls)[5];
  assert.ok(body.startsWith('S:'));
  assert.ok(body.includes('실제 현금 700원'), body);
});

test('[SB-19 draw 12] state 11: _imgWon at (55,284), SKT 예 outline 2, CMEff x 38 (@0x81f24)', () => {
  const { calls } = drawCalls({ state: 11, connType: 2, menuSel: 1 }, { cashSel: 0 });
  assert.deepEqual(findCall(calls, 'GM_DrawEffect'), ['GM_DrawEffect', 55, 284, '_imgWon', 0, 0x10, 0, 100, 100, 0, 0xff, 5, 9]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 77, 284, 'S:예', 2, 1]);
  assert.equal(findCall(calls, 'sp')[5], 38);
});

test('[SB-19 draw 13] state 12: dim + AllertCash (sel 0) / item popup 0xa7 (sel 2) (@0x81e30/@0x8d244)', () => {
  const { calls } = drawCalls({ state: 12, connType: 2 }, { cashSel: 0 });
  assert.deepEqual(findCall(calls, 'DM_FillRectAlphaRGB'), ['DM_FillRectAlphaRGB', 'BUF', 0, 0, 240, 400, 10, 0]);
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 54), ['DM_FillRectRGB', 'BUF', 54, 200, 0x86, 1, 0x3b352c]);
  const lines = calls.filter((c) => c[0] === 'HF_DrawItemTextOutlineH2');
  assert.deepEqual(lines.map((c) => [c[3], c[5]]), [[185, 'T10:0'], [204, 'T10:38']]);
  assert.deepEqual(findCall(calls, 'EventMgr_drawDnArrow'), ['EventMgr_drawDnArrow', 211, 212]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH2'), ['HF_DrawTextAnchorH2', 'BUF', 120, 245, 220, 'T10:15', 0, 0, 0, 1]);
  const c2 = drawCalls({ state: 12, connType: 2 }, { cashSel: 2 }).calls;
  assert.ok(c2.some((c) => c[0] === 'Item_drawItemIcon' && c[3] === 0xa7), 'sel 2 -> popup item 0xa7');
});

test('[SB-19 draw 14] state 13 pre-draw: sel 3 -> 0xa7, sel 4 -> 0xa6 (@0xa077c)', () => {
  const icon = (sel) => drawCalls({ state: 13, connType: 2 }, { cashSel: sel }).calls.find((c) => c[0] === 'Item_drawItemIcon');
  assert.equal(icon(3)[3], 0xa7);
  assert.equal(icon(4)[3], 0xa6);
});

test('[SB-19 draw 15] okPop bodies: state 43 T6:16 y209, state 35 y175, state 2 T8:0 y209', () => {
  const b43 = bodyCall(drawCalls({ state: 43, connType: 7 }).calls);
  assert.deepEqual([b43[3], b43[5]], [209, 'T6:16']);
  const b35 = bodyCall(drawCalls({ state: 35, connType: 7 }).calls);
  assert.deepEqual([b35[3], b35[5]], [175, 'T6:10']);
  const b2 = bodyCall(drawCalls({ state: 2, connType: 0 }).calls);
  assert.deepEqual([b2[3], b2[5]], [209, 'T8:0']);
});

test('[SB-19 mfix A-04] state-16 shortage text is the exact CP949 C-string @0xa07d0 read from the guest binary', (t) => {
  const guestPath = path.join(ROOT, '.analysis/rop3/native/guest3.arm32');
  if (!exists(guestPath)) { t.skip('guest3.arm32 not present'); return; }
  const elf = fs.readFileSync(guestPath);
  const u32 = (o) => elf.readUInt32LE(o);
  const phoff = u32(0x1c); const phentsize = elf.readUInt16LE(0x2a); const phnum = elf.readUInt16LE(0x2c);
  let off = -1;
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (u32(p) !== 1) continue; // PT_LOAD
    const pOff = u32(p + 4); const pVa = u32(p + 8); const pFilesz = u32(p + 16);
    if (0xa07d0 >= pVa && 0xa07d0 < pVa + pFilesz) off = pOff + (0xa07d0 - pVa);
  }
  assert.ok(off >= 0, 'VA 0xa07d0 is inside a PT_LOAD segment');
  let end = off;
  while (elf[end] !== 0) end += 1;
  const nativeText = new TextDecoder('euc-kr').decode(elf.subarray(off, end));
  assert.equal(nativeText, '정보료 상한알 또는 선불 잔액이 부족하여 구매하실 수 없습니다.');
  assert.equal(ROP3_NET_STR_SHORTAGE.text, nativeText);
  const { calls } = drawCalls({ state: 16, connType: 2 });
  assert.equal(bodyCall(calls)[5], `S:${nativeText}`);
});

test('[SB-19 draw 16] state-0 and state-3 call lists replay through rop3NotebookOps without an unmapped call', () => {
  const ctx = { text: drawTextOf, lcd: DRAW_LCD, mainSel: 0, frameNo: 0, paperMot: () => 0x11, defaultBg: () => [], bg: () => [], paper: () => [] };
  const rec0 = { rankNum: 0, percent: 0, clearCnt: 0, playTime: 359999, phone: '', timer: 0 };
  for (const { calls } of [drawCalls({ state: 0, connType: 0, menuSel: 1 }), drawCalls({ state: 3, connType: 0 }, { records: [rec0], rankCount: 0 })]) {
    assert.doesNotThrow(() => rop3NotebookOps(calls, ctx));
  }
});

test('[SB-19 mfix A-01] final painter text ops: an empty board draws the native 0위 footer; a played board displays 1위', () => {
  const ctx = { text: drawTextOf, lcd: DRAW_LCD, mainSel: 0, frameNo: 0, paperMot: () => 0x11, defaultBg: () => [], bg: () => [], paper: () => [] };
  const textsOf = (calls) => rop3NotebookOps(calls, ctx).filter((op) => typeof op.text === 'string').map((op) => op.text);
  const fresh = { rankNum: 0, percent: 0, clearCnt: 0, playTime: 359999, phone: '', timer: 0 };
  const emptyTexts = textsOf(drawCalls({ state: 3, connType: 0 }, { records: [fresh], rankCount: 0 }).calls);
  assert.ok(emptyTexts.includes('0위'), `empty board texts: ${JSON.stringify(emptyTexts)}`);
  assert.ok(emptyTexts.includes('0%'), `empty board texts: ${JSON.stringify(emptyTexts)}`);
  const played = { rankNum: 1, percent: 55, clearCnt: 3, playTime: 359999, phone: '', timer: 600 };
  const playedTexts = textsOf(drawCalls({ state: 3, connType: 0 }, { records: [played, played], rankCount: 1 }).calls);
  assert.ok(playedTexts.some((t) => t === '1위'), `played board texts: ${JSON.stringify(playedTexts)}`);
});
