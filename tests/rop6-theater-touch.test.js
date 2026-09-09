/** RoP6 theater production-touch oracles (P6-THM / P6-C36).
 *
 * Drives REAL staged blobs through the real mount + tap path: every form
 * 43-56 publishes addressable cells, the five live lists follow the native
 * `ThUiHelper_SContainer` (window/scroll/row-local dispatch), stacked twins
 * resolve, and the 52/53 legs miss on empty lists (offline-dead).
 *
 * P6-C36 (P6-B007): the theater lists share ONE scroll-container model; the
 * row twins are transcribed from the anchored runtime tree (design §1.8) and
 * the row-local dispatch ports `OnKeyPress_ItemList`. Container vectors cite
 * the THEATER guest `libmyst2.theater.5579f076.arm32` (ctor @0x208d49,
 * SetCurrentValue @0x208fa4, __ItemAlignProc @0x209154, etc).
 *
 * P6-C36 (P6-B011): paint rows consume the same `S.list` window; the
 * paint/touch shared-origin invariant is pinned below.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createRoP6TheaterState, serializeRoP6TheaterDat, parseRoP6TheaterDat,
} from '../src/game/rop6/theater-state.js';
import { createRoP6TheaterServer } from '../src/game/rop6/theater-server.js';
import { buildRoP6TheaterBundle } from '../src/game/rop6/theater-bundle.js';
import { createRoP6TheaterPlay } from '../src/game/rop6/theater-play.js';
import {
  mountRoP6Theater, createRoP6TheaterContainer, createRoP6TheaterScrollBar, ROP6_THEATER_LISTS,
  roP6TheaterBarTwinLive, ROP6_THEATER_EDITOR_ANIM, ROP6_THEATER_PICKER_ANIM,
  ROP6_THEATER_PICKER_PAGE, ROP6_THEATER_PICKER_SE, roP6DeltaFrame, roP6DeltaFrameUpdate,
} from '../src/ui/rop6/theater.js';
import {
  planRoP6TheaterScreen,
  roP6TheaterListGeom,
  roP6TheaterScrollThumb,
} from '../src/render/rop6/theater-paint.js';
import { roP6SpriteSlots7 } from '../src/render/rop6/spritestate.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import {
  ROP6_THM_ROW_LISTS,
  roP6ThmOracleId,
  roP6TheaterHitCells,
  roP6TheaterRowCells,
  roP6TheaterOracleStrings,
} from '../src/ui/rop6/theater-touch.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6LinkedUiSounds } from '../src/game/rop6/audio.js';
import {
  ROP6_THEATER_EDITOR_CATEGORIES,
  ROP6_THEATER_EDITOR_TAB_W,
  ROP6_THEATER_EDITOR_CONTENTS,
  ROP6_THEATER_EDIT_MODE,
  ROP6_THEATER_WIRE_COUNT,
  ROP6_THEATER_PARAM_INVALID_KEY,
  roP6TheaterCategory,
  roP6TheaterContentOf,
  roP6TheaterEditorTwins,
  roP6TheaterEditTarget,
  roP6TheaterNormScript,
  buildRoP6TheaterStrings,
  roP6TheaterString,
  ROP6_THEATER_GATE_OPEN,
  buildRoP6TheaterParamLists,
  roP6TheaterParamList,
  roP6TheaterWithSubType,
  roP6TheaterItemState,
  roP6TheaterPickerItems,
  roP6TheaterPickerSelect,
  roP6TheaterAtoi,
  roP6TheaterSetParam,
  roP6TheaterChangeIndex,
  roP6TheaterSetParamEntry,
  roP6TheaterAfterChange,
  roP6TheaterPrevScript,
  createRoP6TheaterDraft,
  roP6TheaterDraftComplete,
  encodeRoP6TheaterDraft,
  decodeRoP6TheaterScript,
  roP6TheaterStepParam,
  ROP6_THEATER_PARAM_HOLD_TICKS,
  createRoP6TheaterParamHold,
  roP6TheaterParamOpen,
  roP6TheaterPickerClose,
  ROP6_THEATER_PREVIEW,
  roP6TheaterEncodeParam,
  roP6TheaterWireP,
  roP6TheaterDecodeParam,
  buildRoP6TheaterTextRule,
  roP6TheaterCheckText,
} from '../src/ui/rop6/theater-editor-schema.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const BLOBS = path.join(here, '..', 'public', 'assets6', 'blobs', 'gameui.png');

function loadStaged() {
  const info = new Uint8Array(fs.readFileSync(path.join(BLOBS, '0.bin')));
  const blobs = {};
  for (let id = 43; id <= 56; id += 1) {
    blobs[id] = new Uint8Array(fs.readFileSync(path.join(BLOBS, `1_${id - 1}.bin`)));
  }
  return { info, blobs };
}

function mountFresh(opts = {}) {
  const { info, blobs } = loadStaged();
  const st = createRoP6TheaterState();
  const server = createRoP6TheaterServer(st, {
    cash: 0,
    buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
  });
  const tm = mountRoP6Theater({
    blobs, infoBytes: info, server, play: { createRoP6TheaterPlay },
    tables: tables(), gate: ROP6_THEATER_GATE_OPEN, ...opts,
  });
  return { tm, server };
}

function freshTheater() {
  const { tm } = mountFresh();
  tm.enter();
  return tm;
}

/** Seed the offline server, then re-enter so the lists pick the data up. */
function freshTheaterWithServer(seed, opts) {
  const { tm, server } = mountFresh(opts);
  tm.enter();
  if (seed) seed(server);
  tm.enter();
  return { tm, server };
}

function center(rect) {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function tabTo(tm, name) {
  const r = tm.touchRect(name);
  assert.ok(r, `tab rect ${name}`);
  return tm.tap(r.x + r.w / 2, r.y + r.h / 2);
}

function tapName(tm, name, text) {
  const r = tm.touchRect(name);
  assert.ok(r, `rect ${name} on screen ${tm.state.screen}`);
  const c = center(r);
  return tm.tap(c.x, c.y, text);
}

function tapRow(tm, touchName, tpl, list, row, text) {
  const r = tm.itemRect(tpl, list, row);
  const c = tm.touchRect(touchName);
  assert.ok(r && c, `row rects ${touchName}#${row}`);
  return tm.tap(c.x + c.w / 2, r.y + r.h / 2, text);
}

function cellMap(tm) {
  return new Map(roP6TheaterHitCells(tm).map((c) => [c.name, c]));
}

/** Run `n` guest ticks; return the value sequence. */
function ticks(tm, n) {
  const out = [];
  for (let i = 0; i < n; i += 1) { tm.tick(); out.push(tm.listView().value); }
  return out;
}

function scene(server, title) { server.request('/theater/createscene', { st: title }); }
function story(server, title) { server.request('/theater/createstory', { st: title }); }

// ------------------------------------------------------ container vectors

test('thm list: container vectors match the native scroll model', () => {
  const c = createRoP6TheaterContainer({ viewport: 574 });
  c.setSizes([...Array(11).fill(154), 85]);
  assert.equal(c.state.max, 1205);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [0, 3, 0]);
  const seq = (target) => {
    c.setAlignBaseValueByItemIdx(target);
    const v = [];
    for (let i = 0; i < 40 && c.state.value !== c.state.alignTarget; i += 1) { c.update(); v.push(c.state.value); }
    return v;
  };
  assert.deepEqual(seq(3), [119, 208, 275, 325, 363, 391, 412, 428, 440, 449, 456, 461, 462]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [3, 6, 0]);
  assert.deepEqual(seq(6), [581, 670, 737, 787, 825, 853, 874, 890, 902, 911, 918, 923, 924]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [6, 9, 0]);
  assert.deepEqual(seq(11), [998, 1053, 1095, 1126, 1149, 1167, 1180, 1190, 1197, 1203, 1205]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [7, 11, -127]);
  assert.deepEqual(seq(4), [1054, 941, 856, 792, 744, 708, 681, 661, 646, 635, 627, 621, 616]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [4, 7, 0]);
  assert.deepEqual(seq(0), [458, 340, 251, 185, 135, 98, 70, 49, 33, 21, 12, 5, 0]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [0, 3, 0]);
  // Tap during a scroll retargets from the live value.
  c.setAlignBaseValueByItemIdx(3);
  for (let i = 0; i < 3; i += 1) c.update();
  assert.equal(c.state.value, 275);
  c.touchDown(0, 0);
  c.touchUp();
  assert.equal(c.state.alignTarget, 308);
  const rest = [];
  for (let i = 0; i < 20 && c.state.value !== c.state.alignTarget; i += 1) { c.update(); rest.push(c.state.value); }
  assert.deepEqual(rest, [287, 296, 303, 308]);
  assert.equal(c.itemPos(-1), 0);
  assert.equal(c.itemPos(99), 1205);
  // A rebuild without a restore resets the value (NetCB pattern).
  assert.equal(c.state.value, 308);
  c.setSizes([...Array(11).fill(154), 85]);
  assert.equal(c.state.value, 0);
  // TouchMove: d = y - lastY, then value -= d; release aligns.
  const d = createRoP6TheaterContainer({ viewport: 574 });
  d.setSizes([...Array(11).fill(154), 85]);
  d.touchDown(0, 300);
  d.touchMove(0, 200);
  assert.equal(d.state.value, 100);
  assert.equal(d.state.dragging, true);
  d.touchUp();
  assert.equal(d.state.alignTarget, 154);
});

// ------------------------------------------------------ VSBar1 per instance

test('thm list: the container drives its VSBar1 like the native (stale thumb after a shrink)', () => {
  // Port of UIHelper_VScrollBarBase (SetPageLength @0x1f2708, SetMaxValue
  // @0x1f2738, SetCurValue @0x1f2768); the call points are SContainer::Init
  // @0x209764, __SetMaxValue @0x209226-0x20922e and SetCurrentValue
  // @0x20903e-0x209048. The same call sequence run through the REAL code
  // under Unicorn gives these fields (fixer harness: 17000 calls, 0
  // mismatches; the old fresh-only model mismatched 3309).
  const c = createRoP6TheaterContainer({ viewport: 574, barTrack: 562 });
  const pick = (s) => ({ shown: s.shown, max: s.max, len: s.len, maxPos: s.maxPos, pos: s.pos });
  assert.deepEqual(pick(c.bar.state), { shown: false, max: 0, len: 0, maxPos: 0, pos: 0 }, 'Init hides the frame');
  c.setSizes([154, 154, 154, 154, 154, 85]);
  c.setCurrentValue(0, false, true);
  assert.deepEqual(pick(c.bar.state), { shown: true, max: 855, len: 377, maxPos: 185, pos: 0 });
  c.setAlignBaseValueByItemIdx(5);
  for (let i = 0; i < 40 && c.state.value !== c.state.alignTarget; i += 1) c.update();
  assert.equal(c.state.value, 281);
  assert.deepEqual(pick(c.bar.state), { shown: true, max: 855, len: 377, maxPos: 185, pos: 185 });
  // NetCB rebuild after a delete: span 393 <= 574 hides the frame only.
  c.setSizes([154, 154, 85]);
  c.setCurrentValue(c.state.value, false, true);
  assert.deepEqual(pick(c.bar.state), { shown: false, max: 393, len: 377, maxPos: 185, pos: 0 });
  // A re-grow recomputes; a new menu instance starts from the ctor again.
  c.setSizes([154, 154, 154, 154, 85]);
  assert.deepEqual(pick(c.bar.state), { shown: true, max: 701, len: 460, maxPos: 102, pos: 0 });
  c.newBar();
  assert.deepEqual(pick(c.bar.state), { shown: false, max: 0, len: 0, maxPos: 0, pos: 0 });
  // Direct bar vectors: SetCurValue clamps to [0, max]; max == page gives a
  // NaN ratio that vcvt turns into pos 0.
  const b = createRoP6TheaterScrollBar({ track: 562 });
  b.setPageLength(574);
  b.setMaxValue(1779);
  b.setCurValue(9999);
  assert.deepEqual(pick(b.state), { shown: true, max: 1779, len: 181, maxPos: 381, pos: 381 });
  b.setMaxValue(574);
  b.setCurValue(0);
  assert.deepEqual(pick(b.state), { shown: false, max: 574, len: 181, maxPos: 381, pos: 0 });
  // No bar without a track (the container stays usable on its own).
  assert.equal(createRoP6TheaterContainer({ viewport: 574 }).bar, null);
});

// ------------------------------------------------------ TH-19 reproducer (44)

test('thm list: form-44 rows/scroll/row-local dispatch (TH-19)', () => {
  const { tm, server } = freshTheaterWithServer((s) => { scene(s, 's0'); scene(s, 's1'); scene(s, 's2'); });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.state.screen, 44);
  let v = tm.listView();
  assert.deepEqual(v.rows.map((r) => r.kind), ['item', 'item', 'item', 'create', 'trailer']);
  assert.deepEqual(v.rows.map((r) => r.size), [154, 154, 154, 154, 85]);
  assert.equal(v.max, 127);
  assert.deepEqual([v.first, v.last, v.offset], [0, 3, 0]);
  // Row 1 Edit clone at (1067,243): open the scene editor for scenes[1].
  assert.equal(tm.tap(1125, 314).intent, 'theater-open-scene');
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.selScene, 1);
  tm.back();
  assert.equal(tm.state.screen, 44);
  assert.equal(tm.listView().value, 0);
  // Row 2.
  assert.equal(tm.tap(1125, 468).intent, 'theater-open-scene');
  assert.equal(tm.state.selScene, 2);
  tm.back();
  // Row 2 Play is gated closed (0 scripts) -> miss, screen stays 44.
  assert.equal(tm.tap(1014, 468).intent, 'theater-miss');
  assert.equal(tm.state.screen, 44);
  // The old authored template point no longer routes.
  assert.equal(tm.tap(111, 314).intent, 'theater-miss');
  // Bottom twin -> target max; 8 ticks.
  assert.equal(tm.tap(1251, 633).intent, 'theater-scroll-bottom');
  assert.equal(tm.listView().alignTarget, 127);
  assert.deepEqual(ticks(tm, 8), [35, 62, 82, 97, 108, 116, 122, 127]);
  assert.deepEqual([tm.listView().first, tm.listView().last, tm.listView().offset], [0, 4, -127]);
  // The create slot opens popup 50 scene-create.
  assert.equal(tm.tap(1125, 495).intent, 'theater-popup-open');
  assert.equal(tm.state.popup.form, 50);
  assert.equal(tm.state.popup.mode, 'scene-create');
  tm.state.popup = null;
  // A script in scene 2 opens row 2's Play gate.
  server.request('/theater/insertscript', { si: '2', ci: '3', p: '' });
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.tap(1014, 468).intent, 'theater-play-start');
});

// ------------------------------------------------------ ten scenes on 44

test('thm list: ten-scene form-44 scroll + backup/restore', () => {
  const { tm } = freshTheaterWithServer((s) => { for (let i = 0; i < 10; i += 1) scene(s, `s${i}`); });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  assert.equal(tm.listView().alignTarget, 462);
  assert.deepEqual(ticks(tm, 13), [119, 208, 275, 325, 363, 391, 412, 428, 440, 449, 456, 461, 462]);
  // Row 3 Edit selects scenes[3]; back restores the scroll value.
  assert.equal(tm.tap(1125, 166).intent, 'theater-open-scene');
  assert.equal(tm.state.selScene, 3);
  tm.back();
  assert.equal(tm.listView().value, 462);
  // Tabs reset the value.
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.listView().value, 0);
  // Mid-scroll a row tap is consumed as a scroll stop.
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  assert.deepEqual(ticks(tm, 3), [119, 208, 275]);
  assert.equal(tm.tap(1125, 166).intent, 'theater-list-scroll');
  assert.equal(tm.state.screen, 44);
  assert.equal(tm.listView().alignTarget, 308);
});

// ------------------------------------------------------ form 48

test('thm list: form-48 header + add + link scroll', () => {
  {
    const { tm } = freshTheaterWithServer((s) => { story(s, 'st'); });
    tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
    assert.equal(tm.tap(1125, 166).intent, 'theater-open-story');
    assert.equal(tm.state.screen, 48);
    const v = tm.listView();
    assert.deepEqual(v.rows.map((r) => r.kind), ['header', 'add', 'trailer']);
    assert.deepEqual(v.rows.map((r) => r.size), [84, 154, 85]);
    assert.equal(v.max, 0);
    assert.deepEqual(tm.touchRect('m_sgStoryNameItem_Touch_EditBtn'), { x: 1062, y: 83, w: 84, h: 84 });
    assert.equal(tm.tap(1104, 125).intent, 'theater-popup-open');
    assert.equal(tm.state.popup.mode, 'story-rename');
    tm.state.popup = null;
    assert.deepEqual(tm.itemRect('m_pnlSceneItemBase', 'm_pnlItemList', 0), { x: 51, y: 173, w: 1134, h: 154 });
    assert.equal(tm.tap(1125, 250).intent, 'theater-link-open');
    assert.equal(tm.state.screen, 49);
  }
  {
    const { tm } = freshTheaterWithServer((s) => {
      story(s, 'st');
      scene(s, 'a'); scene(s, 'b'); scene(s, 'c');
      for (let i = 0; i < 3; i += 1) s.request('/theater/insertStoryScene', { si: '0', qry: String(i) });
    });
    tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
    tm.tap(1125, 166);
    const v = tm.listView();
    assert.equal(v.max, 211);
    assert.deepEqual([v.first, v.last], [0, 4]);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    assert.deepEqual(ticks(tm, 10), [56, 98, 130, 154, 172, 185, 195, 203, 209, 211]);
    assert.deepEqual([tm.listView().first, tm.listView().last, tm.listView().offset], [1, 5, -127]);
    assert.equal(tm.touchRect('m_sgStoryNameItem_Touch_EditBtn'), null);
    assert.equal(tm.tap(1104, 125).intent, 'theater-open-scene');
    assert.equal(tm.state.selScene, 1);
  }
});

// ------------------------------------------------------ form 49

test('thm list: form-49 link picker scroll + select', () => {
  const { tm } = freshTheaterWithServer((s) => {
    story(s, 'st');
    for (const c of ['a', 'b', 'c', 'd', 'e']) scene(s, c);
  });
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tm.tap(1125, 166); // 48
  tm.tap(1125, 250); // Add -> 49
  assert.equal(tm.state.screen, 49);
  const v = tm.listView();
  assert.deepEqual(v.rows.map((r) => r.kind), ['header', 'item', 'item', 'item', 'item', 'item']);
  assert.deepEqual([v.first, v.last], [0, 4]);
  assert.equal(v.max, 263);
  assert.equal(tm.tap(1087, 227).intent, 'theater-select');
  assert.deepEqual([...tm.state.linkSel], [0]);
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  assert.deepEqual(ticks(tm, 11), [69, 121, 160, 189, 211, 228, 240, 249, 256, 261, 263]);
  assert.deepEqual([tm.listView().first, tm.listView().last, tm.listView().offset], [2, 5, -42]);
  assert.equal(tm.tap(1087, 426).intent, 'theater-select');
  assert.deepEqual([...tm.state.linkSel], [0, 3]);
});

// ------------------------------------------------------ form 54

