// Theater screens/navigation/popups (forms 43-54 minus the container lists,
// plus play): navigation stack, top tabs, per-form tap handlers and the
// name/upload/declare popups (extracted from mountRoP6Theater).
import {
  ROP6_THEATER_EDITOR_CATEGORIES, roP6TheaterString, roP6TheaterDecodeParam,
} from './theater-editor-schema.js';
import { roP6TheaterB64Str } from '../core/theater-state.js';
import { newScriptEditer } from './theater-setup.js';

export function installTheaterScreens(ctx) {
  ctx.fn.note = (...args) => note(ctx, ...args); ctx.fn.refreshStories = (...args) => refreshStories(ctx, ...args);
  ctx.fn.refreshScenes = (...args) => refreshScenes(ctx, ...args); ctx.fn.go = (...args) => go(ctx, ...args);
  ctx.fn.listLeave = (...args) => listLeave(ctx, ...args); ctx.fn.listEnter = (...args) => listEnter(ctx, ...args);
  ctx.fn.clearEditState = (...args) => clearEditState(ctx, ...args); ctx.fn.back = (...args) => back(ctx, ...args);
  ctx.fn.tapPlay = (...args) => tapPlay(ctx, ...args); ctx.fn.storyPlay = (...args) => storyPlay(ctx, ...args);
  ctx.fn.scenePlay = (...args) => scenePlay(ctx, ...args); ctx.fn.tapPopup = (...args) => tapPopup(ctx, ...args);
  ctx.fn.tapScreen = (...args) => tapScreen(ctx, ...args); ctx.fn.topHelp = (...args) => topHelp(ctx, ...args);
  ctx.fn.helpUrlForContent = (...args) => helpUrlForContent(ctx, ...args); ctx.fn.ingestScripts = (...args) => ingestScripts(ctx, ...args);
  ctx.fn.captureScriptSlots = (...args) => captureScriptSlots(ctx, ...args); ctx.fn.go48 = (...args) => go48(ctx, ...args);
  ctx.fn.go49 = (...args) => go49(ctx, ...args); ctx.fn.go54 = (...args) => go54(ctx, ...args);
}

export function note(ctx, what, body) {
  const { S } = ctx;
  const { parseBody } = ctx.h;
  const p = parseBody(body);
  S.lastResult = p.result_code;
  S.lastMessage = p.message_desc ?? '';
  S.log.push({ what, result: S.lastResult });
  return p;
}

export function refreshStories(ctx) {
  const { S, request } = ctx;
  const p = note(ctx, 'mystory', request('/theater/mystory', {}));
  if (p.result_code === 0) {
    S.stories = p.story ?? [];
    S.storyOrder = p.story_order ?? [];
    // §1.4: TheStoryListData [4] story_slot_expandable; count/max keys.
    S.storySlots = {
      count: Number.isFinite(p.story_slot_count) ? p.story_slot_count : S.stories.length,
      max: Number.isFinite(p.story_slot_max) ? p.story_slot_max : 100,
      expandable: Number.isFinite(p.story_slot_expandable) ? p.story_slot_expandable : 0,
    };
  }
  return p;
}

export function refreshScenes(ctx) {
  const { S, request } = ctx;
  const p = note(ctx, 'myscene', request('/theater/myscene', {}));
  if (p.result_code === 0) {
    S.scenes = p.scene ?? [];
    S.sceneOrder = p.scene_order ?? [];
    S.sceneSlots = {
      count: Number.isFinite(p.scene_slot_count) ? p.scene_slot_count : S.scenes.length,
      max: Number.isFinite(p.scene_slot_max) ? p.scene_slot_max : 500,
      expandable: Number.isFinite(p.scene_slot_expandable) ? p.scene_slot_expandable : 0,
    };
  }
  return p;
}

export function go(ctx, formId) {
  const { S } = ctx;
  if (S.screen) S.stack.push(S.screen);
  S.screen = formId;
  S.popup = null;
}

// Native list scroll backup and entry (§1.7): 43/44/48 store their value
// when the menu is left; 54 stores it only in PlayTheaterPreProc.
export function listLeave(ctx, id) {
  const { lists } = ctx;
  const L = lists.get(id);
  if (L && L.desc.backup === 'close') L.backup = L.container.state.value;
}

export function listEnter(ctx, id, mode) {
  const { lists } = ctx;
  const L = lists.get(id);
  if (!L) return;
  L.pending = mode;
  L.hold = { dir: 0, armed: false, counter: 0 };
}

export function clearEditState(ctx) {
  const { S } = ctx;
  S.editMode = false;
  S.editSel = new Set();
}

function isListForm(ctx, id) {
  return typeof id === 'number' && ctx.lists.has(id);
}

function backListEnter(ctx, from, to) {
  if (from === 49 && to === 48) {
    listEnter(ctx, 48, 'reset');
    go48refresh(ctx);
    return;
  }
  if (!isListForm(ctx, to)) return;
  listEnter(ctx, to, 'restore');
  if (from === 'play') return;
  if (to === 43) refreshStories(ctx);
  else if (to === 44) refreshScenes(ctx);
  // to === 48 from 54: the native local __Init makes no request.
}

