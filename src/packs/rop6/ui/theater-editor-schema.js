// RoP6 theater ScriptEditer command/control schema (P6-C37 step 1, P6-B014).
//
// A pure, Pack-6-only mirror of the THEATER guest command editor
// (assets/guest/libmyst2.theater.5579f076.arm32, THUMB VAs): the bottom-bar
// categories, the 26 content ids and their parameter descriptors, the ci
// routing, the defaults, the Confirm encoding, the Edit decoding, the control
// semantics and the parameter catalogs ThUiHelper_ScriptParamMgr builds from
// xlsx.png. No DOM and no I/O: callers pass the parsed tables, the scene's
// scripts (params already DecodeParam'd) and a GameSwitch gate.
//
// Native: SceneEditer::OnAction_BottomBar_Normal_Btns 0x23559c,
// __ChangeItemEditMode 0x231a3c, __GetItemEditMode 0x23499c (table 0x85fc30),
// GetScriptPrevValue 0x2317dc; ScriptEditer::SetCmdCategory 0x229c7c,
// __ChangeCurTab 0x2298b8, __SetContentControl 0x21afc4 (tail 0x21b2ec),
// __SetScriptData 0x21a3f4, SetInitData 0x229f18, __SetParamData 0x22895c,
// __ChangeIndex_ParamData 0x2288c4, __SetParamData_byScriptData 0x228a84,
// __ChangeParam_AfterProc 0x2295d8, __IsSetValueComplete 0x22939c,
// ListRBtn/ListLBtn 0x229760/0x2297c8, ListBtn hold 0x228e24 + ProcessTick
// 0x229834, SubListBtn 0x228edc, TextField 0x228fb0, TF_onDismiss 0x229564,
// CB_ParamSelecterClose 0x2296e0, CheckBtn (preview) 0x2291a0;
// NetworkSendData::GetNetworkSendScpData 0x20f8a0 / __EncodingParam 0x20f82c;
// ScriptFuncData::DecodeParam 0x20f6b0; TheaterMenuState::CheckString
// 0x221868; ThUiHelper_ScriptParamMgr ctor 0x209f54; ThUiHelper_XlsStringMgr
// ctor 0x20a580; ParamSelecter Create 0x230840 / __Init 0x230744 /
// __BuildItemList 0x230170 / __GetItemInitailState 0x22f1a0.

import { getRoP6Text } from '../core/tables.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const int8 = (v) => ((v | 0) << 24) >> 24;

function optPolicy(p) {
  if (!p) return null;
  if (typeof p.isEnabled === 'function') return p;
  if (p.patchPolicy || typeof p.patchMode === 'string') return resolveRoP6PatchPolicy(p);
  return null;
}

/** Placeholder text of an unset param: [this+0x4c0] = XlsString (OnConstruct @0x228086). */
export const ROP6_THEATER_PARAM_INVALID_KEY = 'cmd_param_invalid';

// ---- categories, tabs, contents ----------------------------------------------

const CAT = (cat, name, tabs, first, tabKey) => Object.freeze({
  cat, mode: cat + 1, name, twin: `m_pnlBottomBar_Touch_${name}Btn`, tabs, first, tabKey,
});
/** SetCmdCategory @0x229c7c (tbh @0x229cb2); mode = __ChangeItemEditMode case (cat+1). */
export const ROP6_THEATER_EDITOR_CATEGORIES = Object.freeze([
  CAT(1, 'BG', 1, 1, null),
  CAT(2, 'ScreenEff', 6, 2, 'cmd_tab_screen_%d'),
  CAT(3, 'Camera', 4, 8, 'cmd_tab_camera_%d'),
  CAT(4, 'Sound', 5, 12, 'cmd_tab_sound_%d'),
  CAT(5, 'Delay', 1, 17, null),
  CAT(6, 'Char', 5, 18, 'cmd_tab_char_%d'),
  CAT(7, 'Talk', 4, 23, 'cmd_tab_talk_%d'),
]);

/** Authored m_sgTabBtnBase{n}_Act widths; __InitTabBtn @0x227e78 puts clone i at x = i*w. */
export const ROP6_THEATER_EDITOR_TAB_W = Object.freeze({ 2: 643, 3: 429, 4: 322, 5: 258, 6: 214 });

export function roP6TheaterCategory(cat) {
  return ROP6_THEATER_EDITOR_CATEGORIES[cat - 1] ?? null;
}

/** this[0x480 + 4*tab] = first + tab (SetCmdCategory); 0 when out of range. */
export function roP6TheaterContentOf(cat, tab) {
  const c = roP6TheaterCategory(cat);
  return c && tab >= 0 && tab < c.tabs ? c.first + tab : 0;
}

const PRM = (key, slot, list, kind, line, extra) => Object.freeze({
  key: `cmd_param_name_${key}`, slot, list, kind, line, play: false, textKey: null, ...extra,
});
const CNT = (id, cat, tab, area, params, extra) => Object.freeze({
  id, cat, tab, area, params: Object.freeze(params), state: 0, ...extra,
});
const PLAY = { play: true };

/** __SetContentControl @0x21afc4 (area tbh @0x21b00a, content table @0x21b0dc). Index = content id.
 *  slot = +4 (-1 display only), list = +5, kind = +7 (0 arrows/display, 1 button); state = the ci
 *  whose previous script fills the "현재 상태" line (contents 4-7). */
