// RoP3 notebook / collection leaves vs the native render routines run on the
// real instruction words (tools/rop-audit/rop3-notebook-cpu.py ->
// tests/fixtures/rop3-parity-notebook/native-vectors.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as NB from '../src/render/rop3/notebook.js';
import { parseSpriteRecord3, getMaxFrame3 } from '../src/resources/rop3/sprites.js';
import * as CATNS from '../src/resources/rop3/catalogs3.js';
import { rope3TextWidth, rope3LineCount } from '../src/render/rop3/text.js';
import { rop3MiniMapIdxS8 } from '../src/game/rop3/state3.js';

const ROOT = resolve(import.meta.dirname, '..');
const V = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-notebook/native-vectors.json'), 'utf8'));
const LCD = { W: V.source.lcd[0], H: V.source.lcd[1], CX: V.source.lcd[0] >> 1, CY: V.source.lcd[1] >> 1 };
const CMEFF_MAX = V.maxFrame._SprCMEff;
const maxFrame = (key, action) => {
  assert.equal(key, 'CMEFF');
  return CMEFF_MAX[action];
};
const CONTENT = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/content.json'), 'utf8'));
const CAT = CATNS.loadRoP3Catalogs(JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/catalogs.json'), 'utf8')));
const textOf = (tok) => NB.rop3NotebookText(tok, {
  cat: CAT, fns: CATNS, bankText: (b, id) => CONTENT.textBanks?.[CATNS.ROP3_TEXT_BANKS[b]]?.entries?.[id] ?? null,
});
const textWidth = (tok) => NB.rop3HfGetWidth(textOf(tok) ?? '');
// MenuFrame_initPageText's HF_GetLineCount: the native byte walk over the
// catalog string (+ the byte past it) — pinned by the pagewrap vectors below.
const lineCount = (tok, w) => {
  const raw = NB.rop3CatalogTextBytes(CAT, tok);
  return raw ? NB.rop3NativeWrap(raw, w).pageLineCount : rope3LineCount(textOf(tok) ?? '', w);
};
const charInfoOf = (ch) => ({ sex: CATNS.getCharSex(CAT, ch), age: CATNS.getCharAge(CAT, ch), height: CATNS.getCharHeight(CAT, ch) });
const notShowOf = (c) => (ch) => {
  const idx = c.sw.GameData_getShowCharArrayIdx[ch] ?? -1;
  return idx === -1 ? 0 : (c.sw.GameData_getSwitchShowChar[ch] === 0 ? 1 : 0);
};
const pokes = (c) => Object.fromEntries(c.poke.map(([sym, , off, val]) => [`${sym}+${off}`, val]));
/** The recorder writes CMEff sprites as the stack copy ('STK'). */
const nat = (calls) => calls.map((x) => (x[0] === 'sp' && x[1] === 'STK' ? ['sp', 'CMEFF', ...x.slice(2)] : x));

test('notebook: SP_getMaxFrame over s/SPR_CM_EFF matches the parsed sprite record', () => {
  const sp = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/sprites.json'), 'utf8')).sprites
    .find((s) => s.kind === 'definition' && s.name === 's/SPR_CM_EFF');
  const rec = parseSpriteRecord3(Uint8Array.from(sp.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_CM_EFF');
  for (let a = 0; a < 20; a += 1) assert.equal((getMaxFrame3(rec, a, 0) << 24) >> 24, CMEFF_MAX[a], `action ${a}`);
});

test('notebook: MenuFrame setMenu/setPage/keyUpDownRow/keyLeftRight/getCurPage match the native struct math', () => {
  for (const v of V.menuFrame) {
    const [b4, cols, count, per] = v.cfg;
    const fresh = () => NB.nbSetPage(NB.nbSetMenu(b4, cols, count), per);
    const m0 = fresh();
    assert.deepEqual([m0.count, m0.b4, m0.cols, m0.perPage, m0.pages], v.struct);
    for (const [key, ret, cur, page] of v.keys) {
      const m = fresh();
      m.cur = v.cur;
      const r = [-1, -2, 0x32, 0x38].includes(key) ? NB.nbKeyUpDownRow(m, key) : NB.nbKeyLeftRight(m, key);
      assert.deepEqual([r, m.cur, NB.nbGetCurPage(m)], [ret, cur, page], `${v.cfg} cur ${v.cur} key ${key}`);
    }
  }
});

test('notebook: MissionMenu_Render / drawMission / drawIcon call lists match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'mission');
  assert.ok(cases.length >= 24);
  for (const c of cases) {
    const p = pokes(c);
    const st = { mm: NB.nbMissionMenuInit(), cm: NB.nbCmEffState(), openMission: p['_iOpenMission+0'] };
    st.mm.cur = p['_missionMenu+0'];
    NB.nbChangeCmEff(st.cm, 0, 0x0f);
    NB.nbChangeCmEff(st.cm, 1, 0x11);
    const sw = c.sw.GameData_getMissionSwitch;
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3MissionNative({
        st, inGame: p['_bInGame+0'] === 1, paperMot: p['_iGmPaperSprMot+0'], getSwitch: (i) => sw[i] ?? 0, maxFrame, lcd: LCD,
      }));
    }
    const want = nat(c.calls).map((x) => (x[0] === 'HF_DrawTextAnchorH2' ? [...x.slice(0, 8), null, x[9]] : x));
    for (const x of nat(c.calls)) if (x[0] === 'HF_DrawTextAnchorH2') assert.ok(x[8] > 0);
    assert.deepEqual(calls, want, JSON.stringify(c.poke));
  }
});

test('notebook: MiniMap_Render call lists match the native routine (shown / popup / goal / no goal)', () => {
  const cases = V.cases.filter((c) => c.leaf === 'minimap');
  assert.equal(cases.length, 16);
  for (const c of cases) {
    const p = pokes(c);
    const calls = NB.describeRoP3MiniMapNative({
      on: p['_isMipimapOn+0'] === 1, idx: p['_iMiniMapIdx+0'], paperMot: p['_iGmPaperSprMot+0'],
      floor: p['_iMnMapFloor+0'], mot: p['_iMnMapMotIdx+0'], goal: p['_iGoalIdx+0'], lcd: LCD,
    });
    assert.deepEqual(calls, nat(c.calls), JSON.stringify(c.poke));
  }
});