export function back(ctx) {
  const { S, hasBg54 } = ctx;
  const { stopPreview, closeEditorUi, changeItemEditMode } = ctx.fn;
  if ((S.screen === 55 || S.screen === 56) && S.scriptEditer) S.scriptEditer.textK = -1; // leaving 55/56 never strands a text field
  if (S.screen === 56 && S.picker) { // port verb: the picker closes without a pick (CB_ParamSelecterClose NULL leg @0x2296f8)
    S.picker = null; S.capture = null; S.screen = S.stack.pop() ?? 55; return S.screen;
  }
  if (S.screen === 55 && S.editor) { // port verb: Cancel without the 3-pump close (CmdEditerCB_Close(NULL) @0x23235e)
    stopPreview(true); closeEditorUi(); S.capture = null; changeItemEditMode(hasBg54() ? 0 : 1); return S.screen;
  }
  S.popup = null;
  S.capture = null;
  clearEditState(ctx);
  const from = S.screen;
  const to = S.stack.pop() ?? 0;
  S.screen = to;
  if (to === 0) S.playing = null;
  if (isListForm(ctx, from)) listLeave(ctx, from);
  if (isListForm(ctx, from) || from === 'play') backListEnter(ctx, from, to);
  return S.screen;
}

export function startPlay(ctx, kind, storyIdx, scenes) {
  const { S, lists, policy } = ctx;
  if (S.screen === 54) {
    const L = lists.get(54);
    if (L) L.backup = L.container.state.value; // PlayTheaterPreProc @0x2345cc
  } else if (S.screen === 43 || S.screen === 44 || S.screen === 48) {
    listLeave(ctx, S.screen);
  }
  // Normalize wire rows (script_idx/cmd_idx/param) to player rows.
  const norm = scenes.map((s) => ({
    idx: s.idx,
    scripts: (s.scripts ?? []).map((r) => ({
      ri: r.ri ?? r.script_idx,
      ci: r.ci ?? r.cmd_idx,
      tag: r.tag ?? r.cmd_tag,
      params: (r.params ?? r.param ?? []).map((p) => roP6TheaterDecodeParam(p, policy)),
    })),
  }));
  S.playing = { kind, storyIdx, scenes: norm, at: 0, player: null };
  if (S.screen !== 'play') {
    if (S.screen) S.stack.push(S.screen);
    S.screen = 'play';
  }
  return armPlayer(ctx);
}

export function armPlayer(ctx) {
  const { S, play } = ctx;
  const P = S.playing;
  if (!P || P.at >= P.scenes.length) {
    S.playing = null;
    back(ctx);
    return [];
  }
  P.player = play.createRoP6TheaterPlay(P.scenes[P.at].scripts ?? []);
  return P.player.step();
}

function tapPlayPause(P) {
  const paused = typeof P.player.togglePause === 'function' ? P.player.togglePause() : false;
  return { hit: 'play-pause', intent: paused ? 'theater-play-paused' : 'theater-play-resumed', paused, events: [] };
}

function tapPlayPrev(ctx, P) {
  if (P.player.pc <= 1 && P.at > 0) {
    P.at -= 1;
    const events = armPlayer(ctx);
    return { hit: 'play-prev', intent: 'theater-play-prev', events };
  }
  const events = typeof P.player.prev === 'function' ? P.player.prev() : [];
  return { hit: 'play-prev', intent: 'theater-play-prev', events: Array.isArray(events) ? events : [] };
}

function tapPlayNext(ctx, P) {
  const { S } = ctx;
  let events = typeof P.player.next === 'function' ? P.player.next() : P.player.tap().concat(P.player.step());
  if (!Array.isArray(events)) events = [];
  if (P.player.finished) {
    P.at += 1;
    events = events.concat(armPlayer(ctx));
  }
  return { hit: 'play-next', intent: S.playing ? 'theater-play-next' : 'theater-play-end', events };
}

function tapPlayStep(ctx, P) {
  const { S } = ctx;
  if (P.player.paused) {
    if (typeof P.player.setPaused === 'function') P.player.setPaused(false);
    return { hit: 'play', intent: 'theater-play-resumed', events: [] };
  }
  let events = P.player.tap();
  events = events.length ? events.concat(P.player.step()) : P.player.step();
  if (P.player.finished) {
    P.at += 1;
    events = events.concat(armPlayer(ctx));
    if (!S.playing) return { hit: 'play', intent: 'theater-play-end', events };
  }
  return { hit: 'play', intent: 'theater-play-step', events };
}

