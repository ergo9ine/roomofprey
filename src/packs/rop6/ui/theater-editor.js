// ScriptEditer (form 55): parameter editing, tabs, preview sound and the
// editor touch/tick lifecycle (extracted from mountRoP6Theater).
import {
  ROP6_THEATER_EDITOR_CATEGORIES, ROP6_THEATER_EDITOR_CONTENTS, ROP6_THEATER_EDITOR_TAB_W, roP6TheaterCategory, roP6TheaterContentOf, roP6TheaterEditorTwins, roP6TheaterString, createRoP6TheaterDraft, decodeRoP6TheaterScript, encodeRoP6TheaterDraft, roP6TheaterDraftComplete, roP6TheaterWireP, roP6TheaterStepParam, roP6TheaterParamOpen, ROP6_THEATER_PREVIEW,
} from './theater-editor-schema.js';
import { ROP6_ID_HIDDEN } from './forms.js';
import { formHitAt } from './hittest.js';

export function installTheaterEditor(ctx) {
  ctx.fn.refreshEditor = (...args) => refreshEditor(ctx, ...args);
  ctx.fn.stopPreview = (...args) => stopPreview(ctx, ...args);
  ctx.fn.closeEditorUi = (...args) => closeEditorUi(ctx, ...args);
  ctx.fn.changeItemEditMode = (...args) => changeItemEditMode(ctx, ...args);
  ctx.fn.tickEditor = (...args) => tickEditor(ctx, ...args);
  ctx.fn.editorDown = (...args) => editorDown(ctx, ...args);
  ctx.fn.editorMove = (...args) => editorMove(ctx, ...args);
  ctx.fn.editorUp = (...args) => editorUp(ctx, ...args);
  ctx.fn.ed55TouchRect = (...args) => ed55TouchRect(ctx, ...args);
}

/** Runtime visibility of a named form-55 element (§1.2); undefined = keep the authored word. */
export function ed55Shown(ctx, nm) {
  const { S, ed55Linked } = ctx;
  const E = S.editor;
  if (!E) return false;
  // ShowUpdated(hidden) CS(0) @0x229452/@0x2280dc (1 pump), __Disappear CS(2) @0x229282-0x22930e; a mid-close
  // ShowUpdated(shown)/__ChangeCurTab re-shows lines and Confirm with CS(1) (@0x229478/@0x2299d4), never Help.
  const gated = ed55Linked.has(nm) && (E.appear > 0 || (E.closing && !E.reshown));
  const area = /^m_pnlContentArea_Type([ABC])$/.exec(nm);
  if (area) return area[1] === ROP6_THEATER_EDITOR_CONTENTS[E.content]?.area;
  if (/^m_pnlType[ABC]_Touch_/.test(nm)) return E.twins.has(nm) && !gated;
  if (nm === 'm_pnlTouch_ConfirmBtn') return E.complete && !gated;
  if (nm === 'm_pnlTouch_HelpBtn') return !(E.appear > 0 || E.closing);
  return undefined;
}

export function ed55IdWordOf(ctx, control) {
  const { ed55 } = ctx;
  const w = control.idWord >>> 0;
  const nm = ed55.names.get(control.offset);
  const sh = nm ? ed55Shown(ctx, nm) : undefined;
  if (sh === undefined) return w;
  return (sh ? (w & ~ROP6_ID_HIDDEN) : (w | ROP6_ID_HIDDEN)) >>> 0;
}

export function ed55TabRect(ctx, i) {
  const { S, ed55 } = ctx;
 // __InitTabBtn @0x227e78: clone i at x = i*w inside m_pnlTabArea
  const C = S.editor && roP6TheaterCategory(S.editor.cat);
  if (!C || C.tabs <= 1 || i < 0 || i >= C.tabs) return null;
  const a = ed55.tabArea;
  const w = ROP6_THEATER_EDITOR_TAB_W[C.tabs];
  return { x: a.x + i * w, y: a.y, w, h: a.h };
}