test('thm list: form-54 BG-first rows, edit dispatch, TestPlay', () => {
  const { tm } = freshTheaterWithServer((s) => {
    scene(s, 'sc');
    for (const ci of ['57', '3', '14']) s.request('/theater/insertscript', { si: '0', ci, p: '' });
  });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.tap(1125, 166);
  assert.equal(tm.state.screen, 54);
  let v = tm.listView();
  assert.deepEqual(v.rows.map((r) => r.kind), ['header', 'bg', 'talk', 'script', 'trailer', 'trailer']);
  assert.deepEqual(v.rows.map((r) => r.size), [88, 88, 163, 88, 85, 168]);
  assert.deepEqual(v.rows.map((r) => r.rowY), [0, 88, 176, 339, 427, 512]);
  assert.equal(v.max, 106);
  assert.deepEqual([v.first, v.last], [0, 5]);
  // Header Edit -> scene-rename; the header is a cloned normal row.
  assert.equal(tm.tap(1105, 125).intent, 'theater-popup-open');
  assert.equal(tm.state.popup.mode, 'scene-rename');
  tm.state.popup = null;
  // BG Edit -> ScriptEditer with the BG command.
  assert.equal(tm.tap(1105, 213).intent, 'theater-script-edit');
  assert.equal(tm.state.screen, 55);
  assert.equal(tm.state.draft.ci, 57);
  assert.equal(tm.state.selScript, 0);
  tm.back();
  assert.equal(tm.state.screen, 54);
  // Talk Edit -> ci 3.
  assert.equal(tm.tap(1076, 335).intent, 'theater-script-edit');
  assert.equal(tm.state.draft.ci, 3);
  tm.back();
  // Script Edit -> ci 14.
  assert.equal(tm.tap(1105, 464).intent, 'theater-script-edit');
  assert.equal(tm.state.draft.ci, 14);
  tm.back();
  // TestPlay trailer at its live rect.
  assert.deepEqual(tm.touchRect('m_pnlTouch_TestPlayBtn'), { x: 431, y: 601, w: 296, h: 108 });
  assert.equal(tm.tap(651, 655).intent, 'theater-play-start');
  tm.state.playing = null;
  tm.state.screen = 54;
  tm.state.stack = [];
  tm.state.editMode = true;
  // Edit mode: TalkSel toggles scripts[1].
  assert.equal(tm.tap(1056, 337).intent, 'theater-select');
  assert.deepEqual([...tm.state.editSel], [1]);
  assert.equal(tm.tap(1056, 120).intent, 'theater-miss');
  assert.equal(tm.touchRect('m_pnlTouch_TestPlayBtn'), null);
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  assert.deepEqual(ticks(tm, 8), [30, 53, 70, 83, 92, 99, 104, 106]);
  assert.deepEqual([tm.listView().first, tm.listView().last, tm.listView().offset], [1, 5, -18]);
});

test('thm list: form-54 talk-first scene lists no data row', () => {
  const { tm } = freshTheaterWithServer((s) => {
    scene(s, 't');
    s.request('/theater/insertscript', { si: '0', ci: '3', p: '' });
  });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.tap(1125, 166);
  const v = tm.listView();
  assert.deepEqual(v.rows.map((r) => r.kind), ['header', 'trailer', 'trailer']);
  assert.deepEqual(v.rows.map((r) => r.rowY), [0, 88, 173]);
});

// ------------------------------------------------------ top bar (A-04)

test('thm list: the top-bar Edit slot is anchored and toggles edit mode by touch (43/44/48/49/54)', () => {
  // The top bar rides the form's OnResize anchor cascade (@0x243f9c, the
  // same rop6AdjustFormTree pass as the list/scroll subtrees): the shared
  // Edit/EditConfirm slot (al 0x80, authored (-2,0,115,78)) right-anchors to
  // (1167,0,115,78), Help to (1071,0,84,75). Native toggle:
  // SceneMenu::OnAction_TopBar_EditModeBtn @0x22d584 -> __ChangeMode
  // @0x22d3b8 (Edit <-> EditConfirm swap in the same slot).
  const { tm, server } = freshTheaterWithServer((s) => {
    story(s, 'st');
    for (let i = 0; i < 10; i += 1) scene(s, `s${i}`);
    s.request('/theater/insertStoryScene', { si: '0', qry: '0' });
    s.request('/theater/insertscript', { si: '0', ci: '3', p: '' });
  });
  void server;
  const slot = { x: 1167, y: 0, w: 115, h: 78 };
  const checkBar = (id) => {
    assert.equal(tm.state.screen, id);
    assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_EditBtn'), slot, `${id} Edit`);
    assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_EditConfirmBtn'), slot, `${id} EditConfirm`);
    assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_HelpBtn'), { x: 1071, y: 0, w: 84, h: 75 }, `${id} Help`);
    assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_CancelBtn'), { x: -2, y: 0, w: 81, h: 78 }, `${id} Cancel`);
    // The old R12 cell (Edit shifted +81 onto Help's authored cell) is empty.
    assert.equal(tm.tap(137, 39).intent, 'theater-miss', `${id} old R12 cell`);
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on', `${id} Edit by touch`);
    assert.equal(tm.state.editMode, true);
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-off', `${id} EditConfirm by touch`);
    assert.equal(tm.state.editMode, false);
  };
  checkBar(43);
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  checkBar(44);
  // 44: edit mode reached by touch selects a LATER row after a scroll.
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  ticks(tm, 13);
  assert.equal(tm.listView().value, 462);
  assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on');
  assert.equal(tm.tap(1087, 314).intent, 'theater-select');
  assert.deepEqual([...tm.state.editSel], [tm.state.scenes[4].idx]);
  assert.equal(tm.tap(1224, 39).intent, 'theater-edit-off');
  assert.equal(tm.state.editSel.size, 0);
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  assert.equal(tm.tap(1125, 166).intent, 'theater-open-story');
  checkBar(48);
  // Row 1 (the linked scene, y 173..327) Edit -> 54; back; row 2 Add -> 49.
  assert.equal(tm.tap(1125, 250).intent, 'theater-open-scene');
  checkBar(54);
  tm.back();
  assert.equal(tm.state.screen, 48);
  assert.equal(tm.tap(1125, 404).intent, 'theater-link-open');
  assert.equal(tm.state.screen, 49);
  // 49's top-bar Confirm shares the anchored slot, so it no longer covers
  // Cancel (both were authored at (-2,0); the later Confirm twin won every
  // Cancel tap): Cancel goes back, Confirm links.
  assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_ConfirmBtn'), slot);
  assert.equal(tm.tap(38, 39).intent, 'theater-back');
  assert.equal(tm.state.screen, 48);
  assert.equal(tm.tap(1125, 404).intent, 'theater-link-open');
  assert.equal(tm.tap(1224, 39).intent, 'theater-link-confirm');
  assert.equal(tm.state.screen, 48);
});

// ------------------------------------------------------ ScrollBtn hold

test('thm list: ScrollBtn hold repeat (form 44)', () => {
  const { tm } = freshTheaterWithServer((s) => { for (let i = 0; i < 10; i += 1) scene(s, `s${i}`); });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.pressScroll('down');
  const rec = [];
  for (let i = 1; i <= 12; i += 1) {
    tm.tick();
    const v = tm.listView();
    rec.push(`${v.value}/${v.alignTarget}/${v.first}`);
  }
  assert.deepEqual(rec, [
    '0/0/0', '0/0/0', '0/0/0', '0/0/0', '0/0/0', '0/0/0',
    '0/616/0', '158/770/1', '315/924/2', '471/1078/3', '626/1205/4', '774/1205/5',
  ]);
  tm.releaseScroll(true);
  assert.equal(tm.listView().alignTarget, 1205);
  assert.equal(ticks(tm, 20).at(-1), 1205);
  // Press then release: one OnAction step (first + 3).
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.listView(); // consume the tab reset before the press
  tm.pressScroll('down');
  tm.releaseScroll(true);
  assert.equal(tm.listView().alignTarget, 462);
  // Release outside: no step.
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.listView();
  tm.pressScroll('down');
  tm.releaseScroll(false);
  assert.equal(tm.listView().alignTarget, 0);
});

// ------------------------------------------------------ oracle shape

test('thm oracle: form-43 cells publish post-shift geometry (R11 dock)', () => {
  const tm = freshTheater();
  assert.equal(roP6ThmOracleId(tm), 43);
  const cells = cellMap(tm);
  // Bottom bar docks its panel bottom to 768: panel h=110 -> shift +658.
  const scene = cells.get('m_pnlBottomBar_Touch_SceneBtn');
  assert.ok(scene, 'SceneBtn published');
  assert.equal(scene.y, 658);
  assert.equal(scene.h, 93);
  for (const nm of ['m_pnlBottomBar_Touch_StartBtn', 'm_pnlBottomBar_Touch_StorageBtn',
    'm_pnlBottomBar_Touch_BoardBtn', 'm_pnlBottomBar_Touch_OtherBtn', 'm_pnlTopBar_Touch_CancelBtn',
    'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItem_Touch_EditBtn']) {
    assert.ok(cells.has(nm), `cell ${nm}`);
  }
  // P6-C36: the row twins are anchored (right edge), not the authored slot.
  const create = cells.get('m_pnlStoryItem_Touch_CreateBtn');
  const edit = cells.get('m_pnlStoryItem_Touch_EditBtn');
  assert.deepEqual([create.x, create.y, create.w, create.h], [1067, 89, 116, 143]);
  assert.deepEqual([edit.x, edit.y, edit.w, edit.h], [1067, 89, 116, 143]);
  const down = cells.get('m_pnlTouch_ScrollBtn_Down');
  assert.deepEqual([down.x, down.y, down.w, down.h], [1223, 539, 57, 63]);
});

test('thm oracle: tab taps walk 43-48 + rows follow the container', () => {
  const tm = freshTheater();
  const legs = [
    ['m_pnlBottomBar_Touch_SceneBtn', 44],
    ['m_pnlBottomBar_Touch_StorageBtn', 45],
    ['m_pnlBottomBar_Touch_BoardBtn', 46],
    ['m_pnlBottomBar_Touch_OtherBtn', 47],
    ['m_pnlBottomBar_Touch_StartBtn', 43],
  ];
  for (const [name, want] of legs) {
    const r = tapName(tm, name);
    assert.equal(r.intent, 'theater-tab', `tab ${name}`);
    assert.equal(tm.state.screen, want, `screen after ${name}`);
    assert.equal(roP6ThmOracleId(tm), want);
  }
  const c47 = cellMap(tm);
  assert.ok(!c47.has('m_pnlTouch_PointShopBtn'), 'back on 43: no 47 cells');
  tapName(tm, 'm_pnlBottomBar_Touch_OtherBtn');
  const cells47 = cellMap(tm);
  for (const nm of ['m_pnlTouch_PointShopBtn', 'm_pnlTouch_PostBoxBtn', 'm_pnlTouch_OptionBtn', 'm_pnlTouch_MainMenuBtn']) {
    assert.ok(cells47.has(nm), `47 cell ${nm}`);
  }
  assert.equal(tapName(tm, 'm_pnlTouch_PointShopBtn').intent, 'theater-pointshop');
  assert.equal(tapName(tm, 'm_pnlTouch_PostBoxBtn').intent, 'theater-postbox');
  assert.equal(tapName(tm, 'm_pnlTouch_OptionBtn').intent, 'theater-option');
  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  // Author a story: row-0 Create -> popup 50 -> confirm with text.
  assert.equal(tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0).intent, 'theater-popup-open');
  assert.equal(roP6ThmOracleId(tm), 50);
  const c50 = cellMap(tm);
  assert.ok(c50.has('m_pnlTouch_CreateBtn') && c50.has('m_pnlTouch_CloseBtn'), 'popup-50 cells');
  assert.equal(tapName(tm, 'm_pnlTouch_CreateBtn', 'thm story').intent, 'theater-name-confirm');
  assert.equal(tm.state.stories.length, 1);
  // Row oracle: one data row at the native list geometry (1134 wide).
  const rows = roP6TheaterRowCells(tm);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].key, rows[0].x, rows[0].y, rows[0].w, rows[0].h], ['row0', 51, 89, 1134, 154]);
  // Story Edit -> 48; Add -> 49; confirm with no pick -> 48.
  assert.equal(tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0).intent, 'theater-open-story');
  assert.equal(tm.state.screen, 48);
  assert.equal(tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0).intent, 'theater-link-open');
  assert.equal(tm.state.screen, 49);
  assert.equal(tapName(tm, 'm_pnlBottomBar_Touch_ConfirmBtn').intent, 'theater-link-confirm');
  assert.equal(tm.state.screen, 48);
});