export function tapPlay(ctx, x, y) {
  const { S, inRect, ROP6_THEATER_PLAY_CONTROLS } = ctx;
  const P = S.playing;
  if (!P || !P.player) return { hit: null, intent: 'theater-play-idle' };
  if (inRect(ROP6_THEATER_PLAY_CONTROLS.close, x, y)) {
    S.playing = null;
    back(ctx);
    return { hit: 'play-close', intent: 'theater-play-close', events: [] };
  }
  if (inRect(ROP6_THEATER_PLAY_CONTROLS.pause, x, y)) return tapPlayPause(P);
  if (inRect(ROP6_THEATER_PLAY_CONTROLS.prev, x, y)) return tapPlayPrev(ctx, P);
  if (inRect(ROP6_THEATER_PLAY_CONTROLS.next, x, y)) return tapPlayNext(ctx, P);
  return tapPlayStep(ctx, P);
}

export function storyPlay(ctx, storyIdx) {
  const { request } = ctx;
  const p = note(ctx, 'loadstory', request(`/theater/loadstory/${storyIdx}`, {}));
  if (p.result_code !== 0) return { hit: 'play', intent: 'theater-play-failed' };
  const scenes = (p.scene_data ?? []).map((d) => ({ idx: d.scene_idx, scripts: d.script_json ?? [] }));
  const events = startPlay(ctx, 'story', storyIdx, scenes);
  return { hit: 'play', intent: 'theater-play-start', events };
}

export function scenePlay(ctx, sceneIdx) {
  const { request } = ctx;
  const p = note(ctx, 'loadscene', request(`/theater/loadscene/${sceneIdx}`, {}));
  if (p.result_code !== 0) return { hit: 'play', intent: 'theater-play-failed' };
  const events = startPlay(ctx, 'scene', -1, [{ idx: sceneIdx, scripts: p.script_json ?? [] }]);
  return { hit: 'play', intent: 'theater-play-start', events };
}

export function confirmNamePopup(ctx, mode, value) {
  const { S, request } = ctx;
  if (mode === 'story-create') {
    const p = note(ctx, 'createstory', request('/theater/createstory', { st: value }));
    if (p.result_code === 0) refreshStories(ctx);
  } else if (mode === 'scene-create') {
    const p = note(ctx, 'createscene', request('/theater/createscene', { st: value }));
    if (p.result_code === 0) refreshScenes(ctx);
  } else if (mode === 'story-rename' && S.selStory >= 0) {
    const p = note(ctx, 'modifyStory', request('/theater/modifyStory', { si: String(S.selStory), st: value }));
    if (p.result_code === 0) {
      refreshStories(ctx);
      if (S.screen === 48) go48refresh(ctx);
    }
  } else if (mode === 'scene-rename' && S.selScene >= 0) {
    const p = note(ctx, 'modifyScene', request('/theater/modifyScene', { si: String(S.selScene), st: value }));
    if (p.result_code === 0) refreshScenes(ctx);
  } else if (mode === 'board-search') {
    S.boardSearch = value;
    const p = note(ctx, 'board', request('/theaterboard/all/1', { qry: value }));
    S.board = p.entries ?? [];
    S.boardTab = 'Search';
  }
}

export function tapPopup50(ctx, name, text) {
  const { S } = ctx;
  const { theaterPopupText } = ctx.h;
  const P = S.popup;
  // NameEdit: input confirm creates/renames/searches (mode-set by opener).
  if (name === 'm_pnlTouch_CreateBtn' || name === 'm_pnlTouch_SearchBtn') {
    let value = theaterPopupText(text);
    if ((text === undefined || text === null) && !value && typeof P.value === 'string' && P.value) value = P.value;
    confirmNamePopup(ctx, P.mode, value);
    S.popup = null;
    return { hit: name, intent: 'theater-name-confirm' };
  }
  if (name === 'm_pnlTouch_InputArea' && text !== undefined) P.value = String(text);
  return { hit: name, intent: 'theater-popup-input' };
}

function tapPopup51Action(ctx, name) {
  const { S, request } = ctx;
  if (name === 'm_pnlTouch_UploadBtn' || name === 'm_pnlTouch_UpdateBtn') {
    const p = note(ctx, 'uploadStory', request('/theaterboard/uploadStory', {
      si: String(S.selStory), st: S.upload.st, ss: roP6TheaterB64Str(S.upload.ss ?? ''), sp: String(S.upload.sp), ev: String(S.upload.ev),
    }));
    S.popup = null;
    return { hit: name, intent: p.result_code === 0 ? 'theater-upload-ok' : 'theater-upload-failed' };
  }
  if (name === 'm_pnlTouch_EntryBtn') { S.upload.ev = 1; return { hit: name, intent: 'theater-upload-entry' }; }
  if (name === 'm_pnlTouch_NoEntryBtn') { S.upload.ev = 0; return { hit: name, intent: 'theater-upload-noentry' }; }
  if (name === 'm_pnlTouch_SpoilerLeftBtn') { const cur = Math.trunc(Number(S.upload.sp)) || 0; S.upload.sp = (cur + 6) % 7; return { hit: name, intent: 'theater-upload-sp' }; }
  if (name === 'm_pnlTouch_SpoilerRightBtn') { const cur = Math.trunc(Number(S.upload.sp)) || 0; S.upload.sp = (cur + 1) % 7; return { hit: name, intent: 'theater-upload-sp' }; }
  if (name === 'm_pnlTouch_EntryHelpBtn') return topHelp(ctx, name, 'help_url_board');
  return null;
}