export function ed55TouchRect(ctx, name) {
  const { S, ed55, lists, theaterBarTwinLive: roP6TheaterBarTwinLive } = ctx;
  const { syncList } = ctx.fn;
  const tab = /^m_pnlTabBtnBase(\d)_Touch(?:#(\d+))?$/.exec(name);
  if (tab) {
    const C = roP6TheaterCategory(S.editor.cat);
    if (!C || Number(tab[1]) !== C.tabs) return null;
    return ed55TabRect(ctx, tab[2] === undefined ? 0 : Number(tab[2]));
  }
  const r = ed55.rectOf(name);
  if (r) return ed55Shown(ctx, name) === false ? null : r;
  const C = ROP6_THEATER_EDITOR_CATEGORIES.find((c) => c.twin === name);
  if (C) {
    if (!roP6TheaterBarTwinLive(C.cat, S.itemEditMode)) return null;
    const L = lists.get(54);
    syncList(L);
    const e = L.absMap.get(name);
    return e ? { ...e.rect } : null;
  }
  return null;
}

/** Localized captions for the ScriptEditer tab strip. The XLS key is
 *  `cmd_tab_<category>_<tab>`; single-tab categories (BG/Delay) carry a
 *  plain category label. Missing keys fall back to the ordinal, never to a
 *  debug token. */
export function categoryTabTexts(ctx, cat) {
  const { edCat } = ctx;
  const C = roP6TheaterCategory(cat);
  const fallback = { BG: '배경', ScreenEff: '화면 효과', Camera: '카메라', Sound: '사운드', Delay: '딜레이', Char: '인물', Talk: '대사' };
  if (!C) return [];
  if (!C.tabKey) return [fallback[C.name] ?? C.name];
  const out = [];
  for (let i = 0; i < C.tabs; i += 1) {
    const key = C.tabKey.replace('%d', String(i));
    out.push(roP6TheaterString(edCat?.strings, key) || `${i + 1}`);
  }
  return out;
}

export function refreshEditor(ctx) {
  const { S, policy, edCat } = ctx;
 // __IsSetValueComplete @0x22939c + the paint projection
  const E = S.editor;
  if (!E) return;
  E.twins = roP6TheaterEditorTwins(E.content);
  E.complete = roP6TheaterDraftComplete(E.draft);
  const enc = encodeRoP6TheaterDraft(E.draft, edCat.lists, policy);
  S.draft = enc ? { ci: enc.ci, params: enc.params.slice() } : { ci: 0, params: [] };
  S.draft55 = {
    ci: S.draft.ci,
    items: E.draft.params.map((p) => ({ key: p.key, text: p.text, value: p.value, invalid: p.invalid, kind: p.kind, line: p.line })),
    cat: E.cat, tab: E.tab, content: E.content, complete: E.complete,
  };
  S.tab55 = E.tab;
  S.tabLabels = categoryTabTexts(ctx, E.cat);
}

export function stopPreview(ctx, resume) {
  const { S, edCat, outAudio } = ctx;
 // __StopTestListenSound @0x229144 + __ChangePlaySoundState(0,0,resume) @0x22908e-0x2290e4
  const SE = S.scriptEditer;
  const pl = SE.play;
  if (!pl) return;
  const pv = ROP6_THEATER_PREVIEW[pl.list]; // stop table = preview (kind, ch): tbb @0x229152
  if (pv) outAudio.push({ op: 'stop', bus: pv.kind, slot: pv.ch });
  if (resume && pl.list === 10) outAudio.push({ op: 'play', bus: 0, slot: 0, id: edCat.menuBgm, loop: -1 }); // @0x2290d0-0x2290f8
  SE.play = null; // @0x2290da-0x2290e0
}

export function stepParam(ctx, name, k, dir) {
  const { S, policy, edCat } = ctx;
 // __ChangeIndex_ParamData_bySideBtn @0x229728
  const E = S.editor;
  const ok = roP6TheaterStepParam(E.draft, k, dir, edCat.lists, policy);
  if (ok && S.scriptEditer.play && S.scriptEditer.play.k === k) stopPreview(ctx, true); // @0x22973a-0x22975c
  refreshEditor(ctx);
  const p = E.draft.params[k];
  return ok
    ? { hit: name, intent: 'theater-param-step', k, dir, value: p.value, text: p.text }
    : { hit: name, intent: 'theater-param-empty', k, dir }; // entries NULL/empty @0x229792-0x22979c / @0x2297fa-0x229804
}

export function previewParam(ctx, name, k) {
  const { S, outAudio } = ctx;
 // OnKeyPress_CmdParam_CheckBtn @0x2291a0 (state 3 @0x2291ae)
  const SE = S.scriptEditer;
  const p = S.editor.draft.params[k];
  if (!p || p.value < 0) return { hit: name, intent: 'theater-param-preview-none', k }; // @0x2291e2-0x2291e6
  if (SE.play) {
    const same = SE.play.k === k;
    stopPreview(ctx, true); // @0x22924a-0x22925c
    if (same) return { hit: name, intent: 'theater-param-preview', k, playing: false }; // @0x229260-0x229264
  }
  const pv = ROP6_THEATER_PREVIEW[p.list]; // table @0x85f114/@0x85f128; list 11 kind -1 refused @0x22920a
  if (!pv) return { hit: name, intent: 'theater-param-preview-none', k };
  outAudio.push({ op: 'play', bus: pv.kind, slot: pv.ch, id: p.value, loop: 1 }); // ChPlaySound(kind,value,ch,1,list) @0x229236
  SE.play = { list: p.list, k }; // __ChangePlaySoundState(list, pd, 0) @0x229244
  return { hit: name, intent: 'theater-param-preview', k, playing: true };
}

export function paramAction(ctx, name, tw) {
  const { S, edCat } = ctx;
  const { openPicker } = ctx.fn;
 // the B016 seam, per twin action
  const E = S.editor;
  const SE = S.scriptEditer;
  const k = tw.k;
  if (tw.action === 'prev' || tw.action === 'next') { // OnAction_CmdParam_ListLBtn @0x2297c8 / ListRBtn @0x229760
    const dir = tw.action === 'next' ? 1 : -1;
    if (!SE.hold.upInside()) return { hit: name, intent: 'theater-param-consumed', k, dir }; // [0x4d1] @0x229762 / @0x2297ca
    return stepParam(ctx, name, k, dir);
  }
  if (tw.action === 'preview') return previewParam(ctx, name, k);
  const o = roP6TheaterParamOpen(E.draft, k); // TextField @0x228fb0 (list 60) / SubListBtn @0x228edc
  if (!o) return { hit: name, intent: 'theater-miss' };
  if (o.kind === 'refusal') { // CommonPop::ShowPopup_OnlyText @0x228f38-0x228f86 (host popup: B061)
    return { hit: name, intent: 'theater-param-refused', k, key: o.key, notice: roP6TheaterString(edCat.strings, o.key) };
  }
  if (o.kind === 'text') {
    if (SE.textK >= 0) return { hit: name, intent: 'theater-param-text-busy', k }; // field showing @0x228fd8-0x228fe6
    SE.textK = k; // [0x4b8] @0x228ff0
    return { hit: name, intent: 'theater-param-text', k, text: o.text, maxLen: o.maxLen, mode: o.mode };
  }
  return openPicker(name, o); // §2.5
}

export function changeCurTab(ctx, tab, keepLast) {
  const { S, policy, edCat } = ctx;
 // __ChangeCurTab @0x2298b8 -> __SetContentControl @0x21afc4 (+ keepLast tbb @0x2299a0)
  stopPreview(ctx, true); // __ChangeCurTab @0x2298be-0x2298ca -> @0x2299e2-0x2299f2
  if (S.editor.closing) S.editor.reshown = true; // __SetContentControl CS(1) + __IsSetValueComplete(0) @0x2299d4
  const E = S.editor;
  E.tab = tab;
  E.content = roP6TheaterContentOf(E.cat, tab); // this[0x480+4*tab] @0x2299d8-0x2299dc
  E.draft = createRoP6TheaterDraft(E.content, { lists: edCat.lists, scripts: S.scripts ?? [], at: E.at, keepLast, patchPolicy: policy });
  refreshEditor(ctx);
}

export function openEditor(ctx, o) {
  const { S, ROP6_THEATER_EDITOR_ANIM, roP6DeltaFrame } = ctx;
  const { go } = ctx.fn;
 // SetCmdCategory @0x229c7c / SetInitData @0x229f18 + ShowUpdated @0x229468
  if (!S.editor) { // ShowUpdated hidden leg @0x2294a8-0x229556
    S.editor = {
      alpha: 0, df: roP6DeltaFrame(0, 100, 1), appear: ROP6_THEATER_EDITOR_ANIM.appear,
      closing: null, reshown: false, confirm: false, scp: null,
    };
    if (S.screen !== 55) go(55);
  } else if (S.editor.closing) S.editor.reshown = true; // shown leg: CS(1) @0x229478/@0x22948e-0x2294a6
  S.editor.cat = o.cat;
  S.editor.at = o.at; // [0x318] = cbItem @0x229c9c
  if (o.draft) {
    stopPreview(ctx, true); // SetInitData -> SetCmdCategory(cat,tab,item,0) -> __ChangeCurTab
    Object.assign(S.editor, { tab: o.tab, content: o.content, draft: o.draft });
    refreshEditor(ctx);
  } else changeCurTab(ctx, o.tab, o.keepLast);
}

export function closeEditorUi(ctx) {
  const { S } = ctx;
 // __Disappear @0x229270 -> OnSpriteEnd_CheckClose @0x228b5c Show(0)
  S.editor = null;
  if (S.scriptEditer) S.scriptEditer.textK = -1; // an aborted text field never locks theater-param-text-busy
  if (S.screen === 55) { S.popup = null; S.screen = S.stack.pop() ?? 54; }
}

export function changeItemEditMode(ctx, mode) {
  const { S, policy, edCat } = ctx;
 // __ChangeItemEditMode @0x231a3c
  S.itemEditMode = mode; // [0x255] @0x231b28
  const c = mode >= 2 && mode <= 8 ? mode - 1 : -1;
  if (c < 0) { if (S.editor) closeEditorUi(ctx); return; } // @0x2321fa
  const at = S.selScript >= 0 ? (S.scripts ?? []).findIndex((r) => r.script_idx === S.selScript) : -1;
  if (at >= 0 && !S.editor) { // @0x231b34-0x231b52 -> SetInitData
    const d = decodeRoP6TheaterScript(S.scripts[at], { lists: edCat.lists, scripts: S.scripts, at, patchPolicy: policy });
    if (d) { openEditor(ctx, { cat: d.cat, tab: d.tab, content: d.content, draft: d, at }); return; }
  }
  openEditor(ctx, { cat: c, tab: 0, at: null, keepLast: true }); // SetCmdCategory(c,0,NULL,1) @0x2321ec-0x2321f4
}

export function editorDown(ctx, x, y) {
  const { S, ed55 } = ctx;
 // DOWN -> SceneEditer::HitTestImpl @0x230af4
  const hit = formHitAt(ed55.hitForm, Math.trunc(x), Math.trunc(y), { idWordOf: (control) => ed55IdWordOf(ctx, control) });
  if (!hit || !hit.control) { S.capture = { form: 54 }; return null; } // 54 keeps its atomic UP model (B007)
  const name = ed55.names.get(hit.control.offset) ?? null;
  S.capture = { form: 55, name };
  const E = S.editor;
  if (name === 'm_pnlTouch_CancelArea') return cancelEditor(ctx, name); // state 1 @0x22937e
  if (name === 'm_pnlTabArea') return tabDown(ctx, x);
  const tw = name ? E.twins.get(name) : null;
  if (tw && (tw.action === 'prev' || tw.action === 'next')) { // OnKeyPress_CmdParam_ListBtn state 1 @0x228e80
    const p = E.draft.params[tw.k];
    const dir = tw.action === 'next' ? 1 : -1;
    if (p && p.entries && p.entries.length) S.scriptEditer.hold.inside(tw.k, dir); // entries gate @0x228e54-0x228e5c
    return { hit: name, intent: 'theater-param-hold', k: tw.k, dir };
  }
  if (!name) return { hit: null, intent: 'theater-miss' }; // nameless panel @48 swallows
  return { hit: name, intent: 'theater-press' };
}

export function editorMove(ctx, x, y) {
  const { S, ed55, inRect } = ctx;
  const c = S.capture;
  const E = S.editor;
  if (!c || c.form !== 55 || !E || !c.name) return null;
  const inside = inRect(ed55.rectOf(c.name), x, y);
  if (c.name === 'm_pnlTouch_CancelArea') return inside ? cancelEditor(ctx, c.name) : null; // state 1 = move inside too
  const tw = E.twins.get(c.name);
  if (!tw || (tw.action !== 'prev' && tw.action !== 'next')) return null;
  const p = E.draft.params[tw.k];
  if (!(p && p.entries && p.entries.length)) return null;
  if (inside) S.scriptEditer.hold.inside(tw.k, tw.action === 'next' ? 1 : -1); // state 1 re-zeroes the counter
  else S.scriptEditer.hold.outside(); // state 2: counter 0, held/dir kept @0x228eaa
  return null;
}

function editorUpHold(ctx, c, E, tw, inside) {
  const { S } = ctx;
  const p = E.draft.params[tw.k];
  if (!inside) {
    if (p && p.entries && p.entries.length) S.scriptEditer.hold.upOutside();
    return null; // state 4 @0x228eb2
  }
  return paramAction(ctx, c.name, tw); // state 3 @0x228e72 + OnAction (U2: native after the 5-pump press)
}

export function editorUp(ctx, x, y) {
  const { S, inRect } = ctx;
  const { tapListForm, helpUrlForContent, topHelp } = ctx.fn;
  const c = S.capture;
  S.capture = null;
  if (!c) return null;
  if (c.form === 54) return { ...tapListForm(54, x, y), form: 54 };
  const E = S.editor;
  if (c.form !== 55 || !E || !c.name) return null;
  if (c.name === 'm_pnlTabArea') return tabUp(ctx, x, y);
  if (c.name === 'm_pnlTouch_CancelArea') return null; // acts on DOWN only
  const tw = E.twins.get(c.name);
  const r = ed55TouchRect(ctx, c.name); // null while the twin is hidden (appear CS(0) / close CS(2))
  const inside = !!r && inRect(r, x, y);
  if (tw && (tw.action === 'prev' || tw.action === 'next')) {
    return editorUpHold(ctx, c, E, tw, inside);
  }
  if (!inside) return null;
  if (c.name === 'm_pnlTouch_ConfirmBtn') return confirmEditor(ctx, c.name);
  if (c.name === 'm_pnlTouch_HelpBtn') return topHelp(c.name, helpUrlForContent(S.editor?.content));
  return tw ? paramAction(ctx, c.name, tw) : null;
}

export function tabDown(ctx, x) {
  const { S, ed55 } = ctx;
 // OnKeyPress_TabBtnArea DOWN @0x229b0c
  const E = S.editor;
  const C = roP6TheaterCategory(E.cat);
  if (C.tabs <= 1) return cancelEditor(ctx, 'm_pnlTabArea'); // @0x229b18-0x229b34 (CancelArea, state 1)
  if (E.alpha !== 100) return { hit: 'm_pnlTabArea', intent: 'theater-tab55-wait' }; // @0x229b22-0x229b2a
  const w = ROP6_THEATER_EDITOR_TAB_W[C.tabs];
  const i = Math.floor((x - ed55.tabArea.x) / w);
  const hit = `m_pnlTabBtnBase${C.tabs}_Touch`;
  if (i < 0 || i >= C.tabs || i === E.tab) return { hit, intent: 'theater-tab55-same' }; // [0x460] skipped @0x229c38
  S.scriptEditer.tabArm = i; // [0x464] @0x229c66
  return { hit, intent: 'theater-tab55-arm', tab: i };
}

export function tabUp(ctx, x, y) {
  const { S, policy, inRect } = ctx;
  const { clearTabArmOnMiss } = ctx.h;
 // OnKeyPress_TabBtnArea UP @0x229b96-0x229bd8
  const E = S.editor;
  const SE = S.scriptEditer;
  const C = roP6TheaterCategory(E.cat);
  if (C.tabs <= 1 || E.alpha !== 100 || SE.tabArm < 0) { clearTabArmOnMiss(SE, policy); return null; }
  if (!inRect(ed55TabRect(ctx, SE.tabArm), x, y)) { clearTabArmOnMiss(SE, policy); return null; } // strict-original: UP elsewhere keeps arm (@0x229bae-0x229bb0)
  const i = SE.tabArm;
  SE.tabArm = -1; // @0x229bd4
  changeCurTab(ctx, i, true); // @0x229bcc
  return { hit: `m_pnlTabBtnBase${C.tabs}_Touch`, intent: 'theater-tab55', tab: i, content: E.content, sound: 'theater_param_edit_tab_click' };
}

export function disappearEditor(ctx, confirm) {
  const { S, ROP6_THEATER_EDITOR_ANIM, roP6DeltaFrame } = ctx;
 // TheaterUI_ScriptEditer::__Disappear @0x229270
  const E = S.editor;
  stopPreview(ctx, true); // @0x229276-0x22927c -> @0x229346-0x229352
  E.confirm = confirm; // [0x350] (Confirm @0x229364 / Cancel @0x22938a)
  if (!E.closing) E.closing = { ticks: ROP6_THEATER_EDITOR_ANIM.close }; // BGSkin CS(2) @0x229282; repeat: same state
  E.reshown = false; // Confirm/Help/tab CS(2) @0x229288-0x2292f6, direction(0) @0x2292f8-0x22930e
  E.df = roP6DeltaFrame(100, 0, 2); // @0x229310-0x22931e
}

export function cancelEditor(ctx, hit) {
 // OnKeyPress_CancelArea @0x229374
  disappearEditor(ctx, false);
  return { hit, intent: 'theater-back' };
}

export function confirmEditor(ctx, name) {
  const { S, policy, edCat } = ctx;
 // OnAction_ConfirmBtn @0x229358
  const enc = encodeRoP6TheaterDraft(S.editor.draft, edCat.lists, policy); // __SetScriptData @0x22935c -> [0x31c]
  if (!enc) return { hit: name, intent: 'theater-miss' };
  S.editor.scp = enc;
  disappearEditor(ctx, true);
  return { hit: name, intent: 'theater-script-confirm', ci: enc.ci, p: roP6TheaterWireP(enc.ci, enc.params) };
}

export function sendEditorScript(ctx, enc) {
  const { S, lists, request, hasBg54 } = ctx;
  const { syncList, note, ingestScripts, captureScriptSlots } = ctx.fn;
 // CmdEditerCB_Close @0x232204
  const p = roP6TheaterWireP(enc.ci, enc.params); // GetNetworkSendScpData @0x20f8a0
  if (S.selScript >= 0) { // ModifyScript @0x21082c
    const r = note('modifyScript', request('/theater/modifyScript', {
      si: String(S.selScene), ri: String(S.selScript), ci: String(enc.ci), p,
    }));
    if (r.result_code !== 0) return { intent: 'theater-script-failed', ci: enc.ci, p };
    S.scripts = ingestScripts(r.script_json);
    captureScriptSlots(r);
    S.selScript = -1; // NetCB_ChangeScript @0x234632
    changeItemEditMode(ctx, hasBg54() ? 0 : 1); // @0x234650-0x23465c
  } else { // SendScpData @0x20fdb4
    const r = note('insertScript', request('/theater/insertscript', { si: String(S.selScene), ci: String(enc.ci), p }));
    if (r.result_code !== 0) return { intent: 'theater-script-failed', ci: enc.ci, p };
    S.scripts = ingestScripts(r.script_json); // the insert echo carries script_json: no extra loadscene
    captureScriptSlots(r);
    const L = lists.get(54);
    syncList(L); // __BuildItemList @0x2347e6 (sizes rebuilt)
    L.container.setFirstItem(L.rows.filter((row) => row.kind !== 'trailer').length - 1); // SetFirstItem(n-1) @0x23480c
    syncList(L);
    changeItemEditMode(ctx, hasBg54() ? 0 : 1); // @0x234810-0x234820
  }
  return { intent: 'theater-script-sent', ci: enc.ci, p };
}

export function finishEditorClose(ctx) {
  const { S, outEvents, hasBg54 } = ctx;
 // OnSpriteEnd_CheckClose @0x228b5c: Show(0) @0x228b70, then CmdEditerCB_Close
  const E = S.editor;
  const scp = E.confirm ? E.scp : null; // [0x350] read at the end @0x228b80
  closeEditorUi(ctx);
  S.capture = null;
  if (!scp) { // CmdEditerCB_Close(NULL) @0x23235e-0x23236a
    changeItemEditMode(ctx, hasBg54() ? 0 : 1);
    outEvents.push({ ev: 'editor-closed', intent: 'theater-editor-cancelled' });
    return;
  }
  outEvents.push({ ev: 'editor-closed', ...sendEditorScript(ctx, scp) });
}

export function tickEditor(ctx) {
  const { S, outEvents, roP6DeltaFrameUpdate } = ctx;
 // ScriptEditer::ProcessTick @0x229834 (first in SceneEditer::ProcessTick @0x2368e8)
  const E = S.editor;
  if (E) { // cflUiForm::ProcessTick @0x229838 (a hidden form skips it @0x243672-0x24367e)
    if (E.appear > 0) E.appear -= 1; // state-0 end -> CS(1) @0x246e7a
    if (E.closing && (E.closing.ticks -= 1) <= 0) finishEditorClose(ctx); // BGSkin state-2 end
  }
  if (S.editor) S.editor.alpha = roP6DeltaFrameUpdate(S.editor.df); // @0x229840-0x229858
  const h = S.scriptEditer.hold.tick(); // @0x22985c-0x22989e
  if (h && S.editor) {
    const r = stepParam(ctx, null, h.k, h.dir);
    outEvents.push({ ev: 'param-step', k: h.k, dir: h.dir, value: r.value ?? null });
  }
}