test('thm oracle: link + scene editor + script line + play by taps', () => {
  const tm = freshTheater();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 's1');
  tapName(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tapRow(tm, 'm_pnlSceneItem_Touch_CreateBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 'c1');
  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
  assert.equal(tapRow(tm, 'm_pnlSceneItem_Touch_SelectBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0).intent, 'theater-select');
  tapName(tm, 'm_pnlBottomBar_Touch_ConfirmBtn');
  assert.equal(tm.state.screen, 48);
  // Scene Edit -> 54; BG first -> Talk tab 3 (close window, ci 6) by touch.
  assert.equal(tapRow(tm, 'm_pnlSceneItem_Touch_EditBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0).intent, 'theater-open-scene');
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.itemEditMode, 1);
  const c54 = cellMap(tm);
  assert.ok(c54.has('m_pnlBottomBar_Touch_TalkBtn') && c54.has('m_pnlTouch_TestPlayBtn'), '54 cells');
  assert.equal(tapName(tm, 'm_pnlBottomBar_Touch_TalkBtn').intent, 'theater-miss');
  assert.equal(tapName(tm, 'm_pnlBottomBar_Touch_BGBtn').intent, 'theater-script-new');
  assert.equal(tm.state.screen, 55);
  tm.tick();
  assert.deepEqual(
    [...cellMap(tm).keys()].sort(),
    ['m_pnlTouch_CancelArea', 'm_pnlTouch_HelpBtn', 'm_pnlTypeB_Touch_Line0_Btn', 'm_pnlTypeB_Touch_Line1_Btn'],
  );
  assert.equal(tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn').intent, 'theater-pick-open');
  assert.equal(tm.state.screen, 56);
  tm.tick();
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').intent, 'theater-pick-select');
  run(tm, 4);
  assert.equal(tm.state.screen, 55);
  assert.equal(tapName(tm, 'm_pnlTypeB_Touch_Line1_Btn').intent, 'theater-pick-open');
  tm.tick();
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').intent, 'theater-pick-select');
  run(tm, 4);
  assert.equal(tm.state.screen, 55);
  assert.ok(cellMap(tm).has('m_pnlTouch_ConfirmBtn'));
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 3);
  assert.equal(tm.state.scripts.length, 1);
  assert.equal(tapName(tm, 'm_pnlBottomBar_Touch_TalkBtn').intent, 'theater-script-new');
  assert.equal(tm.state.screen, 55);
  assert.ok(cellMap(tm).has('m_pnlTabBtnBase4_Touch'));
  tm.tick();
  const tab3 = center(tm.touchRect('m_pnlTabBtnBase4_Touch#3'));
  const tr = tm.tap(tab3.x, tab3.y);
  assert.equal(tr.intent, 'theater-tab55');
  assert.equal(tr.content, 26);
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 3);
  assert.equal(tm.state.scripts.length, 2);
  assert.equal(tm.state.scripts[1].cmd_idx, 6);
  // Test-play the scene, then play the whole story, by taps.
  assert.equal(tapName(tm, 'm_pnlTouch_TestPlayBtn').intent, 'theater-play-start');
  let r = tm.tap(640, 384);
  assert.ok(r.intent === 'theater-play-step' || r.intent === 'theater-play-end', `scene play tap: ${r.intent}`);
  for (let i = 0; i < 4 && tm.state.screen === 'play'; i += 1) r = tm.tap(640, 384);
  assert.notEqual(tm.state.screen, 'play', 'scene play ends by taps');
  tm.back();
  tm.back();
  assert.equal(tm.state.screen, 43);
  assert.equal(tapRow(tm, 'm_pnlStoryItem_Touch_PlayBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0).intent, 'theater-play-start');
  for (let i = 0; i < 6 && tm.state.screen === 'play'; i += 1) r = tm.tap(640, 384);
  assert.notEqual(tm.state.screen, 'play', 'story play ends by taps');
});

test('thm oracle: 52/53 refuse by miss on empty lists (offline-dead)', () => {
  const tm = freshTheater();
  tapName(tm, 'm_pnlBottomBar_Touch_BoardBtn');
  assert.equal(tm.state.screen, 46);
  assert.deepEqual(tm.state.board ?? [], [], 'board list empty (bridge static)');
  assert.equal(tapName(tm, 'm_pnlTouch_TabAllView').intent, 'theater-board');
  const r = tm.touchRect('m_pnlTouch_BoardItem');
  assert.ok(r, 'board item twin publishes');
  const c = center(r);
  assert.equal(tm.tap(c.x, c.y).intent, 'theater-miss');
  assert.equal(tm.state.screen, 46);
  assert.equal(tapName(tm, 'm_pnlTouch_TabSearch').intent, 'theater-popup-open');
  assert.equal(tapName(tm, 'm_pnlTouch_SearchBtn', 'q').intent, 'theater-name-confirm');
  assert.equal(tm.state.screen, 46);
  tapName(tm, 'm_pnlBottomBar_Touch_StorageBtn');
  assert.equal(tm.state.screen, 45);
  assert.deepEqual(tm.state.storage ?? [], [], 'storage empty (bridge static)');
  assert.equal(roP6TheaterRowCells(tm).length, 0);
});

test('thm oracle: upload form + 48 header rename answer by taps', () => {
  const tm = freshTheater();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 'up1');
  assert.equal(tapRow(tm, 'm_pnlStoryItem_Touch_UploadBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0).intent, 'theater-popup-open');
  assert.equal(roP6ThmOracleId(tm), 51);
  const c51 = cellMap(tm);
  for (const nm of ['m_pnlTouch_InputArea_Name', 'm_pnlTouch_InputArea_Notice', 'm_pnlTouch_UploadBtn',
    'm_pnlTouch_SpoilerLeftBtn', 'm_pnlTouch_SpoilerRightBtn', 'm_pnlTouch_EntryBtn', 'm_pnlTouch_NoEntryBtn']) {
    assert.ok(c51.has(nm), `51 cell ${nm}`);
  }
  assert.equal(tapName(tm, 'm_pnlTouch_SpoilerRightBtn').intent, 'theater-upload-sp');
  assert.equal(tapName(tm, 'm_pnlTouch_EntryBtn').intent, 'theater-upload-entry');
  tm.setUpload({ st: 'up1', ss: 'notice' });
  assert.equal(tapName(tm, 'm_pnlTouch_UploadBtn').intent, 'theater-upload-ok');
  // P6-C36: the 48 header real-child Edit twin now routes (anchored).
  tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  assert.equal(tm.state.screen, 48);
  const editTwin = tm.touchRect('m_sgStoryNameItem_Touch_EditBtn');
  assert.deepEqual(editTwin, { x: 1062, y: 83, w: 84, h: 84 });
  const ec = center(editTwin);
  assert.equal(tm.tap(ec.x, ec.y).intent, 'theater-popup-open');
  assert.equal(tm.state.popup.mode, 'story-rename');
});

test('thm oracle: strings serialize + 54 native rows + row-list coverage', () => {
  const tm = freshTheater();
  const s = roP6TheaterOracleStrings(tm);
  assert.ok(s.hits.includes('m_pnlBottomBar_Touch_SceneBtn:'), 'hits join');
  assert.equal(s.rows, '', 'no rows on empty 43');
  assert.deepEqual(Object.keys(ROP6_THM_ROW_LISTS).map(Number).sort((a, b) => a - b),
    [43, 44, 45, 46, 48, 49, 54], 'row lists cover every listed form');
  // 54 BG-first: bg (normal 88), talk (163), script (88); the header is not a
  // data row.
  const { tm: t2 } = freshTheaterWithServer((srv) => {
    scene(srv, 'c');
    for (const ci of ['57', '3', '14']) srv.request('/theater/insertscript', { si: '0', ci, p: '' });
  });
  tabTo(t2, 'm_pnlBottomBar_Touch_SceneBtn');
  t2.tap(1125, 166);
  const rows = roP6TheaterRowCells(t2);
  assert.deepEqual(rows.map((r) => r.key), ['row0', 'row1', 'row2']);
  assert.deepEqual(rows.map((r) => r.h), [88, 163, 88]);
});

// ---------------------------------------------- P6-C36 shared coordinate model

/** Pin the paint/touch shared-origin invariant for the active list:
 *  paint rows and touch rows derive from the same `S.list` window and the
 *  same anchored template, and the thumb is the same VSBar1 geometry. */
function checkShared(tm) {
  const v = tm.listView();
  const id = v.form;
  const g = roP6TheaterListGeom(tm.mounted.get(id), id);
  assert.ok(g, `geom ${id}`);
  const list = { x: 51, y: 89, w: 1134, h: 574 };
  const ops = planRoP6TheaterScreen(tm.state, tm.mounted);
  const INSIDE = new Set(['row', 'header', 'storyName', 'slot', 'slotBuy', 'testPlay']);
  for (const o of ops) {
    if (!INSIDE.has(o.op)) continue;
    assert.ok(o.rect.h > 0 && o.rect.w > 0, `${o.op} non-empty`);
    assert.ok(o.rect.x >= list.x && o.rect.y >= list.y
      && o.rect.x + o.rect.w <= list.x + list.w && o.rect.y + o.rect.h <= list.y + list.h,
    `${o.op} ${JSON.stringify(o.rect)} inside`);
  }
  const CLONE = new Set(['item', 'create', 'add', 'bg', 'script', 'talk', 'header']);
  const cloneRow = (r) => CLONE.has(r.kind) && !(r.kind === 'header' && r.name);
  const wantRows = v.rows.filter((r) => r.visible && cloneRow(r)
    && 89 + r.rowY < 663 && 89 + r.rowY + r.size > 89).map((r) => r.index);
  const rowOps = ops.filter((o) => o.op === 'row');
  assert.deepEqual(rowOps.map((o) => o.at), wantRows, 'clone row set');
  for (const o of rowOps) {
    const vr = v.rows[o.at];
    assert.deepEqual(o.full, vr.rect, `row ${o.at} full = view rect`);
    assert.equal(o.full.h, vr.size, `row ${o.at} h = size`);
  }
  const mode = (tm.state.editMode && ROP6_THEATER_LISTS[id].editable) ? 'edit' : 'normal';
  for (const o of rowOps) {
    const kindTwins = ROP6_THEATER_LISTS[id].twins[o.kind];
    const twins = mode === 'edit' ? (kindTwins?.edit ?? []) : (kindTwins?.normal ?? []);
    for (const [name] of twins) {
      const t = tm.rowTouchRect(name, o.at);
      if (t === null) continue;
      const cell = g.templates.get(o.tpl).cells.find((c) => c.name === name);
      assert.ok(cell, `cell ${name}`);
      assert.deepEqual(
        { x: t.x - o.full.x, y: t.y - o.full.y, w: t.w, h: t.h },
        cell.rel, `twin ${name} row ${o.at}`,
      );
    }
  }
  const tp = ops.find((o) => o.op === 'testPlay');
  const tpRect = tm.touchRect('m_pnlTouch_TestPlayBtn');
  if (tp) {
    assert.ok(tpRect, 'testPlay touchRect present');
    assert.deepEqual({ x: tpRect.x - tp.full.x, y: tpRect.y - tp.full.y }, { x: 380, y: 0 });
  } else {
    assert.equal(tpRect, null, 'testPlay touchRect null without op');
  }
  const hd = ops.find((o) => o.op === 'header' && o.form === 48);
  const hdRect = tm.touchRect('m_sgStoryNameItem_Touch_EditBtn');
  if (hd) {
    assert.ok(hdRect, '48 header touchRect present');
    assert.deepEqual({ x: hdRect.x - hd.full.x, y: hdRect.y - hd.full.y }, { x: 952, y: -6 });
  } else {
    assert.equal(hdRect, null, '48 header touchRect null without op');
  }
  // The thumb is the menu's own VSBar1 as the container drove it (S.list.bar,
  // A-02); while its frame is shown it equals the fresh-instance model of the
  // same (span, value).
  const bar = ops.find((o) => o.op === 'scrollbar');
  const span = v.rows.reduce((a, x) => a + x.size, 0);
  assert.equal(v.bar.max, span, 'bar span = container span');
  if (v.bar.len > 0) {
    assert.ok(bar, 'bar op present while the thumb has a length');
    assert.equal(bar.shown, v.bar.shown, 'frame state');
    assert.equal(bar.thumb.rect.y - 95, v.bar.pos, 'thumb pos');
    assert.equal(bar.thumb.rect.h, v.bar.len, 'thumb len');
  } else {
    assert.equal(bar, undefined, 'bar op absent without a thumb');
  }
  const th = roP6TheaterScrollThumb({ span, page: 574, track: 562, cur: v.value });
  if (v.bar.shown) assert.deepEqual({ len: v.bar.len, pos: v.bar.pos }, { len: th.len, pos: th.pos }, 'shown = fresh model');
  else assert.equal(th, null, 'hidden frame = fresh model hidden');
}

test('thm list: paint rows and touch rows share one coordinate model (43/44/48/49/54)', () => {
  // 43, five stories: settle to the bottom window 2..6, open row 3.
  {
    const { tm } = freshTheaterWithServer((s) => { for (let i = 0; i < 5; i += 1) story(s, `s${i}`); });
    checkShared(tm);
    assert.equal(tm.tap(1251, 633).intent, 'theater-scroll-bottom');
    ticks(tm, 3);
    assert.equal(tm.listView().value, 259);
    checkShared(tm);
    ticks(tm, 9);
    const v = tm.listView();
    assert.equal(v.value, 435);
    assert.deepEqual([v.first, v.last], [2, 6]);
    checkShared(tm);
    assert.equal(tm.tap(1125, 187).intent, 'theater-open-story');
    assert.equal(tm.state.selStory, 3);
    tm.back();
    assert.equal(tm.state.screen, 43);
    assert.equal(tm.listView().value, 435);
  }
  // 44, ten scenes: edit mode Select on the settled row 4.
  {
    const { tm } = freshTheaterWithServer((s) => { for (let i = 0; i < 10; i += 1) scene(s, `s${i}`); });
    tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
    checkShared(tm);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    ticks(tm, 3);
    assert.equal(tm.listView().value, 275);
    checkShared(tm);
    ticks(tm, 10);
    assert.equal(tm.listView().value, 462);
    checkShared(tm);
    // Edit mode by touch on the anchored top-bar Edit slot (A-04).
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on');
    checkShared(tm);
    assert.equal(tm.tap(1087, 314).intent, 'theater-select');
    assert.ok(tm.state.editSel.has(4));
    const ops = planRoP6TheaterScreen(tm.state, tm.mounted);
    assert.equal(ops.find((o) => o.op === 'row' && o.at === 4).selected, true);
  }
  // 48, three links: a top-clipped row 1 Edit still routes.
  {
    const { tm } = freshTheaterWithServer((s) => {
      story(s, 'st');
      for (const c of ['a', 'b', 'c']) scene(s, c);
      for (let i = 0; i < 3; i += 1) s.request('/theater/insertStoryScene', { si: '0', qry: String(i) });
    });
    tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
    tm.tap(1125, 166);
    checkShared(tm);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    ticks(tm, 10);
    assert.equal(tm.listView().value, 211);
    checkShared(tm);
    assert.equal(tm.tap(1125, 97).intent, 'theater-open-scene');
    assert.equal(tm.state.selScene, 0);
  }
  // 49, five scenes: a top-clipped row 2 Select still routes.
  {
    const { tm } = freshTheaterWithServer((s) => {
      story(s, 'st');
      for (const c of ['a', 'b', 'c', 'd', 'e']) scene(s, c);
    });
    tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
    tm.tap(1125, 166);
    tm.tap(1125, 250);
    checkShared(tm);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    ticks(tm, 11);
    assert.equal(tm.listView().value, 263);
    checkShared(tm);
    assert.equal(tm.tap(1087, 139).intent, 'theater-select');
    assert.deepEqual([...tm.state.linkSel], [1]);
  }
  // 54, BG-first: a top-clipped BG Edit opens the editor; edit mode shares too.
  {
    const { tm } = freshTheaterWithServer((s) => {
      scene(s, 'sc');
      for (const ci of ['57', '3', '14']) s.request('/theater/insertscript', { si: '0', ci, p: '' });
    });
    tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
    tm.tap(1125, 166);
    checkShared(tm);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    ticks(tm, 8);
    assert.equal(tm.listView().value, 106);
    checkShared(tm);
    assert.equal(tm.tap(1105, 119).intent, 'theater-script-edit');
    assert.equal(tm.state.draft.ci, 57);
    tm.back();
    assert.equal(tm.state.screen, 54);
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on');
    checkShared(tm);
  }
});

// ---- P6-C37 (P6-B014): editor schema

const XLSX = path.join(here, '..', 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin');
let TABLES = null;
const tables = () => (TABLES ??= parseRoP6Tables(new Uint8Array(fs.readFileSync(XLSX))));
const S = (ci, params) => ({ ci, params });
const openLists = () => buildRoP6TheaterParamLists(tables(), ROP6_THEATER_GATE_OPEN);
const gate = (g) => ({ ...ROP6_THEATER_GATE_OPEN, ...g });
const D = (L, c, o = {}) => createRoP6TheaterDraft(c, { lists: L, scripts: [], at: null, keepLast: true, ...o });
const E = (L, d) => { const e = encodeRoP6TheaterDraft(d, L); return [e.ci, e.params]; };

test('thm schema: categories/tabs follow SetCmdCategory @0x229c7c', () => {
  assert.deepEqual(
    ROP6_THEATER_EDITOR_CATEGORIES.map((c) => [c.cat, c.mode, c.tabs, c.first, c.twin]),
    [
      [1, 2, 1, 1, 'm_pnlBottomBar_Touch_BGBtn'],
      [2, 3, 6, 2, 'm_pnlBottomBar_Touch_ScreenEffBtn'],
      [3, 4, 4, 8, 'm_pnlBottomBar_Touch_CameraBtn'],
      [4, 5, 5, 12, 'm_pnlBottomBar_Touch_SoundBtn'],
      [5, 6, 1, 17, 'm_pnlBottomBar_Touch_DelayBtn'],
      [6, 7, 5, 18, 'm_pnlBottomBar_Touch_CharBtn'],
      [7, 8, 4, 23, 'm_pnlBottomBar_Touch_TalkBtn'],
    ],
  );
  assert.equal(roP6TheaterCategory(0), null);
  assert.equal(roP6TheaterCategory(8), null);
  assert.equal(roP6TheaterContentOf(2, -1), 0);
  assert.equal(roP6TheaterContentOf(2, 6), 0);
  assert.deepEqual(ROP6_THEATER_EDITOR_TAB_W, { 2: 643, 3: 429, 4: 322, 5: 258, 6: 214 });
  const strings = buildRoP6TheaterStrings(tables());
  const labels = ROP6_THEATER_EDITOR_CATEGORIES.map((c) => (
    c.tabKey
      ? Array.from({ length: c.tabs }, (_, i) => roP6TheaterString(strings, c.tabKey.replace('%d', String(i))))
      : []
  ));
  assert.deepEqual(labels, [
    [],
    ['암전', '커버', '진동', '집중선', '상하 집중선', '흑백'],
    ['이동', '확대/확대 해제', '포커스', '포커스 해제'],
    ['배경음', '효과음', '환경음', '음량 조정', '음성'],
    [],
    ['복장 설정', '인물 등장', '표정 변경', '인물 퇴장', '모두 퇴장'],
    ['대사', '독백(순차)', '독백(일제)', '대사창 닫기'],
  ]);
  assert.equal(ROP6_THEATER_EDITOR_CONTENTS[0], null);
  const areaB = new Set([1, 18, 19, 20, 21]);
  const areaC = new Set([16, 22, 23, 24, 25, 26]);
  for (let c = 1; c <= 26; c += 1) {
    const C = ROP6_THEATER_EDITOR_CONTENTS[c];
    assert.equal(roP6TheaterContentOf(C.cat, C.tab), c);
    assert.equal(C.area, areaB.has(c) ? 'B' : (areaC.has(c) ? 'C' : 'A'));
  }
});

test('thm schema: content descriptors follow __SetContentControl @0x21afc4 (native run)', () => {
  const SCC = {
    1: [['bg_0', 0, 40, 1, 'B0'], ['bg_1', 1, 42, 1, 'B1']],
    2: [['fade_0', 0, 30, 0, 'A0'], ['fade_1', 1, 31, 0, 'A1'], ['fade_2', 2, 2, 0, 'A2']],
    3: [['cover_0', 0, 32, 0, 'A0'], ['cover_1', 1, 33, 0, 'A1'], ['cover_2', 2, 2, 0, 'A2']],
    4: [['shake_0', -1, 34, 0, 'A0s'], ['shake_1', 0, 34, 0, 'A1']],
    5: [['focus_0', -1, 35, 0, 'A0s'], ['focus_1', 0, 35, 0, 'A1']],
    6: [['hfocus_0', -1, 36, 0, 'A0s'], ['hfocus_1', 0, 36, 0, 'A1']],
    7: [['gray_0', -1, 37, 0, 'A0s'], ['gray_1', 0, 37, 0, 'A1']],
    8: [['cmove_0', 0, 50, 0, 'A0'], ['cmove_1', 1, 55, 0, 'A1']],
    9: [['czoom_0', 0, 50, 0, 'A0'], ['czoom_1', 1, 53, 0, 'A1'], ['czoom_2', 2, 54, 0, 'A2']],
    10: [['cfocus_in_0', 0, 56, 0, 'A0'], ['cfocus_in_1', 1, 51, 0, 'A1'], ['cfocus_in_2', 2, 52, 0, 'A2']],
    11: [['cfocus_out_0', 0, 52, 0, 'A1']],
    12: [['bgm_1', 0, 10, 0, 'A1'], ['bgm_2', 1, 15, 0, 'A2']],
    13: [['se_0', -1, 11, 0, 'A0'], ['se_1', 0, 12, 0, 'A1'], ['se_2', 1, 15, 0, 'A2']],
    14: [['amb_snd_1', 0, 13, 0, 'A1'], ['amb_snd_2', 1, 15, 0, 'A2']],
    15: [['snd_vol_0', -1, 17, 0, 'A0'], ['snd_vol_1', 0, 16, 0, 'A1'], ['snd_vol_2', 1, 15, 0, 'A2']],
    16: [['char_ra_0', -1, 27, 1, 'C0'], ['char_ra_1', 0, 14, 0, 'C6']],
    17: [['delay_0', 0, 2, 0, 'A1']],
    18: [['char_costume_0', 0, 26, 1, 'B0'], ['char_costume_1', 1, 24, 1, 'B1'], ['char_costume_2', 2, 25, 1, 'B2']],
    19: [['char_appear_0', 0, 26, 1, 'B0'], ['char_appear_1', 1, 21, 1, 'B3'], ['char_appear_2', 2, 22, 1, 'B4'], ['char_appear_3', 3, 23, 1, 'B5']],
    20: [['char_motion_0', 0, 26, 1, 'B0'], ['char_motion_1', 1, 22, 1, 'B4'], ['char_motion_2', 2, 23, 1, 'B5']],
    21: [['char_leave_0', 0, 26, 1, 'B0']],
    22: [['char_leave_all_0', -1, 0, 0, 'C7']],
    23: [['dialog_0', 0, 20, 1, 'C0'], ['dialog_1', 1, 60, 1, 'C1']],
    24: [['mono_order_0', 0, 60, 1, 'C2'], ['mono_order_1', 1, 2, 1, 'C4'], ['mono_order_2', 2, 2, 1, 'C5']],
    25: [['mono_once_0', 0, 60, 1, 'C2'], ['mono_once_1', 1, 2, 1, 'C3'], ['mono_once_2', 2, 2, 1, 'C4'], ['mono_once_3', 3, 2, 1, 'C5']],
    26: [['wnd_close_0', -1, 0, 0, 'C7']],
  };
  const playSites = [];
  for (let c = 1; c <= 26; c += 1) {
    const C = ROP6_THEATER_EDITOR_CONTENTS[c];
    assert.deepEqual(
      C.params.map((p) => [p.key.slice(15), p.slot, p.list, p.kind, p.line]),
      SCC[c],
      `content ${c}`,
    );
    C.params.forEach((p, k) => { if (p.play) playSites.push([c, k]); });
  }
  assert.deepEqual(playSites, [[12, 0], [13, 1], [14, 0], [16, 1]]);
  assert.equal(ROP6_THEATER_EDITOR_CONTENTS[22].params[0].textKey, 'cmd_param_text_char_leave_all_0');
  assert.equal(ROP6_THEATER_EDITOR_CONTENTS[26].params[0].textKey, 'cmd_param_text_wnd_close_0');
  const strings = buildRoP6TheaterStrings(tables());
  assert.equal(roP6TheaterString(strings, ROP6_THEATER_PARAM_INVALID_KEY), '없음');
  assert.equal(roP6TheaterString(strings, 'no_such_key'), '');
  assert.deepEqual(
    ROP6_THEATER_EDITOR_CONTENTS[19].params.map((p) => roP6TheaterString(strings, p.key)),
    ['인물', '위치', '방향', '표정'],
  );
  assert.deepEqual(
    ROP6_THEATER_EDITOR_CONTENTS[15].params.map((p) => roP6TheaterString(strings, p.key)),
    ['분류', '진행 시간', '음량'],
  );
  assert.deepEqual([...roP6TheaterEditorTwins(12)], [
    ['m_pnlTypeA_Touch_Line1_LBtn', { k: 0, action: 'prev' }],
    ['m_pnlTypeA_Touch_Line1_RBtn', { k: 0, action: 'next' }],
    ['m_pnlTypeA_Touch_Line1_PlayBtn', { k: 0, action: 'preview' }],
    ['m_pnlTypeA_Touch_Line2_LBtn', { k: 1, action: 'prev' }],
    ['m_pnlTypeA_Touch_Line2_RBtn', { k: 1, action: 'next' }],
  ]);
  assert.deepEqual([...roP6TheaterEditorTwins(4)], [
    ['m_pnlTypeA_Touch_Line1_LBtn', { k: 1, action: 'prev' }],
    ['m_pnlTypeA_Touch_Line1_RBtn', { k: 1, action: 'next' }],
  ]);
  assert.deepEqual([...roP6TheaterEditorTwins(19)], [
    ['m_pnlTypeB_Touch_Line0_Btn', { k: 0, action: 'pick' }],
    ['m_pnlTypeB_Touch_Line3_Btn', { k: 1, action: 'pick' }],
    ['m_pnlTypeB_Touch_Line4_Btn', { k: 2, action: 'pick' }],
    ['m_pnlTypeB_Touch_Line5_Btn', { k: 3, action: 'pick' }],
  ]);
  assert.deepEqual([...roP6TheaterEditorTwins(23)], [
    ['m_pnlTypeC_Touch_Line0_Btn', { k: 0, action: 'pick' }],
    ['m_pnlTypeC_Touch_Line1_Btn', { k: 1, action: 'text' }],
  ]);
  assert.deepEqual([...roP6TheaterEditorTwins(16)], [
    ['m_pnlTypeC_Touch_Line0_Btn', { k: 0, action: 'pick' }],
    ['m_pnlTypeC_Touch_Line6_LBtn', { k: 1, action: 'prev' }],
    ['m_pnlTypeC_Touch_Line6_RBtn', { k: 1, action: 'next' }],
    ['m_pnlTypeC_Touch_Line6_PlayBtn', { k: 1, action: 'preview' }],
  ]);
  assert.equal(roP6TheaterEditorTwins(22).size, 0);
  assert.equal(roP6TheaterEditorTwins(26).size, 0);
  const allTwins = new Set();
  for (let c = 1; c <= 26; c += 1) {
    for (const k of roP6TheaterEditorTwins(c).keys()) allTwins.add(k);
  }
  assert.equal(allTwins.has('m_pnlTypeA_Touch_Line2_CBtn'), false);
  assert.equal(allTwins.has('m_pnlTypeA_Touch_Line1_OffBtn'), false);
  assert.equal(allTwins.has('m_pnlTypeA_Touch_Line0_PlayBtn'), false);
});

test('thm schema: edit routing follows __GetItemEditMode @0x23499c + SetInitData @0x229f18', () => {
  assert.deepEqual(ROP6_THEATER_EDIT_MODE, {
    3: 8, 6: 8, 7: 8, 8: 8, 13: 3, 14: 5, 15: 5, 16: 5, 17: 5, 20: 8, 21: 6, 23: 7, 24: 7, 25: 7, 27: 7,
    29: 3, 30: 3, 35: 3, 36: 3, 37: 3, 38: 3, 43: 3, 55: 7, 57: 2, 58: 4, 59: 4, 60: 4, 61: 4,
  });
  assert.deepEqual(roP6TheaterNormScript({ cmd_idx: 3, param: [7, null, 'hi'] }), { ci: 3, params: ['7', '', 'hi'] });
  const T = (ci, p = []) => {
    const t = roP6TheaterEditTarget(S(ci, p));
    return t.mode ? [t.mode, t.cat, t.tab, t.content] : [0];
  };
  const cases = [
    [[3], [8, 7, 0, 23]],
    [[6], [8, 7, 3, 26]],
    [[7], [8, 7, 1, 24]],
    [[8], [8, 7, 2, 25]],
    [[13], [3, 2, 2, 4]],
    [[14], [5, 4, 0, 12]],
    [[15], [5, 4, 3, 15]],
    [[16, ['x', '1']], [5, 4, 1, 13]],
    [[16, ['x', '0']], [5, 4, 2, 14]],
    [[16], [5, 4, 2, 14]],
    [[17], [5, 4, 3, 15]],
    [[20], [8, 4, 4, 16]],
    [[21], [6, 5, 0, 17]],
    [[23], [7, 6, 1, 19]],
    [[24], [7, 6, 3, 21]],
    [[25], [7, 6, 2, 20]],
    [[27], [7, 6, 4, 22]],
    [[29], [3, 2, 0, 2]],
    [[30], [3, 2, 0, 2]],
    [[35], [3, 2, 3, 5]],
    [[36], [3, 2, 4, 6]],
    [[37], [3, 2, 1, 3]],
    [[38], [3, 2, 1, 3]],
    [[43], [3, 2, 5, 7]],
    [[55], [7, 6, 0, 18]],
    [[57], [2, 1, 0, 1]],
    [[58], [4, 3, 2, 10]],
    [[59], [4, 3, 3, 11]],
    [[60], [4, 3, 1, 9]],
    [[61], [4, 3, 0, 8]],
  ];
  for (const [[ci, p], want] of cases) assert.deepEqual(T(ci, p), want, `ci ${ci}`);
  for (const ci of [1, 4, 5, 18, 19, 22, 26, 56]) assert.deepEqual(T(ci), [0], `ci ${ci} no edit`);
});

test('thm schema: wire p follows GetNetworkSendScpData @0x20f8a0; ingest follows DecodeParam @0x20f6b0', () => {
  const s27 = tables().sheets.SET_27;
  const row27 = (ci) => new DataView(s27.rows.buffer, s27.rows.byteOffset + ci * s27.stride, s27.stride);
  assert.deepEqual(Object.keys(ROP6_THEATER_WIRE_COUNT), Object.keys(ROP6_THEATER_EDIT_MODE));
  for (const [k, count] of Object.entries(ROP6_THEATER_WIRE_COUNT)) {
    assert.equal(count, row27(Number(k)).getUint16(8, true), `set 27 count ci ${k}`);
  }
  assert.equal(roP6TheaterEncodeParam('a,b\nc'), 'a{c}b{n}c');
  assert.equal(roP6TheaterWireP(3, ['3', '-1', 'Hi,\nthere']), '3,-1,Hi{c}{n}there');
  assert.equal(roP6TheaterWireP(3, ['-1', '-1', '']), '-1,-1,');
  assert.equal(roP6TheaterWireP(27, []), '');
  assert.equal(roP6TheaterWireP(6, ['x']), '');
  assert.equal(roP6TheaterWireP(23, ['5', '2', '1', '7', 'x']), '5,2,1,7');
  assert.equal(roP6TheaterWireP(16, ['37', '1', '1', '0', '1', '50']), '37,1,1,0,1,50');
  assert.equal(roP6TheaterWireP(99, ['1']), '');
  assert.equal(roP6TheaterWireP(0, []), '');
  assert.equal(roP6TheaterDecodeParam('Hi{c}{n}there'), 'Hi,{n}there');
  assert.equal(roP6TheaterDecodeParam('{c}{c}'), ',,');
  // Server round trip.
  const st = createRoP6TheaterState();
  const srv = createRoP6TheaterServer(st, {
    cash: 0,
    buildBundle: (state, s, meta) => buildRoP6TheaterBundle(state, s, meta),
  });
  srv.request('/theater/createscene', { st: 'sc' });
  const res = JSON.parse(srv.request('/theater/insertscript', {
    si: '0',
    ci: '3',
    p: roP6TheaterWireP(3, ['3', '-1', 'Hi,\nthere']),
  }));
  assert.deepEqual(res.script_json[0].param, ['3', '-1', 'Hi{c}{n}there']);
  assert.deepEqual(res.script_json[0].param.map(roP6TheaterDecodeParam), ['3', '-1', 'Hi,{n}there']);
});

test('thm schema: catalogs follow ThUiHelper_ScriptParamMgr @0x209f54 over the shipped xlsx', () => {
  assert.throws(() => buildRoP6TheaterParamLists(tables()), TypeError);
  const L = openLists();
  const sizes = [
    [1, 7], [2, 7], [3, 2], [10, 30], [11, 10], [12, 190], [13, 19], [14, 273], [15, 11], [16, 7], [17, 3],
    [20, 45], [21, 5], [22, 2], [23, 148], [24, 66], [25, 66], [26, 28], [27, 28], [30, 2], [31, 6], [32, 2],
    [33, 9], [34, 2], [35, 2], [36, 2], [37, 2], [40, 136], [41, 19], [42, 5], [50, 9], [51, 2], [52, 7],
    [53, 2], [54, 7], [55, 7], [56, 9],
  ];
  assert.equal(L.size, sizes.length);
  for (const [id, n] of sizes) assert.equal(roP6TheaterParamList(L, id).length, n, `list ${id} size`);
  assert.equal(roP6TheaterParamList(L, 99), null);
  const firsts = [
    [1, 1, '순간'],
    [10, 471, '01. Twilight'],
    [11, -1, '모든 효과음'],
    [12, 37, '걷기 일반'],
    [13, 3, '강풍(근처)'],
    [14, 6226, '정은창 기쁨'],
    [15, 100, '100%'],
    [17, 0, '배경음'],
    [30, 1, '암전 적용'],
    [33, 0, '위로'],
    [34, 1, '진동 적용'],
    [50, 2, '좌측 위 (확대시)'],
    [53, 130, '확대 적용'],
    [56, 2, '좌측 위'],
    [20, -1, '없음'],
    [26, -1, '없음'],
    [41, -1, '모든 배경'],
    [42, 0, '기본'],
  ];
  for (const [id, val, txt] of firsts) {
    const e = roP6TheaterParamList(L, id)[0];
    assert.deepEqual([e.value, e.text], [val, txt], `list ${id} first`);
  }
  assert.equal(roP6TheaterParamList(L, 20)[0].imgSet, -1);
  const bg0 = roP6TheaterParamList(L, 40)[0];
  assert.deepEqual(
    [bg0.value, bg0.text, bg0.sub, bg0.imgSet, bg0.imgIdx, bg0.extra1, bg0.lock],
    [407, '서울역 앞', 0, 1871, 0, 0, '[사용 조건]\n에피소드 1 클리어'],
  );
  const l31 = roP6TheaterParamList(L, 31);
  assert.deepEqual(l31.map((e) => e.rgb), [[0, 0, 0], [255, 255, 255], [255, 0, 0], [160, 0, 0], [0, 255, 0], [0, 0, 255]]);
  assert.deepEqual(l31.map((e) => e.value), [0, 1, 2, 3, 4, 5]);
  assert.equal(l31[0].text, '검은색');
  // WithSubType (shared temp vector: inspect each result before the next call).
  {
    const s = roP6TheaterWithSubType(L, 12, 0);
    assert.equal(s.length, 23);
    assert.equal(s[0].value, 37);
  }
  {
    const s = roP6TheaterWithSubType(L, 12, 1);
    assert.equal(s.length, 18);
    assert.deepEqual([s[0].value, s[0].text], [291, '골절']);
  }
  {
    const s = roP6TheaterWithSubType(L, 12, 2);
    assert.equal(s.length, 23);
    assert.deepEqual([s[0].value, s[0].text], [76, '상황 툭탁']);
  }
  {
    const s = roP6TheaterWithSubType(L, 12, -1);
    assert.equal(s.length, 190);
    assert.equal(s, L.get(12));
  }
  {
    const s = roP6TheaterWithSubType(L, 14, 3);
    assert.equal(s.length, 19);
    assert.deepEqual([s[0].value, s[0].text], [6267, '유상일 기쁨']);
  }
  assert.deepEqual(roP6TheaterWithSubType(L, 23, 5).map((e) => e.value), [0, 2, 4, 6, 8, 10]);
  {
    const s = roP6TheaterWithSubType(L, 24, 2);
    assert.deepEqual(s.map((e) => e.value), [0, 1, 2, 3]);
    assert.deepEqual(s.map((e) => e.text), ['넘긴 머리', '은테 안경', '내린 머리', '헝클어짐']);
  }
  assert.deepEqual(roP6TheaterWithSubType(L, 25, 2).map((e) => e.value), [0, 1, 2, 3]);
  assert.equal(roP6TheaterWithSubType(L, 40, 0).length, 3);
  assert.equal(roP6TheaterWithSubType(L, 99, -1), null);
  // Shared temp vector identity and reset across calls on a fresh lists instance.
  const L1 = openLists();
  const t = roP6TheaterWithSubType(L1, 12, 0);
  assert.equal(t.length, 23);
  assert.equal(roP6TheaterWithSubType(L1, 14, 3), t);
  assert.equal(t.length, 19);
  assert.equal(t[0].value, 6267);
  assert.equal(roP6TheaterWithSubType(L1, 27, -1), L1.get(27));
  assert.equal(t.length, 0);
  assert.equal(roP6TheaterWithSubType(L1, 12, 1), t);
  assert.equal(t.length, 18);
  assert.equal(roP6TheaterWithSubType(L1, 99, 5), null);
  assert.equal(t.length, 0);
  const L2 = openLists();
  assert.notEqual(roP6TheaterWithSubType(L2, 12, 0), t);
  // Gates.
  const gBgm1 = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: (k, i) => (k === 2 && i === 0 ? 0 : 1) }));
  assert.equal(gBgm1.get(10).length, 29);
  assert.deepEqual([gBgm1.get(10)[0].value, gBgm1.get(10)[0].text], [472, '02. Vagabond']);
  const gBgmNone = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: () => 0 }));
  assert.deepEqual(gBgmNone.get(10), []);
  const gChar1 = buildRoP6TheaterParamLists(tables(), gate({ switchChar: (c) => (c === 0 ? 0 : 1) }));
  assert.equal(gChar1.get(14).length, 254);
  assert.deepEqual([gChar1.get(14)[0].value, gChar1.get(14)[0].text], [6248, '권현석 기쁨']);
  assert.equal(gChar1.get(26).length, 28);
  const gCharNone = buildRoP6TheaterParamLists(tables(), gate({ switchChar: () => 0 }));
  assert.deepEqual(gCharNone.get(14), []);
  assert.equal(gCharNone.get(26).length, 28);
});

test('thm schema: picker items follow ParamSelecter __BuildItemList/__GetItemInitailState', () => {
  const L = openLists();
  // BG.
  const bgItems = roP6TheaterPickerItems(L, 40, -1, gate({ epiState: (e) => (e === 0 ? 3 : 1) }));
  assert.equal(bgItems.length, 136);
  assert.equal(bgItems.filter((x) => x.state === 0).length, 39);
  assert.equal(bgItems.filter((x) => x.state === 1).length, 97);
  assert.equal(bgItems.every((x) => x.thumb === true), true);
  const bg414 = bgItems.find((x) => x.entry.value === 414);
  assert.equal(bg414.entry.text, '유흥가');
  assert.equal(bg414.entry.extra1, 2);
  assert.deepEqual(roP6TheaterPickerSelect(bg414), { notice: '[사용 조건]\n에피소드 3 클리어' });
  // Costumes.
  const cosGate = gate({ cosBuyState: (c, part, v) => [2, 1, 0, 7][v] });
  const cosItems = roP6TheaterPickerItems(L, 24, 2, cosGate);
  assert.deepEqual(cosItems.map((x) => x.state), [0, 2, 1, 0]);
  assert.equal(roP6TheaterItemState(24, 2, cosItems[1].entry, cosGate), 2);
  assert.deepEqual(roP6TheaterPickerSelect(cosItems[0]), { close: true, entry: cosItems[0].entry });
  assert.deepEqual(roP6TheaterPickerSelect(cosItems[1]), { buy: true });
  assert.deepEqual(roP6TheaterPickerSelect(cosItems[2]), { notice: '[사용 조건]\n단편극장 3-2 구입' });
  assert.deepEqual(roP6TheaterPickerSelect(cosItems[3]), { close: true, entry: cosItems[3].entry });
  // Characters.
  const chGate = gate({ switchChar: (v) => (v === 0 ? 1 : 0) });
  const c26 = roP6TheaterPickerItems(L, 26, -1, chGate);
  assert.deepEqual(c26.slice(0, 3).map((x) => [x.entry.text, x.state]), [['없음', 0], ['정은창', 0], ['권현석', 1]]);
  const c20 = roP6TheaterPickerItems(L, 20, -1, chGate);
  assert.deepEqual(
    c20.filter((x) => x.state === 1).map((x) => x.entry.value),
    [1, 2, 3, 8, 9, 4, 17, 5, 12, 13, 14, 15, 16, 18, 19, 6, 7, 10, 11, 20, 21, 22, 23, 24, 30, 31],
  );
  assert.deepEqual(
    c20.filter((x) => x.state === 0).map((x) => x.entry.value),
    [-1, 0, 35, 37, 25, 26, 33, 34, 36, 43, 40, 38, 39, 41, 45, 55, 52, 47, 51],
  );
  // Text list.
  const t2 = roP6TheaterPickerItems(L, 2, -1, ROP6_THEATER_GATE_OPEN);
  assert.equal(t2.length, 7);
  assert.equal(t2.every((x) => x.thumb === false), true);
});

test('thm schema: default drafts follow the __SetContentControl tail + state lines', () => {
  const L = openLists();
  assert.equal(createRoP6TheaterDraft(0, { lists: L }), null);
  assert.equal(roP6TheaterDraftComplete(null), false);
  const completeDefaults = [
    [2, [29, ['0', '0', '0', '1']]],
    [3, [37, ['0', '1']]],
    [4, [13, ['1', '6']]],
    [5, [35, ['1', '1', '1']]],
    [6, [36, ['1']]],
    [7, [43, ['1']]],
    [8, [61, ['2', '1', '0']]],
    [9, [60, ['2', '130', '1']]],
    [10, [58, ['2', '0', '1']]],
    [11, [59, ['1']]],
    [12, [14, ['471', '-1', '1', '100']]],
    [13, [16, ['37', '1', '1', '0', '1', '100']]],
    [14, [16, ['3', '0', '0', '0', '1', '100']]],
    [15, [15, ['1', '100']]],
    [16, [20, ['6226', '100']]],
    [17, [21, ['1']]],
    [22, [27, []]],
    [26, [6, []]],
  ];
  for (const [c, want] of completeDefaults) {
    const d = D(L, c);
    assert.equal(roP6TheaterDraftComplete(d), true, `c${c} complete`);
    assert.deepEqual(E(L, d), want, `c${c} default encode`);
  }
  for (const c of [1, 18, 19, 20, 21, 23, 24, 25]) {
    const d = D(L, c);
    assert.equal(roP6TheaterDraftComplete(d), false, `c${c} incomplete`);
    for (const p of d.params) {
      if (p.kind === 1) {
        assert.equal(p.value, -1, `c${c} ${p.key} value`);
        assert.equal(p.entries, null, `c${c} ${p.key} entries`);
        assert.equal(p.invalid, false, `c${c} ${p.key} invalid`);
        assert.equal(p.text, '', `c${c} ${p.key} text`);
      }
    }
  }
  const d4 = D(L, 4);
  assert.deepEqual([d4.params[0].value, d4.params[0].idx, d4.params[0].text], [0, 1, '진동 해제']);
  // Gate variants.
  const gBgm1 = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: (k, i) => (k === 2 && i === 0 ? 0 : 1) }));
  assert.equal(E(gBgm1, D(gBgm1, 12))[1][0], '472');
  const gBgmNone = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: () => 0 }));
  const d12None = D(gBgmNone, 12);
  assert.equal(d12None.params[0].value, -1);
  assert.equal(d12None.params[0].entries, null);
  assert.equal(roP6TheaterDraftComplete(d12None), false);
  const gChar1 = buildRoP6TheaterParamLists(tables(), gate({ switchChar: (c) => (c === 0 ? 0 : 1) }));
  assert.deepEqual(E(gChar1, D(gChar1, 16)), [20, ['6248', '100']]);
});