export function tapPopup51(ctx, name, text) {
  const { S } = ctx;
  const out = tapPopup51Action(ctx, name);
  if (out) return out;
  if (name === 'm_pnlTouch_InputArea_Name' && text !== undefined) S.upload.st = text;
  if (name === 'm_pnlTouch_InputArea_Notice' && text !== undefined) S.upload.ss = text;
  return { hit: name, intent: 'theater-popup-input' };
}

export function tapPopup52(ctx, name, text) {
  const { S, request } = ctx;
  void text;
  const m = /^m_pnlTouch_ReasonBtn(\d)$/.exec(name);
  if (m) {
    S.declareReason = Number(m[1]);
    const p = note(ctx, 'reportabuse', request('/theaterboard/reportabuse', {}));
    S.lastStatic = p.result_code;
    S.popup = null;
    return { hit: name, intent: 'theater-declare-sent' };
  }
  return { hit: name, intent: 'theater-popup-input' };
}

export function tapPopup(ctx, name, text) {
  const { S } = ctx;
  const P = S.popup;
  if (name === 'm_pnlTouch_CloseBtn') {
    S.popup = null;
    return { hit: name, intent: 'theater-popup-close' };
  }
  if (P.form === 50) return tapPopup50(ctx, name, text);
  if (P.form === 51) return tapPopup51(ctx, name, text);
  if (P.form === 52) return tapPopup52(ctx, name, text);
  return { hit: name, intent: 'theater-popup-miss' };
}

export function rowFromY(ctx, id, listName, templateName, y) {
  const { mounted } = ctx;
  const { rowRect } = ctx.h;
  const m = mounted.get(id);
  const list = rowRect(m, listName);
  const tpl = rowRect(m, templateName);
  if (!list || !tpl || tpl.h <= 0) return -1;
  const row = Math.floor((y - list.y) / tpl.h);
  return row >= 0 ? row : -1;
}

/** ScriptFuncData::DecodeParam @0x20f6b0 on every script_json param (SetSceneInfo @0x20ed10). */
export function ingestScripts(ctx, json) {
  const { policy } = ctx;
  return (json ?? []).map((r) => ({ ...r, param: (r.param ?? []).map((p) => roP6TheaterDecodeParam(p, policy)) }));
}

export function captureScriptSlots(ctx, p) {
  const { S } = ctx;
  S.scriptSlots = {
    count: Number.isFinite(p.script_slot_count) ? p.script_slot_count : (S.scripts ?? []).length,
    max: Number.isFinite(p.script_slot_max) ? p.script_slot_max : 500,
    expandable: Number.isFinite(p.script_slot_expandable) ? p.script_slot_expandable : 0,
  };
}

// bottom-bar HelpBtn (m_pnlBottomBar_Touch_HelpBtn) per screen
const HELP_KEY_BY_SCREEN = Object.freeze({
  43: 'help_url_story',
  44: 'help_url_scene',
  45: 'help_url_storage',
  46: 'help_url_board',
  47: 'help_url_other_menu',
  48: 'help_url_story',
  54: 'help_url_scene_create',
});

export function helpKeyForScreen(ctx, id) {
  return HELP_KEY_BY_SCREEN[id] ?? 'help_url_story';
}

// Form 55 HelpBtn: ScriptEditer content id -> help_url_* key
const HELP_URL_BY_CONTENT = Object.freeze({
    1: 'help_url_bg_map',
    2: 'help_url_screen_eff_fade',
    3: 'help_url_screen_eff_cover',
    4: 'help_url_screen_eff_shake',
    5: 'help_url_screen_eff_focusline',
    6: 'help_url_screen_eff_focushline',
    7: 'help_url_screen_eff_gray',
    8: 'help_url_camera_move',
    9: 'help_url_camera_zoom',
    10: 'help_url_camera_focus_in',
    11: 'help_url_camera_focus_out',
    12: 'help_url_sound_bgm',
    13: 'help_url_sound_se',
    14: 'help_url_sound_amb',
    15: 'help_url_sound_volume',
    16: 'help_url_sound_voice',
    17: 'help_url_delay',
    18: 'help_url_char_costume',
    19: 'help_url_char_appear',
    20: 'help_url_char_motion',
    21: 'help_url_char_leave',
    22: 'help_url_char_leave_all',
    23: 'help_url_talk_dialogue',
    24: 'help_url_talk_monologue_order',
    25: 'help_url_talk_monologue_once',
    26: 'help_url_talk_wnd_close',
});

export function helpUrlForContent(ctx, content) {
  return HELP_URL_BY_CONTENT[content] ?? 'help_url_scene_create';
}

export function topHelp(ctx, hit, key) {
  const { edCat } = ctx;
  const out = { hit, intent: 'theater-help', key };
  if (edCat) out.url = roP6TheaterString(edCat.strings, key);
  return out;
}