export const ROP6_THEATER_EDITOR_CONTENTS = Object.freeze([
  null,
  CNT(1, 1, 0, 'B', [PRM('bg_0', 0, 40, 1, 'B0'), PRM('bg_1', 1, 42, 1, 'B1')]),
  CNT(2, 2, 0, 'A', [PRM('fade_0', 0, 30, 0, 'A0'), PRM('fade_1', 1, 31, 0, 'A1'), PRM('fade_2', 2, 2, 0, 'A2')]),
  CNT(3, 2, 1, 'A', [PRM('cover_0', 0, 32, 0, 'A0'), PRM('cover_1', 1, 33, 0, 'A1'), PRM('cover_2', 2, 2, 0, 'A2')]),
  CNT(4, 2, 2, 'A', [PRM('shake_0', -1, 34, 0, 'A0s'), PRM('shake_1', 0, 34, 0, 'A1')], { state: 13 }),
  CNT(5, 2, 3, 'A', [PRM('focus_0', -1, 35, 0, 'A0s'), PRM('focus_1', 0, 35, 0, 'A1')], { state: 35 }),
  CNT(6, 2, 4, 'A', [PRM('hfocus_0', -1, 36, 0, 'A0s'), PRM('hfocus_1', 0, 36, 0, 'A1')], { state: 36 }),
  CNT(7, 2, 5, 'A', [PRM('gray_0', -1, 37, 0, 'A0s'), PRM('gray_1', 0, 37, 0, 'A1')], { state: 43 }),
  CNT(8, 3, 0, 'A', [PRM('cmove_0', 0, 50, 0, 'A0'), PRM('cmove_1', 1, 55, 0, 'A1')]),
  CNT(9, 3, 1, 'A', [PRM('czoom_0', 0, 50, 0, 'A0'), PRM('czoom_1', 1, 53, 0, 'A1'), PRM('czoom_2', 2, 54, 0, 'A2')]),
  CNT(10, 3, 2, 'A', [PRM('cfocus_in_0', 0, 56, 0, 'A0'), PRM('cfocus_in_1', 1, 51, 0, 'A1'), PRM('cfocus_in_2', 2, 52, 0, 'A2')]),
  CNT(11, 3, 3, 'A', [PRM('cfocus_out_0', 0, 52, 0, 'A1')]),
  CNT(12, 4, 0, 'A', [PRM('bgm_1', 0, 10, 0, 'A1', PLAY), PRM('bgm_2', 1, 15, 0, 'A2')]),
  CNT(13, 4, 1, 'A', [PRM('se_0', -1, 11, 0, 'A0'), PRM('se_1', 0, 12, 0, 'A1', PLAY), PRM('se_2', 1, 15, 0, 'A2')]),
  CNT(14, 4, 2, 'A', [PRM('amb_snd_1', 0, 13, 0, 'A1', PLAY), PRM('amb_snd_2', 1, 15, 0, 'A2')]),
  CNT(15, 4, 3, 'A', [PRM('snd_vol_0', -1, 17, 0, 'A0'), PRM('snd_vol_1', 0, 16, 0, 'A1'), PRM('snd_vol_2', 1, 15, 0, 'A2')]),
  CNT(16, 4, 4, 'C', [PRM('char_ra_0', -1, 27, 1, 'C0'), PRM('char_ra_1', 0, 14, 0, 'C6', PLAY)]),
  CNT(17, 5, 0, 'A', [PRM('delay_0', 0, 2, 0, 'A1')]),
  CNT(18, 6, 0, 'B', [PRM('char_costume_0', 0, 26, 1, 'B0'), PRM('char_costume_1', 1, 24, 1, 'B1'), PRM('char_costume_2', 2, 25, 1, 'B2')]),
  CNT(19, 6, 1, 'B', [PRM('char_appear_0', 0, 26, 1, 'B0'), PRM('char_appear_1', 1, 21, 1, 'B3'), PRM('char_appear_2', 2, 22, 1, 'B4'), PRM('char_appear_3', 3, 23, 1, 'B5')]),
  CNT(20, 6, 2, 'B', [PRM('char_motion_0', 0, 26, 1, 'B0'), PRM('char_motion_1', 1, 22, 1, 'B4'), PRM('char_motion_2', 2, 23, 1, 'B5')]),
  CNT(21, 6, 3, 'B', [PRM('char_leave_0', 0, 26, 1, 'B0')]),
  CNT(22, 6, 4, 'C', [PRM('char_leave_all_0', -1, 0, 0, 'C7', { textKey: 'cmd_param_text_char_leave_all_0' })]),
  CNT(23, 7, 0, 'C', [PRM('dialog_0', 0, 20, 1, 'C0'), PRM('dialog_1', 1, 60, 1, 'C1')]),
  CNT(24, 7, 1, 'C', [PRM('mono_order_0', 0, 60, 1, 'C2'), PRM('mono_order_1', 1, 2, 1, 'C4'), PRM('mono_order_2', 2, 2, 1, 'C5')]),
  CNT(25, 7, 2, 'C', [PRM('mono_once_0', 0, 60, 1, 'C2'), PRM('mono_once_1', 1, 2, 1, 'C3'), PRM('mono_once_2', 2, 2, 1, 'C4'), PRM('mono_once_3', 3, 2, 1, 'C5')]),
  CNT(26, 7, 3, 'C', [PRM('wnd_close_0', -1, 0, 0, 'C7', { textKey: 'cmd_param_text_wnd_close_0' })]),
]);

/** Touch twin -> { k, action }. Only bound lines are live: __SetContentControl hides the whole
 *  area first ([0x4a0] = __HideAllWidget_ContentArea*) and the tail shows the bound controls.
 *  prev/next = ListLBtn/ListRBtn action (release inside, hold via ListBtn); pick =
 *  SubListBtn; text = TextField; preview = CheckBtn (UP inside). */
export function roP6TheaterEditorTwins(content) {
  const C = ROP6_THEATER_EDITOR_CONTENTS[content];
  const m = new Map();
  if (!C) return m;
  C.params.forEach((d, k) => {
    const area = d.line[0];
    const n = d.line.slice(1);
    if (n === '0s' || n === '7') return; // state text / static text: no twin
    const pre = `m_pnlType${area}_Touch_Line${n}_`;
    if (d.kind === 0) {
      m.set(`${pre}LBtn`, Object.freeze({ k, action: 'prev' }));
      m.set(`${pre}RBtn`, Object.freeze({ k, action: 'next' }));
      if (d.play) m.set(`${pre}PlayBtn`, Object.freeze({ k, action: 'preview' }));
    } else {
      m.set(`${pre}Btn`, Object.freeze({ k, action: d.list === 60 ? 'text' : 'pick' }));
    }
  });
  return m;
}