test('notebook: miniMapFloorMot matches MiniMap_getCurFloor @0x865a8 / getCurMapMot @0x86534 for every reachable idx', async () => {
  const { miniMapFloorMot } = await import('../src/resources/rop3/catalogs3.js');
  for (const [idx, floor, mot] of V.floorMot) {
    let fm = null;
    try { fm = miniMapFloorMot(idx); } catch { fm = null; }
    assert.deepEqual(fm && [fm.floor, fm.mot], [floor, mot], `idx ${idx}`);
  }
});

test('notebook: CharMenu_Render / drawBg call lists match the native routine (in game + collection, paging, cursor states)', () => {
  const cases = V.cases.filter((c) => c.leaf === 'char');
  assert.ok(cases.length >= 30);
  for (const c of cases) {
    const p = pokes(c);
    const inGame = p['_bInGame+0'] === 1;
    const sw = c.sw.GameData_getSwitchChar;
    const show = c.sw.GameData_getSwitchShowChar;
    const showIdx = c.sw.GameData_getShowCharArrayIdx;
    const { ids } = NB.nbCountEnableChar(1, { inGame, getSwitchChar: (i) => sw[i], getListUpChar: (i) => c.sw.GameData_getSwitchListUpChar[i] });
    const st = NB.nbCharOpen({ ids, inGame });
    const cur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
    // the recorder's pre-calls: init(1) + selChar(cur) (CMEff 0 action 4)
    st.cm = NB.nbCmEffState();
    NB.nbCharSel(st, cur);
    const notShow = (ch) => {
      const idx = showIdx[ch] ?? -1;
      return idx === -1 ? 0 : (show[ch] === 0 ? 1 : 0);
    };
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3CharMenuNative({
        st, inGame, paperMot: p['_iGmPaperSprMot+0'], getSwitchChar: (ch) => sw[ch] ?? 0, notShow, charCnt: p['_iCharCnt+0'], maxFrame, lcd: LCD,
      }));
    }
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

function charInfoState(c) {
  const p = pokes(c);
  const inGame = p['_bInGame+0'] === 1;
  const sw = c.sw.GameData_getSwitchChar;
  const { ids } = NB.nbCountEnableChar(1, { inGame, getSwitchChar: (i) => sw[i], getListUpChar: (i) => c.sw.GameData_getSwitchListUpChar[i] });
  const ccur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
  const icur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_charInfoMenu')[4];
  const prof = (id) => c.sw.GameData_getSwitchProfile[id] ?? 0;
  const info = NB.nbCharInfoOpen({ ch: ids[ccur], getSwitchProfile: prof });
  info.mm.cur = icur;
  return { p, inGame, ids, ccur, icur, info, prof, sw };
}

test('notebook: CharInfoMenu_Render / drawBg / drawIcon / drawTitle call lists match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'charinfo');
  assert.ok(cases.length >= 20);
  for (const c of cases) {
    const { p, inGame, ids, ccur, info, prof, sw } = charInfoState(c);
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3CharInfoNative({
        st: info, inGame, paperMot: p['_iGmPaperSprMot+0'], charCh: ids[ccur], getSwitchChar: (ch) => sw[ch] ?? 0,
        getSwitchProfile: prof, notShow: notShowOf(c), info: charInfoOf, textWidth, textOf, maxFrame, lcd: LCD,
      }));
    }
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

test('notebook: CharDscMenu_Render / selectInfo / initPageText / keyPageText match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'chardsc');
  assert.ok(cases.length >= 50);
  for (const c of cases) {
    const { p, inGame, icur, info, prof } = charInfoState(c);
    const opt7 = c.pre.find((x) => x[0] === '_poke' && x[1] === '_iOptionSel')[4];
    const dsc = NB.nbCharDscSelect({ info, idx: icur, inGame, lineCount, scrollMode: opt7, lcd: LCD, getSwitchProfile: prof });
    for (const x of c.pre) if (x[0] === 'MenuFrame_keyPageText') NB.nbKeyPageText(dsc.pt, x[1]);
    const calls = NB.describeRoP3CharDscNative({ info, dsc, inGame, paperMot: p['_iGmPaperSprMot+0'], textWidth, lcd: LCD });
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

const textLen = (tok) => NB.rop3TextByteLen(textOf(tok) ?? '');
function keywordState(c) {
  const p = pokes(c);
  const inGame = p['_bInGame+0'] === 1;
  const sw = c.sw.GameData_getSwitchKeyword;
  const cat = c.pre.find((x) => x[0] === '_poke' && x[1] === '_keyWordType')[4];
  const cur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_keyWordMenu')[4];
  const get = (id) => sw[id] ?? 0;
  const categoryOf = (id) => CATNS.getKeywordCategory(CAT, id);
  const st = NB.nbKeywordInit({ cat, tab: 0, cm: NB.nbCmEffState(), inGame }, { inGame, getSwitchKeyword: get, categoryOf });
  NB.nbChangeCmEff(st.cm, 0, 9);
  NB.nbChangeCmEff(st.cm, 1, 7);
  st.mm.cur = st.mm.count > 0 ? Math.min(cur, st.mm.count - 1) : cur; // the recorder's _clamp
  const ctx = {
    getSwitchKeyword: get, roomOf: (id) => CATNS.getKeywordRoomIdx(CAT, id), charOf: (id) => CATNS.getKeywordGetChar(CAT, id),
    miniMapIdx: p['_iMiniMapIdx+0'], keyCnt: p['_iKeyCnt+0'], textWidth, textOf, textLen, maxFrame,
  };
  return { p, inGame, st, ctx, get, cur: st.mm.cur };
}

test('notebook: KeywordMenu_Render / drawBg / drawTab / drawIcon call lists match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'keyword');
  assert.ok(cases.length >= 40);
  for (const c of cases) {
    const { p, inGame, st, ctx } = keywordState(c);
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3KeywordNative({ st, inGame, paperMot: p['_iGmPaperSprMot+0'], lcd: LCD, ...ctx }));
    }
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

test('notebook: KeywordDscMenu_Render / selectKeyword / drawText / close-up image match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'keyworddsc');
  assert.ok(cases.length >= 30);
  for (const c of cases) {
    const { p, inGame, st, get, cur } = keywordState(c);
    const dsc = NB.nbKeywordDscSelect({
      kw: st, idx: cur, inGame, getSwitchKeyword: get, imgOf: (id) => CATNS.getKeywordImgIdx(CAT, id), lineCount, scrollMode: 0, lcd: LCD,
    });
    const calls = NB.describeRoP3KeywordDscNative({
      kw: st, dsc, inGame, paperMot: p['_iGmPaperSprMot+0'], imgShown: p['_isKeyImgShow+0'] === 1, getSwitchKeyword: get, textWidth, textLen, maxFrame, lcd: LCD,
    });
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

test('notebook: TimeLine_Render / drawTimeLine / Init start pages match the native routine (menu + quick)', () => {
  const cases = V.cases.filter((c) => c.leaf === 'timeline');
  assert.ok(cases.length >= 16);
  for (const c of cases) {
    const p = pokes(c);
    const pre = (sym) => c.pre.find((x) => x[0] === '_poke' && x[1] === sym)[4];
    const data = c.pre.find((x) => x[0] === '_bytes')[2];
    const st = NB.nbTimeLineOpen({ quick: pre('_isTimeQuick') === 1, charCurIdx: pre('_iTimeCharCurIdx'), timeCurIdx: pre('_iTimeTimeCurIdx') });
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3TimeLineNative({
        st, paperMot: p['_iGmPaperSprMot+0'], data, charOn: (ch) => c.sw.GameData_getSwitchTimeCharOn[ch] ?? 0, textLen, maxFrame, lcd: LCD,
      }));
    }
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre.slice(0, 4)]));
  }
});