export function go48(ctx, storyIdx) {
  const { S, request } = ctx;
  listLeave(ctx, 43); // 43 -> 48 resets (SceneInStory::Create(story,0,1) @0x237d22)
  clearEditState(ctx);
  S.selStory = storyIdx;
  const p = note(ctx, 'story', request(`/theater/story/${storyIdx}`, {}));
  S.storyDetail = p.result_code === 0 ? p : null;
  go(ctx, 48);
  listEnter(ctx, 48, 'reset');
}

export function go49(ctx) {
  const { S, request } = ctx;
  listLeave(ctx, 48);
  clearEditState(ctx);
  const p = note(ctx, 'unattached', request('/theater/unattachedScene', {}));
  S.unattached = p.result_code === 0 ? (p.scene ?? []) : [];
  S.linkSel = new Set();
  go(ctx, 49);
  listEnter(ctx, 49, 'reset');
}

export function go54(ctx, sceneIdx) {
  const { S, policy, request, hasBg54 } = ctx;
  listLeave(ctx, S.screen);
  S.selScene = sceneIdx;
  S.selScript = -1;
  clearEditState(ctx);
  const p = note(ctx, 'loadscene', request(`/theater/loadscene/${sceneIdx}`, {}));
  S.scripts = p.result_code === 0 ? ingestScripts(ctx, p.script_json) : [];
  if (p.result_code === 0) captureScriptSlots(ctx, p);
  S.editor = null;
  S.scriptEditer = newScriptEditer(policy);
  S.picker = null;
  S.capture = null;
  S.itemEditMode = hasBg54() ? 0 : 1; // SceneEditer::__Init @0x23494e-0x234958
  go(ctx, 54);
  listEnter(ctx, 54, 'reset');
}

export function tapTabs(ctx, name, id = ctx.S.screen) {
  const { S, request } = ctx;
  if (name === 'm_pnlBottomBar_Touch_StartBtn') { listLeave(ctx, S.screen); clearEditState(ctx); refreshStories(ctx); S.screen = 43; S.stack = []; listEnter(ctx, 43, 'reset'); return true; }
  if (name === 'm_pnlBottomBar_Touch_SceneBtn') { listLeave(ctx, S.screen); clearEditState(ctx); refreshScenes(ctx); S.screen = 44; S.stack = []; listEnter(ctx, 44, 'reset'); return true; }
  if (name === 'm_pnlBottomBar_Touch_StorageBtn') {
    listLeave(ctx, S.screen);
    clearEditState(ctx);
    const p = note(ctx, 'archives', request('/theaterboard/archives', {}));
    S.storage = p.entries ?? [];
    S.storageTab = 'download';
    S.screen = 45; S.stack = [];
    return true;
  }
  if (name === 'm_pnlBottomBar_Touch_BoardBtn') {
    listLeave(ctx, S.screen);
    clearEditState(ctx);
    const p = note(ctx, 'board', request('/theaterboard/all/1', {}));
    S.board = p.entries ?? [];
    S.screen = 46; S.stack = [];
    return true;
  }
  if (name === 'm_pnlBottomBar_Touch_OtherBtn') { listLeave(ctx, S.screen); clearEditState(ctx); S.screen = 47; S.stack = []; return true; }
  if (name === 'm_pnlBottomBar_Touch_HelpBtn') return topHelp(ctx, name, helpKeyForScreen(ctx, id));
  return false;
}

export function tapScreen(ctx, id, name, x, y) {
  const { S, request } = ctx;
  const tabs = tapTabs(ctx, name, id);
  if (tabs === true) return { hit: name, intent: 'theater-tab' };
  if (tabs && typeof tabs === 'object') return tabs;
  if (tabs === 'help') return { hit: name, intent: 'theater-help' };
  if (name === 'm_pnlTouch_SlotBuyBtn') {
    const p = note(ctx, 'expandSlot', request('/theater/expandSlot', {}));
    S.lastStatic = p.result_code;
    return { hit: name, intent: 'theater-slotbuy' };
  }
  if (id === 43) return tap43(ctx, name, y);
  if (id === 44) return tap44(ctx, name, y);
  if (id === 45) return tap45(ctx, name, y);
  if (id === 46) return tap46(ctx, name, y);
  if (id === 47) return tap47(ctx, name);
  if (id === 48) return tap48(ctx, name, y);
  if (id === 49) return tap49(ctx, name, y);
  if (id === 53) return tap53(ctx, name);
  if (id === 54) return tap54(ctx, name, y);
  return { hit: name, intent: 'theater-unmapped' };
}

function tapEditTopBar(ctx, name, helpKey, cancelExits) {
  const { S } = ctx;
  if (name === 'm_pnlTopBar_Touch_CancelBtn' && S.editMode) {
    S.editMode = false; S.editSel = new Set();
    return { hit: name, intent: 'theater-edit-cancel' };
  }
  if (name === 'm_pnlTopBar_Touch_CancelBtn') {
    if (cancelExits) {
      S.screen = 0; S.stack = []; S.playing = null;
      return { hit: name, intent: 'theater-exit' };
    }
    back(ctx);
    return { hit: name, intent: 'theater-back' };
  }
  if (name === 'm_pnlTopBar_Touch_HelpBtn') {
    return helpKey ? topHelp(ctx, name, helpKey) : { hit: name, intent: 'theater-noop' };
  }
  if (name === 'm_pnlTopBar_Touch_EditBtn') { S.editMode = true; return { hit: name, intent: 'theater-edit-on' }; }
  if (name === 'm_pnlTopBar_Touch_EditConfirmBtn') {
    S.editMode = false; S.editSel = new Set();
    return { hit: name, intent: 'theater-edit-off' };
  }
  return null;
}