// ---- catalogs (ThUiHelper_ScriptParamMgr / XlsStringMgr) -------------------

/** A gate that unlocks everything (QA/tests and the interim before B061 wires GameSwitch). */
export const ROP6_THEATER_GATE_OPEN = Object.freeze({
  switchExtra: () => 1, // GameSwitch::GetSwitchExtra @0x1a1850
  switchChar: () => 1, // GameSwitch::GetSwitchChar @0x1a29a4
  epiState: () => 3, // GameSwitch::GetEpiState @0x1a3a84 (3 = cleared)
  cosBuyState: () => 2, // GameSwitch::GetCosBuyState @0x1a2e44 (2 = owned)
});

function sheetRows(tables, set) {
  const s = tables?.sheets?.[`SET_${String(set).padStart(2, '0')}`];
  if (!s) return [];
  const out = [];
  for (let r = 0; r < s.count; r += 1) out.push(new DataView(s.rows.buffer, s.rows.byteOffset + r * s.stride, s.stride));
  return out;
}
const poolText = (tables, off) => (off >= 0 ? getRoP6Text(tables, off) : ''); // GetText @0x2094a4
const lockText = (tables, off) => {
  const s = poolText(tables, off);
  return s === '.' ? '' : s; // GetLockNotice @0x209514
};

/** ThUiHelper_ScriptParamMgr ctor @0x209f54 over xlsx sets 29-32 (+22 BGM map, +13 char rows),
 *  with the construction-time GameSwitch gates. Rebuild on every theater entry (TheaterMenuState
 *  ctor @0x221434). Entries are frozen; list order = row order. A list is created when its first
 *  row is seen, before the gates (@0x20a2e0-0x20a2fe), so a fully gated list is present and empty. */
export function buildRoP6TheaterParamLists(tables, gate) {
  if (!gate) throw new TypeError('buildRoP6TheaterParamLists: gate required (ROP6_THEATER_GATE_OPEN for QA)');
  const lists = new Map();
  const ensure = (id) => {
    let a = lists.get(id);
    if (!a) { a = []; lists.set(id, a); }
    return a;
  };
  const push = (id, e) => { ensure(id).push(Object.freeze(e)); };
  const coll = new Map(); // set 22: sound id (int16@+2) -> row, first key wins (_M_insert_unique)
  sheetRows(tables, 22).forEach((v, i) => {
    const k = v.getInt16(2, true);
    if (!coll.has(k)) coll.set(k, i);
  });
  const charRow = sheetRows(tables, 13).map((v) => v.getInt16(4, true));
  const base = { sub: -1, imgSet: -1, imgIdx: -1, lock: '', extra1: -1, extra2: -1, rgb: null, charLock: false };
  sheetRows(tables, 29).forEach((v, row) => { // type 0
    const list = v.getInt16(0, true);
    const sub = v.getInt16(2, true);
    const value = v.getInt32(8, true);
    ensure(list); // GetParamList NULL -> new vector + _M_insert_unique (@0x20a09c-0x20a0a4, @0x20a2e0-0x20a2fe), before the gates
    if (list === 10 && coll.has(value) && gate.switchExtra(2, coll.get(value)) === 0) return; // @0x20a0ae-0x20a0ec
    if (list === 14 && sub >= 0 && gate.switchChar(sub) === 0) return; // @0x20a2b2-0x20a2ce
    push(list, { ...base, type: 0, row, list, sub, value, text: poolText(tables, v.getInt32(4, true)) });
  });
  sheetRows(tables, 30).forEach((v, row) => push(31, { // type 1, list 0x1f @0x20a122
    ...base, type: 1, row, list: 31, value: v.getInt16(10, true), text: poolText(tables, v.getInt32(0, true)),
    rgb: Object.freeze([v.getInt16(4, true), v.getInt16(6, true), v.getInt16(8, true)]),
  }));
  sheetRows(tables, 31).forEach((v, row) => { // type 2
    const list = v.getInt16(0, true);
    const value = v.getInt32(8, true);
    push(list, {
      ...base, type: 2, row, list, sub: v.getInt16(2, true), value, text: poolText(tables, v.getInt32(4, true)),
      imgSet: v.getInt16(12, true), imgIdx: v.getInt16(14, true), lock: lockText(tables, v.getInt32(16, true)),
      extra1: v.getInt16(20, true), extra2: v.getInt16(22, true),
      // __GetItemInitailState @0x22f230: set 13 row int16@+4 >= 0 -> GetSwitchChar(value) decides
      charLock: (list === 20 || list === 26 || list === 27) && value >= 0 && value < charRow.length && charRow[value] >= 0,
    });
  });
  sheetRows(tables, 32).forEach((v, row) => { // type 3 -> list 24 / 25 (@0x20a24c / @0x20a354)
    const k = v.getUint16(2, true);
    if (k > 1) return;
    const list = k === 0 ? 24 : 25;
    push(list, {
      ...base, type: 3, row, list, sub: v.getInt16(0, true), value: v.getInt32(4, true), text: poolText(tables, v.getInt32(8, true)),
      imgSet: v.getInt16(12, true), imgIdx: v.getInt16(14, true), lock: lockText(tables, v.getInt32(16, true)),
    });
  });
  return lists;
}

/** GetParamList @0x209404. */
export function roP6TheaterParamList(lists, list) {
  return lists?.get(list) ?? null;
}

/** The manager's shared temp vector ([mgr+0x1c..0x24], zeroed by the ctor @0x209fae-0x209fb2):
 *  one array per `lists` object, i.e. per manager, which is rebuilt on every theater entry. */
const TEMP = new WeakMap();

/** GetParamList_WithSubType @0x209e78. In strict-original, every call empties
 *  the shared temp vector and returns it aliased; under ROP6-B23, returns an
 *  isolated filtered array without mutating or aliasing TEMP. */