test('thm schema: encode follows __SetScriptData @0x21a3f4 (native vectors)', () => {
  const L = openLists();
  assert.equal(roP6TheaterAtoi('  -42abc'), -42);
  assert.equal(roP6TheaterAtoi('999999999999'), 2147483647);
  assert.equal(roP6TheaterAtoi('-999999999999'), -2147483648);
  assert.equal(roP6TheaterAtoi(''), 0);
  const vectors = [
    [1, [407, 3], [57, ['407', '3']]],
    [2, [1, 2, 20], [29, ['255', '0', '0', '20']]],
    [2, [0, 5, 6], [30, ['0', '0', '255', '6']]],
    [2, [1, 0, 1], [29, ['0', '0', '0', '1']]],
    [3, [1, 4, 40], [37, ['4', '40']]],
    [3, [0, 8, 70], [38, ['8', '70']]],
    [4, [0, 1], [13, ['1', '6']]],
    [5, [0, 1], [35, ['1', '1', '1']]],
    [6, [0, 1], [36, ['1']]],
    [7, [1, 0], [43, ['0']]],
    [8, [6, 10], [61, ['6', '10', '0']]],
    [9, [2, 130, 20], [60, ['2', '130', '20']]],
    [10, [7, 1, 40], [58, ['7', '1', '40']]],
    [11, [70], [59, ['70']]],
    [12, [471, 100], [14, ['471', '-1', '1', '100']]],
    [12, [-1, 100], [14, ['-1', '-1', '1', '100']]],
    [13, [-1, 37, 50], [16, ['37', '1', '1', '0', '1', '50']]],
    [14, [3, 30], [16, ['3', '0', '0', '0', '1', '30']]],
    [15, [0, 6, 40], [15, ['6', '40']]],
    [15, [1, 10, 50], [17, ['1', '10', '50']]],
    [15, [2, 20, 60], [17, ['0', '20', '60']]],
    [16, [3, 6229], [20, ['6229', '100']]],
    [17, [40], [21, ['40']]],
    [18, [2, 1, 3], [55, ['2', '1', '3']]],
    [19, [5, 2, 1, [6, 1]], [23, ['5', '2', '1', '7']]],
    [19, [5, 2, 2, [4, 0]], [23, ['5', '2', '2', '4']]],
    [20, [5, 2, [8, 1]], [25, ['5', '2', '9']]],
    [20, [0, 1, [0, 0]], [25, ['0', '1', '0']]],
    [21, [7], [24, ['7']]],
    [22, [-1], [27, []]],
    [23, [3, 'Hi,\nthere'], [3, ['3', '-1', 'Hi,\nthere']]],
    [23, [-1, 'x'], [3, ['-1', '-1', 'x']]],
    [24, ['mono', 20, 10], [7, ['mono', '20', '10']]],
    [24, ['a,b', 6, 10], [7, ['a,b', '6', '10']]],
    [25, ['once', 6, 40, 100], [8, ['once', '6', '40', '100']]],
    [26, [-1], [6, []]],
  ];
  for (const [c, vals, want] of vectors) {
    const d = D(L, c);
    vals.forEach((v, k) => {
      const p = d.params[k];
      if (p.list === 60) p.text = v;
      else if (Array.isArray(v)) { [p.value, p.mouth] = v; } else p.value = v;
    });
    assert.deepEqual(E(L, d), want, `c${c} ${JSON.stringify(vals)}`);
  }
  // Setters and AfterChange direct checks.
  const d18 = D(L, 18);
  const c2 = roP6TheaterParamList(L, 26).find((e) => e.value === 2);
  roP6TheaterSetParamEntry(d18.params[0], c2);
  roP6TheaterAfterChange(d18, 0, L);
  assert.equal(d18.params[0].value, 2);
  assert.equal(d18.params[1].sub, 2);
  assert.equal(d18.params[2].sub, 2);
  assert.equal(d18.params[1].invalid, true);
  const d2 = D(L, 2);
  roP6TheaterChangeIndex(d2.params[1], -1);
  assert.equal(d2.params[1].invalid, true);
  assert.equal(encodeRoP6TheaterDraft(d2, L), null);
});