function tapOrderMove(ctx, spec) {
  const { S, request } = ctx;
  const { movePair } = ctx.h;
  const mv = /^m_sgBottomBar_Edit_Touch_Move(Up|10Up|Top|Bottom|10Down|Down)Btn$/.exec(spec.name);
  if (!mv || S.editSel.size !== 1) return null;
  const [a] = [...S.editSel];
  const order = spec.order();
  const deltas = { Up: -1, '10Up': -10, Top: -order.length, Bottom: order.length, '10Down': 10, Down: 1 };
  const pair = movePair(order, a, deltas[mv[1]]);
  if (pair) {
    const p = note(ctx, spec.what, request(spec.url, spec.params(pair)));
    if (p.result_code === 0) spec.apply(p);
  }
  return { hit: spec.name, intent: 'theater-move' };
}

export function tap43(ctx, name, y) {
  const { S, request } = ctx;
  const top = tapEditTopBar(ctx, name, 'help_url_story_edit_mode', true);
  if (top) return top;
  if (name === 'm_sgBottomBar_Edit_Touch_DeleteBtn') {
    for (const idx of [...S.editSel]) {
      const p = note(ctx, 'removestory', request('/theater/removestory', { qry: String(idx) }));
      if (p.result_code !== 0) break;
    }
    S.editSel = new Set();
    refreshStories(ctx);
    return { hit: name, intent: 'theater-delete' };
  }
  if (name === 'm_sgBottomBar_Edit_Touch_SelAllBtn') {
    S.editSel = new Set(S.stories.map((s) => s.idx));
    return { hit: name, intent: 'theater-selall' };
  }
  const mvOut = tapOrderMove(ctx, {
    name,
    order: () => (S.storyOrder && S.storyOrder.length) ? S.storyOrder.slice() : S.stories.map((s) => s.idx),
    what: 'orderStory',
    url: '/theater/changeAuthorStoryOrder',
    params: (pair) => ({ qry: `${pair[0]}|${pair[1]}` }),
    apply: (p) => { S.stories = p.story ?? S.stories; S.storyOrder = p.story_order ?? []; },
  });
  if (mvOut) return mvOut;
  void y;
  // Row twins are hidden (P6-C36): dispatched by tapList/dispatchRow.
  return { hit: name, intent: 'theater-miss' };
}

export function tap44(ctx, name, y) {
  const { S, request } = ctx;
  const top = tapEditTopBar(ctx, name, 'help_url_scene_edit_mode', false);
  if (top) return top;
  if (name === 'm_sgBottomBar_Edit_Touch_DeleteBtn') {
    for (const idx of [...S.editSel]) {
      const p = note(ctx, 'removescene', request('/theater/removescene', { qry: String(idx) }));
      if (p.result_code !== 0) break;
    }
    S.editSel = new Set();
    refreshScenes(ctx);
    return { hit: name, intent: 'theater-delete' };
  }
  if (name === 'm_sgBottomBar_Edit_Touch_CopyBtn' && S.editSel.size > 0) {
    const p = note(ctx, 'cloneScene', request('/theater/cloneScene', { qry: [...S.editSel].join('^') }));
    if (p.result_code === 0) refreshScenes(ctx);
    S.editSel = new Set();
    return { hit: name, intent: 'theater-clone' };
  }
  if (name === 'm_sgBottomBar_Edit_Touch_SelAllBtn') {
    S.editSel = new Set(S.scenes.map((s) => s.idx));
    return { hit: name, intent: 'theater-selall' };
  }
  const mvOut = tapOrderMove(ctx, {
    name,
    order: () => (S.sceneOrder && S.sceneOrder.length) ? S.sceneOrder.slice() : S.scenes.map((s) => s.idx),
    what: 'orderScene',
    url: '/theater/changeAuthorSceneOrder',
    params: (pair) => ({ qry: `${pair[0]}|${pair[1]}` }),
    apply: (p) => { S.scenes = p.scene ?? S.scenes; S.sceneOrder = p.scene_order ?? []; },
  });
  if (mvOut) return mvOut;
  void y;
  // Row twins are hidden (P6-C36): dispatched by tapList/dispatchRow.
  return { hit: name, intent: 'theater-miss' };
}

export function tap45(ctx, name, y) {
  const { S, request } = ctx;
  const top = tapEditTopBar(ctx, name, 'help_url_storage_edit_mode', false);
  if (top) return top;
  if (name === 'm_pnlTouch_MyStoryBtn') {
    S.storageTab = 'mystory';
    const p = note(ctx, 'mystory', request('/theaterboard/mystory', {}));
    S.board = p.entries ?? [];
    return { hit: name, intent: 'theater-board' };
  }
  if (name === 'm_pnlTouch_DownloadStoryBtn') {
    S.storageTab = 'download';
    return { hit: name, intent: 'theater-import-request' };
  }
  void y;
  return { hit: name, intent: 'theater-miss' };
}