export function roP6TheaterWithSubType(lists, list, sub) {
  const opts = arguments.length > 3 ? arguments[3] : null;
  if (!lists) return null;
  const all = roP6TheaterParamList(lists, list);
  const policy = optPolicy(opts);
  if (all && sub >= 0 && applyRoP6Patch(policy, 'ROP6-B23', 'theaterSchema.withSubTypeIsolate', { list, sub })) {
    return all.filter((e) => e.sub === sub);
  }
  let t = TEMP.get(lists);
  if (t && t.length > 0 && (!all || sub < 0)
    && applyRoP6Patch(policy, 'ROP6-B23', 'theaterSchema.withSubTypePreserveTemp', { list, sub })) {
    return all;
  }
  if (!t) { t = []; TEMP.set(lists, t); }
  t.length = 0;
  if (!all || sub < 0) return all;
  for (const e of all) if (e.sub === sub) t.push(e);
  return t;
}

/** ThUiHelper_XlsStringMgr ctor @0x20a580: set 28 key -> value (first key wins). */
export function buildRoP6TheaterStrings(tables) {
  const m = new Map();
  for (const v of sheetRows(tables, 28)) {
    const k = poolText(tables, v.getInt32(0, true));
    if (!m.has(k)) m.set(k, poolText(tables, v.getInt32(4, true)));
  }
  return m;
}
/** GetString @0x209928: a missing key -> '' ([mgr+0x20]). */
export const roP6TheaterString = (strings, key) => strings?.get(key) ?? '';

/** TF_onDismiss rule: words = set 33 (FilteringString @0x221784), replacement = filtered_string,
 *  max = atoi(string_len_dialogue_text) ([0x4bc], OnConstruct @0x228092). */
export function buildRoP6TheaterTextRule(tables, strings) {
  const words = sheetRows(tables, 33).map((v) => poolText(tables, v.getInt32(0, true))).filter((w) => w.length > 0);
  const len = roP6TheaterString(strings, 'string_len_dialogue_text');
  return Object.freeze({
    words: Object.freeze(words),
    replacement: roP6TheaterString(strings, 'filtered_string'),
    max: len ? roP6TheaterAtoi(len) : 0,
  });
}

/** __GetItemInitailState @0x22f1a0 (tbb @0x22f1bc): 0 free, 1 locked, 2 buyable. */
export function roP6TheaterItemState(list, sub, e, gate) {
  switch (list) {
    case 20: case 26: case 27:
      if (e.value === -1 || !e.charLock) return 0;
      return gate.switchChar(e.value) === 0 ? 1 : 0;
    case 24: case 25: {
      const st = gate.cosBuyState(sub, list === 24 ? 0 : 1, e.value);
      if (st === 1) return 2;
      if (st === 0) return 1;
      return 0;
    }
    case 40:
      return e.extra1 >= 0 && gate.epiState(e.extra1) !== 3 ? 1 : 0;
    default:
      return 0;
  }
}

/** ParamSelecter::__BuildItemList @0x230170: one item per entry; thumbnail item iff imgSet>=0 && imgIdx>=0.
 *  Its WithSubType call (@0x23019a) resets the shared temp vector: call it on EVERY picker open
 *  (and every list-40 category change), never reuse items across opens. */
export function roP6TheaterPickerItems(lists, list, sub, gate) {
  const opts = arguments.length > 4 ? arguments[4] : null;
  return (roP6TheaterWithSubType(lists, list, sub, opts) ?? []).map((entry) => Object.freeze({
    entry, state: roP6TheaterItemState(list, sub, entry, gate), thumb: entry.imgSet >= 0 && entry.imgIdx >= 0,
  }));
}

/** ParamSelecter::ProcessTick @0x22ef7a on a released item: 0 close with it, 1 lock notice, 2 buy leg. */
export function roP6TheaterPickerSelect(item) {
  if (item.state === 0) return { close: true, entry: item.entry };
  if (item.state === 1) return { notice: item.entry.lock }; // '' -> no popup, selection cleared
  return { buy: true };
}

// ---- the parameter model ---------------------------------------------------

/** bionic atoi = (int)strtol(s, NULL, 10). */
export function roP6TheaterAtoi(s) {
  const m = /^[ \t\n\v\f\r]*([+-]?)([0-9]*)/.exec(String(s ?? ''));
  if (!m || m[2] === '') return 0;
  let v = 0;
  for (const ch of m[2]) {
    v = v * 10 + (ch.charCodeAt(0) - 48);
    if (v >= 2147483648) { v = 2147483648; break; }
  }
  if (m[1] === '-') return -v;
  return v >= 2147483648 ? 2147483647 : v;
}

/** { ci, params[] } from either { ci, params } or a script_json row { cmd_idx, param }. */
export function roP6TheaterNormScript(s) {
  if (!s) return { ci: 0, params: [] };
  const raw = s.params ?? s.param ?? [];
  return { ci: Number(s.ci ?? s.cmd_idx ?? 0), params: raw.map((x) => (x == null ? '' : String(x))) };
}

function newParam(d) { // stParamData ctor @0x21a26c + the case's stores
  return {
    key: d.key, slot: d.slot, list: d.list, sub: -1, kind: d.kind, line: d.line, play: d.play, textKey: d.textKey,
    value: -1, idx: 0, text: '', invalid: false, mouth: 0, entries: null, thumb: [-1, -1],
  };
}

function unset(p) {
  p.idx = -1;
  p.text = '';
  p.invalid = true;
  p.value = -1;
  p.thumb = [-1, -1];
}

/** __SetParamData @0x22895c. */
export function roP6TheaterSetParam(p, s, lists) {
  const opts = arguments.length > 3 ? arguments[3] : null;
  if (p.list === 60) {
    p.text = s == null ? '' : String(s);
    p.invalid = false;
    return p;
  }
  unset(p);
  let v = s == null ? -1 : roP6TheaterAtoi(s);
  if (p.list === 23) {
    if (v > 0 && (v & 1)) { v -= 1; p.mouth = 1; } else p.mouth = 0;
  }
  const entries = p.entries ?? roP6TheaterWithSubType(lists, p.list, p.sub, opts);
  if (!entries) return p;
  const i = entries.findIndex((e) => e.value === v);
  if (i < 0) return p;
  p.idx = i;
  p.text = entries[i].text;
  p.invalid = false;
  p.value = v;
  p.thumb = [entries[i].imgSet, entries[i].imgIdx];
  return p;
}