test('thm schema: decode follows SetInitData @0x229f18 and round-trips through encode', () => {
  const L = openLists();
  const roundTrips = [
    S(57, ['407', '3']), S(29, ['255', '0', '0', '20']), S(30, ['0', '0', '255', '6']),
    S(29, ['160', '0', '0', '40']), S(37, ['4', '40']), S(38, ['8', '70']),
    S(13, ['1', '6']), S(13, ['0', '6']), S(35, ['1', '1', '1']), S(36, ['0']), S(43, ['1']),
    S(61, ['6', '10', '0']), S(60, ['2', '130', '20']), S(58, ['7', '1', '40']), S(59, ['70']),
    S(14, ['471', '-1', '1', '100']), S(16, ['37', '1', '1', '0', '1', '50']), S(16, ['3', '0', '0', '0', '1', '30']),
    S(15, ['6', '40']), S(17, ['1', '10', '50']), S(17, ['0', '20', '60']),
    S(20, ['6229', '100']), S(21, ['40']), S(55, ['2', '1', '3']),
    S(23, ['5', '2', '1', '7']), S(25, ['5', '2', '9']), S(24, ['7']), S(27, []),
    S(3, ['7', '-1', 'Hi,{n}there']), S(7, ['mono', '20', '10']), S(8, ['once', '6', '40', '100']), S(6, []),
  ];
  for (const s of roundTrips) {
    const d = decodeRoP6TheaterScript(s, { lists: L });
    assert.equal(roP6TheaterDraftComplete(d), true, `ci ${s.ci} complete`);
    assert.deepEqual(E(L, d), [s.ci, s.params], `ci ${s.ci} round-trip`);
  }
  const d16 = decodeRoP6TheaterScript(S(16, ['37', '1', '1', '0', '1', '50']), { lists: L });
  assert.equal(d16.content, 13);
  assert.equal(d16.params[0].value, -1);
  const d17 = decodeRoP6TheaterScript(S(17, ['0', '20', '60']), { lists: L });
  assert.equal(d17.params[0].value, 2);
  const d23 = decodeRoP6TheaterScript(S(23, ['5', '2', '1', '7']), { lists: L });
  assert.deepEqual([d23.params[3].sub, d23.params[3].value, d23.params[3].mouth], [5, 6, 1]);
  const d20 = decodeRoP6TheaterScript(S(20, ['6229', '100']), { lists: L });
  assert.deepEqual([d20.mode, d20.cat, d20.tab, d20.params[0].value], [8, 4, 4, -1]);
  const d35 = decodeRoP6TheaterScript(S(35, ['0', '5', '7']), { lists: L });
  assert.deepEqual(E(L, d35), [35, ['0', '1', '1']]);
  const d29Bad = decodeRoP6TheaterScript(S(29, ['1', '2', '3', '40']), { lists: L });
  assert.equal(d29Bad.params[1].value, -1);
  assert.equal(d29Bad.params[1].invalid, true);
  assert.equal(roP6TheaterDraftComplete(d29Bad), false);
  assert.equal(decodeRoP6TheaterScript(S(22, ['5']), { lists: L }), null);
  assert.equal(decodeRoP6TheaterScript(S(56, ['1']), { lists: L }), null);
  // Edit-path state line look-back.
  const scripts = [S(13, ['1', '6']), S(13, ['0', '6'])];
  assert.equal(decodeRoP6TheaterScript(scripts[1], { lists: L, scripts, at: 1 }).params[0].value, 1);
  assert.equal(decodeRoP6TheaterScript(scripts[0], { lists: L, scripts, at: 0 }).params[0].value, 0);
});

test('thm schema: keepLast/state prefill follows __ChangeCurTab @0x2298b8 + GetScriptPrevValue @0x2317dc', () => {
  const L = openLists();
  const sc = [
    S(16, ['291', '1', '1', '0', '1', '100']),
    S(16, ['20', '0', '0', '0', '1', '100']),
    S(3, ['7', '-1', 'a']),
    S(14, ['480', '-1', '1', '70']),
  ];
  assert.deepEqual(roP6TheaterPrevScript(sc, 16, { kind: 1 }), sc[0]);
  assert.deepEqual(roP6TheaterPrevScript(sc, 16, { kind: 0 }), sc[1]);
  assert.deepEqual(roP6TheaterPrevScript(sc, 14), sc[3]);
  assert.equal(roP6TheaterPrevScript(sc, 14, { at: 3 }), null);
  assert.deepEqual(roP6TheaterPrevScript(sc, 14, { at: 3, inclusive: true }), sc[3]);
  assert.equal(roP6TheaterPrevScript(sc, 3, { at: 1, inclusive: true }), null);
  assert.deepEqual(roP6TheaterPrevScript(sc, 16, { at: 1, inclusive: true, kind: 0 }), sc[1]);
  assert.equal(roP6TheaterPrevScript(sc, 16, { at: 1, kind: 0 }), null);
  assert.equal(roP6TheaterPrevScript(sc, 16, { at: 9 }), null);
  // New-command drafts with scripts: sc.
  assert.deepEqual(E(L, D(L, 12, { scripts: sc })), [14, ['480', '-1', '1', '100']]);
  assert.deepEqual(E(L, D(L, 13, { scripts: sc })), [16, ['291', '1', '1', '0', '1', '100']]);
  assert.deepEqual(E(L, D(L, 14, { scripts: sc })), [16, ['20', '0', '0', '0', '1', '100']]);
  assert.equal(D(L, 23, { scripts: sc }).params[0].value, 7);
  const d16 = D(L, 16, { scripts: [...sc, S(20, ['6267', '100'])] });
  assert.equal(d16.params[1].value, 6226);
  assert.equal(d16.params[0].value, -1);
  assert.equal(D(L, 12, { scripts: sc, keepLast: false }).params[0].value, 471);
  // Characters.
  const d19 = D(L, 19, { scripts: [S(23, ['5', '2', '1', '7'])] });
  assert.deepEqual(d19.params.map((p) => p.value), [5, 2, 1, 6]);
  assert.equal(d19.params[3].mouth, 1);
  assert.equal(d19.params[3].sub, 5);
  assert.equal(roP6TheaterDraftComplete(d19), true);
  const d20 = D(L, 20, { scripts: [S(25, ['5', '2', '9'])] });
  assert.equal(d20.params[0].value, 5);
  assert.equal(d20.params[1].value, 2);
  assert.deepEqual([d20.params[2].value, d20.params[2].sub, d20.params[2].invalid], [-1, 5, true]);
  assert.equal(roP6TheaterDraftComplete(d20), false);
  const d18 = D(L, 18, { scripts: [S(55, ['2', '1', '3'])] });
  assert.equal(d18.params[0].value, 2);
  assert.deepEqual([d18.params[1].value, d18.params[1].sub], [-1, 2]);
  assert.deepEqual([d18.params[2].value, d18.params[2].sub], [-1, 2]);
  // State lines.
  const d4a = D(L, 4, { scripts: [S(13, ['1', '6'])] });
  assert.deepEqual([d4a.params[0].value, d4a.params[0].text], [1, '진동 적용']);
  const d4b = D(L, 4, { scripts: [S(3, ['1', '-1', 'x'])] });
  assert.equal(d4b.params[0].value, 0);
  // Direct roP6TheaterSetParam check.
  roP6TheaterSetParam(d4b.params[1], '0', L);
  assert.equal(d4b.params[1].value, 0);
});

test('thm schema: controls follow ListR/LBtn, AfterProc, SubListBtn, CB_ParamSelecterClose, __IsSetValueComplete', () => {
  const L = openLists();
  const strings = buildRoP6TheaterStrings(tables());
  // Arrows.
  const d2 = D(L, 2);
  assert.equal(roP6TheaterStepParam(d2, 0, +1, L), true);
  assert.deepEqual([d2.params[0].idx, d2.params[0].value, d2.params[0].text], [1, 0, '암전 해제']);
  assert.equal(roP6TheaterStepParam(d2, 0, +1, L), true);
  assert.equal(d2.params[0].idx, 0);
  assert.equal(roP6TheaterStepParam(d2, 0, -1, L), true);
  assert.equal(d2.params[0].idx, 1);
  const gBgmNone = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: () => 0 }));
  assert.equal(roP6TheaterStepParam(D(gBgmNone, 12), 0, +1, gBgmNone), false);
  // AfterProc (content 13).
  const d13 = D(L, 13);
  assert.equal(roP6TheaterStepParam(d13, 0, +1, L), true);
  assert.equal(d13.params[0].value, 0);
  assert.deepEqual([d13.params[1].sub, d13.params[1].value, d13.params[1].entries.length], [0, 37, 23]);
  assert.equal(roP6TheaterStepParam(d13, 0, +1, L), true);
  assert.equal(d13.params[0].value, 1);
  assert.deepEqual([d13.params[1].sub, d13.params[1].value, d13.params[1].entries.length], [1, 291, 18]);
  // Picker (content 16) + Shared temp vector (dead voice arrows, run A §1.8.4).
  const L1 = openLists();
  const d16 = D(L1, 16);
  assert.deepEqual(roP6TheaterParamOpen(d16, 0), {
    kind: 'picker', k: 0, list: 27, sub: -1, value: -1, mouth: 0,
    costumeInfo: false, categoryList: 0, mouthToggle: false,
  });
  assert.equal(roP6TheaterParamOpen(d16, 1), null);
  const c3 = roP6TheaterParamList(L1, 27).find((e) => e.value === 3);
  assert.equal(roP6TheaterPickerClose(d16, 0, c3, 0, L1), true);
  assert.equal(d16.params[0].value, 3);
  assert.deepEqual(
    [d16.params[1].sub, d16.params[1].value, d16.params[1].idx, d16.params[1].entries.length],
    [3, 6267, 0, 19],
  );
  assert.deepEqual(E(L1, d16), [20, ['6267', '100']]);
  assert.equal(roP6TheaterPickerClose(d16, 0, null, 0, L1), false);
  // Reopen the character picker: WithSubType(27, -1) empties the shared temp vector under pd1.
  assert.equal(roP6TheaterPickerItems(L1, 27, -1, ROP6_THEATER_GATE_OPEN).length, 28);
  assert.equal(d16.params[1].entries.length, 0);
  assert.equal(roP6TheaterPickerClose(d16, 0, null, 0, L1), false);
  assert.equal(roP6TheaterStepParam(d16, 1, +1, L1), false);
  assert.equal(roP6TheaterStepParam(d16, 1, -1, L1), false);
  assert.deepEqual([d16.params[1].value, d16.params[1].idx], [6267, 0]);
  assert.equal(roP6TheaterDraftComplete(d16), true);
  assert.deepEqual(E(L1, d16), [20, ['6267', '100']]);
  // Pick c3 again: refills the temp vector and voice arrows step again.
  assert.equal(roP6TheaterPickerClose(d16, 0, c3, 0, L1), true);
  assert.equal(d16.params[1].entries.length, 19);
  assert.equal(roP6TheaterStepParam(d16, 1, +1, L1), true);
  assert.deepEqual([d16.params[1].value, d16.params[1].idx], [6268, 1]);
  assert.deepEqual(E(L1, d16), [20, ['6268', '100']]);
  // Characters (content 19).
  const d19 = D(L, 19);
  const ref = roP6TheaterParamOpen(d19, 3);
  assert.deepEqual(ref, { kind: 'refusal', k: 3, key: 'cmd_param_need_base_value_char' });
  assert.equal(roP6TheaterString(strings, ref.key), '인물 항목을 먼저 설정하여 주세요.');
  const ch5 = roP6TheaterParamList(L, 26).find((e) => e.value === 5);
  roP6TheaterPickerClose(d19, 0, ch5, 0, L);
  const openFace = roP6TheaterParamOpen(d19, 3);
  assert.deepEqual(
    [openFace.list, openFace.sub, openFace.mouthToggle],
    [23, 5, true],
  );
  const pos2 = roP6TheaterParamList(L, 21).find((e) => e.value === 2);
  const dir1 = roP6TheaterParamList(L, 22).find((e) => e.value === 1);
  const face6 = roP6TheaterWithSubType(L, 23, 5).find((e) => e.value === 6);
  roP6TheaterPickerClose(d19, 1, pos2, 0, L);
  roP6TheaterPickerClose(d19, 2, dir1, 0, L);
  roP6TheaterPickerClose(d19, 3, face6, 1, L);
  assert.equal(roP6TheaterDraftComplete(d19), true);
  assert.deepEqual(E(L, d19), [23, ['5', '2', '1', '7']]);
  const ch0 = roP6TheaterParamList(L, 26).find((e) => e.value === 0);
  roP6TheaterPickerClose(d19, 0, ch0, 0, L);
  assert.deepEqual([d19.params[3].value, d19.params[3].mouth, d19.params[3].sub], [-1, 0, 0]);
  // Costume (content 18).
  const d18 = D(L, 18);
  const ch2 = roP6TheaterParamList(L, 26).find((e) => e.value === 2);
  roP6TheaterPickerClose(d18, 0, ch2, 0, L);
  assert.deepEqual([d18.params[1].sub, d18.params[1].value, d18.params[2].sub, d18.params[2].value], [2, -1, 2, -1]);
  assert.equal(roP6TheaterParamOpen(d18, 1).costumeInfo, true);
  const head1 = roP6TheaterWithSubType(L, 24, 2).find((e) => e.value === 1);
  const body3 = roP6TheaterWithSubType(L, 25, 2).find((e) => e.value === 3);
  roP6TheaterPickerClose(d18, 1, head1, 0, L);
  roP6TheaterPickerClose(d18, 2, body3, 0, L);
  assert.deepEqual(E(L, d18), [55, ['2', '1', '3']]);
  // Opening other params & completeness.
  assert.equal(roP6TheaterParamOpen(D(L, 1), 0).categoryList, 41);
  const d23 = D(L, 23);
  assert.deepEqual(roP6TheaterParamOpen(d23, 1), { kind: 'text', k: 1, text: '', maxLen: 64, mode: 256 });
  assert.equal(roP6TheaterDraftComplete(d23), false);
  roP6TheaterSetParam(d23.params[1], 'x', L);
  assert.equal(roP6TheaterDraftComplete(d23), true);
  assert.equal(roP6TheaterDraftComplete(D(L, 16)), true);
  assert.equal(roP6TheaterDraftComplete(D(L, 22)), true);
  assert.equal(roP6TheaterDraftComplete(D(L, 26)), true);
  const d24 = D(L, 24);
  roP6TheaterSetParam(d24.params[0], 'mono', L);
  assert.equal(roP6TheaterDraftComplete(d24), false);
  // Hold.
  assert.equal(ROP6_THEATER_PARAM_HOLD_TICKS, 6);
  const h = createRoP6TheaterParamHold();
  h.inside(1, 1);
  for (let i = 1; i <= 6; i += 1) assert.equal(h.tick(), null);
  assert.deepEqual(h.tick(), { k: 1, dir: 1 });
  for (let i = 8; i <= 13; i += 1) assert.equal(h.tick(), null);
  assert.deepEqual(h.tick(), { k: 1, dir: 1 });
  assert.equal(h.upInside(), false);
  h.inside(0, -1);
  assert.equal(h.upInside(), true);
  h.inside(0, 1);
  for (let i = 0; i < 5; i += 1) assert.equal(h.tick(), null);
  h.inside(0, 1);
  h.inside(2, 1); // ignored while k=0 is held
  assert.equal(h.state.k, 0);
  for (let i = 0; i < 6; i += 1) assert.equal(h.tick(), null);
  assert.deepEqual(h.tick(), { k: 0, dir: 1 });
  h.outside();
  assert.equal(h.state.counter, 0);
  h.upOutside();
  assert.equal(h.upInside(), true);
  // Preview.
  assert.deepEqual(ROP6_THEATER_PREVIEW, {
    10: { kind: 0, ch: 0 },
    12: { kind: 1, ch: 1 },
    13: { kind: 1, ch: 0 },
    14: { kind: 2, ch: 0 },
  });
  assert.equal(ROP6_THEATER_PREVIEW[11], undefined);
});

test('thm schema: text rule follows CheckString @0x221868', () => {
  const rule = buildRoP6TheaterTextRule(tables(), buildRoP6TheaterStrings(tables()));
  assert.equal(rule.max, 64);
  assert.equal(rule.replacement, '**');
  assert.equal(rule.words.length, 5920);
  assert.equal(rule.words[0], '18년');
  assert.equal(roP6TheaterCheckText('18년아', rule), '**아');
  assert.equal(roP6TheaterCheckText('x18놈y18놈', rule), 'x**y**');
  assert.equal(roP6TheaterCheckText('안녕하세요', rule), '안녕하세요');
  assert.equal(roP6TheaterCheckText('hello, world', rule), 'hello, world');
  assert.equal(roP6TheaterCheckText('가'.repeat(70), rule), '가'.repeat(64));
  const emoji = roP6TheaterCheckText('a😀'.repeat(40), rule);
  assert.equal(Array.from(emoji).length, 64);
});

// ---- P6-C37 (P6-B016): category/tab selection, defaults, Confirm payload, overlay

const C54 = {
  BG: [640, 729.5],
  ScreenEff: [111.5, 729.5],
  Camera: [328, 729.5],
  Sound: [537, 729.5],
  Delay: [745, 729.5],
  Char: [953, 729.5],
  Talk: [1170.5, 729.5],
};

function editorScene(seed) {
  const out = freshTheaterWithServer((s) => {
    scene(s, 'ed');
    for (const [ci, p] of seed) s.request('/theater/insertscript', { si: '0', ci: String(ci), p });
  });
  tabTo(out.tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(out.tm.tap(1125, 166).intent, 'theater-open-scene');
  assert.equal(out.tm.state.screen, 54);
  return out;
}

const cat54 = (tm, n) => tm.tap(...C54[n]);
const srv = (server) => server.state.scenes[0].scripts.map((r) => [r.ci, r.params]);
/** Run n guest ticks on any screen; returns the concatenated tick events. */
function run(tm, n) { const ev = []; for (let i = 0; i < n; i += 1) { const t = tm.tick(); if (t.events) ev.push(...t.events); } return ev; }
const open54 = (tm, n) => { const r = cat54(tm, n); tm.tick(); return r; }; // open + the 1-pump appear
const pc = (tm, name) => { const r = tm.touchRect(name); assert.ok(r, `${name} live on ${tm.state.screen}`); const c = center(r); return [c.x, c.y]; };
const tab55 = (tm, i) => { const C = roP6TheaterCategory(tm.state.editor.cat); return pc(tm, `m_pnlTabBtnBase${C.tabs}_Touch#${i}`); };

test('thm editor: bar twins follow __ChangeItemEditMode @0x231a3c', () => {
  const cats = [1, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(cats.map((c) => roP6TheaterBarTwinLive(c, 0)), [false, true, true, true, true, true, true]);
  assert.deepEqual(cats.map((c) => roP6TheaterBarTwinLive(c, 1)), [true, false, false, false, false, false, false]);
  assert.deepEqual(cats.map((c) => roP6TheaterBarTwinLive(c, 2)), [false, false, false, false, false, false, false]);
  for (let m = 3; m <= 8; m += 1) {
    assert.deepEqual(
      cats.map((c) => roP6TheaterBarTwinLive(c, m)),
      cats.map((c) => c !== 1 && c !== m - 1),
      `mode ${m}`,
    );
  }
  const { tm, server } = editorScene([]);
  assert.equal(tm.state.itemEditMode, 1);
  for (const n of ['ScreenEff', 'Camera', 'Char', 'Talk']) {
    assert.equal(cat54(tm, n).intent, 'theater-miss', `mode 1 ${n}`);
  }
  // Sound and Delay centres lie inside BG's rect 514..766 while their own twins are hidden.
  for (const n of ['Sound', 'Delay']) {
    const r = cat54(tm, n);
    assert.equal(r.intent, 'theater-script-new');
    assert.equal(r.content, 1);
    assert.equal(tm.tap(640, 141).intent, 'theater-back');
    run(tm, 3);
  }
  const bg = cat54(tm, 'BG');
  assert.equal(bg.intent, 'theater-script-new');
  assert.equal(tm.state.screen, 55);
  assert.equal(tm.state.itemEditMode, 2);
  assert.deepEqual(
    [tm.state.editor.cat, tm.state.editor.tab, tm.state.editor.content, tm.state.editor.complete],
    [1, 0, 1, false],
  );
  assert.equal(tm.touchRect('m_pnlTouch_ConfirmBtn'), null);
  assert.equal(tm.tap(640, 141).intent, 'theater-back');
  run(tm, 3);
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.itemEditMode, 1);
  assert.equal(tm.state.editor, null);

  cat54(tm, 'BG');
  tm.tick();
  assert.deepEqual(tm.setDraft(57, ['407', '0']), { content: 1, complete: true });
  assert.deepEqual(tm.touchRect('m_pnlTouch_ConfirmBtn'), { x: 1130, y: 470, w: 150, h: 112 });
  const cf = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.deepEqual(
    { intent: cf.intent, ci: cf.ci, p: cf.p },
    { intent: 'theater-script-confirm', ci: 57, p: '407,0' },
  );
  run(tm, 3);
  assert.equal(tm.state.itemEditMode, 0);
  assert.deepEqual(srv(server), [[57, ['407', '0']]]);

  for (const [n, content] of [['ScreenEff', 2], ['Camera', 8], ['Sound', 12], ['Delay', 17], ['Char', 18], ['Talk', 23]]) {
    const r = cat54(tm, n);
    assert.equal(r.intent, 'theater-script-new');
    assert.equal(r.content, content, `mode 0 ${n}`);
    assert.equal(tm.tap(640, 141).intent, 'theater-back');
    run(tm, 3);
  }
  // BG's centre (640,729.5) opens content 12: BG is hidden and Sound's rect 433..641 is on top.
  const over = cat54(tm, 'BG');
  assert.equal(over.intent, 'theater-script-new');
  assert.equal(over.content, 12);
  assert.equal(tm.tap(640, 141).intent, 'theater-back');
  run(tm, 3);
});

test('thm editor: category defaults and Confirm follow __SetScriptData @0x21a3f4', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  const completeRows = [
    ['ScreenEff', 29, ['0', '0', '0', '1']],
    ['Camera', 61, ['2', '1', '0']],
    ['Sound', 14, ['471', '-1', '1', '100']],
    ['Delay', 21, ['1']],
  ];
  for (const [n, ci, params] of completeRows) {
    assert.equal(open54(tm, n).intent, 'theater-script-new');
    assert.deepEqual(tm.state.draft, { ci, params });
    assert.equal(tm.state.editor.complete, true);
    assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
    run(tm, 3);
    assert.deepEqual(srv(server).at(-1), [ci, params]);
  }
  for (const [n, ci, params] of [['Char', 55, ['-1', '-1', '-1']], ['Talk', 3, ['-1', '-1', '']]]) {
    assert.equal(open54(tm, n).intent, 'theater-script-new');
    assert.deepEqual(tm.state.draft, { ci, params });
    assert.equal(tm.state.editor.complete, false);
    assert.equal(tm.touchRect('m_pnlTouch_ConfirmBtn'), null);
    assert.equal(tm.tap(640, 141).intent, 'theater-back');
    run(tm, 3);
  }
  assert.equal(srv(server).length, 5);
});