/* ------------------------------ input vectors ------------------------------ */
// The leaves' KeyPressed / KeyProc / checkTouchPoint ran on the real words
// with their side-effect callees logged: the port's outcome must name the
// same transitions and leave the same cursor / page / CMEff state.
const MAJOR = new Set(['GameMenu_select', 'GameMenu_LeftRight', 'DetailMenu_Close', 'CollMain_OnMsgOpen', 'GameFrame_SetElementFunc',
  'CharInfoMenu_OnMsgOpen', 'CharMenu_OnMsgOpen', 'CharDscMenu_OnMsgOpen', 'KeywordDscMenu_OnMsgOpen', 'KeywordMenu_OnMsgOpen', 'MainFrame_KeyPressed',
  'KeywordDscMenu_loadKeywordImg', 'KeywordDscMenu_releaseKeywordImg']);
const ARG = new Set(['GameMenu_select', 'MainFrame_KeyPressed', 'GameMenu_LeftRight']);
const major = (log) => log.filter((x) => MAJOR.has(x[0])).map((x) => (ARG.has(x[0]) ? `${x[0]}(${x[1]})` : x[0]));
const IN = (leaf) => V.input.filter((c) => c.leaf === leaf);
const ipoke = (c, sym) => c.poke.find((x) => x[0] === sym)?.[3] ?? c.pre.find((x) => x[0] === '_poke' && x[1] === sym)?.[4];
import { isMovingPaperMot } from '../src/render/rop3/menu.js';