/** __ChangeIndex_ParamData @0x2288c4. */
export function roP6TheaterChangeIndex(p, i) {
  const e = p.entries;
  if (e && e.length && i >= 0 && i < e.length) {
    p.idx = i;
    p.text = e[i].text;
    p.invalid = false;
    p.value = e[i].value;
    p.thumb = [e[i].imgSet, e[i].imgIdx];
  } else unset(p);
  return p;
}

/** __SetParamData_byScriptData @0x228a84 (mouth untouched). */
export function roP6TheaterSetParamEntry(p, entry) {
  if (!entry) { unset(p); return p; }
  p.idx = p.entries ? p.entries.indexOf(entry) : -1;
  p.text = entry.text;
  p.invalid = false;
  p.value = entry.value;
  p.thumb = [entry.imgSet, entry.imgIdx];
  return p;
}

/** __ChangeParam_AfterProc @0x2295d8 (tbb @0x2295e8 on content-13). In
 *  strict-original, contents 13 and 16 alias the shared TEMP vector; under
 *  ROP6-B23, WithSubType returns an isolated filtered array. */
export function roP6TheaterAfterChange(draft, k, lists) {
  const opts = arguments.length > 3 ? arguments[3] : null;
  const P = draft.params;
  const p = P[k];
  if (!p) return draft;
  switch (draft.content) {
    case 13:
      if (p.list === 11) {
        P[1].sub = int8(p.value);
        P[1].entries = roP6TheaterWithSubType(lists, 12, p.value, opts);
        roP6TheaterChangeIndex(P[1], 0);
      }
      break;
    case 16:
      if (p.list === 27) {
        P[1].sub = int8(p.value);
        P[1].entries = roP6TheaterWithSubType(lists, 14, p.value, opts);
        roP6TheaterChangeIndex(P[1], 0);
      }
      break;
    case 18:
      if (p.list === 26) {
        P[1].sub = int8(p.value); roP6TheaterSetParamEntry(P[1], null);
        P[2].sub = int8(p.value); roP6TheaterSetParamEntry(P[2], null);
      }
      break;
    case 19:
      if (p.list === 26) { P[3].sub = int8(p.value); P[3].mouth = 0; roP6TheaterSetParamEntry(P[3], null); }
      break;
    case 20:
      if (p.list === 26) { P[2].sub = int8(p.value); P[2].mouth = 0; roP6TheaterSetParamEntry(P[2], null); }
      break;
    default:
      break;
  }
  return draft;
}

/** SceneEditer::GetScriptPrevValue @0x2317dc over the scene's scripts (scene order). */
export function roP6TheaterPrevScript(scripts, ci, { at = null, inclusive = false, kind = 0 } = {}) {
  const list = scripts ?? [];
  let i;
  if (at == null) i = list.length - 1;
  else {
    if (!(at >= 0 && at < list.length)) return null;
    i = inclusive ? at : at - 1;
  }
  for (; i >= 0; i -= 1) {
    const s = roP6TheaterNormScript(list[i]);
    if (s.ci !== ci) continue;
    if (ci === 16 && s.params[1] !== (kind === 1 ? '1' : '0')) continue; // @0x23184a
    return s;
  }
  return null;
}

/** keepLast (__ChangeCurTab @0x2299a0, GetScriptPrevValue(ci, cb, kind, inclusive = 1)). */
const KEEP = Object.freeze({
  12: { ci: 14, kind: 0, steps: [['set', 0, 0]] },
  13: { ci: 16, kind: 1, steps: [['set', 1, 0]] },
  14: { ci: 16, kind: 0, steps: [['set', 0, 0]] },
  16: { ci: 20, kind: 0, steps: [] }, // looked up, result unused (@0x229a28-0x229a38)
  18: { ci: 55, kind: 0, steps: [['set', 0, 0], ['after', 0]] },
  19: { ci: 23, kind: 0, steps: [['set', 0, 0], ['after', 0], ['set', 1, 1], ['set', 2, 2], ['set', 3, 3]] },
  20: { ci: 25, kind: 0, steps: [['set', 0, 0], ['after', 0], ['set', 1, 1]] },
  21: { ci: 24, kind: 0, steps: [['set', 0, 0]] },
  23: { ci: 3, kind: 0, steps: [['set', 0, 0]] },
});

/** __ChangeCurTab(tab, keepLast) @0x2298b8 -> __SetContentControl @0x21afc4 for one content.
 *  `at` = the look-back row, ScriptEditer [0x318] (GetScriptPrevValue's item): the edited row only
 *  while the editor was opened by Edit, null after any category tap (even one made while editing).
 *  New command / category tap: { at: null, keepLast: true }. Tab switch: { at: <look-back row>,
 *  keepLast: true }. Edit (SetInitData path): use decodeRoP6TheaterScript. */
export function createRoP6TheaterDraft(content, { lists, scripts = [], at = null, keepLast = true, patchPolicy = null } = {}) {
  const C = ROP6_THEATER_EDITOR_CONTENTS[content];
  if (!C) return null;
  const draft = { content, params: C.params.map(newParam) };
  const P = draft.params;
  if (C.state) { // the case's own GetScriptPrevValue(ci, cb, 0, 0) (e.g. @0x21b246), "0" when none
    const prev = roP6TheaterPrevScript(scripts, C.state, { at, inclusive: false, kind: 0 });
    roP6TheaterSetParam(P[0], prev ? (prev.params[0] ?? '') : '0', lists, patchPolicy);
  }
  for (const p of P) { // common tail @0x21b2ec
    if (p.kind === 1) { p.entries = null; continue; }
    const e = roP6TheaterParamList(lists, p.list);
    if (e && e.length) { p.entries = e; roP6TheaterChangeIndex(p, p.idx); } else p.entries = null;
  }
  const K = keepLast ? KEEP[content] : null;
  if (K) {
    const prev = roP6TheaterPrevScript(scripts, K.ci, { at, inclusive: true, kind: K.kind });
    if (prev) {
      for (const [op, k, i] of K.steps) {
        if (op === 'set') roP6TheaterSetParam(P[k], prev.params[i] ?? '', lists, patchPolicy);
        else roP6TheaterAfterChange(draft, k, lists, patchPolicy);
      }
    }
  }
  return draft;
}