test('thm editor: tab clones follow __InitTabBtn @0x227e78 + OnKeyPress_TabBtnArea @0x229b0c', () => {
  const { tm } = editorScene([[57, '407,0']]);
  const { info, blobs } = loadStaged();
  const link54 = rop6LinkedUiSounds(parseRoP6Form(blobs[54]), blobs[54], info);
  const link55 = rop6LinkedUiSounds(parseRoP6Form(blobs[55]), blobs[55], info);
  const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'app.js'), 'utf8');
  const tapStart = appSrc.indexOf('    const rop6TmTap = ');
  const tapEnd = appSrc.indexOf('\n    const rop6TmPaint', tapStart);
  assert.ok(tapStart > 0 && tapEnd > tapStart);
  const played = [];
  const hostTap = Function('scope', `with (scope) { ${appSrc.slice(tapStart, tapEnd)}\nreturn rop6TmTap; }`)({
    rop6HubScreen: { kind: 'theater', screen: tm },
    rop6UiSound: (name) => { if (name) played.push(name); },
    rop6UiSoundLinked: (formIndex, elName) => {
      const m = formIndex === 53 ? link54 : formIndex === 54 ? link55 : null;
      const snd = m ? m.get(elName) : null;
      if (snd) played.push(snd);
    },
    rop6TmPersist: () => {},
    canvas: { dataset: {} },
    rop6HubBack: () => {},
    rop6TheaterSoundAction: () => null,
    play: null,
    rop6ThmAfterTap: () => {},
  });
  cat54(tm, 'Camera');
  assert.deepEqual(tm.touchRect('m_pnlTabBtnBase4_Touch'), { x: -2, y: 287, w: 322, h: 89 });
  assert.deepEqual(tm.touchRect('m_pnlTabBtnBase4_Touch#1'), { x: 320, y: 287, w: 322, h: 89 });
  assert.deepEqual(tm.touchRect('m_pnlTabBtnBase4_Touch#3'), { x: 964, y: 287, w: 322, h: 89 });
  assert.equal(tm.touchRect('m_pnlTabBtnBase5_Touch'), null);
  assert.equal(hostTap(481, 331).intent, 'theater-tab55-wait');
  assert.deepEqual(played, []);
  assert.equal(tm.state.editor.content, 8);
  tm.tick();
  assert.deepEqual(
    hostTap(481, 331),
    { hit: 'm_pnlTabBtnBase4_Touch', intent: 'theater-tab55', tab: 1, content: 9, sound: 'theater_param_edit_tab_click' },
  );
  assert.deepEqual(played, ['theater_param_edit_tab_click']);
  assert.deepEqual(tm.state.draft, { ci: 60, params: ['2', '130', '1'] });
  assert.equal(hostTap(803, 331).content, 10);
  assert.deepEqual(tm.state.draft, { ci: 58, params: ['2', '0', '1'] });
  assert.equal(hostTap(1125, 331).content, 11);
  assert.deepEqual(tm.state.draft, { ci: 59, params: ['1'] });
  assert.equal(hostTap(159, 331).content, 8);
  assert.deepEqual(tm.state.draft, { ci: 61, params: ['2', '1', '0'] });
  assert.deepEqual(played, Array(4).fill('theater_param_edit_tab_click'));
  assert.equal(hostTap(159, 331).intent, 'theater-tab55-same');
  assert.equal(played.length, 4);
  tm.tap(640, 141);
  run(tm, 3);
  cat54(tm, 'Delay');
  tm.tick();
  assert.equal(hostTap(640, 331).intent, 'theater-back');
  assert.equal(played.length, 4);
  run(tm, 3);
  assert.equal(tm.state.screen, 54);
  cat54(tm, 'ScreenEff');
  assert.deepEqual(tm.touchRect('m_pnlTabBtnBase6_Touch#5'), { x: 1068, y: 287, w: 214, h: 89 });

  const audStart = appSrc.indexOf('    const rop6TmAudio = ');
  const audEnd = appSrc.indexOf('\n    const rop6TmEnter', audStart);
  assert.ok(audStart > 0 && audEnd > audStart);
  const audioOps = [];
  const hostTapAudio = Function(
    'scope',
    `with (scope) { ${appSrc.slice(audStart, audEnd)}\n${appSrc.slice(tapStart, tapEnd)}\nreturn rop6TmTap; }`,
  )({
    rop6HubScreen: { kind: 'theater', screen: tm },
    rop6UiSound: () => {},
    rop6UiSoundLinked: () => {},
    rop6TmPersist: () => {},
    canvas: { dataset: {} },
    rop6HubBack: () => {},
    rop6TheaterSoundAction: () => null,
    play: {
      audio: {
        stopChannel: (bus, slot) => audioOps.push({ op: 'stop', bus, slot }),
        chPlaySound: (bus, slot, id, loop) => audioOps.push({ op: 'play', bus, slot, id, loop }),
      },
    },
    rop6ThmAfterTap: () => {},
  });
  tm.back();
  open54(tm, 'Sound');
  const play1 = pc(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  hostTapAudio(...play1);
  assert.deepEqual(audioOps, [{ op: 'play', bus: 0, slot: 0, id: 471, loop: 1 }]);
  hostTapAudio(...play1);
  assert.deepEqual(audioOps, [
    { op: 'play', bus: 0, slot: 0, id: 471, loop: 1 },
    { op: 'stop', bus: 0, slot: 0 },
    { op: 'play', bus: 0, slot: 0, id: 482, loop: -1 },
  ]);
});

test('thm editor: keepLast and the look-back row follow __ChangeCurTab @0x2298b8 / [0x318]', () => {
  {
    const { tm } = editorScene([[57, '407,0'], [14, '480,-1,1,70']]);
    cat54(tm, 'Sound');
    assert.deepEqual(tm.state.draft, { ci: 14, params: ['480', '-1', '1', '100'] });
  }
  {
    const { tm, server } = editorScene([[57, '407,0'], [13, '1,6'], [13, '0,6']]);
    assert.equal(tm.tap(1105, 389).intent, 'theater-script-edit');
    assert.equal(tm.state.itemEditMode, 3);
    assert.deepEqual(
      [tm.state.editor.cat, tm.state.editor.tab, tm.state.editor.content, tm.state.editor.at],
      [2, 2, 4, 2],
    );
    assert.equal(tm.state.editor.draft.params[0].value, 1);
    assert.equal(tm.state.editor.draft.params[0].text, '진동 적용');
    assert.deepEqual(tm.state.draft, { ci: 13, params: ['0', '6'] });
    assert.equal(tm.state.selScript, 2);
    tm.tick();
    assert.equal(tm.tap(747, 331).content, 5);
    assert.equal(tm.tap(533, 331).content, 4);
    assert.equal(tm.state.editor.draft.params[0].value, 1);
    assert.equal(cat54(tm, 'Camera').content, 8);
    assert.equal(tm.state.editor.at, null);
    assert.equal(tm.state.selScript, 2);
    assert.equal(tm.state.itemEditMode, 4);
    assert.equal(cat54(tm, 'ScreenEff').content, 2);
    assert.equal(tm.tap(533, 331).content, 4);
    assert.equal(tm.state.editor.draft.params[0].value, 0);
    assert.equal(tm.state.editor.draft.params[0].text, '진동 해제');
    assert.deepEqual(tm.state.draft, { ci: 13, params: ['1', '6'] });
    assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
    run(tm, 3);
    assert.deepEqual(srv(server)[2], [13, ['1', '6']]);
    assert.equal(tm.state.selScript, -1);
    assert.equal(tm.state.itemEditMode, 0);
    assert.equal(srv(server).length, 3);
  }
});

test('thm editor: row Edit routes through __GetItemEditMode @0x23499c', () => {
  {
    const { tm, server } = editorScene([[57, '407,0'], [20, '6229,100']]);
    assert.equal(tm.tap(1105, 301).intent, 'theater-script-edit');
    tm.tick();
    assert.equal(tm.state.itemEditMode, 8);
    assert.deepEqual([tm.state.editor.cat, tm.state.editor.tab, tm.state.editor.content], [4, 4, 16]);
    assert.deepEqual(tm.state.draft, { ci: 20, params: ['6229', '100'] });
    const r = cat54(tm, 'Talk');
    assert.equal(r.intent, 'theater-miss');
    assert.equal(r.form, 54);
    assert.equal(cat54(tm, 'Sound').content, 12);
    assert.equal(tm.state.selScript, 1);
    assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
    run(tm, 3);
    assert.deepEqual(srv(server)[1], [14, ['471', '-1', '1', '100']]);
    assert.equal(tm.state.itemEditMode, 0);
  }
  {
    const { tm } = editorScene([[57, '407,0'], [22, '1']]);
    assert.equal(tm.tap(1105, 301).intent, 'theater-script-noedit');
    assert.equal(tm.state.screen, 54);
    assert.equal(tm.state.itemEditMode, 0);
    assert.equal(cat54(tm, 'Sound').intent, 'theater-script-new');
    assert.equal(tm.state.selScript, -1);
  }
});

test('thm editor: the editor overlays 54 (SceneEditer::HitTestImpl @0x230af4)', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  assert.deepEqual(tm.touchRect('m_pnlTouch_CancelArea'), { x: 0, y: 0, w: 1280, h: 283 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_HelpBtn'), { x: 1185, y: 393, w: 95, h: 73 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_ConfirmBtn'), { x: 1130, y: 470, w: 150, h: 112 });
  assert.deepEqual(tm.touchRect('m_pnlTypeA_Touch_Line1_LBtn'), { x: 224, y: 493, w: 374, h: 74 });
  assert.deepEqual(tm.touchRect('m_pnlTypeA_Touch_Line1_PlayBtn'), { x: 980, y: 483, w: 150, h: 93 });
  assert.deepEqual(tm.touchRect('m_pnlTypeA_Touch_Line2_LBtn'), { x: 224, y: 581, w: 374, h: 74 });
  assert.equal(tm.touchRect('m_pnlTypeA_Touch_Line0_LBtn'), null);

  assert.deepEqual(tm.tap(1100, 640), { hit: null, intent: 'theater-miss' });
  assert.equal(tm.tap(745, 692).intent, 'theater-miss');
  assert.equal(tm.state.editor.content, 12);
  const d = tm.tap(745, 729.5);
  assert.equal(d.intent, 'theater-script-new');
  assert.equal(d.form, 54);
  assert.equal(d.content, 17);
  assert.equal(tm.state.screen, 55);
  const g = tm.tap(640, 284);
  assert.equal(g.intent, 'theater-miss');
  assert.equal(g.form, 54);
  const p = tapName(tm, 'm_pnlTypeA_Touch_Line1_LBtn');
  assert.deepEqual(
    p,
    { hit: 'm_pnlTypeA_Touch_Line1_LBtn', intent: 'theater-param-step', k: 0, dir: -1, value: 100, text: '최대한 길게' },
  );
  assert.deepEqual(tm.state.draft, { ci: 21, params: ['100'] });
  assert.equal(tapName(tm, 'm_pnlTouch_HelpBtn').intent, 'theater-help');
  assert.equal(tm.tap(640, 141).intent, 'theater-back');
  run(tm, 3);
  assert.deepEqual(tm.setDraft(3, []), { refusal: 'theater-editor-closed' });
});

test('thm editor: wire p escapes and ingest decodes (GetNetworkSendScpData @0x20f8a0 / DecodeParam @0x20f6b0)', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  open54(tm, 'Talk');
  assert.deepEqual(tm.setDraft(3, ['1', '-1', 'a,b']), { content: 23, complete: true });
  const r = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.equal(r.p, '1,-1,a{c}b');
  run(tm, 3);
  assert.deepEqual(srv(server)[1], [3, ['1', '-1', 'a{c}b']]);
  assert.deepEqual(tm.state.scripts[1].param, ['1', '-1', 'a,b']);
  tm.back();
  assert.equal(tm.state.screen, 44);
  tm.tap(1125, 166);
  assert.equal(tm.state.screen, 54);
  assert.deepEqual(tm.state.scripts[1].param, ['1', '-1', 'a,b']);
  assert.equal(tapName(tm, 'm_pnlTouch_TestPlayBtn').intent, 'theater-play-start');
  assert.deepEqual(tm.state.playing.scenes[0].scripts[1].params, ['1', '-1', 'a,b']);
});

test('thm editor: an insert scrolls the new row first (NetCB_AddScript SetFirstItem(n-1) @0x23480c)', () => {
  const { tm, server } = editorScene([[57, '407,0'], ...Array.from({ length: 6 }, () => [61, '2,1,0'])]);
  assert.equal(tm.listView().value, 0);
  open54(tm, 'Camera');
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 3);
  const v = tm.listView();
  assert.deepEqual([v.value, v.first, v.last, v.offset], [471, 5, 10, -31]);
  assert.equal(tm.state.itemEditMode, 0);
  assert.equal(srv(server).length, 8);
  const c = createRoP6TheaterContainer({ viewport: 574 });
  c.setSizes([...Array.from({ length: 9 }, () => 88), 85, 168]);
  c.setFirstItem(8);
  assert.equal(c.state.value, 471);
});

test('thm editor: the slot guard and missing tables refuse (@0x2355a8-0x2355bc)', () => {
  const { tm } = editorScene([[57, '407,0']]);
  tm.state.scriptSlots.count = tm.state.scriptSlots.max;
  const r = cat54(tm, 'Sound');
  assert.deepEqual(
    { intent: r.intent, notice: r.notice },
    { intent: 'theater-no-slot', notice: '사용 가능한 슬롯이 없습니다.' },
  );
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.editor, null);
  assert.equal(tm.state.itemEditMode, 0);

  const { tm: tmNoTab } = freshTheaterWithServer((s) => scene(s, 'ed'), { tables: null, gate: null });
  tabTo(tmNoTab, 'm_pnlBottomBar_Touch_SceneBtn');
  tmNoTab.tap(1125, 166);
  assert.equal(cat54(tmNoTab, 'BG').intent, 'theater-editor-no-tables');
  assert.equal(tmNoTab.state.screen, 54);
  assert.throws(() => mountFresh({ gate: null }), /gate required/);
});

test('thm list: 54 selection mode follows __TouchProcItem_EditMode @0x234af0 / __ProcAllSlot_Select @0x2357ec', () => {
  const { tm, server } = freshTheaterWithServer((s) => {
    scene(s, 'sc');
    for (const ci of ['57', '3', '14']) s.request('/theater/insertscript', { si: '0', ci, p: '' });
  });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.tap(1125, 166);
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on');
  // Header/BG rows have no select twin (B011 H2 + no-fallback twinsFor).
  assert.equal(tm.tap(1056, 213).intent, 'theater-miss');
  assert.equal(tm.tap(1100, 213).intent, 'theater-miss');
  assert.deepEqual([...tm.state.editSel], []);
  // SelAll toggles selectable rows (scripts.slice(1)).
  assert.equal(tm.tap(1215, 721).intent, 'theater-selall');
  assert.deepEqual([...tm.state.editSel], [1, 2]);
  assert.equal(tm.tap(1215, 721).intent, 'theater-selall');
  assert.deepEqual([...tm.state.editSel], []);
  // Delete filters to selectable rows: row 0 (BG) is kept, ri 2 is removed.
  tm.state.editSel = new Set([0, 2]);
  assert.equal(tm.tap(87, 721).intent, 'theater-delete');
  assert.deepEqual(server.state.scenes[0].scripts.map((r) => r.ri), [0, 1]);
});

test('thm list: the top bar follows __ChangeMode (43/44/48/54)', () => {
  const { tm } = freshTheaterWithServer((s) => {
    story(s, 'st');
    for (let i = 0; i < 3; i += 1) scene(s, `s${i}`);
    s.request('/theater/insertStoryScene', { si: '0', qry: '0' });
    s.request('/theater/insertscript', { si: '0', ci: '3', p: '' });
  });
  const check = (id, helpKey) => {
    assert.equal(tm.state.screen, id);
    // Normal mode: Help is hidden.
    assert.equal(tm.tap(1113, 37).intent, 'theater-miss', `${id} normal Help hidden`);
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on', `${id} Edit on`);
    assert.equal(tm.state.editMode, true);
    const h = tm.tap(1113, 37);
    if (helpKey) {
      assert.equal(h.intent, 'theater-help', `${id} Help intent`);
      assert.equal(h.key, helpKey, `${id} Help key`);
      assert.ok(h.url && h.url.startsWith('http://blog.naver.com/projectmyst/'), `${id} Help url`);
      if (id === 43) assert.equal(h.url, 'http://blog.naver.com/projectmyst/220288134836');
    } else {
      assert.equal(h.intent, 'theater-noop', `${id} Help noop`);
    }
    // Cancel in edit mode leaves edit mode without leaving the screen.
    const c = tm.tap(38, 39);
    assert.equal(c.intent, 'theater-edit-cancel', `${id} Cancel in edit mode`);
    assert.equal(tm.state.editMode, false);
    assert.equal(tm.state.editSel.size, 0);
    assert.equal(tm.state.screen, id);
  };
  check(43, 'help_url_story_edit_mode');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  check(44, 'help_url_scene_edit_mode');
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  assert.equal(tm.tap(1125, 166).intent, 'theater-open-story');
  check(48, null);
  assert.equal(tm.tap(1125, 250).intent, 'theater-open-scene');
  check(54, 'help_url_scene_create_edit_mode');
  assert.equal(tm.tap(38, 39).intent, 'theater-back', '54 normal Cancel');
  assert.equal(tm.state.screen, 48);
  assert.equal(tm.tap(38, 39).intent, 'theater-back', '48 normal Cancel');
  assert.equal(tm.state.screen, 43);
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.tap(38, 39).intent, 'theater-back', '44 normal Cancel');
  tm.enter();
  assert.equal(tm.tap(38, 39).intent, 'theater-exit', '43 normal Cancel');
  assert.equal(tm.state.screen, 0);
});