export function tap46(ctx, name, y) {
  const { S, request } = ctx;
  const { openNamePopup } = ctx.fn;
  if (name === 'm_pnlTouch_CancelBtn') { back(ctx); return { hit: name, intent: 'theater-back' }; }
  const tab = /^m_pnlTouch_Tab(AllView|MyStory|TopDown|Event|Search)$/.exec(name);
  if (tab) {
    if (tab[1] === 'Search') {
      openNamePopup('board-search');
      return { hit: name, intent: 'theater-popup-open' };
    }
    const urls = { AllView: '/theaterboard/all/1', MyStory: '/theaterboard/mystory', TopDown: '/theaterboard/playranking', Event: '/theaterboard/eventapplied' };
    const p = note(ctx, 'board', request(urls[tab[1]], {}));
    S.board = p.entries ?? [];
    S.boardTab = tab[1];
    return { hit: name, intent: 'theater-board' };
  }
  if (/^m_pnlTouch_PageBtn_/.test(name)) return { hit: name, intent: 'theater-page' };
  if (name === 'm_pnlTouch_BoardItem') {
    const row = rowFromY(ctx, 46, 'm_pnlItemList', 'm_pnlBoardItemBase', y);
    const item = row >= 0 ? (S.board ?? [])[row] : null;
    if (!item) return { hit: name, intent: 'theater-miss' };
    S.boardItem = item;
    go(ctx, 53);
    return { hit: name, intent: 'theater-open-board' };
  }
  return { hit: name, intent: 'theater-miss' };
}

export function tap47(ctx, name) {
  const { S } = ctx;
  if (name === 'm_pnlTopBar_Touch_CancelBtn') { back(ctx); return { hit: name, intent: 'theater-back' }; }
  if (name === 'm_pnlTouch_MainMenuBtn') {
    S.screen = 0; S.stack = []; S.playing = null;
    return { hit: name, intent: 'theater-exit' };
  }
  if (name === 'm_pnlTouch_PointShopBtn') return { hit: name, intent: 'theater-pointshop' };
  if (name === 'm_pnlTouch_PostBoxBtn') return { hit: name, intent: 'theater-postbox' };
  if (name === 'm_pnlTouch_OptionBtn') return { hit: name, intent: 'theater-option' };
  return { hit: name, intent: 'theater-miss' };
}

export function tap48(ctx, name, y) {
  const { S, request } = ctx;
  const { openNamePopup } = ctx.fn;
  // Help is a noop here (OnAction_TopBar_HelpBtn @0x21fb88): helpKey null.
  const top = tapEditTopBar(ctx, name, null, false);
  if (top) return top;
  if (name === 'm_sgStoryNameItem_Touch_EditBtn') {
    openNamePopup('story-rename');
    return { hit: name, intent: 'theater-popup-open' };
  }
  if (name === 'm_sgBottomBar_Edit_Touch_DeleteBtn') {
    for (const idx of [...S.editSel]) {
      const p = note(ctx, 'removeStoryScene', request('/theater/removeStoryScene', { si: String(S.selStory), qry: String(idx) }));
      if (p.result_code !== 0) break;
    }
    S.editSel = new Set();
    go48refresh(ctx);
    return { hit: name, intent: 'theater-unlink' };
  }
  const mvOut = tapOrderMove(ctx, {
    name,
    order: () => (S.storyDetail?.scene_order ?? []).slice(),
    what: 'orderLink',
    url: '/theater/changeStorySceneOrder',
    params: (pair) => ({ si: String(S.selStory), qry: `${pair[0]}|${pair[1]}` }),
    apply: (p) => { S.storyDetail = p; },
  });
  if (mvOut) return mvOut;
  void y;
  // Row twins are hidden (P6-C36): dispatched by tapList/dispatchRow.
  return { hit: name, intent: 'theater-miss' };
}

export function go48refresh(ctx) {
  const { S, request } = ctx;
  const p = note(ctx, 'story', request(`/theater/story/${S.selStory}`, {}));
  S.storyDetail = p.result_code === 0 ? p : null;
}

export function tap49(ctx, name, y) {
  const { S, request } = ctx;
  if (name === 'm_pnlTopBar_Touch_CancelBtn') { back(ctx); return { hit: name, intent: 'theater-back' }; }
  // Two stacked Confirm twins (top bar + bottom bar at (2,17,152,92));
  // the bottom one wins z — both confirm the link.
  if (name === 'm_pnlTopBar_Touch_ConfirmBtn' || name === 'm_pnlBottomBar_Touch_ConfirmBtn') {
    for (const idx of [...S.linkSel]) {
      const p = note(ctx, 'insertStoryScene', request('/theater/insertStoryScene', { si: String(S.selStory), qry: String(idx) }));
      if (p.result_code !== 0) break;
    }
    S.linkSel = new Set();
    back(ctx); // 49 -> 48 restores + go48refresh(ctx, §2f)
    return { hit: name, intent: 'theater-link-confirm' };
  }
  void y;
  // Row Select twin is hidden (P6-C36): dispatched by tapList/dispatchRow.
  return { hit: name, intent: 'theater-miss' };
}