/** __IsSetValueComplete @0x22939c: Confirm enabled iff true. */
export function roP6TheaterDraftComplete(draft) {
  if (!draft) return false;
  return draft.params.every((p, k) => {
    if (p.slot < 0) return true;
    if (p.list === 60) return p.text.length > 0;
    return p.value >= 0 || (draft.content === 23 && k === 0);
  });
}

function colorEntry(lists, value, opts = null) { // GetParamData(0x1f, -1, value) @0x209f20 -> WithSubType @0x209f24
  return (roP6TheaterWithSubType(lists, 31, -1, opts) ?? []).find((e) => e.value === value) ?? null;
}

const ENCODE_DRAFT_HANDLERS = {
  1: (_P, v) => ({ ci: 57, params: [v(0), v(1)] }),
  2: (P, v, lists, opts) => {
    const c = colorEntry(lists, P[1].value, opts);
    if (!c) return null; // unreachable from the UI (Confirm needs pd1 >= 0)
    return { ci: P[0].value === 1 ? 29 : 30, params: [String(c.rgb[0]), String(c.rgb[1]), String(c.rgb[2]), v(2)] };
  },
  3: (P, v) => ({ ci: P[0].value === 1 ? 37 : 38, params: [v(1), v(2)] }),
  4: (_P, v) => ({ ci: 13, params: [v(1), '6'] }),
  5: (_P, v) => ({ ci: 35, params: [v(1), '1', '1'] }),
  6: (_P, v) => ({ ci: 36, params: [v(1)] }),
  7: (_P, v) => ({ ci: 43, params: [v(1)] }),
  8: (_P, v) => ({ ci: 61, params: [v(0), v(1), '0'] }),
  9: (_P, v) => ({ ci: 60, params: [v(0), v(1), v(2)] }),
  10: (_P, v) => ({ ci: 58, params: [v(0), v(1), v(2)] }),
  11: (_P, v) => ({ ci: 59, params: [v(0)] }),
  12: (_P, v) => ({ ci: 14, params: [v(0), '-1', '1', v(1)] }),
  13: (_P, v) => ({ ci: 16, params: [v(1), '1', '1', '0', '1', v(2)] }),
  14: (_P, v) => ({ ci: 16, params: [v(0), '0', '0', '0', '1', v(1)] }),
  15: (P, v) => {
    if (P[0].value === 1) return { ci: 17, params: ['1', v(1), v(2)] };
    if (P[0].value === 2) return { ci: 17, params: ['0', v(1), v(2)] };
    return { ci: 15, params: [v(1), v(2)] };
  },
  16: (_P, v) => ({ ci: 20, params: [v(1), '100'] }),
  17: (_P, v) => ({ ci: 21, params: [v(0)] }),
  18: (_P, v) => ({ ci: 55, params: [v(0), v(1), v(2)] }),
  19: (P, v) => ({ ci: 23, params: [v(0), v(1), v(2), String((P[3].value + P[3].mouth) | 0)] }),
  20: (P, v) => ({ ci: 25, params: [v(0), v(1), String((P[2].value + P[2].mouth) | 0)] }),
  21: (_P, v) => ({ ci: 24, params: [v(0)] }),
  22: () => ({ ci: 27, params: [] }),
  23: (P, v) => ({ ci: 3, params: [v(0), '-1', P[1].text] }),
  24: (P, v) => ({ ci: 7, params: [P[0].text, v(1), v(2)] }),
  25: (P, v) => ({ ci: 8, params: [P[0].text, v(1), v(2), v(3)] }),
  26: () => ({ ci: 6, params: [] }),
};

/** __SetScriptData @0x21a3f4 -> { ci, params[] } (unescaped; see roP6TheaterWireP). */
export function encodeRoP6TheaterDraft(draft, lists, opts = null) {
  if (!draft) return null;
  const fn = ENCODE_DRAFT_HANDLERS[draft.content];
  if (!fn) return null;
  const P = draft.params;
  return fn(P, (k) => String(P[k].value), lists, opts);
}

// ---- wire / ingest ---------------------------------------------------------

/** set 27 u16@+8 for the authorable cis (GetNetworkSendScpData @0x20f8e4); = the Lua arity. */
export const ROP6_THEATER_WIRE_COUNT = Object.freeze({
  3: 3, 6: 0, 7: 3, 8: 4, 13: 2, 14: 4, 15: 2, 16: 6, 17: 3, 20: 2, 21: 1, 23: 4, 24: 1, 25: 3,
  27: 0, 29: 4, 30: 4, 35: 3, 36: 1, 37: 2, 38: 2, 43: 1, 55: 3, 57: 2, 58: 3, 59: 1, 60: 3, 61: 3,
});

/** NetworkSendData::__EncodingParam @0x20f82c: ',' -> '{c}', '\n' -> '{n}'. */
export function roP6TheaterEncodeParam(s) {
  let out = '';
  for (const ch of String(s ?? '')) out += ch === ',' ? '{c}' : ch === '\n' ? '{n}' : ch;
  return out;
}

/** GetNetworkSendScpData @0x20f8a0: the 'p' request field for (ci, params). */
export function roP6TheaterWireP(ci, params, counts = ROP6_THEATER_WIRE_COUNT) {
  const n = counts[ci] ?? 0;
  const parts = [];
  for (let i = 0; i < n; i += 1) parts.push(roP6TheaterEncodeParam(params?.[i] ?? ''));
  return parts.join(',');
}

/** ScriptFuncData::DecodeParam @0x20f6b0: '{c}' -> ','; under ROP6-B23 also
 *  decodes '{n}' -> '\n' (strict-original leaves '{n}' undecoded). */