// ---- P6-C37 (P6-B018): parameter controls, the ParamSelecter (56), input timing

test('thm editor: appear/close lengths equal the shipped sprite data', () => {
  const { blobs } = loadStaged();
  const spriteDir = path.join(here, '..', 'public', 'assets6', 'blobs', 'sprite.png');
  const lenOf = (form, off, state) => {
    const slot = roP6SpriteSlots7(blobs[form], off)[state];
    const bytes = new Uint8Array(fs.readFileSync(path.join(spriteDir, `1_${slot.set}.bin`)));
    const parsed = parseRoP6SpriteSet(bytes, slot.set);
    return parsed.spriteDatas[slot.data].cuts.reduce((a, c) => a + (Number.isInteger(c.duration) ? c.duration : 0) + 1, 0);
  };
  assert.equal(lenOf(55, 84, 2), ROP6_THEATER_EDITOR_ANIM.close);
  for (const off of [1512, 1680, 1876, 2008, 2536, 2668, 3164, 3296, 4296, 4560, 4824, 5088, 5352, 5616, 6392, 6656, 6804, 6952, 7216, 7480, 7744, 7876]) {
    assert.equal(lenOf(55, off, 0), ROP6_THEATER_EDITOR_ANIM.appear, `55 @${off}`);
  }
  assert.equal(lenOf(56, 124, 2), ROP6_THEATER_PICKER_ANIM.close);
  for (const off of [208, 292, 376]) {
    assert.equal(lenOf(56, off, 0), ROP6_THEATER_PICKER_ANIM.appear, `56 @${off} appear`);
    assert.equal(lenOf(56, off, 2), ROP6_THEATER_PICKER_ANIM.hide, `56 @${off} hide`);
  }
  const df1 = roP6DeltaFrame(0, 100, 1);
  assert.equal(roP6DeltaFrameUpdate(df1), 100);
  const df2 = roP6DeltaFrame(100, 0, 2);
  assert.equal(roP6DeltaFrameUpdate(df2), 50);
  assert.equal(roP6DeltaFrameUpdate(df2), 0);
  assert.equal(roP6DeltaFrameUpdate(df2), 0);
});

test('thm editor: appear gate, Cancel on DOWN and the 3-pump close (ShowUpdated @0x229468 / OnSpriteEnd_CheckClose @0x228b5c)', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  cat54(tm, 'Sound');
  assert.equal(tm.touchRect('m_pnlTouch_HelpBtn'), null);
  assert.equal(tm.touchRect('m_pnlTouch_ConfirmBtn'), null);
  assert.equal(tm.touchRect('m_pnlTypeA_Touch_Line1_LBtn'), null);
  assert.deepEqual(tm.touchRect('m_pnlTypeA_Touch_Line1_PlayBtn'), { x: 980, y: 483, w: 150, h: 93 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_CancelArea'), { x: 0, y: 0, w: 1280, h: 283 });
  assert.deepEqual(tm.touchDown(640, 141), { hit: 'm_pnlTouch_CancelArea', intent: 'theater-back' });
  assert.equal(tm.state.editor.closing.ticks, 3);
  assert.equal(tm.touchUp(640, 141).intent, 'theater-release');
  run(tm, 2);
  assert.equal(tm.state.screen, 55);
  assert.equal(tm.state.editor.alpha, 0);
  assert.equal(tm.touchRect('m_pnlTypeA_Touch_Line1_LBtn'), null);
  assert.deepEqual(run(tm, 1), [{ ev: 'editor-closed', intent: 'theater-editor-cancelled' }]);
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.editor, null);
  assert.equal(tm.state.itemEditMode, 0);

  open54(tm, 'Delay');
  const cf = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.equal(cf.intent, 'theater-script-confirm');
  assert.equal(cf.p, '1');
  assert.equal(tm.tap(640, 141).intent, 'theater-back');
  assert.deepEqual(run(tm, 3), [{ ev: 'editor-closed', intent: 'theater-editor-cancelled' }]);
  assert.equal(srv(server).length, 1);

  open54(tm, 'Delay');
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 2);
  assert.equal(srv(server).length, 1);
  assert.deepEqual(run(tm, 1), [{ ev: 'editor-closed', intent: 'theater-script-sent', ci: 21, p: '1' }]);
  assert.equal(srv(server).length, 2);
});

test('thm editor: arrows step and wrap (ListR/LBtn @0x229760/@0x2297c8)', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  const r1 = tapName(tm, 'm_pnlTypeA_Touch_Line1_RBtn');
  assert.deepEqual(
    r1,
    { hit: 'm_pnlTypeA_Touch_Line1_RBtn', intent: 'theater-param-step', k: 0, dir: 1, value: 472, text: '02. Vagabond' },
  );
  assert.deepEqual(tm.state.draft, { ci: 14, params: ['472', '-1', '1', '100'] });
  tapName(tm, 'm_pnlTypeA_Touch_Line1_LBtn');
  const l2 = tapName(tm, 'm_pnlTypeA_Touch_Line1_LBtn');
  assert.equal(l2.value, 510);
  assert.deepEqual(tm.state.draft, { ci: 14, params: ['510', '-1', '1', '100'] });
  const r2 = tapName(tm, 'm_pnlTypeA_Touch_Line2_RBtn');
  assert.equal(r2.k, 1);
  assert.equal(r2.value, 0);
  assert.deepEqual(tm.state.draft, { ci: 14, params: ['510', '-1', '1', '0'] });
});

test('thm editor: hold repeat follows OnKeyPress_CmdParam_ListBtn @0x228e24 + ProcessTick @0x22985c', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  const R = pc(tm, 'm_pnlTypeA_Touch_Line1_RBtn');
  assert.deepEqual(tm.touchDown(...R), { hit: 'm_pnlTypeA_Touch_Line1_RBtn', intent: 'theater-param-hold', k: 0, dir: 1 });
  assert.deepEqual(run(tm, 6), []);
  assert.equal(tm.state.editor.draft.params[0].value, 471);
  assert.deepEqual(run(tm, 1), [{ ev: 'param-step', k: 0, dir: 1, value: 472 }]);
  assert.deepEqual(run(tm, 6), []);
  assert.deepEqual(run(tm, 1), [{ ev: 'param-step', k: 0, dir: 1, value: 473 }]);
  assert.deepEqual(tm.touchUp(...R), { hit: 'm_pnlTypeA_Touch_Line1_RBtn', intent: 'theater-param-consumed', k: 0, dir: 1 });
  assert.equal(tm.state.editor.draft.params[0].value, 473);
  assert.equal(tm.tap(...R).value, 474);
  tm.touchDown(...R);
  run(tm, 3);
  const s5 = tm.touchUp(...R);
  assert.equal(s5.intent, 'theater-param-step');
  assert.equal(s5.value, 475);
  tm.touchDown(...R);
  run(tm, 5);
  tm.touchMove(788, 300);
  assert.deepEqual(run(tm, 6), []);
  assert.deepEqual(run(tm, 1), [{ ev: 'param-step', k: 0, dir: 1, value: 476 }]);
  assert.equal(tm.touchUp(788, 300).intent, 'theater-release');
  assert.equal(tm.state.editor.draft.params[0].value, 476);
  assert.deepEqual(run(tm, 10), []);
});

test('thm editor: preview follows CheckBtn @0x2291a0 / __ChangePlaySoundState @0x229030', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  const play1 = pc(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  const resumeBgm = [{ op: 'stop', bus: 0, slot: 0 }, { op: 'play', bus: 0, slot: 0, id: 482, loop: -1 }];
  assert.deepEqual(
    tm.tap(...play1),
    {
      hit: 'm_pnlTypeA_Touch_Line1_PlayBtn', intent: 'theater-param-preview', k: 0, playing: true,
      audio: [{ op: 'play', bus: 0, slot: 0, id: 471, loop: 1 }],
    },
  );
  assert.deepEqual(tm.state.scriptEditer.play, { list: 10, k: 0 });
  assert.deepEqual(
    tm.tap(...play1),
    { hit: 'm_pnlTypeA_Touch_Line1_PlayBtn', intent: 'theater-param-preview', k: 0, playing: false, audio: resumeBgm },
  );
  assert.equal(tm.state.scriptEditer.play, null);
  assert.equal(tm.tap(...play1).playing, true);
  const stp = tapName(tm, 'm_pnlTypeA_Touch_Line1_RBtn');
  assert.equal(stp.value, 472);
  assert.deepEqual(stp.audio, resumeBgm);
  assert.equal(tm.tap(...play1).playing, true);
  const tb = tm.tap(...tab55(tm, 1));
  assert.deepEqual(
    tb,
    { hit: 'm_pnlTabBtnBase5_Touch', intent: 'theater-tab55', tab: 1, content: 13, sound: 'theater_param_edit_tab_click', audio: resumeBgm },
  );
  const pSe1 = tapName(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  assert.deepEqual(pSe1.audio, [{ op: 'play', bus: 1, slot: 1, id: 37, loop: 1 }]);
  const pSe2 = tapName(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  assert.deepEqual(pSe2.audio, [{ op: 'stop', bus: 1, slot: 1 }]);
  assert.equal(tapName(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn').playing, true);
  const can = tm.tap(640, 141);
  assert.equal(can.intent, 'theater-back');
  assert.deepEqual(can.audio, [{ op: 'stop', bus: 1, slot: 1 }]);
  run(tm, 3);
  open54(tm, 'Sound');
  assert.equal(tm.tap(...play1).playing, true);
  assert.deepEqual(tm.previewEnded(12), { resumed: false });
  assert.deepEqual(tm.previewEnded(10), { resumed: true, audio: [{ op: 'play', bus: 0, slot: 0, id: 482, loop: -1 }] });
  assert.equal(tm.state.scriptEditer.play, null);
});

test('thm editor: text follows TextField @0x228fb0 / TF_onDismiss @0x229564', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  open54(tm, 'Talk');
  const txtPt = pc(tm, 'm_pnlTypeC_Touch_Line1_Btn');
  assert.deepEqual(
    tm.tap(...txtPt),
    { hit: 'm_pnlTypeC_Touch_Line1_Btn', intent: 'theater-param-text', k: 1, text: '', maxLen: 64, mode: 256 },
  );
  assert.deepEqual(tm.tap(...txtPt), { hit: 'm_pnlTypeC_Touch_Line1_Btn', intent: 'theater-param-text-busy', k: 1 });
  assert.deepEqual(tm.paramText('a,b\nc'), { changed: true, k: 1, text: 'a,b\nc', complete: true });
  assert.deepEqual(tm.state.draft, { ci: 3, params: ['-1', '-1', 'a,b\nc'] });
  assert.equal(tm.tap(...txtPt).text, 'a,b\nc');
  assert.deepEqual(tm.paramText('x', false), { changed: false });
  assert.equal(tm.state.editor.draft.params[1].text, 'a,b\nc');
  tm.tap(...txtPt);
  assert.equal(tm.paramText('a18년b').text, 'a**b');
  tm.tap(...txtPt);
  const cut = tm.paramText('가'.repeat(70)).text;
  assert.equal(Array.from(cut).length, 64);
  tm.tap(...txtPt);
  tm.paramText('a,b\nc');
  const r = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.equal(r.p, '-1,-1,a{c}b{n}c');
  run(tm, 3);
  assert.deepEqual(srv(server)[1], [3, ['-1', '-1', 'a{c}b{n}c']]);
});

test('thm picker: BG is authored by touch (SubListBtn @0x228edc -> ParamSelecter -> CB_ParamSelecterClose @0x2296e0)', () => {
  const { tm, server } = editorScene([]);
  open54(tm, 'BG');
  assert.deepEqual(
    tm.tap(...pc(tm, 'm_pnlTypeB_Touch_Line0_Btn')),
    { hit: 'm_pnlTypeB_Touch_Line0_Btn', intent: 'theater-pick-open', k: 0, list: 40, sub: -1, items: 136, cats: 19 },
  );
  assert.equal(tm.state.screen, 56);
  assert.equal(tm.touchRect('m_pnlTouch_ThumbnailArea'), null);
  assert.deepEqual(tm.tap(166, 622), { hit: null, intent: 'theater-pick-wait' });
  tm.tick();
  assert.deepEqual(
    [...cellMap(tm).keys()].sort(),
    ['m_pnlTouch_CategoryBtn', 'm_pnlTouch_CloseArea', 'm_pnlTouch_CloseBtn', 'm_pnlTouch_ThumbnailArea'],
  );
  assert.deepEqual(tm.touchRect('m_pnlTouch_ThumbnailArea'), { x: 103, y: 551, w: 126, h: 143 });
  tm.tick();
  assert.deepEqual(
    [...cellMap(tm).keys()].sort(),
    ['m_pnlTouch_CategoryBtn', 'm_pnlTouch_CloseArea', 'm_pnlTouch_CloseBtn', 'm_pnlTouch_RightBtn', 'm_pnlTouch_ThumbnailArea'],
  );
  assert.deepEqual(tm.touchRect('m_pnlTouch_RightBtn'), { x: 1188, y: 543, w: 92, h: 181 });
  assert.equal(tm.touchRect('m_pnlTouch_LeftBtn'), null);
  assert.deepEqual(
    tm.tap(166, 622),
    {
      hit: 'm_pnlTouch_ThumbnailArea', intent: 'theater-pick-select', index: 0, value: 407,
      state: 0, sound: 'theater_decision_common',
    },
  );
  assert.deepEqual(run(tm, 1), [{ ev: 'pick-disappear', index: 0, value: 407 }]);
  run(tm, 2);
  assert.equal(tm.state.screen, 56);
  assert.deepEqual(run(tm, 1), [{ ev: 'pick-closed', k: 0, value: 407, mouth: 0 }]);
  assert.equal(tm.state.screen, 55);
  assert.deepEqual(tm.state.draft, { ci: 57, params: ['407', '-1'] });
  assert.equal(tm.state.editor.complete, false);

  const o1 = tm.tap(...pc(tm, 'm_pnlTypeB_Touch_Line1_Btn'));
  assert.deepEqual(o1, { hit: 'm_pnlTypeB_Touch_Line1_Btn', intent: 'theater-pick-open', k: 1, list: 42, sub: -1, items: 5 });
  tm.tick();
  assert.equal(tm.touchRect('m_pnlTouch_RightBtn'), null);
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 0);
  run(tm, 4);
  assert.deepEqual(tm.state.draft, { ci: 57, params: ['407', '0'] });
  assert.equal(tm.state.editor.complete, true);
  assert.deepEqual(tm.touchRect('m_pnlTouch_ConfirmBtn'), { x: 1130, y: 470, w: 150, h: 112 });
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 3);
  assert.deepEqual(srv(server), [[57, ['407', '0']]]);
  assert.equal(tm.state.itemEditMode, 0);
});

test('thm picker: categories (list 41) follow __InitCategoryBtnList @0x2304e8 / __ChangeCategory @0x2303d0', () => {
  const { tm } = editorScene([]);
  open54(tm, 'BG');
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  tm.tick();
  assert.equal(tm.touchRect('m_pnlTouch_CategoryBtn#0'), null);
  assert.deepEqual(tm.touchRect('m_pnlTouch_CategoryBtn#1'), { x: 641, y: 107, w: 208, h: 60 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_CategoryBtn#7'), { x: 846, y: 47, w: 208, h: 60 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_CategoryBtn#18'), { x: 1051, y: 287, w: 208, h: 60 });
  assert.deepEqual(
    tm.tap(...pc(tm, 'm_pnlTouch_CategoryBtn#1')),
    {
      hit: 'm_pnlTouch_CategoryBtn', intent: 'theater-pick-category', cat: 1, sub: 0, items: 3,
      sound: 'theater_param_sel_menu_tab_click',
    },
  );
  assert.deepEqual(tm.state.picker.items.map((i) => i.entry.value), [407, 408, 409]);
  assert.equal(tm.touchRect('m_pnlTouch_CategoryBtn#1'), null);
  assert.ok(tm.touchRect('m_pnlTouch_CategoryBtn#0'));
  tm.tick();
  assert.equal(tm.touchRect('m_pnlTouch_RightBtn'), null);
  assert.equal(tm.tap(...pc(tm, 'm_pnlTouch_ThumbnailArea#2')).value, 409);
  run(tm, 4);
  assert.equal(tm.state.editor.draft.params[0].value, 409);

  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  tm.tick();
  assert.equal(tm.tap(640, 212).intent, 'theater-miss');
  assert.deepEqual(
    tm.tap(300, 212),
    { hit: 'm_pnlTouch_CloseArea', intent: 'theater-pick-close', sound: 'theater_cancel_common' },
  );
  run(tm, 2);
  assert.equal(tm.state.screen, 56);
  assert.deepEqual(run(tm, 1), [{ ev: 'pick-closed', k: 0, value: null, mouth: 0 }]);
  assert.equal(tm.state.editor.draft.params[0].value, 409);
});

test('thm picker: paging and hold follow OnAction_ScrollBtn @0x22f2e0 + ProcessTick @0x22ef10', () => {
  const { tm } = editorScene([]);
  open54(tm, 'BG');
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  run(tm, 2);
  assert.deepEqual(
    tm.tap(1234, 633.5),
    { hit: 'm_pnlTouch_RightBtn', intent: 'theater-pick-page', dir: 1, index: 3 },
  );
  const valsR = [];
  for (let i = 0; i < 13; i += 1) {
    tm.tick();
    valsR.push(tm.state.picker.sc.state.value);
    if (i === 0) assert.equal(tm.touchRect('m_pnlTouch_LeftBtn'), null);
    if (i === 1) assert.deepEqual(tm.touchRect('m_pnlTouch_LeftBtn'), { x: 0, y: 543, w: 92, h: 181 });
  }
  assert.deepEqual(valsR, [113, 198, 262, 310, 346, 373, 393, 408, 419, 427, 433, 438, 438]);
  assert.equal(tm.state.picker.first, 3);

  const lPt = pc(tm, 'm_pnlTouch_LeftBtn');
  assert.deepEqual(tm.tap(...lPt), { hit: 'm_pnlTouch_LeftBtn', intent: 'theater-pick-page', dir: -1, index: 0 });
  const valsL = [];
  for (let i = 0; i < 14; i += 1) { tm.tick(); valsL.push(tm.state.picker.sc.state.value); }
  assert.deepEqual(valsL, [325, 240, 176, 128, 92, 65, 45, 30, 19, 11, 5, 0, 0, 0]);
  assert.equal(tm.touchRect('m_pnlTouch_LeftBtn'), null);

  tm.back();
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  run(tm, 2);
  assert.deepEqual(tm.touchDown(1234, 633.5), { hit: 'm_pnlTouch_RightBtn', intent: 'theater-pick-page-hold', dir: 1 });
  const holdSeq = [];
  for (let i = 0; i < 10; i += 1) {
    tm.tick();
    const s = tm.state.picker.sc.state;
    holdSeq.push(`${s.value}/${s.alignTarget}`);
    assert.equal(tm.state.picker.page.armed, i >= ROP6_THEATER_PICKER_PAGE.arm);
  }
  assert.deepEqual(holdSeq, ['0/0', '0/0', '0/0', '0/0', '0/0', '0/0', '0/584', '150/730', '299/876', '447/1022']);
  assert.deepEqual(tm.touchUp(1234, 633.5), { hit: 'm_pnlTouch_RightBtn', intent: 'theater-pick-page-consumed' });
  const settle = [];
  for (let i = 0; i < 13; i += 1) { tm.tick(); settle.push(tm.state.picker.sc.state.value); }
  assert.deepEqual(settle, [594, 705, 788, 850, 897, 932, 958, 978, 993, 1004, 1012, 1018, 1022]);
  assert.equal(tm.state.picker.first, 7);
});

test('thm picker: drag, SE and flick follow OnKeyPress_ListArea @0x22f4b4 + UIHelper_ScrollContainer', () => {
  const { tm } = editorScene([]);
  open54(tm, 'BG');
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  run(tm, 2);
  assert.deepEqual(tm.touchDown(458, 622), { hit: 'm_pnlListArea', intent: 'theater-pick-press', index: 2 });
  tm.touchMove(452, 622);
  assert.equal(tm.state.picker.sc.state.value, 0);
  assert.equal(tm.state.picker.pressed, 2);
  tm.touchMove(448, 622);
  assert.equal(tm.state.picker.sc.state.value, 0);
  assert.equal(tm.state.picker.sc.state.dragging, true);
  assert.deepEqual(
    tm.touchMove(300, 622),
    { hit: 'm_pnlListArea', intent: 'theater-pick-scroll', sound: ROP6_THEATER_PICKER_SE },
  );
  assert.equal(tm.state.picker.sc.state.value, 148);
  assert.equal(tm.state.picker.pressed, null);
  assert.deepEqual(tm.touchUp(300, 622), { hit: 'm_pnlListArea', intent: 'theater-pick-release' });
  assert.equal(tm.state.picker.selected, null);
  run(tm, 1);
  assert.equal(tm.state.picker.sc.state.value, 146);

  const flick = { type: 9, down: { x: 458, y: 622 }, cur: { x: 200, y: 622 }, elapsed: 100, speedX: 100, speedY: 0 };
  assert.equal(tm.state.picker.sc.getAlignBaseValue(148 + 1460), 1606);
  tm.touchDown(458, 622);
  tm.touchMove(448, 622);
  tm.touchMove(300, 622);
  assert.equal(tm.state.picker.sc.state.value, 294);
  tm.touchUp(200, 622, { flick });
  assert.equal(tm.state.picker.sc.state.flickTarget, tm.state.picker.sc.getAlignBaseValue(294 + 1460));
  assert.equal(tm.state.picker.sc.state.flickTarget, 1752);
  assert.equal(tm.state.picker.sc.state.flicking, true);
});

test('thm picker: mouth and the base-value refusal follow SubListBtn @0x228f18 / OnKeyPress_MouthClose @0x22f3e4', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Char');
  tm.tap(...tab55(tm, 1));
  assert.deepEqual(
    tm.tap(1013, 554),
    {
      hit: 'm_pnlTypeB_Touch_Line5_Btn', intent: 'theater-param-refused', k: 3,
      key: 'cmd_param_need_base_value_char', notice: '인물 항목을 먼저 설정하여 주세요.',
    },
  );
  const o0 = tm.tap(113, 554);
  assert.equal(o0.list, 26);
  assert.equal(o0.items, 28);
  tm.tick();
  assert.deepEqual(tm.touchRect('m_pnlTouch_TextArea'), { x: 103, y: 551, w: 126, h: 143 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_ThumbnailArea'), { x: 249, y: 551, w: 126, h: 143 });
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 0);
  run(tm, 4);

  const o5 = tm.tap(1013, 554);
  assert.equal(o5.list, 23);
  assert.equal(o5.sub, 0);
  assert.equal(o5.items, 10);
  tm.tick();
  assert.deepEqual(tm.touchRect('m_pnlTouch_MouthClose'), { x: 837, y: 419, w: 443, h: 90 });
  assert.deepEqual(
    tm.tap(1058.5, 464),
    { hit: 'm_pnlTouch_MouthClose', intent: 'theater-pick-mouth', mouth: 1, sound: 'theater_radiobtn_common' },
  );
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 0);
  assert.deepEqual(run(tm, 4), [
    { ev: 'pick-disappear', index: 0, value: 0 },
    { ev: 'pick-closed', k: 3, value: 0, mouth: 1 },
  ]);

  tm.tap(653, 554);
  tm.tick();
  assert.equal(tm.tap(...pc(tm, 'm_pnlTouch_ThumbnailArea#2')).value, 2);
  run(tm, 4);
  tm.tap(833, 554);
  tm.tick();
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 1);
  run(tm, 4);
  assert.deepEqual(tm.state.draft, { ci: 23, params: ['0', '2', '1', '1'] });
  assert.equal(tm.state.editor.complete, true);
});

test('thm picker: lock notice, buy refusal, close without a pick (ProcessTick @0x22ef7a / OnAction_CloseBtn @0x22f2c4 / back())', () => {
  const lockGate = { ...ROP6_THEATER_GATE_OPEN, switchChar: () => 0 };
  const { tm: tmLock } = freshTheaterWithServer((s) => {
    scene(s, 'ed');
    s.request('/theater/insertscript', { si: '0', ci: '57', p: '407,0' });
  }, { gate: lockGate });
  tabTo(tmLock, 'm_pnlBottomBar_Touch_SceneBtn');
  tmLock.tap(1125, 166);
  open54(tmLock, 'Talk');
  assert.equal(tmLock.tap(105, 554).list, 20);
  tmLock.tick();
  const s1 = tapName(tmLock, 'm_pnlTouch_ThumbnailArea');
  assert.equal(s1.intent, 'theater-pick-select');
  assert.equal(s1.state, 1);
  const lockText = roP6TheaterPickerItems(buildRoP6TheaterParamLists(tables(), lockGate), 20, -1, lockGate)[1].entry.lock;
  assert.ok(lockText.startsWith('[사용 조건]'));
  assert.deepEqual(run(tmLock, 1), [{ ev: 'pick-notice', index: 1, notice: lockText }]);
  assert.equal(tmLock.state.screen, 56);
  assert.equal(tmLock.state.picker.selected, null);
  assert.equal(tapName(tmLock, 'm_pnlTouch_TextArea').value, -1);
  assert.deepEqual(run(tmLock, 4), [
    { ev: 'pick-disappear', index: 0, value: -1 },
    { ev: 'pick-closed', k: 0, value: -1, mouth: 0 },
  ]);

  const buyGate = { ...ROP6_THEATER_GATE_OPEN, cosBuyState: () => 1 };
  const { tm: tmBuy } = freshTheaterWithServer((s) => {
    scene(s, 'ed');
    s.request('/theater/insertscript', { si: '0', ci: '57', p: '407,0' });
  }, { gate: buyGate });
  tabTo(tmBuy, 'm_pnlBottomBar_Touch_SceneBtn');
  tmBuy.tap(1125, 166);
  open54(tmBuy, 'Char');
  tmBuy.tap(113, 554);
  tmBuy.tick();
  assert.equal(tapName(tmBuy, 'm_pnlTouch_ThumbnailArea').value, 0);
  run(tmBuy, 4);
  assert.deepEqual(
    tmBuy.tap(293, 554),
    { hit: 'm_pnlTypeB_Touch_Line1_Btn', intent: 'theater-pick-open', k: 1, list: 24, sub: 0, items: 5, net: 18 },
  );
  tmBuy.tick();
  assert.equal(tmBuy.touchRect('m_pnlTouch_ThumbnailArea'), null);
  assert.deepEqual(tmBuy.touchRect('m_pnlTouch_ItemBuyBtn'), { x: 98, y: 513, w: 138, h: 76 });
  assert.deepEqual(
    tmBuy.tap(167, 540),
    { hit: 'm_pnlTouch_ItemBuyBtn', intent: 'shop-buy', refusal: 'rop6-theater-picker-buy', index: 0 },
  );
  run(tmBuy, 2);
  assert.equal(tmBuy.state.screen, 56);

  assert.deepEqual(tmBuy.tap(45, 480.5), { hit: 'm_pnlTouch_CloseBtn', intent: 'theater-pick-close' });
  assert.deepEqual(run(tmBuy, 3), [{ ev: 'pick-closed', k: 1, value: null, mouth: 0 }]);
  assert.equal(tmBuy.state.editor.draft.params[1].value, -1);

  tmBuy.tap(293, 554);
  assert.equal(tmBuy.back(), 55);
  assert.equal(tmBuy.state.picker, null);
  assert.equal(tmBuy.state.editor.draft.params[1].value, -1);
  assert.deepEqual(tmBuy.backKey(), { handled: false, intent: 'theater-backkey-unhandled' });
  tmBuy.back();
  assert.deepEqual(tmBuy.backKey(), { handled: false, intent: 'theater-backkey-unhandled' });
});

test('thm picker: the content-16 voice arrows go dead after a pick-less reopen (B014 §1.8.4) through production', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  tm.tap(...tab55(tm, 4));
  assert.equal(tm.tap(105, 554).list, 27);
  tm.tick();
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 0);
  run(tm, 4);
  assert.equal(tm.tap(788, 530).value, 6227);
  tm.tap(105, 554);
  tm.tick();
  assert.equal(tm.tap(300, 212).intent, 'theater-pick-close');
  run(tm, 3);
  assert.deepEqual(tm.tap(788, 530), { hit: 'm_pnlTypeC_Touch_Line6_RBtn', intent: 'theater-param-empty', k: 1, dir: 1 });
  assert.equal(tm.state.editor.draft.params[1].value, 6227);
  assert.deepEqual(tm.tap(1053, 529).audio, [{ op: 'play', bus: 2, slot: 0, id: 6227, loop: 1 }]);
});