export function tap53(ctx, name) {
  const { S, request } = ctx;
  if (name === 'm_pnlTouch_CloseBtn') { back(ctx); return { hit: name, intent: 'theater-back' }; }
  if (name === 'm_pnlTouch_DeclareBtn') {
    S.popup = { form: 52, mode: 'declare' };
    return { hit: name, intent: 'theater-popup-open' };
  }
  const urls = {
    m_pnlTouch_PlayBtn: '/theaterboard/play', m_pnlTouch_GoodBtn: '/theaterboard/like',
    m_pnlTouch_DeleteBtn: '/theaterboard/remove', m_pnlTouch_AddToStorageBtn: '/theaterboard/archive',
  };
  if (urls[name]) {
    const p = note(ctx, 'board-static', request(urls[name], {}));
    S.lastStatic = p.result_code;
    return { hit: name, intent: 'theater-board-static' };
  }
  if (name === 'm_pnlTouch_PrevItemBtn' || name === 'm_pnlTouch_NextItemBtn') {
    return { hit: name, intent: 'theater-board-page' };
  }
  return { hit: name, intent: 'theater-miss' };
}

export function tapCategory(ctx, C, name) {
  const { S, edCat } = ctx;
  const { changeItemEditMode } = ctx.fn;
 // OnAction_BottomBar_Normal_Btns @0x23559c
  if (!edCat) return { hit: name, intent: 'theater-editor-no-tables' };
  const sl = S.scriptSlots;
  if (sl && sl.count >= sl.max) { // @0x2355a8-0x2355bc
    return { hit: name, intent: 'theater-no-slot', notice: roP6TheaterString(edCat.strings, 'scp_edit_menu_no_empty_slot') };
  }
  if (!S.editor) S.selScript = -1; // @0x2355be-0x23561c
  changeItemEditMode(C.mode); // @0x2356b2-0x2356fa
  return { hit: name, intent: 'theater-script-new', cat: C.cat, content: S.editor ? S.editor.content : 0 };
}

function tapScriptMove(ctx, name) {
  const { S, request } = ctx;
  const { scriptMovePair } = ctx.h;
  const mv = /^m_pnlBottomBar_Edit_Touch_Move(Up|10Up|Top|Bottom|10Down|Down)Btn$/.exec(name);
  if (!mv || S.editSel.size !== 1) return null;
  const [a] = [...S.editSel];
  const pair = scriptMovePair(S.scripts, a, mv[1]);
  if (pair) {
    const p = note(ctx, 'orderScript', request('/theater/changeSceneScriptOrder', { si: String(S.selScene), qry: `${pair[0]}|${pair[1]}` }));
    if (p.result_code === 0) { S.scripts = ingestScripts(ctx, p.script_json); captureScriptSlots(ctx, p); }
  }
  return { hit: name, intent: 'theater-move' };
}

export function tap54(ctx, name, y) {
  const { S, request } = ctx;
  const top = tapEditTopBar(ctx, name, 'help_url_scene_create_edit_mode', false);
  if (top) return top;
  if (name === 'm_pnlTouch_TestPlayBtn') return scenePlay(ctx, S.selScene);
  const C = ROP6_THEATER_EDITOR_CATEGORIES.find((c) => c.twin === name);
  if (C) return tapCategory(ctx, C, name);
  if (name === 'm_pnlBottomBar_Edit_Touch_DeleteBtn') {
    const all = (S.scripts ?? []).slice(1).map((r) => r.script_idx);
    for (const ri of [...S.editSel].filter((id) => all.includes(id))) {
      const p = note(ctx, 'removeScript', request('/theater/removeScript', { si: String(S.selScene), ri: String(ri) }));
      if (p.result_code !== 0) break;
      S.scripts = ingestScripts(ctx, p.script_json);
      captureScriptSlots(ctx, p);
    }
    S.editSel = new Set();
    return { hit: name, intent: 'theater-delete' };
  }
  if (name === 'm_pnlBottomBar_Edit_Touch_SelAllBtn') {
    // OnAction_BottomBar_Edit_Btns @0x2368aa-0x2368ba -> __ProcAllSlot_Select @0x2357ec (type > 1 @0x235822).
    const all = (S.scripts ?? []).slice(1).map((r) => r.script_idx);
    S.editSel = S.editSel.size >= all.length ? new Set() : new Set(all);
    return { hit: name, intent: 'theater-selall' };
  }
  const mvOut = tapScriptMove(ctx, name);
  if (mvOut) return mvOut;
  void y;
  // Row twins are hidden (P6-C36): dispatched by tapList/dispatchRow.
  return { hit: name, intent: 'theater-miss' };
}