test('notebook input: MissionMenu_KeyPressed / checkTouchPoint (cursor, page offset, paper swallow, close arms)', () => {
  for (const c of IN('mission')) {
    const inGame = ipoke(c, '_bInGame') === 1;
    const st = { mm: NB.nbMissionMenuInit() };
    st.mm.cur = ipoke(c, '_missionMenu');
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbMissionKey(st, v, { inGame, paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')) });
      if (out === 'close') want.push(inGame ? 'GameFrame_SetElementFunc' : 'CollMain_OnMsgOpen');
    } else {
      const out = NB.nbMissionTap(st, v);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([st.mm.cur, major(c.out.log)], [c.out.state._missionMenu[0], want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
});

test('notebook input: MiniMap_KeyPressed / checkTouchPoint (shown vs popup, paper gate)', () => {
  for (const c of IN('minimap')) {
    const shown = ipoke(c, '_isMipimapOn') === 1 && ipoke(c, '_iMiniMapIdx') !== -1;
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      if (NB.nbMiniMapKey(v, { shown, paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')) }) === 'close') want.push('GameFrame_SetElementFunc');
    } else {
      const out = NB.nbMiniMapTap(v, { shown });
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual(major(c.out.log), want, JSON.stringify(c.steps) + JSON.stringify(c.poke));
  }
});

function charIds(c, inGame) {
  return NB.nbCountEnableChar(1, { inGame, getSwitchChar: (i) => c.sw.GameData_getSwitchChar[i], getListUpChar: (i) => c.sw.GameData_getSwitchListUpChar[i] }).ids;
}
test('notebook input: CharMenu / CharInfoMenu / CharDscMenu keys and taps', () => {
  for (const c of IN('char')) {
    const inGame = ipoke(c, '_bInGame') === 1;
    const st = NB.nbCharOpen({ ids: charIds(c, inGame), inGame });
    st.mm.cur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
    st.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbCharKey(st, v, { paperMoving: false });
      if (out === 'tab') want.push(`GameMenu_LeftRight(${v})`);
      if (out === 'close') want.push(inGame ? 'DetailMenu_Close' : 'CollMain_OnMsgOpen');
      if (out === 'info') want.push('CharInfoMenu_OnMsgOpen');
    } else {
      const out = NB.nbCharTap(st, v);
      if (out.kind === 'tab') want.push(`GameMenu_select(${out.tab})`);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([st.mm.cur, st.cm, major(c.out.log)], [c.out.state._charMenu[0], c.out.state._cEffSprMot, want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
  for (const c of IN('charinfo')) {
    const inGame = ipoke(c, '_bInGame') === 1;
    const ids = charIds(c, inGame);
    const ccur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
    const info = NB.nbCharInfoOpen({ ch: ids[ccur], getSwitchProfile: (id) => c.sw.GameData_getSwitchProfile[id] ?? 0 });
    const icur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_charInfoMenu')[4];
    info.mm.cur = info.mm.count > 0 ? Math.min(icur, info.mm.count - 1) : icur;
    info.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbCharInfoKey(info, v, { paperMoving: false });
      if (out === 'back') want.push('CharMenu_OnMsgOpen');
      if (out === 'dsc') want.push('CharDscMenu_OnMsgOpen');
    } else {
      const out = NB.nbCharInfoTap(info, v, inGame);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([info.mm.cur, info.cm, major(c.out.log)], [c.out.state._charInfoMenu[0], c.out.state._cEffSprMot, want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
  for (const c of IN('chardsc')) {
    const inGame = ipoke(c, '_bInGame') === 1;
    const ids = charIds(c, inGame);
    const ccur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
    const prof = (id) => c.sw.GameData_getSwitchProfile[id] ?? 0;
    const info = NB.nbCharInfoOpen({ ch: ids[ccur], getSwitchProfile: prof });
    const icur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_charInfoMenu')[4];
    info.mm.cur = info.mm.count > 0 ? Math.min(icur, info.mm.count - 1) : icur;
    const dsc = NB.nbCharDscSelect({ info, idx: info.mm.cur, inGame, lineCount, scrollMode: 0, lcd: LCD, getSwitchProfile: prof });
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbCharDscKey(info, dsc.pt, v, { paperMoving: false });
      if (out === 'back') want.push('CharInfoMenu_OnMsgOpen');
      if (out === 'leftright') Object.assign(dsc, NB.nbCharDscSelect({ info, idx: info.mm.cur, inGame, lineCount, scrollMode: 0, lcd: LCD, getSwitchProfile: prof }));
      if (out !== 'leftright') assert.equal(dsc.pt.pos, c.out.state.ptPos, `page-text scroll ${JSON.stringify(c.steps)}`);
    } else {
      const out = NB.nbCharDscTap(v, inGame);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([info.mm.cur, major(c.out.log)], [c.out.state._charInfoMenu[0], want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
});

function kwInputState(c) {
  const inGame = ipoke(c, '_bInGame') === 1;
  const sw = c.sw.GameData_getSwitchKeyword;
  const get = (id) => sw[id] ?? 0;
  const categoryOf = (id) => CATNS.getKeywordCategory(CAT, id);
  const st = NB.nbKeywordInit({ cat: ipoke(c, '_keyWordType'), tab: 0, cm: NB.nbCmEffState(), inGame }, { inGame, getSwitchKeyword: get, categoryOf });
  const cur = ipoke(c, '_keyWordMenu');
  st.mm.cur = st.mm.count > 0 ? Math.min(cur, st.mm.count - 1) : cur;
  st.cm = c.out.cm0.map((x) => [...x]);
  return { inGame, st, get, categoryOf };
}
test('notebook input: KeywordMenu KeyPressed+KeyProc / checkTouchPoint and KeywordDscMenu keys / taps (touch phone)', () => {
  for (const c of IN('keyword')) {
    const { inGame, st, get, categoryOf } = kwInputState(c);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbKeywordKey(st, v, { paperMoving: false });
      if (out === 'close') want.push(inGame ? 'DetailMenu_Close' : 'CollMain_OnMsgOpen');
      if (out === 'dsc') want.push('KeywordDscMenu_OnMsgOpen');
      if (out === 'tab') want.push(`GameMenu_LeftRight(${v})`);
    } else {
      const out = NB.nbKeywordTap(st, v, { getSwitchKeyword: get, categoryOf });
      if (out.kind === 'tab') want.push(`GameMenu_select(${out.tab})`);
      if (out.kind === 'key') {
        if (out.key === -16) want.push(inGame ? 'DetailMenu_Close' : 'CollMain_OnMsgOpen'); // KeywordMenu_KeyClear runs directly
        else want.push(`MainFrame_KeyPressed(${out.key})`);
      }
    }
    assert.deepEqual([st.mm.cur, st.cat, st.cm, major(c.out.log)],
      [c.out.state._keyWordMenu[0], c.out.state._keyWordType, c.out.state._cEffSprMot, want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
  for (const c of IN('keyworddsc')) {
    const { inGame, st, get } = kwInputState(c);
    const imgShown = ipoke(c, '_isKeyImgShow') === 1;
    const dsc = NB.nbKeywordDscSelect({ kw: st, idx: st.mm.cur, inGame, getSwitchKeyword: get, imgOf: (id) => CATNS.getKeywordImgIdx(CAT, id), lineCount, scrollMode: 0, lcd: LCD });
    const [kind, v] = c.steps[0];
    const want = [];
    let shown = imgShown;
    if (kind === 'key') {
      const out = NB.nbKeywordDscKey(st, dsc, v, { paperMoving: false, imgShown, getSwitchKeyword: get });
      if (out === 'imgclose') { want.push('KeywordDscMenu_releaseKeywordImg'); shown = false; }
      if (out === 'img') { want.push('KeywordDscMenu_loadKeywordImg'); shown = true; }
      if (out === 'back') want.push('KeywordMenu_OnMsgOpen');
      if (out === 'scroll') assert.equal(dsc.pt?.pos ?? 0, c.out.state.ptPos ?? 0, `scroll ${JSON.stringify(c.steps)}`);
    } else {
      const out = NB.nbKeywordDscTap(v, inGame);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([st.mm.cur, shown, major(c.out.log)], [c.out.state._keyWordMenu?.[0] ?? st.mm.cur, c.out.state._isKeyImgShow === 1, want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
});

test('notebook input: TimeLine KeyPressed+KeyProc / checkTouchPoint (menu + quick)', () => {
  for (const c of IN('timeline')) {
    const quick = ipoke(c, '_isTimeQuick') === 1;
    const st = NB.nbTimeLineOpen({ quick, charCurIdx: ipoke(c, '_iTimeCharCurIdx'), timeCurIdx: ipoke(c, '_iTimeTimeCurIdx') });
    st.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbTimeLineKey(st, v, { paperMoving: false });
      if (out === 'tab') want.push(`GameMenu_LeftRight(${v})`);
      if (out === 'close') want.push(quick ? 'GameFrame_SetElementFunc' : 'DetailMenu_Close');
    } else {
      const out = NB.nbTimeLineTap(st, v);
      if (out.kind === 'tab' && out.tab !== 2) want.push(`GameMenu_select(${out.tab})`);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    const s = c.out.state;
    assert.deepEqual([st.charMenu.cur, st.timeMenu.cur, st.charStart, st.timeStart, st.cm, major(c.out.log)],
      [s._timeCharMenu[0], s._timeTimeMenu[0], s._iTimeCharStartIdx, s._iTimeTimeStartIdx, s._cEffSprMot, want], JSON.stringify(c.steps) + JSON.stringify(c.pre.slice(0, 4)));
  }
});

/* ------------------------ hold-to-repeat (key latch) ------------------------ */
function runHold(c, { press, latchAfter, frame }) {
  let latch = null;
  for (const step of c.steps) {
    if (step[0] === 'key') { const out = press(step[1]); latch = latchAfter(step[1], 1000, out); }
    else if (step[0] === 'age') { if (latch) latch.t0 = step[1]; }
    else if (step[0] === 'proc') latch = frame(latch, 1000);
  }
  return latch;
}
test('notebook hold: KeywordMenu KeyPressed + KeyProc repeat after 500 ms (pressUDLRKey(key, 1), row-0 / edge release, cur <= 6 up drop)', () => {
  const cases = IN('kwhold');
  assert.ok(cases.length >= 150);
  for (const c of cases) {
    const { st } = kwInputState(c);
    const latch = runHold(c, {
      press: (k) => NB.nbKeywordKey(st, k, { paperMoving: false }),
      latchAfter: (k, now) => NB.nbKeywordLatchAfterPress(st, k, now),
      frame: (l, now) => NB.nbKeywordHoldFrame(st, l, now),
    });
    const s = c.out.state;
    assert.deepEqual([st.mm.cur, latch ? latch.key : -9999, st.cm], [s._keyWordMenu[0], s.keyCode, s._cEffSprMot], JSON.stringify([c.steps, c.pre.slice(2, 3), c.pre.slice(-2)]));
  }
});
test('notebook hold: TimeLine KeyPressed + KeyProc repeat after 500 ms (timeSetCurPage every frame; char keys consumed)', () => {
  const cases = IN('tlhold');
  assert.ok(cases.length >= 90);
  for (const c of cases) {
    const st = NB.nbTimeLineOpen({ quick: false, charCurIdx: ipoke(c, '_iTimeCharCurIdx'), timeCurIdx: ipoke(c, '_iTimeTimeCurIdx') });
    st.cm = c.out.cm0.map((x) => [...x]);
    const latch = runHold(c, {
      press: (k) => NB.nbTimeLineKey(st, k, { paperMoving: false }),
      latchAfter: (k, now, out) => NB.nbTimeLineLatchAfterPress(k, now, out),
      frame: (l, now) => NB.nbTimeLineHoldFrame(st, l, now),
    });
    const s = c.out.state;
    assert.deepEqual([st.timeMenu.cur, st.timeStart, st.charMenu.cur, latch ? latch.key : -9999], [s._timeTimeMenu[0], s._iTimeTimeStartIdx, s._timeCharMenu[0], s.keyCode], JSON.stringify([c.steps, c.pre.slice(2, 4)]));
  }
});

/* ------------------------------ collection ------------------------------ */
const GUI16 = V.gui16;
const nat2 = (calls) => nat(calls).map((x) => (x[0] === 'MainMenu_drawTitle' ? ['MainMenu_drawTitle'] : x));
test('collection: _iMainMenuOrder / i/MGR_GUI child 0x16 size read from the guest', () => {
  assert.deepEqual(V.mainMenuOrder, [...NB.ROP3_MAIN_MENU_ORDER]);
  assert.deepEqual(GUI16, [120, 30]);
});
test('collection: CollMain_Render (rows, percent bar, CMEff, reward popups 1..4 with DrawPopupY quads, save popups 5/6) matches the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'collmain');
  assert.ok(cases.length >= 20);
  for (const c of cases) {
    const p = pokes(c);
    const coll = NB.nbCollCreate();
    coll.mm.cur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_collMenu')?.[4] ?? 0;
    coll.state = p['_iCollMainState+0'] ?? 0;
    coll.pct = p['_iCompPercent+0'] ?? 0;
    coll.cnt.cur = p['_iCollCurCnt+0'] ?? 0;
    coll.cnt.all = p['_iCollAllCnt+0'] ?? 0;
    NB.nbChangeCmEff(coll.cm, 0, 1);
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3CollMainNative({ coll, paperMot: p['_iGmPaperSprMot+0'], textOf, maxFrame, lcd: LCD, gui16: GUI16 }));
    }
    assert.deepEqual(calls, nat2(c.calls), JSON.stringify(c.poke));
  }
});
function endingState(c) {
  const st = NB.nbEndingOpen({}, true);
  st.mm.cur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_endMenu')?.[4] ?? 0;
  if (!c.pre.some((x) => x[0] === 'MenuFrame_changeCMCursorEff')) st.cm = NB.nbCmEffState();
  return st;
}
test('collection: EndingMenu_Render / drawBg / drawIcon (note dots, cursor icon, paging, summary/section line) match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'ending');
  assert.ok(cases.length >= 20);
  for (const c of cases) {
    const p = pokes(c);
    const sw = c.sw.GameData_getSwitchEnd;
    const st = endingState(c);
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3EndingNative({
        st, paperMot: p['_iGmPaperSprMot+0'], getSwitchEnd: (i) => sw[i] ?? 0, endCnt: p['_iEndingCnt+0'] ?? 0,
        section: (i) => CATNS.getEndSection(CAT, i), textOf, textWidth, maxFrame, lcd: LCD,
      }));
    }
    assert.deepEqual(calls, nat2(c.calls), JSON.stringify([c.poke, c.pre.slice(-1)]));
  }
});
test('collection: EndDscMenu_Render / selectEnding / drawText (locked + open, page scroll) match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'enddsc');
  assert.ok(cases.length >= 20);
  for (const c of cases) {
    const p = pokes(c);
    const sw = c.sw.GameData_getSwitchEnd;
    const getSwitchEnd = (i) => sw[i] ?? 0;
    const st = endingState(c);
    if (c.pre.some((x) => x[0] === '_callcur')) {
      st.pt = NB.nbEndDscSelect({ idx: st.mm.cur, getSwitchEnd, lineCount, scrollMode: 0, lcd: LCD });
      for (const x of c.pre) if (x[0] === 'MenuFrame_keyPageText' && st.pt) NB.nbKeyPageText(st.pt, x[1]);
    }
    const calls = NB.describeRoP3EndDscNative({ st, paperMot: p['_iGmPaperSprMot+0'], getSwitchEnd, textOf, textWidth, maxFrame, lcd: LCD });
    assert.deepEqual(calls, nat2(c.calls), JSON.stringify([c.poke, c.pre.slice(-4)]));
  }
});
test('collection input: CollMain_KeyPressed / checkTouchPoint (rows, select, close, popup states 1..6, paper swallow)', () => {
  const cases = IN('collmain');
  assert.ok(cases.length >= 150);
  const SEL = ['CharMenu_OnMsgOpen', 'KeywordMenu_OnMsgOpen', 'EndingMenu_OnMsgOpen', 'MissionMenu_OnMsgOpen'];
  for (const c of cases) {
    const coll = NB.nbCollCreate();
    coll.mm.cur = ipoke(c, '_collMenu');
    coll.state = ipoke(c, '_iCollMainState');
    coll.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbCollKey(coll, v, { paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')) });
      if (out === 'select') want.push(SEL[coll.mm.cur]);
      if (out === 'close') want.push('CollMain_freeRes', 'StartMenu_OnMsgOpen');
    } else {
      const out = NB.nbCollTap(coll, v);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    const got = c.out.log.filter((x) => [...SEL, 'CollMain_freeRes', 'StartMenu_OnMsgOpen', 'MainFrame_KeyPressed'].includes(x[0]))
      .map((x) => (x[0] === 'MainFrame_KeyPressed' ? `${x[0]}(${x[1]})` : x[0]));
    for (const x of c.out.log) if (SEL.includes(x[0])) assert.equal(x[1], 1, 'CollMain_select opens with OnMsgOpen(1)');
    assert.deepEqual([coll.mm.cur, coll.state, coll.cm, got], [c.out.state._collMenu[0], c.out.state._iCollMainState, c.out.state._cEffSprMot, want], JSON.stringify([c.steps, c.pre.slice(1), c.poke]));
  }
});
test('collection input: EndingMenu / EndDscMenu keys and taps (paging cells, up without CMEff, detail open/close, left/right reselect)', () => {
  for (const c of IN('ending')) {
    const st = endingState(c);
    st.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbEndingKey(st, v, { paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')) });
      if (out === 'back') want.push('CollMain_OnMsgOpen(0)');
      if (out === 'detail') want.push(`EndDscMenu_OnMsgOpen(${st.mm.cur})`);
    } else {
      const out = NB.nbEndingTap(st, v);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    const got = c.out.log.filter((x) => ['CollMain_OnMsgOpen', 'EndDscMenu_OnMsgOpen', 'MainFrame_KeyPressed'].includes(x[0])).map((x) => `${x[0]}(${x[1]})`);
    assert.deepEqual([st.mm.cur, st.cm, got], [c.out.state._endMenu[0], c.out.state._cEffSprMot, want], JSON.stringify([c.steps, c.pre.slice(-1), c.poke]));
  }
  for (const c of IN('enddsc')) {
    const st = endingState(c);
    const sw = c.sw.GameData_getSwitchEnd;
    const getSwitchEnd = (i) => sw[i] ?? 0;
    st.pt = NB.nbEndDscSelect({ idx: st.mm.cur, getSwitchEnd, lineCount, scrollMode: 0, lcd: LCD });
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbEndDscKey(st, v, {
        paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')),
        reselect: (i) => { st.pt = NB.nbEndDscSelect({ idx: i, getSwitchEnd, lineCount, scrollMode: 0, lcd: LCD, prevPt: st.pt }); },
      });
      if (out === 'back') want.push('EndingMenu_OnMsgOpen(0)');
      if (out === 'scroll') assert.equal(st.pt?.pos ?? 0, c.out.state.ptPos, JSON.stringify(c.steps));
    } else {
      const out = NB.nbEndDscTap(v);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    const got = c.out.log.filter((x) => ['EndingMenu_OnMsgOpen', 'MainFrame_KeyPressed'].includes(x[0])).map((x) => `${x[0]}(${x[1]})`);
    assert.deepEqual([st.mm.cur, got], [c.out.state._endMenu[0], want], JSON.stringify([c.steps, c.pre.slice(-3), c.poke]));
  }
});
test('collection: CollMain_checkCompPercent + CollMain_Proc + the popup OK keys replay the native reward state machine (items 0xa6..0xa9, missions 16..18, states 1..6)', () => {
  assert.ok(V.proc.length >= 100);
  const FL = NB.ROP3_COLL_FLAGS;
  for (const v of V.proc) {
    const [cc, kc, ec, mc] = v.cnt;
    const collItem = [...v.coll];
    const ms = Object.fromEntries(Object.entries(v.ms).map(([k, x]) => [Number(k), x]));
    const have = new Set(v.have);
    const coll = NB.nbCollCreate();
    NB.nbCheckCompPercent(coll, { charCnt: cc, keyCnt: kc, endCnt: ec, missionCnt: mc, collItem: (k) => collItem[k], mission: (i) => ms[i] ?? 0 });
    const t0 = v.trace[0];
    assert.deepEqual([coll.state, FL.map((k) => coll.flags[k]), [coll.cnt.char, coll.cnt.key, coll.cnt.end, coll.cnt.mission, coll.cnt.cur, coll.cnt.all], coll.pct],
      [t0.state, t0.flags, t0.cnt, t0.pct], JSON.stringify(v));
    for (const t of v.trace.slice(1)) {
      let log = [];
      if (t.after === 'proc') {
        log = NB.nbCollProc(coll, { haveItem: (i) => have.has(i) }).map(([k, x]) => {
          if (k === 'item') { have.add(x); return ['Item_insertItem', x]; }
          if (k === 'mission') { ms[x] = 1; return ['GameData_setMissionSwitch', x, 1]; }
          if (k === 'collItem') { collItem[x] = 1; return ['GameData_setCollItemSwitch', x, 1]; }
          if (k === 'cash') return ['GameData_setCashSwitch', x, 2];
          return ['GameData_saveType', x];
        });
      } else {
        const out = NB.nbCollKey(coll, -5, { paperMoving: false });
        if (out === 'select') log.push(['CollMain_select', coll.mm.cur]);
      }
      const want = t.log.map((x) => (x[0] === 'GameData_setMissionSwitch' || x[0] === 'GameData_setCollItemSwitch' || x[0] === 'GameData_setCashSwitch' ? x : x.slice(0, 2)));
      assert.deepEqual([coll.state, FL.map((k) => coll.flags[k]), log], [t.state, t.flags, want], JSON.stringify([v.cnt, v.coll, v.ms, v.have, t.after]));
    }
  }
});
test('collection: DM_FillRoundRectRGB (the 4x4 r4 note dot and other shapes) pixel set matches the native routine', () => {
  const R = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-notebook/roundrect-native.json'), 'utf8'));
  for (const c of R.cases) {
    const got = NB.rop3RoundRectPixels(0, 0, c.w, c.h, c.r).map(([x, y]) => `${x},${y}`).sort();
    const want = c.px.map(([x, y]) => `${x},${y}`).sort();
    assert.deepEqual(got, want, `${c.w}x${c.h} r${c.r}`);
    assert.ok(c.px.every((p) => p[2] === 0x5289), '0x565149 -> 565 0x5289 (opaque store)');
  }
});

test('notebook text: the native HF line breaking (HF_GetByteLenPrintable spans + HF_GetLineCount over len+1) of every wrapped catalog string matches the guest', () => {
  const W = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-notebook/pagewrap-native.json'), 'utf8'));
  assert.ok(W.cases.length >= 600);
  let phantom = 0;
  for (const c of W.cases) {
    const raw = NB.rop3CatalogTextBytes(CAT, `${c.getter}:${c.id}`);
    assert.deepEqual([raw.bytes.length, raw.next], [c.len, c.next], `${c.getter}:${c.id} raw bytes`);
    const w = NB.rop3NativeWrap(raw, c.w);
    assert.deepEqual([w.spans.map((x) => x[1]), w.pageLineCount], [c.spans, c.lc], `${c.getter}:${c.id} @${c.w}`);
    if (c.lc !== c.spans.length) phantom += 1;
  }
  assert.ok(phantom > 0, 'the byte past the string changes some page counts (the native over-read is reproduced)');
});

/* --------------------- native evidence (ELF words) --------------------- */
const NATIVE = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const requiresNative = { skip: !existsSync(NATIVE) && 'original ELF not available' };
function nativeElf() {
  const buf = readFileSync(NATIVE);
  const shoff = buf.readUInt32LE(0x20); const shnum = buf.readUInt16LE(0x30); const shent = buf.readUInt16LE(0x2e);
  const secs = [];
  for (let i = 0; i < shnum; i += 1) {
    const o = shoff + i * shent;
    secs.push({ type: buf.readUInt32LE(o + 4), addr: buf.readUInt32LE(o + 0x0c), off: buf.readUInt32LE(o + 0x10), size: buf.readUInt32LE(o + 0x14), flags: buf.readUInt32LE(o + 8) });
  }
  const text = secs.find((s) => s.addr === 0x21160);
  const at = (va) => text.off + va - text.addr;
  const word = (va) => buf.readUInt32LE(at(va));
  const blTarget = (va) => { const w = word(va); return (w >>> 24) === 0xeb || (w >>> 24) === 0xea ? (va + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0 : null; };
  return { buf, secs, text, word, blTarget };
}
test('timers: MissionMenu / MiniMap OnMsgOpen pause the chapter + R timers (Mission also the playtime, in game), GameFrame_Process resumes them; the port leaf arm never ticks the VM', requiresNative, () => {
  const { word, blTarget } = nativeElf();
  const MOV_R0_1 = 0xe3a00001; const MOV_R0_0 = 0xe3a00000;
  const TIMER = 0x500dc; const RTIMER = 0x4fde4; const PLAY = 0x4fc94;
  for (const [site, target, arg] of [[0x87a94, TIMER, MOV_R0_1], [0x87a9c, RTIMER, MOV_R0_1], [0x87acc, PLAY, MOV_R0_1], // MissionMenu_OnMsgOpen
    [0x86f08, TIMER, MOV_R0_1], [0x86f10, RTIMER, MOV_R0_1], [0x86f3c, TIMER, MOV_R0_1], [0x86f44, RTIMER, MOV_R0_1], // MiniMap_OnMsgOpen (both arms)
    [0x51f40, TIMER, MOV_R0_0], [0x51f28, RTIMER, MOV_R0_0], [0x51f34, PLAY, MOV_R0_0]]) { // GameFrame_Process resumes
    assert.equal(blTarget(site), target, `bl @${site.toString(16)}`);
    assert.equal(word(site - 4), arg, `r0 before @${site.toString(16)}`);
  }
  for (let a = 0x86e04; a < 0x86e04 + 424; a += 4) assert.notEqual(blTarget(a), PLAY, 'MiniMap_OnMsgOpen never pauses the playtime');
  const app = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  const leafArm = app.slice(app.indexOf('else if (rop3Shell.menu !== null || rop3Shell.leaf !== null) {\n          // Native TimerPause'));
  assert.ok(leafArm.length > 0 && !/rop3\.session\.tick\(/.test(leafArm.slice(0, leafArm.indexOf('else {'))), 'a HUD leaf frame never ticks the VM clocks (TimerPause/RTimerPause(1))');
  assert.match(app, /leaf\.kind === 'mission' \|\| leaf\.kind === 'timeline'/, 'the playtime pauses under the mission leaf (PlaytimePause(1) @0x87acc), not under the minimap');
});
test('timeline: the quick (HUD) TimeLine is unreachable in this build — the only TimeLine_OnMsgOpen caller passes quick 0 and no table holds its address', requiresNative, () => {
  const { buf, secs, text, word, blTarget } = nativeElf();
  const OPEN = 0x54ef4;
  const sites = [];
  for (let va = text.addr; va < text.addr + text.size; va += 4) {
    if (blTarget(va) === OPEN) sites.push(va);
    if (word(va) === OPEN || word(va) === OPEN + 1) sites.push(`lit@${va.toString(16)}`);
  }
  assert.deepEqual(sites, [0x55cdc], 'GameMenu_select @0x55cdc is the only reference');
  assert.equal(word(0x55cd0), 0xe3a00000, 'mov r0, #0 (quick = 0)');
  assert.equal(word(0x55cd4), 0xe3a01001, 'mov r1, #1 (fresh open)');
  for (const s of secs.filter((x) => (x.flags & 1) && x.type !== 8)) { // every writable section with file bytes (data / GOT)
    for (let o = s.off; o + 4 <= s.off + s.size; o += 4) assert.notEqual(buf.readUInt32LE(o), OPEN, `data word @${(s.addr + o - s.off).toString(16)}`);
  }
});

test('[P3-C31] MiniMap_OnMsgOpen(1) state twin = the Unicorn sequence: floor/mot only on the shown arm, stale otherwise; visit stamp; mission 15 on room 41', () => {
  const mn = { floor: 0, mot: 0 };
  const visit = [0, 0, 0, 0, 0, 0];
  const hex = (b) => b.map((x) => x.toString(16).padStart(2, '0')).join('');
  const POP = { bank: 3, id: 2, w: 0x50 };
  for (const [on, idx, floor, mot, resLoaded, popup, v] of [
    [1, 1, 0, 1, true, null, '020000000000'], [1, -1, 0, 1, false, POP, '020000000000'],
    [1, 17, 3, 2, true, null, '020002000000'], [0, 3, 3, 2, false, POP, '020002000000'],
    [1, 44, 7, 1, true, null, '020002000000'], [1, 0, 0, 0, true, null, '030002000000'],
    [1, 42, 6, 7, true, null, '030002000004'], [1, 35, 6, 0, true, null, '030002000804'],
  ]) {
    const o = NB.nbMiniMapOpenNative({ on: on === 1, idx, mn, visit });
    assert.deepEqual([o.idx, o.floor, o.mot, o.resLoaded, o.popup, hex(visit), o.award15],
      [idx, floor, mot, resLoaded, popup, v, false], `on ${on} idx ${idx}`);
  }
  const awards = [];
  for (let r = 0; r <= 0x2a; r += 1) if (NB.nbMiniMapOpenNative({ on: true, idx: r, mn, visit }).award15) awards.push(r);
  assert.deepEqual(awards, [41], 'setMissionSwitch(15,1) @0x86f78 once, on the last missing room (35 not required)');
  assert.equal(hex(visit), 'ffffffffff07');
});

test('[P3-C31] released _cMiniFloorImg/_cSprMiniMap draw nothing; the native call list still names them', () => {
  const calls = NB.describeRoP3MiniMapNative({ on: true, idx: -1, paperMot: 0x11, floor: 0, mot: 1, goal: -1, lcd: LCD });
  assert.ok(calls.some((c) => c[0] === 'Gbm_DrawGbmImg' && c[1] === '@_cMiniFloorImg'));
  const base = { text: () => '', lcd: LCD, popupText: () => '' };
  const loaded = NB.rop3NotebookOps(calls, base);
  const released = NB.rop3NotebookOps(calls, { ...base, released: NB.ROP3_MINIMAP_RES_HOLDERS });
  const has = (ops, f) => ops.some(f);
  assert.ok(has(loaded, (o) => o.kind === 'gbm' && o.record === 'i/MGR_MAP_F'));
  assert.ok(has(loaded, (o) => o.kind === 'sprite' && o.sprite === 'MINIMAP'));
  assert.ok(!has(released, (o) => o.kind === 'gbm' && o.record === 'i/MGR_MAP_F'), 'Gbm_DrawGbmImg @0x5a43c returns');
  assert.ok(!has(released, (o) => o.kind === 'sprite' && o.sprite === 'MINIMAP'), 'SP_drawSprite @0x8af84 returns');
  assert.ok(has(released, (o) => o.kind === 'gbm' && o.record === 'i/MGR_GUI' && o.child === 0xf), '_cGUIImage is never released');
  assert.equal(released.length, loaded.length - 2);
  assert.deepEqual([...NB.ROP3_MINIMAP_RES_HOLDERS], ['@_cMiniFloorImg', '@_cSprMiniMap']);
});

test('[P3-C31] app.js startRoP3 never reads the minigame slot as the room, nor the null content getter; every consumer reads the signed _iMiniMapIdx in its own span', () => {
  const app = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  const start = app.indexOf('async function startRoP3() {');
  const end = app.indexOf('async function startRoP4() {', start);
  assert.ok(start !== -1 && end > start);
  const body = app.slice(start, end);
  assert.doesNotMatch(body, /\.miniIdx\b/, '_iCurMiniIdx @0xbe424 is the minigame slot');
  assert.doesNotMatch(body, /getRoP3RoomTitleByMiniMapIdx/, 'null on rop3Catalogs');
  for (const pin of ['miniMapIdx: u8(g.miniMapIdx)', 'rop3MiniMapIdxS8(g)', 'getRoP3RoomTitleNative', 'nbMiniMapOpenNative', 'ROP3_MINIMAP_RES_HOLDERS']) {
    assert.ok(body.includes(pin), pin);
  }
  const span = (a, b) => { // body.slice(indexOf(a), indexOf(b, after a))
    const i = body.indexOf(a);
    assert.ok(i >= 0, `anchor ${a}`);
    const j = body.indexOf(b, i + a.length);
    assert.ok(j > i, `anchor ${b}`);
    return body.slice(i, j);
  };
  for (const [from, to, pin, why] of [
    ['    async function paintRoP3HudBandFromLoop(', '    // [rop3-host-r4]',
      'const roomTitle = rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g));', 'banner: Map_drawMapTitle @0x74b54 ldrsb -> getRoomTitle @0x74b64'],
    ['      titleStartMenuInit() {', '      titleReadData() {',
      'g.miniMapIdx = peek.run.miniMapIdx & 0xff;', 'title peek: StartMenu_initVal @0x8ef58 loadDGameData -> @0x4dfac'],
    ['      titleStartMenuInit() {', '      titleReadData() {',
      'rop3TitleRead.floor = miniMapFloor(rop3MiniMapIdxS8(g));', 'title peek: StartMenu_initVal @0x8ef68 ldrsb -> MiniMap_getCurFloor @0x8ef6c'],
    ['      titleReadData() {', '      titleOnPhase(phase, opts) {',
      'roomTitle: rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g)),', 'read data: RestartMenu_drawReadData @0x8e78c ldrsb -> @0x8e798'],
    ["      if (nb.view === 'keyword') {", "      if (nb.view === 'keyworddsc') {",
      'miniMapIdx: rop3MiniMapIdxS8(g),', 'in-game keyword: KeywordMenu_drawIcon @0x6bba8 / drawBg @0x6c3b8'],
    ['st: cs.kw, inGame: false, paperMot, lcd', "} else if (v === 'keyworddsc') {",
      'miniMapIdx: rop3MiniMapIdxS8(g),', 'collection keyword: KeywordMenu_drawIcon / drawBg'],
  ]) assert.ok(span(from, to).includes(pin), `${why}: ${pin}`);
  // The composition those pins name, on a saved sentinel (dg_u+0x19 = 255): native
  // MiniMap_getCurFloor(-1) = 0 (Unicorn, §1.7) and ItemData_getRoomTitle(-1) = row 0.
  const saved = rop3MiniMapIdxS8({ miniMapIdx: 255 });
  assert.equal(saved, -1);
  assert.equal(CATNS.miniMapFloor(saved), 0, 'the title floor of a saved 255');
  assert.equal(CATNS.miniMapFloor(255), 7, 'what the raw byte would give (the defect the span pin rules out)');
  assert.equal(CATNS.getRoP3RoomTitleNative(CAT, saved), '감옥', 'the read-data room title of a saved 255');
});

test('[SB-19] DM_DrawRectRGB maps to the drawRect op (rank frame @0x81498)', () => {
  assert.deepEqual(
    NB.rop3NotebookOps([['DM_DrawRectRGB', 'BUF', 23, 264, 190, 48, 0x969087]], { text: () => '', lcd: LCD }),
    [{ kind: 'drawRect', x: 23, y: 264, w: 190, h: 48, color: 0x969087 }],
  );
});