export function roP6TheaterDecodeParam(s) {
  const opts = arguments.length > 1 ? arguments[1] : null;
  const out = String(s ?? '').split('{c}').join(',');
  if (out.includes('{n}') && applyRoP6Patch(optPolicy(opts), 'ROP6-B23', 'theaterSchema.decodeParamNewline', {})) {
    return out.split('{n}').join('\n');
  }
  return out;
}

// ---- edit routing / decode -------------------------------------------------

/** __GetItemEditMode table @0x85fc30 (ldrsb.w r0,[r3,#0x428] @0x2349b0, index ci-3); absent = 0. */
export const ROP6_THEATER_EDIT_MODE = Object.freeze({
  3: 8, 6: 8, 7: 8, 8: 8, 13: 3, 14: 5, 15: 5, 16: 5, 17: 5, 20: 8, 21: 6, 23: 7, 24: 7, 25: 7, 27: 7,
  29: 3, 30: 3, 35: 3, 36: 3, 37: 3, 38: 3, 43: 3, 55: 7, 57: 2, 58: 4, 59: 4, 60: 4, 61: 4,
});

/** SetInitData first switch (tbh @0x229f2e): ci -> [cat, tab]; ci 16 depends on p1. */
const EDIT_CAT_TAB = Object.freeze({
  3: [7, 0], 6: [7, 3], 7: [7, 1], 8: [7, 2], 13: [2, 2], 14: [4, 0], 15: [4, 3], 17: [4, 3], 20: [4, 4],
  21: [5, 0], 23: [6, 1], 24: [6, 3], 25: [6, 2], 27: [6, 4], 29: [2, 0], 30: [2, 0], 35: [2, 3], 36: [2, 4],
  37: [2, 1], 38: [2, 1], 43: [2, 5], 55: [6, 0], 57: [1, 0], 58: [3, 2], 59: [3, 3], 60: [3, 1], 61: [3, 0],
});

/** Row Edit routing. mode 0 = the editor stays hidden (__ChangeItemEditMode(0)). mode is the
 *  bottom-bar highlight; cat/tab come from SetInitData (Reaction ci 20: mode 8 in
 *  strict-original, mode 5 Sound under ROP6-B23). */
export function roP6TheaterEditTarget(script) {
  const opts = arguments.length > 1 ? arguments[1] : null;
  const s = roP6TheaterNormScript(script);
  let mode = ROP6_THEATER_EDIT_MODE[s.ci] ?? 0;
  if (!mode) return { mode: 0, ci: s.ci };
  if (s.ci === 20 && applyRoP6Patch(optPolicy(opts), 'ROP6-B23', 'theaterSchema.reactionEditMode', { ci: 20, strictMode: mode, patchedMode: 5 })) {
    mode = 5;
  }
  const [cat, tab] = s.ci === 16 ? [4, s.params[1] === '1' ? 1 : 2] : EDIT_CAT_TAB[s.ci];
  return { mode, ci: s.ci, cat, tab, content: roP6TheaterContentOf(cat, tab) };
}

function decodeColorScript({ s, P, ps, set, lists }) {
  set(0, s.ci === 29 ? '1' : '0');
  const rgb = [roP6TheaterAtoi(ps(0)), roP6TheaterAtoi(ps(1)), roP6TheaterAtoi(ps(2))];
  const i = (roP6TheaterParamList(lists, 31) ?? []).findIndex((e) => e.rgb[0] === rgb[0] && e.rgb[1] === rgb[1] && e.rgb[2] === rgb[2]);
  roP6TheaterChangeIndex(P[1], i); // GetParamDataIdx_Color @0x20959c, -1 -> unset
  set(2, ps(3));
}

const decodeP012 = ({ ps, set }) => { set(0, ps(0)); set(1, ps(1)); set(2, ps(2)); };
const decodeP1From0 = ({ ps, set }) => { set(1, ps(0)); };
const decodeP0From0 = ({ ps, set }) => { set(0, ps(0)); };
const decodeP01 = ({ ps, set }) => { set(0, ps(0)); set(1, ps(1)); };
const decodeCover = ({ s, ps, set }) => { set(0, s.ci === 37 ? '1' : '0'); set(1, ps(0)); set(2, ps(1)); };

const DECODE_SCRIPT_HANDLERS = {
  3: ({ ps, set }) => { set(0, ps(0)); set(1, ps(2)); },
  7: decodeP012, 58: decodeP012, 60: decodeP012,
  8: ({ ps, set }) => { set(0, ps(0)); set(1, ps(1)); set(2, ps(2)); set(3, ps(3)); },
  13: decodeP1From0, 20: decodeP1From0, 35: decodeP1From0, 36: decodeP1From0, 43: decodeP1From0,
  14: ({ ps, set }) => { set(0, ps(0)); set(1, ps(3)); },
  15: ({ ps, set }) => { set(0, '0'); set(1, ps(0)); set(2, ps(1)); },
  16: ({ t, ps, set }) => {
    if (t.content === 13) { set(1, ps(0)); set(2, ps(5)); } else { set(0, ps(0)); set(1, ps(5)); }
  },
  17: ({ ps, set }) => { set(0, ps(0) === '1' ? '1' : '2'); set(1, ps(1)); set(2, ps(2)); },
  21: decodeP0From0, 24: decodeP0From0, 59: decodeP0From0,
  23: ({ P, ps, set }) => { set(0, ps(0)); set(1, ps(1)); set(2, ps(2)); P[3].sub = int8(P[0].value); set(3, ps(3)); },
  25: ({ P, ps, set }) => { set(0, ps(0)); set(1, ps(1)); P[2].sub = int8(P[0].value); set(2, ps(2)); },
  29: decodeColorScript, 30: decodeColorScript,
  37: decodeCover, 38: decodeCover,
  55: ({ P, ps, set }) => { set(0, ps(0)); P[1].sub = int8(P[0].value); P[2].sub = int8(P[0].value); set(1, ps(1)); set(2, ps(2)); },
  57: decodeP01, 61: decodeP01,
};