test('thm list: tick republishes the hit oracle on editor/picker transitions', () => {
  const { tm } = editorScene([]);
  cat54(tm, 'BG');
  assert.deepEqual(tm.tick(), { form: 55, value: 0, scrolling: false });
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  assert.deepEqual(tm.tick(), { form: 56, value: 0, scrolling: true });
  assert.deepEqual(tm.tick(), { form: 56, value: 0, scrolling: false });
  tapName(tm, 'm_pnlTouch_ThumbnailArea');
  assert.equal(tm.tick().scrolling, true);
  assert.equal(tm.tick().scrolling, true);
  assert.equal(tm.tick().scrolling, true);
  const t4 = tm.tick();
  assert.equal(t4.form, 55);
  assert.equal(t4.scrolling, false);
});

test('thm editor: host rop6TmTickTheater persists insert and modify commits on the 3rd close tick (OnSpriteEnd_CheckClose @0x228b5c -> CmdEditerCB_Close @0x232204)', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  const { info, blobs, tables } = loadStaged();
  const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'app.js'), 'utf8');
  const slice = (startTok, endTok) => {
    const i = appSrc.indexOf(startTok);
    const j = appSrc.indexOf(endTok, i);
    assert.ok(i > 0 && j > i, `missing slice ${startTok}..${endTok}`);
    return appSrc.slice(i, j);
  };
  const storage = new Map();
  let persistWrites = 0;
  const scope = {
    ROP6_THEATER_LS_KEY: 'rop6.theater.dat.v1',
    rop6TheaterServer: server,
    rop6HubScreen: { kind: 'theater', screen: tm },
    rop6Rb: {
      storage: {
        handle: () => ({
          getItem: (k) => storage.get(k) ?? null,
          setItem: (k, v) => { persistWrites += 1; storage.set(k, v); },
        }),
      },
    },
    serializeRoP6TheaterDat,
    rop6UiSound: () => {},
    rop6UiSoundLinked: () => {},
    rop6HubBack: () => {},
    rop6TheaterSoundAction: () => null,
    rop6ThmAfterTap: () => {},
    rop6ThmPublish: () => {},
    canvas: { dataset: {} },
    play: { audio: { stopChannel: () => {}, chPlaySound: () => {} } },
  };
  Function(
    'scope',
    `with (scope) {\n${slice('    const rop6TmPersist = ', '\n    const rop6TmEnter =')}\n${slice('    const rop6TmTap = ', '\n    const rop6TmPaint =')}\n${slice('    let rop6TmScrollKey = ', '\n    shell._rop6Theater =')}\nscope.persist = rop6TmPersist;\nscope.tap = rop6TmTap;\nscope.tick = rop6TmTickTheater;\n}`,
  )(scope);

  const reloadScripts = () => {
    const raw = storage.get('rop6.theater.dat.v1');
    assert.ok(raw, 'theater .dat present in storage');
    const parsed = parseRoP6TheaterDat(raw);
    assert.ok(parsed.state, 'theater .dat deserializes cleanly');
    const st = createRoP6TheaterState();
    Object.assign(st, parsed.state);
    const srv2 = createRoP6TheaterServer(st, {
      cash: 0,
      buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
    });
    const tm2 = mountRoP6Theater({
      blobs, infoBytes: info, server: srv2, play: { createRoP6TheaterPlay },
      tables, gate: ROP6_THEATER_GATE_OPEN,
    });
    tm2.enter();
    tabTo(tm2, 'm_pnlBottomBar_Touch_SceneBtn');
    tm2.tap(1125, 166);
    return {
      dat: st.scenes[0].scripts.map((r) => [r.ci, r.params]),
      srv: srv(srv2),
      ui: tm2.state.scripts.map((r) => [r.cmd_idx, r.param]),
    };
  };

  scope.persist();
  assert.deepEqual(reloadScripts(), {
    dat: [[57, ['407', '0']]],
    srv: [[57, ['407', '0']]],
    ui: [[57, ['407', '0']]],
  });

  // Insert script via confirm tap -> 3 close ticks -> reload from storage
  open54(tm, 'Delay');
  const confirm = scope.tap(...pc(tm, 'm_pnlTouch_ConfirmBtn'));
  assert.equal(confirm.intent, 'theater-script-confirm');
  assert.deepEqual(tm.state.editor.closing, { ticks: 3 });
  assert.deepEqual(reloadScripts().srv, [[57, ['407', '0']]], 'not yet committed before the 3rd close tick');
  scope.tick();
  scope.tick();
  assert.deepEqual(reloadScripts().srv, [[57, ['407', '0']]], 'still closing on tick 2');
  const writesBeforeInsert = persistWrites;
  scope.tick();
  assert.equal(tm.state.screen, 54);
  assert.equal(persistWrites, writesBeforeInsert + 1, 'tick-time commit persisted on the 3rd close tick');
  assert.deepEqual(reloadScripts(), {
    dat: [[57, ['407', '0']], [21, ['1']]],
    srv: [[57, ['407', '0']], [21, ['1']]],
    ui: [[57, ['407', '0']], [21, ['1']]],
  });

  // Modify script via edit -> step param -> confirm tap -> 3 close ticks -> reload from storage
  assert.equal(scope.tap(1105, 291).intent, 'theater-script-edit');
  tm.tick();
  assert.equal(scope.tap(...pc(tm, 'm_pnlTypeA_Touch_Line1_RBtn')).value, 6);
  assert.equal(scope.tap(...pc(tm, 'm_pnlTouch_ConfirmBtn')).intent, 'theater-script-confirm');
  scope.tick();
  scope.tick();
  const writesBeforeModify = persistWrites;
  scope.tick();
  assert.equal(persistWrites, writesBeforeModify + 1, 'tick-time modify commit persisted on the 3rd close tick');
  assert.deepEqual(reloadScripts(), {
    dat: [[57, ['407', '0']], [21, ['6']]],
    srv: [[57, ['407', '0']], [21, ['6']]],
    ui: [[57, ['407', '0']], [21, ['6']]],
  });

  // Cancel close does not rewrite storage on the 3rd close tick
  open54(tm, 'Delay');
  assert.equal(scope.tap(640, 141).intent, 'theater-back');
  const writesBeforeCancel = persistWrites;
  scope.tick();
  scope.tick();
  scope.tick();
  assert.equal(persistWrites, writesBeforeCancel);
  assert.deepEqual(reloadScripts().srv, [[57, ['407', '0']], [21, ['6']]]);
});

test('thm editor: host media-end hook routes active preview channel completion into tm.previewEnded(list), resumes menu BGM on list 10, and ignores unrelated channels (SoundCBImpl @0x18e0b8 -> CB_SoundEnd @0x229110)', () => {
  const { tm } = editorScene([[57, '407,0']]);
  const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'app.js'), 'utf8');
  const audStart = appSrc.indexOf('    const rop6TmAudio = ');
  const audEnd = appSrc.indexOf('\n    const rop6TmEnter', audStart);
  const tapStart = appSrc.indexOf('    const rop6TmTap = ');
  const tapEnd = appSrc.indexOf('\n    const rop6TmPaint', tapStart);
  const onEndedLine = appSrc.split('\n').find((s) => s.trimStart().startsWith('rop6AudioHost.hooks.onEnded ='));
  assert.ok(audStart > 0 && audEnd > audStart && tapStart > 0 && tapEnd > tapStart && onEndedLine);

  const audioOps = [];
  const channelEnds = [];
  let publishes = 0;
  const rop6AudioHost = { hooks: {} };
  const canvas = { dataset: {} };
  const scope = {
    rop6HubScreen: { kind: 'theater', screen: tm },
    rop6UiSound: () => {},
    rop6UiSoundLinked: () => {},
    rop6TmPersist: () => {},
    canvas,
    rop6HubBack: () => {},
    rop6TheaterSoundAction: () => null,
    titleHosts: {
      audio: {
        channelEnded: (bus, slot) => channelEnds.push(`${bus}:${slot}`),
      },
    },
    rop6AudioHost,
    play: {
      audio: {
        stopChannel: (bus, slot) => audioOps.push({ op: 'stop', bus, slot }),
        chPlaySound: (bus, slot, id, loop) => audioOps.push({ op: 'play', bus, slot, id, loop }),
      },
    },
    rop6ThmPublish: () => {
      publishes += 1;
      const o = roP6TheaterOracleStrings(tm);
      canvas.dataset.rop6TheaterHits = o.hits;
      canvas.dataset.rop6TheaterRows = o.rows;
    },
    rop6ThmAfterTap: () => { scope.rop6ThmPublish(); },
  };
  const hostTap = Function(
    'scope',
    `with (scope) {\n${appSrc.slice(audStart, audEnd)}\n${appSrc.slice(tapStart, tapEnd)}\n${onEndedLine}\nreturn rop6TmTap;\n}`,
  )(scope);

  // Start BGM preview (list 10, channel 0:0, id 471, loop 1)
  open54(tm, 'Sound');
  const playBtn = pc(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  const startRes = hostTap(...playBtn);
  assert.equal(startRes.playing, true);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 10, k: 0 });
  assert.deepEqual(audioOps, [{ op: 'play', bus: 0, slot: 0, id: 471, loop: 1 }]);

  // Unrelated channel completions (FX 1:1, VOICE 2:0) do not end the BGM preview
  const pubBeforeUnrelated = publishes;
  rop6AudioHost.hooks.onEnded(1, 1);
  rop6AudioHost.hooks.onEnded(2, 0);
  assert.deepEqual(channelEnds, ['1:1', '2:0']);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 10, k: 0 });
  assert.equal(audioOps.length, 1);
  assert.equal(publishes, pubBeforeUnrelated);

  // Matching channel completion (BGM 0:0) delivers list 10 to tm.previewEnded(10), resumes menu BGM 482, and refreshes
  rop6AudioHost.hooks.onEnded(0, 0);
  assert.deepEqual(channelEnds, ['1:1', '2:0', '0:0']);
  assert.equal(tm.state.scriptEditer.play, null);
  assert.deepEqual(audioOps, [
    { op: 'play', bus: 0, slot: 0, id: 471, loop: 1 },
    { op: 'play', bus: 0, slot: 0, id: 482, loop: -1 },
  ]);
  assert.equal(publishes, pubBeforeUnrelated + 1);

  // A subsequent 0:0 end when no preview is active is a no-op
  rop6AudioHost.hooks.onEnded(0, 0);
  assert.equal(audioOps.length, 2);
  assert.equal(publishes, pubBeforeUnrelated + 1);

  // Next PlayBtn tap starts a fresh preview instead of stopping a finished one
  const restartRes = hostTap(...playBtn);
  assert.equal(restartRes.playing, true);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 10, k: 0 });
  assert.deepEqual(audioOps.at(-1), { op: 'play', bus: 0, slot: 0, id: 471, loop: 1 });

  // Switch to SE tab (tab 1, content 13, list 12, channel 1:1) and start SE preview
  hostTap(...tab55(tm, 1));
  audioOps.length = 0;
  const seStart = hostTap(...pc(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn'));
  assert.equal(seStart.playing, true);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 12, k: 1 });
  assert.deepEqual(audioOps, [{ op: 'play', bus: 1, slot: 1, id: 37, loop: 1 }]);

  // BGM 0:0 completion is ignored while SE 1:1 preview (list 12) is active
  rop6AudioHost.hooks.onEnded(0, 0);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 12, k: 1 });
  assert.equal(audioOps.length, 1);

  // Matching SE 1:1 completion clears play state without starting menu BGM (list 12 !== 10)
  const pubBeforeSeEnd = publishes;
  rop6AudioHost.hooks.onEnded(1, 1);
  assert.equal(tm.state.scriptEditer.play, null);
  assert.equal(audioOps.length, 1);
  assert.equal(publishes, pubBeforeSeEnd + 1);
});