/** SetInitData @0x229f18 (fill tbh @0x229fc8). `at` = the edited row's index in `scripts`. */
export function decodeRoP6TheaterScript(script, { lists, scripts = [], at = null, patchPolicy = null } = {}) {
  const t = roP6TheaterEditTarget(script, patchPolicy);
  if (!t.mode) return null;
  const s = roP6TheaterNormScript(script);
  const d = createRoP6TheaterDraft(t.content, { lists, scripts, at, keepLast: false, patchPolicy });
  const P = d.params;
  const ps = (i) => s.params[i] ?? '';
  const set = (k, v) => roP6TheaterSetParam(P[k], v, lists, patchPolicy);
  DECODE_SCRIPT_HANDLERS[s.ci]?.({ s, t, P, ps, set, lists });
  return Object.assign(d, { mode: t.mode, cat: t.cat, tab: t.tab, ci: s.ci });
}

// ---- controls --------------------------------------------------------------

/** ListRBtn @0x229760 (dir +1, wrap to 0) / ListLBtn @0x2297c8 (dir -1, wrap to n-1), then
 *  __ChangeIndex_ParamData_bySideBtn @0x229728 (+AfterProc). false when the list is empty/absent. */
export function roP6TheaterStepParam(draft, k, dir, lists) {
  const opts = arguments.length > 4 ? arguments[4] : null;
  const p = draft?.params?.[k];
  if (!p || !p.entries || !p.entries.length) return false;
  const n = p.entries.length;
  let i;
  if (dir > 0) { i = p.idx + 1; if (i >= n) i = 0; } else { i = p.idx - 1; if (i < 0) i = n - 1; }
  roP6TheaterChangeIndex(p, i);
  roP6TheaterAfterChange(draft, k, lists, opts);
  return true;
}

/** ProcessTick @0x229834: an auto step fires when the hold counter exceeds this. */
export const ROP6_THEATER_PARAM_HOLD_TICKS = 6;

/** OnKeyPress_CmdParam_ListBtn @0x228e24 + ProcessTick @0x229834 ([0x4d0] dir, [0x4d1]
 *  consumed, [0x4d4] counter, [0x4d8] held param). The caller steps when tick() returns
 *  { k, dir } and on upInside() === true (the release action). Under ROP6-B23, outside()
 *  clears k=-1 and dir=0 so arrow hold-repeat stops when dragging outside. */
export function createRoP6TheaterParamHold(opts = null) {
  const patchPolicy = optPolicy(opts);
  const s = { k: -1, dir: 0, counter: 0, consumed: false };
  return {
    state: s,
    inside(k, dir) { // state 1: down or move inside an arrow twin
      if (s.k >= 0 && s.k !== k) return;
      s.k = k; s.dir = dir; s.counter = 0;
    },
    outside() { // state 2
      s.counter = 0;
      if ((s.k >= 0 || s.dir !== 0)
        && applyRoP6Patch(patchPolicy, 'ROP6-B23', 'theaterSchema.paramHoldOutside', { k: s.k, dir: s.dir })) {
        s.k = -1;
        s.dir = 0;
      }
    },
    upInside() { // state 3 + the OnAction release
      const step = !s.consumed;
      s.consumed = false; s.counter = 0; s.k = -1;
      return step;
    },
    upOutside() { s.consumed = false; s.counter = 0; s.k = -1; }, // state 4
    tick() {
      if (s.k < 0 || s.dir === 0) return null;
      s.counter += 1;
      if (s.counter <= ROP6_THEATER_PARAM_HOLD_TICKS) return null;
      s.consumed = true; s.counter = 0;
      return { k: s.k, dir: s.dir };
    },
  };
}

/** A kind-1 button: OnAction_CmdParam_TextField @0x228fb0 (list 60) or SubListBtn @0x228edc. */
export function roP6TheaterParamOpen(draft, k) {
  const p = draft?.params?.[k];
  if (!p || p.kind !== 1) return null;
  if (p.list === 60) return { kind: 'text', k, text: p.text, maxLen: 0x40, mode: 0x100 };
  if (p.list >= 23 && p.list <= 25 && p.sub < 0) return { kind: 'refusal', k, key: 'cmd_param_need_base_value_char' };
  return {
    kind: 'picker', k, list: p.list, sub: p.sub, value: p.value, mouth: p.mouth,
    costumeInfo: p.list === 24 || p.list === 25, // network code 0x12 first (Create @0x230916)
    categoryList: p.list === 40 ? 41 : 0, // __InitCategoryBtnList(0x29) @0x2307fe
    mouthToggle: p.list === 23,
  };
}

/** CB_ParamSelecterClose @0x2296e0; entry null (closed without a pick) -> no change. */
export function roP6TheaterPickerClose(draft, k, entry, mouth, lists) {
  const opts = arguments.length > 5 ? arguments[5] : null;
  const p = draft?.params?.[k];
  if (!p || !entry) return false;
  p.mouth = mouth | 0;
  roP6TheaterSetParamEntry(p, entry);
  roP6TheaterAfterChange(draft, k, lists, opts);
  return true;
}

/** OnKeyPress_CmdParam_CheckBtn @0x2291a0 table @0x85f114/@0x85f128: list -> { kind, ch }. */
export const ROP6_THEATER_PREVIEW = Object.freeze({
  10: Object.freeze({ kind: 0, ch: 0 }),
  12: Object.freeze({ kind: 1, ch: 1 }),
  13: Object.freeze({ kind: 1, ch: 0 }),
  14: Object.freeze({ kind: 2, ch: 0 }),
});

/** TheaterMenuState::CheckString @0x221868: FilteringString @0x221784 then CutStringWithSize
 *  @0x2216fc (keep the first `max` code points). */
export function roP6TheaterCheckText(text, rule) {
  let s = String(text ?? '');
  for (const w of rule.words) {
    let pos = 0;
    for (;;) {
      const at = s.indexOf(w, pos);
      if (at < 0) break;
      s = s.slice(0, at) + rule.replacement + s.slice(at + w.length);
      pos = at + rule.replacement.length;
    }
  }
  if (rule.max > 0) {
    const cps = Array.from(s);
    if (cps.length > rule.max) s = cps.slice(0, rule.max).join('');
  }
  return s;
}
